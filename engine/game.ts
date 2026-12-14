// The deterministic simulation. Pure TypeScript: no DOM, no Math.random, no
// floating-point state. The same seed and the same order log always produce
// the same per-sol hashes.

import {
  CHARGE_RESERVE,
  FACTORY_RESERVE,
  ALIEN_RANGE,
  ALIEN_SPEED,
  ARMED_DPS,
  ARMED_RANGE,
  BUILDINGS,
  CREW_LANDING_TICK,
  CREW_MODULES,
  DUST_END,
  DUST_FACTOR,
  DUST_START,
  HABITAT_O2_KG,
  HABITAT_WATER_KG,
  JOB_CATEGORIES,
  KG_PER_UNIT,
  KIT_LANDER_J,
  KIT_PARTS,
  KIT_ROBOT_CHARGE,
  MAP_H,
  MAP_W,
  MATERIALS,
  MINE_KG,
  MINE_TICKS,
  REPAIR_HP,
  REPAIR_TICKS,
  RESCUE_J,
  ROBOT_ACTIVE_W,
  ROBOT_ARMED_FIRE_W,
  ROBOT_BATTERY,
  ROBOT_BAY_PARTS,
  ROBOT_BAY_START_J,
  ROBOT_BAY_TICKS,
  ROBOT_FULL,
  ROBOT_HP,
  ROBOT_IDLE_W,
  ROBOT_LOW,
  ROBOT_NAMES,
  ROBOT_SPEED,
  TICKS_PER_SOL,
  TILE,
  TURRET_DPS,
  TURRET_FIRE_W,
  TURRET_RANGE,
  WAVES,
  joulesPerTick,
  type BuildingKind,
  type JobCategory,
  type Material,
  type RobotKind,
} from './constants.ts';
import { fnv1a } from './hash.ts';
import { Ledger } from './ledger.ts';
import { latchObjectives } from './objectives.ts';
import { Rng } from './rng.ts';
import { LANDER_TX, LANDER_TY, generateWorld, type World } from './world.ts';

export interface Building {
  id: number;
  kind: BuildingKind;
  tx: number;
  ty: number;
  hp: number;
  built: boolean;
  /** Builder-ticks of work done on a construction site. */
  progress: number;
  partsDelivered: number;
  enabled: boolean;
  powered: boolean;
  /** Ticks into the current recipe batch, or into the current robot (bay). */
  work: number;
  /** Alien being fired at (turrets), 0 = none. */
  firing: number;
  /** Robot bay: robots still to assemble, and of which kind. */
  queue: number;
  queueKind: RobotKind;
}

export type Task =
  | { type: 'build'; site: number; phase: 'fetch' | 'deliver' | 'work' }
  | { type: 'repair'; target: number; phase: 'fetch' | 'deliver' | 'work'; work: number }
  | { type: 'mine'; what: 'ice' | 'regolith'; dest: number; x: number; y: number; phase: 'go' | 'dig' | 'deliver'; work: number }
  | { type: 'haul'; from: number; to: number; material: Material; phase: 'pickup' | 'deliver' }
  | { type: 'rescue'; target: number }
  | { type: 'charge'; at: number }
  | { type: 'arm' }
  | { type: 'return' };

export interface Robot {
  id: number;
  kind: RobotKind;
  x: number;
  y: number;
  hp: number;
  armed: boolean;
  armPending: boolean;
  task: Task | null;
  /** Battery empty: the robot stands still until another robot brings a charge. */
  dead: boolean;
  /** At a charger and drawing power this tick. */
  charging: boolean;
  firing: number;
  /** Did something (moved, worked) this tick: draws active power. */
  active: boolean;
}

export interface Alien {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  arrival: boolean;
  target: { k: 'b' | 'r'; id: number } | null;
}

export type MinerMode = 'auto' | 'ice' | 'regolith';

export interface State {
  seed: number;
  tick: number;
  rng: number;
  nextId: number;
  buildings: Building[];
  robots: Robot[];
  aliens: Alien[];
  ledger: Record<string, number>;
  priorities: Record<JobCategory, number>;
  minerMode: MinerMode;
  crewLanded: boolean;
  outcome: 'won' | 'lost' | null;
  outcomeReason: string;
  waveIndex: number;
  stats: { waterMade: number; o2Made: number; partsPrinted: number; aliensKilled: number; robotsBuilt: number };
  objectivesDone: string[];
  /** State hash at the end of each sol. */
  hashes: string[];
}

export type Order =
  | { type: 'place'; kind: BuildingKind; tx: number; ty: number }
  | { type: 'cancel'; id: number }
  | { type: 'toggle'; id: number }
  | { type: 'priority'; category: JobCategory; value: number }
  | { type: 'minerMode'; mode: MinerMode }
  | { type: 'arm'; robotId: number }
  | { type: 'queueRobot'; id: number; kind: RobotKind };

export interface LoggedOrder {
  tick: number;
  order: Order;
}

export interface GameEvent {
  tick: number;
  kind: 'info' | 'good' | 'warn' | 'bad';
  text: string;
}

export interface PowerReport {
  generatedJ: number;
  demandJ: number;
  servedJ: number;
  curtailedJ: number;
  storedJ: number;
  capacityJ: number;
  shortfall: boolean;
}

/** Local Mars time of day, 0–999. The game starts mid-morning. */
export function timeOfDay(tick: number): number {
  return (tick + 300) % TICKS_PER_SOL;
}

/** Sunlight factor 0–1000: a parabola over daylight hours (250–750). */
export function sunFactor(tick: number): number {
  const s = timeOfDay(tick);
  if (s < 250 || s >= 750) return 0;
  const u = s - 250;
  return Math.floor((4 * u * (500 - u) * 1000) / 250_000);
}

export function dustFactor(tick: number): number {
  return tick >= DUST_START && tick < DUST_END ? DUST_FACTOR : 1000;
}

export function inDustStorm(tick: number): boolean {
  return tick >= DUST_START && tick < DUST_END;
}

export function bAcc(b: { id: number }): string {
  return 'b' + b.id;
}
export function rAcc(r: { id: number }): string {
  return 'r' + r.id;
}

export function buildingCenter(b: Building): { x: number; y: number } {
  if (b.kind === 'lander') return { x: (b.tx + 1) * TILE, y: (b.ty + 1) * TILE };
  return { x: b.tx * TILE + TILE / 2, y: b.ty * TILE + TILE / 2 };
}

function moveToward(e: { x: number; y: number }, tx: number, ty: number, speed: number): boolean {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d2 = dx * dx + dy * dy;
  if (d2 <= speed * speed) {
    e.x = tx;
    e.y = ty;
    return true;
  }
  const d = Math.floor(Math.sqrt(d2));
  e.x += Math.trunc((dx * speed) / d);
  e.y += Math.trunc((dy * speed) / d);
  return false;
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

const SPECIALTY: Record<RobotKind, JobCategory[]> = {
  builder: ['build', 'repair'],
  miner: ['mine'],
  hauler: ['haul'],
};

/**
 * Version of the simulation rules. Bump it whenever a change can alter the
 * outcome of an existing order log (balance, rules, RNG use); saves record it.
 */
export const GAME_VERSION = '0.1.0';

export class Game {
  state: State;
  world: World;
  ledger: Ledger;
  rng: Rng;
  log: GameEvent[] = [];
  orderLog: LoggedOrder[] = [];
  power: PowerReport = { generatedJ: 0, demandJ: 0, servedJ: 0, curtailedJ: 0, storedJ: 0, capacityJ: 0, shortfall: false };
  private pending: Order[] = [];

  constructor(seed: number) {
    this.world = generateWorld(seed);
    this.rng = new Rng(seed);
    this.ledger = new Ledger();
    this.state = {
      seed,
      tick: 0,
      rng: this.rng.state,
      nextId: 1,
      buildings: [],
      robots: [],
      aliens: [],
      ledger: this.ledger.balances,
      priorities: { build: 3, repair: 4, mine: 3, haul: 3 },
      minerMode: 'auto',
      crewLanded: false,
      outcome: null,
      outcomeReason: '',
      waveIndex: 0,
      stats: { waterMade: 0, o2Made: 0, partsPrinted: 0, aliensKilled: 0, robotsBuilt: 0 },
      objectivesDone: [],
      hashes: [],
    };
    this.setup();
  }

  // ---------- setup ----------

  private setup(): void {
    const lander = this.addBuilding('lander', LANDER_TX, LANDER_TY);
    lander.built = true;
    this.ledger.post('parts', 'earth', bAcc(lander), KIT_PARTS);
    this.ledger.post('J', 'earth', bAcc(lander), KIT_LANDER_J);
    const kinds: RobotKind[] = ['builder', 'builder', 'miner', 'hauler'];
    const c = buildingCenter(lander);
    kinds.forEach((k, i) => {
      const r = this.addRobot(k, c.x - 150 + i * 100, c.y + 150);
      this.ledger.post('J', 'earth', rAcc(r), Math.floor((ROBOT_BATTERY * KIT_ROBOT_CHARGE) / 100));
    });
    this.event('info', 'Cargo lander down. Four robots unpacked: 2 builders, 1 miner, 1 hauler.');
  }

  private addBuilding(kind: BuildingKind, tx: number, ty: number): Building {
    const b: Building = {
      id: this.state.nextId++,
      kind,
      tx,
      ty,
      hp: Math.floor(BUILDINGS[kind].hp / 4),
      built: false,
      progress: 0,
      partsDelivered: 0,
      enabled: true,
      powered: false,
      work: 0,
      firing: 0,
      queue: 0,
      queueKind: 'builder',
    };
    if (kind === 'lander') b.hp = BUILDINGS.lander.hp;
    this.state.buildings.push(b);
    return b;
  }

  private addRobot(kind: RobotKind, x: number, y: number): Robot {
    const r: Robot = { id: this.state.nextId++, kind, x, y, hp: ROBOT_HP, armed: false, armPending: false, task: null, dead: false, charging: false, firing: 0, active: false };
    this.state.robots.push(r);
    return r;
  }

  event(kind: GameEvent['kind'], text: string): void {
    this.log.push({ tick: this.state.tick, kind, text });
    if (this.log.length > 300) this.log.splice(0, this.log.length - 300);
  }

  // ---------- queries ----------

  building(id: number): Building | undefined {
    return this.state.buildings.find((b) => b.id === id);
  }
  robot(id: number): Robot | undefined {
    return this.state.robots.find((r) => r.id === id);
  }
  lander(): Building | undefined {
    return this.state.buildings.find((b) => b.kind === 'lander');
  }
  habitat(): Building | undefined {
    return this.state.buildings.find((b) => b.kind === 'habitat' && b.built);
  }
  battery(r: Robot): number {
    return this.ledger.get(rAcc(r), 'J');
  }
  batteryPct(r: Robot): number {
    return Math.floor((this.battery(r) * 100) / ROBOT_BATTERY);
  }
  stock(b: Building, m: Material): number {
    return this.ledger.get(bAcc(b), m);
  }
  carrying(r: Robot): { m: Material; q: number } | null {
    for (const m of MATERIALS) {
      if (m === 'J' || m === 'module') continue;
      const q = this.ledger.get(rAcc(r), m);
      if (q > 0) return { m, q };
    }
    return null;
  }
  isIce(tx: number, ty: number): boolean {
    return this.world.ice[ty * MAP_W + tx] === 1;
  }
  occupied(tx: number, ty: number): Building | undefined {
    return this.state.buildings.find((b) =>
      b.kind === 'lander' ? tx >= b.tx && tx <= b.tx + 1 && ty >= b.ty && ty <= b.ty + 1 : b.tx === tx && b.ty === ty,
    );
  }
  canPlace(kind: BuildingKind, tx: number, ty: number): string | null {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return 'Outside the map';
    if (this.occupied(tx, ty)) return 'Tile already in use';
    if (kind === 'lander') return 'Cannot build a lander';
    return null;
  }
  habitatStatus(): { built: boolean; powered: boolean; water: number; o2: number; ok: boolean } {
    const h = this.habitat();
    if (!h) return { built: false, powered: false, water: 0, o2: 0, ok: false };
    const water = this.stock(h, 'water');
    const o2 = this.stock(h, 'o2');
    return { built: true, powered: h.powered, water, o2, ok: h.powered && water >= HABITAT_WATER_KG && o2 >= HABITAT_O2_KG };
  }
  sol(): number {
    return Math.floor(this.state.tick / TICKS_PER_SOL);
  }
  carryKg(r: Robot): number {
    return r.kind === 'hauler' ? 40 : 20;
  }
  hashState(): string {
    return fnv1a(JSON.stringify(this.state));
  }

  // ---------- orders ----------

  /** Queues an order; it takes effect at the start of the next tick and goes into the order log. */
  order(o: Order): void {
    this.pending.push(o);
  }

  /** Orders queued with order() that the next step() will apply (a copy). */
  pendingOrders(): Order[] {
    return this.pending.slice();
  }

  private applyOrder(o: Order): void {
    const s = this.state;
    switch (o.type) {
      case 'place': {
        const why = this.canPlace(o.kind, o.tx, o.ty);
        if (why) return this.event('warn', why);
        this.addBuilding(o.kind, o.tx, o.ty);
        return;
      }
      case 'cancel': {
        const b = this.building(o.id);
        if (!b || b.built) return;
        const l = this.lander();
        if (l) this.ledger.transferAll(bAcc(b), bAcc(l));
        else this.ledger.transferAll(bAcc(b), 'wreck');
        s.buildings = s.buildings.filter((x) => x !== b);
        return;
      }
      case 'toggle': {
        const b = this.building(o.id);
        if (b && b.kind !== 'lander') b.enabled = !b.enabled;
        return;
      }
      case 'priority':
        s.priorities[o.category] = Math.max(0, Math.min(5, Math.floor(o.value)));
        return;
      case 'minerMode':
        s.minerMode = o.mode;
        return;
      case 'arm': {
        const r = this.robot(o.robotId);
        if (!r || r.armed) return;
        const l = this.lander();
        if (!l || this.stock(l, 'module') < 1) return this.event('warn', 'No weapon modules at the lander.');
        r.armPending = true;
        if (r.task && r.task.type !== 'charge' && r.task.type !== 'return') this.dropTask(r);
        return;
      }
      case 'queueRobot': {
        const b = this.building(o.id);
        if (!b || b.kind !== 'robotbay') return;
        if (b.queue === 0) b.queueKind = o.kind;
        if (b.queueKind === o.kind && b.queue < 5) b.queue++;
        return;
      }
    }
  }

  // ---------- the tick ----------

  step(): void {
    const s = this.state;
    if (s.outcome) return;
    this.rng.state = s.rng;

    for (const o of this.pending) {
      this.orderLog.push({ tick: s.tick, order: o });
      this.applyOrder(o);
    }
    this.pending = [];

    this.spawnWaves();
    this.chooseTargets();
    for (const r of s.robots) this.robotStep(r);
    this.dispatchPower();
    this.runFactories();
    this.combat();
    this.drainRobots();
    for (const a of s.aliens) this.alienStep(a);
    this.cleanup();
    this.checkCrew();
    this.checkOutcome();
    latchObjectives(this);

    s.rng = this.rng.state;
    s.tick++;
    if (s.tick % TICKS_PER_SOL === 0) {
      s.hashes.push(this.hashState());
      this.event('info', `Sol ${s.tick / TICKS_PER_SOL} begins.`);
    }
    if (s.tick === DUST_START - 300) this.event('warn', 'Forecast: a regional dust storm reaches the site in 0.3 sol. Solar output will fall to 30%.');
    if (s.tick === DUST_START) this.event('warn', 'Dust storm: solar output down to 30%.');
    if (s.tick === DUST_END) this.event('good', 'The dust storm has passed.');
    if (s.tick === 2600) this.event('warn', 'Seismic readings: something is moving near the site. Raids expected from sol 3.');
  }

  // ---------- waves and aliens ----------

  private spawnWaves(): void {
    const s = this.state;
    while (s.waveIndex < WAVES.length && WAVES[s.waveIndex].tick === s.tick) {
      const w = WAVES[s.waveIndex++];
      const side = this.rng.int(4);
      for (let i = 0; i < w.count; i++) {
        const along = this.rng.int(MAP_W * TILE);
        const jitter = this.rng.int(200);
        let x = 0;
        let y = 0;
        if (side === 0) { x = along; y = jitter; }
        else if (side === 1) { x = MAP_W * TILE - 1 - jitter; y = along; }
        else if (side === 2) { x = along; y = MAP_H * TILE - 1 - jitter; }
        else { x = jitter; y = along; }
        s.aliens.push({ id: s.nextId++, x, y, hp: w.hp, maxHp: w.hp, dmg: w.dmg, arrival: w.arrival, target: null });
      }
      const where = ['north', 'east', 'south', 'west'][side];
      if (w.arrival) this.event('bad', `A large alien wave (${w.count}) is coming from the ${where}!`);
      else this.event('bad', `Alien raid: ${w.count} creatures approaching from the ${where}.`);
    }
  }

  private alienStep(a: Alien): void {
    const s = this.state;
    let pos = this.targetPos(a);
    if (!pos || (s.tick + a.id) % 25 === 0) {
      this.retarget(a);
      pos = this.targetPos(a);
    }
    if (!pos) return;
    const d2 = dist2(a.x, a.y, pos.x, pos.y);
    if (d2 > ALIEN_RANGE * ALIEN_RANGE) {
      moveToward(a, pos.x, pos.y, ALIEN_SPEED);
      return;
    }
    if (a.target!.k === 'b') {
      const b = this.building(a.target!.id);
      if (b) b.hp -= a.dmg;
    } else {
      const r = this.robot(a.target!.id);
      if (r) r.hp -= a.dmg;
    }
  }

  private targetPos(a: Alien): { x: number; y: number } | null {
    if (!a.target) return null;
    if (a.target.k === 'b') {
      const b = this.building(a.target.id);
      return b ? buildingCenter(b) : null;
    }
    const r = this.robot(a.target.id);
    return r ? { x: r.x, y: r.y } : null;
  }

  private retarget(a: Alien): void {
    let best: Alien['target'] = null;
    let bestScore = Infinity;
    for (const b of this.state.buildings) {
      const c = buildingCenter(b);
      let score = dist2(a.x, a.y, c.x, c.y);
      // Powered and generating buildings draw the aliens' attention.
      if (b.powered || BUILDINGS[b.kind].solar) score = Math.floor((score * 7) / 10);
      if (score < bestScore) { bestScore = score; best = { k: 'b', id: b.id }; }
    }
    for (const r of this.state.robots) {
      const d = dist2(a.x, a.y, r.x, r.y);
      if (d < 300 * 300 && d < bestScore) { bestScore = d; best = { k: 'r', id: r.id }; }
    }
    a.target = best;
  }

  private nearestAlien(x: number, y: number, range: number): Alien | undefined {
    let best: Alien | undefined;
    let bd = range * range;
    for (const a of this.state.aliens) {
      const d = dist2(x, y, a.x, a.y);
      if (d <= bd) { bd = d; best = a; }
    }
    return best;
  }

  private chooseTargets(): void {
    for (const b of this.state.buildings) {
      b.firing = 0;
      if (b.kind !== 'turret' || !b.built || !b.enabled) continue;
      const c = buildingCenter(b);
      const a = this.nearestAlien(c.x, c.y, TURRET_RANGE);
      if (a) b.firing = a.id;
    }
    for (const r of this.state.robots) {
      r.firing = 0;
      if (!r.armed || r.dead) continue;
      const a = this.nearestAlien(r.x, r.y, ARMED_RANGE);
      if (a) r.firing = a.id;
    }
  }

  private combat(): void {
    const s = this.state;
    for (const b of s.buildings) {
      if (!b.firing || !b.powered) continue;
      const a = s.aliens.find((x) => x.id === b.firing);
      if (a) a.hp -= TURRET_DPS;
    }
    for (const r of s.robots) {
      if (!r.firing || r.dead) continue;
      const a = s.aliens.find((x) => x.id === r.firing);
      if (a) a.hp -= ARMED_DPS;
    }
  }

  private cleanup(): void {
    const s = this.state;
    const before = s.aliens.length;
    s.aliens = s.aliens.filter((a) => a.hp > 0);
    const killed = before - s.aliens.length;
    if (killed > 0) s.stats.aliensKilled += killed;

    for (const b of [...s.buildings]) {
      if (b.hp > 0) continue;
      this.ledger.transferAll(bAcc(b), 'wreck');
      s.buildings = s.buildings.filter((x) => x !== b);
      this.event('bad', `${BUILDINGS[b.kind].name}${b.built ? '' : ' (site)'} destroyed by aliens.`);
    }
    for (const r of [...s.robots]) {
      if (r.hp > 0) continue;
      this.ledger.transferAll(rAcc(r), 'wreck');
      s.robots = s.robots.filter((x) => x !== r);
      this.event('bad', `${ROBOT_NAMES[r.kind]} #${r.id} destroyed by aliens.`);
    }
  }

  // ---------- crew and outcome ----------

  private checkCrew(): void {
    const s = this.state;
    if (s.tick !== CREW_LANDING_TICK - 1 || s.crewLanded) return;
    const h = this.habitatStatus();
    if (!h.ok) {
      const missing: string[] = [];
      if (!h.built) missing.push('no habitat');
      else {
        if (!h.powered) missing.push('habitat unpowered');
        if (h.water < HABITAT_WATER_KG) missing.push(`water ${h.water}/${HABITAT_WATER_KG} kg`);
        if (h.o2 < HABITAT_O2_KG) missing.push(`oxygen ${h.o2}/${HABITAT_O2_KG} kg`);
      }
      s.outcome = 'lost';
      s.outcomeReason = `The habitat was not ready when the crew arrived (${missing.join(', ')}). The landing was aborted.`;
      this.event('bad', s.outcomeReason);
      return;
    }
    s.crewLanded = true;
    const l = this.lander();
    if (l) this.ledger.post('module', 'earth', bAcc(l), CREW_MODULES);
    this.event('good', `The crew has landed! They brought ${CREW_MODULES} weapon modules: select a robot and fit one.`);
    this.event('bad', 'The aliens have noticed the humans. Expect bigger, more aggressive waves.');
  }

  private checkOutcome(): void {
    const s = this.state;
    if (s.outcome) return;
    if (!this.lander()) {
      s.outcome = 'lost';
      s.outcomeReason = 'The lander was destroyed.';
    } else if (s.crewLanded && !this.habitat()) {
      s.outcome = 'lost';
      s.outcomeReason = 'The habitat was destroyed with the crew inside.';
    } else if (s.crewLanded && s.waveIndex >= WAVES.length && s.aliens.length === 0) {
      s.outcome = 'won';
      s.outcomeReason = 'The crew is safe and the first waves are beaten. Act 1 complete!';
    }
    if (s.outcome) this.event(s.outcome === 'won' ? 'good' : 'bad', s.outcomeReason);
  }

  // ---------- power ----------

  private dispatchPower(): void {
    const s = this.state;
    const L = this.ledger;
    for (const b of s.buildings) b.powered = false;
    let gen = 0;
    const sun = sunFactor(s.tick);
    const dust = dustFactor(s.tick);
    for (const b of s.buildings) {
      const peak = BUILDINGS[b.kind].solar;
      if (!peak || !b.built || !b.enabled) continue;
      const e = joulesPerTick(Math.floor((peak * sun * dust) / 1_000_000));
      if (e > 0) L.post('J', 'sun', 'grid', e);
      gen += e;
    }
    const stores = s.buildings.filter((b) => b.built && BUILDINGS[b.kind].storage);
    // Loads in priority order. `reserve` is load shedding: a load may only draw
    // on the batteries while they hold more than that percentage, so life
    // support and defence keep power through the night.
    const demands: { amount: number; to: string; reserve: number; b?: Building }[] = [];
    for (const b of s.buildings) {
      if (b.kind === 'habitat' && b.built && b.enabled) demands.push({ amount: joulesPerTick(BUILDINGS.habitat.power), to: 'used', reserve: 0, b });
    }
    for (const b of s.buildings) {
      if (b.kind === 'turret' && b.built && b.enabled)
        demands.push({ amount: joulesPerTick(BUILDINGS.turret.power + (b.firing ? TURRET_FIRE_W : 0)), to: 'used', reserve: 0, b });
    }
    for (const r of s.robots) {
      if (!r.charging || r.task?.type !== 'charge') continue;
      const c = this.building(r.task.at);
      if (!c) continue;
      const need = Math.min(joulesPerTick(BUILDINGS[c.kind].chargeW ?? 0), ROBOT_BATTERY - this.battery(r));
      if (need > 0) demands.push({ amount: need, to: rAcc(r), reserve: CHARGE_RESERVE });
    }
    for (const b of s.buildings) {
      if (b.kind === 'robotbay' && b.built && b.enabled && b.queue > 0 && this.stock(b, 'parts') >= ROBOT_BAY_PARTS)
        demands.push({ amount: joulesPerTick(BUILDINGS.robotbay.power), to: bAcc(b), reserve: FACTORY_RESERVE, b });
    }
    for (const b of s.buildings) {
      if (BUILDINGS[b.kind].recipe && b.built && b.enabled && this.canWork(b))
        demands.push({ amount: joulesPerTick(BUILDINGS[b.kind].power), to: 'used', reserve: FACTORY_RESERVE, b });
    }

    let demandJ = 0;
    let servedJ = 0;
    let shortfall = false;
    const usable = (st: Building, reserve: number) =>
      Math.max(0, L.get(bAcc(st), 'J') - Math.floor((BUILDINGS[st.kind].storage! * reserve) / 100));
    for (const d of demands) {
      demandJ += d.amount;
      let avail = L.get('grid', 'J');
      for (const st of stores) avail += usable(st, d.reserve);
      if (avail < d.amount) {
        shortfall = true;
        continue;
      }
      let need = d.amount;
      const fromGrid = Math.min(need, L.get('grid', 'J'));
      L.post('J', 'grid', d.to, fromGrid);
      need -= fromGrid;
      for (const st of stores) {
        if (need === 0) break;
        const take = Math.min(need, usable(st, d.reserve));
        L.post('J', bAcc(st), d.to, take);
        need -= take;
      }
      servedJ += d.amount;
      if (d.b) d.b.powered = true;
    }
    let surplus = L.get('grid', 'J');
    let storedJ = 0;
    let capacityJ = 0;
    for (const st of stores) {
      const cap = BUILDINGS[st.kind].storage!;
      const room = cap - L.get(bAcc(st), 'J');
      const q = Math.max(0, Math.min(room, surplus));
      L.post('J', 'grid', bAcc(st), q);
      surplus -= q;
      storedJ += L.get(bAcc(st), 'J');
      capacityJ += cap;
    }
    if (surplus > 0) L.post('J', 'grid', 'curtailed', surplus);
    this.power = { generatedJ: gen, demandJ, servedJ, curtailedJ: surplus, storedJ, capacityJ, shortfall };
  }

  private outputKg(b: Building): number {
    const rec = BUILDINGS[b.kind].recipe!;
    let kg = 0;
    for (const m of Object.keys(rec.outputs) as Material[]) kg += this.stock(b, m) * KG_PER_UNIT[m];
    return kg;
  }

  private canWork(b: Building): boolean {
    const spec = BUILDINGS[b.kind];
    const rec = spec.recipe!;
    if (b.work > 0) return true;
    if (this.outputKg(b) >= (spec.outputCap ?? Infinity)) return false;
    for (const [m, q] of Object.entries(rec.inputs) as [Material, number][]) if (this.stock(b, m) < q) return false;
    return true;
  }

  private runFactories(): void {
    const s = this.state;
    for (const b of s.buildings) {
      if (!b.powered) continue;
      const rec = BUILDINGS[b.kind].recipe;
      if (rec) {
        b.work++;
        if (b.work >= rec.ticks) {
          this.ledger.convert(bAcc(b), rec.inputs, rec.outputs);
          b.work = 0;
          s.stats.waterMade += b.kind === 'waterplant' ? (rec.outputs.water ?? 0) : 0;
          s.stats.o2Made += rec.outputs.o2 ?? 0;
          s.stats.partsPrinted += rec.outputs.parts ?? 0;
        }
      } else if (b.kind === 'robotbay') {
        b.work++;
        if (b.work >= ROBOT_BAY_TICKS) {
          b.work = 0;
          b.queue--;
          this.ledger.post('parts', bAcc(b), 'embodied', ROBOT_BAY_PARTS);
          const c = buildingCenter(b);
          const r = this.addRobot(b.queueKind, c.x, c.y + 60);
          this.ledger.post('J', bAcc(b), rAcc(r), Math.min(ROBOT_BAY_START_J, this.stock(b, 'J')));
          this.ledger.post('J', bAcc(b), 'used', this.stock(b, 'J'));
          s.stats.robotsBuilt++;
          this.event('good', `Robot bay assembled a new ${ROBOT_NAMES[r.kind].toLowerCase()} (#${r.id}).`);
        }
      }
    }
  }

  // ---------- robots ----------

  private drainRobots(): void {
    for (const r of this.state.robots) {
      if (r.dead) continue;
      let w = r.active ? ROBOT_ACTIVE_W : ROBOT_IDLE_W;
      if (r.firing) w += ROBOT_ARMED_FIRE_W;
      const need = joulesPerTick(w);
      const has = this.battery(r);
      if (has >= need) {
        this.ledger.post('J', rAcc(r), 'used', need);
        continue;
      }
      this.ledger.post('J', rAcc(r), 'used', has);
      r.dead = true;
      r.charging = false;
      r.firing = 0;
      this.event('warn', `${ROBOT_NAMES[r.kind]} #${r.id} ran out of battery and stopped. Another robot must bring it a charge.`);
    }
  }

  private dropTask(r: Robot): void {
    r.task = null;
    r.charging = false;
  }

  private robotStep(r: Robot): void {
    r.active = false;
    if (r.dead) return;
    if (r.firing) {
      r.active = true;
      return; // stand and fight
    }
    if (r.task && r.task.type !== 'charge' && r.task.type !== 'rescue' && this.batteryPct(r) < ROBOT_LOW / 2 && !this.carrying(r)) {
      this.dropTask(r); // critically low: drop the job and go charge
    }
    if (!r.task) r.task = this.chooseTask(r);
    if (!r.task) return;
    this.doTask(r);
  }

  private reservedBy(pred: (t: Task) => boolean): boolean {
    return this.state.robots.some((x) => x.task !== null && pred(x.task));
  }

  private nearest<T>(r: Robot, items: T[], pos: (t: T) => { x: number; y: number }): T | undefined {
    let best: T | undefined;
    let bd = Infinity;
    for (const it of items) {
      const p = pos(it);
      const d = dist2(r.x, r.y, p.x, p.y);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  private chargers(): Building[] {
    return this.state.buildings.filter((b) => b.built && b.enabled && BUILDINGS[b.kind].chargeW);
  }

  private chooseTask(r: Robot): Task | null {
    if (this.carrying(r)) return { type: 'return' };
    const pct = this.batteryPct(r);
    if (pct < ROBOT_LOW) {
      const c = this.nearest(r, this.chargers(), buildingCenter);
      if (c) return { type: 'charge', at: c.id };
    }
    if (r.armPending) {
      r.armPending = false;
      return { type: 'arm' };
    }
    if (pct > 50) {
      const dead = this.state.robots.filter((x) => x.dead && x !== r && !this.reservedBy((t) => t.type === 'rescue' && t.target === x.id));
      const d = this.nearest(r, dead, (x) => x);
      if (d) return { type: 'rescue', target: d.id };
    }
    const cats = JOB_CATEGORIES.filter((c) => this.state.priorities[c] > 0)
      .map((c, i) => ({ c, score: this.state.priorities[c] * 10 + (SPECIALTY[r.kind].includes(c) ? 20 : 0) - i }))
      .sort((a, b) => b.score - a.score);
    for (const { c } of cats) {
      const t = this.findJob(c, r);
      if (t) return t;
    }
    return null;
  }

  private findJob(c: JobCategory, r: Robot): Task | null {
    const l = this.lander();
    if (!l) return null;
    const lp = this.stock(l, 'parts');
    if (c === 'build') {
      const sites = this.state.buildings.filter(
        (b) => !b.built && (b.partsDelivered === BUILDINGS[b.kind].parts || lp > 0) && !this.reservedBy((t) => t.type === 'build' && t.site === b.id),
      );
      const site = this.nearest(r, sites, buildingCenter);
      if (site) return { type: 'build', site: site.id, phase: site.partsDelivered === BUILDINGS[site.kind].parts ? 'work' : 'fetch' };
    }
    if (c === 'repair') {
      if (lp < 1) return null;
      const hurt = this.state.buildings.filter(
        (b) => b.built && b.hp < BUILDINGS[b.kind].hp && !this.reservedBy((t) => t.type === 'repair' && t.target === b.id),
      );
      const b = this.nearest(r, hurt, buildingCenter);
      if (b) return { type: 'repair', target: b.id, phase: 'fetch', work: 0 };
    }
    if (c === 'mine') return this.mineJob(r);
    if (c === 'haul') {
      const jobs = this.haulJobs().filter(
        (j) => !this.reservedBy((t) => t.type === 'haul' && t.from === j.from && t.material === j.material),
      );
      const j = this.nearest(r, jobs, (x) => buildingCenter(this.building(x.from)!));
      if (j) return { type: 'haul', from: j.from, to: j.to, material: j.material, phase: 'pickup' };
    }
    return null;
  }

  private mineJob(r: Robot): Task | null {
    const s = this.state;
    const plants = s.buildings.filter((b) => b.kind === 'waterplant' && b.built);
    const printers = s.buildings.filter((b) => b.kind === 'printer' && b.built);
    const l = this.lander()!;
    let what: 'ice' | 'regolith' = 'ice';
    if (s.minerMode !== 'auto') what = s.minerMode;
    else {
      const printerHungry = printers.some((p) => this.stock(p, 'regolith') < 15);
      const plantHungry = plants.some((p) => this.stock(p, 'ice') < 20);
      if (printers.length && printerHungry && (!plantHungry || this.stock(l, 'parts') < 10)) what = 'regolith';
      else if (plants.length) what = 'ice';
      else if (printers.length) what = 'regolith';
      else what = 'ice';
    }
    const pool = what === 'ice' ? plants : printers;
    const capKg = 60;
    const dests = pool.filter((b) => this.stock(b, what) < capKg);
    const dest = this.nearest(r, dests, buildingCenter) ?? l;
    const dc = buildingCenter(dest);
    let x = dc.x;
    let y = dc.y + 150;
    if (what === 'ice') {
      const t = this.nearest(r, this.world.iceTiles, (t) => ({ x: t.tx * TILE + 50, y: t.ty * TILE + 50 }));
      // Dig at the ice tile closest to where it will be delivered.
      let best = t;
      let bd = Infinity;
      for (const it of this.world.iceTiles) {
        const d = dist2(dc.x, dc.y, it.tx * TILE + 50, it.ty * TILE + 50);
        if (d < bd) { bd = d; best = it; }
      }
      if (!best) return null;
      x = best.tx * TILE + 50;
      y = best.ty * TILE + 50;
    }
    return { type: 'mine', what, dest: dest.id, x, y, phase: 'go', work: 0 };
  }

  /** Everything that should be moved between buildings right now. */
  haulJobs(): { from: number; to: number; material: Material }[] {
    const s = this.state;
    const l = this.lander();
    if (!l) return [];
    const jobs: { from: number; to: number; material: Material }[] = [];
    const built = s.buildings.filter((b) => b.built);
    const hab = this.habitat();
    const habWater = hab ? this.stock(hab, 'water') : 0;
    const habO2 = hab ? this.stock(hab, 'o2') : 0;
    const electrolyzers = built.filter((b) => b.kind === 'electrolyzer' && this.stock(b, 'water') < 27);
    const plants = built.filter((b) => b.kind === 'waterplant' && this.stock(b, 'ice') < 30);
    const printers = built.filter((b) => b.kind === 'printer' && this.stock(b, 'regolith') < 30);
    const bays = built.filter((b) => b.kind === 'robotbay' && b.queue > 0 && this.stock(b, 'parts') < ROBOT_BAY_PARTS);
    const needO2 = hab ? habO2 < HABITAT_O2_KG + 20 : true;
    const waterDest = (): Building => {
      if (electrolyzers.length && needO2) return electrolyzers[0];
      if (hab && habWater < HABITAT_WATER_KG + 20) return hab;
      return l;
    };
    for (const b of built) {
      if (b.kind === 'waterplant' && this.stock(b, 'water') >= 10) jobs.push({ from: b.id, to: waterDest().id, material: 'water' });
      if (b.kind === 'electrolyzer') {
        if (this.stock(b, 'o2') >= 8) jobs.push({ from: b.id, to: hab && habO2 < HABITAT_O2_KG + 20 ? hab.id : l.id, material: 'o2' });
        if (this.stock(b, 'h2') >= 5) jobs.push({ from: b.id, to: l.id, material: 'h2' });
      }
      if (b.kind === 'printer' && this.stock(b, 'parts') >= 2) jobs.push({ from: b.id, to: l.id, material: 'parts' });
    }
    if (this.stock(l, 'ice') >= 10 && plants.length) jobs.push({ from: l.id, to: plants[0].id, material: 'ice' });
    if (this.stock(l, 'regolith') >= 5 && printers.length) jobs.push({ from: l.id, to: printers[0].id, material: 'regolith' });
    if (this.stock(l, 'parts') >= 1 && bays.length) jobs.push({ from: l.id, to: bays[0].id, material: 'parts' });
    if (this.stock(l, 'water') >= 10) {
      const d = waterDest();
      if (d !== l) jobs.push({ from: l.id, to: d.id, material: 'water' });
    }
    if (this.stock(l, 'o2') >= 8 && hab && habO2 < HABITAT_O2_KG + 20) jobs.push({ from: l.id, to: hab.id, material: 'o2' });
    return jobs;
  }

  private goTo(r: Robot, b: Building): boolean {
    const c = buildingCenter(b);
    const off = ((r.id % 5) - 2) * 18;
    r.active = true;
    return moveToward(r, c.x + off, c.y + off, ROBOT_SPEED);
  }

  private doTask(r: Robot): void {
    const t = r.task!;
    const L = this.ledger;
    const l = this.lander();
    const fast = (c: JobCategory) => SPECIALTY[r.kind].includes(c);
    switch (t.type) {
      case 'return': {
        if (!l) return this.dropTask(r);
        if (!this.goTo(r, l)) return;
        for (const m of MATERIALS) if (m !== 'J' && m !== 'module') L.post(m, rAcc(r), bAcc(l), L.get(rAcc(r), m));
        return this.dropTask(r);
      }
      case 'charge': {
        const c = this.building(t.at);
        if (!c || !c.built) return this.dropTask(r);
        if (!r.charging) {
          if (this.goTo(r, c)) r.charging = true;
          return;
        }
        if (this.batteryPct(r) >= ROBOT_FULL) this.dropTask(r);
        return;
      }
      case 'arm': {
        if (!l) return this.dropTask(r);
        if (!this.goTo(r, l)) return;
        if (this.stock(l, 'module') >= 1) {
          L.post('module', bAcc(l), rAcc(r), 1);
          r.armed = true;
          this.event('good', `${ROBOT_NAMES[r.kind]} #${r.id} fitted with a weapon module.`);
        }
        return this.dropTask(r);
      }
      case 'rescue': {
        const d = this.robot(t.target);
        if (!d || !d.dead) return this.dropTask(r);
        r.active = true;
        if (!moveToward(r, d.x + 40, d.y, ROBOT_SPEED)) return;
        const give = Math.min(RESCUE_J, this.battery(r) - Math.floor(ROBOT_BATTERY / 5));
        if (give > 0) {
          L.post('J', rAcc(r), rAcc(d), give);
          d.dead = false;
          this.event('good', `${ROBOT_NAMES[r.kind]} #${r.id} recharged ${ROBOT_NAMES[d.kind].toLowerCase()} #${d.id}.`);
        }
        return this.dropTask(r);
      }
      case 'build': {
        const site = this.building(t.site);
        if (!site || site.built || !l) return this.dropTask(r);
        const need = BUILDINGS[site.kind].parts;
        const held = L.get(rAcc(r), 'parts');
        if (t.phase === 'fetch') {
          if (site.partsDelivered + held >= need) { t.phase = 'deliver'; return; }
          if (!this.goTo(r, l)) return;
          const q = Math.min(Math.floor(this.carryKg(r) / KG_PER_UNIT.parts) - held, need - site.partsDelivered - held, this.stock(l, 'parts'));
          if (q > 0) L.post('parts', bAcc(l), rAcc(r), q);
          if (held + q === 0) return this.dropTask(r);
          t.phase = 'deliver';
          return;
        }
        if (t.phase === 'deliver') {
          if (!this.goTo(r, site)) return;
          L.post('parts', rAcc(r), bAcc(site), held);
          site.partsDelivered += held;
          t.phase = site.partsDelivered >= need ? 'work' : 'fetch';
          return;
        }
        if (!this.goTo(r, site)) return;
        site.progress += fast('build') ? 2 : 1;
        if (site.progress >= BUILDINGS[site.kind].buildTicks) {
          site.built = true;
          site.hp = BUILDINGS[site.kind].hp;
          L.post('parts', bAcc(site), 'embodied', this.stock(site, 'parts'));
          this.event('good', `${BUILDINGS[site.kind].name} complete.`);
          this.dropTask(r);
        }
        return;
      }
      case 'repair': {
        const b = this.building(t.target);
        if (!b || !l) return this.dropTask(r);
        if (t.phase === 'fetch') {
          if (L.get(rAcc(r), 'parts') < 1) {
            if (!this.goTo(r, l)) return;
            if (this.stock(l, 'parts') < 1) return this.dropTask(r);
            L.post('parts', bAcc(l), rAcc(r), 1);
          }
          t.phase = 'deliver';
          return;
        }
        if (!this.goTo(r, b)) return;
        t.work += fast('repair') ? 2 : 1;
        if (t.work >= REPAIR_TICKS) {
          L.post('parts', rAcc(r), 'embodied', 1);
          b.hp = Math.min(BUILDINGS[b.kind].hp, b.hp + REPAIR_HP);
          this.dropTask(r);
        }
        return;
      }
      case 'mine': {
        const dest = this.building(t.dest);
        if (!dest) return this.dropTask(r);
        if (t.phase === 'go') {
          r.active = true;
          if (moveToward(r, t.x, t.y, ROBOT_SPEED)) t.phase = 'dig';
          return;
        }
        if (t.phase === 'dig') {
          r.active = true;
          t.work++;
          if (t.work >= MINE_TICKS) {
            const kg = fast('mine') ? MINE_KG : Math.floor(MINE_KG / 2);
            L.post(t.what, 'ground', rAcc(r), kg);
            t.phase = 'deliver';
          }
          return;
        }
        if (!this.goTo(r, dest)) return;
        L.post(t.what, rAcc(r), bAcc(dest), L.get(rAcc(r), t.what));
        return this.dropTask(r);
      }
      case 'haul': {
        const from = this.building(t.from);
        const to = this.building(t.to);
        if (t.phase === 'pickup') {
          if (!from || !to) return this.dropTask(r);
          if (!this.goTo(r, from)) return;
          const kg = fast('haul') ? this.carryKg(r) : Math.floor(this.carryKg(r) / 2);
          const q = Math.min(Math.floor(kg / KG_PER_UNIT[t.material]), this.stock(from, t.material));
          if (q <= 0) return this.dropTask(r);
          L.post(t.material, bAcc(from), rAcc(r), q);
          t.phase = 'deliver';
          return;
        }
        if (!to) {
          r.task = { type: 'return' };
          return;
        }
        if (!this.goTo(r, to)) return;
        L.post(t.material, rAcc(r), bAcc(to), L.get(rAcc(r), t.material));
        return this.dropTask(r);
      }
    }
  }

  // ---------- replay ----------

  /** Runs a fresh game with the same seed and order log up to `ticks`. */
  static replay(seed: number, orders: LoggedOrder[], ticks: number): Game {
    const g = new Game(seed);
    let i = 0;
    while (g.state.tick < ticks && !g.state.outcome) {
      while (i < orders.length && orders[i].tick === g.state.tick) g.order(orders[i++].order);
      g.step();
    }
    return g;
  }
}
