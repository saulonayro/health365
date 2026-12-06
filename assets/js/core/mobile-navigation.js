(function () {
  'use strict';
  const page = location.pathname.split('/').pop().replace(/\.html$/, '') + '.html';
  const primary = [['dashboard.html','Início','grid'],['historico.html','Histórico','chart'],['prisma.html','Prisma','prisma'],['perfil.html','Perfil','user']];
  const secondary = [['comunidade.html','Comunidade','user'],['relatorios.html','Relatórios','trend'],['treinos.html','Treinos','dumbbell'],['atividade.html','Atividade','route'],['preferencias.html','Configurações','settings'],['alimentacao.html','Alimentação','leaf']];
  if (![...primary,...secondary].some(([route])=>route===page) && !['configuracoes-prisma.html','treino-editar.html','treinos-arquivos.html','sono.html'].includes(page)) return;
  function boot() {
    if (document.querySelector('.mobile-navigation')) return;
    const nav = document.createElement('nav'); nav.className = 'mobile-navigation'; nav.setAttribute('aria-label','Navegação principal');
    function link([route,label,icon]) {
      const a=document.createElement('a'); a.href=route;
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('class','ui-icon'); svg.setAttribute('aria-hidden','true'); svg.setAttribute('viewBox','0 0 24 24');
      const communityIcon=page==='comunidade.html'?({grid:'home',chart:'calendar'})[icon]:null;
      const use=document.createElementNS(svg.namespaceURI,'use'); use.setAttribute('href',`../assets/icons/ui-icons.svg#${communityIcon||icon}`); svg.append(use);
      const text=document.createElement('span'); text.textContent=label;
      if(icon==='prisma') {
        const mark=document.createElement('img');mark.className='prisma-logo';mark.src='../assets/icons/prisma-mark.svg';mark.alt='';mark.setAttribute('aria-hidden','true');mark.width=24;mark.height=24;a.append(mark,text);
      } else a.append(svg,text);
      if (route===page || (route==='dashboard.html' && page==='sono.html') || (route==='preferencias.html' && page==='configuracoes-prisma.html') || (route==='treinos.html' && ['treino-editar.html','treinos-arquivos.html'].includes(page))) a.setAttribute('aria-current','page');
      return a;
    }
    primary.forEach(item=>nav.append(link(item)));
    const more=document.createElement('details'); more.className='mobile-navigation-more';
    const summary=document.createElement('summary'); summary.setAttribute('aria-label','Mais páginas'); summary.textContent='Mais';
    const dots=document.createElement('span'); dots.textContent='•••'; dots.setAttribute('aria-hidden','true'); summary.prepend(dots);
    const links=document.createElement('div'); links.className='mobile-navigation-links';
    secondary.forEach(item=>links.append(link(item))); more.append(summary,links); nav.append(more);
    more.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();more.open=false;summary.focus();}});
    document.addEventListener('click',event=>{if(!more.contains(event.target))more.open=false;});
    links.addEventListener('click',()=>{more.open=false;});
    if (secondary.some(([route])=>route===page) || ['configuracoes-prisma.html','treino-editar.html','treinos-arquivos.html'].includes(page)) summary.classList.add('is-current');
    document.body.classList.add('has-mobile-nav'); document.body.append(nav);
    const header=document.querySelector('header .nav-menu');
    if(header) {
      // Um único mapa de destinos nas duas larguras. O cabeçalho antigo fica
      // intacto como fallback até este módulo carregar com sucesso.
      header.replaceChildren();header.classList.add('app-primary-nav');header.setAttribute('aria-label','Páginas do Health365');
      header.closest('header')?.classList.add('app-header--managed');
      primary.forEach(item=>{const a=link(item);a.className=`nav-link${a.hasAttribute('aria-current')?' active':''}`;a.querySelector('svg')?.remove();header.append(a);});
      const desktopMore=document.createElement('details');desktopMore.className='app-nav-more';
      const desktopSummary=document.createElement('summary');desktopSummary.textContent='Mais';desktopSummary.setAttribute('aria-label','Mais páginas do Health365');
      if(secondary.some(([route])=>route===page)||['configuracoes-prisma.html','treino-editar.html','treinos-arquivos.html'].includes(page))desktopSummary.classList.add('is-current');
      const desktopLinks=document.createElement('div');desktopLinks.className='app-nav-links';
      secondary.forEach(item=>desktopLinks.append(link(item)));desktopMore.append(desktopSummary,desktopLinks);header.append(desktopMore);
      desktopMore.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();desktopMore.open=false;desktopSummary.focus();}});
      document.addEventListener('click',event=>{if(!desktopMore.contains(event.target))desktopMore.open=false;});
      desktopLinks.addEventListener('click',()=>{desktopMore.open=false;});
      window.addEventListener('resize',()=>{desktopMore.open=false;more.open=false;});
      const logo=header.closest('header')?.querySelector('.logo');
      if(logo&&logo.tagName!=='A'){
        const home=document.createElement('a');home.className=logo.className;home.href='dashboard.html';home.setAttribute('aria-label','Health365 — Início');
        while(logo.firstChild)home.append(logo.firstChild);
        logo.replaceWith(home);
      }
      window.Health365Icons?.hydrate(header);
    }
    const measure=()=>document.documentElement.style.setProperty('--mobile-nav-height',`${nav.getBoundingClientRect().height}px`);
    function inputState() {
      nav.dataset.inputActive=String(Boolean(document.activeElement?.matches('input,textarea,[contenteditable=true]')));
      measure();
    }
    document.addEventListener('focusin',inputState); document.addEventListener('focusout',()=>setTimeout(inputState,0));
    window.addEventListener('resize',measure); window.addEventListener('health365:appearance',measure);
    if(window.ResizeObserver) new ResizeObserver(measure).observe(nav);
    inputState(); window.Health365Icons?.hydrate(nav);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
