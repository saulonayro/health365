import { createServer } from 'node:http';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Servidor EXCLUSIVO de testes: substitui o SDK por um dublê, nunca se conecta ao Supabase.
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
export async function createUiServer({ root = resolve(import.meta.dirname, '..') } = {}) {
const canonicalRoot = await realpath(root);
const pages = ['index.html', ...(await readdir(resolve(canonicalRoot, 'pages'))).filter(file => file.endsWith('.html')).map(file => `pages/${file}`)];
const allowed = name => !name.includes('\\') && !name.includes('\0') &&
  !name.split('/').some(part => part.startsWith('.')) &&
  (pages.includes(name) || ['manifest.json', 'sw.js'].includes(name) || name.startsWith('assets/') ||
   name.startsWith('prototipos/') || ['tests/ui-fixture.js','tests/settings-ui-fixture.js','tests/login-ui-fixture.js'].includes(name));
return createServer(async (request, response) => {
  try {
    if (![`localhost:${request.socket.localPort}`, `127.0.0.1:${request.socket.localPort}`].includes(request.headers.host)) {
      response.writeHead(403); response.end(); return;
    }
    if (request.method !== 'GET' || !request.url.startsWith('/') || request.url.startsWith('//') || request.url.includes('\\')) {
      response.writeHead(404); response.end(); return;
    }
    const url = new URL(request.url, 'http://127.0.0.1');
    const name = decodeURIComponent(url.pathname).slice(1) || 'index.html';
    if (!allowed(name)) {
      response.writeHead(404); response.end(); return;
    }
    const path = await realpath(resolve(canonicalRoot, name));
    const actual = path.slice(canonicalRoot.length + 1).replaceAll('\\', '/');
    if (!path.startsWith(canonicalRoot + sep) || !allowed(actual)) {
      response.writeHead(403); response.end(); return;
    }
    let content = await readFile(path);
    if (name.endsWith('.html')) {
      content = content.toString().replace('src="../assets/vendor/supabase-js.js"', 'src="../tests/ui-fixture.js"')
        .replace(/(<script(?: defer)? src="\.\.\/assets\/js\/features\/push-notifications.js"><\/script>)/, '$1<script src="../tests/settings-ui-fixture.js"></script>')
        .replace('<script defer src="../assets/js/pages/preferences.js"></script>', '<script defer src="../tests/settings-ui-fixture.js"></script><script defer src="../assets/js/pages/preferences.js"></script>')
        .replace('<script src="../assets/js/auth/entrar.js"></script>', '<script src="../tests/login-ui-fixture.js"></script><script src="../assets/js/auth/entrar.js"></script>')
        .replace(/<script(?: defer)? src="\.\.\/assets\/js\/core\/app.js"><\/script>/g, '')
        .replace(/<body([^>]*)>/, '<body$1><p style="position:fixed;bottom:0;left:0;z-index:1000;pointer-events:none;padding:4px;background:#fff0bd;color:#362b00;margin:0;font-size:10px" role="status">TESTE LOCAL · dados fictícios · sem conexão ao banco</p>');
    }
    const readers=name==='pages/treinos-arquivos.html'||name.startsWith('assets/vendor/workout-readers/');
    // Apenas a ferramenta de leitura usa workers/WASM e busca modelos locais; continua sem conexão a APIs reais.
    const readerRoot=`http://${request.headers.host}/assets/vendor/workout-readers/`;
    const policy=readers?`default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src ${readerRoot}; worker-src ${readerRoot}`:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; worker-src 'none'";
    response.writeHead(200, { 'Content-Type': (mime[extname(name)] || 'application/octet-stream') + '; charset=utf-8',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': policy });
    response.end(content);
  } catch { response.writeHead(404); response.end(); }
});
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  (await createUiServer()).listen(4173, '127.0.0.1', () => console.log('Health365 TESTE LOCAL isolado: http://127.0.0.1:4173/pages/dashboard.html'));
}
