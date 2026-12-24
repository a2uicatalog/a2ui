// Builds the page into dist/: a plain folder of files that any static web server can serve.
import { build } from 'esbuild';
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const core = path.resolve('node_modules/@a2ui/web_core');
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
await build({
  entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', outdir: 'dist',
  chunkNames: '[name]-[hash]', legalComments: 'linked', logLevel: 'warning',
  alias: {
    'basic-catalog-json': path.join(core, 'src/v1_0/schemas/catalogs/basic/catalog.json'),
    'lit/directives/style-map.js': './src/style-map.js',
    fs: './src/no-node.js',
    path: './src/no-node.js',
  },
});
for (const [from, to] of [['index.html', 'index.html'], ['page.css', 'page.css'], ['santa.css', 'santa.css'], ['data', 'data'],
  ['audio', '.'], ['src/frames', 'frames'], ['audio/track_g.mp3', 'frames/film/track.mp3']]) {
  cpSync(from, path.join('dist', to), { recursive: true });
}
console.log('built dist/');
