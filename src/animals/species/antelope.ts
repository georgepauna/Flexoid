import { Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep } from '../../core/math';
import { ball, facing } from '../../core/prims';
import { carried } from '../clips/quadruped';
import { backMap, bark, bell, bough, boughs, brush, clip, clipsOf, crest, drape, flight, fly, go, GOING, gullet, hoop, kneel, leaf, lookAt, loose, M, neckSkin, panel, roar, strand, stud, tape, tassel, thrown, EYE, face, finer, frame, graceful, headBack, headOf, headWays, hooves, Joints, Look, LOOK, paled, scut, skull } from '../cervids';
import { curve, Kit } from '../kit';
import { cloud, edge, noise } from '../paint';
import { APose, blinks, hold, keys, wave } from '../pose';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

/** An impala's bones as it stands, 1.2 m to a unit: 0.77 at the withers. What a leg stands on is the fetlock. */
const JOINTS: Joints = {
  body: [0.64, -0.03], loin: [0.65, -0.135], hips: [0.655, -0.225], chest: [0.64, 0.08],
  neck: [[0.68, 0.188], [0.768, 0.244], [0.855, 0.285], [0.936, 0.312]], head: [1.002, 0.33],
  tail: [[0.71, -0.336], [0.676, -0.39], [0.612, -0.417], [0.536, -0.425], [0.46, -0.426]],
  fore: { x: 0.058, foot: 0.046, blade: [0.72, 0.155], shoulder: [0.545, 0.25], elbow: [0.478, 0.162], wrist: [0.274, 0.171], ball: [0.082, 0.162] },
  hind: { x: 0.06, foot: 0.05, hip: [0.625, -0.252], knee: [0.49, -0.174], hock: [0.312, -0.35], ball: [0.085, -0.336] },
};
const lookOf = (t: Traits): Look => {
  const b = t.body;
  return { ...LOOK, legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: 1.06 * b.head * (1 + 0.16 * t.toon), hang: 38 + 26 * (1 - b.poise), lean: 55 * (b.poise - 1), long: 0.86 * b.muzzle, droop: 0.55 * b.nose, snout: (1 + 0.5 * Math.max(0, b.nose)) * b.snout, roman: b.nose, throat: b.throat, bulk: b.bulk, deep: (0.5 + 0.5 * b.bulk) * (1 + 0.12 * b.hump), belly: b.belly, hump: 0.075 * b.hump, croup: 0.035 * b.rump, bone: 0.45 + 0.55 * b.bone, hoof: b.hooves, ears: b.ears, perk: b.perk, eyes: b.eyes };
};

// ---- horns ----------------------------------------------------------------------------------------------------------------------------------------
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
function horns(k: Kit): void {
  const kind = k.opt('horns'), size = k.b('horns');
  if (kind === 'none' || size < 0.12) return;
  const l = lookOf(k.traits), P = headOf(k.skel, l), root = V(...P(kind === 'hooks' ? 0.012 : 0.0175, 0.03, kind === 'spears' ? 0.05 : 0.046)), S = size * l.head, T = 1.18 * Math.pow(size, 0.6) * l.head;
  const off = (x: number, y: number, z: number) => root.clone().add(V(x * S, y * S, z * S));
  const grown = (r: number, tip = 0.12, pow = 1.4) => (f: number) => r * T * lerp(1, tip, Math.pow(f, pow));
  if (kind === 'lyre') bough(k, { line: [off(0, -0.01, 0), off(0.016, 0.05, -0.036), off(0.062, 0.125, -0.092), off(0.118, 0.215, -0.122), off(0.128, 0.305, -0.105), off(0.104, 0.39, -0.062), off(0.088, 0.44, -0.035)], r: grown(0.0185), rings: 15, deep: 0.2, steps: 60, cols: 10, on: 'horn', pale: [0.25, 0] });
  if (kind === 'ringed') bough(k, { line: [off(0, -0.01, 0), off(0.008, 0.075, -0.036), off(0.024, 0.16, -0.085), off(0.042, 0.245, -0.115), off(0.046, 0.32, -0.112), off(0.038, 0.365, -0.095)], r: grown(0.0178), rings: 16, deep: 0.24, steps: 64, cols: 10, on: 'horn', pale: [0.25, 0] });
  if (kind === 'spears') bough(k, { line: [off(0, -0.01, 0), off(0.022, 0.15, -0.115), off(0.05, 0.31, -0.225), off(0.084, 0.48, -0.325), off(0.105, 0.58, -0.375)], r: grown(0.0165, 0.14, 1.6), rings: 24, deep: 0.17, steps: 84, cols: 9, on: 'horn', pale: [0.3, 0.05] });
  if (kind === 'corkscrew' || kind === 'twist') {
    // a screw that climbs back and out, wide open: two and a half rounds of it, or one
    const big = kind === 'corkscrew', turns = big ? 2.35 : 1.05, len = (big ? 0.56 : 0.4) * S, wind = (big ? 0.062 : 0.045) * S, d = V(big ? 0.36 : 0.22, 1, big ? -0.5 : -0.72).normalize(), x = V(1, 0, 0).addScaledVector(d, -d.x).normalize(), y = new Vector3().crossVectors(d, x), n = Math.round(turns * 14);
    const line = Array.from({ length: n + 1 }, (_, i) => { const v = i / n, q = v * turns * Math.PI * 2 + (big ? 2.6 : 2.4), w = wind * smoothstep(0, 0.22, v) * (1 - 0.45 * v); return root.clone().addScaledVector(d, len * v - 0.01 * S).addScaledVector(x, Math.cos(q) * w).addScaledVector(y, Math.sin(q) * w); });
    bough(k, { line, r: grown(big ? 0.0225 : 0.0215, 0.1, 1.25), screw: turns, keel: 0.32, furrow: 0.03, steps: n * 2, cols: 12, on: 'horn', pale: [0.35, big ? 0.75 : 1] });
  }
  if (kind === 'hooks') {
    // a boss over the brow, out to the sides, down, and up again in a hook
    bough(k, { line: [off(-0.006, 0.006, -0.004), off(0.04, 0.012, 0.004), off(0.095, -0.012, 0.012), off(0.15, -0.012, 0.016), off(0.182, 0.035, 0.014), off(0.17, 0.095, 0.006), off(0.138, 0.13, -0.002)], r: (f) => T * 0.0305 * lerp(1, 0.1, Math.pow(f, 0.85)), furrow: 0.05, furrows: 4, steps: 26, cols: 11, on: 'horn', pale: [0.4, 0] });
  }
  if (kind === 'prongs') {
    // a flat blade with a prong ahead and a hook at its end
    const line = [off(0, -0.01, 0), off(0.012, 0.06, -0.002), off(0.028, 0.13, -0.004), off(0.036, 0.2, -0.016), off(0.03, 0.255, -0.048), off(0.02, 0.268, -0.075)], c = curve(line);
    bough(k, { line, r: (f) => { const w = T * lerp(0.0215, 0.0045, Math.pow(f, 1.2)); return [w * lerp(0.62, 1, f), w * (1 + 0.45 * Math.exp(-(((f - 0.4) / 0.14) ** 2)))]; }, furrow: 0.05, steps: 22, cols: 11, on: 'horn', pale: [0.15, 0.35] });
    const a = c(0.4), d = V(0.12, 0.55, 1).normalize();
    bough(k, { line: [0, 0.35, 0.7, 1].map((v) => a.clone().addScaledVector(d, 0.062 * S * v).add(V(0, 0.03 * S * v * v, 0))), r: (f) => { const w = T * 0.0155 * (1 - 0.86 * Math.pow(f, 1.3)); return [w * 0.62, w]; }, steps: 6, cols: 9, on: 'horn', pale: [0.2, 0.4] });
  }
  if (kind === 'curls') bough(k, { line: [off(0, -0.01, 0), off(0.012, 0.05, -0.016), off(0.042, 0.112, -0.05), off(0.074, 0.172, -0.07), off(0.07, 0.226, -0.056), off(0.034, 0.25, -0.03), off(0.006, 0.236, -0.014)], r: grown(0.0175, 0.12, 1.3), rings: 11, deep: 0.22, steps: 48, cols: 10, on: 'horn', pale: [0.25, 0] });
  if (kind === 'spikes') bough(k, { line: [off(0, -0.01, 0), off(0.004, 0.05, -0.022), off(0.008, 0.115, -0.044)], r: grown(0.0125, 0.12, 1.3), rings: 5, deep: 0.18, steps: 22, cols: 9, on: 'horn', pale: [0.25, 0.05] });
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
interface Seat { knee: number; hock: number; axis: number; rump: number; flank: number; tail: [number, number]; withers: number; elbow: number; top: number; throat: Vector3; neck: Vector3; root: Vector3; long: number; face(y: number, z: number): [number, number] }
const seats = new WeakMap<Traits, Seat>();
function seat(t: Traits): Seat {
  let s = seats.get(t);
  if (!s) {
    const l = lookOf(t), S = graceful(JOINTS, l), at = (n: string) => S.at[S.index[n]], neck = at('Head').clone().sub(at('Neck1')), way = neck.clone().normalize();
    seats.set(t, (s = { knee: at('LeftHand').y, hock: at('LeftFoot').y, axis: at('Body').y - 0.02, rump: at('Hips').z, flank: at('LeftShin').z + 0.03, tail: [at('Tail1').y, at('Tail1').z], withers: at('Chest').z + 0.04, elbow: at('LeftForearm').z, top: at('Chest').y + 0.12, neck: way, throat: new Vector3(0, -way.z, way.y), root: at('Neck1'), long: neck.length(), face: headBack(S, l) }));
  }
  return s;
}

// ---- its hair --------------------------------------------------------------------------------------------------------------------------------------
/** A tuft at the end of a thin tail, a horse's tail on an oryx, a flick of black on a gazelle. */
function tailHair(k: Kit): void {
  const kind = k.opt('tail'), L = 0.55 + 0.45 * k.b('tail');
  if (kind === 'flowing') brush(k, { n: 34, from: 0.3, len: 0.17 * L, wide: 0.0135, spread: 0.24, thin: 0.15 });
  else if (kind === 'tufted') brush(k, { n: 22, from: 0.68, len: 0.1 * L, wide: 0.0125, spread: 0.3 });
  else brush(k, { n: 22, from: 0.15, len: 0.05 * L, wide: 0.0105, spread: 0.34 });
}
/** The mane: a brush that stands on the ridge of the neck, or (a gnu's) one so long that it falls to both sides. */
function mane(k: Kit, l: Look): void {
  const much = k.b('mane'), c = crest(k, l), skin = neckSkin(k), trunk = k.chain(['Chest', 'Neck1']), hang = smoothstep(0.8, 1.2, much), n = Math.round(26 + 34 * hang), J = new Vector3();
  if (much > 0.05) for (let i = 0; i < n; i++) for (const s of hang > 0.3 ? [1, -1] : [0]) {
    const f = lerp(-0.02, 0.985, (i + 0.4 * hash(i * 3.1)) / n), { p, up, on } = c(Math.max(0, f)), side = s || (i % 2 ? 0.35 : -0.35), len = (0.022 + 0.04 * much) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, f * 0.8 + 0.22))) * (1 + 0.9 * hang) * (0.8 + 0.4 * hash(i * 7.7 + s));
    const at = p.clone().addScaledVector(up, -0.004).add(J.set(side * 0.006, 0, 0)), d = up.clone().multiplyScalar(lerp(1, 0.42, hang)).add(J.set(side * lerp(0.2, 0.85, hang), 0, 0)).addScaledVector(on, -0.42).add(new Vector3(0, -0.55 * hang, 0));
    k.coat('mane', (sink) => strand(k, sink, at, d, len, 0.0125, f < 0.03 ? trunk : skin, 0.35 * hang), p.clone().add(J.set(side * 0.01, 0, 0)), 1.25);
  }
  // hair under the neck, from the chin down
  const b = k.b('beard'), g = gullet(k, l), long = k.opt('horns') === 'hooks', P = headOf(k.skel, l), up = headWays(l).up, rows = long ? 40 : 26;
  const tuft = (i: number, p: Vector3, out: Vector3, s: number, len: number, on: Parameters<typeof strand>[6]) => k.coat('beard', (sink) => strand(k, sink, p.clone().addScaledVector(out, -0.005).add(J.set(s * 0.014, 0, 0)), V(s * 0.25, -1, -0.12).addScaledVector(out, 0.35), len * (0.8 + 0.4 * hash(i * 9.1)), long ? 0.0165 : 0.0125, on), p.clone().add(J.set(s > 0 ? 0.035 : -0.035, 0.02, 0)), 1.2);
  if (b > 0.05) for (let i = 0; i < rows; i++) { const f = lerp(long ? 0.1 : -0.05, 0.92, (i + 0.5 * hash(i * 5.3)) / rows), h = g(Math.max(0, f)); if (h) tuft(i, h.p, h.out, ((i % 3) - 1) * 0.5, (0.03 + 0.055 * b) * (0.65 + 0.35 * Math.sin(Math.PI * f)), skin); }
  if (b > 0.05 && long) for (let i = 0; i < 16; i++) { const v = lerp(0.035, 0.17, i / 15), p = k.flesh.hit(P(0, -0.01, v), up.clone().negate(), 0.2); if (p) tuft(i + 60, p, up.clone().negate(), ((i % 3) - 1) * 0.6, (0.025 + 0.045 * b) * (1.1 - 2.6 * v), k.on('Head')); }
  // a dik-dik raises a tuft between its horns
  if (k.opt('horns') === 'spikes') for (let i = 0; i < 14; i++) { const x = ((i % 5) - 2) * 0.0052, a = V(...P(x, 0.03, 0.02 + 0.0032 * i)); k.coat('mane', (sink) => strand(k, sink, a, up.clone().add(V(x * 26, 0.2, -0.45)), 0.055 * l.head * (0.75 + 0.5 * hash(i)), 0.0088 * l.head, k.on('Head')), a.clone(), 1.3); }
}
/** The bones of the fan on a springbok's back, on the ridge from the loin to the tail: made taller they raise it. */
const FAN: [string, string, number, number, number][] = [['Fan1', 'Loin', 0.045, 0.073, 0.018], ['Fan2', 'Loin', -0.03, 0.08, 0.027], ['Fan3', 'Hips', -0.02, 0.086, 0.034]];
function fan(k: Kit): void {
  if (k.opt('fan') !== 'yes') return;
  // (each hair starts at the height of its bone, in the skin: what is stretched from there stays rooted)
  const bones = FAN.map(([n]) => k.j(n)), zs = bones.map((b) => b[2]), rows = 20;
  for (let i = 0; i < rows; i++) for (const s of [-1, 0, 1]) {
    const z = lerp(zs[0] + 0.035, zs[2] - 0.05, (i + (s ? 0.5 : 0)) / rows), b = zs.reduce((m, v, j) => (Math.abs(v - z) < Math.abs(zs[m] - z) ? j : m), 0);
    k.coat('fan', (sink) => strand(k, sink, V(s * 0.008, bones[b][1] - 0.001, z), V(s * 0.08, 0.26, -1), 0.05 * (0.62 + 0.38 * Math.sin((Math.PI * (i + 1)) / (rows + 1))), 0.0105, k.on(FAN[b][0])), V(s * 0.02, bones[b][1], z), 1.05);
  }
}

// ---- what only antelopes do --------------------------------------------------------------------------------------------------------------------------
/** The fan raised, `k` of the way. */
const spread = (p: APose, k: number): void => { for (const [n] of FAN) if (p.skel.has(n)) p.scales.set(n, [1 + 1.1 * k, 1 + 6 * k, 1 + 0.2 * k]); };
const CLIPS: Record<string, AnimalClip | null> = {
  Call: clip('Call', 'voice', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    const horns = a.options.horns;
    if (horns === 'lyre') { roar(p, t * (3.4 / 2.6), a); return; }
    if (horns === 'hooks') {
      // a gnu says its own name, over and over, with a nod for each
      const at = [0.35, 0.85, 1.35, 1.85], v = at.reduce((m, s) => Math.max(m, hold(t, s, s + 0.07, s + 0.18, s + 0.36)), 0), w = at.reduce((m, s) => Math.max(m, hold(t, s - 0.22, s - 0.08, s - 0.05, s + 0.06)), 0), k = hold(t, 0, 0.3, 2.1, 2.6);
      p.neck({ up: 10 * k - 7 * w + 10 * v }).head({ up: 12 * k + 13 * v - 6 * w });
      p.jaw(18 * v);
      p.spine({ arch: 4 * w - 5 * v });
      p.y += 0.012 * v;
      p.ears({ back: 14 * v });
      p.tail({ left: 24 * wave(t * 1.2) * k, up: 14 * k });
      p.blink(0.3 * v);
      return;
    }
    // the others whistle through the nose, as an alarm: short, and with the whole body
    bark(p, t, a, [0.45, 0.95, 1.7], 11);
    spread(p, hold(t, 0.3, 0.5, 2, 2.5));
  }, { marks: { call: 0.4 } }),
  Pronk: clip('Bounce on stiff legs', 'tricks', 1.15, true, (p, t, _u, a) => {
    carried(p, a, 0.8);
    // all four feet down together and up together, the back round, the head low, the legs like stilts; the higher, the less any cat will try
    const down = 0.25, g = t < down ? Math.sin((Math.PI * t) / down) : 0, r = thrown(t, down, 1.15), k = hold(t, down - 0.02, down + 0.06, 1.09, 1.15), v = clamp((t - down) / 0.9, 0, 1), top = hold(t, 0.32, 0.55, 0.88, 1.08);
    p.y += -0.13 * g + flight(a, 0.9, 1.7) * r;
    p.up += t < down ? lerp(-5, 5, smoothstep(0, down, t)) : 5 * Math.cos(Math.PI * v);
    p.spine({ arch: 6 * g + 17 * top });
    p.neck({ up: 5 - 24 * top }).head({ up: 4 - 8 * top });
    for (const l of p.skel.legs) {
      const fore = l.kind === 'fore', reach = t < down ? lerp(0.2, -0.2, t / down) : keys(t, [[down, -0.2], [0.42, -0.17], [0.7, fore ? -0.1 : 0.02], [1.0, 0.18], [1.15, 0.2]]);
      fly(p, a, l.id, k, { ahead: reach, up: (fore ? 0.02 : -0.05) * top, curl: 44 * k, tip: t < 0.6 ? 34 * smoothstep(0.16, down, t) - 16 * g : 0 });
    }
    spread(p, 0.45 + 0.55 * top);
    p.tail({ up: 48 + 30 * top });
    p.ears({ back: 12 + 22 * top });
  }, { speed: 1.6, marks: { land: 0, leap: 0.25 } }),
  Cavort: clip('Buck and kick', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a, 0.5);
    // the heels thrown up behind, one way and the other, and the head shaken at the world
    for (const [t0, s] of [[0.15, 1], [1.35, -1]] as const) {
      const w = hold(t, t0 - 0.14, t0, t0 + 0.04, t0 + 0.16), k = hold(t, t0 + 0.04, t0 + 0.24, t0 + 0.34, t0 + 0.62), kick = hold(t, t0 + 0.14, t0 + 0.28, t0 + 0.33, t0 + 0.5), land = hold(t, t0 + 0.54, t0 + 0.64, t0 + 0.68, t0 + 0.9);
      p.y += -0.08 * w + 0.13 * k - 0.05 * land;
      p.up += 5 * w - 27 * k + 3 * land;
      p.left += 11 * s * k;
      p.x += 0.05 * s * k;
      p.spine({ arch: 11 * w - 5 * k, left: -11 * s * k, twist: 7 * s * k });
      p.hips(-9 * kick, 0, 10 * s * k);
      p.neck({ up: 8 * w - 15 * k, left: 18 * s * k }).head({ up: -13 * k, tilt: 24 * s * hold(t, t0 + 0.1, t0 + 0.3, t0 + 0.4, t0 + 0.75), left: 8 * s * k });
      if (k > 0) { fly(p, a, 'H', k, { ahead: 0.12 * k - 0.62 * kick, up: 0.1 * k + 0.22 * kick, curl: 40 * k, flex: 30 * (k - kick) * (k > kick ? 1 : 0) }); p.leg('F', { ahead: 0.16 * k }); }
      p.jaw(8 * k);
    }
    p.tail({ up: 70 * hold(t, 0.1, 0.3, 2.1, 2.4), left: 30 * wave(u * 3), wave: 14, at: u * 3 });
    p.ears({ back: 24 });
    spread(p, 0.8 * hold(t, 0.1, 0.35, 2, 2.35));
  }),
  HornSpar: clip('Fence with horns, on its knees', 'tricks', 3.2, true, (p, _t, u, a) => {
    carried(p, a);
    // down on the wrists, horn against horn along the ground, a shove and a wrench
    const s = 0.5 + 0.5 * wave(u * 2), w = wave(u);
    kneel(p, a, 1);
    p.z += 0.03 + 0.06 * s;
    p.neck({ up: -26 - 0.7 * M(a).neck - 5 * s, left: 11 * w }).head({ up: -26 + 6 * s, tilt: 26 * wave(u + 0.06), left: -7 * w });
    p.x += 0.04 * w;
    p.spine({ left: 6 * w, arch: 5 * s });
    p.shift('HL', { ahead: -0.1 + 0.03 * s, out: 0.05, tip: 14 * s }).shift('HR', { ahead: 0.06, out: 0.06 });
    p.ears({ back: 44 });
    p.tail({ up: 26, left: 24 * wave(u * 3), wave: 8, at: u * 2 });
    p.jaw(4 * s);
    p.blink(0.45);
  }),
  Jink: clip('Flee in zigzags', 'tricks', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    // four strides: hard over to one side, and hard over to the other, before anything can follow
    const v = (u * 4) % 1, s = wave(u), lead = wave(u + 0.06);
    p.neck({ up: -8 - M(a).neck * 0.4 }).head({ up: 11 });
    go(p, a, 'gallop', v);
    p.roll += -15 * s;
    p.left += 13 * lead;
    p.y -= 0.05 * Math.abs(s);
    for (const l of p.skel.legs) p.legs[l.id].out += -0.11 * s * l.side;
    p.spine({ left: 9 * lead });
    p.neck({ left: 15 * lead }).head({ tilt: 9 * s, left: 6 * lead });
    p.level(0.72);
    p.tail({ up: 70, left: -26 * lead });
    p.ears({ back: 34 });
    p.jaw(6);
    spread(p, 0.5);
  }, { strides: 4 }),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const BOTH = ['antelope', 'deer'];
const heads = (k: Kit) => { const l = lookAt(k), P = headOf(k.skel, l), w = headWays(l); return { l, P: (x: number, b: number, a: number) => V(...P(x, b, a)), ...w, hs: l.head, H: k.on('Head') }; };
/** Beads side by side on a line of places: `pick` names the channel of each. */
const string = (k: Kit, pts: Vector3[], r: number, pick: (i: number, n: number) => string, skin: (p: Vector3) => Skin, closed = false): void => {
  let long = 0;
  const line = closed ? [...pts, pts[0]] : pts, at = line.map((p, i) => (long += i ? p.distanceTo(line[i - 1]) : 0)), n = Math.max(3, Math.round(long / (r * 1.9)));
  for (let i = 0, j = 0; i < n; i++) { const d = (long * (i + (closed ? 0 : 0.5))) / n; while (j < line.length - 2 && at[j + 1] < d) j++; const p = line[j].clone().lerp(line[j + 1], (d - at[j]) / (at[j + 1] - at[j] || 1)); k.bead(pick(i, n), p, r, skin(p), { rows: 4, cols: 6 }); }
};
const BEADS = { red: { kind: 'plastic', color: '#c8322b' }, white: { kind: 'plastic', color: '#f3ecdc' }, blue: { kind: 'plastic', color: '#2c62a8' }, sun: { kind: 'plastic', color: '#e9a92f' }, dark: { kind: 'plastic', color: '#28211f' } } as const, METAL = { kind: 'metal', color: '#c9a24e' } as const;
const GEAR: WearDef[] = [
  {
    id: 'antelope-beads', label: 'Beaded collar', slot: 'neck', about: 'Six rows of glass beads that widen towards the breast, with a brass sun and drops on threads.', for: BOTH,
    channels: { ...BEADS, brass: METAL, band: { kind: 'leather', color: '#6b3a24' } },
    build(k) {
      const n = ['Neck1', 'Neck2', 'Neck3', 'Neck4'].map((b) => V(...k.j(b))), c = curve(n), S = Math.sqrt(k.need('neck').r / 0.045), r = 0.0058 * S, rows = 6, skin = k.skinAt, name = ['red', 'white', 'blue', 'sun', 'red', 'white'], other = ['white', 'dark', 'sun', 'red', 'dark', 'blue'];
      const way = c(0.5).sub(c(0.3)).normalize().add(V(0, 0.1, 0)).normalize(), at = (i: number) => c(0.42).addScaledVector(way, -i * r * 1.72);
      const all = Array.from({ length: rows }, (_, i) => k.ring(at(i), way, 32, r * 0.75 + 0.0045 * S));
      for (const i of [0.5, 2.5, 4.5]) k.strap('band', at(i), way, { wide: r * 3.5, thick: 0.003 * S, off: 0.001, skin, cols: 32 });
      all.forEach((ring, i) => string(k, ring.map((q) => q.p), r, (j) => ((j + (i % 2)) % 6 < (i % 3 ? 2 : 3) ? other[i] : name[i]), skin, true));
      // the sun under the throat, and threads that hang from the last row
      const last = all[rows - 1], mid = last[16], sk = skin(mid.p), sun = mid.p.clone().addScaledVector(mid.n, r * 0.7).add(V(0, -0.012 * S, 0));
      stud(k, 'brass', { p: sun, n: mid.n }, 0.0165 * S, sk, 0.35);
      hoop(k, 'brass', sun, mid.n, 0.0205 * S, 0.0026 * S, sk);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, x = V(1, 0, 0), y = new Vector3().crossVectors(mid.n, x).normalize(); k.bead(i % 2 ? 'red' : 'white', sun.clone().addScaledVector(x, Math.cos(a) * 0.0265 * S).addScaledVector(y, Math.sin(a) * 0.0265 * S), 0.0042 * S, sk, { rows: 4, cols: 6 }); }
      for (let i = -6; i <= 6; i++) { if (Math.abs(i) < 2) continue; const q = last[(16 + i + 32) % 32], len = (0.046 - 0.0035 * Math.abs(i)) * S, s0 = skin(q.p), p = (v: number) => { const e = q.p.clone().add(V(0, -r - len * v, 0)), o = k.flesh.onto(e); return e.clone().sub(o.p).dot(o.n) < 0.007 ? o.p.addScaledVector(o.n, 0.007) : e; }; for (let j = 0; j < 5; j++) k.bead(['white', 'blue', 'white', 'red', 'sun'][j], p(j / 4), r * (j === 4 ? 1.05 : 0.62), s0, { rows: 4, cols: 6 }); }
    },
  },
  {
    id: 'antelope-cloth', label: 'Painted cloth', slot: 'back', about: 'Bark cloth painted with a sun and its waves, cowries along the hem, held by a cord round the breast.', for: BOTH,
    channels: { cloth: { kind: 'cloth', color: '#d99a3c' }, dark: { kind: 'cloth', color: '#3a2320' }, red: { kind: 'cloth', color: '#b23a26' }, pale: { kind: 'cloth', color: '#f3e6c8' }, shell: { kind: 'plastic', color: '#f6efe2' }, slit: { kind: 'leather', color: '#6d5243' }, cord: { kind: 'braid', color: '#8a5a34' }, thread: { kind: 'felt', color: '#7a2a20' } },
    build(k) {
      const W = k.need('saddle').r / 0.1, z1 = k.j('Hips')[2] - 0.02, z2 = k.j('Chest')[2] + 0.035, m = backMap(k, z1 - 0.02, z2 + 0.03, 12), H = 0.2 * W, T = 0.0068 * W, skin = drape(k), L = z2 - z1, u0 = 0.5;
      // (it falls lower in the middle, in one long curve)
      const low = (u: number) => H * (0.72 + 0.34 * Math.sin(Math.PI * u)), lay = (u: number, v: number, up: number): [number, number, number] => [lerp(z1, z2, u), v * low(u), up + 0.0016 * Math.sin(u * 26) * Math.abs(v)];
      panel(k, m, 'cloth', (a, b) => lay(a, lerp(-1, 1, b), T), 20, 34, T, { hang: true, hem: 'dark', hemWide: 0.0038 * W, skin });
      for (const s of [1, -1]) {
        panel(k, m, 'dark', (a, b) => lay(a, s * lerp(0.8, 0.97, b), T * 1.3), 20, 4, T * 0.6, { hang: true, skin });
        // lozenges of pale and red in the dark band
        for (let i = 0; i < 11; i++) { const c = (i + 0.5) / 11; panel(k, m, i % 2 ? 'red' : 'pale', (a, b) => { const x = (a + b - 1) * 0.036, y = (a - b) * 0.062; return lay(c + x, s * (0.885 + y), T * 1.55); }, 3, 3, T * 0.5, { hang: true, skin }); }
        // the sun: a disc, a ring, twelve rays; waves on both sides of it
        const v0 = 0.46, R = 0.026 * W, on = (x: number, y: number, up: number): [number, number, number] => [lerp(z1, z2, u0) + x, s * v0 * low(u0) + s * y, up];
        panel(k, m, 'red', (a, b) => { const f = b * R, q = a * Math.PI * 2; return on(Math.cos(q) * f, Math.sin(q) * f, T * 1.5); }, 16, 3, 0.0004, { hang: true, skin });
        panel(k, m, 'pale', (a, b) => { const f = lerp(0.42, 0.62, b) * R, q = a * Math.PI * 2; return on(Math.cos(q) * f, Math.sin(q) * f, T * 1.72); }, 16, 1, 0.0004, { hang: true, skin });
        for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; panel(k, m, i % 2 ? 'red' : 'dark', (a, b) => { const f = lerp(1.18, i % 2 ? 1.85 : 1.6, a) * R, w = (b - 0.5) * 0.42 * R * (1 - a * 0.92); return on(Math.cos(q) * f - Math.sin(q) * w, Math.sin(q) * f + Math.cos(q) * w, T * 1.5); }, 3, 2, 0.0006, { hang: true, skin }); }
        for (const e of [-1, 1]) for (let j = 0; j < 3; j++) { const pts = Array.from({ length: 11 }, (_, i) => { const [z, d, up] = lay(u0 + e * (0.27 + 0.075 * j) + 0.017 * Math.sin(i * 1.55), s * lerp(0.1, 0.72, i / 10), T * 1.35), q = m.at(z, d, true); return q.p.addScaledVector(q.n, up); }); tape(k, j === 1 ? 'red' : 'dark', pts, { wide: 0.0068 * W, thick: 0.0016, off: 0, free: true, skin, n: 24, trunk: false }); }
        // cowries along the hem, and threads between them
        const hem = (u: number) => { const [z, d, up] = lay(u, s * 1.0, T * 1.05), q = m.at(z, d, true); return { p: q.p.addScaledVector(q.n, up), n: q.n }; };
        for (let i = 0; i < 13; i++) { const q = hem((i + 0.5) / 13), sk = skin(q.p), c = q.p.clone().addScaledVector(q.n, 0.003 * W); ball(k.sink('shell'), facing(c, q.n, [0.0068 * W, 0.0098 * W, 0.0052 * W]), sk, { rows: 6, cols: 9 }); ball(k.sink('slit'), facing(c.clone().addScaledVector(q.n, 0.0046 * W), q.n, [0.0014 * W, 0.0072 * W, 0.0012 * W]), sk, { rows: 4, cols: 6 }); }
        for (let i = 0; i < 40; i++) { const q = hem((i + 0.5) / 40); strand(k, k.sink('thread'), q.p.clone().addScaledVector(q.n, -T * 0.4), V(0.1 * s, -1, 0.1 * Math.sin(i * 2.3)), (0.03 + 0.006 * hash(i)) * W, 0.0042 * W, skin(q.p)); }
      }
      // a twisted cord round the breast, tied to its two front corners, and one under the belly
      const sh = k.j('LeftUpperArm'), y = sh[1] + 0.035, f = k.flesh.hit([0, y, sh[2]], [0, 0, 1], 0.5, true), corner = (s: number) => { const [z, d, up] = lay(0.985, s * 0.62, T), q = m.at(z, d, true); return q.p.addScaledVector(q.n, up); };
      if (f) { const a = corner(1), b = corner(-1), mid = (q: Vector3) => k.flesh.onto(V(q.x * 0.9, lerp(q.y, y, 0.6), lerp(q.z, f.z, 0.55))), l = [a, ...[mid(a)].map((q) => q.p.addScaledVector(q.n, 0.007)), f.clone().add(V(0, 0, 0.007)), ...[mid(b)].map((q) => q.p.addScaledVector(q.n, 0.007)), b], sk = loose(k); for (const e of [0, 1]) { const line = curve(l), N = 60; sweep(k.sink('cord'), Array.from({ length: N + 1 }, (_, i) => { const p = line(i / N), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return p.addScaledVector(n, 0.0022 * W * Math.cos(i * 1.2 + e * Math.PI)).add(V(0, 0.0022 * W * Math.sin(i * 1.2 + e * Math.PI), 0)); }), 0.0034 * W, sk, { cols: 6, caps: true }); } k.bead('shell', f.clone().add(V(0, 0, 0.013 * W)), [0.0105 * W, 0.013 * W, 0.008 * W], sk(f), { rows: 7, cols: 10 }); for (const e of [-1, 1]) strand(k, k.sink('thread'), f.clone().add(V(e * 0.004, -0.01 * W, 0.013 * W)), V(e * 0.3, -1, 0.15), 0.05 * W, 0.0062 * W, sk(f)); }
      const g = k.need('girth'); k.strap('cord', [0, g.at.y, lerp(z1, z2, 0.62)], [0, 0, 1], { wide: 0.013 * W, thick: 0.0062 * W, round: true, off: 0.001, arc: [112, 248] });
    },
  },
  {
    id: 'antelope-rings', label: 'Horn rings', slot: 'head', about: 'Gold on both horns, a chain of small discs between them, and a red tassel at each side.', for: BOTH,
    channels: { gold: { kind: 'metal', color: '#dfb04a' }, stone: { kind: 'plastic', color: '#2f8f8a' }, tassel: { kind: 'felt', color: '#b8302a' } },
    build(k) {
      const { hs, H, P, l } = heads(k), all = boughs.get(k), one = (s: number) => all?.find((b) => b.side === s);
      if (!all?.length) {
        // no horns: rings in the ears
        k.sides((s, side) => { const e = V(...k.j(side + 'Ear')), t = V(...k.j(side + 'Ear2')), w = t.clone().sub(e).normalize(), sk = k.on(side + 'Ear'); for (const f of [0.05, 0.3]) { const c = e.clone().lerp(t, f + 0.12); hoop(k, 'gold', c, w, (0.0175 + 0.007 * f * 3) * hs * l.ears, 0.0034 * hs, sk, 0.72); } tassel(k, 'tassel', 'gold', e.clone().add(V(s * 0.012 * hs, -0.018 * hs, 0.004)), 0.05 * hs, 0.0085 * hs, sk); });
        const c = P(0, 0.047, 0.066); stud(k, 'gold', { p: c, n: headWays(l).up }, 0.0125 * hs, H, 0.35);
        return;
      }
      k.sides((s) => {
        const b = one(s);
        if (!b) return;
        const long = b.line(0).distanceTo(b.line(0.5)) * 2, at = (d: number) => Math.min(0.7, (d * hs) / Math.max(0.05, long)), way = (f: number) => b.line(f + 0.02).sub(b.line(Math.max(0, f - 0.02))).normalize();
        // three broad ones at the root, two fine ones further up, a stone set in the middle one
        for (const [d, w] of [[0.03, 0.0052], [0.046, 0.0062], [0.062, 0.0052], [0.115, 0.0036], [0.128, 0.0036]]) { const f = at(d), r = Math.min(b.r(f), 0.034 * hs); hoop(k, 'gold', b.line(f), way(f), r + 0.0022 * hs, [0.0034 * hs, w * hs], H); }
        const f = at(0.046), n = V(0, 0.15, 1).addScaledVector(way(f), -way(f).dot(V(0, 0.15, 1))).normalize(); stud(k, 'stone', { p: b.line(f).addScaledVector(n, Math.min(b.r(f), 0.034 * hs) + 0.004 * hs), n }, 0.0075 * hs, H, 0.6);
        const g = at(0.115), o = b.line(g).add(V(s * (Math.min(b.r(g), 0.03 * hs) + 0.004 * hs), -0.004 * hs, 0)); tassel(k, 'tassel', 'gold', o, 0.06 * hs, 0.0092 * hs, H);
      });
      const a = one(1), b = one(-1);
      if (a && b) {
        // the chain hangs in a bow from one to the other
        const f = Math.min(0.5, (0.062 * hs) / Math.max(0.05, a.line(0).distanceTo(a.line(0.5)) * 2)), p = a.line(f).add(V(0, 0, a.r(f) * 0.9)), q = b.line(f).add(V(0, 0, b.r(f) * 0.9)), w = p.x - q.x, sag = Math.min(0.04 * hs, w * 0.42), N = 26, line = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, e = p.clone().lerp(q, u); e.y -= sag * 4 * u * (1 - u); const on = k.flesh.onto(e); return e.clone().sub(on.p).dot(on.n) < 0.006 * hs ? on.p.addScaledVector(on.n, 0.006 * hs) : e; });
        sweep(k.sink('gold'), line, 0.0018 * hs, H, { cols: 5, caps: true });
        for (let i = 3; i < N; i += 4) { const e = line[i]; stud(k, 'gold', { p: e.clone().add(V(0, -0.008 * hs, 0.002)), n: V(0, 0.35, 1).normalize() }, 0.0072 * hs * (i === 13 ? 1.6 : 1), H, 0.25); }
      }
    },
  },
  {
    id: 'antelope-anklets', label: 'Dancer\'s anklets', slot: 'feet', about: 'Beads, bells and a skirt of raffia round every leg: it sounds before it is seen.', for: BOTH,
    channels: { ...BEADS, raffia: { kind: 'straw', color: '#d8b866' }, brass: METAL, slit: { kind: 'leather', color: '#2a1a14' } },
    build(k) {
      k.sides((s, side) => {
        for (const [up, low, f] of [['Hand', 'Paw', 0.2], ['Foot', 'Toe', 0.26]] as const) {
          const a = V(...k.j(side + up)), b = V(...k.j(side + low)), way = a.clone().sub(b).normalize(), skin = k.on(side + up), c = a.clone().lerp(b, f), S = clamp(lookAt(k).bone, 0.8, 1.4), r = 0.0048 * S, ring = (d: number, off: number) => k.ring(c.clone().addScaledVector(way, d), way, 16, off, true).map((q) => (q.p.distanceTo(c) > 0.06 * S ? { p: c.clone().addScaledVector(q.n, 0.02), n: q.n } : q));
          for (let i = 0; i < 4; i++) string(k, ring(-i * r * 1.8, r * 0.7).map((q) => q.p), r, (j) => [['red', 'white'], ['sun', 'dark'], ['blue', 'white'], ['red', 'sun']][i][j % 3 ? 0 : 1], () => skin, true);
          const e = ring(-3.6 * r * 1.8, 0.002);
          for (let i = 0; i < 30; i++) { const q = e[i % 16]; strand(k, k.sink('raffia'), q.p.clone().addScaledVector(way, 0.008), q.n.clone().multiplyScalar(0.34 + 0.16 * hash(i)).addScaledVector(way, -1), (0.052 + 0.02 * hash(i * 3.1)) * S, 0.0058 * S, skin); }
          for (const j of [1, 6, 11]) bell(k, 'brass', 'slit', { p: e[j].p.clone().addScaledVector(e[j].n, 0.004), n: e[j].n.clone().add(V(0, -0.3, 0)).normalize() }, 0.0088 * S, skin);
          void s;
        }
      });
    },
  },
  {
    id: 'antelope-browband', label: 'Browband and cheek tassels', slot: 'face', about: 'A headstall for a feast day: beads over the brow, a brass drop on the forehead, tassels at the cheeks.', for: BOTH,
    channels: { ...BEADS, leather: { kind: 'leather', color: '#7a3f26' }, brass: METAL, tassel: { kind: 'felt', color: '#c0392b' } },
    build(k) {
      const { P, along, up, hs, H, l } = heads(k), t = 0.0038 * hs, w = 0.0125 * hs, flat = { thick: t, off: 0.001, skin: H, trunk: false } as const;
      const brow = tape(k, 'leather', [P(-0.042, 0.004, 0.05), P(-0.036, 0.034, 0.052), P(-0.016, 0.047, 0.056), P(0, 0.048, 0.058), P(0.016, 0.047, 0.056), P(0.036, 0.034, 0.052), P(0.042, 0.004, 0.05)], { ...flat, wide: w, n: 34 });
      string(k, brow.slice(3, -3).map((q) => q.p.clone().addScaledVector(q.n, 0.0018 * hs)), 0.0046 * hs, (i, n) => { const q = Math.abs(i - (n - 1) / 2) % 4; return q < 1 ? 'sun' : q < 2 ? 'red' : q < 3 ? 'white' : 'blue'; }, () => H);
      // the noseband, and the cheek straps that carry it
      const nose = k.strap('leather', P(0, -0.004, 0.186), along, { wide: w * 0.9, thick: t, off: 0.001, skin: () => H, arc: [-112, 112] });
      string(k, nose.filter((_, i) => i > 2 && i < nose.length - 3).map((q) => q.p.clone().addScaledVector(q.n, t + 0.002 * hs)), 0.004 * hs, (i) => (i % 3 ? 'white' : 'red'), () => H);
      k.sides((s) => {
        const c = tape(k, 'leather', [P(0.044 * s, -0.002, 0.052), P(0.0445 * s, -0.018, 0.09), P(0.036 * s, -0.014, 0.14), P(0.0275 * s * lerp(1, l.snout, 0.7), -0.008, 0.184)], { ...flat, wide: w * 0.75, n: 22 }), end = c[0], b = c[c.length - 1];
        stud(k, 'brass', end, 0.0115 * hs, H, 0.45);
        stud(k, 'brass', b, 0.0078 * hs, H, 0.5);
        for (const [d, len] of [[-0.35, 0.056], [0.35, 0.07]]) tassel(k, 'tassel', 'brass', end.p.clone().addScaledVector(end.n, 0.004 * hs), len * hs, 0.0072 * hs, H, V(s * 0.12, -1, d));
        // behind the ears it is held by a strap over the poll
        tape(k, 'leather', [P(0.043 * s, 0.0, 0.046), P(0.041 * s, 0.006, 0.02), P(0.028 * s, 0.026, -0.006), P(0, 0.035, -0.012)], { ...flat, wide: w * 0.75, n: 16 });
      });
      // the drop on the forehead: a chain of beads, a disc, three small ones under it
      const at = (a: number) => { const q = k.flesh.onto(P(0, 0.046, a)); return { p: q.p.addScaledVector(q.n, 0.004 * hs), n: q.n }; };
      for (let i = 0; i < 3; i++) k.bead(i % 2 ? 'white' : 'red', at(0.07 + 0.0085 * i).p, 0.0042 * hs, H, { rows: 4, cols: 6 });
      const d = at(0.106);
      stud(k, 'brass', d, 0.0125 * hs, H, 0.35);
      stud(k, 'blue', { p: d.p.clone().addScaledVector(d.n, 0.0035 * hs), n: d.n }, 0.0062 * hs, H, 0.6);
      for (const x of [-1, 0, 1]) { const q = k.flesh.onto(P(0.0085 * x, 0.044, 0.122 - 0.003 * Math.abs(x))); k.bead(x ? 'white' : 'sun', q.p.addScaledVector(q.n, 0.0035 * hs), [0.0036 * hs, 0.0036 * hs, 0.0056 * hs], H, { rows: 4, cols: 6 }); }
      void up;
    },
  },
  {
    id: 'antelope-tail', label: 'Feathers for the tail', slot: 'tail', about: 'Two long striped feathers in a beaded ring at the root of the tail.', for: BOTH,
    channels: { ...BEADS, vane: { kind: 'felt', color: '#efe7d6' }, bar: { kind: 'felt', color: '#4a3226' }, quill: { kind: 'plastic', color: '#d9c9a4' } },
    build(k) {
      // where the tail has left the rump: a third of the way down it, sewn into the hair
      const t = k.skel.roles.tail, J = t.map((n) => V(...k.j(n))), e = J[2] ?? J[1].clone().multiplyScalar(2).sub(J[0]), S = Math.sqrt(k.need('saddle').r / 0.1), sk = k.on(t[1]), way = e.clone().sub(J[1]).normalize(), r = 0.0046 * S;
      const c = J[1].clone().lerp(e, 0.3), ring = (d: number) => { const x = V(1, 0, 0), y = new Vector3().crossVectors(way, x).normalize(), q0 = Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * Math.PI * 2; return x.clone().multiplyScalar(Math.cos(q) * 0.0245).addScaledVector(y, Math.sin(q) * 0.0195); }); return q0.map((q) => c.clone().addScaledVector(way, d).add(q)); };
      for (let i = 0; i < 3; i++) string(k, ring((i - 1) * r * 1.8), r, (j) => (i === 1 ? (j % 4 < 2 ? 'sun' : 'dark') : j % 3 ? 'red' : 'white'), () => sk, true);
      for (const [x, len, d] of [[0.55, 0.17, 0.3], [-0.45, 0.145, 0.55], [0.05, 0.12, 0.9]] as const) {
        // each: a quill, two vanes cut into barbs, dark bars across
        const b = c.clone().add(V(x * 0.024, 0.004, -0.0175)), dir = V(x * 0.62, 0.12 - d * 0.5, -0.8).normalize(), n = V(x * 0.8, 1, 0.2).normalize(), L = len * S, line = curve([b, b.clone().addScaledVector(dir, L * 0.5), b.clone().addScaledVector(dir, L * 0.85).add(V(0, -L * 0.06, 0)), b.clone().addScaledVector(dir, L).add(V(0, -L * 0.2, 0))]);
        sweep(k.sink('quill'), Array.from({ length: 12 }, (_, i) => line(i / 11)), (f) => 0.0026 * S * (1 - 0.7 * f), sk, { cols: 5, caps: true });
        for (let i = 0; i < 15; i++) for (const e of [1, -1]) { const f = 0.14 + (0.84 * i) / 14, t = line(Math.min(1, f + 0.03)).sub(line(f - 0.03)).normalize(), y = new Vector3().crossVectors(t, n).normalize(); leaf(k, i % 4 === 2 ? 'bar' : 'vane', line(f), y.multiplyScalar(e).addScaledVector(t, 1.15), 0.034 * S * Math.pow(Math.sin(Math.PI * (0.14 + 0.72 * f)), 0.7), 0.0072 * S, sk, n); }
      }
    },
  },
];

registerSpecies({
  id: 'antelope',
  label: 'Antelope',
  about: 'From the knee-high dik-dik to the spiral-horned kudu and the bearded gnu.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 1.2,
  sliders: {
    horns: { label: 'Horns', min: 0.3, max: 1.6 },
    legs: { label: 'Legs', min: 0.75, max: 1.25 },
    trunk: { label: 'Length', min: 0.8, max: 1.2 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.5 },
    belly: { label: 'Belly', min: 0.8, max: 1.4 },
    neck: { label: 'Neck', min: 0.65, max: 1.25 },
    throat: { label: 'Neck, thick', min: 0.75, max: 1.7 },
    poise: { label: 'Head carried', min: 0.3, max: 1.2 },
    head: { label: 'Head', min: 0.8, max: 1.4 },
    muzzle: { label: 'Muzzle', min: 0.7, max: 1.4 },
    nose: { label: 'Bowed nose', min: -0.3, max: 1.3, def: 0 },
    snout: { label: 'Muzzle, wide', min: 0.8, max: 1.5 },
    ears: { label: 'Ears', min: 0.6, max: 1.7 },
    perk: { label: 'Ears held up', min: 0, max: 1.2 },
    eyes: { label: 'Eyes', min: 0.75, max: 1.35 },
    hump: { label: 'Withers', min: 0, max: 1.4, def: 0 },
    rump: { label: 'Rump', min: 0, max: 1.5, def: 0 },
    bone: { label: 'Bones', min: 0.7, max: 1.6 },
    hooves: { label: 'Hooves', min: 0.75, max: 1.5 },
    mane: { label: 'Mane', min: 0, max: 1.5, def: 0 },
    beard: { label: 'Beard', min: 0, max: 1.5, def: 0 },
    tail: { label: 'Tail', min: 0.35, max: 1.7 },
  },
  options: {
    horns: { label: 'Horns', values: ['lyre', 'none', 'ringed', 'spears', 'corkscrew', 'twist', 'hooks', 'prongs', 'curls', 'spikes'] },
    tail: { label: 'Tail', values: ['short', 'tufted', 'flowing'] },
    face: { label: 'Face', values: ['plain', 'lines', 'white', 'mask', 'chevron', 'black'] },
    fan: { label: 'White fan on the back', values: ['no', 'yes'] },
  },
  patterns: ['twotone', 'sidestripe', 'mask', 'stripes', 'brindle', 'patches', 'plain'],
  colors: { coat: '#a5653a', dark: '#2c211d', light: '#d9a977', mark: '#f6efdf', eyes: '#33201a', nose: '#231d1d', earIn: '#e2cdb2', hoof: '#2b2523', mouth: '#7a3a3c', mane: '#2a211f', horn: '#3a302b', tine: '#d8c8a4' },
  breeds: {
    gazelle: { label: 'Gazelle', about: 'Light as a leaf, a dark stripe along each side, ringed horns.', size: 0.74, body: { legs: 1.05, trunk: 0.95, bulk: 0.9, neck: 1.0, head: 1.12, muzzle: 0.88, ears: 1.05, eyes: 1.15, horns: 1.05, bone: 0.92, tail: 0.5 }, options: { horns: 'ringed', face: 'lines' }, pattern: 'sidestripe', colors: { coat: '#b7793f', light: '#dcaa6c' } },
    springbok: { label: 'Springbok', about: 'A white face, a fan of white hair down its back, and springs for legs.', size: 0.84, body: { legs: 1.0, trunk: 0.94, bulk: 0.98, head: 1.1, muzzle: 0.94, ears: 1.2, perk: 1.15, eyes: 1.1, rump: 0.5, tail: 0.55 }, options: { horns: 'curls', face: 'white', fan: 'yes' }, pattern: 'sidestripe', colors: { coat: '#a8622f', light: '#d79f64', dark: '#4a2718' } },
    impala: { label: 'Impala', about: 'Two shades of red over white, and a lyre on its head.', options: { horns: 'lyre', face: 'plain' }, body: { neck: 1.06, tail: 0.6, ears: 1.05 } },
    pronghorn: { label: 'Pronghorn', about: 'The fastest long-distance runner on hooves, with blades for horns.', size: 0.94, body: { bulk: 1.12, legs: 0.98, throat: 1.18, neck: 0.92, head: 1.12, muzzle: 1.02, nose: 0.25, eyes: 1.2, ears: 0.92, tail: 0.38, mane: 0.45, horns: 1.05 }, options: { horns: 'prongs', face: 'black' }, pattern: 'patches', colors: { coat: '#b07a45', light: '#dcb27e' } },
    oryx: { label: 'Oryx', about: 'Two spears a metre long and a face painted for war.', size: 1.32, body: { bulk: 1.2, throat: 1.3, legs: 0.92, neck: 0.9, head: 1.04, muzzle: 1.08, ears: 0.95, perk: 0.7, eyes: 0.95, bone: 1.15, mane: 0.3, tail: 1.25, hump: 0.25 }, options: { horns: 'spears', face: 'mask', tail: 'flowing' }, pattern: 'mask', colors: { coat: '#a99a8c', light: '#cbbfae', dark: '#241f1f', mane: '#2a2424', horn: '#2f2b2a' } },
    kudu: { label: 'Kudu', about: 'Tall and grey, chalk stripes, and horns like corkscrews.', size: 1.52, body: { bulk: 1.08, legs: 1.08, neck: 1.02, throat: 1.18, head: 0.98, muzzle: 1.04, ears: 1.5, perk: 0.75, eyes: 0.95, hump: 0.55, mane: 0.7, beard: 0.8, tail: 0.95, horns: 1.12 }, options: { horns: 'corkscrew', face: 'chevron', tail: 'tufted' }, pattern: 'stripes', colors: { coat: '#8d7a68', light: '#b09a83', dark: '#3a2f2a', mane: '#4a3b32', horn: '#4a3a2c', earIn: '#d9bfae' } },
    gnu: { label: 'Gnu', about: 'All shoulders, beard and bad temper; the rest follows.', size: 1.4, body: { bulk: 1.3, belly: 0.88, legs: 0.96, neck: 0.72, throat: 1.35, poise: 0.52, head: 1.22, muzzle: 1.3, nose: 0.75, snout: 1.12, ears: 0.85, perk: 0.1, eyes: 0.8, hump: 1.15, bone: 1.1, mane: 1.2, beard: 1.25, tail: 1.45, horns: 1.15 }, options: { horns: 'hooks', face: 'black', tail: 'flowing' }, pattern: 'brindle', colors: { coat: '#6d6462', light: '#8d8480', dark: '#241f20', mane: '#1d1a1b', nose: '#1b1819', horn: '#3b3431', earIn: '#8a7b74' } },
    bongo: { label: 'Bongo', about: 'Out of the deep forest: chestnut, with a dozen white stripes.', size: 1.3, body: { bulk: 1.28, legs: 0.88, belly: 1.1, neck: 0.86, throat: 1.2, head: 1.08, ears: 1.45, perk: 0.55, bone: 1.15, mane: 0.5, tail: 1.1, rump: 0.4 }, options: { horns: 'twist', face: 'chevron', tail: 'tufted' }, pattern: 'stripes', colors: { coat: '#96431f', light: '#b8622f', dark: '#2a1a16', mane: '#3a2018', horn: '#3f3027', tine: '#efdcae', earIn: '#d9a489' } },
    dikdik: { label: 'Dik-dik', about: 'No higher than a knee, all eyes, with a nose like a small trunk.', size: 0.42, body: { legs: 1.0, trunk: 0.84, bulk: 0.86, belly: 1.0, neck: 0.84, throat: 0.88, head: 1.36, muzzle: 0.84, nose: 0.95, snout: 0.74, ears: 0.92, eyes: 1.3, rump: 1.2, bone: 0.86, tail: 0.35, horns: 0.95 }, options: { horns: 'spikes', face: 'plain' }, pattern: 'plain', colors: { coat: '#a08463', light: '#d8c3a0', dark: '#4c3a2c', mane: '#a4683a' }, manner: { tempo: 1.35 } },
  },
  wear: GEAR,
  jawOpen: 6,
  fur: { len: 0.045, gap: 0.0092, much: 0.2, dark: 0.26, light: 0.14 },
  manner: { bend: 125, graze: 44 },
  gaits: GOING,
  clips: clipsOf(CLIPS),

  skeleton(t) {
    const s = graceful(JOINTS, lookOf(t));
    if (t.options.fan === 'yes') for (const [n, on, z, up, more] of FAN) { const [, y, z0] = s.j(on); s.bone(n, on, [0, y + up + more * t.body.rump, z0 + z]); }
    return s;
  },
  flesh(k) {
    const l = lookOf(k.traits), tail = k.opt('tail');
    frame(k, l);
    skull(k, l);
    scut(k, l, tail === 'short' ? 0.017 : 0.019, tail === 'short' ? 0.012 : 0.007, tail === 'short' ? 0.2 : 0.62);
    finer(k, l);
  },
  paint(p, c, t) {
    const v = paled(p.on);
    if (v !== null) { p.set(c.horn).tone(0.75 + 0.5 * Math.max(0, v) + 0.25 * (noise(p.x, p.y, p.z, 0.012, 3) - 0.5)).mix(c.tine, edge(v, 0.7, 0.2)); return; }
    const s = seat(t), pat = t.pattern, fc = t.options.face, leg = p.part === 'foreleg' || p.part === 'hindleg', fore = p.part === 'foreleg', head = p.part === 'head' || p.part === 'muzzle', neck = p.part === 'neck', tail = p.part === 'tail' || p.on === 'flag', body = !leg && !head && !neck && !tail, L = lookOf(t);
    const wild = noise(p.x, p.y, p.z, 0.045, t.seed + 5) - 0.5, rough = noise(p.x, p.y, p.z, 0.016, t.seed + 8) - 0.5, [b, a] = head ? s.face(p.y, p.z) : [0, 0];
    const low = leg ? (fore ? (s.knee - p.y) / (s.knee - 0.085) : (s.hock - p.y) / (s.hock - 0.088)) : -9, inner = -p.nx * p.side, throat = p.ny * s.throat.y + p.nz * s.throat.z, along = ((p.y - s.root.y) * s.neck.y + (p.z - s.root.z) * s.neck.z) / s.long;
    // round the barrel, degrees: 90 the ridge of the back, 0 halfway down the side, under 0 below that
    const round = (Math.atan2(p.y - s.axis - 0.1 * (s.withers - p.z) * 0.25, Math.abs(p.x) * 1.35) * 180) / Math.PI + 16 * wild + 5 * rough, barrel = body && p.part !== 'haunch';
    const ridge = (body || neck) && Math.abs(p.x) < 0.024 && p.ny > 0.2 ? 1 - edge(Math.abs(p.x) + 0.012 * rough, 0.0105, 0.004) : 0;
    const belly = body ? edge(-p.ny - 0.4 * Math.max(0, p.nz) + 0.3 * wild + 0.15 * rough, 0.42, 0.05) : 0, inside = leg || p.part === 'haunch' || p.part === 'shoulder' ? edge(inner + 0.3 * wild, 0.42, 0.07) : 0;
    p.set(c.coat);
    const white = () => { p.mix(c.mark, Math.max(belly, 0.95 * inside * (1 - edge(low, 0.5, 0.2)))); };
    if (pat === 'sidestripe') {
      p.mix(c.light, body ? 1 - edge(round, 12, 7) : leg ? 0.55 * edge(low, -0.6, 0.5) : 0);
      // the stripe from the elbow to the flank, white under it
      const from = -26, to = -4, on = barrel ? edge(p.z, s.flank - 0.045 + 0.03 * wild, 0.02) * (1 - edge(p.z, s.elbow + 0.075, 0.03)) : 0;
      if (body && p.part !== 'haunch') p.mix(c.mark, (1 - edge(round, from + 3, 4)) * (p.nz > 0.5 ? edge(-p.ny, 0.35, 0.1) : 1));
      p.mix(c.dark, 0.95 * on * edge(round, from, 4) * (1 - edge(round, to, 4)));
      white();
    } else if (pat === 'twotone') {
      p.mix(c.light, body ? 1 - edge(round, 6, 5) : leg ? 0.7 * edge(low + 0.4 * wild, -0.7, 0.4) : neck ? 0.5 * edge(throat, 0.2, 0.2) : 0);
      white();
      if (leg && !fore) p.mix(c.dark, 0.9 * edge(-p.nz, 0.2, 0.2) * edge(low, 0.62, 0.05) * (1 - edge(low, 0.98, 0.05)));
    } else if (pat === 'mask') {
      p.mix(c.light, body ? 0.6 * (1 - edge(round, 14, 20)) : 0);
      white();
      if (barrel) p.mix(c.dark, edge(p.z, s.flank - 0.05, 0.02) * edge(round, -40, 4) * (1 - edge(round, -24, 4)));
      if (leg) p.mix(c.mark, edge(low + 0.2 * wild, -0.15, 0.08)).mix(c.dark, 0.95 * edge(low + 0.2 * wild, -0.75, 0.06) * (1 - edge(low + 0.2 * wild, fore ? -0.12 : -0.2, 0.06))).mix(c.dark, 0.9 * edge(p.nz, 0.2, 0.15) * edge(low, 0.2, 0.06) * (1 - edge(low, 0.85, 0.06)));
      p.mix(c.dark, 0.95 * ridge);
      if (neck) p.mix(c.dark, edge(throat + 0.2 * wild, 0.9, 0.04) * (1 - edge(along, 0.82, 0.05)));
    } else if (pat === 'stripes') {
      p.mix(c.light, 0.6 * belly).mix(c.dark, body ? 0.2 * edge(round, 50, 40) : 0);
      // chalk lines over the back and down the sides, some of them broken off
      const gap = 0.052, u = (p.z - 0.16 * (p.y - s.axis)) / gap + 0.7 * (noise(p.x, p.y, p.z, 0.12, t.seed) - 0.5), id = Math.floor(u), long = -30 - 28 * hash(id * 3.3 + t.seed + (p.side > 0 ? 5 : 0));
      if (body && p.z < s.withers + 0.03 && p.z > s.tail[1] + 0.05) p.mix(c.mark, 0.95 * (1 - edge(Math.abs(u - id - 0.5), 0.085 + 0.045 * hash(id * 7.7), 0.05)) * edge(round, long, 5));
      p.mix(c.mark, 0.8 * ridge * (neck ? 0 : 1));
      const forest = t.options.horns === 'twist';
      if (leg) { if (forest) p.mix(c.dark, edge(low + 0.3 * wild, -0.7, 0.2)).mix(c.mark, edge(inner + 0.3 * edge(p.nz, 0.2, 0.3), 0.1, 0.1) * edge(low, -0.6, 0.1) * (1 - edge(low, -0.1, 0.05)) + edge(low, 0.8, 0.05) * (1 - edge(low, 1.02, 0.05))); else p.mix(c.light, 0.7 * edge(low, -0.4, 0.4)); }
      if (neck || p.part === 'trunk') p.mix(forest ? c.mark : c.light, (forest ? 0.95 : 0.4) * edge(throat, 0.55, 0.06) * edge(along, -0.18, 0.03) * (1 - edge(along, -0.02, 0.03)));
    } else if (pat === 'brindle') {
      p.mix(c.light, body ? 0.45 * (1 - edge(round, 8, 30)) : 0).mix(c.dark, body ? 0.3 * edge(round, 48, 30) : 0);
      // dark bars down the neck and the shoulders
      const u = (p.z - 0.35 * (p.y - s.axis)) / 0.034 + 1.1 * (noise(p.x, p.y, p.z, 0.09, t.seed) - 0.5), id = Math.floor(u);
      if ((body || neck) && p.z > s.flank + 0.05) p.mix(c.dark, 0.85 * (1 - edge(Math.abs(u - id - 0.5), 0.2 * edge(p.z, s.flank + 0.05, 0.12) * (0.6 + 0.6 * hash(id * 5.1)), 0.08)) * edge(round, -42 - 20 * hash(id), 6));
      if (leg) p.mix(c.light, 0.35 * edge(low, -0.3, 0.4));
    } else if (pat === 'patches') {
      p.mix(c.light, body ? 0.55 * (1 - edge(round, 20, 24)) : leg ? 0.4 : 0);
      if (barrel) p.mix(c.mark, (1 - edge(round, -9, 3)) * edge(p.z, s.flank - 0.02 + 0.03 * wild, 0.015) * (1 - edge(p.z, s.elbow + 0.02, 0.02)));
      white();
      // two white bands across the throat
      if (neck || (p.part === 'trunk' && p.z > s.root.z)) for (const [at, w] of [[0.62, 0.085], [0.24, 0.1]]) p.mix(c.mark, (1 - edge(Math.abs(along - at + 0.12 * (1 - throat) + 0.1 * wild), w * smoothstep(-0.1, 0.75, throat), 0.02)) * edge(throat, 0.0, 0.05));
    } else {
      p.mix(c.light, 0.85 * Math.max(belly, inside * (1 - edge(low, 0.4, 0.3)))).mix(c.dark, 0.18 * edge(round, 52, 30));
      if (leg) p.mix(c.light, 0.35 * edge(low, -0.3, 0.4));
    }
    // the fold a fan lies in, a white line down the back
    if (t.options.fan === 'yes' && body && p.ny > 0.3) p.mix(c.mark, (1 - edge(Math.abs(p.x) + 0.006 * wild, 0.0165, 0.003)) * (1 - edge(p.z, s.rump + 0.15, 0.012)));
    // behind
    const light = pat === 'sidestripe' || pat === 'twotone' || pat === 'patches' || pat === 'mask' || pat === 'plain', R = pat === 'patches' ? 0.115 : pat === 'plain' ? 0.06 : 0.088;
    if (light && (body || (leg && !fore)) && p.nz < 0.3) {
      const d = Math.hypot(p.x * 0.95, (p.y - s.tail[0] + 0.05) * (p.y > s.tail[0] - 0.05 ? 1.2 : 0.62), (p.z - s.tail[1]) * 1.15) + 0.016 * wild + 0.01 * rough;
      if (pat === 'twotone' || pat === 'sidestripe') p.mix(c.dark, 0.95 * (1 - edge(Math.abs(d - R - 0.004), 0.0075, 0.004)) * edge(Math.abs(p.x), 0.022, 0.006) * (1 - edge(p.y, s.tail[0] + 0.015, 0.015)));
      p.mix(c.mark, 1 - edge(d, R, 0.005));
    }
    if (tail) p.set(p.ny < 0.05 && light ? c.mark : c.coat).mix(c.dark, t.options.tail !== 'short' ? edge(p.s, 0.55, 0.1) : pat === 'patches' ? 0 : 0.85 * edge(p.ny, 0.2, 0.1));
    if (t.options.tail !== 'short' && p.on === 'flag') p.set(c.mane);
    if (head) {
      const x = Math.abs(p.x) / L.head, ring = (r: number) => 1 - edge(Math.hypot(a - EYE[2] + 0.002, b - EYE[1] - 0.002, (x - EYE[0]) * (x < EYE[0] ? 1.15 : 0.5)) + 0.006 * wild, r * L.eyes, 0.004), under = edge(-b + 0.02 * wild + (a - 0.1) * 0.05, 0.027, 0.006), chin = edge(a - 0.55 * Math.max(0, b) + 0.012 * wild, 0.236, 0.006) * (1 - edge(b, 0.024, 0.006));
      // a stripe from the eye down to the corner of the mouth
      const tear = 1 - edge(Math.abs(b - lerp(EYE[1] - 0.012, -0.012, clamp((a - 0.11) / 0.12, 0, 1))) + 0.004 * wild, 0.0065 * (1 - 0.35 * clamp((a - 0.11) / 0.12, 0, 1)), 0.0025), t0 = edge(a, 0.106, 0.006) * (1 - edge(a, 0.232, 0.006));
      if (fc === 'plain') { p.mix(c.light, 0.9 * under).mix(c.dark, 0.35 * edge(b, 0.024, 0.008) * edge(a, 0.12, 0.05)).mix(c.mark, 0.9 * chin).mix(c.mark, 0.9 * ring(0.031)); if (pat === 'plain') p.mix(c.mane, 0.6 * edge(b, 0.022, 0.01) * edge(a, 0.05, 0.03)); }
      if (fc === 'lines') { p.mix(c.mark, 0.92 * under).mix(c.mark, 0.92 * (1 - edge(Math.abs(b - 0.028 + (a - 0.1) * 0.12), 0.0085, 0.004)) * edge(a, 0.03, 0.02) * (1 - edge(a, 0.225, 0.02)) * edge(x, 0.011, 0.004)).mix(c.mark, 0.9 * Math.max(chin, ring(0.031))).mix(c.dark, 0.95 * tear * t0).mix(c.dark, 0.7 * edge(b, 0.022, 0.006) * edge(a, 0.19, 0.015) * (1 - edge(a, 0.236, 0.01))); }
      if (fc === 'white') p.mix(c.mark, edge(a + 0.03 * wild, 0.055, 0.02)).mix(c.dark, 0.9 * tear * t0).mix(c.coat, edge(b, 0.026, 0.006) * (1 - edge(a, 0.075, 0.02)));
      if (fc === 'mask') {
        // white, with a black blaze, a black bar through the eye and a black bridle
        p.mix(c.mark, edge(a + 0.02 * wild, 0.0, 0.01)).mix(c.dark, edge(b, 0.017, 0.004) * (1 - edge(x, 0.0205 - 0.012 * edge(a, 0.12, 0.03) * (1 - edge(a, 0.16, 0.02)), 0.004)) * (1 - edge(a, 0.215, 0.008)));
        p.mix(c.dark, (1 - edge(Math.abs(b - lerp(0.05, -0.034, clamp((a - 0.055) / 0.11, 0, 1))) * 0.8 + 0.003 * wild, 0.0105, 0.003)) * edge(a, 0.045, 0.01) * (1 - edge(a, 0.19, 0.008)) * edge(x, 0.012, 0.004));
        p.mix(c.dark, edge(-b, 0.03, 0.005) * (1 - edge(a, 0.075, 0.01)));
      }
      if (fc === 'chevron') p.mix(c.dark, 0.25 * edge(b, 0.018, 0.01) * edge(a, 0.1, 0.05)).mix(c.mark, 0.95 * (1 - edge(Math.abs(a - 0.122 - x * -0.85) + 0.004 * wild, 0.0068, 0.003)) * edge(b, 0.012, 0.005) * (1 - edge(x, 0.0315, 0.004)) * edge(x, 0.0035, 0.002)).mix(c.mark, 0.95 * chin).mix(c.mark, 0.95 * Math.max(1 - edge(Math.hypot(a - 0.155, b + 0.01), 0.0088, 0.003), 1 - edge(Math.hypot(a - 0.135, b + 0.028), 0.0075, 0.003)));
      if (fc === 'black') { if (pat === 'brindle') p.mix(c.dark, 0.92 * edge(b * 0.8 + a * 0.35 + 0.02 * wild, 0.044, 0.01)); else p.mix(c.mark, 0.92 * Math.max(under, chin)).mix(c.dark, 0.9 * edge(b, 0.018, 0.006) * edge(a, 0.09, 0.03)).mix(c.dark, 0.95 * (1 - edge(Math.hypot((a - 0.045) * 0.8, b + 0.03) + 0.006 * wild, 0.0215, 0.003))).mix(c.mark, 0.7 * ring(0.029)); }
      p.mix(c.nose, edge(a - 0.35 * Math.max(0, -b - 0.004) + 0.01 * wild, 0.2645, 0.005) * edge(b, -0.016, 0.004));
      if (!p.on && a > 0.2) p.mix(c.nose, 0.9 * (1 - edge(Math.abs(b + 0.0185 + 0.06 * (a - 0.226)), 0.0022, 0.002)) * edge(a, 0.222, 0.008));
    }
    if (neck && pat !== 'mask' && pat !== 'brindle' && pat !== 'patches' && pat !== 'stripes') p.mix(c.mark, 0.9 * edge(throat + 0.3 * wild + 1.6 * (along - 1), 0.6, 0.06));
    if (p.on === 'ear') p.mix(c.dark, 0.25 + 0.5 * edge(Math.abs(p.x), 0.09 * L.head * L.ears + 0.02, 0.012));
    if (p.on === 'earIn') p.set(c.earIn);
    if (p.on === 'earHair') p.set(c.earIn).mix(c.mark, 0.45);
    if (p.on === 'fan') p.set(c.mark);
    if (p.on === 'lid') p.set(fc === 'mask' || fc === 'black' ? c.dark : c.coat).mix(c.dark, 0.25);
    if (p.on === 'mane' || p.on === 'beard') p.set(p.on === 'beard' && pat !== 'brindle' ? c.light : c.mane).tone(0.85 + 0.4 * noise(p.x, p.y, p.z, 0.02, 3));
    if (!p.on && !leg && !tail && (cloud(p.x, p.y, p.z, 0.15, 31) > (head ? 0.4 : 0.5) || (head && a < 0.16))) p.on = 'calm';
  },
  parts(k) {
    const l = lookOf(k.traits);
    face(k, l, { pad: 1 - 0.32 * Math.max(0, k.b('nose')), horned: k.opt('horns') !== 'hooks' && k.opt('horns') !== 'none' });
    hooves(k, l);
    horns(k);
    tailHair(k);
    mane(k, l);
    fan(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.3 ? 1.9 : 1),
});
