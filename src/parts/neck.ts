import { Vector3 } from 'three';
import { Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, sheet } from '../core/prims';
import { Ctx, registerPart } from './types';
import { BACK, band, FRONT, frontLayer, INK, near, piping, skinAt, strokes, topEase, topLayer } from './util';

const _p = new Vector3();
const _n = new Vector3();
const FWD = new Vector3(0, 0, 1);

/** A point `gap` off the torso surface. */
function on(c: Ctx, t: number, theta: number, gap: number): Vector3 {
  c.t.torso.surf(t, theta, _p, _n);
  // loose tops hang off the body below the chest; lie on them, not in them
  const loose = gap >= topLayer(c) || !c.has('top', 'open') ? topEase(c)(theta, t) : 0;
  return _p.clone().addScaledVector(_n, gap + loose);
}

/** A flat strip of cloth lying down the chest from one torso height to another. */
function strip(c: Ctx, channel: string, theta: number | ((f: number) => number), t0: number, t1: number, gap: number, width: (f: number) => number, thick = 0.004): void {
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

/** A thin band round the neck, for collars and ties to hang from. */
function neckBand(c: Ctx, channel: string, base: number, height = 0.003, width = 0.022): void {
  const t = c.t.torso;
  band(c, channel, 'torso', t.m('neckBase', 0.002), t.m('neckBase', 0.002 + width), base, height);
}

registerPart({
  id: 'scarf',
  slot: 'neck',
  label: 'Scarf',
  channels: { main: { label: 'Wool', color: '#c94f3d', kind: 'knit' }, trim: { label: 'Fringe', color: '#f0e6d0', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const g = topLayer(c);
    // two thick turns resting on the shoulders
    c.loft('main', 'torso', {
      from: t.m('collar', -0.004),
      to: t.m('neckMid', 0.03),
      steps: 12,
      lipStart: 0.014,
      lipEnd: 0.014,
      cols: 20,
      offset: (k, th) => {
        const wrap = Math.pow(Math.abs(Math.sin(Math.PI * (k * 2 + 0.07 * Math.sin(th * 2)))), 0.55);
        return Math.max(0.01, (g + 0.004) * (1 - k * 1.3)) + 0.01 + 0.017 * wrap * (1 - 0.25 * k);
      },
    });
    // one end hangs down the front, off to the character's right
    const gap = g + 0.011;
    const th = FRONT + 0.3;
    const t0 = t.m('collar', 0.006);
    const t1 = t.m('chest', -0.07);
    strip(c, 'main', (f) => th - 0.06 * f, t0, t1, gap, (f) => 0.066 + 0.012 * f, 0.007);
    strip(c, 'trim', th - 0.06, t1 - 0.004 / t.length, t1 - 0.028 / t.length, gap, () => 0.072, 0.004);
    // the fringe: a row of tassels
    for (let i = 0; i < 6; i++) {
      const a = th - 0.06 + (i - 2.5) * 0.045;
      piping(c, 'trim', 'torso', (f) => [t1 - (0.026 + 0.03 * f) / t.length, a + 0.004 * Math.sin(i * 2.1) * f], gap + 0.004, (f) => 0.0036 * (1 - 0.45 * f), 3, 4);
    }
    // the folds of the turns, and the creases where the end leaves the knot
    const c0 = t.m('collar', -0.004);
    const c1 = t.m('neckMid', 0.03);
    const roll = (thh: number, tt: number) => {
      const k = (tt - c0) / (c1 - c0);
      const wrap = Math.pow(Math.abs(Math.sin(Math.PI * (k * 2 + 0.07 * Math.sin(thh * 2)))), 0.55);
      return Math.max(0.01, (g + 0.004) * (1 - k * 1.3)) + 0.01 + 0.017 * wrap * (1 - 0.25 * k) + 0.001;
    };
    const list: [number, number, number, number][] = [];
    for (let i = 0; i < 7; i++) {
      const a = FRONT + 0.75 + i * 0.82;
      list.push([lerp(c0, c1, 0.12 + 0.5 * (i % 2)), lerp(c0, c1, 0.36 + 0.5 * (i % 2)), a, a + 0.5]);
    }
    strokes(c, 'ink', 'torso', roll, list, { width: 0.0026 });
    strokes(c, 'ink', 'torso', gap + 0.0075, [
      [t0 - 0.02 / t.length, t0 - 0.075 / t.length, th - 0.01, th + 0.035],
      [t0 - 0.03 / t.length, t0 - 0.13 / t.length, th - 0.05, th - 0.075],
      [lerp(t0, t1, 0.62), lerp(t0, t1, 0.8), th - 0.02, th - 0.07],
    ], { width: 0.0024 });
  },
});

registerPart({
  id: 'tie',
  slot: 'neck',
  label: 'Tie',
  channels: { main: { label: 'Silk', color: '#2f4f8f' }, band: { label: 'Collar', color: '#f2efe8' } },
  build(c) {
    const t = c.t.torso;
    const g = frontLayer(c) + 0.005;
    neckBand(c, 'band', 0.003, 0.004, 0.026);
    const t0 = t.m('neckBase', -0.022);
    const t1 = t.m('belt', 0.035);
    // the blade widens towards the tip, then comes to a point
    strip(c, 'main', FRONT, t0, t1, g, (f) => lerp(0.03, 0.062, smoothstep(0, 0.82, f)) * (1 - smoothstep(0.86, 1.02, f)), 0.0035);
    const knot = on(c, t.m('neckBase', -0.016), FRONT, Math.max(g, 0.01));
    ball(c.m('main'), facing(knot, _n.clone().setY(0.2), [0.02, 0.019, 0.011]), skinAt(t, t0), {
      rows: 6,
      cols: 10,
      warp: (q) => {
        // a knot is wider at the top
        q.x *= 0.72 + 0.28 * (q.y + 1) * 0.5;
      },
    });
  },
});

registerPart({
  id: 'bowtie',
  slot: 'neck',
  label: 'Bow tie',
  channels: { main: { label: 'Silk', color: '#8c2338' }, band: { label: 'Collar', color: '#f2efe8' } },
  build(c) {
    const t = c.t.torso;
    const g = Math.max(frontLayer(c) + 0.008, 0.012);
    neckBand(c, 'band', 0.003, 0.004, 0.026);
    const at = on(c, t.m('neckBase', -0.012), FRONT, g);
    const s = skinAt(t, t.m('neckBase', -0.012));
    const dir = _n.clone().setY(0.15).normalize();
    for (const sgn of [1, -1]) {
      ball(c.m('main'), facing(at.clone().add(new Vector3(sgn * 0.03, 0, -0.003)), dir, [0.03, 0.021, 0.009], sgn * -0.08), s, {
        rows: 6,
        cols: 12,
        warp: (q) => {
          // pinched at the knot, flaring to the tips
          const pinch = 0.3 + 0.7 * smoothstep(-1, 0.7, q.x * sgn);
          q.y *= pinch;
          q.z *= 0.5 + 0.5 * pinch;
        },
      });
    }
    ball(c.m('main'), facing(at.clone().addScaledVector(dir, 0.003), dir, [0.0095, 0.012, 0.01]), s, { rows: 5, cols: 8 });
  },
});

registerPart({
  id: 'necklace',
  slot: 'neck',
  label: 'Necklace',
  channels: { main: { label: 'Chain', color: '#d6b85a', kind: 'metal' }, gem: { label: 'Pendant', color: '#3fb7a1', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso;
    const g = frontLayer(c) + 0.0045;
    const gBack = topLayer(c) + 0.0045;
    const hi = t.m('collar', 0.016);
    const lo = t.m('shoulder', -0.055);
    const pts: Vector3[] = [];
    const skins: Skin[] = [];
    const n = 28;
    const at = (theta: number): [number, number] => {
      const front = Math.pow(near(theta, FRONT, 2.1), 1.4);
      return [lerp(hi, lo, front), lerp(gBack, g, smoothstep(0.1, 0.5, front))];
    };
    for (let i = 0; i < n; i++) {
      const theta = (i / n) * TAU;
      const [tt, gap] = at(theta);
      pts.push(on(c, tt, theta, gap));
      skins.push(skinAt(t, tt));
    }
    sweep(c.m('main'), pts, 0.0028, (_q, f) => skins[Math.round(f * n) % n], { closed: true, cols: 6 });
    const drop = on(c, lo - 0.014 / t.length, FRONT, g + 0.003);
    const s = skinAt(t, lo);
    ball(c.m('main'), facing(drop.clone().add(new Vector3(0, 0.012, 0)), _n, 0.0045), s, { rows: 4, cols: 8 });
    ball(c.m('gem'), facing(drop.clone().add(new Vector3(0, -0.004, 0)), _n, [0.011, 0.014, 0.006]), s, {
      rows: 6,
      cols: 8,
      warp: (q) => {
        // a teardrop
        if (q.y > 0) q.x *= 1 - 0.6 * q.y;
      },
    });
  },
});

registerPart({
  id: 'bandana',
  slot: 'neck',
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
