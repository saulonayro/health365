-- Extensão aditiva. Requer 01-instalar-health365.sql; não reinstala nem apaga dados.
begin;
create table public.treinos_realizados (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null,
  segundos integer not null check(segundos between 0 and 86400),
  credito_data date not null,
  credito_minutos integer not null check(credito_minutos between 0 and 1440),
  created_at timestamptz not null default now()
);
create index treinos_realizados_owner_date on public.treinos_realizados(user_id,credito_data);
alter table public.treinos_realizados enable row level security;
create policy treinos_realizados_owner_read on public.treinos_realizados for select to authenticated
  using(user_id=(select auth.uid()));
revoke all on public.treinos_realizados from public,anon,authenticated,service_role;
grant select on public.treinos_realizados to authenticated;
create function health365_private.finish_workout(p_id uuid,p_inicio timestamptz,p_fim timestamptz,p_segundos integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_zone text; v_day date; v_minutes integer; v_total integer;
  v_previous public.treinos_realizados%rowtype;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  -- Mesmo lock das caminhadas/corridas: créditos simultâneos não perdem atualizações.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  if p_id is null or p_inicio is null or p_fim is null or p_segundos is null
    or not isfinite(p_inicio) or not isfinite(p_fim) or p_inicio>p_fim
    or p_fim>now()+interval '5 minutes' or p_fim-p_inicio>interval '24 hours'
    or p_segundos<0 or p_segundos>floor(extract(epoch from p_fim-p_inicio)) then
    raise exception 'Tempo inválido. Confira o relógio e a duração do treino.' using errcode='23514';
  end if;
  select timezone into v_zone from public.profiles where id=v_uid and perfil_completo;
  if v_zone is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
  v_day:=(p_inicio at time zone v_zone)::date;
  if v_day>(now() at time zone v_zone)::date then raise exception 'Treino futuro não permitido.' using errcode='23514'; end if;
  select * into v_previous from public.treinos_realizados where id=p_id;
  if found then
    if v_previous.user_id<>v_uid then raise exception 'Sessão não pertence à conta.' using errcode='42501'; end if;
    if v_previous.inicio<>p_inicio or v_previous.fim<>p_fim or v_previous.segundos<>p_segundos then
      raise exception 'Esta conclusão já tem outro tempo confirmado.' using errcode='23514';
    end if;
    select atividade_fisica_minutos into v_total from public.metricas_diarias where user_id=v_uid and data=v_previous.credito_data;
    return jsonb_build_object('workoutId',p_id,'alreadyCompleted',true,'creditedDate',v_previous.credito_data,
      'exerciseMinutesAdded',v_previous.credito_minutos,'exerciseMinutesTotal',v_total);
  end if;
  v_minutes:=floor(p_segundos::numeric/60)::integer;
  insert into public.metricas_diarias(user_id,data,atividade_fisica_minutos) values(v_uid,v_day,v_minutes)
    on conflict(user_id,data) do update set atividade_fisica_minutos=public.metricas_diarias.atividade_fisica_minutos+excluded.atividade_fisica_minutos
    returning atividade_fisica_minutos into v_total;
  insert into public.treinos_realizados(id,user_id,inicio,fim,segundos,credito_data,credito_minutos)
    values(p_id,v_uid,p_inicio,p_fim,p_segundos,v_day,v_minutes);
  return jsonb_build_object('workoutId',p_id,'alreadyCompleted',false,'creditedDate',v_day,
    'exerciseMinutesAdded',v_minutes,'exerciseMinutesTotal',v_total);
end;
$$;
create function public.finish_workout(p_id uuid,p_inicio timestamptz,p_fim timestamptz,p_segundos integer)
returns jsonb language sql security invoker set search_path='' as $$
  select health365_private.finish_workout(p_id,p_inicio,p_fim,p_segundos);
$$;
revoke all on function health365_private.finish_workout(uuid,timestamptz,timestamptz,integer),public.finish_workout(uuid,timestamptz,timestamptz,integer) from public,anon,authenticated,service_role;
grant execute on function health365_private.finish_workout(uuid,timestamptz,timestamptz,integer),public.finish_workout(uuid,timestamptz,timestamptz,integer) to authenticated;
commit;
