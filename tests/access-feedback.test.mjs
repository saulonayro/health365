import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { read } from './harness.mjs';

const flush = () => new Promise(resolve => setImmediate(resolve));

test('cadastro sem sessão explica onde confirmar o e-mail e permanece na tela', async () => {
  const dom = new JSDOM(read('pages/registro.html'), { url: 'https://example.invalid/pages/registro.html', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const { window: w } = dom;
  w.notifications = { success() {}, error() {} };
  w.Health365Captcha = { mount: async () => true, token: async () => 'fixture', reset: async () => {} };
  w.supabaseClient = { auth: { signUp: async () => ({ data: { session: null }, error: null }) } };
  w.eval(read('assets/js/core/auth-fields.js'));
  w.eval(read('assets/js/auth/registro.js'));
  for (const [id, value] of Object.entries({ nome: 'Pessoa Teste', email: 'pessoa@example.com', senha: 'senha-segura', confirmar: 'senha-segura' })) w.document.getElementById(id).value = value;
  w.document.getElementById('formRegistro').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();
  const status = w.document.querySelector('#formRegistro [data-auth-status]').textContent;
  assert.match(status, /pessoa@example\.com/);
  assert.match(status, /caixa de entrada/i);
  assert.match(status, /spam/i);
  assert.match(status, /confirme/i);
  assert.equal(w.location.pathname, '/pages/registro.html');
  dom.window.close();
});

test('CAPTCHA informa conclusão e substitui aviso quando expira ou falha', async () => {
  const dom = new JSDOM(read('pages/registro.html'), { url: 'https://example.invalid/pages/registro.html', runScripts: 'outside-only' });
  const { window: w } = dom;
  w.HEALTH365_CONFIG = { turnstileSiteKey: 'site-key-fixture' };
  let callbacks;
  w.turnstile = { render(_container, options) { callbacks = options; return 1; }, reset() {}, remove() {} };
  w.eval(read('assets/js/core/auth-captcha.js'));
  await w.Health365Captcha.mount('signupCaptcha');
  const status = w.document.getElementById('signupCaptchaStatus');
  assert.equal(callbacks.retry, 'never', 'Uma falha não pode iniciar tentativas automáticas sem fim');
  callbacks.callback('fixture-token');
  assert.equal(status.hidden, false);
  assert.match(status.textContent, /verificação concluída/i);
  callbacks['expired-callback']();
  assert.match(status.textContent, /expirou/i);
  callbacks['error-callback']();
  assert.match(status.textContent, /não foi possível/i);
  const retry = w.document.querySelector('#signupCaptchaStatus + button');
  assert.ok(retry && !retry.hidden, 'Deve oferecer nova tentativa explícita após falha');
  retry.click();
  assert.equal(status.hidden, true);
  assert.equal(retry.hidden, true);
  callbacks.callback('another-token');
  await w.Health365Captcha.reset();
  assert.equal(status.hidden, true);
  assert.equal(w.Health365Captcha.hasToken, false);
  dom.window.close();
});

test('login avisa sobre segunda etapa e Prisma explica alcance e limite', () => {
  assert.match(read('pages/entrar.html'), /código.*autenticador/i);
  const intro = read('src/prisma/components/EmptyState.jsx');
  assert.match(intro, /assuntos do dia a dia/i);
  assert.match(intro, /não diagnostico/i);
});
