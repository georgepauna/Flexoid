import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { registerWear } from '../types';
import type { Anchor, Kit, RingPoint } from '../kit';
import { bow, core, daisy, facing, jingle, leaf, type Neck, onRibs, room, round, square, TAU, V } from './fit';

/** A band laid round the neck (`Kit.strap`, lying on it; `a` its place if not the collar's), and where its front is. `down` moves it along the neck, in half widths of it. */
export function band(k: Kit, channel: string, o: { wide: number; thick: number; down?: number; round?: boolean; off?: number; cols?: number; a?: Anchor }): Neck {
  const a = o.a ?? k.collar(), c = a.at.clone().addScaledVector(a.ahead, -(o.down ?? 0) * a.r);
  return round(k, k.strap(channel, c, a.ahead, { wide: o.wide * a.r, thick: o.thick * a.r, off: (o.off ?? 0.02) * a.r, round: o.round, lie: true, skin: k.neckAt, cols: o.cols, ...(o.a ? {} : k.throat()) }), a);
}
/** The way out of a front place for a thing that is to be seen: not straight down under a neck that goes ahead. */
export const outward = (e: RingPoint): Vector3 => e.n.clone().add(V(0, 0.3 * Math.max(0, -e.n.y), 0.55 * Math.max(0, -e.n.y))).normalize();
/** Points down the body from a place, on it or clear of it: what hangs there. `len` long, leaning back by `lean`. */
export function hang(k: Kit, from: Vector3, len: number, n: number, off: number, lean = V(0, -1, 0)): Vector3[] {
  const out = [from.clone()], d = lean.clone().normalize();
  for (let i = 1; i <= n; i++) {
    const p = out[i - 1].clone().addScaledVector(d, len / n), q = k.flesh.onto(p, true), h = p.clone().sub(q.p).dot(q.n);
    // (it falls straight where nothing is under it, and lies on what is)
    out.push(h < off ? q.p.addScaledVector(q.n, off) : p);
  }
  return out;
}
/** A strip of cloth along points, `w` wide at each, and how it is turned (`side` the way across it). */
function strip(k: Kit, channel: string, line: Vector3[], side: (i: number) => Vector3, w: (f: number) => number, o: { off: number; thick: number; keep?: number; cols?: number; hem?: string }): Vector3[][] {
  const c = o.cols ?? 6, n = line.length - 1;
  return k.cloth(channel, line.map((p, i) => Array.from({ length: c + 1 }, (_, j) => p.clone().addScaledVector(side(i), ((j / c) * 2 - 1) * w(i / n)))), { off: o.off, thick: o.thick, even: 2, keep: o.keep ?? 1, skin: k.neckAt, hem: o.hem });
}

registerWear(
  {
    id: 'bowtie', label: 'Bow tie', slot: 'neck', about: 'A silk bow tie on a buttoned band, tied by itself and a little crooked.',
    channels: { silk: { kind: 'cloth', color: '#8e2f45' }, edge: { kind: 'cloth', color: '#e2c26a' }, band: { kind: 'cloth', color: '#f0ead9' }, button: { kind: 'plastic', color: '#d9c48c' } },
    not: ['butterfly', 'cat', 'dog', 'fish', 'flamingo', 'frog', 'giraffe', 'octopus', 'penguin', 'pig', 'snake', 'songbird', 'spider', 'snail', 'ant', 'bat', 'bee', 'boar', 'camel', 'dragonfly', 'ostrich', 'parrot', 'peacock', 'pigeon', 'turtle'],
    build(k) {
      const b = band(k, 'band', { wide: 0.26, thick: 0.05 }), f = b.at(0), n = outward(f);
      bow(k, 'silk', f.p.clone().addScaledVector(n, b.r * 0.02), n, square(V(0.08, 1, 0), n), b.r * 0.86, b.skin(f.p), { ends: 0, edge: 'edge', wide: 1.1 });
      for (const t of [0.47, 0.53]) { const e = b.at(t); facing(k, e.p, e.n, b.d, b.r * 0.07, b.skin(e.p)).lathe('button', [[0, 0.3], [0.6, 0.32], [0.8, 0.5], [1, 0.4], [1, 0]], { cols: 12 }); }
    },
  },
  {
    id: 'scarf', label: 'Woollen scarf', slot: 'neck', about: 'Knitted too long on purpose: twice round, and an end down each side.',
    channels: { knit: { kind: 'knit', color: '#c8643a' }, stripe: { kind: 'knit', color: '#f0e2c0' }, fringe: { kind: 'knit', color: '#3f7486' } },
    not: ['bear', 'bee', 'deer', 'duck', 'eagle', 'fox', 'frog', 'giraffe', 'hedgehog', 'mouse', 'pig', 'pigeon', 'seal', 'sheep', 'sloth', 'snail', 'snake', 'songbird', 'spider', 'starfish', 'whale', 'ant', 'antelope', 'badger', 'bat', 'butterfly', 'camel', 'centipede', 'crocodile', 'crow', 'dragon', 'dragonfly', 'goat', 'griffin', 'lizard', 'owl', 'panda', 'parrot', 'penguin', 'raccoon', 'squirrel', 'wolf'],
    build(k) {
      const a = k.collar(), t = a.r * 0.13;
      band(k, 'knit', { wide: 0.4, thick: 0.13, round: true, down: -0.1 });
      const b = band(k, 'knit', { wide: 0.42, thick: 0.17, round: true, down: 0.2, off: 0.06 });
      // stripes across the turn that lies on top
      for (const q of [18, 90, 162, 234, 306]) k.strap('stripe', a.at.clone().addScaledVector(a.ahead, -0.2 * a.r), a.ahead, { wide: 0.43 * a.r, thick: 0.175 * a.r, off: 0.063 * a.r, round: true, lie: true, skin: k.neckAt, arc: [q - 11, q + 11], ...k.throat() });
      // it crosses itself at the back, and an end falls down each side
      const back = b.at(0.5), side = a.ahead.clone();
      for (const s of [1, -1]) {
        const e = b.at(0.5 - 0.09 * s), w = a.r * 0.29, len = a.r * (s > 0 ? 2.0 : 1.6), line = hang(k, e.p.clone().addScaledVector(e.n, t * 0.4), len, 12, t * 0.7, V(s * 0.75, -1, 0).addScaledVector(side, -0.25)), way = (i: number) => square(side, line[Math.min(12, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize());
        const out = strip(k, 'knit', line, way, (f) => w * (0.72 + 0.28 * smoothstep(0, 0.3, f)), { off: t * 0.6, thick: t * 0.62 });
        for (const i of [6, 7.5, 9, 10.5]) { const r = Math.floor(i), P = out[r].map((p, j) => p.clone().lerp(out[r + 1][j], i - r)); k.cord('stripe', P, [w * 0.17, t * 0.12], k.neckAt(P[3]), { cols: 6, up: out[r + 1][3].clone().sub(out[r][3]).normalize() }); }
        const last = out[12], prev = out[11];
        for (let j = 0; j <= 9; j++) { const f = (j / 9) * 6, i = Math.min(5, Math.floor(f)), p = last[i].clone().lerp(last[i + 1], f - i), d = last[i].clone().sub(prev[i]).normalize(); k.lock(p.clone().addScaledVector(d, -t * 0.3), d.add(V(0.1 * Math.sin(j * 3), 0, 0.12 * Math.cos(j * 2.3))), { len: a.r * (0.42 + 0.06 * Math.sin(j * 5)), wide: w * 0.13, thick: 0.8, belly: 0.75, points: 4, skin: k.neckAt(p), sink: 'fringe' }); }
      }
      facing(k, back.p, back.n, a.ahead, a.r, b.skin(back.p)).ball('knit', [0, 0.02, 0], [0.3, 0.2, 0.27], { rows: 7, cols: 12 });
    },
  },
  {
    id: 'bellribbon', label: 'Bell on a ribbon', slot: 'neck', about: 'A silk ribbon with a brass bell, so that everybody else is warned.',
    channels: { ribbon: { kind: 'cloth', color: '#2f7f78' }, brass: { kind: 'metal', color: '#dcb04a' }, dark: { kind: 'leather', color: '#2d2320' } },
    not: ['cat', 'cow', 'panda', 'rhino', 'sheep', 'snake', 'dragon', 'griffin', 'crocodile'],
    build(k) {
      const b = band(k, 'ribbon', { wide: 0.24, thick: 0.055 }), f = b.at(0), n = outward(f), s = b.skin(f.p), u = b.r * Math.max(0.4, room(k, f.p, b.r * 0.85));
      bow(k, 'ribbon', f.p, n, square(V(0, 1, 0), n), u * 0.62, s, { ends: 1.25 });
      jingle(k, 'brass', f.p.clone().addScaledVector(n, b.r * 0.2).add(V(0, -u * 0.08, 0)), u * 0.27, s, 'dark');
    },
  },
  {
    id: 'medal', label: 'Medal', slot: 'neck', about: 'First prize, on a ribbon in two colours. For what is engraved on the back.',
    channels: { ribbon: { kind: 'cloth', color: '#34589a' }, middle: { kind: 'cloth', color: '#f2ead6' }, gold: { kind: 'metal', color: '#e0b340' } },
    not: ['kangaroo', 'frog', 'crocodile'],
    build(k) {
      const b = band(k, 'ribbon', { wide: 0.28, thick: 0.045 }), f = b.at(0), n = outward(f), u = Math.max(0.4, room(k, f.p, b.r * 1.62)), w = b.r * 0.15 * Math.sqrt(u), len = b.r * 0.75 * u, L = b.at(0.075), R = b.at(-0.075), low = hang(k, f.p, len, 4, b.r * 0.07, V(0, -1, 0).addScaledVector(n, 0.15)), end = low[4];
      k.cord('middle', b.ring.map((e) => e.p.clone().addScaledVector(e.n, b.r * 0.008)), [b.r * 0.02, b.r * 0.045], b.skin, { closed: true, cols: 5, up: b.d.clone() });
      // two ends come together over the ring it hangs on
      for (const e of [L, R]) {
        const line = [0, 0.25, 0.5, 0.75, 1].map((v) => { const p = e.p.clone().lerp(end, v), q = k.flesh.onto(p, true); return p.clone().sub(q.p).dot(q.n) < b.r * 0.07 ? q.p.addScaledVector(q.n, b.r * 0.07) : p; }), across = (i: number) => square(V(0, 0, 0).crossVectors(line[Math.min(4, i + 1)].clone().sub(line[Math.max(0, i - 1)]), n), n), g = strip(k, 'ribbon', line, across, () => w, { off: b.r * 0.05, thick: b.r * 0.03, cols: 4 });
        k.cord('middle', g.map((r) => r[2]), [w * 0.34, b.r * 0.012], b.skin(end), { cols: 5, up: across(2) });
      }
      const r = b.r * 0.36 * u, c = end.clone().add(V(0, -r * 1.12, 0)), q = k.flesh.onto(c, true), h = c.clone().sub(q.p).dot(q.n), at = h < r * 0.22 ? q.p.addScaledVector(q.n, r * 0.22) : c, s = facing(k, at, n.clone().lerp(V(0, 0, 1), 0.6).normalize(), V(0, 1, 0), r, b.skin(end));
      s.lathe('gold', [[0, 0.1], [0.74, 0.1], [0.8, 0.2], [0.93, 0.22], [1, 0.12], [1, -0.1], [0.92, -0.18], [0, -0.16]], { cols: 32 });
      for (let i = 0; i < 24; i++) { const t = (i / 24) * TAU; s.ball('gold', [Math.sin(t) * 0.99, 0.02, Math.cos(t) * 0.99], 0.08, { rows: 4, cols: 6 }); }
      for (let i = 0; i < 5; i++) { const t = (i / 5) * TAU; k.lock(s.at(0, 0.12, 0), s.way(Math.sin(t), 0.02, Math.cos(t)), { len: r * 0.62, wide: r * 0.2, thick: 0.5, belly: 0.1, points: 3, flat: s.way(Math.cos(t), 0, -Math.sin(t)), skin: s.skin, sink: 'gold' }); }
      k.cord('gold', Array.from({ length: 10 }, (_, i) => { const t = (i / 10) * TAU; return s.at(Math.sin(t) * 0.17, 0, 1.12 + Math.cos(t) * 0.17); }), r * 0.05, s.skin as never, { closed: true, cols: 6 });
    },
  },
  {
    id: 'garland', label: 'Garland', slot: 'neck', about: 'A string of blossoms as thick as an arm, made for a guest.',
    channels: { petal: { kind: 'cloth', color: '#f0913f' }, other: { kind: 'cloth', color: '#f4d35c' }, middle: { kind: 'cloth', color: '#8c3f34' }, leaf: { kind: 'cloth', color: '#4c8a4a' } },
    not: ['cow', 'elephant', 'horse', 'ray', 'seahorse', 'ant'],
    build(k) {
      const a = k.collar(), b = round(k, k.strap('leaf', a.at.clone().addScaledVector(a.ahead, -a.r * 0.35), a.ahead, { wide: a.r * 0.2, thick: a.r * 0.06, lie: true, skin: k.neckAt, off: a.r * 0.02, ...k.throat() })), all = b.ring.reduce((s, e, i) => s + e.p.distanceTo(b.ring[(i + 1) % b.ring.length].p), 0), size = a.r * 0.45, n = Math.min(22, Math.max(12, Math.round(all / (size * 1.0) / 2) * 2));
      k.press(b.ring.flatMap((e) => [-0.35, 0, 0.35].map((h) => e.p.clone().addScaledVector(b.d, h * a.r))), a.r * 0.4, { nor: b.ring.flatMap((e) => [e.n, e.n, e.n]) });
      for (let i = 0; i < n; i++) {
        const f = i / n, e = b.at(f), low = Math.pow(0.5 + 0.5 * Math.cos(f * TAU), 3), zig = i % 2 ? 0.2 : -0.2, p = e.p.clone().addScaledVector(b.d, zig * a.r).addScaledVector(e.n, size * 0.2).add(V(0, -low * a.r * 0.12, 0)), o = e.n.clone().addScaledVector(b.d, zig * 1.6).normalize(), s = b.skin(e.p);
        daisy(k, i % 2 ? 'other' : 'petal', 'middle', p, o, size * (1.02 + 0.1 * Math.sin(i * 5)), s, { petals: 8, wide: 0.27, cup: 24, turn: i * 21 });
        if (i % 2) leaf(k, 'leaf', p, b.d.clone().multiplyScalar(-1).addScaledVector(e.n, 0.35), e.n, size * 1.25, s);
      }
    },
  },
  {
    id: 'ruff', label: 'Ruff', slot: 'neck', about: 'A stiff collar of starched linen, folded into eights by somebody with patience.',
    channels: { linen: { kind: 'cloth', color: '#f5f0e4' }, edge: { kind: 'braid', color: '#d8bd72' }, band: { kind: 'cloth', color: '#5b3a56' } },
    not: ['bear', 'seal', 'snail', 'panda', 'ant', 'crocodile'],
    build(k) {
      const b = band(k, 'band', { wide: 0.34, thick: 0.06 }), folds = 17, m = k.n(136), R = 0.62, rows = 4;
      // a wall that swings from side to side as it goes round, wider the further out it is
      const P = (i: number, v: number): Vector3 => { const f = i / m, e = b.at(f), w = Math.sin(f * folds * TAU), out = Math.min(1, 0.1 + v * 1.1); return e.p.clone().addScaledVector(e.n, b.r * R * v + b.r * 0.01).addScaledVector(b.d, b.r * (0.21 * out * Math.sign(w) * Math.pow(Math.abs(w), 0.7) + 0.05 * v)); };
      const skin = Array.from({ length: 24 }, (_, i) => b.skin(b.at(i / 24).p));
      k.cloth('linen', Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: m + 1 }, (_, i) => P(i, r / rows))), { off: -1, even: 0, press: false, thick: b.r * 0.012, skin: (p) => { let q = 0, d = 9; skin.forEach((_, i) => { const e = b.at(i / 24).p.distanceToSquared(p); if (e < d) (d = e), (q = i); }); return skin[q]; } });
      k.cord('edge', Array.from({ length: m }, (_, i) => P(i, 1)), b.r * 0.026, b.skin, { closed: true, cols: 5, per: 1 });
    },
  },
  {
    id: 'lead', label: 'Collar and lead', slot: 'neck', about: 'Its lead is clipped on and thrown over its back, the loop for the hand on top: it can take itself for a walk.',
    channels: { strap: { kind: 'leather', color: '#2f6b8a' }, cord: { kind: 'braid', color: '#d8763c' }, metal: { kind: 'metal', color: '#c4c8cc' } },
    not: ['swimmer', 'crawler', 'bird', 'serpent', 'bat'],
    build(k) {
      const b = band(k, 'strap', { wide: 0.3, thick: 0.08 }), g = k.need('girth'), r = Math.max(0.0055, b.r * 0.085), e = b.at(0.36), s = b.skin(e.p), ringAt = e.p.clone().addScaledVector(e.n, r * 1.6), x = square(b.d, e.n);
      for (const h of [-0.11, 0.11]) k.cord('metal', b.ring.map((p) => p.p.clone().addScaledVector(b.d, h * b.r)), [r * 0.12, r * 0.3], b.skin, { closed: true, cols: 5, up: b.d.clone() });
      k.cord('metal', Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * TAU; return ringAt.clone().addScaledVector(x, Math.cos(t) * r * 2).addScaledVector(e.n, Math.sin(t) * r * 2); }), r * 0.45, s, { closed: true, cols: 6 });
      // over the withers and back again, a loose bend in it, and the hand loop lying on the ribs
      const mid = core(k), top = (z: number, a: number) => onRibs(k, mid(z), a, r * 0.9), len = g.r * 1.1;
      const L: Vector3[] = [ringAt.clone().addScaledVector(e.n, r * 1.8), ...[[0.55, 0.05], [0.25, -0.2], [0, 0.1], [-0.3, 0.5], [-0.62, 0.55]].map(([z, a]) => top(g.at.z + z * len, a))], end = L[L.length - 1], loop = Array.from({ length: 14 }, (_, i) => { const t = (i / 14) * TAU; return top(end.z - len * 0.44 + Math.cos(t) * len * 0.44, 0.7 + Math.sin(t) * 0.36 * (1 - 0.3 * Math.cos(t))); });
      k.cord('cord', L, r, (p) => (p.distanceTo(ringAt) < b.r ? b.skin(p) : k.trunkAt(p)), { cols: 8 });
      k.cord('cord', loop, r, k.trunkAt, { closed: true, cols: 8 });
      k.cord('strap', [L[4].clone().lerp(end, 0.72), end, loop[0]], r * 1.5, k.trunkAt, { cols: 8 });
      k.spike('metal', [ringAt.clone().addScaledVector(e.n, r * 1.7), L[0].clone().lerp(L[1], 0.12), L[0].clone().lerp(L[1], 0.24)], r * 1.35, s, { tip: 0.8, cols: 8 });
      k.press([...L, ...loop], r * 2.2, { band: true });
      const m = loop[7];
      k.anchor('lead', { bone: k.skel.names[0], at: m, up: k.flesh.normal(m.x, m.y, m.z, V(0, 0, 0)), r: r * 2 });
    },
  },
);
