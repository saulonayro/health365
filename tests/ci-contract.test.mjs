import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ciChecks, runCi } from '../scripts/verify-ci.mjs';

test('roteiro de CI é sequencial e não continua depois de falha',async()=>{
  const seen=[];
  await assert.rejects(runCi(async args=>{seen.push(args);if(seen.length===2)throw new Error('fixture failure');}),/fixture failure/);
  assert.equal(seen.length,2);
});
test('CI cobre SQL, restauração e ambos os contratos de pacote sem publicação',()=>{
  const commands=ciChecks.map(([,args])=>args.join(' '));
  for(const command of ['tests/sql/security.mjs','tests/sql/backup.mjs','tests/sql/restore.mjs',
    'scripts/build-mobile.mjs','scripts/build-cloudflare.mjs','tests/integrity.mjs --web','tests/integrity.mjs --mobile']) {
    assert.ok(commands.includes(command),command);
  }
  assert.ok(!commands.some(command=>/deploy|--restore|--backup|push|gradlew/.test(command)));
  const workflow=readFileSync(new URL('../.github/workflows/validate.yml',import.meta.url),'utf8');
  assert.match(workflow,/contents: read/);
  assert.match(workflow,/persist-credentials: false/);
  assert.match(workflow,/pull_request:/);
  assert.match(workflow,/pnpm verify:ci/);
  assert.match(workflow,/--frozen-lockfile/);
  assert.ok(!/secrets\.|pull_request_target|continue-on-error|--allow-no-tests/.test(workflow));
});
