import { sessionSnapshot } from './sleep-engine.js';

export function sleepMetric(session, now = Date.now()) {
  if (!session || session.isDemo === true) return null;
  const duration = session.endedAt === undefined ? sessionSnapshot(session, now).elapsedMs : sessionSnapshot(session, session.endedAt).elapsedMs;
  const start = new Date(session.startedAt);
  const date = session.recordDate || `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T12:00:00`).getTime())) throw new Error('Data de sono inválida.');
  const hours = Math.min(24, Math.round(duration / 360000) / 10);
  // O banco trabalha em décimos de hora. Não apagar um total já registrado
  // enquanto o temporizador ainda não alcançou o primeiro décimo.
  if (hours === 0) return null;
  return { data: date, horas_sono: hours };
}

// Outra guia recebe apenas a confirmação já gravada, sem disparar nova escrita.
export function storageSleepConfirmation(previous, next, owner) {
  const before = previous?.activeSession || previous?.lastSession;
  const session = next?.activeSession || next?.lastSession;
  const hours = session?.syncedHours;
  if (!owner || !session || session.isDemo === true || typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0 || hours > 24) return null;
  if (before?.id === session.id && before.syncedHours === hours) return null;
  try {
    const payload = sleepMetric({ ...session, endedAt: session.startedAt + hours * 3600000 });
    return payload ? { user_id: owner, ...payload } : null;
  } catch { return null; }
}

// Uma gravação parcial, autenticada, substitui somente as horas desse dia.
// Nada de qualidade inventada ou soma em retries da mesma sessão.
export async function saveSleepMetric(client, owner, payload, isCurrent = () => true) {
  if (!owner || !isCurrent()) return null;
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || auth?.user?.id !== owner || !isCurrent()) throw new Error('Entre novamente na mesma conta para sincronizar o sono.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let result;
  try {
    result = await client.from('metricas_diarias')
      .upsert({ user_id: owner, ...payload }, { onConflict: 'user_id,data' }).select().single().abortSignal(controller.signal);
  } finally { clearTimeout(timeout); }
  const { data, error } = result;
  if (error) throw new Error('Não foi possível sincronizar o sono. O tempo continua salvo neste dispositivo.');
  if (!data || data.user_id !== owner || data.data !== payload.data || Number(data.horas_sono) !== payload.horas_sono) throw new Error('O servidor não confirmou o registro de sono. Tente sincronizar novamente.');
  return isCurrent() ? data : null;
}

export function createSleepSync({ client, getState, getOwner, acknowledge, onStatus, onSaved, now = Date.now, lock }) {
  let inFlight = false, attempts = 0, nextAttempt = 0;
  return async function sync({ retry = false } = {}) {
    if (retry) { attempts = 0; nextAttempt = 0; }
    if (inFlight || attempts >= 3 || now() < nextAttempt) return;
    const state = getState(), session = state?.activeSession || state?.lastSession, owner = getOwner();
    let payload;
    try { payload = sleepMetric(session, now()); } catch { onStatus('Não foi possível calcular a sessão. Confira o registro manual.'); return; }
    if (!owner || !payload || session.syncedHours === payload.horas_sono) return;
    const current = () => getOwner() === owner && (getState()?.activeSession || getState()?.lastSession)?.id === session.id;
    inFlight = true;
    try {
      const write = () => {
        onStatus('Sincronizando o tempo de sono…');
        return saveSleepMetric(client, owner, payload, current);
      };
      const data = lock ? await lock(`health365:sleep-sync:${owner}`, write) : await write();
      if (!data || !current()) return;
      acknowledge(session.id, payload.horas_sono);
      attempts = 0; nextAttempt = 0;
      onStatus(`Sono registrado automaticamente: ${payload.horas_sono.toLocaleString('pt-BR')}h em ${payload.data.split('-').reverse().join('/')}.${payload.horas_sono === 24 ? ' Limite diário de 24h; confira a duração se esqueceu o modo ligado.' : ''}`);
      onSaved(data);
    } catch (error) {
      if (!current()) return;
      attempts += 1;
      nextAttempt = now() + 60000 * 2 ** (attempts - 1);
      onStatus(`${error.message} ${attempts >= 3 ? 'Use “Sincronizar sono” para tentar novamente.' : 'Tentaremos novamente; você também pode usar “Sincronizar sono”.'}`);
    } finally { inFlight = false; }
  };
}
