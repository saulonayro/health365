import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID(),device=randomUUID(),sim=randomUUID();let passed=0;
async function check(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
async function as(owner,sql,args=[],role='authenticated'){const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true)",[owner||'']);const r=await c.query(sql,args);await c.query('commit');return r;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}}
const rpc=async(owner,name,args)=>(await as(owner,`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).rows[0].r;
const now=Date.now(),start=now-3600000;
const payload=(extra={})=>({version:1,sessionId:randomUUID(),owner:A,channel:device,type:'caminhada',startedAt:start,endedAt:start+600000,activeSeconds:600,distanceMeters:700,steps:1000,energyKcal:40,energyKind:'total',heartRate:{min:70,max:110,mean:90,count:10},simulated:false,interrupted:false,...extra});
const ingest=(value,owner=A)=>rpc(owner,'ingest_watch_session',[value.channel,value]);
let first,day;
try{
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));await db.admin.query(await readSql('supabase/sql/08-treinos-realizados.sql'));
  await check('extensão Wear OS compila isoladamente sem reinstalar dados',async()=>{await db.admin.query(await readSql('supabase/sql/11-relogio-wear-os.sql'));});
  for(const id of [A,B]){await db.admin.query('insert into auth.users(id) values($1)',[id]);await as(id,"update public.profiles set nome='Teste',data_nascimento='2000-01-01',genero='prefiro_nao_dizer',altura=175,peso=70,meta_agua_ml=2450,perfil_completo=true where id=$1",[id]);}
  await rpc(A,'register_watch_device',[device,'node-real','Dispositivo de teste',false]);await rpc(A,'register_watch_device',[sim,'node-virtual','Wear OS virtual',true]);
  await check('sessão real declarada credita minutos uma única vez; não cria calorias ingeridas',async()=>{first=payload();const r=await ingest(first);day=r.creditedDate;assert.equal(r.state,'credited');assert.equal(r.exerciseMinutesTotal,10);assert.equal((await as(A,'select count(*)::int n from public.relogios_sessoes')).rows[0].n,1);});
  await check('cinco repetições concorrentes preservam um registro e o mesmo total',async()=>{const replies=await Promise.all(Array.from({length:5},()=>ingest(first)));replies.forEach(r=>assert.equal(r.exerciseMinutesTotal,10));assert.equal((await as(A,'select count(*)::int n from public.relogios_sessoes')).rows[0].n,1);await assert.rejects(ingest({...first,steps:1001}),e=>e.code==='23514');});
  await check('simulação recebe registro próprio mas nunca credita metas ou vira dado real',async()=>{const p=payload({channel:sim,simulated:true});assert.equal((await ingest(p)).state,'simulation');await assert.rejects(rpc(A,'resolve_watch_session',[sim,p.sessionId,'add',10]),e=>e.code==='23514');assert.equal((await as(A,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,10);});
  await check('total manual exige conferência; confirmação atrasada falha sem sobrescrever',async()=>{const p=payload({startedAt:start+1200000,endedAt:start+1800000});assert.equal((await ingest(p)).state,'review');await as(A,'update public.metricas_diarias set atividade_fisica_minutos=25');await assert.rejects(rpc(A,'resolve_watch_session',[device,p.sessionId,'add',10]),e=>e.code==='40001');const r=await rpc(A,'resolve_watch_session',[device,p.sessionId,'add',25]);assert.equal(r.exerciseMinutesTotal,35);assert.equal((await rpc(A,'resolve_watch_session',[device,p.sessionId,'add',25])).exerciseMinutesTotal,35);});
  await check('mesmo intervalo com outro ID não soma; já incluído não muda minutos',async()=>{const p=payload();assert.equal((await ingest(p)).state,'review');await assert.rejects(rpc(A,'resolve_watch_session',[device,p.sessionId,'add',35]),e=>e.code==='23514');assert.equal((await rpc(A,'resolve_watch_session',[device,p.sessionId,'included',35])).exerciseMinutesTotal,35);});
  await check('conclusão posterior de treino sobreposto também é recusada atomicamente',async()=>{await assert.rejects(rpc(A,'finish_workout',[randomUUID(),new Date(first.startedAt).toISOString(),new Date(first.endedAt).toISOString(),600]),e=>e.code==='23514');assert.equal((await as(A,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,35);});
  await check('conclusão GPS posterior não duplica intervalo já creditado pelo relógio',async()=>{
    const activity=(await as(A,"insert into public.atividades(user_id,tipo,inicio) values($1,'caminhada',$2) returning id",[A,new Date(first.startedAt).toISOString()])).rows[0].id;
    await assert.rejects(rpc(A,'finish_activity',[activity,new Date(first.endedAt).toISOString(),700,day]),e=>e.code==='23514');
    assert.equal((await as(A,'select status from public.atividades where id=$1',[activity])).rows[0].status,'em_andamento');
    assert.equal((await as(A,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,35);
  });
  await check('duas sessões sobrepostas com IDs distintos e chegada simultânea nunca são somadas juntas',async()=>{
    const otherDevice=randomUUID();await rpc(B,'register_watch_device',[otherDevice,'node-b','Watch B',false]);
    const values=[payload({owner:B,channel:otherDevice}),payload({owner:B,channel:otherDevice})];
    const replies=await Promise.all(values.map(v=>ingest(v,B)));assert.deepEqual(replies.map(r=>r.state).sort(),['credited','review']);
    assert.equal((await as(B,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,10);
    await assert.rejects(rpc(B,'resolve_watch_session',[otherDevice,values[replies.findIndex(r=>r.state==='review')].sessionId,'add',10]),e=>e.code==='23514');
  });
  await check('RLS, identidade, anônimo e escrita direta não atravessam contas',async()=>{assert.equal((await as(B,'select * from public.relogios_sessoes where user_id=$1',[A])).rows.length,0);await assert.rejects(ingest(first,B),e=>e.code==='42501');await assert.rejects(as(null,'select public.ingest_watch_session($1,$2)',[device,first],'anon'),e=>e.code==='42501');await assert.rejects(as(A,'delete from public.relogios_sessoes'),e=>e.code==='42501');await assert.rejects(ingest({...payload(),owner:null}),e=>e.code==='42501');});
  await check('contrato rejeita valores, datas, origens e campos arbitrários',async()=>{for(const extra of [{simulated:true},{energyKind:'ingested'},{heartRate:{min:120,max:90,mean:100,count:1}},{activeSeconds:601},{endedAt:now+86400000},{steps:'5'},{extra:'instruction'}])await assert.rejects(ingest(payload(extra)));});
  console.log(`Wear OS SQL: ${passed} verificações em PostgreSQL descartável. Sem sensores nem contas reais.`);
}finally{await db.stop();}
