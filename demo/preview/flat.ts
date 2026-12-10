// The set of the example scene: a flat with a door, a table, a couch and a counter, the few things on them, and what
// of it is solid. Plain shapes, as the rest of the demo's props: a game brings its own.
import * as THREE from 'three';
import { handled } from '../../src';
import type { ClipContacts, Mounted, Solid } from '../../src';
import { drawn } from './stage';

const mat = (color: string, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const WALL = mat('#c9b99a'), TRIM = mat('#efe6d2'), WOOD = mat('#8a5a34'), DARKWOOD = mat('#5a3a24'), CLOTH = mat('#4f6b78'), CUSHION = mat('#5d7d8c');
const STEEL = mat('#aeb6bd', 0.45, 0.8), WHITE = mat('#ece8de'), BLACK = mat('#26282c', 0.5), BUN = mat('#c98a45'), MEAT = mat('#5a3320'), GREEN = mat('#6f9a3e'), RED = mat('#b8382c');
const CASE = mat('#2a2622', 0.55), BRASS = mat('#b58f3a', 0.4, 0.8);

function box(m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
function cyl(m: THREE.Material, r0: number, r1: number, h: number, x = 0, y = 0, z = 0, seg = 16): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
const group = (...parts: THREE.Object3D[]) => ((g) => (parts.length ? g.add(...parts) : g))(new THREE.Group());
/** A wall seen from inside the room only: a camera that stands outside looks through it. */
function wall(m: THREE.Material, w: number, h: number, x: number, y: number, z: number, yaw: number): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.position.set(x, y, z);
  o.rotation.y = yaw;
  o.receiveShadow = true;
  return o;
}

/** The room: half its width and depth, its height, and the doorway in the back wall. */
export const ROOM = { x: 3.2, z: 2.6, h: 2.7, door: { x0: -2.25, x1: -1.3, h: 2.05 } };
export const TABLE = { x: 0.55, z: 0.2, w: 1.3, h: 0.74, d: 0.8 };
export const COUNTER = { x: 1.95, z: -2.28, w: 2.3, h: 0.9, d: 0.62 };

export class Flat {
  readonly root = new THREE.Group();
  /** What nobody walks through, and what a thing in a hand is kept out of: boxes where they stand, and boxes on what moves. */
  readonly solids: (Solid | Mounted)[] = [];
  readonly door = new THREE.Group();
  readonly cupboard = new THREE.Group();
  /** Where a hand takes the cupboard's door. */
  readonly handle = new THREE.Object3D();
  /** Where the case is laid on the counter (the middle of its back), and where the burger stands on its plate. */
  readonly counterSpot = new THREE.Vector3(COUNTER.x + 0.05, COUNTER.h, COUNTER.z + 0.04);
  readonly plateTop = new THREE.Vector3(TABLE.x + 0.4, TABLE.h + 0.016, TABLE.z - 0.14);
  /** The things that are handled: each is made as a held thing is (`src/hold.ts`), and has a place it lies when nobody has it. */
  readonly burger = group();
  readonly cup = group();
  readonly phone = group();
  readonly bag = group();
  readonly lid = new THREE.Group();
  /** A bat: it lies on the couch, grip at its origin, and nobody gets as far as picking it up. */
  readonly bat = group();
  readonly glow = new THREE.PointLight('#ffcf6a', 0, 2.2, 1.6);
  private homes = new Map<THREE.Object3D, { parent: THREE.Object3D; at: THREE.Vector3; turn: THREE.Euler }>();

  constructor() {
    const R = ROOM, root = this.root;
    // ---- the room ----
    const planks = drawn(512, 512, (g) => {
      g.fillStyle = '#9a7146';
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = ['#a37a4d', '#93693f', '#9c7348', '#8d6338'][i % 4];
        g.fillRect(0, i * 64, 512, 62);
        g.fillStyle = '#6b4a2b';
        for (const x of [(i * 173) % 512, (i * 173 + 290) % 512]) g.fillRect(x, i * 64, 3, 62);
      }
    });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
    planks.repeat.set(R.x, R.z + 1);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.x * 2, R.z * 2 + 2.2), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -1.1;
    floor.receiveShadow = true;
    floor.userData.noInk = true;
    const ceiling = wall(TRIM, R.x * 2, R.z * 2, 0, R.h, 0, 0);
    ceiling.rotation.x = Math.PI / 2;
    const d = R.door, left = d.x0 + R.x, right = R.x - d.x1;
    root.add(
      floor,
      ceiling,
      wall(WALL, left, R.h, -R.x + left / 2, R.h / 2, -R.z, 0),
      wall(WALL, right, R.h, d.x1 + right / 2, R.h / 2, -R.z, 0),
      wall(WALL, d.x1 - d.x0, R.h - d.h, (d.x0 + d.x1) / 2, (R.h + d.h) / 2, -R.z, 0),
      wall(WALL, R.z * 2, R.h, -R.x, R.h / 2, 0, Math.PI / 2),
      wall(WALL, R.z * 2, R.h, R.x, R.h / 2, 0, -Math.PI / 2),
      wall(WALL, R.x * 2, R.h, 0, R.h / 2, R.z, Math.PI),
      // the landing outside
      wall(mat('#8f9aa3'), 3, R.h, (d.x0 + d.x1) / 2, R.h / 2, -R.z - 2.2, 0),
      // a rug, a window's light on the side wall, a picture
      box(mat('#7d3f38'), 2.6, 0.012, 1.9, TABLE.x, 0.006, TABLE.z),
      box(mat('#dfeaf0', 0.4), 0.02, 1.1, 1.5, R.x - 0.011, 1.5, 0.9),
      box(TRIM, 0.04, 1.22, 0.06, R.x - 0.02, 1.5, 0.9),
      box(TRIM, 0.04, 0.06, 1.6, R.x - 0.02, 0.92, 0.9),
      box(DARKWOOD, 0.9, 0.6, 0.03, 0.6, 1.65, -R.z + 0.016),
      box(mat('#d8b45a'), 0.8, 0.5, 0.032, 0.6, 1.65, -R.z + 0.018),
    );
    const t = 0.1;
    this.solid(-R.x + left / 2, -R.z - t / 2, left, R.h, t);
    this.solid(d.x1 + right / 2, -R.z - t / 2, right, R.h, t);
    this.solid(-R.x - t / 2, 0, t, R.h, R.z * 2);
    this.solid(R.x + t / 2, 0, t, R.h, R.z * 2);
    this.solid(0, R.z + t / 2, R.x * 2, R.h, t);
    // ---- the door: hung at its left edge, it swings into the room ----
    this.door.position.set(d.x0, 0, -R.z);
    this.door.add(box(DARKWOOD, d.x1 - d.x0, d.h, 0.045, (d.x1 - d.x0) / 2, d.h / 2, 0), cyl(BRASS, 0.02, 0.02, 0.1, d.x1 - d.x0 - 0.08, 1.0, 0.05).rotateX(Math.PI / 2));
    root.add(this.door);
    // ---- the table ----
    const T = TABLE;
    root.add(box(WOOD, T.w, 0.05, T.d, T.x, T.h - 0.025, T.z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(box(WOOD, 0.06, T.h - 0.05, 0.06, T.x + sx * (T.w / 2 - 0.07), (T.h - 0.05) / 2, T.z + sz * (T.d / 2 - 0.07)));
    this.solid(T.x, T.z, T.w, T.h, T.d);
    // ---- the counter along the back wall, and the cupboard over it ----
    const C = COUNTER;
    root.add(box(WHITE, C.w, C.h - 0.04, C.d, C.x, (C.h - 0.04) / 2, C.z), box(DARKWOOD, C.w + 0.04, 0.04, C.d + 0.04, C.x, C.h - 0.02, C.z + 0.01));
    for (const x of [-0.7, 0, 0.7]) root.add(box(STEEL, 0.14, 0.02, 0.02, C.x + x, C.h - 0.22, C.z + C.d / 2 + 0.012));
    this.solid(C.x, C.z, C.w, C.h, C.d);
    // (two doors of half a metre: one that is wider sweeps the face of whoever stands at the counter to open it)
    const cab = { x: C.x + 0.35, y: 1.42, w: 1.0, h: 0.62, d: 0.36 }, leaf = cab.w / 2;
    root.add(
      box(WHITE, cab.w, 0.03, cab.d, cab.x, cab.y, -R.z + cab.d / 2),
      box(WHITE, cab.w, 0.03, cab.d, cab.x, cab.y + cab.h, -R.z + cab.d / 2),
      box(WHITE, 0.03, cab.h, cab.d, cab.x - cab.w / 2, cab.y + cab.h / 2, -R.z + cab.d / 2),
      box(WHITE, 0.03, cab.h, cab.d, cab.x + cab.w / 2, cab.y + cab.h / 2, -R.z + cab.d / 2),
      box(WHITE, leaf, cab.h, 0.025, cab.x + leaf / 2, cab.y + cab.h / 2, -R.z + cab.d),
    );
    // (its left door is the one that opens: hung at the cupboard's left edge)
    this.cupboard.position.set(cab.x - cab.w / 2, cab.y, -R.z + cab.d);
    this.handle.position.set(leaf - 0.06, 0.12, 0.03);
    this.cupboard.add(box(WHITE, leaf, cab.h, 0.025, leaf / 2, cab.h / 2, 0), box(STEEL, 0.02, 0.14, 0.02, leaf - 0.06, 0.12, 0.022), this.handle);
    // (what a case is kept out of on its way out: the boards and the door that stays shut. The one that swings is not
    // solid: it would sweep whoever opens it aside, and is out of the way once it is open)
    const back = -R.z + cab.d / 2;
    this.solid(cab.x, back, cab.w, 0.03, cab.d, 0, cab.y - 0.015);
    this.solid(cab.x, back, cab.w, 0.03, cab.d, 0, cab.y + cab.h - 0.015);
    for (const sx of [-1, 1]) this.solid(cab.x + (sx * cab.w) / 2, back, 0.03, cab.h, cab.d, 0, cab.y);
    this.solid(cab.x + leaf / 2, -R.z + cab.d, leaf, cab.h, 0.025, 0, cab.y);
    // (an upright bar: the fist goes round it thumb up, the knuckles to the door)
    // (a bar the fist turns about as the door swings: well round it, the door coming open towards whoever pulls it)
    handled(this.handle, { grasps: [{ handle: [0, 0, 0], front: [0, 0, -1], thick: 0.02, round: true, arc: 115 }] });
    root.add(this.cupboard);
    // ---- what is handled ----
    // a burger: the fingers laid across its top from the right and the thumb under it, bitten at the edge turned to
    // whoever holds it (the index finger's side: the fingers lie over the half away from the mouth), carried level
    // and put down on its bottom. The spots are a little inside the buns, which give under a hand
    handled(this.burger, { grasps: [{ thumb: [-0.03, -0.034, -0.025], fingers: [-0.052, 0.036, -0.025], palm: [-1, 0, 0], round: true, flat: true }], mouth: [0, 0.004, -0.065], tip: 8, base: [0, -0.039, 0], level: true });
    this.burger.add(cyl(BUN, 0.056, 0.065, 0.03, 0, 0.026, 0), cyl(GREEN, 0.07, 0.07, 0.008, 0, 0.008, 0, 12), cyl(MEAT, 0.065, 0.065, 0.02, 0, -0.006, 0), cyl(BUN, 0.065, 0.058, 0.022, 0, -0.028, 0));
    // a paper cup with a straw: taken round its side from wherever the arm is, drunk from at the end of the straw
    handled(this.cup, { grasps: [{ thumb: [0, 0.028, -0.04], fingers: [0, 0.002, 0.038], palm: [-1, 0, 0], round: true }], mouth: [0, 0.188, 0], tip: 14, base: [0, -0.065, 0], level: true });
    this.cup.add(cyl(RED, 0.04, 0.03, 0.15, 0, 0.01, 0), cyl(WHITE, 0.042, 0.042, 0.012, 0, 0.09, 0), cyl(WHITE, 0.004, 0.004, 0.1, 0, 0.14, 0, 6));
    // a phone, flat along the fingers
    this.phone.add(box(BLACK, 0.009, 0.07, 0.145, 0, 0, 0.02), box(mat('#7fb7d9', 0.3), 0.002, 0.06, 0.125, 0.005, 0, 0.02));
    // a case carried by its handle: the handle lies in the fist, the case on the handle's +Z side, its weight in the
    // middle of it. It stands on its far end, the handle up, and lies flat on its back, the lid up. The clasps are
    // where a hand opens it. (the lid is hung at the edge away from the handle)
    // (taken from above the handle or from either side of it, not from inside the case)
    handled(this.bag, {
      grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }],
      weight: [0, 0, 0.2],
      mass: 6,
      box: { at: [0, 0, 0.2], size: [0.1, 0.44, 0.3] },
      base: [0, 0, 0.35],
      up: [0, 0, -1],
      lies: { flat: { base: [-0.05, 0, 0.2], up: [1, 0, 0] } },
      spots: { clasp: [0.05, 0.1, 0.06] },
    });
    handled(this.bat, { grasps: [{ handle: [0, 0, 0], thick: 0.038, round: true }] });
    this.lid.position.set(0, 0, 0.35);
    this.lid.add(box(CASE, 0.045, 0.44, 0.3, 0.0225, 0, -0.15), box(BRASS, 0.01, 0.05, 0.03, 0.046, 0.12, -0.28), box(BRASS, 0.01, 0.05, 0.03, 0.046, -0.12, -0.28));
    this.glow.position.set(0.06, 0, 0.2);
    this.bag.add(box(CASE, 0.05, 0.44, 0.3, -0.025, 0, 0.2), this.lid, cyl(BLACK, 0.011, 0.011, 0.13, 0, 0, 0, 8), box(BLACK, 0.012, 0.012, 0.05, 0, 0.06, 0.025), box(BLACK, 0.012, 0.012, 0.05, 0, -0.06, 0.025), box(mat('#f2c65a', 1), 0.004, 0.4, 0.26, 0.002, 0, 0.2), this.glow);
    this.bat.add(cyl(mat('#d9b27a'), 0.034, 0.016, 0.72, 0, 0.3, 0, 10), cyl(BLACK, 0.019, 0.019, 0.2, 0, 0.0, 0, 10), cyl(mat('#d9b27a'), 0.024, 0.024, 0.02, 0, -0.1, 0, 10));
    const plate = cyl(WHITE, 0.11, 0.08, 0.014, T.x + 0.4, T.h + 0.007, T.z - 0.14, 20);
    root.add(plate, cyl(WHITE, 0.1, 0.07, 0.012, T.x - 0.3, T.h + 0.006, T.z + 0.1, 20), box(mat('#d8d2c2'), 0.2, 0.004, 0.14, T.x - 0.05, T.h + 0.002, T.z + 0.18));
    // where each lies when nobody has it (the burger and the cup stand up on the table, the case stands in the cupboard)
    this.home(this.burger, root, new THREE.Vector3(T.x + 0.4, T.h + 0.055, T.z - 0.14), new THREE.Euler());
    this.home(this.cup, root, new THREE.Vector3(T.x + 0.4, T.h + 0.065, T.z + 0.14), new THREE.Euler());
    // (standing at the front of the shelf, its back to the door)
    this.home(this.bag, root, new THREE.Vector3(cab.x - leaf / 2, cab.y + 0.015 + 0.35, -R.z + 0.27), new THREE.Euler(Math.PI / 2, Math.PI / 2, 0, 'YXZ'));
    // (the phone lies by the plate when nobody has it)
    this.home(this.phone, root, new THREE.Vector3(T.x - 0.05, T.h + 0.0045, T.z + 0.3), new THREE.Euler(0, 0, Math.PI / 2));
    this.reset();
  }

  private solid(x: number, z: number, w: number, h: number, d: number, yaw = 0, y = 0): void {
    this.solids.push({ at: new THREE.Vector3(x, y, z), size: new THREE.Vector3(w, h, d), yaw });
  }
  /** Where something lies, or stands, when the scene begins: in what, where, and turned how. */
  home(o: THREE.Object3D, parent: THREE.Object3D, at: THREE.Vector3, turn: THREE.Euler): void {
    this.homes.set(o, { parent, at, turn });
  }

  /**
   * A chair made to a seated body's measure, in that body's own space: under it where the clip has it sit, and said
   * to be sat on there. `tuck`: it stands pulled out from a table, and is drawn in by that much once it is sat on.
   */
  chair(c: ClipContacts, tuck?: number): THREE.Group {
    const from = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.03, to = c.seat[2] + (c.depth ?? 0.35), y = c.seat[1];
    const g = group(box(WOOD, 0.46, 0.05, to - from, 0, y - 0.025, (from + to) / 2));
    for (const x of [-0.2, 0.2]) for (const z of [from + 0.03, to - 0.03]) g.add(box(WOOD, 0.04, y - 0.05, 0.04, x, (y - 0.05) / 2, z));
    if (c.back) g.add(box(WOOD, 0.46, 0.34, 0.03, 0, c.back[1] - 0.05, c.back[2] - 0.02), box(WOOD, 0.04, c.back[1] - y, 0.03, -0.2, (c.back[1] + y) / 2, c.back[2] - 0.02), box(WOOD, 0.04, c.back[1] - y, 0.03, 0.2, (c.back[1] + y) / 2, c.back[2] - 0.02));
    return handled(g, { seats: [{ at: c.seat, tuck }] });
  }
  /** A couch to the same measure: the one who sits on it is at one end, and there is room for another at the other. */
  couch(c: ClipContacts): THREE.Group {
    const from = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.04, to = c.seat[2] + (c.depth ?? 0.35) + 0.04, y = c.seat[1], w = 1.9, x = 0.55;
    const seats = [{ at: c.seat }, { at: [1.25, c.seat[1], c.seat[2]] as const }];
    return handled(group(
      box(CLOTH, w, y - 0.1, to - from, x, (y - 0.1) / 2, (from + to) / 2),
      box(CUSHION, w / 2 - 0.02, 0.1, to - from - 0.02, x - w / 4, y - 0.05, (from + to) / 2 + 0.01),
      box(CUSHION, w / 2 - 0.02, 0.1, to - from - 0.02, x + w / 4, y - 0.05, (from + to) / 2 + 0.01),
      box(CLOTH, w, 0.62, 0.2, x, y + 0.16, from - 0.1),
      box(CLOTH, 0.2, y + 0.18, to - from + 0.2, x - w / 2 - 0.1, (y + 0.18) / 2, (from + to) / 2 - 0.1),
      box(CLOTH, 0.2, y + 0.18, to - from + 0.2, x + w / 2 + 0.1, (y + 0.18) / 2, (from + to) / 2 - 0.1),
    ), { seats });
  }

  /** Everything back where the scene finds it: the door shut, the things and the furniture in their places, the case closed. */
  reset(): void {
    this.door.rotation.y = this.cupboard.rotation.y = 0;
    this.lid.rotation.y = 0;
    this.glow.intensity = 0;
    for (const o of this.homes.keys()) this.put(o);
  }
  /** A thing put back in its place, or laid somewhere else in the set. */
  put(o: THREE.Object3D, at?: THREE.Vector3, turn?: THREE.Euler): void {
    const h = this.homes.get(o);
    o.scale.setScalar(1);
    (h?.parent ?? this.root).add(o);
    o.position.copy(at ?? h!.at);
    o.rotation.copy(turn ?? h?.turn ?? new THREE.Euler());
  }
}

