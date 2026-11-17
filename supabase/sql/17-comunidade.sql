-- EXTENSÃO PREPARADA, NÃO PUBLICADA. Requer SQL 01–16 compatíveis.
-- O mural permanece desligado. Aprovar participação de menores, regras públicas
-- e cadastrar o UUID Auth do moderador por operação administrativa antes de ativar.
begin;
create table health365_private.community_config(id boolean primary key default true check(id), enabled boolean not null default false, auto_publish boolean not null default true);
insert into health365_private.community_config(id,enabled) values(true,false);
create table health365_private.community_moderators(user_id uuid primary key references auth.users(id) on delete cascade);
create table health365_private.community_posts(
 id uuid primary key, owner uuid not null references auth.users(id) on delete cascade,
 parent uuid references health365_private.community_posts(id) on delete cascade,
 alias text not null check(length(alias) between 2 and 32), body text not null check(length(body)<=1000),
 achievement jsonb, state text not null default 'pending' check(state in('pending','published','hidden')),
 created_at timestamptz not null default now(), review_reason text not null default 'manual', check(length(body)>0 or achievement is not null)
);
create index community_feed on health365_private.community_posts(created_at desc,id desc) where state='published' and parent is null;
create index community_replies on health365_private.community_posts(parent,created_at,id);
create index community_owner on health365_private.community_posts(owner,created_at desc);
create table health365_private.community_support(post uuid references health365_private.community_posts(id) on delete cascade, owner uuid references auth.users(id) on delete cascade, primary key(post,owner));
create table health365_private.community_reports(post uuid references health365_private.community_posts(id) on delete cascade, owner uuid references auth.users(id) on delete cascade, reason text not null check(reason in('personal','abuse','spam','other')),created_at timestamptz not null default now(), primary key(post,owner));
create table health365_private.community_quota(owner uuid primary key references auth.users(id) on delete cascade, minute_start timestamptz not null, minute_count integer not null, hour_start timestamptz not null,hour_count integer not null);
alter table health365_private.community_config enable row level security;
alter table health365_private.community_moderators enable row level security;
alter table health365_private.community_posts enable row level security;
alter table health365_private.community_support enable row level security;
alter table health365_private.community_reports enable row level security;
alter table health365_private.community_quota enable row level security;
revoke all on health365_private.community_config,health365_private.community_moderators,health365_private.community_posts,health365_private.community_support,health365_private.community_reports,health365_private.community_quota from public,anon,authenticated,service_role;

-- Regras locais determinísticas, não uma garantia de compreender toda linguagem.
-- Não enviar texto a IA/terceiros nem banir identidades ou opiniões políticas.
-- Relatos, citações, dados pessoais e linguagem ambígua aguardam revisão humana.
create function health365_private.community_classify(p_text text) returns jsonb
language plpgsql immutable security invoker set search_path='' as $$
declare raw_text text; normalized text; alternate text; words text; reporting boolean; term text; pattern text; ch text; i integer;
 target_groups text:='gays?|lesbicas?|negr[oa]s?|pret[oa]s?|branc[oa]s?|indigenas?|nordestin[oa]s?|imigrantes?|estrangeir[oa]s?|autistas?|deficientes?|mulheres|judeus?|judias?|muculman[oa]s?|cristaos|evangelic[oa]s?|trans(gener[oa]s?)?|travestis?|brasileir[oa]s?|venezuelan[oa]s?|haitian[oa]s?|african[oa]s?|asiatic[oa]s?|bolivian[oa]s?|argentin[oa]s?|pessoas|eleitores';
begin
 if char_length(coalesce(p_text,''))>1000 then return jsonb_build_object('verdict','review','reason','unassessed');end if;
 raw_text:=lower(normalize(coalesce(p_text,''),NFKD));
 raw_text:=regexp_replace(raw_text,U&'[\0300-\036f\200b-\200f\202a-\202e\2060-\206f\feff]','','g');
 normalized:=translate(raw_text,'013457@$','oieastas');
 normalized:=translate(normalized,'аесорхуіјѕαο','aecopxyijsao');
 normalized:=regexp_replace(normalized,'([a-z])\1{2,}',E'\\1\\1','g');
 alternate:=regexp_replace(raw_text,'(^|[^[:alnum:]])[0-9]+([[:alpha:]@$])',E'\\1\\2','g');
 alternate:=regexp_replace(alternate,'([[:alpha:]@$])[0-9]+($|[^[:alnum:]])',E'\\1\\2','g');
 alternate:=translate(translate(alternate,'013457@$','oieastas'),'аесорхуіјѕαο','aecopxyijsao');
 words:=' '||btrim(regexp_replace(normalized,'[^a-z0-9]+',' ','g'))||' ';
 reporting:=words~' (sofri|sofreu|denunciar|denuncio|denuncia|relato|relatar|citacao|citado|significa|historico|historia|estudo|artigo|condeno|combater) '
   or words~' (me chamaram|fui chamad[oa]|me xingaram|recebi ameaca|nao (aceito|tolero|apoio|concordo)|nao e verdade|nao sao inferiores|sou contra|e (absurdo|absurda|inaceitavel)) ';
 foreach term in array array['caralho','porra','puta','puto','merda','bosta','pqp','cacete','foda','foder','fuder','fodase','foda se','fodido','fodida','fudido','fudida','putaria','punheta','fdp','vtnc','vsf','vai tomar no cu','filho da puta','filha da puta','arrombado','cuzao','buceta','traveco','seu viado','seu viadinho','sua bicha','seu macaco','sua macaca','seu retardado','sua retardada','seu mongol','sua vadia'] loop
   pattern:='(^|[^a-z0-9])';
   for i in 1..char_length(term) loop
     ch:=substr(term,i,1);
     pattern:=pattern||case when ch=' ' then '[^a-z0-9]+' else ch||'+[^a-z]{0,6}' end;
   end loop;
   if normalized~(pattern||'([^a-z0-9]|$)') or alternate~(pattern||'([^a-z0-9]|$)') then
     return jsonb_build_object('verdict',case when reporting then 'review' else 'block' end,'reason',case when reporting then 'context' else 'abuse' end);
   end if;
 end loop;
 if words~' (vou te matar|vou matar voce|se mate|volte para o seu pais|viva o nazismo|heil hitler|salve hitler|defendo a segregacao racial) '
   or words~' (voce e (um |uma )?|seu |sua )(idiota|imbecil|burro|inutil) '
   or words~(' (matem|matar|exterminar|exterminem|expulsar|expulsem|eliminar|eliminem|morte aos|morte as) ([a-z0-9]+ ){0,5}('||target_groups||') ')
   or words~(' ('||target_groups||') ([a-z0-9]+ ){0,5}(inferiores|lixo|vermes|merecem morrer|nao devem votar|nao merecem direitos) ') then
   return jsonb_build_object('verdict',case when reporting then 'review' else 'block' end,'reason',case when reporting then 'context' else 'hate_or_threat' end);
 end if;
 if reporting and words~' (racismo|homofobia|xenofobia|capacitismo|macaco|viado|bicha|retardado|preconceito) ' then return jsonb_build_object('verdict','review','reason','context');end if;
 if words~' (idiota|imbecil|burro|retardado|bicha|viado|sapatao|mongoloide) ' then return jsonb_build_object('verdict','review','reason','ambiguous');end if;
 if raw_text~'[^[:space:]@]+@[^[:space:]@]+[.][a-z]{2,}' or raw_text~'(https?://|www[.])'
   or raw_text~'[0-9][0-9 .()+-]{6,}[0-9]'
   or words~' (meu (telefone|endereco|cpf|whatsapp|instagram|email|laudo|diagnostico)|minha escola|meu colegio|estudo na escola|moro na rua|moro na avenida) ' then
   return jsonb_build_object('verdict','review','reason','privacy');
 end if;
 if p_text~U&'[\202a-\202e\2066-\2069]' or normalized~U&'[\00c0-\02ff\0370-\03ff\0400-\052f\0590-\08ff\0900-\1fff\2c00-\2dff\3040-\30ff\3400-\9fff\ac00-\d7af]' or normalized~'[a-z][*#][a-z]' then return jsonb_build_object('verdict','review','reason','unassessed');end if;
 return jsonb_build_object('verdict','allow','reason','none');
end;
$$;
revoke all on function health365_private.community_classify(text) from public,anon,authenticated,service_role;

create function health365_private.community(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); enabled boolean; auto_publish boolean; moderator boolean:=false; authenticated_ok boolean:=false;
 allowed text[]; target uuid; parent_id uuid; operation uuid; alias_text text; body_text text; achievement_value jsonb;
 post_row health365_private.community_posts; quota health365_private.community_quota; offset_value integer; result jsonb; streak jsonb;
 alias_moderation jsonb; body_moderation jsonb; new_state text; review_reason_value text;
begin
 if p_action is null or p_action not in('feed','mine','replies','publish','support','report','remove','queue','moderate','achievement') then raise exception 'Operação inválida.' using errcode='23514'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>8192 then raise exception 'Entrada inválida.' using errcode='23514'; end if;
 allowed:=case p_action when 'feed' then array['offset'] when 'mine' then array['offset'] when 'queue' then array['offset'] when 'replies' then array['post','offset'] when 'publish' then array['id','parent','alias','body','streak','expectedDays','date','moderationVersion'] when 'support' then array['post','active'] when 'report' then array['post','reason'] when 'remove' then array['post'] when 'moderate' then array['post','state'] when 'achievement' then array['date'] else array[]::text[] end;
 if exists(select 1 from jsonb_object_keys(p_data) k where not(k=any(allowed))) then raise exception 'Campo não permitido.' using errcode='23514'; end if;
 select c.enabled,c.auto_publish into enabled,auto_publish from health365_private.community_config c where id=true;
 if uid is not null then
   authenticated_ok:=health365_private.mfa_allowed();
   moderator:=authenticated_ok and exists(select 1 from health365_private.community_moderators m where m.user_id=uid);
 end if;
 -- Geração privada de stories independe da publicação do mural.
 if p_action='achievement' then
   perform health365_private.require_mfa();
   streak:=health365_private.sync_my_streak((p_data->>'date')::date);
   if (streak->>'ruleVersion')::integer is distinct from 2 then raise exception 'Atualize a regra da sequência.' using errcode='23514'; end if;
   return jsonb_build_object('kind','streak','days',(streak->>'currentStreak')::integer,'ruleVersion',streak->'ruleVersion');
 end if;
 if not coalesce(enabled,false) then return jsonb_build_object('enabled',false,'posts','[]'::jsonb); end if;
 if p_action not in('feed','replies') then perform health365_private.require_mfa(); end if;
 if p_action in('queue','moderate') and not moderator then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
 if p_action in('feed','mine','queue','replies') then
   offset_value:=coalesce((p_data->>'offset')::integer,0);
   if offset_value<0 or offset_value>10000 then raise exception 'Página inválida.' using errcode='23514'; end if;
   target:=(p_data->>'post')::uuid;
   if p_action='replies' and not exists(select 1 from health365_private.community_posts p where p.id=target and p.parent is null and p.state='published') then raise exception 'Publicação indisponível.' using errcode='23514'; end if;
   select coalesce(jsonb_agg(x.value order by x.created_at desc,x.id desc),'[]'::jsonb) into result from(
     select p.created_at,p.id,jsonb_build_object('id',p.id,'parent',p.parent,'alias',p.alias,'body',p.body,'achievement',p.achievement,'state',p.state,'createdAt',p.created_at,
       'own',authenticated_ok and p.owner=uid,'supported',authenticated_ok and exists(select 1 from health365_private.community_support s where s.post=p.id and s.owner=uid),
       'supports',(select count(*) from health365_private.community_support s where s.post=p.id),
       'reports',case when moderator then (select count(*) from health365_private.community_reports r where r.post=p.id) else null end,
       'reviewReason',case when moderator and p_action='queue' then p.review_reason else null end) value
     from health365_private.community_posts p
     where (p_action='feed' and p.state='published' and p.parent is null)
       or (p_action='mine' and p.owner=uid)
       or (p_action='queue' and (p.state='pending' or exists(select 1 from health365_private.community_reports r where r.post=p.id)))
       or (p_action='replies' and p.parent=target and p.state='published')
     order by p.created_at desc,p.id desc limit 20 offset offset_value
   )x;
   return jsonb_build_object('enabled',true,'moderator',moderator,'posts',result,'offset',offset_value,'moderationVersion',1,'automaticPublishing',coalesce(auto_publish,false));
 end if;
 target:=(p_data->>'post')::uuid;
 -- Uma fila privada de quota por conta serializa gravações e não depende do relógio do cliente.
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1701));
 if p_action='publish' then
   operation:=(p_data->>'id')::uuid;
   if operation is null then raise exception 'Identificador necessário.' using errcode='23514'; end if;
   select * into post_row from health365_private.community_posts where id=operation;
   if found then
     if post_row.owner<>uid then raise exception 'Identificador indisponível.' using errcode='23514'; end if;
     return jsonb_build_object('id',post_row.id,'state',post_row.state,'alreadySaved',true);
   end if;
   parent_id:=(p_data->>'parent')::uuid;
   if parent_id is not null and not exists(select 1 from health365_private.community_posts p where p.id=parent_id and p.parent is null and p.state='published') then raise exception 'Publicação indisponível.' using errcode='23514'; end if;
   if jsonb_typeof(p_data->'alias') is distinct from 'string' or jsonb_typeof(p_data->'body') is distinct from 'string' then raise exception 'Informe apelido e mensagem.' using errcode='23514'; end if;
   alias_text:=btrim(p_data->>'alias');body_text:=btrim(p_data->>'body');
   if p_data ? 'moderationVersion' and p_data->'moderationVersion' is distinct from '1'::jsonb then raise exception 'Versão de moderação inválida.' using errcode='23514';end if;
   if length(alias_text) not between 2 and 32 or length(body_text)>1000 or alias_text~'[[:cntrl:]]' or body_text~E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]' then raise exception 'Texto inválido.' using errcode='23514'; end if;
   if p_data ? 'streak' and jsonb_typeof(p_data->'streak')<>'boolean' then raise exception 'Opção inválida.' using errcode='23514'; end if;
   if coalesce((p_data->>'streak')::boolean,false) then
     if parent_id is not null then raise exception 'Conquistas são publicações próprias.' using errcode='23514'; end if;
     streak:=health365_private.sync_my_streak((p_data->>'date')::date);
     if (streak->>'ruleVersion')::integer is distinct from 2 or coalesce((streak->>'currentStreak')::integer,0)<1 or (streak->>'currentStreak')::integer is distinct from (p_data->>'expectedDays')::integer then raise exception 'Revise novamente sua sequência atualizada.' using errcode='23514'; end if;
     achievement_value:=jsonb_build_object('kind','streak','days',(streak->>'currentStreak')::integer);
   end if;
   if body_text='' and achievement_value is null then raise exception 'Escreva uma mensagem.' using errcode='23514'; end if;
 else
   select * into post_row from health365_private.community_posts where id=target;
   if not found then raise exception 'Publicação indisponível.' using errcode='23514'; end if;
   if p_action='remove' and post_row.owner<>uid then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
   if p_action in('support','report') and post_row.state<>'published' then raise exception 'Publicação indisponível.' using errcode='23514'; end if;
 end if;
 insert into health365_private.community_quota values(uid,clock_timestamp(),0,clock_timestamp(),0) on conflict do nothing;
 select * into quota from health365_private.community_quota where owner=uid for update;
 if clock_timestamp()-quota.minute_start>=interval '1 minute' then quota.minute_start:=clock_timestamp();quota.minute_count:=0;end if;
 if clock_timestamp()-quota.hour_start>=interval '1 hour' then quota.hour_start:=clock_timestamp();quota.hour_count:=0;end if;
 if quota.minute_count>=10 or quota.hour_count>=100 then raise exception 'Aguarde antes de tentar novamente.' using errcode='54000'; end if;
 update health365_private.community_quota set minute_start=quota.minute_start,minute_count=quota.minute_count+1,hour_start=quota.hour_start,hour_count=quota.hour_count+1 where owner=uid;
 if p_action='publish' then
   alias_moderation:=health365_private.community_classify(alias_text);body_moderation:=health365_private.community_classify(body_text);
   -- Resposta normal, não exceção: a quota do envio recusado também é confirmada.
   -- Conteúdo recusado não entra no feed, fila ou histórico de publicações.
   if alias_moderation->>'verdict'='block' or body_moderation->>'verdict'='block' then
     return jsonb_build_object('blocked',true,'field',case when alias_moderation->>'verdict'='block' then 'alias' else 'body' end);
   end if;
   new_state:=case when coalesce(auto_publish,false) and p_data->'moderationVersion'='1'::jsonb and alias_moderation->>'verdict'='allow' and body_moderation->>'verdict'='allow' then 'published' else 'pending' end;
   review_reason_value:=case when new_state='published' then 'none' when alias_moderation->>'verdict'='review' then alias_moderation->>'reason' when body_moderation->>'verdict'='review' then body_moderation->>'reason' else 'manual' end;
   insert into health365_private.community_posts(id,owner,parent,alias,body,achievement,state,review_reason) values(operation,uid,parent_id,alias_text,body_text,achievement_value,new_state,review_reason_value);
   return jsonb_build_object('id',operation,'state',new_state,'alreadySaved',false);
 elsif p_action='support' then
   if jsonb_typeof(p_data->'active') is distinct from 'boolean' then raise exception 'Opção inválida.' using errcode='23514'; end if;
   if (p_data->>'active')::boolean then insert into health365_private.community_support values(target,uid) on conflict do nothing;
   else delete from health365_private.community_support where post=target and owner=uid;end if;
 elsif p_action='report' then
   if coalesce(p_data->>'reason','') not in('personal','abuse','spam','other') then raise exception 'Motivo inválido.' using errcode='23514'; end if;
   insert into health365_private.community_reports(post,owner,reason) values(target,uid,p_data->>'reason') on conflict(post,owner) do update set reason=excluded.reason;
 elsif p_action='remove' then
   update health365_private.community_posts set state='hidden',body='Publicação removida pelo autor.',achievement=null where id=target;
   -- Não deixar respostas públicas sem o contexto do tópico.
   update health365_private.community_posts set state='hidden' where parent=target;
 elsif p_action='moderate' then
   if coalesce(p_data->>'state','') not in('published','hidden') then raise exception 'Estado inválido.' using errcode='23514';end if;
   if p_data->>'state'='published' and (post_row.state<>'pending' or (post_row.parent is not null and not exists(select 1 from health365_private.community_posts p where p.id=post_row.parent and p.state='published'))) then raise exception 'Item não pode ser publicado.' using errcode='23514';end if;
   update health365_private.community_posts set state=p_data->>'state' where id=target;
   if p_data->>'state'='hidden' then update health365_private.community_posts set state='hidden' where parent=target;end if;
   delete from health365_private.community_reports where post=target;
 end if;
 return jsonb_build_object('confirmed',true);
end;
$$;
-- Wrapper fixo: anon não recebe USAGE no schema privado nem acesso às tabelas.
create function public.community(p_action text,p_data jsonb default '{}') returns jsonb language sql security definer set search_path='' as $$select health365_private.community(p_action,p_data);$$;
revoke all on function health365_private.community(text,jsonb),public.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function health365_private.community(text,jsonb) to authenticated;
grant execute on function public.community(text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
