import { build } from 'esbuild';
import { resolve } from 'node:path';

// Somente código; Secrets continuam sendo lidos no servidor em execução.
const root = resolve(import.meta.dirname, '..');
await build({
  entryPoints: [resolve(root, 'supabase/functions/prisma-test/index.ts')],
  outfile: resolve(root, 'supabase/functions/prisma-test/deploy.js'),
  bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
  sourcemap: false, minify: false
});
console.log('Pacote da Prisma atualizado. Publicação no Supabase é uma etapa separada.');
await build({entryPoints:[resolve(root,'supabase/functions/submit-contact/index.ts')],outfile:resolve(root,'supabase/functions/submit-contact/deploy.js'),bundle:true,format:'esm',platform:'neutral',target:'es2022',sourcemap:false,minify:false});
console.log('Pacote de contato protegido atualizado.');
