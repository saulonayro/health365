import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkoutModel, validateWorkoutPreferences, stageWorkoutImport, readWorkoutImport } from '../assets/js/features/workout-models.js';
const prefs={tipo:'academia',nivel:'iniciante',objetivo:'fortalecer'};
const model={titulo:'Modelo de corpo inteiro',tipo:'academia',exercicios:[{nome:'Agachamento sem carga',series:1,repeticoes:8}]};
test('usuário escolhe o tipo; modelo não pode trocá-lo ou trazer doses/cargas',()=>{
  assert.deepEqual(validateWorkoutPreferences(prefs),prefs);
  assert.throws(()=>validateWorkoutPreferences({...prefs,tipo:''}));
  assert.throws(()=>validateWorkoutPreferences({...prefs,doenca:'qualquer'}));
  assert.equal(validateWorkoutModel(model,prefs.tipo).tipo,'academia');
  assert.throws(()=>validateWorkoutModel({...model,tipo:'outro'},prefs.tipo));
  assert.throws(()=>validateWorkoutModel({...model,exercicios:[{nome:'Teste',series:100,repeticoes:100}]}));
  assert.throws(()=>validateWorkoutModel({...model,exercicios:[{...model.exercicios[0],carga:100}]}));
});
test('importação é rascunho de uso único, por conta/dia, com validade e falha de armazenamento explícitas',()=>{
  const data=new Map(),store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  assert.equal(stageWorkoutImport(store,'a',model,2,1000),'treino-editar.html?dia=2&importar=prisma');
  assert.equal(readWorkoutImport(store,'b',1001),null);
  assert.equal(readWorkoutImport(store,'a',1001).plan.dia_semana,2);
  assert.equal(readWorkoutImport(store,'a',1001),null);
  stageWorkoutImport(store,'a',model,2,1000);
  assert.equal(readWorkoutImport(store,'a',1000000),null);
  assert.throws(()=>stageWorkoutImport({setItem:()=>{throw Error('blocked')}},'a',model,1));
});
