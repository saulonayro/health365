import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkout, createWorkoutRepository } from '../assets/js/features/workout-plans.js';

const plan = { dia_semana: 1, titulo: 'Treino A', tipo: 'academia', descanso: false,
  exercicios: [{ nome: 'Agachamento', series: 3, repeticoes: 12 }] };
test('cronograma valida os sete dias, séries e repetições sem prescrever treinos', () => {
  for (let day = 0; day < 7; day++) assert.equal(validateWorkout({ ...plan, dia_semana: day }).dia_semana, day);
  for (const day of [-1, 7, 1.5]) assert.throws(() => validateWorkout({ ...plan, dia_semana: day }));
  for (const value of [0, 51, 1.5, null]) assert.throws(() => validateWorkout({ ...plan, exercicios: [{ ...plan.exercicios[0], series: value }] }));
  assert.throws(() => validateWorkout({ ...plan, exercicios: [] }), /exercício/);
  assert.throws(() => validateWorkout({ ...plan, exercicios: Array(31).fill(plan.exercicios[0]) }));
});
test('descanso limpa exercícios; atividade livre aceita campos de musculação opcionais', () => {
  assert.deepEqual(validateWorkout({ ...plan, descanso: true }).exercicios, []);
  assert.deepEqual(validateWorkout({ ...plan, tipo: 'outro', exercicios: [{ nome: 'Caminhada', series: '', repeticoes: '' }] }).exercicios,
    [{ nome: 'Caminhada', series: null, repeticoes: null }]);
  assert.equal(validateWorkout({ ...plan, titulo: '  Treino A  ' }).titulo, 'Treino A');
  assert.throws(() => validateWorkout({ ...plan, tipo: 'malicioso' }));
});

function repository(resolve, owners = ['a']) {
  let index = 0; const calls = [];
  const client = { from(table) {
    const query = { table, steps: [] };
    const chain = new Proxy({}, { get(_, key) {
      if (key === 'then') return (yes, no) => { calls.push(query); return Promise.resolve(resolve(query)).then(yes, no); };
      return (...args) => { query.steps.push([key, ...args]); return chain; };
    } }); return chain;
  } };
  const repo = createWorkoutRepository({ client, owner: 'a',
    currentUser: async () => ({ id: owners[Math.min(index++, owners.length - 1)] }), request: work => work(new AbortController().signal) });
  return { repo, calls };
}
test('salvar confirma linha da conta e não toca nas métricas', async () => {
  const h = repository(() => ({ data: { ...plan, user_id: 'a', revision: 1 }, error: null }));
  assert.equal((await h.repo.save(plan)).revision, 1);
  assert.equal(h.calls[0].table, 'treinos_semanais');
  const payload = h.calls[0].steps.find(([step]) => step === 'insert')[1];
  assert.equal(payload.user_id, 'a'); assert.ok(!('revision' in payload));
  assert.ok(h.calls.every(call => call.table !== 'metricas_diarias'));
});
test('edição usa revisão e não sobrescreve treino alterado em outra guia', async () => {
  const h = repository(() => ({ data: null, error: null }));
  await assert.rejects(() => h.repo.save(plan, 2), e => e.code === 'CONFLICT');
  assert.ok(h.calls[0].steps.some(([step,key,value]) => step === 'eq' && key === 'revision' && value === 2));
  assert.ok(h.calls[0].steps.some(([step,key,value]) => step === 'eq' && key === 'user_id' && value === 'a'));
});
test('inserção concorrente e falha de rede não anunciam sucesso', async () => {
  const collision = repository(() => ({ data: null, error: { code: '23505' } }));
  await assert.rejects(() => collision.repo.save(plan), e => e.code === 'CONFLICT');
  const offline = repository(() => ({ data: null, error: new Error('offline') }));
  await assert.rejects(() => offline.repo.save(plan), /offline/);
});
test('mudança de sessão impede escrita e descarta resposta da conta anterior', async () => {
  const before = repository(() => ({ data: [], error: null }), ['b']);
  await assert.rejects(() => before.repo.save(plan), e => e.code === 'SESSION'); assert.equal(before.calls.length, 0);
  const after = repository(() => ({ data: [{ ...plan, user_id: 'a', revision: 1 }], error: null }), ['a', 'b']);
  await assert.rejects(() => after.repo.list(), e => e.code === 'SESSION');
});
