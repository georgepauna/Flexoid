import { Vector3 } from 'three';
import { addGrid } from '../../core/builder';
import { smoothstep } from '../../core/math';
import { registerWear } from '../types';
import type { Anchor, Forms, Kit, Seam } from '../kit';
import { backBetween, buckle } from '../wear';
import { bow, clamp, core, facing, lerp, onRibs, square, TAU, V } from './fit';
import { band, outward } from './necks';

const LEVEL = ['bird', 'swimmer', 'serpent', 'crawler', 'tentacled'];
interface Trunk { g: { at: Vector3; r: number; ahead: Vector3 }; hips: number; chest: number; top: number; t: number }
/** The measures of a trunk that lies level: the girth, where its hips are and where the neck leaves the chest (along it), how high the back is. */
export function trunk(k: Kit): Trunk {
  const g = k.need('girth'), { back, neck, front } = k.skel.roles, z = (b: string | undefined, or: number) => (b ? k.j(b)[2] : or), hips = z(back[back.length - 1], g.at.z - g.r * 2), chest = Math.max(g.at.z + g.r * 0.35, z(neck[0] ?? front[front.length - 1], g.at.z + g.r));
  return { g, hips, chest, top: (k.flesh.hit(g.at, [0, 1, 0], 2, true) ?? g.at).y, t: g.r * 0.05 };
}
/** Where a coat closes round the base of the neck: in the plane that holds the back at `z` and the front of the breast. */
export function breast(k: Kit, z: number): Anchor {
  const m = core(k)(z), T = onRibs(k, m, 0, 0), n0 = k.skel.roles.neck[0], c = V(...k.j(n0 ?? k.skel.names[0])), B = k.flesh.hit(c, [0, -0.5, 1], 1, true) ?? c.clone().add(V(0, -0.05, 0.05)), at = T.clone().lerp(B, 0.5), ahead = V(0, B.z - T.z, T.y - B.y).normalize(), ring = k.ring(at, ahead, 12), mid = ring.reduce((s, q) => s.add(q.p), V(0, 0, 0)).multiplyScalar(1 / 12);
  if (ahead.z < 0) ahead.negate();
  return { bone: n0 ?? k.skel.names[0], at: mid, ahead, up: V(0, ahead.z, -ahead.y), r: ring.reduce((s, q) => s + q.p.distanceTo(mid), 0) / 12 };
}
/** A strap round the trunk with its buckle low on the left; over cloth it stands out as far as `over` says at a height. */
export function belt(k: Kit, strap: string, metal: string, at: Vector3, r: number, o: { wide?: number; thick?: number; over?: (p: Vector3) => number; buckle?: number } = {}): void {
  const t = o.thick ?? r * 0.045, w = o.wide ?? r * 0.2, s = k.strap(strap, at, V(0, 0, 1), { wide: w, thick: t, off: o.over ?? 0.002, lie: true }), b = s[Math.round(s.length * (o.buckle ?? 0.31))];
  buckle(k, metal, b, w * 1.1, V(0, 1, 0), k.trunkAt(b.p));
}
/** A cushion on cloth: the points of it from one row and column to another, swollen in the middle and sewn down at its edges. */
export function pad(k: Kit, channel: string, grid: Vector3[][], [r0, r1]: [number, number], [c0, c1]: [number, number], h: number, skin: (p: Vector3) => ReturnType<Kit['on']> = k.trunkAt): void {
  const R = 10, C = 10, at = (u: number, v: number) => { const a = clamp(lerp(r0, r1, u), 0, grid.length - 1), b = clamp(lerp(c0, c1, v), 0, grid[0].length - 1), i = Math.min(grid.length - 2, Math.floor(a)), j = Math.min(grid[0].length - 2, Math.floor(b)); return grid[i][j].clone().lerp(grid[i][j + 1], b - j).lerp(grid[i + 1][j].clone().lerp(grid[i + 1][j + 1], b - j), a - i); }, e = (x: number) => Math.pow(1 - Math.pow(Math.abs(x * 2 - 1), 5), 0.5);
  const n = V(0, 0, 0), g = Array.from({ length: R + 1 }, (_, i) => Array.from({ length: C + 1 }, (_, j) => { const u = i / R, v = j / C, p = at(u, v); n.crossVectors(at(Math.min(1, u + 0.02), v).sub(at(Math.max(0, u - 0.02), v)), at(u, Math.max(0, v - 0.02)).sub(at(u, Math.min(1, v + 0.02)))).normalize(); return p.addScaledVector(n, h * e(u) * e(v) - h * 0.04); }));
  // (only its outside: its edges are sunk in the cloth it is sewn on)
  const N = C + 1, P = new Float32Array((R + 1) * N * 3), H = new Float32Array(P.length), all = g.flat(), skins = all.map(skin);
  all.forEach((p, i) => { p.toArray(P, i * 3); k.flesh.normal(p.x, p.y, p.z, n).toArray(H, i * 3); });
  addGrid(k.sink(channel), R + 1, N, P, (i, j) => skins[i * N + j], { hint: H });
}
const near = (g: Vector3[][], p: Vector3): Vector3 => { let b = g[0][0], d = Infinity; for (const r of g) for (const q of r) { const e = q.distanceToSquared(p); if (e < d) (d = e), (b = q); } return b; };

registerWear(
  {
    id: 'jumper', label: 'Knitted jumper', slot: 'body', about: 'Knitted by an aunt who had measured somebody else, with a roll neck, short sleeves and a pattern across the back.',
    channels: { knit: { kind: 'knit', color: '#3f6d8c' }, band: { kind: 'knit', color: '#f0e4c8' }, rib: { kind: 'knit', color: '#c2543a' } },
    not: [...LEVEL, 'cat', 'dog', 'turtle', 'hedgehog', 'bat', 'pterosaur', 'dragon'],
    build(k) {
      const { g, hips } = trunk(k), a = k.collar(), fore = k.skel.legs.filter((l) => l.kind === 'fore'), hind = k.skel.legs.filter((l) => l.kind !== 'fore'), F = new Set(k.only(...fore.flatMap((l) => [...l.bones, l.toe]))), H = new Set(k.only(...hind.flatMap((l) => [...l.bones, l.toe]))), head = new Set(k.only(k.skel.roles.head));
      const fl = fore[0], elbow = fl ? k.j(fl.bones[1]) : [0, 0, 0], wrist = fl ? k.j(fl.bones[2] ?? fl.toe) : elbow, cuff = V(0, lerp(elbow[1], wrist[1], 0.42), lerp(elbow[2], wrist[2], 0.42)), down = V(0, wrist[1] - elbow[1], wrist[2] - elbow[2]).normalize(), rear = lerp(hips, g.at.z, 0.42), c = a.at.clone().addScaledVector(a.ahead, -a.r * 0.3);
      const inside = (p: Vector3, _part: string, f: Forms[number]): number => (head.has(f) ? -0.02 : Math.min(c.clone().sub(p).dot(a.ahead), H.has(f) ? Math.min(-0.004, p.z - rear) : p.z - rear, F.has(f) ? -V(0, p.y - cuff.y, p.z - cuff.z).dot(down) : 9));
      // two bands and a row of diamonds between them
      const w = g.r * 0.09, z0 = lerp(rear, c.z, 0.36), z1 = lerp(rear, c.z, 0.66), mid = (z0 + z1) / 2, dia = (p: Vector3) => { const s = g.r * 0.4, u = Math.abs((((p.y / s) % 1) + 1) % 1 - 0.5) * s; return s * 0.27 - u * 0.8 - Math.abs(p.z - mid) * 0.8; };
      const lines: Seam[][] = k.shell('knit', g.r * 0.045, inside, { even: 4, also: { channel: 'band', where: (p, _part, f) => (F.has(f) ? -0.01 : Math.max(w - Math.abs(p.z - z0), w - Math.abs(p.z - z1), dia(p))) } });
      for (const l of lines) {
        const m = l.reduce((s, e) => s.add(e.p), V(0, 0, 0)).multiplyScalar(1 / l.length), up = m.distanceTo(c) < a.r * 0.9, r = up ? a.r * 0.17 : g.r * 0.07;
        k.hem('rib', l, r);
        if (up) k.hem('rib', l.map((e) => ({ p: e.p.clone().addScaledVector(a.ahead, a.r * 0.24), skin: e.skin })), r * 0.95);
        else k.hem('rib', l.map((e) => ({ p: e.p.clone().add(m.z < lerp(rear, g.at.z, 0.4) ? V(0, 0, r * 1.25) : V(0, r * 1.25, 0)), skin: e.skin })), r * 0.95);
      }
    },
  },
  {
    id: 'raincoat', label: 'Raincoat', slot: 'body', about: 'Yellow oilskin with a hood that is never up, press studs and one deep pocket.',
    channels: { oil: { kind: 'rubber', color: '#e8b83a' }, seam: { kind: 'cloth', color: '#fff0c0' }, inside: { kind: 'stripe', color: '#4a6f8f' }, metal: { kind: 'metal', color: '#c8ccd0' } },
    not: [...LEVEL, 'dog', 'badger', 'frog', 'turtle', 'hedgehog', 'kangaroo', 'bat', 'raccoon', 'pterosaur', 'dragon'],
    build(k) {
      const { g, hips, chest, top, t } = trunk(k), z0 = lerp(hips, g.at.z, -0.08), z1 = lerp(g.at.z, chest, 0.72), a = breast(k, z1), low = Math.max(k.skel.afloat ? -9 : 0.025, Math.min(top - g.r * 1.35, g.at.y - g.r * 0.35)), line = backBetween(k, z0, z1, 8);
      const out = k.cover('oil', line, { reach: g.r * 2.6, to: (f) => low + g.r * 0.35 * smoothstep(0.82, 1, f) + g.r * 0.55 * smoothstep(0.16, 0, f) ** 2, over: true, off: t * 0.7, thick: t, hem: 'seam', rows: 26 }), n = out[0].length, half = n >> 1, R = out.length - 1;
      // the seam down the back, and the one that sets on the shoulders
      const lift = (p: Vector3, q: Vector3) => p.clone().addScaledVector(q.clone().sub(core(k)(p.z)).normalize(), t * 0.25);
      k.cord('seam', out.map((r) => lift(r[half], r[half])), [t * 0.5, t * 0.3], k.trunkAt, { cols: 5, per: 1.5 });
      k.cord('seam', out[Math.round(R * 0.7)].filter((_, i) => i % 2 === 0).map((p) => lift(p, p)), [t * 0.5, t * 0.3], k.trunkAt, { cols: 5, per: 2 });
      belt(k, 'oil', 'metal', g.at, g.r, { wide: g.r * 0.22, thick: t, over: (p) => t * (p.y > low - g.r * 0.05 ? 2.2 : 0.5) });
      // a stand-up collar that closes under the throat, and a tab with two studs
      const b = band(k, 'oil', { wide: 0.42, thick: 0.08, a }), f = b.at(0), o = outward(f);
      k.hem('seam', b.ring.map((e) => ({ p: e.p.clone().addScaledVector(b.d, a.r * 0.22), skin: b.skin(e.p) })), a.r * 0.045);
      const tab = facing(k, f.p, o, b.d, a.r * 0.3, b.skin(f.p));
      tab.ball('oil', [0, 0, 0], [0.62, 0.16, 0.8], { rows: 6, cols: 12, warp: (p) => { p.x = Math.sign(p.x) * Math.pow(Math.abs(p.x), 0.6); p.z = Math.sign(p.z) * Math.pow(Math.abs(p.z), 0.6); } });
      for (const z of [-0.36, 0.36]) tab.turn({ to: [0, 0.12, z] }).lathe('metal', [[0, 0.12], [0.12, 0.11], [0.2, 0.04], [0.2, -0.04]], { cols: 12 });
      // the hood lies on the shoulders, open, with its lining showing
      const s = b.at(0.5), z = square(b.d, s.n), h = facing(k, s.p.clone().addScaledVector(z, -a.r * 0.35), s.n, z, a.r, k.neckAt(s.p)), lip: [number, number, number][] = Array.from({ length: 22 }, (_, i) => { const q = (i / 22) * TAU; return [Math.sin(q) * 0.92, 0.34 + 0.12 * Math.cos(q) - 0.2 * Math.abs(Math.sin(q)) ** 2, 0.1 + Math.cos(q) * 0.62]; });
      for (const [ch, g0] of [['oil', 1], ['inside', 0.93]] as const) k.cloth(ch, Array.from({ length: 6 }, (_, i) => { const v = i / 5; return Array.from({ length: 23 }, (_, j) => { const [x, y, zz] = lip[j % 22], w = Math.sqrt(1 - v * v * 0.98); return h.at(x * w * g0, lerp(y, -0.16, Math.pow(v, 0.8)) + (1 - g0) * 0.6 * v, lerp(zz, -0.25, v) * (0.35 + 0.65 * w) * g0); }); }), { off: a.r * (ch === 'oil' ? 0.05 : 0.08), even: 1, thick: a.r * 0.03, skin: k.neckAt, press: false });
      k.cord('seam', [...lip].map((p) => h.at(...p)), a.r * 0.055, k.neckAt, { closed: true, cols: 6 });
      // the pocket on its left
      const P = (u: number, v: number) => { const i = lerp(R * 0.3, R * 0.52, u), j = lerp(half * 0.12, half * 0.42, v); return [i, j]; }, [i0, j0] = P(0, 0), [i1, j1] = P(1, 1);
      pad(k, 'oil', out, [i0, i1], [j0, j1], t * 1.4);
      const flap = Array.from({ length: 7 }, (_, i) => { const p = out[Math.round(lerp(i0, i1, i / 6))][Math.round(j1)]; return lift(p, p).addScaledVector(p.clone().sub(core(k)(p.z)).normalize(), t * 0.4); });
      k.cord('seam', flap, [t * 0.75, t * 0.6], k.trunkAt, { cols: 6 });
    },
  },
  {
    id: 'safetyvest', label: 'Safety vest', slot: 'body', about: 'Orange, with silver stripes that light up in headlamps. It makes any animal look like it knows where the road works are.',
    channels: { cloth: { kind: 'cloth', color: '#ef6a2c' }, silver: { kind: 'glow', color: '#d9dede' }, edge: { kind: 'cloth', color: '#e6e24a' }, metal: { kind: 'plastic', color: '#38383c' } },
    not: [...LEVEL, 'turtle', 'hedgehog', 'kangaroo', 'bat', 'pterosaur', 'dragon'],
    build(k) {
      const { g, hips, chest, top, t } = trunk(k), z0 = lerp(hips, g.at.z, 0.42), z1 = lerp(g.at.z, chest, 0.7), low = Math.min(top - g.r * 1.15, g.at.y - g.r * 0.05), out = k.cover('cloth', backBetween(k, z0, z1), { reach: g.r * 2.2, to: (f) => low + g.r * 0.3 * smoothstep(0.75, 1, f), over: true, off: t * 0.6, thick: t * 0.8, hem: 'edge' }), R = out.length - 1, C = out[0].length - 1;
      const way = (p: Vector3) => p.clone().sub(core(k)(p.z)).normalize(), stripe = (pts: Vector3[], w: number, along: (i: number) => Vector3) => k.cloth('silver', pts.map((p, i) => [-1, -0.33, 0.33, 1].map((s) => p.clone().addScaledVector(along(i), s * w).addScaledVector(way(p), t * 0.22))), { off: -1, even: 0, thick: t * 0.22, skin: k.trunkAt, press: false });
      // two stripes round it, one down each side of the spine
      for (const f of [0.24, 0.74]) { const r = Math.round(R * f); stripe(out[r], g.r * 0.085, (i) => square(out[r + 1][i].clone().sub(out[r - 1][i]), way(out[r][i]))); }
      for (const f of [0.31, 0.69]) { const c = Math.round(C * f); stripe(out.map((r) => r[c]), g.r * 0.085, (i) => square(out[i][Math.min(C, c + 1)].clone().sub(out[i][c - 1]), way(out[i][c]))); }
      belt(k, 'edge', 'metal', g.at.clone(), g.r, { wide: g.r * 0.17, thick: t, over: (p) => t * (p.y > low - g.r * 0.05 ? 2 : 0.4) });
      const a = breast(k, lerp(z0, z1, 0.93)), b = band(k, 'edge', { wide: 0.17, thick: 0.05, a }), e = b.at(0.02);
      buckle(k, 'metal', e, a.r * 0.19, V(1, 0, 0), b.skin(e.p));
    },
  },
  {
    id: 'cape', label: 'Travelling cape', slot: 'body', about: 'Plain heavy cloth that swings when it turns round, tied under the throat with a cord.',
    channels: { cloth: { kind: 'cloth', color: '#4f6a52' }, hem: { kind: 'braid', color: '#c9a455' }, collar: { kind: 'fur', color: '#8b6b4e' }, cord: { kind: 'braid', color: '#e6d3a0' } },
    not: [...LEVEL, 'cat', 'panda', 'fox', 'turtle', 'hedgehog', 'bear', 'bat', 'pterosaur', 'dragon', 'crocodile'],
    build(k) {
      const { g, hips, chest, top, t } = trunk(k), z0 = lerp(hips, g.at.z, -0.3), z1 = lerp(g.at.z, chest, 0.78), a = breast(k, lerp(z0, z1, 0.98)), low = Math.max(k.skel.afloat ? -9 : 0.025, top - g.r * 1.45);
      k.cover('cloth', backBetween(k, z0, z1, 9), { reach: g.r * 2.8, to: (f) => low + g.r * 0.75 * smoothstep(0.55, 1, f), over: true, off: t * 0.8, thick: t * 0.8, hem: 'hem', rows: 34, cols: 34, flare: 0.22, wave: (f, v, s) => g.r * 0.15 * smoothstep(0.25, 1, v) * (0.7 + Math.sin(f * 23 + s * 0.7)) * (1 - 0.6 * smoothstep(0.7, 1, f)) });
      // a collar of fur rolled round the neck over its front edge, and the cord
      const b = band(k, 'collar', { wide: 0.32, thick: 0.1, round: true, a }), N = 26;
      for (let i = 0; i < N; i++) for (const h of [-0.11, 0.02, 0.13]) { const e = b.at((i + (h > 0 ? 0.5 : 0)) / N), w = V(0, 0, 0).crossVectors(b.d, e.n); k.lock(e.p.clone().addScaledVector(b.d, h * a.r).addScaledVector(e.n, -a.r * 0.03), b.d.clone().multiplyScalar(-1 + h * 3).addScaledVector(e.n, 0.35).addScaledVector(w, 0.4 * Math.sin(i * 4.1 + h * 9)), { len: a.r * (0.3 + 0.06 * Math.sin(i * 2.9)), wide: a.r * 0.085, thick: 0.5, droop: 0.25, belly: 0.4, points: 4, skin: b.skin(e.p), sink: 'collar' }); }
      const f = b.at(0), o = outward(f);
      bow(k, 'cord', f.p.clone().addScaledVector(o, a.r * 0.12), o, square(V(0, 1, 0), o), a.r * 0.42, b.skin(f.p), { wide: 0.45, ends: 1.6 });
    },
  },
  {
    id: 'lifejacket', label: 'Life jacket', slot: 'body', about: 'Blocks of cork in canvas, a handle to be lifted out by, and a whistle on a string.',
    channels: { canvas: { kind: 'cloth', color: '#d7532f' }, block: { kind: 'cloth', color: '#ee7a3a' }, strap: { kind: 'braid', color: '#3a4350' }, metal: { kind: 'metal', color: '#c9ced3' }, silver: { kind: 'plastic', color: '#eef0ea' } },
    not: [...LEVEL, 'turtle', 'hedgehog', 'kangaroo', 'bat', 'pterosaur', 'dragon'],
    build(k) {
      const { g, hips, chest, top, t } = trunk(k), z0 = lerp(hips, g.at.z, 0.3), z1 = lerp(g.at.z, chest, 0.62), low = Math.min(top - g.r * 1.3, g.at.y - g.r * 0.2), out = k.cover('canvas', backBetween(k, z0, z1), { reach: g.r * 2.3, to: (f) => low + g.r * 0.25 * smoothstep(0.75, 1, f), over: true, off: t * 0.5, thick: t * 0.8 }), R = out.length - 1, C = out[0].length - 1;
      // two rows of blocks a side, three behind each other, and one along the spine
      for (let i = 0; i < 3; i++) for (const [c0, c1] of [[0.015, 0.2], [0.225, 0.4], [0.6, 0.775], [0.8, 0.985]]) pad(k, 'block', out, [R * (i / 3 + 0.02), R * ((i + 1) / 3 - 0.02)], [C * c0, C * c1], g.r * 0.17);
      pad(k, 'block', out, [R * 0.03, R * 0.97], [C * 0.425, C * 0.575], g.r * 0.13);
      const m = core(k), over = (p: Vector3) => (p.y > low - g.r * 0.05 ? g.r * 0.16 + t : t * 0.4);
      for (const f of [0.335, 0.665]) belt(k, 'strap', 'metal', m(lerp(z0, z1, f)), g.r, { wide: g.r * 0.15, thick: t * 0.9, over: (p) => over(p) * 0.72, buckle: 0.36 });
      // the handle on its back, and the patch that shines
      const T = (z: number, h: number) => onRibs(k, m(z), 0, g.r * h), zc = lerp(z0, z1, 0.5), l = (z1 - z0) * 0.2;
      k.cord('strap', [T(zc - l, 0.22), T(zc - l * 0.8, 0.42), T(zc, 0.52), T(zc + l * 0.8, 0.42), T(zc + l, 0.22)], [g.r * 0.075, g.r * 0.035], k.trunkAt(g.at), { cols: 8, up: V(1, 0, 0) });
      for (const s of [1, -1]) { const p = near(out, onRibs(k, m(lerp(z0, z1, 0.17)), s * 0.62, 0)), n = p.clone().sub(m(p.z)).normalize(); const e = facing(k, p.addScaledVector(n, g.r * 0.17), n, V(0, 1, 0), g.r * 0.2, k.trunkAt(p)); e.ball('silver', [0, 0, 0], [0.75, 0.12, 0.45], { rows: 6, cols: 12, warp: (q) => { q.x = Math.sign(q.x) * Math.pow(Math.abs(q.x), 0.5); q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.5); } }); }
      // the collar holds it at the chest, the whistle hangs from it
      const a = breast(k, lerp(z0, z1, 0.95)), b = band(k, 'strap', { wide: 0.16, thick: 0.05, a }), e = b.at(0.07), w = a.r * 0.8;
      const from = e.p.clone(), end = k.flesh.onto(from.clone().add(V(0, -w * 0.7, 0)), true), q = end.p.addScaledVector(end.n, w * 0.12);
      k.cord('silver', [from, from.clone().lerp(q, 0.5).addScaledVector(e.n, w * 0.1), q], w * 0.025, b.skin(from), { cols: 5 });
      k.cord('metal', [q, q.clone().add(V(0, -w * 0.14, 0)), q.clone().add(V(0, -w * 0.3, w * 0.02))], w * 0.075, b.skin(from), { cols: 8 });
      k.bead('metal', q.clone().add(V(0, -w * 0.3, w * 0.07)), w * 0.115, b.skin(from), { rows: 6, cols: 10 });
    },
  },
);
