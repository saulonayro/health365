import { createMealRepository,mealTotal } from '../features/calorie-meals.js';
import { readNutritionDraft } from '../features/nutrition-chat.js';
import { createAccountServices } from '../features/account-services.js';

async function boot() {
  const $=id=>document.getElementById(id), h=window.Health365FormFields, form=$('meal-form'), guard=h.protect(form);
  const storageKey='health365-meal-pending-ids';
  let owner,profile,repo,rows=[],busy=false,ready=false,editing=null,pending=null,origin='manual';
  const favoriteForm=$('favorite-form'),favoriteGuard=h.protect(favoriteForm);
  let account,favoriteRows=[],favoritePending=null,favoriteId=crypto.randomUUID();
  const fmt=n=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(n);
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:profile?.timezone || 'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const say=text=>{$('meal-load-status').textContent=text;};
  let draftId=crypto.randomUUID(),operationId=crypto.randomUUID();
  function renderPeriod() {
    const date=$('meal-selected-date').value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
    const label=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${date}T12:00:00Z`));
    $('meal-period').textContent=`${date===today()?'Hoje, ':''}${label}`;
  }
  function remember(value) {
    try {
      if(!value){sessionStorage.removeItem(storageKey);return;}
      const marker=JSON.stringify({owner,id:value.id,operationId:value.operationId,date:value.data});
      sessionStorage.setItem(storageKey,marker);
      if(sessionStorage.getItem(storageKey)!==marker)throw new Error('Armazenamento indisponível');
    } catch {if(value)throw Object.assign(new Error('Não foi possível guardar os identificadores de recuperação. Nenhum pedido foi enviado. Habilite o armazenamento antes de confirmar.'),{code:'STORAGE'});}
  }
  function controls() {
    $('meal-fields').disabled=!ready || busy || Boolean(pending);
    $('meal-open').disabled=!ready || busy || Boolean(pending);
    for(const id of ['meal-selected-date','meal-reload','meal-logout']) $(id).disabled=!ready || busy;
    $('meal-reload').disabled=!repo||busy;
    $('meal-retry').hidden=!pending; $('meal-retry').disabled=busy;
    document.querySelectorAll('[data-meal-action]').forEach(b=>{b.disabled=busy || Boolean(pending);});
    $('meal-remove-cancel').disabled=busy; $('meal-remove-yes').disabled=busy || Boolean(pending);
    $('favorites-reload').disabled=busy||!account;
    favoriteForm.querySelectorAll('input').forEach(input=>{input.disabled=busy||Boolean(favoritePending);});
    favoriteForm.querySelectorAll('button').forEach(button=>{button.disabled=busy||(button.id==='favorite-cancel'&&Boolean(favoritePending));});
    document.querySelectorAll('[data-favorite-action]').forEach(button=>{button.disabled=busy||Boolean(pending)||Boolean(favoritePending);});
  }
  function reset(clearMarker=true) {
    editing=null;pending=null;origin='manual';draftId=crypto.randomUUID();operationId=crypto.randomUUID();if(clearMarker)remember(null);
    form.reset(); $('meal-date').value=$('meal-selected-date').value;
    $('meal-editor-title').textContent='Registrar refeição'; $('meal-origin').textContent='Registro manual. Nada foi salvo.';
    h.clear(form);h.status(form,'');guard.clean();$('meal-remove-confirm').hidden=true;controls();
  }
  function openEditor() { $('meal-editor').hidden=false; $('meal-name').focus(); }
  function render() {
    const total=mealTotal(rows); $('meal-total').textContent=total===null?'Sem registro':`${fmt(total)} kcal`;
    $('meal-total').removeAttribute('data-pending');
    const count=rows.filter(row=>!row.removida).length;
    $('meal-count').textContent=count===0?'':`${count} ${count===1?'refeição':'refeições'}`;
    renderPeriod();
    $('meal-list').replaceChildren();$('meal-removed-list').replaceChildren();
    if(!rows.some(row=>!row.removida)) {const li=document.createElement('li');li.textContent='Nenhuma refeição confirmada neste dia.';$('meal-list').append(li);}
    for(const row of rows) {
      const li=document.createElement('li'), info=document.createElement('div'),title=document.createElement('strong'),caption=document.createElement('small'),actions=document.createElement('div');
      title.textContent=`${row.descricao || 'Refeição sem nome'} · ${fmt(Number(row.calorias))} kcal`;
      caption.textContent=Health365Data.mealOrigin(row.origem);info.append(title,caption);actions.className='meal-actions';
      for(const [action,label] of row.removida?[['restore','Restaurar']]:[['edit','Editar'],['remove','Remover'],['favorite','Favoritar']]) {
        const button=document.createElement('button');button.type='button';button.className='workout-button';button.textContent=label;button.dataset.mealAction=action;button.setAttribute('aria-label',`${label}: ${row.descricao || 'refeição sem nome'}`);
        button.addEventListener('click',()=>guard.request(()=>{
          if(action==='edit') {
            editing=row;origin=row.origem;draftId=row.id;operationId=crypto.randomUUID();
            $('meal-name').value=row.descricao;$('meal-kcal').value=row.calorias;$('meal-date').value=row.data;
            $('meal-editor-title').textContent='Editar refeição';$('meal-origin').textContent=`${Health365Data.mealOrigin(row.origem)}. Alterar o valor em kcal torna o registro manual. Revise antes de confirmar.`;guard.clean();openEditor();
          } else if(action==='favorite') {
            favoriteGuard.request(()=>{favoriteId=crypto.randomUUID();favoriteForm.reset();$('favorite-name').value=row.descricao||'Minha preparação';$('favorite-kcal').value=row.calorias;favoriteForm.hidden=false;favoriteGuard.clean();$('favorite-portion').focus();});
          } else if(action==='remove') {
            $('meal-remove-confirm').hidden=false;$('meal-remove-text').textContent=`Remover ${row.descricao || 'esta refeição'} (${fmt(Number(row.calorias))} kcal) do total? Você poderá restaurar.`;
            $('meal-remove-yes').onclick=()=>void mutate({id:row.id,operationId:crypto.randomUUID(),revision:row.revision,action:'remover',...pick(row)});$('meal-remove-cancel').focus();
          } else void mutate({id:row.id,operationId:crypto.randomUUID(),revision:row.revision,action:'restaurar',...pick(row)});
        })); actions.append(button);
      }
      li.append(info,actions);(row.removida?$('meal-removed-list'):$('meal-list')).append(li);
    }
    $('meal-removed').hidden=!rows.some(row=>row.removida);controls();
  }
  const pick=row=>({data:row.data,descricao:row.descricao,calorias:row.calorias,origem:row.origem});
  async function load() {
    if(busy)return;busy=true;controls();renderPeriod();say('Consultando registros…');
    try {
      rows=await repo.list($('meal-selected-date').value);ready=true;render();
      let stored;try{stored=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
      if(pending) {say('Confira os registros e repita a mesma confirmação para verificar a operação pendente. Uma consulta da lista não confirma sozinha uma edição ou remoção.');}
      else if(stored?.owner===owner && rows.some(row=>row.id===stored.id)) {
        reset();say('Registro encontrado no banco após a confirmação anterior. Revise a lista; nenhuma refeição foi duplicada.');
      } else if(stored?.owner===owner && stored.date===$('meal-selected-date').value) {
        draftId=stored.id;operationId=stored.operationId;say('Rascunho anterior sem confirmação encontrada. Reutilizaremos seus identificadores para não duplicar uma operação; preencha os valores novamente.');
      } else say('');
    } catch(error) {ready=false;$('meal-options').open=true;say(error.code==='SESSION'?error.message:'Não foi possível consultar os registros. Confira a conexão e use Atualizar registros; seu rascunho foi mantido.');}
    finally {busy=false;controls();$('meal-reload').disabled=!repo;}
  }
  async function mutate(value) {
    if(busy)return;busy=true;pending=value;controls();h.busy(form,true);h.status(form,'Confirmando registro no banco…');
    let confirmed=false;
    try {
      remember(value);
      const saved=await repo.save(value);confirmed=true;pending=null;remember(null);
      $('meal-selected-date').value=saved.data;loadedDate=saved.data;
      h.status(form,'Registro confirmado. Atualizando o total…');guard.clean();
      window.dispatchEvent(new CustomEvent('health365:calories-saved',{detail:{owner,date:saved.data}}));
      window.dispatchEvent(new CustomEvent('health365:metric-saved'));
    } catch(error) {
      if(['40001','SESSION','23514','42501','STORAGE'].includes(error.code)) {pending=null;remember(null);ready=false;$('meal-options').open=true;}
      const feedback=error.code==='40001'?'O registro mudou em outra tela. Seu texto foi preservado; atualize a versão salva antes de editar.':['SESSION','STORAGE'].includes(error.code)?error.message:'Não foi possível confirmar. Seus dados foram mantidos; repetir a mesma confirmação não cria outra refeição.';
      h.status(form,feedback);say(feedback);
    } finally {busy=false;h.busy(form,false);controls();$('meal-reload').disabled=!repo;}
    if(confirmed) {reset();$('meal-editor').hidden=true;await load();say(ready?'Registro confirmado e total atualizado.':'Registro confirmado, mas a consulta do total falhou. Use Atualizar.');$('meal-open').focus();}
  }
  form.addEventListener('submit',event=>{event.preventDefault();if(busy||!ready||pending||!h.validate(form))return;
    void mutate({id:draftId,operationId,revision:editing?.revision??null,action:'salvar',data:$('meal-date').value,descricao:$('meal-name').value,calorias:$('meal-kcal').value,origem:origin});});
  $('meal-retry').addEventListener('click',()=>{if(pending)void mutate(pending);});
  $('meal-open').addEventListener('click',openEditor);
  $('meal-cancel').addEventListener('click',()=>guard.request(()=>{reset();$('meal-editor').hidden=true;$('meal-open').focus();}));
  $('meal-remove-cancel').addEventListener('click',()=>{$('meal-remove-confirm').hidden=true;});
  // Consultar novamente não abandona os IDs de uma confirmação sem resposta,
  // inclusive quando a página reabriu antes de a gravação ficar visível.
  $('meal-reload').addEventListener('click',()=>{if(pending)void load();else guard.request(()=>{reset(false);void load();});});
  let loadedDate='';
  $('meal-selected-date').addEventListener('change',()=>{const next=$('meal-selected-date').value;$('meal-selected-date').value=loadedDate;guard.request(()=>{$('meal-selected-date').value=next;loadedDate=next;reset();void load();});});
  $('meal-kcal').addEventListener('input',()=>{origin='manual';$('meal-origin').textContent='Calorias editadas por você. Revise antes de confirmar.';});
  $('meal-logout').addEventListener('click',()=>guard.request(async()=>{remember(null);try{await Health365Auth.signOut();}catch{say('Não foi possível sair. Tente novamente.');}}));
  async function loadFavorites(){
    if(!account||busy)return;busy=true;controls();$('favorites-status').textContent='Consultando favoritos…';
    try{favoriteRows=await account.favorites();$('favorites-list').replaceChildren();
      for(const row of favoriteRows){const li=document.createElement('li'),text=document.createElement('p'),use=document.createElement('button'),remove=document.createElement('button');
        text.textContent=`${row.nome} · ${row.porcao} · ${fmt(Number(row.calorias))} kcal`;
        use.type=remove.type='button';use.className=remove.className='workout-button';use.dataset.favoriteAction='use';use.dataset.favoriteId=row.id;remove.dataset.favoriteAction='remove';use.textContent='Revisar e registrar';remove.textContent='Remover favorito';remove.setAttribute('aria-label',`Remover favorito ${row.nome}`);
        use.addEventListener('click',()=>{if(busy||pending)return;guard.request(()=>{reset();$('meal-name').value=row.nome;$('meal-kcal').value=row.calorias;$('meal-origin').textContent=`Favorito: ${row.porcao}. Confira se a porção é a mesma; ajuste calorias e data antes de confirmar. Nada foi registrado.`;openEditor();form.dispatchEvent(new Event('input',{bubbles:true}));});});
        remove.addEventListener('click',()=>{if(busy)return;$('favorite-remove-text').textContent=`Remover o atalho ${row.nome}? Seus registros de refeições serão preservados.`;$('favorite-remove-confirm').hidden=false;$('favorite-remove-cancel').focus();$('favorite-remove-yes').onclick=()=>void removeFavorite(row.id);});li.append(text,use,remove);$('favorites-list').append(li);}
      $('favorites-status').textContent=favoriteRows.length?`${favoriteRows.length} de até 100 favoritos.`:'Nenhum favorito ainda. Use Favoritar em uma refeição registrada.';
    }catch{$('favorites-status').textContent='Favoritos indisponíveis. Verifique a conexão e a atualização do servidor; seus registros continuam disponíveis.';}
    finally{busy=false;controls();}
  }
  async function removeFavorite(id){if(busy)return;busy=true;controls();try{await account.removeFavorite(id);$('favorite-remove-confirm').hidden=true;}catch{$('favorites-status').textContent='Remoção não confirmada. Atualize os favoritos ou repita a mesma remoção.';}finally{busy=false;controls();}await loadFavorites();}
  favoriteForm.addEventListener('submit',event=>{event.preventDefault();if(busy||(!favoritePending&&!h.validate(favoriteForm)))return;
    favoritePending ||= {id:favoriteId,nome:$('favorite-name').value,porcao:$('favorite-portion').value,calorias:$('favorite-kcal').value};
    void (async()=>{busy=true;controls();h.status(favoriteForm,'Salvando favorito…');let saved=false;
      try{await account.favorite(favoritePending);favoritePending=null;favoriteGuard.clean();favoriteForm.hidden=true;saved=true;}
      catch(error){if(['23514','42501','SESSION'].includes(error.code))favoritePending=null;h.status(favoriteForm,favoritePending?'Confirmação indisponível. Use Salvar favorito para repetir o mesmo pedido, sem duplicar.':'Não foi possível salvar. Confira os campos, a conexão e o limite de 100 favoritos.');}
      finally{busy=false;controls();}if(saved){await loadFavorites();document.querySelector(`[data-favorite-id="${favoriteId}"]`)?.focus();}})();
  });
  $('favorite-cancel').addEventListener('click',()=>favoriteGuard.request(()=>{favoriteForm.hidden=true;favoriteForm.reset();favoriteGuard.clean();}));
  $('favorites-reload').addEventListener('click',()=>void loadFavorites());$('favorite-remove-cancel').addEventListener('click',()=>{$('favorite-remove-confirm').hidden=true;});
  try {
    const context=await h.request(()=>Health365Auth.requireProfile());if(!context)return;owner=context.user.id;profile=context.profile;
    repo=createMealRepository({client:supabaseClient,owner,currentUser:()=>Health365Auth.currentUser(),request:fn=>h.request(fn),today});
    account=createAccountServices({client:supabaseClient,owner,currentUser:()=>Health365Auth.currentUser(),request:fn=>h.request(fn)});
    const date=today();let stored;try{stored=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
    const selected=stored?.owner===owner && /^\d{4}-\d{2}-\d{2}$/.test(stored.date??'') && stored.date<=date ? stored.date : date;
    $('meal-selected-date').value=selected;$('meal-selected-date').max=date;$('meal-date').max=date;loadedDate=selected;reset(false);await load();await loadFavorites();
    const url=new URL(window.location.href),token=url.searchParams.get('rascunho');
    let recovery;try{recovery=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
    // Não abandonar uma confirmação incerta para importar outra refeição.
    if(token && ready && !pending && recovery?.owner!==owner) {
      const draft=readNutritionDraft(sessionStorage,owner,token);
      if(draft) {
        reset();$('meal-kcal').value=draft.totals.kcal;origin='catalogo_usda_v1';
        $('meal-origin').textContent='Estimativa da Prisma. Confira data e calorias antes de confirmar. Nada foi salvo.';
        openEditor();say('Rascunho recebido da Prisma. Revise e confirme para registrar.');
      } else say('O rascunho expirou ou não pertence a esta conta. Volte à Prisma para preparar outro; nada foi salvo.');
      url.searchParams.delete('rascunho');try{history.replaceState(null,'',url);}catch{}
    } else if(token) say('Confira a conexão e a confirmação anterior antes de importar. Seu rascunho da Prisma ainda não foi consumido.');
  } catch {say('Não foi possível abrir sua conta. Recarregue a página para tentar novamente.');}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
