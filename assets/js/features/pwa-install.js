(function setupPwaInstall(){
  const button=document.getElementById('pwa-install-button'),status=document.getElementById('pwa-install-status'),dialog=document.getElementById('pwa-install-dialog'),now=document.getElementById('pwa-install-now');
  if(!button||!status||!dialog||!now)return;
  const guides={
    windows:{name:'Windows',description:'Instale a versão web pelo Chrome ou Microsoft Edge.',steps:['Abra o Health365 no Chrome ou no Edge.','No menu do navegador, procure Instalar app ou Aplicativos → Instalar este site como aplicativo.','Confirme no navegador. O Health ficará disponível entre seus aplicativos.'],source:'https://support.microsoft.com/en-us/edge/install-manage-or-uninstall-apps-in-microsoft-edge'},
    mac:{name:'Mac',description:'Use Adicionar ao Dock no Safari do macOS Sonoma ou posterior, ou a instalação do Chrome.',steps:['Abra o Health365 no Safari.','No menu Arquivo ou em Compartilhar, escolha Adicionar ao Dock.','Confirme o nome e clique em Adicionar. No Chrome, procure Instalar no menu do navegador.'],source:'https://support.apple.com/104996'},
    ios:{name:'iPhone ou iPad',description:'A instalação é feita pelo Safari; não há instalador da App Store nesta versão.',steps:['Abra o Health365 no Safari.','Toque em Compartilhar e escolha Adicionar à Tela de Início.','Se aparecer, ative Abrir como App da Web. Toque em Adicionar.'],source:'https://support.apple.com/guide/iphone/iphea86e5236/ios'},
    android:{name:'Android',description:'Instale a versão web pelo Chrome. Este botão não baixa o APK de teste.',steps:['Abra o Health365 no Chrome.','No menu ⋮, escolha Adicionar à tela inicial ou Instalar app.','Confirme a instalação. Se o navegador oferecer apenas um atalho, ele abrirá o site.'],source:'https://support.google.com/chrome/answer/9658361?hl=pt-BR'}
  };
  const platform=()=>{const ua=navigator.userAgent||'';return /iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(ua)?'android':/Mac/i.test(ua)?'mac':'windows';};
  const native=Boolean(window.Capacitor?.isNativePlatform?.());
  let installed=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true||native,installPrompt=null,busy=false,selected=platform(),guideRevision=0;
  const showStatus=text=>{status.textContent=text;status.hidden=!text;};
  function update(){now.hidden=!installPrompt||installed||selected!==platform();now.disabled=busy;}
  function showGuide(kind){
    const guide=guides[kind];if(!guide||dialog.open)return;selected=kind;guideRevision++;
    document.getElementById('install-guide-title').textContent=`Instalar no ${guide.name}`;
    document.getElementById('install-guide-description').textContent=guide.description;
    const steps=document.getElementById('install-guide-steps');steps.replaceChildren();for(const text of guide.steps){const li=document.createElement('li');li.textContent=text;steps.append(li);}
    document.getElementById('install-guide-source').href=guide.source;
    document.getElementById('install-guide-status').textContent=installed&&kind===platform()?'Você já está usando o Health em modo de aplicativo.':kind!==platform()?'Siga estes passos no dispositivo em que deseja instalar.':'';
    update();dialog.showModal();
  }
  button.addEventListener('click',()=>showGuide(platform()));
  document.querySelectorAll('[data-install-platform]').forEach(control=>control.addEventListener('click',()=>showGuide(control.dataset.installPlatform)));
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();if(installed)return;installPrompt=event;update();});
  now.addEventListener('click',async()=>{
    if(!installPrompt||busy||installed||selected!==platform())return;busy=true;const request=installPrompt,revision=guideRevision;update();
    const feedback=document.getElementById('install-guide-status');
    try{
      await request.prompt();const choice=await request.userChoice;
      if(revision===guideRevision&&dialog.open)feedback.textContent=installed?'O navegador confirmou a instalação do Health365.':choice.outcome==='accepted'?'Pedido aceito. Aguarde a confirmação de instalação do navegador.':'Você pode instalar depois pelo menu do navegador. As instruções continuam acima.';
    }catch{if(revision===guideRevision&&dialog.open)feedback.textContent='Não foi possível abrir a instalação. Use as instruções acima ou tente novamente pelo navegador.';}
    finally{if(installPrompt===request)installPrompt=null;busy=false;update();}
  });
  window.addEventListener('appinstalled',()=>{installed=true;installPrompt=null;update();showStatus('O navegador confirmou a instalação do Health365.');if(dialog.open)document.getElementById('install-guide-status').textContent='O navegador confirmou a instalação do Health365.';});
})();
