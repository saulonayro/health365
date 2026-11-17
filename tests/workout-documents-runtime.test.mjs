import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtemp,readFile,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {gunzipSync} from 'node:zlib';
import {readPdf,recognizeImage} from '../src/workouts/readers.js';
import {extractionDraft} from '../src/workouts/documents.js';
import {pdfFixture,photoFixture,scannedPdfFixture} from './workout-document-fixtures.mjs';
const require=createRequire(import.meta.url);

test('Tesseract real lê o modelo expandido usado no APK Android', {timeout:60000},async()=>{
  const {createWorker}=require('tesseract.js'),folder=await mkdtemp(resolve(tmpdir(),'health365-ocr-'));
  const model=resolve(folder,'por.traineddata'),previous=globalThis.window;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000);
  try{
    const compressed=resolve(dirname(require.resolve('@tesseract.js-data/por/package.json')),'4.0.0_best_int/por.traineddata.gz');
    await writeFile(model,gunzipSync(await readFile(compressed)));globalThis.window={Capacitor:{getPlatform:()=> 'android'}};
    const result=await recognizeImage(photoFixture(),{assets:'file:///unused/',signal:controller.signal,createWorker:(lang,oem,opts)=>{assert.equal(opts.gzip,false);return createWorker(lang,oem,{langPath:folder,gzip:opts.gzip,cacheMethod:'none',logger:opts.logger,errorHandler:opts.errorHandler});}});
    assert.match(result.text,/Supino/i);assert.match(result.text,/Remada/i);assert.match(result.text,/20/);
  }finally{clearTimeout(timer);if(previous===undefined)delete globalThis.window;else globalThis.window=previous;await unlink(model).catch(e=>{if(e.code!=='ENOENT')throw e;});await rmdir(folder);}
});
test('PDF.js real extrai a ficha PDF em tabela, sem OCR nem rede',async()=>{
  const lib=await import('pdfjs-dist/legacy/build/pdf.mjs');
  lib.GlobalWorkerOptions.workerSrc=pathToFileURL(resolve(dirname(require.resolve('pdfjs-dist/package.json')),'legacy/build/pdf.worker.mjs')).href;
  const facade={GlobalWorkerOptions:{},getDocument:opts=>lib.getDocument({...opts,standardFontDataUrl:undefined,useSystemFonts:true})};
  const result=await readPdf(pdfFixture(),{assets:'file:///unused/',pdf:facade,ocr:async()=>{throw new Error('OCR não deveria ser chamado para PDF textual.');}});
  const draft=extractionDraft(result);assert.match(result.text,/Supino/);assert.equal(draft.tables.length,1);assert.equal(draft.tables[0][1][2],'10');
});
test('Tesseract real em português reconhece foto impressa e mantém números para revisão', {timeout:60000},async()=>{
  const {createWorker}=require('tesseract.js');
  const langPath=resolve(dirname(require.resolve('@tesseract.js-data/por/package.json')),'4.0.0_best_int');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000);
  try{const result=await recognizeImage(photoFixture(),{assets:'file:///unused/',signal:controller.signal,createWorker:(lang,oem,opts)=>createWorker(lang,oem,{langPath,cacheMethod:'none',logger:opts.logger,errorHandler:opts.errorHandler})});
    assert.match(result.text,/Supino/i);assert.match(result.text,/Remada/i);assert.match(result.text,/20/);assert.ok(result.tables.length>=1);assert.ok(result.notices.length);
  }finally{clearTimeout(timer);}
});
test('PDF digitalizado real é renderizado pelo PDF.js e lido pelo OCR local', {timeout:60000},async()=>{
  const lib=await import('pdfjs-dist/legacy/build/pdf.mjs');
  lib.GlobalWorkerOptions.workerSrc=pathToFileURL(resolve(dirname(require.resolve('pdfjs-dist/package.json')),'legacy/build/pdf.worker.mjs')).href;
  const pdfRequire=createRequire(require.resolve('pdfjs-dist/package.json')),{createCanvas}=pdfRequire('@napi-rs/canvas');
  const {createWorker}=require('tesseract.js'),langPath=resolve(dirname(require.resolve('@tesseract.js-data/por/package.json')),'4.0.0_best_int');
  const facade={GlobalWorkerOptions:{},getDocument:opts=>lib.getDocument({...opts,useSystemFonts:true})};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000);
  try{const result=await readPdf(await scannedPdfFixture(),{assets:'file:///unused/',pdf:facade,signal:controller.signal,canvasFactory:()=>createCanvas(1,1),ocr:(canvas,options)=>recognizeImage(canvas.toBuffer('image/png'),{...options,assets:'file:///unused/',createWorker:(lang,oem,opts)=>createWorker(lang,oem,{langPath,cacheMethod:'none',logger:opts.logger,errorHandler:opts.errorHandler})})});
    assert.match(result.text,/Supino/i);assert.match(result.text,/Remada/i);assert.equal(extractionDraft(result).tables.length,1);assert.ok(result.notices.some(s=>/reconhecimento/.test(s)));
  }finally{clearTimeout(timer);}
});
