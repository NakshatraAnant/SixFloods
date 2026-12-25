import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { ONE_SENTENCE, PRODUCT_NAME } from '@game/data';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [
    react(),
    {
      name: 'product-name',
      transformIndexHtml: (html) => html.replaceAll('%PRODUCT_NAME%', PRODUCT_NAME).replaceAll('%ONE_SENTENCE%', ONE_SENTENCE),
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // The libraries change less often than the game, so browsers can keep them for longer.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'libraries', test: /node_modules/ }] } } },
  },
});
