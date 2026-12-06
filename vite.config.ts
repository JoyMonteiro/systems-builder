import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';

// GitHub Pages serves project sites from /<repo>/. Set base accordingly so
// asset URLs resolve. Override with BASE_PATH env var if hosting elsewhere.
// Static SPA on GitHub Pages.
const base = process.env.BASE_PATH ?? '/systems-builder/';

export default defineConfig({
  base,
  // The engine's browser build imports its .wasm as an ES module (in the page and in its worker).
  plugins: [react(), wasm()],
  build: { target: 'esnext' },
  worker: { format: 'es', plugins: () => [wasm()] },
});
