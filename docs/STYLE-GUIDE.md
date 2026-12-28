# Town Sim 2000 — Style Guide

## Palette
- Grass: `#7aa44e #6f9f48 #689843 #5f903e`; cliffs `#9a7648` / `#6f5234`
- Water: `#1743b8 #1a49c2 #143ba6 #1c50cd`; glints `#4f8df2 #80b4ff #a8d0ff`
- Zones: R `#3a9b48`, C `#3f6fd4`, I `#d5a52e` (always paired with a letter glyph)
- Chrome: silver `#c6c6c6`, highlight `#f6f6f4`, shadow `#8a8a8a`, dark `#4c4c4c`, ink `#101010`, window blue `#1f3f8f`, gold `#f2c14e`, paper `#f1ead4`

## Rules
1. 2:1 isometric diamonds, 96×48 tiles, 12px elevation steps, `imageSmoothingEnabled = false`.
2. Flat saturated fills, 1px dark outlines, hard offset shadows. No rounded SaaS cards, no soft drop shadows, no external art.
3. Every window is a beveled silver frame with a blue title bar and square close box.
4. Icons are original 12×12 pixel maps painted at 2× and scaled with pixelated CSS.
5. Zones use stipple + color + glyph; dense zones add stacked ticks.
6. Typography: compact bold sans for chrome, monospace for numbers; the title wordmark is painted low-res and scaled nearest-neighbour.
7. Motion is subtle: water glints, smoke, small cars, birds, slow tint. Respect `prefers-reduced-motion`.
8. All art is drawn in code — no copied sprites, logos, screenshots, text or audio.

## Variety & button polish (v1.1.0)
- Trees: 24 species in `src/render/sprites.js` (`TREE_SPECIES`) — round broadleaf, conifer, columnar, birch, willow, bush and dead-snag silhouettes; unique leaf palettes; blossoms/berries/flowers.
- Buildings: 24 styles for each of 9 major families (`house`, `apartment`, `apartment-block`, `shop`, `office`, `office-block`, `factory`, `factory-large`, `factory-complex`) via `styleFor(family, variant)` in `src/render/variety.js`. Growth rolls `variant` over 0–23.
- Buttons: shared layered bevel (`inset` highlight + `inset` shadow + 1px hard drop), hover lift only on desktop icons, pressed state shifts 1px, active tool gets a dark inset blue and a 2px gold underline, quickbar icons sit in a tiny recessed well, close box turns red on hover. Always square corners, dotted focus ring.

## High-density art & upgrades (v1.2.0)
- Tile geometry is 96×48 with 12px elevation steps; all 64px-basis detail art scales via `TILE_SCALE = 1.5`.
- Blender renders are authored at 96 px per tile width (`TILE_PX = 96`) and carry layered trim, frames, roof clutter and landscaping. The 23 `building-*-upgraded` renders use gilded trim, a rooftop lantern where the roof is flat, a summit flag, planters and warm sconces.
- Upgraded buildings are marked by `b.upgraded = 1`: sprites request `<asset>-upgraded` first, and the procedural fallback draws a gold base band, rooftop gold plaque and red pennant.
- The Query window upgrade panel uses the same beveled button system with a green notice strip after purchase. Gold (`#e4b03a`) is reserved for upgrades, milestones and the active-tool underline.
