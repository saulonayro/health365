import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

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
