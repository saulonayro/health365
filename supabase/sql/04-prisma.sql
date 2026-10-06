-- Prisma: extensão aditiva. Validar antes de instalar no projeto hospedado.
-- Não modifica métricas, metas, sequência ou dados existentes.
begin;
create table public.prisma_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  assistant_nickname text not null default 'Prisma' check (length(btrim(assistant_nickname)) between 1 and 32),
  interests text not null default '' check (length(interests)<=240),
  memory_enabled boolean not null default false,
  share_progress boolean not null default false,
  inactivity_enabled boolean not null default false,
  retention_days smallint not null default 30 check (retention_days in (30,90)),
  memory_epoch integer not null default 0,
  updated_at timestamptz not null default now()
);
create table public.prisma_turns (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  memory_epoch integer not null,
  question text not null check (length(question) between 1 and 800),
  answer text not null check (length(answer) between 1 and 2500),
  source_ids text[] not null default '{}' check (source_ids <@ array['who-activity','medline-sleep','medline-water','ms-food','health365-guide']::text[]),
  mode text not null check (mode in ('conversation','educational')),
  created_at timestamptz not null default now(),
  primary key (user_id,request_id)
);
create index prisma_turns_owner_time on public.prisma_turns(user_id,created_at desc);
create table public.prisma_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
create table public.prisma_inactivity_notices (
  user_id uuid not null references auth.users(id) on delete cascade,
  inactive_since timestamptz not null,
  reserved_at timestamptz not null default now(),
  primary key(user_id,inactive_since)
);

alter table public.prisma_preferences enable row level security;
alter table public.prisma_turns enable row level security;
alter table public.prisma_activity enable row level security;
alter table public.prisma_inactivity_notices enable row level security;
revoke all on public.prisma_preferences,public.prisma_turns,public.prisma_activity,public.prisma_inactivity_notices from public,anon,authenticated;
grant all on public.prisma_preferences,public.prisma_turns,public.prisma_activity,public.prisma_inactivity_notices to service_role;
grant select on public.prisma_preferences,public.prisma_turns,public.prisma_activity to authenticated;
grant insert(user_id,assistant_nickname,interests,memory_enabled,share_progress,inactivity_enabled,retention_days) on public.prisma_preferences to authenticated;
grant update(user_id,assistant_nickname,interests,memory_enabled,share_progress,inactivity_enabled,retention_days) on public.prisma_preferences to authenticated;
grant insert(user_id,request_id,memory_epoch,question,answer,source_ids,mode) on public.prisma_turns to authenticated;
grant delete on public.prisma_turns to authenticated;
grant insert(user_id),update(user_id) on public.prisma_activity to authenticated;
create policy prisma_preferences_owner on public.prisma_preferences for all to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy prisma_turns_read on public.prisma_turns for select to authenticated
  using(user_id=(select auth.uid()));
-- O proprietário pode apagar todas as conversas, inclusive expiradas. A API
-- filtra a janela de retenção; cleanup_expired faz a remoção física pelo servidor.
create policy prisma_turns_insert on public.prisma_turns for insert to authenticated
  with check(user_id=(select auth.uid()) and exists(select 1 from public.prisma_preferences p where p.user_id=(select auth.uid()) and p.memory_enabled and p.memory_epoch=prisma_turns.memory_epoch));
create policy prisma_turns_delete on public.prisma_turns for delete to authenticated using(user_id=(select auth.uid()));
create policy prisma_activity_owner on public.prisma_activity for all to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
-- Notices: intencionalmente sem política para usuários; só service_role.

create function public.prisma_preferences_stamp() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then new.memory_epoch:=0;
  else
    if new.user_id<>old.user_id then raise exception 'Dono imutável'; end if;
    new.memory_epoch:=old.memory_epoch+case when new.memory_enabled<>old.memory_enabled or new.retention_days<>old.retention_days then 1 else 0 end;
  end if;
  new.updated_at:=now(); return new;
end; $$;
create trigger prisma_preferences_stamp before insert or update on public.prisma_preferences for each row execute function public.prisma_preferences_stamp();
create function public.prisma_activity_stamp() returns trigger language plpgsql set search_path='' as $$
begin new.last_seen_at:=now(); return new; end; $$;
create trigger prisma_activity_stamp before insert or update on public.prisma_activity for each row execute function public.prisma_activity_stamp();

create function public.prisma_touch_activity() returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Login obrigatório' using errcode='42501'; end if;
  if not exists(select 1 from public.prisma_preferences where user_id=auth.uid() and inactivity_enabled) then return false; end if;
  insert into public.prisma_activity(user_id) values(auth.uid()) on conflict(user_id) do update set user_id=excluded.user_id;
  return true;
end; $$;
create function public.prisma_clear_memory() returns integer language plpgsql security invoker set search_path='' as $$
declare v_enabled boolean; v_count integer;
begin
  if auth.uid() is null then raise exception 'Login obrigatório' using errcode='42501'; end if;
  select memory_enabled into v_enabled from public.prisma_preferences where user_id=auth.uid() for update;
  -- Troca de epoch invalida respostas pendentes. Não reativa memória previamente desligada.
  if v_enabled then update public.prisma_preferences set memory_enabled=false where user_id=auth.uid(); end if;
  delete from public.prisma_turns where user_id=auth.uid(); get diagnostics v_count=row_count;
  if v_enabled then update public.prisma_preferences set memory_enabled=true where user_id=auth.uid(); end if;
  return v_count;
end; $$;
create function public.prisma_save_turn(p_request_id uuid,p_epoch integer,p_question text,p_answer text,p_sources text[],p_mode text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.prisma_preferences;
begin
  if auth.uid() is null then raise exception 'Login obrigatório' using errcode='42501'; end if;
  select * into p from public.prisma_preferences where user_id=auth.uid() for update;
  if not found or not p.memory_enabled or p.memory_epoch<>p_epoch then return false; end if;
  insert into public.prisma_turns(user_id,request_id,memory_epoch,question,answer,source_ids,mode)
    values(auth.uid(),p_request_id,p_epoch,p_question,p_answer,p_sources,p_mode) on conflict(user_id,request_id) do nothing;
  return true;
end; $$;
create function public.prisma_read_progress() returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare p public.profiles; v_today date; v_yesterday date; m public.metricas_diarias; s public.streaks; v_missing integer;
begin
  if auth.uid() is null then raise exception 'Login obrigatório' using errcode='42501'; end if;
  if not exists(select 1 from public.prisma_preferences where user_id=auth.uid() and share_progress) then raise exception 'Consentimento necessário' using errcode='42501'; end if;
  select * into p from public.profiles where id=auth.uid();
  if not found then return jsonb_build_object('available',false); end if;
  v_today:=(now() at time zone p.timezone)::date; v_yesterday:=v_today-1;
  select * into m from public.metricas_diarias where user_id=auth.uid() and data=v_today;
  select * into s from public.streaks where user_id=auth.uid();
  select 7-count(distinct data)::integer into v_missing from public.metricas_diarias where user_id=auth.uid() and data between v_today-6 and v_today;
  return jsonb_build_object('available',true,'date',v_today,'recordedToday',m.id is not null,'daysWithoutRecordsLast7',v_missing,
    'currentStreak',case when s.last_success_date in(v_today,v_yesterday) then coalesce(s.current_streak,0) else 0 end,
    'longestStreak',coalesce(s.longest_streak,0),
    'progressPercent',case when m.id is null then null else jsonb_build_object(
      'sleep',round(least(100,100*m.horas_sono/nullif(m.meta_sono_dia,0))),
      'food',case when m.refeicoes_total=0 then null else round(least(100,10000*m.refeicoes_saudaveis::numeric/nullif(m.refeicoes_total*m.meta_alimentacao_dia,0))) end,
      'exercise',round(least(100,100*m.atividade_fisica_minutos::numeric/nullif(m.meta_exercicio_dia,0))),
      'water',round(least(100,100*m.agua_ml::numeric/nullif(m.meta_agua_ml_dia,0)))) end);
end; $$;
create function public.prisma_claim_inactivity() returns table(user_id uuid,inactive_since timestamptz)
language sql security invoker set search_path='' as $$
  insert into public.prisma_inactivity_notices(user_id,inactive_since)
  select p.user_id,greatest(a.last_seen_at,coalesce(m.last_record,a.last_seen_at))
  from public.prisma_preferences p join public.prisma_activity a on a.user_id=p.user_id
  left join lateral(select max(atualizado_em) as last_record from public.metricas_diarias where user_id=p.user_id) m on true
  where p.inactivity_enabled and greatest(a.last_seen_at,coalesce(m.last_record,a.last_seen_at))<=now()-interval '14 days'
    and exists(select 1 from public.push_subscriptions ps where ps.user_id=p.user_id and ps.enabled)
  on conflict do nothing returning prisma_inactivity_notices.user_id,prisma_inactivity_notices.inactive_since;
$$;
create function public.prisma_cleanup_expired() returns integer language plpgsql security invoker set search_path='' as $$
declare v_count integer;
begin
  delete from public.prisma_turns t using public.prisma_preferences p where t.user_id=p.user_id and t.created_at<=now()-make_interval(days=>p.retention_days);
  get diagnostics v_count=row_count; return v_count;
end; $$;
revoke execute on function public.prisma_preferences_stamp(),public.prisma_activity_stamp(),public.prisma_touch_activity(),public.prisma_clear_memory(),public.prisma_save_turn(uuid,integer,text,text,text[],text),public.prisma_read_progress(),public.prisma_claim_inactivity(),public.prisma_cleanup_expired() from public,anon,authenticated;
grant execute on function public.prisma_touch_activity(),public.prisma_clear_memory(),public.prisma_save_turn(uuid,integer,text,text,text[],text),public.prisma_read_progress() to authenticated;
grant execute on function public.prisma_claim_inactivity(),public.prisma_cleanup_expired() to service_role;
commit;
