// Servidor local real: apenas arquivos públicos. Não serve .env, .git, SQL ou código do servidor.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const publicRoots = ['pages/', 'assets/', 'prototipos/'];
const publicRootFiles = ['index.html', 'manifest.json', 'sw.js'];
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
export function createDevServer() {
  return createServer(async (req, res) => {
    try {
      if (![`localhost:${req.socket.localPort}`, `127.0.0.1:${req.socket.localPort}`].includes(req.headers.host)) { res.writeHead(403); res.end(); return; }
      const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
      if (req.method !== 'GET' || name.split(/[\/\\]/).some(part => part.startsWith('.') || part === '..') ||
          !(publicRootFiles.includes(name) || publicRoots.some(prefix => name.startsWith(prefix))) || !types[extname(name)]) {
        res.writeHead(404); res.end(); return;
      }
      const path = await realpath(resolve(root, name));
      if (!path.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
      const actual = path.slice(root.length + 1).replaceAll('\\', '/');
      if (actual.split('/').some(part => part.startsWith('.')) || !types[extname(actual)] ||
          !(publicRootFiles.includes(actual) || publicRoots.some(prefix => actual.startsWith(prefix)))) {
        res.writeHead(403); res.end(); return;
      }
      res.writeHead(200, { 'Content-Type': `${types[extname(name)]}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(await readFile(path));
    } catch { res.writeHead(404); res.end(); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  createDevServer().listen(5500, '127.0.0.1', () => console.log('Health365 local: http://localhost:5500 — somente arquivos públicos.'));
}
