import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, read } from './harness.mjs';
import * as engine from '../assets/js/features/sleep-engine.js';
import * as sync from '../assets/js/features/sleep-sync.js';

const flush = () => new Promise(resolve => setImmediate(resolve));

function setup(page = 'relatorios') {
  const saved = [];
  const h = harness(page, query => ({ data: query.steps.find(step => step[0] === 'upsert')?.[1], error: null }));
  h.client.auth.getSession = async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null });
  h.context.document.readyState = 'loading';
  h.context.Health365Preferences = { setSleeping(value) { h.sleeping = value; } };
  Object.assign(h.context, engine, sync);
  const session = { ...engine.createSession({ now: Date.now() - 8.5 * 3600000, goalMs: 8 * 3600000, id: 'night' }), recordDate: h.context.Health365Date.localDate() };
  h.context.localStorage.setItem('health365:sleep:user-a', JSON.stringify({ activeSession: session, lastSession: null, history: [] }));
  h.context.addEventListener('health365:sleep-saved', event => saved.push(event.detail));
  // Mesmo código de boot/eventos; só os imports são fornecidos ao contexto isolado.
  h.run(read('assets/js/features/sleep-mode.js').replace(/^import .*;\r?\n/gm, ''));
  return { h, saved, session };
}

test('Relatórios sincroniza sessão ativa automaticamente sem painel nem formulário', async () => {
  const { h, saved } = setup(); await h.ready(); await flush();
  assert.equal(h.elements.has('sleep-panel'), false);
  assert.equal(h.sleeping, true);
  assert.equal(saved.length, 1); assert.equal(saved[0].horas_sono, 8.5);
  assert.equal(h.run('state.activeSession.id'), 'night');
  assert.equal(h.run('state.activeSession.endedAt'), undefined);
  assert.equal(h.calls.filter(query => query.steps?.some(step => step[0] === 'upsert')).length, 1);
});

test('evento de armazenamento propaga confirmação entre guias sem gravar outra vez', async () => {
  const { h, saved, session } = setup(); await h.ready(); await flush();
  const next = JSON.stringify({ activeSession: { ...session, syncedHours: 8.6 }, lastSession: null, history: [] });
  h.context.dispatchEvent({ type: 'storage', key: 'health365:sleep:user-b', newValue: next });
  assert.equal(saved.length, 1);
  h.context.dispatchEvent({ type: 'storage', key: 'health365:sleep:user-a', newValue: next });
  assert.equal(saved.length, 2); assert.equal(saved[1].horas_sono, 8.6);
  h.context.dispatchEvent({ type: 'storage', key: 'health365:sleep:user-a', newValue: next });
  assert.equal(saved.length, 2);
  assert.equal(h.calls.filter(query => query.steps?.some(step => step[0] === 'upsert')).length, 1);
});

test('reabrir uma sessão encerrada não anuncia atualização contínua', async () => {
  const { h, session } = setup('dashboard');
  const completed = { ...engine.finishSession(session), syncedHours: 8.5 };
  h.context.localStorage.setItem('health365:sleep:user-a', JSON.stringify({ activeSession: null, lastSession: completed, history: [completed] }));
  await h.ready(); await flush();
  assert.equal(h.sleeping, false);
  assert.match(h.elements.get('sleep-sync-status').textContent, /Último registro confirmado: 8,5h\. Esta sessão está encerrada\./);
  assert.doesNotMatch(h.elements.get('sleep-sync-status').textContent, /continua sendo atualizado/);
});

test('reabrir uma sessão ativa confirmada mantém o aviso de atualização', async () => {
  const { h, session } = setup('dashboard');
  h.context.localStorage.setItem('health365:sleep:user-a', JSON.stringify({ activeSession: { ...session, syncedHours: 8.5 }, lastSession: null, history: [] }));
  await h.ready(); await flush();
  assert.equal(h.sleeping, true);
  assert.match(h.elements.get('sleep-sync-status').textContent, /O tempo continua sendo atualizado automaticamente\./);
});
