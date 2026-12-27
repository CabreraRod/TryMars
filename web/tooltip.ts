// Hover tooltip for the map: what is under the cursor, in words.

import { ALIEN_KIND_SPECS, BUILDINGS, DEPOT_CAPACITY_KG, FILL_STONE_KG, MAP_H, MAP_W, NEST_HP, ROBOT_HP, TILE, TOOLS } from '../engine/constants.ts';
import { levelOf, threatName, type Game } from '../engine/game.ts';
import { MOUNTAIN } from '../engine/world.ts';
import { LISTEN_TICKS, PATHS } from '../engine/truth.ts';
import { MATERIAL_NAMES, esc, taskText } from './format.ts';
import { journal } from './journal.ts';
import { PX, sectorName } from './view.ts';

/** Pick radius for robots and aliens, centi-tiles (same as click selection). */
export const PICK_R = 70;

/** HTML for the thing at map pixel (x, y), or '' when there is nothing to say. */
export function tooltipHtml(g: Game, mx: number, my: number): string {
  const x = (mx * TILE) / PX;
  const y = (my * TILE) / PX;
  const tx = Math.floor(mx / PX);
  const ty = Math.floor(my / PX);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return '';
  const near = <T extends { x: number; y: number }>(list: T[]): T | undefined => {
    let best: T | undefined;
    let bd = PICK_R * PICK_R;
    for (const e of list) {
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };

  const rover = g.state.rover;
  if (rover && (rover.x - x) ** 2 + (rover.y - y) ** 2 < PICK_R * PICK_R) return `<b>Rover</b><div>${rover.to ? 'Driving' : 'Parked'}</div><div class="tt-muted">${g.inPrologue() ? 'Click the ground to send it there.' : 'Select it, then click the ground to send it there.'}</div>`;
  if (!g.isExplored(tx, ty) && g.inPrologue()) return `<b>Sector ${sectorName(tx, ty)}</b><div>Not surveyed</div><div class="tt-muted">Click to send the rover here.</div>`;
  if (!g.isExplored(tx, ty)) return `<b>Sector ${sectorName(tx, ty)}</b><div>Unexplored ground</div><div class="tt-muted">Robots scout it when they have nothing else to do (job priority "Scout"). Nothing can be built here yet.</div>`;
  const sign = g.state.prospects.find((p) => p.seen && Math.abs(p.tx - tx) <= 1 && Math.abs(p.ty - ty) <= 1);
  if (sign) {
    const name = sign.sign === 'frost' ? 'Frost' : 'Dark, rusty patch';
    if (sign.status === 'done') return sign.deposit < 0 ? `<b>${name}</b><div>Nothing underneath</div><div class="tt-muted">${sign.sign === 'frost' ? 'The core held frozen CO2, not water.' : 'The core held dust, too poor in iron to smelt.'}</div>` : `<b>${sign.sign === 'frost' ? 'Water ice' : 'Iron ore'}</b><div class="tt-muted">Proved by a core. Robots dig here.</div>`;
    return `<b>${name}</b><div>${{ new: sign.work ? 'Drilling' : 'Not sampled', robot: 'A robot is carrying the core', rover: 'The rover has the core', bench: 'The core is being analysed' }[sign.status]}</div><div class="tt-muted">It could be ${sign.sign === 'frost' ? 'ice' : 'iron ore'}, or nothing. Click it to send ${g.inPrologue() ? 'the rover' : 'a robot'} for a core.</div>`;
  }
  const odd = g.state.anomalies.find((a) => a.seen && a.tx === tx && a.ty === ty);
  if (odd) {
    const clue = journal(g).find((c) => c.id === odd.kind)!;
    return `<b>${esc(clue.title)}</b><div>${esc(clue.text)}</div>`;
  }
  const hole = g.state.truth.openings.find((o) => Math.abs(o.tx - tx) <= 1 && Math.abs(o.ty - ty) <= 1);
  if (hole) {
    const path = g.state.truth.path;
    return `<b>Opening</b><div>${!hole.heard ? (hole.work ? `Listening: ${Math.floor((hole.work * 100) / LISTEN_TICKS)}%` : 'Nobody has listened yet') : path ? (g.openingLacks(hole) ? `${hole.given} of ${PATHS[path].each} ${MATERIAL_NAMES[PATHS[path].material].toLowerCase()}` : 'Done') : 'Heard'}</div><div class="tt-muted">${path ? `${esc(PATHS[path].cost)}. Robots do it while no creature is near.` : 'The pulse under Mars comes out here. Robots listen by themselves; the rover can too.'}</div>`;
  }
  const last = g.state.missing?.trail[0];
  if (last && (last.x - x) ** 2 + (last.y - y) ** 2 < PICK_R * PICK_R) return `<b>Last position of robot #${g.state.missing!.robot.id}</b><div class="tt-muted">The marks on the ground lead away from here. Follow them with the rover; the other robots will search too, after a while.</div>`;
  const nest = g.state.nests.find((n) => n.discovered && n.tx === tx && n.ty === ty);
  if (nest && nest.hp <= 0) return '<b>Ruined burrow</b><div class="tt-muted">Destroyed by the colony. Nothing comes out of it any more.</div>';
  if (nest) {
    const lvl = levelOf(nest.hostility);
    return `<b>Alien burrow</b><div>Threat ${lvl} · ${threatName(lvl)} · hostility ${nest.hostility}/1000 · HP ${nest.hp}/${NEST_HP}</div>
      <div class="tt-muted">Its territory is the dashed ring. ${g.state.crewLanded ? 'Building or digging there, and killing its creatures, make it angrier. Armed robots can attack it; it will fight back.' : 'Building or digging there disturbs it, and then our machines start to fail.'}</div>`;
  }
  const mouth = g.state.mouths.find((m) => m.tx === tx && m.ty === ty);
  if (mouth) {
    return g.mouthOpen(mouth)
      ? `<b>Alien tunnel</b><div>Filled ${mouth.filled}/${FILL_STONE_KG} kg</div><div class="tt-muted">Raids come out of here until robots fill it with stone (job "Repair"). Armed ones go at once; the others wait for the ground to settle and the creatures to leave.</div>`
      : `<b>Tremors</b><div>Opens in ${((mouth.opens - g.state.tick) / 1000).toFixed(2)} sol</div><div class="tt-muted">Something is digging its way up. Time to bring a turret, a berm or armed robots.</div>`;
  }
  const r = near(g.state.robots);
  if (r) {
    return `<b>Robot #${r.id}</b>${r.armed ? ' · armed' : ''}<div>${r.tools.length ? r.tools.map((t) => TOOLS[t].name).join(' + ') : 'No upgrades'}</div>
      <div>Battery ${g.batteryPct(r)}% · HP ${r.hp}/${ROBOT_HP}</div>
      <div class="tt-muted">${esc(taskText(g, r))}</div>`;
  }
  const a = near(g.state.aliens);
  if (a) {
    if (a.role === 'observer') return '<b>Watcher</b><div class="tt-muted">It watches the colony from the edge of its territory, then goes home. It does no harm.</div>';
    const k = ALIEN_KIND_SPECS[a.kind];
    const what = { crawler: 'Goes for buildings and nearby robots.', runner: 'Fast and frail; hunts robots.', brute: 'Slow and armoured; smashes buildings. Weak points research removes its armour.', spitter: 'Spits at buildings from 2.5 tiles away.', turned: `Robot #${a.robot?.id ?? '?'}, taken and rewritten. Bring it down and recover it, and it is ours again.` }[a.kind];
    return `<b>${k.name}${a.role === 'defender' ? ' (burrow defender)' : a.arrival ? ' (assault)' : ''}</b><div>HP ${a.hp}/${a.maxHp}</div><div class="tt-muted">${what}</div>`;
  }
  const d = near(g.state.drops);
  if (d) return '<b>Alien specimen</b><div class="tt-muted">Haulers carry it to a research lab, where it becomes research points.</div>';

  const b = g.occupied(tx, ty);
  const ice = g.iceKnown(tx, ty);
  if (b) {
    const sp = BUILDINGS[b.kind];
    let html = `<b>${esc(sp.name)}</b>`;
    if (!b.built) {
      html += sp.parts === 0 ? `<div>Planned · ${Math.floor((b.progress * 100) / sp.buildTicks)}% raised</div>` : `<div>Site · parts ${b.partsDelivered}/${sp.parts}${sp.stone ? ` · stone ${sp.stone - g.siteLacks(b, 'regolith')}/${sp.stone} kg` : ''} · assembly ${Math.floor((b.progress * 100) / sp.buildTicks)}%</div>`;
    } else if (sp.power > 0) {
      const st = !b.enabled
        ? '⏻ Switched off'
        : b.powered
          ? '⚡ Powered'
          : sp.recipe && b.work === 0
            ? '◌ Idle: no power or no input'
            : '⚠ Unpowered';
      html += `<div>${st}</div>`;
    } else if (sp.solar) {
      html += `<div>Generator</div>`;
    }
    html += `<div>HP ${b.hp}/${sp.hp}</div>`;
    if (b.built && b.kind === 'habitat') {
      const c = g.state.crew;
      html += `<div>Water ${g.stock(b, 'water')} kg · oxygen ${g.stock(b, 'o2')} kg · food ${g.stock(b, 'food')} kg</div>`;
      if (g.state.crewLanded) {
        html += `<div>Colonists ${c.colonists} (room for ${g.habitatCapacity()} in ${g.habitats().length} habitat${g.habitats().length === 1 ? '' : 's'}) · health ${c.health}%</div>`;
      }
    }
    if (b.built && b.kind === 'fueldepot') {
      html += `<div>Methane ${g.stock(b, 'ch4')} kg · oxygen ${g.stock(b, 'o2')} kg · ${DEPOT_CAPACITY_KG - g.depotRoom(b)}/${DEPOT_CAPACITY_KG} kg</div>`;
    }
    if (ice) html += `<div class="tt-muted">On an ice deposit</div>`;
    return html;
  }
  if (g.oreKnown(tx, ty)) return `<b>Iron ore vein</b><div class="tt-muted">Iron oxide. Robots dig the vein nearest to where the ore is needed; a smelter turns it into metal.</div>`;
  if (g.world.ground[ty * MAP_W + tx] === MOUNTAIN) return `<b>Mountain</b><div class="tt-muted">Too steep to build on or drive over. If there is iron, most of it is along its foot.</div>`;
  if (ice) return `<b>Ice deposit</b><div class="tt-muted">A miner can dig ice here for a water plant.</div>`;
  return '';
}

/** What the survey says about landing with the ship's top-left tile at (tx, ty). */
export function siteHtml(g: Game, tx: number, ty: number): string {
  const r = g.siteReport(tx, ty);
  const d = (v: number | null) => (v === null ? 'not found yet' : `${v} tiles`);
  return `<b>${r.why ? 'Cannot land here' : 'Good landing site'}</b>${r.why ? `<div class="tt-bad">${esc(r.why)}</div>` : ''}
    <div class="kv"><span>Mountain</span><span>${d(r.mountain)}</span><span>Water ice</span><span>${d(r.ice)}</span><span>Iron ore</span><span>${d(r.minerals)}</span><span>Burrow</span><span>${d(r.nest)}</span></div>`;
}
