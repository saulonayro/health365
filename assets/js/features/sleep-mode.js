import { createSession, sessionSnapshot, finishSession, formatDuration, describeDifference, parsePrototypeState, markGoalAnnounced } from './sleep-engine.js';

const notificationId = 36503;
let userId = null, state = null, key = null, timer, busy = false, goalEdited = false;
const $ = id => document.getElementById(id);
const native = () => window.Capacitor?.isNativePlatform?.() === true;
function save() { localStorage.setItem(key, JSON.stringify(state)); }
function status(text) { if ($('sleep-status')) $('sleep-status').textContent = text; }
function render() {
  Health365Preferences.setSleeping(Boolean(state?.activeSession));
  if (!$('sleep-panel') || !state) return;
  const active = state.activeSession;
  $('sleep-start').disabled = busy || Boolean(active);
  $('sleep-stop').disabled = busy || !active;
  $('sleep-hours').disabled = Boolean(active); $('sleep-test').disabled = Boolean(active);
  $('sleep-notify').disabled = !active || busy;
  $('sleep-record').hidden = !state.lastSession || state.lastSession.isDemo === true;
  $('sleep-poll').hidden = !state.lastSession || Boolean(state.lastSession.wakeFeeling) || state.lastSession.pollSkipped;
  $('sleep-clock').textContent = active ? formatDuration(sessionSnapshot(active).elapsedMs) : 'Modo sono desligado';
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
  const { data } = await supabaseClient.auth.getSession();
  userId = data?.session?.user?.id || null;
  clearInterval(timer);
  if (!userId) { state = null; Health365Preferences.setSleeping(false); return; }
  key = `health365:sleep:${userId}`;
  try { state = parsePrototypeState(localStorage.getItem(key)); }
  catch { state = { activeSession: null, lastSession: null, history: [] }; }
  render(); timer = setInterval(render, 1000);
}
document.addEventListener('DOMContentLoaded', async () => {
  if ($('sleep-panel')) {
    $('sleep-hours').addEventListener('input', () => { goalEdited = true; });
    $('sleep-start').addEventListener('click', () => {
      if (!state || busy || state.activeSession) return;
      const hours = Number($('sleep-hours').value);
      if (!$('sleep-test').checked && (!Number.isFinite(hours) || hours < 0.1 || hours > 24)) { status('Defina uma meta entre 0,1 e 24 horas.'); $('sleep-hours').focus(); return; }
      const previous = state;
      try { state = { ...state, activeSession: { ...createSession({ goalMs: $('sleep-test').checked ? 10000 : hours * 3600000, id: crypto.randomUUID() }), isDemo: $('sleep-test').checked }, lastSession: null }; save(); status('Modo sono ativado. Isso mede tempo ativado, não sono detectado.'); render(); }
      catch { state = previous; status('Não foi possível salvar o início. Verifique o armazenamento do navegador.'); }
    });
    $('sleep-stop').addEventListener('click', async () => {
      if (!state?.activeSession || busy) return;
      busy = true; render();
      try {
        await cancelNotice();
        const completed = { ...finishSession(state.activeSession), isDemo: state.activeSession.isDemo === true };
        const next = { activeSession: null, lastSession: completed, history: [completed,...state.history].slice(0,5) };
        localStorage.setItem(key, JSON.stringify(next)); state = next;
        status('Sessão encerrada. Confira a duração antes de registrar como sono.');
      } catch { status('Não foi possível encerrar com segurança. Tente novamente.'); }
      finally { busy = false; render(); }
    });
    $('sleep-notify').addEventListener('click', () => notify().catch(error => status(error.message)));
    $('sleep-record').addEventListener('click', () => {
      if (!state?.lastSession || state.lastSession.isDemo === true) return;
      if (state.lastSession.durationMs > 86400000) { status('A sessão ultrapassou 24 horas. Use o registro manual para corrigir a duração.'); return; }
      window.openMetricModal('sono');
      $('metricValue').value = (state.lastSession.durationMs / 3600000).toFixed(1);
      status('Confira o total de horas do dia e clique em Salvar. Isso substitui o total anterior, não o soma.');
    });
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
    if ((session?.user?.id || null) !== userId) setTimeout(() => initialize().catch(()=>{}), 0);
  });
});
window.addEventListener('storage', event => { if (event.key === key) { state = parsePrototypeState(event.newValue); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
window.addEventListener('health365:sleep-goal', event => {
  const hours = Number(event.detail?.hours);
  if ($('sleep-hours') && !goalEdited && !state?.activeSession && hours >= 0.1 && hours <= 24) $('sleep-hours').value = hours;
});
