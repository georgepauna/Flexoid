import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, box, facing, lathe, sheet, xf } from '../../core/prims';
import { breathe, clip, gaitOf, gaze, grow, LEVEL, lie, sack, STANDING, step } from '../clips/tentacled';
import { curve, Kit, v3 } from '../kit';
import { cells, cloud, edge, noise, patches, RGB, spots, Spot, stripes } from '../paint';
import { blinks, hold, keys, ramp, wave } from '../pose';
import type { V3 } from '../skel';
import { AHEAD, Arm, armFlesh, ArmInfo, armOf, band, held, Moment, prop, ring, skelOf, sleeve, spoke, suckers, tentacled, TentSkel, web } from '../tentacled';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** An octopus up on its arms; and its kin that hang in the water with their arms ahead. */
type Form = 'octopus' | 'squid' | 'cuttlefish' | 'nautilus';
const formOf = (t: Traits): Form => (t.options.form as Form) || 'octopus';
/** The measures everything goes by. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, form = formOf(t), h = b('head') * (1 + 0.08 * t.toon), eye = (form === 'octopus' ? 0.058 : 0.056) * b('eyes') * h;
  const y = form === 'octopus' ? 0.27 * b('tall') : form === 'squid' ? 0.128 : form === 'cuttlefish' ? 0.125 : 0.153 * h;
  return { b, form, h, y, eye, long: b('arms'), R: b('stout'), sack: b('mantle') };
}
type Plan = ReturnType<typeof plan>;
/** An octopus' head and mantle: a place given about its middle as it is drawn, bigger or smaller with the head. */
const on = ({ h, y }: Plan) => (x: number, u: number, z: number): V3 => [x * h, y + (u - 0.27) * h, z * h];
/** The mantle's middle line, a sack that leans back and hangs over: how high, how far ahead, how wide; `v` 0 its neck to 1 its end. */
const SACK: [number, number, number][] = [[0.42, 0.0, 0.112], [0.52, -0.045, 0.158], [0.635, -0.125, 0.208], [0.745, -0.225, 0.214], [0.815, -0.325, 0.168], [0.845, -0.405, 0.086]];
const sackAt = (q: Plan, i: number): { p: V3; r: number } => { const [u, z, r] = SACK[i], [u0, z0] = SACK[0]; return { p: on(q)(0, u0 + (u - u0) * q.sack, z0 + (z - z0) * q.sack), r: r * q.h * (0.8 + 0.2 * q.sack) * (i ? q.b('stoutness') : 1) }; };
/** The left eye. */
function EYE(q: Plan): V3 {
  if (q.form === 'octopus') { const p = on(q)(0.098, 0.492, 0.062); return [p[0] + (q.eye - 0.058 * q.h) * 0.5, p[1] + (q.eye - 0.058 * q.h) * 0.5, p[2]]; }
  if (q.form === 'squid') return [0.07 * q.h, q.y + 0.008, 0.11];
  if (q.form === 'cuttlefish') return [0.084 * q.h, q.y + 0.032, 0.11];
  return [0.1 * q.h, q.y + 0.04 * q.h, 0.15 * q.h];
}

function skeleton(t: Traits): TentSkel {
  const q = plan(t), s = q.form === 'octopus' ? standing(q) : q.form === 'nautilus' ? housed(q) : swimming(q);
  s.pair('Eye', 'Head', EYE(q)).pair('Lid', 'Head', EYE(q)).toss('Ball1', 'Ball2', 'Ball3', 'Jar', 'Cap', 'Ink');
  Object.assign(s.roles, { head: 'Head', eye: 'Eye', lid: 'Lid' });
  return s;
}
function standing(q: Plan): TentSkel {
  const { y, long, R, h, b } = q, at = on(q), m = (i: number) => sackAt(q, i), ears = b('ears') > 0.05;
  const s = tentacled({
    body: [0, y, 0],
    style: {
      ...STANDING, low: 0.47 * y, hover: 0.55, arch: 34, land: 40, curl: 215, wind: 30,
      lumps: [{ bone: 'Body', at: [0, y - 0.03, 0], r: 0.1 * h }, { bone: 'Mantle', at: m(1).p, r: m(1).r * 0.97 }, { bone: 'Mantle2', at: m(3).p, r: m(3).r * 0.97 }, { bone: 'Mantle2', at: m(4).p, r: m(4).r * 0.97 }],
      last: ears ? flap : undefined,
    },
  });
  s.bone('Head', 'Body', at(0, 0.37, 0.02)).bone('Mantle', 'Body', at(0, 0.45, -0.02)).bone('Mantle2', 'Mantle', m(2).p).bone('Siphon', 'Body', at(0.09, 0.36, -0.03));
  if (ears) { const e = m(1).p, l = b('ears') * h; s.pair('Ear', 'Mantle', [m(1).r * 0.8, e[1] + 0.07 * h, e[2] - 0.02 * h]).pair('Ear2', 'Ear', [m(1).r * 0.8 + 0.13 * l, e[1] + 0.07 * h + 0.045 * l, e[2] - 0.03 * h]); }
  const wide = (f: number): number => 0.074 * R * (0.15 + 0.85 * Math.pow(1 - f, 1.1));
  for (const [i, way] of ring(8).entries()) {
    // a little longer or shorter each, and lying in bends of its own
    const l = 0.92 * long * (0.93 + 0.14 * hash(i * 7.3 + 2)), ph = hash(i * 3.1), lay = (f: number) => wide(f) * 0.92 + 0.004, rise = y - 0.04, out = Math.min(1.1, 0.75 + 0.25 * long) * Math.max(1, 0.55 + 0.45 * h);
    const pts: [number, number][] = [[0.045 * out, rise], [0.13 * out, rise + 0.018], [0.22 * out, rise * 0.88], [0.31 * out, rise * 0.55], [0.39 * out, Math.max(lay(0.42), rise * 0.26)]];
    for (const f of [0.52, 0.64, 0.76, 0.88, 1]) pts.push([0.39 * out + (f - 0.4) * l * 1.02, lay(f)]);
    s.arm({ way, n: 8, taper: 0.42, line: spoke(way, pts, { bow: (f) => 0.06 * l * Math.sin(TAU * (0.8 * f + ph)) * smoothstep(0.35, 0.75, f) }), girth: (f) => { const w = wide(f); return [w, w * 0.94, w * 0.86]; }, foot: 0.48 });
  }
  return s;
}
/** A squid or a cuttlefish: level, the mantle behind, eight arms round the mouth and two long ones between them. */
function swimming(q: Plan): TentSkel {
  const { y, long, R, h, sack, form } = q, squid = form === 'squid', L = (squid ? 0.8 : 0.56) * sack;
  const s = tentacled({ body: [0, y, 0], crown: AHEAD, style: { ...LEVEL, low: y * 1.04, hover: 0.42, arch: 0, land: 0, curl: 60, wind: 0, lumps: [{ bone: 'Body', at: [0, y, 0], r: y * 0.7 }, { bone: 'Mantle', at: [0, y, -L * 0.35], r: y * 0.85 }, { bone: 'Mantle2', at: [0, y, -L * 0.7], r: y * 0.5 }, { bone: 'Head', at: [0, y, 0.12], r: 0.07 }, { bone: 'Siphon', at: [0, y - 0.085, 0.08], r: 0.028 }], last: squid ? fins : skirts } });
  s.bone('Head', 'Body', [0, y, 0.05]).bone('Mantle', 'Body', [0, y, -0.03]).bone('Mantle2', 'Mantle', [0, y, -L * 0.52]).bone('Siphon', 'Body', [0, y - 0.07, 0.03]);
  if (squid) s.pair('Fin', 'Mantle2', [0.045, y, -L * 0.74]).pair('Fin2', 'Fin', [0.045 + 0.1 * q.b('fins'), y, -L * 0.77]);
  else [0.08, 0.34, 0.62, 0.92].forEach((v, i) => { const e = rimOf(q, v); s.pair(`Skirt${i + 1}`, v > 0.5 ? 'Mantle2' : 'Mantle', [e.p.x, e.p.y, e.p.z]); });
  const z0 = squid ? 0.165 : 0.16, c: V3 = [0, y, z0], l8 = (squid ? 0.42 : 0.3) * long, r8 = (squid ? 0.031 : 0.034) * R;
  for (const [i, way] of ring(8).entries()) {
    const l = l8 * (0.92 + 0.16 * hash(i * 5.1)), low = Math.abs(way) > 90 ? 0.75 : 1, o = (squid ? 1 : 0.95) * low;
    s.arm({ way, on: 'Head', n: squid ? 5 : 4, taper: 0.6, crown: 0, line: spoke(way, [[0.04 * h, 0.02], [0.062 * o, -0.05], [0.1 * o, -0.17 * long], [0.115 * o, -0.32 * l / 0.42], [0.105 * o, -l]], { crown: AHEAD, at: c }), girth: (f) => { const w = r8 * (0.2 + 0.8 * Math.pow(1 - f, 0.9)); return squid ? w : [w * 1.2, w * 0.8, w * 0.8]; }, foot: 0.5 } as Parameters<TentSkel['arm']>[0]);
  }
  for (const way of [90, -90]) {
    const l = (squid ? 0.98 : 0.58) * long * q.b('clubs'), r = 0.016 * R;
    s.arm({ way, kind: 'club', on: 'Head', n: squid ? 8 : 6, taper: 0.6, line: spoke(way, [[0.046, 0.02], [0.08, -0.06], [0.135, -0.2 * l], [0.15, -0.45 * l], [0.13, -0.75 * l], [0.12, -l]], { crown: AHEAD, at: c, bow: (f) => 0.03 * Math.sin(TAU * f) * f }), girth: (f) => { const w = r * (1 - 0.15 * f) + 0.021 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp((f - 0.72) / 0.29, 0, 1))), 0.7); return f > 0.72 ? [w, w * 0.6, w * 0.6] : w; }, foot: 0.6 });
  }
  return s;
}
/** In its shell: the hood at its door, and many short arms under it. */
function housed(q: Plan): TentSkel {
  const { y, long, h, R } = q, s = tentacled({ body: [0, y, 0], crown: AHEAD, style: { ...LEVEL, low: y, hover: 0.4, arch: 0, land: 0, curl: 80, wind: 0, lumps: [...[0.72, 0.79, 0.86, 0.93, 1].map((v) => { const w = whorl(q, v); return { bone: 'Body', at: w.p.toArray() as V3, r: w.r[0] }; }), { bone: 'Siphon', at: [0, y - 0.125 * h, 0.22 * h] as V3, r: 0.036 * h }] } });
  s.bone('Head', 'Body', [0, y, 0.05 * h]).bone('Mantle', 'Body', [0, y, 0]).bone('Siphon', 'Head', [0, y - 0.09 * h, 0.12 * h]);
  // two rings of them, the inner ones between the outer ones
  const c: V3 = [0, y - 0.03 * h, 0.19 * h];
  for (const [i, way] of ring(15, 12).entries()) {
    const l = (i % 2 ? 0.27 : 0.2) * long * h, o = i % 2 ? 0.7 : 1, w = 0.016 * R * h;
    s.arm({ way, on: 'Head', n: 4, taper: 0.6, line: spoke(way, [[0.05 * o * h, 0.03], [0.062 * o * h, -0.02], [0.085 * o * h, -0.45 * l], [0.1 * o * h, -l]], { crown: AHEAD, at: c, bow: (f) => 0.02 * Math.sin(TAU * (f + hash(i))) * f }), girth: (f) => w * (0.42 + 0.58 * Math.pow(1 - f, 0.8)), foot: 0.6 });
  }
  return s;
}

// ---- what only some of them have --------------------------------------------------------------------------------------------------------------------
/** The ears of a dumbo: flat fins that beat. */
function flap(m: Moment): void {
  const { at, much, back } = m.fins, b = wave(at), l = wave(at - 0.18);
  for (const [side, s] of [['Left', 1], ['Right', -1]] as const) m.p.turn(side + 'Ear', 10 * much * wave(at + 0.25), 26 * back * s, (6 + 34 * much * b) * s).turn(side + 'Ear2', 0, 10 * back * s, 30 * much * l * s);
}
function fins(m: Moment): void {
  const { at, much, back } = m.fins;
  for (const [side, s] of [['Left', 1], ['Right', -1]] as const) m.p.turn(side + 'Fin', 9 * much * wave(at + 0.25), 0, (24 * much * wave(at) - 6 * Math.max(0, back)) * s).turn(side + 'Fin2', 0, 0, (26 * much * wave(at - 0.2) - 34 * Math.max(0, back)) * s);
}
/** The hem of a cuttlefish: a wave runs along it from its head to its tail. */
function skirts(m: Moment): void {
  const { at, much, back } = m.fins;
  for (const [side, s] of [['Left', 1], ['Right', -1]] as const) for (let i = 1; i <= 4; i++) m.p.turn(`${side}Skirt${i}`, 0, 0, (30 * much * wave(at - i * 0.27) - 22 * back) * s);
}
/** The edge of a cuttlefish's back: `v` 0 at its neck to 1 at the end of its tail, the left side. */
function rimOf(q: Plan, v: number, out = 0): { p: Vector3; n: Vector3 } {
  const L = 0.56 * q.sack, w = 0.168 * q.b('stoutness'), z0 = -L * 0.28;
  // (half an egg: from beside the neck round to the point of the tail)
  const g = lerp(0.42, Math.PI, v), p = new Vector3(w * Math.pow(Math.max(0, Math.sin(g)), 0.78), q.y - 0.008, z0 + Math.cos(g) * (g < Math.PI / 2 ? L * 0.36 : L * 0.74)), n = new Vector3(Math.sin(g) / w, 0, Math.cos(g) / (L * 0.7)).normalize();
  return { p: p.addScaledVector(n, out), n };
}
const SPIRAL = 0.175, DOOR = -1.05;
/** The middle of a nautilus' shell, how far out its last whorl goes, and the tube it is, which winds round and grows as it goes: `v` 1 at its door. */
const house = (q: Plan): { y: number; z: number; R: number } => ({ y: q.y + 0.215 * q.h, z: -0.15 * q.h, R: 0.41 * q.h });
const whorl = (q: Plan, v: number): { p: Vector3; r: [number, number]; a: number } => {
  const o = house(q), a = (1 - v) * 2.3 * TAU, R = o.R * Math.exp(-SPIRAL * a), way = DOOR - a;
  return { p: new Vector3(0, o.y + Math.sin(way) * R * 0.6, o.z + Math.cos(way) * R * 0.6), r: [R * 0.44, R * 0.5], a };
};

function flesh(k: Kit): void {
  const q = plan(k.traits);
  // (a big one's skin is drawn no finer than it is looked at)
  k.flesh.cell = q.form === 'octopus' ? 0.0122 * lerp(1, Math.max(1, q.R), 0.6) : 0.0095;
  if (q.form === 'octopus') return octopus(k, q);
  const f = k.flesh, { y, h, eye } = q, e = EYE(q);
  if (q.form === 'nautilus') {
    f.tube({ part: 'head', bones: ['Head'], k: 0.03, keys: [{ p: [0, y - 0.01 * h, 0.0], r: [0.13 * h, 0.13 * h] }, { p: [0, y, 0.09 * h], r: [0.125 * h, 0.125 * h] }, { p: [0, y - 0.022 * h, 0.2 * h], r: [0.092 * h, 0.085 * h] }] });
    // the hood: a leathery wedge that shuts the door
    f.tube({ part: 'hood', bones: ['Head'], k: 0.012, keys: [{ p: [0, y + 0.15 * h, 0.035 * h], r: [0.128 * h, 0.05 * h] }, { p: [0, y + 0.115 * h, 0.14 * h], r: [0.116 * h, 0.044 * h] }, { p: [0, y + 0.05 * h, 0.24 * h], r: [0.07 * h, 0.03 * h] }] });
    f.both(() => f.ball({ part: 'brow', bone: 'Head', at: [e[0] - eye * 0.42, e[1], e[2] - eye * 0.2], r: eye * 1.04, k: 0.02 }));
    f.tube({ part: 'siphon', bones: ['Siphon'], k: 0.015, keys: [{ p: [0, y - 0.1 * h, 0.13 * h], r: 0.036 * h }, { p: [0, y - 0.125 * h, 0.23 * h], r: 0.03 * h }] });
    f.dig({ cut: 'siphon', at: [0, y - 0.128 * h, 0.265 * h], r: [0.02 * h, 0.02 * h, 0.036 * h] });
    return armFlesh(k, { k: 0.012 });
  }
  const squid = q.form === 'squid', L = (squid ? 0.8 : 0.56) * q.sack, W = q.b('stoutness'), z = (v: number) => 0.03 - (L + 0.03) * v;
  const M: [number, number, number, number][] = squid ? [[0, 0.1, 0.1, 0.1], [0.1, 0.118, 0.116, 0.116], [0.32, 0.128, 0.125, 0.125], [0.58, 0.104, 0.1, 0.1], [0.8, 0.054, 0.052, 0.052], [0.98, 0.014, 0.014, 0.014]] : [[0, 0.115, 0.082, 0.07], [0.14, 0.15, 0.1, 0.082], [0.4, 0.17, 0.112, 0.088], [0.68, 0.142, 0.09, 0.074], [0.88, 0.085, 0.055, 0.05], [0.985, 0.03, 0.022, 0.022]];
  f.tube({ part: 'mantle', bones: ['Mantle', 'Mantle2'], k: 0.012, keys: M.map(([v, a, u, d]) => ({ p: [0, y, z(v)] as V3, r: [a * W, u * lerp(1, W, 0.5), d * lerp(1, W, 0.5)] as V3 })) });
  // its collar stands off the neck, with a point over the head
  f.ball({ part: 'mantle', bone: 'Mantle', at: [0, y + (squid ? 0.07 : 0.055), 0.035], r: [0.05, 0.03, 0.05], k: 0.03 });
  f.tube({ part: 'head', bones: ['Body', 'Head'], k: 0.02, keys: [{ p: [0, y, -0.03], r: 0.07 * h }, { p: [0, y, 0.05], r: [0.076 * h, 0.066 * h] }, { p: [0, y, 0.12], r: [0.08 * h, 0.07 * h] }, { p: [0, y, 0.175], r: [0.06 * h, 0.056 * h] }] });
  f.both(() => f.ball({ part: 'brow', bone: 'Head', at: [e[0] - eye * 0.3, e[1], e[2] - eye * 0.12], r: eye * 1.1, k: 0.02 }));
  f.tube({ part: 'siphon', bones: ['Siphon'], k: 0.012, keys: [{ p: [0, y - 0.07, 0.0], r: 0.034 }, { p: [0, y - 0.082, 0.06], r: 0.03 }, { p: [0, y - 0.088, 0.11], r: 0.026 }] });
  f.dig({ cut: 'siphon', at: [0, y - 0.088, 0.135], r: [0.016, 0.016, 0.03] });
  if (squid) f.both(() => f.limb('fin', 0.02, () => { const s = q.b('fins'), z1 = -L * 0.76; f.tube({ part: 'fin', bones: ['LeftFin', 'LeftFin2'], k: 0.02, side: [0, 0, 1], keys: [{ p: [0.02, y, z1], r: [0.17 * s, 0.016] }, { p: [0.11 * s, y, z1 - 0.005], r: [0.13 * s, 0.0125] }, { p: [0.2 * s, y, z1 - 0.015], r: [0.07 * s, 0.0095] }, { p: [0.255 * s, y, z1 - 0.025], r: [0.025 * s, 0.009] }] }); }));
  armFlesh(k, { k: 0.02 });
}
function octopus(k: Kit, q: Plan): void {
  const f = k.flesh, { h, eye, y, b } = q, at = on(q), H = (r: number) => r * h, e = EYE(q);
  // the hub the arms go out from, and the head on it
  f.ball({ part: 'hub', bone: 'Body', at: [0, y - 0.03, 0], r: [H(0.14), 0.08, H(0.14)], k: 0.06 });
  f.tube({ part: 'head', bones: ['Body', 'Head'], k: 0.05, keys: [{ p: at(0, 0.27, 0.0), r: H(0.12) }, { p: at(0, 0.36, 0.015), r: [H(0.12), H(0.112)] }, { p: at(0, 0.45, 0.012), r: [H(0.126), H(0.108)] }] });
  f.both(() => f.ball({ part: 'brow', bone: 'Head', at: [e[0] - eye * 0.26, e[1] + eye * 0.06, e[2] - eye * 0.3], r: [eye * 1.12, eye * 1.18, eye * 1.16], k: 0.035 }));
  f.tube({ part: 'mantle', bones: ['Head', 'Mantle', 'Mantle2'], k: 0.05, keys: SACK.map((_, i) => { const m = sackAt(q, i); return { p: m.p, r: [m.r, m.r * 0.93] as [number, number] }; }) });
  // folds where the sack hangs on the neck
  const n = sackAt(q, 0), n1 = sackAt(q, 1);
  for (const [v, w, d] of [[0.35, 1.02, 0.006], [0.8, 1.0, 0.005]]) f.crease(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 200 - 190; const c = v3(n.p).lerp(v3(n1.p), v), r = lerp(n.r, n1.r, v) * w * 1.02; return [Math.cos(a * 0.01745) * r, c.y + 0.5 * Math.sin(a * 0.01745) * r * 0.4, c.z + Math.sin(a * 0.01745) * r] as V3; }), 0.014, d);
  // (a limb: what goes round its neck goes round behind that)
  f.limb('siphon', 0.02, () => f.tube({ part: 'siphon', bones: ['Siphon'], k: 0.02, keys: [{ p: at(0.075, 0.365, -0.06), r: H(0.036) }, { p: at(0.13, 0.352, -0.03), r: H(0.034) }, { p: at(0.165, 0.337, 0.025), r: H(0.027) }, { p: at(0.18, 0.33, 0.06), r: H(0.035) }] }));
  f.dig({ cut: 'siphon', at: at(0.187, 0.327, 0.09), r: [H(0.017), H(0.017), H(0.04)] });
  if (b('ears') > 0.05) f.both(() => f.limb('ear', 0.03, () => { const a = k.j('LeftEar'), g = k.j('LeftEar2'), l = b('ears') * h, d = [g[0] - a[0], g[1] - a[1], g[2] - a[2]], p = (v: number): V3 => [a[0] + d[0] * v, a[1] + d[1] * v + 0.02 * l * v * v, a[2] + d[2] * v]; f.tube({ part: 'ear', bones: ['LeftEar', 'LeftEar2'], k: 0.02, side: [0, 0.75, 0.66], keys: [{ p: p(-0.3), r: [0.05 * l, 0.026] }, { p: p(0.3), r: [0.07 * l, 0.021] }, { p: p(1), r: [0.108 * l, 0.017] }, { p: p(1.7), r: [0.112 * l, 0.014] }, { p: p(2.2), r: [0.066 * l, 0.012] }] }); }));
  armFlesh(k, { k: 0.05 });
}

/** The rings of a blue-ringed one: where they are, and how big. (Kept by what shapes the body, for the paint.) */
interface Ringlet { p: Vector3; r: number; n: Vector3; arm: ArmInfo | null; f: number }
const RINGS = new Map<string, Ringlet[]>(), OF = new WeakMap<Traits, Ringlet[]>();
const keyOf = (t: Traits): string => JSON.stringify([t.body, t.options, t.toon]);
const ringsOf = (t: Traits): Ringlet[] => { let r = OF.get(t); if (!r) OF.set(t, (r = RINGS.get(keyOf(t)) ?? [])); return r; };
/** Places strewn over the mantle, evenly and in no rows: `n` of them, `v` from and to along it. */
function overMantle(k: Kit, n: number, from = 0.05, to = 1): { p: Vector3; n: Vector3; v: number }[] {
  const q = plan(k.traits), out: { p: Vector3; n: Vector3; v: number }[] = [], line = q.form === 'octopus' ? curve(SACK.map((_, i) => v3(sackAt(q, i).p))) : null;
  if (!line) return out;
  for (let i = 0; i < n; i++) {
    const v = lerp(from, to, (i + 0.5) / n), c = line(v), d = line(Math.min(1, v + 0.05)).sub(line(Math.max(0, v - 0.05))).normalize(), x = new Vector3(1, 0, 0), u = new Vector3().crossVectors(d, x), a = i * 2.39996 + 0.7, w = x.multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)).addScaledVector(d, 1.6 * smoothstep(0.8, 1, v)), p = k.flesh.hit(c, w, 0.5, true);
    if (p) out.push({ p, n: k.flesh.normal(p.x, p.y, p.z, new Vector3()), v });
  }
  return out;
}
/** A knob of the skin, blunt or pointed (`sharp` 0 to 1), leaning `way`. */
function wart(k: Kit, p: Vector3, n: Vector3, r: number, h: number, sharp = 0, way?: Vector3, skin?: Skin): void {
  const d = n.clone();
  if (way) d.add(way).normalize();
  const x = new Vector3(0, 1, 0).cross(d);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  const m = new Matrix4().makeBasis(x, d, new Vector3().crossVectors(x, d)).setPosition(p.clone().addScaledVector(n, -r * 0.25));
  k.coat('wart', (sink) => lathe(sink, [[r * 1.15, 0], [r * lerp(0.82, 0.62, sharp), h * 0.42], [r * lerp(0.5, 0.26, sharp), h * 0.82], [0.0001, h]], m, skin ?? k.skinAt(p), { cols: k.n(6) }), p, 1.28);
}

/** Where things are put on it: its neck is under the eyes, its hat on the highest place of the sack. */
function places(k: Kit, q: Plan): void {
  const { form, h, y } = q, r = k.skel.roles, m = (i: number) => sackAt(q, i);
  if (form === 'octopus') {
    const c = v3(m(2).p).lerp(v3(m(3).p), 0.35), up = new Vector3(0, 1, 0.16).normalize(), top = k.flesh.hit(c, up, 1.5, true) ?? c;
    k.anchor('hat', { bone: 'Mantle', at: top, up, r: m(2).r * 0.62 });
    k.anchor('neck', { bone: 'Head', at: on(q)(0, 0.398, 0.012), ahead: [0, 1, 0.14], up: [0, 0.14, -1], r: 0.125 * h });
    k.anchor('girth', { bone: 'Mantle', at: m(2).p, r: m(2).r });
    k.anchor('saddle', { bone: 'Mantle2', at: k.flesh.hit(m(4).p, [0, 1, -0.1], 1, true) ?? m(4).p, up: [0, 1, -0.3], r: m(4).r });
    r.back = ['Mantle', 'Mantle2'];
  } else {
    const shell = form === 'nautilus', z = shell ? 0.075 * h : 0.062;
    k.anchor('neck', { bone: 'Head', at: [0, y, z], ahead: [0, 0, 1], up: [0, 1, 0], r: shell ? 0.13 * h : 0.072 * h });
    k.anchor('girth', shell ? { bone: 'Head', at: [0, y, 0.1 * h], r: 0.128 * h } : { bone: 'Mantle', at: [0, y, -0.1], r: 0.12 * q.b('stoutness') });
    r.back = shell ? [] : ['Mantle', 'Mantle2'];
    r.front = ['Head'];
  }
}

function parts(k: Kit): void {
  props(k);
  const t = k.traits, q = plan(t), s = skelOf(k), { eye, form, h } = q, glow = t.options.light === 'glow', e = EYE(q);
  // half shut, as if it had thought of it already
  if (form === 'octopus') k.eye({ at: e, r: eye, dir: t.options.temper === 'wide' ? [0.26, 0.06, 0.96] : [0.56, 0.08, 0.82], iris: 0.8, pupil: 0.62, rim: 0.13, shape: 'bar', lid: t.options.temper === 'grim' ? 30 : t.options.temper === 'wide' ? 4 : 24, slant: t.options.temper === 'grim' ? -20 : t.options.temper === 'wide' ? 8 : 4 });
  else k.eye({ at: e, r: eye, dir: form === 'nautilus' ? [1, 0.05, 0.42] : [0.94, form === 'squid' ? 0.06 : 0.3, 0.34], rim: 0.13, iris: 0.82, pupil: form === 'squid' ? 0.56 : 0.6, shape: form === 'squid' ? 'round' : 'bar', lid: form === 'squid' ? 12 : 26, slant: 0 });
  if (form === 'octopus') {
    suckers(k, { n: Math.round(24 * Math.sqrt(q.long)), from: 0.12, to: 0.97, size: 0.44, channel: glow ? 'lamp' : 'sucker' });
    web(k, { deep: (a) => clamp(0.27 * q.b('web') * (1 + 0.1 * Math.cos(a.way * 0.01745)), 0.05, 0.93), scallop: 0.36, thick: 0.007 });
  } else if (form !== 'nautilus') {
    suckers(k, { n: 11, from: 0.12, to: 0.95, size: 0.5, only: (a) => a.kind === 'arm', channel: glow ? 'lamp' : 'sucker' });
    suckers(k, { n: 12, from: 0.74, to: 0.985, size: 0.4, only: (a) => a.kind === 'club', channel: glow ? 'lamp' : 'sucker' });
  }
  if (form === 'cuttlefish') hem(k, q);
  if (form === 'nautilus') shell(k, q);
  places(k, q);
  const skin = t.options.skin;
  if (form === 'octopus' && skin !== 'smooth') {
    const sharp = skin === 'spiky' ? 1 : 0.35, z = (skin === 'spiky' ? 1.35 : 1) * h;
    for (const [i, w] of overMantle(k, skin === 'spiky' ? 46 : 74, 0.12, 0.97).entries()) { const r = (0.007 + 0.008 * hash(i * 2.7)) * z; wart(k, w.p, w.n, r, r * (skin === 'spiky' ? 3.6 : 1.7), sharp, new Vector3(0, 0.1, -0.35)); }
    // two horns over each eye
    k.sides((g) => { for (const [x, u, z1, l] of [[0.15, 1.1, -0.42, 1], [-0.35, 1.2, -0.3, 0.7]]) { const p = k.flesh.onto(new Vector3((e[0] + x * eye) * g, e[1] + u * eye, e[2] + z1 * eye)); wart(k, p.p, p.n, 0.015 * z, 0.052 * z * l * (0.8 + 0.5 * sharp), 0.7, new Vector3(0.3 * g, 0.4, -0.3), k.on('Head')); } });
    for (const a of s.arms) for (let i = 0; i < (skin === 'spiky' ? 9 : 7); i++) { const f = 0.14 + i * 0.08, c = s.on(a, f, (i % 2 ? 1 : -1) * (skin === 'spiky' ? 14 : 34 + 20 * hash(i + a.i))), r = s.wide(a, f)[0] * (0.13 + 0.07 * hash(i * 3 + a.i)) * (skin === 'spiky' ? 1.5 : 1); wart(k, c.p, c.n, r, r * (skin === 'spiky' ? 2.8 : 1.5), sharp, undefined, s.skinOf(a, f)); }
  }
  if (glow) for (const [i, w] of overMantle(k, 26, 0.1, 0.95).entries()) k.bead('lamp', w.p, 0.008 + 0.006 * hash(i), k.skinAt(w.p), { rows: 5, cols: 8 });
  if (t.pattern === 'rings' || t.options.mood) {
    const list: Ringlet[] = overMantle(k, 34, 0.1, 0.96).map((w, i) => ({ p: w.p, n: w.n, r: (0.026 + 0.012 * hash(i * 1.9)) * h, arm: null, f: 0 }));
    for (const a of s.arms) for (let i = 0; i < 6; i++) { const f = 0.15 + i * 0.115, c = s.on(a, f, (i % 2 ? 1 : -1) * 34); list.push({ p: c.p, n: c.n, r: s.wide(a, f)[0] * 0.46, arm: a, f }); }
    for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(Math.abs(list[i].p.x) - e[0], list[i].p.y - e[1], list[i].p.z - e[2]) < eye * 1.5 + list[i].r) list.splice(i, 1);
    RINGS.set(keyOf(t), list);
    if (RINGS.size > 40) RINGS.delete(RINGS.keys().next().value!);
    OF.set(t, list);
    if (t.options.mood === 'angry') for (const r of list) {
      const x = new Vector3(0, 1, 0).cross(r.n), pts: Vector3[] = [];
      if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
      x.normalize();
      const u = new Vector3().crossVectors(r.n, x);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, g = k.flesh.onto(r.p.clone().addScaledVector(x, Math.cos(a) * r.r).addScaledVector(u, Math.sin(a) * r.r)); pts.push(g.p.addScaledVector(g.n, 0.0025)); }
      sweep(k.sink('lamp'), pts, r.r * 0.17, r.arm ? s.skinOf(r.arm, r.f) : k.skinAt(r.p), { closed: true, cols: 5, up: r.n });
    }
  }
}
/** The hem round a cuttlefish: in the coat's colours, ruffled, on bones that ripple. */
function hem(k: Kit, q: Plan): void {
  const N = k.n(44), R = 4, w = 0.062 * q.b('fins');
  k.sides((g, side) => {
    const skinAt = (v: number, u: number): Skin => { const at = [0.08, 0.34, 0.62, 0.92], o: Record<string, number> = {}; let i = 0; while (i < 2 && v > at[i + 1]) i++; const f = clamp((v - at[i]) / (at[i + 1] - at[i]), 0, 1), on2 = lerp(0.35, 1, u); o[`${side}Skirt${i + 1}`] = on2 * (1 - f); o[`${side}Skirt${i + 2}`] = on2 * f; const m = smoothstep(0.35, 0.65, v); o.Mantle = (1 - on2) * (1 - m); o.Mantle2 = (1 - on2) * m; return k.skel.skin(o); };
    for (const face of [1, -1]) k.coat(face > 0 ? 'fin' : 'finIn', (sink) => {
      const P = new Float32Array((R + 1) * (N + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [];
      for (let i = 0; i <= R; i++) for (let j = 0; j <= N; j++) {
        const v = j / N, u = i / R, e = rimOf(q, v, -0.014 + (w + 0.014) * u * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * clamp(v * 0.92 + 0.08, 0, 1)), 0.4))), n = (i * (N + 1) + j) * 3, y = e.p.y + 0.013 * u * Math.sin(v * TAU * 6) + face * 0.005 * (1 - 0.6 * u);
        P.set([e.p.x * g, y, e.p.z], n);
        H.set([0, face, 0], n);
        skins.push(skinAt(v, u));
      }
      addGrid(sink, R + 1, N + 1, P, (i, j) => skins[i * (N + 1) + j], { hint: H });
    });
  });
}
function shell(k: Kit, q: Plan): void {
  const n = 96, pts = Array.from({ length: n + 1 }, (_, i) => whorl(q, i / n)), skin = k.on('Body');
  k.coat('shell', (sink) => sweep(sink, pts.map((w) => w.p), (f) => { const w = whorl(q, f), lip = 1 + 0.05 * smoothstep(0.97, 1, f); return [w.r[1] * lip, w.r[0] * lip]; }, skin, { cols: k.n(26), up: new Vector3(1, 0, 0) }));
  // the mouth of it is dark inside, and its lip is thick where it is free, and runs out where it lies on the whorl before it
  const d = whorl(q, 1), e = whorl(q, 0.99), way = d.p.clone().sub(e.p).normalize(), u = new Vector3(1, 0, 0).cross(way).normalize(), o = house(q), free = (d.p.y - o.y) * u.y + (d.p.z - o.z) * u.z > 0 ? 0.5 : -0.5, loop = Array.from({ length: k.n(30) + 1 }, (_, i) => { const a = lerp(-0.68, 0.68, i / k.n(30)) * Math.PI + free * Math.PI; return d.p.clone().add(new Vector3(Math.cos(a) * d.r[0] * 1.03, 0, 0)).addScaledVector(u, Math.sin(a) * d.r[1] * 1.03); });
  sweep(k.sink('pearl'), loop, (f) => 0.0115 * q.h * Math.pow(Math.sin(Math.PI * clamp(f, 0.02, 0.98)), 0.4), skin, { cols: 6, caps: true });
  // (a lid of dark a little way in, square to the way it goes)
  const m = whorl(q, 0.988), pts2 = [m.p.clone().addScaledVector(way, -0.02), m.p.clone().addScaledVector(way, -0.004)];
  sweep(k.sink('inside'), pts2, () => [m.r[1] * 0.97, m.r[0] * 0.97], skin, { cols: k.n(26), caps: true, up: new Vector3(1, 0, 0) });
}

function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const a = armOf(p), form = formOf(t), seed = t.seed, under = a >= 0 ? 1 - edge(p.round + (noise(p.x, p.y, p.z, 0.05, 3) - 0.5) * 16, -24, 7) : 0, pat = t.pattern;
  if (p.on === 'shell') return shellPaint(p, c, t);
  p.set(c.skin);
  if (pat === 'mottled') {
    p.mix(c.dark, 0.9 * patches(p, 0.2, 0.42, seed, 0.03));
    p.mix(c.pale, 0.85 * patches(p, 0.13, 0.17, seed + 5, 0.03));
    p.mix(c.pale, spots(p, 0.05, 0.17, seed + 2));
  } else if (pat === 'spotted') {
    p.mix(c.dark, 0.45 * patches(p, 0.3, 0.4, seed, 0.03));
    p.mix(c.dark, spots(p, 0.075, 0.3, seed + 2));
  } else if (pat === 'flecked') {
    // the spots of colour a squid opens and shuts, big and small
    p.mix(c.pale, 1 - edge(p.ny, -0.25, 0.3));
    p.mix(c.dark, spots(p, 0.034, 0.27, seed) * (0.4 + 0.6 * edge(p.ny, 0.1, 0.5)));
    p.mix(c.dark, 0.75 * edge(p.ny + (noise(p.x, p.y, p.z, 0.05, seed) - 0.5) * 0.35, 0.8, 0.06));
  } else if (pat === 'banded') {
    const v = a >= 0 ? p.along / 0.085 : p.along / 0.07;
    p.mix(c.dark, stripes(p, v, 1, 0.52, 0.22, seed, 0.07));
    if (a >= 0) p.mix(c.dark, 0.0);
  } else if (pat === 'zebra') {
    const g = p.z / 0.075 + 0.6 * Math.abs(p.x) / 0.1;
    p.mix(c.pale, edge(p.ny, -0.05, 0.25) * stripes(p, g, 1, 0.42, 1.5, seed, 0.1));
    p.mix(c.pale, 1 - edge(p.ny, -0.4, 0.15));
  } else if (pat === 'rings') {
    p.mix(c.dark, 0.75 * patches(p, 0.13, 0.36, seed, 0.04));
    let m = 9;
    for (const r of ringsOf(t)) { const d = Math.sqrt((p.x - r.p.x) ** 2 + (p.y - r.p.y) ** 2 + (p.z - r.p.z) ** 2) / r.r; if (d < m) m = d; }
    if (m < 1.6 && p.on !== 'lid') p.mix(c.dark, 1 - edge(m, 1.42, 0.1)).mix(c.glow, edge(m, 0.76, 0.1) * (1 - edge(m, 1.2, 0.1)));
  } else if (pat === 'plain') p.mix(c.dark, 0.3 * patches(p, 0.26, 0.42, seed, 0.05));
  // the net of the skin, as the pen has it: a line round every little field of it
  if (!p.on || p.on === 'web') {
    if (form === 'octopus' && under < 0.5) { const z = a >= 0 ? lerp(0.034, 0.02, p.s) : 0.036, e = cells(p.x, p.y, p.z, z, 7, 0.85), g = e.d2 - e.d; p.tone(1 - (t.options.skin === 'smooth' ? 0.07 : 0.2) * (1 - edge(g, 0.1, 0.08)) * edge(noise(p.x, p.y, p.z, 0.11, 21), 0.36, 0.2)); }
    // along the back of an arm it is darker, and there is a line where its underside begins
    if (a >= 0) p.mix(c.dark, 0.5 * edge(p.round, 58, 8) * edge(cloud(p.x, p.y, p.z, 0.08, seed), 0.42, 0.06));
  }
  if (under > 0) p.mix(c.light, under).mix(c.dark, 0.5 * (1 - edge(Math.abs(p.round + 24 + (noise(p.x, p.y, p.z, 0.05, 3) - 0.5) * -16), 3.2, 2)));
  if (p.on === 'webIn') p.set(c.light).mix(c.skin, 0.35);
  if (p.on === 'lid') p.tone(0.86);
  if (p.part === 'siphon' && form !== 'octopus') p.mix(c.light, 0.5);
  if (p.on === 'fin' || p.on === 'finIn' || p.part === 'fin') p.mix(c.light, 0.42);
  if (p.part === 'hood') p.mix(c.dark, 0.35).mix(c.pale, spots(p, 0.034, 0.26, seed));
}
/** Cream with flames of rust that run out from its middle, fewer towards the door. */
function shellPaint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const q = plan(t), o = house(q), y = p.y - o.y, z = p.z - o.z, r = Math.hypot(y, z), a = Math.atan2(y, z);
  // how far it has wound by here: the same spiral it is built on
  let w = DOOR - a;
  while (w < 0) w += TAU;
  while (r < o.R * Math.exp(-SPIRAL * (w + TAU)) * 1.1 && w < 14) w += TAU;
  const v = clamp((r / (o.R * Math.exp(-SPIRAL * w)) - 0.1) / 0.98, 0, 1);
  p.set(c.shell);
  const bend = a * 1.0 - 0.75 * v * v, fill = 0.56 * smoothstep(0.9, 1.9, w) * (0.72 + 0.6 * v);
  p.mix(c.stripe, stripes(p, bend * 2.9, 1, fill, 0.7, t.seed, 0.09));
  p.mix(c.stripe, 0.65 * (1 - edge(Math.abs(p.x), 0.012, 0.012)) * smoothstep(1.2, 1.8, w));
  // the lines it grew by
  p.tone(1 - 0.1 * (1 - edge(Math.abs((((bend * 13) % 1) + 1) % 1 - 0.5), 0.1, 0.06)));
}

// ---- the things of its clips -----------------------------------------------------------------------------------------------------------------------
function props(k: Kit): void {
  for (const i of [1, 2, 3]) prop(k, 'Ball' + i, (at, m, skin, e) => {
    ball(k.sink('ball' + i), m.clone().scale(new Vector3(0.05, 0.05, 0.05)), skin, { rows: 8, cols: k.n(12) });
    // (a band round it, for its turning to be seen)
    sweep(k.sink('pearl'), Array.from({ length: 16 }, (_, j) => at(Math.cos((j / 16) * TAU) * 0.0495, 0, Math.sin((j / 16) * TAU) * 0.0495)), () => [0.0035 * e, 0.012 * e], skin, { closed: true, cols: 5, up: new Vector3(0, 1, 0) });
  });
  prop(k, 'Jar', (at, m, skin, e) => {
    lathe(k.sink('jar'), [[0.001, -0.1], [0.075, -0.1], [0.085, -0.088], [0.086, 0.045], [0.066, 0.072], [0.062, 0.1]], m, skin, { cols: k.n(18) });
    sweep(k.sink('pearl'), Array.from({ length: 18 }, (_, j) => at(Math.cos((j / 18) * TAU) * 0.062, 0.098, Math.sin((j / 18) * TAU) * 0.062)), 0.007 * e, skin, { closed: true, cols: 6 });
    // what it is about: cockles
    for (let i = 0; i < 6; i++) { const a = i * 2.4, r = i ? 0.042 : 0; ball(k.sink('ball' + (1 + (i % 3))), m.clone().multiply(new Matrix4().makeTranslation(Math.cos(a) * r, -0.07 + 0.017 * i, Math.sin(a) * r)).multiply(new Matrix4().makeScale(0.032, 0.022, 0.028)), skin, { rows: 5, cols: 8 }); }
  });
  prop(k, 'Cap', (_at, m, skin) => {
    lathe(k.sink('cap'), [[0.001, 0.022], [0.066, 0.022], [0.073, 0.014], [0.074, -0.018], [0.07, -0.022], [0.066, -0.014], [0.001, 0.01]], m, skin, { cols: k.n(20) });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; ball(k.sink('cap'), m.clone().multiply(new Matrix4().makeTranslation(Math.cos(a) * 0.074, 0, Math.sin(a) * 0.074)).multiply(new Matrix4().makeScale(0.005, 0.017, 0.005)), skin, { rows: 4, cols: 5 }); }
  });
  // a cloud: puffs of all sizes in a heap
  prop(k, 'Ink', (_at, m, skin) => { for (let i = 0; i < 11; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 11, r = Math.sqrt(1 - y * y) * 0.2, z = 0.12 + 0.07 * hash(i * 3.3); ball(k.sink('ink'), m.clone().multiply(new Matrix4().makeTranslation(Math.cos(a) * r, y * 0.14, Math.sin(a) * r)).multiply(new Matrix4().makeScale(z, z * 0.9, z)), skin, { rows: 7, cols: 10 }); } });
}

// ---- its clips -----------------------------------------------------------------------------------------------------------------------------------------
const swims = (m: Moment): boolean => m.style.hold === 'hang';
/** The place before it where it has something in hand (world): ahead of its face, or of its mouth. */
function bench(m: Moment): V3 {
  const [, y] = m.skel.at[0].toArray(), club = m.skel.arms.some((a) => a.kind === 'club');
  if (!swims(m)) return [0, y * 1.02, 0.43];
  return club ? [0, y + m.style.hover - 0.05, 0.52] : [0, y + m.style.hover - 0.09, 0.44];
}
/** The arms it does things with, from the best one on, left and right by turns. */
function hands(m: Moment): Arm[] {
  if (!swims(m)) return [22.5, -22.5, 67.5, -67.5].map((w) => m.near(w));
  return m.skel.arms.some((a) => a.kind === 'club') ? [m.near(90, 0, 'club'), m.near(-90, 0, 'club'), m.near(112), m.near(-112)] : [m.near(84), m.near(-84), m.near(132), m.near(-132)];
}
/** Balls in the air, thrown `high`: `T` seconds from a hand and back to it. Where ball `i` is at `u` of its round, and the hands. */
function cascade(at: V3, w: number, T: number, high: number) {
  const own = 0.2, hand = (s: number, h: number): V3 => { const v = h < own * 3 ? h / (own * 3) : 1 - (h - own * 3) / (1 - own * 3), dip = h < own * 3 ? -Math.sin(Math.PI * v) * 0.05 : 0.0; return [at[0] + s * lerp(w * 1.25, w * 0.55, smoothstep(0, 1, v)), at[1] + dip, at[2]]; };
  return {
    hand,
    ball(u: number): V3 {
      const v = u - Math.floor(u), s = v < 0.5 ? 1 : -1, h = (v % 0.5);
      if (h < own) return hand(s, h * 3);
      const f = (h - own) / (0.5 - own), a = hand(s, own * 3), b = hand(-s, 0);
      return [lerp(a[0], b[0], f), lerp(a[1], b[1], f) + 4 * high * f * (1 - f), a[2]];
    },
  };
}

const CLIPS: Record<string, AnimalClip> = {
  // three puffs through the siphon, held up like a trumpet
  Call: clip('Blow a raspberry', 'voice', 1.8, false, (p, t, u, _a, m) => {
    m.ease(u, 0.5);
    const k = keys(t, [[0, 0], [0.4, 1], [0.5, 1], [0.62, 0.35], [0.74, 0.62], [0.86, 0.1], [0.98, 0.34], [1.15, -0.25], [1.45, 0.05], [1.8, 0]]), up = hold(t, 0.1, 0.4, 1.2, 1.6), blow = hold(t, 0.5, 0.56, 1.12, 1.25);
    grow(p, 'Mantle', 1 + 0.17 * k, 1 + 0.06 * k, 1 + (m.style.hold === 'hang' ? 0.03 : 0.17) * k);
    p.turn('Siphon', -34 * up, 26 * up, 0);
    const s = 1 + 0.25 * up + 0.2 * blow * (0.5 + 0.5 * Math.sin(t * TAU * 9));
    grow(p, 'Siphon', s, s, s);
    m.y += 0.03 * k;
    if (!swims(m)) sack(p, 8 * k);
    gaze(p, 10 * up, 4 * up);
    p.blink(0.75 * blow);
  }, { marks: { call: 0.52 } }),
  WalkOnTwo: clip('Walk on two', 'tricks', 'strut', true, (p, _t, u, a, m) => {
    const g = gaitOf(a, 'strut');
    if (swims(m)) { m.style.go(m, u, g, { fast: 0.3, turn: 0 }); p.up += 38; m.each((x) => void x.curl(-150 - 60 * x.h, 0.3)); return; }
    const half = (g.stride * m.skel.high * g.down) / 2, bob = wave(u * 2 + 0.05);
    m.y += 0.11 + 0.02 * bob;
    // what is not walked on is rolled up beside it like so much rope
    m.each((x) => void x.flat(-20 + 22 * x.h, 1).curl((x.ahead > 0.6 ? 320 : 400) + 60 * x.h + 14 * wave(u * 2 + x.h), 0.1, 0.9));
    for (const [w, d] of [[112.5, 0], [-112.5, 0.5]] as const) {
      const s = step(u + d, g.down), x = m.near(w);
      x.flat(0, 0).plant(1, { spread: 0.52, z: 0.12 + s.way * half, y: g.lift * s.up, arch: -48 + 40 * s.up, land: 66 }).curl(30 + 130 * s.up, 0.5);
      x.stand.x *= 0.8;
    }
    m.x += 0.035 * wave(u + 0.02);
    p.roll += 5 * wave(u);
    p.left += 6 * wave(u + 0.25);
    sack(p, 4 + 4 * wave(u * 2 - 0.15), 5 * wave(u - 0.12));
    gaze(p, -4 * wave(u + 0.25), 3);
    p.blink(hold(u, 0.4, 0.55, 0.57, 0.74));
  }),
  Ink: clip('Gone in a cloud', 'tricks', 2.6, false, (p, t, u, _a, m) => {
    m.ease(u, 0.5);
    const fill = hold(t, 0.1, 0.45, 0.5, 0.62), away = keys(t, [[0.48, 0], [0.98, 1], [1.25, 1], [2.3, 0], [2.6, 0]]), at = bench(m);
    m.z -= 0.05 * fill;
    grow(p, 'Mantle', 1 + 0.14 * fill, 1 + 0.05 * fill, 1 + 0.12 * fill);
    if (away > 0) { const level = swims(m); m.to(away, (b) => { b.style.swim(b, 0.62, 1); if (level) (b.p.left -= 180), (b.z -= 0.14); else (b.y -= 0.6 * b.style.hover), (b.z -= 0.24); }); m.float = level; }
    // (it hangs where it was let go, spreads and thins)
    const g = keys(t, [[0.5, 0], [0.62, 0.45], [0.95, 0.95], [1.7, 1.15], [2.2, 0.75], [2.5, 0]]);
    m.toss('Ink', [at[0], at[1] + 0.06 * ramp(t, 0.6, 2.2), at[2] * 0.62 + 0.08 * ramp(t, 0.5, 0.9)], g, [18 * t, 40 * t, 0]);
    p.blink(hold(t, 0.4, 0.52, 0.7, 0.9));
  }, { marks: { puff: 0.52 } }),
  Flatten: clip('Flat as a rug', 'tricks', 4, true, (p, t, u, _a, m) => {
    if (swims(m)) { m.hide(1, u); m.y += 0.0; p.up -= 2; gaze(p, 16 * wave(u)); p.blink(0.35); return; }
    m.sit(1);
    m.each((a) => void a.flat(0, 0).plant(0.8, { spread: 1.16, arch: 6, land: 10 }).bend((f) => 26 * Math.sin(TAU * (0.8 * f + a.h)) * smoothstep(0.2, 0.6, f)).curl(26 * hold((u + a.h) % 1, 0.4, 0.45, 0.5, 0.6), 0.75));
    grow(p, 'Mantle', 1.12, 0.66, 1.1);
    breathe(m, u, 0.5);
    sack(p, 26, 0, 0.5);
    p.turn('Head', -13);
    // only the eyes go about
    p.look(24 * keys(t, [[0, 0], [0.8, 0], [0.95, 1], [2, 1], [2.15, -1], [3.2, -1], [3.35, 0], [4, 0]]), 5);
    p.blink(Math.max(0.12, blinks(t, 0.87, 2.07, 3.27)));
  }),
  ReachUp: clip('Reach for the top shelf', 'tricks', 3.6, false, (p, t, u, _a, m) => {
    m.ease(u, 0.6);
    const k = hold(t, 0.2, 1.1, 2.6, 3.4), feel = hold(t, 1, 1.3, 2.3, 2.6), a = hands(m)[0];
    if (swims(m)) p.up += 34 * k;
    m.y += 0.08 * k;
    a.to(k, new Arm(m.skel, a.info).flat(swims(m) ? -90 : 82, swims(m) ? 1 : 0).bend((f) => (swims(m) ? 0 : 16 * f)).lift((f) => (swims(m) ? 0 : -6 * f)).curl(-46 + 70 * wave(t * 0.9) * feel, 0.72).sweep(46 * wave(t * 0.65 + 0.2) * feel, 0.6));
    // (as good as on tiptoe)
    if (!swims(m)) m.each((x) => { if (x !== a) x.plant(1, { spread: lerp(1, 0.86, k) }); });
    sack(p, 9 * k, -7 * k);
    gaze(p, 7 * k, 16 * k);
    p.roll -= 5 * k;
    p.blink(blinks(t, 0.4, 2.7));
  }),
  Wave: clip('Hello there', 'tricks', 2.6, false, (p, t, u, _a, m) => {
    m.ease(u, 0.6);
    const k = hold(t, 0.1, 0.6, 2, 2.5), w = wave(t * 1.55), late = wave(t * 1.55 - 0.16), level = swims(m), a = level ? hands(m)[0] : m.near(67.5);
    // (its tip comes after the rest of it)
    a.to(k, new Arm(m.skel, a.info).flat(level ? -58 : 66, level ? 1 : 0).lift((f) => (level ? 60 * f : 8 * f)).bend((f) => (level ? 0 : -22) + 24 * w * (0.3 + f) + 34 * late * f * f));
    p.roll -= 5 * k;
    m.y += 0.02 * k;
    if (!level) sack(p, 2, -6 * k + 2 * w * k);
    gaze(p, 9 * k, 3 * k, 5 * k);
    p.blink(Math.max(0.22 * k, blinks(t, 0.8)));
  }),
  Tap: clip('Waiting', 'tricks', 2.4, true, (p, t, u, _a, m) => {
    m.ease(u, 0.5);
    m.sit(0.3);
    const level = swims(m);
    // one tip after the other comes down, from the outside in, twice over, and then nothing for a while
    [-67.5, -22.5, 22.5].forEach((w, i) => {
      const v = t - 0.13 * i, up = [0.1, 0.72].reduce((s, d) => s + hold(v, d - 0.1, d + 0.08, d + 0.1, d + 0.19), 0), a = m.near(level ? w * 1.6 : w);
      if (level) a.curl(-90 + 70 * up, 0.3);
      else a.flat(0, 0).plant(1, { spread: 1.02 }).bend((f) => -8 * f).lift((f) => 46 * smoothstep(0.42, 0.6, f) - 70 * smoothstep(0.66, 0.95, f) + 34 * up * smoothstep(0.45, 0.8, f));
    });
    // its chin on another
    if (!level) m.near(67.5).flat(0, 0).grip([0.09, m.skel.high * 1.12, 0.17], { f: 0.62, k: 1, on: 'Body', leave: [0.8, -0.35, 0.5], come: [-0.4, 0.9, -0.2], wrap: 60 });
    p.roll += 5;
    if (!level) sack(p, 6 + 1.5 * wave(u), 8);
    gaze(p, -6, 7 * hold(t, 1.3, 1.45, 2, 2.2), 6);
    p.blink(Math.max(0.34, blinks(t, 1.4)));
  }),
  Juggle: clip('Juggle', 'tricks', 4.5, true, (p, t, u, a, m) => {
    m.ease(u, 0.6);
    // (they are in the air as long as they take to fall, in the time this clip really takes on one of its size)
    const at = bench(m), T = 1.5, v = t / T, fast = clamp((a.leg / 0.5) ** 0.25, 0.55, 1.5) / (a.manner.tempo ?? 1), c = cascade([at[0], at[1] + 0.03, at[2]], 0.15, T, (9.81 * (0.3 * T * fast) ** 2) / 8 / (a.leg / a.L)), [l, r] = hands(m), level = swims(m);
    for (const [arm, s] of [[l, 1], [r, -1]] as const) {
      const h = (v * 3 + (s > 0 ? 0 : 1.5)) % 1, q = c.hand(s, h);
      arm.flat(level ? -90 : 0, level ? 1 : 0).grip([q[0], q[1] - 0.03, q[2]], { f: 0.7, leave: level ? [s * 0.6, -0.4, 1] : [s * 0.7, 0.3, 0.8], come: [-s * 0.25, 0.75, 0.3], wrap: -110 });
    }
    // (caught from its left hand by its right: half a round apart, and three of them a third of a round)
    [1, 2, 3].forEach((n, i) => { const q = c.ball(v + i / 3); m.toss('Ball' + n, [q[0], q[1] + 0.035, q[2]], 1, [t * 160 + i * 90, 0, t * 80 * (i - 1)]); });
    const beat = wave(v * 6);
    m.y += 0.008 * beat;
    p.roll += 2 * wave(v * 3);
    if (!level) sack(p, 3 + 1.4 * beat);
    // it looks where they turn over, not at its hands
    gaze(p, 7 * wave(v * 3 + 0.1), 14);
    p.blink(blinks(t, 2.3));
  }),
  OpenJar: clip('Open a jar', 'tricks', 6, false, (p, t, u, _a, m) => {
    m.ease(u, 0.6);
    const at = bench(m), [l, r, l2] = hands(m), level = swims(m), k = hold(t, 0.1, 0.7, 5.3, 5.9), y0 = at[1] - 0.05, turn = keys(t, [[1, 0], [1.4, 70], [1.6, 50], [2, 150], [2.2, 130], [2.6, 260]]), off = hold(t, 2.55, 3, 4.5, 4.95), tilt = 24 * hold(t, 3.1, 3.4, 4.1, 4.4), z = at[2] - 0.03, wob = 5 * wave(t * 1.2) * hold(t, 1, 1.3, 2.4, 2.6);
    const jar: V3 = [0, y0, z];
    m.toss('Jar', jar, ramp(t, 0, 0.35) * (1 - ramp(t, 5.65, 6)), [-tilt, wob, 0]);
    // held from both sides, each going round it
    for (const [a, s] of [[l, 1], [r, -1]] as const) a.to(k, new Arm(m.skel, a.info).flat(level ? -90 : 0, level ? 1 : 0).grip([jar[0] + s * 0.105, jar[1] - 0.02 + s * 0.02, jar[2] - 0.03], { f: 0.55, leave: level ? [s * 0.8, 0, 1] : [s * 0.8, 0.2, 0.7], come: [-s * 0.05, 0.05, 1], wrap: 20, coil: -s * 46 }));
    // a third has the lid
    const cap: V3 = [0.19 * off, y0 + 0.112 + 0.13 * off, z - 0.02 * off];
    m.toss('Cap', cap, ramp(t, 0, 0.35) * (1 - ramp(t, 5.65, 6)), [-50 * off, turn, 0]);
    const w = ramp(t, 0.5, 1) * (1 - ramp(t, 5.1, 5.6));
    l2.to(w, new Arm(m.skel, l2.info).flat(level ? -90 : 0, level ? 1 : 0).grip([cap[0] + 0.03, cap[1] + 0.045, cap[2]], { f: 0.75, leave: [0.9, 0.7, 0.4], come: [-0.7, -0.3, 0.2], wrap: 80, coil: 20 + 0.1 * turn }));
    m.y += 0.02 * off;
    p.up -= 5 * k + 9 * hold(t, 3.1, 3.4, 4.1, 4.4);
    if (!level) sack(p, 6 * k - 3 * Math.abs(wave(t * 1.2)) * hold(t, 1, 1.3, 2.4, 2.6));
    gaze(p, 0, -12 * k);
    p.blink(Math.max(0.5 * hold(t, 1.1, 1.4, 2.4, 2.6), blinks(t, 3.3, 4.8)));
  }, { marks: { pop: 2.6 } }),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------------
const at3 = (m: Matrix4, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyMatrix4(m);
/** A frame moved and turned in its own space (degrees). */
export const shift = (m: Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Matrix4 => m.clone().multiply(xf([x, y, z], [(rx * Math.PI) / 180, (ry * Math.PI) / 180, (rz * Math.PI) / 180]));
/** A ring of wire round +Y of a frame. */
export function hoop(k: Kit, channel: string, m: Matrix4, R: number, y: number, r: number | [number, number], skin: Skin, n = 26): void {
  const c = k.n(n);
  sweep(k.sink(channel), Array.from({ length: c }, (_, i) => at3(m, Math.cos((i / c) * TAU) * R, y, Math.sin((i / c) * TAU) * R)), r instanceof Array ? () => r : r, skin, { closed: true, cols: 6, up: new Vector3(0, 1, 0).transformDirection(m) });
}
/** The frame of a thing of length `l` that hangs from a place of the skin and lies on what is under it, arms and all: +Y back up to where it hangs, +Z out. */
export function hang(k: Kit, p: Vector3, down: Vector3, l: number, off = 0): Matrix4 {
  const a = k.flesh.onto(p), q = [0.5, 1].map((v) => k.flesh.onto(p.clone().addScaledVector(down, l * v))), n = a.n.clone().add(q[0].n).add(q[1].n).normalize(), y = a.p.clone().sub(q[1].p);
  y.addScaledVector(n, -y.dot(n)).normalize();
  // (clear of a hill on the way)
  const up = Math.max(0, ...q.map((e) => e.p.clone().sub(a.p).dot(n)));
  return new Matrix4().makeBasis(new Vector3().crossVectors(y, n), y, n).setPosition(a.p.clone().addScaledVector(n, off + up));
}
/** The front of a ring round the neck (it starts at the back). */
const front = <T,>(ring: T[]): T => ring[Math.round(ring.length / 2)];
/**
 * A tool by its name, drawn along +Y of a frame with its grip about the origin, a hand long and `z` big. `A` its business end, `B` its handle.
 */
export function tool(k: Kit, name: string, m: Matrix4, z: number, skin: Skin, A: string, B: string): void {
  const L = (ch: string, p: [number, number][], q = m, cols = 10, o = {}) => lathe(k.sink(ch), p.map(([x, y]) => [x * z, y * z] as [number, number]), q, skin, { cols: k.n(cols), ...o }), W = (ch: string, p: V3[], w: number | [number, number]) => k.cord(ch, p.map((q) => at3(m, q[0] * z, q[1] * z, q[2] * z)), typeof w === 'number' ? w * z : [w[0] * z, w[1] * z], skin, { cols: 6 }), Q = (x: number, y: number, zz: number, a = 0, b = 0, c = 0) => shift(m, x * z, y * z, zz * z, a, b, c);
  const grip = (l = 0.4) => L(B, [[0.001, -0.3], [0.045, -0.29], [0.055, -0.2], [0.042, -0.06], [0.05, l - 0.33], [0.03, l - 0.3], [0.001, l - 0.3]]);
  switch (name) {
    case 'ladle': grip(); W(A, [[0, 0.08, 0], [0, 0.4, 0], [0, 0.62, 0.02], [0, 0.7, 0.05]], 0.02); L(A, [[0.001, -0.13], [0.09, -0.1], [0.14, 0], [0.15, 0.02], [0.13, 0.0], [0.08, -0.08], [0.001, -0.105]], Q(0, 0.72, 0.18, 90), 14); break;
    case 'whisk': grip(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI, x = Math.cos(a) * 1.2, y = Math.sin(a) * 1.2; W(A, [[0, 0.08, 0], [x * 0.09, 0.32, y * 0.09], [x * 0.13, 0.55, y * 0.13], [0, 0.72, 0], [-x * 0.13, 0.55, -y * 0.13], [-x * 0.09, 0.32, -y * 0.09], [0, 0.08, 0]], 0.016); } break;
    case 'pan': grip(0.5); W(A, [[0, 0.16, 0], [0, 0.3, 0], [0, 0.42, 0.01]], [0.016, 0.035]); L(A, [[0.001, -0.02], [0.2, -0.02], [0.25, 0.05], [0.262, 0.055], [0.25, 0.062], [0.19, 0.0], [0.001, 0.0]], Q(0, 0.66, 0.0, 90), 20); break;
    case 'spoon': L(B, [[0.001, -0.3], [0.028, -0.28], [0.022, 0.2], [0.026, 0.44], [0.07, 0.54], [0.085, 0.64], [0.06, 0.73], [0.001, 0.76]], m, 9, { warp: (p: Vector3) => { p.z *= p.y > 0.42 * z ? 0.4 : 1; } }); break;
    case 'pin': L(B, [[0.001, -0.2], [0.032, -0.18], [0.036, -0.06], [0.03, 0.02], [0.03, 0.05]]); L(B, [[0.03, 0.62], [0.034, 0.7], [0.036, 0.8], [0.001, 0.86]]); L(A, [[0.001, 0.05], [0.08, 0.05], [0.09, 0.08], [0.09, 0.59], [0.08, 0.62], [0.001, 0.62]], m, 14); break;
    case 'knife': grip(0.42); sheet(k.sink(A), 6, 8, (u, v, p) => { const a = u < 0.5 ? u * 2 : 2 - u * 2, w = lerp(-0.02, 0.1 * Math.pow(1 - v, 0.45) + 0.005, a); p.set((u < 0.5 ? 1 : -1) * 0.009 * z * (1 - a), (0.1 + 0.6 * v) * z, w * z).applyMatrix4(m); }, () => skin, new Vector3(1, 0, 0).transformDirection(m)); break;
    case 'spanner': W(A, [[0, -0.28, 0], [0, 0.1, 0], [0, 0.46, 0]], [0.022, 0.045]); for (const [y, e, n] of [[0.56, 1, 0.75], [-0.36, -1, 0.95]] as const) W(A, Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (0.5 + 2 * n * (i / 8 - 0.5) + 1); return [Math.cos(a) * 0.09, y + e * Math.sin(a) * 0.09, 0] as V3; }), [0.026, 0.036]); break;
    case 'hammer': L(B, [[0.001, -0.3], [0.038, -0.29], [0.044, -0.15], [0.03, 0.1], [0.032, 0.52], [0.001, 0.53]]); L(A, [[0.001, -0.17], [0.062, -0.17], [0.068, -0.15], [0.066, -0.08], [0.042, -0.05], [0.05, 0.05], [0.036, 0.1], [0.012, 0.19], [0.001, 0.19]], Q(0, 0.46, 0, 90), 12); break;
    case 'driver': L(B, [[0.001, -0.3], [0.045, -0.29], [0.062, -0.22], [0.05, -0.14], [0.06, -0.02], [0.05, 0.06], [0.026, 0.09], [0.001, 0.09]], m, 12, { warp: (p: Vector3, a: number) => { const w = 1 - 0.09 * (0.5 + 0.5 * Math.cos(a * 6)); p.x *= w; p.z *= w; } }); L(A, [[0.018, 0.08], [0.018, 0.5], [0.03, 0.58], [0.028, 0.63], [0.001, 0.64]], m, 8, { warp: (p: Vector3) => { if (p.y > 0.54 * z) p.z *= 0.3; } }); break;
    case 'can': L(A, [[0.001, -0.08], [0.14, -0.08], [0.15, -0.05], [0.13, 0.1], [0.05, 0.22], [0.035, 0.24], [0.001, 0.24]], m, 14); W(A, [[0, 0.22, 0], [0, 0.42, 0], [0, 0.62, 0.08], [0, 0.72, 0.18]], 0.014); W(B, [[0, 0.16, -0.07], [0, 0.14, -0.2], [0, 0.0, -0.22], [0, -0.05, -0.13]], 0.018); break;
    case 'saw': W(B, [[0, -0.05, 0.05], [0, -0.22, 0.05], [0, -0.25, -0.06], [0, -0.08, -0.09], [0, 0.0, -0.05], [0, 0.0, 0.05]], 0.028); for (const g of [1, -1]) sheet(k.sink(A), 14, 3, (u, v, p) => { const w = lerp(0.11, 0.05, v); p.set(g * 0.006 * z, (-0.02 + 0.72 * v) * z, lerp(-0.07, w - 0.05 + (u > 0.9 ? 0.028 * (Math.round(v * 14) % 2) : 0), u) * z).applyMatrix4(m); }, () => skin, new Vector3(g, 0, 0).transformDirection(m)); break;
    case 'stick': L(B, [[0.001, -0.3], [0.024, -0.29], [0.024, 0.3], [0.015, 0.54], [0.03, 0.6], [0.026, 0.66], [0.001, 0.68]], m, 8); break;
    case 'maraca': L(B, [[0.001, -0.3], [0.036, -0.29], [0.026, -0.1], [0.028, 0.22]]); L(A, [[0.026, 0.2], [0.1, 0.28], [0.145, 0.4], [0.13, 0.53], [0.06, 0.61], [0.001, 0.62]], m, 14); hoop(k, B, m, 0.143 * z, 0.4 * z, [0.007 * z, 0.026 * z], skin, 16); break;
    case 'cymbal': W(B, [[0, -0.2, 0], [0, 0.0, 0], [0, 0.18, 0]], 0.026); L(A, [[0.001, 0.19], [0.05, 0.2], [0.075, 0.25], [0.26, 0.285], [0.262, 0.295], [0.07, 0.27], [0.045, 0.32], [0.001, 0.33]].map(([a, b]) => [a, b] as [number, number]), m, 22); break;
    case 'horn': W(A, [[0, -0.28, 0], [0, 0.1, 0], [0, 0.4, 0]], 0.02); L(A, [[0.02, 0.36], [0.03, 0.46], [0.06, 0.58], [0.13, 0.68], [0.15, 0.7], [0.12, 0.68], [0.05, 0.58], [0.001, 0.5]], m, 16); L(A, [[0.001, -0.34], [0.03, -0.34], [0.036, -0.32], [0.018, -0.27]], m, 10); W(A, [[0, 0.3, 0], [0, 0.32, 0.12], [0, 0.1, 0.15], [0, -0.1, 0.13], [0, -0.1, 0.02]], 0.018); for (const y of [0.02, 0.09, 0.16]) W(B, [[0, y, -0.09], [0, y, 0], [0, y, 0.09]], 0.024); break;
    case 'bell': L(B, [[0.001, -0.3], [0.036, -0.29], [0.042, -0.2], [0.026, -0.08], [0.03, 0.12]]); L(A, [[0.001, 0.12], [0.05, 0.13], [0.08, 0.22], [0.09, 0.36], [0.15, 0.48], [0.155, 0.5], [0.13, 0.48], [0.08, 0.36], [0.001, 0.2]], m, 16); k.bead(A, at3(m, 0, 0.47 * z, 0), 0.04 * z, skin, { rows: 5, cols: 8 }); break;
  }
}
/** Something in every arm (eight at the most): along its end, on its back, tied on with a turn of `cord`. */
export function armful(k: Kit, names: string[], A: string, B: string, big = 0.4): void {
  const s = skelOf(k), all = s.arms.filter((a) => a.kind === 'arm'), few = all.filter((_, i) => all.length <= 8 || Math.floor((i * 8) / all.length) !== Math.floor(((i - 1) * 8) / all.length));
  few.forEach((a, i) => {
    const f = 0.9, z = big * clamp(a.long / 0.9, 0.42, 1.25), w = s.wide(a, f), m = held(k, a, f, w[1] + 0.03 * z);
    tool(k, names[i % names.length], m, z, s.skinOf(a, f), A, B);
    // (two turns, round the grip and the arm)
    for (const v of [-0.06, 0.06]) sweep(k.sink('cord'), Array.from({ length: 14 }, (_, j) => { const q = (j / 14) * TAU; return at3(m, Math.cos(q) * Math.max(0.062 * z, w[0] * 1.12), v * z, Math.sin(q) * (0.05 * z + w[1] + 0.004) - w[1] - 0.0 * z); }), 0.022 * z, s.skinOf(a, f), { closed: true, cols: 6 });
  });
}
const WEAR: WearDef[] = [
  {
    id: 'octopus-toque', label: 'Cook\'s toque', about: 'Eight arms, one kitchen, and nobody else is allowed in it.', slot: 'head',
    channels: { cloth: { kind: 'cloth', color: '#f7f4ec' }, band: { kind: 'cloth', color: '#e6e0d2' }, pin: { kind: 'metal', color: '#d9a441' } },
    build(k) {
      const a = k.need('hat'), R = a.r * 0.98, s = k.on(a.bone), m = shift(k.stand('hat', { up: -R * 0.18 }), 0, 0, 0, 4, 0, -7);
      lathe(k.sink('band'), [[R * 0.98, -R * 0.2], [R * 1.03, -R * 0.16], [R * 1.03, R * 0.44], [R * 0.99, R * 0.5]], m, s, { cols: k.n(28) });
      hoop(k, 'band', m, R * 1.03, -R * 0.14, R * 0.04, s);
      // puffed out over the band, in pleats, and fallen to one side
      lathe(k.sink('cloth'), [[1.0, 0.4], [1.06, 0.54], [1.36, 0.86], [1.44, 1.2], [1.26, 1.52], [0.8, 1.68], [0.3, 1.64], [0, 1.62]].map(([x, y]) => [x * R, y * R] as [number, number]), m, s, { cols: k.n(48), warp: (p, q, i) => { const w = 1 + 0.055 * Math.cos(q * 12) * Math.min(1, i / 2) * (i > 5 ? 0.4 : 1), e = Math.min(1, i / 4); p.x = p.x * w + 0.16 * R * e; p.z = p.z * w + 0.05 * R * e; p.y -= 0.17 * e * Math.max(0, p.x); } });
      k.bead('pin', at3(m, 0, R * 0.16, R * 1.05), [R * 0.12, R * 0.12, R * 0.06], s, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'octopus-diver', label: 'Diver\'s helmet', about: 'Brass, with three windows. It has heard that people wear these to see octopuses.', slot: 'head',
    channels: { brass: { kind: 'metal', color: '#c98f3c' }, dark: { kind: 'metal', color: '#7a5630' }, glass: { kind: 'glass', color: '#a9dbe2', opacity: 0.45 }, hose: { kind: 'leather', color: '#3a3434' } },
    build(k) {
      const a = k.need('hat'), R = a.r * 1.12, s = k.on(a.bone), m = shift(k.stand('hat', { up: -R * 0.36 }), 0, 0, 0, 3, 0, 6), P = (p: [number, number][]) => p.map(([x, y]) => [x * R, y * R] as [number, number]);
      lathe(k.sink('brass'), P([[0.88, -0.1], [0.92, 0.12], [1.02, 0.4], [1.0, 0.78], [0.8, 1.14], [0.42, 1.34], [0, 1.38]]), m, s, { cols: k.n(32) });
      // its collar, bolted down
      lathe(k.sink('dark'), P([[0.88, 0.1], [1.2, 0.06], [1.24, 0.0], [1.2, -0.08], [0.86, -0.12]]), m, s, { cols: k.n(32) });
      for (let i = 0; i < 10; i++) { const q = ((i + 0.5) / 10) * TAU; k.bead('brass', at3(m, Math.cos(q) * R * 1.09, R * 0.09, Math.sin(q) * R * 1.09), R * 0.065, s, { rows: 5, cols: 7 }); }
      hoop(k, 'dark', m, R * 1.03, R * 0.42, R * 0.035, s);
      // a window ahead and one on each side, behind bars
      for (const [w, z] of [[0, 1], [78, 0.78], [-78, 0.78]]) {
        const f = shift(shift(m, 0, R * 0.7, 0, 0, w), 0, 0, R * 0.93, 84), r = R * 0.42 * z;
        lathe(k.sink('dark'), [[r * 1.24, -R * 0.14], [r * 1.26, R * 0.06], [r * 1.12, R * 0.12], [r * 0.98, R * 0.08], [r * 0.96, 0]], f, s, { cols: k.n(20) });
        lathe(k.sink('hose'), [[r, R * 0.0], [0, R * 0.0]], f, s, { cols: k.n(14) });
        lathe(k.sink('glass'), [[r * 1.0, R * 0.05], [r * 0.7, R * 0.12], [r * 0.3, R * 0.155], [0, R * 0.16]], f, s, { cols: k.n(18) });
        for (const e of w ? [-0.35, 0.35] : []) k.cord('brass', [at3(f, e * r, R * 0.1, -r * 0.92), at3(f, e * r, R * 0.2, 0), at3(f, e * r, R * 0.1, r * 0.92)], R * 0.026, s, { cols: 6 });
        if (!w) for (let i = 0; i < 4; i++) { const q = ((i + 0.5) / 4) * TAU; k.bead('brass', at3(f, Math.cos(q) * r * 1.16, R * 0.12, Math.sin(q) * r * 1.16), R * 0.05, s, { rows: 5, cols: 7 }); }
      }
      // where its air came from
      k.cord('brass', [at3(m, 0, R * 1.3, -R * 0.2), at3(m, 0, R * 1.52, -R * 0.26)], R * 0.13, s);
      const h = [[0, 1.5, -0.26], [0, 1.72, -0.42], [0.1, 1.66, -0.84], [0.3, 1.3, -1.1], [0.36, 0.95, -1.16]].map(([x, y, z]) => at3(m, x * R, y * R, z * R)), c = curve(h);
      sweep(k.sink('hose'), Array.from({ length: 34 }, (_, i) => c(i / 33)), (f) => R * (0.085 + 0.018 * Math.cos(f * 33 * Math.PI)), s, { cols: 8, caps: true });
    },
  },
  {
    id: 'octopus-topper', label: 'Top hat', about: 'Silk, brushed the right way, with a ticket in the band for a play it left early.', slot: 'head',
    channels: { silk: { kind: 'cloth', color: '#26262e' }, band: { kind: 'cloth', color: '#a83a3a' }, card: { kind: 'cloth', color: '#f0e4c4' } },
    build(k) {
      const a = k.need('hat'), R = a.r * 0.86, s = k.on(a.bone), m = shift(k.stand('hat', { up: -R * 0.12 }), 0, 0, 0, 2, 0, -11);
      lathe(k.sink('silk'), [[0.96, -0.12], [1.02, 0], [0.98, 0.5], [0.99, 1.0], [1.1, 1.5], [1.12, 1.55], [1.06, 1.59], [0.5, 1.57], [0, 1.56]].map(([x, y]) => [x * R, y * R] as [number, number]), m, s, { cols: k.n(30) });
      // the brim, turned up at its sides
      const up = (p: Vector3, _q: number, i: number) => { const v = [0, 1, 1.08, 1, 0][i] ?? 0; p.y += (0.3 * (p.x / R) ** 2 - 0.1 * (p.z / R) ** 2) * R * 0.5 * v; };
      lathe(k.sink('silk'), [[0.94, 0.05], [1.62, 0.04], [1.67, 0.0], [1.62, -0.045], [0.94, -0.05]].map(([x, y]) => [x * R, y * R] as [number, number]), m, s, { cols: k.n(36), warp: up });
      lathe(k.sink('band'), [[1.0, 0.05], [1.045, 0.07], [1.02, 0.36], [0.97, 0.38]].map(([x, y]) => [x * R, y * R] as [number, number]), m, s, { cols: k.n(30) });
      box(k.sink('card'), shift(shift(m, 0, R * 0.42, 0, 0, 38), 0, 0, R * 1.04, -4, 0, 14), [R * 0.36, R * 0.5, R * 0.025], s);
      // a bow at its side
      const b = shift(shift(m, 0, R * 0.21, 0, 0, -72), 0, 0, R * 1.07);
      for (const g of [1, -1]) k.lock(at3(b, 0, 0, 0), new Vector3(0.1 * g, g, 0.1).transformDirection(b), { len: R * 0.34, wide: R * 0.13, thick: 0.4, belly: 0.65, skin: s, sink: 'band' });
      k.bead('band', at3(b, 0, 0, R * 0.02), R * 0.08, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'octopus-monocle', label: 'Monocle', about: 'For contracts. It has signed with five arms at once and regretted none of them.', slot: 'face',
    channels: { gold: { kind: 'metal', color: '#d9b04a' }, glass: { kind: 'glass', color: '#d6eef2', opacity: 0.35 } },
    build(k) {
      const q = plan(k.traits), e = v3(EYE(q)), R = q.eye * (1 + 0.12 * k.traits.toon), d = (q.form === 'octopus' ? new Vector3(0.56, 0.08, 0.82) : q.form === 'nautilus' ? new Vector3(1, 0.05, 0.42) : new Vector3(0.94, 0.15, 0.34)).normalize(), s = k.on('Head'), m = facing(e.clone().addScaledVector(d, R * 0.62), d), f = m.clone().multiply(xf([0, 0, 0], [Math.PI / 2, 0, 0]));
      hoop(k, 'gold', f, R * 1.12, 0, [R * 0.12, R * 0.09], s, 24);
      lathe(k.sink('glass'), [[R * 1.08, 0], [R * 0.8, R * 0.33], [R * 0.4, R * 0.47], [0, R * 0.5]], f, s, { cols: k.n(20) });
      // a chain of links from its rim down to the neck
      const a = at3(m, R * 0.8, -R * 0.86, 0), n = k.need('neck'), b = k.flesh.onto(n.at.clone().add(q.form === 'octopus' ? new Vector3(0.9 * n.r, -0.1 * n.r, 0.5 * n.r) : new Vector3(0.8 * n.r, -0.8 * n.r, 0)), true), c = curve([a, a.clone().lerp(b.p, 0.5).add(new Vector3(R * 0.45, -R * 0.75, R * 0.2)), b.p.clone().addScaledVector(b.n, R * 0.08)]), N = 13;
      for (let i = 0; i < N; i++) { const p = c((i + 0.5) / N), g = k.flesh.onto(p, true), t = c((i + 1) / N).sub(c(i / N)), l = t.length(); p.addScaledVector(g.n, Math.max(0, R * 0.08 - p.clone().sub(g.p).dot(g.n))); t.normalize(); const u = new Vector3().crossVectors(t, i % 2 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0.3)).normalize(); sweep(k.sink('gold'), Array.from({ length: 8 }, (_, j) => p.clone().addScaledVector(t, Math.cos((j / 8) * TAU) * l * 0.72).addScaledVector(u, Math.sin((j / 8) * TAU) * l * 0.4)), R * 0.035, s, { closed: true, cols: 5 }); }
      k.bead('gold', b.p.clone().addScaledVector(b.n, R * 0.08), R * 0.13, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'octopus-moustache', label: 'Grand moustache', about: 'Waxed every morning by whichever two arms are up first.', slot: 'face',
    channels: { hair: { kind: 'knit', color: '#4a2f22' } },
    build(k) {
      // (under the eyes; those that go head first wear it on the brow, where it can be seen)
      const q = plan(k.traits), h = q.h, oct = q.form === 'octopus', house = q.form === 'nautilus', n = new Vector3(0, oct ? 0 : house ? 0.62 : 1, oct ? 1 : house ? 1 : 0.3).normalize(), u = new Vector3(0, n.z, -n.y), z = (oct ? 1 : house ? 0.8 : 0.6) * h, s = k.on('Head');
      const o = k.flesh.hit(oct ? on(q)(0, 0.44, 0) : [0, q.y + (house ? 0.03 * h : 0), house ? 0.1 * h : 0.13], n, 1, true) ?? new Vector3();
      const at = (x: number, y: number, d: number) => o.clone().add(new Vector3(x * z, 0, 0)).addScaledVector(u, y * z).addScaledVector(n, d * z);
      k.sides((g) => { for (let i = 0; i < 5; i++) { const v = i / 4, w = 0.017 * (1 - 0.35 * Math.abs(v - 0.4)), line = curve([[0.004, 0.012 - 0.018 * v, 0.01], [0.05, 0.006 - 0.03 * v, 0.024], [0.11, -0.022 - 0.014 * v, 0.02], [0.165, -0.012 - 0.004 * v, 0.002], [0.192 - 0.01 * v, 0.03 - 0.01 * v, -0.002], [0.172, 0.052 - 0.012 * v, 0.006], [0.156, 0.036, 0.01]].map(([x, y, d]) => at(g * x, y, d))); sweep(k.sink('hair'), Array.from({ length: 22 }, (_, j) => line(j / 21)), (f) => w * z * Math.pow(Math.sin(Math.PI * clamp(0.16 + 0.82 * f, 0, 1)), 0.8) + 0.0012, s, { cols: 6, caps: true }); } });
      k.bead('hair', at(0, 0.002, 0.018), 0.014 * z, s, { rows: 5, cols: 7 });
    },
  },
  {
    id: 'octopus-pearls', label: 'Pearl necklace', about: 'Two rows, from oysters that owed it a favour.', slot: 'neck',
    channels: { pearls: { kind: 'plastic', color: '#f4ecdf' }, gold: { kind: 'metal', color: '#d9b04a' }, drop: { kind: 'plastic', color: '#e6b7b0' } },
    build(k) {
      const a = k.need('neck'), r = a.r * 0.1, ringAt = (d: number, off: number) => k.ring(a.at.clone().addScaledVector(a.ahead, d), a.ahead, 60, off);
      for (const [d, off, low, n] of [[0.12, r * 0.7, 0, 30], [-0.12, r * 0.85, 0.3, 30]] as const) {
        const c = ringAt(d * a.r, off), pts = curve([...c, c[0]].map((q, i) => q.p.clone().addScaledVector(a.ahead, -low * a.r * Math.pow(Math.max(0, -Math.cos((i / c.length) * TAU)), 2.2))));
        for (let i = 0; i < n; i++) { const p = pts(i / n), e = k.flesh.onto(p, true), g = Math.max(0, r * 0.75 - p.clone().sub(e.p).dot(e.n)); p.addScaledVector(e.n, g); const z = r * (0.86 + 0.34 * Math.pow(Math.max(0, -Math.cos((i / n) * TAU)), 2)); k.bead('pearls', p, z, k.skinAt(p), { rows: 6, cols: 9 }); if (low && i === n / 2) { const m = hang(k, p, a.ahead.clone().negate(), r * 3, r), q = at3(m, 0, -r * 2.7, 0), w = k.skinAt(p); k.bead('gold', at3(m, 0, -r * 1.2, 0), r * 0.5, w, { rows: 5, cols: 8 }); k.bead('drop', q, [r * 1.25, r * 1.5, r * 1.25], w, { rows: 8, cols: 12, warp: (v) => { if (v.y > 0) { const f = 1 - 0.55 * v.y * v.y; v.x *= f; v.z *= f; } } }); } }
      }
    },
  },
  {
    id: 'octopus-key', label: 'Key on a cord', about: 'It fits a chest. The chest is not where the map says.', slot: 'neck',
    channels: { cord: { kind: 'leather', color: '#5a3d28' }, iron: { kind: 'metal', color: '#b98a3e' } },
    build(k) {
      const a = k.need('neck'), r = a.r * 0.055, c = k.ring(a.at, a.ahead, 36, r), n = c.length;
      const pts = c.map((q, i) => { const w = Math.pow(Math.max(0, -Math.cos((i / n) * TAU)), 3), p = q.p.clone().addScaledVector(a.ahead, -0.3 * a.r * w), e = k.flesh.onto(p, true); return w > 0.02 ? e.p.addScaledVector(e.n, r * 1.1) : p; });
      sweep(k.sink('cord'), pts, r, (p) => k.trunkAt(p), { closed: true, cols: 6 });
      const low = front(pts), s = k.trunkAt(low), z = a.r * 0.72, m = shift(hang(k, low, a.ahead.clone().negate(), z, z * 0.12), 0, -z * 0.16, 0), W = (p: V3[], w: number | [number, number]) => k.cord('iron', p.map((q) => at3(m, q[0] * z, q[1] * z, q[2] * z)), typeof w === 'number' ? w * z : [w[0] * z, w[1] * z], s, { cols: 7 });
      // an old key: a bow of three rings, a collar, a bit with a notch
      for (const [x1, y1] of [[0, 0.1], [-0.15, -0.1], [0.15, -0.1]]) hoop(k, 'iron', m.clone().multiply(xf([x1 * z, y1 * z, 0], [Math.PI / 2, 0, 0])), 0.13 * z, 0, 0.042 * z, s, 14);
      W([[0, -0.18, 0], [0, -0.6, 0], [0, -1.02, 0]], 0.06);
      for (const y1 of [-0.24, -0.31, -1.0]) k.bead('iron', at3(m, 0, y1 * z, 0), [0.095 * z, 0.036 * z, 0.095 * z], s, { rows: 5, cols: 10 });
      for (const [y1, l] of [[-0.74, 0.26], [-0.83, 0.17], [-0.92, 0.26]]) box(k.sink('iron'), m.clone().multiply(xf([l * z * 0.5, y1 * z, 0])), [l * z, 0.1 * z, 0.06 * z], s);
    },
  },
  {
    id: 'octopus-bowtie', label: 'Bow tie', about: 'Tied by itself, in one second, behind its back.', slot: 'neck',
    channels: { silk: { kind: 'cloth', color: '#2f5f8f' }, dots: { kind: 'cloth', color: '#f2ead8' }, clip: { kind: 'metal', color: '#c9b27a' } },
    build(k) {
      const a = k.need('neck'), w = a.r * 0.2, out = k.strap('silk', a.at, a.ahead, { wide: w, thick: a.r * 0.05, skin: k.skinAt }), c = front(out), s = k.skinAt(c.p), y = a.ahead.clone().addScaledVector(c.n, -a.ahead.dot(c.n)).normalize(), x = new Vector3().crossVectors(y, c.n), z = a.r * 0.78, m = new Matrix4().makeBasis(x, y, c.n).setPosition(c.p.clone().addScaledVector(c.n, z * 0.08));
      buckle(k, 'clip', out[Math.round(out.length * 0.12)], w * 0.9, a.ahead, k.skinAt(out[0].p));
      for (const g of [1, -1]) {
        // two loops one over the other, folded in where the knot has them
        for (const [l, back, h] of [[1.0, -0.1, 0.44], [0.86, 0.05, 0.38]]) {
          const fn = (u: number, v: number, o: Vector3, f = 1) => { const e = Math.pow(v, 0.7), H = lerp(0.1, h, e) * (1 - 0.1 * smoothstep(0.85, 1, v)), pleat = 0.035 * Math.cos((u - 0.5) * 19) * (1 - 0.75 * v); return o.set(g * l * z * v, (u - 0.5) * 2 * H * z, (back + 0.12 * Math.sin(Math.PI * v) * (1 - (2 * u - 1) ** 2) * f + pleat + f * 0.02) * z).applyMatrix4(m); };
          for (const f of [1, -1]) sheet(k.sink('silk'), 8, 10, (u, v, o) => void fn(u, v, o, f), () => s, c.n.clone().multiplyScalar(f));
          k.cord('silk', [[0, 0], [0.5, 0], [1, 0], [1, 0.25], [1, 0.5], [1, 0.75], [1, 1], [0.5, 1], [0, 1]].map(([v, u]) => fn(u, v, new Vector3(), 0)), z * 0.022, s, { cols: 5 });
          if (back > 0) for (const [u, v] of [[0.5, 0.42], [0.24, 0.66], [0.76, 0.66], [0.5, 0.84]]) { const p = fn(u, v, new Vector3()); k.bead('dots', p, z * 0.05, s, { rows: 4, cols: 8, warp: (q) => { q.multiplyScalar(1); } }); }
        }
      }
      k.bead('silk', at3(m, 0, 0, z * 0.05), [z * 0.15, z * 0.17, z * 0.13], s, { rows: 7, cols: 12 });
    },
  },
  {
    id: 'octopus-socks', label: 'Eight socks', about: 'Knitted by its aunt, who can count to eight but has only the two colours.', slot: 'feet', for: ['octopus', 'starfish'],
    channels: { wool: { kind: 'knit', color: '#c8473c' }, heel: { kind: 'knit', color: '#f1e6cf' }, other: { kind: 'knit', color: '#3f7a8c' } },
    build(k) {
      const s = skelOf(k);
      for (const [i, a] of s.arms.filter((x) => x.kind === 'arm').entries()) {
        const w = s.wide(a, 0.7)[0], from = 0.6, main = i % 2 ? 'other' : 'wool', off = Math.max(0.004, w * 0.13);
        sleeve(k, a, main, from, 1, off, { end: true, rows: k.n(14), cols: 14 });
        // a turned-down cuff, two hoops, and the toe
        sleeve(k, a, 'heel', from - 0.012, from + 0.045, off * 1.75, { rows: 3, cols: 14 });
        for (const f of [0.72, 0.79]) sleeve(k, a, 'heel', f, f + 0.026, off * 1.28, { rows: 2, cols: 14 });
        sleeve(k, a, 'heel', 0.93, 1, off * 1.3, { end: true, rows: 3, cols: 14 });
      }
    },
  },
  {
    id: 'octopus-bangles', label: 'Bangles', about: 'Gold and turquoise, three to an arm on the side it shows to people.', slot: 'feet', for: ['octopus', 'starfish'],
    channels: { gold: { kind: 'metal', color: '#dcae45' }, stone: { kind: 'plastic', color: '#35a89c' } },
    build(k) {
      const s = skelOf(k);
      for (const [i, a] of s.arms.filter((x) => x.kind === 'arm').entries()) {
        for (const [j, f] of (i % 3 === 1 ? [0.5, 0.545, 0.66] : i % 3 ? [0.56, 0.7] : [0.5, 0.6, 0.64]).entries()) {
          const w = s.wide(a, f)[0], r = Math.max(0.0035, w * (j % 2 ? 0.15 : 0.24)), pts = band(k, a, 'gold', f, { off: r * 0.7, r: j % 2 ? r : [r * 0.75, r * 1.5], cols: 16 });
          // stones on the wide ones, little balls along the thin ones
          const skin = s.skinOf(a, f), n = pts.length;
          if (j % 2) for (let q = 0; q < n; q += 2) k.bead('gold', pts[q].p.clone().addScaledVector(pts[q].n, r), r * 0.7, skin, { rows: 4, cols: 6 });
          else for (const q of [0, Math.round(n * 0.17), Math.round(n * 0.83)]) k.bead('stone', pts[q % n].p.clone().addScaledVector(pts[q % n].n, r * 0.6), q ? r * 0.9 : r * 1.35, skin, { rows: 5, cols: 8 });
        }
      }
    },
  },
  {
    id: 'octopus-cook', label: 'Everything a cook needs', about: 'Ladle, whisk, pan, spoon, pin, knife: dinner for forty, single-handed.', slot: 'back',
    channels: { steel: { kind: 'metal', color: '#b9bec4' }, wood: { kind: 'leather', color: '#a9713f' }, cord: { kind: 'cloth', color: '#f0e4c8' } },
    build: (k) => armful(k, ['ladle', 'whisk', 'pan', 'spoon', 'pin', 'knife', 'spoon', 'pan'], 'steel', 'wood'),
  },
  {
    id: 'octopus-mechanic', label: 'A tool in every arm', about: 'It does the brakes, the lamps and the oil at the same time, and hands itself the spanner.', slot: 'back',
    channels: { steel: { kind: 'metal', color: '#aab3ba' }, grip: { kind: 'plastic', color: '#d6502f' }, cord: { kind: 'leather', color: '#3a3532' } },
    build: (k) => armful(k, ['spanner', 'hammer', 'driver', 'can', 'saw', 'spanner', 'driver', 'hammer'], 'steel', 'grip'),
  },
  {
    id: 'octopus-band', label: 'One-octopus band', about: 'Drumsticks, maracas, cymbals, a horn and a bell. It plays everything except quietly.', slot: 'back',
    channels: { brass: { kind: 'metal', color: '#d9a93f' }, wood: { kind: 'plastic', color: '#b8452f' }, cord: { kind: 'cloth', color: '#33507a' } },
    build: (k) => armful(k, ['stick', 'stick', 'maraca', 'cymbal', 'horn', 'bell', 'cymbal', 'maraca'], 'brass', 'wood'),
  },
];

registerSpecies({
  id: 'octopus',
  label: 'Octopus',
  about: 'Eight arms round a clever head, and its kin that swim: reef and deep-sea octopuses, squid, cuttlefish and the nautilus in its shell.',
  group: 'water',
  plan: 'tentacled',
  scale: 0.62,
  sliders: {
    head: { label: 'Head and mantle', min: 0.7, max: 1.5 },
    mantle: { label: 'Length of the mantle', min: 0.55, max: 1.5 },
    stoutness: { label: 'Width of the mantle', min: 0.7, max: 1.4 },
    arms: { label: 'Length of the arms', min: 0.5, max: 1.7 },
    stout: { label: 'Thickness of the arms', min: 0.55, max: 1.8 },
    clubs: { label: 'Its two long arms', min: 0.6, max: 1.5 },
    tall: { label: 'How high it stands', min: 0.8, max: 1.6 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.8 },
    web: { label: 'Web between the arms', min: 0.3, max: 3.3 },
    fins: { label: 'Fins', min: 0.5, max: 1.6 },
    ears: { label: 'Ear fins', min: 0, max: 1.6, def: 0 },
  },
  options: {
    form: { label: 'Kind', values: ['octopus', 'squid', 'cuttlefish', 'nautilus'] },
    skin: { label: 'Skin', values: ['smooth', 'warty', 'spiky'] },
    temper: { label: 'Look', values: ['knowing', 'wide', 'grim'] },
    mood: { label: 'Mood of its rings', values: ['calm', 'angry'] },
    light: { label: 'Lights', values: ['none', 'glow'] },
  },
  patterns: ['mottled', 'plain', 'spotted', 'rings', 'banded', 'zebra', 'flecked'],
  colors: { skin: '#c4552f', dark: '#7d2a24', pale: '#f0c08a', light: '#f3cfae', suckers: '#f7e2cb', eyes: '#e6b93e', siphon: '#3a1a1c', glow: '#35b6ff', shell: '#f2e4cc', stripe: '#b0472a', pearl: '#e9dcc8' },
  breeds: {
    reef: { label: 'Reef octopus', about: 'Brick red and mottled, with horns over its eyes when it feels like it.', options: { skin: 'warty' } },
    giant: { label: 'Giant octopus', about: 'As wide as a boat is long, and gentle.', size: 3.4, body: { head: 1.14, mantle: 1.12, stoutness: 1.18, arms: 1.35, stout: 1.35, tall: 1.15, eyes: 1.08 }, options: { skin: 'warty' }, pattern: 'mottled', colors: { skin: '#a8402f', dark: '#7c2a2c', pale: '#c9694c', light: '#f0c4b4', suckers: '#f5dcd4' }, manner: { tempo: 0.75 } },
    bluering: { label: 'Blue-ringed octopus', about: 'As small as a hand and as polite, until its rings light up.', size: 0.34, body: { head: 1.06, mantle: 0.92, arms: 0.7, stout: 0.86, eyes: 1.1 }, options: { skin: 'warty' }, pattern: 'rings', colors: { skin: '#e3b04a', dark: '#6e4a22', pale: '#f4dc9a', light: '#f7e6bd', suckers: '#fbf0d6', eyes: '#f2d980' } },
    mimic: { label: 'Mimic octopus', about: 'Long thin arms in brown and white bands: it can be a snake, a sole or a star.', size: 0.8, body: { head: 0.78, mantle: 0.9, arms: 1.55, stout: 0.68, eyes: 1.05, tall: 1.05 }, options: { skin: 'warty' }, pattern: 'banded', colors: { skin: '#f1e2c4', dark: '#6b3a22', pale: '#fff4dd', light: '#f8ecd4', suckers: '#fffaf0', eyes: '#d9b25a' } },
    dumbo: { label: 'Dumbo octopus', about: 'From the deep: it flies on two fins like ears, in a bell of its own web.', size: 0.5, body: { head: 1.12, mantle: 0.72, arms: 0.66, stout: 0.9, eyes: 1.2, web: 2.9, ears: 1.15 }, options: { skin: 'smooth', temper: 'wide' }, pattern: 'plain', colors: { skin: '#f2a08e', dark: '#d8706e', pale: '#ffd6c2', light: '#ffe1cf', suckers: '#fff1e4', eyes: '#58b7c4' } },
    baby: { label: 'Baby octopus', about: 'All head and eyes, and not yet sure which arm is which.', size: 0.24, body: { head: 1.3, mantle: 0.72, arms: 0.55, stout: 0.95, eyes: 1.42, tall: 0.95 }, options: { skin: 'smooth', temper: 'wide' }, pattern: 'spotted', colors: { skin: '#f28a5c', dark: '#cf5a3c', pale: '#ffd3a8', light: '#ffe2c6', suckers: '#fff0df' }, manner: { tempo: 1.25 } },
    kraken: { label: 'Kraken', about: 'The old one from the trench, thorned and lit from below.', size: 9, body: { head: 1.05, mantle: 1.3, arms: 1.5, stout: 1.65, stoutness: 1.12, tall: 1.4, eyes: 1.25, web: 1.3 }, options: { skin: 'spiky', temper: 'grim', light: 'glow' }, pattern: 'mottled', colors: { skin: '#2f5a5c', dark: '#1c2f3c', pale: '#5f9a86', light: '#7fae98', eyes: '#ffd24a', glow: '#8dffcf' }, manner: { tempo: 0.7 } },
    squid: { label: 'Reef squid', about: 'A torpedo with fins, two long arms and a big round eye.', size: 0.75, body: { fins: 1.3 }, options: { form: 'squid' }, pattern: 'flecked', colors: { skin: '#f0c2ae', dark: '#b8443c', pale: '#fbe9dc', light: '#fff2e8', suckers: '#fffaf2', eyes: '#7cc3c0' } },
    cuttlefish: { label: 'Cuttlefish', about: 'It hovers on a rippling hem and wears whatever pattern the day asks for.', size: 0.7, options: { form: 'cuttlefish' }, pattern: 'zebra', colors: { skin: '#8a5a3c', dark: '#523222', pale: '#f3e2c4', light: '#e9d5b8', suckers: '#fff3df', eyes: '#d8c06a' } },
    nautilus: { label: 'Nautilus', about: 'A house in flames of rust, and somebody very old at its door.', size: 0.55, options: { form: 'nautilus' }, pattern: 'plain', colors: { skin: '#e8b890', dark: '#a8553a', pale: '#fbe6cc', light: '#fbe6cc', eyes: '#f0ddb0' }, manner: { tempo: 0.85 } },
  },
  skeleton,
  flesh,
  paint,
  fur: null,
  lidShut: 104,
  parts,
  clips: CLIPS,
  wear: WEAR,
  fine: (x, y, z, k) => { const e = EYE(plan(k.traits)); return Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]) < 0.16 ? 1.5 : 1; },
  channels: { sucker: { kind: 'skin', color: 'suckers' }, lamp: { kind: 'glow', color: 'glow' }, pearl: { kind: 'plastic', color: 'pearl' }, inside: { kind: 'leather', color: '#4a2a22' }, ball1: { kind: 'plastic', color: '#d8433a' }, ball2: { kind: 'plastic', color: '#3f8fc0' }, ball3: { kind: 'plastic', color: '#eebf3a' }, jar: { kind: 'glass', color: '#bfe6e2', opacity: 0.32 }, cap: { kind: 'metal', color: '#c9a24a' }, ink: { kind: 'skin', color: '#2a2433' } },
});
