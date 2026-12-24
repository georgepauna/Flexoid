import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { addGrid, along, bow, button, clip, curve, cutAs, D, Edge, eyes, Matrix4, note, noted, pulse, Quaternion, sheet, Skin, sweep, tape, tuck, turned, Vector3 } from '../hoppers';
import { registerPlan } from '../clips/index';
import { Kit, v3 } from '../kit';
import { cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { Skel, V3 } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/**
 * A bat. It is modelled as it would be pinned on a board that leans: wings and legs spread in one plane that rises
 * `REST` degrees to the front, the toes on the ground, the head level. That is halfway between how it flies (the trunk
 * level), how it crawls and how it hangs, and each clip lays the whole trunk where it wants it (`lay`). Places on the
 * body are written [out to its left, out of its back, along it to the head] from the hips: `R` puts them into the world.
 *
 * It hangs from a branch that is as high as its toes: the root bone is then about 0.6 units over the ground, the ears are
 * just clear of y = 0, and the origin lies on the ground straight under its feet. Put it with its toes to a beam.
 */
const REST = 42, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const UP = new Quaternion().setFromAxisAngle(X, -REST * D);
/** How much smaller than life a thing lies in the body until a clip has a use for it. */
const SMALL = 24, POLE = 0.02;
const JAW = 14, DROP = (JAW - 5) * D;
const dropped = (j: V3, [x, y, z]: V3): V3 => { const u = y - j[1], v = z - j[2]; return [x, j[1] + u * Math.cos(DROP) - v * Math.sin(DROP), j[2] + v * Math.cos(DROP) + u * Math.sin(DROP)]; };

type Pt = [number, number, number];
/** A ray of the wing: its places from the root outward, the bones that move it, and at which of the places each bone after the first begins. */
interface Ray { pts: Pt[]; bones: string[]; at: number[] }
interface Geo { h: (x: number, y: number, z: number) => V3; hs: number; sn: number; eye: V3; R: (x: number, b: number, a: number) => V3; inv: (p: Vector3) => Vector3; rays: Record<string, Ray>; perch: number; toe: Pt; size: number; jaw: V3; earTop: number }
const GEO = new WeakMap<Skel, Geo>();

function skeleton(t: Traits): Skel {
  const b = t.body, hs = b.head * (1 + 0.06 * t.toon), w = b.span, br = b.broad, g = lerp(1, b.bulk, 0.7), lg = b.legs, s = new Skel(), sx = 0.072 * g;
  const wx = (x: number) => sx + (x - 0.072) * w, wa = (a: number) => 0.235 + (a - 0.235) * lerp(w, 1, 0.45) * (a < 0.235 ? br : 1);
  const P = (x: number, a: number, d = 0): Pt => [wx(x), 0.02 + d, wa(a)];
  const hip: Pt = [0.042 * g, 0.004, 0], knee: Pt = [hip[0] + 0.082 * lg, 0.012, -0.078 * lg], ankle: Pt = [knee[0] + 0.028 * lg, -0.002, knee[2] - 0.118 * lg], toe: Pt = [ankle[0] + 0.004, -0.004, ankle[2] - 0.034];
  const c = Math.cos(REST * D), n = Math.sin(REST * D), lift = -0.002 - ((toe[2] - 0.035) * n + (toe[1] - 0.004) * c), z0 = -0.11 * c;
  const R = (x: number, d: number, a: number): V3 => [x, lift + a * n + d * c, z0 + a * c - d * n], at = (p: Pt): V3 => R(...p);
  s.bone('Body', null, R(0, 0, 0.11)).bone('Hips', 'Body', R(0, 0, 0.015)).bone('Chest', 'Body', R(0, 0.004, 0.2)).bone('Neck1', 'Chest', R(0, 0.012, 0.27)).bone('Head', 'Neck1', R(0, 0.022, 0.312));
  const o = s.j('Head'), sn = b.snout, h = (x: number, y: number, z: number): V3 => [x * hs, o[1] + y * hs, o[2] + (z > 0.09 ? 0.09 + (z - 0.09) * sn : z) * hs], jaw = h(0, 0.014, 0.03);
  s.bone('Jaw', 'Head', jaw).bone('Tongue', 'Jaw', dropped(jaw, h(0, 0.006, 0.055)));
  const r = b.eyes, eye = h(0.047 + 0.004 * r, 0.062, 0.088 - 0.004 * r);
  s.pair('Eye', 'Head', eye).pair('Lid', 'Head', eye);
  const e = b.ears, er = h(0.052, 0.098, 0.012), tilt = lerp(0.42, 0.3, smoothstep(1, 2.4, e)), ear = (f: number): V3 => [er[0] + 0.15 * e * f * hs * tilt, er[1] + 0.15 * e * f * hs, er[2] + 0.02 * hs * f];
  s.pair('Ear', 'Head', er).pair('Ear2', 'Ear', ear(0.45));
  const rays: Geo['rays'] = {
    F2: { pts: [P(0.56, 0.36), P(0.7, 0.383), P(0.815, 0.383, -0.004)], bones: ['Hand', 'F2'], at: [0] },
    F3: { pts: [P(0.56, 0.36), P(0.72, 0.374), P(0.86, 0.366, -0.004), P(1.03, 0.285, -0.012), P(1.12, 0.09, -0.02)], bones: ['F3', 'F3b'], at: [2] },
    F4: { pts: [P(0.56, 0.36), P(0.72, 0.262), P(0.825, 0.15, -0.006), P(0.9, 0.02, -0.014), P(0.905, -0.105, -0.02)], bones: ['F4', 'F4b'], at: [2] },
    F5: { pts: [P(0.56, 0.36), P(0.635, 0.21), P(0.668, 0.095, -0.004), P(0.665, -0.03, -0.012), P(0.635, -0.15, -0.018)], bones: ['F5', 'F5b'], at: [2] },
    Sail: { pts: [P(0.305, 0.1), P(0.345, 0.02), P(0.372, -0.055, -0.004), P(0.378, -0.165, -0.01)], bones: ['Sail', 'Sail2'], at: [2] },
  };
  const J = (n: string, up: string, p: Pt) => s.pair(n, up, at(p));
  J('Arm', 'Chest', P(0.072, 0.235));
  J('Forearm', 'Arm', P(0.305, 0.1));
  J('Hand', 'Forearm', P(0.56, 0.36));
  // (the skin before the elbow: made small about the elbow when the arm is shut, or it would stand out as a flap)
  J('Web', 'Arm', P(0.29, 0.12));
  J('Thumb', 'Hand', P(0.566, 0.372));
  J('F2', 'Hand', P(0.56, 0.36));
  for (const f of ['F3', 'F4', 'F5']) (J(f, 'Hand', P(0.56, 0.36)), J(f + 'b', f, rays[f].pts[2]));
  J('Sail', 'Forearm', P(0.305, 0.1));
  J('Sail2', 'Sail', rays.Sail.pts[2]);
  J('Thigh', 'Hips', hip);
  J('Shin', 'Thigh', knee);
  J('Foot', 'Shin', ankle);
  J('Toes', 'Foot', toe);
  const tl = b.tail, tail: string[] = [];
  if (t.options.tail !== 'none') for (let i = 0; i < 2; i++) (s.bone(`Tail${i + 1}`, i ? 'Tail1' : 'Hips', R(0, 0.002, -0.045 - 0.095 * tl * i)), tail.push(`Tail${i + 1}`));
  // what turns up in some clips only lies in the body, tiny: the branch it hangs from (which does not move with it: a bone without a parent), a fruit, a moth
  const legs = Math.hypot(knee[0] - hip[0], knee[2] - hip[2]) + Math.hypot(ankle[0] - knee[0], ankle[2] - knee[2]), top = (0.098 + 0.15 * e * 0.94) * hs, perch = 0.965 * legs + 0.03 + 0.33 + Math.max(0.15 * hs, top) + 0.07;
  const c0 = R(0, -0.01, 0.12), c1: V3 = [0, c0[1], c0[2] + POLE];
  // (how far a thing may be from the body, for what leaves out what is not in the picture, is measured along the bones: so the way to these goes round by a place a long way off)
  const off = R(0, 1.1, 0.12);
  s.bone('PerchWay', null, off).bone('Perch', 'PerchWay', c0).bone('PoleWay', 'Body', off).bone('Pole', 'PoleWay', c0).bone('Fruit', 'Pole', c1).bone('Moth', 'Pole', c1);
  s.roles = { front: ['Chest'], back: ['Hips'], neck: ['Neck1'], head: 'Head', jaw: 'Jaw', tail, ears: ['Ear', 'Ear2'], eye: 'Eye', lid: 'Lid', wing: ['Arm', 'Forearm', 'Hand'] };
  const back = UP.clone().invert(), base = v3(R(0, 0, 0));
  const geo: Geo = { h, hs, sn, eye, R, inv: (p) => p.clone().sub(base).applyQuaternion(back), rays, perch, toe, size: g, jaw, earTop: top };
  GEO.set(s, geo);
  note<Geo>(t, geo);
  return s;
}

function flesh(k: Kit): void {
  const f = k.flesh, { h, hs, R, jaw } = noted<Geo>(k.traits), w = k.b('bulk'), g = lerp(1, w, 0.7), fz = k.b('cheeks'), tk = (x: number, d: number, a: number, r: [number, number] | [number, number, number]) => ({ p: R(x, d, a), r });
  f.cell = 0.0105;
  f.tube({ part: 'trunk', bones: ['Hips', 'Body', 'Chest', 'Neck1'], k: 0.03, keys: [
    tk(0, -0.004, -0.045, [0.03 * g, 0.028]),
    tk(0, -0.003, 0.0, [0.056 * g, 0.048, 0.05 * w]),
    tk(0, -0.006, 0.075, [0.072 * g, 0.056, 0.066 * w]),
    tk(0, -0.004, 0.165, [0.087 * g, 0.062, 0.079 * w]),
    tk(0, 0.006, 0.24, [0.081 * g, 0.056, 0.068 * w]),
    tk(0, 0.018, 0.3, [0.063 * lerp(g, hs, 0.5), 0.05, 0.055]),
  ] });
  // the muscles that beat the wings, and the ruff of the neck
  f.both(() => f.ball({ part: 'trunk', bone: 'Chest', at: R(0.038 * g, -0.032 * w, 0.195), r: [0.044 * g, 0.042 * w, 0.066], k: 0.03, turn: [-REST, 0, 0] }));
  f.tube({ part: 'head', bones: ['Head'], k: 0.028 * hs, keys: [
    { p: h(0, 0.05, -0.028), r: [0.064 * hs, 0.06 * hs, 0.052 * hs] },
    { p: h(0, 0.06, 0.02), r: [0.083 * hs, 0.071 * hs, 0.052 * hs] },
    { p: h(0, 0.052, 0.068), r: [0.068 * hs, 0.057 * hs, 0.036 * hs] },
  ] });
  const m = k.b('muzzle');
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.02 * hs, keys: [
    { p: h(0, 0.042, 0.06), r: [0.054 * hs, 0.04 * hs, 0.028 * hs] },
    { p: h(0, 0.036, 0.1), r: [0.041 * m * hs, 0.026 * hs, 0.02 * hs] },
    { p: h(0, 0.033, 0.142), r: [0.029 * m * hs, 0.018 * hs, 0.0145 * hs] },
  ] });
  const low = (x: number, y: number, z: number): V3 => dropped(jaw, h(x, y, z));
  f.tube({ part: 'chin', bones: ['Jaw'], k: 0.014 * hs, keys: [
    { p: low(0, -0.003, 0.018), r: [0.052 * hs, 0.022 * hs] },
    { p: low(0, 0.0, 0.065), r: [0.043 * hs, 0.0175 * hs] },
    { p: low(0, 0.004, 0.1), r: [0.033 * m * hs, 0.0135 * hs] },
    { p: low(0, 0.008, 0.135), r: [0.02 * m * hs, 0.0095 * hs] },
  ] });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.048, 0.03, 0.028), r: [0.034 * hs * fz, 0.036 * hs * fz, 0.042 * hs * fz], k: 0.022 * hs });
    // swellings beside the nose, which a bat smells and shouts with
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0.021 * m, 0.045, 0.118), r: [0.0165 * hs * m, 0.0135 * hs, 0.02 * hs], k: 0.01 * hs });
    const e = noted<Geo>(k.traits).eye, r = 0.0205 * hs * k.b('eyes');
    f.dig({ cut: 'socket', at: [e[0] + 0.002 * hs, e[1], e[2] + 0.002 * hs], r: r * 1.03, k: 0.005 });
    f.dig({ cut: 'nostril', at: h(0.0105 * m, 0.044, 0.158), r: [0.0055 * hs, 0.0048 * hs, 0.009 * hs], k: 0.003 });
  });
  f.mouth({ corner: h(0, 0.017, 0.052), tip: h(0, 0.017 - 0.15 * Math.tan(DROP / 2), 0.2), open: JAW, gap: 0.0045 * hs, sag: 0.006 * hs });
  cutAs(f, 'lips');
  f.both(() => {
    const [sh, el] = ['Arm', 'Forearm'].map((n) => k.j('Left' + n)), [hp, kn, ak, to] = ['Thigh', 'Shin', 'Foot', 'Toes'].map((n) => k.j('Left' + n)), mid = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    // (two pieces: one tube round so sharp a corner leaves shreds of skin beside it)
    f.limb('wing', 0.02, () => {
      f.tube({ part: 'arm', bones: ['LeftArm', 'LeftForearm'], k: 0.012, keys: [{ p: mid(sh, el, -0.12), r: 0.04 * g }, { p: mid(sh, el, 0.3), r: [0.027, 0.024] }, { p: mid(sh, el, 0.72), r: 0.018 }, { p: el, r: 0.0165 }] });
      f.tube({ part: 'arm', bones: ['LeftForearm'], k: 0.008, keys: [{ p: el, r: 0.0162 }, { p: mid(el, k.j('LeftHand'), 0.1), r: 0.0145 }] });
    });
    f.limb('hind', 0.018, () => f.tube({ part: 'leg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToes'], k: 0.01, keys: [{ p: mid(hp, kn, -0.1), r: 0.03 * g }, { p: mid(hp, kn, 0.5), r: 0.022 }, { p: kn, r: 0.0155 }, { p: mid(kn, ak, 0.5), r: 0.0145 }, { p: ak, r: 0.0125 }, { p: to, r: [0.0175, 0.0115] }, { p: [to[0] + 0.002, ...(R(0, -0.004, noted<Geo>(k.traits).toe[2] - 0.024).slice(1) as [number, number])], r: [0.015, 0.0085] }] }));
  });
  if (k.opt('tail') !== 'none') f.limb('tail', 0.012, () => { const t = k.b('tail'); f.tube({ part: 'tail', bones: ['Tail1', 'Tail2'], k: 0.01, keys: [{ p: R(0, 0.001, -0.03), r: 0.019 }, { p: R(0, 0.001, -0.045 - 0.095 * t), r: 0.0115 }, { p: R(0, 0.001, -0.05 - 0.2 * t), r: 0.0085 }] }); });
}

// ---- the wings ----------------------------------------------------------------------------------------------------------------------------------------------
/** A line on the wing with what moves each place of it. */
interface Way { p: (v: number) => Vector3; skin: (v: number) => Skin; pts: Vector3[] }
/** Skin between bones, thin as paper: panels from finger to finger, each place of them moved by the bones at its edges, the nearer the more; so they fold up between the bones as a fan does. */
function wings(k: Kit): void {
  const { rays, R, hs } = noted<Geo>(k.traits), cut = k.b('scallop'), nc = Math.max(6, Math.round(11 * Math.sqrt(k.detail))), nr = Math.max(8, Math.round(15 * Math.sqrt(k.detail)));
  k.sides((s, side) => {
    const at = (p: Pt): Vector3 => { const q = v3(R(...p)); q.x *= s; return q; }, out = v3(R(0, 1, 0)).sub(v3(R(0, 0, 0))), J = (n: string) => k.skel.at[k.skel.index[side + n]].clone();
    const way = (pts: Vector3[], bones: string[], breaks: number[], soft = 0.05, straight = false, cuts?: number[]): Way => {
      const len = [0];
      for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const all = len[len.length - 1], c = straight ? (f: number) => { let i = 0; while (i < pts.length - 2 && f * all > len[i + 1]) i++; return pts[i].clone().lerp(pts[i + 1], (f * all - len[i]) / (len[i + 1] - len[i] || 1)); } : curve(pts), B = bones.map((b) => (k.skel.has(side + b) ? side + b : b));
      return { pts, p: c, skin: (v) => { const w: Record<string, number> = {}; let left = 1; B.forEach((b, i) => { const t = i < B.length - 1 ? smoothstep((cuts?.[i] ?? len[breaks[i]] / all) - soft, (cuts?.[i] ?? len[breaks[i]] / all) + soft, v) : 0; w[b] = (w[b] ?? 0) + left * (1 - t); left *= t; }); return k.skel.skin(w); } };
    };
    const ray = (n: string): Way => way(rays[n].pts.map(at), n === 'F2' ? ['F2'] : rays[n].bones, n === 'F2' ? [] : rays[n].at), F2 = ray('F2'), F3 = ray('F3'), F4 = ray('F4'), F5 = ray('F5'), Sail = ray('Sail');
    const arm = way([J('Arm'), J('Forearm')], ['Arm'], []), fore = way([J('Forearm'), J('Hand')], ['Forearm'], []), hand = way([J('Hand'), at(rays.F3.pts[1])], ['Hand'], []);
    const g = k.j('LeftArm')[0], fl = (x: number, a: number) => { const q = k.flesh.onto(at([x, 0.004, a]), true).p; return q.lerp(at([0, 0, a]), 0.1); };
    const flank = way([J('Arm'), fl(g * 1.05, 0.16), fl(g * 0.95, 0.08), J('Thigh').lerp(J('Shin'), 0.25), J('Shin'), J('Foot')], ['Chest', 'Body', 'Hips', 'Thigh', 'Shin'], [1, 2, 3, 4], 0.06, true);
    const near = (l: Way, p: Vector3): [number, number] => { let best = Infinity, f = 0; for (let i = 0; i <= 24; i++) { const d = l.p(i / 24).distanceTo(p); if (d < best) (best = d), (f = i / 24); } for (let h = 1 / 48; h > 0.002; h /= 2) for (const t of [f - h, f + h]) { if (t < 0 || t > 1) continue; const d = l.p(t).distanceTo(p); if (d < best) (best = d), (f = t); } return [best, f]; };
    /** What moves a place: the lines round it, each by how near it is. */
    const blend = (p: Vector3, lines: Way[]): Skin => { const sum = k.on('Body').fill(0); let all = 0; for (const l of lines) { const [d, f] = near(l, p), w = 1 / Math.pow(d + 0.0006, 1.35), q = l.skin(f); all += w; for (let i = 0; i < q.length; i++) sum[i] += w * q[i]; } for (let i = 0; i < sum.length; i++) sum[i] /= all; return sum; };
    /** One panel between two lines. `end` says how far down it goes at `t` across it; `top` is what else holds it. */
    const panel = (A: Way, B: Way, deep: number, more: Way[], veins: [number, number][][], o: { sag?: number; endA?: number; endB?: number; tag?: string } = {}) => {
      const sag = (o.sag ?? 0.014), end = (t: number) => lerp(o.endA ?? 1, o.endB ?? 1, t) - deep * cut * Math.pow(4 * t * (1 - t), 0.75), P = (t: number, v: number): Vector3 => A.p(clamp(v, 0, 1)).lerp(B.p(clamp(v, 0, 1)), t).addScaledVector(out, -sag * 4 * t * (1 - t) * smoothstep(0, 0.4, v)), lines = [A, B, ...more], grid: Vector3[] = [], w: Skin[] = [];
      for (let r = 0; r <= nr; r++) for (let c = 0; c <= nc; c++) { const t = c / nc, p = P(t, end(t) * Math.pow(r / nr, 0.92)); grid.push(p); w.push(blend(p, c === 0 ? [A] : c === nc ? [B] : lines)); }
      for (const face of [1, -1]) k.coat(o.tag ?? 'wing', (sink) => { const Q = new Float32Array(grid.length * 3), H = new Float32Array(Q.length); grid.forEach((p, i) => { Q.set([p.x + out.x * face * 0.0014, p.y + out.y * face * 0.0014, p.z + out.z * face * 0.0014], i * 3); H.set([out.x * face, out.y * face, out.z * face], i * 3); }); addGrid(sink, nr + 1, nc + 1, Q, (r, c) => w[r * (nc + 1) + c], { hint: H }); });
      // veins: threads that leave a bone and lose themselves before the edge
      for (const v of veins) { const c = curve(v.map(([t, u]) => V(t, u, 0))), line = Array.from({ length: 11 }, (_, i) => { const q = c(i / 10), t = clamp(q.x, 0, 1); return P(t, Math.min(q.y, end(t) - 0.03)); }), sk = line.map((p) => blend(p, lines)); sweep(k.sink('vein'), line, (f) => lerp(0.0034, 0.0014, f), (_p, f) => sk[Math.round(f * 10)], { cols: 5 }); }
      return { P, end };
    };
    panel(F2, F3, 0, [hand], [], { sag: 0, endA: 1, endB: 0.54 });
    panel(F3, F4, 0.2, [hand], [[[0, 0.42], [0.3, 0.58], [0.42, 0.9]], [[1, 0.36], [0.76, 0.55], [0.7, 0.9]]]);
    panel(F4, F5, 0.2, [hand], [[[0, 0.38], [0.24, 0.55], [0.3, 0.92]], [[1, 0.42], [0.72, 0.6], [0.66, 0.9]]]);
    panel(F5, Sail, 0.16, [fore], [[[0, 0.3], [0.22, 0.52], [0.27, 0.9]], [[0.62, 0], [0.58, 0.4], [0.52, 0.9]], [[1, 0.3], [0.8, 0.5], [0.74, 0.9]]]);
    panel(Sail, flank, 0.15, [arm], [[[0.4, 0], [0.38, 0.35], [0.3, 0.9]], [[1, 0.35], [0.76, 0.5], [0.62, 0.9]], [[1, 0.6], [0.86, 0.72], [0.8, 0.92]]]);
    // before the arm: from the neck to the wrist
    const front = way([at([0.045 * hs, -0.002, 0.28]), J('Arm').lerp(J('Hand'), 0.45).addScaledVector(v3(R(0, 0, 1)).sub(v3(R(0, 0, 0))), 0.012), J('Hand')], ['Chest', 'Web', 'Forearm'], [1, 1], 0.2, false, [0.28, 0.8]), bent = way([J('Arm').addScaledVector(out, -0.016), J('Forearm'), J('Hand')], ['Arm', 'Forearm'], [1], 0.03, true);
    panel(front, bent, 0, [], [[[1, 0.3], [0.6, 0.45], [0.3, 0.6]], [[1, 0.62], [0.6, 0.66], [0.25, 0.75]]], { sag: 0.008 });
    // between the legs, and out to the tail
    const leg = way([J('Thigh').lerp(at([0, 0, 0]), 0.5), J('Shin'), J('Foot')], ['Thigh', 'Shin'], [1], 0.06, true), tail = k.opt('tail');
    if (tail !== 'none') { const T = way([at([0, 0.002, -0.02]), k.skel.at[k.skel.index.Tail2].clone(), at([0, 0.002, -0.05 - 0.2 * k.b('tail')])], ['Tail1', 'Tail2'], [1], 0.1, true); panel(leg, T, 0.1, [], [[[0, 0.5], [0.4, 0.62], [0.6, 0.9]], [[1, 0.35], [0.7, 0.55], [0.5, 0.92]]]); }
    else { const T = way([at([0, 0.002, -0.028]), at([0, 0.002, -0.066])], ['Hips'], [], 0.1, true); panel(leg, T, 0.3, [], []); }

    // the bones themselves: the forearm, the fingers with their knuckles, all in one with the skin
    const nail = k.sink('claw');
    k.coat('finger', (sink) => {
      sweep(sink, Array.from({ length: 11 }, (_, i) => fore.p(lerp(0.02, 1.0, i / 10)).addScaledVector(out, 0.004 * Math.sin(Math.PI * (i / 10)))), (f) => lerp(0.0155, 0.0112, f) + 0.0022 * Math.exp(-(((f - 0.25) / 0.2) ** 2)) + 0.003 * Math.exp(-(((f - 1) / 0.06) ** 2)), k.on(side + 'Forearm'), { cols: k.n(9), caps: true });
      for (const [l, a, b, kn] of [[F2, 0.0085, 0.0055, 2], [F3, 0.0098, 0.0036, 0.44], [F4, 0.0094, 0.0036, 0.48], [F5, 0.0094, 0.0036, 0.5]] as [Way, number, number, number][]) sweep(sink, Array.from({ length: 21 }, (_, i) => l.p(i / 20)), (f) => lerp(a, b, Math.pow(f, 0.85)) + 0.0032 * Math.exp(-(((f - kn) / 0.035) ** 2)), (_p, f) => l.skin(f), { cols: k.n(7), caps: true });
    });
    // the thumb: a stout finger with a hook on it, which it climbs with
    const th = J('Thumb'), dir = v3(R(0.35 * s, -0.12, 1)).sub(v3(R(0, 0, 0))).normalize(), tl = 0.062 * k.b('thumb'), tip = th.clone().addScaledVector(dir, tl), dn = out.clone().negate(), sk = k.on(side + 'Thumb');
    k.coat('finger', (sink) => sweep(sink, [th.clone().addScaledVector(dir, -0.014), th.clone().addScaledVector(dir, tl * 0.4), tip], (f) => lerp(0.0125, 0.0088, f) + 0.0022 * Math.exp(-(((f - 0.95) / 0.1) ** 2)), sk, { cols: k.n(8), caps: true }));
    const hook = curve([tip.clone().addScaledVector(dir, -0.004), tip.clone().addScaledVector(dir, 0.02).addScaledVector(dn, 0.002), tip.clone().addScaledVector(dir, 0.03).addScaledVector(dn, 0.017), tip.clone().addScaledVector(dir, 0.024).addScaledVector(dn, 0.03)]);
    sweep(nail, Array.from({ length: 8 }, (_, i) => hook(i / 7)), (f) => lerp(0.0078, 0.001, Math.pow(f, 1.2)), sk, { cols: k.n(7), caps: true });
    // five toes on each foot, all of one length, and a hooked claw on each
    const to = J('Toes'), away = v3(R(0, 0, -1)).sub(v3(R(0, 0, 0))), sT = k.on(side + 'Toes');
    for (let i = 0; i < 5; i++) {
      const u = i / 2 - 1, d = away.clone().add(V(u * 0.42 + 0.1 * s, 0, 0)).normalize(), a = to.clone().add(V(u * 0.0125, 0, 0)).addScaledVector(away, -0.003), b = a.clone().addScaledVector(d, 0.03).addScaledVector(out, 0.003);
      k.coat('finger', (sink) => sweep(sink, [a, a.clone().lerp(b, 0.5).addScaledVector(out, 0.004), b], (f) => lerp(0.0068, 0.0052, f), sT, { cols: k.n(6), caps: true }));
      const c = curve([b.clone().addScaledVector(d, -0.003), b.clone().addScaledVector(d, 0.01).addScaledVector(out, -0.001), b.clone().addScaledVector(d, 0.014).addScaledVector(out, -0.013)]);
      sweep(nail, Array.from({ length: 6 }, (_, j) => c(j / 5)), (f) => lerp(0.0048, 0.0008, f), sT, { cols: 6, caps: true });
    }
  });
}

// ---- the head, and what else is not skin --------------------------------------------------------------------------------------------------------------------
/** A thin plate with a front and a back: its outline by [half width, height] from the foot up along `up`, bulging `deep` towards `z`. */
function plate(k: Kit, tag: string, foot: Vector3, up: Vector3, z: Vector3, wide: (v: number) => number, high: number, skin: Skin, o: { deep?: number; thick?: number; lean?: number } = {}): void {
  const x = new Vector3().crossVectors(up, z).normalize(), n = new Vector3().crossVectors(x, up).normalize(), th = o.thick ?? 0.004;
  for (const face of [1, -1]) k.coat(tag, (sink) => sheet(sink, 9, 8, (u, v, out) => { const a = u * 2 - 1, w = wide(v); out.copy(foot).addScaledVector(up, v * high).addScaledVector(x, a * w).addScaledVector(n, (o.deep ?? 0) * (1 - a * a) * w + (o.lean ?? 0) * v * v * high + face * th * (1 - a * a) * (1 - v * 0.7)); }, () => skin, n.clone().multiplyScalar(face)));
}
const EARS: Record<string, { wide: number; cup: number; shape: (v: number) => number; back: number }> = {
  // (how wide it is at its widest against how long, where, and how its tip runs out)
  blunt: { wide: 0.5, cup: 0.62, back: -0.004, shape: (v) => Math.pow(Math.sin(Math.PI * Math.pow(0.2 + 0.8 * v, 0.95)), 0.62) },
  pointed: { wide: 0.44, cup: 0.66, back: -0.02, shape: (v) => Math.pow(Math.sin(Math.PI * Math.pow(0.2 + 0.8 * v, 0.74)), 0.9) },
  fox: { wide: 0.36, cup: 0.72, back: 0, shape: (v) => Math.pow(Math.sin(Math.PI * Math.pow(0.24 + 0.76 * v, 0.8)), 0.8) },
  long: { wide: 0.31, cup: 0.7, back: -0.05, shape: (v) => 0.72 * Math.pow(Math.sin(Math.PI * Math.pow(0.16 + 0.84 * v, 1.15)), 0.5) + 0.28 * Math.sin(Math.PI * Math.min(1, v + 0.12)) },
};
function parts(k: Kit): void {
  const geo = noted<Geo>(k.traits), { h, hs, eye, R, jaw } = geo, er = 0.0205 * hs * k.b('eyes'), e = k.b('ears'), head = k.on('Head'), m = k.b('muzzle'), low = (x: number, y: number, z: number): V3 => dropped(jaw, h(x, y, z));
  eyes(k, { at: eye, r: er, dir: [0.58, 0.12, 0.8], iris: 0.74, pupil: k.opt('pupil') === 'slit' ? 0.62 : 0.6, shape: k.opt('pupil') === 'slit' ? 'slit' : 'round', lid: 10 + 11 * k.b('grim'), slant: k.b('grim') * -15, rim: 0.3, glint: 0.3, low: 46, lash: 0.1 });

  // ears: two shells on two bones, ribs across them, and the little spear that stands in the hole
  const E = EARS[k.opt('ear')] ?? EARS.blunt, a = k.j('LeftEar'), b = k.j('LeftEar2'), long = 0.15 * e * hs, dir = v3(b).sub(v3(a)).normalize(), p = (f: number, z = 0): V3 => { const q = v3(a).addScaledVector(dir, f * long); return [q.x, q.y, q.z + z * long]; }, wide = E.wide * k.b('earwide') * long;
  k.ear({ line: [p(-0.09, 0.04), p(0.22, 0.02), p(0.5, E.back * 0.6), p(0.78, E.back), p(1.0, E.back * 0.4)], face: [0.42, 0.05, 1], wide: (v) => Math.max(0.0012, wide * E.shape(v)), cup: E.cup, thick: 0.0052, rows: 14 });
  const f3 = V(0.42, 0, 1).normalize(), xs = new Vector3().crossVectors(dir, f3).normalize();
  k.sides((s, side) => {
    const sk = k.chain([side + 'Ear', side + 'Ear2']), M = (q: Vector3) => V(q.x * s, q.y, q.z);
    if (e > 0.75) for (let i = 0; i < Math.round(5 + 3 * Math.min(2, e)); i++) {
      const v = 0.3 + (0.58 * i) / Math.round(5 + 3 * Math.min(2, e)), w = wide * E.shape(v) * 0.72;
      sweep(k.sink('rib'), [-0.9, -0.45, 0, 0.45, 0.9].map((u) => M(v3(p(v, E.back * v)).addScaledVector(xs, u * w).addScaledVector(f3, wide * E.cup * (1 - 0.35 * v) * (1 - Math.cos(u * 0.97 * 1.0)) * 1.2 + 0.0066 * (1 - u * u * 0.5)).addScaledVector(dir, -0.012 * long * (1 - u * u)))), (f) => (0.0009 + 0.0017 * Math.sin(Math.PI * f)) * Math.min(1.2, e), sk, { cols: 5 });
    }
    if (k.opt('leaf') !== 'horseshoe' && k.opt('ear') !== 'fox') { const t = long * lerp(0.42, 0.36, smoothstep(1, 2, e)); plate(k, 'tragus', M(v3(p(0.06, 0.02)).addScaledVector(xs, -wide * 0.12).addScaledVector(f3, 0.008 * hs)), M(dir.clone().addScaledVector(f3, 0.25).normalize()), M(f3), (v) => wide * 0.17 * Math.pow(Math.sin(Math.PI * (0.25 + 0.75 * v)), 0.7) + 0.0006, t, k.on(side + 'Ear'), { deep: 0.2, thick: 0.004 }); }
  });

  // the nose, and what some have on it
  const nz = 0.1565, tip = v3(h(0, 0.0415, nz));
  k.bead('nose', tip, [0.0185 * m * hs, 0.0115 * hs, 0.0105 * hs], head, { rows: 8, cols: 14, warp: (q) => { q.y += 0.25 * q.x * q.x - 0.12; if (q.z > 0) q.z *= 1 - 0.55 * Math.exp(-((q.x / 0.22) ** 2)); } });
  k.sides((s) => k.bead('hole', h(0.0098 * m * s, 0.0412, nz + 0.0092 / geo.sn), [0.0046 * hs, 0.0038 * hs, 0.0032 * hs], head, { rows: 5, cols: 8, turn: [0, 0, 24 * s] }));
  const leaf = k.opt('leaf'), ls = k.b('leafsize');
  if (leaf === 'spear') {
    const foot = v3(h(0, 0.047, nz - 0.006)), up = V(0, 1, -0.3).normalize();
    plate(k, 'leaf', foot, up, V(0, 0.3, 1), (v) => 0.0245 * ls * hs * (v < 0.36 ? lerp(0.62, 1, Math.sin((v / 0.36) * Math.PI * 0.5)) : Math.pow(1 - (v - 0.36) / 0.64, 0.85)) + 0.0004, 0.068 * ls * hs, head, { deep: 0.25, thick: 0.0055, lean: -0.1 });
    k.cord('leafrib', [foot.clone().addScaledVector(V(0, 0.2, 1), 0.008 * hs), foot.clone().addScaledVector(up, 0.03 * ls * hs).add(V(0, 0, 0.0125 * hs)), foot.clone().addScaledVector(up, 0.062 * ls * hs).add(V(0, 0, 0.0015 * hs))], (f) => lerp(0.0036, 0.0012, f) * hs, head);
  } else if (leaf === 'horseshoe') {
    // a shoe round the nostrils, a saddle that stands out between them, and a lancet over it
    const c = v3(h(0, 0.042, nz - 0.003)), rr = 0.036 * ls * hs;
    for (const face of [1, -1]) k.coat('leaf', (sink) => sheet(sink, 4, 26, (u, v, out) => { const q = (u - 0.5) * 2 * 158 * D, r = rr * lerp(0.42, 1 - 0.1 * Math.cos(q), v); out.copy(c).add(V(Math.sin(q) * r * 1.08, Math.cos(q) * r, -0.3 * Math.abs(Math.sin(q)) * r + 0.0065 * hs * Math.sin(Math.PI * v) + face * 0.0036 * hs)); }, () => head, V(0, 0, face)));
    k.cord('leafrib', Array.from({ length: 15 }, (_, i) => { const q = (i / 14 - 0.5) * 2 * 158 * D, r = rr * (1 - 0.1 * Math.cos(q)); return c.clone().add(V(Math.sin(q) * r * 1.08, Math.cos(q) * r, -0.3 * Math.abs(Math.sin(q)) * r)); }), 0.0042 * hs, head);
    plate(k, 'leaf', c.clone().add(V(0, 0.018 * hs, 0.002)), V(0, 0.92, 0.4).normalize(), V(0, -0.4, 1), (v) => 0.0095 * ls * hs * (1 - 0.35 * v), 0.024 * ls * hs, head, { deep: 0.6, thick: 0.004 });
    plate(k, 'leaf', c.clone().add(V(0, 0.026 * ls * hs, -0.012 * hs)), V(0, 1, -0.22).normalize(), V(0, 0.2, 1), (v) => 0.021 * ls * hs * (v < 0.25 ? lerp(0.7, 1, v / 0.25) : Math.pow(1 - (v - 0.25) / 0.75, 1.15)) + 0.0004, 0.06 * ls * hs, head, { deep: 0.3, thick: 0.005 });
  }

  // teeth: four long ones, and a row of small ones between them
  const fg = k.b('fangs');
  k.sides((s) => {
    const u = v3(h(0.0165 * m * s, 0.0245, 0.138)), d = v3(low(0.0128 * m * s, 0.0125, 0.132)), jw = k.on('Jaw');
    k.spike('tooth', [u.clone().add(V(0, 0.004 * hs, 0)), u.clone().add(V(0.0006 * s, -0.007 * fg * hs, 0.0012 * hs)), u.clone().add(V(-0.0008 * s, -0.0165 * fg * hs, -0.0018 * hs))], 0.0043 * hs * Math.min(1.25, 0.6 + 0.4 * fg), head, { cols: 8, steps: 5 });
    k.spike('tooth', [d.clone().add(V(0, -0.003 * hs, 0)), d.clone().add(V(0, 0.006 * hs, 0.001 * hs)), d.clone().add(V(0, 0.0115 * hs * Math.min(1.2, fg), -0.0008 * hs))], 0.0034 * hs, jw, { cols: 8, steps: 5 });
  });
  k.bead('tongue', low(0, 0.009, 0.075), [0.021 * m * hs, 0.0052 * hs, 0.046 * hs * lerp(1, geo.sn, 0.6)], k.on('Tongue'), { rows: 7, cols: 12, warp: (q) => { q.y -= 0.25 * (1 - q.x * q.x) * (q.z > -0.5 ? 1 : 0); } });

  // fur: a ruff, a tousled head, tufts on the shoulders
  const fl = k.b('fur'), neck = v3(R(0, 0.012, 0.285)), man = k.opt('mantle') === 'yes' ? 1 : 0;
  for (const under of [false, true]) k.shag((q) => {
    const a = geo.inv(V(q.x, q.y, q.z));
    if (under !== (q.part === 'trunk' && a.y < 0)) return 0;
    if (q.part === 'trunk') return (a.z > 0.21 ? 1 : a.z > 0.05 && a.y < 0 ? 0.75 : a.z < -0.01 ? 0.5 : man && a.z > 0.13 ? 0.9 : 0.42) * (Math.abs(a.x) > 0.06 && Math.abs(a.y) < 0.03 && a.z < 0.24 ? 0 : 1);
    if (q.part === 'head') { const u = (q.y - geo.jaw[1]) / hs; return q.z > geo.eye[2] - 0.022 * hs || (u > 0.075 && Math.abs(q.x) > 0.025 * hs && q.z < geo.eye[2]) ? 0 : 0.85; }
    return q.part === 'cheek' ? (q.z < geo.eye[2] - 0.03 * hs ? 1 : 0) : 0;
  }, { len: 0.046 * fl, wide: 0.0135, thick: 0.4, droop: 0.12, gap: 0.0235, rise: under ? 0.13 : 0.42, vary: 0.5, points: 4, seed: 3, way: (q) => (q.z > k.j('Head')[2] - 0.03 && q.y > k.j('Head')[1] ? [q.x * 3, -0.12, -1] : R(0, 0, -1).map((v, i) => v - R(0, 0, 0)[i]) as V3) });
  const nf = 26;
  for (let r = 0; r < 2 + man; r++) for (let i = 0; i < nf; i++) { const q = ((i + 0.5 * (r % 2) + 0.4 * (hash(i * 3.7 + r) - 0.5)) / nf) * TAU, d = V(Math.sin(q), 0, 0).add(v3(R(0, Math.cos(q), 0)).sub(v3(R(0, 0, 0)))), on = k.flesh.hit(neck.clone().add(v3(R(0, 0, -0.028 * r)).sub(v3(R(0, 0, 0)))), d, 0.4, true); if (!on || (Math.abs(Math.sin(q)) > 0.93 && r)) continue; k.lock(on, d.clone().multiplyScalar(0.62).add(v3(R(0, 0, -1)).sub(v3(R(0, 0, 0)))), { len: (0.062 + 0.022 * hash(i * 1.9 + r * 5)) * fl * (1 + 0.25 * man), wide: 0.0205, thick: 0.42, droop: 0.06, points: 5, on: 'lock' }); }
  // a tuft between the ears
  for (let i = 0; i < 7; i++) { const u = i / 3 - 1, r = k.flesh.hit(h(u * 0.026, 0.06, 0.02 - 0.012 * (i % 2)), [u * 0.3, 1, 0.1], 0.3); if (r) k.lock(r, V(u * 0.55, 1, -0.35 + 0.3 * (i % 2)), { len: (0.036 + 0.018 * hash(i * 4.1)) * fl * hs, wide: 0.0125 * hs, thick: 0.45, droop: 0.15, points: 5 }); }

  wings(k);
  places(k);
  branch(k);
  fruit(k);
  moth(k);
}
/** Where things are worn, put by hand: no other animal has its head this near its shoulders, and none hangs by its feet. */
function places(k: Kit): void {
  const { h, hs, R, size } = noted<Geo>(k.traits), top = k.flesh.hit(h(0, 0.07, 0.012), [0, 1, 0], 0.3) ?? v3(h(0, 0.13, 0.012)), v = (x: number, d: number, a: number) => v3(R(x, d, a)).sub(v3(R(0, 0, 0)));
  k.anchor('hat', { bone: 'Head', at: top.clone().add(V(0, -0.004 * hs, 0)), up: [0, 1, -0.06], ahead: [0, 0, 1], r: 0.05 * hs });
  const c = v3(R(0, 0.012, 0.268)), d = v(0, 0.12, 1).normalize(), ring = k.ring(c, d, 12);
  k.anchor('neck', { bone: 'Neck1', at: c, up: v(0, 1, -0.12), ahead: d, r: ring.reduce((a, q) => a + q.p.distanceTo(c), 0) / 12 });
  k.anchor('saddle', { bone: 'Body', at: k.flesh.hit(R(0, 0, 0.1), v(0, 1, 0), 0.3, true) ?? R(0, 0.05, 0.1), up: v(0, 1, 0), ahead: v(0, 0, 1), r: 0.075 * size });
  k.anchor('girth', { bone: 'Body', at: R(0, -0.006, 0.09), up: v(0, 1, 0), ahead: v(0, 0, 1), r: 0.076 * size });
  k.anchor('nose', { bone: 'Head', at: h(0, 0.042, 0.168), up: [0, 0.3, 1], ahead: [0, 0, 1], r: 0.02 * hs });
  k.anchor('mouth', { bone: 'Jaw', at: dropped(k.j('Jaw'), h(0, 0.012, 0.14)), r: 0.02 * hs });
  k.anchor('feet', { bone: 'Hips', at: R(0, 0, -0.26), up: v(0, 0, 1), ahead: v(0, -1, 0), r: 0.1 });
}
/** Made in its place in the world and laid by, tiny, round a joint: `tiny` of a place at full size. */
const tiny = (k: Kit, bone: string) => { const j = v3(k.j(bone)); return (x: number, y: number, z: number): Vector3 => V(x, y, z).sub(j).multiplyScalar(1 / SMALL).add(j); };
function branch(k: Kit): void {
  if (k.opt('perch') === 'none') return;
  const g = noted<Geo>(k.traits), T = tiny(k, 'Perch'), sk = k.on('Perch'), y = g.perch, S = 1 / SMALL, limb = (pts: V3[], r: (f: number) => number, cols = 12) => { const c = curve(pts.map((p) => T(...p))); sweep(k.sink('bark'), Array.from({ length: 23 }, (_, i) => c(i / 22)), (f) => r(f) * S, sk, { cols, caps: true }); };
  // the bough: thicker to its left, a knot where a twig left it, broken off at the end
  limb([[-0.56, y + 0.035, 0.0], [-0.3, y - 0.006, 0.012], [-0.05, y - 0.001, 0.018], [0.14, y, 0.018], [0.36, y + 0.022, 0.006], [0.62, y + 0.065, -0.02]], (f) => 0.0185 + 0.013 * f + 0.0065 * Math.exp(-(((f - 0.24) / 0.022) ** 2)) + 0.0085 * Math.exp(-(((f - 0.8) / 0.03) ** 2)) + 0.0014 * Math.sin(f * 47));
  limb([[0.375, y + 0.03, 0.01], [0.42, y + 0.085, 0.045], [0.455, y + 0.165, 0.06], [0.52, y + 0.215, 0.09]], (f) => lerp(0.0135, 0.0065, f), 8);
  limb([[-0.3, y - 0.004, 0.02], [-0.35, y - 0.05, 0.045], [-0.43, y - 0.08, 0.05]], (f) => lerp(0.0095, 0.0045, f), 8);
  const leafAt = (o: V3, d: V3, len: number, turn: number) => {
    const a = V(...d).normalize(), n0 = V(Math.sin(turn), 0.55, Math.cos(turn)).normalize(), x = new Vector3().crossVectors(a, n0).normalize(), n = new Vector3().crossVectors(x, a), O = V(...o), w = (v: number) => 0.27 * len * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.85) + 0.0004;
    const P = (u: number, v: number, l: number) => { const q = O.clone().addScaledVector(a, v * len).addScaledVector(x, u * w(v)).addScaledVector(n, 0.32 * Math.abs(u) * w(v) - 0.22 * len * v * v + l); return T(q.x, q.y, q.z); };
    for (const f of [1, -1]) sheet(k.sink('leafy'), 9, 6, (u, v, out) => { out.copy(P(u * 2 - 1, v, f * 0.0016)); }, () => sk, n.clone().multiplyScalar(f));
    for (const f of [1, -1]) sweep(k.sink('leafrib2'), Array.from({ length: 8 }, (_, i) => P(0, (i / 7) * 0.95, f * 0.002)), (v) => lerp(0.0032, 0.0012, v) * S, sk, { cols: 5 });
  };
  leafAt([0.52, y + 0.213, 0.09], [0.75, 0.35, 0.3], 0.17, 0.3);
  leafAt([0.455, y + 0.16, 0.06], [-0.55, 0.62, 0.5], 0.145, -0.5);
  leafAt([0.43, y + 0.1, 0.05], [0.65, -0.35, 0.65], 0.125, 0.4);
  leafAt([-0.43, y - 0.08, 0.05], [-0.8, -0.45, 0.25], 0.15, 0.2);
  leafAt([-0.36, y - 0.052, 0.045], [-0.1, -0.85, 0.5], 0.11, 0.1);
}
function fruit(k: Kit): void {
  const c = v3(k.j('Fruit')), S = 1 / SMALL, sk = k.on('Fruit');
  k.bead('fruit', c, 0.056 * S, sk, { rows: 12, cols: 18, warp: (q) => { const r = Math.hypot(q.x, q.z); if (q.y > 0) q.y -= 0.3 * Math.exp(-((r / 0.3) ** 2)); q.y *= 1.06; q.x *= 1 + 0.03 * Math.sin(3 * Math.atan2(q.z, q.x)); } });
  k.cord('bark', [c.clone().add(V(0, 0.038 * S, 0)), c.clone().add(V(0.004 * S, 0.06 * S, 0)), c.clone().add(V(0.016 * S, 0.078 * S, 0.004 * S))], 0.0036 * S, sk);
  for (const f of [1, -1]) sheet(k.sink('leafy'), 6, 4, (u, v, out) => { const a = u * 2 - 1, w = 0.017 * Math.sin(Math.PI * Math.pow(v, 0.7)) + 0.0004; out.copy(c).add(V((0.008 + 0.055 * v) * S, (0.062 + 0.018 * Math.sin(v * 3) + 0.3 * Math.abs(a) * w) * S, (a * w + 0.01 * v) * S)).addScaledVector(Y, f * 0.0012 * S); }, () => sk, V(0, f, 0));
}
function moth(k: Kit): void {
  const c = v3(k.j('Moth')), S = 1 / SMALL, sk = k.on('Moth');
  k.bead('moth', c, [0.0105 * S, 0.0105 * S, 0.027 * S], sk, { rows: 8, cols: 8, warp: (q) => { const f = 1 - 0.35 * (q.z < 0 ? -q.z : 0); q.x *= f; q.y *= f; } });
  k.sides((s) => {
    for (const [z, len, w, sw] of [[0.008, 0.062, 0.034, 0.2], [-0.008, 0.044, 0.028, -0.5]]) for (const f of [1, -1]) sheet(k.sink('mothwing'), 6, 6, (u, v, out) => { const a = u * 2 - 1, wd = w * Math.pow(Math.sin(Math.PI * (0.12 + 0.72 * v)), 0.7) * (v > 0.99 ? 0.75 : 1); out.copy(c).add(V(s * v * len * S, (0.006 + 0.42 * len * v + f * 0.0008) * S, (z + sw * v * len + a * wd * 0.6) * S)); }, () => sk, V(-0.4 * s, 1, 0).multiplyScalar(f));
    k.cord('moth', [c.clone().add(V(0.004 * s * S, 0.004 * S, 0.024 * S)), c.clone().add(V(0.012 * s * S, 0.012 * S, 0.038 * S)), c.clone().add(V(0.026 * s * S, 0.014 * S, 0.044 * S))], (v) => (0.0022 + 0.0016 * Math.sin(v * 3)) * S, sk);
  });
}

// ---- the coat -----------------------------------------------------------------------------------------------------------------------------------------------
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const g = noted<Geo>(t), q = g.inv(V(p.x, p.y, p.z)), a = q.z, ax = Math.abs(p.x), hs = g.hs, o = g.h(0, 0, 0), hy = (p.y - o[1]) / hs, hz = (p.z - o[2]) / hs, hx = ax / hs, sd = t.seed;
  if (p.cut === 'lips') { p.set(c.mouth); return; }
  if (p.cut) return;
  if (p.on === 'wing') {
    // darker by the bones and at the edge, lighter where the light comes through
    const n = cloud(p.x, p.y, p.z, 0.16, sd);
    p.set(c.wing).mix(c.web, 0.55 * smoothstep(0.35, 0.75, n));
    const near = (l: Pt[]) => { let d = Infinity; for (let i = 0; i + 1 < l.length; i++) { const [x0, , z0] = l[i], [x1, , z1] = l[i + 1], dx = x1 - x0, dz = z1 - z0, f = clamp(((ax - x0) * dx + (a - z0) * dz) / (dx * dx + dz * dz), 0, 1); d = Math.min(d, Math.hypot(ax - x0 - f * dx, a - z0 - f * dz)); } return d; };
    const d = Math.min(near(g.rays.F3.pts), near(g.rays.F4.pts), near(g.rays.F5.pts), near([g.rays.Sail.pts[0], g.rays.F3.pts[0]]));
    if (t.pattern === 'painted') p.mix(c.mark, 1 - smoothstep(0.016, 0.034 + 0.02 * noise(p.x, p.y, p.z, 0.03, sd), d)).mix(c.mark, 0.9 * (1 - smoothstep(0.12, 0.2, ax)));
    else p.mix(c.bone, 0.55 * (1 - smoothstep(0.0, 0.05, d)));
    if (t.pattern === 'spotted') { const s = cloud(p.x, p.y, p.z, 0.05, sd + 4); p.mix(c.mark, 0.8 * edge(s, 0.66, 0.05)); }
    p.mix(c.coat, 0.75 * (1 - smoothstep(0.02, 0.075, ax - 0.06 * g.size)) * smoothstep(-0.06, 0.02, a));
    return;
  }
  if (p.on === 'finger') { p.set(c.bone); if (t.pattern === 'painted') p.set(c.mark); return; }
  if (p.on === 'leaf') { p.set(c.leaf); return; }
  if (p.on === 'tragus') { p.set(c.earIn).tone(0.88); return; }
  const er = v3([ax, p.y, p.z]).distanceTo(v3([g.h(0.052, 0.098, 0.012)[0], g.h(0, 0.098, 0)[1], g.h(0, 0, 0.012)[2]])) / (g.earTop - 0.098 * hs || 1);
  if (p.on === 'ear') { p.set(c.ear).mix(c.coat, 1 - smoothstep(0.12, 0.42, er)); return; }
  if (p.on === 'earIn') { p.set(c.earIn).mix(c.ear, 0.55 * smoothstep(0.55, 1, er)); return; }
  const lid = p.on === 'lid', head = lid || p.part === 'head' || p.part === 'cheek' || p.part === 'muzzle' || p.part === 'chin', n = noise(p.x, p.y, p.z, 0.035, sd), low = q.y < 0 && !head;
  p.set(c.coat).mix(c.dark, 0.35 * smoothstep(0.35, 0.8, cloud(p.x, p.y, p.z, 0.09, sd + 2)));
  if (p.part === 'leg' || p.part === 'arm' || p.part === 'tail') { const far = p.part === 'tail' ? smoothstep(-0.03, -0.07, a) : p.part === 'arm' ? smoothstep(0.1, 0.16, ax) : smoothstep(0.05, 0.095, ax); p.mix(t.pattern === 'painted' ? c.mark : c.bone, far); if (far > 0.5) { p.on = 'skin'; return; } }
  // paler underneath
  p.mix(c.belly, 0.9 * smoothstep(0.006 + 0.012 * (n - 0.5), -0.022, q.y) * (head ? 0 : 1));
  if (head) {
    p.mix(c.belly, 0.85 * smoothstep(0.022, 0.0, hy + 0.012 * (n - 0.5)) * smoothstep(0.1, 0.05, hz));
    // the bare face
    const f = smoothstep(0.075, 0.112, hz + 0.018 * (n - 0.5) - 0.25 * Math.max(0, hy - 0.07));
    p.mix(c.face, f);
    const ed = Math.hypot(ax - g.eye[0], p.y - g.eye[1], p.z - g.eye[2]) / hs;
    p.mix(c.face, 0.9 * (1 - smoothstep(0.026, 0.044 + 0.01 * n, ed)));
    if (lid) { p.set(c.face); return; }
    if (hz > 0.105) p.on = 'skin';
  }
  if (t.pattern === 'mantle') {
    // a collar of another colour over the shoulders, which runs out on the back in points
    const m = smoothstep(0.155, 0.2, a + 0.05 * (n - 0.5) + (low ? 0.02 : 0)) * (head ? smoothstep(0.045, 0.0, hz + 0.6 * Math.max(0, hy - 0.05)) : 1);
    p.mix(c.mark, m);
  }
  if (t.pattern === 'frosted') p.mix(c.mark, (p.on === 'lock' ? 0.75 : 0.42) * edge(noise(p.x, p.y, p.z, 0.016, sd + 7), 0.5, 0.2) * (low || (head && hz > 0.06) ? 0.25 : 1));
  if (t.pattern === 'striped') {
    if (head) {
      // two white bands from the nose over the brow to the ear, and one from the corner of the mouth
      const top = Math.abs(hx - lerp(0.014, 0.04, smoothstep(0.12, 0.0, hz))) < 0.0085 && hy > 0.055 && hz < 0.14, side = Math.abs(hy - lerp(0.026, 0.05, smoothstep(0.1, 0.0, hz))) < 0.0085 && hx > 0.03 && hz < 0.11;
      if (top || side) p.set(c.mark);
    } else if (q.y > 0) p.mix(c.mark, 1 - smoothstep(0.006, 0.0095, ax + 0.004 * (n - 0.5)));
  }
}

// ---- how it holds itself --------------------------------------------------------------------------------------------------------------------------------
const Q = (): Quaternion => new Quaternion(), turnOf = (axis: Vector3, deg: number): Quaternion => Q().setFromAxisAngle(axis, deg * D);
const long = (p: APose): number => p.skel.at[0].y;
/** The trunk laid in the world: how steeply its front points up (0 level, -90 head down), rolled about its own length (its left side up; 180 belly up), and turned to its left. */
const laid = (pitch: number, roll = 0, left = 0): Quaternion => turnOf(Y, left).multiply(turnOf(X, -pitch)).multiply(turnOf(Z, roll)).multiply(turnOf(X, REST));
function lay(p: APose, q: Quaternion): void { p.turns.set('Body', q); }
/** Where a bone's joint is and how it lies, by what the pose has turned so far. */
function bone(p: APose, name: string): { p: Vector3; q: Quaternion } {
  const s = p.skel, line: number[] = [], L = long(p), none = Q();
  for (let i = s.index[name]; i >= 0; i = s.parent[i]) line.unshift(i);
  const q = turnOf(Y, p.left).multiply(turnOf(X, -p.up)).multiply(turnOf(Z, p.roll)).multiply(p.turns.get(s.names[line[0]]) ?? none), at = s.at[line[0]].clone().add(V(p.x * L, p.y * L, p.z * L));
  for (let k = 1; k < line.length; k++) (at.add(s.at[line[k]].clone().sub(s.at[line[k - 1]]).applyQuaternion(q)), q.multiply(p.turns.get(s.names[line[k]]) ?? none));
  return { p: at, q };
}
const point = (p: APose, name: string, at: V3 | Vector3): Vector3 => { const b = bone(p, name); return v3(at).sub(p.skel.at[p.skel.index[name]]).applyQuaternion(b.q).add(b.p); };
/** The root brought to where a place on a bone is at `to`. */
function moor(p: APose, name: string, at: V3 | Vector3, to: Vector3, k = 1): void { const d = to.clone().sub(point(p, name, at)).multiplyScalar(k / long(p)); p.x += d.x; p.y += d.y; p.z += d.z; }
/** The root put at a place in the world. */
function stand(p: APose, x: number, y: number, z: number): void { const r = p.skel.at[0], L = long(p); p.x = (x - r.x) / L; p.y = (y - r.y) / L; p.z = (z - r.z) / L; }
/** A bone turned to where the world wants it, `k` of the way. */
function aim(p: APose, name: string, q: Quaternion, k = 1): void { const up = p.skel.parent[p.skel.index[name]], own = bone(p, p.skel.names[up]).q.invert().multiply(q); p.turns.set(name, (p.turns.get(name) ?? Q()).clone().slerp(own, k)); }
/** The head as the world has it: round to its left, up, tilted; upside down with `over`. The neck takes its part of it. */
function face(p: APose, left: number, up: number, tilt = 0, k = 1, over = false): void {
  const want = turnOf(Y, left).multiply(turnOf(X, -up)).multiply(turnOf(Z, tilt + (over ? 180 : 0))), n = p.skel.parent[p.skel.index.Neck1], ch = bone(p, p.skel.names[n]).q, own = ch.clone().invert().multiply(want);
  p.turns.set('Neck1', (p.turns.get('Neck1') ?? Q()).clone().slerp(own, 0.42 * k));
  aim(p, 'Head', want, k);
}

// ---- how the wings lie: each bone by the way it points and the way the skin's back looks, [out, out of the back, to the head]
type Lie = Record<string, [Pt, Pt]>;
const FINGERS = ['F2', 'F3', 'F3b', 'F4', 'F4b', 'F5', 'F5b'], WINGS = ['Arm', 'Forearm', 'Hand', 'Thumb', ...FINGERS, 'Sail', 'Sail2'];
/** Shut, along its sides: the arm back, the forearm forward on it, the fingers back along that, their ends folded over. */
const FOLD: Lie = {
  Arm: [[0.3, 0.12, -0.94], [0.93, 0.2, 0.3]], Forearm: [[0.02, -0.16, 0.98], [0.98, 0.18, 0]], Hand: [[0.03, 0.02, -1], [1, 0.1, 0.03]], Thumb: [[0.2, -0.55, 0.8], [0.95, 0.1, -0.2]],
  F2: [[0.05, 0.03, -1], [1, 0.05, 0.05]], F3: [[0.045, 0.03, -1], [1, 0.05, 0.05]], F3b: [[-0.05, -0.12, 0.99], [1, 0.05, 0.02]], F4: [[0.02, -0.03, -1], [1, 0.05, 0.02]], F4b: [[-0.05, -0.1, 1], [1, 0.05, 0.02]], F5: [[0.0, -0.09, -1], [1, 0.0, 0]], F5b: [[-0.06, -0.05, 1], [1, 0.05, 0.02]],
  Sail: [[-0.1, -0.5, 0.86], [1, 0.1, 0.1]], Sail2: [[-0.1, -0.35, 0.93], [1, 0.1, 0.1]],
};
/** Wrapped round it from both sides, a cloak: the wrists at the chin, the fingers down the belly to the feet. */
const WRAP: Lie = {
  Arm: [[0.2, -0.14, -0.96], [0.62, 0.78, 0.0]], Forearm: [[-0.26, -0.33, 0.9], [0.76, -0.64, 0.02]], Hand: [[-0.02, -0.02, -1], [0.3, -0.95, 0]], Thumb: [[0.9, -0.42, 0.02], [0.2, -0.9, -0.4]],
  F2: [[-0.1, 0.0, -1], [0.05, -1, 0]], F3: [[-0.11, 0.0, -1], [0.0, -1, 0]], F3b: [[0.02, 0.2, -0.98], [0.0, -1, -0.1]], F4: [[0.05, 0.02, -1], [0.3, -0.95, 0]], F4b: [[0.0, 0.2, -0.98], [0.3, -0.95, -0.1]], F5: [[0.17, 0.09, -0.97], [0.72, -0.7, 0]], F5b: [[-0.12, 0.2, -0.98], [0.75, -0.65, -0.1]],
  Sail: [[0.02, 0.08, -1], [1, -0.05, -0.05]], Sail2: [[-0.26, 0.05, -0.96], [1, 0.05, -0.2]],
};
const LIES = { FOLD, WRAP };
/** The last bone of a finger is longer than the room there is for it: shut, it is that much shorter. (Nobody sees it, but the end would stand up beside the ear.) */
const SHORT: Record<keyof typeof LIES, Record<string, number>> = { FOLD: { Arm: 0.12, F3b: 0.76, F4b: 0.84, F5b: 0.86 }, WRAP: { Arm: 0.12, F3b: 0.7, F4b: 0.78, F5b: 0.86 } };
const OWN = new WeakMap<Skel, Map<string, Quaternion>>();
/** How a bone of the left wing is turned on the one before it in one of those. (All of them from the same bones, worked out once for each animal.) */
function lies(s: Skel): Map<string, Quaternion> {
  const had = OWN.get(s);
  if (had) return had;
  const out = new Map<string, Quaternion>(), g = GEO.get(s)!, end = (n: string): Vector3 => { const kid: Record<string, string> = { Arm: 'LeftForearm', Forearm: 'LeftHand', F3: 'LeftF3b', F4: 'LeftF4b', F5: 'LeftF5b', Sail: 'LeftSail2' }; if (kid[n]) return g.inv(s.at[s.index[kid[n]]]); if (n === 'Hand') return V(...g.rays.F3.pts[1]); if (n === 'Thumb') return g.inv(s.at[s.index.LeftThumb]).add(V(0.35, -0.12, 1)); const r = g.rays[n.replace('b', '').replace('Sail2', 'Sail')].pts; return V(...r[r.length - 1]); };
  const basis = (d: Vector3, n: Vector3): Quaternion => { const z = d.clone().normalize(), y = n.clone().addScaledVector(z, -n.dot(z)).normalize(), x = new Vector3().crossVectors(y, z); return Q().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); };
  for (const [name, lie] of Object.entries(LIES)) {
    const whole: Record<string, Quaternion> = {};
    for (const n of WINGS) {
      const d0 = end(n).sub(g.inv(s.at[s.index['Left' + n]])), [d, u] = lie[n], q = basis(V(...d), V(...u)).multiply(basis(d0, Y).invert()), up = s.names[s.parent[s.index['Left' + n]]].slice(4);
      whole[n] = q;
      const own = (whole[up]?.clone().invert() ?? Q()).multiply(q);
      out.set(`${name} ${n}`, UP.clone().multiply(own).multiply(UP.clone().invert()));
    }
  }
  OWN.set(s, out);
  return out;
}
const mirrored = (q: Quaternion): Quaternion => new Quaternion(q.x, -q.y, -q.z, q.w);
type Side = 'L' | 'R' | '';
const sidesOf = (s: Side): ('Left' | 'Right')[] => (s === 'L' ? ['Left'] : s === 'R' ? ['Right'] : ['Left', 'Right']);
/** The wings brought `k` of the way from where they are to one of those; `only` some of their bones. */
function wingTo(p: APose, to: keyof typeof LIES | 'SPREAD', k: number, side: Side = '', only: string[] = WINGS): void {
  if (k <= 0) return;
  const m = lies(p.skel);
  for (const s of sidesOf(side)) for (const n of only) { const q = to === 'SPREAD' ? Q() : m.get(`${to} ${n}`)!; p.turns.set(s + n, (p.turns.get(s + n) ?? Q()).clone().slerp(s === 'Left' ? q : mirrored(q), k)); if (n === 'Arm' || n in SHORT.FOLD) { const b = s + (n === 'Arm' ? 'Web' : n), v = lerp(p.scales.get(b)?.[0] ?? 1, to === 'SPREAD' ? 1 : SHORT[to][n], k); p.scales.set(b, [v, v, v]); } }
}
/** A bone (of a pair) turned about the trunk's own lines: about its length (over 0 the left wing up), about the way across (over 0 its front down), about the way out of its back (over 0 the left wing forward … back). */
function bend(p: APose, name: string, o: { up?: number; twist?: number; back?: number }, side: Side = ''): void {
  for (const s of sidesOf(side)) {
    const g = s === 'Left' ? 1 : -1, q = turnOf(Y, (o.back ?? 0) * g).multiply(turnOf(Z, (o.up ?? 0) * g)).multiply(turnOf(X, o.twist ?? 0));
    p.turns.set(s + name, (p.turns.get(s + name) ?? Q()).clone().premultiply(UP.clone().multiply(q).multiply(UP.clone().invert())));
  }
}
/**
 * An arm or a leg brought to a place in the world: two bones and what is after them, bent towards `pole` (from the
 * middle of the way, in the world). `k` of the way from how it lies.
 */
function reach(p: APose, bones: [string, string, string], to: Vector3, pole: Vector3, k = 1): void {
  if (k <= 0) return;
  const s = p.skel, at = bones.map((b) => s.at[s.index[b]]), [a, b] = [at[1].distanceTo(at[0]), at[2].distanceTo(at[1])], root = bone(p, bones[0]).p, d = to.clone().sub(root), far = clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.985), dir = d.normalize(), side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), c = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1), el = root.clone().addScaledVector(dir, a * c).addScaledVector(side, a * Math.sqrt(1 - c * c)), end = root.clone().addScaledVector(dir, far);
  const frame = (x: Vector3, n: Vector3): Quaternion => { const z = x.clone().normalize(), y = n.clone().addScaledVector(z, -n.dot(z)).normalize(); return Q().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z)); };
  const n0 = new Vector3().crossVectors(at[2].clone().sub(at[0]), at[1].clone().sub(at[0])), n1 = new Vector3().crossVectors(dir, side);
  if (n0.lengthSq() < 1e-10) n0.set(0, 0, 1);
  const q1 = frame(el.clone().sub(root), n1).multiply(frame(at[1].clone().sub(at[0]), n0).invert()), q2 = frame(end.sub(el), n1).multiply(frame(at[2].clone().sub(at[1]), n0).invert());
  aim(p, bones[0], q1, k);
  aim(p, bones[1], q2, k);
}
const wrist = (p: APose, side: 'Left' | 'Right', to: Vector3, k = 1, pole?: Vector3): void => reach(p, [side + 'Arm', side + 'Forearm', side + 'Hand'], to, pole ?? V(side === 'Left' ? 0.7 : -0.7, 0.75, -0.5), k);
/** A foot by its toes: where they are, and how the foot lies there. */
function foot(p: APose, side: 'Left' | 'Right', to: Vector3, lie: Quaternion, pole: Vector3, k = 1): void {
  const s = p.skel, d = s.at[s.index[side + 'Toes']].clone().sub(s.at[s.index[side + 'Foot']]).applyQuaternion(lie);
  reach(p, [side + 'Thigh', side + 'Shin', side + 'Foot'], to.clone().sub(d), pole, k);
  aim(p, side + 'Foot', lie, k);
}

// ---- hanging
/** Its toes over the branch, the trunk straight down with the belly to the front; `swing` it hangs away from straight down to the front, `side` to its left, `turn` round to its left. */
function hang(p: APose, o: { swing?: number; side?: number; turn?: number; bow?: number; draw?: number; grip?: [number, number] } = {}): void {
  const g = GEO.get(p.skel)!, hip = 0.02, q = turnOf(X, -(o.swing ?? 0)).multiply(turnOf(Z, o.side ?? 0)).multiply(turnOf(Y, o.turn ?? 0)).multiply(laid(-90, 180)), draw = o.draw ?? 0;
  lay(p, q);
  if (o.bow) p.turn('Chest', o.bow * 0.6).turn('Hips', -o.bow * 0.5);
  // the legs: from the hips up to the branch
  const top = V(0, g.perch, 0), len = legs(p.skel) * (0.965 - 0.4 * draw), down = V(0, -1, 0).applyQuaternion(turnOf(X, -(o.swing ?? 0)).multiply(turnOf(Z, o.side ?? 0)));
  moor(p, 'Hips', p.skel.j('Hips'), top.clone().addScaledVector(down, len + hip));
  for (const [i, s] of (['Left', 'Right'] as const).entries()) {
    const sg = s === 'Left' ? -1 : 1, on = o.grip?.[i] ?? 1, lie = turnOf(X, -(o.swing ?? 0) * 0.4).multiply(laid(-90, 180));
    if (on > 0) foot(p, s, V(sg * 0.042, g.perch - 0.004, -0.012), lie, V(sg * 0.5, 0, -1), on);
    p.turn(s + 'Toes', -48 * on);
  }
  // (the tail lies on the belly, and does not stand up past the branch)
  p.turn('Tail1', -62).turn('Tail2', -70);
  bough(p);
}
const LEGS = new WeakMap<Skel, number>();
function legs(s: Skel): number { let l = LEGS.get(s); if (!l) LEGS.set(s, (l = s.at[s.index.LeftThigh].distanceTo(s.at[s.index.LeftShin]) + s.at[s.index.LeftShin].distanceTo(s.at[s.index.LeftFoot]) + s.at[s.index.LeftFoot].distanceTo(s.at[s.index.LeftToes]))); return l; }
/** The branch there, `k` of its size. */
function bough(p: APose, k = 1): void { const z = SMALL * Math.max(0.0001, k); p.scales.set('Perch', [z, z, z]); }
/** Something that is seen in one clip only, fetched out of its belly to a place in the world: `size` 1 as big as it is, 0 not there. */
function prop(p: APose, name: 'Fruit' | 'Moth', at: Vector3, size: number, q = Q()): void {
  const pole = bone(p, 'Pole'), d = at.clone().sub(pole.p), l = Math.max(1e-4, d.length()), turn = Q().setFromUnitVectors(Z, d.multiplyScalar(1 / l).applyQuaternion(pole.q.clone().invert())), s = l / POLE, z = (SMALL * Math.max(0.001, size)) / s;
  p.turns.set('Pole', turn);
  p.scales.set('Pole', [s, s, s]);
  p.turns.set(name, pole.q.clone().multiply(turn).invert().multiply(q));
  p.scales.set(name, [z, z, z]);
  // (the other one hangs on the same pole, and is not asked for)
  p.scales.set(name === 'Fruit' ? 'Moth' : 'Fruit', [z * 1e-3, z * 1e-3, z * 1e-3]);
}

// ---- in the air, and on the ground
/** One beat of the wings is this long, and the root is this high over the ground while they beat. */
const BEAT = 0.3, HIGH = 0.95;
interface Beat { amp?: number; mid?: number; fold?: number; sweep?: number; tip?: number }
/** A beat of both wings at `u`: down with the hand open, up with the wrist folded and the fingers trailing. */
function beat(p: APose, u: number, o: Beat = {}, k = 1): void {
  const amp = (o.amp ?? 50) * k, mid = (o.mid ?? 8) * k, f = u - Math.floor(u), w = f < 0.54 ? f / 1.08 : 0.5 + (f - 0.54) / 0.92, c = (at: number) => Math.cos(TAU * (w - at)), up = (o.fold ?? 0.4) * k * (0.5 + 0.5 * Math.cos(TAU * (w - 0.77)));
  wingTo(p, 'FOLD', up, '', WINGS.filter((n) => n !== 'Thumb'));
  bend(p, 'Arm', { up: mid + amp * 0.68 * c(0), twist: 12 * k * Math.sin(TAU * w), back: ((o.sweep ?? 0) + 7 * Math.sin(TAU * w)) * -k });
  bend(p, 'Forearm', { up: amp * 0.12 * c(0.04) });
  bend(p, 'Hand', { up: amp * 0.34 * c(0.1) + (o.tip ?? 0) * k });
  for (const n of ['F3b', 'F4b', 'F5b']) bend(p, n, { up: amp * 0.2 * c(0.2) - 5 * k });
  bend(p, 'Sail', { up: amp * 0.14 * c(0.25) });
}
/** In the air: the root at a place, the trunk laid, the head looking ahead whatever the trunk does, the legs trailing. */
function fly(p: APose, o: { x?: number; y?: number; z?: number; pitch?: number; roll?: number; left?: number; look?: number; tilt?: number; head?: number } = {}): void {
  const pitch = o.pitch ?? 6, roll = o.roll ?? 0, left = o.left ?? 0;
  lay(p, laid(pitch, roll, left));
  stand(p, o.x ?? 0, o.y ?? HIGH, o.z ?? 0);
  face(p, left + (o.look ?? 0), o.head ?? 0, o.tilt ?? roll * 0.35, 1);
}
const paddle = (p: APose, u: number, k = 1): void => { for (const [s, g] of [['Left', 0], ['Right', 0.5]] as const) p.turn(s + 'Thigh', 7 * k * wave(u + g), 0, 0).turn(s + 'Shin', -6 * k + 5 * k * wave(u + g + 0.2)); p.turn('Tail1', 5 * k * wave(u)).turn('Tail2', 6 * k * wave(u - 0.15)); };

/** The tail kept off the ground: turned up at each joint as far as its end needs it. (The solver's own way lays it to one side and the other in turn as the body leaps.) */
function trail(p: APose): void {
  const s = p.skel, t = s.roles.tail;
  t.forEach((n, i) => {
    const b = bone(p, n), rest = i + 1 < t.length ? s.at[s.index[t[i + 1]]] : s.at[s.index[n]].clone().multiplyScalar(2).sub(s.at[s.index[t[0]]]), end = point(p, n, rest), l = end.distanceTo(b.p) || 1, low = (0.016 - b.p.y) / l, y = (end.y - b.p.y) / l;
    if (y >= low) return;
    const up = bone(p, s.names[s.parent[s.index[n]]]).q, d = end.clone().sub(b.p).setY(0).normalize(), axis = new Vector3().crossVectors(d, Y).normalize(), q = turnOf(axis, (Math.asin(clamp(low, -1, 1)) - Math.asin(clamp(y, -1, 1))) / D);
    p.turns.set(n, up.clone().invert().multiply(q).multiply(up).multiply(p.turns.get(n) ?? Q()));
  });
}

interface Ground { pitch?: number; y?: number; z?: number; x?: number; roll?: number; left?: number; hands?: [Vector3, Vector3]; feet?: [Vector3, Vector3]; wide?: number; on?: [number, number, number, number]; shut?: number }
const palm = (s: 1 | -1, x = 0.165, z = 0.17, y = 0.017): Vector3 => V(s * x, y, z), sole = (s: 1 | -1, x = 0.118, z = -0.165, y = 0.013): Vector3 => V(s * x, y, z);
/** On the ground: on the wrists before it and the feet behind, the fingers folded back along the arms, the elbows high. `on` how much each limb is held to its place (left and right wrist, left and right foot). */
function crouch(p: APose, o: Ground = {}): void {
  const wide = o.wide ?? 1, on = o.on ?? [1, 1, 1, 1];
  lay(p, laid(o.pitch ?? 23, o.roll ?? 0, o.left ?? 0));
  stand(p, o.x ?? 0, o.y ?? 0.135, o.z ?? 0);
  wingTo(p, 'FOLD', o.shut ?? 1);
  for (const [i, s] of ([1, -1] as const).entries()) {
    const side = s > 0 ? 'Left' : 'Right', h = o.hands?.[i] ?? palm(s, 0.165 * wide), f = o.feet?.[i] ?? sole(s, 0.118 * wide);
    if (on[i] > 0) { wrist(p, side, h, on[i], V(s * 0.75, 0.8, -0.55)); p.turn(side + 'Thumb', 26 * on[i], 14 * s * on[i]); }
    if (on[i + 2] > 0) { foot(p, side, f, laid(5 + 24 * smoothstep(0.02, 0.12, f.y), 0, -s * 24), V(s * 1, 0.9, 0.1), on[i + 2]); p.turn(side + 'Toes', -4 * on[i + 2]); }
  }
}
/** One foot's step at `u`: how far ahead of its middle place it is and how high, for `long` a stride. */
function pace(u: number, at: number, down: number, long: number, lift: number): { z: number; y: number } {
  const f = u - at - Math.floor(u - at), h = (long * down) / 2;
  if (f < down) return { z: h - long * f, y: 0 };
  const g = (f - down) / (1 - down);
  return { z: lerp(-h, h, g - Math.sin(TAU * g) / TAU * 0.85), y: lift * Math.sin(Math.PI * Math.pow(g, 0.85)) };
}
const crawl = (p: APose, u: number, a: ClipContext, o: { back?: boolean; low?: number; much?: number; turn?: number } = {}): void => {
  const g = a.gaits.walk, L = a.L, way = o.back ? -1 : 1, m = o.much ?? 1, st = g.stride * L * m * way, turn = o.turn ?? 0, at = (b: number, lift: number) => pace(u, b, g.down, st, lift);
  const [hl, fl, hr, fr] = [at(0, 0.036), at(0.25, 0.062), at(0.5, 0.036), at(0.75, 0.062)], round = (v: Vector3, s: { z: number }): Vector3 => (turn ? v.applyAxisAngle(Y, (s.z / (st || 1)) * turn * D) : v.add(V(0, 0, s.z)));
  const P = (v: Vector3, s: { z: number; y: number }) => round(v, s).add(V(0, s.y, 0));
  // it rows itself along: each wrist far out and forward, the shoulder over it as it bears, the trunk swung from side to side
  const w = wave(u - 0.36);
  crouch(p, { pitch: 21 + 3 * wave(2 * u) - (o.low ?? 0) * 6, y: 0.133 + 0.007 * wave(2 * u + 0.1) - 0.018 * (o.low ?? 0), x: 0.018 * w, roll: 7 * w, left: turn ? 0 : 7 * wave(u - 0.1) * way, hands: [P(palm(1, 0.175 - 0.02 * Math.max(0, w)), fl), P(palm(-1, 0.175 + 0.02 * Math.min(0, w)), fr)], feet: [P(sole(1), hl), P(sole(-1), hr)] });
  face(p, turn ? turn * 0.35 : -3 * wave(u - 0.1), 4 - 8 * (o.low ?? 0) + 2.5 * wave(2 * u + 0.3), 3 * w);
};
/** Ears: each turned by itself. */
const ear = (p: APose, side: 'L' | 'R', turn: number, back = 0, out = 0): void => { p.ears({ turn, back, out }, side); };
/** How it hangs when nothing is the matter: in its wings, the head out at the bottom. `open` is how far they are let go. */
function cloak(p: APose, o: Parameters<typeof hang>[1] & { open?: number; left?: number; up?: number; tilt?: number; puff?: number } = {}): void {
  hang(p, o);
  wingTo(p, 'WRAP', 1);
  if (o.puff) (bend(p, 'Arm', { up: -5 * o.puff }), bend(p, 'Forearm', { up: 4 * o.puff }));
  if (o.open) wingTo(p, 'SPREAD', o.open);
  face(p, o.left ?? 0, o.up ?? 0, o.tilt ?? 0, 1, true);
}
/** Where the root is as it hangs, `swing` away from straight down. */
const swung = (p: APose, swing: number): Vector3 => { const g = GEO.get(p.skel)!, r = legs(p.skel) * 0.965 + 0.115; return V(0, g.perch - r * Math.cos(swing * D), r * Math.sin(swing * D)); };
/** The mouth, in the world. */
const mouth = (p: APose, on = 0.02): Vector3 => { const g = GEO.get(p.skel)!; return point(p, 'Head', g.h(0, 0.018, 0.15 + on)); };
/** Squeaks: the mouth thrown open so many times, for so long. */
const squeaks = (t: number, at: number[], len: number): number => at.reduce((m, a) => Math.max(m, hold(t, a, a + len * 0.25, a + len * 0.55, a + len)), 0);

const call = (label: string, length: number, at: number[], len: number, o: { open?: number; push?: number; nose?: boolean; wings?: number; shiver?: number } = {}): AnimalClip => clip(label, 'voice', length, false, (p, t) => {
  // it draws in, throws its head at every cry, and turns an ear to what comes back
  const k = hold(t, 0, 0.35, length - 0.6, length - 0.05), s = squeaks(t, at, len), sway = 20 * k * Math.sin((TAU * (t - 0.3)) / (length * 0.62));
  cloak(p, { swing: 9 * k * (o.push ?? 1) + 3 * s, turn: 0.4 * sway, left: sway + (o.shiver ?? 0) * wave(t * 9) * s, up: -4 * k + 8 * s * (o.push ?? 1), tilt: 4 * wave(t * 0.9) * k, open: (o.wings ?? 0.1) * k * (0.75 + 0.25 * s), bow: 12 * k });
  p.jaw(o.nose ? 3 * s : (o.open ?? 34) * s);
  p.turn('Tongue', o.nose ? 0 : -10 * s);
  for (const [n, q, g] of [['L', 0, 1], ['R', 0.31, -1]] as const) ear(p, n, k * (16 * wave(t * 1.35 + q) + g * 6), k * (-12 + 9 * wave(t * 1.8 + q)));
  p.blink(blinks(t, length * 0.55) + 0.2 * s);
}, { marks: { call: at[0] } });

const BAT: Record<string, AnimalClip> = {
  Idle: clip('Hang about', 'stand', 11, true, (p, t, u) => {
    // it breathes, sways as the branch does, looks out over its wrists, and an ear goes round
    const l = hold(t, 3.2, 3.6, 5.0, 5.5), r = hold(t, 7.2, 7.6, 8.6, 9.1), e = hold(t, 1.4, 1.55, 1.9, 2.1), e2 = hold(t, 6.0, 6.12, 6.3, 6.45) + hold(t, 6.6, 6.7, 6.8, 6.95), h = hold(t, 9.4, 9.6, 9.75, 10.2);
    cloak(p, { swing: 1.5 * wave(u * 2) - 5 * h, side: 1.4 * wave(u), turn: 4 * (l - r), left: 26 * l - 22 * r, up: 7 * l - 4 * r + 1.4 * wave(u * 3), tilt: 9 * l - 6 * r, puff: 0.5 + 0.5 * wave(u * 3) + 2 * h, open: 0.05 * h });
    ear(p, 'L', 30 * e - 10 * l, -8 * e2); ear(p, 'R', -24 * e2 + 8 * r, -10 * e);
    p.blink(blinks(t, 0.9, 3.35, 5.2, 7.4, 9.9));
  }),
  Stand: clip('Stand on its wrists', 'stand', 6, true, (p, t, u) => {
    const b = wave(u * 3), l = hold(t, 2.0, 2.3, 3.2, 3.6) - hold(t, 4.0, 4.3, 5.0, 5.5);
    crouch(p, { pitch: 23 + 1.2 * b, y: 0.135 + 0.003 * b, x: 0.008 * wave(u), roll: 1.5 * wave(u) });
    face(p, 24 * l, 3 + 1.5 * b + 5 * Math.abs(l), -7 * l);
    ear(p, 'L', 18 * hold(t, 0.9, 1.05, 1.3, 1.5)); ear(p, 'R', -20 * hold(t, 3.6, 3.75, 4.0, 4.2));
    p.blink(blinks(t, 1.2, 3.4, 5.3));
  }),
  LookAround: clip('Look about', 'stand', 6.5, false, (p, t) => {
    // the head goes first, then the whole of it turns on its toes
    const l = keys(t, [[0.2, 0], [0.8, 1], [2.1, 1], [3.0, -1], [4.6, -1], [5.6, 0]]), b = keys(t, [[0.5, 0], [1.2, 1], [2.4, 1], [3.4, -1], [4.8, -1], [6.0, 0]]), k = hold(t, 0, 0.6, 5.4, 6.3), n = hold(t, 1.2, 1.4, 1.7, 1.9) - hold(t, 3.6, 3.8, 4.1, 4.3);
    cloak(p, { turn: 26 * b, left: 58 * l + 5 * n, up: 9 * k + 4 * n, tilt: 11 * l, open: 0.07 * k, swing: 3 * k });
    ear(p, 'L', 14 * l + 16 * n, -8 * k); ear(p, 'R', 14 * l - 12 * n, -8 * k);
    p.look(8 * n, 0);
    p.blink(blinks(t, 0.35, 2.5, 5.2));
  }),
  Alert: clip('Listen', 'stand', 4, true, (p, t, u) => {
    // quite still, and the ears are not
    cloak(p, { swing: 6 + 0.6 * wave(u), left: 5 * wave(u), up: 10, tilt: 8 * wave(u + 0.1), open: 0.1, bow: 10 });
    ear(p, 'L', 24 * wave(u * 3) , -16 + 8 * wave(u * 2)); ear(p, 'R', 24 * wave(u * 3 + 0.34), -16 + 8 * wave(u * 2 + 0.4));
    p.blink(blinks(t, 2.6));
  }),
  Walk: clip('Crawl', 'move', 'walk', true, (p, _t, u, a) => crawl(p, u, a)),
  WalkBack: clip('Crawl backward', 'move', 'walk', true, (p, _t, u, a) => crawl(p, 1 - u, { ...a, gaits: a.gaits }, { much: 0.8 }), { speed: -0.05 }),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => { crawl(p, u, { ...a, gaits: { ...a.gaits, walk: a.gaits.stalk } }, { low: 1 }); ear(p, 'L', 8 * wave(u), 24); ear(p, 'R', 8 * wave(u), 24); }),
  Run: clip('Bound on its wrists', 'move', 'gallop', true, (p, _t, u, a) => {
    // a vampire's gait: it is thrown over its feet by its arms, lands on them, and swings the arms on for the next
    const g = a.gaits.gallop, st = g.stride * a.L, air = 0.4, off = 0.31, f = clamp((u - off) / air, 0, 1), fly = 4 * f * (1 - f), y = (9.81 * (g.time * air) ** 2) / 8 * a.L * fly, press = 0.5 + 0.5 * Math.cos(TAU * (u - 0.1)), arms = pulse(u, 0.52, 0.42);
    const hz = u < off ? 0.155 - st * u : keys(u, [[off, 0.155 - st * off], [0.44, -0.1], [0.8, 0.22], [0.93, 0.2], [1, 0.155]]), fz = (() => { const v = u < 0.45 ? u + 1 : u, s0 = off + air; return v >= s0 && v < s0 + 0.31 ? -0.075 - st * (v - s0 - 0.12) : keys(v, [[0.45, -0.24], [s0, -0.075 + st * 0.12], [s0 + 0.31, -0.075 - st * 0.19], [1.15, -0.3], [1.45, -0.24]]); })();
    const hy = u < off ? 0 : 0.1 * Math.sin(Math.PI * smoothstep(off, 1, u)), v = u < 0.45 ? u + 1 : u, fy = v >= off + air && v < off + air + 0.31 ? 0 : 0.012 * fly + 0.045 * pulse(u, 0.22, 0.2);
    crouch(p, { y: 0.142 + y - 0.02 * press + 0.012 * pulse(u, 0.28, 0.14), pitch: 20 + 15 * Math.cos(TAU * (u - 0.34)), hands: [palm(1, 0.16 + 0.05 * arms, hz, 0.017 + hy + y * 0.7), palm(-1, 0.16 + 0.05 * arms, hz, 0.017 + hy + y * 0.7)], feet: [sole(1, 0.118, fz, 0.013 + fy + y * 0.88), sole(-1, 0.118, fz, 0.013 + fy + y * 0.88)] });
    p.turn('Chest', 9 * Math.cos(TAU * (u - 0.85)));
    face(p, 0, 4 + 4 * Math.cos(TAU * (u - 0.5)));
    p.ears({ back: 26 + 10 * Math.cos(TAU * (u - 0.6)) });
  }),
  TurnLeft: clip('Turn left', 'move', 'walk', true, (p, _t, u, a) => crawl(p, u, a, { turn: 46 }), { speed: 0 }),
  TurnRight: clip('Turn right', 'move', 'walk', true, (p, _t, u, a) => crawl(p, u, a, { turn: -46 }), { speed: 0 }),
  Jump: clip('Leap', 'move', 1.5, false, (p, t, _u, a) => {
    // the arms throw it: down over the wrists, up with the wings half open, and down on all four
    const t0 = 0.42, T = 0.42, s = clamp((t - t0) / T, 0, 1), real = clamp(Math.pow(a.leg / 0.5, 0.25), 0.55, 1.5) / (a.manner.tempo ?? 1), h = Math.min(0.55, (9.81 * (T * real) ** 2) / 8 / (a.leg / a.L)), y = 4 * h * s * (1 - s), up = hold(t, t0 - 0.06, t0 + 0.06, t0 + T - 0.1, t0 + T), c = hold(t, 0, 0.26, 0.32, t0 + 0.02), l = hold(t, t0 + T - 0.02, t0 + T + 0.07, t0 + T + 0.1, 1.4);
    crouch(p, { y: 0.135 + y - 0.045 * c - 0.04 * l, pitch: 23 - 9 * c + 26 * up * (1 - s) - 6 * up * s - 6 * l, z: 0.02 * c, on: [1 - up, 1 - up, 1, 1], feet: [sole(1, 0.112, -0.165 - 0.05 * up, 0.013 + y), sole(-1, 0.112, -0.165 - 0.05 * up, 0.013 + y)], shut: 1 - 0.55 * up });
    if (up) (bend(p, 'Arm', { up: (55 - 95 * s) * up }), bend(p, 'Hand', { up: (20 - 40 * s) * up }));
    face(p, 0, 5 + 12 * up * (1 - s) - 8 * up * s - 6 * c);
    p.ears({ back: -8 * c + 28 * up });
    p.blink(blinks(t, t0 + T + 0.1));
  }, { marks: { leave: 0.42, land: 0.84 } }),
  Sleep: clip('Sleep in its wings', 'rest', 6, true, (p, _t, u) => {
    const b = wave(u);
    cloak(p, { swing: 1.2 * wave(u + 0.2), puff: 0.8 + 1.2 * b, up: -24 + 2 * b, tilt: 5 });
    p.turn('Chest', 4 + 1.2 * b);
    p.ears({ back: 34 + 2 * b, out: 8 });
    p.both('Ear2', -16, 0, 0);
    p.blink(1);
  }),
  FallAsleep: clip('Fall asleep', 'rest', 5, false, (p, t) => {
    // the lids come down, open once more, and the ears go last
    const k = keys(t, [[0.2, 0], [1.5, 0.55], [2.0, 0.3], [3.8, 1]]), e = ramp(t, 2.6, 4.7), b = Math.sin((TAU * t) / 5 * 1), lid = keys(t, [[0.2, 0], [1.3, 0.85], [1.75, 0.35], [2.3, 0.5], [3.1, 1]]);
    void b;
    cloak(p, { swing: lerp(0, 1.2 * wave(0.2), k), puff: lerp(0.5, 0.8, k) + 1.6 * hold(t, 1.4, 2.1, 2.3, 3.2), up: -24 * k + 6 * hold(t, 1.5, 1.8, 2.0, 2.6), tilt: 5 * k });
    p.turn('Chest', 4 * k);
    p.ears({ back: 34 * e, out: 8 * e });
    p.both('Ear2', -16 * e, 0, 0);
    p.blink(lid);
  }, { into: 'Sleep' }),
  Eat: clip('Chew something it caught', 'eat', 2.2, true, (p, t, u) => {
    const c = 0.5 + 0.5 * wave(u * 8 - 0.25);
    cloak(p, { swing: 5, up: 4 + 2.5 * wave(u * 4), tilt: 7 * wave(u), open: 0.06, bow: 12, left: 6 * wave(u) });
    p.jaw(17 * c);
    p.turn('Tongue', 8 * c);
    ear(p, 'L', 6 * wave(u * 2)); ear(p, 'R', 6 * wave(u * 2 + 0.3));
    p.blink(blinks(t, 0.8) + 0.25);
  }),
  EatFruit: clip('Eat a fruit', 'eat', 7, false, (p, t) => {
    // held before its mouth by both thumbs, turned, bitten, looked at
    const k = hold(t, 0.1, 0.9, 6.1, 6.9), bite = squeaks(t, [1.4, 2.0, 3.5, 4.1], 0.42), chew = (hold(t, 2.4, 2.55, 3.1, 3.3) + hold(t, 4.5, 4.7, 5.9, 6.1)) * (0.5 + 0.5 * wave(t * 3.2)), look = hold(t, 2.5, 2.7, 3.0, 3.3);
    cloak(p, { swing: 7 * k, bow: 16 * k, up: 7 * k - 5 * bite + 5 * look, tilt: 8 * look, left: 5 * wave(t * 0.4) * k });
    const m = mouth(p, 0.05 - 0.028 * bite), q = turnOf(X, 180 + 26 * bite + 30 * wave(t * 0.14)).multiply(turnOf(Y, 70 * ramp(t, 2.6, 3.3)));
    m.y += 0.012;
    prop(p, 'Fruit', m, 0.92 * k, q);
    for (const [s, side] of [[1, 'Left'], [-1, 'Right']] as const) { wrist(p, side, m.clone().add(V(0.07 * s, 0.052, -0.012)), smoothstep(0, 1, k), V(0.9 * s, -0.1, -0.35)); }
    p.jaw(30 * bite + 13 * chew);
    p.ears({ back: 12 * bite });
    p.blink(blinks(t, 0.5, 5.2) + 0.5 * bite);
  }, { marks: { bite: 1.5 } }),
  Drink: clip('Drink', 'eat', 3.2, true, (p, t, u) => {
    const l = 0.5 + 0.5 * wave(u * 8), up = hold(t, 2.2, 2.45, 2.75, 3.1);
    crouch(p, { pitch: 5 + 13 * up, y: 0.112 + 0.016 * up, z: -0.02 });
    face(p, 0, -46 + 58 * up);
    p.jaw(13 * (1 - up) + 5 * up * l);
    p.turn('Tongue', (16 * l + 6) * (1 - up));
    p.scales.set('Tongue', [1, 1, 1 + 0.55 * l * (1 - up)]);
    p.ears({ back: 10 * (1 - up) });
    p.blink(blinks(t, 2.6));
  }),
  Sniff: clip('Sniff', 'eat', 3, true, (p, t, u) => {
    crouch(p, { pitch: 12, y: 0.12, x: 0.02 * wave(u), roll: 3 * wave(u) });
    face(p, 24 * wave(u), -24 + 6 * wave(u * 2) + 1.6 * wave(u * 12), 6 * wave(u));
    ear(p, 'L', 10 * wave(u * 2), -8); ear(p, 'R', 10 * wave(u * 2 + 0.4), -8);
    p.jaw(1.6 + 1.6 * wave(u * 12));
    p.blink(blinks(t, 1.5));
  }),
  Call: call('Squeak', 3.6, [0.55, 0.78, 1.01, 1.55, 1.78, 2.01, 2.24], 0.2),
  Yawn: clip('Yawn', 'rest', 3.2, false, (p, t) => {
    const k = hold(t, 0.2, 1.0, 1.7, 2.3), w = hold(t, 0.5, 1.3, 2.0, 2.9), c = hold(t, 2.3, 2.45, 2.5, 2.65) + hold(t, 2.7, 2.82, 2.86, 3.0);
    cloak(p, { swing: 4 * k, up: 14 * k, tilt: 9 * w, open: 0.13 * w, puff: 2 * k, bow: -10 * k });
    p.jaw(48 * k + 8 * c);
    p.turn('Tongue', -14 * k);
    p.scales.set('Tongue', [1, 1, 1 + 0.35 * k]);
    p.ears({ back: 34 * k, out: 8 * k });
    p.blink(Math.max(k, blinks(t, 2.75)));
  }),
  Happy: clip('Swing for joy', 'feel', 3.2, true, (p, t, u) => {
    // to and fro like a child on a bar, the wings let go at each end of it
    const s = wave(u * 2), e = Math.abs(wave(u * 2)), c = wave(u * 2 + 0.25);
    cloak(p, { side: 17 * s, turn: -10 * c, left: 16 * c, up: 5 + 5 * e, tilt: -13 * s, open: 0.13 + 0.14 * e });
    p.jaw(10 + 6 * e);
    ear(p, 'L', 14 * c, -8); ear(p, 'R', 14 * c, -8);
    p.blink(blinks(t, 0.8, 2.4) + 0.25 * e);
  }),
  Scared: clip('Afraid', 'feel', 2.4, true, (p, t, u) => {
    // small, in its wings to the eyes
    const j = 0.6 * wave(u * 26);
    cloak(p, { draw: 0.55, swing: -4 + j * 0.4, side: j * 0.6, up: -7, left: 14 * wave(u) + j, tilt: j, puff: -1.5 });
    p.turn('Chest', 10);
    p.ears({ back: 42 + 3 * wave(u * 6), out: 12 });
    p.look(12 * wave(u + 0.15), 6);
    p.blink(blinks(t, 0.7, 0.95));
  }),
  Startle: clip('Startle', 'feel', 2.2, false, (p, t) => {
    // the wings fly open before it has thought, and are gathered in again
    const j = hold(t, 0.1, 0.2, 0.42, 1.0), w = hold(t, 0.12, 0.27, 0.7, 1.7), r = ring(t - 0.2, 1.9, 1.5);
    cloak(p, { swing: 16 * j - (t > 0.2 ? 9 * r * smoothstep(0.2, 0.5, t) : 0), draw: 0.4 * j, bow: 16 * j, open: 0.5 * w, up: 12 * j, left: 22 * hold(t, 0.8, 1.0, 1.4, 1.8) });
    bend(p, 'Arm', { up: 24 * w * (1 + 0.3 * wave(t * 3)) });
    p.jaw(24 * j);
    p.ears({ back: 30 * hold(t, 0.08, 0.16, 0.3, 0.55) - 16 * hold(t, 0.4, 0.7, 1.4, 2.0) });
    p.blink(blinks(t, 0.12, 1.2));
  }),
  ShakeOff: clip('Shake itself', 'feel', 2, false, (p, t) => {
    const k = hold(t, 0.15, 0.4, 1.0, 1.55), s = wave(t * 4.2) * k, c = wave(t * 4.2 - 0.16) * k, d = wave(t * 4.2 - 0.32) * k;
    cloak(p, { turn: 15 * d, open: 0.34 * k, left: 34 * s, tilt: 16 * c, up: 4 * k });
    bend(p, 'Arm', { up: 10 * d });
    p.ears({ out: 20 * k, turn: 26 * c });
    p.blink(k);
  }),
  Stretch: clip('Stretch', 'feel', 5.4, false, (p, t) => {
    // one wing to its last finger, then the other, then both and the back
    const l = hold(t, 0.2, 1.1, 1.6, 2.4), r = hold(t, 1.7, 2.6, 3.0, 3.7), b = hold(t, 3.5, 4.1, 4.5, 5.2);
    cloak(p, { side: -5 * l + 5 * r, turn: 9 * l - 9 * r, left: 18 * l - 18 * r, up: 8 * (l + r) + 16 * b, bow: -16 * b, tilt: 7 * l - 7 * r });
    wingTo(p, 'SPREAD', Math.max(l, b), 'L'); wingTo(p, 'SPREAD', Math.max(r, b), 'R');
    bend(p, 'Arm', { up: -14 * l + 18 * b, twist: -10 * l }, 'L'); bend(p, 'Arm', { up: -14 * r + 18 * b, twist: -10 * r }, 'R');
    p.jaw(20 * b);
    p.ears({ back: 24 * b });
    p.blink(Math.max(0.7 * l, 0.7 * r, b));
  }),
  Threaten: clip('Threaten', 'fight', 2.6, true, (p, t, u) => {
    // up on its feet with its wings held out, bigger than it is; it hisses and shoves
    const s = Math.pow(0.5 + 0.5 * wave(u * 2), 2), b = wave(u);
    crouch(p, { pitch: 50 + 4 * s, y: 0.185 + 0.006 * wave(u * 2), z: -0.03 + 0.03 * s, roll: 3 * b, on: [0, 0, 1, 1], shut: 0.34 });
    bend(p, 'Arm', { up: 26 + 5 * s, back: 12 });
    bend(p, 'Hand', { up: -14 });
    face(p, 5 * b, -4 + 5 * s, 4 * b);
    p.jaw(26 + 14 * s + 1.5 * wave(u * 20));
    p.ears({ back: 34 + 8 * s, out: 6 });
    p.blink(blinks(t, 1.9));
  }),
  Attack: clip('Bite', 'fight', 1.3, false, (p, t) => {
    const w = hold(t, 0, 0.34, 0.4, 0.52), s = hold(t, 0.4, 0.52, 0.62, 1.1), up = hold(t, 0.16, 0.36, 0.6, 0.98);
    crouch(p, { pitch: 23 + 22 * w - 14 * s, y: 0.135 + 0.03 * w - 0.02 * s, z: -0.045 * w + 0.13 * s, on: [1 - up, 1 - up, 1, 1], shut: 1 - 0.38 * up });
    bend(p, 'Arm', { up: 30 * up - 34 * s * up, back: 10 * w - 24 * s * up });
    face(p, 0, 5 * w - 6 * s, 14 * s);
    p.jaw(44 * hold(t, 0.32, 0.47, 0.52, 0.57) + 9 * hold(t, 0.57, 0.62, 0.8, 1.0));
    p.ears({ back: 40 * Math.max(w, s) });
    p.blink(0.35 * s);
  }, { marks: { bite: 0.54 } }),
  Hurt: clip('Hurt', 'fight', 1.1, false, (p, t) => {
    const k = hold(t, 0, 0.09, 0.2, 0.85), r = ring(t - 0.09, 4, 0.7) * smoothstep(0.05, 0.12, t);
    crouch(p, { pitch: 23 + 9 * k, y: 0.135 - 0.03 * k, z: -0.055 * k, roll: 11 * k * (0.6 + 0.4 * r) });
    face(p, 26 * k, 12 * k, 16 * k + 7 * r * k);
    p.jaw(30 * hold(t, 0.03, 0.12, 0.3, 0.6));
    p.ears({ back: 42 * k, out: 10 * k });
    p.blink(hold(t, 0.02, 0.08, 0.4, 0.8));
  }),
  Die: clip('Die', 'fight', 2.6, false, (p, t) => died(p, t), { into: 'Dead' }),
  Dead: clip('Dead', 'rest', 4, true, (p) => died(p, 9)),

  TakeOff: clip('Let go and fly', 'air', 1.75, false, (p, t, _u, a) => {
    // the wings come off it, a swing back and one forward with the first beat, and it lets go, rolls over and is flying
    const off = 0.92, v = t / BEAT, s = keys(t, [[0.12, 0], [0.5, -14], [off, 42], [off + 0.001, 42]]), open = ramp(t, 0.12, 0.62);
    void a;
    if (t < off) {
      hang(p, { swing: s, bow: -10 * ramp(t, 0.5, off) });
      wingTo(p, 'WRAP', 1);
      wingTo(p, 'SPREAD', open);
      face(p, 0, 26 * ramp(t, 0.45, off), 0, 1, true);
    } else {
      const w = smoothstep(off, off + 0.46, t), r = swung(p, 42), f = (t - off) / (1.75 - off), to = V(0, HIGH - 0.025 * Math.sin(TAU * ((1.75 - 0) / BEAT % 1)), 0), pos = r.clone().lerp(to, smoothstep(-0.18, 1, f) * 1.0).add(V(0, 0.1 * Math.sin(Math.PI * f), 0)), k0 = smoothstep(-0.18, 1, 0);
      pos.lerpVectors(r, to, (smoothstep(-0.18, 1, f) - k0) / (1 - k0)).add(V(0, 0.1 * Math.sin(Math.PI * f), 0));
      lay(p, laid(keys(t, [[off, -48], [off + 0.3, -4], [off + 0.55, 16], [1.75, 6]]), 180 * (1 - w)));
      stand(p, pos.x, pos.y, pos.z);
      face(p, 0, lerp(26, 0, w), 180 * (1 - w), 1);
      bough(p, 1 - ramp(t, off + 0.2, off + 0.6));
      for (const q of ['Left', 'Right']) p.turn(q + 'Toes', -48 * (1 - w));
      p.turn('Tail1', -62 * (1 - w)).turn('Tail2', -70 * (1 - w));
      paddle(p, v, w);
    }
    beat(p, v + 0.17, { amp: 52, mid: 8 }, ramp(t, 0.4, 0.75));
    p.ears({ back: 16 * ramp(t, 0.6, 1.0) });
  }, { into: 'Fly', marks: { leave: 0.92 } }),
  Fly: clip('Fly', 'air', BEAT, true, (p, _t, u) => {
    fly(p, { pitch: 7 + 3 * wave(u + 0.1), y: HIGH - 0.025 * wave(u) });
    beat(p, u);
    paddle(p, u);
    p.ears({ back: 16 });
  }, { speed: 3.5 }),
  Glide: clip('Glide', 'air', 5, true, (p, t, u) => {
    const s = wave(u), c = wave(u * 2 + 0.1);
    fly(p, { pitch: 5 + 2 * c, roll: 11 * s, left: 4 * wave(u - 0.12), y: HIGH + 0.02 * c, x: 0.05 * wave(u - 0.25), look: 3 * s });
    bend(p, 'Arm', { up: 9 + 3 * c, twist: 3 * s }); bend(p, 'Hand', { up: 7 + 3 * wave(u * 2 - 0.05) });
    for (const n of ['F3b', 'F4b', 'F5b']) bend(p, n, { up: 7 + 2.5 * wave(u * 6) });
    for (const [side, g] of [['L', 1], ['R', -1]] as const) wingTo(p, 'FOLD', 0.05 + 0.05 * g * s, side);
    paddle(p, u * 2, 0.5);
    p.ears({ back: 14 });
    p.blink(blinks(t, 2.2));
  }, { speed: 3.2 }),
  Flutter: clip('Flutter on the spot', 'air', BEAT * 4, true, (p, t, u) => {
    // stood up in the air, the wings beating to the front and back
    const v = (u * 4) % 1, s = wave(u);
    fly(p, { pitch: 56 + 4 * wave(v), y: HIGH - 0.03 * wave(v) + 0.02 * wave(u), x: 0.045 * s, roll: -5 * wave(u + 0.2), left: 8 * wave(u - 0.1), look: 10 * s, head: 2 });
    beat(p, v, { amp: 58, mid: 2, fold: 0.46, sweep: 6 });
    paddle(p, v, 0.6);
    for (const q of ['Left', 'Right']) p.turn(q + 'Thigh', -22);
    ear(p, 'L', 14 * wave(u * 2), -6); ear(p, 'R', 14 * wave(u * 2 + 0.3), -6);
    p.blink(blinks(t, 0.7));
  }),
  Bank: clip('Turn on a wing tip', 'air', BEAT * 8, false, (p, t, _u, _a) => {
    const v = t / BEAT, k = hold(t, 0.15, 0.7, 1.5, 2.15);
    fly(p, { pitch: 7 + 3 * wave(v + 0.1) + 10 * k, roll: 62 * k, left: 0, y: HIGH - 0.025 * wave(v) + 0.05 * k, x: 0.08 * k, look: 26 * k, tilt: 24 * k });
    beat(p, v, { amp: lerp(50, 36, k), mid: lerp(8, 2, k) });
    wingTo(p, 'FOLD', 0.2 * k, 'R');
    paddle(p, v);
    p.ears({ back: 16 });
  }, { into: 'Fly', speed: 3.5 }),
  Loop: clip('Loop the loop', 'air', BEAT * 7, false, (p, t) => {
    // it gathers speed, pulls up and over, and comes out where it went in
    const T = BEAT * 7, v = t / BEAT, f = clamp((t - 0.38) / (T - 0.75), 0, 1), g = f - (Math.sin(TAU * f) / TAU) * 0.45, q = 360 * g, r = 0.36, dive = hold(t, 0, 0.3, 0.36, 0.6), k = hold(t, 0.3, 0.6, T - 0.55, T - 0.2);
    lay(p, laid(q + 7 * (1 - k) - 14 * dive + 3 * wave(v + 0.1) * (1 - k)));
    stand(p, 0, HIGH - 0.025 * wave(v) - 0.05 * dive + r * (1 - Math.cos(q * D)), r * Math.sin(q * D) * 0.8);
    p.turn('Chest', -8 * k).turn('Neck1', -14 - 6 * k).turn('Head', -21 - 6 * k);
    beat(p, v, { amp: lerp(50, 26, k), mid: lerp(8, 14, k), fold: lerp(0.4, 0.22, k) });
    paddle(p, v, 1 - k);
    p.ears({ back: 16 + 16 * k });
  }, { into: 'Fly', speed: 3.5 }),
  CatchMoth: clip('Catch a moth', 'air', BEAT * 9, false, (p, t) => {
    // it hears it, turns on it, scoops it out of the air with a wing and has it in its mouth
    const T = BEAT * 9, v = t / BEAT, at = 1.55, near = hold(t, 0.9, at, at + 0.1, at + 0.75), k = hold(t, 0.3, 0.9, at + 0.1, at + 0.8), scoop = hold(t, at - 0.3, at - 0.06, at + 0.05, at + 0.35), side = 16 * k * wave(t * 0.75);
    fly(p, { pitch: 7 + 3 * wave(v + 0.1) + 30 * k, roll: -14 * scoop + 0.5 * side, y: HIGH - 0.025 * wave(v) + 0.05 * near, z: 0.13 * near, x: 0.05 * k * wave(t * 0.75), look: side, head: 12 * k });
    beat(p, v, { amp: lerp(50, 60, k), mid: 8 });
    bend(p, 'Arm', { back: -34 * scoop, up: -12 * scoop }, 'L'); bend(p, 'Hand', { up: -34 * scoop }, 'L');
    paddle(p, v, 1 - k);
    const m = mouth(p, 0.012), way = V(0.16 * wave(t * 0.9) - 0.05, HIGH + 0.2 + 0.07 * wave(t * 1.7), 0.62 + 0.06 * wave(t * 2.3)).lerp(m, smoothstep(at - 0.34, at, t));
    prop(p, 'Moth', way, 1.8 * hold(t, 0, 0.3, at + 0.02, at + 0.07), turnOf(Y, 200 + 60 * wave(t * 1.1)).multiply(turnOf(X, -20)).multiply(turnOf(Z, 26 * wave(t * 9))));
    p.jaw(32 * hold(t, at - 0.24, at - 0.06, at - 0.02, at + 0.04) + 15 * hold(t, at + 0.12, at + 0.2, T - 0.4, T - 0.1) * (0.5 + 0.5 * wave(t * 5)));
    p.ears({ back: 16 - 26 * k });
    p.blink(0.4 * scoop);
  }, { into: 'Fly', speed: 3, marks: { bite: 1.55 } }),
  Land: clip('Land on the branch', 'air', 2.6, false, (p, t) => {
    // it brakes, turns over under the branch and throws its feet up at it; then it swings out and puts its wings on
    const grab = 0.95, v = t / BEAT, from = 58, s = from * ring(t - grab, 1.25, 1.7), w = smoothstep(0.42, grab - 0.02, t), shut = ramp(t, 1.35, 2.35);
    if (t < grab) {
      const b = V(0, HIGH - 0.025 * wave(v), 0), k = smoothstep(0.2, grab, t);
      lay(p, laid(keys(t, [[0, 7], [0.4, 30], [grab, -90 + from]]), 180 * w));
      const q = b.lerp(swung(p, from), k);
      stand(p, q.x, q.y, q.z);
      face(p, 0, 8 * k, 180 * w, 1);
      bough(p, ramp(t, 0.1, 0.5));
      for (const [q2, g] of [['Left', 1], ['Right', -1]] as const) { foot(p, q2, V(-g * 0.042, GEO.get(p.skel)!.perch - 0.004, -0.012), turnOf(X, -from * 0.4).multiply(laid(-90, 180)), V(-g * 0.5, 0, -1), smoothstep(grab - 0.22, grab, t)); p.turn(q2 + 'Toes', -48 * w); }
      p.turn('Tail1', -62 * w).turn('Tail2', -70 * w);
    } else {
      hang(p, { swing: s });
      wingTo(p, 'WRAP', shut);
      face(p, 0, lerp(8 * (1 - shut), 0, shut), 0, 1, true);
    }
    beat(p, v, { amp: 56 }, 1 - ramp(t, grab - 0.1, grab + 0.4));
    if (t > grab) bend(p, 'Arm', { up: 20 * hold(t, grab, grab + 0.25, 1.4, 2.0) });
    p.ears({ back: 16 * (1 - ramp(t, 1.2, 1.8)) });
    p.blink(blinks(t, 1.1, 2.3));
  }, { into: 'Idle', marks: { land: 0.95 } }),
  TouchDown: clip('Land on the ground', 'air', 1.7, false, (p, t) => {
    const v = t / BEAT, on = 1.0, k = ramp(t, on - 0.32, on - 0.04), y = keys(t, [[0, HIGH], [0.35, 0.8], [0.8, 0.4], [on, 0.185], [on + 0.12, 0.125], [on + 0.4, 0.135]]), up = hold(t, 0.1, 0.55, 0.85, on + 0.12), shut = ramp(t, on, on + 0.45);
    crouch(p, { y: y - 0.02 * wave(v) * (1 - k), pitch: lerp(7, 23, ramp(t, 0.6, on)) + 36 * up, on: [shut, shut, k, k], shut, feet: [sole(1, 0.118, -0.165, 0.013 + Math.max(0, y - 0.2) * 0.9), sole(-1, 0.118, -0.165, 0.013 + Math.max(0, y - 0.2) * 0.9)] });
    face(p, 0, 4 * k - 10 * up);
    beat(p, v, { amp: 58, sweep: 4 }, 1 - ramp(t, on - 0.1, on + 0.2));
    paddle(p, v, 1 - k);
    p.ears({ back: 14 * (1 - k) });
    p.blink(blinks(t, on + 0.05));
  }, { into: 'Stand', marks: { land: 1.0 } }),
  Launch: clip('Fly up from the ground', 'air', 1.5, false, (p, t) => {
    // it presses itself up off its wrists, and the first beat begins over its head
    const off = 0.42, v = (t - 1.5) / BEAT, c = hold(t, 0, 0.28, 0.33, off), up = ramp(t, off - 0.06, off + 0.12), y = keys(t, [[0, 0.135], [0.3, 0.1], [off, 0.17], [off + 0.2, 0.45], [1.1, 0.88], [1.5, HIGH]]);
    crouch(p, { y: y - 0.025 * wave(v) * ramp(t, 0.9, 1.4), pitch: keys(t, [[0, 23], [0.3, 13], [off, 40], [0.8, 48], [1.5, 7]]), on: [1 - up, 1 - up, 1 - ramp(t, off + 0.1, off + 0.4), 1 - ramp(t, off + 0.1, off + 0.4)], feet: [sole(1, 0.11, -0.165, 0.013 + Math.max(0, y - 0.2)), sole(-1, 0.11, -0.165, 0.013 + Math.max(0, y - 0.2))], shut: 1 - ramp(t, off - 0.04, off + 0.2) });
    beat(p, v, { amp: lerp(62, 50, ramp(t, 1, 1.5)) }, up);
    face(p, 0, 4 - 8 * c + 10 * hold(t, off, 0.6, 0.8, 1.3));
    paddle(p, v, ramp(t, 0.8, 1.4));
    p.ears({ back: lerp(-8 * c, 16, up) });
  }, { into: 'Fly', marks: { leave: 0.42 } }),

  Unwrap: clip('Open its cloak', 'tricks', 4.4, false, (p, t) => {
    // slowly, a finger at a time, and all of it held out; then it is thrown shut
    const k = keys(t, [[0.2, 0], [0.8, 0.16], [1.7, 1], [2.9, 1], [3.15, 1.0], [3.6, 0]]), f = hold(t, 1.7, 1.9, 2.7, 3.0), h = wave(t * 1.4) * f;
    cloak(p, { swing: 5 * k, bow: -9 * k, up: 10 * k, left: 14 * hold(t, 2.0, 2.2, 2.6, 2.9), tilt: 6 * k, open: k * 0.97 });
    bend(p, 'Arm', { up: 14 * k + 5 * h, twist: -6 * k }); bend(p, 'Hand', { up: 8 * k + 7 * h });
    for (const n of ['F3b', 'F4b', 'F5b']) bend(p, n, { up: 8 * k + 6 * wave(t * 1.4 - 0.15) * f });
    p.jaw(12 * hold(t, 1.8, 2.0, 2.6, 2.9));
    p.ears({ back: -8 * k, turn: 6 * h });
    p.blink(blinks(t, 0.6, 3.6) + 0.3 * hold(t, 2.0, 2.2, 2.6, 2.8));
  }),
  GroomWing: clip('Wash a wing', 'tricks', 6, false, (p, t) => {
    // the left wing drawn across its face, licked along the bone, and a wipe over the ear with the wrist
    const k = hold(t, 0.2, 1.0, 3.6, 4.2), l = k * (0.5 + 0.5 * wave(t * 2.4)), slide = ramp(t, 1.1, 3.5), w = hold(t, 4.0, 4.4, 5.2, 5.7), wipe = wave(t * 1.9) * w;
    cloak(p, { swing: 4 * k, left: 14 * k + 12 * w, up: 4 * k - 14 * w + 6 * l, tilt: 12 * k - 10 * w, bow: 14 * k, open: 0.05 * k });
    wingTo(p, 'SPREAD', 0.22 * k, 'L', FINGERS);
    const m = mouth(p, 0.03);
    wrist(p, 'Left', m.clone().add(V(lerp(-0.035, 0.05, slide), lerp(0.03, 0.09, slide), 0.012 + 0.008 * l)), 0.96 * k, V(1, 0.5, 0.2));
    const e = point(p, 'Head', GEO.get(p.skel)!.h(0.075, 0.09 + 0.035 * wipe, 0.075));
    wrist(p, 'Left', e.add(V(0.02, 0.0, 0.02)), 0.96 * w, V(1, 0.7, 0));
    p.jaw(11 * l);
    p.turn('Tongue', -6 * l);
    p.scales.set('Tongue', [1, 1, 1 + 0.6 * l]);
    ear(p, 'L', 0, 26 * w + 12 * wipe, 14 * w);
    p.blink(Math.max(0.55 * k, w));
  }),
  Fan: clip('Fan itself', 'tricks', 3.6, true, (p, t, u) => {
    // too warm: one wing let down and waved, the other kept on
    const s = wave(u * 4), c = wave(u * 4 - 0.14);
    cloak(p, { side: -3, turn: 6 + 2 * s, left: 16, up: 7, tilt: 7, bow: -4 });
    wingTo(p, 'SPREAD', 0.8, 'L');
    bend(p, 'Arm', { up: -26 + 18 * s, twist: -8 }, 'L'); bend(p, 'Hand', { up: 12 * c }, 'L');
    for (const n of ['F3b', 'F4b', 'F5b']) bend(p, n, { up: 12 * wave(u * 4 - 0.26) }, 'L');
    p.jaw(9 + 3 * wave(u * 8));
    p.turn('Tongue', 5);
    ear(p, 'L', 6 * s); ear(p, 'R', 4 * s);
    p.blink(0.35 + blinks(t, 1.9));
  }),
  CrawlUp: clip('Climb a wall', 'tricks', 'stalk', true, (p, _t, u, a) => {
    // straight up, hand over hand, by the thumbs and the toes; the wall is before it
    const g = a.gaits.stalk, st = 0.2, at = (b: number, lift: number) => pace(u, b, g.down, st, lift), [hl, fl, hr, fr] = [at(0, 0.035), at(0.25, 0.05), at(0.5, 0.035), at(0.75, 0.05)], w = wave(u - 0.36), wall = 0.075, y0 = 0.36;
    lay(p, laid(82 + 3 * wave(2 * u), 7 * w, 0));
    stand(p, 0.012 * w, y0, -0.035);
    wingTo(p, 'FOLD', 1);
    for (const [s, side, f, h] of [[1, 'Left', fl, hl], [-1, 'Right', fr, hr]] as const) {
      wrist(p, side, V(s * 0.16, y0 + 0.17 + f.z, wall - f.y), 1, V(s * 1, -0.4, -0.7));
      p.turn(side + 'Thumb', 30);
      foot(p, side, V(s * 0.12, y0 - 0.245 + h.z, wall - h.y * 0.7), laid(80, 0, 0), V(s * 1, 0.3, -0.5));
    }
    face(p, 12 * w, 46 + 4 * wave(2 * u), 5 * w);
    ear(p, 'L', 8 * w); ear(p, 'R', 8 * w);
  }),
};
/** It goes down on its back with its wings let go, and one of them settles last. */
function died(p: APose, t: number): void {
  const s = hold(t, 0.05, 0.3, 0.4, 0.7), r = ramp(t, 0.4, 1.15), l = ramp(t, 0.55, 0.9), f = ramp(t, 1.0, 1.7), d = 1 - r, e = ring(t - 1.15, 2.6, 0.7) * smoothstep(1.1, 1.2, t);
  crouch(p, { y: keys(t, [[0, 0.135], [0.35, 0.18], [0.5, 0.232], [0.65, 0.252], [0.85, 0.2], [1.12, 0.108], [1.3, 0.104]]) + 0.004 * e, pitch: lerp(23 + 18 * s, 2, r), roll: 176 * r, x: 0.05 * r, on: [clamp(1 - 3 * r, 0, 1), clamp(1 - 2 * r, 0, 1), 1 - ramp(t, 0.6, 0.9), 1 - ramp(t, 0.7, 1.05)], feet: [sole(1, 0.118, -0.165, 0.013 + 0.12 * ramp(t, 0.45, 0.8)), sole(-1, 0.118, -0.165, 0.013 + 0.14 * ramp(t, 0.42, 0.75))], shut: lerp(1, 0.36, r) });
  bend(p, 'Arm', { up: lerp(0, 10, f) - 26 * hold(t, 0.5, 0.8, 1.0, 1.5) + 3 * e, back: 16 * r }, 'L');
  bend(p, 'Arm', { up: lerp(0, 10, ramp(t, 1.2, 2.1)) - 40 * hold(t, 0.5, 0.8, 1.2, 2.0), back: 6 * r }, 'R');
  for (const [q, g] of [['Left', 1], ['Right', -1]] as const) p.turn(q + 'Thigh', -34 * l, 0, 6 * g * l).turn(q + 'Shin', 40 * l).turn(q + 'Toes', -46 * l);
  p.turn('Neck1', 12 * r, 10 * r).turn('Head', 24 * r, 30 * r, 0);
  if (d > 0) face(p, 0, 4 + 14 * s, 0, d);
  p.jaw(22 * s + 9 * ramp(t, 1.0, 1.5));
  p.turn('Tongue', 6 * r);
  p.ears({ back: 26 * s + 20 * r, out: 10 * r });
  p.blink(Math.max(ramp(t, 0.9, 1.6), 0.5 * s));
}
// (where no branch is wanted, it is not there: it lies outside the body as soon as that moves)
const held = (c: AnimalClip): AnimalClip => { const fn = c.fn; c.fn = (p, t, u, a) => { bough(p, 0); p.through = true; fn(p, t, u, a); trail(p); }; return c; };
Object.values(BAT).forEach(held);
registerPlan('bat', BAT);
/** Voices of their own. The big fruit bats have no sonar worth the name and quarrel instead; the rest shout at things and listen. */
const BICKER = call('Bicker', 4.2, [0.5, 0.72, 0.9, 1.5, 1.66, 1.82, 1.98, 2.75, 3.05], 0.24, { open: 30, push: 1.5, wings: 0.34, shiver: 5 }), HISS = call('Hiss', 3.0, [0.45, 1.5], 0.95, { open: 40, push: 1.7, wings: 0.16, shiver: 2.5 }), NOSE = call('Hoot through its nose', 3.8, [0.5, 1.15, 1.8, 2.45], 0.5, { nose: true, push: 0.6 });
const PURR = call('Purr and chirp', 3.4, [0.5, 1.7, 1.9], 0.2, { open: 16, push: 0.5, shiver: 3 }), WHISPER = call('Whisper', 3.8, [0.6, 1.0, 1.4, 1.8, 2.2, 2.6], 0.13, { open: 12, push: 0.35 }), CRY = call('Cry for its mother', 3.6, [0.4, 1.15, 1.9, 2.5], 0.6, { open: 38, push: 1.3, wings: 0.22, shiver: 9 });
[BICKER, HISS, NOSE, PURR, WHISPER, CRY].forEach(held);

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------------------
/** The brow band a hat stands on, and the strap that keeps it there upside down: from beside the band down before the ears and under the chin. */
function chin(k: Kit, channel: string, wide: number, thick: number, low = 0.018): Edge[] {
  const { h } = noted<Geo>(k.traits), a = k.crown(), half = [v3([a.r * 0.96, a.at.y - 0.002, a.at.z]), v3(h(0.075, 0.085, 0.043)), v3(h(0.09, 0.045, 0.034)), v3(h(0.062, 0.0, 0.026)), v3(h(0, -0.03, low))], pts = [...half, ...half.slice(0, 4).reverse().map((p) => p.clone().setX(-p.x))];
  const line = along(k, pts, 0.0015, 40), head = k.on('Head');
  line.forEach((e) => { e.skin = head; });
  tape(k, channel, line, wide, thick);
  k.press(line.map((e) => e.p), Math.max(0.016, wide * 2), { nor: line.map((e) => e.n), band: true });
  return line;
}
/** A place beside the eye, by the angle round it: `R` in radii of the eye, `l` out from its front. */
function rounds(k: Kit): { r: number; at: (s: 1 | -1, a: number, R?: number, l?: number) => Vector3; way: (s: 1 | -1) => Vector3 } {
  const { eye, hs } = noted<Geo>(k.traits), r = 0.0205 * hs * k.b('eyes'), way = (s: 1 | -1) => V(0.58 * s, 0.12, 0.8).normalize();
  return { r, way, at: (s, a, R = 1, l = 0) => { const z = way(s), x = Y.clone().cross(z).normalize().multiplyScalar(s), y = Y.clone().addScaledVector(z, -z.y).normalize(); return V(eye[0] * s, eye[1], eye[2]).addScaledVector(z, r * 0.92 + l).addScaledVector(x, Math.cos(a) * r * R).addScaledVector(y, Math.sin(a) * r * R); } };
}
/** A strap from beside the eyes round the back of the head, under the ears. */
function round(k: Kit, channel: string, from: (s: 1 | -1) => Vector3, wide: number, thick: number): Edge[] {
  const { h } = noted<Geo>(k.traits), side = (s: number) => [v3(h(0.084 * s, 0.062, 0.04)), v3(h(0.088 * s, 0.05, 0.0)), v3(h(0.05 * s, 0.046, -0.055))], a = from(1), b = from(-1), line = along(k, [a, ...side(1), v3(h(0, 0.046, -0.07)), ...side(-1).reverse(), b], 0.002, 46), head = k.on('Head'), n = line.length - 1;
  line.forEach((e, i) => { e.skin = head; const t = Math.min(i, n - i); if (t < 4) e.p.lerp(i < n / 2 ? a : b, 1 - t / 4); });
  tape(k, channel, line, wide, thick);
  const pts = line.map((e) => e.p);
  k.press(pts, wide * 1.7, { nor: line.map((e) => e.n), band: true });
  return line;
}
/** The breast's own lines for clothes: how far a place is from the arm, from the neck and before the hips, in the trunk's own measure. */
function cut(k: Kit): { q: (p: Vector3) => Vector3; arm: (p: Vector3) => number; line: (from: number, to: number, off: number, x?: number) => Edge[] } {
  const g = noted<Geo>(k.traits), sh = g.inv(v3(k.j('LeftArm')));
  return { q: g.inv, arm: (p) => { const q = g.inv(p); return Math.hypot((q.y - sh.y) * 1.0, q.z - sh.z + 0.012) - 0.047 + 0.55 * Math.max(0, 0.056 * g.size - Math.abs(q.x)); }, line: (from, to, off, x = 0) => Array.from({ length: 29 }, (_, i) => { const a = lerp(from, to, i / 28), o = v3(g.R(x, 0, a)), d = v3(g.R(x, -1, a)).sub(o), p = k.flesh.hit(o, d, 0.5, true) ?? o, n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return { p: p.clone().addScaledVector(n, off), n, skin: k.trunkAt(p) }; }) };
}
/** The fur that grows before a line across the trunk (`a` along it) and hangs over it, cut short there: half under a hem it would come out through the cloth. */
function trim(k: Kit, a: number): void {
  if (!k.fur) return;
  const { inv } = noted<Geo>(k.traits), p = new Vector3();
  for (const t of k.tags) {
    const s = t.on === 'lock' && t.at && k.fur.sinks.get(t.sink);
    if (!s) continue;
    const root = inv(t.at!).z;
    if (root < a) continue;
    let least = root;
    for (let i = t.from; i < t.to; i++) least = Math.min(least, inv(p.fromArray(s.pos, i * 3)).z);
    if (least >= a) continue;
    const f = Math.max(0.12, (root - a) / (root - least));
    for (let i = t.from; i < t.to; i++) p.fromArray(s.pos, i * 3).sub(t.at!).multiplyScalar(f).add(t.at!).toArray(s.pos, i * 3);
  }
}
const ringOf = (n: number, f: (a: number, i: number) => Vector3): Vector3[] => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i));

const WEAR: WearDef[] = [
  {
    id: 'bat-tophat', label: 'Top hat', about: 'It stays on upside down. That is what the ribbon is for, and the only thing anybody asks.', slot: 'head',
    channels: { silk: { kind: 'cloth', color: '#2b2733' }, band: { kind: 'cloth', color: '#a3283a' }, lining: { kind: 'cloth', color: '#7c6a86' }, pin: { kind: 'metal', color: '#e0b64a' } },
    build(k) {
      const a = k.crown(), s = k.on('Head'), r = a.r * 1.0, hh = r * 2.1 + a.dome, m = a.m.clone().multiply(new Matrix4().makeRotationZ(-5 * D)), side = (p: Vector3) => { const q = Math.hypot(p.x, p.z); if (q > r * 1.15) { const f = (q - r) / (r * 0.75); p.x *= 1 - 0.2 * f; p.y += r * 0.42 * f * (p.x / q) ** 2 - r * 0.1 * f * (p.z / q) ** 2; } };
      turned(k, 'silk', [[r * 0.98, r * 0.1], [r * 1.75, r * 0.06], [r * 1.82, r * 0.12], [r * 1.75, r * 0.2], [r * 1.1, r * 0.22], [r * 0.99, r * 0.34], [r * 0.95, r * 0.9], [r * 1.02, r * 1.5], [r * 1.14, hh], [r * 1.09, hh + r * 0.09], [r * 0.6, hh + r * 0.05], [0.0002, hh + r * 0.04]], m, s, 34, side);
      turned(k, 'lining', [[0.0002, r * 0.3], [r * 0.9, r * 0.12], [r * 0.99, r * 0.09]].reverse() as [number, number][], m, s, 20);
      turned(k, 'band', [[r * 1.0, r * 0.26], [r * 1.05, r * 0.3], [r * 1.02, r * 0.72], [r * 0.95, r * 0.76]], m, s, 34);
      sweep(k.sink('silk'), ringOf(44, (q) => { const p = V(Math.sin(q) * r * 1.8, r * 0.13, Math.cos(q) * r * 1.8); side(p); return p.applyMatrix4(m); }), r * 0.075, s, { closed: true, cols: 7 });
      bow(k, 'band', V(r * 1.03, r * 0.5, r * 0.14).applyMatrix4(m), V(1, 0, 0.12).transformDirection(m), r * 0.62, s, { ends: 0.7, up: V(0, 1, 0).transformDirection(m) });
      k.bead('pin', V(r * 1.15, r * 0.5, r * 0.16).applyMatrix4(m), r * 0.13, s, { rows: 6, cols: 9 });
      k.cap(a.at, r * 1.8);
      chin(k, 'band', r * 0.1, 0.0022);
    },
  },
  {
    id: 'bat-witchhat', label: 'Witch\'s hat', about: 'She has a cat for the broom. The bat came with the attic.', slot: 'head',
    channels: { felt: { kind: 'cloth', color: '#3a2c4d' }, band: { kind: 'leather', color: '#e08a2c' }, buckle: { kind: 'metal', color: '#e8c55a' }, patch: { kind: 'check', color: '#6f9440' }, thread: { kind: 'cloth', color: '#f0dfb0', ink: false } },
    build(k) {
      const a = k.crown(), s = k.on('Head'), r = a.r, hh = r * 3.9, m = a.m, bend2 = (p: Vector3) => { const f = clamp((p.y - r * 0.5) / hh, 0, 1); p.x += r * 1.0 * f * f + r * 0.07 * Math.sin(f * 17); p.z -= r * 1.5 * f * f; p.y -= r * 1.5 * f * f * f; }, brim = (p: Vector3) => { const q = Math.hypot(p.x, p.z); if (q > r * 1.1) { const f = (q - r) / r; p.y += r * 0.5 * f * (p.x / q) ** 2 + r * 0.09 * f * Math.sin(3 * Math.atan2(p.x, p.z) + 0.6) - r * 0.14 * f; p.x *= 1 - 0.2 * f; } };
      turned(k, 'felt', [[r * 0.98, r * 0.1], [r * 1.95, r * 0.09], [r * 2.02, r * 0.15], [r * 1.95, r * 0.21], [r * 1.12, r * 0.25], [r * 1.0, r * 0.4]], m, s, 36, brim);
      turned(k, 'felt', [[r * 1.0, r * 0.3], [r * 0.98, r * 0.8], [r * 0.9, r * 1.15], [r * 0.78, r * 1.45], [r * 0.74, r * 1.62], [r * 0.6, r * 2.05], [r * 0.45, r * 2.5], [r * 0.4, r * 2.68], [r * 0.26, r * 3.2], [r * 0.12, r * 3.7], [0.0002, hh]], m, s, 24, bend2);
      turned(k, 'felt', [[0.0002, r * 0.32], [r * 0.9, r * 0.13], [r * 0.99, r * 0.1]].reverse() as [number, number][], m, s, 20);
      sweep(k.sink('felt'), ringOf(48, (q) => { const p = V(Math.sin(q) * r * 1.98, r * 0.15, Math.cos(q) * r * 1.98); brim(p); return p.applyMatrix4(m); }), r * 0.07, s, { closed: true, cols: 7 });
      turned(k, 'band', [[r * 1.0, r * 0.32], [r * 1.07, r * 0.36], [r * 1.05, r * 0.8], [r * 0.96, r * 0.85]], m, s, 30, bend2);
      const at = V(0, r * 0.58, r * 1.09).applyMatrix4(m), n = V(0, 0.05, 1).transformDirection(m);
      buckle(k, 'buckle', { p: at, n }, r * 0.72, V(1, 0, 0), s);
      k.cord('buckle', [at.clone().add(V(-r * 0.32, 0, r * 0.02)), at.clone().add(V(0, 0, r * 0.06)), at.clone().add(V(r * 0.1, 0, r * 0.04))], r * 0.06, s, { cols: 6 });
      // a patch, sewn on by somebody in a hurry
      const on = (u: number, v: number, l: number) => { const q = 2.5 + u * 0.42, y = r * (1.35 + 0.36 * v), R = lerp(r * 0.93, r * 0.6, clamp((y - r * 1.1) / (r * 0.95), 0, 1)) + l, p = V(Math.sin(q) * R, y, Math.cos(q) * R); bend2(p); return p.applyMatrix4(m); }, out = V(Math.sin(2.5), 0.3, Math.cos(2.5)).transformDirection(m);
      sheet(k.sink('patch'), 5, 5, (u, v, o) => { o.copy(on(u * 2 - 1, v * 2 - 1, r * 0.05)); }, () => s, out);
      for (let i = 0; i < 12; i++) { const e = i % 3, side = Math.floor(i / 3), t = (e - 1) * 0.62, [u, v, du, dv] = [[t, 1, 0, 0.3], [1, t, 0.3, 0], [t, -1, 0, -0.3], [-1, t, -0.3, 0]][side]; k.cord('thread', [on(u - du * 0.6, v - dv * 0.6, r * 0.07), on(u, v, r * 0.1), on(u + du * 0.6, v + dv * 0.6, r * 0.05)], r * 0.028, s, { cols: 4 }); }
      k.cap(a.at, r * 1.9);
      chin(k, 'band', r * 0.075, 0.002);
    },
  },
  {
    id: 'bat-watchcap', label: 'Night watchman\'s cap', about: 'Ten o\'clock and all is well. It says so every quarter of an hour, too high for anybody to hear.', slot: 'head',
    channels: { cloth: { kind: 'cloth', color: '#2c4566' }, visor: { kind: 'leather', color: '#23201f' }, braid: { kind: 'cloth', color: '#d9b24c' }, badge: { kind: 'metal', color: '#efd27a' } },
    build(k) {
      const a = k.crown(), s = k.on('Head'), r = a.r * 1.02, m = a.m, tip = (p: Vector3) => { const f = smoothstep(r * 0.45, r * 1.5, p.y); p.y += f * (p.z * 0.26 + r * 0.05); p.z += f * r * 0.12; p.x *= 1 - 0.1 * f; };
      turned(k, 'cloth', [[r * 0.98, r * 0.06], [r * 1.05, r * 0.1], [r * 1.05, r * 0.62], [r * 1.12, r * 0.74], [r * 1.42, r * 1.12], [r * 1.46, r * 1.2], [r * 1.38, r * 1.3], [r * 0.8, r * 1.38 + a.dome * 0.3], [0.0002, r * 1.4 + a.dome * 0.3]], m, s, 34, tip);
      sweep(k.sink('braid'), ringOf(44, (q) => { const p = V(Math.sin(q) * r * 1.45, r * 1.2, Math.cos(q) * r * 1.45); tip(p); return p.applyMatrix4(m); }), r * 0.05, s, { closed: true, cols: 6 });
      turned(k, 'braid', [[r * 1.04, r * 0.26], [r * 1.09, r * 0.28], [r * 1.09, r * 0.5], [r * 1.04, r * 0.52]], m, s, 34);
      // the visor: a stiff half moon that dips over the brows
      const V2 = (u: number, v: number, l: number) => { const q = (u - 0.5) * 2 * 1.15, R = r * (1.0 + 0.72 * v * Math.pow(Math.cos(q * 1.18), 0.6)); return V(Math.sin(q) * R, r * (0.2 - 0.34 * v * Math.pow(Math.max(0, Math.cos(q * 1.18)), 0.6)) + l, Math.cos(q) * R).applyMatrix4(m); };
      for (const f of [1, -1]) sheet(k.sink('visor'), 5, 18, (u, v, o) => { o.copy(V2(u, v, f * r * 0.035)); }, () => s, V(0, f, 0.2 * f));
      sweep(k.sink('visor'), Array.from({ length: 23 }, (_, i) => V2(i / 22, 1, 0)), r * 0.055, s, { cols: 6, caps: true });
      k.cord('braid', Array.from({ length: 9 }, (_, i) => { const q = (i / 8 - 0.5) * 2.3; return V(Math.sin(q) * r * 1.12, r * (0.3 - 0.07 * Math.cos(q)), Math.cos(q) * r * 1.12).applyMatrix4(m); }), r * 0.055, s, { cols: 6 });
      k.sides((g) => k.bead('badge', V(Math.sin(1.15) * r * 1.13 * g, r * 0.3, Math.cos(1.15) * r * 1.13).applyMatrix4(m), r * 0.1, s, { rows: 6, cols: 8 }));
      // a moon on it, for the trade
      const c = V(0, r * 0.94, r * 1.36), moon = (u: number, v: number, l: number) => { const q = 0.6 + u * (TAU - 1.2), R = r * 0.3, e = lerp(-1, 1, v) * r * 0.115 * Math.pow(Math.sin(Math.PI * u), 0.8); return V(c.x + Math.cos(q) * (R * 0.8 + e), c.y + Math.sin(q) * (R * 0.8 + e), c.z + l + 0.4 * (Math.sin(q) * R * 0.8)).applyMatrix4(m); };
      for (const f of [1, -1]) sheet(k.sink('badge'), 3, 20, (u, v, o) => { o.copy(moon(u, v, f * r * 0.05 + r * 0.05 * Math.sin(Math.PI * v))); }, () => s, V(0, 0, f));
      k.cap();
      chin(k, 'visor', r * 0.075, 0.002);
    },
  },
  {
    id: 'bat-helmet', label: 'Caver\'s helmet', about: 'The lamp is for the visitors.', slot: 'head',
    channels: { shell: { kind: 'plastic', color: '#e3a32a' }, rim: { kind: 'rubber', color: '#3b3a3c' }, strap: { kind: 'leather', color: '#4a3a2e' }, metal: { kind: 'metal', color: '#c9cdd0' }, light: { kind: 'glow', color: '#fff0a8' } },
    build(k) {
      const a = k.crown(), s = k.on('Head'), r = a.r * 1.12, m = a.m, top = Math.max(r * 1.15, a.dome + r * 0.55);
      turned(k, 'shell', [[r * 0.98, r * 0.02], [r * 1.34, r * 0.04], [r * 1.36, r * 0.1], [r * 1.12, r * 0.17], [r * 1.06, r * 0.3], [r * 0.98, top * 0.55], [r * 0.74, top * 0.84], [r * 0.4, top * 0.97], [0.0002, top]], m, s, 32, (p) => { const q = Math.hypot(p.x, p.z); if (q > r * 1.12) { p.x *= 0.9; p.z *= p.z > 0 ? 1.1 : 1; } });
      // three ribs over it, and the edge
      for (const x of [-0.42, 0, 0.42]) k.cord('shell', Array.from({ length: 9 }, (_, i) => { const q = lerp(-1.3, 1.3, i / 8), c = Math.sqrt(1 - x * x); return V(x * r, r * 0.12 + (top - r * 0.12) * Math.cos(q) * (1 - 0.28 * x * x) + r * 0.025, Math.sin(q) * r * 1.02 * c).applyMatrix4(m); }), [r * 0.1, r * 0.055], s, { cols: 7 });
      sweep(k.sink('rim'), ringOf(44, (q) => V(Math.sin(q) * r * 1.36 * 0.9, r * 0.06, Math.cos(q) * r * 1.36 * (Math.cos(q) > 0 ? 1.1 : 1)).applyMatrix4(m)), r * 0.06, s, { closed: true, cols: 6 });
      turned(k, 'strap', [[r * 1.03, r * 0.24], [r * 1.1, r * 0.26], [r * 1.09, r * 0.44], [r * 1.0, r * 0.46]], m, s, 32);
      // the lamp: a can on a bracket, a ring round the glass, a switch, the flex to its battery behind
      const l = m.clone().multiply(new Matrix4().makeTranslation(0, r * 0.4, r * 0.98)).multiply(new Matrix4().makeRotationX(84 * D)).multiply(new Matrix4().makeScale(0.86, 0.86, 0.86));
      turned(k, 'metal', [[r * 0.24, -r * 0.1], [r * 0.3, 0], [r * 0.34, r * 0.3], [r * 0.46, r * 0.42], [r * 0.48, r * 0.56], [r * 0.4, r * 0.58], [r * 0.38, r * 0.46]], l, s, 22);
      turned(k, 'light', [[r * 0.4, r * 0.47], [r * 0.3, r * 0.56], [r * 0.14, r * 0.61], [0.0002, r * 0.62]], l, s, 18);
      k.cord('metal', [V(0, r * 0.12, -r * 0.3).applyMatrix4(l), V(0, r * 0.14, -r * 0.42).applyMatrix4(l), V(0, r * 0.2, -r * 0.46).applyMatrix4(l)], r * 0.05, s, { cols: 5 });
      k.cord('rim', [V(r * 0.26, r * 0.5, r * 1.04), V(r * 0.8, r * 0.52, r * 0.7), V(r * 1.03, r * 0.5, 0), V(r * 0.74, r * 0.48, -r * 0.82), V(r * 0.2, r * 0.44, -r * 1.08)].map((p) => p.applyMatrix4(m)), r * 0.045, s, { cols: 6 });
      const b = V(0, r * 0.38, -r * 1.16);
      sheet(k.sink('rim'), 8, 20, (u, v, o) => { const q = u * TAU, w = Math.sin(Math.PI * clamp(v, 0.02, 0.98)) ** 0.35, y = Math.cos(Math.PI * v); o.set(b.x + Math.sign(Math.cos(q)) * Math.pow(Math.abs(Math.cos(q)), 0.5) * r * 0.36 * w, b.y + y * r * 0.2, b.z + Math.sign(Math.sin(q)) * Math.pow(Math.abs(Math.sin(q)), 0.5) * r * 0.17 * w).applyMatrix4(m); }, () => s, (p) => p.clone().sub(b.clone().applyMatrix4(m)), true);
      k.cap(a.at, r * 1.4);
      const line = chin(k, 'strap', r * 0.1, 0.0026), e = line[31];
      buckle(k, 'metal', { p: e.p.clone().addScaledVector(e.n, 0.004), n: e.n }, r * 0.34, line[32].p.clone().sub(line[30].p), s);
    },
  },
  {
    id: 'bat-headphones', label: 'Headphones', about: 'To hear less. You try it, with ears like that.', slot: 'head',
    channels: { band: { kind: 'plastic', color: '#e8e2d6' }, pad: { kind: 'leather', color: '#3c3a44' }, cup: { kind: 'plastic', color: '#d1495b' }, metal: { kind: 'metal', color: '#c4c8cc' } },
    build(k) {
      const { h, hs } = noted<Geo>(k.traits), s = k.on('Head'), z = 0.046, at = k.flesh.onto(h(0.09, 0.062, z)), n = at.n.clone().setY(at.n.y * 0.3).normalize(), R = 0.031 * hs, top = k.flesh.hit(h(0, 0.08, z), [0, 1, 0.12], 0.3) ?? v3(h(0, 0.13, z));
      k.sides((g) => {
        const m = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(Y, V(n.x * g, n.y, n.z))).setPosition(V(at.p.x * g, at.p.y, at.p.z));
        turned(k, 'pad', [[R * 0.4, -R * 0.12], [R * 0.95, -R * 0.1], [R * 1.12, R * 0.12], [R * 1.08, R * 0.38], [R * 0.9, R * 0.46]], m, s, 24);
        turned(k, 'cup', [[R * 0.98, R * 0.38], [R * 1.0, R * 0.62], [R * 0.86, R * 0.82], [R * 0.5, R * 0.86], [R * 0.46, R * 0.78], [0.0002, R * 0.8]], m, s, 24);
        turned(k, 'metal', [[R * 0.3, R * 0.78], [R * 0.28, R * 0.92], [0.0002, R * 0.95]], m, s, 14);
        // the fork that holds the cup
        k.cord('metal', [V(at.p.x * g, at.p.y, at.p.z).addScaledVector(V(n.x * g, n.y, n.z), R * 0.62).add(V(0, R * 0.98, 0)), v3(h(0.094 * g, 0.108, z - 0.004)), v3(h(0.082 * g, 0.127, z - 0.004))], 0.0042 * hs, s, { cols: 6 });
      });
      // the band over the crown, before the ears: hard outside, padded inside
      const arch = (l: number) => Array.from({ length: 21 }, (_, i) => { const q = lerp(-1.28, 1.28, i / 20); return V(Math.sin(q) * (0.087 * hs + l), lerp(h(0, 0.1, 0)[1], top.y + 0.007 * hs + l, Math.pow(Math.max(0, Math.cos(q)), 0.75)), h(0, 0, z - 0.004)[2]); });
      sweep(k.sink('band'), arch(0.0035 * hs), () => [0.0125 * hs, 0.0034 * hs], s, { cols: 10, caps: true, up: V(0, 0, 1) });
      sweep(k.sink('pad'), arch(-0.0015 * hs).slice(4, 17), (f) => [0.0105 * hs * (0.7 + 0.3 * Math.sin(Math.PI * f)), 0.005 * hs], s, { cols: 9, caps: true, up: V(0, 0, 1) });
      k.press(arch(-0.006 * hs), 0.02 * hs);
    },
  },
  {
    id: 'bat-sleepmask', label: 'Sleep mask', about: 'Do not disturb before dusk. The eyes on it are shut too, to be on the safe side.', slot: 'face',
    channels: { satin: { kind: 'cloth', color: '#6d5a9c' }, edge: { kind: 'cloth', color: '#d9c7ee' }, thread: { kind: 'cloth', color: '#2f2542', ink: false }, elastic: { kind: 'cloth', color: '#4c3f70' } },
    build(k) {
      const e = rounds(k), { h, hs } = noted<Geo>(k.traits), s = k.on('Head'), R = Math.max(1.55, 0.034 * hs / e.r), up = 0.36;
      // two cushions over the eyes that meet over the nose
      const half = (g: 1 | -1, u: number, v: number, l: number): Vector3 => e.at(g, u * TAU, R * v, l + e.r * up * Math.sqrt(Math.max(0, 1 - v * v * 0.94)) - e.r * 0.62 * v * v);
      k.sides((g) => {
        sheet(k.sink('satin'), 7, 30, (u, v, o) => { o.copy(half(g, u, Math.max(0.01, v), 0.003)); }, () => s, e.way(g), true);
        sweep(k.sink('edge'), ringOf(36, (a) => half(g, a / TAU, 1.0, 0.002)), 0.0052 * hs, s, { closed: true, cols: 7 });
        // an eye, asleep: a bow and three lashes
        const arc = (a: number, r: number) => half(g, (Math.PI * 1.5 + a) / TAU, r, 0.0048 * hs), bowed = Array.from({ length: 9 }, (_, i) => arc(lerp(-0.95, 0.95, i / 8), 0.52));
        k.cord('thread', bowed, 0.0032 * hs, s, { cols: 6 });
        for (const a of [-0.8, -0.27, 0.27, 0.8]) k.cord('thread', [arc(a, 0.52), arc(a * 1.08, 0.64), arc(a * 1.22, 0.74)], (f) => lerp(0.003, 0.0014, f) * hs, s, { cols: 5 });
      });
      const y = e.at(1, Math.PI, 1).y, bridge = k.flesh.hit([0, y - 0.03, e.at(1, Math.PI, 1).z], [0, 1, 0.4], 0.3) ?? v3(h(0, 0.08, 0.1)), l = e.at(1, Math.PI, R * 0.8, 0.002), rr = e.at(-1, Math.PI, R * 0.8, 0.002), mid = l.clone().lerp(rr, 0.5); mid.y = Math.max(mid.y, bridge.y + 0.006); mid.z = Math.max(mid.z, bridge.z + 0.003);
      sweep(k.sink('satin'), [l, l.clone().lerp(mid, 0.6), mid, rr.clone().lerp(mid, 0.6), rr], () => [0.019 * hs, 0.0055 * hs], s, { cols: 9, up: V(0, 1, 0.4) });
      round(k, 'elastic', (g) => e.at(g, 0.05, R * 0.97, -e.r * 0.45), 0.0085 * hs, 0.003);
    },
  },
  {
    id: 'bat-goggles', label: 'Flying goggles', about: 'For the wind, and for looking like somebody who is on the way to somewhere.', slot: 'face',
    channels: { brass: { kind: 'metal', color: '#c98f3c' }, lens: { kind: 'glass', color: '#4f7f78', opacity: 0.12, ink: false }, leather: { kind: 'leather', color: '#6b3f27' }, pad: { kind: 'leather', color: '#3d2a20' } },
    build(k) {
      const e = rounds(k), { h, hs } = noted<Geo>(k.traits), s = k.on('Head'), R = Math.max(1.42, 0.029 * hs / e.r);
      k.sides((g) => {
        const ringAt = (ch: string, prof: [number, number][]) => sheet(k.sink(ch), prof.length - 1, 30, (u, v, o) => { const [q, l] = prof[Math.round(v * (prof.length - 1))]; o.copy(e.at(g, u * TAU, q * R, l * e.r)); }, () => s, (p) => p.clone().sub(e.at(g, 0, 0, -0.3 * e.r)), true);
        ringAt('pad', [[1.02, -1.0], [1.22, -0.75], [1.2, -0.3], [1.05, -0.12]]);
        ringAt('brass', [[1.08, -0.3], [1.13, -0.05], [1.12, 0.2], [1.02, 0.3], [0.92, 0.24], [0.9, 0.0]]);
        sheet(k.sink('lens'), 3, 24, (u, v, o) => { o.copy(e.at(g, u * TAU, 0.95 * R * Math.max(0.01, v), (0.12 + 0.12 * (1 - v * v)) * e.r)); }, () => s, e.way(g), true);
        for (let i = 0; i < 4; i++) k.bead('brass', e.at(g, i * 1.571 + 0.78, 1.1 * R, 0.14 * e.r), 0.0042 * hs, s, { rows: 5, cols: 7 });
      });
      const l = e.at(1, Math.PI, 1.08 * R, 0.05 * e.r), r2 = e.at(-1, Math.PI, 1.08 * R, 0.05 * e.r), mid = l.clone().lerp(r2, 0.5).add(V(0, 0.004 * hs, 0.002)), q = k.flesh.hit([0, mid.y - 0.04, mid.z], [0, 1, 0], 0.3);
      if (q && q.y + 0.006 > mid.y) mid.y = q.y + 0.006;
      k.cord('brass', [l, mid, r2], 0.0058 * hs, s, { cols: 8 });
      k.cord('brass', [l.clone().add(V(0, 0.009 * hs, 0)), mid.clone().add(V(0, 0.011 * hs, 0)), r2.clone().add(V(0, 0.009 * hs, 0))], 0.0034 * hs, s, { cols: 6 });
      const line = round(k, 'leather', (g) => e.at(g, 0.05, 1.12 * R, -0.25 * e.r), 0.0095 * hs, 0.0034), b = line[13];
      buckle(k, 'brass', { p: b.p.clone().addScaledVector(b.n, 0.005), n: b.n }, 0.021 * hs, line[14].p.clone().sub(line[12].p), s);
      void h;
    },
  },
  {
    id: 'bat-bowtie', label: 'Bow tie', about: 'No cape. It was asked about the cape once too often.', slot: 'neck',
    channels: { collar: { kind: 'cloth', color: '#f7f2e6' }, bow: { kind: 'cloth', color: '#b5243a' }, button: { kind: 'plastic', color: '#2e2a2c' } },
    build(k) {
      const a = k.need('neck'), g = noted<Geo>(k.traits), out = k.strap('collar', a.at, a.ahead, { wide: 0.032, thick: 0.007, off: 0.002, skin: k.neckAt }), low = out[Math.round(out.length / 2)], s = k.neckAt(low.p), up = v3(g.R(0, 0, 1)).sub(v3(g.R(0, 0, 0)));
      const front = low.n.clone().add(V(0, 0.1, 0.35)).normalize(), at = low.p.clone().addScaledVector(front, 0.006);
      bow(k, 'bow', at, front, 0.085, s, { ends: 0, up });
      // two wings of the collar, turned down over the bow
      for (const q of [1, -1]) { const e = along(k, [0.01, 0.034, 0.06].map((x) => low.p.clone().add(V(x * q, 0, 0)).addScaledVector(up, 0.012 - x * 0.32)), 0.009, 5); e.forEach((c) => { c.skin = s; }); tape(k, 'collar', e, (f) => 0.017 * (1.05 - 0.75 * f), 0.004); }
      for (const i of [1, 2]) { const p = k.flesh.hit(g.R(0, 0, 0.268 - 0.036 * i - 0.014), v3(g.R(0, -1, 0)).sub(v3(g.R(0, 0, 0))), 0.3, true); if (p) { const n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); button(k, 'button', { p: p.addScaledVector(n, 0.012), n, skin: k.trunkAt(p) }, 0.0085); } }
    },
  },
  {
    id: 'bat-scarf', label: 'Flying scarf', about: 'White silk, and long enough to be seen from the ground when it loops.', slot: 'neck',
    channels: { silk: { kind: 'cloth', color: '#f3ead6' }, stripe: { kind: 'cloth', color: '#c8433a' } },
    build(k) {
      const a = k.need('neck'), g = noted<Geo>(k.traits), w = 0.046, th = 0.012;
      k.strap('silk', a.at.clone().addScaledVector(a.ahead, -0.01), a.ahead.clone().add(V(0.06, 0, 0)), { wide: w, thick: th, off: 0.003, round: true, skin: k.neckAt });
      k.strap('silk', a.at.clone().addScaledVector(a.ahead, 0.012), a.ahead.clone().add(V(-0.12, 0, 0)), { wide: w * 0.8, thick: th * 1.1, off: 0.008, round: true, skin: k.neckAt });
      const ring = k.ring(a.at, a.ahead, 40, 0.017), knot = ring[2], s = k.neckAt(knot.p);
      k.bead('silk', knot.p.clone().addScaledVector(knot.n, 0.011), [w * 0.62, w * 0.42, w * 0.5], s, { rows: 8, cols: 12 });
      // (no fur stands half under it on the shoulders)
      tuck(k, (p, part) => { const q = g.inv(p); return (part === 'trunk' || part === 'arm') && q.y > 0 ? Math.min(q.z - 0.2, 0.3 - q.z) : -1; });
      // two ends that blow back over its shoulders, clear of the wings
      for (const [x, len, lift, n] of [[0.03, 0.2, 0.012, 6], [-0.022, 0.15, 0.026, 6]] as const) {
        const pts = [0, 0.33, 0.66, 1].map((f) => { const p = v3(g.R(x * (0.35 + 0.65 * f) + 0.012, 0.0, 0.25 - len * f)), q = k.flesh.hit(p, v3(g.R(0, 1, 0)).sub(v3(g.R(0, 0, 0))), 0.3, true) ?? p, nn = k.flesh.normal(q.x, q.y, q.z, new Vector3()); return { p: f ? q.addScaledVector(nn, lift + 0.008 * Math.sin(f * 7 + x * 90)) : knot.p.clone().addScaledVector(knot.n, 0.004), n: nn }; }), c = curve(pts.map((q) => q.p)), l: Edge[] = Array.from({ length: 20 }, (_, i) => { const f = i / 19, q = pts[Math.min(3, Math.round(f * 3))]; return { p: c(f), n: q.n, skin: k.trunkAt(c(f)) }; }), end = l.length - 1;
        tape(k, 'silk', l, (f) => w * (0.3 + 0.24 * f), 0.0055);
        for (const i of [end - 5, end - 2]) tape(k, 'stripe', [l[i - 1], l[i]].map((e) => ({ ...e, p: e.p.clone().addScaledVector(e.n, 0.0012) })), w * 0.545, 0.0062);
        k.press(l.map((e) => e.p.clone().addScaledVector(e.n, -0.006)), w * 0.62, { nor: l.map((e) => e.n) });
        const e = l[end], d = e.p.clone().sub(l[end - 1].p).normalize(), y = new Vector3().crossVectors(d, e.n);
        for (let i = 0; i < n; i++) k.lock(e.p.clone().addScaledVector(y, ((i + 0.5) / n - 0.5) * w * 0.95), d, { len: 0.026, wide: 0.0042, thick: 0.8, skin: e.skin, sink: i % 2 ? 'stripe' : 'silk' });
      }
    },
  },
  {
    id: 'bat-jumper', label: 'Knitted vest', about: 'By its aunt, who had never seen one the right way up. It fits very well.', slot: 'body',
    channels: { wool: { kind: 'knit', color: '#3f7a6b' }, stripe: { kind: 'knit', color: '#f0d9a0' }, rib: { kind: 'knit', color: '#2c5a50' }, button: { kind: 'plastic', color: '#c8602e' } },
    build(k) {
      const c = cut(k), th = 0.0095, end = 0.028, top = 0.262, f = (p: Vector3, part: string) => { if (part !== 'trunk') return -1; const q = c.q(p); return Math.min(q.z - end, top - q.z - (q.y < 0 ? 0.02 * smoothstep(0.05, 0, Math.abs(q.x)) : 0), c.arm(p)); };
      trim(k, top + 0.004);
      const lines = k.shell('wool', th, f, { even: 2, also: { channel: 'stripe', where: (p) => { const a = c.q(p).z; return Math.max(0.0085 - Math.abs(a - 0.095), 0.0085 - Math.abs(a - 0.135), 0.0085 - Math.abs(a - 0.055)); } } });
      // (the ruff over it too, which would lie half in the wool)
      tuck(k, (p, part) => (part !== 'trunk' && part !== 'arm' ? -1 : c.q(p).y < -0.01 ? f(p, part) + 0.014 : Math.min(c.q(p).z - end, top + 0.004 - c.q(p).z)));
      for (const l of lines) k.hem('rib', l, [0.0085, 0.0085]);
      // it opens on the breast, with three buttons
      const line = c.line(0.165, 0.243, th + 0.002);
      tape(k, 'rib', line, 0.0125, 0.0035);
      for (const i of [4, 13, 22]) button(k, 'button', { ...line[i], p: line[i].p.clone().addScaledVector(line[i].n, 0.0045) }, 0.0088, 'rib');
    },
  },
  {
    id: 'bat-postbag', label: 'Night post', about: 'Letters by air, no light needed. Parcels up to one gram.', slot: 'back',
    channels: { canvas: { kind: 'cloth', color: '#9a7b4a' }, flap: { kind: 'leather', color: '#7a3f28' }, strap: { kind: 'leather', color: '#4c3322' }, metal: { kind: 'metal', color: '#d8bb6a' }, paper: { kind: 'cloth', color: '#f6efdf' }, wax: { kind: 'plastic', color: '#b8283c' } },
    build(k) {
      const g = noted<Geo>(k.traits), a0 = 0.105, back = (x: number, a: number) => k.flesh.hit(g.R(x, 0, a), v3(g.R(0, 1, 0)).sub(v3(g.R(0, 0, 0))), 0.3, true) ?? v3(g.R(x, 0.05, a)), c = back(0, a0), m = new Matrix4().makeRotationX(-REST * D).setPosition(c), at = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(m), s = k.trunkAt(c), W = 0.062 * Math.sqrt(g.size), L = 0.05, H = 0.044;
      // a soft box, its underside on the back
      const box = (u: number, v: number, l: number, w = W, hh = H, len = L) => { const q = u * TAU, r = Math.pow(Math.sin(Math.PI * clamp(v, 0.001, 0.999)), 0.4), sq = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 0.45), x = sq(Math.cos(q)) * r * (w + l), z = sq(Math.sin(q)) * r * (len + l), y = lerp(-0.016, hh, (1 - Math.cos(Math.PI * v)) / 2) + l * (v - 0.5) * 2 - 0.16 * x * x / W; return at(x, y, z); };
      sheet(k.sink('canvas'), 14, 36, (u, v, o) => { o.copy(box(u, v, 0)); }, () => s, (p) => p.clone().sub(at(0, H * 0.4, 0)), true);
      sweep(k.sink('canvas'), ringOf(40, (q) => box(q / TAU, 0.28, 0.0012)), 0.0026, s, { closed: true, cols: 5 });
      // the flap comes over its top from the head end and down the tail end
      const lid = (u: number, v: number, l: number) => { const x = (u * 2 - 1) * (W + 0.004), f = v * 2.05, z = f < 1.35 ? lerp(L + 0.003, -L - 0.004, f / 1.35) : -L - 0.005, y = f < 1.35 ? H + 0.0015 - 0.006 * Math.pow(Math.abs(f / 1.35 * 2 - 1), 4) : H - 0.008 - (f - 1.35) * 0.045 * (1 - 0.25 * (u * 2 - 1) ** 2); return at(x, y - 0.16 * x * x / W + (f < 1.35 ? l : 0), z - (f < 1.35 ? 0 : l)); };
      for (const q of [1, -1]) sheet(k.sink('flap'), 14, 10, (u, v, o) => { o.copy(lid(u, v, q > 0 ? 0.0045 : 0.0005)); }, () => s, (p) => p.clone().sub(at(0, 0, 0)).multiplyScalar(q));
      const rim = [...Array.from({ length: 14 }, (_, i) => lid(0, i / 13, 0.0025)), ...Array.from({ length: 9 }, (_, i) => lid((i + 1) / 10, 1, 0.0025)), ...Array.from({ length: 14 }, (_, i) => lid(1, 1 - i / 13, 0.0025))];
      sweep(k.sink('flap'), rim, 0.0034, s, { cols: 6, caps: true });
      const e = lid(0.5, 0.93, 0.0055), n = V(0, 0.1, -1).transformDirection(m);
      buckle(k, 'metal', { p: e, n }, 0.022, V(1, 0, 0), s);
      k.bead('metal', e, 0.004, s, { rows: 5, cols: 7 });
      // three letters that do not go in; one has a seal
      for (const [x, z, tilt, up] of [[-0.018, 0.047, -9, 0.066], [0.014, 0.051, 7, 0.06], [0.03, 0.044, 15, 0.052]] as const) {
        const M = m.clone().multiply(new Matrix4().makeTranslation(x, up * 0.55, z)).multiply(new Matrix4().makeRotationZ(-tilt * D)), hw = 0.021, hl = 0.03;
        for (const q of [1, -1]) sheet(k.sink('paper'), 2, 2, (u, v, o) => { o.set((u * 2 - 1) * hw, (v * 2 - 1) * hl, q * 0.0022).applyMatrix4(M); }, () => s, V(0, 0, q).transformDirection(M));
        sweep(k.sink('paper'), [V(-hw, -hl, 0), V(-hw, hl, 0), V(hw, hl, 0), V(hw, -hl, 0)].flatMap((p, i, l) => (i < 3 ? [0, 0.34, 0.67].map((f) => p.clone().lerp(l[i + 1], f)) : [p])).map((p) => p.applyMatrix4(M)), 0.0023, s, { cols: 5 });
        for (const q of [1, -1]) k.cord('strap', [V(-hw, hl, 0.0026 * q), V(0, hl * 0.35, 0.003 * q), V(hw, hl, 0.0026 * q)].map((p) => p.applyMatrix4(M)), 0.0008, s, { cols: 4 });
        if (x > 0 && x < 0.02) k.bead('wax', V(0, hl * 0.38, 0.0032).applyMatrix4(M), [0.0052, 0.0052, 0.002], s, { rows: 5, cols: 9 });
      }
      // one strap round the breast behind the arms, one over the shoulder and across
      const st = k.strap('strap', g.R(0, -0.004, 0.118), v3(g.R(0, 0, 1)).sub(v3(g.R(0, 0, 0))), { wide: 0.0145, thick: 0.0045, off: 0.004, lie: true, skin: k.trunkAt }), b = st[Math.round(st.length * 0.42)];
      buckle(k, 'metal', { p: b.p.clone().addScaledVector(b.n, 0.002), n: b.n }, 0.019, new Vector3().crossVectors(b.n, v3(g.R(0, 0, 1)).sub(v3(g.R(0, 0, 0)))), k.trunkAt(b.p));
      for (const q of [1, -1]) k.cord('strap', [at(W * 0.7 * q, 0.012, L * 0.85), back(0.045 * q * g.size, 0.19).add(V(0, 0.004, 0)), k.flesh.onto(g.R(0.036 * q * g.size, 0.04, 0.252), true).p.add(V(0, 0.005, 0)), k.flesh.onto(g.R(0.045 * q * g.size, -0.05, 0.25), true).p.add(V(0, -0.002, 0.004)), k.flesh.onto(g.R(0.03 * q * g.size, -0.09, 0.19), true).p.add(V(0, -0.004, 0)), k.flesh.onto(g.R(0.02 * q * g.size, -0.09, 0.125), true).p.add(V(0, -0.004, 0))], [0.0066, 0.0026], k.trunkAt, { cols: 7 });
    },
  },
  {
    id: 'bat-socks', label: 'Striped socks', about: 'Cold feet, all day, over your head: you would, too. The toes are out, for the branch.', slot: 'feet',
    channels: { wool: { kind: 'knit', color: '#d1495b' }, stripe: { kind: 'knit', color: '#f6ecd6' }, rib: { kind: 'knit', color: '#8f2f40' } },
    build(k) {
      const kn = v3(k.j('LeftShin')), ak = v3(k.j('LeftFoot')), to = v3(k.j('LeftToes')), d = ak.clone().sub(kn), l = d.length(), on = (p: Vector3) => { const q = V(Math.abs(p.x), p.y, p.z), f = q.clone().sub(kn).dot(d) / (l * l); return f < 1 ? f * l : l + q.sub(ak).dot(to.clone().sub(ak).normalize()); }, end = l + ak.distanceTo(to) * 0.92;
      const lines = k.shell('wool', 0.0052, (p, part) => (part === 'leg' ? Math.min(on(p) - l * 0.3, end - on(p)) : -1), { even: 1, also: { channel: 'stripe', where: (p) => 0.0062 - Math.abs(((on(p) - l * 0.3) % 0.0245) - 0.0165) } });
      for (const g of lines) k.hem('rib', g, [0.0052, 0.0052]);
    },
  },
];

registerSpecies({
  id: 'bat',
  label: 'Bat',
  about: 'Hands for wings and a voice for eyes. It hangs by its toes, which are where its branch is; the origin lies on the ground under them.',
  group: 'air',
  plan: 'bat',
  scale: 0.09,
  jawOpen: JAW,
  sliders: {
    bulk: { label: 'Bulk', min: 0.75, max: 1.4 }, span: { label: 'Wing span', min: 0.65, max: 1.3 }, broad: { label: 'Wing depth', min: 0.75, max: 1.2 }, scallop: { label: 'Scalloped edge', min: 0.2, max: 1.8 }, legs: { label: 'Legs', min: 0.8, max: 1.3 }, thumb: { label: 'Thumb claws', min: 0.5, max: 1.8 }, tail: { label: 'Tail', min: 0.5, max: 1.4 }, fur: { label: 'Fur', min: 0.4, max: 1.7 },
    head: { label: 'Head', min: 0.8, max: 1.5 }, snout: { label: 'Snout', min: 0.55, max: 2.2 }, muzzle: { label: 'Muzzle width', min: 0.7, max: 1.4 }, cheeks: { label: 'Cheeks', min: 0.7, max: 1.35 }, eyes: { label: 'Eyes', min: 0.6, max: 1.7 }, grim: { label: 'Grim look', min: 0, max: 2, def: 0 }, ears: { label: 'Ears', min: 0.5, max: 2.6 }, earwide: { label: 'Ear width', min: 0.6, max: 1.4 }, fangs: { label: 'Fangs', min: 0.4, max: 2.2 }, leafsize: { label: 'Nose leaf', min: 0.4, max: 1.8 },
  },
  options: { ear: { label: 'Ears', values: ['blunt', 'pointed', 'long', 'fox'] }, leaf: { label: 'On its nose', values: ['none', 'spear', 'horseshoe'] }, tail: { label: 'Tail', values: ['skin', 'none'] }, mantle: { label: 'Mantle', values: ['no', 'yes'] }, pupil: { label: 'Pupils', values: ['round', 'slit'] }, perch: { label: 'What it hangs from', values: ['branch', 'none'] } },
  patterns: ['plain', 'mantle', 'frosted', 'striped', 'painted', 'spotted'],
  colors: { coat: '#7a5538', dark: '#5a3b26', belly: '#b08a62', face: '#3a2a24', ear: '#3d2c26', earIn: '#7d574c', wing: '#6e4d42', web: '#86604f', bone: '#3b2a24', vein: '#4a332b', leaf: '#a8746a', mark: '#d99a4a', eyes: '#3a2416', mouth: '#8f3b40', branch: '#7a5f46', leafy: '#6f9440', fruit: '#e08a2c' },
  breeds: {
    pipistrelle: { label: 'Pipistrelle', about: 'It weighs as much as a coin and eats three thousand midges a night.', body: { ears: 0.78, snout: 0.8, earwide: 1.1 } },
    flyingfox: { label: 'Flying fox', about: 'A fox by the face, an umbrella by the rest. It smells figs a valley away and is out all night for them.', size: 5.5, body: { bulk: 1.06, span: 1.12, head: 0.94, snout: 2.0, muzzle: 0.88, cheeks: 0.86, eyes: 1.18, ears: 0.62, earwide: 0.86, legs: 1.06, thumb: 1.5, fur: 1.12, scallop: 1.15, fangs: 0.8 }, options: { ear: 'fox', tail: 'none', mantle: 'yes' }, pattern: 'mantle', colors: { coat: '#3b2a22', dark: '#241915', belly: '#5a3b28', face: '#2b201c', ear: '#241a17', earIn: '#4a352e', wing: '#3c302d', web: '#4c3c37', bone: '#1f1715', vein: '#271d1a', mark: '#d08a3a', eyes: '#c9772a' }, clips: { Call: BICKER } },
    vampire: { label: 'Vampire bat', about: 'Two teeth like razors, very good manners, and it runs. It shares supper with the neighbours.', size: 1.7, body: { bulk: 1.12, span: 0.94, legs: 1.2, thumb: 1.8, head: 1.05, snout: 0.62, muzzle: 1.24, cheeks: 1.08, eyes: 0.92, grim: 1.3, ears: 0.92, earwide: 0.94, fangs: 2.1, leafsize: 0.55, fur: 0.75 }, options: { ear: 'pointed', leaf: 'spear', tail: 'none' }, colors: { coat: '#5b3a34', dark: '#3d2523', belly: '#9c7a68', face: '#8a5a52', ear: '#6b433d', earIn: '#a06a60', wing: '#4b3231', web: '#5f403c', bone: '#2d1d1d', vein: '#331f1f', leaf: '#a8655c', eyes: '#3a1512' }, clips: { Call: HISS } },
    longeared: { label: 'Long-eared bat', about: 'It hears a moth walk on a leaf. When it sleeps it tucks its ears under its arms.', size: 1.1, body: { bulk: 0.94, head: 0.98, snout: 0.86, eyes: 1.06, ears: 2.35, earwide: 0.98, broad: 1.1, fur: 1.1 }, options: { ear: 'long' }, colors: { coat: '#a58a6b', dark: '#7d6549', belly: '#e2d3b8', face: '#a77f6d', ear: '#a9836f', earIn: '#d8ab96', wing: '#8d7061', web: '#a98a78', bone: '#5f473c', vein: '#6d5347', eyes: '#2b1d16' }, clips: { Call: WHISPER } },
    tent: { label: 'White tent bat', about: 'A ball of cotton wool that folds itself a tent out of a leaf, and sleeps in it with its friends.', size: 0.95, body: { bulk: 1.14, span: 0.84, head: 1.12, snout: 0.6, muzzle: 1.1, cheeks: 1.16, eyes: 1.12, ears: 0.8, earwide: 1.16, leafsize: 1.1, fur: 1.3, fangs: 0.6 }, options: { ear: 'blunt', leaf: 'spear', tail: 'none' }, colors: { coat: '#f4eedf', dark: '#dccfb4', belly: '#fffaf0', face: '#f2c46a', ear: '#e79b34', earIn: '#f7c463', wing: '#5d534c', web: '#796c62', bone: '#eaa13c', vein: '#3f3732', leaf: '#ec9a36', eyes: '#2a1b14' }, clips: { Call: PURR } },
    horseshoe: { label: 'Horseshoe bat', about: 'It shouts through its nose, and has grown a horn to do it with.', size: 1.2, body: { bulk: 0.96, head: 0.98, snout: 0.62, muzzle: 1.12, eyes: 0.66, ears: 1.12, earwide: 1.05, leafsize: 1.25, broad: 1.14, tail: 0.8, fangs: 0.6 }, options: { ear: 'pointed', leaf: 'horseshoe' }, colors: { coat: '#a0887a', dark: '#77604f', belly: '#d9c8b4', face: '#8d6a5f', ear: '#8a6a60', earIn: '#b98f82', wing: '#75594f', web: '#8f7063', bone: '#4c3831', vein: '#574138', leaf: '#cf8f80', eyes: '#1c1210' }, clips: { Call: NOSE } },
    striped: { label: 'Striped fruit bat', about: 'White lines on its face and one down its back: it shines like a leaf with the moon on it.', size: 1.9, body: { bulk: 1.12, head: 1.04, snout: 0.78, muzzle: 1.06, cheeks: 1.06, eyes: 1.45, ears: 0.76, earwide: 1.04, leafsize: 1.35, fur: 0.95 }, options: { ear: 'pointed', leaf: 'spear', tail: 'none' }, pattern: 'striped', colors: { coat: '#8a5f3f', dark: '#643f29', belly: '#c7a27a', face: '#6b4733', ear: '#8a5f3a', earIn: '#d2a05a', wing: '#4c372f', web: '#63493d', bone: '#8d6a46', vein: '#38281f', leaf: '#b67b4d', mark: '#fbf3df', eyes: '#5a2f16' }, clips: { Call: PURR } },
    painted: { label: 'Painted bat', about: 'Orange and black, as a dead leaf is and as a butterfly is. Somebody could not decide.', size: 0.9, body: { bulk: 0.9, head: 1.02, snout: 0.76, eyes: 0.78, ears: 0.96, earwide: 1.12, broad: 1.08, scallop: 1.3, fur: 1.45 }, options: { ear: 'blunt' }, pattern: 'painted', colors: { coat: '#e8792a', dark: '#b8541c', belly: '#f7b46a', face: '#d9763f', ear: '#d96b2a', earIn: '#f4a763', wing: '#1f1a1b', web: '#2d2627', bone: '#e8762a', vein: '#c25c22', mark: '#f08432', eyes: '#20130f' } },
    pup: { label: 'Pup', about: 'All ears and thumbs. It has flown once, downwards.', size: 0.62, body: { bulk: 0.92, span: 0.72, broad: 0.86, scallop: 0.6, head: 1.42, snout: 0.62, cheeks: 1.16, eyes: 1.5, ears: 0.74, earwide: 1.16, legs: 0.94, thumb: 1.3, tail: 0.8, fur: 0.62, fangs: 0.4 }, options: { ear: 'blunt' }, pattern: 'frosted', colors: { coat: '#8e7f78', dark: '#6d5f59', belly: '#cbb9ac', face: '#a88278', ear: '#8c6b63', earIn: '#d3a297', wing: '#8a6c64', web: '#a28379', bone: '#5d463f', vein: '#6c524a', mark: '#d9d0c8', eyes: '#241713' }, clips: { Call: CRY }, gaits: { gallop: { time: 2.15 } } },
  },
  skeleton, flesh, paint, parts,
  channels: {
    vein: { kind: 'skin', color: 'vein', ink: false }, rib: { kind: 'skin', color: 'ear', ink: false }, leafrib: { kind: 'skin', color: 'leaf' }, hole: { kind: 'rubber', color: '#17100e', ink: false }, lash: { kind: 'rubber', color: '#1d1512' }, nose: { kind: 'rubber', color: 'face' }, claw: { kind: 'leather', color: '#2a211d' },
    bark: { kind: 'leather', color: 'branch' }, leafy: { kind: 'skin', color: 'leafy' }, leafrib2: { kind: 'skin', color: '#4c6b2b', ink: false }, fruit: { kind: 'skin', color: 'fruit' }, moth: { kind: 'skin', color: '#c9b79a' }, mothwing: { kind: 'skin', color: '#e6d8b8' },
  },
  gaits: { walk: { time: 1.9, stride: 0.95, down: 0.64 }, stalk: { time: 3.4, stride: 0.75, down: 0.72 }, gallop: { time: 1.75, stride: 3.1, down: 0.31 } },
  fine: (x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.02 && Math.abs(x) < 0.12 ? 1.9 : 1),
  fur: { len: 0.026, gap: 0.0105, much: 0.5 },
  wear: WEAR,
  bare: ['tail'],
});
