// The 3D board: owns the WebGL renderer, the camera and one object per thing
// in the match. Reads the engine state every frame; never changes it.
//
// World units are tiles (x = east, z = south), so engine centi-tiles divide by
// TILE and camera map pixels by PX.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDABLE, BUILDINGS, DESCENT_TICKS, LAB_TICKS, MAP_H, MAP_SURVEY_RADIUS, MAP_W, NEST_TERRITORY, TICKS_PER_SOL, TILE, TOOL_IDS, TUNNEL_DIG, TURRET_RANGE, type BuildingKind, type Tool } from '../../engine/constants.ts';
import { buildingCenter, inDustStorm, levelOf, nestCenter, sunFactor, timeOfDay, type Building, type Game, type Nest } from '../../engine/game.ts';
import type { Fx } from '../fx.ts';
import { LEVEL_COLORS, MAP_PX, PX, chasing, lineTiles, nearestIceDeposit, type View } from '../view.ts';
import { Particles } from './particles.ts';
import { Instance, MATERIALS, setBevels, anomalyModel, openingModel, cairnModel, buildingModel, dragModel, flagModel, tubeModel, wrapModel, creatureModel, nestModel, robotModel, roverModel, ruinModel, shipModel, specimenModel, tunnelModel, type Model } from './models.ts';
import { Landing } from './landing.ts';
import { Terrain } from './terrain.ts';

const FOV = 34;
const DEG = Math.PI / 180;
/** Debris pieces drawn at once. */
const MAX_DEBRIS = 160;
const DUST_COUNT = 700;
/** Wheel marks the ground remembers, and grains in a dust devil. */
const TRACKS = 700;
const DEVIL = 150;
/** Lamps that light the ground around them at night: the closest lit buildings to the camera's focus. */
const LAMPS = 6;
/**
 * Last pass, straight to the screen: tone mapping, colour space and the grade in one go. Warm highlights,
 * cool shadows, darker corners, and grain that hides banding.
 */
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uNight: { value: 0 } },
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uNight; varying vec2 vUv;
    void main() {
      gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 c = gl_FragColor.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 0.97 - uNight * 0.22);
      // Night: the dust-lit ground sinks into blue, while lamps (the bright parts) keep their warmth.
      c *= mix(vec3(1.0), vec3(0.72, 0.74, 0.95), uNight * (1.0 - smoothstep(0.45, 0.9, l)));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);
      c += mix(vec3(-0.008, 0.002, 0.016), vec3(0.01, 0.004, -0.008), smoothstep(0.1, 0.7, l));
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.36;
      c += (fract(sin(dot(vUv * 917.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Milliseconds between frames at low quality, so a software renderer leaves the CPU to the game. */
const LOW_FRAME_MS = 200;
/** Contact shadows are drawn up to this camera distance, tiles; from further away nobody could see them. */
const AO_REACH = 30;

interface Mover { inst: Instance; x: number; z: number; yaw: number; yawTo: number; seen: number; stride: number; gait: number }
interface Placed { inst: Instance; plan: Instance | null; halo: THREE.Mesh; y: number; seen: number; spin: number }

/** Centre of a building in tiles. */
const centre = (b: Building) => { const c = buildingCenter(b); return { x: c.x / TILE, z: c.y / TILE }; };

export class Scene3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
  /** Software rendering (CI, machines without a GPU): fewer triangles, no shadows. */
  readonly low: boolean;
  private scene = new THREE.Scene();
  private terrain: Terrain | null = null;
  private game: Game | null = null;
  private things = new THREE.Group();
  private sun = new THREE.DirectionalLight('#ffffff', 3);
  private sky = new THREE.HemisphereLight('#ffffff', '#6b3420', 1);
  /** The sky above the horizon, seen from the rover and during the landing. */
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private landing: Landing | null = null;
  private soft: THREE.Texture;
  /** What the camera is doing: over the map, behind the rover, or in the landing scene. */
  private mode: 'map' | 'chase' | 'intro' = 'map';
  /** Beams of light over the sites Mission Control picked. */
  private sites = new Map<string, { mesh: THREE.Mesh; verdict: string }>();
  private siteGeo: THREE.BufferGeometry;
  private fog = new THREE.Fog('#b06a45', 40, 160);
  private haloMat: THREE.MeshBasicMaterial;
  private buildings = new Map<number, Placed>();
  private robots = new Map<number, Mover>();
  private rover = new Map<number, Mover>();
  /** The cargo ship coming down, and its exhaust. */
  private ship: { inst: Instance; flame: THREE.Mesh; up: number } | null = null;
  private aliens = new Map<number, Mover>();
  private drops = new Map<number, Instance>();
  /** Stones stacked by the robot that strays, by index in state.cairns (they are never removed). */
  private cairns: Instance[] = [];
  private nests = new Map<number, { inst: Instance; ruin: boolean; ring: THREE.Mesh | null; level: number }>();
  private mouths = new Map<number, { inst: Instance; open: boolean }>();
  private crates = new Map<number, THREE.Mesh>();
  private anomalies = new Map<number, { inst: Instance; halo: THREE.Mesh }>();
  private wraps = new Map<number, Instance>();
  /** Drag marks of the missing robot, by place on its trail; tubes between neighbouring buildings, by their ids. */
  private drags = new Map<string, Instance>();
  private tubes = new Map<string, Instance>();
  private lifeMat: THREE.MeshBasicMaterial;
  /** Signs of ice and iron on the ground, and the flag left once a core was taken. */
  private signs = new Map<number, { patch: THREE.Mesh; flag: Instance | null }>();
  private frostMat: THREE.MeshBasicMaterial;
  private rustMat: THREE.MeshBasicMaterial;
  private tracks: THREE.InstancedMesh;
  private trackNo = 0;
  private lastTrack = { x: -99, z: 0 };
  private devil: THREE.Points;
  /** Bloom, on machines with a GPU: light sources glow, painted surfaces do not. */
  private composer: EffectComposer | null = null;
  private ao: GTAOPass | null = null;
  private aoOff = false;
  private grade: ShaderPass | null = null;
  /** The scene itself, antialiased; only this target pays for it, the passes after it work on plain ones. */
  private shot: THREE.WebGLRenderTarget | null = null;
  private particles: Particles;
  private lamps: THREE.PointLight[] = [];
  /** The rover's headlights. */
  private beamLight = new THREE.SpotLight('#fff0d8', 0, 14, 0.55, 0.6, 1.4);
  /** Tick last frame, and when it last changed: nothing smokes while the game is paused. */
  private seenTick = 0;
  private movedAt = 0;
  private armed = new Map<number, THREE.Mesh>();
  private armedGeo = new THREE.RingGeometry(0.38, 0.43, 32).rotateX(-Math.PI / 2).translate(0, 0.08, 0);
  private armedMat = new THREE.MeshBasicMaterial({ color: '#ff5a5a', toneMapped: false });
  private beams: THREE.Mesh[] = [];
  private beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2);
  private marks = new Map<string, { mesh: THREE.Mesh; key: string }>();
  private line: Instance[] = [];
  private ghost: { kind: BuildingKind; inst: Instance } | null = null;
  private debris: THREE.InstancedMesh;
  private dust: THREE.Points;
  private frameNo = 0;
  private lastNow = 0;
  private mood = { dark: 0, storm: 0, ready: false };
  private ray = new THREE.Raycaster();
  private tmp = new THREE.Vector3();
  private slow = 0;
  private ratio: number;
  /** Camera distance, tiles. */
  private dist = 30;

  constructor(readonly canvas: HTMLCanvasElement) {
    const quality = new URLSearchParams(location.search).get('quality');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.low = quality === 'low' || (quality !== 'high' && /swiftshader|llvmpipe|software|basic render/i.test(gpu));
    this.ratio = this.low ? 0.5 : Math.min(window.devicePixelRatio || 1, 2);
    setBevels(!this.low);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = !this.low;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    if (!this.low) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.4;
      pmrem.dispose();
    }
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color;
    this.sun.castShadow = !this.low;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2.2;
    this.scene.add(this.sun, this.sun.target, this.sky, this.things);

    // A soft pool of warm light, for buildings at night.
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.3)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const soft = new THREE.CanvasTexture(c);
    this.soft = soft;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({
      uniforms: { uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: 1 } },
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // Martian dust scatters forward: the sky is tan, and bluish only around the sun.
      fragmentShader: `uniform vec3 uLow; uniform vec3 uHigh; uniform vec3 uSun; uniform float uGlow; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float s = max(0.0, dot(d, uSun));
          vec3 c = mix(uLow, uHigh, smoothstep(0.0, 0.55, d.y));
          c = mix(c, vec3(0.62, 0.72, 0.8), pow(s, 24.0) * 0.55 * uGlow);
          c += vec3(1.0, 0.97, 0.9) * smoothstep(0.9994, 0.9998, s) * uGlow;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, depthTest: false,
    }));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);
    const beam = new THREE.CylinderGeometry(0.16, 0.24, 16, 14, 1, true).translate(0, 8, 0);
    const fade = beam.getAttribute('position');
    beam.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: fade.count }, (_, i) => Array(3).fill(fade.getY(i) > 8 ? 0 : 1)).flat(), 3));
    this.siteGeo = beam;
    this.haloMat = new THREE.MeshBasicMaterial({ map: soft, color: '#ffb566', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

    this.lifeMat = new THREE.MeshBasicMaterial({ map: soft, color: '#1fd8c4', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

    this.frostMat = new THREE.MeshBasicMaterial({ map: soft, color: '#e6f4ff', transparent: true, opacity: 0.75, depthWrite: false });
    this.rustMat = new THREE.MeshBasicMaterial({ map: soft, color: '#3a120a', transparent: true, opacity: 0.8, depthWrite: false });
    this.tracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4a2114', transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), TRACKS);
    this.tracks.count = 0;
    this.tracks.frustumCulled = false;
    const grains = new THREE.BufferGeometry();
    grains.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DEVIL * 3), 3));
    this.devil = new THREE.Points(grains, new THREE.PointsMaterial({ map: soft, color: '#e8b08a', size: 0.7, transparent: true, opacity: 0.2, depthWrite: false }));
    this.devil.frustumCulled = false;
    this.devil.visible = false;
    this.scene.add(this.tracks, this.devil);
    this.particles = new Particles(soft);
    this.scene.add(this.particles.group);
    if (!this.low) {
      for (let i = 0; i < LAMPS; i++) {
        const l = new THREE.PointLight('#ffb566', 0, 4.2, 1.6);
        this.lamps.push(l);
        this.scene.add(l);
      }
      this.scene.add(this.beamLight, this.beamLight.target);
    }
    if (!this.low) {
      this.shot = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
      this.composer.addPass(new TexturePass(this.shot.texture));
      // Contact shadows: where things meet the ground and each other. See-through things take no part in them.
      this.ao = new GTAOPass(this.scene, this.camera, 1, 1);
      this.ao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.4, thickness: 1.2, scale: 1.3, samples: 8, screenSpaceRadius: false });
      this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
      this.ao.blendIntensity = 0.95;
      const ao = this.ao as unknown as { scene: THREE.Scene; _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] };
      ao._overrideVisibility = () => {
        ao.scene.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material | undefined;
          if (!o.visible || !m || !((o as THREE.Points).isPoints || m.transparent || m.depthTest === false)) return;
          o.visible = false;
          ao._visibilityCache.push(o);
        });
      };
      this.composer.addPass(this.ao);
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 1.15));
      this.grade = new ShaderPass(FINISH);
      this.composer.addPass(this.grade);
      MATERIALS.glow.color.setScalar(2.3); // bright enough for the bloom to pick up, and only these are
    }

    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#4a403b', roughness: 1 }), MAX_DEBRIS);
    this.debris.count = 0;
    this.debris.frustumCulled = false;
    const pos = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random();
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: soft, color: '#f0a868', size: 0.5, transparent: true, opacity: 0, depthWrite: false }));
    this.dust.frustumCulled = false;
    this.scene.add(this.debris, this.dust);
  }

  // ---------- camera ----------

  /** Points the camera at the view's centre. Also sizes the canvas to its CSS box. */
  private aim(view: View): void {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h || this.renderer.getPixelRatio() !== this.ratio) {
      this.renderer.setPixelRatio(this.ratio);
      this.renderer.setSize(w, h, false);
      this.composer?.setPixelRatio(this.ratio);
      this.composer?.setSize(w, h);
      this.shot?.setSize(Math.round(w * this.ratio), Math.round(h * this.ratio));
      // Half size is plenty for something this soft, and a quarter of the work.
      this.ao?.setSize(Math.round((w * this.ratio) / 2), Math.round((h * this.ratio) / 2));
    }
    this.camera.aspect = w / h;
    const rover = this.rover.get(0);
    this.mode = view.intro != null && rover ? 'intro' : chasing(view) && rover ? 'chase' : 'map';
    if (this.mode !== 'map') {
      this.dist = view.chaseDist;
      this.camera.near = 0.1;
      if (this.mode === 'chase') {
        const fx = Math.sin(view.yaw);
        const fz = Math.cos(view.yaw);
        const ground = this.height(rover!.x, rover!.z);
        const bx = rover!.x - fx * this.dist;
        const bz = rover!.z - fz * this.dist;
        // Over any rise behind it, so the ground never hides the rover.
        const y = Math.max(ground + 0.5 + this.dist * 0.36, this.height(bx, bz) + 0.7, this.height(rover!.x - fx * this.dist * 0.5, rover!.z - fz * this.dist * 0.5) + 0.8);
        this.camera.position.set(bx, y, bz);
        this.camera.lookAt(rover!.x + fx * 1.4, ground + 0.15, rover!.z + fz * 1.4);
      }
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      return;
    }
    const span = MAP_PX / view.zoom;
    const x = (view.camX + span / 2) / PX;
    const z = (view.camY + span / 2) / PX;
    // The last steps of zooming out pull back further, until the canyon walls around the map show.
    this.dist = (span / PX) * (1.15 + 0.42 * Math.max(0, 2 - view.zoom));
    // Steepest in the middle range; flatter up close and from far away, where the skyline matters.
    const pitch = (view.zoom < 2 ? 46 + (view.zoom - 1) * 8 : 54 - ((view.zoom - 2) / 4) * 14) * DEG;
    this.camera.near = this.dist * 0.15;
    this.camera.position.set(x, Math.sin(pitch) * this.dist, z + Math.cos(pitch) * this.dist);
    this.camera.lookAt(x, 0, z);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Map pixel under a point of the canvas's CSS box, or null when it misses the ground. */
  mapAt(view: View, cx: number, cy: number): { x: number; y: number } | null {
    this.aim(view);
    this.ray.setFromCamera(new THREE.Vector2((cx / this.canvas.clientWidth) * 2 - 1, 1 - (cy / this.canvas.clientHeight) * 2), this.camera);
    const o = this.ray.ray.origin;
    const d = this.ray.ray.direction;
    if (this.mode !== 'map') {
      // Looking along the ground: walk the ray until it goes under, then close in on the spot.
      const p = new THREE.Vector3();
      const under = (t: number) => { p.copy(d).multiplyScalar(t).add(o); return this.onMap(p.x, p.z) && p.y < this.height(p.x, p.z); };
      for (let t = 0.5; t < 45; t += 0.4) {
        if (!under(t)) continue;
        let lo = t - 0.4;
        let hi = t;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m; }
        under(hi);
        return { x: p.x * PX, y: p.z * PX };
      }
      return null;
    }
    if (d.y > -0.05) return null;
    // The relief on the map is gentle, so a few fixed-point steps settle on it.
    let y = 0;
    let x = 0;
    let z = 0;
    for (let i = 0; i < 6; i++) {
      const t = (y - o.y) / d.y;
      x = o.x + d.x * t;
      z = o.z + d.z * t;
      y = this.onMap(x, z) ? this.height(x, z) : 0;
    }
    return { x: x * PX, y: z * PX };
  }

  private onMap(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x <= MAP_W && z <= MAP_H;
  }

  height(x: number, z: number): number {
    return this.terrain ? this.terrain.height(x, z) : 0;
  }

  /** CSS-pixel position of a map-pixel point `up` tiles above the ground; `front` is false behind the camera. */
  project(mx: number, my: number, up = 0): { x: number; y: number; front: boolean } {
    const v = this.tmp.set(mx / PX, this.height(mx / PX, my / PX) + up, my / PX).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight, front: v.z < 1 };
  }

  /** CSS pixels per tile at the centre of the view: the scale of labels and bars. */
  tilePx(): number {
    return this.canvas.clientHeight / (2 * Math.tan((FOV / 2) * DEG) * this.dist);
  }

  // ---------- ground marks ----------

  /** A ribbon laid on the terrain, from points in tiles; `dash` skips alternate stretches. */
  private ribbon(pts: [number, number][], width: number, dash: boolean): THREE.BufferGeometry {
    const pos: number[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      if (dash && i % 4 >= 2) continue;
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / l) * width / 2;
      const nz = ((bx - ax) / l) * width / 2;
      const p = (x: number, z: number) => pos.push(x, this.height(x, z) + 0.07, z);
      p(ax + nx, az + nz); p(bx + nx, bz + nz); p(ax - nx, az - nz);
      p(ax - nx, az - nz); p(bx + nx, bz + nz); p(bx - nx, bz - nz);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }
  private circle(x: number, z: number, r: number): [number, number][] {
    const n = Math.max(40, Math.ceil(r * 16));
    return Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r] as [number, number]);
  }
  private markMesh(pts: [number, number][], width: number, color: string, opacity: number, dash: boolean): THREE.Mesh {
    const mesh = new THREE.Mesh(this.ribbon(pts, width, dash), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  }
  /** Keeps a named mark (range ring, selection...) as described by `key`, or removes it when `key` is null. */
  private mark(name: string, key: string | null, make: () => THREE.Mesh): void {
    const cur = this.marks.get(name);
    if (cur && cur.key === key) return;
    if (cur) {
      this.things.remove(cur.mesh);
      disposeMesh(cur.mesh);
      this.marks.delete(name);
    }
    if (key === null) return;
    const mesh = make();
    this.things.add(mesh);
    this.marks.set(name, { mesh, key });
  }

  /** A square that hugs the terrain, for glows and tile highlights. */
  private decal(x: number, z: number, size: number, mat: THREE.Material): THREE.Mesh {
    const g = new THREE.PlaneGeometry(size, size, 8, 8).rotateX(-Math.PI / 2).translate(x, 0, z);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, this.height(p.getX(i), p.getZ(i)) + 0.05);
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 1;
    return m;
  }

  // ---------- sync ----------

  private reset(g: Game): void {
    this.game = g;
    if (!this.terrain || this.terrain.seed !== g.state.seed) {
      if (this.terrain) {
        this.scene.remove(this.terrain.group);
        this.terrain.dispose();
      }
      this.terrain = new Terrain(g.world, g.state.seed, this.low);
      this.scene.add(this.terrain.group);
    }
    for (const b of this.buildings.values()) b.halo.geometry.dispose();
    for (const n of this.nests.values()) if (n.ring) disposeMesh(n.ring);
    for (const m of this.marks.values()) disposeMesh(m.mesh);
    this.things.clear();
    for (const c of this.cairns) this.things.remove(c.root);
    this.cairns = [];
    for (const m of [this.buildings, this.robots, this.rover, this.aliens, this.drops, this.nests, this.mouths, this.crates, this.armed, this.marks, this.wraps, this.drags, this.tubes]) m.clear();
    for (const a of this.anomalies.values()) a.halo.geometry.dispose();
    for (const s of this.signs.values()) s.patch.geometry.dispose();
    this.signs.clear();
    this.tracks.count = this.trackNo = 0;
    this.particles.clear();
    this.anomalies.clear();
    this.beams = [];
    this.ghost = null;
    this.line = [];
    this.ship = null;
    for (const s of this.sites.values()) (s.mesh.material as THREE.Material).dispose();
    this.sites.clear();
    this.mood.ready = false;
  }

  private instance(model: Model): Instance {
    const i = new Instance(model, !this.low);
    this.things.add(i.root);
    return i;
  }

  private syncBuildings(g: Game, fx: Fx, now: number, dt: number): void {
    for (const b of g.state.buildings) {
      const spec = BUILDINGS[b.kind];
      const c = centre(b);
      let p = this.buildings.get(b.id);
      if (!p) {
        const inst = this.instance(buildingModel(b.kind));
        const r = b.kind === 'lander' ? 0.8 : 0.4;
        const y = Math.max(...[[0, 0], [-r, -r], [r, -r], [-r, r], [r, r]].map(([dx, dz]) => this.height(c.x + dx, c.z + dz)));
        inst.root.position.set(c.x, y, c.z);
        const halo = this.decal(c.x, c.z, b.kind === 'lander' ? 5.5 : 3, this.haloMat);
        this.things.add(halo);
        p = { inst, plan: null, halo, y, seen: 0, spin: 0 };
        this.buildings.set(b.id, p);
      }
      p.seen = this.frameNo;
      const lit = b.built && b.enabled && !b.jam && (b.kind === 'outpost' ? g.supplied(b) : spec.power === 0 || b.powered);
      p.halo.visible = lit && b.kind !== 'solar' && b.kind !== 'berm';
      p.inst.setLook(fx.flash('b' + b.id, now) > 0.4 ? 'flash' : lit || !b.built ? 'normal' : 'unlit');
      if (!b.built) {
        // A site is the building's hologram, filling up from the ground as it is assembled.
        if (!p.plan) {
          p.plan = new Instance(buildingModel(b.kind), false);
          p.plan.setLook('plan');
          p.plan.root.position.copy(p.inst.root.position);
          this.things.add(p.plan.root);
        }
        const done = b.progress / spec.buildTicks;
        p.inst.root.visible = done > 0;
        p.inst.root.scale.y = Math.max(0.02, done);
      } else if (p.plan) {
        this.things.remove(p.plan.root);
        p.plan = null;
        p.inst.root.visible = true;
        p.inst.root.scale.y = 1;
      }
      if (p.inst.moving) {
        if (b.kind === 'turret') {
          const a = b.firing ? g.state.aliens.find((x) => x.id === b.firing) : undefined;
          if (a) p.inst.moving.rotation.y = Math.atan2(a.x / TILE - c.x, a.y / TILE - c.z);
        } else if (lit) {
          p.inst.moving.rotation.y += dt * (b.kind === 'co2capture' ? 7 : 0.4);
        }
      }
    }
    for (const [id, p] of this.buildings) {
      if (p.seen === this.frameNo) continue;
      this.things.remove(p.inst.root, p.halo);
      if (p.plan) this.things.remove(p.plan.root);
      p.halo.geometry.dispose();
      this.buildings.delete(id);
    }
  }

  /** Eases a vehicle or creature toward its engine position and turns it the way it moves. */
  private move(map: Map<number, Mover>, id: number, model: Model, ex: number, ey: number, dt: number, face?: { x: number; z: number }): Mover {
    const x = ex / TILE;
    const z = ey / TILE;
    let m = map.get(id);
    if (!m) {
      m = { inst: this.instance(model), x, z, yaw: id % 6, yawTo: id % 6, seen: 0, stride: id, gait: 0 };
      map.set(id, m);
    } else if (m.inst.model !== model) {
      // An upgrade changed its outline: swap the model, keep the motion.
      this.things.remove(m.inst.root);
      m.inst = this.instance(model);
      this.crates.delete(id);
      this.armed.delete(id);
    }
    const dx = x - m.x;
    const dz = z - m.z;
    const d = Math.hypot(dx, dz);
    if (face) m.yawTo = Math.atan2(face.x - x, face.z - z);
    else if (d > 0.02) m.yawTo = Math.atan2(dx, dz);
    const k = d > 3 ? 1 : 1 - Math.exp(-dt * 10);
    m.x += dx * k;
    m.z += dz * k;
    // Stride follows the distance actually covered, so feet do not slide.
    const moved = d > 3 ? 0 : d * k;
    m.stride += moved * 11;
    m.gait += (Math.min(1, moved / Math.max(1e-3, dt) / 0.8) - m.gait) * (1 - Math.exp(-dt * 10));
    const turn = Math.atan2(Math.sin(m.yawTo - m.yaw), Math.cos(m.yawTo - m.yaw));
    m.yaw += turn * (1 - Math.exp(-dt * 9));
    m.inst.root.position.set(m.x, this.height(m.x, m.z), m.z);
    m.inst.root.rotation.y = m.yaw;
    m.seen = this.frameNo;
    return m;
  }
  private sweep(map: Map<number, Mover>): void {
    for (const [id, m] of map) {
      if (m.seen === this.frameNo) continue;
      this.things.remove(m.inst.root);
      map.delete(id);
    }
  }

  private beam(n: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: string, r: number): void {
    let m = this.beams[n];
    if (!m) {
      m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      m.frustumCulled = false;
      this.things.add(m);
      this.beams[n] = m;
    }
    m.visible = true;
    (m.material as THREE.MeshBasicMaterial).color.set(color);
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    m.scale.set(r, r, Math.hypot(bx - ax, by - ay, bz - az));
    m.lookAt(bx, by, bz);
  }

  private syncUnits(g: Game, fx: Fx, now: number, dt: number): void {
    const s = g.state;
    let beams = 0;
    const alienAt = (id: number) => {
      const a = s.aliens.find((x) => x.id === id);
      return a ? { x: a.x / TILE, z: a.y / TILE } : undefined;
    };
    for (const r of s.robots) {
      let to = r.firing ? alienAt(r.firing) : undefined;
      if (!to && r.firingNest) {
        const n = g.nest(r.firingNest);
        if (n) { const c = nestCenter(n); to = { x: c.x / TILE, z: c.y / TILE }; }
      }
      const m = this.move(this.robots, r.id, robotModel(r.tools, r.armed), r.x, r.y, dt, to);
      const working = r.active && m.gait < 0.15 && r.task !== null;
      m.inst.pose(m.stride, m.gait, working ? now / 130 + r.id : 0);
      m.inst.setLook(fx.flash('r' + r.id, now) > 0.4 ? 'flash' : r.dead || r.down ? 'unlit' : 'normal');
      // Flat on its back when out of action, slumped when only the battery is empty.
      m.inst.root.rotation.order = 'YXZ';
      m.inst.root.rotation.x = r.down ? -Math.PI / 2 : r.dead ? 0.35 : 0;
      if (r.down) m.inst.root.position.y += 0.12;
      const p = m.inst.root.position;
      if (to) this.beam(beams++, p.x, p.y + 0.75, p.z, to.x, this.height(to.x, to.z) + 0.25, to.z, '#ffb84a', 0.022);
      // What it carries rides on top.
      let crate = this.crates.get(r.id);
      const carrying = !!g.carrying(r);
      if (carrying && !crate) {
        crate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.2), new THREE.MeshStandardMaterial({ color: '#f3e6cf', roughness: 0.7 }));
        // On the pack frame, or in its arms.
        if (r.tools.includes('cargo')) crate.position.set(0, 0.53, -0.22);
        else crate.position.set(0, 0.46, 0.2);
        crate.castShadow = !this.low;
        m.inst.root.add(crate);
        this.crates.set(r.id, crate);
      }
      if (crate) crate.visible = carrying;
      // Armed: a red ring that moves with it.
      let ring = this.armed.get(r.id);
      if (r.armed && !ring) {
        ring = new THREE.Mesh(this.armedGeo, this.armedMat);
        m.inst.root.add(ring);
        this.armed.set(r.id, ring);
      }
    }
    for (const id of this.armed.keys()) if (!g.robot(id)) this.armed.delete(id);
    for (const id of this.crates.keys()) if (!g.robot(id)) this.crates.delete(id);
    this.sweep(this.robots);

    for (const a of s.aliens) {
      const shape = a.role === 'observer' ? 'observer' : a.kind;
      const m = this.move(this.aliens, a.id, creatureModel(shape), a.x, a.y, dt);
      // Nothing in the fog may show.
      m.inst.root.visible = g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE));
      m.inst.root.scale.setScalar(a.arrival ? 1.35 : 1.1);
      m.inst.root.position.y += Math.abs(Math.sin(now / 110 + a.id)) * (shape === 'observer' ? 0.1 : 0.035);
      m.inst.setLook(fx.flash('a' + a.id, now) > 0.4 ? 'flash' : 'normal');
      if (shape === 'turned') m.inst.pose(m.stride, m.gait, 0); // it still walks like one of ours
    }
    this.sweep(this.aliens);
    for (let i = this.cairns.length; i < s.cairns.length; i++) {
      const c = s.cairns[i];
      const inst = this.instance(cairnModel());
      inst.root.position.set(c.x / TILE + 0.25, this.height(c.x / TILE + 0.25, c.y / TILE), c.y / TILE);
      this.cairns.push(inst);
    }

    if (s.rover) {
      const v = this.move(this.rover, 0, roverModel(), s.rover.x, s.rover.y, dt, s.rover.to ? { x: s.rover.to.x / TILE, z: s.rover.to.y / TILE } : undefined);
      // Nose up and down with the ground.
      const ahead = this.height(v.x + Math.sin(v.yaw) * 0.4, v.z + Math.cos(v.yaw) * 0.4) - this.height(v.x - Math.sin(v.yaw) * 0.4, v.z - Math.cos(v.yaw) * 0.4);
      v.inst.root.rotation.order = 'YXZ';
      v.inst.root.rotation.x = -Math.atan2(ahead, 0.8);
    }
    this.sweep(this.rover);

    for (const b of s.buildings) {
      if (!b.firing || !b.powered) continue;
      const to = alienAt(b.firing);
      const p = this.buildings.get(b.id);
      if (!to || !p) continue;
      const c = centre(b);
      this.beam(beams++, c.x, p.y + 0.63, c.z, to.x, this.height(to.x, to.z) + 0.2, to.z, '#ff9a3c', 0.035);
    }
    for (let i = beams; i < this.beams.length; i++) this.beams[i].visible = false;

    for (const d of s.drops) {
      let i = this.drops.get(d.id);
      if (!i) {
        i = this.instance(specimenModel());
        i.root.position.set(d.x / TILE, this.height(d.x / TILE, d.y / TILE), d.y / TILE);
        this.drops.set(d.id, i);
      }
      i.root.rotation.y = now / 900;
    }
    for (const [id, i] of this.drops) if (!s.drops.some((d) => d.id === id)) { this.things.remove(i.root); this.drops.delete(id); }
  }

  /** The cargo ship riding its exhaust down to the chosen site. */
  private syncShip(g: Game, dt: number, now: number): void {
    const s = g.state;
    if (!s.descent) {
      if (this.ship) {
        this.things.remove(this.ship.inst.root);
        this.ship = null;
      }
      return;
    }
    if (!this.ship) {
      const inst = this.instance(shipModel());
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.6, 20, 1, true).rotateX(Math.PI).translate(0, -1.15, 0), new THREE.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      inst.root.add(flame);
      this.ship = { inst, flame, up: 30 };
    }
    const t = s.descent / DESCENT_TICKS;
    this.ship.up += (30 * t * t - this.ship.up) * (1 - Math.exp(-dt * 8));
    this.ship.flame.scale.set(1, 0.8 + 0.25 * Math.sin(now / 23) + 0.15 * Math.sin(now / 11), 1);
    this.ship.inst.root.position.set(g.cx, this.height(g.cx, g.cy) + this.ship.up, g.cy);
  }

  /** A beam over each recommended site: amber until inspected, green if it is fit; none over a bad one. */
  private syncSites(g: Game, now: number): void {
    const on = g.inPrologue() && !g.state.descent && this.mode !== 'intro';
    for (const c of g.state.candidates) {
      const verdict = !on || (c.verdict && c.verdict !== 'good') ? 'none' : c.verdict ?? 'new';
      let e = this.sites.get(c.name);
      if (!e) {
        const mesh = new THREE.Mesh(this.siteGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
        mesh.position.set(c.tx + 1, this.height(c.tx + 1, c.ty + 1) - 0.3, c.ty + 1);
        this.things.add(mesh);
        e = { mesh, verdict: '' };
        this.sites.set(c.name, e);
      }
      e.mesh.visible = verdict !== 'none';
      const mat = e.mesh.material as THREE.MeshBasicMaterial;
      if (e.verdict !== verdict) { e.verdict = verdict; mat.color.set(verdict === 'good' ? '#58ff96' : '#ffc94a'); }
      // It is there to be seen from afar: up close it would only be in the way.
      const near = this.mode === 'chase' ? Math.max(0, Math.min(1, (Math.hypot(this.camera.position.x - c.tx - 1, this.camera.position.z - c.ty - 1) - 5) / 6)) : 0.8;
      mat.opacity = (0.5 + 0.12 * Math.sin(now / 400 + c.tx)) * near;
      this.mark('site' + c.name, on ? verdict : null, () => this.markMesh(this.circle(c.tx + 1, c.ty + 1, 2), 0.09, verdict === 'good' ? '#58ff96' : verdict === 'new' ? '#ffc94a' : '#ff7a6a', 0.85, verdict !== 'good'));
    }
  }

  /** The landing scene: places the camera, the spacecraft and the rover hanging from it. */
  private syncLanding(view: View): void {
    const rover = this.rover.get(0);
    if (this.mode !== 'intro' || !rover) {
      if (this.landing) { this.scene.remove(this.landing.group); this.landing.dispose(); this.landing = null; }
      if (rover) rover.inst.root.visible = true;
      return;
    }
    if (!this.landing) {
      this.landing = new Landing(this.soft);
      this.scene.add(this.landing.group);
    }
    const at = this.landing.update(view.intro!, rover.x, this.height(rover.x, rover.z), rover.z, this.camera);
    rover.inst.root.visible = at !== null;
    if (at) rover.inst.root.position.copy(at);
    this.camera.updateMatrixWorld();
  }

  private syncNests(g: Game, now: number): void {
    for (const n of g.state.nests) {
      if (!n.discovered) continue;
      const ruin = n.hp <= 0;
      const level = levelOf(n.hostility);
      let e = this.nests.get(n.id);
      if (e && (e.ruin !== ruin || e.level !== level)) {
        this.things.remove(e.inst.root);
        if (e.ring) { this.things.remove(e.ring); disposeMesh(e.ring); }
        e = undefined;
      }
      if (!e) e = this.addNest(n, ruin, level);
      if (!ruin) e.inst.root.scale.setScalar(1.25 + Math.sin(now / 700 + n.id) * 0.015);
    }
  }
  /** Tunnel mouths on known ground: heaving earth while they are dug, then the open shaft. */
  private syncMouths(g: Game, now: number): void {
    for (const m of g.state.mouths) {
      if (!g.isExplored(m.tx, m.ty)) continue;
      const open = g.mouthOpen(m);
      let e = this.mouths.get(m.id);
      if (!e || e.open !== open) {
        if (e) this.things.remove(e.inst.root);
        e = { inst: this.instance(tunnelModel(open)), open };
        this.mouths.set(m.id, e);
      }
      const x = m.tx + 0.5;
      const z = m.ty + 0.5;
      // It shakes harder as it nears the surface.
      const left = Math.max(0, m.opens - g.state.tick) / TUNNEL_DIG;
      const shake = open ? 0 : (1 - left) * 0.035 + 0.008;
      e.inst.root.position.set(x + Math.sin(now / 31) * shake, this.height(x, z) + 0.02 + Math.abs(Math.sin(now / 47)) * shake, z + Math.cos(now / 37) * shake);
      e.inst.root.scale.setScalar(open ? 1.15 : 0.6 + 0.5 * (1 - left));
    }
    for (const [id, e] of this.mouths) if (!g.state.mouths.some((m) => m.id === id)) { this.things.remove(e.inst.root); this.mouths.delete(id); }
  }

  /** What the mystery leaves on the ground: anomalies, the web over a taken robot, and the marks where it was dragged. */
  private syncEvidence(g: Game, now: number): void {
    const s = g.state;
    const pulse = 0.5 + 0.5 * Math.sin(now / 900);
    this.lifeMat.opacity = 0.22 + pulse * 0.2 + this.mood.dark * 0.25;
    for (const a of s.anomalies) {
      if (!a.seen) continue;
      let e = this.anomalies.get(a.id);
      const x = a.tx + 0.5;
      const z = a.ty + 0.5;
      if (!e) {
        e = { inst: this.instance(anomalyModel(a.kind)), halo: this.decal(x, z, 3.4, this.lifeMat) };
        e.inst.root.position.set(x, this.height(x, z), z);
        e.inst.root.scale.setScalar(1.35);
        e.inst.root.rotation.y = a.id;
        this.things.add(e.halo);
        this.anomalies.set(a.id, e);
      }
    }
    for (const o of s.truth.openings) {
      if (this.anomalies.has(o.id)) continue;
      const x = o.tx + 0.5;
      const z = o.ty + 0.5;
      const e = { inst: this.instance(openingModel()), halo: this.decal(x, z, 6, this.lifeMat) };
      e.inst.root.position.set(x, this.height(x, z), z);
      e.inst.root.rotation.y = o.id;
      this.things.add(e.halo);
      this.anomalies.set(o.id, e);
    }
    for (const r of s.robots) {
      let w = this.wraps.get(r.id);
      if (r.held && !w) this.wraps.set(r.id, (w = this.instance(wrapModel())));
      if (w && !r.held) { this.things.remove(w.root); this.wraps.delete(r.id); w = undefined; }
      const m = this.robots.get(r.id);
      if (w && m) { w.root.position.set(m.x, this.height(m.x, m.z), m.z); w.root.rotation.y = m.yaw; }
    }
    const m = s.missing;
    if (!m) { for (const d of this.drags.values()) this.things.remove(d.root); this.drags.clear(); return; }
    for (let i = 0; i + 1 < m.trail.length; i++) {
      const p = m.trail[i];
      const q = m.trail[i + 1];
      if (this.drags.has(String(i)) || !g.isExplored(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) continue;
      const d = this.instance(dragModel());
      const x = p.x / TILE;
      const z = p.y / TILE;
      d.root.position.set(x, this.height(x, z) + 0.02, z);
      d.root.rotation.y = Math.atan2(q.x - p.x, q.y - p.y);
      this.drags.set(String(i), d);
    }
  }

  private syncSigns(g: Game): void {
    for (const p of g.state.prospects) {
      if (!p.seen) continue;
      let e = this.signs.get(p.id);
      const x = p.tx + 0.5;
      const z = p.ty + 0.5;
      if (!e) {
        e = { patch: this.decal(x, z, 2.6, p.sign === 'frost' ? this.frostMat : this.rustMat), flag: null };
        this.things.add(e.patch);
        this.signs.set(p.id, e);
      }
      // Proved ground is drawn by the terrain; a place with nothing in it fades to its flag.
      e.patch.visible = p.status !== 'done';
      const taken = p.status !== 'new';
      if (taken && !e.flag) {
        e.flag = this.instance(flagModel(p.sign === 'frost'));
        e.flag.root.position.set(x, this.height(x, z), z);
        e.flag.root.rotation.y = p.id;
      } else if (!taken && e.flag) { this.things.remove(e.flag.root); e.flag = null; }
    }
  }

  /** Two lines of marks behind the rover, the oldest ones wiped first. */
  private layTracks(): void {
    const v = this.rover.get(0);
    if (!v || this.mode === 'intro') return;
    const dx = v.x - this.lastTrack.x;
    const dz = v.z - this.lastTrack.z;
    if (dx * dx + dz * dz < 0.04) return;
    const far = dx * dx + dz * dz > 4;
    this.lastTrack = { x: v.x, z: v.z };
    if (far) return;
    const m = new THREE.Matrix4();
    for (const s of [-1, 1]) {
      const x = v.x + Math.cos(v.yaw) * 0.33 * s;
      const z = v.z - Math.sin(v.yaw) * 0.33 * s;
      const h = (a: number, b: number) => this.height(x + a, z + b);
      // Lies on the slope: its normal from the heights around it.
      const n = new THREE.Vector3(h(-0.1, 0) - h(0.1, 0), 0.2, h(0, -0.1) - h(0, 0.1)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw));
      this.tracks.setMatrixAt(this.trackNo, m.compose(new THREE.Vector3(x, h(0, 0) + 0.025, z), q, new THREE.Vector3(1, 1, 1)));
      this.trackNo = (this.trackNo + 1) % TRACKS;
      this.tracks.count = Math.min(TRACKS, Math.max(this.tracks.count, this.trackNo || TRACKS));
    }
    this.tracks.instanceMatrix.needsUpdate = true;
  }

  /** A dust devil that wanders across the plain by day, when there is no storm. */
  private spinDevil(now: number): void {
    const t = now / 1000;
    const turn = Math.floor(t / 70);
    const u = (t % 70) / 45; // seen for 45 seconds, gone for 25
    this.devil.visible = !this.low && u < 1 && this.mood.dark < 0.3 && this.mood.storm < 0.1 && this.mode !== 'intro';
    if (!this.devil.visible) return;
    const x = 6 + ((turn * 17) % 36) + u * 10 + Math.sin(t * 0.7) * 1.2;
    const z = 6 + ((turn * 23) % 32) + Math.cos(t * 0.5) * 1.5;
    const p = this.devil.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < DEVIL; i++) {
      const h = ((i / DEVIL) * 6 + t * (0.5 + (i % 5) * 0.12)) % 6;
      const r = 0.14 + h * 0.13 + (i % 3) * 0.05;
      const a = t * (6 - h * 0.5) + i * 2.4;
      p.setXYZ(i, Math.cos(a) * r + Math.sin(t + h * 0.6) * h * 0.08, h, Math.sin(a) * r);
    }
    p.needsUpdate = true;
    this.devil.position.set(x, this.height(x, z), z);
    (this.devil.material as THREE.PointsMaterial).opacity = 0.2 * Math.min(1, u * 8, (1 - u) * 8);
  }

  /** Builds the shaders for night as well as day, so dusk does not stutter. */
  private warmUp(): void {
    const lights = [...this.lamps, this.beamLight];
    const now = lights[0].visible;
    for (const l of lights) l.visible = !now;
    this.renderer.compile(this.scene, this.camera);
    for (const l of lights) l.visible = now;
  }

  /** Lamps on the closest lit buildings, and the rover's headlights, once it gets dark. */
  private syncLamps(g: Game, view: View): void {
    if (this.low) return;
    const on = Math.min(1, this.mood.dark * 1.3 + this.mood.storm * 0.6);
    const span = MAP_PX / view.zoom / PX;
    const fx = view.camX / PX + span / 2;
    const fz = view.camY / PX + span / 2;
    const lit = on < 0.05 ? [] : g.state.buildings
      .filter((b) => b.built && b.kind !== 'solar' && b.kind !== 'berm' && this.buildings.get(b.id)?.halo.visible)
      .map((b) => ({ b, c: centre(b) }))
      .map((e) => ({ ...e, d: (e.c.x - fx) ** 2 + (e.c.z - fz) ** 2 }))
      .sort((p, q) => p.d - q.d);
    this.lamps.forEach((l, i) => {
      const e = lit[i];
      l.intensity = e ? on * (e.b.kind === 'lander' ? 2.6 : e.b.kind === 'battery' ? 0.5 : 1.5) : 0;
      if (!e) return;
      l.color.set(e.b.kind === 'smelter' ? '#ff7a2c' : e.b.kind === 'battery' ? '#7dffb0' : '#ffb566');
      l.position.set(e.c.x + 0.1, this.buildings.get(e.b.id)!.y + (e.b.kind === 'lander' ? 1.1 : 0.85), e.c.z + 0.62);
    });
    const v = this.rover.get(0);
    this.beamLight.intensity = v && v.inst.root.visible ? on * 12 : 0;
    // By day they are left out altogether: every lamp costs time on every pixel.
    const dusk = on > 0.02;
    if (this.beamLight.visible !== dusk) for (const l of [...this.lamps, this.beamLight]) l.visible = dusk;
    if (!v) return;
    const y = this.height(v.x, v.z);
    this.beamLight.position.set(v.x + Math.sin(v.yaw) * 0.45, y + 0.45, v.z + Math.cos(v.yaw) * 0.45);
    this.beamLight.target.position.set(v.x + Math.sin(v.yaw) * 5, y, v.z + Math.cos(v.yaw) * 5);
  }

  /** What rises, drips and sparks around the colony. Only while time runs. */
  private syncParticles(g: Game, now: number, dt: number): void {
    const s = g.state;
    if (s.tick !== this.seenTick) { this.seenTick = s.tick; this.movedAt = now; }
    const p = this.particles;
    const often = (perSecond: number) => Math.random() < perSecond * dt;
    if (!this.low && now - this.movedAt < 400) {
      for (const b of s.buildings) {
        const e = this.buildings.get(b.id);
        if (!e) continue;
        const c = centre(b);
        if (!b.built) {
          // Assembly: welding light and a little dust.
          if (b.progress > 0 && often(9)) p.sparks.emit(c.x, e.y + 0.1 + Math.random() * 0.5, c.z, { n: 3, spread: 0.3, stray: 0.9, v: [0, 0.5, 0], life: 0.45, size: [0.05, 0.02], color: '#ffd9a0', alpha: 1, fall: 3.5 });
          if (b.progress > 0 && often(5)) p.haze.emit(c.x, e.y + 0.05, c.z, { n: 1, spread: 0.45, v: [0, 0.12, 0], stray: 0.1, life: 1.6, size: [0.25, 0.9], color: '#c98a64', alpha: 0.22 });
          continue;
        }
        if (!b.powered) continue;
        if (b.kind === 'smelter' && often(9)) p.haze.emit(c.x + 0.2, e.y + 0.88, c.z - 0.3, { n: 1, spread: 0.03, v: [0.16, 0.55, -0.04], stray: 0.06, life: 3.4, size: [0.14, 0.95], color: '#7a6a60', alpha: 0.3 });
        if (b.kind === 'smelter' && often(3)) p.sparks.emit(c.x - 0.1, e.y + 0.72, c.z - 0.04, { n: 2, spread: 0.08, v: [0, 0.8, 0], stray: 0.35, life: 0.8, size: [0.045, 0.01], color: '#ff9a3c', alpha: 1, fall: 1.4 });
        if (b.kind === 'printer' && often(2.4)) p.sparks.emit(c.x + 0.1, e.y + 0.3, c.z + 0.28, { n: 4, spread: 0.02, v: [0, 0.4, 0.2], stray: 0.6, life: 0.4, size: [0.04, 0.01], color: '#ffc27a', alpha: 1, fall: 3 });
        if ((b.kind === 'waterplant' || b.kind === 'electrolyzer' || b.kind === 'sabatier') && often(3)) p.haze.emit(c.x, e.y + 0.75, c.z - 0.1, { n: 1, spread: 0.05, v: [0.1, 0.4, 0], stray: 0.05, life: 1.8, size: [0.08, 0.55], color: '#e8e4e0', alpha: 0.2 });
        if (b.kind === 'co2capture' && often(6)) p.haze.emit(c.x, e.y + 0.6, c.z, { n: 1, spread: 0.2, v: [0, 0.9, 0], stray: 0.12, life: 1, size: [0.1, 0.5], color: '#d8c4b4', alpha: 0.14 });
        if (b.firing) {
          const t = s.aliens.find((a) => a.id === b.firing);
          if (!t) continue;
          const tx = t.x / TILE;
          const tz = t.y / TILE;
          const l = Math.hypot(tx - c.x, tz - c.z) || 1;
          if (often(14)) p.sparks.emit(c.x + ((tx - c.x) / l) * 0.66, e.y + 0.63, c.z + ((tz - c.z) / l) * 0.66, { n: 1, life: 0.1, size: [0.55, 0.25], color: '#ffb45a', alpha: 1 });
          if (often(12)) p.sparks.emit(tx, this.height(tx, tz) + 0.25, tz, { n: 3, spread: 0.08, v: [0, 0.9, 0], stray: 1, life: 0.4, size: [0.06, 0.02], color: '#ff8a4a', alpha: 1, fall: 4 });
        }
      }
      // Feet, wheels and drills.
      for (const r of s.robots) {
        const m = this.robots.get(r.id);
        if (!m || r.dead || r.down) continue;
        if (m.gait > 0.4 && often(7)) p.haze.emit(m.x, this.height(m.x, m.z) + 0.04, m.z, { n: 1, spread: 0.08, v: [0, 0.1, 0], stray: 0.05, life: 1, size: [0.12, 0.42], color: '#cf8d66', alpha: 0.24 });
        const digs = (r.task?.type === 'mine' && r.task.phase === 'dig') || (r.task?.type === 'sample' && r.task.phase === 'go' && m.gait < 0.15);
        if (digs && often(14)) p.haze.emit(m.x + Math.sin(m.yaw) * 0.25, this.height(m.x, m.z) + 0.06, m.z + Math.cos(m.yaw) * 0.25, { n: 2, spread: 0.06, v: [0, 0.6, 0], stray: 0.35, life: 0.9, size: [0.08, 0.4], color: '#b8734e', alpha: 0.4, fall: 0.9 });
      }
      for (const a of s.aliens) {
        const m = this.aliens.get(a.id);
        if (m && m.inst.root.visible && a.role !== 'observer' && m.gait > 0.3 && often(10)) p.haze.emit(m.x, this.height(m.x, m.z) + 0.05, m.z, { n: 1, spread: 0.2, v: [0, 0.16, 0], stray: 0.1, life: 1.3, size: [0.2, 0.75], color: '#b97a58', alpha: 0.26 });
      }
      const v = this.rover.get(0);
      if (v && v.gait > 0.3 && this.mode !== 'intro' && often(34)) {
        const side = Math.random() < 0.5 ? -0.33 : 0.33;
        p.haze.emit(v.x - Math.sin(v.yaw) * 0.45 + Math.cos(v.yaw) * side, this.height(v.x, v.z) + 0.06, v.z - Math.cos(v.yaw) * 0.45 - Math.sin(v.yaw) * side, { n: 1, spread: 0.06, v: [-Math.sin(v.yaw) * 0.5, 0.35, -Math.cos(v.yaw) * 0.5], stray: 0.2, life: 1.9, size: [0.18, 1.1], color: '#d69a74', alpha: 0.3 });
      }
      // The ship's exhaust drives the dust away in a ring as it comes down.
      if (this.ship && this.ship.up < 9) {
        const near = 1 - this.ship.up / 9;
        for (let i = 0; i < 4; i++) {
          if (!often(90 * near)) continue;
          const a = Math.random() * Math.PI * 2;
          p.haze.emit(g.cx + Math.cos(a) * 0.7, this.height(g.cx, g.cy) + 0.1, g.cy + Math.sin(a) * 0.7, { n: 1, v: [Math.cos(a) * 3.2, 0.5, Math.sin(a) * 3.2], stray: 0.5, life: 1.7, size: [0.5, 2.4], color: '#d69a74', alpha: 0.42 });
        }
      }
    }
    const h = this.canvas.clientHeight * this.ratio;
    // Dust takes the light of the hour.
    const light = new THREE.Color('#ffffff').lerp(new THREE.Color('#3a4468'), this.mood.dark * 0.85);
    p.update(dt, h / (2 * Math.tan((FOV / 2) * DEG)), light);
  }

  /** Pressure tubes and conduits between buildings that stand side by side. */
  private syncTubes(g: Game): void {
    const live = new Set<string>();
    for (const b of g.state.buildings) {
      if (!b.built || b.kind === 'berm' || b.kind === 'lander' || b.kind === 'outpost') continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const o = g.occupied(b.tx + dx, b.ty + dy);
        if (!o || !o.built || o.kind === 'berm' || o.kind === 'lander' || o.kind === 'outpost' || (b.kind === 'solar' && o.kind === 'solar')) continue;
        const key = `${b.id}-${o.id}`;
        live.add(key);
        if (this.tubes.has(key)) continue;
        const t = this.instance(tubeModel());
        const x = b.tx + 0.5 + dx * 0.5;
        const z = b.ty + 0.5 + dy * 0.5;
        t.root.position.set(x, Math.max(this.height(x, z), ((this.buildings.get(b.id)?.y ?? 0) + (this.buildings.get(o.id)?.y ?? 0)) / 2), z);
        t.root.rotation.y = dy ? Math.PI / 2 : 0;
        this.tubes.set(key, t);
      }
    }
    for (const [k, t] of this.tubes) if (!live.has(k)) { this.things.remove(t.root); this.tubes.delete(k); }
  }

  private addNest(n: Nest, ruin: boolean, level: number) {
    const x = n.tx + 0.5;
    const z = n.ty + 0.5;
    const inst = this.instance(ruin ? ruinModel() : nestModel());
    inst.root.position.set(x, this.height(x, z), z);
    // Territory: a dashed ring in the threat level's colour.
    const ring = ruin ? null : this.markMesh(this.circle(x, z, NEST_TERRITORY + 0.5), 0.09, LEVEL_COLORS[level - 1], 0.75, true);
    if (ring) this.things.add(ring);
    if (!ruin) this.things.add(this.decal(x, z, 6.5, this.lifeMat));
    const e = { inst, ruin, ring, level };
    this.nests.set(n.id, e);
    return e;
  }

  private syncGuides(g: Game, view: View, now: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(now / 450);
    const l = g.lander();
    const obj = view.objective;
    const lc = l ? centre(l) : null;
    const survey = obj === 'map' || obj === 'ice' || obj === 'nest';
    this.mark('survey', survey ? 'on' : null, () => this.markMesh(this.circle(g.cx, g.cy, MAP_SURVEY_RADIUS), 0.08, '#cfe8ff', 0.5, true));
    const cover = obj === 'turret' && lc;
    this.mark('cover', cover ? `${lc.x},${lc.z}` : null, () => this.markMesh(this.circle(lc!.x, lc!.z, TURRET_RANGE / TILE), 0.07, '#ffc878', 0.6, true));
    const n = cover ? g.nearestKnownNest() : undefined;
    this.mark('toNest', n ? `${n.id}` : null, () => {
      const pts = Array.from({ length: 61 }, (_, i) => [lc!.x + ((n!.tx + 0.5 - lc!.x) * i) / 60, lc!.z + ((n!.ty + 0.5 - lc!.z) * i) / 60] as [number, number]);
      return this.markMesh(pts, 0.1, '#ffc878', 0.8, true);
    });
    const ice = obj === 'water' ? nearestIceDeposit(g) : [];
    const ix = ice.reduce((a, t) => a + t.tx + 0.5, 0) / (ice.length || 1);
    const iz = ice.reduce((a, t) => a + t.ty + 0.5, 0) / (ice.length || 1);
    this.mark('ice', ice.length ? `${ix},${iz}` : null, () => this.markMesh(this.circle(ix, iz, 3), 0.1, '#bfefff', 0.9, true));
    const iceMark = this.marks.get('ice');
    if (iceMark) (iceMark.mesh.material as THREE.MeshBasicMaterial).opacity = 0.4 + pulse * 0.5;
    this.terrain!.uniforms.uIce.value = obj === 'water' ? pulse * 0.35 : 0;

    // Supply lines: the way robots walk to each outpost, blue while it has supplies, red once cut off.
    for (const b of g.state.buildings) {
      if (b.kind !== 'outpost' || !l) continue;
      const on = g.supplied(b);
      this.mark('supply' + b.id, `${on || !b.built}`, () => {
        const corners = g.route(l, b).map((p) => [p.x / TILE, p.y / TILE] as [number, number]);
        const pts: [number, number][] = [];
        for (let i = 0; i + 1 < corners.length; i++) {
          const n = Math.max(1, Math.round(Math.hypot(corners[i + 1][0] - corners[i][0], corners[i + 1][1] - corners[i][1]) * 4));
          for (let j = 0; j < n; j++) pts.push([corners[i][0] + ((corners[i + 1][0] - corners[i][0]) * j) / n, corners[i][1] + ((corners[i + 1][1] - corners[i][1]) * j) / n]);
        }
        pts.push(corners[corners.length - 1]);
        return this.markMesh(pts, 0.1, on || !b.built ? '#7fd0ff' : '#ff6a5a', 0.7, true);
      });
    }
    for (const name of [...this.marks.keys()]) if (name.startsWith('supply') && !g.building(Number(name.slice(6)))) this.mark(name, null, () => null as never);

    // Selection: a ring under the robot or building.
    let sx = 0;
    let sz = 0;
    let sr = 0;
    let range = '';
    if (view.selected?.k === 'r') {
      const m = this.robots.get(view.selected.id);
      if (m) { sx = m.x; sz = m.z; sr = 0.46; }
    } else if (view.selected?.k === 'v') {
      const m = this.rover.get(0);
      if (m) { sx = m.x; sz = m.z; sr = 0.75; }
    } else if (view.selected) {
      const b = g.building(view.selected.id);
      if (b) {
        ({ x: sx, z: sz } = centre(b));
        sr = b.kind === 'lander' ? 1.35 : 0.74;
        if (b.kind === 'turret') range = `${sx},${sz}`;
      }
    }
    this.mark('sel', sr ? `${sx.toFixed(2)},${sz.toFixed(2)},${sr}` : null, () => this.markMesh(this.circle(sx, sz, sr), 0.07, '#ffffff', 1, false));

    // Placement: the building's ghost, the tile grid, and the turret's range.
    // (The landing site works the same way, with the ship as the building.)
    const rv = g.state.rover;
    // While it is steered by hand its next stop is always just ahead: not worth a mark.
    const to = rv?.to && (this.mode === 'map' || Math.hypot(rv.to.x - rv.x, rv.to.y - rv.y) > 5 * TILE) ? rv.to : null;
    this.mark('roverTo', to ? `${to.x},${to.y}` : null, () => this.markMesh(this.circle(to!.x / TILE, to!.y / TILE, 0.45), 0.09, '#7fe6ff', 0.9, true));
    const siting = !!view.siting && g.inPrologue();
    const placing = !view.hover ? null : siting ? 'lander' : view.placing;
    if (this.ghost && this.ghost.kind !== placing) { this.things.remove(this.ghost.inst.root); this.ghost = null; }
    if (placing) {
      const { tx, ty } = view.hover!;
      const x = siting ? tx + 1 : tx + 0.5;
      const z = siting ? ty + 1 : ty + 0.5;
      if (!this.ghost) this.ghost = { kind: placing, inst: this.instance(buildingModel(placing)) };
      const ok = siting ? g.siteReport(tx, ty).why === null : g.canPlace(placing, tx, ty) === null;
      this.ghost.inst.setLook(ok ? 'ok' : 'no');
      this.ghost.inst.root.position.set(x, this.height(x, z) + 0.08, z);
      this.mark('tile', `${tx},${ty},${ok}`, () => this.decal(x, z, siting ? 4 : 1, (ok ? MATERIALS.ok : MATERIALS.no).clone()));
      if (placing === 'turret') range = `${x},${z}`;
      this.terrain!.uniforms.uGrid.value.set(x, z, 1);
    } else {
      this.mark('tile', null, () => null as never);
      this.terrain!.uniforms.uGrid.value.z = 0;
    }
    // A berm line being dragged: one ghost per segment.
    const tiles = view.lineFrom && view.hover && view.placing === 'berm' ? lineTiles(view.lineFrom, view.hover) : [];
    while (this.line.length < tiles.length) this.line.push(this.instance(buildingModel('berm')));
    this.line.forEach((inst, i) => {
      const t = tiles[i];
      inst.root.visible = !!t;
      if (!t) return;
      inst.setLook(g.canPlace('berm', t.tx, t.ty) === null ? 'ok' : 'no');
      inst.root.position.set(t.tx + 0.5, this.height(t.tx + 0.5, t.ty + 0.5) + 0.06, t.ty + 0.5);
    });
    this.mark('range', range || null, () => {
      const [x, z] = range.split(',').map(Number);
      return this.markMesh(this.circle(x, z, TURRET_RANGE / TILE), 0.08, '#ff8ae0', 0.85, true);
    });
  }

  private light(tick: number, view: View, dt: number, now: number): void {
    const sun = sunFactor(tick);
    const m = this.mood;
    const dark = Math.max(0, (330 - sun) / 330);
    const storm = inDustStorm(tick) ? 1 : 0;
    const k = m.ready ? 1 - Math.exp(-dt * 2.5) : 1;
    m.dark += (dark - m.dark) * k;
    m.storm += (storm - m.storm) * k;
    m.ready = true;

    const span = MAP_PX / view.zoom / PX;
    const cx = view.camX / PX + span / 2;
    const cz = view.camY / PX + span / 2;
    // The sun crosses from east to west in the northern half of the sky and stays low, so shadows are long and fall toward the camera.
    const day = sun > 0;
    const a = day ? ((timeOfDay(tick) - TICKS_PER_SOL / 4) / (TICKS_PER_SOL / 2)) * Math.PI : 2.2;
    const elev = (day ? 16 + (sun / 1000) * 20 : 48) * DEG;
    const dir = this.tmp.set(Math.cos(a) * Math.cos(elev), Math.sin(elev), -0.75 * Math.cos(elev)).normalize();
    this.sun.position.set(cx + dir.x * 70, dir.y * 70, cz + dir.z * 70);
    this.sun.target.position.set(cx, 0, cz);
    const reach = Math.min(52, span * 1.05 + 5);
    const cam = this.sun.shadow.camera;
    if (cam.right !== reach) {
      cam.left = cam.bottom = -reach;
      cam.right = cam.top = reach;
      cam.near = 1;
      cam.far = 160;
      cam.updateProjectionMatrix();
    }
    const c = (x: string, y: string, t: number) => new THREE.Color(x).lerp(new THREE.Color(y), t);
    this.sun.color.copy(c('#ffd8ae', '#8fa9ff', m.dark)).lerp(new THREE.Color('#ff9a50'), m.storm * 0.6);
    this.sun.intensity = (4.1 + (0.85 - 4.1) * m.dark) * (1 - m.storm * 0.6);
    this.sky.color.copy(c('#f0c3a2', '#5f7fd8', m.dark)).lerp(new THREE.Color('#e08a4a'), m.storm * 0.7);
    this.sky.groundColor.copy(c('#7a3a22', '#1c1a38', m.dark));
    this.sky.intensity = 1 - m.dark * 0.42 + m.storm * 0.5;
    if (this.scene.environment) this.scene.environmentIntensity = 0.4 * (1 - m.dark * 0.7);
    this.fog.color.copy(c('#b4653c', '#141a38', m.dark)).lerp(c('#b8652f', '#3a2530', m.dark), m.storm);
    if (this.mode === 'map') {
      this.fog.near = this.dist * (1.25 - m.storm * 0.75);
      this.fog.far = this.dist + (95 - m.storm * 62);
    } else {
      // Haze toward the horizon; from high up the ground itself sinks into it.
      this.fog.near = this.mode === 'chase' ? 14 - m.storm * 10 : 22;
      this.fog.far = (this.mode === 'chase' ? 85 : 112) - m.storm * 55;
      this.fog.color.lerp(c('#d39a6c', '#1b2448', m.dark), 0.55);
    }
    this.dome.visible = this.mode !== 'map';
    if (this.dome.visible) {
      const u = this.dome.material.uniforms;
      this.dome.position.copy(this.camera.position);
      u.uLow.value.copy(this.fog.color);
      u.uHigh.value.copy(c('#8a5a44', '#070a1c', m.dark));
      u.uSun.value.copy(dir);
      u.uGlow.value = (day ? 1 : 0) * (1 - m.storm);
    }
    this.terrain!.uniforms.uVeil.value = this.mode === 'map' ? 1 : this.mode === 'chase' ? 0.4 : 0;
    this.haloMat.opacity = m.dark * 0.5 + m.storm * 0.15;

    // Storm: dust streaming past the camera's focus.
    const dm = this.dust.material as THREE.PointsMaterial;
    dm.opacity = m.storm * 0.38;
    this.dust.visible = m.storm > 0.02;
    if (this.dust.visible) {
      const p = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = (arr[i] + dt * (0.22 + (i % 7) * 0.03)) % 1;
        arr[i + 1] = (arr[i + 1] + dt * 0.02 * Math.sin(now / 600 + i) + 1) % 1;
      }
      p.needsUpdate = true;
      const w = this.dist * 1.6;
      this.dust.scale.set(w, this.dist * 0.35, w);
      this.dust.position.set(cx - w / 2, -0.5, cz - w / 2);
      dm.size = this.dist * 0.022;
    }
  }

  private syncDebris(fx: Fx): void {
    const list = fx.debrisItems();
    const n = Math.min(MAX_DEBRIS, list.length);
    this.debris.count = n;
    this.debris.visible = n > 0;
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const d = list[list.length - 1 - i];
      const x = d.x / PX;
      const z = d.y / PX;
      m.makeRotationY(d.x + d.y).scale(new THREE.Vector3(d.w / PX, 0.1, d.h / PX)).setPosition(x, this.height(x, z) + 0.04, z);
      this.debris.setMatrixAt(i, m);
    }
    if (n) this.debris.instanceMatrix.needsUpdate = true;
  }

  /** Draws a frame. Returns false when it skipped one to hold the low-quality frame rate. */
  render(g: Game, view: View, fx: Fx, now: number): boolean {
    if (this.low && g === this.game && now - this.lastNow < LOW_FRAME_MS) return false;
    if (g !== this.game) this.reset(g);
    const ms = now - this.lastNow;
    const dt = Math.min(0.15, ms / 1000);
    this.lastNow = now;
    this.frameNo++;
    this.tune(ms);
    // Behind the rover the camera needs to know where it is this frame, so it is placed after the units move.
    this.aim(view);
    this.terrain!.updateMask(g);
    this.terrain!.updateSites(g, !!view.siting);
    this.syncBuildings(g, fx, now, dt);
    this.syncUnits(g, fx, now, dt);
    if (view.chase || view.intro != null) this.aim(view);
    this.syncLanding(view);
    this.syncSites(g, now);
    this.syncShip(g, dt, now);
    this.syncNests(g, now);
    this.syncMouths(g, now);
    this.syncEvidence(g, now);
    this.syncTubes(g);
    this.syncSigns(g);
    this.layTracks();
    this.spinDevil(now);
    this.syncLamps(g, view);
    if (this.ao && !this.aoOff) this.ao.enabled = this.dist < AO_REACH;
    if (this.frameNo === 3 && !this.low) this.warmUp();
    this.syncParticles(g, now, dt);
    this.syncGuides(g, view, now);
    this.syncDebris(fx);
    this.light(g.state.tick, view, dt, now);
    // Shadows are half the cost of a frame and nothing here moves fast: redraw them every other frame.
    this.renderer.shadowMap.needsUpdate = this.frameNo % 2 === 0 || this.frameNo < 4;
    if (this.composer) {
      this.grade!.uniforms.uTime.value = (now / 1000) % 61;
      this.grade!.uniforms.uNight.value = this.mood.dark;
      this.renderer.setRenderTarget(this.shot);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      this.composer.render();
    }
    else this.renderer.render(this.scene, this.camera);
    return true;
  }

  /** Gives up shadow detail, resolution and contact shadows, in that order, when the machine cannot hold about 45 frames a second. */
  private tune(ms: number): void {
    if (this.low || document.hidden || ms > 400) return; // a long gap is a background tab, not a slow GPU
    this.slow = this.slow * 0.97 + ms * 0.03;
    if (this.slow < 23 || this.frameNo % 120 !== 0) return; // short of about 45 frames a second
    if (this.ao && !this.aoOff && this.slow > 30) { this.aoOff = true; this.ao.enabled = false; }
    else if (this.sun.shadow.mapSize.x > 2048) {
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    } else if (this.ratio > 1) this.ratio = 1;
    else if (this.ao && !this.aoOff) { this.aoOff = true; this.ao.enabled = false; }
    else if (this.sun.shadow.mapSize.x > 1024) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    } else if (this.ratio > 0.7) this.ratio = 0.7;
    this.slow = 0;
  }

  /** Progress (0–1) of what a building is doing, or null when it has nothing to show. */
  static work(b: Building): number | null {
    const r = BUILDINGS[b.kind].recipe;
    if (r && b.work > 0) return b.work / r.ticks;
    if (b.kind === 'lab' && b.work > 0) return b.work / LAB_TICKS;
    return null;
  }
}

function disposeMesh(m: THREE.Mesh): void {
  m.geometry.dispose();
  (m.material as THREE.Material).dispose();
}

/** Small pictures of the buildings and robots for the HUD, as data URLs. One short-lived renderer draws them all. */
export function thumbnails(): { buildings: Partial<Record<BuildingKind, string>>; robots: Partial<Record<Tool | 'bare' | 'rover', string>> } {
  const size = 112;
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight('#fff1dd', 3.2);
  key.position.set(-2, 4, 3);
  scene.add(key, new THREE.HemisphereLight('#cfe6ff', '#6b4a3a', 1.9));
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  const shot = (m: Model, radius: number, mid: number): string => {
    const i = new Instance(m, false);
    i.root.rotation.y = 0.6;
    scene.add(i.root);
    const d = radius * 4.6;
    cam.position.set(0, mid + d * 0.5, d * 0.87);
    cam.lookAt(0, mid, 0);
    r.render(scene, cam);
    scene.remove(i.root);
    return r.domElement.toDataURL('image/png');
  };
  const out: ReturnType<typeof thumbnails> = { buildings: {}, robots: {} };
  for (const k of BUILDABLE) { const m = buildingModel(k); out.buildings[k] = shot(m, 0.62, m.top * 0.36); }
  out.robots.bare = shot(robotModel([]), 0.5, 0.45);
  for (const t of TOOL_IDS) out.robots[t] = shot(robotModel([t]), 0.5, 0.45);
  out.robots.rover = shot(roverModel(), 0.6, 0.38);
  r.dispose();
  r.forceContextLoss();
  return out;
}
