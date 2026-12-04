import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG } from '../core/math';
import { Cover, Ctx } from '../parts/types';
import { BONE_COUNT, BONE_INDEX, BoneName, FINGERS, FingerName, Skin } from '../core/bones';
import { smoothstep } from '../core/math';
import { TubeName } from '../core/rig';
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
  const draw = (name: TubeName, rows: number | ((t: number) => number), warp?: (p: Vector3) => void, cols?: number) => {
    for (const [from, to] of visible(covers, name)) c.loft(skin, name, { from, to, rows, warp, cols });
  };

  // extra rows where the legs meet the pelvis keep that crease clean
  const belt = t.torso.m('belt');
  draw('torso', (tt) => (tt < belt ? 84 : 110), anatomy(c), 72);
  const floor = (p: Vector3) => {
    if (p.y < 0) p.y = 0;
  };
  for (const s of ['L', 'R'] as const) {
    draw(`arm${s}`, 22);
    draw(`hand${s}`, 12);
    const sgn = s === 'L' ? 1 : -1;
    const bare = visible(covers, `foot${s}`);
    const whole = bare.length === 1 && bare[0][0] < 1e-3 && bare[0][1] > 1 - 1e-3;
    draw(`leg${s}`, (tt) => (tt < 0.2 ? 60 : 24), whole ? ankle(c, sgn) : undefined);
    if (whole) {
      // a whole bare foot gets toes and a slimmer ankle
      c.loft(skin, `foot${s}`, { from: 0, to: 1, rows: (tt) => (tt < 0.36 ? 90 : 26), cols: 40, warp: bareFoot(c, sgn) });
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
function anatomy(c: Ctx): (p: Vector3) => void {
  const d = c.d;
  const P = c.rig.params;
  const g = (x: number, sx: number, y: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
  const sh = P.shoulders;
  const lean = 1 - 0.7 * P.belly;
  const soft = 1 - 0.6 * P.bust;
  const pecY = d.hipY + 0.405;
  return (p: Vector3) => {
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
