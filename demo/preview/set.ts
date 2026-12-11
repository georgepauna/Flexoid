// What the sets of the example scenes share: plain shapes, what of a place is solid, where its things lie when the
// scene begins, and seats made to the measure of whoever sits on them. A game brings its own.
import * as THREE from 'three';
import { handled } from '../../src';
import type { ClipContacts, Mounted, Solid, Terrain } from '../../src';

export const mat = (color: string, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
/** A surface that shines by itself: a lamp, a lit window, a screen. */
export const lit = (color: string, by = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: by, roughness: 1 });

export function box(m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
export function cyl(m: THREE.Material, r0: number, r1: number, h: number, x = 0, y = 0, z = 0, seg = 16): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
export const group = (...parts: THREE.Object3D[]) => ((g) => (parts.length ? g.add(...parts) : g))(new THREE.Group());
/** A wall seen from inside the room only: a camera that stands outside looks through it. */
export function wall(m: THREE.Material, w: number, h: number, x: number, y: number, z: number, yaw: number): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.position.set(x, y, z);
  o.rotation.y = yaw;
  o.receiveShadow = true;
  return o;
}
/** A floor of its own colour that takes no ink lines. */
export function floor(m: THREE.Material, w: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  o.rotation.x = -Math.PI / 2;
  o.position.set(x, y, z);
  o.receiveShadow = true;
  o.userData.noInk = true;
  return o;
}

export class StageSet {
  readonly root = new THREE.Group();
  /** What nobody walks through, and what a thing in a hand is kept out of: boxes where they stand, and boxes on what moves. */
  readonly solids: (Solid | Mounted)[] = [];
  /** The ground where it is not level at 0: a roof, a bridge with nothing beside it. Left out: level. */
  ground?: Terrain;
  /** What is behind everything, and how light the place is (1: a lit room by day). */
  sky = '#1b1d21';
  light = 1;
  /** The light from behind, apart from the rest (1: as it is everywhere). A set may change all three as it goes: lamps that flicker and go out. */
  rim = 1;
  private homes = new Map<THREE.Object3D, { parent: THREE.Object3D; at: THREE.Vector3; turn: THREE.Euler }>();

  solid(x: number, z: number, w: number, h: number, d: number, yaw = 0, y = 0): void {
    this.solids.push({ at: new THREE.Vector3(x, y, z), size: new THREE.Vector3(w, h, d), yaw });
  }
  /** Where something lies, or stands, when the scene begins: in what, where, and turned how. */
  home<T extends THREE.Object3D>(o: T, parent: THREE.Object3D, at: THREE.Vector3, turn = new THREE.Euler()): T {
    this.homes.set(o, { parent, at, turn });
    return o;
  }
  /** The set is struck: what it had on the graphics card is given back. */
  dispose(): void {
    const free = (o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const of of m.material ? [m.material].flat() : []) {
        for (const v of Object.values(of)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose();
        of.dispose();
      }
    };
    this.root.traverse(free);
    for (const o of this.homes.keys()) o.traverse(free);
  }
  /** Everything back where the scene finds it. */
  reset(): void {
    for (const o of this.homes.keys()) this.put(o);
  }
  /** A thing put back in its place, or laid somewhere else in the set. */
  put(o: THREE.Object3D, at?: THREE.Vector3, turn?: THREE.Euler): void {
    const h = this.homes.get(o);
    o.scale.setScalar(1);
    o.visible = true;
    (h?.parent ?? this.root).add(o);
    o.position.copy(at ?? h!.at);
    o.rotation.copy(turn ?? h?.turn ?? new THREE.Euler());
  }

  /**
   * A chair made to a seated body's measure, in that body's own space: under it where the clip has it sit, and said
   * to be sat on there. `tuck`: it stands pulled out from a table, and is drawn in by that much once it is sat on.
   */
  chair(c: ClipContacts, tuck?: number, of: THREE.Material = WOOD, width = 0.46): THREE.Group {
    const from = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.03, to = c.seat[2] + (c.depth ?? 0.35), y = c.seat[1], x = width / 2 - 0.03;
    const g = group(box(of, width, 0.05, to - from, 0, y - 0.025, (from + to) / 2));
    for (const sx of [-x, x]) for (const z of [from + 0.03, to - 0.03]) g.add(box(of, 0.04, y - 0.05, 0.04, sx, (y - 0.05) / 2, z));
    if (c.back) g.add(box(of, width, 0.34, 0.03, 0, c.back[1] - 0.05, c.back[2] - 0.02), box(of, 0.04, c.back[1] - y, 0.03, -x, (c.back[1] + y) / 2, c.back[2] - 0.02), box(of, 0.04, c.back[1] - y, 0.03, x, (c.back[1] + y) / 2, c.back[2] - 0.02));
    return handled(g, { seats: [{ at: c.seat, tuck }] });
  }
}
const WOOD = mat('#8a5a34');
