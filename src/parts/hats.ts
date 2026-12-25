import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU, hyp } from '../core/math';
import { ball, box, lathe } from '../core/prims';
import { curve } from '../anim/pose';
import { Ctx, registerPart } from './types';
import { curtain, fromFront, hairOffsetAt, maxHairAt, noseAt, onHead, stand } from './hair';
import { filed } from './worlds';

export const FRONT = 90 * DEG;
export const BACK = 270 * DEG;
export const X = new Vector3(1, 0, 0);
export const Y = new Vector3(0, 1, 0);
export const Z = new Vector3(0, 0, 1);
export const _p = new Vector3();
export const _n = new Vector3();

/**
 * Gap between scalp and hat: snug on a bare head, just clear of whatever hair
 * is tucked under it (looked up where the hat's edge sits, at head t `low`).
 */
export function gapOf(c: Ctx, low: number): number {
  const line = lineOf(c);
  let m = 0;
  for (const t of [low, line, line + 0.1]) m = Math.max(m, maxHairAt(c, t));
  // a mask that covers the whole head is one more layer under the hat
  if (c.wears('mask')?.hat) m = Math.max(m, 0.0062 * c.d.hs);
  return clamp(m + 0.003, 0.0045, 0.017);
}

/** Head t where a hat sits: the line the hair was tucked to, else the head's own hat line. */
export const lineOf = (c: Ctx): number => c.hatLine ?? c.t.head.m('hatLine');

/**
 * Transform for lathe profiles in "band units": radius 1 is the head's own
 * outline at head t (plus a gap), and heights are in head units. So a profile
 * of [1, 0] → [1, 0.1] is a cylinder that fits any head exactly.
 */
export function bandFrame(c: Ctx, t: number, gap: number, opts: { tilt?: number; roll?: number; lift?: number } = {}): Matrix4 {
  const r = c.t.head.ring(t);
  const hs = c.d.hs;
  // the head outline is slightly squarer than an ellipse: +3% covers the corners
  const rx = (r.r[0] + gap) * 1.03;
  const rz = ((r.r[2] + r.r[3]) / 2 + gap) * 1.03;
  const cz = r.c.z + (r.r[2] - r.r[3]) / 2;
  const m = new Matrix4().makeTranslation(0, r.c.y + (opts.lift ?? 0) * hs, cz);
  if (opts.tilt) m.multiply(new Matrix4().makeRotationX(opts.tilt * DEG));
  if (opts.roll) m.multiply(new Matrix4().makeRotationZ(opts.roll * DEG));
  return m.multiply(new Matrix4().makeScale(rx, hs, rz));
}

export type Warp = (p: Vector3, a: number, i: number) => void;

/**
 * A brim in band units: under side out, then top side back in (keeps normals
 * outward), with an optional bound edge in another channel, and the
 * sweatband that closes the gap to the head underneath.
 */
export function brim(
  c: Ctx,
  m: Matrix4,
  o: { channel?: string; r1: number; y: (r: number) => number; thick?: number; n?: number; warp?: Warp; edge?: string; sweat?: string | false; cols?: number },
): void {
  const hd = c.rigid('Head');
  const thick = o.thick ?? 0.0035;
  const n = o.n ?? 6;
  const r0 = 0.985;
  const cols = o.cols ?? 36;
  const prof: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const r = lerp(r0, o.r1, i / n);
    prof.push([r, o.y(r) - thick]);
  }
  prof.push([o.r1 + thick * 2.2, o.y(o.r1) - thick / 2]);
  for (let i = n; i >= 0; i--) {
    const r = lerp(r0, o.r1, i / n);
    prof.push([r, o.y(r)]);
  }
  lathe(c.m(o.channel ?? 'main'), prof, m, hd, { cols, warp: o.warp });
  if (o.edge) {
    // a ribbon folded over the rim
    const e = 0.0012;
    const ri = o.r1 - 0.045;
    const yi = o.y(ri);
    const y1 = o.y(o.r1);
    lathe(c.m(o.edge), [[ri, yi - thick - e], [o.r1, y1 - thick - e], [o.r1 + thick * 2.2 + e * 3, y1 - thick / 2], [o.r1, y1 + e], [ri, yi + e]], m, hd, { cols, warp: o.warp });
  }
  if (o.sweat !== false) lathe(c.m(o.sweat ?? 'band'), [[0.925, 0.03], [0.925, o.y(r0) - thick * 0.5], [1.0, o.y(r0) - thick - 0.0006]], m, hd, { cols: 28 });
}

/** A dome that follows the skull from head t `from` to the crown. */
export function dome(
  c: Ctx,
  channel: string,
  from: number | ((theta: number) => number),
  gap: number | ((k: number, theta: number, t: number) => number),
  warp?: (p: Vector3, k: number, theta: number, t: number) => void,
  cols = 32,
  rows = 18,
): void {
  c.loft(channel, 'head', { from, to: 1, offset: gap, lipStart: 0.006, rows, cols, warp });
}

/** A flat band round the head between two head t, with a gently rounded face. */
export function hoop(c: Ctx, channel: string, t0: number, t1: number, off: number | ((theta: number, t: number) => number), bulge = 0.003, cols = 32, theta?: [number, number]): void {
  c.loft(channel, 'head', {
    from: t0,
    to: t1,
    steps: 4,
    cols,
    theta,
    offset: (k, th, t) => (typeof off === 'number' ? off : off(th, t)) + bulge * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))),
  });
}

/** Points up a meridian of the head, pushed out by `off` metres. */
export function meridian(c: Ctx, theta: number, t0: number, t1: number, off: number | ((t: number) => number), n = 10): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = lerp(t0, t1, i / n);
    c.t.head.surf(t, theta, _p, _n);
    pts.push(_p.clone().addScaledVector(_n, typeof off === 'number' ? off : off(t)));
  }
  return pts;
}

/** Front-to-back line over the top of the head. */
export function overTop(c: Ctx, tFront: number, tBack: number, off: number, n = 16): Vector3[] {
  const a = meridian(c, FRONT, tFront, 1, off, n >> 1);
  const b = meridian(c, BACK, 1, tBack, off, n >> 1);
  return a.concat(b.slice(1));
}

export function rivets(c: Ctx, channel: string, n: number, at: (i: number) => [number, number], off: number, r: number): void {
  const hd = c.rigid('Head');
  for (let i = 0; i < n; i++) {
    const [t, theta] = at(i);
    c.t.head.surf(t, theta, _p, _n);
    ball(c.m(channel), stand(_p.clone().addScaledVector(_n, off), _n, [r, r * 0.7, r]), hd, { rows: 3, cols: 6 });
  }
}

// ---- soft hats ---------------------------------------------------------------

registerPart({
  id: 'cap',
  slot: 'hat',
  ...filed('modern wasteland'),
  label: 'Baseball cap',
  channels: {
    main: { label: 'Crown', color: '#27405e', kind: 'cloth' },
    brim: { label: 'Peak', color: '#1f334b', kind: 'cloth' },
    band: { label: 'Sweatband', color: '#1b1d22', kind: 'cloth' },
    strap: { label: 'Strap', color: '#1b1d22', kind: 'plastic' },
    button: { label: 'Button & eyelets', color: '#1f334b', kind: 'cloth' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = lineOf(c) - 0.04;
    const GAP = gapOf(c, t0);
    // the stiffened front panels stand a little proud of the skull
    const off = (t: number, theta: number) => GAP + 0.006 * hs * smoothstep(75, 15, fromFront(theta)) * Math.sin(Math.PI * clamp((t - t0) / (1 - t0), 0, 1)) ** 0.7;
    // the adjuster opening at the back
    const arch = (theta: number) => {
      const b = (180 - fromFront(theta)) / 24;
      return b < 1 ? 0.085 * Math.cos(b * 90 * DEG) ** 2 : 0;
    };
    dome(c, 'main', (th) => t0 + arch(th), (_k, th, t) => off(t, th), undefined, 44, 16);
    hoop(c, 'strap', t0 + 0.004, t0 + 0.028, GAP - 0.002, 0.001, 8, [BACK - 27 * DEG, BACK + 27 * DEG]);
    c.loft('band', 'head', { from: t0 + 0.001, to: t0 + 0.05, steps: 2, cols: 32, offset: GAP - 0.004 });
    // six panels: raised seams from the button down to the edge, an eyelet in each
    for (let i = 0; i < 6; i++) {
      const th = FRONT + i * 60 * DEG;
      sweep(c.m('main'), meridian(c, th, t0 + arch(th) + 0.004, 0.995, (t) => off(t, th) + 0.0004, 9), () => [0.0011 * hs, 0.0028 * hs], hd, { cols: 4, up: th === FRONT || i === 3 ? Z : Y });
      const e = th + 30 * DEG;
      const t = lerp(t0, 1, 0.66);
      c.t.head.surf(t, e, _p, _n);
      lathe(c.m('button'), [[0.45, 0], [1, 0], [0.85, 0.5], [0.45, 0.35]], stand(_p.clone().addScaledVector(_n, off(t, e) - 0.0002), _n, [0.0042 * hs, 0.002 * hs, 0.0042 * hs]), hd, { cols: 8 });
    }
    const top = onHead(c, 1, 0, 0);
    ball(c.m('button'), stand(top.p.add(new Vector3(0, GAP - 0.0005, 0)), Y, [0.0095 * hs, 0.0045 * hs, 0.0095 * hs]), hd, { rows: 5, cols: 10 });
    // the peak: an arc of stiff brim, curved down at the sides, fading out at the temples
    const reach = 57 * DEG;
    const thick = 0.0034;
    const prof: [number, number][] = [];
    const yAt = (r: number) => -0.006 - 0.032 * (r - 1);
    for (let i = 0; i <= 5; i++) prof.push([lerp(0.97, 1.68, i / 5), yAt(lerp(0.97, 1.68, i / 5)) - thick]);
    prof.push([1.692, yAt(1.68) - thick / 2]);
    for (let i = 5; i >= 0; i--) prof.push([lerp(0.97, 1.68, i / 5), yAt(lerp(0.97, 1.68, i / 5))]);
    lathe(c.m('brim'), prof, bandFrame(c, t0, GAP - 0.003, { lift: 0.006 }), hd, {
      arc: [FRONT - reach, FRONT + reach],
      cols: 18,
      warp: (p, a) => {
        const r = hyp(p.x, p.z);
        const shape = Math.pow(Math.max(0, Math.cos(((a - FRONT) / reach) * 90 * DEG)), 0.5);
        const rr = 0.97 + (r - 0.97) * shape;
        p.x = Math.cos(a) * rr;
        p.z = Math.sin(a) * rr;
        p.y -= 0.016 * p.x * p.x * clamp((rr - 0.97) / 0.4, 0, 1);
      },
    });
  },
});

registerPart({
  id: 'beanie',
  slot: 'hat',
  ...filed('modern scifi wasteland'),
  label: 'Beanie',
  channels: { main: { label: 'Knit', color: '#3d4347', kind: 'knit' }, cuff: { label: 'Cuff', color: '#353a3e', kind: 'knit' } },
  hat: { hair: 'tuck', line: 0.68 },
  build(c) {
    const hs = c.d.hs;
    const line = lineOf(c);
    const GAP = gapOf(c, line - 0.085);
    const slack = 0.014 * hs;
    // the crown is gathered into darts at the top
    dome(
      c,
      'main',
      line - 0.06,
      (_k, th, t) => GAP + 0.001 - 0.0035 * hs * smoothstep(0.86, 1, t) * Math.abs(Math.cos(th * 2)) ** 3,
      (p, _k, _th, t) => {
        p.y += slack * smoothstep(line + 0.06, 1, t);
      },
      36,
    );
    // folded cuff, ribbed
    const ribs = 40;
    c.loft('cuff', 'head', {
      from: line - 0.085,
      to: line + 0.045,
      steps: 5,
      cols: ribs * 2,
      offset: (k, th) => GAP + 0.002 + 0.0055 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0009 * hs * Math.cos(th * ribs) * (k > 0.01 && k < 0.99 ? 1 : 0),
    });
  },
});

registerPart({
  id: 'beret',
  slot: 'hat',
  ...filed('machine europe | modern'),
  label: 'Beret',
  channels: { main: { label: 'Wool felt', color: '#5a1f28', kind: 'felt' }, band: { label: 'Binding', color: '#1c1a19', kind: 'leather' } },
  hat: { hair: 'tuck', line: 0.71 },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const m = bandFrame(c, lineOf(c) - 0.015, gapOf(c, lineOf(c) - 0.015), { tilt: -3 });
    // a soft disc pulled down over the character's right ear
    const slump = (p: Vector3) => {
      const h = Math.max(0, p.y - 0.012);
      const r = hyp(p.x, p.z);
      p.x -= h * 2.6 + 0.1 * smoothstep(1.0, 1.3, r);
      p.z -= h * 0.9;
      if (p.x < 0) p.y -= 0.035 * smoothstep(0.9, 1.5, r) * Math.min(1, -p.x);
    };
    lathe(c.m('main'), [[1.01, 0.014], [1.16, 0.016], [1.3, 0.03], [1.36, 0.05], [1.3, 0.07], [1.08, 0.086], [0.62, 0.096], [0, 0.1]], m, hd, { cols: 32, warp: (p) => slump(p) });
    lathe(c.m('band'), [[0.925, 0.012], [0.925, -0.001], [1.0, -0.002], [1.014, 0.001], [1.016, 0.011], [1.0, 0.016]], m, hd, { cols: 32 });
    const tip = new Vector3(0, 0.1, 0);
    slump(tip);
    tip.applyMatrix4(m);
    sweep(c.m('main'), [tip.clone().add(new Vector3(0, -0.003 * hs, 0)), tip.clone().add(new Vector3(-0.002 * hs, 0.008 * hs, 0))], 0.0028 * hs, hd, { caps: true, cols: 6 });
  },
});

// ---- brimmed hats ------------------------------------------------------------

registerPart({
  id: 'tophat',
  slot: 'hat',
  ...filed('steam machine europe | modern'),
  label: 'Top hat',
  channels: { main: { label: 'Silk plush', color: '#17181c', kind: 'felt' }, band: { label: 'Band & binding', color: '#6b2a34', kind: 'cloth' } },
  hat: { hair: 'tuck' },
  build(c) {
    const GAP = gapOf(c, lineOf(c));
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -4 });
    const hd = c.rigid('Head');
    brim(c, m, {
      r1: 1.42,
      y: () => 0.004,
      edge: 'band',
      warp: (p, a) => {
        // the brim curls up at the sides and dips front and back
        const k = clamp((hyp(p.x, p.z) - 1) / 0.42, 0, 1);
        p.y += (0.03 * Math.cos(a) ** 2 - 0.008 * Math.sin(a) ** 2) * k ** 1.6;
      },
    });
    const H = 0.158;
    // waisted sides, flat top with a rolled edge
    lathe(c.m('main'), [[1.022, 0.004], [1.0, 0.03], [0.985, 0.075], [1.0, 0.12], [1.045, H - 0.004], [1.04, H], [0.98, H + 0.0025], [0.5, H + 0.003], [0, H + 0.003]], m, hd, { cols: 36 });
    lathe(c.m('band'), [[1.024, 0.005], [1.036, 0.007], [1.016, 0.04], [1.0, 0.041]], m, hd, { cols: 36 });
  },
});

registerPart({
  id: 'bowler',
  slot: 'hat',
  ...filed('steam machine europe | modern scifi wasteland'),
  label: 'Bowler hat',
  about: 'A hard round-crowned felt hat with a narrow brim curled up at the sides and a ribbon with a flat bow: a clerk, a banker, a bailiff, a man from the city on a country road.',
  walks: ['townsfolk', 'gentry', 'learned'],
  channels: { main: { label: 'Felt', color: '#1c1b1d', kind: 'felt' }, band: { label: 'Ribbon & binding', color: '#2e2a2c', kind: 'cloth' } },
  hat: { hair: 'tuck' },
  build(c) {
    const GAP = gapOf(c, lineOf(c)), hs = c.d.hs;
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -4 });
    const hd = c.rigid('Head');
    // a short brim rolled up hard at the sides; a knocked-about one has lost the roll on one of them
    brim(c, m, {
      r1: 1.3,
      y: () => 0.004,
      edge: 'band',
      warp: (p, a) => {
        const k = clamp((hyp(p.x, p.z) - 1) / 0.3, 0, 1), flat = c.ragged && Math.cos(a) > 0 ? 0.3 : 1;
        p.y += (0.024 * flat * Math.cos(a) ** 2 - 0.006 * Math.sin(a) ** 2) * k ** 1.5;
      },
    });
    // the crown: a bowl, round all over; a dent in it once it is torn
    lathe(c.m('main'), [[1.022, 0.004], [1.03, 0.04], [1.01, 0.074], [0.93, 0.103], [0.76, 0.124], [0.5, 0.136], [0.24, 0.141], [0, 0.142]], m, hd, {
      cols: 36,
      warp: (p, a) => {
        if (c.torn) p.y -= 0.02 * Math.exp(-(((a - 0.5) / 0.5) ** 2)) * smoothstep(0.07, 0.13, p.y);
      },
    });
    lathe(c.m('band'), [[1.024, 0.005], [1.04, 0.007], [1.044, 0.034], [1.03, 0.036]], m, hd, { cols: 36 });
    // the bow, flat on the wearer's left
    const at = (r: number, y: number, z: number) => new Vector3(r, y, z).applyMatrix4(m);
    for (const s of [-1, 1]) box(c.m('band'), new Matrix4().makeRotationX(s * 0.18).setPosition(at(1.052, 0.021, s * 0.13)), [0.004 * hs, 0.022 * hs, 0.026 * hs], hd);
    box(c.m('band'), new Matrix4().setPosition(at(1.06, 0.021, 0)), [0.005 * hs, 0.026 * hs, 0.01 * hs], hd);
  },
});

registerPart({
  id: 'cowboy',
  slot: 'hat',
  ...filed('steam machine frontier | modern wasteland'),
  label: 'Cowboy hat',
  channels: { main: { label: 'Felt', color: '#7a6048', kind: 'felt' }, band: { label: 'Hat band', color: '#2e211b', kind: 'leather' }, buckle: { label: 'Buckle', color: '#b9b4a8', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const GAP = gapOf(c, lineOf(c));
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -5 });
    const hd = c.rigid('Head');
    brim(c, m, {
      r1: 1.9,
      y: () => 0.002,
      n: 8,
      sweat: 'band',
      warp: (p, a) => {
        const r = hyp(p.x, p.z);
        const k = clamp((r - 1) / 0.9, 0, 1);
        // sides roll up, front and back dip
        p.y += 0.085 * Math.abs(Math.cos(a)) ** 1.5 * k ** 1.8 - 0.02 * Math.sin(a) ** 2 * k;
        const rr = r * (1 - 0.13 * Math.abs(Math.cos(a)) * k);
        p.x = Math.cos(a) * rr;
        p.z = Math.sin(a) * rr * (1 + 0.1 * k);
      },
    });
    // cattleman crown: a crease down the middle and a dent either side
    const H = 0.138;
    lathe(c.m('main'), [[1.025, 0.004], [1.0, 0.045], [0.965, 0.09], [0.9, 0.122], [0.78, H], [0.62, H + 0.004], [0.4, H], [0.2, H - 0.004], [0, H - 0.006]], m, hd, {
      cols: 40,
      warp: (p, a) => {
        const k = clamp(p.y / H, 0, 1);
        const front = smoothstep(-0.2, 1, Math.sin(a));
        // taper towards the front, pinch above the brow
        p.x *= 1 - 0.2 * k * k * front;
        const side = Math.exp(-(((Math.abs(Math.cos(a)) - 0.62) / 0.3) ** 2)) * smoothstep(0, 1, Math.sin(a));
        const pinch = 1 - 0.1 * side * Math.sin(Math.PI * clamp((p.y - 0.05) / 0.09, 0, 1));
        p.x *= pinch;
        p.z *= pinch;
        // the top slopes down to the back; a crease runs front to back, with a dent either side
        const top = smoothstep(0.8, 1, k);
        p.y -= top * (0.02 * Math.exp(-((p.x / 0.2) ** 2)) + 0.012 * smoothstep(0.3, -0.9, p.z) + 0.01 * Math.exp(-(((Math.abs(p.x) - 0.45) / 0.16) ** 2)) * smoothstep(-0.3, 0.5, p.z));
      },
    });
    lathe(c.m('band'), [[1.028, 0.005], [1.04, 0.007], [1.028, 0.026], [1.012, 0.027]], m, hd, { cols: 36 });
    const b = new Vector3(-1.045, 0.016, 0.1).applyMatrix4(m);
    box(c.m('buckle'), new Matrix4().makeRotationY(-84 * DEG).setPosition(b), [0.02 * hs, 0.017 * hs, 0.004 * hs], hd);
  },
});

registerPart({
  id: 'wizard',
  slot: 'hat',
  ...filed('medieval renaissance fantasy'),
  label: 'Wizard hat',
  channels: { main: { label: 'Felt', color: '#2c2a4a', kind: 'felt' }, band: { label: 'Band', color: '#3a2a20', kind: 'leather' }, buckle: { label: 'Buckle', color: '#b89a55', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const GAP = gapOf(c, lineOf(c));
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -6 });
    const hd = c.rigid('Head');
    brim(c, m, {
      r1: 1.8,
      y: (r) => -0.014 * (r - 1),
      n: 7,
      warp: (p, a) => {
        // a soft, uneven edge
        const k = clamp((hyp(p.x, p.z) - 1) / 0.8, 0, 1);
        p.y += (0.014 * Math.sin(a * 3 + 0.7) + 0.008 * Math.sin(a * 5 + 2)) * k * k;
      },
    });
    const H = 0.4;
    const cone: [number, number][] = [];
    const N = 16;
    for (let i = 0; i <= N; i++) {
      const f = i / N;
      cone.push([1.03 * (1 - f) ** 1.1, 0.003 + f * H]);
    }
    cone[N][0] = 0;
    // the point slumps over backwards: bend the cone's axis more and more towards the tip
    const bend = (k: number) => 1.9 * smoothstep(0.3, 1, k) ** 1.5;
    const axis: [number, number][] = [[0, 0]];
    for (let i = 1; i <= 40; i++) {
      const b = bend((i - 0.5) / 40);
      axis.push([axis[i - 1][0] + (Math.cos(b) * H) / 40, axis[i - 1][1] - (Math.sin(b) * H) / 40]);
    }
    const rx = c.t.head.ring(lineOf(c)).r[0] + GAP;
    lathe(c.m('main'), cone, m, hd, {
      cols: 28,
      warp: (p, a) => {
        const k = clamp((p.y - 0.003) / H, 0, 1);
        const r = hyp(p.x, p.z) * (1 + 0.06 * Math.sin(a * 3 + k * 11) * Math.sin(Math.PI * k));
        const b = bend(k);
        const [ay, az] = axis[Math.round(k * 40)];
        // band units → head units for the part of the ring that leaves the horizontal
        const zr = Math.sin(a) * r;
        p.x = Math.cos(a) * r;
        p.z = az / (rx / hs) + zr * Math.cos(b);
        p.y = 0.003 + ay + zr * Math.sin(b) * (rx / hs);
      },
    });
    lathe(c.m('band'), [[1.036, 0.004], [1.048, 0.006], [1.0, 0.04], [0.975, 0.041]], m, hd, { cols: 28 });
    const b = new Vector3(0, 0.022, 1.04).applyMatrix4(m);
    const bm = new Matrix4().makeRotationX(-22 * DEG).setPosition(b);
    // an open square buckle
    for (const [x, y, w, h] of [[0, 0.011, 0.028, 0.004], [0, -0.011, 0.028, 0.004], [0.012, 0, 0.004, 0.026], [-0.012, 0, 0.004, 0.026]]) {
      box(c.m('buckle'), bm.clone().multiply(new Matrix4().makeTranslation(x * hs, y * hs, 0)), [w * hs, h * hs, 0.004 * hs], hd);
    }
  },
});

registerPart({
  id: 'straw',
  slot: 'hat',
  ...filed('ancient medieval-modern wasteland'),
  label: 'Straw hat',
  channels: { main: { label: 'Straw', color: '#d8bd7c', kind: 'straw' }, band: { label: 'Ribbon', color: '#2a2a30', kind: 'cloth' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const GAP = gapOf(c, lineOf(c));
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -3 });
    const hd = c.rigid('Head');
    brim(c, m, {
      r1: 2.05,
      y: (r) => -0.028 * Math.max(0, r - 1) ** 1.5,
      n: 8,
      warp: (p, a) => {
        const k = clamp((hyp(p.x, p.z) - 1) / 1.05, 0, 1);
        p.y += 0.008 * Math.sin(a * 2 + 0.6) * k * k + 0.012 * k * k * k;
      },
    });
    // pinched "panama" crown
    const H = 0.118;
    lathe(c.m('main'), [[1.022, 0.002], [1.01, 0.05], [0.97, 0.09], [0.86, 0.112], [0.6, H], [0.3, H - 0.002], [0, H - 0.004]], m, hd, {
      cols: 36,
      warp: (p, a, i) => {
        const k = clamp(p.y / H, 0, 1);
        p.x *= 1 - 0.16 * k * k * smoothstep(-0.1, 1, Math.sin(a));
        if (i >= 3) p.y -= 0.016 * (1 - Math.min(1, Math.abs(p.x) / 0.36)) ** 2 * smoothstep(-0.9, 0.2, p.z) + 0.01 * smoothstep(0.4, -0.9, p.z);
      },
    });
    lathe(c.m('band'), [[1.026, 0.004], [1.036, 0.005], [1.03, 0.038], [1.012, 0.039]], m, hd, { cols: 36 });
    // flat bow on the left side
    const b = new Vector3(1.045, 0.021, -0.05).applyMatrix4(m);
    for (const s of [1, -1]) ball(c.m('band'), new Matrix4().makeTranslation(b.x, b.y, b.z + s * 0.014 * hs).multiply(new Matrix4().makeRotationX(s * 0.2)).scale(new Vector3(0.0035 * hs, 0.011 * hs, 0.015 * hs)), hd, { rows: 5, cols: 8 });
    ball(c.m('band'), new Matrix4().makeScale(0.005 * hs, 0.014 * hs, 0.005 * hs).setPosition(b), hd, { rows: 5, cols: 8 });
  },
});

// ---- helmets and regalia --------------------------------------------------------

registerPart({
  id: 'campaignhat',
  slot: 'hat',
  ...filed('steam machine frontier europe | modern'),
  label: 'Campaign hat',
  about: 'A stiff felt hat with a dead flat brim and a tall crown pinched in four dents to a peak, a leather band round it with a buckle in front: a park ranger, a drill sergeant, a mounted constable, a scout leader.',
  walks: ['guard', 'traveller'],
  channels: { main: { label: 'Felt', color: '#8a7350', kind: 'felt' }, band: { label: 'Hat band', color: '#3b2a1e', kind: 'leather' }, buckle: { label: 'Buckle', color: '#c2a04a', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, GAP = gapOf(c, lineOf(c)), m = bandFrame(c, lineOf(c), GAP, { tilt: -3 }), hd = c.rigid('Head');
    // (an old one has lost its stiffening: the brim waves)
    brim(c, m, { r1: 1.82, y: () => 0.001, n: 6, sweat: 'band', warp: c.ragged ? (p, a) => void (p.y += 0.016 * Math.sin(a * 3 + 1) * clamp((hyp(p.x, p.z) - 1) / 0.8, 0, 1) ** 2) : undefined });
    // the crown: four dents between front, back and sides, deeper the higher, the top a small peak
    const H = 0.165;
    lathe(c.m('main'), [[1.02, 0.002], [1.0, 0.04], [0.9, 0.085], [0.66, 0.122], [0.36, 0.148], [0.12, H - 0.004], [0, H]], m, hd, {
      cols: 40,
      warp: (p, a) => {
        const k = smoothstep(0.035, 0.125, p.y) * (1 - smoothstep(0.15, H, p.y)), dent = Math.pow(Math.abs(Math.sin(2 * a)), 2.2);
        p.x *= 1 - 0.36 * k * dent; p.z *= 1 - 0.36 * k * dent;
      },
    });
    lathe(c.m('band'), [[1.024, 0.004], [1.032, 0.006], [1.028, 0.026], [1.014, 0.028]], m, hd, { cols: 36 });
    const b = new Vector3(0, 0.016, 1.036).applyMatrix4(m);
    if (!c.torn) box(c.m('buckle'), new Matrix4().makeTranslation(b.x, b.y, b.z), [0.016 * hs, 0.013 * hs, 0.004 * hs], hd);
  },
});

registerPart({
  id: 'flyingcap',
  slot: 'hat',
  ...filed('machine modern wasteland'),
  label: 'Flying helmet',
  about: 'A leather flying helmet: close over the skull in four panels with a seam down the middle, flaps down over the ears, and a strap under the chin with a buckle at one cheek. An aviator in an open cockpit, a racing driver, a motorcycle despatch rider.',
  walks: ['traveller', 'guard'],
  channels: { main: { label: 'Leather', color: '#6a4a30', kind: 'leather' }, band: { label: 'Strap & lining', color: '#3a2a1e', kind: 'leather' }, buckle: { label: 'Buckle', color: '#b9b4a8', kind: 'metal' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.035, GAP = gapOf(c, t0), m = bandFrame(c, t0, GAP, { tilt: -10 });
    dome(c, 'main', t0, GAP + 0.003 * hs, undefined, 36, 14);
    // the seam over the top, from brow to nape
    const P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
    lathe(c.m('band'), [[1.012, -0.004], [1.022, 0], [1.02, 0.012], [1.008, 0.014]], m, hd, { cols: 36 });
    // down over the nape between the flaps, close to the skull, and nothing of it in front of the ears
    const nape = (p: Vector3) => {
      const r = hyp(p.x, p.z), k = smoothstep(-0.5, 0.0, p.z / r);
      p.y = lerp(p.y, 0.004, k);
    };
    lathe(c.m('main'), [[0.9, -0.1], [0.93, -0.092], [1.0, -0.05], [1.016, 0.006]], m, hd, { cols: 36, warp: nape });
    // the flaps: down over each ear to the jaw, lower behind than before
    for (const s of [1, -1]) {
      ball(c.m('main'), new Matrix4().makeBasis(new Vector3(s, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, s)).setPosition(P(s * 1.0, -0.05, -0.12)).scale(new Vector3(0.012 * hs, 0.068 * hs, 0.058 * hs)), hd, { rows: 6, cols: 10 });
      ball(c.m('band'), new Matrix4().makeBasis(new Vector3(s, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, s)).setPosition(P(s * 1.06, -0.045, -0.1)).scale(new Vector3(0.006 * hs, 0.02 * hs, 0.02 * hs)), hd, { rows: 4, cols: 8 });
    }
    if (c.torn) return;
    // the strap from flap to flap under the chin (undone and hanging on a ragged one)
    if (c.ragged) for (const s of [1, -1]) sweep(c.m('band'), [P(s * 1.0, -0.1, -0.06), P(s * 1.02, -0.16, 0.0), P(s * 1.0, -0.2, 0.06)], () => [0.007 * hs, 0.0016 * hs], hd, { cols: 4 });
    else {
      // (it lies on the jaw, whatever its shape, and crosses under the chin)
      const jaw = (t: number, th: number) => { const o = onHead(c, t, th, 0); return o.p.addScaledVector(o.n, 0.0026 * hs); };
      const side = (s: number) => { const th = (deg: number) => FRONT - s * deg * DEG; return [P(s * 1.0, -0.09, -0.06), jaw(0.24, th(72)), jaw(0.12, th(54)), jaw(0.05, th(30))]; };
      sweep(c.m('band'), [...side(1), jaw(0.03, FRONT), ...side(-1).reverse()], () => [0.0016 * hs, 0.007 * hs], hd, { cols: 6, up: new Vector3(0, 1, 0) });
      const b = onHead(c, 0.15, FRONT - 60 * DEG, 0);
      box(c.m('buckle'), stand(b.p.addScaledVector(b.n, 0.004 * hs), b.n, [1, 1, 1]), [0.012 * hs, 0.004 * hs, 0.012 * hs], hd);
    }
  },
});

registerPart({
  id: 'crown',
  slot: 'hat',
  ...filed('ancient medieval-sail'),
  label: 'Crown',
  channels: {
    main: { label: 'Gold', color: '#c9a544', kind: 'metal' },
    gem: { label: 'Jewels', color: '#8a1c2a', kind: 'glass' },
    lining: { label: 'Velvet', color: '#5a1730', kind: 'felt' },
  },
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs;
    const t0 = c.t.head.m('hatLine') + 0.04;
    const hair = maxHairAt(c, t0);
    const gap = Math.max(0.005, hair + 0.003);
    const m = bandFrame(c, t0, gap, { tilt: -4 });
    const hd = c.rigid('Head');
    const points = 8;
    const peak = (a: number) => {
      const f = (((a - FRONT) / TAU) * points + 100.5) % 1;
      return 1 - Math.abs(f * 2 - 1); // 1 at each point, front centred
    };
    // circlet with two beaded rims; the upper edge rises into fleurons
    lathe(c.m('main'), [[1.0, 0], [1.022, -0.001], [1.034, 0.006], [1.022, 0.012], [1.022, 0.034], [1.034, 0.04], [1.024, 0.046], [1.04, 0.07], [1.026, 0.07], [1.0, 0.046]], m, hd, {
      cols: points * 8,
      warp: (p, a, i) => {
        if (i === 7 || i === 8) {
          const k = peak(a);
          p.y += 0.05 * k ** 1.6 - 0.012 * (1 - k);
        }
      },
    });
    for (let i = 0; i < points; i++) {
      const a = FRONT + (i / points) * TAU;
      const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
      const at = (r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
      ball(c.m('main'), new Matrix4().makeScale(0.0065 * hs, 0.0065 * hs, 0.0065 * hs).setPosition(at(1.036, 0.128)), hd, { rows: 5, cols: 8 });
      // jewels in raised collets, alternating size
      const big = i % 2 === 0;
      const r = (big ? 0.0085 : 0.0055) * hs;
      const g = at(1.026, 0.023);
      lathe(c.m('main'), [[1.25, 0], [1.3, 0.5], [1.0, 0.8]], stand(g, dir, [r, 0.004 * hs, r * (big ? 1.25 : 1)], Y), hd, { cols: 8 });
      ball(c.m('gem'), stand(g, dir, [r, 0.0065 * hs, r * (big ? 1.25 : 1)], Y), hd, { rows: 5, cols: 8 });
    }
    // velvet cap inside, when there is no big hair to sit on
    if (hair < 0.014) lathe(c.m('lining'), [[1.0, 0.03], [0.985, 0.075], [0.8, 0.108], [0.4, 0.122], [0, 0.125]], m, hd, { cols: 24 });
  },
});

registerPart({
  id: 'knight',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Knight helm',
  tags: ['closed'],
  channels: { main: { label: 'Steel', color: '#9aa1aa', kind: 'metal' }, trim: { label: 'Brass trim', color: '#a8873f', kind: 'metal' }, plume: { label: 'Plume', color: '#8e1f28', kind: 'fur' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs;
    const d = c.d;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const gap = 0.012;
    const brow = head.m('brow') + 0.055;
    const cheek = head.m('eyes') + 0.05;
    // open-faced (barbute): the bowl dips to cheek plates either side of the face
    const edge = curve([[0, brow], [27, brow - 0.005], [40, cheek], [180, cheek]]);
    c.loft('main', 'head', { from: (th) => edge(fromFront(th)), to: 1, offset: gap, lipStart: 0.006, rows: 15, cols: 36 });
    const bottom = Math.max(d.chinY + 0.002 * hs, d.shoulderY + 0.074);
    curtain(c, 'main', {
      a0: 37,
      top: cheek + 0.04,
      bottom: (a) => bottom + 0.02 * hs * smoothstep(64, 37, a) + 0.012 * hs * smoothstep(120, 180, a),
      gap: (gap + 0.0012) / hs,
      thick: 0.006,
      hang: cheek,
      rows: 5,
      cols: 32,
      rigid: true,
    });
    // riveted brow band, and a nasal bar
    const bt0 = (th: number) => edge(fromFront(th)) - 0.008;
    c.loft('trim', 'head', { from: bt0, to: (th) => bt0(th) + 0.05, steps: 3, cols: 40, offset: (k) => gap + 0.0015 + 0.0025 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    rivets(c, 'main', 16, (i) => {
      const th = FRONT + ((i + 0.5) / 16) * TAU;
      return [bt0(th) + 0.025, th];
    }, gap + 0.004, 0.0038 * hs);
    const nose: Vector3[] = [];
    const tn = head.m('nose');
    for (let i = 0; i <= 5; i++) {
      const t = lerp(brow + 0.02, tn + 0.015, i / 5);
      nose.push(onHead(c, t, FRONT, Math.max(gap + 0.001, noseAt(c, head.sOf(t)) + 0.004) / hs).p);
    }
    sweep(c.m('trim'), nose, (f) => [0.0095 * hs * (1 - 0.3 * f), 0.003 * hs], hd, { caps: true, cols: 8, up: X });
    // medial ridge
    sweep(c.m('main'), overTop(c, brow + 0.04, cheek + 0.06, gap + 0.0005), () => [0.0035 * hs, 0.0032 * hs], hd, { cols: 6, up: X });
    // plume holder and a horsehair crest falling down the back
    const base = onHead(c, 1, 0, gap / hs);
    lathe(c.m('trim'), [[1, 0], [0.75, 0.6], [0.5, 1]], stand(base.p, new Vector3(0, 1, -0.3), [0.009 * hs, 0.02 * hs, 0.009 * hs]), hd, { cols: 8 });
    const pl: Vector3[] = [];
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const f = i / N;
      pl.push(new Vector3(0, base.p.y + (0.018 + 0.085 * Math.sin(f * 1.9) - 0.2 * f * f) * hs, base.p.z - (0.006 + 0.19 * f ** 0.85) * hs));
    }
    sweep(c.m('plume'), pl, (f) => [(0.008 + 0.03 * Math.sin(Math.PI * Math.min(1, f * 1.25 + 0.05)) ** 0.7) * hs, (0.008 + 0.022 * Math.sin(Math.PI * Math.min(1, f * 1.2 + 0.05)) ** 0.7) * hs], hd, { caps: true, cols: 10, up: X });
  },
});

registerPart({
  id: 'viking',
  slot: 'hat',
  ...filed('medieval norse'),
  label: 'Viking helmet',
  channels: { main: { label: 'Iron', color: '#7d848b', kind: 'metal' }, trim: { label: 'Bands', color: '#8e7a4d', kind: 'metal' }, horn: { label: 'Horns', color: '#d8cdb4', kind: 'plastic' } },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const line = lineOf(c);
    const g = gapOf(c, line - 0.055) + 0.001;
    dome(c, 'main', line - 0.04, g, undefined, 36);
    // riveted rim and bands crossing over the crown
    hoop(c, 'trim', line - 0.055, line + 0.03, g + 0.001, 0.0025, 36);
    rivets(c, 'main', 14, (i) => [line - 0.012, FRONT + ((i + 0.5) / 14) * TAU], g + 0.0035, 0.0036 * hs);
    sweep(c.m('trim'), overTop(c, line + 0.02, line + 0.02, g + 0.001), () => [0.011 * hs, 0.003 * hs], hd, { cols: 8, up: X });
    sweep(c.m('trim'), meridian(c, 0, line + 0.02, 1, g + 0.001, 8).concat(meridian(c, 180 * DEG, 1, line + 0.02, g + 0.001, 8).slice(1)), () => [0.011 * hs, 0.003 * hs], hd, { cols: 8, up: Z });
    // nasal
    const tn = c.t.head.m('nose');
    const nose: Vector3[] = [];
    for (let i = 0; i <= 4; i++) {
      const t = lerp(line - 0.03, tn + 0.03, i / 4);
      nose.push(onHead(c, t, FRONT, Math.max(g + 0.001, noseAt(c, c.t.head.sOf(t)) + 0.004) / hs).p);
    }
    sweep(c.m('trim'), nose, (f) => [0.009 * hs * (1 - 0.35 * f), 0.003 * hs], hd, { caps: true, cols: 8, up: X });
    // horns in riveted sockets
    for (const sgn of [1, -1]) {
      const { p, n } = onHead(c, line + 0.07, sgn > 0 ? 0 : 180 * DEG, g / hs);
      const path: [number, number][] = [[-0.006, -0.002], [0.022, 0.006], [0.05, 0.024], [0.07, 0.052], [0.079, 0.086], [0.075, 0.12], [0.066, 0.142]];
      const pts = path.map(([x, y]) => new Vector3(p.x + sgn * x * hs, p.y + y * hs, p.z - 0.3 * y * y * hs));
      sweep(c.m('horn'), pts, (f) => 0.02 * hs * (1 - 0.94 * Math.pow(f, 1.25)) * (1 + 0.035 * Math.cos(f * 60)), hd, { caps: true, cols: 10, up: Z });
      lathe(c.m('trim'), [[1.25, 0], [1.3, 0.3], [1.08, 1], [0.9, 1]], stand(p.clone().addScaledVector(n, -0.002), new Vector3(sgn, 0.3, 0), [0.02 * hs, 0.012 * hs, 0.02 * hs]), hd, { cols: 12 });
    }
  },
});

// ---- things that sit on the hair -----------------------------------------------

registerPart({
  id: 'headband',
  slot: 'hat',
  ...filed('modern wasteland | medieval-machine americas'),
  label: 'Headband',
  channels: { main: { label: 'Cloth', color: '#8e1f28', kind: 'cloth' } },
  hat: { hair: 'keep', band: [-0.045, 0.025] },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = c.t.head.m('hatLine') - 0.045;
    const over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.0015;
    hoop(c, 'main', t0, t0 + 0.07, over, 0.002, 36);
    // knot and two tails at the back
    const tk = t0 + 0.035;
    const knot = onHead(c, tk, BACK, 0);
    const kp = knot.p.addScaledVector(knot.n, over(BACK, tk) + 0.004 * hs);
    ball(c.m('main'), stand(kp, knot.n, [0.011 * hs, 0.009 * hs, 0.012 * hs]), hd, { rows: 6, cols: 10 });
    for (const sgn of [1, -1]) {
      const pts = [kp.clone()];
      for (const f of [0.15, 0.4, 0.7, 1]) pts.push(kp.clone().add(new Vector3(sgn * (0.006 + 0.022 * f) * hs, -(0.012 + 0.1 * f) * f * hs, -(0.003 + 0.012 * f) * hs)));
      sweep(c.m('main'), pts, (f) => [0.0016 * hs, (0.005 + 0.007 * f) * hs], hd, { caps: true, cols: 6, up: Z });
    }
  },
});

registerPart({
  id: 'party',
  slot: 'hat',
  ...filed('modern'),
  label: 'Party hat',
  channels: { main: { label: 'Cone', color: '#2f7fa8', kind: 'plastic' }, trim: { label: 'Foil trim', color: '#c9a544', kind: 'metal' }, strap: { label: 'Elastic', color: '#e8e6e0', kind: 'rubber' } },
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    // perched on top, tipped slightly to one side
    const th = 40 * DEG;
    const t = 0.94;
    const at = onHead(c, t, th, 0);
    const base = at.p.addScaledVector(at.n, Math.max(0, hairOffsetAt(c, t, th) - 0.014 * hs));
    const up = at.n.clone().add(new Vector3(0, 0.7, 0)).normalize();
    const r = 0.046 * hs;
    const h = 0.14 * hs;
    const m = stand(base, up, [r, h, r]);
    lathe(c.m('main'), [[1, 0], [0.5, 0.5], [0.03, 0.97], [0, 1]], m, hd, { cols: 24 });
    // foil fringe round the base and a tassel on the tip
    lathe(c.m('trim'), [[1.0, -0.015], [1.1, 0.0], [1.07, 0.05], [0.95, 0.052]], m, hd, { cols: 24, warp: (p, a) => void (p.y += 0.012 * Math.cos(a * 12)) });
    lathe(c.m('trim'), [[0, 0.95], [0.16, 1.0], [0.22, 1.06], [0.1, 1.1], [0, 1.1]], m, hd, { cols: 10, warp: (p, a) => void (p.y += 0.012 * Math.cos(a * 5)) });
    // elastic under the chin
    const tc = head.m('chin') + 0.035;
    const side = (theta: number) => meridian(c, theta, 0.9, tc, 0.0012, 14).map((p, i) => {
      const tt = lerp(0.9, tc, i / 14);
      head.surf(tt, theta, _p, _n);
      return p.addScaledVector(_n, hairOffsetAt(c, tt, theta));
    });
    const path = side(24 * DEG).concat(side(156 * DEG).reverse());
    sweep(c.m('strap'), path, 0.001 * hs, hd, { cols: 4 });
  },
});

registerPart({
  id: 'catears',
  slot: 'hat',
  ...filed('modern'),
  label: 'Cat ears',
  channels: { main: { label: 'Fur', color: '#1f1f24', kind: 'fur' }, inner: { label: 'Inner ear', color: '#c98b96', kind: 'cloth' }, band: { label: 'Headband', color: '#141416', kind: 'plastic' } },
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    // a slim hoop over the top of the head, ending behind the ears
    const t0 = head.m('ears') + 0.08;
    const pts: Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const s = i / 18;
      const t = s < 0.5 ? lerp(t0, 1, s * 2) : lerp(1, t0, s * 2 - 1);
      const th = s < 0.5 ? 0 : 180 * DEG;
      const o = onHead(c, t, th, 0);
      pts.push(o.p.addScaledVector(o.n, hairOffsetAt(c, t, th) + 0.002 * hs));
    }
    sweep(c.m('band'), pts, () => [0.0055 * hs, 0.0022 * hs], hd, { caps: true, cols: 6, up: Z });
    for (const sgn of [1, -1]) {
      const th = sgn > 0 ? 0 : 180 * DEG;
      const t = 0.875;
      const o = onHead(c, t, th, 0);
      const base = o.p.addScaledVector(o.n, hairOffsetAt(c, t, th) - 0.002 * hs);
      const up = o.n.clone().add(new Vector3(0, 0.9, 0)).normalize();
      // a cupped triangle: fur shell, lining set into the front
      const ear: [number, number][] = [[1, 0], [0.94, 0.2], [0.68, 0.58], [0.3, 0.9], [0.08, 1], [0, 1.01]];
      const cup = (p: Vector3) => void (p.z += p.z > 0 ? -0.55 * p.z : 0);
      lathe(c.m('main'), ear, stand(base, up, [0.03 * hs, 0.062 * hs, 0.014 * hs]), hd, { cols: 14, warp: cup });
      lathe(c.m('inner'), [[0.8, 0.06], [0.74, 0.22], [0.5, 0.56], [0.2, 0.84], [0, 0.9]], stand(base.clone().add(new Vector3(0, 0, 0.0035 * hs)), up, [0.03 * hs, 0.062 * hs, 0.006 * hs]), hd, { cols: 12, arc: [0, Math.PI] });
    }
  },
});

registerPart({
  id: 'goggles',
  slot: 'hat',
  ...filed('steam machine scifi wasteland'),
  label: 'Goggles, pushed up',
  channels: {
    main: { label: 'Frames', color: '#8c8f94', kind: 'metal' },
    lens: { label: 'Lenses', color: '#c9772a', kind: 'glass', opacity: 0.62 },
    pad: { label: 'Padding', color: '#3a2a20', kind: 'leather' },
    strap: { label: 'Strap', color: '#2a2a2e', kind: 'cloth' },
  },
  hat: { hair: 'keep', band: [-0.062, 0.002] },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const tk = c.t.head.m('hatLine') - 0.03;
    const over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.0015;
    hoop(c, 'strap', tk - 0.032, tk + 0.032, over, 0.002, 36);
    const R = 0.0215;
    const rims: Vector3[] = [];
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * 0.37;
      const a = onHead(c, tk, th, 0);
      const p = a.p.clone().addScaledVector(a.n, over(th, tk) + 0.003 * hs);
      const m = stand(p, a.n, [hs, hs, hs], Y);
      // a padded cup against the head, a threaded rim, and the lens set into it
      lathe(c.m('pad'), [[R * 1.0, -0.004], [R * 1.22, -0.002], [R * 1.26, 0.003], [R * 1.14, 0.008]], m, hd, { cols: 18 });
      lathe(c.m('main'), [[R * 1.12, 0.006], [R * 1.12, 0.018], [R * 1.04, 0.0215], [R * 0.9, 0.0215], [R * 0.88, 0.017]], m, hd, { cols: 18 });
      ball(c.m('lens'), stand(p.clone().addScaledVector(a.n, 0.0165 * hs), a.n, [R * 0.9 * hs, 0.0035 * hs, R * 0.9 * hs], Y), hd, { rows: 5, cols: 14 });
      const inner = onHead(c, tk, FRONT - sgn * 0.13, 0);
      rims.push(inner.p.clone().addScaledVector(inner.n, over(FRONT, tk) + 0.014 * hs));
    }
    const mid = onHead(c, tk, FRONT, 0);
    sweep(c.m('main'), [rims[0], mid.p.clone().addScaledVector(mid.n, over(FRONT, tk) + 0.017 * hs), rims[1]], 0.0035 * hs, hd, { cols: 6 });
  },
});
