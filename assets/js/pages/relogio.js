(async function(){
  'use strict';
  const $=id=>document.getElementById(id),fields=window.Health365FormFields,bridge=window.Health365Watch,form=$('watch-form');
  let user,busy=false,revision=0,page=Math.max(1,Math.min(10000,Math.floor(Number(new URLSearchParams(location.search).get('pagina'))||1))),total=0,binding={},zone,editing=false,devicesReady=false;
  const status=text=>{$('watch-status').textContent=text;};
  const supported=!!bridge?.supported;
  const states={simulation:'Simulação · fora das metas reais',review:'Precisa de conferência',credited:'Incluído na métrica de exercício',included:'Já incluído · nenhum minuto somado'};
  const number=(v,unit)=>v===null||v===undefined?'Indisponível':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+unit;
  function controls(){
    const linked=!!(supported&&user&&binding.channel),pending=linked&&!binding.accepted;
    $('watch-setup').hidden=!supported||!user||(linked&&!editing);
    form.hidden=$('watch-setup').hidden||!devicesReady;
    $('watch-discover').hidden=devicesReady&&!form.hidden;
    $('watch-cancel-setup').hidden=!linked;
    $('watch-sync').hidden=!linked;$('watch-manage').hidden=!linked;$('watch-next-step').hidden=!pending;
    $('watch-platform').hidden=linked;$('watch-pages').hidden=total<=20;
    for(const id of ['watch-discover','watch-sync','watch-change','watch-cancel-setup'])$(id).disabled=busy||!user||!supported;
    $('watch-fields').disabled=busy||!user||!supported;$('watch-disconnect').disabled=busy||!user||!supported||!binding.accepted;
    $('watch-reload').disabled=busy||!user;$('watch-prev').disabled=busy||page<=1;$('watch-next').disabled=busy||page*20>=total;
    for(const button of document.querySelectorAll('#watch-records button,#watch-disconnect-dialog button'))button.disabled=busy||!user;
    $('watch-disconnect-dialog').setAttribute('aria-busy',String(busy));
  }
  async function owner(signal){if(signal?.aborted||!user||(await Health365Auth.currentUser())?.id!==user.id)throw new Error('A conta mudou. Nenhum resultado foi aplicado à tela.');}
  async function action(work){if(busy||!user)return;busy=true;controls();form.setAttribute('aria-busy','true');try{await work();}catch(e){status(e.message);if($('watch-disconnect-dialog').open)$('watch-disconnect-status').textContent=e.message;}finally{busy=false;form.setAttribute('aria-busy','false');controls();}}
  function presentBinding(){
    $('watch-connect-title').textContent=!supported?'Histórico do relógio':binding.channel?binding.name||'Seu relógio':'Conecte seu relógio';
    $('watch-connection-state').textContent=!supported?'Consulta pelo site':binding.accepted?(binding.simulated?'Simulação autorizada':'Recepção autorizada'):binding.channel?'Aguardando autorização':'Primeira conexão';
    $('watch-binding').textContent=!supported?'Consulte as atividades que você recebeu no Health365.':binding.accepted?(binding.simulated?'Sessões de teste não contam nas metas reais.':'Este aparelho está autorizado a receber suas sessões.'):binding.channel?'Solicitação enviada. Falta confirmar no relógio.':'Faça o pareamento pelo Android e encontre o relógio aqui.';
    controls();
  }
  async function readBinding(){binding=supported?await bridge.native.status({owner:user.id}):{};presentBinding();}
  function node(tag,text,parent){const e=document.createElement(tag);e.textContent=text;if(parent)parent.appendChild(e);return e;}
  async function records(){const version=++revision;$('watch-history-status').textContent='Consultando sessões confirmadas…';$('watch-records').setAttribute('aria-busy','true');try{await fields.request(async signal=>{
    await owner(signal);let query=supabaseClient.from('relogios_sessoes').select('id,dispositivo_id,user_id,data,estado,payload,criado_em',{count:'exact'}).eq('user_id',user.id).order('criado_em',{ascending:false}).order('id',{ascending:false}).range((page-1)*20,page*20-1);const result=await query.abortSignal(signal);await owner(signal);if(version!==revision)return;
    if(result.error)throw new Error(['42P01','PGRST205'].includes(result.error.code)?'A integração do relógio ainda precisa ser instalada no servidor. Seus outros registros permanecem disponíveis.':'Não foi possível consultar as sessões. Use Atualizar registros.');
    if(!Array.isArray(result.data)||result.data.some(r=>r.user_id!==user.id||!Object.hasOwn(states,r.estado)||!r.payload||r.payload.owner!==user.id||r.payload.sessionId!==r.id||r.payload.channel!==r.dispositivo_id||!Number.isFinite(r.payload.startedAt)||!Number.isFinite(r.payload.activeSeconds)||!['corrida','caminhada'].includes(r.payload.type)||typeof r.payload.simulated!=='boolean'||(r.payload.simulated!==(r.estado==='simulation'))))throw new Error('Consulta não confirmada.');total=result.count??result.data.length;
    if(result.data.some(row=>row.payload.heartRate!=null&&!bridge.formatHeartRate(row.payload.heartRate).available))throw new Error('Não foi possível validar as leituras de BPM. Use Atualizar registros.');
    if(!Number.isInteger(total)||total<0)throw new Error('Contagem não confirmada.');
    if(page>1&&result.data.length===0&&total>0){page=Math.max(1,Math.ceil(total/20));return records();}
    $('watch-records').replaceChildren();for(const row of result.data){const p=row.payload,card=document.createElement('article');card.className='watch-record';node('h3',p.type==='corrida'?'Corrida':'Caminhada',card);node('p',new Date(p.startedAt).toLocaleString('pt-BR',{timeZone:zone,day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),card).className='watch-date';node('p',states[row.estado],card).className='watch-origin';const dl=document.createElement('dl');dl.className='watch-key-metrics';card.appendChild(dl);
      const formatted=bridge.formatSession(p);
      function metric(parent,label,value){const cell=document.createElement('div');node('dt',label,cell);node('dd',value,cell);parent.appendChild(cell);}
      for(const [label,value]of [['Tempo ativo (h:min:s)',formatted.duration],['Distância estimada',number(p.distanceMeters,'m')],['Pace médio estimado',formatted.pace]])metric(dl,label,value);
      const heart=bridge.formatHeartRate(p.heartRate),heartPanel=document.createElement('section');heartPanel.className='watch-heart';heartPanel.setAttribute('aria-label','Frequência cardíaca da sessão');
      const heartHeading=node('h4','Frequência cardíaca',heartPanel);
      node('span',p.simulated?'Dados de simulação':'Amostras do relógio',heartHeading).className='watch-heart-source';
      const heartMetrics=node('dl','',heartPanel);heartMetrics.className='watch-heart-metrics';
      metric(heartMetrics,'Média das amostras',heart.mean);
      if(heart.available){metric(heartMetrics,'Mínimo',heart.min);metric(heartMetrics,'Máximo',heart.max);}
      node('p',heart.available?heart.count+' aceitas · média aritmética, sem avaliação clínica.':'O relógio não forneceu amostras válidas nesta sessão. Não significa zero de batimentos.',heartPanel).className='watch-caption';
      card.appendChild(heartPanel);
      const readings=document.createElement('details');readings.className='watch-extra-metrics';node('summary','Passos e calorias',readings);const extra=document.createElement('dl');readings.appendChild(extra);
      for(const [label,value]of [['Passos',number(p.steps,'passos')],['Gasto estimado ('+(p.energyKind==='active'?'ativo':'total')+')',number(p.energyKcal,'kcal')]])metric(extra,label,value);
      node('p','Leituras indisponíveis não são zero.',readings).className='watch-caption';card.appendChild(readings);
      if(p.interrupted)node('p','Sessão interrompida; confira o tempo antes de decidir.',card);
      if(row.estado==='review'){const details=document.createElement('details');details.className='watch-review';node('summary','Conferir possível repetição',details);node('p','Se este exercício já está no total diário, não some novamente. Só adicione se for outra atividade. Períodos sobrepostos serão recusados.',details);const preview=node('p','',details);const included=node('button','Já está incluído — não somar',details),add=node('button','É outra atividade — conferir soma',details);included.type=add.type='button';
        const resolve=mode=>action(async()=>{await owner();const daily=await fields.request(async s=>{await owner(s);const q=await supabaseClient.from('metricas_diarias').select('atividade_fisica_minutos').eq('user_id',user.id).eq('data',row.data).maybeSingle().abortSignal(s);await owner(s);if(q.error)throw new Error('Atualize o total antes de conferir.');return q.data?.atividade_fisica_minutos??0;});
          if(mode==='add'&&add.dataset.expected!==String(daily)){add.dataset.expected=String(daily);preview.textContent='Total atual: '+daily+' min. Adicionar esta sessão resultará em '+(daily+Math.floor(p.activeSeconds/60))+' min. Confirme novamente somente se não estiver incluída.';add.textContent='Confirmar soma de '+Math.floor(p.activeSeconds/60)+' min';add.focus();return;}
          const receipt=await bridge.rpc('resolve_watch_session',{p_device:row.dispositivo_id,p_session:row.id,p_action:mode,p_expected_total:daily});await owner();if(!bridge.validReceipt(receipt,row.id)||!['credited','included'].includes(receipt.state))throw new Error('Decisão não confirmada.');if(receipt.state==='credited')window.Health365ExerciseSync.announceExerciseConfirmed(user.id,receipt.creditedDate);status('Conferência confirmada.');await records();});
        included.addEventListener('click',()=>resolve('included'));add.addEventListener('click',()=>resolve('add'));card.appendChild(details);
      }
      $('watch-records').appendChild(card);
    }
    $('watch-history-status').textContent=total?'Página '+page+' · '+total+' sessão(ões) recebida(s).':'Nenhuma sessão recebida. Sem registro não significa zero de atividade.';$('watch-page-number').textContent='Página '+page;controls();
  });}catch(error){if(version===revision)$('watch-history-status').textContent=error.message+' A lista anterior pode estar desatualizada.';throw error;}finally{if(version===revision)$('watch-records').setAttribute('aria-busy','false');}}
  async function discover(){editing=true;controls();status('Procurando relógios com o Health365 instalado…');await owner();const result=await bridge.native.devices();await owner();if(!Array.isArray(result.nodes)||result.nodes.length>20)throw new Error('Lista de dispositivos não confirmada.');$('watch-device').replaceChildren(new Option('Escolha o seu relógio',''));for(const device of result.nodes)$('watch-device').appendChild(new Option(device.name,device.id));devicesReady=result.nodes.length>0;controls();status(devicesReady?'Escolha o relógio e confira a autorização.':'Nenhum relógio compatível encontrado. Instale o aplicativo Wear OS do Health365 e faça o pareamento pelo Android.');if(devicesReady)$('watch-device').focus();}
  $('watch-discover').addEventListener('click',()=>action(discover));
  $('watch-change').addEventListener('click',()=>action(discover));
  $('watch-cancel-setup').addEventListener('click',()=>{if(busy)return;editing=false;devicesReady=false;$('watch-consent').checked=false;controls();status('Troca cancelada.');$('watch-sync').focus();});
  form.addEventListener('submit',event=>{event.preventDefault();if(!fields.validate(form)){return;}action(async()=>{await owner();await bridge.native.connect({owner:user.id,nodeId:$('watch-device').value,consent:$('watch-consent').checked});await owner();$('watch-consent').checked=false;editing=false;await readBinding();status('Solicitação enviada. Autorize no relógio e depois sincronize.');$('watch-next-step').focus();});});
  $('watch-sync').addEventListener('click',()=>action(async()=>{status('Sincronizando…');await bridge.sync();await owner();await readBinding();await records();}));
  $('watch-reload').addEventListener('click',()=>action(records));
  for(const [id,delta]of [['watch-prev',-1],['watch-next',1]])$(id).addEventListener('click',()=>action(async()=>{page+=delta;const url=new URL(location.href);url.searchParams.set('pagina',page);history.replaceState(null,'',url);await records();}));
  const dialog=$('watch-disconnect-dialog');$('watch-disconnect').addEventListener('click',()=>{$('watch-disconnect-status').textContent='';dialog.showModal();});dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.querySelector('form').addEventListener('submit',event=>{if(event.submitter?.value!=='disconnect')return;event.preventDefault();action(async()=>{await owner();await bridge.native.disconnect({owner:user.id});await owner();editing=false;devicesReady=false;await readBinding();dialog.close();status('Recepção interrompida. Registros existentes foram preservados.');});});dialog.addEventListener('close',()=>{($('watch-sync').hidden?$('watch-discover'):$('watch-sync')).focus();});
  window.addEventListener('health365:watch-status',event=>status(event.detail.text));
  supabaseClient.auth.onAuthStateChange((event,session)=>{if(user&&(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==user.id)){revision++;user=null;binding={};editing=false;devicesReady=false;total=0;$('watch-records').replaceChildren();$('watch-device').replaceChildren(new Option('Procure um relógio primeiro',''));$('watch-consent').checked=false;$('watch-history-status').textContent='Consulta interrompida pela troca de conta.';dialog.close();presentBinding();status('Entre novamente na sua conta.');controls();}});
  $('watch-platform').textContent=supported?'Use o Health365 no celular e no relógio para receber suas atividades.':'A conexão com o relógio exige o APK Android atualizado. Aqui, você consulta as sessões já recebidas.';
  try{await fields.request(async signal=>{const context=await Health365Auth.requireProfile();if(signal.aborted||!context)return;user=context.user;zone=context.profile.timezone;});if(!user)return;await readBinding();await action(records);}catch(e){status(e.message);$('watch-history-status').textContent='Consulta indisponível; nenhum vazio foi confirmado.';controls();}
})();
