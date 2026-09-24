(function () {
    function supported() {
        return window.Capacitor?.isNativePlatform?.() !== true && window.isSecureContext &&
            'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    }
    function base64ToUint8Array(value) {
        const padding = '='.repeat((4 - value.length % 4) % 4);
        const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
        const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
        if (bytes.length !== 65 || bytes[0] !== 4) throw new Error('Chave pública VAPID inválida.');
        return bytes;
    }
    async function registration() {
        if (!supported()) throw new Error('Push web exige navegador compatível e HTTPS. Push nativo ainda não foi implementado.');
        await navigator.serviceWorker.register('../sw.js');
        let timer;
        try {
            return await Promise.race([navigator.serviceWorker.ready,
                new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('O serviço de notificações não respondeu. Recarregue a página.')), 10000); })]);
        } finally { clearTimeout(timer); }
    }
    async function ownSubscription(subscription, user) {
        if (!subscription || !user) return null;
        const { data, error } = await supabaseClient.from('push_subscriptions')
            .select('id,enabled,reminder_time').eq('endpoint', subscription.endpoint).eq('user_id', user.id).maybeSingle();
        if (error) throw error;
        return data;
    }
    window.Health365Push = {
        get supported() { return supported(); },
        async status() {
            if (!supported()) return { supported: false, enabled: false };
            const reg = await registration();
            const subscription = await reg.pushManager.getSubscription();
            const user = await Health365Auth.currentUser();
            const own = await ownSubscription(subscription, user);
            return { supported: true, enabled: Boolean(own?.enabled) && Notification.permission === 'granted',
                permission: Notification.permission, reminderTime: own?.reminder_time?.slice(0, 5) };
        },
        async enable(reminderTime = '20:00') {
            if (!supported()) throw new Error('Push nativo ainda não disponível; use um navegador compatível.');
            if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(reminderTime)) throw new Error('Horário de lembrete inválido.');
            const applicationServerKey = base64ToUint8Array(HEALTH365_CONFIG.vapidPublicKey || '');
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') throw new Error('Permissão de notificação não concedida.');
            const user = await Health365Auth.currentUser();
            if (!user) throw new Error('Entre para ativar lembretes.');
            const reg = await registration();
            let subscription = await reg.pushManager.getSubscription();
            if (subscription && !(await ownSubscription(subscription, user))) {
                // Não associar silenciosamente uma inscrição de outra conta.
                const removed = await subscription.unsubscribe();
                if (!removed) throw new Error('Não foi possível renovar a inscrição deste navegador.');
                subscription = null;
            }
            subscription = subscription || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
            const json = subscription.toJSON();
            const { error } = await supabaseClient.from('push_subscriptions').upsert({
                user_id: user.id, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth,
                reminder_time: reminderTime, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
                enabled: true
            }, { onConflict: 'endpoint' }).select('id').single();
            if (error) throw error;
            return subscription;
        },
        async disable() {
            if (!supported()) return;
            const reg = await navigator.serviceWorker.getRegistration('../');
            const subscription = await reg?.pushManager.getSubscription();
            if (!subscription) return;
            const user = await Health365Auth.currentUser();
            if (user) {
                const { error } = await supabaseClient.from('push_subscriptions').delete()
                    .eq('endpoint', subscription.endpoint).eq('user_id', user.id);
                if (error) throw error;
            }
            if (!await subscription.unsubscribe()) throw new Error('Não foi possível desativar a inscrição do navegador.');
        }
    };
})();
