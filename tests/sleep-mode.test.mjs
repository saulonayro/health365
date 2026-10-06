import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSession,
  describeDifference,
  finishSession,
  formatDuration,
  markGoalAnnounced,
  parsePrototypeState,
  sessionSnapshot
} from '../assets/js/features/sleep-engine.js';

test('modo sono calcula andamento antes e depois da meta', () => {
  const session = createSession({ now: 1_000, goalMs: 10_000, id: 'test-1' });
  assert.deepEqual(sessionSnapshot(session, 7_000), {
    elapsedMs: 6_000,
    remainingMs: 4_000,
    differenceMs: -4_000,
    goalReached: false,
    progress: 0.6
  });
  const exceeded = sessionSnapshot(session, 13_000);
  assert.equal(exceeded.goalReached, true);
  assert.equal(exceeded.differenceMs, 2_000);
  assert.equal(exceeded.progress, 1);
});

test('aviso da meta é registrado apenas depois de alcançá-la', () => {
  const session = createSession({ now: 1_000, goalMs: 10_000 });
  assert.equal(markGoalAnnounced(session, 10_000), session);
  const marked = markGoalAnnounced(session, 11_000);
  assert.equal(marked.goalAnnouncedAt, 11_000);
  assert.equal(markGoalAnnounced(marked, 12_000), marked);
});

test('encerramento preserva duração, diferença e não inventa qualidade', () => {
  const session = createSession({ now: 5_000, goalMs: 10_000, id: 'test-2' });
  const result = finishSession(session, 17_500);
  assert.equal(result.durationMs, 12_500);
  assert.equal(result.differenceMs, 2_500);
  assert.equal(result.goalReached, true);
  assert.equal(result.wakeFeeling, null);
});

test('estado local inválido é descartado com segurança', () => {
  assert.deepEqual(parsePrototypeState('{quebrado'), { activeSession: null, lastSession: null, history: [] });
  assert.deepEqual(parsePrototypeState(''), { activeSession: null, lastSession: null, history: [] });
});

test('formatação diferencia falta e excesso', () => {
  assert.equal(formatDuration(3_661_000), '1h 01min 01s');
  assert.equal(describeDifference(-60_000), '1min 00s abaixo da meta');
  assert.equal(describeDifference(2_000), '2s acima da meta');
});

test('meta fora dos limites e timestamps inválidos são rejeitados', () => {
  assert.throws(() => createSession({ now: 1_000, goalMs: 0 }), /meta/i);
  assert.throws(() => createSession({ now: -1, goalMs: 10_000 }), /timestamp/i);
  assert.throws(() => createSession({ now: 1_000, goalMs: 86_400_001 }), /meta/i);
});
