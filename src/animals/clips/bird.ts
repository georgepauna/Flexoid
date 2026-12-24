import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { beakTo, birdOf, chestOf, headAt, neckLength, neckTo, QUILLS, TOES } from '../birds';
import { gaitTime, stride } from '../gait';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from '../pose';
import type { Skel } from '../skel';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { registerPlan } from './index';

/**
 * What every bird can do. A species has all of these in its own proportions and its own ways (`BirdWays` in birds.ts,
 * `Manner`, `gaits`), and puts its own in place of those it does another way. The words for a bird that `APose` has
 * not: `wings`, `fan` (the tail), `toes`, `over` (its weight over a foot), `darts` (a head that moves in jerks), `flight`,
 * `brood`; and from birds.ts `neckTo` and `beakTo`. A species' own clips go through `alive()`, so that what hangs on its
 * head shakes in them too.
 */
const DEG = Math.PI / 180, X = new Vector3(1, 0, 0);
const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, tailRun: 0, curl: 0, graze: 62, ...a.manner });

// ---- words ---------------------------------------------------------------------------------------------------------------------------------------
export interface Wings {
  /** How far the arm and the feathers are opened: 0 folded, 1 stretched. */
  spread?: number;
  /** How far the wing is lifted off the side, degrees: 0 as it lies there, 90 straight out, 170 up over the back. */
  raise?: number;
  /** The whole wing ahead (over 0) or back, degrees. */
  sweep?: number;
  /** The hand folded again on a wing that is spread (0 to 1), as on the way up. */
  fold?: number;
  /** The end of the wing bent up (over 0) or down against its root, degrees. */
  bend?: number;
  /** Its leading edge down, degrees. */
  pitch?: number;
}
/** Both wings, or one `side`. Said once a frame for a wing: it is the whole pose of it. */
export function wings(p: APose, _a: ClipContext | null, o: Wings, side?: 'L' | 'R'): APose {
  const { rest, ways } = birdOf(p.skel), { open } = ways, s = o.spread ?? 0, f = o.fold ?? 0, arm = s * (rest.arm - open.arm), fore = s * (1 - 0.4 * f) * (rest.fore - open.fore), hand = s * (1 - 0.7 * f) * (rest.hand - open.hand), quills = rest.quills.map((r, i) => s * (i > 2 ? 1 - 0.7 * f : 1) * (r - open.quills[i])), bend = o.bend ?? 0;
  for (const [name, g] of [['Left', 1], ['Right', -1]] as const) {
    if (side && side !== name[0]) continue;
    const t = (b: string, x: number, y = 0, z = 0) => p.turn(name + b, x, y * g, z * g);
    if (o.sweep) t('Arm', 0, -o.sweep);
    t('Arm', 0, 0, (o.raise ?? 0) + ways.droop * (1 - smoothstep(0, 30, o.raise ?? 0)));
    if (o.pitch) t('Arm', 0, -o.pitch);
    t('Arm', arm);
    // (a joint further out bends up about the line ahead of the whole wing, wherever its own bone points)
    const joint = (b: string, own: number, up: number, bent: number) => { if (bent) t(b, -up), t(b, 0, 0, bent), t(b, own); else t(b, own - up); };
    joint('Forearm', fore, arm, bend * 0.45);
    joint('Hand', hand, fore, bend * 0.55);
    QUILLS.forEach((b, i) => t(b, quills[i] - [arm, fore, hand, hand, hand][i]));
  }
  return p;
}
const spin = (p: APose, bone: string, axis: Vector3, deg: number): void => {
  if (!p.skel.has(bone) || !deg) return;
  let q = p.turns.get(bone);
  if (!q) p.turns.set(bone, (q = new Quaternion()));
  q.multiply(new Quaternion().setFromAxisAngle(axis, deg * DEG));
};
/** The tail's fan opened by so many degrees on each side, its roof laid flat (`flat` 0 to 1) as it opens. Over the tail's own `p.tail`. */
export function fan(p: APose, open: number, flat = 1): APose {
  const { fans, tent, joints } = birdOf(p.skel), t0 = joints.tail[0], t1 = joints.tail[1], l = Math.hypot(t1[0] - t0[0], t1[1] - t0[1]) || 1, axis = new Vector3(0, (t1[0] - t0[0]) / l, (t1[1] - t0[1]) / l), up = new Vector3(0, -axis.z, axis.y), k = clamp(open / 45, -0.4, 1) * flat;
  for (const [side, g] of [['Left', 1], ['Right', -1]] as const) for (let i = 1; i <= fans; i++) { spin(p, `${side}Fan${i}`, up, -open * g * (i / fans)); spin(p, `${side}Fan${i}`, axis, -tent * k * 0.8 * g); }
  return p;
}
/** The toes: closed about what it stands on (`grip`, degrees at each joint; under 0 lifted), folded together (`shut` 0 to 1). */
export function toes(p: APose, o: { grip?: number; shut?: number }, side?: 'L' | 'R'): APose {
  const all = birdOf(p.skel).joints.toes ?? { In: [0, -36], Mid: [0, -2], Out: [0, 34], Back: [0, 168] };
  for (const [name, g] of [['Left', 1], ['Right', -1]] as const) if (!side || side === name[0]) for (const t of TOES) {
    const d = all[t];
    if (!d) continue;
    const a = d[1] * DEG, across = new Vector3(Math.cos(a), 0, -Math.sin(a) * g);
    if (o.shut && Math.abs(d[1]) < 70) spin(p, `${name}Toe${t}`, new Vector3(0, 1, 0), -d[1] * g * o.shut);
    if (o.grip) spin(p, `${name}Toe${t}`, across, o.grip * 0.55), spin(p, `${name}Tip${t}`, across, o.grip);
  }
  return p;
}
/** After `stride`: the toes close as a foot is lifted and open before it comes down. */
export function tread(p: APose): APose {
  for (const l of p.skel.legs) { const c = clamp(p.legs[l.id].curl / 40, 0, 1.3); if (c > 0.01) toes(p, { grip: 26 * c, shut: 0.85 * Math.min(1, c) }, l.side > 0 ? 'L' : 'R'); }
  return p;
}
/** The toes left flat on the ground when the heel comes up off it. Every clip that goes through `alive` has it done. */
function level(p: APose): void {
  for (const l of p.skel.legs) { const g = p.legs[l.id], tip = g.tip * g.flat * (1 - g.free); if (tip > 0.5) for (const t of TOES) if (t !== 'Back' && p.skel.has(`LeftToe${t}`)) spin(p, `${l.side > 0 ? 'Left' : 'Right'}Toe${t}`, X, -tip); }
}
/** A leg off the ground set by where its bones point, `k` of the way: degrees from straight down (90 ahead, -90 back) of thigh, shin, foot and toes, however the trunk is tipped (say that, `p.up`, first). */
export function dangling(p: APose, id: 'L' | 'R' | '*', k: number, to: [number, number, number, number], splay = 0): APose {
  if (k <= 0) return p;
  const { leg: l } = birdOf(p.skel).joints, way = (a: [number, number], b: [number, number]) => Math.atan2(b[1] - a[1], -(b[0] - a[0])) / DEG, rest = [way(l.hip, l.knee), way(l.knee, l.hock), way(l.hock, l.ball), 90], turn = to.map((v, i) => v - p.up - rest[i]);
  return p.leg(id, { free: k, joints: turn.map((v, i) => v - (i ? turn[i - 1] : 0)), splay: splay * k });
}
/** Its weight over one foot (1 its left, -1 its right): all of it at 1, so that the other can be lifted. */
export function over(p: APose, a: ClipContext, side: number): APose {
  p.x += (0.86 * side * Math.abs(p.skel.j('LeftToe')[0])) / a.L;
  p.roll -= 3 * side;
  return p;
}
/** A value that moves in jerks and holds still in between: at each time quickly (within `quick` seconds) to the next. How a bird moves its head. */
export function darts(t: number, k: [number, number][], quick = 0.1): number {
  let v = k[0][1];
  for (let i = 1; i < k.length; i++) v = lerp(v, k[i][1], smoothstep(k[i][0], k[i][0] + quick, t));
  return v;
}
/** As it stands about: the neck, the head, the tail and the wings as this one has them. */
export function carried(p: APose, a: ClipContext, run = 0): void {
  const m = M(a);
  p.neck({ up: m.neck }).head({ up: m.head }).tail({ up: lerp(m.tail, m.tailRun, run), curl: m.curl });
}
/** The neck stretched out from the breast: `up` degrees over level, `reach` how much of its length (0.92), the head kept level or looking `look`. */
export function reach(p: APose, a: ClipContext, up: number, much: number, k = 1, look: { up?: number; left?: number; tilt?: number } = {}): void {
  const s = p.skel, c = chestOf(p, a.L), root = s.at[s.index[s.roles.neck[0] ?? 'Head']].clone().sub(s.at[s.index.Chest]).applyQuaternion(c.q).add(c.at), N = neckLength(s) * much;
  neckTo(p, a.L, root.add(new Vector3(0, Math.sin(up * DEG) * N, Math.cos(up * DEG) * N)), look, k);
}
/** One beat of the wings at `u` (0 to 1): down slowly and spread, up quickly with the hand folded, the tips always late. Lifted `mid` degrees in its middle (90 is level). */
export function beat(u: number, o: { up: number; down: number; fold: number }, much = 1, mid = 90): Wings {
  const v = u - Math.floor(u), d = 0.56, dn = v < d, f = dn ? v / d : (v - d) / (1 - d), e = 0.5 - 0.5 * Math.cos(Math.PI * f), h = dn ? 1 - e : e;
  return { raise: mid + much * lerp(-o.down, o.up, h), fold: dn ? 0 : o.fold * Math.sin(Math.PI * Math.pow(f, 0.8)), bend: much * (dn ? 14 * Math.sin(Math.PI * f) : -34 * Math.sin(Math.PI * f)), sweep: much * (dn ? lerp(-6, 13, e) : lerp(13, -6, e)), pitch: dn ? 9 * Math.sin(Math.PI * f) : -12 * Math.sin(Math.PI * f) };
}
/** In the air, `k` of the way there from standing: the trunk level, the legs up or behind, the neck out, the tail open. The wings are said apart. `up` tips it, `bank` leans it over to its left. */
export function flight(p: APose, a: ClipContext, k: number, o: { up?: number; bank?: number; fan?: number; legs?: number } = {}): void {
  const { slope, ways } = birdOf(p.skel);
  p.up += (4 - slope * 0.92 + (o.up ?? 0)) * k;
  p.roll -= (o.bank ?? 0) * k;
  const legs = (o.legs ?? 1) * k;
  if (ways.legs === 'up') dangling(p, '*', legs, [72, -64, 66, 40], 4), toes(p, { grip: 42 * legs, shut: 0.7 * legs });
  else dangling(p, '*', legs, [16, -74, -88, -84], -3), toes(p, { grip: 10 * legs, shut: 0.9 * legs });
  p.tail({ up: -(M(a).tail + 8) * k + clamp(-(o.up ?? 0) * 0.4, -10, 10) * k });
  const t = birdOf(p.skel).joints.tail, rise = Math.atan2(t[1][0] - t[0][0], -(t[1][1] - t[0][1])) / DEG;
  p.tail({ up: -clamp(rise + slope * 0.5, -20, 60) * 0.8 * k });
  fan(p, (o.fan ?? ways.fan) * k);
}
const neckOut = (p: APose, a: ClipContext, k: number, look: { up?: number; left?: number; tilt?: number } = {}): void => { const n = birdOf(p.skel).ways.neck; reach(p, a, lerp(62, 16, n), lerp(0.5, 0.92, n), k, look); };
/** Down on its feet with its breast on the ground, `k` of the way, the neck drawn in: brooding. */
export function brood(p: APose, a: ClipContext, k: number, neck = 1): void {
  const e = smoothstep(0, 1, k);
  p.lie = e;
  // (the knees of a long-legged one need room under it)
  p.sink = -0.26 * Math.max(0, a.L - 0.48) * e;
  p.up -= birdOf(p.skel).slope * 0.55 * e;
  p.leg('*', { lay: e, ahead: 0.12 * e, out: 0.02 * e, splay: 10 * e });
  const at = headAt(p, { up: -0.2, ahead: -0.1 }).add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L));
  if (neck > 0) neckTo(p, a.L, at, {}, e * neck);
}
/** The head laid back and put under the feathers of its left wing, `k` of the way. */
export function tuck(p: APose, a: ClipContext, k: number): void {
  if (k <= 0) return;
  const s = p.skel, c = chestOf(p, a.L), el = s.j('LeftForearm'), sh = s.j('LeftArm'), N = neckLength(s), to = new Vector3(lerp(sh[0], el[0], 0.5) * 0.72, Math.max(sh[1], el[1]) + 0.1 * N, lerp(sh[2], el[2], 0.25)).sub(s.at[s.index.Chest]).applyQuaternion(c.q).add(c.at);
  // (round by its left, and up on the way: not through its own neck)
  const mid = headAt(p, { up: -0.05, ahead: -0.25, left: 0.42 }).add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)), e = smoothstep(0, 1, k);
  neckTo(p, a.L, e < 0.5 ? headAt(p).lerp(mid, e * 2) : mid.lerp(to, e * 2 - 1), { left: 158 * e, up: -16 * e, tilt: -10 * e, arch: -e }, Math.min(1, k * 4));
}
/** The feathers shaken into place after the wings are shut: a shrug of the wings and a wag of the tail, dying out from `t` = 0 on. */
export function settle(p: APose, t: number): Wings {
  const r = ring(t, 5.5, 0.6);
  p.tail({ left: 11 * ring(t - 0.05, 6.5, 0.7) });
  p.roll += 1.5 * r;
  return { raise: t > 0 && t < 0.9 ? 9 * Math.abs(r) : 0, spread: 0.04 * Math.abs(r) };
}

// ---- what hangs on it shakes ---------------------------------------------------------------------------------------------------------------------
const HEADS = new WeakMap<Skel, Map<AnimalClip, Float64Array>>(), SAMPLES = 72;
/** Clips in which the bones a species has said are loose (`dangle` in birds.ts) swing on after the head. Every clip of the plan is; a species puts its own through it. */
export function alive<T extends AnimalClip | null>(clips: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [name, c] of Object.entries(clips)) {
    if (!c || name === 'Stand') { out[name] = c; continue; }
    const go = (p: APose, u: number, a: ClipContext) => c.fn(p, u * a.length, typeof c.length === 'string' && c.strides ? (u * c.strides) % 1 : u, a);
    const heads = (s: Skel, a: ClipContext): Float64Array => {
      let all = HEADS.get(s);
      if (!all) HEADS.set(s, (all = new Map()));
      let h = all.get(c);
      if (h) return h;
      all.set(c, (h = new Float64Array((SAMPLES + 1) * 5)));
      const f = new Vector3(), up = new Vector3(), long = neckLength(s) || 0.1;
      for (let i = 0; i <= SAMPLES; i++) {
        const p = new APose(s);
        go(p, i / SAMPLES, a);
        const { q, at } = chestOf(p, a.L);
        let from = 'Chest';
        for (const b of [...s.roles.neck, 'Head']) { at.add(f.copy(s.at[s.index[b]]).sub(s.at[s.index[from]]).applyQuaternion(q)); const t = p.turns.get(b); if (t) q.multiply(t); from = b; }
        f.set(0, 0, 1).applyQuaternion(q);
        up.set(1, 0, 0).applyQuaternion(q);
        h.set([Math.asin(clamp(f.y, -1, 1)) / DEG, Math.atan2(f.x, f.z) / DEG, Math.asin(clamp(up.y, -1, 1)) / DEG, (at.z / long) * 55, (at.x / long) * 55], i * 5);
      }
      return h;
    };
    out[name] = { ...c, fn: (p, t, u, a) => {
      c.fn(p, t, u, a);
      level(p);
      const { loose } = birdOf(p.skel), names = Object.keys(loose);
      if (!names.length) return;
      const h = heads(p.skel, a), long = typeof c.length === 'number' ? c.length : gaitTime(a.gaits[c.length], a.leg) * (c.strides ?? 1), at = clamp(t / a.length, 0, 1), get = (v: number, k: number) => { const x = (c.loop ? v - Math.floor(v) : clamp(v, 0, 1)) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(x)); return lerp(h[i * 5 + k], h[(i + 1) * 5 + k], x - i); };
      // where the head was, felt through a spring
      const lag = [0, 0, 0, 0, 0];
      let sum = 0;
      for (let i = 1; i <= 14; i++) { const s = i * 0.03, g = Math.exp(-s / 0.13) * Math.sin(TAU * 3.1 * s); sum += g; for (let k = 0; k < 5; k++) { let d = get(at - s / long, k) - get(at, k); if (k === 1) d -= 360 * Math.round(d / 360); lag[k] += g * d; } }
      const [up, left, tilt, z, x] = lag.map((v) => clamp(v / (sum || 1), -38, 38));
      for (const n of names) { const w = loose[n], m = Math.abs(w), s = Math.sign(w); for (const b of p.skel.has(n) ? [n] : ['Left' + n, 'Right' + n]) p.turn(b, clamp((-up * 0.6 + z * s) * m, -42, 42), 0, clamp((-(left * 0.6 + x) * s + tilt * 0.5) * m, -42, 42)); }
    } };
  }
  return out;
}

// ---- the clips -------------------------------------------------------------------------------------------------------------------------------------
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** On the way: the head is held where it is over the ground while the body goes on under it, and then thrust ahead, twice a stride. */
function bob(p: APose, a: ClipContext, u: number, step: number, k = 1): void {
  const { bob: much } = birdOf(p.skel).ways, N = neckLength(p.skel), A = Math.min((step * a.L) / 2, (p.skel.roles.neck.length > 2 ? 0.8 : 0.5) * N) * much * k, h = (u * 2 + 0.62) % 1, f = 0.56, v = h < f ? 0 : (h - f) / (1 - f), m = (-1 / f) * (1 - f), z = h < f ? 0.5 - h / f : (2 * v ** 3 - 3 * v * v + 1) * -0.5 + (v ** 3 - 2 * v * v + v) * m + (-2 * v ** 3 + 3 * v * v) * 0.5 + (v ** 3 - v * v) * m;
  const n = M(a).neck, to = headAt(p, { up: -0.03 - 0.03 * wave(v * 0.5) + 0.004 * n, ahead: (A * z) / N - 0.004 * n });
  neckTo(p, a.L, to.add(new Vector3(0, p.y * a.L * 0.25, 0)), { up: M(a).head - 3 * wave(v * 0.5) });
}
function walk(p: APose, a: ClipContext, u: number, g = a.gaits.walk, o: Parameters<typeof stride>[3] = {}): void {
  const { waddle } = birdOf(p.skel).ways, w = waddle - 1, tame = clamp(Math.sqrt(a.leg / 0.1), 0.5, 1);
  // (the legs of a chick go so fast that they cannot bend as far as a hen's)
  stride(p, { ...g, curl: (g.curl ?? 0) * tame, tip: (g.tip ?? 0) * tame, roll: (g.roll ?? 0) * waddle, sway: (g.sway ?? 0) * (1 + 0.9 * waddle), bend: (g.bend ?? 0) * 0.5 }, u, o);
  p.turn(p.skel.names[0], 0, 3 * waddle * wave(u + 0.25));
  p.tail({ up: 3 * wave(u * 2 + 0.1), left: 5 * (1 + 0.6 * w) * wave(u + 0.1) });
  tread(p);
}
function turning(p: APose, a: ClipContext, u: number, way: 1 | -1): void {
  carried(p, a);
  walk(p, a, u, a.gaits.walk, { much: 0.5, turn: way });
  // (the head is there first, in two jerks)
  const l = way * (24 + 14 * wave(u * 2));
  neckTo(p, a.L, headAt(p, { left: 0.12 * way }), { left: l, up: M(a).head });
}
/** Dead on its side, `k` of the way over (to its right). */
export function felled(p: APose, a: ClipContext, k: number): void {
  p.roll += 84 * k;
  p.lie = smoothstep(0.3, 1, k);
  p.sink = 0.03;
  const f = smoothstep(0.1, 0.8, k);
  dangling(p, 'L', f, [52, -6, 30, 62], 8);
  // (the one it falls on is drawn in at once, or it would go into the ground)
  p.leg('R', { up: 0.6 * smoothstep(0, 0.25, k), flat: 1 - smoothstep(0.1, 0.4, k) });
  dangling(p, 'R', smoothstep(0.06, 0.5, k), [74, -40, 60, 96], 0);
  toes(p, { grip: 34 * f }, 'L');
  toes(p, { grip: 44 * smoothstep(0.25, 0.7, k), shut: 0.6 * smoothstep(0, 0.3, k) }, 'R');
  p.neck({ tilt: -34 * f, up: -26 * f }).head({ tilt: -14 * f, up: -8 * f });
  p.tail({ up: -(M(a).tail + 8) * f });
  p.jaw(14 * f);
}
/** The nibble of a beak going through feathers. */
const nibble = (p: APose, t: number, k: number): void => void p.jaw((5 + 5 * wave(t * 7)) * k).head({ up: 2.5 * wave(t * 7 + 0.3) * k, left: 2 * wave(t * 3.5) * k });

const PLAIN: Record<string, AnimalClip> = {
  Stand: clip('Stand as modelled', 'stand', 1, true, () => {}),
  Idle: clip('Stand', 'stand', 7, true, (p, t, u, a) => {
    carried(p, a);
    // the weight on one leg, then on the other, and a foot drawn up for a moment as if it were cold
    const side = keys(t, [[0, 0.3], [1.6, 0.35], [2.5, 1], [4.4, 1], [5.3, -0.35], [6.3, -0.2], [7, 0.3]]), lift = hold(t, 2.55, 3, 3.9, 4.35);
    over(p, a, side);
    p.breathe(u * 3, 0.8);
    p.leg('R', { up: 0.24 * lift, ahead: 0.06 * lift, flat: 1 - lift, curl: 30 * lift });
    toes(p, { grip: 34 * lift, shut: 0.7 * lift }, 'R');
    const left = darts(t, [[0, 0], [0.5, 16], [1.35, 27], [2.1, -8], [3.3, -30], [4.6, -12], [5.6, 4], [6.6, 0]]), up = darts(t, [[0, 0], [0.5, 4], [2.1, -5], [3.3, 6], [5.6, 0]]), tilt = darts(t, [[0, 0], [1.35, 12], [2.1, 0], [3.32, -14], [4.6, 0]]);
    p.neck({ left: left * 0.5, up }).head({ left: left * 0.5, tilt, up: -up * 0.6 });
    p.tail({ up: 2.5 * wave(u * 2) + 7 * hold(t, 4.7, 4.78, 4.8, 5), left: 7 * ring(t - 4.8, 5, 0.5) });
    wings(p, a, { raise: 7 * hold(t, 5.7, 5.8, 5.85, 6.05) });
    p.blink(blinks(t, 0.55, 2.15, 3.35, 5.65));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    carried(p, a);
    const left = darts(t, [[0, 0], [0.4, 34], [1.0, 58], [1.9, 46], [2.6, -14], [3.2, -52], [4.1, -66], [4.9, -30], [5.7, 12], [6.5, 0]]), up = darts(t, [[0, 0], [0.4, 8], [1.9, 2], [2.6, 10], [4.1, -4], [5.7, 12], [6.5, 0]]), tilt = darts(t, [[0, 0], [1, 16], [1.9, -6], [3.2, -18], [4.9, 4], [6.5, 0]]);
    over(p, a, -left / 90);
    p.spine({ left: left * 0.1 });
    p.breathe(u * 3, 0.7);
    neckTo(p, a.L, headAt(p, { up: 0.07 + up * 0.008, left: left * 0.0022 }), { left, up: up * 0.6 + M(a).head, tilt });
    p.tail({ up: 3 * wave(u * 2), left: -left * 0.08 });
    p.blink(blinks(t, 0.42, 1.02, 2.62, 4.12, 5.72));
  }),
  Alert: clip('Prick itself up', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.up += 7;
    p.y += 0.05;
    const left = darts(t, [[0, 0], [0.9, 18], [1.7, -16], [2.9, -4], [3.5, 0]], 0.07), tilt = darts(t, [[0, 0], [0.9, -5], [1.7, 8], [2.9, 0]], 0.07);
    neckTo(p, a.L, headAt(p, { up: 0.2, ahead: -0.04, left: left * 0.002 }), { left, tilt, up: M(a).head });
    p.tail({ up: 12 });
    wings(p, a, { raise: 4 });
    p.breathe(u * 4, 0.5);
    p.blink(blinks(t, 1.72));
  }),

  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.3);
    walk(p, a, u);
    bob(p, a, u, a.gaits.walk.stride);
  }),
  Run: clip('Run', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.up -= 9;
    // (low, so that a leg is never at its full stretch, where it would snap)
    walk(p, a, u, { ...a.gaits.trot, carry: (a.gaits.trot.carry ?? 0) - 0.09 });
    p.neck({ up: -10 });
    neckTo(p, a.L, headAt(p, { up: -0.12, ahead: 0.34 }).add(new Vector3(0, p.y * a.L * 0.4, 0.012 * wave(u * 2))), { up: M(a).head + 3 * wave(u * 2 + 0.2) });
    wings(p, a, { raise: 17 + 8 * wave(u * 2 + 0.15), spread: 0.16 + 0.05 * wave(u * 2) });
    p.tail({ up: 4 + 5 * wave(u * 2 + 0.3) });
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    p.up += 4;
    walk(p, a, 1 - u, { ...a.gaits.walk, bob: { much: 0.01, times: 2, at: 0 } }, { much: 0.55 });
    neckTo(p, a.L, headAt(p, { up: 0.05, ahead: -0.05 + 0.05 * wave(u * 2) }), { up: M(a).head });
  }, { speed: -0.55 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => turning(p, a, u, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => turning(p, a, u, -1)),
  Sneak: clip('Stalk', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    p.up -= 6;
    walk(p, a, u, { ...a.gaits.stalk, carry: -0.12, roll: 1.5, lift: 0.25 });
    // (a foot is held in the air before it is put down, and the head goes ahead as slowly)
    neckTo(p, a.L, headAt(p, { up: -0.3, ahead: 0.3 + 0.08 * wave(u * 2) }), { up: M(a).head - 6 });
    p.tail({ up: -8 });
  }),
  Hop: clip('Hop', 'move', 'bound', true, (p, _t, u, a) => {
    carried(p, a, 0.3);
    const g = a.gaits.bound, air = hold(u, g.down * 0.7, g.down + 0.14, 0.78, 0.95);
    stride(p, { ...g, beats: { L: 0, R: 0 }, arch: undefined, pitch: { much: 7, at: 0.2 }, bob: undefined, roll: 0, bend: 0, nod: undefined, curl: 34, tip: 22 }, u);
    tread(p);
    // down on both feet, and up between them as a thing thrown up is
    const v = clamp((u - g.down) / (1 - g.down), 0, 1);
    p.y += -0.13 * Math.cos((TAU * (u - g.down * 0.5)) / (2 * g.down)) * (u < g.down ? 1 : 0) + 4 * v * (1 - v) * 0.26;
    p.leg('*', { up: Math.max(p.legs.L.up, 4 * v * (1 - v) * 0.38) });
    neckTo(p, a.L, headAt(p, { up: -0.05, ahead: 0.07 }).add(new Vector3(0, p.y * a.L * (p.skel.roles.neck.length > 2 ? 0.6 : 0.92), 0)), { up: M(a).head });
    p.tail({ up: 9 * wave(u + 0.15) });
    wings(p, a, { raise: 5 * air });
  }),
  Jump: clip('Jump', 'move', 1.2, false, (p, t, _u, a) => {
    carried(p, a);
    const { beat: b } = birdOf(p.skel).ways, crouch = hold(t, 0, 0.26, 0.3, 0.4), land = hold(t, 0.84, 0.94, 0.98, 1.2), air = hold(t, 0.36, 0.44, 0.76, 0.88), v = clamp((t - 0.38) / 0.48, 0, 1), rise = 4 * v * (1 - v) * 0.8;
    p.y += rise - 0.3 * crouch - 0.26 * land;
    p.up += -13 * crouch + 9 * hold(t, 0.36, 0.44, 0.5, 0.64) + 5 * hold(t, 0.66, 0.8, 0.84, 0.95);
    p.leg('*', { up: rise + 0.16 * hold(t, 0.46, 0.6, 0.64, 0.8), ahead: 0.14 * hold(t, 0.6, 0.78, 0.82, 0.95) - 0.12 * hold(t, 0.34, 0.42, 0.44, 0.56), flat: 1 - air, curl: 40 * hold(t, 0.42, 0.52, 0.62, 0.76), tip: 30 * hold(t, 0.3, 0.38, 0.38, 0.44) });
    tread(p);
    const w = hold(t, 0.12, 0.34, 0.9, 1.05), f = beat(clamp((t - 0.3) * 4.4, 0, 2.6), b, 0.8);
    wings(p, a, { ...f, spread: w, raise: f.raise! * w });
    fan(p, 34 * w);
    neckTo(p, a.L, headAt(p, { up: 0.1 * air - 0.14 * crouch - 0.1 * land, ahead: 0.1 * crouch }).add(new Vector3(0, p.y * a.L * 0.8, 0)), { up: M(a).head });
  }, { marks: { leap: 0.38, land: 0.86 } }),

  // ---- food
  Peck: clip('Peck', 'eat', 1.7, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.32, 1], [1.2, 1], [1.55, 0]]), jab = hold(t, 0.24, 0.32, 0.34, 0.44) + hold(t, 0.56, 0.62, 0.64, 0.74) + hold(t, 0.8, 0.86, 0.88, 1);
    beakTo(p, a.L, k, 0.2 - 0.19 * jab, M(a).graze + 8 * jab);
    p.jaw(14 * hold(t, 0.2, 0.28, 0.31, 0.36) + 12 * hold(t, 0.52, 0.58, 0.61, 0.66) + 12 * hold(t, 0.76, 0.82, 0.85, 0.9) + 8 * wave(t * 5) * hold(t, 1.2, 1.3, 1.5, 1.6));
    p.tail({ up: 10 * k });
    p.blink(blinks(t, 0.32, 0.62, 0.86));
  }, { into: 'Idle', marks: { peck: 0.33 } }),
  EatStart: clip('Head down to eat', 'eat', 0.6, false, (p, t, _u, a) => (carried(p, a), void beakTo(p, a.L, ramp(t, 0, 0.6), 0.16, M(a).graze), void p.tail({ up: 10 * ramp(t, 0, 0.6) })), { into: 'Eat' }),
  Eat: clip('Eat off the ground', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    const jabs = [0.35, 0.8, 1.1, 2.2, 2.55, 3.4], jab = jabs.reduce((s, b) => s + hold(t, b - 0.09, b, b + 0.03, b + 0.16), 0), left = darts(t, [[0, 0], [0.55, 0.1], [1.35, -0.14], [2.3, -0.04], [2.9, 0.08], [3.7, 0]]), look = darts(t, [[0, 0], [0.5, 9], [1.35, -14], [1.8, 10], [2.9, 7], [3.7, 0]]), up = hold(t, 1.35, 1.5, 1.85, 2.05);
    over(p, a, 0.3 * wave(u));
    beakTo(p, a.L, 1, 0.16 - 0.15 * jab + 0.32 * up, M(a).graze + 6 * jab - 22 * up, { left, look });
    p.jaw(jabs.reduce((s, b) => s + 15 * hold(t, b - 0.1, b - 0.03, b, b + 0.04), 0) + (6 + 6 * wave(t * 6)) * up);
    p.tail({ up: 10 + 3 * jab, left: 4 * wave(u * 2) });
    p.blink(blinks(t, 0.35, 1.1, 2.2, 3.4));
  }, { marks: { peck: 0.35 } }),
  EatEnd: clip('Head up again', 'eat', 0.7, false, (p, t, _u, a) => (carried(p, a), void beakTo(p, a.L, 1 - ramp(t, 0, 0.6), 0.16, M(a).graze), void p.tail({ up: 10 * (1 - ramp(t, 0, 0.6)) }), void p.jaw((5 + 5 * wave(t * 6)) * hold(t, 0.1, 0.2, 0.5, 0.65))), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    // the beak dipped and filled, and the head put back to let it run down
    const k = keys(t, [[0, 0], [0.6, 1], [1.15, 1], [1.7, 0], [4, 0]]), back = hold(t, 1.35, 1.95, 2.9, 3.5);
    beakTo(p, a.L, k, 0.015, M(a).graze - 14);
    if (back > 0) neckTo(p, a.L, headAt(p, { up: 0.12, ahead: -0.06 }), { up: 46 }, back);
    p.jaw(9 * hold(t, 0.45, 0.6, 1, 1.15) + (3.5 + 3.5 * wave(t * 5)) * back);
    p.up += 3 * back;
    p.breathe(u * 2, 0.5);
    p.tail({ up: 9 * k - 4 * back });
    p.blink(Math.max(0.55 * back, blinks(t, 0.7, 3.6)));
  }, { marks: { dip: 0.65 } }),
  Preen: clip('Preen', 'feel', 7, true, (p, t, u, a) => {
    carried(p, a);
    const s = p.skel, N = neckLength(s), w = s.j('LeftHand'), e = s.j('LeftForearm'), c = s.j('Chest');
    // the breast; then under the lifted wing, from its bend back along the feathers; then the other shoulder
    const breast = hold(t, 0.2, 0.7, 1.7, 2.1), wing = hold(t, 2.1, 2.7, 4.5, 5), other = hold(t, 5, 5.4, 6.3, 6.8), run = lerp(0, 1, (t - 2.7) / 1.8);
    p.breathe(u * 3, 0.7);
    over(p, a, -0.45 * wing + 0.4 * other);
    if (breast > 0) neckTo(p, a.L, new Vector3(0.12 * N, lerp(c[1], s.at[s.index.Head].y, 0.55), s.at[s.index.Head].z + 0.05 * N), { up: -92, left: 10 }, breast);
    if (wing > 0) neckTo(p, a.L, new Vector3(w[0] + 0.32 * N, lerp(w[1], e[1], 0.7) + 0.42 * N + 0.02 * wave(t * 2), lerp(w[2], e[2], 0.15 + 0.5 * clamp(run, 0, 1)) + 0.16 * N), { left: 146, up: -46, tilt: -8 }, wing);
    if (other > 0) neckTo(p, a.L, new Vector3(-0.5 * N, lerp(c[1], s.at[s.index.Head].y, 0.72), c[2] + 0.35 * N), { left: -108, up: -52 }, other);
    nibble(p, t, Math.max(breast, wing, other));
    wings(p, a, { raise: 26 * wing, spread: 0.12 * wing }, 'L');
    wings(p, a, { raise: 8 * other }, 'R');
    p.tail({ left: -10 * wing + 6 * other, up: -4 * wing });
    p.blink(Math.max(0.5 * Math.max(breast, wing, other), blinks(t, 2.1, 5, 6.5)));
  }),

  // ---- voice and feelings
  Call: clip('Call', 'voice', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.1, 0.35, 1.35, 1.65), n = hold(t, 0.32, 0.4, 0.55, 0.66) + hold(t, 0.8, 0.88, 1.12, 1.28);
    p.up += 5 * k;
    neckTo(p, a.L, headAt(p, { up: 0.12 * k, ahead: 0.1 * k + 0.08 * n }), { up: M(a).head + 12 * k + 8 * n });
    p.jaw(26 * n + 2 * n * wave(t * 12));
    p.spine({ arch: 4 * hold(t, 0.1, 0.3, 0.32, 0.42) - 5 * n });
    p.tail({ up: 4 * k - 8 * n });
    wings(p, a, { raise: 5 * n });
    p.blink(0.35 * n);
  }, { into: 'Idle', marks: { call: 0.34 } }),
  Happy: clip('Happy', 'feel', 1.6, true, (p, t, u, a) => {
    carried(p, a);
    // from one foot to the other, with its wings fluttering
    const s = wave(u), l = Math.max(0, wave(u - 0.08)), r = Math.max(0, -wave(u - 0.08));
    over(p, a, -0.75 * s);
    p.y += 0.05 * Math.abs(s) - 0.05;
    p.leg('L', { up: 0.26 * l, flat: 1 - l, curl: 36 * l }).leg('R', { up: 0.26 * r, flat: 1 - r, curl: 36 * r });
    tread(p);
    p.up += 6 + 4 * wave(u * 2);
    neckTo(p, a.L, headAt(p, { up: 0.1 + 0.06 * wave(u * 2 + 0.1), left: 0.12 * s }), { tilt: 16 * s, up: 8 + 5 * wave(u * 2 + 0.2) });
    wings(p, a, { raise: 34 + 17 * wave(t * 5), spread: 0.34, bend: 8 * wave(t * 5 - 0.2) });
    p.tail({ up: 9, left: 14 * wave(u * 2 + 0.2) });
    fan(p, 16);
    p.jaw(8 + 6 * wave(u * 4));
    p.blink(0.3);
  }),
  Scared: clip('Cower', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.42;
    p.up -= 7;
    p.leg('*', { out: 0.06 });
    p.x += 0.006 * wave(t * 12.5);
    const left = darts(t, [[0, -14], [0.5, 16], [1.1, -20], [1.7, 10], [2.2, -14]], 0.07);
    neckTo(p, a.L, headAt(p, { up: -0.34, ahead: -0.1, left: 0.02 * wave(t * 12.5) }).add(new Vector3(0, p.y * a.L * 0.8, 0)), { left, up: 6, tilt: left * 0.3 });
    wings(p, a, { raise: 13 + 2 * wave(t * 12.5), spread: 0.08 });
    p.tail({ up: -16, left: 2 * wave(t * 12.5) });
    fan(p, -8);
    p.breathe(u * 6, 1.3);
    p.blink(0.05 + blinks(t, 0.52, 1.72));
  }),
  FlapStand: clip('Stand up and flap', 'feel', 2.5, false, (p, t, _u, a) => {
    carried(p, a);
    const { ways: { beat: b }, slope } = birdOf(p.skel), k = hold(t, 0.12, 0.42, 1.55, 1.9), dip = hold(t, 0, 0.16, 0.18, 0.36), n = Math.max(0, t - 0.32) * b.rate;
    p.y += -0.12 * dip + 0.12 * k + 0.02 * k * wave(n);
    p.up += (26 - Math.min(20, slope * 0.4)) * k - 6 * dip;
    p.leg('*', { tip: 24 * k });
    neckTo(p, a.L, headAt(p, { up: 0.12 * k, ahead: 0.05 * k }).add(new Vector3(0, p.y * a.L * 0.5, 0)), { up: M(a).head + 6 * k });
    const f = beat(n, b, 0.85, 88), s = settle(p, t - 1.85);
    wings(p, a, { ...f, raise: f.raise! * k + s.raise!, spread: 0.92 * k + s.spread!, fold: f.fold });
    fan(p, 26 * k);
    p.blink(blinks(t, 1.9));
  }, { into: 'Idle' }),
  ShakeOff: clip('Shake its feathers', 'feel', 1.7, false, (p, t, _u, a) => {
    carried(p, a);
    const f = (d: number) => hold(t, 0.15 + d, 0.35 + d, 0.85 + d, 1.15 + d) * wave(t * 6.5 - d * 2.4), k = hold(t, 0, 0.25, 1, 1.45);
    p.leg('*', { out: 0.05 * k });
    p.y -= 0.08 * k;
    p.up -= 6 * k;
    p.roll += 7 * f(0.12);
    p.neck({ up: -14 * k, tilt: 20 * f(0.04) }).head({ tilt: 24 * f(0), left: 12 * f(0.03) });
    wings(p, a, { raise: 17 * k + 9 * f(0.15), spread: 0.09 * k }, 'L');
    wings(p, a, { raise: 17 * k - 9 * f(0.15), spread: 0.09 * k }, 'R');
    p.tail({ left: 24 * f(0.3), up: 6 * k });
    fan(p, 18 * k);
    p.blink(hold(t, 0.1, 0.2, 0.95, 1.1));
  }, { into: 'Idle' }),
  Stretch: clip('Stretch a wing and a leg', 'feel', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    // the wing and the leg of one side out behind; then both wings bent up over the back
    const k = hold(t, 0.15, 0.9, 1.4, 1.9), up = hold(t, 1.9, 2.4, 2.7, 3.15);
    over(p, a, -0.92 * Math.min(1, 1.3 * k));
    p.up -= 9 * k - 5 * up;
    p.y += 0.05 * up + 0.03 * k;
    const lift = smoothstep(0, 0.4, k);
    const back = smoothstep(0.3, 1, k);
    p.leg('L', { up: 0.5 * lift, flat: 1 - lift, curl: 50 * lift });
    dangling(p, 'L', back, [-30, -62, -58, -70], 6);
    // (the toes shut as they pass over the ground, and spread when they are out behind)
    toes(p, { grip: 200 * back * (1 - back) - 8 * back, shut: 3.4 * back * (1 - back) }, 'L');
    wings(p, a, { spread: 0.95 * k + 0.4 * up, raise: 26 * k + 124 * up, sweep: -34 * k, bend: -14 * k, fold: 0.6 * up }, 'L');
    wings(p, a, { spread: 0.4 * up, raise: 124 * up, fold: 0.6 * up }, 'R');
    p.tail({ left: 16 * k, up: -6 * k });
    fan(p, 30 * k);
    neckTo(p, a.L, headAt(p, { up: -0.1 * k - 0.1 * up, ahead: 0.16 * k + 0.3 * up, left: -0.14 * k }), { up: M(a).head, left: 4 * k });
    p.blink(hold(t, 0.6, 1, 1.4, 1.7));
  }, { into: 'Idle' }),

  // ---- rest
  SitDown: clip('Settle down', 'rest', 1.6, false, (p, t, _u, a) => {
    carried(p, a);
    p.up += 5 * hold(t, 0.1, 0.4, 0.5, 1);
    brood(p, a, keys(t, [[0, 0], [0.18, 0.02], [0.95, 1], [1.6, 1]]));
    // (a shuffle, to get what is under it where it should be)
    p.roll += 4 * hold(t, 0.95, 1.05, 1.3, 1.6) * wave(t * 3.4);
    p.tail({ left: 8 * hold(t, 0.95, 1.05, 1.3, 1.6) * wave(t * 3.4 - 0.2) });
    wings(p, a, { raise: 9 * hold(t, 0.4, 0.8, 1.1, 1.5) });
    p.blink(blinks(t, 1));
  }, { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    brood(p, a, 1);
    p.breathe(u * 3, 1.2);
    const left = darts(t, [[0, 0], [0.8, 22], [2, 30], [3, -18], [4.4, -6], [5.4, 0]]), tilt = darts(t, [[0, 0], [2, 12], [3, -8], [4.4, 0]]);
    p.neck({ left: left * 0.5 }).head({ left: left * 0.5, tilt });
    p.roll += 1.6 * hold(t, 3.5, 3.6, 3.9, 4.1) * wave(t * 4);
    wings(p, a, { raise: 4 + wave(u * 3) + 5 * hold(t, 3.5, 3.65, 3.8, 4.1) });
    p.tail({ up: 1.5 * wave(u * 3) });
    p.blink(Math.max(blinks(t, 0.82, 3.02, 5.42), 0.8 * hold(t, 4.5, 4.75, 5, 5.3)));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 1.1, false, (p, t, _u, a) => {
    carried(p, a);
    p.up -= 9 * hold(t, 0, 0.3, 0.4, 0.85);
    brood(p, a, 1 - ramp(t, 0.12, 0.85));
    p.tail({ left: 9 * ring(t - 0.8, 5, 0.5) });
    wings(p, a, { raise: 8 * hold(t, 0.1, 0.35, 0.5, 0.95) });
  }, { into: 'Idle' }),
  FallAsleep: clip('Put its head under its wing', 'rest', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    // it nods, starts, and gives in
    const nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.2, 2.5);
    brood(p, a, 1, 1 - smoothstep(0, 0.15, k));
    p.neck({ up: -14 * nod }).head({ up: -10 * nod });
    tuck(p, a, k);
    wings(p, a, { raise: 4 + 12 * hold(t, 1.7, 2.2, 2.35, 2.7) }, 'L');
    wings(p, a, { raise: 4 }, 'R');
    p.blink(keys(t, [[0, 0], [0.7, 0.9], [1, 0.1], [2.2, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep with its head under its wing', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    brood(p, a, 1, 0);
    tuck(p, a, 1);
    p.breathe(u, 1.8);
    wings(p, a, { raise: 4 + 1.5 * wave(u) + 4 * hold(t, 3.4, 3.5, 3.55, 3.8) }, 'L');
    wings(p, a, { raise: 4 + 1.5 * wave(u) }, 'R');
    p.tail({ up: 1.5 * wave(u) });
    p.blink(1);
  }),
  Perch: clip('Sit on a branch', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    // (its feet stand on y = 0, on the top of the branch, with the toes shut round it)
    p.y -= 0.3;
    p.up += 5 + 2.5 * wave(u + 0.1);
    p.leg('*', { out: -0.04 });
    toes(p, { grip: 24 + 2 * wave(u + 0.1) });
    p.z += 0.012 * wave(u);
    p.breathe(u * 3);
    const left = darts(t, [[0, 0], [0.7, 26], [1.8, 8], [2.7, -34], [3.9, -20], [5.1, 0]]), tilt = darts(t, [[0, 0], [0.7, 8], [1.8, 0], [2.7, -12], [5.1, 0]]);
    neckTo(p, a.L, headAt(p, { up: -0.12, left: left * 0.002 }).add(new Vector3(0, p.y * a.L * 0.75, 0)), { left, tilt, up: M(a).head });
    p.tail({ up: -6 + 4 * wave(u + 0.3) + 8 * hold(t, 4.2, 4.28, 4.3, 4.5) });
    wings(p, a, { raise: 6 * hold(t, 4.2, 4.35, 4.4, 4.7) });
    p.blink(blinks(t, 0.72, 2.72, 5.12));
  }),

  // ---- in the air: how high is the caller's
  TakeOff: clip('Take off', 'air', 1.15, false, (p, t, _u, a) => {
    carried(p, a);
    const { beat: b } = birdOf(p.skel).ways, crouch = hold(t, 0, 0.26, 0.3, 0.42), k = ramp(t, 0.4, 0.95), leap = hold(t, 0.32, 0.46, 0.5, 0.95);
    p.y += -0.34 * crouch + 0.5 * leap;
    p.up += -8 * crouch + 26 * hold(t, 0.32, 0.5, 0.6, 1.1);
    p.leg('*', { up: 0.5 * leap * (1 - k), ahead: -0.3 * leap, tip: 40 * hold(t, 0.3, 0.4, 0.45, 0.6), flat: 1 - smoothstep(0.42, 0.55, t) });
    flight(p, a, k);
    // the wings go up in the crouch and come down as the feet leave; three beats, the last ends as Fly begins
    const w = ramp(t, 0.08, 0.32), f = t < 0.32 ? { raise: (90 + b.up) * w, fold: 0.5 * (1 - w), bend: 0 } : beat((t - 0.32) / (0.83 / 3), b);
    wings(p, a, { ...f, spread: 0.2 + 0.8 * w - 0.2 * (1 - w) });
    const e = ramp(t, 0.25, 0.6);
    neckTo(p, a.L, headAt(p, { up: -0.12 * crouch, ahead: 0.12 * crouch }).add(new Vector3(0, p.y * a.L * 0.7, 0)), { up: 10 * crouch }, 1 - e);
    neckOut(p, a, e);
  }, { into: 'Fly', marks: { leave: 0.42 } }),
  Fly: clip('Fly', 'air', 0.34, true, (p, _t, u, a) => {
    carried(p, a);
    const { beat: b } = birdOf(p.skel).ways;
    p.y += 0.11 * Math.sin(TAU * (u - 0.3)) * (b.up + b.down) / 96;
    flight(p, a, 1, { up: 2.5 * Math.sin(TAU * (u - 0.1)) });
    wings(p, a, { spread: 1, ...beat(u, b) });
    neckOut(p, a, 1);
  }, { speed: 11 }),
  Glide: clip('Glide', 'air', 4, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    flight(p, a, 1, { bank: 5 * s, up: -2 + 1.5 * wave(u * 2) });
    wings(p, a, { spread: 1, raise: 94 + 3 * s + 1.5 * wave(u * 3), bend: 5 + 2 * wave(u * 3 + 0.1), pitch: 3 }, 'L');
    wings(p, a, { spread: 1, raise: 94 - 3 * s + 1.5 * wave(u * 3 + 0.2), bend: 5 + 2 * wave(u * 3 + 0.3), pitch: 3 }, 'R');
    neckOut(p, a, 1, { tilt: -5 * s, left: darts(t, [[0, 0], [1.2, 9], [2.6, -7], [3.6, 0]]) });
    p.tail({ left: 5 * s });
    p.blink(blinks(t, 1.22, 2.62));
  }, { speed: 12 }),
  Soar: clip('Soar in a circle', 'air', 7, true, (p, t, u, a) => {
    carried(p, a);
    flight(p, a, 1, { bank: 17 + 3 * wave(u), up: 1 + wave(u * 2), fan: birdOf(p.skel).ways.fan * 1.4 });
    // wide open, the fingers bent up by the air, the inner wing a little shorter
    wings(p, a, { spread: 0.96, raise: 98 + 2 * wave(u * 2), bend: 13 + 3 * wave(u * 3), sweep: 5 }, 'L');
    wings(p, a, { spread: 1, raise: 98 + 2 * wave(u * 2 + 0.1), bend: 16 + 3 * wave(u * 3 + 0.2), sweep: 7 }, 'R');
    neckOut(p, a, 1, { up: -10, tilt: -9, left: 12 + darts(t, [[0, 0], [1, 16], [2.7, -20], [4.2, 6], [5.8, 0]]) });
    p.tail({ left: -8 + 4 * wave(u * 2) }).turn('Tail1', 0, 0, 9 + 4 * wave(u));
    p.blink(blinks(t, 1.02, 4.22));
  }, { speed: 9 }),
  Land: clip('Land', 'air', 1.35, false, (p, t, _u, a) => {
    carried(p, a);
    // it stands up in the air against its own wings, the feet ahead; then the knees take it and the wings are put away
    const { beat: b } = birdOf(p.skel).ways, k = 1 - ramp(t, 0.1, 0.6), brake = hold(t, 0, 0.35, 0.5, 0.75), hit = hold(t, 0.58, 0.72, 0.78, 1.1), shut = 1 - ramp(t, 0.74, 1.02);
    p.up += 30 * brake - 8 * hit;
    flight(p, a, k);
    p.y -= 0.3 * hit;
    if (t < 0.6) { const r = ramp(t, 0.05, 0.4) * (1 - ramp(t, 0.42, 0.6)); dangling(p, '*', Math.max(k, r), [lerp(72, 60, r), lerp(-64, 0, r), lerp(66, 44, r), lerp(40, 112, r)], 6); if (birdOf(p.skel).ways.legs === 'behind') dangling(p, '*', Math.max(k, r), [lerp(16, 60, r), lerp(-74, 0, r), lerp(-88, 44, r), lerp(-84, 112, r)], 4); }
    const f = beat(t / 0.24, b, 1 - 0.3 * ramp(t, 0.5, 0.75), 84), s = settle(p, t - 1);
    wings(p, a, { ...f, raise: f.raise! * shut + s.raise!, spread: shut + s.spread!, sweep: 18 * brake * shut });
    fan(p, 40 * brake * (1 - k) + 14 * hit);
    const e = ramp(t, 0.1, 0.55);
    neckOut(p, a, 1 - e);
    neckTo(p, a.L, headAt(p, { up: -0.14 * hit, ahead: 0.1 * hit + 0.06 * brake }).add(new Vector3(0, p.y * a.L * 0.7, 0)), { up: M(a).head - 6 * brake }, e);
    p.blink(blinks(t, 0.72));
  }, { into: 'Idle', marks: { touch: 0.6 } }),

  /** Sitting on the water, which is y = 0. */
  Swim: clip('Swim', 'water', 1.4, true, (p, _t, u, a) => {
    carried(p, a);
    p.through = true;
    p.draft = waterline(p.skel, a.L, 1.25);
    p.up += 2 + 1.2 * wave(u * 2) - birdOf(p.skel).slope * 0.5;
    p.y += 0.014 * wave(u * 2 + 0.2);
    p.roll += 1.6 * wave(u + 0.05);
    p.turn(p.skel.names[0], 0, 2.5 * wave(u + 0.3));
    // a foot pushes back with its toes spread and comes ahead with them shut
    for (const [id, o] of [['L', 0], ['R', 0.5]] as const) {
      const v = (u + o) % 1, push = v < 0.42, e = push ? smoothstep(0, 0.42, v) : 1 - smoothstep(0.42, 1, v), up = push ? 0 : Math.sin((Math.PI * (v - 0.42)) / 0.58);
      dangling(p, id, 1, [lerp(48, 30, e), lerp(-30, -52, e), lerp(58, -38, e) + 10 * up, lerp(112, 20, e) - 50 * up], 4);
      toes(p, { shut: 0.85 * up, grip: 24 * up - 4 }, id);
    }
    const b = birdOf(p.skel).ways.bob;
    neckTo(p, a.L, headAt(p, { ahead: 0.03 + (0.05 + 0.07 * b) * wave(u * 2 + 0.1), up: -0.03 }), { up: M(a).head });
    p.tail({ left: 6 * wave(u + 0.55), up: 2 * wave(u * 2) });
  }, { speed: 1.6 }),

  // ---- fight
  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.16;
    p.up -= 9;
    p.leg('L', { ahead: 0.14 }).leg('R', { ahead: -0.1 });
    neckTo(p, a.L, headAt(p, { up: -0.42 + 0.02 * wave(t * 10), ahead: 0.42 + 0.06 * wave(u * 2), left: 0.08 * wave(u) }), { up: M(a).head - 2, left: 6 * wave(u), tilt: 4 * wave(u + 0.2) });
    p.jaw(18 + 3 * wave(t * 10));
    wings(p, a, { raise: 38 + 3 * wave(t * 5), spread: 0.42, bend: -6, pitch: -14 });
    p.tail({ up: 14 });
    fan(p, 38);
    p.breathe(u * 4, 1.2);
    p.blink(0.12);
  }),
  Attack: clip('Fly at it', 'fight', 1.25, false, (p, t, _u, a) => {
    carried(p, a);
    // a crouch, a leap with the feet first, a stab of the beak on the way down
    const { beat: b } = birdOf(p.skel).ways, w = hold(t, 0, 0.24, 0.27, 0.36), v = clamp((t - 0.34) / 0.5, 0, 1), rise = 4 * v * (1 - v) * 0.62, kick = hold(t, 0.38, 0.52, 0.6, 0.78), stab = hold(t, 0.68, 0.8, 0.85, 1.02), land = hold(t, 0.82, 0.92, 0.96, 1.25), on = hold(t, 0.3, 0.6, 0.9, 1.25);
    p.y += -0.3 * w + rise - 0.22 * land;
    p.z += -0.12 * w + 0.36 * on;
    p.up += -8 * w + 26 * kick - 13 * stab;
    p.leg('*', { flat: 1 - hold(t, 0.34, 0.42, 0.74, 0.84), ahead: 0.36 * on });
    for (const [id, d] of [['L', 0], ['R', 0.07]] as const) { const c = hold(t, 0.38 + d, 0.52 + d, 0.6 + d, 0.74 + d); p.leg(id, { up: rise + 0.5 * c, ahead: 0.36 * on + 0.52 * c, curl: -20 * c }); toes(p, { grip: -16 * hold(t, 0.4 + d, 0.52 + d, 0.54 + d, 0.6 + d) + 40 * hold(t, 0.56 + d, 0.64 + d, 0.68 + d, 0.8 + d) }, id); }
    const k = hold(t, 0.1, 0.32, 0.85, 1.1), f = beat(Math.max(0, t - 0.3) * b.rate * 0.9, b, 0.9, 92);
    wings(p, a, { ...f, raise: f.raise! * k, spread: 0.9 * k });
    fan(p, 38 * k);
    neckTo(p, a.L, headAt(p, { up: -0.1 * w + 0.1 * kick - 0.34 * stab, ahead: 0.05 * w - 0.12 * kick + 0.62 * stab }).add(new Vector3(0, p.y * a.L * 0.7, p.z * a.L * 0.9)), { up: 6 * kick - 24 * stab });
    p.jaw(20 * hold(t, 0.4, 0.5, 0.7, 0.8) + 10 * hold(t, 0.85, 0.9, 1, 1.1));
  }, { into: 'Idle', marks: { kick: 0.54, peck: 0.82 } }),
  Hurt: clip('Hit', 'fight', 0.85, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.09, 1], [0.24, 0.72], [0.66, -0.06], [0.85, 0]]);
    p.x -= 0.14 * k;
    p.z -= 0.1 * k;
    p.y -= 0.2 * k;
    p.roll += 13 * k;
    p.up += 8 * k;
    p.neck({ up: 14 * k, left: 20 * k, tilt: 14 * k }).head({ tilt: 12 * k, up: 10 * k });
    p.jaw(26 * hold(t, 0, 0.07, 0.22, 0.42));
    wings(p, a, { raise: 58 * k + 12 * ring(t - 0.1, 6, 0.5) * hold(t, 0.1, 0.12, 0.5, 0.7), spread: 0.42 * Math.max(0, k) });
    p.leg('L', { up: 0.16 * hold(t, 0.02, 0.1, 0.16, 0.32), out: 0.06 * k, curl: 24 * k });
    p.tail({ up: -16 * k });
    fan(p, 28 * k);
    p.blink(hold(t, 0, 0.05, 0.26, 0.42));
  }, { into: 'Idle' }),
  Die: clip('Fall and lie dead', 'fight', 2.1, false, (p, t, _u, a) => {
    carried(p, a);
    const b = hold(t, 0, 0.3, 0.55, 0.95), k = Math.max(0, keys(t, [[0.4, 0], [1.05, 1.03], [1.24, 0.985], [1.4, 1]]));
    p.y -= 0.22 * b * (1 - 1.5 * Math.min(k, 1));
    p.up += 10 * hold(t, 0, 0.12, 0.2, 0.5) - 6 * b;
    felled(p, a, k);
    p.neck({ up: 26 * hold(t, 0, 0.12, 0.3, 0.8), left: 14 * hold(t, 0.1, 0.3, 0.4, 0.8) }).head({ tilt: 6 * ring(t - 1.1, 2.4, 0.5) });
    // the wings fly up, and the one that is on top falls half open over it
    const w = hold(t, 0, 0.16, 0.42, 0.85), end = ramp(t, 0.8, 1.3);
    wings(p, a, { raise: 74 * w + 9 * ring(t - 0.1, 5, 0.7) * w + 16 * end + 5 * ring(t - 1.25, 3, 0.5), spread: 0.6 * w + 0.3 * end }, 'L');
    wings(p, a, { raise: 74 * w * (1 - k), spread: 0.6 * w * (1 - k) }, 'R');
    fan(p, 20 * w);
    p.blink(ramp(t, 1.2, 1.55));
  }, { into: 'Dead', marks: { fall: 1.05 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    carried(p, a);
    felled(p, a, 1);
    wings(p, a, { raise: 16, spread: 0.3 }, 'L');
    p.blink(1);
  }),
};
export const BIRD: Record<string, AnimalClip> = alive(PLAIN);
registerPlan('bird', BIRD);
