import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import postcss from 'postcss';
import { read } from './harness.mjs';

test('camada visual global pode ser revertida sem redefinir as preferências funcionais', () => {
  const preferences = read('assets/js/core/preferences.js');
  assert.ok(existsSync(new URL('../assets/css/visual-refresh.css', import.meta.url)), 'a folha visual reversível deve existir');
  const css = read('assets/css/visual-refresh.css');
  assert.match(preferences, /visual-refresh\.css/);
  assert.match(preferences, /setVisualRefresh/);
  assert.match(css, /data-visual-refresh=["']enabled["']/);
  assert.match(css, /@media\s*\(max-width:\s*720px\)/);
  assert.doesNotThrow(() => postcss.parse(css));
  assert.match(css, /data-theme="dark"/);
});

test('controle de aparência liga e desliga somente a folha estética compartilhada', () => {
  const dom = new JSDOM('<head><script src="../assets/js/core/preferences.js"></script></head><body></body>', {
    url: 'https://health365.example/pages/dashboard.html', runScripts: 'outside-only'
  });
  try {
    dom.window.eval(read('assets/js/core/preferences.js'));
    const sheet = dom.window.document.querySelector('link[data-health365-visual-refresh]');
    assert.ok(sheet);
    assert.match(sheet.href, /\/assets\/css\/visual-refresh\.css$/);
    assert.equal(sheet.disabled, false);
    dom.window.Health365Preferences.setVisualRefresh(false);
    assert.equal(dom.window.document.documentElement.dataset.visualRefresh, 'disabled');
    assert.equal(sheet.disabled, true);
    assert.equal(dom.window.localStorage.getItem('health365:visual-refresh:v1'), 'off');
    dom.window.Health365Preferences.setVisualRefresh(true);
    assert.equal(sheet.disabled, false);
    assert.equal(dom.window.document.documentElement.dataset.visualRefresh, 'enabled');
  } finally { dom.window.close(); }
});

test('cabeçalho público da landing não recebe ação de configurações', () => {
  const dom = new JSDOM('<body class="landing-page"><header class="landing-header"><nav class="landing-nav"><a href="contato.html">Contato</a></nav></header></body>', {
    url: 'https://health365.example/pages/landing.html',
    runScripts: 'outside-only'
  });
  try {
    dom.window.eval(read('assets/js/core/preferences.js'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    assert.equal(dom.window.document.querySelectorAll('.landing-header a[href="preferencias.html"]').length, 0);
  } finally { dom.window.close(); }
});

test('login e cadastro mantêm identidade, provedores e não exibem Configurações públicas', () => {
  for (const [file, formId, googleId] of [['entrar.html', 'formEntrar', 'loginGoogleButton'], ['registro.html', 'formRegistro', 'signupGoogleButton']]) {
    const page = new JSDOM(read(`pages/${file}`));
    try {
      const doc = page.window.document;
      assert.ok(doc.body.classList.contains('auth-page'), `${file} usa o shell de autenticação`);
      assert.ok(doc.querySelector('.auth-header .auth-brand[href="landing.html"]'), `${file} oferece retorno ao início com a marca`);
      assert.ok(doc.getElementById(formId), `${file} preserva o formulário existente`);
      assert.ok(doc.getElementById(googleId), `${file} preserva o ponto de integração Google`);
    } finally { page.window.close(); }
  }
  const dom = new JSDOM('<body class="auth-page"><header class="auth-header"><nav></nav></header></body>', {
    url: 'https://health365.example/pages/entrar.html', runScripts: 'outside-only'
  });
  try {
    dom.window.eval(read('assets/js/core/preferences.js'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    assert.equal(dom.window.document.querySelectorAll('.auth-header a[href="preferencias.html"]').length, 0);
  } finally { dom.window.close(); }
});

test('camada renovada organiza cartões e campos de autenticação também no celular', () => {
  const css = read('assets/css/visual-refresh.css');
  assert.match(css, /body\.auth-page\s*\{[^}]*background:/);
  assert.match(css, /\.auth-header \.auth-brand\s*\{[^}]*width:/);
  assert.match(css, /\.auth-page[^}]*auth-button|:is\(\.auth-button, #formEntrar > button\[type="submit"\]\)/);
  assert.match(css, /\.google-auth-button \.google-auth-native-button\s*\{[^}]*border-radius:/);
  assert.match(css, /max-width:\s*720px[\s\S]*?\.auth-form-section, \.login-container/);
  assert.match(css, /max-width:\s*380px[\s\S]*?padding:\s*1\.1rem/);
});

test('landing mantém somente a instalação por dispositivo, sem botão redundante no hero', () => {
  const landing = new JSDOM(read('pages/landing.html'));
  try {
    const doc = landing.window.document;
    assert.equal(doc.getElementById('pwa-install-button'), null);
    assert.equal(doc.querySelectorAll('[data-install-platform]').length, 4);
    assert.ok(doc.getElementById('pwa-install-dialog'));
  } finally { landing.window.close(); }
});

test('prévia da landing mostra as quatro métricas em cartões acessíveis com metas e progresso', () => {
  const landing = new JSDOM(read('pages/landing.html'));
  try {
    const doc = landing.window.document;
    const panel = doc.querySelector('.hero-panel');
    assert.ok(panel.querySelector('.panel-brand[alt="Health365"]'), 'a prévia mantém o logo oficial');
    assert.deepEqual([...panel.querySelectorAll('.panel-metric-heading span')].map(node => node.textContent.trim()), [
      'Tempo de sono', 'Calorias registradas', 'Atividade física', 'Hidratação'
    ]);
    const progress = [...panel.querySelectorAll('progress[aria-label]')];
    assert.equal(progress.length, 4, 'cada cartão comunica a meta com uma barra semântica');
    assert.deepEqual(progress.map(node => Number(node.value)), [94, 93, 100, 84]);
    assert.ok(progress.every(node => node.max === 100 && node.value >= 0 && node.value <= node.max));
    assert.ok([...panel.querySelectorAll('.panel-metric small')].every(node => node.textContent.includes('Meta')));
  } finally { landing.window.close(); }
});

test('CTAs da landing mantêm contraste legível sem depender do hover', () => {
  const css = postcss.parse(read('assets/css/landing.css'));
  const rules = [];
  css.walkRules(rule => rules.push({ selector: rule.selector, declarations: Object.fromEntries(rule.nodes
    .filter(node => node.type === 'decl').map(node => [node.prop, node.value])) }));
  const declarationFor = selector => rules.find(rule => rule.selector.split(',').map(part => part.trim()).includes(selector))?.declarations;
  const primary = declarationFor('.landing-page a.landing-button-primary:visited');
  const account = declarationFor('.landing-page a.landing-button-light:link');
  assert.equal(primary?.color, '#ffffff', 'o CTA principal deve ter texto branco também no estado normal');
  assert.equal(account?.color, '#0e666a', 'Criar minha conta deve estar legível antes de hover');
  assert.equal(declarationFor('.landing-page a.landing-button-light:hover')?.color, '#0a4f57');
  assert.ok(rules.some(rule => rule.selector.split(',').map(part => part.trim()).includes('.landing-page a.landing-button-light:focus-visible')),
    'hover e foco têm estado visual explícito sem esconder o texto');
});

test('guia de instalação por plataforma continua ativo sem o atalho do hero', () => {
  const dom = new JSDOM(`<!doctype html><body>
    <p id="pwa-install-status" hidden></p><dialog id="pwa-install-dialog"><h2 id="install-guide-title"></h2>
    <p id="install-guide-description"></p><ol id="install-guide-steps"></ol><p id="install-guide-status"></p>
    <button id="pwa-install-now" hidden></button><a id="install-guide-source"></a></dialog>
    <button data-install-platform="windows"></button></body>`, { runScripts: 'outside-only' });
  try {
    dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    dom.window.eval(read('assets/js/features/pwa-install.js'));
    dom.window.document.querySelector('[data-install-platform="windows"]').click();
    assert.equal(dom.window.document.getElementById('install-guide-title').textContent, 'Instalar no Windows');
    assert.equal(dom.window.document.querySelectorAll('#install-guide-steps li').length, 3);
  } finally { dom.window.close(); }
});

test('painel se compacta em larguras intermediárias e organiza a data junto do horário', () => {
  const css = read('assets/css/visual-refresh.css');
  assert.match(css, /@media\s*\(max-width:\s*900px\)[\s\S]*?\.home-intro\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /max-width:\s*900px[\s\S]*?\.home-intro__date\s*\{[^}]*justify-content:\s*flex-start/);
  assert.match(css, /max-width:\s*900px[\s\S]*?\.daily-focus\s*\{[^}]*background:\s*var\(--ui-surface\)/);
});

test('cabeçalho do painel preserva o degradê original e o espaçamento mobile termina junto da navegação', () => {
  const visualCss = postcss.parse(read('assets/css/visual-refresh.css'));
  const headerRule = [];
  visualCss.walkRules('html[data-visual-refresh="enabled"] .dashboard-header', rule => headerRule.push(rule));
  const headerDeclarations = Object.fromEntries(headerRule.flatMap(rule => rule.nodes
    .filter(node => node.type === 'decl').map(node => [node.prop, node.value])));
  assert.match(headerDeclarations.background, /linear-gradient\(118deg, #115e59 0%, #0f766e 40%, #197687 60%, #245b8a 100%\)/);
  assert.match(read('assets/css/visual-refresh.css'), /\.dashboard-header \.logo \.health-brand-image\s*\{\s*content:\s*url\("\.\.\/icons\/health365-brand\.svg"\)/);

  const preferencesCss = postcss.parse(read('assets/css/preferences.css'));
  let dashboardMobileRule;
  preferencesCss.walkRules('body.dashboard-page.has-mobile-nav', rule => { dashboardMobileRule = rule; });
  assert.equal(dashboardMobileRule?.nodes.find(node => node.type === 'decl' && node.prop === 'padding-bottom')?.value,
    'var(--mobile-nav-height, 76px)');
});

test('navegação interna ainda pode oferecer o destino Configurações', () => {
  const dom = new JSDOM('<body><header class="dashboard-header"><nav class="nav-menu"><a href="dashboard.html">Início</a></nav></header></body>', {
    url: 'https://health365.example/pages/dashboard.html',
    runScripts: 'outside-only'
  });
  try {
    dom.window.eval(read('assets/js/core/preferences.js'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    assert.equal(dom.window.document.querySelectorAll('header a[href="preferencias.html"]').length, 1);
  } finally { dom.window.close(); }
});

test('todas as rotas HTML carregam o ponto único de aparência e as configurações expõem a reversão', () => {
  for (const file of readdirSync('pages').filter(name => name.endsWith('.html'))) {
    assert.match(read(`pages/${file}`), /assets\/js\/core\/preferences\.js/, file);
  }
  const settings = new JSDOM(read('pages/preferencias.html'));
  try {
    const toggle = settings.window.document.getElementById('visual-refresh-toggle');
    assert.equal(toggle?.getAttribute('role'), 'switch');
    assert.match(settings.window.document.getElementById('visual-refresh-status').textContent, /salva somente neste dispositivo/);
  } finally { settings.window.close(); }
});
