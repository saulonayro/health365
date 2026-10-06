import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';

function setResult(id, value, state = 'success') {
  const element = document.getElementById(id);
  if (!element) return;
  element.dataset.state = state;
  element.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

async function testNativeBridge() {
  setResult('nativeResult', 'Executando…', 'pending');
  try {
    const [device, battery, language] = await Promise.all([
      Device.getInfo(),
      Device.getBatteryInfo(),
      Device.getLanguageTag()
    ]);
    const result = {
      nativePlatform: Capacitor.isNativePlatform(),
      capacitorPlatform: Capacitor.getPlatform(),
      device,
      battery,
      language: language.value
    };
    setResult('nativeResult', { ...result, nativeBridgeVerified: result.nativePlatform }, result.nativePlatform ? 'success' : 'pending');
    return result;
  } catch (error) {
    setResult('nativeResult', error.message, 'error');
    throw error;
  }
}

async function testSupabase() {
  setResult('supabaseResult', 'Conectando…', 'pending');
  try {
    const config = window.HEALTH365_CONFIG;
    const response = await fetch(`${config.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: config.supabasepublishablekey },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Auth respondeu HTTP ${response.status}`);

    const { data: sessionData, error: sessionError } = await window.supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;

    const result = {
      endpoint: config.supabaseUrl,
      authReachable: true,
      sessionPresent: Boolean(sessionData.session),
      sessionPersistenceVerified: false,
      databaseVerified: false,
      userId: sessionData.session?.user?.id || null
    };
    setResult('supabaseResult', result);
    return result;
  } catch (error) {
    setResult('supabaseResult', error.message, 'error');
    throw error;
  }
}

async function testNotification() {
  setResult('notificationResult', 'Verificando permissão…', 'pending');
  try {
    const localNotifications = window.Health365LocalNotifications;
    if (!localNotifications) throw new Error('Plugin de notificações não carregado. Gere novamente o build Android.');
    const current = await localNotifications.checkPermissions();
    const permission = current.display === 'granted' ? current : await localNotifications.requestPermissions();
    if (permission.display !== 'granted') throw new Error('Permissão de notificação não concedida.');
    if (Capacitor.getPlatform() === 'android') {
      await localNotifications.createChannel({
        id: 'health365_reminders',
        name: 'Lembretes do Health365',
        description: 'Lembretes configurados por você.',
        importance: 3,
        visibility: 1
      });
    }
    const scheduledFor = new Date(Date.now() + 8000);
    await localNotifications.schedule({ notifications: [{
      id: 36502,
      title: 'Teste de notificação · Health365',
      body: 'Se esta mensagem apareceu, o aparelho conseguiu exibir uma notificação local.',
      channelId: Capacitor.getPlatform() === 'android' ? 'health365_reminders' : undefined,
      schedule: { at: scheduledFor },
      isExactNotification: false
    }] });
    const result = { permission: permission.display, scheduledFor: scheduledFor.toISOString(), exactAlarmPermission: false };
    setResult('notificationResult', result);
    return result;
  } catch (error) {
    setResult('notificationResult', error.message, 'error');
    throw error;
  }
}

window.Health365MobileDiagnostic = Object.freeze({
  testNativeBridge,
  testSupabase,
  testNotification
});

document.getElementById('testNativeButton')?.addEventListener('click', () => {
  testNativeBridge().catch(() => undefined);
});

document.getElementById('testSupabaseButton')?.addEventListener('click', () => {
  testSupabase().catch(() => undefined);
});

document.getElementById('testNotificationButton')?.addEventListener('click', () => {
  testNotification().catch(() => undefined);
});
