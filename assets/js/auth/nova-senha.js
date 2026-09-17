document.getElementById('formNovaSenha').addEventListener('submit', async (event) => {
    event.preventDefault();
    const senha = document.getElementById('novaSenha').value;
    const confirmacao = document.getElementById('confirmarNovaSenha').value;
    const button = event.currentTarget.querySelector('button');

    if (button.disabled || !event.currentTarget.reportValidity()) return;
    if (senha.length < 8) return notifications.warning('Use pelo menos 8 caracteres.');
    if (senha !== confirmacao) {
        notifications.warning('As senhas não coincidem.');
        return;
    }

    button.disabled = true;
    button.textContent = 'Atualizando...';
    try {
        const user = await Health365Auth.currentUser();
        if (!user) throw new Error('Link expirado ou sessão ausente. Solicite um novo link de recuperação.');
        const { error } = await supabaseClient.auth.updateUser({ password: senha });
        if (error) throw error;
        notifications.success('Senha atualizada com sucesso.');
        setTimeout(() => window.location.replace('dashboard.html'), 900);
    } catch (error) {
        notifications.error(error.message, 'Não foi possível atualizar a senha');
        button.disabled = false;
        button.textContent = 'Atualizar senha';
    }
});
