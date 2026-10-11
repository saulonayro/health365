const contactForm = document.querySelector('.form-contato');
const contactGuard = Health365FormFields.protect(contactForm);
contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled || !Health365FormFields.validate(form)) return;
    const payload = {
        nome: document.getElementById('nome').value.trim(),
        email: document.getElementById('email').value.trim(),
        mensagem: document.getElementById('mensagem').value.trim()
    };

    Health365FormFields.busy(form, true);
    Health365FormFields.status(form, 'Enviando sua mensagem…');
    button.textContent = 'Enviando...';
    try {
        const { error } = await Health365FormFields.request(async signal => {
            const user = await Health365Auth.currentUser();
            if (signal.aborted) throw new Error('Operação interrompida');
            return supabaseClient.from('contact_messages').insert({ ...payload, user_id: user?.id || null }).abortSignal(signal);
        });
        if (error) throw error;
        Health365FormFields.status(form, 'Mensagem enviada. Obrigado pelo contato!');
        form.reset();
        contactGuard.clean();
        Health365FormFields.clear(form);
    } catch (error) {
        Health365FormFields.status(form, 'Não foi possível confirmar o envio. Seu texto foi mantido; confira sua conexão antes de tentar novamente.');
    } finally {
        Health365FormFields.busy(form, false);
        button.textContent = 'Enviar mensagem';
    }
});
