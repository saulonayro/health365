const contactForm = document.querySelector('.form-contato');
const contactGuard = Health365FormFields.protect(contactForm);
Health365Captcha.mount('contactCaptcha').catch(error=>Health365FormFields.status(contactForm,error.message));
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
        await Health365FormFields.request(async signal => {
            if (!Health365Captcha.enabled) throw new Error('Verificação de segurança indisponível.');
            const turnstileToken=await Health365Captcha.token();
            if(!turnstileToken) throw new Error('Conclua a verificação de segurança.');
            const {data,error}=await supabaseClient.auth.getSession();
            if(error) throw error;
            if (signal.aborted) throw new Error('Operação interrompida');
            const token=data?.session?.access_token;
            const response=await fetch(`${HEALTH365_CONFIG.supabaseUrl}/functions/v1/submit-contact`,{method:'POST',signal,
                headers:{apikey:HEALTH365_CONFIG.supabasepublishablekey,'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({...payload,turnstileToken})});
            if(!response.ok || (await response.json()).success!==true) throw new Error('Envio não confirmado.');
        });
        Health365FormFields.status(form, 'Mensagem enviada. Obrigado pelo contato!');
        form.reset();
        contactGuard.clean();
        Health365FormFields.clear(form);
    } catch (error) {
        Health365FormFields.status(form, 'Não foi possível confirmar o envio. Seu texto foi mantido; confira sua conexão antes de tentar novamente.');
    } finally {
        try { await Health365Captcha.reset(); } catch { /* Não manter formulário bloqueado por falha visual do CAPTCHA. */ }
        Health365FormFields.busy(form, false);
        button.textContent = 'Enviar mensagem';
    }
});
