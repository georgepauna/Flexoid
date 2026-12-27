import type { BufferAttribute } from 'three';
import { hyp } from '../core/math';
import { type GamePiece, hang, mittens } from '../game/bake';
import { armPieces, closeArms } from '../game/arms';
import type { GameArrays, GameChannel, GameData, GameOptions } from '../game/data';
import { Cuttings, type FacetFace, type Facets } from './index';
import { greyed, LEAST } from './light';
import { shaped, told } from './paint';

/**
 * The game build of a faceted figure. A triangle is one colour all over and faces one way, and that is told once: its
 * first corner says it (what a card calls the provoking vertex), so that corners are shared all the same and there is
 * about one to a triangle, not three. There is no picture. What a level further off has is what the level before it
 * had with more of the corners gone, so that little of a figure changes where one takes over from the other.
 */

/** How many times bigger the triangles of each level are made than those of the one before. */
const STEPS = [[], [1.3], [1.3, 1.6], [1.3, 1.6, 1.7]];

type Out = { pos: number[]; nor: number[]; uv: number[]; col: number[]; si: number[]; sw: number[]; idx: number[]; moved: number[][]; turned: number[][]; tinted: number[][]; owned: boolean[] };
const empty = (shapes: number): Out => ({ pos: [], nor: [], uv: [], col: [], si: [], sw: [], idx: [], moved: Array.from({ length: shapes }, () => []), turned: Array.from({ length: shapes }, () => []), tinted: Array.from({ length: shapes }, () => []), owned: [] });

/** So many triangles at the most: they are made bigger until they are so few. (A thing keeps its shape longer: nobody looks at a cup from as far as at a crowd.) */
function within(of: Cuttings, most: number, lod: number, smallest: number, thing = false): Facets[] {
  let steps = STEPS[lod];
  const cut = () => (thing ? of.cut(steps.slice(0, -1)) : of.cut(steps, smallest));
  let n = cut();
  for (let k = 0; k < 5 && most > 0 && n > most; k++) (steps = [...steps, Math.max(1.1, 1.05 * Math.sqrt(n / most))]), (n = cut());
  return of.done();
}

/** One of them. `who`: the face, null for things alone. */
export const bakeFacets = (pieces: GamePiece[], K: number, who: FacetFace | null, opts: Required<GameOptions>, joints?: ArrayLike<number>): GameData => new FacetBuilds(pieces, K, who, joints).at(opts);
/** What a figure is made of, kept so that every level of it is cut out of the same pieces, drawn once: they are not to change for as long as it is asked. */
export class FacetBuilds {
  /** The figure, and by its name each thing that stands alone: what they are cut out of, once they have been. */
  private figure: Cuttings | null;
  private alone = new Map<string, Cuttings>();
  private arms: FacetBuilds | null = null;
  /** How many triangles the figure was drawn in. */
  private from: number;
  /** `pieces`: what it is made of. Each may be given another material between two builds, of the same kind; nothing else of it may change. */
  constructor(readonly pieces: GamePiece[], private K: number, private who: FacetFace | null, private joints?: ArrayLike<number>) {
    const own = pieces.filter((p) => !p.thing || p.home), things = new Map<string, GamePiece[]>();
    for (const p of pieces) if (p.thing && !p.home) things.set(p.thing, [...(things.get(p.thing) ?? []), p]);
    this.figure = own.length ? new Cuttings(own, K, who) : null;
    for (const [id, of] of things) this.alone.set(id, new Cuttings(of, K, null, true));
    this.from = own.reduce((n, p) => n + (p.geometry.index?.count ?? 0) / 3, 0);
  }
  /** Its pieces have been given other colours, and this is the face in them. */
  paint(who: FacetFace | null): void {
    this.arms = null;
    this.who = who;
    if (who) this.figure?.paint(who);
  }
  /** The whole bake, as `bakeGameData` makes one for the other looks. */
  at(opts: Required<GameOptions>): GameData {
    const { K, joints } = this;
    if (opts.only === 'arms' && joints) {
      const d = (this.arms ??= new FacetBuilds(armPieces(this.pieces, joints), K, this.who, joints)).at({ ...opts, only: 'all', face: false });
      return closeArms({ ...d, opaque: parted(d.opaque), glass: d.glass && parted(d.glass) }, joints);
    }
    return laid(this.figure ? within(this.figure, opts.triangles, opts.lod, opts.smallest) : [], [...this.alone].map(([id, of]) => [id, within(of, opts.thing, opts.lod, 0, true)]), K, opts, joints, this.from);
  }
}

/** What was cut, as a game has it: the figure, and the things that stand alone. */
function laid(figure: Facets[], alone: [string, Facets[]][], K: number, opts: Required<GameOptions>, joints: ArrayLike<number> | undefined, from: number): GameData {
  // shapes laid over the pieces go with their corners: a face's where they are asked for, and what bends a thing always
  const moves = ({ piece: p, geometry }: Facets): BufferAttribute[] => (opts.face || p.thing ? ((geometry.morphAttributes.position as BufferAttribute[] | undefined) ?? []) : []);
  const names = [...new Set(figure.flatMap((f) => moves(f).map((m) => m.name)))], close = opts.lod <= 1 && opts.face;
  const fewer = opts.bones === 'few', mitts = fewer && joints ? mittens(joints, K) : null;
  const channels = new Map<Out, Record<string, GameChannel>>(), bare = new Map<Out, number[]>();
  const lay = (o: Out, f: Facets, shapes: string[], rigid: boolean, glass: boolean, looks: boolean) => {
    const p = f.piece, { tri, pos, geometry: from } = f, si = from.getAttribute('skinIndex')?.array, sw = from.getAttribute('skinWeight')?.array, base = from.getAttribute('position').array, tint = p.material.color;
    const moved = shapes.map((n) => moves(f).find((m) => m.name === n)?.array ?? null), hues = shapes.map((n) => (looks ? ((from.morphAttributes.color as BufferAttribute[] | undefined)?.find((m) => m.name === n)?.array ?? null) : null));
    const at = new Map<number, number>(), first = o.pos.length / 3;
    const put = (v: number): number => {
      const n = o.pos.length / 3;
      for (let q = 0; q < 3; q++) o.pos.push(pos[v * 3 + q]), o.nor.push(0), o.col.push(0);
      if (glass) o.col.push(p.material.opacity);
      o.uv.push(0, 0);
      moved.forEach((m, k) => { for (let q = 0; q < 3; q++) o.moved[k].push(m ? m[v * 3 + q] : 0), o.turned[k].push(0), o.tinted[k].push(0); });
      if (!rigid) hang(o.si, o.sw, base, si, sw, v, fewer, mitts);
      o.owned.push(false);
      return n;
    };
    const has = (v: number): number => { let n = at.get(v); if (n === undefined) at.set(v, (n = put(v))); return n; };
    for (let t = 0; t < tri.length; t += 3) {
      const v = [tri[t], tri[t + 1], tri[t + 2]], n = v.map(has);
      // the corner that says it: one that says nothing yet, or another in the same place
      let k = o.owned[n[0]] ? (o.owned[n[1]] ? (o.owned[n[2]] ? -1 : 2) : 1) : 0;
      if (k < 0) (k = 0), (n[0] = put(v[0]));
      const a = n[k];
      o.owned[a] = true;
      o.idx.push(a, n[(k + 1) % 3], n[(k + 2) % 3]);
      const faces = (shape: ArrayLike<number> | null): [number, number, number] => {
        const c = (i: number, q: number) => pos[v[i] * 3 + q] + (shape ? shape[v[i] * 3 + q] : 0);
        const ux = c(1, 0) - c(0, 0), uy = c(1, 1) - c(0, 1), uz = c(1, 2) - c(0, 2), wx = c(2, 0) - c(0, 0), wy = c(2, 1) - c(0, 1), wz = c(2, 2) - c(0, 2);
        const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = hyp(x, y, z) || 1;
        return [x / l, y / l, z / l];
      };
      const flat = moved.length ? faces(null) : f.faces.subarray(t, t + 3), way = f.faces.subarray(t, t + 3), size = glass ? 4 : 3, color = greyed(f.tone[t] * tint.r, f.tone[t + 1] * tint.g, f.tone[t + 2] * tint.b);
      for (let q = 0; q < 3; q++) (o.nor[a * 3 + q] = way[q]), (o.col[a * size + q] = color[q]);
      const own = told(pos, v[k], v[(k + 1) % 3], v[(k + 2) % 3], way[0], way[1], way[2], f.planes?.[t / 3] ? 0 : f.paint);
      (o.uv[a * 2] = f.glow ? f.glow[t / 3] : shaped(pos, v[k], v[(k + 1) % 3], v[(k + 2) % 3], way[0], way[1], way[2], own)), (o.uv[a * 2 + 1] = own);
      if (looks)
        for (let i = 0; i < shapes.length; i++) {
          const m = moved[i], h = hues[i];
          if (m && v.some((x) => m[x * 3] || m[x * 3 + 1] || m[x * 3 + 2])) faces(m).forEach((x, q) => (o.turned[i][a * 3 + q] = x - flat[q]));
          if (!h) continue;
          const mean = [0, 1, 2].map((q) => ((h[v[0] * 3 + q] + h[v[1] * 3 + q] + h[v[2] * 3 + q]) / 3) * f.tone[t + q]);
          greyed(mean[0] * tint.r, mean[1] * tint.g, mean[2] * tint.b).forEach((x, q) => (o.tinted[i][a * 3 + q] = x - LEAST));
        }
    }
    if (!glass && (p.key === 'body_skin' || p.key === 'body_head' || p.key === 'body_ear') && o.pos.length / 3 > first) bare.set(o, [...(bare.get(o) ?? []), first, o.pos.length / 3 - first]);
    if (opts.channels) {
      const list = channels.get(o) ?? channels.set(o, {}).get(o)!;
      (list[p.key] ??= { at: [], color: [tint.r, tint.g, tint.b], grey: 1, drawn: true }).at.push(first, o.pos.length / 3 - first);
    }
  };
  const arrays = (o: Out, shapes: string[], alpha: boolean): GameArrays => {
    const some = (of: number[][]) => ((list) => (list.length ? Object.fromEntries(list) : null))(shapes.map((name, k) => [name, new Float32Array(of[k])] as const).filter(([, m]) => m.some((x) => x !== 0)));
    const nv = o.pos.length / 3;
    return {
      position: new Float32Array(o.pos),
      normal: new Float32Array(o.nor),
      uv: alpha ? null : new Float32Array(o.uv),
      inkId: null,
      color: Uint16Array.from(o.col, (c) => Math.max(0, Math.min(65535, Math.round(c * 65535)))),
      skinIndex: new Uint8Array(o.si),
      skinWeight: new Uint8Array(o.sw),
      index: nv > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx),
      shapes: some(o.moved),
      turns: some(o.turned),
      tints: some(o.tinted),
      ...(channels.has(o) ? { channels: channels.get(o)! } : {}),
      ...(bare.has(o) ? { bare: bare.get(o)! } : {}),
    };
  };
  const body = empty(0), glass = empty(0), face = empty(names.length);
  for (const f of figure) {
    const clear = f.piece.material.transparent, moving = !clear && moves(f).length > 0;
    lay(clear ? glass : moving ? face : body, f, moving ? names : [], false, clear, moving && close);
  }
  const things = alone.map(([id, parts]) => {
    const shapes = [...new Set(parts.flatMap((f) => moves(f).map((m) => m.name)))], o = empty(shapes.length);
    for (const f of parts) lay(o, f, shapes, true, false, true);
    return { id, arrays: arrays(o, shapes, false) };
  }).filter((t) => t.arrays.index.length);
  const count = (o: Out) => o.idx.length / 3;
  return {
    K,
    faceted: true,
    opaque: arrays(body, [], false),
    glass: glass.idx.length ? arrays(glass, [], true) : null,
    face: face.idx.length ? arrays(face, names, false) : null,
    ...(things.length ? { things } : {}),
    // (white, for a renderer that will have one)
    atlas: new Uint8Array(4 * 4 * 4).fill(255),
    side: 4,
    sharp: false,
    made: null,
    glow: null,
    small: 0,
    stats: { triangles: count(body) + count(glass) + count(face), from, hidden: 0, worst: 0, tile: 0, ...(things.length ? { things: things.reduce((n, t) => n + t.arrays.index.length / 3, 0) } : {}) },
  };
}

/** The same mesh with every triangle on three corners of its own, each saying what the first of them said: for what cuts it, and for a file that knows of no such thing. */
export function parted(a: GameArrays): GameArrays {
  const n = a.index.length, nv = a.position.length / 3, ix = a.index;
  const own = <T extends ArrayLike<number>>(from: T | null, first = false): T => {
    if (!from) return from as unknown as T;
    const per = from.length / nv, out = new (from.constructor as new (n: number) => Float32Array)(n * per);
    for (let i = 0; i < n; i++) for (let k = 0; k < per; k++) out[i * per + k] = from[ix[first ? i - (i % 3) : i] * per + k];
    return out as unknown as T;
  };
  const each = (by: Record<string, Float32Array> | null, first: boolean) => by && Object.fromEntries(Object.entries(by).map(([name, m]) => [name, own(m, first)]));
  const channels = a.channels && Object.fromEntries(Object.entries(a.channels).map(([name, ch]) => {
    const at: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!ch.at.some((s, k) => k % 2 === 0 && ix[i] >= s && ix[i] < s + ch.at[k + 1])) continue;
      if (at.length && at[at.length - 2] + at[at.length - 1] === i) at[at.length - 1]++;
      else at.push(i, 1);
    }
    return [name, { ...ch, at }];
  }));
  return {
    position: own(a.position), normal: own(a.normal, true), uv: a.uv && own(a.uv, true), inkId: a.inkId && own(a.inkId, true), color: own(a.color, true),
    skinIndex: own(a.skinIndex), skinWeight: own(a.skinWeight), index: n > 65535 ? Uint32Array.from({ length: n }, (_, i) => i) : Uint16Array.from({ length: n }, (_, i) => i),
    shapes: each(a.shapes, false), turns: each(a.turns, true), tints: each(a.tints, true), ...(channels ? { channels } : {}),
  };
}
