import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './harness.mjs';
import { stageWorkoutImport } from '../assets/js/features/workout-models.js';
import { harness } from './harness.mjs';

test('cronograma só consulta; edição é uma rota própria sem semana ou cronômetro', () => {
  const list = read('pages/treinos.html'), editor = read('pages/treino-editar.html');
  assert.doesNotMatch(list, /id="workout-form"/);
  assert.match(list, /id="workout-edit-link"/);
  assert.match(editor, /id="workout-form"[^>]*novalidate/);
  assert.doesNotMatch(editor, /id="workout-week"|id="workout-session"/);
  assert.match(editor, /id="workout-cancel"/);
  assert.match(editor, /id="workout-day"[^>]*disabled/);
});
test('importação da Prisma abre somente rascunho do dia escolhido no editor', () => {
  const values = new Map(), store = { setItem: (k,v) => values.set(k,v) };
  const target = stageWorkoutImport(store,'owner',{ titulo:'Exemplo educativo',tipo:'outro',exercicios:[{nome:'Caminhada',series:null,repeticoes:null}] },3);
  assert.equal(target, 'treino-editar.html?dia=3&importar=prisma');
  assert.equal(JSON.parse([...values.values()][0]).plan.dia_semana,3);
});

test('editor invalida a página privada após logout ou troca de conta', () => {
  for (const page of ['treino-editar','treinos-arquivos']) for (const event of ['SIGNED_OUT','SIGNED_IN']) {
    const h = harness(); let listener;
    h.context.location.pathname = `/pages/${page}.html`;
    h.client.auth.onAuthStateChange = callback => { listener = callback; return {data:{subscription:{unsubscribe(){}}}}; };
    h.load('assets/js/core/supabase-client.js');
    listener('INITIAL_SESSION',{user:{id:'user-a'}});
    listener(event,event === 'SIGNED_OUT' ? null : {user:{id:'user-b'}});
    assert.deepEqual(h.redirects,['landing.html']);
  }
});
