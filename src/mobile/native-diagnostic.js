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

window.Health365MobileDiagnostic = Object.freeze({
  testNativeBridge,
  testSupabase
});

document.getElementById('testNativeButton')?.addEventListener('click', () => {
  testNativeBridge().catch(() => undefined);
});

document.getElementById('testSupabaseButton')?.addEventListener('click', () => {
  testSupabase().catch(() => undefined);
});
