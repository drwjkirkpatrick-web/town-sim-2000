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
