// What the test world has to climb and to carry: a tower with a ladder, a row of ledges, and loads of several sizes.
import * as THREE from 'three';
import type { Affordance, Carryable, Ladder, Ledge } from '../../src';
import { floorLabel } from './stage';
import type { Thing } from './things';

const mat = (color: string, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const STEEL = mat('#7d8791', 0.5, 0.6), SLAB = mat('#4f5964'), HOT = mat('#e0b020'), WOOD = mat('#7a4f2e'), DARK = mat('#2e3338', 0.7, 0.2), CLOTH = mat('#8a8f6a'), TIN = mat('#9aa3ab', 0.4, 0.7);
const box = (m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
};

/** A block with a ladder up its -Z face: stand in front of the ladder, facing +Z, to climb. */
export class Tower implements Thing {
  name = 'tower';
  object = new THREE.Group();
  on = true;
  readonly ladder: Ladder;
  constructor(private x: number, private z: number, private size = 2.4, readonly h = 2.8) {
    const half = size / 2, spacing = 0.28, width = 0.46, over = 1;
    this.object.add(box(SLAB, size, h, size, 0, h / 2, 0), box(HOT, size, 0.012, 0.1, 0, h + 0.004, -half + 0.05));
    // the rails stand a hand's breadth off the wall and go on above the top, to be held while stepping off
    const off = -half - 0.1;
    for (const s of [-1, 1]) this.object.add(box(STEEL, 0.04, h + over, 0.04, (s * width) / 2, (h + over) / 2, off));
    for (let y = spacing; y <= h + 1e-6; y += spacing) this.object.add(box(STEEL, width, 0.03, 0.03, 0, y, off));
    this.object.add(floorLabel('ladder', 0, -half - 1.1, 0.4));
    this.object.position.set(x, 0, z);
    this.ladder = { kind: 'ladder', base: new THREE.Vector3(x, 0, z + off), facing: new THREE.Vector3(0, 0, 1), top: h, spacing, first: spacing, width, over };
  }
  update(): void {}
  floor(x: number, z: number): number {
    return Math.abs(x - this.x) <= this.size / 2 && Math.abs(z - this.z) <= this.size / 2 ? this.h : -Infinity;
  }
  afford(): Affordance[] {
    return [this.ladder];
  }
}

/** Blocks of several heights in a row, to get up onto from their +Z side. */
export class Ledges implements Thing {
  name = 'ledges';
  object = new THREE.Group();
  on = true;
  private ledges: Ledge[] = [];
  constructor(private x: number, private z: number, readonly heights = [0.3, 0.6, 1, 1.5, 2.1], private w = 1.7, private d = 2.2) {
    heights.forEach((h, i) => {
      const cx = (i - (heights.length - 1) / 2) * w;
      this.object.add(box(i % 2 ? SLAB : STEEL, w - 0.02, h, d, cx, h / 2, 0), box(HOT, w - 0.02, 0.012, 0.08, cx, h + 0.004, d / 2 - 0.04), floorLabel(`${h} m`, cx, d / 2 + 0.6, 0.3));
      this.ledges.push({ kind: 'ledge', a: new THREE.Vector3(x + cx - w / 2, h, z + d / 2), b: new THREE.Vector3(x + cx + w / 2, h, z + d / 2), inward: new THREE.Vector3(0, 0, -1), depth: d });
    });
    this.object.position.set(x, 0, z);
  }
  update(): void {}
  floor(x: number, z: number): number {
    const i = Math.floor((x - this.x) / this.w + this.heights.length / 2);
    return i >= 0 && i < this.heights.length && Math.abs(z - this.z) <= this.d / 2 ? this.heights[i] : -Infinity;
  }
  afford(): Affordance[] {
    return this.ledges;
  }
}

/** A thing to pick up: where its middle is, how big and how heavy. */
export class Load implements Thing {
  object = new THREE.Group();
  on = true;
  readonly size: THREE.Vector3;
  /** In someone's arms: the one who carries it says where it is. */
  carried = false;
  private what: Carryable;
  constructor(readonly name: string, x: number, z: number, w: number, h: number, d: number, readonly mass: number, look: 'crate' | 'sack' | 'pail' | 'tin' = 'crate') {
    this.size = new THREE.Vector3(w, h, d);
    const m = look === 'sack' ? CLOTH : look === 'tin' || look === 'pail' ? TIN : WOOD;
    this.object.add(box(m, w, h, d));
    if (look === 'crate') for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.object.add(box(DARK, 0.03, h + 0.01, 0.03, (sx * w) / 2, 0, (sz * d) / 2));
    if (look === 'sack') this.object.add(box(DARK, w * 0.5, 0.03, d + 0.01, 0, h * 0.2, 0));
    if (look === 'pail') this.object.add(box(DARK, 0.02, 0.02, d * 0.9, 0, h / 2 + 0.08, 0), box(DARK, 0.02, 0.09, 0.02, 0, h / 2 + 0.04, d * 0.44), box(DARK, 0.02, 0.09, 0.02, 0, h / 2 + 0.04, -d * 0.44));
    const label = floorLabel(`${mass} kg`, 0, d / 2 + 0.35, 0.2);
    label.position.y = -h / 2 + 0.006;
    this.object.add(label);
    this.object.position.set(x, h / 2, z);
    this.what = { kind: 'carry', size: this.size, mass, at: this.object.position, yaw: 0, handle: look === 'pail', thing: this };
  }
  update(): void {}
  afford(): Affordance[] {
    // (it lies as it was last put down)
    const q = this.object.quaternion;
    this.what.yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    return this.carried ? [] : [this.what];
  }
}
