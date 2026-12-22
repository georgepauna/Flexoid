import type { Vector3 } from 'three';
import { clamp, smoothstep, hyp } from '../core/math';
import type { BodyParams } from '../core/params';
import type { Dims } from '../core/rig';

// The muscle under bare skin. A muscle is a belly between two ends, not a groove cut in a tube: each is laid out on the
// limb unrolled (how far along it, how far round) from where it starts to where it goes in, and stands out of the limb
// as a low dome. Where two of them meet there is a valley between, which is where the light and the ink find a line.

// Most of a belly is the body's own form, for whatever is worn as much as for the skin: `limbForm` and `trunkForm` lay that
// share of it over the tubes as their relief, so a sleeve lies on the shoulder and the calf that are in it. The skin adds
// the rest (`armAnatomy`, `legAnatomy`), and with it what cloth spans: the valleys, the bones, the tendons.

const DEG = Math.PI / 180;
/** How much of a muscle is in the form under cloth: the rest is the skin's alone. */
export const FORM = 0.72;

/** A belly on a limb: from `x0` to `x1` along it (metres), round it from `a0` to `a1` (degrees), `w` degrees to either side where it is fullest, `h` metres high, fullest at `at` of its length. */
interface Belly {
  x0: number;
  x1: number;
  a0: number;
  a1: number;
  w: number;
  h: number;
  at: number;
}
const belly = (x0: number, x1: number, a0: number, a1: number, w: number, h: number, at = 0.5): Belly => ({ x0, x1, a0: a0 * DEG, a1: a1 * DEG, w: w * DEG, h, at: Math.log(0.5) / Math.log(at) });

const TAU = Math.PI * 2;
const around = (a: number, b: number) => {
  const d = (((a - b) % TAU) + TAU) % TAU;
  return d > Math.PI ? TAU - d : d;
};

/** The bellies of a limb together: the highest at each place, run into the next one over a rounded valley. */
function heave(ms: Belly[]): (x: number, a: number) => number {
  // what a belly is at a length of the limb is the same all round it, and a surface asks for the same few lengths over and
  // over, column by column: what was worked out for one is kept, in a slot by where it lies, till another needs the slot
  const M = ms.length, SLOTS = 512, at = new Float64Array(SLOTS).fill(NaN), many = new Uint8Array(SLOTS);
  const mid = new Float64Array(SLOTS * M), wide = new Float64Array(SLOTS * M), high = new Float64Array(SLOTS * M);
  return (x, a) => {
    const slot = Math.imul((x * 1e7) | 0, 0x9e3779b1) >>> 23, from = slot * M;
    let n = many[slot];
    if (x !== at[slot]) {
      (at[slot] = x), (n = 0);
      for (const m of ms) {
        if (x <= m.x0 || x >= m.x1) continue;
        const u = (x - m.x0) / (m.x1 - m.x0), full = Math.sin(Math.PI * Math.pow(u, m.at));
        (mid[from + n] = m.a0 + (m.a1 - m.a0) * u), (wide[from + n] = m.w * Math.pow(full, 0.55) + 1e-6), (high[from + n++] = m.h * Math.pow(full, 0.85));
      }
      many[slot] = n;
    }
    let s = 0;
    for (let i = from; i < from + n; i++) {
      const q = around(a, mid[i]) / wide[i];
      if (q >= 1) continue;
      const r = high[i] * (1 - q * q) * (1 - q * q);
      s += r * r * r;
    }
    return s && Math.cbrt(s);
  };
}

// (three widths off it is a thousandth of a millimetre)
const bump = (x: number, x0: number, s: number) => { const q = (x - x0) / s; return q > 3 || q < -3 ? 0 : Math.exp(-q * q); };
/** A mark at a place: `sx` metres along, `sa` degrees round. */
const spot = (x: number, x0: number, sx: number, a: number, a0: number, sa: number) => { const h = bump(x, x0, sx); return h && h * bump(around(a, a0 * DEG), 0, sa * DEG); };
const run = (x: number, a: number, b: number, s: number) => smoothstep(a, a + s, x) * (1 - smoothstep(b - s, b, x));

/**
 * How drawn a body's muscle is, 0..1: a hero's in full, a thin or a soft one's faintly, and rounder on a body with a
 * bust. `limb` is the slider of what it is drawn on.
 */
export function tone(P: BodyParams, limb: number): number {
  return (0.4 + 0.6 * smoothstep(0.6, 1, limb)) * (1 - 0.5 * P.belly) * (1 - 0.45 * smoothstep(0, 0.25, P.bust));
}

/** The bellies of an arm, by how far out from the joint (T-pose, palm down: 0 is the front, where the biceps are, 90 the top, 180 the back, 270 below). */
function armBellies(d: Dims): Belly[] {
  const E = d.elbowX - d.shX, F = d.wristX - d.elbowX;
  return [
    // the three heads of the deltoid, which come together in a point half way down the arm
    belly(-0.03, E * 0.6, 22, 78, 34, 0.0065, 0.36),
    belly(-0.03, E * 0.62, 90, 88, 34, 0.008, 0.4),
    belly(-0.03, E * 0.58, 158, 102, 34, 0.006, 0.36),
    // biceps, what shows of the brachialis beside it, and the horseshoe of the triceps
    belly(E * 0.2, E * 1.0, 2, 0, 50, 0.0105, 0.56),
    belly(E * 0.5, E * 1.02, 66, 60, 20, 0.004, 0.55),
    belly(E * 0.14, E * 0.86, 136, 150, 40, 0.0085, 0.5),
    belly(E * 0.08, E * 0.92, 214, 202, 42, 0.008, 0.52),
    // the forearm: the long muscle that starts over the elbow, the extensors on top, the flexors under it
    belly(E * 0.8, E + F * 0.62, 56, 26, 36, 0.0085, 0.46),
    belly(E - 0.01, E + F * 0.7, 112, 92, 36, 0.0065, 0.36),
    belly(E - 0.02, E + F * 0.72, -46, -24, 40, 0.0075, 0.36),
    belly(E - 0.01, E + F * 0.74, 246, 262, 36, 0.0055, 0.34),
  ];
}
/** How high the muscle of an arm stands `x` out from the joint, `a` round it. */
function armForm(d: Dims, P: BodyParams): (x: number, a: number) => number {
  const m = heave(armBellies(d)), k = tone(P, P.arms);
  // (by the chest the skin is the chest's too, and the two have to lie on one another)
  return (x, a) => k * m(x, a) * smoothstep(-0.005, 0.05, x);
}

/** What the skin of an arm has over a point of its tube: over the tube as whatever is worn has it, or (`whole`) over its bare rings. */
export function armAnatomy(d: Dims, P: BodyParams, sgn: number, whole = false): (p: Vector3) => void {
  const E = d.elbowX - d.shX, W = d.wristX - d.shX, k = tone(P, P.arms), form = armForm(d, P), own = whole ? 1 : 1 - FORM;
  return (p) => {
    const xa = sgn * p.x - d.shX;
    if (xa < -0.03 || xa > W + 0.01) return;
    const dy = p.y - d.shoulderY, q = hyp(dy, p.z);
    if (q < 1e-5) return;
    const a = Math.atan2(dy, p.z);
    let h = own * form(xa, a);
    // the point of the elbow with a hollow to either side, and the crease in front of it
    h += 0.0065 * spot(xa, E + 0.002, 0.015, a, 180, 26) - 0.0025 * k * (spot(xa, E - 0.004, 0.016, a, 138, 13) + spot(xa, E - 0.004, 0.016, a, 222, 13));
    h -= 0.0025 * spot(xa, E - 0.002, 0.012, a, 0, 40);
    // the edge of the bone down the back of the forearm, two tendons on the inside of the wrist, the knob outside it
    if (xa > E + 0.03) h -= 0.002 * k * run(xa, E + 0.03, W - 0.05, 0.04) * bump(around(a, 178 * DEG), 0, 12 * DEG);
    h += 0.0035 * spot(xa, W - 0.012, 0.011, a, 140, 24);
    p.y += (dy / q) * h;
    p.z += (p.z / q) * h;
  };
}

/** The bellies of a leg, by how far down from the hip joint: 0 is its outside, 90 the front, 180 the inside, 270 the back. */
function legBellies(d: Dims): Belly[] {
  const K = d.legU, L = d.legL;
  return [
    // the front of the thigh: the long one down the middle, the outer sweep, the teardrop over the inside of the knee
    belly(0.03, K - 0.035, 78, 88, 27, 0.006, 0.45),
    belly(0.08, K - 0.02, 22, 48, 40, 0.0085, 0.56),
    belly(K * 0.4, K + 0.004, 142, 128, 32, 0.0095, 0.66),
    // inside it the adductors; behind, the two hamstrings, which part over the hollow of the knee
    belly(0.05, K * 0.72, 184, 172, 40, 0.0045, 0.4),
    belly(0.09, K + 0.03, 286, 326, 32, 0.0075, 0.48),
    belly(0.09, K + 0.03, 250, 212, 32, 0.0075, 0.48),
    // the calf: the inner head lower and fuller than the outer, the flat muscle that shows either side under them
    belly(K + 0.01, K + L * 0.53, 238, 236, 40, 0.0105, 0.5),
    belly(K + 0.01, K + L * 0.48, 303, 306, 36, 0.0085, 0.48),
    belly(K + L * 0.2, K + L * 0.78, 196, 222, 26, 0.0045, 0.5),
    belly(K + L * 0.2, K + L * 0.78, 344, 318, 26, 0.0045, 0.5),
    // beside the shin, and down the outside
    belly(K + 0.025, K + L * 0.8, 58, 84, 26, 0.0065, 0.34),
    belly(K + 0.03, K + L * 0.8, 14, 4, 22, 0.004, 0.36),
  ];
}
/** How high the muscle of a leg stands `x` down from the hip joint, `a` round it: none by the hip, which is a form of its own, nor at the ankle. */
function legForm(d: Dims, P: BodyParams): (x: number, a: number) => number {
  const m = heave(legBellies(d)), k = tone(P, P.legs), end = d.hipY - d.ankleY;
  return (x, a) => k * m(x, a) * smoothstep(0.05, 0.13, x) * (1 - smoothstep(end - 0.05, end - 0.02, x));
}

/** What the skin of a leg has over a point of its tube, or over its bare rings (`whole`). */
export function legAnatomy(d: Dims, P: BodyParams, sgn: number, whole = false): (p: Vector3) => void {
  const K = d.legU, L = d.legL, cx = d.hipX * sgn, form = legForm(d, P), own = whole ? 1 : 1 - FORM;
  return (p) => {
    const dn = d.hipY - p.y;
    if (dn < 0.05 || p.y < d.ankleY + 0.02) return;
    const dx = (p.x - cx) * sgn, q = hyp(dx, p.z);
    if (q < 1e-5) return;
    const a = Math.atan2(p.z, dx);
    let h = 0;
    // the kneecap, the tendon under it, and the hollows round them
    h += 0.0085 * spot(dn, K - 0.006, 0.021, a, 90, 25) + 0.003 * spot(dn, K + 0.045, 0.014, a, 92, 14);
    h -= 0.003 * (spot(dn, K + 0.002, 0.026, a, 42, 12) + spot(dn, K + 0.002, 0.026, a, 138, 12) + spot(dn, K + 0.024, 0.008, a, 90, 26));
    // the hollow of the knee, between the tendons
    h -= 0.004 * spot(dn, K + 0.002, 0.032, a, 270, 26);
    // the edge of the shin
    if (dn > K + 0.05) h += 0.0028 * run(dn, K + 0.05, K + L - 0.06, 0.05) * bump(around(a, 108 * DEG), 0, 11 * DEG);
    // the tendon of the heel, with a hollow to either side of it
    const low = run(dn, K + L * 0.6, K + L + 0.03, 0.08);
    if (low) h += low * (0.0035 * bump(around(a, 270 * DEG), 0, 20 * DEG) - 0.004 * (bump(around(a, 222 * DEG), 0, 17 * DEG) + bump(around(a, 318 * DEG), 0, 17 * DEG)));
    h = h * smoothstep(0.05, 0.13, dn) * smoothstep(d.ankleY + 0.02, d.ankleY + 0.05, p.y) + own * form(dn, a);
    p.x += sgn * (dx / q) * h;
    p.z += (p.z / q) * h;
  };
}

/** How high a belly drawn straight on the front or the back of the trunk stands at a point: from (x0, y0) to (x1, y1), `w` metres to either side. */
function strap(x: number, y: number, x0: number, y0: number, x1: number, y1: number, w: number, h: number, ends = 0.75): number {
  const dx = x1 - x0, dy = y1 - y0, l = hyp(dx, dy);
  const u = ((x - x0) * dx + (y - y0) * dy) / (l * l);
  // (past its ends it is round)
  const s = clamp(u, 0, 1), out = hyp(x - x0 - s * dx, y - y0 - s * dy);
  const q = out / (w * (ends + (1 - ends) * Math.sin(Math.PI * s)));
  return q >= 1 ? 0 : h * (1 - q * q) * (1 - q * q);
}
/** A line cut along the same. */
const cut = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, w: number): number => {
  const dx = x1 - x0, dy = y1 - y0, l = hyp(dx, dy), u = ((x - x0) * dx + (y - y0) * dy) / (l * l);
  const v = ((x - x0) * dy - (y - y0) * dx) / l;
  return Math.exp(-(v * v) / (w * w)) * smoothstep(-0.05, 0.2, u) * (1 - smoothstep(0.8, 1.05, u));
};

/**
 * The muscle of the stomach, the flanks and the back, as a height over the trunk: `ax` out from the middle, `y` up from
 * the hip joints. (the plates of the chest, the collar bones and the cleft of the seat are drawn in `body.ts`)
 */
export function trunkMuscle(P: BodyParams): (ax: number, y: number, front: boolean, cloth?: boolean) => number {
  const k = tone(P, 0.5 * (P.chest + P.arms)), lean = 1 - 0.85 * P.belly, w = P.waist, s = P.shoulders;
  const abs = k * lean * (1 - 0.6 * smoothstep(0, 0.25, P.bust));
  return (ax, y, front, cloth = false) => {
    if (y < -0.1 || y > 0.5) return 0;
    let h = 0;
    if (front) {
      // (cloth hangs over all of this)
      if (cloth) return 0;
      // the stomach: a column to either side of the middle, crossed by three tendons, broader over the navel than under it
      const half = 0.058 * (0.55 + 0.45 * w) * (0.72 + 0.28 * smoothstep(0, 0.2, y)), mid = half * 0.54;
      const across = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(ax - mid) / (half * 0.58), 3)), 1.4);
      let tendon = 0;
      for (const [at, drop] of [[0.176, 0], [0.226, 0.06], [0.276, 0.12]]) tendon = Math.max(tendon, bump(y + drop * ax, at, 0.0085));
      h += abs * 0.0062 * across * (1 - 0.8 * tendon) * smoothstep(-0.03, 0.09, y) * (1 - smoothstep(0.3, 0.335, y));
      // the arch of the ribs over it, the flank that hangs over the crest of the hip, and the line from there to the groin
      h += abs * strap(ax, y, 0.128 * w, 0.16, 0.118 * w, 0.062, 0.036, 0.0055);
      h -= k * 0.004 * cut(ax, y, 0.142, 0.05, 0.05, -0.062, 0.015);
      // the fingers of the serratus, down the side under the chest
      for (let i = 0; i < 3; i++) h += abs * strap(ax, y, 0.168 - 0.004 * i, 0.338 - 0.036 * i, 0.136 + 0.002 * i, 0.304 - 0.036 * i, 0.017, 0.0032, 0.45);
    } else {
      // the back: the trapezius, a kite from the neck to the middle of the spine; the shoulder blade and what lies on
      // it; the lat, that comes in from the armpit to the small of the back; two cords beside the spine
      const kite = Math.max(0, 0.03 + 0.62 * (y - 0.27)) * (0.6 + 0.4 * s);
      const trap = 0.0055 * (1 - smoothstep(kite - 0.02, kite + 0.004, ax)) * smoothstep(0.27, 0.33, y) * (1 - smoothstep(0.44, 0.5, y));
      const blade = strap(ax, y, 0.158 * s, 0.425, 0.092 * s, 0.375, 0.05, 0.0085);
      const lat = strap(ax, y, 0.158 * s, 0.31, 0.082, 0.17, 0.062, 0.0075, 0.6);
      const cord = strap(ax, y, 0.026, 0.33, 0.032, 0.03, 0.028, 0.0075, 0.8) * smoothstep(0.02, 0.13, y) * (1 - smoothstep(0.24, 0.36, y));
      h += (0.35 + 0.65 * k) * Math.cbrt(trap ** 3 + blade ** 3 + lat ** 3 + cord ** 3);
      if (cloth) return h * smoothstep(0.1, 0.16, y) * (1 - smoothstep(0.4, 0.46, y));
      // over the seat, under the crest of the hip
      h += k * strap(ax, y, 0.128, 0.045, 0.1, -0.005, 0.042, 0.004);
    }
    return h;
  };
}

/**
 * The neck, by height over the shoulder joints and the angle round it (90 the front): the two cords from behind the
 * ears to the notch between the collar bones, the edge of the trapezius behind them, and the throat.
 */
export function neckMuscle(P: BodyParams, top: number): (y: number, a: number) => number {
  const k = 0.45 + 0.55 * tone(P, 0.5 * (P.chest + P.arms)), man = 1 - smoothstep(0, 0.25, P.bust);
  const y0 = 0.05, y1 = top + 0.03;
  const cord = heave([belly(y0 - 0.012, y1 + 0.02, 76, -6, 17, 0.0055, 0.45), belly(y0 - 0.012, y1 + 0.02, 104, 186, 17, 0.0055, 0.45)]);
  const back = heave([belly(y0 - 0.03, y1 + 0.03, -46, -66, 26, 0.004, 0.4), belly(y0 - 0.03, y1 + 0.03, 226, 246, 26, 0.004, 0.4)]);
  return (y, a) => {
    if (y < 0.04) return 0;
    const f = lengthOn(y, y0, y1);
    let h = k * (cord(y, a) + back(y, a));
    h += (0.0012 + 0.0035 * man * k) * spot(y, y0 + (y1 - y0) * 0.52, 0.011, a, 90, 17);
    // the hollow over the collar bone, between the cord and the shoulder (wide and slight: a deep one is inked in as a mole)
    h -= 0.001 * k * (spot(y, y0 + 0.016, 0.022, a, 28, 26) + spot(y, y0 + 0.016, 0.022, a, 152, 26));
    // (nothing where a shoulder strap lies)
    return h * f * smoothstep(0.04, 0.095, y);
  };
}
/** Fades the drawing of the neck out where it goes up under the jaw. */
const lengthOn = (y: number, y0: number, y1: number) => 1 - smoothstep(y1 - 0.015, y1 + 0.005, y) * (y1 > y0 ? 1 : 0);

/** A height over a surface, looked up: worked out once, on first use, over `x0`..`x1` and a second way, `b0`..`b1`. */
function chart(x0: number, x1: number, nx: number, b0: number, b1: number, nb: number, f: (x: number, b: number) => number): (x: number, b: number) => number {
  let t: Float32Array | null = null;
  return (x, b) => {
    const u = ((x - x0) / (x1 - x0)) * nx, v = ((b - b0) / (b1 - b0)) * nb;
    if (u <= 0 || u >= nx || v < 0 || v > nb) return 0;
    if (!t) {
      t = new Float32Array((nx + 1) * (nb + 1));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nb; j++) t[i * (nb + 1) + j] = f(x0 + ((x1 - x0) * i) / nx, b0 + ((b1 - b0) * j) / nb);
    }
    const i = Math.min(nx - 1, Math.floor(u)), j = Math.min(nb - 1, Math.floor(v)), fu = u - i, fv = v - j, a = i * (nb + 1) + j, c = a + nb + 1;
    return (t[a] * (1 - fv) + t[a + 1] * fv) * (1 - fu) + (t[c] * (1 - fv) + t[c + 1] * fv) * fu;
  };
}

/** The relief of the left arm's tube: the muscle that whatever is worn on it lies on. */
export function armRelief(d: Dims, P: BodyParams): (p: Vector3) => void {
  const f = armForm(d, P), h = chart(-0.01, d.wristX - d.shX, 88, -Math.PI, Math.PI, 60, (x, a) => FORM * f(x, a));
  return (p) => {
    const dy = p.y - d.shoulderY, q = hyp(dy, p.z);
    if (q < 1e-5) return;
    const k = 1 + h(p.x - d.shX, Math.atan2(dy, p.z)) / q;
    p.y = d.shoulderY + dy * k;
    p.z *= k;
  };
}
/** The relief of the left leg's tube. */
export function legRelief(d: Dims, P: BodyParams): (p: Vector3) => void {
  const f = legForm(d, P), h = chart(0.05, d.hipY - d.ankleY, 110, -Math.PI, Math.PI, 60, (x, a) => FORM * f(x, a));
  return (p) => {
    const dx = p.x - d.hipX, q = hyp(dx, p.z);
    if (q < 1e-5) return;
    const k = 1 + h(d.hipY - p.y, Math.atan2(p.z, dx)) / q;
    p.x = d.hipX + dx * k;
    p.z *= k;
  };
}
/** The relief of the trunk: the muscle of the back, which a shirt lies on. (`trunkCloth` is its height, for the skin to add only the rest) */
export function trunkCloth(P: BodyParams): (ax: number, y: number, z: number) => number {
  const m = trunkMuscle(P), h = chart(0.1, 0.46, 60, 0, 0.32, 48, (y, ax) => FORM * m(ax, y, false, true));
  return (ax, y, z) => (z >= 0.03 ? 0 : h(y, ax) * (1 - smoothstep(-0.03, 0.03, z)));
}
export function trunkRelief(d: Dims, P: BodyParams): (p: Vector3) => void {
  const h = trunkCloth(P);
  return (p) => {
    const r = hyp(p.x, p.z);
    if (r < 1e-4) return;
    const k = 1 + h(Math.abs(p.x), p.y - d.hipY, p.z) / r;
    p.x *= k;
    p.z *= k;
  };
}
