(function () {
    if (!window.supabase) {
        throw new Error('Supabase JS não foi carregado.');
    }

    const config = window.HEALTH365_CONFIG;
    if (!config?.supabaseUrl || !config?.supabasepublishablekey) {
        throw new Error('Configuração do Supabase ausente.');
    }

    window.supabaseClient = window.supabaseClient || window.supabase.createClient(
        config.supabaseUrl,
        config.supabasepublishablekey,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );

    window.Health365Recovery = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';
    const privatePages = ['dashboard.html', 'sono.html', 'perfil.html', 'historico.html', 'relatorios.html', 'atividade.html', 'treinos.html', 'treino-editar.html', 'treinos-arquivos.html', 'alimentacao.html', 'onboarding.html', 'prisma.html', 'relogio.html', 'conta.html', 'configuracoes-prisma.html'];
    // Cloudflare Pages redireciona .html para a mesma rota sem extensão.
    const route = window.location.pathname.split('/').pop().replace(/\.html$/, '') + '.html';
    const privatePage = privatePages.includes(route);
    let sessionUserId = null;
    let authRevision = 0;
    let lastAuthEvent = '';
    window.supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') { authRevision++;lastAuthEvent=event; }
        if (privatePage && (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && sessionUserId && sessionUserId !== session?.user?.id))) {
            window.dispatchEvent(new CustomEvent('health365:account-cleared'));
            window.location.replace('landing.html');
        }
        if (session?.user?.id) sessionUserId = session.user.id;
        if (event === 'PASSWORD_RECOVERY') {
            window.Health365Recovery = true;
            if (route !== 'nova-senha.html') window.location.replace('nova-senha.html');
        }
    });
    window.addEventListener('pageshow', event => {
        if (privatePage && event.persisted) window.location.reload();
    });

    window.Health365Auth = {
        async needsMfa() {
            // A autorização efetiva também é imposta pelo SQL 14; isto é navegação.
            const mfa=window.supabaseClient.auth.mfa;
            if(!mfa?.getAuthenticatorAssuranceLevel)return false;
            const {data,error}=await mfa.getAuthenticatorAssuranceLevel();
            if(error)throw error;
            return data?.nextLevel==='aal2' && data.currentLevel!=='aal2';
        },
        async gateMfa() {
            if(await this.needsMfa()) {window.location.replace('conta.html#verificar');return true;}
            return false;
        },
        async currentUser() {
            const revision = authRevision;
            const { data, error } = await window.supabaseClient.auth.getUser();
            if (revision !== authRevision) {
                if(lastAuthEvent==='SIGNED_OUT'&&!data?.user)return null;
                throw new Error('A sessão mudou durante a verificação.');
            }
            if (error && ['session_not_found','user_not_found','refresh_token_not_found','refresh_token_already_used'].includes(error.code)) {
                // Resposta explícita do Auth, nunca falha de rede. O SDK remove
                // a sessão ausente; não revogar aqui o login de outra conta.
                window.dispatchEvent(new CustomEvent('health365:account-cleared'));
                if (privatePage) window.location.replace('landing.html');
                return null;
            }
            if (error && error.name !== 'AuthSessionMissingError') throw error;
            return data?.user || null;
        },

        async profile(userId) {
            const { data, error } = await window.supabaseClient.from('profiles')
                .select('*').eq('id', userId).maybeSingle();
            if (error) throw error;
            return data;
        },

        async requireProfile() {
            const user = await this.requireUser();
            if (!user) return null;
            const profile = await this.profile(user.id);
            if (!profile?.perfil_completo) {
                window.location.replace('onboarding.html');
                return null;
            }
            return { user, profile };
        },

        async requireUser(options = {}) {
            const user = await this.currentUser();
            if (!user) {
                window.location.replace('landing.html');
                return null;
            }

            if(route!=='conta.html' && await this.gateMfa())return null;

            if (options.requireCompleteProfile) {
                const { data: profile, error } = await window.supabaseClient
                    .from('profiles')
                    .select('perfil_completo')
                    .eq('id', user.id)
                    .maybeSingle();

                if (error) throw error;
                if (!profile?.perfil_completo) {
                    window.location.replace('onboarding.html');
                    return null;
                }
            }

            return user;
        },

        async signOut() {
            await window.Health365Watch?.disconnectOnLogout();
            await window.Health365Engagement?.cancel();
            if (window.Capacitor?.isNativePlatform?.() && window.Health365LocalNotifications) {
                await window.Health365LocalNotifications.cancel({ notifications: [{ id: 36503 }] });
            }
            // Desvincular lembretes deste navegador antes de permitir troca de conta.
            if (window.Health365Push?.supported) await window.Health365Push.disable();
            const { error } = await window.supabaseClient.auth.signOut({ scope: 'local' });
            if (error) throw error;
            window.location.replace('landing.html');
        }
    };
    // Sair remotamente não emite SIGNED_OUT no outro navegador. Revalidar ao
    // retomar e a cada minuto enquanto visível; offline não significa logout.
    if (privatePage) {
        let checkingSession = false;
        const checkVisibleSession = async () => {
            if (checkingSession || document.visibilityState !== 'visible') return;
            checkingSession = true;
            let timeout;
            try {
                const user=await Promise.race([window.Health365Auth.currentUser(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Verificação indisponível.')),15000);})]);
                if (!user) {
                    window.dispatchEvent(new CustomEvent('health365:account-cleared'));
                    window.location.replace('landing.html');
                }
            } catch { /* Sem confirmação do Auth, preservar a sessão em falha de rede. */ }
            finally { clearTimeout(timeout);checkingSession = false; }
        };
        document.addEventListener('visibilitychange',checkVisibleSession);
        window.addEventListener('focus',checkVisibleSession);
        window.addEventListener('online',checkVisibleSession);
        const sessionCheckTimer=setInterval(checkVisibleSession,60000);
        window.addEventListener('pagehide',()=>clearInterval(sessionCheckTimer));
    }
    // Android only. The watch management route loads the same bundle explicitly.
    if (privatePage && route !== 'relogio.html' && window.androidBridge) {
        const watchScript = document.createElement('script');
        watchScript.src = '../assets/js/mobile/watch-bridge.js';
        watchScript.defer = true;
        document.head.appendChild(watchScript);
    }
})();
