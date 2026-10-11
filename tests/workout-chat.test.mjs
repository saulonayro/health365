import test from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUT_CHAT_PROMPT, readWorkoutChatPrompt } from '../assets/js/features/workout-chat.js';
import { localIntent } from '../src/prisma/tools.js';

test('atalho de treino resolve só um modelo fixo, sem texto pessoal no URL', () => {
  assert.equal(readWorkoutChatPrompt('?pedido=cronograma'), WORKOUT_CHAT_PROMPT);
  assert.equal(readWorkoutChatPrompt('?pedido=outro&question=texto'), '');
  assert.equal(readWorkoutChatPrompt('?question=texto'), '');
  assert.equal(localIntent(WORKOUT_CHAT_PROMPT)?.kind, 'workout-request');
  assert.ok(WORKOUT_CHAT_PROMPT.length < 800);
});
