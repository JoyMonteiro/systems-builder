# @simlin/engine (vendored)

Built from source because the engine is not published on npm.

- Source: https://github.com/bpowers/simlin (`src/engine`)
- Commit: `b85fb43824af0542226b33752327fdfa41fa6fd1` (2026-11-28)
- Vendored: 2026-12-06
- Licence: Apache-2.0 (see `LICENSE`), Copyright The Simlin Authors

Contents: the package's `package.json` (devDependencies and scripts
removed), the Node build (`lib/`), the browser build (`lib.browser/`),
the TypeScript sources the source maps point at (`src/`), and the two wasm
artifacts in `core/` (`libsimlin.wasm` for Node,
`libsimlin-browser.wasm` for the browser), built with simlin's `wasm-gate`
cargo profile and passed through `wasm-opt -O3`. Do not edit by hand; to
rebuild, run from the repository root:

    bash scripts/vendor-engine.sh
