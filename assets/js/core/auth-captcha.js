(function () {
    const siteKey = String(window.HEALTH365_CONFIG?.turnstileSiteKey || '').trim();
    let widgetId = null;
    let responseToken = '';
    let loadPromise = null;
    let mountPromise = null;
    const verifiedHandlers = new Set();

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
            const setupNotice = document.getElementById(`${containerId}Status`);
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
                if (setupNotice) setupNotice.hidden = true;
                await loadTurnstile();
                let currentSize = null;
                let generation = 0;
                function renderForAvailableWidth() {
                    const width = container.clientWidth;
                    const size = width >= 300 ? 'normal' : 'compact';
                    if (size === currentSize) return;
                    currentSize = size;
                    const version = ++generation;
                    if (widgetId !== null) {
                        responseToken = '';
                        verifiedHandlers.forEach(handler => handler(''));
                        window.turnstile.remove(widgetId);
                    }
                    widgetId = window.turnstile.render(container, {
                        sitekey: siteKey,
                        size,
                        callback(token) {
                            if (version !== generation) return;
                            responseToken = token;
                            verifiedHandlers.forEach(handler => handler(token));
                        },
                        'expired-callback'() {
                            if (version !== generation) return;
                            responseToken = '';
                            verifiedHandlers.forEach(handler => handler(''));
                        },
                        'error-callback'() {
                            if (version !== generation) return;
                            responseToken = '';
                            verifiedHandlers.forEach(handler => handler(''));
                        }
                    });
                }
                renderForAvailableWidth();
                if (window.ResizeObserver) {
                    new ResizeObserver(renderForAvailableWidth).observe(container);
                } else {
                    window.addEventListener('resize', renderForAvailableWidth);
                }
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
            verifiedHandlers.forEach(handler => handler(''));
            if (widgetId !== null && window.turnstile?.reset) window.turnstile.reset(widgetId);
        }
    });
})();
