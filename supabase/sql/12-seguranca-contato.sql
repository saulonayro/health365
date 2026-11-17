-- Health365: sem alteração de dados existentes, métricas ou outros projetos.
begin;
revoke all on public.contact_messages from public,anon,authenticated;
revoke insert(user_id,nome,email,mensagem) on public.contact_messages from public,anon,authenticated;
drop policy if exists health365_contact_insert on public.contact_messages;
drop policy if exists contact_insert_anyone on public.contact_messages;
-- NOT VALID preserva linhas antigas; novas escritas são limitadas imediatamente.
alter table public.contact_messages add constraint contact_raw_size
  check (length(nome)<=120 and length(email)<=254 and length(mensagem)<=5000) not valid;
create index if not exists atividade_pontos_parent_owner_idx on public.atividade_pontos(atividade_id,user_id);
-- Contador único: duas requisições concorrentes não ultrapassam a quota.
create table health365_private.contact_budget (
  slot boolean primary key default true check(slot),
  recent timestamptz[] not null default '{}'
);
insert into health365_private.contact_budget default values;
alter table health365_private.contact_budget enable row level security;
revoke all on health365_private.contact_budget from public,anon,authenticated,service_role;
create function health365_private.claim_contact_budget() returns boolean
language plpgsql security definer set search_path='' as $$
declare times timestamptz[];
begin
  select recent into times from health365_private.contact_budget where slot for update;
  select coalesce(array_agg(t),'{}'::timestamptz[]) into times
    from unnest(times) t where t>now()-interval '1 hour';
  if cardinality(times)>=30 or (select count(*) from unnest(times) t where t>now()-interval '1 minute')>=5 then return false; end if;
  update health365_private.contact_budget set recent=array_append(times,now()) where slot;
  return true;
end; $$;
create function public.claim_contact_budget() returns boolean
language sql security invoker set search_path='' as $$select health365_private.claim_contact_budget();$$;
revoke all on function health365_private.claim_contact_budget(),public.claim_contact_budget() from public,anon,authenticated;
grant usage on schema health365_private to service_role;
grant execute on function health365_private.claim_contact_budget(),public.claim_contact_budget() to service_role;
commit;
