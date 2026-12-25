import { Vector3 } from 'three';
import { registerWear } from '../types';
import type { Kit } from '../kit';
import type { Skin } from '../../core/bones';
import { bow, coil, daisy, furred, hat, leaf, lerp, pompon, rose, Spot, TAU, V } from './fit';

/** A felt cone that has been slept on: a bent line with its width along it, folds where it bends. */
function cone(s: Spot, channel: string, line: [number, number, number][], wide: number[]): Vector3[] {
  const at = (f: number) => { const v = f * (wide.length - 1), i = Math.min(wide.length - 2, Math.floor(v)); return lerp(wide[i], wide[i + 1], v - i); };
  const p = line.map((e) => s.at(...e)), n = 30, c = Array.from({ length: n + 1 }, (_, i) => { const f = (i / n) * (p.length - 1), j = Math.min(p.length - 2, Math.floor(f)), t = f - j, [a, b, d, e] = [p[Math.max(0, j - 1)], p[j], p[j + 1], p[Math.min(p.length - 1, j + 2)]]; return V(0, 0, 0).addScaledVector(a, -0.5 * t + t * t - 0.5 * t ** 3).addScaledVector(b, 1 - 2.5 * t * t + 1.5 * t ** 3).addScaledVector(d, 0.5 * t + 2 * t * t - 1.5 * t ** 3).addScaledVector(e, -0.5 * t * t + 0.5 * t ** 3); });
  s.line(channel, c, (f) => at(f) * (1 - 0.075 * Math.exp(-(((f - 0.36) / 0.028) ** 2)) - 0.09 * Math.exp(-(((f - 0.56) / 0.028) ** 2))), { cols: 20, up: V(0, 0, 1) });
  return c;
}
/** A buckle with its tongue on a hat band, in front. */
function clasp(s: Spot, channel: string, r: number, y: number, w: number, h: number, a = 0): void {
  const P = (u: number, v: number): [number, number, number] => { const q = a + (u * w) / r; return [Math.sin(q) * r, y + v * h, Math.cos(q) * r]; };
  s.cord(channel, [P(-1, -1), P(0, -1), P(1, -1), P(1, 0), P(1, 1), P(0, 1), P(-1, 1), P(-1, 0)], 0.05, { closed: true, cols: 6 });
  s.cord(channel, [P(-1, 0), P(0, 0), P(0.8, 0)], 0.035, { cols: 5 });
}
const wreath = (s: Spot, vine: string, y: number, r: number): void => { for (const t of [0, 1, 2]) s.hoop(vine, (a) => [r + 0.075 * Math.cos(a * 5 + (t * TAU) / 3), y + 0.075 * Math.sin(a * 5 + (t * TAU) / 3)], 0.06, { n: 60, cols: 5 }); };

registerWear(
  {
    id: 'strawhat', label: 'Straw hat', slot: 'head', about: 'A sun hat of plaited straw with a ribbon, its brim gone soft and frayed.',
    channels: { straw: { kind: 'straw', color: '#dfbd6a' }, plait: { kind: 'braid', color: '#c49a48' }, ribbon: { kind: 'cloth', color: '#a83a3a' } },
    not: ['chicken', 'hippo', 'horse', 'panda', 'pig', 'rabbit', 'bear', 'boar', 'butterfly', 'turtle', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -4, z: -3 }), h = Math.max(0.82, s.dome + 0.3), wave = (p: Vector3) => { const r = Math.hypot(p.x, p.z), o = Math.max(0, r - 1.05); p.y += o * (0.1 * Math.sin(Math.atan2(p.x, p.z) * 3 + 0.6) - 0.16 * Math.abs(p.x / (r || 1))) + 0.1 * o * o * (p.z > 0 ? 1 : 0); p.y = Math.max(p.y, s.over(p.x, p.z) + (p.y > -0.04 - o * 0.1 ? 0.05 : 0)); };
      s.lathe('straw', [[0, h], [0.4, h - 0.015], [0.72, h - 0.06], [0.88, h - 0.17], [0.95, h * 0.55], [1.02, 0.08], [1.1, 0.02], [1.5, -0.02], [1.95, -0.09], [2.02, -0.12], [1.95, -0.15], [1.5, -0.08], [1.1, -0.05], [0.95, -0.03]], { cols: 36, warp: wave });
      // the plait is sewn round and round, and its last turn is thicker
      for (const [r, y, w] of [[1.28, 0.012, 0.026], [1.52, -0.012, 0.026], [1.76, -0.048, 0.026], [2.0, -0.115, 0.06], [0.79, h - 0.09, 0.035]]) s.hoop('plait', (a) => { const p = V(Math.sin(a) * r, y, Math.cos(a) * r); wave(p); return [r, p.y]; }, w, { n: 44, cols: 5 });
      for (let i = 0; i < 13; i++) { const a = i * 2.39996, r = 2.0, p = V(Math.sin(a) * r, -0.11, Math.cos(a) * r); wave(p); const o = s.way(Math.sin(a + 0.5 * Math.sin(i * 3)), 0.12 * Math.sin(i * 5), Math.cos(a + 0.5 * Math.sin(i * 3))); k.lock(s.at(p.x, p.y, p.z), o, { len: s.r * (0.2 + 0.09 * Math.sin(i * 7)), wide: s.r * 0.025, thick: 0.8, points: 3, skin: s.skin, sink: 'straw' }); }
      s.lathe('ribbon', [[0.985, 0.42], [1.02, 0.4], [1.075, 0.08], [1.04, 0.05]], { cols: 30 });
      const q = -1.15, n = s.way(Math.sin(q), 0.1, Math.cos(q));
      bow(k, 'ribbon', s.at(Math.sin(q) * 1.04, 0.24, Math.cos(q) * 1.04), n, s.way(0, 1, 0), s.r * 0.5, s.skin as Skin, { ends: 1.2 });
    },
  },
  {
    id: 'tophat', label: 'Top hat', slot: 'head', about: 'A stovepipe of brushed felt with a satin band, a buckle and a ticket for a race long run.',
    channels: { felt: { kind: 'felt', color: '#2f2c34' }, band: { kind: 'cloth', color: '#7c2f3a' }, metal: { kind: 'metal', color: '#cfae5e' }, ticket: { kind: 'plastic', color: '#eee2c4' } },
    not: ['bear', 'duck', 'fish', 'octopus', 'rabbit', 'snake', 'songbird', 'spider', 'bat', 'dragon', 'griffin', 'panda', 'parrot', 'penguin', 'pigeon', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -3, z: -6 }), h = 1.75 + s.dome * 0.4, roll = (p: Vector3) => { const r = Math.hypot(p.x, p.z); if (r > 1.05) p.y += (r - 1.05) * (0.75 * Math.pow(Math.abs(p.x / r), 2) - 0.12), (p.y = Math.max(p.y, s.over(p.x, p.z) + 0.02)); };
      s.lathe('felt', [[0, h - 0.02], [0.6, h], [1.03, h - 0.01], [1.1, h - 0.06], [1.06, h - 0.2], [0.95, h * 0.62], [0.93, h * 0.35], [1.0, 0.1], [1.06, 0.02], [1.35, 0.0], [1.6, -0.03], [1.66, -0.07], [1.6, -0.1], [1.35, -0.06], [1.06, -0.05], [0.95, -0.03]], { cols: 34, warp: roll });
      s.hoop('band', (a) => { const p = V(Math.sin(a) * 1.64, -0.06, Math.cos(a) * 1.64); roll(p); return [1.64, p.y]; }, 0.045, { n: 40 });
      s.lathe('band', [[0.95, 0.52], [0.99, 0.5], [1.03, 0.12], [1.0, 0.09]], { cols: 30 });
      clasp(s, 'metal', 1.04, 0.31, 0.2, 0.2);
      // the ticket is stuck in the band
      const a = 0.95, t = s.turn({ y: (a * 180) / Math.PI, to: [0, 0, 0] });
      for (const sg of [1, -1]) k.cord('ticket', [t.at(-0.02, 0.3, 1.04), t.at(0.03, 0.55, 1.05), t.at(0.1, 0.86, 1.03)], [s.r * 0.17, s.r * 0.022], s.skin as Skin, { cols: 8, up: t.way(1, 0, 0).multiplyScalar(sg) });
    },
  },
  {
    id: 'bobblehat', label: 'Bobble hat', slot: 'head', about: 'A knitted cap with a turned-up cuff and a pompon that is too big for it.',
    channels: { knit: { kind: 'knit', color: '#2f6f8f' }, stripe: { kind: 'knit', color: '#efe2c4' }, pompon: { kind: 'knit', color: '#d9553b' } },
    not: ['bear', 'penguin', 'dragon', 'duck', 'panda', 'parrot', 'pigeon', 'songbird', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -6 }), h = Math.max(1.12, s.dome + 0.35), rib = (n: number, d: number) => (p: Vector3, a: number) => { const g = 1 + d * Math.cos(a * n); p.x *= g; p.z *= g; };
      s.lathe('knit', [[0, h], [0.22, h - 0.02], [0.5, h - 0.12], [0.78, h - 0.32], [0.95, h - 0.6], [1.02, 0.4], [1.03, 0.1], [0.95, 0]], { cols: 40, warp: rib(20, 0.012) });
      for (const [r, y] of [[0.86, h - 0.42], [0.985, h - 0.62]]) s.hoop('stripe', () => [r + 0.03, y], [0.05, 0.075], { n: 36, up: s.way(0, 1, 0) });
      // the cuff, turned up and ribbed
      s.lathe('stripe', [[1.02, 0.42], [1.1, 0.43], [1.16, 0.36], [1.18, 0.16], [1.15, -0.06], [1.06, -0.12], [0.98, -0.06]], { cols: 60, warp: rib(20, 0.022) });
      pompon(s, 'pompon', [0, h + 0.27, -0.02], 0.44);
    },
  },
  {
    id: 'wintercap', label: 'Winter cap', slot: 'head', about: 'Red felt trimmed with white fur, its tip fallen over to one side by its bobble.',
    channels: { felt: { kind: 'felt', color: '#b52f33' }, fur: { kind: 'fur', color: '#f4efe4' } },
    not: ['pterosaur'],
    build(k) {
      const s = hat(k, { x: -4 }), d = Math.max(0, s.dome - 0.35), c = cone(s, 'felt', [[0, 0, 0], [0, 0.55 + d, -0.02], [0.06, 1.05 + d, -0.1], [0.3, 1.42 + d, -0.24], [0.72, 1.44 + d, -0.38], [1.08, 1.12 + d, -0.46], [1.26, 0.68 + d, -0.46]], [1.02, 0.98, 0.82, 0.58, 0.4, 0.26, 0.14]), m = s.m.clone().invert(), t = V(0, 0, 0).copy(c[c.length - 1]).applyMatrix4(m);
      pompon(s, 'fur', [t.x, t.y - 0.12, t.z], 0.3, 34);
      const n = 26, P = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return s.at(Math.sin(a) * 1.05, 0.06, Math.cos(a) * 1.05); }), W = P.map((_, i) => { const a = (i / n) * TAU; return s.way(Math.sin(a), 0.25, Math.cos(a)); });
      s.hoop('fur', () => [1.05, 0.06], 0.23, { n: 30, cols: 9 });
      furred(k, 'fur', P, W, s.r * 0.3, () => s.skin as Skin);
    },
  },
  {
    id: 'flowercrown', label: 'Flower crown', slot: 'head', about: 'Daisies, roses and leaves on three stems plaited into a ring.',
    channels: { vine: { kind: 'braid', color: '#6b7f3a' }, leaf: { kind: 'cloth', color: '#4f8a45' }, petal: { kind: 'cloth', color: '#f7f0df' }, middle: { kind: 'cloth', color: '#e7ad33' }, rose: { kind: 'cloth', color: '#d8586f' }, bell: { kind: 'cloth', color: '#7d7fc4' } },
    not: ['duck', 'hippo', 'rhino', 'sheep', 'deer', 'antelope', 'dog', 'goat', 'griffin', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: 6, size: 1.08 }), y = Math.max(0.08, s.dome * 0.35), sk = s.skin as Skin;
      wreath(s, 'vine', y, 1.04);
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, o = s.way(Math.sin(a), 0.5, Math.cos(a)), at = (q: number, r = 1.13, h = 0.1) => s.at(Math.sin(a + q) * r, y + h, Math.cos(a + q) * r);
        if (i % 3 === 0) rose(k, 'rose', at(0, 1.08), o, s.r * 0.3, sk, i * 40);
        else if (i % 3 === 1) daisy(k, 'petal', 'middle', at(0), o, s.r * 0.34, sk, { turn: i * 17 });
        else daisy(k, 'bell', 'middle', at(0), o, s.r * 0.27, sk, { petals: 5, wide: 0.34, cup: 26, turn: i * 23 });
        for (const q of [0.3, 0.42]) { const l = a + q, up = q < 0.4 ? 0.75 : -0.35; leaf(k, 'leaf', s.at(Math.sin(l) * 1.08, y, Math.cos(l) * 1.08), s.way(Math.sin(l + 0.5), up, Math.cos(l + 0.5)), s.way(Math.sin(l), 0.3, Math.cos(l)), s.r * 0.42, sk); }
      }
    },
  },
  {
    id: 'goldcrown', label: 'Crown', slot: 'head', about: 'A heavy crown with five points, a velvet cap in it and a rim of spotted fur.',
    channels: { gold: { kind: 'metal', color: '#dcae3c' }, velvet: { kind: 'felt', color: '#84233c' }, fur: { kind: 'fur', color: '#f3ecdd' }, spot: { kind: 'fur', color: '#2f2a2a' }, jewel: { kind: 'plastic', color: '#2f8f7a' }, ruby: { kind: 'plastic', color: '#c4304a' } },
    not: ['bee', 'cat', 'chicken', 'cow', 'duck', 'fish', 'frog', 'jellyfish', 'lion', 'whale', 'ant', 'butterfly', 'dragon', 'dragonfly', 'flamingo', 'griffin', 'ostrich', 'peacock', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -3, z: 4 }), n = 5, tall = (a: number) => { const f = ((((a * n) / TAU) % 1) + 1) % 1, t = Math.abs(f * 2 - 1); return 0.48 + 0.55 * Math.pow(t, 1.5) + 0.12 * Math.exp(-(((t - 0.0) / 0.2) ** 2)); };
      const wall = (r: number, side: number) => s.lathe('gold', side > 0 ? [[1.15, 1], [1.1, 0.75], [1.06, 0.5], [1.03, 0.25], [1.02, 0]] : [[r, 0], [r + 0.01, 0.25], [r + 0.04, 0.5], [r + 0.08, 0.75], [1.15, 1]], { cols: 70, warp: (p, a) => { p.y = 0.08 + p.y * tall(Math.PI / 2 - a); } });
      wall(1.02, 1);
      wall(0.96, -1);
      s.hoop('gold', (a) => [1.165, 0.09 + tall(a)], 0.04, { n: 80, cols: 6 });
      for (const [y, w] of [[0.2, 0.035], [0.46, 0.03]]) s.hoop('gold', () => [1.05 + y * 0.06, y], w, { n: 36, cols: 6 });
      s.lathe('velvet', [[0, 0.78], [0.35, 0.76], [0.7, 0.62], [0.9, 0.42], [0.97, 0.2], [0.9, 0.05]].map(([r, y]) => [r, Math.max(y, y + s.dome - 0.5)] as [number, number]), { cols: 30, warp: (p, a) => { const g = 1 - 0.05 * Math.abs(Math.sin(a * 4)); p.x *= g; p.z *= g; p.y *= 1 + 0.05 * Math.abs(Math.cos(a * 4)); } });
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU, b = (i / n) * TAU, P = (q: number, r: number, y: number): [number, number, number] => [Math.sin(q) * r, y, Math.cos(q) * r];
        s.ball('gold', P(b, 1.18, 0.09 + tall(b) + 0.09), 0.115, { rows: 6, cols: 10 });
        s.ball(i % 2 ? 'ruby' : 'jewel', P(b, 1.09, 0.36), [0.12, 0.16, 0.07], { rows: 6, cols: 8, y: (b * 180) / Math.PI });
        s.ball(i % 2 ? 'jewel' : 'ruby', P(a, 1.08, 0.33), [0.08, 0.08, 0.05], { rows: 5, cols: 8, y: (a * 180) / Math.PI });
      }
      const m = 28, R = Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU; return s.at(Math.sin(a) * 1.05, 0.03, Math.cos(a) * 1.05); }), W = R.map((_, i) => { const a = (i / m) * TAU; return s.way(Math.sin(a), 0.1, Math.cos(a)); });
      s.hoop('fur', () => [1.05, 0.03], 0.15, { n: 32, cols: 9 });
      furred(k, 'fur', R, W, s.r * 0.17, () => s.skin as Skin);
      for (let i = 0; i < 9; i++) { const a = ((i + 0.3) / 9) * TAU; k.lock(s.at(Math.sin(a) * 1.2, 0.12, Math.cos(a) * 1.2), s.way(Math.sin(a) * 0.4, -1, Math.cos(a) * 0.4), { len: s.r * 0.2, wide: s.r * 0.055, thick: 0.6, belly: 0.7, points: 4, skin: s.skin, sink: 'spot' }); }
    },
  },
  {
    id: 'bobbleband', label: 'Bobble band', slot: 'head', about: 'A hair band with two sprung bobbles that never quite keep still.',
    channels: { band: { kind: 'plastic', color: '#3c4a7a' }, spring: { kind: 'metal', color: '#c7ccd2' }, bobble: { kind: 'knit', color: '#e8743b' }, star: { kind: 'plastic', color: '#f5d24e' } },
    not: ['pterosaur'],
    build(k) {
      const a = k.crown(), s = hat(k), R = 1.04;
      // over the head from side to side, its ends behind the ears
      const pts = Array.from({ length: 15 }, (_, i) => { const q = ((i / 14) * 2 - 1) * 1.75, p = s.at(Math.sin(q) * R * 1.02, Math.cos(q) * R * 0.95 - 0.35 + s.dome * 0.4, 0), on = k.flesh.onto(p, true); return p.distanceTo(on.p) < s.r * 0.6 || i === 0 || i === 14 ? on.p.addScaledVector(on.n, s.r * 0.07) : p; });
      const c = pts.map((p, i) => (i && i < 14 ? p.clone().lerp(pts[i - 1].clone().add(pts[i + 1]).multiplyScalar(0.5), 0.5) : p));
      s.line('band', c, [0.17, 0.06], { cols: 9, up: a.ahead.clone() });
      for (const x of [1, -1]) {
        const root = c[7 + x * 3].clone(), way = s.way(x * 0.36, 1, 0.05), tip = root.clone().addScaledVector(way, s.r * 1.35);
        s.line('spring', coil(root, tip, s.r * 0.11, 7, s.way(0, 0, 1)), 0.028, { cols: 5 });
        k.bead('band', root, s.r * 0.15, s.skin, { rows: 5, cols: 8 });
        const t = new Spot(k, s.m.clone().setPosition(tip), s.r, s.skin);
        pompon(t, 'bobble', [0, 0.2, 0], 0.34, 34);
        // a star sits on each
        for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU; k.lock(t.at(0, 0.2, 0.31), t.way(Math.sin(q), Math.cos(q), 0.12), { len: s.r * 0.27, wide: s.r * 0.085, thick: 0.45, belly: 0.12, points: 3, flat: t.way(Math.cos(q), -Math.sin(q), 0), skin: s.skin, sink: 'star' }); }
      }
    },
  },
  {
    id: 'propellercap', label: 'Propeller cap', slot: 'head', about: 'A cap in two colours with a peak and a propeller. It has not lifted anybody yet.',
    channels: { cloth: { kind: 'cloth', color: '#c93f3a' }, other: { kind: 'cloth', color: '#f0c541' }, peak: { kind: 'cloth', color: '#33608f' }, blade: { kind: 'plastic', color: '#4aa35d' }, metal: { kind: 'metal', color: '#c2c6cb' } },
    not: ['ant', 'bee', 'butterfly', 'dragonfly', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -3 }), h = Math.max(0.72, s.dome + 0.16), prof: [number, number][] = [[0.02, h], [0.3, h - 0.03], [0.6, h - 0.14], [0.84, h - 0.33], [0.98, h - 0.55], [1.03, 0.04], [0.98, -0.05]];
      // six gores, sewn with a cord
      for (let i = 0; i < 6; i++) {
        s.lathe(i % 2 ? 'other' : 'cloth', prof, { cols: 6, arc: [(i / 6) * TAU, ((i + 1) / 6) * TAU] });
        const a = (i / 6) * TAU;
        s.cord('peak', prof.slice(0, 6).map(([r, y]) => [Math.cos(a) * (r + 0.005), y + 0.005, Math.sin(a) * (r + 0.005)]), 0.028, { cols: 5 });
      }
      s.hoop('peak', () => [1.03, 0.0], [0.05, 0.075], { n: 34, up: s.way(0, 1, 0) });
      const peak = (lift: number): Vector3[][] => Array.from({ length: 6 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const q = ((j / 12) * 2 - 1) * 1.05, v = i / 5, r = 1.0 + v * 0.72 * Math.sqrt(Math.max(0, 1 - (q / 1.12) ** 2)); return s.at(Math.sin(q) * r, 0.02 + lift - 0.16 * v * v + 0.1 * v * (1 - Math.abs(q)), Math.cos(q) * r); }));
      k.cloth('peak', peak(0), { off: -1, even: 0, thick: s.r * 0.06, skin: () => s.skin as Skin, press: false });
      s.cord('metal', [[0, h - 0.02, 0], [0, h + 0.2, 0], [0, h + 0.36, 0]], 0.045);
      s.ball('metal', [0, h + 0.02, 0], [0.15, 0.06, 0.15], { rows: 4, cols: 10 });
      s.ball('metal', [0, h + 0.38, 0], 0.095, { rows: 6, cols: 10 });
      for (const x of [1, -1]) s.turn({ y: 24, to: [0, h + 0.36, 0] }).ball('blade', [x * 0.5, 0, 0], [0.5, 0.035, 0.17], { rows: 6, cols: 12, x: x * 24, warp: (p) => { p.z *= 0.45 + 0.6 * (0.5 + 0.5 * p.x * x); } });
    },
  },
  {
    id: 'chefhat', label: 'Cook\'s hat', slot: 'head', about: 'Tall, white and starched, with a hundred pleats. One is said to stand for every way to cook an egg.',
    channels: { linen: { kind: 'cloth', color: '#f4f0e6' }, band: { kind: 'cloth', color: '#e3dccb' }, seam: { kind: 'cloth', color: '#5d7f9c' } },
    not: ['octopus', 'pig', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -5, z: 4 }), d = Math.max(0, s.dome - 0.6), pleat = (p: Vector3, a: number) => { const y = p.y - d, f = Math.min(1, Math.max(0, (y - 0.5) / 0.5)), g = 1 - 0.085 * f * Math.abs(Math.sin(a * 9)); p.x *= g; p.z *= g; p.y += 0.05 * f * Math.sin(a * 2 + 1); p.x += 0.14 * f * f; };
      s.lathe('linen', [[0, 1.5], [0.4, 1.56], [0.85, 1.58], [1.2, 1.46], [1.34, 1.24], [1.28, 0.98], [1.12, 0.74], [1.0, 0.56], [0.97, 0.5]].map(([r, y]) => [r, y + d] as [number, number]), { cols: 72, warp: pleat });
      s.lathe('band', [[1.0, 0.6 + d], [1.045, 0.58 + d], [1.05, 0.3], [1.05, 0.02], [1.0, -0.03]], { cols: 30 });
      for (const y of [0.06, 0.53 + d]) s.hoop('seam', () => [1.05, y], 0.022, { n: 34, cols: 5 });
      s.cord('seam', [[0.02, 0.05, -1.055], [0.03, 0.3, -1.06], [0.02, 0.55 + d, -1.055]], 0.022, { cols: 5 });
    },
  },
  {
    id: 'piratehat', label: 'Captain\'s cocked hat', slot: 'head', about: 'Its brim is cocked on three sides and edged with braid; the badge is what was left of a good dinner.',
    channels: { felt: { kind: 'felt', color: '#33303a' }, braid: { kind: 'braid', color: '#d1a848' }, bone: { kind: 'plastic', color: '#efe7d2' }, plume: { kind: 'hair', color: '#c4473f' } },
    not: ['crab', 'parrot', 'pigeon', 'songbird', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -2, z: -3 }), h = Math.max(0.78, s.dome + 0.22), cock = (p: Vector3) => {
        // three corners: one ahead and two behind; between them the brim stands up against the crown
        const r = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z), o = Math.max(0, r - 1.04), c = 0.5 + 0.5 * Math.cos(a * 3 + Math.PI), g = r > 1.04 ? (1.04 + o * lerp(0.98, 0.3, c)) / r : 1;
        p.x *= g; p.z *= g; p.y += o * lerp(0.12, 1.05, c);
        p.y = Math.max(p.y, s.over(p.x, p.z));
      };
      s.lathe('felt', [[0, h], [0.4, h - 0.02], [0.75, h - 0.1], [0.94, h - 0.28], [1.0, 0.2], [1.04, 0.02], [1.35, 0.03], [1.7, 0.05], [1.92, 0.05], [1.96, 0.02], [1.92, -0.02], [1.7, -0.02], [1.35, -0.03], [1.04, -0.05], [0.95, -0.02]], { cols: 54, warp: cock });
      s.hoop('braid', (a) => { const p = V(Math.sin(a) * 1.95, 0.03, Math.cos(a) * 1.95); cock(p); return [Math.hypot(p.x, p.z), p.y]; }, 0.055, { n: 66, cols: 7 });
      // a fish that has been eaten, on the side that is cocked behind the left corner
      const b = s.turn({ y: 60 }), z = 1.4, y = 0.52, P = (x: number, v: number): [number, number, number] => [x, y + v, z + 0.03 + v * 0.16 - x * x * 0.14];
      b.cord('bone', [P(-0.42, 0), P(-0.1, 0.03), P(0.25, 0)], 0.035, { cols: 5 });
      for (const x of [-0.26, -0.1, 0.06]) b.cord('bone', [P(x - 0.07, 0.17 + x * 0.06), P(x, 0.02), P(x - 0.07, -0.15 - x * 0.06)], 0.025, { cols: 5 });
      b.ball('bone', P(0.36, 0), [0.17, 0.135, 0.06], { rows: 6, cols: 10 });
      b.ball('felt', [P(0.4, 0.03)[0], P(0.4, 0.03)[1], P(0.4, 0.03)[2] + 0.055], 0.035, { rows: 4, cols: 6 });
      for (const v of [1, -1]) b.cord('bone', [P(-0.42, 0), P(-0.5, 0.07 * v), P(-0.62, 0.16 * v)], 0.04, { cols: 5 });
      // the plume curls out of the other side
      const f = s.turn({ y: -62 }), spine = [[0, 0.3, 1.12], [0.1, 0.85, 1.22], [0.3, 1.25, 1.1], [0.62, 1.42, 0.82], [0.9, 1.3, 0.52]] as [number, number, number][];
      f.cord('bone', spine, (t) => 0.035 * (1 - t * 0.7), { cols: 5 });
      for (let i = 0; i < 22; i++) { const t = 0.12 + (i / 22) * 0.86, v = t * 4, j = Math.min(3, Math.floor(v)), A = V(...spine[j]), B = V(...spine[j + 1]), q = A.clone().lerp(B, v - j), d = B.clone().sub(A).normalize(); for (const sd of [1, -1]) k.lock(f.at(q.x, q.y, q.z), f.way(d.x * 0.9, d.y * 0.9 - 0.25, d.z * 0.9 + 0).add(f.way(0.25 * sd, 0, 0.95 * sd)), { len: s.r * (0.42 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.7))), wide: s.r * 0.075, thick: 0.3, droop: 0.35, belly: 0.5, points: 4, skin: s.skin, sink: 'plume' }); }
    },
  },
  {
    id: 'witchhat', label: 'Pointed hat', slot: 'head', about: 'A black pointed hat with a crooked tip, a patch and a buckle, for brewing in the rain.',
    channels: { felt: { kind: 'felt', color: '#3a3346' }, band: { kind: 'leather', color: '#7b4a9a' }, metal: { kind: 'metal', color: '#d3b052' }, patch: { kind: 'check', color: '#7d8f4c' }, stitch: { kind: 'cloth', color: '#e8dfc6' } },
    not: ['cat', 'bat', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: -7, z: 3 }), d = Math.max(0, s.dome - 0.5), sk = s.skin as Skin;
      cone(s, 'felt', [[0, -0.04, 0], [0, 0.6 + d, -0.03], [-0.02, 1.2 + d, -0.12], [-0.14, 1.75 + d, -0.3], [-0.4, 2.1 + d, -0.55], [-0.62, 2.05 + d, -0.95], [-0.5, 1.8 + d, -1.2]], [1.0, 0.86, 0.68, 0.48, 0.32, 0.18, 0.04]);
      const wave = (p: Vector3) => { const r = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z); p.y += Math.max(0, r - 1) * (0.17 * Math.sin(a * 3 + 0.9) + 0.1 * Math.sin(a * 5) - 0.12 * Math.max(0, p.z / (r || 1))); p.y = Math.max(p.y, s.over(p.x, p.z) + (p.y > -0.03 ? 0.05 : 0)); };
      s.lathe('felt', [[0.9, 0.05], [1.25, 0.06], [1.7, 0.03], [2.08, -0.05], [2.13, -0.09], [2.06, -0.12], [1.7, -0.05], [1.25, -0.02], [0.9, -0.05]], { cols: 44, warp: wave });
      s.lathe('band', [[0.95, 0.44], [0.975, 0.43], [1.045, 0.08], [1.0, 0.05]], { cols: 28 });
      clasp(s, 'metal', 1.03, 0.25, 0.22, 0.21);
      const t = s.turn({ y: 66 }), P = (x: number, y: number): [number, number, number] => [x, y + d, lerp(0.87, 0.69, (y - 0.6) / 0.6) - x * x * 0.55];
      k.cloth('patch', Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => t.at(...P(-0.2 + 0.1 * j + 0.03 * (i - 2), 0.72 + 0.1 * i)))), { off: -1, even: 0, thick: s.r * 0.035, skin: () => sk, press: false });
      for (const [x, y, u, v] of [[-0.24, 0.8, 0.1, 0], [-0.21, 1.0, 0.1, 0.02], [0.17, 0.8, 0.1, 0], [0.2, 1.0, 0.1, 0.02], [-0.08, 0.68, 0, 0.09], [0.08, 0.68, 0, 0.09], [-0.03, 1.08, 0, 0.09], [0.12, 1.08, 0, 0.09]]) { const [a, b] = [P(x, y), P(x + u, y + v)]; a[2] += 0.05; b[2] += 0.05; t.cord('stitch', [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.01], b], 0.018, { cols: 4 }); }
    },
  },
  {
    id: 'halo', label: 'Halo', slot: 'head', about: 'It floats over the head by itself; the wire is only there for the photograph.',
    channels: { light: { kind: 'glow', color: '#ffe58a' }, wire: { kind: 'metal', color: '#c9c4b4' } },
    not: ['pterosaur'],
    build(k) {
      const s = hat(k, { bare: true, x: 5, z: -5 }), y = s.dome + 0.95;
      s.hoop('light', () => [0.98, y], [0.12, 0.085], { n: 36, cols: 9 });
      s.cord('wire', [[0, s.dome * 0.7, -0.55], [0, s.dome + 0.4, -1.02], [0, y - 0.02, -0.98]], 0.022, { cols: 5 });
    },
  },
  {
    id: 'unicornhorn', label: 'Horn on a band', slot: 'head', about: 'A twisted horn on a ribbon with two paper roses. Nobody asks.',
    channels: { horn: { kind: 'plastic', color: '#f0e3c0' }, groove: { kind: 'metal', color: '#dcb65a' }, band: { kind: 'cloth', color: '#d984a8' }, rose: { kind: 'cloth', color: '#8fb8d8' }, leaf: { kind: 'cloth', color: '#5f9a5a' } },
    not: ['rhino', 'pterosaur'],
    build(k) {
      const s = hat(k, { x: 16, size: 0.9 }), h = 2.1, d = s.dome, sk = s.skin as Skin;
      s.lathe('horn', [[0.03, h + d], [0.1, h * 0.82 + d], [0.17, h * 0.6 + d], [0.24, h * 0.38 + d], [0.31, h * 0.16 + d], [0.37, d - 0.05], [0.38, d - 0.4]], { cols: 14 });
      const n = 70;
      s.line('groove', Array.from({ length: n + 1 }, (_, i) => { const f = i / n, q = f * 5.5 * TAU, r = lerp(0.36, 0.05, f); return s.at(Math.cos(q) * r, d - 0.02 + f * h * 0.97, Math.sin(q) * r); }), (f) => 0.055 * (1 - f * 0.65), { cols: 6 });
      s.hoop('band', () => [0.4, d - 0.02], 0.09, { n: 20 });
      // the ribbon goes down both sides of the head and under it
      const a = k.crown(), P = Array.from({ length: 13 }, (_, i) => { const q = ((i / 12) * 2 - 1) * 1.9, p = s.at(Math.sin(q) * 1.1, Math.cos(q) * 1.05 - 0.3 + d * 0.6, 0.02), on = k.flesh.onto(p, true); return on.p.addScaledVector(on.n, s.r * 0.035); });
      s.line('band', P, [0.13, 0.035], { cols: 8, up: a.ahead.clone() });
      for (const x of [1, -1]) { const p = P[6 + x * 2], o = s.way(x * 0.75, 0.6, 0.35); rose(k, 'rose', p, o, s.r * 0.33, sk, x * 30); for (const t of [0.6, -0.7]) leaf(k, 'leaf', p, s.way(x * 0.6, -0.5 + 0.2 * t, t), o, s.r * 0.42, sk); }
    },
  },
);
