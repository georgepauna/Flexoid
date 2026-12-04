import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG } from '../core/math';
import { Cover, Ctx } from '../parts/types';
import { BONE_COUNT, BONE_INDEX, BoneName, FINGERS, FingerName, Skin } from '../core/bones';
import { smoothstep } from '../core/math';
import { TubeName } from '../core/rig';
import type { Tube } from '../core/tube';
import { buildHeadGrid, drawEar, drawHead, HeadGrid } from './head';

export interface FaceOptions {
  mouth: 'smile' | 'neutral' | 'frown' | 'open';
  brows: 'soft' | 'thick' | 'angry' | 'worried' | 'none';
  eyes: 'round' | 'tall' | 'sleepy' | 'narrow';
  /** Beard shadow painted on the jaw. */
  stubble: 'none' | 'light' | 'heavy';
}

export const FACE_OPTIONS: { [K in keyof FaceOptions]: FaceOptions[K][] } = {
  mouth: ['neutral', 'smile', 'frown', 'open'],
  brows: ['soft', 'thick', 'angry', 'worried', 'none'],
  eyes: ['round', 'tall', 'sleepy', 'narrow'],
  stubble: ['none', 'light', 'heavy'],
};

export const DEFAULT_FACE: FaceOptions = { mouth: 'neutral', brows: 'soft', eyes: 'round', stubble: 'none' };

/** Where the face features sit, for parts that need to line up with them. */
export interface FaceInfo {
  eyeL: Vector3;
  eyeR: Vector3;
  eyeDir: Vector3;
  eyeR0: number;
  earL: Vector3;
  nose: Vector3;
  mouth: Vector3;
}

const _p = new Vector3();
const _n = new Vector3();

export function faceInfo(c: Ctx): FaceInfo {
  const { head } = c.t;
  const P = c.rig.params;
  // life-size scale: the eyes sit in their sockets, the nose stands proud of the face
  const U = c.d.hh / 0.235;
  const x = 0.0315 * P.eyeSpacing * U;
  head.surf(head.m('eyes'), Math.acos(Math.min(1, x / (0.074 * U))), _p, _n);
  const eyeL = new Vector3(x, c.d.chinY + 0.5 * c.d.hh, _p.z - 0.0043 * U);
  const eyeR = new Vector3(-x, eyeL.y, eyeL.z);
  head.surf(head.m('ears'), 0, _p, _n);
  const earL = _p.clone().add(new Vector3(0.002 * U, 0.02 * U, -0.012 * U));
  head.surf(head.m('nose'), 90 * DEG, _p, _n);
  const nose = _p.clone();
  nose.z += (0.35 + 0.65 * P.noseSize) * 0.024 * U;
  head.surf(head.m('mouth'), 90 * DEG, _p, _n);
  const mouth = _p.clone();
  return { eyeL, eyeR, eyeDir: new Vector3(0, 0, 1), eyeR0: 0.019 * U, earL, nose, mouth };
}

/** Parts of a tube left visible after the worn parts have claimed their covers. */
function visible(covers: Cover[], tube: TubeName): [number, number][] {
  const cs = covers
    .filter((c) => c.tube === tube && c.to > c.from)
    .sort((a, b) => a.from - b.from);
  const out: [number, number][] = [];
  let at = 0;
  for (const c of cs) {
    if (c.from > at + 1e-3) out.push([at, c.from]);
    at = Math.max(at, c.to);
  }
  if (at < 1 - 1e-3) out.push([at, 1]);
  return out;
}

export function buildBody(c: Ctx, face: FaceOptions, covers: Cover[]): HeadGrid {
  const { t, d } = c;
  const P = c.rig.params;
  const hs = d.hs;
  const skin = 'skin';
  type Warp = (p: Vector3, k: number, theta: number, t: number) => void;
  const draw = (name: TubeName, rows: number | ((t: number) => number), warp?: Warp, cols?: number, weights?: (s: Skin, p: Vector3) => void) => {
    const sk = weights ? (s: Skin, _k: number, _th: number, _t: number, p: Vector3) => weights(s, p) : undefined;
    for (const [from, to] of visible(covers, name)) c.loft(skin, name, { from, to, rows, warp, cols, skin: sk });
  };
  const both = (a: Warp, b?: Warp): Warp => (b ? (p, k, th, t) => (a(p, k, th, t), b(p, k, th, t)) : a);

  // extra rows where the legs meet the pelvis keep that crease clean
  const belt = t.torso.m('belt');
  draw('torso', (tt) => (tt < belt ? 84 : 110), anatomy(c), 88);
  const floor = (p: Vector3) => {
    if (p.y < 0) p.y = 0;
  };
  for (const s of ['L', 'R'] as const) {
    const sgn = s === 'L' ? 1 : -1;
    // arms and legs grow out of the torso: dense rows where they leave it
    const armRoot = limbRoot(c, 'arm', sgn);
    draw(`arm${s}`, (tt) => (tt < 0.24 ? 170 : 84), both(armAnatomy(c, sgn), armRoot.warp), 32, armRoot.skin);
    draw(`hand${s}`, 12);
    const bare = visible(covers, `foot${s}`);
    const whole = bare.length === 1 && bare[0][0] < 1e-3 && bare[0][1] > 1 - 1e-3;
    const legRoot = limbRoot(c, 'leg', sgn);
    draw(`leg${s}`, (tt) => (tt < 0.19 ? 170 : 84), both(both(legAnatomy(c, sgn), legRoot.warp), whole ? ankle(c, sgn) : undefined), 36, legRoot.skin);
    if (whole) {
      // a whole bare foot gets toes and a slimmer ankle
      c.loft(skin, `foot${s}`, { from: 0, to: 1, rows: (tt) => (tt < 0.36 ? 90 : 26), cols: 40, warp: both(bareFoot(c, sgn), instep(c, s, sgn)) });
      toes(c, skin, s, sgn);
    } else draw(`foot${s}`, 14, floor);
  }

  // ---- thumbs (only when the hand itself is visible) --------------------------
  c.sides((side, sgn, bone) => {
    const vis = visible(covers, `hand${side}` as TubeName);
    if (!vis.length || vis[0][0] > 0.2) return;
    thumb(c, skin, sgn, 0);
    fingers(c, skin, sgn, 0);
  });

  const grid = buildHeadGrid(c, face);
  drawHead(c, grid);
  if (!c.hideEars) for (const sgn of [1, -1]) drawEar(c, sgn);
  return grid;
}

/** The thumb. `grow` puffs it out for gloves. */
export function thumb(c: Ctx, channel: string, sgn: number, grow: number): void {
  finger(c, channel, sgn, 'Thumb', grow);
}

/** The four fingers. `grow` puffs them out for gloves. */
export function fingers(c: Ctx, channel: string, sgn: number, grow: number): void {
  for (const f of FINGERS) if (f !== 'Thumb') finger(c, channel, sgn, f, grow);
}

/**
 * One jointed finger (or the thumb): a tapered sweep with a little swell at
 * each knuckle, weighted to its three bones. `grow` puffs it out for gloves.
 */
export function finger(c: Ctx, channel: string, sgn: number, name: FingerName, grow = 0): void {
  const L = c.rig.fingers[name];
  const side = sgn > 0 ? 'Left' : 'Right';
  const [l0, l1, l2] = L.len;
  const total = l0 + l1 + l2;
  const r0 = L.radius;
  const thumbK = name === 'Thumb' ? 1.25 : 1;
  // stations along the finger (distance from the knuckle) and their radii
  const st: [number, number][] = [];
  const add = (s: number, r: number) => st.push([s, r + grow]);
  add(-0.014 * thumbK * (r0 / 0.0086), r0 * 1.12 * thumbK);
  add(0, r0 * 1.1 * thumbK);
  add(l0 * 0.5, r0 * (name === 'Thumb' ? 1.08 : 0.98));
  add(l0 - r0 * 0.5, r0 * 1.0);
  add(l0, r0 * 1.05);
  add(l0 + r0 * 0.5, r0 * 0.97);
  add(l0 + l1 * 0.55, r0 * 0.9);
  add(l0 + l1, r0 * 0.95);
  add(l0 + l1 + l2 * 0.4, r0 * 0.86);
  const rt = r0 * 0.8 + grow;
  const tc = total - r0 * 0.8;
  add(tc, rt);
  for (const k of [0.45, 0.75, 0.93]) st.push([tc + rt * k, rt * Math.sqrt(1 - k * k)]);
  const pts = st.map(([s]) => {
    const p = L.base.clone().addScaledVector(L.dir, s);
    p.x *= sgn;
    return p;
  });
  const hand = BONE_INDEX[(side + 'Hand') as BoneName];
  const b0 = BONE_INDEX[(side + name + 'Proximal') as BoneName];
  const b1 = BONE_INDEX[(side + name + 'Intermediate') as BoneName];
  const b2 = BONE_INDEX[(side + name + 'Distal') as BoneName];
  const skins: Skin[] = st.map(([s]) => {
    const w = new Float32Array(BONE_COUNT);
    const a = smoothstep(-0.007, 0.006, s);
    const b = smoothstep(l0 - 0.006, l0 + 0.006, s);
    const d2 = smoothstep(l0 + l1 - 0.005, l0 + l1 + 0.005, s);
    w[hand] = 1 - a;
    w[b0] = a * (1 - b);
    w[b1] = a * b * (1 - d2);
    w[b2] = a * b * d2;
    return w;
  });
  const n = st.length;
  const at = (f: number) => Math.min(n - 1, Math.max(0, Math.round(f * (n - 1))));
  // slightly flattened, like a real finger
  sweep(c.m(channel), pts, (f) => [st[at(f)][1] * 0.92, st[at(f)][1] * 1.04], (_p2, f) => skins[at(f)], { caps: true, cols: Math.max(6, Math.round(8 * c.detail)), up: new Vector3(0, 1, 0) });
}

/**
 * Surface anatomy for bare skin: collarbones, chest, the line down the
 * stomach, navel, spine and shoulder blades. Every bump stays under the
 * thinnest clothing layer, so garments still cover it.
 */
function anatomy(c: Ctx): (p: Vector3, k: number, theta: number, t: number) => void {
  const d = c.d;
  const P = c.rig.params;
  const g = (x: number, sx: number, y: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
  const sh = P.shoulders;
  const lean = 1 - 0.7 * P.belly;
  const soft = 1 - 0.6 * P.bust;
  const pecY = d.hipY + 0.405;
  // the chest runs onto the arm: an arc tangent to both, instead of a seam
  const armT = c.t.armL;
  const torso = c.t.torso;
  const sp = new Vector3();
  const nT = new Vector3();
  const shoulder = (p: Vector3, theta: number, t: number): void => {
    const ax = Math.abs(p.x);
    const dy = p.y - d.shoulderY;
    if (ax < d.shX - 0.1 || Math.abs(dy) > 0.13) return;
    // the arm as a cylinder, carried on inwards from its blunt end
    const ring = armT.ring(armT.tOf(Math.max(ax, d.shX - 0.045)));
    const rz = p.z >= 0 ? ring.r[0] : ring.r[1];
    const ry = dy >= 0 ? ring.r[2] : ring.r[3];
    const q = Math.hypot(dy, p.z);
    if (q < 1e-5) return;
    const g = Math.hypot(p.z / rz, dy / ry);
    const dist = q * (1 - 1 / g);
    const ay = dy / q;
    const az = p.z / q;
    torso.surf(t, theta, sp, nT);
    const cos = clamp(nT.y * ay + nT.z * az, -0.3, 1);
    if (cos > 0.995) return;
    const sin = Math.sqrt(1 - cos * cos);
    // generous where the chest and the back tie into the shoulder, tight in the armpit
    const R = 0.045 - 0.02 * Math.max(0, -ay);
    const u = (R * (1 - cos) - dist) / sin;
    if (u <= 0) return;
    const uMax = R * sin;
    const lift = u <= uMax ? R - Math.sqrt(R * R - u * u) : R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u));
    p.addScaledVector(nT, lift);
  };
  return (p: Vector3, _k: number, theta: number, t: number) => {
    shoulder(p, theta, t);
    if (p.y > d.shoulderY + 0.07 || p.y < d.hipY - 0.1) return;
    const r = Math.hypot(p.x, p.z);
    if (r < 1e-4) return;
    const ax = Math.abs(p.x);
    let h = 0;
    if (p.z > 0) {
      const f = smoothstep(0, 0.03, p.z);
      // collarbones rise gently from the notch to the shoulders
      const cy = d.shoulderY + 0.042 + 0.01 * smoothstep(0.02, 0.15 * sh, ax);
      h += 0.006 * Math.exp(-((p.y - cy) * (p.y - cy)) / (0.006 * 0.006)) * smoothstep(0.012, 0.03, ax) * (1 - smoothstep(0.13 * sh, 0.165 * sh, ax)) * f;
      h -= 0.003 * g(p.x, 0.014, p.y - (d.shoulderY + 0.05), 0.012) * f;
      // chest: two soft plates with a groove between and a crease below
      h += 0.0095 * soft * g(ax - 0.08 * sh, 0.06, p.y - pecY, 0.042) * f;
      h -= 0.006 * soft * Math.exp(-(p.x * p.x) / (0.009 * 0.009)) * smoothstep(d.chestY + 0.01, d.chestY + 0.05, p.y) * (1 - smoothstep(d.shoulderY - 0.03, d.shoulderY + 0.02, p.y)) * f;
      h -= 0.0065 * soft * lean * g(ax - 0.08 * sh, 0.07, p.y - (pecY - 0.058), 0.008) * f;
      // stomach
      h -= 0.004 * lean * Math.exp(-(p.x * p.x) / (0.007 * 0.007)) * smoothstep(d.hipY + 0.13, d.hipY + 0.17, p.y) * (1 - smoothstep(d.chestY, d.chestY + 0.04, p.y)) * f;
      // a drawn six-pack: three grooves across, one down each side
      const abs = lean * soft * f;
      for (const gy of [0.185, 0.235, 0.285]) h -= 0.0032 * abs * Math.exp(-Math.pow((p.y - d.hipY - gy) / 0.006, 2)) * (1 - smoothstep(0.045, 0.07, ax));
      h -= 0.003 * abs * Math.exp(-Math.pow((ax - 0.066 - 0.05 * (p.y - d.hipY - 0.2)) / 0.007, 2)) * smoothstep(d.hipY + 0.11, d.hipY + 0.15, p.y) * (1 - smoothstep(d.hipY + 0.3, d.hipY + 0.335, p.y));
      h -= 0.0055 * g(p.x, 0.007, p.y - (d.hipY + 0.115), 0.006) * f;
      h += 0.002 * lean * g(ax - 0.12, 0.03, p.y - (d.hipY + 0.06), 0.03) * f;
    } else {
      const f = smoothstep(0, 0.03, -p.z);
      h -= 0.0065 * Math.exp(-(p.x * p.x) / (0.01 * 0.01)) * smoothstep(d.hipY + 0.04, d.hipY + 0.1, p.y) * (1 - smoothstep(d.shoulderY - 0.02, d.shoulderY + 0.04, p.y)) * f;
      h += 0.007 * g(ax - 0.09 * sh, 0.045, p.y - (d.hipY + 0.41), 0.055) * f;
      h -= 0.006 * Math.exp(-(p.x * p.x) / (0.011 * 0.011)) * smoothstep(d.hipY - 0.1, d.hipY - 0.06, p.y) * (1 - smoothstep(d.hipY, d.hipY + 0.045, p.y)) * f;
      // dimples above the seat
      h -= 0.002 * g(ax - 0.035, 0.012, p.y - (d.hipY + 0.07), 0.012) * f;
    }
    p.x += (p.x / r) * h;
    p.z += (p.z / r) * h;
  };
}

const lobe = (dot: number, w: number) => Math.exp((-2 * (1 - dot)) / (w * w));
const bump = (x: number, x0: number, s: number) => Math.exp(-((x - x0) * (x - x0)) / (s * s));
const run = (x: number, a: number, b: number, s: number) => smoothstep(a, a + s, x) * (1 - smoothstep(b - s, b, x));

/**
 * Drawn muscle on a bare arm (T-pose, palm down: biceps to the front, triceps
 * behind, the deltoid on top): low swells with narrow grooves between them,
 * which the light and the ink lines pick out.
 */
function armAnatomy(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const E = d.elbowX - d.shX;
  const W = d.wristX - d.shX;
  const F = W - E;
  return (p) => {
    const xa = sgn * p.x - d.shX;
    if (xa < 0.015 || xa > W + 0.01) return;
    const dy = p.y - d.shoulderY;
    const q = Math.hypot(dy, p.z);
    if (q < 1e-5) return;
    const up = dy / q;
    const fr = p.z / q;
    let h = 0;
    // deltoid: a cap that ends in a point half way down the upper arm
    const edge = E * 0.5 - 0.045 * (1 - up);
    h += 0.0045 * run(xa, 0.0, edge, 0.03) * smoothstep(-0.3, 0.5, up);
    h -= 0.003 * bump(xa, edge + 0.004, 0.007) * smoothstep(-0.35, 0.2, up);
    // biceps, triceps, and the grooves between them inside and outside the arm
    h += 0.006 * bump(xa, E * 0.6, E * 0.2) * lobe(fr * 0.95 + up * 0.3, 0.75);
    h += 0.0045 * bump(xa, E * 0.52, E * 0.22) * lobe(-fr * 0.95 + up * 0.3, 0.75);
    h -= 0.003 * run(xa, E * 0.32, E * 0.92, 0.03) * lobe(-up, 0.2);
    h -= 0.0026 * run(xa, edge + 0.01, E * 0.9, 0.025) * lobe(up * 0.86 - fr * 0.5, 0.18);
    // elbow: the point behind, the crease in front
    h += 0.0055 * bump(xa, E + 0.002, 0.016) * lobe(-fr, 0.5);
    h -= 0.0028 * bump(xa, E - 0.004, 0.006) * lobe(fr, 0.65);
    // forearm: the long muscle over the top, tendon lines to the wrist, the knob of the wrist
    h += 0.005 * bump(xa, E + F * 0.22, F * 0.2) * lobe(up * 0.6 + fr * 0.8, 0.7);
    h += 0.003 * bump(xa, E + F * 0.3, F * 0.22) * lobe(-up * 0.7 - fr * 0.7, 0.7);
    h -= 0.0024 * run(xa, E + 0.03, W - 0.04, 0.03) * lobe(up * 0.95 - fr * 0.31, 0.19);
    h -= 0.0024 * run(xa, E + 0.06, W - 0.015, 0.03) * lobe(-up, 0.19);
    h += 0.003 * bump(xa, W - 0.014, 0.01) * lobe(up * 0.7 - fr * 0.7, 0.4);
    h *= 1.4;
    p.y += up * h;
    p.z += fr * h;
  };
}

/** Drawn muscle on a bare leg: thigh muscles above a kneecap, a split calf, the edge of the shin. */
function legAnatomy(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const K = d.legU;
  const cx = d.hipX * sgn;
  return (p) => {
    const dn = d.hipY - p.y;
    if (dn < 0.06 || p.y < d.ankleY + 0.03) return;
    const dx = (p.x - cx) * sgn;
    const q = Math.hypot(dx, p.z);
    if (q < 1e-5) return;
    const o = dx / q;
    const f = p.z / q;
    const m = smoothstep(0.06, 0.13, dn);
    let h = 0;
    // thigh: outer sweep, the teardrop above the inner knee, two grooves framing the middle muscle
    h += 0.0045 * bump(dn, K - 0.14, 0.08) * lobe(o * 0.8 + f * 0.6, 0.55);
    h += 0.0055 * bump(dn, K - 0.07, 0.04) * lobe(-o * 0.72 + f * 0.69, 0.45);
    h -= 0.003 * run(dn, 0.14, K - 0.05, 0.05) * lobe(o * 0.4 + f * 0.92, 0.15);
    h -= 0.0028 * run(dn, 0.2, K - 0.03, 0.05) * lobe(-o * 0.48 + f * 0.88, 0.15);
    // knee: the cap, hollows either side and below, the crease behind
    h += 0.007 * bump(dn, K - 0.004, 0.022) * lobe(f, 0.42);
    h -= 0.003 * bump(dn, K + 0.03, 0.008) * lobe(f, 0.5);
    h -= 0.0028 * bump(dn, K, 0.028) * (lobe(-o * 0.62 + f * 0.78, 0.13) + lobe(o * 0.62 + f * 0.78, 0.13));
    h -= 0.003 * bump(dn, K, 0.007) * lobe(-f, 0.7);
    // calf: two heads with a split, ending in a step above the tendon
    h += 0.0045 * bump(dn, K + 0.1, 0.05) * (lobe(-o * 0.6 - f * 0.8, 0.5) + 0.8 * lobe(o * 0.6 - f * 0.8, 0.5));
    h -= 0.0026 * run(dn, K + 0.05, K + 0.19, 0.03) * lobe(-f, 0.15);
    h -= 0.0026 * bump(dn, K + 0.2 + 0.025 * o, 0.008) * lobe(-f, 0.85);
    // the edge of the shin bone
    h += 0.0022 * run(dn, K + 0.05, K + d.legL - 0.05, 0.03) * lobe(-o * 0.26 + f * 0.965, 0.13);
    h *= 1.4 * m;
    p.x += sgn * o * h;
    p.z += f * h;
  };
}

/** The top of a bare foot curves up into the shin instead of meeting it at a seam. */
function instep(c: Ctx, side: 'L' | 'R', sgn: number): (p: Vector3, k: number, theta: number, t: number) => void {
  const d = c.d;
  const foot = c.t[`foot${side}`];
  const cx = d.hipX * sgn;
  const l7 = Math.pow(c.rig.params.legs * 1.13, 0.7);
  const rx = 0.035 * l7;
  const rz = 0.038 * l7;
  const sp = new Vector3();
  const nF = new Vector3();
  const R = 0.022;
  return (p, _k, theta, t) => {
    if (p.y < 0.03 || p.y > d.ankleY + 0.07) return;
    const dx = p.x - cx;
    const q = Math.hypot(dx, p.z);
    if (q < 1e-5 || q > 0.09) return;
    const g = Math.hypot(dx / rx, p.z / rz);
    const dist = Math.max(0, q * (1 - 1 / g));
    if (dist >= R) return;
    // only skin that faces up: the heel and the sides already run along the shin
    foot.surf(t, theta, sp, nF);
    const top = smoothstep(0.25, 0.7, nF.y);
    if (top <= 0) return;
    p.y += top * (R - Math.sqrt(R * R - (R - dist) * (R - dist)));
  };
}

/**
 * How far a point is outside the torso (reference metres, negative inside) and
 * which way is out. The torso is a stack of rings along Y; the nearest surface
 * point is searched over the rings a few centimetres above and below.
 */
function torsoField(torso: Tube): (p: Vector3, out?: Vector3) => number {
  const lo = torso.sOf(0);
  const hi = torso.sOf(1);
  const REACH = 0.06;
  const STEP = 0.004;
  const N = Math.round(REACH / STEP);
  const gs = new Float64Array(2 * N + 1);
  return (p, out) => {
    let best = 1e9;
    let bx = 0, by = 0, bz = 0;
    let g0 = 9, q0 = 0, qx0 = 0, qz0 = 0;
    for (let i = -N; i <= N; i++) {
      const y = p.y + i * STEP;
      if (y < lo || y > hi) {
        gs[i + N] = 9;
        continue;
      }
      const r = torso.ring(torso.tOf(y));
      const dx = p.x - r.c.x;
      const dz = p.z - r.c.z;
      const rx = Math.max(1e-4, dx >= 0 ? r.r[0] : r.r[1]);
      const rz = Math.max(1e-4, dz >= 0 ? r.r[2] : r.r[3]);
      const g = Math.pow(Math.pow(Math.abs(dx) / rx, r.e) + Math.pow(Math.abs(dz) / rz, r.e), 1 / r.e);
      gs[i + N] = g;
      const q = Math.hypot(dx, dz);
      if (i === 0) {
        g0 = g;
        q0 = q;
        qx0 = dx;
        qz0 = dz;
      }
      if (g > 1) {
        // the nearest point of this ring, along the ray from its centre
        const h = q * (1 - 1 / g);
        const dy = i * STEP;
        const dd = Math.hypot(h, dy);
        if (dd < best) {
          best = dd;
          bx = (dx / q) * h;
          by = dy === 0 ? 0 : -dy;
          bz = (dz / q) * h;
        }
      }
    }
    // straight up or down: where the rings stop covering the point
    let vert = 1e9;
    let vs = 0;
    for (let i = 0; i < 2 * N; i++) {
      const a = gs[i], b = gs[i + 1];
      if (a > 1 === b > 1) continue;
      const f = (1 - a) / (b - a);
      const dy = (i - N + f) * STEP;
      if (Math.abs(dy) < vert) {
        vert = Math.abs(dy);
        vs = Math.sign(dy);
      }
    }
    if (g0 > 1) {
      // outside
      if (vert < best) {
        best = vert;
        bx = 0;
        by = -vs * vert;
        bz = 0;
      }
      if (out) {
        // (bx, by, bz) runs from the surface to the point
        const l = Math.hypot(bx, by, bz) || 1;
        out.set(bx / l, by / l, bz / l);
      }
      return Math.min(best, REACH);
    }
    // inside: the nearer of the way out sideways and the way out up or down
    const side = q0 * (1 / Math.max(g0, 1e-3) - 1);
    if (out) {
      // lean towards the nearer way out, without a jump where the two are equally near
      const ws = 1 / (side + 1e-3);
      const wv = vert < 1e8 ? 1 / (vert + 1e-3) : 0;
      out.set((qx0 / (q0 || 1)) * ws, vs * wv, (qz0 / (q0 || 1)) * ws).normalize();
    }
    return -Math.min(side, vert);
  };
}

/**
 * Joins a bare limb to the torso so the skin runs on without a seam: where the
 * limb leaves the torso it flares out to meet the surface at a tangent (the web
 * of the armpit, the crease of the hip), the part inside is tucked just under
 * the skin, and the weights fade from the torso's to the limb's over a few
 * centimetres, so the join stays closed when the limb moves.
 */
function limbRoot(c: Ctx, limb: 'arm' | 'leg', sgn: number): { warp: (p: Vector3) => void; skin: (s: Skin, p: Vector3) => void } {
  const d = c.d;
  const torso = c.t.torso;
  const field = torsoField(torso);
  const n = new Vector3();
  const rad = new Vector3();
  const tw = new Float32Array(BONE_COUNT);
  const arm = limb === 'arm';
  // nothing happens further than this from the joint
  const far = (p: Vector3) => (arm ? Math.abs(p.x) > d.shX + 0.07 : p.y < d.hipY - 0.17);
  // distance of the vertex just warped, for its weights
  let last = 1;
  // outward from the limb's own axis
  const radial = (p: Vector3): number => {
    if (arm) rad.set(0, p.y - d.shoulderY, p.z);
    else rad.set(p.x - sgn * d.hipX, 0, p.z);
    const l = rad.length();
    if (l > 1e-6) rad.multiplyScalar(1 / l);
    return l;
  };
  return {
    warp(p) {
      last = 1;
      if (far(p)) return;
      if (radial(p) < 1e-5) {
        last = -1;
        return;
      }
      if (arm) {
        // the chest comes out to meet the arm (see anatomy); the arm only shares its weights
        last = field(p);
        return;
      }
      // fillet radius: generous where muscle ties in (chest to shoulder, hip crease), tight in the armpit and the crotch
      const R = 0.016 + 0.008 * Math.max(0, rad.z) - 0.006 * Math.max(0, -rad.x * sgn);
      const dist = field(p, n);
      last = dist;
      // the angle between the two surfaces where they meet; nothing to do where they run along each other
      const cos = clamp(rad.dot(n), -0.3, 1);
      if (cos > 0.995) return;
      const sin = Math.sqrt(1 - cos * cos);
      // a circular arc tangent to both: u is the distance back from where it leaves the limb
      const u = (R * (1 - cos) - dist) / sin;
      if (u <= 0) return;
      const uMax = R * sin;
      if (u <= uMax) {
        p.addScaledVector(rad, R - Math.sqrt(R * R - u * u));
        return;
      }
      // past the point where the arc lands on the torso the limb is under the skin: let it settle back
      p.addScaledVector(rad, R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u)));
    },
    skin(s, p) {
      if (last >= 1) return;
      radial(p);
      const dist = last;
      const D = arm ? 0.034 - 0.01 * Math.max(0, -rad.y) : 0.045;
      const w = 1 - smoothstep(0, D, dist);
      if (w <= 0) return;
      torso.skin(torso.tOf(p.y), tw);
      for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * (1 - w) + tw[i] * w;
    },
  };
}

/** Toe layout, life-size, left foot: [offset outwards from the foot axis, z where it leaves the foot, length, radius]. */
const TOES: [number, number, number, number][] = [
  [-0.0295, 0.15, 0.05, 0.0125],
  [-0.008, 0.151, 0.046, 0.0088],
  [0.0098, 0.147, 0.042, 0.0084],
  [0.0265, 0.141, 0.037, 0.008],
  [0.0415, 0.133, 0.031, 0.0074],
];

/** Where the toes leave the foot, at a given offset outwards from the foot axis. */
function toeLine(u: number): number {
  return 0.151 - 0.018 * smoothstep(-0.008, 0.0415, u) * smoothstep(-0.008, 0.0415, u);
}

/** Reshapes the foot tube for bare skin: a blunt front for the toes to grow from, a flatter forefoot and a slim ankle. */
function bareFoot(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const ft = d.footLen / 0.272;
  const cx = d.hipX * sgn;
  const ankleR = 0.031 * Math.pow(c.rig.params.legs * 1.13, 0.7);
  return (p: Vector3) => {
    const z = p.z / ft;
    const u = ((p.x - cx) * sgn) / ft;
    // forefoot thins towards the toes
    p.y *= 1 - 0.36 * smoothstep(0.09, 0.15, z);
    // blunt, slanted front
    const a = toeLine(u) - 0.012;
    if (z > a) p.z = (a + 0.014 * Math.tanh((z - a) / 0.014)) * ft;
    // the top of the foot tucks inside the shin, so the two meet in a clean line
    const k = smoothstep(0.034, 0.068, p.y) * (1 - smoothstep(0.0, 0.04, z));
    if (k > 0) {
      const dx = p.x - cx;
      const r = Math.hypot(dx, p.z);
      const lim = ankleR - 0.007 + (1 - k) * 0.05;
      if (r > lim) {
        p.x = cx + (dx * lim) / r;
        p.z *= lim / r;
      }
    }
    if (p.y < 0) p.y = 0;
  };
}

/**
 * The shin above a bare foot: it runs straight down into the foot instead of
 * closing off at the ankle, and gets the bony bumps either side.
 */
function ankle(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const cx = d.hipX * sgn;
  const l7 = Math.pow(c.rig.params.legs * 1.13, 0.7);
  return (p: Vector3) => {
    if (p.y > d.ankleY + 0.05) return;
    const dx0 = p.x - cx;
    const r = Math.hypot(dx0, p.z);
    if (p.y < d.ankleY && r > 1e-5) {
      const ca = dx0 / r;
      const sa = p.z / r;
      const R = 1 / Math.hypot(ca / (0.035 * l7), sa / (0.038 * l7));
      if (r < R) {
        p.x = cx + ca * R;
        p.z = sa * R;
      }
    }
    const dx = (p.x - cx) * sgn;
    const outer = Math.exp(-((p.y - d.ankleY + 0.008) ** 2) / (0.013 * 0.013) - ((p.z + 0.006) ** 2) / (0.014 * 0.014)) * smoothstep(0.012, 0.03, dx);
    const inner = Math.exp(-((p.y - d.ankleY - 0.002) ** 2) / (0.013 * 0.013) - (p.z * p.z) / (0.014 * 0.014)) * smoothstep(0.012, 0.03, -dx);
    p.x += sgn * (0.0055 * outer - 0.005 * inner);
  };
}

/** Five toes, weighted to the foot and toe bones like the foot under them. */
function toes(c: Ctx, channel: string, side: 'L' | 'R', sgn: number): void {
  const d = c.d;
  const ft = d.footLen / 0.272;
  const foot = c.tube('foot', side);
  const cx = d.hipX * sgn;
  const skin: Skin = new Float32Array(BONE_COUNT);
  TOES.forEach(([u, z0, len, r0], i) => {
    const r = r0 * ft;
    const st: [number, number, number][] = []; // distance along the toe, radius, centre height
    const add = (q: number, k: number, y: number) => st.push([q * len * ft, r * k, r * y]);
    add(-0.5, 1.12, 1.5);
    add(-0.1, 1.1, 1.36);
    add(0.25, 0.92, 1.12);
    add(0.5, i ? 1.0 : 0.96, i ? 1.12 : 1.0);
    add(0.72, i ? 0.98 : 1.06, 0.93);
    const tc = 1 - r0 / len;
    add(tc, 0.96, 0.9);
    for (const k of [0.45, 0.75, 0.93]) st.push([(tc * len + r0 * 0.96 * k) * ft, r * 0.96 * Math.sqrt(1 - k * k), r * 0.9]);
    // toes splay a little outwards from the foot axis
    const pts = st.map(([q, , y]) => new Vector3(cx + sgn * (u * ft + q * u * 0.16), y, z0 * ft + q));
    const n = st.length;
    const at = (f: number) => Math.min(n - 1, Math.max(0, Math.round(f * (n - 1))));
    sweep(c.m(channel), pts, (f) => [st[at(f)][1] * 0.9, st[at(f)][1] * 1.14], (p) => foot.skin(clamp(foot.tOf(p.z), 0, 1), skin), { caps: true, cols: Math.max(6, Math.round(8 * c.detail)), up: new Vector3(0, 1, 0) });
  });
}
