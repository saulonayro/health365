(function () {
    const containers = document.querySelectorAll('[data-google-sign-in]');
    const clientId = String(window.HEALTH365_CONFIG?.googleClientId || '').trim();
    const nativeApp = Boolean(window.Capacitor?.isNativePlatform?.());
    let googleLoadPromise = null;
    let nativeInitPromise = null;

    function loadGoogleIdentity() {
        if (window.google?.accounts?.id) return Promise.resolve();
        if (googleLoadPromise) return googleLoadPromise;
        googleLoadPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            script.onload = () => window.google?.accounts?.id
                ? resolve()
                : reject(new Error('O serviço de login Google não ficou disponível.'));
            script.onerror = () => reject(new Error('Não foi possível carregar o serviço de login Google.'));
            document.head.appendChild(script);
        });
        return googleLoadPromise;
    }

    function createNonce() {
        if (!window.crypto?.getRandomValues || !window.crypto?.subtle) {
            throw new Error('O login Google exige uma origem segura (HTTPS ou localhost).');
        }
        const nonce = btoa(String.fromCharCode(...window.crypto.getRandomValues(new Uint8Array(32))));
        const bytes = new TextEncoder().encode(nonce);
        return window.crypto.subtle.digest('SHA-256', bytes).then(hash =>
            [nonce, [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('')]
        );
    }

    async function ensureNativeGoogle() {
        const nativeGoogle = window.Health365NativeGoogle;
        if (!nativeGoogle?.initialize || !nativeGoogle?.login) {
            throw new Error('O login Google nativo não foi incluído neste APK. Gere novamente o pacote Android.');
        }
        if (!nativeInitPromise) {
            nativeInitPromise = nativeGoogle.initialize({
                google: { webClientId: clientId, mode: 'online' }
            }).catch(error => {
                nativeInitPromise = null;
                throw error;
            });
        }
        await nativeInitPromise;
        return nativeGoogle;
    }

    async function completeGoogleLogin(idToken, nonce) {
        if (!idToken) throw new Error('O Google não retornou uma credencial válida.');
        const captchaToken = await window.Health365Captcha.token();
        const { error } = await supabaseClient.auth.signInWithIdToken({
            provider: 'google', token: idToken, nonce, captchaToken
        });
        if (error) throw error;

        const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
        if (userError || !user) throw userError || new Error('Login aceito, mas a sessão não foi carregada.');
        if(await window.Health365Auth?.gateMfa?.())return;
        const { data: profile, error: profileError } = await supabaseClient
            .from('profiles').select('perfil_completo').eq('id', user.id).maybeSingle();
        if (profileError) throw new Error('Login aceito, mas não foi possível carregar o perfil: ' + profileError.message);
        window.location.href = profile?.perfil_completo ? 'dashboard.html' : 'onboarding.html';
    }

    for (const container of containers) {
        const status = document.getElementById(container.dataset.statusId || 'googleAuthStatus');
        const nativeButton = container.querySelector('[data-google-native-button]');
        const webButton = container.querySelector('[data-google-web-button]') || container;

        if (!clientId || !window.Health365Captcha?.enabled) {
            container.hidden = true;
            if (status) status.textContent = 'Login Google ainda não ativado: configure o Client ID do Google e o Turnstile antes de usar.';
            continue;
        }

        if (nativeApp) {
            if (webButton !== container) webButton.hidden = true;
            container.hidden = true;
            if (status) status.textContent = 'Conclua a verificação de segurança para liberar o login Google.';
            window.Health365Captcha.onVerified(token => {
                const ready = Boolean(token);
                container.hidden = !ready;
                if (nativeButton) nativeButton.hidden = !ready;
                if (status) status.textContent = ready
                    ? 'Verificação concluída. Continue com sua conta Google.'
                    : 'Conclua a verificação para liberar o login Google.';
            });
            nativeButton?.addEventListener('click', async () => {
                if (nativeButton.disabled) return;
                nativeButton.disabled = true;
                const originalText = nativeButton.textContent;
                nativeButton.textContent = 'Conectando…';
                try {
                    const [nonce, hashedNonce] = await createNonce();
                    const nativeGoogle = await ensureNativeGoogle();
                    const response = await nativeGoogle.login({
                        provider: 'google',
                        options: {
                            scopes: ['email', 'profile'],
                            nonce: hashedNonce,
                            style: 'standard',
                            filterByAuthorizedAccounts: false
                        }
                    });
                    await completeGoogleLogin(response?.result?.idToken, nonce);
                } catch (error) {
                    if (error?.code === 'USER_CANCELLED') {
                        if (status) status.textContent = 'Login Google cancelado.';
                    } else if (window.notifications) {
                        window.notifications.error(error.message || 'Não foi possível entrar com o Google.');
                    } else if (status) {
                        status.textContent = error.message || 'Não foi possível entrar com o Google.';
                    }
                    await window.Health365Captcha.reset();
                } finally {
                    nativeButton.textContent = originalText;
                    nativeButton.disabled = false;
                }
            });
            continue;
        }

        container.hidden = true;
        let renderInProgress = false;
        let rendered = false;
        let renderedWidth = 0;

        function resizeGoogleButton() {
            if (container.hidden || !window.Health365Captcha.hasToken || !window.google?.accounts?.id) return;
            // O iframe Google reserva 20px além da largura do botão.
            const availableWidth = container.clientWidth || container.parentElement?.clientWidth || 320;
            const width = Math.min(Math.max(Math.floor(availableWidth) - 20, 1), 400);
            if (width === renderedWidth) return;
            webButton.replaceChildren?.();
            window.google.accounts.id.renderButton(webButton, {
                type: width < 200 ? 'icon' : 'standard', theme: 'outline', size: 'large',
                text: 'continue_with', shape: 'rectangular',
                logo_alignment: 'left', locale: 'pt-BR', width
            });
            renderedWidth = width;
        }

        if (window.ResizeObserver) {
            new ResizeObserver(resizeGoogleButton).observe(container);
        } else {
            window.addEventListener('resize', resizeGoogleButton);
        }

        async function renderVerifiedGoogleButton() {
            if (renderInProgress || rendered || !window.Health365Captcha.hasToken) return;
            renderInProgress = true;
            if (status) status.textContent = 'Verificação concluída. Agora, continue com sua conta Google.';
            try {
                await loadGoogleIdentity();
                const [nonce, hashedNonce] = await createNonce();
                if (!window.Health365Captcha.hasToken) return;
                window.google.accounts.id.initialize({
                    client_id: clientId,
                    nonce: hashedNonce,
                    use_fedcm_for_prompt: true,
                    callback: async response => {
                        try {
                            await completeGoogleLogin(response?.credential, nonce);
                        } catch (error) {
                            if (window.notifications) window.notifications.error(error.message || 'Não foi possível entrar com o Google.');
                            else if (status) status.textContent = error.message || 'Não foi possível entrar com o Google.';
                            await window.Health365Captcha.reset();
                        }
                    }
                });
                container.hidden = false;
                resizeGoogleButton();
                rendered = true;
            } catch (error) {
                if (status) status.textContent = error.message || 'Não foi possível carregar o login Google.';
            } finally {
                renderInProgress = false;
            }
        }

        window.Health365Captcha.onVerified(token => {
            if (token) {
                renderVerifiedGoogleButton();
            } else {
                rendered = false;
                renderedWidth = 0;
                container.hidden = true;
                if (webButton !== container) webButton.replaceChildren?.();
                if (status) status.textContent = 'Conclua a verificação para liberar o login Google.';
            }
        });
    }
})();
