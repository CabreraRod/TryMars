// Act 3, the truth: what lies under Mars, and how the story can end. Only tables and types here;
// the behaviour is in Game (startAct3, truth, listen, choosePath, give).
//
// The ground opens in three places onto one body that runs under the whole planet, and it is waking.
// Robots listen at each opening; then the player chooses a path, once. Every path takes work at the
// openings, against the clock, and changes the rules: it can end in conquest, coexistence or awakening.
// If it wakes by itself, or the colony falls, the campaign is lost.

import type { Material } from './constants.ts';
import type { Faction } from './factions.ts';

export type Path = 'conquest' | 'coexistence' | 'awakening';
/** How it ended. 'extinction': the colony fell with people in it. */
export type Ending = Path | 'extinction';

/** Where the ground opens: tiles from the lander, or from the nearest burrow. */
export const OPENINGS: { from: 'lander' | 'burrow'; min: number; max: number }[] = [
  { from: 'lander', min: 5, max: 8 },
  { from: 'lander', min: 9, max: 14 },
  { from: 'burrow', min: 4, max: 7 },
];
export const OPENING_SPACING = 5;
export const OPENING_REVEAL = 3;
/** Ticks of listening at each opening, and the research it gives. */
export const LISTEN_TICKS = 400;
export const LISTEN_POINTS = 20;

/** It wakes at WAKE_MAX. Every WAKE_PERIOD ticks it gains WAKE_BASE, WAKE_RUIN for each ruined burrow (nobody tends it there) and the path's own `wake`. */
export const WAKE_MAX = 1000;
export const WAKE_PERIOD = 50;
export const WAKE_BASE = 8;
export const WAKE_RUIN = 1;
/** Each dig in a burrow's territory cuts into it. */
export const WAKE_DIG = 1;

/** After the last delivery the colony has to hold this long. */
export const HOLD_TICKS = 1000;
/** The last assault comes this long after the last delivery; its creatures. */
export const LAST_ASSAULT_DELAY = 200;
export const LAST_ASSAULT = { hp: 140, dmg: 5 };
/** Trust: the group behind the path, and the one against it. */
export const TRUST_PATH_FOR = 20;
export const TRUST_PATH_AGAINST = -20;
/** Conquest: every burrow is this much angrier at once. */
export const CONQUEST_ANGER = 150;
/** Coexistence: each opening given its water calms every burrow by this much, for good. */
export const PACT_CALM = 200;
/** Awakening: each opening joined angers every burrow, and gives the grid this much power, day and night. */
export const JOIN_ANGER = 80;
export const JOIN_W = 6000;

export interface PathSpec {
  name: string;
  /** Who is behind it (without them it cannot be done) and who is against it. */
  by: Faction;
  against: Faction;
  /** What it means, what it takes, what changes meanwhile. All of it is on the card before the player chooses. */
  goal: string;
  cost: string;
  rule: string;
  /** What goes into each opening, how much (in units), and how much of it stays at the lander. */
  material: Material;
  each: number;
  keep: number;
  /** Extra waking per WAKE_PERIOD. */
  wake: number;
  /** What every burrow left sends when the last opening is done, scaled by hostility like the other assaults; 0 = nobody comes. */
  assault: number;
}
export const PATHS: Record<Path, PathSpec> = {
  coexistence: {
    name: 'Live beside them', by: 'science', against: 'company',
    goal: 'Give back the water we took, and share Mars with those who tend it',
    cost: '320 kg of water carried to each opening',
    rule: 'No building, digging or attacking on their ground. Each opening given its water calms every burrow',
    material: 'water', each: 320, keep: 40, wake: -2, assault: 0,
  },
  conquest: {
    name: 'Bring it down', by: 'military', against: 'science',
    goal: 'Collapse the openings and the burrows with them, and keep Mars for ourselves',
    cost: '20 parts of charges carried to each opening',
    rule: 'Every burrow turns on us at once, and it wakes faster. They will throw everything at us when the charges are set. Destroying every burrow also ends it',
    material: 'parts', each: 20, keep: 0, wake: 3, assault: 22,
  },
  awakening: {
    name: 'Wake it', by: 'company', against: 'colonists',
    goal: 'Join our machines to it and wake it ourselves, while somebody is there to answer',
    cost: '300 kg of metal carried to each opening',
    rule: 'Each opening joined feeds 6 kW to the grid, angers every burrow, and it wakes faster. They will try to stop us at the end',
    material: 'metal', each: 300, keep: 0, wake: 2, assault: 30,
  },
};
export const PATH_IDS = Object.keys(PATHS) as Path[];

/** What the colony learns with each opening listened to, whichever comes first. */
export const TRUTHS = [
  'The three openings pulse together. It is one body, and it runs under the whole planet.',
  'The burrows did not make it. They tend it: water, warmth, silence. Every well and every drill of ours has been cutting into it.',
  'They do not command it. They were keeping it asleep, and they no longer can. It is waking, and nobody on Mars knows what it will do.',
];

export interface Opening {
  id: number;
  tx: number;
  ty: number;
  /** Ticks of listening so far; heard at LISTEN_TICKS. */
  work: number;
  heard: boolean;
  /** Units of the path's material put into it. */
  given: number;
}
export interface Truth {
  openings: Opening[];
  /** 0..WAKE_MAX. */
  wake: number;
  path: Path | null;
  /** Tick at which the path is fulfilled, once every opening has what it needs. 0 = not yet. */
  hold: number;
}
export const newTruth = (): Truth => ({ openings: [], wake: 0, path: null, hold: 0 });
