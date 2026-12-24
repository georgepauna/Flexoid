import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, lathe, xf } from '../core/prims';
import { carried, down, lie, QUADRUPED, wag } from './clips/quadruped';
import type { Flesh } from './flesh';
import { curve, type Kit } from './kit';
import type { Spot } from './paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from './pose';
import type { Skel, V3 } from './skel';
import { AnimalClip, ClipContext, ClipKind, registerWear, Traits } from './types';
import { backLine, buckle, quad } from './wear';

/** What a pig and a boar have in common: the disc of the snout, trotters, a tail that is drawn by itself, their clips and what they wear. */

/** Each skeleton's tail as it is modelled: its joints and its end. */
const TAILS = new WeakMap<Skel, V3[]>();
/** The tail's bones along points (the last one is its end, not a bone), and the snout's. */
export function swineBones(s: Skel, tail: V3[], snout: V3): Skel {
  const names = tail.slice(0, -1).map((_, i) => `Tail${i + 1}`);
  names.forEach((n, i) => s.bone(n, i ? names[i - 1] : 'Hips', tail[i]));
  s.roles.tail = names;
  TAILS.set(s, tail);
  return s.bone('Snout', 'Head', snout);
}
/** A corkscrew from `root`: `turns` of it, `r` wide, `long` from end to end. It goes round an axis between back and left, so that it is a loop from behind and from the side as well. */
export const coil = (root: V3, n: number, turns: number, r: number, long: number): V3[] => {
  const a = new Vector3(0.72, 0.18, -0.67).normalize(), v = new Vector3(-0.67, 0, -0.72).normalize(), u = new Vector3().crossVectors(v, a).normalize();
  if (u.y < 0) u.negate();
  return Array.from({ length: n + 1 }, (_, i) => { const f = i / n, q = f * turns * TAU, w = r * (0.8 + 0.2 * f), p = new Vector3(root[0] - 0.12 * long, root[1], root[2] - 0.012).addScaledVector(u, w * (1 - Math.cos(q))).addScaledVector(v, w * Math.sin(q)).addScaledVector(a, long * f); return [p.x, p.y, p.z] as V3; });
};

/** The tail: a rope along its bones with the coat's colour, thick at its root, `thin` at its end. */
export function rope(k: Kit, r: number, thin = 0.45): (f: number) => { p: Vector3; skin: Skin } {
  const pts = TAILS.get(k.skel)!.map((p) => new Vector3(...p)), n = pts.length - 1, bones = k.skel.roles.tail, from = pts[0].clone().add(new Vector3(0, -0.004, 0.03));
  const at = (x: number): Vector3 => {
    if (x <= 0) return pts[0].clone().lerp(from, -x);
    const i = Math.min(n - 1, Math.floor(x)), u = x - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)], u2 = u * u, u3 = u2 * u;
    return b.clone().multiplyScalar(2).addScaledVector(c.clone().sub(a), u).addScaledVector(a.clone().multiplyScalar(2).addScaledVector(b, -5).addScaledVector(c, 4).sub(d), u2).addScaledVector(b.clone().multiplyScalar(3).sub(a).addScaledVector(c, -3).add(d), u3).multiplyScalar(0.5);
  };
  const skin = (x: number): Skin => {
    const j = Math.round(x), t = smoothstep(-0.4, 0.4, x - j), w: Record<string, number> = {}, name = (i: number) => (i < 0 ? 'Hips' : bones[Math.min(n - 1, i)]);
    w[name(j - 1)] = 1 - t;
    w[name(j)] = (w[name(j)] ?? 0) + t;
    return k.skel.skin(w);
  };
  const rows = Math.max(16, n * 5), x = (f: number) => -0.8 + f * (n + 0.8);
  k.coat('tail', (sink) => sweep(sink, Array.from({ length: rows + 1 }, (_, i) => at(x(i / rows))), (f) => r * (1.35 - 0.35 * smoothstep(0, 0.18, f)) * (1 - (1 - thin) * f), (_p, f) => skin(x(f)), { cols: k.n(9), caps: true }));
  return (f) => ({ p: at(f * n), skin: skin(f * n) });
}
/** The curl taken out of the tail, `much` of it (0 to 1), until it goes `way` and hangs down towards its end by `drop`. Call it before anything else moves the tail, or after. */
export function uncurl(p: APose, much: number, way: V3 = [0, -0.6, -1], drop = 0.6): void {
  const t = p.skel.roles.tail, pts = TAILS.get(p.skel);
  if (!pts || much <= 0) return;
  let last = new Quaternion();
  t.forEach((b, i) => {
    const d = new Vector3(...pts[i + 1]).sub(new Vector3(...pts[i])).normalize(), to = new Vector3(...way).normalize().lerp(new Vector3(0, -1, -0.1), (drop * i) / t.length).normalize(), q = new Quaternion().slerp(new Quaternion().setFromUnitVectors(d, to), clamp(much, 0, 1)), own = last.clone().invert().multiply(q), was = p.turns.get(b);
    if (was) was.multiply(own); else p.turns.set(b, own);
    last = q;
  });
}

/** The end of the snout: a flat disc with a rim, two nostrils in it. `at` is the middle of its face, `r` its half width and height; it looks `tilt` degrees up. */
export function disc(f: Flesh, at: V3, r: [number, number], tilt = 8, o: { nostril?: number; long?: number; hollow?: number } = {}): void {
  const a = (tilt * Math.PI) / 180, back: V3 = [0, -Math.sin(a), -Math.cos(a)], on = (b: number): V3 => [at[0], at[1] + back[1] * b, at[2] + back[2] * b], l = o.long ?? r[0] * 0.62, n = o.nostril ?? 1, up: V3 = [0, Math.cos(a), -Math.sin(a)];
  f.tube({ part: 'snout', bones: ['Snout'], k: r[0] * 0.3, cap: 0.22, straight: true, keys: [{ p: on(l), r: [r[0] * 0.8, r[1] * 0.8] }, { p: on(l * 0.42), r: [r[0] * 0.95, r[1] * 0.95] }, { p: on(r[0] * 0.14), r }] });
  // hollow within its rim, notched above, and the two holes
  f.dig({ cut: 'disc', at: on(-r[0] * 0.82), r: [r[0] * 1.0, r[1] * 0.98, r[0] * (o.hollow ?? 0.88)], k: r[0] * 0.12, turn: [-tilt, 0, 0] });
  for (const s of [1, -1]) f.dig({ cut: 'nostril', at: [s * r[0] * 0.4, at[1] + up[1] * r[1] * 0.02 + back[1] * r[0] * 0.1, at[2] + back[2] * r[0] * 0.1], r: [r[0] * 0.17 * n, r[1] * 0.27 * n, r[0] * 0.4], k: r[0] * 0.07, turn: [-tilt, 0, s * -14] });
}

/** The pastern; the hoof and the two small claws behind it are drawn in `trotters`. */
function pastern(f: Flesh, at: V3, bone: string, r: number): void {
  const [x, y, z] = at;
  f.ball({ part: 'foot', bone, at: [x, y + 0.008, z], r: [r * 1.12, 0.026, r * 1.2], k: 0.014 });
  // (down into the hoof, so that the skin stands on the ground as well)
  f.ball({ part: 'foot', bone, at: [x, 0.021, z + r * 0.15], r: [r * 0.86, 0.021, r * 0.95], k: 0.012 });
}
/** The four legs: a flat shoulder and a ham that run into the trunk, short dry bones under them. `w` is how heavy the body is, `thin` how thick the bones; `shoulder`, `ham` and `dry` make more or less of each. */
export function swineLegs(k: Kit, o: { w: number; thin: number; fur?: number; shoulder?: number; ham?: number; dry?: number }): void {
  const f = k.flesh, { w, thin } = o, fur = o.fur ?? 1, S = (o.shoulder ?? 1) * w, H = (o.ham ?? 1) * w, sd = o.shoulder ?? 1, hd = o.ham ?? 1, d = (o.dry ?? 1) * thin;
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j));
    f.limb('fore', 0.04, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [sh[0] * 0.8, sh[1] + 0.1, sh[2] - 0.05], r: [0.064 * S, 0.09 * sd] },
        { p: [sh[0] * 1.02, sh[1] + 0.01, sh[2] - 0.025], r: [0.068 * S, 0.084 * sd] },
        { p: [el[0], el[1], el[2] + 0.006], r: [0.05 * thin * fur, 0.058] },
        { p: [el[0] * 0.5 + wr[0] * 0.5, (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2 + 0.006], r: [0.035 * d * fur, 0.037 * (o.dry ?? 1)] },
        { p: [wr[0], wr[1] + 0.004, wr[2] + 0.004], r: [0.033 * d, 0.034 * (o.dry ?? 1)] },
        { p: [ba[0], ba[1] + 0.034, ba[2] - 0.004], r: 0.0255 * d },
      ] });
      pastern(f, ba, 'LeftPaw', 0.027 * d);
    });
    f.limb('hind', 0.045, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [hp[0] * 0.86, hp[1] + 0.035, hp[2] - 0.012], r: [0.082 * H, 0.125 * hd] },
        { p: [hp[0] * 1.02, (hp[1] + kn[1]) / 2 + 0.012, (hp[2] + kn[2]) / 2 - 0.036], r: [0.076 * H, 0.106 * hd] },
        { p: [kn[0], kn[1] - 0.008, kn[2] - 0.05 * hd], r: [0.054 * thin * fur, 0.068 * hd] },
        { p: [ho[0], (kn[1] + ho[1]) / 2 - 0.018, (kn[2] + ho[2]) / 2 - 0.014], r: [0.033 * d * fur, 0.04 * (o.dry ?? 1)] },
        { p: [ho[0], ho[1], ho[2] + 0.004], r: [0.027 * d, 0.034 * (o.dry ?? 1)] },
        { p: [bt[0], bt[1] + 0.036, bt[2] - 0.004], r: 0.025 * d },
      ] });
      pastern(f, bt, 'LeftToe', 0.027 * d);
    });
  });
}
export function trotters(k: Kit, w: number, h = 0.042): void {
  for (const [bone, long] of [['Paw', 1.22], ['Toe', 1.16]] as const) {
    const [x, y, z] = k.j('Left' + bone);
    k.hoof(bone, [x, 0, z + w * 0.32], [w, w * long], h, true);
    k.sides((s, side) => { for (const c of [-1, 1]) k.spike('hoof', [[x * s + c * w * 0.52, y + 0.02, z - w * 0.72], [x * s + c * w * 0.6, y + 0.008, z - w * 1.06], [x * s + c * w * 0.62, y - 0.008, z - w * 1.16]], w * 0.27, k.on(side + bone), { steps: 4, cols: 7, tip: 0.35 }); });
  }
}

/** A line pressed into the skin that need not be drawn on it: a point far out to the side is taken straight in to the skin, any other to its nearest place, and more points between them. With `pen` the paint draws it as well (`Notes.pen`), so wide at its middle. */
export function pressed(f: Flesh, line: V3[], width: number, depth: number, pen?: { to: PenLine[]; wide: number; dark?: number }): void {
  if (!depth) return;
  const out: V3[] = [];
  line.forEach((a, i) => {
    const b = line[i + 1], n = b ? 4 : 1;
    for (let j = 0; j < n; j++) { const v = j / n, c: V3 = b ? [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v] : a, q = (c[0] > 0.12 ? f.hit(c, [-1, 0, 0], c[0]) : null) ?? f.onto(c).p; out.push([q.x, q.y, q.z]); }
  });
  f.crease(out, width, depth);
  if (!pen) return;
  const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  for (const q of out) for (let c = 0; c < 3; c++) (lo[c] = Math.min(lo[c], q[c] - pen.wide)), (hi[c] = Math.max(hi[c], q[c] + pen.wide));
  pen.to.push({ line: out, wide: pen.wide, dark: pen.dark ?? 0.5, lo, hi });
}
export interface PenLine { line: V3[]; wide: number; dark: number; lo: V3; hi: V3 }
/** The folds drawn with a pen, the same on both sides; each runs out at its ends. */
export function drawn(p: Spot, pen: PenLine[]): void {
  const x = Math.abs(p.x);
  for (const { line, wide, dark, lo, hi } of pen) {
    if (x < lo[0] || x > hi[0] || p.y < lo[1] || p.y > hi[1] || p.z < lo[2] || p.z > hi[2]) continue;
    let best = 1e9, at = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay, az] = line[i], [bx, by, bz] = line[i + 1], dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * t, p.y - ay - dy * t, p.z - az - dz * t);
      if (d < best) (best = d), (at = (i + t) / (line.length - 1));
    }
    const w = wide * 0.5 * Math.pow(Math.max(0, 4 * at * (1 - at)), 0.6);
    p.tone(1 - dark * (1 - smoothstep(w * 0.6, w + 0.0008, best)));
  }
}
/** Places strewn over the skin where `where` says (0 to 1), `gap` apart, as `Kit.shag` strews its locks, for what is no lock. */
export function strewn(k: Kit, where: (p: { x: number; y: number; z: number; part: string; s: number; round: number; n: Vector3 }) => number, gap: number, put: (p: Vector3, n: Vector3, id: number) => void): void {
  const m = k.skinMesh!, nv = m.pos.length / 3, near = new Map<string, Vector3[]>(), key = (v: number) => Math.floor(v / gap), order = Array.from({ length: nv }, (_, i) => i).sort((a, b) => hash(a + 5) - hash(b + 5));
  for (const i of order) {
    if (m.dug[i]) continue;
    const p = new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), n = new Vector3(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]), at = k.flesh.place(m.form[i], p.x, p.y, p.z), w = where({ x: p.x, y: p.y, z: p.z, part: at.part, s: at.s, round: at.round, n });
    if (w <= 0 || hash(i * 3.7 + 1) > w) continue;
    let free = true;
    const [a, b, c] = [key(p.x), key(p.y), key(p.z)];
    for (let u = -1; u <= 1 && free; u++) for (let v = -1; v <= 1 && free; v++) for (let e = -1; e <= 1 && free; e++) if (near.get(`${a + u},${b + v},${c + e}`)?.some((q) => q.distanceTo(p) < gap)) free = false;
    if (!free) continue;
    const at2 = `${a},${b},${c}`;
    near.set(at2, [...(near.get(at2) ?? []), p]);
    put(p, n, i);
  }
}
/** A curl of wool lying on the skin: a rope wound into itself, its middle standing out. */
export function curl(k: Kit, p: Vector3, n: Vector3, r: number, thick: number, id: number): void {
  const a0 = hash(id * 1.9) * TAU, way = hash(id * 2.7) > 0.5 ? 1 : -1, x = new Vector3(0, 1, 0).cross(n), v = 0.8 + 0.4 * hash(id * 4.1);
  if (x.lengthSq() < 0.01) x.set(1, 0, 0);
  x.normalize();
  const y = new Vector3().crossVectors(n, x), pts = Array.from({ length: 10 }, (_, i) => { const f = i / 9, a = a0 + way * f * 8.2, R = r * v * (1 - 0.82 * f); return p.clone().addScaledVector(x, Math.cos(a) * R).addScaledVector(y, Math.sin(a) * R * 0.9).addScaledVector(n, thick * (-0.4 + 0.95 * f)); });
  k.coat('lock', (sink) => sweep(sink, pts, (f) => thick * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, f * 1.3 + 0.15))), k.skinAt(p), { cols: 5, caps: true, up: n }), p, 1.06 + 0.1 * hash(id * 5.3));
}
/** Pale lashes on the edge of the upper lid. */
export function lashes(k: Kit, at: V3, r: number, dir: V3, lid: number, channel: string, long = 0.55): void {
  const d = new Vector3(...dir).normalize(), x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), up = ((62 - lid) * Math.PI) / 180, R = r * (1 + 0.12 * k.traits.toon) * 1.06;
  k.sides((s, side) => {
    for (const u of [0.1, 0.45, 0.8]) {
      const w = u * 1.25, p = new Vector3().addScaledVector(x, Math.sin(w)).addScaledVector(d, Math.cos(w) * Math.cos(up)).addScaledVector(y, Math.cos(w) * Math.sin(up)), way = p.clone().addScaledVector(y, 0.15).addScaledVector(x, 0.35 * u), a = p.multiplyScalar(R).add(new Vector3(...at));
      k.lock([a.x * s, a.y, a.z], [way.x * s, way.y, way.z], { len: r * long, wide: r * 0.1, thick: 0.6, droop: -0.35, skin: k.on(side + 'Lid'), sink: channel, points: 4 });
    }
  });
}

/** What the paint has to know of the body it is on, by the sliders it was built with (a repaint has new traits with the same numbers in them). */
interface Notes { head: V3; hs: number; sh: V3; hip: V3; knee: number; hock: number; body: V3; eye: V3; pen: PenLine[]; mouth: Mouth; disc: { at: V3; r: [number, number]; tilt: number; wide: number }; tusks?: Tusk[] }
/** The left one of a pair of tusks: the points it runs through, how thick it is at its root, and the jaw it is in. */
export interface Tusk { line: V3[]; r: number; bone: string }
const NOTES = new Map<string, Notes>(), HERE = new WeakMap<Traits, Notes>(), keyOf = (t: Traits): string => JSON.stringify([t.body, t.options, t.toon]);
export function notes(t: Traits, n: Notes): void {
  if (NOTES.size > 60) NOTES.clear();
  NOTES.set(keyOf(t), n);
  HERE.set(t, n);
}
export function recall(t: Traits): Notes {
  let n = HERE.get(t);
  if (!n) HERE.set(t, (n = NOTES.get(keyOf(t))!));
  return n;
}
export interface Mouth { corner: V3; tip: V3; open: number; gap: number; sag: number }
/** The mouth and the nostrils drawn where they are to a pixel: what the mesh knows of them is one cell coarse, and its edge is the teeth of a saw. */
export function openings(p: Spot, n: Notes): void {
  if (p.on) return;
  const m = n.mouth, dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = Math.hypot(dy, dz), qy = p.y - m.corner[1], qz = p.z - m.corner[2], f = (qy * dy + qz * dz) / l;
  if (p.cut === 'mouth' || (p.part !== 'snout' && f > 0 && f < l * 1.1 && Math.abs(qy) < 0.05)) {
    const u = clamp(f / (l * 1.6), 0, 1), off = Math.abs((-qy * dz + qz * dy) / l - m.sag * 4 * u * (1 - u)), t = Math.tan((m.open * Math.PI) / 360), d = f < 0 ? Math.hypot(f, off) - m.gap / 2 : (off - m.gap / 2 - f * t) / Math.sqrt(1 + t * t);
    p.cut = d < 0.0012 ? 'mouth' : null;
  }
  if (p.part === 'snout' || p.cut === 'disc' || p.cut === 'nostril') {
    const { at, r, tilt, wide } = n.disc, a = (tilt * Math.PI) / 180, v = (p.y - at[1]) * Math.cos(a) - (p.z - at[2]) * Math.sin(a), w = (p.y - at[1]) * Math.sin(a) + (p.z - at[2]) * Math.cos(a), x = Math.abs(p.x) - r[0] * 0.4 - v * 0.24;
    if (w > -r[0] * 0.75 && Math.hypot(x / (r[0] * 0.19 * wide), (v - r[1] * 0.02) / (r[1] * 0.29 * wide)) < 1) p.cut = 'nostril';
    else if (p.cut === 'nostril') p.cut = 'disc';
  }
}

// ---- how they move --------------------------------------------------------------------------------------------------------------------------------
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** What a kind of swine does its own way within the same clips. */
export interface Ways {
  /** Half the height of the disc, reference units: how far over the ground its middle stays. */
  rim(a: ClipContext): number;
  /** How far the trunk is pitched up to sit, degrees: with short legs less. */
  sit(a: ClipContext): number;
  /** The tail when it is happy and when it is not: a curl comes out of it, a straight one is let down. */
  droop(p: APose, a: ClipContext, k: number): void;
  /** How far the belly hangs under the joint of its trunk, reference units. */
  belly(a: ClipContext): number;
}
/** How far the belly is over the ground as it stands, leg lengths. */
const room = (p: APose, a: ClipContext, w: Ways): number => (p.skel.j('Body')[1] - w.belly(a)) / a.L;
/**
 * All its clips, the plan's as well, so that a belly that nearly drags does not go into the ground, one that lies high
 * on its fat has its feet where they reach, and the shortest legs do not whip: they go round faster, and fold less for it.
 */
export function able(w: Ways, own: Record<string, AnimalClip>): Record<string, AnimalClip> {
  return Object.fromEntries(Object.entries({ ...QUADRUPED, ...swineClips(w), ...own }).map(([id, c]) => [id, { ...c, fn(p, t, u, a) {
    const least = 0.02 - room(p, a, w), fat = clamp((0.4 + least) * 4, 0, 1), calm = 1 - Math.max(0.7 * fat, 0.65 * clamp((0.24 - a.leg) / 0.1, 0, 1));
    c.fn(p, t, u, calm === 1 ? a : { ...a, gaits: Object.fromEntries(Object.entries(a.gaits).map(([n, g]) => [n, { ...g, ahead: [(g.ahead?.[0] ?? 0) - 0.12 * (1 - calm), g.ahead?.[1] ?? 0], curl: (g.curl ?? 0) * calm, tip: (g.tip ?? 0) * (0.4 + 0.6 * calm), flex: g.flex && [g.flex[0] * calm, g.flex[1] * calm], bob: g.bob && { ...g.bob, much: g.bob.much * (1 - 0.6 * fat) }, pitch: g.pitch && { ...g.pitch, much: g.pitch.much * (1 - 0.5 * fat) } }])) });
    const d = p.y - least, laid = p.lie * Math.max(p.legs.FL.lay, p.legs.FR.lay);
    p.y = least + (d + Math.sqrt(d * d + 0.0025)) / 2 - (Math.sqrt(least * least + 0.0025) + least) / 2 + Math.max(0, least);
    if (fat > 0 && laid > 0) {
      p.up *= 1 - fat * laid;
      p.shift('F', { ahead: -0.3 * fat * laid });
      for (const l of ['FL', 'FR']) p.legs[l].lay *= 1 - 0.75 * fat;
    }
  } } as AnimalClip]));
}
const snout = (p: APose, up: number, left = 0): APose => p.turn('Snout', -up, left);
/** The snout brought down to the ground, or into it (`over` under 0), looking `pitch` degrees down; one forefoot before the other. */
export function nosing(p: APose, a: ClipContext, w: Ways, k: number, over: number, pitch: number): void {
  p.muzzle = { k, y: over + (w.rim(a) * Math.cos((pitch * Math.PI) / 180)) / a.L, pitch: -pitch };
  p.shift('FL', { ahead: 0.14 * k }).shift('FR', { ahead: -0.1 * k });
}
/** Sitting on its rump as a dog does, `k` of the way: the ground says how high, so it fits whatever the belly is. */
function sitting(p: APose, a: ClipContext, w: Ways, k: number): void {
  const d = clamp(k, 0, 1);
  p.up += w.sit(a) * k;
  p.lie = d;
  p.sink = 0.02 * d;
  p.z -= 0.06 * d;
  p.leg('H', { lay: d, ahead: 0.42 * d, out: 0.24 * d, splay: 26 * d });
  p.leg('F', { ahead: -0.06 * d });
  p.neck({ up: -w.sit(a) * 0.35 * k }).head({ up: -w.sit(a) * 0.5 * k });
}
/** On its back in the mud, `k` of the way over from its feet, rocking by `sway` degrees; the legs in the air. */
function onBack(p: APose, k: number, sway: number, kick: number): void {
  const over = smoothstep(0.08, 1, k), f = smoothstep(0, 0.34, k);
  p.roll += 176 * over + sway;
  p.lie = smoothstep(0, 0.25, k);
  p.sink = 0.03 * over;
  for (const [i, id] of ['FL', 'HR', 'FR', 'HL'].entries()) { const s = wave(kick + i * 0.27), fore = id[0] === 'F'; p.leg(id, { free: f, splay: 16 * over, joints: fore ? [14 + 20 * s, 34 + 12 * s, -58 - 14 * s, -20] : [18 + 18 * s, -44 - 10 * s, 40 + 10 * s, -16] }); }
}
/** Fallen asleep: on its side, everything let go; `u` for a dream now and then. */
function flopped(p: APose, k: number, t: number): void {
  down(p, k);
  p.roll -= 6 * k;
  // (over its own folded knee)
  p.sink = -0.022 * Math.sin(Math.PI * clamp(k, 0, 1));
  // (the upper forefoot is off the ground as soon as it goes over)
  p.leg('FL', { free: smoothstep(0, 0.3, k) }).leg('HR', { splay: -9 * k }).leg('FR', { splay: -5 * k });
  const run = hold(t, 2.6, 2.8, 3.6, 4) * k;
  for (const [i, id] of ['FL', 'FR', 'HL', 'HR'].entries()) { const j = p.legs[id].joints, s = run * wave(t * 3 + i * 0.3) * (id[1] === 'L' ? 1 : 0.4); if (j.length) p.leg(id, { joints: [j[0] + 9 * s, j[1] - 8 * s, j[2] + 14 * s, j[3]] }); }
}

export function swineClips(w: Ways): Record<string, AnimalClip> {
  const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, wag: 8, wagRate: 1, graze: 45, ...a.manner });
  return {
    SitDown: clip('Sit down', 'rest', 1.2, false, (p, t, _u, a) => { carried(p, a); sitting(p, a, w, keys(t, [[0, 0], [0.75, 1.05], [0.95, 0.98], [1.2, 1]])); p.ears({ back: 14 * hold(t, 0.4, 0.8, 0.85, 1.2) }); }, { into: 'Sit' }),
    Sit: clip('Sit', 'rest', 5, true, (p, t, u, a) => {
      carried(p, a);
      sitting(p, a, w, 1);
      p.breathe(u * 2);
      p.neck({ left: 9 * wave(u), up: 3 * wave(u * 2 + 0.2) }).head({ left: 9 * wave(u - 0.04), tilt: 6 * wave(u + 0.3) });
      snout(p, 7 * hold(t, 2.2, 2.4, 3.2, 3.5) * wave(t * 4));
      p.ears({ turn: 18 * hold(t, 2, 2.2, 2.8, 3.1) }, 'L').ears({ back: 14 * hold(t, 3.6, 3.7, 3.8, 4.1) }, 'R');
      p.blink(blinks(t, 0.8, 2.6, 4.1));
    }),
    StandUp: clip('Stand up from sitting', 'rest', 1, false, (p, t, _u, a) => { carried(p, a); sitting(p, a, w, 1 - ramp(t, 0.05, 0.85)); p.neck({ up: -10 * hold(t, 0, 0.3, 0.4, 0.9) }); }, { into: 'Idle' }),
    FallAsleep: clip('Fall asleep', 'rest', 3, false, (p, t, _u, a) => {
      carried(p, a);
      // it nods on its belly first, and then goes over like a sack
      const k = keys(t, [[1.2, 0], [1.9, 1.05], [2.1, 0.97], [2.35, 1]]);
      lie(p, 1);
      if (k > 0) flopped(p, k, 0);
      p.lie = 1;
      p.neck({ up: -(M(a).neck + 14) * keys(t, [[0, 0], [0.6, 0.8], [0.8, 0.3], [1.3, 1], [3, 1]]) }).head({ up: -10 * ramp(t, 0.6, 1.4), tilt: 5 * ring(t - 1.95, 2, 0.6) });
      w.droop(p, a, 0.5 * ramp(t, 1.4, 2.6));
      p.ears({ back: 10 * ramp(t, 1.8, 2.3) });
      p.blink(keys(t, [[0, 0], [0.6, 0.8], [0.85, 0.3], [1.4, 1]]));
    }, { into: 'Sleep' }),
    Sleep: clip('Sleep on its side', 'rest', 5, true, (p, t, u, a) => {
      carried(p, a);
      flopped(p, 1, t);
      p.lie = 1;
      p.roll += 1.6 * wave(u * 2);
      p.breathe(u * 2, 2.4);
      p.neck({ up: -(M(a).neck + 14) }).head({ up: -10 });
      snout(p, 6 * hold(t, 2.6, 2.8, 3.6, 4) * wave(t * 5) + 4 * wave(u * 2));
      p.jaw(3 + 3 * wave(u * 2 + 0.2));
      w.droop(p, a, 0.5);
      p.ears({ back: 10 + 12 * hold(t, 3, 3.05, 3.1, 3.3) });
      p.blink(1);
    }),

    EatStart: clip('Head down to eat', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), nosing(p, a, w, ramp(t, 0, 0.85), 0.02, M(a).graze)), { into: 'Eat' }),
    Eat: clip('Eat off the ground', 'eat', 3, true, (p, t, u, a) => {
      carried(p, a);
      // it shovels, and chews with its mouth open
      const c = wave(t * 3);
      nosing(p, a, w, 1, 0.02 + 0.05 * Math.max(0, wave(u * 3 - 0.1)), M(a).graze + 6 * wave(u * 3));
      p.jaw(9 + 9 * c);
      p.neck({ left: 11 * wave(u) }).head({ left: 5 * wave(u * 3 + 0.2), tilt: 5 * wave(u * 2) });
      snout(p, 7 * wave(u * 3 + 0.3), 4 * c);
      p.breathe(u * 2, 0.5);
      p.ears({ back: 5 * wave(t * 3 + 0.2), out: 4 * Math.abs(c) });
      wag(p, t, M(a).wag, 4 / 3);
      p.blink(blinks(t, 0.7, 2.1));
    }),
    EatEnd: clip('Head up again', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), nosing(p, a, w, 1 - ramp(t, 0.05, 0.9), 0.02, M(a).graze), p.jaw(Math.max(0, 9 * wave(t * 3)) * (1 - ramp(t, 0.6, 0.9)))), { into: 'Idle' }),
    Drink: clip('Drink', 'eat', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      nosing(p, a, w, 1, 0.012, M(a).graze - 14);
      p.jaw(6 + 5 * wave(t * 2.5));
      p.head({ up: 1.6 * wave(t * 2.5 + 0.1) });
      p.turn('Tongue', 12 * wave(t * 2.5));
      p.breathe(u * 2, 0.6);
      p.ears({ back: 8 + 4 * wave(u) });
      wag(p, t, M(a).wag * 0.5, 5 / 6);
      p.blink(Math.max(0.35, blinks(t, 1.4)));
    }),
    Sniff: clip('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
      carried(p, a);
      nosing(p, a, w, 1, 0.05 + 0.025 * wave(t), M(a).graze - 8);
      p.neck({ left: 17 * wave(u) }).head({ left: 9 * wave(u - 0.05), tilt: 5 * wave(u) });
      snout(p, 6 * wave(t * 5) * (0.4 + 0.6 * Math.max(0, wave(t))), 5 * wave(t * 2.5));
      p.breathe(t * 2, 0.5);
      p.ears({ back: -7 });
      wag(p, t, M(a).wag, 1);
      p.blink(blinks(t, 1.8));
    }),
    Root: clip('Root in the ground', 'tricks', 3, true, (p, t, u, a) => {
      carried(p, a);
      // three shoves to a round: it leans in with the hips, the disc goes under and throws the earth up
      const s = u * 3, push = Math.pow(0.5 + 0.5 * wave(s - 0.1), 2), toss = Math.pow(0.5 + 0.5 * wave(s - 0.45), 3);
      nosing(p, a, w, 1, -0.05 * push + 0.14 * toss, 58 - 26 * toss);
      p.z += 0.13 * push - 0.03;
      p.y -= 0.05 * push;
      p.spine({ arch: 9 * push - 4 * toss, left: 5 * wave(u) });
      p.neck({ left: 13 * wave(u + 0.1) }).head({ left: 9 * wave(s) * 0.6, tilt: 10 * wave(u + 0.2) * (0.4 + toss) });
      snout(p, 16 * toss - 9 * push, 5 * wave(t * 4));
      p.jaw(5 * toss);
      p.shift('H', { ahead: -0.16 }).leg('H', { tip: 16 * push });
      p.ears({ back: -6 + 16 * toss, out: 6 * push });
      wag(p, t, M(a).wag * 1.4, 5 / 3);
      p.blink(0.25 + 0.75 * Math.pow(push, 3));
    }),

    Jump: clip('Jump', 'move', 1.1, false, (p, t, _u, a) => {
      // heavy and all of a piece: not high, down on the forefeet, and the belly arrives after it
      carried(p, a, ramp(t, 0.2, 0.45));
      const crouch = hold(t, 0, 0.27, 0.31, 0.43), air = hold(t, 0.34, 0.45, 0.72, 0.82), land = hold(t, 0.74, 0.87, 0.92, 1.1), v = clamp((t - 0.41) / 0.36, 0, 1), rise = 4 * v * (1 - v) * 0.44;
      p.y += -0.21 * crouch + rise - 0.19 * land;
      p.up += -5 * crouch + keys(t, [[0.27, 0], [0.41, 15], [0.58, 2], [0.76, -13], [0.9, -4], [1.1, 0]]);
      p.spine({ arch: 13 * crouch - 11 * hold(t, 0.37, 0.48, 0.54, 0.68) + 12 * land });
      p.leg('F', { flat: 1 - air, up: rise + 0.23 * hold(t, 0.27, 0.42, 0.58, 0.77), ahead: keys(t, [[0.27, 0], [0.46, 0.12], [0.75, 0.2], [0.86, 0.05], [1.1, 0]]), flex: 70 * hold(t, 0.29, 0.44, 0.56, 0.76), curl: 60 * air });
      p.leg('H', { flat: 1 - air, up: rise + 0.13 * hold(t, 0.52, 0.66, 0.7, 0.84), ahead: keys(t, [[0, 0], [0.27, 0.05], [0.45, -0.28], [0.66, -0.08], [0.84, 0.14], [1.1, 0]]), tip: 38 * hold(t, 0.31, 0.41, 0.41, 0.49), curl: 50 * air });
      p.level(0.7);
      snout(p, 8 * air);
      p.ears({ back: 26 * hold(t, 0.36, 0.5, 0.74, 0.95), out: 12 * hold(t, 0.8, 0.88, 0.92, 1.1) });
      p.tail({ up: 18 * hold(t, 0.4, 0.56, 0.7, 1) });
      p.blink(0.7 * hold(t, 0.76, 0.84, 0.88, 1));
    }, { marks: { leap: 0.41, land: 0.77 } }),

    WallowDown: clip('Go down in the mud', 'tricks', 2, false, (p, t, _u, a) => {
      carried(p, a);
      const f = hold(t, 0, 0.55, 0.6, 1.2);
      p.up -= 13 * f;
      p.y -= 0.22 * f;
      p.neck({ up: -8 * f + 10 * ramp(t, 1, 1.8) });
      p.leg('F', { flex: 40 * f });
      onBack(p, keys(t, [[0.5, 0], [1.35, 0.96], [1.7, 1.03], [2, 1]]), 0, 0);
      p.blink(0.6 * ramp(t, 1.2, 1.7));
      p.ears({ back: 24 * ramp(t, 0.5, 1.2) });
    }, { into: 'Wallow' }),
    Wallow: clip('Wallow on its back', 'tricks', 3.2, true, (p, t, u, a) => {
      carried(p, a);
      onBack(p, 1, 34 * wave(u), u * 3);
      // it wrings itself: the shoulders go before the hips
      p.spine({ left: 16 * wave(u * 2), twist: 14 * wave(u + 0.2) });
      p.neck({ up: 10, left: 14 * wave(u * 2 + 0.1) }).head({ left: 9 * wave(u * 2), tilt: 8 * wave(u) });
      snout(p, 8 * wave(u * 4));
      p.jaw(7 + 5 * wave(u * 2));
      p.ears({ back: 24 + 8 * wave(u * 2) });
      wag(p, t, 14, 2.5);
      p.blink(0.6 + 0.3 * wave(u));
    }),
    WallowUp: clip('Get up out of the mud', 'tricks', 1.8, false, (p, t, _u, a) => {
      carried(p, a);
      onBack(p, keys(t, [[0, 1], [0.15, 1.03], [1, 0.1], [1.4, 0]]), 0, 0);
      const f = hold(t, 0.8, 1.05, 1.15, 1.7);
      p.up -= 10 * f;
      p.y -= 0.16 * f;
      p.neck({ up: 10 * (1 - ramp(t, 0.2, 0.8)) });
      p.ears({ back: 24 * (1 - ramp(t, 0.8, 1.4)) });
    }, { into: 'ShakeOff' }),
    Scratch: clip('Scratch against a post', 'tricks', 1.8, true, (p, t, u, a) => {
      carried(p, a);
      const r = wave(u * 2);
      // its left side against it, up and down and to and fro, and the hind leg on that side gives
      p.x += 0.12 + 0.012 * wave(u * 4);
      p.y += 0.035 * wave(u * 2 + 0.25) - 0.05;
      p.z += 0.1 * r;
      p.roll += 7 + 2.5 * wave(u * 2 + 0.25);
      p.spine({ left: -11 + 5 * r, twist: 6 * wave(u * 2 + 0.15) });
      p.hips(5, 5 * r, 4 * r);
      p.neck({ up: 11, left: 8 + 4 * wave(u) }).head({ up: 13, tilt: 13 + 4 * wave(u * 2 - 0.1) });
      snout(p, 9 + 5 * wave(u * 6));
      p.jaw(5 + 4 * wave(u * 2));
      p.ears({ back: 22 + 7 * wave(u * 2) });
      p.leg('*', { out: 0.03 });
      wag(p, t, M(a).wag * 1.3, 20 / 9);
      p.blink(0.82 + 0.12 * wave(u));
    }),
    Squeal: clip('Squeal', 'voice', 2.4, false, (p, t, _u, a) => {
      carried(p, a);
      const g = hold(t, 0, 0.22, 0.26, 0.4), k = hold(t, 0.28, 0.46, 1.75, 2.2), tr = wave(t * 13) * k;
      p.y += -0.08 * g + 0.02 * k;
      p.z -= 0.09 * k;
      p.up += -4 * g + 7 * k + 0.7 * tr;
      p.spine({ arch: 10 * g - 9 * k });
      p.neck({ up: -10 * g + 17 * k, left: 13 * k * wave(t * 1.4) }).head({ up: 19 * k + 1.2 * tr, tilt: 9 * k * wave(t * 1.4 + 0.2) });
      p.jaw(38 * hold(t, 0.32, 0.44, 1.6, 1.95) + 3 * tr);
      snout(p, 15 * k);
      p.turn('Tongue', -9 * k + 2 * tr);
      p.y -= 0.04 * k;
      p.leg('FL', { up: 0.13 * hold(t, 0.4, 0.55, 0.65, 0.8) + 0.11 * hold(t, 1.2, 1.35, 1.4, 1.55), flex: 46 * hold(t, 0.4, 0.55, 0.65, 0.8) + 40 * hold(t, 1.2, 1.35, 1.4, 1.55) });
      p.leg('FR', { up: 0.12 * hold(t, 0.8, 0.95, 1.0, 1.15), flex: 44 * hold(t, 0.8, 0.95, 1.0, 1.15) });
      p.leg('H', { ahead: -0.05 * k });
      p.ears({ back: 34 * k + 3 * tr, out: 10 * k });
      w.droop(p, a, 0.9 * k);
      p.tail({ up: 16 * k, wave: 6 * k, at: t * 4 });
      p.blink(0.85 * hold(t, 0.35, 0.5, 1.5, 1.8));
    }, { marks: { call: 0.4 } }),
    Snuffle: clip('Take the scent of the air', 'tricks', 3, true, (p, t, u, a) => {
      carried(p, a);
      const sn = wave(t * 5) * (0.35 + 0.65 * Math.max(0, wave(t + 0.1)));
      p.up += 3;
      p.neck({ up: 13 + 3 * wave(u), left: 15 * wave(u) }).head({ up: 13 + 1.4 * sn, left: 9 * wave(u - 0.06), tilt: 5 * wave(u + 0.25) });
      snout(p, 10 * sn, 9 * wave(t * 1.0 + 0.2));
      p.jaw(2 + 2 * Math.max(0, sn));
      p.ears({ back: -10 }).ears({ turn: 16 * hold(t, 1, 1.2, 1.7, 2) }, 'L');
      p.breathe(t * 1.0, 0.8);
      p.leg('FR', { up: 0.09, ahead: 0.05, flex: 40, flat: 0.4, curl: 30 });
      p.x += 0.045;
      wag(p, t, M(a).wag * 0.7, 1);
      p.blink(blinks(t, 0.4, 2.3));
    }),
  };
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
const Y = new Vector3(0, 1, 0), Zed = new Vector3(0, 0, 1);
/** The coat of the one that is being dressed: what it wears lays the hair flat (`tuck`). */
const COATS = new WeakMap<Kit, Kit['mesh']>();
export const undressed = (k: Kit): void => void COATS.set(k, k.mesh);
/** Hair, curls and bristles that grow within `near` of these places are under what is worn there. */
export function tuck(k: Kit, pts: Vector3[], near: number): void {
  const m = COATS.get(k), n2 = near * near;
  if (m) for (const t of k.tags) if (t.at && (t.on === 'lock' || t.on === 'crest' || t.on === 'bristle') && pts.some((p) => p.distanceToSquared(t.at!) < n2)) { const s = m.sink(t.sink); for (let i = t.from; i < t.to; i++) (s.pos[i * 3] = t.at.x * 0.8), (s.pos[i * 3 + 1] = t.at.y - 0.03), (s.pos[i * 3 + 2] = t.at.z); }
}
/** `Kit.strap`, drawn tight: the hair under it lies flat and what grows beside it does not hang over it. */
export function belt(k: Kit, channel: string, centre: V3 | Vector3, normal: V3 | Vector3, o: Parameters<Kit['strap']>[3]): ReturnType<Kit['strap']> {
  const q = k.strap(channel, centre, normal, { ...o, off: (typeof o.off === 'number' ? o.off : 0.002) + 0.004 * (k.traits.body.fur ?? 0) });
  tuck(k, q.map((e) => e.p), o.wide * 0.5 + 0.02 + 0.022 * (k.traits.body.fur ?? 0));
  return q;
}
/** A strap from the girth round the breast and back to it, low before the forelegs and over the points of the shoulders, that moves as the skin under it does. */
export function breastband(k: Kit, channel: string, wide: number, thick: number): ReturnType<Kit['strap']> {
  const g = k.need('girth'), c = new Vector3(0, g.at.y + g.r * 0.05, g.at.z - g.r * 0.05), z = new Vector3(0, 0.83, 0.56).normalize(), n = 72, a = k.ring(c, z, n, 0, true), b = k.ring(c, z, n, 0, false), q: ReturnType<Kit['strap']> = [], off = thick * 0.6 + 0.002 + 0.004 * (k.traits.body.fur ?? 0);
  // (over a shoulder, but not round a leg)
  for (let i = 17; i <= 55; i++) { const over = a[i].p.distanceTo(c) < b[i].p.distanceTo(c) * 1.3 ? a[i] : b[i]; q.push({ p: over.p, n: over.n }); }
  const even = q.map((e, i) => { const l = [-2, -1, 0, 1, 2].map((d) => q[clamp(i + d, 0, q.length - 1)].p), m = l.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(0.2), d = m.clone().sub(c), r = Math.max(d.length(), e.p.distanceTo(c)); return { p: d.normalize().multiplyScalar(r).add(c).addScaledVector(e.n, off), n: e.n }; });
  k.cord(channel, even.map((e) => e.p), [wide / 2, thick * 0.6], k.skinAt, { up: z });
  tuck(k, even.map((e) => e.p), wide * 0.5 + 0.02 + 0.022 * (k.traits.body.fur ?? 0));
  return even.map((e) => ({ p: e.p.clone().addScaledVector(e.n, thick * 0.6), n: e.n }));
}
/** A ring of round bar about an axis. */
export function hoop(k: Kit, channel: string, at: Vector3, axis: Vector3, R: number, r: number, skin: Skin | ((p: Vector3) => Skin)): void {
  const x = new Vector3().crossVectors(axis, Math.abs(axis.y) > 0.9 ? Zed : Y).normalize(), y = new Vector3().crossVectors(x, axis).normalize();
  sweep(k.sink(channel), Array.from({ length: 18 }, (_, i) => at.clone().addScaledVector(x, Math.cos((i / 18) * TAU) * R).addScaledVector(y, Math.sin((i / 18) * TAU) * R)), r, skin, { closed: true, cols: 7 });
}
/** A tied bow: two puffed loops pinched at the knot, their folds, and two ends that hang by `tails` (in its own half widths). `x` is along it, `out` the way it faces. */
export function bow(k: Kit, channel: string, at: Vector3, x: Vector3, out: Vector3, size: number, skin: Skin, tails = 1, off = 0): void {
  const X = x.clone().normalize(), O = out.clone().addScaledVector(X, -out.dot(X)).normalize(), U = new Vector3().crossVectors(O, X).normalize();
  if (U.y < 0) U.negate();
  for (const s of [1, -1]) {
    const m = new Matrix4().makeBasis(X.clone().multiplyScalar(size * 0.56), U.clone().multiplyScalar(size * 0.5), O.clone().multiplyScalar(size * 0.27)).setPosition(at.clone().addScaledVector(X, s * size * 0.56).addScaledVector(O, size * 0.05));
    ball(k.sink(channel), m, skin, { rows: 10, cols: 16, warp: (p) => { const f = (p.x * s + 1) / 2, w = 0.3 + 0.75 * Math.pow(f, 0.7); p.y *= w; p.z = p.z * (0.55 + 0.5 * w) + 0.2 * Math.cos(p.y * 9) * (1 - 0.7 * f); } });
    if (tails > 0) {
      const a = at.clone(), b = at.clone().addScaledVector(X, s * size * 0.3).addScaledVector(U, -size * 0.5 * tails).addScaledVector(O, size * (0.12 + off * 0.6)), c = at.clone().addScaledVector(X, s * size * 0.42).addScaledVector(U, -size * 1.05 * tails).addScaledVector(O, size * off);
      sweep(k.sink(channel), Array.from({ length: 8 }, (_, i) => { const f = i / 7; return a.clone().multiplyScalar((1 - f) ** 2).addScaledVector(b, 2 * f * (1 - f)).addScaledVector(c, f * f); }), (f) => [size * 0.03, size * (0.1 + 0.13 * f)], skin, { cols: 6, caps: true, up: O });
    }
  }
  ball(k.sink(channel), new Matrix4().makeBasis(X.clone().multiplyScalar(size * 0.17), U.clone().multiplyScalar(size * 0.22), O.clone().multiplyScalar(size * 0.2)).setPosition(at.clone().addScaledVector(O, size * 0.12)), skin, { rows: 6, cols: 10 });
}
/** A place on laid cloth (`Kit.cover`): `u` along it from behind, `v` across from its left hem to its right one. */
export const onCloth = (g: Vector3[][], u: number, v: number, lift = 0): Vector3 => {
  const R = g.length - 1, C = g[0].length - 1, a = clamp(u, 0, 1) * R, b = clamp(v, 0, 1) * C, i = Math.min(R - 1, Math.floor(a)), j = Math.min(C - 1, Math.floor(b)), p = g[i][j].clone().lerp(g[i + 1][j], a - i).lerp(g[i][j + 1].clone().lerp(g[i + 1][j + 1], a - i), b - j);
  if (!lift) return p;
  const n = new Vector3().crossVectors(g[i + 1][j].clone().sub(g[i][j]), g[i][j + 1].clone().sub(g[i][j])).normalize();
  if (n.x * p.x < 0 || (Math.abs(p.x) < 0.02 && n.y < 0)) n.negate();
  return p.addScaledVector(n, lift);
};
/** The strokes of a figure, in a box 1 wide and 1 high. */
const FIGURES: [number, number][][][] = [
  [[[0.5, 1], [0.05, 0.75], [0.05, 0.25], [0.5, 0], [0.95, 0.25], [0.95, 0.75], [0.5, 1]]], [[[0.2, 0.78], [0.55, 1], [0.55, 0]], [[0.15, 0], [0.95, 0]]], [[[0.05, 0.78], [0.5, 1], [0.95, 0.72], [0.05, 0]], [[0.05, 0], [0.98, 0]]], [[[0.05, 0.95], [0.9, 0.95], [0.45, 0.58], [0.95, 0.3], [0.5, 0], [0.05, 0.16]]], [[[0.7, 0], [0.7, 1], [0.02, 0.3], [1, 0.3]]],
  [[[0.92, 1], [0.15, 1], [0.1, 0.55], [0.6, 0.62], [0.95, 0.3], [0.5, 0], [0.04, 0.12]]], [[[0.85, 0.95], [0.3, 0.75], [0.06, 0.3], [0.5, 0], [0.94, 0.28], [0.5, 0.55], [0.1, 0.34]]], [[[0.02, 1], [0.98, 1], [0.38, 0]], [[0.3, 0.5], [0.86, 0.5]]], [[[0.5, 0.54], [0.12, 0.78], [0.5, 1], [0.88, 0.78], [0.5, 0.54], [0.05, 0.26], [0.5, 0], [0.95, 0.26], [0.5, 0.54]]], [[[0.9, 0.66], [0.5, 0.45], [0.06, 0.72], [0.5, 1], [0.94, 0.7], [0.7, 0.25], [0.15, 0.05]]],
];
/** Round a lower leg: how far the skin is from its middle to each side and ahead and behind, at a height. */
function shank(k: Kit, x: number, z: number, y: number): [number, number, number] {
  const c = new Vector3(x, y, z), d = (v: V3) => { const p = k.flesh.hit(c, v, 0.12); return p ? p.distanceTo(c) : 0.03; };
  return [Math.max(d([1, 0, 0]), d([-1, 0, 0])), d([0, 0, 1]), d([0, 0, -1])];
}
const SWINE = ['pig', 'boar'];
registerWear(
  {
    id: 'pig-truffler', label: 'Truffle baskets', about: 'Two wicker baskets on a girth and a breast strap, half full already.', slot: 'back', for: SWINE,
    channels: { strap: { kind: 'leather', color: '#6b4528' }, wicker: { kind: 'straw', color: '#c69a5c' }, rim: { kind: 'braid', color: '#9c7340' }, truffle: { kind: 'leather', color: '#3b2a22' }, leaf: { kind: 'cloth', color: '#7d9446' }, metal: { kind: 'metal', color: '#c4a663' }, pad: { kind: 'felt', color: '#8a3b32' } },
    build(k) {
      const g = k.need('girth'), sad = k.need('saddle'), r = g.r, t = r * 0.055, z0 = Math.min(g.at.z - r * 0.62, sad.at.z + r * 0.1), on = k.on(sad.bone);
      const s = belt(k, 'strap', g.at, [0, 0, 1], { wide: r * 0.2, thick: t }), b = s[Math.round(s.length * 0.3)];
      buckle(k, 'metal', b, r * 0.24, Y, k.trunkAt(b.p));
      // a pad over the back that the baskets hang from, with its two straps
      const line = backLine(k, 0, 1, 12).filter((p) => Math.abs(p[2] - z0) < r * 0.75), pad = k.cover('pad', [line[0], line[line.length - 1]].map((p, i) => [0, p[1], z0 + (i ? 1 : -1) * r * 0.42]), { reach: r * 0.95, off: t * 0.6, thick: t, rows: 6, cols: 14 });
      tuck(k, pad.flat(), r * 0.12);
      const h = r * 0.72, w = r * 0.5, side = Math.max(...pad.map((q) => q[0].x)), top = pad[3][0].y + r * 0.02;
      for (const u of [0.18, 0.82]) k.cord('strap', [0.02, 0.2, 0.35, 0.5, 0.65, 0.8, 0.98].map((v) => onCloth(pad, u, v, t * 0.7)), [t * 0.6, r * 0.07], k.trunkAt, { up: Y });
      // round the breast, from the girth to the girth
      const breast = breastband(k, 'strap', r * 0.16, t);
      for (const q of [breast[0], breast[breast.length - 1]]) hoop(k, 'metal', q.p, q.n, r * 0.11, r * 0.024, k.skinAt(q.p));
      k.sides((d) => {
        const c = new Vector3(d * (side + w * 0.62), top, z0), m = new Matrix4().makeScale(1, 1, 1.45).setPosition(c), ring = (y: number, R: number, thick: number, ch: string, twist = 0) => sweep(k.sink(ch), Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return new Vector3(c.x + Math.cos(a) * R * (1 + twist * (i % 2 ? 1 : -1)), c.y + y, c.z + Math.sin(a) * R * 1.45 * (1 + twist * (i % 2 ? 1 : -1))); }), thick, on, { closed: true, cols: 6 });
        lathe(k.sink('wicker'), [[0.001, -h], [w * 0.66, -h], [w * 0.8, -h * 0.6], [w * 0.92, -h * 0.2], [w * 0.95, 0], [w * 0.86, 0.001], [w * 0.8, -h * 0.25], [0.001, -h * 0.3]], m, on, { cols: 20 });
        for (const [y, R] of [[-0.96, 0.7], [-0.78, 0.77], [-0.6, 0.84], [-0.42, 0.9], [-0.24, 0.94]] as const) ring(h * y, w * R, w * 0.05, 'wicker', 0.028);
        ring(0, w * 0.93, w * 0.095, 'rim');
        ring(h * 0.06, w * 0.9, w * 0.05, 'rim', 0.02);
        for (const u of [-1, 1]) k.cord('strap', [new Vector3(c.x - d * w * 0.95, c.y + h * 0.16, z0 + u * r * 0.27), new Vector3(c.x - d * w * 0.55, c.y + h * 0.05, z0 + u * r * 0.3), new Vector3(c.x + d * w * 0.8, c.y - h * 0.1, z0 + u * r * 0.27), new Vector3(c.x + d * w * 0.84, c.y - h * 0.5, z0 + u * r * 0.27)], [r * 0.045, t * 0.5], on);
        for (let i = 0; i < 9; i++) { const a = i * 2.4, R = w * 0.62 * Math.sqrt((i + 0.5) / 9), q = w * (0.25 + 0.1 * hash(i * 3 + d)); k.bead('truffle', [c.x + Math.cos(a) * R, c.y - h * 0.1 + q * 0.4 + w * 0.12 * (1 - R / w), c.z + Math.sin(a) * R * 1.4], [q, q * 0.88, q], on, { rows: 6, cols: 9, warp: (p) => { p.multiplyScalar(1 + 0.1 * Math.sin(p.x * 9 + i) * Math.cos(p.y * 8 + p.z * 7)); } }); }
        for (let i = 0; i < 4; i++) k.lock([c.x + d * w * 0.3 * Math.cos(i * 2), c.y + h * 0.05, c.z + w * 0.9 * Math.sin(i * 1.7)], [d * 0.7, 0.5, Math.sin(i * 2.6)], { len: w * 0.55, wide: w * 0.13, thick: 0.2, droop: 0.5, belly: 0.45, skin: on, sink: 'leaf' });
      });
    },
  },
  {
    id: 'pig-bowtie', label: 'Bow tie', about: 'A large silk bow on a band, for judging day.', slot: 'neck', for: SWINE,
    channels: { silk: { kind: 'cloth', color: '#24487a' }, band: { kind: 'cloth', color: '#f0ece2' }, button: { kind: 'plastic', color: '#d9b04a' } },
    build(k) {
      const a = k.need('neck'), w = a.r * 0.26, t = a.r * 0.07, s = belt(k, 'band', a.at, a.ahead, { wide: w, thick: t, skin: k.skinAt }), n = s.length, low = s[Math.round(n * 0.5)];
      // under the throat, turned up to be seen from ahead
      const out = low.n.clone().lerp(new Vector3(0, 0.1, 1), 0.72).normalize(), at = low.p.clone().addScaledVector(out, a.r * 0.2).add(new Vector3(0, a.r * 0.02, 0));
      bow(k, 'silk', at, new Vector3(1, 0, 0), out, a.r * 0.92, k.skinAt(low.p), 0);
      for (const f of [0.36, 0.64]) k.bead('button', s[Math.round(n * f)].p, [t * 0.9, t * 0.9, t * 0.9], k.skinAt(s[Math.round(n * f)].p), { rows: 5, cols: 8 });
    },
  },
  {
    id: 'pig-scarf', label: 'Cook’s neckerchief', about: 'A rolled checked kerchief, knotted under the chin.', slot: 'neck', for: SWINE,
    channels: { cloth: { kind: 'check', color: '#c2453b' } },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.15, skin = k.skinAt, s = belt(k, 'cloth', a.at, a.ahead, { wide: a.r * 0.36, thick: t, round: true, skin }), n = s.length, low = s[Math.round(n / 2)], on = skin(low.p), out = low.n.clone().lerp(Zed, 0.6).normalize(), at = low.p.clone().addScaledVector(out, t * 0.6);
      // the twist of the roll: a second one wound over the first
      k.cord('cloth', Array.from({ length: n + 1 }, (_, i) => { const q = s[i % n]; return q.p.clone().addScaledVector(q.n, t * 0.1).addScaledVector(a.ahead, a.r * 0.11 * Math.sin((i / n) * TAU * 5)); }), [t * 0.42, t * 0.62], skin);
      k.bead('cloth', at, [a.r * 0.2, a.r * 0.18, a.r * 0.16], on);
      for (const x of [1, -1]) sweep(k.sink('cloth'), Array.from({ length: 7 }, (_, i) => { const f = i / 6; return at.clone().add(new Vector3(x * a.r * (0.08 + 0.55 * f), -a.r * (0.05 + 0.75 * f * (0.5 + f)), a.r * 0.1 * Math.sin(f * 3))); }), (f) => [a.r * 0.035, a.r * (0.09 + 0.2 * f)], on, { cols: 6, caps: true, up: out });
    },
  },
  {
    id: 'pig-rosette', label: 'First prize', about: 'A pleated rosette with two tails, on a ribbon round the neck.', slot: 'neck', for: SWINE,
    channels: { ribbon: { kind: 'cloth', color: '#b3262e' }, inner: { kind: 'cloth', color: '#f1e6cc' }, gold: { kind: 'metal', color: '#d8b24a' } },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.06, s = belt(k, 'ribbon', a.at, a.ahead, { wide: a.r * 0.24, thick: t, skin: k.skinAt }), q = s[Math.round(s.length * 0.31)], on = k.skinAt(q.p), out = q.n.clone().lerp(new Vector3(0.5, 0, 0.9), 0.35).normalize(), c = q.p.clone().addScaledVector(out, t * 1.5), R = a.r * 0.5;
      const right = new Vector3().crossVectors(Y, out).normalize(), up = new Vector3().crossVectors(out, right), m = (lift: number) => new Matrix4().makeBasis(right, out, up.clone().negate()).setPosition(c.clone().addScaledVector(out, lift));
      const frill = (ch: string, r0: number, r1: number, lift: number, pleats: number) => lathe(k.sink(ch), [[r0, -0.02 * R], [r1 * 0.98, -0.05 * R], [r1, 0], [(r0 + r1) / 2, 0.1 * R], [r0, 0.12 * R]], m(lift), on, { cols: pleats * 3, warp: (p, an) => { p.y += Math.hypot(p.x, p.z) * 0.13 * Math.cos(an * pleats); } });
      for (const [x, l] of [[0.32, 1.9], [-0.3, 1.65]]) sweep(k.sink('ribbon'), Array.from({ length: 7 }, (_, i) => { const f = i / 6; return c.clone().addScaledVector(up, -R * l * f).addScaledVector(right, R * x * (0.6 + 0.8 * f)).addScaledVector(out, R * (0.02 + 0.09 * Math.sin(f * 4))); }), () => [R * 0.035, R * 0.27], on, { cols: 6, caps: true, up: out });
      frill('ribbon', R * 0.2, R, R * 0.1, 15);
      frill('inner', R * 0.15, R * 0.7, R * 0.2, 13);
      ball(k.sink('gold'), m(R * 0.3).multiply(new Matrix4().makeScale(R * 0.4, R * 0.1, R * 0.4)), on, { rows: 6, cols: 16 });
      const at = (x: number, y: number) => c.clone().addScaledVector(out, R * 0.42).addScaledVector(right, x * R).addScaledVector(up, y * R);
      for (const l of FIGURES[1]) k.cord('ribbon', l.map(([x, y]) => at((x - 0.5) * 0.3, (y - 0.5) * 0.42)), R * 0.045, on, { cols: 5 });
    },
  },
  {
    id: 'pig-strawhat', label: 'Straw hat', about: 'An old straw hat with a ribbon, worn over the ears or round them.', slot: 'head', for: SWINE,
    channels: { straw: { kind: 'straw', color: '#d9b566' }, ribbon: { kind: 'cloth', color: '#4a7a5c' }, flower: { kind: 'cloth', color: '#f3efe2' }, heart: { kind: 'felt', color: '#e0a52f' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.86, on = k.on(a.bone), m = k.stand('hat', { up: -r * 0.12, ahead: -r * 0.08, tilt: -7 });
      const at = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m);
      lathe(k.sink('straw'), [[0.98 * r, -0.07 * r], [1.7 * r, -0.06 * r], [2.07 * r, 0.02 * r], [2.06 * r, 0.06 * r], [1.72 * r, 0], [1.35 * r, -0.03 * r], [r, 0.02 * r], [0.97 * r, 0.25 * r], [0.9 * r, 0.62 * r], [0.76 * r, 0.86 * r], [0.42 * r, 0.95 * r], [0.001, 0.96 * r]], m, on, { cols: 30, warp: (p, an) => { const d = Math.hypot(p.x, p.z) / r; if (d > 1.05) p.y += r * (d - 1) * (0.13 * Math.sin(an * 2 + 0.6) + 0.06 * Math.sin(an * 5 + 1)) - r * 0.1 * (d - 1) * Math.abs(Math.cos(an)); else if (p.y > 0.8 * r) p.y -= 0.1 * r * Math.exp(-((p.x / (0.35 * r)) ** 2)); } });
      lathe(k.sink('ribbon'), [[0.98 * r, 0.02 * r], [1.06 * r, 0.03 * r], [1.03 * r, 0.3 * r], [0.95 * r, 0.3 * r]], m, on, { cols: 26 });
      // straws that have come out, and a daisy in the band
      for (let i = 0; i < 26; i++) { const an = i * 2.39996, d = 1.96 + 0.1 * hash(i); k.lock(at(Math.cos(an) * d, 0.03 + 0.2 * (0.13 * Math.sin(an * 2 + 0.6)) - 0.1 * Math.abs(Math.cos(an)), Math.sin(an) * d), at(Math.cos(an + 0.5 * (hash(i * 3) - 0.5)), 0.12 * (hash(i * 5) - 0.6), Math.sin(an)).sub(at(0, 0, 0)), { len: r * (0.14 + 0.2 * hash(i * 7)), wide: r * 0.028, thick: 0.6, skin: on, sink: 'straw', points: 3 }); }
      const f = at(0.72, 0.24, 0.78), o = at(0.72, 0.28, 0.78).sub(at(0, 0.1, 0)).normalize(), u = new Vector3().crossVectors(o, Y).normalize(), v = new Vector3().crossVectors(u, o);
      for (let i = 0; i < 9; i++) { const an = (i / 9) * TAU; k.lock(f, u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an)).addScaledVector(o, 0.35), { len: r * 0.3, wide: r * 0.075, thick: 0.3, belly: 0.65, skin: on, sink: 'flower', points: 4 }); }
      k.bead('heart', f.clone().addScaledVector(o, r * 0.05), r * 0.095, on, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'pig-toque', label: 'Cook’s hat', about: 'A tall pleated cook’s hat that has fallen a little to one side.', slot: 'head', for: SWINE,
    channels: { cloth: { kind: 'cloth', color: '#f4f0e6' }, band: { kind: 'cloth', color: '#e4ddcd' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.74, on = k.on(a.bone), m = k.stand('hat', { up: -r * 0.16, tilt: -5 });
      lathe(k.sink('band'), [[0.92 * r, 0], [1.02 * r, 0], [1.05 * r, 0.05 * r], [1.03 * r, 0.62 * r], [0.95 * r, 0.66 * r]], m, on, { cols: 26 });
      lathe(k.sink('cloth'), [[0.98 * r, 0.6 * r], [1.16 * r, 0.78 * r], [1.46 * r, 1.12 * r], [1.5 * r, 1.42 * r], [1.24 * r, 1.68 * r], [0.7 * r, 1.78 * r], [0.001, 1.74 * r]], m, on, { cols: 44, warp: (p, an, i) => { const pl = (i < 1 ? 0.3 : i < 5 ? 1 : 0.4) * 0.055 * Math.cos(an * 11); p.x *= 1 + pl; p.z *= 1 + pl; const h = Math.max(0, p.y / r - 0.7); p.x += r * 0.2 * h * h; p.y -= r * 0.13 * h * Math.max(0, p.x / r) + r * 0.05 * Math.sin(an * 3) * h; } });
    },
  },
  {
    id: 'pig-ring', label: 'Snout ring', about: 'A brass ring through the middle of the snout.', slot: 'face', for: SWINE,
    channels: { ring: { kind: 'metal', color: '#d4ab4a' } },
    build(k) {
      const { at, r, tilt } = recall(k.traits).disc, a = (tilt * Math.PI) / 180, R = r[0] * 0.44, c = new Vector3(0, at[1] - Math.cos(a) * r[1] * 0.5, at[2] + r[0] * 0.2), on = k.on('Snout');
      hoop(k, 'ring', c, new Vector3(0.12, 0.5, 0.86).normalize(), R, r[0] * 0.085, on);
      k.bead('ring', c.clone().add(new Vector3(0, -R * 0.86, R * 0.5)), r[0] * 0.14, on, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'pig-wings', label: 'Wings for the play', about: 'Goose feathers on a frame, two straps and great hopes.', slot: 'back', for: SWINE,
    channels: { strap: { kind: 'cloth', color: '#d9c7a0' }, feather: { kind: 'cloth', color: '#f6f2e8' }, down: { kind: 'felt', color: '#e3dccb' }, frame: { kind: 'leather', color: '#9a6b3e' }, metal: { kind: 'metal', color: '#c9b27a' } },
    build(k) {
      const g = k.need('girth'), sad = k.need('saddle'), r = g.r, t = r * 0.05, on = k.on('Chest'), z1 = g.at.z - r * 0.55;
      for (const z of [g.at.z, z1]) { const s = belt(k, 'strap', [0, g.at.y, z], Zed, { wide: r * 0.16, thick: t }), b = s[Math.round(s.length * (z === z1 ? 0.27 : 0.31))]; buckle(k, 'metal', b, r * 0.19, Y, k.trunkAt(b.p)); }
      const root = k.flesh.hit([r * 0.42, g.at.y, (g.at.z + z1) / 2], Y, 1, true)!, L = r * 2.35;
      tuck(k, [-1, 0, 1].flatMap((x) => [-0.5, 0, 0.5].map((z) => new Vector3(root.x * x, root.y, root.z + r * z))), r * 0.3);
      // the board on its back that both are nailed to
      box(k.sink('frame'), xf([0, sad.at.y * 0 + root.y + t * 1.6, root.z], [0, 0, 0]), [r * 1.05, t * 1.8, r * 0.8], on);
      k.sides((s) => {
        const o = new Vector3(root.x * s, root.y + t * 2, root.z), tip = (u: number) => new Vector3(s * (0.55 + 0.55 * u), 1.02 - 0.3 * u, -0.1 - 0.5 * u).normalize();
        // the arm of the wing, and the feathers off it in three rows, each lying over the next
        const arm = [o, o.clone().add(new Vector3(s * r * 0.35, r * 0.62, r * 0.16)), o.clone().add(new Vector3(s * r * 0.95, r * 1.12, -r * 0.05))], line = curve(arm);
        k.spike('frame', arm, r * 0.075, on, { tip: 0.5, cols: 7 });
        for (const [row, n, len, wide, lift] of [[0, 9, 1, 0.115, 0], [1, 8, 0.66, 0.11, 0.05], [2, 7, 0.38, 0.105, 0.1]] as const) for (let i = 0; i < n; i++) {
          const f = i / (n - 1), a = line(0.12 + 0.88 * f), d = tip(1 - f).lerp(new Vector3(s * (0.75 - 0.15 * f), -0.28 + 0.75 * f, -0.95), 1 - 0.42 * f).normalize();
          k.lock(a.add(new Vector3(s * r * lift, r * lift * 0.3, 0)), d, { len: L * len * (0.52 + 0.48 * f) * (1 + 0.04 * Math.sin(i * 5)), wide: r * wide, thick: 0.16, droop: 0.08, belly: 0.72, flat: new Vector3(0, 1, 0.55).addScaledVector(d, -new Vector3(0, 1, 0.55).dot(d)), skin: on, sink: row === 2 ? 'down' : 'feather', points: 7 });
        }
        for (let i = 0; i < 9; i++) { const p = line(i / 8); k.bead('down', p.add(new Vector3(s * r * 0.05, 0, r * 0.02)), [r * 0.11, r * 0.1, r * 0.12], on, { rows: 5, cols: 7 }); }
      });
    },
  },
  {
    id: 'pig-bib', label: 'Racing silks', about: 'A racing coat with a number on both sides (another one for every `seed`).', slot: 'body', for: SWINE,
    channels: { cloth: { kind: 'cloth', color: '#2f6f8f' }, hem: { kind: 'cloth', color: '#f2ead6' }, plate: { kind: 'cloth', color: '#f6f1e2' }, figure: { kind: 'felt', color: '#26221f' }, strap: { kind: 'leather', color: '#4a372a' }, metal: { kind: 'metal', color: '#c9c3b4' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.045, line = backLine(k, 0.12, 0.86), wool = 0.013 * (k.traits.body.fleece ?? 0), grid = k.cover('cloth', line, { reach: (f) => r * (1.75 + 0.25 * Math.sin(Math.PI * f)), off: t * 0.7 + wool, thick: t, hem: 'hem', rows: wool ? 9 : 18, cols: wool ? 16 : 30 });
      for (const z of [g.at.z - r * 0.12, line[1][2]]) { const s = belt(k, 'strap', [0, g.at.y, z], Zed, { wide: r * 0.13, thick: t, off: t * 0.4, arc: [96, 264] }), b = s[Math.round(s.length * 0.16)]; buckle(k, 'metal', b, r * 0.16, Y, k.trunkAt(b.p)); }
      tuck(k, grid.flat(), r * 0.1);
      const n = FIGURES[(k.traits.seed * 7) % 10], on = k.trunkAt, mid = grid[grid.length >> 1], q8 = mid.length >> 2, long = grid.reduce((a, q, i) => a + (i ? q[q8].distanceTo(grid[i - 1][q8]) : 0), 0), across = mid.reduce((a, q, i) => a + (i ? q.distanceTo(mid[i - 1]) : 0), 0), R = Math.min(long * 0.36, across * 0.17), ru = R / long, rv = R / across;
      for (const side of [0, 1]) {
        // a round plate, and the figure on it the right way about from either side
        const at = (x: number, y: number, lift: number) => onCloth(grid, 0.5 + (side ? x : -x) * ru, side ? 1 - (0.25 + rv * y) : 0.25 + rv * y, lift), c = at(0, 0, t * 0.5), ring = Array.from({ length: 28 }, (_, i) => at(Math.cos((i / 28) * TAU), Math.sin((i / 28) * TAU) * 0.94, t * 0.5));
        for (let j = 0; j < 6; j++) for (let i = 0; i < 28; i++) { const q = (e: number, f: number) => at(Math.cos((e / 28) * TAU) * f, Math.sin((e / 28) * TAU) * 0.94 * f, t * 0.5), a = j / 6, b = (j + 1) / 6; if (j) quad(k, 'plate', [q(i, a), q(i + 1, a), q(i + 1, b), q(i, b)]); else quad(k, 'plate', [c, q(i, b), q(i + 0.5, b), q(i + 1, b)]); }
        sweep(k.sink('hem'), ring, t * 0.55, on, { closed: true, cols: 6 });
        for (const l of n) k.cord('figure', l.flatMap((p, i): [number, number][] => (i ? [1, 2, 3, 4].map((e) => [lerp(l[i - 1][0], p[0], e / 4), lerp(l[i - 1][1], p[1], e / 4)]) : [p])).map(([x, y]) => at((x - 0.5) * 0.92, (y - 0.5) * 1.22, t * 0.9)), [t * 0.45, R * 0.13], on, { up: new Vector3(side ? -1 : 1, 0.2, 0) });
      }
    },
  },
  {
    id: 'pig-boots', label: 'Rubber boots', about: 'Four short rubber boots, for one that does not like mud after all.', slot: 'feet', for: SWINE,
    channels: { rubber: { kind: 'rubber', color: '#d9a72c' }, sole: { kind: 'rubber', color: '#4a3b30' }, lining: { kind: 'cloth', color: '#8f6a2a' } },
    build(k) {
      for (const [bone, up] of [['Paw', 'Hand'], ['Toe', 'Foot']]) k.sides((s, side) => {
        const f = k.j(side + bone), w = k.j(side + up), foot = k.on(side + bone), top = lerp(f[1], w[1], bone === 'Paw' ? 0.78 : 0.6), hw = 0.037 * (0.7 + 0.3 * (k.traits.body.bulk ?? 1)), cols = k.n(18), rows: { y: number; x: number; z: number; r: [number, number, number]; on: Skin }[] = [];
        // the foot of it over both halves of the hoof, the shaft as the leg goes, and a rolled rim
        for (const [y, r, a, b] of [[0.0005, 0.6, 0.66, 0.6], [0.001, 1.06, 1.42, 1.02], [0.013, 1.1, 1.46, 1.06], [0.03, 1.06, 1.36, 1.02], [0.047, 0.98, 1.08, 0.99]] as const) rows.push({ y, x: f[0], z: f[2] + hw * 0.16, r: [hw * r, hw * a, hw * b], on: foot });
        for (let i = 1; i <= 5; i++) { const v = i / 5, y = lerp(0.052, top, v), u = clamp((y - f[1]) / (w[1] - f[1]), 0, 1), x = lerp(f[0], w[0], u), z = lerp(f[2], w[2], u), q = shank(k, x, z, y), g = 0.006 + 0.004 * v; rows.push({ y, x, z, r: [Math.max(q[0], 0.024) + g, q[1] + g, q[2] + g], on: k.skel.skin({ [side + bone]: 1 - smoothstep(0.1, 0.7, u), [side + up]: smoothstep(0.1, 0.7, u) }) }); }
        const draw = (ch: string, list: typeof rows, grow: number, sign = 1) => {
          const P = new Float32Array(list.length * cols * 3), H = new Float32Array(P.length);
          list.forEach((q, i) => { for (let j = 0; j < cols; j++) { const a = (j / cols) * TAU, c = Math.cos(a), e = Math.sin(a), o = (i * cols + j) * 3, X = c * (q.r[0] + grow), Z = e * ((e > 0 ? q.r[1] : q.r[2]) + grow); P.set([q.x + X, q.y, q.z + Z], o); H.set([c * sign, 0, e * sign], o); } });
          addGrid(k.sink(ch), list.length, cols, P, (i) => list[i].on, { closed: true, hint: H });
        };
        draw('rubber', rows.slice(2), 0);
        draw('sole', [rows[0], rows[1], rows[2], { ...rows[2], y: 0.0145, r: rows[2].r.map((v) => v * 0.97) as V3 }], 0.0022);
        const e = rows[rows.length - 1], ring = (y: number, g: number) => Array.from({ length: cols }, (_, j) => { const a = (j / cols) * TAU, z = Math.sin(a); return new Vector3(e.x + Math.cos(a) * (e.r[0] + g), y, e.z + z * ((z > 0 ? e.r[1] : e.r[2]) + g)); });
        sweep(k.sink('rubber'), ring(e.y, 0.001), 0.0048, e.on, { closed: true, cols: 7 });
        draw('lining', [{ ...e, y: e.y + 0.001 }, { ...rows[rows.length - 2] }], -0.0035, -1);
        void s;
      });
    },
  },
  {
    id: 'pig-tailbow', label: 'Tail bow', about: 'A ribbon tied at the root of the tail.', slot: 'tail', for: SWINE,
    channels: { ribbon: { kind: 'cloth', color: '#c9427a' } },
    build(k) {
      const a = k.need('tail'), on = k.on(a.bone), d = a.ahead.clone(), at = a.at.clone().addScaledVector(d, 0.012);
      hoop(k, 'ribbon', at, d, a.r * 1.05, a.r * 0.42, on);
      bow(k, 'ribbon', at.clone().add(new Vector3(0, -a.r * 1.5, -a.r * 0.2)), new Vector3(1, 0, 0), new Vector3(0, 0.12, -1), 0.058, on, 1.15, 0.75);
    },
  },
);
