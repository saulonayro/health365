-- PREPARADO LOCALMENTE, NÃO PUBLICADO. Requer SQL 01–17 compatíveis.
-- Sem diretório público, mensagens diretas ou acesso automático a dados de saúde.
-- Gerar migração coordenada após conferir o catálogo; não reaplicar sobre instalação existente.
begin;
create table health365_private.friends_config(id boolean primary key default true check(id),enabled boolean not null default false);
insert into health365_private.friends_config values(true,false);
create table health365_private.friends_profiles(owner uuid primary key references auth.users(id) on delete cascade,alias text not null check(length(alias) between 2 and 32));
create table health365_private.friends_invites(owner uuid primary key references health365_private.friends_profiles(owner) on delete cascade,generation uuid not null,code_hash bytea not null unique check(octet_length(code_hash)=32),created_at timestamptz not null,expires_at timestamptz not null);
create table health365_private.friends_links(id uuid primary key default gen_random_uuid(),left_user uuid not null references health365_private.friends_profiles(owner) on delete cascade,right_user uuid not null references health365_private.friends_profiles(owner) on delete cascade,requester uuid not null references auth.users(id) on delete cascade,state text not null default 'pending' check(state in('pending','accepted')),created_at timestamptz not null default now(),unique(left_user,right_user),check(left_user<right_user),check(requester in(left_user,right_user)));
create index friends_right on health365_private.friends_links(right_user,created_at desc,id desc);
create index friends_left on health365_private.friends_links(left_user,created_at desc,id desc);
create table health365_private.friends_blocks(id uuid primary key default gen_random_uuid(),owner uuid not null references auth.users(id) on delete cascade,blocked uuid not null references health365_private.friends_profiles(owner) on delete cascade,alias text not null check(length(alias) between 2 and 32),created_at timestamptz not null default now(),unique(owner,blocked),check(owner<>blocked));
create table health365_private.friends_operations(owner uuid references auth.users(id) on delete cascade,id uuid,action text not null,fingerprint bytea not null,result jsonb not null,created_at timestamptz not null default now(),primary key(owner,id));
create table health365_private.friends_quota(owner uuid primary key references auth.users(id) on delete cascade,minute_start timestamptz not null,minute_count integer not null,hour_start timestamptz not null,hour_count integer not null);
alter table health365_private.friends_config enable row level security;
alter table health365_private.friends_profiles enable row level security;
alter table health365_private.friends_invites enable row level security;
alter table health365_private.friends_links enable row level security;
alter table health365_private.friends_blocks enable row level security;
alter table health365_private.friends_operations enable row level security;
alter table health365_private.friends_quota enable row level security;
revoke all on health365_private.friends_config,health365_private.friends_profiles,health365_private.friends_invites,health365_private.friends_links,health365_private.friends_blocks,health365_private.friends_operations,health365_private.friends_quota from public,anon,authenticated,service_role;

create function health365_private.community_friends(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); active boolean; allowed text[]; operation uuid; target uuid; peer uuid; lo uuid; hi uuid;
 alias_value text; code_value text; digest_value bytea; fingerprint_value bytea; previous health365_private.friends_operations%rowtype;
 quota health365_private.friends_quota%rowtype; relation health365_private.friends_links%rowtype;
 stamp timestamptz; expires timestamptz; generation_value uuid; result_value jsonb; base jsonb; items jsonb[]; page_offset integer:=0;
begin
 perform health365_private.require_mfa();
 if uid is null then raise exception 'Entre na conta.' using errcode='42501';end if;
 if p_action is null or p_action not in('capabilities','list','blocked','profile','invite','revoke_invite','request','respond','cancel','remove','block','unblock') or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>2048 then raise exception 'Operação inválida.' using errcode='23514';end if;
 allowed:=case p_action when 'capabilities' then array[]::text[] when 'list' then array['offset'] when 'blocked' then array['offset'] when 'profile' then array['id','alias'] when 'invite' then array['id','code'] when 'request' then array['id','code'] when 'respond' then array['id','relationship','accept'] when 'unblock' then array['id','block'] when 'revoke_invite' then array['id'] else array['id','relationship'] end;
 if exists(select 1 from jsonb_object_keys(p_data) k where not k=any(allowed)) then raise exception 'Campos inválidos.' using errcode='23514';end if;
 select enabled into active from health365_private.friends_config where id;
 if not coalesce(active,false) then return jsonb_build_object('version',1,'enabled',false);end if;
 select alias into alias_value from health365_private.friends_profiles where owner=uid;
 select expires_at,generation into expires,generation_value from health365_private.friends_invites where owner=uid and expires_at>clock_timestamp();
 base:=jsonb_build_object('version',1,'enabled',true,'alias',alias_value,'inviteExpiresAt',expires,'inviteVersion',generation_value);
 if p_action='capabilities' then return base;end if;
 if p_action in('list','blocked') then
  if p_data?'offset' and (jsonb_typeof(p_data->'offset')<>'number' or (p_data->>'offset')!~'^(0|[1-9][0-9]{0,4})$') then raise exception 'Página inválida.' using errcode='23514';end if;
  page_offset:=coalesce((p_data->>'offset')::integer,0);if page_offset>10000 then raise exception 'Página inválida.' using errcode='23514';end if;
  if p_action='list' then
   select coalesce(array_agg(x.value order by x.created_at desc,x.id desc),'{}'::jsonb[]) into items from (
    select l.id,l.created_at,jsonb_build_object('id',l.id,'alias',p.alias,'state',case when l.state='accepted' then 'accepted' when l.requester=uid then 'outgoing' else 'incoming' end) value
    from health365_private.friends_links l join health365_private.friends_profiles p on p.owner=case when l.left_user=uid then l.right_user else l.left_user end
    where uid in(l.left_user,l.right_user) order by l.created_at desc,l.id desc limit 21 offset page_offset
   ) x;
  else
   select coalesce(array_agg(x.value order by x.created_at desc,x.id desc),'{}'::jsonb[]) into items from (
    select b.id,b.created_at,jsonb_build_object('id',b.id,'alias',b.alias,'state','blocked') value from health365_private.friends_blocks b where b.owner=uid order by b.created_at desc,b.id desc limit 21 offset page_offset
   ) x;
  end if;
  return base||jsonb_build_object('rows',to_jsonb(items[1:20]),'offset',page_offset,'hasMore',cardinality(items)>20);
 end if;
 begin
  if jsonb_typeof(p_data->'id') is distinct from 'string' then raise invalid_text_representation;end if;
  operation:=(p_data->>'id')::uuid;
 exception when invalid_text_representation then raise exception 'Identificador inválido.' using errcode='23514';end;
 fingerprint_value:=sha256(convert_to(p_action||':'||p_data::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended('friends-owner:'||uid::text,0));
 stamp:=clock_timestamp();
 delete from health365_private.friends_operations where owner=uid and created_at<stamp-interval '30 days';
 select * into previous from health365_private.friends_operations where owner=uid and id=operation;
 if found then
  if previous.action<>p_action or previous.fingerprint<>fingerprint_value then raise exception 'Não altere uma tentativa pendente.' using errcode='23514';end if;
  if p_action='invite' and not exists(select 1 from health365_private.friends_invites where owner=uid and generation=operation and code_hash=sha256(convert_to(lower(p_data->>'code'),'UTF8')) and expires_at>clock_timestamp()) then return jsonb_build_object('version',1,'id',operation,'unavailable',true);end if;
  return previous.result;
 end if;
 insert into health365_private.friends_quota values(uid,stamp,0,stamp,0) on conflict(owner) do nothing;
 select * into quota from health365_private.friends_quota where owner=uid for update;
 if quota.minute_start<=stamp-interval '1 minute' then quota.minute_start:=stamp;quota.minute_count:=0;end if;
 if quota.hour_start<=stamp-interval '1 hour' then quota.hour_start:=stamp;quota.hour_count:=0;end if;
 if quota.minute_count>=10 or quota.hour_count>=60 then return jsonb_build_object('version',1,'id',operation,'limited',true);end if;
 update health365_private.friends_quota set minute_start=quota.minute_start,minute_count=quota.minute_count+1,hour_start=quota.hour_start,hour_count=quota.hour_count+1 where owner=uid;
 result_value:=jsonb_build_object('version',1,'id',operation,'unavailable',true);
 if p_action='profile' then
  if jsonb_typeof(p_data->'alias') is distinct from 'string' then raise exception 'Apelido inválido.' using errcode='23514';end if;
  alias_value:=btrim(p_data->>'alias');
  if length(alias_value) not between 2 and 32 or alias_value~'[[:cntrl:]]' or (health365_private.community_classify(alias_value)->>'verdict')<>'allow' then result_value:=jsonb_build_object('version',1,'id',operation,'rejected',true,'field','alias');
  else
   insert into health365_private.friends_profiles values(uid,alias_value) on conflict(owner) do update set alias=excluded.alias;
   result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true);
  end if;
 elsif p_action='invite' then
  if alias_value is null then result_value:=jsonb_build_object('version',1,'id',operation,'needsAlias',true);
  else
   if jsonb_typeof(p_data->'code') is distinct from 'string' or (p_data->>'code')!~'^[0-9a-fA-F]{32}$' then raise exception 'Código inválido.' using errcode='23514';end if;
   digest_value:=sha256(convert_to(lower(p_data->>'code'),'UTF8'));
   insert into health365_private.friends_invites values(uid,operation,digest_value,stamp,stamp+interval '24 hours') on conflict(owner) do update set generation=excluded.generation,code_hash=excluded.code_hash,created_at=excluded.created_at,expires_at=excluded.expires_at;
   result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true,'expiresAt',stamp+interval '24 hours');
  end if;
 elsif p_action='revoke_invite' then
  delete from health365_private.friends_invites where owner=uid;
  result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true);
 elsif p_action='request' then
  if alias_value is null then result_value:=jsonb_build_object('version',1,'id',operation,'needsAlias',true);
  elsif jsonb_typeof(p_data->'code')='string' and (p_data->>'code')~'^[0-9a-fA-F]{32}$' then
   select owner into peer from health365_private.friends_invites where code_hash=sha256(convert_to(lower(p_data->>'code'),'UTF8')) and expires_at>clock_timestamp() and owner<>uid;
   if peer is not null then
    lo:=least(uid,peer);hi:=greatest(uid,peer);
    perform pg_advisory_xact_lock(hashtextextended('friends-capacity:'||lo::text,0));perform pg_advisory_xact_lock(hashtextextended('friends-capacity:'||hi::text,0));
    perform pg_advisory_xact_lock(hashtextextended('friends-pair:'||lo::text||hi::text,0));
    if not exists(select 1 from health365_private.friends_blocks where (owner=uid and blocked=peer) or (owner=peer and blocked=uid)) then
     select * into relation from health365_private.friends_links where left_user=lo and right_user=hi;
     if found then result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true,'relationship',relation.id);
     elsif (select count(*) from health365_private.friends_links where uid in(left_user,right_user))<200 and (select count(*) from health365_private.friends_links where peer in(left_user,right_user))<200 then
      insert into health365_private.friends_links(left_user,right_user,requester) values(lo,hi,uid) returning * into relation;
      result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true,'relationship',relation.id);
     end if;
    end if;
   end if;
  end if;
 elsif p_action='unblock' then
  begin target:=(p_data->>'block')::uuid;exception when invalid_text_representation then target:=null;end;
  delete from health365_private.friends_blocks where id=target and owner=uid;
  if found then result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true);end if;
 else
  begin target:=(p_data->>'relationship')::uuid;exception when invalid_text_representation then target:=null;end;
  select * into relation from health365_private.friends_links where id=target and uid in(left_user,right_user);
  if found then
   lo:=relation.left_user;hi:=relation.right_user;peer:=case when lo=uid then hi else lo end;
   perform pg_advisory_xact_lock(hashtextextended('friends-pair:'||lo::text||hi::text,0));
   select * into relation from health365_private.friends_links where id=target and uid in(left_user,right_user) for update;
   if found then
    if p_action='respond' and relation.state='pending' and relation.requester<>uid then
     if jsonb_typeof(p_data->'accept') is distinct from 'boolean' then raise exception 'Resposta inválida.' using errcode='23514';end if;
     if (p_data->>'accept')::boolean then update health365_private.friends_links set state='accepted' where id=target;
     else delete from health365_private.friends_links where id=target;end if;
     result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true);
    elsif (p_action='cancel' and relation.state='pending' and relation.requester=uid) or (p_action='remove' and relation.state='accepted') then
     delete from health365_private.friends_links where id=target;result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true);
    elsif p_action='block' then
     insert into health365_private.friends_blocks(owner,blocked,alias) select uid,peer,p.alias from health365_private.friends_profiles p where p.owner=peer on conflict(owner,blocked) do nothing;
     delete from health365_private.friends_links where id=target;result_value:=jsonb_build_object('version',1,'id',operation,'confirmed',true);
    end if;
   end if;
  end if;
 end if;
 insert into health365_private.friends_operations(owner,id,action,fingerprint,result,created_at) values(uid,operation,p_action,fingerprint_value,result_value,stamp);
 return result_value;
end;
$$;
create function public.community_friends(p_action text,p_data jsonb default '{}') returns jsonb language sql security definer set search_path='' as $$select health365_private.community_friends(p_action,p_data);$$;
revoke all on function health365_private.community_friends(text,jsonb),public.community_friends(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.community_friends(text,jsonb) to authenticated;

-- Compõe a exportação anterior (inclusive restaurações, se SQL 18 instalado).
-- Nunca exporta códigos, hashes ou UUID Auth da outra pessoa.
alter function public.export_my_data() rename to export_before_friends;
alter function public.export_before_friends() set schema health365_private;
revoke all on function health365_private.export_before_friends() from public,anon,authenticated,service_role;
create function health365_private.export_with_friends() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); value jsonb; batch jsonb;
begin
 perform health365_private.require_mfa();
 value:=health365_private.export_before_friends();
 select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) into batch from(select alias from health365_private.friends_profiles where owner=uid) p;
 value:=jsonb_set(value,'{data,friends_profile}',batch);
 select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) into batch from(
  select l.id,p.alias,case when l.state='accepted' then 'accepted' when l.requester=uid then 'outgoing' else 'incoming' end state,l.created_at
  from health365_private.friends_links l join health365_private.friends_profiles p on p.owner=case when l.left_user=uid then l.right_user else l.left_user end
  where uid in(l.left_user,l.right_user) order by l.created_at,l.id limit 5001
 ) p;
 if jsonb_array_length(batch)>5000 then raise exception 'Exportação excede o limite. Solicite uma cópia completa pelo contato.' using errcode='54000';end if;
 value:=jsonb_set(value,'{data,friends_links}',batch);
 select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) into batch from(select id,alias,created_at from health365_private.friends_blocks where owner=uid order by created_at,id limit 5001) p;
 if jsonb_array_length(batch)>5000 then raise exception 'Exportação excede o limite. Solicite uma cópia completa pelo contato.' using errcode='54000';end if;
 value:=jsonb_set(value,'{data,friends_blocks}',batch);
 select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) into batch from(select created_at,expires_at from health365_private.friends_invites where owner=uid) p;
 value:=jsonb_set(value,'{data,friends_invites}',batch);
 return jsonb_set(value,'{excluded}',coalesce(value->'excluded','[]'::jsonb)||jsonb_build_array('códigos e hashes de convite; quotas e recibos técnicos de amizades'));
end;
$$;
create function public.export_my_data() returns jsonb language sql security definer set search_path='' as $$select health365_private.export_with_friends();$$;
revoke all on function health365_private.export_with_friends(),public.export_my_data() from public,anon,authenticated,service_role;
grant execute on function public.export_my_data() to authenticated;
notify pgrst,'reload schema';
commit;
