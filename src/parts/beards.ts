import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { DEG, hash, lerp, smoothstep } from '../core/math';
import { curve } from '../anim/pose';
import { ChannelDef, Ctx, registerPart } from './types';
import { fromFront, strand, T, groomed, guide } from './hair';
import { topLayer } from './util';

export const FRONT = 90 * DEG;
export const BEARD: Record<string, ChannelDef> = { main: { label: 'Hair', color: '@hair', kind: 'hair' } };
export const _p = new Vector3();
export const _n = new Vector3();

/** Two lobes under the nose. `droop` pulls the ends down, `size` thickens it, `curl` flicks the tips up. */
export function moustache(c: Ctx, size = 1, droop = 1, width = 21, curl = 0): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const pts: Vector3[] = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    const au = Math.abs(u);
    // on the upper lip (the styles are drawn in reference head t: see hair.ts)
    const t = T(c, 0.27 - 0.04 * droop * au * au + curl * 0.07 * smoothstep(0.7, 1, au));
    head.surf(t, FRONT + u * width * DEG, _p, _n);
    pts.push(_p.clone().addScaledVector(_n, (0.0035 + 0.0015 * size) * hs));
  }
  sweep(
    c.m('main'),
    pts,
    (f) => {
      const au = Math.abs(f * 2 - 1);
      // two fat lobes that run out to points
      const w = (0.6 + 0.4 * smoothstep(0, 0.3, au)) * (1 - 0.86 * smoothstep(0.4, 1, au));
      return [0.0046 * hs * size * w, 0.0082 * hs * size * w];
    },
    c.rigid('Head'),
    { caps: true, cols: 8, up: new Vector3(0, 0, 1) },
  );
}

/**
 * Beard hugging the jaw. `top` is the upper edge (head t) by degrees from the
 * front; it thins out to nothing at its edges so it blends into the cheeks.
 */
export function jawBeard(c: Ctx, top: (a: number) => number, thick: number, reach = 98, chin = 0.012): void {
  const hs = c.d.hs;
  c.loft('main', 'head', {
    from: 0,
    to: (th) => T(c, top(fromFront(th))),
    theta: [FRONT - reach * DEG, FRONT + reach * DEG],
    rows: 10,
    cols: 44,
    offset: (k, th) => {
      const a = fromFront(th);
      const edge = (1 - smoothstep(0.62, 1, k)) * (1 - smoothstep(reach - 22, reach, a));
      // the chin and the mound round the mouth stand proud of the head's own surface
      const relief = 0.0045 * (1 - smoothstep(18, 50, a));
      return (0.0015 + relief + (thick + chin * (1 - smoothstep(0, 55, a)) * (1 - k)) * edge) * hs;
    },
  });
}

export const tuftW = (f: number): number => (0.5 + 0.5 * smoothstep(0, 0.3, f)) * Math.pow(Math.max(0, 1 - Math.pow(f, 2.2)), 0.85);

/** Head t (real) of the edge of the jaw at an angle: below it the head turns under. */
export function jawT(c: Ctx, th: number): number {
  for (let t = 0.01; t < 0.3; t += 0.01) {
    c.t.head.surf(t, th, _p, _n);
    if (_n.y > -0.45) return t;
  }
  return 0.3;
}

export interface Tuft {
  /** Root and tip: angle round the head and real head t. */
  th0: number;
  t0: number;
  th1: number;
  t1: number;
  /** Half-width, half-height and distance from the skin (head units). */
  w: number;
  h: number;
  lift: number;
  /** Past its tip the tuft hangs down this far and juts forward this far. */
  hang?: number;
  fwd?: number;
}

/** One chunky tuft of beard: lies on the face from its root and ends in a point. */
export function tuft(c: Ctx, o: Tuft): void {
  const hs = c.d.hs;
  const C: Vector3[] = [];
  const N: Vector3[] = [];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    c.t.head.surf(lerp(o.t0, o.t1, f), lerp(o.th0, o.th1, f), _p, _n);
    const p = _p.clone().addScaledVector(_n, o.lift * hs * (0.2 + 0.8 * smoothstep(0, 0.4, f)));
    p.y -= (o.hang ?? 0) * hs * f * f;
    p.z += (o.fwd ?? 0) * hs * f * f;
    C.push(p);
    N.push(_n.clone());
  }
  if (guide({ C, N, w: o.w * hs, h: C.map((_, i) => o.h * hs * tuftW(i / n)), tuft: 0.3, cut: 0.5, skin: () => c.rigid('Head') })) return;
  strand(c.m('main'), C, N, (f) => o.w * hs * tuftW(f), (f) => o.h * hs * tuftW(f), c.rigid('Head'));
}

/**
 * Break a jaw beard into tufts: a row down the cheeks and a fringe along the
 * jaw whose points hang clear of it. `len` is how far they hang at the chin.
 */
export function jawTufts(c: Ctx, top: (a: number) => number, thick: number, reach: number, len: number, chin = 0.012): void {
  let seed = 3;
  for (const [count, row] of [[9, 0], [12, 1]] as const) {
    for (let i = 0; i < count; i++) {
      const sa = lerp(-reach + 10, reach - 10, (i + 0.5) / count) + 5 * (hash(seed++) - 0.5);
      const a = Math.abs(sa);
      const th = FRONT + sa * DEG;
      const tTop = T(c, top(a));
      const tJaw = jawT(c, th);
      const mid = 1 - smoothstep(0, 55, a);
      const r = hash(seed++);
      const lift = thick + 0.004 + chin * mid * 0.8;
      if (row === 0) {
        // cheeks; the mouth is left clear
        if (a < 26 || tTop - tJaw < 0.06) continue;
        tuft(c, { th0: th, t0: lerp(tJaw, tTop, 0.86), th1: th + Math.sign(sa) * -0.08, t1: lerp(tJaw, tTop, 0.3), w: 0.017, h: 0.006, lift: lift * 0.8 });
      } else {
        tuft(c, {
          th0: th,
          t0: lerp(tJaw, tTop, a < 26 ? 0.75 : 0.5),
          th1: th * 0.92 + FRONT * 0.08,
          t1: Math.max(0.012, tJaw - 0.012),
          w: 0.018 + 0.004 * mid,
          h: 0.0075,
          lift,
          hang: len * (0.55 + 0.45 * mid) * (0.8 + 0.4 * r),
          fwd: 0.004 * mid,
        });
      }
    }
  }
}

export const FULL_TOP = curve([[0, 0.152], [14, 0.156], [22, 0.18], [30, 0.232], [42, 0.285], [58, 0.345], [78, 0.43], [98, 0.44]]);

registerPart({
  id: 'moustache',
  slot: 'beard',
  label: 'Moustache',
  channels: BEARD,
  build: (c) => moustache(c, 1.15, 1, 22),
});

registerPart({
  id: 'goatee',
  slot: 'beard',
  label: 'Goatee',
  tags: ['jaw'],
  channels: BEARD,
  build: (c) => groomed(c, () => {
    const hs = c.d.hs;
    moustache(c, 0.95, 1.5, 20);
    jawBeard(c, (a) => 0.16 - 0.1 * smoothstep(8, 34, a), 0.01, 36, 0.01);
    // the tuft: a few locks drawn to a point under the chin (they end at the edge of the jaw and hang from there: taken
    // on under it to the throat they are a spike down to the collar)
    for (const [sa, len, w] of [[0, 0.025, 0.017], [-9, 0.017, 0.013], [9, 0.018, 0.013]] as const) {
      const th = FRONT + sa * DEG, th1 = FRONT + sa * 0.5 * DEG;
      tuft(c, { th0: th, t0: T(c, 0.13), th1, t1: Math.max(0.012, jawT(c, th1) - 0.012), w, h: w * 0.75, lift: 0.011, hang: len, fwd: 0.006 });
    }
  }),
});

registerPart({
  id: 'full',
  slot: 'beard',
  label: 'Full beard',
  tags: ['jaw', 'wide'],
  channels: BEARD,
  build: (c) => groomed(c, () => {
    moustache(c, 1.1, 1.2, 22);
    jawBeard(c, FULL_TOP, 0.012);
    jawTufts(c, FULL_TOP, 0.012, 98, 0.022);
  }),
});

export const _skin = new Float32Array(BONE_COUNT);

registerPart({
  id: 'long',
  slot: 'beard',
  label: 'Long beard',
  tags: ['jaw', 'wide', 'long'],
  channels: BEARD,
  build: (c) => groomed(c, () => {
    const d = c.d;
    const hs = d.hs;
    const torso = c.t.torso;
    moustache(c, 1.2, 1.8, 23);
    jawBeard(c, FULL_TOP, 0.015, 98, 0.018);
    jawTufts(c, FULL_TOP, 0.015, 98, 0.03, 0.018);
    // the long part rests on the chest, in front of whatever is worn there
    const chin = d.chinY;
    const ys = [0.035, -0.01, -0.06, -0.12, -0.18, -0.235].map((v) => chin + v * hs);
    // it starts on the front of the chin and falls from there
    c.t.head.surf(c.t.head.tOf(ys[0]), FRONT, _p, _n);
    const chinZ = _p.z;
    let z = chinZ - 0.012 * hs;
    const pts = ys.map((y, i) => {
      if (i > 0) {
        const tt = torso.tOf(y);
        const front = tt < torso.m('neckBase') ? torso.pos(tt, FRONT, _p).z + topLayer(c) + [0, 0.02, 0.03, 0.03, 0.026, 0.02][i] * hs : 0;
        z = Math.max(chinZ - [0.012, 0.004, 0.006, 0.014, 0.026, 0.04][i] * hs, front);
      }
      return new Vector3(0, y, z);
    });
    const skinAt = (p: Vector3) => {
      const hd = smoothstep(d.neckY - 0.01, chin + 0.01, p.y);
      _skin.fill(0);
      _skin[BONE_INDEX.Head] = 0.35 + 0.65 * hd;
      _skin[BONE_INDEX.Chest] = 0.65 * (1 - hd);
      return _skin as Skin;
    };
    // the body of it, then thick locks over it that end in points at different lengths
    sweep(
      c.m('main'),
      pts.slice(0, 5),
      (f) => {
        const w = Math.sin(Math.PI * Math.pow(lerp(0.12, 1, f), 0.8));
        return [(0.01 + 0.02 * w) * hs, (0.012 + 0.046 * w) * hs];
      },
      skinAt,
      { caps: true, cols: 10, up: new Vector3(0, 0, 1) },
    );
    const fwd = new Vector3(0, 0, 1);
    const n = pts.length;
    for (const [u, len, wide] of [[0, 1, 1.15], [-0.42, 0.86, 1], [0.42, 0.82, 1], [-0.8, 0.64, 0.85], [0.8, 0.68, 0.85]] as const) {
      const C: Vector3[] = [];
      for (let j = 0; j < 9; j++) {
        const f = j / 8;
        const g = f * len * (n - 1);
        const j0 = Math.min(Math.floor(g), n - 2);
        const p = pts[j0].clone().lerp(pts[j0 + 1], g - j0);
        const w = Math.sin(Math.PI * Math.pow(lerp(0.1, 0.96, f), 0.8));
        p.x += u * (0.012 + 0.05 * w) * hs;
        p.z += (0.012 + 0.014 * w - 0.014 * Math.abs(u)) * hs;
        C.push(p);
      }
      if (guide({ C, N: C.map(() => fwd), w: 0.024 * wide * hs, h: C.map((_, j) => 0.012 * hs * tuftW(j / 8)), tuft: 0.2, cut: 0.5, hangs: true, skin: (p) => skinAt(p) })) continue;
      strand(c.m('main'), C, C.map(() => fwd), (f) => 0.024 * wide * hs * tuftW(f * 0.9 + 0.1 * f * f), (f) => 0.012 * hs * tuftW(f), skinAt, 0.6);
    }
  }),
});

registerPart({
  id: 'chops',
  slot: 'beard',
  label: 'Mutton chops',
  tags: ['jaw', 'wide'],
  channels: BEARD,
  build: (c) => groomed(c, () => {
    const hs = c.d.hs;
    moustache(c, 1.1, 1.3, 26);
    const lo = curve([[24, 0.2], [44, 0.1], [60, 0.07], [96, 0.12]]);
    const hi = curve([[24, 0.27], [44, 0.33], [70, 0.42], [96, 0.46]]);
    for (const sgn of [1, -1]) {
      c.loft('main', 'head', {
        from: (th) => T(c, lo(fromFront(th))),
        to: (th) => T(c, hi(fromFront(th))),
        theta: sgn > 0 ? [FRONT - 96 * DEG, FRONT - 24 * DEG] : [FRONT + 24 * DEG, FRONT + 96 * DEG],
        rows: 7,
        cols: 12,
        offset: (k, th) => {
          const a = fromFront(th);
          const edge = Math.sin(Math.PI * k) ** 0.6 * smoothstep(24, 36, a) * (1 - smoothstep(84, 96, a));
          return (0.003 + 0.012 * edge) * hs;
        },
      });
      // tufts along the jaw, swept forward to a point
      for (let i = 0; i < 5; i++) {
        const a = lerp(34, 88, i / 4);
        const th = FRONT - sgn * a * DEG;
        const tLo = T(c, lo(a));
        const tHi = T(c, hi(a));
        tuft(c, { th0: th, t0: lerp(tLo, tHi, 0.8), th1: th + sgn * 0.16, t1: tLo - 0.025, w: 0.017, h: 0.007, lift: 0.014, hang: 0.008, fwd: 0.003 });
      }
    }
  }),
});
