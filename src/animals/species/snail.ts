import { turned } from '../kit';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { box, lathe } from '../../core/prims';
import { clip } from '../clips/serpent';
import { keep, recall } from '../keep';
import type { Kit } from '../kit';
import { cells, edge, noise, RGB, Spot } from '../paint';
import { APose, hold, keys, ramp, ring, wave } from '../pose';
import { band, grow, Line, scarf, serpent, SerpentSkel, skelOf, trunk, where, Where } from '../serpents';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';

const D = Math.PI / 180;
const headOf = (t: Traits): number => t.body.head * (1 + 0.12 * t.toon);
/** From the neck to the end of the tail, and where along that the shell sits. */
const longOf = (t: Traits): number => 1.14 * t.body.long;
const SEAT = 0.56;
const bare = (t: Traits): boolean => t.options.shell === 'none';
/** Half its width: the neck round, the back broad, the tail running out to a point; the sole is a form of its own. */
function girth(t: Traits, f: number): [number, number, number] {
  const T = 0.078 * t.body.thick, end = 1 - 0.95 * Math.pow(smoothstep(0.52, 1, f), 1.1), hump = bare(t) ? 1.12 * smoothstep(0.1, 0.36, f) + 0.94 * smoothstep(0.36, 0.1, f) : 1;
  return [T * lerp(0.86, 1.08, smoothstep(0.05, 0.35, f)) * end * hump, T * lerp(0.9, 1, smoothstep(0.05, 0.4, f)) * end * hump, Math.max(0.012, 0.6 * T * end)];
}
/** Modelled with its fore part raised, as it carries it. */
const RISE = (long: number) => (s: number): [number, number] => [0, 46 * smoothstep(0, 0.09, s) * (1 - smoothstep(0.24, 0.42, s)) * Math.min(1, long)];
const STALK: V3 = [0.036, 0.046, 0.03];
const topOf = (t: Traits): V3 => [STALK[0] + 0.05, STALK[1] + 0.19 * t.body.stalks, STALK[2] + 0.03];

// ---- the shell ---------------------------------------------------------------------------------------------------------------------------------
interface Shell {
  /** Along its tube from the tip to the mouth: the middle, how wide, which way out from the axis, how far round (rounds). */
  p: Vector3[];
  r: number[];
  out: Vector3[];
  q: number[];
  axis: Vector3;
  middle: Vector3;
  R: number;
  /** How far it is over the ground: it comes down by that when nothing is left under it. */
  low: number;
}
/** Points to a round of it. */
const ROUND = 20;
/**
 * A tube wound round an axis, every round so many times as wide as the last. Seen from its right side it winds over the top, down in front and
 * back underneath; there, over the neck, it ends.
 */
function shellOf(t: Traits, s: SerpentSkel): Shell {
  const kind = t.options.shell, tall = kind === 'cone', flat = kind === 'flat', sp = t.body.spire, grow = tall ? clamp(1.3 + 0.55 * (1 - sp), 1.2, 1.75) : flat ? 1.55 : 1.92, turns = tall ? 5.6 - 2 * Math.max(0, 1 - sp) : flat ? 5.2 : 3.4;
  const R = (tall ? 0.112 + 0.05 * Math.max(0, 1 - sp) : flat ? 0.205 : 0.18) * t.body.shell, h = R * (tall ? 3.7 * sp : flat ? 0.05 : 0.8 * sp), axis = new Vector3(...((tall ? [-0.2, 0.5, -0.84] : flat ? [-1, 0.06, 0] : [-0.88, 0.4, -0.25]) as V3)).normalize();
  const up = new Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize(), ahead = new Vector3().crossVectors(up, axis);
  if (tall) { up.set(0, 0.86, 0.5).addScaledVector(axis, -(axis.y * 0.86 + axis.z * 0.5)).normalize(); ahead.crossVectors(up, axis); }
  const seat = s.place(s.long * SEAT), wide = s.wide(s.long * SEAT), tube = ((1 - 1 / grow) * Math.sqrt(1 + (h / R) ** 2) * 1.2) / (1 + 1 / grow), N = Math.round(turns * ROUND), o: Shell = { p: [], r: [], out: [], q: [], axis, middle: new Vector3(), R, low: 0 };
  for (let i = 0; i <= N; i++) {
    const q = (i - N) / ROUND, w = Math.pow(grow, q), a = q * TAU + (tall ? 2.75 : 2.35), out = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(ahead, Math.sin(a));
    o.q.push(q);
    o.out.push(out);
    o.r.push(R * w * (tall || flat ? Math.min(tube, 0.72) : 0.53));
    o.p.push(out.clone().multiplyScalar(R * w).addScaledVector(axis, h * (1 - w)));
  }
  // set down on the back: all but its mouth, which goes into it
  let low = 9, z0 = 9, z1 = -9;
  o.p.forEach((p, i) => { if (o.q[i] < -0.3) low = Math.min(low, p.y - o.r[i]); z0 = Math.min(z0, p.z - o.r[i]); z1 = Math.max(z1, p.z + o.r[i]); });
  const at = new Vector3((tall ? 0.045 : 0.05) * t.body.shell, seat.p.y + wide[1] * 0.75 - low, seat.p.z - (tall ? -0.04 : (z0 + z1) / 2 + 0.02));
  // (its mouth stays in the back: it must not look out under the belly)
  at.y += clamp(0.012 - Math.min(...o.p.map((p, i) => p.y + at.y - o.r[i])), 0, 0.03);
  for (const p of o.p) p.add(at);
  const fit = Math.min(1, (o.p[N].y - 0.03) / o.r[N]);
  for (let i = N - 5; i <= N; i++) o.r[i] *= lerp(1, fit, smoothstep(N - 6, N, i));
  o.low = Math.min(...o.p.map((p, i) => p.y - o.r[i]));
  o.middle.copy(at);
  return o;
}

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
function skeleton(t: Traits): SerpentSkel {
  const H = headOf(t), long = longOf(t);
  const s = serpent({
    long, joints: 12, girth: (f) => girth(t, f), rest: RISE(long), chin: 0.056 * H, neck: 3, tail: 3, root: SEAT, ribs: [0, 0.98], jaw: [0, -0.024 * H, 0.03 * H],
    style: { ease: { swing: 9, wave: 1.5, at: 0.05 }, glide: 5, dash: 7, rear: 0.5, carry: 0, show },
  });
  const h = s.j('Head'), at = (p: V3): V3 => [p[0] * H, h[1] + p[1] * H, h[2] + p[2] * H], top = topOf(t), mid: V3 = [lerp(STALK[0], top[0], 0.42), lerp(STALK[1], top[1], 0.5), lerp(STALK[2], top[2], 0.3)];
  s.pair('Stalk', 'Head', at(STALK)).pair('Stalk2', 'Stalk', at(mid));
  for (const b of ['Eye', 'Lid', 'Cap']) s.pair(b, 'Stalk2', at(top));
  s.pair('Feeler', 'Head', at([0.03, -0.018, 0.098]));
  const seat = s.place(long * SEAT);
  const y = seat.p.y + s.wide(long * SEAT)[1] * 0.6;
  s.bed = true;
  if (bare(t)) s.bone('Shell', 'Body', [0, y, seat.p.z]);
  else {
    // The shell hangs from a bone above it: the bigger that is, the lower hangs the shell, and so the root can rise into it while it sinks.
    const o = shellOf(t, s), last = o.p.length - 1, low = Math.max(0, o.low), hang = low + 0.1;
    s.bone('Free', 'Body', [0, y + hang, seat.p.z]).bone('Hang', 'Free', [0, y + hang, seat.p.z]).bone('Shell', 'Hang', [0, y, seat.p.z]);
    // (the root ends in the end of the tube, which lies over it)
    DROP.set(s, { y, hang, low, rise: o.p[last].y + 0.1 * o.r[last] - low - SMALL * seat.p.y });
  }
  s.roles.eye = 'Eye';
  s.roles.lid = 'Lid';
  return s;
}
/** How big its middle is when it is drawn in. Where its shell is joined, from how far above that hangs, how far it comes down, how far the root goes up. */
const SMALL = 0.12, DROP = new WeakMap<SerpentSkel, { y: number; hang: number; low: number; rise: number }>();
/** What a snail has beside its line: drawn in (`more.hide`, 0 to 1) all of it goes up into the shell, and that comes down to the ground. */
function show(p: APose, l: Line): void {
  const k = clamp(l.more.hide ?? 0, 0, 1.05), s = l.skel, m = s.mid;
  if (k <= 0) return;
  const fore = smoothstep(0.1, 0.8, k), aft = smoothstep(0.3, 1, k);
  if (!DROP.has(s)) {
    // without one it makes itself short and high
    grow(p, s.spine[m + 1], (([a, b]) => [b, b, a] as V3)([lerp(1, 0.62, fore), lerp(1, 0.86, fore)]));
    grow(p, s.spine[m - 1], (([a, b]) => [b, b, a] as V3)([lerp(1, 0.6, aft), lerp(1, 0.9, aft)]));
    s.ribs.forEach((r, i) => { if (r) grow(p, r, [1 + 0.12 * k, 1 + 0.5 * k * smoothstep(5, 0, Math.abs(i - m)), 1]); });
    return;
  }
  const a = lerp(1, 0.03, fore), b = lerp(1, 0.03, aft);
  grow(p, s.spine[m + 1], [a, a, a]);
  grow(p, s.spine[m - 1], [b, b, b]);
  const q = smoothstep(0.35, 1, k), d = DROP.get(s)!, e = lerp(1, SMALL, q), up = d.rise * q, h = (up + e * (d.y + d.hang) - d.y + d.low * q) / d.hang;
  for (const i of [m - 1, m, m + 1]) { const r = s.ribs[i]; if (r) grow(p, r, [lerp(1, 0.3, q), lerp(1, 0.3, q), lerp(1, 0.4, q)]); }
  p.y += up;
  grow(p, 'Body', [e, e, e]);
  // (what hangs there does not grow small with the middle)
  grow(p, 'Free', [1 / e, 1 / e, 1 / e]);
  grow(p, 'Hang', [h, h, h]);
  grow(p, 'Shell', [1 / h, 1 / h, 1 / h]);
}

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
const w0: Where = { s: 0, round: 0, far: 0, a: 0, b: 0 };
/** What the paint has to know of the body: its line, how big the head is, and where, and its shell if it has one. */
interface Seen { k: SerpentSkel; H: number; at: V3; shell?: Shell }
const shellOn = (t: Traits): Shell => recall<Seen>(t)!.shell!;
function flesh(k: Kit): void {
  const f = k.flesh, s = skelOf(k), t = k.traits, H = headOf(t), h = k.local('Head', H), T = t.body.thick, long = s.long, top = topOf(t);
  const seen = keep<Seen>(t, { k: s, H, at: s.j('Head') });
  f.cell = 0.0102;
  f.finer('z', h(0, 0, -0.03)[2], h(0, 0, 0.17)[2], 1.5);
  trunk(k, { per: 3, k: 0.012 });
  // the foot: broad and thin at its edge, on the ground from the breast to the end of the tail
  trunk(k, { part: 'sole', per: 3, to: 0.12, k: 0.034, drop: (v, w) => w[2] - 0.014 - 0.012 * smoothstep(0.34, 0.14, v), wide: (v) => { const e = v / long, out = T * lerp(0.075, 0.118, smoothstep(0.12, 0.42, v)) * (1 - 0.9 * Math.pow(smoothstep(0.55, 1, e), 1.4)); return [out, 0.021, 0.014]; } });
  f.tube({ part: 'head', bones: ['Head'], k: 0.028, e: 2.2, keys: [
    { p: h(0, 0, -0.05), r: [0.062 * H, 0.062 * H, 0.05 * H] }, { p: h(0, 0.004, 0.005), r: [0.07 * H, 0.062 * H, 0.054 * H] }, { p: h(0, 0.002, 0.055), r: [0.073 * H, 0.06 * H, 0.054 * H] }, { p: h(0, -0.006, 0.1), r: [0.064 * H, 0.05 * H, 0.046 * H] }, { p: h(0, -0.014, 0.128), r: [0.046 * H, 0.034 * H, 0.032 * H] },
  ] });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.046, -0.02, 0.048), r: [0.032 * H, 0.03 * H, 0.036 * H], k: 0.022 });
    // the lobes of the lip, and the short feelers that hang over them
    f.ball({ part: 'lip', bone: 'Head', at: h(0.02, -0.006, 0.122), r: [0.026 * H, 0.02 * H, 0.02 * H], k: 0.012 });
    f.tube({ part: 'feeler', bones: ['LeftFeeler'], k: 0.012, keys: [{ p: h(0.03, -0.012, 0.09), r: 0.015 * H }, { p: h(0.046, -0.028, 0.142), r: 0.011 * H }, { p: h(0.054, -0.034, 0.178), r: 0.0125 * H }] });
    const a = STALK, m = 0.5 * t.body.stalks;
    f.limb('stalk', 0.02, () => f.tube({ part: 'stalk', bones: ['Head', 'LeftStalk', 'LeftStalk2'], k: 0.01, keys: [{ p: h(a[0] - 0.008, a[1] - 0.028, a[2] - 0.004), r: 0.027 * H }, { p: h(a[0], a[1], a[2]), r: 0.0225 * H }, { p: h(lerp(a[0], top[0], 0.4), a[1] + 0.19 * m, lerp(a[2], top[2], 0.3)), r: 0.0155 * H }, { p: h(lerp(a[0], top[0], 0.85), lerp(a[1], top[1], 0.84), lerp(a[2], top[2], 0.75)), r: 0.0155 * H }, { p: h(top[0], top[1] - 0.012, top[2] - 0.004), r: 0.0235 * H * lerp(1, t.body.eyes, 0.6) }] }));
  });
  f.mouth({ corner: h(0, -0.029, 0.028), tip: h(0, -0.029, 0.2), open: 9, gap: 0.006, sag: 0.006 * H, k: 0.005 });
  for (const m of (f as unknown as { wedges: { cut: string }[] }).wedges) m.cut = 'gape';
  if (bare(t)) {
    // the cloak: a shield of thicker skin behind the neck, its edge free, and the hole it breathes by on the right
    const at = (v: number, up: number): { p: V3; n: V3 } => { const q = s.on(v * long, 0, up); return { p: q.p.toArray() as V3, n: q.n.toArray() as V3 }; }, w = s.wide(0.42 * long);
    f.tube({ part: 'cloak', bones: [s.ribs[s.boneAt(0.3 * long)]!, s.ribs[s.boneAt(0.42 * long)]!, s.ribs[s.boneAt(0.54 * long)]!], k: 0.004, keys: [{ p: at(0.2, -0.03).p, r: [w[0] * 0.7, 0.042, 0.03] }, { p: at(0.3, -0.03).p, r: [w[0] * 1.1, 0.062, 0.036] }, { p: at(0.42, -0.03).p, r: [w[0] * 1.16, 0.064, 0.036] }, { p: at(0.53, -0.03).p, r: [w[0] * 0.86, 0.05, 0.032] }] });
    f.dig({ cut: 'hole', at: s.on(0.47 * long, -74, 0.006).p.toArray() as V3, r: [0.016, 0.014, 0.018], k: 0.008 });
    if (t.options.back === 'keel') f.crease(Array.from({ length: 8 }, (_, i) => s.on(lerp(0.6, 0.97, i / 7) * long, 0).p.toArray() as V3), 0.022, -0.014);
  } else {
    const shell = (seen.shell = shellOf(t, s));
    // (in pieces, or every point of the skin asks all of it)
    const n = shell.p.length, step = 10;
    f.limb('shell', 0.006, () => { for (let i = 0; i < n - 1; i += step) { const list: number[] = []; for (let j = i; j <= Math.min(n - 1, i + step); j += 2) list.push(j); if (list.length > 1) f.tube({ part: 'shell', bones: ['Shell'], k: 0.0035, side: shell!.axis.toArray() as V3, keys: list.map((j) => ({ p: shell!.p[j].toArray() as V3, r: shell!.r[j] })) }); } });
  }
  // warts in rows, finer to the front
  const w: Where = { ...w0 };
  f.relief((x, y, z) => { where({ x, y, z }, s, w); if (w.s < 0.04 || w.far > 0.14 || y < 0.04) return 0; const c = cells(x, y, z * 0.62, 0.027, 2, 0.7); return 0.0032 * smoothstep(0.04, 0.065, y) * smoothstep(0.03, 0.12, w.s) * smoothstep(0.05, 0.4, c.d2 - c.d); }, 0.0032);
}

// ---- its colours -------------------------------------------------------------------------------------------------------------------------------
const fr = (v: number): number => v - Math.floor(v);
/** Where on the shell this is: how far round (rounds back from its mouth), the angle about the tube (0 its outermost line, over 0 towards the tip), and how near the seam to the next round (0 at it). */
function onShell(p: Spot, o: Shell): { q: number; a: number; seam: number } {
  // (asked for every point of the skin: squares, and the root only at the end)
  let b = 81, i = 0;
  const n = o.p.length, near = (j: number): number => { const c = o.p[j], x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; return (x * x + y * y + z * z) / (o.r[j] * o.r[j]); };
  for (let j = 0; j < n; j++) { const v = near(j); if (v < b) (b = v), (i = j); }
  let e = 81;
  for (let j = 0; j < n; j++) if (j - i > ROUND / 2 || i - j > ROUND / 2) { const v = near(j); if (v < e) e = v; }
  b = Math.sqrt(b);
  e = Math.sqrt(e);
  const c = o.p[i], x = p.x - c.x, y = p.y - c.y, z = p.z - c.z, d = o.out[i];
  const u = o.p[Math.min(n - 1, i + 1)], v = o.p[Math.max(0, i - 1)], tx = u.x - v.x, ty = u.y - v.y, tz = u.z - v.z, l = tx * tx + ty * ty + tz * tz || 1;
  return { q: -(o.q[i] + (2 * (x * tx + y * ty + z * tz)) / l / ROUND), a: Math.atan2(x * o.axis.x + y * o.axis.y + z * o.axis.z, x * d.x + y * d.y + z * d.z) / D, seam: e - b };
}
function paintShell(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const o = shellOn(t), { q, a, seam } = onShell(p, o), age = clamp(q / 3, 0, 1), kind = t.pattern, seed = t.seed, bands = (list: [number, number][], soft = 1.6) => { let m = 0; for (const [at, w] of list) m = Math.max(m, 1 - edge(Math.abs(a - at), w, soft)); return m; };
  p.set(c.shell).mix(c.glow, 0.45 * smoothstep(20, 80, a) + 0.25 * age);
  const fleck = noise(q * 9, a / 40, 1, 1, seed);
  if (kind === 'mottled') {
    // dark bands, broken again and again by pale strokes that run across them
    const w = bands([[-44, 13], [-8, 10], [22, 9], [52, 11]]), cross = noise(q * 26 + a * 0.012, a / 90, 2, 1, seed + 3);
    p.mix(c.band, 0.9 * w).mix(c.glow, 0.8 * edge(cross, 0.66, 0.05) * (0.35 + 0.65 * w)).mix(c.band, 0.45 * edge(fleck, 0.7, 0.08) * (1 - w));
  } else if (kind === 'banded') p.mix(c.band, bands([[-58, 7], [-30, 10], [-4, 5.5], [22, 9], [47, 4.5]]));
  else if (kind === 'streaked') {
    const v = fr(q * 7.5 + 0.09 * Math.sin(a * 0.09) + 0.13 * noise(q * 3, a / 30, 4, 1, seed)), w = 0.3 + 0.24 * noise(q * 5, a / 50, 5, 1, seed);
    p.mix(c.band, 0.92 * (1 - edge(Math.abs(v - 0.5), w * 0.5, 0.04)) * edge(a, -62, 10)).mix(c.band, 0.35 * edge(fleck, 0.62, 0.06));
  } else if (kind === 'racing') {
    // two stripes that run all the way round, and flames that start at its mouth
    const flame = q * 5.2 + 0.32 * Math.abs(fr(a / 38 + 0.2) - 0.5) * 2 * 5 - 0.6;
    if (a < 8) p.mix(c.band, 1 - edge(flame, 1.7, 0.05)).mix(c.glow, 0.95 * (1 - edge(flame, 0.95, 0.05)));
    p.mix(c.glow, bands([[24, 5.5], [42, 5.5]], 0.8));
  } else p.mix(c.band, 0.55 * bands([[62, 18]], 14));
  // the lines it grew by, one here and there that a winter left; the seam from round to round; and the edge of its mouth
  const len = q * TAU, g = fr(len * 6.5 + 0.25 * noise(len, a / 60, 7, 1, seed)), rest = noise(len * 1.7, 0, 8, 1, seed);
  p.tone(1 - 0.17 * (1 - edge(Math.min(g, 1 - g), 0.09, 0.07))).tone(1 - 0.3 * edge(rest, 0.8, 0.04));
  p.tone(1 - 0.62 * (1 - edge(seam, 0.075, 0.07))).tone(1 + 0.1 * smoothstep(0.35, 1.1, seam) * smoothstep(-30, 60, a));
  if (q < 0.05) p.mix(c.lip, 1 - edge(q, 0.018, 0.012)).tone(1 - 0.35 * (1 - edge(Math.abs(q - 0.026), 0.006, 0.004)));
}
/** What it has on its back where no shell is. */
function paintBack(p: Spot, c: Record<string, RGB>, t: Traits, s: number, r: number, cloak: boolean): void {
  const a = Math.abs(r), kind = t.pattern, seed = t.seed;
  if (kind === 'mottled') { const q = cells(p.x, p.y, p.z * 0.7, cloak ? 0.05 : 0.062, seed + 4, 0.75); p.mix(c.mark, (1 - edge(q.d, 0.25 + 0.16 * q.id, 0.05)) * (1 - edge(a, 100, 10)) * 0.95); }
  else if (kind === 'banded') p.mix(c.mark, Math.max(1 - edge(Math.abs(a - 26), 7, 2), 1 - edge(Math.abs(a - 68), 9, 2)) * 0.95);
  else if (kind === 'streaked') p.mix(c.mark, 0.9 * (1 - edge(Math.abs(fr(s * 6 + 0.12 * noise(s * 9, a / 40, 2, 1, seed) + a * 0.0016) - 0.5), 0.17, 0.05)) * (1 - edge(a, 105, 8)));
  else if (kind === 'racing') p.mix(c.mark, 1 - edge(Math.abs(a - 17), 9, 1.5));
  else p.mix(c.mark, 0.8 * (1 - edge(a, 13 + 6 * noise(s * 14, 0, 0, 1, seed), 4)));
}
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  // (the end of its tube that looks out of its mouth is no shell but skin)
  if (p.part === 'shell') { const o = shellOn(t), n = o.p.length - 1, d = o.p[n], e = o.p[n - 1], x = d.x - e.x, y = d.y - e.y, z = d.z - e.z; if ((p.x - d.x) * x + (p.y - d.y) * y + (p.z - d.z) * z < 0.12 * o.r[n] * Math.hypot(x, y, z) || Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z) > 1.1 * o.r[n]) return paintShell(p, c, t); }
  const { k, H, at } = recall<Seen>(t)!, x = Math.abs(p.x) / H, y = (p.y - at[1]) / H, z = (p.z - at[2]) / H, w = where(p, k, w0), a = Math.abs(w.round), part = p.part, stalk = part === 'stalk' || p.on === 'lid', head = stalk || part === 'head' || part === 'cheek' || part === 'lip' || part === 'feeler';
  p.set(c.coat).mix(c.shade, 0.75 * smoothstep(64, 14, a) * (stalk ? 0.5 : 1)).mix(c.light, 0.8 * (head ? edge(-y, 0.012, 0.03) : edge(a, 108, 26)));
  if (p.cut === 'gape') { p.set(c.mouth).tone(1 - 0.5 * smoothstep(0.1, 0.03, z)).mix(c.coat, 1 - edge(0.142 - z, 0.012, 0.006)); return; }
  if (p.cut === 'hole') { p.set(c.shade).tone(0.45); return; }
  if (stalk) { const v = y - STALK[1]; p.mix(c.shade, 0.55 * smoothstep(0.02, 0.15, v)).tone(1 - 0.16 * (1 - edge(Math.abs(fr(v / 0.021) - 0.5), 0.1, 0.08)) * (v > 0.01 && !p.on ? 1 : 0)); return; }
  if (part === 'feeler' && z > 0.145) p.mix(c.shade, 0.6 * edge(z, 0.158, 0.008));
  if (bare(t) && !head) { paintBack(p, c, t, w.s, w.round, part === 'cloak'); if (part === 'cloak') { const v = Math.hypot((w.s / k.long - 0.37) / 0.2, a / 95), g = fr(v * 5.5 + 0.25 * noise(p.x, p.y, p.z, 0.05, 6)); p.tone(1.1).tone(1 - 0.3 * (1 - edge(Math.min(g, 1 - g), 0.08, 0.07))); return; } }
  if (part === 'sole' || p.y < 0.034) {
    // the edge of the foot: a pale hem with little strokes across it
    const g = fr(w.s / 0.03), hem = smoothstep(0.046, 0.03, p.y);
    p.mix(c.light, 0.85 * hem).tone(1 - 0.32 * hem * (1 - edge(Math.abs(g - 0.5), 0.09, 0.06)) * edge(p.y, 0.005, 0.004));
    if (Math.abs(p.y - 0.036) < 0.003 && w.s > 0.3) p.tone(0.72);
  } else {
    const q = cells(p.x, p.y, p.z * 0.62, head ? 0.02 : 0.027, 2, 0.7), v = q.d2 - q.d;
    p.tone(0.92 + 0.14 * q.id).tone(1 - (head ? 0.2 : 0.36) * (1 - edge(v, 0.12, 0.1)));
    // two pale lines from the stalks back to the shell, and the furrow between them
    if (!bare(t) && w.s > -0.02 && w.s < 0.42 && a < 60) p.mix(c.light, 0.45 * (1 - edge(Math.abs(a - 27), 4.5, 3))).tone(1 - 0.22 * (1 - edge(a, 2.2, 1.5)));
  }
  if (head) { p.mix(c.blush, 0.4 * (1 - smoothstep(0.012, 0.034, Math.hypot(z - 0.05, y + 0.012))) * edge(x, 0.045, 0.01)); if (Math.abs(y + 0.029) < 0.0035 && z > 0.026 && z < 0.034) p.tone(0.5); }
}

function parts(k: Kit): void {
  const t = k.traits, H = headOf(t), e = k.j('LeftEye'), S = skelOf(k);
  k.eye({ at: e, r: 0.0345 * H * t.body.eyes, dir: [0.2, 0.06, 1], iris: 0.62, pupil: 0.62, shape: 'round', lid: t.options.look === 'stern' ? 38 : t.options.look === 'sleepy' ? 46 : 14, slant: t.options.look === 'stern' ? 20 : -5, rim: 0.16 });
  if (!bare(t)) {
    // the rim of its mouth, thick and turned out a little
    const o = shellOn(k.traits), n = o.p.length - 1, c = o.p[n], r = o.r[n], d = o.out[n], pts = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return c.clone().addScaledVector(d, Math.cos(a) * r).addScaledVector(o.axis, Math.sin(a) * r); });
    sweep(k.sink('lip'), pts, 0.0125 * t.body.shell, k.on('Shell'), { closed: true, cols: 8 });
    // What shuts it when nobody looks out. (There the shell is one skin with the back, which goes in with it: the last of the tube is drawn once more, inside.)
    const skin = k.on('Shell'), m = 24, way = (i: number) => o.p[Math.min(n, i + 1)].clone().sub(o.p[Math.max(0, i - 1)]).normalize();
    const tube = (sink: string, rows: { i: number; r: number; out: number; along: number }[]) => {
      const P = new Float32Array(rows.length * m * 3), N = new Float32Array(P.length);
      rows.forEach(({ i, r: w, out, along }, u) => { const w0 = way(i); for (let j = 0; j < m; j++) { const a = (j / m) * TAU, g = o.out[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(o.axis, Math.sin(a)); o.p[i].clone().addScaledVector(g, o.r[i] * w).addScaledVector(w0, out * o.r[i]).toArray(P, (u * m + j) * 3); g.multiplyScalar(1 - along).addScaledVector(w0, along).toArray(N, (u * m + j) * 3); } });
      addGrid(k.sink(sink), rows.length, m, P, () => skin, { closed: true, hint: N });
    };
    tube('lip', (k.opt('shell') === 'cone' ? [3, 2, 1, 0] : [6, 5, 4, 3, 2, 1, 0]).map((i, _, all) => ({ i: n - i, r: 0.95 - (0.17 * i) / (all.length - 1), out: 0, along: 0 })));
    tube('door', [[0.98, 0], [0.8, 0.1], [0.72, 0.07], [0.52, 0.17], [0.44, 0.14], [0.24, 0.22], [0.02, 0.22]].map(([w, out]) => ({ i: n, r: w, out, along: 0.9 })));
  }
  if (t.options.frill === 'plumes') plumes(k);
  if (t.options.frill === 'ruffle') ruffle(k);
  const at = 0.15, q = S.place(at);
  k.anchor('neck', { bone: S.spine[S.boneAt(at)], at: q.p, up: q.u, ahead: q.d, r: S.thick(at) * 1.05 });
  const b = topOfBack(k);
  k.anchor('saddle', { bone: b.bone, at: b.p, up: b.n, ahead: [0, 0, 1], r: 0.1 });
  // (a hat sits behind the stalks: between them there is no room for one)
  const c = k.flesh.hit([0, S.j('Head')[1], S.j('Head')[2] - 0.034 * H], [0, 1, 0]);
  if (c) k.anchor('hat', { bone: 'Head', at: c, up: [0, 1, -0.22], r: 0.058 * H });
}
/** The highest place of its back: of the shell, or of the cloak. */
function topOfBack(k: Kit): { p: Vector3; n: Vector3; bone: string } {
  const S = skelOf(k);
  // (from above and not from within: a shell is hollow in the middle)
  const from = (x: number, z: number) => { const p = k.flesh.hit([x, 1.2, z], [0, -1, 0]); return p && { p, n: k.flesh.normal(p.x, p.y, p.z, new Vector3()) }; };
  if (!bare(k.traits)) {
    const o = shellOn(k.traits), tall = k.opt('shell') === 'cone', n = o.p.length - 1;
    let i = n;
    for (let j = tall ? n - 14 : 0; j <= n; j++) if (o.p[j].y + o.r[j] > o.p[i].y + o.r[i]) i = j;
    const e = from(o.p[i].x, o.p[i].z);
    if (e) return { p: e.p, n: e.n.lerp(new Vector3(0, 1, 0), 0.5).normalize(), bone: 'Shell' };
  }
  const v = 0.42 * S.long, q = S.place(v), p = from(q.p.x, q.p.z)?.p ?? q.p;
  return { p, n: new Vector3(0, 1, 0), bone: S.ribs[S.boneAt(v)]! };
}
/** Fingers in rows down its back, their ends of another colour: what a sea slug breathes with and is not eaten for. */
function plumes(k: Kit): void {
  const S = skelOf(k), n = 13;
  for (let row = 0; row < 3; row++) k.sides((s) => {
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5 * (row % 2)) / n, v = lerp(0.24, 0.9, f) * S.long, q = S.on(v, s * (26 + 27 * row), -0.004), c = S.place(v), len = (0.15 - 0.022 * row) * Math.sin(Math.PI * (0.16 + 0.76 * f)) * k.b('frill') * (0.9 + 0.2 * fr(i * 0.618 + row * 0.3)), skin = k.skinAt(q.p), d = q.n.clone().multiplyScalar(0.8).add(new Vector3(0, 0.45, 0)).addScaledVector(c.d, -0.75).normalize(), at = (u: number, w: number) => q.p.clone().addScaledVector(d, len * u).addScaledVector(new Vector3(0, 1, 0), len * w);
      k.spike('frill', [at(0, 0), at(0.4, 0.02), at(0.78, 0.1), at(0.97, 0.2)], 0.0155, skin, { tip: 0.75, steps: 5, cols: 7 });
      k.spike('frillTip', [at(0.72, 0.085), at(0.9, 0.165), at(1.04, 0.28), at(1.1, 0.38)], 0.0142, skin, { tip: 0.2, steps: 5, cols: 7 });
    }
  });
}
/** A skirt all the way round its back, in folds that grow to the edge. */
function ruffle(k: Kit): void {
  const S = skelOf(k), n = 96, rows = 5, wide = 0.16 * k.b('frill');
  k.sides((s) => {
    const line = (i: number, j: number): Vector3 => { const f = i / n, v = lerp(0.1, 1.0, f) * S.long, u = j / rows, q = S.on(v, s * 78, -0.006), c = S.place(v), w = wide * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.86 * f, 0, 1)), 0.6), g = f * TAU * 8; return q.p.clone().add(new Vector3(s * w * u, w * u * (0.16 + 0.36 * u * Math.sin(g)), 0)).addScaledVector(c.d, w * u * 0.2 * Math.cos(g)); };
    for (let j = 0; j < rows; j++) sweepBand(k, j < rows - 1 ? 'frill' : 'frillTip', Array.from({ length: n + 1 }, (_, i) => [line(i, j), line(i, j + 1)]), (i) => S.on(lerp(0.1, 1.0, i / n) * S.long, s * 78).p);
  });
}
/** A band of cloth between two lines, seen from both sides; `by` is the place whose bones move it. */
function sweepBand(k: Kit, channel: string, line: [Vector3, Vector3][], by: (i: number) => Vector3): void {
  const s = k.sink(channel), nor = line.map(([a, b], i) => { const p = line[Math.max(0, i - 1)][0], q = line[Math.min(line.length - 1, i + 1)][0]; return b.clone().sub(a).cross(q.clone().sub(p)).normalize(); });
  for (const sign of [1, -1]) {
    const base = s.count;
    line.forEach(([a, b], i) => { const n = nor[i].clone().multiplyScalar(nor[i].y < 0 ? -sign : sign), skin = k.skinAt(by(i)); for (const p of [a, b]) s.vertex(p.clone().addScaledVector(n, 0.0025), n, p.x * 4, p.z * 4, skin); });
    for (let i = 0; i < line.length - 1; i++) { const a = base + i * 2, flip = nor[i].y < 0 ? sign > 0 : sign < 0; if (flip) s.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else s.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
}

const G = { down: 1, beats: {}, lift: 0 };
// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
type Two = number | [number, number];
const pick = (v: Two | undefined, i: number, def = 0): number => (v === undefined ? def : typeof v === 'number' ? v : v[i]);
/**
 * Its eyes on their stalks, the left one first where they differ: `out` 0 drawn in, 1 as it carries them; `fwd` leaned ahead, `wide` apart, `side` both
 * to its left, degrees; `gaze` which way they look, `up` how high, on top of where the stalk takes them.
 */
function stalks(p: APose, o: { out?: Two; fwd?: Two; wide?: Two; side?: Two; gaze?: Two; up?: Two }): void {
  ['Left', 'Right'].forEach((n, i) => {
    const s = i ? -1 : 1, out = pick(o.out, i, 1), k = lerp(0.14, 1, out), v = lerp(0.72, 1, clamp(out, 0, 1)) / k, fwd = pick(o.fwd, i), tip = -pick(o.wide, i) * s - pick(o.side, i);
    grow(p, `${n}Stalk`, [k, k, k]);
    for (const b of ['Eye', 'Lid', 'Cap']) grow(p, n + b, [v, v, v]);
    p.turn(`${n}Stalk`, fwd * 0.55, 0, tip * 0.55).turn(`${n}Stalk2`, fwd * 0.45, 0, tip * 0.45);
    // (the eye does not lean as far as its stalk does)
    p.turn(`${n}Eye`, -fwd * 0.5 - pick(o.up, i), pick(o.gaze, i), -tip * 0.4);
  });
}
/** As it stands: the fore part raised (`k` 1) out of a loose bend, its foot on the ground behind that. */
function stand(l: Line, k = 1, o: { left?: number; high?: number; long?: number; bend?: number } = {}): Line {
  const long = o.long ?? 0.44, high = o.high ?? 46, left = o.left ?? 0;
  l.wave({ swing: o.bend ?? 7, long: 1.5, at: 0.1 }).bend((s) => left * smoothstep(0.55, 0.05, s));
  l.lift((s) => high * k * smoothstep(0, 0.09, s) * (1 - smoothstep(long * 0.55, long, s)));
  l.centre();
  l.face = { left: left * 1.05, up: 0 };
  return l;
}
/** The waves that run along its foot and take it on: `at` in rounds. */
const ripple = (l: Line, at: number, much = 1): Line => l.each((s, i) => (l.fat[i] += 0.075 * much * wave(s / 0.27 + at) * smoothstep(0.12, 0.3, s)));
const rock = (p: APose, up: number, tilt: number, left = 0): APose => p.turn('Shell', -up, left, -tilt);
/** Inside its shell, `k` of the way there (without one: short and high, the eyes in). */
function inside(p: APose, l: Line, k: number, eyes: number | null = 1 - smoothstep(0, 0.35, k)): void {
  stand(l, 1 - 0.8 * smoothstep(0.1, 0.7, k));
  l.more.hide = k;
  if (eyes !== null) stalks(p, { out: eyes, fwd: -10 * k });
}
const CLIPS: Record<string, AnimalClip | null> = {
  Stand: clip('Stand', 'stand', 1, true, (_p, _t, _u, _a, l) => void stand(l)),
  Idle: clip('Stand about', 'stand', 7, true, (p, t, u, _a, l) => {
    stand(l, 1 + 0.05 * wave(u), { left: 8 * wave(u) });
    // each eye minds its own business; now and then one is drawn in and put out again, which is how it blinks
    stalks(p, { out: [1 - 0.55 * hold(t, 2.1, 2.3, 2.4, 2.9), 1 - 0.55 * hold(t, 4.9, 5.1, 5.2, 5.7)], fwd: [7 * wave(u + 0.1), 9 * wave(u - 0.2)], wide: [6 + 7 * wave(u * 2), 5 + 6 * wave(u + 0.4)], gaze: [16 * wave(u), 14 * wave(u - 0.06)], up: [4 * wave(u * 2 + 0.2), -4 * wave(u * 2)] });
    p.blink(Math.max(hold(t, 2.1, 2.25, 2.4, 2.8), 0.6 * hold(t, 4.9, 5.05, 5.2, 5.6))).both('Feeler', 8 * wave(u * 3), 8 * wave(u * 2 + 0.3));
    ripple(l, u * 2, 0.35);
    rock(p, 1.2 * wave(u * 2 + 0.1), 1.2 * wave(u));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, _a, l) => {
    const left = keys(t, [[0, 0], [0.6, 0], [1.6, 46], [2.9, 42], [4, -40], [5.3, -48], [6.4, 0], [7, 0]]), lead = keys(t, [[0, 0], [0.3, 0], [1.1, 40], [2.6, 30], [3.5, -40], [5, -30], [6, 0], [7, 0]]), k = hold(t, 0, 0.9, 6, 7);
    // the eyes go first, and the neck comes after them
    stand(l, 1 + 0.25 * k, { left, high: 52 });
    stalks(p, { side: lead * 0.75 - left * 0.2, out: 1 + 0.1 * k, fwd: 8 * wave(u * 2), gaze: lead * 0.4, wide: 4 });
    p.blink(0.8 * hold(t, 3.1, 3.2, 3.25, 3.45));
    rock(p, 0, 2.5 * wave(u + 0.1));
  }),
  Alert: clip('Up and watchful', 'stand', 3, true, (p, _t, u, _a, l) => {
    stand(l, 1.2, { high: 54, long: 0.44 });
    stalks(p, { out: 1.16, fwd: 9, wide: -5 + 2 * wave(u * 3), up: 2, gaze: [7 * wave(u), 7 * wave(u)] });
    p.blink(-0.1).both('Feeler', -14 + 5 * wave(u * 6));
    l.face.up = 5;
  }),

  Walk: clip('Glide along', 'move', 'ooze', true, (p, _t, u, _a, l) => {
    stand(l, 0.94 + 0.05 * wave(u), { left: 3 * wave(u), bend: 6 });
    ripple(l, u * 2);
    stalks(p, { fwd: [13 + 6 * wave(u), 13 + 6 * wave(u - 0.18)], wide: [5 + 4 * wave(u * 2 - 0.1), 5 + 4 * wave(u * 2 - 0.3)], out: 1.03 });
    p.both('Feeler', 12 + 10 * wave(u * 2));
    rock(p, 2.2 * wave(u - 0.2), 2.6 * wave(u + 0.1));
  }),
  Run: clip('Glide as fast as it can', 'move', 'scurry', true, (p, _t, u, _a, l) => {
    // low and long, the eyes laid back by the wind it makes
    stand(l, 0.5 + 0.06 * wave(u * 2), { high: 40, bend: 3 });
    l.wave({ swing: 9, long: 0.95, at: u });
    ripple(l, u * 3, 1.5);
    stalks(p, { fwd: [-38 + 6 * wave(u * 2), -38 + 6 * wave(u * 2 - 0.2)], wide: 4 + 4 * wave(u), out: 0.94, up: 6 });
    p.blink(0.32).jaw(5 + 3 * wave(u * 2)).both('Feeler', -20 + 8 * wave(u * 2));
    l.face.up = 3;
    rock(p, 7 + 3 * wave(u * 2 - 0.15), 5 * wave(u - 0.1));
  }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'ooze', true, (p, _t, u, _a, l) => pivot(p, u, l, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'ooze', true, (p, _t, u, _a, l) => pivot(p, u, l, -1)),
  Sneak: clip('Creep, its eyes just out', 'move', 'tiptoe', true, (p, _t, u, _a, l) => {
    stand(l, 0.3, { bend: 5 });
    ripple(l, u * 2, 0.8);
    stalks(p, { out: [0.5 + 0.14 * wave(u), 0.5 + 0.14 * wave(u + 0.5)], fwd: 26, wide: 8, side: 9 * wave(u) });
    p.blink(0.3);
    rock(p, -3, 1.5 * wave(u));
  }),
  Swim: clip('Swim', 'water', 'flutter', true, (p, _t, u, _a, l) => {
    // wave upon wave, up and down, from the head to the tail
    stand(l, 0);
    l.yaw.fill(0);
    l.float = true;
    l.centre();
    l.lift((s) => (15 + 26 * smoothstep(0.1, l.long, s)) * Math.sin(TAU * (s / 0.92 - u)));
    l.y = 0.26 + 0.025 * wave(u + 0.3);
    l.face = { left: 0, up: 8 * wave(u - 0.1) };
    stalks(p, { fwd: -24 + 9 * wave(u - 0.2), wide: 10 + 4 * wave(u) });
    rock(p, 7 * wave(u + 0.25), 0);
  }, { speed: 0.9 }),

  Coil: null, Coiled: null, Uncoil: null, RearUp: null, Threaten: null, Settle: null,
  FallAsleep: clip('Go in for the night', 'rest', 3.2, false, (p, t, _u, _a, l) => {
    const n = hold(t, 0.2, 0.7, 0.8, 1.1);
    inside(p, l, ramp(t, 1.1, 2.9), 1 - 0.35 * n - 0.65 * ramp(t, 1.2, 1.9));
    l.face.up = -14 * n;
    p.blink(Math.max(0.7 * n, ramp(t, 1.1, 1.7))).jaw(22 * hold(t, 0.1, 0.45, 0.65, 0.95));
    rock(p, 0, 5 * ring(t - 2.7, 1.6, 0.4) * ramp(t, 2.7, 2.72));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep, shut in', 'rest', 5, true, (p, _t, u, _a, l) => { inside(p, l, 1, 0); p.blink(1); rock(p, 1.6 * wave(u), 0.8 * wave(u + 0.2)); l.swell(l.long * 0.5, 0.05 * wave(u), 0.3); }),
  GetUp: clip('Come out and look', 'rest', 3.2, false, (p, t, _u, _a, l) => {
    inside(p, l, 1 - ramp(t, 0.5, 1.7), null);
    const L = ramp(t, 1.4, 2.1), R = ramp(t, 1.9, 2.6);
    stalks(p, { out: [L, R], fwd: 10 * hold(t, 1.4, 2, 2.4, 3) });
    p.blink(0.5 * (1 - ramp(t, 2.2, 2.7)));
    rock(p, 3 * hold(t, 0.1, 0.4, 0.7, 1.3), 4 * wave(t * 1.6) * hold(t, 0, 0.3, 0.6, 1.1));
  }, { into: 'Idle' }),

  EatStart: clip('Put its mouth to it', 'eat', 1, false, (p, t, _u, _a, l) => graze(p, l, ramp(t, 0, 0.9), 0), { into: 'Eat' }),
  Eat: clip('Rasp away', 'eat', 2.4, true, (p, _t, u, _a, l) => graze(p, l, 1, u)),
  EatEnd: clip('Lift its head', 'eat', 1, false, (p, t, _u, _a, l) => graze(p, l, 1 - ramp(t, 0.1, 1), 0), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, _t, u, _a, l) => { graze(p, l, 1, 0); p.jaw(5 + 4 * wave(u * 5)); l.each((s, i) => (l.fat[i] += 0.1 * Math.max(0, wave(u * 5 - s / 0.3)) * smoothstep(0.5, 0.05, s))); }),
  Sniff: clip('Feel for the way', 'eat', 3, true, (p, _t, u, _a, l) => {
    stand(l, 0.42, { left: 24 * wave(u) });
    l.face.up = -14 + 4 * wave(u * 2);
    stalks(p, { fwd: [24 + 9 * wave(u * 2), 24 + 9 * wave(u * 2 + 0.4)], side: 12 * wave(u + 0.1), out: 1.05 });
    p.both('Feeler', 24 + 24 * wave(u * 4), 10 * wave(u * 4 + 0.25));
  }),

  Call: clip('Squeak', 'voice', 1.7, false, (p, t, _u, _a, l) => {
    // it blows up its cheeks, and what comes out is very small: twice
    const g = hold(t, 0.05, 0.38, 0.42, 0.55), o = Math.max(hold(t, 0.42, 0.5, 0.62, 0.74), hold(t, 0.86, 0.94, 1.12, 1.3)), k = hold(t, 0, 0.4, 1.3, 1.7);
    stand(l, 1 + 0.12 * k + 0.1 * o, { high: 50 });
    l.face.up = -8 * g + 17 * o + 4 * k;
    l.swell(0.05, 0.22 * g - 0.08 * o, 0.12);
    p.jaw(34 * o);
    stalks(p, { out: 1 - 0.34 * o + 0.06 * g, fwd: -20 * o + 10 * g, wide: 15 * o });
    p.blink(0.75 * o);
    rock(p, 5 * o - 3 * g, 0);
  }, { marks: { call: 0.46 } }),
  Yawn: clip('Yawn', 'voice', 2.8, false, (p, t, _u, _a, l) => {
    const k = hold(t, 0.2, 1.1, 1.6, 2.5);
    stand(l, 1 + 0.15 * k);
    l.face.up = 20 * k;
    p.jaw(46 * hold(t, 0.4, 1.1, 1.6, 2.1)).blink(hold(t, 0.4, 0.9, 1.8, 2.4));
    stalks(p, { fwd: -26 * k, wide: 16 * k, out: 1 - 0.25 * k });
    rock(p, 4 * k, 0);
  }),
  Happy: clip('Happy', 'feel', 2.4, true, (p, _t, u, _a, l) => {
    stand(l, 1.1 + 0.12 * wave(u * 4), { left: 13 * wave(u * 2), high: 50 });
    l.face = { left: -4 * wave(u * 2), up: 7, tilt: 15 * wave(u * 2 + 0.05) };
    stalks(p, { side: -20 * wave(u * 2 - 0.12), fwd: 5 * wave(u * 4), out: 1.05 + 0.08 * wave(u * 4), wide: 4 });
    p.jaw(13 + 4 * wave(u * 4)).blink(0.5).both('Feeler', 14 * wave(u * 4));
    rock(p, 3 * wave(u * 4 + 0.2), -9 * wave(u * 2));
    l.bend((s) => 14 * smoothstep(l.long * 0.7, l.long, s) * wave(u * 4));
    ripple(l, u * 4, 0.6);
  }),
  Scared: clip('Shiver in its shell', 'feel', 2.6, true, (p, t, u, _a, l) => {
    // in, all but one eye that has to see
    const look = hold(t, 0.9, 1.15, 1.7, 1.85);
    inside(p, l, 1 - 0.54 * look, null);
    stalks(p, { out: [0.62 * look, 0], fwd: 12, side: [9 * wave(t * 1.1) * look, 0] });
    p.blink(0.2 + 0.8 * (1 - look));
    rock(p, 0.8 * wave(u * 26), 1.3 * wave(u * 25 + 0.2), 1 * wave(u * 27));
  }, { tempo: false }),
  Stretch: clip('Stretch up as far as it goes', 'feel', 4.4, false, (p, t, _u, _a, l) => {
    const k = keys(t, [[0, 0], [0.4, -0.12], [1.7, 1], [2.9, 1.02], [3.8, 0.02], [4.4, 0]]), w = hold(t, 1.4, 1.8, 2.7, 3.2);
    stand(l, 1 + 0.25 * Math.max(0, k), { high: lerp(46, 68, k), long: lerp(0.44, 0.54, k), left: 13 * w * wave(t * 0.9) });
    l.face = { left: 20 * w * wave(t * 0.9 - 0.05), up: 14 * k };
    l.each((s, i) => (l.fat[i] -= 0.13 * Math.max(0, k) * smoothstep(0.62, 0.2, s)));
    stalks(p, { out: 1 + 0.3 * Math.max(0, k), fwd: 12 * w * wave(t * 0.9 + 0.2), wide: 9 * k });
    p.blink(-0.12 * w);
    rock(p, 8 * k, 0);
  }),

  Attack: clip('Swing its shell', 'fight', 1.5, false, (p, t, _u, _a, l) => {
    // wound up to one side, round with all the weight there is, and what it was meant for flies off to its left
    const g = keys(t, [[0, 0], [0.45, 1], [0.55, 1.04], [0.7, -1.15], [0.95, -0.7], [1.5, 0]]), b = hold(t, 0, 0.3, 0.7, 1.4);
    stand(l, 0.65, { left: -26 * g, high: 40 });
    l.bend((s) => 34 * g * smoothstep(0.3, 0.9, s));
    l.face = { left: -12 * g, up: 0, tilt: 9 * g };
    l.twist((s) => -30 * g * smoothstep(0.1, 0.4, s) * smoothstep(l.long, l.long * 0.75, s));
    rock(p, 6 * b, 14 * g, -20 * g);
    stalks(p, { out: 1 - 0.3 * b, side: 24 * g, fwd: -14 * b });
    p.blink(0.45 * b).jaw(16 * hold(t, 0.52, 0.6, 0.8, 1.1));
  }, { marks: { hit: 0.68 } }),
  Hurt: clip('Touched', 'fight', 1.1, false, (p, t, _u, _a, l) => {
    const k = keys(t, [[0, 0], [0.09, 1], [0.35, 0.85], [0.85, 0.1], [1.1, 0]]);
    stand(l, 1 - 0.45 * k, { left: -20 * k });
    stalks(p, { out: [1 - 0.95 * k, 1 - 0.7 * k], fwd: -20 * k });
    l.face.up = 8 * k;
    p.blink(hold(t, 0, 0.06, 0.4, 0.7)).jaw(16 * hold(t, 0, 0.07, 0.2, 0.45));
    rock(p, 4 * k, 9 * k);
  }),
  Die: clip('Fall over', 'fight', 2.8, false, (p, t, _u, _a, l) => { const k = keys(t, [[0, 0], [0.5, -0.12], [1.5, 1], [1.7, 0.94], [1.95, 1]]); limp(p, l, k); stalks(p, { out: 1 - 0.35 * k, wide: [70 * k, 48 * k], fwd: 30 * k }); }, { into: 'Dead', marks: { fall: 1.5 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a, l) => { limp(p, l, 1); stalks(p, { out: 0.65, wide: [70, 48], fwd: 30 }); }),

  Hide: clip('Into its shell and out again', 'tricks', 5.4, false, (p, t, _u, _a, l) => {
    // something came near: the eyes first, then all of it at once; a while of nothing; one eye; the other; and out
    const k = keys(t, [[0, 0], [0.35, 0.05], [0.62, 1.04], [0.75, 1], [3.7, 1], [4.7, 0], [5.4, 0]]), L = Math.max(1 - ramp(t, 0.12, 0.3), hold(t, 2.2, 2.55, 3.1, 3.2) * 0.75, ramp(t, 4.1, 4.7)), R = Math.max(1 - ramp(t, 0.12, 0.3), ramp(t, 4.4, 5));
    inside(p, l, k, null);
    stalks(p, { out: [L, R], side: [16 * wave((t - 2.2) * 0.9) * hold(t, 2.4, 2.6, 2.95, 3.1), 0], fwd: 9 * hold(t, 2.2, 2.6, 3, 3.2) });
    if (t > 2.1 && t < 3.3) l.more.hide = 1 - 0.56 * hold(t, 2.1, 2.45, 3.05, 3.2);
    p.blink(Math.max(hold(t, 0.1, 0.2, 2.2, 2.45), hold(t, 3.05, 3.15, 4, 4.3)));
    rock(p, 7 * ring(t - 0.66, 2.4, 0.35) * ramp(t, 0.66, 0.68), 9 * ring(t - 0.66, 1.9, 0.4) * ramp(t, 0.66, 0.68));
  }),
  Munch: clip('Munch with its eyes shut', 'tricks', 3.6, true, (p, _t, u, _a, l) => {
    const c = wave(u * 6);
    stand(l, 1 + 0.03 * c, { left: 5 * wave(u) });
    l.face = { left: 6 * wave(u), up: 5 + 2.5 * c, tilt: 6 * wave(u * 3) };
    p.jaw(8 + 8 * c).both('Feeler', 12 * wave(u * 6 + 0.3), 8 * wave(u * 6));
    l.swell(0.04, 0.06 + 0.05 * wave(u * 6 + 0.4), 0.1);
    stalks(p, { fwd: -9 + 3 * c, wide: [15 + 6 * wave(u), 15 - 6 * wave(u)], out: 0.86 + 0.02 * c });
    p.blink(0.86);
    rock(p, 1.5 * c, 3 * wave(u * 3));
  }),
  Slide: clip('Slide on its own slime', 'tricks', 'skid', true, (p, _t, u, _a, l) => {
    // leaned back, its tail for a rudder; it did this on purpose
    stand(l, 1.12, { high: 58, bend: 0 });
    l.bend((s) => 26 * wave(u - 0.1 * s) * smoothstep(0.2, l.long, s)).turn(9 * wave(u + 0.25)).centre(0.07 * wave(u), 0);
    l.face = { left: 6 * wave(u), up: 12, tilt: -11 * wave(u + 0.2) };
    stalks(p, { fwd: [-34 + 7 * wave(u * 2), -34 + 7 * wave(u * 2 - 0.25)], side: 14 * wave(u - 0.1), wide: 7, up: 10 });
    p.jaw(24 + 5 * wave(u * 2)).blink(0.2).both('Feeler', -26 + 9 * wave(u * 3));
    rock(p, 9 + 2 * wave(u * 2), 10 * wave(u + 0.05));
  }),
  LookTwoWays: clip('Look two ways at once', 'tricks', 6, true, (p, t, u, _a, l) => {
    // ahead and behind, up and down, and at each other, which neither of them had expected
    const k = hold(t, 0.2, 0.9, 5.3, 6), x = hold(t, 3.4, 3.8, 4.6, 4.9), c = (v: number) => v * k * (1 - x);
    stand(l, 1.05);
    stalks(p, { fwd: [c(34 * wave(u * 2)), c(-34 * wave(u * 2))], wide: [c(18 + 16 * wave(u * 3)) - 13 * x, c(18 - 16 * wave(u * 3)) - 13 * x], gaze: [c(40 * wave(u * 2)) - 46 * x, c(40 * wave(u * 2)) + 46 * x], up: [c(16 * wave(u * 3)), c(-16 * wave(u * 3))], out: 1 + 0.08 * k });
    l.nod.tilt = 8 * x;
    p.blink(-0.1 * x + hold(t, 4.65, 4.72, 4.78, 4.92));
  }),
  Spin: clip('Spin on its shell', 'tricks', 5.6, false, (p, t, _u, _a, l) => {
    const go = keys(t, [[0.7, 0], [1.1, 0.06], [2.6, 0.86], [3.3, 1]]), k = keys(t, [[0, 0], [0.55, 1], [3.2, 1], [4.1, 0]]), giddy = hold(t, 3.6, 4.1, 4.7, 5.5);
    inside(p, l, k, null);
    l.turn(1080 * go);
    rock(p, 0, 7 * wave(t * 1.3) * hold(t, 0.8, 1.4, 2.6, 3.4));
    l.nod = { left: 12 * giddy * wave(t * 1.3), up: 9 * giddy * wave(t * 1.3 + 0.25), tilt: 15 * giddy * wave(t * 1.3 + 0.1) };
    // round and round, each its own way
    stalks(p, { out: 1 - ramp(t, 0, 0.25) + ramp(t, 3.5, 4.1), fwd: [22 * giddy * wave(t * 1.4), 22 * giddy * wave(t * 1.4 + 0.5)], side: [22 * giddy * wave(t * 1.4 + 0.25), 22 * giddy * wave(t * 1.4 + 0.25)] });
    p.blink(Math.max(hold(t, 0, 0.2, 3.3, 3.8), 0.45 * giddy)).jaw(11 * giddy);
  }),
};
function pivot(p: APose, u: number, l: Line, way: 1 | -1): void {
  stand(l, 0.95, { bend: 0, left: 26 * way });
  l.bend((s) => way * 30 * smoothstep(0.35, l.long, s) * -1).centre();
  ripple(l, u * 2);
  stalks(p, { side: 14 * way, fwd: [10 + 5 * wave(u), 10 + 5 * wave(u + 0.3)], gaze: 10 * way });
  rock(p, 1.5 * wave(u), 2 * wave(u + 0.2) + 3 * way);
}
/** Its mouth on the ground or on a leaf there, `k` of the way; it rasps once a third of a round. */
function graze(p: APose, l: Line, k: number, u: number): void {
  const c = wave(u * 3);
  stand(l, 1 - 0.93 * k, { left: 9 * wave(u) * k });
  l.face = { left: 12 * wave(u) * k, up: -7 * k - 3 * c * k };
  p.jaw(k * (11 + 9 * c));
  stalks(p, { fwd: [k * (4 + 6 * wave(u * 3 - 0.2)), k * (4 + 6 * wave(u * 3 - 0.35))], wide: 9 * k, up: -12 * k });
  p.both('Feeler', k * (-18 + 8 * c), 14 * k);
  rock(p, -1.5 * c * k, 0);
}
/** Limp and tipped over, `k` of the way. */
function limp(p: APose, l: Line, k: number): void {
  stand(l, 1 - 0.95 * k, { bend: lerp(7, 24, k) });
  l.twist((s) => 62 * k * smoothstep(0.05, 0.4, s));
  l.face = { left: 10 * k, up: 0, tilt: -20 * k };
  l.y = 0.035 * k;
  p.jaw(20 * k).blink(0.7 * k);
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** The place on top of its back, upright: `put` stands a box there, `at` is a point of it (to its left, up, ahead). */
function perch(k: Kit, down = 0.02): { at: (x: number, y: number, z: number) => Vector3; put: (channel: string, c: V3, size: V3, turn?: V3) => void; skin: Skin; m: (c: V3, turn?: V3) => Matrix4 } {
  const b = topOfBack(k), up = new Vector3(0, 1, 0).lerp(b.n, 0.25).normalize(), x = new Vector3().crossVectors(up, new Vector3(0, 0, 1)).normalize(), z = new Vector3().crossVectors(x, up), base = new Matrix4().makeBasis(x, up, z).setPosition(b.p.clone().addScaledVector(up, -down)), skin = k.on(b.bone);
  const m = (c: V3, turn: V3 = [0, 0, 0]) => base.clone().multiply(new Matrix4().makeTranslation(...c)).multiply(new Matrix4().makeRotationY(turn[1] * D)).multiply(new Matrix4().makeRotationZ(turn[2] * D)).multiply(new Matrix4().makeRotationX(turn[0] * D));
  return { at: (a, h, c) => new Vector3(a, h, c).applyMatrix4(base), put: (channel, c, size, turn) => box(k.sink(channel), m(c, turn), size, skin), skin, m };
}
/** A strip laid along places, `half` wide to either side along `across`, `thick` over them. */
function strip(k: Kit, channel: string, line: { p: Vector3; n: Vector3 }[], across: Vector3, half: number, thick: number, skin: Skin | ((p: Vector3) => Skin)): void {
  const prof: [number, number][] = [[-1, -0.6], [-1, 0.6], [-0.8, 1], [0.8, 1], [1, 0.6], [1, -0.6]], m = prof.length, n = line.length, P = new Float32Array(n * m * 3), H = new Float32Array(P.length), skins = line.map((q) => (typeof skin === 'function' ? skin(q.p) : skin));
  line.forEach((q, i) => prof.forEach(([a, h], j) => { const o = (i * m + j) * 3, v = q.p.clone().addScaledVector(across, a * half).addScaledVector(q.n, h * thick); P.set([v.x, v.y, v.z], o); v.copy(q.n).multiplyScalar(h > 0.8 ? 1 : 0.2).addScaledVector(across, Math.abs(a) > 0.9 ? a : 0); H.set([v.x, v.y, v.z], o); }));
  addGrid(k.sink(channel), n, m, P, (i) => skins[i], { hint: H });
}
/** A round plate on a surface with a figure on it. */
function plate(k: Kit, at: Vector3, n: Vector3, size: number, skin: Skin): void {
  const up = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = new Vector3().crossVectors(up, n).normalize(), m = new Matrix4().makeBasis(x, n, x.clone().cross(n)).setPosition(at), P = (a: number, b: number) => at.clone().addScaledVector(x, a * size).addScaledVector(up, b * size).addScaledVector(n, size * 0.2 * (1 - 0.35 * (a * a + b * b)));
  lathe(k.sink('plate'), [[size, -size * 0.3], [size, size * 0.06], [size * 0.94, size * 0.11], [size * 0.5, size * 0.17], [0, size * 0.19]], m, skin, { cols: k.n(24) });
  k.cord('figure', Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * TAU; return P(Math.cos(a) * 0.88, Math.sin(a) * 0.88); }), size * 0.05, skin, { cols: 6 });
  for (const l of [[[-0.36, 0.42], [0, 0.44], [0.36, 0.42]], [[0.36, 0.42], [0.12, 0], [-0.06, -0.52]]]) k.cord('figure', l.map(([a, b]) => P(a, b)), size * 0.1, skin, { cols: 6 });
}
const WEAR: WearDef[] = [
  {
    id: 'snail-number', label: 'Racing number', about: 'A seven on both sides and two stripes over the top. Faster already.', slot: 'body',
    channels: { plate: { kind: 'plastic', color: '#f4efe2' }, figure: { kind: 'plastic', color: '#1f2228' }, stripe: { kind: 'plastic', color: '#f4efe2' } },
    build(k) {
      const S = skelOf(k);
      if (bare(k.traits)) {
        const down = (x: number, z: number) => { const p = k.flesh.hit([x, 0.6, z], [0, -1, 0])!; return { p, n: k.flesh.normal(p.x, p.y, p.z, new Vector3()) }; };
        for (const x of [-1, 1]) strip(k, 'stripe', Array.from({ length: 34 }, (_, i) => { const f = i / 33, q = down(x * 0.017 * (1 - 0.6 * f), S.place(lerp(0.2, 0.92, f) * S.long).p.z); q.p.y += 0.002; return q; }), new Vector3(1, 0, 0), 0.0085, 0.0045, k.skinAt);
        const c = S.place(0.36 * S.long).p;
        k.sides((s) => { const o = k.flesh.hit([c.x + s * 0.5, c.y + 0.2, c.z], [-s, -0.36, 0]); if (o) plate(k, o, k.flesh.normal(o.x, o.y, o.z, new Vector3()), 0.056, k.skinAt(o)); });
        return;
      }
      const o = shellOn(k.traits), skin = k.on('Shell'), n = o.p.length - 1, tall = k.opt('shell') === 'cone', line = (a: number) => Array.from({ length: ROUND - 2 }, (_, i) => { const j = n - 1 - i, d = o.out[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(o.axis, Math.sin(a)); return { p: o.p[j].clone().addScaledVector(d, o.r[j] + 0.001), n: d }; });
      for (const a of [-0.24, 0.24]) strip(k, 'stripe', line(a), o.axis, 0.011 * k.b('shell'), 0.004, skin);
      const c = tall ? o.p[n - 6].clone().lerp(o.p[Math.max(0, n - 16)], 0.5) : o.middle.clone().addScaledVector(new Vector3(0, 1, 0.2), 0.012);
      k.sides((s) => { const p = k.flesh.hit([c.x + s * 0.8, c.y, c.z], [-s, 0, 0]); if (!p) return; if (!tall) p.x = s * Math.max(s * p.x, Math.max(...o.p.slice(-ROUND).map((v, i) => s * v.x + o.r[n + 1 - ROUND + i] * 0.9)) - 0.045 * k.b('shell')); plate(k, p, new Vector3(s, 0.22, 0.1).normalize(), (tall ? 0.062 : 0.085) * k.b('shell'), skin); });
    },
  },
  {
    id: 'snail-garden', label: 'Garden on its back', about: 'Moss, two toadstools and a daisy. It stood still for one wet week.', slot: 'body',
    channels: { moss: { kind: 'felt', color: '#6f9440' }, stem: { kind: 'plastic', color: '#efe6cf' }, cap: { kind: 'plastic', color: '#c2382c' }, dot: { kind: 'plastic', color: '#f6efdc' }, leaf: { kind: 'cloth', color: '#5e8f3e' }, petal: { kind: 'cloth', color: '#f7f3e8' }, heart: { kind: 'plastic', color: '#f0be3a' } },
    build(k) {
      const g = perch(k, 0.012), small = k.opt('shell') === 'cone' ? 0.8 : 1;
      // tufts that lie on whatever is under them
      for (let i = 0; i < 15; i++) { const a = i * 2.4, w = 0.024 * Math.sqrt(i) * small, p = g.at(Math.cos(a) * w * 0.8, 0.2, Math.sin(a) * w), on = k.flesh.hit(p, [0, -1, 0]) ?? k.flesh.hit(g.at(Math.cos(a) * w * 0.8, -0.03, Math.sin(a) * w), [0, 1, 0]); if (on && on.y > g.at(0, 0, 0).y - 0.05) k.bead('moss', on, [0.024, 0.014 + 0.004 * Math.sin(i * 3), 0.024], g.skin, { rows: 6, cols: 9, warp: (v) => v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 9 + i) * Math.sin(v.z * 8)) }); }
      const toad = (x: number, z: number, h: number, r: number, lean: number) => {
        const a = g.at(x, -0.01, z), b = g.at(x + lean, h, z), m = g.m([x + lean, h - r * 0.22, z], [0, 40, -lean * 420]);
        k.cord('stem', [a, a.clone().lerp(b, 0.5).add(new Vector3(-lean * 0.3, 0, 0)), b], r * 0.26, g.skin, { cols: 8 });
        lathe(k.sink('cap'), [[r * 0.2, r * 0.1], [r * 0.85, r * 0.02], [r, r * 0.06], [r * 0.98, r * 0.2], [r * 0.72, r * 0.6], [r * 0.36, r * 0.8], [0, r * 0.86]], m, g.skin, { cols: k.n(18) });
        for (let i = 0; i < 7; i++) { const q = i * 2.1, w = i ? 0.42 + 0.3 * fr(i * 0.618) : 0, y = 0.86 - 0.62 * w * w - 0.12 * w; k.bead('dot', new Vector3(Math.cos(q) * w * r, y * r, Math.sin(q) * w * r).applyMatrix4(m), r * (0.1 + 0.05 * fr(i * 0.37)), g.skin, { rows: 5, cols: 7 }); }
      };
      toad(-0.012, 0.03 * small, 0.1, 0.05, -0.012);
      toad(0.034 * small, -0.022, 0.062, 0.034, 0.012);
      const root = g.at(-0.035 * small, 0, -0.04), top = g.at(-0.062, 0.105, -0.055);
      k.cord('leaf', [root, root.clone().lerp(top, 0.55).add(new Vector3(0.006, 0.004, 0)), top], 0.0036, g.skin, { cols: 5 });
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.lock(top, new Vector3(Math.cos(a), 0.35, Math.sin(a)), { len: 0.03, wide: 0.0075, thick: 0.3, belly: 0.7, flat: [-Math.sin(a), 0, Math.cos(a)], skin: g.skin, sink: 'petal' }); }
      k.bead('heart', top.clone().add(new Vector3(0, 0.004, 0)), [0.011, 0.008, 0.011], g.skin, { rows: 5, cols: 8 });
      for (const [x, z, a] of [[-0.03, -0.045, 2.4], [0.012, 0.062, 0.7], [0.05, 0.02, 0], [-0.05, 0.012, 3.4]]) k.lock(g.at(x * small, 0, z * small), new Vector3(Math.cos(a), 1, Math.sin(a) * 0.6), { len: 0.055, wide: 0.0095, thick: 0.2, droop: 0.3, belly: 0.4, skin: g.skin, sink: 'leaf' });
    },
  },
  {
    id: 'snail-house', label: 'A house on top', about: 'Two rooms, a stove, and a landlord that moves.', slot: 'back',
    channels: { wall: { kind: 'felt', color: '#efe2c2' }, beam: { kind: 'leather', color: '#6a4529' }, tile: { kind: 'plastic', color: '#b5452f' }, light: { kind: 'glow', color: '#ffd873' }, stone: { kind: 'felt', color: '#8d8a84' } },
    build(k) {
      const g = perch(k, 0.028), w = 0.155, d = 0.135, h = 0.115, rise = 0.082, put = g.put;
      put('stone', [0, 0.004, 0], [w + 0.022, 0.05, d + 0.022]);
      put('wall', [0, 0.026 + h / 2, 0], [w, h, d]);
      // the gables, and the timber in them
      const y0 = 0.026 + h;
      for (const z of [d / 2 - 0.004, -d / 2 + 0.004]) { const s = k.sink('wall'); for (const f of [1, -1]) { const base = s.count, n = new Vector3(0, 0, f).transformDirection(g.m([0, 0, 0])); for (const [x, y] of [[-w / 2, y0], [w / 2, y0], [0, y0 + rise]]) { const p = g.at(x, y, z + 0.003 * f); s.vertex(p, n, p.x * 4, p.y * 4, g.skin); } if (f > 0) s.idx.push(base, base + 1, base + 2); else s.idx.push(base, base + 2, base + 1); } }
      for (const x of [-1, 1]) for (const z of [-1, 1]) put('beam', [x * (w / 2), 0.026 + h / 2, z * (d / 2)], [0.014, h, 0.014]);
      for (const z of [-1, 1]) { put('beam', [0, y0, z * (d / 2 + 0.001)], [w + 0.01, 0.012, 0.012]); put('beam', [0, y0 + rise * 0.46, z * (d / 2)], [0.011, rise * 0.86, 0.01]); }
      for (const x of [-1, 1]) put('beam', [x * (w / 2 + 0.001), y0, 0], [0.012, 0.012, d]);
      // four rows of tiles to a side, each over the one below
      const slope = Math.atan2(rise, w / 2), len = Math.hypot(rise, w / 2) + 0.03;
      for (const x of [-1, 1]) for (let i = 0; i < 4; i++) { const f = (i + 0.5) / 4, u = len * (1 - f), cx = x * Math.cos(slope) * u, cy = y0 + rise + 0.012 - Math.sin(slope) * u; for (let j = 0; j < 5; j++) put('tile', [cx, cy, (j - 2) * (d + 0.05) * 0.2 + (i % 2 ? 0.004 : -0.004)], [len / 4 + 0.012, 0.009, (d + 0.05) * 0.19], [0, 0, x * (-slope / D + 7)]); }
      k.cord('beam', [g.at(0, y0 + rise + 0.017, -d / 2 - 0.028), g.at(0, y0 + rise + 0.019, 0), g.at(0, y0 + rise + 0.017, d / 2 + 0.028)], 0.008, g.skin, { cols: 6 });
      // a door ahead, a window to each side and one over the door, all lit
      put('beam', [0.02, 0.026 + 0.038, d / 2 + 0.002], [0.05, 0.078, 0.01]);
      put('stone', [0.02, 0.018, d / 2 + 0.014], [0.06, 0.016, 0.03]);
      k.bead('light', g.at(0.036, 0.066, d / 2 + 0.01), 0.0045, g.skin, { rows: 5, cols: 6 });
      const pane = (c: V3, size: V3, z: boolean) => { put('light', c, size); const [a, b, e] = size, t = 0.0055; for (const s of [-1, 0, 1]) { put('beam', [c[0], c[1] + (s * b) / 2, c[2]], z ? [a + t, t, e + 0.006] : [a + 0.006, t, e + t]); put('beam', z ? [c[0] + (s * a) / 2, c[1], c[2]] : [c[0], c[1], c[2] + (s * e) / 2], z ? [t, b, e + 0.006] : [a + 0.006, b, t]); } };
      pane([-0.042, 0.092, d / 2 + 0.001], [0.036, 0.04, 0.006], true);
      for (const x of [-1, 1]) pane([x * (w / 2 + 0.001), 0.088, 0], [0.006, 0.044, 0.05], false);
      put('stone', [-0.045, y0 + rise * 0.86, -0.028], [0.03, 0.085, 0.03]);
      put('stone', [-0.045, y0 + rise * 0.86 + 0.045, -0.028], [0.038, 0.011, 0.038]);
    },
  },
  {
    id: 'snail-lantern', label: 'Lantern on a pole', about: 'So that nobody treads on it after dark.', slot: 'back',
    channels: { pole: { kind: 'leather', color: '#6f4a2c' }, iron: { kind: 'metal', color: '#4a4a50' }, pane: { kind: 'glass', color: '#ffe9a8', opacity: 0.35 }, flame: { kind: 'glow', color: '#ffc04a' } },
    build(k) {
      const g = perch(k, 0.02), pts = [g.at(0, 0, -0.03), g.at(0, 0.12, -0.045), g.at(0, 0.24, -0.02), g.at(0, 0.3, 0.05), g.at(0, 0.285, 0.115)], r = 0.036;
      k.cord('pole', pts, 0.0105, g.skin, { cols: 8 });
      for (const y of [0, 0.012, 0.024]) k.cord('iron', Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return g.at(Math.cos(a) * 0.0135, 0.03 + y, -0.0365 - y * 0.12 + Math.sin(a) * 0.0135); }), 0.0045, g.skin, { cols: 6 });
      lathe(k.sink('iron'), [[0.055, -0.03], [0.05, 0.004], [0.02, 0.018], [0, 0.02]], g.m([0, 0.012, -0.031]), g.skin, { cols: k.n(18) });
      // it hangs from the end by a ring
      const c: V3 = [0, 0.185, 0.115], m = g.m(c);
      k.cord('iron', Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return g.at(Math.sin(a) * 0.014, c[1] + 0.086 + Math.cos(a) * 0.014, c[2]); }), 0.0034, g.skin, { cols: 6 });
      lathe(k.sink('iron'), turned([[r * 0.2, r * 2.05], [r * 0.34, r * 1.8], [r * 1.22, r * 1.22], [r * 1.26, r * 1.08], [r * 0.9, r * 1.04]]), m, g.skin, { cols: k.n(18) });
      lathe(k.sink('iron'), [[0, -r * 1.3], [r * 1.05, -r * 1.28], [r * 1.14, -r * 1.05], [r * 0.94, -r * 0.9], [0, -r * 0.88]], m, g.skin, { cols: k.n(18) });
      lathe(k.sink('pane'), [[r * 0.88, -r * 0.95], [r * 1.02, 0], [r * 0.88, r * 1.08]], m, g.skin, { cols: k.n(18) });
      for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * TAU, q = (y: number, w: number) => new Vector3(Math.cos(a) * w * r, y * r, Math.sin(a) * w * r).applyMatrix4(m); k.cord('iron', [q(-0.95, 0.94), q(0, 1.08), q(1.08, 0.94)], 0.0034, g.skin, { cols: 6 }); }
      k.spike('flame', [new Vector3(0, -r * 0.6, 0), new Vector3(0, -r * 0.05, 0), new Vector3(r * 0.08, r * 0.62, 0)].map((v) => v.applyMatrix4(m)), r * 0.42, g.skin, { tip: 0.05, cols: 9, steps: 8 });
      k.bead('flame', new Vector3(0, -r * 0.5, 0).applyMatrix4(m), [r * 0.42, r * 0.36, r * 0.42], g.skin, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'snail-scarf', label: 'Scarf, wound twice', about: 'It is all neck in front, and feels every draught.', slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#3f7f8a' }, stripe: { kind: 'knit', color: '#f2e3bd' } },
    build: (k) => scarf(k, 0.08, 0.072, 0.21),
  },
  {
    id: 'snail-bowler', label: 'Bowler', about: 'It would raise it if it had anything to raise it with.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#33303a' }, ribbon: { kind: 'cloth', color: '#a8553a' } },
    build(k) {
      const a = k.need('hat'), q = a.r * 1.12, m = k.stand('hat', { up: -0.1 * a.r, tilt: -9 }).multiply(new Matrix4().makeRotationZ(-6 * D)), skin = k.on(a.bone), lap = (channel: string, prof: [number, number][]) => lathe(k.sink(channel), prof.map(([x, y]) => [x * q, y * q]), m, skin, { cols: k.n(24), warp: channel === 'felt' ? (p, an) => { const w = Math.hypot(p.x, p.z) / q; if (w > 0.92) p.y += (w - 0.92) * 0.42 * q * Math.abs(Math.cos(an)) ** 1.5; } : undefined });
      lap('felt', [[0.1, 0.02], [0.84, 0], [1.22, 0.04], [1.32, 0.09], [1.34, 0.14], [1.28, 0.16], [1.18, 0.1], [0.88, 0.1], [0.85, 0.2], [0.85, 0.62], [0.72, 0.98], [0.42, 1.2], [0, 1.27]]);
      lap('ribbon', [[0.85, 0.11], [0.92, 0.13], [0.91, 0.36], [0.84, 0.38]]);
      k.bead('ribbon', new Vector3(0.93 * q, 0.25 * q, 0).applyMatrix4(m), [0.07 * q, 0.13 * q, 0.2 * q], skin, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'snail-caps', label: 'Two woolly caps', about: 'One for each eye. They were sold as a pair.', slot: 'head',
    channels: { left: { kind: 'knit', color: '#c8402f' }, right: { kind: 'knit', color: '#3a78a8' }, cuff: { kind: 'knit', color: '#f1e6cb' } },
    build(k) {
      const R = 0.0345 * headOf(k.traits) * k.b('eyes') * 1.13;
      k.sides((s, side) => {
        const skin = k.on(`${side}Cap`), m = new Matrix4().makeRotationZ(-s * 13 * D).multiply(new Matrix4().makeRotationX(-17 * D)).setPosition(new Vector3(...k.j(`${side}Cap`))), put = (channel: string, prof: [number, number][]) => lathe(k.sink(channel), prof.map(([x, y]) => [x * R, y * R]), m, skin, { cols: k.n(18) });
        put(s > 0 ? 'left' : 'right', [[0.86, 0.5], [0.8, 0.72], [0.62, 0.98], [0.36, 1.2], [0.12, 1.32], [0, 1.34]]);
        put('cuff', [[0.78, 0.42], [0.93, 0.36], [1.02, 0.45], [1, 0.6], [0.88, 0.68]]);
        k.bead('cuff', new Vector3(0, 1.46 * R, 0).applyMatrix4(m), 0.26 * R, skin, { rows: 9, cols: 12, warp: (p) => p.multiplyScalar(1 + 0.13 * Math.sin(p.x * 9 + 1) * Math.sin(p.y * 10) * Math.sin(p.z * 9 + 2)) });
      });
    },
  },
  {
    id: 'snail-gentleman', label: 'Monocle and moustache', about: 'For one eye only; the other one manages.', slot: 'face',
    channels: { gold: { kind: 'metal', color: '#d0a23c' }, hair: { kind: 'hair', color: '#4a2f1e' } },
    build(k) {
      const H = headOf(k.traits), h = k.local('Head', H), skin = k.on('LeftCap'), e = new Vector3(...k.j('LeftCap')), r = 0.0345 * H * k.b('eyes'), d = new Vector3(0.2, 0.06, 1).normalize(), x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), c = e.clone().addScaledVector(d, r * 0.72), at = (a: number, w = 1) => c.clone().addScaledVector(x, Math.cos(a) * r * 0.86 * w).addScaledVector(y, Math.sin(a) * r * 0.86 * w);
      k.cord('gold', Array.from({ length: 25 }, (_, i) => at((i / 24) * TAU)), r * 0.105, skin, { cols: 7 });
      const p = at(-0.5, 1.06);
      k.bead('gold', p, r * 0.15, skin, { rows: 5, cols: 7 });
      k.cord('gold', [p, p.clone().add(new Vector3(r * 0.45, -r * 0.9, -r * 0.2)), p.clone().add(new Vector3(r * 0.15, -r * 2, -r * 0.7)), p.clone().add(new Vector3(-r * 0.55, -r * 2.3, -r * 1.3))], r * 0.05, skin, { cols: 5 });
      // two wings of hair from under the nose, waxed, their ends turned up
      k.sides((s) => { const on = (a: number, b: number, z: number, off: number) => { const q = k.flesh.onto(h(a * s, b, z)); return q.p.addScaledVector(q.n, off * H); }, base = on(0.004, -0.012, 0.15, 0.004), pts = [base, on(0.024, -0.017, 0.142, 0.009), on(0.046, -0.02, 0.12, 0.014), on(0.066, -0.006, 0.1, 0.026), on(0.074, 0.016, 0.1, 0.038), on(0.062, 0.027, 0.108, 0.036)]; k.spike('hair', pts, 0.0125 * H, k.on('Head'), { tip: 0.12, cols: 8, steps: 14 }); });
    },
  },
  {
    id: 'snail-flag', label: 'Pennant', about: 'A chequered one, on a whip of a pole. The winner is known in advance.', slot: 'tail',
    channels: { pole: { kind: 'plastic', color: '#e8e2d2' }, flag: { kind: 'cloth', color: '#25252b' }, light: { kind: 'cloth', color: '#f3efe4', ink: false }, strap: { kind: 'rubber', color: '#3b3a40' }, knob: { kind: 'plastic', color: '#d8462f' } },
    build(k) {
      const S = skelOf(k), at = 0.8 * S.long, w = S.thick(at), q = S.on(at, 0, 0), skin = k.skinAt(q.p), P = (y: number, z: number) => q.p.clone().add(new Vector3(0, y, z));
      band(k, 'strap', at, { wide: 0.03, thick: 0.006 });
      k.bead('strap', P(0.004, 0), [Math.max(0.018, w * 0.5), 0.014, 0.02], skin, { rows: 6, cols: 10 });
      k.cord('pole', [P(0, 0), P(0.15, -0.004), P(0.3, -0.018), P(0.42, -0.04)], 0.0048, skin, { cols: 6 });
      k.bead('knob', P(0.426, -0.041), 0.0115, skin, { rows: 6, cols: 9 });
      // blown back, narrower to its end
      const n = 7, at2 = (f: number, h: number) => P(0.335 - 0.012 * f + h * 0.078 * (1 - 0.84 * f), -0.03 - 0.32 * f + 0.014 * (1 - h) * (1 - f)).add(new Vector3(0.03 * Math.sin(f * 7.5) * Math.sqrt(f), 0, 0));
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) sweepBand(k, (i + j) % 2 ? 'light' : 'flag', [0, 0.5, 1].map((t): [Vector3, Vector3] => { const f = (i + t) / n; return [at2(f, 1 - (2 * j) / 3), at2(f, 1 - (2 * (j + 1)) / 3)]; }), () => q.p);
    },
  },
];

registerSpecies({
  id: 'snail', label: 'Snail', about: 'At home wherever it is, and there in good time.', group: 'small', plan: 'serpent', scale: 0.06,
  sliders: {
    long: { label: 'Length', min: 0.8, max: 1.4 }, thick: { label: 'Thickness', min: 0.75, max: 1.35 }, head: { label: 'Head', min: 0.75, max: 1.4 }, stalks: { label: 'Eye stalks', min: 0.5, max: 1.5 }, eyes: { label: 'Eyes', min: 0.7, max: 1.5 },
    shell: { label: 'Shell', min: 0.65, max: 1.45 }, spire: { label: 'Height of the spire', min: 0.4, max: 1.4 }, frill: { label: 'Frills', min: 0.5, max: 1.5 },
  },
  options: { shell: { label: 'Shell', values: ['spiral', 'cone', 'flat', 'none'] }, frill: { label: 'Frills', values: ['none', 'plumes', 'ruffle'] }, look: { label: 'Look', values: ['mild', 'sleepy', 'stern'] }, back: { label: 'Back without a shell', values: ['round', 'keel'] } },
  patterns: ['mottled', 'banded', 'streaked', 'racing', 'plain'],
  colors: { coat: '#b59a6c', shade: '#7d6547', light: '#e6d6ae', mark: '#5b4430', blush: '#d98a78', shell: '#c08a4a', band: '#5e3a22', glow: '#ecd199', lip: '#f1e4c4', eyes: '#6b8f3c', mouth: '#7c3a3c', frill: '#4f86c6', frillTip: '#f2a23a' },
  breeds: {
    garden: { label: 'Garden snail', about: 'Brown and mottled, met on every path after rain.' },
    giant: { label: 'Giant snail', about: 'As big as a shoe, with a tall streaked shell.', size: 2.4, body: { thick: 1.12, head: 0.95, stalks: 0.95, eyes: 0.85, shell: 1.2, spire: 0.5 }, options: { shell: 'cone', look: 'sleepy' }, pattern: 'streaked', colors: { coat: '#8a7256', shade: '#5b4835', light: '#cdb68c', shell: '#d2a766', band: '#6b2f1e', glow: '#efd9a4', lip: '#f3e6cf' } },
    grove: { label: 'Grove snail', about: 'Yellow with chocolate bands, no two of them alike.', size: 0.62, body: { long: 0.94, thick: 0.92, head: 1.08, eyes: 1.12, spire: 1.15 }, pattern: 'banded', colors: { coat: '#cdbd92', shade: '#9b8a62', light: '#f0e6c6', shell: '#f0c545', band: '#4d2a1b', glow: '#f7e08a', lip: '#5a3220', eyes: '#7a5a2a' } },
    ramshorn: { label: 'Ramshorn snail', about: 'A flat coil carried on edge like a wheel; it lives in ponds.', size: 0.5, body: { long: 0.86, thick: 0.84, stalks: 1.25, eyes: 0.95 }, options: { shell: 'flat' }, pattern: 'plain', colors: { coat: '#a04a3e', shade: '#6f2f2c', light: '#d98a72', shell: '#b5502f', band: '#7a2c1e', glow: '#e79a5c', lip: '#f0c08c', eyes: '#c9a23a' } },
    turret: { label: 'Turret snail', about: 'It drags a whole spire behind it.', size: 0.8, body: { long: 1.05, stalks: 0.9, spire: 1.12, shell: 1.05 }, options: { shell: 'cone' }, pattern: 'banded', colors: { coat: '#8f9a92', shade: '#5f6c68', light: '#d5dccb', shell: '#dcc5a8', band: '#8a4f3c', glow: '#f1e4cc', lip: '#f4ecd8', eyes: '#3f7f8a' } },
    racer: { label: 'Racing snail', about: 'Low, lean and red. It has been timed.', size: 0.9, body: { long: 1.2, thick: 0.86, head: 0.94, stalks: 0.8, eyes: 1.12, shell: 0.88, spire: 0.55 }, options: { look: 'stern' }, pattern: 'racing', colors: { coat: '#4e5866', shade: '#2f3743', light: '#aeb9c2', shell: '#c9302a', band: '#f08a24', glow: '#f6e6b8', lip: '#2b2a30', eyes: '#e0b02c' } },
    slug: { label: 'Slug', about: 'It gave up the house and has regretted it in every frost.', size: 1.3, body: { long: 1.36, thick: 1.02, stalks: 0.95, eyes: 0.95 }, options: { shell: 'none', back: 'keel', look: 'sleepy' }, colors: { coat: '#b98c5a', shade: '#94683d', light: '#e5cf9f', mark: '#3f2c20', eyes: '#8a6a34' } },
    seaslug: { label: 'Sea slug', about: 'Rows of fingers down its back, every tip a warning.', size: 0.7, body: { long: 1.18, thick: 0.95, stalks: 0.85, eyes: 1.05 }, options: { shell: 'none', frill: 'plumes' }, pattern: 'plain', colors: { coat: '#e9eef0', shade: '#b9d3e4', light: '#ffffff', mark: '#e8662c', frill: '#3f74c4', frillTip: '#f29a2e', eyes: '#2f6fae', blush: '#f0a58c', mouth: '#a8475a' } },
    dancer: { label: 'Sea dancer', about: 'It swims by its skirt, and knows how it looks.', size: 1.1, body: { long: 1.12, thick: 1, stalks: 0.8, eyes: 1.12 }, options: { shell: 'none', frill: 'ruffle' }, pattern: 'mottled', colors: { coat: '#c9374a', shade: '#97203c', light: '#f3b3a4', mark: '#f4d9c4', frill: '#d94a52', frillTip: '#fbe3cf', eyes: '#f0b83c', blush: '#f6a08c' } },
  },
  skeleton, jawOpen: 9, flesh, paint, fur: null, parts,
  channels: { lip: { kind: 'plastic', color: 'lip' }, door: { kind: 'leather', color: 'band' }, frill: { kind: 'skin', color: 'frill' }, frillTip: { kind: 'skin', color: 'frillTip' } },
  clips: CLIPS, wear: WEAR, bare: ['feet'], manner: { tempo: 0.6 },
  // (the time of a gait goes with the root of its size, and a snail is small: these are its own)
  gaits: { ooze: { ...G, time: 10, stride: 0.42 }, scurry: { ...G, time: 4.2, stride: 0.66 }, tiptoe: { ...G, time: 16, stride: 0.34 }, flutter: { ...G, time: 5.6, stride: 0.8 }, skid: { ...G, time: 6.4, stride: 2.4 } },
  fine: (_x, y, z, k) => { const h = k.j('Head'); return z > h[2] - 0.03 ? 1.7 : y < 0.012 ? 0.4 : 1; },
});
