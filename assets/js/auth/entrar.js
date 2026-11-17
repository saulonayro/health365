const form = document.getElementById("formEntrar");
Health365Captcha.mount('loginCaptcha').catch(error => notifications.error(error.message, 'Verificação de segurança'));


async function checkExistingSession() {
    try {
        const user = await Health365Auth.currentUser();
        if (!user || window.Health365Recovery) return;
        if(await Health365Auth.gateMfa?.())return;
        const profile = await Health365Auth.profile(user.id);
        window.location.href = profile?.perfil_completo ? 'dashboard.html' : 'onboarding.html';
    } catch (error) {
        notifications.error(error.message, 'Não foi possível verificar sua sessão');
    }
}

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.querySelector('button[type="submit"]').disabled || !Health365AuthFields.validate(form)) return;

    const email = document.getElementById("emailLogin").value.trim();
    const senha = document.getElementById("senhaLogin").value;

    if (!email || !senha) return;

    const button = form.querySelector('button[type="submit"]');
    const originalText = button.textContent;
    button.textContent = 'Entrando...';
    Health365AuthFields.busy(form, true);
    Health365AuthFields.status(form, 'Entrando…');
    let authenticated = false;
    let navigating = false;

    try {
        const captchaToken = await Health365Captcha.token();
        // Defesa de interface; CAPTCHA e limite real continuam pertencendo ao Auth.
        if (typeof captchaToken !== 'string' || !captchaToken.trim()) {
            throw { code: 'captcha_required' };
        }
        const credentials = { email, password: senha, options: { captchaToken } };
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            ...credentials
        });

        if (error) {
            throw error;
        }
        if (!data?.user?.id) throw new Error('Authentication unavailable');
        authenticated = true;
        if(await Health365Auth.gateMfa?.()){navigating=true;return;}

        const { data: profile, error: profileError } = await supabaseClient
            .from('profiles')
            .select('perfil_completo, nome')
            .eq('id', data.user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        const nomeUsuario = profile?.nome || data.user.email;
        
        if (profile?.perfil_completo) {
        
            notifications.success(`Bem-vindo de volta, ${nomeUsuario}!`);
            navigating = true;
            window.location.href = "dashboard.html";
        } else {
           
            notifications.info(`Olá, ${nomeUsuario}! Vamos completar seu perfil.`);
            navigating = true;
            window.location.href = "onboarding.html";
        }

    } catch (error) {
        let mensagemErro = 'Não foi possível entrar. Verifique a conexão e a verificação de segurança e tente novamente.';
        
        const code = typeof error?.code === 'string' ? error.code : '';
        const message = typeof error?.message === 'string' ? error.message : '';
        if (authenticated) {
            mensagemErro = 'Seu acesso foi autenticado, mas não foi possível carregar o perfil. Recarregue a página para tentar novamente.';
        } else if (error?.status === 429 || code === 'over_request_rate_limit') {
            mensagemErro = 'Muitas tentativas de acesso nesta conexão. Aguarde alguns minutos antes de tentar novamente.';
        } else if (code === 'captcha_required' || code === 'captcha_failed' || /captcha/i.test(message)) {
            mensagemErro = 'Conclua novamente a verificação de segurança antes de tentar entrar.';
        } else if (code === 'invalid_credentials' || code === 'user_not_found' || message.includes('Invalid login credentials') || message.includes('User not found')) {
            mensagemErro = "Email ou senha incorretos. Tente novamente.";
        } else if (code === 'email_not_confirmed' || message.includes('Email not confirmed')) {
            mensagemErro = "Email não confirmado. Verifique sua caixa de entrada.";
        }
   
        Health365AuthFields.status(form, mensagemErro);
        
    } finally {
        try { await Health365AuthFields.request(() => Health365Captcha.reset()); } catch { /* Nova tentativa exige novo desafio; não prender o submit. */ }
        if (!navigating) {
            button.textContent = originalText;
            Health365AuthFields.busy(form, false);
        }
    }
});

document.addEventListener('DOMContentLoaded', checkExistingSession);
