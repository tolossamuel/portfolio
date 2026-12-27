import { defineConfig } from 'vite';

export default defineConfig({
  // three.js is loaded after the text, so its size does not delay reading.
  build: { chunkSizeWarningLimit: 700, target: 'es2022' },
});
