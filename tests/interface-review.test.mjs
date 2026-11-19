import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';

function navigation(page='dashboard') {
  const dom=new JSDOM('<body><header class="dashboard-header"><div class="logo">Health365</div><nav class="nav-menu"><a href="dashboard.html">Dashboard</a><a href="relatorios.html">Relatórios</a></nav><div class="user-section"></div></header></body>',{url:`https://example.invalid/pages/${page}.html`,runScripts:'outside-only'});
  dom.window.eval(read('assets/js/core/mobile-navigation.js'));dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}
test('navegação desktop compartilha quatro destinos com o mobile, sem faixa de links cortados',()=>{
  const dom=navigation();try{
    const nav=dom.window.document.querySelector('header .nav-menu');
    assert.deepEqual([...nav.querySelectorAll(':scope > a')].map(a=>a.textContent.trim()),['Início','Histórico','Prisma','Perfil']);
    assert.equal(nav.querySelectorAll('details a').length,6);
    assert.equal(nav.querySelectorAll('details a[href="comunidade.html"]').length,1);
    assert.equal(nav.querySelectorAll('[aria-current=page]').length,1);
    assert.equal(dom.window.document.querySelector('header .logo').getAttribute('href'),'dashboard.html');
    const more=nav.querySelector('details');more.open=true;
    more.querySelector('summary').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    assert.equal(more.open,false);assert.equal(dom.window.document.activeElement,more.querySelector('summary'));
  }finally{dom.window.close();}
});
test('destinos secundários continuam acessíveis e marcados, sem duplicar configurações',()=>{
  const dom=navigation('treinos');try{
    const nav=dom.window.document.querySelector('header .nav-menu');
    assert.equal(nav.querySelector('[aria-current=page]')?.getAttribute('href'),'treinos.html');
    assert.ok(nav.querySelector('summary.is-current'));
    assert.equal(nav.querySelectorAll('a[href="preferencias.html"]').length,1);
    const more=nav.querySelector('details');more.open=true;
    dom.window.document.body.click();assert.equal(more.open,false);
  }finally{dom.window.close();}
});

test('popup da navegação usa texto do tema, sobrepondo o branco obrigatório do header legado',()=>{
  const css=read('assets/css/responsive.css');
  assert.match(css,/header \.app-primary-nav \.app-nav-links a\s*\{[^}]*color:var\(--ui-text\) !important/);
  assert.match(css,/header \.app-primary-nav \.app-nav-links a:is\([^}]+color:var\(--ui-accent\) !important/);
});
test('Início mantém ajuda acessível sem repetir atalhos nem esconder erro de atualização',()=>{
  const dom=new JSDOM(read('pages/dashboard.html'));try{
    assert.ok(dom.window.document.querySelector('.daily-focus details #dailyFocusHelp'));
    assert.equal(dom.window.document.querySelector('.daily-focus .daily-shortcuts'),null);
    assert.equal(dom.window.document.getElementById('dashboardStatus').closest('details'),null);
    assert.ok(dom.window.document.querySelector('button#dashboardRefresh'));
    assert.ok(dom.window.document.querySelector('[data-water-quick]'));
    assert.ok(dom.window.document.querySelector('[data-action="atividade"]'));
  }finally{dom.window.close();}
});

test('Histórico nomeia filtro e oferece tabela rolável por teclado; gráficos têm nomes legíveis',()=>{
  const history=new JSDOM(read('pages/historico.html')),reports=new JSDOM(read('pages/relatorios.html'));
  try{
    assert.ok(history.window.document.querySelector('label[for="filtroPeriodo"]'));
    const region=history.window.document.querySelector('.tabela-container');
    assert.equal(region.tabIndex,0);assert.equal(region.getAttribute('role'),'region');
    assert.ok(history.window.document.getElementById(region.getAttribute('aria-describedby')));
    for(const canvas of reports.window.document.querySelectorAll('canvas')){assert.equal(canvas.getAttribute('role'),'img');assert.ok(canvas.getAttribute('aria-label'));assert.ok(canvas.textContent.trim());}
  }finally{history.window.close();reports.window.close();}
});
