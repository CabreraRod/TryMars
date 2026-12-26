// Save / load and replays.
//
// A save does not store the simulation state. It stores the inputs that
// produced it: the seed, the order log and any orders still queued. Loading
// replays those inputs from a fresh Game and then checks the resulting state
// hash (and every per-sol hash on the way) against the ones recorded at save
// time. So saves stay a few KB, and every load is an audit of determinism: if
// the engine no longer reproduces the save exactly, loading fails loudly with
// a DesyncError instead of silently giving the player a different colony.
//
// Pure engine code: no DOM, no Date, no Math.random.

import { BUILDINGS, JOB_CATEGORIES, PROLOGUE_TICKS, TICKS_PER_SOL, TOOL_IDS, UPGRADE_ORDER, type BuildingKind, type JobCategory, type Tool, type Upgrade } from './constants.ts';
import { PROJECT_IDS, type Project } from './factions.ts';
import { GAME_VERSION, Game, type LoggedOrder, type MinerMode, type Order } from './game.ts';
import { PATH_IDS, type Path } from './truth.ts';
import { FOCUSES, type Focus } from './planner.ts';

export const SAVE_FORMAT = 'mars-colony-save';
/** Current save-file schema version. Bump it (and add a migration) when the shape changes. */
export const SAVE_VERSION = 2;

export interface SaveFileV2 {
  format: typeof SAVE_FORMAT;
  version: 2;
  /** The match started with the rover prologue (its ticks are negative). */
  prologue: boolean;
  /** GAME_VERSION of the engine that wrote the save (informational; the hash check is what matters). */
  gameVersion: string;
  seed: number;
  /** state.tick at save time. */
  tick: number;
  /** Every order applied so far, in order, with the tick it was applied on. */
  orderLog: LoggedOrder[];
  /** Orders queued but not yet applied; the loaded game re-queues them. */
  pendingOrders: Order[];
  /** hashState() at save time. */
  hash: string;
  /** state.hashes (one per completed sol) at save time. */
  savedHashes: string[];
}

/** The current save shape. */
export type SaveFile = SaveFileV2;

/** Thrown when a save is not valid JSON, not a save, or has a bad shape. */
export class SaveFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveFormatError';
  }
}

/** Thrown when a save was written by a newer build than this one. */
export class SaveVersionError extends SaveFormatError {
  constructor(message: string) {
    super(message);
    this.name = 'SaveVersionError';
  }
}

/** Thrown when replaying a save does not reproduce the state it recorded. */
export class DesyncError extends Error {
  /** Tick at which the divergence was detected. */
  readonly tick: number;
  readonly expected: string;
  readonly actual: string;
  constructor(message: string, tick: number, expected: string, actual: string) {
    super(message);
    this.name = 'DesyncError';
    this.tick = tick;
    this.expected = expected;
    this.actual = actual;
  }
}

// ---------- migrations ----------

/**
 * Migrations upgrade a parsed save one version at a time: MIGRATIONS[n] takes
 * a version-n object and returns a version-(n+1) object. parseSave runs them
 * in sequence until the object reaches SAVE_VERSION, then validates it.
 *
 * v2 added `prologue`. To add v3, for example a hypothetical `difficulty`
 * field:
 *
 *   1. Define `interface SaveFileV3 { ...SaveFileV2 fields, version: 3; difficulty: 'normal' | 'hard' }`
 *      and point `SaveFile` at it.
 *   2. Set `SAVE_VERSION = 3` and teach saveGame/validate about the new field.
 *   3. Register the upgrade here:
 *        2: (s) => ({ ...s, version: 3, difficulty: 'normal' }),
 *   4. Cover the migration in tests/persist.test.ts.
 *
 * A migration only reshapes data. It must not try to "fix" a save whose order
 * log no longer replays to its hash after a rules change: that is what
 * GAME_VERSION and the DesyncError are for.
 */
type RawSave = Record<string, unknown> & { version: number };
export const MIGRATIONS: Record<number, (save: RawSave) => RawSave> = {
  1: (s) => ({ ...s, version: 2, prologue: false }),
};

// ---------- saving ----------

/** Captures a game as a save file. Cheap: copies the order log, no state. */
export function saveGame(g: Game): SaveFile {
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    prologue: g.state.rover !== null,
    gameVersion: GAME_VERSION,
    seed: g.state.seed,
    tick: g.state.tick,
    orderLog: g.orderLog.map((e) => ({ tick: e.tick, order: { ...e.order } })),
    pendingOrders: g.pendingOrders().map((o) => ({ ...o })),
    hash: g.hashState(),
    savedHashes: g.state.hashes.slice(),
  };
}

/** Save file to text (JSON). Stable key order, so the same save gives the same text. */
export function serializeSave(s: SaveFile): string {
  return JSON.stringify(s);
}

/** Parses, migrates and validates save text. Throws SaveFormatError / SaveVersionError. */
export function parseSave(text: string): SaveFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new SaveFormatError(`Save file is not valid JSON: ${(e as Error).message}`);
  }
  return migrateSave(raw);
}

/** Migrates and validates an already-parsed save object. */
export function migrateSave(raw: unknown): SaveFile {
  if (!isObject(raw)) throw new SaveFormatError('Save file is not a JSON object.');
  if (raw.format !== SAVE_FORMAT) {
    throw new SaveFormatError(`Not a Mars Colony save (format is ${JSON.stringify(raw.format)}, expected "${SAVE_FORMAT}").`);
  }
  if (!isNonNegInt(raw.version) || raw.version < 1) {
    throw new SaveFormatError(`Save file has an invalid version: ${JSON.stringify(raw.version)}.`);
  }
  if (raw.version > SAVE_VERSION) {
    throw new SaveVersionError(
      `Save file version ${raw.version} is newer than this game supports (up to ${SAVE_VERSION}). Update the game to load it.`,
    );
  }
  let s = raw as RawSave;
  while (s.version < SAVE_VERSION) {
    const up = MIGRATIONS[s.version];
    if (!up) throw new SaveVersionError(`No migration from save version ${s.version} to ${s.version + 1}.`);
    const next = up(s);
    if (next.version !== s.version + 1) throw new SaveVersionError(`Migration from version ${s.version} did not produce version ${s.version + 1}.`);
    s = next;
  }
  return validate(s);
}

// ---------- loading and replay ----------

/**
 * Rebuilds the saved game by replaying it, then verifies it. Throws DesyncError
 * if any per-sol hash or the final hash differs from the save. The returned
 * game has the save's pending orders queued and can be stepped on normally.
 * Its event log (Game.log) is rebuilt by the replay.
 */
export function loadGame(s: SaveFile): Game {
  const g = replayTo(s, s.tick);
  const actual = g.hashState();
  if (actual !== s.hash) {
    throw new DesyncError(
      `Save does not replay to its recorded state at tick ${s.tick} (expected hash ${s.hash}, got ${actual}). ` +
        `It was written by game version ${s.gameVersion}; this is ${GAME_VERSION}. The save or the engine has changed.`,
      s.tick,
      s.hash,
      actual,
    );
  }
  for (const o of s.pendingOrders) g.order({ ...o });
  return g;
}

/** Text in, verified game out: parseSave + loadGame. */
export function loadGameFromText(text: string): Game {
  return loadGame(parseSave(text));
}

/**
 * Replays the save from its seed up to `tick` (start ≤ tick ≤ save.tick) and returns
 * the game at that tick. Per-sol hashes are checked as they are produced, so a
 * divergence is reported at the first sol where it appears. Pending orders are
 * not queued (use loadGame for a playable game at the save point).
 */
export function replayTo(s: SaveFile, tick: number): Game {
  const r = new Replay(s);
  r.seek(tick);
  return r.game;
}

/**
 * Step-through replay of a save, for a replay viewer. Moves forward with
 * step()/seek(); seeking backwards rebuilds from the seed (deterministic, so
 * the result is identical). Per-sol hashes are verified as they are produced.
 */
export class Replay {
  readonly save: SaveFile;
  game: Game;
  private next = 0;
  private checked = 0;

  constructor(save: SaveFile) {
    this.save = save;
    this.game = new Game(save.seed, { prologue: save.prologue });
  }

  /** Current tick of the replayed game. */
  get tick(): number {
    return this.game.state.tick;
  }

  /** Last tick the replay can reach. */
  get endTick(): number {
    return this.save.tick;
  }

  get done(): boolean {
    return this.game.state.tick >= this.save.tick || this.game.state.outcome !== null;
  }

  /** Advances up to `n` ticks (stops at the save's tick or at the match outcome). */
  step(n = 1): void {
    const g = this.game;
    const log = this.save.orderLog;
    for (let k = 0; k < n && !this.done; k++) {
      const t = g.state.tick;
      while (this.next < log.length && log[this.next].tick === t) g.order({ ...log[this.next++].order });
      g.step();
      this.checkSol();
    }
    if (g.state.outcome !== null && g.state.tick < this.save.tick) {
      throw new DesyncError(
        `Replay ended the match (${g.state.outcome}) at tick ${g.state.tick}, before the save tick ${this.save.tick}.`,
        g.state.tick,
        `running at tick ${this.save.tick}`,
        `${g.state.outcome} at tick ${g.state.tick}`,
      );
    }
    if (this.done && this.next < log.length) {
      throw new DesyncError(
        `Replay stopped at tick ${g.state.tick} with ${log.length - this.next} orders left unplayed (next at tick ${log[this.next].tick}).`,
        g.state.tick,
        `${log.length} orders`,
        `${this.next} orders`,
      );
    }
  }

  /** First tick of the match: negative when it has a prologue. */
  get startTick(): number {
    return this.save.prologue ? -PROLOGUE_TICKS : 0;
  }

  /**
   * Moves to `tick` (startTick ≤ tick ≤ endTick), rebuilding from the seed if it is behind. The clock
   * jumps to 0 at touchdown, so a tick the match skipped lands on 0.
   */
  seek(tick: number): void {
    if (!Number.isInteger(tick) || tick < this.startTick || tick > this.save.tick) {
      throw new RangeError(`Replay tick ${tick} is outside ${this.startTick}..${this.save.tick}.`);
    }
    if (tick < this.game.state.tick) {
      this.game = new Game(this.save.seed, { prologue: this.save.prologue });
      this.next = 0;
      this.checked = 0;
    }
    // A step at a time: the clock jumps at touchdown.
    while (this.game.state.tick < tick && !this.done) this.step();
    // Orders logged on the tick just reached belong to the next step, unless the match ended here.
    if (this.done) this.step(0);
  }

  private checkSol(): void {
    const hs = this.game.state.hashes;
    while (this.checked < hs.length) {
      const i = this.checked++;
      const expected = this.save.savedHashes[i];
      if (expected !== undefined && expected !== hs[i]) {
        throw new DesyncError(
          `Replay diverged from the save at the end of sol ${i + 1} (expected hash ${expected}, got ${hs[i]}). ` +
            `Save written by game version ${this.save.gameVersion}; this is ${GAME_VERSION}.`,
          (i + 1) * TICKS_PER_SOL,
          expected,
          hs[i],
        );
      }
    }
  }
}

// ---------- validation ----------

const BUILDING_KINDS = new Set(Object.keys(BUILDINGS));
const TOOL_SET = new Set<Tool>(TOOL_IDS);
const MINER_MODES = new Set<MinerMode>(['auto', 'ice', 'regolith', 'ore']);
const JOBS = new Set<JobCategory>(JOB_CATEGORIES);
const UPGRADE_IDS = new Set<Upgrade>(UPGRADE_ORDER);

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
function isInt(x: unknown): x is number {
  return typeof x === 'number' && Number.isSafeInteger(x);
}
function isNonNegInt(x: unknown): x is number {
  return isInt(x) && x >= 0;
}
function isHash(x: unknown): x is string {
  return typeof x === 'string' && /^[0-9a-f]{8}$/.test(x);
}

function fail(msg: string): never {
  throw new SaveFormatError(`Invalid save file: ${msg}`);
}

function validateOrder(o: unknown, where: string): Order {
  if (!isObject(o)) fail(`${where} is not an object.`);
  const int = (k: string) => {
    if (!isInt(o[k])) fail(`${where}.${k} must be an integer.`);
  };
  switch (o.type) {
    case 'place':
      if (!BUILDING_KINDS.has(o.kind as string)) fail(`${where}.kind ${JSON.stringify(o.kind)} is not a building kind.`);
      int('tx');
      int('ty');
      return { type: 'place', kind: o.kind as BuildingKind, tx: o.tx as number, ty: o.ty as number };
    case 'cancel':
    case 'toggle':
      int('id');
      return { type: o.type, id: o.id as number };
    case 'priority':
      if (!JOBS.has(o.category as JobCategory)) fail(`${where}.category ${JSON.stringify(o.category)} is not a job category.`);
      int('value');
      return { type: 'priority', category: o.category as JobCategory, value: o.value as number };
    case 'minerMode':
      if (!MINER_MODES.has(o.mode as MinerMode)) fail(`${where}.mode ${JSON.stringify(o.mode)} is not a miner mode.`);
      return { type: 'minerMode', mode: o.mode as MinerMode };
    case 'arm':
      int('robotId');
      return { type: 'arm', robotId: o.robotId as number };
    case 'queueRobot':
      int('id');
      return { type: 'queueRobot', id: o.id as number };
    case 'fit':
      int('robotId');
      if (!TOOL_SET.has(o.tool as Tool)) fail(`${where}.tool ${JSON.stringify(o.tool)} is not a robot upgrade.`);
      return { type: 'fit', robotId: o.robotId as number, tool: o.tool as Tool };
    case 'rover':
    case 'land':
      int('tx');
      int('ty');
      return { type: o.type, tx: o.tx as number, ty: o.ty as number };
    case 'sample':
      int('id');
      return { type: 'sample', id: o.id as number };
    case 'auto':
      if (typeof o.on !== 'boolean') fail(`${where}.on must be true or false.`);
      return { type: 'auto', on: o.on as boolean };
    case 'focus':
      if (!FOCUSES.includes(o.focus as Focus)) fail(`${where}.focus ${JSON.stringify(o.focus)} is not a focus.`);
      return { type: 'focus', focus: o.focus as Focus };
    case 'answer':
      if (!PROJECT_IDS.includes(o.project as Project)) fail(`${where}.project ${JSON.stringify(o.project)} is not a project.`);
      if (typeof o.yes !== 'boolean') fail(`${where}.yes must be true or false.`);
      return { type: 'answer', project: o.project as Project, yes: o.yes as boolean };
    case 'path':
      if (!PATH_IDS.includes(o.path as Path)) fail(`${where}.path ${JSON.stringify(o.path)} is not a path.`);
      return { type: 'path', path: o.path as Path };
    case 'attack':
      int('robotId');
      int('nestId');
      return { type: 'attack', robotId: o.robotId as number, nestId: o.nestId as number };
    case 'recall':
      int('robotId');
      return { type: 'recall', robotId: o.robotId as number };
    case 'research':
      if (!UPGRADE_IDS.has(o.upgrade as Upgrade)) fail(`${where}.upgrade ${JSON.stringify(o.upgrade)} is not an upgrade.`);
      return { type: 'research', upgrade: o.upgrade as Upgrade };
    default:
      return fail(`${where}.type ${JSON.stringify(o.type)} is not an order type.`);
  }
}

/** Checks a current-version save object field by field and returns a clean copy. */
function validate(s: RawSave): SaveFile {
  if (s.version !== SAVE_VERSION) fail(`expected version ${SAVE_VERSION}, got ${s.version}.`);
  if (typeof s.gameVersion !== 'string') fail('gameVersion must be a string.');
  // The RNG and world generator use the seed as a uint32 (`seed >>> 0`), so
  // anything outside 0..2^32-1 would alias another seed's match.
  if (!isNonNegInt(s.seed) || s.seed > 0xffffffff) fail('seed must be an integer from 0 to 4294967295.');
  if (typeof s.prologue !== 'boolean') fail('prologue must be true or false.');
  const start = s.prologue ? -PROLOGUE_TICKS : 0;
  if (!isInt(s.tick) || s.tick < start) fail(`tick must be an integer, at least ${start}.`);
  if (!isHash(s.hash)) fail('hash must be an 8-digit hex string.');
  if (!Array.isArray(s.savedHashes) || !s.savedHashes.every(isHash)) fail('savedHashes must be a list of 8-digit hex strings.');
  if (s.savedHashes.length !== Math.max(0, Math.floor(s.tick / TICKS_PER_SOL))) {
    fail(`savedHashes has ${s.savedHashes.length} entries; a save at tick ${s.tick} has ${Math.max(0, Math.floor(s.tick / TICKS_PER_SOL))}.`);
  }
  if (!Array.isArray(s.orderLog)) fail('orderLog must be a list.');
  if (!Array.isArray(s.pendingOrders)) fail('pendingOrders must be a list.');
  const tick = s.tick;
  let prev = start;
  const orderLog = s.orderLog.map((e, i): LoggedOrder => {
    if (!isObject(e)) fail(`orderLog[${i}] is not an object.`);
    if (!isInt(e.tick) || e.tick < start) fail(`orderLog[${i}].tick must be an integer, at least ${start}.`);
    if (e.tick < prev) fail(`orderLog[${i}].tick ${e.tick} is earlier than the entry before it (${prev}).`);
    if (e.tick >= tick) fail(`orderLog[${i}].tick ${e.tick} is not before the save tick ${tick}.`);
    prev = e.tick;
    return { tick: e.tick, order: validateOrder(e.order, `orderLog[${i}].order`) };
  });
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    prologue: s.prologue,
    gameVersion: s.gameVersion,
    seed: s.seed,
    tick,
    orderLog,
    pendingOrders: s.pendingOrders.map((o, i) => validateOrder(o, `pendingOrders[${i}]`)),
    hash: s.hash,
    savedHashes: s.savedHashes.slice() as string[],
  };
}
