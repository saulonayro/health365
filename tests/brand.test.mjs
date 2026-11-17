import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

test('landing mantém logo sem placa, sombra ou degradê no link da marca',()=>{
  assert.match(read('assets/css/landing.css'),/\.landing-page \.landing-brand\s*\{[^}]*background:\s*none[^}]*box-shadow:\s*none/s);
});

test('marca da Prisma é plana, simples e compartilhada pelos atalhos e conversa',()=>{
  const source=read('assets/icons/prisma-mark.svg');
  const dom=new JSDOM(source,{contentType:'image/svg+xml'});
  try {
    assert.equal(dom.window.document.querySelector('title').textContent,'Prisma');
    assert.equal(dom.window.document.querySelectorAll('path').length,2);
    assert.equal(dom.window.document.querySelectorAll('linearGradient,radialGradient,filter,image,script').length,0);
    assert.equal(dom.window.document.querySelectorAll('path[fill]:not([fill="none"])').length,1,'sem faces com cores de iluminação distintas');
    assert.match(read('src/prisma/components/PrismaMark.jsx'),/assets\/icons\/prisma-mark\.svg/);
    assert.match(read('assets/js/core/mobile-navigation.js'),/assets\/icons\/prisma-mark\.svg/);
    assert.match(read('pages/configuracoes-prisma.html'),/assets\/icons\/prisma-mark\.svg/);
  } finally {dom.window.close();}
});

test('todas as marcas nas páginas distribuídas usam o mesmo SVG aprovado e nome acessível',()=>{
  let count=0;
  for(const name of readdirSync('pages').filter(n=>n.endsWith('.html'))){
    const dom=new JSDOM(read('pages/'+name));
    try{
      for(const logo of dom.window.document.querySelectorAll('.logo,.metric-page-brand,.landing-brand,.footer-brand')){
        const img=logo.querySelector('img.health-brand-image');assert.ok(img,name);
        assert.equal(img.getAttribute('src'),'../assets/icons/health365-brand.svg',name);
        assert.equal(img.alt,'Health365',name);count++;
      }
      assert.doesNotMatch(read('pages/'+name),/assets\/images\/health365-logo(?:-night)?\.png/,name);
    }finally{dom.window.close();}
  }
  assert.ok(count>=15);
  assert.match(read('src/prisma/components/Sidebar.jsx'),/health365-brand\.svg/);
});

test('carregamento reutiliza a geometria do coração da marca, sem quadrado ou texto',()=>{
  const brand=new JSDOM(read('assets/icons/health365-brand.svg'),{contentType:'image/svg+xml'});
  const heart=new JSDOM(read('assets/icons/health365-heart.svg'),{contentType:'image/svg+xml'});
  try{
    assert.deepEqual([...heart.window.document.querySelectorAll('path')].map(p=>p.getAttribute('d')),[...brand.window.document.querySelectorAll('svg svg path')].map(p=>p.getAttribute('d')));
    assert.equal(heart.window.document.querySelectorAll('rect,text,script,image').length,0);
    assert.equal(brand.window.document.querySelector('title').textContent,'Health365');
    assert.equal(brand.window.document.querySelectorAll('text').length,0,'wordmark vetorial não depende da fonte instalada');
    assert.match(read('sw.js'),/health365-brand\.svg/);assert.match(read('sw.js'),/health365-heart\.svg/);assert.match(read('sw.js'),/brand\.css/);
  }finally{brand.window.close();heart.window.close();}
});
