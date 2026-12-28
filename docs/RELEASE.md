# Release v1.2.0 — High-Density Renders & Building Upgrades

**Released:** 2026-12-28

- **Live game:** https://drwjkirkpatrick-web.github.io/town-sim-2000/
- **Repository:** https://github.com/drwjkirkpatrick-web/town-sim-2000
- **Tag:** `v1.2.0`

## What's new

- **96×48 pixel tiles** (1.5× the old 64×32 grid, 12 px elevation steps) with the entire Blender art pack re-rendered at the same 96 px tile density, so sprites are crisp 1:1 instead of scaled.
- **Default camera zoom 1.15×** on new cities and the title attract city, with a wider zoom range (0.45–2.0) for the larger tiles; procedural trees, zone glyphs, wire pylons, landmarks, power badges and fire effects rescaled to the new grid.
- **More detailed 3D models for every item:** all 10 tiles, 24 trees and 23 buildings got extra geometry — window frames, sills and mullions; door surrounds, steps and canopies; brick foundation skirts, corner boards and eaves; dormers, chimney pots, flower boxes and balconies; roof parapets, AC units, vents, skylights, antennas and tanks; loading docks, crates, pipes, ladders; coal conveyors and control rooms; oil tank ladders, pipe racks and flare stacks; twin wind turbines and kiosks; solar frames/glints/fences/inverters; nuclear dome rings, annex and transformers; pump vessels/valves/basins; water-tower bracing/catwalks/ladders; police/fire/school/hospital/park/stadium/station details including signs, helipad, scoreboard, platform, benches, lamps, fences and planting.
- **23 upgraded building tiers:** every building kind (house, apartment, block, shop, office, block, factory, large factory, complex, five power plants, pump, water tower, police, fire, school, hospital, park, stadium, station) has a gilded upgraded Blender render with gold trim, rooftop lantern, flag, planters and sconces.
- **Building upgrade option:** Query tool on any building → **Upgrade — $cost** button. One paid renovation per building: +60% resident/job capacity, +50% power output and −20% pollution for plants, +50% water capacity for pump/tower, or wider coverage (+35% upkeep) for services; changes apply immediately through `refreshUtilities`, are one-step undoable, persist in saves and swap the sprite to the upgraded render (with a procedural gold-crown fallback).
- Tests grow to **153 passing** (6 new upgrade tests); Blender pack at **80/80 green**.

## Verification

- `npm test`: 153 pass / 0 fail.
- `node scripts/smoke.mjs`: 13/13 steps, 0 page errors, 0 console errors (27.5 s).
- Browser upgrade check: Query → Upgrade on a house; money charged, capacity 10→16, Status shows Upgraded, sprite becomes `building-house-upgraded` (IMG); zero errors.
- `sprites/manifest.json`: 80 items all `ok: true`; contact sheets rebuilt (`sheet-tiles`, `sheet-trees`, `sheet-buildings`).
- Visual review of hero/close-up/expo screenshots and individual upgraded renders; solar/wind/water-tower upgrades corrected after review.

---

# Release v1.1.0 — Visual Variety & Button Polish

**Released:** 2026-12-27

- **Live game:** https://drwjkirkpatrick-web.github.io/town-sim-2000/
- **Repository:** https://github.com/drwjkirkpatrick-web/town-sim-2000
- **Tag:** `v1.1.0`

## What's new

- **24 original tree and shrub species** — broadleaf oaks, maples, elms, beech, copper beech, cherry and dogwood blossom trees, autumn maples/oaks, golden ginkgo, birches and aspens, poplars and cypresses, pines, spruces, firs and cedars, weeping willows/birches, berry and flowering shrubs, juniper and an ancient snag.
- **24 distinct varieties for every major zone building family** (9 families × 24 = 216 looks): houses, apartments, apartment blocks, shops, offices, office blocks, factories, large factories and factory complexes. Palettes, roof styles, storeys, dormers, porches, balconies, towers, pools, roof gardens, café umbrellas, sawtooth roofs, twin stacks, storage tanks, annexes and flags vary per variant.
- **Polished GUI buttons** — layered 1990s bevels, desktop hover lift, 1px pressed travel, gold underline on the active tool, recessed icon wells in the quickbar, red-hover close box, title-button polish and dotted focus rings.
- Test suite grows to **147 passing checks**, including 24-style uniqueness, 24 tree species and button-polish regressions.

## Verification

- Browser sprite audit: 24/24 unique tree canvases; 24/24 unique canvases for each of 9 building families.
- `docs/qa/variety-town.png` reviewed: 138 buildings, 24 tree species, 0 console errors.
- `npm test`: 147 pass / 0 fail.
- `node scripts/smoke.mjs`: 13/13 steps, 0 page errors, 0 console errors.

---

# Release v1.0.0 — Town Sim 2000

**Released:** 2026-12-27

- **Repository:** https://github.com/drwjkirkpatrick-web/town-sim-2000
- **Live game (GitHub Pages, HTTPS):** https://drwjkirkpatrick-web.github.io/town-sim-2000/
- **Pages source:** `main` branch, `/` root, legacy build, HTTPS enforced
- **Package version:** 1.0.0 (`package.json`)
- **Tag:** `v1.0.0`

## Verification

| Check | Result |
|---|---|
| `curl -sI https://drwjkirkpatrick-web.github.io/town-sim-2000/` | `HTTP/2 200` from GitHub.com, `content-type: text/html` |
| Live page title | `Town Sim 2000` |
| Chromium live check (1280×800, headless) | page loaded, title found, New City → `Liveburg` started with $20,000, 30 tool buttons, canvas present, **0 page errors, 0 console errors** |
| Screenshot | `docs/qa/release-live.png` |
| `npm test` | 142 passing / 0 failing |
| `node scripts/smoke.mjs` | 13/13 steps, 0 browser errors |
| `npm run prompts:verify` | 50 prompts, 50 done, `PROMPTS.md` in sync |
| Local doc links | all checked links resolve |

## What shipped

All 50 prompts across five phases: 1990s desktop shell, seeded isometric terrain and renderer, full city simulation (zones, roads/rail, power, water, growth, population, budget, ordinances, approval, fires/disasters, newspaper), windows/minimap/query/graphs/audio/ambient/handbook/scenarios/terraform/milestones, accessibility and mobile layout, performance instrumentation, 142-test suite, browser QA and documentation.

All art, text, UI and audio are original and code-generated. MIT licensed.
