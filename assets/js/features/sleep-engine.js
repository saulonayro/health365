const MIN_GOAL_MS = 1_000;
const MAX_GOAL_MS = 24 * 60 * 60 * 1_000;

function validTimestamp(value, field) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new TypeError(`${field} deve ser um timestamp válido.`);
  }
  return Math.trunc(timestamp);
}

export function normalizeGoalMs(value) {
  const goalMs = Number(value);
  if (!Number.isFinite(goalMs) || goalMs < MIN_GOAL_MS || goalMs > MAX_GOAL_MS) {
    throw new RangeError('A meta deve ficar entre 1 segundo e 24 horas.');
  }
  return Math.trunc(goalMs);
}

export function createSession({ now = Date.now(), goalMs, id } = {}) {
  const startedAt = validTimestamp(now, 'now');
  return {
    id: id || `sleep-${startedAt}`,
    startedAt,
    goalMs: normalizeGoalMs(goalMs),
    goalAnnouncedAt: null
  };
}

export function sessionSnapshot(session, now = Date.now()) {
  if (!session || typeof session !== 'object') {
    throw new TypeError('Sessão de sono inválida.');
  }
  const startedAt = validTimestamp(session.startedAt, 'startedAt');
  const currentTime = Math.max(startedAt, validTimestamp(now, 'now'));
  const goalMs = normalizeGoalMs(session.goalMs);
  const elapsedMs = currentTime - startedAt;
  return {
    elapsedMs,
    remainingMs: Math.max(0, goalMs - elapsedMs),
    differenceMs: elapsedMs - goalMs,
    goalReached: elapsedMs >= goalMs,
    progress: Math.min(1, elapsedMs / goalMs)
  };
}

export function markGoalAnnounced(session, now = Date.now()) {
  const snapshot = sessionSnapshot(session, now);
  if (!snapshot.goalReached || session.goalAnnouncedAt) return session;
  return { ...session, goalAnnouncedAt: validTimestamp(now, 'now') };
}

export function finishSession(session, now = Date.now()) {
  const endedAt = Math.max(
    validTimestamp(session?.startedAt, 'startedAt'),
    validTimestamp(now, 'now')
  );
  const snapshot = sessionSnapshot(session, endedAt);
  return {
    id: session.id,
    startedAt: session.startedAt,
    endedAt,
    goalMs: session.goalMs,
    durationMs: snapshot.elapsedMs,
    differenceMs: snapshot.differenceMs,
    goalReached: snapshot.goalReached,
    wakeFeeling: null,
    pollSkipped: false
  };
}

export function formatDuration(value, { includeSeconds = true, digital = false } = {}) {
  const totalSeconds = Math.max(0, Math.floor(Number(value) / 1_000) || 0);
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  if (digital) return [hours,minutes,seconds].map(part=>String(part).padStart(2,'0')).join(':');
  const parts = [];
  if (hours) parts.push(`${hours}h`);
  if (minutes || hours) parts.push(`${String(minutes).padStart(hours ? 2 : 1, '0')}min`);
  if (includeSeconds || parts.length === 0) parts.push(`${String(seconds).padStart(parts.length ? 2 : 1, '0')}s`);
  return parts.join(' ');
}

export function describeDifference(differenceMs) {
  const magnitude = Math.abs(Number(differenceMs) || 0);
  if (magnitude < 1_000) return 'Meta atingida exatamente';
  return `${formatDuration(magnitude)} ${differenceMs > 0 ? 'acima' : 'abaixo'} da meta`;
}

export function parsePrototypeState(rawValue) {
  const empty = { activeSession: null, lastSession: null, history: [] };
  if (!rawValue) return empty;
  try {
    const parsed = JSON.parse(rawValue);
    const history = Array.isArray(parsed.history) ? parsed.history.slice(0, 5) : [];
    let activeSession = null;
    if (parsed.activeSession) {
      sessionSnapshot(parsed.activeSession, Date.now());
      activeSession = parsed.activeSession;
    }
    return {
      activeSession,
      lastSession: parsed.lastSession && typeof parsed.lastSession === 'object' ? parsed.lastSession : null,
      history
    };
  } catch {
    return empty;
  }
}
