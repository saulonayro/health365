-- Orçamento persistente global do backend de TESTE. Não é dado de saúde.
begin;
create table public.prisma_test_budget (
  id boolean primary key default true check(id),
  quota_day date not null,
  used integer not null default 0 check(used between 0 and 30),
  recent timestamptz[] not null default '{}',
  lease uuid,
  busy_until timestamptz
);
alter table public.prisma_test_budget enable row level security;
revoke all on public.prisma_test_budget from public,anon,authenticated;
grant all on public.prisma_test_budget to service_role;
create function public.prisma_claim_test_budget() returns uuid language plpgsql security invoker set search_path='' as $$
declare b public.prisma_test_budget; v_now timestamptz:=clock_timestamp(); v_day date; v_lease uuid;
begin
  v_day:=(v_now at time zone 'UTC')::date;
  insert into public.prisma_test_budget(id,quota_day) values(true,v_day) on conflict do nothing;
  select * into b from public.prisma_test_budget where id for update;
  if b.busy_until>v_now then return null; end if;
  if b.quota_day<>v_day then b.used:=0; b.recent:='{}'; end if;
  select coalesce(array_agg(t),'{}'::timestamptz[]) into b.recent from unnest(b.recent) t where t>v_now-interval '1 minute';
  if b.used>=30 or cardinality(b.recent)>=5 then return null; end if;
  v_lease:=gen_random_uuid();
  update public.prisma_test_budget set quota_day=v_day,used=b.used+1,recent=array_append(b.recent,v_now),lease=v_lease,busy_until=v_now+interval '90 seconds' where id;
  return v_lease;
end; $$;
create function public.prisma_release_test_budget(p_lease uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update public.prisma_test_budget set lease=null,busy_until=null where id and lease=p_lease;
  return found;
end; $$;
revoke execute on function public.prisma_claim_test_budget(),public.prisma_release_test_budget(uuid) from public,anon,authenticated;
grant execute on function public.prisma_claim_test_budget(),public.prisma_release_test_budget(uuid) to service_role;
commit;
