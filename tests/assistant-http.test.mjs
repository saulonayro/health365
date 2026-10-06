import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer } from '../scripts/ai-test-server.mjs';
import { createDevServer } from '../scripts/dev-server.mjs';
import { createAssistant } from '../server/assistant.mjs';
import { request as httpRequest } from 'node:http';

async function withServer(server, run) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }); }
}
test('servidor de IA expõe status honesto, sem chave, e somente arquivos públicos', async () => {
  await withServer(createTestServer(createAssistant()), async base => {
    const status = await fetch(`${base}/api/assistant/status`);
    assert.equal(status.status, 200);
    assert.equal((await status.json()).ready, false);
    for (const path of ['/.env.local', '/.git/config', '/server/assistant.mjs', '/package.json', '/assets/../.env']) {
      assert.equal((await fetch(base + path)).status, 404);
    }
    const page = await fetch(`${base}/prototipos/assistente/index.html`);
    assert.equal(page.status, 200);
    assert.ok(page.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
    assert.equal(page.headers.get('cache-control'), 'no-store');
  });
});
test('origem externa, origem ausente, formato inválido e corpo excessivo não chegam à IA', async () => {
  await withServer(createTestServer({ status: () => ({}), ask: () => assert.fail('não deve chamar') }), async base => {
    const post = (headers, body = '{}') => fetch(`${base}/api/assistant/chat`, { method: 'POST', headers, body });
    assert.equal((await post({ Origin: 'https://outside.example', 'Content-Type': 'application/json' })).status, 403);
    assert.equal((await post({ 'Content-Type': 'application/json' })).status, 403);
    assert.equal((await post({ Origin: 'http://localhost:5500', 'Content-Type': 'text/plain' })).status, 403);
    assert.equal((await post({ Origin: 'http://localhost:5500', 'Content-Type': 'application/json' }, 'x'.repeat(5000))).status, 413);
    assert.equal((await post({ Origin: 'http://localhost:5500', 'Content-Type': 'application/json' }, 'not json')).status, 400);
    const hostStatus = await new Promise((resolve, reject) => {
      httpRequest(`${base}/api/assistant/status`, { headers: { Host: 'outside.example' } }, response => {
        response.resume(); resolve(response.statusCode);
      }).on('error', reject).end();
    });
    assert.equal(hostStatus, 403);
  });
});
test('CORS local é explícito, sessão é encaminhada somente ao verificador', async () => {
  let received;
  await withServer(createTestServer({ status: () => ({}), ask: async (...args) => { received = args; return { status: 401, body: { message: 'Entre na conta.' } }; } }), async base => {
    const options = await fetch(`${base}/api/assistant/chat`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5500' } });
    assert.equal(options.status, 204);
    assert.equal(options.headers.get('access-control-allow-origin'), 'http://localhost:5500');
    const response = await fetch(`${base}/api/assistant/chat`, { method: 'POST', headers: { Origin: 'http://localhost:5500', 'Content-Type': 'application/json', Authorization: 'Bearer test-only' }, body: JSON.stringify({ question: 'sono', consent: true }) });
    assert.equal(response.status, 401);
    assert.equal(received[1], 'test-only');
    assert.equal((await response.json()).message, 'Entre na conta.');
    assert.ok(!JSON.stringify(await (await fetch(`${base}/api/assistant/status`)).json()).includes('test-only'));
  });
});
test('servidor público local não expõe credenciais, fontes do backend, SQL ou repositório', async () => {
  await withServer(createDevServer(), async base => {
    for (const path of ['/.env.local', '/.git/config', '/server/assistant.mjs', '/scripts/dev-server.mjs', '/package.json', '/supabase/config.toml', '/assets/.env', '/prototipos/%2e%2e%5c.env.local']) {
      assert.equal((await fetch(base + path)).status, 404);
    }
    assert.equal((await fetch(`${base}/pages/relatorios.html`)).status, 200);
    assert.equal((await fetch(`${base}/prototipos/assistente/index.html`)).status, 200);
  });
});
