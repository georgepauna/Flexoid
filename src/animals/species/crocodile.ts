import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep } from '../../core/math';
import { ball, sheet } from '../../core/prims';
import '../clips/quadruped';
import { Gait, stride } from '../gait';
import { curve, Kit, v3 } from '../kit';
import { cells, edge, noise, RGB, Spot } from '../paint';
import { blinks, hold, keys, ramp, wave } from '../pose';
import { afloat, belt, blade, bow, clawed, clip, clipsOf, ease, Edge, flop, frame, fringe, lathed, limb, line, loop, onSkin, painted, plate, rep, ReptileSkel, remember, rug, skinAt, sprawler, stitch, Toe, trail, trunk, whereabouts, wind, yields } from '../reptiles';
import { band } from '../serpents';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const D = Math.PI / 180, ID = 'crocodile';
/** How far the mouth is open as it is modelled. */
const OPEN = 6;
const headOf = (t: Traits): number => 1.22 * t.body.head * (1 + 0.12 * t.toon);
/** Behind the eyes the head has one length, before them the snout's. */
const zOf = (t: Traits) => (v: number): number => (v < 0.19 ? v : 0.19 + (v - 0.19) * t.body.snout);
const EYE = (t: Traits): V3 => [0.056, 0.073 + 0.02 * (t.body.eyes - 1), 0.128];

function skeleton(t: Traits): ReptileSkel {
  const { trunk: L, girth: G, legs, tail: T, tailthick: K } = t.body, H = headOf(t), hipY = 0.02 + 0.158 * legs, up = hipY - 0.172 + (G - 1) * 0.06, zs = 0.25 * L, zh = -0.3 * L, tz = (v: number) => zh - 0.1 - v * T;
  const y = (v: number) => v + up, by = 0.178, st = (yy: number, z: number, w: number, a: number, b: number, bone?: string) => ({ y: yy, z, w, up: a, dn: b, bone });
  const nk = Math.min(1.3, lerp(1, H, 0.85)), hz = zs + 0.17 * t.body.neck;
  const line = [
    st(y(0.187), hz, 0.094 * nk, 0.066 * nk, 0.07 * nk, 'Head'),
    st(y(0.182), lerp(hz, zs, 0.38), 0.115 * lerp(nk, G, 0.4), 0.084, 0.086, 'Neck2'),
    st(y(0.18), lerp(hz, zs, 0.75), 0.131 * lerp(nk, G, 0.7), 0.094 * G, 0.1 * G, 'Neck1'),
    st(y(by), zs - 0.06, 0.163 * G, 0.112 * G, 0.12 * G, 'Chest'),
    st(y(by), zs * 0.25, 0.188 * G, 0.122 * G, 0.13 * G, 'Fore'),
    st(y(by), -0.06 * L, 0.196 * G, 0.127 * G, 0.133 * G, 'Body'),
    st(y(by), -0.18 * L, 0.185 * G, 0.124 * G, 0.127 * G, 'Loin'),
    st(y(0.177), zh, 0.157 * lerp(G, 1, 0.2), 0.115 * lerp(G, 1, 0.2), 0.11 * lerp(G, 1, 0.2), 'Hips'),
    st(y(0.17), tz(0), 0.126 * K, 0.105 * K, 0.098 * K, 'Tail1'),
    st(lerp(0.145, y(0.145), 0.7), tz(0.15), 0.09 * K, 0.09 * K, 0.083 * K),
    st(lerp(0.118, y(0.118), 0.4), tz(0.35), 0.064 * K, 0.08 * K, 0.072 * K),
    st(lerp(0.092, y(0.09), 0.15), tz(0.6), 0.042 * K, 0.068 * K, 0.06 * K),
    st(0.07, tz(0.85), 0.026 * K, 0.053 * K, 0.046 * K),
    st(0.046, tz(1.06), 0.013 * K, 0.031 * K, 0.028 * K),
    st(0.024, tz(1.16), 0.005, 0.01, 0.01),
  ];
  const a = G * 0.6 + 0.4, l = 0.45 + 0.55 * legs, sh = hipY - 0.012, hd = y(0.187), e = EYE(t);
  const s = sprawler({
    line, tail: 10, jaw: [0, hd - 0.02 * H, hz - 0.012 * H], eye: [e[0] * H, hd + e[1] * H, hz + e[2] * H],
    arm: { root: [0.118 * a, sh, zs], mid: [0.118 * a + 0.115 * l, sh - 0.002, zs - 0.062 * l], end: [0.118 * a + 0.135 * l, 0.02 + 0.034 * l, zs + 0.004], ball: [0.118 * a + 0.146 * l, 0.018, zs + 0.004 + 0.05 * l] },
    leg: { root: [0.1 * a, hipY, zh], mid: [0.1 * a + 0.15 * l, hipY + 0.016, zh + 0.07 * l], end: [0.1 * a + 0.168 * l, 0.02 + 0.042 * l, zh - 0.04 * l], ball: [0.1 * a + 0.182 * l, 0.018, zh + 0.052 * l] },
  });
  s.notes = { chin: 0.088 * H, eye: 0.027 * H * t.body.eyes, jaw: zOf(t)(0.48) * H, lip: 0.045 * H, H };
  s.winds = { walk: { girdle: 17, tail: 30 }, run: { girdle: 22, tail: 40 } };
  return remember(ID, t, s);
}
const TOES = (t: Traits): Record<'arm' | 'leg', Toe[]> => { const f = t.body.feet; return { arm: [[-34, 0.05], [-8, 0.062], [16, 0.066], [40, 0.056], [66, 0.044]].map(([way, long]) => ({ way, long: long * f, r: 0.0125 * f })), leg: [[-22, 0.07], [0, 0.092], [20, 0.096], [42, 0.08]].map(([way, long]) => ({ way, long: long * f, r: 0.0145 * f })) }; };
/** The lines of the head, all of them from its joint: how wide it is, how high and how deep over and under its middle at every place of its length. */
interface Prof { z: number; y: number; w: number; up: number; dn: number }
function skull(t: Traits): { top: Prof[]; low: Prof[]; tip: number } {
  // (`a` of a usual one, `b` of the needle a fish eater has, `c` of a broad one, round in front)
  const z = zOf(t), J = t.body.jaw, kind = t.options.snout, thin = kind === 'needle' ? 1 : 0, v = (zz: number, y: number, w: number, up: number, dn: number): Prof => ({ z: z(zz), y, w, up, dn }), n = (a: number, b: number, c = a) => (thin ? b : (kind === 'broad' ? c : a) * J);
  return {
    top: [v(-0.04, 0.0, 0.098, 0.064, 0.05), v(0.03, 0.008, 0.119, 0.058, 0.045), v(0.1, 0.012, 0.106, 0.052, 0.048), v(0.17, 0.004, n(0.083, 0.055, 0.097), 0.043, 0.045), v(0.245, -0.006, n(0.07, 0.034, 0.094), n(0.035, 0.028) / (thin ? 1 : J), 0.04), v(0.315, -0.01, n(0.074, 0.03, 0.094), 0.031, 0.037), v(0.37, -0.012, n(0.063, 0.028, 0.091), 0.027, 0.034), v(0.405, -0.012, n(0.05, 0.028, 0.087), 0.025, 0.033), v(0.455, -0.01, n(0.057, 0.042, 0.076), 0.028, 0.034), v(0.488, -0.013, n(0.043, 0.036, 0.056), 0.021, 0.026)],
    low: [v(-0.03, -0.036, 0.096, 0.03, 0.04), v(0.05, -0.05, 0.109, 0.032, 0.036), v(0.15, -0.056, n(0.083, 0.052, 0.092), 0.034, 0.031), v(0.25, -0.056, n(0.062, 0.03, 0.085), 0.032, 0.024), v(0.35, -0.053, n(0.054, 0.025, 0.082), 0.03, 0.02), v(0.43, -0.049, n(0.045, 0.032, 0.067), 0.027, 0.018), v(0.468, -0.047, n(0.034, 0.026, 0.047), 0.022, 0.015)],
    tip: z(0.5),
  };
}
/** A place of the lower jaw as it is modelled: opened about its hinge. */
const opened = (H: number, k: Kit) => { const h = k.j('Head'), j = k.j('Jaw'), c = Math.cos(OPEN * D), s = Math.sin(OPEN * D); return (x: number, y: number, z: number): V3 => { const dy = h[1] + y * H - j[1], dz = h[2] + z * H - j[2]; return [h[0] + x * H, j[1] + dy * c - dz * s, j[2] + dz * c + dy * s]; }; };

function flesh(k: Kit): void {
  const f = k.flesh, s = rep(k), t = k.traits, H = headOf(t), h = k.local('Head', H), jw = opened(H, k), G = t.body.girth, p = skull(t), z = zOf(t), feet = TOES(t);
  f.cell = 0.0118;
  f.finer('z', k.j('Head')[2] + 0.02, k.j('Head')[2] + p.tip * H + 0.03, 1.45);
  f.finer('y', -0.01, 0.042, 1.35);
  trunk(k, { e: 2.25 });
  f.tube({ part: 'head', bones: ['Head'], k: 0.012, e: 2.5, keys: p.top.map((q) => ({ p: h(0, q.y, q.z), r: [q.w * H, q.up * H, q.dn * H] })) });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.01, e: 2.4, keys: p.low.map((q) => ({ p: jw(0, q.y, q.z), r: [q.w * H, q.up * H, q.dn * H] })) });
  const E = EYE(t);
  f.both(() => {
    // the flat table of the skull and its corner, the bump the eye sits in, the ridge from there to the nose, the muscle that shuts the jaw
    f.tube({ part: 'brow', bones: ['Head'], k: 0.014, keys: [{ p: h(0.066, 0.052, -0.012), r: [0.03 * H, 0.016 * H] }, { p: h(0.062, 0.058, 0.05), r: [0.03 * H, 0.016 * H] }, { p: h(0.05, 0.062, 0.1), r: [0.03 * H, 0.02 * H] }] });
    const ey = lerp(1, t.body.eyes, 0.75);
    f.ball({ part: 'brow', bone: 'Head', at: h(E[0] - 0.012, E[1] - 0.006, E[2] - 0.012), r: [0.034 * H * ey, 0.0345 * H * ey, 0.043 * H * ey], k: 0.014 });
    f.tube({ part: 'head', bones: ['Head'], k: 0.014, keys: [{ p: h(0.036, 0.052, 0.155), r: 0.014 * H }, { p: h(0.03, 0.03, z(0.24)), r: 0.012 * H }, { p: h(0.026, 0.016, z(0.34)), r: 0.009 * H }] });
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.088, -0.012, 0.0), r: [0.042 * H, 0.05 * H, 0.07 * H], k: 0.03 });
    f.ball({ part: 'cheek', bone: 'Jaw', at: jw(0.075, -0.058, 0.025), r: [0.036 * H, 0.03 * H, 0.06 * H], k: 0.02 });
    // the nostrils on their mound
    f.ball({ part: 'nose', bone: 'Head', at: h(0.018, 0.02, z(0.455)), r: [0.02 * H, 0.018 * H, 0.026 * H], k: 0.012 });
    f.dig({ cut: 'nostril', at: h(0.02, 0.039, z(0.462)), r: [0.0082 * H, 0.011 * H, 0.0145 * H], turn: [0, 28, 0], k: 0.004 });
  });
  // over the eyes: a bony bridge from one to the other, or a horn behind each
  if (t.options.brow === 'bridge') f.tube({ part: 'brow', bones: ['Head'], k: 0.01, side: [0, 0, 1], keys: [{ p: h(0.044, 0.066, 0.165), r: 0.012 * H }, { p: h(0, 0.05, 0.196), r: 0.013 * H }, { p: h(-0.044, 0.066, 0.165), r: 0.012 * H }] });
  if (t.options.brow === 'horns') f.both(() => { f.tube({ part: 'brow', bones: ['Head'], k: 0.012, keys: [{ p: h(0.062, 0.07, 0.115), r: [0.024 * H, 0.022 * H] }, { p: h(0.074, 0.1, 0.06), r: [0.021 * H, 0.022 * H] }, { p: h(0.086, 0.122, 0.0), r: [0.011 * H, 0.012 * H] }, { p: h(0.09, 0.13, -0.032), r: 0.004 * H }] }); f.tube({ part: 'brow', bones: ['Head'], k: 0.012, keys: [{ p: h(0.078, 0.048, -0.015), r: 0.022 * H }, { p: h(0.1, 0.062, -0.07), r: 0.013 * H }, { p: h(0.108, 0.07, -0.1), r: 0.005 * H }] }); });
  if (t.options.snout === 'knob' || t.options.snout === 'needle') f.ball({ part: 'nose', bone: 'Head', at: h(0, 0.032, z(0.462)), r: [0.034 * H, 0.03 * H, 0.03 * H], k: 0.012 });
  // the lips swell round the great teeth
  if (!(t.options.snout === 'needle')) f.both(() => { for (const [zz, r] of [[0.315, 0.019], [0.21, 0.015], [0.455, 0.016]]) { const w = wide(p.top, z(zz)); f.ball({ part: 'head', bone: 'Head', at: h(w.w * 0.88, w.y - w.dn * 0.55, z(zz)), r: [r * H, 0.02 * H, r * 1.7 * H], k: 0.012 }); } for (const zz of [0.385, 0.27]) { const w = wide(p.low, z(zz)); f.ball({ part: 'jaw', bone: 'Jaw', at: jw(w.w * 0.92, w.y + 0.004, z(zz)), r: [0.012 * H, 0.016 * H, 0.022 * H], k: 0.01 }); } });
  const co = h(0, -0.023, 0.035), tip = h(0, -0.036, p.tip + 0.03), half = Math.tan((OPEN / 2) * D) * (tip[2] - co[2]);
  f.mouth({ corner: co, tip: [0, tip[1] - half, tip[2]], open: OPEN, gap: 0.009, sag: 0.004 * H, k: 0.004 });
  for (const m of (f as unknown as { wedges: { cut: string }[] }).wedges) m.cut = 'gape';
  // the great muscles: over the shoulder, and from the thigh far back along the tail
  f.both(() => {
    const [a, b] = [k.j('LeftUpperArm'), k.j('LeftThigh')];
    f.ball({ part: 'trunk', at: [a[0] * 0.95, a[1] + 0.012, a[2] - 0.01], r: [0.05, 0.062, 0.085], k: 0.04 });
    f.ball({ part: 'trunk', at: [b[0] * 0.95, b[1] - 0.004, b[2] - 0.03], r: [0.055 * lerp(G, 1, 0.5), 0.07, 0.11], k: 0.05 });
    const q = s.place(s.tailAt + 0.12);
    f.tube({ part: 'tail', bones: ['Hips', 'Tail1', 'Tail2'], k: 0.04, keys: [{ p: [0.075, q.p.y - 0.015, k.j('Tail1')[2] + 0.02], r: [0.045, 0.06] }, { p: [0.055, q.p.y - 0.02, q.p.z], r: [0.03, 0.045] }] });
  });
  const l = Math.sqrt(t.body.legs);
  limb(k, 'arm', { r: [[0.046, 0.046], [0.034, 0.034], [0.036, 0.034], [0.0225, 0.024]].map(([a, b]) => [a * l, b * l] as [number, number]), palm: [0.029 * t.body.feet, 0.0165], toes: feet.arm });
  limb(k, 'leg', { r: [[0.06, 0.055], [0.042, 0.042], [0.043, 0.04], [0.025, 0.027]].map(([a, b]) => [a * l, b * l] as [number, number]), palm: [0.034 * t.body.feet, 0.0175], toes: feet.leg, web: 0.62 });
}
/** The head's outline at a place of its length. */
function wide(q: Prof[], z: number): Prof {
  let i = 0;
  while (i < q.length - 2 && z > q[i + 1].z) i++;
  const a = q[i], b = q[i + 1], u = clamp((z - a.z) / (b.z - a.z), 0, 1), m = u * u * (3 - 2 * u), g = (n: 'y' | 'w' | 'up' | 'dn') => lerp(a[n], b[n], lerp(u, m, 0.4));
  return { z, y: g('y'), w: g('w'), up: g('up'), dn: g('dn') };
}

const fr = (v: number): number => v - Math.floor(v), tri = (v: number): number => 1 - 2 * Math.abs(fr(v) * 2 - 1);
/** Dark bars across the back and right round the tail, or whatever else is on it, by where a scale has its middle (so that a border runs along the scales). */
function pattern(p: Spot, c: Record<string, RGB>, t: Traits, s: ReptileSkel, v: number, r: number, id: number): void {
  const tail = smoothstep(s.tailAt - 0.05, s.tailAt + 0.1, v), n = noise(v * 1.0, r * 0.004, 2, 0.05, t.seed), low = 1 - smoothstep(70, 118, r) * (1 - tail);
  if (t.pattern === 'banded') {
    const gap = lerp(0.185, 0.145, tail), bar = tri(v / gap + 0.14 * (n - 0.5) + 0.0006 * r) - lerp(0.34, 0.06, tail) - 0.5 * (n - 0.5) * (1 - tail * 0.6);
    p.mix(c.dark, 0.8 * edge(bar, 0, 0.12) * low * (id > lerp(0.22, 0.03, tail) ? 1 : 0.15));
    if (id > 0.9 && bar < 0) p.mix(c.dark, 0.3 * low);
  } else if (t.pattern === 'blotched') {
    const m = noise(v, r * 0.0035, 5, 0.085, t.seed + 3);
    p.mix(c.dark, 0.78 * edge(m, 0.56, 0.03) * low);
    p.mix(c.light, 0.35 * (1 - edge(m, 0.36, 0.05)) * (r < 110 ? 1 : 0));
  } else if (t.pattern === 'mossy') {
    // whoever lies in a pond long enough has the pond on him
    const m = noise(v, r * 0.004, 9, 0.11, t.seed + 7), up = 1 - smoothstep(45, 88, r + 40 * (m - 0.5));
    p.mix(c.dark, 0.3 * edge(tri(v / 0.17), 0.3, 0.2) * low);
    p.mix(c.moss, 0.85 * edge(m, 0.4, 0.05) * edge(up, 0.4, 0.2));
    if (id > 0.9 && up > 0.3) p.mix(c.light, 0.45);
  } else if (t.pattern === 'ringed') {
    // a young one: yellow rings on black
    const bar = tri(v / lerp(0.15, 0.125, tail) + 0.0004 * r) + 0.4 * (n - 0.5);
    p.mix(c.dark, 0.92 * edge(-bar, -0.3, 0.1) * (1 - smoothstep(96, 124, r) * (1 - tail)));
  } else if (id > 0.8) p.mix(c.dark, 0.25 * low);
}
/** A scale's own look: a pen line round it, its lower edge in the shade, and no two of one tone. */
const scale = (p: Spot, c: Record<string, RGB>, gap: number, id: number, line = 0.5, wide = 0.11): Spot => p.tone(0.91 + 0.16 * id).mix(c.dark, Math.min(1, line * 1.35) * (1 - edge(gap, wide, wide * 0.7))).mix([1, 0.98, 0.86], 0.1 * edge(gap, 0.42, 0.2));
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const s = painted(ID, t, skeleton), hj = s.j('Head'), H = headOf(t), x = Math.abs(p.x), limbs = /^(arm|leg|toe|web|pad)/.test(p.part);
  if (limbs) {
    const q = cells(p.x, p.y, p.z, p.part === 'toe' ? 0.016 : 0.0235, 3, 0.6), gap = q.d2 - q.d, id = q.id, in2 = p.part === 'leg' || p.part === 'arm' ? smoothstep(-0.1, -0.5, p.nx * Math.sign(p.x)) * smoothstep(0.35, -0.2, p.ny) : 0;
    p.set(c.coat).mix(c.shade, 0.45 * edge(p.ny + 0.3 * (id - 0.5), 0.35, 0.2)).mix(c.belly, 0.85 * edge(in2 + smoothstep(-0.2, -0.75, p.ny), 0.5, 0.2));
    if (t.pattern === 'banded' || t.pattern === 'ringed') p.mix(c.dark, 0.72 * edge(tri(p.y / 0.075 + p.z * 3.2 + 0.7 * noise(p.x, p.y, p.z, 0.06, 4)), 0.42, 0.14) * (id > 0.25 ? 1 : 0) * (1 - in2));
    else pattern(p, c, t, s, 0.6 + p.z, 60 + 42 * smoothstep(0.19, 0.1, p.y), id);
    if (p.part === 'web') { p.mix(c.shade, 0.4); return; }
    scale(p, c, gap, id, 0.46);
    return;
  }
  const w = whereabouts(p, s), r = Math.abs(w.round), front = p.z - hj[2], head = p.on === 'lid' || (front > -0.005 && p.on !== 'plate') || p.part === 'jaw' || p.part === 'brow' || p.part === 'nose';
  if (head) return face2(p, c, t, x / H, (p.y - hj[1]) / H, front / H);
  if (p.on === 'plate') {
    p.set(c.plates).mix(c.shade, 0.25);
    pattern(p, c, t, s, w.s, r * 0.6, hash(Math.round(w.s / 0.05) * 3 + Math.round(w.round / 12)));
    // (worn pale along the keel)
    const out = w.far / Math.max(0.01, s.wide(w.s)[1]);
    p.mix(c.light, 0.45 * edge(out, 1.12, 0.12) * (w.s > s.tailAt + 0.2 ? 0.5 : 1)).tone(0.9 + 0.2 * p.ny);
    return;
  }
  const W = s.wide(w.s), belly = 116 - 20 * smoothstep(s.tailAt - 0.05, s.tailAt + 0.25, w.s);
  if (r > belly + 9) {
    // the belly's tiles, row behind row
    const a = w.s / 0.037, b = (w.a / 0.037) + 0.5 * (Math.floor(a) % 2), g = Math.min(Math.min(fr(a), 1 - fr(a)), Math.min(fr(b), 1 - fr(b))) * 2, id = hash(Math.floor(a) * 5 + Math.floor(b) * 31);
    p.set(c.belly).mix(c.light, 0.3 * id);
    pattern(p, c, t, s, w.s, 175, id);
    scale(p, c, g, id, 0.24, 0.12);
    return;
  }
  const arc = r * D * (W[0] + W[1]) * 0.5, q = cells(w.s, arc, w.round > 0 ? 0.4 : 0.9, 0.0285, 5, 0.5), gap = q.d2 - q.d, id = q.id, v = w.s + q.x * 0.0285, rr = r + (q.y * 0.0285) / ((W[0] + W[1]) * 0.5 * D);
  p.set(c.coat).mix(c.shade, 0.55 * smoothstep(75, 45, rr)).mix(c.light, 0.75 * edge(rr, 78 + 14 * (id - 0.5), 8)).mix(c.belly, edge(rr, belly - 6 + 12 * (id - 0.5), 3));
  pattern(p, c, t, s, v, rr, id);
  scale(p, c, gap, id, 0.55, 0.12);
}
/** The head, by places of it in its own size: how far out, how high, how far ahead of its joint. */
function face2(p: Spot, c: Record<string, RGB>, t: Traits, x: number, y: number, z: number): void {
  const zz = z < 0.19 ? z : 0.19 + (z - 0.19) / t.body.snout, jaw = p.part === 'jaw' || (p.part === 'cheek' && y < -0.04) || y < -0.03 - 0.09 * z;
  if (p.cut === 'gape') {
    // the gum along the teeth, the palate in folds, and the way down
    const deep = Math.min(wide(p.ny > 0 ? skull(t).low : skull(t).top, z).w - x, skull(t).tip - 0.02 - z), roof = p.ny < 0;
    p.set(c.mouth).mix(c.throat, 0.55 * (1 - edge(deep, 0.02, 0.006))).mix(c.throat, smoothstep(0.15, 0.05, zz)).tone(1 - 0.35 * (1 - edge(Math.abs(deep - 0.0205), 0.0022, 0.0016)));
    if (roof && deep > 0.022) p.tone(1 - 0.22 * edge(tri(zz / 0.032 + x * 2), 0.62, 0.2));
    if (!roof && deep > 0.022) p.tone(1 - 0.3 * (1 - edge(x, 0.0022, 0.0016)) - 0.12 * edge(noise(p.x, p.y, p.z, 0.012, 3), 0.6, 0.1));
    p.tone(1 - 0.55 * smoothstep(0.085, 0.035, zz));
    return;
  }
  const q = cells(p.x, p.y, p.z, 0.0265, 8, 0.6), gap = q.d2 - q.d, id = q.id, top = smoothstep(0.1, 0.6, p.ny);
  p.set(c.coat).mix(c.shade, 0.5 * top);
  if (jaw) p.set(c.light).mix(c.belly, edge(-p.ny, 0.25 + 0.3 * (id - 0.5), 0.1));
  else p.mix(c.light, 0.55 * edge(-y, 0.004 + 0.06 * zz, 0.02) * (p.ny < 0.4 ? 1 : 0));
  if (t.pattern === 'mossy') p.mix(c.moss, 0.6 * edge(noise(p.x, p.y, p.z, 0.09, t.seed), 0.55, 0.05) * top);
  // dark freckles on the jaws, bars over the snout
  if (t.pattern !== 'plain') { p.mix(c.dark, 0.6 * (id > (jaw ? 0.8 : 0.88) ? 1 : 0) * (p.ny > -0.6 ? 1 : 0)); if (!jaw) p.mix(c.dark, 0.5 * edge(tri(zz / 0.13 + 0.25), 0.5, 0.15) * top); }
  if (p.on === 'lid') { p.set(c.coat).mix(c.light, 0.35).tone(1 - 0.25 * edge(tri(p.z / 0.012), 0.55, 0.3)); return; }
  scale(p, c, gap, id, jaw ? 0.3 : 0.45, 0.1);
  // the slit of the ear behind the eye, wrinkles round the eye
  const e = EYE(t), d = Math.hypot(x - e[0], y - e[1], z - e[2]);
  const ear = Math.abs(y - 0.041 + 0.12 * Math.max(0, 0.05 - z)) + 9 * Math.max(0, Math.abs(z - 0.03) - 0.04);
  p.tone(1 - 0.72 * (1 - edge(ear, 0.0045 * smoothstep(0.075, 0.02, z) + 0.0008, 0.002)) * (x > 0.07 ? 1 : 0));
  if (d > 0.033 && d < 0.062) p.tone(1 - 0.4 * (1 - edge(Math.abs(tri(d / 0.0115)), 0.25, 0.2)) * (y < e[1] ? 1 : 0.4));
}

function parts(k: Kit): void {
  const t = k.traits, s = rep(k), H = headOf(t), h = k.local('Head', H), jw = opened(H, k), P = skull(t), z = zOf(t), feet = TOES(t), E = EYE(t), S = t.body.scutes;
  k.eye({ at: h(...E), r: 0.027 * H * t.body.eyes, dir: [1, 0.22, 0.75], iris: 0.86, pupil: 0.5, shape: 'slit', lid: lerp(30, 6, clamp((t.body.eyes - 1) / 0.5, 0, 1)), slant: lerp(11, 0, clamp((t.body.eyes - 1) / 0.5, 0, 1)), rim: 0.2 });
  { const q = P.top[P.top.length - 1], n = k.flesh.hit(h(0, q.y, q.z - 0.02), [0, -0.12, 1]) ?? v3(h(0, q.y, q.z)); k.anchor('nose', { bone: 'Head', at: n, up: [0, 0.3, 1] }); k.anchor('mouth', { bone: 'Jaw', at: jw(0, -0.03, z(0.34)), r: wide(P.low, z(0.34)).w * H }); k.anchor('hat', { bone: 'Head', at: h(0, 0.09 + 0.05 * (t.body.eyes - 1), 0.012), up: [0, 1, -0.3], r: 0.1 * H }); }
  // the tongue is grown to the floor of the mouth all along
  { const a = jw(0, -0.034, z(0.2)), u = jw(0, -0.031, z(0.34)); k.bead('tongue', jw(0, -0.0335, z(0.2)), [0.045 * H * (t.options.snout === 'needle' ? 0.5 : 1), 0.013 * H, 0.125 * H * t.body.snout], k.on('Jaw'), { rows: 10, cols: 16, turn: [Math.atan2(a[1] - u[1], u[2] - a[2]) / D, 0, 0] }); }
  for (const q of teethOf(k)) k.sides((g) => k.spike('tooth', q.pts.map(([x, y, zz]) => [x * g, y, zz] as V3), q.r, k.on(q.bone), { cols: 7, steps: 4 }));
  clawed(k, 'arm', feet.arm, 0.026 * t.body.feet, 0.0085 * t.body.feet, 2);
  clawed(k, 'leg', feet.leg, 0.03 * t.body.feet, 0.0095 * t.body.feet, 1);
  // plates over the back: rows across it, the keels in lines along it, which draw together into the two crests of the tail and then the one
  k.coat('plate', (sink) => {
    const a = s.neckEnd - 0.045, b = s.tailAt, rows = Math.round((b - a) / 0.056), G = t.body.girth;
    for (let i = 0; i < rows; i++) {
      const v = lerp(a, b, (i + 0.5) / rows), at = Math.sin(Math.PI * clamp((i + 1) / (rows + 1), 0, 1)), cols = at > 0.55 ? 6 : 4, step = 0.053 * G;
      for (let j = 0; j < cols; j++) {
        const r = ((j - (cols - 1) / 2) * step) / s.wide(v)[0] / D * 0.95, q = skinAt(k, v, r), e = Math.abs(j - (cols - 1) / 2) / 2.5;
        plate(k, sink, q, 0.052, step * 0.94, (0.017 + 0.009 * (1 - Math.abs(e - 0.35))) * S * (0.9 + 0.2 * hash(i * 7 + j)), { lean: 0 });
      }
    }
    // the shield on the neck
    const nk = lerp(0, s.neckEnd, 0.52);
    for (const [dv, r, w, g] of [[-0.022, 15, 0.056, 1.1], [0.034, 15, 0.056, 1.1], [0.008, 46, 0.05, 0.9]]) for (const sd of [1, -1]) plate(k, sink, skinAt(k, nk + dv, r * sd), 0.055, w, 0.03 * S * g);
    for (const r of [-32, -11, 11, 32]) plate(k, sink, skinAt(k, 0.045, r), 0.026, 0.03, 0.013 * S);
    // the tail
    const n = Math.round((s.long - s.tailAt) / 0.05), join = 0.52;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.4) / n, v = lerp(s.tailAt, s.long - 0.02, u), wd = s.wide(v), high = 0.062 * S * smoothstep(-0.25, 0.3, u) * (1 - 0.62 * smoothstep(0.62, 1, u)) * t.body.crest;
      if (u < join) { const r = lerp(34, 9, smoothstep(0.1, join, u)); for (const sd of [1, -1]) { const q = skinAt(k, v, r * sd); q.n.lerp(new Vector3(0.3 * sd, 1, 0), 0.6).normalize(); blade(k, sink, q, 0.056, 0.008, high * 0.92, { lean: 0.6 }); } }
      else blade(k, sink, skinAt(k, v, 0), 0.055, 0.0075, high * 1.1, { lean: 0.6 });
      if (u < 0.5) for (const sd of [1, -1]) plate(k, sink, skinAt(k, v, sd * 66), 0.05, 0.03 + 0.2 * wd[0], 0.012 * S);
    }
  });
  yields(k, 'plate');
}

/** Where the upper lip's edge is at a place of the head, in its own size. */
const lipAt = (t: Traits, z: number): number => lerp(-0.023, -0.036, clamp((z - 0.035) / (skull(t).tip - 0.005), 0, 1));
interface Tooth { bone: 'Head' | 'Jaw'; pts: [V3, V3, V3]; r: number; big: number }
/** Its teeth on the left: the upper ones over the lower lip, the lower ones between them. */
function teethOf(k: Kit): Tooth[] {
  const t = k.traits, H = headOf(t), h = k.local('Head', H), jw = opened(H, k), P = skull(t), z = zOf(t), size = t.body.teeth * H, n = Math.round(13 * Math.max(1, t.body.snout)), out: Tooth[] = [];
  for (let i = 0; i < n; i++) {
    const zz = lerp(0.085, 0.478, i / (n - 1)), v = z(zz), q = wide(P.top, v), big = Math.max(0.45, 1.25 * Math.exp(-(((zz - 0.315) / 0.035) ** 2)), 0.95 * Math.exp(-(((zz - 0.45) / 0.04) ** 2))), len = 0.034 * big * size, a = h(q.w * 0.93, q.y - q.dn * 0.72, v);
    out.push({ bone: 'Head', big, r: len * 0.27 + 0.0016 * H, pts: [a, [a[0] + 0.004 * H, a[1] - len * 0.5, a[2]], [a[0] + 0.001 * H, a[1] - len, a[2] - len * 0.1]] });
  }
  if (t.options.bite === 'crossed') for (let i = 0; i < n - 1; i++) {
    const zz = lerp(0.1, 0.46, i / (n - 2)), v = z(zz), q = wide(P.low, v), big = Math.max(0.42, 1.3 * Math.exp(-(((zz - 0.395) / 0.022) ** 2))), len = 0.03 * big * size;
    // (the great fourth one stands in its notch outside the upper lip, the small ones inside it)
    const up = wide(P.top, v), x0 = big > 1 ? q.w * 0.99 : Math.min(q.w * 0.9, up.w * 0.82), x1 = big > 1 ? up.w + 0.006 : Math.min(x0, up.w * 0.8), a = jw(x0, q.y + q.up * 0.7, v), e = jw(x1, 0, v)[0];
    out.push({ bone: 'Jaw', big, r: len * 0.27 + 0.0014 * H, pts: [a, [lerp(a[0], e, 0.6), a[1] + len * 0.5, a[2]], [e, a[1] + len, a[2] - len * 0.1]] });
  }
  return out;
}

// ---- what it wears -------------------------------------------------------------------------------------------------------------------------------
/** Places of the head: `at` in its own size, `H` that size, `z` by the length of a usual snout. */
const headed = (k: Kit) => { const t = k.traits, H = headOf(t); return { t, H, h: k.local('Head', H), jw: opened(H, k), z: zOf(t), s: k.on('Head'), P: skull(t), lip: (z: number) => lipAt(t, z) }; };
const WEAR: WearDef[] = [
  {
    id: 'crocodile-bushhat', label: "Swamp guide's hat", slot: 'head', about: 'Greased felt, one side pinned up, and teeth on the band. They are its own: it changes them twice a year.', for: [ID, 'lizard'],
    channels: { felt: { kind: 'felt', color: '#8a6a45' }, band: { kind: 'leather', color: '#4c3222' }, fang: { kind: 'plastic', color: '#f1e6ca' }, pin: { kind: 'metal', color: '#d3a948' }, feather: { kind: 'cloth', color: '#b5432f' } },
    build(k) {
      const r = k.need('hat').r * 0.9, m = k.stand('hat', { up: -r * 0.12, scale: r }), s = k.on('Head'), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m);
      // the brim: down before and behind, up on its left
      const brim = (p: Vector3, _a: number, i: number) => { const q = Math.hypot(p.x, p.z), o = Math.max(0, q - 1.02); if (i > 0) p.y += o * o * (p.x > 0 ? 0.95 * (p.x / q) ** 2 : 0.18 * (p.x / q) ** 2) + (p.z > 0 ? -0.12 * o : 0.3 * o * o) * (p.z / q) ** 2; if (p.x > 0) p.x -= o * o * 0.42 * (p.x / q) ** 2; };
      lathed(k, 'felt', [[0.9, 0.05], [1.02, 0.0], [1.4, -0.03], [1.78, -0.03], [1.98, 0.0], [2.02, 0.045], [1.96, 0.075], [1.75, 0.055], [1.4, 0.05], [1.12, 0.07], [1.02, 0.14], [1.0, 0.4], [0.95, 0.78], [0.9, 0.98], [0.8, 1.1], [0.62, 1.1], [0.4, 0.98], [0.2, 0.9], [0.001, 0.88]], m, s, 34, (p, a, i) => { brim(p, a, i); if (p.y > 0.7) p.y -= 0.16 * Math.max(0, 1 - Math.abs(p.x) / 0.42) * (p.y - 0.7) / 0.4 + 0.1 * (p.z < 0 ? 0 : p.z); p.z *= 1.06; });
      lathed(k, 'band', [[1.02, 0.1], [1.075, 0.12], [1.07, 0.34], [1.0, 0.36]], m, s, 30);
      loop(k, 'pin', m.clone().multiply(new Matrix4().makeTranslation(0.0, 0.23, 1.13)).multiply(new Matrix4().makeRotationX(Math.PI / 2)), 0.15, 0.03 * r, s, 14, 1.25);
      for (const a of [-52, -30, 28, 48]) { const q = a * D, x = Math.sin(q) * 1.07, z = Math.cos(q) * 1.1; k.spike('fang', [at(x, 0.3, z), at(x * 1.05, 0.12, z * 1.05), at(x * 1.02, -0.02 + 0.03 * Math.cos(a), z * 1.02 + 0.02)], r * 0.07, s, { cols: 6, steps: 4 }); }
      // a feather in the side that is turned up, and the stud that holds it there
      k.lock(at(1.0, 0.25, -0.25), dir(0.18, 1, -0.55), { len: r * 1.5, wide: r * 0.27, thick: 0.16, curl: 0.12, belly: 0.55, flat: dir(0, 0.4, 1), skin: s, sink: 'feather', points: 7 });
      k.bead('pin', at(1.1, 0.24, 0.05), r * 0.085, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'crocodile-shades', label: 'Sunglasses', slot: 'face', about: 'For lying in the sun from ten to four without anybody being able to tell whether it is asleep.', for: [ID],
    channels: { frame: { kind: 'plastic', color: '#1f1d24' }, lens: { kind: 'glass', color: '#2a2438', opacity: 0.86 }, hinge: { kind: 'metal', color: '#d9b45a' } },
    build(k) {
      const { H, h, s } = headed(k), E = EYE(k.traits), e = k.b('eyes'), R = 0.036 * H * lerp(1, e, 0.8);
      const mid: Vector3[] = [];
      k.sides((g) => {
        const c = v3(h((E[0] + 0.004) * g, E[1] + 0.001, E[2])).add(new Vector3(0.62 * g, 0, 0.78).multiplyScalar(R * 0.98)), n = new Vector3(0.62 * g, 0.02, 0.78).normalize(), m = frame(c, n, [0, 1, 0]), out = (a: number, f: number) => { const x = Math.cos(a), y = Math.sin(a), q = 1 / Math.pow(Math.abs(x) ** 3.4 + Math.abs(y) ** 3.4, 1 / 3.4); return [x * q * f * 1.16, y * q * f * (y < 0 ? 0.92 : 0.84) + (y > 0 ? 0.06 * f * Math.abs(x) : 0)]; };
        // (in the frame's own plane: x across, z up)
        const ring = (f: number, l: number) => Array.from({ length: 26 }, (_, i) => { const [x, y] = out((i / 26) * Math.PI * 2, f); return new Vector3(x * R, l * R, y * R).applyMatrix4(m); });
        sweep(k.sink('frame'), ring(1, 0), () => [R * 0.12, R * 0.15], s, { closed: true, cols: 7, up: n });
        sheet(k.sink('lens'), 4, 26, (u, v, o) => { const [x, y] = out(u * Math.PI * 2, Math.max(0.01, v) * 0.97); o.set(x * R, R * (0.05 + 0.16 * (1 - v * v)), y * R).applyMatrix4(m); }, () => s, n, true);
        const inn = new Vector3(-1.1 * R * g, 0, 0.3 * R).applyMatrix4(m), side = new Vector3(1.14 * R * g, 0, 0.34 * R).applyMatrix4(m);
        mid.push(inn);
        k.bead('hinge', side, [R * 0.13, R * 0.16, R * 0.13], s, { rows: 5, cols: 8 });
        k.cord('frame', [side, v3(h((E[0] + 0.04) * g, E[1] + 0.006, E[2] - 0.045)), v3(h((E[0] + 0.044) * g, E[1] - 0.004, 0.02)), v3(h((E[0] + 0.056) * g, E[1] - 0.034, -0.012))], [R * 0.1, R * 0.15], s);
      });
      k.cord('frame', [mid[0], mid[0].clone().lerp(mid[1], 0.5).add(new Vector3(0, R * 0.28, R * 0.35)), mid[1]], [R * 0.11, R * 0.13], s);
    },
  },
  {
    id: 'crocodile-toothbrush', label: 'Toothbrush', slot: 'face', about: 'Sixty-six teeth, twice a day. It is a wonder that it gets anything else done.', for: [ID],
    channels: { handle: { kind: 'plastic', color: '#3aa3c4' }, grip: { kind: 'rubber', color: '#f4f1e8' }, bristle: { kind: 'hair', color: '#fbfaf4' }, stripe: { kind: 'hair', color: '#e0604c' }, foam: { kind: 'plastic', color: '#f7fbff' } },
    build(k) {
      const { H, h, jw, s, P, z, lip } = headed(k), v = z(0.35), w = wide(P.top, v).w, y = lip(v) - 0.004, at = (x: number, u = 0, a = 0) => v3(h(x, y + u, v + a + x * 0.12)), c = (a: number) => at(lerp(-w - 0.2, w + 0.085, a), 0.018 * Math.sin(a * 3.1) - 0.02 * (1 - a));
      sweep(k.sink('handle'), Array.from({ length: 27 }, (_, i) => c(i / 26)), (f) => { const b = f < 0.5 ? lerp(0.0125, 0.0085, smoothstep(0.1, 0.45, f)) : lerp(0.0085, 0.0145, smoothstep(0.72, 0.82, f)); return [b * 0.72 * H, b * 1.2 * H]; }, s, { cols: 10, caps: true, up: new Vector3(0, 1, 0) });
      for (let i = 0; i < 6; i++) loop(k, 'grip', frame(c(0.07 + 0.045 * i), c(0.1 + 0.045 * i).sub(c(0.07 + 0.045 * i)), [0, 1, 0]), 0.0132 * H, 0.0026 * H, s, 12, 0.85);
      // rows of bristles on its head, up against the teeth
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const q = c(lerp(0.8, 0.985, i / 7)).add(new Vector3(0, 0.006 * H, (j - 1) * 0.0085 * H)); k.cord(i % 3 === 1 ? 'stripe' : 'bristle', [q, q.clone().add(new Vector3(0, 0.014 * H, 0)), q.clone().add(new Vector3(0.002 * (i - 3.5) * 0.3 * H, 0.031 * H, (j - 1) * 0.003 * H))], 0.0046 * H, s, { cols: 5 }); }
      for (let i = 0; i < 11; i++) { const f = hash(i * 3.1), q = wide(P.top, v + (f - 0.4) * 0.12), r = 0.006 + 0.0085 * hash(i * 7.7 + 1); k.bead('foam', h(q.w * (0.99 + 0.03 * hash(i)) + 0.002, y + 0.004 - 0.016 * hash(i * 5.3), v + (f - 0.4) * 0.12), r * H, s, { rows: 6, cols: 9 }); }
      for (const [x, d] of [[w + 0.004, 0.034], [w * 0.98, 0.05]]) k.bead('foam', jw(x, y - d, v - 0.02 + d * 0.5), [0.0058 * H, 0.0095 * H, 0.0058 * H], k.on('Jaw'), { rows: 6, cols: 8 });
    },
  },
  {
    id: 'crocodile-gold', label: 'Gold tooth and earring', slot: 'face', about: 'Won, both of them. It does not say what the other one had put on the table.', for: [ID],
    channels: { gold: { kind: 'metal', color: '#e8b83e' }, stone: { kind: 'glow', color: '#c4303a' } },
    build(k) {
      const { H, h, s } = headed(k), all = teethOf(k), top = all.filter((q) => q.bone === 'Head').sort((a, b) => b.big - a.big), low = all.filter((q) => q.bone === 'Jaw').sort((a, b) => b.big - a.big);
      const cap = (q: Tooth, g: 1 | -1) => k.spike('gold', q.pts.map(([x, y, z], i) => [x * g, y - (i ? 0 : 0) , z] as V3), q.r * 1.22, k.on(q.bone), { cols: 9, steps: 6, tip: 0.2 });
      cap(top[0], 1);
      cap(top[2] ?? top[0], -1);
      if (low[0]) cap(low[0], -1);
      // through the edge of the ear, behind the left eye
      const e = k.flesh.hit(h(0.05, 0.043, 0.012), [1, 0, 0]) ?? v3(h(0.11, 0.043, 0.012)), m = frame(e.clone().add(new Vector3(0.008 * H, -0.024 * H, 0)), [1, 0.25, 0.1], [0, 1, 0]);
      loop(k, 'gold', m, 0.027 * H, 0.005 * H, s, 20);
      k.bead('gold', e.clone().add(new Vector3(0.012 * H, -0.05 * H, 0)), 0.0115 * H, s, { rows: 6, cols: 9 });
      k.bead('stone', e.clone().add(new Vector3(0.0215 * H, -0.05 * H, 0)), 0.0065 * H, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'crocodile-boot', label: 'An old boot', slot: 'face', about: 'It was hoping for a fish. It is thinking about it.', for: [ID],
    channels: { boot: { kind: 'leather', color: '#7c4c2c' }, sole: { kind: 'rubber', color: '#2f2822' }, lace: { kind: 'cloth', color: '#e8dcc0' }, eyelet: { kind: 'metal', color: '#c9a95a' }, lining: { kind: 'cloth', color: '#c7a272' } },
    build(k) {
      const { H, h, s, P, z, lip } = headed(k), v = z(0.375), w = wide(P.top, v).w, u = 0.034 * H, base = v3(h(w * 0.55, lip(v) - 0.006, v)), m = frame(base, [1, -0.28, 0.1], [0, 0.3, 1], u), at = (x: number, y: number, zz: number) => new Vector3(x, y, zz).applyMatrix4(m);
      // held by its shaft, which the teeth press flat; its foot hangs out at the side (y is down the shaft, z the way the toe points)
      const run: [V3, [number, number]][] = [[[0, -0.6, -0.1], [0.42, 0.95]], [[0, 0.6, -0.05], [0.42, 0.95]], [[0, 1.7, 0], [0.8, 0.95]], [[0, 2.5, 0.02], [0.92, 0.96]], [[0, 3.2, 0.12], [0.94, 1.06]], [[0, 3.72, 0.5], [0.92, 1.02]], [[0, 3.9, 1.25], [0.92, 0.72]], [[0, 3.98, 2.0], [0.98, 0.62]], [[0, 4.02, 2.6], [0.92, 0.55]], [[0, 4.06, 3.02], [0.6, 0.38]], [[0, 4.08, 3.14], [0.1, 0.08]]];
      const c = curve(run.map(([p]) => new Vector3(...p))), n = 30, R = curve(run.map(([, r], i) => new Vector3(i, r[0], r[1])));
      sweep(k.sink('boot'), Array.from({ length: n + 1 }, (_, i) => c(i / n).applyMatrix4(m)), (f) => { let lo = 0, hi = 1; const len = run.map(([p], i) => (i ? v3(p).distanceTo(v3(run[i - 1][0])) : 0)), all = len.reduce((a, b) => a + b, 0); let at2 = 0, idx = 0; while (idx < run.length - 2 && at2 + len[idx + 1] < f * all) at2 += len[++idx]; const x = idx + clamp((f * all - at2) / (len[idx + 1] || 1), 0, 1); for (let i = 0; i < 18; i++) { const q = (lo + hi) / 2; if (R(q).x < x) lo = q; else hi = q; } const r = R((lo + hi) / 2); return [r.y * u, r.z * u]; }, s, { cols: 14, caps: true, up: new Vector3(1, 0, 0).transformDirection(m) });
      // the sole with its heel, on the side away from the shaft
      const foot = (f: number, a: number): Vector3 => { const q = lerp(-0.95, 3.2, f), b = 0.98 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(f * 2 - 1), 4.5))) * (0.88 + 0.16 * smoothstep(0.35, 0.75, f)); return at(b * a, 0, q); }, dn = new Vector3(0, 1, 0).transformDirection(m);
      for (const [lift, sg] of [[4.42, -1], [4.78, 1]] as const) sheet(k.sink('sole'), 14, 6, (x, y, o) => { const q = foot(y, x * 2 - 1), hl = sg > 0 ? (y < 0.3 ? 0.36 : 0) : 0; o.copy(q).addScaledVector(dn, (lift + hl) * u); }, () => s, dn.clone().multiplyScalar(sg));
      sweep(k.sink('sole'), Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, f = 0.5 - 0.5 * Math.cos(a); return foot(f, Math.sin(a) >= 0 ? 1 : -1).addScaledVector(dn, (4.6 + (f < 0.3 ? 0.18 : 0)) * u); }), (f) => { const q = 0.5 - 0.5 * Math.cos(f * Math.PI * 2); return [(q < 0.3 ? 0.38 : 0.2) * u, 0.1 * u]; }, s, { closed: true, cols: 7, up: dn });
      // eyelets and what is left of the lace
      for (let i = 0; i < 4; i++) for (const x of [1, -1]) k.bead('eyelet', at(x * 0.4, 2.2 + i * 0.42, 0.95 + i * i * 0.075), u * 0.1, s, { rows: 4, cols: 7 });
      for (let i = 0; i < 3; i++) k.cord('lace', [at(-0.4, 2.2 + i * 0.42, 1.0 + i * i * 0.075), at(0, 2.42 + i * 0.42, 1.12 + i * i * 0.09), at(0.4, 2.62 + i * 0.42, 1.0 + (i + 1) ** 2 * 0.075)], u * 0.085, s, { cols: 5 });
      k.cord('lace', [at(0.4, 2.2, 0.95), at(0.7, 2.5, 1.5), at(0.6, 3.3, 1.75), at(0.95, 4.3, 1.8), at(0.85, 5.4, 1.95)], u * 0.08, s, { cols: 5 });
      loop(k, 'lining', m.clone().multiply(new Matrix4().makeTranslation(0, 1.55, 0)), u * 0.96, u * 0.08, s, 18, 1);
    },
  },
  {
    id: 'crocodile-young', label: 'One of its young', slot: 'face', about: 'Forty of them in one go, down to the water, and not one scratched.', for: [ID],
    channels: { young: { kind: 'skin', color: '#c9b256' }, bars: { kind: 'skin', color: '#4a4226' }, belly: { kind: 'skin', color: '#f4e7b2' }, eye: { kind: 'eye', color: '#e9b431' }, pupil2: { kind: 'eye', color: '#17120f' } },
    build(k) {
      const { H, jw: h, P, z, lip } = headed(k), v = z(0.3), w = wide(P.top, v).w, s = k.on('Jaw'), y = lip(v) - 0.002, u = 0.032 * H, line2 = [[-w - 0.17, -0.035, -0.09], [-w - 0.1, -0.012, -0.055], [-w - 0.03, 0.004, -0.02], [-w * 0.4, 0.004, 0], [w * 0.5, 0.004, 0.005], [w + 0.03, 0.01, 0.012], [w + 0.068, 0.014, 0.022]].map(([a, b, c]) => v3(h(a, y + b, v + c))), c = curve(line2), thick = (f: number) => u * (f < 0.42 ? lerp(0.08, 0.6, f / 0.42) : f < 0.7 ? 0.68 : lerp(0.68, 0.46, (f - 0.7) / 0.3));
      // across the jaws: its tail out on one side, its head on the other, very interested
      sweep(k.sink('young'), Array.from({ length: 31 }, (_, i) => c(i / 30)), (f) => [thick(f) * 0.86, thick(f)], s, { cols: 10, caps: true, up: new Vector3(0, 1, 0) });
      for (const f of [0.1, 0.17, 0.24, 0.31, 0.38, 0.86, 0.94]) loop(k, 'bars', frame(c(f), c(f + 0.02).sub(c(f)), [0, 1, 0]), thick(f) * 0.97, [thick(f) * 0.16, thick(f) * 0.24], s, 12, 0.9);
      const e = c(1), m = frame(e.clone().add(new Vector3(0.012 * H, 0.004 * H, 0.006 * H)), [0, 1, 0.1], [1, 0.12, 0.42], u), at = (a: number, b: number, d: number) => new Vector3(a, b, d).applyMatrix4(m);
      k.bead('young', at(0, 0.12, 0), [u * 0.66, u * 0.52, u * 0.78], s, { rows: 9, cols: 14, turn: [0, 66, 0] });
      sweep(k.sink('young'), [at(0, 0.1, 0.3), at(0, 0.08, 0.9), at(0, 0.08, 1.5), at(0, 0.1, 1.72)], (f) => [u * lerp(0.36, 0.2, f), u * (f > 0.75 ? 0.34 : lerp(0.52, 0.3, f))], s, { cols: 10, caps: true, up: new Vector3(0, 1, 0).transformDirection(m) });
      sweep(k.sink('belly'), [at(0, -0.12, 0.1), at(0, -0.1, 0.9), at(0, -0.07, 1.55)], (f) => [u * 0.2, u * lerp(0.46, 0.27, f)], s, { cols: 9, caps: true, up: new Vector3(0, 1, 0).transformDirection(m) });
      for (const x of [1, -1]) {
        k.bead('young', at(x * 0.36, 0.5, 0.22), u * 0.27, s, { rows: 7, cols: 10 });
        k.bead('eye', at(x * 0.45, 0.54, 0.32), u * 0.22, s, { rows: 7, cols: 10 });
        k.bead('pupil2', at(x * 0.55, 0.57, 0.44), [u * 0.07, u * 0.12, u * 0.07], s, { rows: 5, cols: 7 });
        k.bead('bars', at(x * 0.14, 0.3, 1.62), u * 0.055, s, { rows: 4, cols: 6 });
        // a hand over the lip
        const p = v3(h(w * 1.0 + 0.012, y - 0.008, v + x * 0.03 + 0.005));
        k.cord('young', [p.clone().add(new Vector3(-0.012 * H, 0.012 * H, 0)), p, p.clone().add(new Vector3(0.002 * H, -0.02 * H, 0))], u * 0.15, s, { cols: 6 });
        for (const g of [-1, 0, 1]) k.cord('young', [p.clone().add(new Vector3(0.002 * H, -0.017 * H, 0)), p.clone().add(new Vector3(0.003 * H, -0.027 * H, g * 0.006 * H)), p.clone().add(new Vector3(0.002 * H, -0.036 * H, g * 0.009 * H))], u * 0.065, s, { cols: 5 });
      }
    },
  },
  {
    id: 'crocodile-towel', label: 'Beach towel', slot: 'neck', about: 'Striped, with a fringe. It was on the sand bank first, and now so is the towel.', for: [ID, 'lizard'],
    channels: { towel: { kind: 'knit', color: '#f3ead6' }, stripe: { kind: 'knit', color: '#d9583f' }, second: { kind: 'knit', color: '#2f8f9c' }, thread: { kind: 'cloth', color: '#f3ead6', ink: false } },
    build(k) {
      const S = rep(k), W = S.thick(S.neckEnd * 0.72), a = S.neckEnd * 0.72 - W * 0.55, b = S.neckEnd * 0.72 + W * 0.5, over = (f: number, e: number) => W * (0.05 + 0.05 * Math.sin(f * 9 + e * 3) + 0.09 * Math.sin(Math.PI * f) * (1 - Math.abs(e)) + 0.03 * Math.cos(f * 22) * (1 - 0.6 * Math.abs(e)));
      // hung round the neck, longer on the left, and stripes across both ends
      const to = (_f: number, g: 1 | -1) => (g > 0 ? 132 : 116), T = W * 0.055, grid = rug(k, 'towel', a, b, to, { off: W * 0.03, thick: T, cols: 40, rows: 12, fold: over, hemR: T * 0.55 });
      const C = grid[0].length - 1, strip = (ch: string, e0: number, e1: number) => { const p = (u: number, v: number) => { const j = lerp(e0, e1, v) * C, j0 = Math.min(C - 1, Math.floor(j)), i = u * 12, i0 = Math.min(11, Math.floor(i)), q = grid[i0], r = grid[i0 + 1], m = (x: Edge, y: Edge, f: number) => x.p.clone().lerp(y.p, f), o = m(q[j0], q[j0 + 1], j - j0).lerp(m(r[j0], r[j0 + 1], j - j0), i - i0); return o.addScaledVector(q[j0].n, T * 0.22); }; const mid = grid[6][Math.round(((e0 + e1) / 2) * C)]; sheet(k.sink(ch), 3, 14, (u, v, o) => { o.copy(p(u, v)); }, (q) => { void q; return mid.skin; }, mid.n); };
      for (const [x, y, ch] of [[0.05, 0.12, 'stripe'], [0.15, 0.175, 'second'], [0.205, 0.275, 'stripe'], [0.88, 0.95, 'stripe'], [0.825, 0.85, 'second'], [0.725, 0.795, 'stripe']] as [number, number, string][]) strip(ch, x, y);
      for (const j of [0, C]) fringe(k, 'thread', grid.map((q) => q[j]).flatMap((q, i, l) => (i + 1 < l.length ? [q, { ...q, p: q.p.clone().lerp(l[i + 1].p, 0.5) }] : [q])), (q) => new Vector3(0, -1, 0).addScaledVector(q.n, 0.12), W * 0.19, W * 0.034);
    },
  },
  {
    id: 'crocodile-waistcoat', label: 'Waistcoat', slot: 'body', about: 'Tweed, with a silk back, horn buttons and a watch that goes. Everybody is on time for it.', for: [ID, 'lizard'],
    channels: { cloth: { kind: 'check', color: '#6f7a4d' }, silk: { kind: 'cloth', color: '#8b3440' }, trim: { kind: 'cloth', color: '#2f2a24' }, button: { kind: 'plastic', color: '#d9b98a' }, gold: { kind: 'metal', color: '#e2b445' }, kerchief: { kind: 'cloth', color: '#f2ead8' } },
    build(k) {
      const S = rep(k), a = S.neckEnd - 0.075, b = lerp(S.sOf.Body, S.sOf.Loin, 0.75), W = S.thick((a + b) / 2), T = W * 0.045, g = rug(k, 'cloth', a, b, 180, { off: W * 0.03, thick: T, cols: 44, hem: 'trim', hemR: T * 0.75 }), R = g.length - 1, C = g[0].length - 1;
      const at = (f: number, deg: number, lift = 0): Edge => { const i = clamp(f, 0, 1) * R, i0 = Math.min(R - 1, Math.floor(i)), j = ((((deg + 180) % 360) + 360) % 360) / 360 * C, j0 = Math.min(C - 1, Math.floor(j)), q = g[i0][j0], p = q.p.clone().lerp(g[i0][j0 + 1].p, j - j0).lerp(g[i0 + 1][j0].p.clone().lerp(g[i0 + 1][j0 + 1].p, j - j0), i - i0); return { ...q, p: p.addScaledVector(q.n, lift) }; };
      const seam = (pts: [number, number][], n = pts.length * 5): Edge[] => { const c = curve(pts.map(([f, r]) => new Vector3(f, r / 300, 0))); return Array.from({ length: n + 1 }, (_, i) => { const q = c(i / n); return at(q.x, q.y * 300, T * 0.12); }); };
      // silk over the spine, with a strap and a buckle to draw it in
      const panel = (ch: string, f0: number, f1: number, r0: (f: number) => number, r1: (f: number) => number, lift: number, n = 10) => { const m = at((f0 + f1) / 2, (r0(0.5) + r1(0.5)) / 2), e = (u: number, v: number) => at(lerp(f0, f1, v), lerp(r0(v), r1(v), u), lift); const P = new Float32Array((n + 1) * 15 * 3), G = new Float32Array(P.length), sk: Skin[] = []; for (let i = 0; i <= n; i++) for (let j = 0; j < 15; j++) { const q = e(j / 14, i / n), o = (i * 15 + j) * 3; P.set([q.p.x, q.p.y, q.p.z], o); G.set([q.n.x, q.n.y, q.n.z], o); sk.push(q.skin); } void m; addGrid(k.sink(ch), n + 1, 15, P, (i, j) => sk[i * 15 + j], { hint: G }); };
      panel('silk', 0.02, 0.98, (f) => -46 + 6 * f, (f) => 46 - 6 * f, T * 0.2, R);
      for (const s of [1, -1]) { const q = seam([[0.02, 46 * s], [0.5, 43 * s], [0.98, 40 * s]], 14); belt(k, 'trim', q, T * 1.4, T * 0.35); }
      belt(k, 'silk', seam([[0.7, -40], [0.73, 0], [0.7, 40]], 12).map((q) => ({ ...q, p: q.p.clone().addScaledVector(q.n, T * 0.3) })), W * 0.17, T * 0.5);
      { const q = at(0.73, 0, T * 1.1), x = new Vector3().crossVectors(q.n, q.d).normalize(); buckle(k, 'gold', { p: q.p, n: q.n }, W * 0.2, x, q.skin); }
      // the lapels: from the neck back and down under the throat
      for (const s of [1, -1]) panel('trim', 0.0, 0.42, (f) => s * lerp(118, 170, f), (f) => s * lerp(150, 176, f), T * 0.35, 8);
      // the arms come out of it
      k.sides((s, side) => { const p = v3(k.j(side + 'UpperArm')), q = v3(k.j(side + 'Forearm')), d = q.clone().sub(p), r = k.b('legs') ** 0.5; sweep(k.sink('trim'), k.ring(p.clone().addScaledVector(d, 0.52), d, 18, T * 0.3, true).map((e) => (e.p.distanceTo(p.clone().addScaledVector(d, 0.52)) > 0.075 * r ? p.clone().addScaledVector(d, 0.52).add(e.p.clone().sub(p.clone().addScaledVector(d, 0.52)).setLength(0.055 * r)) : e.p)), T * 0.9, k.on(side + 'UpperArm'), { closed: true, cols: 7 }); void s; });
      for (let i = 0; i < 4; i++) { const q = at(0.5 + 0.14 * i, 179, T * 0.3); k.bead('button', q.p, [W * 0.055, W * 0.03, W * 0.055], q.skin, { rows: 5, cols: 10 }); }
      // a pocket on either flank: a handkerchief in the one, and out of the other the chain
      const pocket = (s: 1 | -1) => { belt(k, 'trim', seam([[0.46, 78 * s], [0.66, 76 * s]], 8), W * 0.09, T * 0.7); stitch(k, 'button', seam([[0.47, 80 * s], [0.47, 104 * s], [0.65, 102 * s], [0.65, 78 * s]], 26), T * 0.16); };
      pocket(1);
      pocket(-1);
      { const q = at(0.56, -76, T * 0.4), x = q.d; for (const [dx, l, w] of [[-0.09, 0.3, 0.13], [0.02, 0.4, 0.15], [0.12, 0.28, 0.12]]) k.lock(q.p.clone().addScaledVector(x, dx * W), new Vector3(0, 1, 0).addScaledVector(x, dx).addScaledVector(q.n, 0.25), { len: W * l, wide: W * w, thick: 0.3, belly: 0.35, flat: x, skin: q.skin, sink: 'kerchief' }); }
      { const n = 17; for (let i = 0; i < n; i++) { const f = i / (n - 1), q = at(lerp(0.32, 0.55, f), 74 + 30 * Math.sin(Math.PI * f), T * 0.7), z = at(lerp(0.32, 0.55, f + 0.03), 74 + 30 * Math.sin(Math.PI * (f + 0.03)), T * 0.7).p.sub(q.p); loop(k, 'gold', frame(q.p, i % 2 ? q.n : new Vector3().crossVectors(q.n, z), z), W * 0.032, W * 0.0095, q.skin, 9, 1.5); } const b0 = at(0.32, 74, T * 0.5); k.bead('gold', b0.p, W * 0.05, b0.skin, { rows: 6, cols: 9 }); const w0 = at(0.555, 79, T * 0.8), wm = frame(w0.p, w0.n, [0, 1, 0]); lathed(k, 'gold', [[0.001, -0.04], [0.14, -0.04], [0.165, 0], [0.14, 0.035], [0.001, 0.05]].map(([x, y]) => [x * W, y * W] as [number, number]), wm, w0.skin, 18); }
    },
  },
  {
    id: 'crocodile-plover', label: 'A bird on its back', slot: 'back', about: 'It cleans up, and it shouts when somebody comes. The two have never discussed it.', for: [ID],
    channels: { slate: { kind: 'cloth', color: '#7f93a4' }, black: { kind: 'cloth', color: '#23242b' }, white: { kind: 'cloth', color: '#f7f2e6' }, buff: { kind: 'cloth', color: '#e8b878' }, shank: { kind: 'leather', color: '#6d7f9a' }, eye: { kind: 'eye', color: '#15110f' }, shine: { kind: 'glow', color: '#ffffff' } },
    build(k) {
      const S = rep(k), sc = 0.105, v = lerp(S.sOf.Fore, S.sOf.Body, 0.6), q = onSkin(k, v, 14), m = frame(q.p, [0.05, 1, 0], [0.55, 0, 0.85], sc), s = q.skin, at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m), egg = (ch: string, c: V3, r: V3, tip: number, warp?: (p: Vector3) => void) => { const e = m.clone().multiply(new Matrix4().makeTranslation(...c)).multiply(new Matrix4().makeRotationX(tip * D)).scale(new Vector3(...r)); ball(k.sink(ch), e, s, { rows: 12, cols: k.n(16), warp }); };
      const lift = 0.2 * k.b('scutes');
      // a plump body with its tail up, buff below, slate above, a black breast band and cap, a white stripe over the eye
      egg('buff', [0, 0.86 + lift, 0], [0.4, 0.4, 0.6], -14, (p) => { if (p.z < 0) p.y += p.z * 0.1; });
      egg('slate', [0, 0.94 + lift, -0.1], [0.41, 0.36, 0.62], -10, (p) => { if (p.y < 0) p.y *= 0.15; });
      egg('white', [0, 1.3 + lift, 0.42], [0.28, 0.27, 0.3], 0);
      egg('black', [0, 1.375 + lift, 0.39], [0.29, 0.23, 0.31], 8, (p) => { if (p.y < 0) p.y *= 0.05; });
      for (const x of [1, -1]) {
        k.cord('white', [at(x * 0.17, 1.4 + lift, 0.66), at(x * 0.285, 1.43 + lift, 0.45), at(x * 0.2, 1.43 + lift, 0.18), at(x * 0.05, 1.38 + lift, 0.09)], [0.02 * sc, 0.045 * sc], s, { cols: 6 });
        k.cord('black', [at(x * 0.12, 1.28 + lift, 0.7), at(x * 0.27, 1.3 + lift, 0.5), at(x * 0.26, 1.2 + lift, 0.3), at(x * 0.1, 1.0 + lift, 0.16)], [0.03 * sc, 0.05 * sc], s, { cols: 6 });
        k.bead('eye', at(x * 0.262, 1.33 + lift, 0.52), 0.052 * sc, s, { rows: 6, cols: 9 });
        k.bead('shine', at(x * 0.3, 1.352 + lift, 0.545), 0.016 * sc, s, { rows: 4, cols: 6 });
        // the wing folded: three rows of feathers
        for (let i = 0; i < 9; i++) { const r = Math.floor(i / 3), c = i % 3; k.lock(at(x * (0.37 - 0.05 * r), 1.02 + lift - 0.1 * c + 0.03 * r, 0.24 - 0.26 * r), dir(-x * 0.1, -0.12 - 0.1 * c + 0.12 * r, -1), { len: (0.5 + 0.06 * r) * sc, wide: 0.1 * sc, thick: 0.3, belly: 0.6, flat: dir(0, 1, 0), skin: s, sink: r === 2 ? 'black' : c === 2 ? 'white' : 'slate' }); }
        // on one leg it scratches; no: both feet on the plates, one a little ahead
        const f = x > 0 ? 0.14 : -0.04, toe = (a: number, b: number) => { const p = at(x * 0.15, 0, f), g = onSkin(k, v, 14).n; void g; return [p.clone().addScaledVector(q.n, lift * 0.55 * sc), at(x * 0.15 + a * 0.5, 0, f + b * 0.5).addScaledVector(q.n, (lift * 0.55 + 0.03) * sc), at(x * 0.15 + a, 0, f + b).addScaledVector(q.n, lift * 0.45 * sc)]; };
        k.cord('shank', [at(x * 0.14, 0.62 + lift, 0.02), at(x * 0.155, 0.36 + lift, f - 0.09), at(x * 0.15, 0.0, f).addScaledVector(q.n, lift * 0.5 * sc)], 0.032 * sc, s, { cols: 6 });
        for (const [a, b] of [[-0.09, 0.17], [0.0, 0.2], [0.1, 0.16], [0, -0.1]]) k.cord('shank', toe(a, b), 0.024 * sc, s, { cols: 5 });
      }
      sweep(k.sink('black'), Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return at(Math.cos(a) * 0.33, 1.02 + lift + Math.sin(a) * 0.2, 0.36 - Math.sin(a) * 0.22); }), () => [0.035 * sc, 0.055 * sc], s, { closed: true, cols: 6 });
      for (const [i, ch] of [[-1, 'white'], [1, 'white'], [-0.5, 'slate'], [0.5, 'slate'], [0, 'black']] as [number, string][]) k.lock(at(i * 0.09, 0.92 + lift, -0.5), dir(i * 0.12, 0.2, -1), { len: 0.46 * sc, wide: 0.085 * sc, thick: 0.25, belly: 0.7, flat: dir(1, 0, 0), skin: s, sink: ch });
      k.spike('black', [at(0, 1.29 + lift, 0.66), at(0, 1.27 + lift, 0.82), at(0, 1.23 + lift, 0.95)], 0.058 * sc, s, { cols: 7, steps: 5 });
    },
  },
  {
    id: 'crocodile-saddle', label: 'Saddle and rope bridle', slot: 'back', about: 'For short trips across the river. The rider keeps the fish at the end of the rope.', for: [ID],
    channels: { blanket: { kind: 'stripe', color: '#c2703a' }, hem: { kind: 'cloth', color: '#2f5a66' }, leather: { kind: 'leather', color: '#6e3f22' }, seat: { kind: 'leather', color: '#9a5e31' }, metal: { kind: 'metal', color: '#cfae62' }, rope: { kind: 'braid', color: '#d8c08c' }, fish: { kind: 'metal', color: '#9fb6bd' } },
    build(k) {
      const S = rep(k), mid = S.sOf.Body, W = S.thick(mid), T = W * 0.045, sad = (s: number, r: number, off = 0) => onSkin(k, s, r, off), sit = mid - W * 0.1;
      const g = rug(k, 'blanket', mid - W * 1.35, mid + W * 1.15, 74, { off: W * 0.03, thick: T, hem: 'hem' });
      void g;
      // the seat: its own shell over the blanket, high before and behind, with flaps
      const seat = (f: number, e: number): Edge => { const q = sad(sit + lerp(-0.8, 0.8, f) * W, e * 56, 0), hollow = 0.1 + 0.42 * Math.pow(Math.abs(f * 2 - 1), 2.6) * (1 - Math.pow(Math.abs(e), 1.5)); return { ...q, p: q.p.addScaledVector(q.n, W * (0.09 + hollow * (1 - 0.8 * e * e))) }; }, R = 14, C = 18, P = new Float32Array((R + 1) * (C + 1) * 3), G = new Float32Array(P.length), sk: Skin[] = [], edge: Edge[] = [];
      for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { const wd = 1 - 0.25 * Math.pow(Math.abs((i / R) * 2 - 1), 2), q = seat(i / R, ((j / C) * 2 - 1) * wd), o = (i * (C + 1) + j) * 3; P.set([q.p.x, q.p.y, q.p.z], o); G.set([q.n.x, q.n.y, q.n.z], o); sk.push(q.skin); if (i === 0) edge.push(q); }
      addGrid(k.sink('seat'), R + 1, C + 1, P, (i, j) => sk[i * (C + 1) + j], { hint: G });
      const at = (i: number, j: number): Edge => ({ ...edge[0], p: new Vector3(P[(i * (C + 1) + j) * 3], P[(i * (C + 1) + j) * 3 + 1], P[(i * (C + 1) + j) * 3 + 2]), n: new Vector3(G[(i * (C + 1) + j) * 3], G[(i * (C + 1) + j) * 3 + 1], G[(i * (C + 1) + j) * 3 + 2]), skin: sk[i * (C + 1) + j] }), rim = [...Array.from({ length: C }, (_, j) => at(0, j)), ...Array.from({ length: R }, (_, i) => at(i, C)), ...Array.from({ length: C }, (_, j) => at(R, C - j)), ...Array.from({ length: R }, (_, i) => at(R - i, 0))];
      sweep(k.sink('leather'), rim.map((q) => q.p.clone().addScaledVector(q.n, -T * 0.6)), [T * 1.2, T * 1.2][0], (_p, f) => rim[Math.round(f * rim.length) % rim.length].skin, { closed: true, cols: 7 });
      { const a = at(1, C / 2), b = k.on('Body'); k.cord('leather', [a.p.clone().addScaledVector(a.n, -T), a.p.clone().addScaledVector(a.n, W * 0.14), a.p.clone().addScaledVector(a.n, W * 0.24).add(new Vector3(0, 0, W * 0.05))], W * 0.075, b); k.bead('metal', a.p.clone().addScaledVector(a.n, W * 0.28).add(new Vector3(0, 0, W * 0.06)), [W * 0.12, W * 0.06, W * 0.12], b, { rows: 6, cols: 12 }); }
      // two girths, stirrups on straps
      for (const d of [-0.55, 0.6]) { const s0 = mid + d * W, b = band(k, 'leather', s0, { wide: W * 0.16, thick: T, off: W * 0.03 + T * 1.1 }), q = b[Math.round(b.length * 0.29)]; buckle(k, 'metal', q, W * 0.2, new Vector3(0, 1, 0), k.trunkAt(q.p)); }
      for (const s of [1, -1]) { const l = line(k, [[mid - W * 0.12, 46 * s], [mid - W * 0.16, 80 * s], [mid - W * 0.18, 106 * s]], W * 0.03 + T * 1.6, 9); belt(k, 'leather', l, W * 0.1, T * 0.6); const e = l[l.length - 1], m = frame(e.p.clone().add(new Vector3(0, -W * 0.14, 0)).addScaledVector(e.n, T), [0, 0, 1], [0, 1, 0]); loop(k, 'metal', m, W * 0.13, W * 0.022, e.skin, 16); k.cord('metal', [new Vector3(-W * 0.13, 0, -W * 0.07).applyMatrix4(m), new Vector3(0, 0, -W * 0.09).applyMatrix4(m), new Vector3(W * 0.13, 0, -W * 0.07).applyMatrix4(m)], [W * 0.018, W * 0.05], e.skin); }
      // a rope round the snout with a knot, one behind the skull, reins along the neck to the horn
      const { H, h, s, z, P: prof } = headed(k), v = z(0.235), w = wide(prof.top, v), ring = k.ring(h(0, w.y, v), [0, 0, 1], 22, 0.007 * H).map((q) => q.p).filter((p) => p.y > h(0, lipAt(k.traits, v) - 0.002, 0)[1]), rr = 0.0088 * H;
      k.cord('rope', [...ring.slice(Math.ceil(ring.length / 2)), ...ring.slice(0, Math.ceil(ring.length / 2))], rr, s, { cols: 7 });
      k.sides((g2, side) => { void side; const a = v3(h((w.w + 0.01) * g2, lipAt(k.traits, v) + 0.012, v)); k.bead('rope', a, rr * 1.9, s, { rows: 6, cols: 9 }); const cheek = k.flesh.onto(h(0.12 * g2, 0.005, 0.02)), up = line(k, [[0.03, 66 * g2], [S.neckEnd * 0.6, 54 * g2], [S.neckEnd + 0.06, 40 * g2], [mid - W * 0.75, 18 * g2]], rr * 1.3, 18); k.cord('rope', [a, a.clone().lerp(cheek.p, 0.5).add(new Vector3(0.012 * g2 * H, 0.004 * H, 0)), cheek.p.clone().addScaledVector(cheek.n, rr * 1.2)], rr, s, { cols: 7 }); k.cord('rope', [cheek.p.clone().addScaledVector(cheek.n, rr * 1.2), ...up.map((q) => q.p), at(1, C / 2).p.clone().addScaledVector(at(1, C / 2).n, W * 0.12).add(new Vector3(g2 * W * 0.07, 0, 0))], rr, (p) => k.skinAt(p), { cols: 7 }); });
      { const l = line(k, [[0.045, 96], [0.045, 40], [0.045, 0], [0.045, -40], [0.045, -96]], rr, 18); k.cord('rope', l.map((q) => q.p), rr, s, { cols: 7 }); }
      // the fare, hung on behind
      { const q = sad(mid + W * 0.86, 58, W * 0.14), m = frame(q.p, [0, -1, 0], q.d.clone().negate(), W * 0.52), a = (x: number, y: number, zz: number) => new Vector3(x, y, zz).applyMatrix4(m); k.cord('rope', [a(0, -0.55, 0), a(0.05, -0.25, 0), a(0, 0.05, 0)], W * 0.018, q.skin); sweep(k.sink('fish'), [0, 0.2, 0.5, 0.9, 1.25, 1.45].map((y) => a(0, y, 0)), (f) => { const r = f < 0.3 ? lerp(0.12, 0.3, f / 0.3) : lerp(0.3, 0.05, (f - 0.3) / 0.7); return [r * 0.45 * W * 0.52, r * W * 0.52]; }, q.skin, { cols: 10, caps: true, up: q.n }); for (const x of [1, -1]) k.lock(a(0, 1.38, 0), new Vector3(0, -1, 0).addScaledVector(q.d, x * 0.7), { len: W * 0.2, wide: W * 0.065, thick: 0.25, flat: q.d, skin: q.skin, sink: 'fish' }); }
    },
  },
  {
    id: 'crocodile-wellies', label: 'Rubber boots', slot: 'feet', about: 'It lives in a swamp and has had enough of wet feet.', for: [ID],
    channels: { rubber: { kind: 'rubber', color: '#e2a51f' }, sole: { kind: 'rubber', color: '#6b4a22' }, trim: { kind: 'rubber', color: '#f3d46a' } },
    build(k) {
      const feet = TOES(k.traits), F = k.b('feet');
      for (const w of ['arm', 'leg'] as const) k.sides((g, side) => {
        const [lo, an, ball2] = (w === 'arm' ? ['Forearm', 'Hand', 'Paw'] : ['Shin', 'Foot', 'Toe']).map((n) => v3(k.j(side + n))), bones = (w === 'arm' ? ['Forearm', 'Hand', 'Paw'] : ['Shin', 'Foot', 'Toe']).map((n) => side + n), up = lo.clone().sub(an), long = up.length(), u = up.clone().normalize(), top = an.clone().addScaledVector(u, long * 0.58), way = feet[w][w === 'arm' ? 2 : 1].way * D, ahead = new Vector3(Math.sin(way) * g, 0, Math.cos(way)), L = Math.max(...feet[w].map((q) => q.long)) + 0.034 * F, half = (w === 'arm' ? 0.056 : 0.058) * F, r = (w === 'arm' ? 0.037 : 0.045) * Math.sqrt(k.b('legs')), foot = k.on(bones[2]), back = Math.max(0, ball2.clone().sub(an).dot(ahead)) + r * 0.95, len = (L + 0.012 + back) / 2, mid = ball2.clone().addScaledVector(ahead, (L + 0.012 - back) / 2);
        const sk = k.chain(bones);
        // the shaft, open at the top, turned over there
        const c = curve([top, an.clone().addScaledVector(u, long * 0.2), an.clone().lerp(ball2, 0.12).setY(half * 0.55)]);
        sweep(k.sink('rubber'), Array.from({ length: 13 }, (_, i) => c(i / 12)), (f) => r * lerp(1.06, 0.96, Math.sin(f * 3)), sk, { cols: k.n(16) });
        loop(k, 'trim', frame(top, u, ahead), r * 1.05, r * 0.13, k.on(bones[0]), 18);
        sweep(k.sink('sole'), Array.from({ length: 13 }, (_, i) => c(0.02 + (i / 12) * 0.9)), (f) => r * lerp(0.98, 0.88, Math.sin(f * 3)), sk, { cols: 12, flip: true } as never);
        // the foot: wide in front, for the toes it has
        const m = frame(mid.clone().setY(0), [0, 1, 0], ahead);
        const out = (a: number, f: number, y: number) => { const x = Math.cos(a), zz = Math.sin(a), q = 1 / Math.pow(Math.abs(x) ** 2.5 + Math.abs(zz) ** 2.5, 1 / 2.5); return new Vector3(x * q * half * f * lerp(0.74, 1.08, smoothstep(-0.7, 0.4, zz)), y * lerp(1.45, 1, smoothstep(-0.9, 0.5, zz * q * f)), zz * q * len * f).applyMatrix4(m); };
        const rows: [number, number][] = [[0.98, 0.012], [1.02, 0.022], [1.0, 0.034], [0.88, 0.047], [0.62, 0.058], [0.3, 0.064], [0.01, 0.066]], n = k.n(24), P = new Float32Array(rows.length * n * 3), G = new Float32Array(P.length), c0 = mid.clone();
        rows.forEach(([f, y], i) => { for (let j = 0; j < n; j++) { const q = out((j / n) * Math.PI * 2, f, y * F * (w === 'arm' ? 0.95 : 1.05)), o = (i * n + j) * 3; P.set([q.x, q.y, q.z], o); G.set([q.x - c0.x, i > 2 ? 0.05 : 0.005, q.z - c0.z], o); } });
        addGrid(k.sink('rubber'), rows.length, n, P, () => foot, { closed: true, hint: G });
        for (const [y0, y1, f] of [[0.001, 0.015, 1.05]]) { const Q = new Float32Array(4 * n * 3), K = new Float32Array(Q.length); ([[0.01, y0], [f, y0], [f, y1], [0.96, y1 + 0.001]] as [number, number][]).forEach(([a, y], i) => { for (let j = 0; j < n; j++) { const q = out((j / n) * Math.PI * 2, a, y), o = (i * n + j) * 3; Q.set([q.x, q.y, q.z], o); K.set([(q.x - c0.x) * (i ? 1 : 0), i < 1 ? -1 : i > 2 ? 0.01 : 0.0001, (q.z - c0.z) * (i ? 1 : 0)], o); } }); addGrid(k.sink('sole'), 4, n, Q, () => foot, { closed: true, hint: K }); }
        sweep(k.sink('trim'), Array.from({ length: 24 }, (_, i) => out((i / 24) * Math.PI * 2, 1.03, 0.021 * F)), 0.0032 * F, foot, { closed: true, cols: 6 });
      });
    },
  },
  {
    id: 'crocodile-floats', label: 'Rope with floats', slot: 'tail', about: 'It went through a net once. The net has not been seen since, apart from this.', for: [ID, 'lizard'],
    channels: { rope: { kind: 'braid', color: '#cdb27c' }, red: { kind: 'plastic', color: '#d6452f' }, white: { kind: 'plastic', color: '#f4efe2' }, blue: { kind: 'plastic', color: '#2f7f97' }, bell: { kind: 'metal', color: '#d9ab45' }, dark: { kind: 'plastic', color: '#1c1815' } },
    build(k) {
      const S = rep(k), v = lerp(S.tailAt, S.long, 0.3), W = S.thick(v), r = W * 0.075, turns = 3.3, n = Math.round(26 * turns), step = W * 0.36;
      const at = (i: number): Edge => { const f = i / 26, s0 = v + step * f + W * 0.05 * Math.sin(f * 11), q = S.on(s0, f * 360, 0), e = k.flesh.hit(S.place(s0).p, q.n, W * 3) ?? q.p; return { p: e.addScaledVector(q.n, r * 0.8), n: q.n, d: S.place(s0).d, skin: k.skinAt(q.p) }; }, all = Array.from({ length: n + 1 }, (_, i) => at(i));
      k.press(all.map((q) => q.p), W * 0.3);
      sweep(k.sink('rope'), all.map((q) => q.p), r, (_p, f) => all[Math.round(f * n)].skin, { cols: 7, caps: true });
      // cork and paint
      const float = (i: number, a: string, b: string) => { const q = all[i], c = q.p.clone().addScaledVector(q.n, W * 0.25), t = all[i + 1].p.clone().sub(all[i - 1].p).normalize(), m = frame(c, t, q.n, W); lathed(k, a, [[0.001, -0.34], [0.12, -0.34], [0.2, -0.27], [0.24, -0.14], [0.25, 0]], m, q.skin, 14); lathed(k, b, [[0.25, 0], [0.24, 0.14], [0.2, 0.27], [0.12, 0.34], [0.001, 0.34]], m, q.skin, 14); loop(k, b, m, W * 0.252, W * 0.028, q.skin, 14); k.cord('rope', [c.clone().addScaledVector(t, -W * 0.44), c.clone().addScaledVector(t, -W * 0.3)], r * 0.8, q.skin); k.cord('rope', [c.clone().addScaledVector(t, W * 0.3), c.clone().addScaledVector(t, W * 0.44)], r * 0.8, q.skin); };
      float(6, 'red', 'white');
      float(33, 'blue', 'white');
      float(47, 'red', 'white');
      float(72, 'blue', 'white');
      { const q = all[n], c = q.p.clone().addScaledVector(q.n, W * 0.12), m = frame(c.clone().add(new Vector3(0, -W * 0.5, 0)).addScaledVector(q.n, W * 0.14), [0, 1, 0], q.d, W * 0.27); k.cord('rope', [q.p, c.clone().addScaledVector(q.n, W * 0.1), c.clone().add(new Vector3(0, -W * 0.18, 0)).addScaledVector(q.n, W * 0.13)], r * 0.8, q.skin); lathed(k, 'bell', [[0.92, 0], [1.08, 0.02], [1.04, 0.14], [0.86, 0.42], [0.76, 0.86], [0.6, 1.12], [0.3, 1.24], [0.001, 1.26]], m, q.skin, 16); k.bead('dark', c.clone().add(new Vector3(0, -W * 0.52, 0)).addScaledVector(q.n, W * 0.14), W * 0.075, q.skin, { rows: 5, cols: 8 }); }
    },
  },
];

const GAITS_OWN: Record<string, Partial<Gait>> = {
  walk: { time: 1.9, stride: 2.1, down: 0.68, beats: { HL: 0, FR: 0.08, HR: 0.5, FL: 0.58 }, lift: [0.36, 0.3], flex: [20, 10], curl: 24, tip: 7, carry: 0.05, bob: { much: 0.025, times: 2, at: 0.15 }, sway: 0.05, roll: 2, bend: 0, nod: { much: 1, times: 2, at: 0.1 } },
  trot: { time: 1.15, stride: 2.6, down: 0.55, beats: { HL: 0, FR: 0.04, HR: 0.5, FL: 0.54 }, lift: [0.42, 0.36], flex: [24, 12], curl: 30, tip: 8, carry: 0.28, bob: { much: 0.05, times: 2, at: 0.3 }, sway: 0.03, roll: 2, bend: 0, nod: { much: 1.5, times: 2, at: 0.1 } },
  gallop: { time: 0.78, stride: 3.6, down: 0.44, beats: { HL: 0, FR: 0.03, HR: 0.5, FL: 0.53 }, lift: [0.5, 0.42], flex: [30, 14], curl: 36, tip: 8, carry: 0.12, bob: { much: 0.07, times: 2, at: 0.4 }, pitch: { much: 0, at: 0 }, arch: { much: 0, at: 0 }, sway: 0.04, roll: 3, bend: 0, nod: { much: 1.5, times: 2, at: 0.1 } },
  canter: { time: 0.74, stride: 3.5, down: 0.3, beats: { HL: 0, HR: 0.06, FL: 0.46, FR: 0.53 }, lift: [0.7, 0.62], ahead: [0.1, 0.2], flex: [30, 14], curl: 40, tip: 9, carry: 0.3, bob: { much: 0.18, times: 1, at: 0.36 }, pitch: { much: 7, at: 0.16 }, arch: { much: 24, at: 0.92 }, roll: 1, bend: 0, nod: { much: 3, times: 1, at: 0.6 } },
  slink: { time: 1.15, stride: 2.2, down: 0.58, beats: { HL: 0, FR: 0.08, HR: 0.5, FL: 0.58 }, lift: [0.26, 0.22], flex: [18, 10], curl: 20, tip: 6, carry: -0.14, bob: { much: 0.01, times: 2, at: 0.15 }, sway: 0.05, roll: 2, bend: 0, nod: { much: 0, times: 2, at: 0 } },
  stalk: { time: 3, stride: 1.5, down: 0.76, beats: { HL: 0, FR: 0.12, HR: 0.5, FL: 0.62 }, lift: [0.24, 0.2], flex: [14, 8], curl: 16, tip: 5, carry: -0.16, bob: { much: 0, times: 2, at: 0 }, sway: 0.05, roll: 2, bend: 0, nod: { much: 0, times: 2, at: 0 } },
};
const nap = (t: number): number => 0.35 + 0.65 * blinks(t, 1.6, 4.2, 6.1);
const CLIPS: Record<string, AnimalClip | null> = {
  // its voice: head and tail out of the water, a deep breath, and a growl so low that its back trembles
  Call: clip('Bellow', 'voice', 3.4, false, (p, t, _u, a) => {
    ease(p, a);
    const k = hold(t, 0.1, 0.9, 2.5, 3.3), g = hold(t, 0.95, 1.2, 2.3, 2.7), buzz = Math.sin(t * 95);
    p.y += 0.16 * k;
    p.up += 5 * k;
    p.spine({ arch: -13 * k });
    p.neck({ up: 20 * k }).head({ up: 17 * k + 0.5 * g * buzz });
    p.jaw(9 * hold(t, 0.2, 0.5, 0.75, 0.95) + 13 * g + 1.4 * g * buzz);
    p.x += 0.007 * g * buzz;
    p.scales.set('Neck1', [1 + 0.1 * g, 1 + 0.12 * g, 1]);
    p.scales.set('Neck2', [1 / (1 + 0.1 * g), 1 / (1 + 0.12 * g), 1]);
    p.tail({ up: 6 * k, curl: 46 * k, wave: 1.2 * g, at: t * 3 });
    p.blink(0.75 * g);
  }, { marks: { call: 1 } }),
  // Food is thrown back into the throat, for a tongue that is grown fast can not push it.
  Eat: clip('Snatch, toss and gulp', 'eat', 4.6, true, (p, t, _u, a) => {
    ease(p, a);
    const down = 1 - ramp(t, 1.05, 1.5) + ramp(t, 3.7, 4.5), up = hold(t, 1.1, 1.65, 3.1, 3.8), toss = hold(t, 1.75, 1.95, 2, 2.2) + hold(t, 2.35, 2.52, 2.58, 2.8);
    if (down > 0) p.muzzle = { k: Math.min(1, down), y: 0.03, pitch: -(a.manner.graze ?? 20) };
    p.y += 0.12 * up;
    p.up += 6 * up;
    p.neck({ up: 22 * up + 6 * toss, left: 5 * hold(t, 0.25, 0.5, 0.75, 1) }).head({ up: 16 * up + 9 * toss, tilt: 13 * hold(t, 0.2, 0.45, 0.8, 1.05) });
    p.jaw(17 * hold(t, 0.05, 0.3, 0.4, 0.5) + 14 * hold(t, 0.5, 0.65, 0.75, 0.86) + 5 * hold(t, 0.9, 1.1, 3, 3.2) + 24 * toss);
    p.blink(0.6 * toss + 0.8 * hold(t, 2.9, 3, 3.2, 3.4));
    p.tail({ wave: 4, at: t / 4.6 * 2, turns: 0.6 });
  }, { marks: { bite: 0.5, swallow: 2.9 } }),
  Bask: clip('Bask with its jaws open', 'tricks', 8, true, (p, t, u, a) => {
    ease(p, a);
    flop(p, a, 1, 0.8);
    p.breathe(u * 2, 1.5);
    bow(p, 9, 30 + 3 * wave(u));
    p.jaw(33 + 1.5 * wave(u * 2) - 8 * hold(t, 4.8, 5.1, 5.2, 5.6));
    p.neck({ left: 5 });
    p.shift('HR', { ahead: -0.3, out: 0.15 });
    p.blink(nap(t));
  }),
  Snap: clip('Clap its jaws', 'fight', 1.1, false, (p, t, _u, a) => {
    ease(p, a);
    const o = hold(t, 0.05, 0.36, 0.4, 0.46), s = hold(t, 0.36, 0.44, 0.5, 0.8), after = Math.exp(-7 * Math.max(0, t - 0.45)) * (t > 0.45 ? 1 : 0);
    p.neck({ up: 13 * o + 2 * after * wave((t - 0.45) * 7), left: 10 * o - 6 * s }).head({ up: 9 * o - 5 * s, tilt: 10 * o - 12 * s });
    p.jaw(58 * o);
    p.z += 0.16 * s - 0.12 * o;
    bow(p, 8 * o - 4 * s, 18 * o - 12 * s);
    p.blink(0.8 * hold(t, 0.4, 0.44, 0.52, 0.7));
  }, { marks: { bite: 0.45 } }),
  TailSlap: clip('Strike with its tail', 'fight', 1.5, false, (p, t, _u, a) => {
    ease(p, a);
    const w = hold(t, 0, 0.4, 0.44, 0.62), s = hold(t, 0.44, 0.66, 0.78, 1.4);
    p.y += 0.12 * (w + s);
    bow(p, 26 * w - 30 * s, 85 * w);
    const tail = p.skel.roles.tail, bend = keys(t, [[0, 0], [0.42, 1], [0.7, -1.15], [0.85, -0.95], [1.4, 0]]), late = keys(t, [[0.06, 0], [0.5, 1], [0.78, -1.2], [0.95, -0.9], [1.45, 0]]);
    tail.forEach((b, i) => p.turn(b, 0, -(i / tail.length < 0.4 ? bend : late) * 11 + 85 * w / tail.length));
    p.neck({ left: 14 * w - 14 * s }).head({ left: 10 * w - 12 * s, tilt: 5 * s });
    p.jaw(14 * s);
  }, { marks: { hit: 0.68 } }),
  // legs under it for once, its belly well off the ground: how it goes when it has somewhere to be
  HighWalk: clip('Walk high', 'move', 'walk', true, (p, _t, u, a) => {
    ease(p, a, 1);
    stride(p, a.gaits.walk, u, { much: 0.9 });
    p.y += 0.24;
    p.up += 1.5;
    p.shift('F', { out: -0.24 }).shift('H', { out: -0.26 });
    wind(p, u, { girdle: 11, mid: 5, tail: 30, turns: 0.7, head: 0.2 });
    p.neck({ up: 5 });
    p.level(0.7);
  }),
  CarryYoung: clip('Carry its young', 'tricks', 'walk', true, (p, _t, u, a) => {
    ease(p, a, 0.6);
    stride(p, a.gaits.walk, u, { much: 0.7 });
    p.y += 0.12;
    wind(p, u, { girdle: 10, mid: 4, tail: 22, turns: 0.7, head: -0.1 });
    p.neck({ up: 12 }).head({ up: -5, tilt: 3 * wave(u) });
    p.level(0.4);
    p.jaw(21 + 1.5 * wave(u * 2));
    p.look(0, -14);
    p.blink(0.32);
  }),
  // ---- in the water -------------------------------------------------------------------------------------------------------------------------------
  SlideIntoWater: clip('Slide into the water', 'water', 2.6, false, (p, t, _u, a) => {
    ease(p, a);
    p.through = true;
    const k = ramp(t, 0.65, 1.9), dip = hold(t, 0.35, 0.95, 1.3, 2.1), low = hold(t, 0, 0.35, 0.7, 1.2);
    p.y -= 0.42 * low;
    p.z += -0.15 * hold(t, 0, 0.3, 0.4, 0.7) + 1.6 * hold(t, 0.4, 1.1, 1.5, 2.6);
    afloat(p, a, 5, -0.35 * a.L * hold(t, 0.9, 1.4, 1.5, 2.3), k);
    p.up -= 13 * dip;
    p.head({ up: 9 * dip });
    p.shift('F', { out: 0.12 * low * (1 - k) }).shift('H', { out: 0.15 * low * (1 - k) });
    trail(p, a, k, { down: 0.34, back: 0.8 });
    wind(p, t * 0.9, { girdle: 6 * k, mid: 3 * k, tail: 30 * hold(t, 0.4, 1, 1.6, 2.6), turns: 0.8, head: 0 });
  }, { into: 'Float' }),
  Float: clip('Float, only its eyes out', 'water', 7, true, (p, t, u, a) => {
    afloat(p, a, 5, -0.012 * a.L * wave(u * 2));
    p.roll += 1.6 * wave(u);
    trail(p, a, 1, { down: 0.34 + 0.03 * wave(u), back: 0.8 });
    p.tail({ wave: 4, at: u * 2, turns: 0.7 });
    p.head({ left: 8 * hold(t, 3, 3.8, 5, 6) });
    p.look(16 * hold(t, 2.4, 2.6, 5, 5.3));
    p.blink(blinks(t, 1.2, 5.6));
  }),
  Dive: clip('Sink without a sound', 'water', 3, false, (p, t, _u, a) => {
    const k = ramp(t, 0.2, 2.6);
    afloat(p, a, 5 - 3 * k, -2.4 * a.L * k);
    trail(p, a, 1, { down: 0.34 - 0.2 * k, back: 0.8 });
    p.tail({ wave: 5, at: t * 0.4, turns: 0.7 });
    p.blink(blinks(t, 0.4) + 0.4 * k);
  }),
  DeathRoll: clip('Roll with its prey', 'water', 1.5, true, (p, _t, u, a) => {
    p.through = true;
    afloat(p, a, 0, -0.75 * a.L);
    p.roll += 360 * (u + 0.05 * wave(u));
    p.jaw(13 + 2 * wave(u * 3));
    p.blink(1);
    p.neck({ tilt: -10, up: 3 * wave(u) }).tail({ left: 14 * Math.cos(6.283 * u), up: 14 * Math.sin(6.283 * u), wave: 7, at: u * 2, turns: 0.5 });
    trail(p, a, 1, { out: 0.1, down: 0.1 });
  }),
  // up out of the water as high as its tail can drive it, jaws first
  LeapOut: clip('Shoot up out of the water', 'water', 2.4, false, (p, t, _u, a) => {
    p.through = true;
    const c = hold(t, 0, 0.45, 0.5, 0.8), rise = keys(t, [[0.45, 0], [0.65, 0.16], [1, 0.86], [1.2, 1.02], [1.4, 0.92], [1.8, 0.1], [2, -0.14], [2.4, 0]]), tip = hold(t, 0.5, 0.95, 1.25, 1.95);
    afloat(p, a, 5, -0.6 * a.L * c);
    p.up += 58 * tip - 6 * c;
    p.y += 2.1 * rise;
    p.z += -0.6 * tip;
    p.neck({ up: -6 * tip }).head({ up: 4 * tip });
    p.jaw(48 * hold(t, 0.65, 0.98, 1.1, 1.18) + 4 * hold(t, 1.18, 1.3, 1.6, 2));
    trail(p, a, 1, { out: 0.35, down: 0.2 });
    wind(p, t * 2.2, { girdle: 5 * tip, mid: 3 * tip, tail: 10 + 34 * hold(t, 0.4, 0.6, 1, 1.4), turns: 0.9, head: 0 });
    p.blink(0.7 * hold(t, 1.08, 1.16, 1.6, 2));
  }, { marks: { bite: 1.17 } }),
};

registerSpecies({
  id: ID, label: 'Crocodile', about: 'A long low hunter in armour, all teeth and patience.', group: 'jungle', plan: 'quadruped', scale: 1.7,
  sliders: {
    head: { label: 'Head', min: 0.8, max: 1.4 }, snout: { label: 'Snout', min: 0.6, max: 1.6 }, jaw: { label: 'Jaws', min: 0.7, max: 1.4 }, eyes: { label: 'Eyes', min: 0.7, max: 1.6 }, teeth: { label: 'Teeth', min: 0.4, max: 1.6 }, neck: { label: 'Neck', min: 0.8, max: 1.4 }, trunk: { label: 'Body', min: 0.75, max: 1.3 }, girth: { label: 'Girth', min: 0.75, max: 1.35 }, legs: { label: 'Legs', min: 0.75, max: 1.4 }, feet: { label: 'Feet', min: 0.8, max: 1.4 }, tail: { label: 'Tail', min: 0.6, max: 1.3 }, tailthick: { label: 'Tail thickness', min: 0.75, max: 1.3 }, scutes: { label: 'Plates', min: 0.3, max: 1.8 }, crest: { label: 'Tail crest', min: 0.3, max: 1.6 },
  },
  options: { snout: { label: 'Snout', values: ['usual', 'broad', 'needle', 'knob'] }, bite: { label: 'Bite', values: ['crossed', 'over'] }, brow: { label: 'Over its eyes', values: ['ridge', 'bridge', 'horns'] } },
  patterns: ['banded', 'plain', 'blotched', 'mossy', 'ringed'],
  colors: { coat: '#8b8452', shade: '#5e6038', light: '#c9b872', dark: '#3a3a26', belly: '#ecdfae', plates: '#6f7044', moss: '#7fa03a', mouth: '#efb29a', throat: '#a8543f', tongue: '#dc9080', eyes: '#e0ac2e' },
  channels: { tongue: { kind: 'skin', color: 'tongue' }, claw: { kind: 'leather', color: '#3b352c' } },
  breeds: {
    nile: { label: 'Nile crocodile', about: 'Lies on the sand bank with its mouth open and is not asleep.' },
    saltwater: { label: 'Saltwater crocodile', about: 'The heaviest of them, in river mouths and out at sea.', size: 1.25, body: { head: 1.1, jaw: 1.24, girth: 1.14, tailthick: 1.12, scutes: 0.8, crest: 1.25, teeth: 1.15 }, pattern: 'blotched', colors: { coat: '#7d8266', shade: '#535b47', light: '#bfb98c', dark: '#30352a', belly: '#efe6c4', plates: '#646b54', eyes: '#c9b04a' } },
    alligator: { label: 'Alligator', about: 'Black, broad in the snout, and it hides its lower teeth.', size: 0.92, body: { snout: 0.94, legs: 1.08, scutes: 1.2, tailthick: 1.08, teeth: 0.75 }, options: { snout: 'broad', bite: 'over' }, pattern: 'plain', colors: { coat: '#565a4a', shade: '#383d36', light: '#a9a283', dark: '#262a26', belly: '#ece4c6', plates: '#3f453d', mouth: '#eebfa8', eyes: '#c2a545' } },
    gharial: { label: 'Gharial', about: 'A needle full of small teeth, to snatch at fish, with a knob on its end.', size: 1.1, body: { head: 0.98, snout: 1.5, legs: 0.86, trunk: 1.08, teeth: 0.55, scutes: 0.65, neck: 1.12, crest: 1.1, eyes: 1.12, girth: 0.92 }, options: { snout: 'needle' }, colors: { coat: '#96925c', shade: '#6d7046', light: '#d2c98e', dark: '#4a4b32', belly: '#f3ebc8', plates: '#7f8052', mouth: '#eeb9a4', eyes: '#b8b85a' } },
    caiman: { label: 'Caiman', about: 'Small, with a bridge of bone between its eyes like a pair of glasses.', size: 0.5, body: { head: 1.12, snout: 0.76, eyes: 1.3, scutes: 1.15, trunk: 0.92, legs: 1.1, teeth: 0.9 }, options: { snout: 'broad', brow: 'bridge' }, pattern: 'blotched', colors: { coat: '#93804a', shade: '#665c36', light: '#cdb878', dark: '#40351f', belly: '#efe2b4', plates: '#75673c', eyes: '#d9b23a' } },
    albino: { label: 'White alligator', about: 'Born without colour. It keeps to the shade.', size: 0.88, body: { snout: 0.94, legs: 1.05, scutes: 1.05, teeth: 0.75 }, options: { snout: 'broad', bite: 'over' }, pattern: 'plain', colors: { coat: '#f1e8d4', shade: '#ddcdb4', light: '#fbf5e8', dark: '#cdb49c', belly: '#fff6e6', plates: '#e6d6bf', mouth: '#f6b9ae', throat: '#cf7a72', tongue: '#ee9a94', eyes: '#d8546a' } },
    hatchling: { label: 'Hatchling', about: 'As long as a hand, all eyes, and already cross.', size: 0.13, body: { head: 1.36, snout: 0.66, jaw: 0.86, eyes: 1.36, teeth: 0.5, neck: 0.9, trunk: 0.84, girth: 1.05, legs: 1.15, feet: 1.2, tail: 0.84, scutes: 0.55, crest: 0.6 }, pattern: 'ringed', colors: { coat: '#c2ab52', shade: '#9a8a40', light: '#e6d37e', dark: '#38331f', belly: '#f7ecbc', plates: '#8f8140', eyes: '#e8b832' } },
    ancient: { label: 'Ancient giant', about: 'As long as a bus. It had dinosaurs for dinner.', size: 2.1, body: { head: 1.16, snout: 1.22, jaw: 1.12, girth: 1.12, legs: 1.05, scutes: 1.7, crest: 1.5, teeth: 1.35, eyes: 0.8, tailthick: 1.12 }, options: { snout: 'knob', brow: 'horns' }, pattern: 'mossy', colors: { coat: '#7a6a4c', shade: '#534a37', light: '#b9a679', dark: '#352e22', belly: '#dccda0', plates: '#5e543e', moss: '#66803c', eyes: '#e2822c' } },
  },
  jawOpen: OPEN, lidShut: 90,
  manner: { graze: 20, tail: 0, bow: 0.34 },
  gaits: GAITS_OWN, clips: clipsOf(CLIPS),
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] + 0.02 ? 1.7 : 1),
  skeleton, flesh, paint, parts, fur: null, wear: WEAR,
});
