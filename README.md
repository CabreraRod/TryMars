# Marte: The First Colony

> You came to Mars to build a new home for humanity. You built a whole civilisation before finding
> out that you were building on somebody else's home.

A strategy game of construction, automation, exploration and combat, with a mystery under it. The
story has five acts and four endings, and all of it can be played today, in three phases the code calls
Acts 1, 2 and 3. The direction and the story are in the design document.

A deterministic colony and defence strategy game on a realistic Mars. It opens with a rover
alone on the map: you drive it through the unknown to find the mountain, then flat ground near
it where the cargo ship can land (Operation 00). The ship brings four identical humanoid
robots, which explore and build a colony around the landing site against a deadline: the habitat must be powered and stocked
when the crew lands on sol 10 (Act 1). Beating the assault that follows the landing does
not end the match: Act 2, "Arrival and growth", has the colony feed its colonists, make
propellant and get ready for a second ship on sol 20. The core is exploration, building,
automation and resource management, played out as numbered Operations (01 Reconnaissance,
02 Energy & stone, 03 Resource extraction, 05 Habitats & life support, 07
Evidence, 08 Defence & survival, 06 Colonization, and in Act 2 04 Fuel production).

Mars is not empty, but nobody knows that yet. **Before the crew lands nothing attacks you.** What
there is instead is evidence, gathered in the "What we know" panel:

- Three anomalies lie on every map: a radio pulse under the ground, a ring of stones, and filaments
  that glow. Drive the rover up to one, or let an idle robot study it, for 15 research points.
- The more you build and dig near a burrow, the more it is disturbed ("Unexplained activity" in the
  top bar), and then a factory stops on its own for a while. Keep away and it calms down.
- Around sol 3 to 5 a robot working far from the lander stops answering. It leaves marks on the
  ground. Follow them with the rover, or wait: after 0.6 sol the other robots go looking too. Once
  found, another robot cuts it free and carries it home (2 parts to mend it, 25 research points).
- The robot that came back is not quite the same. Up to three times before the crew lands it drops
  its work, walks out toward where it was found, stacks three stones and stands still. If it is
  never found, it comes back with the crew assault on their side, lamps red.
- After the crew lands, a robot that falls near a burrow and is not recovered in time is dragged
  in, and comes back turned. Bring a turned robot down and recover it like any fallen robot: once
  mended, its controller is written back and it is yours again.

Two or three alien burrows lie 13–20 tiles from the lander, one of them near the closest ice. The
aliens are not evil: they defend their home. The crew's landing on sol 10 rouses every burrow and
brings the first assault. From then on the bar shows the threat level: 2 Hostility (small raids on
whatever is near their ground), 3 Territorial war (factories and power), 4 Planetary resistance
(large raids on power and the habitat). Raids leave from the burrow after a "Movement detected"
warning, so you know where they come from.

The aliens are not all alike. Level-2 raids are crawlers; from level 3 runners (fast,
frail, they hunt robots) and spitters (they hit buildings from 2.5 tiles) join them, and at
level 4 and in the crew assault, brutes (slow, armoured, they smash buildings). Each kind has
its own shape on the map. Every creature killed leaves a specimen: build a research lab
(key `0`) and haulers bring the specimens to it, 10 research points each. Points buy
upgrades in the colony panel: Weapons I and II for armed robots (once the crew lands), turret capacitors, weak
points (+25% damage, no more brute armour) and tracking (earlier raid warnings; a watcher
you see gives its burrow away).

Armed robots can also attack a burrow (select the robot, pick the burrow). It fights back
with defenders, its hostility climbs as it takes damage, and destroying it leaves a ruin
that never raids again but enrages every other burrow (+250). Turrets never shoot burrows.

The dust storm (sol 6.0–7.6) cuts solar power to 15%, and the burrows use its cover to interfere with
your machines. Go in prepared: a spare battery, factories switched off, robots charged.

## Act 2: arrival and growth

When the crew assault is beaten, Act 1 is complete and Act 2 begins (the top bar says
`ACT 2`). The crew unpacks 80 parts, and the burrows pull back to regroup: their hostility
drops to its floor (500, threat 3), which now grows with the colony (+6 per building beyond
24), and kills and building near them push it toward level 4. Raids resume until the second
ship lands.

- **They learn.** At the end of each sol the burrows settle on what they have come to expect of
  you, and an alert, the evidence panel and Mission Control say what it is and what to do about it,
  before it changes anything. They only know what their own creatures went through:
  killed by turrets → they go for what no turret covers; killed by armed robots → more brutes;
  digging in their territory → they go for the miners, water plants, smelters and outposts;
  panels and batteries they got close enough to see → they go for the power. Play differently
  and they forget within a few sols.
- **The people want different things.** Four groups live in the colony: scientists, soldiers, the company and the
  colonists. About once a sol two rival groups bring a project each, and only one can go ahead; the card says
  what each gives, costs and risks. Backing one wins its trust and loses the other's, turning both down costs both, and
  silence costs more. The one you passed over may ask again. Some
  projects go wrong, and some are promises you have to keep. A group that stops trusting you refuses: no upgrades, no
  more armed robots, no parts with the second ship, or no new robots and weapon modules. One that trusts you gives more.
  The Colony tab shows where each stands. The robots never answer for you.
- **What lies under Mars.** With the second crew safe, the ground opens in three places onto something that runs under the
  whole planet, and it is waking. Robots listen at each opening; then you choose, once: give back the water and live
  beside those who tend it, bring it all down with charges, or join your machines to it and wake it yourself. Each way
  needs one of the four groups behind it, asks for different work at the openings and changes the rules. If nobody acts in
  about six sols, it wakes alone.
- **Turned robots know your controls.** One that gets inside switches factories off, one after
  another, instead of breaking them.

- **Colonists.** Four colonists live in the habitat (4 per habitat). Each uses 8 kg of
  oxygen, water and food a sol (game-scaled), drawn every 250 ticks. The crew brought
  120 kg of food, about three sols. A shortfall (or no powered habitat, or too little room)
  costs 25% health per quarter sol; at 0% a colonist dies. If all die, the match is lost.
- **New buildings** (letter hotkeys, with or without Shift; listed but locked in Act 1):
  `C` CO2 capture (power → 5 kg CO2 from the atmosphere every 25 ticks),
  `G` greenhouse (22 kg CO2 + 9 kg water → 15 kg food + 16 kg O2 per 0.4 sol),
  `R` Sabatier reactor (11 kg CO2 + 2 kg H2 → 4 kg methane + 9 kg water; the hydrogen comes
  from the electrolyzer), `P` fuel depot (250 kg of methane and oxygen together),
  `K` armory (2 parts → 1 weapon module per 0.2 sol). Haulers move everything: food to the
  habitat, CO2 to greenhouses then reactors, hydrogen to reactors, methane and surplus
  oxygen to the depots, modules to the lander.
- **The second ship** lands on sol 20 with four more colonists, food, parts and modules, if
  the habitats have room for everyone (a second habitat) and the depots hold 120 kg methane
  and 360 kg oxygen, which it loads for its return flight. Otherwise it turns back and the
  match is lost. Its landing rouses the burrows (+300) and brings a second assault: beat it
  and the ground opens (Act 3, below).
- With an armory, armed robots are no longer limited to the crew's four modules, so
  attacking a burrow becomes a real option in Act 2.

## Act 3: the truth

- **The openings.** Three, one of them near a burrow. A robot listens at each for 0.4 sol, by itself, while no creature is near.
- **The pulse** wakes what is below in about 6 sols; every ruined burrow and every dig on alien ground speeds it up.
- **Three ways, chosen once** (Plan tab):

  | | Into each opening | Behind it | What changes |
  |---|---|---|---|
  | Live beside them | 320 kg of water | Scientists | No building, digging or attacking on their ground; each opening calms every burrow by 200 |
  | Bring it down | 20 parts | Soldiers | Every burrow +150 hostility, the pulse is faster, and a last assault comes. Destroying every burrow also ends it |
  | Wake it | 300 kg of metal | The company | Each opening gives 6 kW and angers the burrows by 80, the pulse is faster, and a last assault comes |

- After the last delivery the colony has to hold one more sol. **Four endings:** coexistence, conquest, the awakening, and
  extinction if the colony falls. If the pulse is complete before that, it wakes alone and the campaign is lost.

## Play

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?seed=123` to replay a map.

- The start: the rover lands under a parachute while Mission Control introduces the mission.
  `Esc` skips it. The voice is the browser's own (a Spanish or English voice has to be
  available; Edge and Chrome have good ones) and the subtitles always show. Change the language or
  turn it off on the title screen or under "Voice" in the bottom bar. `&intro=0` skips the title.
- The rover view: arrow keys or `W A S D` drive, dragging looks around, `V` switches to the map.
  Mission Control picks up to three sites from orbit, shown as beams of light. Drive to each to
  find out whether it is fit to land: one of them usually is not.
- The landing: you can also click the ground to drive the rover. "Choose landing site" shows valid ground in
  green; a site needs a flat, surveyed 4×4 area within 8 tiles of the mountain and 11 or more
  from any burrow. "Let the computer choose" takes the best one surveyed, and after 2 sols the
  ship picks for itself. Sol 0 is the touchdown, so searching costs no colony time. "Skip the
  rover" (or `&rover=0`) starts with the ship already down in the middle of the map.
- **The robots run the colony.** They choose what to build, where, and tell you why ("What the robots are
  doing", in the Plan tab). You steer: pick what they favour (Balanced, Industry, Defence, Science), press
  "No" on a site you do not want, or place buildings yourself in the Build tab. They are good engineers
  but hardly think about defence, so turn them to Defence before a landing. They also buy upgrades,
  research and arm themselves. "Take over the building" leaves every decision to you (`&auto=0` starts that way).
- **Ice and iron have to be found.** Exploring only shows signs: frost, and dark patches. About half of them have nothing
  underneath. A robot drills a core, carries it to the lander, and the analysis tells. They do it
  on their own; click a sign, or "Sample" in the Plan tab, to choose which goes first. The rover drills any
  sign it parks on, up to three cores, and can start before the ship lands. A research lab halves the analysis time.
- Robots are all alike until they get upgrades (select a robot; 5 parts each, two per
  robot): construction arms, mining drill, cargo frame or servo legs. Each one shows on the
  robot. The rover stays as a scout car: select it and click where it should go.
- `B` picks the earth berm: drag to draw a line and robots heap it up from the ground (time, no
  parts; 40 segments at most). Creatures go round a short line and dig through a long one, so it
  decides where the fight happens. Robots beside a berm take half damage, and spit that crosses
  one does half.
- Act 2 adds `O`, the outpost: a forward base beside ice or iron ore at least 10 tiles from the
  lander (3 at most). It digs by itself, charges robots and mends fallen ones, with its own panel
  and battery. It uses up 4 parts a sol, which robots carry along the dashed line on the map. They
  stay away while creatures are near it, and at 0 parts it shuts down, so guard it.
- In Act 2 angry burrows dig tunnels. Tremors give one away half a sol before it opens, 7 to 11 tiles
  from the lander and where your turrets cover least. A party comes out, and raids use the mouth
  until robots fill it with 60 kg of stone ("Repair"). Unarmed robots wait for the ground to settle
  and the creatures to leave; armed ones go at once.
- A robot at 0 integrity is down, not destroyed. Another one drags it to the lander (or a nearer
  outpost) and mends it with 2 parts; left for 0.8 sol it is lost. Unarmed robots wait until the creatures have gone.
- Everything past the starting kit is made on Mars. Robots sinter **stone** (any loose ground) into
  foundations and the habitat's radiation shield. **Iron ore** comes from veins a core has proved, mostly along
  the mountain's foot. The **smelter** (`E`) turns 80 kg of ore and 3 kg of hydrogen into 56 kg of
  metal and 27 kg of water, and the printer turns metal into parts. An electrolyzer makes the
  hydrogen from that same water, so a little ice starts the chain; the crew's 500 kg of water and
  400 kg of oxygen are what most of the ice is for. Robots dig none before there is a water plant.
- Keep the kit's 100 parts for that chain (water plant, electrolyzer, smelter, printer). An alert warns
  when they will not stretch; cancel a site, or dismantle a building for half its parts.
- When parts are short, sites are finished in the order you placed them.
- `1`–`9` and `0` pick a building, click to place (Shift-click keeps placing), right-click or `Esc` cancels.
  Act 2 adds `C` `G` `R` `P` `K` (CO2 capture, greenhouse, Sabatier reactor, fuel depot, armory).
- The top bar shows the act, the countdown to the next ship, the colonists with their health, and the
  stocks; the Colony tab lists food, CO2 and the depots against the second ship's reserve.
- Click a robot or building to inspect it. Fit weapon modules on robots after the crew lands;
  an armed robot's panel has Attack (one button per known burrow) and Recall.
- `0` places a research lab; the Colony tab's Research section lists every upgrade with
  its cost and status.
- Wheel zooms, drag or arrows/WASD pan, `Space` pauses, `+`/`-` change speed.
- Alert cards over the top-left of the map list what needs attention (unpowered or damaged
  buildings, stranded robots, raids, the habitat schedule...); click one, or press `.` for the
  most urgent, to jump to it. The minimap (bottom right) moves the camera on click or drag;
  `M` shows or hides it.
- Job priorities (0–5) decide what robots do; an upgrade makes a robot good at its jobs.
  Robots with construction arms scout unexplored ground when no site needs them ("Scout" priority); nothing can be
  built on dark, unexplored tiles.
- The top bar shows the threat level by number and name; the placement ghost warns when a
  tile is inside or near a known burrow's territory.
- Factories only use batteries above 50%, robot charging above 25%; habitat and turrets always.

## Develop

```
npm test          # conservation, determinism and playthrough tests
npm run sim -- 1 20   # headless reference player on seeds 1–20 (prints act1 N/M and won N/M)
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
- `web/` — the client: a 3D board (Three.js, `web/scene/`) and HTML panels; it reads state and sends orders.
- `cli/` — headless runner, scripted player archetypes (`cli/strategies.ts`: careful,
  greedy-eco, turtle, no-storm-prep, idle, rush-habitat, aggressive) and the balance sweep
  (`npx tsx cli/sweep.ts --seeds 1-100 --strategies all`, report in `reports/BALANCE.md`).
- `tests/` — Vitest suite.
- `e2e/` — Playwright browser tests (`playwright.config.ts`).

Saves store the seed and the order log and replay them on load. GAME_VERSION 0.4.0 (Act 2)
changed the rules (colonists use life support from the landing on, the match continues after
the crew assault), so saves written by 0.3.x builds no longer load; the game says so instead
of loading a different colony. (0.3.0 did the same for 0.2.x saves.)

## License

MIT: see [LICENSE](LICENSE).
