import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';

const flush = () => new Promise(resolve => setImmediate(resolve));
function setup(page, options = {}) {
  const dom = new JSDOM(read(`pages/${page}.html`), { url: `https://example.invalid/pages/${page}.html`, runScripts: 'outside-only' });
  const w = dom.window, d = w.document, calls = [];
  const profile = { id: 'user-a', nome: 'Pessoa Teste', data_nascimento: '2000-03-15', genero: 'outro', altura: 177, peso: 70, meta_sono: 8, meta_alimentacao: 90, meta_exercicio_minutos: 30, meta_agua_ml: 2450, perfil_completo: true };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.notifications = { success() {}, error() {}, warning() {} };
  w.Health365Captcha = { enabled:true, mount: async () => {}, token: async () => { if(page!=='contato')calls.push('captcha'); return 'test'; }, reset: async () => {} };
  w.HEALTH365_CONFIG={supabaseUrl:'https://project.invalid',supabasepublishablekey:'public-test'};
  w.fetch=async(url,request)=>{calls.push({url,payload:JSON.parse(request.body)});return {ok:!options.error,json:async()=>({success:true})};};
  w.Health365Auth = { currentUser: async () => ({ id: options.owner || 'user-a' }), requireProfile: async () => ({ user: { id: 'user-a', email: 'test@example.invalid' }, profile }) };
  w.supabaseClient = { auth: { resetPasswordForEmail: async (...args) => { calls.push(args); return { error: options.error || null }; } }, from(table) {
    const q = { table }; const chain = { update(payload) { q.payload = payload; return chain; }, insert(payload) { q.payload = payload; return chain; }, eq(...v) { (q.filters ||= []).push(v); return chain; }, select() { return chain; }, single() { return chain; }, maybeSingle() { return chain; }, abortSignal() { return chain; }, then(yes, no) { calls.push(q); return Promise.resolve(options.resolve ? options.resolve(q) : { data: table === 'profiles' ? { ...profile, ...q.payload } : null, error: q.payload ? options.error || null : null }).then(yes, no); } }; return chain;
  } };
  w.supabaseClient.auth.getSession=async()=>({data:{session:null},error:null});
  w.eval(read('assets/js/core/data-utils.js'));
  w.eval(read('assets/js/core/auth-fields.js'));
  w.eval(read(page === 'recuperar-senha' ? 'assets/js/auth/recuperar-senha.js' : `assets/js/pages/${page}.js`));
  return { w, d, calls, async ready() { await flush(); await flush(); }, close() { w.close(); } };
}
function submit(h, form) { form.dispatchEvent(new h.w.Event('submit', { cancelable: true, bubbles: true })); }

test('os três formulários usam validação inline, sem bolhas nativas', () => {
  for (const page of ['contato', 'perfil', 'recuperar-senha']) {
    const dom = new JSDOM(read(`pages/${page}.html`));
    assert.equal(dom.window.document.querySelector('form').noValidate, true, page);
    dom.window.close();
  }
});

test('perfil não mostra e-mail e só revela medidas por ação explícita', async () => {
  const h = setup('perfil');
  try {
    await h.ready();
    assert.equal(h.d.getElementById('emailUsuario'), null);
    assert.doesNotMatch(h.d.querySelector('main').textContent, /test@example\.invalid/);
    assert.equal(h.d.getElementById('alturaStat').textContent, 'Oculto');
    assert.equal(h.d.getElementById('pesoStat').textContent, 'Oculto');
    assert.equal(h.d.getElementById('imcValor').textContent, 'Oculto');
    assert.equal(h.d.getElementById('tipoSanguineo').textContent, 'Oculto');
    const toggle = h.d.getElementById('profile-sensitive-toggle');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    toggle.click();
    assert.equal(toggle.getAttribute('aria-pressed'), 'true');
    assert.equal(h.d.getElementById('alturaStat').textContent, '177 cm');
    assert.equal(h.d.getElementById('pesoStat').textContent, '70 kg');
    assert.equal(h.d.getElementById('imcValor').textContent, '22.3');
    toggle.click();
    assert.equal(h.d.getElementById('alturaStat').textContent, 'Oculto');
  } finally { h.close(); }
});

test('contato valida campos aparados, associa erros e mantém texto após falha', async () => {
  const h = setup('contato', { error: new Error('private server detail') });
  try {
    const form = h.d.querySelector('form');
    submit(h, form); await h.ready();
    assert.equal(h.calls.length, 0); assert.equal(h.d.activeElement.id, 'nome');
    assert.equal(h.d.getElementById('nome').getAttribute('aria-invalid'), 'true');
    for (const [id, value] of Object.entries({ nome: '  Pessoa Teste  ', email: 'test@example.invalid', mensagem: '         x         ' })) h.d.getElementById(id).value = value;
    submit(h, form); await h.ready(); assert.equal(h.calls.length, 0);
    const text = h.d.getElementById('mensagem'); text.value = 'Mensagem de teste completa.'; text.dispatchEvent(new h.w.Event('input', { bubbles: true }));
    submit(h, form); submit(h, form); await h.ready();
    assert.equal(h.calls.length, 1); assert.equal(h.calls[0].payload.nome, 'Pessoa Teste');
    assert.equal(text.value, 'Mensagem de teste completa.');
    assert.match(form.querySelector('[data-form-status]').textContent, /não foi possível|não conseguimos/i);
    assert.doesNotMatch(form.textContent, /private server detail/);
    assert.equal(form.querySelector('button[type=submit]').disabled, false);
  } finally { h.close(); }
});

test('recuperação valida antes de CAPTCHA, preserva email em falha e confirma sem revelar cadastro', async () => {
  const h = setup('recuperar-senha');
  try {
    const form = h.d.querySelector('form'), input = h.d.getElementById('emailRecuperacao');
    input.value = 'invalido'; submit(h, form); await h.ready(); assert.equal(h.calls.length, 0);
    assert.equal(h.d.activeElement, input); assert.match(input.getAttribute('aria-describedby'), /error/);
    input.value = 'test@example.invalid'; submit(h, form); submit(h, form); await h.ready();
    assert.equal(h.calls.length, 2); assert.equal(h.calls[0], 'captcha');
    assert.match(form.querySelector('[data-form-status]').textContent, /Se o e-mail estiver cadastrado/);
    assert.equal(input.value, 'test@example.invalid');
  } finally { h.close(); }
});

test('perfil confirma salvamento, fecha dialog e não depende de segunda consulta para sucesso', async () => {
  const h = setup('perfil');
  try {
    await h.ready(); h.d.querySelector('.btn-editar').click();
    const modal = h.d.getElementById('profileEditModal'), form = h.d.getElementById('profileEditForm');
    assert.equal(modal.tagName, 'DIALOG'); assert.equal(modal.open, true);
    h.d.getElementById('editNome').value = 'Nome atualizado';
    submit(h, form); submit(h, form); await h.ready();
    const writes = h.calls.filter(q => q.payload);
    assert.equal(writes.length, 1); assert.deepEqual(writes[0].filters, [['id', 'user-a']]);
    assert.equal(modal.open, false); assert.equal(h.d.getElementById('nomeUsuario').textContent, 'Nome atualizado');
    assert.equal(h.d.activeElement, h.d.querySelector('.btn-editar'));
    assert.equal(h.calls.filter(q => q.table === 'metricas_diarias').length, 1);
  } finally { h.close(); }
});

test('perfil valida limites e data futura antes de escrever e conserva edição em erro', async () => {
  const h = setup('perfil', { error: new Error('private detail') });
  try {
    await h.ready(); h.d.querySelector('.btn-editar').click(); const form = h.d.getElementById('profileEditForm');
    h.d.getElementById('editPeso').value = '10'; h.d.getElementById('editDataNascimento').value = '2099-01-01';
    submit(h, form); await h.ready(); assert.equal(h.calls.filter(q => q.payload).length, 0);
    assert.equal(h.d.activeElement.id, 'editDataNascimento');
    h.d.getElementById('editPeso').value = '72.5'; h.d.getElementById('editDataNascimento').value = '2000-03-15';
    submit(h, form); await h.ready();
    assert.equal(h.d.getElementById('profileEditModal').open, true);
    assert.equal(h.d.getElementById('editPeso').value, '72.5');
    assert.doesNotMatch(form.textContent, /private detail/);
    assert.equal(form.querySelector('button[type=submit]').disabled, false);
  } finally { h.close(); }
});

test('perfil permite cancelar sem perda acidental e bloqueia salvar em outra sessão', async () => {
  const h = setup('perfil', { owner: 'user-b' });
  try {
    await h.ready(); h.d.querySelector('.btn-editar').click();
    const form = h.d.getElementById('profileEditForm'); h.d.getElementById('editNome').value = 'Meu rascunho';
    h.d.querySelector('.profile-edit-cancel').click();
    assert.equal(h.d.getElementById('profileEditModal').open, true);
    assert.equal(form.querySelector('[data-discard-guard]').hidden, false);
    form.querySelector('[data-keep-editing]').click();
    assert.equal(h.d.getElementById('editNome').value, 'Meu rascunho');
    submit(h, form); await h.ready(); assert.equal(h.calls.filter(q => q.payload).length, 0);
    assert.match(form.querySelector('[data-form-status]').textContent, /sessão mudou/);
    h.d.querySelector('.profile-edit-cancel').click(); form.querySelector('[data-discard-edits]').click();
    assert.equal(h.d.getElementById('profileEditModal').open, false);
  } finally { h.close(); }
});

test('envio bloqueia edição e descarte enquanto pendente; resultado tardio não aparece em outra conta', async () => {
  let finish, owner = 'user-a';
  const h = setup('perfil', { resolve: q => q.payload ? new Promise(resolve => { finish = resolve; }) : { data: {}, error: null } });
  try {
    // Dados iniciais pelo mesmo contrato requireProfile do dublê.
    h.w.Health365Auth.currentUser = async () => ({ id: owner });
    await h.ready(); h.d.querySelector('.btn-editar').click();
    const form = h.d.getElementById('profileEditForm'), name = h.d.getElementById('editNome');
    name.value = 'Rascunho privado'; submit(h, form); await h.ready();
    assert.equal(name.disabled, true); assert.equal(h.d.querySelector('.profile-edit-cancel').disabled, true);
    owner = 'user-b'; finish({ data: { id: 'user-a', nome: 'Rascunho privado' }, error: null }); await h.ready();
    assert.equal(h.d.getElementById('profileEditModal').open, true);
    assert.notEqual(h.d.getElementById('nomeUsuario').textContent, 'Rascunho privado');
    assert.match(form.querySelector('[data-form-status]').textContent, /sessão mudou/);
    assert.equal(name.disabled, false);
  } finally { h.close(); }
});

test('limite de espera cancela sinal e não converte resultado tardio em sucesso', async () => {
  const h = setup('contato');
  try {
    let signal;
    await assert.rejects(h.w.Health365FormFields.request(s => { signal = s; return new Promise(() => {}); }, 5), /Confirmação indisponível/);
    assert.equal(signal.aborted, true);
  } finally { h.close(); }
});

test('recuperação mantém email em falha e reabilita submit mesmo se reset CAPTCHA falhar', async () => {
  const h = setup('recuperar-senha', { error: new Error('private detail') });
  try {
    h.w.Health365Captcha.reset = async () => { throw new Error('reset failed'); };
    const form = h.d.querySelector('form'), input = h.d.getElementById('emailRecuperacao');
    input.value = 'test@example.invalid'; submit(h, form); await h.ready();
    assert.equal(input.value, 'test@example.invalid');
    assert.equal(form.querySelector('button[type=submit]').disabled, false);
    assert.match(form.querySelector('[data-form-status]').textContent, /Não foi possível confirmar/);
    assert.doesNotMatch(form.textContent, /private detail|reset failed/);
  } finally { h.close(); }
});
