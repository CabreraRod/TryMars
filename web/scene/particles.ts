// Dust, steam and sparks: two pools of soft sprites, one that shades the scene
// and one that adds light. Purely visual and driven by the clock on the wall,
// so nothing here may feed back into the game.

import * as THREE from 'three';

interface Grain {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number;
  /** Size at birth and at the end, tiles. */
  s0: number; s1: number;
  r: number; g: number; b: number; a: number;
  /** Downward pull; negative rises. */
  fall: number;
}

export interface Emit {
  /** How many, and how far from the point they start. */
  n: number;
  spread?: number;
  /** Mean velocity and how much each one strays from it, tiles a second. */
  v?: [number, number, number];
  stray?: number;
  life: number;
  size: [number, number];
  color: string;
  alpha: number;
  fall?: number;
}

const shade = new THREE.Color();

class Pool {
  readonly points: THREE.Points;
  private grains: Grain[] = [];
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private size: THREE.BufferAttribute;
  private mat: THREE.ShaderMaterial;

  constructor(private max: number, map: THREE.Texture, light: boolean) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(max), 1);
    g.setAttribute('position', this.pos);
    g.setAttribute('tint', this.col);
    g.setAttribute('size', this.size);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: { value: 500 }, uLight: { value: new THREE.Color('#ffffff') } },
      vertexShader: `attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vTint;
        void main() {
          vTint = tint;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = size * uScale / max(0.1, -p.z);
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uLight; varying vec4 vTint;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a * vTint.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vTint.rgb * uLight, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: light ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = light ? 6 : 5;
  }

  emit(x: number, y: number, z: number, e: Emit): void {
    const spread = e.spread ?? 0;
    const stray = e.stray ?? 0;
    const [vx, vy, vz] = e.v ?? [0, 0, 0];
    shade.set(e.color);
    const off = () => Math.random() * 2 - 1;
    for (let i = 0; i < e.n && this.grains.length < this.max; i++) {
      this.grains.push({
        x: x + off() * spread, y: y + off() * spread * 0.4, z: z + off() * spread,
        vx: vx + off() * stray, vy: vy + off() * stray, vz: vz + off() * stray,
        age: 0, life: e.life * (0.7 + Math.random() * 0.6), s0: e.size[0], s1: e.size[1],
        r: shade.r, g: shade.g, b: shade.b, a: e.alpha, fall: e.fall ?? 0,
      });
    }
  }

  update(dt: number, scale: number, light: THREE.Color | null): void {
    this.mat.uniforms.uScale.value = scale;
    if (light) this.mat.uniforms.uLight.value.copy(light);
    this.grains = this.grains.filter((p) => (p.age += dt) < p.life);
    this.grains.forEach((p, i) => {
      p.vy -= p.fall * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      this.pos.setXYZ(i, p.x, p.y, p.z);
      // In quickly, out slowly.
      this.col.setXYZW(i, p.r, p.g, p.b, p.a * Math.min(1, t * 8) * (1 - t));
      this.size.setX(i, p.s0 + (p.s1 - p.s0) * t);
    });
    const n = this.grains.length;
    this.points.geometry.setDrawRange(0, n);
    this.points.visible = n > 0;
    if (n) this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = true;
  }

  clear(): void {
    this.grains = [];
  }
}

export class Particles {
  readonly group = new THREE.Group();
  /** Dust, smoke and steam, lit by the time of day. */
  readonly haze: Pool;
  /** Sparks and flashes: they add light and feed the bloom. */
  readonly sparks: Pool;

  constructor(map: THREE.Texture) {
    this.haze = new Pool(900, map, false);
    this.sparks = new Pool(500, map, true);
    this.group.add(this.haze.points, this.sparks.points);
  }

  update(dt: number, scale: number, light: THREE.Color): void {
    this.haze.update(dt, scale, light);
    this.sparks.update(dt, scale, null);
  }

  clear(): void {
    this.haze.clear();
    this.sparks.clear();
  }
}
