# Mars Colony — Act 1 (playable slice)

A deterministic colony and defence strategy game on a realistic Mars. Robots land first,
build the colony against a deadline, and defend it from native aliens; the crew lands on
sol 10 with weapon modules, and the aliens escalate.

## Play

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?seed=123` to replay a map.

- `1`–`9` pick a building, click to place (Shift-click keeps placing), right-click or `Esc` cancels.
- Click a robot or building to inspect it. Fit weapon modules on robots after the crew lands.
- Wheel zooms, drag or arrows/WASD pan, `Space` pauses, `+`/`-` change speed.
- Job priorities (0–5) decide what robots do; each robot type is twice as good at its specialty.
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
- `cli/` — headless runner and a scripted player used for tests and balancing.
- `tests/` — Vitest suite.
