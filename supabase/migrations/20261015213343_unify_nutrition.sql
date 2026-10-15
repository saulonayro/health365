-- Alimentação passa a registro descritivo de calorias, nunca uma meta.
-- Não converte, remove ou altera métricas/refeições anteriores. A sequência é
-- recalculada a partir de sono, exercício e água na próxima sincronização.
begin;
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
      least(1,m.atividade_fisica_minutos::numeric/m.meta_exercicio_dia) as exercicio,
      least(1,m.agua_ml::numeric/m.meta_agua_ml_dia) as agua
    from public.metricas_diarias m where m.user_id=v_uid and m.data<=v_today
  ), scored as (
    select *, (sono>=0.7)::int+(exercicio>=0.7)::int+(agua>=0.7)::int as goals from progress
  )
  insert into public.streak_days(user_id,data,goals_met,success,progress)
    select v_uid,data,goals,goals>=2,jsonb_build_object('sono',sono,'exercicio',exercicio,'agua',agua) from scored
    on conflict(user_id,data) do update set goals_met=excluded.goals_met,success=excluded.success,
      progress=excluded.progress,atualizado_em=now();
  update public.streak_days d set goals_met=0,success=false,
    progress='{"sono":0,"exercicio":0,"agua":0}',atualizado_em=now()
    where d.user_id=v_uid and not exists(select 1 from public.metricas_diarias m where m.user_id=v_uid and m.data=d.data);
  insert into public.streak_days(user_id,data,goals_met,success,progress)
    values(v_uid,p_date,0,false,'{"sono":0,"exercicio":0,"agua":0}') on conflict(user_id,data) do nothing;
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
    'longestStreak',v_longest,'progress',v_day.progress,'ruleVersion',2,'goalCount',3);
end;
$$;
-- CREATE OR REPLACE preserva grants; tornar o contrato explícito sem ampliar acesso.
revoke all on function health365_private.sync_my_streak(date) from public,anon,service_role;
grant execute on function health365_private.sync_my_streak(date) to authenticated;
commit;
