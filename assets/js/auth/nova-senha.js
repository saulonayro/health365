document.getElementById('formNovaSenha').addEventListener('submit', async (event) => {
    event.preventDefault();
    const senha = document.getElementById('novaSenha').value;
    const confirmacao = document.getElementById('confirmarNovaSenha').value;
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');

    if (button.disabled || !Health365AuthFields.validate(form)) return;
    if (senha.length < 8 || senha !== confirmacao) return;

    Health365AuthFields.busy(form, true);
    Health365AuthFields.status(form, 'Atualizando senha…');
    button.textContent = 'Atualizando...';
    try {
        const user = await Health365Auth.currentUser();
        if (!user) throw new Error('Link expirado ou sessão ausente. Solicite um novo link de recuperação.');
        const { error } = await supabaseClient.auth.updateUser({ password: senha });
        if (error) throw error;
        notifications.success('Senha atualizada com sucesso.');
        setTimeout(() => window.location.replace('dashboard.html'), 900);
    } catch (error) {
        Health365AuthFields.status(form, 'Não foi possível atualizar a senha. Verifique a conexão; se o link expirou, solicite um novo link de recuperação.');
        Health365AuthFields.busy(form, false);
        button.textContent = 'Atualizar senha';
    }
});
