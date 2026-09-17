document.querySelector('.form-contato').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    if (button.disabled || !form.reportValidity()) return;
    const payload = {
        nome: document.getElementById('nome').value.trim(),
        email: document.getElementById('email').value.trim(),
        mensagem: document.getElementById('mensagem').value.trim()
    };

    if (payload.nome.length < 2 || payload.nome.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) || payload.mensagem.length < 10 || payload.mensagem.length > 5000) {
        notifications.warning('Preencha nome, e-mail e uma mensagem com pelo menos 10 caracteres.');
        return;
    }

    button.disabled = true;
    button.textContent = 'Enviando...';
    try {
        const user = await Health365Auth.currentUser();
        const { error } = await supabaseClient.from('contact_messages').insert({
            ...payload,
            user_id: user?.id || null
        });
        if (error) throw error;
        notifications.success('Mensagem enviada. Obrigado pelo contato!');
        form.reset();
    } catch (error) {
        notifications.error(error.message, 'Não foi possível enviar a mensagem');
    } finally {
        button.disabled = false;
        button.textContent = 'Enviar';
    }
});
