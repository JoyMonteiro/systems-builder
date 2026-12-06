import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests run the engine's Node build. Vite's resolver always honours the "module" export condition,
// which @simlin/engine maps to its browser build (a Web Worker plus an imported .wasm), so point the
// package at lib/index.js and let Node load it natively. Node then resolves the package's own
// '@simlin/engine/internal/*' imports through its "node" export condition.
const engineNode = fileURLToPath(new URL('./vendor/simlin-engine/lib/index.js', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [{ find: /^@simlin\/engine$/, replacement: engineNode }],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Headroom for the engine's wasm start-up on a slow machine (about 50 ms here).
    testTimeout: 30000,
    server: { deps: { external: [/\/vendor\/simlin-engine\//] } },
  },
});
