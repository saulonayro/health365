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
    const privatePages = ['dashboard.html', 'sono.html', 'perfil.html', 'historico.html', 'relatorios.html', 'atividade.html', 'treinos.html', 'treino-editar.html', 'treinos-arquivos.html', 'alimentacao.html', 'onboarding.html', 'prisma.html'];
    // Cloudflare Pages redireciona .html para a mesma rota sem extensão.
    const route = window.location.pathname.split('/').pop().replace(/\.html$/, '') + '.html';
    const privatePage = privatePages.includes(route);
    let sessionUserId = null;
    window.supabaseClient.auth.onAuthStateChange((event, session) => {
        if (privatePage && (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && sessionUserId && sessionUserId !== session?.user?.id))) {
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
        async currentUser() {
            const { data, error } = await window.supabaseClient.auth.getUser();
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

})();
