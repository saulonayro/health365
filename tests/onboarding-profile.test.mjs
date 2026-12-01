import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';

test('medidas corporais não bloqueiam onboarding nem edição do perfil', () => {
  const onboarding = new JSDOM(read('pages/onboarding.html'));
  const profile = new JSDOM(read('pages/perfil.html'));
  try {
    for (const [doc, ids] of [[onboarding.window.document, ['altura', 'peso']], [profile.window.document, ['editAltura', 'editPeso']]]) {
      for (const id of ids) {
        const input = doc.getElementById(id);
        assert.ok(input, `${id} permanece disponível para quem quiser informar`);
        assert.equal(input.required, false, `${id} não deve bloquear o fluxo`);
        const label = input.closest('label') || doc.querySelector(`label[for="${id}"]`);
        assert.match(label?.textContent || '', /opcional/i, `${id} deve explicar que é opcional`);
      }
    }
    for (const id of ['metaAgua', 'metaSono', 'metaExercicio']) {
      assert.equal(onboarding.window.document.getElementById(id).required, false, `${id} deve ser ajustável sem bloquear a conclusão`);
      const label = onboarding.window.document.querySelector(`label[for="${id}"]`);
      assert.match(label?.textContent || '', /opcional/i, `${id} deve indicar claramente que é opcional`);
    }
  } finally { onboarding.window.close(); profile.window.close(); }
});

test('migração mantém perfil completo sem exigir altura ou peso', () => {
  const migration = read('supabase/migrations/20261126233437_profile-body-measures-optional.sql');
  const baseline = read('supabase/sql/01-instalar-health365.sql');
  assert.match(migration, /drop constraint if exists profiles_complete/i);
  assert.match(migration, /add constraint profiles_complete check/i);
  assert.match(migration, /length\(nome\)\s*>=\s*2[\s\S]*data_nascimento is not null[\s\S]*genero is not null/i);
  assert.doesNotMatch(migration, /altura is not null|peso is not null/i);
  assert.doesNotMatch(baseline, /altura is not null|peso is not null/i);
});
