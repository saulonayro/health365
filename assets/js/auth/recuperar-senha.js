Health365Captcha.mount('recoveryCaptcha').catch(error => notifications.error(error.message, 'Verificação de segurança'));

document.getElementById('formRecuperarSenha').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    if (button.disabled || !form.reportValidity()) return;
    const email = document.getElementById('emailRecuperacao').value.trim();
    button.disabled = true;
    button.textContent = 'Enviando...';

    try {
        const captchaToken = await Health365Captcha.token();
        if (window.Capacitor?.isNativePlatform?.()) throw new Error('Por enquanto, solicite a recuperação pela versão web do Health365. O retorno por link ao app ainda precisa ser configurado.');
        const redirectTo = new URL('nova-senha.html', window.location.href).href;
        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
            redirectTo,
            ...(captchaToken ? { captchaToken } : {})
        });
        if (error) throw error;
        notifications.success('Se o e-mail estiver cadastrado, você receberá o link em instantes.');
        form.reset();
    } catch (error) {
        notifications.error(error.message, 'Não foi possível enviar o link');
    } finally {
        await Health365Captcha.reset();
        button.disabled = false;
        button.textContent = 'Enviar link';
    }
});
