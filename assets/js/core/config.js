(function () {
    const defaults = {
        supabaseUrl: 'https://qvlrehdgsdlpgjyhllbc.supabase.co',
        supabasepublishablekey: 'sb_publishable_Zg3LMim9i7zc35qFJrs1pA_9FLKhXsV',
        vapidPublicKey: 'BFGRQ34JCu4duO4HmOqDZPnMk8ALeiBY9AwzjO57QcDIRTNc2Wxcke6yXQh4AHfHTvDkU32PNO-MpLPy6jwd4vE',
        turnstileSiteKey: '0x4AAAAAAFOSw7QPnUMs33Gr',
        googleClientId: '1042418137761-0fkr1h8jf7vksgofvqe7a61b18cr0rpv.apps.googleusercontent.com',
        // URL pública atualmente confirmada; substituir quando o Cloudflare definitivo tiver domínio próprio.
        publicSiteUrl: 'https://health365-homologacao.pages.dev',
        streakMinimumGoals: 2,
        streakGoalThreshold: 0.7
    };

    window.HEALTH365_CONFIG = Object.freeze({
        ...defaults,
        ...(window.HEALTH365_CONFIG || {})
    });
})();
