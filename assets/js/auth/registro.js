const form = document.getElementById("formRegistro");
Health365Captcha.mount('signupCaptcha').catch(error => notifications.error(error.message, 'Verificação de segurança'));

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.querySelector('button[type="submit"]').disabled || !Health365AuthFields.validate(form)) return;

    const nome = document.getElementById("nome").value.trim();
    const email = document.getElementById("email").value.trim();
    const senha = document.getElementById("senha").value;
    const confirmar = document.getElementById("confirmar").value;

    if (senha !== confirmar || senha.length < 8 || nome.length < 2 || nome.length > 120) return;
    const button = form.querySelector('button[type="submit"]');
    const originalText = button.textContent;
    button.textContent = 'Criando conta...';
    Health365AuthFields.busy(form, true);
    Health365AuthFields.status(form, 'Criando conta…');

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
            throw error;
        }

        if (data.session) {
            notifications.success('Conta criada com sucesso! Complete seu perfil.');
            window.location.href = 'onboarding.html';
        } else {
            Health365AuthFields.status(form, `Se o cadastro foi aceito, enviamos um e-mail de confirmação para ${email}. Confira sua caixa de entrada e a pasta de spam. Confirme o endereço antes de entrar.`);
            notifications.success('Confira o e-mail de confirmação antes de entrar.');
            button.textContent = originalText;
            Health365AuthFields.busy(form, false);
        }

    } catch (error) {
        let mensagemErro = 'Não foi possível criar a conta. Verifique a conexão e a verificação de segurança e tente novamente.';
        
        if (error.message.includes('User already registered')) {
            mensagemErro = 'Não foi possível concluir o cadastro. Tente entrar ou recuperar sua senha.';
        } else if (error.message.includes('Invalid email')) {
            mensagemErro = "Por favor, insira um email válido.";
        }
        
        Health365AuthFields.status(form, mensagemErro);
        
        button.textContent = originalText;
        Health365AuthFields.busy(form, false);
    } finally {
        await Health365Captcha.reset().catch(() => {});
    }
});
