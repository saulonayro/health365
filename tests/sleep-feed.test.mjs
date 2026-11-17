import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, read } from './harness.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { createSession } from '../assets/js/features/sleep-engine.js';
import { createSleepSync } from '../assets/js/features/sleep-sync.js';

const flush = () => new Promise(resolve => setImmediate(resolve));

for (const page of ['historico', 'relatorios']) {
  test(`sono ativo alimenta ${page} automaticamente sem encerrar nem recarregar a página`, async () => {
    let row;
    const h = harness(page, query => {
      const write = query.steps.find(step => step[0] === 'upsert');
      if (write) { row = { ...row, ...write[1] }; return { data: { ...row }, error: null }; }
      return { data: [{ ...row }], error: null };
    });
    const date = h.context.Health365Date.localDate();
    row = { user_id: 'user-a', data: date, horas_sono: 0, agua_ml: 2400, refeicoes_total: 4, refeicoes_saudaveis: 3 };
    h.load(`assets/js/pages/${page}.js`);
    h.run("userProfile={id:'user-a',meta_sono:8};");
    await h.context[page === 'historico' ? 'carregarHistorico' : 'carregarRelatorios']();
    assert.equal(h.elements.get('mediaSono').textContent, '0.0h');
    let clock = Date.now();
    const state = { activeSession: { ...createSession({ now: clock - 8 * 3600000, goalMs: 8 * 3600000, id: 'night' }), recordDate: date } };
    const sync = createSleepSync({ client: h.client, getState: () => state, getOwner: () => 'user-a', now: () => clock,
      acknowledge: (_, hours) => { state.activeSession.syncedHours = hours; }, onStatus() {},
      onSaved: data => h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: data })) });
    await sync(); await flush();
    assert.ok(state.activeSession); assert.equal(state.activeSession.endedAt, undefined);
    assert.equal(h.elements.get('mediaSono').textContent, '8.0h');
    clock += 1800000;
    await sync(); await flush();
    assert.equal(h.elements.get('mediaSono').textContent, '8.5h');
    assert.equal(row.agua_ml, 2400); assert.equal(row.refeicoes_total, 4);
    if (page === 'historico') assert.match(h.elements.get('tabelaCorpo').innerHTML, /8.5h/);
    else assert.equal(h.run('charts.sono.data.datasets[0].data[0]'), 8.5);
    const reads = h.calls.length;
    h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: { ...row, user_id: 'user-b' } }));
    await flush(); assert.equal(h.calls.length, reads);
  });

  test(`${page} descarta resposta anterior à sincronização do sono e preserva filtro`, async () => {
    let release, reads = 0;
    const h = harness(page, () => {
      if (++reads === 1) return new Promise(resolve => { release = resolve; });
      return { data: [{ user_id: 'user-a', data: h.context.Health365Date.localDate(), horas_sono: 8.5 }], error: null };
    });
    h.load(`assets/js/pages/${page}.js`); h.run("userProfile={id:'user-a'};");
    h.elements.get('filtroPeriodo').value = '30';
    const first = h.context[page === 'historico' ? 'carregarHistorico' : 'carregarRelatorios']();
    await flush();
    h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: { user_id: 'user-a', horas_sono: 8.5 } }));
    await flush();
    release({ data: [{ data: h.context.Health365Date.localDate(), horas_sono: 0 }], error: null });
    await first;
    assert.equal(h.elements.get('mediaSono').textContent, '8.5h');
    assert.equal(h.elements.get('filtroPeriodo').value, '30');
  });
}

test('Início recebe horas confirmadas enquanto sono continua ativo, sem trocar a data de ativação', () => {
  const h = harness(); h.load('assets/js/pages/dashboard.js');
  h.run("userProfile={id:'user-a'}; metricasHoje=Health365Data.metrics({agua_ml:500}); sleepIsActive=true;");
  const date = h.context.Health365Date.localDate();
  h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: { user_id: 'user-a', data: date, horas_sono: 8.5, agua_ml:0 } }));
  assert.equal(h.elements.get('sleepMetric').textContent, '8.5h');
  assert.equal(h.run('sleepIsActive'), true); assert.equal(h.run('metricasHoje.agua_ml'), 500);
  h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: { user_id: 'user-a', data: '2020-01-01', horas_sono: 9 } }));
  assert.equal(h.elements.get('sleepMetric').textContent, '8.5h');
});

test('sessão ativa grava e aparece no Início vazio sem submeter o formulário manual',async()=>{
  let row=null;
  const h=harness('dashboard',q=>{
    const payload=q.steps.find(step=>step[0]==='upsert')?.[1];
    if(payload) { row={...row,...payload};return {data:{...row},error:null}; }
    return {data:q.steps.some(step=>step[0]==='maybeSingle')?row:[],error:null};
  });
  h.load('assets/js/pages/dashboard.js');h.run("userProfile={id:'user-a'};");await h.context.loadMetricasHoje('user-a');
  assert.equal(h.elements.get('sleepMetric').textContent,'Sem registro');
  const state={activeSession:{...createSession({now:Date.now()-8.5*3600000,goalMs:8*3600000,id:'night'}),recordDate:h.context.Health365Date.localDate()}};
  const sync=createSleepSync({client:h.client,getState:()=>state,getOwner:()=> 'user-a',acknowledge:(_,hours)=>{state.activeSession.syncedHours=hours;},onStatus(){},onSaved:data=>h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved',{detail:data}))});
  await sync();await flush();assert.equal(h.elements.get('sleepMetric').textContent,'8.5h');assert.ok(state.activeSession);assert.equal(state.activeSession.endedAt,undefined);
  assert.equal(h.calls.filter(q=>q.steps?.some(step=>step[0]==='upsert')).length,1);
});

test('Perfil atualiza sono de hoje automaticamente, sem retroceder água nem aceitar outra conta/data', () => {
  const h = harness('perfil'); h.load('assets/js/pages/perfil.js');
  h.run("profileAtual={id:'user-a'}; metricaPerfilHoje={horas_sono:0,agua_ml:2400};");
  const row = { user_id: 'user-a', data: h.context.Health365Date.localDate(), horas_sono: 8.5, agua_ml: 0 };
  h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: row }));
  assert.equal(h.elements.get('sonoHoje').textContent, '8.5h');
  assert.equal(h.run('metricaPerfilHoje.agua_ml'), 2400);
  for (const detail of [{ ...row, user_id: 'user-b', horas_sono: 9 }, { ...row, data: '2020-01-01', horas_sono: 9 }])
    h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail }));
  assert.equal(h.elements.get('sonoHoje').textContent, '8.5h');
});

test('consulta inicial atrasada do Perfil não substitui sono recém-confirmado', async () => {
  let release;
  const h = harness('perfil', q => q.table==='metricas_diarias'?new Promise(resolve => { release = resolve; }):{data:[],error:null});
  h.load('assets/js/pages/perfil.js');
  h.context.Health365Auth.requireProfile = async () => ({ user: { id: 'user-a', email: 'test@example.invalid' }, profile: { id: 'user-a', nome: 'Teste' } });
  const pending = h.context.carregarPerfil(); await flush();
  h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: { user_id: 'user-a', data: h.context.Health365Date.localDate(), horas_sono: 8.5 } }));
  release({ data: { horas_sono: 0, agua_ml: 500 }, error: null }); await pending;
  assert.equal(h.elements.get('sonoHoje').textContent, '8.5h');
  assert.equal(h.elements.get('waterHoje').textContent, '500 mL');
});

test('consulta inicial atrasada do Início não substitui sono recém-confirmado', async () => {
  let release;
  const h = harness('dashboard', query => query.steps.some(step => step[0] === 'maybeSingle')
    ? new Promise(resolve => { release = resolve; }) : { data: [], error: null });
  h.load('assets/js/pages/dashboard.js'); h.run("userProfile={id:'user-a'};");
  const pending = h.context.loadMetricasHoje('user-a'); await flush();
  h.context.dispatchEvent(new h.context.CustomEvent('health365:sleep-saved', { detail: { user_id: 'user-a', data: h.context.Health365Date.localDate(), horas_sono: 8.5 } }));
  release({ data: { horas_sono: 0, agua_ml: 500 }, error: null }); await pending;
  assert.equal(h.elements.get('sleepMetric').textContent, '8.5h');
  assert.equal(h.elements.get('waterMetric').textContent, '500 mL');
});

test('resumo semanal descarta consulta anterior à atualização automática', async () => {
  let release, reads = 0;
  const h = harness('dashboard', query => query.table!=='metricas_diarias'?{data:[],error:null}:++reads === 1 ? new Promise(resolve => { release = resolve; }) : { data: [{ data:h.context.Health365Date.profileDate(null),horas_sono: 8.5 }], error: null });
  h.load('assets/js/pages/dashboard.js'); h.run("userProfile={id:'user-a'};");
  const first = h.context.updateWeeklySummary(); await flush();
  await h.context.updateWeeklySummary();
  release({ data: [{ horas_sono: 0 }], error: null }); await first;
  assert.equal(h.elements.get('weeklySleep').textContent, '8.5h');
});

test('controles de sono ficam na página dedicada, acessível pelo Início; Sobre segue removida', () => {
  const pages = readdirSync(new URL('../pages/', import.meta.url)).filter(file => file.endsWith('.html'));
  for (const page of pages) {
    const html = read(`pages/${page}`);
    assert.doesNotMatch(html, /href=["'][^"']*sobre\.html/);
    assert.equal(html.includes('id="sleep-panel"'), page === 'sono.html', page);
  }
  const html = read('pages/dashboard.html');
  assert.match(html,/class="metric-card sleep-metric-card" href="sono.html"/);
  assert.doesNotMatch(html,/id="sleep-panel"/);
  assert.equal(existsSync(new URL('../pages/sobre.html', import.meta.url)), false);
  assert.doesNotMatch(read('sw.js'), /pages\/sobre\.html/);
  assert.match(read('assets/js/core/preferences.js'), /import\('\.\.\/features\/sleep-mode\.js'\)/);
});
