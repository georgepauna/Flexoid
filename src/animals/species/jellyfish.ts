import { Matrix4, Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, box as block, lathe, sheet, xf } from '../../core/prims';
import { beat, clip, grow, HANGING, hangs, squeeze } from '../clips/tentacled';
import { Kit } from '../kit';
import { cloud, edge, noise, RGB, Spot, spots } from '../paint';
import { blinks, hold, keys, ramp, ring as damped, wave } from '../pose';
import type { V3 } from '../skel';
import { armFlesh, ArmInfo, armOf, Moment, prop, ring, skelOf, spoke, tentacled, TentSkel, TentStyle } from '../tentacled';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { hoop, shift } from './octopus';

/** A bell, a box with a thread at each corner, or a bladder that sails. */
type Form = 'bell' | 'box' | 'float';
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, form = (t.options.form as Form) || 'bell', box = form === 'box', sail = form === 'float';
  const R = (box ? 0.2 : 0.3) * b('bell'), H = (box ? 0.36 : 0.25) * b('dome'), long = 0.62 * b('threads') * (sail ? 1.05 : 1), lips = (box || sail ? 0 : 0.44) * b('lips');
  // the rim is as high as what hangs from it is long
  const rim = Math.max(long, lips) * 1.04 + 0.008, y = rim + (sail ? 0.1 * b('dome') : 0.45 * H);
  return { b, form, R, H, long, lips, rim, y };
}
type Plan = ReturnType<typeof plan>;
/** How much further out a box is at its corners than a bell is all round. */
const square = (q: Plan, a: number): number => (q.form === 'box' ? Math.pow(Math.abs(Math.cos(a - Math.PI / 4)) ** 5 + Math.abs(Math.sin(a - Math.PI / 4)) ** 5, -0.2) * 0.9 : 1);
/** The bell: `a` round it (radians, 0 ahead, on to its left), `v` 0 on its top to 1 at its rim, `out` from its skin. */
function bellAt(q: Plan, lobes: number, a: number, v: number, out = 0): Vector3 {
  const w = v * Math.PI * 0.5, box = q.form === 'box', s = lerp(1, square(q, a), smoothstep(0.15, 0.6, v)), e = box ? 0.46 : 0.86;
  const r = q.R * Math.pow(Math.sin(w), e) * s * (1 - 0.06 * smoothstep(0.9, 1, v)) + out * Math.sin(w), lobe = lobes ? Math.abs(Math.sin((a * lobes) / 2)) ** 0.8 : 0;
  return new Vector3(Math.sin(a) * r, q.rim + q.H * Math.pow(Math.cos(w), box ? 0.62 : 0.94) + out * Math.cos(w) + (lobes > 9 ? 0.085 : 0.15) * q.R * (1 - lobe) * smoothstep(0.8, 1, v) * (lobes ? 1 : 0), Math.cos(a) * r);
}
const LOBES: Record<string, number> = { smooth: 0, scalloped: 16, cleft: 8 };
const lobesOf = (t: Traits): number => LOBES[t.options.rim] ?? 0;
/** Where a bladder's middle goes, and how thick it is: `f` 0 its blunt end behind to 1 its point ahead. */
const bladder = (q: Plan, f: number): { p: Vector3; r: [number, number] } => { const z = lerp(-0.92, 1.12, f) * q.R, u = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(f, 0.82))), 0.62); return { p: new Vector3(0, q.y + 0.24 * q.R * smoothstep(0.55, 1, f) ** 1.5 + 0.05 * q.R * f, z), r: [0.44 * q.R * u * q.b('dome') + 0.004, 0.4 * q.R * u + 0.004] }; };

/** On the water, not in it: the wind takes it, its threads drag behind. */
const SAILING: Partial<TentStyle> = {
  go(m, u, _g, { fast, turn }) {
    m.float = true;
    hangs(m, u, 0.9, 5, 0);
    m.each((a) => void a.lift((f) => -(20 + 26 * fast) * a.ahead * (0.4 + 0.6 * f)).bend((f) => (20 + 26 * fast) * a.left * (0.4 + 0.6 * f)), 'arm');
    m.y += 0.03 * wave(u) + 0.012 * wave(u * 2 + 0.2);
    m.p.roll += 7 * wave(u + 0.2) + (9 + 6 * fast);
    m.p.up += 5 * wave(u + 0.42) - 3 * fast;
    m.p.left += 14 * turn * hold(u, 0, 0.4, 0.6, 1);
  },
  swim(m, u, fast) { SAILING.go!(m, u, { stride: 1, down: 1, lift: 0 }, { fast: 0.4 + 0.6 * fast, turn: 0 }); },
};

function skeleton(t: Traits): TentSkel {
  const q = plan(t), { R, H, y, rim, long, lips, form, b } = q, over = t.options.home === 'garden', sail = form === 'float';
  const s = tentacled({ body: [0, y, 0], style: { ...HANGING, ...(sail ? SAILING : {}), low: over ? 0.55 * H + 0.012 : sail ? 0.4 * R : 0.45 * H + 0.05, hover: sail ? 0 : 0.05 + 0.05 * b('threads'), arch: 0, land: 0, curl: 0, wind: 0, over, lumps: [{ bone: 'Body', at: [0, y, 0], r: sail ? 0.34 * R : 0.45 * H }] } });
  s.bone('Crown', 'Body', [0, sail ? y + 0.1 * R : y + 0.1 * H, 0]);
  if (!sail) for (const way of ring(8, 0)) {
    const e = (v: number): [number, number] => { const p = bellAt(q, 0, (way * Math.PI) / 180, v); return [Math.hypot(p.x, p.z), p.y]; };
    s.arm({ way, kind: 'rim', n: 2, line: spoke(way, (form === 'box' ? [0.84, 0.9, 0.95, 1] : [0.52, 0.68, 0.82, 1]).map(e)), girth: () => 0.02 });
  }
  const box = form === 'box';
  for (const [i, way] of (box ? ring(4, 45) : ring(8, 0)).entries()) {
    const l = long * (i ? 0.92 + 0.12 * hash(i * 3.7) : 1.04), ph = hash(i * 5.3), c: V3 = sail ? [0, 0, (hash(i * 2.3) - 0.5) * 0.9 * R] : [0, 0, 0], r = sail ? 0.05 : R * square(q, (way * Math.PI) / 180) * 0.95, h = sail ? y - 0.26 * R : rim;
    // (a box lets its one thread out of a paddle that stands off the corner)
    const pts: [number, number][] = box ? [[r * 0.94, h + 0.03], [r * 1.24, h - 0.04], [r * 1.36, h - 0.15], [r * 1.3, h - 0.5 * l], [r * 1.24, h - l]] : [[r, h], [r * 1.02, h - 0.18 * l], [r, h - 0.45 * l], [r * 0.97, h - 0.72 * l], [r * 0.95, h - l]];
    s.arm({ way, kind: 'arm', on: sail ? 'Body' : `Arm${(box ? 2 * i + 1 : i) + 1}_2`, n: box ? 7 : 5, taper: 1, line: spoke(way, pts, { bow: (f) => 0.03 * Math.sin(TAU * (f * 0.8 + ph)) * f, at: c }), girth: box ? (f) => (0.012 + 0.02 * Math.max(0, 1 - f / 0.22) ** 0.7) * b('stout') : sail ? (f) => (0.0115 + 0.0045 * Math.sin(f * l * 150)) * b('stout') ** 0.6 : (f) => 0.0125 * (1 - 0.45 * f) * b('stout') ** 0.6 * (R / 0.3) ** 0.5, foot: 0.6 });
  }
  if (lips > 0) for (const [i, way] of ring(4, 45).entries()) {
    const l = lips * (i ? 0.94 + 0.1 * hash(i * 1.7) : 1.04), h = rim + 0.34 * H;
    s.arm({ way, kind: 'lip', n: 5, taper: 0.9, line: spoke(way, [[0.06 * R, h], [0.13 * R, h - 0.2 * l], [0.18 * R, h - 0.45 * l - 0.0], [0.2 * R, rim - 0.68 * l], [0.17 * R, rim - l]], { bow: (f) => 0.02 * Math.sin(TAU * (f + i * 0.3)) * f }), girth: (f) => 0.016 * (1 - 0.7 * f) });
  }
  if (t.options.face === 'friendly') { const e = eyeAt(t).toArray() as V3; s.pair('Eye', 'Crown', e).pair('Lid', 'Crown', e); Object.assign(s.roles, { eye: 'Eye', lid: 'Lid' }); }
  s.toss('Bubble', 'Bubble2');
  s.roles.head = 'Crown';
  return s;
}
const FACE = 0.36;
/** The left eye, for a story: low on the front of it. */
const eyeAt = (t: Traits): Vector3 => { const q = plan(t); if (q.form === 'float') { const c = bladder(q, 0.72); return c.p.clone().add(new Vector3(c.r[1] * 0.82, c.r[0] * 0.3, 0)); } return bellAt(q, 0, FACE, 0.64, -0.01); };

/** What of it is flesh and not a thread: a box's four, the core of each frill, and here and there a thread that is the thickest where they are what is longest. */
const stout = (q: Plan, a: ArmInfo): boolean => a.kind === 'lip' || (a.kind === 'arm' && (q.form === 'box' || (q.long > q.lips && a.i % (q.form === 'float' ? 3 : 2) === 0)));
function flesh(k: Kit): void {
  const q = plan(k.traits), { R, H, y, rim, form } = q, f = k.flesh;
  f.cell = 0.0105;
  if (form === 'float') {
    // what lives under the bladder
    f.tube({ part: 'stomach', bones: ['Body'], k: 0.02, keys: [-0.55, -0.2, 0.2, 0.5].map((z, i) => ({ p: [0, y - 0.2 * R, z * R] as V3, r: [[0.09, 0.05], [0.15, 0.09], [0.15, 0.09], [0.08, 0.05]][i].map((v) => v * R) as [number, number] })) });
    for (let i = 0; i < 12; i++) f.ball({ part: 'stomach', bone: 'Body', at: [(hash(i * 1.7) - 0.5) * 0.2 * R, y - (0.27 + 0.09 * hash(i * 2.9)) * R, lerp(-0.6, 0.62, i / 11) * R], r: [0.05 * R, 0.075 * R, 0.05 * R], k: 0.012 });
    armFlesh(k, { k: 0.015, keys: 40, only: (a) => stout(q, a) });
    return;
  }
  const box = form === 'box', w = box ? 0.4 : 0.42;
  f.ball({ part: 'stomach', bone: 'Crown', at: [0, rim + 0.6 * H, 0], r: [w * R, 0.17 * H, w * R], k: 0.02 });
  f.tube({ part: 'stalk', bones: ['Crown', 'Body'], k: 0.02, keys: [{ p: [0, rim + 0.52 * H, 0], r: Math.min(0.13 * R, 0.14 * H) }, { p: [0, rim + (box ? 0.22 : 0.3) * H, 0], r: 0.1 * R }, { p: [0, rim + (box ? 0.08 : 0.2) * H, 0], r: 0.13 * R }] });
  armFlesh(k, { k: 0.015, only: (a) => stout(q, a) });
}

/** The bones that move a place of the bell: the crown its top, the eight rims what is below, by turns. */
function bellSkin(k: Kit, a: number, v: number): Skin {
  const s = skelOf(k), rims = s.arms.filter((r) => r.kind === 'rim'), out = new Float32Array(BONE_COUNT), box = k.traits.options.form === 'box', w = box ? smoothstep(0.66, 0.92, v) : smoothstep(0.38, 0.74, v), tip = smoothstep(box ? 0.88 : 0.72, 0.99, v), at = ((((a / TAU) * 8) % 8) + 8) % 8, i = Math.floor(at) % 8, t = smoothstep(0.1, 0.9, at - Math.floor(at)), low = smoothstep(0.12, 0.5, v);
  out[s.index.Crown] += (1 - w) * (1 - low);
  out[s.index.Body] += (1 - w) * low;
  for (const [r, g] of [[rims[i], 1 - t], [rims[(i + 1) % 8], t]] as const) { out[s.index[r.bones[0]]] += w * g * (1 - tip); out[s.index[r.bones[1]]] += w * g * tip; }
  return out;
}
/** A piece of the bell's skin: `n` columns from `a0` to `a1`, `v` from its first to its last row, in a channel; `flip` seen from inside. */
function piece(k: Kit, channel: string, q: Plan, lobes: number, a0: number, a1: number, v: (i: number, u: number) => number, rows: number, n: number, out: number, flip = false): void {
  const closed = a1 - a0 > TAU - 1e-3, nc = closed ? n : n + 1, P = new Float32Array((rows + 1) * nc * 3), N = new Float32Array(P.length), S: Skin[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j < nc; j++) {
    const a = lerp(a0, a1, j / n), w = v(i / rows, j / n), p = bellAt(q, lobes, a, w, out), e = (i * nc + j) * 3, g = flip ? -1 : 1, s = w * Math.PI * 0.5;
    P.set([p.x, p.y, p.z], e);
    N.set([Math.sin(a) * Math.sin(s) * g, Math.cos(s) * g + 1e-4, Math.cos(a) * Math.sin(s) * g], e);
    S.push(bellSkin(k, a, w));
  }
  addGrid(k.sink(channel), rows + 1, nc, P, (i, j) => S[i * nc + j], { closed, hint: N });
}
/** A way over the bell, as points and the bones that move them. */
function trail(k: Kit, q: Plan, lobes: number, n: number, at: (f: number) => [number, number], out: number): { pts: Vector3[]; skin: (p: Vector3, f: number) => Skin } {
  return { pts: Array.from({ length: n + 1 }, (_, i) => bellAt(q, lobes, ...at(i / n), out)), skin: (_p, f) => bellSkin(k, ...at(f)) };
}

function parts(k: Kit): void {
  const t = k.traits, q = plan(t), lobes = lobesOf(t);
  if (q.form === 'float') sailor(k, q);
  else bell(k, q, lobes);
  strands(k, q);
  ribbons(k, q);
  if (t.options.face === 'friendly') face(k, t, q);
  prop(k, 'Bubble', (at, m, skin, e) => bubble(k, at, m, skin, e));
  prop(k, 'Bubble2', (at, m, skin, e) => bubble(k, at, m, skin, e));
  // where things are put on it: its hat goes on top; one that lives on its back has it on the end of an arm, held up (a box has none of those)
  const { R, H, rim, y } = q, over = t.options.home === 'garden', top = q.form === 'float' ? bladder(q, 0.42) : null;
  const lip = skelOf(k).arms.find((a) => a.kind === 'lip'), tip = over && lip ? skelOf(k).place(lip, 0.99) : null;
  k.anchor('hat', tip && lip ? { bone: lip.bones[lip.bones.length - 1], at: tip.p.clone().addScaledVector(tip.d, 0.05 * R), up: tip.d, r: 0.2 * R } : { bone: 'Crown', at: top ? [0, top.p.y + top.r[0] * 0.97, top.p.z] : [0, rim + H * 0.985, 0], r: (top ? 0.24 : q.form === 'box' ? 0.5 : 0.4) * R });
  const f = q.form === 'float' ? new Vector3(0, y + 0.2 * R, 1.05 * R) : bellAt(q, 0, 0, 0.72);
  k.anchor('nose', { bone: 'Crown', at: f, up: [0, 0.4, 1] });
  k.anchor('mouth', { bone: 'Body', at: [0, rim + 0.1 * H, 0] });
  k.anchor('saddle', { bone: 'Crown', at: [0, top ? top.p.y + top.r[0] : rim + H, 0], r: 0.5 * R });
}
function bubble(k: Kit, _at: unknown, m: Matrix4, skin: Skin, _e: number): void {
  ball(k.sink('bubble'), m.clone().scale(new Vector3(0.05, 0.05, 0.05)), skin, { rows: 9, cols: k.n(14) });
  ball(k.sink('glint'), m.clone().multiply(xf([-0.017, 0.022, 0.034], [0.5, -0.4, 0], [0.011, 0.007, 0.003])), skin, { rows: 4, cols: 7 });
}
function bell(k: Kit, q: Plan, lobes: number): void {
  const t = k.traits, { R, H } = q, C = k.n(lobes ? 112 : 44), glow = t.options.light === 'glow', box = q.form === 'box';
  piece(k, 'bell', q, lobes, 0, TAU, (i) => Math.pow(i, 0.9), k.n(14), C, 0);
  // its inside is a second skin: jelly is thick
  piece(k, 'bell', q, lobes, 0, TAU, (i) => lerp(1, 0.02, i), k.n(9), C, -0.05 * R, true);
  const rim = trail(k, q, lobes, C, (f) => [f * TAU, 1], -0.012 * R);
  sweep(k.sink('mark'), rim.pts.slice(0, -1), 0.021 * R, (_p, f) => bellSkin(k, f * TAU, 1), { closed: true, cols: 6 });
  if (box) for (const a of [0, 1, 2, 3].map((i) => (i + 0.5) * Math.PI * 0.5)) { const r = trail(k, q, 0, 14, (f) => [a, lerp(0.3, 0.98, f)], 0.004 * R); sweep(k.sink('mark'), r.pts, 0.022 * R, r.skin, { cols: 6, caps: true }); }
  const pat = t.pattern;
  if (pat === 'striped') for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; piece(k, 'mark', q, lobes, a - 0.062, a + 0.062, (v, u) => { const e = 2 * u - 1; return lerp(0.24 + 0.1 * e * e, 0.93 - 0.05 * e * e, v); }, k.n(9), 2, 0.004); }
  else if (pat === 'rayed') for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, w = 0.27; piece(k, 'mark', q, lobes, a - w, a + w, (v, u) => { const e = Math.abs(2 * u - 1); return lerp(0.1 + 0.42 * e, 0.62 + 0.36 * e ** 1.6, v); }, k.n(8), k.n(6), 0.004); }
  else if (pat === 'spotted') for (let i = 0; i < 46; i++) { const v = Math.sqrt((i + 0.6) / 46) * 0.94, a = i * 2.39996; const p = bellAt(q, lobes, a, v, 0.002), z = R * (0.022 + 0.026 * hash(i * 3.1)); const n = bellAt(q, 0, a, v, 0.05).sub(bellAt(q, 0, a, v, 0)).normalize(), x = new Vector3(0, 1, 0).cross(n); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); ball(k.sink('mark'), new Matrix4().makeBasis(x, n, new Vector3().crossVectors(x, n)).scale(new Vector3(z, z * 0.3, z)).setPosition(p), bellSkin(k, a, v), { rows: 4, cols: 8 }); }
  else if (pat === 'veined') for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = trail(k, q, lobes, 10, (f) => [a + 0.03 * Math.sin(f * 9 + i), lerp(0.2, 0.985, f)], -0.03 * R); sweep(k.sink('lamp'), r.pts, (f) => R * lerp(0.007, 0.012, f), r.skin, { cols: 5, caps: true }); }
  else if (pat === 'ringed') for (const v of [0.4, 0.62, 0.8]) piece(k, 'mark', q, lobes, 0, TAU, (i) => v + 0.075 * (i - 0.5), 2, C, 0.004);
  // lights along the rim: or what sees with, one between every two threads
  if (glow) for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * TAU; k.bead('lamp', bellAt(q, lobes, a, 0.985, 0.012 * R), R * (i % 3 ? 0.022 : 0.036), bellSkin(k, a, 0.985), { rows: 5, cols: 8 }); }
  if (box) for (const a of [0, 1, 2, 3].map((i) => i * Math.PI * 0.5)) if (a || t.options.face !== 'friendly') k.bead('gaze', bellAt(q, 0, a, 0.88, 0.004), R * 0.05, bellSkin(k, a, 0.88), { rows: 6, cols: 9 });
  // four horseshoes on its stomach
  for (let i = 0; i < 4; i++) {
    const w = (i + 0.5) * Math.PI * 0.5, c = new Vector3(Math.sin(w), 0, Math.cos(w)).multiplyScalar((box ? 0.24 : 0.25) * R), n = 14, r = 0.125 * R * k.b('hearts');
    const pts = Array.from({ length: n + 1 }, (_, j) => { const a = w + Math.PI + lerp(0.62, TAU - 0.62, j / n), p = c.clone().add(new Vector3(Math.sin(a) * r, 0, Math.cos(a) * r)); return p.setY(q.rim + 0.6 * H + 0.17 * H * Math.sqrt(Math.max(0.04, 1 - (p.x * p.x + p.z * p.z) / (0.42 * R) ** 2)) + 0.02 * R); });
    sweep(k.sink('heart'), pts, (f) => 0.034 * R * k.b('hearts') * (0.75 + 0.25 * Math.sin(f * 40)), k.on('Crown'), { cols: 7, caps: true });
  }
}
/** A bladder with a sail on it, pleated, its edge in another colour. */
function sailor(k: Kit, q: Plan): void {
  const n = k.n(22), F = (i: number) => bladder(q, clamp(i / n, 0.004, 0.996)), skin = k.on('Crown'), up = new Vector3(0, 1, 0);
  for (const [ch, z] of [['bell', 1], ['bell', 0.93]] as const) sweep(k.sink(ch), Array.from({ length: n + 1 }, (_, i) => F(i).p), (f) => { const r = bladder(q, clamp(f, 0.004, 0.996)).r; return [r[0] * z, r[1] * z]; }, skin, { cols: k.n(24), caps: true, up });
  const R = q.R, C = k.n(76), rows = 5, at = (u: number, v: number): Vector3 => { const f = lerp(0.1, 0.86, u), b = bladder(q, f), h = 0.3 * R * q.b('crest') * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.9)), 0.7); return b.p.clone().add(new Vector3(0.05 * R * Math.sin(u * TAU * 7) * v * v, b.r[0] * 0.97 + h * v, 0.05 * R * v)); };
  for (const g of [1, -1]) {
    const P: number[] = [], H: number[] = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= C; j++) { const p = at(j / C, i / rows); P.push(p.x + g * 0.004, p.y, p.z); H.push(g, 0, 0); }
    addGrid(k.sink('bell'), rows + 1, C + 1, Float32Array.from(P), () => skin, { hint: Float32Array.from(H) });
  }
  sweep(k.sink('mark'), Array.from({ length: C + 1 }, (_, j) => at(j / C, 1)), 0.026 * R, skin, { cols: 6, caps: true });
  // (its pleats)
  for (let i = 1; i < 13; i++) sweep(k.sink('mark'), Array.from({ length: 6 }, (_, j) => at(i / 13, j / 5)), 0.009 * R, skin, { cols: 5 });
  for (const f of [0.2, 0.36, 0.52, 0.68]) { const b = bladder(q, f); if (k.traits.options.light === 'glow') for (const g of [1, -1]) k.bead('lamp', b.p.clone().add(new Vector3(g * b.r[1] * 0.98, -b.r[0] * 0.1, 0)), 0.03 * R, skin, { rows: 5, cols: 8 }); }
}
/** What hangs from the rim: `mane` times as many threads as it has bones for, each going with the two chains it hangs between. */
function strands(k: Kit, q: Plan): void {
  const s = skelOf(k), chains = s.arms.filter((a) => a.kind === 'arm'), t = k.traits, sail = q.form === 'float', per = Math.max(1, Math.round(3 * k.b('mane'))), curly = t.options.threads === 'coiled', R = q.R, thick = k.b('stout') * (curly ? 1.1 : 1);
  if (q.form === 'box') return;
  chains.forEach((a, i) => {
    const b = chains[(i + 1) % chains.length];
    for (let j = 0; j < per; j++) {
      const id = i * 31 + j, bunch = k.b('mane') > 2.5, u = clamp((j + 0.5) / per + 0.3 * (hash(id * 1.3) - 0.5) / per, 0, 1), g = bunch ? lerp(0.5, u, 0.72) : u, w = sail ? 0.5 * g : g, l = (0.72 + 0.36 * hash(id * 2.1)) * (j % 3 === 1 ? 0.78 : 1), N = curly ? 46 : 14, inset = bunch ? 0.72 + 0.3 * hash(id * 4.7) : 0.99;
      const pts: Vector3[] = [], skins: Skin[] = [], way = lerp(a.way, a.way + 360 / chains.length, g) * (Math.PI / 180);
      for (let e = 0; e <= N; e++) {
        const f = (e / N) * Math.min(1, l), A = s.place(a, f).p, B = s.place(b, f).p, p = sail ? A.clone().lerp(B, w) : new Vector3();
        if (!sail) { const rr = lerp(Math.hypot(A.x, A.z), Math.hypot(B.x, B.z), g) * inset; p.set(Math.sin(way) * rr, lerp(A.y, B.y, g) + (f < 0.001 ? 0.01 : 0) + 0.25 * q.H * (1 - inset) * (1 - f), Math.cos(way) * rr); }
        // (each with a way of its own)
        p.x += 0.022 * Math.sin(f * (5 + 4 * hash(id)) + id) * Math.min(1, f * 5);
        p.z += 0.022 * Math.cos(f * (4 + 5 * hash(id * 1.9)) + id * 2) * Math.min(1, f * 5);
        if (curly) { const c = f * TAU * 9 + id, z = 0.017 * Math.min(1, f * 8) * (1 - 0.5 * f); p.x += Math.cos(c) * z; p.z += Math.sin(c) * z; }
        const o = new Float32Array(BONE_COUNT);
        s.skinOf(a, f, o, 1 - w);
        s.skinOf(b, f, o, w);
        pts.push(p);
        skins.push(o);
      }
      sweep(k.sink('thread'), pts, (f) => thick * lerp(0.0066, 0.0026, f) * (bunch ? 1.25 : 1) * (R / 0.3) ** 0.5, (_p, f) => skins[Math.round(f * N)], { cols: 5, caps: true });
    }
  });
}
/** The four long frills round its mouth: a ribbon ruffled down both its edges, narrower to its end. */
function ribbons(k: Kit, q: Plan): void {
  const s = skelOf(k), R = q.R, wide = 0.2 * R * k.b('frill'), rows = k.n(96), cols = 10, turns = 4 + 3.4 * k.b('lips');
  if (k.traits.options.home === 'garden') return florets(k, q);
  for (const a of s.arms) if (a.kind === 'lip') {
    const at = (f: number, u: number): Vector3 => { const c = s.place(a, f), e = 2 * u - 1, w = wide * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, f * 1.5 + 0.12))) * (1 - 0.72 * f * f), th = TAU * turns * f + (e > 0 ? 0 : 2.1) + a.i, much = Math.abs(e) ** 1.7 * wide * 0.26 * Math.min(1, f * 6);
      // (its edge goes round in loops, as lace does, and not up and down)
      return c.p.clone().addScaledVector(c.x, e * w * (0.86 + 0.12 * Math.sin(TAU * 1.7 * f + a.i)) + Math.sign(e) * much * 0.5 * Math.cos(th * 2 + 0.7)).addScaledVector(c.u, much * Math.sin(th) + wide * 0.34 * (1 - e * e)); };
    const grid = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_c, j) => at(i / rows, j / cols)));
    const nor = grid.map((r, i) => r.map((_, j) => grid[Math.min(rows, i + 1)][j].clone().sub(grid[Math.max(0, i - 1)][j]).cross(r[Math.min(cols, j + 1)].clone().sub(r[Math.max(0, j - 1)])).normalize()));
    for (const g of [1, -1]) k.coat(g > 0 ? 'lip' : 'lipIn', (sink) => {
      const P: number[] = [], H: number[] = [];
      grid.forEach((r, i) => r.forEach((p, j) => { const n = nor[i][j]; P.push(p.x + n.x * g * 0.003, p.y + n.y * g * 0.003, p.z + n.z * g * 0.003); H.push(n.x * g, n.y * g, n.z * g); }));
      addGrid(sink, rows + 1, cols + 1, Float32Array.from(P), (i) => s.skinOf(a, i / rows), { hint: Float32Array.from(H) });
    });
    for (const j of [0, cols]) sweep(k.sink('frill'), grid.map((r) => r[j]), (f) => 0.02 * R * (1 - 0.4 * f), (_p, f) => s.skinOf(a, f), { cols: 5, caps: true });
    if (k.traits.options.light === 'glow') for (let i = 0; i < 7; i++) k.bead('lamp', at(0.1 + i * 0.13, 0.5), 0.022 * R, s.skinOf(a, 0.1 + i * 0.13), { rows: 5, cols: 7 });
  }
}
/** Its arms where it lies on its back and grows a garden: florets on a stalk, thick with what lives in them. */
function florets(k: Kit, q: Plan): void {
  const s = skelOf(k), R = q.R, z = k.b('frill') ** 0.5;
  for (const a of s.arms) if (a.kind === 'lip') for (let i = 0; i < 17; i++) {
    const f = lerp(0.16, 1, (i + 0.4 * hash(i * 1.9)) / 16.6), c = s.place(a, f), g = i % 3 === 2 ? 0 : i % 3 ? 1 : -1, off = (g ? 0.115 : 0.07) * R * z * (1.15 - 0.5 * f), r = 0.074 * R * z * (0.85 + 0.45 * hash(i * 3.3 + a.i)) * (1.1 - 0.3 * f), skin = s.skinOf(a, f);
    const at = c.p.clone().addScaledVector(c.x, g * off).addScaledVector(c.u, g ? 0.015 * R : off);
    k.coat(i % 4 === 1 ? 'lipIn' : 'lip', (sink) => { ball(sink, new Matrix4().makeScale(r, r, r).setPosition(at), skin, { rows: 7, cols: k.n(10) }); });
    // (a tip or two on each, pale: the arm's own mouths)
    for (let j = 0; j < 4; j++) { const w = j * 2.4 + i, e = 0.5 * hash(i + j * 2.7), n = c.x.clone().multiplyScalar((g || 0.2) * 0.8).addScaledVector(c.u, 0.5 + e).addScaledVector(c.d, 0.7 * Math.sin(w)).addScaledVector(c.x, 0.5 * Math.cos(w)).normalize(); ball(k.sink('frill'), new Matrix4().makeScale(r * 0.3, r * 0.3, r * 0.3).setPosition(at.clone().addScaledVector(n, r * 0.95)), skin, { rows: 4, cols: 6 }); }
  }
}
/** For a story: two eyes, a smile, and it is somebody. */
function face(k: Kit, t: Traits, q: Plan): void {
  const e = eyeAt(t), sail = q.form === 'float', r = (sail ? 0.095 : q.form === 'box' ? 0.17 : 0.125) * q.R;
  k.eye({ at: e.toArray() as V3, r, dir: sail ? [0.86, 0.1, 0.5] : [0.3, 0.05, 0.95], iris: 0.86, pupil: 0.66, lid: 6, slant: 6, rim: 0 });
  if (sail) return;
  const s = trail(k, q, 0, 12, (f) => [lerp(-0.17, 0.17, f), 0.77 + 0.05 * Math.sin(Math.PI * f)], 0.006);
  sweep(k.sink('gaze'), s.pts, (f) => q.R * 0.017 * (0.5 + Math.sin(Math.PI * f)), s.skin, { cols: 6, caps: true });
}

function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const q = plan(t), a = armOf(p);
  if (p.on === 'lid') { p.set(c.bell).mix(c.pale, 0.25); return; }
  if (p.on === 'lip' || p.on === 'lipIn') { p.set(c.lips).mix(c.pale, 0.55 * edge(noise(p.x, p.y, p.z, 0.05, t.seed), 0.5, 0.25)).tone(p.on === 'lip' ? 1 : 0.86); p.mix(c.dark, 0.3 * (1 - edge(p.y - q.rim, -0.25 * q.lips, 0.1))); return; }
  p.set(c.skin);
  if (a >= 0 && q.form !== 'box') { if (q.form === 'bell' && a >= 16) p.set(c.lips).mix(c.dark, 0.35).mix(c.pale, 0.5 * edge(((p.along / 0.05) % 1 + 1) % 1, 0.5, 0.12)); else p.set(c.thread).mix(c.dark, 0.55 * edge(((p.along / 0.05) % 1 + 1) % 1, 0.52, 0.1)); return; }
  if (a >= 0) { p.mix(c.dark, 0.6 * edge(((p.along / 0.045) % 1 + 1) % 1, 0.5, 0.12) * edge(p.s, 0.2, 0.06)); return; }
  p.mix(c.dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.09, t.seed), 0.5, 0.08)).mix(c.pale, spots(p, 0.04, 0.24, t.seed + 3));
  if (p.part === 'stalk') p.mix(c.lips, 0.6);
}

// ---- its clips -----------------------------------------------------------------------------------------------------------------------------------------
/** In the water, its bell up, whatever it does at home. */
const afloat = (m: Moment, at: number, much: number): void => { m.float = true; m.y += m.style.hover; hangs(m, at, much); };
const CLIPS: Record<string, AnimalClip> = {
  // it has no voice: it fills up, and there is a bubble
  Call: clip('Bloop', 'voice', 2.4, false, (p, t, u, _a, m) => {
    m.ease(u, 0.5);
    const k = keys(t, [[0, 0], [0.55, 1], [0.66, 1.05], [0.82, -0.3], [1.2, 0.08], [1.6, 0], [2.4, 0]]), over = m.style.over, top = over ? m.skel.high * 0.3 : m.skel.high + m.style.hover + 0.1, z = over ? 0.1 : 0.3;
    m.each((a) => void a.lift((f) => 14 * k * f + 6 * k), 'rim');
    grow(p, 'Crown', 1 + 0.07 * k, 1 + 0.14 * k, 1 + 0.07 * k);
    m.y -= 0.02 * k;
    const g = hold(t, 0.62, 0.8, 1.9, 2.05), g2 = hold(t, 0.8, 0.95, 2.1, 2.3);
    m.toss('Bubble', [0.02 * wave(t * 1.3), top + 0.34 * ramp(t, 0.6, 2.4), z], g * 1.2);
    m.toss('Bubble2', [0.09 + 0.02 * wave(t * 1.7), top + 0.02 + 0.26 * ramp(t, 0.8, 2.4), z - 0.04], g2 * 0.6);
    p.blink(0.7 * hold(t, 0.5, 0.62, 0.75, 0.95));
  }, { marks: { call: 0.64 } }),
  Pulse: clip('Beat', 'water', 2.2, true, (p, _t, u, _a, m) => {
    afloat(m, u, 0.6);
    beat(m, u, 1.15);
    m.y += 0.05 * keys(u, [[0, -0.5], [0.12, -0.45], [0.36, 0.5], [0.52, 0.55], [1, -0.5]]);
    p.roll += 2.5 * wave(u + 0.3);
  }),
  Drift: clip('Let the tide do it', 'water', 9, true, (p, t, u, _a, m) => {
    afloat(m, u * 2, 1.35);
    beat(m, u * 3, 0.22);
    p.up += 9 * wave(u) + 4;
    p.roll += 11 * wave(u + 0.27);
    p.left += 12 * wave(u + 0.5);
    m.x += 0.06 * wave(u + 0.1);
    m.y += 0.05 * wave(u * 2 + 0.3);
    // (all of it leaning the same way, as weed does)
    m.each((a) => void a.lift((f) => -(16 + 9 * wave(u - 0.2 * f)) * a.ahead * f).bend((f) => 22 * a.left * f), 'arm');
    p.blink(Math.max(0.35, blinks(t, 2.4, 6.1)));
  }),
  Sink: clip('Sink like a parachute', 'water', 4, false, (p, t, u, _a, m) => {
    const k = ramp(t, 0.5, 3.6), open = hold(t, 0.1, 0.7, 3, 3.9);
    afloat(m, t * 0.4, 1);
    m.each((a) => void a.lift((f) => (15 + 14 * f) * open), 'rim');
    grow(p, 'Crown', 1 + 0.05 * open, 1 - 0.1 * open, 1 + 0.05 * open);
    // what hangs from it stays up a little longer than it does
    m.each((a) => void a.lift((f) => 42 * open * (1 - k) * f), 'arm');
    p.roll += 7 * wave(t * 0.55) * open;
    p.up += 5 * wave(t * 0.4 + 0.2) * open;
    if (m.style.over) m.y += 0; else m.hide(k, 0);
    if (k > 0.5) m.float = false;
    p.blink(0.4 * open);
  }),
  Wobble: clip('Like a pudding', 'tricks', 2.6, false, (p, t, u, _a, m) => {
    m.ease(u, 0.3);
    // somebody has poked it
    const k = hold(t, 0.2, 0.28, 0.34, 0.5), w = t > 0.3 ? damped(t - 0.3, 2.6, 1.5) * ramp(t, 0.3, 0.42) * (1 - ramp(t, 2, 2.6)) : 0, v = t > 0.3 ? damped(t - 0.42, 2.6, 1.5) * ramp(t, 0.3, 0.5) * (1 - ramp(t, 2, 2.6)) : 0;
    p.roll += 9 * w - 8 * k;
    p.turn('Crown', 0, 0, 20 * w - 18 * k);
    grow(p, 'Crown', 1 - 0.13 * v + 0.05 * k, 1 + 0.2 * v - 0.18 * k, 1 - 0.13 * v + 0.05 * k);
    m.each((a) => void a.lift((f) => (12 + 16 * f) * v).bend((f) => 14 * w * f * a.ahead), 'rim');
    m.each((a) => void a.sweep(30 * v * (a.h > 0.5 ? 1 : 0.7), 0.1), 'arm');
    p.blink(0.9 * hold(t, 0.22, 0.32, 0.5, 0.8));
  }),
  Parasol: clip('Twirl like a parasol', 'tricks', 3, true, (p, _t, u, _a, m) => {
    afloat(m, u * 2, 0.35);
    // everything it has wrung to a handle, the bell open over it and tipped a little, for show
    p.roll += 13;
    p.turn('Body', 0, 360 * u, 0);
    m.each((a) => void a.lift((f) => 20 + 12 * f + 4 * wave(u * 3)), 'rim');
    m.each((a) => void a.flat(-104, 1).lift((f) => 14 * smoothstep(0.35, 0.9, f)).bend((f) => 34 * (1 - f)), 'arm');
    m.each((a) => void a.flat(-92, 1).bend(20), 'lip');
    m.y += 0.03 * wave(u * 2);
    p.blink(0.3);
  }),
  Somersault: clip('Head over nothing', 'tricks', 3.2, false, (p, t, u, _a, m) => {
    m.ease(u, 0.7 * (1 - hold(t, 0.2, 0.5, 2.4, 3)));
    const s = keys(t, [[0, 0], [0.45, 10], [0.7, -20], [1.4, -200], [2, -330], [2.35, -368], [2.7, -358], [3.2, -360]]), k = hold(t, 0.4, 0.8, 2, 2.6), over = m.style.over;
    if (over) m.to(hold(t, 0, 0.45, 2.4, 3.1), (b) => { b.float = true; b.y += 0.08; b.p.roll += 180; hangs(b, u * 2, 0.6, 7, 1); });
    m.float = true;
    p.up += s;
    m.y += 0.14 * hold(t, 0.45, 1.1, 1.5, 2.4);
    m.z += 0.07 * wave(clamp((t - 0.6) / 1.7, 0, 1)) * k;
    m.each((a) => void a.lift((f) => -(18 + 34 * f) * (squeeze((t - 0.45) / 0.9) * hold(t, 0.4, 0.5, 2, 2.3))), 'rim');
    // (its threads come round after it)
    m.each((a) => void a.lift((f) => -46 * k * f * a.ahead).bend((f) => 40 * k * f * a.left), 'arm');
    p.blink(0.5 * k);
  }),
};

// ---- what it wears -------------------------------------------------------------------------------------------------------------------------------------
const at3 = (m: Matrix4, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyMatrix4(m);
/** Whatever its form, the outside of it: `a` round it (0 ahead, on to its left), `v` 0 on top to 1 at its edge. */
function hull(q: Plan, lobes: number, a: number, v: number, out = 0): Vector3 {
  if (q.form !== 'float') return bellAt(q, lobes, a, v, out);
  const b = bladder(q, clamp(0.5 + 0.5 * Math.cos(a), 0.004, 0.996)), e = lerp(1.35, -0.75, v), s = clamp(Math.sin(a) * 5, -1, 1);
  return new Vector3((b.r[1] + out) * Math.cos(e) * s, b.p.y + (b.r[0] + out) * Math.sin(e), b.p.z + out * Math.cos(a));
}
const hullSkin = (k: Kit, q: Plan, a: number, v: number): Skin => (q.form === 'float' ? k.on('Crown') : bellSkin(k, a, v));
/** The frame of a thing laid on it there: +Z out, +Y up along it. */
function seat(q: Plan, a: number, v: number, out = 0): Matrix4 {
  const p = hull(q, 0, a, v, out), x = hull(q, 0, a + 0.06, v).sub(hull(q, 0, a - 0.06, v)).normalize(), y = hull(q, 0, a, v - 0.03).sub(hull(q, 0, a, Math.min(1, v + 0.03)));
  y.addScaledVector(x, -y.dot(x)).normalize();
  return new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)).setPosition(p);
}
/** A scallop's shell of height `z` on a frame: its hinge at the origin, its fan up +Y, its ribs on +Z. */
export function shell(k: Kit, channel: string, m: Matrix4, z: number, skin: Skin): void {
  const fn = (u: number, v: number, o: Vector3, f: number) => { const a = (u - 0.5) * 2.45, rib = Math.abs(Math.cos(a * 5.2)), l = z * v * (0.86 + 0.14 * Math.cos(a) + 0.09 * rib * v); return o.set(Math.sin(a) * l * 1.02, Math.cos(a) * l, f > 0 ? z * (0.3 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) * Math.cos(a * 0.9) + 0.085 * rib * v) : -0.02 * z).applyMatrix4(m); };
  const n = new Vector3(0, 0, 1).transformDirection(m);
  for (const f of [1, -1]) sheet(k.sink(channel), f > 0 ? 6 : 2, k.n(f > 0 ? 30 : 16), (u, v, o) => void fn(u, Math.max(0.03, v), o, f), () => skin, n.clone().multiplyScalar(f));
  // the two ears at its hinge
  block(k.sink(channel), shift(m, 0, z * 0.04, z * 0.07), [z * 0.62, z * 0.16, z * 0.14], skin);
}
/** A bow on a frame, `z` from its knot to its end, two loops and two tails. */
export function bow(k: Kit, silk: string, trim: string, m: Matrix4, z: number, skin: Skin, tails = true): void {
  const out = new Vector3(0, 0, 1).transformDirection(m);
  const wing = (fn: (u: number, v: number, o: Vector3, f: number) => Vector3) => {
    for (const f of [1, -1]) sheet(k.sink(silk), 7, 10, (u, v, o) => void fn(u, v, o, f), () => skin, out.clone().multiplyScalar(f));
    k.cord(trim, [[0, 0], [0.5, 0], [0.94, 0], [1, 0.08], [1, 0.3], [1, 0.5], [1, 0.7], [1, 0.92], [0.94, 1], [0.5, 1], [0, 1]].map(([v, u]) => fn(u, v, new Vector3(), 0)), z * 0.03, skin, { cols: 5 });
  };
  for (const g of [1, -1]) {
    wing((u, v, o, f) => { const e = Math.pow(v, 0.7), H = lerp(0.1, 0.45, e), pleat = 0.035 * Math.cos((u - 0.5) * 19) * (1 - 0.75 * v); return o.set(g * z * v, (u - 0.5) * 2 * H * z + 0.05 * z * v, (0.17 * Math.sin(Math.PI * v) * (1 - (2 * u - 1) ** 2) * f + pleat + f * 0.02) * z).applyMatrix4(m); });
    if (tails) wing((u, v, o, f) => o.set((g * (0.1 + 0.42 * v) + (u - 0.5) * lerp(0.16, 0.34, v)) * z, (-0.05 - 0.86 * v - 0.1 * v * (g > 0 ? 1 : 0.2) + 0.1 * v * Math.abs(u - 0.5)) * z, (-0.03 + 0.05 * Math.sin(v * 7 + g) + f * 0.012) * z).applyMatrix4(m));
  }
  k.bead(silk, at3(m, 0, 0, z * 0.06), [z * 0.15, z * 0.18, z * 0.14], skin, { rows: 7, cols: 12 });
}

const BULBS = ['red', 'gold', 'green', 'blue'];
const WEAR: WearDef[] = [
  {
    id: 'jellyfish-lights', label: 'Fairy lights', about: 'Twelve hooks, twenty-four bulbs, and a plug it has never found a hole for.', slot: 'back',
    channels: { cable: { kind: 'plastic', color: '#2f4a3a' }, cap: { kind: 'plastic', color: '#24332c' }, red: { kind: 'glow', color: '#ff6a5c' }, gold: { kind: 'glow', color: '#ffd25c' }, green: { kind: 'glow', color: '#7df08a' }, blue: { kind: 'glow', color: '#6cc4ff' }, pin: { kind: 'metal', color: '#c9ced6' } },
    build(k) {
      const q = plan(k.traits), R = q.R, n = 12, N = k.n(96), v = q.form === 'float' ? 0.7 : 0.8, sag = 0.12 * R;
      const at = (f: number): Vector3 => { const u = (f * n) % 1; return hull(q, 0, f * TAU, v, 0.02 * R + 0.025 * R * Math.sin(Math.PI * u)).add(new Vector3(0, -sag * Math.sin(Math.PI * u), 0)); }, skin = (f: number) => hullSkin(k, q, f * TAU, v + 0.05);
      sweep(k.sink('cable'), Array.from({ length: N }, (_, i) => at(i / N)), 0.011 * R, (_p, f) => skin(f), { closed: true, cols: 6 });
      for (let i = 0; i < n; i++) k.bead('cap', at(i / n), 0.024 * R, skin(i / n), { rows: 5, cols: 7 });
      for (let i = 0; i < n * 2; i++) {
        const f = (Math.floor(i / 2) + (i % 2 ? 0.7 : 0.3)) / n, p = at(f), s = skin(f), m = seat(q, f * TAU, v).setPosition(p), d = shift(m, 0, 0, 0.012 * R, 0, 0, i % 2 ? 7 : -7);
        lathe(k.sink('cap'), [[0.026, -0.055], [0.03, -0.012], [0.02, 0.012], [0, 0.016]].map(([x, y]) => [x * R, y * R] as [number, number]), d, s, { cols: 8 });
        lathe(k.sink(BULBS[i % 4]), [[0, -0.165], [0.02, -0.15], [0.041, -0.105], [0.036, -0.068], [0.022, -0.045]].map(([x, y]) => [x * R, y * R] as [number, number]), d, s, { cols: 10 });
      }
      // its end, with the plug, trails behind
      const s = skin(0.5), e = at(0.5), P = [e, e.clone().add(new Vector3(0.02 * R, -0.16 * R, -0.05 * R)), e.clone().add(new Vector3(-0.03 * R, -0.34 * R, -0.08 * R)), e.clone().add(new Vector3(0.02 * R, -0.5 * R, -0.06 * R))];
      k.cord('cable', P, 0.011 * R, s, { cols: 6 });
      const m = new Matrix4().setPosition(P[3]);
      lathe(k.sink('cap'), [[0, -0.11], [0.05, -0.11], [0.056, -0.09], [0.05, -0.02], [0.022, 0.01], [0.016, 0.05], [0, 0.05]].map(([x, y]) => [x * R, y * R] as [number, number]), m, s, { cols: 10 });
      for (const g of [1, -1]) block(k.sink('pin'), shift(m, g * 0.024 * R, -0.14 * R, 0), [0.012 * R, 0.07 * R, 0.022 * R], s);
    },
  },
  {
    id: 'jellyfish-lampshade', label: 'Lampshade', about: 'From a parlour that sank. It has kept the tassels and the chain that turns it on.', slot: 'back',
    channels: { shade: { kind: 'cloth', color: '#d8a24a' }, braid: { kind: 'cloth', color: '#8a3b2e' }, tassel: { kind: 'cloth', color: '#f0dca8' }, brass: { kind: 'metal', color: '#c9a24a' } },
    build(k) {
      const q = plan(k.traits), R = q.R, sail = q.form === 'float', v0 = sail ? 0.3 : 0.3, v1 = sail ? 0.86 : 0.94, ribs = 12, N = k.n(ribs * 6), rows = 8;
      const at = (a: number, v: number, off = 0): Vector3 => { const pane = Math.abs(Math.sin((a * ribs) / 2)), low = smoothstep(0.7, 1, (v - v0) / (v1 - v0)); return hull(q, 0, a, v, (0.045 + off) * R + 0.02 * R * (1 - pane) + 0.05 * R * low).add(new Vector3(0, -0.05 * R * pane * low, 0)); };
      for (const f of [0, -0.02]) {
        const P = new Float32Array((rows + 1) * N * 3), H = new Float32Array(P.length), S: Skin[] = [];
        for (let i = 0; i <= rows; i++) for (let j = 0; j < N; j++) { const a = (j / N) * TAU, v = lerp(v0, v1, i / rows), p = at(a, v, f), o = at(a, v, f + 0.1).sub(p).multiplyScalar(f ? -1 : 1), e = (i * N + j) * 3; P.set([p.x, p.y, p.z], e); H.set([o.x, o.y + 1e-5, o.z], e); S.push(hullSkin(k, q, a, v)); }
        addGrid(k.sink('shade'), rows + 1, N, P, (i, j) => S[i * N + j], { closed: true, hint: H });
      }
      const ringAt = (v: number, r: number, ch: string, off = 0) => sweep(k.sink(ch), Array.from({ length: N }, (_, j) => at((j / N) * TAU, v, off)), r * R, (_p, f) => hullSkin(k, q, f * TAU, v), { closed: true, cols: 6 });
      ringAt(v0, 0.026, 'braid');
      ringAt(v0 + 0.05, 0.012, 'tassel', 0.008);
      ringAt(v1, 0.028, 'braid');
      ringAt(v1 - 0.05, 0.012, 'tassel', 0.008);
      // the wires under the cloth, sewn over with braid
      for (let i = 0; i < ribs; i++) { const a = (i / ribs) * TAU; sweep(k.sink('braid'), Array.from({ length: 9 }, (_, j) => at(a, lerp(v0, v1, j / 8), 0.006)), 0.012 * R, (_p, f) => hullSkin(k, q, a, lerp(v0, v1, f)), { cols: 5 }); }
      for (let i = 0; i < ribs * 2; i++) {
        const a = ((i + 0.5) / (ribs * 2)) * TAU, m = new Matrix4().setPosition(at(a, v1)), s = hullSkin(k, q, a, v1), z = R * (i % 2 ? 0.8 : 1);
        k.bead('braid', at3(m, 0, -0.045 * R, 0), 0.024 * R, s, { rows: 5, cols: 7 });
        lathe(k.sink('tassel'), [[0, -0.2], [0.032, -0.2], [0.028, -0.13], [0.02, -0.085], [0.024, -0.07], [0.012, -0.05], [0, -0.05]].map(([x, y]) => [x * z, y * z] as [number, number]), m, s, { cols: 9, warp: (p, w, j) => { if (j < 3) p.multiplyScalar(1 + (j < 2 ? 0.07 : 0.03) * Math.sin(w * 4)); } });
      }
      // the chain that turns it on
      const s = hullSkin(k, q, 0.3, v1), p = at(0.3, v1, -0.05), n = 11;
      for (let i = 0; i < n; i++) k.bead('brass', p.clone().add(new Vector3(0, -(0.03 + i * 0.034) * R, 0)), 0.014 * R, s, { rows: 4, cols: 6 });
      lathe(k.sink('brass'), [[0, -0.1], [0.03, -0.09], [0.036, -0.06], [0.014, 0], [0, 0.005]].map(([x, y]) => [x * R, y * R] as [number, number]), new Matrix4().setPosition(p.clone().add(new Vector3(0, -(0.03 + n * 0.034) * R, 0))), s, { cols: 10 });
    },
  },
  {
    id: 'jellyfish-crown', label: 'Crown of shells', about: 'Seven scallops, seven pearls. Queen of everything between here and the buoy.', slot: 'head', for: ['jellyfish', 'octopus', 'starfish'],
    channels: { band: { kind: 'metal', color: '#d9b04a' }, shell: { kind: 'plastic', color: '#f2b8a6' }, pale: { kind: 'plastic', color: '#fbe9d2' }, pearl: { kind: 'plastic', color: '#f4f1ec' } },
    build(k) {
      const a = k.need('hat'), R = a.r * 0.82, s = k.on(a.bone), m = k.stand('hat', { up: -R * 0.06 }), L = (ch: string, p: [number, number][]) => lathe(k.sink(ch), p.map(([x, y]) => [x * R, y * R] as [number, number]), m, s, { cols: k.n(34) });
      L('band', [[0.96, -0.1], [1.04, -0.08], [1.07, 0], [1.05, 0.2], [0.98, 0.22], [0.95, 0.1], [0.96, -0.1]]);
      hoop(k, 'band', m, R * 1.06, R * 0.2, R * 0.035, s, 34);
      hoop(k, 'band', m, R * 1.07, R * -0.05, R * 0.035, s, 34);
      for (let i = 0; i < 7; i++) {
        const w = (i / 7) * 360, big = i === 0 ? 1.22 : 1;
        shell(k, i % 2 ? 'pale' : 'shell', shift(shift(m, 0, R * 0.17, 0, 0, w), 0, 0, R * 1.0, 9), R * 0.62 * big, s);
        k.bead('pearl', at3(shift(m, 0, R * 0.08, 0, 0, w), 0, 0, R * 1.1), R * 0.085, s, { rows: 6, cols: 9 });
        const g = shift(m, 0, R * 0.3, 0, 0, w + 180 / 7);
        k.spike('band', [at3(g, 0, -R * 0.1, R * 1.03), at3(g, 0, R * 0.12, R * 1.08), at3(g, 0, R * 0.3, R * 1.14)], R * 0.035, s, { tip: 0.6, cols: 6 });
        k.bead('pearl', at3(g, 0, R * 0.36, R * 1.16), R * 0.1, s, { rows: 6, cols: 9 });
      }
    },
  },
  {
    id: 'jellyfish-bow', label: 'Silk bow', about: 'So that everybody knows which side is the front.', slot: 'face',
    channels: { silk: { kind: 'cloth', color: '#d8486a' }, trim: { kind: 'cloth', color: '#ffe3ea' } },
    build(k) {
      const q = plan(k.traits), v = q.form === 'float' ? 0.55 : q.form === 'box' ? 0.95 : 0.97;
      bow(k, 'silk', 'trim', shift(seat(q, 0, v), 0, 0, 0.05 * q.R, q.form === 'float' ? -14 : -4), q.R * (q.form === 'box' ? 0.42 : 0.27), hullSkin(k, q, 0, v));
    },
  },
  {
    id: 'jellyfish-charms', label: 'Wind chimes', about: 'Shells, bells and sea glass on ribbons. You hear it coming, which is only fair.', slot: 'feet',
    channels: { ribbon: { kind: 'cloth', color: '#f0e2c0' }, shell: { kind: 'plastic', color: '#f2b8a6' }, bell: { kind: 'metal', color: '#d9b04a' }, glass: { kind: 'plastic', color: '#6cc0b0' } },
    build(k) {
      const s = skelOf(k), q = plan(k.traits), z = clamp(q.R, 0.16, 0.34);
      for (const [i, a] of s.arms.filter((x) => x.kind === 'arm').entries()) {
        const end = q.form === 'box' ? 0.9 : 0.62 + 0.3 * hash(i * 1.7), skin = (f: number) => s.skinOf(a, f);
        if (q.form !== 'box') k.cord('ribbon', Array.from({ length: 13 }, (_, j) => s.place(a, (j / 12) * end).p), 0.012 * z, (p: Vector3) => skin(clamp(p.distanceTo(a.joint[0]) / a.long, 0, 1)), { cols: 5 });
        for (const [j, f] of [0.42, 0.5, 0.58].entries()) k.bead(j === 1 ? 'bell' : 'glass', s.place(a, f * end).p, z * (j === 1 ? 0.05 : 0.065) * (q.form === 'box' ? 1.5 : 1), skin(f * end), { rows: 6, cols: 9 });
        const c = s.place(a, end), y = c.d.clone().negate(), zed = c.u.clone().addScaledVector(y, -c.u.dot(y)).normalize(), m = new Matrix4().makeBasis(new Vector3().crossVectors(y, zed), y, zed).setPosition(c.p), g = skin(end);
        if (i % 3 === 0) shell(k, 'shell', shift(m, 0, 0, 0, 180, 180), z * 0.27, g);
        else if (i % 3 === 1) {
          lathe(k.sink('bell'), [[0.128, -0.235], [0.135, -0.22], [0.1, -0.16], [0.085, -0.07], [0.05, -0.025], [0, -0.015]].map(([x, h]) => [x * z, h * z] as [number, number]), m, g, { cols: k.n(18) });
          lathe(k.sink('bell'), [[0, -0.05], [0.075, -0.08], [0.09, -0.16], [0.128, -0.235]].map(([x, h]) => [x * z, h * z] as [number, number]), m, g, { cols: k.n(18) });
          k.bead('glass', at3(m, 0, -0.235 * z, 0), 0.04 * z, g, { rows: 5, cols: 8 });
          hoop(k, 'bell', shift(m, 0, 0.012 * z, 0, 90), 0.03 * z, 0, 0.011 * z, g, 12);
        } else for (const [e, r] of [[0.02, 0.07], [0.13, 0.095], [0.27, 0.075]]) k.bead('glass', at3(m, 0, -e * z, 0), [r * z, r * z * 0.85, r * z * 0.6], g, { rows: 6, cols: 10, turn: [0, e * 400, 20] });
      }
    },
  },
  {
    id: 'jellyfish-handle', label: 'Umbrella handle', about: 'A stick up the middle, a hook at the end of it, and nobody on the beach looks twice.', slot: 'tail',
    channels: { wood: { kind: 'leather', color: '#9a5a30' }, brass: { kind: 'metal', color: '#d9b04a' }, tie: { kind: 'cloth', color: '#c8473c' } },
    build(k) {
      const q = plan(k.traits), sail = q.form === 'float', R = q.R, z = clamp(R, 0.18, 0.34), s = k.on('Body'), top = sail ? q.y - 0.1 * R : q.rim + 0.3 * q.H, h = 0.17 * z, low = h + 0.05 * z, r = 0.052 * z;
      k.cord('wood', [[0, top, 0], [0, lerp(top, low, 0.5), 0], [0, low + 0.12 * z, 0], [0, low, 0], [0, low - 0.75 * h, 0.3 * h], [0, low - h, h], [0, low - 0.75 * h, 1.7 * h], [0, low, 2 * h], [0, low + 0.4 * h, 2.04 * h]] as V3[], r, s, { cols: 9 });
      k.bead('brass', [0, low + 0.42 * h, 2.04 * h], r * 1.25, s, { rows: 6, cols: 10 });
      const m = new Matrix4();
      for (const y of [low + 0.16 * z, low + 0.3 * z]) lathe(k.sink('brass'), [[1.05, -0.05], [1.3, -0.03], [1.3, 0.03], [1.05, 0.05]].map(([x, e]) => [x * r, e * z] as [number, number]), m.clone().setPosition(0, y, 0), s, { cols: 12 });
      // a loop of ribbon to hang it up by, and the tip that comes out on top
      const t = low + 0.3 * z;
      k.cord('tie', [[0, t, r], [0.05 * z, t - 0.12 * z, r + 0.05 * z], [0.03 * z, t - 0.3 * z, r + 0.06 * z], [-0.03 * z, t - 0.3 * z, r + 0.06 * z], [-0.05 * z, t - 0.12 * z, r + 0.05 * z], [0, t, r]] as V3[], [0.022 * z, 0.007 * z], s, { cols: 6 });
      if (sail) return;
      const c = m.clone().setPosition(0, q.rim + q.H, 0), w = k.on('Crown');
      lathe(k.sink('brass'), [[1.9, -0.06], [2, 0], [1.2, 0.05], [0.9, 0.12], [0.75, 0.42], [0, 0.46]].map(([x, e]) => [x * r, e * z] as [number, number]), c, w, { cols: 12 });
    },
  },
];

registerSpecies({
  id: 'jellyfish',
  label: 'Jellyfish',
  about: 'A bell of nothing much, lit from inside: moon jelly, lion\'s mane, sea nettle, box jelly, the upside-down one, crystal and man-of-war.',
  group: 'water',
  plan: 'tentacled',
  scale: 0.8,
  sliders: {
    bell: { label: 'Width of the bell', min: 0.6, max: 1.6 },
    dome: { label: 'Height of the bell', min: 0.45, max: 1.7 },
    threads: { label: 'Length of the threads', min: 0.3, max: 1.8 },
    mane: { label: 'How many threads', min: 0.34, max: 3 },
    stout: { label: 'Thickness of the threads', min: 0.6, max: 2 },
    lips: { label: 'Length of its frills', min: 0.3, max: 1.9 },
    frill: { label: 'Width of its frills', min: 0.4, max: 2.2 },
    hearts: { label: 'Rings in its middle', min: 0.4, max: 1.4 },
    crest: { label: 'Height of the sail', min: 0.4, max: 1.8 },
  },
  options: {
    form: { label: 'Kind', values: ['bell', 'box', 'float'] },
    rim: { label: 'Edge of the bell', values: ['smooth', 'scalloped', 'cleft'] },
    threads: { label: 'Threads', values: ['straight', 'coiled'] },
    home: { label: 'At home', values: ['adrift', 'garden'] },
    light: { label: 'Lights', values: ['none', 'glow'] },
    face: { label: 'Face', values: ['none', 'friendly'] },
  },
  patterns: ['plain', 'striped', 'rayed', 'spotted', 'veined', 'ringed'],
  shapedBy: ['pattern'],
  colors: { skin: '#e8b7d8', dark: '#b06aa8', pale: '#fbeaf6', lips: '#f0cfe6', bell: '#bcd8f2', mark: '#e9f3ff', thread: '#dfe9fb', heart: '#f08fd0', glow: '#8ff0ff', eyes: '#3a4a7a' },
  breeds: {
    moon: { label: 'Moon jelly', about: 'A saucer of moonlight with four rings in it and a short fringe.', body: { bell: 1.08, dome: 0.66, threads: 0.36, mane: 2.4, stout: 0.6, lips: 0.72, frill: 1.05 }, options: { rim: 'scalloped' } },
    lionsmane: { label: 'Lion\'s mane', about: 'A rug of fire: more hair than anything on land.', size: 2.6, body: { bell: 1.3, dome: 0.68, threads: 1.35, mane: 3, stout: 1.2, lips: 1.2, frill: 1.9 }, options: { rim: 'cleft' }, pattern: 'rayed', colors: { skin: '#c4482c', dark: '#8e2a22', pale: '#f0a05c', lips: '#d96a3a', bell: '#e8925a', mark: '#a83426', thread: '#e08a4c', heart: '#ffb35c' } },
    nettle: { label: 'Sea nettle', about: 'Gold with sixteen stripes, and frills as long as a train.', size: 1.2, body: { dome: 1.05, threads: 1.35, mane: 1, stout: 1.15, lips: 1.75, frill: 1.25 }, options: { rim: 'scalloped' }, pattern: 'striped', colors: { skin: '#e0913a', dark: '#a8501f', pale: '#ffe0a0', lips: '#fbe3bd', bell: '#f0b85a', mark: '#9c3f22', thread: '#8e2f24', heart: '#ffc766' } },
    box: { label: 'Box jelly', about: 'Four corners, four paddles, four eyes on each side of the question. Keep your distance.', size: 0.8, body: { threads: 1.4, stout: 1, hearts: 0.8 }, options: { form: 'box' }, colors: { skin: '#a9c6e8', dark: '#5f7fc0', pale: '#eef6ff', lips: '#cfe0f5', bell: '#a8d4ec', mark: '#dff2ff', thread: '#b9a6e0', heart: '#ffd98a' } },
    upsidedown: { label: 'Upside-down jelly', about: 'It lies on its back and lets a garden grow on its arms.', size: 0.7, body: { bell: 1.15, dome: 0.5, threads: 0.34, mane: 1.34, stout: 1.3, lips: 0.85, frill: 2 }, options: { home: 'garden', rim: 'scalloped' }, pattern: 'spotted', colors: { skin: '#6f8a4e', dark: '#4a5f38', pale: '#e8f0c0', lips: '#7fa05a', bell: '#c9b98a', mark: '#f4ecd0', thread: '#5fa0a0', heart: '#d8e08a' } },
    crystal: { label: 'Crystal jelly', about: 'Clear as a glass and hardly there, until somebody turns off the light.', size: 0.7, body: { bell: 0.95, dome: 1.1, threads: 0.7, mane: 1.67, stout: 0.65, lips: 1.02, frill: 0.5, hearts: 0.6 }, options: { light: 'glow' }, pattern: 'veined', colors: { skin: '#cfeee8', dark: '#8fd0c8', pale: '#ffffff', lips: '#e4fbf6', bell: '#d8f2f4', mark: '#f2ffff', thread: '#d4f4f0', heart: '#b8fff0', glow: '#6effc8' } },
    manofwar: { label: 'Man-of-war', about: 'A purple sail with a mile of trouble under it. Not one animal but a crew.', size: 1.1, body: { bell: 1.05, threads: 1.45, mane: 1, stout: 1.3 }, options: { form: 'float', threads: 'coiled' }, colors: { skin: '#5a54c0', dark: '#3a2f8a', pale: '#c08fe0', lips: '#8f6fd8', bell: '#b9a4ec', mark: '#f07fc4', thread: '#4f7fe0', heart: '#ff9ad8' } },
  },
  skeleton,
  flesh,
  paint,
  fur: null,
  lidShut: 104,
  parts,
  clips: CLIPS,
  wear: WEAR,
  bare: ['neck', 'body'],
  gaits: { amble: { time: 3.2, stride: 0.55, down: 1 }, scurry: { time: 2, stride: 0.9, down: 1 }, tiptoe: { time: 4.4, stride: 0.35, down: 1 }, pulse: { time: 3, stride: 0.8 }, jet: { time: 1.9, stride: 1.2 } },
  manner: { tempo: 0.85 },
  channels: {
    bell: { kind: 'glass', color: 'bell', opacity: 0.27 }, mark: { kind: 'glass', color: 'mark', opacity: 0.8 }, heart: { kind: 'glow', color: 'heart' }, lamp: { kind: 'glow', color: 'glow' }, gaze: { kind: 'skin', color: '#241d33' },
    thread: { kind: 'skin', color: 'thread', ink: false }, frill: { kind: 'skin', color: 'lips', ink: false }, bubble: { kind: 'glass', color: '#e6f7ff', opacity: 0.35 },
  },
});
