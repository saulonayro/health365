(function () {
    const LOCAL_REMINDER_ID = 36501;
    const LOCAL_TEST_ID = 36502;
    const LOCAL_REMINDER_SCHEDULE_VERSION = 3;
    const LOCAL_REMINDER_TITLE = 'Health365 · Lembrete diário';
    const LOCAL_REMINDER_BODY = 'Registre suas metas de hoje e confira seu treino planejado. Se for dia de descanso, respeite sua programação.';

    function isNative() {
        return window.Capacitor?.isNativePlatform?.() === true;
    }

    function nativePlugin() {
        if (!window.Health365LocalNotifications) throw new Error('Notificações locais ainda não foram incluídas neste build. Gere e sincronize o projeto Android novamente.');
        return window.Health365LocalNotifications;
    }

    function validReminderTime(value) {
        return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    }

    function preferenceKey(userId) {
        return `health365:daily-reminder:${userId}`;
    }

    async function currentUser() {
        const user = await Health365Auth.currentUser();
        if (!user) throw new Error('Entre para configurar lembretes.');
        return user;
    }

    async function nativePermission(plugin, request = false) {
        let permission = await plugin.checkPermissions();
        if (permission.display !== 'granted' && request) permission = await plugin.requestPermissions();
        return permission.display;
    }

    async function ensureNativeChannel(plugin) {
        if (window.Capacitor?.getPlatform?.() !== 'android' || !plugin.createChannel) return;
        await plugin.createChannel({
            id: 'health365_reminders',
            name: 'Lembretes do Health365',
            description: 'Lembretes diários configurados por você.',
            importance: 3,
            visibility: 1
        });
    }

    function dailySchedule(time) {
        const [hour, minute] = time.split(':').map(Number);
        return { on: { hour, minute, second: 0 } };
    }

    function hasCorrectDailySchedule(notification, time) {
        const schedule = notification?.schedule;
        const [hour, minute] = time.split(':').map(Number);
        return schedule?.on?.hour === hour && schedule?.on?.minute === minute &&
            schedule?.on?.second === 0 && !schedule.at && schedule.repeats !== true;
    }

    async function replaceNativeReminder(plugin, time, user) {
        await ensureNativeChannel(plugin);
        await plugin.cancel({ notifications: [{ id: LOCAL_REMINDER_ID }] });
        await plugin.schedule({ notifications: [{
            id: LOCAL_REMINDER_ID,
            title: LOCAL_REMINDER_TITLE,
            body: LOCAL_REMINDER_BODY,
            channelId: window.Capacitor?.getPlatform?.() === 'android' ? 'health365_reminders' : undefined,
            schedule: dailySchedule(time),
            isExactNotification: false
        }] });
        localStorage.setItem(preferenceKey(user.id), JSON.stringify({ time, scheduleVersion: LOCAL_REMINDER_SCHEDULE_VERSION }));
    }

    async function getNativeStatus(user) {
        const plugin = nativePlugin();
        const permission = await nativePermission(plugin);
        const deviceEnabled = permission === 'granted' && (await plugin.areEnabled()).value;
        let preference = null;
        try { preference = JSON.parse(localStorage.getItem(preferenceKey(user.id)) || 'null'); }
        catch { localStorage.removeItem(preferenceKey(user.id)); }
        let storedTime = validReminderTime(preference?.time) ? preference.time : null;
        let pending = await plugin.getPending();
        let reminder = pending.notifications?.find(notification => notification.id === LOCAL_REMINDER_ID);

        // Migrate old `at + repeats` alarms: Android interpreted their first-fire
        // delay as the repeat interval, causing reminders every few minutes.
        if (storedTime && permission === 'granted' &&
            (!hasCorrectDailySchedule(reminder, storedTime) || preference?.scheduleVersion !== LOCAL_REMINDER_SCHEDULE_VERSION)) {
            await replaceNativeReminder(plugin, storedTime, user);
            pending = await plugin.getPending();
            reminder = pending.notifications?.find(notification => notification.id === LOCAL_REMINDER_ID);
        }
        return {
            supported: true,
            enabled: Boolean(deviceEnabled && reminder && storedTime),
            permission,
            reminderTime: storedTime,
            channel: 'local'
        };
    }

    async function enableNative(time, user) {
        const plugin = nativePlugin();
        const permission = await nativePermission(plugin, true);
        if (permission !== 'granted') throw new Error('Permissão de notificação não concedida. Ative-a nas configurações do aparelho.');
        await replaceNativeReminder(plugin, time, user);
        return { channel: 'local', reminderTime: time };
    }

    async function testNative() {
        const plugin = nativePlugin();
        const permission = await nativePermission(plugin, true);
        if (permission !== 'granted') throw new Error('Permissão de notificação não concedida.');
        await ensureNativeChannel(plugin);
        await plugin.cancel({ notifications: [{ id: LOCAL_TEST_ID }] });
        const at = new Date(Date.now() + 8000);
        await plugin.schedule({ notifications: [{
            id: LOCAL_TEST_ID,
            title: 'Teste de notificação · Health365',
            body: 'Se esta mensagem apareceu, o aparelho conseguiu exibir uma notificação local.',
            channelId: window.Capacitor?.getPlatform?.() === 'android' ? 'health365_reminders' : undefined,
            schedule: { at },
            isExactNotification: false
        }] });
        return { channel: 'local', scheduledFor: at.toISOString() };
    }

    function webSupported() {
        return !isNative() && window.isSecureContext && 'serviceWorker' in navigator &&
            'PushManager' in window && 'Notification' in window;
    }

    function base64ToUint8Array(value) {
        const padding = '='.repeat((4 - value.length % 4) % 4);
        const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
        const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
        if (bytes.length !== 65 || bytes[0] !== 4) throw new Error('Chave pública VAPID inválida.');
        return bytes;
    }

    async function webRegistration() {
        if (!webSupported()) throw new Error('Push web exige navegador compatível e HTTPS.');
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
        get supported() { return isNative() ? Boolean(window.Health365LocalNotifications) : webSupported(); },
        async status() {
            if (isNative()) {
                const user = await Health365Auth.currentUser();
                if (!user) return { supported: true, enabled: false, channel: 'local' };
                return getNativeStatus(user);
            }
            if (!webSupported()) return { supported: false, enabled: false, channel: 'web' };
            const reg = await webRegistration();
            const subscription = await reg.pushManager.getSubscription();
            const user = await Health365Auth.currentUser();
            const own = await ownSubscription(subscription, user);
            return { supported: true, enabled: Boolean(own?.enabled) && Notification.permission === 'granted',
                permission: Notification.permission, reminderTime: own?.reminder_time?.slice(0, 5), channel: 'web' };
        },
        async enable(reminderTime = '20:00') {
            if (!validReminderTime(reminderTime)) throw new Error('Horário de lembrete inválido.');
            const user = await currentUser();
            if (isNative()) return enableNative(reminderTime, user);
            if (!webSupported()) throw new Error('Push web exige navegador compatível e HTTPS.');
            const applicationServerKey = base64ToUint8Array(HEALTH365_CONFIG.vapidPublicKey || '');
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') throw new Error('Permissão de notificação não concedida.');
            const reg = await webRegistration();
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
            return { channel: 'web', subscription };
        },
        async disable() {
            if (isNative()) {
                const plugin = nativePlugin();
                await plugin.cancel({ notifications: [{ id: LOCAL_REMINDER_ID }] });
                for (let index = localStorage.length - 1; index >= 0; index -= 1) {
                    const key = localStorage.key(index);
                    if (key?.startsWith('health365:daily-reminder:')) localStorage.removeItem(key);
                }
                return;
            }
            if (!webSupported()) return;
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
        },
        async test() {
            if (isNative()) return testNative();
            if (!webSupported()) throw new Error('Este ambiente não oferece notificações. Use HTTPS em navegador compatível ou o aplicativo Android.');
            if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
                throw new Error('Permissão de notificação não concedida.');
            }
            const registration = await webRegistration();
            await registration.showNotification('Teste de notificação · Health365', {
                body: 'Se esta mensagem apareceu, o navegador conseguiu exibir uma notificação.',
                tag: 'health365-notification-test'
            });
            return { channel: 'web' };
        }
    };
})();
