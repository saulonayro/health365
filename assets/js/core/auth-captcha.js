(function () {
    const siteKey = String(window.HEALTH365_CONFIG?.turnstileSiteKey || '').trim();
    let widgetId = null;
    let responseToken = '';
    let loadPromise = null;
    let mountPromise = null;
    let setupNotice = null;
    let retryButton = null;
    const verifiedHandlers = new Set();
    const notice = message => {
        if (!setupNotice) return;
        setupNotice.hidden = !message;
        setupNotice.textContent = message;
    };

    function loadTurnstile() {
        if (window.turnstile) return Promise.resolve();
        if (loadPromise) return loadPromise;

        loadPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            script.async = true;
            script.defer = true;
            script.onload = resolve;
            script.onerror = () => reject(new Error('Não foi possível carregar a verificação de segurança. Verifique sua conexão e tente novamente.'));
            document.head.appendChild(script);
        });
        return loadPromise;
    }

    window.Health365Captcha = Object.freeze({
        get enabled() { return Boolean(siteKey); },
        get hasToken() { return Boolean(responseToken); },
        onVerified(handler) {
            if (typeof handler !== 'function') return () => {};
            verifiedHandlers.add(handler);
            if (responseToken) handler(responseToken);
            return () => verifiedHandlers.delete(handler);
        },
        mount(containerId) {
            const container = document.getElementById(containerId);
            setupNotice = document.getElementById(`${containerId}Status`);
            if (!siteKey) {
                if (container) container.hidden = true;
                if (setupNotice) {
                    setupNotice.hidden = false;
                    setupNotice.textContent = 'CAPTCHA ainda não ativado: falta configurar a chave pública do Turnstile e habilitar a proteção no Supabase.';
                }
                return Promise.resolve(false);
            }
            if (mountPromise) return mountPromise;

            mountPromise = (async () => {
                if (!container) throw new Error('Área da verificação de segurança não encontrada.');
                container.hidden = false;
                notice('');
                await loadTurnstile();
                if (setupNotice?.after) {
                    retryButton = document.createElement('button');
                    retryButton.type = 'button';
                    retryButton.className = 'auth-captcha-retry';
                    retryButton.textContent = 'Tentar verificação novamente';
                    retryButton.hidden = true;
                    retryButton.addEventListener('click', () => {
                        retryButton.hidden = true;
                        notice('');
                        window.turnstile.reset(widgetId);
                    });
                    setupNotice.after(retryButton);
                }
                // O widget mantém seu tamanho inicial: removê-lo ao redimensionar
                // invalida a resposta e reinicia um desafio em andamento.
                widgetId = window.turnstile.render(container, {
                    sitekey: siteKey,
                    size: container.clientWidth >= 300 ? 'normal' : 'compact',
                    retry: 'never',
                    callback(token) {
                        responseToken = token;
                        if (retryButton) retryButton.hidden = true;
                        notice('Verificação concluída. Você pode continuar.');
                        verifiedHandlers.forEach(handler => handler(token));
                    },
                    'expired-callback'() {
                        responseToken = '';
                        notice('A verificação expirou. Faça novamente para continuar.');
                        if (retryButton) retryButton.hidden = false;
                        verifiedHandlers.forEach(handler => handler(''));
                    },
                    'timeout-callback'() {
                        responseToken = '';
                        notice('A verificação demorou demais. Tente novamente.');
                        if (retryButton) retryButton.hidden = false;
                        verifiedHandlers.forEach(handler => handler(''));
                    },
                    'error-callback'(code) {
                        responseToken = '';
                        const detail = /^\d{6}$/.test(String(code)) ? ` (código ${code})` : '';
                        notice(`Não foi possível concluir a verificação${detail}. Tente novamente.`);
                        if (retryButton) retryButton.hidden = false;
                        verifiedHandlers.forEach(handler => handler(''));
                        return true;
                    }
                });
                return true;
            })();
            return mountPromise;
        },
        async token() {
            if (!siteKey) return null;
            if (mountPromise) await mountPromise;
            if (widgetId === null || !responseToken) throw new Error('Conclua a verificação de segurança antes de continuar.');
            return responseToken;
        },
        async reset() {
            responseToken = '';
            notice('');
            if (retryButton) retryButton.hidden = true;
            verifiedHandlers.forEach(handler => handler(''));
            if (widgetId !== null && window.turnstile?.reset) window.turnstile.reset(widgetId);
        }
    });
})();
