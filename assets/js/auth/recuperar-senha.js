const recoveryForm = document.getElementById('formRecuperarSenha');
Health365Captcha.mount('recoveryCaptcha').catch(() => Health365FormFields.status(recoveryForm, 'A verificação de segurança não carregou. Recarregue a página para tentar novamente.'));

document.getElementById('formRecuperarSenha').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled || !Health365FormFields.validate(form)) return;
    const email = document.getElementById('emailRecuperacao').value.trim();
    Health365FormFields.busy(form, true);
    Health365FormFields.status(form, 'Solicitando o link de recuperação…');
    button.textContent = 'Enviando...';

    try {
        if (window.Capacitor?.isNativePlatform?.()) throw new Error('Por enquanto, solicite a recuperação pela versão web do Health365. O retorno por link ao app ainda precisa ser configurado.');
        const captchaToken = await Health365FormFields.request(() => Health365Captcha.token());
        const redirectTo = new URL('nova-senha.html', window.location.href).href;
        const { error } = await Health365FormFields.request(() => supabaseClient.auth.resetPasswordForEmail(email, {
            redirectTo,
            ...(captchaToken ? { captchaToken } : {})
        }));
        if (error) throw error;
        Health365FormFields.status(form, 'Se o e-mail estiver cadastrado, você receberá o link em instantes. Confira também a caixa de spam.');
    } catch (error) {
        Health365FormFields.status(form, window.Capacitor?.isNativePlatform?.()
            ? 'Solicite a recuperação pela versão web do Health365. O retorno por link ao app ainda precisa ser configurado.'
            : 'Não foi possível confirmar o envio do link. Confira a conexão e a verificação de segurança antes de tentar novamente.');
    } finally {
        try { await Health365FormFields.request(() => Health365Captcha.reset()); } catch { /* Falha no reset não deixa o botão preso. */ }
        Health365FormFields.busy(form, false);
        button.textContent = 'Enviar link';
    }
});
