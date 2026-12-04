import { Matrix4, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { angDiff, clamp, DEG, hash, lerp, smoothstep } from '../core/math';
import { ball, lathe, sheet, V3 } from '../core/prims';
import { curve } from '../anim/pose';
import { faceInfo } from '../body/body';
import { ChannelDef, Ctx, registerPart } from './types';

/** Head angles: the character's left is 0°, front 90°, right 180°, back 270°. */
const FRONT = 90 * DEG;
const BACK = 270 * DEG;

/** Degrees away from straight ahead, 0 (face) … 180 (back of the head). */
export const fromFront = (theta: number): number => Math.abs(angDiff(theta, FRONT)) / DEG;

const _p = new Vector3();
const _n = new Vector3();

/**
 * The part of a hairstyle that hugs the skull: a hairline (head-tube t by
 * angle) and a thickness. Sizes are in head units (multiplied by the head
 * scale when drawn).
 */
interface Scalp {
  line: (theta: number) => number;
  thick: (theta: number, t: number, k: number) => number;
  /** Thickness of the cut edge along the hairline. */
  lip: number;
  /** Hair that hangs past the skull: starts `a0` degrees from the front, below head t `top`. */
  curtain?: { a0: number; top: number; gap: number };
  /** How strongly the surface breaks into locks (fraction of the thickness; default 0.2). */
  locks?: number;
  /** Unevenness of the hairline (head t; default 0.006). */
  fringe?: number;
}

/**
 * Styles are drawn against a reference head (landmarks at these head t) and
 * mapped onto the real head's landmarks, so they follow the face if it changes.
 */
const DESIGN: [string, number][] = [['chin', 0], ['mouth', 0.2], ['nose', 0.33], ['ears', 0.42], ['eyes', 0.455], ['brow', 0.575], ['hatLine', 0.7], ['hairline', 0.76], ['crown', 1]];

function remap(c: Ctx, t: number, back = false): number {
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

/** Locks: streaks that run from the crown down, wandering a little (-1..1). */
function locksAt(th: number, t: number): number {
  const w = 2.2 * Math.sin(t * 5.1 + 0.6);
  return (0.55 * Math.sin(th * 7 + w) + 0.3 * Math.sin(th * 13 + 1.7 - w * 1.4) + 0.15 * Math.sin(th * 23 + 4.1 + w)) * smoothstep(1, 0.9, t);
}

/** Map a style onto this head and give it locks and an uneven hairline. */
function finish(c: Ctx, s: Scalp): Scalp {
  const locks = s.locks ?? 0.2;
  const fringe = s.fringe ?? 0.006;
  return {
    ...s,
    line: (th) => T(c, s.line(th) + fringe * (0.6 * Math.sin(th * 17 + 0.4) + 0.4 * Math.sin(th * 29 + 2))),
    thick: (th, t, k) => {
      const d = remap(c, t, true);
      return s.thick(th, d, k) * (1 + locks * locksAt(th, d));
    },
    curtain: s.curtain && { ...s.curtain, top: T(c, s.curtain.top) },
  };
}

const SCALPS: Record<string, (c: Ctx) => Scalp> = {};
const scalpCache = new WeakMap<Ctx, { id: string; scalp: Scalp }>();

interface LineSpec {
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
function hairline(c: Ctx, o: LineSpec): (theta: number) => number {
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

/** Under a hat or hood, hair lies flat so the hat can sit on it. */
function tuck(c: Ctx, t: number, off: number): number {
  if (c.hoodUp) off = Math.min(off, 0.01);
  if (c.hatLine === null) return off;
  const lim = 0.009 + 0.09 * smoothstep(c.hatLine - 0.02, c.hatLine - 0.22, t);
  return Math.min(off, lim);
}

/** True when nothing may stand up from the top of the head. */
const flatTop = (c: Ctx): boolean => c.hatLine !== null || c.hoodUp;

function scalpOf(c: Ctx): Scalp | null {
  const def = c.worn.hair;
  if (!def || c.hideHair) return null;
  const hit = scalpCache.get(c);
  if (hit && hit.id === def.id) return hit.scalp;
  const fn = SCALPS[def.id];
  if (!fn) return null;
  const scalp = finish(c, fn(c));
  scalpCache.set(c, { id: def.id, scalp });
  return scalp;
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
  if (t >= l) off = tuck(c, t, s.thick(theta, t, (t - l) / Math.max(1e-4, 1 - l)) * hs);
  if (s.curtain && !c.hoodUp && fromFront(theta) >= s.curtain.a0 + 6 && t <= s.curtain.top) off = Math.max(off, s.curtain.gap * hs);
  return off;
}

/** The thickest the worn hair gets around the head at height t. */
export function maxHairAt(c: Ctx, t: number): number {
  let m = 0;
  for (let i = 0; i < 24; i++) m = Math.max(m, hairOffsetAt(c, t, (i / 24) * Math.PI * 2));
  return m;
}

function drawScalp(c: Ctx, s: Scalp, channel = 'main', warp?: (p: Vector3, k: number, theta: number, t: number) => void): void {
  const hs = c.d.hs;
  c.loft(channel, 'head', {
    // the hairline is cut into points: it draws back at each parting
    from: (theta) => Math.min(0.97, s.line(theta) + 0.022 * locks(theta, 0)),
    to: 1,
    rows: 28,
    cols: 126,
    lipStart: s.lip * hs,
    offset: (k, theta, t) => {
      const base = s.thick(theta, t, k) * hs;
      return tuck(c, t, base - locks(theta, k) * Math.min(0.009 * hs, base * 0.6));
    },
    warp,
  });
}

/**
 * Hair is drawn in chunky locks, not as a smooth cap: V-shaped partings run
 * from the crown to the hairline, uneven in width and depth, wandering a
 * little on the way. 0 on a lock, up to 1 in a parting.
 */
function locks(theta: number, k: number): number {
  const u = (theta / (Math.PI * 2)) * 21 + 0.6 * Math.sin(theta * 2 + 0.7) + 0.32 * Math.sin(k * 5 + theta * 4);
  const id = Math.floor(u);
  const f = u - id;
  const h = Math.sin(id * 127.1 + 3.7) * 43758.5453;
  const depth = 0.5 + 0.5 * (h - Math.floor(h));
  return Math.max(0, 1 - Math.abs(f - 0.5) / 0.2) * depth * smoothstep(1, 0.8, k);
}

const _skin = new Float32Array(BONE_COUNT);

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
  /** Rigid to the head (helmets) instead of draping onto neck and chest. */
  rigid?: boolean;
}

/**
 * A thick sheet hanging from the head around the sides and back: bobs, long
 * hair, helmet skirts, veils. Open towards the face.
 */
export function curtain(c: Ctx, channel: string, o: CurtainOpts): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const cz = c.d.headZ;
  const n = Math.round((o.rows ?? 8) * c.detail);
  const cols = c.n(o.cols ?? 26);
  const th0 = FRONT - o.a0 * DEG;
  const th1 = FRONT - (360 - o.a0) * DEG;
  const hang = o.hang ?? 0.5;
  const yTop = head.sOf(o.top);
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
      const v = outer ? i / n : (rows - i) / n;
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
  const yBase = yTip - 0.036 * c.d.hh;
  const k = y >= yTip ? clamp((y - yTip) / Math.max(1e-5, yRoot - yTip), 0, 1.3) : clamp((yTip - y) / (yTip - yBase), 0, 1);
  const out = y >= yTip ? (Math.pow(1 - Math.min(1, k), 1.25) + 0.04) * (1 - smoothstep(1, 1.3, k)) : 1 - Math.pow(k, 1.1);
  const wide = (y >= yTip ? lerp(0.0125, 0.008, Math.pow(Math.min(1, k), 0.7)) : 0.0135) * U * clamp(tip / (0.024 * U), 0.6, 1.5);
  return tip * out * Math.exp(-Math.pow(Math.abs(x) / wide, 2.2));
}

/** Point on the head, pushed out along the normal (head units). */
export function onHead(c: Ctx, t: number, theta: number, out = 0): { p: Vector3; n: Vector3 } {
  c.t.head.surf(t, theta, _p, _n);
  return { p: _p.clone().addScaledVector(_n, out * c.d.hs), n: _n.clone() };
}

const HAIR: Record<string, ChannelDef> = { main: { label: 'Hair', color: '@hair', kind: 'hair' } };
const HAIR_BAND: Record<string, ChannelDef> = { ...HAIR, band: { label: 'Hair tie', color: '#d9534a', kind: 'cloth' } };

function hairPart(id: string, label: string, scalp: (c: Ctx) => Scalp, extra?: (c: Ctx, s: Scalp) => void, channels = HAIR, warp?: (c: Ctx) => (p: Vector3, k: number, theta: number, t: number) => void): void {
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

const near = (theta: number, centre: number, width: number) => 1 - smoothstep(0, width, Math.abs(angDiff(theta, centre)));

// ---- cropped styles ----------------------------------------------------------

hairPart('buzz', 'Buzz cut', (c) => ({
  line: hairline(c, { front: 0.775, temple: 0.75, burn: 0.5, ear: 0.58, behind: 0.36, nape: 0.22 }),
  thick: () => 0.0045,
  lip: 0.003,
  locks: 0.06,
  fringe: 0.003,
}));

hairPart('short', 'Short', (c) => ({
  line: hairline(c, { front: 0.76, temple: 0.735, burn: 0.47, ear: 0.58, behind: 0.34, nape: 0.2 }),
  // fuller on top, with a soft side part
  thick: (th, t) => 0.008 + 0.01 * smoothstep(0.55, 0.88, t) + 0.005 * near(th, FRONT - 0.5, 1.4) * smoothstep(0.7, 0.85, t),
  lip: 0.005,
}));

hairPart(
  'quiff',
  'Quiff',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.74, burn: 0.5, ear: 0.58, behind: 0.36, nape: 0.22 }),
    thick: (th, t) => 0.007 + 0.01 * smoothstep(0.62, 0.9, t) + 0.034 * near(th, FRONT, 1.5) * smoothstep(0.7, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)),
    lip: 0.008,
  }),
  undefined,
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
    thick: (_th, t) => 0.008 + 0.007 * smoothstep(0.6, 0.9, t),
    lip: 0.005,
  }),
  (c) => {
    if (flatTop(c)) return;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const rings: [number, number, number][] = [
      [0.77, 7, 0.3],
      [0.88, 6, 0.9],
      [0.96, 3, 0.2],
    ];
    let seed = 1;
    for (const [t, count, phase] of rings) {
      for (let i = 0; i < count; i++) {
        const th = ((i + phase) / count) * Math.PI * 2;
        // keep the forehead clear: the front ring starts above the hairline
        const tt = fromFront(th) < 50 ? Math.max(t, 0.8) : t;
        const { p, n } = onHead(c, T(c, tt), th, 0.006);
        const dir = n.clone().add(new Vector3(0, 0.45, fromFront(th) < 70 ? 0.3 : -0.1)).normalize();
        const h = (0.03 + 0.02 * hash(seed++)) * hs;
        const r = (0.019 + 0.005 * hash(seed++)) * hs;
        lathe(c.m('main'), [[1, 0], [0.8, 0.22], [0.45, 0.62], [0, 1]], stand(p, dir, [r, h, r]), hd, { cols: 8 });
      }
    }
  },
);

// ---- styles that stand up ------------------------------------------------------

hairPart(
  'mohawk',
  'Mohawk',
  (c) => ({
    line: hairline(c, { front: 0.775, temple: 0.75, burn: 0.52, ear: 0.58, behind: 0.38, nape: 0.24 }),
    thick: (th, t) => 0.004 + (flatTop(c) ? 0.004 * near(th, FRONT, 0.5) + 0.004 * near(th, BACK, 0.5) : 0) * smoothstep(0.3, 0.6, t),
    lip: 0.003,
  }),
  (c) => {
    if (flatTop(c)) return;
    // a row of blades along the midline, tallest over the crown
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const N = 9;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      const front = s < 0.36;
      const t = front ? lerp(0.77, 1, s / 0.36) : lerp(1, 0.5, (s - 0.36) / 0.64);
      c.t.head.surf(T(c, t), front ? FRONT : BACK, _p, _n);
      const h = (0.03 + 0.04 * Math.sin(Math.PI * clamp(s * 0.8 + 0.18, 0, 1))) * (0.9 + 0.2 * hash(i + 3)) * hs;
      // lean each blade a little towards the back
      const dir = _n.clone().add(new Vector3(0, 0.15, -0.35)).normalize();
      const along = new Vector3().crossVectors(new Vector3(1, 0, 0), dir).normalize();
      lathe(c.m('main'), [[1, 0], [0.86, 0.3], [0.5, 0.7], [0, 1]], stand(_p.clone().addScaledVector(_n, -0.006 * hs), dir, [0.0115 * hs, h, 0.034 * hs], along), hd, { cols: 10 });
    }
  },
);

hairPart('afro', 'Afro', (c) => {
  // a ball of hair around the head, opened at the face
  const head = c.t.head;
  const hs = c.d.hs;
  const centre = new Vector3(0, head.sOf(T(c, 0.56)), c.d.headZ - 0.014 * hs);
  const R = 0.142 * hs;
  const P = new Vector3();
  const N = new Vector3();
  return {
    line: hairline(c, { front: 0.71, temple: 0.66, burn: 0.44, ear: 0.36, behind: 0.28, nape: 0.22, overEars: true }),
    thick: (th, t, k) => {
      head.surf(t, th, P, N);
      P.sub(centre);
      const b = P.dot(N);
      const d = -b + Math.sqrt(Math.max(0, b * b - (P.lengthSq() - R * R)));
      const bumps = (0.0045 * Math.sin(th * 9 + 1) * Math.sin(t * 21) + 0.003 * Math.sin(th * 14 + 9 * t + 2) + 0.002 * Math.sin(th * 5 - 17 * t)) * smoothstep(0, 0.15, k) * smoothstep(1, 0.93, t);
      return 0.016 + Math.max(0, d / hs - 0.016) * smoothstep(-0.05, 0.22, k) + bumps;
    },
    lip: 0.09,
    locks: 0,
    fringe: 0.004,
  };
});

// ---- tied back -----------------------------------------------------------------

const tiedScalp = (c: Ctx): Scalp => ({
  line: hairline(c, { front: 0.775, temple: 0.745, burn: 0.5, ear: 0.58, behind: 0.4, nape: 0.26 }),
  thick: (_th, t) => 0.006 + 0.004 * smoothstep(0.5, 0.9, t),
  lip: 0.004,
});

hairPart(
  'ponytail',
  'Ponytail',
  tiedScalp,
  (c) => {
    if (c.hoodUp) return;
    const hs = c.d.hs;
    const t0 = c.hatLine !== null ? Math.min(0.72, c.hatLine - 0.14) : 0.72;
    const { p, n } = onHead(c, T(c, t0), BACK, 0);
    const path: [number, number, number][] = [
      [0, 0, 0.012],
      [0, 0.008, -0.022],
      [0, 0, -0.044],
      [0, -0.035, -0.058],
      [0, -0.09, -0.06],
      [0, -0.15, -0.054],
      [0, -0.2, -0.046],
    ];
    const pts = path.map(([x, y, z]) => new Vector3(p.x + x * hs, p.y + y * hs, p.z + z * hs));
    sweep(c.m('main'), pts, (f) => {
      const r = 0.022 * hs * (0.55 + 0.75 * Math.sin(Math.PI * Math.pow(f, 0.6)) * (1 - 0.55 * f));
      return [r, r * 0.85];
    }, (q) => hangSkin(c, q.y), { caps: true, cols: 10, up: new Vector3(1, 0, 0) });
    ball(c.m('band'), stand(pts[1].clone().lerp(pts[2], 0.3), n.clone().add(new Vector3(0, 0.3, 0)), [0.016 * hs, 0.008 * hs, 0.016 * hs]), c.rigid('Head'), { rows: 6, cols: 10 });
  },
  HAIR_BAND,
);

hairPart(
  'bun',
  'Bun',
  tiedScalp,
  (c) => {
    if (c.hoodUp) return;
    const hs = c.d.hs;
    // a top knot, or a low bun when a hat needs the top of the head
    const low = c.hatLine !== null;
    const { p, n } = low ? onHead(c, Math.min(T(c, 0.46), c.hatLine! - 0.2), BACK, 0.022) : onHead(c, T(c, 0.9), BACK, 0.02);
    const r = (low ? 0.03 : 0.036) * hs;
    ball(c.m('main'), stand(p, n, [r, r * 0.86, r]), c.rigid('Head'), { rows: 8, cols: 14 });
    const base = p.clone().addScaledVector(n, -r * 0.62);
    ball(c.m('band'), stand(base, n, [r * 0.72, r * 0.3, r * 0.72]), c.rigid('Head'), { rows: 5, cols: 12 });
  },
  HAIR_BAND,
);

hairPart(
  'pigtails',
  'Pigtails',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.36, nape: 0.24 }),
    // centre parting: a little dip along the midline at the front
    thick: (th, t) => 0.008 + 0.006 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)),
    lip: 0.008,
  }),
  (c) => {
    if (c.hoodUp) return;
    const hs = c.d.hs;
    const d = c.d;
    const t0 = c.hatLine !== null ? Math.min(0.6, c.hatLine - 0.14) : 0.63;
    for (const sgn of [1, -1]) {
      const { p } = onHead(c, T(c, t0), sgn > 0 ? -14 * DEG : 194 * DEG, 0);
      // stop above the shoulder, however short the neck is
      const drop = clamp(p.y - (d.shoulderY + 0.085), 0.03 * hs, 0.14 * hs) / hs;
      const path: [number, number, number][] = [
        [-0.01, 0, 0],
        [0.024, 0.005, -0.004],
        [0.044, -0.012, -0.009],
        [0.053, -0.4 * drop, -0.013],
        [0.052, -0.75 * drop, -0.013],
        [0.046, -drop, -0.01],
      ];
      const pts = path.map(([x, y, z]) => new Vector3(p.x + sgn * x * hs, p.y + y * hs, p.z + z * hs));
      sweep(c.m('main'), pts, (f) => 0.02 * hs * (0.6 + 0.7 * Math.sin(Math.PI * Math.pow(f, 0.55)) * (1 - 0.5 * f)), c.rigid('Head'), { caps: true, cols: 10, up: new Vector3(0, 0, 1) });
      ball(c.m('band'), stand(pts[1].clone().lerp(pts[2], 0.25), new Vector3(sgn, -0.25, 0), [0.015 * hs, 0.008 * hs, 0.015 * hs]), c.rigid('Head'), { rows: 6, cols: 10 });
    }
  },
  HAIR_BAND,
);

// ---- long styles ----------------------------------------------------------------

/** Scalp thickness for styles with a curtain: thins where the curtain's front edge meets the face, and matches the curtain where it takes over. */
function drapedThick(base: number, gap: (a: number) => number, a0: number) {
  return (th: number, t: number): number => {
    const a = fromFront(th);
    const low = lerp(base, gap(a) + 0.001, smoothstep(a0 - 16, a0, a));
    return lerp(low, base, smoothstep(0.62, 0.72, t));
  };
}

/** Hanging hair separates into locks too: a ripple round the curtain. */
const ripple = (a: number) => 1 + 0.07 * Math.sin(a * 0.31 + 1) + 0.05 * Math.sin(a * 0.53 + 2.5);
const ends = (a: number) => 0.6 * Math.sin(a * 0.37 + 0.8) + 0.4 * Math.sin(a * 0.71 + 2);
const BOB_GAP = (a: number) => lerp(0.008, 0.027 * ripple(a), smoothstep(56, 82, a));
const LONG_GAP = (a: number) => lerp(0.007, 0.024 * ripple(a), smoothstep(50, 78, a));

/** Under a hat or hood the hanging hair starts flat and only fills out below the brim. */
const underHat = (c: Ctx): Partial<CurtainOpts> => (flatTop(c) ? { gapTop: 0.011, join: T(c, 0.62) - 0.16 } : {});

hairPart(
  'bob',
  'Bob',
  (c) => ({
    line: hairline(c, { front: 0.64, temple: 0.625, burn: 0.56, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
    thick: drapedThick(0.017, BOB_GAP, 56),
    lip: 0.009,
    curtain: { a0: 56, top: 0.6, gap: 0.027 },
  }),
  (c) => {
    if (c.hoodUp) return;
    const d = c.d;
    const bottom = Math.max(d.chinY + 0.012 * d.hs, d.shoulderY + 0.07);
    curtain(c, 'main', {
      a0: 56,
      top: T(c, 0.62),
      bottom: (a) => bottom + 0.012 * d.hs * (1 - smoothstep(56, 100, a)) + 0.003 * d.hs * ends(a),
      cols: 44,
      gap: BOB_GAP,
      ...underHat(c),
      thick: 0.022,
      curl: 0.13,
      hang: T(c, 0.5),
    });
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
      lip: 0.009,
      curtain: { a0: 50, top: 0.6, gap: 0.024 },
    };
  },
  (c) => {
    if (c.hoodUp) return;
    const d = c.d;
    const side = Math.max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068);
    const back = d.chestY + 0.07;
    curtain(c, 'main', {
      a0: 50,
      top: T(c, 0.62),
      bottom: (a) => lerp(side, back, smoothstep(100, 124, a)) + 0.007 * d.hs * ends(a) * smoothstep(90, 124, a),
      gap: LONG_GAP,
      ...underHat(c),
      thick: 0.02,
      curl: 0.04,
      hang: T(c, 0.5),
      rows: 12,
      cols: 48,
    });
  },
);
