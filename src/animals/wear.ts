import { Vector3 } from 'three';
import { lerp, smoothstep } from '../core/math';
import type { Kit } from './kit';
import { registerWear } from './types';
import type { V3 } from './skel';

/** The trunk's middle line from the hips to the chest, for cloth over the back: `from` and `to` 0 (the hips) to 1 (the shoulders). */
export function backLine(k: Kit, from = 0.05, to = 0.95, n = 6): V3[] {
  const r = k.skel.roles, names = [...[...r.back].reverse(), k.skel.names[0], ...r.front], at = names.map((b) => k.j(b));
  // (inside the trunk for sure: halfway between its back and its belly)
  return Array.from({ length: n }, (_, i) => {
    const f = lerp(from, to, i / (n - 1)) * (at.length - 1), a = Math.max(0, Math.min(at.length - 2, Math.floor(f))), t = f - a, z = lerp(at[a][2], at[a + 1][2], t), y = lerp(at[a][1], at[a + 1][1], t), top = k.flesh.hit([0, y, z], [0, 1, 0], 2, true), low = k.flesh.hit([0, y, z], [0, -1, 0], 2, true);
    return [0, top && low ? (top.y * 0.55 + low.y * 0.45) : y, z] as V3;
  });
}
/** The same between two places along the body (reference units, `z` of the hinder and the fore end): for what has to reach past a girth. */
export function backBetween(k: Kit, from: number, to: number, n = 7): V3[] {
  const line = backLine(k, 0, 1, 13), at = (z: number): V3 => { let i = 0; while (i < line.length - 2 && z > line[i + 1][2]) i++; const [a, b] = [line[i], line[i + 1]]; return [0, lerp(a[1], b[1], Math.min(1.3, Math.max(-0.3, (z - a[2]) / (b[2] - a[2] || 1)))), z]; };
  return Array.from({ length: n }, (_, i) => at(lerp(from, to, i / (n - 1))));
}
/** A buckle on a strap: a frame of `size` at a point of it, facing `n`. */
export function buckle(k: Kit, channel: string, at: { p: Vector3; n: Vector3 }, size: number, along: Vector3, skin = k.skinAt(at.p)): void {
  const x = along.clone().normalize(), y = new Vector3().crossVectors(at.n, x).normalize(), c = at.p, pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => c.clone().addScaledVector(x, a * size * 0.5).addScaledVector(y, b * size * 0.62));
  for (let i = 0; i < 4; i++) k.cord(channel, [pts[i], pts[i].clone().lerp(pts[(i + 1) % 4], 0.5), pts[(i + 1) % 4]], size * 0.1, skin, { cols: 6 });
}

registerWear(
  {
    id: 'collar',
    label: 'Collar',
    about: 'A leather collar with a buckle and a round tag.',
    slot: 'neck',
    channels: { strap: { kind: 'leather', color: '#8c2f2a' }, metal: { kind: 'metal', color: '#c9b27a' } },
    build(k) {
      const a = k.collar(), w = a.r * 0.34, t = a.r * 0.085, out = k.strap('strap', a.at, a.ahead, { wide: w, thick: t, lie: true, skin: k.neckAt, ...k.throat() }), n = out.length, low = out[Math.round(n / 2)], side = out[Math.round(n * 0.33)];
      buckle(k, 'metal', side, w * 0.95, new Vector3().crossVectors(a.ahead, side.n));
      const skin = k.skinAt(low.p), hang = low.p.clone().add(new Vector3(0, -w * 0.5, 0)).addScaledVector(low.n, t);
      k.bead('metal', hang, [w * 0.42, w * 0.42, w * 0.1], skin, { turn: [-20, 0, 0] });
      k.cord('metal', [low.p.clone().addScaledVector(low.n, t * 0.4), low.p.clone().addScaledVector(low.n, t * 1.5).add(new Vector3(0, -w * 0.1, 0)), hang.clone().add(new Vector3(0, w * 0.3, 0))], w * 0.05, skin);
    },
  },
  {
    id: 'bandana',
    label: 'Bandana',
    about: 'A knotted square of cotton, its corner over the chest.',
    slot: 'neck',
    channels: { cloth: { kind: 'cloth', color: '#b8392f' } },
    build(k) {
      const a = k.collar(), w = a.r * 0.42, t = a.r * 0.1, out = k.strap('cloth', a.at, a.ahead, { wide: w, thick: t, round: true, lie: true, skin: k.neckAt, ...k.throat() }), n = out.length, rows = 8, half = n * 0.2, mid = n / 2;
      // the corner: from under the band down over the breast, narrower row by row
      const down = new Vector3(0, -1, 0).lerp(a.ahead.clone().negate(), 0.35), under = out[Math.round(mid)].n, on = (f: number) => { const i = Math.floor(f), b = out[(i + 1) % n].p; return out[i % n].p.clone().lerp(b, f - i).addScaledVector(out[i % n].n, -t * 0.8); };
      // (under a body that lies level it goes back along the belly)
      if (down.normalize().dot(under) > 0.75) down.addScaledVector(under, -down.dot(under)).addScaledVector(a.ahead, -0.3).normalize();
      const grid = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const f = i / rows, p = on(mid + ((j - 6) / 6) * half * (1 - f)).addScaledVector(down, f * a.r * 1.6); return i ? k.flesh.onto(p, true).p : p; }));
      k.cloth('cloth', grid, { off: t * 0.35, thick: t * 0.4, even: 3, keep: 1, skin: k.neckAt });
      const top = out[0], s = k.neckAt(top.p);
      k.bead('cloth', top.p.clone().addScaledVector(top.n, t * 0.6), a.r * 0.17, s);
      for (const x of [1, -1]) k.lock(top.p.clone().addScaledVector(top.n, t), new Vector3(x, 0.3, -0.35), { len: a.r * 0.75, wide: a.r * 0.17, thick: 0.25, droop: 0.5, belly: 0.7, skin: s, sink: 'cloth' });
    },
  },
  {
    id: 'saddleblanket',
    label: 'Blanket',
    about: 'A woven blanket over the back, held by a girth.',
    slot: 'body',
    channels: { cloth: { kind: 'stripe', color: '#6d7f94' }, hem: { kind: 'cloth', color: '#c8a24a' }, strap: { kind: 'leather', color: '#5c3b27' }, metal: { kind: 'metal', color: '#b9b3a4' } },
    not: ['bird', 'swimmer', 'serpent', 'crawler', 'tentacled', 'bat', 'dragon', 'pterosaur'],
    build(k) {
      const g = k.need('girth'), t = g.r * 0.05, hips = k.j(k.skel.roles.back[k.skel.roles.back.length - 1])[2], line = backBetween(k, lerp(hips, g.at.z, 0.16), g.at.z + g.r * 0.5), tops = [g.at, ...line].map((p) => (k.flesh.hit(p, [0, 1, 0], 2, true) ?? g.at).y), low = Math.min(tops[0] - g.r * 1.25, Math.min(...tops) - g.r * 0.75);
      k.cover('cloth', line, { reach: g.r * 2.1, to: (f) => low + g.r * 0.3 * smoothstep(0.3, 0, f) ** 2, over: true, off: t * 0.6, thick: t, hem: 'hem' });
      // (round the cloth and not only round the ribs, or it would sink into it at the shoulder)
      const s = k.strap('strap', g.at, g.ahead, { wide: g.r * 0.24, thick: t * 0.9, off: (p) => t * (p.y > low - g.r * 0.1 ? 2.1 : 0.5), lie: true }), b = s[Math.round(s.length * 0.3)];
      buckle(k, 'metal', b, g.r * 0.26, new Vector3(0, 1, 0), k.trunkAt(b.p));
    },
  },
  {
    id: 'partyhat',
    label: 'Party hat',
    about: 'A paper cone with a pompon, on an elastic.',
    slot: 'head',
    channels: { cone: { kind: 'stripe', color: '#3f8fb0' }, pompon: { kind: 'knit', color: '#f0c43c' } },
    not: ['pterosaur'],
    build(k) {
      const a = k.crown(), r = a.r * 0.86, h = r * 2.3 + a.dome * 0.5, s = k.on(a.bone), c = a.at.clone(), tip = c.clone().addScaledVector(a.up, h).addScaledVector(a.ahead, -r * 0.15);
      k.spike('cone', [c, c.clone().lerp(tip, 0.5), tip], r, s, { tip: 0.05, cols: 16, steps: 8 });
      k.cap();
      k.bead('pompon', tip, r * 0.26, s, { rows: 6, cols: 10 });
      for (let i = 0; i < 9; i++) k.lock(tip, new Vector3(Math.cos(i * 2.4), 0.5 + 0.5 * Math.sin(i * 1.7), Math.sin(i * 2.4)), { len: r * 0.42, wide: r * 0.12, skin: s, sink: 'pompon' });
    },
  },
);

/** One flat piece of cloth with both its sides, each corner moved as the skin is there. */
export function quad(k: Kit, channel: string, p: Vector3[]): void {
  // (square to its diagonals: a corner may have shrunk to a point, and the rest is still there)
  const s = k.sink(channel), n = p[2].clone().sub(p[0]).cross(p[3].clone().sub(p[1])).normalize(), base = s.count;
  if (!isFinite(n.x) || n.lengthSq() < 0.5) return;
  if (n.dot(k.flesh.normal(p[0].x, p[0].y, p[0].z, new Vector3())) < 0) n.negate(), p.reverse();
  for (const q of p) s.vertex(q, n, q.x * 4, q.y * 4, k.skinAt(q));
  s.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
