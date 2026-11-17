-- Extensão local. Publicar somente após revisar os clientes web/Android compatíveis.
-- Não altera bucket público, não exclui contas nem ativa MFA para ninguém.
begin;

create or replace function health365_private.mfa_allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and (
    not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
    or coalesce(auth.jwt()->>'aal','aal1')='aal2');
$$;
create or replace function health365_private.require_mfa() returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
  if not health365_private.mfa_allowed() then
    raise exception 'Confirme o código do autenticador para continuar.' using errcode='42501';
  end if;
  return true;
end;
$$;
revoke all on function health365_private.mfa_allowed(),health365_private.require_mfa() from public,anon,authenticated,service_role;
grant execute on function health365_private.mfa_allowed(),health365_private.require_mfa() to authenticated;

-- As implementações privilegiadas também precisam do guard: RLS não se aplica
-- ao dono de uma SECURITY DEFINER. Alvos fixos, definição obtida do catálogo,
-- prefixo no primeiro BEGIN e falha fechada em formato inesperado. Idempotente.
do $guard$
declare signature text; oid_target oid; definition text;
begin
  foreach signature in array array[
    'health365_private.finish_activity(uuid,timestamp with time zone,numeric,date)',
    'health365_private.sync_my_streak(date)',
    'health365_private.finish_workout(uuid,timestamp with time zone,timestamp with time zone,integer)',
    'health365_private.save_meal(uuid,uuid,integer,text,date,text,numeric,text)',
    'health365_private.register_watch_device(uuid,text,text,boolean)',
    'health365_private.ingest_watch_session(uuid,jsonb)',
    'health365_private.resolve_watch_session(uuid,uuid,text,integer)'
  ] loop
    oid_target:=to_regprocedure(signature);
    if oid_target is null then
      raise exception 'Implemente primeiro o contrato esperado: %',signature;
    end if;
    if not exists(select 1 from pg_catalog.pg_proc p where p.oid=oid_target and p.prosecdef and p.prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql')) then raise exception 'Implementação incompatível: %',signature; end if;
    definition:=pg_catalog.pg_get_functiondef(oid_target);
    if position('/* health365-mfa-v1 */' in definition)=0 then
      if definition !~* E'\\mbegin\\M' then raise exception 'Implementação incompatível: %',signature; end if;
      definition:=regexp_replace(definition,E'\\mbegin\\M','BEGIN /* health365-mfa-v1 */ PERFORM health365_private.require_mfa();','i');
      execute definition;
    end if;
  end loop;
end;
$guard$;

create table public.refeicoes_favoritas (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null check(length(btrim(nome)) between 1 and 120),
  porcao text not null check(length(btrim(porcao)) between 1 and 160),
  calorias numeric(8,1) not null check(calorias>=0 and calorias<=100000 and calorias<>'NaN'::numeric),
  criado_em timestamptz not null default now()
);
create index refeicoes_favoritas_owner on public.refeicoes_favoritas(user_id,criado_em,id);
create table public.feedback_app (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
  categoria text not null check(categoria in ('erro','sugestao','interface')),
  mensagem text not null check(length(btrim(mensagem)) between 10 and 2000),
  versao text not null check(length(versao) between 1 and 100),
  plataforma text not null check(plataforma in ('web','android')),
  criado_em timestamptz not null default now()
);
create index feedback_app_owner_time on public.feedback_app(user_id,criado_em);
create table public.solicitacoes_exclusao (
  id uuid primary key, user_id uuid not null unique references auth.users(id) on delete cascade,
  estado text not null default 'solicitada' check(estado in ('solicitada','cancelada')),
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
alter table public.refeicoes_favoritas enable row level security;
alter table public.feedback_app enable row level security;
alter table public.solicitacoes_exclusao enable row level security;
revoke all on public.refeicoes_favoritas,public.feedback_app,public.solicitacoes_exclusao from public,anon,authenticated,service_role;
grant select on public.refeicoes_favoritas,public.feedback_app,public.solicitacoes_exclusao to authenticated;
grant all on public.refeicoes_favoritas,public.feedback_app,public.solicitacoes_exclusao to service_role;
create policy own_favorites on public.refeicoes_favoritas for select to authenticated using(user_id=(select auth.uid()));
create policy own_feedback on public.feedback_app for select to authenticated using(user_id=(select auth.uid()));
create policy own_deletion_request on public.solicitacoes_exclusao for select to authenticated using(user_id=(select auth.uid()));

-- Restritivo, portanto não amplia as políticas de propriedade existentes.
do $policies$
declare table_name text;
begin
  foreach table_name in array array['profiles','metricas_diarias','streaks','streak_days','atividades','atividade_pontos','push_subscriptions',
    'prisma_preferences','prisma_turns','prisma_activity','prisma_inactivity_notices','treinos_semanais','treinos_realizados',
    'refeicoes_calorias','relogios_dispositivos','relogios_sessoes','refeicoes_favoritas','feedback_app','solicitacoes_exclusao'] loop
    if to_regclass('public.'||table_name) is not null then
      execute format('create policy health365_mfa on public.%I as restrictive for all to authenticated using((select health365_private.mfa_allowed())) with check((select health365_private.mfa_allowed()))',table_name);
    end if;
  end loop;
end;
$policies$;
create policy health365_avatars_mfa on storage.objects as restrictive for all to authenticated
  using(bucket_id<>'avatars' or (select health365_private.mfa_allowed()))
  with check(bucket_id<>'avatars' or (select health365_private.mfa_allowed()));

create function public.account_capabilities() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('version',1,'mfaAllowed',health365_private.mfa_allowed(),
    'avatarsPrivate',not coalesce((select public from storage.buckets where id='avatars'),true)) where auth.uid() is not null;
$$;

create function public.save_meal_favorite(p_id uuid,p_nome text,p_porcao text,p_calorias numeric,p_remove boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_row public.refeicoes_favoritas;
begin
  perform health365_private.require_mfa();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,14));
  if p_remove is null or p_id is null then raise exception 'Pedido inválido.' using errcode='23514'; end if;
  if exists(select 1 from public.refeicoes_favoritas where id=p_id and user_id<>v_uid) then raise exception 'Acesso negado.' using errcode='42501'; end if;
  if p_remove then delete from public.refeicoes_favoritas where id=p_id and user_id=v_uid; return jsonb_build_object('id',p_id,'removed',true); end if;
  select * into v_row from public.refeicoes_favoritas where id=p_id and user_id=v_uid;
  if found then
    if v_row.nome is distinct from btrim(p_nome) or v_row.porcao is distinct from btrim(p_porcao) or v_row.calorias is distinct from p_calorias then raise exception 'Pedido já utilizado.' using errcode='23514'; end if;
    return to_jsonb(v_row);
  end if;
  if (select count(*) from public.refeicoes_favoritas where user_id=v_uid)>=100 then raise exception 'Limite de 100 favoritos.' using errcode='23514'; end if;
  if p_calorias is null or p_calorias<>round(p_calorias,1) then raise exception 'Calorias inválidas.' using errcode='23514'; end if;
  insert into public.refeicoes_favoritas(id,user_id,nome,porcao,calorias) values(p_id,v_uid,btrim(p_nome),btrim(p_porcao),p_calorias) returning * into v_row;
  return to_jsonb(v_row);
end;
$$;
create function public.send_app_feedback(p_id uuid,p_categoria text,p_mensagem text,p_versao text,p_plataforma text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_row public.feedback_app;
begin
  perform health365_private.require_mfa();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,14));
  select * into v_row from public.feedback_app where id=p_id;
  if found then
    if v_row.user_id<>v_uid or v_row.categoria is distinct from p_categoria or v_row.mensagem is distinct from btrim(p_mensagem) or v_row.versao is distinct from p_versao or v_row.plataforma is distinct from p_plataforma then raise exception 'Pedido já utilizado.' using errcode='23514'; end if;
    return jsonb_build_object('id',v_row.id,'received',true);
  end if;
  if (select count(*) from public.feedback_app where user_id=v_uid and criado_em>now()-interval '1 hour')>=5 then raise exception 'Aguarde antes de enviar mais feedback.' using errcode='P0001'; end if;
  insert into public.feedback_app(id,user_id,categoria,mensagem,versao,plataforma) values(p_id,v_uid,p_categoria,btrim(p_mensagem),p_versao,p_plataforma);
  return jsonb_build_object('id',p_id,'received',true);
end;
$$;
create function public.request_account_deletion(p_id uuid,p_cancel boolean default false,p_expected uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_row public.solicitacoes_exclusao;
begin
  perform health365_private.require_mfa();
  if p_id is null or p_cancel is null then raise exception 'Pedido inválido.' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,14));
  select * into v_row from public.solicitacoes_exclusao where user_id=v_uid;
  if not found then
    if p_cancel or p_expected is not null then raise exception 'Atualize a solicitação antes de continuar.' using errcode='40001'; end if;
    insert into public.solicitacoes_exclusao(id,user_id) values(p_id,v_uid) returning * into v_row;
  elsif p_cancel then
    if v_row.id<>p_id then raise exception 'A solicitação mudou. Atualize antes de cancelar.' using errcode='40001'; end if;
    update public.solicitacoes_exclusao set estado='cancelada',atualizado_em=clock_timestamp() where user_id=v_uid returning * into v_row;
  elsif v_row.id<>p_id and v_row.estado='cancelada' then
    if p_expected is distinct from v_row.id then raise exception 'A solicitação mudou. Atualize antes de criar outra.' using errcode='40001'; end if;
    update public.solicitacoes_exclusao set id=p_id,estado='solicitada',criado_em=clock_timestamp(),atualizado_em=clock_timestamp() where user_id=v_uid returning * into v_row;
  end if;
  -- Retry do mesmo pedido cancelado nunca o reativa; cancelar um pedido velho
  -- também não pode cancelar uma solicitação mais recente.
  return to_jsonb(v_row);
end;
$$;

-- Snapshot único. Limite explícito; jamais entrega uma exportação truncada.
-- Não inclui senhas, sessões, chaves, tokens push ou segredos de dispositivos.
create function public.export_my_data() returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); name text; owner_col text; batch jsonb; result jsonb:='{}';
begin
  perform health365_private.require_mfa();
  foreach name in array array['profiles','metricas_diarias','streaks','streak_days','atividades','atividade_pontos','treinos_semanais','treinos_realizados',
    'refeicoes_calorias','prisma_preferences','prisma_turns','refeicoes_favoritas','feedback_app','solicitacoes_exclusao','relogios_sessoes'] loop
    if to_regclass('public.'||name) is null then continue; end if;
    owner_col:=case when name='profiles' then 'id' else 'user_id' end;
    execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from (select * from public.%I where %I=$1 limit 5001) x',name,owner_col) into batch using v_uid;
    if jsonb_array_length(batch)>5000 then raise exception 'Exportação excede o limite por tabela. Solicite uma cópia completa pelo contato.' using errcode='54000'; end if;
    result:=result||jsonb_build_object(name,batch);
  end loop;
  return jsonb_build_object('format','health365-personal-data-v1','exportedAt',clock_timestamp(),'owner',v_uid,'data',result,
    'excluded',jsonb_build_array('senhas e sessões','segredos e notificações push','arquivos de fotos: exportação contém apenas a referência'));
end;
$$;
revoke all on function public.account_capabilities(),public.save_meal_favorite(uuid,text,text,numeric,boolean),public.send_app_feedback(uuid,text,text,text,text),public.request_account_deletion(uuid,boolean,uuid),public.export_my_data() from public,anon,authenticated,service_role;
grant execute on function public.account_capabilities(),public.save_meal_favorite(uuid,text,text,numeric,boolean),public.send_app_feedback(uuid,text,text,text,text),public.request_account_deletion(uuid,boolean,uuid),public.export_my_data() to authenticated;
notify pgrst,'reload schema';
commit;
