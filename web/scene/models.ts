// Every model in the game, assembled from primitives: no asset files. A model
// is at most three merged meshes (painted body, lights, glass) plus one moving
// part, and instances share its geometry. One unit is one tile; y is up and
// vehicles and creatures face +z.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AlienKind, AnomalyKind, BuildingKind, Tool } from '../../engine/constants.ts';

// Worn industrial paint: bone, graphite and muted orange. Turquoise light is kept for what is alive and
// alien, red light for what is hostile, so no human lamp uses either.
const WHITE = '#d8d3c9';
const GREY = '#7d7f80';
const DARK = '#2a2d30';
const ORANGE = '#d06a24';
const BLUE = '#2d6fb5';
const STEEL = '#a5a8aa';
const WARM = '#ffc069';
const H = Math.PI / 2;
/** Screens and camera eyes: cold white. */
const LAMP = '#dcebff';
const BEACON = '#ff3b2a';
/** Living light. */
const LIFE = '#35f2dc';

type Layer = 'body' | 'glow' | 'glass';
export interface Part { body?: THREE.BufferGeometry; glow?: THREE.BufferGeometry; glass?: THREE.BufferGeometry }
export interface Model extends Part {
  /** A part that turns: a turret head, a fan, a dish. */
  moving?: Part & { at: [number, number, number] };
  /** Arms and legs: they swing about `at` while walking (`phase` sets which way first) and arms also work. */
  limbs?: (Part & { at: [number, number, number]; arm: boolean; phase: 1 | -1 })[];
  /** Approximate height, for labels above it. */
  top: number;
}

/** Bevelled edges catch the light; software renderers get plain boxes. Set before any model is built. */
let bevels = true;
export function setBevels(on: boolean): void { bevels = on; }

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
    const thin = Math.min(w, h, d);
    const g = bevels && thin >= 0.075 && layer !== 'glow' ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.022, thin * 0.2)) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, color, [x, y, z], rot, layer);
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

/** A faceted lump of rock and soil: a sphere with every corner pushed in or out a little. */
function heap(r: number, squash: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // The same corner appears in several faces: displace it by where it is, so they stay together.
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round((v / r) * 1000) / 1000);
    const n = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed * 9.1) * 43758.5;
    const k = 0.84 + (n - Math.floor(n)) * 0.26;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A lattice mast with a red beacon on top. */
function mast(k: Kit, x: number, z: number, h: number, w = 0.07): Kit {
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.008, 0.012, h, DARK, x + a * w * 0.5, h / 2, z + b * w * 0.5, [-b * 0.03, 0, a * 0.03], undefined, 5);
  for (let y = 0.14; y < h - 0.05; y += 0.13) k.box(w, 0.01, w, STEEL, x, y, z).box(0.008, 0.16, 0.008, GREY, x, y + 0.06, z + w * 0.5, [0, 0, 0.6]).box(0.008, 0.16, 0.008, GREY, x + w * 0.5, y + 0.06, z, [0.6, 0, 0]);
  return k.cyl(0.006, 0.008, 0.16, DARK, x, h + 0.07, z, undefined, undefined, 5).ball(0.026, BEACON, x, h + 0.16, z, 'glow');
}
/** A stack of cargo crates. */
function crates(k: Kit, x: number, z: number, turn = 0): Kit {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (const [a, y, b, w] of [[-0.07, 0.07, 0, 0.13], [0.08, 0.06, 0.02, 0.11], [-0.05, 0.19, 0.01, 0.1]]) {
    const px = x + a * c + b * s;
    const pz = z - a * s + b * c;
    k.box(w, w * 0.9, w, y > 0.1 ? ORANGE : '#b39a78', px, y, pz, [0, turn, 0]).box(w + 0.008, 0.012, w + 0.008, DARK, px, y + w * 0.3, pz, [0, turn, 0]).box(w + 0.008, 0.012, w + 0.008, DARK, px, y - w * 0.3, pz, [0, turn, 0]);
  }
  return k;
}
/** A geodesic dome: glass held by a net of struts. */
function geodesic(k: Kit, r: number, y: number, squash: number, detail = 2, strut = 0.008): Kit {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  const done = new Set<string>();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let t = 0; t < p.count; t += 3) {
    for (let e = 0; e < 3; e++) {
      a.fromBufferAttribute(p, t + e);
      b.fromBufferAttribute(p, t + ((e + 1) % 3));
      if (a.y < -r * 0.12 || b.y < -r * 0.12) continue;
      const key = [a, b].map((v) => v.toArray().map((n) => Math.round(n * 1000)).join()).sort().join('|');
      if (done.has(key)) continue;
      done.add(key);
      a.y = Math.max(0, a.y) * squash;
      b.y = Math.max(0, b.y) * squash;
      const bar = new THREE.BoxGeometry(strut, a.distanceTo(b), strut);
      bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()));
      k.add(bar, '#c9c4b8', [(a.x + b.x) / 2, y + (a.y + b.y) / 2, (a.z + b.z) / 2]);
    }
  }
  return k.dome(r * 0.985, '#ffe2bd', 0, y, 0, 'glass', squash);
}
/** A heavy wheel with a tread, its axle along x. */
function wheel(k: Kit, x: number, z: number, r: number, w: number): Kit {
  k.cyl(r * 0.93, r * 0.93, w, '#221d1b', x, r, z, [0, 0, H], undefined, 18).cyl(r * 0.5, r * 0.5, w + 0.012, '#6f665c', x, r, z, [0, 0, H], undefined, 12).cyl(r * 0.2, r * 0.2, w + 0.03, DARK, x, r, z, [0, 0, H], undefined, 8);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    k.box(w * 1.04, r * 0.14, r * 0.2, '#2f2825', x, r + Math.cos(a) * r * 0.93, z + Math.sin(a) * r * 0.93, [a, 0, 0]);
  }
  return k;
}

/** Foundation plate; it reaches below ground so slopes never show a gap. */
function base(k: Kit, w = 0.92, color = '#6f6b66'): Kit {
  return k.box(w, 0.7, w, '#4b4845', 0, -0.32, 0).box(w - 0.06, 0.04, w - 0.06, color, 0, 0.045, 0);
}

/** `pad` is false for the ship still in the air. */
function building(kind: BuildingKind, pad = true): Model {
  const k = new Kit();
  switch (kind) {
    case 'lander': {
      // The cargo ship: a slim white hull between two boosters, black nose and fins, on four splayed legs.
      if (pad) {
        k.cyl(0.97, 0.97, 0.7, '#55504b', 0, -0.31, 0, undefined, undefined, 40).cyl(0.8, 0.8, 0.02, '#3f3b38', 0, 0.048, 0, undefined, undefined, 40).ring(0.86, 0.018, '#e0b04a', 0, 0.05, 0);
        for (let i = 0; i < 12; i++) k.ball(0.022, WARM, Math.cos((i * H) / 3) * 0.92, 0.055, Math.sin((i * H) / 3) * 0.92, 'glow');
        crates(crates(k, 0.72, 0.5, 0.4), -0.66, 0.6, 1.2);
      }
      for (let i = 0; i < 4; i++) {
        const a = H * i + H / 2;
        k.cyl(0.022, 0.034, 0.72, DARK, Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.5, [Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62]).cyl(0.014, 0.014, 0.5, STEEL, Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4, [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25]);
        k.cyl(0.085, 0.11, 0.04, DARK, Math.cos(a) * 0.7, 0.065, Math.sin(a) * 0.7);
      }
      k.cyl(0.14, 0.2, 0.18, DARK, 0, 0.3, 0).cyl(0.27, 0.23, 0.14, '#4a4744', 0, 0.44, 0, undefined, undefined, 28);
      k.cyl(0.27, 0.27, 1.45, WHITE, 0, 1.23, 0, undefined, undefined, 28).cyl(0.19, 0.27, 0.34, WHITE, 0, 2.12, 0, undefined, undefined, 28).cyl(0.07, 0.19, 0.28, '#2b2a2a', 0, 2.43, 0, undefined, undefined, 24).dome(0.07, '#2b2a2a', 0, 2.57, 0);
      for (const y of [0.7, 1.15, 1.6]) k.cyl(0.274, 0.274, 0.018, '#8d8780', 0, y, 0, undefined, undefined, 28);
      for (const s of [-1, 1]) {
        k.cyl(0.13, 0.14, 1.15, WHITE, s * 0.39, 0.98, 0, undefined, undefined, 20).cyl(0.02, 0.13, 0.3, '#2b2a2a', s * 0.39, 1.7, 0, undefined, undefined, 20).cyl(0.142, 0.142, 0.07, ORANGE, s * 0.39, 1.3, 0, undefined, undefined, 20).cyl(0.08, 0.12, 0.12, DARK, s * 0.39, 0.36, 0);
        const fin = new THREE.BufferGeometry();
        // A swept fin on the outer side of each booster.
        fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.02, 0.26, -0.16, 0.02, 0, 0.6, 0.02, 0, 0, -0.02, 0, 0.6, -0.02, 0.26, -0.16, -0.02, 0, 0.6, 0.02, 0.26, -0.16, 0.02, 0.26, -0.16, -0.02, 0, 0.6, 0.02, 0.26, -0.16, -0.02, 0, 0.6, -0.02], 3));
        fin.computeVertexNormals();
        k.add(fin, '#3a3836', [s * 0.51, 0.5, 0], [0, s < 0 ? Math.PI : 0, 0]);
      }
      k.box(0.2, 0.1, 0.03, '#17191c', 0, 2.02, 0.23, [-0.22, 0, 0]).box(0.15, 0.035, 0.02, WARM, 0, 2.02, 0.246, [-0.22, 0, 0], 'glow').box(0.16, 0.3, 0.03, '#8d8780', 0, 0.82, 0.265).box(0.05, 0.16, 0.02, WARM, 0, 0.84, 0.285, undefined, 'glow');
      for (let i = 0; i < 6; i++) k.box(0.03, 0.05, 0.02, WARM, (i % 2 ? 1 : -1) * 0.09, 1.28 + Math.floor(i / 2) * 0.18, 0.262, undefined, 'glow');
      return { ...k.done(), top: 2.75 };
    }
    case 'solar': {
      // Two long dark panels on a steel frame, tilted to the low sun.
      base(k, 0.5, '#5d5954');
      const tilt: [number, number, number] = [0.5, 0, 0];
      for (const x of [-0.34, 0.34]) k.cyl(0.015, 0.02, 0.3, STEEL, x, 0.16, 0.16).cyl(0.015, 0.02, 0.56, STEEL, x, 0.28, -0.22).box(0.02, 0.02, 0.82, STEEL, x, 0.39, 0, tilt);
      for (const s of [-1, 1]) {
        k.box(0.47, 0.025, 0.84, '#8c8982', s * 0.243, 0.42, 0, tilt).box(0.445, 0.03, 0.81, '#101a30', s * 0.243, 0.424, 0.002, tilt);
        for (let i = -1; i <= 1; i++) k.box(0.006, 0.034, 0.81, '#5b6f94', s * 0.243 + i * 0.112, 0.4245, 0.002, tilt);
      }
      for (let i = -3; i <= 3; i++) k.box(0.92, 0.034, 0.006, '#5b6f94', 0, 0.4245 - i * 0.115 * Math.sin(0.5), i * 0.115 * Math.cos(0.5), tilt);
      return { ...k.done(), top: 0.72 };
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
      k.box(0.2, 0.07, 0.02, LAMP, 0.22, 0.2, 0.315, undefined, 'glow');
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
    case 'smelter': {
      // A squat furnace with a glowing mouth, an ore hopper and a stack.
      base(k);
      k.cyl(0.27, 0.33, 0.5, '#6e4636', -0.1, 0.31, -0.04, undefined, undefined, 10).cyl(0.2, 0.27, 0.14, '#5a382b', -0.1, 0.63, -0.04, undefined, undefined, 10);
      for (const y of [0.2, 0.44]) k.ring(0.31, 0.02, STEEL, -0.1, y, -0.04);
      k.box(0.2, 0.16, 0.06, DARK, -0.1, 0.18, 0.27).box(0.14, 0.1, 0.02, '#ff8a2a', -0.1, 0.18, 0.305, undefined, 'glow').ball(0.13, '#ff7a1a', -0.1, 0.69, -0.04, 'glow', 0.35);
      k.cyl(0.05, 0.06, 0.8, GREY, 0.2, 0.46, -0.3).cyl(0.062, 0.062, 0.05, ORANGE, 0.2, 0.8, -0.3);
      k.cyl(0.2, 0.08, 0.22, ORANGE, 0.28, 0.34, 0.1, [0, H / 2, 0], undefined, 4).box(0.05, 0.24, 0.05, STEEL, 0.28, 0.14, 0.1).box(0.26, 0.05, 0.1, '#c8d2dc', 0.18, 0.1, 0.36).box(0.26, 0.05, 0.1, '#b4bfca', 0.18, 0.15, 0.36);
      return { ...k.done(), top: 0.95 };
    }
    case 'electrolyzer': {
      base(k);
      k.box(0.74, 0.18, 0.4, WHITE, 0, 0.14, 0.2);
      for (const x of [-0.22, 0.22]) {
        k.cyl(0.15, 0.15, 0.56, x < 0 ? WHITE : '#c9dcf2', x, 0.35, -0.14).dome(0.15, x < 0 ? BLUE : ORANGE, x, 0.63, -0.14);
        k.ring(0.152, 0.014, GREY, x, 0.28, -0.14).ring(0.152, 0.014, GREY, x, 0.5, -0.14);
      }
      k.cyl(0.025, 0.025, 0.44, STEEL, 0, 0.56, -0.14, [0, 0, H]).box(0.5, 0.05, 0.02, LAMP, 0, 0.16, 0.405, undefined, 'glow');
      return { ...k.done(), top: 0.95 };
    }
    case 'habitat': {
      // A geodesic dome over a garden, on a lit metal ring, with pressure tubes for airlocks.
      k.cyl(0.52, 0.55, 0.7, '#4b4845', 0, -0.31, 0, undefined, undefined, 36).cyl(0.5, 0.52, 0.2, WHITE, 0, 0.13, 0, undefined, undefined, 36).cyl(0.505, 0.505, 0.02, '#6c6761', 0, 0.2, 0, undefined, undefined, 36);
      for (let i = 0; i < 20; i++) if (i % 5) k.box(0.07, 0.05, 0.02, WARM, Math.sin((i * Math.PI) / 10) * 0.51, 0.13, Math.cos((i * Math.PI) / 10) * 0.51, [0, (i * Math.PI) / 10, 0], 'glow');
      k.cyl(0.45, 0.45, 0.02, '#3d5a34', 0, 0.225, 0, undefined, undefined, 28).cyl(0.1, 0.13, 0.22, WHITE, 0.02, 0.33, -0.02).cyl(0.134, 0.134, 0.03, WARM, 0.02, 0.3, -0.02, undefined, 'glow').cyl(0.06, 0.1, 0.08, GREY, 0.02, 0.47, -0.02);
      for (const [x, z, r] of [[-0.24, 0.1, 0.07], [0.25, 0.12, 0.065], [0.05, 0.28, 0.055], [-0.18, -0.2, 0.08], [0.2, -0.22, 0.065], [-0.08, 0.2, 0.05], [0.3, -0.04, 0.05]]) k.ball(r, '#3f7a35', x, 0.23 + r * 0.8, z);
      geodesic(k, 0.49, 0.21, 0.8);
      for (const [x, z, a] of [[0, 0.5, 0], [0.5, 0, H]] as const) {
        k.cyl(0.1, 0.1, 0.18, STEEL, x, 0.13, z, [H, 0, a === 0 ? 0 : H]);
        k.ring(0.1, 0.016, ORANGE, x + (a ? 0.08 : 0), 0.13, z + (a ? 0 : 0.08), [0, a, 0]);
      }
      return { ...k.done(), top: 0.85 };
    }
    case 'turret': {
      // Twin cannon on a plated tower.
      base(k, 0.84);
      k.cyl(0.3, 0.36, 0.34, WHITE, 0, 0.23, 0, undefined, undefined, 12).cyl(0.33, 0.33, 0.05, '#57534e', 0, 0.42, 0, undefined, undefined, 12);
      for (let i = 0; i < 6; i++) k.box(0.05, 0.3, 0.05, '#8d8780', Math.sin((i * Math.PI) / 3) * 0.335, 0.2, Math.cos((i * Math.PI) / 3) * 0.335, [0, (i * Math.PI) / 3, 0]);
      for (let i = 0; i < 3; i++) k.box(0.09, 0.03, 0.02, WARM, Math.sin(i * 2.09 + 0.52) * 0.325, 0.28, Math.cos(i * 2.09 + 0.52) * 0.325, [0, i * 2.09 + 0.52, 0], 'glow');
      const m = new Kit().cyl(0.13, 0.17, 0.12, DARK, 0, 0.04, 0).box(0.3, 0.17, 0.36, WHITE, 0, 0.18, -0.03, [-0.06, 0, 0]).box(0.2, 0.1, 0.2, '#57534e', 0, 0.29, -0.1).box(0.31, 0.03, 0.12, ORANGE, 0, 0.21, 0.02);
      for (const s of [-1, 1]) m.box(0.07, 0.22, 0.26, GREY, s * 0.175, 0.15, -0.04).cyl(0.042, 0.05, 0.34, DARK, s * 0.08, 0.19, 0.26, [H, 0, 0]).cyl(0.026, 0.03, 0.34, '#4a4744', s * 0.08, 0.19, 0.5, [H, 0, 0]).cyl(0.04, 0.04, 0.07, DARK, s * 0.08, 0.19, 0.64, [H, 0, 0]).ball(0.026, '#ff9a3c', s * 0.08, 0.19, 0.675, 'glow');
      m.ball(0.022, LAMP, 0.1, 0.3, 0.005, 'glow').cyl(0.005, 0.006, 0.2, DARK, -0.08, 0.42, -0.16, undefined, undefined, 5);
      return { ...k.done(), moving: { ...m.done(), at: [0, 0.44, 0] }, top: 0.95 };
    }
    case 'robotbay': {
      base(k);
      const roof = new THREE.CylinderGeometry(0.4, 0.4, 0.8, 24, 1, false, 0, Math.PI);
      k.add(roof, WHITE, [0, 0.06, -0.04], [0, H, H]).box(0.5, 0.3, 0.02, DARK, 0, 0.2, 0.37).box(0.4, 0.22, 0.02, WARM, 0, 0.17, 0.375, undefined, 'glow');
      k.ring(0.41, 0.022, ORANGE, 0, 0.06, 0.36, [0, 0, 0]).ring(0.41, 0.022, '#6c6761', 0, 0.06, -0.1, [0, 0, 0]).ring(0.41, 0.022, '#6c6761', 0, 0.06, -0.36, [0, 0, 0]);
      k.box(0.5, 0.02, 0.14, '#ffe066', 0, 0.07, 0.43);
      return { ...k.done(), top: 0.7 };
    }
    case 'lab': {
      base(k);
      k.cyl(0.36, 0.4, 0.26, WHITE, 0, 0.18, 0.04, undefined, undefined, 6).cyl(0.37, 0.37, 0.05, '#4d6e8c', 0, 0.27, 0.04, undefined, undefined, 6).cyl(0.2, 0.3, 0.1, WHITE, 0, 0.35, 0.04, undefined, undefined, 6);
      k.cyl(0.375, 0.385, 0.05, LAMP, 0, 0.17, 0.04, undefined, 'glow', 6);
      const dish = new THREE.SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, 0, 1.0);
      const m = new Kit().cyl(0.015, 0.02, 0.2, STEEL, 0, 0.05, 0).add(dish, WHITE, [0, 0.32, 0.12], [-2.2, 0, 0]).ball(0.025, '#ff6b6b', 0, 0.26, 0.2, 'glow');
      mast(k, 0.36, -0.36, 1.25);
      return { ...k.done(), moving: { ...m.done(), at: [0, 0.42, -0.02] }, top: 1.45 };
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
    case 'outpost': {
      // A field camp: an orange pressure tent, a drill mast, a small panel and a lit beacon on a pole.
      base(k);
      k.dome(0.3, '#e8792b', -0.14, 0.06, 0.12, undefined, 0.85).ring(0.3, 0.025, WHITE, -0.14, 0.07, 0.12).box(0.14, 0.17, 0.08, WHITE, -0.14, 0.14, 0.4).box(0.08, 0.1, 0.02, WARM, -0.14, 0.14, 0.445, undefined, 'glow');
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.012, 0.018, 0.74, STEEL, 0.25 + x * 0.06, 0.42, -0.24 + z * 0.06, [-z * 0.12, 0, x * 0.12]);
      k.cyl(0.025, 0.025, 0.8, DARK, 0.25, 0.4, -0.24).box(0.14, 0.07, 0.14, ORANGE, 0.25, 0.8, -0.24);
      k.box(0.34, 0.02, 0.24, '#173a78', -0.22, 0.36, -0.3, [0.5, 0, 0]).cyl(0.015, 0.015, 0.3, STEEL, -0.22, 0.2, -0.3);
      k.box(0.16, 0.14, 0.14, '#f3e6cf', 0.28, 0.13, 0.2).box(0.14, 0.12, 0.12, '#d9c8a8', 0.3, 0.26, 0.21);
      mast(k, 0.38, 0.38, 1.05, 0.06);
      return { ...k.done(), top: 1.25 };
    }
    case 'berm': {
      // Heaped regolith and rock, wide enough to run into the next segment, so a line reads as one bank.
      k.add(heap(0.72, 0.6, 1), '#8a4a33', [0, -0.06, 0]).add(heap(0.42, 0.72, 2), '#985740', [-0.2, 0.06, 0.14]).add(heap(0.38, 0.75, 3), '#7d412d', [0.26, 0.05, -0.12]);
      for (const [x, z, r] of [[-0.46, 0.46, 0.13], [0.34, 0.5, 0.1], [0.56, 0.16, 0.11], [-0.55, -0.2, 0.1], [0.1, -0.55, 0.12]]) k.add(heap(r, 0.8, 5 + x), '#6f3a2a', [x, 0.06, z]);
      return { ...k.done(), top: 0.5 };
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

/**
 * The humanoid robot. The body is always the same; each upgrade adds its own
 * hardware, so a robot's job can be read from its outline: yellow shoulders
 * and claws (construction), an orange drill for a forearm (mining), a teal
 * pack frame on the back (cargo), blue lit knees and calves (servos). A
 * weapon module is a red gun on the shoulder.
 */
function robot(tools: readonly Tool[], armed: boolean, turned = false): Model {
  const has = (t: Tool) => tools.includes(t);
  const k = new Kit();
  // Turned: the same humanoid, its paint fouled, its lamps red (hostile), dark growth over its back.
  const skin = turned ? '#6c645c' : WHITE;
  const lamp = turned ? EYE : LAMP;
  // Torso, hips and head with a dark visor.
  k.box(0.17, 0.07, 0.12, DARK, 0, 0.36, 0).box(0.14, 0.08, 0.1, GREY, 0, 0.43, 0).box(0.24, 0.18, 0.15, skin, 0, 0.55, 0).box(0.1, 0.06, 0.02, lamp, 0, 0.57, 0.078, undefined, 'glow');
  k.cyl(0.03, 0.035, 0.05, DARK, 0, 0.665, 0).ball(0.085, skin, 0, 0.75, 0, undefined, 1.08).ball(0.07, '#10161d', 0, 0.75, 0.027).box(0.08, 0.014, 0.02, lamp, 0, 0.757, 0.09, undefined, 'glow');
  k.box(0.17, 0.15, 0.06, GREY, 0, 0.55, -0.1);
  if (has('construction')) for (const s of [-1, 1]) k.box(0.1, 0.07, 0.15, '#ffc928', s * 0.17, 0.65, 0);
  if (has('mining')) k.box(0.25, 0.05, 0.16, '#ff7f2e', 0, 0.5, 0).ball(0.025, '#ffe08a', 0, 0.85, 0.05, 'glow');
  if (has('cargo')) {
    k.box(0.3, 0.02, 0.2, '#2cc4b4', 0, 0.42, -0.2).box(0.3, 0.34, 0.02, '#2cc4b4', 0, 0.58, -0.135);
    for (const s of [-1, 1]) k.box(0.02, 0.36, 0.02, '#2cc4b4', s * 0.14, 0.6, -0.29);
  }
  if (armed) k.cyl(0.028, 0.03, 0.3, DARK, 0.15, 0.75, 0.05, [H, 0, 0]).box(0.07, 0.07, 0.12, '#d8343f', 0.15, 0.74, -0.04).ball(0.022, '#ff6b5e', 0.15, 0.75, 0.205, 'glow');
  const limbs: NonNullable<Model['limbs']> = [];
  for (const s of [-1, 1] as const) {
    const leg = new Kit().cyl(0.042, 0.036, 0.17, skin, 0, -0.085, 0, undefined, undefined, 10).ball(0.036, DARK, 0, -0.17, 0).cyl(0.034, 0.028, 0.14, has('servos') ? '#4b93ff' : GREY, 0, -0.24, 0, undefined, undefined, 10).box(0.06, 0.035, 0.12, DARK, 0, -0.32, 0.02);
    if (has('servos')) leg.ring(0.042, 0.012, '#8fd0ff', 0, -0.17, 0, undefined, 'glow');
    limbs.push({ ...leg.done(), at: [s * 0.065, 0.34, 0], arm: false, phase: s });
    const arm = new Kit().ball(0.042, DARK, 0, 0, 0).cyl(0.03, 0.027, 0.14, skin, 0, -0.08, 0, undefined, undefined, 10).ball(0.028, DARK, 0, -0.155, 0);
    if (has('mining') && s === 1) arm.cyl(0.045, 0.05, 0.1, '#ff7f2e', 0, -0.21, 0).cyl(0.045, 0.004, 0.17, STEEL, 0, -0.34, 0, undefined, undefined, 8);
    else {
      arm.cyl(0.027, 0.024, 0.12, has('construction') ? '#ffc928' : skin, 0, -0.22, 0, undefined, undefined, 10);
      if (has('construction')) arm.box(0.02, 0.08, 0.05, DARK, -0.025, -0.32, 0).box(0.02, 0.08, 0.05, DARK, 0.025, -0.32, 0);
      else arm.ball(0.028, DARK, 0, -0.295, 0);
    }
    limbs.push({ ...arm.done(), at: [s * 0.155, 0.62, 0], arm: true, phase: s === 1 ? -1 : 1 });
  }
  if (turned) {
    for (let i = 0; i < 4; i++) k.add(new THREE.ConeGeometry(0.022, 0.2, 5), SPINE, [(i % 2 ? 1 : -1) * 0.05, 0.5 + i * 0.07, -0.16], [-0.7, 0, (i % 2 ? -1 : 1) * 0.3]);
    for (const s of [-1, 1]) k.cyl(0.012, 0.012, 0.42, CHITIN, s * 0.09, 0.52, 0.05, [0.2, 0, s * 0.5], undefined, 5);
  }
  return { ...k.done(), limbs, top: 0.95 };
}

/** Three stones stacked by a robot nobody sent. */
function cairn(): Model {
  const k = new Kit().ball(0.11, '#6b5446', 0, 0.06, 0, undefined, 0.6).ball(0.08, '#7a6152', 0.01, 0.15, 0.01, undefined, 0.65).ball(0.055, '#5e4a3e', -0.01, 0.22, 0, undefined, 0.7);
  return { ...k.done(), top: 0.3 };
}

/** The scout rover: an armoured hull on six heavy wheels, a camera mast, an arm and an antenna. */
function rover(): Model {
  const k = new Kit();
  for (const [z, r] of [[-0.38, 0.145], [-0.02, 0.145], [0.36, 0.16]]) for (const s of [-1, 1]) {
    wheel(k, s * 0.33, z, r, 0.13);
    k.box(0.035, 0.035, 0.22, '#4a4642', s * 0.25, 0.25, z + (z > 0 ? -0.08 : 0.08), [z > 0 ? 0.6 : -0.6, 0, 0]).cyl(0.02, 0.02, 0.16, STEEL, s * 0.25, 0.17, z, [0, 0, H], undefined, 8);
  }
  // Hull: a belly tray, sloped sides and a stepped deck.
  k.box(0.4, 0.1, 0.84, '#4a4642', 0, 0.27, 0).box(0.46, 0.12, 0.74, WHITE, 0, 0.36, -0.02).box(0.36, 0.08, 0.5, WHITE, 0, 0.455, -0.1).box(0.4, 0.1, 0.16, WHITE, 0, 0.35, 0.38, [0.5, 0, 0]);
  for (const s of [-1, 1]) k.box(0.02, 0.07, 0.6, '#8d8780', s * 0.236, 0.36, -0.04).box(0.1, 0.04, 0.16, '#8d8780', s * 0.12, 0.505, -0.2).box(0.05, 0.04, 0.02, LAMP, s * 0.15, 0.37, 0.455, undefined, 'glow').box(0.04, 0.025, 0.02, BEACON, s * 0.16, 0.37, -0.395, undefined, 'glow');
  k.box(0.3, 0.012, 0.22, '#101a30', 0, 0.502, 0.02).box(0.47, 0.025, 0.1, ORANGE, 0, 0.385, -0.28).box(0.16, 0.1, 0.12, '#57534e', -0.08, 0.53, -0.3);
  // Mast with a two-eyed camera head.
  k.cyl(0.024, 0.034, 0.3, '#57534e', 0.06, 0.63, 0.14).cyl(0.036, 0.036, 0.05, DARK, 0.06, 0.7, 0.14).box(0.25, 0.11, 0.13, WHITE, 0.06, 0.83, 0.15).box(0.2, 0.07, 0.02, DARK, 0.06, 0.83, 0.222);
  for (const s of [-1, 1]) k.cyl(0.03, 0.03, 0.03, '#15181b', 0.06 + s * 0.055, 0.83, 0.235, [H, 0, 0]).ball(0.017, LAMP, 0.06 + s * 0.055, 0.83, 0.247, 'glow');
  k.cyl(0.004, 0.008, 0.5, DARK, -0.18, 0.74, -0.28, undefined, undefined, 5).ball(0.014, BEACON, -0.18, 1, -0.28, 'glow');
  k.cyl(0.018, 0.018, 0.2, STEEL, -0.16, 0.4, 0.46, [1.2, 0, 0]).cyl(0.016, 0.016, 0.16, STEEL, -0.16, 0.33, 0.58, [0.4, 0, 0]).box(0.06, 0.05, 0.06, DARK, -0.16, 0.25, 0.61);
  return { ...k.done(), top: 1.05 };
}

/** The entry capsule: a heat shield below, a blunt cone above. */
function capsule(): Model {
  const k = new Kit();
  k.add(new THREE.SphereGeometry(1.05, 32, 8, 0, Math.PI * 2, Math.PI * 0.76, Math.PI * 0.24), '#5a3a28', [0, 0.62, 0]).cyl(0.72, 0.74, 0.08, '#8b5a3c', 0, -0.12, 0, undefined, undefined, 32);
  k.cyl(0.42, 0.72, 0.42, WHITE, 0, 0.13, 0, undefined, undefined, 32).cyl(0.2, 0.42, 0.26, WHITE, 0, 0.47, 0, undefined, undefined, 32).cyl(0.2, 0.2, 0.08, ORANGE, 0, 0.62, 0, undefined, undefined, 24);
  for (let i = 0; i < 6; i++) k.box(0.09, 0.12, 0.02, DARK, Math.sin((i * Math.PI) / 3) * 0.59, 0.12, Math.cos((i * Math.PI) / 3) * 0.59, [-0.62, 0, 0]);
  return { ...k.done(), top: 0.7 };
}
/** Parachute and its lines; the origin is where it ties to the capsule. */
function chute(): Model {
  const k = new Kit();
  const r = 2;
  const up = 4.6;
  for (let i = 0; i < 16; i++) {
    const g = new THREE.SphereGeometry(r, 3, 10, (i * Math.PI) / 8, Math.PI / 8, 0.12, Math.PI / 2 - 0.12);
    g.scale(1, 0.62, 1);
    k.add(g, i % 2 ? ORANGE : WHITE, [0, up, 0]);
    const a = (i * Math.PI) / 8;
    const end = new THREE.Vector3(-Math.cos(a) * r, up, Math.sin(a) * r);
    const from = new THREE.Vector3(0, 0.62, 0);
    const line = new THREE.CylinderGeometry(0.008, 0.008, end.distanceTo(from), 3);
    line.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(from).normalize()));
    k.add(line, '#d8d2c8', end.add(from).multiplyScalar(0.5).toArray());
  }
  return { ...k.done(), top: up + 1.3 };
}
/** The stage that lowers the rover on cables. */
function descentStage(): Model {
  const k = new Kit();
  k.box(0.62, 0.12, 0.62, WHITE, 0, 0.1, 0).box(0.5, 0.05, 0.5, ORANGE, 0, 0.18, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.ball(0.13, STEEL, x * 0.17, 0.25, z * 0.17).box(0.07, 0.06, 0.34, GREY, x * 0.38, 0.06, z * 0.38, [0, (x * z * Math.PI) / 4, 0]).cyl(0.04, 0.07, 0.13, DARK, x * 0.46, 0, z * 0.46, [-z * 0.3, 0, x * 0.3]);
  return { ...k.done(), top: 0.4 };
}

const HIDE = '#2b2a2d';
const CHITIN = '#151619';
const SPINE = '#8a2a24';
const EYE = '#ff3a2a';

export type CreatureShape = AlienKind | 'observer';

/** Creatures are told apart by silhouette: crawler spiny and six-legged, runner a narrow blade, brute a horned dome, spitter a raised tail with a green sac, watcher a floating eye. */
function creature(kind: CreatureShape): Model {
  const k = new Kit();
  /** Arched, jointed legs: up and out from the body, then a long spike down to the ground. */
  const legs = (n: number, reach: number, thick: number, knee = 0.36) => {
    const up = new THREE.Vector3(0, 1, 0);
    const bone = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
      const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()));
      k.add(g, CHITIN, a.clone().add(b).multiplyScalar(0.5).toArray());
    };
    for (let i = 0; i < n; i++) {
      for (const s of [-1, 1]) {
        const fan = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.9; // front legs reach forward, hind legs back
        const hip = new THREE.Vector3(s * 0.06, 0.2, fan * 0.09);
        const k1 = new THREE.Vector3(s * reach * 0.62 * Math.cos(fan * 0.6), knee, fan * reach * 0.5);
        const foot = new THREE.Vector3(s * reach * 1.15 * Math.cos(fan * 0.6), 0, fan * reach * 0.95);
        bone(hip, k1, thick, thick * 0.85);
        bone(k1, foot, thick * 0.9, 0.004);
        k.ball(thick * 1.25, SPINE, k1.x, k1.y, k1.z);
      }
    }
  };
  if (kind === 'turned') return robot([], false, true);
  if (kind === 'observer') {
    k.ball(0.15, '#1d4a4c', 0, 0.5, 0, undefined, 0.75).ball(0.08, LIFE, 0, 0.5, 0.1, 'glow').ring(0.2, 0.01, LIFE, 0, 0.5, 0, undefined, 'glow');
    for (let i = 0; i < 3; i++) k.cyl(0.012, 0.002, 0.28, '#2a7a78', Math.cos(i * 2.1) * 0.08, 0.3, Math.sin(i * 2.1) * 0.08, undefined, undefined, 5);
    return { ...k.done(), top: 0.75 };
  }
  if (kind === 'runner') {
    legs(2, 0.3, 0.018, 0.34);
    k.add(new THREE.ConeGeometry(0.1, 0.56, 5), HIDE, [0, 0.2, 0.08], [H, 0, 0]).add(new THREE.ConeGeometry(0.05, 0.3, 4), SPINE, [0, 0.27, -0.2], [-1, 0, 0]);
    k.ball(0.022, EYE, -0.04, 0.23, 0.17, 'glow').ball(0.022, EYE, 0.04, 0.23, 0.17, 'glow');
    return { ...k.done(), top: 0.45 };
  }
  if (kind === 'brute') {
    legs(3, 0.5, 0.04, 0.5);
    k.dome(0.3, HIDE, 0, 0.12, -0.04, undefined, 1.05).dome(0.31, CHITIN, 0, 0.2, -0.09, undefined, 0.85).ball(0.14, HIDE, 0, 0.2, 0.26);
    for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.04, 0.26, 6), '#6b625c', [s * 0.1, 0.28, 0.4], [1.1, 0, -s * 0.3]).ball(0.026, EYE, s * 0.06, 0.24, 0.385, 'glow').ball(0.04, EYE, s * 0.12, 0.42, 0.02, 'glow').ball(0.03, EYE, s * 0.17, 0.35, -0.12, 'glow');
    return { ...k.done(), top: 0.65 };
  }
  if (kind === 'spitter') {
    legs(3, 0.34, 0.022, 0.36);
    k.ball(0.14, HIDE, 0, 0.2, 0.06, undefined, 0.8).ball(0.11, CHITIN, 0, 0.26, -0.12).ball(0.085, HIDE, 0, 0.4, -0.2).ball(0.1, '#9cf03f', 0, 0.54, -0.12);
    k.ball(0.022, '#d8ff8a', -0.05, 0.25, 0.18, 'glow').ball(0.022, '#d8ff8a', 0.05, 0.25, 0.18, 'glow');
    return { ...k.done(), top: 0.75 };
  }
  legs(4, 0.36, 0.022, 0.38);
  k.ball(0.17, HIDE, 0, 0.2, -0.04, undefined, 0.8).ball(0.1, CHITIN, 0, 0.19, 0.16);
  for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.025, 0.18, 5), SPINE, [(i % 2 ? 1 : -1) * 0.05 * (i > 0 ? 1 : 0), 0.38, -0.16 + i * 0.07], [-0.4, 0, 0]);
  k.ball(0.024, EYE, -0.045, 0.22, 0.24, 'glow').ball(0.024, EYE, 0.045, 0.22, 0.24, 'glow');
  return { ...k.done(), top: 0.55 };
}

/** Glowing caps on thin stems, like mushrooms: living light around the burrows. */
function caps(k: Kit, spots: [number, number, number][]): Kit {
  for (const [x, z, h] of spots) k.cyl(0.012, 0.022, h, '#2a6d6a', x, h / 2, z, [x * 0.2, 0, -z * 0.2], undefined, 6).dome(h * 0.46, LIFE, x, h, z, 'glow', 0.42).dome(h * 0.2, '#1a8f88', x, h + h * 0.135, z, undefined, 0.4);
  return k;
}
/** A burrow: ribbed arches leaning over a shaft of turquoise light, rising out of a mound. */
function nest(): Model {
  const k = new Kit();
  k.add(heap(0.95, 0.42, 4), '#5a3327', [0, -0.02, 0]).cyl(0.34, 0.34, 0.03, '#0a1a1c', 0, 0.38, 0).cyl(0.22, 0.3, 0.03, LIFE, 0, 0.395, 0, undefined, 'glow').add(new THREE.ConeGeometry(0.12, 1.1, 8, 1, true), '#1c8f86', [0, 0.9, 0], [0, 0, 0], 'glass');
  for (let i = 0; i < 5; i++) {
    // Each arch is a tapering rib that curls in over the shaft, with a lit vein along its inner side.
    const a = (i * Math.PI * 2) / 5 + 0.2;
    const reach = 0.92 - (i % 2) * 0.14;
    const tall = 1.25 + (i % 3) * 0.3;
    const at = (t: number, off = 0) => { const b = a + t * 0.4; const r = reach * Math.cos(t * 1.4) - off; return new THREE.Vector3(Math.cos(b) * r, Math.sin(t * 1.5) * tall, Math.sin(b) * r); };
    const n = 7;
    for (let j = 0; j < n; j++) {
      const p = at(j / n);
      const q = at((j + 1) / n);
      const thick = 0.15 * (1 - (j / n) * 0.8);
      const g = new THREE.CylinderGeometry(thick * 0.84, thick, p.distanceTo(q) * 1.12, 7);
      g.scale(0.72, 1, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
      k.add(g, j % 2 ? '#22363a' : '#1a292d', p.clone().add(q).multiplyScalar(0.5).toArray());
    }
    const vein = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0.05, 0.25, 0.45, 0.65, 0.85].map((t) => at(t, 0.11 * (1 - t * 0.7)))), 14, 0.016, 5);
    k.add(vein, LIFE, [0, 0, 0], undefined, 'glow');
  }
  caps(k, [[0.95, 0.4, 0.42], [1.1, 0.12, 0.24], [-0.85, 0.7, 0.36], [-1.05, -0.4, 0.28], [0.35, -1.05, 0.4], [0.1, 1.1, 0.24], [-0.3, 1.02, 0.34]]);
  for (let i = 0; i < 9; i++) strand(k, i * 0.7, 0.85, 1.35 + (i % 3) * 0.2, 0.05, 7, 0.012);
  return { ...k.done(), top: 1.6 };
}
/** A buried signal: a dark shard with a pulsing seam, half out of the ground. */
function signal(): Model {
  const k = new Kit().add(heap(0.32, 0.35, 8), '#7a4432', [0, 0, 0]).add(new THREE.OctahedronGeometry(0.2, 0).scale(0.7, 1.9, 0.7), '#1a2224', [0.02, 0.26, 0], [0.18, 0.4, -0.22]);
  for (const y of [0.16, 0.3, 0.42]) k.ring(0.135 - y * 0.12, 0.011, LIFE, 0.02 + y * 0.18, y + 0.03, -y * 0.1, [H - 0.2, 0.2, 0], 'glow');
  return { ...k.done(), top: 0.75 };
}
/** Standing stones in a ring, with a lit groove on their inner side. */
function stones(): Model {
  const k = new Kit().cyl(0.3, 0.3, 0.015, '#3d2a24', 0, 0.02, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const h = 0.26 + (i % 3) * 0.09;
    k.add(new THREE.BoxGeometry(0.13, h, 0.09), i % 2 ? '#5b4238' : '#6a4d40', [Math.cos(a) * 0.44, h / 2 - 0.02, Math.sin(a) * 0.44], [Math.sin(a) * 0.12, H - a, -Math.cos(a) * 0.12]);
    k.box(0.02, h * 0.5, 0.012, LIFE, Math.cos(a) * 0.385, h * 0.5, Math.sin(a) * 0.385, [0, H - a, 0], 'glow');
  }
  return { ...k.done(), top: 0.6 };
}
/** Strands of living light coming up through the ground. */
function strand(k: Kit, a: number, r0: number, r1: number, lift: number, seg = 7, thick = 0.014): Kit {
  const pts = Array.from({ length: seg }, (_, i) => { const t = i / (seg - 1); const b = a + Math.sin(t * 5 + a * 3) * 0.35; const r = r0 + (r1 - r0) * t; return new THREE.Vector3(Math.cos(b) * r, 0.02 + Math.sin(t * Math.PI) * lift, Math.sin(b) * r); });
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg * 3, thick, 5);
  return k.add(g, LIFE, [0, 0, 0], undefined, 'glow');
}
function filaments(): Model {
  const k = new Kit().add(heap(0.3, 0.3, 12), '#6b3a2b', [0, -0.02, 0]);
  for (let i = 0; i < 8; i++) strand(k, i * 0.785, 0.08, 0.5 + (i % 3) * 0.12, 0.1 + (i % 2) * 0.1);
  caps(k, [[0.28, 0.24, 0.26], [-0.3, 0.12, 0.2], [0.02, -0.34, 0.3], [-0.16, -0.12, 0.15]]);
  return { ...k.done(), top: 0.5 };
}
/** An opening onto what lies under Mars: a lit shaft in broken ground, with ribs older than the rock curving over it. */
function opening(): Model {
  const k = new Kit();
  k.cyl(0.62, 0.62, 0.02, '#071416', 0, 0.05, 0).cyl(0.4, 0.5, 0.02, LIFE, 0, 0.065, 0, undefined, 'glow').cyl(0.2, 0.24, 0.02, '#e8fffb', 0, 0.08, 0, undefined, 'glow');
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    k.add(heap(0.2 + (i % 4) * 0.05, 0.75, i + 40), i % 2 ? '#5e2c1f' : '#7d4230', [Math.cos(a) * (0.74 + (i % 3) * 0.05), 0.02, Math.sin(a) * (0.74 + (i % 3) * 0.05)]);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + (i % 2) * 0.22;
    const h = 1 + (i % 3) * 0.28;
    const at = (r: number, y: number, t: number) => new THREE.Vector3(Math.cos(a + t) * r, y, Math.sin(a + t) * r);
    const curve = new THREE.CatmullRomCurve3([at(0.72, -0.05, 0), at(0.82, h * 0.45, 0.08), at(0.62, h * 0.85, 0.2), at(0.24, h, 0.42)]);
    k.add(new THREE.TubeGeometry(curve, 18, 0.055, 7), CHITIN, [0, 0, 0]);
    const vein = new THREE.CatmullRomCurve3([at(0.66, 0, 0), at(0.75, h * 0.45, 0.08), at(0.56, h * 0.84, 0.2), at(0.24, h - 0.05, 0.42)]);
    k.add(new THREE.TubeGeometry(vein, 18, 0.014, 5), LIFE, [0, 0, 0], undefined, 'glow');
  }
  for (let i = 0; i < 9; i++) strand(k, i * 0.698, 0.5, 1.15 + (i % 3) * 0.2, 0.09, 7, 0.013);
  return { ...k.done(), top: 1.5 };
}
/** The web over a robot that was taken. It lies along z, like the robot under it. */
function wrap(): Model {
  const k = new Kit();
  for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.19, 0.012, 5, 16, Math.PI * 1.1), LIFE, [0, 0.06, -0.42 + i * 0.16], [0, i % 2 ? 0.35 : -0.35, 0], 'glow');
  for (let i = 0; i < 7; i++) strand(k, i * 0.9, 0.16, 0.6 + (i % 3) * 0.14, 0.06, 7, 0.011);
  return { ...caps(k, [[0.42, 0.3, 0.2], [-0.46, -0.1, 0.16]]).done(), top: 0.5 };
}
/** Drag marks in the dust: two shallow grooves, along z. */
function drag(): Model {
  const k = new Kit();
  for (const s of [-1, 1]) k.box(0.07, 0.012, 0.5, '#5a2c1f', s * 0.1, 0.02, 0).box(0.03, 0.02, 0.46, '#a8674a', s * 0.155, 0.022, 0);
  return { ...k.ball(0.018, LIFE, 0.03, 0.03, 0.1, 'glow').done(), top: 0.1 };
}
/** A marker where a core was taken: a pole with a pennant, pale for frost and rust-red for iron. */
function flag(color: string): Model {
  const k = new Kit().cyl(0.012, 0.016, 0.55, STEEL, 0, 0.27, 0, undefined, undefined, 6).box(0.2, 0.11, 0.01, color, 0.11, 0.48, 0).cyl(0.06, 0.08, 0.03, DARK, 0, 0.015, 0, undefined, undefined, 10).cyl(0.045, 0.045, 0.02, '#1a1210', 0.2, 0.012, 0.12, undefined, undefined, 10);
  return { ...k.done(), top: 0.6 };
}
/** A pressure tube between two buildings side by side; it runs along x. */
function tube(): Model {
  const k = new Kit().cyl(0.065, 0.065, 0.5, STEEL, 0, 0.12, 0, [0, 0, H], undefined, 14);
  for (const x of [-0.12, 0, 0.12]) k.ring(0.068, 0.01, '#57534e', x, 0.12, 0, [0, H, 0]);
  return { ...k.done(), top: 0.2 };
}
/** A tunnel mouth: a torn-up rim of rock around a glowing shaft, with a few young spines. */
function tunnel(): Model {
  const k = new Kit();
  k.cyl(0.34, 0.34, 0.02, '#0a1a1c', 0, 0.09, 0).cyl(0.2, 0.26, 0.02, LIFE, 0, 0.1, 0, undefined, 'glow');
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    k.add(heap(0.2 + (i % 3) * 0.05, 0.9, i + 3), i % 2 ? '#6b3122' : '#83432f', [Math.cos(a) * 0.47, 0.06, Math.sin(a) * 0.47]);
    if (i % 3 === 0) k.add(new THREE.ConeGeometry(0.05, 0.42, 6), CHITIN, [Math.cos(a + 0.3) * 0.42, 0.3, Math.sin(a + 0.3) * 0.42], [-Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4]);
  }
  return { ...k.done(), top: 0.7 };
}
/** Ground being pushed up from below, before the mouth opens. */
function tremor(): Model {
  const k = new Kit();
  // Broken slabs tilted outward round a low swelling, and loose clods: churned soil, nothing alive.
  k.add(heap(0.55, 0.22, 2), '#8f4c35', [0, -0.03, 0]);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + (i % 2) * 0.3;
    const r = 0.36 + (i % 3) * 0.07;
    k.box(0.34 - (i % 3) * 0.05, 0.07, 0.24, i % 2 ? '#7a3d2b' : '#9a5539', Math.cos(a) * r, 0.08, Math.sin(a) * r, [0.3 * Math.sin(a), -a + 0.4 * (i % 2), -0.35 * Math.cos(a)]);
  }
  for (let i = 0; i < 9; i++) k.add(heap(0.05 + (i % 4) * 0.015, 0.8, i + 20), '#6b3122', [Math.cos(i * 2.4) * (0.5 + (i % 4) * 0.12), 0.02, Math.sin(i * 2.4) * (0.5 + (i % 4) * 0.12)]);
  return { ...k.done(), top: 0.5 };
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
export const robotModel = (tools: readonly Tool[], armed = false) => cached(`r:${[...tools].sort().join('+')}${armed ? '!' : ''}`, () => robot(tools, armed));
export const shipModel = () => cached('ship', () => building('lander', false));
export const roverModel = () => cached('rover', rover);
export const capsuleModel = () => cached('capsule', capsule);
export const chuteModel = () => cached('chute', chute);
export const descentStageModel = () => cached('stage', descentStage);
export const creatureModel = (k: CreatureShape) => cached('a:' + k, () => creature(k));
export const nestModel = () => cached('nest', nest);
export const tunnelModel = (open: boolean) => (open ? cached('tunnel', tunnel) : cached('tremor', tremor));
export const anomalyModel = (k: AnomalyKind) => cached('n:' + k, { signal, stones, filaments }[k]);
export const openingModel = () => cached('opening', opening);
export const wrapModel = () => cached('wrap', wrap);
export const dragModel = () => cached('drag', drag);
export const flagModel = (frost: boolean) => cached('flag' + frost, () => flag(frost ? '#bfe6f5' : '#c2512c'));
export const tubeModel = () => cached('tube', tube);
export const ruinModel = () => cached('ruin', ruin);
export const specimenModel = () => cached('specimen', specimen);
export const cairnModel = () => cached('cairn', cairn);

/** Wear for every painted surface, worked out in the shader: grime in patches, panel seams on pale paint, rust-coloured dust near the ground. */
function worn(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt;
        float wHash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float wNoise(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wGrime = wNoise(vAt * 9.0 + 3.0) * 0.6 + wNoise(vAt * 31.0) * 0.4;
        float wPale = smoothstep(0.25, 0.6, dot(diffuseColor.rgb, vec3(0.33)));
        // Panel seams: across flat walls in both directions, only round and round on curved ones, none on small parts.
        vec3 wFace = abs(normalize(cross(dFdx(vAt), dFdy(vAt))));
        float wFlat = smoothstep(0.985, 0.998, max(wFace.x, max(wFace.y, wFace.z)));
        vec3 wSeam = abs(fract(vAt * vec3(4.0, 5.0, 4.0) + 0.5) - 0.5) + vec3(wFace.x, wFace.y, wFace.z) * 0.6 + vec3(1.0, 0.0, 1.0) * (1.0 - wFlat);
        float wLine = 1.0 - smoothstep(0.012, 0.034, min(wSeam.x, min(wSeam.y, wSeam.z)));
        diffuseColor.rgb *= mix(0.68, 1.08, wGrime) * (1.0 - wLine * wPale * 0.34);
        // Paint worn off the edges of pale panels, next to the seams.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.15), wPale * smoothstep(0.7, 0.82, wNoise(vAt * 23.0 + 9.0)) * 0.22);
        float wDust = smoothstep(0.42, 0.0, vAt.y) * (0.25 + 0.5 * wGrime);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.17, 0.08), wDust * 0.62);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (wGrime - 0.5) * 0.5 + wDust * 0.3, 0.2, 1.0);');
  };
  return mat;
}

export const MATERIALS = {
  body: worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.22 })),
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
  private limbs: { group: THREE.Group; arm: boolean; phase: number }[] = [];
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
    for (const l of model.limbs ?? []) {
      const group = new THREE.Group();
      group.position.set(...l.at);
      fill(l, group);
      this.root.add(group);
      this.limbs.push({ group, arm: l.arm, phase: l.phase });
    }
  }

  /**
   * Poses the limbs. `walk` is the stride angle (0 = standing), `speed` 0–1
   * how wide it is, and `work` swings both arms at something in front.
   */
  pose(walk: number, speed: number, work: number): void {
    for (const l of this.limbs) {
      const swing = Math.sin(walk) * l.phase * speed * (l.arm ? 0.55 : 0.7);
      l.group.rotation.x = l.arm && work ? -1.15 + Math.sin(work + l.phase) * 0.4 : swing;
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
