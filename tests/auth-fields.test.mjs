import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

function setup(page) {
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const dom = new JSDOM(read(`pages/${page}.html`), { url: `https://example.invalid/pages/${page}.html`, runScripts: 'outside-only' });
  const { window } = dom;
  const calls = [];
  window.Health365Captcha = { mount: async () => true, token: async () => { calls.push('captcha'); return 'fixture'; }, reset: async () => {} };
  window.notifications = { warning() {}, error() {}, success() {}, info() {} };
  window.Health365Auth = { currentUser: async () => null };
  window.supabaseClient = { auth: {
    signUp: async payload => { calls.push(payload); return { data: { session: null }, error: null }; },
    signInWithPassword: async payload => { calls.push(payload); return { error: new Error('Invalid login credentials') }; },
    updateUser: async payload => { calls.push(payload); return { error: null }; }
  } };
  window.eval(read('assets/js/core/auth-fields.js'));
  window.eval(read(`assets/js/auth/${page}.js`));
  return { window, document: window.document, calls, close: () => window.close() };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('olho é acessível, não envia o formulário, preserva senha/cursor e volta a ocultar ao sair', () => {
  for (const page of ['entrar', 'registro', 'nova-senha']) {
    const h = setup(page);
    try {
      for (const input of h.document.querySelectorAll('[data-password-field]')) {
        const toggle = h.document.querySelector(`[aria-controls="${input.id}"]`);
        assert.equal(toggle.type, 'button'); assert.equal(input.type, 'password');
        assert.match(toggle.getAttribute('aria-label'), /Mostrar/);
        input.value = 'Senha teste 123'; input.setSelectionRange(2, 6);
        toggle.click();
        assert.equal(input.type, 'text'); assert.equal(input.value, 'Senha teste 123');
        assert.equal(input.selectionStart, 2); assert.equal(input.selectionEnd, 6);
        assert.equal(toggle.getAttribute('aria-pressed'), 'true');
        assert.match(toggle.getAttribute('aria-label'), /Ocultar/);
        toggle.click(); assert.equal(input.type, 'password');
        toggle.click(); h.window.dispatchEvent(new h.window.Event('pagehide'));
        assert.equal(input.type, 'password'); assert.equal(toggle.getAttribute('aria-pressed'), 'false');
      }
      assert.equal(h.calls.length, 0);
    } finally { h.close(); }
  }
});

test('cadastro exige confirmação antes de pedir CAPTCHA ou chamar Auth, com foco e erro associado', async () => {
  const h = setup('registro');
  try {
    const form = h.document.getElementById('formRegistro');
    for (const [id, value] of Object.entries({ nome: 'Pessoa Teste', email: 'teste@example.invalid', senha: 'password123', confirmar: 'diferente123' })) h.document.getElementById(id).value = value;
    form.dispatchEvent(new h.window.Event('submit', { cancelable: true })); await flush();
    const confirm = h.document.getElementById('confirmar');
    assert.equal(h.calls.length, 0); assert.equal(h.document.activeElement, confirm);
    assert.equal(confirm.getAttribute('aria-invalid'), 'true');
    assert.match(h.document.getElementById('confirmar-error').textContent, /não coincidem/);
    assert.match(confirm.getAttribute('aria-describedby'), /confirmar-error/);
    confirm.value = 'password123'; confirm.dispatchEvent(new h.window.Event('input'));
    assert.equal(confirm.getAttribute('aria-invalid'), 'false');
    form.dispatchEvent(new h.window.Event('submit', { cancelable: true })); await flush();
    assert.equal(h.calls[0], 'captcha'); assert.equal(h.calls[1].password, 'password123');
    assert.ok(!('confirmar' in h.calls[1]));
    assert.equal(form.getAttribute('aria-busy'), 'false');
    assert.match(form.querySelector('[data-auth-status]').textContent, /teste@example\.invalid.*spam/i);
  } finally { h.close(); }
});

test('campos vazios, e-mail inválido e senha curta bloqueiam requisição; Google está fora do formulário', async () => {
  const h = setup('registro');
  try {
    const form = h.document.getElementById('formRegistro');
    assert.equal(h.document.querySelector('[data-google-native-button]').closest('form'), null);
    form.dispatchEvent(new h.window.Event('submit', { cancelable: true })); await flush();
    assert.equal(h.calls.length, 0); assert.equal(h.document.activeElement.id, 'nome');
    for (const [id, value] of Object.entries({ nome: 'Pessoa Teste', email: 'nao-email', senha: 'curta', confirmar: 'curta' })) h.document.getElementById(id).value = value;
    form.dispatchEvent(new h.window.Event('submit', { cancelable: true })); await flush();
    assert.equal(h.calls.length, 0); assert.equal(h.document.activeElement.id, 'email');
    assert.match(h.document.getElementById('senha-error').textContent, /8 caracteres/);
  } finally { h.close(); }
});

test('falha de login reabilita somente o submit, mantém valores e apresenta erro inline genérico', async () => {
  const h = setup('entrar');
  try {
    const form = h.document.getElementById('formEntrar');
    h.document.getElementById('emailLogin').value = 'teste@example.invalid';
    h.document.getElementById('senhaLogin').value = 'password123';
    h.document.querySelector('.password-toggle').click();
    form.dispatchEvent(new h.window.Event('submit', { cancelable: true })); await flush();
    assert.equal(h.calls[1].password, 'password123');
    assert.equal(form.querySelector('button[type=submit]').disabled, false);
    assert.equal(form.querySelector('.password-toggle').disabled, false);
    assert.match(form.querySelector('[data-auth-status]').textContent, /senha incorretos/);
    assert.equal(h.document.getElementById('senhaLogin').value, 'password123');
    assert.equal(form.getAttribute('aria-busy'), 'false');
  } finally { h.close(); }
});
