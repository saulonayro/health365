import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Exclusões deliberadas somente do site. O APK mantém os assets originais.
export const webExcludedFiles = ['assets/images/Captura de tela 2025-07-21 074350.png'];
const normalized = path => path.replaceAll('\\', '/');
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const privatePath = /(^|\/)(\.env[^/]*|\.git|backups|server|supabase|tests|exports|node_modules)(\/|$)|\.(sql|h365backup|apk|jks|keystore|pem|key)$/i;

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (lstatSync(path).isSymbolicLink()) throw new Error('Link simbólico não distribuível: ' + path);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

export function verifyPublicPackage(root, destination, profile) {
  if (!['mobile', 'web'].includes(profile)) throw new Error('Perfil de pacote inválido.');
  const output = resolve(root, destination);
  const files = ['index.html', 'manifest.json', 'sw.js',
    ...readdirSync(join(root, 'pages')).filter(name => name.endsWith('.html')).map(name => 'pages/' + name),
    ...walk(join(root, 'assets')).map(path => normalized(relative(root, path)))];
  const expected = files.filter(file => profile !== 'web' || !webExcludedFiles.includes(file));
  for (const file of expected) {
    const copy = join(output, file);
    if (!existsSync(copy) || hash(join(root, file)) !== hash(copy)) {
      throw new Error(`${destination}/${file}: cópia ausente/desatualizada (${profile}).`);
    }
  }
  if (profile === 'web') {
    for (const file of webExcludedFiles) {
      if (existsSync(join(output, file))) throw new Error('Asset excluído ainda publicado: ' + file);
    }
    for (const file of ['404.html', '_headers']) {
      if (!existsSync(join(output, file)) || hash(join(root, 'deploy/cloudflare', file)) !== hash(join(output, file))) {
        throw new Error('Configuração Cloudflare ausente/desatualizada: ' + file);
      }
    }
  }
  const packed = walk(output).map(path => normalized(relative(output, path)));
  for (const file of packed) {
    if (privatePath.test(file)) throw new Error('Arquivo não distribuível empacotado: ' + file);
  }
  return { profile, sourceFiles: expected.length, packedFiles: packed.length };
}
