-- Aditivo. NÃO agenda exclusão e NÃO altera a retenção já escolhida.
begin;
alter table public.prisma_preferences drop constraint prisma_preferences_retention_days_check;
alter table public.prisma_preferences add constraint prisma_preferences_retention_days_check check(retention_days in(0,30,90));
alter table public.prisma_preferences add column memory_summary text not null default '' check(length(memory_summary)<=1200);
grant insert(memory_summary),update(memory_summary) on public.prisma_preferences to authenticated;
create or replace function public.prisma_preferences_stamp() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then new.memory_epoch:=0;
  else
    if new.user_id<>old.user_id then raise exception 'Dono imutável'; end if;
    new.memory_epoch:=old.memory_epoch+case when new.memory_enabled<>old.memory_enabled
      or new.retention_days<>old.retention_days or new.memory_summary<>old.memory_summary then 1 else 0 end;
  end if;
  new.updated_at:=now(); return new;
end; $$;
create or replace function public.prisma_cleanup_expired() returns integer language plpgsql security invoker set search_path='' as $$
declare v_count integer;
begin
  -- 0 significa sem prazo; resumo revisável é independente do histórico.
  delete from public.prisma_turns t using public.prisma_preferences p where t.user_id=p.user_id
    and p.retention_days>0 and t.created_at<=now()-make_interval(days=>p.retention_days);
  get diagnostics v_count=row_count; return v_count;
end; $$;
create or replace function public.prisma_clear_memory() returns integer language plpgsql security invoker set search_path='' as $$
declare v_enabled boolean; v_count integer;
begin
  if auth.uid() is null then raise exception 'Login obrigatório' using errcode='42501'; end if;
  select memory_enabled into v_enabled from public.prisma_preferences where user_id=auth.uid() for update;
  update public.prisma_preferences set memory_enabled=false,memory_summary='' where user_id=auth.uid();
  delete from public.prisma_turns where user_id=auth.uid(); get diagnostics v_count=row_count;
  if v_enabled then update public.prisma_preferences set memory_enabled=true where user_id=auth.uid(); end if;
  return v_count;
end; $$;
commit;
