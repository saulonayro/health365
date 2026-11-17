-- Reviewed extension for Android background activity tracking.
-- Apply to the Health365 homologation project only; keep production untouched until phone validation.
begin;

alter table public.atividade_pontos add column if not exists segment_start boolean not null default false;

create or replace function health365_private.finish_activity_active(
  p_atividade_id uuid,p_fim timestamptz,p_distancia_metros numeric,p_data date,p_duracao_ativa_segundos integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_activity public.atividades%rowtype; v_zone text;
  v_elapsed integer; v_seconds integer; v_minutes integer; v_session_ok boolean;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  -- Keep optional local security extensions intact when present.
  if to_regprocedure('health365_private.require_mfa()') is not null then execute 'select health365_private.require_mfa()'; end if;
  if to_regprocedure('health365_private.session_active()') is not null then
    execute 'select health365_private.session_active()' into v_session_ok;
    if not coalesce(v_session_ok,false) then raise exception 'Sessão indisponível.' using errcode='42501'; end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select * into v_activity from public.atividades where id=p_atividade_id and user_id=v_uid for update;
  if not found then raise exception 'Atividade não encontrada para esta conta.' using errcode='42501'; end if;
  if v_activity.status='concluida' then
    return jsonb_build_object('activityId',v_activity.id,'alreadyCompleted',true,'exerciseMinutesAdded',v_activity.credito_minutos,'creditedDate',v_activity.credito_data);
  end if;
  if v_activity.status<>'em_andamento' then raise exception 'Atividade não pode ser concluída neste estado.' using errcode='23514'; end if;
  select timezone into v_zone from public.profiles where id=v_uid and perfil_completo;
  if v_zone is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
  if p_fim is null or not isfinite(p_fim) or p_fim<v_activity.inicio or p_fim>now()+interval '5 minutes'
    or p_fim-v_activity.inicio>interval '24 hours' then raise exception 'Duração inválida.' using errcode='23514'; end if;
  v_elapsed:=floor(extract(epoch from p_fim-v_activity.inicio))::integer;
  if p_duracao_ativa_segundos is null or p_duracao_ativa_segundos<0 or p_duracao_ativa_segundos>v_elapsed then
    raise exception 'Duração ativa inválida.' using errcode='23514'; end if;
  if p_distancia_metros is null or not(p_distancia_metros between 0 and 1000000) then raise exception 'Distância inválida.' using errcode='23514'; end if;
  if p_data is null or not isfinite(p_data) or p_data<>(v_activity.inicio at time zone v_zone)::date or p_data>(now() at time zone v_zone)::date then
    raise exception 'Dia da atividade difere do início no fuso do perfil.' using errcode='23514'; end if;
  v_seconds:=p_duracao_ativa_segundos;v_minutes:=floor(v_seconds::numeric/60)::integer;
  if v_seconds=0 and p_distancia_metros>0 then raise exception 'Distância com duração ativa zero.' using errcode='23514'; end if;
  insert into public.metricas_diarias(user_id,data,atividade_fisica_minutos) values(v_uid,p_data,v_minutes)
    on conflict(user_id,data) do update set atividade_fisica_minutos=public.metricas_diarias.atividade_fisica_minutos+excluded.atividade_fisica_minutos;
  update public.atividades set fim=p_fim,status='concluida',duracao_segundos=v_seconds,distancia_metros=round(p_distancia_metros,2),
    credito_data=p_data,credito_minutos=v_minutes,
    ritmo_medio_seg_km=case when p_distancia_metros>0 then round(v_seconds*1000/p_distancia_metros,2) end,
    velocidade_media_kmh=case when v_seconds>0 then round(p_distancia_metros*3.6/v_seconds,2) else 0 end
    where id=v_activity.id;
  return jsonb_build_object('activityId',v_activity.id,'alreadyCompleted',false,'exerciseMinutesAdded',v_minutes,'creditedDate',p_data);
end;
$$;

create or replace function health365_private.cancel_activity(p_atividade_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_status text;v_session_ok boolean;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  if to_regprocedure('health365_private.require_mfa()') is not null then execute 'select health365_private.require_mfa()'; end if;
  if to_regprocedure('health365_private.session_active()') is not null then
    execute 'select health365_private.session_active()' into v_session_ok;
    if not coalesce(v_session_ok,false) then raise exception 'Sessão indisponível.' using errcode='42501'; end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select status into v_status from public.atividades where id=p_atividade_id and user_id=v_uid for update;
  if not found then raise exception 'Atividade não encontrada para esta conta.' using errcode='42501'; end if;
  if v_status='cancelada' then return jsonb_build_object('activityId',p_atividade_id,'cancelled',true,'alreadyCancelled',true); end if;
  if v_status<>'em_andamento' then raise exception 'Atividade não pode ser descartada neste estado.' using errcode='23514'; end if;
  delete from public.atividade_pontos where atividade_id=p_atividade_id and user_id=v_uid;
  update public.atividades set status='cancelada' where id=p_atividade_id and user_id=v_uid;
  return jsonb_build_object('activityId',p_atividade_id,'cancelled',true,'alreadyCancelled',false);
end;
$$;

create or replace function public.finish_activity_active(
  p_atividade_id uuid,p_fim timestamptz,p_distancia_metros numeric,p_data date,p_duracao_ativa_segundos integer
) returns jsonb language sql security invoker set search_path='' as $$
  select health365_private.finish_activity_active(p_atividade_id,p_fim,p_distancia_metros,p_data,p_duracao_ativa_segundos);
$$;
create or replace function public.cancel_activity(p_atividade_id uuid) returns jsonb
language sql security invoker set search_path='' as $$ select health365_private.cancel_activity(p_atividade_id); $$;

revoke all on function health365_private.finish_activity_active(uuid,timestamptz,numeric,date,integer),
  health365_private.cancel_activity(uuid),public.finish_activity_active(uuid,timestamptz,numeric,date,integer),
  public.cancel_activity(uuid) from public,anon,authenticated,service_role;
grant execute on function health365_private.finish_activity_active(uuid,timestamptz,numeric,date,integer),
  health365_private.cancel_activity(uuid),public.finish_activity_active(uuid,timestamptz,numeric,date,integer),public.cancel_activity(uuid) to authenticated;
commit;
