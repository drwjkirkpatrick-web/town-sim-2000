# Project State: Town Sim 2000

> **Last updated:** 2026-12-27
> **Current phase:** Complete — v1.1.0 released (visual variety + button polish)
> **Overall health:** green — 142 tests passing, browser QA 13/13, zero console errors

---

## 1. Goal
Build an original, browser-based isometric city builder — "Town Sim 2000" — that looks and feels like a 1994 SimCity 2000-era desktop game, delivered as 50 verified, saved prompt steps.

## 2. Current Status
### Done
- [x] Research dossier (`docs/RESEARCH.md`) and 50-prompt plan (`docs/PLAN.md`, `data/prompts.json`, `PROMPTS.md`)
- [x] Prompts 01–48 complete: scaffold, 1990s chrome, seeded iso terrain, renderer/camera/tools, title and New City, clock/speeds, save/load/autosave, roads/rail/bridges, power, water + underground view, R/C/I light/dense zoning and overlays, procedural buildings, 2×2 blocks, construction/abandonment, civic services, budget, ordinances, approval + City Hall, fires/dispatch, natural disasters, The Town Crier, minimap, query, graphs, draggable windows, Web Audio sound desk, ambient life, handbook, scenarios, terraform tools, milestones, visual style guide, responsive mobile layout, accessibility, perf readout, integration/soak/prompt-contract tests, browser smoke QA, balance pass.
- [x] `README.md`, `docs/ARCHITECTURE.md`, `docs/STYLE-GUIDE.md`, `docs/QA.md` + `docs/QA.json` written.
- [x] **Blender sprite pipeline (2026-12-28):** `scripts/blender/ts2_render.py` + `render_all.py` render every tile, tree and building as polished 3D sprites (headless Cycles on the Jetson, game palette, auto-calibrated 2:1 dimetric camera, 2× supersample, tight-crop RGBA PNGs) into `sprites/` with per-item pixel-stat verification and contact sheets — 57/57 items green (10 tiles, 24 trees, 23 buildings), `sprites/manifest.json` records sizes and stats.

### In Progress
- [x] **Prompt 49:** documentation set, link check, README, architecture, QA and state ledger.
- [x] **Prompt 50:** public repo created and pushed, GitHub Pages enabled, live URL verified in Chromium, v1.0.0 tagged.

## 3. Architecture & Key Decisions
| Decision | Rationale | Date |
|---|---|---|
| Plain ES modules + Canvas 2D, zero runtime deps | Instant launch, no build chain, pixel control | 2026-12-27 |
| Pure `src/core` vs `src/render`/`src/ui` split | Deterministic unit tests; renderer stays disposable | 2026-12-27 |
| 50-prompt contract in JSON + generated PROMPTS.md | Machine-checkable progress and evidence | 2026-12-27 |
| Original code-drawn art only | Legal clarity and a consistent palette | 2026-12-27 |
| Floating draggable windows + centered modals | Authentic 1990s desktop, non-blocking city inspection | 2026-12-27 |
| GitHub Pages from root | Static files, shareable HTTPS link, no server | 2026-12-27 |
| Port 4180 | Avoids 4173 used by another local app | 2026-12-27 |

## 4. Verified Numbers
- `npm test`: **147 pass / 0 fail** (incl. integration 24-month + 36-month soak, 10-year balance, prompt contract, a11y, perf soak, 24-style variety audit, UI polish checks).
- `node scripts/smoke.mjs`: **13/13 steps**, 0 page errors/console errors, ~19 s; desktop 1280×800 and mobile 390×844; artifacts `docs/qa/smoke-*.png`, `docs/QA.json`.
- Prompt contract: 50 sequential prompts, phases 10/11/10/10/9, every done prompt has evidence.

## 5. Blockers & Risks
- GitHub Pages propagation can take a minute after first enable → poll the live URL before tagging.
- Relative asset paths matter on Pages project sites → keep all URLs relative (already true; no leading-slash imports in app code).

## 6. Next Step (only ONE)
> **Next:** None required — v1.0.0 is live. Future ideas: additional scenarios, more civic buildings, shareable city seeds, and optional import/export polish.

## 7. Environment & Tooling Notes
- Node v22.22.2, npm 10.9.7; Chromium in `~/.cache/ms-playwright/chromium-1234/`; `playwright-core` resolvable from `/home/walker/node_modules`.
- Runtime target: static files, port 4180 (`npm start`).
- Repo: local `/home/walker/projects/town-sim-2000`, public GitHub `drwjkirkpatrick-web/town-sim-2000`.
- Skills used: `software-development-workflows`, `project-state-management`, `web-design-artifacts`, `threejs-browser-games` (browser smoke + screenshot discipline).

## 8. References
- Research: `docs/RESEARCH.md`
- Plan: `docs/PLAN.md`
- Prompt contract: `data/prompts.json` → `PROMPTS.md`
- Release: `docs/RELEASE.md`
- Architecture: `docs/ARCHITECTURE.md`
- QA: `docs/QA.md`, `docs/QA.json`
- Style guide: `docs/STYLE-GUIDE.md`

---

## Session Log
- 2026-12-27 — Researched SimCity 2000 (Wikipedia, manual, reference notes); wrote dossier, plan, state and 50-prompt contract; port moved 4173 → 4180.
- 2026-12-27 — Built prompts 01–28 across foundation, 1990s desktop, simulation core, growth, budget, ordinances, approval/City Hall.
- 2026-12-27 — Built prompts 29–31: fires/dispatch, natural disasters, The Town Crier newspaper.
- 2026-12-27 — Built prompts 32–41: minimap, query card, graphs, floating window manager, sound desk, ambient life, handbook, scenarios, terraform tools, milestones.
- 2026-12-27 — Built prompts 42–45: style guide, responsive/touch layout, accessibility, perf counters/soak.
- 2026-12-27 — Prompts 46–48: integration + contract tests (140→142), smoke QA script, QA report, balance pass.
- 2026-12-27 — Prompt 49: README, architecture, QA, style guide, state ledger.
- 2026-12-27 — Prompt 50: released v1.0.0 at https://drwjkirkpatrick-web.github.io/town-sim-2000/ (Pages verified HTTP 200, live Chromium check 0 errors).
- 2026-12-27 — v1.1.0: 24 tree/shrub species, 24 styles for each of 9 major zone building families (216 looks), polished button system, variety contact sheets + in-game expo screenshot, 147 tests, smoke 13/13 — pushed live.
