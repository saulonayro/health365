import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { read } from './harness.mjs';

test('dublê preserva programação e revisão entre editor e visualização sem conceder minutos', async () => {
  const storage = new Map();
  const sessionStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  function open(pathname) {
    const window = { addEventListener() {} };
    runInNewContext(read('tests/ui-fixture.js'), { window, sessionStorage, localStorage: { getItem: () => null },
      Intl, Date, URLSearchParams, location: {search: '?scenario=empty', pathname} });
    return window.supabase.createClient();
  }
  const editor = open('/pages/treino-editar.html');
  const owner = (await editor.auth.getUser()).data.user.id;
  await editor.from('treinos_semanais').insert({user_id:owner,dia_semana:2,titulo:'Treino B',tipo:'outro',descanso:false,exercicios:[]});
  const week = open('/pages/treinos.html');
  const saved = (await week.from('treinos_semanais').select().eq('dia_semana',2).single()).data;
  assert.equal(saved.titulo,'Treino B');
  assert.equal(saved.revision,1);
  await week.from('treinos_semanais').update({titulo:'Treino B revisado'}).eq('dia_semana',2).eq('revision',1);
  const reopened = open('/pages/treino-editar.html');
  assert.equal((await reopened.from('treinos_semanais').select().eq('dia_semana',2).single()).data.revision,2);
  assert.equal((await reopened.from('metricas_diarias').select()).data.length,0);
});

test('dublê de treinos usa o fuso do perfil e preserva crédito após reabrir a página', async () => {
  const storage = new Map();
  let savedSleep = {};
  const localStorage = { getItem: () => JSON.stringify(savedSleep) };
  const sessionStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  // Data próxima à meia-noite UTC, mas ainda 09/10 no Brasil.
  function TestIntlDateTimeFormat(locale, options = {}) {
    return new Intl.DateTimeFormat(locale, { timeZone: 'America/Sao_Paulo', ...options });
  }
  function open() {
    const window = { addEventListener() {} };
    runInNewContext(read('tests/ui-fixture.js'), { window, sessionStorage, localStorage,
      Intl: { DateTimeFormat: TestIntlDateTimeFormat }, Date, URLSearchParams,
      location: {search: '', pathname: '/pages/treinos.html'} });
    return window.supabase.createClient();
  }
  const payload = {p_id: 'fixture-credit', p_inicio: '2026-10-10T02:00:00Z', p_segundos: 120};
  const result = (await open().rpc('finish_workout', payload)).data;
  assert.equal(result.creditedDate, '2026-10-09');
  assert.equal(result.exerciseMinutesAdded, 2);
  const api = open();
  const retry = (await api.rpc('finish_workout', payload)).data;
  assert.equal(retry.alreadyCompleted, true);
  assert.equal(retry.exerciseMinutesTotal, result.exerciseMinutesTotal);
  const row = (await api.from('metricas_diarias').select().eq('data',result.creditedDate).maybeSingle()).data;
  assert.equal(row.atividade_fisica_minutos, result.exerciseMinutesTotal);
  savedSleep = { activeSession: {recordDate:result.creditedDate,syncedHours:8.5,isDemo:false} };
  const reopened = (await open().from('metricas_diarias').select().eq('data',result.creditedDate).maybeSingle()).data;
  assert.equal(reopened.horas_sono, 8.5);
  assert.equal(reopened.atividade_fisica_minutos, result.exerciseMinutesTotal);
});
