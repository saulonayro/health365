import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read, harness } from './harness.mjs';

test('toque no lembrete diário abre início; IDs estranhos não navegam nem alteram métricas', () => {
  const h = harness();
  let action;
  h.context.Capacitor = { isNativePlatform: () => true };
  h.context.LocalNotifications = { addListener: (event, handler) => {
    assert.equal(event, 'localNotificationActionPerformed'); action = handler;
  } };
  h.context.location = { href: 'https://localhost/pages/treinos.html' };
  h.run(read('src/mobile/local-notifications-bridge.js').replace(/^import[^\n]+\n/gm,''));
  assert.equal(typeof action, 'function');
  const callsBefore = h.calls.length;
  action({ notification: { id: 99999 } });
  assert.equal(h.context.location.href, 'https://localhost/pages/treinos.html');
  action({ notification: { id: 36501 } });
  assert.equal(h.context.location.href, 'https://localhost/pages/dashboard.html');
  action({ notification: { id: 36503 } });
  assert.equal(h.context.location.href, 'https://localhost/pages/sono.html');
  assert.equal(h.calls.length, callsBefore);
});

test('navegação mobile mantém quatro destinos e acesso explícito às demais páginas', () => {
  for (const page of ['dashboard','sono','perfil','historico','relatorios','atividade','treinos','treino-editar','prisma','preferencias']) {
    const dom = new JSDOM('<body><header><nav class="nav-menu"></nav></header></body>', {url:`https://example.invalid/pages/${page}.html`,runScripts:'outside-only'});
    dom.window.eval(read('assets/js/core/mobile-navigation.js'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    const nav = dom.window.document.querySelector('.mobile-navigation');
    assert.ok(nav);
    assert.deepEqual([...nav.querySelectorAll(':scope > a')].map(a=>a.textContent.trim()), ['Início','Histórico','Prisma','Perfil']);
    assert.ok(nav.querySelector('a[href="preferencias.html"]'));
    assert.ok(nav.querySelector('a[href="atividade.html"]'));
    assert.ok(nav.querySelector('a[href="treinos.html"]'));
    assert.equal(nav.querySelectorAll('[aria-current="page"]').length, 1);
    const more = nav.querySelector('details'); more.open = true;
    nav.querySelector('summary').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    assert.equal(more.open, false);
    dom.window.close();
  }
});

test('landing e autenticação não recebem navegação de área interna', () => {
  const dom = new JSDOM('<body></body>',{url:'https://example.invalid/pages/landing.html',runScripts:'outside-only'});
  dom.window.eval(read('assets/js/core/mobile-navigation.js')); dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  assert.equal(dom.window.document.querySelector('.mobile-navigation'), null); dom.window.close();
});

test('navegação respeita campo já focado e reaparece ao sair da entrada', async () => {
  const dom=new JSDOM('<body><input id="question"></body>',{url:'https://example.invalid/pages/prisma.html',runScripts:'outside-only'});
  const input=dom.window.document.getElementById('question'); input.focus();
  dom.window.eval(read('assets/js/core/mobile-navigation.js')); dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const nav=dom.window.document.querySelector('.mobile-navigation');
  assert.equal(nav.dataset.inputActive,'true');
  input.blur(); await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(nav.dataset.inputActive,'false'); dom.window.close();
});

test('água rápida é salva por campo e desfaz apenas o último total confirmado', async () => {
  let row={user_id:'user-a',data:'2026-10-07',agua_ml:1000,horas_sono:8};
  const h=harness('dashboard',q=>{
    const update=q.steps.find(s=>s[0]==='update');
    const matches=q.steps.filter(s=>s[0]==='eq').every(([,key,value])=>row?.[key]===value);
    if(update && matches) row={...row,...update[1]};
    return {data:matches ? {...row} : null,error:null};
  });
  h.load('assets/js/features/quick-water.js');
  const api=h.context.Health365QuickWater;
  const result=await api.change(h.client,'user-a','2026-10-07',{add:250});
  assert.equal(result.row.agua_ml,1250); assert.equal(row.horas_sono,8);
  assert.equal(result.undo.before,1000);
  const undone=await api.change(h.client,'user-a','2026-10-07',{undo:result.undo});
  assert.equal(undone.row.agua_ml,1000);
  row.agua_ml=1500;
  await assert.rejects(api.change(h.client,'user-a','2026-10-07',{undo:result.undo}),/alterado/);
  assert.equal(row.agua_ml,1500);
});

test('água rápida bloqueia dono, limite, conflito e resultado sem confirmação', async () => {
  const h=harness('dashboard',()=>({data:{user_id:'user-a',data:'2026-10-07',agua_ml:14900},error:null}));
  h.load('assets/js/features/quick-water.js'); const api=h.context.Health365QuickWater;
  await assert.rejects(api.change(h.client,'user-b','2026-10-07',{add:250}),/conta/);
  await assert.rejects(api.change(h.client,'user-a','2026-10-07',{add:250}),/15000/);
  const conflict=harness('dashboard',q=>({data:q.steps.some(s=>s[0]==='update')?null:{user_id:'user-a',data:'2026-10-07',agua_ml:1000},error:null}));
  conflict.load('assets/js/features/quick-water.js');
  await assert.rejects(conflict.context.Health365QuickWater.change(conflict.client,'user-a','2026-10-07',{add:250}),/alterado/);
});

test('área diária diferencia ausência de linha de zero sem inventar completude', () => {
  const h=harness(); h.load('assets/js/features/quick-water.js'); h.load('assets/js/pages/dashboard.js');
  h.run("userProfile={id:'user-a',meta_agua_ml:2450}; metricasHoje=Health365Data.metrics({}); hasTodayRecord=false; updateDashboard();");
  assert.equal(h.elements.get('waterMetric').textContent,'Sem registro');
  h.run('hasTodayRecord=true; updateDashboard();');
  assert.equal(h.elements.get('waterMetric').textContent,'0 mL');
  assert.match(h.elements.get('dailyFocusText').textContent,/Seu dia não precisa ser perfeito/);
  assert.match(read('pages/dashboard.html'),/id="dailyFocusHelp"[^>]*>Os registros servem para entender sua rotina, não para avaliar seu desempenho/);
});

test('primeiro atalho cria uma linha parcial, sem inventar sono ou outras métricas', async () => {
  let inserted;
  const h=harness('dashboard',q=>{
    const insert=q.steps.find(s=>s[0]==='insert');
    if(insert) { inserted=insert[1]; return {data:{...inserted,horas_sono:0},error:null}; }
    return {data:null,error:null};
  });
  h.load('assets/js/features/quick-water.js');
  const result=await h.context.Health365QuickWater.change(h.client,'user-a','2026-10-07',{add:500});
  assert.deepEqual(JSON.parse(JSON.stringify(inserted)),{user_id:'user-a',data:'2026-10-07',agua_ml:500});
  assert.equal(result.undo.before,0); assert.equal(result.row.agua_ml,500);
});

test('variante Prisma permite quantidade explícita limitada sem alterar o contrato dos atalhos', async () => {
  let row={user_id:'user-a',data:'2026-10-07',agua_ml:1000,horas_sono:8};
  const h=harness('dashboard',q=>{
    const update=q.steps.find(s=>s[0]==='update');if(update) row={...row,...update[1]};return {data:{...row},error:null};
  });
  h.load('assets/js/features/quick-water.js');const api=h.context.Health365QuickWater;
  await assert.rejects(api.change(h.client,'user-a','2026-10-07',{add:300}),/disponível/);
  assert.equal((await api.change(h.client,'user-a','2026-10-07',{add:300,source:'prisma'})).row.agua_ml,1300);assert.equal(row.horas_sono,8);
  for(const amount of [0,9,2001,250.5,NaN]) await assert.rejects(api.change(h.client,'user-a','2026-10-07',{add:amount,source:'prisma'}),/disponível/);
});

test('água não fica ocupada indefinidamente quando o verificador de sessão não responde',async()=>{
  const h=harness();h.context.DOMException=DOMException;h.context.setTimeout=fn=>setTimeout(fn,10);h.client.auth.getUser=()=>new Promise(()=>{});
  h.load('assets/js/features/quick-water.js');
  await assert.rejects(h.context.Health365QuickWater.change(h.client,'user-a','2026-10-07',{add:250}),/demorou/);
  assert.equal(h.calls.filter(c=>c.table==='metricas_diarias').length,0);
});

test('atalho pendente impede duplicação e troca de conta descarta confirmação tardia', async () => {
  let finishWrite;
  const h=harness('dashboard',q=>{
    if(q.steps.some(s=>s[0]==='update')) return new Promise(resolve=>{finishWrite=resolve;});
    return {data:{user_id:'user-a',data:h.context.Health365Date.localDate(),agua_ml:0},error:null};
  });
  h.load('assets/js/features/quick-water.js'); h.load('assets/js/pages/dashboard.js');
  h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({}); loadingData=false;");
  const pending=h.context.saveQuickWater({add:250});
  await h.context.saveQuickWater({add:500});
  while(!finishWrite) await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.calls.filter(q=>q.steps?.some(s=>s[0]==='update')).length,1);
  h.run("userProfile={id:'user-b'}; dataGeneration++;");
  finishWrite({data:{user_id:'user-a',data:h.context.Health365Date.localDate(),agua_ml:250},error:null});
  await pending;
  assert.equal(h.run('waterUndo'),null);
  assert.equal(h.run('metricasHoje.agua_ml'),0);
  assert.doesNotMatch(h.elements.get('dashboardStatus').textContent,/salva/);
});

test('falha de escrita mantém o total, bloqueia repetição incerta e oferece atualização', async () => {
  const h=harness('dashboard',q=>({data:q.steps.some(s=>s[0]==='update')?null:{user_id:'user-a',data:h.context.Health365Date.localDate(),agua_ml:500},error:q.steps.some(s=>s[0]==='update')?new Error('offline'):null}));
  h.load('assets/js/features/quick-water.js'); h.load('assets/js/pages/dashboard.js');
  h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({agua_ml:500}); loadingData=false;");
  await h.context.saveQuickWater({add:250});
  assert.equal(h.run('metricasHoje.agua_ml'),500);
  assert.equal(h.run('waterNeedsRefresh'),true);
  assert.match(h.elements.get('quickWaterStatus').textContent,/Atualizar dados/);
  assert.doesNotMatch(h.elements.get('dashboardStatus').textContent,/salva e confirmada/);
  const writes=h.calls.length;
  await h.context.saveQuickWater({add:250}); assert.equal(h.calls.length,writes);
});

test('confirmações parciais de água e sono não revertem a outra métrica', () => {
  const h=harness(); h.load('assets/js/pages/dashboard.js');
  h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({agua_ml:1000,horas_sono:8,refeicoes_total:4});");
  h.run("applyTodayFields({agua_ml:1250,horas_sono:7}, ['agua_ml']);");
  assert.equal(h.run('metricasHoje.agua_ml'),1250); assert.equal(h.run('metricasHoje.horas_sono'),8);
  h.run("applyTodayFields({agua_ml:1000,horas_sono:8.5}, ['horas_sono']);");
  assert.equal(h.run('metricasHoje.agua_ml'),1250); assert.equal(h.run('metricasHoje.horas_sono'),8.5);
  assert.equal(h.run('metricasHoje.refeicoes_total'),4);
});
