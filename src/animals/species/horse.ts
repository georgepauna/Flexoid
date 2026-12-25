import { Matrix4, Vector3 } from 'three';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { carried, graze, QUADRUPED } from '../clips/quadruped';
import { gaitTime, stride } from '../gait';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { ball, box, facing, lathe } from '../../core/prims';
import { curve, Kit } from '../kit';
import { cells, cloud, edge, noise, patches, RGB, spots, stripes } from '../paint';
import { APose, blinks, LegPose, hold, keys, ramp, wave } from '../pose';
import { quadruped, QuadJoints, shaped, Skel, V3 } from '../skel';
import { AnimalClip, ClipContext, ClipKind, getSpecies, registerSpecies, Traits, WearDef } from '../types';
import { backLine, buckle } from '../wear';

const DEG = Math.PI / 180;
/** The head hangs forward and down, so many degrees; its forms are given along it (`a`, from the poll to the lips) and off it (`b`, to the forehead). */
const HANG = 47, HS = Math.sin(HANG * DEG), HC = Math.cos(HANG * DEG);
const headAt = (x: number, b: number, a: number): V3 => [x, b * HC - a * HS, b * HS + a * HC];
const HEAD: [number, number] = [1.0, 0.5], onHead = (x: number, b: number, a: number): V3 => { const p = headAt(x, b, a); return [p[0], p[1] + HEAD[0], p[2] + HEAD[1]]; };

/** A riding horse's bones as it stands, two metres to a unit: 0.8 at the withers. What a leg stands on is the fetlock: the pastern and the hoof are one piece under it. */
const JOINTS: QuadJoints = {
  body: [0.655, -0.03], loin: [0.675, -0.15], hips: [0.68, -0.26], chest: [0.64, 0.1],
  neck: [[0.665, 0.26], [0.765, 0.36], [0.865, 0.425], [0.95, 0.465]], head: HEAD, jaw: [onHead(0, -0.03, 0.075)[1], onHead(0, -0.03, 0.075)[2]],
  tail: [[0.755, -0.415], [0.715, -0.475], [0.64, -0.505], [0.545, -0.515], [0.445, -0.515], [0.345, -0.51], [0.25, -0.505]],
  fore: { x: 0.088, foot: 0.072, blade: [0.735, 0.2], shoulder: [0.535, 0.315], elbow: [0.445, 0.205], wrist: [0.25, 0.217], ball: [0.112, 0.205] },
  hind: { x: 0.085, foot: 0.076, hip: [0.635, -0.3], knee: [0.485, -0.215], hock: [0.32, -0.41], ball: [0.115, -0.4] },
  eye: onHead(0.05, 0.034, 0.112), ear: [onHead(0.031, 0.05, 0.008), onHead(0.043, 0.088, -0.014), onHead(0.036, 0.15, -0.044)],
};
const headOf = (t: Traits): number => 1.12 * t.body.head * (1 + 0.16 * t.toon);
/** Places of the head, to its size: to the side, off it, along it; what is ahead of the eyes goes with the length of its muzzle. */

const onHeadOf = (s: Skel, t: Traits) => { const j = s.j('Head'), hs = headOf(t), m = t.body.muzzle; return (x: number, b: number, a: number): V3 => { const p = headAt(x, b, a > 0.13 ? 0.13 + (a - 0.13) * (0.45 + 0.55 * m) : a); return [j[0] + p[0] * hs, j[1] + p[1] * hs, j[2] + p[2] * hs]; }; };
/** How thick its bones are. */
const bone = (k: Kit): number => 0.36 + 0.64 * k.b('bulk');
const headPlace = (k: Kit) => onHeadOf(k.skel, k.traits);

// ---- how it goes ------------------------------------------------------------------------------------------------------------------------------
/**
 * What stands on the ground in a pose is the fetlock; the hoof is under it on a pastern that gives. Weight on a leg
 * (`tip` under 0) lets the fetlock down with the hoof flat; as a leg leaves (`tip` over 0) pastern and hoof roll over
 * the toe, which stays where it is. Done last in every clip, on whatever the clip has asked.
 */
function hoofs(p: APose, L: number): void {
  for (const l of p.skel.legs) {
    const g = p.legs[l.id], fore = l.kind === 'fore', f = p.skel.j(l.toe), c = p.skel.j((l.side > 0 ? 'Left' : 'Right') + (fore ? 'Hoof' : 'HindHoof')), own = clamp(g.flat, 0, 1) * (1 - clamp(g.free, 0, 1)), roll = g.tip > 0 ? g.tip * 0.72 : 0;
    const v1 = [c[1] - f[1], c[2] - f[2]], v2 = [-c[1], 0.055], R = ([y, z]: number[], d: number) => { const s = Math.sin(d * DEG), k = Math.cos(d * DEG); return [y * k - z * s, y * s + z * k]; }, a = R(v1, g.tip), b = R(v2, roll);
    g.up += ((v1[0] + v2[0] - a[0] - b[0]) / L) * own;
    g.ahead += ((v1[1] + v2[1] - a[1] - b[1]) / L) * own;
    p.turn((l.side > 0 ? 'Left' : 'Right') + (fore ? 'Hoof' : 'HindHoof'), (roll - g.tip) * own + 0.3 * g.curl * (1 - own));
  }
}
const angle = (p: APose, names: string[], c: 'x' | 'y' | 'z'): number => names.reduce((a, n) => { const q = p.turns.get(n); return a + (q ? (2 * Math.atan2(q[c], q.w)) / DEG : 0); }, 0);
/** The mane, the forelock and the tail come after what they hang on: `q` is the pose a moment ago. */
function follow(p: APose, q: APose): void {
  const neck = ['Chest', ...p.skel.roles.neck], back = ['Loin', 'Hips'], d = (names: string[], c: 'x' | 'y' | 'z') => clamp(angle(p, names, c) - angle(q, names, c), -30, 30), up = clamp(p.up - q.up, -25, 25), left = p.left - q.left, roll = clamp(p.roll - q.roll, -30, 30), dy = clamp(p.y - q.y, -0.2, 0.2);
  const x = d(neck, 'x') - up, y = d(neck, 'y') + left, z = d(neck, 'z') + roll, lift = Math.max(0, -dy * 120 + Math.max(0, x) * 0.5);
  for (let i = 1; i <= 4; i++) { const k = 0.4 + 0.2 * i; p.turn(`Mane${i}`, -0.8 * x * k, 0, -0.9 * z * k + lift * 0.8 + Math.max(-3, -y * 0.8 * k)); }
  p.turn('Forelock', -clamp(lift * 1.2 + Math.abs(d(['Head'], 'x')) * 0.7, 0, 45), 0, -(d(['Head'], 'z') + z) * 0.8 - d(['Head'], 'y') * 0.6);
  const hx = d(back, 'x') - up, hy = d(back, 'y') + left;
  p.skel.roles.tail.forEach((b, i) => p.turn(b, (-0.16 * hx + dy * 26) * (i ? 1 : 0.6), -0.2 * hy, 0));
}
/** Any clip on this body. */
function own(c: AnimalClip): AnimalClip {
  return { ...c, fn: (p, t, u, a) => {
    c.fn(p, t, u, a);
    const q = new APose(p.skel), long = typeof c.length === 'string' ? gaitTime(a.gaits[c.length], a.leg) * (c.strides ?? 1) : a.length, du = 0.11 / long, v = c.loop ? (u - du + 1) % 1 : Math.max(0, u - du);
    c.fn(q, typeof c.length === 'string' ? v : v * a.length, v, a);
    follow(p, q);
    hoofs(p, a.L);
  } };
}
/** A gait with the weight coming down through it: each fetlock gives under its load, and the forehand and the croup rise in turn. */
function go(p: APose, a: ClipContext, name: string, u: number, o: Parameters<typeof stride>[3] & { drop?: number } = {}): void {
  const g = a.gaits[name], drop = (o.drop ?? ({ walk: 11, trot: 20, canter: 23, gallop: 27 } as Record<string, number>)[name] ?? 12) * (o.much ?? 1);
  stride(p, g, u, o);
  for (const l of p.skel.legs) { const at = (((u - (g.beats[l.id] ?? 0)) % 1) + 1) % 1 / g.down; if (at < 1) p.legs[l.id].tip -= drop * Math.sin(Math.PI * Math.min(1, at * 1.15)) * (1 - smoothstep(0.6, 0.85, at)); }
}
const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, tailRun: 26, curl: 0, wag: 5, wagRate: 0.5, ...a.manner });
/** The tail thrown to a side and back, as at a fly: `at` seconds, to its left or its right. */
const swish = (p: APose, t: number, at: number, side: number, much = 1): APose => {
  const k = hold(t, at, at + 0.22, at + 0.26, at + 0.85) * side * much, l = hold(t, at + 0.1, at + 0.36, at + 0.4, at + 1.05) * side * much;
  return p.tail({ left: 24 * k, sweep: 62 * l, up: 7 * Math.abs(k) });
};
/** A leg that is off the ground goes with the trunk, `k` of the way: call it when the trunk is where it will be. `o` is where the foot is from where it hangs under a standing body. */
function fly(p: APose, a: ClipContext, id: string, k: number, o: Partial<LegPose> = {}): void {
  for (const l of p.skel.legs) {
    if (l.id !== id && !(id.length === 1 && (id === 'F') === (l.kind === 'fore'))) continue;
    const hip = p.skel.j(l.bones[0]), root = p.skel.at[0], dz = (hip[2] - root.z) / a.L, dy = (hip[1] - root.y) / a.L, s = Math.sin(p.up * DEG), c = Math.cos(p.up * DEG), g = p.legs[l.id];
    Object.assign(g, o, { flat: 1 - k, up: (o.up ?? 0) + k * (p.y + dz * s + dy * (c - 1)), ahead: (o.ahead ?? 0) + k * (p.z + dz * (c - 1) - dy * s) });
  }
}
/** A hind leg let rest on the tip of its hoof, the hip over it sunk, `k` of the way. */
const cocked = (p: APose, id: 'HL' | 'HR', k: number): void => {
  const s = id === 'HL' ? 1 : -1;
  p.leg(id, { ahead: 0.1 * k, tip: 44 * k, up: -0.01 * k });
  p.hips(0, 0, -4.5 * s * k);
  p.x -= 0.035 * s * k;
};
/** Down on its breast with the legs folded, over on its left haunch, `f` of the forelegs and `h` of the hind ones. */
function couch(p: APose, f: number, h: number): void {
  const k = Math.min(f, h), a = smoothstep(0, 1, f), b = smoothstep(0, 1, h);
  p.lie = smoothstep(0.55, 1, k);
  p.sink = 0.03 * p.lie;
  p.roll += 7 * k;
  // (one foreleg stretched out before it, the other folded back under its own forearm)
  p.leg('FL', { flat: 1 - a, ahead: 0.74 * a, up: -0.1 * a + 0.2 * Math.sin(Math.PI * a), flex: 70 * Math.sin(Math.PI * a), out: 0.04 * a, curl: 30 * a });
  p.leg('FR', { flat: 1 - a, free: a, joints: [-4, 82, -158, -24], splay: 6 * a, out: 0.04 * a });
  p.leg('HL', { flat: 1 - b, lay: b, ahead: 0.44 * b, out: 0.24 * b, up: -0.15 * b, splay: 34 * b });
  p.leg('HR', { flat: 1 - b, lay: b, ahead: 0.62 * b, out: -0.02 * b, up: -0.15 * b, splay: 10 * b });
}
/** Up on its hind legs, `k` of the way; the forelegs folded before it. */
function rear(p: APose, k: number, up = 46): void {
  const d = smoothstep(0, 1, k);
  p.up += up * k;
  p.y += 0.2 * k;
  p.z -= 0.3 * k;
  p.hips(16 * k);
  p.spine({ arch: 8 * k });
  p.leg('H', { ahead: 0.1 * k, out: 0.05 * k });
  p.leg('F', { free: smoothstep(0.02, 0.3, k), joints: [lerp(4, 38, d), lerp(6, 32, d), lerp(-30, -88, d), -46] });
}
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });

const CLIPS: Record<string, AnimalClip | null> = {
  Idle: clip('Stand', 'stand', 8, true, (p, t, u, a) => {
    carried(p, a);
    // it rests one hind leg and then the other, and is never without an ear on something
    const l = hold(t, 0.6, 1.5, 3.4, 4.2), r = hold(t, 4.6, 5.5, 7.2, 7.95);
    cocked(p, 'HL', l);
    cocked(p, 'HR', r);
    p.breathe(u * 3);
    p.neck({ up: 2 * wave(u + 0.2) - 2 * (l + r), left: 5 * wave(u + 0.1) }).head({ left: 6 * wave(u + 0.04), tilt: 2 * wave(u * 2) });
    p.ears({ turn: 34 * hold(t, 1.2, 1.4, 2.6, 2.9), back: 14 * hold(t, 1.2, 1.4, 2.6, 2.9) }, 'L').ears({ turn: 40 * hold(t, 4.3, 4.45, 5.6, 5.9), back: 18 * hold(t, 4.3, 4.45, 5.6, 5.9) }, 'R');
    p.tail({ wave: M(a).wag * 0.4, at: u * 2, turns: 0.35 });
    swish(p, t, 2.9, 1);
    swish(p, t, 6.1, -1, 0.8);
    p.turn('Lip', 5 * hold(t, 3.6, 3.7, 3.9, 4.1));
    p.blink(blinks(t, 0.9, 3.3, 3.6, 6.4));
  }),
  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.15);
    p.neck({ up: -5 });
    go(p, a, 'walk', u);
    p.up += 0.9 * Math.cos(TAU * 2 * (u - 0.06));
    p.level(0.55);
    p.tail({ wave: 7, at: u, turns: 0.4 });
    p.ears({ back: 4 + 4 * wave(u * 2 + 0.1) });
  }),
  Trot: clip('Trot', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 0.6);
    p.neck({ up: 5 }).head({ up: -5 });
    go(p, a, 'trot', u);
    p.level(0.7);
    p.tail({ wave: 5, at: u, turns: 0.4, dip: 1.5 });
    p.ears({ back: 4 + 5 * wave(u * 2 + 0.2) });
  }),
  Canter: clip('Canter', 'move', 'canter', true, (p, _t, u, a) => {
    carried(p, a, 0.8);
    go(p, a, 'canter', u);
    p.level(0.6);
    // the leading side goes a little ahead
    p.spine({ left: -4 });
    p.tail({ dip: 2.5, at: u, turns: 0.4 });
    p.ears({ back: 8 + 8 * wave(u + 0.3) });
  }),
  Run: clip('Gallop', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -17 - M(a).neck * 0.5 }).head({ up: 16 });
    go(p, a, 'gallop', u);
    p.level(0.55);
    p.spine({ left: -3 });
    p.tail({ dip: 3, at: u, turns: 0.45 });
    for (let i = 1; i <= 4; i++) p.turn(`Mane${i}`, 26 + 7 * wave(u + 0.1 * i), 0, 9);
    p.turn('Forelock', -14);
    p.ears({ back: 30 + 8 * wave(u + 0.3) });
    p.jaw(5);
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    p.neck({ up: 7 }).head({ up: -9 });
    // in pairs, across, as a horse backs
    const g = { ...a.gaits.walk, beats: { HL: 0, FR: 0.04, HR: 0.5, FL: 0.54 }, bob: { much: 0.01, times: 2, at: 0 }, tip: 12 };
    stride(p, g, 1 - u, { much: 0.5 });
    p.level(0.7);
    p.ears({ back: 20 });
  }, { speed: -0.5 }),
  Sneak: null,
  SitDown: null,
  Sit: null,
  StandUp: null,
  Leap: clip('Jump over in the canter', 'move', 1.24, false, (p, t, _u, a) => {
    carried(p, a, 0.8);
    // off both hind legs at 0.34, over it round-backed, and down on one foreleg and then the other at 0.94
    const v = clamp((t - 0.34) / 0.6, 0, 1), rise = 4 * v * (1 - v), gather = hold(t, 0, 0.24, 0.28, 0.4), land = hold(t, 0.9, 1.02, 1.06, 1.24);
    p.y += -0.1 * gather + 0.98 * rise - 0.12 * land;
    p.up += keys(t, [[0, 0], [0.24, 15], [0.4, 26], [0.64, 2], [0.9, -23], [1.06, -6], [1.24, 0]]);
    p.spine({ arch: 10 * gather + 12 * hold(t, 0.4, 0.6, 0.68, 0.9) });
    p.neck({ up: keys(t, [[0, 0], [0.24, 7], [0.55, -24], [0.8, -12], [1.02, 10], [1.24, 0]]) }).head({ up: 9 * hold(t, 0.4, 0.55, 0.7, 0.95) });
    const f = hold(t, 0.16, 0.4, 0.68, 0.86), h = hold(t, 0.42, 0.62, 0.8, 1.02);
    fly(p, a, 'FL', hold(t, 0.14, 0.28, 0.86, 0.96), { up: 0.23 * f, ahead: keys(t, [[0, 0], [0.4, 0.1], [0.64, 0.12], [0.9, 0.3], [1.02, 0.12], [1.24, 0]]), flex: 118 * f, curl: 62 * f });
    fly(p, a, 'FR', hold(t, 0.16, 0.3, 0.95, 1.05), { up: 0.21 * f + 0.17 * hold(t, 0.8, 0.94, 0.95, 1.05), ahead: keys(t, [[0, 0], [0.4, 0.14], [0.64, 0.16], [0.92, 0.42], [1.04, 0.36], [1.24, 0]]), flex: 112 * f, curl: 62 * f });
    fly(p, a, 'H', hold(t, 0.36, 0.5, 0.98, 1.1), { up: 0.2 * h, ahead: keys(t, [[0, 0], [0.22, 0.24], [0.42, -0.5], [0.62, -0.42], [0.86, -0.3], [1.1, 0.34], [1.24, 0]]), tip: 40 * hold(t, 0.28, 0.36, 0.36, 0.44), curl: 56 * h });
    p.tail({ up: 22 * hold(t, 0.3, 0.5, 0.8, 1.2) });
    p.ears({ back: -12 + 34 * hold(t, 0.4, 0.6, 0.9, 1.2) });
  }, { tempo: false, speed: 5, marks: { leap: 0.34, land: 0.94 } }),
  Jump: clip('Jump', 'move', 1.3, false, (p, t, _u, a) => {
    carried(p, a, ramp(t, 0.2, 0.5));
    const v = clamp((t - 0.46) / 0.46, 0, 1), rise = 4 * v * (1 - v), crouch = hold(t, 0, 0.3, 0.36, 0.5), air = hold(t, 0.4, 0.52, 0.84, 0.93), land = hold(t, 0.88, 1.0, 1.05, 1.3), H = 0.56;
    p.y += -0.16 * crouch + H * rise - 0.13 * land;
    p.up += keys(t, [[0, 0], [0.3, 10], [0.48, 20], [0.7, 0], [0.9, -15], [1.06, -4], [1.3, 0]]);
    p.spine({ arch: 12 * crouch + 8 * land });
    p.neck({ up: 8 * crouch - 14 * hold(t, 0.46, 0.62, 0.72, 0.9) + 6 * land });
    const f = hold(t, 0.3, 0.54, 0.72, 0.88);
    fly(p, a, 'F', air, { up: 0.19 * f, ahead: keys(t, [[0.3, 0], [0.56, 0.1], [0.86, 0.16], [1, 0.05], [1.3, 0]]), flex: 105 * f, curl: 56 * air });
    fly(p, a, 'H', air, { up: 0.1 * hold(t, 0.6, 0.74, 0.8, 0.94), ahead: keys(t, [[0, 0], [0.3, 0.12], [0.52, -0.38], [0.76, -0.14], [0.94, 0.16], [1.3, 0]]), tip: 40 * hold(t, 0.38, 0.47, 0.47, 0.54), curl: 46 * air });
    p.level(0.4);
    p.tail({ up: 18 * hold(t, 0.44, 0.66, 0.8, 1.2) });
    p.ears({ back: -10 + 26 * hold(t, 0.4, 0.55, 0.9, 1.2) });
  }, { tempo: false, marks: { leap: 0.46, land: 0.92 } }),

  LieDown: clip('Lie down', 'rest', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    // the feet drawn together, the knees first, and the hindquarters let fall over to a side
    const f = ramp(t, 0.55, 1.5), h = ramp(t, 1.15, 2.2), g = hold(t, 0, 0.5, 0.6, 1.2);
    couch(p, f, h);
    p.shift('F', { ahead: -0.14 * g });
    p.shift('H', { ahead: 0.16 * g });
    p.y -= 0.1 * g + 0.62 * f;
    p.up -= 15 * hold(t, 0.6, 1.25, 1.35, 2.1);
    p.neck({ up: -16 * hold(t, 0.1, 0.8, 1.3, 2.2) }).level(0.6);
    p.ears({ back: 16 * hold(t, 0.4, 0.8, 1.8, 2.4) });
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 7, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.62;
    couch(p, 1, 1);
    p.breathe(u * 2, 1.2);
    p.neck({ left: 10 * wave(u), up: -6 + 3 * wave(u + 0.3) }).head({ left: 8 * wave(u), tilt: 4 * wave(u + 0.2) });
    p.tail({ sweep: 34, wave: 3, at: u });
    p.ears({ turn: 30 * hold(t, 1.4, 1.6, 2.6, 2.9), back: 12 * hold(t, 1.4, 1.6, 2.6, 2.9) }, 'R');
    p.blink(Math.max(0.2, blinks(t, 0.7, 2.9, 4.8)));
  }),
  GetUp: clip('Get up', 'rest', 2, false, (p, t, _u, a) => {
    carried(p, a);
    // the forelegs out before it first, a swing of the head, and then the whole weight heaved up behind
    const f = 1 - ramp(t, 0.1, 0.75), h = 1 - ramp(t, 0.75, 1.5);
    couch(p, f, h);
    p.y -= 0.62 * (1 - ramp(t, 0.35, 1.45));
    p.shift('F', { ahead: 0.3 * hold(t, 0.3, 0.75, 1, 1.6) });
    p.up += 17 * hold(t, 0.2, 0.75, 0.9, 1.45);
    p.neck({ up: keys(t, [[0, -6], [0.35, -20], [0.8, 14], [1.2, -8], [1.7, 3], [2, 0]]) }).level(0.4);
    p.ears({ back: 18 * hold(t, 0.1, 0.4, 1.2, 1.7) });
  }, { into: 'Idle' }),
  FallAsleep: clip('Doze off on its feet', 'rest', 3, false, (p, t, _u, a) => {
    carried(p, a);
    doze(p, keys(t, [[0, 0], [0.8, 0.45], [1.2, 0.3], [2.4, 1.03], [3, 1]]), a);
    p.blink(keys(t, [[0, 0], [0.6, 0.7], [1.1, 0.35], [2, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep on its feet', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    doze(p, 1, a);
    p.breathe(u * 2, 1.4);
    p.neck({ up: 1.5 * wave(u) - 5 * hold(t, 3.4, 4, 4.05, 4.4) });
    p.ears({ turn: 20 * hold(t, 2, 2.1, 2.3, 2.6) }, 'L');
    swish(p, t, 4.4, 1, 0.5);
    p.blink(1 - 0.35 * hold(t, 4, 4.2, 4.3, 4.8));
  }),

  EatStart: clip('Head down to graze', 'eat', 1.1, false, (p, t, _u, a) => (carried(p, a), graze(p, a, ramp(t, 0, 1.1))), { into: 'Eat' }),
  Eat: clip('Graze', 'eat', 6, true, (p, t, u, a) => {
    carried(p, a);
    // it gathers the grass with its lip, tears it off with a jerk, and moves on a step of its muzzle
    const pull = Math.max(hold(t, 0.9, 1, 1.02, 1.3), hold(t, 2.4, 2.5, 2.52, 2.8), hold(t, 4.7, 4.8, 4.82, 5.1));
    graze(p, a, 1, 0.025 + 0.05 * pull);
    p.jaw(4 + 4 * wave(t * 1.5));
    p.turn('Lip', 9 * wave(t * 2.5) * (1 - pull));
    p.head({ left: 6 * wave(u), tilt: 3 * wave(u * 2), up: 5 * pull });
    p.neck({ left: 12 * wave(u) });
    p.breathe(u * 3, 0.5);
    p.ears({ turn: 24 * hold(t, 1, 1.2, 1.9, 2.2) }, 'L').ears({ back: 14 * hold(t, 3.4, 3.5, 4, 4.3) }, 'R');
    swish(p, t, 0.8, 1);
    swish(p, t, 3.7, -1);
    p.blink(blinks(t, 0.6, 2.5, 4.4));
  }),
  EatEnd: clip('Head up again', 'eat', 1.1, false, (p, t, _u, a) => (carried(p, a), graze(p, a, 1 - ramp(t, 0, 1.1)), p.jaw(6 * wave(t * 1.8) * (1 - ramp(t, 0.8, 1.1)))), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    // sucked in between closed lips; the ears go with every gulp
    graze(p, a, 1, 0.03);
    const gulp = 0.5 + 0.5 * wave(t * 1.5);
    p.jaw(2 + 2.5 * gulp);
    p.head({ up: 1.4 * gulp });
    p.ears({ back: 3 + 13 * gulp });
    p.neck({ up: 1.2 * wave(t * 1.5 + 0.2) });
    p.breathe(u * 2, 0.6);
    p.tail({ wave: 3, at: u });
    swish(p, t, 2.2, -1, 0.7);
    p.blink(blinks(t, 1.4, 3.1));
  }),
  Call: clip('Neigh', 'voice', 2.1, false, (p, t, _u, a) => {
    carried(p, a);
    // the head thrown up, and the whole of it shaken by the voice as it runs down
    const k = hold(t, 0.1, 0.42, 1.35, 1.9), shake = hold(t, 0.4, 0.55, 1.2, 1.6) * wave(t * 8.5);
    p.neck({ up: 15 * k + 1.2 * shake }).head({ up: 19 * k + 1.5 * shake });
    p.up += 3.5 * k;
    p.jaw(21 * hold(t, 0.32, 0.5, 1.1, 1.55) + 3 * shake);
    p.turn('Lip', -12 * k);
    p.spine({ arch: -4 * hold(t, 0.1, 0.35, 0.4, 0.7) + 5 * hold(t, 0.5, 1.1, 1.2, 1.8) });
    p.ears({ back: -8 + 24 * hold(t, 0.4, 0.6, 1.2, 1.6) });
    p.tail({ up: 16 * k });
    p.leg('FR', { ahead: -0.06 * k });
    p.blink(0.35 * k);
  }, { marks: { call: 0.4 } }),
  Snort: clip('Snort', 'voice', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    const b = hold(t, 0, 0.45, 0.5, 0.62), k = hold(t, 0.5, 0.58, 0.9, 1.3), r = k * wave(t * 13);
    p.breathe(0.25 * b, 2.5);
    p.neck({ up: 5 * b - 11 * k }).head({ up: 6 * b - 8 * k, tilt: 1.6 * r });
    p.turn('Lip', -7 * r - 5 * k);
    p.jaw(3 * k + 2 * r);
    p.spine({ arch: 5 * k });
    p.ears({ back: 20 * k });
    p.blink(0.7 * hold(t, 0.5, 0.56, 0.8, 1));
  }, { marks: { call: 0.52 } }),
  Happy: clip('Toss its head and prance', 'feel', 1.7, true, (p, _t, u, a) => {
    carried(p, a, 0.7);
    const l = Math.max(0, wave(u)), r = Math.max(0, -wave(u));
    p.y += 0.035 * Math.abs(wave(u));
    p.up += 5 + 2.5 * wave(u * 2 + 0.1);
    p.leg('FL', { up: 0.32 * l, ahead: 0.1 * l, flex: 86 * l, curl: 50 * l, flat: 1 - l }).leg('FR', { up: 0.32 * r, ahead: 0.1 * r, flex: 86 * r, curl: 50 * r, flat: 1 - r });
    p.leg('HR', { up: 0.07 * l, tip: 30 * l }).leg('HL', { up: 0.07 * r, tip: 30 * r });
    p.neck({ up: 7 + 9 * wave(u * 2 + 0.2), left: 7 * wave(u) }).head({ up: -9 + 13 * wave(u * 2 + 0.1), tilt: 6 * wave(u + 0.1) });
    p.tail({ up: 14, wave: 9, at: u * 2 });
    p.ears({ back: -5 + 7 * wave(u * 2) });
  }),
  Scared: clip('Shy at something', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a, 0.5);
    // back on its haunches with its head high, all of it trembling, ready to go
    p.z -= 0.13;
    p.y -= 0.1;
    p.up += 7;
    p.hips(9);
    p.x += 0.004 * wave(t * 12.5);
    p.leg('F', { ahead: 0.2, out: 0.06 });
    p.leg('FR', { ahead: 0.08, up: 0.1 * hold(t, 1, 1.12, 1.2, 1.36), flex: 40 * hold(t, 1, 1.12, 1.2, 1.36) });
    p.neck({ up: 14 - M(a).neck * 0.4, left: 9 + 5 * wave(u) }).head({ up: 8 + 1.1 * wave(t * 12), left: -14 - 4 * wave(u) });
    p.look(-9);
    p.ears({ back: -14 + 30 * hold(t, 1.5, 1.6, 1.9, 2.1) });
    p.tail({ up: -16 - M(a).tail });
    p.turn('Lip', -6);
    p.jaw(3);
    p.breathe(u * 4, 1.2);
  }),
  Threaten: clip('Ears back and neck out', 'fight', 2, true, (p, t, u, a) => {
    carried(p, a);
    p.up -= 3;
    p.neck({ up: -24 - M(a).neck, left: 13 * wave(u) }).head({ up: 21, left: 7 * wave(u + 0.06), tilt: 5 * wave(u + 0.12) });
    p.jaw(5 + 5 * hold(t, 0.8, 0.9, 1, 1.15));
    p.turn('Lip', -13);
    p.ears({ back: 62 });
    p.leg('FL', { ahead: 0.08 });
    p.tail({ up: 8 });
    swish(p, t, 0.1, 1);
    swish(p, t, 1, -1);
    p.blink(0.25);
    p.breathe(u * 2);
  }),

  Nod: clip('Nod', 'tricks', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.3, 1.1, 1.45), n = Math.cos(TAU * 2.1 * (t - 0.1));
    p.neck({ up: k * (2 + 13 * n) }).head({ up: k * (-4 + 12 * Math.cos(TAU * 2.1 * (t - 0.17))) });
    p.up += 1.2 * k * n;
    p.ears({ back: 8 * k });
    p.blink(blinks(t, 0.35, 1.2));
  }),
  PawGround: clip('Paw the ground', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    // the foot lifted, thrown out and dragged back over the ground, three times
    const s = (t / 0.8) % 1, up = hold(s, 0, 0.22, 0.34, 0.5), fw = keys(s, [[0, -0.16], [0.36, 0.42], [0.5, 0.4], [0.86, -0.22], [1, -0.16]]);
    p.x -= 0.05;
    p.z -= 0.04;
    p.up += 2;
    p.leg('FL', { ahead: fw, up: 0.2 * up + 0.012, flex: 74 * up, curl: 40 * up, flat: 1 - 0.8 * up, tip: 20 * hold(s, 0.45, 0.6, 0.85, 1) });
    p.neck({ up: -9 + 2.5 * wave(t / 0.8), left: -5 }).head({ up: -5 + 3 * wave(t / 0.8 + 0.2) });
    p.ears({ back: -4 + 14 * hold(t, 1.2, 1.4, 1.9, 2.1) });
    p.tail({ wave: 5, at: u * 2 });
    p.breathe(u * 2);
    p.blink(blinks(t, 1.3));
  }),
  Kick: clip('Kick out behind', 'fight', 1.25, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.3, 0.32, 0.46), k = hold(t, 0.34, 0.46, 0.54, 0.82), land = hold(t, 0.8, 0.92, 0.96, 1.2);
    p.y += -0.07 * w + 0.1 * k - 0.06 * land;
    p.z += 0.1 * w + 0.12 * k;
    p.up += -3 * w - 21 * k;
    p.spine({ arch: 13 * w - 12 * k });
    p.neck({ up: -18 * Math.max(w, k), left: 12 * Math.max(w, k) }).head({ up: 6 * k, left: 16 * Math.max(w, k) });
    const s = hold(t, 0.38, 0.47, 0.5, 0.64);
    p.leg('H', { flat: 1 - k, up: 0.42 * hold(t, 0.32, 0.42, 0.62, 0.88), ahead: 0.12 * w - 0.1 * k, free: k, joints: [lerp(2, -78, s), lerp(-34, 58, s), lerp(30, -52, s), lerp(-60, -20, s)] });
    p.ears({ back: 56 * Math.max(w, k) });
    p.tail({ up: 34 * k });
    p.jaw(4 * k);
  }, { marks: { hit: 0.48 } }),
  Buck: clip('Buck', 'tricks', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    // a leap off all four with the back up and the head down, the heels thrown out over it, and down on stiff forelegs
    const v = clamp((t - 0.36) / 0.44, 0, 1), rise = 0.5 * 4 * v * (1 - v), w = hold(t, 0, 0.26, 0.3, 0.42), k = hold(t, 0.46, 0.62, 0.72, 0.95), land = hold(t, 0.78, 0.9, 0.96, 1.4), air = hold(t, 0.32, 0.42, 0.74, 0.82);
    p.y += -0.14 * w + rise + 0.06 * k - 0.1 * land;
    p.up += keys(t, [[0, 0], [0.28, 4], [0.44, 7], [0.68, -27], [0.86, -14], [1.1, 2], [1.5, 0]]);
    p.spine({ arch: 16 * w + 18 * hold(t, 0.34, 0.5, 0.8, 1.2), left: 7 * k });
    p.neck({ up: -34 * hold(t, 0.1, 0.5, 0.8, 1.35) }).head({ up: -16 * hold(t, 0.1, 0.5, 0.8, 1.35), tilt: 10 * k });
    fly(p, a, 'F', air, { up: 0.12 * hold(t, 0.6, 0.74, 0.77, 0.88), ahead: 0.06 * k, flex: 34 * hold(t, 0.36, 0.5, 0.55, 0.74), curl: 30 * air });
    fly(p, a, 'H', Math.max(air, hold(t, 0.4, 0.5, 0.78, 0.92)), { ahead: 0.16 * w, free: k, joints: [-66, 46, -46, -24] });
    p.tail({ up: 40 * k, sweep: 30 * k });
    p.ears({ back: 48 * hold(t, 0.1, 0.3, 0.9, 1.3) });
    p.blink(0.3 * k);
  }, { tempo: false, marks: { kick: 0.64, land: 0.8 } }),
  Rear: clip('Rear', 'fight', 2.5, false, (p, t, _u, a) => {
    carried(p, a, 0.4);
    const w = hold(t, 0, 0.32, 0.36, 0.6), k = keys(t, [[0.3, 0], [0.95, 1.04], [1.2, 0.98], [1.45, 1], [2.05, 0], [2.5, 0]]), land = hold(t, 1.98, 2.1, 2.16, 2.45), s = hold(t, 0.8, 1, 1.45, 1.7);
    p.y -= 0.12 * w + 0.09 * land;
    p.up -= 5 * w;
    p.hips(12 * w);
    p.shift('H', { ahead: 0.14 * w });
    rear(p, k);
    // the forelegs beat the air, one after the other
    p.legs.FL.joints[1] += 30 * s * wave(t * 1.9); p.legs.FL.joints[2] += 34 * s * wave(t * 1.9 - 0.15); p.legs.FL.joints[0] += 10 * s * wave(t * 1.9 + 0.1);
    p.legs.FR.joints[1] += 30 * s * wave(t * 1.9 + 0.45); p.legs.FR.joints[2] += 34 * s * wave(t * 1.9 + 0.3); p.legs.FR.joints[0] += 10 * s * wave(t * 1.9 + 0.55);
    p.neck({ up: -8 * w - 16 * k }).head({ up: -14 * k + 8 * s, tilt: 5 * s * wave(t) });
    p.jaw(15 * hold(t, 0.7, 0.9, 1.3, 1.6));
    p.ears({ back: 34 * hold(t, 0.2, 0.5, 1.6, 2.1) });
    p.tail({ up: 14 * k, wave: 6, at: t });
    p.leg('H', { tip: 0 });
  }, { marks: { top: 0.95, land: 2.02 } }),
  SwishTail: clip('Swish at the flies', 'tricks', 3, true, (p, t, u, a) => {
    carried(p, a);
    for (const [at, s] of [[0, 1], [0.7, -1], [1.5, 1.1]] as const) swish(p, t, at + 0.05, s, 1.15);
    p.breathe(u * 2);
    // the skin of the shoulder twitches, a hind foot stamps
    const st = hold(t, 1.7, 1.84, 1.86, 1.95);
    p.leg('HR', { up: 0.2 * st, flat: 1 - st, curl: 30 * st, ahead: 0.05 * st });
    p.turn('LeftBlade', 0, 0, 1.6 * hold(t, 0.6, 0.65, 0.9, 1) * wave(t * 9));
    p.neck({ left: 24 * hold(t, 1.9, 2.2, 2.4, 2.9), up: -7 * hold(t, 1.9, 2.2, 2.4, 2.9) }).head({ left: 22 * hold(t, 1.95, 2.25, 2.45, 2.9), tilt: 9 * hold(t, 0.3, 0.4, 0.6, 0.8) * wave(t * 5) });
    p.ears({ back: 26 * hold(t, 0.2, 0.3, 0.9, 1.1), out: 16 * hold(t, 0.3, 0.4, 0.6, 0.8) * Math.abs(wave(t * 5)) });
    p.blink(blinks(t, 0.5, 1.8));
  }),
  Flehmen: clip('Curl its lip at a scent', 'tricks', 3.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.3, 0.95, 2.3, 2.9), s = 1 + 0.12 * wave(t * 2.4);
    p.neck({ up: 7 * k, left: 5 * k * wave(t * 0.5) }).head({ up: 40 * k, tilt: 5 * k });
    p.turn('Lip', -62 * hold(t, 0.55, 1, 2.2, 2.6) * s);
    p.jaw(5 * k);
    p.ears({ back: 18 * k, out: 22 * k });
    p.blink(0.45 * k);
    p.breathe(0.6 * t, 1);
  }),
  Roll: clip('Roll on the ground', 'tricks', 5, false, (p, t, _u, a) => {
    carried(p, a);
    // down, over onto its back with its legs in the air, rubbing from side to side, and back
    const d = hold(t, 0, 0.9, 4.1, 5), over = keys(t, [[0.7, 0], [1.5, 95], [1.9, 180], [2.3, 160], [2.7, 196], [3.1, 164], [3.6, 90], [4.3, 0]]), k = smoothstep(20, 90, over);
    p.y -= 0.62 * d;
    couch(p, d, d);
    p.lie = smoothstep(0.7, 1, d);
    p.roll += over;
    // (its shoulder and its haunch stand out of the trunk it lies on)
    p.sink = 0.03 * p.lie - 0.2 * Math.sin(clamp(over * 1.5, 0, 180) * DEG);
    p.spine({ left: 13 * k * wave(t * 1.25), arch: -5 * k });
    const q = (n: number, x: number) => x + 13 * wave(t * 1.3 + n);
    for (const [id, n] of [['FL', 0], ['FR', 0.45], ['HL', 0.25], ['HR', 0.7]] as const) { const to = id[0] === 'F' ? [q(n, 14), q(n + 0.1, 40), q(n + 0.2, -92), -40] : [q(n, 24), q(n + 0.1, -46), q(n + 0.2, 52), -46], g = p.legs[id]; p.leg(id, { free: Math.max(k, g.free), joints: g.free ? to.map((v, i) => lerp(g.joints[i], v, k)) : to, splay: g.splay * (1 - k) }); }
    p.neck({ up: -8 * k, left: 11 * k * wave(t * 1.25 + 0.2) }).head({ up: 9 * k });
    p.jaw(4 * k);
    p.tail({ sweep: 26 * k * wave(t * 1.25) });
    p.ears({ back: 26 * d });
    p.blink(0.6 * k);
  }, { into: 'Idle' }),
  Piaffe: clip('Piaffe', 'tricks', 'piaffe', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    p.y -= 0.05;
    p.up += 5;
    p.hips(11);
    p.neck({ up: 7 }).head({ up: -17 });
    go(p, a, 'piaffe', u, { drop: 16 });
    p.shift('H', { ahead: 0.12 });
    p.tail({ wave: 7, at: u * 2 });
    p.ears({ back: 6 + 5 * wave(u * 2) });
  }, { speed: 0 }),
  SpanishWalk: clip('Spanish walk', 'tricks', 'spanish', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    p.neck({ up: 8 }).head({ up: -11 });
    go(p, a, 'spanish', u);
    p.up += 4;
    // each foreleg thrown out straight and high before it is set down
    for (const id of ['FL', 'FR']) {
      const at = (((u - a.gaits.spanish.beats[id]) % 1) + 1) % 1, v = clamp((at - 0.6) / 0.4, 0, 1), k = hold(v, 0.1, 0.5, 0.62, 0.98);
      p.legs[id].up += 0.62 * k;
      p.legs[id].ahead += 0.5 * k;
      p.legs[id].flex = 80 * hold(v, 0, 0.2, 0.25, 0.5);
      p.legs[id].curl *= 1 - k;
    }
    p.level(0.7);
    p.tail({ wave: 7, at: u });
    p.ears({ back: -4 });
  }),
  Bow: clip('Bow', 'tricks', 3, false, (p, t, _u, a) => {
    carried(p, a);
    // one knee under it and the other leg out ahead
    const k = keys(t, [[0, 0], [1, 1.04], [1.3, 1], [2, 1], [2.8, 0]]);
    p.up -= 21 * k;
    p.y -= 0.24 * k;
    p.z -= 0.16 * k;
    p.leg('FL', { ahead: 0.42 * k });
    p.leg('FR', { ahead: -0.16 * k, up: -0.04 * k + 0.12 * hold(t, 0.1, 0.4, 0.5, 0.9), flex: 82 * Math.max(0, k), flat: 1 - Math.max(0, Math.min(1, k)), curl: 40 * k });
    p.neck({ up: -10 * k }).head({ up: -24 * k });
    p.ears({ back: 10 * k });
    p.tail({ up: 10 * k });
    p.blink(0.8 * hold(t, 0.8, 1.2, 1.9, 2.2));
  }),
  Pull: clip('Pull a load', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    // leaning into the collar: low before, the hind legs pushing from far behind
    p.y -= 0.07;
    p.up -= 5;
    p.z += 0.07;
    p.neck({ up: -15 }).head({ up: -5 });
    go(p, a, 'walk', u, { much: 0.72, drop: 14 });
    p.shift('*', { ahead: -0.09 });
    p.spine({ arch: 5 });
    p.neck({ up: 4 * Math.cos(TAU * 2 * (u - 0.31)) });
    p.tail({ wave: 4, at: u });
    p.ears({ back: 13 });
  }, { speed: 0.72 }),
};
/** Asleep on its feet, `k` of the way: the head sunk, one hind leg at rest, the lip hanging. */
function doze(p: APose, k: number, a: ClipContext): void {
  cocked(p, 'HR', clamp(k, 0, 1));
  p.neck({ up: -(38 + M(a).neck) * k, left: 3 * k }).head({ up: (9 - M(a).head) * k });
  p.ears({ back: 14 * k, out: 30 * k, turn: 26 * k });
  p.jaw(3 * k);
  p.turn('Lip', 6 * k);
  p.tail({ up: -4 * k });
}
const ALL = Object.fromEntries(Object.entries({ ...QUADRUPED, ...CLIPS }).map(([n, c]) => [n, c && own(c)]));

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
type SkinAt = Skin | ((p: Vector3, f: number) => Skin);
type On = { p: Vector3; n: Vector3 };
/** A strap that lies flat on the skin along a line of places near it. Returns its points, for buckles and rings. */
function tape(k: Kit, channel: string, pts: (V3 | Vector3)[], o: { wide: number; thick: number; off?: number; n?: number; skin?: SkinAt; trunk?: boolean; free?: boolean; round?: boolean }): On[] {
  const c = curve(pts.map((p) => (Array.isArray(p) ? new Vector3(...p) : p))), n = o.n ?? k.n(pts.length * 5), off = o.off ?? 0.002, prof: [number, number][] = o.round ? [[-1, 0], [-0.9, 0.6], [-0.5, 1], [0.5, 1], [0.9, 0.6], [1, 0]] : [[-1, 0], [-1, 0.75], [-0.84, 1], [0.84, 1], [1, 0.75], [1, 0]];
  const on: On[] = Array.from({ length: n + 1 }, (_, i) => { const p = c(i / n), s = k.flesh.onto(p, o.trunk ?? true); return o.free ? { p, n: s.n } : s; }), P = new Float32Array(prof.length * (n + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [], t = new Vector3(), side = new Vector3();
  on.forEach((q, i) => {
    t.copy(on[Math.min(n, i + 1)].p).sub(on[Math.max(0, i - 1)].p).normalize();
    side.crossVectors(q.n, t).normalize();
    prof.forEach(([a, h], r) => { const p = q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, off + h * o.thick), m = (r * (n + 1) + i) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x, q.n.y, q.n.z], m); });
    skins.push(typeof o.skin === 'function' ? o.skin(q.p, i / n).slice() : o.skin ?? k.skinAt(q.p));
  });
  addGrid(k.sink(channel), prof.length, n + 1, P, (_r, i) => skins[i], { hint: H });
  return on.map((q) => ({ p: q.p.clone().addScaledVector(q.n, off + o.thick), n: q.n }));
}
/** A ring of wire. */
function hoop(k: Kit, channel: string, at: Vector3, axis: Vector3, r: number, wire: number, skin: Skin, flat = 1): void {
  const z = axis.clone().normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x);
  sweep(k.sink(channel), Array.from({ length: 16 }, (_, i) => at.clone().addScaledVector(x, Math.cos((i / 16) * TAU) * r).addScaledVector(y, Math.sin((i / 16) * TAU) * r * flat)), wire, skin, { closed: true, cols: 6, up: z });
}
/** A round-headed stud. */
const stud = (k: Kit, channel: string, q: On, r: number, skin: Skin, high = 0.5): void => ball(k.sink(channel), facing(q.p, q.n, [r, r, r * high]), skin, { rows: 5, cols: 8 });

/** What lies over the haunch and the shoulder goes with them a little, or they come out through it. */
const loose = (k: Kit) => (p: Vector3): Skin => mixSkin(k.trunkAt(p), k.skinAt(p), 0.35);
/** The same for a cloth that hangs over them: the lower, the more, most of all behind, where the thigh comes forward under it. */
const drape = (k: Kit) => { const top = k.need('saddle').at.y, z0 = k.need('saddle').at.z; return (p: Vector3): Skin => mixSkin(k.trunkAt(p), k.skinAt(p), lerp(0.3, p.z < z0 ? 0.85 : 0.6, smoothstep(top - 0.05, top - 0.2, p.y))); };
/** The outline of the trunk, with its shoulders and haunches, laid flat: how far along it (`z`) and how far down from the ridge of the back (`s`, over 0 on its left); past its widest place it hangs straight down. */
interface Back { at(z: number, s: number, hang?: boolean): On; z(f: number): number }
function backMap(k: Kit, from: number, to: number, n = 9): Back {
  const line = backLine(k, 0, 1, 12), mid = (z: number): number => { let i = 0; while (i < line.length - 2 && z > line[i + 1][2]) i++; return lerp(line[i][1], line[i + 1][1], clamp((z - line[i][2]) / (line[i + 1][2] - line[i][2]), 0, 1)); }, N = 44;
  const slices = Array.from({ length: n + 1 }, (_, i) => {
    const z = lerp(from, to, i / n), ring = k.ring([0, mid(z), z], [0, 0, 1], N, 0, true);
    return [1, -1].map((s) => {
      const path = Array.from({ length: N / 2 + 1 }, (_, j) => ring[(N + s * j) % N]), len = [0];
      let wide = 0;
      for (let j = 1; j < path.length; j++) { len.push(len[j - 1] + path[j].p.distanceTo(path[j - 1].p)); if (path[j].p.x * s > path[wide].p.x * s + 1e-5) wide = j; }
      return { path, len, wide };
    });
  });
  const one = (i: number, s: number, hang: boolean): On => {
    const { path, len, wide } = slices[i][s < 0 ? 1 : 0], d = Math.abs(s), g = s < 0 ? -1 : 1;
    if (hang && d > len[wide]) { const e = path[wide], y = d - len[wide]; return { p: e.p.clone().add(new Vector3(0.05 * y * g, -y, 0)), n: new Vector3(g, 0, 0).lerp(e.n, Math.max(0, 1 - y * 12)).normalize() }; }
    let j = 0;
    while (j < len.length - 2 && len[j + 1] < d) j++;
    const t = clamp((d - len[j]) / (len[j + 1] - len[j] || 1), 0, 1);
    return { p: path[j].p.clone().lerp(path[j + 1].p, t), n: path[j].n.clone().lerp(path[j + 1].n, t).normalize() };
  };
  return { z: (f) => lerp(from, to, f), at: (z, s, hang = false) => { const f = clamp((z - from) / (to - from), 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), a = one(i, s, hang), b = one(i + 1, s, hang), t = f - i; const p = a.p.lerp(b.p, t); p.z = z; return { p, n: a.n.lerp(b.n, t).normalize() }; } };
}
/** A piece of leather, cloth or plate on the back: `fn` says for its two ways (0 to 1 each) where it lies (`z`, `s`) and how high over the skin; its edges go down by `thick`. Returns its points. */
function panel(k: Kit, m: Back, channel: string, fn: (a: number, b: number) => [number, number, number], na: number, nb: number, thick: number, o: { hang?: boolean; hem?: string; hemWide?: number; skin?: (p: Vector3) => Skin } = {}): On[][] {
  const R = na + 3, C = nb + 3, P = new Float32Array(R * C * 3), H = new Float32Array(P.length), skins: Skin[] = [], out: On[][] = [];
  for (let i = 0; i < R; i++) {
    const row: On[] = [];
    for (let j = 0; j < C; j++) {
      const a = clamp((i - 1) / na, 0, 1), b = clamp((j - 1) / nb, 0, 1), rim = i === 0 || j === 0 || i === R - 1 || j === C - 1, [z, s, up] = fn(a, b), q = m.at(z, s, o.hang), p = q.p.clone().addScaledVector(q.n, rim ? up - thick : up), n = (i * C + j) * 3;
      P.set([p.x, p.y, p.z], n);
      H.set([q.n.x, q.n.y, q.n.z], n);
      skins.push((o.skin ?? loose(k))(q.p));
      if (!rim) row.push({ p, n: q.n });
    }
    if (row.length) out.push(row);
  }
  addGrid(k.sink(channel), R, C, P, (i, j) => skins[i * C + j], { hint: H });
  if (o.hem) {
    const e = [...out[0], ...out.slice(1).map((r) => r[nb]), ...out[na].slice(0, nb).reverse(), ...out.slice(1, na).reverse().map((r) => r[0])];
    sweep(k.sink(o.hem), e.map((q) => q.p.clone().addScaledVector(q.n, -thick * 0.4)), o.hemWide ?? thick * 0.8, (p) => (o.skin ?? loose(k))(p), { closed: true, cols: 6 });
  }
  return out;
}
/** Stirrups on their leathers, and where a rider's feet are. */
function stirrups(k: Kit, m: Back, z: number, from: number, off: number, wide: number, draw: (at: Vector3, s: 1 | -1, skin: Skin) => void): void {
  k.sides((s, side) => {
    const low = k.need('girth').at.y - k.need('girth').r * 0.95, pts: Vector3[] = [];
    let last = m.at(z, from * s);
    for (let i = 0; i <= 5; i++) { const q = m.at(z - 0.012 * (i / 5), s * (from + 0.055 * i), true); if (q.p.y < low + 0.05) break; last = q; pts.push(q.p.clone().addScaledVector(q.n, off)); }
    const foot = new Vector3(last.p.x + s * (off + 0.012), low, z - 0.012), skin = k.on('Body');
    pts.push(foot.clone().add(new Vector3(0, 0.05, 0)));
    tape(k, 'leather', pts, { wide, thick: 0.005, off: 0, free: true, skin, n: 12 });
    draw(foot, s, skin);
    k.anchor(`stirrup${side}`, { bone: 'Body', at: foot, up: [0, 1, 0], r: 0.03 });
  });
}
/** The places of the head all its straps go by: under the cheek to the bit, behind the ears, before them. */
const headstall = (k: Kit) => { const P = headPlace(k); return { P, along: new Vector3(...headAt(0, 0, 1)), up: new Vector3(...headAt(0, 1, 0)), hs: headOf(k.traits), H: k.on('Head'), poll: (s: number): V3[] => [P(0.045 * s, 0.02, -0.012), P(0.03 * s, 0.06, -0.024), P(0, 0.075, -0.03)], cheek: (s: number, end = 0.272): V3[] => [P(0.036 * s, -0.018, end), P(0.042 * s, -0.014, 0.2), P(0.056 * s, -0.012, 0.12), P(0.055 * s, -0.004, 0.05), P(0.048 * s, 0.012, 0.004)] }; };
/** The strap round the throat, from ear to ear. */
const lash = (k: Kit, channel: string, wide: number, thick: number): On[] => { const { P, along, up, H } = headstall(k); return k.strap(channel, P(0, -0.03, 0.03), along.clone().addScaledVector(up, 0.95), { wide, thick, off: 0.003, arc: [42, 318], skin: (p) => mixSkin(H, k.trunkAt(p), 0.4) }); };
/** A cloth's hem cut into scallops: how far in from it at `u`. */
const scallop = (u: number, n: number, deep: number): number => deep * (1 - Math.abs(Math.sin(u * n * Math.PI)));

const GEAR: WearDef[] = [
  {
    id: 'horse-saddle', label: 'Saddle', slot: 'back', about: 'A riding saddle on a quilted pad, with a girth and steel stirrups.',
    channels: { leather: { kind: 'leather', color: '#6b3a20' }, seat: { kind: 'leather', color: '#7d4726' }, pad: { kind: 'cloth', color: '#e9e2d2' }, hem: { kind: 'cloth', color: '#33506e' }, metal: { kind: 'metal', color: '#c4c6c6' } },
    build(k) {
      const z0 = k.need('saddle').at.z, W = k.need('saddle').r / 0.14, m = backMap(k, z0 - 0.17, z0 + 0.16), D = 0.34 * W, padT = 0.009;
      panel(k, m, 'pad', (a, b) => { const s = lerp(-1, 1, b), f = Math.abs(s); return [z0 + lerp(-0.14, 0.13, a) + 0.03 * f * f , s * D * 0.86, padT + 0.003 * Math.sin(a * 30) * Math.sin(f * 26)]; }, 14, 26, padT, { hem: 'hem', hemWide: 0.0065 });
      // the flaps, cut forward for the knee
      for (const s of [1, -1]) panel(k, m, 'leather', (a, b) => { const w = Math.sqrt(Math.sin(Math.PI * clamp(0.12 + 0.76 * b, 0, 1))); return [z0 + 0.022 * W + 0.035 * b * W + (a - 0.5) * 0.185 * W * (0.78 + 0.32 * w) * (b > 0.75 ? Math.sqrt(Math.max(0.12, 1 - ((b - 0.75) / 0.25) ** 2)) : 1), s * lerp(0.05, 0.28, b) * W, padT + 0.009 + 0.006 * smoothstep(0.75, 0.95, a) * smoothstep(0.35, 0.6, b)]; }, 9, 12, 0.007);
      // the seat: a dip between the pommel and the cantle
      const high = (a: number) => keys(a, [[0, 0.068], [0.14, 0.066], [0.5, 0.026], [0.86, 0.044], [1, 0.05]]), half = (a: number) => W * keys(a, [[0, 0.055], [0.18, 0.112], [0.4, 0.1], [0.75, 0.05], [1, 0.034]]);
      panel(k, m, 'seat', (a, b) => { const s = lerp(-1, 1, b); return [z0 + W * lerp(-0.135, 0.115, a) + W * 0.02 * s * s * (a < 0.5 ? 1 : -0.6), s * half(a), padT + 0.004 + high(a) * Math.pow(1 - 0.86 * s * s, 0.6)]; }, 16, 12, 0.012);
      const g = k.need('girth'), belt = k.strap('leather', [0, g.at.y, z0 + 0.045 * W], [0, 0, 1], { wide: 0.044, thick: 0.007, off: 0.002, arc: [66, 294] });
      for (const i of [Math.round(belt.length * 0.09), Math.round(belt.length * 0.91)]) buckle(k, 'metal', belt[i], 0.032, new Vector3(0, 1, 0), k.trunkAt(belt[i].p));
      stirrups(k, m, z0 + 0.03 * W, 0.075 * W, padT + 0.02, 0.018, (at, s, skin) => {
        const o = (x: number, y: number) => at.clone().add(new Vector3(0, y, x));
        void s;
        sweep(k.sink('metal'), [o(-0.029, 0), o(-0.028, 0.022), o(-0.018, 0.046), o(0, 0.056), o(0.018, 0.046), o(0.028, 0.022), o(0.029, 0)], 0.0036, skin, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
        box(k.sink('metal'), new Matrix4().setPosition(at), [0.03, 0.006, 0.062], skin);
      });
      const top = m.at(z0 - 0.005, 0);
      k.anchor('rider', { bone: 'Body', at: top.p.add(new Vector3(0, padT + 0.03, 0)), r: 0.1 });
    },
  },
  {
    id: 'horse-western', label: 'Stock saddle', slot: 'back', about: 'A working saddle with a horn, square skirts, wooden stirrups and a woven blanket under it.',
    channels: { leather: { kind: 'leather', color: '#8a5a30' }, seat: { kind: 'leather', color: '#5d3a22' }, blanket: { kind: 'stripe', color: '#b5492f' }, hem: { kind: 'cloth', color: '#ead8ac' }, wood: { kind: 'leather', color: '#a37a4a' }, metal: { kind: 'metal', color: '#c9b27a' } },
    build(k) {
      const z0 = k.need('saddle').at.z - 0.01, W = k.need('saddle').r / 0.14, m = backMap(k, z0 - 0.2, z0 + 0.17), T = 0.01;
      panel(k, m, 'blanket', (a, b) => [z0 + lerp(-0.18, 0.145, a), lerp(-1, 1, b) * 0.28 * W, T], 14, 24, T, { hem: 'hem', hemWide: 0.0075 });
      const skirt = panel(k, m, 'leather', (a, b) => { const s = lerp(-1, 1, b), e = smoothstep(0.8, 1, Math.abs(s)); return [z0 + lerp(-0.165 + 0.03 * e, 0.12 - 0.03 * e, a), s * 0.215 * W, T + 0.009]; }, 14, 20, 0.008);
      for (let i = 1; i < skirt.length - 1; i += 2) for (const j of [1, skirt[0].length - 2]) stud(k, 'metal', skirt[i][j], 0.0036, k.trunkAt(skirt[i][j].p));
      const high = (a: number) => keys(a, [[0, 0.105], [0.1, 0.1], [0.36, 0.036], [0.62, 0.03], [0.86, 0.066], [1, 0.06]]), half = (a: number) => W * keys(a, [[0, 0.09], [0.16, 0.118], [0.45, 0.098], [0.8, 0.08], [1, 0.066]]);
      panel(k, m, 'seat', (a, b) => { const s = lerp(-1, 1, b); return [z0 + W * lerp(-0.135, 0.1, a) + W * 0.022 * s * s * (a < 0.5 ? 1 : -0.8), s * half(a), T + 0.01 + high(a) * Math.pow(1 - 0.86 * s * s, 0.55)]; }, 18, 12, 0.014);
      // the horn
      const f = m.at(z0 + W * 0.082, 0), b = k.on('Body'), h0 = f.p.clone().add(new Vector3(0, T + 0.07, 0)), h1 = h0.clone().add(new Vector3(0, 0.05, 0.012));
      k.spike('leather', [h0, h0.clone().lerp(h1, 0.5), h1], 0.0135, b, { tip: 0.8, cols: 10 });
      ball(k.sink('seat'), facing(h1, new Vector3(0, 1, 0.22), [0.026, 0.026, 0.009]), b, { rows: 6, cols: 14 });
      // the fenders, wide leather for the rider's leg, and stirrups of bent wood
      for (const s of [1, -1]) panel(k, m, 'leather', (a, c) => [z0 + 0.012 + (a - 0.5) * 0.1 * W * (0.55 + 0.55 * Math.sin(Math.PI * clamp(0.1 + c * 0.85, 0, 1))), s * lerp(0.08, 0.3, c) * W, T + 0.021], 6, 12, 0.007, { hang: true });
      stirrups(k, m, z0 + 0.024, 0.1 * W, T + 0.026, 0.026, (at, _s, skin) => {
        const o = (x: number, y: number) => at.clone().add(new Vector3(0, y, x));
        sweep(k.sink('wood'), [o(-0.028, 0.004), o(-0.034, 0.028), o(-0.022, 0.054), o(0, 0.06), o(0.022, 0.054), o(0.034, 0.028), o(0.028, 0.004)], () => [0.0045, 0.02], skin, { cols: 8, caps: true, up: new Vector3(0, 1, 0) });
        box(k.sink('wood'), new Matrix4().setPosition(at), [0.044, 0.011, 0.066], skin);
      });
      const g = k.need('girth'), belt = k.strap('hem', [0, g.at.y, z0 + 0.075 * W], [0, 0, 1], { wide: 0.05, thick: 0.009, off: 0.002, arc: [74, 286] });
      for (const i of [1, belt.length - 2]) hoop(k, 'metal', belt[i].p.clone().add(new Vector3(0, 0.012, 0)).addScaledVector(belt[i].n, 0.012), belt[i].n, 0.02, 0.0035, k.trunkAt(belt[i].p));
      // a coil of rope by the horn
      const c = m.at(z0 + 0.075 * W, -0.14 * W), n = c.n, x = new Vector3(0, 0, 1), y = new Vector3().crossVectors(n, x);
      sweep(k.sink('hem'), Array.from({ length: 61 }, (_, i) => { const q = (i / 60) * TAU * 4, r = 0.04 + 0.0035 * Math.sin(i * 1.7); return c.p.clone().addScaledVector(n, 0.034 + 0.0025 * (i / 15)).addScaledVector(x, Math.cos(q) * r).addScaledVector(y, Math.sin(q) * r * 1.15 - 0.035); }), 0.0042, b, { cols: 6, caps: true, up: n });
      const top = m.at(z0 - 0.01, 0);
      k.anchor('rider', { bone: 'Body', at: top.p.add(new Vector3(0, T + 0.042, 0)), r: 0.1 });
    },
  },
  {
    id: 'horse-panniers', label: 'Panniers', slot: 'back', about: 'Two wicker baskets on a wooden pack saddle, for a load of anything.',
    channels: { wicker: { kind: 'braid', color: '#b98d50' }, rim: { kind: 'braid', color: '#8f6834' }, wood: { kind: 'leather', color: '#8a6238' }, blanket: { kind: 'felt', color: '#7a6a58' }, hem: { kind: 'cloth', color: '#4f4237' }, leather: { kind: 'leather', color: '#5a3a24' }, metal: { kind: 'metal', color: '#b0a58c' }, load: { kind: 'plastic', color: '#c2412f' } },
    build(k) {
      const z0 = k.need('saddle').at.z - 0.02, r = k.need('saddle').r, W = r / 0.14, m = backMap(k, z0 - 0.17, z0 + 0.15), b = k.on('Body'), T = 0.012;
      panel(k, m, 'blanket', (a, c) => [z0 + lerp(-0.155, 0.13, a), lerp(-1, 1, c) * 0.26 * W, T], 12, 22, T, { hem: 'hem', hemWide: 0.007 });
      // two pairs of crossed boards on two long ones
      const crossAt = (z: number) => { const t = m.at(z, 0).p, l = m.at(z, 0.13 * W), q = m.at(z, -0.13 * W); for (const [a, e] of [[l, -1], [q, 1]] as const) { const from = a.p.clone().addScaledVector(a.n, T + 0.008), d = new Vector3(e * 0.055 * W, t.y + 0.068, z); sweep(k.sink('wood'), [from, from.clone().lerp(d, 0.5), d], () => [0.0075, 0.017], b, { cols: 8, caps: true, up: new Vector3(0, 0, e) }); } return t; };
      for (const z of [z0 + 0.085, z0 - 0.105]) crossAt(z);
      for (const s of [1, -1]) panel(k, m, 'wood', (a, c) => [z0 - 0.01 + lerp(-0.13, 0.125, a), s * lerp(0.075, 0.13, c) * W, T + 0.011], 8, 3, 0.01);
      k.sides((s) => {
        const h = m.at(z0 - 0.01, s * 0.24 * W, true), R = 0.078 * Math.sqrt(W), H = 0.19, c = new Vector3(h.p.x + s * (R + 0.018), h.p.y - 0.035, z0 - 0.01), M4 = new Matrix4().makeScale(1, 1, 1.42).setPosition(c), warp = (p: Vector3) => { p.x += 0; };
        lathe(k.sink('wicker'), [[0.001, -H * 0.5], [R * 0.74, -H * 0.5], [R * 0.8, -H * 0.44], [R * 0.9, -H * 0.1], [R, H * 0.3], [R * 1.04, H * 0.5], [R * 0.94, H * 0.5], [R * 0.86, H * 0.2], [0.001, H * 0.16]], M4, b, { cols: k.n(22), warp });
        for (const [y, f, w] of [[0.5, 1.0, 0.0095], [0.16, 0.985, 0.0055], [-0.2, 0.9, 0.0055], [-0.47, 0.79, 0.007]]) sweep(k.sink('rim'), Array.from({ length: 24 }, (_, i) => new Vector3(c.x + Math.cos((i / 24) * TAU) * R * f, c.y + H * y, c.z + Math.sin((i / 24) * TAU) * R * f * 1.42)), w, b, { closed: true, cols: 6 });
        // apples
        for (let i = 0; i < 9; i++) { const q = i * 2.4, f = i ? 0.62 * R * Math.sqrt((i % 5) / 5 + 0.2) : 0; k.bead('load', [c.x + Math.cos(q) * f, c.y + H * 0.36 + 0.014 * (i % 3), c.z + Math.sin(q) * f * 1.35], 0.0245, b, { rows: 7, cols: 10 }); }
        for (const z of [z0 + 0.085, z0 - 0.105]) { const top = m.at(z, 0).p.clone().add(new Vector3(s * 0.03 * W, 0.055, 0)), out = new Vector3(c.x + s * R * 0.55, c.y + H * 0.5, z), low = new Vector3(c.x + s * R * 1.0, c.y - H * 0.1, z * 0.9 + c.z * 0.1); sweep(k.sink('leather'), [top, new Vector3((top.x + out.x) / 2, (top.y + out.y) / 2 + 0.012, z), out, low].map((p) => p), () => [0.0035, 0.011], b, { cols: 8, caps: true, up: new Vector3(s, 0.4, 0) }); }
      });
      const g = k.need('girth'), belt = k.strap('leather', [0, g.at.y, z0 + 0.075], [0, 0, 1], { wide: 0.036, thick: 0.006, off: 0.002, arc: [60, 300] });
      buckle(k, 'metal', belt[2], 0.03, new Vector3(0, 1, 0), k.trunkAt(belt[2].p));
    },
  },
  {
    id: 'horse-saddlebags', label: 'Saddlebags', slot: 'body', about: 'Two buckled bags behind the saddle and a blanket rolled on top.',
    channels: { leather: { kind: 'leather', color: '#7a4f2c' }, strap: { kind: 'leather', color: '#4a2e1c' }, roll: { kind: 'stripe', color: '#5f7a5c' }, metal: { kind: 'metal', color: '#c9b27a' } },
    build(k) {
      const z1 = k.need('saddle').at.z - 0.225, r = k.need('saddle').r, W = r / 0.14, m = backMap(k, z1 - 0.09, z1 + 0.09, 5);
      panel(k, m, 'leather', (a, b) => [z1 + lerp(-0.045, 0.05, a), lerp(-1, 1, b) * 0.19 * W, 0.006], 5, 20, 0.006);
      for (const s of [1, -1]) {
        // the bag swells out of its own back; the flap lies over it
        const bulge = (a: number, b: number) => 0.012 + 0.052 * Math.pow(Math.sin(Math.PI * clamp(a, 0, 1)), 0.45) * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.86 * b, 0, 1)), 0.5);
        panel(k, m, 'leather', (a, b) => [z1 + (a - 0.5) * 0.155, s * lerp(0.12, 0.31, b) * W, bulge(a, b)], 10, 12, 0.02, { hang: true });
        const flap = panel(k, m, 'strap', (a, b) => [z1 + (a - 0.5) * 0.162, s * (lerp(0.112, 0.225, b) - 0.03 * b * (2 * a - 1) ** 2) * W, bulge(lerp(0.03, 0.97, a), 0.6 * b + 0.02) + 0.006], 10, 8, 0.006, { hang: true });
        void flap;
        for (const a of [0.24, 0.76]) { const pts = [0.42, 0.55, 0.68, 0.8].map((b) => { const q = m.at(z1 + (a - 0.5) * 0.155, s * lerp(0.12, 0.31, b) * W, true); return q.p.addScaledVector(q.n, bulge(a, b) + 0.009); }), t = tape(k, 'strap', pts, { wide: 0.015, thick: 0.004, off: 0, free: true, skin: (p) => k.trunkAt(p), n: 6 }); buckle(k, 'metal', { p: t[3].p, n: new Vector3(s, 0, 0) }, 0.019, new Vector3(0, 1, 0), k.trunkAt(t[3].p)); }
      }
      const c = m.at(z1 + 0.0, 0).p.add(new Vector3(0, 0.04, 0)), b = k.trunkAt(c);
      sweep(k.sink('roll'), Array.from({ length: 9 }, (_, i) => { const x = ((i / 8) * 2 - 1) * 0.15 * W; return new Vector3(c.x + x, c.y - 1.6 * x * x / W, c.z); }), 0.034, b, { cols: 14, caps: true, up: new Vector3(0, 1, 0) });
      for (const x of [-0.075, 0.075]) sweep(k.sink('strap'), Array.from({ length: 16 }, (_, i) => new Vector3(x * W, c.y - 1.6 * x * x * W + Math.cos((i / 16) * TAU) * 0.0365, c.z + Math.sin((i / 16) * TAU) * 0.0365)), () => [0.003, 0.008], b, { closed: true, cols: 6, up: new Vector3(1, 0, 0) });
      const g = k.strap('strap', [0, k.need('girth').at.y + 0.02, z1 + 0.03], [0, 0, 1], { wide: 0.024, thick: 0.005, arc: [85, 275] });
      void g;
    },
  },
  {
    id: 'horse-rug', label: 'Stable rug', slot: 'body', about: 'A quilted rug from the withers to the tail, buckled over the breast.',
    channels: { cloth: { kind: 'check', color: '#4f6b53' }, hem: { kind: 'cloth', color: '#d8b456' }, strap: { kind: 'cloth', color: '#d8b456' }, metal: { kind: 'metal', color: '#b9b3a4' } },
    build(k) {
      const m = backMap(k, k.j('Hips')[2] - 0.13, k.j('LeftUpperArm')[2] - 0.0, 14), D = 0.44 * Math.min(1.25, k.need('girth').r / 0.13), T = 0.011;
      const out = panel(k, m, 'cloth', (a, b) => { const s = lerp(-1, 1, b), f = Math.abs(s); return [m.z(a) + 0.02 * f * (a > 0.9 ? 1 : 0), s * D * (1 - 0.1 * smoothstep(0.82, 1, a) * 1), T + 0.003 * Math.max(Math.cos(a * 38), Math.cos(f * 24)) + 0.03 * Math.exp(-(((a - 0.32) / 0.22) ** 2)) * smoothstep(0.3, 0.6, f)]; }, 26, 32, T, { hang: true, skin: drape(k), hem: 'hem', hemWide: 0.008 }), last = out[out.length - 1], nb = last.length - 1;
      // over the breast, two straps
      const sh = k.j('LeftUpperArm'), L = (i: number) => last[i].p;
      for (const u of [0.24, 0.4]) { const a = L(Math.round(nb * (1 - u * 0.62))), b = L(Math.round(nb * u * 0.62)), y = (a.y + b.y) / 2, f = k.flesh.hit([0, y - 0.01, sh[2] - 0.05], [0, 0, 1], 0.6, true), t = f ? tape(k, 'strap', [a, new Vector3(a.x * 0.72, y - 0.004, lerp(a.z, f.z, 0.72)), f.clone().add(new Vector3(0, 0, 0.004)), new Vector3(b.x * 0.72, y - 0.004, lerp(b.z, f.z, 0.72)), b], { wide: 0.026, thick: 0.006, off: 0.006, skin: (p) => k.trunkAt(p) }) : []; if (t.length) buckle(k, 'metal', t[Math.round(t.length * 0.4)], 0.03, new Vector3(1, 0, 0), k.trunkAt(t[Math.round(t.length * 0.4)].p)); }
      const g = k.need('girth'); for (const dz of [-0.02, -0.17]) k.strap('strap', [0, g.at.y + 0.01, g.at.z + dz], [0, 0, 1], { wide: 0.026, thick: 0.005, off: T + 0.006, arc: [128, 232] });
    },
  },
  {
    id: 'horse-caparison', label: 'Caparison', slot: 'body', about: 'A knight\'s horse in cloth from the ears to the hocks, in two colours by halves.',
    channels: { cloth: { kind: 'cloth', color: '#a8322d' }, other: { kind: 'cloth', color: '#e8c04a' }, hem: { kind: 'cloth', color: '#2f2a3a' } },
    build(k) {
      const z1 = k.j('Hips')[2] - 0.155, z2 = k.j('LeftUpperArm')[2] + 0.03, m = backMap(k, z1, z2, 14), top = k.need('saddle').at.y, long = top - 0.24, T = 0.015, mid = lerp(z1, z2, 0.5), hangs = drape(k);
      // four quarters, each a piece of its own, their hems in scallops
      for (const s of [1, -1]) for (const h of [0, 1]) panel(k, m, (s > 0) === (h === 0) ? 'cloth' : 'other', (a, b) => { const z = h ? lerp(mid, z2, a) : lerp(z1, mid, a), u = (z - z1) / (z2 - z1); return [z, s * (b * (long - scallop(u, 9, 0.045)) + 0.0004), T + 0.02 * smoothstep(0.5, 1, b) + 0.008 * Math.sin(u * 40) * smoothstep(0.4, 1, b) + 0.014 * h * Math.exp(-(((a - 0.9) / 0.14) ** 2)) * smoothstep(0.2, 0.5, b) + 0.034 * h * smoothstep(0.3, 0.62, a) * (1 - smoothstep(0.25, 0.5, b)) + 0.034 * (1 - h) * Math.exp(-(((a - 0.6) / 0.35) ** 2)) * smoothstep(0.15, 0.5, b)]; }, 18, 18, T, { hang: true, skin: hangs });
      sweep(k.sink('hem'), Array.from({ length: 24 }, (_, i) => { const q = m.at(m.z(i / 23), 0); return q.p.addScaledVector(q.n, T + 0.002); }), 0.0055, (p) => k.trunkAt(p), { cols: 6, caps: true });
      for (const s of [1, -1]) sweep(k.sink('hem'), Array.from({ length: 73 }, (_, i) => { const u = i / 72, q = m.at(m.z(u), s * (long - scallop(u, 9, 0.045)), true); return q.p.addScaledVector(q.n, T + 0.02 + 0.008 * Math.sin(u * 40)); }), 0.006, hangs, { cols: 6, caps: true });
      // the neck, its own two halves, and a bib over the breast
      const at = crest(k), nb = 12, rows = 14, neck = k.chain(['Chest', 'Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head']);
      for (const s of [1, -1]) {
        const P = new Float32Array((rows + 1) * (nb + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [], hem: Vector3[] = [];
        for (let i = 0; i <= rows; i++) {
          const f = -0.02 + 0.88 * (i / rows), c = at(f), under = c.p.clone().addScaledVector(c.up, -0.1);
          for (let j = 0; j <= nb; j++) {
            const an = (j / nb) * Math.PI, d = c.up.clone().multiplyScalar(Math.cos(an)).add(new Vector3(s * Math.sin(an), 0, 0)), at0 = k.flesh.hit(under, d, 0.6, true) ?? under, far = lerp(0.3, 0.115, f), q = at0.distanceTo(under) > far ? under.clone().addScaledVector(d, far) : at0, n = at0 === q ? k.flesh.normal(q.x, q.y, q.z, new Vector3(), undefined, true) : d.clone(), p = q.clone().addScaledVector(n, T + 0.012 + 0.022 * Math.sin(Math.PI * clamp(j / nb * 1.25, 0, 1)) + (s > 0 ? 0.014 * (1 - smoothstep(0.25, 0.5, j / nb)) : 0)).addScaledVector(c.up, 0.012 * (1 - j / nb)), o = (i * (nb + 1) + j) * 3;
            P.set([p.x, p.y, p.z], o); H.set([n.x, n.y, n.z], o); skins.push(neck(q)); if (i === rows) hem.push(p);
          }
        }
        addGrid(k.sink(s > 0 ? 'other' : 'cloth'), rows + 1, nb + 1, P, (i, j) => skins[i * (nb + 1) + j], { hint: H });
        sweep(k.sink('hem'), hem, 0.006, (p) => neck(p), { cols: 6, caps: true });
      }
      const sh = k.j('LeftUpperArm'), bib = (s: number, ch: string) => { const R = 12, C = 10, P = new Float32Array((R + 1) * (C + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [], hem: Vector3[] = []; for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { const y = lerp(sh[1] + 0.25, sh[1] - 0.13 + scallop(j / C + 0.0, 1.5, 0.03), i / R), an = (j / C) * 112 * DEG, d = new Vector3(s * Math.sin(an), 0, Math.cos(an)), c: V3 = [0, Math.max(y, sh[1] - 0.03), sh[2] - 0.1], q = k.flesh.hit(c, d, 0.6) ?? new Vector3(...c), p = q.clone().addScaledVector(d, T + (0.014 + 0.012 * (i / R)) * smoothstep(0, 0.4, i / R) - 0.02 * smoothstep(0.86, 1, j / C)); p.y = y; const o = (i * (C + 1) + j) * 3; P.set([p.x, p.y, p.z], o); H.set([d.x, d.y, d.z], o); skins.push(k.trunkAt(q)); if (i === R && j < C * 0.75) hem.push(p); } addGrid(k.sink(ch), R + 1, C + 1, P, (i, j) => skins[i * (C + 1) + j], { hint: H }); sweep(k.sink('hem'), hem, 0.006, (p) => k.trunkAt(p), { cols: 6, caps: true }); };
      bib(1, 'other'); bib(-1, 'cloth');
    },
  },
  {
    id: 'horse-barding', label: 'Barding', slot: 'body', about: 'Steel over the haunches and the breast, riveted in lames on red leather.',
    channels: { steel: { kind: 'metal', color: '#a9b0b8' }, brass: { kind: 'metal', color: '#c79a45' }, leather: { kind: 'leather', color: '#7a2a24' } },
    build(k) {
      const z1 = k.j('Hips')[2] - 0.15, zs = k.need('saddle').at.z, m = backMap(k, z1, zs + 0.14, 12), W = k.need('saddle').r / 0.14;
      // the crupper: five lames from the loin to the tail, each over the next
      const N = 5, z0 = zs - 0.165, band = (z0 - z1) / N;
      for (let i = 0; i < N; i++) {
        const a0 = z0 - i * band, reach = (0.36 + 0.05 * Math.sin((i / (N - 1)) * Math.PI)) * W, out = panel(k, m, 'steel', (a, b) => { const s = lerp(-1, 1, b); return [a0 - band * 1.18 * a + 0.018 * s * s, s * reach, 0.013 + 0.007 * (1 - a) + 0.005 * Math.pow(1 - Math.abs(s), 8)]; }, 4, 24, 0.006, { hang: true });
        for (let j = 2; j < out[0].length; j += 5) stud(k, 'brass', out[1][j], 0.0052, k.trunkAt(out[1][j].p));
        for (const e of [0, out[0].length - 1]) sweep(k.sink('brass'), out.map((r) => r[e].p), 0.005, (p) => k.trunkAt(p), { cols: 6, caps: true });
      }
      // the peytral: plates round the breast from one shoulder to the other
      const sh = k.j('LeftUpperArm'), ring = (y: number, an: number, off: number): On => { const d = new Vector3(Math.sin(an), 0, Math.cos(an)), c: V3 = [0, y, sh[2] - 0.12], q = k.flesh.hit(c, d, 0.6) ?? new Vector3(...c), n = k.flesh.normal(q.x, q.y, q.z, new Vector3()).setY(0).lerp(d, 0.35).normalize(); return { p: q.addScaledVector(n, off), n }; };
      for (let i = 0; i < 4; i++) {
        const y0 = sh[1] + 0.085 - i * 0.052, C = 26, P = new Float32Array(4 * (C + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [], rows = [[y0, 0.012], [y0, 0.018], [y0 - 0.06, 0.028], [y0 - 0.06, 0.02]], line: On[] = [];
        rows.forEach(([y, off], r) => { for (let j = 0; j <= C; j++) { const an = lerp(-1, 1, j / C) * (104 - 6 * i) * DEG, q = ring(y, an, off + 0.01 * Math.exp(-((an / 0.12) ** 2))), o = (r * (C + 1) + j) * 3; P.set([q.p.x, q.p.y - 0.012 * Math.cos(an), q.p.z], o); H.set([q.n.x, q.n.y, q.n.z], o); skins.push(k.trunkAt(q.p)); if (r === 1 && j % 4 === 1) line.push({ p: q.p.clone().add(new Vector3(0, -0.016, 0)).addScaledVector(q.n, 0.002), n: q.n }); } });
        addGrid(k.sink('steel'), 4, C + 1, P, (r, j) => skins[r * (C + 1) + j], { hint: H });
        for (const q of line) stud(k, 'brass', q, 0.0052, k.trunkAt(q.p));
      }
      const boss = ring(sh[1] + 0.03, 0, 0.034);
      stud(k, 'brass', boss, 0.03, k.trunkAt(boss.p), 0.55);
      stud(k, 'leather', { p: boss.p.clone().addScaledVector(boss.n, 0.012), n: boss.n }, 0.0125, k.trunkAt(boss.p), 0.6);
      // straps from one to the other along the flank, and over the withers
      for (const s of [1, -1]) tape(k, 'leather', [ring(sh[1] + 0.05, s * 100 * DEG, 0.006).p, ...[0.13, 0.03, -0.08, -0.17].map((z) => m.at(zs + z, s * 0.235 * W).p)], { wide: 0.024, thick: 0.006, off: 0.004, skin: (p) => k.trunkAt(p), trunk: false });
      const w = k.need('withers').at.z;
      tape(k, 'leather', [ring(sh[1] + 0.08, 98 * DEG, 0.006).p, m.at(w, 0.16).p, m.at(w, 0.08).p, m.at(w, 0).p, m.at(w, -0.08).p, m.at(w, -0.16).p, ring(sh[1] + 0.08, -98 * DEG, 0.006).p], { wide: 0.024, thick: 0.006, off: 0.004, skin: (p) => k.trunkAt(p), trunk: false, n: 30 });
    },
  },
  {
    id: 'horse-bridle', label: 'Bridle', slot: 'face', about: 'A headstall with a brow band and a ring bit, the reins lying over the neck.',
    channels: { leather: { kind: 'leather', color: '#4a2a1a' }, brow: { kind: 'leather', color: '#8c2f2a' }, metal: { kind: 'metal', color: '#cfcfc6' } },
    build(k) {
      const { P, along, hs, H, poll, cheek } = headstall(k), t = 0.0045 * hs, w = 0.0125 * hs;
      const nose = k.strap('leather', P(0, -0.004, 0.205), along, { wide: 0.0155 * hs, thick: t, skin: () => H });
      buckle(k, 'metal', nose[Math.round(nose.length * 0.42)], 0.014 * hs, along, H);
      tape(k, 'leather', [...cheek(1), ...poll(1), ...poll(-1).slice(0, 2).reverse(), ...cheek(-1).reverse()], { wide: w, thick: t, skin: H, n: 44 });
      // the brow band, and the lash under the throat
      const brow = tape(k, 'brow', [P(0.05, 0.02, 0.03), P(0.044, 0.05, 0.036), P(0.022, 0.07, 0.044), P(0, 0.074, 0.046), P(-0.022, 0.07, 0.044), P(-0.044, 0.05, 0.036), P(-0.05, 0.02, 0.03)], { wide: 0.0145 * hs, thick: t * 1.1, skin: H, n: 22 });
      lash(k, 'leather', 0.0095 * hs, t * 0.8);
      for (const e of [brow[1], brow[brow.length - 2]]) stud(k, 'metal', e, 0.0125 * hs, H, 0.4);
      const g = k.need('withers'), rings: Vector3[] = [];
      k.sides((s) => {
        const at = new Vector3(...P(0.041 * s, -0.024, 0.277)), n = new Vector3(s, 0, 0);
        hoop(k, 'metal', at, n, 0.0175 * hs, 0.0028 * hs, H);
        rings.push(at);
        // the rein: slack from the ring, then along the neck to before the saddle
        const n1 = k.flesh.onto([s * 0.1, k.j('Neck2')[1] - 0.03, k.j('Neck2')[2] + 0.035], true), n2 = k.flesh.onto([s * 0.1, k.j('Neck1')[1] + 0.05, k.j('Neck1')[2] - 0.05], true), q = (o: On, d: number) => o.p.clone().addScaledVector(o.n, d), end = g.at.clone().add(new Vector3(s * 0.012, 0.012, 0.015));
        const pts = [at.clone().add(new Vector3(0, -0.012 * hs, -0.008)), at.clone().lerp(q(n1, 0.02), 0.45).add(new Vector3(0, -0.035, 0)), q(n1, 0.014), q(n2, 0.014), end], c = curve(pts), line = Array.from({ length: 25 }, (_, i) => c(i / 24));
        for (let i = 12; i < 24; i++) { const o = k.flesh.onto(line[i], true); if (line[i].clone().sub(o.p).dot(o.n) < 0.012) line[i].copy(o.p).addScaledVector(o.n, 0.012); }
        sweep(k.sink('leather'), line, () => [0.0032, 0.008], (p, f) => mixSkin(H, k.trunkAt(p), smoothstep(0.02, 0.42, f)), { cols: 6, caps: true, up: new Vector3(s, 0.2, 0) });
      });
      // the bit itself, through the mouth
      sweep(k.sink('metal'), [rings[0], rings[0].clone().lerp(rings[1], 0.5), rings[1]], 0.0042 * hs, H, { cols: 6, caps: true });
    },
  },
  {
    id: 'horse-halter', label: 'Halter', slot: 'face', about: 'A webbing halter with brass fittings and a lead rope thrown over the neck.',
    channels: { web: { kind: 'cloth', color: '#2f6f8f' }, rope: { kind: 'braid', color: '#e4d9bd' }, metal: { kind: 'metal', color: '#c9a24e' } },
    build(k) {
      const { P, along, hs, H, poll, cheek } = headstall(k), t = 0.0055 * hs, w = 0.0175 * hs;
      k.strap('web', P(0, -0.004, 0.19), along, { wide: w, thick: t, skin: () => H });
      const l = cheek(1, 0.19), r = cheek(-1, 0.19).reverse();
      tape(k, 'web', [...l, ...poll(1), ...poll(-1).slice(0, 2).reverse(), ...r], { wide: w, thick: t, off: 0.003, skin: H, n: 40 });
      tape(k, 'web', [P(0.056, -0.012, 0.075), P(0.04, -0.085, 0.085), P(0, -0.112, 0.09), P(-0.04, -0.085, 0.085), P(-0.056, -0.012, 0.075)], { wide: w * 0.85, thick: t, skin: H, n: 20 });
      k.sides((s) => { for (const p of [P(0.044 * s, -0.012, 0.19), P(0.056 * s, -0.012, 0.075)]) { const q = k.flesh.onto(p, true); hoop(k, 'metal', q.p.clone().addScaledVector(q.n, t + 0.004), q.n, 0.0125 * hs, 0.003 * hs, H); } });
      const under = k.flesh.hit(P(0, -0.01, 0.19), headAt(0, -1, 0), 0.3)!, ring = under.clone().add(new Vector3(0, -0.018 * hs, -0.004));
      hoop(k, 'metal', ring, new Vector3(1, 0, 0), 0.0125 * hs, 0.003 * hs, H);
      const n1 = k.flesh.onto([0.1, k.j('Neck1')[1] + 0.04, k.j('Neck1')[2] + 0.02], true), n2 = k.flesh.hit([0, k.j('Neck1')[1], k.j('Neck1')[2]], [0, 1, -0.7], 0.5, true)!, n3 = k.flesh.onto([-0.1, k.j('Neck1')[1] + 0.02, k.j('Neck1')[2] - 0.0], true), q = (o: On, d: number) => o.p.clone().addScaledVector(o.n, d);
      const pts = [ring, ring.clone().add(new Vector3(0.012, -0.05, -0.04)), ring.clone().lerp(q(n1, 0.03), 0.6).add(new Vector3(0, -0.06, 0)), q(n1, 0.014), n2.clone().add(new Vector3(0, 0.016, 0)), q(n3, 0.014), q(n3, 0.014).add(new Vector3(-0.004, -0.09, 0.012)), q(n3, 0.016).add(new Vector3(-0.012, -0.19, 0.018))];
      k.cord('rope', pts, 0.0085, (p: Vector3) => mixSkin(H, k.trunkAt(p), smoothstep(0.02, 0.24, p.distanceTo(ring))), { cols: 8 });
      const end = pts[pts.length - 1], s1 = k.trunkAt(end);
      k.bead('rope', end, 0.0135, s1);
      for (let i = 0; i < 5; i++) k.lock(end, [Math.cos(i * 1.26) * 0.3, -1, Math.sin(i * 1.26) * 0.3], { len: 0.035, wide: 0.006, skin: s1, sink: 'rope' });
    },
  },
  {
    id: 'horse-nosebag', label: 'Nosebag', slot: 'face', about: 'A canvas bag of oats hung from the poll.',
    channels: { canvas: { kind: 'cloth', color: '#b9a67c' }, strap: { kind: 'leather', color: '#6a4126' }, oats: { kind: 'straw', color: '#d9b75c' }, metal: { kind: 'metal', color: '#b9b3a4' } },
    build(k) {
      const { P, along, up, hs, H, poll } = headstall(k), x = new Vector3(1, 0, 0), C = k.n(22), prof: [number, number][] = [[0.19, 1.16], [0.2, 1.24], [0.235, 1.3], [0.29, 1.5], [0.345, 1.62], [0.395, 1.5], [0.42, 1.05], [0.428, 0.02]], P3 = new Float32Array((prof.length + 1) * C * 3), Hh = new Float32Array(P3.length), rim: Vector3[] = [];
      [[0.21, 0.98], ...prof].forEach(([a, f], i) => { const c = new Vector3(...P(0, -0.004 - 0.05 * Math.max(0, a - 0.25), a)); for (let j = 0; j < C; j++) { const q = (j / C) * TAU, r = (0.041 + 0.0025 * Math.sin(q * 5) * smoothstep(0.24, 0.3, a)) * hs * f, d = x.clone().multiplyScalar(Math.cos(q) * r * 0.92).addScaledVector(up, Math.sin(q) * r), p = c.clone().add(d), o = (i * C + j) * 3; P3.set([p.x, p.y, p.z], o); Hh.set([d.x + along.x * (i > 6 ? 0.03 : 0), d.y + along.y * (i > 6 ? 0.03 : 0), d.z + along.z * (i > 6 ? 0.03 : 0)], o); if (i === 1) rim.push(p); } });
      addGrid(k.sink('canvas'), prof.length + 1, C, P3, () => H, { closed: true, hint: Hh });
      sweep(k.sink('strap'), rim, 0.0055 * hs, H, { closed: true, cols: 6 });
      const t = tape(k, 'strap', [P(0.047, -0.008, 0.2), P(0.056, -0.01, 0.12), P(0.055, -0.002, 0.05), P(0.048, 0.012, 0.004), ...poll(1), ...poll(-1).slice(0, 2).reverse(), P(-0.048, 0.012, 0.004), P(-0.055, -0.002, 0.05), P(-0.056, -0.01, 0.12), P(-0.047, -0.008, 0.2)], { wide: 0.0145 * hs, thick: 0.005 * hs, skin: H, n: 40 });
      buckle(k, 'metal', t[7], 0.017 * hs, along, H);
      for (let i = 0; i < 12; i++) { const q = i * 0.52, r = 0.043 * hs; k.lock(new Vector3(...P(0, -0.004, 0.196)).addScaledVector(x, Math.cos(q) * r).addScaledVector(up, Math.sin(q) * r), along.clone().multiplyScalar(-1).addScaledVector(x, Math.cos(q) * 0.5).addScaledVector(up, 0.3 * Math.sin(q)), { len: 0.02 * hs, wide: 0.0035 * hs, skin: H, sink: 'oats' }); }
      // a patch, sewn on
      const pc = new Vector3(...P(0, -0.006, 0.33)).addScaledVector(x, 0.0595 * hs); box(k.sink('strap'), facing(pc, new Vector3(1, -0.06, 0.03)), [0.036 * hs, 0.03 * hs, 0.004 * hs], H);
    },
  },
  {
    id: 'horse-chanfron', label: 'Chanfron', slot: 'face', about: 'A steel mask for the lists, ridged, with guards over the eyes and a spike.',
    channels: { steel: { kind: 'metal', color: '#a9b0b8' }, brass: { kind: 'metal', color: '#c79a45' }, leather: { kind: 'leather', color: '#7a2a24' } },
    build(k) {
      const { P, along, up, hs, H } = headstall(k), x = new Vector3(1, 0, 0), R = 22, C = 16, wide = (a: number) => keys(a, [[-0.02, 40], [0.03, 74], [0.075, 82], [0.105, 48], [0.125, 47], [0.16, 82], [0.24, 78], [0.31, 44]]);
      const at = (a: number, an: number, lift: number): On => { const c = new Vector3(...P(0, -0.006, a)), d = up.clone().multiplyScalar(Math.cos(an)).addScaledVector(x, Math.sin(an)), q = k.flesh.hit(c, d, 0.3, true) ?? c.clone().addScaledVector(d, 0.04), n = k.flesh.normal(q.x, q.y, q.z, new Vector3(), undefined, true).lerp(d, 0.5).normalize(); return { p: q.addScaledVector(n, lift), n }; };
      const P3 = new Float32Array((R + 1) * (C + 3) * 3), Hh = new Float32Array(P3.length), edges: On[][] = [[], []];
      for (let i = 0; i <= R; i++) { const a = lerp(-0.015, 0.31, i / R); for (let j = 0; j < C + 3; j++) { const u = clamp(((j - 1) / C) * 2 - 1, -1, 1), rim = j === 0 || j === C + 2, q = at(a, u * wide(a) * DEG, (rim ? 0.002 : 0.0075 + 0.0075 * Math.exp(-((u / 0.13) ** 2))) * hs), o = (i * (C + 3) + j) * 3; P3.set([q.p.x, q.p.y, q.p.z], o); Hh.set([q.n.x, q.n.y, q.n.z], o); if (j === 1 || j === C + 1) edges[j === 1 ? 0 : 1].push(q); } }
      addGrid(k.sink('steel'), R + 1, C + 3, P3, () => H, { hint: Hh });
      for (const e of edges) { sweep(k.sink('brass'), e.map((q) => q.p), 0.0034 * hs, H, { cols: 6, caps: true }); for (const i of [3, 6, 14, 17, 20]) stud(k, 'brass', { p: e[i].p.clone().addScaledVector(up, 0.006 * hs).addScaledVector(e[i].n, 0.0015), n: e[i].n }, 0.0042 * hs, H); }
      // raised rims round the eyes
      k.sides((s) => { const e = new Vector3(...P(0.05 * s, 0.034, 0.112)), line = Array.from({ length: 9 }, (_, i) => { const q = lerp(-25, 205, i / 8) * DEG, p = e.clone().addScaledVector(along, Math.cos(q) * 0.034 * hs).addScaledVector(up, Math.sin(q) * 0.028 * hs), o = k.flesh.onto(p, true); return o.p.addScaledVector(o.n, 0.008 * hs); }); sweep(k.sink('steel'), line, (f) => [0.0035 * hs, (0.004 + 0.011 * Math.sin(Math.PI * f)) * hs], H, { cols: 8, caps: true, up: new Vector3(0, 0, 1) }); });
      const f = at(0.07, 0, 0.013 * hs);
      stud(k, 'brass', f, 0.021 * hs, H, 0.35);
      k.spike('steel', [f.p, f.p.clone().addScaledVector(f.n, 0.05 * hs), f.p.clone().addScaledVector(f.n, 0.1 * hs)], 0.0095 * hs, H, { tip: 0.05, cols: 8 });
      lash(k, 'leather', 0.0125 * hs, 0.004 * hs);
      for (const a of [0.18, 0.27]) k.strap('leather', P(0, -0.006, a), along, { wide: 0.0125 * hs, thick: 0.004 * hs, off: 0.001, skin: () => H, arc: [wide(a) - 6, 366 - wide(a)] });
    },
  },
  {
    id: 'horse-plume', label: 'Plume', slot: 'head', about: 'Three ostrich feathers on a jewelled band between the ears, for a parade.',
    channels: { feather: { kind: 'fur', color: '#c23b48' }, tip: { kind: 'fur', color: '#f3e6cf' }, leather: { kind: 'leather', color: '#33262b' }, brass: { kind: 'metal', color: '#d2a94a' } },
    build(k) {
      const { P, up, hs, H, poll } = headstall(k), top = new Vector3(...P(0, 0.078, 0.004));
      tape(k, 'leather', [P(0.052, -0.03, 0.03), P(0.052, 0.01, 0.0), ...poll(1), ...poll(-1).slice(0, 2).reverse(), P(-0.052, 0.01, 0.0), P(-0.052, -0.03, 0.03)], { wide: 0.013 * hs, thick: 0.005 * hs, off: 0.003, skin: H, n: 30 });
      lash(k, 'leather', 0.012 * hs, 0.005 * hs);
      lathe(k.sink('brass'), [[0.001, 0], [0.021, 0], [0.023, 0.006], [0.014, 0.013], [0.0105, 0.03], [0.015, 0.04], [0.012, 0.045], [0.001, 0.045]].map(([r, y]) => [r * hs, y * hs] as [number, number]), new Matrix4().makeRotationX(12 * DEG).setPosition(top.clone().addScaledVector(up, -0.006)), H, { cols: 14 });
      // each plume a quill with its barbs hanging off both sides, curled over at the end
      [[0, 1, -8], [0.55, 0.84, 18], [-0.55, 0.84, 18]].forEach(([x, big, back], n) => {
        const root = top.clone().add(new Vector3(0, 0.04 * hs, 0.004)), L = 0.21 * hs * big, line = Array.from({ length: 13 }, (_, i) => { const u = i / 12, bend = u * u; return root.clone().add(new Vector3(x * L * (0.35 * u + 0.35 * bend), L * (u * 1.05 - 0.42 * bend * u), -L * (0.12 * u + 0.62 * bend * (1 - 0.1 * n)) - back * 0.0001 * u)); });
        sweep(k.sink('tip'), line, (f) => 0.0026 * hs * (1 - 0.6 * f), H, { cols: 5, caps: true });
        for (let i = 1; i <= 12; i++) { const p = line[i], t = line[Math.min(12, i + 1)].clone().sub(line[i - 1]).normalize(), side = new Vector3().crossVectors(t, new Vector3(0, 0.3, 1)).normalize(), f = i / 12, len = 0.062 * hs * Math.sin(Math.PI * (0.2 + 0.72 * f)) * big; for (const s of [1, -1, 0]) k.lock(p, t.clone().multiplyScalar(0.8).addScaledVector(side, s * 0.95), { len: len * (s ? 1 : 1.15), wide: 0.0115 * hs, thick: 0.4, droop: 0.42, belly: 0.55, skin: H, sink: i > 9 ? 'tip' : 'feather', points: 4 }); }
      });
    },
  },
  {
    id: 'horse-strawhat', label: 'Straw hat', slot: 'head', about: 'A sun hat with the ears through it and a ribbon round the crown.',
    channels: { straw: { kind: 'straw', color: '#d9b866' }, ribbon: { kind: 'cloth', color: '#b8392f' } },
    build(k) {
      const { P, hs, H } = headstall(k), c = new Vector3(...P(0, 0.082, 0.024)), M4 = new Matrix4().makeRotationX(16 * DEG).multiply(new Matrix4().makeScale(1, 1, 1.12)).setPosition(c), r = 0.062 * hs, wave2 = (p: Vector3, a: number, i: number) => { if (i < 4) p.y += (0.012 * Math.sin(a * 3 + 0.6) - 0.014 * Math.abs(Math.cos(a))) * hs * (i < 3 ? 1 : 0.4); };
      lathe(k.sink('straw'), [[2.05 * r, -0.006], [2.1 * r, 0.0], [2.0 * r, 0.003], [1.3 * r, 0.004], [r, 0.008], [0.96 * r, 0.7 * r], [0.82 * r, 1.0 * r], [0.4 * r, 1.13 * r], [0.001, 1.14 * r]], M4, H, { cols: k.n(28), warp: wave2 });
      lathe(k.sink('straw'), [[2.05 * r, -0.006], [1.3 * r, -0.004], [0.98 * r, -0.002]], M4, H, { cols: k.n(28), warp: (p, a, i) => wave2(p, a, i ? 3 : 0), flip: true });
      lathe(k.sink('ribbon'), [[1.0 * r, 0.006], [1.05 * r, 0.01], [1.03 * r, 0.32 * r], [0.97 * r, 0.34 * r]], M4, H, { cols: k.n(24) });
      const q = c.clone().add(new Vector3(r * 0.98, 0.17 * r, 0.0)), n = new Vector3(1, 0.1, -0.1);
      for (const [y, z, l] of [[0.5, -1, 0.032], [0.35, 1, 0.032], [-0.9, -0.7, 0.045], [-1, 0.35, 0.042]]) k.lock(q, new Vector3(0.35, y, z), { len: l * hs, wide: 0.0115 * hs, thick: 0.35, droop: 0.2, belly: 0.7, skin: H, sink: 'ribbon', flat: new Vector3().crossVectors(n, new Vector3(0, y, z)) });
      k.bead('ribbon', q.clone().addScaledVector(n, 0.004), 0.0085 * hs, H);
    },
  },
  {
    id: 'horse-collar', label: 'Draught collar', slot: 'neck', about: 'A stuffed collar with brass-topped hames and the traces of a cart.',
    channels: { leather: { kind: 'leather', color: '#3e2a20' }, pad: { kind: 'check', color: '#a8553a' }, wood: { kind: 'metal', color: '#7d3b2c' }, brass: { kind: 'metal', color: '#d2a94a' }, chain: { kind: 'metal', color: '#8d9094' } },
    build(k) {
      const n1 = new Vector3(...k.j('Neck1')), n2 = new Vector3(...k.j('Neck2')), d = n2.clone().sub(n1).normalize(), w = k.b('bulk'), c = n1.clone().addScaledVector(d, -0.018), ax = d.clone().lerp(new Vector3(0, 0, 1), 0.35).normalize(), R = k.n(34), skin = (p: Vector3) => k.trunkAt(p), T = 0.034 * (0.6 + 0.4 * w);
      const ring = k.ring(c, ax, R, T * 0.72), pull = (q: On, a: number, b: number) => q.p.clone().addScaledVector(q.n, a).addScaledVector(ax, b);
      sweep(k.sink('leather'), ring.map((q) => pull(q, 0, 0.012)), (f) => { const low = 0.5 - 0.5 * Math.cos(f * TAU); return [T * (0.82 + 0.35 * low), T * (0.95 + 0.25 * low)]; }, skin, { closed: true, cols: 12, up: ax });
      sweep(k.sink('pad'), ring.map((q) => pull(q, -T * 0.35, -T * 0.95)), T * 0.7, skin, { closed: true, cols: 10, up: ax });
      // the hames, up either side, with balls on their ends
      const g = k.need('girth'), z0 = g.at.z - 0.16;
      k.sides((s) => {
        const idx = Array.from({ length: 13 }, (_, i) => Math.round((s > 0 ? lerp(0.035, 0.46, i / 12) : 1 - lerp(0.035, 0.46, i / 12)) * R) % R), line = idx.map((i) => pull(ring[i], T * 0.95, 0.018)), tip = line[0].clone().addScaledVector(ring[0].n, 0.055).add(new Vector3(s * 0.022, 0, 0));
        sweep(k.sink('wood'), [tip, line[0].clone().lerp(tip, 0.35), ...line.slice(1)], (f) => 0.0095 + 0.004 * Math.sin(Math.PI * f), skin, { cols: 8, caps: true });
        k.bead('brass', tip, 0.0165, skin(tip));
        for (const i of [2, 9]) k.bead('brass', line[i], 0.014, skin(line[i]));
        // the trace: from the hame back along the flank, with a ring to hook a cart on
        const from = line[7], y = from.y - 0.02, side = [0.12, 0, -0.12, -0.24].map((z) => { const zz = lerp(z0 + 0.16, k.j('Hips')[2], (0.12 - z) / 0.36), q = k.flesh.hit([0, y, zz], [s, 0, 0], 0.6) ?? from; return new Vector3(q.x + s * 0.012, y - 0.01, zz); }), end = new Vector3();
        for (let i = 1; i < 4; i++) side[i].x = s * Math.max(Math.abs(side[i].x), Math.abs(side[i - 1].x) - 0.01);
        tape(k, 'leather', [from, ...side], { wide: 0.024, thick: 0.007, off: 0, free: true, skin: (p) => k.trunkAt(p), n: 26 });
        end.copy(side[3]).add(new Vector3(s * 0.006, -0.002, -0.022));
        hoop(k, 'chain', end, new Vector3(1, 0, 0), 0.02, 0.0052, k.trunkAt(side[3]));
        stud(k, 'brass', { p: side[3].clone().add(new Vector3(s * 0.006, 0, 0.012)), n: new Vector3(s, 0, 0) }, 0.0075, k.trunkAt(side[3]));
        k.anchor(`trace${s > 0 ? 'Left' : 'Right'}`, { bone: 'Hips', at: end, r: 0.01 });
      });
      const b = k.strap('leather', [0, g.at.y, g.at.z - 0.02], [0, 0, 1], { wide: 0.03, thick: 0.007 }), top = b[0];
      buckle(k, 'brass', b[Math.round(b.length * 0.34)], 0.03, new Vector3(0, 1, 0), k.trunkAt(b[Math.round(b.length * 0.34)].p));
      stud(k, 'brass', top, 0.02, k.trunkAt(top.p), 0.8);
    },
  },
  {
    id: 'horse-ribbons', label: 'Ribbons', slot: 'neck', about: 'Bows tied in the mane for a fair.',
    channels: { ribbon: { kind: 'cloth', color: '#d8485a' }, other: { kind: 'cloth', color: '#f2d06a' } },
    build(k) {
      const at = crest(k), up1 = k.opt('mane') === 'upright', h = (k.need('neck').r / 0.1) * 0.9, neck = k.chain(['Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head']);
      [0.1, 0.3, 0.5, 0.7, 0.9].forEach((f, i) => {
        const { p, on } = at(f), o = k.flesh.onto(p.clone().add(new Vector3(0.045, up1 ? -0.01 : -0.03, 0)), true), c = o.p.clone().addScaledVector(o.n, up1 ? 0.012 : 0.026), s = neck(o.p), ch = i % 2 ? 'other' : 'ribbon', z = on.clone().addScaledVector(o.n, -on.dot(o.n)).normalize(), down = new Vector3(0, -1, 0).addScaledVector(o.n, o.n.y).normalize();
        for (const [a, b, l, w] of [[1, 0.35, 0.034, 0.0135], [-1, 0.35, 0.034, 0.0135], [0.35, -1, 0.062, 0.0095], [-0.3, -1, 0.054, 0.0095]]) k.lock(c, z.clone().multiplyScalar(a).addScaledVector(down, -b).addScaledVector(o.n, 0.25), { len: l * h, wide: w * h, thick: 0.4, droop: b < 0 ? 0.12 : 0.25, belly: b < 0 ? 0.8 : 0.72, skin: s, sink: ch, flat: new Vector3().crossVectors(o.n, z.clone().multiplyScalar(a).addScaledVector(down, -b)) });
        k.bead(ch, c.clone().addScaledVector(o.n, 0.004), 0.0095 * h, s);
      });
    },
  },
  {
    id: 'horse-garland', label: 'Garland', slot: 'neck', about: 'Meadow flowers and leaves wound round its neck.',
    channels: { leaf: { kind: 'cloth', color: '#5f8a45' }, white: { kind: 'cloth', color: '#f4efe0' }, pink: { kind: 'cloth', color: '#e07a96' }, heart: { kind: 'felt', color: '#e6b33c' } },
    build(k) {
      const n1 = new Vector3(...k.j('Neck1')), n2 = new Vector3(...k.j('Neck2')), d = n2.clone().sub(n1).normalize(), ax = d.clone().lerp(new Vector3(0, 0, 1), 0.5).normalize(), N = 26, ring = k.ring(n1.clone().addScaledVector(d, 0.022), ax, N, 0.02, true), skin = loose(k);
      sweep(k.sink('leaf'), ring.map((q) => q.p), 0.0135, skin, { closed: true, cols: 7, up: ax });
      ring.forEach((q, i) => {
        // (the flowers look out and ahead, to be seen from the front as well)
        const m = q.n.clone().addScaledVector(ax, 0.9).normalize(), x = ax.clone().addScaledVector(m, -ax.dot(m)).normalize();
        const s = skin(q.p), y = new Vector3().crossVectors(x, m).normalize(), side = ax.clone().multiplyScalar(i % 2 ? 0.011 : -0.011), c = q.p.clone().add(side).addScaledVector(m, 0.014), petals = i % 3 === 0 ? 6 : 5, big = i % 3 === 0 ? 0.033 : 0.026;
        for (let j = 0; j < petals; j++) { const a = (j / petals) * TAU + i, e = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); k.lock(c, e.clone().addScaledVector(m, 0.3), { len: big, wide: big * 0.42, thick: 0.35, belly: 0.65, droop: 0, skin: s, sink: i % 3 === 1 ? 'pink' : 'white', points: 3, flat: new Vector3().crossVectors(m, e) }); }
        k.bead('heart', c.clone().addScaledVector(m, 0.006), big * 0.3, s, { rows: 5, cols: 8 });
        for (const g of [1, -1]) k.lock(q.p, ax.clone().multiplyScalar(g).addScaledVector(y, 0.6 * (hash(i + g) - 0.5) * 2).addScaledVector(q.n, 0.25), { len: 0.05, wide: 0.013, thick: 0.3, belly: 0.5, skin: s, sink: 'leaf', points: 3 });
      });
    },
  },
  {
    id: 'horse-wraps', label: 'Leg wraps', slot: 'feet', about: 'Bandages wound round all four cannons and closed with a tape.',
    channels: { wrap: { kind: 'knit', color: '#f0ece2' }, tape: { kind: 'cloth', color: '#b8392f' } },
    build(k) {
      k.sides((s, side) => {
        for (const [up, low] of [['Hand', 'Paw'], ['Foot', 'Toe']]) {
          const a = new Vector3(...k.j(side + up)), b = new Vector3(...k.j(side + low)), d = b.clone().sub(a).normalize(), sk = k.on(side + up), N = 6, C = k.n(16);
          // each turn over the one below it, on the slant
          for (let i = N - 1; i >= 0; i--) { const c = a.clone().lerp(b, lerp(0.2, 0.86, i / (N - 1))), n = d.clone().add(new Vector3(0.16 * s, 0, 0.12)).normalize(); k.strap('wrap', c, n, { wide: 0.034, thick: 0.0055 + 0.0012 * (i % 2), off: 0.001, limbs: true, cols: C, skin: () => sk }); }
          const t = k.strap('tape', a.clone().lerp(b, 0.24), d, { wide: 0.011, thick: 0.004, off: 0.0065, limbs: true, cols: C, skin: () => sk }), q = t[Math.round(t.length * (s > 0 ? 0.25 : 0.75))];
          k.lock(q.p, new Vector3(0.2 * s, -1, 0.2), { len: 0.032, wide: 0.0055, thick: 0.4, belly: 0.8, skin: sk, sink: 'tape', flat: [0, 0, 1] });
        }
      });
    },
  },
  {
    id: 'horse-tailbow', label: 'Tail bow', slot: 'tail', about: 'The tail bound at the root and tied with a wide bow.',
    channels: { ribbon: { kind: 'cloth', color: '#3d5f9e' }, edge: { kind: 'cloth', color: '#f0e2b8' } },
    build(k) {
      const t = k.skel.roles.tail, a = new Vector3(...k.j(t[1])), b = new Vector3(...k.j(t[2])), d = b.clone().sub(a).normalize(), full = k.opt('tail') === 'full', r = full ? 0.034 * Math.sqrt(k.b('tail')) : 0.02, c = a.clone().lerp(b, 0.35), s = k.on(t[1]), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(x, d).normalize();
      const back = y.z < 0 ? y : y.clone().negate();
      for (const [f, ch, w] of [[0, 'ribbon', 0.0125], [-0.017, 'edge', 0.004], [0.017, 'edge', 0.004]] as const) sweep(k.sink(ch), Array.from({ length: 18 }, (_, i) => c.clone().addScaledVector(d, f).addScaledVector(x, Math.cos((i / 18) * TAU) * r * 1.04).addScaledVector(y, Math.sin((i / 18) * TAU) * r * 1.04)), () => [0.0045, w], s, { closed: true, cols: 6, up: d });
      const n = c.clone().addScaledVector(back, r * 1.15);
      for (const [px, py, l, w] of [[1, 0.35, 0.085, 0.03], [-1, 0.35, 0.085, 0.03], [0.42, -1, 0.15, 0.0185], [-0.42, -1, 0.135, 0.0185]]) k.lock(n, x.clone().multiplyScalar(px).addScaledVector(d, -py).addScaledVector(back, 0.35), { len: l, wide: w, thick: 0.32, belly: py < 0 ? 0.85 : 0.72, droop: py < 0 ? 0.1 : 0.22, skin: s, sink: 'ribbon', flat: x.clone().multiplyScalar(-py).addScaledVector(d, -px) });
      k.bead('ribbon', n.clone().addScaledVector(back, 0.006), 0.0165, s);
    },
  },
];

registerSpecies({
  id: 'horse',
  label: 'Horse',
  about: 'From a racehorse to a donkey, a zebra and a unicorn.',
  group: 'farm',
  plan: 'quadruped',
  scale: 2,
  sliders: {
    legs: { label: 'Legs', min: 0.65, max: 1.25 },
    trunk: { label: 'Length', min: 0.8, max: 1.2 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.45 },
    belly: { label: 'Belly', min: 0.8, max: 1.5 },
    neck: { label: 'Neck', min: 0.7, max: 1.25 },
    head: { label: 'Head', min: 0.8, max: 1.35 },
    profile: { label: 'Profile', min: 0, max: 2 },
    muzzle: { label: 'Muzzle', min: 0.75, max: 1.25 },
    ears: { label: 'Ears', min: 0.7, max: 2.2 },
    mane: { label: 'Mane', min: 0.4, max: 1.6 },
    tail: { label: 'Tail', min: 0.5, max: 1.25 },
    feather: { label: 'Feather', min: 0, max: 1.5, def: 0 },
  },
  options: {
    mane: { label: 'Mane', values: ['falling', 'upright'] },
    tail: { label: 'Tail', values: ['full', 'tufted'] },
    marks: { label: 'White on the face', values: ['none', 'star', 'blaze', 'bald'] },
    horn: { label: 'Horn', values: ['none', 'spiral'] },
    socks: { label: 'White socks', values: ['none', 'one', 'two', 'four'] },
  },
  patterns: ['bay', 'plain', 'dapple', 'pinto', 'spotted', 'stripes', 'dun'],
  shapedBy: ['seed'],
  colors: { coat: '#8a4f2a', dark: '#2b211e', light: '#c79a6b', mark: '#f3eee3', mane: '#1a1312', eyes: '#4a2a18', nose: '#4b3a36', earIn: '#a37d68', hoof: '#4a3d34', mouth: '#7a3a3c' },
  breeds: {
    riding: { label: 'Riding horse', about: 'A bay with black points, easy in all its paces.', options: { marks: 'star', socks: 'one' } },
    arabian: { label: 'Arabian', about: 'Fine-boned and fiery, a dished face and a high tail.', size: 0.94, body: { profile: 0, muzzle: 0.86, head: 0.94, bulk: 0.92, neck: 1.06, trunk: 0.95, ears: 0.88, mane: 1.2, tail: 1.1 }, pattern: 'dapple', colors: { coat: '#a3a6ab', dark: '#53575f', light: '#e3e4e4', mane: '#e9e7e2', nose: '#4c4a4e', earIn: '#8d8488', hoof: '#48423e' }, manner: { neck: 7, tail: 58, tailRun: 72, curl: -58 } },
    draft: { label: 'Draft horse', about: 'A ton of patience with feathered feet.', size: 1.1, body: { bulk: 1.45, legs: 0.93, belly: 1.06, feather: 1.15, profile: 1.8, neck: 0.95, head: 1.04, mane: 1.15 }, pattern: 'plain', options: { marks: 'blaze', socks: 'four' }, colors: { coat: '#3f302c', dark: '#1f1917', light: '#5b463d', mane: '#1c1716', nose: '#6b5350', hoof: '#8b7a62' }, manner: { neck: -2, tempo: 0.85 } },
    pony: { label: 'Pony', about: 'Round, short-legged, all mane and its own mind.', size: 0.72, body: { bulk: 1.3, belly: 1.32, legs: 0.7, trunk: 0.94, neck: 0.85, head: 1.16, muzzle: 0.88, ears: 0.8, mane: 1.5, tail: 1.05, feather: 0.35 }, pattern: 'plain', colors: { coat: '#b9713a', dark: '#7a4420', light: '#dcae74', mane: '#f0ddb4', nose: '#7d5a4c', hoof: '#6b5644' }, options: { socks: 'two' } },
    mustang: { label: 'Mustang', about: 'Wild-born, tough, and painted in patches.', size: 0.92, body: { bulk: 1.05, legs: 0.95, head: 1.06, profile: 1.2, mane: 1.25 }, pattern: 'pinto', options: { marks: 'bald' }, colors: { coat: '#9a5a30', dark: '#4a2c1c', mane: '#3a2620', nose: '#8a625a' } },
    racer: { label: 'Racehorse', about: 'Long legs, a deep chest, and not an ounce too much.', size: 1.04, body: { legs: 1.12, bulk: 0.88, belly: 0.86, trunk: 1.04, neck: 1.1, head: 0.92, mane: 0.6, tail: 0.92, profile: 0.9 }, pattern: 'plain', options: { marks: 'blaze', socks: 'one' }, colors: { coat: '#a2512a', dark: '#6b2f18', light: '#c98352', mane: '#8a4222', nose: '#6d4a40' }, manner: { neck: 3 } },
    donkey: { label: 'Donkey', about: 'Big ears, a cross on its back, and a point of view.', size: 0.74, body: { ears: 2.05, legs: 0.86, bulk: 0.98, belly: 1.2, neck: 0.8, head: 1.22, profile: 1.5, mane: 0.62, tail: 0.85 }, options: { mane: 'upright', tail: 'tufted' }, pattern: 'dun', colors: { coat: '#8d8279', dark: '#3b312c', light: '#e8dfcf', mane: '#4b3f38', nose: '#4b3a36', earIn: '#d9c8b4', hoof: '#453a33' }, manner: { neck: -10, head: 4, tail: -4 } },
    zebra: { label: 'Zebra', about: 'No two striped alike, and none of them for riding.', size: 0.84, body: { ears: 1.25, legs: 0.92, bulk: 1.1, belly: 1.16, neck: 0.85, head: 1.1, profile: 1.25, mane: 1.05, tail: 0.95 }, options: { mane: 'upright', tail: 'tufted' }, pattern: 'stripes', colors: { coat: '#f3ecdc', dark: '#231d1b', light: '#f7f2e6', mane: '#231d1b', nose: '#2b2321', earIn: '#d8c9b4', hoof: '#37302b' }, manner: { neck: -3 } },
    unicorn: { label: 'Unicorn', about: 'Out of a tapestry: white, with one spiral horn.', size: 0.98, body: { profile: 0.35, head: 0.98, neck: 1.1, legs: 1.05, bulk: 0.95, mane: 1.6, tail: 1.2 }, options: { horn: 'spiral' }, pattern: 'plain', colors: { coat: '#f2eee6', dark: '#c9c3cc', light: '#fbf8f2', mane: '#c7d3ea', nose: '#c89c9f', eyes: '#3f5e9c', earIn: '#e2b9b6', hoof: '#c4a65a' }, manner: { neck: 8, tail: 26 } },
  },
  jawOpen: 6,
  fur: { len: 0.062, gap: 0.0095, much: 0.2, dark: 0.3, light: 0.12 },
  manner: { bend: 116, graze: 40, tail: 4, tailRun: 34, curl: -4 },
  gaits: {
    walk: { time: 1.18, stride: 1.86, down: 0.62, lift: [0.15, 0.11], flex: [52, 10], curl: 44, tip: 36, bob: { much: 0.012, times: 2, at: 0.31 }, sway: 0.022, roll: 2.2, bend: 3.5, ahead: [0.05, 0.03], nod: { much: 4.5, times: 2, at: 0.31 } },
    trot: { time: 0.76, stride: 2.75, down: 0.4, beats: { HL: 0, FR: 0, HR: 0.5, FL: 0.5 }, lift: [0.26, 0.2], flex: [84, 26], curl: 62, tip: 40, carry: -0.01, bob: { much: 0.042, times: 2, at: 0.46 }, ahead: [0.13, 0.05], sway: 0.008, roll: 1.2, bend: 2, nod: { much: 1.2, times: 2, at: 0.4 } },
    canter: { time: 0.62, stride: 3.5, down: 0.34, beats: { HL: 0, HR: 0.22, FL: 0.24, FR: 0.47 }, lift: [0.3, 0.24], flex: [88, 30], curl: 64, tip: 42, carry: -0.03, bob: { much: 0.055, times: 1, at: 0.9 }, pitch: { much: 5.5, at: 0.06 }, ahead: [0.14, 0.05], arch: { much: 5, at: 0.95 }, roll: 1, bend: 1, nod: { much: 7, times: 1, at: 0.08 } },
    gallop: { time: 0.46, stride: 5.1, down: 0.225, beats: { HL: 0, HR: 0.13, FL: 0.36, FR: 0.52 }, lift: [0.4, 0.32], ahead: [0.14, 0.06], flex: [70, 34], curl: 72, tip: 46, carry: -0.07, bob: { much: 0.05, times: 1, at: 0.88 }, pitch: { much: 4.5, at: 0.05 }, arch: { much: 10, at: 0.9 }, roll: 0.8, bend: 0.8, nod: { much: 8, times: 1, at: 0.06 } },
    piaffe: { time: 0.86, stride: 0.02, down: 0.52, beats: { HL: 0, FR: 0, HR: 0.5, FL: 0.5 }, lift: [0.3, 0.17], flex: [82, 24], curl: 54, tip: 22, bob: { much: 0.022, times: 2, at: 0.42 }, sway: 0.01, roll: 1.2, bend: 1, nod: { much: 1, times: 2, at: 0.4 } },
    spanish: { time: 1.7, stride: 1.15, down: 0.6, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, lift: [0.1, 0.1], flex: [40, 10], curl: 40, tip: 24, bob: { much: 0.012, times: 2, at: 0.3 }, sway: 0.03, roll: 2, bend: 3, nod: { much: 2, times: 2, at: 0.3 } },
  },
  clips: ALL,
  wear: GEAR,

  skeleton(t) {
    const b = t.body, s = quadruped(shaped(JOINTS, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.6 + 0.4 * b.bulk })), P = onHeadOf(s, t);
    s.bone('Lip', 'Head', P(0, 0.006, 0.31)).bone('Forelock', 'Head', P(0, 0.06, 0.02));
    for (const [n, up] of [['Hoof', 'Paw'], ['HindHoof', 'Toe']]) { const [x, , z] = s.j('Left' + up); s.pair(n, up, [x, 0.052, z + 0.037]); }
    // (the mane hangs on the neck and swings after it)
    ['Neck1', 'Neck2', 'Neck3', 'Neck4'].forEach((n, i) => { const [, y, z] = s.j(n), c = 0.1 - 0.01 * i; s.bone(`Mane${i + 1}`, n, [0, y + c * 0.75, z - c * 0.7]); });
    return s;
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), bl = k.b('belly'), thin = bone(k), dp = 0.62 + 0.38 * w, deep = 0.45 + 0.55 * thin;
    f.cell = 0.0125;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), sh = k.j('LeftUpperArm');
    // the trunk: a long level back over a deep girth, drawn up at the flank, and a round croup
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, cap: 1.6, keys: [
      { p: [0, hy - 0.03, hz - 0.06], r: [0.118 * w, 0.125, 0.12 * dp] },
      { p: [0, lerp(hy, by, 0.5) - 0.035, lerp(hz, bz, 0.5)], r: [0.123 * w, 0.115, 0.13 * bl * dp] },
      { p: [0, by - 0.05, bz + 0.03], r: [0.14 * w * (0.4 + 0.6 * bl), 0.145, 0.165 * bl * dp] },
      { p: [0, cy - 0.042, cz + 0.06], r: [0.13 * w, 0.165, 0.178 * dp] },
      { p: [0, sh[1] + 0.045, cz + 0.155], r: [0.108 * w, 0.118, 0.118 * dp] },
    ] });
    // the withers, and the two halves of the croup
    f.ball({ part: 'trunk', at: [0, cy + 0.105, cz + 0.06], r: [0.04 * w, 0.045, 0.12], k: 0.05 });
    f.both(() => f.ball({ part: 'trunk', at: [0.055 * w, hy + 0.035, hz - 0.045], r: [0.07 * w, 0.062, 0.115], k: 0.035 }));
    // the neck: deep at the shoulders, its crest arched
    const n = [1, 2, 3, 4].map((i) => k.j(`Neck${i}`)), P = headPlace(k), hs = headOf(k.traits), cr = 0.05 * (w - 1), ny = n[1][1] - n[0][1], nz = n[1][2] - n[0][2];
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head'], k: 0.05, cap: 0.5, keys: [
      { p: [0, n[0][1] - 1.1 * ny, n[0][2] - 1.1 * nz], r: [0.06 * w, 0.08, 0.08] },
      { p: [0, n[0][1] - 0.45 * ny, n[0][2] - 0.45 * nz], r: [0.078 * w, 0.115 + cr, 0.125 + cr] },
      { p: [0, n[0][1] + 0.15 * ny, n[0][2] + 0.15 * nz], r: [0.075 * w, 0.125 + cr, 0.138 + cr] },
      { p: [0, n[1][1], n[1][2]], r: [0.06 * w, 0.112 + cr, 0.108] },
      { p: [0, n[2][1] - 0.004, n[2][2]], r: [0.052 * w, 0.1 + cr, 0.09] },
      { p: [0, n[3][1] - 0.006, n[3][2]], r: [0.046 * (0.5 + 0.5 * w), 0.082 + cr * 0.5, 0.072] },
      { p: P(0, 0.004, 0.0), r: [0.044 * hs, 0.052 * hs, 0.052 * hs] },
    ] });
    // the head: a long dry wedge, with a flat round cheek behind and a soft square muzzle ahead
    const pf = k.b('profile') - 1, t: V3 = [HANG, 0, 0], S = (v: V3): V3 => [v[0] * hs, v[1] * hs, v[2] * hs];
    f.tube({ part: 'head', bones: ['Head'], k: 0.018 * hs, cap: 0.6, e: 2.3, keys: [
      { p: P(0, 0.008, 0.015), r: S([0.044, 0.05, 0.05]) },
      { p: P(0, 0.008, 0.095), r: S([0.05, 0.054 + 0.004 * pf, 0.06]) },
      { p: P(0, 0.002, 0.17), r: S([0.037, 0.044 + 0.009 * pf, 0.055]) },
      { p: P(0, -0.003, 0.235), r: S([0.03, 0.036 + 0.013 * pf, 0.041]) },
      { p: P(0, -0.005, 0.295), r: S([0.033, 0.037 + 0.006 * pf, 0.039]) },
      { p: P(0, -0.01, 0.335), r: S([0.031, 0.029, 0.032]) },
    ] });
    f.both(() => {
      f.ball({ part: 'head', at: P(0.026, -0.04, 0.08), r: S([0.026, 0.063, 0.07]), k: 0.014 * hs, turn: t });
      f.ball({ part: 'head', at: P(0.04, 0.037, 0.106), r: S([0.018, 0.021, 0.032]), k: 0.014 * hs, turn: t });
      f.ball({ part: 'muzzle', at: P(0.024, 0.008, 0.314), r: S([0.019, 0.023, 0.028]), k: 0.012 * hs, turn: t });
      f.dig({ cut: 'nostril', at: P(0.0405, 0.012, 0.324), r: S([0.0115, 0.0105, 0.018]), k: 0.005 * hs, turn: [HANG + 38, 0, 0] });
      f.dig({ cut: 'socket', at: P(0.053, 0.034, 0.112), r: 0.0145 * hs, k: 0.008 * hs });
      f.crease([P(0.05, 0.002, 0.135), P(0.042, -0.004, 0.18), P(0.034, -0.006, 0.225)], 0.012 * hs, -0.0038 * hs);
      // the edge of the cheek, the hollow over the eye
      f.crease([P(0.045, -0.012, 0.152), P(0.044, -0.055, 0.147), P(0.036, -0.09, 0.118)], 0.007 * hs, 0.0035 * hs);
      f.crease([P(0.04, 0.05, 0.062), P(0.043, 0.046, 0.082)], 0.009 * hs, 0.004 * hs);
    });
    f.ball({ part: 'muzzle', bone: 'Lip', at: P(0, -0.004, 0.342), r: S([0.031, 0.024, 0.021]), k: 0.014 * hs, turn: t });
    f.ball({ part: 'muzzle', bone: 'Jaw', at: P(0, -0.043, 0.312), r: S([0.024, 0.015, 0.026]), k: 0.012 * hs, turn: t });
    f.mouth({ corner: P(0, -0.024, 0.272), tip: P(0, -0.03, 0.35), open: 6, gap: 0.0045 * hs, k: 0.007 });

    f.both(() => {
      const [el, wr, ba] = ['Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), at = (a: V3, b: V3, u: number, dz = 0, dx = 0): V3 => [lerp(a[0], b[0], u) + dx, lerp(a[1], b[1], u), lerp(a[2], b[2], u) + dz];
      f.limb('fore', 0.04, () => {
        // the shoulder and the upper arm, a flat slab on the ribs; the leg is let into it
        f.tube({ part: 'shoulder', bones: ['LeftBlade', 'LeftUpperArm'], side: [1, 0, 0], k: 0.02, cap: 0.55, keys: [
          { p: [sh[0] * 0.7, sh[1] + 0.185, sh[2] - 0.115], r: [0.033 * w, 0.05] },
          { p: [sh[0] * 0.92, sh[1] + 0.08, sh[2] - 0.055], r: [0.045 * w, 0.075] },
          { p: [sh[0], sh[1], sh[2] - 0.025], r: [0.046 * w, 0.062] },
        ] });
        f.ball({ part: 'shoulder', bone: 'LeftUpperArm', at: [el[0] + 0.004, el[1] + 0.055, el[2] + 0.005], r: [0.05 * w, 0.075, 0.07], k: 0.03, turn: [-35, 0, 0] });
        f.tube({ part: 'foreleg', bones: ['LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw', 'LeftHoof'], side: [1, 0, 0], k: 0.025, cap: 0.55, keys: [
          { p: [el[0] + 0.002, el[1] + 0.05, el[2] + 0.018], r: [0.045 * w, 0.06] },
          { p: at(el, wr, 0.14, 0.012), r: [0.041 * thin, 0.055 * deep, 0.052 * deep] },
          { p: at(el, wr, 0.36, 0.007), r: [0.0355 * thin, 0.043 * deep, 0.041 * deep] },
          { p: at(el, wr, 0.64, 0.003), r: [0.0275 * thin, 0.031 * deep, 0.03 * deep] },
          { p: at(el, wr, 0.87, 0.001), r: [0.0235 * thin, 0.0245 * deep] },
          { p: at(el, wr, 1, 0.002), r: [0.0285 * thin, 0.03 * deep, 0.029 * deep] },
          { p: at(wr, ba, 0.24, -0.002), r: [0.02 * thin, 0.022 * deep, 0.0235 * deep] },
          { p: at(wr, ba, 0.6, -0.002), r: [0.0165 * thin, 0.0195 * deep, 0.022 * deep] },
          { p: ba, r: [0.0245 * thin, 0.0245 * deep, 0.029 * deep] },
          { p: [ba[0], 0.08, ba[2] + 0.021], r: [0.0195 * thin, 0.0205 * deep] },
          { p: [ba[0], 0.056, ba[2] + 0.036], r: [0.028 * thin, 0.031 * deep] },
          { p: [ba[0], 0.034, ba[2] + 0.044], r: [0.029 * thin, 0.033 * deep] },
          { p: [ba[0], 0.012, ba[2] + 0.046], r: [0.024 * thin, 0.028 * deep] },
        ] });
      });
      f.limb('hind', 0.04, () => {
        // (balls and no tube: the steps of a short thick tube that leans show on the round of it)
        f.ball({ part: 'haunch', bone: 'LeftThigh', at: at(hp, kn, 0.16, -0.012, -0.008), r: [0.069 * w, 0.12, 0.118], k: 0.04, turn: [-14, 0, 0] });
        f.ball({ part: 'haunch', bone: 'LeftThigh', at: at(hp, kn, 0.68, -0.032, 0.006), r: [0.064 * w, 0.115, 0.1], k: 0.045, turn: [-20, 0, 0] });
        // the stifle
        f.ball({ part: 'haunch', bone: 'LeftThigh', at: at(hp, kn, 1.02, 0.0, 0.012), r: [0.042 * w, 0.055, 0.045], k: 0.03 });
        f.tube({ part: 'hindleg', bones: ['LeftShin', 'LeftFoot', 'LeftToe', 'LeftHindHoof'], side: [1, 0, 0], k: 0.03, cap: 0.55, keys: [
          { p: at(kn, ho, 0.02, -0.015, 0.008), r: [0.05 * thin, 0.068 * deep] },
          { p: at(kn, ho, 0.36, -0.006, 0.006), r: [0.041 * thin, 0.054 * deep] },
          { p: at(kn, ho, 0.76, 0, 0.002), r: [0.0255 * thin, 0.034 * deep] },
          { p: at(kn, ho, 1, 0.002, 0), r: [0.029 * thin, 0.035 * deep] },
          { p: at(ho, bt, 0.24, 0), r: [0.021 * thin, 0.026 * deep, 0.027 * deep] },
          { p: at(ho, bt, 0.62, -0.001), r: [0.0175 * thin, 0.021 * deep, 0.023 * deep] },
          { p: bt, r: [0.025 * thin, 0.025 * deep, 0.03 * deep] },
          { p: [bt[0], 0.082, bt[2] + 0.02], r: [0.02 * thin, 0.021 * deep] },
          { p: [bt[0], 0.056, bt[2] + 0.034], r: [0.028 * thin, 0.031 * deep] },
          { p: [bt[0], 0.034, bt[2] + 0.042], r: [0.029 * thin, 0.033 * deep] },
          { p: [bt[0], 0.012, bt[2] + 0.044], r: [0.024 * thin, 0.028 * deep] },
        ] });
        // the point of the hock
        f.ball({ part: 'hindleg', bone: 'LeftFoot', at: [ho[0], ho[1] + 0.012, ho[2] - 0.027], r: [0.0135 * thin, 0.024, 0.017], k: 0.016 });
      });
      // the muscles drawn in: the shoulder's edge and its ridge, the arm, the haunch, the string of the flank
      f.crease([[sh[0] * 0.8, sh[1] + 0.2, sh[2] - 0.2], [sh[0], sh[1] + 0.09, sh[2] - 0.17], [el[0] + 0.03, el[1] + 0.07, el[2] - 0.055], [el[0] + 0.04, el[1] + 0.0, el[2] - 0.05]], 0.018, 0.0065);
      f.crease([[sh[0], sh[1] + 0.15, sh[2] - 0.09], [sh[0] + 0.03, sh[1] + 0.05, sh[2] - 0.04], [sh[0] + 0.03, sh[1] - 0.02, sh[2] - 0.0]], 0.012, 0.0045);
      f.crease([[sh[0] - 0.03, sh[1] + 0.15, sh[2] + 0.02], [sh[0], sh[1] + 0.06, sh[2] + 0.045], [sh[0] - 0.01, sh[1] - 0.04, sh[2] + 0.04]], 0.018, 0.006);
      f.crease([[el[0] + 0.045, el[1] + 0.02, el[2] + 0.04], [el[0] + 0.035, el[1] - 0.05, el[2] + 0.035], [el[0] + 0.025, lerp(el[1], wr[1], 0.62), el[2] + 0.018]], 0.009, 0.004);
      f.crease([[hp[0], hp[1] + 0.09, hp[2] + 0.1], [hp[0] + 0.04, hp[1] - 0.02, hp[2] + 0.105], [kn[0] + 0.035, kn[1] + 0.04, kn[2] + 0.055]], 0.016, 0.009);
      f.crease([[hp[0] + 0.03, hp[1] + 0.07, hp[2] - 0.07], [hp[0] + 0.06, hp[1] - 0.04, hp[2] - 0.06], [hp[0] + 0.05, hp[1] - 0.13, hp[2] - 0.035], [ho[0] + 0.02, lerp(kn[1], ho[1], 0.4), lerp(kn[2], ho[2], 0.45) - 0.015]], 0.013, 0.006);
      // the tendon behind the cannon bones
      f.crease([[wr[0] + 0.016 * thin, wr[1] - 0.025, wr[2] - 0.012], [ba[0] + 0.015 * thin, ba[1] + 0.02, ba[2] - 0.011]], 0.006, 0.0035);
      f.crease([[ho[0] + 0.017 * thin, ho[1] - 0.02, ho[2] - 0.012], [bt[0] + 0.016 * thin, bt[1] + 0.02, bt[2] - 0.011]], 0.006, 0.0035);
    });
    // the breast in two halves, and the gutter of the throat
    f.crease([[0, sh[1] + 0.09, cz + 0.33], [0, sh[1] - 0.02, cz + 0.31], [0, sh[1] - 0.09, cz + 0.25]], 0.014, 0.01);
    f.finer('y', 0, 0.13, 1.5);
    f.finer('y', P(0, -0.05, 0.33)[1] - 0.02, P(0, 0.07, 0.02)[1], 1.6);
    f.finer('z', P(0, 0, 0.05)[2], P(0, 0, 0.36)[2], 1.6);

    // the dock; the hair hangs from it
    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]), tuft = k.opt('tail') === 'tufted', R = [0.032, 0.026, 0.021, 0.018, 0.016, 0.013];
    f.limb('tail', 0.02, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.015, cap: 0.4, keys: [
      { p: [0, hy + 0.045, hz - 0.13], r: 0.034 },
      ...tail.map((b, i) => ({ p: k.j(b), r: tuft ? R[i] * 0.72 : 0.026 + 0.012 * Math.sin((i / 5) * Math.PI) })),
      { p: [0, end[1] - 0.06 * k.b('tail'), end[2]], r: 0.007 },
    ] }));
  },

  paint(p, c, t) {
    const at = seat(t), pat = t.pattern, leg = p.part === 'foreleg' || p.part === 'hindleg', fore = p.part === 'foreleg', head = p.part === 'head' || p.part === 'muzzle', tail = p.part === 'tail', hair = p.on === 'mane' || (tail && t.options.tail === 'full');
    // where on the head it is, and how far down a leg: 0 above the knee or the hock, 1 at the fetlock, over 1 at the pastern
    const [b, a] = head ? at.head(p.y, p.z) : [0, 0], low = leg ? (fore ? (at.knee - p.y) / (at.knee - 0.112) : (at.hock - p.y) / (at.hock - 0.115)) : -9, wild = noise(p.x, p.y, p.z, 0.05, t.seed + 5) - 0.5, rough = noise(p.x, p.y, p.z, 0.018, t.seed + 8) - 0.5;
    p.set(c.coat);
    const throat = smoothstep(at.top - 0.2, at.top - 0.02, p.y) * smoothstep(at.withers, at.withers + 0.12, p.z), belly = leg || head || tail ? 0 : edge(lerp(-p.ny, (p.nz - p.ny) * Math.SQRT1_2, throat), 0.62, 0.3);
    let mane = c.mane;
    const points = (from: number) => { if (leg) p.mix(c.dark, edge(low + wild * 0.5 + rough * 0.2, from, 0.2)); };
    if (pat === 'bay') {
      p.mix(c.light, 0.5 * belly);
      points(-0.2);
      if (head) p.mix(c.dark, 0.8 * edge(a + 0.05 * wild, 0.25, 0.08));
    } else if (pat === 'plain') {
      p.mix(c.light, 0.6 * belly);
      if (leg) p.mix(c.light, 0.25 * edge(low + wild * 0.5, 0.1, 0.3));
      if (head) p.mix(c.light, 0.4 * edge(a + 0.05 * wild, 0.24, 0.1));
    } else if (pat === 'dapple') {
      // (pale rings of light on a darker coat, most of them on the barrel and the haunch)
      const o = cells(p.x * 1.2, p.y, p.z, 0.062, t.seed, 0.75), on = leg || head ? 0 : 1, much = on * (0.35 + 0.65 * edge(cloud(p.x, p.y, p.z, 0.3, t.seed), 0.42, 0.2));
      p.mix(c.dark, 0.3 * on * (1 - 0.6 * belly)).mix(c.light, much * (1 - edge(o.d, 0.24 + 0.24 * o.id, 0.12)) * 0.5);
      if (head) p.mix(c.light, 0.55 * edge(0.2 - a, -0.06, 0.2));
      p.mix(c.light, 0.5 * belly);
      points(-0.1);
      if (p.part === 'neck') p.mix(c.light, 0.3 * edge(p.s, 0.5, 0.4));
    } else if (pat === 'pinto') {
      const w = head ? 0 : leg ? Math.max(edge(low + wild, -0.35, 0.06), patches(p, 0.3, 0.5, t.seed)) : patches(p, 0.3, 0.52, t.seed);
      p.mix(c.mark, w);
      if (p.on === 'mane' && w > 0.5) mane = c.mark;
    } else if (pat === 'spotted') {
      // a white blanket over the hindquarters with the coat's own spots showing through
      const w = head || p.part === 'neck' ? 0 : edge(at.loin - p.z + 0.16 * wild + 0.06 * rough - (fore || p.part === 'shoulder' ? 0.4 : 0), 0, 0.03) * (leg ? 1 - edge(low + wild * 0.4, -0.5, 0.2) : 1);
      p.mix(c.light, 0.3 * belly).mix(c.mark, w).mix(c.coat, w * spots(p, 0.062, 0.3, t.seed));
      if (!w && !head) p.mix(c.mark, 0.7 * spots(p, 0.05, 0.12 * edge(at.withers - p.z, -0.1, 0.2), t.seed + 3));
      points(0.1);
    } else if (pat === 'stripes') {
      const v = at.stripe(p.x, p.y, p.z, p.part), g = head ? 0.55 : p.part === 'haunch' || p.z < at.loin ? 1.15 : 1, fill = tail ? 0.5 : (0.56 - (head ? 0.06 : 0)) * (1 - 0.8 * belly);
      p.mix(c.dark, head ? 0 : stripes(p, v * 0.047, 0.047 * g, fill, 0.5, t.seed, 0.1));
      if (head) p.mix(c.dark, stripes(p, lerp(p.round / 30, a / 0.021, edge(0.1 - a + b * 0.6, 0, 0.05)), 1, 0.5, 0, 1, 0.12) * (1 - edge(a, 0.26, 0.02))).mix(c.dark, edge(a + 0.03 * wild, 0.265, 0.02));
      if (!leg && !head && p.part !== 'neck' && Math.abs(p.x) < 0.012 && p.ny > 0.5) p.set(c.dark);
      if (leg) p.mix(c.dark, edge(low, 1.25, 0.08));
      if (p.on === 'mane') mane = p.c.slice() as RGB;
    } else if (pat === 'dun') {
      p.mix(c.light, belly);
      if (leg) p.mix(c.light, 0.55 * edge(low + wild * 0.4, -0.5, 0.5)).mix(c.dark, 0.6 * stripes(p, p.y, 0.05, 0.3 * edge(low, -1.1, 0.3) * (1 - edge(low, 0.5, 0.3)), 0.7, t.seed, 0.12));
      if (head) p.mix(c.light, Math.max(edge(a + 0.02 * wild, 0.235, 0.02), 1 - edge(Math.hypot(a - 0.112, b - 0.034), 0.034 + 0.01 * wild, 0.008)));
      // the cross: along the back, and down both shoulders
      if (!leg && !head && !tail) p.mix(c.dark, Math.max(1 - edge(Math.abs(p.x) + 0.012 * wild, 0.013, 0.005), (1 - edge(Math.abs(p.z - at.withers + 0.02 + 0.25 * (at.top - p.y) * 0.4) + 0.012 * wild, 0.013, 0.005)) * edge(p.y, at.top - 0.2, 0.05) * (p.part === 'neck' ? 0 : 1)));
    }
    // white on the legs and on the face
    const socks = t.options.socks, which = socks === 'four' ? true : socks === 'two' ? !fore : socks === 'one' ? !fore && p.side > 0 : false;
    if (leg && which) p.mix(c.mark, edge(low + wild * 0.35 + rough * 0.12 + (p.side > 0 ? 0.12 : -0.06), 0.42, 0.05));
    if (head) {
      if (p.part === 'muzzle' && pat !== 'stripes' && pat !== 'dun') p.mix(c.nose, 0.85 * edge(a + 0.03 * wild, 0.305, 0.025));
      const m = t.options.marks, x = Math.abs(p.x + 0.012 * wild), up = b > 0.004 || a > 0.31;
      if (m === 'star' && up) p.mix(c.mark, 1 - edge(Math.hypot(x, (a - 0.085) * 0.75), 0.0165 + 0.012 * wild, 0.004));
      if (m === 'blaze' && up) p.mix(c.mark, (1 - edge(x, 0.0125 + 0.008 * smoothstep(0.16, 0.05, a) + 0.004 * wild, 0.004)) * edge(a, 0.05 + 0.02 * wild, 0.006) * (1 - edge(a, 0.335, 0.01)));
      if (m === 'bald' && up) p.mix(c.mark, (1 - edge(x, 0.036 + 0.012 * wild, 0.005)) * edge(a, 0.045 + 0.02 * wild, 0.006));
    }
    if (head && !p.on && a > 0.262) p.mix(c.dark, 0.85 * (1 - edge(Math.abs(b + 0.0235 + 0.07 * (a - 0.268)), 0.0022, 0.002)));
    if (p.on === 'ear') p.mix(c.dark, pat === 'plain' || pat === 'pinto' ? 0.15 : pat === 'stripes' ? 0.4 : 0.35);
    if (p.on === 'earIn') p.set(c.earIn);
    // the hair lies one way all over the body, whatever form it is on: the pen follows that
    if (!p.on && !leg && !tail) {
      const run = head ? a * headOf(t) : p.part === 'neck' ? -(p.y + p.z) * Math.SQRT1_2 : -p.z * 0.94 - p.y * 0.34, off = head ? b * headOf(t) + Math.abs(p.x) : p.part === 'neck' ? (p.z - p.y) * Math.SQRT1_2 : p.y * 0.94 - p.z * 0.34;
      if (cloud(p.x, p.y, p.z, 0.16, 31) + 0.16 * edge(p.round, 10, 60) > 0.5 || (head ? a < 0.17 && b < 0.02 : p.part === 'neck' && p.s > 0.72)) p.on = 'calm';
      p.along = run + 5; p.past = 0; p.wide = p.girth = 1; p.round = ((off + 3) * 180) / Math.PI - 180;
    }
    if (hair) p.set(mane).tone(0.86 + 0.34 * noise(p.x, p.y, p.z, 0.02, 3));
  },

  parts(k) {
    const P = headPlace(k), hs = headOf(k.traits), big = k.b('ears'), th = 0.25 + 0.75 * bone(k);
    const eye = P(0.05, 0.034, 0.112), er = 0.0195 * hs;
    k.eye({ at: eye, r: er, dir: [1, 0.08, 0.62], iris: 0.84, pupil: 0.6, shape: 'bar', lid: 16, slant: -6, rim: 0.3, glint: 0 });
    // (the light in the eye lies flat on it, or it shows through the lid when that shuts)
    k.sides((s, side) => { for (const [x, y, z, r] of [[0.62, 0.5, 0.62, 0.27], [0.82, -0.28, 0.42, 0.12]]) { const d = new Vector3(x * s, y, z).normalize(), c = new Vector3(eye[0] * s, eye[1], eye[2]).addScaledVector(d, er * (1 + 0.12 * k.traits.toon) * 1.0); ball(k.sink('glint'), facing(c, d, [er * r, er * r, er * 0.05]), k.on(side + 'Eye'), { rows: 6, cols: 10 }); } });
    const e = (x: number, b: number, a: number) => P(0.031 + x * big, 0.05 + b * big, 0.008 + a * big);
    k.ear({ line: [P(0.03, 0.034, 0.016), e(0.012, 0.03, -0.016), e(0.015, 0.068, -0.036), e(0.002, 0.108, -0.05)], face: [0.42, -0.1, 1], wide: (v) => 0.0245 * hs * (0.55 + 0.45 * big) * Math.pow(Math.sin(Math.PI * (0.2 + 0.78 * Math.pow(v, 0.92))), 0.8), cup: 1.0, thick: 0.007 });
    for (const [bone, j] of [['Hoof', 'LeftPaw'], ['HindHoof', 'LeftToe']]) { const [x, , z] = k.j(j); k.hoof(bone, [x, 0, z + 0.049], [0.04 * th, 0.044 * th], 0.056); }
    k.anchor('nose', { bone: 'Head', at: P(0, -0.004, 0.36), up: headAt(0, 0, 1), ahead: headAt(0, 1, 0), r: 0.03 * hs });
    // where things go: a seat behind the withers, the feet under it, the bit in the corner of the mouth
    const [, by] = k.j('Body'), [, cy, cz] = k.j('Chest'), zs = lerp(k.j('Body')[2], cz, 0.3), top = k.flesh.hit([0, by, zs], [0, 1, 0], 1, true)!, half = k.flesh.hit([0, by - 0.04, zs], [1, 0, 0], 1, true)!.x, low = k.flesh.hit([0, by, zs + 0.04], [0, -1, 0], 1, true)!, wi = k.flesh.hit([0, cy, cz + 0.07], [0, 1, 0], 1, true)!;
    k.anchor('saddle', { bone: 'Body', at: top, r: half });
    k.anchor('rider', { bone: 'Body', at: top, r: half });
    k.anchor('withers', { bone: 'Chest', at: wi, r: half * 0.5 });
    k.sides((s, side) => k.anchor(`stirrup${side}`, { bone: 'Body', at: [s * (half + 0.03), low.y + 0.02, zs + 0.03], r: 0.03 }));
    k.anchor('bit', { bone: 'Head', at: P(0, -0.024, 0.277), up: headAt(0, 1, 0), ahead: headAt(0, 0, 1), r: 0.04 * hs });
    k.anchor('mouth', { bone: 'Jaw', at: P(0, -0.028, 0.335), r: 0.028 * hs });
    k.anchor('hat', { bone: 'Head', at: P(0, 0.064, 0.022), up: headAt(0, 0.9, -0.42), r: 0.058 * hs });
    mane(k);
    tailHair(k);
    const fe = k.b('feather');
    if (fe > 0.05) k.shag((q) => (q.part === 'foreleg' || q.part === 'hindleg') && q.y < 0.175 && q.y > 0.05 ? (q.n.z < 0.5 ? 0.95 : 0.6) : 0, { len: 0.085 * fe, wide: 0.0145, gap: 0.021, rise: 0.3, droop: 0.12, way: (_p, n) => [n.x * 0.55, -1, n.z * 0.55 - 0.12] });
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] + 0.02 && y > k.j('Head')[1] - 0.36 ? 1.8 : 1),
});

/** What the paint asks of a body it does not see: where its knees are, how the head lies, how a zebra's stripes run over it. */
interface Seat { knee: number; hock: number; loin: number; withers: number; top: number; head(y: number, z: number): [number, number]; stripe(x: number, y: number, z: number, part: string): number }
const seats = new WeakMap<Traits, Seat>();
function seat(t: Traits): Seat {
  let s = seats.get(t);
  if (s) return s;
  const S = getHorse().skeleton(t), hs = headOf(t), m = 0.45 + 0.55 * t.body.muzzle, [, hy, hz] = S.j('Head'), [, wy, wz] = S.j('Chest'), [, ly, lz] = S.j('Loin'), top = wy + 0.15, wd = wz + 0.05;
  const G = 0.047, Qy = ly - 0.17, Qz = lz + 0.02, R = 0.2, W: [number, number] = [top, wd - 0.01], r2 = Math.SQRT1_2;
  s = {
    knee: S.j('LeftHand')[1], hock: S.j('LeftFoot')[1], loin: lz + 0.06, withers: wd, top,
    head: (y, z) => { const dy = (y - hy) / hs, dz = (z - hz) / hs, a = dz * HC - dy * HS; return [dy * HC + dz * HS, a > 0.13 ? 0.13 + (a - 0.13) / m : a]; },
    // upright on the barrel; over the haunch they fan out from the flank until they lie level, and go on as rings down the leg; ahead they fan out from the withers and cross the neck
    stripe: (_x, y, z, part) => {
      if (part === 'tail') return (y * 1.6) / G;
      if (part === 'foreleg' || part === 'shoulder') { const k = smoothstep(wy - 0.1, wy - 0.24, y); if (k > 0) return lerp((z - Qz) / G, 20 - y / (G * 0.8), k); }
      if (part === 'hindleg' && y < Qy) return -((Math.PI / 2) * R + (Qy - y) * 1.25) / G;
      if (z < Qz) { const an = Math.atan2(Qz - z, Math.max(1e-4, y - Qy)); return y > Qy ? -(an * R) / G : -((Math.PI / 2) * R + (Qy - y) * 1.25) / G; }
      const base = (W[1] - Qz) / G;
      if (z > W[1] && y < W[0]) { const an = Math.atan2(z - W[1], W[0] - y); if (an < Math.PI / 4) return base + (an * 0.24) / G; }
      const along = (y - W[0]) * r2 + (z - W[1]) * r2;
      if (part === 'neck' || part === 'head') return base + ((Math.PI / 4) * 0.24 + Math.max(0, along)) / G;
      return (z - Qz) / G;
    },
  };
  seats.set(t, s);
  return s;
}
const getHorse = () => getSpecies('horse');

/** One lock of a mane or a tail, a flat ribbon through points that ends in a point. */
function ribbon(k: Kit, pts: Vector3[], wide: number, out: Vector3, skin: (p: Vector3, f: number) => Skin, tip: number, o: { thick?: number; belly?: number; root?: number } = {}): void {
  const c = curve(pts), n = 7, line = Array.from({ length: n + 1 }, (_, i) => c(i / n)), b = o.belly ?? 0.4;
  k.coat('mane', (sink) => sweep(sink, line, (f) => { const w = wide * Math.max(0.04, f < b ? lerp(o.root ?? 0.7, 1, Math.sin((f / b) * Math.PI * 0.5)) : Math.pow(1 - (f - b) / (1 - b), 0.75)); return [w * (o.thick ?? 0.36), w]; }, skin, { cols: k.n(6), caps: true, up: out }), pts[0], tip);
}
const mixSkin = (a: Skin, b: Skin, t: number): Skin => { const o = a.slice(); for (let i = 0; i < o.length; i++) o[i] = o[i] * (1 - t) + b[i] * t; return o; };

/** The crest of the neck, from the withers (0) to the poll (1): a point of it, the way out, the way on. */
function crest(k: Kit): (f: number) => { p: Vector3; up: Vector3; on: Vector3 } {
  const line = [...['Neck1', 'Neck2', 'Neck3', 'Neck4'].map((n) => k.j(n)), headPlace(k)(0, 0.004, 0.012)].map((v) => new Vector3(...v)), c = curve([line[0].clone().add(new Vector3(0, -0.03, -0.055)), ...line]);
  return (f) => { const m = c(f), on = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), up = new Vector3(0, on.z, -on.y); return { p: k.flesh.hit(m, up, 0.6, true) ?? m.clone().addScaledVector(up, 0.1), up, on }; };
}
function mane(k: Kit): void {
  const at = crest(k), much = k.b('mane'), kind = k.opt('mane'), seed = 40 + k.traits.seed, neck = k.chain(['Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head']), hang = k.chain(['Mane1', 'Mane2', 'Mane3', 'Mane4']), P = headPlace(k), hs = headOf(k.traits);
  if (kind === 'upright') {
    // a stiff brush, highest in the middle of the neck
    const n = Math.round(30 / 1);
    for (let i = 0; i < n; i++) {
      const f = 0.06 + 0.94 * (i / (n - 1)), { p, up, on } = at(f), len = 0.075 * much * (0.62 + 0.38 * Math.sin(Math.PI * clamp(f * 0.95, 0, 1))) * (0.9 + 0.2 * hash(i + seed)), d = up.clone().addScaledVector(on, 0.1 + 0.12 * hash(i * 3 + seed));
      for (const x of [-0.006, 0.006]) { const a = p.clone().addScaledVector(up, -0.012).add(new Vector3(x, 0, 0)), s = neck(p); ribbon(k, [a, a.clone().addScaledVector(d, len * 0.55), a.clone().addScaledVector(d, len)], 0.0165, new Vector3(1, 0, 0), () => s, 0.92 + 0.25 * hash(i * 7 + x * 99), { thick: 0.5, belly: 0.55 }); }
    }
  } else {
    // it falls to the left, some locks to the right, over the skin of the neck
    const lay = (f: number, side: number, len: number, wide: number, lift: number, i: number) => {
      const { p, up } = at(f), pts = [p.clone().addScaledVector(up, -0.008)], n = 6, step = len / n, back = 0.1 + 0.35 * hash(i * 1.7 + seed), sway = (hash(i * 5.1 + seed) - 0.5) * 0.5, w = neck(p), h = hang(p);
      const q = p.clone().addScaledVector(up, 0.006 + lift * 0.6);
      q.x += side * 0.012;
      for (let m = 0; m < n; m++) {
        pts.push(q.clone());
        const v = (m + 1) / n, d = new Vector3(side * (m === 0 ? 0.8 : 0.12), -1, -back + sway * Math.sin(v * 5));
        q.addScaledVector(d.normalize(), step);
        const s = k.flesh.onto(q, false), off = new Vector3().subVectors(q, s.p).dot(s.n), want = lift + 0.005 + 0.012 * v * v;
        if (off < want || m < 3) q.copy(s.p).addScaledVector(s.n, want);
      }
      ribbon(k, pts, wide, new Vector3(side, 0.25, 0), (z, u) => mixSkin(mixSkin(w, neck(z), 0.5 * u), h, 0.75 * smoothstep(0.02, 0.32, f) * smoothstep(0.15, 1, u)), 0.8 + 0.55 * hash(i * 9.3 + seed));
    };
    const n = 15;
    for (let i = 0; i < n; i++) { const f = 0.05 + 0.9 * (i / (n - 1)); lay(f, 1, 0.235 * much * (0.72 + 0.4 * hash(i * 2.3 + seed)) * (0.72 + 0.28 * Math.sin(Math.PI * f)), 0.027, 0.002, i); }
    for (let i = 0; i < n; i++) { const f = 0.08 + 0.88 * ((i + 0.5) / n), left = hash(i * 4.1 + seed) < 0.3; lay(f, left ? -1 : 1, (left ? 0.12 : 0.15) * much * (0.7 + 0.5 * hash(i * 6.7 + seed)), 0.02, left ? 0.002 : 0.012, i + 50); }
    for (let i = 0; i < 9; i++) lay(0.1 + 0.85 * (i / 8), -1, 0.075 * much * (0.8 + 0.4 * hash(i + seed)), 0.02, 0.001, i + 90);
  }
  if (k.opt('horn') === 'spiral') {
    const s = k.on('Head'), root = P(0, 0.052, 0.082), d = new Vector3(...headAt(0, 1, 0.12)).normalize(), L = 0.27 * hs, r = 0.0185 * hs, a = new Vector3(...root), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(d, x), at2 = (f: number) => a.clone().addScaledVector(d, L * f), up = new Vector3(0, 0, 1);
    k.spike('horn', [a, at2(0.5), at2(1)], r, s, { tip: 0.1, cols: 10 });
    // two cords wound round it
    for (const o of [0, Math.PI]) sweep(k.sink('horn'), Array.from({ length: 61 }, (_, i) => { const f = i / 60, q = f * 26 + o, w = r * lerp(1, 0.12, Math.pow(f, 1.25)); return at2(f).addScaledVector(x, Math.cos(q) * w).addScaledVector(y, Math.sin(q) * w); }), (f) => r * lerp(0.4, 0.06, f), s, { cols: 6, caps: true, up });
    k.anchor('hornTip', { bone: 'Head', at: at2(1), up: d, ahead: headAt(0, 0, 1), r: 0.01 });
  }
  // the forelock, between the ears down the forehead
  const fl = k.opt('mane') === 'upright' ? 0.35 : 1, s0 = k.on('Head'), s1 = k.on('Forelock');
  [-0.014, 0.013, -0.004, 0.005, 0.0].forEach((x, i) => {
    const len = 0.15 * fl * Math.min(1.25, much) * (0.75 + 0.35 * hash(i * 3 + seed)), end = x * 2.6 + (i === 4 ? 0.012 : 0), up = new Vector3(...headAt(0, 1, 0)), pts = [P(x * 0.8, 0.05, -0.012), P(x, 0.071, 0.012)].map((v) => new Vector3(...v));
    for (let m = 1; m <= 4; m++) { const q = k.flesh.hit(new Vector3(...P(lerp(x, end, m / 4), 0.01, 0.02 + (len * m) / 4)), up, 0.4); if (q) pts.push(q.addScaledVector(up, 0.006 + 0.002 * i + 0.004 * (m / 4))); }
    ribbon(k, pts, 0.016 * hs * (0.8 + 0.2 * fl), up, (_z, u) => mixSkin(s0, s1, 0.8 * smoothstep(0.2, 1, u)), 0.85 + 0.4 * hash(i * 9 + seed));
  });
}
function tailHair(k: Kit): void {
  const names = k.skel.roles.tail, skin = k.chain(names), line = names.map((n) => new Vector3(...k.j(n))), last = line[line.length - 1].clone().add(new Vector3(0, -0.13 * k.b('tail'), 0.004)), c = curve([...line, last]), seed = 70 + k.traits.seed, tuft = k.opt('tail') === 'tufted', B = Math.sqrt(k.b('tail'));
  const strand = (f0: number, f1: number, an: number, R: number, wide: number, i: number) => {
    const out = (f: number) => { const on = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(on, x).normalize(); return x.multiplyScalar(Math.cos(an)).addScaledVector(y, -Math.sin(an)); };
    const pts = Array.from({ length: 7 }, (_, m) => { const u = m / 6, f = lerp(f0, f1, u), r = R * (0.45 + 0.75 * Math.sin(Math.PI * Math.pow(u, 0.8) * 0.72)) * (1 - 0.35 * u * u); return c(f).addScaledVector(out(f), r).add(new Vector3(0.012 * Math.sin(u * 5 + i * 2), 0, 0.01 * Math.sin(u * 4 + i)).multiplyScalar(u * B)); });
    ribbon(k, pts, wide, out(0.5), (p) => skin(p), 0.8 + 0.5 * hash(i * 5.3 + seed), { belly: 0.55, root: 0.5 });
  };
  if (tuft) for (let i = 0; i < 12; i++) strand(0.5 + 0.15 * hash(i + seed), 0.86 + 0.16 * hash(i * 3 + seed), i * 2.4, 0.016 * B, 0.014 * B, i);
  else {
    for (let i = 0; i < 16; i++) strand(0.02 + 0.2 * hash(i + seed), 0.82 + 0.18 * hash(i * 3 + seed), i * 2.4, 0.05 * B, 0.027 * B, i);
    for (let i = 0; i < 9; i++) strand(0.03 + 0.09 * i, 0.55 + 0.4 * hash(i * 7 + seed), i * 2.4 + 1, 0.047 * B, 0.021 * B, i + 30);
  }
}
