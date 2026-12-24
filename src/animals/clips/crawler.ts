import { clamp, lerp, smoothstep } from '../../core/math';
import { bring, crawlerOf, frames, legIds, lift, longOf, lowest, point, settle, spin } from '../crawlers';
import type { Gait } from '../gait';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { registerPlan } from './index';

/**
 * What everything on six, eight or ten legs can do. A species has all of these in its own proportions and its own ways
 * (`CrawlerWays` in crawlers.ts, `Manner`, `gaits: crawl(6)`), and puts its own in place of those it does another way,
 * through `alive({ … })`. The words that `APose` has not: `point`, `lift`, `bring` (a leg off the ground, going with the
 * body) and `spin`, `show` from crawlers.ts, and here `jaws`, `claws`, `wrist`, `palps`, `feel`, `tail` (the hind body),
 * `gaze`, `squat`, `onBack`, `go`, `cases`, `wings`, `aloft`. `'F'` is what it threatens and works with: its pincers, or its first legs.
 * Flying ones: `clips: alive({ ...FLYING, … })`.
 *
 * A small thing moves in starts: quick, then quite still, and never stops feeling about. Clips here are timed as for a leg
 * half a metre long; a crawler's play about twice as fast.
 */
const DEG = Math.PI / 180;
type Side = 'L' | 'R';
const PAIR = [['Left', 1, 'L'], ['Right', -1, 'R']] as const;

// ---- words -------------------------------------------------------------------------------------------------------------------------------------
/** The jaws open, 0 shut to 1; a fang on them comes out with them. */
export function jaws(p: APose, open: number, side?: Side): APose {
  const [x, y, z] = crawlerOf(p.skel).ways.jaw;
  for (const [n, g, s] of PAIR) if (!side || side === s) p.turn(n + 'Jaw', x * open, y * open * g, z * open * g).turn(n + 'Fang', -58 * open);
  return p;
}
/** The pincers open, degrees from shut. Said once a frame for a claw (`alive` shuts one of which nothing is said). */
export function claws(p: APose, open: number, side?: Side): APose {
  const { ways } = crawlerOf(p.skel), [x, y, z] = ways.clawOver;
  for (const [n, g, s] of PAIR) if (!side || side === s) {
    const f = p.skel.index[n + 'Finger'];
    if (f === undefined) continue;
    // (it turns in the plane of the two fingers)
    const w = p.skel.at[p.skel.index[n + 'Claw']], h = p.skel.at[f], c = h.clone().sub(w).normalize(), t = crawlerOf(p.skel).joints.arms!.at, way = p.skel.at[f].clone().set((t[4][0] - t[2][0]) * g, t[4][1] - t[2][1], t[4][2] - t[2][2]).normalize(), over = c.clone().set(x * g, y, z), ax = way.cross(over).normalize();
    p.turns.delete(n + 'Finger');
    spin(p, n + 'Finger', [ax.x, ax.y, ax.z], (Math.abs(open - ways.clawOpen) < 0.01 ? 0.01 : open - ways.clawOpen));
  }
  return p;
}
/** A claw turned at the wrist, degrees: up, to its own outside, over (its outer side down). */
export function wrist(p: APose, o: { up?: number; out?: number; over?: number }, side?: Side): APose {
  for (const [n, g, s] of PAIR) if (!side || side === s) p.turn(n + 'Claw', -(o.up ?? 0), (o.out ?? 0) * g, -(o.over ?? 0) * g);
  return p;
}
interface Bend { up?: number; out?: number; curl?: number; wave?: number; at?: number }
const bones = (p: APose, name: string): string[] => { const out: string[] = []; for (let i = 1; p.skel.has(`Left${name}${i}`); i++) out.push(name + i); return out; };
function thin(p: APose, name: string, o: Bend, side?: Side): APose {
  const b = bones(p, name), n = b.length;
  for (const [s0, g, s] of PAIR) if (!side || side === s) b.forEach((x, i) => {
    const w = (o.wave ?? 0) * wave((o.at ?? 0) - (0.4 * i) / n), root = i ? 0 : 1;
    p.turn(s0 + x, -((o.up ?? 0) * (i ? 0.3 / Math.max(1, n - 1) : 0.7) + (o.curl ?? 0) / n + w), (o.out ?? 0) * root * g, 0);
  });
  return p;
}
/** The antennae: up, out and curled up along their length, degrees, with a wave running out along them. */
export const feel = (p: APose, o: Bend, side?: Side): APose => thin(p, 'Feeler', o, side);
/** The palps, the two small arms by its mouth: the same. */
export const palps = (p: APose, o: Bend, side?: Side): APose => thin(p, 'Palp', o, side);
/** The hind body: up, to its left, and curled up along its length; and the thin tail after it. */
export function tail(p: APose, o: { up?: number; left?: number; curl?: number }): APose {
  const b = p.skel.roles.back;
  b.forEach((n, i) => p.turn(n, (i ? 0 : (o.up ?? 0)) + (o.curl ?? 0) / b.length, -(o.left ?? 0) / b.length));
  return p;
}
/** Where it looks: as much of it with the head as this kind can, the rest with all of its body over its feet, and the eyes first. */
export function gaze(p: APose, o: { left?: number; up?: number; tilt?: number }, eyes = 0.4): APose {
  const h = crawlerOf(p.skel).ways.head, { left = 0, up = 0, tilt = 0 } = o, chest = p.skel.roles.front.length ? 0.35 : 0;
  p.head({ left: left * h * (1 - chest), up: up * h * (1 - chest), tilt: tilt * h });
  if (chest) p.spine({ left: left * h * chest * 2, arch: -up * h * chest * 2 });
  p.left += left * (1 - h) * 0.55;
  p.up += up * (1 - h) * 0.6;
  p.roll -= tilt * (1 - h) * 0.6;
  return p.look(clamp(left * eyes, -24, 24), clamp(up * eyes, -16, 16));
}
/** The trunk let down to the ground between its legs, `k` of the way; `all`: whatever `ways.low` says. Say it after the turns of the trunk. */
export function squat(p: APose, a: ClipContext, k: number, all = false): APose {
  if (k) p.y -= (lowest(p, a.L) / a.L) * k * (all ? 1 : crawlerOf(p.skel).ways.low);
  return p;
}
/** Its legs drawn in against it, `k` of the way, the feet still on the ground: how it rests, and how it makes itself small. */
export function drawIn(p: APose, k: number, much = 0.34): APose {
  const root = p.skel.at[0];
  for (const id of legIds(p, 'W')) { const l = p.skel.legs.find((x) => x.id === id)!, r = p.skel.at[p.skel.index[l.toe]]; draws(p).push([id, (-(r.x - root.x) * l.side) * much * k, -(r.z - root.z) * much * k]); }
  return p;
}
// (in units, brought to leg lengths where the clip's own is known)
const DRAW = new WeakMap<APose, [string, number, number][]>();
const draws = (p: APose) => { let d = DRAW.get(p); if (!d) DRAW.set(p, (d = [])); return d; };
/** Over on its back, `k` of the way (over its left side: `way` 1, or its right; a broad one that goes sideways over its hind end), on the ground with whatever is lowest. */
export function onBack(p: APose, a: ClipContext, k: number, way = -1, down = smoothstep(0, 0.12, k)): APose {
  if (crawlerOf(p.skel).ways.sideways) p.up += 180 * k;
  else p.roll += 180 * k * way;
  p.y -= (lowest(p, a.L) / a.L) * down;
  return p;
}
/** Its legs curled in over its belly, off the ground, `k` of the way: a dead spider's; `open` 1 has them stretched out from it. */
export function curlUp(p: APose, k: number, open = 0): APose {
  if (k <= 0) return p;
  for (const id of legIds(p, 'W')) {
    const l = p.skel.legs.find((x) => x.id === id)!, h = p.skel.at[p.skel.index[l.bones[0]]], root = p.skel.at[0], way = Math.atan2(h.z - root.z, (h.x - root.x) * l.side * 1.6 + 0.02) / DEG;
    point(p, id, k, { way: way * lerp(0.7, 1, open), up: lerp(-82, -34, open), far: lerp(0.45, 0.8, open) });
  }
  return p;
}
/** On its way in a gait (by its name): sideways where this kind goes so, with its left side ahead and its eyes on the way. */
export function go(p: APose, a: ClipContext, gait: string | Gait, u: number, o: { much?: number; back?: boolean; side?: number; turn?: number; straight?: boolean } = {}): APose {
  const g = typeof gait === 'string' ? a.gaits[gait] : gait, { arms, ways } = crawlerOf(p.skel), kept = arms.map((id) => ({ ...p.legs[id] })), yaw = ways.sideways && !o.straight && !o.side && !o.turn ? -78 : 0;
  stride(p, g, u, o);
  arms.forEach((id, i) => Object.assign(p.legs[id], kept[i]));
  if (yaw) {
    // the whole of it stands across its way, and its feet with it
    p.left += yaw;
    const c = Math.cos(yaw * DEG), s = Math.sin(yaw * DEG), root = p.skel.at[0];
    for (const id of legIds(p, 'W')) { const l = p.skel.legs.find((x) => x.id === id)!, r = p.skel.at[p.skel.index[l.toe]], x = r.x - root.x, z = r.z - root.z; p.shift(id, { out: ((x * c + z * s - x) * l.side) / a.L, ahead: (-x * s + z * c - z) / a.L, toe: yaw * l.side }); }
  }
  return p;
}
/** The wing cases open, 0 to 1. */
export function cases(p: APose, open: number, side?: Side): APose {
  const [x, y, z] = crawlerOf(p.skel).ways.caseOpen;
  for (const [n, g, s] of PAIR) if (!side || side === s) p.turn(n + 'Case', 0, y * open * g).turn(n + 'Case', x * open, 0, z * open * g);
  return p;
}
/** The wings: `open` from how they rest (0) to how they are held in flight (1), `up` where in the beat they are, -1 (down) to 1. */
export function wings(p: APose, open: number, up = 0, side?: Side): APose {
  crawlerOf(p.skel).ways.wings.forEach((w, i) => {
    const name = i ? 'Hind' : 'Wing', [x, y, z] = w.open, [hi, lo] = w.beat ?? [58, 40], q = i ? clamp(up * 0.85, -1, 1) : up;
    for (const [n, g, s] of PAIR) if (!side || side === s) {
      p.turn(n + name, 0, 0, (q > 0 ? q * hi : q * lo) * open * g);
      p.turn(n + name, 0, y * open * g).turn(n + name, x * open + 16 * q * open, 0, z * open * g);
      if (w.grow) { const g2 = lerp(1, w.grow, clamp(open, 0, 1)); p.scales.set(n + name, [g2, g2, g2]); p.turn(n + name, 0.2); }
      if (w.tip) p.turn(n + name + 'Tip', w.tip[0] * open, w.tip[1] * open * g, w.tip[2] * open * g + 14 * q * open * g);
    }
  });
  return p;
}
/** In the air, `k` of the way: its nose up, its legs let go of the ground and trailing. */
export function aloft(p: APose, a: ClipContext, k: number, o: { up?: number; bank?: number } = {}): APose {
  const { ways, walk } = crawlerOf(p.skel), n = walk.length / 2;
  p.up += (ways.air + (o.up ?? 0)) * k;
  p.roll -= (o.bank ?? 0) * k;
  for (let i = 1; i <= n; i++) { const f = (i - 1) / Math.max(1, n - 1); for (const s of ['L', 'R']) point(p, s + i, k, { way: lerp(58, -64, f), up: lerp(-34, -48, f) + (s === 'L' ? 4 : -3), far: lerp(0.62, 0.8, f) }); }
  void a;
  return p;
}
/** What is never still while it lives: `n` rounds of it in a clip's length, `much` of it. */
export function fidget(p: APose, u: number, n: number, much = 1): APose {
  const m = much * crawlerOf(p.skel).ways.fidget, w = (at: number) => wave(u * n + at);
  feel(p, { up: 7 * m * w(0), out: 8 * m * wave(u * (n + 1) + 0.2), wave: 5 * m, at: u * n }, 'L');
  feel(p, { up: 6 * m * w(0.36), out: 9 * m * wave(u * (n + 1) + 0.62), wave: 5 * m, at: u * n + 0.3 }, 'R');
  palps(p, { up: 9 * m * wave(u * 2 * n), curl: 6 * m * wave(u * 2 * n + 0.2) }, 'L');
  palps(p, { up: 9 * m * wave(u * 2 * n + 0.45), curl: 6 * m * wave(u * 2 * n + 0.7) }, 'R');
  return p;
}
/** Breath, as a small thing has it: the hind body swells and sinks. */
export function breathe(p: APose, at: number, much = 1): APose {
  const s = wave(at) * much, b = p.skel.roles.back[0];
  p.y += 0.02 * s;
  if (b) p.turn(b, 1.4 * s + 0.2), p.scales.set(b, [1 + 0.014 * s, 1 + 0.02 * s, 1 + 0.008 * s]);
  return p;
}
/** A foot taken up and put down again: `k` how far up it is. */
export const tap = (p: APose, id: string, k: number, up = 0.5): APose => p.shift(id, { up: up * k, out: -0.1 * k });

const FN = new WeakMap<AnimalClip, AnimalClip>();
/** Clips a crawler can play: what each says is worked out at the end of it (`settle`). Every record of clips goes through this once. */
export function alive<T extends AnimalClip | null>(clips: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [name, c] of Object.entries(clips)) {
    if (!c || FN.has(c)) { out[name] = c; continue; }
    const made: AnimalClip = { ...c, fn: (p, t, u, a) => {
      c.fn(p, t, u, a);
      if (name !== 'Stand' && crawlerOf(p.skel).arms.length) for (const [n, , s] of PAIR) if (!p.turns.has(n + 'Finger')) claws(p, 4, s);
      for (const [id, x, z] of draws(p)) p.shift(id, { out: x / a.L, ahead: z / a.L });
      DRAW.delete(p);
      settle(p, a.L);
    } };
    FN.set(made, c);
    out[name] = made as T;
  }
  return out;
}
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
const armed = (p: APose): boolean => crawlerOf(p.skel).arms.length > 0;

// ---- poses several clips share -------------------------------------------------------------------------------------------------------------------------
/** Down on its belly with its legs drawn in, `k` of the way. */
export function lie(p: APose, a: ClipContext, k: number): void {
  drawIn(p, k, 0.24);
  if (armed(p)) lift(p, a.L, 'A', k, { out: -0.35, up: -0.12, ahead: -0.12 });
  squat(p, a, k);
}
/** Sat back on its hind end with its front up and its forelegs in its lap, `k` of the way. */
export function sit(p: APose, a: ClipContext, k: number): void {
  p.up += 30 * k;
  tail(p, { up: 6 * k });
  squat(p, a, k, true);
  const n = crawlerOf(p.skel).walk.length / 2;
  p.shift('H', { ahead: 0.25 * k, out: 0.1 * k });
  if (!armed(p)) for (const [s, d] of [['L', 0], ['R', 6]] as const) point(p, s + 1, k, { way: 62 + d, up: -26 - d, far: 0.6 }), n > 3 && point(p, s + 2, k, { way: 34 + d, up: -34, far: 0.66 });
  else lift(p, a.L, 'A', k, { out: -0.3, up: -0.1, ahead: -0.1 });
}
/** Its mouth down to `y` (leg lengths) over the ground, `k` of the way: the front let down between spread legs. */
export function bow(p: APose, a: ClipContext, k: number, y = 0.12, nose = 24): void {
  if (k <= 0) return;
  const m = crawlerOf(p.skel).mouth, root = p.skel.at[0], up = p.up - nose * k, r = up * DEG;
  p.up = up;
  const h = root.y + p.y * a.L + (m[1] - root.y) * Math.cos(r) + (m[2] - root.z) * Math.sin(r);
  p.y -= ((h - y * a.L) / a.L) * k;
  p.z += 0.08 * k;
}
/** The first legs or the pincers up and wide: `k` of the way, `d` a sway of them. */
export function menace(p: APose, k: number, d = 0): void {
  for (const [s, g] of [['L', 1], ['R', -1]] as const) if (armed(p)) point(p, s + 'A', k, { way: 34, up: 44 + 6 * d * g, far: 0.92 });
  else { point(p, s + 1, k, { way: 50 + 5 * d * g, up: 58 + 7 * d * g, far: 0.92 }); if (crawlerOf(p.skel).walk.length > 6) point(p, s + 2, k * 0.55, { way: 34, up: 30, far: 0.9 }); }
}

export const CRAWLER: Record<string, AnimalClip> = alive({
  Stand: clip('Stand as modelled', 'stand', 1, true, () => {}),
  Idle: clip('Stand', 'stand', 6, true, (p, t, u, a) => {
    p.x += 0.07 * wave(u);
    p.roll -= 1.2 * wave(u);
    breathe(p, u * 3);
    fidget(p, u, 4);
    gaze(p, { left: 12 * hold(t, 0.8, 0.95, 2.3, 2.45) - 10 * hold(t, 3.6, 3.72, 4.9, 5.1), up: 4 * wave(u + 0.2), tilt: 7 * hold(t, 3.8, 3.95, 4.8, 5) });
    tail(p, { left: 3 * wave(u + 0.1) });
    tap(p, 'R2', hold(t, 1.5, 1.6, 1.62, 1.74)).shift('L3', { up: 0.4 * hold(t, 4.2, 4.3, 4.32, 4.44) });
    if (armed(p)) p.leg('LA', { up: 0.06 * wave(u * 2) }).leg('RA', { up: 0.06 * wave(u * 2 + 0.4) }), claws(p, 4 + 14 * hold(t, 2.4, 2.5, 2.55, 2.62) + 14 * hold(t, 2.7, 2.8, 2.82, 2.9), 'L'), claws(p, 4 + 12 * hold(t, 5, 5.12, 5.2, 5.3), 'R');
    p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
    void a;
  }),
  LookAround: clip('Look about', 'stand', 6, true, (p, t, u) => {
    // in jerks: quickly there, then quite still
    const j = (k: [number, number][]) => { let v = k[0][1]; for (let i = 1; i < k.length; i++) v = lerp(v, k[i][1], smoothstep(k[i][0], k[i][0] + 0.16, t)); return v; }, l = j([[0, 0], [0.6, 24], [1.1, 40], [2.4, 14], [2.9, -26], [3.4, -42], [4.9, -12], [5.5, 0]]), up = j([[0, 0], [1.1, 9], [1.9, -4], [3.4, 13], [4.2, 2], [5.5, 0]]);
    gaze(p, { left: l, up, tilt: l * 0.16 });
    p.x -= l * 0.002;
    breathe(p, u * 3, 0.8);
    fidget(p, u, 4, 0.7);
    feel(p, { up: 8 });
    tap(p, 'L1', armed(p) ? 0 : hold(t, 1.05, 1.13, 1.16, 1.26)).shift('R1', { up: 0.4 * hold(t, 3.35, 3.43, 3.45, 3.55) });
    p.blink(blinks(t, 0.62, 2.95, 5.3));
  }),
  Alert: clip('Stop and listen', 'stand', 4, true, (p, t, u, a) => {
    p.y += 0.24;
    p.up += 7;
    gaze(p, { left: 7 * hold(t, 1, 1.08, 2, 2.1) - 6 * hold(t, 2.6, 2.68, 3.4, 3.5), up: 6 });
    feel(p, { up: 20, out: 4 + 7 * wave(u * 2), curl: 8 });
    palps(p, { up: 10 });
    tail(p, { up: 4 });
    breathe(p, u * 4, 0.5);
    if (armed(p)) lift(p, a.L, 'A', 1, { up: 0.3, out: 0.1 }), claws(p, 20);
    else point(p, 'R1', hold(t, 0.2, 0.45, 3.4, 3.8), { way: 56, up: 14 + 3 * wave(u * 3), far: 0.74 });
    p.blink(blinks(t, 3.1));
  }),

  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    go(p, a, 'walk', u);
    fidget(p, u, 1, 0.8);
    tail(p, { left: 3 * wave(u + 0.15) });
    if (crawlerOf(p.skel).ways.sideways) gaze(p, { left: 26, up: 2 }, 0.8);
    if (armed(p)) lift(p, a.L, 'LA', 1, { up: 0.08 + 0.08 * wave(u * 2), ahead: 0.04 * wave(u) }), lift(p, a.L, 'RA', 1, { up: 0.08 + 0.08 * wave(u * 2 + 0.2), ahead: -0.04 * wave(u) });
  }),
  Run: clip('Run', 'move', 'run', true, (p, _t, u, a) => {
    go(p, a, 'run', u);
    p.up -= 3;
    feel(p, { up: 6, out: -8, wave: 7, at: u });
    palps(p, { up: 16 });
    tail(p, { up: 4 + 3 * wave(u * 2), left: 4 * wave(u + 0.15) });
    if (crawlerOf(p.skel).ways.sideways) gaze(p, { left: 30, up: 2 }, 0.8);
    if (armed(p)) lift(p, a.L, 'A', 1, { up: 0.3 + 0.12 * wave(u * 2 + 0.1), out: 0.05 }), claws(p, 14);
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    go(p, a, 'walk', 1 - u, { much: 0.6 });
    p.up += 3;
    feel(p, { up: 10, wave: 6, at: u });
    palps(p, { up: 8 + 6 * wave(u * 2) });
  }, { speed: -0.6 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => (go(p, a, 'walk', u, { much: 0.62, turn: 1 }), gaze(p, { left: 24 }), fidget(p, u, 1, 0.7), void tail(p, { left: -7 }))),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => (go(p, a, 'walk', u, { much: 0.62, turn: -1 }), gaze(p, { left: -24 }), fidget(p, u, 1, 0.7), void tail(p, { left: 7 }))),
  SideLeft: clip('Sidestep, left', 'move', 'walk', true, (p, _t, u, a) => (go(p, a, 'walk', u, { side: 0.8 }), gaze(p, { left: 10 }), void fidget(p, u, 1, 0.7)), { speed: 0 }),
  SideRight: clip('Sidestep, right', 'move', 'walk', true, (p, _t, u, a) => (go(p, a, 'walk', u, { side: -0.8 }), gaze(p, { left: -10 }), void fidget(p, u, 1, 0.7)), { speed: 0 }),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    go(p, a, 'stalk', u);
    p.up -= 3;
    feel(p, { up: -6, out: -4, wave: 6, at: u });
    palps(p, { up: 6 * wave(u * 2) }, 'L');
    palps(p, { up: 6 * wave(u * 2 + 0.5) }, 'R');
    tail(p, { up: 3 });
    if (crawlerOf(p.skel).ways.sideways) gaze(p, { left: 24 }, 0.8);
    if (armed(p)) lift(p, a.L, 'A', 1, { up: -0.05, out: -0.2 });
  }),
  Jump: clip('Jump', 'move', 1.4, false, (p, t, _u, a) => {
    // (as long in the air as so small a thing needs to be seen there)
    const crouch = hold(t, 0, 0.26, 0.28, 0.56), v = clamp((t - 0.38) / 0.66, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.4, 0.5, 0.92, 1.02), land = hold(t, 0.94, 1.14, 1.16, 1.4);
    p.y += -0.36 * crouch + 0.94 * rise - 0.3 * land;
    p.z += -0.1 * crouch;
    p.up += -4 * crouch + keys(t, [[0.3, 0], [0.48, 18], [0.72, 2], [0.98, -12], [1.14, 3], [1.4, 0]]);
    for (const id of legIds(p, 'W')) { const n = +id.slice(1), f = (n - 1) / Math.max(1, crawlerOf(p.skel).walk.length / 2 - 1); point(p, id, air, { way: lerp(62, -70, f), up: keys(t, [[0.4, -52], [0.68, -8], [1.0, -48]]), far: keys(t, [[0.4, 0.92], [0.66, 0.66], [1.0, 0.86]]) }); }
    feel(p, { up: 14 * crouch - 16 * air, curl: 10 * land });
    palps(p, { up: 24 * air });
    tail(p, { up: -8 * crouch + 12 * hold(t, 0.4, 0.6, 0.85, 1.15) });
    if (armed(p)) lift(p, a.L, 'A', 1, { up: -0.2 * crouch + 0.7 * air - 0.2 * land, out: 0.2 * air });
  }, { marks: { leap: 0.4, land: 1.02 } }),

  SitDown: clip('Sit back', 'rest', 1.1, false, (p, t, _u, a) => (sit(p, a, keys(t, [[0, 0], [0.75, 1.05], [1.1, 1]])), void feel(p, { up: 8 * hold(t, 0, 0.4, 0.6, 1.1) })), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 5, true, (p, t, u, a) => {
    breathe(p, u * 2);
    sit(p, a, 1);
    fidget(p, u, 3, 0.8);
    gaze(p, { left: 10 * wave(u), up: -8 + 3 * wave(u + 0.3), tilt: 6 * wave(u + 0.2) });
    p.blink(blinks(t, 0.8, 2.7, 4.2));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, _u, a) => sit(p, a, keys(t, [[0, 1], [0.7, -0.04], [0.9, 0]])), { into: 'Idle' }),
  LieDown: clip('Let itself down', 'rest', 1.5, false, (p, t, _u, a) => {
    p.up -= 5 * hold(t, 0.1, 0.6, 0.7, 1.3);
    lie(p, a, keys(t, [[0.1, 0], [1.1, 1.0], [1.5, 1]]));
    p.shift('R3', { up: 0.3 * hold(t, 0.5, 0.6, 0.62, 0.74) }).shift('L2', { up: 0.3 * hold(t, 0.7, 0.8, 0.82, 0.94) });
    feel(p, { up: -6 * ramp(t, 0.4, 1.2) });
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    breathe(p, u * 2, 0.8);
    lie(p, a, 1);
    feel(p, { up: -6 });
    fidget(p, u, 3, 0.5);
    gaze(p, { left: 9 * wave(u), tilt: 5 * wave(u + 0.25) });
    p.blink(blinks(t, 0.7, 3, 4.9));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, u, a) => {
    lie(p, a, 1);
    asleep(p, keys(t, [[0, 0], [0.7, 0.4], [1.1, 0.2], [2.2, 1]]));
    fidget(p, u, 1, 0.4 * (1 - ramp(t, 0.6, 2)));
    p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.8, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => {
    lie(p, a, 1);
    asleep(p, 1);
    breathe(p, u, 1.8);
    feel(p, { up: 9 * hold(t, 3, 3.06, 3.1, 3.3) }, 'L').shift('R2', { up: 0.12 * hold(t, 1.4, 1.45, 1.48, 1.56) });
    p.blink(1);
  }),
  GetUp: clip('Get up', 'rest', 1.3, false, (p, t, _u, a) => {
    p.up += 6 * hold(t, 0.1, 0.5, 0.6, 1.1);
    lie(p, a, 1 - keys(t, [[0.1, 0], [0.9, 1.0], [1.3, 1]]));
    feel(p, { up: -6 * (1 - ramp(t, 0.2, 0.9)) + 8 * hold(t, 0.4, 0.7, 0.8, 1.2) });
  }, { into: 'Idle' }),

  EatStart: clip('Down to eat', 'eat', 0.8, false, (p, t, _u, a) => (bow(p, a, ramp(t, 0, 0.75), 0.3), void eats(p, a, ramp(t, 0.2, 0.8), 0)), { into: 'Eat' }),
  Eat: clip('Eat', 'eat', 3, true, (p, t, u, a) => {
    bow(p, a, 1, 0.3 + 0.03 * wave(u * 3));
    eats(p, a, 1, u);
    breathe(p, u * 2, 0.6);
    feel(p, { up: -8 + 5 * wave(u * 3), out: 6 * wave(u * 2) });
    p.blink(blinks(t, 1.2, 2.6));
  }),
  EatEnd: clip('Up from eating', 'eat', 0.8, false, (p, t, _u, a) => { const k = 1 - ramp(t, 0.1, 0.8); bow(p, a, k, 0.3); eats(p, a, k, t * 0.6); }, { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, a) => {
    bow(p, a, 1, 0.1 + 0.03 * wave(u * 6), 28);
    jaws(p, 0.2 + 0.14 * wave(u * 6));
    palps(p, { up: 8 * wave(u * 6) });
    feel(p, { up: 12, wave: 4, at: u * 2 });
    tail(p, { up: 4 + 2 * wave(u * 6 + 0.2) });
    breathe(p, u * 2, 0.5);
    if (armed(p)) lift(p, a.L, 'A', 1, { out: 0.4, up: 0.35 });
    p.blink(blinks(t, 1.4));
  }),
  Groom: clip('Clean itself', 'eat', 3.6, true, (p, t, u, a) => {
    // one after the other through its jaws, from the shin to the tip
    const m = crawlerOf(p.skel).mouth, h = (d: number) => hold(t, 0.1 + d, 0.4 + d, 1.35 + d, 1.65 + d);
    for (const [s, d, g] of [['L', 0, 1], ['R', 1.8, -1]] as const) {
      const k = h(d), pull = 0.5 - 0.5 * wave(clamp((t - d - 0.4) / 0.95, 0, 1) * 2 + 0.25), id = armed(p) ? s + 'A' : s + 1;
      bring(p, id, k, [0.0 + 0.13 * pull, m[1] + 0.02 + 0.1 * pull, m[2] + 0.13 + 0.05 * pull]);
      if (armed(p)) wrist(p, { out: -60 * k }, s), claws(p, 4, s);
      gaze(p, { left: 13 * k * g, tilt: 9 * k * g, up: -5 * k }, 0.3);
      feel(p, { up: 10 * k }, s);
    }
    jaws(p, 0.25 + 0.2 * wave(u * 9));
    palps(p, { up: 10 * wave(u * 9), curl: 10 });
    p.up += 5;
    breathe(p, u * 2, 0.6);
    p.blink(Math.max(0.35 * h(0), 0.35 * h(1.8)));
    void a;
  }),

  Call: clip('Rasp', 'voice', 1.8, false, (p, t, _u, a) => {
    const k = hold(t, 0.05, 0.3, 1.3, 1.7), rasp = k * wave(t * 11);
    p.up += 9 * k;
    p.y += 0.1 * k;
    tail(p, { up: -10 * k + 5 * rasp });
    jaws(p, 0.4 * k + 0.2 * rasp);
    feel(p, { up: 14 * k + 3 * rasp, curl: 10 * k });
    palps(p, { up: 20 * k + 8 * rasp });
    if (armed(p)) lift(p, a.L, 'A', 1, { up: 0.5 * k, out: 0.1 * k }), claws(p, 4 + 22 * k * Math.abs(wave(t * 2.5)));
  }, { marks: { call: 0.3 } }),

  Happy: clip('Happy', 'feel', 1.6, true, (p, _t, u, a) => {
    const b = Math.abs(wave(u * 2));
    p.y += 0.3 * b - 0.08;
    p.roll += 5 * wave(u * 2 + 0.12);
    p.left += 5 * wave(u + 0.1);
    tail(p, { up: 8, left: 13 * wave(u * 2) });
    feel(p, { up: 12, curl: 12, wave: 9, at: u * 2 });
    palps(p, { up: 20 * wave(u * 4) }, 'L');
    palps(p, { up: -20 * wave(u * 4) }, 'R');
    if (armed(p)) for (const [s, d] of [['L', 0], ['R', 0.5]] as const) point(p, s + 'A', 1, { way: 46, up: 30 + 16 * wave(u * 2 + d), far: 0.8 }), claws(p, 6 + 20 * Math.max(0, wave(u * 4 + d)), s);
    else for (const [s, d] of [['L', 0], ['R', 0.5]] as const) point(p, s + 1, smoothstep(-0.5, 0.2, wave(u * 2 + d)), { way: 58, up: 34 + 26 * wave(u * 2 + d), far: 0.86 });
    gaze(p, { up: 6, tilt: 9 * wave(u + 0.1) });
    p.blink(0.22);
  }),
  Scared: clip('Cower', 'feel', 2.4, true, (p, t, u, a) => {
    p.up -= 4;
    p.z -= 0.2;
    drawIn(p, 1, 0.26);
    tail(p, { up: -6, curl: -6 });
    squat(p, a, 0.8);
    p.x += 0.012 * wave(t * 12.5);
    p.roll += 0.8 * wave(t * 12.5);
    feel(p, { up: -14, out: 34, curl: -20, wave: 3, at: t * 10 });
    palps(p, { up: 24, curl: 30 });
    if (armed(p)) for (const s of ['L', 'R']) bring(p, s + 'A', 1, [0.1, crawlerOf(p.skel).mouth[1] + 0.05, crawlerOf(p.skel).mouth[2] + 0.12]);
    gaze(p, { up: 10, left: 8 * hold(t, 0.8, 0.88, 1.3, 1.4) - 8 * hold(t, 1.6, 1.68, 2, 2.1) }, 0.9);
    p.blink(0.12 + 0.6 * hold(t, 1.42, 1.48, 1.5, 1.58));
    breathe(p, u * 6, 0.6);
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.4, false, (p, t) => {
    const f = (d: number) => hold(t, 0.1 + d, 0.25 + d, 0.8 + d, 1.0 + d) * wave(t * 6 - d * 2);
    p.y += 0.1 * hold(t, 0, 0.2, 1, 1.3);
    p.roll += 11 * f(0.08);
    p.head({ tilt: 16 * f(0) });
    tail(p, { left: 12 * f(0.2) });
    feel(p, { up: 10 * f(0.1), curl: 14 * f(0.16) });
    palps(p, { up: 16 * f(0.05) });
    p.blink(hold(t, 0.1, 0.2, 0.85, 1));
  }),
  Stretch: clip('Stretch', 'feel', 2.8, false, (p, t) => {
    // the front down and its first legs far out; then the hind ones, one at a time
    const f = hold(t, 0.1, 0.8, 1.25, 1.8);
    p.up -= 13 * f;
    p.y += 0.12 * f;
    p.z -= 0.3 * f;
    if (!armed(p)) p.shift('F', { ahead: 0.5 * f });
    else for (const s of ['L', 'R']) point(p, s + 'A', f, { way: 62, up: 4, far: 0.96 });
    tail(p, { up: 14 * f });
    jaws(p, 0.8 * hold(t, 0.6, 0.9, 1.2, 1.6));
    feel(p, { up: 12 * f, curl: -14 * f });
    for (const [s, d] of [['L', 1.6], ['R', 2]] as const) point(p, s + crawlerOf(p.skel).walk.length / 2, hold(t, d, d + 0.25, d + 0.4, d + 0.7), { way: -66, up: -4, far: 0.94 });
    p.blink(hold(t, 0.5, 0.9, 1.3, 1.7));
  }),

  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    p.up += 20;
    p.y += 0.2;
    p.z -= 0.15;
    menace(p, 1, wave(u * 2));
    jaws(p, 0.8 + 0.12 * wave(t * 5));
    claws(p, 34 + 8 * wave(u * 2));
    palps(p, { up: 26, out: 14 });
    feel(p, { up: 8, out: 14, wave: 4, at: u * 3 });
    p.roll += 3 * wave(u);
    p.x += 0.1 * wave(u);
    tail(p, { up: -10 });
    gaze(p, { up: -8 });
    p.blink(0.22);
    breathe(p, u * 3, 0.6);
    void a;
  }),
  Attack: clip('Lunge and strike', 'fight', 1.05, false, (p, t) => {
    const w = hold(t, 0, 0.26, 0.29, 0.5), s = hold(t, 0.28, 0.5, 0.56, 1);
    p.z += -0.32 * w + 0.7 * s;
    p.y += 0.05 * w - 0.15 * s;
    p.up += 16 * w - 9 * s;
    if (armed(p)) for (const [i, d] of [['L', 0], ['R', 6]] as const) { point(p, i + 'A', Math.max(w, s), { way: lerp(30, 74, s), up: lerp(46, 2, s) + d, far: lerp(0.6, 0.96, s) }); claws(p, 40 * hold(t, 0.1, 0.28, 0.46, 0.51) + 4, i); }
    else for (const [i, d] of [['L', 0], ['R', 5]] as const) point(p, i + 1, hold(t, 0.02, 0.24, 0.5, 0.72), { way: lerp(44, 74, s) - d, up: lerp(62, -16, s) + d, far: lerp(0.8, 0.95, s) });
    jaws(p, hold(t, 0.12, 0.36, 0.45, 0.6) + 0.3 * hold(t, 0.6, 0.68, 0.72, 0.85));
    palps(p, { up: 24 * s });
    feel(p, { up: 8 * w, out: 16 * Math.max(w, s), curl: -12 * s });
    tail(p, { up: -8 * w + 7 * s });
    p.shift('H', { tip: 0 });
  }, { marks: { bite: 0.49 } }),
  Hurt: clip('Hit', 'fight', 0.75, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.09, 1], [0.26, 0.7], [0.6, -0.07], [0.75, 0]]);
    p.x -= 0.24 * k;
    p.z -= 0.2 * k;
    p.y -= 0.18 * k;
    p.roll += 13 * k;
    p.left += 9 * k;
    lift(p, a.L, 'L2', hold(t, 0, 0.08, 0.2, 0.45), { up: 0.7, out: 0.2 });
    if (armed(p)) lift(p, a.L, 'A', Math.max(0, k), { up: 0.4, out: -0.2 });
    else lift(p, a.L, 'L1', hold(t, 0, 0.08, 0.26, 0.5), { up: 0.9, out: 0.1 });
    feel(p, { up: -10 * k, out: 22 * k, curl: -16 * k });
    tail(p, { up: -8 * k, left: 10 * k });
    jaws(p, 0.6 * hold(t, 0, 0.08, 0.2, 0.4));
    p.blink(0.9 * hold(t, 0, 0.1, 0.25, 0.42));
  }),
  Die: clip('Fall on its back', 'fight', 2.2, false, (p, t, _u, a) => {
    // it staggers, is thrown over on its back with its legs drawn in; they are flung up, beat once more and curl in for good
    const sway = hold(t, 0, 0.16, 0.2, 0.4), k = keys(t, [[0.2, 0], [0.64, 0.46], [1.08, 1.03], [1.18, 0.985], [1.28, 1]]);
    p.roll -= 9 * sway;
    p.y -= 0.2 * sway;
    onBack(p, a, Math.max(0, k), -1, smoothstep(0.3, 1, k));
    // (over the knees of the legs on that side)
    p.y += ((0.24 * longOf(p.skel, 'L2')) / a.L) * Math.sin(Math.PI * clamp(k, 0, 1));
    dead(p, ramp(t, 0.2, 0.55), ramp(t, 1, 1.2) * (1 - ramp(t, 1.35, 1.95) + 0.25 * Math.max(0, ring(t - 1.35, 3, 0.6))));
    feel(p, { up: 12 * hold(t, 0, 0.15, 0.4, 0.8) - 14 * ramp(t, 0.8, 1.4), out: 16 * ramp(t, 0.8, 1.3) });
    jaws(p, 0.5 * ramp(t, 0.1, 0.3));
    p.blink(Math.max(0.9 * hold(t, 0.02, 0.12, 0.2, 0.32), ramp(t, 1.65, 2.02)));
  }, { into: 'Dead', marks: { fall: 1.08 }, tempo: false }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    onBack(p, a, 1);
    dead(p, 1, 0);
    feel(p, { up: -14, out: 16 });
    jaws(p, 0.5);
    p.blink(1);
  }),
});
function dead(p: APose, k: number, open: number): void {
  curlUp(p, k, open);
  if (armed(p)) for (const [s, w] of [['L', 30], ['R', 44]] as const) point(p, s + 'A', k, { way: w, up: lerp(-36, -6, open), far: 0.62 }), claws(p, 11, s);
  palps(p, { curl: -30 * k });
}
function asleep(p: APose, k: number): void {
  gaze(p, { up: -k, tilt: 6 * k }, 0);
  feel(p, { up: -13 * k, out: 14 * k, curl: -10 * k });
  palps(p, { up: 3 * k });
}
/** Its food brought up to its mouth in turns by the pincers or by what stands by its jaws, `k` of the way, `u` along a round of three bites. */
function eats(p: APose, a: ClipContext, k: number, u: number): void {
  const m = crawlerOf(p.skel).mouth;
  jaws(p, k * (0.35 + 0.35 * wave(u * 6)));
  palps(p, { up: k * 14 * wave(u * 6 + 0.1), curl: 12 * k }, 'L');
  palps(p, { up: -k * 14 * wave(u * 6 + 0.1), curl: 12 * k }, 'R');
  if (!armed(p)) { for (const [s, d] of [['L', 0], ['R', 0.5]] as const) p.shift(s + 1, { up: 0.16 * k * Math.max(0, wave(u * 3 + d)), out: -0.3 * k, ahead: -0.1 * k }); return; }
  for (const [s, d] of [['L', 0], ['R', 0.5]] as const) {
    // down to the ground, a pinch of it, up to the mouth
    const v = 0.5 - 0.5 * wave(u * 3 + d + 0.25), low = p.skel.at[p.skel.index[`${s === 'L' ? 'Left' : 'Right'}Wrist`]];
    bring(p, s + 'A', k, [lerp(0.2, 0.1, v), lerp(low.y * 0.62, m[1] + 0.02, v), lerp(m[2] + 0.16, m[2] + 0.1, v)]);
    wrist(p, { up: k * lerp(-26, 16, v), out: -k * lerp(24, 62, v) }, s);
    claws(p, 5 + 18 * k * hold((u * 3 + d) % 1, 0.05, 0.2, 0.25, 0.35), s);
  }
  void a;
}

/** For those with wings: `clips: alive({ ...FLYING, … })`. A game lifts it off the ground itself; here it hangs in the air where it stood. */
export const FLYING: Record<string, AnimalClip> = alive({
  OpenWings: clip('Open its wings', 'tricks', 2.4, false, (p, t) => {
    const k = keys(t, [[0.1, 0], [0.55, 1.06], [0.75, 0.97], [1, 1], [1.7, 1], [2.2, 0]]), w = hold(t, 0.4, 0.8, 1.5, 1.95);
    cases(p, k);
    wings(p, w, 0.12 * w * wave(t * 5));
    p.up += 5 * k;
    p.y += 0.1 * k;
    feel(p, { up: 10 * k, out: 8 * k });
    tail(p, { up: 4 * k });
    p.blink(blinks(t, 0.5, 1.9));
  }),
  TakeOff: clip('Take off', 'air', 1.2, false, (p, t, _u, a) => {
    const c = hold(t, 0.1, 0.42, 0.46, 0.6), k = ramp(t, 0.52, 0.95), { rate } = crawlerOf(p.skel).ways;
    cases(p, keys(t, [[0, 0], [0.32, 1.05], [0.45, 1]]));
    wings(p, ramp(t, 0.16, 0.42), beatAt(t - 1.2, rate) * ramp(t, 0.3, 0.45));
    p.y += -0.4 * c + 0.9 * k;
    aloft(p, a, k, { up: 12 * hold(t, 0.5, 0.7, 0.8, 1.2) });
    p.up -= 6 * c;
    feel(p, { up: 10 * c + 6 * k, out: 10 * k });
  }, { into: 'Fly', marks: { leave: 0.55 }, tempo: false }),
  Fly: clip('Fly', 'air', 1, true, (p, t, u, a) => {
    const { rate } = crawlerOf(p.skel).ways, b = beatAt(t, Math.round(rate));
    cases(p, 1 + 0.03 * b);
    wings(p, 1, b);
    p.y += 0.9 + 0.1 * wave(u) - 0.05 * b;
    p.x += 0.08 * wave(u + 0.25);
    aloft(p, a, 1, { up: 3 * wave(u + 0.2), bank: 4 * wave(u + 0.25) });
    feel(p, { up: 6 + 3 * wave(u * 2), out: 10 });
    palps(p, { up: -10 });
    tail(p, { up: -4 + 3 * wave(u + 0.4) });
    p.blink(blinks(t, 0.6));
  }, { speed: 9, tempo: false }),
  Hover: clip('Hang in the air', 'air', 2, true, (p, t, u, a) => {
    const { rate } = crawlerOf(p.skel).ways, b = beatAt(t, Math.round(rate));
    cases(p, 1);
    wings(p, 1, b);
    p.y += 0.9 + 0.22 * wave(u) - 0.05 * b;
    p.x += 0.2 * wave(u + 0.25);
    aloft(p, a, 1, { up: 12, bank: 6 * wave(u + 0.25) });
    gaze(p, { left: 10 * wave(u), up: -6 });
    feel(p, { up: 8 + 4 * wave(u * 2), out: 10 });
    p.blink(blinks(t, 0.7, 1.5));
  }, { tempo: false }),
  Land: clip('Land', 'air', 1.2, false, (p, t, _u, a) => {
    const k = 1 - ramp(t, 0.1, 0.5), hit = hold(t, 0.42, 0.54, 0.58, 0.85), shut = 1 - ramp(t, 0.62, 0.95), { rate } = crawlerOf(p.skel).ways;
    wings(p, shut, beatAt(t, rate) * (1 - ramp(t, 0.45, 0.62)));
    cases(p, 1 - keys(t, [[0.75, 0], [1.05, 1.03], [1.2, 1]]));
    p.y += 0.9 * k - 0.4 * hit;
    aloft(p, a, k, { up: 14 * hold(t, 0, 0.2, 0.3, 0.5) });
    feel(p, { up: 6 * k - 8 * hit, out: 10 * k });
    tail(p, { up: -4 * k });
    p.blink(blinks(t, 0.56));
  }, { into: 'Idle', marks: { touch: 0.48 }, tempo: false }),
});
/** Where in its beat a wing is, -1 to 1: quicker down than up. */
export const beatAt = (t: number, rate: number): number => { const v = t * rate - Math.floor(t * rate); return v < 0.44 ? Math.cos((Math.PI * v) / 0.44) : -Math.cos((Math.PI * (v - 0.44)) / 0.56); };
export { frames };
registerPlan('crawler', CRAWLER);
