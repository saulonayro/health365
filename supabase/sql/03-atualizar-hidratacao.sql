-- Health365 — atualização incremental: Vida Social -> Hidratação.
-- Destino exclusivo: qvlrehdgsdlpgjyhllbc.
-- NÃO executar antes da aprovação visual/funcional desta alteração.
-- Não apaga as colunas sociais antigas; isso preserva seus dados e permite reversão.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';
set local search_path = '';

do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.metricas_diarias') is null
     or to_regclass('public.streak_days') is null
     or to_regclass('public.streaks') is null
     or to_regprocedure('health365_private.prepare_metrics()') is null
     or to_regprocedure('health365_private.sync_my_streak(date)') is null then
    raise exception 'Health365: estrutura anterior esperada não foi encontrada. Interrompido sem alterar dados.';
  end if;
end;
$$;

alter table public.profiles add column if not exists meta_agua_ml integer;
update public.profiles
set meta_agua_ml=round(greatest(30,least(300,coalesce(peso,70))) * 35)::integer
where meta_agua_ml is null;
alter table public.profiles alter column meta_agua_ml set default 2450;
alter table public.profiles alter column meta_agua_ml set not null;
do $$
begin
  if not exists(select 1 from pg_catalog.pg_constraint
    where conrelid='public.profiles'::regclass and conname='profiles_meta_agua_ml_valid') then
    alter table public.profiles add constraint profiles_meta_agua_ml_valid
      check(meta_agua_ml between 500 and 15000);
  end if;
end;
$$;

alter table public.metricas_diarias add column if not exists agua_ml integer;
alter table public.metricas_diarias add column if not exists meta_agua_ml_dia integer;
update public.metricas_diarias m
set agua_ml=coalesce(m.agua_ml,0),
    meta_agua_ml_dia=coalesce(m.meta_agua_ml_dia,p.meta_agua_ml)
from public.profiles p
where p.id=m.user_id and (m.agua_ml is null or m.meta_agua_ml_dia is null);
alter table public.metricas_diarias alter column agua_ml set default 0;
alter table public.metricas_diarias alter column agua_ml set not null;
alter table public.metricas_diarias alter column meta_agua_ml_dia set not null;
do $$
begin
  if not exists(select 1 from pg_catalog.pg_constraint
    where conrelid='public.metricas_diarias'::regclass and conname='metricas_agua_ml_valid') then
    alter table public.metricas_diarias add constraint metricas_agua_ml_valid
      check(agua_ml between 0 and 15000);
  end if;
  if not exists(select 1 from pg_catalog.pg_constraint
    where conrelid='public.metricas_diarias'::regclass and conname='metricas_meta_agua_ml_dia_valid') then
    alter table public.metricas_diarias add constraint metricas_meta_agua_ml_dia_valid
      check(meta_agua_ml_dia between 500 and 15000);
  end if;
end;
$$;

create or replace function health365_private.prepare_metrics() returns trigger
language plpgsql set search_path='' as $$
declare v_profile public.profiles%rowtype;
begin
  if tg_op='UPDATE' and (new.user_id<>old.user_id or new.data<>old.data) then
    raise exception 'Dono e data da métrica são imutáveis.' using errcode='23514';
  end if;
  select * into v_profile from public.profiles where id=new.user_id;
  if not found or not v_profile.perfil_completo then
    raise exception 'Conclua o perfil antes de registrar métricas.' using errcode='23514';
  end if;
  if new.data>(now() at time zone v_profile.timezone)::date then
    raise exception 'Métrica futura não permitida.' using errcode='23514';
  end if;
  if tg_op='INSERT' then
    new.meta_sono_dia:=v_profile.meta_sono;
    new.meta_alimentacao_dia:=v_profile.meta_alimentacao;
    new.meta_exercicio_dia:=v_profile.meta_exercicio_minutos;
    new.meta_social_dia:=v_profile.meta_social;
    new.meta_agua_ml_dia:=v_profile.meta_agua_ml;
  end if;
  new.atualizado_em:=now();
  return new;
end;
$$;

create or replace function health365_private.sync_my_streak(p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_today date; v_current integer; v_longest integer; v_last date;
  v_day public.streak_days%rowtype;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select (now() at time zone timezone)::date into v_today from public.profiles where id=v_uid and perfil_completo;
  if v_today is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
  if p_date is null or not isfinite(p_date) or p_date>v_today then raise exception 'Dia inválido para streak.' using errcode='23514'; end if;

  with progress as (
    select m.data,
      least(1,m.horas_sono/m.meta_sono_dia) as sono,
      case when m.refeicoes_total>0 then least(1,100*m.refeicoes_saudaveis::numeric/m.refeicoes_total/m.meta_alimentacao_dia) else 0 end as alimentacao,
      least(1,m.atividade_fisica_minutos::numeric/m.meta_exercicio_dia) as exercicio,
      least(1,m.agua_ml::numeric/m.meta_agua_ml_dia) as agua
    from public.metricas_diarias m where m.user_id=v_uid and m.data<=v_today
  ), scored as (
    select *, (sono>=0.7)::int+(alimentacao>=0.7)::int+(exercicio>=0.7)::int+(agua>=0.7)::int as goals from progress
  )
  insert into public.streak_days(user_id,data,goals_met,success,progress)
    select v_uid,data,goals,goals>=2,jsonb_build_object('sono',sono,'alimentacao',alimentacao,'exercicio',exercicio,'agua',agua) from scored
    on conflict(user_id,data) do update set goals_met=excluded.goals_met,success=excluded.success,
      progress=excluded.progress,atualizado_em=now();

  update public.streak_days d set goals_met=0,success=false,
    progress='{"sono":0,"alimentacao":0,"exercicio":0,"agua":0}',atualizado_em=now()
    where d.user_id=v_uid and not exists(select 1 from public.metricas_diarias m where m.user_id=v_uid and m.data=d.data);
  insert into public.streak_days(user_id,data,goals_met,success,progress)
    values(v_uid,p_date,0,false,'{"sono":0,"alimentacao":0,"exercicio":0,"agua":0}')
    on conflict(user_id,data) do nothing;

  with numbered as (
    select data, data-row_number() over(order by data)::integer as island
    from public.streak_days where user_id=v_uid and success and data<=v_today
  ), runs as (select count(*)::integer as days,max(data) as last_day from numbered group by island)
  select coalesce(max(days) filter(where last_day>=v_today-1),0),coalesce(max(days),0),max(last_day)
    into v_current,v_longest,v_last from runs;
  update public.streaks set current_streak=v_current,longest_streak=v_longest,
    last_success_date=v_last,atualizado_em=now() where user_id=v_uid;
  select * into v_day from public.streak_days where user_id=v_uid and data=p_date;
  return jsonb_build_object('success',v_day.success,'goalsMet',v_day.goals_met,'currentStreak',v_current,
    'longestStreak',v_longest,'progress',v_day.progress);
end;
$$;

-- O frontend novo deixa de escrever os campos sociais, mas eles continuam armazenados.
revoke insert(meta_social),update(meta_social) on public.profiles from authenticated;
revoke insert(interacoes_sociais),update(interacoes_sociais) on public.metricas_diarias from authenticated;
grant insert(meta_agua_ml),update(meta_agua_ml) on public.profiles to authenticated;
grant insert(agua_ml),update(agua_ml) on public.metricas_diarias to authenticated;

-- Valida o contrato antes de confirmar a transação.
do $$
begin
  if not has_column_privilege('authenticated','public.profiles','meta_agua_ml','INSERT')
     or not has_column_privilege('authenticated','public.profiles','meta_agua_ml','UPDATE')
     or not has_column_privilege('authenticated','public.metricas_diarias','agua_ml','INSERT')
     or not has_column_privilege('authenticated','public.metricas_diarias','agua_ml','UPDATE')
     or has_column_privilege('authenticated','public.metricas_diarias','meta_agua_ml_dia','UPDATE') then
    raise exception 'Health365: privilégios da hidratação não ficaram no estado esperado.';
  end if;
end;
$$;

commit;
