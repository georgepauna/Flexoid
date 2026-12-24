import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { registerWear } from '../types';
import type { Kit } from '../kit';
import { backBetween, buckle } from '../wear';
import { type Back, back, bow, clamp, core, daisy, facing, leaf, lerp, onBack, onRibs, rose, square, TAU, V } from './fit';
import { breast, trunk } from './coats';
import { band } from './necks';

const boxy = (e: number) => (p: Vector3) => { p.x = Math.sign(p.x) * Math.pow(Math.abs(p.x), e); p.y = Math.sign(p.y) * Math.pow(Math.abs(p.y), e); p.z = Math.sign(p.z) * Math.pow(Math.abs(p.z), e); };
/** A strap round the trunk at a place of the back, whichever way the trunk stands. */
function girth(k: Kit, b: Back, strap: string, metal: string, shift = 0, wide = 0.2): void {
  const s = k.strap(strap, b.c.clone().addScaledVector(b.along, shift * b.r), b.along, { wide: b.r * wide, thick: b.r * 0.055, lie: true }), e = s[Math.round(s.length * 0.31)];
  buckle(k, metal, e, b.r * wide * 1.15, square(V(0, 1, 0), b.along), k.trunkAt(e.p));
}
/** Straps from the pack forward round the front of the breast, on an animal that stands level. */
function yoke(k: Kit, b: Back, channel: string): void {
  if (b.along.z < 0.75 || !k.anchors.girth) return;
  const { g, chest } = trunk(k);
  band(k, channel, { wide: 0.17, thick: 0.05, a: breast(k, lerp(g.at.z, chest, 0.55)) });
}
/** How big a thing on the back is made: by the trunk's width, and no longer than there is back. */
const size = (k: Kit, b: Back): number => { const g = k.anchors.girth; return Math.min(b.r, g ? g.r * 1.15 : b.r); };

registerWear(
  {
    id: 'rucksack', label: 'Rucksack', slot: 'back', about: 'Canvas and leather, packed for a week: bedroll, tin mug and two pockets.',
    channels: { canvas: { kind: 'cloth', color: '#71804a' }, leather: { kind: 'leather', color: '#6b4328' }, roll: { kind: 'check', color: '#a5503c' }, metal: { kind: 'metal', color: '#c7c2b2' } },
    not: ['swimmer', 'serpent', 'crawler', 'tentacled', 'bear', 'cat', 'frog', 'monkey', 'camel', 'turtle', 'hedgehog', 'eagle', 'duck', 'pigeon', 'dragon', 'peacock', 'bat', 'crow', 'gorilla', 'lizard', 'owl', 'panda', 'pterosaur'],
    build(k) {
      const b = back(k, 0.68), u = size(k, b) * 0.86, s = onBack(k, b, u);
      girth(k, b, 'leather', 'metal', 0.05);
      yoke(k, b, 'leather');
      s.ball('canvas', [0, 0.3, 0], [0.72, 0.52, 0.78], { rows: 14, cols: 28, warp: boxy(0.55) });
      // the lid comes over the end at the head and is strapped down on top
      s.ball('canvas', [0, 0.66, 0.18], [0.78, 0.26, 0.68], { rows: 10, cols: 28, warp: (p) => { boxy(0.5)(p); if (p.y < 0) p.y *= 0.7; p.y -= 0.12 * p.x * p.x; } });
      s.cord('leather', Array.from({ length: 13 }, (_, i) => { const x = lerp(-0.76, 0.76, i / 12); return [x, 0.62 - 0.05 * x * x, -0.5 + 0.12 * x * x * x * x]; }), 0.035, { cols: 5 });
      for (const x of [0.34, -0.34]) {
        s.cord('leather', [[x, 0.93, 0.35], [x, 0.94, 0], [x, 0.9, -0.4], [x, 0.72, -0.62], [x, 0.45, -0.8]], [0.075, 0.03], { cols: 6, up: s.way(1, 0, 0) });
        const P = (a: number, z: number): [number, number, number] => [x + a, 0.86 - (z + 0.42) * -0.9, z];
        s.cord('metal', [P(-0.12, -0.38), P(0.12, -0.38), P(0.12, -0.56), P(-0.12, -0.56)].map(([a, y, z]) => [a, y - 0.01, z] as [number, number, number]), 0.028, { closed: true, cols: 6 });
      }
      // a pocket on each side, a bedroll behind and a mug beside it
      for (const x of [1, -1]) {
        s.ball('canvas', [x * 0.74, 0.22, -0.02], [0.17, 0.32, 0.42], { rows: 10, cols: 18, warp: boxy(0.6) });
        s.cord('leather', [[x * 0.8, 0.5, -0.36], [x * 0.93, 0.4, -0.2], [x * 0.94, 0.4, 0.1], [x * 0.8, 0.5, 0.34]], 0.04, { cols: 5 });
        s.ball('metal', [x * 0.95, 0.35, -0.04], 0.05, { rows: 5, cols: 8 });
      }
      const L = 0.92, r = 0.27, z = -1.02, y = 0.42, roll = s.turn({ to: [0, y, z], z: 90 });
      roll.lathe('roll', [[0.001, L], [r * 0.4, L + 0.01], [r * 0.85, L], [r, L - 0.06], [r * 0.97, 0.3], [r, 0], [r * 0.97, -0.3], [r, -L + 0.06], [r * 0.85, -L], [r * 0.4, -L - 0.01], [0.001, -L]], { cols: 20 });
      for (const e of [1, -1]) roll.line('leather', Array.from({ length: 26 }, (_, i) => { const f = i / 25, q = f * 2.4 * TAU, w = r * (0.12 + 0.8 * f); return roll.at(Math.cos(q) * w, e * (L + 0.012), Math.sin(q) * w); }), 0.018, { cols: 4 });
      for (const x of [0.42, -0.42]) roll.hoop('leather', () => [r * 1.03, x], [0.02, 0.06], { n: 22, up: roll.way(0, 1, 0) });
      const m = s.turn({ to: [0.98, 0.0, -0.62], x: 8 });
      m.lathe('metal', [[0, 0.02], [0.13, 0.02], [0.145, 0.26], [0.165, 0.28], [0.165, 0.25], [0.155, 0.0], [0, -0.02]], { cols: 16 });
      m.cord('metal', [[0.15, 0.22, 0], [0.27, 0.19, 0], [0.27, 0.09, 0], [0.15, 0.06, 0]], 0.022, { cols: 5 });
      m.cord('leather', [[0, 0.24, 0.15], [-0.1, 0.42, 0.22], [-0.2, 0.5, 0.3]], 0.02, { cols: 5 });
    },
  },
  {
    id: 'flowerbasket', label: 'Flower basket', slot: 'back', about: 'A round wicker basket full of what was growing by the road.',
    channels: { wicker: { kind: 'straw', color: '#c08a48' }, rim: { kind: 'braid', color: '#9c6a34' }, strap: { kind: 'leather', color: '#7a4a2e' }, metal: { kind: 'metal', color: '#c9b27a' }, leaf: { kind: 'cloth', color: '#5c9450' }, petal: { kind: 'cloth', color: '#f6efe0' }, middle: { kind: 'cloth', color: '#e2a832' }, rose: { kind: 'cloth', color: '#d65a6a' }, blue: { kind: 'cloth', color: '#6f7fc6' } },
    not: ['swimmer', 'serpent', 'crawler', 'tentacled', 'chicken', 'panda', 'rabbit', 'turtle', 'hedgehog', 'dragon', 'peacock', 'bat', 'pterosaur'],
    build(k) {
      const b = back(k, 0.62), u = size(k, b) * 0.8, s = onBack(k, b, u), up = b.along.z < 0.6 ? facing(k, b.p.clone().addScaledVector(b.n, u * 0.92).addScaledVector(b.along, -u * 0.3), b.along, b.n, u, b.skin) : s; // (upright on an upright back)
      girth(k, b, 'strap', 'metal', 0);
      yoke(k, b, 'strap');
      // the weave: ribs that go over and under
      up.lathe('wicker', [[0.8, 0.74], [0.9, 0.72], [0.95, 0.55], [0.93, 0.3], [0.86, 0.05], [0.76, -0.2]], { cols: 48, warp: (p, a, i) => { const g = 1 + 0.03 * Math.cos(a * 24 + i * Math.PI); p.x *= g; p.z *= g * 1.12; } });
      for (let i = 0; i < 5; i++) up.hoop('wicker', (a) => { const y = 0.02 + i * 0.14, r = lerp(0.87, 0.96, i / 4) + 0.02 * Math.cos(a * 24 + i * Math.PI); return [r * Math.hypot(Math.sin(a), Math.cos(a) * 1.12), y]; }, 0.042, { n: 48, cols: 5 });
      for (const q of [0, 1]) up.hoop('rim', (a) => [(0.93 + 0.04 * Math.cos(a * 12 + q * Math.PI)) * Math.hypot(Math.sin(a), Math.cos(a) * 1.12), 0.76 + 0.045 * Math.sin(a * 12 + q * Math.PI)], 0.055, { n: 60, cols: 6 });
      for (const q of [0.03, -0.03]) up.line('rim', Array.from({ length: 21 }, (_, i) => { const a = lerp(-1.62, 1.62, i / 20); return up.at(Math.sin(a) * 0.94, 0.7 + Math.cos(a) * 0.98, q * Math.cos(i * 1.9) * 1.6); }), 0.045, { cols: 6 });
      up.lathe('leaf', [[0, 0.96], [0.5, 0.9], [0.86, 0.7]], { cols: 18, warp: (p) => { p.z *= 1.1; } });
      const n = 13, sk = b.skin;
      for (let i = 0; i < n; i++) {
        const q = i * 2.39996, r = 0.78 * Math.sqrt((i + 0.4) / n), p = up.at(Math.cos(q) * r, 1.0 + 0.2 * (1 - r) + 0.06 * Math.sin(i * 5), Math.sin(q) * r * 1.1), o = up.way(Math.cos(q) * r * 0.9, 1, Math.sin(q) * r * 0.9);
        if (i % 3 === 0) rose(k, 'rose', p, o, u * 0.23, sk, i * 31);
        else if (i % 3 === 1) daisy(k, 'petal', 'middle', p, o, u * 0.27, sk, { turn: i * 13 });
        else daisy(k, 'blue', 'middle', p, o, u * 0.23, sk, { petals: 5, wide: 0.36, cup: 28, turn: i * 23 });
      }
      for (let i = 0; i < 14; i++) { const q = (i / 14) * TAU + 0.2; leaf(k, 'leaf', up.at(Math.cos(q) * 0.72, 0.8, Math.sin(q) * 0.8), up.way(Math.cos(q), 0.25 + 0.35 * Math.sin(i * 4), Math.sin(q)), up.way(0, 1, 0), u * (0.42 + 0.08 * Math.sin(i * 3)), sk); }
      bow(k, 'strap', up.at(0.98, 0.5, 0), up.way(1, 0.1, 0), up.way(0, 1, 0), u * 0.26, sk, { ends: 1.3, wide: 0.7 });
    },
  },
  {
    id: 'littlewings', label: 'Little wings', slot: 'back', about: 'Goose feathers sewn on a harness. They flap in the wind, if there is one.',
    channels: { feather: { kind: 'cloth', color: '#f4f0e6' }, down: { kind: 'cloth', color: '#dfe6ea' }, strap: { kind: 'cloth', color: '#d59aa8' }, metal: { kind: 'metal', color: '#d8bb66' } },
    not: ['bird', 'swimmer', 'serpent', 'crawler', 'tentacled', 'pig', 'dragon', 'griffin', 'turtle', 'hedgehog', 'bat', 'boar', 'pterosaur'],
    build(k) {
      const b = back(k, 0.78), u = Math.max(size(k, b), 0.05) * 1.25, s = onBack(k, b, u, -b.r * 0.02), sk = b.skin;
      girth(k, b, 'strap', 'metal', 0, 0.16);
      yoke(k, b, 'strap');
      s.ball('strap', [0, 0.05, 0], [0.24, 0.09, 0.34], { rows: 7, cols: 14 });
      for (const x of [1, -1]) {
        const P = (f: number): Vector3 => s.at(x * (0.12 + 0.42 * f + 0.1 * Math.sin(f * 3)), 0.08 + 0.78 * Math.sin(f * 1.75), 0.06 + 0.2 * Math.sin(f * 2.6) - 0.1 * f), flat = s.way(x * 0.9, -0.25, 0.32);
        // the bone, and the feathers that hang from it: long ones, and two rows of small ones over them
        k.cord('down', [0, 0.25, 0.5, 0.75, 1].map(P), (f) => u * lerp(0.085, 0.045, f), sk, { cols: 7 });
        for (const [n, l0, l1, w, ch, lift] of [[9, 0.55, 1.25, 0.11, 'feather', 0], [8, 0.38, 0.72, 0.1, 'down', 0.03], [7, 0.22, 0.4, 0.09, 'feather', 0.06]] as const) for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n, a = lerp(-0.25, 1.05, Math.pow(f, 1.1)), d = s.way(x * (0.28 + 0.25 * f), Math.sin(a), -Math.cos(a)), across = V(0, 0, 0).crossVectors(d, flat).normalize();
          k.lock(P(Math.min(1, 0.08 + f * 0.95)).addScaledVector(flat, u * lift), d, { len: u * lerp(l0, l1, Math.pow(f, 0.8)), wide: u * w, thick: 0.2, droop: 0.12, belly: 0.62, points: 6, flat: across, skin: sk, sink: ch });
        }
      }
    },
  },
  {
    id: 'windupkey', label: 'Wind-up key', slot: 'back', about: 'Eleven turns are a day. Whoever took it out has not been told what happens then.',
    channels: { brass: { kind: 'metal', color: '#d0a040' }, plate: { kind: 'metal', color: '#8f9299' }, dark: { kind: 'leather', color: '#2c2624' } },
    not: ['bee', 'butterfly', 'crow', 'octopus', 'jellyfish', 'starfish', 'ray', 'scorpion', 'dragon', 'turtle', 'hedgehog', 'camel', 'peacock', 'bat', 'pterosaur'],
    build(k) {
      const own = !k.anchors.girth || k.skel.roles.back.length === 0 ? k.need('saddle') : null, b = back(k, 0.52);
      if (own) { const n = k.flesh.normal(own.at.x, own.at.y, own.at.z, V(0, 0, 0)); b.p = own.at.clone(); b.n = n; b.along = square(V(0, 0, 1), n); b.skin = k.skinAt(own.at); b.r = clamp(own.r, 0.04, 0.16); }
      const u = Math.max(0.045, Math.min(size(k, b), own ? 1 : k.need('girth').r) * 0.62), s = onBack(k, b, u), t = s.turn({ x: 9, z: -8 });
      // a plate screwed on, a keyhole collar, the shaft and the two wings of the key
      s.lathe('plate', [[0, 0.12], [0.5, 0.12], [0.62, 0.09], [0.66, 0.02], [0.66, -0.25]], { cols: 24 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78, e = s.turn({ to: [Math.sin(a) * 0.48, 0.12, Math.cos(a) * 0.48], y: i * 37 }); e.lathe('brass', [[0, 0.05], [0.07, 0.04], [0.09, 0]], { cols: 10 }); e.cord('dark', [[-0.06, 0.055, 0], [0, 0.06, 0], [0.06, 0.055, 0]], 0.014, { cols: 4 }); }
      t.lathe('brass', [[0, 1.0], [0.1, 1.0], [0.11, 0.9], [0.1, 0.34], [0.2, 0.31], [0.22, 0.22], [0.2, 0.12], [0.24, 0.05]], { cols: 14 });
      t.ball('brass', [0, 1.12, 0], [0.13, 0.2, 0.2], { rows: 8, cols: 12 });
      for (const z of [1, -1]) {
        const c = 0.56, R = 0.36, ring = Array.from({ length: 26 }, (_, i) => { const q = (i / 26) * TAU; return t.at(0, 1.3 + Math.cos(q) * R * 0.92 + 0.02, z * (c + Math.sin(q) * R)); });
        t.line('brass', ring, [0.085, 0.13], { closed: true, cols: 8, up: t.way(1, 0, 0) });
        t.cord('brass', [[0, 1.1, 0], [0, 1.16, z * 0.12], [0, 1.24, z * 0.26]], 0.11, { cols: 8 });
      }
    },
  },
  {
    id: 'ridingsaddle', label: 'Saddle', slot: 'back', about: 'A deep little leather saddle with a high cantle, a handle and two stirrups, for whoever is small enough.',
    channels: { leather: { kind: 'leather', color: '#8a4f2c' }, dark: { kind: 'leather', color: '#4d2f20' }, pad: { kind: 'felt', color: '#d9cba8' }, trim: { kind: 'braid', color: '#3f6f73' }, metal: { kind: 'metal', color: '#c9ccd0' } },
    not: ['bird', 'swimmer', 'serpent', 'crawler', 'tentacled', 'boar', 'camel', 'crocodile', 'deer', 'horse', 'rhino', 'tiger', 'wolf', 'turtle', 'hedgehog', 'kangaroo', 'frog', 'dragon', 'antelope', 'monkey', 'gorilla', 'sloth', 'bat', 'griffin', 'hornface', 'leopard', 'lion', 'tyrant', 'pterosaur'],
    build(k) {
      const { g, hips, t } = trunk(k), m = core(k), z0 = lerp(hips, g.at.z, 0.42), z1 = g.at.z + g.r * 0.32, zc = (z0 + z1) / 2, h = Math.min((z1 - z0) / 2, g.r * 0.95), R = g.r, top = onRibs(k, m(zc), 0, 0).y;
      k.cover('pad', backBetween(k, zc - h * 1.16, zc + h * 1.16), { reach: R * 1.7, to: (f) => top - R * 0.82 + R * 0.16 * (2 * f - 1) ** 2, over: true, off: t * 0.4, thick: t * 1.2, hem: 'trim', rows: 14, cols: 26 });
      const S = (u: number, a: number, off: number) => onRibs(k, m(zc + u * h), a, off), rise = (u: number) => 0.36 * Math.exp(-(((u - 0.86) / 0.2) ** 2)) + 0.56 * Math.exp(-(((u + 0.88) / 0.24) ** 2));
      // the flaps first, the seat over them
      for (const x of [1, -1]) {
        k.cloth('dark', Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_, j) => { const v = i / 8, w = ((j / 8) * 2 - 1) * (0.62 - 0.2 * Math.pow(v, 3)); return S(w + 0.12 + 0.12 * v, x * lerp(0.35, 1.32, v), t * 2.2); })), { off: t * 1.9, even: 1, thick: t * 0.8, skin: k.trunkAt, press: false });
        // stirrup leather and iron
        const a = S(0.18, x * 0.72, t * 3.4), e = S(0.2, x * 1.5, t * 2.6), l = R * 0.34, q = e.clone().add(V(x * R * 0.03, -R * 0.12, 0)), w = R * 0.17;
        k.cord('leather', [a, a.clone().lerp(e, 0.5).add(V(x * t * 0.6, 0, 0)), e, q], [R * 0.055, t * 0.35], k.trunkAt, { cols: 6, up: V(x, 0, 0) });
        k.cord('metal', [V(0, 0, 0), V(0, -l * 0.25, w * 0.75), V(0, -l * 0.75, w), V(0, -l, w * 0.9), V(0, -l, 0), V(0, -l, -w * 0.9), V(0, -l * 0.75, -w), V(0, -l * 0.25, -w * 0.75)].map((p) => p.add(q)), R * 0.03, k.trunkAt(e), { closed: true, cols: 7 });
        k.cord('metal', [V(0, -l, w * 0.85), V(0, -l, 0), V(0, -l, -w * 0.85)].map((p) => p.add(q)), [R * 0.06, R * 0.022], k.trunkAt(e), { cols: 6, up: V(1, 0, 0) });
        k.anchor(x > 0 ? 'stirrupLeft' : 'stirrupRight', { bone: k.skel.names[0], at: q.clone().add(V(0, -l * 0.94, 0)), r: w });
      }
      const seat = (off: number) => Array.from({ length: 19 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const u = (i / 18) * 2 - 1, v = (j / 12) * 2 - 1, wide = lerp(0.62, 0.86, smoothstep(0.7, -0.9, u)) * (1 - 0.25 * Math.pow(Math.abs(u), 6)), p = S(u, v * wide, t * 3.1 + off); return p.addScaledVector(V(0, 1, 0), R * rise(u) * Math.pow(Math.max(0, 1 - v * v), 0.6)).add(V(0, 0, u < -0.6 ? -R * 0.12 * rise(u) : 0)); }));
      const G = k.cloth('leather', seat(0), { off: t * 2.4, even: 1, thick: t * 1.6, hem: 'dark', skin: k.trunkAt, press: false });
      // the seam round the seat, the studs, the handle on the pommel
      k.cord('trim', [...G.map((r) => r[3]), ...[...G].reverse().map((r) => r[9])].filter((_, i) => i % 2 === 0).map((p) => p.clone().add(V(0, t * 0.12, 0))), t * 0.22, k.trunkAt, { closed: true, cols: 5 });
      for (const [i, j] of [[3, 1], [3, 11], [15, 1], [15, 11]]) { const p = G[i][j]; facing(k, p, p.clone().sub(m(p.z)).normalize(), V(0, 0, 1), R * 0.06, k.trunkAt(p)).lathe('metal', [[0, 0.5], [0.5, 0.42], [0.95, 0.15], [1, 0]], { cols: 10 }); }
      const pom = G[17][6];
      k.cord('dark', [-1, -0.75, 0, 0.75, 1].map((x) => pom.clone().add(V(x * R * 0.17, R * (0.27 - 0.32 * Math.pow(Math.abs(x), 3)), R * 0.04))), R * 0.045, k.trunkAt(pom), { cols: 8 });
      const s = k.strap('dark', g.at, g.ahead, { wide: R * 0.2, thick: t * 0.9, off: (p) => (p.y > top - R * 0.86 ? t * 2 : t * 0.4), lie: true }), e = s[Math.round(s.length * 0.33)];
      buckle(k, 'metal', e, R * 0.22, V(0, 1, 0), k.trunkAt(e.p));
      band(k, 'dark', { wide: 0.13, thick: 0.045, a: breast(k, lerp(g.at.z, trunk(k).chest, 0.6)) });
      const seatAt = G[9][6];
      k.anchor('rider', { bone: k.skel.names[0], at: seatAt.clone().add(V(0, t * 0.5, 0)), r: R * 0.8 });
    },
  },
);
