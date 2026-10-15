import {cp,mkdir,readFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const root=resolve(import.meta.dirname,'..'),require=createRequire(import.meta.url);
const destination=resolve(root,'assets/vendor/workout-readers');
const tess=dirname(require.resolve('tesseract.js/package.json'));
const core=dirname(createRequire(resolve(tess,'package.json')).resolve('tesseract.js-core/package.json'));
const pdf=dirname(require.resolve('pdfjs-dist/package.json'));
const lang=dirname(require.resolve('@tesseract.js-data/por/package.json'));
await Promise.all(['','core','lang','fonts','cmaps','pdf-wasm'].map(dir=>mkdir(resolve(destination,dir),{recursive:true})));
await build({entryPoints:[resolve(pdf,'legacy/build/pdf.mjs')],outfile:resolve(destination,'pdf.min.js'),bundle:true,format:'iife',globalName:'Health365Pdf',platform:'browser',target:'chrome90',minify:true,sourcemap:false,banner:{js:'/*! PDF.js — Copyright Mozilla Foundation. Licensed under Apache-2.0; see LICENSE-PDFJS.txt. */'}});
await build({entryPoints:[resolve(pdf,'legacy/build/pdf.worker.mjs')],outfile:resolve(destination,'pdf-worker.min.js'),bundle:true,format:'iife',globalName:'pdfjsWorker',footer:{js:'globalThis.pdfjsWorker=pdfjsWorker;'},platform:'browser',target:'chrome90',minify:true,sourcemap:false});
await build({entryPoints:[resolve(root,'src/workouts/ocr-runtime.js')],outfile:resolve(destination,'ocr-runtime.min.js'),inject:[resolve(root,'src/workouts/ocr-worker-factory.js')],bundle:true,format:'iife',globalName:'Health365OCR',platform:'browser',target:'chrome90',minify:true,sourcemap:false,banner:{js:'/*! Tesseract.js — Apache-2.0; see LICENSE-APACHE-2.txt. */'}});
await Promise.all([
  cp(resolve(tess,'dist/worker.min.js'),resolve(destination,'ocr-worker.min.js')),
  cp(resolve(lang,'4.0.0_best_int/por.traineddata.gz'),resolve(destination,'lang/por.traineddata.gz')),
  ...['','-simd','-relaxedsimd'].map(variant=>cp(resolve(core,`tesseract-core${variant}-lstm.wasm.js`),resolve(destination,'core',`tesseract-core${variant}-lstm.wasm.js`))),
  cp(resolve(core,'LICENSE'),resolve(destination,'LICENSE-APACHE-2.txt')),
  cp(resolve(pdf,'LICENSE'),resolve(destination,'LICENSE-PDFJS.txt')),
  cp(resolve(pdf,'standard_fonts'),resolve(destination,'fonts'),{recursive:true}),
  cp(resolve(pdf,'cmaps'),resolve(destination,'cmaps'),{recursive:true}),
  cp(resolve(pdf,'wasm'),resolve(destination,'pdf-wasm'),{recursive:true})
]);
// Evitar que uma mudança de pacote remova silenciosamente a licença do bundle principal.
if(!(await readFile(resolve(destination,'pdf.min.js'),'utf8')).includes('Apache'))throw new Error('Licença do PDF.js ausente.');
console.log('Leitores locais de DOCX/PDF/fotos preparados, com modelo OCR de português.');
