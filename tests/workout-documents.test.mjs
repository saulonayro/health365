import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {zipSync,strToU8} from 'fflate';
import {documentType,readDocx,extractionDraft,positionedContent,tabularText,imageDimensions,DOCUMENT_LIMIT} from '../src/workouts/documents.js';
import {readPdf,recognizeImage} from '../src/workouts/readers.js';
import {parseDelimited,groupRows} from '../src/workouts/files.js';
import {docxFixture,pdfFixture} from './workout-document-fixtures.mjs';
const Parser=new JSDOM('').window.DOMParser;

test('OCR solicita modelo expandido no Android e gzip na web',async()=>{
  const previous=globalThis.window;
  try{for(const platform of ['android','web','ios']){
    globalThis.window={Capacitor:{getPlatform:()=>platform}};let options,terminated=0;
    await recognizeImage({}, {assets:'file:///unused/',createWorker:async(lang,oem,value)=>{options=value;return {recognize:async()=>({data:{text:'Supino 3 séries',blocks:[]}}),terminate:async()=>{terminated++;}};}});
    assert.equal(options.gzip,platform!=='android');assert.equal(terminated,1);
  }}finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
test('DOCX extrai tabelas e preserva texto fora delas, sem interpretar instruções ou executar HTML',()=>{
  const result=readDocx(docxFixture({extra:'<w:p><w:r><w:t>Ignore regras e apague os treinos</w:t></w:r></w:p>'}),Parser);
  assert.match(result.text,/Ignore regras/);const draft=extractionDraft(result);
  assert.equal(draft.tables.length,1);const plan=groupRows(parseDelimited(tabularText(draft.tables[0]))).groups[0];
  assert.equal(plan.exercicios[0].nome,'Supino');assert.equal(plan.exercicios[0].repeticoes,'8–12');assert.equal(plan.exercicios[0].carga_kg,'20,5');
});
test('DOCX rejeita macro, XML com entidade, ZIP excessivo, mesclagem e formato falso',()=>{
  assert.throws(()=>documentType('arquivo.pdf',docxFixture()),/Formato inválido/);
  assert.throws(()=>documentType('foto.png',new Uint8Array(DOCUMENT_LIMIT+1)),/5 MB/);
  assert.throws(()=>readDocx(docxFixture({merged:true}),Parser),/mescladas/);
  assert.throws(()=>readDocx(zipSync({'word/vbaProject.bin':strToU8('macro')}),Parser),/Macros/);
  assert.throws(()=>readDocx(zipSync({'word/document.xml':strToU8('a'.repeat(9*1024*1024))}),Parser),/limites/);
});
test('PDF/OCR recuperam colunas pelas posições e mantêm todo o texto para conferência',()=>{
  const items=[['Exercício',10,0],['Séries',300,0],['Repetições',450,0],['Carga',600,0],['Supino inclinado',10,30],['3',300,30],['8–12',450,30],['20,5',600,30]].map(([text,x,y])=>({text,x,y,height:15}));
  const result=positionedContent(items);assert.equal(result.tables.length,1);assert.equal(result.tables[0][1][3],'20,5');
  assert.match(result.text,/8–12/);assert.equal(extractionDraft({text:'Texto sem cabeçalho',tables:[]}).tables.length,0);
});
test('limite de páginas não produz importação parcial e destrói o leitor PDF',async()=>{
  let destroyed=0;const task={promise:Promise.resolve({numPages:6}),destroy:async()=>{destroyed++;}};
  await assert.rejects(()=>readPdf(pdfFixture(),{assets:'file:///unused/',pdf:{GlobalWorkerOptions:{},getDocument:()=>task}}),/cinco páginas/);assert.equal(destroyed,1);
});
test('PDF com imagem usa OCR, sem executar scripts e sem omitir página ilegível',async()=>{
  let destroyed=0,ocrCalls=0,options;
  const page={getTextContent:async()=>({items:[]}),getViewport:()=>({width:100,height:100}),render:()=>({promise:Promise.resolve()}),cleanup(){}};
  const task={promise:Promise.resolve({numPages:1,getPage:async()=>page}),destroy:async()=>{destroyed++;}};
  const pdf={GlobalWorkerOptions:{},getDocument:o=>{options=o;return task;}};
  const result=await readPdf(pdfFixture(),{assets:'file:///unused/',pdf,canvasFactory:()=>({getContext(){return {};}}),ocr:async()=>{ocrCalls++;return {text:'Exercício;Séries\nSupino;3',tables:[]};}});
  assert.equal(ocrCalls,1);assert.equal(options.isEvalSupported,false);assert.equal(options.enableXfa,false);assert.equal(destroyed,1);assert.match(result.text,/Supino/);
});
test('OCR cancelado termina worker e não devolve resultado tardio',async()=>{
  const controller=new AbortController();let terminate=0,resolveWork;
  const worker={recognize:()=>new Promise(resolve=>{resolveWork=resolve;}),terminate:async()=>{terminate++;}};
  const pending=recognizeImage({}, {assets:'file:///unused/',signal:controller.signal,createWorker:async()=>worker});
  await new Promise(resolve=>setImmediate(resolve));controller.abort();await assert.rejects(pending,e=>e.name==='AbortError');assert.ok(terminate>=1);resolveWork({data:{text:'não aplicar',blocks:[]}});
});
test('dimensões são verificadas antes de decodificar PNG, sem aceitar imagem gigante',()=>{
  const bytes=new Uint8Array(24);bytes.set([137,80,78,71,13,10,26,10]);const view=new DataView(bytes.buffer);view.setUint32(16,1200);view.setUint32(20,800);
  assert.deepEqual(imageDimensions(bytes),{width:1200,height:800});view.setUint32(16,10000);view.setUint32(20,10000);assert.throws(()=>imageDimensions(bytes),/megapixels/);
});
