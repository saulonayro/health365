import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { harness, read } from './harness.mjs';

test('Pages sem .html preserva logout e troca de conta em páginas privadas', () => {
  for (const page of ['dashboard', 'sono', 'perfil', 'historico', 'relatorios', 'atividade', 'treinos', 'treino-editar', 'alimentacao', 'onboarding', 'prisma']) {
    for (const suffix of ['', '.html']) {
      const h = harness(page);
      h.context.location.pathname = `/pages/${page}${suffix}`;
      let onAuth;
      h.client.auth.onAuthStateChange = fn => { onAuth = fn; return {}; };
      h.load('assets/js/core/supabase-client.js');
      onAuth('SIGNED_IN', { user: { id: 'user-a' } });
      onAuth('SIGNED_IN', { user: { id: 'user-b' } });
      assert.deepEqual(h.redirects, ['landing.html'], `${page}${suffix}: troca de conta`);
      h.redirects.length = 0;
      onAuth('SIGNED_OUT', null);
      assert.deepEqual(h.redirects, ['landing.html'], `${page}${suffix}: logout`);
    }
  }
});

test('recuperação em rota sem extensão não redireciona para ela mesma', () => {
  const h = harness('nova-senha');
  h.context.location.pathname = '/pages/nova-senha';
  let onAuth;
  h.client.auth.onAuthStateChange = fn => { onAuth = fn; return {}; };
  h.load('assets/js/core/supabase-client.js');
  onAuth('PASSWORD_RECOVERY', { user: { id: 'user-a' } });
  assert.equal(h.context.Health365Recovery, true);
  assert.deepEqual(h.redirects, []);
});

test('navegação mobile mantém destinos e seleção com endereços sem extensão', () => {
  for (const page of ['dashboard', 'sono', 'perfil', 'historico', 'relatorios', 'atividade', 'treinos', 'treino-editar', 'prisma', 'preferencias', 'configuracoes-prisma', 'alimentacao']) {
    const dom = new JSDOM('<body><header><nav class="nav-menu"></nav></header></body>', { url: `https://health365-homologacao.pages.dev/pages/${page}`, runScripts: 'outside-only' });
    try {
      dom.window.eval(read('assets/js/core/mobile-navigation.js'));
      dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
      const nav = dom.window.document.querySelector('.mobile-navigation');
      assert.ok(nav, page);
      assert.equal(nav.querySelectorAll('[aria-current="page"]').length, 1, page);
    } finally { dom.window.close(); }
  }
});

test('Voltar reconhece Início e landing sem extensão como raiz', () => {
  for (const page of ['dashboard', 'landing', 'index']) {
    const dom = new JSDOM('<body></body>', { url: `https://health365-homologacao.pages.dev/pages/${page}`, runScripts: 'outside-only' });
    try {
      dom.window.eval(read('assets/js/core/app-navigation.js'));
      assert.equal(dom.window.Health365Navigation.back(false), 'root', page);
    } finally { dom.window.close(); }
  }
});
