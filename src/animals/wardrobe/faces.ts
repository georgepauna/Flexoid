import { Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sheet } from '../../core/prims';
import { registerWear } from '../types';
import type { Kit } from '../kit';
import { type Eye, eye, facing, leaf, lerp, mirror, rose, square, TAU, V } from './fit';

interface Lens { c: Vector3; n: Vector3; x: Vector3; y: Vector3; r: number; at(a: number, f?: number, lift?: number): Vector3 }
/** A lens before the left eye: it looks where the eye does, turned a little ahead; `a` 0 its nose side, a quarter of a turn its top. `square` makes it less round. */
function lens(e: Eye, size: number, o: { corner?: number; flat?: number; ahead?: number } = {}): Lens {
  const n = e.n.clone().lerp(V(0, 0, 1), o.ahead ?? 0.25).normalize().setY(0.05 + e.n.y * 0.5).normalize(), r = e.r * size, c = e.p.clone().addScaledVector(n, e.r * 1.12), y = square(V(0, 1, 0), n), x = V(0, 0, 0).crossVectors(y, n).negate(), k = o.corner ?? 2;
  const at = (a: number, f = 1, lift = 0) => { const u = Math.cos(a), v = Math.sin(a), g = Math.pow(Math.abs(u) ** k + Math.abs(v) ** k, -1 / k) * r * f; return c.clone().addScaledVector(x, u * g).addScaledVector(y, v * g * (o.flat ?? 1)).addScaledVector(n, lift); };
  return { c, n, x, y, r, at };
}
/** Both lenses, the bridge over the nose and the arms back along the head. */
function glasses(k: Kit, l: Lens, e: Eye, o: { frame: string; glass: string; w: number | [number, number]; arm?: number; high?: number; bridge?: number }): void {
  const w = typeof o.w === 'number' ? [o.w, o.w] : o.w, off = Math.max(...w) * 1.3, on = (p: Vector3, d = off) => { const q = k.flesh.onto(p); return p.clone().sub(q.p).dot(q.n) < d ? q.p.addScaledVector(q.n, d) : p; };
  k.sides((s) => {
    const m = (p: Vector3) => (s > 0 ? p : mirror(p)), n = m(l.n);
    k.cord(o.frame, Array.from({ length: 24 }, (_, i) => m(l.at((i / 24) * TAU))), w as [number, number], e.skin, { closed: true, cols: 7, up: n.clone() });
    sheet(k.sink(o.glass), 3, 24, (u, v, out) => { out.copy(m(l.at(u * TAU, 0.98 * v, l.r * 0.1 * (1 - v * v)))); }, () => e.skin, n, true);
    // back to behind the eye, along the head and down a little at the end
    const h = V(...k.j(k.skel.roles.head)), a = l.at(Math.PI - 0.35), len = Math.max(e.r * 2.6, Math.min(e.r * 5, (e.p.z - h.z) * 0.95 + e.r)), P = [0.12, 0.35, 0.65, 1].map((f) => on(a.clone().add(V((h.x + e.p.x - a.x) * 0.2 * f, e.r * (0.1 * f + (f === 1 ? -0.4 : 0)), -len * f))));
    k.cord(o.frame, [a, ...P].map(m), (o.arm ?? 0.8) * Math.min(...w), e.skin, { cols: 6 });
  });
  // over the nose, wherever that is highest between them
  const a = l.at(o.high ?? 0.5), N = 19;
  k.cord(o.frame, Array.from({ length: N }, (_, i) => { const x = lerp(a.x, -a.x, i / (N - 1)), f = 1 - (x / (a.x || 1)) ** 2, p = V(x, a.y + e.r * 0.12 * f, a.z + e.r * 0.1 * f); return i && i < N - 1 ? on(p) : p; }), (o.bridge ?? 1) * Math.min(...w), e.skin, { cols: 7 });
}
/** Where the mouth closes at `f` of the way from its tip (0) back to its corners: its middle, half its width there, and the tip itself. */
export function mouth(k: Kit, f = 0.25): { p: Vector3; w: number; skin: Skin; tip: number } {
  const { jaw } = k.skel.roles, src = k.fur ?? k.mesh, ix = jaw ? k.skel.index[jaw] : -1, pts: Vector3[] = [];
  if (ix >= 0) for (const [n, s] of src.sinks) if (!/tongue|tooth|glint|whisker|fang/.test(n)) for (let i = 0; i < s.count; i++) for (let e = 0; e < 4; e++) if (s.si[i * 4 + e] === ix && s.sw[i * 4 + e] > 0.55) { pts.push(new Vector3().fromArray(s.pos, i * 3)); break; }
  if (pts.length < 20) { const a = k.need('mouth'), w = k.flesh.hit(a.at, [1, 0, 0], 0.4); return { p: a.at.clone(), w: w ? w.x : 0.04, skin: k.on(a.bone), tip: a.at.z + 0.03 }; }
  const zs = pts.map((p) => p.z).sort((a, b) => a - b), tip = zs[Math.floor(zs.length * 0.99)], root = Math.min(k.j(jaw!)[2], zs[Math.floor(zs.length * 0.05)]), z = lerp(tip, Math.max(root, tip - 0.3), f), near = pts.filter((p) => Math.abs(p.z - z) < Math.max(0.012, (tip - root) * 0.09)), ys = near.map((p) => p.y).sort((a, b) => a - b), y = ys[Math.floor(ys.length * 0.93)] ?? k.need('mouth').at.y, w = Math.max(...near.filter((p) => Math.abs(p.y - y) < 0.03).map((p) => Math.abs(p.x)), 0.008);
  return { p: V(0, y, z), w, skin: k.on(jaw!), tip };
}
/** Where a way from outside meets the skin. */
function into(k: Kit, from: Vector3, dir: Vector3, far: number): Vector3 | null {
  const p = from.clone();
  for (let t = 0; t < far; ) { const d = k.flesh.at(p.x, p.y, p.z); if (d < 0.001) return p; const s = Math.max(0.0015, d * 0.9); p.addScaledVector(dir, s); t += s; }
  return null;
}
/** The end of the nose: what is furthest ahead, or the tip of a trunk. */
function tip(k: Kit): { p: Vector3; n: Vector3; r: number; skin: Skin } {
  const own = k.anchors.trunkTip, s = (k.fur ?? k.mesh).sinks.get('nose'), a = k.need('nose');
  if (own) return { p: own.at.clone(), n: own.ahead.clone(), r: own.r * 1.15, skin: k.on(own.bone) };
  // (a species that has put its own nose knows where that is)
  if (a.r !== 0.1) { const h = V(...k.j(k.skel.roles.head)), n = a.at.clone().sub(h).normalize(), r = Math.max(0.022, a.r * 0.85); return { p: a.at.clone().addScaledVector(n, r * 0.4), n, r, skin: k.on(a.bone) }; }
  if (s && s.count) {
    const b = [Infinity, -Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < s.count; i++) { const [x, y, z] = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]; (b[0] = Math.min(b[0], x)), (b[1] = Math.max(b[1], x)), (b[2] = Math.min(b[2], y)), (b[3] = Math.max(b[3], y)), (b[4] = Math.max(b[4], z)); }
    const r = Math.max((b[1] - b[0]) / 2, (b[3] - b[2]) / 2, k.need('hat').r * 0.2);
    return { p: V(0, (b[2] + b[3]) / 2, b[4] - r * 0.5), n: V(0, 0.1, 1).normalize(), r: r * 1.35, skin: k.on(k.skel.roles.head) };
  }
  // no nose of its own: the front of the face, over the mouth
  const m = mouth(k, 0), up = Math.max(m.p.y + 0.012, Math.min(a.at.y, m.p.y + 0.06)), p = into(k, V(0, up, Math.max(m.p.z, a.at.z) + 0.12), V(0, 0, -1), 0.4) ?? a.at.clone();
  const w = k.flesh.hit([0, up, p.z - 0.03], [1, 0, 0], 0.4), r = Math.min(0.055, k.need('hat').r * 0.34, Math.max(0.026, (w ? w.x : 0.03) * 0.8));

  return { p: p.add(V(0, 0, r * 0.35)), n: V(0, 0, 1), r, skin: k.on(k.skel.roles.head) };
}
const EYES = ['jellyfish', 'starfish'];

registerWear(
  {
    id: 'roundglasses', label: 'Round spectacles', slot: 'face', about: 'Wire spectacles, mended at one hinge.',
    channels: { wire: { kind: 'metal', color: '#b08a45' }, glass: { kind: 'glass', color: '#e4f4f6', opacity: 0.12, ink: false }, mend: { kind: 'cloth', color: '#eee4cc' } },
    not: [...EYES, 'cat', 'frog', 'hedgehog', 'owl', 'panda', 'ray', 'snake', 'spider', 'anteater', 'badger', 'bear', 'centipede', 'dragon', 'raccoon', 'turtle', 'tyrant'],
    build(k) {
      const e = eye(k), l = lens(e, 1.42), w = Math.max(0.0032, e.r * 0.1);
      glasses(k, l, e, { frame: 'wire', glass: 'glass', w, arm: 0.85 });
      const p = l.at(Math.PI - 0.35);
      k.bead('mend', p, [w * 2.1, w * 2.4, w * 2.6], e.skin, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'sunglasses', label: 'Sunglasses', slot: 'face', about: 'Thick frames, very dark glasses, no comment.',
    channels: { frame: { kind: 'plastic', color: '#2b2a30' }, glass: { kind: 'plastic', color: '#3a4a66' }, shine: { kind: 'glow', color: '#b9cfe2', ink: false }, metal: { kind: 'metal', color: '#d8c07a' } },
    not: [...EYES, 'crocodile', 'flamingo', 'monkey', 'scorpion', 'starfish', 'gorilla', 'ostrich', 'peacock', 'tyrant'],
    build(k) {
      const e = eye(k), l = lens(e, 1.5, { corner: 3.2, flat: 0.84 }), w = Math.max(0.0055, e.r * 0.19);
      glasses(k, l, e, { frame: 'frame', glass: 'glass', w: [w * 1.05, w * 0.85], arm: 1, high: 0.62, bridge: 1.15 });
      k.sides((s) => {
        const m = (p: Vector3) => (s > 0 ? p : mirror(p));
        // a brow that sweeps up at the outside, a rivet in it, and two strokes of light on the glass
        k.cord('frame', [l.at(0.75, 1.02), l.at(1.5, 1.08, w * 0.3), l.at(2.25, 1.06), l.at(2.7, 1.22)].map(m), (f) => [w * lerp(1.1, 0.7, f), w * 1.1], e.skin, { cols: 7 });
        k.bead('metal', m(l.at(2.52, 1.05, w * 0.95)), w * 0.42, e.skin, { rows: 5, cols: 8 });
        for (const [a, b, t] of [[-0.45, 0.35, 0.07], [-0.2, 0.42, 0.035]]) { const P = (u: number, v: number) => l.c.clone().addScaledVector(l.x, (u + v * 0.35) * l.r).addScaledVector(l.y, v * l.r).addScaledVector(l.n, l.r * (0.15 - 0.1 * (u * u + v * v))); k.cord('shine', [P(a + 0.1, -b), P(a + 0.1, 0), P(a + 0.1, b)].map(m), [l.r * t, l.r * 0.022], e.skin, { cols: 5, up: m(l.n).clone() }); }
      });
    },
  },
  {
    id: 'eyepatch', label: 'Eye patch', slot: 'face', about: 'A leather patch on a cord. There is a perfectly good eye under it.',
    channels: { patch: { kind: 'leather', color: '#33272a' }, cord: { kind: 'leather', color: '#54403a' }, stitch: { kind: 'cloth', color: '#c9b48c' } },
    not: [...EYES, 'crab', 'fish', 'parrot', 'snail', 'eel', 'pigeon', 'shark', 'songbird'],
    build(k) {
      const e = eye(k), l = lens(e, 1.3, { corner: 2.4, ahead: 0.05 }), off = e.r * 0.12, P = (a: number, f: number, lift = 0) => l.at(a, f * (Math.sin(a) < 0 ? 1.08 : 0.96), lift + e.r * 0.42 * Math.sqrt(Math.max(0, 1 - f * f * 0.98)) - e.r * 0.28);
      for (const d of [1, -1]) sheet(k.sink('patch'), 6, 26, (u, v, out) => { out.copy(P(u * TAU, v, d * e.r * 0.04)); }, () => e.skin, l.n.clone().multiplyScalar(d), true);
      k.cord('patch', Array.from({ length: 24 }, (_, i) => P((i / 24) * TAU, 1)), e.r * 0.085, e.skin, { closed: true, cols: 6 });
      for (let i = 0; i < 14; i++) { const a = ((i + 0.2) / 14) * TAU; k.cord('stitch', [P(a, 0.8, e.r * 0.05), P(a + 0.12, 0.8, e.r * 0.06), P(a + 0.24, 0.8, e.r * 0.05)], e.r * 0.03, e.skin, { cols: 4 }); }
      // round the head: over the brow to the other side behind the ear, or on a long head round behind the other eye
      const h = V(...k.j(k.skel.roles.head)), front = e.n.z > 0.55, mid = V(0, e.p.y, lerp(h.z, e.p.z, front ? 0.45 : 0.8)), a = l.at(front ? Math.PI * 0.72 : 1.7, 1), b = front ? V(-e.p.x * 0.4, e.p.y + e.r * 2.6, e.p.z) : V(-e.p.x, e.p.y + e.r * 0.4, e.p.z - e.r * 2.4), n = a.clone().sub(mid).cross(b.clone().sub(mid)).normalize(), of = k.only(k.skel.roles.head), c = k.flesh.at(mid.x, mid.y, mid.z) < 0 ? mid : h;
      const ring = k.ring(c, n, 36, off, false, { of }), sk = k.on(e.bone);
      k.cord('cord', ring.filter((q) => q.p.distanceTo(e.p) > e.r * 1.15).length > 30 ? ring.map((q) => q.p) : ring.map((q) => (q.p.distanceTo(l.c) < l.r * 1.02 ? l.c.clone().addScaledVector(l.n, -e.r * 0.1) : q.p)), [e.r * 0.13, e.r * 0.07], sk, { closed: true, cols: 7 });
      k.press(ring.map((q) => q.p), e.r * 0.4, { band: true });
    },
  },
  {
    id: 'monocle', label: 'Monocle', slot: 'face', about: 'One glass, on a chain, for looking at people who are late.',
    channels: { gold: { kind: 'metal', color: '#d3a944' }, glass: { kind: 'glass', color: '#e8f5f0', opacity: 0.13, ink: false } },
    not: [...EYES, 'butterfly', 'duck', 'mouse', 'octopus', 'seal', 'snail', 'snake', 'whale', 'ant', 'bee', 'dragonfly', 'lizard', 'penguin', 'squirrel'],
    build(k) {
      const e = eye(k), l = lens(e, 1.4, { ahead: 0.12 }), w = Math.max(0.004, e.r * 0.13);
      k.cord('gold', Array.from({ length: 28 }, (_, i) => l.at((i / 28) * TAU)), [w, w * 1.25], e.skin, { closed: true, cols: 8 });
      k.cord('gold', Array.from({ length: 28 }, (_, i) => l.at((i / 28) * TAU, 0.86, w * 0.4)), w * 0.3, e.skin, { closed: true, cols: 5 });
      sheet(k.sink('glass'), 3, 24, (u, v, out) => { out.copy(l.at(u * TAU, 0.95 * v, l.r * 0.12 * (1 - v * v))); }, () => e.skin, l.n, true);
      // the chain hangs from its outer edge along the cheek and is pinned at the neck
      const from = l.at(Math.PI + 0.5, 1.08), ring = l.at(Math.PI + 0.5, 1.16), own = !!k.anchors.neck, a = own ? k.collar() : null, to = a ? a.at.clone().add(V(a.r * 0.8, -a.r * 0.35, 0)) : from.clone().add(V(0.02, -0.12, -0.08)), end = k.flesh.onto(to, true), links = 26, h = from.distanceTo(end.p) * 0.24, P: Vector3[] = [];
      k.cord('gold', Array.from({ length: 9 }, (_, i) => ring.clone().addScaledVector(l.x, Math.cos((i / 9) * TAU) * w * 1.6).addScaledVector(l.y, Math.sin((i / 9) * TAU) * w * 1.6)), w * 0.45, e.skin, { closed: true, cols: 5 });
      for (let i = 0; i <= links; i++) { const f = i / links, p = ring.clone().lerp(end.p, f).add(V(0, -h * 4 * f * (1 - f), 0)), q = k.flesh.onto(p, true); P.push(p.clone().sub(q.p).dot(q.n) < w * 0.7 ? q.p.addScaledVector(q.n, w * 0.7) : p); }
      const sk = a ? k.neckAt(end.p) : e.skin, mix = (f: number) => e.skin.map((v, i) => lerp(v, sk[i], f)) as Skin;
      P.forEach((p, i) => k.bead('gold', p, i % 2 ? [w * 0.42, w * 0.42, w * 0.8] : [w * 0.62, w * 0.62, w * 0.62], mix(i / links), { rows: 4, cols: 6 }));
      k.bead('gold', end.p.clone().addScaledVector(end.n, w * 0.7), w * 1.5, sk, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'mouthflower', label: 'Rose in the mouth', slot: 'face', about: 'A long-stemmed rose held in the mouth, thorns and all. There is dancing.',
    channels: { stem: { kind: 'leather', color: '#4d7a3a' }, leaf: { kind: 'cloth', color: '#5a9a4c' }, rose: { kind: 'cloth', color: '#d23b4e' } },
    not: ['jellyfish', 'starfish', 'snail', 'spider', 'frog', 'griffin'],
    build(k) {
      const t = k.anchors.trunkHold, m = t ? { p: t.at, w: t.r } : mouth(k, 0.3), w = Math.max(0.018, m.w), sk = k.on(t ? t.bone : k.skel.roles.jaw ?? k.skel.roles.head), g = Math.min(w, k.need('hat').r * 0.75), L = Math.max(0.075, w * 1.15 + g * 0.75), r = Math.max(0.0042, g * 0.09), y = m.p.y, z = m.p.z; // (g: a mouth as wide as the jowls does not make a bigger rose)
      // out at both corners of the mouth and across it, so that both sides have something of it
      const P = [V(-L * 1.15, y - w * 0.5, z - w * 0.3), V(-w * 1.05, y - w * 0.05, z), V(0, y, z + w * 0.12), V(w * 1.05, y + w * 0.06, z + w * 0.04), V(L * 1.1, y + w * 0.62, z + w * 0.45)];
      k.cord('stem', P, r, sk, { cols: 7 });
      k.bead('stem', P[0], [r * 1.3, r * 1.3, r * 1.3], sk, { rows: 4, cols: 6 });
      const end = P[4], d = V(1, 0.55, 0.55).normalize(), size = Math.max(0.036, g * 0.8);
      k.spike('stem', [end.clone().addScaledVector(d, -size * 0.2), end.clone().addScaledVector(d, size * 0.12), end.clone().addScaledVector(d, size * 0.32)], size * 0.2, sk, { tip: 1.9, cols: 8, steps: 4 });
      rose(k, 'rose', end.clone().addScaledVector(d, size * 0.2), d, size, sk);
      for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU, u = square(V(0, 1, 0), d), v = V(0, 0, 0).crossVectors(d, u), o = u.multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q)); leaf(k, 'leaf', end.clone().addScaledVector(d, size * 0.12), o.clone().addScaledVector(d, 0.1), d, size * 0.85, sk); }
      for (const [f, s, up] of [[-0.62, 1, 0.8], [-0.86, -1, 0.5], [0.72, 1, -0.7]]) { const p = P[f > 0 ? 3 : 1].clone().lerp(P[f > 0 ? 4 : 0], Math.abs(f)); leaf(k, 'leaf', p, V(-0.35 * Math.sign(f) * -1, up, 0.55 * s), V(0, 0.4, 1), size * 1.25, sk); }
      for (const f of [0.35, 0.75]) { const p = P[1].clone().lerp(P[0], f); k.spike('stem', [p, p.clone().add(V(-r * 0.6, r * 2.1, 0)), p.clone().add(V(-r * 1.4, r * 3.4, 0))], r * 0.75, sk, { steps: 3, cols: 5 }); }
    },
  },
  {
    id: 'clownnose', label: 'Red nose', slot: 'face', about: 'A round red nose on a rubber band. It is worn in earnest.',
    channels: { nose: { kind: 'rubber', color: '#d8342f' }, shine: { kind: 'glow', color: '#ffe3dc', ink: false }, band: { kind: 'rubber', color: '#e8d9c0' } },
    not: ['deer', 'jellyfish', 'starfish', 'snail', 'antelope', 'flamingo', 'griffin'],
    build(k) {
      const t = tip(k), s = facing(k, t.p, t.n, Math.abs(t.n.y) > 0.8 ? V(0, 0, 1) : V(0, 1, 0), t.r, t.skin);
      s.ball('nose', [0, 0.1, 0], [1, 0.95, 1], { rows: 12, cols: 20 });
      // the seam the mould has left
      s.hoop('nose', () => [1.0, 0.1], 0.035, { n: 26, cols: 5 });
      s.ball('shine', [0.36, 0.86, 0.42], [0.2, 0.045, 0.13], { rows: 4, cols: 8, x: 26, z: -22 });
      if (k.anchors.trunkTip) return;
      // the band goes back along both sides of the face and under the ears
      const e = V(...k.j(k.skel.roles.head));
      k.sides((d) => {
        const P = [0, 0.18, 0.4, 0.65, 0.92].map((f) => { const c = t.p.clone().lerp(V(0, lerp(t.p.y, e.y, 0.6), e.z), f), h = f ? k.flesh.hit(c, [d, 0.05, 0], 0.6, true) : null; return h ? h.add(V(d * t.r * 0.06, 0, 0)) : c.add(V(d * t.r * 0.8, 0, 0)); });
        k.cord('band', P, t.r * 0.055, k.skinAt, { cols: 5 });
      });
    },
  },
);
