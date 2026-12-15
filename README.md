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

## Play

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?seed=123` to replay a map.

- `1`–`9` pick a building, click to place (Shift-click keeps placing), right-click or `Esc` cancels.
- Click a robot or building to inspect it. Fit weapon modules on robots after the crew lands.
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
```

## Layout

- `engine/` — the simulation, pure TypeScript with integers only (joules, kilograms,
  centi-tiles, ticks). No DOM, no `Math.random`. A double-entry ledger holds every unit of
  energy and material; `ledger.audit()` proves nothing appears or disappears.
  The same seed and order log replay to identical per-sol hashes.
- `web/` — canvas renderer and HTML panels; it reads state and sends orders.
- `cli/` — headless runner, scripted player archetypes (`cli/strategies.ts`) and the balance
  sweep (`npx tsx cli/sweep.ts --seeds 1-100 --strategies all`, report in `reports/BALANCE.md`).
- `tests/` — Vitest suite.
