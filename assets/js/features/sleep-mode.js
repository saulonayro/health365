import { createSession, sessionSnapshot, finishSession, formatDuration, describeDifference, parsePrototypeState, markGoalAnnounced } from './sleep-engine.js';
import { createSleepSync, sleepMetric, storageSleepConfirmation } from './sleep-sync.js';

const notificationId = 36503;
let userId = null, state = null, key = null, timer, busy = false, goalEdited = false;
let initializing = 0;
let controlsReady = !document.body.hasAttribute('data-sleep-page'), manualEditing = false;
const $ = id => document.getElementById(id);
const native = () => window.Capacitor?.isNativePlatform?.() === true;
function save() { localStorage.setItem(key, JSON.stringify(state)); }
function status(text) { if ($('sleep-status')) $('sleep-status').textContent = text; }
function syncStatus(text) { if ($('sleep-sync-status')) $('sleep-sync-status').textContent = text; }
const synchronize = createSleepSync({
  client: window.supabaseClient, getState: () => state, getOwner: () => userId,
  acknowledge(id, hours) {
    const session = state.activeSession || state.lastSession;
    if (session?.id !== id) return;
    session.syncedHours = hours;
    try { save(); } catch { syncStatus('O sono foi gravado no banco, mas a confirmação local não pôde ser salva.'); }
  }, onStatus: syncStatus,
  onSaved(data) { window.dispatchEvent(new CustomEvent('health365:sleep-saved', { detail: data })); },
  lock: navigator.locks ? (name, write) => navigator.locks.request(name, { ifAvailable: true }, lease => lease ? write() : null) : null
});
function render() {
  Health365Preferences.setSleeping(Boolean(state?.activeSession));
  if ($('sleep-card-status')) $('sleep-card-status').textContent = state?.activeSession ? 'Descanso em andamento →' : 'Ver meu sono →';
  if (!$('sleep-panel') || !state) return;
  const active = state.activeSession;
  $('sleep-start').disabled = busy || Boolean(active) || manualEditing || !controlsReady;
  $('sleep-stop').disabled = busy || !active;
  $('sleep-hours').disabled = Boolean(active); $('sleep-test').disabled = Boolean(active);
  $('sleep-notify').disabled = !active || busy;
  const remembered = active || state.lastSession;
  let pending = Boolean(remembered) && remembered.isDemo !== true;
  try { const metric=sleepMetric(remembered); pending=Boolean(metric) && remembered.syncedHours!==metric.horas_sono; } catch { /* Uma sessão inválida mantém a recuperação visível. */ }
  $('sleep-sync').hidden = !pending;
  $('sleep-poll').hidden = !state.lastSession || state.lastSession.isDemo === true || Boolean(state.lastSession.wakeFeeling) || state.lastSession.pollSkipped;
  const digital = $('sleep-clock').dataset.clock === 'digital';
  if (digital) {
    $('sleep-start').hidden = Boolean(active); $('sleep-stop').hidden = !active;
    $('sleep-phase').textContent = active ? 'Descanso em andamento' : state.lastSession ? 'Último descanso' : 'Pronto para descansar?';
    $('sleep-clock').textContent = formatDuration(active ? sessionSnapshot(active).elapsedMs : state.lastSession?.durationMs || 0, {digital:true});
  } else $('sleep-clock').textContent = active ? formatDuration(sessionSnapshot(active).elapsedMs) : 'Modo sono desligado';
  $('sleep-detail').textContent = active ? `Meta: ${formatDuration(active.goalMs)} · ${describeDifference(sessionSnapshot(active).differenceMs)}` : state.lastSession ? `Última sessão: ${formatDuration(state.lastSession.durationMs)} · ${describeDifference(state.lastSession.differenceMs)}${state.lastSession.wakeFeeling ? ' · Ao acordar: '+state.lastSession.wakeFeeling : ''}` : 'Ative quando for descansar e encerre ao acordar.';
  if (active && sessionSnapshot(active).goalReached && !active.goalAnnouncedAt) {
    state.activeSession = markGoalAnnounced(active);
    try { save(); } catch { status('Não foi possível salvar o aviso neste dispositivo.'); }
    status('Meta alcançada. O modo sono continua contando até você encerrá-lo.');
  }
}
async function cancelNotice() { if (native()) await Health365LocalNotifications.cancel({ notifications: [{ id: notificationId }] }); }
async function notify() {
  if (!state?.activeSession || busy) return;
  if (!native()) { status('No navegador, o aviso aparece enquanto a página estiver aberta. A notificação com aplicativo fechado precisa do Android.'); return; }
  const permission = await Health365LocalNotifications.requestPermissions();
  if (permission.display !== 'granted') throw new Error('Permissão de notificações não concedida.');
  const at = state.activeSession.startedAt + state.activeSession.goalMs;
  if (at <= Date.now()) { status('A meta já foi alcançada. O cronômetro continua ativo.'); return; }
  await cancelNotice();
  await Health365LocalNotifications.schedule({ notifications: [{ id: notificationId, title: 'Health365 · Meta de descanso', body: 'O tempo configurado foi alcançado. Ao acordar, encerre o modo sono para conferir a duração.', schedule: { at: new Date(at) }, isExactNotification: false }] });
  status('Aviso agendado no aparelho. A economia de bateria pode atrasar a entrega.');
}
async function initialize() {
  const generation = ++initializing;
  const { data, error } = await supabaseClient.auth.getSession();
  if (generation !== initializing) return;
  if (error) throw error;
  userId = data?.session?.user?.id || null;
  clearInterval(timer);
  if (!userId) { state = null; Health365Preferences.setSleeping(false); return; }
  key = `health365:sleep:${userId}`;
  try { state = parsePrototypeState(localStorage.getItem(key)); }
  catch { state = { activeSession: null, lastSession: null, history: [] }; }
  const remembered = state.activeSession || state.lastSession;
  if (typeof remembered?.syncedHours === 'number') syncStatus(`Último registro confirmado: ${remembered.syncedHours.toLocaleString('pt-BR')}h. ${state.activeSession ? 'O tempo continua sendo atualizado automaticamente.' : 'Esta sessão está encerrada.'}`);
  render(); void synchronize({ retry: true });
  timer = setInterval(() => { render(); void synchronize(); }, 1000);
}
async function boot() {
  if ($('sleep-panel')) {
    $('sleep-hours').addEventListener('input', () => { goalEdited = true; });
    $('sleep-start').addEventListener('click', () => {
      if (!state || busy || state.activeSession || manualEditing || !controlsReady) return;
      const hours = Number($('sleep-hours').value);
      if (!$('sleep-test').checked && (!Number.isFinite(hours) || hours < 0.1 || hours > 24)) { status('Defina uma meta entre 0,1 e 24 horas.'); $('sleep-hours').focus(); return; }
      const previous = state;
      let pending;
      try { pending = sleepMetric(state.lastSession); }
      catch { status('A sessão anterior está inválida. Confira o registro manual antes de iniciar outra.'); return; }
      if (pending && state.lastSession.syncedHours !== pending.horas_sono) { status('Sincronize a sessão anterior antes de iniciar outra.'); void synchronize({ retry: true }); return; }
      try { state = { ...state, activeSession: { ...createSession({ goalMs: $('sleep-test').checked ? 10000 : hours * 3600000, id: crypto.randomUUID() }), recordDate: Health365Date.localDate(), isDemo: $('sleep-test').checked }, lastSession: null }; save(); syncStatus(state.activeSession.isDemo ? 'Teste ativo: nenhuma hora será gravada.' : 'O tempo será registrado automaticamente em décimos de hora, no dia da ativação.'); status('Modo sono ativado. Isso mede tempo ativado, não sono detectado.'); render(); if($('sleep-clock').dataset.clock==='digital')$('sleep-stop').focus(); }
      catch { state = previous; status('Não foi possível salvar o início. Verifique o armazenamento do navegador.'); }
    });
    $('sleep-stop').addEventListener('click', async () => {
      if (!state?.activeSession || busy) return;
      busy = true; render();
      try {
        await cancelNotice();
        const completed = { ...finishSession(state.activeSession), recordDate: state.activeSession.recordDate, syncedHours: state.activeSession.syncedHours, isDemo: state.activeSession.isDemo === true };
        const next = { activeSession: null, lastSession: completed, history: [completed,...state.history].slice(0,5) };
        localStorage.setItem(key, JSON.stringify(next)); state = next;
        status(completed.isDemo ? 'Teste encerrado, sem gravar horas.' : 'Sessão encerrada. O registro de sono é automático; sua percepção ao acordar é opcional.');
        void synchronize({ retry: true });
      } catch { status('Não foi possível encerrar com segurança. Tente novamente.'); }
      finally { busy = false; render(); if(!state?.activeSession && $('sleep-clock').dataset.clock==='digital')$('sleep-start').focus(); }
    });
    $('sleep-notify').addEventListener('click', () => notify().catch(error => status(error.message)));
    $('sleep-sync').addEventListener('click', () => { void synchronize({ retry: true }); });
    $('sleep-poll').addEventListener('click', event => {
      const button = event.target.closest('button[data-feeling]');
      if (!button || !state?.lastSession) return;
      const next = { ...state.lastSession, wakeFeeling: button.dataset.feeling || null, pollSkipped: !button.dataset.feeling };
      try { const updated = { ...state, lastSession: next, history: state.history.map(s=>s.id===next.id?next:s) }; localStorage.setItem(key,JSON.stringify(updated)); state=updated; render(); }
      catch { status('Não foi possível salvar a sensação neste dispositivo.'); }
    });
  }
  try { await initialize(); } catch { status('Entre na conta para usar o modo sono.'); }
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if ((session?.user?.id || null) !== userId) {
      initializing += 1; userId = null; state = null; clearInterval(timer); Health365Preferences.setSleeping(false);
      setTimeout(() => initialize().catch(()=>{}), 0);
    }
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else void boot();
window.addEventListener('storage', event => {
  if (event.key !== key || !userId) return;
  const next = parsePrototypeState(event.newValue);
  const confirmed = storageSleepConfirmation(state, next, userId);
  state = next; render();
  if (confirmed) {
    syncStatus(`Sono confirmado em outra guia: ${confirmed.horas_sono.toLocaleString('pt-BR')}h em ${confirmed.data.split('-').reverse().join('/')}.`);
    window.dispatchEvent(new CustomEvent('health365:sleep-saved', { detail: confirmed }));
  }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); void synchronize({ retry: true }); } });
window.addEventListener('online', () => { void synchronize({ retry: true }); });
window.addEventListener('health365:sleep-goal', event => {
  const hours = Number(event.detail?.hours);
  if ($('sleep-hours') && !goalEdited && !state?.activeSession && hours >= 0.1 && hours <= 24) $('sleep-hours').value = hours;
});
window.addEventListener('health365:sleep-controls', event => {
  if (!document.body.hasAttribute('data-sleep-page')) return;
  controlsReady = event.detail?.ready === true; manualEditing = event.detail?.editing === true; render();
});
window.addEventListener('pagehide', () => { clearInterval(timer); initializing++; });
