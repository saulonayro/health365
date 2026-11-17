-- Extensão LOCAL: publicar somente com autorização e clientes compatíveis.
-- Requer sequência v2 e controles de conta/sessão 14/16. Não inventa métricas.
begin;
do $$
begin
 if to_regprocedure('health365_private.require_mfa()') is null
 or to_regprocedure('health365_private.session_active()') is null
 or to_regprocedure('health365_private.sync_my_streak(date)') is null then
  raise exception 'Instale primeiro a sequência v2 e os controles 14/16.';
 end if;
 if to_regprocedure('health365_private.sync_streak_metrics_v2(date)') is not null then
  raise exception 'A extensão de restauração já foi instalada; não reaplique.';
 end if;
end $$;

create table health365_private.streak_restorations (
 user_id uuid not null references auth.users(id) on delete cascade,
 operation_id uuid not null,
 recovered_date date not null check(isfinite(recovered_date)),
 charged_month date not null check(isfinite(charged_month) and extract(day from charged_month)=1),
 slot smallint not null check(slot between 1 and 3),
 created_at timestamptz not null default now(),
 primary key(user_id,operation_id),
 unique(user_id,recovered_date),
 unique(user_id,charged_month,slot)
);
alter table health365_private.streak_restorations enable row level security;
revoke all on health365_private.streak_restorations from public,anon,authenticated,service_role;
-- Sem política de escrita: somente os donos privilegiados, após Auth/MFA/sessão.

create function health365_private.streak_runs(p_user uuid,p_today date)
returns table(days integer,last_day date)
language sql stable security invoker set search_path='' as $$
 with covered as (
  select d.data,bool_or(d.earned) earned from (
   select data,true earned from public.streak_days where user_id=p_user and success and data<=p_today
   union all
   select recovered_date,false from health365_private.streak_restorations where user_id=p_user and recovered_date<=p_today
  ) d where p_user=auth.uid() group by d.data
 ), numbered as (
  select data,earned,data-row_number() over(order by data)::integer island from covered
 ) select sum(earned::integer)::integer,max(data) from numbered group by island;
$$;
revoke all on function health365_private.streak_runs(uuid,date) from public,anon,authenticated,service_role;

-- Preserva integralmente a apuração de metas e seus guards; não copia/reduz o contrato.
alter function health365_private.sync_my_streak(date) rename to sync_streak_metrics_v2;
revoke all on function health365_private.sync_streak_metrics_v2(date) from public,anon,authenticated,service_role;

create function health365_private.sync_my_streak(p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); t date; m date; z text; value jsonb; current_days integer; record_days integer;
 last_covered date; used integer; candidate date; restored jsonb;
begin /* health365-mfa-v1 */
 perform health365_private.require_mfa();
 if u is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,365));
 select timezone into z from public.profiles where id=u and perfil_completo;
 if z is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
 t:=(now() at time zone z)::date;m:=date_trunc('month',t)::date;
 value:=health365_private.sync_streak_metrics_v2(p_date);
 select coalesce(max(days) filter(where last_day>=t-1),0),coalesce(max(days),0),max(last_day)
  into current_days,record_days,last_covered from health365_private.streak_runs(u,t);
 -- last_success_date é a âncora de continuidade, incluindo proteção restaurada.
 -- Dias protegidos não somam dias conquistados, não recebem success/metas falsas.
 update public.streaks set current_streak=current_days,longest_streak=record_days,
  last_success_date=last_covered,atualizado_em=now() where user_id=u;
 select count(*)::integer into used from health365_private.streak_restorations where user_id=u and charged_month=m;
 if exists(select 1 from health365_private.streak_runs(u,t-2) where last_day=t-2 and days>0)
 and not exists(select 1 from public.streak_days where user_id=u and data=t-1 and success)
 and not exists(select 1 from health365_private.streak_restorations where user_id=u and recovered_date=t-1) then candidate:=t-1; end if;
 select coalesce(jsonb_agg(recovered_date order by recovered_date),'[]'::jsonb) into restored
  from health365_private.streak_restorations where user_id=u and recovered_date between t-6 and t;
 return value||jsonb_build_object('currentStreak',current_days,'longestStreak',record_days,
  'recovery',jsonb_build_object('version',1,'limit',3,'used',used,'remaining',greatest(0,3-used),
   'month',m,'renewsOn',(m+interval '1 month')::date,'today',t,'eligibleDate',candidate,
   'mascot',case when current_days>0 then 'active' when record_days>0 then 'frozen' else 'ready' end,
   'restoredDates',restored));
end $$;
revoke all on function health365_private.sync_my_streak(date) from public,anon,service_role;
grant execute on function health365_private.sync_my_streak(date) to authenticated;

create function health365_private.restore_my_streak(p_operation uuid,p_date date,p_month date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t date; m date; z text; value jsonb; previous_date date; used integer;
begin /* health365-mfa-v1 */
 perform health365_private.require_mfa();
 if u is null then raise exception 'Autenticação obrigatória.' using errcode='42501'; end if;
 if p_operation is null or p_date is null or p_month is null then raise exception 'Confira a restauração.' using errcode='23514'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,365));
 select timezone into z from public.profiles where id=u and perfil_completo;
 if z is null then raise exception 'Perfil completo obrigatório.' using errcode='23514'; end if;
 t:=(now() at time zone z)::date;m:=date_trunc('month',t)::date;
 select recovered_date into previous_date from health365_private.streak_restorations where user_id=u and operation_id=p_operation;
 if found then
  if previous_date<>p_date then raise exception 'Identificador já utilizado em outro dia.' using errcode='23514'; end if;
  return health365_private.sync_my_streak(t)||jsonb_build_object('confirmed',true,'replayed',true);
 end if;
 if exists(select 1 from health365_private.streak_restorations where user_id=u and recovered_date=p_date) then
  return health365_private.sync_my_streak(t)||jsonb_build_object('confirmed',true,'replayed',true);
 end if;
 if not isfinite(p_date) or not isfinite(p_month) or p_month<>m or p_date<>t-1 then
  raise exception 'O dia ou mês mudou. Confira novamente antes de restaurar.' using errcode='23514';
 end if;
 value:=health365_private.sync_my_streak(t);
 used:=(value#>>'{recovery,used}')::integer;
 if used>=3 then raise exception 'As três restaurações gratuitas deste mês já foram utilizadas.' using errcode='54000'; end if;
 if (value#>>'{recovery,eligibleDate}')::date is distinct from p_date then
  raise exception 'A restauração cobre somente um dia perdido após uma sequência.' using errcode='23514';
 end if;
 insert into health365_private.streak_restorations(user_id,operation_id,recovered_date,charged_month,slot)
  values(u,p_operation,p_date,m,used+1);
 return health365_private.sync_my_streak(t)||jsonb_build_object('confirmed',true,'replayed',false);
end $$;
revoke all on function health365_private.restore_my_streak(uuid,date,date) from public,anon,service_role;
grant execute on function health365_private.restore_my_streak(uuid,date,date) to authenticated;
create function public.restore_my_streak(p_operation uuid,p_date date,p_month date) returns jsonb
language sql security invoker set search_path='' as $$select health365_private.restore_my_streak(p_operation,p_date,p_month);$$;
revoke all on function public.restore_my_streak(uuid,date,date) from public,anon,service_role;
grant execute on function public.restore_my_streak(uuid,date,date) to authenticated;

-- Mantém a exportação de dados da conta completa, sem expor o livro privado.
alter function public.export_my_data() rename to export_metrics_v1;
alter function public.export_metrics_v1() set schema health365_private;
revoke all on function health365_private.export_metrics_v1() from public,anon,authenticated,service_role;
create function health365_private.export_my_data() returns jsonb
language plpgsql security definer set search_path='' as $$
declare value jsonb; batch jsonb;
begin /* health365-mfa-v1 */
 perform health365_private.require_mfa();
 value:=health365_private.export_metrics_v1();
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into batch
 from (select recovered_date,charged_month,slot,created_at from health365_private.streak_restorations
       where user_id=auth.uid() order by created_at limit 5001) r;
 if jsonb_array_length(batch)>5000 then raise exception 'Exportação excede o limite por tabela. Solicite uma cópia completa pelo contato.' using errcode='54000'; end if;
 return jsonb_set(value,'{data,streak_restorations}',batch);
end $$;
revoke all on function health365_private.export_my_data() from public,anon,service_role;
grant execute on function health365_private.export_my_data() to authenticated;
create function public.export_my_data() returns jsonb language sql security invoker set search_path='' as $$select health365_private.export_my_data();$$;
revoke all on function public.export_my_data() from public,anon,service_role;
grant execute on function public.export_my_data() to authenticated;
notify pgrst,'reload schema';
commit;
