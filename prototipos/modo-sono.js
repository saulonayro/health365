import {
  createSession,
  describeDifference,
  finishSession,
  formatDuration,
  markGoalAnnounced,
  parsePrototypeState,
  sessionSnapshot
} from './modo-sono-engine.js';

const STORAGE_KEY = 'health365_sleep_prototype_v1';
const DEMO_GOAL_MS = 10_000;
const state = parsePrototypeState(localStorage.getItem(STORAGE_KEY));

const elements = Object.fromEntries([
  'sleepStatus', 'timer', 'goalLabel', 'progressBar', 'remaining', 'hours', 'minutes',
  'demoMode', 'startSleep', 'stopSleep', 'goalNotice', 'summary', 'summaryDuration',
  'summaryGoal', 'summaryDifference', 'wakePoll', 'history', 'clearPrototype'
].map(id => [id, document.getElementById(id)]));

let ticker = null;

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatClock(timestamp) {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).format(new Date(timestamp));
}

function formatDateTime(timestamp) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
  }).format(new Date(timestamp));
}

function selectedGoalMs() {
  if (elements.demoMode.checked) return DEMO_GOAL_MS;
  const hours = Number(elements.hours.value);
  const minutes = Number(elements.minutes.value);
  const goalMs = ((hours * 60) + minutes) * 60_000;
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 24 ||
      minutes < 0 || minutes > 59 || goalMs < 60_000 || goalMs > 86_400_000) {
    throw new RangeError('Defina uma meta entre 1 minuto e 24 horas.');
  }
  return goalMs;
}

function setActiveTheme(active) {
  document.body.classList.toggle('sleep-active', active);
  document.documentElement.style.colorScheme = active ? 'dark' : 'light';
}

function showGoalNotice() {
  elements.goalNotice.hidden = false;
  elements.goalNotice.focus({ preventScroll: true });
}

function renderActiveSession(now = Date.now()) {
  const session = state.activeSession;
  if (!session) return;
  const snapshot = sessionSnapshot(session, now);
  elements.sleepStatus.textContent = 'Modo sono ativo';
  elements.timer.textContent = formatDuration(snapshot.elapsedMs);
  elements.goalLabel.textContent = `Meta: ${formatDuration(session.goalMs)}`;
  elements.remaining.textContent = snapshot.goalReached
    ? describeDifference(snapshot.differenceMs)
    : `Faltam ${formatDuration(snapshot.remainingMs)}`;
  elements.progressBar.style.width = `${Math.max(2, snapshot.progress * 100)}%`;
  elements.startSleep.hidden = true;
  elements.stopSleep.hidden = false;
  elements.hours.disabled = true;
  elements.minutes.disabled = true;
  elements.demoMode.disabled = true;
  setActiveTheme(true);

  if (snapshot.goalReached && !session.goalAnnouncedAt) {
    state.activeSession = markGoalAnnounced(session, now);
    save();
    showGoalNotice();
  } else if (session.goalAnnouncedAt) {
    elements.goalNotice.hidden = false;
  }
}

function renderIdle() {
  if (state.activeSession) {
    renderActiveSession();
    return;
  }
  setActiveTheme(false);
  elements.sleepStatus.textContent = 'Pronto para descansar';
  elements.timer.textContent = '0s';
  elements.goalLabel.textContent = elements.demoMode.checked ? 'Meta de demonstração: 10s' : 'Configure sua meta';
  elements.remaining.textContent = 'O cronômetro permanece salvo ao recarregar a página.';
  elements.progressBar.style.width = '0%';
  elements.startSleep.hidden = false;
  elements.stopSleep.hidden = true;
  elements.hours.disabled = false;
  elements.minutes.disabled = false;
  elements.demoMode.disabled = false;
  elements.goalNotice.hidden = true;
}

function renderSummary() {
  const session = state.lastSession;
  elements.summary.hidden = !session;
  elements.wakePoll.hidden = !session || Boolean(session.wakeFeeling) || session.pollSkipped;
  if (!session) return;
  elements.summaryDuration.textContent = formatDuration(session.durationMs);
  elements.summaryGoal.textContent = formatDuration(session.goalMs);
  elements.summaryDifference.textContent = describeDifference(session.differenceMs);
}

function renderHistory() {
  elements.history.replaceChildren();
  if (!state.history.length) {
    const empty = document.createElement('li');
    empty.className = 'history-empty';
    empty.textContent = 'Nenhum teste encerrado neste navegador.';
    elements.history.appendChild(empty);
    return;
  }
  for (const session of state.history) {
    const item = document.createElement('li');
    const details = document.createElement('div');
    const title = document.createElement('strong');
    const meta = document.createElement('span');
    const feeling = document.createElement('span');
    title.textContent = formatDateTime(session.startedAt);
    meta.textContent = `${formatDuration(session.durationMs)} · ${describeDifference(session.differenceMs)}`;
    feeling.textContent = session.wakeFeeling ? `Ao acordar: ${session.wakeFeeling}` : 'Sensação não informada';
    details.append(title, meta);
    item.append(details, feeling);
    elements.history.appendChild(item);
  }
}

function render() {
  renderIdle();
  renderSummary();
  renderHistory();
}

function startTicker() {
  clearInterval(ticker);
  if (!state.activeSession) return;
  ticker = setInterval(() => renderActiveSession(), 250);
}

elements.startSleep.addEventListener('click', () => {
  try {
    state.activeSession = createSession({ goalMs: selectedGoalMs() });
    state.lastSession = null;
    save();
    render();
    startTicker();
  } catch (error) {
    elements.hours.focus();
    elements.remaining.textContent = error.message;
  }
});

elements.stopSleep.addEventListener('click', () => {
  if (!state.activeSession) return;
  const completed = finishSession(state.activeSession);
  state.activeSession = null;
  state.lastSession = completed;
  state.history = [completed, ...state.history.filter(item => item.id !== completed.id)].slice(0, 5);
  save();
  clearInterval(ticker);
  render();
  elements.summary.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

elements.demoMode.addEventListener('change', renderIdle);

elements.wakePoll.addEventListener('click', event => {
  const button = event.target.closest('button[data-feeling], button[data-skip]');
  if (!button || !state.lastSession) return;
  if (button.dataset.feeling) state.lastSession.wakeFeeling = button.dataset.feeling;
  if (button.dataset.skip !== undefined) state.lastSession.pollSkipped = true;
  state.history = state.history.map(item => item.id === state.lastSession.id ? { ...state.lastSession } : item);
  save();
  renderSummary();
  renderHistory();
});

elements.clearPrototype.addEventListener('click', () => {
  if (state.activeSession) return;
  state.lastSession = null;
  state.history = [];
  save();
  render();
});

window.addEventListener('pageshow', () => {
  render();
  startTicker();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.activeSession) renderActiveSession();
});

render();
startTicker();
