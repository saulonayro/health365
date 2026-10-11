import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkout } from '../assets/js/features/workout-plans.js';
import { validateWorkoutModel } from '../assets/js/features/workout-models.js';
const exercise = { nome: 'Supino', series: 3, repeticoes: 10 };
const plan = { dia_semana: 1, titulo: 'Treino A', tipo: 'academia', descanso: false, exercicios: [exercise] };
test('carga é opcional, distingue zero, aceita centésimos e preserva contratos antigos', () => {
  assert.deepEqual(validateWorkout(plan).exercicios, [exercise]);
  for (const value of ['', null]) assert.equal(validateWorkout({ ...plan, exercicios: [{ ...exercise, carga_kg: value }] }).exercicios[0].carga_kg, null);
  for (const value of [0, 1.25, '25.5', 1000]) assert.equal(validateWorkout({ ...plan, exercicios: [{ ...exercise, carga_kg: value }] }).exercicios[0].carga_kg, Number(value));
  for (const value of [-1, 1000.01, 1.001, Infinity, true, 'abc']) assert.throws(() => validateWorkout({ ...plan, exercicios: [{ ...exercise, carga_kg: value }] }), /carga/i);
});
test('Prisma não pode prescrever cargas no modelo educativo', () => {
  assert.throws(() => validateWorkoutModel({ titulo: 'Treino A', tipo: 'academia', exercicios: [{ ...exercise, carga_kg: 25 }] }));
  assert.deepEqual(validateWorkoutModel({ titulo: 'Treino A', tipo: 'academia', exercicios: [exercise] }).exercicios, [exercise]);
});
