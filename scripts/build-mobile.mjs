import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { basename, resolve, sep } from 'node:path';
import { mobileExcludedFiles } from './public-package.mjs';
import './build-assets.mjs';
import './build-prisma-backend.mjs';
await import('./build-release-info.mjs');

const root = resolve(import.meta.dirname, '..');
const destination = resolve(root, 'dist');

if (destination === root || !destination.startsWith(`${root}${sep}`)) {
  throw new Error(`Destino mobile inválido: ${destination}`);
}

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });

const rootEntries = await readdir(root, { withFileTypes: true });
const staticFiles = rootEntries
  .filter((entry) => entry.isFile() && (entry.name === 'index.html' || ['manifest.json', 'sw.js'].includes(entry.name)))
  .map((entry) => entry.name);

await Promise.all([
  ...staticFiles.map((file) => cp(resolve(root, file), resolve(destination, basename(file)))),
  cp(resolve(root, 'pages'), resolve(destination, 'pages'), { recursive: true }),
  cp(resolve(root, 'assets'), resolve(destination, 'assets'), { recursive: true })
]);

for (const file of mobileExcludedFiles) {
  await rm(resolve(destination, file), { force: true });
}

console.log(`Build mobile pronto em ${destination}`);
