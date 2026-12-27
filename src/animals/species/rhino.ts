import { fights } from '../clips/fight';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import type { Skin } from '../../core/bones';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, box, lathe, sheet } from '../../core/prims';
import { carried, down, lean, lie, QUADRUPED, wag } from '../clips/quadruped';
import type { Flesh } from '../flesh';
import { stride } from '../gait';
import type { Gait } from '../gait';
import type { Kit } from '../kit';
import { curve, turned } from '../kit';
import { cells, cloud, edge, noise, spots, stripes, strokes } from '../paint';
import type { RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { quadruped, QuadJoints, shaped, V3, YZ } from '../skel';
import { registerSpecies } from '../types';
import type { AnimalClip, ClipContext, ClipFn, ClipKind, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const DEG = Math.PI / 180;

/** A white bull's bones, 0.56 units at the shoulder: a barrel on short pillars, and a head as long as a leg that hangs from a hump. */
const JOINTS: QuadJoints = {
  body: [0.42, 0], loin: [0.42, -0.14], hips: [0.41, -0.27], chest: [0.4, 0.14],
  neck: [[0.42, 0.26], [0.425, 0.335], [0.42, 0.405]], head: [0.415, 0.465], jaw: [0.345, 0.5],
  tail: [[0.475, -0.4], [0.43, -0.458], [0.365, -0.478], [0.295, -0.48], [0.225, -0.476]],
  fore: { x: 0.098, blade: [0.46, 0.2], shoulder: [0.32, 0.262], elbow: [0.24, 0.205], wrist: [0.115, 0.215], ball: [0.028, 0.232] },
  hind: { x: 0.098, hip: [0.36, -0.27], knee: [0.225, -0.205], hock: [0.118, -0.292], ball: [0.028, -0.262] },
};
/** How far the head hangs from level, as it is modelled: it is drawn in a frame of its own that looks straight ahead, [out, up, along]. */
const HANG = 38 * DEG, UP = new Vector3(0, Math.cos(HANG), Math.sin(HANG)), ALONG = new Vector3(0, -Math.sin(HANG), Math.cos(HANG));
const hang = ([x, y, z]: V3): V3 => [x, y * Math.cos(HANG) - z * Math.sin(HANG), y * Math.sin(HANG) + z * Math.cos(HANG)];
type Place = (x: number, y: number, z: number) => V3;
const headFrame = (at: V3, hs: number): Place => (x, y, z) => { const p = hang([x, y, z]); return [at[0] + p[0] * hs, at[1] + p[1] * hs, at[2] + p[2] * hs]; };
const headOf = (t: Traits): number => 1.08 * t.body.head * (1 + 0.14 * t.toon);
const EYE: V3 = [0.0665, 0.016, 0.122], EAR: V3 = [0.05, 0.07, 0.012];

function jointsOf(t: Traits): QuadJoints {
  const b = t.body, j: QuadJoints = JSON.parse(JSON.stringify(JOINTS)), h = headFrame([0, ...j.head], 1), e = h(...EAR);
  // (a big hump carries the withers up and the hips fall away behind them)
  const more = Math.max(0, b.hump - 1.2);
  j.hips[0] -= 0.012 * more; j.tail = j.tail.map(([y, z]) => [y - 0.014 * more, z] as YZ);
  j.eye = h(...EYE);
  j.ear = [e, [e[0] + 0.024, e[1] + 0.05, e[2] - 0.012], [e[0] + 0.036, e[1] + 0.1, e[2] - 0.014]];
  return shaped(j, { legs: b.legs, trunk: b.long, tail: b.tail, head: headOf(t), wide: 0.68 + 0.32 * b.bulk });
}

/** A fold of the hide or the edge of one of its plates: how far a place is from it (over 0 on the plate), how high the plate stands there, how deep the groove, and where there is one. */
interface Seam { d(x: number, y: number, z: number): number; h: number; g: number; on(x: number, y: number, z: number): number; from: number; to: number }
/** Where things are, for the flesh and for the paint, which has only the traits to go by. */
interface Chart { hs: number; head: V3; H: Place; eye: V3; mid: number; belly: number; seams: Seam[]; horns: { at: V3; len: number; r: number }[] }
let known: { t: Traits; m: Chart } | null = null;
function mapOf(t: Traits): Chart {
  if (known?.t === t) return known.m;
  const j = shaped(jointsOf(t), {}), hs = headOf(t), head: V3 = [0, ...j.head], H = headFrame(head, hs), by = j.body[0], cz = j.chest[1], hz = j.hips[1], hy = j.hips[0], n2 = j.neck[1], ez = j.fore.elbow[1], ey = j.fore.elbow[0], ky = j.hind.knee[0], hide = t.options.hide;
  // a line down the side, by height over the root bone
  const line = (k: [number, number][]) => (y: number): number => { const v = y - by; if (v >= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (v >= k[i][0]) { const u = (v - k[i][0]) / (k[i - 1][0] - k[i][0]); return lerp(k[i][1], k[i - 1][1], u * u * (3 - 2 * u)); } return k[k.length - 1][1]; };
  const back = line([[0.16, cz - 0.052], [0.04, cz - 0.078], [-0.09, cz - 0.066], [-0.22, cz - 0.01]]), rump = line([[0.16, hz + 0.125], [0.04, hz + 0.1], [-0.08, hz + 0.108], [-0.22, hz + 0.16]]), front = line([[0.17, cz + 0.085], [0.04, cz + 0.112], [-0.08, cz + 0.15], [-0.22, cz + 0.15]]);
  const nape = (o: number) => line([[0.14, n2[1] - 0.055 + o], [0, n2[1] - 0.012 + o], [-0.14, n2[1] + 0.005 + o]]);
  const nape0 = nape(0), nape1 = nape(0.052);
  // [height, groove] of each, by the kind of hide
  const K: [number, number][] = hide === 'plates' ? [[0.019, 0.007], [0.018, 0.007], [0.014, 0.007], [0.011, 0.006], [0.012, 0.006], [0.013, 0.005], [0.014, 0.005]] : hide === 'folded' ? [[0.012, 0.006], [0.007, 0.005], [0.006, 0.005], [0.006, 0.005], [0.002, 0.002], [0.005, 0.004], [0.005, 0.003]] : [[0.008, 0.004], [0.004, 0.003], [0.004, 0.003], [0.002, 0.004], [0, 0], [0.003, 0.002], [0.003, 0.002]], f = t.body.folds;
  const low = hide === 'plain' ? 0.02 : -0.3, S = (i: number, from: number, to: number, d: Seam['d'], on: Seam['on']): Seam => ({ d, h: K[i][0] * f, g: K[i][1] * f, on, from, to });
  const seams = [
    S(0, cz - 0.115, cz + 0.12, (_x, y, z) => z - back(y), () => 1),
    S(1, hz - 0.1, hz + 0.2, (_x, y, z) => rump(y) - z, (_x, y) => smoothstep(low - 0.07, low, y - by)),
    S(2, cz, cz + 0.185, (_x, y, z) => front(y) - z, (_x, y) => smoothstep(-0.24, -0.16, y - by)),
    S(3, cz + 0.14, n2[1] + 0.04, (_x, y, z) => nape0(y) - z, () => 1),
    S(3, cz + 0.17, Math.min(head[2], n2[1] + 0.09), (_x, y, z) => nape1(y) - z, () => 0.9),
    S(4, -9, hz + 0.16, (_x, y, z) => y - (hy - 0.035 + 0.12 * (z - hz)), (_x, y, z) => smoothstep(0.012, 0.03, rump(y) - z)),
    S(5, cz - 0.08, ez + 0.13, (x, y, z) => y - (ey + 0.012 - 0.35 * (z - ez) * Math.sign(z - ez) * 0.4), (x, _y, z) => smoothstep(0.03, 0.05, Math.abs(x)) * smoothstep(0.012, 0.03, z - back(ey)) * smoothstep(ez + 0.13, ez + 0.09, z)),
    S(6, -9, hz + 0.16, (x, y, z) => y - (ky + 0.004 + 0.18 * Math.max(0, hz - z)), (x, y, z) => smoothstep(0.03, 0.05, Math.abs(x)) * smoothstep(0.012, 0.03, rump(y) - z)),
  ].filter((s) => s.h + s.g > 0);
  const m: Chart = { hs, head, H, eye: H(...EYE), mid: by, belly: by - 0.063 - 0.2 * t.body.bulk, seams, horns: hornsOf(t).map((o) => ({ at: H(...o.at), len: o.len * hs, r: o.r })) };
  known = { t, m };
  return m;
}
/** What the folds and plates add to the skin at a place. */
function folds(m: Chart, x: number, y: number, z: number): number {
  let v = 0;
  for (const s of m.seams) {
    if (z < s.from || z > s.to) continue;
    const d = s.d(x, y, z), on = d < -0.03 || d > 0.2 ? 0 : s.on(x, y, z);
    if (!on) continue;
    // a plate is thickest at its edge, and rolls over it into the groove
    v += on * (s.h * smoothstep(-0.006, 0.0085, d) * Math.exp(-Math.max(0, d - 0.006) / 0.05) - s.g * Math.exp(-(((d + 0.007) / 0.0095) ** 2)));
  }
  return v;
}

interface Horn { at: V3; len: number; r: number; way: V3[]; flat: number }
/** The horns of a rhino in the frame of its head (sizes over the head's own): where each stands, how long, how thick, and the way it bends. */
function hornsOf(t: Traits): Horn[] {
  const b = t.body, kind = t.options.horns, a = b.horn, c = b.second, thick = (v: number) => 0.55 + 0.45 * Math.min(1.5, v), out: Horn[] = [];
  if (kind === 'brow') { if (a > 0.05) out.push({ at: [0, 0.088, 0.115], len: 0.3 * a, r: 0.045 * thick(a), flat: 1, way: [[0, 0, 0], [0, 0.3, 0.14], [0, 0.64, 0.2], [0, 1, 0.12]] }); return out; }
  if (a > 0.05) out.push({ at: [0, 0.052, 0.247], len: 0.225 * a, r: 0.036 * thick(a), flat: kind === 'blades' ? 0.55 : 1, way: kind === 'blades' ? [[0, 0, 0], [0, 0.3, 0.17], [0, 0.66, 0.14], [0, 0.98, -0.12]] : [[0, 0, 0], [0, 0.32, 0.08], [0, 0.66, 0.05], [0, 1, -0.14]] });
  if (kind !== 'one' && c > 0.05) out.push({ at: [0, 0.062, 0.158], len: 0.11 * c, r: 0.031 * thick(c), flat: kind === 'blades' ? 0.6 : 0.9, way: [[0, 0, 0], [0, 0.35, 0.04], [0, 0.7, 0.03], [0, 1, -0.05]] });
  return out;
}

// ---- how it goes -------------------------------------------------------------------------------------------------------------------------------
const GOING: Record<string, Partial<Gait>> = {
  walk: { time: 1.3, stride: 1.36, down: 0.66, beats: { HL: 0, FL: 0.22, HR: 0.5, FR: 0.72 }, lift: [0.11, 0.09], flex: [52, 18], curl: 44, tip: 24, bob: { much: 0.014, times: 2, at: 0.1 }, sway: 0.036, roll: 2.4, bend: 5, nod: { much: 4.5, times: 2, at: 0.05 } },
  trot: { time: 0.72, stride: 1.95, down: 0.44, lift: [0.22, 0.18], flex: [72, 28], curl: 60, tip: 30, carry: -0.02, bob: { much: 0.03, times: 2, at: 0.46 }, sway: 0.014, roll: 1.8, bend: 2.5, nod: { much: 2, times: 2, at: 0.4 } },
  canter: { time: 0.6, stride: 2.55, down: 0.38, lift: [0.25, 0.21], flex: [80, 32], curl: 60, tip: 34, carry: -0.03, bob: { much: 0.05, times: 1, at: 0.95 }, pitch: { much: 5.5, at: 0.05 }, arch: { much: 4, at: 0 }, nod: { much: 6, times: 1, at: 0.6 } },
  // the back of a rhino hardly bends: it gallops by rocking
  gallop: { time: 0.48, stride: 3.3, down: 0.27, lift: [0.33, 0.27], ahead: [0.05, 0.08], flex: [78, 40], curl: 66, tip: 38, carry: -0.045, bob: { much: 0.055, times: 1, at: 0.88 }, pitch: { much: 6.5, at: 0.14 }, arch: { much: 8, at: 0.93 }, nod: { much: 7, times: 1, at: 0.66 } },
  charge: { time: 0.41, stride: 3.5, down: 0.25, beats: { HL: 0, HR: 0.11, FR: 0.46, FL: 0.57 }, lift: [0.34, 0.28], ahead: [0.08, 0.1], flex: [80, 42], curl: 66, tip: 40, carry: -0.085, bob: { much: 0.05, times: 1, at: 0.88 }, pitch: { much: 6, at: 0.14 }, arch: { much: 9, at: 0.93 }, sway: 0.01, roll: 1.4, bend: 1.5, nod: { much: 6, times: 1, at: 0.66 } },
  stalk: { time: 2, stride: 0.95, down: 0.75, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, lift: [0.17, 0.13], flex: [62, 22], curl: 48, tip: 18, carry: -0.06, bob: { much: 0.01, times: 2, at: 0.1 }, sway: 0.045, roll: 3, bend: 5, nod: { much: 1, times: 2, at: 0 } },
};
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: ClipFn, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** One of the plan's clips with something of this animal's own over it. */
const with_ = (name: string, more: ClipFn, o: Partial<AnimalClip> = {}): AnimalClip => ({ ...QUADRUPED[name], ...o, fn: (p, t, u, a) => { QUADRUPED[name].fn(p, t, u, a); more(p, t, u, a); } });
/** Its ears are never both at the same thing: each turns by itself, `at` in rounds (whole ones over a loop). */
const radar = (p: APose, at: number, much = 1): APose => p.ears({ turn: much * (22 * wave(at) + 10 * wave(at * 2 + 0.2)), back: 7 * much * wave(at * 2 + 0.1) }, 'L').ears({ turn: much * (24 * wave(at + 0.37) - 9 * wave(at * 3)), back: 8 * much * wave(at + 0.7) }, 'R');
/** The horn brought to bear: the head hung low before the forefeet, `k` of the way. */
const level = (p: APose, a: ClipContext, k: number): APose => p.neck({ up: (-22 - (a.manner.neck ?? 0)) * k }).head({ up: (2 - (a.manner.head ?? 0)) * k });
/** A forefoot scrapes the ground back, `at` in rounds: up, out ahead, down and hard back. */
function scrape(p: APose, id: 'FL' | 'FR', at: number, k: number): void {
  const v = at - Math.floor(at), up = hold(v, 0, 0.18, 0.28, 0.42), way = keys(v, [[0, -0.16], [0.3, 0.3], [0.42, 0.3], [0.85, -0.2], [1, -0.16]]);
  p.shift(id, { up: 0.17 * up * k, ahead: way * k, flex: 46 * up * k, tip: 16 * k * hold(v, 0.6, 0.85, 0.95, 1) });
}
/** On its side in the mud and rocking there, `k` of the way over, its feet in the air going at `at` rounds. */
function roll(p: APose, k: number, at: number, much: number): void {
  down(p, k);
  // (over its own legs, which hold it up as it goes)
  p.sink = 0.02 - 0.17 * Math.sin(Math.PI * clamp(k, 0, 1)) * smoothstep(0.15, 0.55, k);
  p.roll += 13 * much * wave(at) * k;
  const f = smoothstep(0.02, 0.4, k);
  [['FL', 0, 22, 34], ['FR', 0.3, 16, 20], ['HL', 0.55, -14, -38], ['HR', 0.8, -4, -24]].forEach(([id, o, a, b]) => { const w = wave(at * 2 + (o as number)) * much; p.leg(id as string, { free: f, joints: id === 'FL' || id === 'FR' ? [(a as number) + 16 * w, (b as number) + 20 * w, -26 - 18 * w, -20] : [(a as number) + 14 * w, (b as number) - 16 * w, 30 + 14 * w, -14] }); });
}
/**
 * The chin kept off the ground: a head as long as a leg would plough it on a short-legged breed. How low the lip comes is
 * reckoned from the pose before it is solved, and the neck lifted by what is wanting.
 */
function clear(p: APose, a: ClipContext): void {
  if (p.lie > 0 || p.muzzle || p.through) return;
  const s = p.skel, hs = s.at[s.index.LeftEye].x / EYE[0], way: number[] = [], X = new Vector3(1, 0, 0), Q = () => new Quaternion(), low = ([[0, -0.085, 0.32], [0, -0.108, 0.24]] as V3[]).map((q) => new Vector3(...hang(q)).multiplyScalar(hs));
  for (let i = s.index.Head; i >= 0; i = s.parent[i]) way.unshift(i);
  for (let n = 0; n < 4; n++) {
    const at = s.at[0].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)), q = Q().setFromAxisAngle(new Vector3(0, 1, 0), p.left * DEG).multiply(Q().setFromAxisAngle(X, -p.up * DEG)).multiply(Q().setFromAxisAngle(new Vector3(0, 0, 1), p.roll * DEG)).multiply(p.turns.get(s.names[0]) ?? Q()), root = new Vector3();
    for (let i = 1; i < way.length; i++) { at.add(s.at[way[i]].clone().sub(s.at[way[i - 1]]).applyQuaternion(q)); q.multiply(p.turns.get(s.names[way[i]]) ?? Q()); if (s.names[way[i]] === 'Neck1') root.copy(at); }
    const y = Math.min(...low.map((v) => v.clone().applyQuaternion(q).add(at).y)), want = 0.035 * a.L - y;
    if (want < 0.001) return;
    p.neck({ up: want / Math.max(0.1, at.z + 0.2 * hs - root.z) / DEG });
  }
}
const CLIPS: Record<string, AnimalClip | null> = {
  ...fights(['Jab', 'Butt', 'Charge']),
  Idle: with_('Idle', (p, t, u) => { radar(p, u * 2); p.tail({ left: 16 * hold(t, 3.8, 4, 4.1, 4.4) - 14 * hold(t, 4.1, 4.4, 4.5, 4.9) }); }),
  LookAround: with_('LookAround', (p, _t, u) => { radar(p, u * 3, 0.7); }),
  Alert: clip('Head up and listen', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    // it sees next to nothing: it listens and smells
    p.neck({ up: 17, left: 7 * wave(u) }).head({ up: 9 + 2.2 * wave(u * 8) * hold(t, 0.4, 0.9, 2.4, 3), left: 6 * wave(u - 0.05) });
    p.up += 2.5;
    radar(p, u * 2, 1.2);
    p.ears({ back: -10 });
    p.leg('FR', { ahead: -0.06 });
    p.tail({ up: 26, curl: 26 });
    p.breathe(u * 4, 0.8);
    p.blink(blinks(t, 2.9));
  }),
  Walk: with_('Walk', (p, _t, u) => { radar(p, u, 0.5); }),
  Trot: with_('Trot', (p, _t, u) => { p.neck({ up: 3 }); p.tail({ up: 8, curl: 22 }); void u; }),
  Canter: with_('Canter', (p) => { p.tail({ curl: 26 }); }),
  Run: with_('Run', (p) => { p.neck({ up: 8 }); p.jaw(-3); p.tail({ curl: 30 }); }),
  Jump: clip('Hop', 'move', 1.1, false, (p, t, _u, a) => {
    carried(p, a, ramp(t, 0.1, 0.4));
    // as much as so heavy a thing gets off the ground: forefeet, hind feet, thud
    const crouch = hold(t, 0, 0.26, 0.31, 0.44), v = clamp((t - 0.42) / 0.3, 0, 1), rise = 4 * v * (1 - v), land = hold(t, 0.68, 0.82, 0.86, 1.1), air = hold(t, 0.38, 0.46, 0.66, 0.74);
    p.y += -0.17 * crouch + 0.27 * rise - 0.15 * land;
    p.up += -5 * crouch + keys(t, [[0.28, 0], [0.42, 13], [0.58, 0], [0.74, -11], [0.9, -3], [1.1, 0]]);
    p.spine({ arch: 6 * crouch - 5 * air + 6 * land });
    p.leg('F', { flat: 1 - air, up: 0.27 * rise + 0.17 * hold(t, 0.33, 0.48, 0.56, 0.72), ahead: keys(t, [[0.3, 0], [0.5, 0.14], [0.7, 0.2], [0.84, 0.05], [1.1, 0]]), flex: 80 * hold(t, 0.34, 0.48, 0.56, 0.72), curl: 50 * air });
    p.leg('H', { flat: 1 - air, up: 0.27 * rise + 0.08 * hold(t, 0.5, 0.62, 0.66, 0.78), ahead: keys(t, [[0, 0], [0.26, 0.04], [0.46, -0.22], [0.64, -0.06], [0.8, 0.12], [1.1, 0]]), tip: 34 * hold(t, 0.32, 0.42, 0.42, 0.5), curl: 40 * air });
    p.level(0.6);
    p.neck({ up: 5 * land });
    p.tail({ up: 18 * air });
    p.ears({ back: 20 * hold(t, 0.36, 0.48, 0.74, 1) });
  }, { marks: { leap: 0.42, land: 0.72 } }),
  SitDown: clip('Sit back on its haunches', 'rest', 1.5, false, (p, t, _u, a) => (carried(p, a), haunches(p, keys(t, [[0, 0], [1.1, 1.04], [1.5, 1]]), a)), { into: 'Sit' }),
  Sit: clip('Sit on its haunches', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    haunches(p, 1, a);
    p.breathe(u * 2, 1.2);
    p.neck({ left: 9 * wave(u) }).head({ left: 7 * wave(u), tilt: 4 * wave(u + 0.3) });
    radar(p, u * 2);
    p.blink(blinks(t, 0.8, 2.6, 4.1));
  }),
  StandUp: clip('Up off its haunches', 'rest', 1.2, false, (p, t, _u, a) => (carried(p, a), haunches(p, keys(t, [[0, 1], [0.95, -0.03], [1.2, 0]]), a)), { into: 'Idle' }),
  LieDown: with_('LieDown', (p, t) => { const f = hold(t, 0, 0.7, 0.7, 1.6); p.up += 6 * f; p.neck({ up: 12 * f }); }, { length: 1.8 }),
  FallAsleep: clip('Fall asleep', 'rest', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    lie(p, 1);
    chin(p, a, keys(t, [[0, 0], [0.8, 0.4], [1.2, 0.22], [2.3, 1.02], [2.8, 1]]));
    p.blink(keys(t, [[0, 0], [0.7, 0.7], [1.1, 0.3], [1.9, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    lie(p, 1);
    chin(p, a, 1);
    p.breathe(u, 2.4);
    p.blink(1);
    // (an ear keeps watch)
    p.ears({ turn: 34 * hold(t, 1.2, 1.4, 1.9, 2.2), back: -8 * hold(t, 3, 3.05, 3.1, 3.25) }, 'L').ears({ turn: 26 * hold(t, 3.4, 3.6, 4, 4.3) }, 'R');
  }),
  Stretch: clip('Stretch', 'feel', 3, false, (p, t, _u, a) => {
    carried(p, a);
    // long and low forward, and each hind leg let trail after it
    const f = hold(t, 0.1, 0.8, 2.1, 2.8), l = hold(t, 0.5, 0.95, 1.2, 1.6), r = hold(t, 1.45, 1.85, 2.1, 2.6);
    p.z += 0.12 * f;
    p.y -= 0.05 * f;
    p.up -= 4 * f;
    p.spine({ arch: -9 * f });
    lean(p, 1.1 * (r - l));
    p.shift('HL', { ahead: -0.26 * l, up: 0.05 * l, tip: 26 * l }).shift('HR', { ahead: -0.26 * r, up: 0.05 * r, tip: 26 * r });
    p.shift('FL', { ahead: 0.12 * f }).shift('FR', { ahead: 0.05 * f });
    p.neck({ up: 7 * f }).head({ up: 13 * f });
    p.jaw(9 * hold(t, 0.8, 1.2, 1.6, 2));
    p.tail({ up: 30 * f, curl: 24 * f });
    p.ears({ back: 16 * f });
    p.blink(hold(t, 0.6, 1, 1.9, 2.4));
  }),
  Threaten: clip('Lower the horn and paw', 'fight', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    level(p, a, 1);
    p.y -= 0.05;
    p.up -= 3;
    lean(p, -1.1);
    scrape(p, 'FL', u * 2, 1);
    // two hard breaths, and the horn swung a little at whoever it is
    p.neck({ left: 5 * wave(u) }).head({ up: 2.5 * wave(u * 2 + 0.3), left: 5 * wave(u + 0.05), tilt: 4 * wave(u) });
    p.ears({ back: 26 + 5 * wave(u * 4) });
    p.tail({ up: 42, curl: 34, wave: 6, at: u * 2 });
    p.breathe(u * 4, 1.4);
    p.blink(0.22);
    void t;
  }),
  Attack: clip('Jab with the horn', 'fight', 0.95, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.24, 0.27, 0.42), s = hold(t, 0.28, 0.42, 0.5, 0.92);
    p.z += -0.12 * w + 0.26 * s;
    p.y += -0.08 * w - 0.02 * s;
    p.up += -5 * w + 6 * s;
    level(p, a, 0.75 * hold(t, 0, 0.22, 0.32, 0.55));
    p.neck({ up: 14 * s }).head({ up: 20 * s, tilt: -10 * s, left: 5 * s });
    p.leg('FL', { ahead: 0.3 * s, up: 0.13 * hold(t, 0.28, 0.36, 0.36, 0.44), flex: 34 * hold(t, 0.28, 0.36, 0.36, 0.44) });
    p.leg('FR', { ahead: 0.2 * s, up: 0.09 * hold(t, 0.32, 0.4, 0.4, 0.47) });
    p.leg('H', { tip: 22 * s });
    p.ears({ back: 30 * Math.max(w, s) });
    p.tail({ up: 40 * Math.max(w, s), curl: 20 * s });
    p.blink(0.3 * s);
  }, { marks: { bite: 0.42 } }),
  // three hot breaths through the nose, and then the squeal nobody expects of it
  Call: clip('Snort and squeal', 'voice', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const puff = (at: number) => hold(t, at, at + 0.07, at + 0.1, at + 0.24), h = puff(0.2) + puff(0.5) + puff(0.8), k = hold(t, 1, 1.25, 1.75, 2.2), s = hold(t, 1.12, 1.25, 1.75, 1.95);
    p.neck({ up: -7 * h + 13 * k }).head({ up: -5 * h + 15 * k + 0.9 * s * wave(t * 13) });
    p.up += -1.5 * h + 2.5 * k;
    p.y -= 0.02 * h;
    p.spine({ arch: 5 * h - 5 * k });
    p.breathe(t, 0.6);
    p.jaw(7 * h + 21 * s + 2 * s * wave(t * 13));
    p.ears({ back: 12 * h + 20 * k });
    p.tail({ up: 14 * h + 34 * k, curl: 20 * k });
    p.blink(0.35 * h + 0.45 * s);
  }, { marks: { call: 1.15, snort: 0.24 } }),
  Eat: with_('Eat', (p, t, u) => { radar(p, u * 2, 0.5); p.head({ left: 5 * wave(t * 0.5) }); }),
  Sniff: with_('Sniff', (p, _t, u) => { radar(p, u * 2, 0.8); }),
  Scared: with_('Scared', (p, t, u) => { p.y += 0.09; p.neck({ up: 17 }).head({ up: 1.2 * (wave(u * 29) - wave(t * 12)) }); p.tail({ up: 20 }); }),

  // its own
  Charge: clip('Charge', 'fight', 'charge', true, (p, _t, u, a) => {
    carried(p, a, 1);
    level(p, a, 0.8);
    stride(p, a.gaits.charge, u);
    p.level(0.8);
    p.head({ up: 3 });
    p.tail({ up: 12, curl: 34, dip: 5, at: u });
    p.ears({ back: 34 + 8 * wave(u + 0.3) });
    p.jaw(4);
    p.blink(0.2);
  }),
  Skid: clip('Pull up out of a charge', 'fight', 1.5, false, (p, t, _u, a) => {
    carried(p, a, 1 - ramp(t, 0.5, 1.3));
    // all four feet go in ahead of it, the hind end comes down, and it rocks back over them
    const k = keys(t, [[0, 0.35], [0.22, 1], [0.6, 0.85], [0.95, -0.12], [1.25, 0.03], [1.5, 0]]), b = Math.max(0, k);
    p.y -= 0.17 * b;
    p.z -= 0.16 * k;
    p.up += 7 * k;
    p.hips(10 * b);
    p.leg('FL', { ahead: 0.24 * b, tip: -6 * b }).leg('FR', { ahead: 0.14 * b, tip: -6 * b }).leg('HL', { ahead: 0.3 * b, out: 0.06 * b }).leg('HR', { ahead: 0.2 * b, out: 0.06 * b });
    level(p, a, 0.8 * (1 - ramp(t, 0.1, 0.5)));
    p.neck({ up: 12 * hold(t, 0.12, 0.4, 0.6, 1.2) }).head({ up: -7 * hold(t, 0.12, 0.4, 0.6, 1.1), left: 9 * hold(t, 0.8, 1.05, 1.1, 1.45) });
    p.ears({ back: 30 * (1 - ramp(t, 0.5, 1)) });
    p.tail({ up: 20 * b });
    p.jaw(8 * hold(t, 0.1, 0.3, 0.6, 1));
  }, { into: 'Idle', marks: { stop: 0.65 } }),
  HornToss: clip('Toss with the horn', 'fight', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    // down under it, a set of the feet, and up with the whole forehand behind the horn
    const w = hold(t, 0.02, 0.42, 0.5, 0.66), s = keys(t, [[0.5, 0], [0.74, 1.08], [0.9, 1], [1.4, 0]]), up = clamp(s, 0, 1);
    p.y += -0.1 * w + 0.01 * s;
    p.z += -0.05 * w + 0.12 * s;
    p.up += -3 * w + 8 * s;
    p.hips(6 * w);
    level(p, a, 0.75 * w);
    p.neck({ up: 24 * s, left: -7 * w + 10 * s }).head({ up: -5 * w + 33 * s, tilt: 7 * w - 9 * s });
    p.leg('FL', { ahead: 0.1 * up, out: 0.05 * w, up: 0.07 * hold(t, 0.62, 0.74, 0.8, 0.95), flex: 26 * hold(t, 0.62, 0.74, 0.8, 0.95) }).leg('FR', { ahead: 0.04 * up, out: 0.05 * w, up: 0.04 * hold(t, 0.65, 0.76, 0.8, 0.92) });
    p.leg('H', { ahead: 0.05 * w, tip: 18 * up });
    p.tail({ up: 44 * up, curl: 26 * up });
    p.ears({ back: 32 * Math.max(w, up) });
    p.jaw(9 * up);
    p.blink(0.6 * hold(t, 0.52, 0.62, 0.76, 0.95));
  }, { marks: { under: 0.5, toss: 0.7 } }),
  PawGround: clip('Scrape the ground', 'tricks', 2.8, true, (p, t, u, a) => {
    carried(p, a);
    // two with the left forefoot, two with the right
    const l = hold(t, 0, 0.12, 1.25, 1.4), r = hold(t, 1.4, 1.55, 2.65, 2.8);
    lean(p, -1.2 * l + 1.2 * r);
    scrape(p, 'FL', t / 0.7, l);
    scrape(p, 'FR', t / 0.7, r);
    p.neck({ up: -9, left: 4 * (r - l) }).head({ up: 3 * wave(u * 4), left: 4 * (r - l) });
    p.look(0, -14);
    radar(p, u, 0.6);
    p.tail({ up: 20 + 10 * wave(u * 2), curl: 16 });
    p.breathe(u * 3);
    p.blink(blinks(t, 0.6, 2));
  }, { marks: { scrape: 0.35 } }),
  RubHorn: clip('Hone the horn on the ground', 'tricks', 3, true, (p, t, u, a) => {
    carried(p, a);
    const tuck = Math.min(1, Math.pow(a.body.legs / a.body.head, 1.6)); // a big head on short legs has less room under it
    p.y -= 0.05 - 0.14 * (1 - tuck) + 0.16 * Math.max(0, a.body.legs - 1.05);
    p.shift('FL', { ahead: 0.12 });
    p.shift('FR', { ahead: -0.07 });
    const go = wave(u * 3), side = wave(u);
    // the horn lies along the ground: the nose is tucked right in, and the shoulders push
    p.muzzle = { k: 1, y: 0.2 + 0.02 * wave(u * 3 + 0.25), pitch: -58 * tuck };
    p.z += 0.045 * go;
    p.up += 1.2 * wave(u * 3 + 0.2);
    p.neck({ left: 6 * side, up: 36 * (1 - tuck) }).head({ tilt: 13 * side + 6 * go, left: 5 * go });
    p.ears({ back: 16 + 6 * wave(u * 6) });
    p.tail({ up: 14, wave: 8, at: u * 2 });
    p.blink(Math.max(0.35, blinks(t, 1.1, 2.4)));
    p.breathe(u * 2);
  }),
  // the head thrown up and the upper lip rolled back, to taste what is on the air
  Flehmen: clip('Taste the air', 'tricks', 3.6, false, (p, t, u, a) => {
    carried(p, a);
    const d = hold(t, 0, 0.5, 0.7, 1.1), k = hold(t, 0.9, 1.5, 2.6, 3.3);
    p.neck({ up: -8 * d + 22 * k, left: 4 * k * wave(t * 0.5) }).head({ up: -4 * d + 27 * k + 1.6 * k * wave(t * 3) });
    p.up += 3 * k;
    p.jaw(12 * k);
    p.look(0, 10 * k);
    p.ears({ back: 18 * k, out: 8 * k });
    p.tail({ up: 18 * k, curl: 20 * k });
    p.breathe(t * 1.5, 0.7);
    p.blink(Math.max(0.72 * k, blinks(t, 0.4)));
    void u;
  }),
  Browse: clip('Pick leaves off a bush', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    // it reaches, hooks a twig in with its lip, bites it through, pulls, chews
    const r = hold(t, 0.1, 0.7, 1.15, 1.6), tug = hold(t, 1, 1.15, 1.2, 1.55);
    p.neck({ up: 11 + 13 * r - 5 * tug, left: 9 * wave(u) + 7 * tug }).head({ up: 9 + 15 * r - 9 * tug, left: 6 * wave(u), tilt: 9 * tug });
    p.z += 0.05 * r;
    p.leg('FL', { ahead: 0.06 });
    p.leg('FR', { ahead: -0.07 });
    p.jaw(17 * hold(t, 0.55, 0.8, 0.85, 1) + (4.5 + 4.5 * wave(t * 2)) * hold(t, 1.7, 2, 3.7, 4));
    p.head({ left: 2.5 * wave(t * 2 + 0.25) * hold(t, 1.7, 2, 3.7, 4) });
    radar(p, u * 2, 0.6);
    wag(p, t, 9, 0.5);
    p.breathe(u * 2, 0.6);
    p.blink(blinks(t, 1.1, 2.9));
  }, { marks: { bite: 1 } }),
  WallowDown: clip('Into the mud', 'tricks', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    lie(p, ramp(t, 0.2, 1.4));
    p.up -= 6 * hold(t, 0, 0.6, 0.65, 1.4);
    const k = keys(t, [[1.35, 0], [2.4, 1.02], [2.6, 1]]);
    if (k > 0) roll(p, k, 0, 0), (p.lie = Math.max(p.lie, ramp(t, 0.2, 1.4)));
    wallow(p, a, clamp(k, 0, 1), 0);
  }, { into: 'Wallow' }),
  Wallow: clip('Wallow', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    roll(p, 1, u * 2, 1);
    wallow(p, a, 1, u);
    p.breathe(u * 3, 1.2);
    p.blink(Math.max(0.5 + 0.2 * wave(u), blinks(t, 1.4, 3.6)));
  }),
  WallowUp: clip('Out of the mud', 'tricks', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = 1 - keys(t, [[0.1, 0], [1.05, 1.03], [1.25, 1]]), l = 1 - ramp(t, 0.95, 2.2);
    lie(p, l);
    if (k > 0.001) roll(p, k, 0, 0), (p.lie = Math.max(p.lie, l));
    wallow(p, a, clamp(k, 0, 1), 0);
    p.up += 9 * hold(t, 1, 1.5, 1.55, 2.2);
    p.level(0.4);
  }, { into: 'Idle' }),
};
/** Down on its haunches as it stops for a moment when it gets up: the hind legs out before it, `k` of the way. */
function haunches(p: APose, k: number, a: ClipContext): void {
  // (forelegs that are short hold it up less)
  const s = Math.pow(clamp(a.body.legs, 0.6, 1), 1.6);
  p.y -= 0.24 * k;
  p.z -= 0.1 * k;
  p.up += 25 * s * k;
  p.hips(16 * k);
  p.leg('H', { lay: k, ahead: 0.42 * k, out: 0.26 * k, splay: 26 * k });
  p.leg('F', { ahead: -0.1 * k });
  p.neck({ up: -8 * k }).head({ up: -12 * k });
  p.tail({ sweep: 30 * k });
}
/** Its chin laid on the ground, `k` of the way. */
const chin = (p: APose, a: ClipContext, k: number): APose => p.neck({ up: (-7 - (a.manner.neck ?? 0)) * k, left: 7 * k }).head({ up: (31 - (a.manner.head ?? 0)) * k, tilt: 4 * k }).tail({ sweep: 50 * k }).ears({ back: 12 * k, out: 6 * k });
/** What the head and the tail do while it lies in it: the head rubbed up and down, the tail slapped. */
function wallow(p: APose, a: ClipContext, k: number, u: number): void {
  p.neck({ up: (-(a.manner.neck ?? 0) - 6 + 13 * wave(u * 2)) * k, left: 7 * wave(u) * k }).head({ up: (-6 + 9 * wave(u * 2 - 0.12)) * k, tilt: 8 * wave(u) * k });
  p.jaw(5 * k);
  p.ears({ back: (14 + 12 * wave(u * 4)) * k });
  p.tail({ up: 12 * k, wave: 10 * k, at: u * 3 });
}

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
const IRON = { kind: 'metal', color: '#7d8288' } as const, HIDE = { kind: 'leather', color: '#5b3626' } as const;
/** How far cloth and leather lie out over a winter coat. */
const puff = (k: Kit): number => (k.b('hair') > 0.45 ? 0.03 * k.b('hair') : 0);
/** The middle line of the trunk for what lies over the back, from the rump (0) to the shoulders (1). */
function over(k: Kit, from: number, to: number, n = 7): V3[] {
  const z0 = k.j('Hips')[2] - 0.08, z1 = k.j('Chest')[2] + 0.08, by = k.j('Body')[1] - 0.06;
  return Array.from({ length: n }, (_, i) => { const z = lerp(z0, z1, lerp(from, to, i / (n - 1))), top = k.flesh.hit([0, by, z], [0, 1, 0], 2, true), low = k.flesh.hit([0, by, z], [0, -1, 0], 2, true); return [0, top && low ? top.y * 0.55 + low.y * 0.45 : by, z] as V3; });
}
type At = { p: Vector3; n: Vector3 };
/** The skin right over the middle line. */
const ridge = (k: Kit, z: number, off: number): At => { const p = k.flesh.hit([0, k.j('Body')[1] - 0.05, z], [0, 1, 0], 2, true) ?? new Vector3(0, 0.6, z), n = k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true); n.x = 0; n.normalize(); return { p: p.addScaledVector(n, off), n }; };
/** A thing made along +Y, stood on a place the way its normal goes. */
const stood = (q: At): Matrix4 => { const z = new Vector3(0, 0, 1).addScaledVector(q.n, -q.n.z); if (z.lengthSq() < 0.05) z.set(0, 1, 0).addScaledVector(q.n, -q.n.y); z.normalize(); return new Matrix4().makeBasis(new Vector3().crossVectors(q.n, z), q.n, z).setPosition(q.p); };
/** An iron spike on a round plate with a rolled edge. `back` leans it toward the tail. */
function thorn(k: Kit, q: At, len: number, r: number, skin: Skin, back = 0.12): void {
  const M = stood(q);
  lathe(k.sink('iron'), turned([[0.001, r * 0.42], [r * 0.55, r * 0.4], [r * 1.05, r * 0.24], [r * 1.42, r * 0.2], [r * 1.5, r * 0.05], [r * 1.42, -r * 0.12]]), M, skin, { cols: k.n(12) });
  const d = q.n.clone().add(new Vector3(0, 0.12, -back)).normalize();
  k.spike('spike', [q.p.clone().addScaledVector(q.n, r * 0.25), q.p.clone().addScaledVector(q.n, r * 0.25 + len * 0.5).addScaledVector(d, len * 0.02), q.p.clone().addScaledVector(q.n, r * 0.25 + len * 0.45).addScaledVector(d, len * 0.55)], r * 0.92, skin, { steps: 5, cols: k.n(8), tip: 0.05 });
}
/** Rivets along a strap (`Kit.strap`'s points), `n` of them, off to one side of it by `dz`. */
const rivets = (k: Kit, s: At[], n: number, r: number, dz: Vector3, skin: (p: Vector3) => Skin, sink = 'iron'): void => { for (let i = 0; i < n; i++) { const q = s[Math.round((i / n) * s.length) % s.length]; k.bead(sink, q.p.clone().add(dz), r, skin(q.p), { rows: 4, cols: 6 }); } };
/** An iron ring lying on the skin. */
function hoop(k: Kit, sink: string, q: At, r: number, w: number, skin: Skin): void {
  const M = stood(q), x = new Vector3().setFromMatrixColumn(M, 0), z = new Vector3().setFromMatrixColumn(M, 2);
  sweep(k.sink(sink), Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return q.p.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r); }), w, skin, { closed: true, cols: 6 });
}
/** A strap laid over the skin from one place to another. */
function lash(k: Kit, sink: string, a: Vector3, b: Vector3, wide: number, thick: number, off: number, n = 6): Vector3[] {
  const pts = Array.from({ length: n + 1 }, (_, i) => { const g = k.flesh.onto(a.clone().lerp(b, i / n), true); return { p: g.p.clone().addScaledVector(g.n, off + thick), n: g.n.clone() }; }), up = pts.reduce((v, q) => v.add(q.n), new Vector3()).normalize();
  k.cord(sink, pts.map((q) => q.p), [thick, wide / 2], k.trunkAt, { up, cols: 8 });
  return pts.map((q) => q.p);
}
/** A daisy: petals round a yellow button, facing `n`. */
function daisy(k: Kit, at: Vector3, n: Vector3, r: number, skin: Skin, turn = 0): void {
  const x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + turn, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); k.lock(at.clone().addScaledVector(d, r * 0.22), d.clone().addScaledVector(n, 0.22), { len: r * 0.82, wide: r * 0.2, thick: 0.28, belly: 0.62, flat: new Vector3().crossVectors(n, d), skin, sink: 'petal', points: 3 }); }
  ball(k.sink('button'), new Matrix4().makeBasis(x, n, y).scale(new Vector3(r * 0.32, r * 0.2, r * 0.32)).setPosition(at.clone().addScaledVector(n, r * 0.06)), skin, { rows: 5, cols: 9 });
}
/** One of the small birds that live on it: `peck` has it bent to its work, else it looks about. */
function bird(k: Kit, q: At, ahead: Vector3, size: number, skin: Skin, peck: boolean): void {
  const up = new Vector3(0, 1, 0).lerp(q.n, 0.3).normalize(), z = ahead.clone().addScaledVector(up, -ahead.dot(up)).normalize(), x = new Vector3().crossVectors(up, z), M = new Matrix4().makeBasis(x, up, z).scale(new Vector3(size, size, size)).setPosition(q.p), P = (a: number, b: number, c: number) => new Vector3(a, b, c).applyMatrix4(M), rot = (a: number) => new Matrix4().makeRotationX(a * DEG);
  const egg = (sink: string, c: V3, r: V3, tilt = 0, rows = 8, cols = 12) => ball(k.sink(sink), M.clone().multiply(new Matrix4().makeTranslation(...c)).multiply(rot(tilt)).scale(new Vector3(...r)), skin, { rows, cols: k.n(cols) }), tilt = peck ? 12 : -28, head: V3 = peck ? [0.02, 0.33, 0.43] : [0, 0.76, 0.23];
  for (const s of [1, -1]) {
    k.cord('leg', [P(0.09 * s, 0.34, 0), P(0.1 * s, 0.16, -0.035), P(0.11 * s, 0.015, 0.03)], size * 0.02, skin, { cols: 5 });
    for (const a of [-28, 0, 28, 180]) k.cord('leg', [P(0.11 * s, 0.02, 0.03), P(0.11 * s + Math.sin(a * DEG) * 0.06, 0.03, 0.03 + Math.cos(a * DEG) * 0.06), P(0.11 * s + Math.sin(a * DEG) * 0.12, 0, 0.03 + Math.cos(a * DEG) * 0.12)], size * 0.014, skin, { cols: 5 });
  }
  egg('feather', [0, 0.43, -0.02], [0.185, 0.19, 0.34], tilt);
  egg('belly', [0, 0.4, 0.045], [0.172, 0.175, 0.28], tilt);
  // the neck, the head, and the thick bill with a yellow root
  k.spike('feather', [P(0, 0.48, 0.12), P(0, lerp(0.5, head[1], 0.6), lerp(0.18, head[2], 0.55)), P(...head)], size * 0.155, skin, { tip: 0.82, steps: 5, cols: k.n(10) });
  egg('feather', head, [0.135, 0.13, 0.15], peck ? 40 : 0);
  const d: V3 = peck ? [0.0, -0.8, 0.6] : [0, -0.12, 1], B = (f: number, h = 0) => P(head[0] + d[0] * f, head[1] + d[1] * f + h * d[2], head[2] + d[2] * f - h * d[1]);
  k.spike('yellow', [B(0.08), B(0.13), B(0.19)], size * 0.075, skin, { tip: 0.72, steps: 3, cols: 7 });
  k.spike('bill', [B(0.165), B(0.25, 0.012), B(0.33, -0.012)], size * 0.056, skin, { tip: 0.28, steps: 4, cols: 7 });
  for (const s of [1, -1]) { const e = P(head[0] + 0.108 * s, head[1] + 0.035 * (peck ? 0.9 : 1), head[2] + 0.06 * (peck ? 1.2 : 1)); k.bead('yellow', e, size * 0.042, skin, { rows: 6, cols: 9 }); k.bead('eye', e.clone().addScaledVector(x, s * size * 0.02).addScaledVector(z, size * 0.01), size * 0.03, skin, { rows: 5, cols: 8 }); }
  // folded wings, long feathers crossed over the tail
  for (const s of [1, -1]) {
    ball(k.sink('wing'), M.clone().multiply(new Matrix4().makeTranslation(0.155 * s, 0.46, -0.05)).multiply(rot(tilt + 6)).multiply(new Matrix4().makeRotationY(-8 * s * DEG)).scale(new Vector3(0.055, 0.135, 0.27)), skin, { rows: 7, cols: k.n(10) });
    for (let i = 0; i < 4; i++) k.lock(P(0.165 * s, 0.4 + 0.035 * i - (peck ? 0 : 0.03), -0.12), z.clone().multiplyScalar(-1).addScaledVector(up, (peck ? 0.12 : -0.5) + 0.05 * i).addScaledVector(x, -s * 0.24), { len: size * (0.42 - 0.05 * i), wide: size * 0.05, thick: 0.4, flat: up, skin, sink: 'wing', points: 3 });
  }
  for (let i = -2; i <= 2; i++) k.lock(P(0.03 * i, peck ? 0.4 : 0.3, -0.24), z.clone().multiplyScalar(-1).addScaledVector(up, peck ? 0.16 : -0.55).addScaledVector(x, 0.09 * i), { len: size * (0.46 - 0.03 * Math.abs(i)), wide: size * 0.042, thick: 0.3, flat: x, skin, sink: i % 2 ? 'wing' : 'feather', belly: 0.7, points: 3 });
}

const WEAR: WearDef[] = [
  {
    id: 'rhino-harness', label: 'Spiked harness', about: 'Three bands of thick leather joined along the spine, with iron plates and a spike wherever somebody might want to sit.', slot: 'body',
    channels: { strap: HIDE, edge: { kind: 'leather', color: '#3a2219' }, iron: IRON, spike: { kind: 'metal', color: '#b4b9bd' }, buckle: { kind: 'metal', color: '#a8853f' } },
    build(k) {
      const g = k.need('girth'), r = g.r, up = puff(k), t = r * 0.06, W = r * 0.27, hz = k.j('Hips')[2], by = k.j('Body')[1], n1 = k.j('Neck1'), z2 = hz + 0.13, skin = k.trunkAt, X = new Vector3(0, 0, 1);
      const band = (c: V3, n: V3, w: number) => { const s = k.strap('strap', c, n, { wide: w, thick: t, off: t * 0.5 + up }), z = new Vector3(...n).normalize(); for (const e of [-1, 1]) sweep(k.sink('edge'), s.map((q) => q.p.clone().addScaledVector(z, (e * w) / 2)), t * 0.55, (_p, f) => skin(s[Math.round(f * s.length) % s.length].p), { closed: true, cols: 5 }); rivets(k, s, 26, t * 0.42, z.clone().multiplyScalar(w * 0.33), skin); rivets(k, s, 26, t * 0.42, z.clone().multiplyScalar(-w * 0.33), skin); return s; };
      const A = band([0, g.at.y, g.at.z - 0.004], [0, 0, 1], W), B = band([0, by - 0.05, z2], [0, 0, 1], W * 0.9), C = band([0, n1[1] - 0.03, n1[2] - 0.035], [0, 0.3, 1], W * 0.9), pick = (s: At[], f: number): At => s[(Math.round(f * s.length) + s.length) % s.length];
      // the strap along the spine, and the ones over the shoulder and along the flank
      const from = B[0].p.z, to = C[0].p.z, line = Array.from({ length: 13 }, (_, i) => ridge(k, lerp(from, to, i / 12), t * 1.3 + up));
      k.cord('strap', line.map((q) => q.p), [t * 0.6, W * 0.42], skin, { up: new Vector3(0, 1, 0), cols: 8 });
      for (const s of [1, -1]) {
        for (const [a, b] of [[0.2, 0.17], [0.3, 0.32]]) { const p = pick(C, s * a), q = pick(A, s * b); lash(k, 'strap', p.p, q.p, W * 0.62, t * 0.6, t * 1.1 + up); }
        const p = pick(A, s * 0.24), q = pick(B, s * 0.23);
        lash(k, 'strap', p.p, q.p, W * 0.62, t * 0.6, t * 1.1 + up);
        for (const e of [p, q, pick(C, s * 0.2)]) { const at = { p: e.p.clone().addScaledVector(e.n, t * 1.1), n: e.n }; hoop(k, 'iron', at, W * 0.4, t * 0.42, skin(e.p)); k.bead('iron', at.p, [t * 0.7, t * 0.7, t * 0.7], skin(e.p), { rows: 5, cols: 8 }); }
        const b1 = pick(A, s * 0.36), b2 = pick(B, s * 0.34);
        for (const e of [b1, b2]) buckle(k, 'buckle', { p: e.p.clone().addScaledVector(e.n, t * 0.4), n: e.n }, W * 1.25, new Vector3(0, 0, 1), skin(e.p));
        for (const [ring, f, z] of [[A, 0.085, 1], [A, 0.165, 0.85], [B, 0.085, 0.95], [B, 0.165, 0.8], [C, 0.09, 0.95], [C, 0.36, 0.8], [C, 0.43, 0.8]] as const) { const e = pick(ring, s * f); thorn(k, e, r * 0.36 * z, r * 0.1 * z, skin(e.p)); }
      }
      for (const [f, z] of [[0, 0.95], [0.25, 0.8], [0.5, 0.85], [0.72, 1.25], [0.88, 1.15], [1, 1]]) { const q = ridge(k, lerp(from, to, f), t * 1.8 + up); thorn(k, q, r * 0.46 * z, r * 0.115 * z, skin(q.p), 0.3); }
      void X;
    },
  },
  {
    id: 'rhino-birds', label: 'Birds on its back', about: 'Two small birds that ride along, pick ticks, and shout when somebody comes.', slot: 'back',
    channels: { feather: { kind: 'leather', color: '#6b5442' }, wing: { kind: 'leather', color: '#463529' }, belly: { kind: 'leather', color: '#d3b386' }, bill: { kind: 'plastic', color: '#c23a2c' }, yellow: { kind: 'plastic', color: '#e8bd3e' }, eye: { kind: 'eye', color: '#17120f' }, leg: { kind: 'leather', color: '#4b3a32' } },
    build(k) {
      const up = puff(k) * 0.7, size = 0.105 * (0.6 + 0.4 / Math.max(0.6, k.b('bulk'))), a = ridge(k, k.j('Neck1')[2] - 0.03, up), b = ridge(k, k.j('Hips')[2] + 0.015, up);
      bird(k, a, new Vector3(0.35, 0, 1), size, k.trunkAt(a.p), false);
      bird(k, b, new Vector3(0.9, 0, 0.35), size * 0.94, k.trunkAt(b.p), true);
    },
  },
  {
    id: 'rhino-saddle', label: 'Trek saddle', about: 'A high saddle on a felt pad, with stirrups, two bags and a blanket rolled up behind.', slot: 'back',
    channels: { pad: { kind: 'felt', color: '#7d3a32' }, trim: { kind: 'braid', color: '#c9a45c' }, leather: { kind: 'leather', color: '#7a4a2c' }, dark: { kind: 'leather', color: '#4a2b1c' }, bag: { kind: 'leather', color: '#8d6236' }, roll: { kind: 'stripe', color: '#5f7d78' }, iron: IRON, buckle: { kind: 'metal', color: '#b98f45' } },
    build(k) {
      const a = k.need('saddle'), g = k.need('girth'), r = a.r, up = puff(k), t = r * 0.055, line = over(k, 0.28, 0.8), mid = line[4][2] - 0.004, back = k.j('Hips')[2] + 0.075, skin = k.on(a.bone);
      k.cover('pad', line, { reach: r * 1.55, off: t * 0.4 + up, thick: t, rows: 14, cols: 26, hem: 'trim', flare: 0.08 });
      k.cover('leather', over(k, 0.5, 0.78), { reach: (f) => r * (1.2 + 0.25 * Math.sin(Math.PI * f)), off: t * 1.5 + up, thick: t * 0.7, rows: 9, cols: 24, hem: 'dark', flare: 0.1 });
      // the seat: hollow in the middle, a horn before and a high cantle behind
      const top = ridge(k, mid, t * 2 + up).p.y, L = r * 0.62, S = (x: number, y: number, z: number) => new Vector3(x * r, top + y * r, mid + z * L);
      k.bead('leather', S(0, 0.08, 0), [r * 0.44, r * 0.13, L], skin, { rows: 10, cols: 22, warp: (p) => { const h = p.z < 0 ? 2.5 * Math.pow(-p.z, 3) : 1.7 * Math.pow(p.z, 4); p.x *= 1 - 0.22 * Math.max(0, p.z); p.y = p.y * (p.y > 0 ? 1 : 0.5) + (p.y > -0.2 ? h : h * 0.4) - 0.9 * p.x * p.x * (p.y > 0 ? 1 : 1.4); } });
      k.cord('dark', [S(-0.34, 0.22, -0.86), S(-0.19, 0.4, -0.95), S(0, 0.46, -0.98), S(0.19, 0.4, -0.95), S(0.34, 0.22, -0.86)], r * 0.05, skin);
      k.spike('dark', [S(0, 0.2, 0.84), S(0, 0.36, 0.92), S(0, 0.46, 0.98)], r * 0.07, skin, { tip: 0.8, steps: 4 });
      k.bead('dark', S(0, 0.5, 1.0), [r * 0.1, r * 0.055, r * 0.1], skin);
      k.anchor('rider', { bone: a.bone, at: S(0, 0.22, 0), r: r * 0.44 });
      const s = k.strap('dark', [0, g.at.y, g.at.z - 0.002], [0, 0, 1], { wide: r * 0.2, thick: t * 0.9, off: t * 2.4 + up });
      const roll = back + 0.008, ry = ridge(k, roll, t * 1.2 + up).p.y + r * 0.17;
      for (const q of [1, -1]) {
        const e = s[Math.round(s.length * (q > 0 ? 0.36 : 0.64))];
        buckle(k, 'buckle', e, r * 0.24, new Vector3(0, 1, 0), k.trunkAt(e.p));
        // stirrup: a leather over the flap, an iron at the end of it
        const w = k.flesh.hit([0, a.at.y - r * 0.85, mid + 0.006], [q, 0, 0], 2, true)!, side = Math.abs(w.x) + t * 3.6 + up, y0 = a.at.y - r * 0.12, x0 = Math.abs(k.flesh.hit([0, y0 - r * 0.25, mid], [q, 0, 0], 2, true)!.x) + t * 3 + up, low = a.at.y - r * 1.12, I = r * 0.15;
        k.cord('dark', [new Vector3(q * x0 * 0.82, y0 + r * 0.02, mid), new Vector3(q * x0, y0 - r * 0.25, mid + 0.003), new Vector3(q * side, low + I, mid + 0.006)], [t * 0.5, r * 0.06], skin, { up: new Vector3(q, 0.2, 0), cols: 6 });
        k.bead('buckle', new Vector3(q * (x0 + t), y0 - r * 0.3, mid + 0.003), [t * 0.6, r * 0.07, r * 0.08], skin, { rows: 5, cols: 8 });
        sweep(k.sink('iron'), [[0, 1], [0.6, 0.75], [0.92, 0.1], [0.95, -0.72], [0, -0.82], [-0.95, -0.72], [-0.92, 0.1], [-0.6, 0.75]].map(([z, y]) => new Vector3(q * (side + 0.002), low + y * I, mid + 0.006 + z * I)), r * 0.024, skin, { closed: true, cols: 6 });
        box(k.sink('iron'), new Matrix4().makeTranslation(q * (side + 0.002), low - 0.8 * I, mid + 0.006), [r * 0.12, r * 0.035, I * 1.75], skin);
        // a bag behind it: a soft box, a flap, a strap with a buckle
        const bz = back + 0.004, bx = Math.abs(k.flesh.hit([0, a.at.y - r * 0.6, bz], [q, 0, 0], 2, true)!.x) + r * 0.14 + up, bc = new Vector3(q * bx, a.at.y - r * 0.66, bz), hips = k.trunkAt(new Vector3(q * bx * 0.8, bc.y, bz)), soft = (v: Vector3) => { const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) || 1; v.multiplyScalar(lerp(1, 1 / m, 0.6)); };
        k.bead('bag', bc, [r * 0.135, r * 0.29, r * 0.31], hips, { rows: 10, cols: 16, warp: soft });
        k.bead('dark', bc.clone().add(new Vector3(q * r * 0.03, r * 0.15, 0)), [r * 0.135, r * 0.165, r * 0.325], hips, { rows: 8, cols: 16, warp: soft });
        const bf = { p: bc.clone().add(new Vector3(q * r * 0.185, -r * 0.05, 0)), n: new Vector3(q, 0, 0) };
        k.cord('leather', [bc.clone().add(new Vector3(q * r * 0.17, r * 0.16, 0)), bf.p, bc.clone().add(new Vector3(q * r * 0.15, -r * 0.18, 0))], [t * 0.4, r * 0.04], hips, { up: new Vector3(q, 0, 0), cols: 6 });
        buckle(k, 'buckle', bf, r * 0.11, new Vector3(0, 1, 0), hips);
        k.cord('dark', [bc.clone().add(new Vector3(0, r * 0.26, 0)), new Vector3(q * bx * 0.62, ry - r * 0.12, bz), new Vector3(0, ry - r * 0.12, bz)], [t * 0.5, r * 0.055], hips, { up: new Vector3(q * 0.5, 1, 0), cols: 6 });
      }
      const rs = k.trunkAt(new Vector3(0, ry - r * 0.2, roll)), R = r * 0.155;
      k.spike('roll', [new Vector3(-r * 0.66, ry - r * 0.05, roll), new Vector3(0, ry + r * 0.02, roll), new Vector3(r * 0.66, ry - r * 0.05, roll)], R, rs, { tip: 1, steps: 8, cols: 14 });
      for (const e of [-1, 1]) for (const [q, col] of [[0.98, 'dark'], [0.66, 'roll'], [0.34, 'dark']] as const) k.bead(col, new Vector3(e * r * (0.665 + 0.006 * (1 - q)), ry - r * 0.05, roll), [r * 0.012 + r * 0.02 * (1 - q), R * q, R * q], rs, { rows: 5, cols: 14 });
      for (const x of [-0.36, 0.36]) sweep(k.sink('dark'), Array.from({ length: 14 }, (_, i) => new Vector3(x * r, ry - r * 0.01 + Math.cos((i / 14) * TAU) * R * 1.08, roll + Math.sin((i / 14) * TAU) * R * 1.08)), () => [r * 0.016, r * 0.04], rs, { closed: true, cols: 6 });
    },
  },
  {
    id: 'rhino-horncaps', label: 'Horn irons', about: 'A steel point over each horn, held by riveted bands, with a chain from one to the other.', slot: 'face',
    channels: { iron: IRON, spike: { kind: 'metal', color: '#c3c8cb' }, brass: { kind: 'metal', color: '#b98f45' } },
    build(k) {
      const skin = k.on('Head'), hs = mapOf(k.traits).hs, all = hornsOf(k.traits).filter((o) => o.len > 0.05), hooks: Vector3[] = [];
      for (const o of all) {
        const { c, wide, flat } = hornShape(k, o), way = (v: number) => c(Math.min(1, v + 0.02)).sub(c(Math.max(0, v - 0.02))).normalize(), e = 0.0024 * hs, big = o.r / 0.036;
        // along the horn: [from, to] with so much over it, and how it tapers past its point
        const sleeve = (sink: string, a: number, b: number, lift: (f: number) => number, n: number) => { const x = new Vector3(1, 0, 0), P = new Float32Array((n + 1) * 18 * 3), H = new Float32Array(P.length); for (let i = 0; i <= n; i++) { const v = lerp(a, b, i / n), p = c(v), u = new Vector3().crossVectors(way(v), x).normalize(), R = wide(v) * 1.03 + lift(i / n); for (let j = 0; j < 18; j++) { const q = (j / 18) * TAU, dx = Math.cos(q), dy = Math.sin(q), m = (i * 18 + j) * 3; P.set([p.x + dx * (R * flat(v) + (1 - flat(v)) * lift(i / n)), p.y + u.y * dy * (R * 1.16), p.z + u.z * dy * (R * 1.16)], m); H.set([dx, u.y * dy, u.z * dy], m); } } addGrid(k.sink(sink), n + 1, 18, P, () => skin, { closed: true, hint: H }); };
        const rim = (f: number) => e * (f < 0.12 || f > 0.88 ? 0.2 : 1);
        sleeve('iron', 0.2, 0.3, (f) => 1.6 * rim(f), 8);
        sleeve('iron', 0.47, 0.6, (f) => 1.6 * rim(f), 8);
        sleeve('spike', 0.58, 0.985, (f) => e * (0.8 + 0.5 * Math.sin(Math.PI * f)), 9);
        // two splints that join the bands to the cap, and rivets
        for (const s of [1, -1]) k.cord('iron', [0.26, 0.4, 0.62].map((v) => c(v).add(new Vector3(s * (wide(v) * flat(v) * 1.04 + e * 0.6), 0, 0))), [0.0022 * hs, 0.0068 * hs * big], skin, { up: new Vector3(s, 0, 0), cols: 6 });
        const end = c(1), d = way(0.97), t = o.len * hs * 0.16;
        k.spike('spike', [c(0.94), end.clone().addScaledVector(d, t * 0.35), end.clone().addScaledVector(d, t)], wide(0.93) * 1.08 + e, skin, { steps: 4, cols: 10 });
        for (const v of [0.25, 0.535]) for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU, u = new Vector3().crossVectors(way(v), new Vector3(1, 0, 0)).normalize(), R = wide(v) * 1.03 + e * 1.7; k.bead('brass', c(v).add(new Vector3(Math.cos(q) * R * flat(v), 0, 0)).addScaledVector(u, Math.sin(q) * R * 1.16), 0.0032 * hs * big, skin, { rows: 4, cols: 6 }); }
        hooks.push(c(0.25).addScaledVector(new Vector3().crossVectors(way(0.25), new Vector3(1, 0, 0)).normalize(), (hooks.length ? -1 : 1) * -(wide(0.25) * 1.16 + e * 2)));
      }
      // the chain hangs from the back of the first band to the front of the second
      if (hooks.length > 1) { const [a, b] = hooks, n = 7; for (let i = 0; i <= n; i++) { const f = i / n, p = a.clone().lerp(b, f).add(new Vector3(0, -Math.sin(Math.PI * f) * 0.012 * hs, 0)), d = b.clone().sub(a).normalize(); const x = i % 2 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(d, new Vector3(1, 0, 0)).normalize(); sweep(k.sink('brass'), Array.from({ length: 8 }, (_, j) => { const q = (j / 8) * TAU; return p.clone().addScaledVector(d, Math.cos(q) * 0.0085 * hs).addScaledVector(x, Math.sin(q) * 0.0052 * hs); }), 0.0017 * hs, skin, { closed: true, cols: 5 }); } }
    },
  },
  {
    id: 'rhino-daisies', label: 'Daisy crown', about: 'A wreath of meadow daisies round its ears and one at the root of the horn. It has not noticed.', slot: 'head',
    channels: { petal: { kind: 'cloth', color: '#f4efe2' }, button: { kind: 'knit', color: '#e8b730' }, vine: { kind: 'braid', color: '#5c7a3c' }, leaf: { kind: 'cloth', color: '#4f7f3a' } },
    build(k) {
      const m = mapOf(k.traits), hs = m.hs, skin = k.on('Head'), lift = puff(k) * 0.55, brow = k.opt('horns') === 'brow', c = new Vector3(...m.H(0, 0.0, brow ? 0.012 : 0.03)), n = 13, at = (f: number): At => { const a = f * TAU, q = new Vector3(Math.cos(a) * 0.07, 0.115 - 0.05 * Math.abs(Math.cos(a)), Math.sin(a) * (brow ? 0.034 : 0.056)), d = new Vector3(q.x, 0, 0).addScaledVector(UP, q.y).addScaledVector(ALONG, q.z), p = k.flesh.hit(c, d, 1, false) ?? c.clone().addScaledVector(d, hs), nn = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return { p: p.addScaledVector(nn, 0.005 * hs + lift), n: nn }; };
      const ringOf = Array.from({ length: 40 }, (_, i) => at(i / 40));
      for (const o of [0, 1]) sweep(k.sink('vine'), ringOf.map((q, i) => q.p.clone().addScaledVector(q.n, Math.sin(i * 1.26 + o * 3.1) * 0.0028 * hs).addScaledVector(ALONG, Math.cos(i * 1.26 + o * 3.1) * 0.0028 * hs)), 0.0026 * hs, skin, { closed: true, cols: 5 });
      for (let i = 0; i < n; i++) {
        const q = at((i + 0.15 * hash(i)) / n), g = at((i + 0.5) / n), r = 0.0185 * hs * (0.85 + 0.35 * hash(i + 4));
        daisy(k, q.p.clone().addScaledVector(q.n, 0.004 * hs), q.n.clone().addScaledVector(UP, 0.25).normalize(), r, skin, i);
        for (const s of [1, -1]) k.lock(g.p, new Vector3().crossVectors(g.n, ringOf[(i * 3 + 1) % 40].p.clone().sub(c).normalize()).multiplyScalar(s).addScaledVector(g.n, 0.5).addScaledVector(ALONG, 0.5 * s), { len: 0.027 * hs, wide: 0.0068 * hs, thick: 0.2, belly: 0.45, skin, sink: 'leaf', flat: ALONG, points: 3 });
      }
      const h = hornsOf(k.traits)[0];
      if (h) { const { c: w, wide, flat } = hornShape(k, h), v = 0.16, R = wide(v) * flat(v), p = w(v).add(new Vector3(R * 0.92, 0, 0)).addScaledVector(ALONG, wide(v) * 0.35); daisy(k, p.clone().add(new Vector3(0.003 * hs, 0, 0)), new Vector3(0.92, 0.1, 0.42).normalize(), 0.021 * hs, skin); k.lock(p, [0.3, -0.8, 0.2], { len: 0.026 * hs, wide: 0.0065 * hs, thick: 0.2, skin, sink: 'leaf', points: 3 }); }
    },
  },
  {
    id: 'rhino-bell', label: 'Herd bell', about: 'A bronze bell as big as a bucket on a collar of plaited hide.', slot: 'neck',
    channels: { strap: { kind: 'leather', color: '#7a3b2b' }, braid: { kind: 'braid', color: '#c8a566' }, iron: IRON, bronze: { kind: 'metal', color: '#b07a3a' }, dark: { kind: 'metal', color: '#4c3a26' } },
    build(k) {
      const a = k.need('neck'), r = a.r, up = puff(k), t = r * 0.075, W = r * 0.34, s = k.strap('strap', a.at, a.ahead, { wide: W, thick: t, off: t * 0.4 + up, skin: k.skinAt }), n = s.length, z = a.ahead;
      for (const e of [-1, 1]) sweep(k.sink('braid'), s.map((q) => q.p.clone().addScaledVector(z, e * W * 0.42).addScaledVector(q.n, t * 0.1)), r * 0.035, (_p, f) => k.skinAt(s[Math.round(f * n) % n].p), { closed: true, cols: 6 });
      for (let i = 0; i < 18; i++) { const q = s[Math.round((i / 18) * n) % n]; ball(k.sink('iron'), stood(q).scale(new Vector3(r * 0.055, r * 0.035, r * 0.055)), k.skinAt(q.p), { rows: 5, cols: 8 }); }
      const b = s[Math.round(n * 0.3)]; buckle(k, 'iron', { p: b.p.clone().addScaledVector(b.n, t * 0.3), n: b.n }, W * 1.05, new Vector3().crossVectors(z, b.n), k.skinAt(b.p));
      const low = s[Math.round(n / 2)], skin = k.skinAt(low.p), R = r * 0.3, top = low.p.clone().addScaledVector(low.n, t).add(new Vector3(0, -r * 0.13, 0));
      hoop(k, 'iron', { p: low.p.clone().add(new Vector3(0, -r * 0.05, 0)), n: new Vector3(1, 0, 0) }, r * 0.1, r * 0.024, skin);
      const M = new Matrix4().makeTranslation(top.x, top.y, top.z).multiply(new Matrix4().makeRotationX(-0.06));
      lathe(k.sink('bronze'), turned([[0.001, 0], [0.34, -0.02], [0.56, -0.16], [0.66, -0.4], [0.74, -0.86], [0.86, -1.22], [1.04, -1.46], [1.08, -1.56], [1.0, -1.6], [0.9, -1.52]].map(([x, y]) => [x * R, y * R] as [number, number])), M, skin, { cols: k.n(18) });
      lathe(k.sink('dark'), [[0.92, -1.5], [0.7, -1.2], [0.001, -1.1]].map(([x, y]) => [x * R, y * R] as [number, number]), M, skin, { cols: k.n(16), flip: true });
      for (const y of [-0.5, -1.18]) sweep(k.sink('dark'), Array.from({ length: 18 }, (_, i) => new Vector3(Math.cos((i / 18) * TAU) * R * (y < -1 ? 0.86 : 0.7), y * R, Math.sin((i / 18) * TAU) * R * (y < -1 ? 0.86 : 0.7)).applyMatrix4(M)), R * 0.035, skin, { closed: true, cols: 5 });
      k.cord('dark', [new Vector3(0, -1.0 * R, 0).applyMatrix4(M), new Vector3(0, -1.4 * R, 0).applyMatrix4(M), new Vector3(0, -1.68 * R, 0).applyMatrix4(M)], R * 0.06, skin);
      k.bead('dark', new Vector3(0, -1.72 * R, 0).applyMatrix4(M), R * 0.18, skin);
    },
  },
  {
    id: 'rhino-guards', label: 'Shin guards', about: 'Boiled leather round every shank, laced at the back, with three iron studs before.', slot: 'feet',
    channels: { strap: HIDE, edge: { kind: 'leather', color: '#33201a' }, iron: IRON, spike: { kind: 'metal', color: '#b4b9bd' }, lace: { kind: 'braid', color: '#c9ad78' } },
    build(k) {
      const R = 0.046 * (0.7 + 0.35 * k.b('bulk')), up = puff(k) * 0.4;
      k.sides((_s, side) => {
        for (const [b, a, c, e] of [['Hand', 'Paw', 'Hand', 0], ['Foot', 'Toe', 'Foot', 1]] as const) {
          const p0 = new Vector3(...k.j(side + a)), p1 = new Vector3(...k.j(side + c)), y = lerp(0.068, p1.y, 0.42), f = (y - p0.y) / (p1.y - p0.y), at = new Vector3(lerp(p0.x, p1.x, f), y, lerp(p0.z, p1.z, f) - 0.002), d = p1.clone().sub(p0).normalize().lerp(new Vector3(0, 1, 0), 0.4).normalize(), skin = k.on(side + b), H = R * 0.95;
          const s = k.strap('strap', at, d, { wide: H, thick: R * 0.11, off: R * 0.05 + up, limbs: true, skin: () => skin }), n = s.length;
          for (const q of [-1, 1]) sweep(k.sink('edge'), s.map((v) => v.p.clone().addScaledVector(d, (q * H) / 2)), R * 0.075, skin, { closed: true, cols: 5 });
          // the ring's middle row starts at the front or the back of a leg that stands upright: find the front
          const front = s.reduce((m, v, i) => (v.p.z - at.z > s[m].p.z - at.z ? i : m), 0), rear = (front + Math.round(n / 2)) % n;
          for (const [o, z] of [[0, 1], [-0.13, 0.85], [0.13, 0.85]]) { const v = s[(front + Math.round(o * n) + n) % n]; thorn(k, { p: v.p, n: v.n }, R * 0.42 * z, R * 0.18 * z, skin, 0); }
          const l = s[(rear - 2 + n) % n], r = s[(rear + 2) % n];
          for (let i = 0; i < 4; i++) { const h0 = lerp(-0.36, 0.16, i / 3) * H, h1 = h0 + 0.2 * H; for (const [q, w] of [[l, r], [r, l]]) k.cord('lace', [q.p.clone().addScaledVector(d, h0).addScaledVector(q.n, R * 0.04), q.p.clone().lerp(w.p, 0.5).addScaledVector(d, (h0 + h1) / 2).addScaledVector(q.n.clone().add(w.n).normalize(), R * 0.17), w.p.clone().addScaledVector(d, h1).addScaledVector(w.n, R * 0.04)], R * 0.045, skin, { cols: 5 }); }
          void e;
        }
      });
    },
  },
  {
    id: 'rhino-bow', label: 'Tail bow', about: 'A big silk bow at the root of the tail. Nobody has owned up to it.', slot: 'tail',
    channels: { silk: { kind: 'cloth', color: '#b9354a' }, knot: { kind: 'cloth', color: '#8c2236' } },
    build(k) {
      // (the first bone of the tail lies in the rump: it is tied where the tail comes free of it)
      const p0 = new Vector3(...k.j('Tail2')), p1 = new Vector3(...k.j('Tail3')), c = p0.clone().lerp(p1, 0.35), skin = k.on('Tail2'), d = p1.clone().sub(p0).normalize(), u = new Vector3().crossVectors(new Vector3(1, 0, 0), d).normalize(), r = 0.019 + puff(k) * 0.4;
      if (u.z > 0) u.negate();
      sweep(k.sink('knot'), Array.from({ length: 16 }, (_, i) => c.clone().add(new Vector3(Math.cos((i / 16) * TAU) * r, 0, 0)).addScaledVector(u, Math.sin((i / 16) * TAU) * r)), () => [0.0045, 0.0115], skin, { closed: true, cols: 6 });
      const o = c.clone().addScaledVector(u, r + 0.008), S = 0.062;
      k.bead('knot', o, [0.0145, 0.0165, 0.0125], skin, { rows: 7, cols: 10 });
      for (const s of [1, -1]) {
        // a loop, open to the side, and an end with a notch
        const at = (x: number, v: number, h: number) => o.clone().add(new Vector3(s * x * S, 0, 0)).addScaledVector(d, -v * S).addScaledVector(u, h * S);
        sheet(k.sink('silk'), 5, 18, (p, q, out) => { const g = p * TAU, x = 0.62 - 0.62 * Math.cos(g), h = 0.2 * Math.sin(g) * (0.6 + 0.4 * x), wide = lerp(0.1, 0.5, Math.pow(x / 1.24, 0.8)); out.copy(at(x, (q - 0.5) * 2 * wide + 0.16 * x * x, h + 0.08 * x)); }, () => skin, (p) => p.clone().sub(at(0.62, 0.05, 0.04)), true);
        sheet(k.sink('silk'), 7, 4, (p, q, out) => { const e = q, side2 = (p - 0.5) * 2; out.copy(at(0.1 + 0.62 * e + side2 * 0.2 * (0.4 + 0.6 * e), -(0.12 + 1.35 * e + (e > 0.99 ? -0.16 * (1 - Math.abs(side2)) : 0)), 0.02 + 0.07 * Math.sin(e * 5 + s) + 0.03 * Math.cos(side2 * 2))); }, () => skin, () => u.clone());
      }
    },
  },
];

registerSpecies({
  id: 'rhino',
  label: 'Rhinoceros',
  about: 'A tank with ears: a hide like armour, a horn on the nose, and bad eyes behind it.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 3.2,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.4 },
    long: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.3 },
    hump: { label: 'Hump', min: 0, max: 2.2 },
    head: { label: 'Head', min: 0.8, max: 1.4 },
    horn: { label: 'Front horn', min: 0, max: 2 },
    second: { label: 'Second horn', min: 0, max: 2 },
    ears: { label: 'Ears', min: 0.6, max: 1.6 },
    tail: { label: 'Tail', min: 0.6, max: 1.4 },
    folds: { label: 'Folds', min: 0, max: 1.6 },
    hair: { label: 'Hair', min: 0, max: 1.5, def: 0 },
  },
  options: {
    hide: { label: 'Hide', values: ['plain', 'folded', 'plates'] },
    lip: { label: 'Lip', values: ['square', 'hooked'] },
    horns: { label: 'Horns', values: ['two', 'one', 'blades', 'brow'] },
    back: { label: 'Back', values: ['level', 'hollow', 'sloping'] },
  },
  patterns: ['plain', 'muddy', 'caked', 'dusty'],
  colors: { coat: '#8b867d', dark: '#4f4a46', light: '#aea79b', fold: '#9a7a6c', earIn: '#9d8278', mud: '#6b4d36', mouth: '#3d2526', horn: '#8c7f6a', hornTip: '#38302a', nail: '#5f564b', hair: '#3a2f28', hairLight: '#8a6a4a', eyes: '#5a3a1e' },
  breeds: {
    white: { label: 'White', about: 'The grazer: a wide square mouth for short grass, a hump to hang it from, and the longest horn.' },
    black: { label: 'Black', about: 'Smaller and shorter in the temper, with a hooked lip that picks leaves off thorns.', size: 0.8, body: { bulk: 0.88, hump: 0.25, head: 0.93, horn: 0.92, second: 1.7, long: 0.94, folds: 0.8, ears: 0.9 }, options: { lip: 'hooked', back: 'hollow' }, pattern: 'dusty', colors: { coat: '#6d6462', dark: '#3a3435', light: '#908581', fold: '#7d6259', earIn: '#836a64', mud: '#7b6350', horn: '#776b5c', hornTip: '#2c2624' }, manner: { neck: 12, head: 6, graze: 25 } },
    indian: { label: 'Indian', about: 'Armoured: plates of hide with rivets in them, pink in the joints, and one horn.', size: 1.02, body: { hump: 0.6, horn: 0.6, second: 0, head: 1.04, bulk: 1.06, folds: 1.1, legs: 0.98 }, options: { hide: 'plates', lip: 'hooked', horns: 'one' }, colors: { coat: '#7d797b', dark: '#454145', light: '#a29c9a', fold: '#b07d72', earIn: '#a88880', horn: '#5d544c', hornTip: '#2c2725', nail: '#5a524c' }, manner: { neck: 4, graze: 26 } },
    sumatran: { label: 'Sumatran', about: 'The small hairy one of the hill forest, red-brown, with two stubs of horn.', size: 0.62, body: { bulk: 0.95, hump: 0.3, head: 1.02, horn: 0.42, second: 0.55, hair: 0.42, legs: 0.96, ears: 1.12, long: 0.92, folds: 0.95, tail: 0.95 }, options: { hide: 'folded', lip: 'hooked', back: 'level' }, colors: { coat: '#7d5b4b', dark: '#402c27', light: '#a27e69', fold: '#a87663', earIn: '#a87a69', hair: '#43271c', hairLight: '#9a5f3c', horn: '#5a4a40', hornTip: '#2a2220' }, manner: { neck: 8, tempo: 1.1, graze: 30 } },
    woolly: { label: 'Woolly', about: 'Out of the ice: a thick coat, a hump of fat, and a horn like a scythe that swept the snow off the grass.', size: 1.0, body: { hair: 1.1, hump: 1.75, horn: 1.75, second: 1.35, ears: 0.8, legs: 0.86, bulk: 1.06, folds: 0.3, tail: 0.75, head: 1.06 }, options: { horns: 'blades', back: 'sloping' }, colors: { coat: '#75543a', dark: '#3a261c', light: '#96734f', earIn: '#8a6650', hair: '#4a2f20', hairLight: '#b58a56', horn: '#6d6052', hornTip: '#2e2824', nail: '#4c443b' }, manner: { neck: -4 } },
    steppe: { label: 'Steppe giant', about: 'One horn as long as a man on its forehead, legs to run on, and a sandy winter coat.', size: 1.28, body: { hair: 0.62, hump: 2.0, horn: 1.35, second: 0, legs: 1.24, head: 0.98, ears: 1.0, bulk: 1.0, folds: 0.4, tail: 1.1 }, options: { horns: 'brow', back: 'sloping' }, colors: { coat: '#a08a68', dark: '#5a4a38', light: '#c4b08a', earIn: '#a98a72', hair: '#6e573c', hairLight: '#d2bd92', horn: '#7a6c58', hornTip: '#332b25' }, manner: { neck: 2 } },
    calf: { label: 'Calf', about: 'A small tank with big ears and only a button where the horn will be.', size: 0.42, body: { head: 1.13, legs: 1.04, long: 0.82, bulk: 0.9, hump: 0.3, horn: 0.3, second: 0, ears: 1.16, folds: 1.25, tail: 0.95 }, colors: { coat: '#8f8580', dark: '#594f4c', light: '#b5a9a0', fold: '#ae877c', earIn: '#b08d84' }, manner: { neck: 6, tempo: 1.35, wag: 14, wagRate: 0.8 } },
  },
  jawOpen: 8,
  channels: { nail: { kind: 'leather', color: 'nail' }, hair: { kind: 'hair', color: 'hair' } },
  fur: null,
  gaits: GOING,
  clips: Object.fromEntries(Object.entries({ ...QUADRUPED, ...CLIPS }).map(([n, c]) => [n, c && n !== 'Stand' ? { ...c, fn: (p: APose, t: number, u: number, a: ClipContext) => { c.fn(p, t, u, a); clear(p, a); } } : c])),
  wear: WEAR,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 62, curl: 0, wag: 8, wagRate: 0.4, graze: 26, bow: 0.6, tempo: 0.9 },

  skeleton(t) {
    return quadruped(jointsOf(t));
  },

  flesh(k) {
    const f = k.flesh, m = mapOf(k.traits), w = k.b('bulk'), hs = m.hs, H = m.H, hump = k.b('hump'), back = k.opt('back'), hooked = k.opt('lip') === 'hooked';
    f.cell = 0.0122;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), n = [1, 2, 3].map((i) => k.j('Neck' + i));
    const [r0, r1, r2, r3] = back === 'hollow' ? [0.012, -0.004, -0.024, 0.004] : back === 'sloping' ? [-0.012, -0.004, 0.012, 0.024] : [0.006, 0.0, -0.01, 0.004], h1 = 0.028 * hump;
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
      { p: [0, hy - 0.005, hz - 0.112], r: [0.08 * w, 0.085 + r0 * 0.6, 0.095] },
      { p: [0, hy - 0.03, hz - 0.035], r: [0.137 * w, 0.158 + r0, 0.15] },
      { p: [0, by - 0.06, bz - 0.13], r: [0.166 * w, 0.17 + r1, 0.184 * w + 0.004] },
      { p: [0, by - 0.063, bz + 0.02], r: [0.174 * w, 0.163 + r2, 0.196 * w + 0.004] },
      { p: [0, cy - 0.042, cz + 0.045], r: [0.154 * w, 0.182 + r3 + h1 * 0.35, 0.174 * w] },
      { p: [0, cy - 0.03, cz + 0.145], r: [0.108 * w, 0.165 + r3 + h1 * 0.7, 0.135 * w] },
    ] });
    // the hump over the root of the neck, and under the skin the ridge of the back, blade, hip, ribs and flank
    f.ball({ part: 'neck', at: [0, n[0][1] + 0.075 + h1 * 0.55, n[0][2] - 0.005], r: [0.052 * w, 0.06 + h1 * 0.55, 0.085 + h1 * 0.5], turn: [14, 0, 0], k: 0.055 });
    f.crease([[0, hy + 0.125 + r0, hz - 0.06], [0, by + 0.108 + r1, bz - 0.13], [0, by + 0.1 + r2, bz + 0.02], [0, cy + 0.14 + r3 + h1 * 0.35, cz + 0.045]], 0.02, -0.006);
    f.both(() => {
      const [sx, sy, sz] = k.j('LeftUpperArm'), [, , ez] = k.j('LeftForearm'), [tx] = k.j('LeftThigh'), [, ky, kz] = k.j('LeftShin');
      f.ball({ part: 'trunk', at: [sx * 1.08 * w, sy + 0.095, sz - 0.06], r: [0.05 * w, 0.115, 0.07], turn: [-12, 0, 0], k: 0.045 });
      f.ball({ part: 'trunk', at: [tx * 0.95 * w, hy + 0.06 + r0, hz + 0.02], r: [0.045 * w, 0.045, 0.06], turn: [20, 0, 0], k: 0.045 });
      f.ball({ part: 'trunk', at: [tx * 1.05 * w, hy - 0.06, hz - 0.03], r: [0.062 * w, 0.115, 0.095], turn: [-8, 0, 0], k: 0.045 });
      for (let i = 0; i < 4; i++) { const z = bz + 0.03 - 0.048 * i; f.crease([[0.13 * w, by + 0.03, z + 0.012], [0.168 * w, by - 0.055, z], [0.158 * w, by - 0.15, z - 0.022]], 0.011, 0.0028); }
      // the loose skin of the flank, from the belly up over the stifle
      f.crease([[0.15 * w, by - 0.18 * w, bz - 0.06], [0.155 * w, ky + 0.045, kz + 0.1], [tx * 1.6 * w, ky + 0.1, kz + 0.085]], 0.013, 0.006);
      void ez;
    });
    f.relief((x, y, z) => folds(m, x, y, z), 0.02 * Math.max(0.3, k.b('folds')));

    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.045, keys: [
      { p: [0, n[0][1] - 0.03, n[0][2] - 0.03], r: [0.112 * w, 0.155 + h1 * 0.8, 0.135] },
      { p: [0, n[1][1] - 0.018, n[1][2]], r: [0.093 * w, 0.118 + h1 * 0.55, 0.125] },
      { p: [0, n[2][1] - 0.012, n[2][2] - 0.004], r: [lerp(0.083 * w, 0.08 * hs, 0.5), 0.092 + h1 * 0.2, 0.108] },
      { p: H(0, -0.004, 0.015), r: [0.074 * hs, 0.074 * hs, 0.088 * hs] },
    ] });

    // the head: a long wedge, a crest behind the ears, a saddle between the horns, jowls like a sack
    f.tube({ part: 'head', bones: ['Head'], k: 0.03 * hs, e: 2.4, cap: 0.75, keys: [
      { p: H(0, 0.004, 0.0), r: [0.075 * hs, 0.066 * hs, 0.084 * hs] },
      { p: H(0, 0.002, 0.07), r: [0.072 * hs, 0.058 * hs, 0.082 * hs] },
      { p: H(0, 0.0, 0.15), r: [0.054 * hs, 0.049 * hs, 0.056 * hs] },
      { p: H(0, 0.0, 0.225), r: [0.052 * hs, 0.047 * hs, 0.05 * hs] },
      { p: H(0, -0.004, 0.285), r: [(hooked ? 0.045 : 0.054) * hs, 0.043 * hs, 0.044 * hs] },
    ] });
    f.ball({ part: 'head', bone: 'Head', at: H(0, 0.05, 0.012), r: [0.064 * hs, 0.04 * hs, 0.05 * hs], turn: [34, 0, 0], k: 0.035 * hs });
    if (k.opt('horns') === 'brow') f.ball({ part: 'head', bone: 'Head', at: H(0, 0.05, 0.115), r: [0.05 * hs, 0.05 * hs, 0.062 * hs], turn: [34, 0, 0], k: 0.035 * hs });
    else { f.ball({ part: 'head', bone: 'Head', at: H(0, 0.028, 0.248), r: [0.045 * hs, 0.032 * hs, 0.046 * hs], turn: [34, 0, 0], k: 0.02 * hs }); f.ball({ part: 'head', bone: 'Head', at: H(0, 0.034, 0.158), r: [0.04 * hs, 0.034 * hs, 0.04 * hs], turn: [34, 0, 0], k: 0.022 * hs }); }
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: H(0.045, -0.045, 0.06), r: [0.036 * hs, 0.06 * hs, 0.06 * hs], turn: [24, 0, 0], k: 0.03 * hs });
      // a brow like a visor, the bone under the eye, and the nostril with its wing
      f.ball({ part: 'head', bone: 'Head', at: H(0.054, 0.036, 0.116), r: [0.021 * hs, 0.013 * hs, 0.034 * hs], turn: [34, 14, 0], k: 0.014 * hs });
      f.ball({ part: 'head', bone: 'Head', at: H(0.052, -0.012, 0.128), r: [0.018 * hs, 0.012 * hs, 0.036 * hs], turn: [40, 8, 0], k: 0.016 * hs });
      f.ball({ part: 'head', bone: 'Head', at: H(0.039, 0.006, 0.288), r: [0.021 * hs, 0.02 * hs, 0.022 * hs], turn: [34, 0, 0], k: 0.012 * hs });
      f.dig({ cut: 'nostril', at: H(0.0585, 0.008, 0.293), r: [0.0125 * hs, 0.0105 * hs, 0.0155 * hs], turn: [58, 0, 0], k: 0.0125 * hs });
      f.dig({ cut: 'socket', at: H(0.069, 0.016, 0.1215), r: 0.0155 * hs, k: 0.008 * hs });
      f.crease([H(0.075, 0.03, 0.05), H(0.075, 0.0, 0.085), H(0.062, -0.028, 0.115), H(0.05, -0.04, 0.16)], 0.011 * hs, 0.0045 * hs);
      f.crease([H(0.052, 0.034, 0.2), H(0.05, 0.012, 0.215), H(0.05, -0.012, 0.24)], 0.009 * hs, 0.0035 * hs);
    });
    // the lip: a wide straight edge to mow with, or a finger to pick with
    if (hooked) f.tube({ part: 'lip', bones: ['Head'], k: 0.022 * hs, keys: [{ p: H(0, -0.012, 0.268), r: [0.044 * hs, 0.036 * hs] }, { p: H(0, -0.022, 0.304), r: [0.034 * hs, 0.03 * hs] }, { p: H(0, -0.05, 0.33), r: [0.0195 * hs, 0.018 * hs] }, { p: H(0, -0.079, 0.333), r: [0.0105 * hs, 0.0115 * hs] }] });
    else f.tube({ part: 'lip', bones: ['Head'], k: 0.016 * hs, side: [0, 1, 0], keys: [{ p: H(-0.056, -0.034, 0.268), r: [0.026 * hs, 0.021 * hs] }, { p: H(-0.041, -0.036, 0.304), r: [0.03 * hs, 0.024 * hs] }, { p: H(0, -0.034, 0.315), r: [0.031 * hs, 0.024 * hs] }, { p: H(0.041, -0.036, 0.304), r: [0.03 * hs, 0.024 * hs] }, { p: H(0.056, -0.034, 0.268), r: [0.026 * hs, 0.021 * hs] }] });
    f.limb('jaw', 0.024 * hs, () => {
      f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.025 * hs, keys: [
        { p: H(0, -0.076, 0.055), r: [0.062 * hs, 0.036 * hs] },
        { p: H(0, -0.081, 0.15), r: [0.045 * hs, 0.03 * hs] },
        { p: H(0, -0.081, 0.235), r: [0.042 * hs, 0.026 * hs] },
        { p: H(0, -0.077, 0.29), r: [(hooked ? 0.033 : 0.05) * hs, 0.0225 * hs] },
      ] });
    });
    f.mouth({ corner: H(0, -0.062, 0.2), tip: H(0, -0.064, 0.285), open: 8, gap: 0.0075 * hs, sag: -0.004 * hs });

    // the legs: short pillars, thick to the knee, on three toes
    const t = 0.7 + 0.35 * w;
    f.both(() => {
      const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j));
      f.limb('fore', 0.04, () => {
        f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.02, keys: [
          { p: [sh[0] * 0.78, sh[1] + 0.09, sh[2] - 0.05], r: [0.052 * w, 0.085] },
          { p: [sh[0] * 0.98, sh[1] - 0.012, sh[2] - 0.03], r: [0.062 * w, 0.078] },
          { p: [el[0], el[1], el[2] + 0.01], r: [0.054 * t, 0.064] },
          { p: [el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.004], r: [0.044 * t, 0.047] },
          { p: [wr[0], wr[1], wr[2] + 0.003], r: [0.043 * t, 0.046, 0.043] },
          { p: [ba[0], ba[1] + 0.03, ba[2] - 0.004], r: 0.042 * t },
        ] });
        foot(f, ba, 'LeftPaw', 0.051 * t);
      });
      f.limb('hind', 0.045, () => {
        f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.02, keys: [
          { p: [hp[0] * 0.78, hp[1] + 0.035, hp[2] - 0.005], r: [0.066 * w, 0.108] },
          { p: [hp[0] * 0.98, lerp(hp[1], kn[1], 0.55), lerp(hp[2], kn[2], 0.55) - 0.018], r: [0.062 * w, 0.086] },
          { p: [kn[0], kn[1] - 0.004, kn[2] - 0.022], r: [0.051 * t, 0.06] },
          { p: [ho[0], lerp(kn[1], ho[1], 0.6), lerp(kn[2], ho[2], 0.6)], r: [0.04 * t, 0.046] },
          { p: [ho[0], ho[1], ho[2] + 0.004], r: [0.037 * t, 0.042, 0.044] },
          { p: [bt[0], bt[1] + 0.032, bt[2] - 0.004], r: 0.038 * t },
        ] });
        foot(f, bt, 'LeftToe', 0.047 * t);
      });
      // folds across the knees and round the ankles
      const wrap = (x: number, y: number, z: number, r: number, from: number, to: number, dip: number, d: number) => f.crease(Array.from({ length: 6 }, (_, i) => { const a = lerp(from, to, i / 5) * DEG; return [x + Math.sin(a) * r, y - dip * Math.cos(a), z + Math.cos(a) * r] as V3; }), 0.008, d * (0.5 + 0.5 * k.b('folds')));
      [0.022, 0.002, -0.018].forEach((d, i) => wrap(wr[0], wr[1] + d, wr[2], 0.046 * t, -75 + 8 * i, 85 - 6 * i, 0.005, 0.0038));
      [0.03, 0.006].forEach((d, i) => wrap(ho[0], ho[1] + d, ho[2] + 0.004, 0.044 * t, -80 + 8 * i, 90 - 8 * i, 0.006, 0.0036));
      wrap(ba[0], 0.064, ba[2], 0.043 * t, -110, 110, 0.004, 0.0042);
      wrap(bt[0], 0.062, bt[2], 0.04 * t, -110, 110, 0.004, 0.0042);
    });
    f.finer('y', 0, 0.055, 1.25);
    f.finer('z', H(0, 0, 0.09)[2], H(0, 0, 0.34)[2], 1.75);

    const tail = k.skel.roles.tail, te = k.j(tail[tail.length - 1]);
    f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, k.j(tail[0])[1], k.j(tail[0])[2] + 0.045], r: 0.032 },
      ...tail.map((b, i) => ({ p: k.j(b), r: 0.021 - 0.0035 * i })),
      { p: [0, te[1] - 0.055 * k.b('tail'), te[2] + 0.004], r: 0.0075 },
    ] }));
  },

  paint(p, c, t) {
    const m = mapOf(t), pat = t.pattern, seed = t.seed, leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'foot', face = p.part === 'head' || p.part === 'jaw' || p.part === 'lip', ear = p.on === 'ear' || p.on === 'earIn', hair = t.body.hair;
    if (p.on === 'horn') return horn(p, c, m);
    p.set(c.coat);
    if (!leg && !ear) p.mix(c.light, 0.42 * p.under(-28, 26));
    if (!face) p.mix(c.dark, 0.16 * edge(blot(p, 0.18, seed + 2), 0.57, 0.06)).mix(c.light, 0.2 * edge(blot(p, 0.15, seed + 9), 0.6, 0.06));
    if (p.part === 'foot' && p.y < 0.01) p.mix(c.dark, 0.8);
    if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.03, 3), 0.55, 0.1));
    if (p.part === 'lip') p.mix(c.light, 0.35);
    // the joints of the armour: bare and pink inside, a line of ink along the edge
    let line = 0;
    if (!p.on) for (const s of m.seams) {
      if (p.z < s.from || p.z > s.to) continue;
      const on = s.on(p.x, p.y, p.z);
      if (!on) continue;
      const d = s.d(p.x, p.y, p.z), deep = clamp((s.h + s.g) / 0.02, 0, 1);
      p.mix(c.fold, on * 0.9 * deep * edge(d, -0.02 * deep - 0.004, 0.006) * (1 - edge(d, 0.0, 0.004)));
      p.mix(c.light, on * 0.5 * deep * edge(d, 0.002, 0.003) * (1 - edge(d, 0.012 + 0.006 * noise(p.x, p.y, p.z, 0.03, 2), 0.004)));
      line = Math.max(line, on * (1 - edge(Math.abs(d + 0.002), 0.0016 + 0.0035 * deep * (0.4 + noise(p.x, p.y, p.z, 0.04, 7)), 0.002)) * (0.5 + 0.5 * deep));
    }
    if (p.on === 'stud') p.mix(c.light, 0.35);
    if (pat === 'dusty') {
      const up = p.ny * 0.5 + (p.y - m.mid) * 1.1 + (blot(p, 0.14, seed + 4) - 0.5) * 2.1;
      p.mix(c.mud, 0.5 * edge(up, 0.36, 0.12)).mix(c.mud, 0.3 * edge(up, 0.66, 0.05)).mix(c.mud, leg ? 0.6 * (1 - edge(p.y + (cloud(p.x, p.y, p.z, 0.05, seed) - 0.5) * 0.1, 0.055, 0.03)) : 0);
    }
    if (pat === 'muddy' || pat === 'caked') {
      const wild = (cloud(p.x, 0, p.z, 0.08, seed) - 0.5) * 0.24 + (noise(p.x, p.y * 0.25, p.z, 0.025, seed + 1) - 0.5) * 0.07, dark: RGB = [c.mud[0] * 0.6, c.mud[1] * 0.6, c.mud[2] * 0.6];
      if (pat === 'muddy') { const wet = 1 - edge(p.y + wild, m.belly + 0.05, 0.012); p.mix(c.mud, 0.5 * (1 - edge(p.y + wild, m.belly + 0.085, 0.03))).mix(dark, 0.85 * wet).mix(c.mud, 0.75 * spots(p, 0.05, 0.14, seed + 2) * (1 - wet)); }
      else {
        // it has lain on one side in it and stood in the sun since: a crust that cracks
        const on = edge(blot(p, 0.17, seed + 6) + 0.16 * clamp(p.x * 6, -1, 1) - 0.25 * (p.y - m.mid), 0.45, 0.02), q = cells(p.x, p.y, p.z, 0.031, seed + 5, 1);
        p.mix(c.mud, 0.55 * on).mix(c.light, 0.45 * on).mix(dark, 0.8 * on * (1 - edge(q.d2 - q.d, 0.09, 0.05)));
        line *= 1 - 0.5 * on;
      }
    }
    // the pen: the net of cracks, thick and thin and broken off; rings round the eye, wrinkles over the muzzle and across the legs
    const pen = 0.62 * (0.45 + 0.55 * t.body.folds) * (hair > 0.5 ? 0.35 : 1), thin = noise(p.x, p.y, p.z, 0.045, 21);
    if (!p.on) {
      const flat = leg ? 2.2 : 1, q = cells(p.x + (thin - 0.5) * 0.02, p.y * flat, p.z, leg ? 0.03 : 0.022, 3, 1), crack = 1 - edge(q.d2 - q.d, 0.01 + 0.13 * thin * thin, 0.06);
      p.mix(c.dark, pen * 0.62 * crack * edge(cloud(p.x, p.y, p.z, 0.15, 5), leg ? 0.42 : 0.47, 0.08));
      if (leg) p.mix(c.dark, pen * stripes(p, p.y, 0.019, 0.13 * edge(noise(p.x * 2, p.y, p.z * 2, 0.05, 8), 0.45, 0.2), 0.7, 5, 0.1));
      const d = Math.hypot(Math.abs(p.x) - m.eye[0], (p.y - m.eye[1]) * 1.1, p.z - m.eye[2]) / m.hs;
      if (d < 0.052) p.mix(c.dark, pen * (1 - edge(Math.abs((((d + 0.006 * thin) / 0.0098) % 1) - 0.5) * 2, 0.34 * thin, 0.12)) * edge(d, 0.021, 0.004) * edge(noise(p.x, p.y, p.z, 0.02, 6) + (p.y < m.eye[1] ? 0.2 : 0), 0.48, 0.1));
      // wrinkles that run round the muzzle
      const along = ((p.y - m.head[1]) * ALONG.y + (p.z - m.head[2]) * ALONG.z) / m.hs;
      if (face && along > 0.17) p.mix(c.dark, pen * 0.9 * stripes(p, along * m.hs, 0.0125 * m.hs, 0.16 * edge(noise(p.x, p.y, p.z, 0.03, 12), 0.42, 0.2), 0.5, 9, 0.12));
      for (const h of m.horns) { const r = Math.hypot(p.x, p.y - h.at[1], p.z - h.at[2]) / m.hs; if (r < 0.1) p.mix(c.dark, 0.55 * (1 - edge(r, h.r * (1.45 + 0.35 * noise(p.x, p.y, p.z, 0.008, 4)), 0.012))); }
    }
    if (face && !p.on) {
      // the lips and the nostrils: painted a little wider than they are cut, so that their edges are drawn and not left to the mesh
      const x = Math.abs(p.x) / m.hs, dy = (p.y - m.head[1]) / m.hs, dz = (p.z - m.head[2]) / m.hs, y = dy * UP.y + dz * UP.z, z = dy * ALONG.y + dz * ALONG.z;
      const n = Math.hypot((x - 0.0585) * 0.9, (y - 0.008 + 0.35 * (z - 0.293)) * 1.15, z - 0.293);
      p.mix(c.mouth, 0.95 * (1 - edge(n, 0.0165, 0.003))).mix(c.dark, 0.5 * (1 - edge(Math.abs(n - 0.0215), 0.0015, 0.002)));
      if (z > 0.14 && (t.options.lip !== 'hooked' || p.part !== 'lip')) p.mix(c.mouth, 0.95 * (1 - edge(Math.abs(y + 0.063), (0.0098 + 0.05 * Math.max(0, z - 0.2)) * edge(z, 0.168, 0.05), 0.003)));
    }
    if (p.on === 'ear') p.mix(c.dark, 0.35 * strokes(p, 0.04, 0.01, 0.3, 3));
    p.mix(c.dark, 0.95 * line);
    if (hair > 0.4 && !ear) {
      const s1 = strokes(p, 0.08, 0.012, 0.6, 1), s2 = strokes(p, 0.07, 0.016, 0.35, 7), all = (face && p.part !== 'jaw' ? 0.5 : 1) * (hair < 0.5 ? 0.4 : 1);
      p.mix(c.hairLight, 0.5 * s2 * all).mix(c.hair, 0.6 * s1 * all);
    }
    if (p.on === 'hairLock') p.set(c.coat).mix(c.hair, edge(noise(p.x, p.y, p.z, 0.05, 3), 0.45, 0.1) * 0.6).mix(c.hairLight, 0.55 * edge(noise(p.x, p.y, p.z, 0.04, 9), 0.6, 0.06));
  },

  under: { body: { hair: 0 } },
  parts(k) {
    const m = mapOf(k.traits), hs = m.hs, H = m.H, head = k.on('Head'), t = 0.7 + 0.35 * k.b('bulk');
    k.eye({ at: m.eye, r: 0.0165 * hs, dir: [1, -0.02, 0.5], iris: 0.74, pupil: 0.5, lid: 24, slant: 12 });
    for (const o of hornsOf(k.traits)) drawHorn(k, o);
    tubes(k);
    k.cord('tongue', [H(0, -0.081, 0.14), H(0, -0.0835, 0.2), H(0, -0.083, 0.262)], [0.005 * hs, 0.018 * hs], k.on('Jaw'));
    toes(k, 'Paw', 0.051 * t);
    toes(k, 'Toe', 0.047 * t);
    if (k.opt('hide') === 'plates') studs(k, m);
    // the end of the tail: a flat brush of wire
    const tail = k.skel.roles.tail, l = tail[tail.length - 1], [, ty, tz] = k.j(l), len = 0.06 * k.b('tail');
    for (let i = 0; i < 10; i++) { const v = i / 9, y = ty - (0.005 + 0.048 * v) * k.b('tail'); for (const s of [1, -1]) k.lock([0.005 * s, y, tz + 0.003], [0.32 * s, -1, i % 2 ? 0.25 : -0.3], { len: len * (0.8 + 0.3 * ((i * 7) % 3)), wide: 0.0075, thick: 0.6, sink: 'hair', skin: k.on(l), points: 3 }); }
    fleece(k, m);
    const on = (y: number, z: number) => k.flesh.hit([0, y, z], [0, 1, 0], 2, true) ?? new Vector3(0, y + 0.15, z), [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips');
    k.anchor('nose', { bone: 'Head', at: H(0, -0.035, 0.338), up: [0, 0.3, 1], ahead: [0, 0, 1], r: 0.045 * hs });
    k.anchor('mouth', { bone: 'Jaw', at: H(0, -0.064, 0.3), r: 0.04 * hs });
    k.anchor('perch', { bone: 'Hips', at: on(hy, hz + 0.01), r: 0.12 * k.b('bulk') });
    k.anchor('rider', { bone: 'Body', at: on(by, bz + 0.05), r: 0.15 * k.b('bulk') });
    { const o = hornsOf(k.traits)[0]; if (o) { const e = new Vector3(...H(o.at[0], o.at[1] + o.way[3][1] * o.len, o.at[2] + o.way[3][2] * o.len)), d = e.clone().sub(new Vector3(...H(...o.at))).normalize(); k.anchor('hornTip', { bone: 'Head', at: e, up: d, ahead: [0, 0, 1], r: 0.02 * hs }); } }
    void head;
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > 0 ? 1.7 : 1),
});

/** A cloud whose grain lies along none of the body's own lines. */
const blot = (p: Spot, size: number, seed: number): number => cloud(0.74 * p.x + 0.51 * p.y - 0.44 * p.z, 0.8 * p.y - 0.42 * p.x + 0.42 * p.z, 0.77 * p.z + 0.33 * p.x - 0.52 * p.y, size, seed);
/** Horn is hair grown together: pale and frayed at its root, dark and rubbed smooth at its point. */
function horn(p: Spot, c: Record<string, RGB>, m: Chart): void {
  let best = Infinity, f = 0;
  for (const h of m.horns) { const d = Math.hypot(p.x, p.y - h.at[1], p.z - h.at[2]), v = d / (h.len || 1); if (v < best) (best = v), (f = v); }
  const n = noise(p.x * 3, p.y * 0.6, p.z * 3, 0.02, 3);
  p.set(c.horn).mix(c.light, 0.3 * (1 - edge(f, 0.2 + 0.1 * n, 0.1))).mix(c.hornTip, 0.85 * edge(f + 0.25 * (n - 0.5), 0.62, 0.28)).mix(c.hornTip, 0.4 * edge(n, 0.62, 0.08));
}
/** A foot: a round cushion, a little longer than it is wide. */
function foot(f: Flesh, at: V3, bone: string, r: number): void {
  f.tube({ part: 'foot', bones: [bone], k: 0.016, cap: 0.35, straight: true, side: [1, 0, 0], keys: [{ p: [at[0], 0.03, at[2] + 0.003], r: [r * 0.95, r * 1.0] }, { p: [at[0], 0.35 * r + 0.001, at[2] + 0.005], r: [r, r * 1.06] }] });
}
/** Three toes to a foot, the middle one the biggest. */
function toes(k: Kit, bone: string, r: number): void {
  k.sides((s, side) => {
    const [x, , z] = k.j(side + bone), skin = k.on(side + bone);
    for (const a of [-62, 0, 62]) { const big = a ? 0.86 : 1.1; k.bead('nail', [x + Math.sin(a * DEG) * r * 0.9, 0.0175 * big, z + 0.005 + Math.cos(a * DEG) * r * 0.97], [0.0205 * big, 0.0185 * big, 0.0105], skin, { turn: [-16, a, 0], rows: 8, cols: 12 }); }
  });
}
/** The way of a horn from its root (0) to its point (1), and how thick it is on the way: fore and aft, and across as a share of that. */
function hornShape(k: Kit, o: Horn): { c: (v: number) => Vector3; wide: (v: number) => number; flat: (v: number) => number } {
  const m = mapOf(k.traits), L = o.len, r = o.r * m.hs;
  return { c: curve(o.way.map(([x, y, z]) => new Vector3(...m.H(o.at[0] + x * L, o.at[1] + y * L - 0.014, o.at[2] + z * L)))), wide: (v) => r * (Math.pow(Math.max(0, 1 - v), 0.72) * (1 + 0.5 * Math.pow(1 - v, 9)) + 0.018), flat: (v) => o.flat * (o.flat < 1 ? 1 - 0.3 * v : 1) };
}
/** A horn: a grown-together mass of hair, broad and frayed where it stands, ridged along its length, bent back to its point. */
function drawHorn(k: Kit, o: Horn): void {
  const { c, wide, flat } = hornShape(k, o), L = o.len, rows = Math.max(7, Math.round(lerp(8, 20, clamp(L / 0.3, 0, 1)))), cols = k.n(22), skin = k.on('Head');
  k.coat('horn', (sink) => {
    const P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length), t = new Vector3(), up = new Vector3(), x = new Vector3(1, 0, 0);
    for (let i = 0; i <= rows; i++) {
      const v = Math.pow(i / rows, 1.15), at = c(v);
      t.copy(c(Math.min(1, v + 0.02))).sub(c(Math.max(0, v - 0.02))).normalize();
      up.crossVectors(t, x).normalize();
      const W = wide(v), F = flat(v), step = 1 + 0.035 * Math.sin(v * 34) * (1 - v) * smoothstep(0.02, 0.1, v), fray = 0.1 * Math.pow(1 - v, 14);
      for (let j = 0; j < cols; j++) {
        const a = (j / cols) * TAU, ridge = 1 + 0.05 * Math.pow(1 - v, 0.6) * Math.cos(a * 7 + Math.sin(v * 9)) + fray * (hash(j * 3.7) - 0.3), R = W * step * ridge, n = (i * cols + j) * 3, dx = Math.cos(a), dy = Math.sin(a);
        const q = new Vector3(at.x + dx * R * F, at.y + up.y * dy * R * 1.16, at.z + up.z * dy * R * 1.16);
        // (it stands on the skin all round, whatever way it leans)
        if (i === 0) { const g = k.flesh.onto(q, true); q.copy(g.p).addScaledVector(g.n, -0.004); }
        P.set([q.x, q.y, q.z], n);
        H.set([dx, up.y * dy + t.y * 0.2, up.z * dy + t.z * 0.2], n);
      }
    }
    addGrid(sink, rows + 1, cols, P, () => skin, { closed: true, hint: H });
  });
}
/** The ears: tubes that open out as they rise, with a point, and a fringe where there is hair. */
function tubes(k: Kit): void {
  const m = mapOf(k.traits), big = k.b('ears') * m.hs, rows = 12, cols = k.n(16), hair = k.b('hair'), fringe = hair > 0.3 ? 1 : k.opt('hide') === 'plates' ? 0.75 : 0.35;
  k.sides((s, side) => {
    const [ex, ey, ez] = k.j(side + 'Ear'), o = new Vector3(ex, ey, ez), M = (x: number, y: number, z: number) => new Vector3(o.x + x * big * s, o.y + y * big, o.z + z * big), c = curve([M(-0.004, -0.022, 0.006), M(0.01, 0.012, 0), M(0.026, 0.052, -0.012), M(0.036, 0.098, -0.01)]), face = new Vector3(0.52 * s, 0.12, 0.85).normalize(), skin = k.chain([side + 'Ear', side + 'Ear2']);
    const wide = (v: number) => (v < 0.62 ? lerp(0.0165, 0.0305, smoothstep(0, 0.62, v)) : 0.0305 * Math.pow(Math.max(0, 1 - ((v - 0.62) / 0.38) ** 2), 0.62)) * big, open = (v: number) => lerp(172, 92, smoothstep(0.08, 0.72, v)) * DEG, t = new Vector3(), x = new Vector3(), f = new Vector3();
    const at = (v: number, u: number, inn: number, out: Vector3) => {
      t.copy(c(Math.min(1, v + 0.03))).sub(c(Math.max(0, v - 0.03))).normalize(); x.crossVectors(t, face).normalize(); f.crossVectors(x, t).normalize();
      const a = u * open(v), R = Math.max(0.0002, wide(v) - inn);
      return out.copy(c(v)).addScaledVector(x, Math.sin(a) * R).addScaledVector(f, -Math.cos(a) * R * 0.92);
    };
    for (const inner of [false, true]) k.coat(inner ? 'earIn' : 'ear', (sink) => {
      const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length), p = new Vector3(), g = inner ? -1 : 1;
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const v = i / rows, u = (j / cols) * 2 - 1, n = (i * (cols + 1) + j) * 3; at(v, u, inner ? 0.0042 * big * (1 - Math.pow(Math.abs(u), 6)) * (1 - 0.7 * v) : 0, p); P.set([p.x, p.y, p.z], n); p.sub(c(v)); H.set([p.x * g, p.y * g, p.z * g], n); }
      addGrid(sink, rows + 1, cols + 1, P, (i) => skin(c(i / rows)), { hint: H });
    });
    // the fringe along its edge
    const n = Math.round(15 * (0.5 + fringe));
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const v = lerp(0.42, 0.98, i / (n - 1)), p = at(v, e, 0, new Vector3()), d = p.clone().sub(c(v)).normalize().multiplyScalar(0.7).addScaledVector(t, 0.8); k.lock(p, d, { len: 0.03 * big * fringe * (0.8 + 0.5 * hash(i + 3)), wide: 0.0023 * big * (0.7 + 0.5 * fringe), thick: 0.6, droop: 0.15, sink: 'hair', skin: skin(p), points: 3 }); }
  });
}
/** The rivets of the armour: warts of horn on the plates, closest together low on the shoulder and the rump. */
function studs(k: Kit, m: Chart): void {
  // (with its folds drawn out to nothing there are no plates either)
  if (m.seams.length < 3) return;
  const mesh = k.skinMesh!, nv = mesh.pos.length / 3, near = new Map<string, Vector3[]>(), gap = 0.024, key = (v: number) => Math.floor(v / gap), order = Array.from({ length: nv }, (_, i) => i).sort((a, b) => hash(a + 5) - hash(b + 5)), p = new Vector3(), n = new Vector3(), [, , hz] = k.j('Hips');
  for (const i of order) {
    p.fromArray(mesh.pos, i * 3);
    n.fromArray(mesh.nor, i * 3);
    const part = k.flesh.place(mesh.form[i], p.x, p.y, p.z).part;
    if (part !== 'trunk' && part !== 'foreleg' && part !== 'hindleg') continue;
    const s0 = m.seams[0], s1 = m.seams[1], s2 = m.seams[2], sh = p.z > s0.from ? s0.d(p.x, p.y, p.z) : -1, ru = s1.d(p.x, p.y, p.z), fr = s2.d(p.x, p.y, p.z), on = (sh > 0.014 && fr > 0.014) || ru > 0.014, y = p.y - m.mid;
    if (!on || y < -0.2 || y > 0.1 || n.y > 0.75 || Math.abs(p.x) < 0.05 || p.z < hz - 0.12) continue;
    if (m.seams.some((s) => p.z > s.from && p.z < s.to && s.on(p.x, p.y, p.z) > 0.3 && Math.abs(s.d(p.x, p.y, p.z)) < 0.012)) continue;
    const many = smoothstep(0.1, -0.02, y) * (y < -0.17 ? 0.4 : 1);
    if (hash(i * 3.1) > many) continue;
    let free = true;
    for (let a = -1; a <= 1 && free; a++) for (let b = -1; b <= 1 && free; b++) for (let c = -1; c <= 1 && free; c++) for (const q of near.get(`${key(p.x) + a},${key(p.y) + b},${key(p.z) + c}`) ?? []) if (q.distanceTo(p) < gap) { free = false; break; }
    if (!free) continue;
    const w = `${key(p.x)},${key(p.y)},${key(p.z)}`;
    near.set(w, [...(near.get(w) ?? []), p.clone()]);
    const r = 0.0075 * (0.7 + 0.55 * hash(i * 1.7)), x = new Vector3(0, 1, 0).cross(n).normalize(), z = new Vector3().crossVectors(x, n);
    const at = new Matrix4().makeBasis(x, n, z).scale(new Vector3(r, r * 0.5, r)).setPosition(p.clone().addScaledVector(n, r * 0.08)), skin = k.skinAt(p);
    k.coat('stud', (sink) => ball(sink, at, skin, { rows: 4, cols: 7 }), p.clone());
  }
}
/** Hair where there is any: a thin fuzz of bristles, or the whole winter coat. */
function fleece(k: Kit, m: Chart): void {
  const much = k.b('hair'), hs = m.hs;
  if (much < 0.12) return;
  const by = m.mid, top = m.H(0, 0.03, 0)[1];
  if (much < 0.5) {
    const full = k.detail, g = Math.sqrt(0.42);
    k.detail = 0.42 * full;
    k.shag((q) => (q.part === 'trunk' ? (q.round > 40 ? 0.95 : q.round > -10 ? 0.75 : 0.4) : q.part === 'neck' ? 0.9 : q.part === 'head' && q.y > top ? 0.6 : (q.part === 'foreleg' || q.part === 'hindleg') && q.y > 0.1 ? 0.5 : 0), { len: 0.115 * much, wide: 0.0058, thick: 0.3, gap: 0.026 * g, rise: 0.12, droop: 0.12, curl: 0.12, on: 'hairLock', points: 3, vary: 0.7, way: (_p, n) => [n.x * 0.4, -0.7, -0.7] });
    k.detail = full;
    return;
  }
  const full = k.detail, g = Math.sqrt(0.42), shag = clamp((much - 0.5) / 0.6, 0, 1);
  k.detail = 0.42 * full;
  const o = { len: 0.09 * much, wide: 0.0165, thick: 0.34, gap: 0.038 * g, rise: 0.2, droop: 0.05, points: 4, on: 'hairLock', vary: 0.6 };
  k.shag((q) => (q.part === 'trunk' && q.round > 15 ? 0.95 : q.part === 'neck' && q.round > 0 ? 1 : 0), { ...o, len: 0.08 * much, way: (_p, n) => [n.x * 0.6, -0.5, -0.6] });
  k.shag((q) => (q.part === 'trunk' && q.round <= 17 && q.y > by - 0.17 ? 1 : q.part === 'neck' && q.round <= 0 ? 0.95 : 0), { ...o, len: 0.115 * much, way: (_p, n) => [n.x * 0.25, -1, -0.3] });
  k.shag((q) => (q.part === 'trunk' && q.y <= by - 0.14 && q.round < 0 && Math.abs(q.x) > 0.04 ? 1 : 0), { ...o, len: lerp(0.07, 0.125, shag) * much, rise: 0.14, way: () => [0, -1, -0.08] });
  k.shag((q) => ((q.part === 'foreleg' || q.part === 'hindleg') && q.y > 0.09 && q.s > 0.15 ? 0.9 : 0), { ...o, len: 0.06 * much, wide: 0.0145, rise: 0.18, way: () => [0, -1, -0.12] });
  k.shag((q) => { const [, a, b] = [q.x, (q.y - m.head[1]) / hs, (q.z - m.head[2]) / hs], along = a * ALONG.y + b * ALONG.z; return q.part === 'head' && along < 0.075 ? 0.9 : q.part === 'jaw' && along < 0.2 ? 0.8 : 0; }, { ...o, len: 0.055 * much, wide: 0.0115, gap: 0.027 * g, rise: 0.22, way: (p) => [Math.sign(p.x) * 0.3, -0.6, -0.4] });
  k.detail = full;
}
