import { Vector3 } from 'three';
import { registerWear } from '../types';
import type { Kit } from '../kit';
import { bow, clamp, facing, jingle, lerp, room, square, TAU, V } from './fit';

/** A place on the tail and how thick its hair stands there. */
function place(k: Kit, f: number): ReturnType<Kit['tail']> & { full: number; up: Vector3; big: number } {
  const t = k.tail(f), src = k.fur ?? k.mesh, far: number[] = [], q = V(0, 0, 0), g = k.anchors.girth?.r ?? k.anchors.neck?.r ?? 0.12;
  for (const e of k.tags) {
    const s = src.sinks.get(e.sink);
    if (!s || !e.at || e.at.distanceTo(t.p) > g * 1.6) continue;
    for (let i = e.from; i < e.to; i++) { q.fromArray(s.pos, i * 3).sub(t.p); const a = q.dot(t.d); if (Math.abs(a) < t.r + 0.01) far.push(q.addScaledVector(t.d, -a).length()); }
  }
  far.sort((a, b) => a - b);
  // (what is worn on it faces up, and off the back where it hangs)
  const up = square(V(0, 1, 0).addScaledVector(V(0, 0, -1), Math.max(0, -t.d.y) * 1.2), t.d), full = Math.min(g * 0.9, Math.max(t.r, far[Math.floor(far.length * 0.8)] ?? 0));
  return { ...t, full, up, big: clamp(Math.max(t.r * 2.3, full * 1.15), g * 0.36, g * 0.85) };
}
const NOT = ['swimmer', 'crawler', 'tentacled', 'bird'];

registerWear(
  {
    id: 'tailbow', label: 'Bow on the tail', slot: 'tail', about: 'A wide satin bow, tied where it cannot be reached.',
    channels: { satin: { kind: 'cloth', color: '#c94f72' }, edge: { kind: 'cloth', color: '#f3d6b0' } },
    not: [...NOT, 'dog', 'goat', 'horse', 'cow', 'pig', 'rabbit', 'turtle', 'anteater', 'boar', 'griffin', 'lizard', 'mouse', 'rhino', 'sheep', 'squirrel', 'pterosaur', 'gorilla'],
    build(k) {
      if (!k.skel.roles.tail.length) return; // (a monkey without a tail)
      const t = place(k, 0.05), off = t.r * 0.1;
      const s = k.strap('satin', t.p, t.d, { of: t.of, tube: t.tube, wide: Math.max(0.014, t.r * 0.7), thick: Math.max(0.003, t.r * 0.14), off, skin: () => t.skin, lie: true, cols: 18 }), h = s.reduce((m, e) => Math.max(m, e.p.clone().sub(t.p).dot(t.up)), 0);
      bow(k, 'satin', t.p.clone().addScaledVector(t.up, h), t.up, t.d.clone().negate(), t.big, t.skin, { ends: 1.05, edge: 'edge' });
    },
  },
  {
    id: 'tailbell', label: 'Bells on the tail', slot: 'tail', about: 'Three round bells on a strap: one can hear how it feels.',
    channels: { strap: { kind: 'leather', color: '#7a2f2b' }, brass: { kind: 'metal', color: '#dcb04a' }, dark: { kind: 'leather', color: '#2d2320' } },
    not: [...NOT, 'fox', 'turtle', 'snail', 'snake', 'pterosaur', 'gorilla'],
    build(k) {
      if (!k.skel.roles.tail.length) return; // (a monkey without a tail)
      const t = place(k, 0.42), g = t.big, s = k.strap('strap', t.p, t.d, { of: t.of, tube: t.tube, wide: Math.max(0.016, t.r * 0.8), thick: Math.max(0.0035, t.r * 0.16), off: t.r * 0.06, skin: () => t.skin, lie: true, cols: 18 }), x = V(0, 0, 0).crossVectors(t.up, t.d).normalize(), r = g * 0.3;
      for (const e of s.filter((_, i) => i % 3 === 0)) facing(k, e.p, e.n, t.d, Math.max(0.003, t.r * 0.14), t.skin).lathe('brass', [[0, 0.6], [0.6, 0.45], [1, 0]], { cols: 8 });
      // they hang down on both sides and under it, whichever way the tail goes; on one that lies on the ground they lie on top
      const free = room(k, t.p, t.r + r * 2.9) >= 1;
      for (const a of [0, 1, -1]) {
        const d = x.clone().multiplyScalar(a).addScaledVector(V(0, free ? -1 : 1, 0), a ? 0.55 : 1), o = square(d, t.d), e = s.reduce((m, q) => (q.n.dot(o) > m.n.dot(o) ? q : m), s[0]), down = V(0, free ? -1 : 0, 0).addScaledVector(o, free ? 0.25 : 1).normalize();
        k.cord('strap', [e.p.clone().addScaledVector(e.n, -t.r * 0.1), e.p.clone().addScaledVector(o, r * 0.35), e.p.clone().addScaledVector(o, r * 0.5).addScaledVector(down, r * 0.35)], [r * 0.16, r * 0.07], t.skin, { cols: 5 });
        jingle(k, 'brass', e.p.clone().addScaledVector(o, r * 0.5).addScaledVector(down, r * 0.2), r * (a ? 0.85 : 1), t.skin, 'dark', down);
      }
    },
  },
  {
    id: 'tailribbon', label: 'Wound ribbon', slot: 'tail', about: 'A ribbon wound round the tail to its end, with two tails of its own.',
    channels: { ribbon: { kind: 'cloth', color: '#4d79b0' }, edge: { kind: 'cloth', color: '#f0e6cc' } },
    not: [...NOT, 'snail', 'cat', 'tiger', 'horse', 'turtle', 'bear', 'panda', 'rabbit', 'deer', 'sheep', 'goat', 'griffin', 'leopard', 'lion', 'lizard', 'pterosaur', 'gorilla'],
    build(k) {
      if (!k.skel.roles.tail.length) return; // (a monkey without a tail)
      const n = 60, a = 0.12, b = 0.72, at = Array.from({ length: 9 }, (_, i) => k.tail(lerp(a, b, i / 8))), all = at.reduce((s, e, i) => s + (i ? e.p.distanceTo(at[i - 1].p) : 0), 0), w = clamp(at[4].r * 0.62, 0.0055, 0.03), turns = clamp(Math.round(all / (w * 5.2)), 3, 9);
      const mid = (f: number) => { const v = f * 8, i = Math.min(7, Math.floor(v)), t = v - i, [p, q] = [at[i], at[i + 1]]; return { p: p.p.clone().lerp(q.p, t), d: p.d.clone().lerp(q.d, t).normalize(), r: lerp(p.r, q.r, t), skin: p.skin.map((s, e) => lerp(s, q.skin[e], t)) as unknown as (typeof p)['skin'] }; };
      const steps = n * 2, pts: Vector3[] = [], skins: ReturnType<typeof mid>['skin'][] = [], nor: Vector3[] = [];
      let x = square(V(1, 0, 0), at[0].d);
      for (let i = 0; i <= steps; i++) {
        const m = mid(i / steps), q = (i / steps) * turns * TAU;
        x = square(x, m.d);
        const o = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(V(0, 0, 0).crossVectors(m.d, x), Math.sin(q));
        // (on the skin of the tail itself)
        const h = m.p.clone().addScaledVector(o, m.r * 1.6), f = at[0].tube ? m.r * 0.6 : k.flesh.at(h.x, h.y, h.z, at[0].of);
        pts.push(h.addScaledVector(o, -f + Math.max(0.0018, m.r * 0.12))); nor.push(o); skins.push(m.skin);
      }
      k.press(pts, Math.max(0.018, w * 1.6), { nor, band: true, free: !!at[0].tube });
      const band = (ch: string, off: number, wide: number, thick: number) => k.cloth(ch, pts.map((p, i) => { const d = mid(i / steps).d; return [-1, 1].map((s) => p.clone().addScaledVector(d, s * wide).addScaledVector(nor[i], off)); }), { off: -1, even: 0, thick, press: false, skin: (p) => { let e = 0, best = Infinity; for (let i = 0; i <= steps; i += 3) { const l = pts[i].distanceToSquared(p); if (l < best) (best = l), (e = i); } return skins[e]; } });
      band('ribbon', 0, w, w * 0.16);
      band('edge', w * 0.1, w * 0.3, w * 0.12);
      const e = k.tail(b), up = nor[steps], g = Math.max(e.r * 2.4, w * 2.6);
      bow(k, 'ribbon', pts[steps].clone().addScaledVector(up, w * 0.1), up, e.d.clone().negate(), g, e.skin, { ends: 1.5, edge: 'edge', wide: 0.8 });
    },
  },
);
