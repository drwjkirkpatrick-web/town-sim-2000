# Town Sim 2000

**A love letter to the isometric city builders of 1994 — built from scratch for the browser, with every pixel drawn in code.**

[![Tests](https://img.shields.io/badge/tests-153%20passing-2f7d32)](#testing)
[![Play](https://img.shields.io/badge/play-live%20on%20GitHub%20Pages-1f3f8f)](https://drwjkirkpatrick-web.github.io/town-sim-2000/)
[![Release](https://img.shields.io/badge/release-v1.2.0-2f7d32)](https://github.com/drwjkirkpatrick-web/town-sim-2000/releases/tag/v1.2.0)
[![License](https://img.shields.io/badge/license-MIT-6b6b6b)](LICENSE)
[![Dependencies](https://img.shields.io/badge/runtime%20deps-zero-f2c14e)](#architecture)

![Town Sim 2000 city view — Maple Hollow](docs/qa/render-hero.png)

Town Sim 2000 is an original, zero-dependency browser city builder in the spirit of the classic 1990s isometric simulators. Found a town in a green valley, zone neighborhoods and main streets, string power lines from a coal plant, pump water from the lake, watch little houses and shops rise, set taxes, pass ordinances, survive the occasional tornado, and read what *The Town Crier* has to say about your approval rating.

No build step. No framework. No copied sprites, sounds or text — just plain ES modules, Canvas 2D, CSS bevels and a lot of tiny procedural buildings.

## Blender sprite renders

Every tile, tree and building has a polished 3D render sitting in `sprites/`, produced from the game's own palette and proportions by a headless-Blender pipeline. The models are modelled at the same **96 px tile density (96×48 diamonds)** the game now draws, with layered detail — window frames, sills and mullions; recessed doors, steps and canopies; chimney pots and dormers; balconies and flower boxes; roof parapets, vents, antennas and tanks; loading docks, conveyors, helipads, scoreboards, station platforms, fences and landscaping:

```bash
env -u PYTHONPATH -u PYTHONHOME python3.10 scripts/blender/render_all.py --group all
```

- `scripts/blender/ts2_render.py` models each item with the exact hex colors from `src/render/` (palette.js, TREE_SPECIES, the building style tables), renders one item per run on a self-calibrating 2:1 dimetric camera (96 px tile width, game pixel heights preserved), and writes transparent RGBA PNGs.
- `render_all.py` runs items one at a time, verifies every PNG numerically (opaque fraction, brightness), tight-crops the 2× supersample, and builds `sprites/manifest.json` plus contact sheets (`sprites/sheet-*.png`).
- Current state: **80/80 green** — 10 tiles (incl. zone glyphs R/C/I), all 24 tree species, 23 buildings (houses through stadium) **and 23 upgraded tiers** with gilded trim, rooftop lanterns, flags and planters.
- Contact sheets: [tiles](sprites/sheet-tiles.png) · [trees](sprites/sheet-trees.png) · [buildings](sprites/sheet-buildings.png).
- Jetson-specific: denoising must be off (`scene.cycles.use_denoising = False` — the arm64 OpenImageDenoise outputs solid black), camera/sun rotations must be set explicitly (background renders ignore TRACK_TO constraints), and `PYTHONPATH` must be stripped when launching Blender.

The game loads `sprites/manifest.json` at boot and swaps the renders in for the procedural art: textured grass/water/beach tiles (blitted inside the 96×48 tile diamond), all 24 tree species and all 23 building kinds, plus each building's gilded upgrade variant. When the pack is absent the renderer falls back to its procedural drawing, so the game runs with or without `sprites/`. Ground that is drawn connection-aware in code — cliffs, roads, rail, power lines, zone overlays — keeps its procedural rendering; those rendered tiles stay in `sprites/` for later.

![Every building kind in the rendered art pack, in game](docs/qa/render-showcase.png)

## Play

**Live (verified 2026-12-27, zero console errors):** https://drwjkirkpatrick-web.github.io/town-sim-2000/

Or run it locally:

```bash
npm start
# → http://127.0.0.1:4180
```

Then pick **New City…** on the title screen. Keep the seed if you want the same valley every time, choose Free Play or one of the scenarios, and start zoning.

### A first five minutes

1. Pick **Residential Zone** (`R`), drag a strip of green along where a road will go.
2. Pick **Road** (`O`) and drag a street beside your zones.
3. Open the power catalog, place a **Coal Plant** on clear land, and string **Power Lines** from it to your zones. (A pylon must touch the zone or another live pylon.)
4. Open **Budget**, look at the ledger, nudge taxes if you like.
5. Press `3` for Cheetah speed and watch houses appear. Open **Paper** for the town's newspaper, **Guide** for the Mayor's Handbook, and **Hall** for your approval and advisors.

## What's in the box

- **A living valley:** 64×64 seeded terrain with a lake, shoreline, hills and **24 original tree and shrub species** — oaks, maples, birches, pines, spruces, poplars, cypresses, cherries, willows, autumn foliage, berry bushes and even a weathered snag — drawn on **96×48 pixel tiles** with elevation-aware picking, hover and drag previews. The default camera starts zoomed in at 1.15× so the detailed art reads right away.
- **A richer skyline:** every major zone family knows **24 building varieties** — 24 houses, 24 apartments, 24 apartment blocks, 24 shops, 24 offices, 24 office blocks, 24 factories, 24 large factories and 24 factory complexes — built from a 24-color palette bank plus varied storeys, roofs, dormers, porches, balconies, towers, pools, sawtooth roofs, stacks, tanks, cafés, gardens and signs. With the render pack loaded each family shows its polished Blender render, and upgraded buildings swap to their gilded Blender tier.
- **Building upgrades:** select any house, shop, factory, power plant, water utility or civic service with the **Query** tool and press **Upgrade** on its card. One paid renovation per building raises resident/job capacity by 60%, power output by 50%, water capacity by 50% or service coverage by 35%+ and flips the sprite to its upgraded 3D model (gold trim, rooftop lantern, flag and planters). Upgrades are undoable, persist in saves and recalculate power, water, coverage and fields immediately.
- **Real city mechanics:** R/C/I light and dense zoning, roads, rail, bridges, power grid, water pumps/towers/mains, construction delays, abandonment, land value, pollution, crime, education, health, fire/police coverage, demand, tax base, bonds and a monthly ledger.
- **The 1990s desktop experience:** beveled silver windows, painted pixel wordmark, City Desk quickbar, 30 hand-built pixel icons, floating draggable windows, newsprint front pages, sound effects and an optional synthesized pad. Every button shares one polished bevel system with crisp hover, pressed, selected and focus states.
- **City Hall:** approval score, advisor cards, twelve ordinances, budget taxes/funding, and a Mayor's Handbook that ticks off first steps.
- **Disasters:** fires that spread, dispatchable fire crews, tornadoes, earthquakes, floods, meteors, and a No Disasters switch.
- **Scenarios and milestones:** Free Play, Harbor Rebound and Millennium Boom with live goal tracking; population milestones award fountains, arches, a monument and a plaza.
- **Data tools:** minimap with Zones/Power/Water layers, tile Query card, five-tab Graphs window, save slots + autosave + JSON export/import.
- **Built for everyone:** keyboard shortcuts, focus rings, live announcements, reduced-motion handling, color-plus-letter zone glyphs, responsive phone layout (390×844 verified) and pinch zoom.

## Visual variety

The shipped look comes from the Blender render pack: 24 tree species, 23 building kinds, 23 gilded upgraded building tiers and textured terrain tiles (see above). Underneath, `src/render/variety.js` and `src/render/sprites.js` still hold the full procedural art — nine major zone families with 24 styles each and 24 tree species — and that is exactly what the game draws whenever the render pack is absent.

![In-game close-up in the rendered art pack](docs/qa/render-closeup.png)

![24 tree species — rendered](sprites/sheet-trees.png)

Procedural fallback sheets: [town](docs/qa/variety-town.png) · [trees](docs/qa/variety-trees.png) · [houses](docs/qa/variety-house.png) · [apartments](docs/qa/variety-apartment.png) · [apartment blocks](docs/qa/variety-apartment-block.png) · [shops](docs/qa/variety-shop.png) · [offices](docs/qa/variety-office.png) · [office blocks](docs/qa/variety-office-block.png) · [factories](docs/qa/variety-factory.png) · [large factories](docs/qa/variety-factory-large.png) · [factory complexes](docs/qa/variety-factory-complex.png).

## Controls

| Action | How |
|---|---|
| Pan | Right-drag / middle-drag / Shift+drag, or WASD / arrows |
| Zoom | Mouse wheel, `+` / `-` |
| Rotate view | `[` / `]` |
| Center on city | `Home` |
| Pause | `Space` |
| Speeds | `1`, `2`, `3` (Cheetah) |
| Upgrade a building | Query tool (`Q`) on a building → **Upgrade** button |
| Tools | `V` pointer, `B` bulldozer, `R`/`C`/`I` zones, `O` road, `L` rail, `P` power, `W` water, `Q` query, etc. Tooltips list the key. |
| Dense zoning | Toggle **D** in the palette (R/C/I cost $10/tile and need water) |
| Budget / Paper / Guide | City Desk buttons or `B`… (see Help → Controls) |
| Cancel drag / close window | `Esc` |
| Perf readout | `F3` |
| Undo last drag | Ctrl+Z / `U` |

## Testing

```bash
npm test              # 153 node:test checks, no skips
node scripts/smoke.mjs  # real Chromium pass; writes docs/QA.json + screenshots
npm run prompts:verify  # 50-prompt contract + PROMPTS.md in sync
```

- **Unit + simulation tests:** seeded RNG/iso math, terrain, roads/rail, power/water, zoning, growth, lifecycle, services, budget, ordinances, approval, disasters, newspaper, graphs, milestones, scenarios, tutorial, save/load, sound, windows, accessibility, perf, 24-style variety coverage, building upgrades and UI button polish.
- **Integration:** a real starter town goes founding → zone → road/power → growth → tax revenue → save round-trip, plus a 24-month and 36-month soak (`tests/integration.test.js`).
- **Balance:** 10-year managed town grows from 92 to 105 residents, stays solvent and collects $11,970; the neglected variant (20% tax, no plant) stalls at zero (`tests/balance.test.js`).
- **Browser QA:** `node scripts/smoke.mjs` runs 13 steps in headless Chromium at 1280×800 and 390×844 — title, new city, zoning, roads, power, water, growth, budget, newspaper, save/load, mobile overflow, zero console errors. Latest run: [docs/QA.json](docs/QA.json), report in [docs/QA.md](docs/QA.md).

## Architecture

Plain static files served by a tiny zero-dependency Node server (`scripts/serve.mjs`, port 4180, path-traversal guard).

- `src/core/` — pure simulation modules with **no DOM**: RNG, isometric grid math (96×48 tiles), terrain, state, catalog, placement/actions, upgrades, networks, power, water, fields, demand, growth, population, budget, ordinances, approval, disasters, newspaper, history, milestones, query, scenarios, tutorial, clock, save. Every rule is deterministic and Node-testable; simulation code never calls `Math.random()` (seeded `createRng` only).
- `src/render/` — Canvas 2D isometric renderer, procedural building sprite factory, ambient life (cars, smoke, birds, day tint) and minimap helpers.
- `src/ui/` — desktop chrome: menus, pixel icons, toolbar/quickbar, tool and camera controllers, modal/floating window manager, budget, ordinances, City Hall, newspaper, graphs, query, handbook, save, options and title/new-city flows.
- `src/audio/sound.js` — Web Audio sound desk; nothing plays until a user gesture unlocks it.
- `data/prompts.json` — the 50-prompt build contract; `PROMPTS.md` is generated from it. `scripts/complete-prompt.mjs` records evidence per prompt.

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), design rules in [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md), process in [docs/PLAN.md](docs/PLAN.md) and [docs/RESEARCH.md](docs/RESEARCH.md).

## Project docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — module map, simulation loop, save format, deployment
- [docs/QA.md](docs/QA.md) — smoke results, bugs found and fixed, balance numbers
- [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md) — palette, typography, pixel rules
- [docs/PLAN.md](docs/PLAN.md) — 5-phase, 50-prompt plan
- [docs/RESEARCH.md](docs/RESEARCH.md) — SimCity 2000 research notes
- [docs/RELEASE.md](docs/RELEASE.md) — v1.0.0 release evidence and verification
- [Project_state.md](Project_state.md) — living build ledger
- [PROMPTS.md](PROMPTS.md) — all 50 prompts with status and evidence

## License

MIT © 2026 Walker Kirkpatrick. All art, names, text and sounds are original and generated in code; Town Sim 2000 is an homage, not affiliated with or endorsed by the owners of any 1990s city simulator.
