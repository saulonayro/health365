import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createAssistant } from '../server/assistant.mjs';
import { createPrismaStore } from '../server/prisma-store.mjs';

const root = resolve(import.meta.dirname, '..');
const origins = new Set(['http://localhost:5500', 'http://127.0.0.1:5500', 'http://localhost:5510', 'http://127.0.0.1:5510']);
const publicFiles = new Set(['prototipos/assistente/index.html', 'prototipos/assistente/assistente.css', 'prototipos/assistente/assistente.js',
  'assets/css/paleta-profissional.css', 'assets/vendor/supabase-js.js', 'assets/js/core/config.js',
  'assets/js/core/supabase-client.js', 'assets/js/core/icons.js', 'assets/icons/ui-icons.svg']);
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

export function createTestServer(api) {
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    const port = req.socket.localPort;
    if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host) || (origin && !origins.has(origin))) {
      res.writeHead(403); return res.end();
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/assistant/')) {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.writeHead(204); return res.end();
    }
    if (req.method === 'GET' && url.pathname === '/api/assistant/status') return send(200, api.status());
    const action = url.pathname.slice('/api/assistant/'.length);
    if (req.method === 'POST' && ['chat','preferences','settings','history','clear','activity'].includes(action) && url.pathname.startsWith('/api/assistant/')) {
      if (!origin || !req.headers['content-type']?.startsWith('application/json')) return send(403, { message: 'Origem ou formato de requisição inválido.' });
      let bytes = 0, chunks = [];
      try {
        for await (const chunk of req) { bytes += chunk.length; if (bytes > 4096) return send(413, { message: 'Pergunta muito longa.' }); chunks.push(chunk); }
        const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const controller = new AbortController();
        res.on('close', () => { if (!res.writableEnded) controller.abort(); });
        const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || '';
        const answer = action === 'chat' ? await api.ask(payload, token, controller.signal) : await api.manage(action,payload,token,controller.signal);
        if (!res.destroyed) send(answer.status, answer.body);
      } catch { if (!res.destroyed) send(400, { message: 'Requisição inválida.' }); }
      return;
    }
    if (req.method !== 'GET') return send(405, { message: 'Método não permitido.' });
    const relative = url.pathname === '/' ? 'prototipos/assistente/index.html' : url.pathname.slice(1);
    if (!publicFiles.has(relative)) return send(404, { message: 'Página indisponível neste servidor de teste.' });
    try {
      const path = await realpath(resolve(root, relative));
      if (!path.startsWith(root + sep) || !publicFiles.has(path.slice(root.length + 1).replaceAll('\\', '/'))) return send(403, { message: 'Acesso negado.' });
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://qvlrehdgsdlpgjyhllbc.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
      res.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' });
      res.end(await readFile(path));
    } catch { send(404, { message: 'Arquivo não encontrado.' }); }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const publicConfig = await readFile(resolve(root, 'assets/js/core/config.js'), 'utf8');
  const config={ apiKey: process.env.GROQ_API_KEY || '', freeTierConfirmed: process.env.GROQ_FREE_TIER_CONFIRMED === 'true',
    supabaseUrl: publicConfig.match(/supabaseUrl:\s*'([^']+)'/)?.[1], publishableKey: publicConfig.match(/supabasepublishablekey:\s*'([^']+)'/)?.[1] };
  const api = createAssistant(config,{store:createPrismaStore(config)});
  createTestServer(api).listen(5510, '127.0.0.1', () => console.log('Painel de teste: http://localhost:5510/prototipos/assistente/index.html — apenas neste computador.'));
}
