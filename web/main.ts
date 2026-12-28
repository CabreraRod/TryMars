// Browser client: runs the engine on a clock, draws it, and turns clicks and
// keys into orders. All game rules live in engine/; this file only reads
// state and sends orders.

import {
  BUILDABLE,
  BUILDINGS,
  ASSAY_TICKS,
  CO2_CAPTURE_TICKS,
  CREW2_TICK,
  CREW_LANDING_TICK,
  DEPOT_CAPACITY_KG,
  HABITAT_CAPACITY,
  RESERVE_CH4_KG,
  RESERVE_O2_KG,
  HABITAT_O2_KG,
  HABITAT_WATER_KG,
  HOSTILITY_MAX,
  JOB_CATEGORIES,
  LAB_POINTS,
  LAB_TICKS,
  MAP_H,
  MAP_W,
  MAX_TOOLS,
  MJ,
  NEST_HP,
  ROBOT_BATTERY,
  OUTPOST_LOW,
  OUTPOST_STORAGE_J,
  OUTPOST_UPKEEP,
  ROBOT_BAY_PARTS,
  TICKS_PER_SOL,
  TILE,
  TOOLS,
  TOOL_IDS,
  UPGRADES,
  UPGRADE_ORDER,
  type BuildingKind,
  type JobCategory,
  type Material,
  type Tool,
  type Upgrade,
  HABIT_TEXT,
} from '../engine/constants.ts';
import { Game, tileDist, buildingCenter, inDustStorm, nestCenter, sunFactor, threatName, timeOfDay, type Building, type GameEvent, type MinerMode, type Robot } from '../engine/game.ts';
import { LISTEN_TICKS, PATHS, PATH_IDS, TRUTHS, WAKE_MAX, type Ending, type Path } from '../engine/truth.ts';
import { FACTIONS, FACTION_SPECS, PROJECTS, TRUST_START, type Project } from '../engine/factions.ts';
import { currentObjective, operations } from '../engine/objectives.ts';
import { DesyncError, SaveFormatError, SaveVersionError, loadGameFromText, saveGame, serializeSave } from '../engine/persist.ts';
import { ThreatWatch, alienCentroid } from './alerts.ts';
import { AlertsPanel } from './alertsPanel.ts';
import { FOCUSES, type Focus } from '../engine/planner.ts';
import { MOUNTAIN } from '../engine/world.ts';
import { MATERIAL_NAMES, esc, taskText, unit } from './format.ts';
import { Fx } from './fx.ts';
import { STOCK_ICONS } from './icons.ts';
import { journal } from './journal.ts';
import { Minimap } from './minimap.ts';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import { Overlay } from './scene/overlay.ts';
import { Scene3D, thumbnails } from './scene/scene.ts';
import { MissionControl } from './control/control.ts';
import { LANDING_LINES, type Lang } from './control/script.ts';
import { LANDING_CUES, LANDING_S } from './scene/landing.ts';
import { LEVEL_COLORS, MAP_PX, PX, chasing, clampCamera, lineTiles, tileAhead, turnTo, type View } from './view.ts';
import { PICK_R, siteHtml, tooltipHtml } from './tooltip.ts';

const TICKS_PER_SECOND_AT_1X = 10;

const params = new URLSearchParams(location.search);
/** A new match, with the robots in charge of building (`&auto=0` leaves everything to the player). */
function fresh(seed: number, prologue: boolean): Game {
  const g = new Game(seed, { prologue });
  if (params.get('auto') !== '0') g.order({ type: 'auto', on: true });
  return g;
}
let game = fresh(seedFromUrl(), params.get('rover') !== '0');
let speed = 1; // 0 = paused
let acc = 0;
let last = performance.now();
const view: View = { placing: null, hover: null, selected: null, siting: false, zoom: 2, camX: 0, camY: 0, yaw: Math.PI * 0.75, chaseDist: 5, chase: false, intro: null, objective: null };
const fx = new Fx();
const threats = new ThreatWatch();

function centreOnLander() {
  view.zoom = 2;
  view.camX = MAP_PX / 2 - MAP_PX / 4;
  view.camY = MAP_PX / 2 - MAP_PX / 4;
  clampCamera(view);
}
centreOnLander();

/** Centre the camera on a point in centi-tiles, keeping the zoom. */
function centreOn(x: number, y: number) {
  const span = MAP_PX / view.zoom;
  view.camX = (x * PX) / 100 - span / 2;
  view.camY = (y * PX) / 100 - span / 2;
  clampCamera(view);
}

const canvas = document.getElementById('map') as HTMLCanvasElement;
const $ = (id: string) => document.getElementById(id)!;

/** The 3D board. Without WebGL 2 there is nothing to draw on, so say so instead of showing a blank map. */
function openScene(): Scene3D {
  try {
    return new Scene3D(canvas);
  } catch (e) {
    $('overlay').hidden = false;
    $('overlay').innerHTML = '<div class="card"><h2>This browser cannot draw the map</h2><p>Mars Colony needs WebGL 2. Turn on hardware acceleration in the browser settings, or try another browser.</p></div>';
    throw e;
  }
}
const scene = openScene();
const overlay = new Overlay($('marks') as HTMLCanvasElement, scene);
/** Pictures of the models for the build menu and the robot strip. */
const thumbs = thumbnails();

// Map overlays (alerts column, minimap): they read the game and move the camera or the selection only.
/** The four screen corners on the ground, for the minimap's outline. */
function footprint() {
  const v = game.state.rover;
  if (chasing(view) && v) {
    // From behind the rover the view runs to the horizon: show a wedge in the direction it looks.
    return [[0, 0], [-0.5, 9], [0.5, 9]].map(([a, d]) => ({ x: v.x + Math.sin(view.yaw + a) * d * TILE, y: v.y + Math.cos(view.yaw + a) * d * TILE }));
  }
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  return [[0, 0], [w, 0], [w, h], [0, h]]
    .map(([x, y]) => scene.mapAt(view, x, y))
    .filter((p) => p !== null)
    .map((p) => ({ x: (p.x * TILE) / PX, y: (p.y * TILE) / PX }));
}
/** Moving the camera from the minimap or an alert leaves the rover view. */
const lookAt = (x: number, y: number) => { view.chase = false; centreOn(x, y); };
const hud = { game: () => game, view, centreOn: lookAt, footprint, select: (sel: View['selected']) => { view.selected = sel; renderPanels(); } };
const alertsPanel = new AlertsPanel($('mapwrap'), canvas, hud);
const minimap = new Minimap($('mapwrap'), canvas, hud);

function seedFromUrl(): number {
  const p = new URLSearchParams(location.search).get('seed');
  return p ? Number(p) >>> 0 : 1 + Math.floor(Math.random() * 1_000_000);
}

function newGame(seed: number, prologue = true) {
  swapGame(fresh(seed, prologue), 1);
  centreOnLander();
  control.begin(game, true);
  view.chase = prologue;
  faceSites();
}
/** Turns the rover view toward the closest site still to inspect. */
function faceSites() {
  const v = game.state.rover;
  if (!v) return;
  const d = game.state.candidates.filter((c) => !c.verdict).map((c) => ({ x: c.tx + 1 - v.x / TILE, y: c.ty + 1 - v.y / TILE })).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
  if (d) view.yaw = Math.atan2(d.x, d.y);
}
/** The match's address: the seed, and whether it skips the rover. */
const gameUrl = (g: Game) => `?seed=${g.state.seed}${g.state.rover ? '' : '&rover=0'}`;

/** Makes `g` the current match. Effects and threat alerts reset themselves when the game object changes. */
function swapGame(g: Game, newSpeed: number) {
  game = g;
  view.selected = null;
  view.placing = null;
  view.siting = false;
  view.chase = false;
  view.lineFrom = null;
  closeCinema();
  speed = newSpeed;
  lastAutosaveTick = g.state.tick;
  history.replaceState(null, '', gameUrl(g));
  $('overlay').hidden = true;
  hideToast();
  renderPanels();
}

// ---------- Mission Control, title screen and landing ----------

const control = new MissionControl($('control'), $('mc-text'), $('mc-who'));
control.begin(game, true);
/** The title screen or the landing scene is up: the match waits. */
let cinema: 'title' | 'landing' | null = null;
const TITLE_LINE: Record<Lang, string> = {
  en: 'A crew of four lands in ten sols. Find them a place to live, and make it last.',
  es: 'En diez soles aterriza una tripulación de cuatro. Encontrales dónde vivir, y hacé que dure.',
};

function openTitle() {
  cinema = 'title';
  control.hold = true;
  view.intro = 0;
  document.body.classList.add('cinema');
  $('title').hidden = false;
  $('title-continue').hidden = !readOpt(AUTOSAVE_SLOT);
  renderVoice();
  document.querySelector<HTMLButtonElement>('#title [data-act="begin"]')!.focus();
}
/** Plays the rover's arrival, or goes straight to the rover for players who ask for less motion. */
function playLanding() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return startRover();
  cinema = 'landing';
  control.hold = true;
  view.intro = 0;
  document.body.classList.add('cinema');
  $('title').hidden = true;
  $('skiplanding').hidden = false;
}
function closeCinema() {
  cinema = null;
  view.intro = null;
  document.body.classList.remove('cinema');
  $('title').hidden = true;
  $('skiplanding').hidden = true;
  control.hold = false;
}
/** Hands the rover to the player. Called early, it drops what is left of the introduction. */
function startRover() {
  const early = cinema !== 'landing' || (view.intro ?? 0) < LANDING_S;
  closeCinema();
  if (early) control.begin(game, true);
  view.chase = true;
  faceSites();
  view.selected = null;
  acc = 0;
  renderPanels();
}
/** Moves the landing scene on by `dt` milliseconds, with the voice over it. */
function advanceLanding(dt: number, now: number) {
  const before = view.intro ?? 0;
  view.intro = before + dt / 1000;
  LANDING_CUES.forEach((at, i) => { if (before < at && view.intro! >= at) control.say(LANDING_LINES[i], now); });
  if (view.intro >= LANDING_S) startRover();
}

/** Shows the voice settings where they can be changed: the title screen and the top bar. */
function renderVoice() {
  $('title-line').textContent = TITLE_LINE[control.lang];
  $('title-line').lang = control.lang;
  voiceSel.value = control.lang + (control.voiceOn ? '' : '-off');
  for (const b of document.querySelectorAll<HTMLButtonElement>('#title [data-act="voice"]')) {
    const on = b.dataset.v === 'off' ? !control.voiceOn : control.voiceOn && b.dataset.v === control.lang;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  // Voices come from the system: without one for the language there is nothing to speak with.
  const missing = control.voiceOn && !control.hasVoice();
  $('title-novoice').hidden = !missing;
  $('title-novoice').textContent = control.lang === 'es' ? 'Este navegador no tiene una voz en español: vas a ver solo los subtítulos.' : 'This browser has no English voice: you will only see the subtitles.';
  $('title-novoice').lang = control.lang;
}
const voiceSel = $('opt-voice') as HTMLSelectElement;
voiceSel.addEventListener('change', () => {
  const [lang, off] = voiceSel.value.split('-');
  control.setVoice(!off);
  control.setLang(lang as Lang);
  renderVoice();
  voiceSel.blur();
});
renderVoice();
window.speechSynthesis?.addEventListener('voiceschanged', renderVoice); // the list of voices can arrive late

// ---------- driving the rover ----------

const DRIVE: Record<string, 'left' | 'right' | 'ahead' | 'back'> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'ahead', ArrowDown: 'back', a: 'left', d: 'right', w: 'ahead', s: 'back',
};
/** Driving keys held down. */
const held = new Set<string>();
let driving = false;
let nextDrive = 0;
window.addEventListener('blur', () => held.clear());

function toggleChase() {
  if (!game.state.rover) return notice('There is no rover on this map.');
  view.siting = false;
  view.placing = null;
  view.chase = !view.chase;
  if (view.chase) view.selected = { k: 'v', id: 0 };
  else centreOn(game.state.rover.x, game.state.rover.y);
}

/** Every frame in the rover view: turns the camera and keeps sending the rover the way it looks. */
function drive(dt: number, now: number) {
  const v = game.state.rover;
  if (!v || !chasing(view)) { driving = false; return; }
  centreOn(v.x, v.y); // the map view opens where the rover is
  const on = (d: string) => [...held].some((k) => DRIVE[k] === d);
  const turn = (on('left') ? 1 : 0) - (on('right') ? 1 : 0);
  view.yaw += turn * dt * 0.0017;
  const go = (on('ahead') ? 1 : 0) - (on('back') ? 1 : 0);
  if (!go && !turn && v.to && !driving) {
    // Sent somewhere by a click: look where it is going.
    const dx = v.to.x - v.x;
    const dy = v.to.y - v.y;
    if (Math.hypot(dx, dy) > 1.5 * TILE) view.yaw += turnTo(view.yaw, Math.atan2(dx, dy)) * (1 - Math.exp(-dt * 0.0022));
  }
  if (speed === 0 || game.state.descent || game.state.outcome) return;
  if (go && now >= nextDrive) {
    nextDrive = now + 180;
    driving = true;
    const t = tileAhead(v.x, v.y, go > 0 ? view.yaw : view.yaw + Math.PI, 3.5);
    const rock = game.isExplored(t.tx, t.ty) && game.world.ground[t.ty * MAP_W + t.tx] === MOUNTAIN;
    if (!rock) game.order({ type: 'rover', tx: t.tx, ty: t.ty });
  } else if (!go && driving) {
    // Keys released: stop here.
    driving = false;
    game.order({ type: 'rover', tx: Math.floor(v.x / TILE), ty: Math.floor(v.y / TILE) });
  }
}

// ---------- save, load, export, import ----------

const SAVE_SLOT = 'mars.save';
const AUTOSAVE_SLOT = 'mars.autosave';
let lastAutosaveTick = 0;
let noticeTimer = 0;

function notice(text: string, bad = false) {
  const n = $('notice');
  n.textContent = text;
  n.classList.toggle('bad', bad);
  n.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (n.hidden = true), 3500);
}

function currentSaveText(): string {
  return serializeSave(saveGame(game));
}

function storeSave(slot: string): boolean {
  try {
    localStorage.setItem(slot, currentSaveText());
    return true;
  } catch {
    return false;
  }
}

/** Loads a save; the match comes back paused. Explains failures in plain words. */
function loadFromText(text: string | null, what: string) {
  if (!text) return notice(`No ${what} found.`, true);
  try {
    const g = loadGameFromText(text);
    // Loading replaces the running match: keep it in the autosave slot first so
    // a stray load is recoverable (finished matches are not worth keeping).
    const kept = !game.state.outcome && storeSave(AUTOSAVE_SLOT);
    swapGame(g, 0);
    control.begin(g, false);
    view.chase = g.inPrologue();
    faceSites();
    const sel = g.state.robots[0] ?? g.state.rover;
    if (sel) centreOn(sel.x, sel.y);
    notice(`Loaded ${what}: sol ${(g.state.tick / TICKS_PER_SOL).toFixed(2)}. Paused — press Space to continue.` +
      (kept ? ' Previous match kept in the autosave.' : ''));
  } catch (e) {
    if (e instanceof SaveVersionError) notice(`That ${what} was made by a newer version of the game.`, true);
    else if (e instanceof DesyncError) notice(`That ${what} no longer matches this version of the game's rules.`, true);
    else if (e instanceof SaveFormatError) notice(`That file is not a valid Mars Colony save.`, true);
    else notice(`Could not load the ${what}: ${(e as Error).message}`, true);
  }
}

function quickSave() {
  if (storeSave(SAVE_SLOT)) notice(`Saved at sol ${(game.state.tick / TICKS_PER_SOL).toFixed(2)}.`);
  else notice('Could not save: browser storage is unavailable.', true);
}

function exportSave() {
  const blob = new Blob([currentSaveText()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mars-colony-seed${game.state.seed}-sol${game.sol()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const importInput = $('importfile') as HTMLInputElement;
const MAX_IMPORT_BYTES = 1024 * 1024;
importInput.addEventListener('change', async () => {
  const f = importInput.files?.[0];
  importInput.value = '';
  if (!f) return;
  if (f.size > MAX_IMPORT_BYTES) return notice('That file is too large to be a Mars Colony save (over 1 MB).', true);
  try {
    loadFromText(await f.text(), 'file');
  } catch (e) {
    notice(`Could not read that file: ${(e as Error).message}`, true);
  }
});

/** Autosave at the start of every sol, so a loss can be retried from shortly before. */
function maybeAutosave() {
  const t = game.state.tick;
  if (t !== lastAutosaveTick && t % TICKS_PER_SOL === 0 && !game.state.outcome) {
    lastAutosaveTick = t;
    storeSave(AUTOSAVE_SLOT);
  }
}

/** Every step the client performs goes through here, so the sol-boundary autosave is never skipped. */
function stepGame() {
  game.step();
  maybeAutosave();
}

// ---------- formatting ----------

const mj = (j: number) => (j / MJ).toFixed(j < 10 * MJ ? 1 : 0) + ' MJ';
const kw = (jPerTick: number) => ((jPerTick / 88.775) / 1000).toFixed(1) + ' kW';
function clock(tick: number): string {
  const t = timeOfDay(tick);
  const mins = Math.floor((t * 24 * 60) / 1000);
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

function pctBar(frac: number): string {
  const cls = frac < 0.25 ? 'low' : frac < 0.5 ? 'mid' : '';
  return `<div class="bar ${cls}"><div style="width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%"></div></div>`;
}

// ---------- panels ----------

// Panels refresh every 200 ms. Only touch the DOM when the markup changed, so
// hover and focus on buttons survive the refresh.
const lastHtml = new WeakMap<Element, string>();
function setHtml(el: Element, html: string) {
  if (lastHtml.get(el) === html) return;
  lastHtml.set(el, html);
  el.innerHTML = html;
}

function renderTop() {
  const s = game.state;
  const sol = Math.floor(s.tick / TICKS_PER_SOL);
  const left = CREW_LANDING_TICK - s.tick;
  const sun = sunFactor(s.tick);
  const badge = inDustStorm(s.tick)
    ? '<span class="badge storm">Dust storm</span>'
    : sun > 0 ? '<span class="badge day">Day</span>' : '<span class="badge night">Night</span>';
  const left2 = CREW2_TICK - s.tick;
  const crew = s.act === 0
    ? `<span class="stat countdown">${s.descent ? '<b>Cargo ship descending</b>' : `Cargo ship lands in <b>${(-s.tick / TICKS_PER_SOL).toFixed(2)} sols</b>`}</span>`
    : !s.crewLanded
    ? `<span class="stat countdown">Crew lands in <b>${(left / TICKS_PER_SOL).toFixed(2)} sols</b></span>`
    : s.act === 3
      ? `<span class="stat countdown">${s.truth.hold ? `Hold on for <b>${solsLeft(s.truth.hold)}</b>` : `It wakes in <b>${(game.wakesIn() / TICKS_PER_SOL).toFixed(1)} sols</b>`}</span>`
    : s.act === 2 && !s.ship2Landed && left2 > 0
      ? `<span class="stat countdown">Second ship in <b>${(left2 / TICKS_PER_SOL).toFixed(2)} sols</b></span>`
      : `<span class="stat countdown"><b>${s.ship2Landed ? 'Second crew on Mars' : 'Crew on Mars'}</b></span>`;
  // Colonists: count, and their shared health, once the crew has landed.
  const c = s.crew;
  const colonists = s.crewLanded
    ? `<span class="stat colonists${c.health < 100 ? ' hurt' : ''}" id="colonists" title="Colonists alive, and their health. They use oxygen, water and food from the habitats; a shortfall costs health, and at 0% a colonist dies.">` +
      `Colonists <b>${c.colonists}</b> · health <b>${c.health}%</b>${c.deaths ? ` · ${c.deaths} lost` : ''}</span>`
    : '';
  const speeds = [0, 1, 2, 4]
    .map((v) => `<button data-act="speed" data-v="${v}" class="${speed === v ? 'on' : ''}">${v === 0 ? '❚❚' : v + '×'}</button>`)
    .join('');
  // Threat meter: level number and name in words, plus a bar of the angriest burrow's hostility.
  const lvl = game.threatLevel();
  const host = game.maxHostility();
  // Until the crew lands nobody knows it is a threat: only that something reacts.
  const threat = `<span class="stat threat" title="${s.crewLanded ? `Hostility of the angriest burrow: ${host}/${HOSTILITY_MAX}. Building or digging near a burrow, and killing its creatures, raise it; leaving it alone lets it fall.${s.act >= 2 && s.learned.habit ? ` They have learned ${HABIT_TEXT[s.learned.habit].learned}: ${HABIT_TEXT[s.learned.habit].answer.toLowerCase()}.` : ''}` : 'Readings nobody can explain yet. They grow when the colony builds or digs close to their source, and fade when it keeps away.'}">` +
    (s.crewLanded ? `Threat <b>${lvl}</b> · <b>${threatName(lvl)}</b>` : `Unexplained activity <b>${['none', 'some', 'growing', 'strong'][lvl - 1]}</b>`) +
    `<span class="tbar" aria-hidden="true"><span style="width:${Math.round((host * 100) / HOSTILITY_MAX)}%;background:${LEVEL_COLORS[lvl - 1]}"></span></span></span>`;
  setHtml($('topinfo'), `<h1 id="act" data-act-number="${s.act}">${s.act ? `Act ${s.act}` : 'Landing'}</h1>
    <span class="stat sol">Sol <b>${sol < 0 ? `−${-sol}` : sol}</b> <span class="solbar" aria-hidden="true"><span style="width:${Math.round(timeOfDay(s.tick) / 10)}%"></span></span> <b>${clock(s.tick)}</b></span>${badge}${crew}${colonists}${threat}
    <span class="stat seed">Seed <b>${s.seed}</b></span>`);
  renderStocks();
  // Separate container: the clock changes every refresh, the buttons rarely do.
  setHtml($('topspeed'), speeds);
}

/** The stocks that matter, always in sight: what the lander holds, and the batteries. */
function renderStocks() {
  const l = game.lander();
  const el = $('stocks');
  el.hidden = !l;
  if (!l) return;
  const p = game.power;
  const net = p.generatedJ - p.demandJ;
  const chip = (id: string, value: string, name: string, cls = '') => `<span class="chip ${cls}" title="${name}">${STOCK_ICONS[id]}<b>${value}</b><span class="sr-only"> ${name}</span></span>`;
  const pct = p.capacityJ ? Math.round((p.storedJ * 100) / p.capacityJ) : 0;
  const hab = game.habitat();
  const water = game.stock(l, 'water') + (hab ? game.stock(hab, 'water') : 0);
  const o2 = game.stock(l, 'o2') + (hab ? game.stock(hab, 'o2') : 0);
  setHtml(el, chip('power', `${pct}%`, `Batteries, ${net >= 0 ? 'charging' : 'draining'} at ${kw(Math.abs(net))}`, p.shortfall ? 'bad' : net < 0 ? 'down' : 'up') +
    chip('parts', String(game.stock(l, 'parts')), 'Parts at the lander', game.stock(l, 'parts') === 0 ? 'bad' : '') +
    chip('metal', String(game.stock(l, 'metal')), 'Metal, kg') +
    chip('ore', String(game.stock(l, 'ore')), 'Iron ore, kg') +
    chip('stone', String(game.stock(l, 'regolith')), 'Stone, kg') +
    chip('water', String(water), 'Water in the lander and the habitat, kg') +
    chip('o2', String(o2), 'Oxygen in the lander and the habitat, kg') +
    (game.state.crewLanded && hab ? chip('food', String(game.stock(hab, 'food')), 'Food in the habitat, kg') : ''));
}

// ---------- tabs ----------

const TABS = { plan: 'Plan', build: 'Build', colony: 'Colony', log: 'Evidence & log' } as const;
type TabId = keyof typeof TABS;
let tab: TabId = 'plan';
function renderTabs() {
  const on = game.inPrologue() && (tab === 'build' || tab === 'colony') ? 'plan' : tab;
  setHtml($('tabs'), (Object.keys(TABS) as TabId[])
    .filter((id) => !game.inPrologue() || id === 'plan' || id === 'log')
    .map((id) => `<button role="tab" id="tabbtn-${id}" data-act="tab" data-v="${id}" aria-selected="${id === on}" aria-controls="tab-${id}">${TABS[id]}</button>`).join(''));
  for (const id of Object.keys(TABS)) $(`tab-${id}`).hidden = id !== on;
}

// ---------- the robots' plan ----------

const FOCUS_TEXT: Record<Focus, { name: string; help: string }> = {
  balanced: { name: 'Balanced', help: 'A bit of everything. The robots are good engineers, but they hardly think about defence.' },
  industry: { name: 'Industry', help: 'A second printer and a second smelter: more parts, sooner.' },
  defence: { name: 'Defence', help: 'Turrets first. Choose it well before a landing.' },
  science: { name: 'Science', help: 'The research lab as soon as the first metal comes in.' },
};

function renderAuto() {
  const a = game.state.auto;
  const el = $('auto');
  el.hidden = game.inPrologue();
  if (el.hidden) return;
  if (!a.on) {
    setHtml(el, '<h3>The robots wait for you</h3><div class="muted">You decide every building, in the Build tab.</div><div class="actions"><button data-act="auto" data-v="1">Let the robots decide</button></div>');
    return;
  }
  // What they are putting up now, and what comes after it.
  const sites = game.state.buildings.filter((b) => !b.built && b.why);
  const pic = (k: BuildingKind) => `<img src="${thumbs.buildings[k]}" alt="" draggable="false" />`;
  const now = sites.slice(0, 3).map((b) => {
    const sp = BUILDINGS[b.kind];
    return `<div class="intent">${pic(b.kind)}<div><b>${esc(sp.name)}</b><p>${esc(b.why)}.</p>${pctBar(Math.max(b.progress / sp.buildTicks, 0.02))}</div><button data-act="cancel" data-id="${b.id}" title="The robots will not propose it again for a while" aria-label="No ${esc(sp.name.toLowerCase())} for now">No</button></div>`;
  }).join('');
  const n = a.next;
  const next = n && n.waiting ? `<div class="intent next">${pic(n.kind)}<div><b>Next: ${esc(BUILDINGS[n.kind].name.toLowerCase())}</b><p>${esc(n.why)}. Waiting for ${esc(n.waiting)}.</p></div></div>` : '';
  setHtml(el, `<h3>What the robots are doing</h3>${now || (next ? '' : '<div class="muted">Everything they wanted is built.</div>')}${next}
    <div class="focus" role="group" aria-label="What the robots favour">${FOCUSES.map((f) => `<button data-act="focus" data-v="${f}" class="${a.focus === f ? 'on' : ''}" aria-pressed="${a.focus === f}" title="${esc(FOCUS_TEXT[f].help)}">${FOCUS_TEXT[f].name}</button>`).join('')}</div>
    <div class="muted">${esc(FOCUS_TEXT[a.focus].help)}</div>
    <div class="actions"><button data-act="auto" data-v="0">Take over the building</button></div>`);
}

/** What lies under Mars: what is known, the clock, the three ways, and then how far the chosen one has come. */
function renderTruth() {
  const s = game.state;
  const t = s.truth;
  const el = $('truth');
  el.hidden = s.act < 3;
  if (el.hidden) return;
  const heard = t.openings.filter((o) => o.heard).length;
  const known = TRUTHS.slice(0, heard).map((x) => `<p>${esc(x)}</p>`).join('');
  const clock = t.hold
    ? `<div class="row"><span>It is done if the colony holds</span><span class="val">${solsLeft(t.hold)}</span></div>`
    : `<div class="row"><span>The pulse</span><span class="val">${Math.floor((t.wake * 100) / WAKE_MAX)}% · wakes in ${(game.wakesIn() / TICKS_PER_SOL).toFixed(1)} sol</span></div><div class="bar pulse"><div style="width:${Math.min(100, Math.floor((t.wake * 100) / WAKE_MAX))}%"></div></div>`;
  const spec = t.path ? PATHS[t.path] : null;
  const openings = t.openings.map((o) => {
    const c = nestCenter(o);
    const state = !o.heard
      ? o.work ? `listening, ${Math.floor((o.work * 100) / LISTEN_TICKS)}%` : 'nobody has listened yet'
      : !spec ? 'heard' : game.openingLacks(o) ? `${o.given} of ${spec.each} ${MATERIAL_NAMES[spec.material].toLowerCase()}` : 'done';
    return `<div class="row"><button class="link" data-act="goto" data-x="${c.x}" data-y="${c.y}">Opening to the ${game.dir(c.x, c.y)}</button><span class="val">${state}</span></div>`;
  }).join('');
  const line = (k: string, v: string) => `<div><dt>${k}</dt><dd>${esc(v)}.</dd></div>`;
  const paths = spec || heard < t.openings.length ? '' : PATH_IDS.map((p) => {
    const sp = PATHS[p];
    const why = game.canChoose(p);
    return `<div class="path" data-path="${p}"><h4>${esc(sp.name)}</h4><p class="ask">${esc(sp.goal)}.</p>
      <dl>${line('Takes', sp.cost)}${line('Changes', sp.rule)}${line('Behind it', FACTION_SPECS[sp.by].name)}${line('Against', FACTION_SPECS[sp.against].name)}</dl>
      <div class="actions"><button data-act="path" data-p="${p}" ${why ? 'disabled' : ''} title="${esc(why ?? '')}">Choose this</button>${why ? `<span class="muted">${esc(why)}.</span>` : ''}</div></div>`;
  }).join('');
  setHtml(el, `<h3>${spec ? esc(spec.name) : 'Under Mars'}</h3>${spec ? `<p class="ask">${esc(spec.goal)}.</p>` : known}${clock}${openings}
    ${spec ? `<div class="muted">${esc(spec.rule)}.</div>` : heard < t.openings.length ? '<div class="muted">Robots listen at each opening while no creature is near. The rover can listen too.</div>' : '<h3 style="margin-top:12px">What do we do?</h3><div class="muted">It is decided once.</div>'}${paths}`);
}

/** How far the colony is from keeping a promise, said before it is made. */
function offerNow(id: Project): string {
  if (id !== 'pantry') return '';
  const g = game.state.buildings.filter((b) => b.kind === 'greenhouse' && b.built).length;
  return `${game.promise(id, 0)!.have} kg on the shelves and ${g} greenhouse${g === 1 ? '' : 's'}. With two it can be done`;
}

/** What waits for an answer: everything needed to decide is on the card. Two rival projects stand side by side, and one goes ahead. */
function renderOffer() {
  const p = game.state.people;
  const el = $('offer');
  el.hidden = !p.offer;
  if (!p.offer) return;
  const { id, rival, until } = p.offer;
  const line = (k: string, v: string) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}.</dd></div>` : '');
  const option = (x: Project, other: Project | null) => {
    const sp = PROJECTS[x];
    const why = game.canAccept(x);
    const loses = other ? `${FACTION_SPECS[PROJECTS[other].by].name} lose trust in you` : `${FACTION_SPECS[sp.against].name}. A yes loses their trust, a no wins some of it`;
    return `<div class="option" data-project="${x}"><h3>${esc(FACTION_SPECS[sp.by].name)}: ${esc(sp.title.toLowerCase())}</h3><p class="ask">“${esc(sp.ask)}”</p>
      <dl>${line('Gives', sp.gain)}${line('Costs', sp.cost)}${line('Risk', sp.risk)}${line('Now', offerNow(x))}${line('Against', other && PROJECTS[other].by === 'company' ? 'The company loses trust in you' : loses)}</dl>
      <div class="actions"><button data-act="answer" data-p="${x}" data-v="1" ${why ? 'disabled' : ''} title="${esc(why ?? '')}">Go ahead</button>${why ? `<span class="muted">${esc(why)}</span>` : ''}</div></div>`;
  };
  setHtml(el, `${rival ? '<h3 class="either">Two proposals: only one can go ahead</h3>' : ''}${option(id, rival)}${rival ? option(rival, id) : ''}
    <div class="actions"><button data-act="answer" data-p="${id}" data-v="0">${rival ? 'Neither' : 'No'}</button><span class="muted">${solsLeft(until)} to answer</span></div>`);
}
const solsLeft = (tick: number) => `${(Math.max(0, tick - game.state.tick) / TICKS_PER_SOL).toFixed(1)} sol`;

/** The four groups: what they want, how much they trust the player and what that changes, and the projects under way. */
function renderPeople() {
  const s = game.state;
  const el = $('people');
  el.hidden = s.act < 2;
  if (el.hidden) return;
  const p = s.people;
  const rows = FACTIONS.map((f) => {
    const sp = FACTION_SPECS[f];
    const st = p.stance[f];
    const word = st < 0 ? 'refusing' : st > 0 ? 'with you' : p.trust[f] < TRUST_START ? 'uneasy' : 'waiting to see';
    const effect = st < 0 ? sp.low : st > 0 ? sp.high : sp.wants;
    return `<div class="faction ${st < 0 ? 'low' : st > 0 ? 'high' : ''}" data-f="${f}"><b>${esc(sp.name)}</b><span class="val">${word} · ${p.trust[f]}</span>${pctBar(p.trust[f] / 100)}<p>${esc(effect)}.</p></div>`;
  }).join('');
  const running = p.running.map((r) => {
    const goal = game.promise(r.id, r.from);
    return `<div class="row"><span>${esc(PROJECTS[r.id].title)}</span><span class="val">${goal ? `${Math.min(goal.have, goal.need)} of ${goal.need} · ` : ''}${solsLeft(r.end)} left</span></div>`;
  }).join('');
  setHtml(el, `<h3>The people</h3>${rows}${running ? `<h3 style="margin-top:10px">Agreed projects</h3>${running}` : ''}`);
}

/** Signs of ice and iron found so far, and what the cores said. */
function renderSigns() {
  const s = game.state;
  const el = $('signs');
  const seen = s.prospects.filter((p) => p.seen);
  el.hidden = !seen.length;
  if (el.hidden) return;
  const from = game.inPrologue() && s.rover ? { x: s.rover.x / TILE, y: s.rover.y / TILE } : { x: game.cx, y: game.cy };
  const row = (p: (typeof seen)[number]) => {
    const name = p.sign === 'frost' ? 'Frost' : 'Dark patch';
    const where = `${game.dir(p.tx * TILE + 50, p.ty * TILE + 50)} · ${tileDist(p.tx, p.ty, Math.round(from.x), Math.round(from.y))} tiles`;
    const bench = s.prospects.filter((x) => x.status === 'bench');
    const state = p.status === 'new' ? (p.first ? 'a robot will go first' : 'not sampled')
      : p.status === 'robot' ? 'core on its way' : p.status === 'rover' ? 'core in the rover'
      : p.status === 'bench' ? (bench[0] === p ? `analysing, ${Math.floor((p.work * 100) / ASSAY_TICKS)}%` : 'waiting for the bench')
      : p.deposit < 0 ? 'nothing there' : p.sign === 'frost' ? 'water ice' : 'iron ore';
    const cls = p.status !== 'done' ? 'open' : p.deposit < 0 ? 'empty' : 'real';
    const act = p.status !== 'new' || p.first ? '' : game.inPrologue()
      ? `<button data-act="gosign" data-id="${p.id}" aria-label="Send the rover to the ${name.toLowerCase()} to the ${where}">Go</button>`
      : `<button data-act="sample" data-id="${p.id}" aria-label="Sample the ${name.toLowerCase()} to the ${where}">Sample</button>`;
    return `<div class="sign ${p.sign} ${cls}"><i aria-hidden="true"></i><span><b>${name}</b> ${where}<br /><span class="muted">${state}</span></span>${act}</div>`;
  };
  const rank = { bench: 0, rover: 1, robot: 1, new: 2, done: 3 } as const;
  const open = seen.filter((p) => p.status !== 'done').sort((a, b) => rank[a.status] - rank[b.status] || a.id - b.id);
  // Settled ones shrink to a count: the map shows where they are.
  const done = seen.filter((p) => p.status === 'done');
  const real = (sign: string) => done.filter((p) => p.sign === sign && p.deposit >= 0).length;
  const sum = done.length ? `<div class="signsum">Proved so far: <b>${real('frost')}</b> ice · <b>${real('rust')}</b> iron · <b>${done.filter((p) => p.deposit < 0).length}</b> with nothing</div>` : '';
  setHtml(el, `<h3>Signs in the ground</h3><div class="muted">${game.inPrologue() ? 'Park the rover on a sign to drill a core. The lander analyses it.' : 'Only a core, analysed at the lander, tells ice and iron from nothing.'}</div>${sum}${open.map(row).join('')}`);
}

/** Operations panel: every operation with its number, title and status; active ones list their missions. */
function renderObjectives() {
  const ops = operations(game);
  const cur = currentObjective(game);
  view.objective = cur?.mission.id ?? null;
  const statusWord = { locked: 'locked', active: 'active', done: 'done' } as const;
  // Finished operations shrink to one line; locked ones to their names.
  const doneOps = ops.filter((o) => o.status === 'done');
  const html = ops.filter((o) => o.status !== 'done').map((op) => {
    const head = `<div class="op-head"><span class="op-num">${op.id}</span> ${esc(op.title)} <span class="op-status">${op.status === 'done' ? '✓ ' : ''}${statusWord[op.status]}</span></div>`;
    if (op.status === 'locked') {
      return `<div class="op locked">${head}${op.lockedHint ? `<div class="op-lock">${esc(op.lockedHint)}</div>` : ''}</div>`;
    }
    const missions = op.missions.map((m) => {
      const isCur = cur?.mission.id === m.id;
      return `<div class="obj ${m.done ? 'done' : isCur ? 'current' : ''}">${m.done ? '✓' : isCur ? '▸' : '·'} ${esc(m.text)}</div>` +
        (isCur ? `<div class="hint">${esc(m.hint)}</div>` : '');
    }).join('');
    return `<div class="op active">${head}${missions}</div>`;
  }).join('');
  setHtml($('objectives'), `<h3>Operations</h3>${html}${doneOps.length ? `<div class="op done"><div class="op-head">✓ ${doneOps.map((o) => `<span class="op-num">${o.id}</span> ${esc(o.title)}`).join(' · ')}</div></div>` : ''}`);
  // The current mission, always in sight at the top of the map.
  const goal = $('goal');
  goal.hidden = !cur;
  if (cur) setHtml(goal, `<span class="goal-text">${esc(cur.mission.text)}</span>`);
}

/** Prologue: the build menu's place is taken by the landing controls. */
function renderLanding() {
  const s = game.state;
  const best = s.tick % 5 === 0 || speed === 0 ? game.bestSite() : lastBest;
  lastBest = best;
  const busy = s.descent > 0;
  const VERDICT = { good: '✓ Fit to land', uneven: '✕ Uneven ground', burrow: '✕ Burrow nearby', far: '✕ Too far from the mountain' } as const;
  const v = s.rover!;
  const sites = s.candidates.map((c, i) => {
    const d = Math.round(Math.hypot(v.x / TILE - c.tx - 1, v.y / TILE - c.ty - 1));
    return `<div class="row site ${c.verdict ?? 'new'}"><b>${esc(c.name)}</b><span class="val">${c.verdict ? VERDICT[c.verdict] : `Not inspected · ${d} tiles`}</span>` +
      (!c.verdict ? `<button data-act="gosite" data-i="${i}" ${busy ? 'disabled' : ''} aria-label="Send the rover to site ${esc(c.name)}">Go</button>`
        : c.verdict === 'good' ? `<button data-act="landsite" data-i="${i}" ${busy ? 'disabled' : ''} aria-label="Land the ship at site ${esc(c.name)}">Land here</button>` : '') + '</div>';
  }).join('');
  setHtml($('landing'), `<h3>Sites picked by Mission Control</h3>${sites}
    <h3 style="margin-top:10px">Landing site</h3>
    <div class="muted">The cargo ship needs a flat 4×4 area you have surveyed, close to the mountain and far from any burrow. Your base grows around it.</div>
    <div class="actions">
      <button data-act="siting" class="${view.siting ? 'on' : ''}" ${busy ? 'disabled' : ''}>Choose landing site</button>
      <button data-act="autosite" ${busy || !best ? 'disabled' : ''} title="Lands on the best site surveyed so far">Let the computer choose</button>
      <button data-act="skiprover" ${busy ? 'disabled' : ''} title="Restart this map with the ship already down in its centre">Skip the rover</button>
    </div>
    <div class="muted sitehint">${busy ? 'Touchdown in a moment.' : best ? '✓ You have surveyed at least one good site. Choosing shows them in green.' : 'No good site surveyed yet.'}</div>`);
}
let lastBest: { tx: number; ty: number } | null = null;

function renderBuild() {
  $('landing').hidden = !game.inPrologue();
  if (game.inPrologue()) { setHtml($('build'), ''); return renderLanding(); }
  const l = game.lander();
  const parts = l ? game.stock(l, 'parts') : 0;
  const act = game.state.act;
  setHtml($('build'), `<h3>Build <span class="muted">· ${parts} parts at the lander · right-click or Esc cancels</span></h3>${game.state.auto.on ? '<div class="muted">The robots are already building what they think is needed. Anything you place here counts as part of it.</div>' : ''}<div class="buildgrid">` +
    BUILDABLE.map((k) => {
      const sp = BUILDINGS[k];
      // Act 2 buildings stay listed (so the player sees what is coming) but cannot be picked yet.
      const locked = (sp.act ?? 1) > act;
      const title = locked ? `Act 2: ${sp.help}` : sp.help;
      return `<button data-act="place" data-k="${k}" class="${view.placing === k ? 'on' : ''}${locked ? ' locked' : ''}" title="${esc(title)}" ${locked ? 'disabled' : ''}><img src="${thumbs.buildings[k]}" alt="" draggable="false" /><kbd>${sp.key.toUpperCase()}</kbd> <span class="bname">${esc(sp.name)}</span><small>${locked ? 'Act 2 · ' : ''}${sp.parts ? `${sp.parts} parts${sp.stone ? ` · ${sp.stone} kg stone` : ''}` : 'No parts · drag a line'}${sp.power ? ' · ' + (sp.power / 1000).toFixed(1) + ' kW' : ''}</small></button>`;
    }).join('') + '</div>');
}

function inventory(acc: (m: Material) => number): string {
  const rows = (['parts', 'metal', 'ore', 'regolith', 'ice', 'water', 'o2', 'h2', 'co2', 'ch4', 'food', 'module', 'specimen', 'core'] as Material[])
    .filter((m) => acc(m) > 0)
    .map((m) => `<span>${MATERIAL_NAMES[m]}</span><span>${acc(m)}${unit(m)}</span>`);
  return rows.length ? `<div class="kv">${rows.join('')}</div>` : '<div class="muted">Empty</div>';
}

function renderSelection() {
  const sel = view.selected;
  const el = $('selection');
  el.hidden = !sel && !game.inPrologue();
  if (sel?.k === 'v' || game.inPrologue()) {
    const v = game.state.rover;
    if (!v) { view.selected = null; return renderSelection(); }
    setHtml(el, `<h3>Rover</h3><div class="row"><span class="label">Doing</span><span class="val">${v.to ? 'Driving' : 'Parked'}</span></div>
      <div class="actions"><button data-act="chase" class="${view.chase ? 'on' : ''}" aria-pressed="${!!view.chase}">Rover view <kbd>V</kbd></button></div>
      <div class="muted">Arrow keys or WASD steer it in the rover view. Or click the ground to send it there; it surveys everything within 5 tiles on the way. It cannot climb the mountain.${game.inPrologue() ? '' : ' It stays with the colony as a scout car: the aliens ignore it.'}</div>`);
    return;
  }
  if (!sel) {
    setHtml(el, `<h3>Nothing selected</h3><div class="muted">Click a building or robot. Keys: <kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd>, <kbd>E</kbd>, <kbd>B</kbd> build (Act 2 adds <kbd>C</kbd> <kbd>G</kbd> <kbd>R</kbd> <kbd>P</kbd> <kbd>K</kbd> <kbd>O</kbd>), <kbd>Space</kbd> pause, <kbd>Tab</kbd> next robot, <kbd>F</kbd> focus selection, <kbd>Home</kbd> lander.</div>`);
    return;
  }
  if (sel.k === 'b') {
    const b = game.building(sel.id);
    if (!b) { view.selected = null; return renderSelection(); }
    const sp = BUILDINGS[b.kind];
    let html = `<h3>${esc(sp.name)}</h3><div class="muted">${esc(sp.help)}</div>${b.why ? `<div class="hint">The robots chose it: ${esc(b.why.charAt(0).toLowerCase() + b.why.slice(1))}.</div>` : ''}`;
    html += `<div class="row"><span class="label">Integrity</span>${pctBar(b.hp / sp.hp)}<span class="val">${b.hp}/${sp.hp}</span></div>`;
    if (!b.built) {
      if (sp.parts) html += `<div class="row"><span class="label">Parts</span>${pctBar(b.partsDelivered / sp.parts)}<span class="val">${b.partsDelivered}/${sp.parts}</span></div>`;
      if (sp.stone) html += `<div class="row"><span class="label">Stone</span>${pctBar(1 - game.siteLacks(b, 'regolith') / sp.stone)}<span class="val">${sp.stone - game.siteLacks(b, 'regolith')}/${sp.stone} kg</span></div>`;
      html += `<div class="row"><span class="label">Assembly</span>${pctBar(b.progress / sp.buildTicks)}<span class="val">${Math.floor((b.progress * 100) / sp.buildTicks)}%</span></div>`;
      html += `<div class="actions"><button data-act="cancel" data-id="${b.id}">${sp.parts ? 'Cancel site (parts back to lander)' : 'Cancel'}</button></div>`;
    } else if (b.kind === 'berm') {
      html += `<div class="actions"><button data-act="cancel" data-id="${b.id}">Level it</button></div>`;
    } else {
      if (sp.power) html += `<div class="row"><span class="label">Power</span><span class="val">${b.enabled ? (b.powered ? 'On' : 'Waiting for power or input') : 'Switched off'}</span></div>`;
      if (sp.storage) html += `<div class="row"><span class="label">Stored</span>${pctBar(game.stock(b, 'J') / sp.storage)}<span class="val">${mj(game.stock(b, 'J'))}</span></div>`;
      if (sp.recipe) html += `<div class="row"><span class="label">Batch</span>${pctBar(b.work / sp.recipe.ticks)}</div>`;
      if (b.kind === 'co2capture') html += `<div class="row"><span class="label">Cycle</span>${pctBar(b.work / CO2_CAPTURE_TICKS)}</div>`;
      if (b.kind === 'fueldepot') {
        const kg = DEPOT_CAPACITY_KG - game.depotRoom(b);
        html += `<div class="row"><span class="label">Tanks</span>${pctBar(kg / DEPOT_CAPACITY_KG)}<span class="val">${kg}/${DEPOT_CAPACITY_KG} kg</span></div>`;
      }
      if (b.kind === 'outpost') {
        const n = game.stock(b, 'parts');
        const what = game.depositAt(b.tx, b.ty);
        html += `<div class="row"><span class="label">Supplies</span>${pctBar(n / OUTPOST_LOW)}<span class="val">${n} part${n === 1 ? '' : 's'} · ${((n * OUTPOST_UPKEEP) / TICKS_PER_SOL).toFixed(1)} sols</span></div>`;
        html += `<div class="row"><span class="label">Battery</span>${pctBar(game.stock(b, 'J') / OUTPOST_STORAGE_J)}<span class="val">${mj(game.stock(b, 'J'))}</span></div>`;
        html += `<div class="row"><span class="label">Drill</span><span class="val">${!n ? 'Stopped: no supplies' : b.powered ? `Digging ${what ? MATERIAL_NAMES[what].toLowerCase() : 'nothing'}` : 'Waiting for power or room'}</span></div>`;
      }
      if (b.kind === 'habitat') {
        const cr = game.state.crew;
        html += `<div class="row"><span class="label">Colonists</span><span class="val">${cr.colonists} in ${game.habitats().length} habitat${game.habitats().length === 1 ? '' : 's'} (room for ${game.habitatCapacity()}) · health ${cr.health}%</span></div>`;
      }
      if (b.kind === 'lab') {
        html += `<div class="row"><span class="label">Analysis</span>${pctBar(b.work / LAB_TICKS)}<span class="val">${LAB_POINTS} pts / specimen</span></div>`;
        html += `<div class="muted">Research points: <b>${game.state.research.points}</b>. Spend them in the Research section of the colony panel.</div>`;
      }
      html += inventory((m) => (m === 'J' ? 0 : game.stock(b, m)));
      if (b.kind === 'robotbay') {
        html += `<div class="row"><span class="label">Queue</span><span class="val">${b.queue} robot${b.queue === 1 ? '' : 's'} · parts ${game.stock(b, 'parts')}/${ROBOT_BAY_PARTS}</span></div>`;
        html += `<div class="actions"><button data-act="queue" data-id="${b.id}" ${b.queue >= 5 ? 'disabled' : ''}>+ Robot (${ROBOT_BAY_PARTS} parts)</button></div>`;
      }
      if (b.kind !== 'lander') html += `<div class="actions"><button data-act="toggle" data-id="${b.id}">${b.enabled ? 'Switch off' : 'Switch on'}</button><button data-act="cancel" data-id="${b.id}" title="Takes the building down; half its parts and what it holds go back to the lander">Dismantle (+${game.dismantleParts(b)} parts)</button></div>`;
    }
    setHtml(el, html);
    return;
  }
  const r = game.robot(sel.id);
  if (!r) { view.selected = null; return renderSelection(); }
  const l = game.lander();
  const modules = l ? game.stock(l, 'module') : 0;
  let html = `<h3>Robot #${r.id}${r.armed ? ' · armed' : ''}</h3>`;
  html += `<div class="row"><span class="label">Battery</span>${pctBar(game.battery(r) / ROBOT_BATTERY)}<span class="val">${game.batteryPct(r)}%</span></div>`;
  html += `<div class="row"><span class="label">Integrity</span>${pctBar(r.hp / 80)}<span class="val">${r.hp}/80</span></div>`;
  html += `<div class="row"><span class="label">Doing</span><span class="val">${esc(taskText(game, r))}</span></div>`;
  const c = game.carrying(r);
  if (c) html += `<div class="row"><span class="label">Carrying</span><span class="val">${c.q}${unit(c.m)} ${MATERIAL_NAMES[c.m].toLowerCase()}</span></div>`;
  html += `<h3 style="margin-top:10px">Upgrades <span class="muted">· ${r.tools.length}/${MAX_TOOLS} fitted</span></h3><div class="tools">` + TOOL_IDS.map((t: Tool) => {
    const sp = TOOLS[t];
    const has = r.tools.includes(t);
    const coming = r.fitPending === t || (r.task?.type === 'fit' && r.task.tool === t);
    const why = coming ? 'On its way to the lander' : game.canFit(r, t);
    return `<button data-act="fit" data-id="${r.id}" data-t="${t}" class="${has ? 'has' : ''}" ${why ? 'disabled' : ''} title="${esc(has ? sp.help : why ? `${sp.help} (${why})` : sp.help)}"><img src="${thumbs.robots[t]}" alt="" draggable="false" /><span class="bname">${has ? '✓ ' : ''}${esc(sp.name)}</span><small>${has ? 'Fitted' : coming ? 'On its way' : `${sp.parts} parts`}</small></button>`;
  }).join('') + '</div><div class="muted">All robots are alike and help with every job by priority; an upgrade makes one good at some.</div>';
  if (!r.armed) html += `<div class="actions"><button data-act="arm" data-id="${r.id}" ${game.canArm() || r.armPending ? 'disabled' : ''} title="${esc(game.canArm() ?? '')}">Fit weapon module (${modules} available)</button></div>`;
  else html += attackControls(r);
  setHtml(el, html);
}

/** Attack / Recall for an armed robot: one button per discovered, standing burrow, nearest first. */
function attackControls(r: Robot): string {
  const nests = game.state.nests
    .filter((n) => n.discovered && n.hp > 0)
    .map((n) => ({ n, c: nestCenter(n) }))
    .map((o) => ({ ...o, d: Math.round(Math.hypot(o.c.x - r.x, o.c.y - r.y) / TILE) }))
    .sort((a, b) => a.d - b.d || a.n.id - b.n.id);
  const attacking = r.task?.type === 'attack' ? r.task.nest : 0;
  let html = '<h3 style="margin-top:10px">Attack a burrow</h3>';
  if (!nests.length) html += '<div class="muted">No standing burrow known. Scouts find them.</div>';
  else {
    html += '<div class="muted">The robot walks to the burrow and fires from 4 tiles. The burrow sends defenders, its hostility climbs, and destroying it enrages every other burrow.</div><div class="actions">';
    html += nests.map(({ n, c, d }) => {
      const on = attacking === n.id;
      return `<button data-act="attack" data-id="${r.id}" data-n="${n.id}" class="${on ? 'on' : ''}" ${on ? 'disabled' : ''}>${on ? 'Attacking' : 'Attack'} ${game.dir(c.x, c.y)} burrow · ${d} tiles · ${n.hp}/${NEST_HP} HP</button>`;
    }).join('');
    html += '</div>';
  }
  html += `<div class="actions"><button data-act="recall" data-id="${r.id}" ${r.task?.type === 'return' ? 'disabled' : ''}>Recall to the lander</button></div>`;
  return html;
}

/** Research section of the colony panel: points, and each upgrade with cost and status. */
function renderResearch() {
  let el = document.getElementById('colony-research');
  if (!el) {
    el = document.createElement('div');
    el.id = 'colony-research';
    $('colony').appendChild(el);
  }
  const s = game.state;
  const rows = UPGRADE_ORDER.map((u: Upgrade) => {
    const sp = UPGRADES[u];
    const done = game.hasUpgrade(u);
    const why = game.canResearch(u);
    const status = done ? '✓ done' : why ?? 'ready';
    return `<div class="row research"><button data-act="research" data-u="${u}" ${done || why ? 'disabled' : ''} title="${esc(sp.help)}">${done ? '✓ ' : ''}${esc(sp.name)} · ${sp.cost}</button><span class="val muted">${esc(done ? sp.help : status)}</span></div>`;
  }).join('');
  setHtml(el, `<h3 style="margin-top:10px">Research <span class="muted">· ${s.research.points} points · ${s.stats.specimens} specimens analysed · ${s.drops.length} on the ground</span></h3>${rows}`);
}

function renderColony() {
  const s = game.state;
  const p = game.power;
  const l = game.lander();
  const hab = game.habitatStatus();
  const pri = (c: JobCategory) => `<span class="pri"><button data-act="pri" data-c="${c}" data-v="${s.priorities[c] - 1}">−</button><b style="width:14px;text-align:center">${s.priorities[c]}</b><button data-act="pri" data-c="${c}" data-v="${s.priorities[c] + 1}">+</button></span>`;
  const modes = (['auto', 'regolith', 'ore', 'ice'] as const).map((m) => `<button data-act="miner" data-v="${m}" class="${s.minerMode === m ? 'on' : ''}">${m === 'regolith' ? 'stone' : m}</button>`).join('');
  // Three blocks, so the priority buttons are not rebuilt when only power figures change.
  setHtml($('colony-power'), `<h3>Power</h3>
    <div class="row"><span class="label">Solar</span><span class="val">${kw(p.generatedJ)}</span><span class="label">Demand</span><span class="val">${kw(p.demandJ)}</span></div>
    <div class="row"><span class="label">Batteries</span>${pctBar(p.capacityJ ? p.storedJ / p.capacityJ : 0)}<span class="val">${mj(p.storedJ)} / ${mj(p.capacityJ)}</span></div>
    ${p.shortfall ? '<div class="row" style="color:var(--bad)">⚠ Power shortfall: low-priority loads are shed (factories below 50% battery, chargers below 25%).</div>' : ''}`);
  setHtml($('colony-jobs'), `    <h3 style="margin-top:10px">Job priorities <span class="muted">· 0 = off, 5 = first</span></h3>
    ${JOB_CATEGORIES.map((c) => `<div class="row"><span class="label">${c[0].toUpperCase() + c.slice(1)}</span>${pri(c)}</div>`).join('')}
    <div class="row"><span class="label">Miners dig</span><span class="pri">${modes}</span></div>`);
  // Act 2: life support for everyone, and the fuel chain against the second ship's reserve.
  const habB = game.habitat();
  const act2Rows = s.act >= 2
    ? `<span>Crew</span><span id="stock-crew">${s.crew.colonists} colonists · room for ${game.habitatCapacity()} (${HABITAT_CAPACITY} per habitat) · health ${s.crew.health}%</span>
    <span>Food</span><span id="stock-food">${habB ? game.stock(habB, 'food') : 0} kg in the habitat · ${game.stockOf('greenhouse', 'food')} kg in greenhouses</span>
    <span>CO2</span><span id="stock-co2">${game.stockOf('co2capture', 'co2') + game.stockOf('greenhouse', 'co2') + game.stockOf('sabatier', 'co2')} kg (capture, greenhouses, reactors)</span>
    <span>Depots</span><span id="stock-depots">methane ${game.stockOf('fueldepot', 'ch4')}/${RESERVE_CH4_KG} kg · oxygen ${game.stockOf('fueldepot', 'o2')}/${RESERVE_O2_KG} kg</span>`
    : '';
  setHtml($('colony-stocks'), `    <h3 style="margin-top:10px">Stocks</h3>
    <div class="kv"><span>Lander</span><span>${l ? (['parts', 'metal', 'ore', 'regolith', 'ice', 'water', 'o2', 'h2', 'module'] as Material[]).map((m) => `${MATERIAL_NAMES[m].toLowerCase()} ${game.stock(l, m)}${unit(m)}`).join(' · ') : 'destroyed'}</span>
    <span>Habitat</span><span>${hab.built ? (s.act >= 2 && habB
      ? `water ${hab.water} kg · oxygen ${hab.o2} kg · food ${game.stock(habB, 'food')} kg · ${hab.powered ? 'powered' : 'no power'}`
      : `water ${hab.water}/${HABITAT_WATER_KG} kg · oxygen ${hab.o2}/${HABITAT_O2_KG} kg · ${hab.powered ? 'powered' : 'no power'}`) : 'not built'}</span>
    ${act2Rows}
    <span>Killed</span><span>${s.stats.aliensKilled} aliens</span></div>`);
  renderResearch();
}

/** Robots as a strip of hexagons over the map: picture, battery, and a badge when something is off. */
function renderRobots() {
  const v = game.state.rover;
  const rover = v
    ? [`<button class="hex ${view.selected?.k === 'v' ? 'sel' : ''}" data-act="selrover" aria-pressed="${view.selected?.k === 'v'}" aria-label="Rover: ${v.to ? 'driving' : 'parked'}" title="Rover"><img src="${thumbs.robots.rover}" alt="" draggable="false" /><span class="hex-val">${v.to ? 'Driving' : 'Rover'}</span></button>`]
    : [];
  setHtml($('robots'), rover.concat(game.state.robots.map((r) => {
    const sel = view.selected?.k === 'r' && view.selected.id === r.id;
    const pct = game.batteryPct(r);
    const level = r.dead || r.down || pct < 25 ? 'low' : pct < 50 ? 'mid' : '';
    const badge = r.held ? '∿' : r.down ? '✖' : r.dead ? '!' : r.charging ? '⚡' : r.armed ? '⚔' : '';
    const name = `Robot #${r.id}${r.tools.length ? ` (${r.tools.map((t) => TOOLS[t].name.toLowerCase()).join(', ')})` : ''}`;
    const label = `${name}${r.armed ? ', armed' : ''}: ${taskText(game, r)}. Battery ${pct}%`;
    return `<button class="hex ${sel ? 'sel' : ''}" data-act="selrobot" data-id="${r.id}" aria-pressed="${sel}" aria-label="${esc(label)}" title="${esc(label)}">` +
      `<img src="${thumbs.robots[r.tools[0] ?? 'bare']}" alt="" draggable="false" />` +
      `<span class="hex-val ${level}">${pct}%</span></button>${badge ? `<span class="hex-badge" aria-hidden="true">${badge}</span>` : ''}`;
  })).map((x) => `<span class="hexcell">${x}</span>`).join(''));
}

function renderJournal() {
  const clues = journal(game);
  $('journal').hidden = !clues.length;
  setHtml($('journal'), `<h3>What we know</h3>${clues.map((c) => `<div class="clue${c.open ? ' open' : ''}"><b>${esc(c.title)}</b><p>${esc(c.text)}</p></div>`).join('')}`);
}

function renderLog() {
  const items = game.log.slice(-14).reverse();
  const icon: Record<GameEvent['kind'], string> = { info: '·', good: '✓', warn: '!', bad: '✖' };
  setHtml($('log'), '<h3>Event log</h3>' + items.map((e) => `<div class="entry ${e.kind}"><span class="ico">${icon[e.kind]}</span>[${(e.tick / TICKS_PER_SOL).toFixed(2)}] ${esc(e.text)}</div>`).join(''));
}

/** Title of each ending, reached on purpose or not. */
const ENDING_TITLES: Record<Ending, [string, string]> = {
  conquest: ['Conquest', 'Conquest'],
  coexistence: ['Coexistence', 'Coexistence'],
  awakening: ['The awakening', 'It woke alone'],
  extinction: ['Extinction', 'Extinction'],
};
/** Where the four groups stood when it ended. */
function epilogue(): string {
  const s = game.state;
  if (!s.truth.path) return '';
  const say = FACTIONS.filter((f) => s.people.stance[f] !== 0).map((f) => `${FACTION_SPECS[f].name} ${s.people.stance[f] > 0 ? 'stood with you' : 'had turned against you'}`);
  const left = game.liveNests().length;
  return `<p>${esc(`You chose "${PATHS[s.truth.path].name}". ${say.length ? `${say.join('. ')}. ` : ''}${left ? `${left} burrow${left > 1 ? 's' : ''} still standing` : 'No burrow left standing'}.`)}</p>`;
}

function renderOverlay() {
  const s = game.state;
  const o = $('overlay');
  if (!s.outcome) { o.hidden = true; return; }
  if (!o.hidden) return;
  o.hidden = false;
  o.innerHTML = `<div class="card"><h2 class="${s.outcome}" data-ending="${s.ending ?? ''}">${s.ending ? ENDING_TITLES[s.ending][s.outcome === 'won' ? 0 : 1] : 'Mission failed'}</h2>
    <p>${esc(s.outcomeReason)}</p>${epilogue()}
    <p>Sol ${(s.tick / TICKS_PER_SOL).toFixed(2)} · ${s.stats.aliensKilled} aliens stopped · ${s.robots.length} robots left</p>
    <div class="actions" style="justify-content:center">${s.outcome === 'lost' && readOpt(AUTOSAVE_SLOT) ? '<button data-act="loadauto">Load autosave</button>' : ''}<button data-act="retry">Retry this seed</button><button data-act="new">New map</button></div></div>`;
}

function renderPanels() {
  document.body.dataset.stage = String(game.state.act); // the stylesheet hides colony panels until there is a colony
  renderTabs();
  renderTop();
  renderAuto();
  renderSigns();
  renderObjectives();
  renderBuild();
  renderSelection();
  renderColony();
  renderOffer();
  renderTruth();
  renderPeople();
  renderRobots();
  renderJournal();
  renderLog();
  renderOverlay();
  updateTooltip();
}

// ---------- threat toast and options ----------

const OPT_AUTOPAUSE = 'mars.autopause';
const OPT_UISCALE = 'mars.uiscale';
const autopauseBox = $('opt-autopause') as HTMLInputElement;
const uiScaleSel = $('opt-uiscale') as HTMLSelectElement;

function readOpt(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function writeOpt(k: string, v: string) {
  try { localStorage.setItem(k, v); } catch { /* storage disabled: keep the in-memory value */ }
}

autopauseBox.checked = readOpt(OPT_AUTOPAUSE) === '1';
autopauseBox.addEventListener('change', () => {
  writeOpt(OPT_AUTOPAUSE, autopauseBox.checked ? '1' : '0');
  autopauseBox.blur(); // give the keyboard back to the game
});

function applyUiScale(v: string) {
  const scale = v === 'small' || v === 'large' ? v : 'normal';
  document.body.dataset.ui = scale;
  uiScaleSel.value = scale;
}
applyUiScale(readOpt(OPT_UISCALE) ?? 'normal');
uiScaleSel.addEventListener('change', () => {
  applyUiScale(uiScaleSel.value);
  writeOpt(OPT_UISCALE, uiScaleSel.value);
  uiScaleSel.blur();
});

let toastTimer = 0;
function showToast(e: GameEvent) {
  const t = $('toast');
  t.innerHTML = `<span class="toast-ico" aria-hidden="true">⚠</span><span class="toast-text">${esc(e.text)}</span>
    <button data-act="jump">Jump to</button><button data-act="toast-close" aria-label="Dismiss">✕</button>`;
  t.hidden = false;
  // Restart the slide-in animation.
  t.classList.remove('pop');
  void t.offsetWidth;
  t.classList.add('pop');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { if (speed !== 0) hideToast(); }, 12000);
}
function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
}
function jumpToAliens() {
  const c = alienCentroid(game);
  if (c) lookAt(c.x, c.y);
}

// ---------- tooltip ----------

let mouse: { clientX: number; clientY: number } | null = null;
function updateTooltip() {
  const tip = $('tooltip');
  if (!mouse || drag?.moved) { tip.hidden = true; return; }
  const p = mapPos(mouse);
  const html = view.siting && view.hover ? siteHtml(game, view.hover.tx, view.hover.ty) : tooltipHtml(game, p.x, p.y);
  if (!html) { tip.hidden = true; return; }
  setHtml(tip, html);
  tip.hidden = false;
  const wrap = $('mapwrap').getBoundingClientRect();
  let left = mouse.clientX - wrap.left + 14;
  let top = mouse.clientY - wrap.top + 16;
  if (left + tip.offsetWidth > wrap.width - 4) left = mouse.clientX - wrap.left - tip.offsetWidth - 10;
  if (top + tip.offsetHeight > wrap.height - 4) top = mouse.clientY - wrap.top - tip.offsetHeight - 10;
  tip.style.left = `${Math.max(4, left)}px`;
  tip.style.top = `${Math.max(4, top)}px`;
}

// ---------- input ----------

/** Mouse position in map pixels (16 per tile), through the camera. Off the ground it is a point outside the map. */
function mapPos(ev: { clientX: number; clientY: number }): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return scene.mapAt(view, ev.clientX - r.left, ev.clientY - r.top) ?? { x: -1, y: -1 };
}

function tileAt(ev: MouseEvent): { tx: number; ty: number } {
  const p = mapPos(ev);
  return { tx: Math.floor(p.x / PX), ty: Math.floor(p.y / PX) };
}

function pickAt(ev: MouseEvent): View['selected'] {
  const p = mapPos(ev);
  const x = (p.x * 100) / PX;
  const y = (p.y * 100) / PX;
  let best: Robot | undefined;
  let bd = PICK_R * PICK_R;
  for (const rb of game.state.robots) {
    const d = (rb.x - x) ** 2 + (rb.y - y) ** 2;
    if (d < bd) { bd = d; best = rb; }
  }
  if (best) return { k: 'r', id: best.id };
  const v = game.state.rover;
  if (v && (v.x - x) ** 2 + (v.y - y) ** 2 < PICK_R * PICK_R) return { k: 'v', id: 0 };
  const t = tileAt(ev);
  const b: Building | undefined = game.occupied(t.tx, t.ty);
  return b ? { k: 'b', id: b.id } : null;
}

// Left button: click to place or select; drag to pan. Wheel: zoom at the cursor.
let drag: { x: number; y: number; camX: number; camY: number; yaw: number; moved: boolean } | null = null;

canvas.addEventListener('mousemove', (ev) => {
  const t = tileAt(ev);
  view.hover = t.tx >= 0 && t.ty >= 0 && t.tx < MAP_W && t.ty < MAP_H ? t : null;
  if (drag && !view.lineFrom) {
    const r = canvas.getBoundingClientRect();
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
    if (drag.moved && chasing(view)) view.yaw = drag.yaw + dx * 0.005; // look around
    else if (drag.moved) {
      // Keep the ground that was grabbed under the cursor: compare both points through the camera as it was then.
      view.camX = drag.camX;
      view.camY = drag.camY;
      const from = scene.mapAt(view, drag.x - r.left, drag.y - r.top);
      const to = scene.mapAt(view, ev.clientX - r.left, ev.clientY - r.top);
      if (from && to) {
        view.camX -= to.x - from.x;
        view.camY -= to.y - from.y;
      }
      clampCamera(view);
    }
  }
  mouse = { clientX: ev.clientX, clientY: ev.clientY };
  updateTooltip();
});
canvas.addEventListener('mouseleave', () => {
  view.hover = null;
  view.lineFrom = null;
  drag = null;
  mouse = null;
  updateTooltip();
});
canvas.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  view.placing = null;
  view.siting = false;
  view.lineFrom = null;
  renderPanels();
});
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  if (chasing(view)) { view.chaseDist = Math.max(2.6, Math.min(9, view.chaseDist * (ev.deltaY < 0 ? 1 / 1.12 : 1.12))); return; }
  const before = mapPos(ev);
  view.zoom *= ev.deltaY < 0 ? 1.15 : 1 / 1.15;
  clampCamera(view);
  const after = mapPos(ev);
  view.camX += before.x - after.x;
  view.camY += before.y - after.y;
  clampCamera(view);
}, { passive: false });
// A berm line keeps going when the drag crosses the minimap, a card or the edge of the map.
canvas.addEventListener('pointerdown', (ev) => {
  if (ev.button === 0 && view.placing === 'berm') canvas.setPointerCapture(ev.pointerId);
});
canvas.addEventListener('mousedown', (ev) => {
  // With the berm picked, a drag draws a line instead of moving the camera.
  if (ev.button === 0 && view.placing === 'berm') view.lineFrom = tileAt(ev);
  if (ev.button === 0) drag = { x: ev.clientX, y: ev.clientY, camX: view.camX, camY: view.camY, yaw: view.yaw, moved: false };
});
canvas.addEventListener('mouseup', (ev) => {
  if (ev.button !== 0 || !drag) return;
  const moved = drag.moved;
  drag = null;
  if (view.lineFrom) {
    const line = lineTiles(view.lineFrom, tileAt(ev)).filter((t) => game.canPlace('berm', t.tx, t.ty) === null);
    for (const t of line) game.order({ type: 'place', kind: 'berm', tx: t.tx, ty: t.ty });
    view.lineFrom = null;
    // Stays picked after a line, so a bank of several lines takes one pick; a single segment works like any building.
    if (line.length === 1 && !ev.shiftKey) view.placing = null;
    if (line.length && speed === 0) stepGame();
    renderPanels();
    return;
  }
  if (moved) return;
  if (view.siting) {
    const { tx, ty } = tileAt(ev);
    if (game.siteReport(tx, ty).why === null) callShip(tx, ty);
  } else if (view.placing) {
    const { tx, ty } = tileAt(ev);
    if (game.canPlace(view.placing, tx, ty) === null) {
      game.order({ type: 'place', kind: view.placing, tx, ty });
      if (!ev.shiftKey) view.placing = null;
    }
  } else {
    const hit = pickAt(ev);
    // A click on a sign sends somebody for a core.
    const at = tileAt(ev);
    const sign = hit ? undefined : game.state.prospects.find((p) => p.seen && p.status === 'new' && Math.abs(p.tx - at.tx) <= 1 && Math.abs(p.ty - at.ty) <= 1);
    if (sign && !game.inPrologue() && view.selected?.k !== 'v') {
      game.order({ type: 'sample', id: sign.id });
      if (speed === 0) stepGame();
      renderPanels();
      return;
    }
    const { tx, ty } = tileAt(ev);
    // A click on open ground drives the rover: always in the prologue, later while it is selected.
    const drives = game.state.rover && !game.state.descent && (game.inPrologue() || view.selected?.k === 'v');
    if (!hit && drives && tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H) game.order({ type: 'rover', tx, ty });
    else view.selected = hit;
  }
  renderPanels();
});

// Panel buttons act on `click`, so they also work from the keyboard (Enter and
// Space on a focused button). Panels re-render every 200 ms; while a pointer is
// held on a control the periodic refresh waits (see frame()), so the element
// under the press is still there when the click arrives.
let pressingControl = false;
document.addEventListener('pointerdown', (ev) => {
  pressingControl = !!(ev.target as HTMLElement).closest('[data-act]');
}, true);
const endPress = () => { pressingControl = false; };
window.addEventListener('pointerup', endPress, true);
window.addEventListener('pointercancel', endPress, true);

document.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || (el as HTMLButtonElement).disabled) return;
  // A mouse click leaves focus on the button; give the keyboard back to the
  // game so Space pauses instead of pressing the button again.
  if (ev.detail > 0 && el instanceof HTMLButtonElement) el.blur();
  const d = el.dataset;
  const id = Number(d.id);
  switch (d.act) {
    case 'speed': speed = Number(d.v); break;
    case 'place': view.placing = view.placing === d.k ? null : (d.k as BuildingKind); break;
    case 'cancel': game.order({ type: 'cancel', id }); fx.markCancelled(id); view.selected = null; break;
    case 'toggle': game.order({ type: 'toggle', id }); break;
    case 'queue': game.order({ type: 'queueRobot', id }); break;
    case 'fit': game.order({ type: 'fit', robotId: id, tool: d.t as Tool }); break;
    case 'selrover': view.selected = { k: 'v', id: 0 }; focusSelection(); break;
    case 'chase': toggleChase(); break;
    case 'tab': tab = d.v as TabId; document.getElementById(`tabbtn-${d.v}`)?.focus(); break;
    case 'auto': game.order({ type: 'auto', on: d.v === '1' }); break;
    case 'path': game.order({ type: 'path', path: d.p as Path }); break;
    case 'answer': game.order({ type: 'answer', project: d.p as Project, yes: d.v === '1' }); break;
    case 'focus': game.order({ type: 'focus', focus: d.v as Focus }); break;
    case 'sample': { const p = game.state.prospects.find((x) => x.id === id); game.order({ type: 'sample', id }); if (p) lookAt(p.tx * TILE + 50, p.ty * TILE + 50); break; }
    case 'goto': centreOn(Number(d.x), Number(d.y)); break;
    case 'gosign': { const p = game.state.prospects.find((x) => x.id === id)!; driving = false; game.order({ type: 'rover', tx: p.tx, ty: p.ty }); break; }
    case 'gosite': { const c = game.state.candidates[Number(d.i)]; driving = false; game.order({ type: 'rover', tx: c.tx, ty: c.ty }); if (speed === 0) stepGame(); break; }
    case 'landsite': { const c = game.state.candidates[Number(d.i)]; callShip(c.tx, c.ty); break; }
    case 'begin': playLanding(); return;
    case 'straight': startRover(); return;
    case 'skipline': control.skip(); return;
    case 'voice':
      control.setVoice(d.v !== 'off');
      if (d.v !== 'off') control.setLang(d.v as Lang);
      renderVoice();
      return;
    case 'siting': view.siting = !view.siting; break;
    case 'autosite': { const b = game.bestSite(); if (b) callShip(b.tx, b.ty); break; }
    case 'skiprover': newGame(game.state.seed, false); return;
    case 'arm': game.order({ type: 'arm', robotId: id }); break;
    case 'attack': game.order({ type: 'attack', robotId: id, nestId: Number(d.n) }); break;
    case 'recall': game.order({ type: 'recall', robotId: id }); break;
    case 'research': game.order({ type: 'research', upgrade: d.u as Upgrade }); break;
    case 'pri': game.order({ type: 'priority', category: d.c as JobCategory, value: Number(d.v) }); break;
    case 'miner': game.order({ type: 'minerMode', mode: d.v as MinerMode }); break;
    case 'selrobot': view.selected = { k: 'r', id }; break;
    case 'jump': jumpToAliens(); return;
    case 'toast-close': hideToast(); return;
    case 'save': quickSave(); return;
    case 'load': loadFromText(readOpt(SAVE_SLOT), 'quick save'); return;
    case 'loadauto': loadFromText(readOpt(AUTOSAVE_SLOT), 'autosave'); return;
    case 'export': exportSave(); return;
    case 'import': importInput.click(); return;
    case 'retry': newGame(game.state.seed, game.state.rover !== null); return;
    case 'new': newGame(1 + Math.floor(Math.random() * 1_000_000)); playLanding(); return;
    default: return;
  }
  // Orders apply on the next tick; step once when paused so the change shows.
  if (speed === 0 && ['toggle', 'queue', 'fit', 'arm', 'attack', 'recall', 'research', 'pri', 'miner', 'cancel', 'auto', 'focus', 'answer', 'path', 'sample', 'gosign'].includes(d.act!)) stepGame();
  renderPanels();
});

const PAN: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
};

/** Orders the cargo ship down and turns the camera to the site. */
function callShip(tx: number, ty: number) {
  game.order({ type: 'land', tx, ty });
  view.siting = false;
  view.placing = null;
  view.chase = false;
  view.zoom = Math.max(view.zoom, 2.2); // from far out the camera could not centre on the site
  centreOn((tx + 1) * TILE, (ty + 1) * TILE);
  if (speed === 0) stepGame(); // paused: apply it now, so the answer shows
}

/** Select the next (or previous) robot by id and bring it into view. */
function cycleRobot(dir: 1 | -1) {
  const list = [...game.state.robots].sort((a, b) => a.id - b.id);
  if (!list.length) return;
  const cur = view.selected?.k === 'r' ? list.findIndex((r) => r.id === view.selected!.id) : -1;
  view.chase = false;
  const next = cur < 0 ? (dir > 0 ? 0 : list.length - 1) : (cur + dir + list.length) % list.length;
  view.selected = { k: 'r', id: list[next].id };
  centreOn(list[next].x, list[next].y);
}

function focusSelection() {
  const sel = view.selected;
  if (!sel) return;
  if (sel.k !== 'v') view.chase = false;
  if (sel.k === 'v') {
    const v = game.state.rover;
    if (v) centreOn(v.x, v.y);
  } else if (sel.k === 'r') {
    const r = game.robot(sel.id);
    if (r) centreOn(r.x, r.y);
  } else {
    const b = game.building(sel.id);
    if (b) { const c = buildingCenter(b); centreOn(c.x, c.y); }
  }
}

document.addEventListener('keydown', (ev) => {
  // Leave typing keys to form controls (the options in the top bar).
  const tgt = ev.target as HTMLElement;
  if (tgt.closest('input, select, textarea')) return;
  // Space and Enter on a focused control activate it; they are not game keys there.
  const onControl = !!tgt.closest('button, a[href], [data-act]');
  if (onControl && (ev.key === ' ' || ev.key === 'Enter')) return;
  if (cinema) {
    // Nothing to play yet: the only key is the way out of the landing.
    if (cinema === 'landing' && (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter')) { ev.preventDefault(); startRover(); }
    return;
  }
  if ((ev.ctrlKey || ev.metaKey) && (ev.key === 's' || ev.key === 'l')) {
    ev.preventDefault();
    if (ev.repeat) return; // holding the keys must not save or load over and over
    if (ev.key === 's') quickSave();
    else loadFromText(readOpt(SAVE_SLOT), 'quick save');
    return;
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const steer = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (DRIVE[steer] && chasing(view)) { held.add(steer); ev.preventDefault(); return; }
  if (ev.key === 'Tab') {
    // Cycle robots only when nothing focusable has focus; otherwise Tab moves focus.
    if (tgt !== document.body && tgt !== canvas) return;
    cycleRobot(ev.shiftKey ? -1 : 1);
    ev.preventDefault();
  }
  else if (ev.key === 'f' || ev.key === 'F') { focusSelection(); return; }
  else if (ev.key === 'v' || ev.key === 'V') toggleChase();
  else if (ev.key === 'Home') {
    view.chase = false;
    const l = game.lander();
    if (l) { const c = buildingCenter(l); centreOn(c.x, c.y); }
    else if (game.state.rover) centreOn(game.state.rover.x, game.state.rover.y);
    ev.preventDefault();
    return;
  }
  else if (ev.key === ' ') { speed = speed === 0 ? 1 : 0; ev.preventDefault(); }
  else if (ev.key === 'm' || ev.key === 'M') { minimap.toggle(); return; }
  else if (ev.key === '.') { alertsPanel.jumpToMostSevere(); return; }
  else if (ev.key === 'Escape') { view.placing = null; view.siting = false; view.lineFrom = null; view.selected = null; }
  else if (ev.key === '+' || ev.key === '=') speed = Math.min(4, speed === 0 ? 1 : speed * 2);
  else if (ev.key === '-') speed = speed <= 1 ? 0 : speed / 2;
  else if (PAN[ev.key]) {
    const step = 120 / view.zoom;
    view.camX += PAN[ev.key][0] * step;
    view.camY += PAN[ev.key][1] * step;
    clampCamera(view);
    return;
  } else {
    // Letter hotkeys (Act 2 buildings) work with or without Shift.
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    const k = BUILDABLE.find((b) => BUILDINGS[b].key === key);
    if (k && game.inPrologue()) { notice('Nothing can be built before the cargo ship lands.'); return; }
    if (k && (BUILDINGS[k].act ?? 1) <= game.state.act) view.placing = view.placing === k ? null : k;
    else if (k) { notice(`${BUILDINGS[k].name}: available in Act 2, once the crew assault is beaten.`); return; }
    else return;
  }
  renderPanels();
});

document.addEventListener('keyup', (ev) => { held.delete(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key); });

// ---------- loop ----------

let panelTimer = 0;
/** Act shown last frame, to announce the move to Act 2 once (not when a save in Act 2 is loaded). */
let lastAct = game.state.act;
let lastActGame = game;
function frame(now: number) {
  const dt = Math.min(250, now - last);
  last = now;
  if (cinema === 'landing') advanceLanding(dt, now);
  else if (!cinema) drive(dt, now);
  if (speed > 0 && !game.state.outcome && !cinema) {
    acc += (dt / 1000) * TICKS_PER_SECOND_AT_1X * speed;
    let n = 0;
    while (acc >= 1 && n < 20) { stepGame(); acc -= 1; n++; }
    if (n === 20) acc = 0;
  }
  if (game.state.act !== lastAct) {
    if (lastAct === 0 && lastActGame === game) {
      view.selected = null;
      view.siting = false;
      view.chase = false;
      centreOn(game.cx * TILE, game.cy * TILE); // Mission Control says what comes next
    }
    if (lastAct === 1 && game.state.act === 2 && lastActGame === game) {
      notice('Act 1 complete! Act 2 · Arrival and growth: prepare for the second ship (see Operation 04).');
    }
    if (lastAct === 2 && game.state.act === 3 && lastActGame === game) notice('Act 2 complete! Act 3 · The truth: the ground has opened (see the Plan tab).');
    lastAct = game.state.act;
    lastActGame = game;
  }
  const raids = threats.poll(game);
  if (raids.length) {
    showToast(raids[raids.length - 1]);
    if (autopauseBox.checked && speed !== 0) { speed = 0; acc = 0; panelTimer = 1000; }
  }
  fx.update(game, now);
  if (scene.render(game, view, fx, now)) overlay.draw(game, view, fx, now);
  control.update(game, now);
  alertsPanel.update(now);
  minimap.update(now);
  panelTimer += dt;
  if (panelTimer > 200 && !pressingControl) { panelTimer = 0; renderPanels(); }
  requestAnimationFrame(frame);
}

const introOn = new URLSearchParams(location.search).get('intro') !== '0';
history.replaceState(null, '', gameUrl(game));
if (game.inPrologue()) {
  if (introOn) openTitle();
  else startRover();
}
renderPanels();
requestAnimationFrame(frame);
(window as unknown as { game: () => Game }).game = () => game;
// Read-only snapshot of the camera, selection and placing mode (for the e2e tests and debugging).
(window as unknown as { view: () => View }).view = () => structuredClone(view);
// What Mission Control is saying, has waiting and has said (for the e2e tests and debugging).
(window as unknown as { control: () => ReturnType<MissionControl['status']> }).control = () => control.status();
// Page position of a tile's centre through the 3D camera (for the e2e tests and debugging).
(window as unknown as { tileOnPage: (tx: number, ty: number) => { x: number; y: number } }).tileOnPage = (tx, ty) => {
  scene.mapAt(view, 0, 0); // bring the camera up to date with the view
  const r = canvas.getBoundingClientRect();
  const p = scene.project((tx + 0.5) * PX, (ty + 0.5) * PX);
  return { x: r.left + p.x, y: r.top + p.y };
};
