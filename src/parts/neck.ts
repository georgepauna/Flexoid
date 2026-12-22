import { Vector3 } from 'three';
import { Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { lerp, smoothstep } from '../core/math';
import { ball, facing, sheet } from '../core/prims';
import { drawLoop, drop, Fallen, fallen, hangs, loop } from './lie';
import { Ctx, registerPart } from './types';
import { BACK, band, FRONT, frontLayer, INK, skinAt, strokes, topEase, topLayer } from './util';
import { filed } from './worlds';

export const _p = new Vector3();
export const _n = new Vector3();
export const FWD = new Vector3(0, 0, 1);

/** A point `gap` off the torso surface. */
export function on(c: Ctx, t: number, theta: number, gap: number): Vector3 {
  c.t.torso.surf(t, theta, _p, _n);
  // loose tops hang off the body below the chest; lie on them, not in them
  const loose = gap >= topLayer(c) || !c.has('top', 'open') ? topEase(c)(theta, t) : 0;
  return _p.clone().addScaledVector(_n, gap + loose);
}

/** A flat strip of cloth lying down the chest from one torso height to another. */
export function strip(c: Ctx, channel: string, theta: number | ((f: number) => number), t0: number, t1: number, gap: number, width: (f: number) => number, thick = 0.004): void {
  const torso = c.t.torso;
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const t = lerp(t0, t1, f);
    pts.push(on(c, t, typeof theta === 'function' ? theta(f) : theta, gap));
    skins.push(skinAt(torso, t));
  }
  sweep(c.m(channel), pts, (f) => [thick, Math.max(0.002, width(f) / 2)], (_q, f) => skins[Math.round(f * n)], { caps: true, cols: 8, up: FWD });
}

/** The line a flat strip of cloth hangs along down the chest, from one torso height to another, `gap` off the skin (its top layer among that). */
export function stripLine(c: Ctx, theta: number | ((f: number) => number), t0: number, t1: number, gap: number): Fallen {
  const t = c.t.torso, x = (f: number) => (t.pos(lerp(t0, t1, f), typeof theta === 'function' ? theta(f) : theta, _p), _p.x);
  return fallen(c, x, t.sOf(t0), t.sOf(t1), Math.max(0.004, gap - frontLayer(c)));
}

/** A flat strip of cloth that hangs down the chest: over what stands out furthest and plumb from there. */
export function hangStrip(c: Ctx, channel: string, theta: number | ((f: number) => number), t0: number, t1: number, gap: number, width: (f: number) => number, thick = 0.004): Fallen {
  const l = stripLine(c, theta, t0, t1, gap), n = 12, pts = Array.from({ length: n + 1 }, (_, i) => l.at(i / n));
  sweep(c.m(channel), pts, (f) => [thick, Math.max(0.002, width(f) / 2)], (p) => hangs(c, p), { caps: true, cols: 8, up: FWD });
  return l;
}

/** The end of such a strip, `long` metres of it: a hem `half` as wide to either side, and a row of `n` tassels hanging from that. */
export function fringe(c: Ctx, channel: string, l: Fallen, long: number, n: number, half: number, len: number): void {
  const on = (p: Vector3) => hangs(c, p);
  sweep(c.m(channel), [0.002, 0.012, 0.024].map((d) => l.at(1 + d / long)), () => [0.0045, half], on, { caps: true, cols: 8, up: FWD });
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 2 * half, at = (k: number) => l.at(1 + (0.022 + len * k) / long, 0.001).add(new Vector3(x + 0.003 * Math.sin(i * 2.1) * k, 0, 0));
    sweep(c.m(channel), [0, 0.5, 1].map(at), (f) => 0.0036 * (1 - 0.45 * f), on, { caps: true, cols: 4 });
  }
}

/** A thin band round the neck, for collars and ties to hang from. */
export function neckBand(c: Ctx, channel: string, base: number, height = 0.003, width = 0.022): void {
  const t = c.t.torso;
  band(c, channel, 'torso', t.m('neckBase', 0.002), t.m('neckBase', 0.002 + width), base, height);
}

registerPart({
  id: 'scarf',
  slot: 'neck',
  tags: ['wound'],
  ...filed('ancient medieval-modern wasteland'),
  label: 'Scarf',
  channels: { main: { label: 'Wool', color: '#c94f3d', kind: 'knit' }, trim: { label: 'Fringe', color: '#f0e6d0', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const g = topLayer(c);
    // two thick turns resting on the shoulders
    c.loft('main', 'torso', {
      from: t.m('neckBase', -0.044),
      to: t.m('neckMid', 0.03),
      steps: 12,
      lipStart: 0.014,
      lipEnd: 0.014,
      cols: 20,
      offset: (k, th) => {
        const wrap = Math.pow(Math.abs(Math.sin(Math.PI * (k * 2 + 0.07 * Math.sin(th * 2)))), 0.55);
        return Math.max(0.01, (g + 0.004) * (1 - k * 1.3)) + 0.009 + 0.021 * wrap * (1 - 0.3 * k);
      },
    });
    // one end hangs down the front, off to the character's right
    const gap = g + 0.011;
    const th = FRONT + 0.3;
    const t0 = t.m('neckBase', -0.026);
    const t1 = t.m('chest', -0.07);
    const l = hangStrip(c, 'main', (f) => th - 0.06 * f, t0, t1, gap, (f) => 0.066 + 0.012 * f, 0.007), long = (t0 - t1) * t.length;
    fringe(c, 'trim', l, long, 6, 0.036, 0.034);
    // the folds of the turns, and the creases where the end leaves the knot
    const c0 = t.m('neckBase', -0.044);
    const c1 = t.m('neckMid', 0.03);
    const roll = (thh: number, tt: number) => {
      const k = (tt - c0) / (c1 - c0);
      const wrap = Math.pow(Math.abs(Math.sin(Math.PI * (k * 2 + 0.07 * Math.sin(thh * 2)))), 0.55);
      return Math.max(0.01, (g + 0.004) * (1 - k * 1.3)) + 0.009 + 0.021 * wrap * (1 - 0.3 * k) + 0.001;
    };
    const list: [number, number, number, number][] = [];
    for (let i = 0; i < 7; i++) {
      const a = FRONT + 0.75 + i * 0.82;
      list.push([lerp(c0, c1, 0.12 + 0.5 * (i % 2)), lerp(c0, c1, 0.36 + 0.5 * (i % 2)), a, a + 0.5]);
    }
    strokes(c, 'ink', 'torso', roll, list, { width: 0.0026 });
    for (const [f0, f1, x0, x1] of [[0.08, 0.3, 0.004, -0.012], [0.12, 0.5, 0.016, 0.022], [0.62, 0.8, 0.004, 0.022]]) {
      const pts = Array.from({ length: 6 }, (_, i) => l.at(lerp(f0, f1, i / 5), 0.0068).add(new Vector3(lerp(x0, x1, i / 5), 0, 0)));
      sweep(c.m('ink'), pts, (f) => 0.0004 + 0.0013 * Math.sin(Math.PI * f), (p) => hangs(c, p), { caps: true, cols: 4 });
    }
  },
});

registerPart({
  id: 'tie',
  slot: 'neck',
  ...filed('machine europe | modern'),
  label: 'Tie',
  channels: {
    main: { label: 'Silk', color: '#2f4f8f' },
    band: { label: 'Collar', color: '#f2efe8' },
    stripe: { label: 'Stripes', color: '#d8c36a' },
    clip: { label: 'Tie bar', color: '#c9c4b8', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const g = frontLayer(c) + 0.005;
    const thick = 0.0048;
    neckBand(c, 'band', 0.003, 0.004, 0.026);
    const t0 = t.m('neckBase', -0.022);
    const t1 = t.m('belt', 0.05);
    // a broad blade that widens to the tip and ends in a point
    const width = (f: number) => lerp(0.034, 0.082, smoothstep(0, 0.84, f)) * (1 - smoothstep(0.88, 1.02, f));
    const l = hangStrip(c, 'main', FRONT, t0, t1, g, width, thick);
    // the knot: a fat wedge, wider at the top, with the dimple drawn under it
    const knot = on(c, t.m('neckBase', -0.02), FRONT, Math.max(g, 0.01));
    const ks = skinAt(t, t0);
    ball(c.m('main'), facing(knot, _n.clone().setY(0.2), [0.027, 0.023, 0.014]), ks, {
      rows: 6,
      cols: 10,
      warp: (q) => {
        q.x *= 0.62 + 0.38 * (q.y + 1) * 0.5;
        q.multiplyScalar(1 / Math.max(Math.abs(q.x) * 1.05, Math.abs(q.y), 0.74));
      },
    });
    const line = (f0: number, x0: number, f1: number, x1: number, channel: string, r: [number, number], lift = 0) => {
      // a flat bar across the blade, from one edge fraction to another
      const pts: Vector3[] = [];
      for (let i = 0; i <= 4; i++) {
        const u = i / 4, f = lerp(f0, f1, u), x = lerp(x0, x1, u), p = l.at(f, thick * Math.sqrt(Math.max(0, 1 - x * x)) + lift);
        p.x += x * (width(f) / 2) * 0.96;
        pts.push(p);
      }
      sweep(c.m(channel), pts, () => r, (p) => hangs(c, p), { caps: true, cols: 6, up: FWD });
    };
    // diagonal stripes, a bar clipped across, and the creases that run out of the knot
    for (const f of [0.2, 0.36, 0.52, 0.68, 0.82]) line(f - 0.035, -1, f + 0.035, 1, 'stripe', [0.0011, 0.0058]);
    line(0.44, -1.12, 0.44, 0.7, 'clip', [0.0022, 0.0042], 0.0012);
    line(0.065, -0.1, 0.16, -0.32, 'ink', [0.0011, 0.0014]);
    line(0.065, 0.16, 0.13, 0.3, 'ink', [0.0011, 0.0012]);
    void L;
  },
});

registerPart({
  id: 'bowtie',
  slot: 'neck',
  ...filed('steam machine europe | modern'),
  label: 'Bow tie',
  channels: { main: { label: 'Silk', color: '#8c2338' }, band: { label: 'Collar', color: '#f2efe8' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const g = Math.max(frontLayer(c) + 0.009, 0.013);
    neckBand(c, 'band', 0.003, 0.004, 0.026);
    const at = on(c, t.m('neckBase', -0.014), FRONT, g);
    const s = skinAt(t, t.m('neckBase', -0.014));
    const dir = _n.clone().setY(0.15).normalize();
    for (const sgn of [1, -1]) {
      // each wing is a flat, hard-edged fan: pinched at the knot, cut square at the tip
      const wing = facing(at.clone().add(new Vector3(sgn * 0.034, 0, -0.002)), dir, [0.036, 0.027, 0.008], sgn * -0.06);
      ball(c.m('main'), wing, s, {
        rows: 6,
        cols: 12,
        warp: (q) => {
          const out = q.x * sgn;
          const pinch = 0.26 + 0.74 * smoothstep(-1, 0.55, out);
          q.y *= pinch;
          q.z *= 0.55 + 0.45 * pinch;
          if (out > 0.5) q.x = sgn * (0.5 + (out - 0.5) * 0.45);
          // squared corners
          q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.6);
        },
      });
      // two creases fanning out of the knot
      for (const dy of [0.35, -0.3]) {
        const pts = [0.16, 0.4, 0.62].map((u) => new Vector3(sgn * (0.01 + 0.05 * u), dy * 0.03 * u * 1.3, 0.0078 - 0.004 * u * u).applyMatrix4(facing(at, dir, 1)));
        sweep(c.m('ink'), pts, (f) => Math.max(0.0005, 0.0016 * Math.pow(1 - f, 0.7)), s, { caps: true, cols: 4 });
      }
    }
    ball(c.m('main'), facing(at.clone().addScaledVector(dir, 0.004), dir, [0.011, 0.015, 0.011]), s, { rows: 5, cols: 8, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.75)) });
  },
});

registerPart({
  id: 'stringtie',
  slot: 'neck',
  ...filed('steam machine frontier | modern wasteland'),
  label: 'String tie',
  about: 'A braided cord round the collar, drawn up under the chin by an oval slide with a stone set in it, its two ends hanging a hand and a half down the shirt front and tipped with metal. A card player on a river boat, a rancher dressed for town, a preacher, a lawman on a Sunday. A ragged one has lost a tip; a torn one hangs by one end.',
  walks: ['gentry', 'rogue', 'townsfolk', 'performer'],
  channels: { main: { label: 'Cord', color: '#1c1a1c', kind: 'leather' }, band: { label: 'Collar', color: '#f2efe8' }, metal: { label: 'Slide & tips', color: '#b9b4a8', kind: 'metal' }, gem: { label: 'Stone', color: '#3f9aa8', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso;
    const g = Math.max(frontLayer(c) + 0.007, 0.011);
    neckBand(c, 'band', 0.003, 0.004, 0.026);
    neckBand(c, 'main', 0.0075, 0.003, 0.008);
    const t0 = t.m('neckBase', -0.016), s = skinAt(t, t0);
    const at = on(c, t0, FRONT, g), dir = _n.clone().setY(0.12).normalize();
    // the slide: an oval plate with a stone in a raised rim
    ball(c.m('metal'), facing(at, dir, [0.013, 0.017, 0.005]), s, { rows: 5, cols: 12 });
    ball(c.m('gem'), facing(at.clone().addScaledVector(dir, 0.003), dir, [0.0075, 0.011, 0.004]), s, { rows: 4, cols: 10 });
    // the two ends, lying on the shirt and spreading as they fall, each with its tip
    for (const sgn of [1, -1]) {
      if (c.torn && sgn < 0) continue;
      const len = 0.15 - (sgn > 0 ? 0 : 0.012), n = 8, y = t.sOf(t0);
      const l = fallen(c, (f) => sgn * (0.004 + 0.016 * f), y, y - len, 0.0045), pts = Array.from({ length: n + 1 }, (_, i) => l.at(i / n));
      sweep(c.m('main'), pts, 0.0034, (p) => hangs(c, p), { cols: 5, caps: true });
      if (c.ragged && sgn < 0) continue;
      const a = pts[n], b = a.clone().add(a.clone().sub(pts[n - 1]).normalize().multiplyScalar(0.024));
      sweep(c.m('metal'), [a, b], (f) => 0.0042 * (1 - 0.6 * f * f), (p) => hangs(c, p), { cols: 6, caps: true });
    }
  },
});

registerPart({
  id: 'necklace',
  slot: 'neck',
  ...filed('ancient medieval-modern'),
  label: 'Necklace',
  channels: { main: { label: 'Chain', color: '#d6b85a', kind: 'metal' }, gem: { label: 'Pendant', color: '#3fb7a1', kind: 'plastic' } },
  build(c) {
    // a heavy chain: over the shoulders close to the neck, hanging to the breastbone by the weight of its stone
    const l = loop(c, { low: c.d.shoulderY - 0.05, r: 0.0046, heavy: 7 }), n = l.pts.length;
    drawLoop(c, 'main', l, 0.0034);
    // chunky links down the front
    for (let i = -7; i <= 7; i++) {
      const k = (l.low + i + n) % n;
      if (i) ball(c.m('main'), facing(l.pts[k], l.out[k], [0.0062, 0.0062, 0.0052]), hangs(c, l.pts[k]), { rows: 4, cols: 6 });
    }
    // a faceted stone in a metal setting, hung from the lowest link
    const p = l.pts[l.low], h = drop(c, p, 0.05, 0.004), s = hangs(c, p), at = (y: number, z = 0) => p.clone().addScaledVector(h.down, y).addScaledVector(h.n, z);
    ball(c.m('main'), facing(at(0.006), h.n, 0.006), s, { rows: 4, cols: 8 });
    const kite = (q: Vector3) => void (q.y > 0 ? (q.x *= 1 - 0.55 * q.y) : (q.x *= 1 + 0.5 * q.y));
    ball(c.m('main'), facing(at(0.027), h.n, [0.0165, 0.021, 0.005]), s, { rows: 5, cols: 6, warp: kite });
    ball(c.m('gem'), facing(at(0.027, 0.003), h.n, [0.0125, 0.017, 0.008]), s, { rows: 4, cols: 6, warp: kite });
  },
});

registerPart({
  id: 'bandana',
  slot: 'neck',
  ...filed('sail-modern wasteland'),
  label: 'Bandana',
  channels: { main: { label: 'Cloth', color: '#b8402e' }, trim: { label: 'Border', color: '#f2e8cf' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const g = topLayer(c);
    const top = t.m('neckBase', 0.02);
    // rolled band round the neck
    c.loft('main', 'torso', {
      from: t.m('collar', 0.012),
      to: top,
      steps: 6,
      lipStart: 0.008,
      lipEnd: 0.008,
      offset: (k) => Math.max(0.006, (g + 0.004) * (1 - k)) + 0.005 + 0.008 * Math.sin(Math.PI * k),
    });
    // knotted at the nape, with two short ends
    t.surf(t.m('neckBase', 0.0), BACK, _p, _n);
    const kn = _p.clone().addScaledVector(_n, g + 0.016);
    const ks = skinAt(t, t.m('neckBase', 0.0));
    ball(c.m('main'), facing(kn, _n, [0.016, 0.014, 0.011]), ks, { rows: 5, cols: 8, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.72)) });
    for (const sgn of [1, -1]) {
      const pts = [0, 0.03, 0.062].map((dy) => kn.clone().add(new Vector3(sgn * (0.006 + dy * 0.5), -dy, -0.004 - dy * 0.1)));
      sweep(c.m('main'), pts, () => [0.003, 0.012], ks, { caps: true, cols: 6, up: new Vector3(0, 0, -1) });
    }
    // drawn folds fanning from the neck across the triangle
    const fl: [number, number, number, number][] = [];
    for (const a of [-0.34, -0.12, 0.1, 0.3]) fl.push([t.m('collar', 0.004), t.m('collar', -0.05 - 0.02 * Math.cos(a * 7)), FRONT + a, FRONT + a * 0.55]);
    strokes(c, 'ink', 'torso', (_th, tt) => g + lerp(0.0155, 0.0085, smoothstep(t.m('collar', 0.016), t.m('collar', -0.06), tt)), fl, { width: 0.0024 });
    // the triangle hanging over the chest, with a border peeking out behind it
    const tTop = t.m('collar', 0.016);
    const tri = (channel: string, half: number, tTip: number, lift: number) =>
      sheet(
        c.m(channel),
        8,
        12,
        (u, v, out) => {
          const theta = FRONT + (u - 0.5) * 2 * half * (1 - v);
          const tt = lerp(tTop, tTip, v);
          // puffed where it leaves the neck band, lying flat on the chest lower down
          out.copy(on(c, tt, theta, g + lerp(0.014, 0.006, smoothstep(0, 0.6, v)) + lift));
        },
        (p) => skinAt(t, t.tOf(p.y)),
        (p) => _n.set(p.x, 0, p.z + 0.2),
      );
    tri('main', 0.78, t.m('shoulder', -0.075), 0);
    tri('trim', 0.86, t.m('shoulder', -0.09), -0.0025);
    // knot at the nape
    const knot = on(c, t.m('neckBase', 0.006), BACK, Math.max(g * 0.5, 0.004) + 0.014);
    const s = skinAt(t, t.m('neckBase', 0.006));
    ball(c.m('main'), facing(knot, _n, [0.016, 0.013, 0.012]), s, { rows: 5, cols: 8 });
    for (const sgn of [1, -1]) {
      const end = knot.clone().add(new Vector3(sgn * 0.03, -0.03, -0.012));
      sweep(c.m('main'), [knot, knot.clone().lerp(end, 0.5).add(new Vector3(0, 0, -0.006)), end], (f) => [0.004, 0.006 + 0.008 * f], s, { caps: true, cols: 6, up: FWD });
    }
  },
});
