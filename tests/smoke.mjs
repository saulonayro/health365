import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, relative, resolve } from 'node:path';
import { Script } from 'node:vm';

const root = resolve(import.meta.dirname, '..');
const htmlFiles = [
  'index.html',
  ...readdirSync(resolve(root, 'pages'))
    .filter((file) => extname(file) === '.html')
    .map((file) => `pages/${file}`)
];
const missing = [];

for (const htmlFile of htmlFiles) {
  const htmlPath = resolve(root, htmlFile);
  const htmlDirectory = dirname(htmlPath);
  const html = readFileSync(htmlPath, 'utf8');
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  if (new Set(ids).size !== ids.length) missing.push(`${htmlFile}: IDs duplicados`);
  const scripts = [...html.matchAll(/<script\s+src=["']([^"']+)["']/g)].map(match => match[1]);
  if (new Set(scripts).size !== scripts.length) missing.push(`${htmlFile}: scripts duplicados`);
  const normalizedScripts = scripts.map(path => relative(root, resolve(htmlDirectory, path)).replaceAll('\\', '/'));
  const code = normalizedScripts.filter(path => existsSync(resolve(root, path))).map(path => readFileSync(resolve(root, path), 'utf8')).join('\n;\n');
  try { new Script(code, { filename: htmlFile }); } catch (error) { missing.push(error.message); }
  const createdIds = [...code.matchAll(/(?:\.id\s*=\s*['"]|\bid=['"])([^'"<>]+)['"]/g)].map(match => match[1]);
  const knownIds = new Set([...ids, ...createdIds]);
  // O bundle React é verificado pelo build; seus IDs pertencem ao JSX, não ao HTML estático.
  for (const path of normalizedScripts.filter(path => !path.includes('vendor/') && !path.includes('js/mobile/') && !path.endsWith('prisma-ui.js'))) {
    const ownCode = readFileSync(resolve(root, path), 'utf8');
    for (const match of ownCode.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
      if (!knownIds.has(match[1])) missing.push(`${htmlFile}: ID inexistente ${match[1]} em ${path}`);
    }
  }
  if (normalizedScripts.includes('assets/js/core/supabase-client.js')) {
    for (const [first, second] of [['assets/vendor/supabase-js.js', 'assets/js/core/supabase-client.js'],
      ['assets/js/core/config.js', 'assets/js/core/supabase-client.js'], ['assets/js/core/supabase-client.js', 'assets/js/core/data-utils.js']]) {
      if (second.endsWith('data-utils.js') && !normalizedScripts.includes(second)) continue;
      if (normalizedScripts.indexOf(first) < 0 || normalizedScripts.indexOf(second) < normalizedScripts.indexOf(first)) missing.push(`${htmlFile}: ordem de scripts inválida`);
    }
  }
  const stylesheets = [...html.matchAll(/<link\s+rel=["']stylesheet["']\s+href=["']([^"']+)["']/g)].map(match => match[1]);
  const normalizedStylesheets = stylesheets.map(path => relative(root, resolve(htmlDirectory, path)).replaceAll('\\', '/'));
  if (normalizedStylesheets.includes('assets/css/responsive.css') && normalizedStylesheets.at(-1) !== 'assets/css/responsive.css') {
    missing.push(`${htmlFile}: responsive.css precisa ser a última folha de estilo`);
  }
  const references = [...html.matchAll(/(?:href|src)=["']([^"'#?]+)["']/g)].map((match) => match[1]);
  for (const reference of references) {
    if (/^(?:https?:|data:|mailto:)/.test(reference)) continue;
    if (!existsSync(resolve(htmlDirectory, reference))) missing.push(`${htmlFile} -> ${reference}`);
  }
}

const required = [
  'assets/js/core/config.js', 'assets/js/core/supabase-client.js', 'manifest.json', 'sw.js',
  'assets/js/core/auth-captcha.js', 'assets/js/auth/google-login.js',
  'assets/js/features/streak.js', 'assets/js/features/streak-widget.js',
  'assets/js/features/push-notifications.js',
  'assets/vendor/supabase-js.js', 'assets/vendor/chart-js.js',
  'assets/js/mobile/native-diagnostic.js', 'pages/mobile-diagnostico.html',
  'assets/js/mobile/local-notifications.js',
  'pages/atividade.html', 'capacitor.config.json', 'supabase/legacy/001_health365_complete.sql',
  'supabase/functions/send-streak-reminders/index.ts', 'supabase/legacy/verify_health365.sql',
  'android/app/src/main/assets/public/index.html',
  'android/app/src/main/assets/public/pages/dashboard.html',
  'android/app/src/main/assets/public/assets/js/mobile/local-notifications.js',
  'docs/CONFIGURAR-SUPABASE.md', 'docs/SEGURANCA-E-PRIVACIDADE.md'
];
const packagedDiagnostic = 'android/app/src/main/assets/public/pages/mobile-diagnostico.html';
if (existsSync(resolve(root, packagedDiagnostic))) missing.push(`ferramenta local de diagnóstico não deve ir no APK: ${packagedDiagnostic}`);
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
    // Rodapé e camadas de sono, treinos e alimentação usam módulos ES reais.
    if (['site-footer.js', 'workout-file-draft.js', 'sono.js', 'sleep-mode.js', 'sleep-engine.js', 'sleep-sync.js', 'exercise-sync.js', 'workout-plans.js', 'workout-models.js', 'workout-chat.js', 'workout-routes.js', 'workout-session.js', 'workout-session-ui.js', 'treinos.js', 'treino-editar.js', 'nutrition-catalog.js', 'nutrition-data.js', 'nutrition-knowledge.js', 'nutrition-chat.js', 'calorie-meals.js', 'alimentacao.js'].includes(file)) {
      const { transformSync } = await import('esbuild');
      transformSync(source, { loader: 'js', format: 'esm', sourcefile: file });
    } else if (['conta.js','account-services.js','account-sessions.js','weekly-comparison.js','community.js','achievement-story.js','friends.js','friends-ui.js'].includes(file)) {
      const { transformSync } = await import('esbuild');transformSync(source,{loader:'js',format:'esm',sourcefile:file});
    } else new Script(source, { filename: file });
    if (/^(<<<<<<<|=======|>>>>>>>)/m.test(source)) throw new Error(`Conflito não resolvido: ${file}`);
    if (/supabaseAnonKey|SUPABASE_ANON_KEY/.test(source)) throw new Error(`Nome antigo de chave: ${file}`);
  }
}
console.log('Sintaxe, IDs literais, ordem de scripts, configuração e manifesto verificados.');
