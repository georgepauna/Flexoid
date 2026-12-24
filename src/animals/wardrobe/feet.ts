import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid } from '../../core/builder';
import { box } from '../../core/prims';
import { registerWear } from '../types';
import type { Kit } from '../kit';
import { clamp, lerp, TAU, V } from './fit';

const ROWS = 9, COLS = 24, GROWN = /toe|finger|web|disc|pad|nail|claw|hoof|foot|scale|scute/;
/** A foot as it stands: its outline at every height from the ground (row 0) to `top`, drawn tight round toes, claws, hoofs and webs. */
export class Foot {
  constructor(public k: Kit, public side: 1 | -1, public ground: number, public top: number, public len: number, public wide: number, private c: Vector3[], private r: number[][], private skins: Skin[][]) {}
  /** A place on it: `v` from the ground (0) to the top (1) and on up, `a` round from straight ahead by the left, `off` out from it. */
  at(v: number, a: number, off = 0): Vector3 {
    const y = clamp(v, 0, 1) * (ROWS - 1), i = Math.min(ROWS - 2, Math.floor(y)), t = y - i, b = ((((a / TAU) * COLS) % COLS) + COLS) % COLS, j = Math.floor(b), u = b - j, w = (n: number) => lerp(this.r[n][j % COLS], this.r[n][(j + 1) % COLS], u), r = lerp(w(i), w(i + 1), t) + off, c = this.c[i].clone().lerp(this.c[i + 1], t);
    return V(c.x + Math.sin(a) * r, lerp(this.ground, this.top, v), c.z + Math.cos(a) * r);
  }
  skin(v: number, a: number): Skin { return this.skins[Math.round(clamp(v, 0, 1) * (ROWS - 1))][Math.round((((a / TAU) % 1) + 1) * COLS) % COLS]; }
  /** Part of it as cloth: heights `v` (each with how far it stands off), and from which angle to which. */
  wall(channel: string, v: [number, number][], arc?: [number, number], ribs = 0): void {
    const nc = arc ? 14 : this.k.n(ribs ? 48 : 30), n = arc ? nc + 1 : nc, P = new Float32Array(v.length * n * 3), H = new Float32Array(P.length), skins: Skin[] = [];
    v.forEach(([h, off], i) => { for (let j = 0; j < n; j++) { const a = arc ? lerp(arc[0], arc[1], j / nc) : (j / nc) * TAU, p = this.at(h, a, off + (ribs ? ribs * Math.cos(j * Math.PI) : 0)), m = (i * n + j) * 3; P.set([p.x, p.y, p.z], m); H.set([Math.sin(a), 0, Math.cos(a)], m); skins.push(this.skin(h, a)); } });
    addGrid(this.k.sink(channel), v.length, n, P, (i, j) => skins[i * n + j], { closed: !arc, hint: H });
  }
  /** Its underside, closed over. */
  sole(channel: string, v: number, off: number): void {
    const nc = this.k.n(24), P = new Float32Array(3 * nc * 3), H = new Float32Array(P.length), c = this.at(v, 0).add(this.at(v, Math.PI)).multiplyScalar(0.5), skins: Skin[] = [];
    [0.001, 0.6, 1].forEach((f, i) => { for (let j = 0; j < nc; j++) { const a = (j / nc) * TAU, p = c.clone().lerp(this.at(v, a, off), f); P.set([p.x, p.y, p.z], (i * nc + j) * 3); H.set([0, -1, 0], (i * nc + j) * 3); skins.push(this.skin(0, a)); } });
    addGrid(this.k.sink(channel), 3, nc, P, (i, j) => skins[i * nc + j], { closed: true, hint: H });
  }
  hoop(channel: string, v: number, off: number, w: number | [number, number]): void {
    const n = this.k.n(28);
    this.k.cord(channel, Array.from({ length: n }, (_, j) => this.at(v, (j / n) * TAU, off)), w, (p) => this.skin(v, Math.atan2(p.x - this.c[0].x, p.z - this.c[0].z)), { closed: true, cols: 7, up: V(0, 1, 0) });
  }
}
/** What of a foot is on the ground, or near enough: a small animal in the distance has few points there. */
const sole = (pts: Vector3[], ground: number, high: number): Vector3[] => { let q = pts; for (let h = high; h < 0.4; h *= 1.35) if ((q = pts.filter((p) => p.y < ground + h)).length >= 14) break; return q; };
/** All the feet, two, four, six or eight, each measured by itself; `high` how far up the leg: 1 is over the ankle, about as high as the foot is long. */
export function feet(k: Kit, high = 1): Foot[] {
  const src = k.fur ?? k.mesh, skel = k.skel, out: Foot[] = [], own: { pos: number[] | Float32Array; from: number; to: number; w: (i: number, set: Set<number>) => number }[] = [], m = k.skinMesh!;
  own.push({ pos: m.pos as never, from: 0, to: m.pos.length / 3, w: (i, set) => { let s = 0; for (let e = 0; e < 4; e++) if (set.has(m.si[i * 4 + e])) s += m.sw[i * 4 + e]; return s; } });
  const more = (name: string, from: number, to: number) => { const s = src.sinks.get(name); if (s) own.push({ pos: s.pos as never, from, to, w: (i, set) => { let v = 0; for (let e = 0; e < 4; e++) if (set.has(s.si[i * 4 + e])) v += s.sw[i * 4 + e]; return v; } }); };
  for (const [n, s] of src.sinks) if (GROWN.test(n)) more(n, 0, s.count);
  for (const t of k.tags) if (t.on[0] !== '~' && GROWN.test(t.on) && !GROWN.test(t.sink)) more(t.sink, t.from, t.to);
  for (const l of skel.legs) {
    const last = l.bones[l.bones.length - 1], set = new Set(skel.names.flatMap((b, i) => (b === last || skel.isUnder(b, l.toe) ? [i] : []))), pts: Vector3[] = [], above = new Set([...set, skel.index[l.bones[l.bones.length - 2]]]), leg: Vector3[] = [];
    for (const o of own) for (let i = o.from; i < o.to; i++) { if (o.w(i, set) > 0.5) pts.push(V(o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2])); else if (o.w(i, above) > 0.6) leg.push(V(o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2])); }
    if (pts.length < 8) continue;
    const ground = pts.reduce((a, p) => Math.min(a, p.y), Infinity), joint = skel.j(last)[1] - ground, foot = sole(pts, ground, Math.max(0.012, joint * 0.25)), ext = (d: number, q: Vector3[]) => { const v = q.map((p) => p.getComponent(d)); return Math.max(...v) - Math.min(...v); }, len = Math.max(ext(2, foot), ext(0, foot)), wide = Math.min(ext(2, foot), ext(0, foot)), top = ground + clamp(joint * 0.9, len * 0.45, len * 1.25) * high;
    const all = [...pts, ...leg.filter((p) => p.y < top * 1.1 + 0.02)], step = (top - ground) / (ROWS - 1), c: Vector3[] = [], r: number[][] = [], skins: Skin[][] = [], forms = k.only(last, l.toe);
    for (let i = 0; i < ROWS; i++) {
      const y = ground + step * i, slab = (h: number) => all.filter((p) => Math.abs(p.y - y) < h);
      let q = slab(step * 0.75);
      for (let e = 1; q.length < 10 && e < 6; e++) q = slab(step * (0.75 + e * 0.5));
      if (q.length < 4) { c.push(c[i - 1]?.clone() ?? foot[0].clone()); r.push(r[i - 1]?.slice() ?? new Array(COLS).fill(len / 3)); continue; }
      const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (const p of q) (lo[0] = Math.min(lo[0], p.x)), (hi[0] = Math.max(hi[0], p.x)), (lo[1] = Math.min(lo[1], p.z)), (hi[1] = Math.max(hi[1], p.z));
      const m0 = V((lo[0] + hi[0]) / 2, y, (lo[1] + hi[1]) / 2), sup = Array.from({ length: COLS }, (_, j) => { const a = (j / COLS) * TAU, sx = Math.sin(a), cz = Math.cos(a); let h = 0; for (const p of q) h = Math.max(h, (p.x - m0.x) * sx + (p.z - m0.z) * cz); return h; });
      // (the tightest outline round them that has no hollows)
      r.push(sup.map((_, j) => { let v = Infinity; for (let e = -5; e <= 5; e++) v = Math.min(v, sup[(j + e + COLS) % COLS] / Math.cos((e / COLS) * TAU)); return v; }));
      c.push(m0);
    }
    // evened out from row to row, never tighter than it was
    for (let t = 0; t < 2; t++) { const was = r.map((e) => e.slice()), wc = c.map((e) => e.clone()); for (let i = 1; i < ROWS - 1; i++) { c[i].x = (wc[i - 1].x + wc[i].x * 2 + wc[i + 1].x) / 4; c[i].z = (wc[i - 1].z + wc[i].z * 2 + wc[i + 1].z) / 4; for (let j = 0; j < COLS; j++) { const a = (j / COLS) * TAU, d = (c[i].x - wc[i].x) * Math.sin(a) + (c[i].z - wc[i].z) * Math.cos(a); r[i][j] = Math.max(was[i][j] - d, (was[i - 1][j] + was[i][j] * 2 + was[i + 1][j]) / 4 - d); } } }
    for (let i = 0; i < ROWS; i++) skins.push(Array.from({ length: COLS }, (_, j) => { const a = (j / COLS) * TAU, p = V(c[i].x + Math.sin(a) * r[i][j] * 0.85, ground + step * i, c[i].z + Math.cos(a) * r[i][j] * 0.85); return k.flesh.weigh(p.x, p.y, p.z, undefined, forms).skin.slice() as Skin; }));
    out.push(new Foot(k, l.side, ground, top, len, wide, c, r, skins));
  }
  // (hands and claws are not walked on)
  const floor = Math.min(...out.map((f) => f.ground));
  return out.filter((f) => f.ground < floor + 0.05);
}
/** Fur under boots and socks lies flat. */
const under = (k: Kit, f: Foot): void => k.press(Array.from({ length: 60 }, (_, i) => f.at((i % 5) / 4, (i / 12) * TAU)), Math.max(0.016, f.len * 0.3));

registerWear(
  {
    id: 'socks', label: 'Knitted socks', slot: 'feet', about: 'As many as it has feet, all from the same ball of wool, with toes and cuffs in another colour.',
    channels: { knit: { kind: 'knit', color: '#c4503f' }, stripe: { kind: 'knit', color: '#f2e6ca' }, toe: { kind: 'knit', color: '#35607c' } },
    not: ['butterfly', 'cat', 'octopus', 'sloth', 'spider', 'seal', 'crow', 'jellyfish', 'starfish', 'frog', 'ant', 'bat', 'bee', 'dragonfly', 'centipede'],
    build(k) {
      const many = k.skel.legs.length > 4;
      for (const f of feet(k, many ? 1.9 : 1.12)) {
        const t = clamp(f.len * 0.055, many ? 0.0045 : 0.0022, 0.0065);
        under(k, f);
        const band = (ch: string, a: number, b: number, o = 1) => f.wall(ch, [[a, t * o], [(a + b) / 2, t * (o + 0.12)], [b, t * o]]);
        f.sole('toe', 0.004, t * 0.6);
        f.wall('toe', [[0.004, t * 0.6], [0.05, t], [0.13, t * 1.05]]);
        // the toes are the third colour as high up as they go
        band('knit', 0.13, 0.42);
        f.wall('toe', [[0.02, t * 0.9], [0.12, t * 1.35], [0.24, t * 1.35], [0.34, t * 1.0]], [-0.95, 0.95]);
        band('stripe', 0.42, 0.53, 1.02);
        band('knit', 0.53, 0.64);
        band('stripe', 0.64, 0.75, 1.02);
        band('knit', 0.75, 0.86);
        f.wall('toe', [[0.85, t * 1.05], [0.87, t * 1.7], [0.96, t * 1.95], [1.03, t * 1.7], [1.03, t * 0.4], [0.97, -t]], undefined, t * 0.2);
      }
    },
  },
  {
    id: 'boots', label: 'Rubber boots', slot: 'feet', about: 'For puddles: thick ribbed soles, a stripe round the top and a loop to pull them on by.',
    channels: { rubber: { kind: 'rubber', color: '#d8a92f' }, sole: { kind: 'rubber', color: '#4a3b35' }, stripe: { kind: 'plastic', color: '#f3ead6' } },
    not: ['ant', 'beetle', 'chicken', 'crocodile', 'dog', 'duck', 'pig', 'seal', 'butterfly', 'octopus', 'jellyfish', 'starfish', 'camel', 'frog', 'bat', 'bee', 'boar', 'centipede', 'dragonfly', 'penguin'],
    build(k) {
      for (const f of feet(k, 1.3)) {
        const t = clamp(f.len * 0.1, 0.004, 0.012), h = f.top - f.ground, s = clamp((f.len * 0.13) / h, 0.05, 0.2), n = 11;
        under(k, f);
        // the sole stands out under it, in ribs
        f.sole('sole', 0.003, t * 1.5);
        f.wall('sole', [[0.003, t * 1.5], [s * 0.12, t * 1.95], [s * 0.9, t * 1.95], [s, t * 1.7], [s * 1.02, t * 0.9]]);
        for (let i = 0; i < n * 2; i++) { const a = ((i + 0.5) / (n * 2)) * TAU, o = V(Math.sin(a), 0, Math.cos(a)); box(k.sink('sole'), new Matrix4().makeBasis(V(o.z, 0, -o.x), V(0, 1, 0), o).setPosition(f.at(s * 0.52, a, t * 2.05)), [Math.min(f.wide, f.len) * 0.09, s * h * 0.76, t * 0.6], f.skin(0, a)); }
        f.wall('rubber', [[s * 0.9, t * 1.15], [lerp(s, 1, 0.12), t * 1.3], [lerp(s, 1, 0.3), t * 1.15], [0.5, t], [0.7, t], [0.93, t * 1.15]]);
        // a cap over the toes, the stripe and the rolled edge
        f.wall('rubber', [[s, t * 1.35], [lerp(s, 1, 0.1), t * 1.75], [lerp(s, 1, 0.24), t * 1.6], [lerp(s, 1, 0.3), t * 1.1]], [-1.0, 1.0]);
        f.wall('stripe', [[0.8, t * 1.1], [0.81, t * 1.45], [0.9, t * 1.5], [0.91, t * 1.1]]);
        f.wall('rubber', [[0.93, t * 1.15], [1.0, t * 1.3], [1.01, t * 0.7], [0.96, -t * 0.5]]);
        f.hoop('rubber', 1.0, t * 1.1, t * 0.55);
        const b = Math.PI, L = (v: number, off: number, w = 0) => f.at(v, b + w, off);
        k.cord('stripe', [L(0.86, t * 1.4), L(1.08, t * 2.0), L(1.17, t * 1.6), L(1.08, t * 0.8), L(0.95, t * 0.4)], [f.len * 0.055, t * 0.3], f.skin(1, b), { cols: 6, up: V(1, 0, 0) });
      }
    },
  },
);
