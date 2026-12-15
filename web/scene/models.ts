// Every model in the game, assembled from primitives: no asset files. A model
// is at most three merged meshes (painted body, lights, glass) plus one moving
// part, and instances share its geometry. One unit is one tile; y is up and
// vehicles and creatures face +z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AlienKind, BuildingKind, RobotKind } from '../../engine/constants.ts';

const WHITE = '#e9ecef';
const GREY = '#8b949e';
const DARK = '#2c343d';
const ORANGE = '#e8792b';
const BLUE = '#2d6fb5';
const STEEL = '#b9c2cb';
const WARM = '#ffd58a';
const CYAN = '#7fe6ff';

type Layer = 'body' | 'glow' | 'glass';
export interface Part { body?: THREE.BufferGeometry; glow?: THREE.BufferGeometry; glass?: THREE.BufferGeometry }
export interface Model extends Part {
  /** A part that turns: a turret head, a fan, a dish. */
  moving?: Part & { at: [number, number, number] };
  /** Approximate height, for labels above it. */
  top: number;
}

/** Collects painted primitives and merges them per layer. */
class Kit {
  private parts: Record<Layer, THREE.BufferGeometry[]> = { body: [], glow: [], glass: [] };

  add(g: THREE.BufferGeometry, color: string, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], layer: Layer = 'body'): this {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
    const n = geo.getAttribute('position').count;
    const c = new THREE.Color(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts[layer].push(geo);
    return this;
  }
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, rot?: [number, number, number], layer?: Layer): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, [x, y, z], rot, layer);
  }
  cyl(top: number, bottom: number, h: number, color: string, x: number, y: number, z: number, rot?: [number, number, number], layer?: Layer, seg = 18): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, seg), color, [x, y, z], rot, layer);
  }
  ball(r: number, color: string, x: number, y: number, z: number, layer?: Layer, squash = 1): this {
    const g = new THREE.SphereGeometry(r, 20, 14);
    g.scale(1, squash, 1);
    return this.add(g, color, [x, y, z], undefined, layer);
  }
  /** Upper half of a sphere. */
  dome(r: number, color: string, x: number, y: number, z: number, layer?: Layer, squash = 1): this {
    const g = new THREE.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, squash, 1);
    return this.add(g, color, [x, y, z], undefined, layer);
  }
  ring(r: number, tube: number, color: string, x: number, y: number, z: number, rot: [number, number, number] = [Math.PI / 2, 0, 0], layer?: Layer): this {
    return this.add(new THREE.TorusGeometry(r, tube, 8, 32), color, [x, y, z], rot, layer);
  }
  done(): Part {
    const out: Part = {};
    for (const l of ['body', 'glow', 'glass'] as const) if (this.parts[l].length) out[l] = mergeGeometries(this.parts[l])!;
    return out;
  }
}

/** Foundation plate; it reaches below ground so slopes never show a gap. */
function base(k: Kit, w = 0.92, color = '#77808a'): Kit {
  return k.box(w, 0.7, w, '#4a4f56', 0, -0.32, 0).box(w - 0.06, 0.04, w - 0.06, color, 0, 0.045, 0);
}

const H = Math.PI / 2;

function building(kind: BuildingKind): Model {
  const k = new Kit();
  switch (kind) {
    case 'lander': {
      // A landed ship on four legs, with an orange collar and lit portholes.
      k.cyl(0.95, 0.95, 0.7, '#5a5f66', 0, -0.31, 0, undefined, undefined, 32);
      k.ring(0.82, 0.025, ORANGE, 0, 0.05, 0);
      for (let i = 0; i < 4; i++) {
        const a = H * i + H / 2;
        k.cyl(0.03, 0.045, 0.75, STEEL, Math.cos(a) * 0.58, 0.32, Math.sin(a) * 0.58, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
        k.cyl(0.1, 0.12, 0.05, DARK, Math.cos(a) * 0.74, 0.07, Math.sin(a) * 0.74);
        k.box(0.04, 0.42, 0.26, ORANGE, Math.cos(a) * 0.43, 0.6, Math.sin(a) * 0.43, [0, -a, 0]);
      }
      k.cyl(0.24, 0.32, 0.2, DARK, 0, 0.24, 0).cyl(0.4, 0.34, 0.16, GREY, 0, 0.4, 0);
      k.cyl(0.42, 0.42, 1, WHITE, 0, 0.97, 0, undefined, undefined, 28).cyl(0.425, 0.425, 0.09, ORANGE, 0, 1.3, 0, undefined, undefined, 28);
      k.cyl(0.3, 0.42, 0.34, WHITE, 0, 1.64, 0, undefined, undefined, 28).dome(0.3, DARK, 0, 1.81, 0, undefined, 0.9);
      for (let i = 0; i < 8; i++) k.ball(0.045, WARM, Math.cos(i * H / 2) * 0.41, 1.08, Math.sin(i * H / 2) * 0.41, 'glow');
      k.box(0.16, 0.28, 0.05, CYAN, 0, 0.72, 0.41, undefined, 'glow');
      return { ...k.done(), top: 2.15 };
    }
    case 'solar': {
      base(k, 0.5);
      k.cyl(0.035, 0.05, 0.36, STEEL, 0, 0.2, 0);
      const tilt: [number, number, number] = [0.5, 0, 0];
      k.box(0.96, 0.03, 0.76, WHITE, 0, 0.42, 0, tilt).box(0.9, 0.035, 0.7, '#173a78', 0, 0.425, 0.002, tilt);
      for (let i = -2; i <= 2; i++) k.box(0.012, 0.04, 0.7, '#7fa8e0', i * 0.18, 0.426, 0.002, tilt);
      for (let i = -1; i <= 1; i++) k.box(0.9, 0.04, 0.012, '#7fa8e0', 0, 0.426 - i * 0.175 * Math.sin(0.5), i * 0.175 * Math.cos(0.5), tilt);
      return { ...k.done(), top: 0.7 };
    }
    case 'battery': {
      base(k);
      for (const x of [-0.25, 0, 0.25]) {
        k.box(0.2, 0.42, 0.66, WHITE, x, 0.27, 0).box(0.205, 0.07, 0.665, '#3fae6b', x, 0.4, 0);
        k.box(0.08, 0.16, 0.02, '#8dffb4', x, 0.22, 0.335, undefined, 'glow');
      }
      return { ...k.done(), top: 0.6 };
    }
    case 'pad': {
      base(k);
      k.cyl(0.4, 0.42, 0.06, DARK, 0, 0.09, 0, undefined, undefined, 28).ring(0.33, 0.02, '#ffe066', 0, 0.125, 0, undefined, 'glow');
      k.box(0.12, 0.6, 0.12, WHITE, -0.36, 0.34, -0.36).box(0.4, 0.06, 0.1, ORANGE, -0.22, 0.62, -0.26, [0, -0.7, 0]);
      k.ball(0.04, '#ffe066', -0.08, 0.58, -0.15, 'glow');
      return { ...k.done(), top: 0.75 };
    }
    case 'waterplant': {
      base(k);
      k.cyl(0.24, 0.24, 0.5, BLUE, -0.2, 0.31, 0.14).dome(0.24, WHITE, -0.2, 0.56, 0.14, undefined, 0.5).ring(0.245, 0.018, WHITE, -0.2, 0.3, 0.14);
      k.box(0.34, 0.34, 0.5, WHITE, 0.22, 0.23, 0.06).box(0.35, 0.05, 0.51, BLUE, 0.22, 0.34, 0.06);
      // Drill derrick.
      for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) k.cyl(0.013, 0.018, 0.72, STEEL, 0.08 + x * 0.7, 0.4, -0.28 + z * 0.7, [-z * 1.4, 0, x * 1.4]);
      k.box(0.12, 0.06, 0.12, ORANGE, 0.08, 0.77, -0.28).cyl(0.02, 0.02, 0.7, DARK, 0.08, 0.36, -0.28);
      k.box(0.2, 0.07, 0.02, CYAN, 0.22, 0.2, 0.315, undefined, 'glow');
      return { ...k.done(), top: 0.95 };
    }
    case 'printer': {
      base(k);
      k.box(0.78, 0.3, 0.5, WHITE, 0, 0.2, -0.12).box(0.8, 0.06, 0.52, '#a5522d', 0, 0.37, -0.12);
      k.cyl(0.07, 0.08, 0.42, GREY, -0.26, 0.56, -0.2).cyl(0.072, 0.072, 0.05, ORANGE, -0.26, 0.72, -0.2);
      k.cyl(0.05, 0.06, 0.32, GREY, -0.08, 0.52, -0.2);
      // Gantry over the print bed.
      k.box(0.6, 0.05, 0.26, DARK, 0.05, 0.1, 0.28).box(0.04, 0.34, 0.04, ORANGE, -0.28, 0.26, 0.28).box(0.04, 0.34, 0.04, ORANGE, 0.38, 0.26, 0.28).box(0.7, 0.04, 0.05, ORANGE, 0.05, 0.43, 0.28);
      k.box(0.07, 0.1, 0.07, DARK, 0.1, 0.36, 0.28).ball(0.03, '#ff9a4a', 0.1, 0.29, 0.28, 'glow').box(0.4, 0.06, 0.02, WARM, 0.1, 0.22, 0.135, undefined, 'glow');
      return { ...k.done(), top: 0.9 };
    }
    case 'electrolyzer': {
      base(k);
      k.box(0.74, 0.18, 0.4, WHITE, 0, 0.14, 0.2);
      for (const x of [-0.22, 0.22]) {
        k.cyl(0.15, 0.15, 0.56, x < 0 ? WHITE : '#c9dcf2', x, 0.35, -0.14).dome(0.15, x < 0 ? BLUE : ORANGE, x, 0.63, -0.14);
        k.ring(0.152, 0.014, GREY, x, 0.28, -0.14).ring(0.152, 0.014, GREY, x, 0.5, -0.14);
      }
      k.cyl(0.025, 0.025, 0.44, STEEL, 0, 0.56, -0.14, [0, 0, H]).box(0.5, 0.05, 0.02, CYAN, 0, 0.16, 0.405, undefined, 'glow');
      return { ...k.done(), top: 0.95 };
    }
    case 'habitat': {
      // Glass dome over a garden, with a lit ring and two airlocks.
      k.cyl(0.5, 0.52, 0.7, '#565c64', 0, -0.31, 0, undefined, undefined, 32).cyl(0.48, 0.5, 0.14, WHITE, 0, 0.11, 0, undefined, undefined, 32);
      k.ring(0.485, 0.02, WARM, 0, 0.11, 0, undefined, 'glow').cyl(0.44, 0.44, 0.02, '#4f8a3c', 0, 0.185, 0, undefined, undefined, 28);
      k.cyl(0.09, 0.1, 0.34, WHITE, 0.02, 0.36, -0.02).cyl(0.1, 0.1, 0.05, ORANGE, 0.02, 0.5, -0.02).cyl(0.092, 0.092, 0.05, WARM, 0.02, 0.4, -0.02, undefined, 'glow');
      for (const [x, z, r] of [[-0.22, 0.1, 0.08], [0.23, 0.12, 0.07], [0.05, 0.28, 0.06], [-0.18, -0.2, 0.09], [0.2, -0.2, 0.07]]) k.ball(r, '#3f7a35', x, 0.2 + r * 0.8, z);
      k.box(0.12, 0.08, 0.14, WARM, -0.02, 0.23, 0.17, undefined, 'glow');
      k.dome(0.46, '#cdeeff', 0, 0.18, 0, 'glass', 0.92);
      for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.46, 0.009, 5, 24, Math.PI), WHITE, [0, 0.18, 0], [0, (i * Math.PI) / 4, 0]);
      k.box(0.18, 0.2, 0.16, WHITE, 0, 0.12, 0.5).box(0.18, 0.2, 0.16, WHITE, 0.5, 0.12, 0, [0, H, 0]);
      return { ...k.done(), top: 0.8 };
    }
    case 'turret': {
      base(k, 0.8);
      k.cyl(0.24, 0.32, 0.22, GREY, 0, 0.16, 0, undefined, undefined, 8).cyl(0.16, 0.2, 0.16, DARK, 0, 0.33, 0).ring(0.2, 0.015, '#ff6bd6', 0, 0.28, 0, undefined, 'glow');
      const m = new Kit().box(0.28, 0.2, 0.34, WHITE, 0, 0.08, 0).box(0.29, 0.06, 0.35, '#c23a46', 0, 0.13, 0);
      m.cyl(0.035, 0.045, 0.46, DARK, -0.07, 0.08, 0.36, [H, 0, 0]).cyl(0.035, 0.045, 0.46, DARK, 0.07, 0.08, 0.36, [H, 0, 0]);
      m.ball(0.04, '#ff8be0', -0.07, 0.08, 0.6, 'glow').ball(0.04, '#ff8be0', 0.07, 0.08, 0.6, 'glow');
      return { ...k.done(), moving: { ...m.done(), at: [0, 0.42, 0] }, top: 0.8 };
    }
    case 'robotbay': {
      base(k);
      const roof = new THREE.CylinderGeometry(0.4, 0.4, 0.8, 24, 1, false, 0, Math.PI);
      k.add(roof, WHITE, [0, 0.06, -0.04], [0, H, H]).box(0.5, 0.3, 0.02, DARK, 0, 0.2, 0.37).box(0.4, 0.22, 0.02, '#c9a0ff', 0, 0.17, 0.375, undefined, 'glow');
      k.ring(0.41, 0.022, '#7c55b8', 0, 0.06, 0.36, [0, 0, 0]).ring(0.41, 0.022, '#7c55b8', 0, 0.06, -0.1, [0, 0, 0]);
      k.box(0.5, 0.02, 0.14, '#ffe066', 0, 0.07, 0.43);
      return { ...k.done(), top: 0.7 };
    }
    case 'lab': {
      base(k);
      k.cyl(0.36, 0.4, 0.26, WHITE, 0, 0.18, 0.04, undefined, undefined, 6).cyl(0.37, 0.37, 0.05, '#2f9c93', 0, 0.27, 0.04, undefined, undefined, 6).cyl(0.2, 0.3, 0.1, WHITE, 0, 0.35, 0.04, undefined, undefined, 6);
      k.cyl(0.375, 0.385, 0.06, '#8ff5e6', 0, 0.17, 0.04, undefined, 'glow', 6);
      const dish = new THREE.SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, 0, 1.0);
      const m = new Kit().cyl(0.015, 0.02, 0.2, STEEL, 0, 0.05, 0).add(dish, WHITE, [0, 0.32, 0.12], [-2.2, 0, 0]).ball(0.025, '#ff6b6b', 0, 0.26, 0.2, 'glow');
      return { ...k.done(), moving: { ...m.done(), at: [0, 0.42, -0.02] }, top: 0.95 };
    }
    case 'co2capture': {
      base(k);
      k.box(0.82, 0.2, 0.82, GREY, 0, 0.16, 0).cyl(0.36, 0.38, 0.26, WHITE, 0, 0.36, 0, undefined, undefined, 28).cyl(0.31, 0.31, 0.02, '#15191e', 0, 0.485, 0).ring(0.34, 0.03, ORANGE, 0, 0.49, 0);
      k.box(0.3, 0.05, 0.02, '#cfe3ff', 0, 0.16, 0.415, undefined, 'glow');
      const m = new Kit().cyl(0.05, 0.05, 0.05, STEEL, 0, 0, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        m.box(0.23, 0.012, 0.09, STEEL, Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17, [0.35, -a, 0]);
      }
      return { ...k.done(), moving: { ...m.done(), at: [0, 0.505, 0] }, top: 0.65 };
    }
    case 'greenhouse': {
      base(k);
      for (const x of [-0.24, 0, 0.24]) {
        k.box(0.14, 0.06, 0.72, '#4a3324', x, 0.1, 0);
        for (let i = -3; i <= 3; i++) k.ball(0.06, i % 2 ? '#5fb344' : '#3f8f35', x, 0.16, i * 0.11, undefined, 1.2);
      }
      k.add(new THREE.CylinderGeometry(0.43, 0.43, 0.84, 26, 1, false, 0, Math.PI), '#d4ffd9', [0, 0.06, 0], [0, H, H], 'glass');
      for (const z of [-0.42, -0.14, 0.14, 0.42]) k.add(new THREE.TorusGeometry(0.43, 0.014, 6, 22, Math.PI), WHITE, [0, 0.06, z]);
      k.box(0.03, 0.02, 0.8, '#ff9ae0', -0.12, 0.4, 0, undefined, 'glow').box(0.03, 0.02, 0.8, '#ff9ae0', 0.12, 0.4, 0, undefined, 'glow');
      return { ...k.done(), top: 0.7 };
    }
    case 'sabatier': {
      base(k);
      k.cyl(0.19, 0.19, 0.74, STEEL, 0.1, 0.43, -0.06).dome(0.19, ORANGE, 0.1, 0.8, -0.06, undefined, 0.6);
      for (const y of [0.2, 0.42, 0.64]) k.ring(0.195, 0.02, ORANGE, 0.1, y, -0.06);
      k.box(0.26, 0.26, 0.4, WHITE, -0.28, 0.2, 0.1).cyl(0.028, 0.028, 0.5, GREY, -0.26, 0.5, -0.14).cyl(0.028, 0.028, 0.3, GREY, -0.12, 0.74, -0.14, [0, 0, H]);
      k.ball(0.06, '#ffb35c', 0.1, 0.5, 0.13, 'glow').box(0.12, 0.06, 0.02, WARM, -0.28, 0.24, 0.305, undefined, 'glow');
      return { ...k.done(), top: 1 };
    }
    case 'fueldepot': {
      base(k);
      for (const [x, z, c] of [[-0.21, -0.18, WHITE], [0.22, 0.17, '#cfe0f5']] as const) {
        k.ball(0.25, c, x, 0.36, z).ring(0.252, 0.016, ORANGE, x, 0.36, z);
        for (let i = 0; i < 4; i++) k.cyl(0.015, 0.015, 0.3, DARK, x + Math.cos(i * H) * 0.19, 0.16, z + Math.sin(i * H) * 0.19);
      }
      k.cyl(0.022, 0.022, 0.5, STEEL, 0, 0.12, 0, [H, 0.9, 0]).box(0.12, 0.1, 0.02, '#9fc4ff', -0.25, 0.14, 0.35, undefined, 'glow').box(0.2, 0.2, 0.12, GREY, -0.25, 0.14, 0.28);
      return { ...k.done(), top: 0.8 };
    }
    case 'armory': {
      base(k);
      k.cyl(0.36, 0.56, 0.34, '#6d7255', 0, 0.2, 0, [0, H / 2, 0], undefined, 4).box(0.44, 0.06, 0.44, '#4a4e39', 0, 0.39, 0);
      k.box(0.2, 0.2, 0.05, DARK, 0, 0.15, 0.37).box(0.16, 0.03, 0.03, '#ff5a4a', 0, 0.28, 0.35, undefined, 'glow');
      k.cyl(0.02, 0.02, 0.5, STEEL, 0, 0.46, 0, [H, 0.8, 0]).cyl(0.02, 0.02, 0.5, STEEL, 0, 0.48, 0, [H, -0.8, 0]);
      return { ...k.done(), top: 0.65 };
    }
  }
}

/** Rovers share a chassis; the tool on top tells them apart. */
function robot(kind: RobotKind): Model {
  const k = new Kit();
  for (const z of [-0.2, 0, 0.2]) for (const x of [-0.17, 0.17]) k.cyl(0.075, 0.075, 0.06, '#20262c', x, 0.075, z, [0, 0, H], undefined, 12);
  k.box(0.26, 0.09, 0.52, WHITE, 0, 0.15, 0).box(0.1, 0.03, 0.02, '#dff6ff', 0, 0.17, 0.265, undefined, 'glow');
  if (kind === 'builder') {
    k.box(0.24, 0.12, 0.2, '#ffc928', 0, 0.25, -0.12).cyl(0.02, 0.025, 0.32, '#ffc928', 0, 0.38, -0.02, [0.7, 0, 0]).cyl(0.016, 0.02, 0.26, DARK, 0, 0.42, 0.2, [1.9, 0, 0]).box(0.09, 0.04, 0.06, DARK, 0, 0.37, 0.32);
  } else if (kind === 'miner') {
    k.box(0.28, 0.15, 0.3, '#ff7f2e', 0, 0.26, -0.08).cyl(0.07, 0.07, 0.12, GREY, 0, 0.2, 0.28, [H, 0, 0]).cyl(0.005, 0.075, 0.2, STEEL, 0, 0.18, 0.42, [H, 0, 0]);
  } else {
    k.box(0.26, 0.15, 0.14, '#2cc4b4', 0, 0.26, 0.18).box(0.2, 0.07, 0.02, '#12303a', 0, 0.28, 0.252).box(0.3, 0.02, 0.34, GREY, 0, 0.205, -0.1);
    for (const x of [-0.145, 0.145]) k.box(0.015, 0.06, 0.34, '#2cc4b4', x, 0.24, -0.1);
  }
  k.cyl(0.006, 0.006, 0.16, DARK, 0.09, 0.36, -0.2).ball(0.018, '#ff6b4a', 0.09, 0.45, -0.2, 'glow');
  return { ...k.done(), top: 0.5 };
}

const HIDE = '#4a1f5e';
const CHITIN = '#2b1238';
const SPINE = '#a44fd0';
const EYE = '#f07bff';

export type CreatureShape = AlienKind | 'observer';

/** Creatures are told apart by silhouette: crawler spiny and six-legged, runner a narrow blade, brute a horned dome, spitter a raised tail with a green sac, watcher a floating eye. */
function creature(kind: CreatureShape): Model {
  const k = new Kit();
  const legs = (n: number, reach: number, thick: number) => {
    for (let i = 0; i < n; i++) {
      for (const s of [-1, 1]) {
        const z = (i - (n - 1) / 2) * 0.13;
        k.cyl(thick, thick * 0.7, reach, CHITIN, s * reach * 0.55, 0.14, z, [0, 0, s * 1.05], undefined, 6);
        k.cyl(thick * 0.8, 0.004, 0.2, CHITIN, s * reach * 0.98, 0.1, z, [0, 0, s * 0.25], undefined, 6);
      }
    }
  };
  if (kind === 'observer') {
    k.ball(0.15, HIDE, 0, 0.5, 0, undefined, 0.75).ball(0.08, '#e8d8ff', 0, 0.5, 0.1, 'glow').ring(0.2, 0.012, SPINE, 0, 0.5, 0);
    for (let i = 0; i < 3; i++) k.cyl(0.012, 0.002, 0.28, SPINE, Math.cos(i * 2.1) * 0.08, 0.3, Math.sin(i * 2.1) * 0.08, undefined, undefined, 5);
    return { ...k.done(), top: 0.75 };
  }
  if (kind === 'runner') {
    legs(2, 0.2, 0.02);
    k.add(new THREE.ConeGeometry(0.1, 0.56, 5), HIDE, [0, 0.2, 0.08], [H, 0, 0]).add(new THREE.ConeGeometry(0.05, 0.3, 4), SPINE, [0, 0.27, -0.2], [-1, 0, 0]);
    k.ball(0.022, EYE, -0.04, 0.23, 0.17, 'glow').ball(0.022, EYE, 0.04, 0.23, 0.17, 'glow');
    return { ...k.done(), top: 0.45 };
  }
  if (kind === 'brute') {
    legs(3, 0.34, 0.045);
    k.dome(0.3, HIDE, 0, 0.12, -0.04, undefined, 1.05).dome(0.31, CHITIN, 0, 0.2, -0.09, undefined, 0.85).ball(0.14, HIDE, 0, 0.2, 0.26);
    for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.04, 0.26, 6), '#d8c6e8', [s * 0.1, 0.28, 0.4], [1.1, 0, -s * 0.3]).ball(0.026, '#ff5a7a', s * 0.06, 0.24, 0.385, 'glow');
    return { ...k.done(), top: 0.65 };
  }
  if (kind === 'spitter') {
    legs(3, 0.22, 0.025);
    k.ball(0.14, HIDE, 0, 0.2, 0.06, undefined, 0.8).ball(0.11, CHITIN, 0, 0.26, -0.12).ball(0.085, HIDE, 0, 0.4, -0.2).ball(0.1, '#9cf03f', 0, 0.54, -0.12);
    k.ball(0.022, '#d8ff8a', -0.05, 0.25, 0.18, 'glow').ball(0.022, '#d8ff8a', 0.05, 0.25, 0.18, 'glow');
    return { ...k.done(), top: 0.75 };
  }
  legs(3, 0.26, 0.025);
  k.ball(0.17, HIDE, 0, 0.2, -0.04, undefined, 0.8).ball(0.1, CHITIN, 0, 0.19, 0.16);
  for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.025, 0.18, 5), SPINE, [(i % 2 ? 1 : -1) * 0.05 * (i > 0 ? 1 : 0), 0.38, -0.16 + i * 0.07], [-0.4, 0, 0]);
  k.ball(0.024, EYE, -0.045, 0.22, 0.24, 'glow').ball(0.024, EYE, 0.045, 0.22, 0.24, 'glow');
  return { ...k.done(), top: 0.55 };
}

/** A burrow: a cracked mound ringed by curved spines over a glowing shaft. */
function nest(): Model {
  const k = new Kit();
  k.cyl(0.36, 0.95, 0.75, '#4b2230', 0, 0.1, 0, undefined, undefined, 11).cyl(0.3, 0.3, 0.02, '#12060f', 0, 0.485, 0).cyl(0.2, 0.24, 0.03, '#e06bff', 0, 0.495, 0, undefined, 'glow');
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const tall = 0.75 + (i % 3) * 0.22;
    k.add(new THREE.ConeGeometry(0.1, tall, 6), i % 2 ? CHITIN : '#3a1a2b', [Math.cos(a) * 0.5, 0.36 + tall * 0.25, Math.sin(a) * 0.5], [-Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35]);
    k.ball(0.04, '#e06bff', Math.cos(a + 0.4) * 0.62, 0.3, Math.sin(a + 0.4) * 0.62, 'glow');
  }
  return { ...k.done(), top: 1.35 };
}
function ruin(): Model {
  const k = new Kit();
  k.cyl(0.5, 0.95, 0.4, '#4a403c', 0, 0, 0, undefined, undefined, 9);
  for (let i = 0; i < 7; i++) k.add(new THREE.IcosahedronGeometry(0.12 + (i % 3) * 0.06, 0), i % 2 ? '#6b5f59' : '#3a3330', [Math.cos(i * 2.2) * 0.45, 0.24, Math.sin(i * 2.2) * 0.45], [i, i * 2, 0]);
  return { ...k.done(), top: 0.6 };
}
function specimen(): Model {
  const k = new Kit().cyl(0.07, 0.07, 0.05, DARK, 0, 0.05, 0).cyl(0.07, 0.07, 0.04, DARK, 0, 0.27, 0).cyl(0.055, 0.055, 0.18, '#7dffe0', 0, 0.16, 0, undefined, 'glow');
  return { ...k.done(), top: 0.35 };
}

const cache = new Map<string, Model>();
function cached(key: string, make: () => Model): Model {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
}
export const buildingModel = (k: BuildingKind) => cached('b:' + k, () => building(k));
export const robotModel = (k: RobotKind) => cached('r:' + k, () => robot(k));
export const creatureModel = (k: CreatureShape) => cached('a:' + k, () => creature(k));
export const nestModel = () => cached('nest', nest);
export const ruinModel = () => cached('ruin', ruin);
export const specimenModel = () => cached('specimen', specimen);

export const MATERIALS = {
  body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  /** Lights of a building that is off or has no power. */
  unlit: new THREE.MeshStandardMaterial({ color: '#1c2126', roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  flash: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  /** Planned buildings: a blue hologram. Placement ghosts: green or red. */
  plan: new THREE.MeshBasicMaterial({ color: '#6fc4ff', transparent: true, opacity: 0.3, depthWrite: false }),
  ok: new THREE.MeshBasicMaterial({ color: '#7dffa8', transparent: true, opacity: 0.45, depthWrite: false }),
  no: new THREE.MeshBasicMaterial({ color: '#ff6a5a', transparent: true, opacity: 0.45, depthWrite: false }),
};

/** One placed copy of a model. */
export class Instance {
  readonly root = new THREE.Group();
  readonly moving: THREE.Group | null = null;
  private meshes: { mesh: THREE.Mesh; layer: Layer }[] = [];
  private look = '';

  constructor(readonly model: Model, shadows = true) {
    const fill = (p: Part, into: THREE.Object3D) => {
      for (const layer of ['body', 'glow', 'glass'] as const) {
        const geo = p[layer];
        if (!geo) continue;
        const mesh = new THREE.Mesh(geo, MATERIALS[layer]);
        mesh.castShadow = shadows && layer === 'body';
        mesh.receiveShadow = shadows && layer === 'body';
        this.meshes.push({ mesh, layer });
        into.add(mesh);
      }
    };
    fill(model, this.root);
    if (model.moving) {
      this.moving = new THREE.Group();
      this.moving.position.set(...model.moving.at);
      fill(model.moving, this.moving);
      this.root.add(this.moving);
    }
  }

  /** 'normal', 'unlit' (lights out), 'flash' (just hit), or one of the hologram looks. */
  setLook(look: 'normal' | 'unlit' | 'flash' | 'plan' | 'ok' | 'no'): void {
    if (look === this.look) return;
    this.look = look;
    const holo = look === 'plan' || look === 'ok' || look === 'no';
    for (const { mesh, layer } of this.meshes) {
      mesh.material = holo ? MATERIALS[look] : look === 'flash' && layer === 'body' ? MATERIALS.flash : look === 'unlit' && layer === 'glow' ? MATERIALS.unlit : MATERIALS[layer];
      if (layer === 'body') mesh.castShadow = !holo;
    }
  }
}
