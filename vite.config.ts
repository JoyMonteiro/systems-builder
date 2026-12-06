import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves project sites from /<repo>/. Set base accordingly so
// asset URLs resolve. Override with BASE_PATH env var if hosting elsewhere.
// Static SPA on GitHub Pages.
const base = process.env.BASE_PATH ?? '/systems-builder/';

export default defineConfig({
  base,
  plugins: [react()],
});
