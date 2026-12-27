import { clamp, lerp, smoothstep } from '../../core/math';
import type { APose } from '../pose';
import type { ClipContext } from '../types';

/** How an animal on four legs stands, lies and has fallen: what its everyday clips (`quadruped.ts`) and those of a fight (`fight.ts`) both begin from. */
/** Its manner, with what is usual where it says nothing. */
export const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, tailRun: 10, curl: 0, wag: 6, wagRate: 0.6, graze: 55, bow: 1, ...a.manner });

/** As it stands about: the neck and the tail where this animal has them. */
export function carried(p: APose, a: ClipContext, run = 0): void {
  const m = M(a);
  p.neck({ up: m.neck }).head({ up: m.head }).tail({ up: lerp(m.tail, m.tailRun, run), curl: m.curl });
}
/** How it is made, in its own units: the shoulder and the hips above the ground, the length between them, `leggy`: 1 for a shepherd, a third of that for a dachshund; and `room`: how far it can still go down on its hind legs, 1 for one that stands on them nearly straight, a third for one that crouches already, as a hare does. */
interface Frame { fore: number; hips: number; back: number; leggy: number; room: number }
const frames = new WeakMap<object, Frame>();
export function frame(p: APose): Frame {
  let f = frames.get(p.skel);
  if (!f) {
    const at = (b: string) => p.skel.at[p.skel.index[b]], [s, h] = [at('LeftUpperArm'), at('LeftThigh')], back = s.z - h.z;
    const hind = p.skel.legs.find((l) => l.kind === 'hind'), joints = hind ? [...hind.bones, hind.toe].map(at) : [], long = joints.reduce((sum, j, i) => sum + (i ? j.distanceTo(joints[i - 1]) : 0), 0);
    frames.set(p.skel, (f = { fore: s.y, hips: h.y, back, leggy: Math.min(1, s.y / back / 0.88), room: long ? clamp((h.y / long - 0.42) / 0.3, 0.3, 1) : 1 }));
  }
  return f;
}
/** Lying on its belly, `k` of the way: the hind legs folded under it, the forelegs out ahead. */
export function lie(p: APose, k: number): void {
  const d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = 0.015 * d;
  p.leg('H', { lay: d, ahead: 0.36 * d, out: 0.2 * d, splay: 30 * d });
  p.leg('F', { lay: d, ahead: 0.52 * d, out: 0.03 * d });
}
/** Lying on its side as if thrown there, `k` of the way over (to its right). */
export function down(p: APose, k: number): void {
  p.roll += 86 * k;
  p.lie = smoothstep(0.35, 1, k);
  p.sink = 0.02;
  const f = smoothstep(0.1, 0.8, k);
  for (const [id, js] of [['FL', [12, 10, -14, -20]], ['FR', [26, 6, -20, -20]], ['HL', [-10, -14, 16, -16]], ['HR', [6, -22, 24, -16]]] as const) if (p.legs[id]) p.leg(id, { free: f, joints: [...js] });
}
