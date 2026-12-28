# QA report — Town Sim 2000

## Automated browser smoke

`node scripts/smoke.mjs` (Playwright + Chromium, 1280×800 desktop and 390×844 mobile) writes `docs/QA.json` and screenshots under `docs/qa/smoke-*.png`.

Last run: **13/13 steps passed, 0 page errors, 0 console errors, ~28 s**.

| Step | Result |
|---|---|
| Title loads ("Town Sim 2000") | PASS |
| New City flow → Smokeville | PASS |
| Find dry build site | PASS — (13, 17) at seed 3526271127 |
| Zone residential + commercial | PASS — 5 tiles |
| Lay roads | PASS — 9 tiles |
| Coal plant + pylons | PASS — 600 MW |
| Water pump + tower + pipes | PASS |
| 24-month growth + revenue | PASS — 8 buildings, pop 14, $486 |
| Budget window | PASS — 18 ledger rows |
| Newspaper window | PASS — front page rendered |
| Save → mutate → Load | PASS — treasury restored to $39,490 |
| Mobile 390×844 | PASS — scrollWidth 390, no overflow |
| Browser errors | PASS — none |

Screenshots: `smoke-title.png`, `smoke-city.png`, `smoke-budget.png`, `smoke-newspaper.png`, `smoke-loaded.png`, `smoke-mobile.png`.

### Failures found and resolved during QA

1. **Save window selector** — smoke waited for `Save City`, but the floating window title is `Save / Load City`. Test selector fixed; no game defect.
2. **Growth smoke stalled (pop 0, revenue $0)** — the smoke test had toggled Dense Zoning on, so zones required water before developing; the water works were on a distant shore. Smoke now zones light R/C beside a powered pylon row. Regression coverage: `tests/balance.test.js` builds a powered light starter and checks 10 years of growth; neglect variant (20% tax, no plant) stays at 0.
3. **Minimap/utility coverage** — during debugging, pylon lines placed across a road row were rejected as occupied, leaving zones unpowered. Kept as intended rule; smoke places wires on open tiles and verifies 600 MW before growing.

## Balance pass (prompt 48)

`tests/balance.test.js` simulates a properly wired starter town for 120 months:

- Year 1: pop 92, 37 buildings, $43,160 treasury, $1,274 cumulative revenue.
- Year 5: pop 105, 41 buildings, $43,358, $9,414 cumulative revenue.
- Year 10: pop 105, 41 buildings, $43,808, $11,970 cumulative revenue, 39% grid load.
- Neglect variant (20% tax, no power plant): pop 0, 0 buildings, treasury slowly drained by upkeep — development fully stalls.

The managed town grows, then settles at a stable plateau once its zoned land fills; it stays solvent and keeps collecting taxes. Neglect visibly stalls. Costs, growth cadence and disaster rates were left at their existing tuned values because the sim met the balance targets without changes.

## Visual variety pass (v1.1.0)

- Browser sprite audit: `getTreeSprites()` returns 24 tree canvases with **24 unique pixel hashes**; every one of the 9 major building families has **24 unique sprite hashes** (house, apartment, apartment-block, shop, office, office-block, factory, factory-large, factory-complex).
- Contact sheets generated under `docs/qa/variety-*.png` and reviewed: `variety-trees.png`, `variety-house.png`, `variety-shop.png`, `variety-apartment-block.png`, `variety-office-block.png`, `variety-factory-complex.png`, etc. Factory sawtooth roofs were repositioned onto the building after a visual check caught roof slabs floating to the right.
- In-game expo shot `docs/qa/variety-town.png`: 138 buildings, 24/24 tree species placed around roads and blocks, 0 console errors.
- Button polish verified in-game and via `tests/ui-polish.test.js` (bevel, hover, pressed, active gold underline, framed icons, focus rings, no rounded chrome).
- `node scripts/smoke.mjs`: still 13/13, 0 errors, 19.5 s.

## High-density art & building upgrades (v1.2.0)

- **Tiles:** `iso.js` now uses 96×48 diamonds with 12 px elevation steps (1.5× the original 64×32 density); the Blender pipeline renders at the same 96 px tile width (`TILE_PX = 96`), so the art pack is 1:1 with the world grid.
- **Default view:** camera opens at zoom **1.15** on a new city/attract mode (range 0.45–2.0); in-game smoke still overrides zoom for its screenshot.
- **Blender models:** all 10 tiles, 24 trees and 23 buildings rebuilt with extra detail — window frames/sills/mullions, doors with frames/steps/canopies, foundations and corner boards, dormers/chimneys/flower boxes/balconies, roof parapets/clutter/antennas/tanks, loading docks, conveyors, helipads, scoreboards, station platforms, fences, benches, lamps and landscaping — plus **23 upgraded tiers** with gilded trim, rooftop lanterns, flags, planters and sconces.
- **Render verification:** **80/80 items green** in `sprites/manifest.json` (10 tiles, 24 trees, 23 buildings, 23 upgraded buildings), contact sheets refreshed.
- **Upgrade UI check (Chromium):** opened Query on a house, clicked `Upgrade — $450`, verified `building.upgraded = 1`, `popCapacity 10 → 16`, HUD readout and ledger updated, Query card switched to **Status: Upgraded** with a green notice, and the building sprite resolved to `IMG` asset `building-house-upgraded` (97×74). **0 page/console errors.** Screenshots: `query-upgrade-before.png`, `query-upgrade-after.png`.
- **README plates regenerated** with the new look: `render-hero.png`, `render-showcase.png` (all 46 base + upgraded sprites in pairs), `render-closeup.png`, `render-showcase-close.png`.
- **Tests:** 153 passing (6 new upgrade-rule/action/query/sprite tests in `tests/upgrades.test.js`).
- `node scripts/smoke.mjs`: 13/13 steps, 0 errors, 27.5 s.

## Manual / visual QA

Screenshots for prompts 02–43 are in `docs/qa/`; mobile 390×844 and desktop 1280×800 were reviewed after the responsive pass. Style rules are in `docs/STYLE-GUIDE.md`.

## Re-run

```bash
npm test
npm start            # http://127.0.0.1:4180
node scripts/smoke.mjs
```
