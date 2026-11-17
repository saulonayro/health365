-- Publicada somente no Health365 em 15/10/2026: 20261015234757_wear_os_sessions_v1.
-- Requer 01 e 08 existentes. Não reinstalar o banco nem reaplicar esta extensão.
-- Origem é procedência declarada pelo cliente, NÃO atestado de precisão do sensor.
begin;
create table public.relogios_dispositivos (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  node_id text not null check(length(node_id) between 1 and 128),
  nome text not null check(length(nome) between 1 and 80),
  simulado boolean not null,
  criado_em timestamptz not null default now(),
  primary key(user_id,id)
);
create table public.relogios_sessoes (
  user_id uuid not null,
  dispositivo_id uuid not null,
  id uuid not null,
  inicio timestamptz not null,
  fim timestamptz not null check(fim>inicio and fim-inicio<=interval '24 hours'),
  data date not null,
  minutos integer not null check(minutos between 0 and 1440),
  estado text not null check(estado in ('simulation','review','credited','included')),
  payload jsonb not null,
  criado_em timestamptz not null default now(),
  primary key(user_id,dispositivo_id,id),
  foreign key(user_id,dispositivo_id) references public.relogios_dispositivos(user_id,id) on delete cascade
);
create index relogios_sessoes_owner_day on public.relogios_sessoes(user_id,data,inicio);
alter table public.relogios_dispositivos enable row level security;
alter table public.relogios_sessoes enable row level security;
create policy relogios_dispositivos_read on public.relogios_dispositivos for select to authenticated using(user_id=(select auth.uid()));
create policy relogios_sessoes_read on public.relogios_sessoes for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.relogios_dispositivos,public.relogios_sessoes from public,anon,authenticated,service_role;
grant select on public.relogios_dispositivos,public.relogios_sessoes to authenticated;

create function health365_private.watch_overlap(p_uid uuid,p_inicio timestamptz,p_fim timestamptz)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.relogios_sessoes where user_id=p_uid and estado='credited' and inicio<p_fim and fim>p_inicio)
    or exists(select 1 from public.treinos_realizados where user_id=p_uid and inicio<p_fim and fim>p_inicio)
    or exists(select 1 from public.atividades where user_id=p_uid and status<>'cancelada' and inicio<p_fim and coalesce(fim,'infinity'::timestamptz)>p_inicio);
$$;
revoke all on function health365_private.watch_overlap(uuid,timestamptz,timestamptz) from public,anon,authenticated,service_role;

create function health365_private.register_watch_device(p_device uuid,p_node text,p_name text,p_simulated boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_device public.relogios_dispositivos%rowtype;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  if p_device is null or p_node is null or length(p_node) not between 1 and 128 or p_name is null or length(trim(p_name)) not between 1 and 80 or p_simulated is null then raise exception 'Dispositivo inválido.' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select * into v_device from public.relogios_dispositivos where user_id=v_uid and id=p_device;
  if found then
    if v_device.node_id<>p_node or v_device.simulado<>p_simulated then raise exception 'Vínculo já possui outra origem.' using errcode='23514'; end if;
  else
    if (select count(*) from public.relogios_dispositivos where user_id=v_uid)>=20 then raise exception 'Limite de vínculos atingido.' using errcode='23514'; end if;
    insert into public.relogios_dispositivos(user_id,id,node_id,nome,simulado) values(v_uid,p_device,p_node,trim(p_name),p_simulated);
  end if;
  return jsonb_build_object('deviceId',p_device);
end; $$;

create function health365_private.ingest_watch_session(p_device uuid,p_session jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_device public.relogios_dispositivos%rowtype; v_old public.relogios_sessoes%rowtype;
  v_id uuid; v_start timestamptz; v_end timestamptz; v_zone text; v_day date; v_total integer:=0;
  v_state text; v_minutes integer; v_hr jsonb; v_key text; v_value numeric;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select * into v_device from public.relogios_dispositivos where user_id=v_uid and id=p_device;
  if not found then raise exception 'Autorize primeiro a conexão com este relógio.' using errcode='42501'; end if;
  if p_session is null or jsonb_typeof(p_session)<>'object' or octet_length(p_session::text)>8192 then raise exception 'Sessão inválida.' using errcode='23514'; end if;
  if (select count(*) from jsonb_object_keys(p_session))<>15 or not p_session ?& array['version','sessionId','channel','owner','type','startedAt','endedAt','activeSeconds','distanceMeters','steps','energyKcal','energyKind','heartRate','simulated','interrupted'] then raise exception 'Contrato não suportado.' using errcode='23514'; end if;
  if jsonb_typeof(p_session->'owner')<>'string' or jsonb_typeof(p_session->'channel')<>'string' or jsonb_typeof(p_session->'sessionId')<>'string' then raise exception 'Vínculo ausente.' using errcode='42501'; end if;
  if p_session->>'version'<>'1' or jsonb_typeof(p_session->'version')<>'number' or (p_session->>'owner')::uuid<>v_uid or (p_session->>'channel')::uuid<>p_device then raise exception 'Vínculo da sessão inválido.' using errcode='42501'; end if;
  if coalesce(p_session->>'type','') not in ('caminhada','corrida') or jsonb_typeof(p_session->'simulated')<>'boolean' or jsonb_typeof(p_session->'interrupted')<>'boolean' or (p_session->>'simulated')::boolean<>v_device.simulado then raise exception 'Origem ou tipo inválido.' using errcode='23514'; end if;
  foreach v_key in array array['startedAt','endedAt','activeSeconds'] loop
    if jsonb_typeof(p_session->v_key)<>'number' then raise exception 'Tempo inválido.' using errcode='23514'; end if;
    v_value:=(p_session->>v_key)::numeric;
    if v_value<>trunc(v_value) or v_value<0 or v_value>9007199254740991 then raise exception 'Tempo inválido.' using errcode='23514'; end if;
  end loop;
  if (p_session->>'startedAt')::numeric<946684800000 or (p_session->>'endedAt')::numeric>(extract(epoch from now())*1000)+300000 then raise exception 'Data inválida.' using errcode='23514'; end if;
  v_start:=to_timestamp((p_session->>'startedAt')::double precision/1000); v_end:=to_timestamp((p_session->>'endedAt')::double precision/1000);
  if v_end<=v_start or v_end-v_start>interval '24 hours' or v_start<now()-interval '31 days' or (p_session->>'activeSeconds')::numeric>floor(extract(epoch from v_end-v_start)) then raise exception 'Duração inválida.' using errcode='23514'; end if;
  foreach v_key in array array['distanceMeters','steps','energyKcal'] loop
    if p_session->v_key<>'null'::jsonb then
      if jsonb_typeof(p_session->v_key)<>'number' then raise exception 'Unidade inválida.' using errcode='23514'; end if;
      v_value:=(p_session->>v_key)::numeric;
      if v_value<0 or v_value>(case when v_key='energyKcal' then 20000 else 1000000 end) or (v_key='steps' and v_value<>trunc(v_value)) then raise exception 'Métrica inválida.' using errcode='23514'; end if;
    end if;
  end loop;
  if (p_session->'energyKcal'='null'::jsonb and p_session->'energyKind'<>'null'::jsonb) or (p_session->'energyKcal'<>'null'::jsonb and coalesce(p_session->>'energyKind','') not in ('active','total')) then raise exception 'Gasto energético precisa de tipo explícito.' using errcode='23514'; end if;
  v_hr:=p_session->'heartRate';
  if v_hr<>'null'::jsonb then
    if jsonb_typeof(v_hr)<>'object' then raise exception 'BPM inválido.' using errcode='23514'; end if;
    if (select count(*) from jsonb_object_keys(v_hr))<>4 or not v_hr ?& array['min','max','mean','count'] then raise exception 'BPM incompleto.' using errcode='23514'; end if;
    foreach v_key in array array['min','max','mean','count'] loop
      if jsonb_typeof(v_hr->v_key)<>'number' then raise exception 'BPM inválido.' using errcode='23514'; end if;
    end loop;
    if (v_hr->>'min')::numeric<20 or (v_hr->>'max')::numeric>300 or (v_hr->>'min')::numeric>(v_hr->>'max')::numeric or (v_hr->>'mean')::numeric not between (v_hr->>'min')::numeric and (v_hr->>'max')::numeric or (v_hr->>'count')::numeric not between 1 and 100000 or (v_hr->>'count')::numeric<>trunc((v_hr->>'count')::numeric) then raise exception 'BPM inválido.' using errcode='23514'; end if;
  end if;
  v_id:=(p_session->>'sessionId')::uuid;
  select * into v_old from public.relogios_sessoes where user_id=v_uid and dispositivo_id=p_device and id=v_id;
  if found then
    if v_old.payload<>p_session then raise exception 'Sessão repetida com conteúdo diferente.' using errcode='23514'; end if;
    select coalesce(atividade_fisica_minutos,0) into v_total from public.metricas_diarias where user_id=v_uid and data=v_old.data;
    return jsonb_build_object('sessionId',v_id,'state',v_old.estado,'creditedDate',v_old.data,'exerciseMinutesTotal',coalesce(v_total,0),'replayed',true);
  end if;
  select timezone into v_zone from public.profiles where id=v_uid and perfil_completo;
  if v_zone is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
  v_day:=(v_start at time zone v_zone)::date; v_minutes:=floor((p_session->>'activeSeconds')::numeric/60)::integer;
  select coalesce(atividade_fisica_minutos,0) into v_total from public.metricas_diarias where user_id=v_uid and data=v_day;
  v_total:=coalesce(v_total,0);
  v_state:=case when v_device.simulado then 'simulation' when (p_session->>'interrupted')::boolean or v_total<>0 or health365_private.watch_overlap(v_uid,v_start,v_end) then 'review' else 'credited' end;
  if v_state='credited' then
    insert into public.metricas_diarias(user_id,data,atividade_fisica_minutos) values(v_uid,v_day,v_minutes)
      on conflict(user_id,data) do update set atividade_fisica_minutos=public.metricas_diarias.atividade_fisica_minutos+excluded.atividade_fisica_minutos where public.metricas_diarias.atividade_fisica_minutos=0 returning atividade_fisica_minutos into v_total;
    if v_total is null then
      v_state:='review';
      select atividade_fisica_minutos into v_total from public.metricas_diarias where user_id=v_uid and data=v_day;
    end if;
  end if;
  insert into public.relogios_sessoes(user_id,dispositivo_id,id,inicio,fim,data,minutos,estado,payload) values(v_uid,p_device,v_id,v_start,v_end,v_day,v_minutes,v_state,p_session);
  return jsonb_build_object('sessionId',v_id,'state',v_state,'creditedDate',v_day,'exerciseMinutesTotal',v_total,'replayed',false);
end; $$;

create function health365_private.resolve_watch_session(p_device uuid,p_session uuid,p_action text,p_expected_total integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_row public.relogios_sessoes%rowtype; v_total integer;
begin
  if v_uid is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('add','included') or p_expected_total is null or p_expected_total not between 0 and 1440 then raise exception 'Decisão inválida.' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select * into v_row from public.relogios_sessoes where user_id=v_uid and dispositivo_id=p_device and id=p_session;
  if not found then raise exception 'Registro não pertence à conta.' using errcode='42501'; end if;
  select coalesce(atividade_fisica_minutos,0) into v_total from public.metricas_diarias where user_id=v_uid and data=v_row.data; v_total:=coalesce(v_total,0);
  if v_row.estado='simulation' then raise exception 'Simulação não pode virar registro real.' using errcode='23514'; end if;
  if v_row.estado<>'review' then
    if (p_action='add' and v_row.estado<>'credited') or (p_action='included' and v_row.estado<>'included') then raise exception 'Registro já foi resolvido de outra forma.' using errcode='23514'; end if;
  else
    if v_total<>p_expected_total then raise exception 'O total mudou. Atualize antes de confirmar.' using errcode='40001'; end if;
    if p_action='add' then
      if health365_private.watch_overlap(v_uid,v_row.inicio,v_row.fim) then raise exception 'O período já possui outra atividade. Não somar novamente.' using errcode='23514'; end if;
      insert into public.metricas_diarias(user_id,data,atividade_fisica_minutos) values(v_uid,v_row.data,v_row.minutos)
        on conflict(user_id,data) do update set atividade_fisica_minutos=public.metricas_diarias.atividade_fisica_minutos+excluded.atividade_fisica_minutos where public.metricas_diarias.atividade_fisica_minutos=p_expected_total returning atividade_fisica_minutos into v_total;
      if v_total is null then raise exception 'O total mudou. Atualize antes de confirmar.' using errcode='40001'; end if;
    end if;
    update public.relogios_sessoes set estado=case when p_action='add' then 'credited' else 'included' end where user_id=v_uid and dispositivo_id=p_device and id=p_session returning * into v_row;
  end if;
  return jsonb_build_object('sessionId',p_session,'state',v_row.estado,'creditedDate',v_row.data,'exerciseMinutesTotal',v_total);
end; $$;

create function public.register_watch_device(p_device uuid,p_node text,p_name text,p_simulated boolean) returns jsonb language sql security invoker set search_path='' as $$ select health365_private.register_watch_device(p_device,p_node,p_name,p_simulated); $$;
create function public.ingest_watch_session(p_device uuid,p_session jsonb) returns jsonb language sql security invoker set search_path='' as $$ select health365_private.ingest_watch_session(p_device,p_session); $$;
create function public.resolve_watch_session(p_device uuid,p_session uuid,p_action text,p_expected_total integer) returns jsonb language sql security invoker set search_path='' as $$ select health365_private.resolve_watch_session(p_device,p_session,p_action,p_expected_total); $$;
revoke all on function health365_private.register_watch_device(uuid,text,text,boolean),health365_private.ingest_watch_session(uuid,jsonb),health365_private.resolve_watch_session(uuid,uuid,text,integer),public.register_watch_device(uuid,text,text,boolean),public.ingest_watch_session(uuid,jsonb),public.resolve_watch_session(uuid,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function health365_private.register_watch_device(uuid,text,text,boolean),health365_private.ingest_watch_session(uuid,jsonb),health365_private.resolve_watch_session(uuid,uuid,text,integer),public.register_watch_device(uuid,text,text,boolean),public.ingest_watch_session(uuid,jsonb),public.resolve_watch_session(uuid,uuid,text,integer) to authenticated;

-- Uma conclusão posterior no telefone também não pode creditar o mesmo período.
create function health365_private.guard_watch_overlap() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.relogios_sessoes where user_id=new.user_id and estado='credited' and inicio<new.fim and fim>new.inicio) then raise exception 'Este período já foi registrado pelo relógio. Confira os registros antes de concluir outra atividade.' using errcode='23514'; end if;
  return new;
end; $$;
revoke all on function health365_private.guard_watch_overlap() from public,anon,authenticated,service_role;
create trigger treinos_guard_watch before insert on public.treinos_realizados for each row execute function health365_private.guard_watch_overlap();
create trigger atividades_guard_watch before update of status on public.atividades for each row when(new.status='concluida' and old.status<>'concluida') execute function health365_private.guard_watch_overlap();
commit;
