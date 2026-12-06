# systems-builder

A static, offline-capable stock-and-flow model builder for PPC 2027. Students draw stocks, flows, parameters and
links, mark link polarity, see feedback loops, and save models as standard XMILE. Everything runs in the browser:
no backend, no accounts, models are kept in the browser's IndexedDB.

## Run

    npm install
    npm run dev        # local dev server
    npm test           # unit tests (vitest)
    npm run preview    # serve the built dist/
    npm run lint
    npm run typecheck
    npm run build      # static site in dist/ (base path /systems-builder/, override with BASE_PATH)

## Week-1 features

- Canvas: stocks, flows (with clouds), parameters (fixed or relationship), links; move, select, delete.
- Inspector: names, units, initial values, equations, link polarity.
- Loop list: feedback loops found in the diagram, with loop isolation on the canvas.
- Models bar: list, new, rename, delete (confirmed in the page).
- Export XMILE (`{title}.xmile`), export PNG of the diagram (`{title}.png`), import XMILE made by systems-builder.
- Autosave to IndexedDB, with a notice if saved models can't be read.

## Week-2 features

- Equations: every flow has a rate equation; parameters are fixed (a number) or relationships (an equation of
  stocks and parameters). Names, references and links are checked as you type.
- Unit checks: the vendored simlin engine checks units in the browser. Messages say what units an item must come
  out in, never which term is wrong; "What did it come to?" shows the computed units on request. Unit warnings
  don't block a run.
- Run panel: runs the model in the browser, plots the stocks, keeps the previous run for comparison and lists final
  values. It lists what is missing before a model can run.
- Help page (Help button in the header): stocks, flows, parameters and links; writing equations and units; the
  messages; "Ice two ways" worked pair.

## The vendored engine

The simulation engine `@simlin/engine` is not on npm; it lives in `vendor/simlin-engine/` and is built from a
pinned simlin commit. To rebuild it (needs rustup/cargo, python3, node; see the script header):

    npm install
    bash scripts/vendor-engine.sh

## Origin

Started from `theory_of_change` at commit `5190ac6`, with the workshop (board, post-its, CLD, phases) removed.

Design spec: `ppc-course-plan/docs/superpowers/specs/2026-12-05-course-model-app-design.md`.
