import { defineConfig } from 'vite';

export default defineConfig({
  // raiz do projeto (onde está index.html)
  root: '.',
  publicDir: 'public',
  base: './', // permite servir o build em qualquer subcaminho (Steam Web, file://, GitHub Pages)
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2022',
    minify: 'esbuild',
    // um site com vários jogos: tela inicial + uma página por jogo
    rollupOptions: {
      input: {
        main: 'index.html',
        trafego: 'trafego/index.html',
        futebol: 'futebol/index.html',
        fabrica: 'fabrica/index.html',
        tampinha: 'tampinha/index.html',
        taco: 'taco/index.html',
        freada: 'freada/index.html',
        chupao: 'chupao/index.html',
        tempestade: 'tempestade/index.html',
      },
    },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
    open: false,
    strictPort: false,
  },
  preview: {
    port: 4173,
    strictPort: false,
  },
  test: {
    environment: 'happy-dom', // DOM virtual leve pros testes de UI/save
    globals: true,
    include: ['tests/**/*.{test,spec}.{js,ts}', 'futebol/tests/**/*.{test,spec}.{js,ts}', 'fabrica/tests/**/*.{test,spec}.{js,ts}', 'tampinha/tests/**/*.{test,spec}.{js,ts}', 'taco/tests/**/*.{test,spec}.{js,ts}', 'freada/tests/**/*.{test,spec}.{js,ts}', 'chupao/tests/**/*.{test,spec}.{js,ts}', 'tempestade/tests/**/*.{test,spec}.{js,ts}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      exclude: ['dist/**', 'node_modules/**'],
    },
  },
});
