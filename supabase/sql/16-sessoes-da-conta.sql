-- Extensão local após 14. Não executar 15 para habilitar este recurso.
-- Logout global usa o SDK. Logout individual replica o DELETE da implementação
-- oficial LogoutSession, limitado ao dono e impedindo encerrar a sessão atual.
begin;

-- Falhar antes de publicar se a instalação não oferece os mesmos contratos
-- conferidos no Auth. Não alterar ACL/estrutura de tabelas gerenciadas.
do $preflight$
begin
  if not has_table_privilege(current_user,'auth.sessions','SELECT') or not has_table_privilege(current_user,'auth.sessions','DELETE') then
    raise exception 'O dono da extensão não possui o contrato de sessões necessário.';
  end if;
  if not exists(select 1 from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attname='session_id'
    join pg_catalog.pg_attribute b on b.attrelid=c.confrelid and b.attname='id'
    where c.contype='f' and c.conrelid='auth.refresh_tokens'::regclass and c.confrelid='auth.sessions'::regclass
      and c.confdeltype='c' and c.conkey=array[a.attnum] and c.confkey=array[b.attnum]) then
    raise exception 'O contrato de remoção dos refresh tokens precisa ser conferido.';
  end if;
end;
$preflight$;

-- Identificação opcional, sem dados de hardware nem autoridade de autorização.
-- Ciclo de vida é o da sessão Auth; não mantém histórico de aparelhos removidos.
create table health365_private.session_devices (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  kind text not null check(kind in ('computer','laptop','phone','tablet','watch'))
);
alter table health365_private.session_devices enable row level security;
revoke all on health365_private.session_devices from public,anon,authenticated,service_role;

create function health365_private.session_active() returns boolean
language plpgsql stable security definer set search_path='' as $$
declare v_claim text:=coalesce(auth.jwt()->>'session_id',''); v_session uuid;
begin
  if v_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  v_session:=v_claim::uuid;
  return exists(select 1 from auth.sessions s where s.id=v_session and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()));
end;
$$;
revoke all on function health365_private.session_active() from public,anon,authenticated,service_role;
grant execute on function health365_private.session_active() to authenticated;

-- As políticas restritivas/RPCs do 14 já consomem este dono. O JWT antigo de
-- uma sessão removida pelo Auth não continua autorizado nos dados protegidos.
create or replace function health365_private.mfa_allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select health365_private.session_active() and (
    not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
    or coalesce(auth.jwt()->>'aal','aal1')='aal2');
$$;

create function health365_private.list_my_sessions(p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_current uuid; v_total integer; v_rows jsonb;
begin
  perform health365_private.require_mfa();
  if p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Página inválida.' using errcode='23514'; end if;
  v_current:=(auth.jwt()->>'session_id')::uuid;
  select count(*) into v_total from auth.sessions s where s.user_id=v_uid and (s.not_after is null or s.not_after>now());
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'current',x.id=v_current,
    'createdAt',x.created_at,'refreshedAt',x.refreshed_at at time zone 'UTC','userAgent',left(coalesce(x.user_agent,''),512),
    'deviceKind',(select d.kind from health365_private.session_devices d where d.session_id=x.id))
    order by (x.id=v_current) desc,x.created_at desc,x.id desc),'[]'::jsonb) into v_rows
  from (select s.id,s.created_at,s.refreshed_at,s.user_agent from auth.sessions s
    where s.user_id=v_uid and (s.not_after is null or s.not_after>now())
    order by (s.id=v_current) desc,s.created_at desc,s.id desc limit 10 offset p_offset) x;
  return jsonb_build_object('version',1,'owner',v_uid,'currentSession',v_current,'offset',p_offset,'total',v_total,'sessions',v_rows);
end;
$$;
create function public.list_my_sessions(p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$select health365_private.list_my_sessions(p_offset);$$;
revoke all on function health365_private.list_my_sessions(integer),public.list_my_sessions(integer) from public,anon,authenticated,service_role;
grant execute on function health365_private.list_my_sessions(integer),public.list_my_sessions(integer) to authenticated;

create function health365_private.set_my_session_kind(p_session uuid,p_kind text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform health365_private.require_mfa();
  if p_kind is not null and p_kind not in ('computer','laptop','phone','tablet','watch') then
    raise exception 'Tipo inválido.' using errcode='23514';
  end if;
  perform 1 from auth.sessions where id=p_session and user_id=auth.uid() and (not_after is null or not_after>now()) for update;
  if not found then raise exception 'Sessão indisponível.' using errcode='42501'; end if;
  if p_kind is null then delete from health365_private.session_devices where session_id=p_session;
  else insert into health365_private.session_devices(session_id,kind) values(p_session,p_kind)
    on conflict(session_id) do update set kind=excluded.kind;
  end if;
  return jsonb_build_object('session',p_session,'deviceKind',p_kind);
end;
$$;
create function public.set_my_session_kind(p_session uuid,p_kind text) returns jsonb
language sql security invoker set search_path='' as $$select health365_private.set_my_session_kind(p_session,p_kind);$$;
revoke all on function health365_private.set_my_session_kind(uuid,text),public.set_my_session_kind(uuid,text) from public,anon,authenticated,service_role;
grant execute on function health365_private.set_my_session_kind(uuid,text),public.set_my_session_kind(uuid,text) to authenticated;

create function health365_private.revoke_my_session(p_session uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_current uuid;
begin
  perform health365_private.require_mfa();
  v_current:=(auth.jwt()->>'session_id')::uuid;
  if p_session is null or p_session=v_current then raise exception 'Use Sair da conta neste dispositivo.' using errcode='23514'; end if;
  -- Sem consulta de outro dono: ausente/alheia têm o mesmo resultado idempotente.
  -- Refresh tokens ligados são removidos pelo FK ON DELETE CASCADE do Auth.
  delete from auth.sessions where id=p_session and user_id=v_uid;
  return jsonb_build_object('session',p_session,'revoked',true);
end;
$$;
create function public.revoke_my_session(p_session uuid) returns jsonb
language sql security invoker set search_path='' as $$select health365_private.revoke_my_session(p_session);$$;
revoke all on function health365_private.revoke_my_session(uuid),public.revoke_my_session(uuid) from public,anon,authenticated,service_role;
grant execute on function health365_private.revoke_my_session(uuid),public.revoke_my_session(uuid) to authenticated;

create or replace function public.account_capabilities() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('version',1,'mfaAllowed',health365_private.mfa_allowed(),'sessionsVersion',1,
    'sessionActive',health365_private.session_active(),
    'avatarsPrivate',not coalesce((select public from storage.buckets where id='avatars'),true)) where auth.uid() is not null;
$$;
commit;
