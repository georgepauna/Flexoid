// Plain props to look at grips with: each is made the way a held thing should be (see src/hold.ts),
// +Y along the handle and out past the thumb, +Z the way it faces, its origin where the hand takes it.
import * as THREE from 'three';
import type { ClipContacts, SeatInfo } from '../src';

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

export const PROPS: Record<string, () => THREE.Group> = {
  // a stick with a red top and a nub on the side it faces: shows the grip's axes
  stick: () => group(rod(WOOD, 0.014, -0.12, 0.3), rod(RED, 0.016, 0.3, 0.36), box(RED, 0.012, 0.012, 0.05, 0, 0.2, 0.03), box(STEEL, 0.04, 0.008, 0.008, 0.025, 0.1, 0)),
  sword: () => group(rod(DARK, 0.014, -0.09, 0.07), box(STEEL, 0.03, 0.022, 0.16, 0, 0.08, 0), box(STEEL, 0.008, 0.72, 0.05, 0, 0.45, 0), rod(STEEL, 0.022, -0.115, -0.09)),
  wrench: () => group(rod(STEEL, 0.011, -0.07, 0.15), box(STEEL, 0.05, 0.045, 0.014, 0, 0.17, 0), box(DARK, 0.022, 0.03, 0.018, 0, 0.185, 0)),
  hammer: () => group(rod(WOOD, 0.014, -0.1, 0.22), box(STEEL, 0.045, 0.05, 0.11, 0, 0.23, 0.005)),
  axe: () => group(rod(WOOD, 0.016, -0.1, 0.66), box(STEEL, 0.02, 0.13, 0.11, 0, 0.6, 0.06), box(STEEL, 0.03, 0.06, 0.05, 0, 0.6, 0)),
  pick: () => group(rod(WOOD, 0.017, -0.1, 0.72), box(STEEL, 0.03, 0.035, 0.52, 0, 0.7, 0)),
  spade: () => group(rod(WOOD, 0.016, -0.2, 0.06), box(WOOD, 0.03, 0.03, 0.1, 0, 0.07, 0), rod(WOOD, 0.016, -0.95, -0.2), box(STEEL, 0.19, 0.26, 0.012, 0, -1.08, 0)),
  maul: () => group(rod(WOOD, 0.018, -0.12, 0.8), box(STEEL, 0.12, 0.14, 0.24, 0, 0.82, 0)),
  rod: () => group(rod(WOOD, 0.011, -0.2, 0.05), rod(WOOD, 0.006, 0.05, 1.7), box(DARK, 0.03, 0.04, 0.04, 0.02, 0.12, 0)),
  can: () => group(rod(DARK, 0.008, -0.05, 0.05), box(STEEL, 0.14, 0.2, 0.2, 0, -0.1, 0.13), bar(STEEL, 0.012, 0.2, 0.42, 0, -0.06)),
  cup: () => group(rod(STEEL, 0.034, -0.045, 0.06)),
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
  // the things of the house and the office: a spoon and a pen by their upper ends with the working end at +Y, a knife with its edge to +Z,
  // a broom by the top of its stick with the head down, a cloth flat under the hand, a board lying on the hand with its paper to +Z, its top at +Y and the hand under its left half
  spoon: () => group(rod(WOOD, 0.008, -0.07, 0.2), box(WOOD, 0.045, 0.06, 0.012, 0, 0.23, 0)),
  knife: () => group(rod(DARK, 0.012, -0.07, 0.05), box(STEEL, 0.003, 0.2, 0.04, 0, 0.15, 0.012)),
  broom: () => group(rod(WOOD, 0.013, -1.06, 0.1), box(WOOD, 0.3, 0.04, 0.05, 0, -1.07, 0), box(DARK, 0.3, 0.1, 0.035, 0, -1.14, 0)),
  cloth: () => group(box(RED, 0.012, 0.13, 0.17, 0.008, 0, 0.03)),
  // (in the fingertips, as a coin is: its origin is where they have it, the point 3 cm below and the rest back over the knuckle)
  pen: () => Object.assign(group(rod(DARK, 0.004, -0.025, 0.11), rod(RED, 0.0045, -0.035, -0.025)), { userData: { pinch: true } }),
  board: () => group(box(WOOD, 0.22, 0.31, 0.006, 0.05, 0.02, 0.018), box(mat('#e9e4d4'), 0.19, 0.26, 0.002, 0.05, 0.01, 0.021), box(STEEL, 0.08, 0.02, 0.008, 0.05, 0.165, 0.023)),
  // a small thing: its origin is where the two fingers have it, and it says so (`userData.pinch`)
  coin: () => Object.assign(group(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.003, 14).rotateZ(Math.PI / 2), RED)), { userData: { pinch: true } }),
};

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
 * What the work clips are done at, in the character's space at 1.75 m (scale it by the rig's `K`): a pot on a stove with its
 * handle to the left, a board on a table, a bare table, and a desk before a seat.
 */
export const SETS: Record<string, () => THREE.Group> = {
  stove: () => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.15, 20, 1, true), STEEL);
    pot.position.set(0, 0.875, 0.42);
    (pot.material as THREE.Material).side = THREE.DoubleSide;
    return group(box(DARK, 0.7, 0.8, 0.5, 0, 0.4, 0.5), pot, box(DARK, 0.11, 0.02, 0.03, 0.18, 0.94, 0.42));
  },
  board: () => group(box(WOOD, 1, 0.04, 0.5, 0, 0.88, 0.5), box(mat('#c9a878'), 0.42, 0.02, 0.28, 0, 0.91, 0.42), box(RED, 0.16, 0.035, 0.05, 0.03, 0.937, 0.42)),
  table: () => group(box(WOOD, 1.1, 0.04, 0.55, 0, 0.88, 0.52)),
  desk: () => group(box(WOOD, 1.1, 0.04, 0.6, 0, 0.72, 0.5), box(mat('#e9e4d4'), 0.21, 0.002, 0.29, -0.03, 0.741, 0.36)),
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
