import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import postcss from 'postcss';
import { read, root } from './harness.mjs';

test('rodapé único e discreto substitui também o fallback aninhado da landing', () => {
  const dom = new JSDOM('<body><header><a href="landing.html">Health365</a><a href="#como-funciona">Como funciona</a><a href="contato.html">Contato</a></header><div><footer class="landing-footer">Antigo</footer></div><footer class="site-footer">Duplicado</footer></body>', {runScripts:'outside-only'});
  try {
    const header = dom.window.document.querySelector('header').outerHTML;
    const script = read('assets/js/core/site-footer.js').replaceAll('import.meta.url', JSON.stringify('https://example.invalid/assets/js/core/site-footer.js'));
    dom.window.eval(script);
    dom.window.eval(script); // Reexecução não pode criar outro bloco.
    const footers = dom.window.document.querySelectorAll('footer');
    assert.equal(footers.length, 1);
    assert.equal(footers[0].querySelectorAll('a,img,nav').length, 0);
    assert.match(footers[0].textContent, /Projeto acadêmico/);
    assert.match(footers[0].textContent, /Não substitui orientação profissional/);
    assert.equal(dom.window.document.querySelector('header').outerHTML, header);
  } finally { dom.window.close(); }
});

test('fallbacks HTML não repetem marca e links do cabeçalho', () => {
  for (const file of readdirSync(`${root}/pages`).filter(name => name.endsWith('.html'))) {
    const dom = new JSDOM(read(`pages/${file}`));
    try {
      for (const footer of dom.window.document.querySelectorAll('footer')) {
        assert.equal(footer.querySelectorAll('a,img,nav').length, 0, file);
        assert.match(footer.textContent, /Projeto acadêmico/, file);
      }
    } finally { dom.window.close(); }
  }
});

test('grade das quatro métricas mantém dois pares também acima de 1400px', () => {
  const css = postcss.parse(read('assets/css/responsive.css'));
  const rules = [];
  css.walkRules(rule => {
    if (rule.selector.includes('.dashboard-main .metrics-grid')) {
      rule.walkDecls('grid-template-columns', decl => rules.push({selector:rule.selector, media:rule.parent.params || '', value:decl.value}));
    }
  });
  assert.ok(rules.some(rule => rule.media === '(min-width:721px)' && rule.value === 'repeat(2,minmax(0,1fr))'));
  assert.ok(rules.some(rule => rule.selector.includes('data-text-scale="2"') && rule.value === 'minmax(0,1fr)'));
  assert.ok(rules.every(rule => !rule.value.includes('repeat(4')));
});

test('links públicos ficam no header da landing sem reaparecer no rodapé', () => {
  const dom = new JSDOM(read('pages/landing.html'));
  try {
    assert.equal(dom.window.document.querySelectorAll('header a[href="#como-funciona"]').length, 1);
    assert.equal(dom.window.document.querySelectorAll('header a[href="contato.html"]').length, 1);
    assert.equal(dom.window.document.querySelectorAll('footer a').length, 0);
    assert.match(read('assets/css/responsive.css'), /\.landing-header \.landing-nav a:not\(\.landing-login\) \{ display:inline-flex/);
  } finally { dom.window.close(); }
});
