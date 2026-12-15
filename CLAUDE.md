# Mars Colony: engineering standards

Deterministic colony + alien-defence strategy game in TypeScript. These rules are
enforced by CI (`.github/workflows/ci.yml`); a PR that breaks one does not merge.

## Architecture boundary

- `engine/` is the pure simulation. It imports only sibling `engine/` modules (not even
  `import type` from `web/` or `cli/`), never the DOM, Node APIs or npm packages.
- `web/` reads `game.state` and helper getters to render, and changes the game **only**
  through `game.order(o)` (the `Order` union in `engine/game.ts`). No UI code mutates
  state, posts to the ledger, or calls `step()` logic out of band.
- `cli/` is headless tooling (runner, scripted player, checks). It uses the same public
  engine API as the UI.
- Any new player action is a new `Order` variant handled in `Game.order()`, so it is
  logged and replayable, and is accepted by `validateOrder` in `engine/persist.ts` (saves
  reject unknown orders). Orders: place, cancel, toggle, priority, minerMode, arm,
  queueRobot, attack, recall, research.

## Determinism rules (engine/)

- No `Math.random` (use `engine/rng.ts`, seeded mulberry32), no `Date`, `performance`,
  timers, `document`/`window`/`globalThis`/`self`, `process`, `crypto`, `navigator`,
  `localStorage`, `Intl`, `toLocale*`/`localeCompare`, `structuredClone`, `eval`,
  `Function`, computed `import()`.
- All state is integers below 2^53: joules, kg, centi-tiles (100 per tile), ticks.
  No float literals (`0.5`, `1e-3`) and no `**` (write the multiplication out); express
  fractions as integer ratios (`Math.floor((x * 7) / 10)`) or per-mille/percent constants.
- Every division is floored or truncated (`Math.floor`, `Math.trunc`). This is a review
  rule: the static guard cannot check it, so reviewers must.
- `Math` is whitelisted per member: only `Math.abs/floor/ceil/trunc/round/min/max/sign/
  sqrt/imul/clz32`. Transcendental functions (`sin/cos/exp/log/pow/atan2/hypot/cbrt`...),
  constants (`Math.PI`), `Math['x']`, `Math?.x` and destructuring are not allowed.
- Iteration order must be deterministic: arrays or insertion-ordered `Map`/`Set`; sort
  with a total order (tie-break on id) whenever order affects the outcome.
- Same seed + same order log must replay (`Game.replay`) to identical per-sol hashes.
- The rules above, except division flooring and iteration order, are checked statically
  over `engine/**` by `npm run check:engine` (`cli/check-engine.ts`, tested in
  `tests/check-engine.test.ts`). Do not add allow-list entries without a comment
  explaining why the code is still deterministic.

## Ledger rules

- Energy (`J`) and every material move only via `Ledger.post` (transfer between
  accounts) or `Ledger.convert` (recipe; mass in must equal mass out by `KG_PER_UNIT`).
  Never assign to a stock directly.
- Sources and sinks are explicit accounts (e.g. `earth` for the starting kit, `alien`
  for the specimen a killed creature leaves, `analysed` for specimens a lab used up);
  nothing is created or destroyed silently. Research points are a counter in
  `state.research`, not a material: they have no mass and never enter the ledger.
- `ledger.audit()` must return `[]` after every tick. Overdrafts throw; fix the caller,
  do not clamp in the ledger.

## Adding content (tables in `engine/constants.ts`)

- **Building**: add the id to `BuildingKind`, a `BuildingSpec` entry in `BUILDINGS`
  (parts, buildTicks, hp, power W; optional solar W, storage J, chargeW, `recipe`,
  `outputCap`, hotkey `key`, `help`), and to `BUILDABLE` if the player can place it.
  Recipes must balance by mass. Then handle any special behaviour in `engine/game.ts`
  and its drawing in `web/render.ts`.
- **Robot**: add to `RobotKind` and `ROBOT_NAMES`, give it a `SPECIALTY` entry in
  `engine/game.ts` (job categories it does at double speed), then UI in `web/`.
- **Material**: add to the `Material` type, `MATERIALS` and `KG_PER_UNIT` (kg per unit;
  `J` is massless). Any recipe that uses it must still balance.
- **Waves / timing**: `WAVES` (only the crew-arrival assault; it spawns at the burrows and is
  scaled by hostility), `DUST_*`, `STORM_RAID_TICK` (the raid the storm brings forward),
  `CREW_LANDING_SOL`. Watts are converted with `joulesPerTick()`; never hand-compute J per tick.
- **Creature kind**: add to `AlienKind`, `ALIEN_KINDS` and `ALIEN_KIND_SPECS` (hp, robot and
  building damage as percentages of the raid/wave spec, speed, reach, armour %), put it in
  `RAID_MIX` (per threat level, index 0 = level 2) and/or `WAVE_MIX` (composition is by
  index, no RNG), handle special targeting in `Game.retarget`, then give it its own
  **shape** in `web/render.ts` (`drawAlien`; never colour alone) and a tooltip line.
- **Upgrade**: add to `Upgrade`, `UPGRADES` (name, cost in research points, optional
  `requires`, help) and `UPGRADE_ORDER` (display order; `engine/persist.ts` validates
  upgrade ids against it). Apply the effect through a `Game` helper (`armedDps`,
  `armedRange`, `turretFireW`, `raidWarning`, `damageTo`) with an integer percentage
  constant (`WEAPONS_*`, `CAPACITOR_PCT`, `WEAK_POINTS_PCT`, `TRACKING_WARNING`).
- **Research lab**: `LAB_POINTS` per specimen, `LAB_TICKS` per specimen, `LAB_SPECIMEN_CAP`,
  `COLLECT_KEEP_OUT` (tiles around a standing burrow where robots leave specimens alone).
- **Burrow attacks**: `NEST_HP`, `NEST_ALERT_TICKS`, `NEST_DEFENDER*`, `NEST_DEFEND_*`,
  `NEST_HIT_STEP` / `HOST_NEST_HIT` (own hostility per damage), `HOST_NEST_DESTROYED`
  (every other burrow). Turrets never target burrows; only the `attack` order does.
- **Burrows and hostility**: placement `NEST_*` (count, distance band, spacing, ice rule,
  territory radius, hp; generated in `engine/world.ts`), hostility sources `HOST_*` and
  `HOSTILITY_PERIOD`, levels `THREAT_LEVELS` / `THREAT_NAMES`, raids per level `RAIDS`
  (index 0 = level 2) with `RAID_*`, watchers `OBSERVER_*`. Behaviour lives in
  `engine/game.ts` (`updateHostility`, `nestActivity`, `retarget`). Keep every value an
  integer; per-period amounts, not per-tick fractions.
- **Exploration**: `REVEAL_*`, `SCOUT_RADIUS`, `NEST_DETECT`, `MAP_SURVEY_*`. Fog is
  `state.explored` (one entry per tile); `canPlace` refuses unexplored tiles.
- **Operations / missions**: `engine/objectives.ts`. A mission's `id` is what latches in
  `state.objectivesDone` and what `cli/sweep.ts` reports, so never rename an id; add new ones.
  Add the id to `SUGGEST` to make it the panel's highlighted guidance.

## Tuning workflow

1. Record the baseline: `npm run sim -- 1 20` (prints `won N/M`; currently 15/20).
2. Change constants only (one idea per change).
3. Re-run the same sweep, and a wider one (`npm run sim -- 1 100`) for anything that
   moves the result. Compare win rate and loss reasons against the baseline.
4. Put the before/after win rate in the commit message or PR. CI fails below 14/20
   (`npm run check:balance`, i.e. `cli/check-balance.ts 1 20 14`). If a deliberate
   difficulty change needs a new floor, change it in that `package.json` script in the
   same PR and say why.

5. For anything that touches balance, also run `npx tsx cli/sweep.ts --seeds 1-100
   --strategies all` before and after; it regenerates `reports/BALANCE.md` above the
   hand-written findings (which it keeps). Targets: careful 75-90%, no archetype above
   95%, idle 0%, no-storm-prep at least 8 points below careful.

## Testing expectations

- Every engine feature or bug fix gets a Vitest test in `tests/`.
- The conservation test (audit clean every tick of a full match) and the replay test
  (identical per-sol hashes) must stay green; never weaken or skip them.
- Tests are deterministic: fixed seeds, no wall-clock assertions.
- Browser e2e tests live in `e2e/` (Playwright). Open the page with a fixed `?seed=N`, pause
  with the pause button, and advance time with `window.game().step()` in `page.evaluate`, never
  with sleeps. Read the camera/selection through the read-only `window.view()` hook. Prefer
  ids and `data-act` selectors; avoid exact balance numbers. A new player-facing flow gets an
  e2e test. Fix accessibility violations; do not add entries to `KNOWN` in `e2e/a11y.spec.ts`
  (it holds the two issues found when the suite was added).

## Commands

```
npm run typecheck
npx tsx cli/check-engine.ts      # determinism guard
npm test
npm run build
npx tsx cli/check-balance.ts     # balance smoke test (seeds 1-20, floor 14)
npm run sim -- <seed> <count>
npm run e2e                      # Playwright browser tests (starts Vite on :5199)
```

## Git workflow

- Never commit to `main` directly: work on a feature branch (`feat/...`, `fix/...`,
  `tune/...`), keep commits small and focused, open a PR, merge only with CI green.
- Commit messages: imperative summary line under ~70 chars, blank line, body explaining
  why (and win-rate numbers for tuning). End AI-assisted commits with the trailer:

  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```
- Line endings are LF (`.gitattributes`, `.editorconfig`); do not commit CRLF churn.

## Definition of done

- Typecheck, engine guard, tests, build and balance smoke test all pass locally and in CI.
- New engine behaviour has a test; ledger audit is clean and replay hashes match.
- Win rate on seeds 1-20 reported if gameplay or constants changed.
- UI changes checked in the browser (`npm run dev`) and the e2e suite green (`npm run e2e`,
  desktop and narrow projects; CI runs it as the `e2e` job).
- README/CLAUDE.md updated if a command, rule or table changed.
