// The rover's arrival, as a short scene before the player takes control: the
// capsule falls, its parachute opens, a descent stage lowers the rover on
// cables and flies away. (On Mars the air is too thin for a parachute alone.)
// Driven only by the time in seconds, so it can be skipped at any point.

import * as THREE from 'three';
import { Instance, MATERIALS, capsuleModel, chuteModel, descentStageModel } from './models.ts';

/** Keyframes: [second, value]. */
type Track = [number, number][];
/** Height of the vehicle above the ground, tiles. */
const HEIGHT: Track = [[0, 74], [8, 48], [17, 17], [21, 6], [24, 2], [24.7, 2], [27.5, 34]];
/** How far the rover hangs below the descent stage. */
const HANG: Track = [[0, 0.5], [19.5, 0.5], [23, 2], [40, 2]];
const CHUTE_AT = 8;
const SEPARATION = 17;
const TOUCHDOWN = 24;
/** Length of the whole scene, seconds. */
export const LANDING_S = 27.5;
/** When each line of Mission Control's introduction starts. */
export const LANDING_CUES = [0.4, 9, 24.2];

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A smooth curve through the keyframes that never overshoots them. */
function at(track: Track, t: number): number {
  const n = track.length;
  if (t <= track[0][0]) return track[0][1];
  if (t >= track[n - 1][0]) return track[n - 1][1];
  let i = 0;
  while (t > track[i + 1][0]) i++;
  const slope = (j: number) => (track[j + 1][1] - track[j][1]) / (track[j + 1][0] - track[j][0]);
  const tangent = (j: number) => {
    if (j === 0) return slope(0);
    if (j === n - 1) return slope(n - 2);
    const a = slope(j - 1);
    const b = slope(j);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [t0, v0] = track[i];
  const [t1, v1] = track[i + 1];
  const h = t1 - t0;
  const u = (t - t0) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return v0 * (2 * u3 - 3 * u2 + 1) + tangent(i) * h * (u3 - 2 * u2 + u) + v1 * (3 * u2 - 2 * u3) + tangent(i + 1) * h * (u3 - u2);
}

export class Landing {
  readonly group = new THREE.Group();
  private capsule = new Instance(capsuleModel(), false);
  private stage = new Instance(descentStageModel());
  private chute: THREE.Mesh;
  private glow: THREE.Sprite;
  private jets: THREE.Mesh[] = [];
  private cables: THREE.Mesh[] = [];
  private puff: THREE.Points;
  private puffDir: Float32Array;

  constructor(soft: THREE.Texture) {
    this.chute = new THREE.Mesh(chuteModel().body!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#ff7a2c', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    const jet = new THREE.ConeGeometry(0.07, 1, 10, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
    const jetMat = new THREE.MeshBasicMaterial({ color: '#ffa860', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const wire = new THREE.CylinderGeometry(0.008, 0.008, 1, 4).translate(0, -0.5, 0);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const j = new THREE.Mesh(jet, jetMat);
      j.position.set(x * 0.46, -0.06, z * 0.46);
      j.rotation.set(-z * 0.3, 0, x * 0.3); // angled outward, away from the rover
      this.stage.root.add(j);
      this.jets.push(j);
      if (x + z === -2) continue;
      const c = new THREE.Mesh(wire, MATERIALS.body.clone());
      (c.material as THREE.MeshStandardMaterial).vertexColors = false;
      c.position.set(x * 0.12, 0, z * 0.16);
      this.stage.root.add(c);
      this.cables.push(c);
    }
    const n = 90;
    this.puffDir = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.puffDir.set([Math.cos(i * 2.4) * (0.5 + (i % 7) / 8), 0.1 + (i % 5) * 0.07, Math.sin(i * 2.4) * (0.5 + (i % 7) / 8)], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.puff = new THREE.Points(g, new THREE.PointsMaterial({ map: soft, color: '#d8946a', size: 1.5, transparent: true, depthWrite: false }));
    this.puff.frustumCulled = false;
    this.group.add(this.capsule.root, this.stage.root, this.chute, this.glow, this.puff);
  }

  dispose(): void {
    this.chute.geometry = new THREE.BufferGeometry(); // the model's own geometry stays in the cache
    for (const m of [this.chute, this.glow, ...this.jets, ...this.cables]) (m.material as THREE.Material).dispose();
    this.jets[0].geometry.dispose();
    this.cables[0].geometry.dispose();
    this.puff.geometry.dispose();
    (this.puff.material as THREE.Material).dispose();
  }

  /**
   * Poses everything `t` seconds in, over the landing point (x, y, z), and the
   * camera with it. Returns where the rover is, or null while the capsule holds it.
   */
  update(t: number, x: number, y: number, z: number, camera: THREE.PerspectiveCamera): THREE.Vector3 | null {
    const h = at(HEIGHT, t);
    // It comes in from the east on a slant, and the stage leaves to the west.
    const drift = t < TOUCHDOWN ? Math.max(0, h - 2) * 0.35 : -Math.max(0, h - 2) * 0.8;
    const p = new THREE.Vector3(x + drift, y + h, z - Math.max(0, h - 2) * 0.12);
    const swing = t < SEPARATION ? Math.sin(t * 1.7) * 0.07 * smooth(CHUTE_AT, CHUTE_AT + 1.5, t) : 0;

    const free = t >= SEPARATION;
    this.capsule.root.visible = t < SEPARATION + 3;
    this.chute.visible = t >= CHUTE_AT && t < SEPARATION + 6;
    // Once the stage drops out, the empty shell hangs back under its parachute.
    const gone = free ? (t - SEPARATION) ** 1.5 * 2.4 : 0;
    const shell = p.clone();
    if (free) shell.set(x + (17 - 2) * 0.35 + gone * 1.1, y + 17 + gone, z - 1.8 - gone * 0.6);
    this.capsule.root.position.copy(shell);
    this.capsule.root.rotation.set(0.12, t * 0.12, swing);
    const open = smooth(CHUTE_AT, CHUTE_AT + 1.1, t);
    this.chute.position.copy(shell);
    this.chute.rotation.set(0.04, 0, -swing * 1.3);
    this.chute.scale.set(0.15 + 0.85 * open, 0.5 + 0.5 * open, 0.15 + 0.85 * open);
    const heat = 1 - smooth(3, 7, t);
    this.glow.visible = heat > 0.01;
    this.glow.position.copy(p).y -= 0.35;
    this.glow.scale.set(5.2, 3.4, 1);
    this.glow.material.opacity = heat * (0.8 + 0.1 * Math.sin(t * 41));

    const hang = at(HANG, t);
    this.stage.root.visible = free;
    this.stage.root.position.copy(p);
    this.stage.root.rotation.set(0, 0, t > TOUCHDOWN + 0.7 ? smooth(TOUCHDOWN + 0.7, LANDING_S, t) * 0.5 : 0);
    this.jets.forEach((j, i) => { j.scale.y = 0.75 + 0.2 * Math.sin(t * 63 + i * 2) + 0.12 * Math.sin(t * 101 + i); });
    for (const c of this.cables) { c.visible = t < TOUCHDOWN + 0.5; c.scale.y = Math.max(0.01, hang - 0.38); }

    const blown = t - (TOUCHDOWN - 3);
    this.puff.visible = blown > 0;
    if (blown > 0) {
      const a = this.puff.geometry.getAttribute('position') as THREE.BufferAttribute;
      const r = 1 + blown * 1.1;
      for (let i = 0; i < a.count; i++) a.setXYZ(i, this.puffDir[i * 3] * r, this.puffDir[i * 3 + 1] * r, this.puffDir[i * 3 + 2] * r);
      a.needsUpdate = true;
      this.puff.position.set(x, y, z);
      (this.puff.material as THREE.PointsMaterial).opacity = 0.34 * smooth(0, 1.5, blown) * (1 - smooth(3.4, 6.4, blown));
    }

    // Camera: alongside the capsule, then back to take in the parachute, then waiting on the ground.
    const turn = 0.5 + t * 0.045;
    const back = 5 + 9 * smooth(CHUTE_AT, CHUTE_AT + 2.5, t);
    const air = new THREE.Vector3(p.x + Math.sin(turn) * back, p.y + 3.4 - 4.9 * smooth(CHUTE_AT - 3, CHUTE_AT + 3, t), p.z + Math.cos(turn) * back);
    const ground = new THREE.Vector3(x + 3.4 - (t - SEPARATION) * 0.1, y + 1.2, z + 6.2);
    const down = smooth(SEPARATION - 2.5, SEPARATION + 1.5, t);
    camera.position.lerpVectors(air, ground, down);
    const look = p.clone();
    // Leaves room for the title on the left; the capsule moves to the middle as the scene starts.
    const aside = 1.5 * (1 - smooth(0.3, 4, t)) * Math.min(1, camera.aspect - 0.4);
    look.x -= Math.cos(turn) * aside;
    look.z += Math.sin(turn) * aside;
    look.y += 1.9 * smooth(CHUTE_AT, CHUTE_AT + 1.5, t) * (1 - down);
    // After touchdown the rover is what matters, not the stage flying off.
    const stay = smooth(TOUCHDOWN - 2.5, TOUCHDOWN, t);
    look.lerp(new THREE.Vector3(x, y + 0.9, z), stay);
    camera.lookAt(look);
    return free ? new THREE.Vector3(t < TOUCHDOWN ? p.x : x, t < TOUCHDOWN ? Math.max(y, p.y - hang) : y, t < TOUCHDOWN ? p.z : z) : null;
  }
}
