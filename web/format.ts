// Text helpers shared by the side panels and the map tooltip.

import { BUILDINGS, TOOLS, type Material } from '../engine/constants.ts';
import type { Game, Robot, Task } from '../engine/game.ts';

export const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const MATERIAL_NAMES: Record<Material, string> = { ice: 'Ice', water: 'Water', o2: 'Oxygen', h2: 'Hydrogen', regolith: 'Stone', ore: 'Iron ore', metal: 'Metal', parts: 'Parts', module: 'Weapon modules', specimen: 'Specimens', core: 'Drill cores', co2: 'CO2', ch4: 'Methane', food: 'Food', J: 'Energy' };
export const unit = (m: Material) => (m === 'parts' || m === 'module' || m === 'specimen' || m === 'core' ? '' : ' kg');

export function taskText(g: Game, r: Robot): string {
  if (r.held) return 'Wrapped in filaments, waiting to be cut free';
  if (r.down) return 'Out of action, waiting to be recovered';
  if (r.dead) return 'Battery empty, waiting for help';
  if (r.firing) return 'Firing at an alien';
  if (r.firingNest) return 'Firing at a burrow';
  const t: Task | null = r.task;
  if (!t) return r.fitPending ? 'Going to have an upgrade fitted' : r.armPending ? 'Going to fit a weapon' : 'Idle';
  const name = (id: number) => {
    const b = g.building(id);
    return b ? BUILDINGS[b.kind].name.toLowerCase() : 'site';
  };
  const supplies = t.type === 'haul' && t.material === 'parts' && g.building(t.to)?.kind === 'outpost';
  if (supplies) return 'Supplying the outpost';
  switch (t.type) {
    case 'build': return g.building(t.site)?.kind === 'berm' ? 'Raising an earth berm' : t.phase === 'work' ? `Building ${name(t.site)}` : `Bringing parts to ${name(t.site)}`;
    case 'repair': return `Repairing ${name(t.target)}`;
    case 'mine': return t.phase === 'deliver' ? `Delivering ${MATERIAL_NAMES[t.what].toLowerCase()} to ${name(t.dest)}` : `Mining ${MATERIAL_NAMES[t.what].toLowerCase()}`;
    case 'haul': return `Hauling ${MATERIAL_NAMES[t.material].toLowerCase()} to ${name(t.to)}`;
    case 'rescue': return `Recharging robot #${t.target}`;
    case 'fill': return t.phase === 'work' ? 'Filling an alien tunnel' : 'Taking stone to an alien tunnel';
    case 'recover': return t.phase === 'go' ? `Going to recover robot #${t.target}` : t.phase === 'drag' ? `Dragging robot #${t.target} to the lander` : `Mending robot #${t.target}`;
    case 'charge': return r.charging ? 'Charging' : 'Going to charge';
    case 'arm': return 'Fitting a weapon module';
    case 'fit': return `Getting ${TOOLS[t.tool].name.toLowerCase()} fitted`;
    case 'scout': return 'Scouting unexplored ground';
    case 'sample': return t.phase === 'go' ? 'Drilling a soil sample' : 'Taking a soil sample to the lander';
    case 'study': return 'Studying an anomaly';
    case 'listen': return 'Listening at an opening';
    case 'give': return t.phase === 'fetch' ? 'Loading for an opening' : 'Carrying a load to an opening';
    case 'search': return g.state.missing ? `Following the trail of robot #${g.state.missing.robot.id}` : 'Searching';
    case 'return': return 'Returning cargo to the lander';
    case 'attack': return 'Moving to attack a burrow';
    case 'collect': return t.phase === 'pickup' ? 'Fetching an alien specimen' : `Taking a specimen to the ${name(t.to)}`;
    case 'stray': return t.there ? 'Standing still. Nobody knows why' : 'Walking off on its own. Nobody sent it';
  }
}
