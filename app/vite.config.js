// Empacota só o Engarrafou para o aplicativo: uma página, sem internet.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), out = fileURLToPath(new URL('./www', import.meta.url));
const version = JSON.parse(readFileSync(new URL('../versoes.json', import.meta.url), 'utf8')).engarrafou;

export default defineConfig({
  root, base: './', publicDir: false,
  plugins: [{
    name: 'app',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html
        .replace(/\s*<link[^>]*(fonts\.g|rel="manifest"|rel="icon"|apple-touch-icon)[^>]*>/g, '')
        .replace(/\s*<script src="\.\.\/(limpar|zoom)\.js"><\/script>/g, '')
        .replace(/ https:\/\/fonts\.(googleapis|gstatic)\.com/g, '')
        .replace(/\s*<a [^>]*id="(exitLink|exitBtn)"[^>]*>.*?<\/a>/g, '')
        .replace('<body>', '<body class="app">')
        .replace('../src/main.js', '../app/main.js')
        .replaceAll('%VERSAO%', version),
    },
    closeBundle() { // o aplicativo abre index.html na raiz
      const page = readFileSync(`${out}/trafego/index.html`, 'utf8').replaceAll('../', './');
      writeFileSync(`${out}/index.html`, page);
      rmSync(`${out}/trafego`, { recursive: true });
    },
  }],
  build: { outDir: out, emptyOutDir: true, target: 'es2022', rollupOptions: { input: `${root}/trafego/index.html` } },
});
