/* Genera los artefactos del despliegue ligero en la RAÍZ del repo
 * (GitHub Pages sirve la rama main desde la raíz):
 *   node scripts/build-pages.mjs
 * Empaqueta el motor con esbuild (window.DamasEngine) y copia el ícono. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(dirname(fileURLToPath(import.meta.url)));
const esbuild = join(raiz, 'node_modules', '.bin', 'esbuild');
const entrada = join(raiz, 'scripts', 'pages-engine-entry.ts');

mkdirSync(join(raiz, 'pages-deploy'), { recursive: true });
execFileSync(
  esbuild,
  [
    entrada,
    '--bundle',
    '--format=iife',
    '--global-name=DamasEngine',
    '--charset=utf8',
    `--outfile=${join(raiz, 'engine.js')}`,
  ],
  { stdio: 'inherit' }
);

copyFileSync(join(raiz, 'public', 'icon.svg'), join(raiz, 'icon.svg'));
writeFileSync(join(raiz, '.nojekyll'), '');

console.log('Listo: engine.js + icon.svg + .nojekyll en la raíz del repo.');
