import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { Script } from 'node:vm';

const root = resolve(import.meta.dirname, '..');
const htmlFiles = readdirSync(root).filter((file) => extname(file) === '.html');
const missing = [];

for (const htmlFile of htmlFiles) {
  const html = readFileSync(resolve(root, htmlFile), 'utf8');
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  if (new Set(ids).size !== ids.length) missing.push(`${htmlFile}: IDs duplicados`);
  const scripts = [...html.matchAll(/<script\s+src=["']([^"']+)["']/g)].map(match => match[1]);
  if (new Set(scripts).size !== scripts.length) missing.push(`${htmlFile}: scripts duplicados`);
  const code = scripts.filter(path => existsSync(resolve(root, path))).map(path => readFileSync(resolve(root, path), 'utf8')).join('\n;\n');
  try { new Script(code, { filename: htmlFile }); } catch (error) { missing.push(error.message); }
  const createdIds = [...code.matchAll(/(?:\.id\s*=\s*['"]|\bid=['"])([^'"<>]+)['"]/g)].map(match => match[1]);
  const knownIds = new Set([...ids, ...createdIds]);
  for (const path of scripts.filter(path => !path.includes('vendor/') && !path.includes('js/mobile/'))) {
    const ownCode = readFileSync(resolve(root, path), 'utf8');
    for (const match of ownCode.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
      if (!knownIds.has(match[1])) missing.push(`${htmlFile}: ID inexistente ${match[1]} em ${path}`);
    }
  }
  if (scripts.includes('assets/js/core/supabase-client.js')) {
    for (const [first, second] of [['assets/vendor/supabase-js.js', 'assets/js/core/supabase-client.js'],
      ['assets/js/core/config.js', 'assets/js/core/supabase-client.js'], ['assets/js/core/supabase-client.js', 'assets/js/core/data-utils.js']]) {
      if (scripts.indexOf(first) < 0 || scripts.indexOf(second) < scripts.indexOf(first)) missing.push(`${htmlFile}: ordem de scripts inválida`);
    }
  }
  const stylesheets = [...html.matchAll(/<link\s+rel=["']stylesheet["']\s+href=["']([^"']+)["']/g)].map(match => match[1]);
  if (stylesheets.includes('assets/css/responsive.css') && stylesheets.at(-1) !== 'assets/css/responsive.css') {
    missing.push(`${htmlFile}: responsive.css precisa ser a última folha de estilo`);
  }
  const references = [...html.matchAll(/(?:href|src)=["']([^"'#?]+)["']/g)].map((match) => match[1]);
  for (const reference of references) {
    if (/^(?:https?:|data:|mailto:)/.test(reference)) continue;
    if (!existsSync(resolve(root, reference))) missing.push(`${htmlFile} -> ${reference}`);
  }
}

const required = [
  'assets/js/core/config.js', 'assets/js/core/supabase-client.js', 'manifest.json', 'sw.js',
  'assets/js/features/streak.js', 'assets/js/features/streak-widget.js',
  'assets/js/features/push-notifications.js',
  'assets/vendor/supabase-js.js', 'assets/vendor/chart-js.js',
  'assets/js/mobile/native-diagnostic.js', 'mobile-diagnostico.html',
  'atividade.html', 'capacitor.config.json', 'supabase/migrations/001_health365_complete.sql',
  'supabase/functions/send-streak-reminders/index.ts', 'supabase/verify_health365.sql',
  'android/app/src/main/assets/public/index.html',
  'android/app/src/main/assets/public/assets/js/mobile/native-diagnostic.js',
  'docs/CONFIGURAR-SUPABASE.md', 'docs/FASE-0-MOBILE-VIABILIDADE.md'
];
for (const file of required) if (!existsSync(resolve(root, file))) missing.push(`ausente: ${file}`);

if (missing.length) {
  console.error(`Falha no smoke test:\n${missing.map((item) => `- ${item}`).join('\n')}`);
  process.exit(1);
}

console.log(`Smoke test aprovado: ${htmlFiles.length} páginas e ${required.length} arquivos essenciais.`);

const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json')));
for (const icon of manifest.icons) if (!existsSync(resolve(root, icon.src))) throw new Error(`Ícone ausente: ${icon.src}`);
for (const folder of ['core', 'auth', 'features', 'pages']) {
  for (const file of readdirSync(resolve(root, 'assets/js', folder)).filter(file => file.endsWith('.js'))) {
    const source = readFileSync(resolve(root, 'assets/js', folder, file), 'utf8');
    new Script(source, { filename: file });
    if (/^(<<<<<<<|=======|>>>>>>>)/m.test(source)) throw new Error(`Conflito não resolvido: ${file}`);
    if (/supabaseAnonKey|SUPABASE_ANON_KEY/.test(source)) throw new Error(`Nome antigo de chave: ${file}`);
  }
}
console.log('Sintaxe, IDs literais, ordem de scripts, configuração e manifesto verificados.');
