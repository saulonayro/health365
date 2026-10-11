import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../assets/js/features/sleep-engine.js';
import { sleepMetric, saveSleepMetric, createSleepSync, storageSleepConfirmation } from '../assets/js/features/sleep-sync.js';

function client(owner = 'a', fail = false) {
  const calls = [];
  const row = { user_id: owner, qualidade_sono: 4, agua_ml: 2400, atividade_fisica_minutos: 30, refeicoes_saudaveis: 3, refeicoes_total: 4 };
  return { calls, row, auth: { getUser: async () => ({ data: { user: { id: owner } }, error: null }) }, from(table) {
    assert.equal(table, 'metricas_diarias');
    const chain = { upsert(payload, options) { calls.push({ payload, options }); if (!fail) Object.assign(row, payload); return chain; },
      select() { return chain; }, single() { return chain; }, abortSignal() { return chain; },
      then(resolve) { return Promise.resolve(fail ? { error: new Error('Offline') } : { data: { ...row }, error: null }).then(resolve); } };
    return chain;
  } };
}

test('confirmação entre guias publica só sono confirmado, deduplica e ignora dados inválidos', () => {
  const session = { ...createSession({ now: 1000, goalMs: 28800000, id: 'night' }), recordDate: '2026-10-09', syncedHours: 8.5 };
  const next = { activeSession: session };
  assert.deepEqual(storageSleepConfirmation(null, next, 'a'), { user_id: 'a', data: '2026-10-09', horas_sono: 8.5 });
  assert.equal(storageSleepConfirmation(next, next, 'a'), null);
  assert.equal(storageSleepConfirmation(null, next, null), null);
  for (const invalid of [{ isDemo: true }, { syncedHours: undefined }, { syncedHours: 25 }, { syncedHours: NaN }, { startedAt: -1 }])
    assert.equal(storageSleepConfirmation(null, { activeSession: { ...session, ...invalid } }, 'a'), null);
});

test('sessão ativa registra 8,5h sem encerramento, no dia da ativação após meia-noite', () => {
  const start = new Date(2026, 9, 7, 23, 0).getTime();
  const active = { ...createSession({ now: start, goalMs: 8 * 3600000 }), recordDate: '2026-10-07' };
  assert.deepEqual(sleepMetric(active, start + 8.5 * 3600000), { data: '2026-10-07', horas_sono: 8.5 });
  assert.equal(active.endedAt, undefined);
  assert.deepEqual(sleepMetric(active, start + 36 * 3600000), { data: '2026-10-07', horas_sono: 24 });
});

test('teste de demonstração e início abaixo do primeiro décimo não apagam métricas', () => {
  const active = createSession({ now: 1000, goalMs: 10000 });
  assert.equal(sleepMetric({ ...active, isDemo: true }, 5000000), null);
  assert.equal(sleepMetric(active, 120000), null);
});

test('UPSERT parcial idempotente preserva qualidade e outras áreas e valida a conta', async () => {
  const api = client(); const payload = { data: '2026-10-07', horas_sono: 8.5 };
  await saveSleepMetric(api, 'a', payload); await saveSleepMetric(api, 'a', payload);
  assert.deepEqual(api.calls[0], { payload: { user_id: 'a', ...payload }, options: { onConflict: 'user_id,data' } });
  assert.equal(api.row.horas_sono, 8.5); assert.equal(api.row.agua_ml, 2400); assert.equal(api.row.qualidade_sono, 4);
  await assert.rejects(saveSleepMetric(api, 'b', payload), /mesma conta/);
  assert.equal(api.calls.length, 2);
});

test('retomar sessão ativa salva sem formulário, deduplica e depois sincroniza a duração final', async () => {
  const api = client(); let clock = 8 * 3600000;
  const state = { activeSession: { ...createSession({ now: 0, goalMs: clock, id: 'night' }), recordDate: '2026-10-07' } };
  const saved = [];
  const sync = createSleepSync({ client: api, getState: () => state, getOwner: () => 'a', now: () => clock,
    acknowledge: (id, hours) => { assert.equal(id, 'night'); (state.activeSession || state.lastSession).syncedHours = hours; }, onStatus() {}, onSaved: row => saved.push(row) });
  await sync(); await sync();
  assert.ok(state.activeSession); assert.equal(api.calls.length, 1); assert.equal(saved[0].horas_sono, 8);
  clock += 1800000; await sync(); assert.equal(api.row.horas_sono, 8.5);
  state.lastSession = { ...state.activeSession, endedAt: clock + 360000, durationMs: clock + 360000 }; state.activeSession = null;
  await sync(); assert.equal(api.row.horas_sono, 8.6);
});

test('offline preserva sessão, limita retries e permite recuperação explícita', async () => {
  const api = client('a', true); let clock = 28800000;
  const state = { activeSession: { ...createSession({ now: 0, goalMs: clock }), recordDate: '2026-10-07' } };
  const notices = [];
  const sync = createSleepSync({ client: api, getState: () => state, getOwner: () => 'a', now: () => clock,
    acknowledge() { assert.fail('Não confirmar uma falha'); }, onStatus: text => notices.push(text), onSaved() { assert.fail('Não anunciar sucesso'); } });
  await sync(); await sync(); assert.equal(api.calls.length, 1);
  clock += 60000; await sync(); clock += 120000; await sync(); clock += 240000; await sync();
  assert.equal(api.calls.length, 3); assert.ok(state.activeSession); assert.equal(state.activeSession.syncedHours, undefined);
  assert.match(notices.at(-1), /Sincronizar sono/);
  await sync({ retry: true }); assert.equal(api.calls.length, 4);
});

test('resposta antiga e submits concorrentes não confirmam sono em uma conta nova', async () => {
  const api = client(); let release, owner = 'a';
  api.auth.getUser = () => new Promise(resolve => { release = () => resolve({ data: { user: { id: 'a' } } }); });
  const state = { activeSession: { ...createSession({ now: 0, goalMs: 28800000 }), recordDate: '2026-10-07' } };
  const sync = createSleepSync({ client: api, getState: () => state, getOwner: () => owner, now: () => 28800000,
    acknowledge() { assert.fail('Não confirmar a conta antiga'); }, onStatus() {}, onSaved() { assert.fail('Não publicar a conta antiga'); } });
  const first = sync(); await sync(); owner = 'b'; release(); await first;
  assert.equal(api.calls.length, 0);
});

test('outra guia com o lock não deixa aviso de sincronização preso nem faz escrita duplicada', async () => {
  const api = client(), notices = [];
  let available = false;
  const state = { activeSession: { ...createSession({ now: 0, goalMs: 28800000 }), recordDate: '2026-10-07' } };
  const sync = createSleepSync({ client: api, getState: () => state, getOwner: () => 'a', now: () => 28800000,
    acknowledge: (_, hours) => { state.activeSession.syncedHours = hours; },
    onStatus: text => notices.push(text), onSaved() {}, lock: (_, write) => available ? write() : null });
  await sync();
  assert.equal(api.calls.length, 0);
  assert.equal(notices.length, 0);
  available = true; await sync();
  assert.equal(api.calls.length, 1);
  assert.match(notices.at(-1), /Sono registrado automaticamente/);
});
