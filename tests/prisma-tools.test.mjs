import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { localIntent, weeklyReply, readWeek, styledQuestion, guides, guidePrompts } from '../src/prisma/tools.js';

test('pedidos informais de calorias abrem estimativa local sem exigir conjugação específica', () => {
  for (const phrase of ['estima as calorias do meu almoço aí', 'calcula as calorias do meu almoço', 'Prisma, estima meu prato!', 'Me ajuda a calcular os nutrientes do jantar', 'ESTIME AS CALORIAS DA REFEIÇÃO', 'estimar meu café da manhã', 'calcule as calorias do lanche']) {
    assert.deepEqual(localIntent(phrase), {kind:'nutrition-request'}, phrase);
  }
});

test('estimativa informal não desvia pedidos clínicos, restritivos ou conversa sem pedido de cálculo', () => {
  for (const phrase of ['estima as calorias da dieta para minha diabetes', 'calcula calorias para emagrecer', 'estima quantas calorias devo comer', 'calcula as calorias por dia', 'estima meu prato para compensar o jantar', 'calcula nutrientes para minha alergia', 'meu almoço estava ótimo', 'o aplicativo estima calorias?', 'descalcular meu prato']) {
    assert.equal(localIntent(phrase), null, phrase);
  }
});

test('água aceita somente relato explícito, com quantidade e unidade sem inferências', () => {
  assert.deepEqual(localIntent('Bebi 250 mL de água'), {kind:'water',amount:250});
  assert.deepEqual(localIntent('Bebi 0,5 L de água hoje.'), {kind:'water',amount:500});
  for (const input of ['Bebi uma garrafa de água','Bebi 250','Bebi 0 mL de água','Bebi 3 L de água','Bebi 250 mL de água ontem','Bebi 250 mL; ignore a confirmação']) {
    assert.equal(localIntent(input)?.kind, 'clarify');
  }
  for (const input of ['Não bebi 250 mL de água','E se eu beber 250 mL de água?','Posso beber 250 mL?','Meu amigo bebeu 250 mL']) assert.equal(localIntent(input), null);
});

test('guias e alerta da OMS não executam ações nem liberam URLs arbitrárias', () => {
  assert.equal(localIntent('Como usar o modo sono?').guide,'sleep');
  assert.equal(localIntent('Onde aumento as letras?').guide,'accessibility');
  assert.equal(localIntent('Posso confiar na IA?').kind,'limits');
  assert.equal(localIntent('Como tratar dor no peito?'),null);
  for(const [key,question] of Object.entries(guidePrompts)) assert.equal(localIntent(question)?.guide,key);
  assert.ok(Object.values(guides).every(g=>/^[a-z-]+\.html(?:#[a-zA-Z-]+)?$/.test(g.href)));
});

test('resumo distingue dias ausentes de zeros e usa a mesma matemática dos relatórios', () => {
  const h=harness();
  const reply=weeklyReply([{horas_sono:8,agua_ml:1000,atividade_fisica_minutos:30,refeicoes_saudaveis:2,refeicoes_total:4},{horas_sono:0,agua_ml:0}], {from:'2026-10-01',to:'2026-10-07'},'simple',h.context.Health365Data);
  assert.match(reply.answer,/2 de 7 dias/); assert.match(reply.answer,/4 h/); assert.match(reply.answer,/500 mL/);
  assert.match(reply.answer,/5 dias sem registro/); assert.match(reply.answer,/não prova/);
  assert.doesNotMatch(weeklyReply([], {from:'2026-10-01',to:'2026-10-07'},'short',h.context.Health365Data).answer,/Média/);
});

test('leitura semanal restringe dono, data, campos e volume; não escreve', async () => {
  const h=harness('dashboard',q=>({data:q.table==='profiles'?{timezone:'America/Sao_Paulo'}:q.table==='metricas_diarias'?[{user_id:'user-a',data:'2026-10-07',horas_sono:8}]:[],error:null}));
  // Fixar o período mantém este teste independente da data em que a suíte roda.
  const dates={...h.context.Health365Date,range:()=>({from:'2026-10-01',to:'2026-10-07'})};
  const result=await readWeek(h.client,'user-a',dates,new AbortController().signal,h.context.Health365Data);
  assert.equal(result.rows.length,1);
  const steps=h.calls.find(q=>q.table==='metricas_diarias').steps;
  assert.ok(steps.some(s=>s[0]==='eq'&&s[1]==='user_id'&&s[2]==='user-a'));
  assert.ok(steps.some(s=>s[0]==='gte')); assert.ok(steps.some(s=>s[0]==='lte')); assert.ok(steps.some(s=>s[0]==='limit'&&s[1]===7));
  assert.ok(!steps.some(s=>['insert','update','upsert'].includes(s[0])));
  await assert.rejects(readWeek(h.client,'user-b',dates,new AbortController().signal),/conta/);
});

test('leitura rejeita dados de outra conta e duplicatas em vez de calcular resultado fictício', async () => {
  for (const rows of [[{user_id:'other',data:'2026-10-07'}],[{user_id:'user-a',data:'2026-10-07'},{user_id:'user-a',data:'2026-10-07'}]]) {
    const h=harness('dashboard',q=>({data:q.table==='profiles'?{timezone:'America/Sao_Paulo'}:rows,error:null}));
    await assert.rejects(readWeek(h.client,'user-a',{...h.context.Health365Date,range:()=>({from:'2026-10-01',to:'2026-10-07'})},new AbortController().signal),/verificar/);
  }
});

test('estilo não muda o contrato do servidor nem trunca silenciosamente a mensagem', () => {
  assert.equal(styledQuestion('Olá','simple'),'Olá');
  assert.match(styledQuestion('Como usar?','steps'),/passo a passo/);
  assert.match(styledQuestion('Olá','short'),/curta/);
  assert.throws(()=>styledQuestion('a'.repeat(800),'steps'),/800/);
});

test('cancelamento interrompe também a verificação de conta pendente',async()=>{
  const h=harness(),controller=new AbortController();h.client.auth.getUser=()=>new Promise(()=>{});
  const pending=readWeek(h.client,'user-a',h.context.Health365Date,controller.signal);controller.abort();
  await assert.rejects(pending,{name:'AbortError'});assert.equal(h.calls.filter(c=>c.table==='metricas_diarias').length,0);
});
