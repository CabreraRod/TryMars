# Marte: The First Colony — engineering standards

Deterministic strategy game in TypeScript: construction, automation, exploration and combat, with a mystery.
The aliens are defending their home; nothing in the game may call them invaders, and before the crew lands
nothing may name them or attack. (The story has five acts; the code counts three phases in `state.act`: 1 and 2 cover acts I to IV, 3 is act V.) These rules are
enforced by CI (`.github/workflows/ci.yml`); a PR that breaks one does not merge.

## Architecture boundary

- `engine/` is the pure simulation. It imports only sibling `engine/` modules (not even
  `import type` from `web/` or `cli/`), never the DOM, Node APIs or npm packages.
- `web/` reads `game.state` and helper getters to render, and changes the game **only**
  through `game.order(o)` (the `Order` union in `engine/game.ts`). No UI code mutates
  state, posts to the ledger, or calls `step()` logic out of band.
- `data-act` marks a clickable control and names its action. Never put it on a container: clicks and
  the keyboard both look for the nearest one.
- The board is 3D (Three.js), all under `web/scene/`: `terrain.ts` (ground from the seed, fog of war,
  sector grid), `models.ts` (every model, built from primitives: no asset files), `scene.ts`
  (renderer, camera, light, one object per entity) and `overlay.ts` (2D marks, bars and labels on
  top). Heights are decoration: movement in the engine is flat. `web/view.ts` holds the camera state and
  must stay free of Three.js and the DOM (unit tests import it). `?quality=low` / `high` forces the
  quality level; software renderers get `low`.
- `cli/` is headless tooling (runner, scripted player, checks). It uses the same public
  engine API as the UI.
- Any new player action is a new `Order` variant handled in `Game.order()`, so it is
  logged and replayable, and is accepted by `validateOrder` in `engine/persist.ts` (saves
  reject unknown orders). Orders: place, cancel, toggle, priority, minerMode, arm,
  queueRobot, fit, attack, recall, research, rover, land, sample, auto, focus, answer, path.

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
- Sources and sinks are explicit accounts (e.g. `earth` for the starting kit and ship
  cargo, `alien` for the specimen a killed creature leaves, `atmosphere` for captured CO2,
  `analysed` for specimens a lab used up, `metabolised` for what colonists eat and
  breathe, `ship` for the propellant the second ship loads);
  nothing is created or destroyed silently. Research points are a counter in
  `state.research`, not a material: they have no mass and never enter the ledger.
- `ledger.audit()` must return `[]` after every tick. Overdrafts throw; fix the caller,
  do not clamp in the ledger.

## Adding content (tables in `engine/constants.ts`)

- **Building**: add the id to `BuildingKind`, a `BuildingSpec` entry in `BUILDINGS`
  (parts, buildTicks, hp, power W; optional solar W, storage J, chargeW, `recipe`,
  `outputCap`, `act` (first act it can be placed in, default 1), hotkey `key`, `help`),
  and to `BUILDABLE` if the player can place it. Hotkeys: digits are Act 1, Act 2 uses
  lowercase letters (`c g r p k`), the berm is `b`, the outpost `o`, the smelter `e`; never `w a s d f m v` (pan and drive, focus, minimap, rover view). Recipes
  must balance by mass: write the chemistry and its integer scaling in a comment. Then
  handle any special behaviour in `engine/game.ts` (power demand in `dispatchPower`,
  production in `runFactories`, routing in `haulJobs`) and its model in `web/scene/models.ts`
  (`building`; its silhouette must be recognisable, the build menu renders it too). A building without inputs (CO2 capture) posts from a
  source account (`atmosphere`), never from nothing; new sources go in `SOURCE_ACCOUNTS`
  (`engine/ledger.ts`).
- **Metal chain**: ore + H2 -> metal + water (`smelter`), metal -> parts (`printer`), stone sintered into
  sites (`BuildingSpec.stone`, kg; `Game.siteLacks`). The smelter returns exactly the water its
  hydrogen took: keep it so. `Game.digOrder` decides what robots dig, `Game.fundedSites` which sites
  get scarce parts. In Act 2 the fuel chain has first call on hydrogen unless parts are few. The kit
  (`KIT_PARTS`) must cover the whole chain after a careless opening: 92 left some colonies stuck.
- **Robot upgrade**: every robot is the same humanoid (`Robot.tools` is what differs). Add to
  `Tool`, `TOOLS` (name, parts, help) and `TOOL_IDS`, give it a `SPECIALTY` entry in
  `engine/game.ts` (job categories it prefers and does at double speed), and its own hardware on
  the model (`robot` in `web/scene/models.ts`), so it can be read from the outline.
- **Material**: add to the `Material` type, `MATERIALS` and `KG_PER_UNIT` (kg per unit;
  `J` is massless), and its name to `MATERIAL_NAMES` (`web/format.ts`). Any recipe that
  uses it must still balance.
- **Waves / timing**: `WAVES` (the crew-arrival assault) and `WAVES2` (the second
  arrival's); both spawn at the burrows and are scaled by hostility. `ALL_WAVES` is both in
  tick order (`state.waveIndex` counts through it, `WAVE_MIX` is indexed by it). `DUST_*`,
  `STORM_RAID_TICK` (the interference the storm brings forward), `CREW_LANDING_SOL`, `CREW2_SOL`.
  Watts are converted with `joulesPerTick()`; never hand-compute J per tick.
- **Prologue**: `new Game(seed, { prologue: true })` starts in Act 0 at tick `-PROLOGUE_TICKS` with
  only `state.rover`; touchdown sets the tick to 0, so every Act 1 date counts from the landing.
  Without it (tests, the balance check, `&rover=0`) the ship is already down at the map's centre.
  The colony's centre is `state.site` (`game.cx`, `game.cy`, `game.dir()`), never `LANDER_*`. Site
  rules are in `Game.siteReport` (`SITE_*`); a site report may only use what has been explored.
- **Recommended sites**: `state.candidates` (`Game.pickCandidates`, `SITE_NAMES`, `SITE_SPREAD`): two good ones and a
  trap, judged (`verdict`) only when the rover gets within `SITE_INSPECT_DIST`. The client must not show a verdict
  before that.
- **Mission Control**: every line is in `web/control/script.ts`, in English and Spanish, with a pure `when(game)`; it is said
  once per match. A new mechanic the player has to notice gets a line there. `web/control/control.ts` queues and speaks them with the
  browser's own voices (some of which run on the browser maker's servers) and always shows the subtitle.
- **Title and landing**: `web/scene/landing.ts`; `view.intro` is its clock and the match does not step while it plays.
  `&intro=0` skips both (tests). `view.chase` is the rover view; picking a spot on the map switches to the view from above.
- **Prospecting**: nothing outside the engine may read `world.ice`, `world.minerals` or `Prospect.deposit` to show or use a
  deposit: ask `Game.iceKnown` / `Game.oreKnown` (proved by a core). `state.prospects` holds the signs, real and false
  (`DECOYS`); cores move in the ledger as `core`; `Game.prospecting` runs the rover's drill and the lander's bench (`ASSAY_TICKS`).
- **The colony plans itself**: `engine/planner.ts`. `wants` is the ordered list of what the robots want (a total per kind, so
  losses are replaced), `bestTile` says where, `planColony` turns it into ordinary orders that `Game.direct` applies while
  `state.auto.on`. Those are not logged: they follow from the state. Every want needs a reason in plain words: the
  player reads it. A new building kind goes in `wants` or the robots never build it. They must stay weak at defence
  unless the focus says otherwise, or the player has nothing to decide. The client turns it on for new matches; tests and the
  hand-built scripts start without it.
- **Mystery (before the crew lands)**: `state.act === 1` has no raids. `Game.meddle` stops factories instead
  (`MEDDLE*`, `Building.jam`), `Game.vanish` takes one robot (`VANISH_*`; `state.missing` holds it and its trail, outside
  `state.robots`, so loops over robots never see it), `Game.mystery` finds it (`Robot.held` until it is mended).
  Anomalies: `ANOMALIES`, `Game.setupAnomalies` (own random stream), `Game.study`. What the player knows is
  derived from the state in `web/journal.ts`: a new clue goes there and gets a Mission Control line. The client must not show
  the end of the trail, or name a threat, before the colony has found it.
- **Turned robots**: the mended robot strays (`STRAY_*`, `state.stray`, task `stray`, `state.cairns`; before the crew
  only, never hostile). A robot never found comes with the first crew-arrival wave as the creature kind `turned`
  (`Game.turn`; `Alien.robot` is the robot itself). After the crew lands, a robot lost within `CAPTURE_DIST` of a
  standing burrow goes to `state.taken` and comes back turned after `TURN_TICKS`. A turned creature that falls leaves
  no specimen: its robot lies down with `Robot.reclaim`, and the `recover` task makes it ours again. Its account
  travels with it: never wreck it while it is taken.
- **What they learn** (Act 2): `LEARN_*`, `HABITS`, `HABIT_TEXT` (what the player reads), `state.learned`. Evidence goes in
  through `Game.teach` and only for something a creature went through or saw, never from the state of the colony itself:
  that is what keeps it fair. `Game.learn` settles one habit a sol and announces it `LEARN_NOTICE` ticks before
  `Game.habit()` returns it; the answers read `habit()` (`retarget`, `kindOf`). A new habit needs its evidence, its answer,
  a counter the player can really use, its `HABIT_TEXT` and a Mission Control line. A turned robot switches factories off
  (`canSabotage`, `SABOTAGE_TICKS`) instead of breaking them.
- **The people** (Act 2): `engine/factions.ts` has the tables (`FACTION_SPECS`, `PROJECTS`, `TRUST_*`, `OFFER_*`) and `People`
  (`state.people`); the behaviour is in `Game`: `politics` (offers and ends), `answer`, `settleProject`, `sway` (the only way to
  move trust), `trusts` / `refuses` / `runs` (what rules ask). Proposals come in pairs (`offer.id`, `offer.rival`): the group most against a
  project brings its own, one goes ahead, and the other may come back; one comes alone only when nobody else has any left. A new project needs who is for and against it, its price and risk
  stated on the card before the player decides, a rule it changes, and an end in `settleProject`. A refusal must never feed
  the shortage that caused it (greenhouses at half speed starved the colony further). The planner never answers a proposal:
  that is the player's part. What the planner does is keep a promise already made (`promise`, the `shelter` line in `wants`): one that
  depends on luck is not a choice, so measure how often a new one is kept (`guided`, `guided-picks`, `guided-no` compare the answers). Parts spent go to the `projects` account.
- **What lies under Mars** (Act 3): `engine/truth.ts` has the tables (`PATHS`, `OPENINGS`, `WAKE_*`, `TRUTHS`) and `state.truth`; the behaviour is in
  `Game`: `startAct3`, `truth` (the clock), `listen`, `choosePath`, `openingJob` / `give`, `checkEnding`. A path is chosen once, after every
  opening is heard, and needs the group behind it. Each has its cost and its rule on the card, a pressure of its own, and what the robots
  must build for it in `wants` (without that they stood idle and the water never came). What goes into an opening goes to the account
  `deep`, which also gives the power of a joined one. `state.ending` is one of four: a path fulfilled wins; waking by itself is
  `awakening` lost; a colony that falls with people in it is `extinction`. The client must not tell what it is before it is heard.
- **Art direction**: worn industrial paint for humans (the wear is in the shader, `worn` in `web/scene/models.ts`).
  Turquoise light (`LIFE`) is only for what is alive and alien, red light for what is hostile, warm or white light for human lamps.
- **Relief**: `placeRelief` in `engine/world.ts` (mountain, craters, ore veins) has its own random
  stream. Nothing walks over the mountain: move entities with `Game.walk` (routes from
  `engine/path.ts`), never `moveToward` directly. The client draws what it says: a crater or a mountain on screen is one in the engine.
- **Field works**: the berm is a `BuildingKind` that costs no parts (`BERM_MAX`, `COVER_PCT`). It stops
  creatures only: they move with `Game.alienWalk` (routes in `alienPaths`, rebuilt when the berms
  change), robots with `Game.walk`. It is never a target, adds no hostility and may be levelled with
  `cancel`. Keep it a way to shape a fight, not a maze: going through costs about a six-tile detour.
- **Outposts**: `OUTPOST_*`; rules in `Game.outpostWhy`, work in `Game.runOutposts`. They are off the
  grid on purpose (no `power`, `solar` or `storage` in the spec, so `dispatchPower` never sees them)
  and work only while `Game.supplied(b)`. Their stock of parts is the supply; `haulJobs` refills it
  unless creatures are near, which is how one gets cut off.
- **Tunnels**: `TUNNEL_*`, `FILL_*`; `Game.tunnels` digs them (Act 2 only, threat 3 on), `Game.tunnelSite`
  picks where, the `fill` task closes them. `state.mouths` holds open ones and those being dug
  (`Game.mouthOpen`). Show one only on explored ground; its event gives just a direction.
- **Robots out of action**: integrity 0 sets `Robot.down` (the tick it is lost at), not destruction;
  the `recover` task brings it back (`DOWN_TICKS`, `RECOVER_*`, `DRAG_PCT`). Anything that loops over
  working robots must skip `r.down` as well as `r.dead`.
- **Acts**: `state.act` is 1 until the crew assault is beaten, then 2 (`startAct2` in
  `engine/game.ts`), and 3 once the second assault is beaten (`startAct3`); only a path fulfilled in Act 3 is `outcome: 'won'`. Act 2 numbers: colonists and
  supplies `CREW_*` / `CREW2_*` / `ACT2_PARTS`, life support `LIFE_PERIOD`, `CREW_O2/WATER/
  FOOD`, `CREW_HEALTH_*`, `HABITAT_CAPACITY`, the second ship's reserve `RESERVE_*`,
  depots `DEPOT_CAPACITY_KG`, armory `ARMORY_*`, hostility `HOST_EXPANSION*`. Missions
  that only exist in Act 2 carry `act2: true` in `engine/objectives.ts`. Gate Act 2 rules
  on `state.act` so Act 1 stays as it is (the balance check keeps an Act 1 floor).
- **Creature kind**: add to `AlienKind`, `ALIEN_KINDS` and `ALIEN_KIND_SPECS` (hp, robot and
  building damage as percentages of the raid/wave spec, speed, reach, armour %), put it in
  `RAID_MIX` (per threat level, index 0 = level 2) and/or `WAVE_MIX` (composition is by
  index, no RNG), handle special targeting in `Game.retarget`, then give it its own
  **shape** in `web/scene/models.ts` (`creature`; never colour alone) and a tooltip line.
- **Upgrade**: add to `Upgrade`, `UPGRADES` (name, cost in research points, optional
  `requires`, `crew` (only after the crew lands; every weapon upgrade has it), help) and `UPGRADE_ORDER` (display order; `engine/persist.ts` validates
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

1. Record the baseline: `npm run sim -- 1 20`. It prints `act1 N/M` (Act 1 completed:
   the crew assault beaten), `act2 N/M` (the second assault beaten) and `won N/M` (the whole campaign: a path fulfilled); currently
   act1 18/20, act2 15/20, won 15/20. It plays from the rover on, like the real game (`--no-rover` starts with the ship down).
   The reference player is `guided`: the robots build, and it turns them to defence before each landing, answers the
   colony's proposals and chooses coexistence (`guided-conquest` and `guided-awakening` try the other paths).
2. Change constants only (one idea per change).
3. Re-run the same sweep, and a wider one (`npm run sim -- 1 100`) for anything that
   moves the result. Compare both rates and the loss reasons against the baseline.
4. Put the before/after rates in the commit message or PR. CI fails below 14/20 Act 1
   completions or 11/20 campaign wins (`npm run check:balance`, i.e.
   `cli/check-balance.ts 1 20 14`; the campaign floor is `ACT2_FLOOR` in that file, or a
   fifth argument). If a deliberate difficulty change needs a new floor, change it there
   in the same PR and say why.

5. For anything that touches balance, also run `npx tsx cli/sweep.ts --seeds 1-100
   --strategies all` before and after; it regenerates `reports/BALANCE.md` above the
   hand-written findings (which it keeps). Targets: guided Act 1 75-90% and campaign
   55-85%, `autonomous` (the robots with no guidance at all) at least 25 points below guided in the campaign, idle 0%, no-storm-prep at least 8 points below careful
   in Act 1.

## Testing expectations

- Every engine feature or bug fix gets a Vitest test in `tests/`.
- The conservation test (audit clean every tick of a full match) and the replay test
  (identical per-sol hashes) must stay green; never weaken or skip them.
- Tests are deterministic: fixed seeds, no wall-clock assertions.
- Browser e2e tests live in `e2e/` (Playwright). Open the page with a fixed `?seed=N`, pause
  with the pause button, and advance time with `window.game().step()` in `page.evaluate`, never
  with sleeps. If another project's server is on port 5199 the suite talks to that one: set `PW_PORT`. Read the camera/selection through the read-only `window.view()` hook, and get a
  tile's page position from `window.tileOnPage(tx, ty)` (the camera is in perspective), and what the voice says from `window.control()`. Prefer
  ids and `data-act` selectors; avoid exact balance numbers. A new player-facing flow gets an
  e2e test. Fix accessibility violations; do not add entries to `KNOWN` in `e2e/a11y.spec.ts`
  (it holds the two issues found when the suite was added).

## Commands

```
npm run typecheck
npx tsx cli/check-engine.ts      # determinism guard
npm test
npm run build
npx tsx cli/check-balance.ts     # balance smoke test (seeds 1-20: Act 1 floor 14, campaign floor 11)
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
- Act 1 and campaign win rates on seeds 1-20 reported if gameplay or constants changed.
- UI changes checked in the browser (`npm run dev`) and the e2e suite green (`npm run e2e`,
  desktop and narrow projects; CI runs it as the `e2e` job).
- README/CLAUDE.md updated if a command, rule or table changed.
