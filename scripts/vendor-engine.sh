#!/usr/bin/env bash
# Build @simlin/engine from source and vendor it into vendor/simlin-engine/.
#
# The engine is not published on npm, so the app depends on it through
# "@simlin/engine": "file:vendor/simlin-engine". This script rebuilds that
# folder from a pinned simlin commit. Run it from anywhere; it writes only
# vendor/simlin-engine/ in this repository.
#
# Requirements:
#   - git, bash, python3 (simlin's build calls python3 to read cargo metadata)
#   - cargo via rustup. simlin's rust-toolchain.toml pins the toolchain
#     (1.100.1) and the wasm32-unknown-unknown target; rustup installs both on
#     first use, or ahead of time with
#       rustup toolchain install 1.100.1 --target wasm32-unknown-unknown
#   - node and npm. pnpm is NOT needed: build.sh's two `pnpm run tsc` calls are
#     served by a small shim that runs the same tsc through npx.
#   - this repository's devDependencies installed (`npm install`): wasm-opt
#     comes from the `binaryen` package.
#
# Usage: bash scripts/vendor-engine.sh       (KEEP_WORK=1 keeps the temp clone)
set -euo pipefail

SIMLIN_REPO="https://github.com/bpowers/simlin"
SIMLIN_COMMIT="b85fb43824af0542226b33752327fdfa41fa6fd1"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." >/dev/null 2>&1 && pwd)"
DEST="$ROOT/vendor/simlin-engine"

for tool in git cargo node npm npx python3; do
  command -v "$tool" >/dev/null 2>&1 || { echo "error: $tool not found (see the requirements at the top of $0)" >&2; exit 1; }
done
[ -x "$ROOT/node_modules/.bin/wasm-opt" ] || { echo "error: wasm-opt missing; run 'npm install' in $ROOT first" >&2; exit 1; }

WORK="$(mktemp -d "${TMPDIR:-/tmp}/simlin-vendor.XXXXXX")"
cleanup() {
  if [ "${KEEP_WORK-0}" = "1" ]; then echo "Kept the build tree at $WORK"; else rm -rf "$WORK"; fi
}
trap cleanup EXIT

echo "Cloning simlin at $SIMLIN_COMMIT..."
git clone --quiet "$SIMLIN_REPO" "$WORK/simlin"
git -C "$WORK/simlin" checkout --quiet "$SIMLIN_COMMIT"
COMMIT_DATE="$(git -C "$WORK/simlin" log -1 --format=%cs)"
ENGINE="$WORK/simlin/src/engine"

# build.sh compiles the TypeScript with `pnpm run tsc` and `pnpm run tsc -p
# tsconfig.browser.json`. Stand in for pnpm with npx over an npm install of the
# engine's own devDependencies (the `tsc` bin there is the same TypeScript 7
# that pnpm would run).
echo "Installing the engine's build dependencies with npm..."
(cd "$ENGINE" && npm install --no-save --no-audit --no-fund --loglevel=error)
mkdir -p "$WORK/shim"
cat > "$WORK/shim/pnpm" <<'EOF'
#!/usr/bin/env bash
# Stand-in for `pnpm run <bin> [args]` inside simlin's build.sh.
set -euo pipefail
[ "${1-}" = "run" ] && shift
exec npx --no-install "$@"
EOF
chmod +x "$WORK/shim/pnpm"

# DISABLE_WASM_OPT=1 makes build.sh skip its own wasm-opt step (wasm-opt is not
# on PATH here) and build with simlin's `wasm-gate` cargo profile; the
# optimisation pass runs below instead.
echo "Building the engine (wasm + TypeScript)..."
PATH="$WORK/shim:$PATH" DISABLE_WASM_OPT=1 bash "$ENGINE/build.sh"

echo "Staging vendor/simlin-engine..."
rm -rf "$DEST"
mkdir -p "$DEST/core"
# package.json minus devDependencies and scripts: npm installs a file: package's
# devDependencies into its folder (~50 MB of TypeScript and eslint here), and
# the scripts only make sense inside simlin's repo.
node -e '
  const fs = require("fs");
  const [src, dest] = process.argv.slice(1);
  const pkg = JSON.parse(fs.readFileSync(src, "utf8"));
  delete pkg.devDependencies;
  delete pkg.scripts;
  fs.writeFileSync(dest, JSON.stringify(pkg, null, 2) + "\n");
' "$ENGINE/package.json" "$DEST/package.json"
cp -R "$ENGINE/lib" "$DEST/lib"
cp -R "$ENGINE/lib.browser" "$DEST/lib.browser"
# The TypeScript sources, so the source maps in lib/ and lib.browser/ (which
# point at ../src) resolve: stack traces then name engine source lines, and
# Vite stops warning about missing map sources.
cp -R "$ENGINE/src" "$DEST/src"
cp "$WORK/simlin/LICENSE" "$DEST/LICENSE"

for wasm in libsimlin.wasm libsimlin-browser.wasm; do
  echo "Running wasm-opt on $wasm..."
  (cd "$ROOT" && npx --no-install wasm-opt "$ENGINE/core/$wasm" -o "$DEST/core/$wasm" -O3 \
    --enable-mutable-globals \
    --enable-bulk-memory \
    --enable-bulk-memory-opt \
    --enable-nontrapping-float-to-int)
done

cat > "$DEST/README.md" <<EOF
# @simlin/engine (vendored)

Built from source because the engine is not published on npm.

- Source: $SIMLIN_REPO (\`src/engine\`)
- Commit: \`$SIMLIN_COMMIT\` ($COMMIT_DATE)
- Vendored: $(date +%Y-%m-%d)
- Licence: Apache-2.0 (see \`LICENSE\`), Copyright The Simlin Authors

Contents: the package's \`package.json\` (devDependencies and scripts
removed), the Node build (\`lib/\`), the browser build (\`lib.browser/\`),
the TypeScript sources the source maps point at (\`src/\`), and the two wasm
artifacts in \`core/\` (\`libsimlin.wasm\` for Node,
\`libsimlin-browser.wasm\` for the browser), built with simlin's \`wasm-gate\`
cargo profile and passed through \`wasm-opt -O3\`. Do not edit by hand; to
rebuild, run from the repository root:

    bash scripts/vendor-engine.sh
EOF

echo "Done. Wasm sizes:"
ls -l "$DEST/core"
