// The people of the colony (Act 2): four groups that want different things from Mars.
// They propose projects, refuse work when they no longer trust the player, and get things wrong.
// Only tables and pure helpers here; what each project does is in Game (projects, settleProject).

export type Faction = 'science' | 'military' | 'company' | 'colonists';
/** Fixed order: used for display and for ties. */
export const FACTIONS: Faction[] = ['science', 'military', 'company', 'colonists'];

export interface FactionSpec {
  name: string;
  /** What they are after. */
  wants: string;
  /** What changes while they trust the player (TRUST_HIGH), and while they refuse (TRUST_LOW). */
  high: string;
  low: string;
}
export const FACTION_SPECS: Record<Faction, FactionSpec> = {
  science: { name: 'Scientists', wants: 'To understand what lives here, and to speak with it', high: 'They get 15 points from each specimen instead of 10', low: 'They refuse to work on upgrades' },
  military: { name: 'Soldiers', wants: 'To remove the threat and protect everyone', high: 'Turrets hit 15% harder', low: 'They refuse to arm more robots' },
  company: { name: 'The company', wants: 'Resources, ownership and a return on the investment', high: 'The second ship brings 20 more parts', low: 'The second ship brings no parts' },
  colonists: { name: 'Colonists', wants: 'Safety, food, water and a life that is not only work', high: 'A bad day costs them 15% health instead of 25%', low: 'They stop work: no new robots and no weapon modules' },
};

/** Trust runs from 0 to 100. A group refuses at TRUST_LOW and gives in only at TRUST_LOW_END; the same margin at the top. */
export const TRUST_START = 50;
export const TRUST_LOW = 25;
export const TRUST_LOW_END = 35;
export const TRUST_HIGH = 75;
export const TRUST_HIGH_END = 65;
/** What the answer to a proposal does, and what comes of it. */
export const TRUST_YES = 10;
/** Who sees the other side get its way. */
export const TRUST_AGAINST = -15;
export const TRUST_NO = -10;
/** A no to a project that came alone pleases whoever was against it: every answer takes a side. */
export const TRUST_NO_RIVAL = 10;
/** No answer at all is worse than a no. */
export const TRUST_SILENCE = -15;
export const TRUST_KEPT = 10;
export const TRUST_BROKEN = -20;
/** What happens in the colony, outside any project. */
export const TRUST_NEST_MILITARY = 15;
export const TRUST_NEST_SCIENCE = -20;
export const TRUST_DEATH = -20;
export const TRUST_SHORTAGE = -3;
export const TRUST_STUDY = 10;

/** The first proposal comes this long after Act 2 begins; then one every OFFER_EVERY, open for OFFER_OPEN ticks. */
export const OFFER_FIRST = 400;
export const OFFER_EVERY = 1100;
export const OFFER_OPEN = 700;
/** No new ones this close to the second landing. */
export const OFFER_QUIET = 600;

/** Effects of being trusted or not. */
export const SCIENCE_HIGH_POINTS = 5;
export const MILITARY_HIGH_PCT = 15;
export const COMPANY_HIGH_PARTS = 20;
export const COLONISTS_HIGH_LOSS = 15;

/** Projects. A mistake happens one time in MISTAKE_ONE_IN, where the card says it can. */
export const MISTAKE_ONE_IN = 3;
/** `quiet`: how far every burrow's lowest hostility drops, for good. */
export const QUIET_CALM = 60;
export const QUIET_POINTS = 20;
export const PROBE_POINTS = 40;
export const PROBE_ANGER = 120;
export const GUNNERS_PCT = 30;
export const STRIKE_PCT = 35;
export const STRIKE_ANGER = 60;
export const ADVANCE_PARTS = 20;
export const ADVANCE_METAL_KG = 300;
export const PANTRY_KG = 40;

export type Project = 'quiet' | 'probe' | 'gunners' | 'strike' | 'advance' | 'overdrive' | 'pantry' | 'shelter';
export interface ProjectSpec {
  by: Faction;
  /** Who takes a yes badly. */
  against: Faction;
  title: string;
  /** In their own words. */
  ask: string;
  /** What it brings, what it costs, and what can go wrong: all the player needs to decide. */
  gain: string;
  cost: string;
  risk: string;
  /** Parts it takes at once from the lander. */
  parts: number;
  ticks: number;
}
export const PROJECTS: Record<Project, ProjectSpec> = {
  quiet: { by: 'science', against: 'company', title: 'Leave them in peace', ask: 'Let us stop digging in their ground for a while, and only listen.', gain: `Every burrow calms down for good (−${QUIET_CALM}), and ${QUIET_POINTS} research points`, cost: 'Nobody digs in their territory for 1.5 sols', risk: '', parts: 0, ticks: 1500 },
  probe: { by: 'science', against: 'military', title: 'An ear to the ground', ask: 'We want to lower an instrument along the living filaments.', gain: `${PROBE_POINTS} research points in 1 sol`, cost: '8 parts', risk: `One time in three it wakes the nearest burrow (+${PROBE_ANGER} hostility)`, parts: 8, ticks: 1000 },
  gunners: { by: 'military', against: 'science', title: 'People at the turrets', ask: 'A machine waits to be sure. Let our people aim the turrets.', gain: `Turrets hit ${GUNNERS_PCT}% harder for 2 sols`, cost: 'Nothing but nerves', risk: 'One time in three somebody tired shoots one of our robots', parts: 0, ticks: 2000 },
  strike: { by: 'military', against: 'science', title: 'Hit them first', ask: 'We know where they come from. Give us the charges and we will bring that burrow down.', gain: `The nearest known burrow loses ${STRIKE_PCT}% of its strength`, cost: '6 parts, and it will answer', risk: `One time in three they miss, and every burrow is angrier (+${STRIKE_ANGER})`, parts: 6, ticks: 300 },
  advance: { by: 'company', against: 'colonists', title: 'An advance on the metal', ask: 'We will drop you parts today. In return we want to see metal, and soon.', gain: `${ADVANCE_PARTS} parts now`, cost: `Smelt ${ADVANCE_METAL_KG} kg of metal within 2.5 sols`, risk: 'If you fall short, they will not forget it', parts: 0, ticks: 2500 },
  overdrive: { by: 'company', against: 'colonists', title: 'Run the plants harder', ask: 'Those plants can give half as much again. The safety margins are for Earth.', gain: 'Every factory works 50% faster for 1.5 sols', cost: 'They need half as much more to work with', risk: 'One time in three a factory breaks and loses half its integrity', parts: 0, ticks: 1500 },
  pantry: { by: 'colonists', against: 'company', title: 'Food for a bad week', ask: 'We count the meals every night. Let us see the shelves full, once.', gain: 'Everyone back to full health, and their trust', cost: `${PANTRY_KG} kg of food in the habitats within 2.5 sols`, risk: 'A promise not kept is worse than a no', parts: 0, ticks: 2500 },
  shelter: { by: 'colonists', against: 'science', title: 'A turret by the door', ask: 'We hear them at night. Put one more turret where it covers our home.', gain: 'Their trust, and a safer habitat', cost: 'One more working turret within reach of a habitat, in 2 sols', risk: 'A promise not kept is worse than a no', parts: 0, ticks: 2000 },
};
export const PROJECT_IDS = Object.keys(PROJECTS) as Project[];

/** The colony's politics, all in the game state. */
export interface People {
  trust: Record<Faction, number>;
  /** 1 while a group trusts the player, -1 while it refuses, 0 otherwise. */
  stance: Record<Faction, number>;
  /**
   * What waits for an answer, and the tick it lapses: a project and, when somebody has one to set against it, the
   * rival group's. Only one of the two can go ahead.
   */
  offer: { id: Project; rival: Project | null; until: number } | null;
  /** Tick of the next proposal; 0 = none planned yet. */
  next: number;
  /** Accepted ones: when each is settled, and the figure it is measured from. */
  running: { id: Project; end: number; from: number }[];
  /** Those that will not be asked for again: accepted, turned down or left without an answer. One passed over for its rival may come back. */
  asked: Project[];
  /** Those of the last proposal: nobody brings the same one twice running. */
  last: Project[];
  /** How far listening has calmed the burrows (QUIET_CALM). */
  calm: number;
}
export function newPeople(): People {
  const all = (n: number): Record<Faction, number> => ({ science: n, military: n, company: n, colonists: n });
  return { trust: all(TRUST_START), stance: all(0), offer: null, next: 0, running: [], asked: [], last: [], calm: 0 };
}
