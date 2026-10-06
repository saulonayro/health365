const form = document.getElementById("formEntrar");
Health365Captcha.mount('loginCaptcha').catch(error => notifications.error(error.message, 'Verificação de segurança'));


async function checkExistingSession() {
    try {
        const user = await Health365Auth.currentUser();
        if (!user || window.Health365Recovery) return;
        const profile = await Health365Auth.profile(user.id);
        window.location.href = profile?.perfil_completo ? 'dashboard.html' : 'onboarding.html';
    } catch (error) {
        notifications.error(error.message, 'Não foi possível verificar sua sessão');
    }
}

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.querySelector('button').disabled || !form.reportValidity()) return;

    const email = document.getElementById("emailLogin").value.trim();
    const senha = document.getElementById("senhaLogin").value;

    if (!email || !senha) {
        if (window.notifications) {
            notifications.warning('Por favor, preencha todos os campos.');
        } else {
            alert("Por favor, preencha todos os campos.");
        }
        return;
    }

    const button = form.querySelector('button');
    const originalText = button.textContent;
    button.textContent = 'Entrando...';
    button.disabled = true;

    try {
        const captchaToken = await Health365Captcha.token();
        const credentials = { email, password: senha };
        if (captchaToken) credentials.options = { captchaToken };
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            ...credentials
        });

        if (error) {
            console.error('Erro no login:', error);
            throw error;
        }

        const { data: profile, error: profileError } = await supabaseClient
            .from('profiles')
            .select('perfil_completo, nome')
            .eq('id', data.user.id)
            .maybeSingle();

        if (profileError) throw new Error('Login realizado, mas não foi possível carregar seu perfil: ' + profileError.message);

        const nomeUsuario = profile?.nome || data.user.email;
        
        if (profile?.perfil_completo) {
        
            if (window.notifications) {
                notifications.success(`Bem-vindo de volta, ${nomeUsuario}!`);
            } else {
                alert(`Bem-vindo de volta, ${nomeUsuario}!`);
            }
            window.location.href = "dashboard.html";
        } else {
           
            if (window.notifications) {
                notifications.info(`Olá, ${nomeUsuario}! Vamos completar seu perfil.`);
            } else {
                alert(`Olá, ${nomeUsuario}! Vamos completar seu perfil.`);
            }
            window.location.href = "onboarding.html";
        }

    } catch (error) {
        let mensagemErro = "Erro ao entrar: " + error.message;
        
        if (error.message.includes('Invalid login credentials')) {
            mensagemErro = "Email ou senha incorretos. Tente novamente.";
        } else if (error.message.includes('Email not confirmed')) {
            mensagemErro = "Email não confirmado. Verifique sua caixa de entrada.";
        } else if (error.message.includes('User not found')) {
            mensagemErro = "Usuário não encontrado. Verifique o email ou crie uma conta.";
        }
   
        if (window.notifications) {
            notifications.error(mensagemErro);
        } else {
            alert(mensagemErro);
        }
        
        button.textContent = originalText;
        button.disabled = false;
    } finally {
        await Health365Captcha.reset();
    }
});

document.addEventListener('DOMContentLoaded', checkExistingSession);
