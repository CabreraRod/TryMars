// The colony's own judgement: what the robots decide to build, where, and why.
// It reads the state like a player would (only what the colony knows) and
// answers with ordinary orders, which the game applies while `auto.on` is set.
// The player steers it with a focus and vetoes; anything placed by hand counts
// toward the same plan.

import { BUILDINGS, MAP_H, MAP_W, ROBOT_BAY_PARTS, TOOLS, UPGRADES, type BuildingKind, type Tool, type Upgrade } from './constants.ts';
import { tileDist, type Game, type Order } from './game.ts';

export type Focus = 'balanced' | 'industry' | 'defence' | 'science';
export const FOCUSES: Focus[] = ['balanced', 'industry', 'defence', 'science'];

export interface Intent {
  kind: BuildingKind;
  /** In plain words, for the player. */
  why: string;
  /** What it is waiting for, or null when the site is being placed. */
  waiting: string | null;
}

interface Want { kind: BuildingKind; count: number; why: string }

/** The metal chain: what it still needs is kept for it. */
const CHAIN: BuildingKind[] = ['waterplant', 'electrolyzer', 'smelter', 'printer'];
const SPARE_PARTS = 6;
/** Sites waiting for parts at once. */
const OPEN_SITES = 3;
/** How far from the lander the robots build, tiles. */
const REACH = 11;
const TEAM: Tool[] = ['construction', 'construction', 'mining', 'cargo', 'cargo', 'mining', 'cargo', 'construction'];
/** Robots the planner keeps in Act 2. */
const ACT2_TEAM = 7;

/** What the colony should have, in order. Each line asks for a total, so losses are replaced by themselves. */
function wants(g: Game): Want[] {
  const s = g.state;
  const f = s.auto.focus;
  const out: Want[] = [];
  const w = (kind: BuildingKind, count: number, why: string) => out.push({ kind, count, why });
  const uneasy = s.stats.robotsTaken > 0 || s.nests.some((n) => n.discovered) || s.tick > 2000;

  w('solar', 3, 'Nothing works without power');
  w('pad', 1, 'We need somewhere to recharge');
  w('battery', 1, 'To get through the night');
  w('waterplant', 1, 'Ice gives us water, and the hydrogen that makes metal');
  w('electrolyzer', 1, 'It splits water: oxygen for the crew, hydrogen for the smelter');
  w('smelter', 1, 'It turns iron ore into metal');
  w('printer', 1, 'It makes our own parts from that metal');
  w('solar', 5, 'The factories need more power');
  if (f === 'science') w('lab', 1, 'To study what we are finding');
  if (uneasy) w('turret', f === 'defence' ? 2 : 1, 'Something is out there, and people are coming');
  w('habitat', 1, 'The crew needs a home by sol 10');
  w('solar', 7, 'The habitat must never lose power');
  if (f === 'industry') w('printer', 2, 'More parts, sooner');
  // Left to themselves they are engineers, not soldiers: more than this takes the player saying so.
  if (f === 'defence') w('turret', 4, 'To cover the base before the crew lands');
  w('battery', 2, 'One battery does not last a night any more');
  w('lab', 1, 'To study what we are finding');
  w('turret', f === 'defence' ? 5 : 2, 'To leave no side of the base open');
  w('solar', 9, 'Dust storms cut what the panels give');
  w('battery', 3, 'A reserve for the dust storm');
  w('turret', f === 'defence' ? 7 : 4, 'The landing will not go unnoticed');
  if (f === 'industry') w('smelter', 2, 'More metal, sooner');
  w('solar', 11, 'Turrets draw a lot when they fire');
  if (s.act >= 2) {
    w('greenhouse', 1, 'The food that came with the crew lasts about three sols');
    w('co2capture', 1, 'The plants need CO2');
    w('solar', 13, 'The greenhouse runs day and night');
    w('sabatier', 1, 'It makes methane for the second ship');
    w('fueldepot', 1, 'To store the methane and the oxygen');
    w('robotbay', 1, 'There is more work than robots');
    w('habitat', 2, 'Four more people arrive on sol 20');
    w('fueldepot', 2, 'One depot does not hold the whole reserve');
    w('solar', 15, 'For the fuel chain');
    w('battery', 4, 'For the fuel chain at night');
    w('armory', 1, 'To arm more robots');
    w('greenhouse', 2, 'Eight people eat twice as much');
    w('turret', f === 'defence' ? 9 : 5, 'The second landing will rouse them again');
    w('solar', 17, 'Spare power');
  }
  // A promise the player made is kept with work, not luck: before anything else still missing.
  for (const r of s.people.running) {
    const goal = g.promise(r.id, r.from);
    if (!goal || goal.have >= goal.need) continue;
    const all = out.splice(0);
    if (r.id === 'shelter' && !g.turretsAtHome(false)) w('turret', count(g, 'turret') + 1, 'We promised a turret by the door');
    out.push(...all);
  }
  // What was decided about the thing under Mars comes before anything still missing.
  if (s.truth.path && !s.truth.hold) {
    const all = out.splice(0);
    if (s.truth.path === 'coexistence') w('waterplant', 2, 'The openings need more water than one plant gives');
    if (s.truth.path === 'awakening') w('smelter', 2, 'The openings need more metal than one smelter gives');
    out.push(...all);
  }
  return out;
}

const count = (g: Game, kind: BuildingKind) => g.state.buildings.filter((b) => b.kind === kind).length;

/** What each building works with, and so wants to stand near. */
const BESIDE: Partial<Record<BuildingKind, BuildingKind>> = {
  greenhouse: 'habitat', co2capture: 'greenhouse', sabatier: 'electrolyzer', fueldepot: 'sabatier', battery: 'solar', printer: 'smelter', electrolyzer: 'waterplant',
};

/** Best tile for a building of `kind`, or null. Lower scores win; ties go to the first tile in map order. */
export function bestTile(g: Game, kind: BuildingKind): { tx: number; ty: number } | null {
  const s = g.state;
  const all = s.buildings.filter((b) => b.kind !== 'berm');
  const of = (k: BuildingKind) => all.filter((b) => b.kind === k);
  const gap = (list: { tx: number; ty: number }[], tx: number, ty: number) => list.reduce((m, b) => Math.min(m, tileDist(b.tx, b.ty, tx, ty)), 99);
  const nests = s.nests.filter((n) => n.discovered && n.hp > 0);
  const ice = kind === 'waterplant' ? g.world.iceTiles.filter((t) => g.iceKnown(t.tx, t.ty)) : [];
  if (kind === 'waterplant' && !ice.length) return null;

  // A turret goes out toward a burrow, a different one each time, and every third one guards
  // what breaks easily; without a burrow known, round the compass.
  const turrets = of('turret');
  let aim = { x: g.cx, y: g.cy };
  if (kind === 'turret') {
    const i = turrets.length;
    const frail = [...of('habitat'), ...of('waterplant')];
    const homes = of('habitat');
    if (g.runs('shelter') && homes.length && !g.turretsAtHome(false)) {
      aim = { x: homes[0].tx, y: homes[0].ty };
    } else if (nests.length && i % 3 !== 2) {
      const n = nests[(i - Math.floor(i / 3)) % nests.length];
      const d = Math.max(1, tileDist(n.tx, n.ty, g.cx, g.cy));
      aim = { x: g.cx + Math.trunc(((n.tx - g.cx) * 4) / d), y: g.cy + Math.trunc(((n.ty - g.cy) * 4) / d) };
    } else if (frail.length) {
      const b = frail[Math.floor(i / 3) % frail.length];
      aim = { x: b.tx, y: b.ty };
    } else {
      aim = [{ x: g.cx, y: g.cy - 4 }, { x: g.cx + 4, y: g.cy }, { x: g.cx, y: g.cy + 4 }, { x: g.cx - 4, y: g.cy }][i % 4];
    }
  }
  const friend = BESIDE[kind] ? of(BESIDE[kind]!) : [];
  const solars = of('solar');
  const working = all.filter((b) => b.kind !== 'solar' && b.kind !== 'battery');
  const awayFromNests = (tx: number, ty: number) => (nests.length ? nests.reduce((m, n) => Math.min(m, tileDist(n.tx, n.ty, tx, ty)), 99) : 0);

  let best: { tx: number; ty: number } | null = null;
  let bs = Infinity;
  const box = kind === 'waterplant' ? MAP_W : REACH; // water is worth any walk
  for (let ty = Math.max(0, g.cy - box); ty < Math.min(MAP_H, g.cy + box); ty++) {
    for (let tx = Math.max(0, g.cx - box); tx < Math.min(MAP_W, g.cx + box); tx++) {
      const d = tileDist(tx, ty, g.cx, g.cy);
      if (d > box || g.canPlace(kind, tx, ty) !== null) continue;
      const trespass = !!g.territoryAt(tx, ty)?.inside;
      if (trespass && kind !== 'waterplant') continue; // water is worth angering them, if there is no other

      // Never over something still to be sampled, nor on ore worth digging.
      if (s.prospects.some((p) => p.seen && p.status !== 'done' && p.tx === tx && p.ty === ty) || g.oreKnown(tx, ty)) continue;
      let score = d * 10;
      if (kind === 'waterplant') {
        const i = gap(ice, tx, ty);
        if (i > 3) continue;
        score += i * 8 + (g.iceKnown(tx, ty) ? 15 : 0) + (trespass ? 500 : 0);
      } else if (kind === 'turret') {
        score = Math.abs(tx - aim.x) * 10 + Math.abs(ty - aim.y) * 10 + (gap(turrets, tx, ty) < 3 ? 60 : 0);
      } else if (kind === 'solar') {
        // Rows of panels, on the side away from the burrows.
        if (gap(solars, tx, ty) <= 1) score -= 20;
        if (gap(working, tx, ty) < 2) score += 25;
        score -= awayFromNests(tx, ty) * 3;
      } else {
        // Room to walk between buildings, and close to what it works with.
        if (gap(all, tx, ty) < 2) score += 12;
        if (friend.length) score += gap(friend, tx, ty) * 9;
        if (kind === 'habitat' || kind === 'greenhouse') score -= awayFromNests(tx, ty) * 4;
      }
      if (d < 3) score += 40; // keep the way to the ship clear
      if (score < bs) { bs = score; best = { tx, ty }; }
    }
  }
  return best;
}

/** One look at the colony: the next thing the robots want, and the orders that follow from it. */
export function planColony(g: Game): { orders: { order: Order; why?: string }[]; next: Intent | null } {
  const s = g.state;
  const orders: { order: Order; why?: string }[] = [];
  const l = g.lander();
  if (!l) return { orders, next: null };

  // ---- Robots: upgrades, weapons, research, more of them ----
  const team = TEAM.slice();
  for (const r of s.robots) {
    const t = r.tools[0] ?? r.fitPending ?? (r.task?.type === 'fit' ? r.task.tool : null);
    const i = t ? team.indexOf(t) : -1;
    if (i >= 0) team.splice(i, 1);
  }
  let parts = g.stock(l, 'parts');
  for (const b of s.buildings) if (!b.built) parts -= g.siteLacks(b, 'parts');
  for (const r of s.robots) {
    if (r.tools.length || r.fitPending || r.task?.type === 'fit') continue;
    const tool = team.shift();
    if (!tool || g.canFit(r, tool) !== null || parts < TOOLS[tool].parts) break;
    parts -= TOOLS[tool].parts;
    orders.push({ order: { type: 'fit', robotId: r.id, tool } });
  }
  if (s.crewLanded && g.canArm() === null) {
    const r = s.robots.find((x) => !x.armed && !x.armPending && !x.down && !x.tools.includes('mining'));
    if (r) orders.push({ order: { type: 'arm', robotId: r.id } });
  }
  const study: Upgrade[] = s.auto.focus === 'defence' ? ['turret-capacitor', 'weak-points', 'weapons-1', 'weapons-2'] : ['weak-points', 'weapons-1', 'turret-capacitor', 'weapons-2'];
  const topic = study.find((u) => !g.hasUpgrade(u) && (s.crewLanded || !UPGRADES[u].crew));
  if (topic && g.canResearch(topic) === null) orders.push({ order: { type: 'research', upgrade: topic } });
  if (s.act >= 2 && s.robots.length < ACT2_TEAM) {
    const bay = s.buildings.find((b) => b.kind === 'robotbay' && b.built && b.enabled && b.queue === 0);
    if (bay && parts >= ROBOT_BAY_PARTS) orders.push({ order: { type: 'queueRobot', id: bay.id } });
  }
  // Turning points, once each: scout hard at first, then less, and haul first once there are people to feed.
  if (s.auto.stage === 0) orders.push({ order: { type: 'priority', category: 'scout', value: 3 } });
  else if (s.auto.stage === 1 && s.objectivesDone.includes('map')) orders.push({ order: { type: 'priority', category: 'scout', value: 1 } });
  else if (s.auto.stage < 3 && s.act >= 2) orders.push({ order: { type: 'priority', category: 'haul', value: 4 } });

  // ---- Buildings ----
  const open = s.buildings.filter((b) => !b.built && g.siteLacks(b, 'parts') > 0).length;
  // Until metal comes in there are no more parts: keep the chain's, and a few to mend a robot or a wall.
  let kept = s.stats.partsPrinted > 0 ? 0 : SPARE_PARTS;
  // The charges are made of parts: they come before anything new.
  if (s.truth.path === 'conquest') for (const o of s.truth.openings) kept += g.openingLacks(o);
  let next: Intent | null = null;
  for (const want of wants(g)) {
    if (count(g, want.kind) >= want.count || s.auto.vetoes.some((v) => v.kind === want.kind)) continue;
    const spec = BUILDINGS[want.kind];
    if (want.kind === 'waterplant' && !s.iceFound.length) {
      kept += spec.parts;
      next ??= { kind: want.kind, why: want.why, waiting: 'a soil sample with ice in it' };
      continue;
    }
    if (parts - (CHAIN.includes(want.kind) ? 0 : kept) < spec.parts) {
      next ??= { kind: want.kind, why: want.why, waiting: 'parts' };
      break; // strictly in order: nothing further down may take what this one is saving for
    }
    if (open >= OPEN_SITES) {
      next ??= { kind: want.kind, why: want.why, waiting: 'the sites already open' };
      break;
    }
    const at = bestTile(g, want.kind);
    if (!at) {
      if (CHAIN.includes(want.kind)) kept += spec.parts;
      next ??= { kind: want.kind, why: want.why, waiting: 'explored ground to put it on' };
      continue;
    }
    orders.push({ order: { type: 'place', kind: want.kind, ...at }, why: want.why });
    return { orders, next: { kind: want.kind, why: want.why, waiting: null } };
  }
  return { orders, next };
}
