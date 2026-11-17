import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

test('cartões preservam profundidade lenta, sem animação na preferência de movimento reduzido',()=>{
  const css=read('assets/css/home.css');
  assert.match(css,/\.metric-card:hover\s*\{\s*transform:translateY\(-5px\)/);
  assert.match(css,/transition:transform var\(--motion-depth\)/);
  assert.match(read('assets/css/preferences.css'),/--motion-depth: 420ms/);
  assert.match(css,/html\[data-reduce-motion=true\][^{]+\{ transform:none;/);
});

test('hidratação organiza correção e desfazer na mesma linha, mantendo IDs e autorização existentes',()=>{
  const dom=new JSDOM(read('pages/dashboard.html'));
  try{
    const card=dom.window.document.querySelector('#waterCard');
    assert.equal(card.querySelectorAll('.quick-water-actions button').length,2);
    assert.ok(card.querySelector('.water-secondary-actions [data-metric="agua"].update-btn'));
    assert.ok(card.querySelector('.water-secondary-actions #waterUndo[disabled]'));
    assert.equal(card.querySelector('#quickWaterStatus').getAttribute('role'),'status');
    assert.ok(card.querySelector('#waterRefresh[hidden]'));
  }finally{dom.window.close();}
});

test('acabamento de sono e atividade preserva textos, links e entrada da métrica',()=>{
  const dom=new JSDOM(read('pages/dashboard.html'));
  try{
    const sleep=dom.window.document.querySelector('.sleep-metric-card');
    assert.equal(sleep.tagName,'A'); assert.equal(sleep.getAttribute('href'),'sono.html');
    assert.equal(sleep.querySelector('h3').textContent,'Tempo de sono');
    assert.equal(sleep.querySelector('.sleep-metric-open').textContent.replace(/\s+/g,' ').trim(),'Ver meu sono →');
    assert.equal(sleep.querySelectorAll('a,button').length,0,'não criar controles dentro do link');
    const activity=dom.window.document.querySelector('#metrica-exercicio');
    assert.equal(activity.querySelector('h3').textContent,'Atividade Física');
    assert.equal(activity.querySelector('[data-metric="exercicio"]').textContent,'Registrar minutos');
    assert.equal(activity.querySelector('a').getAttribute('href'),'treinos.html');
    assert.equal(activity.querySelector('a').textContent.trim(),'Meus treinos e cronômetro');
    assert.equal(activity.querySelector('a').nextElementSibling,activity.querySelector('[data-metric="exercicio"]'),'Treinos vem antes de Registrar minutos também na ordem de teclado');
    assert.match(read('assets/css/home.css'),/#metrica-exercicio > \.metric-schedule-link \{ margin-top:0; \}/);
    assert.match(read('assets/css/home.css'),/#metrica-exercicio > \.update-btn \{ margin-top:\.75rem; \}/);
    assert.match(read('assets/css/home.css'),/\.sleep-metric-open,#metrica-exercicio > \.update-btn,#metrica-exercicio > \.metric-schedule-link/);
  }finally{dom.window.close();}
});

test('Mais e links do cabeçalho compartilham alinhamento sem deslocamento persistente no ativo',()=>{
  const css=read('assets/css/responsive.css');
  assert.match(css,/\.app-primary-nav > \.nav-link,\s*header\.app-header--managed \.app-primary-nav \.app-nav-more > summary \{[^}]*display:inline-flex;[^}]*line-height:1\.5; transform:none;/);
});

test('abertura usa fluxo próprio sem herdar o banner/quadro de data antigo',()=>{
  const dom=new JSDOM(read('pages/dashboard.html'));
  try{
    assert.equal(dom.window.document.querySelectorAll('.welcome-banner,.date-display').length,0);
    const intro=dom.window.document.querySelector('.home-intro');assert.ok(intro);
    for(const id of ['welcomeMessage','dailyTip','currentDate','currentTime'])assert.ok(intro.querySelector('#'+id));
    assert.match(read('assets/css/home.css'),/\.home-intro\s*\{[^}]*display:grid/);
    assert.doesNotMatch(read('assets/css/home.css'),/flex-basis:\s*19rem|flex:\s*0 1 19rem/);
    assert.match(read('assets/css/home.css'),/background:var\(--brand-gradient\)/);
    assert.match(read('assets/css/home.css'),/\.home-intro__date\s*\{[^}]*background:rgb\(255 255 255 \/ 10%\)/);
    assert.equal(dom.window.document.querySelector('header .logo img').alt,'Health365');
    assert.equal(dom.window.document.querySelector('header .logo img').getAttribute('src'),'../assets/icons/health365-brand.svg');
  }finally{dom.window.close();}
});

test('resumo diário mantém atualização e status sem misturar ajuda com o título',()=>{
  const dom=new JSDOM(read('pages/dashboard.html'));
  try{
    const panel=dom.window.document.querySelector('.daily-focus');
    assert.ok(panel.querySelector('.daily-focus__title #dailyFocusTitle'));
    assert.equal(panel.querySelector('#dashboardRefresh').getAttribute('aria-label'),'Atualizar dados de hoje');
    assert.ok(panel.querySelector('.daily-focus__footer #dashboardStatus[role="status"]'));
    assert.ok(panel.querySelector('.daily-focus__footer details #dailyFocusHelp'));
    assert.ok(panel.querySelector('#dailyFocusText'));
  }finally{dom.window.close();}
});

for(const fallback of [true,false])test(`rodapé informativo não repete a navegação, com fallback ${fallback}`,()=>{
  const dom=new JSDOM('<body>'+(fallback?'<footer>Antigo</footer>':'')+'</body>',{runScripts:'outside-only',url:'https://example.invalid/pages/dashboard.html'});
  try{
    dom.window.eval(read('assets/js/core/site-footer.js').replaceAll('import.meta.url',JSON.stringify('https://example.invalid/assets/js/core/site-footer.js')));
    const footer=dom.window.document.querySelector('body > footer');
    assert.equal(dom.window.document.querySelectorAll('body > footer').length,1);
    assert.equal(footer.querySelectorAll('a,img,nav').length,0);
    assert.match(footer.textContent,/Projeto acadêmico/);
    assert.match(footer.textContent,/Informações educativas/);
    const css=read('assets/css/site-footer.css');
    for(const token of ['bg','text','muted','border'])assert.ok(css.includes(`var(--ui-footer-${token})`));
  }finally{dom.window.close();}
});
