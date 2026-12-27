import { CatmullRomCurve3, Matrix4, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { addGrid, HAIRS as SHEET, Sink, sweep, UV_UNIT } from '../core/builder';
import { angDiff, clamp, DEG, hash, lerp, smoothstep, hyp } from '../core/math';
import { ball, lathe, sheet, V3 } from '../core/prims';
import { curve } from '../anim/pose';
import { faceInfo } from '../body/body';
import { whisker } from '../body/whisker';
import { CZ, napeSide, napeSkin } from '../body/nape';
import { ChannelDef, Ctx, PartDef, PartShape, registerPart } from './types';
import { topLayer } from './util';
import { filed } from './worlds';

/** Head angles: the character's left is 0°, front 90°, right 180°, back 270°. */
export const FRONT = 90 * DEG;
export const BACK = 270 * DEG;

/** Degrees away from straight ahead, 0 (face) … 180 (back of the head). */
export const fromFront = (theta: number): number => Math.abs(angDiff(theta, FRONT)) / DEG;

export const _p = new Vector3();
export const _n = new Vector3();

/**
 * The part of a hairstyle that hugs the skull: a hairline (head-tube t by
 * angle) and a thickness. Sizes are in head units (multiplied by the head
 * scale when drawn).
 */
export interface Scalp {
  line: (theta: number) => number;
  thick: (theta: number, t: number, k: number) => number;
  /** Thickness of a cut edge along the hairline; without one the hair tapers into the head. */
  lip?: number;
  /** The shell under the locks sits at this fraction of the thickness (1 = the shell is the hair). */
  inner?: number;
  /** Mesh of the shell. */
  rows?: number;
  cols?: number;
  /** Hair that hangs past the skull: starts `a0` degrees from the front, below head t `top`. */
  curtain?: { a0: number; top: number; gap: number };
  /** Where locks from a parting are swept down over the brow, below the hairline (0 … 1 by angle): what goes round the head goes over them. */
  drape?: (theta: number) => number;
  /** Light on the shell under the locks (1 = as the hair): dark where rows part and the scalp shows. */
  tone?: number;
  /** Unevenness of the hairline (head t; default 0.006). */
  fringe?: number;
  /** A bald crown: the hair stops at this head t on the way up, and thins out into the skin there. */
  top?: (theta: number) => number;
  /** Degrees from the front, to each side, where nothing grows at all (used with `top`). */
  bare?: number;
}

/**
 * Styles are drawn against a reference head (landmarks at these head t) and
 * mapped onto the real head's landmarks, so they follow the face if it changes.
 */
export const DESIGN: [string, number][] = [['chin', 0], ['mouth', 0.2], ['nose', 0.33], ['ears', 0.42], ['eyes', 0.455], ['brow', 0.575], ['hatLine', 0.7], ['hairline', 0.76], ['crown', 1]];

export function remap(c: Ctx, t: number, back = false): number {
  const marks = c.t.head.marks;
  let a0 = 0;
  let b0 = 0;
  for (const [name, d] of DESIGN) {
    const m = marks[name];
    if (m === undefined) continue;
    const a1 = back ? m : d;
    const b1 = back ? d : m;
    if (t <= a1) return a1 > a0 ? b0 + ((t - a0) / (a1 - a0)) * (b1 - b0) : b1;
    a0 = a1;
    b0 = b1;
  }
  return a0 < 1 ? b0 + ((t - a0) / (1 - a0)) * (1 - b0) : t;
}

/** Design head t → this head's t. */
export const T = (c: Ctx, t: number): number => remap(c, t);

/** Map a style onto this head and give it an uneven hairline. */
export function finish(c: Ctx, s: Scalp): Scalp {
  const fringe = s.fringe ?? 0.006;
  const line = (th: number) => T(c, s.line(th) + fringe * (0.6 * Math.sin(th * 17 + 0.4) + 0.4 * Math.sin(th * 29 + 2)));
  const vol = tune(c, 'volume'), full = (v: number) => (v > 0.004 ? 0.004 + (v - 0.004) * vol : v);
  // a crown is sized to the hair where it sits: inside it the hair may not swell any further
  const ring = c.wears('hat')?.id === 'crown' ? c.t.head.m('hatLine') + 0.04 : null;
  return {
    ...s,
    line,
    thick: (th, t, k) => {
      const v = full(s.thick(th, remap(c, t, true), k));
      if (ring === null || t <= ring) return v;
      const l = line(th);
      const v0 = full(s.thick(th, remap(c, ring, true), clamp((ring - l) / Math.max(1e-4, 1 - l), 0, 1)));
      return lerp(Math.min(v, v0), v, smoothstep(ring + 0.1, ring + 0.16, t));
    },
    curtain: s.curtain && { ...s.curtain, top: T(c, s.curtain.top), gap: full(s.curtain.gap) },
    top: s.top && ((th) => T(c, s.top!(th))),
  };
}

export const SCALPS: Record<string, (c: Ctx) => Scalp> = {};

/** The sliders a hairstyle can offer (`PartSelection.shape`); each style names those that do something to it. */
export const HAIR_SHAPE = {
  length: { label: 'Length', min: 0.5, max: 1.6, base: 1, about: 'How long the hair is, against the style as it is cut.' },
  volume: { label: 'Volume', min: 0.4, max: 1.8, base: 1, about: 'How far it stands off the head: flat and thin to thick and full.' },
  line: { label: 'Hairline', min: -1, max: 1, base: 0, about: 'Where it starts over the brow: low down to well back.' },
  locks: { label: 'Lock size', min: 0.6, max: 1.6, base: 1, about: 'Many fine locks to a few broad ones.' },
  mess: { label: 'Tousled', min: 0, max: 2, base: 1, about: 'Combed smooth to just out of bed.' },
  wave: { label: 'Waves', min: 0, max: 2.5, base: 1, about: 'Straight to wavy.' },
  part: { label: 'Parting', min: -1, max: 1, base: 0, about: 'Where it is parted, or which way it is combed: to the left (-1) or to the right (1) of the wearer.' },
  fringe: { label: 'Fringe', min: 0.5, max: 1.6, base: 1, about: 'How far it comes down over the brow.' },
  tie: { label: 'Tied at', min: -1, max: 1, base: 0, about: 'How high up the head it is tied.' },
} satisfies Record<string, PartShape>;
export type HairTune = keyof typeof HAIR_SHAPE;

/** Where a slider of the hair being worn stands (its base where the style does not offer it, or nobody moved it). */
export function tune(c: Ctx, k: HairTune): number {
  const w = c.wears('hair'), v = w?.shaped?.[k] ?? w?.shape?.[k]?.base ?? HAIR_SHAPE[k].base;
  // (hair that is hairs falls in finer locks than hair that is drawn)
  if (k === 'locks' && c.combed) return 0.66 * v;
  // (a cartoon's hair is a few big shapes, and more of it)
  return c.toon && k === 'locks' ? v * (1 + 0.45 * c.toon) : c.toon && k === 'volume' ? v * (1 + 0.3 * c.toon) : v;
}


export interface LineSpec {
  front: number;
  temple: number;
  burn: number;
  ear: number;
  behind: number;
  nape: number;
  /** Hair lies over the ears instead of being cut around them. */
  overEars?: boolean;
}

/** A hairline from a few landmarks; cut around the ears whatever their size. */
export function hairline(c: Ctx, spec: LineSpec, part = 0): (theta: number) => number {
  // (the slider takes the brow of it up or down, and most at the temples)
  const back = tune(c, 'line'), o = { ...spec, front: Math.min(0.93, spec.front + 0.05 * back), temple: Math.min(0.91, spec.temple + 0.075 * back) };
  // top of the real ear, brought back into the style's own reference frame
  const earTop = remap(c, c.t.head.m('ears') + 0.135 * c.rig.params.earSize + 0.11 * c.rig.params.earPoint, true);
  const ear = o.overEars ? o.ear : Math.max(o.ear, Math.min(earTop + 0.025, 0.7));
  // (over the temple it goes back in an arc and comes forward again to the sideburn: no corner)
  const f = curve([
    [0, o.front],
    [20, o.front + 0.1 * (o.front - o.temple)],
    [36, o.temple + 0.1 * (o.front - o.temple)],
    [48, lerp(o.temple, o.burn, 0.24)],
    [57, lerp(o.temple, o.burn, 0.58)],
    [64, lerp(o.temple, o.burn, 0.92)],
    [69, o.burn],
    [80, ear],
    [100, ear],
    [122, o.behind],
    [180, o.nape],
  ]);
  if (!part) return (theta) => f(fromFront(theta));
  // the peak of it where the hair is parted, `part` degrees to the side; the temples and all behind them stay
  return (theta) => {
    const a = -angDiff(theta, FRONT) / DEG;
    return f(Math.abs(a - part * (1 - smoothstep(8, 70, Math.abs(a)))));
  };
}

/** How far hair may stand off the head at head t: under a hat or hood it lies flat so the hat can sit on it. */
export function limitAt(c: Ctx, t: number): number {
  let lim = c.hoodUp ? 0.01 : Infinity;
  if (c.hatLine !== null) {
    // (a hat that comes further down at the back than at the brow says how far)
    const low = Math.min(c.hatLine - 0.04, c.wears('hat')?.hat?.low ?? 1);
    lim = Math.min(lim, 0.009 + 0.09 * smoothstep(low, low - 0.2, t));
  }
  return lim;
}
export const tuck = (c: Ctx, t: number, off: number): number => Math.min(off, limitAt(c, t));

/** A crown is a close ring round the head: no lock may stand out through it (0 in the ring … 1 clear of it). */
export function standAt(c: Ctx, t: number): number {
  if (c.wears('hat')?.id !== 'crown') return 1;
  const t0 = c.t.head.m('hatLine') + 0.04;
  return 1 - smoothstep(t0 - 0.09, t0 - 0.04, t) * (1 - smoothstep(t0 + 0.1, t0 + 0.16, t));
}

/** True when nothing may stand up from the top of the head. */
export const flatTop = (c: Ctx): boolean => c.hatLine !== null || c.hoodUp;

export function scalpOf(c: Ctx): Scalp | null {
  const def = c.wears('hair');
  if (!def || c.hideHair) return null;
  const fn = SCALPS[def.id];
  if (!fn) return null;
  return c.memo('scalp ' + def.id, () => {
    const s = finish(c, fn(c)), band = c.wears('hat')?.hat?.band;
    if (!band) return s;
    // a band tied round it draws it in, however full it stands above and below
    const at = c.t.head.m('hatLine'), thick = s.thick;
    return { ...s, thick: (th, t, k) => {
      const v = thick(th, t, k);
      return Math.min(v, lerp(v, 0.013, smoothstep(at + band[0] - 0.07, at + band[0] + 0.004, t) * smoothstep(at + band[1] + 0.07, at + band[1] - 0.004, t)));
    } };
  });
}

/**
 * How far the worn hair stands off the scalp at a point on the head (reference
 * metres, 0 where there is none). Headbands, straps and crowns use this to sit
 * on top of the hair rather than inside it.
 */
export function hairOffsetAt(c: Ctx, t: number, theta: number): number {
  const s = scalpOf(c);
  if (!s) return 0;
  const hs = c.d.hs;
  let off = 0;
  const l = s.line(theta);
  if (t >= l && !(s.top && (t > s.top(theta) || fromFront(theta) < (s.bare ?? 0)))) off = tuck(c, t, s.thick(theta, t, (t - l) / Math.max(1e-4, 1 - l)) * hs);
  // (locks swept from a parting lie over the temple below the line they grow from)
  else if (s.drape && t < l) off = tuck(c, l, s.thick(theta, l, 0) * hs) * s.drape(theta) * smoothstep(0.24, 0.17, l - t);
  if (s.curtain && !c.hoodUp && fromFront(theta) >= s.curtain.a0 + 6 && t <= s.curtain.top) off = Math.max(off, s.curtain.gap * hs);
  return off;
}

/**
 * The same as something stiff or taut lies on it (a plate, a cord): it comes up onto the hair ahead of its edge and
 * goes over it in one line, where the hair itself starts with a step.
 */
export function overHair(c: Ctx, t: number, theta: number, wide = 0.13): number {
  const bone = browEnd(c, t, theta);
  if (!scalpOf(c)) return bone;
  let sum = 0;
  for (let i = -2; i <= 2; i++) {
    let m = 0;
    for (const j of [-1, 0, 1]) m = Math.max(m, hairOffsetAt(c, clamp(t + 0.02 * j, 0, 1), theta + (i / 2 + j) * wide));
    sum += m;
  }
  return Math.max(bone, sum / 5);
}

/** How far the outer end of the brow stands out of the head's tube, where the forehead turns to the temple: a cord or the arm of a pair of glasses goes over it. */
export function browEnd(c: Ctx, t: number, theta: number): number {
  const U = c.d.hh / 0.229, a = fromFront(theta) - 46, y = (c.t.head.sOf(t) - c.d.chinY) / U - 0.1205;
  return 0.0036 * U * Math.exp(-((a / 16) ** 2) - (y / 0.021) ** 2);
}

/** The thickest the worn hair gets around the head at height t. */
export function maxHairAt(c: Ctx, t: number): number {
  let m = 0;
  for (let i = 0; i < 24; i++) m = Math.max(m, hairOffsetAt(c, t, (i / 24) * Math.PI * 2));
  return m;
}

/**
 * Where hair goes down over the nape it lies on the skin of the neck, `off` clear of it: moves a point out to there and
 * says how far out over the skull that is (the skin there hangs partly from the neck, and so does the hair).
 */
export function overNape(c: Ctx, p: Vector3, off: number): number {
  if (p.z > 0.02 || p.y > c.d.headY + 0.1 * c.d.hs) return 0;
  const r = hyp(p.x, p.z - CZ), most = napeSkin(c)(p.y, Math.atan2(p.z - CZ, p.x));
  if (most + off <= r || !most) return 0;
  const k = (most + off) / Math.max(1e-6, r);
  (p.x *= k), (p.z = CZ + (p.z - CZ) * k);
  return most + off - r;
}
const _ns = new Float32Array(BONE_COUNT);
/** The weights of hair so far out over the skull at the nape (`overNape`). */
export function napeWeights(c: Ctx, out: number): Skin {
  const w = 1 - 0.7 * smoothstep(0.004, 0.045 * c.d.hs, out);
  _ns.fill(0);
  (_ns[BONE_INDEX.Head] = w), (_ns[BONE_INDEX.Neck] = 1 - w);
  return _ns as Skin;
}

const _q0 = new Vector3();
export function drawScalp(c: Ctx, s: Scalp, channel = 'main', warp?: (p: Vector3, k: number, theta: number, t: number) => void): void {
  const hs = c.d.hs;
  const inner = s.inner ?? 0.55;
  const top = s.top;
  const bare = (s.bare ?? 0) * DEG;
  let far = 0;
  const sink = c.m(channel), first = sink.count;
  c.loft(channel, 'head', {
    from: (theta) => Math.min(0.97, s.line(theta)),
    to: top ? (theta) => Math.max(top(theta), Math.min(0.97, s.line(theta)) + 0.01) : 1,
    theta: top && bare ? [FRONT + bare, FRONT + Math.PI * 2 - bare] : undefined,
    rows: s.rows ?? 14,
    cols: s.cols ?? 64,
    lipStart: s.lip ? s.lip * hs : undefined,
    offset: (k, theta, t) => {
      const env = tuck(c, t, s.thick(theta, t, k) * hs);
      // no ledge at the hairline: the hair grows out of the head
      const off = s.lip ? env : lerp(Math.min(env, 0.0045 * hs), Math.max(0.0045 * hs, env * inner), smoothstep(0, 0.1, k));
      return top ? lerp(off, 0.0012 * hs, smoothstep(0.62, 1, k)) : off;
    },
    warp: (p, k, theta, t) => {
      warp?.(p, k, theta, t);
      // (the cut edge is folded in towards the head: that side of it stays under the skin)
      const folded = s.lip && k < 1e-6 && c.t.head.pos(t, theta, _q0).distanceTo(p) < 0.5 * tuck(c, t, s.thick(theta, t, k) * hs);
      far = overNape(c, p, folded ? -0.012 : lerp(0.0015, Math.min(0.006, s.thick(theta, t, k) * inner), smoothstep(0, 0.12, k)) * hs + (s.lip ? 0.014 : 0.0012));
    },
    skin: (w) => {
      if (far > 0) w.set(napeWeights(c, far));
    },
  });
  if (s.tone) for (let i = first; i < sink.count; i++) sink.tones[i] = s.tone;
  if (c.combed && channel === 'main') {
    // it is hairs too: a sheet of them that come forward out of the crown and give out over the line, each where it will
    for (let i = first; i < sink.count; i++) {
      const y = sink.pos[i * 3 + 1], x = sink.pos[i * 3], z = sink.pos[i * 3 + 2], th = Math.atan2(z - c.d.headZ, x), over = c.t.head.tOf(y) - s.line(th);
      sink.uv[i * 2] = SHEET + 50000 + (sink.uv[i * 2] * UV_UNIT) / 0.0011;
      sink.uv[i * 2 + 1] = lerp(1.02, 0.2, smoothstep(-0.004, 0.07, over));
    }
    down(c, s);
  }
}

/** The fine short hairs a real hairline starts with: single ones, more and longer ones toward the hair, that go back into it. */
function down(c: Ctx, s: Scalp): void {
  const hs = c.d.hs, head = c.t.head, sink = c.m('main'), hd = c.rigid('Head') as unknown as Float32Array, inner = s.inner ?? 0.55;
  for (let k = 0; k < 1500; k++) {
    const r = (q: number) => hash(k * 7.31 + q), a = 170 * (r(0) - 0.5), th = FRONT + a * DEG, line = s.line(th);
    if ((c.hatLine !== null && line > c.hatLine - 0.02) || (s.bare ?? 0) > Math.abs(a) || line > 0.95) continue;
    const before = 0.034 * r(2) * r(3) * r(6), t0 = line + 0.012 - before, long = (0.03 + 0.045 * r(4)) * (1 - 9 * before), lean = 0.09 * (r(5) - 0.5) + 0.0016 * a, C: Vector3[] = [], N = new Vector3();
    for (let i = 0; i < 5; i++) {
      const f = i / 4, t = Math.min(0.99, t0 + long * f), at = th + lean * f * f;
      head.surf(t, at, _p, _n);
      if (!i) N.copy(_n);
      C.push(_p.clone().addScaledVector(_n, (t > line ? envAt(c, s, t, at) * inner * smoothstep(line, line + 0.05, t) : 0) + (0.0002 + 0.0016 * f * (1 - 0.4 * f)) * hs));
    }
    whisker(sink, C, N, 0.00011 * hs * (0.6 + 0.6 * r(7)), hd, 0, null, 1.1);
  }
}

/** Top of the hair above the head's own surface (metres) at real head t; past the hairline it comes down onto the skin. */
export function envAt(c: Ctx, s: Scalp, t: number, th: number): number {
  const hs = c.d.hs;
  const l = s.line(th);
  if (t >= l) return tuck(c, t, s.thick(th, t, (t - l) / Math.max(1e-4, 1 - l)) * hs);
  const edge = tuck(c, l, s.thick(th, l, 0) * hs);
  return lerp(edge, 0.003 * hs, smoothstep(0, 0.07, l - t));
}

export const _tan = new Vector3();
export const _side = new Vector3();
export const _up = new Vector3();

/**
 * One chunky lock: a flattened, ridged blade along a path, closed at the root
 * and (where the width runs out) pointed at the tip. `N` is the way its top
 * faces at each point; `w` and `h` are half-width and half-height by f = 0..1.
 */
export function strand(
  sink: Sink,
  C: Vector3[],
  N: Vector3[],
  w: (f: number, i: number) => number,
  h: (f: number, i: number) => number,
  skinAt: Skin | ((p: Vector3, f: number) => Skin),
  under = 0.45,
  /** Without its underside, for a lock that lies on something: a thinned build would show it from within (`thinned`). */
  open = false,
): void {
  if (sink.combed && C.length > 3) {
    sink.combed = false;
    combOut(sink, C, N, w, h, skinAt, under);
    sink.combed = true;
    return;
  }
  const n = C.length;
  const cols = 6;
  const rows = n + 1;
  const P = new Float32Array(rows * cols * 3);
  const H = new Float32Array(rows * cols * 3);
  const skins: Skin[] = new Array(rows);
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    _tan.copy(C[Math.min(i + 1, n - 1)]).sub(C[Math.max(i - 1, 0)]).normalize();
    _side.crossVectors(_tan, N[i]);
    if (_side.lengthSq() < 1e-8) _side.crossVectors(_tan, Math.abs(_tan.y) < 0.9 ? _up.set(0, 1, 0) : _up.set(1, 0, 0));
    _side.normalize();
    _up.crossVectors(_side, _tan).normalize();
    const ww = w(f, i);
    const hh = h(f, i);
    const sk = typeof skinAt === 'function' ? skinAt(C[i], f).slice() : skinAt;
    for (let pass = i === 0 ? 0 : 1; pass < 2; pass++) {
      // the root is closed with a point of its own
      const row = pass === 0 ? 0 : i + 1;
      const sc = pass === 0 ? 0 : 1;
      for (let j = 0; j < cols; j++) {
        const a = ((j + 0.5) / cols) * Math.PI * 2;
        const sy = Math.sin(a);
        const dx = Math.cos(a) * ww * sc;
        const dy = (sy > 0 ? sy : sy * under) * hh * sc;
        const o3 = (row * cols + j) * 3;
        const hx = _side.x * dx + _up.x * dy;
        const hy = _side.y * dx + _up.y * dy;
        const hz = _side.z * dx + _up.z * dy;
        H[o3] = _side.x * Math.cos(a) + _up.x * sy;
        H[o3 + 1] = _side.y * Math.cos(a) + _up.y * sy;
        H[o3 + 2] = _side.z * Math.cos(a) + _up.z * sy;
        P[o3] = C[i].x + hx;
        P[o3 + 1] = C[i].y + hy;
        P[o3 + 2] = C[i].z + hz;
      }
      skins[row] = sk;
    }
  }
  const first = sink.count;
  // (a thinned build keeps its back and both its sides, or the dark underneath comes round to the front)
  sink.frame.push(sink.grids.length / 3, 1, 1, sink.grids.length / 3, 1, 2);
  addGrid(sink, rows, cols, P, (i) => skins[i], { closed: true, hint: H, cut: open ? (_i, j) => j > 1 : undefined });
  // light along its back and dark at its sides and its root: where two lie side by side there is a parting between them
  for (let i = 0; i < rows; i++)
    for (let j = 0; j <= cols; j++) {
      const v = (first + i * (cols + 1) + j) * 3, at = N[Math.max(0, i - 1)];
      // (they take the light of the head of hair more than each its own)
      _side.set(sink.nor[v], sink.nor[v + 1], sink.nor[v + 2]);
      const d = _side.dot(at);
      if (under === 1) _side.addScaledVector(at, 0.5 * d);
      else _side.addScaledVector(at, d < 0 ? -d : 0).lerp(at, d < 0.1 ? 0.8 : 0.55);
      _side.normalize();
      (sink.nor[v] = _side.x), (sink.nor[v + 1] = _side.y), (sink.nor[v + 2] = _side.z);
      const k = j % cols, up = k === 1 ? 1.08 : k === 0 || k === 2 ? 0.84 : 0.62;
      sink.tones[first + i * (cols + 1) + j] = up * lerp(0.8, 1, smoothstep(0, 0.3, i / rows));
    }
}

/**
 * A lock as hair: a dark core that nothing is seen through, and over it sheets a lock wide on which the hairs themselves
 * are cut out by the material (`haired`), each with its own length, and a few that have come away. A sheet's texture
 * place says that it is one (u from `SHEET` on): how many hairs across, whose lock, and how far along.
 */
function combOut(sink: Sink, C: Vector3[], N: Vector3[], w: (f: number, i: number) => number, h: (f: number, i: number) => number, skinAt: Skin | ((p: Vector3, f: number) => Skin), under: number): void {
  const n = C.length, first = sink.count, seed = Math.floor(hash(C[0].x * 913 + C[0].y * 377 + C[0].z * 631) * 60);
  strand(sink, C, N, (f, i) => 0.66 * w(f, i) * (1 - 0.5 * f), (f, i) => 0.5 * h(f, i), skinAt, under);
  for (let v = first; v < sink.count; v++) sink.tones[v] *= 0.5;
  const side = C.map((_, i) => {
    const t = C[Math.min(i + 1, n - 1)].clone().sub(C[Math.max(i - 1, 0)]).normalize(), s = new Vector3().crossVectors(t, N[i]);
    return (s.lengthSq() < 1e-8 ? s.set(1, 0, 0) : s).normalize();
  });
  const path = new CatmullRomCurve3(C), p = new Vector3(), q = new Vector3(), nn = new Vector3();
  let widest = 0;
  for (let i = 0; i < n; i++) widest = Math.max(widest, w(i / (n - 1), i));
  const at = (f: number, u: number, up: number, out: Vector3, nor: Vector3) => {
    const c = clamp(f, 0, 1), g = c * (n - 1), a = Math.min(n - 2, Math.floor(g)), b = g - a, wide = Math.max(w(c, Math.round(g)), 0.34 * widest * Math.pow(1 - c, 0.35)), high = h(c, Math.round(g));
    path.getPoint(c, out);
    q.copy(side[a]).lerp(side[a + 1], b).normalize();
    nor.copy(N[a]).lerp(N[a + 1], b).normalize();
    out.addScaledVector(q, wide * u).addScaledVector(nor, high * up * Math.sqrt(Math.max(0, 1 - 0.8 * u * u)));
    nor.addScaledVector(q, 0.75 * u).normalize();
  };
  const rows = Math.max(6, n + 1), r = (k: number) => hash(seed * 0.731 + k);
  /** A ribbon of hairs `of` a lock wide, `u` to its side and `up` over it at the root, `u1` and `up1` at its end. */
  const ribbon = (k: number, u: number, u1: number, up: number, up1: number, of: number, start: number, long: number, tone: number, cols: number) => {
    const hairs = clamp(Math.round((2 * widest * of) / 0.0011), 2, 40), sway = 0.16 * (r(k + 0.3) - 0.5), beat = 4 + 5 * r(k + 0.6);
    for (let i = 0; i < rows; i++) {
      const g = i / (rows - 1), f = lerp(start, long, g), sk = typeof skinAt === 'function' ? skinAt(path.getPoint(clamp(f, 0, 1), p), f).slice() : skinAt;
      for (let j = 0; j < cols; j++) {
        const v = (2 * j) / (cols - 1) - 1;
        at(f, lerp(u, u1, g * g) + sway * Math.sin(beat * f) * g + of * v, lerp(up, up1, g), p, nn);
        sink.vertex(p, nn, SHEET + (seed + (k % 9) * 7) * 100 + ((v + 1) / 2) * hairs, g, sk as Skin);
        sink.tones[sink.count - 1] = tone * lerp(0.55, 1.08, smoothstep(0, 0.35, f));
        if (i && j) {
          const q = sink.count - 1;
          sink.idx.push(q - cols - 1, q - cols, q - 1, q - cols, q, q - 1);
        }
      }
    }
  };
  // two sheets as wide as it is, and over and beside them many narrow ones that go their own way a little: no lock has an edge
  ribbon(0, 0, 0.2 * (r(1) - 0.5), 0.72, 0.72, 1.05, 0, 1, 0.84, 4);
  ribbon(1, 0, 0.4 * (r(2) - 0.5), 0.95, 1, 0.8, 0.02, 0.96, 0.98, 4);
  const many = Math.round(clamp(widest / 0.0011, 6, 15));
  for (let k = 0; k < many; k++) {
    const q = 10 + k * 7, u = 2.5 * ((k + r(q)) / many - 0.5), stray = r(q + 5) > 0.8 ? 1.6 : 0.6;
    ribbon(q, u, u * lerp(0.35, 1.05, r(q + 1)) + stray * (r(q + 2) - 0.5), lerp(0.6, 1.25, r(q + 3)), lerp(0.5, 1.2 + 0.6 * stray, r(q + 4)), lerp(0.1, 0.26, r(q + 6)), 0.16 * r(q + 7) ** 2, lerp(0.72, 1.1, r(q + 8)), lerp(0.8, 1.22, r(q + 9)), 2);
  }
  // (and the ones that have come away)
  for (let k = 0; k < 3; k++) {
    const u = 1.7 * (r(k + 30) - 0.5), off = 1.1 * (r(k + 33) - 0.5), up = 1.2 + 1.5 * r(k + 36), wide = 0.00016, base = sink.count;
    for (let i = 0; i < 6; i++) {
      const f = i / 5, sk = typeof skinAt === 'function' ? skinAt(path.getPoint(f, p), f).slice() : skinAt;
      at(f, u + off * f * f, lerp(1, up, f * f), p, nn);
      for (const s of [-1, 1]) sink.vertex(q.copy(p).addScaledVector(side[Math.min(n - 1, Math.round(f * (n - 1)))], s * wide * (1.1 - f)), nn, SHEET - 2, f, sk as Skin);
      if (i) sink.idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2);
    }
  }
}

/** A lock that hair is combed after: its line, which way is out, half its width, half its height along it. */
export interface Guide {
  C: Vector3[];
  N: Vector3[];
  w: number;
  h: number[];
  /** 1: it stands by itself, a tuft drawn to a point; 0: it is one with the locks beside it. */
  tuft: number;
  /** 1: it is cut, and the hairs of its sheets run on over its end for as much as they give out before it. */
  cut: number;
  /** It hangs, past where it lies on the head. */
  hangs?: boolean;
  skin: (p: Vector3, f: number) => Skin;
}
/** The locks of the style being built, where they are to be hair (`Ctx.combed`): nothing is drawn of them until all are known. */
let guides: Guide[] | null = null;

/** Draw locks (`lock`, `hangLock`, and what gives itself to `guide`) so that, where hair is hairs, they are combed into one. */
export function groomed(c: Ctx, draw: () => void, mess = 1): void {
  guides = c.combed ? [] : null;
  try {
    draw();
    if (guides?.length) groom(c, guides, mess);
  } finally {
    guides = null;
  }
}

/** A lock of another making for `groomed`: true if it was taken, and is not to be drawn. */
export function guide(g: Guide): boolean {
  guides?.push(g);
  return !!guides;
}

/**
 * A head of hair out of the locks of a style: they are what it is combed after, not what is seen. Narrow ribbons of hairs
 * grow all the way from each lock to the ones beside it, taking after both, so that there is no edge between two; every few
 * of them draw together toward their ends, as hair does, each bunch a little its own way.
 */
function groom(c: Ctx, all: Guide[], mess: number): void {
  const sink = c.m('main'), hs = c.d.hs, A = new Vector3(), B = new Vector3(), D = new Vector3(), at = new Vector3(), nn = new Vector3(), tan = new Vector3();
  const mid = (g: Guide, f: number, out: Vector3) => {
    const x = clamp(f, 0, 1) * (g.C.length - 1), i = Math.min(g.C.length - 2, Math.floor(x));
    return out.copy(g.C[i]).lerp(g.C[i + 1], x - i);
  };
  const sideOf = (g: Guide, f: number, out: Vector3) => {
    const x = clamp(f, 0, 1) * (g.C.length - 1), i = Math.min(g.C.length - 2, Math.floor(x));
    // (over a few of its points: where two of them all but meet, one step says nothing of its way)
    out.subVectors(g.C[Math.min(g.C.length - 1, i + 2)], g.C[Math.max(0, i - 2)]).normalize();
    return out.cross(g.N[i]).normalize();
  };
  // who lies beside whom, on either side: near all along, and neither above nor before it
  const beside = all.map((g) => {
    const best: (Guide | null)[] = [null, null], least = [Infinity, Infinity];
    for (const o of all) {
      if (o === g) continue;
      let far = 0, across = 0;
      for (const f of [0.1, 0.5, 0.95]) {
        mid(g, f, A), mid(o, f, B).sub(A), sideOf(g, f, D);
        const s = B.dot(D);
        (across += s / 3), (far += (Math.abs(s) + 1.8 * Math.sqrt(Math.max(0, B.lengthSq() - s * s))) / 3);
      }
      const k = across > 0 ? 1 : 0;
      if (far < least[k] && far < 4.2 * Math.max(g.w, o.w) && Math.abs(across) > 0.3 * g.w) (least[k] = far), (best[k] = o);
    }
    return best;
  });
  // (a long lock turns from the scalp to where it hangs at a point or two of its line: hair bends all along)
  for (const g of all)
    if (g.hangs && g.C.length > 6)
      for (let k = 0; k < 3; k++) {
        const was = g.C.map((p) => p.clone());
        for (let i = 1; i < was.length - 1; i++) g.C[i].lerp(A.copy(was[i - 1]).add(was[i + 1]).multiplyScalar(0.5), 0.5).addScaledVector(g.N[i], 0.12 * was[i].distanceTo(g.C[i]));
      }
  const paths = new Map(all.map((g) => [g, [new CatmullRomCurve3(g.C), new CatmullRomCurve3(g.N)] as const]));
  let seed = 3;
  const r = () => hash(seed++ * 1.313 + 0.7);
  all.forEach((g, gi) => {
    const long = paths.get(g)![0].getLength(), rows = Math.max(7, Math.min(18, Math.round(long / (0.011 * hs)))), per = Math.max(3, Math.round(g.w / (0.0052 * hs))), bunches = Array.from({ length: per + 1 }, () => [r() - 0.5, r(), r()]);
    const count = Math.round(clamp((2 * g.w) / (0.0052 * hs), 4, 14) * 3.8);
    for (let k = 0; k < count; k++) {
      const u = 2.1 * ((k + r()) / count - 0.5), o = beside[gi][u > 0 ? 1 : 0], b = Math.min(per, Math.floor(((u / 2.1) + 0.5) * (per + 0.999))), [bs, bl, bh] = bunches[b], ub = ((b + 0.5) / (per + 1) - 0.5) * 2.1 + 0.5 * bs;
      const blend = o ? (1 - g.tuft) * (1 - o.tuft) : 0, depth = r(), lift = lerp(-0.3, 1.05, depth), start = k % 5 < 3 ? 0.3 * r() ** 2 : -Math.min(0.12, ((0.004 + 0.009 * r()) * hs) / long), end = lerp(0.96, 1 + Math.min(0.16, (0.022 * hs) / long) * g.cut, r()) * lerp(0.95, 1, bl), half = lerp(0.0016, 0.0036, r()) * hs * (start < 0 ? 0.6 : 1), stray = r() > 0.93 ? 1 : 0;
      const tone = lerp(0.62, 1.04, depth) * lerp(0.88, 1.14, r()) * lerp(0.9, 1.1, bh), hairs = Math.max(2, Math.round((2 * half) / 0.00085)), first = Math.floor(r() * 400) * 100, lean = 0.22 * mess * (r() - 0.5) + stray * 0.7 * (r() - 0.5), bob = 6.28 * r();
      const [pa, na] = paths.get(g)!, [pb, nb] = o ? paths.get(o)! : [pa, na], base = sink.count;
      for (let i = 0; i < rows; i++) {
        // (some start a little before the lock does, down on the skin: from a parting to its middle, from a line out of it)
        const q = i / (rows - 1), f = clamp(lerp(start, end, q), 0, 1), before = Math.max(0, -lerp(start, end, q)), draw = lerp(0.5, 1, g.tuft) * smoothstep(0.15, 1, q);
        // (its place between two locks, or across the one it is of)
        const x = lerp(u, lerp(ub, 0, g.tuft), draw), way = lean * q * q + 0.05 * Math.sin(bob + 5 * q) * q;
        pa.getPoint(f, at), na.getPoint(f, nn);
        const hh = g.h[Math.round(f * (g.C.length - 1))];
        sideOf(g, f, D);
        const own = x * g.w * lerp(1, 0.8, q);
        if (blend > 0) {
          pb.getPoint(f, A), nb.getPoint(f, B);
          A.sub(at).multiplyScalar(Math.abs(x) * 0.5 * blend), at.add(A).addScaledVector(D, own * (1 - blend));
          nn.lerp(B, Math.abs(x) * 0.5 * blend);
        } else at.addScaledVector(D, own);
        nn.normalize();
        const after = Math.max(0, lerp(start, end, q) - 1);
        if (after) at.addScaledVector(pa.getPoint(0.72, B).sub(pa.getPoint(1, A)).normalize(), -after * long);
        if (before) at.addScaledVector(pa.getTangent(0, A), -before * long);
        at.addScaledVector(D, way * Math.min(0.02 * hs, 0.25 * long)).addScaledVector(nn, hh * (lerp(lift, -0.7, clamp(1 - (q * (end - start)) / 0.12, 0, 1) * (start < 0 ? 1 : 0)) + (0.5 * (bh - 0.4) + stray * 1.4 * r()) * q * mess));
        tan.copy(at);
        const sk = g.skin(at, f).slice() as Skin;
        for (const s of [-1, 1]) {
          sink.vertex(A.copy(tan).addScaledVector(D, s * half * (1 - 0.72 * q ** 3) * lerp(0.12, 1, smoothstep(0, 0.2, q))), B.copy(nn).addScaledVector(D, 0.45 * s + 0.35 * bs).normalize(), SHEET + first + ((s + 1) / 2) * hairs, q, sk);
          sink.tones[sink.count - 1] = tone * lerp(start < 0 ? 0.88 : 0.62, 1.06, smoothstep(0, 0.4, f));
        }
        if (i) {
          const v = base + i * 2;
          sink.idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
        }
      }
    }
  });
}

/**
 * Tight curls over what has been drawn into the hair since `from` (a place in its triangles): `many` of them,
 * each a small coil of a few hairs standing `out` of it with a radius `round`. What is under
 * them goes dark.
 */
export function frizz(c: Ctx, from: number, many: number, round: number, out: number): void {
  if (!c.combed) return;
  const sink = c.m('main'), { pos, nor, idx } = sink, hs = c.d.hs, sum: number[] = [], A = new Vector3(), B = new Vector3(), D = new Vector3(), n = new Vector3(), at = new Vector3(), x = new Vector3(), y = new Vector3(), last = idx.length;
  let all = 0;
  for (let t = from; t < last; t += 3) {
    A.fromArray(pos, idx[t] * 3), B.fromArray(pos, idx[t + 1] * 3).sub(A), D.fromArray(pos, idx[t + 2] * 3).sub(A);
    sum.push((all += B.cross(D).length() / 2));
  }
  const under = new Set(idx.slice(from, last)), sk = new Float32Array(BONE_COUNT);
  for (let k = 0, i = 0; k < many; k++) {
    const r = (q: number) => hash(k * 3.77 + q * 1.37 + from * 0.01), goal = ((k + r(0)) / many) * all;
    while (i < sum.length - 1 && sum[i] < goal) i++;
    const t = from + i * 3, u = Math.sqrt(r(1)), v = r(2), w = [1 - u, u * (1 - v), u * v];
    at.set(0, 0, 0), n.set(0, 0, 0);
    w.forEach((g, q) => (at.addScaledVector(A.fromArray(pos, idx[t + q] * 3), g), n.addScaledVector(A.fromArray(nor, idx[t + q] * 3), g)));
    n.normalize();
    x.set(r(3) - 0.5, r(4) - 0.5, r(5) - 0.5).cross(n).normalize(), y.crossVectors(n, x);
    sk.fill(0);
    for (let q = 0; q < 4; q++) sk[sink.si[idx[t] * 4 + q]] += sink.sw[idx[t] * 4 + q];
    const R = round * hs * lerp(0.6, 1.35, r(6)), high = out * hs * lerp(0.35, 1.3, r(7) * r(8) + 0.3 * r(9)), turns = lerp(0.9, 1.7, r(10)) * Math.PI * 2, base = sink.count, half = 0.3 * R + 0.00025 * hs, tone = lerp(0.6, 1.25, r(11)), first = Math.floor(r(12) * 400) * 100, m = 8;
    for (let j = 0; j <= m; j++) {
      const f = j / m, a = turns * f + 6.28 * r(13), g = R * lerp(1, 0.55, f);
      A.copy(at).addScaledVector(x, Math.cos(a) * g).addScaledVector(y, Math.sin(a) * g).addScaledVector(n, high * f - 0.0008 * hs);
      B.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
      for (const s of [-1, 1]) {
        D.copy(A).addScaledVector(n, s * half * 0.8).addScaledVector(B, s * half * 0.6);
        sink.vertex(D, _p.copy(n).addScaledVector(B, 0.7).normalize(), SHEET + first + ((s + 1) / 2) * 3, 0.1 + 0.5 * f, sk as Skin);
        sink.tones[sink.count - 1] = tone * lerp(0.7, 1.1, f);
      }
      if (j) {
        const v0 = base + j * 2;
        sink.idx.push(v0 - 2, v0 - 1, v0, v0 - 1, v0 + 1, v0);
      }
    }
  }
  for (const v of under) sink.tones[v] = 0.55 * (sink.tones[v] ?? 1);
}

/**
 * What has come loose of hair that is tied up: a few thin locks from the temples down beside the face, no two of one
 * length. (The faceted look's: its outlines are of long points.)
 */
export function wisps(c: Ctx, s: Scalp): void {
  const hs = c.d.hs, sk = c.rigid('Head');
  for (const [deg, long, out, from] of [[58, 0.15, 0.012, 0.05], [74, 0.1, 0.022, 0.03], [-60, 0.12, 0.016, 0.045], [-72, 0.17, 0.02, 0.03], [122, 0.13, 0.014, 0.02], [-126, 0.1, 0.02, 0.02]]) {
    const th = FRONT - deg * DEG, { p, n } = onHead(c, s.line(th) + from, th, 0.006), C: Vector3[] = [], N: Vector3[] = [], away = new Vector3(n.x, 0, n.z).normalize();
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      C.push(p.clone().addScaledVector(away, hs * (out * Math.sin(Math.PI * Math.min(1, f * 1.15)) + 0.004)).add(new Vector3(0, -long * hs * f, 0.012 * hs * Math.sin(f * 5 + deg))));
      N.push(away);
    }
    strand(c.m('main'), C, N, (f) => 0.0062 * hs * bladeW(f), (f) => 0.003 * hs * bladeW(f), sk, 0.45);
  }
}

/** A build with few triangles: fewer and broader locks, so that each keeps its bends. */
export const thinned = (c: Ctx): boolean => c.headDetail !== null || c.facet;

/** Hair on a head that is shaped as a real one, whose skull stands out over the neck behind: what hangs there hangs clear of it. */
const skulled = (c: Ctx): boolean => c.combed || c.facet;

/** Width and height of a lock along its length: full near the root, running out to a point. */
export const lockW = (f: number): number => (0.45 + 0.55 * smoothstep(0, 0.38, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, 2.6)), 0.9);
export const lockH = (f: number): number => (0.7 + 0.3 * smoothstep(0, 0.25, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, 2.5)), 0.7);

/** A lock lying on the head, from a root to a tip given in design head t and angle. Sizes in head units. */
export interface LockSpec {
  t0: number;
  th0: number;
  t1: number;
  th1: number;
  /** Half-width at its widest. */
  w: number;
  /** Half-height (default 0.42 of the width). */
  h?: number;
  /** The root sits at this fraction of the hair's thickness, so the lock above covers it (default 0.4). */
  root?: number;
  /** The tip stands this far off the hair. */
  tip?: number;
  /** Extra lift in the middle. */
  arch?: number;
  /** Sideways bow in the middle (radians round the head). */
  bow?: number;
  /** The tip hangs (+) or is raised (-) by this much. */
  drop?: number;
  segs?: number;
  /** From this fraction of its length on it leaves the head and goes its own way, curling up by so much a step (0.1 to 0.5). */
  fly?: [number, number];
  /** The way it takes, as the head's own t and angle, instead of the straight one from root to tip; and its half-width along it. */
  way?: (f: number) => [number, number];
  wide?: (f: number) => number;
  /** It is a thing by itself (a row of a braid), and no hair goes from it to the ones beside it. */
  whole?: boolean;
}

export function lock(c: Ctx, s: Scalp, o: LockSpec, channel = 'main'): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const n = Math.max(3, Math.round((o.segs ?? 5) * c.detail));
  const h0 = (o.h ?? o.w * 0.42) * hs;
  const C: Vector3[] = [];
  const N: Vector3[] = [];
  const hh: number[] = [], far: number[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const at = o.way?.(f);
    const t = clamp(at ? at[0] : T(c, lerp(o.t0, o.t1, f)), 0.01, 0.995);
    const th = at ? at[1] : lerp(o.th0, o.th1, f) + (o.bow ?? 0) * Math.sin(Math.PI * f);
    head.surf(t, th, _p, _n);
    const lim = limitAt(c, t);
    const hi = Math.min(h0, lim * 0.42) * lockH(f) * (at ? lerp(0.2, 1, smoothstep(0, 0.2, f)) : 1);
    const up = standAt(c, t);
    let lift = envAt(c, s, t, th) * lerp(o.root ?? 0.4, 1, smoothstep(0, 0.45, f)) - hi * 0.9 + ((o.arch ?? 0) * Math.sin(Math.PI * f) + (o.tip ?? 0) * f * f) * hs * up;
    lift = Math.max(Math.min(lift, lim - hi), 0.45 * hi + 0.001 * hs);
    const p = _p.clone().addScaledVector(_n, lift);
    if (o.fly && f > o.fly[0] && i > 1 && lim === Infinity) {
      const q = C[i - 1], way = q.clone().sub(C[i - 2]), step = way.length();
      p.copy(q).addScaledVector(way.divideScalar(step || 1).addScaledVector(N[i - 1], o.fly[1] * 0.5).add(_n.set(0, o.fly[1], 0)).normalize(), step);
      C.push(p), hh.push(hi), far.push(0);
      N.push(new Vector3().crossVectors(new Vector3().crossVectors(way, N[i - 1]), way).normalize());
      continue;
    }
    if (o.drop && lim === Infinity) p.y -= o.drop * hs * f * f * up;
    if (c.combed && i && Math.sin(th) < 0.2 && p.y < C[i - 1].y) {
      // (the skull turns in under itself toward the neck; hair does not go after it, but hangs)
      const q = C[i - 1], cz = c.d.headZ, was = hyp(q.x, q.z - cz), least = was - 0.4 * (q.y - p.y);
      if (hyp(p.x, p.z - cz) < least) (p.x = (q.x * least) / was), (p.z = cz + ((q.z - cz) * least) / was);
    }
    far.push(overNape(c, p, 0.5 * hi + 0.0025 * hs));
    C.push(p);
    N.push(far[i] > 0 ? _n.clone().setY(_n.y * 0.3).normalize() : _n.clone());
    hh.push(hi);
  }
  const hd = c.rigid('Head');
  if (guides && channel === 'main' && !o.whole) {
    const wide = Array.from({ length: n + 1 }, (_, i) => (o.wide ? o.wide(i / n) : o.w * lockW(i / n)) * hs), most = Math.max(...wide);
    guides.push({ C, N, w: most, h: hh, tuft: smoothstep(0.012, 0.026, (o.tip ?? 0) - (o.drop ?? 0)), cut: 1, skin: (_at, f) => (far[Math.round(f * n)] > 0 ? napeWeights(c, far[Math.round(f * n)]) : hd) });
    return;
  }
  strand(c.m(channel), C, N, (f) => (o.wide ? o.wide(f) : o.w * lockW(f)) * hs, (_f, i) => hh[i], far.some((v) => v > 0) ? (_at, f) => (far[Math.round(f * n)] > 0 ? napeWeights(c, far[Math.round(f * n)]) : hd) : hd, undefined, thinned(c));
}

/** A ring of locks rooted at design head t, each running down to `len` lower or just past the hairline. */
export interface Layer {
  t: number;
  n: number;
  len: number;
  w: number;
  h?: number;
  /** How far the tips may pass the hairline (design t; default 0.03). */
  over?: number;
  phase?: number;
}

/**
 * Cover the scalp in overlapping rings of locks, the upper ones lying over the
 * roots of the lower. `tweak` restyles each lock (a = degrees from the front,
 * sa = the same, signed: + is the character's right) or drops it.
 */
export function cover(c: Ctx, s: Scalp, layers: Layer[], tweak?: (o: LockSpec, a: number, sa: number, layer: number, i: number) => LockSpec | null | void): void {
  let seed = 11;
  const few = thinned(c), size = tune(c, 'locks'), mess = tune(c, 'mess'), long = tune(c, 'length');
  layers.forEach((L0, li) => {
    const L = few ? { ...L0, n: Math.ceil(L0.n * 0.6), w: L0.w * 1.55 } : { ...L0 };
    (L.n = Math.max(4, Math.round(L.n / size))), (L.w *= size), (L.h = L.h && L.h * Math.sqrt(size));
    for (let i = 0; i < L.n; i++) {
      const th = ((i + (L.phase ?? 0) + 0.3 * (hash(seed++) - 0.5)) / L.n) * Math.PI * 2;
      const r1 = hash(seed++);
      const r2 = hash(seed++);
      const lineD = remap(c, s.line(th), true);
      if (L.t < lineD + 0.03) continue;
      // (rings of roots as even as a row of tiles would read as one)
      const t0 = L.t + (li ? 0.055 * (hash(seed * 1.7) - 0.5) : 0);
      const t1 = Math.max(t0 - L.len * Math.max(0.85, long) * (0.85 + 0.3 * r1), lineD - (L.over ?? 0.03) * (L.over! < 0 ? 1 : 1 + 2.4 * (long - 1)));
      if (t0 - t1 < L.len * 0.3) continue;
      // nothing to draw where a hat covers it
      if (c.hatLine !== null && T(c, t1) > c.hatLine + 0.01) continue;
      const sway = mess * (0.1 * Math.sin(th * 3 + 1.3 * li) + 0.16 * (hash(seed * 2.3) - 0.5));
      let o: LockSpec = { t0, th0: th, t1, th1: th + sway, bow: -0.35 * sway, w: L.w * (0.75 + 0.5 * r2), h: L.h };
      if (tweak) {
        const r = tweak(o, fromFront(th), angDiff(th, FRONT) / DEG, li, i);
        if (r === null) continue;
        if (r) o = r;
      }
      // (tousled, some of them stand up at their ends; longer, all of them hang a little clear)
      if (mess > 1 || long > 1) o.tip = (o.tip ?? 0) + 0.022 * Math.max(0, mess - 1) * hash(seed * 3.7) + 0.012 * Math.max(0, long - 1);
      lock(c, s, o);
    }
  });
}

export const _skin = new Float32Array(BONE_COUNT);

/** Head above the jaw, then neck, then chest: hair resting on the shoulders stays there when the head turns. */
export function hangSkin(c: Ctx, y: number): Skin {
  const d = c.d;
  const hd = smoothstep(d.neckY + 0.005, d.chinY + 0.03, y);
  const ch = smoothstep(d.neckY + 0.03, d.shoulderY - 0.02, y);
  _skin.fill(0);
  _skin[BONE_INDEX.Head] = hd;
  _skin[BONE_INDEX.Chest] = (1 - hd) * ch;
  _skin[BONE_INDEX.Neck] = (1 - hd) * (1 - ch);
  return _skin as Skin;
}

/** Hair tied at `root`: with the head at the tie, and from there down on the bones a tail swings on (`HANG_BONES`), the one behind or one at a side. */
export function tailSkin(c: Ctx, root: Vector3, side = 0): (p: Vector3) => Skin {
  const hs = c.d.hs, J = c.rig.joints, y = J.TailTip.y, on = BONE_INDEX[side > 0 ? 'LeftTail' : side < 0 ? 'RightTail' : 'Tail'];
  return (p) => {
    const w = smoothstep(0.015 * hs, 0.065 * hs, p.distanceTo(root)), tip = side ? 0 : smoothstep(y + 0.03, y - 0.03, p.y);
    _skin.fill(0);
    _skin[BONE_INDEX.Head] = 1 - w;
    _skin[on] = w * (1 - tip);
    if (tip) _skin[BONE_INDEX.TailTip] = w * tip;
    return _skin as Skin;
  };
}

export interface CurtainOpts {
  /** Degrees from the front where the curtain starts on each side. */
  a0: number;
  /** Head t of the (hidden) top edge. */
  top: number;
  /** Height of the bottom edge above the floor, by degrees from the front. */
  bottom: (a: number) => number;
  /** Distance from the head (head units), by degrees from the front. */
  gap: number | ((a: number) => number);
  /** Thickness of the sheet (head units). */
  thick: number;
  /** Gap at the hidden top edge, growing to the full gap by head t `join` (so it emerges from under a scalp shell). */
  gapTop?: number;
  join?: number;
  /** Head t below which it stops following the skull and hangs straight. */
  hang?: number;
  /** Pull the ends in (+) or flick them out (-). */
  curl?: number;
  rows?: number;
  cols?: number;
  /** Only a band of the sheet, by how far down it lies (0 its top edge … 1 its bottom): a border on another sheet. */
  from?: number;
  to?: number;
  /** Hair: past the shoulders it lies on the back as wide as it hangs (`lieOn`), where a cloth spreads with them. */
  lies?: boolean;
  /** Rigid to the head (helmets) instead of draping onto neck and chest. */
  rigid?: boolean;
}

/** How far the nape stands off the neck where the skull runs into it, by angle and height: what goes up under a hood or a helmet keeps outside that. */
export const napeAt = (c: Ctx, theta: number, y: number): number => {
  const hs = c.d.hs, h = c.d.headY;
  // (and over the two cords of muscle behind)
  const cords = 0.006 * hs * (near(theta, 236 * DEG, 0.6) + near(theta, 304 * DEG, 0.6)) * smoothstep(h - 0.08 * hs, h - 0.03 * hs, y);
  return cords + 0.03 * hs * smoothstep(h - 0.055 * hs, h + 0.045 * hs, y) * lerp(0.3 + 20 * (napeSide(c) - 0.02), 1, near(theta, BACK, 1.9));
};

/**
 * A thick sheet hanging from the head around the sides and back: bobs, long
 * hair, helmet skirts, veils. Open towards the face.
 */
export function curtain(c: Ctx, channel: string, o: CurtainOpts): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const cz = c.d.headZ;
  const n = Math.max(1, Math.round((o.rows ?? 8) * ((o.to ?? 1) - (o.from ?? 0)) * c.detail));
  const cols = c.n(o.cols ?? 26);
  const th0 = FRONT - o.a0 * DEG;
  const th1 = FRONT - (360 - o.a0) * DEG;
  const hang = o.hang ?? 0.5;
  const yTop = head.sOf(o.top);
  const neck = c.t.torso, neckY = neck.sOf(neck.m('neckBase', 0.01)), _k = new Vector3();
  const rows = 2 * n + 1;
  let outer = true;
  const hd = c.rigid('Head');
  sheet(
    c.m(channel),
    rows,
    cols,
    (u, vv, out) => {
      const i = Math.round(vv * rows);
      outer = i <= n;
      const v = lerp(o.from ?? 0, o.to ?? 1, outer ? i / n : (rows - i) / n);
      const theta = th0 + (th1 - th0) * u;
      const a = fromFront(theta);
      const edge = smoothstep(0, 0.1, u) * smoothstep(1, 0.9, u);
      // (under locks of hairs it is only what is not seen through: it ends well above their tips, and unevenly)
      const y = lerp(yTop, o.bottom(a) + (c.combed && channel === 'main' ? (0.03 + 0.012 * Math.sin(a * 0.9 + 3 * theta) + 0.008 * Math.sin(a * 2.3)) * hs : 0), v);
      const t = clamp(Math.max(head.tOf(y), hang), 0, 1);
      head.surf(t, theta, _p, _n);
      let g = (typeof o.gap === 'number' ? o.gap : o.gap(a)) * hs;
      if (o.gapTop !== undefined) g = Math.min(g, lerp(o.gapTop * hs, g, smoothstep(o.top, o.join ?? o.top - 0.1, head.tOf(y))));
      // (nor does it stand further out than they do)
      if (skulled(c) && channel === 'main' && o.lies) g = Math.max(0.004, g - 0.011 * hs * smoothstep(0, 0.2, v));
      const gap = outer ? g : Math.max(0.002, g - o.thick * hs * edge * (0.35 + 0.65 * smoothstep(0, 0.25, v)));
      const len = hyp(_n.x, _n.z) || 1;
      // under the back of the skull the neck stands further out than the head: what hangs there lies on it
      // (its top edge stays where it was, under what it hangs from)
      // (behind, what reaches below the neck lies on the back, over what is worn there)
      const back = near(theta, BACK, 1.25);
      neck.pos(neck.tOf(Math.max(y, o.lies ? neckY : lerp(neckY, 0, back))), theta, _k);
      // (what ends above the collar asks nothing about the top, and is not drawn again with it)
      const low = back * smoothstep(neckY + 0.01, neckY - 0.012, y), flare = napeAt(c, theta, y) + (!o.lies && low > 0 && c.wears('top') ? topLayer(c) * low : 0);
      _k.x += flare * Math.cos(theta), _k.z += flare * Math.sin(theta);
      const out0 = (_k.x - _p.x) * Math.cos(theta) + (_k.z - _p.z) * Math.sin(theta), own = smoothstep(-0.012, 0.004, out0) * smoothstep(0, 0.2, v) * (skulled(c) && channel === 'main' && o.lies ? 0.5 : 1);
      _p.x += (_k.x - _p.x) * own, _p.z += (_k.z - _p.z) * own;
      const s = 1 - (o.curl ?? 0) * smoothstep(0.55, 1, v) * (outer ? 1 : 1.25);
      out.set((_p.x + (_n.x / len) * gap) * s, y, cz + (_p.z - cz + (_n.z / len) * gap) * s);
      if (o.lies && a > 90) lieOn(c, out, outer ? 0.007 : 0.001, false);
    },
    (p) => (o.rigid ? hd : hangSkin(c, p.y)),
    (p) => _n.set(p.x, 0, p.z - cz).multiplyScalar(outer ? 1 : -1),
  );
}

/** Transform with +Y along `up`: for cones, spikes, tufts standing on a surface. */
export function stand(pos: Vector3, up: Vector3, scale: V3, zHint = new Vector3(0, 0, 1)): Matrix4 {
  const y = up.clone().normalize();
  const x = new Vector3().crossVectors(y, zHint);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Matrix4().makeBasis(x, y, z).scale(new Vector3(scale[0], scale[1], scale[2])).setPosition(pos);
}

/**
 * How far the nose stands in front of the head's own surface at height y and
 * sideways distance x (reference metres): measured from the face's nose tip,
 * tapering up to the bridge between the eyes and down to the lip.
 */
export function noseAt(c: Ctx, y: number, x = 0): number {
  const head = c.t.head;
  const f = faceInfo(c);
  head.surf(head.m('nose'), FRONT, _p, _n);
  const tip = f.nose.z - _p.z;
  if (tip <= 1e-4) return 0;
  const U = c.d.hh / 0.235;
  const yTip = f.nose.y;
  const yRoot = head.sOf(lerp(head.m('eyes'), head.m('brow'), 0.5));
  // (its foot on the lip; under the tip it is cut off by a surface that rises from there, and is full nearly to the foot)
  const yBase = yTip - 0.05 * c.d.hh;
  const k = y >= yTip ? clamp((y - yTip) / Math.max(1e-5, yRoot - yTip), 0, 1.3) : clamp((yTip - y) / (yTip - yBase), 0, 1);
  const out = y >= yTip ? (Math.pow(1 - Math.min(1, k), 1.1) + 0.04) * (1 - smoothstep(1, 1.3, k)) : 1 - Math.pow(k, 2.4);
  const wide = (y >= yTip ? lerp(0.0125, 0.008, Math.pow(Math.min(1, k), 0.7)) : 0.0135) * U * clamp(tip / (0.024 * U), 0.6, 1.5) * Math.max(1, c.rig.params.noseWidth);
  // (a hooked nose stands furthest out half way up)
  const hook = 0.0062 * U * Math.max(0, c.rig.params.noseBridge) * Math.exp(-((((y - c.d.chinY) / c.d.hh - 0.388) / 0.048) ** 2));
  return (tip * out + hook) * Math.exp(-Math.pow(Math.abs(x) / wide, 2.2));
}

/** How far the lips stand out of the head at height y and at x off the middle: a mask clears them as it does the nose. */
export function lipsAt(c: Ctx, y: number, x = 0): number {
  const U = c.d.hh / 0.229, P = c.rig.params, h = (y - c.d.chinY) / U - 0.0435;
  return (0.0025 + 0.003 * P.lips) * U * Math.exp(-((h / (h < 0 ? 0.012 : 0.017)) ** 2) - Math.pow(Math.abs(x) / (0.024 * P.mouthWidth * U), 4));
}

/** Point on the head, pushed out along the normal (head units). */
export function onHead(c: Ctx, t: number, theta: number, out = 0): { p: Vector3; n: Vector3 } {
  c.t.head.surf(t, theta, _p, _n);
  return { p: _p.clone().addScaledVector(_n, out * c.d.hs), n: _n.clone() };
}

export const HAIR: Record<string, ChannelDef> = { main: { label: 'Hair', color: '@hair', kind: 'hair' } };
export const HAIR_BAND: Record<string, ChannelDef> = { ...HAIR, band: { label: 'Hair tie', color: '#d9534a', kind: 'cloth' } };

/** The sliders each style has, and where one stands if not at its usual base (`wave:0`: straight as it is cut, and can be waved). */
export const TUNES: Record<string, string> = {
  buzz: 'line volume',
  balding: 'length volume locks mess',
  short: 'length volume line locks mess part',
  tousled: 'length volume line locks mess part fringe',
  quiff: 'length volume line locks mess',
  spiky: 'length volume line locks mess',
  mohawk: 'length line volume',
  afro: 'volume line',
  ponytail: 'length volume line locks mess tie',
  wig: 'length volume line locks',
  bun: 'volume line locks mess tie',
  pigtails: 'length volume line locks mess part tie',
  sidelock: 'length volume',
  queue: 'length volume line',
  braid: 'length volume line locks mess',
  plaits: 'length volume line locks mess part',
  bob: 'length volume locks mess wave:0 fringe',
  nilewig: 'length volume locks fringe',
  long: 'length volume line locks mess wave part',
  undercut: 'length volume line locks mess',
  sidepart: 'length volume line locks mess part',
  flattop: 'length line',
  bowl: 'length volume locks mess fringe',
  pixie: 'length volume line locks mess part fringe',
  mullet: 'length volume line locks mess wave',
  curls: 'length volume line locks',
  ringlets: 'length volume line locks mess wave part',
  locs: 'length volume line locks mess wave part',
  cornrows: 'length volume line locks',
  puffs: 'volume line locks mess part tie',
  topknot: 'volume line locks mess tie',
  sideknot: 'volume line locks mess',
  halfup: 'length volume line locks mess wave tie',
  crownbraid: 'volume line locks mess part',
  chignon: 'volume line locks mess part',
  sidebraid: 'length volume line locks mess part',
  tonsure: 'length volume line locks mess',
  sidecut: 'length volume line locks mess wave part',
  beehive: 'length volume line locks mess',
  spacebuns: 'volume line locks mess part tie',
};

/** `more`: whatever else its definition says (where it belongs, who wears it). */
export function hairPart(id: string, label: string, scalp: (c: Ctx) => Scalp, extra?: (c: Ctx, s: Scalp) => void, channels = HAIR, warp?: (c: Ctx) => (p: Vector3, k: number, theta: number, t: number) => void, more: Partial<PartDef> = {}): void {
  SCALPS[id] = scalp;
  registerPart({
    id,
    slot: 'hair',
    label,
    channels,
    shape: Object.fromEntries((TUNES[id] ?? '').split(' ').filter(Boolean).map((t) => {
      const [k, base] = t.split(':') as [HairTune, string?];
      return [k, base ? { ...HAIR_SHAPE[k], base: Number(base) } : HAIR_SHAPE[k]];
    })),
    ...more,
    build(c) {
      const s = scalpOf(c) ?? finish(c, scalp(c));
      // (locks are parted by their own paint, `strand`. A lock is no fold of the one beside it, and what lies under them is
      // not black where a thinned build lets it through)
      c.m('main').ownShade = true;
      c.m('main').relief = 0.3;
      drawScalp(c, s, 'main', warp?.(c));
      groomed(c, () => extra?.(c, s), tune(c, 'mess'));
    },
  });
}

export const near = (theta: number, centre: number, width: number) => 1 - smoothstep(0, width, Math.abs(angDiff(theta, centre)));

// ---- cropped styles ----------------------------------------------------------

hairPart('buzz', 'Buzz cut', (c) => ({
  line: hairline(c, { front: 0.775, temple: 0.75, burn: 0.5, ear: 0.58, behind: 0.36, nape: 0.22 }),
  thick: () => 0.0045,
  inner: 1,
  fringe: 0.003,
  cols: 72,
}));

hairPart(
  'balding',
  'Balding',
  (c) => ({
    // a bare crown: what is left runs from temple to temple round the back
    line: hairline(c, { front: 0.9, temple: 0.86, burn: 0.5, ear: 0.58, behind: 0.36, nape: 0.22 }),
    top: (th) => lerp(0.6, 0.8, smoothstep(62, 94, fromFront(th))),
    bare: 66,
    thick: (_th, t) => 0.009 + 0.004 * smoothstep(0.7, 0.5, t),
    inner: 0.8,
    fringe: 0.004,
  }),
  (c, s) =>
    cover(c, s, [{ t: 0.77, n: 18, len: 0.26, w: 0.0165, h: 0.005 }, { t: 0.65, n: 18, len: 0.26, w: 0.015, h: 0.005, phase: 0.5 }, { t: 0.53, n: 17, len: 0.25, w: 0.014, h: 0.0045 }, { t: 0.42, n: 15, len: 0.22, w: 0.013, h: 0.004, phase: 0.5 }], (o, a) => {
      if (a < 74 + 16 * smoothstep(0.6, 0.75, o.t0)) return null;
      o.tip = 0.003;
    }),
);

/** Rings of locks for a short cut, crown to nape. */
export const CROP: Layer[] = [
  { t: 0.985, n: 9, len: 0.24, w: 0.022, h: 0.0065 },
  { t: 0.92, n: 14, len: 0.28, w: 0.019, h: 0.0065, phase: 0.5 },
  { t: 0.81, n: 18, len: 0.28, w: 0.0165, h: 0.0055 },
  { t: 0.68, n: 19, len: 0.27, w: 0.015, h: 0.005, phase: 0.5 },
  { t: 0.55, n: 18, len: 0.25, w: 0.014, h: 0.0045 },
  { t: 0.43, n: 15, len: 0.22, w: 0.013, h: 0.004, phase: 0.5 },
];

/** Which way hair with no middle parting is combed over: to one side as it is cut, across to the other as the slider goes. */
export const side = (c: Ctx): number => clamp(1 - tune(c, 'part') * (tune(c, 'part') > 0 ? 2 : 0), -1, 1) * (tune(c, 'part') < 0 ? 1 - 0.6 * tune(c, 'part') : 1);

hairPart(
  'short',
  'Short',
  (c) => ({
    line: hairline(c, { front: 0.76, temple: 0.735, burn: 0.47, ear: 0.58, behind: 0.34, nape: 0.2 }),
    // fuller on top, with a soft side part
    thick: (th, t) => 0.011 + 0.014 * smoothstep(0.55, 0.88, t) + 0.007 * near(th, FRONT - 0.5 * side(c), 1.4) * smoothstep(0.7, 0.85, t),
  }),
  (c, s) =>
    cover(c, s, CROP, (o, a, _sa, li) => {
      const way = side(c);
      if (li === 0) o.th1 += 0.55 * way;
      if (li === 1) {
        // the fringe is brushed to one side and its ends lift off the forehead
        const fr = 1 - smoothstep(30, 75, a);
        o.th1 += 0.34 * fr * way;
        o.t1 -= 0.02 * fr;
        o.tip = 0.009 * fr;
        o.arch = 0.005 * fr;
      }
      if (li >= 2) o.tip = 0.004;
    }),
);

hairPart(
  'quiff',
  'Quiff',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.74, burn: 0.5, ear: 0.58, behind: 0.36, nape: 0.22 }),
    thick: (th, t) => 0.01 + 0.01 * smoothstep(0.62, 0.9, t) + 0.036 * near(th, FRONT, 1.5) * smoothstep(0.7, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)) * tune(c, 'length'),
    inner: 0.8,
  }),
  (c, s) => {
    cover(c, s, CROP, (o, a, sa, li) => {
      // the quiff takes the front
      if (li <= 1 && a < 62) return null;
      if (li === 0) o.th1 += 0.3;
      // the sides are slicked back
      if (li === 2 && a < 112) {
        o.th1 = o.th0 + Math.sign(sa) * 0.6;
        o.t1 = Math.max(o.t1, o.t0 - 0.1);
      }
      if (li >= 3) o.tip = 0.004;
      return o;
    });
    // locks rising from the hairline and thrown back over the top
    for (let i = 0; i < 7; i++) {
      const sa = lerp(-52, 52, i / 6);
      const mid = 1 - Math.abs(sa) / 52;
      const th = FRONT + sa * DEG;
      lock(c, s, { t0: 0.775 - 0.012 * (1 - mid), th0: th, t1: 0.975, th1: th + sa * DEG * 0.25, w: 0.029, h: 0.012, root: 0.8, arch: 0.002, tip: (0.012 + 0.012 * mid * hash(i + 5)) * tune(c, 'length') ** 2, segs: 7 });
    }
  },
  HAIR,
  (c) => (p, _k, th, t) => {
    if (flatTop(c)) return;
    // sweep the front up and back
    const q = near(th, FRONT, 1.3) * smoothstep(0.72, 0.86, t) * (1 - smoothstep(0.94, 1, t));
    p.y += q * 0.014 * c.d.hs;
    p.z -= q * 0.006 * c.d.hs;
  },
);

hairPart(
  'spiky',
  'Spiky',
  (c) => ({
    line: hairline(c, { front: 0.75, temple: 0.73, burn: 0.5, ear: 0.58, behind: 0.34, nape: 0.21 }),
    thick: (_th, t) => 0.01 + 0.009 * smoothstep(0.6, 0.9, t),
    inner: 0.8,
  }),
  (c, s) => {
    let k = 1;
    cover(
      c,
      s,
      [
        { t: 0.96, n: 7, len: 0.1, w: 0.02, h: 0.01 },
        { t: 0.895, n: 13, len: 0.1, w: 0.019, h: 0.01, phase: 0.5 },
        { t: 0.815, n: 18, len: 0.1, w: 0.018, h: 0.009, over: 0 },
        { t: 0.71, n: 19, len: 0.14, w: 0.016, h: 0.008, phase: 0.5 },
        { t: 0.6, n: 18, len: 0.24, w: 0.014, h: 0.005 },
        { t: 0.46, n: 16, len: 0.24, w: 0.013, h: 0.0045, phase: 0.5 },
      ],
      (o, a, _sa, li) => {
        if (li <= 3) {
          // tufts: rooted where they stand, out and up, each its own length and leaning its own way
          // (behind, the lower ones lie down)
          if (li === 3 && a < 60) return null;
          if (li === 3 && a > 105) return void (o.tip = 0.008);
          const up = li === 3 ? 0.5 : li === 2 ? lerp(1, 0.4, smoothstep(80, 130, a)) : 1;
          const r = hash(k++), r2 = hash(k * 3.1) - 0.5;
          o.t1 = o.t0 + 0.045;
          o.t0 -= 0.05;
          o.th1 = o.th0 + 0.5 * r2 * tune(c, 'mess');
          o.bow = -0.12 * r2;
          o.root = 0.7;
          const tall = tune(c, 'length') ** 1.5;
          o.tip = (0.016 + 0.024 * r) * up * tall;
          o.drop = -(0.012 + 0.014 * hash(k * 1.9)) * up * tall;
          o.segs = 5;
        } else o.tip = 0.006;
        return o;
      },
    );
  },
);

// ---- styles that stand up ------------------------------------------------------

export const bladeW = (f: number): number => Math.pow(Math.max(0, 1 - Math.pow(f, 1.7)), 0.85);

hairPart(
  'mohawk',
  'Mohawk',
  (c) => ({
    line: hairline(c, { front: 0.775, temple: 0.75, burn: 0.52, ear: 0.58, behind: 0.38, nape: 0.24 }),
    thick: (th, t) => 0.004 + (flatTop(c) ? 0.004 * near(th, FRONT, 0.5) + 0.004 * near(th, BACK, 0.5) : 0) * smoothstep(0.3, 0.6, t),
    inner: 1,
    fringe: 0.003,
    cols: 72,
  }),
  (c) => {
    if (flatTop(c)) return;
    // a fan of blades along the midline, tallest over the crown
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const X = new Vector3(1, 0, 0);
    const N = 17;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      const front = s < 0.36;
      const t = front ? lerp(0.8, 1, s / 0.36) : lerp(1, 0.46, (s - 0.36) / 0.64);
      // none where a crown sits
      if (standAt(c, T(c, t)) < 0.5) continue;
      c.t.head.surf(T(c, t), front ? FRONT : BACK, _p, _n);
      const h = (0.05 + 0.05 * Math.sin(Math.PI * clamp(s * 0.85 + 0.16, 0, 1))) * (0.9 + 0.2 * hash(i + 3)) * hs * tune(c, 'length');
      // each blade leans back and hooks a little at its tip
      const dir = _n.clone().add(new Vector3(0, 0.2, -0.4)).normalize();
      const base = _p.clone().addScaledVector(_n, -0.008 * hs);
      const C: Vector3[] = [];
      for (let j = 0; j <= 5; j++) {
        const f = j / 5;
        C.push(base.clone().addScaledVector(dir, h * f).add(new Vector3(0, -0.1 * h * f * f, -0.22 * h * f * f)));
      }
      strand(c.m('main'), C, C.map(() => X), (f) => 0.027 * hs * bladeW(f), (f) => (0.0125 + 0.003 * (i % 2)) * hs * tune(c, 'volume') * (0.45 + 0.55 * bladeW(f)) * (f < 1 ? 1 : 0), hd, 1);
    }
  },
);

/** Puffs: 0 in the creases between them, 1 on top of each (cells in space). */
export function puffs(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let d1 = 9;
  let d2 = 9;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let cc = -1; cc <= 1; cc++) {
        const n = (ix + a) * 17.31 + (iy + b) * 41.77 + (iz + cc) * 73.13;
        const d = hyp(ix + a + hash(n) - x, iy + b + hash(n + 5.3) - y, iz + cc + hash(n + 9.1) - z);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
  return smoothstep(0, 0.62, d2 - d1);
}

hairPart('afro', 'Afro', (c) => {
  // a ball of hair around the head, opened at the face, its surface in puffs
  const head = c.t.head;
  const hs = c.d.hs;
  const centre = new Vector3(0, head.sOf(T(c, 0.6)), c.d.headZ - 0.012 * hs);
  const R = (0.112 + 0.028 * tune(c, 'volume')) * hs;
  const P = new Vector3();
  const N = new Vector3();
  return {
    line: hairline(c, { front: 0.71, temple: 0.66, burn: 0.44, ear: 0.36, behind: 0.28, nape: 0.22, overEars: true }),
    thick: (th, t, k) => {
      head.surf(t, th, P, N);
      P.sub(centre);
      const b = P.dot(N);
      const d = -b + Math.sqrt(Math.max(0, b * b - (P.lengthSq() - R * R)));
      const full = Math.max(0, d / hs - 0.016) / (R > 0 ? tune(c, 'volume') : 1) * smoothstep(-0.05, 0.22, k);
      P.addScaledVector(N, d).multiplyScalar(4.6 / R);
      const puff = (puffs(P.x + 3.1, P.y + 1.7, P.z + 5.3) - 0.5) * 0.0145 * smoothstep(0, 0.12, k) * clamp(full / 0.02, 0, 1);
      return 0.016 + full + puff;
    },
    lip: 0.09,
    fringe: 0.004,
    rows: 26,
    cols: 100,
  };
}, (c) => frizz(c, 0, 4200, 0.0036, 0.011));

// ---- tied back -----------------------------------------------------------------

export const tiedScalp = (c: Ctx): Scalp => ({
  line: hairline(c, { front: 0.775, temple: 0.745, burn: 0.5, ear: 0.58, behind: 0.4, nape: 0.26 }),
  thick: (_th, t) => 0.009 + 0.005 * smoothstep(0.5, 0.9, t),
});

/**
 * Hair combed to a tie: a lock from each root (the head's own t and angle), side by side and in one flow, each going the
 * shortest way over the skull and growing narrower as they come together (from the brow to a tie low down that way is back
 * over the crown, not round by the ears). `tie` may be a place for each; `ends`: they lie loose there, each to a point.
 * `bumps`: so many knots down each (a row braided to the scalp), all of one width `w`.
 */
export function comb(c: Ctx, s: Scalp, roots: [number, number][], tie: [number, number] | [number, number][], h = 0.0052, o: { ends?: boolean; bumps?: number; w?: number; skirt?: number } = {}): void {
  const head = c.t.head, hs = c.d.hs, C = new Vector3(0, head.sOf(T(c, 0.62)), c.d.headZ);
  const dir = ([t, th]: [number, number]) => head.pos(clamp(t, 0.01, 0.995), th, _p).clone().sub(C).normalize();
  const one = !Array.isArray(tie[0]), to = one ? dir(tie as [number, number]) : null, tos = one ? [] : (tie as [number, number][]).map(dir), at = (i: number) => to ?? tos[i], from = roots.map(dir), q = new Vector3();
  const crown = dir([T(c, 0.93), BACK]);
  const over = from.map((d, i) => d.clone().add(at(i)).multiplyScalar(0.6).addScaledVector(crown, 1.3 * smoothstep(1.1, 2.5, d.angleTo(at(i))) * (one || o.bumps ? 1 : 0)));
  const arc = (i: number, f: number, out: Vector3) => out.copy(from[i]).multiplyScalar((1 - f) ** 2).addScaledVector(over[i], 2 * f * (1 - f)).addScaledVector(at(i), f * f).normalize();
  const l = new Vector3(), r = new Vector3(), R = 0.1;
  from.forEach((d, i) => {
    const span = d.angleTo(at(i));
    if (span < 0.3) return;
    const i0 = Math.max(0, i - 1), i1 = Math.min(from.length - 1, i + 1), odd = i % 2;
    lock(c, s, {
      t0: 0, th0: 0, t1: 0, th1: 0, w: 0,
      h: h * (odd ? 0.75 : 1.05),
      root: 0.5,
      whole: !!o.bumps,
      segs: o.bumps ? o.bumps * 2 : Math.max(4, Math.round(span * 4)),
      tip: o.ends ? 0.004 : 0,
      way: (f) => {
        arc(i, f, q);
        // out along the way from the middle of the skull to its surface
        let out = R * hs, t = 0, th = 0;
        for (let k = 0; k < 5; k++) {
          t = clamp(head.tOf(C.y + q.y * out), 0.01, 0.995);
          th = Math.atan2(q.z, q.x);
          out = head.pos(t, th, _p).sub(C).length();
        }
        // (round the ear, not over it)
        return [Math.max(t, Math.min(0.97, s.line(th)) + 0.012), th];
      },
      // (the hairline is the shell's: a lock comes out of it from nothing)
      wide: o.bumps ? (f) => (o.w ?? 0.007) * (0.84 + 0.3 * Math.abs(Math.sin(f * o.bumps! * Math.PI))) * smoothstep(-0.02, 0.05, f) : (f) => (o.ends ? hangW(f, 3) / (0.55 + 0.45 * smoothstep(0, 0.18, f)) : 1) * clamp((0.62 * R * arc(i0, f, l).distanceTo(arc(i1, f, r))) / Math.max(1, i1 - i0), 0.0045, (thinned(c) ? 0.04 : 0.021) * tune(c, 'locks')) * (odd ? 0.92 : 1.12) * lerp(0.15, 1, smoothstep(0, 0.22, f)),
    });
  });
}

/** Hair drawn back to a tie at the back of the head, at design head t `tie`. */
export function slicked(c: Ctx, s: Scalp, tie: number): void {
  const n = Math.round((thinned(c) ? 16 : 34) / tune(c, 'locks'));
  comb(c, s, Array.from({ length: n }, (_, i) => {
    const th = BACK + ((i + 0.5) / n + 0.006 * Math.sin(i * 2.7)) * Math.PI * 2;
    return [s.line(th) + 0.012, th] as [number, number];
  }).concat(
    // (between what goes over the crown and what goes round by the ears there would be a bare patch)
    [1, -1].flatMap((sgn) => Array.from({ length: thinned(c) ? 2 : 4 }, (_, i): [number, number] => [s.line(FRONT - sgn * (50 + 9 * i) * DEG) + 0.045 + 0.012 * (i % 2), FRONT - sgn * (50 + 9 * i) * DEG])),
  ), [T(c, tie), BACK], 0.0052 * (0.4 + 0.6 * tune(c, 'mess')));
}

/** Hair parted down the middle, each half drawn to a tie of its own: at design head t `tie`, `a` radians round from the side towards the back. */
export function parted(c: Ctx, s: Scalp, tie: number, a: number): void {
  const n = Math.round((thinned(c) ? 9 : 17) / tune(c, 'locks')), m = thinned(c) ? 3 : 6, at = 22 * DEG * tune(c, 'part'), h = 0.0052 * (0.4 + 0.6 * tune(c, 'mess'));
  for (const sgn of [1, -1]) {
    const side = (k: number) => FRONT - sgn * k, roots: [number, number][] = [];
    // along the hairline from the brow to the nape, and back over the crown down the parting
    for (let i = 0; i < n; i++) {
      const th = side(((i + 0.4) / n) * Math.PI);
      roots.push([s.line(th) + 0.012, th]);
    }
    for (let i = 0; i < m; i++) roots.push([T(c, 0.36 + (0.63 / m) * i), side(Math.PI - 0.05)]);
    for (let i = 0; i < m; i++) {
      const t = 0.975 - (0.18 / m) * i;
      roots.push([T(c, t), side(0.05 / (0.25 + 4 * (1 - t))) - at * smoothstep(1, 0.9, t)]);
    }
    comb(c, s, roots, [T(c, tie), side(Math.PI / 2 + a)], h);
  }
}

/** Catmull-Rom through the points, `sub` steps per span. */
export function smooth(pts: Vector3[], sub: number): Vector3[] {
  const out: Vector3[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, n - 1)];
    for (let j = 0; j < sub; j++) {
      const u = j / sub;
      const u2 = u * u;
      const u3 = u2 * u;
      out.push(
        new Vector3()
          .addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u)
          .addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1)
          .addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u)
          .addScaledVector(p3, 0.5 * u3 - 0.5 * u2),
      );
    }
  }
  out.push(pts[n - 1].clone());
  return out;
}

export const tailW = (f: number): number => (0.5 + 0.5 * smoothstep(0, 0.22, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, 2.6)), 0.8);
export const _x = new Vector3(1, 0, 0);

/**
 * A tail of hair: a few thick locks down one path, fanning apart and ending in
 * points at different lengths. `fan` is the direction they spread in.
 */
export function tail(c: Ctx, path: Vector3[], r: number, fan: Vector3, skinAt: Skin | ((p: Vector3) => Skin), count = 4): void {
  const base = smooth(path, 2);
  const n = base.length;
  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) - 0.5 : 0;
    const short = 1 - 0.22 * hash(i * 3.7 + 1) - (i % 2 ? 0.1 : 0);
    const C: Vector3[] = [];
    const N: Vector3[] = [];
    for (let j = 0; j < n; j++) {
      // shorter locks stop part-way down the path
      const g = (j / (n - 1)) * short * (n - 1);
      const j0 = Math.min(Math.floor(g), n - 2);
      const p = base[j0].clone().lerp(base[j0 + 1], g - j0);
      const f = j / (n - 1);
      // (gathered at the tie, and round: the middle of it stands out behind, the sides fall back)
      p.addScaledVector(fan, u * r * lerp(0.35, 1.8, smoothstep(0, 0.4, f)));
      p.z -= ((i % 2 ? 0.35 : -0.1) + 0.5 - 2 * u * u) * r * smoothstep(0, 0.3, f);
      C.push(p);
      _tan.copy(base[Math.min(j0 + 1, n - 1)]).sub(base[Math.max(j0 - 1, 0)]).normalize();
      const up = new Vector3().crossVectors(fan, _tan);
      if (up.lengthSq() < 1e-6) up.set(0, 0, -1);
      N.push(up.normalize());
    }
    strand(c.m('main'), C, N, (f) => r * 0.9 * tailW(f), (f) => r * 0.74 * tailW(f), skinAt, 1);
  }
}

/** Moves a point out of the torso until it stands `need` off its skin, the shortest way. */
export function clearOf(c: Ctx, p: Vector3, need: number): void {
  const torso = c.t.torso;
  if (p.y > c.d.shoulderY + 0.085) return;
  for (let k = 0; k < 4; k++) {
    torso.surf(torso.tOf(p.y), Math.atan2(p.z, p.x), _p, _n);
    const d = _q.copy(p).sub(_p).dot(_n);
    if (d >= need) return;
    p.addScaledVector(_n, need - d);
  }
}

/** Hair that hangs down behind lies on the back and on what is worn there: moves a point out to `off` clear of it. */
export function offBack(c: Ctx, p: Vector3, off: number): Vector3 {
  const torso = c.t.torso, y = p.y - 0.01;
  if (y > c.d.shoulderY + 0.05) return p;
  torso.pos(torso.tOf(y), BACK, _p);
  const k = smoothstep(c.d.shoulderY + 0.05, c.d.shoulderY + 0.01, y), z = (over: number) => _p.z - (over + off) * k + (y > c.d.shoulderY + 0.01 ? 0.004 : 0);
  // (as in `lieOn`: what hangs clear of any coat does not ask which)
  if (p.z > z(MOST_OVER)) p.z = Math.min(p.z, z(wornOver(c)));
  return p;
}

hairPart(
  'ponytail',
  'Ponytail',
  tiedScalp,
  (c, s) => {
    const hs = c.d.hs;
    const high = 0.72 + 0.16 * tune(c, 'tie') * (tune(c, 'tie') < 0 ? 1.6 : 1), t0 = c.hatLine !== null ? Math.min(high, c.hatLine - 0.14) : high;
    slicked(c, s, t0);
    if (c.hoodUp) return;
    const { p, n } = onHead(c, T(c, t0), BACK, 0);
    const path: [number, number, number][] = [
      [0, 0, 0.012],
      [0, 0.01, -0.024],
      [0, 0.002, -0.05],
      [0, -0.04, -0.066],
      [0, -0.1, -0.066],
      [0, -0.165, -0.058],
      [0, -0.225, -0.046],
    ];
    const long = tune(c, 'length');
    const pts = path.map(([x, y, z]) => offBack(c, new Vector3(p.x + x * hs, p.y + (y < 0 ? y * long : y) * hs, p.z + z * hs), 0.012 * hs));
    tail(c, pts, 0.027 * hs * (0.4 + 0.6 * tune(c, 'volume')), _x, tailSkin(c, pts[1]), 4);
    ball(c.m('band'), stand(pts[1].clone().lerp(pts[2], 0.3), n.clone().add(new Vector3(0, 0.3, 0)), [0.018 * hs, 0.009 * hs, 0.018 * hs]), c.rigid('Head'), { rows: 6, cols: 10 });
  },
  HAIR_BAND,
);

hairPart(
  'wig',
  'Powdered wig',
  (c) => ({
    line: hairline(c, { front: 0.79, temple: 0.76, burn: 0.5, ear: 0.58, behind: 0.4, nape: 0.26 }),
    thick: (_th, t) => 0.013 + 0.006 * smoothstep(0.5, 0.9, t),
  }),
  (c, s) => {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = 0.4;
    slicked(c, s, t0);
    if (c.hoodUp) return;
    // two rolls of curl over each ear, one above the other, lying front to back (a hat sits down on the upper pair)
    const curl = (q: Vector3) => {
      const g = 1 + 0.1 * Math.sin(8 * q.z + 2 * Math.atan2(q.y, q.x));
      (q.x *= g), (q.y *= g);
    };
    for (const a of [-0.15, Math.PI + 0.15]) {
      for (const [t, r, len] of [[0.61, 0.021, 0.046], [0.47, 0.025, 0.052]] as const) {
        if (c.hatLine !== null && T(c, t) > c.hatLine - 0.08) continue;
        const { p, n } = onHead(c, T(c, t), a, 0.012);
        ball(c.m('main'), stand(p, n, [r * hs, r * 0.9 * hs, len * hs]), hd, { rows: 8, cols: 12, warp: curl });
      }
    }
    // the queue down the neck, tied with a black bow
    const { p, n } = onHead(c, T(c, t0), BACK, 0);
    const pts = ([[0, 0, 0.01], [0, -0.012, -0.022], [0, -0.05, -0.036], [0, -0.11, -0.04], [0, -0.165, -0.034]] as const).map(([x, y, z]) => offBack(c, new Vector3(p.x + x * hs, p.y + (y < -0.02 ? -0.02 + (y + 0.02) * tune(c, 'length') : y) * hs, p.z + z * hs), 0.008 * hs));
    const swung = tailSkin(c, pts[1]);
    tail(c, pts, 0.017 * hs, _x, swung, 3);
    const k = pts[1].clone().lerp(pts[2], 0.25).addScaledVector(n, 0.012 * hs), up = n.clone().add(new Vector3(0, 0.2, 0));
    for (const sx of [1, -1]) ball(c.m('band'), stand(k.clone().add(new Vector3(sx * 0.03 * hs, 0, 0)), up, [0.03 * hs, 0.007 * hs, 0.019 * hs]), hd, { rows: 5, cols: 8 });
    ball(c.m('band'), stand(k, up, [0.009 * hs, 0.009 * hs, 0.009 * hs]), hd, { rows: 5, cols: 8 });
    for (const sx of [1, -1]) strand(c.m('band'), [0, 0.5, 1].map((f) => k.clone().add(new Vector3(sx * 0.012 * hs * (0.4 + f), -0.05 * hs * f, -0.004 * hs * f))), [n, n, n], () => 0.007 * hs, () => 0.0015 * hs, swung, 1);
  },
  { main: { label: 'Wig', color: '#e8e4d8', kind: 'hair' }, band: { label: 'Ribbon', color: '#1c1c22', kind: 'cloth' } },
  undefined,
  { ...filed('sail-wasteland') },
);

/** A knot of hair wound round, standing on the head at `p` along `n`. */
export function knot(c: Ctx, p: Vector3, n: Vector3, r: number, high = 0.86): void {
  // (small as it is, it stays round in a thinned build)
  const g0 = c.m('main').grids.length / 3;
  for (const i of [2, 5, 8]) c.m('main').frame.push(g0, 0, i);
  for (const i of [0, 3, 6, 9, 12, 15]) c.m('main').frame.push(g0, 1, i);
  ball(c.m('main'), stand(p, n, [r, r * high, r]), c.rigid('Head'), {
    rows: 10,
    cols: 18,
    warp: (q) => {
      const g = 1 + 0.07 * Math.sin(3 * Math.atan2(q.z, q.x) + 5 * q.y) * (1 - q.y * q.y);
      q.x *= g;
      q.z *= g;
    },
  });
}

hairPart(
  'bun',
  'Bun',
  tiedScalp,
  (c, s) => {
    const hs = c.d.hs;
    // a top knot, or a low bun when a hat needs the top of the head
    const low = c.hatLine !== null;
    const at = 0.9 + 0.44 * Math.min(0, tune(c, 'tie')) + 0.05 * Math.max(0, tune(c, 'tie'));
    slicked(c, s, low ? 0.46 : at);
    if (c.hoodUp) return;
    const { p, n } = low ? onHead(c, Math.min(T(c, 0.46), c.hatLine! - 0.2), BACK, 0.022) : onHead(c, T(c, at), BACK, 0.02);
    const r = (low ? 0.03 : c.facet ? 0.046 : 0.037) * hs * (0.5 + 0.5 * tune(c, 'volume'));
    if (c.facet) wisps(c, s);
    // wound round: grooves spiral over the knot
    knot(c, p, n, r);
    const base = p.clone().addScaledVector(n, -r * 0.62);
    ball(c.m('band'), stand(base, n, [r * 0.72, r * 0.3, r * 0.72]), c.rigid('Head'), { rows: 5, cols: 12 });
    // loose ends stick out of it
    const side = new Vector3().crossVectors(n, new Vector3(1, 0, 0)).normalize();
    for (const [sx, sy, len] of [[0.95, 0.2, 1.4], [-0.9, 0.3, 1.25]] as const) {
      const dir = new Vector3(sx, 0, 0).addScaledVector(n, sy).addScaledVector(side, -0.35).normalize();
      const C = [0.6, 0.85, 1.1, len].map((f) => p.clone().addScaledVector(dir, r * f).addScaledVector(n, -0.5 * r * (f - 0.6) * f));
      strand(c.m('main'), C, C.map(() => n), (f) => r * 0.26 * bladeW(f), (f) => r * 0.2 * bladeW(f), c.rigid('Head'), 1);
    }
  },
  HAIR_BAND,
);

hairPart(
  'pigtails',
  'Pigtails',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.36, nape: 0.24 }, 22 * tune(c, 'part')),
    // centre parting: a little dip along the midline at the front
    thick: (th, t) => 0.011 + 0.007 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)),
  }),
  (c, s) => {
    const hs = c.d.hs;
    const d = c.d;
    // parted in the middle and drawn down and back to the ties
    const high = 0.63 + 0.17 * tune(c, 'tie'), t0 = c.hatLine !== null ? Math.min(high, c.hatLine - 0.14) : high;
    parted(c, s, t0, 14 * DEG);
    if (c.hoodUp) return;
    for (const sgn of [1, -1]) {
      const { p } = onHead(c, T(c, t0), sgn > 0 ? -14 * DEG : 194 * DEG, 0);
      // stop above the shoulder, however short the neck is
      const drop = clamp(p.y - (d.shoulderY + 0.075), 0.03 * hs, 0.15 * hs * tune(c, 'length')) / hs;
      const path: [number, number, number][] = [
        [-0.01, 0, 0],
        [0.026, 0.008, -0.004],
        [0.05, -0.008, -0.009],
        [0.062, -0.4 * drop, -0.013],
        [0.06, -0.75 * drop, -0.013],
        [0.05, -drop, -0.01],
      ];
      const pts = path.map(([x, y, z]) => new Vector3(p.x + sgn * x * hs, p.y + y * hs, p.z + z * hs));
      tail(c, pts, 0.022 * hs * (0.4 + 0.6 * tune(c, 'volume')), new Vector3(0, 0, 1), tailSkin(c, pts[1], sgn), 3);
      ball(c.m('band'), stand(pts[1].clone().lerp(pts[2], 0.25), new Vector3(sgn, -0.25, 0), [0.016 * hs, 0.008 * hs, 0.016 * hs]), c.rigid('Head'), { rows: 6, cols: 10 });
    }
  },
  HAIR_BAND,
);

/**
 * A plait down a path: lobes laid over each other to left and right, growing slimmer to a tie and a tuft below it.
 * `side` is the direction the strands cross in.
 */
export function plait(c: Ctx, path: Vector3[], r: number, side: Vector3, skinAt: (p: Vector3) => Skin, loose = true, channel = 'main'): void {
  const base = smooth(path, 3);
  // (a curve through a few points cuts the corner over the shoulder: each point of it is put clear of what is worn there)
  if (loose) for (const p of base) clearOf(c, p, 0.9 * wornOver(c) + 0.8 * r);
  const n = base.length;
  const run = [0];
  for (let i = 1; i < n; i++) run.push(run[i - 1] + base[i].distanceTo(base[i - 1]));
  const len = run[n - 1];
  // by length along the path, so the lobes are as long where the path's points are far apart
  const at = (f: number, out: Vector3): Vector3 => {
    const g = clamp(f, 0, 1) * len;
    let i = 0;
    while (i < n - 2 && run[i + 1] < g) i++;
    return out.copy(base[i]).lerp(base[i + 1], (g - run[i]) / Math.max(1e-6, run[i + 1] - run[i]));
  };
  const N = Math.max(5, Math.round(len / (r * 1.0)));
  const tan = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < N; i++) {
    const f = (i + 0.5) / N;
    const rr = r * (1 - 0.34 * f);
    at(f + 0.5 / N, tan).sub(at(f - 0.5 / N, q)).normalize();
    const sgn = i % 2 ? 1 : -1;
    at(f, q).addScaledVector(side, sgn * rr * 0.3);
    // each lobe leans across the plait towards the next
    const up = tan.clone().multiplyScalar(-1).addScaledVector(side, -sgn * 0.62).normalize();
    ball(c.m(channel), stand(q, up, [rr * 0.74, (len / N) * 0.98, rr * 0.66], side), (p) => skinAt(p), { rows: 5, cols: 8 });
  }
  // (few triangles leave gaps between the lobes: a cord down the middle closes them)
  if (thinned(c)) sweep(c.m(channel), base.filter((_, i) => i % 3 === 0 || i === n - 1), (f) => r * 0.85 * (1 - 0.34 * f), skinAt, { cols: 5 });
  if (!loose) return;
  const end = base[n - 1];
  tan.copy(end).sub(base[n - 2]).normalize();
  ball(c.m('band'), stand(end, tan, [r * 0.62, r * 0.3, r * 0.6]), skinAt(end), { rows: 5, cols: 8 });
  tail(c, [end.clone(), end.clone().addScaledVector(tan, r * 1.1), end.clone().addScaledVector(tan, r * 2.5)], r * 0.5, side, skinAt(end), 3);
}

/** How far whatever is worn on the chest and back stands off the skin, for hair that lies on it. */
/** The most `wornOver` can be. */
const MOST_OVER = 0.056;
export const wornOver = (c: Ctx): number => (c.has('top', 'armor') ? 0.034 : c.has('top', 'outer') ? 0.026 : 0.014) + (c.has('cape') ? 0.022 : 0);

hairPart(
  'braid',
  'Braid',
  tiedScalp,
  (c, s) => {
    const hs = c.d.hs;
    const d = c.d;
    const torso = c.t.torso;
    slicked(c, s, 0.42);
    if (c.hoodUp) return;
    const { p } = onHead(c, Math.min(T(c, 0.4), (c.hatLine ?? 1) - 0.2), BACK, 0.012);
    const r = 0.021 * hs * (0.45 + 0.55 * tune(c, 'volume'));
    // it hangs plumb from the nape, and lies on the back where the shoulder blades push it out
    const yEnd = Math.max(d.hipY + 0.14, p.y - (p.y - Math.min(p.y - 0.12, d.chestY + 0.005)) * tune(c, 'length'));
    const pts: Vector3[] = [p.clone().add(new Vector3(0, 0.004, 0.012 * hs)), p.clone().add(new Vector3(0, -0.012 * hs, -0.012 * hs))];
    let z = pts[1].z;
    const y0 = pts[1].y;
    for (let i = 1; i <= 7; i++) {
      const y = lerp(y0, yEnd, i / 7);
      if (y < d.shoulderY + 0.03) {
        torso.pos(torso.tOf(y), BACK, _p);
        z = Math.min(z, _p.z - wornOver(c) - r * 0.6);
      }
      pts.push(new Vector3(0.006 * hs * Math.sin(i * 1.3), y, z));
    }
    plait(c, pts, r, _x, tailSkin(c, pts[1]));
  },
  HAIR_BAND,
);

hairPart(
  'plaits',
  'Two plaits',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.36, nape: 0.24 }, 22 * tune(c, 'part')),
    // centre parting: a little dip along the midline at the front
    thick: (th, t) => 0.011 + 0.006 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)),
  }),
  (c, s) => {
    const hs = c.d.hs;
    const d = c.d;
    const torso = c.t.torso;
    // parted in the middle and drawn down behind the ears
    parted(c, s, 0.4, 22 * DEG);
    if (c.hoodUp) return;
    const t0 = Math.min(T(c, 0.38), (c.hatLine ?? 1) - 0.2);
    const r = 0.017 * hs * (0.45 + 0.55 * tune(c, 'volume'));
    const yEnd = Math.max(d.hipY + 0.16, d.shoulderY - (d.shoulderY - d.chestY - 0.05) * tune(c, 'length') ** 1.4);
    for (const sgn of [1, -1]) {
      // from behind each ear, forward over the collarbone and down the breast
      const { p } = onHead(c, t0, sgn > 0 ? -22 * DEG : 202 * DEG, 0.008);
      const pts: Vector3[] = [p.clone().add(new Vector3(-sgn * 0.004, 0.004, -0.004)), p.clone().add(new Vector3(sgn * 0.004 * hs, -0.02 * hs, 0.004 * hs))];
      const y0 = Math.min(pts[1].y - 0.015, d.shoulderY + 0.07), low: Vector3[] = [];
      for (let i = 3; i <= 8; i++) {
        // down the breast, and from wherever that pushes it out nearly plumb: it falls back a little to the belly
        const y = lerp(y0, yEnd, Math.pow(i / 8, 1.25)), was = low[low.length - 1];
        torso.surf(torso.tOf(y), FRONT - sgn * lerp(1.35, 0.5, smoothstep(0, 0.4, i / 8)), _p, _n);
        _p.addScaledVector(_n, wornOver(c) + r * 0.6);
        low.push(new Vector3(_p.x, y, was ? Math.max(_p.z, was.z - 0.2 * (was.y - y)) : _p.z));
      }
      // from the head to there in one slack line: down from its own weight, then over the shoulder (which `plait` keeps it clear of)
      const from = pts[1], to = low[0], ease = new Vector3(lerp(from.x, to.x, 0.55), lerp(y0, to.y, 0.35), lerp(from.z, to.z, 0.3));
      for (let i = 1; i < 6; i++) pts.push(from.clone().lerp(ease, i / 6).lerp(_p.copy(ease).lerp(to, i / 6), i / 6));
      pts.push(...low);
      plait(c, pts, r, new Vector3(1, 0, 0), (q) => hangSkin(c, q.y));
    }
  },
  HAIR_BAND,
);

// ---- long styles ----------------------------------------------------------------

/** Scalp thickness for styles with a curtain: thins where the curtain's front edge meets the face, and matches the curtain where it takes over. */
export function drapedThick(base: number, gap: (a: number) => number, a0: number) {
  return (th: number, t: number): number => {
    const a = fromFront(th);
    const low = lerp(base, gap(a) + 0.001, smoothstep(a0 - 16, a0, a));
    return lerp(low, base, smoothstep(0.62, 0.72, t));
  };
}

/** (`Scalp.drape`) From a parting down the middle, to both sides. */
export const swept = (th: number) => smoothstep(10, 34, fromFront(th));

/** A curtain's gap as the hair's volume makes it. */
export const gapOf = (c: Ctx, gap: (a: number) => number) => (a: number) => Math.max(0.006, 0.004 + (gap(a) - 0.004) * tune(c, 'volume'));

export const ends = (a: number) => 0.6 * Math.sin(a * 0.37 + 0.8) + 0.4 * Math.sin(a * 0.71 + 2);
export const BOB_GAP = (a: number) => lerp(0.008, 0.019, smoothstep(56, 82, a));
export const LONG_GAP = (a: number) => lerp(0.007, 0.017, smoothstep(50, 78, a));

/** Under a hat or hood the hanging hair starts flat and only fills out below the brim. */
export const underHat = (c: Ctx): Partial<CurtainOpts> => (flatTop(c) ? { gapTop: 0.011, join: T(c, 0.62) - 0.16 } : {});

export interface HangSpec {
  /** Angle round the head, and how far it wanders by the tip. */
  th: number;
  sway?: number;
  /** Root on the scalp (design head t) and height of the tip above the floor. */
  t0: number;
  y1: number;
  w: number;
  h?: number;
  /** The curtain it lies on: its gap by degrees from the front, where it starts, where it hangs free. */
  gap: (a: number) => number;
  top: number;
  hang: number;
  /** Extra distance from the head, so locks overlap each other. */
  out?: number;
  /** Pull the end in (+) or flick it out (-). */
  curl?: number;
  segs?: number;
  /** Where its root is round the head, if it comes from a parting: it goes over from there to `th`. */
  th0?: number;
  /** Waves down its length: how far they swing (head units), and at the end how square it is cut (3 = to a point). */
  wave?: number;
  cut?: number;
  /** Round as a rope; and wound in ringlets this far out (head units), so many turns to its length. */
  rope?: boolean;
  coil?: number;
  turns?: number;
}

export const _q = new Vector3();
export const _m = new Vector3();
export const hangW = (f: number, cut = 3.2): number => (0.55 + 0.45 * smoothstep(0, 0.18, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, cut)), 0.8);

/**
 * Where hair ends that hangs from head t `top` down to `bottom`, longer or shorter by the slider. At the sides it stops on
 * the shoulder; behind it goes on down the back, and `front` lets what frames the face go on down the chest.
 */
export function fall(c: Ctx, top: number, bottom: (a: number) => number, front = false): (a: number) => number {
  const len = tune(c, 'length'), y0 = c.t.head.sOf(top), rest = c.d.shoulderY + 0.066;
  return (a) => {
    const b = bottom(a), y = Math.max(c.d.hipY + 0.05, y0 - (y0 - b) * len), held = Math.max(y, Math.min(b, rest));
    return a > 100 ? lerp(held, y, smoothstep(100, 124, a)) : front ? lerp(y, held, smoothstep(66, 76, a)) : held;
  };
}

/**
 * Hair past the shoulder lies on the chest or the back and on what is worn there: moves a point of it out to `off` clear
 * of that, straight forward or back, so that it hangs as wide as the head and does not spread with the shoulders.
 */
export function lieOn(c: Ctx, p: Vector3, off: number, front: boolean): void {
  const torso = c.t.torso, up = c.facet ? 0.045 : 0, k = smoothstep(c.d.shoulderY + 0.07 + up, c.d.shoulderY - 0.01 + up, p.y);
  if (k <= 0 || (front ? p.z < c.d.headZ : p.z > c.d.headZ + 0.02)) return;
  const t = torso.tOf(p.y), left = p.x > 0, sgn = front ? 1 : -1;
  let a = 0, b = Math.PI / 2;
  for (let i = 0; i < 7; i++) {
    const m = (a + b) / 2;
    if (Math.abs(torso.pos(t, sgn * (left ? m : Math.PI - m), _p).x) > Math.abs(p.x)) a = m;
    else b = m;
  }
  // (hair that would clear the thickest coat asks nothing about the clothes, and is not drawn again with them)
  if (sgn * (_p.z + sgn * (MOST_OVER + off) - p.z) <= 0) return;
  const z = lerp(p.z, _p.z + sgn * (wornOver(c) + off), k);
  p.z = front ? Math.max(p.z, z) : Math.min(p.z, z);
}

/** Brings a line that hangs out to one side, from its point `from` on, to where it goes over its own hollows, nearly straight. */
function taut(C: Vector3[], x: number, z: number, from: number): void {
  const out = C.map((p) => p.x * x + p.z * z);
  for (let i = from; i >= 0 && i < C.length - 1; ) {
    // the point below that stands furthest out as seen from here, and what is between goes to the line there
    let to = i + 1, best = -Infinity;
    for (let j = to; j < C.length; j++) { const s = (out[j] - out[i]) / Math.max(1e-6, C[i].y - C[j].y); if (s > best) (best = s), (to = j); }
    for (let j = i + 1; j < to; j++) { const more = 0.85 * (out[i] + best * (C[i].y - C[j].y) - out[j]); (C[j].x += more * x), (C[j].z += more * z); }
    i = to;
  }
}

/** A long lock: it lies on the scalp from its root, then hangs past the head to a pointed end. */
export function hangLock(c: Ctx, s: Scalp, o: HangSpec): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const cz = c.d.headZ;
  const n = Math.max(4, Math.round((o.segs ?? 8) * c.detail));
  const h0 = (o.h ?? o.w * 0.4) * hs;
  const y0 = head.sOf(T(c, o.t0));
  const yTop = head.sOf(o.top);
  const flat = flatTop(c);
  const join = T(c, 0.62) - 0.16;
  const C: Vector3[] = [];
  const N: Vector3[] = [];
  const hh: number[] = [];
  // (of locks that are cut into flat sides no two bend at one height, or there would be lines across them all)
  const apart = c.facet ? 0.8 * (hash(o.th * 3.1 + 5) - 0.5) : 0;
  for (let i = 0; i <= n; i++) {
    const f = (i + (i && i < n ? apart : 0)) / n;
    // more of the length is spent where the lock turns over the skull
    const y = lerp(y0, o.y1, Math.pow(f, 1.25));
    const tr = head.tOf(y);
    const t = clamp(Math.max(tr, o.hang), 0.01, 0.995);
    // (neighbours swing together, so waves lie in one another)
    const swing = (o.wave ?? 0) * Math.sin(f * 11 + 2.2 * Math.sin(o.th * 2)) * smoothstep(0.2, 0.5, f);
    const th = (o.th0 === undefined ? o.th : o.th0 + angDiff(o.th, o.th0) * smoothstep(0, 0.34, f)) + (o.sway ?? 0) * f * f + swing / 0.09;
    const a = fromFront(th), chest = o.y1 < c.d.shoulderY + 0.06 && a < 80;
    head.surf(t, th, _p, _n);
    const lim = limitAt(c, t);
    const hi = Math.min(h0, lim * 0.42) * lockH(Math.min(f, 0.6));
    // on the scalp
    const lift = Math.max(Math.min(envAt(c, s, t, th) * lerp(0.4, 1, smoothstep(0, 0.3, f)) - hi * 0.9, lim - hi), 0.45 * hi + 0.001 * hs);
    _q.copy(_p).addScaledVector(_n, lift);
    // on the curtain
    let g = o.gap(a) * hs;
    if (flat) g = Math.min(g, lerp(0.011 * hs, g, smoothstep(o.top, join, tr)));
    g += ((o.out ?? 0) + 0.45 * (o.wave ?? 0) * Math.sin(f * 11 + 1.6 + 2.2 * Math.sin(o.th * 2)) * smoothstep(0.35, 0.6, f)) * hs - hi * 0.3;
    const len = hyp(_n.x, _n.z) || 1;
    const v = clamp((yTop - y) / Math.max(1e-4, yTop - o.y1), 0, 1);
    const sc = 1 - (o.curl ?? 0) * smoothstep(0.55, 1, v);
    _m.set((_p.x + (_n.x / len) * g) * sc, y, cz + (_p.z - cz + (_n.z / len) * g) * sc);
    if (skulled(c) && a > 80) {
      // (under the back of the skull the neck stands further out than the head, and what hangs there lies on it: `curtain`)
      const neck = c.t.torso, y0 = neck.sOf(neck.m('neckBase', 0.01)), at = neck.pos(neck.tOf(Math.max(y, y0)), th, _tan), cs = Math.cos(th), sn = Math.sin(th);
      const more = ((at.x + napeAt(c, th, y) * cs - _p.x) * cs + (at.z + napeAt(c, th, y) * sn - _p.z) * sn) * 0.5 * smoothstep(80, 105, a) * smoothstep(0, 0.2, v);
      if (more > 0) (_m.x += more * cs), (_m.z += more * sn);
    }
    // (over the shoulder it comes in towards the middle, onto the chest)
    if (chest) _m.x *= 1 - 0.22 * smoothstep(c.d.chinY, c.d.shoulderY, y), lieOn(c, _m, 0.6 * hi, true);
    else if (a > 96) lieOn(c, _m, 0.009 + g - o.gap(a) * hs + 0.6 * hi, false);
    const k = smoothstep(o.top + 0.05, o.top - 0.05, tr);
    C.push(_q.clone().lerp(_m, k));
    N.push(_n.clone().lerp(_q.set(_n.x / len, 0, _n.z / len), k).normalize());
    hh.push(hi);
  }
  // (hair does not go into the hollow of the neck, but hangs from the skull to the shoulder blades)
  if (c.facet) taut(C, Math.cos(o.th), Math.sin(o.th), C.findIndex((p) => p.y < yTop));
  if (o.coil) {
    // (it starts to wind once it is clear of the crown)
    const D = C.map((p, i) => _tan.copy(C[Math.min(i + 1, n)]).sub(C[Math.max(i - 1, 0)]).normalize().clone());
    C.forEach((p, i) => {
      // (and out from under a hat)
      const f = i / n, a = f * (o.turns ?? 5) * Math.PI * 2 + o.th * 5, r = o.coil! * hs * smoothstep(0.18, 0.4, f) * (flat || c.wears('hat')?.hat?.band ? smoothstep(yTop - 0.01 * hs, yTop - 0.05 * hs, p.y) : 1);
      _side.crossVectors(D[i], N[i]).normalize();
      _up.copy(N[i]).multiplyScalar(Math.cos(a)).addScaledVector(_side, Math.sin(a));
      p.addScaledVector(_up, r).addScaledVector(N[i], r * 0.5);
      N[i].lerp(_up, smoothstep(0.18, 0.4, f)).normalize();
    });
  }
  if (guides && !o.rope && !o.coil) {
    guides.push({ C, N, w: o.w * hs, h: hh, tuft: 0, cut: 1, hangs: true, skin: (p) => hangSkin(c, p.y) });
    return;
  }
  if (o.rope && !o.coil && c.combed) {
    // (a matted cord, lumpy, not a lock with a light down its back)
    const sink = c.m('main'), k = 40 * hash(o.th * 9.7);
    sink.combed = false;
    strand(sink, C, N, (f) => o.w * hs * hangW(f, o.cut) * (0.9 + 0.2 * hash(Math.round(f * n) + k)), (f, i) => hh[i] * (0.88 + 0.24 * hash(Math.round(f * n) + k + 7)), (p) => hangSkin(c, p.y), 1);
    sink.combed = true;
    return;
  }
  strand(c.m('main'), C, N, (f) => o.w * hs * hangW(f, o.cut), (f, i) => hh[i] * (f > 0.6 ? hangW(f, o.cut) / hangW(0.6, o.cut) : 1), (p) => hangSkin(c, p.y), o.rope ? 1 : undefined, thinned(c) && !o.rope && !o.coil);
}

/** Locks all round a curtain, side by side; `part` brings those in front from a parting down the middle. */
export function hangRing(c: Ctx, s: Scalp, count: number, a0: number, o: Omit<HangSpec, 'th' | 't0' | 'y1'>, bottom: (a: number) => number, uneven: number, part = false): void {
  const hs = c.d.hs;
  if (thinned(c)) (count = Math.ceil(count * 0.55)), (o = { ...o, w: o.w * 1.75 });
  const size = tune(c, 'locks'), mess = tune(c, 'mess');
  (count = Math.max(8, Math.round(count / size))), (o = { ...o, w: o.w * size, wave: (o.wave ?? 0) + 0.0055 * (tune(c, 'wave') - (c.wears('hair')?.shape?.wave?.base ?? 1)) }), (uneven *= mess);
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const sa = lerp(a0, 360 - a0, u) + (120 / count) * (hash(i * 5.1 + 2) - 0.5);
    const th = FRONT - sa * DEG;
    const a = fromFront(th);
    const odd = i % 2;
    const k = smoothstep(a0, 125, a);
    hangLock(c, s, {
      ...o,
      th,
      th0: part ? FRONT - (Math.sign(180 - sa) * lerp(9, a, k) + 25 * tune(c, 'part') * (1 - k)) * DEG : undefined,
      sway: (hash(i * 2.3 + 7) - 0.5) * 0.1 * mess,
      t0: part ? lerp(0.82, 0.975, smoothstep(0, 0.6, k)) - 0.02 * odd : 0.95 - 0.05 * odd,
      y1: bottom(a) - uneven * hash(i * 9.7 + 4) * hs,
      out: 0.0035 * odd + 0.006 * Math.max(0, mess - 1) * hash(i * 6.1),
      w: o.w * (0.9 + 0.25 * hash(i * 3.3 + 1)),
    });
  }
}

hairPart(
  'bob',
  'Bob',
  (c) => ({
    line: hairline(c, { front: 0.66 - 0.13 * (tune(c, 'fringe') - 1), temple: 0.64 - 0.05 * (tune(c, 'fringe') - 1), burn: 0.56, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
    thick: drapedThick(0.017, BOB_GAP, 56),
    curtain: { a0: 56, top: 0.6, gap: 0.027 },
  }),
  (c, s) => {
    const d = c.d;
    // a heavy fringe, cut in points over the brows
    for (let i = 0; i < 12; i++) {
      const sa = lerp(-57, 57, i / 11) + 3 * (hash(i + 2) - 0.5);
      lock(c, s, { t0: 0.95, th0: FRONT + sa * 0.7 * DEG, t1: 0.612 - 0.13 * (tune(c, 'fringe') - 1) + 0.03 * tune(c, 'mess') * hash(i * 3 + 1) + 0.02 * (Math.abs(sa) / 56), th1: FRONT + sa * DEG, w: 0.0165, h: 0.006, root: 0.5, tip: 0.004, segs: 7, wide: (f) => 0.0165 * hangW(f, 7) });
    }
    if (c.hoodUp) return;
    const bottom = Math.max(d.chinY + 0.012 * d.hs, d.shoulderY + 0.07);
    const edge = fall(c, T(c, 0.62), (a) => bottom + 0.012 * d.hs * (1 - smoothstep(56, 100, a)));
    curtain(c, 'main', {
      lies: true,
      a0: 56,
      top: T(c, 0.62),
      bottom: (a) => edge(a) + 0.007 * d.hs + 0.002 * d.hs * ends(a),
      cols: 36,
      rows: 6,
      gap: gapOf(c, BOB_GAP),
      ...underHat(c),
      thick: 0.02,
      curl: 0.13,
      hang: T(c, 0.5),
    });
    hangRing(c, s, 30, 55, { w: 0.0165, h: 0.006, gap: gapOf(c, BOB_GAP), top: T(c, 0.62), hang: T(c, 0.5), curl: 0.13, segs: 9, cut: 14 }, edge, 0.007);
  },
);

hairPart(
  'nilewig',
  'Braided wig',
  (c) => ({
    line: hairline(c, { front: 0.68 - 0.11 * (tune(c, 'fringe') - 1), temple: 0.66 - 0.05 * (tune(c, 'fringe') - 1), burn: 0.56, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
    thick: drapedThick(0.02, BOB_GAP, 52),
    curtain: { a0: 52, top: 0.6, gap: 0.027 },
  }),
  (c, s) => {
    const d = c.d;
    // a fringe cut dead level over the brows, every braid of it the same
    for (let i = 0; i < 15; i++) {
      const sa = lerp(-52, 52, i / 14);
      lock(c, s, { t0: 0.95, th0: FRONT + sa * 0.8 * DEG, t1: 0.635 - 0.11 * (tune(c, 'fringe') - 1), th1: FRONT + sa * DEG, w: 0.0145, h: 0.008, root: 0.6, tip: 0.012, segs: 7, wide: (f) => 0.0145 * hangW(f, 18) });
    }
    if (c.hoodUp) return;
    // the sides and back to the shoulders, cut as level, in many narrow braids of one length
    const bottom = d.shoulderY + 0.035, edge = fall(c, T(c, 0.62), () => bottom);
    curtain(c, 'main', { lies: true, a0: 52, top: T(c, 0.62), bottom: (a) => edge(a) + 0.012 * d.hs, cols: 40, rows: 6, gap: gapOf(c, BOB_GAP), ...underHat(c), thick: 0.024, curl: 0.02, hang: T(c, 0.5) });
    hangRing(c, s, 40, 51, { w: 0.0115, h: 0.0065, gap: gapOf(c, BOB_GAP), top: T(c, 0.62), hang: T(c, 0.5), curl: 0.02, segs: 9, cut: 16 }, edge, 0);
  },
  HAIR,
  undefined,
  // (the river kingdoms' in its own day; after that a wig like another, and hair goes anywhere)
  { ...filed('ancient nile | medieval-wasteland') },
);

hairPart(
  'long',
  'Long',
  (c) => {
    const base = drapedThick(0.015, LONG_GAP, 50);
    return {
      line: hairline(c, { front: 0.765, temple: 0.7, burn: 0.58, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
      // centre parting
      thick: (th, t) => base(th, t) * (1 - 0.3 * near(th, FRONT, 0.2) * smoothstep(0.72, 0.8, t)),
      drape: swept,
      curtain: { a0: 50, top: 0.6, gap: 0.024 },
    };
  },
  (c, s) => {
    const d = c.d;
    // parted in the middle: under what hangs, the front is drawn aside to the temples
    for (const sgn of [1, -1])
      for (let i = 0; i < 4; i++) lock(c, s, { t0: [0.785, 0.85, 0.92, 0.97][i], th0: FRONT - sgn * (5 + 4 * i) * DEG, t1: 0.66 - 0.02 * i, th1: FRONT - sgn * (48 + 9 * i) * DEG, w: 0.021, h: 0.006, root: 0.6, bow: -sgn * 0.12, segs: 7 });
    if (c.hoodUp) return;
    const side = Math.max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068);
    const back = d.chestY + 0.07;
    const edge = fall(c, T(c, 0.62), (a) => lerp(side, back, smoothstep(112, 130, a))), locks = fall(c, T(c, 0.62), (a) => lerp(side, back, smoothstep(112, 130, a)), true);
    curtain(c, 'main', {
      lies: true,
      a0: 50,
      top: T(c, 0.62),
      bottom: (a) => edge(a) + 0.03 * d.hs + 0.007 * d.hs * ends(a) * smoothstep(90, 124, a),
      gap: gapOf(c, LONG_GAP),
      ...underHat(c),
      thick: 0.018,
      curl: 0.04,
      hang: T(c, 0.5),
      rows: 8,
      cols: 36,
    });
    hangRing(c, s, 32, 47, { w: 0.0175, h: 0.0065, gap: gapOf(c, LONG_GAP), top: T(c, 0.62), hang: T(c, 0.5), curl: 0.04, segs: 16, wave: 0.0055, cut: 4 }, locks, 0.045, true);
  },
);
