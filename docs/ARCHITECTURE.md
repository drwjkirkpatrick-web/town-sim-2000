# Architecture — Town Sim 2000

## Shape of the app

```
index.html          desktop shell, menus, title screen, canvas, quickbar, minimap frame
styles.css          bevel tokens, layout, windows, newsprint, responsive rules
src/main.js         wiring hub: state, clock loop, tools, actions, windows; exposes window.TownSim for QA
src/core/           pure simulation (no DOM, no Math.random)
src/render/         Canvas 2D drawing + procedural sprites + ambient layer
src/ui/             chrome, input controllers, dialogs/floating windows
src/audio/sound.js  Web Audio, gesture-gated
scripts/            serve.mjs, render-prompts, verify-prompts, complete-prompt, smoke.mjs
data/prompts.json   the 50-prompt build contract
docs/               research, plan, style guide, QA, screenshots
```

## Determinism and pure core

- `createRng(seed)` (mulberry32 + string hash) is used for terrain, growth, hazards and tests. Simulation modules never call `Math.random()`; smoke/Playwright can pass random seeds only at founding.
- `state` is a plain JSON-serialisable object: 64×64 `tiles`, `terrain` typed arrays, `buildings`, `stats`, `finance`, `demand`, `newspaper`, `history`, `milestones`, `tutorial`, `flags`, `scenarioId`.
- Derived values (`_power`, `_water`, `_fields`, ordinance summary) are attached non-enumerably via `setDerived`, so saves never carry stale caches.
- Grid coordinates are `x + y * size`; isometric maths lives in `core/iso.js` (96×48 diamonds, 12 px elevation steps, four rotations, `TILE_SCALE = 1.5` for legacy detail art). Picking tests elevation-aware tile tops.
- Building upgrades live in `core/upgrades.js` (pure cost, eligibility, effect labels) and `actions.js` `upgradeBuilding()` (undo snapshot, ledger charge, capacity/output/radius mutation, `b.upgraded = 1`); `query.js` exposes upgrade cost/reason/effect to the Query card.

## Monthly simulation loop

On each elapsed month (3,000 ms at 1×; 1,000 ms at 3× Cheetah; clamped delta):

1. `runGrowthTick(state)` — refresh power/water/demand, advance construction, grow eligible zoned tiles (2×2 dense blocks reserved first), update abandonment.
2. `updatePopulation(state)` — residents/jobs ease toward targets based on demand, tax and approval.
3. `refreshUtilities()` — ordinances, power, water, population snapshot, fields (land value, pollution, crime, fire/police/school/health/park/transit coverage), demand, tutorial.
4. `monthlyBudget(state)` — tax revenue by sector, service upkeep, ordinance effects, bond interest, ledger entry, history.
5. Disasters — `spreadFires`, seeded ignition roll, random hazard (unless No Disasters), tornado FX countdown.
6. `refreshUtilities()` again, HUD/chrome, `recordHistory` (cap 120), milestones, scenario victory, newspaper extras/annual edition, `town:month` event.

All UI reads the same state; floating windows are non-modal and pause the clock while open.

## Renderer

- Visible-tile culling; depth-sorted item list (`ground → wire → tree/landmark → building`); cached terrain tree sprites, cached procedural building sprites keyed by kind/variant/state.
- Building sprite factory (`render/buildingSprites.js`) draws 12 base families plus 2×2 blocks and civic buildings, returning `meta` (smoke emitters, etc.); all pixels are code-drawn. When the art pack is present it prefers `<asset>-upgraded` for upgraded buildings; the procedural path adds a gold crown/pennant overlay.
- The renderer draws on 96×48 tile geometry (`TILE_W/TILE_H`), with connection-aware roads/rail/wires/pipes and landmarks/power badges/fire FX rescaled by `TILE_SCALE`; the camera defaults to 1.15× zoom in new cities (range 0.45–2.0).
- Ambient layer adds deterministic cars along road links, factory/plant smoke, bird flock and a slow day/night tint; disabled under `prefers-reduced-motion`.
- `renderer.perf` tracks frames, average/last ms and item count; `F3` shows the readout.

## Windows, input and state

- `modal.js` supports centered modal dialogs (New City, title prompts) and draggable floating city windows (Budget, Ordinances, City Hall, Newspaper, Graphs, Query, Handbook, Save, Options) with z-order, clamping and Escape-to-close.
- `toolController.js` owns left-drag build tools; `cameraControls.js` owns pan/zoom/rotate, keyboard pan and two-pointer pinch/pan. A `town:cancel-tool` event cancels a build drag when a pinch starts.
- Tools are gated by `supportedTools`; `uiState` holds active tool, dense toggle, underground view, footprint, preview cost.

## Save format

- `SAVE_VERSION = 1`; `encodeSave(state)` strips derived/transient fields; `decodeSave` validates and migrates when needed. localStorage keys use `SAVE_PREFIX` with slots `slot1..slot3` + `autosave` (every six months); JSON export/import available in the Save window.

## Delivery

- Static site, no runtime dependencies. `scripts/serve.mjs` binds 127.0.0.1:4180 by default with MIME types and a path-traversal guard.
- Tests: `node --test tests/*.test.js` (unit, simulation, integration, balance, contract, a11y, perf). Browser QA: `node scripts/smoke.mjs`.
- Release: GitHub Pages from the repository root on `main`; tag `v1.0.0`.

## Prompt pipeline

`data/prompts.json` holds 50 prompts in five phases. `scripts/render-prompts.mjs` produces `PROMPTS.md`; `scripts/verify-prompts.mjs` validates sequential ids, phase counts, dependencies, statuses, evidence and sync. `scripts/complete-prompt.mjs <n> "<evidence>"` marks a prompt done and re-renders; each prompt is committed with its evidence.
