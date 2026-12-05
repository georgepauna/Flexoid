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
