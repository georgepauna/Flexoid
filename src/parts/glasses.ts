import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, lathe } from '../core/prims';
import { faceInfo } from '../body/body';
import { curve } from '../anim/pose';
import { Ctx, registerPart } from './types';
import { topLayer } from './util';
import { browEnd, fromFront, hairOffsetAt, hangSkin, noseAt, overHair, stand } from './hair';
import { filed } from './worlds';

export const FRONT = 90 * DEG;
export const Y = new Vector3(0, 1, 0);
export const _p = new Vector3();
export const _n = new Vector3();

/** Outline of a lens: distance from its centre (in half-widths) by angle; 0° = temple side, 90° = up. */
export type Shape = (phi: number) => number;

export const superellipse = (w: number, h: number, n: number): Shape => (phi) => Math.pow(Math.pow(Math.abs(Math.cos(phi)) / w, n) + Math.pow(Math.abs(Math.sin(phi)) / h, n), -1 / n);

export const ROUND: Shape = () => 0.9;
/** Rounded rectangle, a touch taller at the temple side. */
export const SQUARE: Shape = (phi) => superellipse(1, 0.7, 4.5)(phi) * (1 + 0.04 * Math.cos(phi - 50 * DEG));
/** Trapezoid with a raised outer corner. */
export const WAYFARER: Shape = (phi) => superellipse(1.02, 0.8, 3.6)(phi) * (1 + 0.1 * Math.cos(phi - 38 * DEG) - 0.05 * Math.cos(phi + 120 * DEG));
/** Teardrop, sagging towards the cheek. */
export const AVIATOR: Shape = (phi) => superellipse(1.04, 0.86, 2.5)(phi) * (1 + 0.2 * Math.max(0, Math.cos(phi + 68 * DEG)) ** 2);

/** Everything needed to hang something in front of the eyes, measured from the face. */
export interface Fit {
  hs: number;
  /** Half-width of a normal lens (m). */
  W: number;
  /** Top of the ear, where a temple arm rests (left side; mirror x). */
  ear: Vector3;
  /** Point in a lens's own plane: u towards the temple, v up, d forward (m). */
  P: (sgn: number, u: number, v: number, d?: number) => Vector3;
  /** Lens-plane basis for lathes: +Y is forward. Radii come out along u/v. */
  M: (sgn: number, u?: number, v?: number, d?: number) => Matrix4;
  /** Forward normal of a lens. */
  N: (sgn: number) => Vector3;
}

/** Head-tube angle (left side) at which the surface at t sits at sideways distance x. */
export function thetaAtX(c: Ctx, t: number, x: number): number {
  let lo = 0;
  let hi = FRONT;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    c.t.head.surf(t, mid, _p, _n);
    if (_p.x > x) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Head t of the top of the ear: straps and cords pass above it. */
export const earTopT = (c: Ctx): number => c.t.head.m('ears') + 0.135 * c.rig.params.earSize;

/** z of the face's centre line at height y: the head's own surface plus the nose. */
export function midZ(c: Ctx, y: number, x = 0): number {
  c.t.head.surf(c.t.head.tOf(y), FRONT, _p, _n);
  return _p.z + noseAt(c, y, x);
}

export function fit(c: Ctx, o: { wrap?: number; tilt?: number; out?: number; seat?: boolean } = {}): Fit {
  const f = faceInfo(c);
  const head = c.t.head;
  // life-size scale: sizes below are real metres on an average head
  const hs = c.d.hh / 0.235;
  const ex = f.eyeL.x;
  const cx = ex * 1.07;
  const W = Math.min(Math.max(0.74 * ex, 1.15 * f.eyeR0), cx - 0.0085 * hs);
  // (a lens is centred a little under the pupil, as glasses are worn)
  const cy = f.eyeL.y - 0.0025 * hs;
  const wrap = (o.wrap ?? 6) * DEG;
  const tilt = (o.tilt ?? 7) * DEG;
  // the lens plane: a lash's length in front of the cornea, clear of the brow
  // ridge above and the cheek below (the lens leans in at the bottom)
  let z = f.eyeL.z + (o.seat ? 0.008 : 0.012) * hs;
  if (!o.seat) {
    const lean = Math.sin(tilt) * 0.9 * W;
    head.surf(head.m('brow'), thetaAtX(c, head.m('brow'), ex), _p, _n);
    z = Math.max(z, _p.z + 0.0085 * hs - lean);
    const tc = head.tOf(cy - 0.9 * W);
    head.surf(tc, thetaAtX(c, tc, cx), _p, _n);
    z = Math.max(z, _p.z + 0.005 * hs + lean);
  }
  z += (o.out ?? 0) * hs;
  const basis = (sgn: number) => {
    const r = new Vector3(sgn * Math.cos(wrap), 0, -Math.sin(wrap));
    const u0 = new Vector3(0, Math.cos(tilt), Math.sin(tilt));
    const n = new Vector3().crossVectors(r, u0).multiplyScalar(sgn).normalize();
    const u = new Vector3().crossVectors(n, r).multiplyScalar(sgn).normalize();
    return { r, u, n };
  };
  const B = { 1: basis(1), [-1]: basis(-1) } as Record<number, ReturnType<typeof basis>>;
  const at = (sgn: number, u: number, v: number, d = 0) => {
    const b = B[sgn];
    return new Vector3(sgn * cx, cy, z).addScaledVector(b.r, u).addScaledVector(b.u, v).addScaledVector(b.n, d);
  };
  // the face reports where a temple arm rests: over the top of the ear, at its front
  const ear = f.earL.clone().add(new Vector3(0.0012 * hs, 0.0008 * hs, 0));
  return {
    hs,
    W,
    ear,
    P: at,
    N: (sgn) => B[sgn].n.clone(),
    M: (sgn, u = 0, v = 0, d = 0) => {
      const b = B[sgn];
      return new Matrix4().makeBasis(b.r, b.n, b.u.clone().multiplyScalar(-sgn)).setPosition(at(sgn, u, v, d));
    },
  };
}

/** Keep a point at least `clear` outside the head's own surface. */
export function clearHead(c: Ctx, p: Vector3, clear: number): Vector3 {
  const head = c.t.head;
  const cz = c.d.headZ;
  const t = head.tOf(p.y);
  let theta = Math.atan2(p.z - cz, p.x);
  for (let i = 0; i < 3; i++) {
    head.surf(t, theta, _p, _n);
    theta += Math.atan2(p.z - cz, p.x) - Math.atan2(_p.z - cz, _p.x);
  }
  const rs = Math.hypot(_p.x, _p.z - cz) + browEnd(c, t, theta) + clear;
  const rp = Math.hypot(p.x, p.z - cz);
  if (rp < rs) {
    p.x *= rs / rp;
    p.z = cz + ((p.z - cz) * rs) / rp;
  }
  return p;
}

/** Shape angle seen by a lathe at angle a (lathes turn the other way on the right lens). */
export const phiOf = (sgn: number, a: number): number => -sgn * a;

/** A lens: a thin, slightly domed disc cut to the shape. */
export function lens(c: Ctx, f: Fit, sgn: number, shape: Shape, channel = 'lens', scale = 1, d = 0): void {
  const e = 0.0007 * f.hs;
  const W = f.W * scale;
  lathe(c.m(channel), [[0, -e], [0.6, -e * 0.8], [1, 0], [0.6, e * 1.4], [0, e * 1.8]], f.M(sgn, 0, 0, d), c.rigid('Head'), {
    cols: 24,
    warp: (p, a) => {
      const k = shape(phiOf(sgn, a)) * W;
      p.x *= k;
      p.z *= k;
    },
  });
}

export function rimPath(f: Fit, sgn: number, shape: Shape, grow: number, n = 32, d = 0): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const phi = (i / n) * TAU;
    const r = shape(phi) * f.W + grow;
    pts.push(f.P(sgn, Math.cos(phi) * r, Math.sin(phi) * r, d));
  }
  return pts;
}

/** Point on the rim's centre line at shape angle phi (degrees). */
export const rimAt = (f: Fit, sgn: number, shape: Shape, grow: number, deg: number, d = 0): Vector3 => {
  const phi = deg * DEG;
  const r = shape(phi) * f.W + grow;
  return f.P(sgn, Math.cos(phi) * r, Math.sin(phi) * r, d);
};

export interface TempleOpts {
  /** Cross-section [height, thickness] at the hinge and at the ear (m). */
  r0: [number, number];
  r1: [number, number];
  /** Thicker tip sleeve from this fraction on (wire frames). */
  tip?: number;
  channel?: string;
  tipChannel?: string;
}

/** A temple arm from a hinge point back over the ear, hooked down behind it. */
export function temple(c: Ctx, f: Fit, sgn: number, hinge: Vector3, o: TempleOpts): void {
  const hs = f.hs;
  const hd = c.rigid('Head');
  const es = c.rig.params.earSize;
  const ear = new Vector3(sgn * f.ear.x, f.ear.y, f.ear.z);
  const pts: Vector3[] = [];
  const n = 6;
  for (let i = 0; i <= n; i++) pts.push(clearHead(c, hinge.clone().lerp(ear, i / n), 0.0022 * hs));
  // the hook: down behind the ear, hugging the head
  const hook: [number, number][] = [[-0.004, -0.009], [-0.013, -0.015], [-0.026, -0.018]];
  for (const [dy, dz] of hook) pts.push(clearHead(c, new Vector3(ear.x - sgn * 0.002 * hs, ear.y + dy * es * hs, ear.z + dz * es * hs), 0.0018 * hs));
  const bend = n / (pts.length - 1);
  const rad = (fr: number): [number, number] => {
    const k = clamp(fr / bend, 0, 1);
    return [lerp(o.r0[0], o.r1[0], k), lerp(o.r0[1], o.r1[1], k)];
  };
  if (o.tip === undefined) {
    sweep(c.m(o.channel ?? 'main'), pts, rad, hd, { caps: true, cols: 6, up: Y });
    return;
  }
  // wire arm with a plastic sleeve over the ear
  const cut = Math.round(o.tip * (pts.length - 1));
  sweep(c.m(o.channel ?? 'main'), pts.slice(0, cut + 1), rad, hd, { caps: true, cols: 6, up: Y });
  sweep(c.m(o.tipChannel ?? 'tips'), pts.slice(cut), (fr) => [o.r1[0] * (1.9 - 0.5 * fr), o.r1[1] * 1.7], hd, { caps: true, cols: 6, up: Y });
}

/** Nose pads on wire arms: they rest on the flanks of the nose, just below the bridge. */
export function pads(c: Ctx, f: Fit, shape: Shape, grow: number, channel = 'pads'): void {
  const hs = f.hs;
  const hd = c.rigid('Head');
  const y = f.P(1, 0, -0.3 * f.W).y;
  const x = Math.min(0.0085 * hs, f.P(1, -shape(Math.PI) * f.W, 0).x - 0.0015 * hs);
  for (const sgn of [1, -1]) {
    const a = rimAt(f, sgn, shape, grow, 205);
    const pad = new Vector3(sgn * x, y, Math.min(midZ(c, y, x) + 0.0014 * hs, a.z - 0.002 * hs));
    sweep(c.m('main'), [a, a.clone().lerp(pad, 0.5).add(new Vector3(0, -0.0025 * hs, 0)), pad], 0.0005 * hs, hd, { cols: 4 });
    ball(c.m(channel), stand(pad, new Vector3(-sgn * 0.8, 0, 0.6), [0.0024 * hs, 0.001 * hs, 0.0048 * hs], Y), hd, { rows: 4, cols: 8 });
  }
}

/** Thin metal frame: wire rims, bridge(s), pads, wire temples with sleeves. */
export function wireFrame(c: Ctx, shape: Shape, o: { wire?: number; hingeAt?: number; doubleBridge?: boolean; lensScale?: number } = {}): Fit {
  const f = fit(c);
  const hs = f.hs;
  const hd = c.rigid('Head');
  const w = (o.wire ?? 0.00075) * hs;
  for (const sgn of [1, -1]) {
    lens(c, f, sgn, shape, 'lens', o.lensScale ?? 1);
    sweep(c.m('main'), rimPath(f, sgn, shape, w * 0.6), () => [w * 1.25, w], hd, { closed: true, cols: 6, up: f.N(sgn) });
    // end piece and hinge barrel
    const hingeAt = o.hingeAt ?? 22;
    const a = rimAt(f, sgn, shape, w, hingeAt);
    const h = a.clone().add(new Vector3(sgn * 0.0055 * hs, 0, -0.005 * hs));
    sweep(c.m('main'), [a, a.clone().add(new Vector3(sgn * 0.004 * hs, 0, -0.0005 * hs)), h], () => [w * 1.5, w], hd, { cols: 4, up: Y });
    box(c.m('main'), new Matrix4().makeTranslation(h.x, h.y, h.z - 0.001 * hs), [0.0022 * hs, 0.0042 * hs, 0.003 * hs], hd);
    temple(c, f, sgn, h.clone().add(new Vector3(0, 0, -0.0025 * hs)), { r0: [w * 1.3, w * 0.8], r1: [w, w * 0.8], tip: 0.6 });
  }
  // bridge
  const bridge = (deg: number, lift: number, bow: number, r: number) => {
    const a = rimAt(f, 1, shape, w, deg);
    const b = rimAt(f, -1, shape, w, deg);
    const mid = a.clone().lerp(b, 0.5).add(new Vector3(0, lift * hs, bow * hs));
    mid.z = Math.max(mid.z, midZ(c, mid.y) + r + 0.0006 * hs);
    const q = (p: Vector3) => {
      const m = p.clone().lerp(mid, 0.55).add(new Vector3(0, lift * 0.35 * hs, 0));
      m.z = Math.max(m.z + bow * 0.3 * hs, midZ(c, m.y, m.x) + r + 0.0006 * hs);
      return m;
    };
    sweep(c.m('main'), [a, q(a), mid, q(b), b], r, hd, { cols: 5 });
  };
  if (o.doubleBridge) {
    bridge(118, -0.001, 0.001, w);
    bridge(158, 0.0005, 0.0015, w);
  } else bridge(150, 0.003, 0.0015, w * 1.1);
  pads(c, f, shape, w);
  return f;
}

/** Thick acetate frame: moulded front, keyhole bridge, wide temples, pinned hinges. */
export function acetateFrame(c: Ctx, shape: Shape, o: { depth?: number; width?: number } = {}): Fit {
  const f = fit(c, { wrap: 5 });
  const hs = f.hs;
  const hd = c.rigid('Head');
  const depth = (o.depth ?? 0.0016) * hs;
  const wide = (o.width ?? 0.0018) * hs;
  for (const sgn of [1, -1]) {
    lens(c, f, sgn, shape);
    sweep(c.m('main'), rimPath(f, sgn, shape, wide * 0.8, 36), (fr) => {
      // heavier along the brow
      const up = Math.max(0, Math.sin(fr * TAU));
      return [depth, wide * (1 + 0.45 * up)];
    }, hd, { closed: true, cols: 8, up: f.N(sgn) });
    // the corner lug the temple hinges on, with two pins showing on the front
    const a = rimAt(f, sgn, shape, wide * 1.2, 30);
    const h = a.clone().add(new Vector3(sgn * 0.0075 * hs, 0.0005 * hs, -0.002 * hs));
    sweep(c.m('main'), [a.clone().add(new Vector3(-sgn * 0.003 * hs, 0, 0)), a, h], () => [0.0042 * hs, depth], hd, { caps: true, cols: 6, up: Y });
    for (const dy of [0.0016, -0.0016]) {
      ball(c.m('hinge'), stand(h.clone().add(new Vector3(-sgn * 0.003 * hs, dy * hs, depth * 0.95)), new Vector3(0, 0, 1), [0.0009 * hs, 0.0004 * hs, 0.0009 * hs]), hd, { rows: 3, cols: 6 });
    }
    box(c.m('hinge'), new Matrix4().makeTranslation(h.x - sgn * 0.001 * hs, h.y, h.z - depth - 0.0012 * hs), [0.0026 * hs, 0.005 * hs, 0.0026 * hs], hd);
    temple(c, f, sgn, h.clone().add(new Vector3(0, 0, -depth - 0.001 * hs)), { r0: [0.0042 * hs, 0.0015 * hs], r1: [0.0026 * hs, 0.0015 * hs] });
  }
  // keyhole bridge
  const a = rimAt(f, 1, shape, wide, 150);
  const b = rimAt(f, -1, shape, wide, 150);
  const lo = (p: Vector3) => p.clone().add(new Vector3(0, -0.004 * hs, 0));
  const mid = a.clone().lerp(b, 0.5).add(new Vector3(0, 0.0015 * hs, 0.001 * hs));
  mid.z = Math.max(mid.z, midZ(c, mid.y - 0.003 * hs) + depth + 0.0005 * hs);
  const half = (p: Vector3) => {
    const m = p.clone().lerp(mid, 0.5).add(new Vector3(0, 0.0005 * hs, 0));
    m.z = Math.max(m.z, midZ(c, m.y - 0.003 * hs, m.x) + depth + 0.0005 * hs);
    return m;
  };
  sweep(c.m('main'), [lo(a), half(a), mid, half(b), lo(b)], (fr) => [depth, wide * (1.5 - 0.5 * Math.sin(Math.PI * fr))], hd, { cols: 8, up: new Vector3(0, 0, 1) });
  return f;
}

export const METAL = (color: string) => ({ label: 'Frame', color, kind: 'metal' as const });
export const CLEAR = { label: 'Lenses', color: '#cfe3ea', kind: 'glass' as const, opacity: 0.16 };
export const TIPS = { label: 'Temple tips', color: '#1c1c1f', kind: 'plastic' as const };
export const PADS = { label: 'Nose pads', color: '#d9d5cc', kind: 'rubber' as const };
export const HINGE = { label: 'Hinges', color: '#b9bcc2', kind: 'metal' as const };

registerPart({
  id: 'round',
  slot: 'glasses',
  ...filed('sail-modern'),
  label: 'Round glasses',
  channels: { main: METAL('#8c7440'), lens: CLEAR, tips: { ...TIPS, color: '#4a2f1c' }, pads: PADS },
  build(c) {
    wireFrame(c, ROUND, { wire: 0.0013 });
  },
});

registerPart({
  id: 'square',
  slot: 'glasses',
  ...filed('modern'),
  label: 'Square glasses',
  channels: { main: { label: 'Frame', color: '#1b1b1e', kind: 'plastic' }, lens: CLEAR, hinge: HINGE },
  build(c) {
    acetateFrame(c, SQUARE, { depth: 0.002, width: 0.0025 });
  },
});

registerPart({
  id: 'aviator',
  slot: 'glasses',
  ...filed('modern wasteland'),
  label: 'Aviators',
  channels: { main: METAL('#b9a05a'), lens: { label: 'Lenses', color: '#3b4a2c', kind: 'glass', opacity: 0.72 }, tips: TIPS, pads: PADS },
  build(c) {
    wireFrame(c, AVIATOR, { hingeAt: 40, doubleBridge: true, lensScale: 1, wire: 0.0012 });
  },
});

registerPart({
  id: 'shades',
  slot: 'glasses',
  ...filed('modern scifi'),
  label: 'Sunglasses',
  channels: { main: { label: 'Frame', color: '#111113', kind: 'plastic' }, lens: { label: 'Lenses', color: '#0c0f12', kind: 'glass', opacity: 0.93 }, hinge: HINGE },
  build(c) {
    acetateFrame(c, WAYFARER, { depth: 0.0022, width: 0.0028 });
  },
});

registerPart({
  id: 'visor',
  slot: 'glasses',
  ...filed('modern scifi'),
  label: 'Sport visor',
  channels: {
    main: { label: 'Frame', color: '#17181b', kind: 'plastic' },
    lens: { label: 'Shield', color: '#35506b', kind: 'glass', opacity: 0.8 },
    pads: { label: 'Nose piece & tips', color: '#c8342c', kind: 'rubber' },
  },
  build(c) {
    const f = fit(c);
    const hs = f.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const te = head.m('eyes');
    // a one-piece shield wrapped round the face; how far it stands off comes from the lens fit
    const span = 70;
    head.surf(te, FRONT, _p, _n);
    const front = Math.max(f.P(1, -f.P(1, 0, 0).x, 0).z - _p.z, noseAt(c, head.sOf(te - 0.02)) + 0.004 * hs);
    const off = (theta: number) => lerp(0.004 * hs, front, Math.cos((Math.min(fromFront(theta), span) / span) * 90 * DEG) ** 0.8);
    const top = te + 0.085;
    const low = (theta: number) => {
      const a = fromFront(theta);
      // cut up over the nose, swept up towards the temples
      return te - 0.095 + 0.075 * Math.exp(-((a / 10) ** 2)) + 0.1 * smoothstep(30, span, a) ** 1.6;
    };
    c.loft('lens', 'head', { from: low, to: top, steps: 6, cols: 44, theta: [FRONT - span * DEG, FRONT + span * DEG], offset: (_k, th) => off(th) });
    // brow bar along the top edge, nose piece in the notch
    const bar: Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const th = FRONT + lerp(-span, span, i / 28) * DEG;
      head.surf(top, th, _p, _n);
      bar.push(_p.clone().addScaledVector(_n, off(th) + 0.0005 * hs));
    }
    sweep(c.m('main'), bar, (fr) => [0.0022 * hs, 0.0048 * hs * (0.75 + 0.5 * Math.sin(Math.PI * fr))], hd, { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
    const notch: Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const th = FRONT + lerp(-13, 13, i / 8) * DEG;
      head.surf(low(th), th, _p, _n);
      notch.push(_p.clone().addScaledVector(_n, off(th) - 0.0015 * hs));
    }
    sweep(c.m('pads'), notch, () => [0.004 * hs, 0.002 * hs], hd, { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * (span - 3) * DEG;
      head.surf(top - 0.02, th, _p, _n);
      const h = _p.clone().addScaledVector(_n, off(th) + 0.001 * hs);
      temple(c, f, sgn, h, { r0: [0.0065 * hs, 0.0018 * hs], r1: [0.003 * hs, 0.0018 * hs], tip: 0.55, tipChannel: 'pads' });
    }
  },
});

registerPart({
  id: 'monocle',
  slot: 'glasses',
  ...filed('steam machine europe'),
  label: 'Monocle',
  channels: { main: METAL('#b9a05a'), lens: CLEAR, cord: { label: 'Cord', color: '#15151a', kind: 'cloth' } },
  build(c) {
    const f = fit(c, { wrap: 9, tilt: 4, seat: true });
    const hs = f.hs;
    const hd = c.rigid('Head');
    const sgn = -1;
    const shape: Shape = () => 0.86;
    const w = 0.0013 * hs;
    lens(c, f, sgn, shape);
    sweep(c.m('main'), rimPath(f, sgn, shape, w * 0.6), () => [w * 1.5, w], hd, { closed: true, cols: 6, up: f.N(sgn) });
    // the gallery: a raised flange that grips under the brow and on the cheek
    for (const [d0, d1] of [[40, 140], [220, 320]]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 10; i++) pts.push(rimAt(f, sgn, shape, w * 0.4, lerp(d0, d1, i / 10), -0.0035 * hs));
      sweep(c.m('main'), pts, () => [0.0022 * hs, w * 0.6], hd, { caps: true, cols: 5, up: f.N(sgn) });
    }
    // loop and cord down to the chest
    const loop = rimAt(f, sgn, shape, w * 2 + 0.0022 * hs, -60);
    lathe(c.m('main'), [[1, -0.3], [1.3, 0], [1, 0.3], [0.7, 0]], stand(loop, f.N(sgn), [0.0022 * hs, 0.0022 * hs, 0.0022 * hs]), hd, { cols: 8 });
    const torso = c.t.torso;
    const tt = lerp(torso.m('neckBase'), torso.m('chest'), 0.55);
    torso.surf(tt, FRONT - 28 * DEG, _p, _n);
    const end = _p.clone().addScaledVector(_n, topLayer(c) + 0.003).setX(sgn * Math.abs(_p.x));
    const pts: Vector3[] = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const p = loop.clone().lerp(end, k);
      const sag = Math.sin(Math.PI * Math.pow(k, 0.75));
      p.y -= 0.035 * sag * hs * (1 - k);
      p.x += sgn * 0.02 * sag * hs;
      p.z += 0.012 * sag * hs;
      pts.push(p);
    }
    sweep(c.m('cord'), pts, 0.0009 * hs, (p) => hangSkin(c, p.y), { cols: 4 });
  },
});

registerPart({
  id: 'goggles',
  slot: 'glasses',
  ...filed('steam-modern scifi wasteland'),
  label: 'Goggles',
  channels: {
    main: { label: 'Frames', color: '#8c8f94', kind: 'metal' },
    lens: { label: 'Lenses', color: '#4a4332', kind: 'glass', opacity: 0.55 },
    pad: { label: 'Padding', color: '#3a2a20', kind: 'leather' },
    strap: { label: 'Strap', color: '#2a2a2e', kind: 'cloth' },
  },
  build(c) {
    const f = fit(c, { wrap: 14, tilt: 4, out: 0.003 });
    const hs = f.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const shape: Shape = (phi) => superellipse(0.98, 0.9, 2.6)(phi) * (1 + 0.05 * Math.cos(phi - 150 * DEG));
    const tube = (channel: string, sgn: number, prof: [number, number][]) =>
      lathe(c.m(channel), prof.map(([r, y]) => [r, y * hs] as [number, number]), f.M(sgn), hd, {
        cols: 24,
        warp: (p, a) => {
          const k = shape(phiOf(sgn, a)) * f.W;
          p.x *= k;
          p.z *= k;
        },
      });
    for (const sgn of [1, -1]) {
      lens(c, f, sgn, shape, 'lens', 0.97, 0.001 * hs);
      // threaded rim, cup body, and a padded edge against the face
      tube('main', sgn, [[1.1, -0.006], [1.1, 0.0005], [1.06, 0.003], [0.97, 0.003], [0.95, 0.001]]);
      tube('pad', sgn, [[1.02, -0.013], [1.2, -0.0125], [1.24, -0.009], [1.2, -0.0065], [1.1, -0.006]]);
      for (let i = 0; i < 6; i++) {
        const a = rimAt(f, sgn, shape, 0.1 * f.W, i * 60 + 30, -0.003 * hs);
        ball(c.m('main'), stand(a, new Vector3(Math.cos(i), 0.5, 1), [0.0012 * hs, 0.0012 * hs, 0.0012 * hs]), hd, { rows: 3, cols: 6 });
      }
    }
    // nose bridge: a short leather tab
    const a = rimAt(f, 1, shape, 0.16 * f.W, 180, -0.008 * hs);
    const b = rimAt(f, -1, shape, 0.16 * f.W, 180, -0.008 * hs);
    const tab = a.clone().lerp(b, 0.5).add(new Vector3(0, 0.0015 * hs, 0.002 * hs));
    tab.z = Math.max(tab.z, midZ(c, tab.y) + 0.0025 * hs);
    sweep(c.m('pad'), [a, tab, b], () => [0.0065 * hs, 0.0018 * hs], hd, { caps: true, cols: 6, up: Y });
    // strap: from the cups, up over the ears, round the back of the head, over any hair
    const te = head.m('eyes');
    const a0 = 52;
    const centre = curve([[a0, te + 0.012], [86, Math.max(te + 0.04, earTopT(c) + 0.05)], [130, earTopT(c) + 0.07], [180, earTopT(c) + 0.06]]);
    const half = 0.036;
    const off = (th: number, t: number) => Math.max(hairOffsetAt(c, t, th), 0) + 0.0018;
    c.loft('strap', 'head', {
      from: (th) => centre(fromFront(th)) - half,
      to: (th) => centre(fromFront(th)) + half,
      steps: 3,
      cols: 40,
      theta: [FRONT + a0 * DEG, FRONT + (360 - a0) * DEG],
      offset: (k, th, t) => off(th, t) + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))),
    });
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * a0 * DEG;
      const t = centre(a0);
      head.surf(t, th, _p, _n);
      const s = _p.clone().addScaledVector(_n, off(th, t) + 0.0006);
      const cup = rimAt(f, sgn, shape, 0.2 * f.W, 0, -0.009 * hs);
      sweep(c.m('strap'), [cup, cup.clone().lerp(s, 0.5), s, s.clone().add(new Vector3(0, 0, -0.004 * hs))], () => [half * 0.25 * hs * 0.96, 0.0012 * hs], hd, { cols: 6, up: Y });
      // slide buckle
      box(c.m('main'), new Matrix4().lookAt(new Vector3(), _n, Y).setPosition(cup.clone().lerp(s, 0.6).addScaledVector(_n, 0.0012 * hs)), [0.0045 * hs, half * 0.56 * hs, 0.0016 * hs], hd);
    }
  },
});

registerPart({
  id: 'eyepatch',
  slot: 'glasses',
  ...filed('medieval-machine wasteland'),
  label: 'Eyepatch',
  channels: { main: { label: 'Patch', color: '#17161a', kind: 'leather' }, strap: { label: 'Cord', color: '#17161a', kind: 'leather' } },
  build(c) {
    const info = faceInfo(c);
    const f = fit(c, { wrap: 13, tilt: 3 });
    const hs = f.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const sgn = -1;
    // seated on the brow and cheek: just clear of the eyeball, edge turned in towards the face
    const d = info.eyeL.z + 0.0045 * hs - f.P(sgn, 0, 0).z;
    const shape: Shape = (phi) => superellipse(0.98, 0.8, 2.4)(phi) * (1 + 0.16 * Math.max(0, -Math.sin(phi)) ** 2.5);
    lathe(c.m('main'), [[1.04, -0.011], [1.06, -0.004], [1.0, 0.0005], [0.8, 0.004], [0.45, 0.0065], [0, 0.0075]].map(([r, y]) => [r, y * hs] as [number, number]), f.M(sgn, 0, 0, d), hd, {
      cols: 24,
      warp: (p, a) => {
        const k = shape(phiOf(sgn, a)) * f.W;
        p.x *= k;
        p.z *= k;
      },
    });
    // the cord: a tilted loop, lowest at the patch, clearing the ear on that side
    const te = head.tOf(info.eyeL.y);
    const thP = Math.PI - thetaAtX(c, te, info.eyeL.x);
    const e0 = te + 0.05;
    const et = earTopT(c) + 0.025;
    const k = Math.cos(Math.PI - thP);
    const A = clamp((et - e0) / (1 - k), 0.1, 0.2);
    const line = (th: number) => e0 + A * (1 - Math.cos(th - thP));
    const w = 0.0055;
    c.loft('strap', 'head', {
      from: (th) => line(th) - w,
      to: (th) => line(th) + w,
      steps: 2,
      cols: 56,
      offset: (kk, th, t) => overHair(c, t, th) + 0.002 + 0.0008 * Math.sin(Math.PI * kk),
    });
  },
});
