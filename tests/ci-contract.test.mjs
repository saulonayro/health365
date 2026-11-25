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
  assert.match(workflow,/pnpm audit --audit-level=moderate/);
  assert.ok(!/secrets\.|pull_request_target|continue-on-error|--allow-no-tests/.test(workflow));
});

test('Cloudflare Pages aplica HSTS sem estender a subdomínios',()=>{
  const headers=readFileSync(new URL('../deploy/cloudflare/_headers',import.meta.url),'utf8');
  assert.match(headers,/Strict-Transport-Security:\s*max-age=31536000(?:\s|$)/i);
  assert.doesNotMatch(headers,/Strict-Transport-Security:[^\n]*includeSubDomains/i);
  assert.doesNotMatch(headers,/Strict-Transport-Security:[^\n]*preload/i);
  assert.match(headers,/Content-Security-Policy:\s*base-uri 'self'; object-src 'none'; frame-ancestors 'none'/i);
});

test('ferramentas de desenvolvimento corrigem avisos corrigíveis sem suprimir avisos',()=>{
  const workspace=readFileSync(new URL('../pnpm-workspace.yaml',import.meta.url),'utf8');
  assert.match(workspace,/uuid@\^7\.0\.3:\s*11\.1\.1/);
  assert.match(workspace,/rimraf@\^6\.0\.1:\s*6\.1\.4/);
  const workflow=readFileSync(new URL('../.github/workflows/validate.yml',import.meta.url),'utf8');
  assert.doesNotMatch(workflow,/pnpm audit[^\n]*--ignore/);
});
