import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read,harness} from './harness.mjs';
import {createAccountServices,validFavorite,releaseInfo} from '../assets/js/features/account-services.js';
import {createSessionServices,describeDevice,devicePresentation} from '../assets/js/features/account-sessions.js';
import {compareWeeks,shiftDate} from '../assets/js/features/weekly-comparison.js';
import {createAssistant} from '../server/assistant.mjs';
const id='00000000-0000-4000-8000-000000000001';
const flush=async()=>{for(let i=0;i<30;i++)await new Promise(resolve=>setImmediate(resolve));};
async function setup(scenario='account'){
  const dom=new JSDOM(read('pages/conta.html'),{url:`http://127.0.0.1:4173/pages/conta.html?scenario=${scenario}`,runScripts:'outside-only'}),w=dom.window,d=w.document;
  w.Response=Response;w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;this.querySelector('[autofocus]')?.focus();};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  for(const file of ['tests/ui-fixture.js','assets/js/core/config.js','assets/js/core/supabase-client.js','assets/js/core/auth-fields.js'])w.eval(read(file));
  w.Health365Prisma={request:async()=>({accountControlsVersion:scenario==='account-old-backend'?0:1})};
  Object.assign(w,{createAccountServices,createSessionServices,describeDevice,devicePresentation,releaseInfo:()=>releaseInfo(w.fetch)});w.eval(read('assets/js/pages/conta.js').replace(/^import[^\n]+\n/gm,''));await flush();
  return {w,d,close:()=>w.close(),click:async name=>{d.getElementById(name).click();await flush();},submit:async name=>{d.getElementById(name).dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush();}};
}
test('e-mail fica somente na conta verificada, nunca na etapa de MFA',async()=>{
  const ok=await setup();try{assert.equal(ok.d.getElementById('account-email').textContent,'teste@example.invalid');assert.equal(ok.d.getElementById('account-content').hidden,false);}finally{ok.close();}
  const challenge=await setup('account-challenge');try{assert.equal(challenge.d.getElementById('account-content').hidden,true);assert.equal(challenge.d.getElementById('account-email').textContent,'');}finally{challenge.close();}
});
test('conta organiza tarefas sem ocultar ações, avisos ou metadados do envio',async()=>{
  const h=await setup();try{
    assert.equal(h.d.querySelector('h1').textContent,'Sua conta');
    assert.equal(h.d.querySelector('.settings-heading .settings-intro'),null);
    assert.equal(h.d.getElementById('account-status').textContent,'');
    assert.equal(h.d.getElementById('account-status').hidden,true);
    const links=[...h.d.querySelectorAll('.account-sections a')];
    assert.deepEqual(links.map(node=>node.getAttribute('href')),['#seguranca','#dispositivos','#privacidade','#feedback']);
    for(const node of links)assert.ok(h.d.querySelector(node.getAttribute('href')));
    assert.equal(h.d.querySelectorAll('#account-content > section').length,5);
    assert.equal(h.d.getElementById('mfa-state').closest('details'),null);
    assert.equal(h.d.getElementById('deletion-state').closest('details'),null);
    assert.equal(h.d.getElementById('release-info').closest('details'),null);
    assert.equal(h.d.getElementById('feedback-message').getAttribute('aria-describedby'),'feedback-help');
    assert.match(h.d.getElementById('feedback-help').textContent,/associado à sua conta/);
    assert.equal(h.d.getElementById('account-confirm').getAttribute('aria-describedby'),'account-confirm-text');
    assert.ok(h.d.getElementById('account-reload').classList.contains('account-secondary'));
    assert.ok(h.d.getElementById('delete-open').classList.contains('settings-danger'));
    assert.equal(h.d.querySelector('.account-prisma-link').getAttribute('href'),'configuracoes-prisma.html#prisma-privacy');
  }finally{h.close();}
});

test('cinco tipos têm ícones distintos e correção de notebook persiste após atualizar',async()=>{
  const h=await setup('account-device-types');try{
    assert.deepEqual([...h.d.querySelectorAll('.account-device-icon svg')].map(e=>e.dataset.deviceKind),['computer','laptop','tablet','watch','phone']);
    h.d.querySelector('.account-device-row').click();await flush();const select=h.d.getElementById('session-kind');
    select.value='laptop';select.dispatchEvent(new h.w.Event('change'));assert.equal(h.d.getElementById('session-kind-save').disabled,false);
    await h.click('session-kind-save');assert.match(h.d.getElementById('session-kind-status').textContent,/salvo/);
    assert.equal(h.d.querySelector('.account-device-icon svg').dataset.deviceKind,'laptop');
    const dialog=h.d.getElementById('session-details');dialog.returnValue='cancel';dialog.close();await flush();await h.click('sessions-reload');
    assert.equal(h.d.querySelector('.account-device-icon svg').dataset.deviceKind,'laptop');
    h.d.querySelector('.account-device-row').click();await flush();assert.equal(select.value,'laptop');
    select.value='auto';select.dispatchEvent(new h.w.Event('change'));await h.click('session-kind-save');
    assert.equal(h.d.querySelector('.account-device-icon svg').dataset.deviceKind,'computer');
  }finally{h.close();}
});
test('falha ao salvar tipo não muda ícone nem finge confirmação',async()=>{
  const h=await setup('account-kind-failure');try{
    h.d.querySelector('.account-device-row').click();await flush();const select=h.d.getElementById('session-kind');
    select.value='watch';select.dispatchEvent(new h.w.Event('change'));await h.click('session-kind-save');
    assert.match(h.d.getElementById('session-kind-status').textContent,/Não foi possível confirmar/);
    assert.equal(h.d.querySelector('.account-device-icon svg').dataset.deviceKind,'computer');
  }finally{h.close();}
});
test('salvamento duplicado é bloqueado e resposta após fechar não altera outro dialog',async()=>{
  const h=await setup();try{
    const original=h.w.supabaseClient.rpc;let release,writes=0;
    h.w.supabaseClient.rpc=async(name,args)=>{if(name==='set_my_session_kind'){writes++;await new Promise(resolve=>{release=resolve;});}return original(name,args);};
    h.d.querySelector('.account-device-row').click();await flush();const select=h.d.getElementById('session-kind');
    select.value='laptop';select.dispatchEvent(new h.w.Event('change'));await h.click('session-kind-save');await h.click('session-kind-save');assert.equal(writes,1);
    const dialog=h.d.getElementById('session-details');dialog.returnValue='cancel';dialog.close();await flush();
    h.d.querySelectorAll('.account-device-row')[1].click();await flush();assert.match(h.d.getElementById('session-device-name').textContent,/Android/);
    release();await flush();assert.equal(h.d.getElementById('session-kind-status').textContent,'');assert.equal(select.value,'auto');
  }finally{h.close();}
});

test('MFA sem fator, pendente e confirmado: segredo só em RAM, validação e confirmação explícitas',async()=>{
  const h=await setup();try{
    assert.equal(h.d.getElementById('account-content').hidden,false);assert.match(h.d.getElementById('release-info').textContent,/1\.11/);
    await h.click('mfa-start');assert.equal(h.d.getElementById('mfa-enrollment').hidden,false);assert.equal(h.d.getElementById('mfa-secret').type,'password');assert.equal((await h.w.supabaseClient.auth.mfa.listFactors()).data.all[0].status,'unverified');assert.equal(h.d.activeElement.id,'enroll-code');
    h.d.getElementById('enroll-code').value='123';await h.submit('enroll-form');assert.equal(h.d.activeElement.id,'enroll-code');assert.match(h.d.getElementById('enroll-code-error').textContent,/6 dígitos/);
    h.d.getElementById('enroll-code').value='000000';await h.submit('enroll-form');assert.match(h.d.querySelector('#enroll-form [data-form-status]').textContent,/Não foi possível confirmar/);assert.equal(h.d.querySelector('#enroll-form button[type=submit]').disabled,false);assert.equal(h.d.activeElement.id,'enroll-code');
    h.d.getElementById('enroll-code').value='123456';await h.submit('enroll-form');assert.match(h.d.getElementById('mfa-state').textContent,/Proteção ativada/);assert.equal(h.d.getElementById('mfa-secret').value,'');assert.equal(h.d.getElementById('mfa-qr').hasAttribute('src'),false);assert.equal(h.w.localStorage.length,0);assert.equal(h.w.sessionStorage.length,0);
  }finally{h.close();}
});

test('cartão lista dispositivos, confirma encerramento remoto e mantém a sessão atual',async()=>{
  const h=await setup();try{
    assert.equal(h.d.querySelectorAll('#sessions-list li').length,3);assert.equal(h.d.querySelectorAll('.account-device-current').length,1);
    let localLogouts=0,othersLogouts=0;h.w.supabaseClient.auth.signOut=async()=>{localLogouts++;return {error:null};};
    const original=h.w.supabaseClient.auth.admin.signOut;h.w.supabaseClient.auth.admin.signOut=async(...args)=>{othersLogouts++;return original(...args);};
    await h.click('sessions-end-others');const dialog=h.d.getElementById('account-confirm');assert.equal(dialog.open,true);assert.equal(h.d.activeElement.value,'cancel');assert.equal(othersLogouts,0);
    dialog.returnValue='cancel';dialog.close();await flush();assert.equal(othersLogouts,0);
    await h.click('sessions-end-others');dialog.returnValue='confirm';dialog.close();await flush();
    assert.equal(othersLogouts,1);assert.equal(localLogouts,0);assert.equal(h.d.querySelectorAll('#sessions-list li').length,1);
    assert.equal(h.d.getElementById('sessions-end-others').disabled,true);assert.match(h.d.getElementById('sessions-status').textContent,/outras sessões foram encerradas/);assert.equal(h.d.activeElement.id,'sessions-reload');
  }finally{h.close();}
});
test('sessões têm paginação e falha isolada não esconde os outros controles da conta',async()=>{
  const h=await setup('account-sessions-many');try{
    assert.equal(h.d.querySelectorAll('#sessions-list li').length,10);await h.click('sessions-next');assert.match(h.d.getElementById('sessions-status').textContent,/11–20 de 23/);
    await h.click('sessions-next');assert.equal(h.d.querySelectorAll('#sessions-list li').length,3);assert.equal(h.d.getElementById('sessions-next').hidden,true);
    await h.click('sessions-previous');assert.match(h.d.getElementById('sessions-status').textContent,/11–20/);await h.click('sessions-reload');assert.match(h.d.getElementById('sessions-status').textContent,/1–10/);
  }finally{h.close();}
  const unavailable=await setup('account-sessions-unavailable');try{assert.equal(unavailable.d.getElementById('account-content').hidden,false);assert.equal(unavailable.d.getElementById('sessions-end-others').disabled,true);assert.match(unavailable.d.getElementById('sessions-status').textContent,/atualização de sessões/);}finally{unavailable.close();}
});
test('tocar em um aparelho abre detalhes e só encerra a sessão escolhida após confirmar',async()=>{
  const h=await setup();try{
    h.d.querySelectorAll('.account-device-row')[0].click();await flush();const dialog=h.d.getElementById('session-details');
    assert.equal(dialog.open,true);assert.equal(h.d.getElementById('session-end-one').hidden,true);assert.equal(h.d.activeElement.value,'cancel');dialog.returnValue='cancel';dialog.close();await flush();
    h.d.querySelectorAll('.account-device-row')[1].click();await flush();assert.equal(h.d.getElementById('session-end-one').hidden,false);assert.match(h.d.getElementById('session-device-name').textContent,/Android/);
    dialog.returnValue='cancel';dialog.close();await flush();assert.equal(h.d.querySelectorAll('#sessions-list li').length,3);
    h.d.querySelectorAll('.account-device-row')[1].click();await flush();dialog.returnValue='end';dialog.close();await flush();
    assert.equal(h.d.querySelectorAll('#sessions-list li').length,2);assert.equal(h.d.querySelectorAll('.account-device-current').length,1);assert.match(h.d.getElementById('sessions-status').textContent,/sessão escolhida foi encerrada/);
  }finally{h.close();}
});
test('encerramento sem confirmação mantém aviso e exige nova consulta antes de repetir',async()=>{
  const h=await setup('account-sessions-failure');try{await h.click('sessions-end-others');const dialog=h.d.getElementById('account-confirm');dialog.returnValue='confirm';dialog.close();await flush();
    assert.equal(h.d.getElementById('sessions-end-others').disabled,true);assert.match(h.d.getElementById('sessions-status').textContent,/pode ter ocorrido/);assert.equal(h.d.querySelectorAll('#sessions-list li').length,3);
    assert.ok([...h.d.querySelectorAll('.account-device-row')].every(node=>node.disabled));
    await h.click('sessions-reload');assert.equal(h.d.getElementById('sessions-end-others').disabled,false);
  }finally{h.close();}
});
test('fator não confirmado reaparece após reabrir e pode ser removido sem ativar MFA',async()=>{
  const h=await setup('account-pending');try{assert.match(h.d.getElementById('mfa-factors').textContent,/configuração não concluída/);assert.equal((await h.w.supabaseClient.auth.mfa.listFactors()).data.totp.length,0);h.d.querySelector('#mfa-factors button').click();await flush();const dialog=h.d.getElementById('account-confirm');dialog.returnValue='confirm';dialog.close();await flush();assert.equal((await h.w.supabaseClient.auth.mfa.listFactors()).data.all.length,0);}finally{h.close();}
});
test('MFA AAL1 mostra apenas confirmação, sem exportação ou dados pessoais; servidor ausente falha fechado',async()=>{
  const h=await setup('account-challenge');try{assert.equal(h.d.getElementById('verificar').hidden,false);assert.equal(h.d.getElementById('account-content').hidden,true);assert.equal(h.d.getElementById('challenge-factor').options.length,1);}finally{h.close();}
  const down=await setup('account-unavailable');try{assert.equal(down.d.getElementById('account-content').hidden,true);assert.match(down.d.getElementById('account-status').textContent,/atualização do servidor/);assert.equal(down.d.getElementById('account-status').hidden,false);}finally{down.close();}
  const old=await setup('account-old-backend');try{assert.equal(old.d.getElementById('mfa-start').disabled,true);assert.match(old.d.getElementById('mfa-state').textContent,/publicação compatível/);}finally{old.close();}
});
test('feedback perde resposta: congela payload, retry usa ID/conteúdo originais e não anexa histórico',async()=>{
  const h=await setup();try{
    const original=h.w.supabaseClient.rpc,calls=[];let fail=true;
    h.w.supabaseClient.rpc=async(name,args)=>{if(name==='send_app_feedback'){calls.push(args);if(fail)return {data:null,error:new Error('offline')};}return original(name,args);};
    h.d.getElementById('feedback-message').value='Um problema fictício na interface.';await h.submit('feedback-form');assert.equal(h.d.getElementById('feedback-message').disabled,true);assert.match(h.d.querySelector('#feedback-form [data-form-status]').textContent,/mesmo pedido/);
    h.d.getElementById('feedback-message').value='Alteração programática não deve mudar o retry';fail=false;await h.submit('feedback-form');assert.deepEqual(calls[1],calls[0]);assert.deepEqual(Object.keys(calls[0]).sort(),['p_categoria','p_id','p_mensagem','p_plataforma','p_versao']);assert.match(h.d.querySelector('#feedback-form [data-form-status]').textContent,/Feedback recebido/);assert.equal(h.d.getElementById('feedback-message').value,'');
  }finally{h.close();}
});
test('solicitação de exclusão pede confirmação e cancelamento preserva a conta',async()=>{
  const h=await setup();try{await h.click('delete-open');assert.equal(h.d.getElementById('account-confirm').open,true);assert.match(h.d.getElementById('account-confirm-text').textContent,/não apaga os dados agora/);assert.equal((await h.w.supabaseClient.from('solicitacoes_exclusao').select()).data.length,0);
    const dialog=h.d.getElementById('account-confirm');dialog.returnValue='confirm';dialog.close();await flush();assert.match(h.d.getElementById('deletion-state').textContent,/aguardando processamento/);await h.click('delete-cancel');assert.match(h.d.getElementById('deletion-state').textContent,/Nenhuma solicitação/);assert.equal((await h.w.supabaseClient.auth.getUser()).data.user.id,id);
  }finally{h.close();}
});
test('adaptador descarta respostas tardias de outra conta e rejeita favoritos inválidos',async()=>{
  let owner=id,calls=0;const service=createAccountServices({owner:id,currentUser:async()=>({id:owner}),client:{rpc:async()=>{calls++;owner='outra';return {data:{owner:id,format:'health365-personal-data-v1',data:{}}};}}});
  await assert.rejects(()=>service.exportData(),error=>error.code==='SESSION');assert.equal(calls,1);
  for(const value of [null,{id,nome:'x',porcao:'',calorias:1},{id,nome:'x',porcao:'200 g',calorias:1.01},{id,nome:'x',porcao:'200 g',calorias:'NaN'}])assert.equal(validFavorite(value),false);
});
test('Prisma verifica MFA mesmo sem memória: código do token vai à RPC e nenhuma IA é chamada se negada',async()=>{
  for(const capability of [{version:1,mfaAllowed:false},null,{version:99,mfaAllowed:true}]){
    const calls=[];const api=createAssistant({apiKey:'fixture',freeTierConfirmed:true},{fetch:async(url,options)=>{calls.push({url,options});if(url.endsWith('/auth/v1/user'))return Response.json({id});if(url.endsWith('/rpc/account_capabilities'))return capability?Response.json(capability):Response.json({},{status:404});assert.fail('Não pode chamar a IA');}});
    const reply=await api.ask({question:'Vamos conversar sobre filmes?',consent:true},'test-jwt');assert.equal(reply.status,capability?.version===1?403:503);assert.equal(calls.length,2);assert.equal(calls[1].options.headers.Authorization,'Bearer test-jwt');assert.equal(JSON.stringify(calls[1].options.body),'"{}"');
  }
});
test('Prisma com MFA aprovado preserva conversa legítima sem memória nem personalização',async()=>{
  const calls=[];const api=createAssistant({apiKey:'fixture',freeTierConfirmed:true},{fetch:async(url,options)=>{calls.push({url,options});return Response.json(url.endsWith('/auth/v1/user')?{id}:url.endsWith('/rpc/account_capabilities')?{version:1,mfaAllowed:true}:{choices:[{message:{content:JSON.stringify({answer:'Podemos conversar sobre filmes!',sourceIds:[]})}}]});}});
  assert.equal((await api.ask({question:'Vamos conversar sobre filmes?',consent:true},'test-jwt')).status,200);assert.equal(calls.length,3);assert.ok(!calls[2].options.body.includes('test-jwt'));
});
test('Prisma distingue sessão revogada de desafio MFA e não chama a IA',async()=>{
  const calls=[],api=createAssistant({apiKey:'fixture',freeTierConfirmed:true},{fetch:async(url)=>{calls.push(url);if(url.endsWith('/auth/v1/user'))return Response.json({id});if(url.endsWith('/rpc/account_capabilities'))return Response.json({version:1,mfaAllowed:false,sessionActive:false});assert.fail('Não pode chamar a IA');}});
  const result=await api.ask({question:'Vamos conversar sobre filmes?',consent:true},'test-jwt');assert.equal(result.status,401);assert.equal(calls.length,2);
});
test('avatar valida projeto/dono/representação, assina e não revela resposta após troca de conta',async()=>{
  const h=harness(),data=h.context.Health365Data,project=h.context.HEALTH365_CONFIG.supabaseUrl,path=`${id}/10000000-0000-4000-8000-000000000001.jpg`,reference=`${project}/storage/v1/object/public/avatars/${path}`;
  assert.equal(data.avatarPath(reference,id),path);
  for(const ref of [reference.replace(project,'https://evil.invalid'),reference.replace(id,'20000000-0000-4000-8000-000000000001'),reference+'?token=x',reference.replace('.jpg','%2ejpg'),reference.replace('/public/','/sign/'),'javascript:alert(1)'])assert.equal(data.avatarPath(ref,id),null);
  let current=id;h.client.auth.getUser=async()=>({data:{user:{id:current}}});const image={src:'',onerror:null};let release;
  h.client.storage.from=()=>({createSignedUrl:async()=>new Promise(resolve=>{release=resolve;})});const pending=data.showAvatar(image,reference,id);await flush();current='other';release({data:{signedUrl:`${project}/storage/v1/object/sign/avatars/${path}?token=fake`}});assert.equal(await pending,false);assert.equal(image.src,'../assets/icons/avatar.svg');
  current=id;const preview=data.showAvatar(image,reference,id);await flush();image.src='blob:new-selected-file';release({data:{signedUrl:`${project}/storage/v1/object/sign/avatars/${path}?token=fake`}});assert.equal(await preview,false);assert.equal(image.src,'blob:new-selected-file');
  const legitimate=data.showAvatar(image,reference,id);await flush();const signed=`${project}/storage/v1/object/sign/avatars/${path}?token=fake`;release({data:{signedUrl:signed}});assert.equal(await legitimate,true);assert.equal(image.src,signed);
});
test('comparação usa dois períodos civis de sete dias, somente dias com registro, sem inventar zero',()=>{
  const h=harness(),rows=[{data:'2026-10-07',horas_sono:8},{data:'2026-10-14',horas_sono:0},{data:'2026-10-20',horas_sono:8}],food=[{data:'2026-10-14',calorias:0}];
  const result=compareWeeks(rows,food,'2026-10-14','2026-10-20',h.context.Health365Data.summary);assert.equal(result.current.days,2);assert.equal(result.previous.days,1);assert.equal(result.current.values.sleep,4);assert.equal(result.changes.sleep,-4);assert.equal(result.changes.food,null);assert.equal(result.current.foodDays,1);assert.equal(result.current.values.food,0);assert.equal(shiftDate('2026-03-01',-1),'2026-02-28');
});
