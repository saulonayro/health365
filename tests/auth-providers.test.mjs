import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash,webcrypto } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { harness,read } from './harness.mjs';

test('botão nativo ocupa só o espaço Android e mantém marca/estado após cancelamento',async()=>{
    const dom=new JSDOM(read('pages/entrar.html'),{url:'https://localhost/pages/entrar.html',runScripts:'outside-only'}),w=dom.window;
    try{
        let cancel,logins=0,exchanges=0,verified;
        Object.defineProperty(w,'crypto',{value:webcrypto});w.TextEncoder=TextEncoder;
        w.HEALTH365_CONFIG={googleClientId:'fixture-not-real'};w.Capacitor={isNativePlatform:()=>true};
        w.Health365Captcha={enabled:true,hasToken:true,onVerified:fn=>{verified=fn;fn('fixture');},reset:async()=>verified('')};
        w.Health365NativeGoogle={initialize:async()=>{},login:async()=>{logins++;await new Promise((resolve,reject)=>{cancel=()=>reject({code:'USER_CANCELLED'});});}};
        w.supabaseClient={auth:{signInWithIdToken:async()=>{exchanges++;return {error:null};}}};
        w.eval(read('assets/js/auth/google-login.js'));
        const button=w.document.querySelector('[data-google-native-button]');
        assert.equal(w.document.querySelector('[data-google-web-button]').hidden,true);assert.equal(button.hidden,false);
        button.click();for(let i=0;i<30&&!cancel;i++)await new Promise(resolve=>setImmediate(resolve));
        assert.equal(button.disabled,true);assert.equal(button.textContent,'Conectando…');button.click();assert.equal(logins,1);
        cancel();for(let i=0;i<15;i++)await new Promise(resolve=>setImmediate(resolve));
        assert.equal(button.textContent,'Continuar com Google');assert.equal(button.disabled,false);assert.equal(button.hidden,true);assert.equal(exchanges,0);
        assert.match(read('assets/css/auth-fields.css'),/google-g\.png/);
        assert.match(read('assets/css/auth-fields.css'),/\[data-google-web-button\]\[hidden\]\s*\{\s*display:none/);
    }finally{w.close();}
});

function addCaptcha(h, token = 'turnstile-test-token') {
    let resetCount = 0;
    h.context.Health365Captcha = {
        mount: async () => true,
        enabled: true,
        token: async () => token,
        reset: async () => { resetCount += 1; }
    };
    return () => resetCount;
}

test('CAPTCHA usa tamanho compacto abaixo de 300px e normal quando cabe', async () => {
    for (const [width, size] of [[220, 'compact'], [299, 'compact'], [300, 'normal'], [370, 'normal']]) {
        const h = harness('entrar');
        h.elements.get('loginCaptcha').clientWidth = width;
        h.context.turnstile = { render(container, options) {
            assert.equal(options.size, size, `Área disponível: ${width}px`);
            return 'widget';
        } };
        h.load('assets/js/core/auth-captcha.js');
        await h.context.Health365Captcha.mount('loginCaptcha');
    }
});

test('CAPTCHA se adapta à mudança de largura e invalida o token do widget removido', async () => {
    const h = harness('entrar');
    const container = h.elements.get('loginCaptcha');
    container.clientWidth = 370;
    let resize, removed, oldCallback;
    const sizes = [], tokens = [];
    h.context.ResizeObserver = class {
        constructor(callback) { resize = callback; }
        observe(target) { assert.equal(target, container); }
    };
    h.context.turnstile = {
        render(target, options) { sizes.push(options.size); oldCallback ||= options.callback; return `widget-${sizes.length}`; },
        remove(id) { removed = id; }
    };
    h.load('assets/js/core/auth-captcha.js');
    h.context.Health365Captcha.onVerified(token => tokens.push(token));
    await h.context.Health365Captcha.mount('loginCaptcha');
    oldCallback('valid-token');
    container.clientWidth = 250;
    assert.equal(typeof resize, 'function');
    resize();
    assert.deepEqual(sizes, ['normal', 'compact']);
    assert.equal(removed, 'widget-1');
    assert.equal(tokens.at(-1), '');
    oldCallback('stale-token');
    assert.equal(h.context.Health365Captcha.hasToken, false);
    await assert.rejects(h.context.Health365Captcha.token(), /verificação de segurança/i);
    resize();
    assert.equal(sizes.length, 2, 'Não deve remontar sem mudar de tamanho');
});

test('botão Google mede a área visível e acompanha a largura sem reiniciar o nonce', async () => {
    const h = harness('entrar');
    const container = h.elements.get('loginGoogleButton');
    Object.defineProperty(container, 'clientWidth', { get: () => container.hidden ? 0 : width });
    let width = 250, resize, verified, initCount = 0;
    const widths = [];
    h.context.ResizeObserver = class {
        constructor(callback) { resize = callback; }
        observe(target) { assert.equal(target, container); }
    };
    h.context.Health365Captcha = { enabled: true, hasToken: true, onVerified(fn) { verified = fn; fn('token'); } };
    h.context.document.querySelectorAll = () => [container];
    h.context.google = { accounts: { id: {
        initialize() { initCount += 1; },
        renderButton(target, options) { assert.equal(options.shape,'rectangular');widths.push(options.width); }
    } } };
    h.load('assets/js/auth/google-login.js');
    for (let attempt = 0; attempt < 20 && !widths.length; attempt += 1) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(container.hidden, false);
    assert.ok(widths[0] <= 250, 'Não usar 320px de fallback para um container oculto');
    assert.equal(typeof resize, 'function');
    width = 220;
    resize();
    assert.ok(widths.at(-1) <= 220);
    width = 370;
    resize();
    assert.ok(widths.at(-1) > 300);
    assert.equal(initCount, 1);
    const count = widths.length;
    resize();
    assert.equal(widths.length, count);
    h.context.Health365Captcha.hasToken = false;
    verified('');
    resize();
    assert.equal(container.hidden, true);
    assert.equal(widths.length, count);
});

test('Google não reaparece se o CAPTCHA expirar durante o carregamento do SDK', async () => {
    const h = harness('entrar');
    const container = h.elements.get('loginGoogleButton');
    let verified, script;
    let renderCount = 0;
    const crypto = h.context.crypto;
    let nonceFinished;
    const nonceReady = new Promise(resolve => { nonceFinished = resolve; });
    h.context.crypto = {
        getRandomValues: crypto.getRandomValues.bind(crypto),
        subtle: { async digest(...args) {
            const hash = await crypto.subtle.digest(...args);
            nonceFinished();
            return hash;
        } }
    };
    h.context.document.querySelectorAll = () => [container];
    h.context.document.head.appendChild = value => { script = value; };
    h.context.Health365Captcha = { enabled: true, hasToken: true, onVerified(fn) { verified = fn; fn('token'); } };
    h.load('assets/js/auth/google-login.js');
    assert.ok(script, 'O SDK deve estar aguardando a rede');
    h.context.Health365Captcha.hasToken = false;
    verified('');
    h.context.google = { accounts: { id: {
        initialize() {}, renderButton() { renderCount += 1; }
    } } };
    script.onload();
    // Aguarda o nonce criptográfico da implementação real.
    await nonceReady;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(container.hidden, true);
    assert.equal(renderCount, 0);
});

test('CAPTCHA Turnstile fornece token e pode ser reiniciado depois da tentativa', async () => {
    const h = harness('entrar');
    let resetId = null;
    h.context.HEALTH365_CONFIG = { ...h.context.HEALTH365_CONFIG, turnstileSiteKey: 'public-site-key' };
    h.context.turnstile = {
        render(container, options) {
            assert.equal(container.id, 'loginCaptcha');
            options.callback('verified-token');
            return 'widget-1';
        },
        reset(id) { resetId = id; }
    };
    h.load('assets/js/core/auth-captcha.js');
    await h.context.Health365Captcha.mount('loginCaptcha');
    assert.equal(h.context.Health365Captcha.enabled, true);
    assert.equal(await h.context.Health365Captcha.token(), 'verified-token');
    await h.context.Health365Captcha.reset();
    assert.equal(resetId, 'widget-1');
    await assert.rejects(h.context.Health365Captcha.token(), /verificação de segurança/i);
});

test('CAPTCHA não se anuncia ativo quando ainda não há chave pública configurada', async () => {
    const h = harness('entrar');
    h.context.HEALTH365_CONFIG = { ...h.context.HEALTH365_CONFIG, turnstileSiteKey: '' };
    h.load('assets/js/core/auth-captcha.js');
    assert.equal(await h.context.Health365Captcha.mount('loginCaptcha'), false);
    assert.equal(h.elements.get('loginCaptcha').hidden, true);
    assert.equal(h.elements.get('loginCaptchaStatus').hidden, false);
    assert.match(h.elements.get('loginCaptchaStatus').textContent, /ainda não ativado/i);
});

test('login por senha encaminha o token CAPTCHA ao Supabase e reinicia o desafio', async () => {
    const h = harness('entrar');
    const resetCount = addCaptcha(h);
    let credentials;
    h.client.auth.signInWithPassword = async value => {
        credentials = value;
        return { data: { user: { id: 'user-a', email: 'fixture@example.invalid' } }, error: null };
    };
    h.elements.get('emailLogin').value = 'fixture@example.invalid';
    h.elements.get('senhaLogin').value = 'password123';
    h.load('assets/js/auth/entrar.js');
    const form = h.elements.get('formEntrar');
    await form.events.get('submit')({ preventDefault() {}, currentTarget: form });
    assert.equal(credentials.options.captchaToken, 'turnstile-test-token');
    assert.equal(resetCount(), 1);
});

test('cadastro envia token CAPTCHA no contrato aceito pelo Supabase Auth', async () => {
    const h = harness('registro');
    const resetCount = addCaptcha(h);
    let credentials;
    h.client.auth.signUp = async value => {
        credentials = value;
        return { data: { session: null }, error: null };
    };
    h.elements.get('nome').value = 'Pessoa Teste';
    h.elements.get('email').value = 'fixture@example.invalid';
    h.elements.get('senha').value = 'password123';
    h.elements.get('confirmar').value = 'password123';
    h.context.setTimeout = () => 1;
    h.load('assets/js/auth/registro.js');
    const form = h.elements.get('formRegistro');
    await form.events.get('submit')({ preventDefault() {}, currentTarget: form });
    assert.equal(credentials.options.captchaToken, 'turnstile-test-token');
    assert.equal(resetCount(), 1);
});

test('recuperação envia token CAPTCHA junto ao redirect e reinicia o desafio', async () => {
    const h = harness('recuperar-senha');
    const resetCount = addCaptcha(h);
    let mounted;
    h.context.Health365Captcha.mount = async id => { mounted = id; return true; };
    let email, options;
    h.client.auth.resetPasswordForEmail = async (address, value) => {
        email = address;
        options = value;
        return { error: null };
    };
    h.elements.get('emailRecuperacao').value = 'fixture@example.invalid';
    h.load('assets/js/auth/recuperar-senha.js');
    assert.equal(mounted, 'recoveryCaptcha', 'A verificação deve iniciar antes de enviar o formulário');
    const form = h.elements.get('formRecuperarSenha');
    await form.events.get('submit')({ preventDefault() {}, currentTarget: form });
    assert.equal(email, 'fixture@example.invalid');
    assert.equal(options.captchaToken, 'turnstile-test-token');
    assert.match(options.redirectTo, /nova-senha\.html$/);
    assert.equal(resetCount(), 1);
});

test('login Google exige CAPTCHA e Client ID configurados', () => {
    const h = harness('entrar');
    h.context.HEALTH365_CONFIG = { ...h.context.HEALTH365_CONFIG, googleClientId: '' };
    const container = h.elements.get('loginGoogleButton');
    h.context.document.querySelectorAll = selector => selector === '[data-google-sign-in]' ? [container] : [];
    h.load('assets/js/auth/google-login.js');
    assert.equal(container.hidden, true);
    assert.match(h.elements.get('googleAuthStatus').textContent, /Client ID.*Turnstile/i);
});

test('Google ID token é trocado no Supabase somente com CAPTCHA e nonce', async () => {
    const h = harness('entrar', query => ({
        data: query.table === 'profiles' ? { perfil_completo: true } : null,
        error: null
    }));
    const container = h.elements.get('loginGoogleButton');
    const status = h.elements.get('googleAuthStatus');
    h.context.HEALTH365_CONFIG = {
        ...h.context.HEALTH365_CONFIG,
        googleClientId: 'health365.apps.googleusercontent.com',
        turnstileSiteKey: 'turnstile-public-key'
    };
    h.context.Health365Captcha = {
        enabled: true,
        hasToken: true,
        onVerified(handler) { handler('turnstile-token'); },
        token: async () => 'turnstile-token',
        reset: async () => {}
    };
    h.context.document.querySelectorAll = selector => selector === '[data-google-sign-in]' ? [container] : [];
    let googleCallback, initOptions, buttonOptions, exchange;
    const webButton = container.querySelector('[data-google-web-button]');
    h.context.google = { accounts: { id: {
        initialize(options) { initOptions = options; googleCallback = options.callback; },
        renderButton(target, options) { assert.equal(target, webButton); buttonOptions = options; }
    } } };
    h.client.auth.signInWithIdToken = async value => { exchange = value; return { error: null }; };
    h.load('assets/js/auth/google-login.js');
    for (let attempt = 0; attempt < 20 && !googleCallback; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.equal(container.hidden, false, status.textContent);
    assert.equal(initOptions.client_id, 'health365.apps.googleusercontent.com');
    assert.equal(initOptions.use_fedcm_for_prompt, true);
    assert.equal(buttonOptions.locale, 'pt-BR');
    await googleCallback({ credential: 'google-id-token' });
    assert.equal(exchange.provider, 'google');
    assert.equal(exchange.token, 'google-id-token');
    assert.equal(exchange.captchaToken, 'turnstile-token');
    assert.ok(exchange.nonce);
    assert.equal(initOptions.nonce, createHash('sha256').update(exchange.nonce).digest('hex'));
    assert.equal(h.context.location.href, 'dashboard.html');
    assert.equal(status.textContent, 'Verificação concluída. Agora, continue com sua conta Google.');
});

test('login Google nativo exige configuração e CAPTCHA, valida nonce e troca ID token no Supabase', async () => {
    const h = harness('entrar', query => ({
        data: query.table === 'profiles' ? { perfil_completo: true } : null,
        error: null
    }));
    const container = h.elements.get('loginGoogleButton');
    const status = h.elements.get('googleAuthStatus');
    const nativeButton = {
        hidden: true, disabled: false, textContent: 'Continuar com Google', events: new Map(),
        addEventListener(name, fn) { this.events.set(name, fn); }
    };
    container.querySelector = selector => selector === '[data-google-native-button]' ? nativeButton : container;
    h.context.HEALTH365_CONFIG = {
        ...h.context.HEALTH365_CONFIG,
        googleClientId: 'health365.apps.googleusercontent.com',
        turnstileSiteKey: 'turnstile-public-key'
    };
    let verified, initOptions, loginOptions, exchange;
    h.context.Health365Captcha = {
        enabled: true, hasToken: true,
        onVerified(handler) { verified = handler; handler('turnstile-token'); },
        token: async () => 'turnstile-token', reset: async () => {}
    };
    h.context.Health365NativeGoogle = {
        async initialize(options) { initOptions = options; },
        async login(options) {
            loginOptions = options;
            return { provider: 'google', result: { idToken: 'google-native-id-token' } };
        }
    };
    h.context.Capacitor = { isNativePlatform: () => true };
    h.client.auth.signInWithIdToken = async value => { exchange = value; return { error: null }; };
    h.context.document.querySelectorAll = selector => selector === '[data-google-sign-in]' ? [container] : [];
    h.load('assets/js/auth/google-login.js');
    assert.equal(container.hidden, false);
    assert.equal(nativeButton.hidden, false);
    assert.equal(status.textContent, 'Verificação concluída. Continue com sua conta Google.');
    await nativeButton.events.get('click')();
    assert.equal(initOptions.google.webClientId, 'health365.apps.googleusercontent.com');
    assert.equal(initOptions.google.mode, 'online');
    assert.equal(loginOptions.provider, 'google');
    assert.equal(loginOptions.options.scopes.join(','), 'email,profile');
    assert.equal(loginOptions.options.filterByAuthorizedAccounts, false);
    assert.ok(exchange.nonce);
    assert.equal(loginOptions.options.nonce, createHash('sha256').update(exchange.nonce).digest('hex'));
    assert.equal(exchange.provider, 'google');
    assert.equal(exchange.token, 'google-native-id-token');
    assert.equal(exchange.captchaToken, 'turnstile-token');
    assert.equal(h.context.location.href, 'dashboard.html');
    verified('');
    assert.equal(nativeButton.hidden, true);
});
