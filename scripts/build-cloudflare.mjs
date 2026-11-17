// Hospedagem estática: reutiliza a lista pública, nunca publica a raiz do repo.
import './build-mobile.mjs';
import { cp, readdir, stat, rm } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { webExcludedFiles } from './public-package.mjs';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');
// Captura antiga sem referência no site: preservar na fonte, não publicar.
for (const file of webExcludedFiles) await rm(resolve(output, file), { force: true });
for (const name of ['404.html', '_headers']) {
  await cp(resolve(root, 'deploy/cloudflare', name), resolve(output, name));
}
async function inspect(directory) {
  let count = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const name = relative(output, path).replaceAll('\\', '/');
    if (entry.isSymbolicLink() || /(^|\/)(\.env[^/]*|\.git|server|supabase|tests|exports|node_modules)(\/|$)|\.(sql|apk|jks|keystore)$/i.test(name)) {
      throw new Error(`Arquivo privado ou inválido no pacote: ${name}`);
    }
    if (entry.isDirectory()) count += await inspect(path);
    else {
      if ((await stat(path)).size > 25 * 1024 * 1024) throw new Error(`Asset maior que 25 MiB: ${name}`);
      count++;
    }
  }
  return count;
}
const count = await inspect(output);
if (count > 1000) throw new Error(`Upload manual limitado a 1000 arquivos: ${count}`);
console.log(`Cloudflare Pages: ${count} arquivos públicos em ${output}; 404 real e cabeçalhos de homologação.`);
