import {parseDelimited,groupRows,readXlsx,writeXlsx,FILE_LIMIT,suggestedDay} from './files.js';
import {createWorkoutRepository,WORKOUT_DAYS} from '../../assets/js/features/workout-plans.js';
import {stageFileWorkout} from '../../assets/js/features/workout-file-draft.js';
import {DOCUMENT_LIMIT,extractionDraft,tabularText} from './documents.js';
import {readUploadedDocument} from './readers.js';

async function boot(){
  const $=id=>document.getElementById(id),h=window.Health365FormFields,form=$('file-form'),guard=h.protect(form);
  let owner,repo,plans=[],sheets=[],parsed=null,busy=false,ready=false,version=0,disposed=false,readController=null,documentTables=[],photoUrl=null;
  const say=text=>{$('file-status').textContent=text;};
  const option=(select,value,text)=>{const o=document.createElement('option');o.value=String(value);o.textContent=text;select.append(o);};
  const clearPreview=()=>{parsed=null;$('file-review').hidden=true;$('file-preview').replaceChildren();};
  function clearExtraction(){documentTables=[];$('file-extraction').hidden=true;$('file-original').textContent='';$('file-document-table').value='';$('file-document-reviewed').checked=false;$('file-photo-preview').hidden=true;$('file-photo-preview').removeAttribute('src');if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null;}}
  function invalidate(){version++;sheets=[];clearPreview();clearExtraction();$('file-sheet-row').hidden=true;say('Conteúdo alterado. Clique em Ler e revisar para preparar uma nova prévia.');}
  $('file-source').addEventListener('change',invalidate);$('file-text').addEventListener('input',invalidate);
  $('file-clear').addEventListener('click',()=>{$('file-source').value='';$('file-text').value='';invalidate();$('file-source').focus();});
  function controls(){for(const id of ['file-read','file-export','file-prepare','file-document-use'])$(id).disabled=busy||!ready;for(const id of ['file-source','file-text','file-clear','file-sheet','file-group','file-template','file-document-choice','file-document-table','file-title','file-day','file-kg','file-replace','file-ignore','file-document-reviewed'])$(id).disabled=busy;$('file-kind').disabled=busy||parsed?.groups[Number($('file-group').value)]?.descanso===true;$('file-cancel-read').hidden=!busy||!readController;form.setAttribute('aria-busy',String(busy));}
  $('file-cancel-read').addEventListener('click',()=>{if(!readController)return;readController.abort();readController=null;version++;busy=false;controls();say('Leitura cancelada. O arquivo continua selecionado; nada foi gravado.');$('file-read').focus();});
  function showExtraction(result,file){
    const draft=extractionDraft(result);documentTables=draft.tables;$('file-original').textContent=draft.text;
    $('file-extraction-notices').replaceChildren();for(const notice of draft.notices){const li=document.createElement('li');li.textContent=notice;$('file-extraction-notices').append(li);}
    const choice=$('file-document-choice');choice.replaceChildren();if(documentTables.length>1)option(choice,'','Escolha a tabela');documentTables.forEach((_,i)=>option(choice,i,`Tabela ${i+1}`));$('file-document-choice-row').hidden=documentTables.length<=1;
    $('file-document-table').value=documentTables.length===1?tabularText(documentTables[0]):documentTables.length?'':'Dia;Treino;Exercício;Séries;Repetições;Carga (kg)\n';
    if(/\.(?:jpe?g|png)$/i.test(file.name)){photoUrl=URL.createObjectURL(file);$('file-photo-preview').src=photoUrl;$('file-photo-preview').hidden=false;}
    $('file-extraction').hidden=false;$('file-document-reviewed').checked=false;
    say(documentTables.length?'Texto extraído. Confira o original e a tabela antes de preparar a prévia.':'Texto extraído, mas sem tabela reconhecida. Abra o texto completo e organize as colunas abaixo antes de continuar.');
    $('file-extraction-title').scrollIntoView({block:'start'});
  }
  $('file-document-choice').addEventListener('change',()=>{$('file-document-table').value=$('file-document-choice').value===''?'':tabularText(documentTables[Number($('file-document-choice').value)]);$('file-document-reviewed').checked=false;clearPreview();});
  $('file-document-table').addEventListener('input',()=>{$('file-document-reviewed').checked=false;clearPreview();});
  $('file-document-use').addEventListener('click',()=>{
    if(busy||!ready)return;try{
      if(!$('file-document-reviewed').checked){$('file-document-reviewed').focus();throw new Error('Compare com o original, corrija os dados e marque a confirmação de leitura.');}
      sheets=[{name:'Tabela conferida',rows:parseDelimited($('file-document-table').value)}];$('file-sheet').replaceChildren();option($('file-sheet'),0,'Tabela conferida');$('file-sheet').value='0';preview();$('file-review-title').scrollIntoView({block:'start'});
    }catch(e){clearPreview();say(e.message);}
  });
  function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  function preview(){
    clearPreview();parsed=groupRows(sheets[Number($('file-sheet').value)].rows);
    const select=$('file-group');select.replaceChildren();parsed.groups.forEach((g,i)=>option(select,i,`${g.label} · ${g.exercicios.length} exercício(s)${g.descanso?' · descanso':''}`));
    $('file-extra-list').replaceChildren();for(const line of parsed.ignored){const li=document.createElement('li');li.textContent=line;$('file-extra-list').append(li);}
    $('file-extra').hidden=!parsed.ignored.length;$('file-ignore').checked=false;$('file-review').hidden=false;renderGroup();
    say('Prévia preparada neste dispositivo. Escolha um grupo e o dia de destino; nada foi gravado.');
  }
  function renderGroup(){
    const group=parsed?.groups[Number($('file-group').value)];if(!group)return;
    $('file-day').value=suggestedDay(group.sourceDay)>=0?String(suggestedDay(group.sourceDay)):'';
    $('file-title').value=group.titulo;$('file-kind').value=group.descanso?'outro':'';$('file-kind').disabled=group.descanso;
    $('file-kg-row').hidden=!group.exercicios.some(e=>e.carga_kg);$('file-kg').checked=false;$('file-replace').checked=false;
    const list=$('file-preview');list.replaceChildren();
    for(const e of group.exercicios){const li=document.createElement('li');li.textContent=`${e.nome} · séries: ${e.series||'não informadas'} · repetições: ${e.repeticoes||'não informadas'} · carga: ${e.carga_kg||'não informada'}`;list.append(li);}
    if(group.descanso){const li=document.createElement('li');li.textContent='Dia de descanso, sem exercícios.';list.append(li);}
    $('file-type-note').textContent=group.sourceType?`Tipo escrito no arquivo: ${group.sourceType}. Confirme o tipo abaixo.`:'';destination();
  }
  function destination(){const day=Number($('file-day').value),exists=$('file-day').value!==''&&plans.some(p=>p.dia_semana===day);$('file-replace-row').hidden=!exists;$('file-replace-note').textContent=exists?`Já existe um treino em ${WORKOUT_DAYS[day]}. Ele só mudará se você salvar no editor.`:'';}
  $('file-day').addEventListener('change',()=>{$('file-replace').checked=false;destination();});$('file-group').addEventListener('change',renderGroup);
  $('file-sheet').addEventListener('change',()=>{if($('file-sheet').value===''){clearPreview();return;}try{preview();}catch(e){clearPreview();say(e.message);}});
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!ready||busy)return;
    busy=true;readController=new AbortController();const controller=readController,current=++version;controls();clearPreview();clearExtraction();say('Lendo o conteúdo local…');
    const timer=setTimeout(()=>{if(current===version){controller.abort();readController=null;version++;busy=false;controls();say('A leitura demorou mais de dois minutos. Tente uma ficha menor ou uma foto mais nítida. Nada foi gravado.');}},120000);
    try {
      const file=$('file-source').files[0],text=$('file-text').value;
      if(file&&text.trim())throw new Error('Escolha um arquivo OU cole uma tabela, não os dois.');
      if(file){const documentFile=/\.(docx|pdf|jpe?g|png)$/i.test(file.name);
        if(file.size<=0||file.size>(documentFile?DOCUMENT_LIMIT:FILE_LIMIT))throw new Error(documentFile?'Use um documento ou foto não vazio de até 5 MB.':'Use um arquivo de planilha ou texto não vazio de até 1 MB.');
        if(documentFile){const result=await readUploadedDocument(file,{signal:controller.signal,onProgress:message=>{if(current===version&&!disposed)say(message);}});if(current!==version||disposed)return;showExtraction(result,file);return;}
        if(!/\.(xlsx|csv|tsv|txt)$/i.test(file.name))throw new Error('Use XLSX, CSV, TSV, TXT, DOCX, PDF ou fotos JPG/PNG. DOC, DOCM, HEIC, macros e arquivos protegidos não são aceitos.');
        sheets=/\.xlsx$/i.test(file.name)?readXlsx(new Uint8Array(await file.arrayBuffer())):[{name:'Tabela',rows:parseDelimited(await file.text())}];
      }else sheets=[{name:'Texto colado',rows:parseDelimited(text)}];
      if(current!==version||disposed)return;
      if(!sheets.length||sheets.length>7)throw new Error('Use um arquivo com uma a sete abas.');
      $('file-sheet').replaceChildren();if(sheets.length>1)option($('file-sheet'),'','Escolha a aba');sheets.forEach((s,i)=>option($('file-sheet'),i,s.name));
      $('file-sheet-row').hidden=sheets.length===1;
      if(sheets.length===1){$('file-sheet').value='0';preview();}else say('Escolha qual aba deseja revisar. Nenhuma aba foi importada automaticamente.');
    }catch(e){if(current!==version||disposed)return;sheets=[];$('file-sheet-row').hidden=true;say(e.message||'Não foi possível ler o arquivo. Tente uma foto mais nítida ou uma cópia simples do documento. Nada foi gravado.');}
    finally{clearTimeout(timer);if(current===version){readController=null;busy=false;controls();}}
  });
  $('file-prepare').addEventListener('click',async()=>{
    if(!ready||busy||!parsed||!h.validate($('file-review-form')))return;
    const group=parsed.groups[Number($('file-group').value)],day=Number($('file-day').value);let target=null;
    try {
      if(parsed.ignored.length&&!$('file-ignore').checked)throw new Error('Confira e autorize os campos que não serão importados.');
      if(!$('file-kg-row').hidden&&!$('file-kg').checked)throw new Error('Confirme que as cargas estão em kg. Não fazemos conversão automática.');
      if(!$('file-replace-row').hidden&&!$('file-replace').checked)throw new Error('Confirme que deseja preparar uma alteração para esse dia.');
      busy=true;controls();const user=await h.request(()=>Health365Auth.currentUser());if(user?.id!==owner||disposed)throw new Error('Sua conta mudou. Reabra a importação.');
      target=stageFileWorkout(sessionStorage,owner,{...group,titulo:$('file-title').value},day,$('file-kind').value,plans.find(p=>p.dia_semana===day)?.revision??null);
    }catch(e){say(e.message);}finally{busy=false;controls();}
    if(target&&!disposed){guard.clean();location.assign(target);}
  });
  $('file-export').addEventListener('click',async()=>{
    if(!ready||busy)return;busy=true;controls();say('Consultando o cronograma antes de exportar…');
    try{const rows=await repo.list();if(disposed)return;if(!rows.length)throw new Error('Não há treinos confirmados para exportar. Você pode baixar o modelo vazio.');plans=rows;download(writeXlsx(rows),'health365-treinos.xlsx');say('Excel preparado somente com os treinos confirmados. O navegador ou Android pode pedir onde salvar.');}catch(e){say(e.message);}finally{busy=false;controls();}
  });
  $('file-template').addEventListener('click',()=>{try{download(writeXlsx([]),'health365-modelo-treinos.xlsx');say('Modelo vazio preparado. Preencha as colunas e volte para revisar.');}catch{say('Não foi possível gerar o modelo neste navegador.');}});
  for(let i=0;i<7;i++)option($('file-day'),i,WORKOUT_DAYS[i]);
  window.addEventListener('pagehide',()=>{disposed=true;version++;readController?.abort();clearExtraction();});
  supabaseClient.auth.onAuthStateChange((event,session)=>{
    if(owner&&(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==owner))){disposed=true;ready=false;busy=false;version++;readController?.abort();readController=null;plans=[];sheets=[];clearPreview();clearExtraction();for(const id of ['file-extra-list','file-group','file-sheet'])$(id).replaceChildren();form.reset();guard.clean();controls();say('Sua conta mudou. Reabra a importação.');location.replace('landing.html');}
  });
  try{const c=await h.request(()=>Health365Auth.requireProfile());if(!c||disposed)return;owner=c.user.id;repo=createWorkoutRepository({client:supabaseClient,owner,currentUser:()=>Health365Auth.currentUser(),request:fn=>h.request(fn)});plans=await repo.list();if(disposed)return;ready=true;controls();say('Escolha um arquivo ou cole uma tabela. A leitura não envia dados à Groq.');}catch{say('Não foi possível consultar sua conta e cronograma. Reabra esta página para tentar novamente.');}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
