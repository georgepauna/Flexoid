import { Matrix4, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { angDiff, clamp, DEG, hash, lerp, smoothstep } from '../core/math';
import { ball, lathe, sheet, V3 } from '../core/prims';
import { curve } from '../anim/pose';
import { faceInfo } from '../body/body';
import { napeSide } from '../body/nape';
import { ChannelDef, Ctx, registerPart } from './types';
import { topLayer } from './util';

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
  // a crown is sized to the hair where it sits: inside it the hair may not swell any further
  const ring = c.worn.hat?.id === 'crown' ? c.t.head.m('hatLine') + 0.04 : null;
  return {
    ...s,
    line,
    thick: (th, t, k) => {
      const v = s.thick(th, remap(c, t, true), k);
      if (ring === null || t <= ring) return v;
      const l = line(th);
      const v0 = s.thick(th, remap(c, ring, true), clamp((ring - l) / Math.max(1e-4, 1 - l), 0, 1));
      return lerp(Math.min(v, v0), v, smoothstep(ring + 0.1, ring + 0.16, t));
    },
    curtain: s.curtain && { ...s.curtain, top: T(c, s.curtain.top) },
    top: s.top && ((th) => T(c, s.top!(th))),
  };
}

export const SCALPS: Record<string, (c: Ctx) => Scalp> = {};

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
export function hairline(c: Ctx, o: LineSpec): (theta: number) => number {
  // top of the real ear, brought back into the style's own reference frame
  const earTop = remap(c, c.t.head.m('ears') + 0.135 * c.rig.params.earSize + 0.11 * c.rig.params.earPoint, true);
  const ear = o.overEars ? o.ear : Math.max(o.ear, Math.min(earTop + 0.025, 0.7));
  const f = curve([
    [0, o.front],
    [46, o.temple],
    [66, o.burn],
    [78, ear],
    [100, ear],
    [122, o.behind],
    [180, o.nape],
  ]);
  return (theta) => f(fromFront(theta));
}

/** How far hair may stand off the head at head t: under a hat or hood it lies flat so the hat can sit on it. */
export function limitAt(c: Ctx, t: number): number {
  let lim = c.hoodUp ? 0.01 : Infinity;
  if (c.hatLine !== null) {
    // (a hat that comes further down at the back than at the brow says how far)
    const low = Math.min(c.hatLine - 0.04, c.worn.hat?.hat?.low ?? 1);
    lim = Math.min(lim, 0.009 + 0.09 * smoothstep(low, low - 0.2, t));
  }
  return lim;
}
export const tuck = (c: Ctx, t: number, off: number): number => Math.min(off, limitAt(c, t));

/** A crown is a close ring round the head: no lock may stand out through it (0 in the ring … 1 clear of it). */
export function standAt(c: Ctx, t: number): number {
  if (c.worn.hat?.id !== 'crown') return 1;
  const t0 = c.t.head.m('hatLine') + 0.04;
  return 1 - smoothstep(t0 - 0.09, t0 - 0.04, t) * (1 - smoothstep(t0 + 0.1, t0 + 0.16, t));
}

/** True when nothing may stand up from the top of the head. */
export const flatTop = (c: Ctx): boolean => c.hatLine !== null || c.hoodUp;

export function scalpOf(c: Ctx): Scalp | null {
  const def = c.worn.hair;
  if (!def || c.hideHair) return null;
  const fn = SCALPS[def.id];
  if (!fn) return null;
  return c.memo('scalp ' + def.id, () => finish(c, fn(c)));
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

export function drawScalp(c: Ctx, s: Scalp, channel = 'main', warp?: (p: Vector3, k: number, theta: number, t: number) => void): void {
  const hs = c.d.hs;
  const inner = s.inner ?? 0.55;
  const top = s.top;
  const bare = (s.bare ?? 0) * DEG;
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
    warp,
  });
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
): void {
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
  addGrid(sink, rows, cols, P, (i) => skins[i], { closed: true, hint: H });
}

/** Width and height of a lock along its length: full near the root, running out to a point. */
export const lockW = (f: number): number => (0.62 + 0.38 * smoothstep(0, 0.28, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, 2.2)), 0.85);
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
}

export function lock(c: Ctx, s: Scalp, o: LockSpec, channel = 'main'): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const n = Math.max(3, Math.round((o.segs ?? 5) * c.detail));
  const h0 = (o.h ?? o.w * 0.42) * hs;
  const C: Vector3[] = [];
  const N: Vector3[] = [];
  const hh: number[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const t = clamp(T(c, lerp(o.t0, o.t1, f)), 0.01, 0.995);
    const th = lerp(o.th0, o.th1, f) + (o.bow ?? 0) * Math.sin(Math.PI * f);
    head.surf(t, th, _p, _n);
    const lim = limitAt(c, t);
    const hi = Math.min(h0, lim * 0.42) * lockH(f);
    const up = standAt(c, t);
    let lift = envAt(c, s, t, th) * lerp(o.root ?? 0.4, 1, smoothstep(0, 0.45, f)) - hi * 0.9 + ((o.arch ?? 0) * Math.sin(Math.PI * f) + (o.tip ?? 0) * f * f) * hs * up;
    lift = Math.max(Math.min(lift, lim - hi), 0.45 * hi + 0.001 * hs);
    const p = _p.clone().addScaledVector(_n, lift);
    if (o.drop && lim === Infinity) p.y -= o.drop * hs * f * f * up;
    C.push(p);
    N.push(_n.clone());
    hh.push(hi);
  }
  strand(c.m(channel), C, N, (f) => o.w * hs * lockW(f), (_f, i) => hh[i], c.rigid('Head'));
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
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++) {
      const th = ((i + (L.phase ?? 0) + 0.3 * (hash(seed++) - 0.5)) / L.n) * Math.PI * 2;
      const r1 = hash(seed++);
      const r2 = hash(seed++);
      const lineD = remap(c, s.line(th), true);
      if (L.t < lineD + 0.03) continue;
      const t1 = Math.max(L.t - L.len * (0.85 + 0.3 * r1), lineD - (L.over ?? 0.03));
      if (L.t - t1 < L.len * 0.3) continue;
      // nothing to draw where a hat covers it
      if (c.hatLine !== null && T(c, t1) > c.hatLine + 0.01) continue;
      let o: LockSpec = { t0: L.t, th0: th, t1, th1: th, w: L.w * (0.85 + 0.3 * r2), h: L.h };
      if (tweak) {
        const r = tweak(o, fromFront(th), angDiff(th, FRONT) / DEG, li, i);
        if (r === null) continue;
        if (r) o = r;
      }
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
      const y = lerp(yTop, o.bottom(a), v);
      const t = clamp(Math.max(head.tOf(y), hang), 0, 1);
      head.surf(t, theta, _p, _n);
      let g = (typeof o.gap === 'number' ? o.gap : o.gap(a)) * hs;
      if (o.gapTop !== undefined) g = Math.min(g, lerp(o.gapTop * hs, g, smoothstep(o.top, o.join ?? o.top - 0.1, head.tOf(y))));
      const gap = outer ? g : Math.max(0.002, g - o.thick * hs * edge * (0.35 + 0.65 * smoothstep(0, 0.25, v)));
      const len = Math.hypot(_n.x, _n.z) || 1;
      // under the back of the skull the neck stands further out than the head: what hangs there lies on it
      // (its top edge stays where it was, under what it hangs from)
      // (behind, what reaches below the neck lies on the back, over what is worn there)
      const back = near(theta, BACK, 1.25);
      neck.pos(neck.tOf(Math.max(y, lerp(neckY, 0, back))), theta, _k);
      // (what ends above the collar asks nothing about the top, and is not drawn again with it)
      const low = back * smoothstep(neckY + 0.01, neckY - 0.012, y), flare = napeAt(c, theta, y) + (low > 0 && c.worn.top ? topLayer(c) * low : 0);
      _k.x += flare * Math.cos(theta), _k.z += flare * Math.sin(theta);
      const out0 = (_k.x - _p.x) * Math.cos(theta) + (_k.z - _p.z) * Math.sin(theta), own = smoothstep(-0.012, 0.004, out0) * smoothstep(0, 0.2, v);
      _p.x += (_k.x - _p.x) * own, _p.z += (_k.z - _p.z) * own;
      const s = 1 - (o.curl ?? 0) * smoothstep(0.55, 1, v) * (outer ? 1 : 1.25);
      out.set((_p.x + (_n.x / len) * gap) * s, y, cz + (_p.z - cz + (_n.z / len) * gap) * s);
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

export function hairPart(id: string, label: string, scalp: (c: Ctx) => Scalp, extra?: (c: Ctx, s: Scalp) => void, channels = HAIR, warp?: (c: Ctx) => (p: Vector3, k: number, theta: number, t: number) => void): void {
  SCALPS[id] = scalp;
  registerPart({
    id,
    slot: 'hair',
    label,
    channels,
    build(c) {
      const s = scalpOf(c) ?? finish(c, scalp(c));
      drawScalp(c, s, 'main', warp?.(c));
      extra?.(c, s);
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
    cover(c, s, [{ t: 0.75, n: 13, len: 0.2, w: 0.022, h: 0.008 }, { t: 0.6, n: 12, len: 0.2, w: 0.021, h: 0.008, phase: 0.5 }, { t: 0.44, n: 10, len: 0.25, w: 0.02, h: 0.0075 }], (o, a) => {
      if (a < 74 + 16 * smoothstep(0.6, 0.75, o.t0)) return null;
      o.tip = 0.003;
    }),
);

/** Rings of locks for a short cut, crown to nape. */
export const CROP: Layer[] = [
  { t: 0.985, n: 7, len: 0.16, w: 0.026, h: 0.009 },
  { t: 0.9, n: 10, len: 0.18, w: 0.025, h: 0.009, phase: 0.5 },
  { t: 0.76, n: 13, len: 0.2, w: 0.022, h: 0.008 },
  { t: 0.6, n: 12, len: 0.2, w: 0.021, h: 0.008, phase: 0.5 },
  { t: 0.44, n: 10, len: 0.25, w: 0.02, h: 0.0075 },
];

hairPart(
  'short',
  'Short',
  (c) => ({
    line: hairline(c, { front: 0.76, temple: 0.735, burn: 0.47, ear: 0.58, behind: 0.34, nape: 0.2 }),
    // fuller on top, with a soft side part
    thick: (th, t) => 0.011 + 0.014 * smoothstep(0.55, 0.88, t) + 0.007 * near(th, FRONT - 0.5, 1.4) * smoothstep(0.7, 0.85, t),
  }),
  (c, s) =>
    cover(c, s, CROP, (o, a, _sa, li) => {
      if (li === 0) o.th1 += 0.55;
      if (li === 1) {
        // the fringe is brushed to one side and its ends lift off the forehead
        const fr = 1 - smoothstep(30, 75, a);
        o.th1 += 0.34 * fr;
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
    thick: (th, t) => 0.01 + 0.01 * smoothstep(0.62, 0.9, t) + 0.036 * near(th, FRONT, 1.5) * smoothstep(0.7, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)),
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
      lock(c, s, { t0: 0.775 - 0.012 * (1 - mid), th0: th, t1: 0.975, th1: th + sa * DEG * 0.25, w: 0.029, h: 0.012, root: 0.8, arch: 0.002, tip: 0.012 + 0.012 * mid * hash(i + 5), segs: 7 });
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
        { t: 0.955, n: 5, len: 0.1, w: 0.024, h: 0.014 },
        { t: 0.88, n: 9, len: 0.1, w: 0.023, h: 0.014, phase: 0.5 },
        { t: 0.795, n: 13, len: 0.1, w: 0.022, h: 0.013, over: 0 },
        { t: 0.69, n: 15, len: 0.14, w: 0.019, h: 0.011, phase: 0.5 },
        { t: 0.58, n: 15, len: 0.16, w: 0.016 },
        { t: 0.44, n: 13, len: 0.25, w: 0.015, phase: 0.5 },
      ],
      (o, a, _sa, li) => {
        if (li <= 3) {
          // spikes: rooted where they stand, pointing out and up
          const up = li === 3 ? 0.45 : 1;
          if (li === 3 && a < 60) return null;
          o.t1 = o.t0 + 0.03;
          o.t0 -= 0.035;
          o.root = 0.85;
          o.tip = (0.02 + 0.018 * hash(k++)) * up;
          o.drop = -0.01 * up;
          o.segs = 4;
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
    const N = 9;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      const front = s < 0.36;
      const t = front ? lerp(0.775, 1, s / 0.36) : lerp(1, 0.46, (s - 0.36) / 0.64);
      // none where a crown sits
      if (standAt(c, T(c, t)) < 0.5) continue;
      c.t.head.surf(T(c, t), front ? FRONT : BACK, _p, _n);
      const h = (0.05 + 0.05 * Math.sin(Math.PI * clamp(s * 0.85 + 0.16, 0, 1))) * (0.88 + 0.24 * hash(i + 3)) * hs;
      // each blade leans back and hooks a little at its tip
      const dir = _n.clone().add(new Vector3(0, 0.2, -0.4)).normalize();
      const base = _p.clone().addScaledVector(_n, -0.008 * hs);
      const C: Vector3[] = [];
      for (let j = 0; j <= 5; j++) {
        const f = j / 5;
        C.push(base.clone().addScaledVector(dir, h * f).add(new Vector3(0, -0.1 * h * f * f, -0.22 * h * f * f)));
      }
      strand(c.m('main'), C, C.map(() => X), (f) => 0.036 * hs * bladeW(f), (f) => 0.016 * hs * (0.45 + 0.55 * bladeW(f)) * (f < 1 ? 1 : 0), hd, 1);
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
        const d = Math.hypot(ix + a + hash(n) - x, iy + b + hash(n + 5.3) - y, iz + cc + hash(n + 9.1) - z);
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
  const R = 0.14 * hs;
  const P = new Vector3();
  const N = new Vector3();
  return {
    line: hairline(c, { front: 0.71, temple: 0.66, burn: 0.44, ear: 0.36, behind: 0.28, nape: 0.22, overEars: true }),
    thick: (th, t, k) => {
      head.surf(t, th, P, N);
      P.sub(centre);
      const b = P.dot(N);
      const d = -b + Math.sqrt(Math.max(0, b * b - (P.lengthSq() - R * R)));
      const full = Math.max(0, d / hs - 0.016) * smoothstep(-0.05, 0.22, k);
      P.addScaledVector(N, d).multiplyScalar(4.1 / R);
      const puff = (puffs(P.x + 3.1, P.y + 1.7, P.z + 5.3) - 0.5) * 0.019 * smoothstep(0, 0.12, k) * clamp(full / 0.02, 0, 1);
      return 0.016 + full + puff;
    },
    lip: 0.09,
    fringe: 0.004,
    rows: 26,
    cols: 100,
  };
});

// ---- tied back -----------------------------------------------------------------

export const tiedScalp = (c: Ctx): Scalp => ({
  line: hairline(c, { front: 0.775, temple: 0.745, burn: 0.5, ear: 0.58, behind: 0.4, nape: 0.26 }),
  thick: (_th, t) => 0.009 + 0.005 * smoothstep(0.5, 0.9, t),
});

/** Hair drawn back to a tie at the back of the head, at design head t `tie`. */
export function slicked(c: Ctx, s: Scalp, tie: number): void {
  cover(
    c,
    s,
    [
      { t: 0.985, n: 7, len: 0.16, w: 0.026, h: 0.006 },
      { t: 0.9, n: 12, len: 0.15, w: 0.025, h: 0.006, phase: 0.5, over: -0.012 },
      { t: 0.775, n: 13, len: 0.16, w: 0.022, h: 0.006, over: -0.012 },
      { t: 0.63, n: 12, len: 0.16, w: 0.021, h: 0.006, phase: 0.5, over: -0.012 },
      { t: 0.5, n: 10, len: 0.25, w: 0.02, h: 0.0055, over: -0.012 },
    ],
    (o, a) => {
      // behind and above the tie it is combed down to it; everywhere else, up and back from the hairline
      if (!(a > 115 && o.t0 > tie + 0.06)) {
        const t = o.t0;
        o.t0 = o.t1;
        o.t1 = t;
      }
      o.th1 = o.th0 + angDiff(BACK, o.th0) * 0.3;
      o.root = 0.55;
      return o;
    },
  );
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
      p.addScaledVector(fan, u * r * (0.8 + 1.0 * f));
      p.z -= (i % 2 ? 0.35 : -0.1) * r * smoothstep(0, 0.3, f);
      C.push(p);
      _tan.copy(base[Math.min(j0 + 1, n - 1)]).sub(base[Math.max(j0 - 1, 0)]).normalize();
      const up = new Vector3().crossVectors(fan, _tan);
      if (up.lengthSq() < 1e-6) up.set(0, 0, -1);
      N.push(up.normalize());
    }
    strand(c.m('main'), C, N, (f) => r * 0.9 * tailW(f), (f) => r * 0.74 * tailW(f), skinAt, 1);
  }
}

hairPart(
  'ponytail',
  'Ponytail',
  tiedScalp,
  (c, s) => {
    const hs = c.d.hs;
    const t0 = c.hatLine !== null ? Math.min(0.72, c.hatLine - 0.14) : 0.72;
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
    const pts = path.map(([x, y, z]) => new Vector3(p.x + x * hs, p.y + y * hs, p.z + z * hs));
    tail(c, pts, 0.027 * hs, _x, (q) => hangSkin(c, q.y), 4);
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
    const pts = ([[0, 0, 0.01], [0, -0.012, -0.022], [0, -0.05, -0.036], [0, -0.11, -0.04], [0, -0.165, -0.034]] as const).map(([x, y, z]) => new Vector3(p.x + x * hs, p.y + y * hs, p.z + z * hs));
    tail(c, pts, 0.017 * hs, _x, (q) => hangSkin(c, q.y), 3);
    const k = pts[1].clone().lerp(pts[2], 0.25).addScaledVector(n, 0.012 * hs), up = n.clone().add(new Vector3(0, 0.2, 0));
    for (const sx of [1, -1]) ball(c.m('band'), stand(k.clone().add(new Vector3(sx * 0.03 * hs, 0, 0)), up, [0.03 * hs, 0.007 * hs, 0.019 * hs]), hd, { rows: 5, cols: 8 });
    ball(c.m('band'), stand(k, up, [0.009 * hs, 0.009 * hs, 0.009 * hs]), hd, { rows: 5, cols: 8 });
    for (const sx of [1, -1]) strand(c.m('band'), [0, 0.5, 1].map((f) => k.clone().add(new Vector3(sx * 0.012 * hs * (0.4 + f), -0.05 * hs * f, -0.004 * hs * f))), [n, n, n], () => 0.007 * hs, () => 0.0015 * hs, (q: Vector3) => hangSkin(c, q.y), 1);
  },
  { main: { label: 'Wig', color: '#e8e4d8', kind: 'hair' }, band: { label: 'Ribbon', color: '#1c1c22', kind: 'cloth' } },
);

hairPart(
  'bun',
  'Bun',
  tiedScalp,
  (c, s) => {
    const hs = c.d.hs;
    // a top knot, or a low bun when a hat needs the top of the head
    const low = c.hatLine !== null;
    slicked(c, s, low ? 0.46 : 0.9);
    if (c.hoodUp) return;
    const { p, n } = low ? onHead(c, Math.min(T(c, 0.46), c.hatLine! - 0.2), BACK, 0.022) : onHead(c, T(c, 0.9), BACK, 0.02);
    const r = (low ? 0.03 : 0.037) * hs;
    // wound round: grooves spiral over the knot
    ball(c.m('main'), stand(p, n, [r, r * 0.86, r]), c.rigid('Head'), {
      rows: 10,
      cols: 18,
      warp: (q) => {
        const g = 1 + 0.07 * Math.sin(3 * Math.atan2(q.z, q.x) + 5 * q.y) * (1 - q.y * q.y);
        q.x *= g;
        q.z *= g;
      },
    });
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
    line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.36, nape: 0.24 }),
    // centre parting: a little dip along the midline at the front
    thick: (th, t) => 0.011 + 0.007 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)),
  }),
  (c, s) => {
    const hs = c.d.hs;
    const d = c.d;
    cover(c, s, CROP, (o, a, sa, li) => {
      // parted in the middle and drawn down and back to the ties
      if (li <= 1) o.th1 += Math.sign(sa || 1) * (a < 90 ? -0.25 : 0.25) * (li === 0 ? 1 : 0.6);
      if (li === 1 && a < 40) o.t1 += 0.02;
      if (li >= 2) o.tip = 0.003;
    });
    if (c.hoodUp) return;
    const t0 = c.hatLine !== null ? Math.min(0.6, c.hatLine - 0.14) : 0.63;
    for (const sgn of [1, -1]) {
      const { p } = onHead(c, T(c, t0), sgn > 0 ? -14 * DEG : 194 * DEG, 0);
      // stop above the shoulder, however short the neck is
      const drop = clamp(p.y - (d.shoulderY + 0.075), 0.03 * hs, 0.15 * hs) / hs;
      const path: [number, number, number][] = [
        [-0.01, 0, 0],
        [0.026, 0.008, -0.004],
        [0.05, -0.008, -0.009],
        [0.062, -0.4 * drop, -0.013],
        [0.06, -0.75 * drop, -0.013],
        [0.05, -drop, -0.01],
      ];
      const pts = path.map(([x, y, z]) => new Vector3(p.x + sgn * x * hs, p.y + y * hs, p.z + z * hs));
      tail(c, pts, 0.022 * hs, new Vector3(0, 0, 1), c.rigid('Head'), 3);
      ball(c.m('band'), stand(pts[1].clone().lerp(pts[2], 0.25), new Vector3(sgn, -0.25, 0), [0.016 * hs, 0.008 * hs, 0.016 * hs]), c.rigid('Head'), { rows: 6, cols: 10 });
    }
  },
  HAIR_BAND,
);

/**
 * A plait down a path: lobes laid over each other to left and right, growing slimmer to a tie and a tuft below it.
 * `side` is the direction the strands cross in.
 */
export function plait(c: Ctx, path: Vector3[], r: number, side: Vector3, skinAt: (p: Vector3) => Skin): void {
  const base = smooth(path, 3);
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
    ball(c.m('main'), stand(q, up, [rr * 0.74, (len / N) * 0.98, rr * 0.66], side), (p) => skinAt(p), { rows: 5, cols: 8 });
  }
  const end = base[n - 1];
  tan.copy(end).sub(base[n - 2]).normalize();
  ball(c.m('band'), stand(end, tan, [r * 0.62, r * 0.3, r * 0.6]), skinAt(end), { rows: 5, cols: 8 });
  tail(c, [end.clone(), end.clone().addScaledVector(tan, r * 1.1), end.clone().addScaledVector(tan, r * 2.5)], r * 0.5, side, skinAt(end), 3);
}

/** How far whatever is worn on the chest and back stands off the skin, for hair that lies on it. */
const wornOver = (c: Ctx): number => (c.has('top', 'armor') ? 0.034 : c.has('top', 'outer') ? 0.026 : 0.014) + (c.has('cape') ? 0.022 : 0);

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
    const r = 0.021 * hs;
    // it hangs plumb from the nape, and lies on the back where the shoulder blades push it out
    const yEnd = Math.min(p.y - 0.12, d.chestY + 0.005);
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
    plait(c, pts, r, _x, (q) => hangSkin(c, q.y));
  },
  HAIR_BAND,
);

hairPart(
  'plaits',
  'Two plaits',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.36, nape: 0.24 }),
    // centre parting: a little dip along the midline at the front
    thick: (th, t) => 0.011 + 0.006 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)),
  }),
  (c, s) => {
    const hs = c.d.hs;
    const d = c.d;
    const torso = c.t.torso;
    cover(c, s, CROP, (o, a, sa, li) => {
      // parted in the middle and drawn down behind the ears
      if (li <= 1) o.th1 += Math.sign(sa || 1) * (a < 90 ? -0.25 : 0.25) * (li === 0 ? 1 : 0.6);
      if (li === 1 && a < 40) o.t1 += 0.02;
      if (li >= 2) o.tip = 0.003;
    });
    if (c.hoodUp) return;
    const t0 = Math.min(T(c, 0.38), (c.hatLine ?? 1) - 0.2);
    const r = 0.017 * hs;
    const yEnd = d.chestY + 0.05;
    for (const sgn of [1, -1]) {
      // from behind each ear, forward over the collarbone and down the breast
      const { p } = onHead(c, t0, sgn > 0 ? -22 * DEG : 202 * DEG, 0.008);
      const pts: Vector3[] = [p.clone().add(new Vector3(-sgn * 0.004, 0.004, -0.004)), p.clone().add(new Vector3(sgn * 0.004 * hs, -0.02 * hs, 0.004 * hs))];
      let z = -1;
      const y0 = Math.min(pts[1].y - 0.015, d.shoulderY + 0.07);
      for (let i = 0; i <= 8; i++) {
        // down the side of the neck, round onto the collarbone, then plumb from wherever the breast pushes it out
        const y = lerp(y0, yEnd, Math.pow(i / 8, 1.25));
        const th = FRONT - sgn * lerp(1.35, 0.5, smoothstep(0, 0.4, i / 8));
        torso.surf(torso.tOf(y), th, _p, _n);
        _p.addScaledVector(_n, wornOver(c) + r * 0.6);
        if (i >= 3) z = Math.max(z, _p.z);
        pts.push(new Vector3(_p.x, y, i >= 3 ? z : _p.z));
      }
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
}

export const _q = new Vector3();
export const _m = new Vector3();
export const hangW = (f: number): number => (0.55 + 0.45 * smoothstep(0, 0.18, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, 3.2)), 0.8);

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
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    // more of the length is spent where the lock turns over the skull
    const y = lerp(y0, o.y1, Math.pow(f, 1.25));
    const tr = head.tOf(y);
    const t = clamp(Math.max(tr, o.hang), 0.01, 0.995);
    const th = o.th + (o.sway ?? 0) * f * f;
    const a = fromFront(th);
    head.surf(t, th, _p, _n);
    const lim = limitAt(c, t);
    const hi = Math.min(h0, lim * 0.42) * lockH(Math.min(f, 0.6));
    // on the scalp
    const lift = Math.max(Math.min(envAt(c, s, t, th) * lerp(0.4, 1, smoothstep(0, 0.3, f)) - hi * 0.9, lim - hi), 0.45 * hi + 0.001 * hs);
    _q.copy(_p).addScaledVector(_n, lift);
    // on the curtain
    let g = o.gap(a) * hs;
    if (flat) g = Math.min(g, lerp(0.011 * hs, g, smoothstep(o.top, join, tr)));
    g += (o.out ?? 0) * hs - hi * 0.3;
    const len = Math.hypot(_n.x, _n.z) || 1;
    const v = clamp((yTop - y) / Math.max(1e-4, yTop - o.y1), 0, 1);
    const sc = 1 - (o.curl ?? 0) * smoothstep(0.55, 1, v);
    _m.set((_p.x + (_n.x / len) * g) * sc, y, cz + (_p.z - cz + (_n.z / len) * g) * sc);
    const k = smoothstep(o.top + 0.05, o.top - 0.05, tr);
    C.push(_q.clone().lerp(_m, k));
    N.push(_n.clone().lerp(_q.set(_n.x / len, 0, _n.z / len), k).normalize());
    hh.push(hi);
  }
  strand(c.m('main'), C, N, (f) => o.w * hs * hangW(f), (f, i) => hh[i] * (f > 0.6 ? hangW(f) / hangW(0.6) : 1), (p) => hangSkin(c, p.y));
}

/** Locks all round a curtain, in two overlapping rows. */
export function hangRing(c: Ctx, s: Scalp, count: number, a0: number, o: Omit<HangSpec, 'th' | 't0' | 'y1'>, bottom: (a: number) => number, uneven: number): void {
  const hs = c.d.hs;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const sa = lerp(a0 + 4, 360 - a0 - 4, u) + 5 * (hash(i * 5.1 + 2) - 0.5);
    const th = FRONT - sa * DEG;
    const a = fromFront(th);
    const outer = i % 2 === 0;
    hangLock(c, s, {
      ...o,
      th,
      sway: (hash(i * 2.3 + 7) - 0.5) * 0.12,
      t0: outer ? 0.95 : 0.83,
      y1: bottom(a) - (outer ? 0.012 + uneven * hash(i * 9.7 + 4) : -0.004 + 0.5 * uneven * hash(i * 9.7 + 4)) * hs,
      out: outer ? 0.004 : 0,
      w: o.w * (0.9 + 0.25 * hash(i * 3.3 + 1)),
    });
  }
}

hairPart(
  'bob',
  'Bob',
  (c) => ({
    line: hairline(c, { front: 0.66, temple: 0.64, burn: 0.56, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
    thick: drapedThick(0.017, BOB_GAP, 56),
    curtain: { a0: 56, top: 0.6, gap: 0.027 },
  }),
  (c, s) => {
    const d = c.d;
    // a heavy fringe, cut in points over the brows
    for (let i = 0; i < 9; i++) {
      const sa = lerp(-56, 56, i / 8) + 4 * (hash(i + 2) - 0.5);
      lock(c, s, { t0: 0.95, th0: FRONT + sa * 0.7 * DEG, t1: 0.612 + 0.03 * hash(i * 3 + 1) + 0.02 * (Math.abs(sa) / 56), th1: FRONT + sa * DEG, w: 0.023, h: 0.008, root: 0.5, tip: 0.004, segs: 6 });
    }
    if (c.hoodUp) return;
    const bottom = Math.max(d.chinY + 0.012 * d.hs, d.shoulderY + 0.07);
    const edge = (a: number) => bottom + 0.012 * d.hs * (1 - smoothstep(56, 100, a));
    curtain(c, 'main', {
      a0: 56,
      top: T(c, 0.62),
      bottom: (a) => edge(a) + 0.016 * d.hs + 0.003 * d.hs * ends(a),
      cols: 36,
      rows: 6,
      gap: BOB_GAP,
      ...underHat(c),
      thick: 0.02,
      curl: 0.13,
      hang: T(c, 0.5),
    });
    hangRing(c, s, 20, 56, { w: 0.021, gap: BOB_GAP, top: T(c, 0.62), hang: T(c, 0.5), curl: 0.13, segs: 7 }, edge, 0.02);
  },
);

hairPart(
  'nilewig',
  'Braided wig',
  (c) => ({
    line: hairline(c, { front: 0.68, temple: 0.66, burn: 0.56, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
    thick: drapedThick(0.02, BOB_GAP, 52),
    curtain: { a0: 52, top: 0.6, gap: 0.027 },
  }),
  (c, s) => {
    const d = c.d;
    // a fringe cut dead level over the brows, every braid of it the same
    for (let i = 0; i < 11; i++) {
      const sa = lerp(-52, 52, i / 10);
      lock(c, s, { t0: 0.95, th0: FRONT + sa * 0.8 * DEG, t1: 0.635, th1: FRONT + sa * DEG, w: 0.019, h: 0.009, root: 0.6, tip: 0.012, segs: 6 });
    }
    if (c.hoodUp) return;
    // the sides and back to the shoulders, cut as level, in many narrow braids of one length
    const bottom = d.shoulderY + 0.035;
    curtain(c, 'main', { a0: 52, top: T(c, 0.62), bottom: () => bottom + 0.012 * d.hs, cols: 40, rows: 6, gap: BOB_GAP, ...underHat(c), thick: 0.024, curl: 0.02, hang: T(c, 0.5) });
    hangRing(c, s, 34, 52, { w: 0.014, gap: BOB_GAP, top: T(c, 0.62), hang: T(c, 0.5), curl: 0.02, segs: 7 }, () => bottom, 0);
  },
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
      curtain: { a0: 50, top: 0.6, gap: 0.024 },
    };
  },
  (c, s) => {
    const d = c.d;
    // parted in the middle: the front is drawn aside to the temples
    for (const sgn of [1, -1]) {
      for (let i = 0; i < 4; i++) {
        const t0 = [0.79, 0.86, 0.93, 0.975][i];
        lock(c, s, { t0, th0: FRONT - sgn * (6 + 4 * i) * DEG, t1: 0.66 - 0.02 * i, th1: FRONT - sgn * (50 + 9 * i) * DEG, w: 0.021, h: 0.008, root: 0.6, bow: -sgn * 0.12, segs: 7 });
      }
    }
    if (c.hoodUp) return;
    const side = Math.max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068);
    const back = d.chestY + 0.07;
    const edge = (a: number) => lerp(side, back, smoothstep(100, 124, a));
    curtain(c, 'main', {
      a0: 50,
      top: T(c, 0.62),
      bottom: (a) => edge(a) + 0.03 * d.hs + 0.007 * d.hs * ends(a) * smoothstep(90, 124, a),
      gap: LONG_GAP,
      ...underHat(c),
      thick: 0.018,
      curl: 0.04,
      hang: T(c, 0.5),
      rows: 8,
      cols: 36,
    });
    hangRing(c, s, 22, 50, { w: 0.021, gap: LONG_GAP, top: T(c, 0.62), hang: T(c, 0.5), curl: 0.04, segs: 10 }, edge, 0.045);
  },
);
