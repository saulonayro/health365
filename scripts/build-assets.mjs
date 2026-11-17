import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build as compile } from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import tailwindConfig from '../tailwind.config.cjs';
import './build-workout-readers.mjs';

// Windows pode manter bundles carregados mapeados. Não reescrever arquivos idênticos.
async function build(options){
  const result=await compile({...options,write:false});
  for(const output of result.outputFiles){let previous;try{previous=await readFile(output.path);}catch(error){if(error.code!=='ENOENT')throw error;}
    if(!previous||!previous.equals(Buffer.from(output.contents)))await writeFile(output.path,output.contents);
  }return result;
}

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
  build({...common,entryPoints:[resolve(root,'src/workouts/page.js')],outfile:resolve(root,'assets/js/pages/workout-files.js'),
    banner:{js:`/*! fflate — MIT\n${await readFile(resolve(root,'node_modules/fflate/LICENSE'),'utf8')}\n*/`}}),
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
  }),
  build({ ...common, entryPoints:[resolve(root,'src/mobile/geolocation-bridge.js')],
    outfile:resolve(mobileOutputDirectory,'geolocation.js') }),
  build({ ...common, entryPoints:[resolve(root,'src/mobile/activity-tracking-bridge.js')],
    outfile:resolve(mobileOutputDirectory,'activity-tracking.js') }),
  build({ ...common, entryPoints:[resolve(root,'src/mobile/watch-bridge.js')],
    outfile:resolve(mobileOutputDirectory,'watch-bridge.js') }),
  build({ ...common, entryPoints:[resolve(root,'src/mobile/story-share-bridge.js')],
    outfile:resolve(mobileOutputDirectory,'story-share.js') }),
  build({ ...common, entryPoints:[resolve(root,'src/activity/browser-entry.js')],
    outfile:resolve(root,'assets/js/features/activity-core.js')
  }),
  build({ ...common, entryPoints:[resolve(root,'src/activity/map-entry.js')],
    outfile:resolve(root,'assets/js/features/activity-map.js')
  })
]);

const leafletRoot=resolve(root,'node_modules/leaflet/dist');
const leafletCss=resolve(root,'assets/css/vendor/leaflet.css');
await mkdir(resolve(root,'assets/css/vendor/images'),{recursive:true});
await Promise.all([
  writeFile(leafletCss,await readFile(resolve(leafletRoot,'leaflet.css'))),
  cp(resolve(leafletRoot,'images'),resolve(root,'assets/css/vendor/images'),{recursive:true})
]);

console.log('Bundles locais do Health365 gerados.');
const styles = await postcss([tailwindcss(tailwindConfig)]).process(await readFile(resolve(root, 'src/prisma/styles.css'), 'utf8'), { from: resolve(root, 'src/prisma/styles.css') });
const stylesheet=resolve(root,'assets/css/prisma-react.css');
let previousStyles;try{previousStyles=await readFile(stylesheet,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
if(previousStyles!==styles.css)await writeFile(stylesheet,styles.css);
