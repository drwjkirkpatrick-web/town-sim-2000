# Project State: Town Sim 2000

> **Last updated:** 2026-12-27
> **Current phase:** planning → build (prompt 01 next)
> **Overall health:** green

---

## 1. Goal
Build an original, browser-based isometric city builder — "Town Sim 2000" — that looks and feels like a 1994 SimCity 2000-era desktop game, delivered as 50 verified, saved prompt steps.

## 2. Current Status
### Done
- [x] Research dossier on SimCity 2000 (`docs/RESEARCH.md`)
- [x] Build plan (`docs/PLAN.md`) and living state file
- [x] 50-prompt machine-readable contract (`data/prompts.json`, `PROMPTS.md`, render + verify scripts)

### In Progress
- [ ] Phase 1 — prompt 01: scaffold & prove the stack

### Not Started
- [ ] Phases 1–5 prompts 01–50 (see `PROMPTS.md`)

## 3. Architecture & Key Decisions
| Decision | Rationale | Date |
|---|---|---|
| Plain ES modules + Canvas 2D, zero runtime deps | Instant browser launch, no build toolchain, authentic pixel control | 2026-12-27 |
| Pure `src/core` vs `src/render`/`src/ui` split | Deterministic unit tests; renderer stays disposable | 2026-12-27 |
| 50-prompt contract in JSON + generated PROMPTS.md | Machine-checkable progress; no prompt done without evidence | 2026-12-27 |
| Original code-drawn art only | Legal clarity and a consistent 256-color-style palette | 2026-12-27 |
| GitHub Pages for live build | Static files; shareable browser link; no server needed | 2026-12-27 |

## 4. Blockers & Risks
- **Risk:** visual fidelity slips into generic modern UI → screenshot + vision review every visual prompt, STYLE-GUIDE rules.
- **Risk:** simulation balance untested across long play → scripted integration town + manual browser playchecks.
- **Risk:** Jetson Chromium render speed → visible culling, sprite cache, perf budget prompt 45.

## 5. Next Step (only ONE)
> **Next:** Execute prompt 01 — scaffold the zero-dependency app, static server, test runner and first page, then mark it done in `data/prompts.json` and commit.

## 6. Environment & Tooling Notes
- Node v22.22.2, npm 10.9.7; Chromium in `~/.cache/ms-playwright/chromium-1234/`; `playwright-core` resolvable from `/home/walker/node_modules`.
- Runtime target: static files, port 4180 (`npm start`).
- Repo: local `/home/walker/projects/town-sim-2000`, intended public GitHub `drwjkirkpatrick-web/town-sim-2000`.
- Skills used: `software-development-workflows`, `project-state-management`, `web-design-artifacts`, `threejs-browser-games` (browser smoke + screenshot discipline).

## 7. Recent Session Log
- 2026-12-27: Researched SimCity 2000 (Wikipedia, manual, Power/Politics/Planning book, reference screenshot); wrote dossier, plan, state and 50-prompt contract.

## 8. References
- Research: `docs/RESEARCH.md`
- Plan: `docs/PLAN.md`
- Prompt contract: `data/prompts.json` → `PROMPTS.md`
