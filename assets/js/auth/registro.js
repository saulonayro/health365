const form = document.getElementById("formRegistro");
Health365Captcha.mount('signupCaptcha').catch(error => notifications.error(error.message, 'Verificação de segurança'));

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.querySelector('button').disabled || !form.reportValidity()) return;

    const nome = document.getElementById("nome").value.trim();
    const email = document.getElementById("email").value.trim();
    const senha = document.getElementById("senha").value;
    const confirmar = document.getElementById("confirmar").value;

    if (senha !== confirmar) {
        if (window.notifications) {
            notifications.warning('As senhas não coincidem!');
        } else {
            alert("As senhas não coincidem!");
        }
        return;
    }

    if (senha.length < 8) {
        if (window.notifications) {
            notifications.warning('A senha deve ter pelo menos 8 caracteres!');
        } else {
            alert("A senha deve ter pelo menos 8 caracteres!");
        }
        return;
    }

    if (nome.length < 2 || nome.length > 120) {
        if (window.notifications) {
            notifications.warning('Informe um nome de 2 a 120 caracteres!');
        } else {
            alert("Por favor, informe seu nome!");
        }
        return;
    }

    const button = form.querySelector('button');
    const originalText = button.textContent;
    button.textContent = 'Criando conta...';
    button.disabled = true;

    try {
        const captchaToken = await Health365Captcha.token();
        const { data, error } = await supabaseClient.auth.signUp({
            email,
            password: senha,
            options: {
                ...(window.Capacitor?.isNativePlatform?.() ? {} : { emailRedirectTo: new URL('entrar.html', window.location.href).href }),
                data: {
                    nome: nome
                },
                ...(captchaToken ? { captchaToken } : {})
            }
        });

        if (error) {
            console.error('Erro detalhado:', error);
            throw error;
        }

        if (data.session) {
            notifications.success('Conta criada com sucesso! Complete seu perfil.');
            window.location.href = 'onboarding.html';
        } else {
            notifications.success('Se o cadastro foi aceito, você receberá um e-mail de confirmação. Confira sua caixa de entrada.');
            setTimeout(() => window.location.href = 'entrar.html', 900);
        }

    } catch (error) {
        let mensagemErro = "Erro ao registrar: " + error.message;
        
        if (error.message.includes('User already registered')) {
            mensagemErro = "Este email já está cadastrado. Tente fazer login ou use outro email.";
        } else if (error.message.includes('Invalid email')) {
            mensagemErro = "Por favor, insira um email válido.";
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
