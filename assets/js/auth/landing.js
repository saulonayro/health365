(async function redirectAuthenticatedVisitor() {
    try {
        const user = await window.Health365Auth.currentUser();
        if (!user) return;

        const profile = await window.Health365Auth.profile(user.id);
        window.location.replace(profile?.perfil_completo ? 'dashboard.html' : 'onboarding.html');
    } catch (error) {
        // A landing continua acessível quando o Supabase estiver indisponível.
        console.warn('Não foi possível restaurar a sessão do Health365:', error);
    }
})();
