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
