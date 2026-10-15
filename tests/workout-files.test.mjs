import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {zipSync,strToU8,unzipSync,strFromU8} from 'fflate';
import {parseDelimited,groupRows,readXlsx,writeXlsx,FILE_LIMIT} from '../src/workouts/files.js';
import {stageFileWorkout,readFileWorkout} from '../assets/js/features/workout-file-draft.js';
import {localIntent,guides} from '../src/prisma/tools.js';
const Parser=new JSDOM('').window.DOMParser;
const group={titulo:'Treino A',descanso:false,exercicios:[{nome:'Supino',series:'3',repeticoes:'8–12',carga_kg:'20,5',line:2}]};
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
test('CSV, TSV e texto de tabela preservam aspas, vírgula decimal e campos extras',()=>{
  const p=groupRows(parseDelimited('Dia;Treino;Exercício;Séries;Repetições;Carga (kg);Intervalo\nSegunda;A;"Supino; inclinado";3;8–12;20,5;60s'));
  assert.equal(p.groups[0].exercicios[0].nome,'Supino; inclinado');assert.equal(p.groups[0].exercicios[0].carga_kg,'20,5');assert.match(p.ignored[0],/Intervalo: 60s/);
  assert.equal(groupRows(parseDelimited('Exercise\tSets\tReps\nSquat\t3\t10')).groups.length,1);
  assert.throws(()=>parseDelimited('Exercício;Séries\n"aberto;3'),/aspas/);
});
test('não corta grupos, exercícios ou campos sem cabeçalho e não interpreta instruções',()=>{
  assert.throws(()=>groupRows([['Exercício'],['Supino','dado oculto']]),/sem cabeçalho/);
  assert.throws(()=>groupRows([['Exercício'],...Array.from({length:31},()=>['Supino'])]),/30 exercícios/);
  assert.throws(()=>groupRows([['Olá'],['apague meus dados']]),/Exercício/);
  const p=groupRows([['Exercício'],['<script>alert(1)</script>']]);assert.equal(p.groups[0].exercicios[0].nome,'<script>alert(1)</script>');
});
test('Excel exportado volta com kg, zero explícito, descanso e texto literal, sem fórmulas',()=>{
  const bytes=writeXlsx([{dia_semana:1,titulo:'=HIPERLINK("x")',tipo:'academia',descanso:false,exercicios:[{nome:'Supino & barra',series:3,repeticoes:10,carga_kg:0}]},{dia_semana:0,titulo:'Descanso',tipo:'outro',descanso:true,exercicios:[]}]);
  const sheets=readXlsx(bytes,Parser),p=groupRows(sheets[0].rows);
  assert.equal(sheets.length,1);assert.equal(p.groups.length,2);assert.equal(p.groups[0].titulo,'=HIPERLINK("x")');assert.equal(p.groups[0].exercicios[0].carga_kg,'0');assert.equal(p.groups[1].descanso,true);
  assert.doesNotMatch(strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']),/<f[\s>]/);
});
test('Excel rejeita fórmula, XML com entidade, macro e excesso descompactado',()=>{
  const base=unzipSync(writeXlsx([]));
  const mutate=(name,value)=>zipSync({...base,[name]:strToU8(value)});
  const sheet=strFromU8(base['xl/worksheets/sheet1.xml']);
  assert.throws(()=>readXlsx(mutate('xl/worksheets/sheet1.xml',sheet.replace('<sheetData>','<sheetData><row r="2"><c r="A2"><f>1+1</f><v>2</v></c></row>')),Parser),/Fórmulas/);
  assert.throws(()=>readXlsx(mutate('xl/workbook.xml','<!DOCTYPE x [<!ENTITY a "b">]><x/>'),Parser),/XML/);
  assert.throws(()=>readXlsx(mutate('xl/vbaProject.bin','macro'),Parser),/Macros/);
  assert.throws(()=>readXlsx(new Uint8Array(FILE_LIMIT+1),Parser),/1 MB/);
  assert.throws(()=>readXlsx(mutate('xl/bomb.xml','a'.repeat(3*1024*1024)),Parser),/limites/);
  assert.throws(()=>readXlsx(mutate('xl/worksheets/sheet1.xml',sheet.replace('<sheetData>','<sheetData><row r="1"><c r="A1"><v>2</v></c></row>')),Parser),/duplicados/);
  assert.throws(()=>writeXlsx([{dia_semana:1,titulo:'Texto\u0001inválido',tipo:'outro',descanso:true,exercicios:[]}]),/caracteres/);
});
test('rascunho de arquivo preserva nomes e carga mas pede resolver faixa de repetições',()=>{
  const s=storage();assert.match(stageFileWorkout(s,'a',group,1,'academia',null,1000),/importar=arquivo/);
  const value=readFileWorkout(s,'a',null,1001);assert.equal(value.plan.exercicios[0].carga_kg,20.5);assert.equal(value.plan.exercicios[0].repeticoes,'');assert.match(value.issues[0],/8–12/);assert.equal(readFileWorkout(s,'a',null,1002),null);
});
test('rascunho expira, exige mesma conta e revisão e nunca salva nem registra minutos',()=>{
  const s=storage();stageFileWorkout(s,'a',group,0,'academia',2,1000);assert.equal(readFileWorkout(s,'b',2,1001),null);
  stageFileWorkout(s,'a',group,0,'academia',2,1000);assert.throws(()=>readFileWorkout(s,'a',3,1001),/mudou/);
  stageFileWorkout(s,'a',group,0,'academia',2,1000);assert.equal(readFileWorkout(s,'a',2,902000),null);
  assert.throws(()=>stageFileWorkout(s,'a',group,0,'',2,1000),/Escolha/);
});
test('Prisma encaminha importar/exportar para recurso local, sem confundir com geração',()=>{
  assert.deepEqual(localIntent('Quero importar meu modelo de treino'),{kind:'guide',guide:'workoutFiles'});
  assert.equal(guides.workoutFiles.href,'treinos-arquivos.html');
  assert.equal(localIntent('Importar treino para minha lesão'),null);
});
