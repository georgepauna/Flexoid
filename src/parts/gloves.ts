import { Vector3 } from 'three';
import { fingers, thumb } from '../body/body';
import { BONE_COUNT, BONE_INDEX, BoneName, FINGERS, FingerName, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, spow } from '../core/math';
import { ball, facing, xf } from '../core/prims';
import { Tube } from '../core/tube';
import { buckle, byIndex, LaceRow, lacing, strap, stud } from './boots';
import { Cover, Ctx, registerPart, Side } from './types';
import { band, LAYER, patch, piping, skinAt } from './util';
import { filed } from './worlds';

export const X = new Vector3(1, 0, 0);
export const Y = new Vector3(0, 1, 0);
export const _p = new Vector3();
export const _n = new Vector3();

/** Hand scale relative to the reference hand. */
export const handScale = (c: Ctx) => c.d.handLen / 0.172;

/** Glove leather over the palm, and how much it fattens each finger. */
export const PALM = 0.0034;
export const GROW = 0.0022;

/** Angles round the hand: thumb side, back of the hand, little-finger side, palm. */
export const BACK = 90 * DEG;
export const PALMSIDE = 270 * DEG;

/** How far the worn top's sleeve stands off the forearm (0 for bare forearms). */
export function sleeveGap(c: Ctx): number {
  if (c.has('top', 'thicksleeves')) return LAYER.outer;
  if (c.has('top', 'sleeves') || c.has('top', 'armor')) return LAYER.top;
  return 0;
}

export const sideBone = (side: Side, n: string) => ((side === 'L' ? 'Left' : 'Right') + n) as BoneName;

// ---- fingers ----------------------------------------------------------------------

/** One finger of the rig, with the same shape and weights the body gives it. */
export interface Digit {
  name: FingerName;
  len: [number, number, number];
  total: number;
  r0: number;
  /** Unit vectors: along the finger, out of the back of it, and to its side. */
  dir: Vector3;
  nrm: Vector3;
  bin: Vector3;
  /** Bare radius, `s` metres from the knuckle. */
  radius(s: number): number;
  skin(s: number): Skin;
  /** A point on the finger `grow` metres outside the skin; angle 0 is the back of the finger. */
  on(s: number, angle: number, grow: number, out?: Vector3): Vector3;
}

export function digit(c: Ctx, name: FingerName, sgn: number): Digit {
  const L = c.rig.fingers[name];
  const side = sgn > 0 ? 'Left' : 'Right';
  const [l0, l1, l2] = L.len;
  const total = l0 + l1 + l2;
  const r0 = L.radius;
  const k = name === 'Thumb' ? 1.25 : 1;
  // the stations of body.ts's finger(): distance from the knuckle and radius
  const tc = total - r0 * 0.8;
  const st: [number, number][] = [
    [-0.014 * k * (r0 / 0.0086), r0 * 1.12 * k],
    [0, r0 * 1.1 * k],
    [l0 * 0.5, r0 * (name === 'Thumb' ? 1.08 : 0.98)],
    [l0 - r0 * 0.5, r0],
    [l0, r0 * 1.05],
    [l0 + r0 * 0.5, r0 * 0.97],
    [l0 + l1 * 0.55, r0 * 0.9],
    [l0 + l1, r0 * 0.95],
    [l0 + l1 + l2 * 0.4, r0 * 0.86],
    [tc, r0 * 0.8],
  ];
  const dir = L.dir.clone();
  dir.x *= sgn;
  const bin = new Vector3().crossVectors(dir, Y).normalize();
  const nrm = new Vector3().crossVectors(bin, dir).normalize();
  const hand = BONE_INDEX[(side + 'Hand') as BoneName];
  const b0 = BONE_INDEX[(side + name + 'Proximal') as BoneName];
  const b1 = BONE_INDEX[(side + name + 'Intermediate') as BoneName];
  const b2 = BONE_INDEX[(side + name + 'Distal') as BoneName];
  const radius = (s: number) => {
    if (s <= st[0][0]) return st[0][1];
    for (let i = 1; i < st.length; i++) if (s <= st[i][0]) return lerp(st[i - 1][1], st[i][1], (s - st[i - 1][0]) / (st[i][0] - st[i - 1][0]));
    const q = Math.min(1, (s - tc) / (r0 * 0.8));
    return r0 * 0.8 * Math.sqrt(Math.max(0, 1 - q * q));
  };
  return {
    name,
    len: L.len,
    total,
    r0,
    dir,
    nrm,
    bin,
    radius,
    skin(s) {
      const w = new Float32Array(BONE_COUNT);
      const a = smoothstep(-0.007, 0.006, s);
      const b = smoothstep(l0 - 0.006, l0 + 0.006, s);
      const d2 = smoothstep(l0 + l1 - 0.005, l0 + l1 + 0.005, s);
      w[hand] = 1 - a;
      w[b0] = a * (1 - b);
      w[b1] = a * b * (1 - d2);
      w[b2] = a * b * d2;
      return w;
    },
    on(s, angle, grow, out = new Vector3()) {
      const r = radius(s) + grow;
      out.copy(L.base);
      out.x *= sgn;
      return out
        .addScaledVector(dir, s)
        .addScaledVector(nrm, Math.cos(angle) * r * 1.04)
        .addScaledVector(bin, Math.sin(angle) * r * 0.92);
    },
  };
}

/** A tube round part of a finger: `st` lists distance from the knuckle and gap from the skin. */
export function fingerTube(c: Ctx, channel: string, dg: Digit, st: [number, number][], cols: number, rigidAt?: number): void {
  const pts = st.map(([s]) => dg.on(s, 0, -dg.radius(s)));
  const fixed = rigidAt === undefined ? null : dg.skin(rigidAt);
  const skins = st.map(([s]) => fixed ?? dg.skin(s));
  const at = (f: number) => Math.round(f * (st.length - 1));
  sweep(c.m(channel), pts, (f) => {
    const [s, g] = st[at(f)];
    const r = Math.max(0.0004, dg.radius(s) + g);
    return [r * 1.04, r * 0.92];
  }, byIndex(skins), { cols, up: Y });
}

/** The first joint of a glove finger, cut off with a rolled hem: the rest of the finger stays bare. */
export function fingerSleeve(c: Ctx, channel: string, dg: Digit, end: number, grow: number): void {
  const k = dg.name === 'Thumb' ? 1.25 : 1;
  const start = -0.014 * k * (dg.r0 / 0.0086);
  fingerTube(
    c,
    channel,
    dg,
    [
      [start, grow],
      [0, grow],
      [end * 0.5, grow],
      [end - 0.0035, grow],
      [end - 0.0012, grow + 0.0011],
      [end, grow + 0.0006],
      [end + 0.0004, -0.0004],
    ],
    Math.max(6, Math.round(8 * c.detail)),
  );
}

/** One plate of finger armour, riding on a single bone. */
export function fingerLame(c: Ctx, channel: string, dg: Digit, a: number, b: number, grow: number): void {
  fingerTube(
    c,
    channel,
    dg,
    [
      [a, 0.0008],
      [a + 0.0007, grow + 0.0012],
      [(a + b) / 2, grow + 0.0006],
      [b - 0.0012, grow],
      [b, 0.0008],
    ],
    6,
    (a + b) / 2,
  );
}

/** Finger armour over a glove, a plate to each bone. In the look of flat triangles the last is a cap over the tip: as short as it is it was lost in the cut, and the glove came out of it. */
export function fingerPlates(c: Ctx, channel: string, dg: Digit, grow: number): void {
  const [l0, l1] = dg.len, last = l0 + l1 + 0.0015;
  fingerLame(c, channel, dg, dg.name === 'Thumb' ? l0 * 0.5 : 0.004, l0 - 0.002, grow);
  fingerLame(c, channel, dg, c.facet ? l0 - 0.004 : l0 + 0.002, l0 + l1 - 0.0015, grow);
  if (!c.facet) return fingerLame(c, channel, dg, last, dg.total - dg.r0 * 0.7, grow);
  fingerTube(c, channel, dg, [[last - 0.003, -0.002], [last - 0.002, grow + 0.0012], [dg.total - dg.r0 * 0.8, grow + 0.0006], [dg.total, grow], [dg.total + grow, -1]], 6, (last + dg.total) / 2);
}
/** How far off the hand the glove lies that carries them: in that look under it, or its corners stood out between two plates. */
export const underPlates = (c: Ctx): number => (c.facet ? -0.0015 : 0.0016);

/** A seam along a glove finger, `angle` round from its back. */
export function fingerSeam(c: Ctx, channel: string, dg: Digit, angle: number, grow: number, from = 0.002): void {
  const [l0, l1] = dg.len;
  const end = dg.total - dg.r0 * 1.1;
  const ss = [from, l0 - 0.004, l0, l0 + 0.004, l0 + l1 - 0.004, l0 + l1, l0 + l1 + 0.004, end].filter((s) => s >= from && s <= end);
  sweep(
    c.m(channel),
    ss.map((s) => dg.on(s, angle, grow + 0.0002)),
    0.00085,
    byIndex(ss.map((s) => dg.skin(s))),
    { cols: 3 },
  );
}

// ---- hands and cuffs -----------------------------------------------------------------

/** A fitted glove hand: palm shell plus jointed fingers and thumb. */
export function hand(c: Ctx, channel: string, side: Side, sgn: number, off = PALM, grow = GROW): void {
  c.loft(channel, c.tube('hand', side), { from: 0, to: 1, offset: off, rows: 20 });
  fingers(c, channel, sgn, grow);
  thumb(c, channel, sgn, grow);
}

/** Fourchette seams down both sides of every finger, and one along the thumb. */
export function fingerSeams(c: Ctx, channel: string, sgn: number, grow = GROW): void {
  for (const f of FINGERS) {
    const dg = digit(c, f, sgn);
    if (f === 'Thumb') fingerSeam(c, channel, dg, 20 * DEG, grow, dg.len[0] * 0.5);
    else for (const a of [-64, 64]) fingerSeam(c, channel, dg, a * DEG, grow);
  }
}

/** The three "points": lines of stitching fanning over the back of the hand. */
export function points(c: Ctx, channel: string, side: Side, off: number): void {
  const h = c.tube('hand', side);
  const hs = handScale(c);
  for (const a of [56, 90, 124]) piping(c, channel, h, (f) => [lerp(h.m('knuckles', -0.014 * hs), h.m('wrist', 0.026 * hs), f), (a - (a - 90) * 0.3 * f) * DEG], off + 0.0002, 0.001, 5);
}

/** The sleeve of a glove on the forearm: `len` metres up from the wrist, closing in to the hand. */
export function cuff(c: Ctx, channel: string, side: Side, len: number, off: number | ((k: number, theta: number, t: number) => number), lip = 0.004, to = PALM + 0.0008): void {
  const arm = c.tube('arm', side);
  const fn = typeof off === 'function' ? off : () => off;
  c.loft(channel, arm, { from: arm.m('wrist', -len), to: 1, offset: (k, th, t) => lerp(fn(k, th, t), to, smoothstep(arm.m('wrist', -0.018), arm.m('wrist', 0.006), t)), lipStart: lip, rows: 30 });
}

/** A strap round the wrist that buckles on the back of it. */
export function wristStrap(c: Ctx, strapCh: string, buckleCh: string, side: Side, at: number, width: number, base: number, theta = BACK): void {
  const arm = c.tube('arm', side);
  const t = arm.m('wrist', -at);
  const dt = width / 2 / arm.length;
  c.loft(strapCh, arm, { from: t - dt, to: t + dt, steps: 3, offset: (k) => base + 0.002 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
  arm.surf(t, theta, _p, _n);
  const n = _n.clone();
  const pos = _p.clone().addScaledVector(n, base + 0.0032);
  const along = new Vector3().crossVectors(X, n).normalize();
  const skin = skinAt(arm, t);
  buckle(c.m(buckleCh), pos, n, along, 0.0075, width * 0.7, skin, 0.0012);
  // the loose end, tucked back along the strap
  const pts = [0, 0.3, 0.6].map((d) => {
    arm.surf(t, theta - d, _p, _n);
    return _p.clone().addScaledVector(_n, base + 0.003);
  });
  strap(c.m(strapCh), pts, skin, width * 0.4, 0.001, X);
}

/** A pair of lace holes either side of an angle on the forearm. */
export function armRow(arm: Tube, t: number, theta: number, half: number, off: number): LaceRow {
  const row: LaceRow = { a: new Vector3(), b: new Vector3(), m: new Vector3(), n: new Vector3(), skin: skinAt(arm, t) };
  arm.surf(t, theta - half, _p, _n);
  row.a.copy(_p).addScaledVector(_n, off);
  arm.surf(t, theta + half, _p, _n);
  row.b.copy(_p).addScaledVector(_n, off);
  arm.surf(t, theta, _p, row.n);
  row.m.copy(_p).addScaledVector(row.n, off);
  return row;
}

export function gloveCovers(c: Ctx, len: number, hands = true): Cover[] {
  const from = c.t.armL.m('wrist', -len + 0.02);
  const out: Cover[] = [];
  if (len > 0.03) out.push({ tube: 'armL', from, to: 1 }, { tube: 'armR', from, to: 1 });
  if (hands) out.push({ tube: 'handL', from: 0, to: 1 }, { tube: 'handR', from: 0, to: 1 });
  return out;
}

// ---------------------------------------------------------------------------

registerPart({
  id: 'short',
  slot: 'gloves',
  ...filed('renaissance-modern'),
  label: 'Short gloves',
  channels: {
    main: { label: 'Leather', color: '#5b4130', kind: 'leather' },
    trim: { label: 'Binding & strap', color: '#35261b', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#8f8a78', kind: 'metal' },
  },
  build(c) {
    const hs = handScale(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const h = c.tube('hand', side);
      hand(c, 'main', side, sgn);
      fingerSeams(c, 'main', sgn);
      points(c, 'main', side, PALM);
      // a padded panel over the knuckles, and a reinforced palm
      patch(c, 'main', h, h.m('knuckles', -0.026 * hs), h.m('knuckles', -0.002 * hs), 28 * DEG, 152 * DEG, PALM, 0.0022, 4);
      patch(c, 'main', h, h.m('wrist', 0.016 * hs), h.m('knuckles', -0.012 * hs), 212 * DEG, 328 * DEG, PALM, 0.0016, 4);
      // flared cuff with a bound edge and a strap across the back of the wrist
      cuff(c, 'main', side, 0.05, (k) => LAYER.under + 0.004 * (1 - k) * (1 - k));
      band(c, 'trim', arm, arm.m('wrist', -0.052), arm.m('wrist', -0.041), LAYER.under + 0.0034, 0.0018);
      wristStrap(c, 'trim', 'buckle', side, 0.016, 0.013, PALM + 0.0022);
    });
  },
  covers: (c) => gloveCovers(c, 0.05),
});

export const longLen = (c: Ctx) => c.d.wristX - c.d.elbowX + 0.07;
registerPart({
  id: 'long',
  slot: 'gloves',
  ...filed('renaissance-modern'),
  label: 'Long gloves',
  tags: ['cuffed'],
  channels: {
    main: { label: 'Fabric', color: '#27262c', kind: 'cloth' },
    trim: { label: 'Hem', color: '#3d3a47', kind: 'cloth' },
    button: { label: 'Buttons', color: '#cfc8b8', kind: 'plastic' },
  },
  build(c) {
    const len = longLen(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      hand(c, 'main', side, sgn, PALM - 0.0008, GROW - 0.0006);
      fingerSeams(c, 'main', sgn, GROW - 0.0006);
      points(c, 'main', side, PALM - 0.0008);
      // the sleeve gathers a little at the wrist and the elbow
      const wr = arm.m('wrist', -0.012);
      const el = arm.m('elbow');
      const L = arm.length;
      const fold = (t: number, at: number, th: number) => 0.0014 * Math.exp(-Math.pow(((t - at) * L) / 0.022, 2)) * Math.cos(((t - at) * L) / 0.0075 + Math.sin(th * 3));
      cuff(c, 'main', side, len, (_k, th, t) => LAYER.under - 0.002 + fold(t, wr, th) + fold(t, el, th), 0.004, PALM);
      band(c, 'trim', arm, arm.m('wrist', -len - 0.002), arm.m('wrist', -len + 0.016), LAYER.under - 0.001, 0.0022);
      // the seam down the inside of the arm, and three buttons closing the wrist
      piping(c, 'main', arm, (f) => [lerp(arm.m('wrist', -len + 0.018), arm.m('wrist', -0.004), f), PALMSIDE], LAYER.under - 0.0018, 0.0011, 12);
      for (let i = 0; i < 3; i++) {
        const t = arm.m('wrist', -0.018 - i * 0.017);
        arm.surf(t, PALMSIDE + 0.24, _p, _n);
        stud(c.m('button'), _p.clone().addScaledVector(_n, LAYER.under - 0.0016), _n, 0.0034, skinAt(arm, t), 0.0022, 3);
      }
    });
  },
  covers: (c) => gloveCovers(c, longLen(c)),
});

export const GAUNTLET_LEN = 0.15;
registerPart({
  id: 'gauntlets',
  slot: 'gloves',
  ...filed('medieval renaissance europe'),
  label: 'Gauntlets',
  tags: ['cuffed'],
  channels: {
    main: { label: 'Plate', color: '#8b9299', kind: 'metal' },
    trim: { label: 'Trim & rivets', color: '#84703f', kind: 'metal' },
    leather: { label: 'Glove', color: '#2b2420', kind: 'leather' },
  },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    const len = Math.min(GAUNTLET_LEN, (d.wristX - d.elbowX) * 0.62);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const h = c.tube('hand', side);
      const L = arm.length;
      const hb = c.rigid(sideBone(side, 'Hand'));
      // a leather glove carries the plates
      hand(c, 'leather', side, sgn, PALM, underPlates(c));
      // three lames over the back of the hand, then one plate across the knuckles
      c.loft('main', h, {
        from: h.m('wrist', 0.004 * hs),
        to: h.m('knuckles', -0.017 * hs),
        theta: [-16 * DEG, 196 * DEG],
        cols: 10,
        steps: 9,
        offset: (k) => 0.0046 + 0.0026 * (1 - ((k * 3 + 1e-6) % 1)),
        lipStart: 0.003,
        lipEnd: 0.003,
      });
      c.loft('main', h, {
        from: h.m('knuckles', -0.022 * hs),
        to: h.m('knuckles', 0.008 * hs),
        theta: [-4 * DEG, 184 * DEG],
        cols: 10,
        steps: 4,
        offset: (k) => 0.0058 + 0.0042 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.6),
        lipStart: 0.003,
        lipEnd: 0.003,
      });
      for (const f of FINGERS) {
        const dg = digit(c, f, sgn);
        fingerPlates(c, 'main', dg, 0.0034);
        // a gadling on each knuckle
        if (f !== 'Thumb') stud(c.m('trim'), dg.on(-0.002, 0, 0.0085), dg.nrm, 0.0058 * hs, hb, 0.0042, 3);
      }
      // flared cuff that swallows any sleeve
      const span = len + 0.014;
      const flare = Math.max(LAYER.outer, sleeveGap(c)) + 0.016;
      c.loft('main', arm, {
        from: arm.m('wrist', -len),
        to: arm.m('wrist', 0.014),
        steps: 12,
        offset: (k) => {
          const x = -len + span * k;
          return x < -0.024 ? lerp(flare, flare - 0.01, (x + len) / (len - 0.024)) : lerp(flare - 0.01, 0.009, smoothstep(-0.024, 0.012, x));
        },
        lipStart: 0.008,
      });
      band(c, 'trim', arm, arm.m('wrist', -len - 0.004), arm.m('wrist', -len) + 0.02 / L, flare, 0.005, { steps: 4 });
      // (the cuff in flat triangles stands out of its own curve by more than the ring is thick)
      band(c, 'trim', arm, arm.m('wrist', -0.04), arm.m('wrist', -0.022), flare - (c.facet ? 0.006 : 0.012), 0.004, { steps: 4 });
      // a ridge along the back of the cuff and a ring of rivets under its rim
      piping(c, 'main', arm, (f) => [lerp(arm.m('wrist', -len + 0.022), arm.m('wrist', -0.042), f), BACK], (_th, t) => lerp(flare, flare - 0.01, (t - arm.m('wrist', -len)) / ((len - 0.024) / L)) + 0.0006, 0.0028, 4);
      const tr = arm.m('wrist', -len + 0.03);
      for (let i = 0; i < 6; i++) {
        arm.surf(tr, (30 + i * 60) * DEG, _p, _n);
        stud(c.m('trim'), _p.clone().addScaledVector(_n, flare - 0.0025), _n, 0.0036, skinAt(arm, tr), 0.0022, 3);
      }
    });
  },
  covers: (c) => gloveCovers(c, Math.min(GAUNTLET_LEN, (c.d.wristX - c.d.elbowX) * 0.62) - 0.03),
});

registerPart({
  id: 'fingerless',
  slot: 'gloves',
  ...filed('modern wasteland'),
  label: 'Fingerless gloves',
  // (it lies on the bare hand, which is drawn without what would come through it)
  tags: ['onhand'],
  channels: {
    main: { label: 'Leather', color: '#29292c', kind: 'leather' },
    pad: { label: 'Knuckle guard', color: '#46484d', kind: 'rubber' },
    strap: { label: 'Wrist strap', color: '#1b1b1d', kind: 'cloth' },
  },
  build(c) {
    const hs = handScale(c);
    c.sides((side, sgn) => {
      const h = c.tube('hand', side);
      const arm = c.tube('arm', side);
      const hb = c.rigid(sideBone(side, 'Hand'));
      c.loft('main', h, { from: 0, to: h.m('knuckles', 0.007 * hs), offset: PALM, lipEnd: 0.003, rows: 30 });
      cuff(c, 'main', side, 0.04, (k) => LAYER.under - 0.001 + 0.002 * (1 - k), 0.004);
      // each finger keeps the first joint of its sleeve, hemmed short of the knuckle; the rest is bare
      const guard: Vector3[] = [];
      for (const f of FINGERS) {
        const dg = digit(c, f, sgn);
        fingerSleeve(c, 'main', dg, dg.len[0] * (f === 'Thumb' ? 0.9 : 0.6), GROW);
        if (f === 'Thumb') continue;
        // a moulded guard: a dome on each knuckle, joined by a bar
        const top = dg.on(-0.004 * hs, 0, PALM + 0.0012);
        guard.push(top);
        ball(c.m('pad'), facing(top, dg.nrm, [0.0086 * hs, 0.0098 * hs, 0.0046 * hs]), hb, { rows: 4, cols: 8 });
      }
      strap(c.m('pad'), guard, hb, 0.0066 * hs, 0.0022, X, { cols: 6 });
      // stitched palm pad, a seam round the back of the hand, and a velcro strap at the wrist
      patch(c, 'main', h, h.m('wrist', 0.014 * hs), h.m('knuckles', -0.012 * hs), 210 * DEG, 330 * DEG, PALM, 0.0018, 4);
      piping(c, 'main', h, (f) => [h.m('wrist', (0.03 + 0.026 * Math.sin(Math.PI * f)) * hs), lerp(42, 138, f) * DEG], PALM + 0.0002, 0.001, 8);
      const tw = arm.m('wrist', -0.014);
      const dt = 0.0095 / arm.length;
      c.loft('strap', arm, { from: tw - dt, to: tw + dt, steps: 3, offset: (k) => PALM + 0.0018 + 0.0016 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
      // the tab laps over itself on the back of the wrist
      const tab = [0.55, 0.2, -0.15, -0.5].map((a) => {
        arm.surf(tw, BACK + a, _p, _n);
        return _p.clone().addScaledVector(_n, PALM + 0.0042);
      });
      strap(c.m('strap'), tab, skinAt(arm, tw), 0.0078, 0.0011, X);
    });
  },
  covers: (c) => gloveCovers(c, 0.04, false),
});

registerPart({
  id: 'mittens',
  slot: 'gloves',
  ...filed('prehistoric medieval-modern'),
  label: 'Mittens',
  channels: {
    main: { label: 'Wool', color: '#8a3d35', kind: 'knit' },
    fur: { label: 'Fur cuff', color: '#d6cebd', kind: 'fur' },
    stripe: { label: 'Stripes', color: '#cfc7b4', kind: 'knit' },
  },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const h = c.tube('hand', side);
      const off = 0.0075;
      c.loft('main', h, { from: 0, to: 1, offset: off, rows: 20 });
      // one soft pocket for all four fingers; it curls with the middle finger
      const mid = digit(c, 'Middle', sgn);
      const [l0, l1] = mid.len;
      const knuckle = (d.wristX + 0.091 * hs) * sgn;
      const P = sgn > 0 ? 'Left' : 'Right';
      const bones = ['Hand', 'MiddleProximal', 'MiddleIntermediate', 'MiddleDistal'].map((n) => BONE_INDEX[(P + n) as BoneName]);
      const w = new Float32Array(BONE_COUNT);
      const pocket = (p: Vector3): Skin => {
        const s = (p.x - knuckle) * sgn;
        const a = smoothstep(-0.014, 0.012, s);
        const b = smoothstep(l0 - 0.012, l0 + 0.012, s);
        const e = smoothstep(l0 + l1 - 0.01, l0 + l1 + 0.01, s);
        w.fill(0);
        w[bones[0]] = 1 - a;
        w[bones[1]] = a * (1 - b);
        w[bones[2]] = a * b * (1 - e);
        w[bones[3]] = a * b * e;
        return w;
      };
      const centre: [number, number, number] = [(d.wristX + 0.118 * hs) * sgn, d.shoulderY - 0.001 * hs, -0.001 * hs];
      ball(c.m('main'), xf(centre, [0, 0, 0], [0.071 * hs, 0.0215 * hs, 0.05 * hs]), pocket, {
        rows: 12,
        cols: 16,
        warp: (p) => p.set(spow(p.x, 0.8), spow(p.y, 0.9), spow(p.z, 0.72)),
      });
      thumb(c, 'main', sgn, 0.0062 * hs);
      // the seam round the edge of the pocket, where back and palm are knitted together
      const seam: Vector3[] = [];
      const skins: Skin[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = lerp(-74, 74, i / 12) * DEG;
        const p = new Vector3(centre[0] + sgn * 0.0715 * hs * spow(Math.cos(a), 0.8), centre[1], centre[2] - 0.0505 * hs * spow(Math.sin(a), 0.72));
        seam.push(p);
        skins.push(pocket(p).slice() as Skin);
      }
      sweep(c.m('main'), seam, 0.0016, byIndex(skins), { cols: 4 });
      // two stripes round the hand
      for (const x of [0.03, 0.05]) band(c, 'stripe', h, h.m('wrist', (x - 0.006) * hs), h.m('wrist', (x + 0.006) * hs), off + 0.0002, 0.0012, { steps: 3 });
      const seed = sgn > 0 ? 3 : 51;
      const base = Math.max(0.01, sleeveGap(c) + 0.004);
      c.loft('fur', arm, {
        from: arm.m('wrist', -0.05),
        to: arm.m('wrist', 0.012),
        steps: 7,
        cols: 20,
        offset: (k, th) => base + (0.014 + 0.009 * noise1(th * 5 + seed + k * 3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))),
      });
      c.loft('main', arm, { from: arm.m('wrist', -0.03), to: 1, offset: 0.009, rows: 30 });
    });
  },
  covers: (c) => gloveCovers(c, 0.04),
});

registerPart({
  id: 'boxing',
  slot: 'gloves',
  ...filed('modern'),
  label: 'Boxing gloves',
  channels: {
    main: { label: 'Glove', color: '#7c2a26', kind: 'leather' },
    cuff: { label: 'Cuff', color: '#d5d0c4', kind: 'leather' },
    laces: { label: 'Laces', color: '#d9d4c8' },
    trim: { label: 'Piping', color: '#241c1a', kind: 'leather' },
  },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const hb = c.rigid(sideBone(side, 'Hand'));
      // the fist: padded over the knuckles, flatter underneath, narrowing to the wrist
      const fist = xf([(d.wristX + 0.083 * hs) * sgn, d.shoulderY - 0.008 * hs, 0.002], [0, 0, 0], [0.088 * hs, 0.058 * hs, 0.066 * hs]);
      const shape = (p: Vector3) => {
        p.set(spow(p.x, 0.78), spow(p.y, 0.85), spow(p.z, 0.82));
        const k = smoothstep(0.25, -1, p.x * sgn);
        p.y *= 1 - 0.34 * k;
        p.z *= 1 - 0.34 * k;
        if (p.y < 0) p.y *= 0.82;
        // the grip crease across the palm
        p.y += 0.07 * Math.exp(-Math.pow((p.x * sgn - 0.18) / 0.1, 2)) * smoothstep(0, -0.5, p.y);
      };
      ball(c.m('main'), fist, hb, { rows: 14, cols: 18, warp: shape });
      // the thumb, stitched to the side of the fist
      ball(c.m('main'), xf([(d.wristX + 0.074 * hs) * sgn, d.shoulderY - 0.016 * hs, 0.06 * hs], [0, -sgn * 20 * DEG, 0], [0.052 * hs, 0.03 * hs, 0.028 * hs]), hb, { rows: 8, cols: 12 });
      // piping round the fist where the back panel meets the palm, and round the thumb
      const ring = (m: ReturnType<typeof xf>, warp: ((p: Vector3) => void) | null, n: number, lift: number) => {
        const pts: Vector3[] = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const p = new Vector3(Math.cos(a), -0.12, Math.sin(a));
          p.normalize();
          if (warp) warp(p);
          pts.push(p.multiplyScalar(1 + lift).applyMatrix4(m));
        }
        sweep(c.m('trim'), pts, 0.0017, hb, { closed: true, cols: 4 });
      };
      ring(fist, shape, 22, 0.006);
      // strapped cuff with a bound edge
      const base = Math.max(0.011, sleeveGap(c) + 0.003);
      c.loft('cuff', arm, { from: arm.m('wrist', -0.09), to: arm.m('wrist', 0.012), steps: 8, offset: (k) => base + 0.011 * Math.sin(Math.PI * Math.min(1, 0.15 + k * 0.85)) ** 0.5, lipStart: 0.008 });
      band(c, 'trim', arm, arm.m('wrist', -0.093), arm.m('wrist', -0.081), base + 0.0045, 0.002, { steps: 3 });
      band(c, 'trim', arm, arm.m('wrist', -0.012), arm.m('wrist', 0.004), base + 0.006, 0.0025, { steps: 3 });
      // laced up the inside of the wrist
      const rows: LaceRow[] = [];
      for (let i = 0; i < 5; i++) {
        const k = i / 4;
        const t = arm.m('wrist', lerp(-0.024, -0.072, k));
        const off = base + 0.011 * Math.sin(Math.PI * Math.min(1, 0.15 + ((arm.sOf(t) - arm.sOf(arm.m('wrist', -0.09))) / 0.102) * 0.85)) ** 0.5 + 0.0006;
        rows.push(armRow(arm, t, PALMSIDE, 0.24, off));
      }
      lacing(c, 'laces', 'trim', rows, { r: 0.0019, lift: 0.0034, eye: 0.0034, bow: 0.02 });
    });
  },
  covers: (c) => gloveCovers(c, 0.09),
});

export const bracerSpan = (c: Ctx) => {
  const fore = c.d.wristX - c.d.elbowX;
  return { len: fore * 0.74, end: 0.014 };
};
registerPart({
  id: 'bracers',
  slot: 'gloves',
  ...filed('prehistoric ancient medieval renaissance wasteland'),
  label: 'Bracers',
  tags: ['cuffed'],
  channels: {
    main: { label: 'Leather', color: '#4c3525', kind: 'leather' },
    trim: { label: 'Buckles & rivets', color: '#857a5c', kind: 'metal' },
    strap: { label: 'Straps & edging', color: '#2c2018', kind: 'leather' },
    laces: { label: 'Laces', color: '#6d5a41', kind: 'leather' },
  },
  build(c) {
    const { len, end } = bracerSpan(c);
    // worn over a shirt sleeve, or snug on a bare forearm
    const base = Math.max(0.008, sleeveGap(c) + 0.007);
    c.sides((side) => {
      const arm = c.tube('arm', side);
      const t0 = arm.m('wrist', -len);
      const t1 = arm.m('wrist', -end);
      const gap = (t: number) => {
        const k = (t - t0) / (t1 - t0);
        return base + 0.005 * (1 - k) * (1 - k);
      };
      c.loft('main', arm, { from: t0, to: t1, steps: 10, offset: (_k, _th, t) => gap(t), lipStart: 0.006, lipEnd: 0.006 });
      // rolled edges, and a raised panel tooled down the back of the forearm
      band(c, 'strap', arm, t0 - 0.003, t0 + (t1 - t0) * 0.07, gap(t0) + 0.0005, 0.0024, { steps: 3 });
      band(c, 'strap', arm, t1 - (t1 - t0) * 0.07, t1 + 0.003, gap(t1) + 0.0005, 0.0024, { steps: 3 });
      patch(c, 'main', arm, lerp(t0, t1, 0.14), lerp(t0, t1, 0.86), 48 * DEG, 132 * DEG, (_k, _th, t) => gap(t), 0.0026, 5);
      for (const e of [-1, 1]) piping(c, 'strap', arm, (f) => [lerp(t0, t1, lerp(0.12, 0.88, f)), (90 + e * 50) * DEG], (_th, t) => gap(t) + 0.0004, 0.0012, 6);
      // two straps buckled on the outside of the arm, each riveted to the leather
      for (const f of [0.3, 0.68]) {
        const t = lerp(t0, t1, f);
        const dt = 0.0085 / arm.length;
        c.loft('strap', arm, { from: t - dt, to: t + dt, steps: 3, offset: (k) => gap(t) + 0.0006 + 0.0022 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
        arm.surf(t, 12 * DEG, _p, _n);
        const n = _n.clone();
        const skin = skinAt(arm, t);
        buckle(c.m('trim'), _p.clone().addScaledVector(n, gap(t) + 0.004), n, new Vector3().crossVectors(X, n).normalize(), 0.008, 0.0105, skin, 0.0013);
        for (const a of [150, 205]) {
          arm.surf(t, a * DEG, _p, _n);
          stud(c.m('trim'), _p.clone().addScaledVector(_n, gap(t) + 0.0026), _n, 0.003, skin, 0.0018, 3);
        }
      }
      // laced closed along the inside of the arm
      const rows: LaceRow[] = [];
      for (let i = 0; i < 6; i++) {
        const t = lerp(t0, t1, lerp(0.9, 0.1, i / 5));
        rows.push(armRow(arm, t, PALMSIDE, 0.2, gap(t) + 0.0005));
      }
      lacing(c, 'laces', 'trim', rows, { r: 0.0017, lift: 0.003, eye: 0.003 });
    });
  },
  covers: (c) => {
    const { len, end } = bracerSpan(c);
    const a = c.t.armL;
    return [
      { tube: 'armL', from: a.m('wrist', -len + 0.02), to: a.m('wrist', -end - 0.02) },
      { tube: 'armR', from: a.m('wrist', -len + 0.02), to: a.m('wrist', -end - 0.02) },
    ];
  },
});
