# Town Sim 2000 — Build Plan

## Goal
A complete, original browser city builder that feels like opening a 1994 software box: 2:1 isometric pixel-art city, beveled gray desktop chrome, left-hand 3-column pixel icon toolbar, RCI demand gauge, and the full loop of zoning, roads, power, water, growth, taxes, ordinances, services, disasters and a newspaper. Runs from static files with zero runtime dependencies.

## Non-negotiables
1. **Original art only** — terrain, buildings, trees, icons, logo and sounds are generated in code.
2. **Runs in a browser from static files** — ES modules, Canvas 2D + DOM, no build step required to play.
3. **No console errors**, no fake buttons. Every visible control works or is explicitly disabled with a reason.
4. **Saved along the way** — each of the 50 prompts is implemented, verified, marked with evidence in `data/prompts.json`, rendered into `PROMPTS.md`, and committed.
5. **Visual truth comes from screenshots** — every visual milestone is rendered in Chromium and inspected with vision.

## Stack
- **Runtime:** plain ES2022 modules, HTML, CSS, Canvas 2D, Web Audio. No runtime dependencies.
- **Dev only:** Node 22 built-in test runner (`node --test`), zero-dependency static server (`scripts/serve.mjs`), Playwright-core for browser QA (uses the Chromium already on the machine), `gh` for GitHub release.
- **Persistence:** versioned JSON in `localStorage`, injectable storage for tests, plus JSON export/import.

## Directory layout
```
town-sim-2000/
├── index.html
├── styles.css
├── src/
│   ├── main.js                 boot, wiring, game loop
│   ├── core/                   pure, DOM-free rules (unit-tested)
│   │   ├── rng.js              seeded RNG, hashes, choices
│   │   ├── iso.js              projection, rotation, picking math
│   │   ├── terrain.js          seeded 64×64 landscape generator
│   │   ├── catalog.js          costs, plants, services, zone data
│   │   ├── state.js            city state factory / tile access
│   │   ├── actions.js          validated edits, ledger, undo
│   │   ├── clock.js            calendar + speed
│   │   ├── networks.js         roads, power, water, rail connectivity
│   │   ├── demand.js           RCI demand
│   │   ├── growth.js           zone growth + lifecycle
│   │   ├── fields.js           coverage, pollution, crime, land value
│   │   ├── population.js       residents, jobs, migration
│   │   ├── budget.js           monthly ledger, bonds
│   │   ├── ordinances.js       ordinance catalog + modifiers
│   │   ├── approval.js         approval + advisor notes
│   │   ├── disasters.js        fire + natural hazards
│   │   ├── newspaper.js        dynamic issue generator
│   │   ├── tutorial.js         handbook reducer
│   │   ├── scenarios.js        setup + goal evaluation
│   │   ├── milestones.js       reward landmarks
│   │   ├── query.js            tile inspection
│   │   └── save.js             versioned persistence
│   ├── render/
│   │   ├── palette.js          named colors shared by canvas/CSS
│   │   ├── sprites.js          tiles, trees, roads, wires, rails, pipes
│   │   ├── buildingSprites.js  procedural isometric architecture
│   │   ├── ambient.js          cars, smoke, shimmer, birds, tint
│   │   └── renderer.js         camera, culling, sorted scene pass
│   ├── ui/
│   │   ├── icons.js            16×16 pixel-map icon set
│   │   ├── toolbar.js          left tool palette + RCI gauge
│   │   ├── windows.js          draggable window manager
│   │   ├── hud.js              top/bottom chrome, speed, status
│   │   ├── minimap.js          minimap + viewport rect
│   │   ├── modal.js            title / new city / pickers / victory
│   │   ├── budgetWindow.js
│   │   ├── ordinanceWindow.js
│   │   ├── graphsWindow.js
│   │   ├── newspaperWindow.js
│   │   ├── queryWindow.js
│   │   ├── handbook.js
│   │   ├── cityHall.js
│   │   └── saveWindow.js
│   ├── audio/sound.js
│   └── data/                   labels, names, newspaper templates
├── tests/                      node:test unit + integration + contract
├── scripts/                    serve.mjs, render-prompts.mjs, verify-prompts.mjs, smoke.mjs
├── data/prompts.json           50-prompt source of truth
├── docs/                       RESEARCH.md, PLAN.md, ARCHITECTURE.md, STYLE-GUIDE.md, QA.md, qa/
├── PROMPTS.md                  generated checklist
├── Project_state.md
└── README.md
```

## Data model (single source of truth)

```js
CityState = {
  version, seed, name, difficulty, scenarioId, cityYear, month, // 0..11
  money, taxRates:{R,C,I}, funding:{police,fire,health,education,transit},
  bonds:[{id, principal, rate, issuedMonth}],
  ordinances:{ [id]: boolean },
  map:{ size:64, height:Int8Array, water:Uint8Array, tree:Uint8Array },
  tiles:[{ zone:0|1|2|3, dense:bool, road:bool, rail:bool, wire:bool, pipe:bool,
           building:null|id, bridge:bool, landmark:null|string }],
  buildings:[{ id, kind, type, x,y,w,h, variant, level, residents, jobs,
               builtMonth, construction, abandoned, powered, watered,
               hasRoad, railServed, name, age }],
  networks:{ powerCapacity, powerLoad, waterCapacity, waterLoad, roadMasks, ... },
  fields:{ landValue:Float32Array, pollution:Uint8Array, crime:Uint8Array,
           education:Uint8Array, health:Uint8Array, police:Uint8Array,
           fire:Uint8Array, park:Uint8Array },
  stats:{ population, jobs, workforce, employed, unemployment, approval,
          happiness, powerPct, waterPct, taxBase... },
  history:[{ monthIndex, population, funds, approval, demand:{R,C,I}, unemployment }],
  demand:{R,C,I}, ledger, events:[], newspaper:{ issues:[] },
  tutorial:{step, done:[]}, milestones:{unlocked:[]}, flags:{noDisasters, ...}
}
```

Design rules:
- Pure modules in `src/core` never import DOM or canvas — fast node tests.
- Tile mutations go through `actions.js`; it validates cost/occupancy and records undo snapshots.
- Derived values (networks, coverage, stats) are recomputed from state deterministically. Save format stores inputs/state, not caches.
- Arrays are indexed `y*size + x`; coordinates are `x` east, `y` south on the source grid. View rotation maps `(x,y)` to projection coordinates without changing the model.

## Visual system

- **Palette:** grass `#6f9f48` / `#5d8c3c`, cliff `#8b6b43` / `#6f5234`, water `#1743b8` / `#2d6ee6` / `#6aa7ff`, sand `#c9b36a`, asphalt `#666`, sidewalk `#b9b6a6`, sun yellow `#f2c14e`, zone green `#3a9b48`, zone blue `#3f6fd4`, zone amber `#d5a52e`, chrome silver `#c8c8c8` / highlight `#fff` / shadow `#5a5a5a` / ink `#111`.
- **Shapes:** 2:1 diamonds, 64×32 tile, 8 px elevation step, crisp 1 px dark outlines, no gradients on terrain, tiny window panes, flat saturated facades.
- **Chrome:** raised bevel = white top/left + dark bottom/right + mid gray; sunken = inverse. Title bars blue gradient? Keep flat blue `#1f3f8f` with white text, classic. Buttons square, 11–12 px bold sans.
- **Logo:** low-res canvas wordmark (rendered ~280 px wide) scaled 3× nearest-neighbour, cream/sky fill with deep navy outline and drop shadow.
- **Motion:** water glints, smoke puffs, cars, birds, slow day tint; subtle, never at the cost of pixel clarity.

## Simulation loop and balance targets

- **Clock:** normal speed = one month every ~3 s of real time; pause / 1× / 2× / 3×.
- **Each month:** clock advance → hazard roll → networks/power/water refresh → growth attempts → construction/abandonment timers → fields → population/jobs → budget → demand → history → tutorial goal checks → annual newspaper/ordinance/bond interest.
- **Start:** Jan 2000; Easy $20,000, Medium $10,000, Hard $5,000.
- **Costs:** roads $10 (+$15 water bridge), rail $20 (+$25 bridge), wire $5, pipe $8, light zone $5, dense zone $10, coal plant $5,000/600 MW, oil $3,500/450 MW, wind $1,500/90 MW, solar $2,200/70 MW, nuclear $12,000/2,000 MW; pump $250, tower $500; police $500, fire $500, school $600, hospital $800, park $100, stadium $3,000.
- **Taxes:** default 7%, range 0–20%. A healthy town at 7% should run a small surplus after services; over-taxing suppresses demand; under-taxing starves services.
- **Demand:** base +18 for R/C/I in a new city, then driven by jobs/workers, population, tax, approval and vacant zoned supply. Clamp −100..100. Growth needs > 8 (light) / > 20 (dense).
- **Growth:** zone tile + road within 2 tiles + powered + demand; dense requires water; monthly probability rises with demand and land value. 2×2 dense buildings require a clear 2×2 zoned patch and high land value.
- **Services:** coverage radius in tiles: police 8, fire 8, school 8, health 9, park 4, stadium 12. Coverage is radial with falloff.
- **Approval:** weighted 0–100; taxes relative to 7%, service coverage, pollution, unemployment, crime, housing balance.
- **Disasters:** low monthly probability (higher on Hard), manual menu triggers always available unless disabled in Options where applicable. Fire spread checks fire coverage; tornado path 8–14 tiles; earthquake damages random 3–8% of buildings; flood hits water-adjacent low tiles; meteor hits a small radius.

## Rendering pipeline
1. Resize canvas to CSS box × DPR, `imageSmoothingEnabled = false`.
2. Camera holds world-space iso focus `(cx, cy)`, zoom, rotation. `worldToScreen` applies zoom and viewport center.
3. Build frame items for visible tiles only: ground tile, terrain overlay (zone/road/rail/wire/pipe), building/tree items. Depth = `u+v` after rotation; buildings use max footprint corner + 0.5; trees +0.25.
4. Sort items; draw cached sprites/tile overlays. Hover/drag previews drawn after the world pass; ambient effects last (some smoke behind buildings is acceptable if it reads).
5. HUD/minimap are separate DOM/canvas layers — never redrawn by the world renderer.

## Testing strategy
- **Unit:** rng, iso, terrain, clock, state/actions, roads, power, water, zoning, demand, growth, lifecycle, services, fields, rail, population, budget, ordinances, approval, fire, natural disasters, newspaper, windows geometry, minimap projection, query, graphs, tutorial, scenarios, terraform, milestones, prompts contract.
- **Integration:** a scripted starter town runs 24–120 months, grows, collects taxes, survives and saves/loads.
- **Browser:** Playwright-core Chromium script visits localhost, clicks real buttons, drags on canvas, checks UI values, captures screenshots and records `docs/QA.json`. Zero console/page errors.
- **Visual:** vision review of title, shell, city, dense city, budget, newspaper, minimap/query, mobile 390×844.

## Milestones and prompt mapping
Research + prompt contract (this commit) → Phase 1 (01–10) foundation/shell → Phase 2 (11–21) build tools and sprites → Phase 3 (22–31) simulation, finance, newspaper → Phase 4 (32–41) info windows, life, handbook, scenarios → Phase 5 (42–50) polish, QA, docs, GitHub Pages, tag.

## Risks and mitigations
- **Canvas visual quality drifts from the 1994 feel** → inspect screenshots after every visual prompt; keep palette + outline rules in STYLE-GUIDE; prefer dense, detailed sprites over big empty ground.
- **Simulation balance is opaque** → pure functions with seeded tests; a scripted integration town pins expected ranges; manual play in browser after Phase 3.
- **50 prompts become ceremony** → each prompt must leave the app runnable and add real behavior; no placeholder-only steps. Evidence and commit per prompt.
- **Performance on Jetson/ARM Chromium** → tile culling, sprite caches, no per-frame allocations in hot loops, 1,000-building soak test.
- **Trademark / fan-project clarity** → title "Town Sim 2000", explicit homage/non-affiliation note in README and title screen, no original assets.

## Definition of done
- [ ] 50/50 prompts done with evidence; `npm run prompts:verify` passes.
- [ ] Full test suite green.
- [ ] Playwright smoke green with zero console errors.
- [ ] README with screenshot and accurate counts; Project_state current.
- [ ] Public GitHub repo + GitHub Pages URL renders the playable game; v1.0.0 tag pushed.
