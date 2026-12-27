// Plain props to look at grips with: each is made the way a held thing should be (see src/hold.ts),
// +Y along the handle and out past the thumb, +Z the way it faces, its origin where the hand takes it.
import * as THREE from 'three';
import type { ClipContacts, HandledKind, SeatInfo, Workplace } from '../src';
import { handledAs } from '../src/handling';
import { makeProp, PROP_IDS } from '../src/props';
import { BENCH_AHEAD, LOG, logAt, potAt } from '../src/anim/chores';

const mat = (color: string, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: metal ? 0.45 : 0.8, metalness: metal });
const WOOD = mat('#8a5a34');
const STEEL = mat('#aeb6bd', 0.8);
const DARK = mat('#2e3136', 0.3);
const RED = mat('#c23b2b');

function box(m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  return o;
}
/** A rod along +Y from y0 to y1. */
function rod(m: THREE.Material, r: number, y0: number, y1: number, x = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 10), m);
  o.position.set(x, (y0 + y1) / 2, z);
  return o;
}
function group(...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...parts);
  return g;
}
/** A rod along +Z from z0 to z1. */
function bar(m: THREE.Material, r: number, z0: number, z1: number, x = 0, y = 0): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, z1 - z0, 10).rotateX(Math.PI / 2), m);
  o.position.set(x, y, (z0 + z1) / 2);
  return o;
}

/** A plain thing of each handled kind (`handledAs`), as a game's own mesh would be: for looking at the hand that takes it. */
export const KINDS: Record<HandledKind, () => THREE.Group> = {
  key: () => handledAs(group(box(STEEL, 0.022, 0.003, 0.022, 0, 0, -0.03), box(STEEL, 0.006, 0.003, 0.05, 0, 0, 0.005), box(STEEL, 0.012, 0.003, 0.008, 0.006, 0, 0.022)), 'key'),
  sheet: () => handledAs(group(box(mat('#e9e4d4'), 0.21, 0.001, 0.297, 0, 0, 0)), 'sheet'),
  book: () => handledAs(group(box(RED, 0.15, 0.03, 0.22, 0, 0, 0), box(mat('#e9e4d4'), 0.14, 0.024, 0.215, 0.004, 0, 0)), 'book'),
  bar: () => handledAs(group(box(STEEL, 0.022, 0.022, 0.6, 0, 0, 0)), 'bar'),
  cup: () => handledAs(group(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.095, 14).translate(0, 0.0475, 0), mat('#c9d3da'))), 'cup'),
  bucket: () => handledAs(group(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.24, 14).translate(0, 0.12, 0), WOOD), new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.005, 6, 16, Math.PI).translate(0, 0.24, 0), STEEL)), 'bucket'),
  sack: () => handledAs(group(new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 1.25, 0.9).translate(0, 0.2, 0), mat('#b7a27c')), rod(mat('#b7a27c'), 0.035, 0.36, 0.5)), 'sack'),
  box: () => handledAs(group(box(WOOD, 0.16, 0.07, 0.1, 0, 0.035, 0)), 'box'),
};

export const PROPS: Record<string, () => THREE.Group> = {
  // a stick with a red top and a nub on the side it faces: shows the grip's axes
  stick: () => group(rod(WOOD, 0.014, -0.12, 0.3), rod(RED, 0.016, 0.3, 0.36), box(RED, 0.012, 0.012, 0.05, 0, 0.2, 0.03), box(STEEL, 0.04, 0.008, 0.008, 0.025, 0.1, 0)),
  sword: () => group(rod(DARK, 0.014, -0.09, 0.07), box(STEEL, 0.03, 0.022, 0.16, 0, 0.08, 0), box(STEEL, 0.008, 0.72, 0.05, 0, 0.45, 0), rod(STEEL, 0.022, -0.115, -0.09)),
  hammer: () => group(rod(WOOD, 0.014, -0.1, 0.22), box(STEEL, 0.045, 0.05, 0.11, 0, 0.23, 0.005)),
  axe: () => group(rod(WOOD, 0.016, -0.1, 0.66), box(STEEL, 0.02, 0.13, 0.11, 0, 0.6, 0.06), box(STEEL, 0.03, 0.06, 0.05, 0, 0.6, 0)),
  pick: () => group(rod(WOOD, 0.017, -0.1, 0.72), box(STEEL, 0.03, 0.035, 0.52, 0, 0.7, 0)),
  spade: () => group(rod(WOOD, 0.016, -0.2, 0.06), box(WOOD, 0.03, 0.03, 0.1, 0, 0.07, 0), rod(WOOD, 0.016, -0.95, -0.2), box(STEEL, 0.19, 0.26, 0.012, 0, -1.08, 0)),
  maul: () => group(rod(WOOD, 0.018, -0.12, 0.8), box(STEEL, 0.12, 0.14, 0.24, 0, 0.82, 0)),
  rod: () => group(rod(WOOD, 0.011, -0.2, 0.05), rod(WOOD, 0.006, 0.05, 1.7), box(DARK, 0.03, 0.04, 0.04, 0.02, 0.12, 0)),
  can: () => group(rod(DARK, 0.008, -0.05, 0.05), box(STEEL, 0.14, 0.2, 0.2, 0, -0.1, 0.13), bar(STEEL, 0.012, 0.2, 0.42, 0, -0.06)),
  pistol: () => group(box(DARK, 0.026, 0.11, 0.04, 0, -0.01, 0), box(DARK, 0.028, 0.034, 0.19, 0, 0.06, 0.06)),
  rifle: () => group(box(DARK, 0.03, 0.1, 0.04, 0, -0.01, 0), box(DARK, 0.04, 0.06, 0.4, 0, 0.065, 0.12), bar(STEEL, 0.011, 0.3, 0.72, 0, 0.07), box(WOOD, 0.036, 0.1, 0.26, 0, 0.03, -0.2), box(DARK, 0.03, 0.14, 0.05, 0, -0.04, 0.2)),
  bow: () => {
    const g = group(rod(WOOD, 0.014, -0.08, 0.08));
    for (const s of [1, -1]) {
      const limb = rod(WOOD, 0.011, 0, 0.62);
      limb.position.set(0, s * 0.08, 0);
      limb.geometry.translate(0, 0.31, 0);
      limb.position.y = s * 0.08;
      limb.rotation.x = s > 0 ? -0.28 : Math.PI + 0.28;
      g.add(limb);
    }
    return g.add(rod(DARK, 0.003, -0.66, 0.66, 0, -0.18));
  },
  box: () => group(box(WOOD, 0.4, 0.3, 0.3, 0, 0.02, 0)),
  // things out of a pocket lie along the fingers (+Z), flat to the palm: one that fills the hand and one between the fingertips
  phone: () => group(box(DARK, 0.009, 0.07, 0.145, 0, 0, 0.02), box(RED, 0.002, 0.058, 0.12, 0.005, 0, 0.02)),
  flask: () => group(box(STEEL, 0.03, 0.075, 0.12, 0, 0, 0.02), bar(DARK, 0.012, 0.08, 0.1)),
  // a small thing: its origin is where the two fingers have it, and it says so (`userData.pinch`)
  coin: () => Object.assign(group(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.003, 14).rotateZ(Math.PI / 2), RED)), { userData: { pinch: true } }),
};

// the things of the house and the office are the library's own (src/props.ts): broom, spoon, knife, cloth, pen, board, book, sheet, key, keys, wrench, cup
for (const id of PROP_IDS) PROPS[id] = () => makeProp(id);

/**
 * Plain furniture built from a seated clip's contacts, in the character's space: a seat with its back, a wheel and a
 * pedal, a mount's back with stirrups and reins, pads where the hands and feet are on the floor. What a game does with the same numbers.
 */
export function furniture(seat: SeatInfo, c: ClipContacts): THREE.Group {
  const g = new THREE.Group();
  const pad = (at: number[], m: THREE.Material = RED) => g.add(box(m, 0.07, 0.012, 0.07, at[0], at[1] - 0.006, at[2]));
  if (seat.on === 'chair') {
    const from = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.03;
    const to = c.seat[2] + (c.depth ?? 0.35);
    g.add(box(WOOD, 0.46, 0.05, to - from, c.seat[0], c.seat[1] - 0.025, (from + to) / 2));
    for (const x of [-0.2, 0.2]) for (const z of [from + 0.03, to - 0.03]) g.add(rod(WOOD, 0.02, 0, c.seat[1] - 0.05, c.seat[0] + x, z));
    if (c.back) g.add(box(WOOD, 0.46, c.back[1] + 0.12 - c.seat[1], 0.03, c.seat[0], (c.back[1] + 0.12 + c.seat[1]) / 2, c.back[2] - 0.015));
  }
  if (seat.on === 'saddle') {
    // a barrel as wide as the knees leave room for, its top where the seat is
    const r = (c.girth ?? 0.35) / 2;
    g.add(bar(WOOD, r, c.seat[2] - 0.6, c.seat[2] + 0.7, c.seat[0], c.seat[1] - r));
    g.add(bar(DARK, 0.006, c.hands.L[2], c.seat[2] + 0.7, 0, c.hands.L[1]));
  }
  if (seat.on === 'ground') for (const side of ['L', 'R'] as const) pad(c.hands[side]);
  for (const side of ['L', 'R'] as const) pad(c.feet[side].ball, seat.on === 'saddle' ? STEEL : side === 'R' && c.wheel ? DARK : RED);
  if (c.wheel) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(c.wheel.radius, 0.012, 8, 32), DARK);
    rim.position.set(c.wheel.at[0], c.wheel.at[1], c.wheel.at[2]);
    g.add(rim, bar(DARK, 0.015, c.wheel.at[2], c.wheel.at[2] + 0.3, c.wheel.at[0], c.wheel.at[1]));
  }
  return g;
}

/**
 * What the work clips are done at, in the character's space at 1.75 m (scale it by the rig's `K`): a stove for the pot of
 * `Stir`, a board on a table, a bare table, and a desk before a seat.
 */
export const SETS: Record<string, (work?: Workplace) => THREE.Group> = {
  // (the pot on it is the library's: `propsFor('Stir')`; told a height, it is that high: a hearth)
  // (told an open fire, a ring of stones that wide with logs in it, where the clip says its middle is: the pot's trivet is the library's too)
  stove: (w) => {
    const pot = potAt(w);
    if (pot.fire === undefined) return group(box(DARK, 0.7, pot.top, 0.5, 0, pot.top / 2, pot.z + 0.08));
    const R = (w!.fire ?? 0) / 2, n = Math.max(8, Math.round(R * 22)), stone = mat('#8b8a84'), g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2, s = box(stone, 0.8 * R * Math.PI * 2 / n, 0.1 + 0.03 * (i % 3), 0.13, (R - 0.065) * Math.sin(a), 0.06, pot.fire + (R - 0.065) * Math.cos(a));
      s.rotation.y = a;
      g.add(s);
    }
    for (const [a, l] of [[0.5, 0.85], [1.7, 0.7], [2.7, 0.8]]) {
      const log = rod(WOOD, 0.045, -(R - 0.16) * l, (R - 0.16) * l);
      log.rotation.set(Math.PI / 2, 0, a, 'ZXY');
      log.position.set(0, 0.05, pot.fire);
      g.add(log);
    }
    return g;
  },
  board: (w) => ((d) => group(box(WOOD, 1, 0.04, 0.5, 0, 0.88 + d, 0.5), box(mat('#c9a878'), 0.42, 0.02, 0.28, 0, 0.91 + d, 0.42), box(RED, 0.16, 0.035, 0.05, 0.03, 0.937 + d, 0.42)))((w?.height ?? 0.9) - 0.9),
  table: (w) => group(box(WOOD, 1.1, 0.04, 0.55, 0, (w?.height ?? 0.9) - 0.02, 0.52)),
  // what a pail is stood on where it is not the floor (`SetDownPail`, `TakeUpPail`): a block of the height told, under its place
  block: (w) => ((h) => group(box(WOOD, 0.42, h, 0.42, -0.37, h / 2, 0.1)))(w?.height ?? 0.4),
  // what `PourOut` pours into: a cup on a table of the height told (0.975 as drawn, where a hand holds one out), where the clip says its mouth is
  cup: (w) => ((h) => { const cup = makeProp('cup'); cup.position.set(-0.04, h + 0.045, 0.45); return group(box(WOOD, 1.1, 0.04, 0.55, 0, h - 0.02, 0.6), cup); })(w?.height ?? 0.975),
  // what `Hammer`, `Saw` and `Chisel` are done at, as high and as far ahead as was told: a solid bench, a plank on two trestles, a block of stone under the chisel's edge
  bench: (w) => ((h, z) => group(box(WOOD, 1, h, 0.5, 0, h / 2, z + 0.1)))(w?.height ?? 0.8, w?.ahead ?? BENCH_AHEAD.Hammer),
  plank: (w) => ((h, z) => group(box(WOOD, 0.24, 0.04, 1.1, -0.02, h - 0.02, z + 0.25), box(DARK, 0.5, h - 0.04, 0.06, -0.02, h / 2 - 0.02, z - 0.2), box(DARK, 0.5, h - 0.04, 0.06, -0.02, h / 2 - 0.02, z + 0.6)))(w?.height ?? 0.72, w?.ahead ?? BENCH_AHEAD.Saw),
  stone: (w) => ((h, z) => group(box(mat('#8b8a84'), 0.4, h, 0.34, 0, h / 2, z + 0.1)))((w?.height ?? 1) - 0.21, w?.ahead ?? BENCH_AHEAD.Chisel),
  // what `ChopLog` cuts: a log 48 cm thick lying across, its top a hand's breadth over where the edge stops
  log: (w) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.5, 20), WOOD); s.rotation.z = Math.PI / 2; s.position.set(0, logAt(w) - 0.16, LOG.z); return group(s); },
  desk: () => group(box(WOOD, 1.1, 0.04, 0.6, 0, 0.72, 0.5), box(mat('#e9e4d4'), 0.21, 0.002, 0.29, -0.03, 0.741, 0.36)),
  // what `Lever` prises open: a crate with its near corner under the claw, the lid standing a little proud of it
  crate: () => group(box(WOOD, 0.6, 0.53, 0.6, 0.63, 0.265, 0.72), box(mat('#8a6a45'), 0.64, 0.035, 0.64, 0.65, 0.575, 0.74)),
  // what `Prune` cuts: two shoots sticking out of a hedge toward the pruner, each drawn to a hand's breadth and a half past its cut
  bush: () => {
    const green = mat('#5d7a3a'), way = new THREE.Vector3(0, -0.25, 0.97).normalize(), len = 0.42;
    const shoot = (x: number, y: number, z: number) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.004, len, 6), green);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way);
      s.position.set(x, y, z).addScaledVector(way, len / 2 - 0.12);
      return s;
    };
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), green);
    leaves.position.set(0, 0.86, 0.9);
    leaves.scale.set(1.6, 2.7, 0.8);
    return group(leaves, shoot(0.06, 1.04, 0.43), shoot(-0.03, 1.18, 0.43));
  },
};

/**
 * What a game puts round its people, to look at the ink pass with: a blob shadow, a decal on the ground, a beam and a
 * pane of glass (all see-through), a label, sparks and a wire (not meshes at all), a leaf card cut out by its texture,
 * and a crate, a wall and three instanced posts, which are solid. Nothing here is marked: it shows what the pass does by itself.
 */
export function clutter(): THREE.Group {
  const flat = (geo: THREE.BufferGeometry, m: THREE.Material, y: number, x = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, y, z);
    return o;
  };
  const blob = flat(new THREE.CircleGeometry(0.42, 32), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }), 0.004);
  const decal = flat(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: '#d8b520', transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 0.003, 0.25, 0.35);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 12).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#59e0ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.position.set(0, 1.15, 0.32);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.8), new THREE.MeshStandardMaterial({ color: '#9fd0e8', transparent: true, opacity: 0.3, roughness: 0.1, side: THREE.DoubleSide }));
  pane.position.set(-0.42, 0.75, 0.38);
  // a leaf: a card whose shape is in its texture
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#3f8f3a';
  for (const [x, y, r] of [[64, 44, 34], [38, 76, 26], [90, 80, 28], [64, 100, 18]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const leafTex = new THREE.CanvasTexture(cv);
  leafTex.colorSpace = THREE.SRGBColorSpace;
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }));
  leaf.position.set(0.5, 0.62, 0.36);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ffe9a8' }));
  label.scale.set(0.36, 0.1, 1);
  label.position.set(0, 2.02, 0);
  const pts: number[] = [];
  for (let i = 0; i < 40; i++) pts.push(0.5 * Math.cos(i * 2.4) * (0.3 + (i % 7) / 9), 0.9 + (i % 11) / 12, 0.3 + 0.2 * Math.sin(i * 1.7));
  const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.PointsMaterial({ color: '#ffb347', size: 0.03 }));
  const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.8, 1.7, 0.3), new THREE.Vector3(0, 1.45, 0.34), new THREE.Vector3(0.8, 1.7, 0.3)]), new THREE.LineBasicMaterial({ color: '#222' }));
  const crate = box(WOOD, 0.34, 0.34, 0.34, -0.62, 0.17, -0.1);
  const wall = box(mat('#7c8794'), 1.9, 1.3, 0.08, 0, 0.65, -0.55);
  // three posts drawn as one instanced mesh
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 10), mat('#b5493a'), 3);
  for (let i = 0; i < 3; i++) posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0.55 + 0.18 * i, 0.25, -0.2 + 0.12 * i));
  blob.name = 'blob';
  decal.name = 'decal';
  beam.name = 'beam';
  pane.name = 'pane';
  leaf.name = 'leaf';
  crate.name = 'crate';
  wall.name = 'wall';
  return group(blob, decal, beam, pane, leaf, label, sparks, wire, crate, wall, posts);
}
