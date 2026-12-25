import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { ball } from '../core/prims';
import { clamp, DEG, hash, lerp, smoothstep, hyp } from '../core/math';
import { BACK, comb, cover, CROP, curtain, drapedThick, fall, flatTop, fromFront, FRONT, gapOf, HAIR, HAIR_BAND, hairline, hairPart, hangLock, hangRing, hangSkin, hangW, knot, lieOn, limitAt, lock, LONG_GAP, near, offBack, onHead, parted, plait, puffs, Scalp, side, slicked, stand, strand, swept, T, tail, tailSkin, thinned, tiedScalp, tune, underHat, wornOver, _n, _p, _x, frizz } from './hair';
import { filed } from './worlds';
import type { Ctx } from './types';

// More hairstyles, on the scalps, locks and flows of hair.ts.

type At = [number, number];
const sideOf = (sgn: number, a: number) => FRONT - sgn * a * DEG;

/** A line round the head where long hair on top meets the clipped sides (design head t). */
const TOP = 0.7;
/** Clipped to the skin at the sides and behind, full above `TOP`. */
const shorn = (c: Ctx, over: number): Scalp => ({
  line: hairline(c, { front: 0.77, temple: 0.75, burn: 0.5, ear: 0.58, behind: 0.36, nape: 0.22 }),
  thick: (_th, t) => 0.0042 + over * smoothstep(TOP - 0.015, TOP + 0.05, t),
  inner: 0.85,
  fringe: 0.003,
  cols: 72,
});
/** Roots round the edge of the hair on top, from one temple over the back to the other. */
const rim = (c: Ctx, s: Scalp, n: number): At[] =>
  Array.from({ length: n }, (_, i): At => {
    const th = BACK + ((i + 0.5) / n) * Math.PI * 2;
    return [Math.max(T(c, TOP + 0.01), s.line(th) + 0.008), th];
  });
const many = (c: Ctx, n: number) => Math.max(6, Math.round((n * (thinned(c) ? 0.5 : 1)) / tune(c, 'locks')));

hairPart(
  'undercut',
  'Undercut',
  (c) => shorn(c, 0.017),
  (c, s) => {
    // the top combed straight back, its ends loose over the clipped back of the head
    const n = many(c, 26), from: At[] = [], to: At[] = [];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n - 0.5, a = u * 200;
      from.push([Math.max(T(c, TOP + 0.015), s.line(sideOf(1, a)) + 0.006), sideOf(1, a)]);
      to.push([T(c, 0.74 - 0.1 * (tune(c, 'length') - 1) + 0.03 * hash(i) * tune(c, 'mess')), BACK + u * 0.9 + 0.1 * (hash(i + 9) - 0.5) * tune(c, 'mess')]);
    }
    comb(c, s, from, to, 0.0075, { ends: true });
  },
  HAIR,
  undefined,
  { ...filed('machine modern scifi') },
);

hairPart(
  'sidepart',
  'Side parting',
  (c) => {
    const p = -side(c) * 34;
    return {
      line: hairline(c, { front: 0.77, temple: 0.735, burn: 0.47, ear: 0.58, behind: 0.34, nape: 0.21 }),
      thick: (th, t) => 0.009 + 0.012 * smoothstep(0.55, 0.85, t) * (1 - 0.65 * near(th, sideOf(1, p), 0.14) * smoothstep(0.74, 0.78, t) * smoothstep(0.97, 0.9, t)),
    };
  },
  (c, s) => {
    cover(c, s, CROP.slice(3), (o) => void (o.tip = 0.002));
    // combed off a parting at one side: the most of it over the top, the rest straight down
    const p = -side(c) * 34, sg = Math.sign(p) || -1, n = many(c, 15), long = tune(c, 'length') - 1;
    for (const dir of [-sg, sg]) {
      const from: At[] = [], to: At[] = [];
      const m = dir === sg ? Math.ceil(n * 0.6) : n;
      for (let i = 0; i < m; i++) {
        const u = (i + 0.3) / m, t = lerp(0.782, 0.985, Math.min(1, u * 1.35)), past = Math.max(0, u * 1.35 - 1) * 2.8;
        from.push([T(c, t), sideOf(1, p + dir * 2 + past * dir * 60)]);
        const a = dir === sg ? lerp(58, 168, u) : lerp(62, 172, u);
        to.push([T(c, lerp(0.66, 0.5, u) - 0.12 * long + 0.02 * hash(i + 3) * tune(c, 'mess')), sideOf(1, dir * a)]);
      }
      comb(c, s, from, to, 0.0062, { ends: true });
    }
  },
  HAIR,
  undefined,
  { ...filed('sail-scifi') },
);

hairPart(
  'flattop',
  'Flat top',
  (c) => {
    const head = c.t.head, hs = c.d.hs, P = new Vector3(), N = new Vector3();
    // how far out the head goes at its widest, all round: the sides stand plumb over that
    const out = (th: number) => (head.pos(T(c, 0.68), th, P), hyp(P.x, P.z - c.d.headZ));
    const Y = head.sOf(1) + (0.004 + 0.02 * tune(c, 'length')) * hs;
    return {
      line: hairline(c, { front: 0.77, temple: 0.755, burn: 0.52, ear: 0.58, behind: 0.38, nape: 0.25 }),
      // clipped level, as if a tray were laid on it; the sides go up to that plumb
      thick: (th, t) => {
        const wide = out(th) + 0.012 * hs;
        head.surf(t, th, P, N);
        const up = N.y > 0.02 ? (Y - P.y) / N.y : 1, flat = hyp(N.x, N.z), aside = flat > 0.02 ? (wide - hyp(P.x, P.z - c.d.headZ)) / flat : 1;
        return 0.0045 + clamp(Math.min(up, aside) / hs, 0, 0.08) * smoothstep(0.66, 0.76, t);
      },
      inner: 1,
      fringe: 0.002,
      rows: 26,
      cols: 72,
    };
  },
  undefined,
  HAIR,
  undefined,
  { ...filed('machine modern scifi') },
);

hairPart(
  'bowl',
  'Bowl cut',
  (c) => {
    const f = 0.13 * (tune(c, 'fringe') - 1), l = 0.16 * (tune(c, 'length') - 1);
    return {
      line: hairline(c, { front: 0.645 - f, temple: 0.62 - f, burn: 0.57 - l * 0.6, ear: 0.52 - l, behind: 0.48 - l, nape: 0.45 - l, overEars: true }),
      thick: (_th, t) => 0.017 + 0.006 * smoothstep(0.6, 0.45, t),
      fringe: 0.003,
    };
  },
  (c, s) => {
    // every lock straight down from the crown to one level
    const n = many(c, 38);
    for (let i = 0; i < n; i++) {
      const th = FRONT + ((i + 0.5) / n) * Math.PI * 2, odd = i % 2, w = (0.0135 * 38) / n;
      const end = s.line(th) - 0.012 - 0.018 * hash(i * 3) * tune(c, 'mess');
      lock(c, s, { t0: 0, th0: 0, t1: 0, th1: 0, w: 0, h: 0.0062, root: 0.6, tip: 0.003 + 0.003 * odd, segs: 7, way: (f) => [lerp(T(c, 0.975), end, f), th + 0.05 * (hash(i) - 0.5) * tune(c, 'mess') * f], wide: (f) => w * lerp(0.35, 1.12, smoothstep(0, 0.45, f)) * hangW(f, 14) });
    }
  },
  HAIR,
  undefined,
  { ...filed('ancient-sail modern') },
);

hairPart(
  'tousled',
  'Tousled',
  (c) => ({
    line: hairline(c, { front: 0.77, temple: 0.725, burn: 0.42, ear: 0.55, behind: 0.32, nape: 0.17, overEars: true }),
    // full all round, fullest where it goes over from the parting
    thick: (th, t) => 0.012 + 0.016 * smoothstep(0.45, 0.82, t) + 0.01 * near(th, FRONT - 0.6 * side(c), 1.5) * smoothstep(0.68, 0.84, t) * (1 - 0.6 * smoothstep(0.92, 1, t)),
    inner: 0.62,
  }),
  (c, s) => {
    const d = side(c), long = tune(c, 'length'), f = tune(c, 'fringe'), mess = tune(c, 'mess'), size = tune(c, 'locks');
    const many = (n: number) => Math.max(3, Math.round(n / size)), W = (w: number) => w * size;
    // behind and at the sides it lies in rings, every other end turned out
    cover(c, s, [{ t: 0.9, n: 11, len: 0.3, w: 0.024, h: 0.009 }, { t: 0.76, n: 13, len: 0.32, w: 0.022, h: 0.009, phase: 0.5 }, { t: 0.6, n: 13, len: 0.32, w: 0.02, h: 0.008 }, { t: 0.45, n: 12, len: 0.27, w: 0.0175, h: 0.007, phase: 0.5, over: 0.05 }], (o, a, sa, li, i) => {
      if (a < (li === 0 ? 96 : li === 1 ? 66 : 62)) return null;
      const out = hash(i * 3.3 + li) > 0.45 ? 1 : 0.35;
      // (they go back over the ears, and hang down behind)
      const back = (1 - smoothstep(100, 140, a)) * smoothstep(50, 70, a);
      o.th1 = o.th0 + Math.sign(sa) * 0.22 * back + 0.16 * mess * (hash(i * 5.1 + li) - 0.5);
      o.t1 -= 0.03 * (long - 1);
      o.tip = (li ? 0.011 + 0.01 * back : 0.006) * out * mess;
      o.drop = -0.008 * out * mess * (li > 1 ? 1 : 0.4);
      o.segs = 7;
      return o;
    });
    // the top: from a parting high on one side, over to the other and down over the brow in broad points that lift at their ends
    const n = many(8);
    for (let i = n - 1; i >= 0; i--) {
      const u = i / (n - 1), r = hash(i * 2.7 + 4);
      lock(c, s, { t0: lerp(0.9, 0.985, Math.sin(Math.PI * u)), th0: sideOf(1, lerp(30, -8, u) * d), t1: lerp(0.665, 0.5, u) + 0.06 * (r - 0.35) + (i % 2 ? 0.035 : -0.035) - 0.12 * (f - 1), th1: sideOf(1, lerp(-6, -104, Math.pow(u, 0.85)) * d), w: W(0.027), h: 0.0105, root: 0.75, bow: -0.2 * d, arch: 0.005, tip: (0.01 + 0.012 * r) * mess, drop: -0.006 * mess, segs: 9 });
    }
    // the short way down the other side of the parting
    const m = many(4);
    for (let i = m - 1; i >= 0; i--) {
      const u = i / (m - 1), r = hash(i * 4.1 + 9);
      lock(c, s, { t0: lerp(0.9, 0.97, u), th0: sideOf(1, lerp(34, 62, u) * d), t1: lerp(0.62, 0.5, u) + 0.03 * r - 0.1 * (f - 1), th1: sideOf(1, lerp(52, 100, u) * d), w: W(0.024), h: 0.0095, root: 0.75, bow: 0.12 * d, arch: 0.004, tip: (0.008 + 0.012 * r) * mess, drop: -0.006 * mess, segs: 8 });
    }
    // and what will not lie down: a few curved tufts about the crown, a lock before either ear
    // (each lies with the rest for half its length, leaves the head as the head turns away under it, and curls up)
    if (!flatTop(c)) for (const [a0, t0, a1, t1, w, up] of [[38, 0.965, 88, 0.95, 0.021, 0.2], [50, 0.945, 104, 0.9, 0.023, 0.26], [22, 0.93, 78, 0.87, 0.022, 0.15], [74, 0.9, 118, 0.78, 0.026, 0.2], [176, 0.97, -92, 0.93, 0.032, 0.3], [-150, 0.9, -112, 0.8, 0.028, 0.16], [140, 0.93, 168, 0.8, 0.03, 0.22], [-170, 0.88, -146, 0.74, 0.028, 0.2]] as const)
      lock(c, s, { t0, th0: sideOf(1, a0 * d), t1, th1: sideOf(1, (a0 - a1 > 180 ? a1 + 360 : a1) * d), w: W(w), h: 0.012, root: 0.6, fly: [lerp(0.52, 0.72, c.natural), up * Math.sqrt(mess) * (0.6 + 0.4 * long) * lerp(1, 0.5, c.natural)], segs: 11 });
    // the ends at the temples and behind the ears turn out
    if (!flatTop(c)) for (const [a0, t0, a1, t1] of [[-62, 0.72, -92, 0.5], [-92, 0.66, -122, 0.42], [96, 0.66, 124, 0.42], [-128, 0.6, -152, 0.34], [130, 0.6, 152, 0.34]] as const)
      lock(c, s, { t0, th0: sideOf(1, a0 * d), t1, th1: sideOf(1, a1 * d), w: W(0.023), h: 0.009, root: 0.6, fly: [0.62, 0.2 * mess], segs: 10 });
    for (const sgn of [1, -1]) lock(c, s, { t0: 0.62, th0: sideOf(sgn, 68), t1: 0.36 - 0.08 * (long - 1), th1: sideOf(sgn, 61), w: 0.012, h: 0.005, tip: 0.004 });
  },
  HAIR,
  undefined,
  { about: 'Medium-length hair with a mind of its own: parted high on one side and swept over the brow in broad loose locks, over the tops of the ears, with a few tufts standing up at the crown.' },
);

hairPart(
  'pixie',
  'Pixie cut',
  (c) => ({
    line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.44, ear: 0.57, behind: 0.32, nape: 0.18 }),
    thick: (_th, t) => 0.01 + 0.011 * smoothstep(0.5, 0.85, t),
  }),
  (c, s) => {
    cover(c, s, CROP, (o, a, _sa, li) => {
      if (li <= 1 && a < 80) return null;
      o.w *= 0.9;
      o.tip = 0.003;
      return o;
    });
    // a long fringe swept across from high on one side, thinning to wisps at the other temple
    const n = many(c, 11), d = side(c), f = tune(c, 'fringe');
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), a0 = lerp(46, -30, u) * d, a1 = lerp(-2, -78, Math.pow(u, 0.9)) * d;
      lock(c, s, { t0: lerp(0.86, 0.95, hash(i + 2)), th0: sideOf(1, a0), t1: lerp(0.66, 0.5, u) + 0.03 * hash(i * 2) - 0.14 * (f - 1), th1: sideOf(1, a1), w: 0.018, h: 0.0065, root: 0.6, bow: -0.16 * d, tip: 0.005, segs: 7 });
    }
    for (const sgn of [1, -1]) lock(c, s, { t0: 0.6, th0: sideOf(sgn, 66), t1: 0.4 - 0.08 * (tune(c, 'length') - 1), th1: sideOf(sgn, 62), w: 0.0095, h: 0.004, tip: 0.001 });
  },
  HAIR,
  undefined,
  { ...filed('machine modern scifi') },
);

hairPart(
  'mullet',
  'Mullet',
  (c) => ({
    line: hairline(c, { front: 0.76, temple: 0.735, burn: 0.45, ear: 0.58, behind: 0.42, nape: 0.4 }),
    thick: (_th, t) => 0.012 + 0.013 * smoothstep(0.55, 0.88, t),
    curtain: { a0: 116, top: 0.5, gap: 0.018 },
  }),
  (c, s) => {
    cover(c, s, CROP.slice(0, 4), (o, a, _sa, li) => {
      if (li === 1) o.tip = 0.008 * (1 - smoothstep(30, 75, a));
      if (li >= 2) o.tip = 0.004;
    });
    if (c.hoodUp) return;
    // and all of it left to grow behind
    const d = c.d, top = T(c, 0.56), edge = fall(c, top, () => d.shoulderY - 0.02);
    curtain(c, 'main', { lies: true, a0: 116, top, bottom: (a) => edge(a) + 0.03 * d.hs, gap: gapOf(c, LONG_GAP), ...underHat(c), thick: 0.016, hang: T(c, 0.42), rows: 7, cols: 24 });
    hangRing(c, s, 17, 112, { w: 0.0165, h: 0.006, gap: gapOf(c, LONG_GAP), top, hang: T(c, 0.42), segs: 11, wave: 0.004, cut: 3.4 }, edge, 0.05);
  },
  HAIR,
  undefined,
  { ...filed('modern scifi wasteland') },
);

/** Points spread evenly over the hair, as head t and angle. */
function spots(c: Ctx, s: Scalp, n: number): At[] {
  const out: At[] = [];
  for (let i = 0; i < n * 2; i++) {
    // (even steps in height on a ball are even in area)
    const y = 1 - (2 * (i + 0.5)) / (n * 2), t = 0.5 + 0.5 * Math.sin((Math.asin(y) * 2) / 2), th = i * 2.399963;
    if (t > s.line(th) + 0.012 && t < 0.985) out.push([t, th]);
  }
  return out;
}

hairPart(
  'curls',
  'Short curls',
  (c) => ({
    line: hairline(c, { front: 0.755, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.34, nape: 0.21 }),
    thick: (_th, t) => 0.013 + 0.013 * smoothstep(0.5, 0.85, t),
    inner: thinned(c) ? 1.25 : 0.7,
  }),
  (c, s) => {
    // (few triangles make no curls, only holes: there the head of hair is lumps, and the texture says the rest)
    if (thinned(c)) return;
    const hs = c.d.hs, size = tune(c, 'locks'), long = tune(c, 'length'), hd = c.rigid('Head'), band = c.wears('hat')?.hat?.band;
    const u = new Vector3(), v = new Vector3();
    spots(c, s, Math.round(150 / size ** 2)).forEach(([t, th], i) => {
      if (c.hatLine !== null && t > c.hatLine + 0.01) return;
      // (a band lies over them: they spring out above and below it)
      if (band && Math.abs(t - c.t.head.m('hatLine') - (band[0] + band[1]) / 2) < (band[1] - band[0]) / 2 + 0.055) return;
      const { p, n } = onHead(c, t, th), r = 0.0125 * size * (0.8 + 0.4 * hash(i + 3)) * hs, lim = limitAt(c, t);
      if (lim < 0.015) return;
      u.crossVectors(n, _x).normalize();
      v.crossVectors(n, u);
      // three quarters of a turn, one end tucked in and the other standing off
      const a0 = hash(i * 1.7) * 6.28, way = hash(i * 3.1) < 0.5 ? 1 : -1, out = Math.min(lim, s.thick(th, t, 0.5) * hs) * 0.75, C: Vector3[] = [], N: Vector3[] = [];
      const m = 7;
      for (let j = 0; j <= m; j++) {
        const f = j / m, a = a0 + way * f * (4.4 + 0.8 * long), rr = r * (1 - 0.35 * f);
        C.push(p.clone().addScaledVector(u, Math.cos(a) * rr).addScaledVector(v, Math.sin(a) * rr).addScaledVector(n, out + r * (0.12 + 0.5 * f * long)));
        N.push(n.clone().addScaledVector(u, 0.5 * Math.cos(a)).addScaledVector(v, 0.5 * Math.sin(a)).normalize());
      }
      strand(c.m('main'), C, N, (f) => r * 0.56 * hangW(f, 4), (f) => r * 0.42 * hangW(f, 4), hd);
    });
  },
  HAIR,
  (c) => (p, k) => {
    if (thinned(c)) p.addScaledVector(_n.set(p.x, p.y - c.t.head.sOf(0.6), p.z - c.d.headZ).normalize(), (puffs(p.x * 26 + 3, p.y * 26 + 1.7, p.z * 26 + 5) - 0.5) * 0.02 * c.d.hs * smoothstep(0.02, 0.2, k));
  },
);

hairPart(
  'ringlets',
  'Ringlets',
  (c) => {
    const base = drapedThick(0.017, LONG_GAP, 50);
    return {
      line: hairline(c, { front: 0.765, temple: 0.7, burn: 0.58, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }, 25 * tune(c, 'part')),
      thick: (th, t) => base(th, t),
      drape: swept,
      curtain: { a0: 50, top: 0.6, gap: 0.03 },
    };
  },
  (c, s) => {
    for (const sgn of [1, -1])
      for (let i = 0; i < 4; i++) lock(c, s, { t0: [0.785, 0.85, 0.92, 0.97][i], th0: sideOf(sgn, 5 + 4 * i), t1: 0.66 - 0.02 * i, th1: sideOf(sgn, 48 + 9 * i), w: 0.021, h: 0.006, root: 0.6, bow: -sgn * 0.12, segs: 7 });
    if (c.hoodUp) return;
    const d = c.d, top = T(c, 0.62), rest = Math.max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068), shape = (a: number) => lerp(rest, d.chestY + 0.09, smoothstep(100, 124, a));
    const edge = fall(c, top, shape), locks = fall(c, top, shape, true);
    curtain(c, 'main', { lies: true, a0: 54, top, bottom: (a) => edge(a) + 0.05 * d.hs, gap: gapOf(c, LONG_GAP), ...underHat(c), thick: 0.016, curl: 0.04, hang: T(c, 0.5), rows: 7, cols: 30 });
    hangRing(c, s, 24, 48, { w: 0.0098, h: 0.0082, rope: true, gap: gapOf(c, LONG_GAP), top, hang: T(c, 0.5), segs: thinned(c) ? 14 : 30, coil: thinned(c) ? 0 : 0.0085 * (0.5 + 0.5 * tune(c, 'wave')), turns: 5.5, wave: thinned(c) ? 0.012 : 0, cut: 6 }, locks, 0.05, true);
  },
);

hairPart(
  'locs',
  'Locs',
  (c) => {
    const base = drapedThick(0.017, LONG_GAP, 52);
    return {
      line: hairline(c, { front: 0.765, temple: 0.715, burn: 0.58, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }, 25 * tune(c, 'part')),
      thick: (th, t) => base(th, t),
      drape: swept,
      curtain: { a0: 52, top: 0.6, gap: 0.026 },
    };
  },
  (c, s) => {
    if (c.hoodUp) return;
    const d = c.d, top = T(c, 0.62), rest = Math.max(d.chinY, d.shoulderY + 0.07), shape = (a: number) => lerp(rest, d.chestY + 0.06, smoothstep(100, 124, a));
    const edge = fall(c, top, shape), locks = fall(c, top, shape, true);
    curtain(c, 'main', { lies: true, a0: 60, top, bottom: (a) => edge(a) + 0.045 * d.hs, gap: gapOf(c, LONG_GAP), ...underHat(c), thick: 0.014, hang: T(c, 0.5), rows: 7, cols: 28 });
    // ropes, each as thick at its end as at its root
    hangRing(c, s, 46, 48, { w: 0.0078, h: 0.0074, rope: true, gap: gapOf(c, LONG_GAP), top, hang: T(c, 0.5), segs: 12, wave: 0.0022, cut: 22 }, locks, 0.07, true);
  },
);

hairPart(
  'cornrows',
  'Cornrows',
  (c) => ({
    line: hairline(c, { front: 0.775, temple: 0.74, burn: 0.52, ear: 0.6, behind: 0.42, nape: 0.28 }),
    thick: () => 0.0032,
    inner: 1,
    tone: 0.42,
    fringe: 0.002,
    cols: 72,
  }),
  (c, s) => {
    const hs = c.d.hs, n = Math.max(5, Math.round(13 / tune(c, 'locks'))), from: At[] = [], to: At[] = [];
    // braided to the scalp from the brow back over the head to the nape
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) - 0.5, a = u * 152;
      from.push([s.line(sideOf(1, a)) + 0.012, sideOf(1, a)]);
      to.push([T(c, 0.33), BACK + u * 1.5]);
    }
    comb(c, s, from, to, 0.0105 * tune(c, 'volume'), { bumps: thinned(c) ? 7 : 15, w: 0.0086 * tune(c, 'locks') });
    if (c.hoodUp) return;
    // and on down as thin plaits
    const long = 0.085 * hs * tune(c, 'length') ** 1.6;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) - 0.5, { p, n: out } = onHead(c, T(c, 0.33), BACK + u * 1.5, 0.004);
      const pts = [0, 0.12, 0.5, 1].map((f) => offBack(c, p.clone().addScaledVector(out, (0.014 + 0.012 * f) * hs).add(new Vector3(0, -long * f, 0)), 0.006 * hs));
      plait(c, pts, 0.0068 * hs * tune(c, 'locks'), _x, (q) => hangSkin(c, q.y));
    }
  },
  HAIR_BAND,
);

hairPart(
  'puffs',
  'Afro puffs',
  tiedScalp,
  (c, s) => {
    const hs = c.d.hs, high = 0.76 + 0.13 * tune(c, 'tie'), t0 = c.hatLine !== null ? Math.min(high, c.hatLine - 0.14) : high;
    parted(c, s, t0, 22 * DEG);
    if (c.hoodUp) return;
    const r = 0.046 * hs * (0.45 + 0.55 * tune(c, 'volume')) * (c.hatLine !== null ? 0.8 : 1);
    for (const sgn of [1, -1]) {
      const { p, n } = onHead(c, T(c, t0), sideOf(sgn, 112), 0);
      const at = p.clone().addScaledVector(n, r * 0.82);
      const first = c.m('main').idx.length;
      ball(c.m('main'), stand(at, n, [r, r * 0.92, r]), c.rigid('Head'), {
        rows: thinned(c) ? 8 : 16,
        cols: thinned(c) ? 12 : 26,
        warp: (q) => void q.multiplyScalar(0.92 + 0.15 * puffs(q.x * 2.3 + 3 + sgn, q.y * 2.3 + 1.7, q.z * 2.3 + 5)),
      });
      frizz(c, first, 1100, 0.0034, 0.009);
      ball(c.m('band'), stand(p.clone().addScaledVector(n, 0.013 * hs), n, [0.021 * hs, 0.008 * hs, 0.021 * hs]), c.rigid('Head'), { rows: 6, cols: 12 });
    }
  },
  HAIR_BAND,
);

hairPart(
  'topknot',
  'Topknot',
  (c) => shorn(c, 0.011),
  (c, s) => {
    const hs = c.d.hs, low = c.hatLine !== null, at = low ? 0.62 : 0.93 + 0.2 * Math.min(0, tune(c, 'tie'));
    // the sides are clipped; what is on top is drawn up into a knot
    comb(c, s, rim(c, s, many(c, 26)), [T(c, at), BACK], 0.0058);
    if (c.hoodUp || low) return;
    const { p, n } = onHead(c, T(c, at), BACK, 0.021), r = 0.031 * hs * (0.5 + 0.5 * tune(c, 'volume'));
    knot(c, p, n, r, 1);
    ball(c.m('band'), stand(p.clone().addScaledVector(n, -r * 0.72), n, [r * 0.7, r * 0.3, r * 0.7]), c.rigid('Head'), { rows: 5, cols: 12 });
  },
  HAIR_BAND,
);

hairPart(
  'sideknot',
  'Knot at the temple',
  (c) => tiedScalp(c),
  (c, s) => {
    // all of it combed over to one side and tied in a knot over the right temple, the end wound round and tucked through
    const hs = c.d.hs, low = c.hatLine !== null, at = low ? 0.6 : 0.77, side = FRONT + 74 * DEG;
    comb(c, s, rim(c, s, many(c, 30)), [T(c, at), side], 0.0062);
    if (c.hoodUp || low) return;
    const { p, n } = onHead(c, T(c, at), side, 0.017), r = 0.027 * hs * (0.5 + 0.5 * tune(c, 'volume'));
    knot(c, p, n, r, 1.05);
    // the loop that stands out of the knot, twisted
    const up = new Vector3(0, 1, 0).addScaledVector(n, 0.35).normalize(), fore = new Vector3().crossVectors(n, up).normalize(), pts = Array.from({ length: 15 }, (_, i) => { const a = -0.5 + (i / 14) * (Math.PI + 1); return p.clone().addScaledVector(n, r * (0.55 + 0.5 * Math.sin(a))).addScaledVector(up, r * (0.15 + 1.25 * Math.sin(a))).addScaledVector(fore, r * 1.15 * Math.cos(a)); });
    sweep(c.m('main'), pts, (f) => r * (0.42 + 0.07 * Math.sin(f * 40)) * (1 - 0.35 * f), c.rigid('Head'), { cols: 9, caps: true });
    ball(c.m('band'), stand(p.clone().addScaledVector(n, -r * 0.55), n, [r * 0.82, r * 0.3, r * 0.82]), c.rigid('Head'), { rows: 5, cols: 12 });
  },
  HAIR_BAND,
  undefined,
  { ...filed('ancient-medieval europe') },
);

/** Long hair with what grows at the temples drawn back. */
const loose = (c: Ctx, s: Scalp, a0: number, chest = true): void => {
  const d = c.d, top = T(c, 0.62), rest = Math.max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068), shape = (a: number) => lerp(rest, d.chestY + 0.07, smoothstep(100, 124, a));
  const edge = fall(c, top, shape), locks = fall(c, top, shape, chest), gap = gapOf(c, LONG_GAP);
  curtain(c, 'main', { lies: true, a0, top, bottom: (a) => edge(a) + 0.03 * d.hs, gap, ...underHat(c), thick: 0.018, curl: 0.04, hang: T(c, 0.5), rows: 8, cols: 36 });
  hangRing(c, s, Math.round((32 * (180 - a0)) / 130), a0 - 3, { w: 0.0175, h: 0.0065, gap, top, hang: T(c, 0.5), curl: 0.04, segs: 14, wave: 0.0055, cut: 4 }, locks, 0.045);
};

hairPart(
  'halfup',
  'Half up',
  (c) => {
    const base = drapedThick(0.014, LONG_GAP, 74);
    return {
      line: hairline(c, { front: 0.77, temple: 0.735, burn: 0.55, ear: 0.56, behind: 0.56, nape: 0.56, overEars: true }),
      thick: (th, t) => base(th, t),
      curtain: { a0: 74, top: 0.6, gap: 0.024 },
    };
  },
  (c, s) => {
    const hs = c.d.hs, high = 0.74 + 0.1 * tune(c, 'tie'), t0 = c.hatLine !== null ? Math.min(high, c.hatLine - 0.1) : high;
    if (!c.hoodUp) loose(c, s, 74, false);
    // from the brow and the temples back over it to a tie
    const n = many(c, 24);
    comb(c, s, Array.from({ length: n }, (_, i): At => {
      const th = sideOf(1, ((i + 0.5) / n - 0.5) * 190);
      return [Math.max(s.line(th) + 0.012, T(c, 0.6)), th];
    }), [T(c, t0), BACK], 0.0075);
    if (c.hoodUp) return;
    const { p, n: out } = onHead(c, T(c, t0), BACK, 0.016), long = tune(c, 'length');
    const pts = ([[0, -0.004], [0.004, 0.008], [-0.02, 0.02], [-0.08, 0.026], [-0.15, 0.024]] as const).map(([y, z]) => new Vector3(p.x, p.y + (y < 0 ? y * long : y) * hs, p.z - z * hs));
    tail(c, pts, 0.017 * hs, _x, tailSkin(c, pts[1]), 4);
    ball(c.m('band'), stand(pts[1].clone().add(new Vector3(0, 0.002, 0)), out.clone().add(new Vector3(0, 0.3, 0)), [0.016 * hs, 0.008 * hs, 0.016 * hs]), c.rigid('Head'), { rows: 6, cols: 10 });
  },
  HAIR_BAND,
);

hairPart(
  'crownbraid',
  'Crown braid',
  (c) => ({
    line: hairline(c, { front: 0.77, temple: 0.735, burn: 0.5, ear: 0.58, behind: 0.4, nape: 0.26 }, 22 * tune(c, 'part')),
    thick: (_th, t) => 0.01 + 0.004 * smoothstep(0.5, 0.9, t),
  }),
  (c, s) => {
    const hs = c.d.hs;
    parted(c, s, 0.46, 58 * DEG);
    if (c.hoodUp || c.hatLine !== null) return;
    // one plait laid all round the head
    const r = 0.0145 * hs * (0.45 + 0.55 * tune(c, 'volume')), pts: Vector3[] = [];
    for (let i = 0; i <= 26; i++) {
      const th = BACK + (i / 26) * Math.PI * 2, t = T(c, lerp(0.56, 0.835, smoothstep(180, 20, fromFront(th))));
      c.t.head.surf(t, th, _p, _n);
      pts.push(_p.clone().addScaledVector(_n, s.thick(th, t, 0.5) * hs + r * 0.45));
    }
    plait(c, pts, r * 1.18, new Vector3(0, 1, 0), () => c.rigid('Head'), false);
  },
);

hairPart(
  'chignon',
  'Chignon',
  (c) => ({ ...tiedScalp(c), line: hairline(c, { front: 0.77, temple: 0.735, burn: 0.5, ear: 0.57, behind: 0.42, nape: 0.28 }, 22 * tune(c, 'part')) }),
  (c, s) => {
    const hs = c.d.hs;
    slicked(c, s, 0.45);
    if (c.hoodUp) return;
    // a broad knot low on the nape
    const { p, n } = onHead(c, Math.min(T(c, 0.45), (c.hatLine ?? 1) - 0.2), BACK, 0.028), r = 0.036 * hs * (0.5 + 0.5 * tune(c, 'volume'));
    const g = (q: Vector3) => {
      const k = 1 + 0.08 * Math.sin(7 * q.x + 3 * q.z);
      (q.y *= k), (q.z *= k);
    };
    ball(c.m('main'), stand(p, n, [r * 1.35, r * 0.85, r * 0.95]), c.rigid('Head'), { rows: 10, cols: 18, warp: g });
    for (const sgn of [1, -1]) {
      const C = [0, 0.3, 0.65, 1].map((f) => p.clone().add(new Vector3(sgn * r * lerp(1.3, -0.5, f), r * (0.55 * Math.sin(f * 2.6) - 0.15), 0)).addScaledVector(n, r * (0.25 + 0.72 * Math.sin(f * 2.4))));
      strand(c.m('main'), C, C.map(() => n), (f) => r * 0.4 * hangW(f, 3), (f) => r * 0.24 * hangW(f, 3), c.rigid('Head'), 1);
    }
  },
);

hairPart(
  'sidebraid',
  'Braid over the shoulder',
  (c) => ({ ...tiedScalp(c), line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.38, nape: 0.25 }, 22 * tune(c, 'part')) }),
  (c, s) => {
    const hs = c.d.hs, d = c.d, torso = c.t.torso, sgn = tune(c, 'part') > 0 ? -1 : 1;
    const n = many(c, 34), tie: At = [Math.min(T(c, 0.38), (c.hatLine ?? 1) - 0.2), sideOf(sgn, 132)];
    comb(c, s, Array.from({ length: n }, (_, i): At => {
      const th = tie[1] + ((i + 0.5) / n) * Math.PI * 2;
      return [s.line(th) + 0.012, th];
    }), tie, 0.0052);
    if (c.hoodUp) return;
    // from behind the ear, thick, forward over the collarbone and down
    const { p } = onHead(c, tie[0], tie[1], 0.01), r = 0.022 * hs * (0.45 + 0.55 * tune(c, 'volume'));
    const pts: Vector3[] = [p.clone(), p.clone().add(new Vector3(sgn * 0.01 * hs, -0.024 * hs, 0.004 * hs))];
    const y0 = Math.min(pts[1].y - 0.015, d.shoulderY + 0.07), yEnd = Math.max(d.hipY + 0.16, d.shoulderY - (d.shoulderY - d.chestY - 0.03) * tune(c, 'length') ** 1.4);
    let z = -1;
    for (let i = 0; i <= 8; i++) {
      const y = lerp(y0, yEnd, Math.pow(i / 8, 1.25)), th = FRONT - sgn * lerp(1.45, 0.55, smoothstep(0, 0.42, i / 8));
      torso.surf(torso.tOf(y), th, _p, _n);
      // (well clear where it goes over the collar and the seam of the shoulder)
      _p.addScaledVector(_n, wornOver(c) + r * (0.6 + 0.9 * near(i, 2.5, 2.5)));
      if (i >= 3) z = Math.max(z, _p.z);
      pts.push(new Vector3(_p.x, y, i >= 3 ? z : _p.z));
    }
    plait(c, pts, r, _x, (q) => hangSkin(c, q.y));
  },
  HAIR_BAND,
);

hairPart(
  'tonsure',
  'Tonsure',
  (c) => ({
    line: hairline(c, { front: 0.735, temple: 0.715, burn: 0.5, ear: 0.57, behind: 0.36, nape: 0.22 }),
    top: () => 0.885 - 0.03 * (tune(c, 'length') - 1),
    thick: (_th, t) => 0.012 + 0.005 * smoothstep(0.75, 0.55, t),
    inner: 0.8,
    fringe: 0.004,
  }),
  (c, s) =>
    cover(c, s, [{ t: 0.865, n: 28, len: 0.17, w: 0.0135, h: 0.0055 }, { t: 0.72, n: 22, len: 0.26, w: 0.015, h: 0.005, phase: 0.5 }, { t: 0.57, n: 18, len: 0.25, w: 0.014, h: 0.0045 }, { t: 0.43, n: 15, len: 0.22, w: 0.013, h: 0.004, phase: 0.5 }], (o) => void (o.tip = 0.003)),
  HAIR,
  undefined,
  { ...filed('medieval-sail'), walks: ['learned'] },
);

hairPart(
  'sidecut',
  'Side cut',
  (c) => {
    // clipped on one side, long on the other
    const d = side(c) < 0 ? -1 : 1, base = drapedThick(0.019, LONG_GAP, 50);
    const f = hairline(c, { front: 0.765, temple: 0.72, burn: 0.5, ear: 0.58, behind: 0.38, nape: 0.24 });
    const bare = (th: number) => smoothstep(0.1, 0.35, Math.sin(th - FRONT) * d);
    return { line: f, drape: (th) => (1 - bare(th)) * smoothstep(-0.55, -0.2, Math.sin(FRONT - th) * d), thick: (th, t) => lerp(base(th, t), 0.0045, bare(th) * smoothstep(0.86, 0.8, t)), inner: 0.75, fringe: 0.003 };
  },
  (c, s) => {
    const d = side(c) < 0 ? -1 : 1, dm = c.d, capped = c.hatLine !== null, n = many(c, 22), hs = dm.hs;
    if (c.hoodUp) return;
    // from a parting high on the clipped side, all of it over the top and down past the ear on the other
    const head = c.t.head, gap = gapOf(c, LONG_GAP), rest = Math.max(dm.chinY - 0.005 * hs, dm.shoulderY + 0.07), ends = fall(c, T(c, 0.6), () => rest, true);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, sa = lerp(38, 172, u) + 5 * (hash(i) - 0.5), th = sideOf(d, sa), odd = i % 2;
      const root = sideOf(d, lerp(-34, -150, u)), rt = lerp(0.8, 0.9, Math.sin(u * Math.PI)), w = (0.0185 * 22) / n;
      const y1 = ends(sa) - 0.014 * hash(i * 3) * hs * tune(c, 'mess');
      if (capped) {
        hangLock(c, s, { th, t0: 0.72, y1, w: w * 1.1, h: 0.0065, gap, top: T(c, 0.62), hang: T(c, 0.5), segs: 9, wave: 0.0045 * tune(c, 'wave'), cut: 9 });
        continue;
      }
      const C: Vector3[] = [], N: Vector3[] = [], m = thinned(c) ? 7 : 12;
      const a = onHead(c, T(c, rt), root).p, b = onHead(c, T(c, 0.62), th).p, mid = new Vector3(0, head.sOf(T(c, 0.6)), dm.headZ);
      for (let j = 0; j <= m; j++) {
        const f = j / m, g = Math.min(1, f / 0.52);
        if (f <= 0.52) {
          // over the skull
          const q = a.clone().lerp(b, g).sub(mid).normalize();
          let r = 0.1 * hs, t = 0.8, ang = 0;
          for (let k = 0; k < 5; k++) (t = clamp(head.tOf(mid.y + q.y * r), 0.02, 0.995)), (ang = Math.atan2(q.z, q.x)), (r = head.pos(t, ang, _p).sub(mid).length());
          head.surf(t, ang, _p, _n);
          C.push(_p.clone().addScaledVector(_n, Math.min(limitAt(c, t), (lerp(0.008, 0.016, g) + 0.003 * odd) * hs)));
          N.push(_n.clone());
        } else {
          const h = (f - 0.52) / 0.48, y = lerp(b.y, y1, h), t = Math.max(head.tOf(y), T(c, 0.5)), wave = 0.0055 * tune(c, 'wave') * Math.sin(h * 7 + 2 * Math.sin(th * 2)) * h;
          head.surf(t, th + wave / 0.09, _p, _n);
          const l = hyp(_n.x, _n.z) || 1, out = (gap(fromFront(th)) + 0.003 * odd) * hs;
          const q = new Vector3(_p.x + (_n.x / l) * out, y, _p.z + (_n.z / l) * out);
          C.push(q);
          N.push(new Vector3(_n.x / l, 0, _n.z / l));
          if (sa < 80) lieOn(c, q, 0.004, true);
          else if (sa > 100) lieOn(c, q, 0.004, false);
        }
      }
      strand(c.m('main'), C, N, (f) => w * hs * hangW(f, 9), (f) => 0.0065 * hs * hangW(f, 9), (p) => hangSkin(c, p.y), undefined, thinned(c));
    }
  },
  HAIR,
  undefined,
  { ...filed('modern scifi wasteland') },
);

hairPart(
  'beehive',
  'Beehive',
  (c) => {
    const flat = c.hatLine !== null || c.hoodUp, P = new Vector3(), N = new Vector3();
    return {
      line: hairline(c, { front: 0.77, temple: 0.735, burn: 0.52, ear: 0.58, behind: 0.42, nape: 0.28 }),
      // piled up over the crown
      thick: (th, t) => {
        c.t.head.surf(t, th, P, N);
        return 0.012 + (flat ? 0 : 0.05 * tune(c, 'length')) * smoothstep(0.1, 0.95, N.y) * smoothstep(0.68, 0.8, t);
      },
      inner: 0.85,
      rows: 22,
    };
  },
  (c, s) => {
    // wound round and up, a band of hair to each turn
    slicked(c, s, 0.985);
    const hs = c.d.hs;
    if (c.hoodUp) return;
    const { p, n } = onHead(c, T(c, 0.5), BACK, 0.014), r = 0.022 * hs;
    ball(c.m('main'), stand(p, n, [r * 1.7, r * 0.6, r]), c.rigid('Head'), { rows: 8, cols: 14, warp: (q) => void (q.y *= 1 + 0.12 * Math.sin(9 * q.x)) });
  },
  HAIR,
  undefined,
  { ...filed('machine modern'), frame: 'feminine' },
);

hairPart(
  'spacebuns',
  'Twin buns',
  (c) => ({ ...tiedScalp(c), line: hairline(c, { front: 0.765, temple: 0.72, burn: 0.48, ear: 0.58, behind: 0.36, nape: 0.24 }, 22 * tune(c, 'part')) }),
  (c, s) => {
    const hs = c.d.hs, low = c.hatLine !== null, t0 = low ? 0.5 : 0.86 + 0.18 * Math.min(0, tune(c, 'tie'));
    parted(c, s, t0, 14 * DEG);
    if (c.hoodUp) return;
    for (const sgn of [1, -1]) {
      const { p, n } = onHead(c, low ? Math.min(T(c, t0), c.hatLine! - 0.2) : T(c, t0), sideOf(sgn, low ? 128 : 104), 0.018), r = (low ? 0.024 : 0.031) * hs * (0.5 + 0.5 * tune(c, 'volume'));
      knot(c, p, n, r, 0.92);
      ball(c.m('band'), stand(p.clone().addScaledVector(n, -r * 0.64), n, [r * 0.72, r * 0.28, r * 0.72]), c.rigid('Head'), { rows: 5, cols: 12 });
    }
  },
  HAIR_BAND,
);
