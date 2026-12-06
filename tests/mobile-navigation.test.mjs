import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

test('menu responsivo mantém a imagem da marca ao tornar o cabeçalho clicável', () => {
  const dom = new JSDOM(read('pages/perfil.html'), {url:'https://example.invalid/pages/perfil.html', runScripts:'outside-only'});
  try {
    dom.window.eval(read('assets/js/core/mobile-navigation.js'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    const logo = dom.window.document.querySelector('header .logo');
    assert.equal(logo.tagName, 'A');
    assert.equal(logo.getAttribute('href'), 'dashboard.html');
    assert.equal(logo.querySelector('img')?.getAttribute('alt'), 'Health365');
  } finally { dom.window.close(); }
});
