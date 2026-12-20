// The Martian ground, from the match's seed and world: gentle relief, the world's
// craters and its mountain on the playable map, canyon walls to the north, east
// and west (highest behind the mountain), and a drop to the south so nothing stands between the camera and the
// colony. Purely visual: the engine's map stays flat.
//
// World units are tiles: x = east, z = south, y = up.

import * as THREE from 'three';
import { MAP_H, MAP_W } from '../../engine/constants.ts';
import type { Game } from '../../engine/game.ts';
import { LANDER_CX, LANDER_CY, MOUNTAIN, type World } from '../../engine/world.ts';
import { SECTOR_TILES } from '../view.ts';

/** Tiles of scenery around the playable map. */
const MARGIN = 46;

// ---------- noise ----------

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Value noise, 0–1. With `period`, it repeats every `period` cells (for tiling textures). */
function noise(x: number, y: number, s: number, period = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = (n: number) => (period ? ((n % period) + period) % period : n);
  return mix(
    mix(hash(w(xi), w(yi), s), hash(w(xi + 1), w(yi), s), u),
    mix(hash(w(xi), w(yi + 1), s), hash(w(xi + 1), w(yi + 1), s), u),
    v,
  );
}
function fbm(x: number, y: number, s: number, octaves: number, period = 0): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    const k = 2 ** i;
    sum += amp * noise(x * k, y * k, s + i * 17, period * k);
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}

/** Flat ledges joined by steep risers: what makes a slope read as a cliff. */
function terrace(h: number, step: number): number {
  const k = h / step;
  const f = Math.floor(k);
  return (f + smooth(0.5, 1, k - f)) * step;
}

interface Crater { x: number; z: number; r: number; d: number }

// ---------- height ----------

export class Heights {
  private craters: Crater[] = [];

  /** How far inside the mountain each tile is (0 = outside), in tiles. */
  private inside = new Float32Array(MAP_W * MAP_H);

  constructor(readonly seed: number, private world: World) {
    for (const c of world.craters) this.craters.push({ x: c.x / 100, z: c.y / 100, r: c.r / 100, d: 0.22 + (c.r / 100) * 0.085 });
    for (const t of world.mountainTiles) {
      let d = 12;
      for (let z = Math.max(0, t.ty - 12); z < Math.min(MAP_H, t.ty + 13); z++)
        for (let x = Math.max(0, t.tx - 12); x < Math.min(MAP_W, t.tx + 13); x++)
          if (world.ground[z * MAP_W + x] !== MOUNTAIN) d = Math.min(d, Math.hypot(x - t.tx, z - t.ty));
      this.inside[t.ty * MAP_W + t.tx] = d;
    }
    for (let i = 0; i < 12; i++) {
      const side = i % 3; // west, east, north
      const along = hash(i, 4, seed) * MAP_H;
      const out = 8 + hash(i, 5, seed) * 26;
      const r = 3 + hash(i, 6, seed) * 4;
      this.craters.push({ x: side === 0 ? -out : side === 1 ? MAP_W + out : along, z: side === 2 ? -out : along, r, d: r * 0.22 });
    }
  }

  /** The mountain's height at (x, z); it carries on past the map's edge and fades out there. */
  private mountain(x: number, z: number): number {
    const cx = Math.max(0.5, Math.min(MAP_W - 0.5, x)) - 0.5;
    const cz = Math.max(0.5, Math.min(MAP_H - 0.5, z)) - 0.5;
    const x0 = Math.min(MAP_W - 2, Math.floor(cx));
    const z0 = Math.min(MAP_H - 2, Math.floor(cz));
    const at = (i: number, j: number) => this.inside[j * MAP_W + i];
    const d = mix(mix(at(x0, z0), at(x0 + 1, z0), cx - x0), mix(at(x0, z0 + 1), at(x0 + 1, z0 + 1), cx - x0), cz - z0);
    if (d <= 0) return 0;
    const rough = fbm(x / 3.1, z / 3.1, this.seed + 83, 4);
    const h = d * (0.75 + rough * 0.75) + smooth(0, 1.6, d) * 0.9;
    const out = Math.hypot(Math.max(0, -x, x - MAP_W), Math.max(0, -z, z - MAP_H));
    return (terrace(h, 1.5) * 0.6 + h * 0.4) * (1 - smooth(8, 24, out) * 0.7);
  }

  /** Ground height at (x, z). */
  at(x: number, z: number): number {
    const s = this.seed;
    let h = (fbm(x / 11, z / 11, s, 3) - 0.5) * 2.1 + (fbm(x / 2.2, z / 2.2, s + 5, 2) - 0.5) * 0.16;
    for (const c of this.craters) {
      const q = Math.hypot(x - c.x, z - c.z) / c.r;
      if (q > 2) continue;
      if (q < 1) h -= c.d * (1 - q * q) ** 0.8;
      h += c.d * 0.5 * Math.exp(-(((q - 1) / 0.24) ** 2));
    }
    // Level ground under the lander.
    h *= 0.15 + 0.85 * smooth(2, 7, Math.hypot(x - LANDER_CX, z - LANDER_CY));

    h += this.mountain(x, z);

    const ox = Math.max(0, -x, x - MAP_W);
    const oz = Math.max(0, -z, z - MAP_H);
    const d = Math.hypot(ox, oz);
    if (d > 0) {
      const wob = (fbm(x / 8, z / 8, s + 31, 4) - 0.5) * 15;
      const rise = smooth(1.5, 17, d + wob * smooth(0, 5, d));
      const side = this.world.mountainSide;
      const behind = side === 'north' ? -z : side === 'west' ? -x : x - MAP_W;
      // Low walls elsewhere, so the mountain is the landmark.
      const peaks = (5 + fbm(x / 15, z / 15, s + 47, 4) * 10) * (0.55 + 0.5 * smooth(0, 6, behind));
      const wall = terrace(rise * peaks, 2.3) + rise * (fbm(x / 2.6, z / 2.6, s + 61, 3) - 0.5) * 1.5;
      // South: the same cliffs, going down.
      const south = smooth(MAP_H - 12, MAP_H + 5, z);
      h += mix(wall, -wall * 0.8, south);
    }
    return h;
  }
}

// ---------- textures ----------

let detail: { map: THREE.Texture; normal: THREE.Texture } | null = null;

/** Tiling sand-and-pebbles detail: a brightness map and a normal map, baked once. */
function detailTextures(): { map: THREE.Texture; normal: THREE.Texture } {
  if (detail) return detail;
  const N = 512;
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x / N) * 8;
      const v = (y / N) * 8;
      // Grain plus wind ripples.
      h[y * N + x] = fbm(u, v, 3, 6, 8) * 1.1 + 0.1 * Math.sin((v * 4 + fbm(u, v, 9, 3, 8) * 5) * Math.PI);
    }
  }
  for (let i = 0; i < 420; i++) {
    const cx = Math.floor(hash(i, 1, 77) * N);
    const cy = Math.floor(hash(i, 2, 77) * N);
    const r = 1.5 + hash(i, 3, 77) ** 3 * 7;
    for (let dy = -Math.ceil(r); dy <= r; dy++) {
      for (let dx = -Math.ceil(r); dx <= r; dx++) {
        const q = (dx * dx + dy * dy) / (r * r);
        if (q < 1) h[((cy + dy + N) % N) * N + ((cx + dx + N) % N)] += Math.sqrt(1 - q) * r * 0.035;
      }
    }
  }
  const map = new Uint8Array(N * N * 4);
  const nor = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
      const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      const b = Math.max(0, Math.min(255, 150 + h[i] * 110));
      map.set([b, b, b, 255], i * 4);
      const l = 1 / Math.hypot(dx * 9, dy * 9, 1);
      nor.set([(-dx * 9 * l * 0.5 + 0.5) * 255, (-dy * 9 * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255, 255], i * 4);
    }
  }
  const tex = (data: Uint8Array<ArrayBuffer>, repeat: number) => {
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  detail = { map: tex(map, 1 / 7), normal: tex(nor, 1 / 4.3) };
  return detail;
}

// ---------- terrain ----------

/** Texels per tile of the fog/ice mask; it is blurred, so both have soft edges. */
const MASK_K = 4;

export class Terrain {
  readonly group = new THREE.Group();
  readonly heights: Heights;
  private mask: THREE.DataTexture;
  private maskKey = '';
  private ore: THREE.InstancedMesh;
  private owned: { dispose(): void }[] = [];
  readonly uniforms = {
    uMask: { value: null as THREE.Texture | null },
    /** Hovered tile centre (x, z) and strength of the placement grid around it. */
    uGrid: { value: new THREE.Vector3(0, 0, 0) },
    /** Extra glow on known ice, while the guidance asks for a water plant. */
    uIce: { value: 0 },
    /** 1 while choosing a landing site: valid ground glows green. */
    uSites: { value: 0 },
    /** How much unexplored ground is darkened: 1 on the map, less from the rover, which can see ahead of it. */
    uVeil: { value: 1 },
  };

  readonly seed: number;
  private siteKey = '';

  constructor(private world: World, seed: number, low: boolean) {
    this.seed = seed;
    this.heights = new Heights(seed, world);
    const W = MAP_W * MASK_K;
    const H = MAP_H * MASK_K;
    this.mask = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H);
    this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter;
    this.uniforms.uMask.value = this.mask;
    this.owned.push(this.mask);

    const { map, normal } = detailTextures();
    const mat = low
      ? new THREE.MeshLambertMaterial({ vertexColors: true, map })
      // Dust has no shine: the cheaper material looks the same, and it fills most of the screen.
      : new THREE.MeshLambertMaterial({ vertexColors: true, map, normalMap: normal, normalScale: new THREE.Vector2(1.1, 1.1) });
    this.patch(mat, true, low);
    const ground = new THREE.Mesh(this.groundGeometry(low), mat);
    ground.receiveShadow = true;
    ground.castShadow = true;
    this.owned.push(mat, ground.geometry);
    // Ore: rust-gold crystals on the known mineral veins.
    const oreGeo = new THREE.OctahedronGeometry(1, 0);
    const oreMat = new THREE.MeshStandardMaterial({ color: '#f0b040', roughness: 0.3, metalness: 0.55, flatShading: true, emissive: '#6a3c08', emissiveIntensity: 0.6 });
    this.ore = new THREE.InstancedMesh(oreGeo, oreMat, Math.max(1, world.mineralTiles.length * 3));
    this.ore.count = 0;
    this.ore.frustumCulled = false;
    this.ore.castShadow = true;
    this.owned.push(oreGeo, oreMat, this.ore);
    this.group.add(ground, ...this.rocks(low), this.ore);
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
  }

  height(x: number, z: number): number {
    return this.heights.at(x, z);
  }

  /** Grid lines: evenly spaced on the map, further and further apart outside it. */
  private static axis(size: number, inner: number, outer: number): number[] {
    const out: number[] = [];
    for (let i = outer; i > 0; i--) out.push(-MARGIN * (i / outer) ** 1.35);
    for (let i = 0; i <= inner; i++) out.push((i * size) / inner);
    for (let i = 1; i <= outer; i++) out.push(size + MARGIN * (i / outer) ** 1.35);
    return out;
  }

  private groundGeometry(low: boolean): THREE.BufferGeometry {
    const xs = Terrain.axis(MAP_W, low ? 72 : 196, low ? 22 : 46);
    const zs = Terrain.axis(MAP_H, low ? 72 : 196, low ? 22 : 46);
    const nx = xs.length;
    const nz = zs.length;
    const pos = new Float32Array(nx * nz * 3);
    const uv = new Float32Array(nx * nz * 2);
    const col = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        pos.set([xs[i], this.heights.at(xs[i], zs[j]), zs[j]], k * 3);
        uv.set([xs[i], zs[j]], k * 2);
      }
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let n = 0;
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        idx.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], n);
        n += 6;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // Colour by slope, height and broad dust patches.
    const nor = g.getAttribute('normal');
    const dust = new THREE.Color('#b8704a');
    const pale = new THREE.Color('#d2a27c');
    const rust = new THREE.Color('#834634');
    const rock = new THREE.Color('#62352a');
    const deep = new THREE.Color('#43201b');
    const c = new THREE.Color();
    for (let k = 0; k < nx * nz; k++) {
      const x = pos[k * 3];
      const y = pos[k * 3 + 1];
      const z = pos[k * 3 + 2];
      const patch = fbm(x / 7, z / 7, this.seed + 71, 4);
      c.copy(dust).lerp(rust, smooth(0.42, 0.68, patch)).lerp(pale, smooth(0.6, 0.3, patch) * 0.45);
      const steep = smooth(0.9, 0.62, nor.getY(k));
      const strata = 0.5 + 0.5 * Math.sin(y * 4.2 + patch * 7);
      c.lerp(rock, steep * 0.9).lerp(deep, steep * strata * 0.55);
      c.toArray(col, k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  /** Boulders with worn faces, and many small stones made of far fewer triangles. */
  private rocks(low: boolean): THREE.InstancedMesh[] {
    const s = this.seed + 99;
    const pale = new THREE.Color('#9c5c3f');
    const dark = new THREE.Color('#4a2a20');
    const make = (count: number, detail: number, size: (i: number, onMap: boolean) => number, off: number): THREE.InstancedMesh => {
      const geo = new THREE.IcosahedronGeometry(1, detail);
      const gp = geo.getAttribute('position');
      // Every corner pushed in or out by where it is, so shared corners stay together.
      for (let i = 0; i < gp.count; i++) {
        const [a, b, c] = [gp.getX(i), gp.getY(i), gp.getZ(i)].map((v) => Math.round(v * 100));
        const k = 0.72 + hash(a, b * 7 + c, 5) * 0.42;
        gp.setXYZ(i, gp.getX(i) * k, gp.getY(i) * k, gp.getZ(i) * k);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
      this.patch(mat, false);
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      for (let n = 0; n < count; n++) {
        const i = n + off;
        const inside = i % 3 !== 0;
        const x = inside ? hash(i, 1, s) * MAP_W : -25 + hash(i, 1, s) * (MAP_W + 50);
        const z = inside ? hash(i, 2, s) * MAP_H : -25 + hash(i, 2, s) * (MAP_H + 30);
        const onMap = x > -1 && z > -1 && x < MAP_W + 1 && z < MAP_H + 1;
        const r = size(i, onMap);
        q.setFromEuler(e.set(hash(i, 4, s) * 6, hash(i, 5, s) * 6, hash(i, 6, s) * 6));
        m.compose(new THREE.Vector3(x, this.heights.at(x, z) + r * 0.2, z), q, new THREE.Vector3(r, r * 0.75, r * (0.8 + hash(i, 7, s) * 0.6)));
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, pale.clone().lerp(dark, hash(i, 8, s) ** 1.6));
      }
      mesh.receiveShadow = true;
      this.owned.push(geo, mat, mesh);
      return mesh;
    };
    // On the map nothing is big enough to look like an obstacle.
    const big = make(low ? 120 : 420, 1, (i, onMap) => (onMap ? 0.06 + hash(i, 3, s) ** 3 * 0.13 : 0.15 + hash(i, 3, s) ** 3 * 0.8), 0);
    const small = make(low ? 150 : 2400, 0, (i, onMap) => (onMap ? 0.018 + hash(i, 3, s) ** 3 * 0.045 : 0.06 + hash(i, 3, s) ** 2 * 0.16), 5000);
    big.castShadow = true;
    return [big, small];
  }

  /** Adds fog of war, ice, the survey sectors and the placement grid to a standard material. */
  private patch(mat: THREE.Material, ground: boolean, low = true): void {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMars;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 marsPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            marsPos = instanceMatrix * marsPos;
          #endif
          vMars = (modelMatrix * marsPos).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vMars;
          uniform sampler2D uMask;
          uniform vec3 uGrid;
          uniform float uIce;
          uniform float uSites;
          uniform float uVeil;
          float marsLine(vec2 p, float px) {
            vec2 w = max(fwidth(p), vec2(1e-5));
            vec2 d = abs(fract(p - 0.5) - 0.5) / w;
            return 1.0 - smoothstep(px - 0.5, px + 0.5, min(d.x, d.y));
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 marsUv = vMars.xz / vec2(${MAP_W}.0, ${MAP_H}.0);
          vec2 marsIn2 = step(vec2(0.0), marsUv) * step(marsUv, vec2(1.0));
          float marsIn = marsIn2.x * marsIn2.y;
          vec4 marsMask = texture2D(uMask, marsUv) * marsIn;
          float marsIceK = ${ground ? 'smoothstep(0.3, 0.75, marsMask.g + (diffuseColor.r - 0.35) * 0.5)' : '0.0'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.52, 0.66) * (0.55 + 1.1 * diffuseColor.r), marsIceK * 0.85);
          diffuseColor.rgb += vec3(0.1, 0.3, 0.4) * marsIceK * uIce;
          ${ground ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.36, 0.08), smoothstep(0.25, 0.7, marsMask.b) * 0.6);\n          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.75, 0.3), marsMask.a * uSites * 0.45);' : ''}
          diffuseColor.rgb *= mix(vec3(0.36, 0.31, 0.36), vec3(1.0), max(max(marsMask.r, (1.0 - marsIn) * 0.75), 1.0 - uVeil));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.4, marsIceK);');
      if (ground && !low) {
        sh.fragmentShader = sh.fragmentShader
          // The same sand again, finer and turned, close to the camera; and broad tones that hide the repeat.
          .replace('#include <map_fragment>', `#include <map_fragment>
            float marsNearK = 1.0 - smoothstep(6.0, 26.0, length(vViewPosition));
            mat2 marsTurn = mat2(0.8, -0.6, 0.6, 0.8);
            float marsFine = texture2D(map, marsTurn * vMars.xz * 0.83).r;
            float marsBroad = texture2D(map, marsTurn * vMars.xz * 0.021).r;
            diffuseColor.rgb *= mix(1.0, 0.3 + marsFine * 1.12, marsNearK * 0.8) * (0.74 + marsBroad * 0.4);`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec3 marsBump = texture2D(normalMap, marsTurn * vMars.xz * 1.27).xyz * 2.0 - 1.0;
            normal = normalize(normal + (tbn[0] * marsBump.x + tbn[1] * marsBump.y) * 1.5 * marsNearK);`);
      }
      if (ground) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
          // Survey sectors: bright over unexplored ground, a hint elsewhere.
          float marsSec = marsLine(vMars.xz / ${SECTOR_TILES}.0, 0.9) * marsIn;
          outgoingLight = mix(outgoingLight, vec3(0.95, 0.86, 0.8), marsSec * mix(0.42, 0.07, marsMask.r) * uVeil);
          // Tile grid around the hovered tile while placing.
          float marsNear = uGrid.z * marsIn * (1.0 - smoothstep(2.0, 7.0, distance(vMars.xz, uGrid.xy)));
          outgoingLight = mix(outgoingLight, vec3(0.85, 0.95, 1.0), marsLine(vMars.xz, 0.7) * marsNear * 0.6);
          #include <opaque_fragment>`);
      }
    };
    mat.customProgramCacheKey = () => (ground ? 'mars-ground' : 'mars-rock');
  }

  /** Refreshes the explored/ice mask when the fog changed. */
  updateMask(g: Game): void {
    let count = 0;
    for (const e of g.state.explored) count += e;
    const key = `${g.state.seed}|${count}|${g.state.iceFound.length}|${g.state.oreFound.length}`;
    if (key === this.maskKey) return;
    this.maskKey = key;
    const W = MAP_W * MASK_K;
    const H = MAP_H * MASK_K;
    const channel = (v: (i: number) => number) => {
      let a = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = v(Math.floor(y / MASK_K) * MAP_W + Math.floor(x / MASK_K));
      // Two box blurs of one tile's width.
      for (let pass = 0; pass < 2; pass++) {
        const b = new Float32Array(W * H);
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            let sum = 0;
            let n = 0;
            for (let dy = -2; dy <= 2; dy++) {
              for (let dx = -2; dx <= 2; dx++) {
                const xx = x + dx;
                const yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
                sum += a[yy * W + xx];
                n++;
              }
            }
            b[y * W + x] = sum / n;
          }
        }
        a = b;
      }
      return a;
    };
    const ex = channel((i) => (g.state.explored[i] ? 255 : 0));
    const ice = channel((i) => (g.iceKnown(i % MAP_W, Math.floor(i / MAP_W)) ? 255 : 0));
    const min = channel((i) => (g.oreKnown(i % MAP_W, Math.floor(i / MAP_W)) ? 255 : 0));
    const data = this.mask.image.data as Uint8Array;
    for (let i = 0; i < W * H; i++) {
      data[i * 4] = ex[i];
      data[i * 4 + 1] = ice[i];
      data[i * 4 + 2] = min[i];
    }
    this.mask.needsUpdate = true;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let n = 0;
    for (const t of this.world.mineralTiles) {
      if (!g.oreKnown(t.tx, t.ty)) continue;
      for (let k = 0; k < 3; k++) {
        const x = t.tx + 0.15 + hash(t.tx, t.ty, k + 5) * 0.7;
        const z = t.ty + 0.15 + hash(t.tx, t.ty, k + 25) * 0.7;
        const r = 0.05 + hash(t.tx, t.ty, k + 45) * 0.08;
        q.setFromEuler(new THREE.Euler(hash(k, t.tx, 7), hash(k, t.ty, 8) * 6, hash(k, t.tx, 9)));
        m.compose(new THREE.Vector3(x, this.heights.at(x, z) + r * 0.5, z), q, new THREE.Vector3(r, r * 1.7, r));
        this.ore.setMatrixAt(n++, m);
      }
    }
    this.ore.count = n;
    this.ore.instanceMatrix.needsUpdate = true;
  }

  /** Marks the ground where the ship could land (only computed while the player is choosing). */
  updateSites(g: Game, on: boolean): void {
    this.uniforms.uSites.value = on ? 1 : 0;
    if (!on || this.siteKey === this.maskKey) return;
    this.siteKey = this.maskKey;
    const ok = new Uint8Array(MAP_W * MAP_H);
    for (let ty = 1; ty < MAP_H - 2; ty++) {
      for (let tx = 1; tx < MAP_W - 2; tx++) {
        if (!g.isExplored(tx, ty) || g.siteReport(tx, ty).why) continue;
        for (const i of [0, 1, MAP_W, MAP_W + 1]) ok[ty * MAP_W + tx + i] = 255;
      }
    }
    const data = this.mask.image.data as Uint8Array;
    const W = MAP_W * MASK_K;
    for (let y = 0; y < MAP_H * MASK_K; y++) for (let x = 0; x < W; x++) data[(y * W + x) * 4 + 3] = ok[Math.floor(y / MASK_K) * MAP_W + Math.floor(x / MASK_K)];
    this.mask.needsUpdate = true;
  }
}
