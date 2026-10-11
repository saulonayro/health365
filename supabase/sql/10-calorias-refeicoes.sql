-- Extensão aditiva: não converte nem exclui refeições legadas.
begin;
create table public.refeicoes_calorias (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  data date not null check(isfinite(data)),
  descricao text not null default '' check(length(descricao)<=120),
  calorias numeric not null check(calorias between 0 and 100000 and calorias=round(calorias,1)),
  origem text not null check(origem in ('manual','catalogo_usda_v1')),
  revision integer not null default 1 check(revision>0),
  removida boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index refeicoes_calorias_owner_date on public.refeicoes_calorias(user_id,data);
alter table public.refeicoes_calorias enable row level security;
create policy refeicoes_owner_read on public.refeicoes_calorias for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.refeicoes_calorias from public,anon,authenticated,service_role;
grant select on public.refeicoes_calorias to authenticated;

-- Um identificador de operação não pode representar dois pedidos diferentes.
-- Não contém fotos; a operação é apagada quando a conta é excluída.
create table health365_private.calorias_operacoes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id uuid not null, pedido jsonb not null, resultado jsonb not null,
  primary key(user_id,id)
);
revoke all on health365_private.calorias_operacoes from public,anon,authenticated,service_role;
create function health365_private.save_meal(p_operacao uuid,p_id uuid,p_revision integer,p_acao text,p_data date,p_descricao text,p_calorias numeric,p_origem text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid(); v_today date; v_old public.refeicoes_calorias%rowtype;
  v_row public.refeicoes_calorias%rowtype; v_request jsonb; v_previous health365_private.calorias_operacoes%rowtype;
begin
  if v_uid is null then raise exception 'Entre na sua conta.' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,365));
  select (now() at time zone timezone)::date into v_today from public.profiles where id=v_uid and perfil_completo;
  if v_today is null then raise exception 'Complete o perfil.' using errcode='23514'; end if;
  if p_operacao is null or p_id is null or p_acao is null or p_acao not in ('salvar','remover','restaurar')
    or p_data is null or not isfinite(p_data) or p_data>v_today or p_data<date '1900-01-01'
    or p_descricao is null or length(btrim(p_descricao))>120
    or p_calorias is null or p_calorias::text in ('NaN','Infinity','-Infinity')
    or p_calorias<0 or p_calorias>100000 or p_calorias<>round(p_calorias,1)
    or p_origem is null or p_origem not in ('manual','catalogo_usda_v1') then
    raise exception 'Revise data, descrição e calorias. O limite é técnico, não uma recomendação alimentar.' using errcode='23514';
  end if;
  v_request:=jsonb_build_object('id',p_id,'revision',p_revision,'acao',p_acao,'data',p_data,'descricao',btrim(p_descricao),'calorias',p_calorias,'origem',p_origem);
  select * into v_previous from health365_private.calorias_operacoes where user_id=v_uid and id=p_operacao;
  if found then
    if v_previous.pedido<>v_request then raise exception 'Esta operação já contém outra confirmação.' using errcode='23514'; end if;
    return v_previous.resultado;
  end if;
  select * into v_old from public.refeicoes_calorias where id=p_id;
  if found then
    if v_old.user_id<>v_uid then raise exception 'Registro de outra conta.' using errcode='42501'; end if;
    if p_revision is distinct from v_old.revision then raise exception 'Registro alterado em outra tela. Atualize antes de editar.' using errcode='40001'; end if;
    if p_acao='salvar' and v_old.removida then raise exception 'Restaure a refeição antes de editar.' using errcode='23514'; end if;
    update public.refeicoes_calorias set
      data=case when p_acao='salvar' then p_data else data end,
      descricao=case when p_acao='salvar' then btrim(p_descricao) else descricao end,
      calorias=case when p_acao='salvar' then p_calorias else calorias end,
      origem=case when p_acao='salvar' then p_origem else origem end,
      removida=(p_acao='remover'),revision=revision+1,atualizado_em=clock_timestamp()
      where id=p_id returning * into v_row;
  else
    if p_revision is not null or p_acao<>'salvar' then raise exception 'Registro não encontrado. Atualize a lista.' using errcode='40001'; end if;
    insert into public.refeicoes_calorias(id,user_id,data,descricao,calorias,origem)
      values(p_id,v_uid,p_data,btrim(p_descricao),p_calorias,p_origem) returning * into v_row;
  end if;
  insert into health365_private.calorias_operacoes values(v_uid,p_operacao,v_request,to_jsonb(v_row));
  return to_jsonb(v_row);
end;
$$;
create function public.save_meal(p_operacao uuid,p_id uuid,p_revision integer,p_acao text,p_data date,p_descricao text,p_calorias numeric,p_origem text)
returns jsonb language sql security invoker set search_path='' as $$
  select health365_private.save_meal(p_operacao,p_id,p_revision,p_acao,p_data,p_descricao,p_calorias,p_origem);
$$;
revoke all on function health365_private.save_meal(uuid,uuid,integer,text,date,text,numeric,text),public.save_meal(uuid,uuid,integer,text,date,text,numeric,text) from public,anon,authenticated,service_role;
grant execute on function health365_private.save_meal(uuid,uuid,integer,text,date,text,numeric,text),public.save_meal(uuid,uuid,integer,text,date,text,numeric,text) to authenticated;
create view public.calorias_diarias with(security_invoker=true) as
  select user_id,data,sum(calorias) as calorias, count(*)::integer as refeicoes_confirmadas
  from public.refeicoes_calorias where not removida group by user_id,data;
revoke all on public.calorias_diarias from public,anon,authenticated,service_role;
grant select on public.calorias_diarias to authenticated;
commit;
