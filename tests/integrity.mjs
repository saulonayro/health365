import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { transform } from 'esbuild';
import { verifyPublicPackage } from '../scripts/public-package.mjs';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const walk = path => readdirSync(path, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(path, entry.name)) : [join(path, entry.name)]);
const pages = [
    'index.html',
    ...readdirSync(resolve(root, 'pages')).filter(name => name.endsWith('.html')).map(name => `pages/${name}`)
];
const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
for (const page of pages) {
    const html = read(page).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '<$1></$1>');
    const stack = [];
    for (const match of html.matchAll(/<(\/)?([a-z][a-z0-9-]*)\b[^>]*>/gi)) {
        const tag = match[2].toLowerCase();
        if (voids.has(tag) || /\/>$/.test(match[0])) continue;
        if (!match[1]) stack.push(tag);
        else if (stack.pop() !== tag) throw new Error(`${page}: fechamento de ${tag} fora de ordem`);
    }
    if (stack.length) throw new Error(`${page}: tags não fechadas ${stack.join(', ')}`);
}
const cssFiles = walk(resolve(root, 'assets/css')).filter(path => path.endsWith('.css'));
for (const path of cssFiles) {
    const result = await transform(readFileSync(path, 'utf8'), { loader: 'css', sourcefile: path });
    if (result.warnings.length) throw new Error(`${path}: ${result.warnings.map(w => w.text).join('; ')}`);
}
for (const path of walk(resolve(root, 'src')).filter(path => /\.(js|jsx)$/.test(path))) {
    await transform(readFileSync(path, 'utf8'), { loader: path.endsWith('.jsx') ? 'jsx' : 'js', sourcefile: path });
}
for (const path of walk(resolve(root, 'supabase/functions')).filter(path => path.endsWith('.ts'))) {
    await transform(readFileSync(path, 'utf8'), { loader: 'ts', sourcefile: path });
}
const mode = process.argv[2];
if (process.argv.length > 3 || (mode && !['--web', '--mobile'].includes(mode))) throw new Error('Uso: node tests/integrity.mjs [--web|--mobile]');
const targets = mode ? [['dist', mode.slice(2)]] : [
    ['dist', existsSync(resolve(root, 'dist/_headers')) ? 'web' : 'mobile'],
    ['android/app/src/main/assets/public', 'mobile']
];
for (const [destination, profile] of targets) {
    const result = verifyPublicPackage(root, destination, profile);
    console.log(`Pacote ${profile}: ${result.sourceFiles} arquivos públicos conferidos em ${destination}; sem caminhos privados.`);
}
console.log(`Integridade: ${pages.length} HTMLs balanceados; ${cssFiles.length} CSSs e fontes JS/TS analisados.`);
