(function () {
  'use strict';
  const page = location.pathname.split('/').pop().replace(/\.html$/, '') + '.html';
  const primary = [['dashboard.html','Início','grid'],['historico.html','Histórico','chart'],['prisma.html','Prisma','bulb'],['perfil.html','Perfil','user']];
  const secondary = [['relatorios.html','Relatórios','trend'],['treinos.html','Treinos','dumbbell'],['atividade.html','Atividade','route'],['preferencias.html','Configurações','settings'],['mobile-diagnostico.html','Diagnóstico do aparelho','shield'],['alimentacao.html','Alimentação','leaf']];
  if (![...primary,...secondary].some(([route])=>route===page) && !['configuracoes-prisma.html','treino-editar.html'].includes(page)) return;
  function boot() {
    if (document.querySelector('.mobile-navigation')) return;
    const nav = document.createElement('nav'); nav.className = 'mobile-navigation'; nav.setAttribute('aria-label','Navegação principal');
    function link([route,label,icon]) {
      const a=document.createElement('a'); a.href=route;
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('class','ui-icon'); svg.setAttribute('aria-hidden','true'); svg.setAttribute('viewBox','0 0 24 24');
      const use=document.createElementNS(svg.namespaceURI,'use'); use.setAttribute('href',`../assets/icons/ui-icons.svg#${icon}`); svg.append(use);
      const text=document.createElement('span'); text.textContent=label; a.append(svg,text);
      if (route===page || (route==='preferencias.html' && page==='configuracoes-prisma.html') || (route==='treinos.html' && page==='treino-editar.html')) a.setAttribute('aria-current','page');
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
    if (secondary.some(([route])=>route===page) || ['configuracoes-prisma.html','treino-editar.html'].includes(page)) summary.classList.add('is-current');
    document.body.classList.add('has-mobile-nav'); document.body.append(nav);
    const header=document.querySelector('header .nav-menu');
    if(header && !header.querySelector('a[href="prisma.html"]')) { const a=link(primary[2]); a.className='nav-link'; header.append(a); }
    if(header && !header.querySelector('a[href="treinos.html"]')) { const a=link(secondary[1]); a.className='nav-link'; header.append(a); }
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
