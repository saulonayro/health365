import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM,VirtualConsole} from 'jsdom';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {read} from './harness.mjs';
import {parseDelimited,groupRows,readXlsx,writeXlsx,FILE_LIMIT,suggestedDay} from '../src/workouts/files.js';
import {createWorkoutRepository,WORKOUT_DAYS} from '../assets/js/features/workout-plans.js';
import {stageFileWorkout,readFileWorkout} from '../assets/js/features/workout-file-draft.js';
import {DOCUMENT_LIMIT,extractionDraft,tabularText,readDocx} from '../src/workouts/documents.js';
import {docxFixture} from './workout-document-fixtures.mjs';
const flush=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
const owner='00000000-0000-4000-8000-000000000001';
async function setup(scenario='default',options={}){
  const dom=new JSDOM(read('pages/treinos-arquivos.html'),{url:`https://example.invalid/pages/treinos-arquivos.html?scenario=${scenario}`,runScripts:'outside-only',virtualConsole:new VirtualConsole()});
  const w=dom.window,d=w.document;w.eval(read('tests/ui-fixture.js'));w.eval(read('assets/js/core/config.js'));w.eval(read('assets/js/core/supabase-client.js'));w.eval(read('assets/js/core/auth-fields.js'));
  Object.assign(w,{parseDelimited,groupRows,readXlsx:bytes=>readXlsx(new Uint8Array(bytes),w.DOMParser),writeXlsx,FILE_LIMIT,suggestedDay,createWorkoutRepository,WORKOUT_DAYS,stageFileWorkout});
  Object.assign(w,{DOCUMENT_LIMIT,extractionDraft,tabularText,readUploadedDocument:options.reader??(async file=>readDocx(new Uint8Array(await file.arrayBuffer()),w.DOMParser))});
  w.HTMLElement.prototype.scrollIntoView=function(){};
  const events=[];w.supabaseClient.auth.onAuthStateChange=fn=>{events.push(fn);return {data:{subscription:{unsubscribe(){}}}};};
  const downloads=[];w.URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:test';};w.URL.revokeObjectURL=()=>{};
  const navigations=[];w.testNavigate=target=>{assert.equal(d.getElementById('file-form').getAttribute('aria-busy'),'false','liberar a proteção de envio antes de navegar');navigations.push(target);};
  w.eval(read('src/workouts/page.js').replace(/^import[^\n]+\n/gm,'').replace('location.assign(target)','window.testNavigate(target)'));await flush();
  const $=id=>d.getElementById('file-'+id);
  return {w,d,$,events,downloads,navigations,async paste(text){$('text').value=text;$('text').dispatchEvent(new w.Event('input',{bubbles:true}));$('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush();},async prepare(){ $('prepare').click();await flush();},close:()=>w.close()};
}
test('prévia não grava: exige tipo, kg, campos extras e confirmação de substituir',async()=>{
  const h=await setup();try{
    await h.paste('Dia;Treino;Exercício;Séries;Repetições;Carga (kg);Intervalo\nSegunda-feira;Treino importado;Supino;3;10;20;60s');
    assert.equal(h.$('review').hidden,false);assert.equal(h.$('day').value,'1');assert.equal(h.$('kind').value,'');
    assert.equal(h.$('replace-row').hidden,false);assert.equal(h.$('kg-row').hidden,false);
    h.$('kind').value='academia';await h.prepare();assert.match(h.$('status').textContent,/campos/);
    h.$('ignore').checked=true;await h.prepare();assert.match(h.$('status').textContent,/kg/);
    h.$('kg').checked=true;await h.prepare();assert.match(h.$('status').textContent,/esse dia/);
    h.$('replace').checked=true;await h.prepare();
    assert.deepEqual(h.navigations,['treino-editar.html?dia=1&importar=arquivo']);
    const draft=readFileWorkout(h.w.sessionStorage,owner,1);assert.equal(draft.plan.exercicios[0].carga_kg,20);
    const rows=(await h.w.supabaseClient.from('treinos_semanais').select()).data;assert.notEqual(rows[0].titulo,'Treino importado');
  }finally{h.close();}
});
test('alterar fonte invalida prévia; logout esconde conteúdo; erros preservam texto',async()=>{
  const h=await setup('empty');try{
    await h.paste('Exercício;Séries;Repetições\nSupino;3;10');assert.equal(h.$('review').hidden,false);
    h.$('text').value='novo';h.$('text').dispatchEvent(new h.w.Event('input',{bubbles:true}));assert.equal(h.$('review').hidden,true);
    await h.paste('texto livre');assert.match(h.$('status').textContent,/cabeçalho/);assert.equal(h.$('text').value,'texto livre');
    await h.paste('Exercício\nCaminhada');h.events[0]('SIGNED_OUT',null);assert.equal(h.$('review').hidden,true);assert.equal(h.$('text').value,'');assert.equal(h.$('read').disabled,true);
    assert.equal(h.$('form').getAttribute('aria-busy'),'false');assert.equal(h.$('group').options.length,0);
  }finally{h.close();}
});
test('exportação consulta versão confirmada; estado vazio orienta sem download',async()=>{
  const h=await setup('empty');try{
    h.$('export').click();await flush();assert.equal(h.downloads.length,0);assert.match(h.$('status').textContent,/Não há treinos/);
    h.$('template').click();assert.equal(h.downloads.length,1);
  }finally{h.close();}
  const full=await setup();try{full.$('export').click();await flush();assert.equal(full.downloads.length,1);assert.match(full.$('status').textContent,/confirmados/);}finally{full.close();}
});

test('seletor lê XLSX local e arquivo incompatível não perde o arquivo nem grava',async()=>{
  const h=await setup('empty');try{
    const bytes=writeXlsx([{dia_semana:4,titulo:'Treino da quinta',tipo:'academia',descanso:false,exercicios:[{nome:'Supino',series:3,repeticoes:10,carga_kg:0}]}]);
    let file={name:'treino.xlsx',size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
    Object.defineProperty(h.$('source'),'files',{get:()=>[file]});
    h.$('form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();
    assert.equal(h.$('title').value,'Treino da quinta');assert.equal(h.$('day').value,'4');assert.equal(h.$('kg-row').hidden,false);
    file={name:'treino.doc',size:100};h.$('form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();
    assert.match(h.$('status').textContent,/DOC,/);assert.equal(h.$('review').hidden,true);assert.equal(h.$('source').files[0],file);
    assert.equal((await h.w.supabaseClient.from('treinos_semanais').select()).data.length,0);
  }finally{h.close();}
});

test('duas abas exigem escolha explícita antes de preparar um dia',async()=>{
  const h=await setup('empty');try{
    const files=unzipSync(writeXlsx([{dia_semana:1,titulo:'Treino local',tipo:'outro',descanso:false,exercicios:[{nome:'Caminhada'}]}]));
    files['xl/workbook.xml']=strToU8(strFromU8(files['xl/workbook.xml']).replace('</sheets>','<sheet name="Segunda aba" sheetId="2" r:id="rId3"/></sheets>'));
    files['xl/_rels/workbook.xml.rels']=strToU8(strFromU8(files['xl/_rels/workbook.xml.rels']).replace('</Relationships>','<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>'));
    files['xl/worksheets/sheet2.xml']=files['xl/worksheets/sheet1.xml'];const bytes=zipSync(files);
    Object.defineProperty(h.$('source'),'files',{value:[{name:'abas.xlsx',size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}]});
    h.$('form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();
    assert.equal(h.$('sheet-row').hidden,false);assert.equal(h.$('sheet').value,'');assert.equal(h.$('review').hidden,true);
    h.$('sheet').value='1';h.$('sheet').dispatchEvent(new h.w.Event('change'));assert.equal(h.$('review').hidden,false);
    assert.equal(h.$('title').value,'Treino local');assert.equal(h.w.sessionStorage.getItem('health365:workout-file-draft'),null);
  }finally{h.close();}
});

test('DOCX exige conferir e corrigir texto antes de abrir a prévia; não grava nada',async()=>{
  const h=await setup('empty');try{
    const bytes=docxFixture();Object.defineProperty(h.$('source'),'files',{value:[{name:'ficha.docx',size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}]});
    h.$('form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();
    assert.equal(h.$('extraction').hidden,false);assert.equal(h.$('review').hidden,true);assert.match(h.$('document-table').value,/Supino/);
    h.$('document-use').click();assert.match(h.$('status').textContent,/Compare com o original/);assert.equal(h.$('review').hidden,true);
    h.$('document-reviewed').checked=true;h.$('document-use').click();assert.equal(h.$('review').hidden,false);
    h.$('document-table').dispatchEvent(new h.w.Event('input',{bubbles:true}));assert.equal(h.$('review').hidden,true);assert.equal(h.$('document-reviewed').checked,false);
    assert.equal((await h.w.supabaseClient.from('treinos_semanais').select()).data.length,0);
  }finally{h.close();}
});
test('cancelamento e troca de conta descartam extração tardia, sem perder a seleção',async()=>{
  for(const mode of ['cancel','account']){
    let complete;const h=await setup('empty',{reader:()=>new Promise(resolve=>{complete=resolve;})});
    try{
      const file={name:'ficha.pdf',size:100};Object.defineProperty(h.$('source'),'files',{value:[file]});
      h.$('form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();assert.equal(h.$('cancel-read').hidden,false);
      if(mode==='cancel')h.$('cancel-read').click();else h.events[0]('SIGNED_IN',{user:{id:'outra-conta'}});
      complete({text:'Exercício;Séries\nSupino;3',tables:[]});await flush();
      assert.equal(h.$('extraction').hidden,true);assert.equal(h.$('review').hidden,true);assert.equal(h.$('document-table').value,'');
      if(mode==='cancel'){assert.equal(h.$('source').files[0],file);assert.equal(h.$('read').disabled,false);}
    }finally{h.close();}
  }
});
