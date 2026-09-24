(function setupPwaInstall() {
    const button = document.getElementById('pwa-install-button');
    const status = document.getElementById('pwa-install-status');
    if (!button || !status) return;

    const isInstalled = window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
    if (isInstalled) return;

    let installPrompt = null;

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        installPrompt = event;
        button.hidden = false;
    });

    button.addEventListener('click', async () => {
        if (!installPrompt) return;

        button.disabled = true;
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        installPrompt = null;
        button.hidden = true;
        button.disabled = false;

        status.textContent = choice.outcome === 'accepted'
            ? 'Instalação iniciada. O Health365 aparecerá entre seus aplicativos.'
            : 'Instalação cancelada. Você pode tentar novamente pelo menu do navegador.';
        status.hidden = false;
    });

    window.addEventListener('appinstalled', () => {
        installPrompt = null;
        button.hidden = true;
        status.textContent = 'Health365 instalado com sucesso.';
        status.hidden = false;
    });
})();
