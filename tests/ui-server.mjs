import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

// Servidor EXCLUSIVO de testes: substitui o SDK por um dublê, nunca se conecta ao Supabase.
const root = resolve(import.meta.dirname, '..');
const pages = ['index.html', ...(await readdir(resolve(root, 'pages'))).filter(file => file.endsWith('.html')).map(file => `pages/${file}`)];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    const name = decodeURIComponent(url.pathname).slice(1) || 'index.html';
    const path = resolve(root, name);
    if (request.method !== 'GET' || !path.startsWith(root + sep) ||
      !(pages.includes(name) || ['manifest.json', 'sw.js'].includes(name) || name.startsWith('assets/') ||
        name.startsWith('prototipos/') || name === 'tests/ui-fixture.js')) {
      response.writeHead(404); response.end(); return;
    }
    let content = await readFile(path);
    if (name.endsWith('.html')) {
      content = content.toString().replace('src="../assets/vendor/supabase-js.js"', 'src="../tests/ui-fixture.js"')
        .replace(/<script(?: defer)? src="\.\.\/assets\/js\/core\/app.js"><\/script>/g, '')
        .replace(/<body([^>]*)>/, '<body$1><p style="position:fixed;bottom:0;left:0;z-index:1000;pointer-events:none;padding:4px;background:#fff0bd;color:#362b00;margin:0;font-size:10px" role="status">TESTE LOCAL · dados fictícios · sem conexão ao banco</p>');
    }
    const readers=name==='pages/treinos-arquivos.html'||name.startsWith('assets/vendor/workout-readers/');
    // Apenas a ferramenta de leitura usa workers/WASM e busca modelos locais; continua sem conexão a APIs reais.
    const policy=readers?"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src http://127.0.0.1:4173/assets/vendor/workout-readers/; worker-src http://127.0.0.1:4173/assets/vendor/workout-readers/":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; worker-src 'none'";
    response.writeHead(200, { 'Content-Type': (mime[extname(name)] || 'application/octet-stream') + '; charset=utf-8',
      'Cache-Control': 'no-store', 'Content-Security-Policy': policy });
    response.end(content);
  } catch { response.writeHead(404); response.end(); }
});
server.listen(4173, '127.0.0.1', () => console.log('Health365 TESTE LOCAL isolado: http://127.0.0.1:4173/pages/dashboard.html'));
