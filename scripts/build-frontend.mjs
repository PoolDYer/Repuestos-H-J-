import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(ROOT, 'public', 'js', 'dist');

await fs.rm(outdir, { recursive: true, force: true });
await fs.mkdir(outdir, { recursive: true });

await build({
  entryPoints: {
    'storefront.entry': path.join(ROOT, 'src', 'frontend', 'presentation', 'storefront', 'storefront.entry.ts'),
    'login.entry': path.join(ROOT, 'src', 'frontend', 'presentation', 'internal', 'login.entry.ts'),
    'registro.entry': path.join(ROOT, 'src', 'frontend', 'presentation', 'internal', 'registro.entry.ts'),
    'vendedor.entry': path.join(ROOT, 'src', 'frontend', 'presentation', 'internal', 'vendedor.entry.ts'),
    'admin.entry': path.join(ROOT, 'src', 'frontend', 'presentation', 'internal', 'admin.entry.ts'),
  },
  outdir,
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  sourcemap: true,
  minify: false,
});

console.log('Frontend bundles generados en public/js/dist/');
