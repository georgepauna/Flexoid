import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, lathe, sheet } from '../../core/prims';
import { clip, edge as onEdge, gaitOf, grow, LYING, step } from '../clips/tentacled';
import { GAITS } from '../gait';
import { Kit } from '../kit';
import { cells, cloud, edge, noise, patches, RGB, Spot, spots } from '../paint';
import { hold, keys, wave } from '../pose';
import type { V3 } from '../skel';
import { Arm, armFlesh, ArmInfo, armOf, band, Moment, ring, skelOf, sleeve, spoke, tentacled, TentSkel, TentStyle } from '../tentacled';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { hoop, shift } from './octopus';

/** A star with broad arms, a small disc with five snakes on it, or a ball of spines that walks on the lowest ten. */
type Form = 'star' | 'brittle' | 'urchin';
const ARMS: Record<string, number> = { five: 5, six: 6, eight: 8, eleven: 11, eighteen: 18 };
/** The measures everything goes by. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, form = (t.options.form as Form) || 'star', brittle = form === 'brittle', urchin = form === 'urchin', n = urchin ? 10 : brittle ? 5 : ARMS[t.options.arms] ?? 5;
  const D = (urchin ? 0.2 : brittle ? 0.105 : 0.118 + 0.0066 * (n - 5)) * b('disc'), R = (brittle ? 0.8 : urchin ? 0.37 : 0.5) * b('arms'), W = (brittle ? 0.037 : urchin ? 0.015 : 0.108 * (5 / n) ** 0.55) * b('fat'), H = (brittle ? 0.026 : 0.062) * b('high'), B = (brittle ? 0.018 : 0.03) * b('high');
  // (it stands on its little feet, not on its skin)
  const low = 0.011, mid = urchin ? low + 0.03 + D * 0.8 * b('high') : low + B, top = urchin ? mid + D * 0.8 * b('high') : low + B + H;
  return { b, form, brittle, urchin, n, D, R, W, H, B, low, mid, top };
}
type Plan = ReturnType<typeof plan>;
const HIGH = 0.26;
/** How wide an arm is on its way out, how high, and how deep. */
const wide = (q: Plan, f: number): number => q.W * (1 - (q.brittle ? 0.8 : 0.72) * Math.pow(f, q.brittle ? 0.8 : 1.12));
const deep = (q: Plan, v: number, f: number): number => Math.max(0.35 * wide(q, f), v * (1 - 0.66 * Math.pow(f, 1.2)));

/** A ball does not lie: it stands on its lowest spines, and goes on them. */
const URCHIN: Partial<TentStyle> = {
  ease(m, at, much) {
    m.each((a) => void a.lift((f) => 5 * much * wave(at * 2 + a.h) * f).bend((f) => 7 * much * f * wave(at + a.h * 2)));
    m.y += 0.005 * much * wave(at * 2);
    m.p.turn('Disc', 1.6 * much * wave(at), 0, 1.6 * much * wave(at + 0.3));
  },
  go(m, u, g, { fast, turn }) {
    m.each((a, i) => { const s = step(u + 0.5 * (i % 2) + 0.06 * a.h, g.down); a.lift((f) => (24 + 14 * fast) * s.up * (0.5 + f)).bend(turn ? 24 * turn * s.way : -(24 + 12 * fast) * a.left * s.way).lift(turn ? 0 : (16 + 8 * fast) * a.ahead * s.way); });
    m.y += 0.012 + 0.008 * (1 + fast) * wave(u * 2);
    m.p.turn('Disc', 4 * (1 + fast) * wave(u + 0.1), 0, 5 * (1 + fast) * wave(u + 0.35));
  },
  hide(m, k, at) {
    m.to(k, (b) => {
      // down on its mouth with all its spines laid in
      b.y -= 0.026;
      b.each((a) => void a.lift((f) => 44 + 24 * f + 3 * wave(at + a.h)));
      grow(b.p, 'Disc', 1, 0.97 + 0.02 * wave(at), 1);
      b.p.blink(0.5);
    });
  },
  show(m, k, at) {
    m.to(k, (b) => {
      b.y += 0.035;
      b.each((a) => void a.lift(-12 + 6 * wave(at * 3 + a.h)));
      grow(b.p, 'Disc', 1.07 + 0.015 * wave(at * 4));
      b.p.turn('Disc', -9, 0, 2 * wave(at * 6));
    });
  },
  limp(m, k) {
    m.to(k, (b) => {
      b.p.turn('Disc', 0, 0, 158);
      b.y += 0.06;
      b.each((a) => void a.lift((f) => -30 - 40 * a.h * f).bend(16 * (a.h - 0.5)));
      b.p.blink(0.62);
    });
  },
};

function skeleton(t: Traits): TentSkel {
  // (as high off the bed as its arms hang down when it swims)
  const q = plan(t), { D, R, B, low, mid } = q;
  const s = tentacled({ body: [0, HIGH, 0], style: { ...LYING, ...(q.urchin ? URCHIN : {}), low: HIGH, hover: Math.max(0.4, 0.95 * R), arch: 0, land: 0, curl: q.brittle ? 10 : 14 * Math.min(1, 5 / q.n + 0.2), wind: q.brittle ? 40 : 0, lumps: [{ bone: 'Disc', at: [0, mid, 0], r: mid - 0.004 }] } });
  s.bone('Disc', 'Body', [0, mid, 0]);
  for (const [i, way] of ring(q.n, 180).entries()) {
    const l = R * (1 + 0.07 * (hash(i * 3.3 + (t.seed ?? 0) * 0.7) - 0.5) * (q.urchin ? 0 : 1)), base = low;
    if (q.urchin) s.arm({ way, on: 'Disc', n: 2, taper: 1, foot: 1, line: spoke(way, [[0.8 * D, mid - 0.5 * D], [lerp(0.8 * D, l, 0.5), lerp(mid - 0.5 * D, 0.03, 0.42)], [l, 0.012]]), girth: (f) => q.W * (1 - 0.6 * f) });
    else s.arm({ way, on: 'Disc', n: q.brittle ? 13 : q.n > 12 ? 4 : q.n > 7 ? 6 : 7, taper: 0.62, line: spoke(way, [0, 0.33, 0.66, 1].map((f): [number, number] => [lerp(0.3 * D, l, f), base + deep(q, B, f)]), q.brittle ? { bow: (f) => 0.05 * Math.sin(TAU * (f * 0.8 + i * 0.37)) * f } : {}), girth: (f) => [wide(q, f), deep(q, q.H, f), deep(q, B, f)] });
  }
  if (t.options.face === 'friendly') { const e = eyeAt(q); s.pair('Eye', 'Disc', e).pair('Lid', 'Disc', e); Object.assign(s.roles, { eye: 'Eye', lid: 'Lid' }); }
  s.roles.head = 'Disc';
  return s;
}
/** Its face, for a story, is on its back: read from ahead as it lies, and upright when it stands on two of its arms (the one behind it is then on top). A ball has it in front. */
const eyeAt = (q: Plan): V3 => (q.urchin ? [0.4 * q.D, q.mid + 0.32 * q.D * 0.8 * q.b('high'), 0.8 * q.D] : [0.44 * q.D, q.top + 0.02 * q.D, -0.12 * q.D]);
const LOOK: Record<Form, V3> = { star: [0.12, 0.86, 0.42], brittle: [0.12, 0.86, 0.42], urchin: [0.28, 0.28, 0.95] };

function flesh(k: Kit): void {
  const q = plan(k.traits), { D, B, H, low, mid } = q, f = k.flesh;
  f.cell = q.brittle ? 0.0098 : 0.0112;
  if (q.urchin) {
    f.ball({ part: 'disc', bone: 'Disc', at: [0, mid, 0], r: [D, D * 0.8 * q.b('high'), D], k: 0.01 });
    armFlesh(k, { k: 0.012 });
    return;
  }
  f.ball({ part: 'disc', bone: 'Disc', at: [0, low + (B + H) * 0.52, 0], r: [D * 1.06, (B + H) * (q.brittle ? 0.66 : 0.58), D * 1.06], k: 0.03 });
  armFlesh(k, { k: q.brittle ? 0.016 : 0.045 });
}

/** A knob on the skin: half sunk in, its own height. */
function stud(k: Kit, channel: string, p: Vector3, n: Vector3, r: number, high: number, skin: Skin, rows = 4): void {
  const x = new Vector3(0.31, 0.2, 0.93).cross(n).normalize();
  ball(k.sink(channel), new Matrix4().makeBasis(x.multiplyScalar(r), n.clone().multiplyScalar(r * high), new Vector3().crossVectors(x, n).normalize().multiplyScalar(r)).setPosition(p.clone().addScaledVector(n, -r * 0.12)), skin, { rows, cols: k.n(8) });
}
/** A place on its real skin (the arms run into each other at their roots). */
const skinAt = (k: Kit, a: ArmInfo, f: number, round: number): { p: Vector3; n: Vector3; skin: Skin } => { const c = skelOf(k).on(a, f, round), o = k.flesh.onto(c.p); return { ...o, skin: skelOf(k).skinOf(a, f) }; };

function parts(k: Kit): void {
  const t = k.traits, q = plan(t), s = skelOf(k), { D, mid, top } = q, disc = k.on('Disc'), kind = t.options.skin, face = t.options.face === 'friendly', size = k.b('knobs');
  // (nothing grows where the face is)
  const free = (p: Vector3): boolean => !face || q.urchin || Math.abs(p.x) > 0.86 * D || p.z < -0.72 * D || p.z > 0.78 * D || p.y < mid;
  if (q.urchin) spines(k, q, face);
  else {
    const put = (a: ArmInfo, f: number, round: number, ch: string, r: number, high: number) => { const c = skinAt(k, a, f, round); if (free(c.p)) stud(k, ch, c.p, c.n, r, high, c.skin); };
    for (const a of s.arms) {
      const w0 = q.W, few = q.n > 10 ? 0.62 : 1, long = a.long;
      if (q.brittle) {
        // plates down its back and three thorns on each side of every one
        const N = 22;
        for (let i = 0; i < N; i++) {
          const f = 0.13 + (0.85 * i) / N, w = wide(q, f), c = s.on(a, f, 0, 0), d = s.place(a, f), skin = s.skinOf(a, f);
          stud(k, 'thorn', c.p, c.n, w * 0.62, 0.35, skin, 3);
          for (const g of [1, -1]) for (const [e, z] of [[62, 1], [96, 0.8]]) { const h = s.on(a, f, g * e, 0), out = h.n.clone().addScaledVector(d.d, 0.45).normalize(); k.spike('thorn', [h.p.clone().addScaledVector(h.n, -0.002), h.p.clone().addScaledVector(out, w * 0.7 * z * size), h.p.clone().addScaledVector(out, w * 1.35 * z * size)], w * 0.2, skin, { cols: 4, steps: 2, tip: 0.3 }); }
        }
        continue;
      }
      if (kind === 'horned') {
        // chips of chocolate: a few, big, and in a row
        for (const [i, f] of [0.3, 0.45, 0.59, 0.72, 0.84].entries()) { const c = skinAt(k, a, f, i % 2 ? 7 : -7), r = 0.024 * size * (1 - 0.5 * f), h = r * 2; if (free(c.p)) k.spike('knob', [c.p.clone().addScaledVector(c.n, -r * 0.3), c.p.clone().addScaledVector(c.n, h * 0.55), c.p.clone().addScaledVector(c.n, h)], r, c.skin, { tip: 0.42, cols: 9, steps: 4 }); }
        for (const g of [1, -1]) for (let i = 0; i < 5; i++) put(a, 0.34 + i * 0.13, g * (46 + 6 * (i % 2)), 'knob', 0.0085 * size, 1);
      } else if (kind === 'bristly') {
        const N = Math.round(9 * few + 3);
        for (let i = 0; i < N; i++) for (const r of i % 2 ? [-34, 34] : [0, -66, 66]) put(a, 0.2 + (0.76 * i) / N, r + 14 * (hash(i * 3.1 + a.i) - 0.5), 'knob', 0.0068 * size * (1.1 - 0.4 * (i / N)), 1.7);
      } else if (kind === 'knobbed') {
        // a chain down the middle, a net of smaller ones beside it
        const N = Math.round((long / 0.036) * few);
        for (let i = 0; i < N; i++) { const f = 0.14 + (0.84 * i) / N; put(a, f, 3 * Math.sin(i * 2.3), 'knob', 0.0142 * size * (1.1 - 0.5 * f) * (w0 / 0.108) ** 0.4, 1.05); }
        for (const [g, m] of [[26, 0.5], [-26, 0.5], [50, 0], [-50, 0], [72, 0.5], [-72, 0.5]]) for (let i = 0; i < N; i++) { const f = 0.17 + (0.8 * (i + m)) / N, j = hash(i * 7.7 + g + a.i); if (j > 0.2) put(a, f, g + 9 * (j - 0.6), 'knob', 0.0078 * size * (0.75 + 0.5 * j) * (1.12 - 0.5 * f), 1.15); }
      }
      // the plates along its edge, with which it is laid out on the sand
      const M = Math.round((long / (kind === 'smooth' ? 0.034 : 0.026)) * (q.n > 10 ? 0.7 : 1));
      for (const g of [1, -1]) for (let i = 0; i < M; i++) { const f = 0.12 + (0.87 * i) / M; put(a, f, g * 97, 'rim', 0.0115 * (1.15 - 0.55 * f) * (kind === 'smooth' ? 0.8 : 1) * (q.n > 10 ? 0.8 : 1), 0.95); }
    }
    // on its middle: a ring of them, and one of another sort, a sieve that lets the water in
    if (kind !== 'smooth' && !face) for (let i = 0; i < 16; i++) { const r = i < 6 ? 0.36 : 0.78, a = i * 2.39996 + 0.4, c = k.flesh.onto([Math.sin(a) * r * D, top, Math.cos(a) * r * D]); if (kind === 'horned') { if (i < 6) k.spike('knob', [c.p.clone().addScaledVector(c.n, -0.006), c.p.clone().addScaledVector(c.n, 0.026 * size), c.p.clone().addScaledVector(c.n, 0.048 * size)], 0.022 * size, disc, { tip: 0.42, cols: 9, steps: 4 }); } else stud(k, 'knob', c.p, c.n, (q.brittle ? 0.007 : kind === 'bristly' ? 0.007 : 0.012) * size, 1.1, disc); }
    const w = ((q.n === 5 ? 144 : 150) * Math.PI) / 180, c = k.flesh.onto([Math.sin(w) * 0.94 * D, top, Math.cos(w) * 0.94 * D]);
    stud(k, 'sieve', c.p, c.n, 0.02 * (q.brittle ? 0.6 : 1), 0.62, k.skinAt(c.p), 5);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566, x = new Vector3(Math.cos(a), 0, Math.sin(a)); x.addScaledVector(c.n, -x.dot(c.n)).normalize(); k.bead('rim', c.p.clone().addScaledVector(c.n, 0.009).addScaledVector(x, 0.01), 0.0032, k.skinAt(c.p), { rows: 3, cols: 5 }); }
  }
  below(k, q);
  if (face) smile(k, q);
  // where things are put on it
  const tip = q.urchin ? new Vector3(0, top, 0) : k.flesh.onto([0, top, -0.95 * D]).p.add(new Vector3(0, 0.12 * D, -0.12 * D)), up: V3 = q.urchin ? [0, 1, 0] : [0, 0.62, -0.78];
  k.anchor('hat', { bone: 'Disc', at: tip, up, r: q.urchin ? 0.62 * D : 0.7 * D * (5 / q.n) ** 0.25 });
  k.anchor('nose', { bone: 'Disc', at: q.urchin ? [0, mid, D] : [0, top, 0.3 * D], up: LOOK[q.form] });
  k.anchor('mouth', { bone: 'Disc', at: [0, q.low, 0], up: [0, -1, 0] });
  k.anchor('saddle', { bone: 'Disc', at: [0, top, 0], r: D });
}
/** What is under it: a mouth in the middle, and two rows of little feet down every arm. */
function below(k: Kit, q: Plan): void {
  const s = skelOf(k), disc = k.on('Disc'), y = q.urchin ? q.mid - 0.8 * q.D * q.b('high') : q.low, z = q.brittle ? 0.03 : q.urchin ? 0.04 : 0.032;
  k.bead('dark', [0, y + 0.004, 0], [z, 0.008, z], disc, { rows: 5, cols: 14 });
  for (let i = 0; i < 5; i++) { const a = ((i + 0.5) / 5) * TAU, r = (e: number, h: number): V3 => [Math.sin(a) * e * z, y + h, Math.cos(a) * e * z]; k.spike('tooth', [r(1.05, 0.004), r(0.7, -0.004), r(0.16, -0.003)], z * 0.26, disc, { cols: 6, steps: 4, tip: 0.2, flat: 0.6 }); }
  if (q.brittle) return;
  if (q.urchin) {
    for (let i = 0; i < 40; i++) { const a = i * 2.39996, e = 0.3 + 0.55 * Math.sqrt(i / 40), c = k.flesh.onto([Math.sin(a) * e * q.D, y, Math.cos(a) * e * q.D]), p = c.p.clone(); foot(k, p, c.n, clamp(p.y / Math.max(0.3, -c.n.y), 0.012, 0.045), 0.0062, disc); }
    return;
  }
  // (short ones towards the tip, where a boot or a sock goes over them)
  for (const a of s.arms) {
    const N = Math.max(5, Math.round((a.long / 0.034) * (q.n > 10 ? 0.7 : 1)));
    for (let i = 0; i < N; i++) for (const g of [1, -1]) { const f = 0.16 + (0.8 * (i + (g > 0 ? 0.25 : 0))) / N, c = s.on(a, f, 180 + g * 24, 0), e = k.flesh.onto(c.p); foot(k, e.p, e.n.clone().addScaledVector(new Vector3(0, -1, 0), 1).normalize(), lerp(0.017, 0.008, smoothstep(0.5, 0.64, f)), 0.0068 * (1.15 - 0.5 * f), s.skinOf(a, f)); }
  }
}
/** One of its feet: a tube with a cup at its end. */
function foot(k: Kit, p: Vector3, n: Vector3, l: number, r: number, skin: Skin): void {
  const x = new Vector3(0.31, 0.2, 0.93).cross(n).normalize(), m = new Matrix4().makeBasis(x, n, new Vector3().crossVectors(x, n)).setPosition(p.clone().addScaledVector(n, -0.004));
  lathe(k.sink('foot'), [[r * 0.75, 0], [r * 0.6, l * 0.6], [r * 1.15, l * 0.86], [r * 1.05, l], [0, l * 0.96]], m, skin, { cols: 6 });
}
/** A ball's spines: the long ones all over it, short ones between. */
function spines(k: Kit, q: Plan, face: boolean): void {
  const c = new Vector3(0, q.mid, 0), h = q.D * 0.8 * q.b('high'), skin = k.on('Disc'), N = 104, look = new Vector3(0, 0.12, 1).normalize(), l0 = 0.25 * q.b('knobs');
  for (let i = 0; i < N * 2; i++) {
    const big = i < N, j = big ? i : i - N, y = 1 - (2 * (j + (big ? 0.5 : 0.9))) / N, e = Math.sqrt(1 - y * y), a = j * 2.39996 + (big ? 0 : 1.1), d = new Vector3(Math.sin(a) * e, y, Math.cos(a) * e);
    if (y < (big ? -0.42 : -0.7) || (face && d.angleTo(look) < (big ? 0.86 : 0.74))) continue;
    const p = c.clone().add(new Vector3(d.x * q.D, d.y * h, d.z * q.D)), n = new Vector3(d.x / q.D, d.y / h, d.z / q.D).normalize(), l = (big ? l0 * (0.72 + 0.42 * hash(j * 1.7)) * (y < 0 ? 1 + y * 0.9 : 1) : 0.052 * q.b('knobs')), w = new Vector3(hash(j) - 0.5, hash(j * 2.3) - 0.5, hash(j * 3.1) - 0.5).multiplyScalar(0.34), v = n.clone().add(w).normalize();
    // (its joint is a ball the spine stands on)
    if (big) stud(k, 'knob', p, n, 0.015, 0.8, skin);
    k.spike(big ? 'spine' : 'rim', [p.clone().addScaledVector(n, 0.002), p.clone().addScaledVector(v, l * 0.5), p.clone().addScaledVector(v, l)], big ? 0.0115 : 0.0055, skin, { cols: big ? 6 : 4, steps: big ? 4 : 2, tip: 0.12 });
    if (big && l > 0.1) k.spike('knob', [p.clone().addScaledVector(v, l * 0.34), p.clone().addScaledVector(v, l * 0.44)], 0.0118, skin, { cols: 6, steps: 1, tip: 0.84 });
  }
  if (!face) for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, r = 0.24 * q.D, o = k.flesh.onto([Math.sin(a) * r, q.top, Math.cos(a) * r]); k.bead('lamp', o.p, 0.0085, skin, { rows: 5, cols: 8 }); }
}
function smile(k: Kit, q: Plan): void {
  const e = eyeAt(q), D = q.D, disc = k.on('Disc');
  k.eye({ at: e, r: (q.urchin ? 0.21 : q.brittle ? 0.36 : 0.33) * D * k.b('eyes'), dir: LOOK[q.form], iris: 0.66, pupil: 0.66, lid: 8, slant: 5, rim: 0 });
  const at = (f: number): Vector3 => { const x = lerp(-0.36, 0.36, f) * D, sag = 1 - (2 * f - 1) ** 2; const c = k.flesh.onto(q.urchin ? [x, q.mid + (0.02 - 0.17 * sag) * D, D] : [x, q.top, (0.4 + 0.22 * sag) * D]); return c.p.addScaledVector(c.n, 0.002); };
  k.cord('dark', Array.from({ length: 11 }, (_, i) => at(i / 10)), 0.034 * D, disc, { cols: 6 });
  for (const f of [0, 1]) k.bead('dark', at(f), 0.05 * D, disc, { rows: 5, cols: 8 });
  for (const g of [1, -1]) { const c = k.flesh.onto(q.urchin ? [g * 0.66 * D, q.mid - 0.04 * D, 0.8 * D] : [g * 0.72 * D, q.top, 0.28 * D]); stud(k, 'cheek', c.p, c.n, 0.12 * D, 0.22, disc, 4); }
}

function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const q = plan(t), a = armOf(p), out = Math.hypot(p.x, p.z), under = q.urchin ? 0 : a >= 0 ? p.under(-34, 16) : edge(-p.ny, 0.35, 0.2);
  p.set(c.skin);
  if (p.on === 'lid') { p.tone(0.9); return; }
  if (q.urchin) { p.mix(c.dark, 0.6 * edge(cloud(p.x, p.y, p.z, 0.05, t.seed), 0.5, 0.1)); if (a >= 0) p.set(c.spine).mix(c.pale, 0.6 * edge(((p.along / 0.05) % 1 + 1) % 1, 0.6, 0.1)); return; }
  p.mix(c.pale, 0.3 * edge(noise(p.x, p.y, p.z, 0.035, t.seed + 2), 0.56, 0.2));
  const w = cells(p.x, p.y * 0.4, p.z, 0.058, t.seed);
  switch (t.pattern) {
    case 'netted': p.mix(c.dark, 0.85 * (1 - edge(w.d2 - w.d, 0.13, 0.08))); break;
    case 'mottled': p.mix(c.dark, 0.8 * patches(p, 0.09, 0.42, t.seed)).mix(c.pale, 0.7 * spots(p, 0.06, 0.2, t.seed + 5)); break;
    case 'banded': p.mix(c.dark, 0.9 * (1 - edge(Math.abs((((out - q.D * 0.6) / (q.brittle ? 0.085 : 0.1)) % 1 + 1) % 1 - 0.5) * 2 + 0.24 * (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5), 0.46, 0.08)) * (a >= 0 || out > q.D * 0.6 ? 1 : 0)); break;
    case 'rayed': { const m = a >= 0 ? 1 - edge(Math.abs(p.round - 90) + 26 * p.s + 14 * (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5), 46, 8) : 1 - edge(out / q.D, 0.9, 0.1); p.mix(c.dark, 0.9 * m); break; }
    case 'spotted': p.mix(c.dark, 0.9 * spots(p, 0.062, 0.27, t.seed)); break;
  }
  // its middle a shade deeper, the ends of its arms lighter
  if (a >= 0) p.mix(c.pale, 0.35 * edge(p.s, 0.86, 0.2)); else p.mix(c.dark, 0.12);
  if (under > 0) { p.mix(c.belly, under); if (a >= 0) p.mix(c.dark, 0.55 * (1 - edge(Math.abs(p.round + 90), 9, 6))); }
}

// ---- its clips ------------------------------------------------------------------------------------------------------------------------------------------
Object.assign(GAITS, { wheel: { time: 1.7, stride: 10.6, down: 0.6, off: { LF: 0, RF: 0, LB: 0, RB: 0 }, lift: 0 }, waddle: { time: 1.5, stride: 1.5, down: 0.6, off: { LF: 0, RF: 0, LB: 0, RB: 0 }, lift: 0 } });
const ball_ = (m: Moment): boolean => (m.skel.arms[0]?.bones.length ?? 0) < 3;
/** How far out its arms go, and how high its middle is as it lies. */
const reachOf = (m: Moment): number => Math.max(...m.skel.arms.map((a) => a.long + Math.hypot(a.joint[0].x, a.joint[0].z)));
const flatOf = (m: Moment): number => m.skel.at[m.skel.index.Disc].y;
/** Up on the two arms ahead of it, its back (and its face) ahead; `spin` leans it, `tall` how high its middle is over the ends of them. */
function upright(m: Moment, spin = 0, tall = Math.cos(0.63) * reachOf(m) * 0.96): void {
  if (ball_(m)) { m.y += 0.03; m.p.turn('Disc', -6, 0, spin); return; }
  m.y += tall + 0.3 * m.skel.wide(m.skel.arms[0], 0.8)[0] + 0.012 - flatOf(m);
  onEdge(m, 84, spin);
  // (one that would stand straight under it is in the way, and held out)
  m.each((a) => void a.flat(0, 1).lift((f) => (a.ahead > 0.6 && Math.abs(a.left) < 0.45 ? 26 + 60 * f : 0)));
}
const leg = (a: Arm): boolean => a.ahead > 0.6 && Math.abs(a.left) >= 0.45;
/** Which way is up for an arm at its side, as it stands: its own left on its left. */
const out = (a: Arm): number => (a.left >= 0 ? 1 : -1);
const CLIPS: Record<string, AnimalClip> = {
  // no voice, but a thousand little feet that all let go at once
  Call: clip('Pop off', 'voice', 2, false, (p, t, u, _a, m) => {
    m.ease(u, 0.4);
    const pull = keys(t, [[0, 0], [0.55, 1], [0.66, 1], [0.76, -0.25], [0.95, 0.06], [1.2, 0], [2, 0]]), up = Math.max(0, pull);
    m.each((a) => void a.lift((f) => (ball_(m) ? -26 : -34) * up * Math.sin(Math.PI * Math.min(1, f * 1.1)) + (ball_(m) ? 0 : 30 * up * f)));
    m.y += (ball_(m) ? 0.04 : 0.11) * up + 0.05 * hold(t, 0.66, 0.74, 0.76, 0.9);
    // (its arms hang on what is made bigger here, so only a little)
    grow(p, 'Disc', 1 - 0.05 * up + 0.05 * Math.max(0, -pull), 1 + 0.1 * up, 1 - 0.05 * up);
    m.each((a) => void a.curl(70 * hold(t, 0.68, 0.8, 0.9, 1.5) * (0.6 + 0.6 * a.h), 0.5));
    p.blink(0.8 * hold(t, 0.35, 0.55, 0.68, 0.9));
  }, { marks: { call: 0.7 } }),
  TurnOver: clip('Land on its back', 'tricks', 7.2, false, (p, t, u, _a, m) => {
    // flipped by a wave, a good while of thinking, two arms under, and over
    const over = keys(t, [[0, 0], [0.3, 0], [2, 188], [2.3, 175], [2.5, 180], [4.4, 180], [5, 208], [6, 330], [6.4, 365], [6.7, 360], [7.2, 360]]), r = ball_(m) ? 0.12 : Math.min(0.3, reachOf(m) * 0.62), back = hold(t, 1.3, 2.1, 4.4, 6), side = Math.abs(Math.sin((over * Math.PI) / 180));
    m.ease(u, 1 - back);
    m.y += r * side * (over > 200 ? 0.8 : 1.15) + 0.018 * back + 0.045 * hold(t, 3.9, 4.4, 4.9, 5.6) + 0.04 * hold(t, 0.25, 1, 1.1, 2);
    p.turn('Disc', 5 * wave(t * 0.7) * back, 0, over);
    // on its back it feels about for something to hold
    m.each((a) => void a.lift((f) => -back * (22 + 62 * f * (0.6 + 0.4 * wave(t * 0.75 + a.h)))).bend((f) => back * 34 * f * wave(t * 0.6 + a.h * 2)));
    const dig = hold(t, 3.9, 4.5, 4.9, 5.8);
    m.each((a) => { if (a.left < -0.3) a.lift((f) => 60 * dig * f); else if (a.left > 0.3) a.lift((f) => -40 * dig * f); });
    p.blink(Math.max(0.9 * hold(t, 0.4, 0.8, 1.8, 2.3), hold(t, 3.1, 3.3, 3.35, 3.6)));
  }),
  CartWheel: clip('Roll like a wheel', 'tricks', 'wheel', true, (p, _t, u, _a, m) => {
    m.float = true;
    if (ball_(m)) { p.turn('Disc', 360 * u, 0, 0); m.y += 0.18 + 0.02 * Math.abs(wave(u * 5)); m.each((a) => void a.lift(40)); return; }
    // (on the ends of its arms by turns: its middle goes up over each and down between two)
    m.y += Math.max(...m.skel.arms.map((a) => reachOf(m) * Math.cos(((a.way - 90) / 360 + u) * TAU) + m.skel.wide(a, 1)[0])) - flatOf(m);
    p.turn('Disc', 0, 0, -90).turn('Disc', 0, 360 * u, 0);
    m.each((a) => void a.flat(3 * wave(u + a.h), 1));
    p.blink(0.15);
  }),
  Cling: clip('On the glass', 'tricks', 6, true, (p, _t, u, _a, m) => {
    // on a pane, belly to whoever looks in: it slides, catches itself, and goes up again
    m.float = true;
    const y = keys(u, [[0, 0], [0.3, -0.55], [0.34, -0.58], [0.38, -0.5], [0.46, -0.5], [0.94, 0], [1, 0]]), climb = hold(u, 0.44, 0.52, 0.88, 0.95), s = reachOf(m);
    if (ball_(m)) p.turn('Disc', -90, 0, 0); else onEdge(m, -88, 180);
    m.y += s * 1.1 + 0.4 * s * y;
    m.each((a) => {
      const w = step(u * 6 + (a.info.i * 0.4), 0.55);
      a.flat(0, 1).bend((f) => (7 * wave(u + a.h) + 14 * climb * w.way * a.left) * f).lift((f) => (4 * wave(u * 2 + a.h) + 40 * climb * w.up * f - 3) * smoothstep(0.1, 0.8, f));
      // (what is above drags after as it slips)
      a.bend((f) => 24 * f * out(a) * -Math.sign(a.ahead || 1) * hold(u, 0.02, 0.1, 0.28, 0.36) * Math.abs(a.left));
    });
    p.turn('Disc', 0, 4 * wave(u) + 5 * hold(u, 0.3, 0.33, 0.35, 0.42), 0);
    p.blink(0.5 * hold(u, 0.05, 0.12, 0.3, 0.4));
  }),
  WalkOnTwo: clip('Walk upright', 'tricks', 'waddle', true, (p, _t, u, a, m) => {
    const g = gaitOf(a, 'waddle');
    if (ball_(m)) { m.style.go(m, u, g, { fast: 0.6, turn: 0 }); m.y += 0.03; p.turn('Disc', 0, 0, 9 * wave(u)); return; }
    // (its middle goes over the leg it stands on, as over a stilt: the higher of the two is what counts)
    const swing = (Math.atan2((g.stride * m.skel.high * g.down) / 2, reachOf(m) * 0.8) * 180) / Math.PI, legs = [0, 0.5].map((d) => { const s = step(u + d, g.down); return Math.cos(((swing * s.way + 6) * Math.PI) / 180) * (1 - 0.2 * s.up); });
    m.float = true;
    upright(m, 7 * wave(u + 0.02), reachOf(m) * 0.93 * Math.max(...legs));
    m.x += 0.05 * m.skel.high * wave(u + 0.02);
    p.left += 9 * wave(u + 0.25);
    m.each((x) => {
      if (leg(x)) { const s = step(u + (x.left > 0 ? 0 : 0.5), g.down); x.lift(swing * s.way + 6).bend(-out(x) * 12).lift((f) => 34 * s.up * f); }
      else x.bend((f) => out(x) * (x.ahead < -0.9 ? 8 * wave(u + 0.3) * f : -16 + 24 * f + 9 * wave(u * 2 + 0.1))).lift((f) => 16 * wave(u + (x.left > 0 ? 0.5 : 0)) * (0.5 + f));
    });
    p.blink(0.1);
  }),
  Wave: clip('Hello, you', 'tricks', 3.6, false, (p, t, _u, _a, m) => {
    const k = hold(t, 0.1, 0.75, 2.8, 3.5), w = hold(t, 0.75, 1.1, 2.5, 2.8);
    m.ease(t / 3.6, 1 - k);
    m.to(k, (b) => {
      upright(b, 5 * wave(t * 0.9) * w);
      b.each((a) => { if (!leg(a)) a.bend((f) => out(a) * (a.ahead < -0.9 ? 6 * wave(t) * f - 20 * w * f : -14 + 18 * f)); });
      const h = b.near(108);
      h.flat(8, 1).bend((f) => 6 * w + (18 + 22 * f) * w * wave(t * 1.9 - 0.12 * f)).lift(10 * w);
    });
    m.y += 0.03 * hold(t, 0.55, 0.8, 0.85, 1.05);
    p.blink(0.5 * hold(t, 1.2, 1.4, 1.7, 1.9));
  }),
  StarJump: clip('Star jumps', 'tricks', 1.5, true, (p, _t, u, _a, m) => {
    // the only one who has been at it all along
    const o = smoothstep(0.14, 0.4, u) * (1 - smoothstep(0.64, 0.9, u)), hop = Math.sin(Math.PI * clamp((u - 0.12) / 0.3, 0, 1)) + Math.sin(Math.PI * clamp((u - 0.62) / 0.3, 0, 1)), dip = hold(u, 0, 0.05, 0.06, 0.14) + hold(u, 0.4, 0.48, 0.52, 0.62) + hold(u, 0.9, 0.96, 0.98, 1);
    upright(m, 0);
    m.y += 0.14 * m.skel.high * 2 * hop - 0.03 * dip + (ball_(m) ? 0 : 0.15 * (1 - o) * reachOf(m));
    if (ball_(m)) { m.each((a) => void a.lift(34 * o - 12 * (1 - o))); return; }
    m.each((a) => { if (leg(a)) a.bend(out(a) * lerp(-24, 4, o)); else if (a.ahead < -0.9) a.lift((f) => 14 * f * wave(u * 2 + 0.2)); else a.bend((f) => out(a) * (lerp(-44, 30, o) + 10 * f * wave(u * 2 - 0.1))); });
    grow(p, 'Disc', 1 + 0.05 * dip, 1, 1 - 0.06 * dip);
    p.blink(0.4 * dip);
  }),
};

// ---- what it wears -------------------------------------------------------------------------------------------------------------------------------------
const at3 = (m: Matrix4, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyMatrix4(m);
/** The frame of its face, whether it has one or not: +Z out of it, +Y to its forehead. */
function faceOf(k: Kit, q: Plan): Matrix4 {
  const z = new Vector3(0, ...(q.urchin ? [0.28, 0.96] : [0.94, 0.34]) as [number, number]).normalize(), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(z, x), at = k.flesh.onto(q.urchin ? [0, q.mid + 0.22 * q.D, q.D] : [0, q.top, -0.06 * q.D]).p;
  return new Matrix4().makeBasis(x, y, z).setPosition(at);
}
/** The frame of a thing that lies on its skin at a place: +Z out, +Y to its forehead. */
function lying(k: Kit, q: Plan, x: number, z: number, off = 0): { m: Matrix4; skin: Skin } {
  const c = k.flesh.onto(q.urchin ? [x, q.mid - z, q.D] : [x, q.top, z]), y = q.urchin ? new Vector3(0, 1, 0) : new Vector3(0, 0, -1);
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  return { m: new Matrix4().makeBasis(new Vector3().crossVectors(y, c.n), y, c.n).setPosition(c.p.addScaledVector(c.n, off)), skin: k.on('Disc') };
}
const WEAR: WearDef[] = [
  {
    id: 'starfish-sunglasses', label: 'Sunglasses', about: 'For somebody who lies on the beach for a living.', slot: 'face',
    channels: { frame: { kind: 'plastic', color: '#e8503c' }, lens: { kind: 'glass', color: '#24303c', opacity: 0.86 }, shine: { kind: 'plastic', color: '#f4fbff' }, pin: { kind: 'metal', color: '#e3d9b8' } },
    build(k) {
      const q = plan(k.traits), D = q.D, s = k.on('Disc'), friendly = k.traits.options.face === 'friendly', up = friendly ? 0.33 * D * k.b('eyes') * (1 + 0.12 * k.traits.toon) : 0.12 * D, m = shift(faceOf(k, q), 0, 0, up + 0.06 * D), w = 0.4 * D, cx = 0.47 * D;
      // each a rounded square, wider above than below
      const rim = (g: number, a: number, e: number, z: number): Vector3 => { const c = Math.cos(a), n = Math.sin(a), r = Math.pow(Math.abs(c) ** 3 + Math.abs(n) ** 3, -1 / 3) * w * e; return at3(m, g * (cx + c * r * (1 + 0.1 * n)), n * r * 0.84, z - 0.16 * Math.abs(cx + c * r) ** 2 / D); };
      for (const g of [1, -1]) {
        const N = k.n(28);
        sweep(k.sink('frame'), Array.from({ length: N }, (_, i) => rim(g, (i / N) * TAU, 1, 0)), () => [0.05 * D, 0.062 * D], s, { closed: true, cols: 6, up: new Vector3(0, 0, 1).transformDirection(m) });
        sheet(k.sink('lens'), 4, N, (u, v, o) => void o.copy(rim(g, u * TAU, Math.max(0.001, v) * 0.98, 0.05 * D * (1 - v * v))), () => s, new Vector3(0, 0, 1).transformDirection(m), true);
        // light on it, two strokes
        for (const [x, l] of [[-0.3, 0.42], [-0.08, 0.26]]) k.cord('shine', [at3(m, g * cx + (x - 0.1) * w, 0.1 * w - l * w * 0.5, 0.058 * D), at3(m, g * cx + (x + 0.14) * w, 0.1 * w + l * w * 0.5, 0.058 * D)], [0.004 * D, 0.032 * D], s, { cols: 4, up: new Vector3(0, 0, 1).transformDirection(m) });
        k.bead('pin', at3(m, g * (cx + w * 1.02), w * 0.46, 0.035 * D), 0.035 * D, s, { rows: 4, cols: 7 });
        // its side goes back over the skin to where an arm begins
        const h = at3(m, g * (cx + w * 1.06), w * 0.46, -0.05 * D), e = k.flesh.onto(q.urchin ? [g * 1.05 * D, q.mid + 0.34 * D, 0] : [g * 1.12 * D, q.top, -0.52 * D]), f = h.clone().lerp(e.p, 0.55), on = k.flesh.onto(f);
        if (on.p.distanceTo(f) < 0.03 * D || f.clone().sub(on.p).dot(on.n) < 0.03 * D) f.copy(on.p).addScaledVector(on.n, 0.04 * D);
        k.cord('frame', [at3(m, g * (cx + w * 0.96), w * 0.46, -0.01 * D), h, f, e.p.clone().addScaledVector(e.n, 0.03 * D)], [0.028 * D, 0.045 * D], s, { cols: 6 });
      }
      k.cord('frame', [at3(m, -cx + w * 0.93, w * 0.2, 0), at3(m, 0, w * 0.34, 0.05 * D), at3(m, cx - w * 0.93, w * 0.2, 0)], 0.045 * D, s, { cols: 6 });
    },
  },
  {
    id: 'starfish-buckethat', label: 'Bucket hat', about: 'Stitched all round, with a fly in the band that has caught nothing but the hat.', slot: 'head',
    channels: { canvas: { kind: 'cloth', color: '#d8cba0' }, band: { kind: 'cloth', color: '#4f7a5c' }, thread: { kind: 'cloth', color: '#8a7a50' }, fly: { kind: 'cloth', color: '#d8483c' }, hook: { kind: 'metal', color: '#c9ced6' } },
    build(k) {
      const a = k.need('hat'), R = a.r, s = k.on(a.bone), m = k.stand('hat', { up: -R * 0.16 }), P = (p: [number, number][]) => p.map(([x, y]) => [x * R, y * R] as [number, number]);
      lathe(k.sink('canvas'), P([[1.0, 0], [0.97, 0.3], [0.88, 0.72], [0.8, 0.84], [0.66, 0.89], [0, 0.92]]), m, s, { cols: k.n(28) });
      // the brim hangs, a wave in it
      const sag = (p: Vector3, w: number, i: number) => { const v = [0, 0.5, 1, 1.02, 0.5, 0][i] ?? 0; p.y += 0.07 * R * v * Math.sin(w * 3 + 0.6); };
      lathe(k.sink('canvas'), P([[0.96, 0.1], [1.32, -0.12], [1.62, -0.37], [1.6, -0.42], [1.3, -0.18], [0.95, 0.03]]), m, s, { cols: k.n(36), warp: sag });
      lathe(k.sink('band'), P([[1.0, 0.07], [1.035, 0.09], [1.005, 0.32], [0.96, 0.33]]), m, s, { cols: k.n(28) });
      // stitches: rows round the brim and a seam round the crown
      const row = (r: number, y: number, v: number) => { for (let i = 0; i < 30; i++) { const e = (d: number) => { const w = ((i + d) / 30) * TAU, p = new Vector3(Math.cos(w) * r * R, y * R + 0.07 * R * v * Math.sin(w * 3 + 0.6) + 0.012 * R, Math.sin(w) * r * R); return p.applyMatrix4(m); }; k.cord('thread', [e(0.1), e(0.62)], 0.011 * R, s, { cols: 4 }); } };
      row(1.22, -0.05, 0.36);
      row(1.36, -0.145, 0.56);
      row(1.5, -0.265, 0.8);
      hoop(k, 'thread', m, 0.81 * R, 0.825 * R, 0.022 * R, s, 28);
      for (const g of [1, -1]) for (const y of [0.42, 0.54]) hoop(k, 'hook', shift(m, g * 0.95 * R - g * (y - 0.42) * 0.25 * R, y * R, 0, 0, 0, 90 + g * 12), 0.035 * R, 0, 0.012 * R, s, 10);
      // the fly
      const f = shift(shift(m, 0, 0.21 * R, 0, 0, 32), 0, 0, 1.04 * R);
      k.cord('hook', [[-0.14, 0.02, 0], [0.06, 0.03, 0.03], [0.17, -0.03, 0.04], [0.12, -0.12, 0.05], [0.04, -0.09, 0.06]].map(([x, y, z]) => at3(f, x * R, y * R, z * R)), 0.014 * R, s, { cols: 5 });
      for (let i = 0; i < 7; i++) k.lock(at3(f, -0.1 * R, 0.02 * R, 0.01 * R), new Vector3(-1 + 0.25 * i, 0.55 - 0.16 * i, 0.4 + 0.1 * (i % 3)).transformDirection(f), { len: R * (0.24 + 0.05 * (i % 3)), wide: R * 0.035, belly: 0.5, skin: s, sink: i % 2 ? 'fly' : 'thread' });
      k.bead('fly', at3(f, -0.05 * R, 0.025 * R, 0.03 * R), [0.08 * R, 0.045 * R, 0.045 * R], s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'starfish-scarf', label: 'Scarf', about: 'Wound about what it has decided is its neck.', slot: 'back',
    channels: { wool: { kind: 'knit', color: '#2f7f86' }, stripe: { kind: 'knit', color: '#f3dfa8' } },
    build(k) {
      const q = plan(k.traits), D = q.D, disc = k.on('Disc'), t = 0.07 * D, face = k.traits.options.face === 'friendly';
      if (q.urchin) k.strap('wool', [0, q.mid - 0.36 * D, 0], [0, 1, 0], { wide: 0.32 * D, thick: 0.12 * D, round: true, skin: () => disc });
      else {
        const a = skelOf(k).arms[0], f0 = q.brittle ? 0.12 : 0.24, l = (0.34 * D) / a.long;
        for (const [i, f] of [f0, f0 + l * 0.85].entries()) sleeve(k, a, 'wool', f, f + l, (v) => t * (0.6 + 0.9 * Math.sin(Math.PI * clamp(0.12 + v * 0.76, 0, 1)) + 0.2 * i), { rows: k.n(6), cols: 18 });
        for (const f of [f0 + l * 0.24, f0 + l * 1.2]) band(k, a, 'stripe', f, { off: t * 1.25, r: [t * 0.5, l * a.long * 0.13], cols: 18 });
      }
      // its two ends come down beside the face, over whatever is there
      for (const g of [1, -1]) {
        const w = 0.21 * D, z0 = q.urchin ? 0.34 : -0.36 - ((q.brittle ? 0.12 : 0.24) * skelOf(k).arms[0].long) / D, long = (g > 0 ? 0.5 : 0.12) - (q.urchin ? -1.05 : z0), N = 12, line = Array.from({ length: N + 1 }, (_, i) => { const v = i / N, x = g * (q.urchin ? 0.2 + 0.05 * Math.sin(v * 5) : (face ? lerp(z0 > -1 ? 0.8 : 0.3, 1.04, smoothstep(z0, Math.max(z0 + 0.3, -0.7), z0 + v * long)) : lerp(0.3, 0.98, smoothstep(0, 0.7, v))) + 0.05 * Math.sin(v * 6)) * D, z = (z0 + v * long * (q.urchin ? 0.72 : 1)) * D, c = k.flesh.onto(q.urchin ? [x, q.mid - z, D * 1.1] : [x, q.top + 0.02, z]); return { ...c, x }; });
        const at = (u: number, v: number, h: number, o: Vector3) => { const e = clamp(v, 0, 1) * N, i = Math.min(N - 1, Math.floor(e)), f = e - i, A = line[i], B = line[i + 1], n = A.n.clone().lerp(B.n, f).normalize(), d = B.p.clone().sub(A.p).normalize(), c = new Vector3().crossVectors(n, d).normalize(), p = A.p.clone().lerp(B.p, f).addScaledVector(c, (u - 0.5) * 2 * w), on = k.flesh.onto(p); return o.copy(p).addScaledVector(n, Math.max(0, on.p.clone().sub(p).dot(n)) + t * (0.35 + h) * (0.75 + 0.25 * Math.sin(Math.PI * u))); };
        const skin = (p: Vector3) => (q.urchin ? disc : k.skinAt(p));
        for (const h of [1, 0]) sheet(k.sink('wool'), k.n(16), 6, (u, v, o) => void at(u, v, h, o), (p) => skin(p), line[5].n.clone().multiplyScalar(h ? 1 : -1));
        for (const u of [0, 1]) k.cord('wool', Array.from({ length: 13 }, (_, i) => at(u, i / 12, 0.5, new Vector3())), t * 0.5, skin, { cols: 5 });
        for (const v of [0.72, 0.84]) sheet(k.sink('stripe'), 2, 6, (u, e, o) => void at(u, v + e * 0.06, 1.12, o), (p) => skin(p), line[9].n);
        // the fringe
        for (let i = 0; i < 6; i++) { const p = at((i + 0.5) / 6, 1, 0.5, new Vector3()), d = line[N].p.clone().sub(line[N - 1].p).normalize(); k.lock(p, d.addScaledVector(line[N].n, 0.12 * (i % 2 ? 1 : -0.4)), { len: 0.24 * D, wide: 0.04 * D, thick: 0.8, belly: 0.6, skin: skin(p), sink: i % 2 ? 'stripe' : 'wool' }); }
      }
      if (q.urchin) k.bead('wool', k.flesh.onto([0, q.mid - 0.36 * D, D]).p.addScaledVector(new Vector3(0, 0, 1), t), [0.2 * D, 0.2 * D, 0.12 * D], disc, { rows: 7, cols: 12 });
    },
  },
  {
    id: 'starfish-badge', label: 'Deputy\'s badge', about: 'A star for a star. It has never arrested anything that was not already standing still.', slot: 'back',
    channels: { tin: { kind: 'metal', color: '#e0b84a' }, rim: { kind: 'metal', color: '#b88a2c' }, ribbon: { kind: 'cloth', color: '#3a5f9a' } },
    build(k) {
      const q = plan(k.traits), D = q.D, { m, skin } = lying(k, q, 0, (q.urchin ? 0.52 : k.traits.options.face === 'friendly' ? 0.98 : 0.5) * D, 0.045 * D), R = (q.urchin ? 0.4 : k.traits.options.face === 'friendly' ? 0.46 : 0.62) * D, r = (a: number): number => { const v = Math.abs((((a / TAU) * 5) % 1 + 1) % 1 - 0.5) * 2; return R * lerp(0.46, 1, Math.pow(v, 1.25)); }, N = 60, up = new Vector3(0, 0, 1).transformDirection(m);
      const at = (a: number, e: number, z: number): Vector3 => at3(m, Math.sin(a) * r(a) * e, Math.cos(a) * r(a) * e, z);
      // a bit of ribbon behind it, notched
      for (const g of [1, -1]) sheet(k.sink('ribbon'), 5, 4, (u, v, o) => void o.copy(at3(m, (g * (0.2 + 0.22 * v) + (u - 0.5) * 0.3) * R, (-0.2 - 1.15 * v + 0.16 * v * Math.abs(u - 0.5) * 2 * (v > 0.9 ? -1 : 0)) * R, -0.018 * D + 0.03 * D * Math.sin(v * 4))), () => skin, up);
      sheet(k.sink('tin'), 5, N, (u, v, o) => void o.copy(at(u * TAU, Math.max(0.001, v), 0.055 * D + 0.1 * R * (1 - v))), () => skin, up, true);
      k.cord('rim', Array.from({ length: N }, (_, i) => at((i / N) * TAU, 1, 0.045 * D)), 0.045 * R, skin, { closed: true, cols: 6 });
      sheet(k.sink('rim'), 1, N, (u, v, o) => void o.copy(at(u * TAU, Math.max(0.001, v), 0.02 * D)), () => skin, up.clone().negate(), true);
      for (let i = 0; i < 5; i++) k.bead('rim', at((i / 5) * TAU, 1.05, 0.055 * D), 0.12 * R, skin, { rows: 6, cols: 10 });
      // a ring pressed into it, with a smaller star
      hoop(k, 'rim', shift(m, 0, 0, 0.055 * D + 0.07 * R, 90), 0.36 * R, 0, 0.022 * R, skin, 28);
      sheet(k.sink('rim'), 2, 40, (u, v, o) => void o.copy(at(u * TAU, Math.max(0.001, v) * 0.28, 0.055 * D + 0.13 * R - 0.03 * R * v)), () => skin, up, true);
    },
  },
  {
    id: 'starfish-tinsel', label: 'Tree-top tinsel', about: 'Eleven months a year it is just a starfish. Then the phone rings.', slot: 'back',
    channels: { tinsel: { kind: 'metal', color: '#f2cf5e', ink: false }, red: { kind: 'plastic', color: '#d23c3c' }, green: { kind: 'plastic', color: '#3f9a5a' }, cap: { kind: 'metal', color: '#c9ced6' }, thread: { kind: 'cloth', color: '#c9a24a' } },
    build(k) {
      const q = plan(k.traits), D = q.D, n = q.urchin ? 5 : q.n, s = skelOf(k);
      // round the middle and a little way out on every arm
      const on = (a: number): { p: Vector3; n: Vector3 } => { const out = 0.5 + 0.5 * Math.cos((a - Math.PI) * n), r = q.urchin ? 1 : lerp(0.98, q.brittle ? 1.7 : n > 8 ? 1.45 : 1.75, out); return k.flesh.onto(q.urchin ? [Math.sin(a) * D, q.mid + (0.16 + 0.16 * Math.cos(a * 5)) * D, Math.cos(a) * D] : [Math.sin(a) * r * D, q.top - 0.2 * q.H, Math.cos(a) * r * D]); };
      const N = k.n(110), line = Array.from({ length: N }, (_, i) => on((i / N) * TAU)), z = clamp(D, 0.08, 0.2), pts = line.map((c) => c.p.clone().addScaledVector(c.n, 0.09 * z)), skins = line.map((c) => (q.urchin ? k.on('Disc') : k.skinAt(c.p)));
      sweep(k.sink('thread'), pts, 0.05 * z, (_p, f) => skins[Math.round(f * N) % N], { closed: true, cols: 5 });
      for (let i = 0; i < N * 3; i++) { const j = Math.floor(i / 3), p = pts[j].clone().lerp(pts[(j + 1) % N], (i % 3) / 3), w = i * 2.39996, d = line[j].n.clone().multiplyScalar(0.55 + 0.6 * Math.max(0, Math.sin(w))).addScaledVector(new Vector3(0, 1, 0).cross(line[j].n).normalize(), 1.1 * Math.cos(w)).addScaledVector(new Vector3(hash(i) - 0.5, hash(i * 1.7) - 0.5, hash(i * 2.9) - 0.5), 1.1); k.lock(p, d, { len: z * (0.26 + 0.1 * hash(i * 3.3)), wide: z * 0.034, thick: 0.4, belly: 0.4, points: 2, skin: skins[j], sink: 'tinsel' }); }
      // a bauble on each arm (on every other one of many)
      s.arms.forEach((a, i) => {
        if (q.urchin ? i % 2 : n > 8 && i % 2) return;
        const f = q.urchin ? 0.5 : q.brittle ? 0.3 : 0.52, c = q.urchin ? { p: s.place(a, f).p, n: new Vector3(0, 1, 0) } : k.flesh.onto(s.on(a, f, 0).p), sk = s.skinOf(a, f), r = z * (q.brittle ? 0.2 : 0.27), p = c.p.clone().addScaledVector(c.n, r * 0.85), ch = i % 2 ? 'green' : 'red', d = s.place(a, f).d.clone().negate();
        k.bead(ch, p, r, sk, { rows: 9, cols: 14 });
        const m = new Matrix4().makeBasis(new Vector3().crossVectors(d, c.n).normalize(), d, new Vector3().crossVectors(new Vector3().crossVectors(d, c.n).normalize(), d)).setPosition(p);
        lathe(k.sink('cap'), [[0.34, 0.92], [0.34, 1.12], [0.28, 1.16], [0, 1.16]].map(([x, y]) => [x * r, y * r] as [number, number]), m, sk, { cols: 10 });
        hoop(k, 'cap', shift(m, 0, 1.27 * r, 0, 90), 0.13 * r, 0, 0.04 * r, sk, 10);
        band(k, a, 'thread', Math.max(0.02, f - (1.2 * r) / a.long), { off: 0.003, r: 0.05 * z, cols: 16 });
      });
    },
  },
  {
    id: 'starfish-wellies', label: 'Two wellies and the mittens', about: 'Boots for the arms it stands on, mittens for the rest. It says it can tell which are which.', slot: 'feet',
    channels: { rubber: { kind: 'plastic', color: '#f0c43c' }, sole: { kind: 'plastic', color: '#3f4a55' }, lining: { kind: 'knit', color: '#f3ead6' }, wool: { kind: 'knit', color: '#c8473c' }, cuff: { kind: 'knit', color: '#f6e3c0' } },
    build(k) {
      const s = skelOf(k), q = plan(k.traits);
      s.arms.forEach((a) => {
        const ahead = Math.cos((a.way * Math.PI) / 180), side = Math.sin((a.way * Math.PI) / 180), boot = ahead > 0.6 && Math.abs(side) >= 0.45, w = s.wide(a, 0.8), z = Math.max(w[0], 0.022), off = Math.max(q.brittle || q.urchin ? 0 : 0.0052, 0.16 * z);
        if (q.urchin && a.i % 2) return;
        if (boot) {
          const from = q.brittle ? 0.84 : q.urchin ? 0.45 : 0.6, c = s.place(a, 1), g = s.skinOf(a, 1);
          sleeve(k, a, 'rubber', from, 1, (v) => off * (1.5 - 0.4 * v), { rows: k.n(8), cols: 16 });
          band(k, a, 'lining', from + 0.004, { off: off * 1.2, r: off * 1.1, cols: 16 });
          band(k, a, 'sole', from + (q.brittle ? 0.02 : 0.05), { off: off * 1.55, r: off * 0.42, cols: 16 });
          // the foot: toes to its back, which is ahead when it stands up
          const m = new Matrix4().makeBasis(c.x, c.d, new Vector3().crossVectors(c.x, c.d)).setPosition(c.p), t = new Vector3(0, 0, 1).transformDirection(m).dot(c.u) > 0 ? 1 : -1, h = z * 0.95;
          ball(k.sink('rubber'), shift(m, 0, h * 0.42, t * h * 0.52).scale(new Vector3(h * 0.98, h * 0.78, h * 1.5)), g, { rows: 10, cols: k.n(18), warp: (p) => { if (p.y > 0.55) p.y = 0.55 + (p.y - 0.55) * 0.2; } });
          const out = (e: number) => Array.from({ length: 26 }, (_, i) => { const w2 = (i / 26) * TAU; return at3(m, Math.cos(w2) * h * 0.99 * e, h * 0.9, t * h * 0.52 + Math.sin(w2) * h * 1.5 * e); });
          k.cord('sole', out(1), [h * 0.13, h * 0.1], g, { closed: true, cols: 6, up: c.d });
          sheet(k.sink('sole'), 2, 26, (u, v, o) => void o.copy(at3(m, Math.cos(u * TAU) * h * 0.99 * v, h * 0.98, t * h * 0.52 + Math.sin(u * TAU) * h * 1.5 * v)), () => g, c.d, true);
          for (let i = -2; i <= 2; i++) k.cord('sole', [at3(m, -h * 0.66 * Math.sqrt(1 - (i / 3) ** 2), h * 1.0, t * h * 0.52 + i * h * 0.46), at3(m, h * 0.66 * Math.sqrt(1 - (i / 3) ** 2), h * 1.0, t * h * 0.52 + i * h * 0.46)], h * 0.07, g, { cols: 5 });
        } else {
          const from = q.brittle ? 0.86 : q.urchin ? 0.55 : 0.68, f = lerp(from, 1, 0.42), c = s.on(a, f, side >= 0 || a.way === 180 ? 90 : -90, off * 0.4), d = s.place(a, f).d, g = s.skinOf(a, f);
          sleeve(k, a, 'wool', from, 1, (v) => off * (1.1 + 0.5 * Math.sin(Math.PI * v)), { end: true, rows: k.n(9), cols: 16 });
          sleeve(k, a, 'cuff', from - 0.035, from + 0.055, off * 1.75, { rows: 3, cols: 16 });
          for (let i = 0; i < 12; i++) { const p = [from - 0.03, from + 0.05].map((v) => s.on(a, v, i * 30, off * 1.78).p); k.cord('cuff', p, off * 0.34, s.skinOf(a, from), { cols: 4 }); }
          k.lock(c.p, c.n.clone().multiplyScalar(0.8).addScaledVector(d, 0.75), { len: z * 1.25, wide: z * 0.4, thick: 0.9, belly: 0.62, skin: g, sink: 'wool' });
        }
      });
    },
  },
];

registerSpecies({
  id: 'starfish',
  label: 'Starfish',
  about: 'Five arms, no brain and no hurry: common star, cushion, sunflower, sun star, brittle star, blue, chocolate-chip and a sea urchin.',
  group: 'water',
  plan: 'tentacled',
  scale: 0.34,
  sliders: {
    arms: { label: 'Length of its arms', min: 0.62, max: 1.4 },
    fat: { label: 'Width of its arms', min: 0.6, max: 1.7 },
    disc: { label: 'Size of its middle', min: 0.7, max: 1.6 },
    high: { label: 'How high it stands', min: 0.7, max: 1.8 },
    knobs: { label: 'Knobs, horns and spines', min: 0.4, max: 1.7 },
    eyes: { label: 'Eyes of a friendly one', min: 0.6, max: 1.4 },
  },
  options: {
    form: { label: 'Kind', values: ['star', 'brittle', 'urchin'] },
    arms: { label: 'How many arms', values: ['five', 'six', 'eight', 'eleven', 'eighteen'] },
    skin: { label: 'On its back', values: ['knobbed', 'smooth', 'horned', 'bristly'] },
    face: { label: 'Face', values: ['none', 'friendly'] },
  },
  patterns: ['plain', 'netted', 'mottled', 'banded', 'rayed', 'spotted'],
  shapedBy: ['seed'],
  colors: { skin: '#e0823c', dark: '#a84a24', pale: '#f6b878', belly: '#f7dcb0', knob: '#fbe3b8', rim: '#f2b06c', foot: '#f8ead0', cheek: '#f08a7a', spine: '#8d62bd', eyes: '#3a2f28' },
  breeds: {
    common: { label: 'Common star', about: 'Orange, knobbly, and firmly attached to the pier.', options: { skin: 'knobbed' }, pattern: 'netted' },
    cushion: { label: 'Cushion star', about: 'All middle. Children sit on it once.', size: 0.9, body: { arms: 0.66, fat: 1.6, disc: 1.55, high: 1.6, knobs: 0.8 }, options: { skin: 'knobbed' }, pattern: 'mottled', colors: { skin: '#c8563c', dark: '#7e2c2c', pale: '#f0a070', belly: '#f4d3a8', knob: '#f7c98a', rim: '#e8a05c', foot: '#fbe8cc' } },
    sunflower: { label: 'Sunflower star', about: 'Eighteen arms and the only starfish anybody has had to run from.', size: 2, body: { fat: 0.95, high: 0.95, knobs: 1.1 }, options: { arms: 'eighteen', skin: 'bristly' }, pattern: 'plain', colors: { skin: '#b0588e', dark: '#6f3a78', pale: '#e8a0b8', belly: '#f3d2d8', knob: '#fff0e8', rim: '#d88ab0', foot: '#f7e0dc' } },
    sunstar: { label: 'Sun star', about: 'Rings of red and white, as if somebody had to land on it.', size: 1.2, body: { arms: 0.9, disc: 1.25, fat: 0.95 }, options: { arms: 'eleven', skin: 'bristly' }, pattern: 'banded', colors: { skin: '#f3dcc0', dark: '#c0392f', pale: '#fff3e0', belly: '#f8e6cc', knob: '#fff6ea', rim: '#e07a5c', foot: '#fbeedd' } },
    brittle: { label: 'Brittle star', about: 'A coin with five snakes on it, and it rows.', size: 0.8, options: { form: 'brittle' }, pattern: 'banded', colors: { skin: '#d8b48a', dark: '#6b3f34', pale: '#f3e0bd', belly: '#efdcbc', knob: '#b87a5a', rim: '#c99a72', foot: '#f3e6cf' } },
    blue: { label: 'Blue star', about: 'Really that blue. Nobody has painted it.', size: 1.1, body: { arms: 1.18, fat: 0.62, disc: 0.86, high: 1.05 }, options: { skin: 'smooth' }, pattern: 'plain', colors: { skin: '#2f6fd0', dark: '#1f3f9a', pale: '#6fb0f0', belly: '#a9cdea', knob: '#5f9ae8', rim: '#4f8fe0', foot: '#f0d89a' } },
    chocolatechip: { label: 'Chocolate-chip star', about: 'Do not eat it. It has been asked about this before.', size: 0.9, body: { fat: 1.15, high: 1.2, disc: 1.12, arms: 0.92 }, options: { skin: 'horned' }, pattern: 'plain', colors: { skin: '#e6c08c', dark: '#b98a56', pale: '#f6deb4', belly: '#fbecd0', knob: '#4a2a20', rim: '#d8a468', foot: '#f3b8a8' } },
    urchin: { label: 'Sea urchin', about: 'The cousin nobody hugs. It walks on its spines and trusts no one.', size: 0.7, options: { form: 'urchin' }, colors: { skin: '#5a3a78', dark: '#2e1f4a', pale: '#a87fc8', belly: '#7a5a98', knob: '#d3aeea', rim: '#e8c8f4', foot: '#f0a8b8', spine: '#7d52ae' } },
  },
  skeleton,
  flesh,
  paint,
  fur: null,
  lidShut: 104,
  parts,
  clips: CLIPS,
  wear: WEAR,
  bare: ['neck', 'body', 'tail'],
  gaits: { amble: { time: 3, stride: 0.6, down: 0.68 }, scurry: { time: 1.5, stride: 0.95, down: 0.58 }, tiptoe: { time: 4.2, stride: 0.4, down: 0.75 }, pulse: { time: 2.6, stride: 0.8 }, jet: { time: 1.5, stride: 1.4 } },
  manner: { tempo: 0.72 },
  channels: {
    knob: { kind: 'skin', color: 'knob' }, rim: { kind: 'skin', color: 'rim' }, spine: { kind: 'skin', color: 'spine', ink: false }, thorn: { kind: 'skin', color: 'rim', ink: false }, sieve: { kind: 'skin', color: 'pale' }, foot: { kind: 'skin', color: 'foot', ink: false }, dark: { kind: 'skin', color: '#2a1a1c' }, tooth: { kind: 'skin', color: '#f6ead2' }, cheek: { kind: 'skin', color: 'cheek', ink: false }, lamp: { kind: 'glow', color: '#8fd8ff' },
  },
});
