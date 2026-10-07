import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import tailwindConfig from '../tailwind.config.cjs';

const root = resolve(import.meta.dirname, '..');
const outputDirectory = resolve(root, 'assets', 'vendor');
const mobileOutputDirectory = resolve(root, 'assets', 'js', 'mobile');

await Promise.all([
  mkdir(outputDirectory, { recursive: true }),
  mkdir(mobileOutputDirectory, { recursive: true })
]);

const common = {
  bundle: true,
  format: 'iife',
  minify: true,
  sourcemap: false,
  target: ['chrome60', 'safari13']
};

await Promise.all([
  build({ ...common, entryPoints: [resolve(root, 'src/prisma/index.jsx')],
    outfile: resolve(root, 'assets/js/features/prisma-ui.js'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } }),
  build({
    ...common,
    entryPoints: [resolve(root, 'src', 'vendor', 'supabase-entry.js')],
    outfile: resolve(outputDirectory, 'supabase-js.js')
  }),
  build({
    ...common,
    entryPoints: [resolve(root, 'src', 'vendor', 'chart-entry.js')],
    outfile: resolve(outputDirectory, 'chart-js.js')
  }),
  build({
    ...common,
    entryPoints: [resolve(root, 'src', 'mobile', 'native-diagnostic.js')],
    outfile: resolve(mobileOutputDirectory, 'native-diagnostic.js')
  }),
  build({
    ...common,
    entryPoints: [resolve(root, 'src', 'mobile', 'local-notifications-bridge.js')],
    outfile: resolve(mobileOutputDirectory, 'local-notifications.js')
  }),
  build({
    ...common,
    entryPoints: [resolve(root, 'src', 'mobile', 'google-login-bridge.js')],
    outfile: resolve(mobileOutputDirectory, 'google-login.js')
  })
]);

console.log('Bundles locais do Health365 gerados.');
const styles = await postcss([tailwindcss(tailwindConfig)]).process(await readFile(resolve(root, 'src/prisma/styles.css'), 'utf8'), { from: resolve(root, 'src/prisma/styles.css') });
await writeFile(resolve(root, 'assets/css/prisma-react.css'), styles.css);
