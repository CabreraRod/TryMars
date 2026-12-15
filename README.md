# Mars Colony — Act 1 (playable slice)

A deterministic colony and defence strategy game on a realistic Mars. Robots land first,
explore, and build a colony against a deadline: the habitat must be powered and stocked
when the crew lands on sol 10. The core is exploration, building, automation and resource
management, played out as numbered Operations (01 Reconnaissance, 02 Infrastructure &
energy, 03 Resource extraction, 05 Habitats & life support, 07 Discovery, 08 Defence &
survival, 06 Colonization; 04 Fuel production comes in Act 2).

Mars is not empty. Two or three alien burrows lie 13–20 tiles from the lander, one of them
near the closest ice. The aliens are not evil: they defend their home. Each burrow has a
territory (a dashed ring once you find it) and a hostility that rises when the colony builds
or digs near it, or kills its creatures, and slowly by itself; it falls again if you pull
back. The angriest burrow sets the colony's threat level: 1 Observation (watchers only),
2 Hostility (small raids on whatever is near their ground), 3 Territorial war (raids on
factories and power), 4 Planetary resistance (large raids on power and the habitat). Raids
leave from the burrow after a "Movement detected" warning, so you know where they come
from. The crew's landing rouses every burrow to level 3 or more and brings an assault.

The aliens are not all alike. Level-2 raids are crawlers; from level 3 runners (fast,
frail, they hunt robots) and spitters (they hit buildings from 2.5 tiles) join them, and at
level 4 and in the crew assault, brutes (slow, armoured, they smash buildings). Each kind has
its own shape on the map. Every creature killed leaves a specimen: build a research lab
(key `0`) and haulers bring the specimens to it, 10 research points each. Points buy
upgrades in the colony panel: Weapons I and II for armed robots, turret capacitors, weak
points (+25% damage, no more brute armour) and tracking (earlier raid warnings; a watcher
you see gives its burrow away).

Armed robots can also attack a burrow (select the robot, pick the burrow). It fights back
with defenders, its hostility climbs as it takes damage, and destroying it leaves a ruin
that never raids again but enrages every other burrow (+250). Turrets never shoot burrows.

The dust storm (sol 6.0–7.6) cuts solar power to 20%, and the burrows use its cover: every
burrow at threat 2+ raids on the storm's last night. Go in prepared: a spare battery,
factories (and spare turrets) switched off, robots charged.

## Play

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?seed=123` to replay a map.

- `1`–`9` and `0` pick a building, click to place (Shift-click keeps placing), right-click or `Esc` cancels.
- Click a robot or building to inspect it. Fit weapon modules on robots after the crew lands;
  an armed robot's panel has Attack (one button per known burrow) and Recall.
- `0` places a research lab; the colony panel's Research section lists every upgrade with
  its cost and status.
- Wheel zooms, drag or arrows/WASD pan, `Space` pauses, `+`/`-` change speed.
- Alert cards over the top-left of the map list what needs attention (unpowered or damaged
  buildings, stranded robots, raids, the habitat schedule...); click one, or press `.` for the
  most urgent, to jump to it. The minimap (bottom right) moves the camera on click or drag;
  `M` shows or hides it.
- Job priorities (0–5) decide what robots do; each robot type is twice as good at its specialty.
  Builders scout unexplored ground when no site needs them ("Scout" priority); nothing can be
  built on dark, unexplored tiles.
- The top bar shows the threat level by number and name; the placement ghost warns when a
  tile is inside or near a known burrow's territory.
- Factories only use batteries above 50%, robot charging above 25%; habitat and turrets always.

## Develop

```
npm test          # conservation, determinism and playthrough tests
npm run sim -- 1 20   # headless scripted player on seeds 1–20
npm run typecheck
npm run e2e       # browser end-to-end tests (Playwright), see below
```

End-to-end tests live in `e2e/` and drive the real page in an installed Chrome (no browser
download; on Windows without Chrome they use Edge, and `PW_CHANNEL=...` picks another
channel). `npm run e2e` starts the dev server on port 5199 by itself and runs every test in a
desktop and a 390×844 viewport; `npm run e2e:ui` opens Playwright's UI mode, and
`npx playwright show-report` opens the last HTML report. The tests pause the game and advance
it with `window.game().step()`, so they never wait on the clock; `window.view()` is a
read-only copy of the camera and selection for them. They cover boot, building, pause and
speed, save/load, export/import, alerts, the minimap, the end-of-match overlay and an axe
accessibility scan.

## Layout

- `engine/` — the simulation, pure TypeScript with integers only (joules, kilograms,
  centi-tiles, ticks). No DOM, no `Math.random`. A double-entry ledger holds every unit of
  energy and material; `ledger.audit()` proves nothing appears or disappears.
  The same seed and order log replay to identical per-sol hashes.
- `web/` — canvas renderer and HTML panels; it reads state and sends orders.
- `cli/` — headless runner, scripted player archetypes (`cli/strategies.ts`: careful,
  greedy-eco, turtle, no-storm-prep, idle, rush-habitat, aggressive) and the balance sweep
  (`npx tsx cli/sweep.ts --seeds 1-100 --strategies all`, report in `reports/BALANCE.md`).
- `tests/` — Vitest suite.
- `e2e/` — Playwright browser tests (`playwright.config.ts`).

Saves store the seed and the order log and replay them on load. GAME_VERSION 0.3.0 changed
the rules (creature kinds, specimens, the storm raid, nearest-then-lowest-id targeting), so
saves written by 0.2.x builds no longer load; the game says so instead of loading a
different colony.
