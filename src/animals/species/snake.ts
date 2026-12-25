import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { clip, dead, nest, stand, twitch } from '../clips/serpent';
import { keep, recall } from '../keep';
import type { Kit } from '../kit';
import { cells, edge, noise, RGB, Spot } from '../paint';
import { APose, hold, keys, ramp, wave } from '../pose';
import { band, breathe, drawn, ease, flick, grow, Line, scarf, serpent, SerpentSkel, skelOf, ringed, scaleAt, sleeve, Track, trunk, where, Where } from '../serpents';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const D = Math.PI / 180;
/** How big the head is, and how long and how thick the body: what everything on it goes by. */
const headOf = (t: Traits): number => 1.32 * t.body.head * (1 + 0.14 * t.toon);
const longOf = (t: Traits): number => 3.3 * t.body.long;
const RISE = 0.92;
/** Half the width of the body: a narrow neck, thickest before the middle, and a tail that runs out to a point (or a paddle). */
function girth(t: Traits, f: number): [number, number, number] {
  const T = 0.082 * t.body.thick, H = headOf(t), neck = Math.min(0.96, 0.7 * t.body.neck), tail = 0.36 * t.body.tail;
  const r = T * lerp(neck, 1, smoothstep(0.02, 0.33, f)) * (1 - (t.options.tail === 'rattle' ? 0.68 : 0.88) * Math.pow(smoothstep(1 - tail * 1.5, 1, f), 1.15));
  const w = Math.max(r, lerp(0.05 * H * Math.min(1, t.body.neck), 0, smoothstep(0, 0.05, f)));
  if (t.options.tail === 'paddle') { const k = smoothstep(0.8, 0.9, f); return [lerp(w, 0.014, k), lerp(w * 0.96, T * 0.86 * (1 - 0.6 * smoothstep(0.95, 1, f)), k), lerp(w * 0.84, T * 0.8 * (1 - 0.6 * smoothstep(0.95, 1, f)), k)]; }
  return [w, w * 0.95, w * 0.84];
}
const EYE = (t: Traits): V3 => { const H = headOf(t), w = 0.7 + 0.3 * t.body.jaw; return [0.0405 * w * H, (0.0245 + 0.0235 * Math.max(0, t.body.eyes - 1)) * H, (0.052 + 0.066 * t.body.snout) * H]; };

function skeleton(t: Traits): SerpentSkel {
  const H = headOf(t), long = longOf(t), hood = t.options.hood === 'hood';
  const s = serpent({
    long, joints: 27, girth: (f) => girth(t, f), rest: ringed(long, RISE, (f) => Math.max(...girth(t, f))),
    chin: 0.05 * H, neck: 5, tail: 8, ribs: [0.02, 0.62], jaw: [0, -0.012 * H, 0.012 * H], eye: EYE(t),
    // (a cobra stands tall, a mamba taller; a fat viper folds its neck over its coils)
    style: { show, ...(hood ? { rear: 1, guard: 0.5, still: 0.6 } : { rear: lerp(1.2, 0.62, smoothstep(0.6, 1.35, t.body.thick)), guard: lerp(0.2, 1, smoothstep(0.6, 1.2, t.body.thick)) }), ...(t.options.tail === 'rattle' ? { flag: 86 } : {}) },
  });
  const h = s.j('Head'), at = (x: number, y: number, z: number): V3 => [x * H, h[1] + y * H, h[2] + z * H], sn = t.body.snout;
  s.bone('Tongue', 'Head', at(0, -0.013, 0.15 * sn)).bone('Tongue2', 'Tongue', at(0, -0.013, 0.24 * sn)).pair('Fork', 'Tongue2', at(0.002, -0.013, 0.24 * sn + 0.055));
  s.pair('Fang', 'Head', at(0.019, 0.006, 0.05 + 0.125 * sn));
  if (hood) [0.17, 0.32, 0.47].forEach((v, i) => { const q = s.place(v).p; s.pair(`Hood${i + 1}`, s.spine[s.boneAt(v)], [0.03, q.y, q.z]); });
  if (t.options.tail === 'rattle') { const e = s.place(long); s.bone('Rattle', s.spine[0], e.p.toArray() as V3); }
  return s;
}
/** What a snake has beside its line: a hood on ribs of its own, fangs that fold out as the mouth opens, a rattle. */
function show(p: APose, l: Line): void {
  const f = Math.max(l.fangs, smoothstep(24, 60, p.gape));
  p.both('Fang', -84 * f);
  // (folded it lies in the skin of the neck: its ribs, drawn in to where they hang)
  for (const i of [1, 2, 3]) for (const side of ['Left', 'Right']) { const k = clamp(l.hood * 1.12 - 0.04 * i, 0, 1.08); grow(p, `${side}Hood${i}`, [lerp(0.05, 1, k), 1, lerp(i === 3 ? 0.35 : 0.55, 1, k)]); }
  // (twelve times a second, and as often as fits into the clip: it may be a loop)
  if (l.rattle > 0) { const a = l.u > 0 ? Math.round((l.t / l.u) * 11.8) * TAU * l.u : 0; p.turn('Rattle', 0, 15 * l.rattle * Math.sin(a), 8 * l.rattle * Math.cos(a)); }
}

function flesh(k: Kit): void {
  const f = k.flesh, s = skelOf(k), t = k.traits, H = headOf(t), h = k.local('Head', H), W = t.body.jaw, sn = t.body.snout, z = (v: number) => (v < 0.05 ? v : 0.05 + (v - 0.05) * sn);
  keep<Seen>(t, { k: s, H, at: s.j('Head') });
  f.cell = 0.009;
  const top = s.j('Head')[1];
  f.finer('y', top - 0.1 * H, top + 0.1 * H, 1.7);
  trunk(k);
  const flat = 0.94 + 0.06 / W;
  f.tube({
    part: 'head', bones: ['Head'], k: 0.014, e: 2.3,
    keys: [
      { p: h(0, 0.002, -0.045), r: [0.047 * H, 0.042 * H, 0.04 * H] },
      { p: h(0, 0.004, 0.0), r: [0.06 * W * H, 0.046 * H * flat, 0.042 * H] },
      { p: h(0, 0.005, z(0.055)), r: [0.066 * W * H, 0.047 * H * flat, 0.041 * H] },
      { p: h(0, 0.001, z(0.12)), r: [0.051 * lerp(1, W, 0.5) * H, 0.042 * H, 0.036 * H] },
      { p: h(0, -0.005, z(0.175)), r: [0.042 * lerp(1, W, 0.25) * H, 0.036 * H, 0.031 * H] },
      { p: h(0, -0.008, z(0.21)), r: [0.0355 * H, 0.0305 * H, 0.027 * H] },
    ],
  });
  f.both(() => {
    // the glands behind the jaw, the ridge from the brow to the nose, the lip
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.045 * W, -0.006, 0.022), r: [0.032 * W * H, 0.034 * H, 0.05 * H], k: 0.02 });
    const e = EYE(t), b = (x: number, y: number, zz: number): V3 => { const c = s.j('Head'); return [e[0] + x * H, c[1] + e[1] + y * H, c[2] + e[2] + zz * H]; };
    f.tube({ part: 'brow', bones: ['Head'], k: 0.008, keys: [{ p: b(-0.006, 0.014, -0.034), r: 0.009 * H }, { p: b(-0.0005, 0.021, -0.006), r: [0.0125 * H, 0.0085 * H] }, { p: b(-0.008, 0.017, 0.026), r: 0.0095 * H }, { p: h(0.02, 0.013, z(0.2)), r: 0.008 * H }] });
  });
  f.mouth({ corner: h(0, -0.008, 0.02), tip: h(0, -0.02, z(0.26)), open: 9, gap: 0.009, sag: -0.006 * H, k: 0.006 });
  // (its own name for the cut: the paint says how far in the lips end, and the gums begin)
  for (const m of (f as unknown as { wedges: { cut: string }[] }).wedges) m.cut = 'gape';
  f.both(() => f.dig({ cut: 'nostril', at: h(0.021, 0.004, z(0.228)), r: 0.0062 * H, k: 0.004 }));
  // the scales pressed in: broad plates under the belly, and on the back as far as the mesh can have them
  const w: Where = { ...w0 }, o = scalesOf(t), high = 0.0026;
  f.relief((x, y, zz) => {
    where({ x, y, z: zz }, s, w);
    const T = s.thick(w.s);
    if (w.s < 0.03 || T < 0.03 || Math.abs(w.far - T) > 0.018) return 0;
    const e = scaleAt(s, w, o), run = smoothstep(0.03, 0.1, w.s) * smoothstep(0.03, 0.05, T);
    return high * run * (e.belly ? (e.tail ? smoothstep(0, 0.35, e.edge) : 0.4 + 0.6 * e.edge) : 0.85 * smoothstep(0, 0.7, e.edge)) - high * 0.6 * run;
  }, high);
  if (t.options.hood === 'hood') {
    const q = (v: number, w: number, x = 0): { p: V3; r: [number, number, number] } => { const c = s.place(v).p; return { p: [0.012 + w * 0.5 + x, c.y, c.z + 0.012 + w * 0.1], r: [w * 0.5 + 0.012, 0.0155, 0.0135] }; };
    f.both(() => f.tube({ part: 'hood', bones: ['LeftHood1', 'LeftHood2', 'LeftHood3'], k: 0.03, side: [1, 0, 0.28], keys: [q(0.055, 0.03), q(0.11, 0.092), q(0.18, 0.15), q(0.27, 0.165), q(0.37, 0.135), q(0.48, 0.082), q(0.58, 0.035), q(0.64, 0.012)] }));
  }
}

/** How many rows of scales lie over the back: they are as big on a thick body as on a thin one, and never so small that the eye loses them. */
const rowsOf = (t: Traits): number => 2 * Math.round(clamp(5.6 * t.body.thick * (1 / t.body.scales), 3, 10)) + 1;
const BELLY = 118;
const scalesOf = (t: Traits) => ({ rows: rowsOf(t), long: 1.2, belly: BELLY, plate: 0.6 });
const tri = (v: number): number => 4 * Math.abs(v - Math.floor(v) - 0.5) - 1, fr = (v: number): number => v - Math.floor(v);
const bump = (v: number, i: number, seed: number): number => fr(Math.sin(v * 91.7 + i * 47.3 + seed * 13.1) * 9631.7) - 0.5;

/** The colour of one scale, by where its middle is: `s` units behind the head, `r` degrees from the back. */
function pattern(p: Spot, c: Record<string, RGB>, t: Traits, s: number, r: number, id: number): void {
  const T = 0.082 * t.body.thick, a = Math.abs(r), f = s / longOf(t), kind = t.pattern, seed = t.seed;
  const base = () => p.set(c.coat).mix(c.shade, 0.55 * smoothstep(48, 6, a)).mix(c.light, 0.85 * edge(a, 96, 22));
  if (kind === 'blotched') {
    base();
    const gap = 4.1 * T, v = s / gap + 0.3 * bump(Math.floor(s / gap), 1, seed), i = Math.floor(v), u = v - i - 0.5, w = 0.34 + 0.1 * bump(i, 2, seed), d = Math.hypot(u / w, (r + 16 * bump(i, 3, seed)) / (62 + 24 * bump(i, 4, seed)));
    const v2 = v + 0.5, j = Math.floor(v2), u2 = v2 - j - 0.5, e = Math.hypot(u2 / 0.27, (a - 92) / (30 + 16 * bump(j, r > 0 ? 5 : 6, seed)));
    p.mix(c.light, 0.8 * (1 - edge(Math.min(d, e), 1.3, 0.1)));
    p.mix(c.dark, 1 - edge(Math.min(d, e), 1.03, 0.08)).mix(c.mark, 0.9 * (1 - edge(d, 0.56, 0.1))).mix(c.mark, 0.6 * (1 - edge(e, 0.42, 0.1)));
  } else if (kind === 'diamonds') {
    base();
    const gap = 3.5 * T, u = tri(s / gap + 0.25), d = Math.abs(u) + a / 74, tail = f > 0.87;
    if (!tail) p.mix(c.light, 1 - edge(d, 1.26, 0.06)).mix(c.dark, 1 - edge(d, 1.0, 0.06)).mix(c.mark, 1 - edge(d, 0.56, 0.08)).mix(c.dark, 0.8 * edge(tri(s / gap + 0.75) * -1 + a / 200, 0.35, 0.3) * edge(a, 84, 6) * (1 - edge(a, 106, 6)));
    else p.set(tri(s / (1.15 * T)) > 0 ? c.dark : c.light);
  } else if (kind === 'banded') {
    // a broad one, a thin pale one, a dark one, a thin pale one
    const v = fr((s - 0.115) / (5.4 * T));
    p.set(s < 0.03 ? c.dark : s < 0.115 ? c.light : v < 0.14 || (v >= 0.42 && v < 0.56) ? c.light : v >= 0.14 && v < 0.42 ? c.dark : c.coat);
    if (v >= 0.56 && id > 0.86) p.mix(c.dark, 0.6);
  } else if (kind === 'zigzag') {
    base();
    const gap = 3.3 * T, v = s / gap, z = 27 * clamp(1.7 * tri(v), -1, 1), d = Math.abs(r - z) / (25 + 6 * tri(2 * v));
    p.mix(c.light, 0.6 * (1 - edge(d, 1.35, 0.1))).mix(c.dark, 1 - edge(d, 1, 0.08));
    p.mix(c.dark, 0.85 * (1 - edge(Math.hypot((fr(v + (r > 0 ? 0 : 0.5)) - 0.5) / 0.2, (a - 84) / 13), 1, 0.15)));
  } else if (kind === 'collared') {
    base();
    const v = fr(s / (1.7 * T) + (r > 0 ? 0 : 0.5)), bar = Math.max(Math.abs(v - 0.5) / 0.17, Math.abs(a - 70) / 26);
    p.mix(c.dark, 0.9 * (1 - edge(bar, 1, 0.1))).mix(c.dark, 0.7 * (1 - edge(Math.max(Math.abs(fr(v + 0.5) - 0.5) / 0.13, a / 17), 1, 0.1)));
    if (a > 104) p.mix(c.dark, 0.5 * (id > 0.6 ? 1 : 0));
    const on = s - 0.05 + 0.02 * smoothstep(0, 60, a);
    if (on > 0 && on < 0.105) p.set(a < 15 ? c.dark : c.mark);
    else if (on >= 0.105 && on < 0.2 && a < 100) p.set(c.dark);
  } else if (kind === 'flecked') {
    base();
    const n = noise(s, 0, 3, 0.16, seed);
    if (a < 13 && n > 0.42 && id > 0.25) p.set(c.mark);
    if (a > 13 && a < 40 && id > 0.93) p.mix(c.mark, 0.8);
    p.mix(c.mark, 0.75 * edge(a, 102, 5) * (1 - edge(a, 116, 4)));
  } else if (kind === 'ringed') {
    base();
    const v = Math.abs(fr(s / (3.1 * T)) - 0.5) * 2, w = 0.52 - 0.2 * smoothstep(40, 150, a);
    p.mix(c.dark, 1 - edge(v, w, 0.06));
    if (v > w && v < w + 0.18) p.mix(c.light, 0.5);
  } else {
    base();
    // (plain, with a scale here and there that is not, and a few broad shadows of bands)
    p.mix(c.dark, 0.16 * edge(tri(s / (4.6 * T)), 0.35, 0.3) * (1 - edge(a, 96, 12)));
    if (id > 0.93 && a < 92) p.mix(c.mark, 0.4);
    if (t.options.hood === 'hood' && a > 118) { const q = Math.abs(s - 0.62) / 0.075; p.mix(c.dark, 0.85 * (1 - edge(q, 1, 0.1))); }
  }
}
const w0: Where = { s: 0, round: 0, far: 0, a: 0, b: 0 };
/** What the paint has to know of the body: its line, how big the head is, and where. */
interface Seen { k: SerpentSkel; H: number; at: V3 }
/** How far a place of the head (seen from above, both halves alike) is from lines. */
const lines = (x: number, z: number, ls: [number, number][][]): number => {
  let m = 9;
  for (const l of ls) for (let i = 0; i + 1 < l.length; i++) { const [ax, az] = l[i], dx = l[i + 1][0] - ax, dz = l[i + 1][1] - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, Math.hypot(x - ax - dx * u, z - az - dz * u)); }
  return m;
};
/** The great scales on top of the head of most snakes, as one half of them lies. */
const SHIELDS: [number, number][][] = [[[0, 0.232], [0, 0.15], [0.017, 0.14], [0.021, 0.098], [0, 0.082], [0, 0.008]], [[0, 0.197], [0.022, 0.192], [0.034, 0.186]], [[0, 0.152], [0.017, 0.14], [0.032, 0.144]], [[0.021, 0.098], [0.036, 0.09]], [[0.034, 0.08], [0.052, 0.074], [0.056, 0.026], [0.034, 0.002], [0, 0.008]]];
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const { k, H, at } = recall<Seen>(t)!, x = Math.abs(p.x) / H, y = (p.y - at[1]) / H, z0 = (p.z - at[2]) / H, sn = t.body.snout, z = z0 < 0.05 ? z0 : 0.05 + (z0 - 0.05) / sn, head = p.on === 'lid' || (Math.abs(p.x) < 0.16 * H && y > -0.07 && z > -0.03 && y < 0.09 && z0 < 0.4);
  if (!head) {
    const w = where(p, k, w0);
    // (a hood is flat: across it scales go by how far out they are, and not by the angle)
    if (p.part === 'hood' || w.far > 1.35 * k.thick(w.s)) { const r = Math.abs(w.a) / k.thick(w.s) / D; w.round = Math.sign(w.a) * (p.nz < 0 ? Math.min(BELLY - 1, r * 0.8) : 180 - Math.min(180 - BELLY - 4, r * 0.3)); }
    const e = scaleAt(k, w, scalesOf(t)), out = Math.abs(w.a), flat = p.part === 'hood' && p.nz > 0;
    pattern(p, c, t, e.s, e.belly ? 180 : e.round, e.id);
    if (e.belly) {
      // the plates of the belly, broad and pale, each with its edge over the next
      if (t.pattern !== 'banded' && t.pattern !== 'ringed') p.mix(c.light, 0.7);
      p.tone(e.tail ? 1 - 0.34 * (1 - edge(e.edge, 0.17, 0.12)) : 1 + 0.07 * (1 - edge(e.edge, 0.3, 0.2)));
      p.tone(0.97 + 0.06 * e.id);
    } else {
      p.tone(0.9 + 0.16 * e.id);
      p.tone(e.tail ? 1 - 0.5 * (1 - edge(e.edge, 0.3, 0.16)) : 1).mix([1, 1, 0.94], e.tail ? 0 : 0.2 * (1 - edge(e.edge, 0.42, 0.2)));
      if (t.options.keels !== 'smooth') p.tone(1 - 0.22 * (1 - edge(e.keel, 0.1, 0.08)));
    }
    if (t.options.hood === 'hood') mark(p, c, w.s, out, flat);
    return;
  }
  const small = t.options.crown === 'small', m = -0.0085 - 0.053 * (z - 0.02), dy = y - m;
  pattern(p, c, t, 0.012, p.ny > 0.25 ? 20 : p.ny > -0.4 ? 70 : 180, 0.5);
  if (t.pattern === 'banded') p.set(z > 0.12 ? c.dark : z > 0.03 ? c.light : c.dark);
  else if (t.pattern === 'ringed') p.set(z > 0.1 ? c.dark : c.coat).mix(c.mark, (1 - edge(Math.abs(z - 0.09), 0.018, 0.006)) * (p.ny > -0.2 ? 1 : 0));
  else {
    p.set(c.coat).mix(c.shade, 0.5 * edge(p.ny, 0.5, 0.2));
    // the dark way through the eye, and the pale lip under it
    const eye = 0.022 - 0.24 * Math.max(0, 0.1 - z), way = Math.abs(y - eye) / (0.0095 + 0.05 * Math.max(0, 0.09 - z));
    if (t.pattern === 'blotched' || t.pattern === 'diamonds' || t.pattern === 'zigzag') {
      p.mix(c.light, 0.85 * (1 - edge(way, 1.75, 0.15)) * edge(x, 0.02, 0.01));
      p.mix(c.dark, 0.95 * (1 - edge(way, 1, 0.12)) * edge(x, 0.018, 0.008));
      // the mark on its crown: an arrow, or two bars that run together
      const v = 0.02 + 0.2 * Math.max(0, 0.11 - z), arrow = t.pattern === 'zigzag' ? Math.abs(x - v) - 0.008 : x - v * smoothstep(0.185, 0.1, z);
      if (p.ny > 0.3 && z < 0.185) p.mix(c.dark, 0.85 * (1 - edge(arrow, 0, 0.004))).mix(c.mark, t.pattern === 'zigzag' ? 0 : 0.8 * (1 - edge(arrow, -0.014, 0.004)) * (z < 0.15 ? 1 : 0));
    }
    if (t.pattern === 'flecked') p.mix(c.dark, 0.5 * (1 - edge(way, 0.8, 0.2)) * edge(x, 0.02, 0.01));
    if (t.pattern === 'collared' && z < 0.012) p.mix(c.mark, p.ny > -0.3 && x > 0.016 ? 1 : 0);
    p.mix(c.light, edge(-y, 0.012 + 0.05 * Math.max(0, z), 0.01) * (p.ny < 0.35 ? 1 : 0));
  }
  if (p.on) return;
  if (p.cut === 'gape') {
    // the edge of the lips, then the gums, darker down the throat
    const wide = (0.03 + 0.036 * smoothstep(0.235, 0.12, z)) * lerp(1, t.body.jaw, smoothstep(0.2, 0.06, z)), deep = Math.min(wide - x, 0.236 - z);
    p.mix(c.mouth, edge(deep, 0.006, 0.003)).mix(c.throat, smoothstep(0.15, 0.03, z)).tone(1 - 0.45 * (1 - edge(deep, 0.005, 0.002)));
    return;
  }
  // the scales along both lips
  const lip = Math.abs(dy) < 0.021 && x > 0.004 && z > 0.02;
  if (lip) {
    const g = fr(z / 0.0215 + (dy > 0 ? 0 : 0.4));
    if (t.pattern !== 'banded') p.mix(c.light, 0.55);
    p.tone(1 - 0.45 * (1 - edge(Math.min(g, 1 - g), 0.07, 0.05)) * edge(Math.abs(dy), 0.003, 0.003));
    p.tone(1 - 0.4 * (1 - edge(Math.abs(Math.abs(dy) - 0.0195), 0.0014, 0.001)));
    if (t.options.crown === 'small' && dy > 0.006 && dy < 0.015 && z > 0.12 && Math.abs(g - 0.5) < 0.17) p.mix(c.nostril, 0.8);
  } else if (p.ny > -0.35) {
    if (small) { const q = cells(p.x, p.y, p.z, 0.0225 * H, 3, 0.55), v = q.d2 - q.d; p.tone(0.92 + 0.14 * q.id).tone(1 - 0.42 * (1 - edge(v, 0.13, 0.08))); }
    else if (p.ny > 0.2) { const d = lines(x, z, SHIELDS); p.tone(1 - 0.55 * (1 - edge(d, 0.0016, 0.0012))).mix([1, 1, 0.94], 0.1 * (1 - edge(d, 0.0062, 0.003))); }
    else { const q = cells(p.x, p.y, p.z, 0.027 * H, 5, 0.5); p.tone(1 - 0.4 * (1 - edge(q.d2 - q.d, 0.12, 0.08))); }
  } else { const g = fr(z / 0.026 + 0.6 * x / 0.05), q = Math.min(g, 1 - g); p.tone(1 - 0.26 * (1 - edge(q, 0.06, 0.05))).tone(1 - 0.3 * (1 - edge(x, 0.0018, 0.0012))); }
}
/** What is on the hood: from behind two feathered eyes joined by a bow, in front a pale throat with two dark places. */
function mark(p: Spot, c: Record<string, RGB>, s: number, x: number, front: boolean): void {
  if (front || p.nz > 0.2) { if (s > 0.1 && s < 0.6) p.mix(c.dark, 0.85 * (1 - edge(Math.hypot((x - 0.052) / 0.017, (s - 0.3) / 0.03), 1, 0.15))); return; }
  if (p.nz > -0.1) return;
  const d = Math.hypot((x - 0.058) / 1, (s - 0.255) / 1.15), bow = s > 0.255 ? Math.abs(Math.hypot(x / 0.058, (s - 0.255) / 0.13) - 1) * 0.05 : 9;
  p.mix(c.mark, 1 - edge(Math.min(d - 0.04, bow - 0.0135), 0, 0.005)).mix(c.dark, 1 - edge(Math.min(d - 0.027, bow - 0.006), 0, 0.005)).mix(c.mark, 1 - edge(d, 0.011, 0.004));
}

function parts(k: Kit): void {
  const t = k.traits, H = headOf(t), h = k.local('Head', H), sn = t.body.snout;
  const z = (v: number) => (v < 0.05 ? v : 0.05 + (v - 0.05) * sn), e = EYE(t), c = k.j('Head');
  k.eye({ at: [e[0], c[1] + e[1], c[2] + e[2]], r: 0.0235 * H * t.body.eyes, dir: [1, 0.12, 0.62], iris: 0.82, pupil: 0.5, shape: t.options.pupils === 'slit' ? 'slit' : 'round', lid: t.options.brow === 'stern' ? 34 : 10, slant: t.options.brow === 'stern' ? 17 : -4, rim: 0.2 });
  // the tongue as it is when it is out
  const T = k.j('Tongue'), T2 = k.j('Tongue2'), F = k.j('LeftFork'), line = k.chain(['Tongue', 'Tongue2']);
  k.cord('tongue', [T, [0, T[1], (T[2] + T2[2]) / 2], T2, [0, F[1], F[2]]], [0.0032 * H, 0.0066 * H], line, { cols: 6 });
  k.sides((s, side) => k.spike('tongue', [[0.001 * s, F[1], F[2] - 0.004], [0.007 * s * H, F[1], F[2] + 0.024 * H], [0.016 * s * H, F[1] + 0.004 * H, F[2] + 0.05 * H]], 0.0046 * H, k.on(`${side}Fork`), { cols: 6, steps: 5 }));
  k.sides((s, side) => { const a = h(0.019 * s, 0.006, 0.05 + 0.125 * sn); k.spike('fang', [a, [a[0], a[1] - 0.007 * H, a[2] - 0.026 * H], [a[0], a[1] - 0.003 * H, a[2] - 0.056 * H]], 0.0072 * H, k.on(`${side}Fang`), { cols: 7, steps: 6, tip: 0.06 }); });
  if (t.options.horns === 'horns') k.sides((s) => { const a = h(0.036 * s * (0.7 + 0.3 * t.body.jaw), 0.036, z(0.112)); k.spike('horn', [a, [a[0] + 0.008 * s * H, a[1] + 0.032 * H, a[2] - 0.006 * H], [a[0] + 0.012 * s * H, a[1] + 0.066 * H, a[2] - 0.03 * H]], 0.0125 * H, k.on('Head'), { rings: 4, deep: 0.22, cols: 8 }); });
  if (t.options.tail === 'rattle') {
    // rings of dry skin, one hung loose in the next
    const e = skelOf(k).place(longOf(t)), way = e.d.clone().negate(), n = 7, r = 0.029 * Math.sqrt(t.body.thick);
    k.spike('rattle', Array.from({ length: 5 }, (_, i) => e.p.clone().addScaledVector(way, -0.012 + i * 0.043)), r, k.on('Rattle'), { rings: n, deep: 0.42, tip: 0.55, cols: 10, flat: 0.8, up: e.u, steps: n * 6 });
  }
  // (what goes round its neck is under the hood, where there is one)
  const S = skelOf(k), at = neckAt(k), q = S.place(at);
  if (t.options.horns === 'horns') { const p = k.flesh.hit(h(0, 0, 0.018), [0, 1, 0]), w = k.flesh.hit(h(0, 0, 0.018), [1, 0, 0]); if (p && w) k.anchor('hat', { bone: 'Head', at: p, up: [0, 1, -0.12], r: w.x * 0.86 }); }
  k.anchor('neck', { bone: S.spine[S.boneAt(at)], at: q.p, up: q.u, ahead: q.d, r: S.thick(at) });
}

/** Over sand that gives way: it lies across its way in bends, and only where they are straight does it touch the ground, and there it lies still. What is between is thrown ahead through the air. */
const SIDE = new Track((q) => 71.3 + 70 * Math.cos(TAU * q), 1), [mx, mz] = SIDE.at(1), MID = [0, 1].map((i) => Array.from({ length: 32 }, (_, q) => SIDE.at(q / 32)[i] - (q / 32) * [mx, mz][i]).reduce((a, v) => a + v, 0) / 32);
function sidewind(l: Line, stride: number, u: number): void {
  // (a wave of turns that runs down the body moves every place of it by how it lies there less how the head does: nothing where the bend is at its end, if all of it goes on by `stride`)
  const L = stride / 0.992, mid = l.long * 0.5, near = 0.5, yaw = (s: number) => (71.3 + 70 * Math.cos(TAU * (s / L - u))) / 180 * Math.PI;
  const at = (s: number): V3 => { const [x, z] = SIDE.at(s / L - u), q = s / L - u, up = Math.abs(q - Math.round(q)) * 2; return [(MID[0] - x + (mid / L - u) * mx) * L, l.skel.wide(s)[2] + 0.15 * smoothstep(0.42, 0.95, up), (MID[1] - z + (mid / L - u) * mz) * L]; };
  const e = at(near), fore = drawn(near, near, e, (s) => { const k = smoothstep(near, 0.02, s), a = yaw(s) * (1 - k); return [Math.sin(a), 0, Math.cos(a)]; });
  l.along((s) => { if (s >= near) return at(s); const p = fore(s); return [p[0], lerp(at(s)[1], l.skel.chin + 0.1, smoothstep(near, 0.1, s)), p[2]]; });
  l.face = { left: 6 * wave(u), up: 4 };
}
const CLIPS: Record<string, AnimalClip> = {
  Rattle: clip('Shake the end of the tail', 'tricks', 3, true, (p, t, u, _a, l) => {
    // low in its coils, the end of the tail straight up: whoever has no rattle beats dry leaves with it
    nest(l, 1);
    const w = t % 1.5 < 1.1 ? 1 : 0.25;
    l.lift((s) => -84 * smoothstep(l.long * 0.8, l.long * 0.9, s)).bend((s) => 9 * w * smoothstep(l.long * 0.86, l.long, s) * Math.sin(u * TAU * 35));
    l.rattle = 1;
    l.rear(0.5, { long: 0.42, high: 60, bow: 26 });
    l.face = { left: 9 * wave(u), up: 4 };
    breathe(l, u * 2, 1.4);
    p.blink(0.25);
    flick(l, t, 0.6, 1.2, 2.3);
  }, { tempo: false }),
  Sidewind: clip('Sidewind', 'move', 'sidewind', true, (_p, t, u, a, l) => { sidewind(l, a.gaits.sidewind.stride, u); flick(l, t, 0.3); }),
  Hoop: clip('Roll as a hoop', 'tricks', 'hoop', true, (p, _t, u, a, l) => {
    // the end of its tail in its mouth, and away downhill; what is left over runs along beside
    const T = l.skel.thick(l.long * 0.3), R = a.gaits.hoop.stride / TAU - T, turn = (s: number) => u * TAU - s / R, side = (2.1 * T) / (TAU * R);
    l.along((s) => { const b = turn(s), r = R + (T - l.skel.thick(s)); return [(l.long / 2 - s) * side, R + T + r * Math.cos(b), r * Math.sin(b)]; }, (s) => [0, Math.cos(turn(s)), Math.sin(turn(s))]);
    l.face = { left: 12, up: -(turn(0) * 180) / Math.PI - 8, tilt: 0 };
    p.jaw(26);
    p.blink(0.45);
  }),
  Constrict: clip('Squeeze', 'tricks', 4.2, true, (p, t, u, _a, l) => {
    // round upon round about whatever it is, and tighter with every breath that one lets go
    const k = 0.5 - 0.5 * wave(u * 2 + 0.25), hug = Math.max(0, wave(u * 2)) ** 2;
    l.coil({ neck: 0.62, r: () => 2.25 - 0.2 * k });
    l.rear(0.8, { long: 0.62, high: 74, top: 0.42, way: 70, lean: 0 });
    l.centre();
    l.each((s, i) => (l.fat[i] += 0.1 * hug * smoothstep(0.55, 0.9, s) + 0.05 * hug * wave(s / 0.4 - u * 6)));
    l.face = { left: 118 + 8 * wave(u), up: -26 + 5 * wave(u * 2), tilt: -8 };
    p.blink(0.3 + 0.25 * k);
    flick(l, t, 0.5, 1.1, 3.1);
  }),
  DanceToFlute: clip('Dance to the flute', 'tricks', 4.8, true, (p, t, u, _a, l) => {
    // it cannot hear a note: it follows the end of the flute, over and back in a flat eight
    const x = wave(u), y = wave(u * 2);
    stand(l, 1, { way: 30 * x, lean: l.style.lean + 5 + 9 * y, long: l.style.rear * 1.12, bow: 16 * wave(u - 0.16), bows: 0.8 });
    l.face = { left: -13 * wave(u + 0.06), up: 5 + 5 * wave(u * 2 + 0.2), tilt: 16 * wave(u + 0.1) };
    l.hood = 1 + 0.06 * y;
    breathe(l, u * 2);
    twitch(l, 20, u * 4);
    p.blink(0.42 + 0.1 * y);
    flick(l, t, 1.05, 3.45);
  }),
  Shed: clip('Rub off its old skin', 'tricks', 5, true, (p, _t, u, _a, l) => {
    // its nose along the ground, one cheek and the other, and wave after wave from the head to the tail
    ease(l, 0, 0.8, 0.2);
    const r = wave(u * 2);
    l.bend((s) => 24 * r * smoothstep(0.7, 0.1, s));
    l.face = { left: 26 * wave(u * 2 - 0.08), up: -9, tilt: 42 * wave(u * 2 + 0.1) * (l.style.still > 0.3 ? 0.35 : 1) };
    l.twist((s) => 16 * Math.sin(TAU * (s / 0.9 - u * 3)) * smoothstep(l.style.still, l.style.still + 0.4, s));
    l.each((s, i) => (l.fat[i] += 0.13 * Math.max(0, Math.sin(TAU * (s / 1.25 - u * 3))) * smoothstep(0.02, 0.25, s) - 0.02));
    l.wave({ swing: 13, long: 0.8, at: u * 3 });
    l.centre();
    p.jaw(5 + 5 * wave(u * 4));
    p.blink(0.55 + 0.3 * r * r);
  }),
  HangFromBranch: clip('Hang from a branch', 'tricks', 5, true, (p, t, u, _a, l) => {
    // wound round something level, `R` from its middle, and the fore part of it hanging down in front, the head raised again
    const T = l.skel.thick(l.long * 0.45), R = Math.max(T * 1.55, 0.125), hang = Math.min(1.45, l.long * 0.42), high = hang + 0.18, pitch = (2.25 * T) / (TAU * R), sway = wave(u), sway2 = wave(u - 0.15);
    const way = (s: number): V3 => {
      if (s >= hang) { const b = Math.PI / 2 - (s - hang) / R; return [-pitch, -Math.sin(b), Math.cos(b)]; }
      const q = 1 - s / hang, d = lerp(-90, 28, smoothstep(0.4, 0.97, q)) / 180 * Math.PI + 0.13 * wave(u * 2 + q * 0.4) * q, x = 0.2 * sway * q + 0.34 * sway2 * q * q - pitch * smoothstep(0.2, 0, q);
      return [x, Math.sin(d), Math.cos(d)];
    };
    l.along(drawn(l.long, hang, [0.1, high, R], way), (s) => { const d = way(s); return [0, d[2], -d[1]]; }, hang);
    l.face = { left: 24 * wave(u + 0.1), up: 8 + 6 * wave(u * 2), tilt: 10 * sway };
    breathe(l, u * 2);
    p.jaw(3 * hold(t, 2, 2.3, 2.6, 3));
    flick(l, t, 0.6, 1.2, 3.3);
  }),
  PlayDead: clip('Play dead', 'tricks', 7, false, (p, t, _u, _a, l) => {
    // over on its back with its tongue out; one look whether that has done it; and dead again
    const k = ramp(t, 0.35, 1.3) * (1 - ramp(t, 5.7, 6.7)), look = hold(t, 3, 3.35, 4, 4.3), w = hold(t, 0, 0.25, 0.7, 1.3);
    dead(l, k);
    l.wave({ swing: 46 * w, long: 1.1, at: t * 1.4 }).centre();
    l.lift((s) => 26 * look * smoothstep(0.42, 0.1, s));
    l.face = { left: lerp(l.face.left ?? 0, 0, look), up: lerp(l.face.up ?? 0, 12, look), tilt: lerp(l.face.tilt ?? 0, 6, look) };
    l.nod.left = 26 * look * wave(t * 1.5);
    p.jaw(30 * k * (1 - 0.8 * look));
    l.tongue = k * (1 - look);
    p.blink(clamp(0.95 * k - 0.95 * look, 0, 1));
    flick(l, t, 6.35);
  }),
};

const neckAt = (k: Kit): number => (k.opt('hood') === 'hood' ? 0.68 : 0.13);
/** The bone a stiff thing on its body is on: the one that swells there, if there is one. */
const boneAt = (k: Kit, s: number): Skin => { const S = skelOf(k), i = S.boneAt(s); return k.on(S.ribs[i] ?? S.spine[i]); };
/** A bow of ribbon standing out along `n`, its loops to both sides along `x`: `size` from its middle to the end of a loop. */
function bow(k: Kit, channel: string, at: Vector3, n: Vector3, x: Vector3, size: number, skin: Skin, ends = 0): void {
  const y = new Vector3().crossVectors(n, x).normalize();
  for (const s of [1, -1]) {
    for (const side of [1, -1]) sheet(k.sink(channel), 8, 8, (u, v, out) => {
      const a = u * 2 - 1, w = 0.17 + 0.42 * Math.pow(v, 0.8) - 0.09 * Math.pow(v, 6), deep = Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) * 0.17 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.04 * Math.cos(a * 7) * (1 - v * 0.6) * v * 2;
      out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, a * w * size).addScaledVector(n, size * (0.1 + side * deep + fold));
    }, () => skin, n.clone().multiplyScalar(side));
    if (ends) k.lock(at.clone().addScaledVector(n, size * 0.05), x.clone().multiplyScalar(s * 0.55).addScaledVector(y, -1).addScaledVector(n, 0.3), { len: size * ends, wide: size * 0.2, thick: 0.18, belly: 0.75, flat: x, skin, sink: channel });
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.13), [size * 0.2, size * 0.2, size * 0.2], skin, { rows: 7, cols: 10 });
}
/** On the hat's place, `r` the half width of the head there: a profile of [radius, height] turned round it. */
const onHead = (k: Kit, o: { ahead?: number; up?: number; tilt?: number; roll?: number } = {}): { r: number; m: Matrix4; skin: Skin } => { const a = k.need('hat'); return { r: a.r, m: k.stand('hat', { ahead: (o.ahead ?? 0) * a.r, up: (o.up ?? 0) * a.r, tilt: o.tilt ?? 0 }).multiply(new Matrix4().makeRotationZ((o.roll ?? 0) * D)), skin: k.on(a.bone) }; };
const turned = (k: Kit, channel: string, h: ReturnType<typeof onHead>, prof: [number, number][], cols = 24): void => lathe(k.sink(channel), prof.map(([a, b]) => [a * h.r, b * h.r]), h.m, h.skin, { cols: k.n(cols) });

const WEAR: WearDef[] = [
  {
    id: 'snake-tophat', label: 'Top hat', about: 'Silk, with a ribbon. It lifts it with its tail, if at all.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#2b2a33' }, ribbon: { kind: 'cloth', color: '#9b2f3a' }, feather: { kind: 'cloth', color: '#e8dcc0' } },
    build(k) {
      const h = onHead(k, { tilt: -8, roll: -7, up: -0.12 }), R = 0.62;
      turned(k, 'felt', h, [[0.02, 0.1], [R, 0.08], [R + 0.32, 0.14], [R + 0.42, 0.24], [R + 0.44, 0.27], [R + 0.4, 0.29], [R + 0.28, 0.2], [R + 0.05, 0.15], [R - 0.01, 0.2], [R - 0.03, 0.75], [R + 0.05, 1.32], [R + 0.05, 1.36], [R, 1.38], [0.3, 1.36], [0.01, 1.35]]);
      turned(k, 'ribbon', h, [[R - 0.02, 0.17], [R + 0.05, 0.19], [R + 0.03, 0.44], [R - 0.04, 0.46]]);
      const at = new Vector3(-(R + 0.03) * h.r, 0.34 * h.r, 0).applyMatrix4(h.m), out = new Vector3(-1, 0, 0).transformDirection(h.m), up = new Vector3(0, 1, 0).transformDirection(h.m);
      k.lock(at, up.clone().addScaledVector(out, 0.2).add(new Vector3(0, 0, -0.35)), { len: 0.95 * h.r, wide: 0.17 * h.r, thick: 0.2, droop: 0.25, belly: 0.5, skin: h.skin, sink: 'feather' });
      k.bead('ribbon', at, 0.11 * h.r, h.skin, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'snake-nightcap', label: 'Nightcap', about: 'Knitted, with a pompon at the end of it. It sleeps with its eyes open and nobody can tell.', slot: 'head',
    channels: { cap: { kind: 'stripe', color: '#5f7fa8' }, cuff: { kind: 'knit', color: '#efe6d2' }, pompon: { kind: 'knit', color: '#efe6d2' } },
    build(k) {
      const h = onHead(k, { up: -0.2, tilt: -10, ahead: -0.15 }), at = (x: number, y: number, z: number) => new Vector3(x * h.r, y * h.r, z * h.r).applyMatrix4(h.m), pts = [at(0, 0.05, 0), at(0, 0.6, -0.08), at(0.18, 1.12, -0.35), at(0.55, 1.2, -0.8), at(0.95, 0.85, -1.15), at(1.12, 0.35, -1.3)], up = new Vector3(0, 0, 1).transformDirection(h.m);
      k.spike('cap', pts, 0.84 * h.r, h.skin, { tip: 0.12, cols: 16, steps: 16, up });
      turned(k, 'cuff', h, [[0.7, -0.05], [0.95, 0], [1, 0.13], [0.94, 0.27], [0.78, 0.3]]);
      const e = pts[5];
      k.bead('pompon', e, 0.3 * h.r, h.skin, { rows: 12, cols: 18, warp: (p) => p.multiplyScalar(1 + 0.13 * Math.sin(p.x * 11 + 1) * Math.sin(p.y * 12) * Math.sin(p.z * 11 + 2)) });
    },
  },
  {
    id: 'snake-lid', label: 'Lid of its basket', about: 'Somebody took the lid off to play to it. It has not given it back.', slot: 'head',
    channels: { straw: { kind: 'straw', color: '#cfa75c' }, rim: { kind: 'braid', color: '#8f5f35' }, knob: { kind: 'cloth', color: '#b4402f' } },
    build(k) {
      const h = onHead(k, { tilt: -7, roll: 6, up: -0.05 }), rings = 7, prof: [number, number][] = [[0.05, 0.05], [1.5, -0.02]];
      // (row upon row of straw, each lying on the one before it)
      for (let i = 0; i < rings; i++) { const f = i / rings, a = 1.55 * (1 - f), y = 0.04 + 0.62 * Math.pow(f, 0.85); prof.push([a, y], [a - 0.03, y + 0.075], [a - 0.13, y + 0.1]); }
      prof.push([0.02, 0.74]);
      turned(k, 'straw', h, prof, 28);
      turned(k, 'rim', h, [[1.44, -0.05], [1.56, -0.06], [1.62, 0.02], [1.58, 0.1], [1.46, 0.1]], 28);
      k.bead('knob', new Vector3(0, 0.82 * h.r, 0).applyMatrix4(h.m), [0.17 * h.r, 0.14 * h.r, 0.17 * h.r], h.skin, { rows: 7, cols: 10 });
    },
  },
  {
    id: 'snake-glasses', label: 'Spectacles', about: 'Round ones in brass. They stay on because it holds its head so still.', slot: 'face',
    channels: { rim: { kind: 'metal', color: '#c79a3e' } },
    build(k) {
      const t = k.traits, H = headOf(t), e = EYE(t), c = k.j('Head'), r = 0.0235 * H * t.body.eyes, R = r * 1.42, skin = k.on('Head'), inner: Vector3[] = [], outer: Vector3[] = [];
      k.sides((s) => {
        const d = new Vector3(s, 0.1, 0.62).normalize(), m = new Vector3(s * e[0], c[1] + e[1], c[2] + e[2]).addScaledVector(d, r * 0.92), x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), pts = Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * TAU; return m.clone().addScaledVector(x, Math.cos(a) * R).addScaledVector(y, Math.sin(a) * R); });
        k.cord('rim', pts, 0.0042 * H, skin, { cols: 6, caps: false });
        inner.push(m.clone().addScaledVector(x, -s * R * 0.96).addScaledVector(y, R * 0.25));
        outer.push(m.clone().addScaledVector(x, s * R * 0.98).addScaledVector(y, R * 0.18));
      });
      // over the nose, and back along the head to where it is widest
      const bridge = Array.from({ length: 13 }, (_, i) => { const f = i / 12, p = inner[0].clone().lerp(inner[1], f), on = k.flesh.hit([p.x, c[1] + e[1] - 0.012 * H, p.z], [0, 1, 0]); p.y = Math.max(p.y + 0.016 * H * Math.sin(Math.PI * f), on && Math.abs(on.y - p.y) < 0.05 * H ? on.y + 0.0055 * H : -9); return p; });
      for (let j = 0; j < 3; j++) { const y = bridge.map((p) => p.y); for (let i = 1; i < 12; i++) bridge[i].y = Math.max(y[i] * 0.75 + 0.25 * y[i - 1], (y[i - 1] + 2 * y[i] + y[i + 1]) / 4, y[i] * 0.75 + 0.25 * y[i + 1]); }
      sweepLine(k, 'rim', bridge, () => 0.0046 * H, skin);
      k.sides((s) => { const a = outer[s > 0 ? 0 : 1], pts = [0, 0.35, 0.7, 1].map((f) => { const p = a.clone().lerp(new Vector3(s * 0.07 * H * t.body.jaw, a.y - 0.012 * H * f * f, c[2] - 0.004), f), on = k.flesh.onto(p); return f ? on.p.addScaledVector(on.n, 0.004 * H) : p; }); k.cord('rim', pts, 0.0036 * H, skin, { cols: 6 }); });
    },
  },
  {
    id: 'snake-bowtie', label: 'Bow tie', about: 'It has a neck all the way down and took long to decide where.', slot: 'neck',
    channels: { strap: { kind: 'cloth', color: '#2a2833' }, bow: { kind: 'cloth', color: '#b23a3f' } },
    build(k) {
      const S = skelOf(k), at = neckAt(k) + 0.04, w = S.thick(at), q = S.place(at), e = S.on(at, 180, 0.012);
      band(k, 'strap', at, { wide: w * 0.5, thick: w * 0.13 });
      bow(k, 'bow', e.p, e.n, q.x, Math.max(0.1, w * 1.75), k.skinAt(e.p));
    },
  },
  {
    id: 'snake-jewels', label: 'Jewelled collar', about: 'Beaten gold, set with stones, dug up with it.', slot: 'neck',
    channels: { gold: { kind: 'metal', color: '#d6a438' }, stone: { kind: 'plastic', color: '#2f8f8a' }, ruby: { kind: 'plastic', color: '#b02c3a' } },
    build(k) {
      const S = skelOf(k), at = neckAt(k) + 0.02, w = S.thick(at), wide = Math.max(0.055, w * 0.95), t = w * 0.14, n = 12;
      band(k, 'gold', at, { wide, thick: t });
      for (const e of [-0.5, 0.5]) band(k, 'gold', at + e * wide, { wide: wide * 0.2, thick: t * 1.7, round: true });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 360, big = i % 2 === 0, q = S.on(at, a, t * 1.1 + 0.002), skin = k.skinAt(q.p), r = (big ? 0.2 : 0.13) * wide * 1.15;
        k.bead('gold', q.p, r * 1.28, skin, { rows: 5, cols: 9 });
        k.bead(big ? 'stone' : 'ruby', q.p.clone().addScaledVector(q.n, r * 0.6), r, skin, { rows: 6, cols: 9 });
      }
      // a drop on the brow side of it, that lies on the back as it lies and hangs down as it rises
      const u = S.on(at + wide * 0.62, 0, t * 1.4), v = S.on(at + wide * 1.35, 0, t * 1.5), skin = k.skinAt(v.p);
      k.cord('gold', [u.p, u.p.clone().lerp(v.p, 0.5).addScaledVector(v.n, 0.004), v.p], w * 0.05, skin, { cols: 6 });
      k.bead('gold', v.p, [w * 0.27, w * 0.27, w * 0.27], skin, { rows: 6, cols: 10 });
      k.bead('ruby', v.p.clone().addScaledVector(v.n, w * 0.16), w * 0.2, skin, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'snake-scarf', label: 'Scarf, wound twice', about: 'It could have gone round eleven times.', slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#c0562f' }, stripe: { kind: 'knit', color: '#f0dcae' } },
    build: (k) => scarf(k, neckAt(k), 0.105, 0.4),
  },
  {
    id: 'snake-jumper', label: 'Jumper', about: 'One sleeve. That is all of it.', slot: 'body',
    channels: { wool: { kind: 'knit', color: '#3f6f8f' }, stripe: { kind: 'knit', color: '#efe2c0' }, cuff: { kind: 'knit', color: '#b8452f' } },
    build(k) {
      const S = skelOf(k), a = S.long * 0.35, b = S.long * 0.63, w = S.thick((a + b) / 2), off = 0.02, rib = (f: number, r: number) => (0.026 + 0.007 * Math.cos((r / 360) * TAU * 14)) * (1 + 0.25 * Math.sin(Math.PI * f));
      sleeve(k, 'wool', a, b, (f, r) => off + 0.003 * Math.sin((r / 360) * TAU * 3 + f * 23), { cols: 26 });
      const cw = Math.max(0.05, w * 0.7);
      sleeve(k, 'cuff', a - cw, a + cw * 0.25, rib, { rows: 4, cols: 42 });
      sleeve(k, 'cuff', b - cw * 0.25, b + cw, rib, { rows: 4, cols: 42 });
      for (const f of [0.2, 0.3, 0.7, 0.8]) sleeve(k, 'stripe', lerp(a, b, f - 0.028), lerp(a, b, f + 0.028), off + 0.0045, { rows: 3, cols: 26 });
      // a row of lozenges between the stripes
      const m = Math.round((lerp(a, b, 0.64) - lerp(a, b, 0.36)) / (w * 1.15));
      for (let i = 0; i <= m; i++) for (const r of [0, 90, -90]) { const q = S.on(lerp(lerp(a, b, 0.37), lerp(a, b, 0.63), i / m), r, off - 0.001), c = S.place(lerp(lerp(a, b, 0.37), lerp(a, b, 0.63), i / m)), x = new Vector3().crossVectors(q.n, c.d).normalize(); k.bead('stripe', q.p, 1, k.skinAt(q.p), { rows: 4, cols: 4, warp: (p) => { const { x: u, y: v, z } = p; p.copy(q.p).addScaledVector(x, u * w * 0.34).addScaledVector(c.d, z * w * 0.5).addScaledVector(q.n, v * 0.006).sub(q.p); } }); }
    },
  },
  {
    id: 'snake-satchel', label: 'Satchel', about: 'A leather bag on two straps. It carries messages, and is not asked for the answers.', slot: 'back',
    channels: { leather: { kind: 'leather', color: '#8a5a34' }, flap: { kind: 'leather', color: '#6f4426' }, brass: { kind: 'metal', color: '#caa24a' }, roll: { kind: 'stripe', color: '#7f8f6a' } },
    build(k) {
      const S = skelOf(k), at = S.long * 0.37, w = S.thick(at), L = Math.max(0.105, w * 1.15), q = S.place(at), top = S.on(at, 0).p, skin = boneAt(k, at), hw = Math.max(0.062, w * 0.8), hh = Math.max(0.048, w * 0.58);
      const M = (x: number, y: number, z: number) => top.clone().addScaledVector(q.x, x).addScaledVector(q.u, y).addScaledVector(q.d, z);
      for (const e of [-0.55, 0.55]) band(k, 'flap', at + e * L, { wide: w * 0.26, thick: 0.009 });
      const block = (sink: string, c: [number, number, number], r: [number, number, number], pow = 0.45, bend = 0) => k.bead(sink, top, 1, skin, { rows: 12, cols: 20, warp: (p) => { const f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), pow), x = f(p.x), y = f(p.y), z = f(p.z); p.copy(M(c[0] + x * r[0], c[1] + y * r[1] - bend * x * x, c[2] + z * r[2])).sub(top); } });
      // (it sits astride: lower at its sides than over the spine)
      block('leather', [0, hh * 0.72, 0], [hw, hh, L * 0.72], 0.5, hh * 0.35);
      block('flap', [0, hh * 1.18, 0], [hw * 1.07, hh * 0.62, L * 0.78], 0.42, hh * 0.35);
      k.sides((s) => { for (const z of [-0.38, 0.38]) { const p = M(s * hw * 1.09, hh * 0.45, z * L), n = q.x.clone().multiplyScalar(s); k.cord('leather', [M(s * hw * 0.95, hh * 1.25, z * L), M(s * hw * 1.1, hh * 0.8, z * L), p, M(s * hw * 1.02, hh * 0.05, z * L)], [0.012, 0.005], skin, { cols: 6, up: q.d }); buckle(k, 'brass', { p, n }, 0.024, q.u, skin); } });
      k.cord('roll', [M(-hw * 1.1, hh * 2.05, 0), M(0, hh * 2.2, 0), M(hw * 1.1, hh * 2.05, 0)], hh * 0.42, skin, { cols: 12 });
      for (const x of [-0.6, 0.6]) k.cord('flap', Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return M(x * hw, hh * 2.13 + Math.cos(a) * hh * 0.45, Math.sin(a) * hh * 0.45); }), 0.0055, skin, { cols: 6 });
    },
  },
  {
    id: 'snake-vine', label: 'Flowering vine', about: 'It lay still a little too long under a tree.', slot: 'body',
    channels: { stem: { kind: 'leather', color: '#6b5a34' }, leaf: { kind: 'cloth', color: '#8dbb4a' }, petal: { kind: 'cloth', color: '#f2a7b5' }, heart: { kind: 'plastic', color: '#f0c548' } },
    build(k) {
      const S = skelOf(k), a = neckAt(k) + 0.12, b = S.long * 0.86, turns = (b - a) / 0.52, n = Math.round(turns * 12), at = (f: number) => ({ s: lerp(a, b, f), r: f * turns * 360 + 40 });
      const pts = Array.from({ length: n + 1 }, (_, i) => { const q = at(i / n); return S.on(q.s, q.r, 0.007).p; });
      sweepLine(k, 'stem', pts, (f) => lerp(0.0105, 0.006, f));
      const m = Math.round((b - a) / 0.085);
      for (let i = 0; i < m; i++) {
        const q = at((i + 0.5) / m), e = S.on(q.s, q.r, 0.009), c = S.place(q.s), low = Math.abs(((((q.r % 360) + 540) % 360) - 180)) > 128, x = new Vector3().crossVectors(e.n, c.d).normalize(), skin = k.skinAt(e.p), s = i % 2 ? 1 : -1;
        if (low) continue;
        if (i % 4 === 2) {
          for (let j = 0; j < 5; j++) { const g = (j / 5) * TAU, d = c.d.clone().multiplyScalar(Math.cos(g)).addScaledVector(x, Math.sin(g)); k.lock(e.p.clone().addScaledVector(e.n, 0.004), d.addScaledVector(e.n, 0.45), { len: 0.056, wide: 0.022, thick: 0.25, droop: -0.1, belly: 0.65, flat: new Vector3().crossVectors(e.n, d).normalize(), skin, sink: 'petal' }); }
          k.bead('heart', e.p.clone().addScaledVector(e.n, 0.014), 0.015, skin, { rows: 5, cols: 8 });
        } else k.lock(e.p, c.d.clone().multiplyScalar(-0.5).addScaledVector(x, s).addScaledVector(e.n, 0.28), { len: 0.1, wide: 0.031, thick: 0.16, droop: 0.12, belly: 0.4, skin, sink: 'leaf' });
      }
    },
  },
  {
    id: 'snake-bell', label: 'Ribbon and bell', about: 'So that one hears where the other end of it is.', slot: 'tail',
    channels: { ribbon: { kind: 'cloth', color: '#b23a55' }, brass: { kind: 'metal', color: '#d2a63e' }, slit: { kind: 'leather', color: '#3a2a1c' } },
    build(k) {
      const S = skelOf(k), at = S.long * 0.91, w = S.thick(at), q = S.place(at), e = S.on(at, 0, 0.008), skin = k.skinAt(e.p), size = Math.max(0.062, w * 1.6), r = Math.max(0.024, w * 0.55);
      band(k, 'ribbon', at, { wide: 0.03, thick: 0.007 });
      bow(k, 'ribbon', e.p, e.n, q.x, size, skin, 0.9);
      // (behind the bow, on a short loop: over the ground, whichever way the tail lies)
      const c = S.on(at + 0.05, 0, r * 0.95), up = c.n;
      k.cord('brass', [e.p.clone().addScaledVector(q.d, -0.012), e.p.clone().lerp(c.p, 0.5).addScaledVector(up, 0.012), c.p], 0.0035, skin, { cols: 6 });
      k.bead('brass', c.p, r, skin, { rows: 10, cols: 14 });
      k.cord('brass', Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return c.p.clone().addScaledVector(q.x, Math.cos(a) * r).addScaledVector(q.d, Math.sin(a) * r); }), r * 0.1, skin, { cols: 6 });
      k.bead('slit', c.p.clone().addScaledVector(up, r * 0.78), [r * 0.12, r * 0.3, r * 0.6], skin, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'snake-oldskin', label: 'Its old skin, half off', about: 'It has better things to do than to finish.', slot: 'tail',
    channels: { skin: { kind: 'glass', color: '#e9dfc2', opacity: 0.62 }, edge: { kind: 'cloth', color: '#d8caa2' } },
    build(k) {
      const S = skelOf(k), a = S.long * 0.76, b = S.long * 0.985, crumple = (f: number, r: number) => 0.012 + 0.006 * Math.sin(f * 61 + r * 0.05) + 0.004 * Math.sin((r / 360) * TAU * 5 + f * 17);
      sleeve(k, 'skin', a, b, crumple, { cols: 20 });
      // torn where it stopped, and rolled up on itself
      const n = 28, pts = Array.from({ length: n + 1 }, (_, i) => { const r = (i / n) * 360; return S.on(a + 0.012 * Math.sin(i * 2.1) + 0.008 * Math.cos(i * 3.7), r, 0.017 + 0.003 * Math.sin(i * 1.3)).p; });
      sweepLine(k, 'edge', pts, () => 0.0085);
      sweepLine(k, 'edge', pts.map((p, i) => p.clone().addScaledVector(S.place(a).d, -0.02).lerp(S.on(a + 0.024, (i / n) * 360, 0.015).p, 0.6)), () => 0.0065);
      // what is empty of it already trails after the end
      const e = S.place(S.long), skin = k.on(k.opt('tail') === 'rattle' ? 'Rattle' : S.spine[0]), way = e.d.clone().negate(), w = Math.max(0.026, S.thick(b));
      k.spike('skin', [0, 0.09, 0.2, 0.33].map((v, i) => e.p.clone().addScaledVector(way, v - 0.03).addScaledVector(e.x, [0, 0.015, -0.012, 0.03][i])), w * 1.25, skin, { tip: 0.3, rings: 9, deep: 0.35, cols: 10, flat: 0.55, up: e.u, steps: 30 });
    },
  },
];
/** A cord through as many points as are given, no more: `r` by how far along it. */
function sweepLine(k: Kit, channel: string, pts: Vector3[], r: (f: number) => number, skin?: Skin): void {
  sweep(k.sink(channel), pts, r, skin ?? k.skinAt, { cols: 6, caps: true });
}
registerSpecies({
  id: 'snake', label: 'Snake', about: 'A long body that goes where its head went.', group: 'jungle', plan: 'serpent', scale: 0.62,
  sliders: {
    long: { label: 'Length', min: 0.75, max: 1.3 }, thick: { label: 'Thickness', min: 0.55, max: 1.5 }, head: { label: 'Head', min: 0.75, max: 1.4 }, jaw: { label: 'Width of the head', min: 0.75, max: 1.45 },
    snout: { label: 'Snout', min: 0.8, max: 1.3 }, neck: { label: 'Neck', min: 0.6, max: 1.35 }, tail: { label: 'Tail', min: 0.6, max: 1.6 }, eyes: { label: 'Eyes', min: 0.7, max: 1.6 }, scales: { label: 'Scales', min: 0.7, max: 1.5 },
  },
  options: { crown: { label: 'Scales of the head', values: ['small', 'shields'] }, keels: { label: 'Scales', values: ['smooth', 'keeled'] }, pupils: { label: 'Pupils', values: ['slit', 'round'] }, hood: { label: 'Hood', values: ['none', 'hood'] }, tail: { label: 'End of the tail', values: ['point', 'rattle', 'paddle'] }, brow: { label: 'Brow', values: ['stern', 'calm'] }, horns: { label: 'Horns', values: ['none', 'horns'] } },
  patterns: ['blotched', 'diamonds', 'banded', 'zigzag', 'collared', 'flecked', 'ringed', 'plain'],
  colors: { coat: '#c79a55', shade: '#a87c3e', light: '#ecd9a6', dark: '#4a2e1f', mark: '#8d5a30', eyes: '#d9a32c', tongue: '#3a2230', mouth: '#dc9a98', throat: '#7c2f3a', nostril: '#2a1c18', rattle: '#c8a878', horn: '#8a6a45' },
  breeds: {
    python: { label: 'Python', about: 'Thick, heavy and in no hurry; it holds what it eats until that is still.', body: { thick: 1.12, jaw: 1.05, neck: 0.95, tail: 0.8, eyes: 0.9 } },
    cobra: { label: 'Cobra', about: 'Rises, spreads its hood and looks one in the eye.', size: 0.85, body: { thick: 0.86, jaw: 0.92, snout: 0.92 }, options: { hood: 'hood', pupils: 'round', crown: 'shields' }, pattern: 'plain', colors: { coat: '#8f7247', shade: '#6d5533', light: '#ecdcae', dark: '#38281c', mark: '#f0e2b4', eyes: '#c2562a' } },
    rattler: { label: 'Rattlesnake', about: 'Diamonds down its back and a warning at the end of it.', size: 0.62, body: { thick: 1.2, long: 0.86, jaw: 1.3, neck: 0.72, tail: 0.7 }, options: { tail: 'rattle', keels: 'keeled' }, pattern: 'diamonds', colors: { coat: '#b59b74', shade: '#9c8260', light: '#efe3c4', dark: '#4b3a2c', mark: '#8d7050', eyes: '#d8a43a' } },
    coral: { label: 'Coral snake', about: 'Red, yellow and black: small, shy and not to be picked up.', size: 0.34, body: { thick: 0.82, long: 0.95, head: 0.92, jaw: 0.82, snout: 0.85, neck: 1.25, tail: 0.6, eyes: 0.9 }, options: { pupils: 'round', crown: 'shields', brow: 'calm' }, pattern: 'banded', colors: { coat: '#c9302a', shade: '#c9302a', light: '#f1cf4a', dark: '#1d1b20', mark: '#f1cf4a', eyes: '#2c2622', tongue: '#1d1b20' } },
    viper: { label: 'Horned viper', about: 'Short, fat, with a head like a spade and two horns.', size: 0.36, body: { thick: 1.42, long: 0.76, head: 1.12, jaw: 1.42, neck: 0.62, tail: 0.65, eyes: 1.05, scales: 1.2 }, options: { keels: 'keeled', horns: 'horns' }, pattern: 'zigzag', colors: { coat: '#c9a27a', shade: '#b98a5e', light: '#ecd9b8', dark: '#5b3a2a', mark: '#8d5a3c', eyes: '#e0b23a' } },
    tree: { label: 'Green tree snake', about: 'Leaf green, at home on a branch, its eyes big and round.', size: 0.6, body: { thick: 0.66, long: 1.1, jaw: 0.95, snout: 1.1, neck: 0.85, tail: 1.3, eyes: 1.35 }, options: { pupils: 'round', crown: 'shields', brow: 'calm' }, pattern: 'flecked', colors: { coat: '#4f9e3f', shade: '#2f7d3a', light: '#d7e58a', dark: '#1d4a2c', mark: '#f2f0c0', eyes: '#e8c23c', tongue: '#23303a' } },
    grass: { label: 'Grass snake', about: 'By the pond, with a yellow collar; plays dead when nothing else helps.', size: 0.4, body: { thick: 0.8, jaw: 0.94, eyes: 1.2 }, options: { pupils: 'round', crown: 'shields', brow: 'calm', keels: 'keeled' }, pattern: 'collared', colors: { coat: '#7d8456', shade: '#666e48', light: '#dfe0c0', dark: '#23251f', mark: '#f0cf52', eyes: '#d88a2a' } },
    mamba: { label: 'Black mamba', about: 'Long, slim and the fastest of them all; its mouth is black inside.', size: 0.95, body: { thick: 0.62, long: 1.22, jaw: 0.82, snout: 1.18, neck: 0.9, tail: 1.1, eyes: 1.1 }, options: { pupils: 'round', crown: 'shields' }, pattern: 'plain', colors: { coat: '#6e6a5e', shade: '#4d4b45', light: '#cfcab6', dark: '#2c2b29', mark: '#938d7b', eyes: '#2b2521', mouth: '#24222b', throat: '#121116', tongue: '#17161a' } },
    sea: { label: 'Sea snake', about: 'Banded in blue and black, with an oar for a tail.', size: 0.42, body: { thick: 0.86, head: 0.9, jaw: 0.84, neck: 0.95, tail: 0.7 }, options: { tail: 'paddle', pupils: 'round', crown: 'shields', brow: 'calm' }, pattern: 'ringed', colors: { coat: '#7fb0c4', shade: '#5f97b2', light: '#e2ecdc', dark: '#1f2936', mark: '#f0cd4e', eyes: '#2c2a2a' } },
  },
  skeleton, jawOpen: 11.6, flesh, paint, fur: null, parts,
  channels: { tongue: { kind: 'skin', color: 'tongue' }, fang: { kind: 'plastic', color: '#f3ead2' }, horn: { kind: 'leather', color: 'horn' }, rattle: { kind: 'leather', color: 'rattle' } },
  gaits: { sidewind: { time: 1.5, stride: 1.28, down: 1, beats: {}, lift: 0 }, hoop: { time: 1.25, stride: 2.9, down: 1, beats: {}, lift: 0 } },
  clips: CLIPS, wear: WEAR,
  bare: ['feet'],
  // (most of the texture for the head, little for what lies on the ground)
  fine: (_x, y, z, k) => { const h = k.j('Head'); return z > h[2] - 0.06 && y > h[1] - 0.12 ? 1.9 : y < 0.035 ? 0.5 : 1; },
});
