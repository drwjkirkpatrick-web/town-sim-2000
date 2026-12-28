# Research Dossier — SimCity 2000 and the Town Sim 2000 remake

*Researched 2026-12-27. This is a design brief for an original, code-drawn browser homage. Town Sim 2000 is not affiliated with or endorsed by Maxis or Electronic Arts, and uses no original SimCity 2000 art, code, sounds or text.*

## 1. What SimCity 2000 was

- **Developer / designers:** Maxis; designed by Will Wright and Fred Haslam, with art direction by Jenny Martin. [^wiki]
- **Release:** Classic Mac OS in December 1993, MS-DOS in February 1994, then a long tail of ports (Windows 1995, SNES, Saturn, PlayStation, N64, Game Boy Advance and others). [^wiki]
- **Genre:** City-building simulation. The player is mayor, planner and budget director of a growing town. [^wiki][^manual]
- **Scale of success:** roughly 4.23 million copies sold; the game is often described as the template for later urban simulators. [^wiki]
- **Critical standing:** praised for detailed, colorful graphics, the improved toolbar/menu interface, gameplay and music; won Best Simulation at the 1994 Codie awards. [^wiki]

## 2. Presentation: why it still looks like *SimCity 2000*

- **Near-isometric dimetric view** instead of the top-down view of SimCity Classic. Land has elevation and an underground layer exists for pipes and subways. [^wiki]
- **Tile language:** the terrain is divided into tiles of roughly 200 × 200 ft (about an acre). Tiles are raised or lowered through 32 altitude levels, and buildings/roads are built from tiles. [^manual]
- **Resolution and palette:** the PC release ran at 640 × 480 SVGA in 256 colors; the art mixed deco, modern and ornate buildings rather than one uniform style. [^powerbook]
- **Camera:** three zoom levels and 90° view rotation gave a pseudo-3D, rotatable 360° panorama. [^powerbook][^manual]
- **Interface:** a beveled early-90s desktop window; a movable city toolbar with chunky square icons; a title bar showing date, city name and funds; cascading menus; separate floating windows for city information. [^manual][^moby]
- **Color memory:** saturated royal-blue water, golden-brown and terracotta towers, gray road ribbons with yellow dash lines, red bridges, bright green parks and deep green trees. The city is dense, detailed and legible even in a tiny screenshot. [^refshot]

**Remake translation.** We cannot ship 1994 bitmaps. Instead we reproduce the *grammar*: 2:1 isometric diamonds, 64-pixel-wide tiles, stepped cliffs, painter-sorted buildings, flat saturated palette, 1-pixel dark outlines, dithered water, and original 16×16 pixel icons drawn from code. Chrome uses raised/sunken bevels, silver panels, tiny bold type and a centered title readout — no rounded SaaS cards.

## 3. Core loop

From the manual's "What Makes a (Sim)City?" and the tutorial flow:

1. **Zone** residential (green), commercial (blue) and industrial (yellow) land. Zones can be any square/rectangle dragged on the grid; each has light and dense variants. [^manual]
2. **Connect** zones with roads. In our remake roads are required for development and become the visual spine of the town.
3. **Power** every zone: place a power plant, then string power lines to each zone. Zones do not pass power to each other without lines. [^manual]
4. **Water** becomes necessary as density rises: pumps, pipes, towers and treatment. The manual notes a small town can start without water, but dense growth needs it. [^manual]
5. **Collect property taxes** and manage the budget; tax rates, service funding, bonds and ordinances are the mayor's levers. [^manual]
6. **Read demand.** The RCI demand indicator shows bars above the line for demand and below for oversupply, for residential, commercial and industrial zones. [^manual]
7. **Add services and quality of life** — police, fire, schools, hospitals, parks, stadiums, libraries, museums. In the original these are needed to keep a large city healthy and attractive. [^wiki][^manual]
8. **Watch the newspaper** for opinion, warnings and jokes. [^wiki]

The original has no true victory condition; an "exodus" of 300 Launch Arcologies in 2051+ is the closest thing. [^wiki] Our remake uses open-ended Free Play plus two goal scenarios (Harbor Rebound and Millennium Boom) so a browser session has a finish line if the player wants one.

## 4. Systems worth preserving

### Zones and growth
- Three basic zone families: residential, commercial, industrial; light density and dense variants. [^manual]
- Free-size zoning by click-dragging; re-zoning an identical patch is free, changing type or density costs. [^manual]
- Buildings appear in stages: under construction, occupied, and (when a neighbourhood declines) abandoned and darkened. [^wiki]
- Original zone tiles are not just flat colors: SC2K overlays colored grids on the terrain so the land still reads underneath. Our overlay uses stipple + color + letter glyphs.

### RCI demand
- Shown in the city toolbar as three bars: up for demand, down for oversupply. [^manual]
- A new city needs all three sectors to feel alive. Taxes, jobs, population and quality-of-life push demand up or down.
- Our model: demand is a smoothed function of job balance, population, tax rates, approval, land value and vacant zoned supply. It is deliberately legible: every bar has a tooltip and a matching monthly history graph.

### Budget
- Property tax is the main revenue. The manual sets a default 7% and allows 0–20%; SC2K lets the player set R/C/I rates separately. [^manual][^wiki]
- The budget window shows year-to-date and year-end estimates for property taxes, ordinances, bond payments, police, fire, health/welfare, education and transit. [^manual]
- Departments can be funded at percentages; bonds borrow against future revenue and add interest payments. [^manual]
- Our remake keeps the two-column ledger, adds sliders with immediate projections, and offers a $10,000 bond at 8% simple annual interest.

### Ordinances
The manual groups ordinances into Finance, Safety & Health, Education, Promotional and Other. Examples and trade-offs documented there: [^manual]
- 1% Sales Tax: revenue, may inhibit commerce.
- 1% Income Tax: revenue, may discourage residential growth.
- Legalized Gambling: revenue, increases crime.
- Parking Fines: small steady revenue, hinders commercial growth a little.
- Volunteer Fire Department: cheap fire protection, weaker in a big city.
- Public Smoking Ban / Free Clinics / Junior Sports: health benefits at a cost.
- Pro-Reading Campaign: education, prepares for high-tech industry.
- Neighborhood Watch: reduces residential crime.
- Tourism Advertising / Business Advertising / City Beautification / Annual Carnival: promotional spending with different payoffs.
- Energy Conservation: after ramp-up, lets power plants serve up to 15% more buildings.
- Pollution Controls: reduces pollution at a cost.

Our 12 chosen ordinances keep these trade-offs and expose them as a single grouped ledger.

### Services and liveability
- Police, fire, health and education carry both coverage and morale effects. Parks, stadiums and clean water raise desirability; industry and traffic lower it through pollution. [^manual]
- Our per-tile fields: police, fire, school, health, park and stadium coverage; pollution; crime; education; land value. Land value feeds dense growth, tax base and approval.

### Disasters
- Fire, flood, tornado, earthquake, hurricane, riots, nuclear meltdown, monster and others appear across the original and its scenario pack. [^wiki]
- Best defence is prevention: better fire coverage reduces fire risk. [^manual]
- Our remake ships five player-triggerable disasters (fire, tornado, earthquake, flood, meteor) plus a No Disasters switch. Natural hazards are seeded and testable.

### Newspaper
- Pre-written articles with variable names, delivered yearly or read on demand; humorous headlines and a "Miss Sim" advice column existed. [^wiki][^manual]
- Our Town Crier is original: templated stories insert live city name, date, funds, population and approval, with event extras and an archive of the last 12 issues.

## 5. Interface archaeology

The reference screenshot shows the whole design in one glance: a pale gray Mac/Windows menu bar across the top, a centered title line (`Jul 2256 New Haven $61,909`), and a three-column floating tool palette on the left with dozens of tiny colorful icons. The rest is city — no dashboard cards, no white space, no sidebar. [^refshot]

Our recreation:
- **Top menu bar:** File, Speed, Options, Disasters, Windows, Newspaper, Help.
- **Title bar:** centered `Mon YYYY · City Name · $Funds`.
- **Left tool palette:** floating beveled window, 3 columns, grouped icon buttons, RCI gauge at the bottom.
- **City canvas:** full-bleed behind the chrome; no rounded corners anywhere.
- **Right HUD:** slim vertical stack of quick-window buttons (Map, Budget, Ordinances, Graphs, Paper, Save, Handbook) to keep features discoverable without hunting menus.
- **Bottom status strip:** active tool, price, hint, hovered tile coordinates.
- **Windows:** beveled, blue title bars, close boxes, draggable, stacking. Newspaper and budget windows are the stars.
- **Fonts:** compact bold sans for chrome; monospace digits for money, dates and coordinates. The title wordmark is rendered at low resolution and upscaled with nearest-neighbour to get real pixel edges.

## 6. What we deliberately do not copy or attempt in v1.0

- No original sprites, tile sets, fonts, sounds, music, newspaper copy, manual text or code. Everything in the game is original and code-generated.
- No Launch Arcologies, SCURK building editor, Network Edition multiplayer, airports/seaports, subways/tunnels, or every one of the nine power-plant types. We ship five plants (coal, oil, wind, solar, nuclear) that capture the cost/output/pollution trade-off.
- No 32-level terrain extremes; our maps use 8 height steps, enough for recognizable cliffs and plateaus while staying readable at 64 px tiles.
- No real-time 3D. The look is deliberately 2D isometric pixel art drawn on Canvas 2D.

## 7. Sources

[^wiki]: Wikipedia, "SimCity 2000" — https://en.wikipedia.org/wiki/SimCity_2000 (accessed 2026-12-27).
[^manual]: Michael Bremer, *SimCity 2000: The Ultimate City Simulator — User's Manual* (Maxis, 1993), PDF hosted at ClassicReload — https://classicreload.com/sites/default/files/sim-city-2000-manual.pdf (accessed 2026-12-27). Specific sections: "From SimCity to SimCity 2000", Tutorial 1, "What Makes a (Sim)City?", City Toolbar, Budget Window, Ordinance Window, Appendix.
[^powerbook]: *SimCity 2000: Power, Politics, and Planning* (Revised Edition), full text at Internet Archive — https://archive.org/stream/SimCity_2000_Power_Politics_and_Planning_Revised/SimCity%202000%20Power%20Politics%20and%20Planning%20Revised_djvu.txt (accessed 2026-12-27). Art director interview and display specs.
[^moby]: MobyGames reader reviews, "SimCity 2000" — https://www.mobygames.com/game/657/simcity-2000/reviews/ (accessed 2026-12-27). 640×480 SVGA / 256-color notes, interface and rotation observations.
[^refshot]: Reference screenshot, "Sc2kscr.png", Wikipedia file page — https://en.wikipedia.org/wiki/File:Sc2kscr.png (viewed 2026-12-27; used for visual analysis only, not redistributed).
