import type { DataTexture, MeshStandardMaterial, SkinnedMesh } from 'three';
import { AtlasInput, Rect, sharpAtlas } from '../game/atlas';
import { clamp, hyp } from '../core/math';
import type { GameArrays } from '../game/data';
import { thin, ThinMesh } from '../game/simplify';
import { Animal } from './Animal';
import type { Sink } from '../core/builder';
import { joined, thinSurface } from './thin';
import type { AnimalConfig } from './types';

/**
 * The game build of an animal: all of it as one skinned mesh with one picture, and a second one for what is seen
 * through. It is made for the renderer that draws people, and laid out as theirs is (`game/bake.ts`).
 *
 * One animal, drawn half as finely as usual, is what levels 1 to 3 are made of. Its skin is no grid: edges are taken out of
 * it (`thin.ts`) before its coat is laid out flat. What sits on it (hooves, eyes, teeth, horns, locks) is made of grids, and is
 * thinned row by row as a person's clothes are. The coat is painted for each level, and has a square of its picture for
 * itself; the inked tiles of the rest have a block each.
 */
export interface AnimalLevel {
  lod: number;
  opaque: GameArrays;
  glass: GameArrays | null;
  /** RGBA, `side` pixels square, laid out in blocks. */
  atlas: Uint8Array;
  side: number;
  /** Level 0: roughness and metalness, and what glows if anything does, `small` pixels square. */
  made: Uint8Array | null;
  glow: Uint8Array | null;
  small: number;
  triangles: number;
  /** A place in the picture that is white and dull all round, and the number the coat has among the surfaces: for what is laid on it (`layPatches`). */
  white: [number, number];
  coat: number;
}
/** Triangles in all (0: as many as it takes), pixels of the picture and those of the coat on it. */
const LEVELS = [
  { triangles: 0, atlas: 2048, coat: 1024 },
  { triangles: 8000, atlas: 1024, coat: 512 },
  { triangles: 4000, atlas: 512, coat: 256 },
  { triangles: 2000, atlas: 256, coat: 128 },
];
/** How finely the animal is drawn that levels 1 to 3 are made of. */
const DRAWN = 0.5;
/** An animal lower than this, in metres, is made with so much of the triangles; and how much of them all are the locks' of its coat, and those of hooves, eyes, teeth and what it wears. The skin has the rest. */
const SMALL = 0.5, FEWER = 0.25, LOCKS = 0.28, SOLID = 0.22;
/** How far a whole step from black to white counts, metres on something 1.75 m tall: a quill is light at its tip alone. */
const PAINT = 0.06;
/** One piece grows out of another when it begins where that ends, to this many metres. */
const NEAR = 1e-4;
/** A grid of the coat with so many points is no lock but an ear, a lid or a bill. */
const LARGE = 64;
/** A surface that is no grid (a wing) is thinned as the skin is from so many triangles on; under that it is a thing by itself, and stays or goes. All of them have at most so much of the triangles, and what costs less than so many metres on something 1.75 m tall goes in any case; a step from black to white counts as so many. */
const SHEET = 64, SHEETS = 0.2, FLAT = 0.002, PANES = 0.1;
/** Strands that would take so much of what hooves and eyes have, as simple as they get, are thinned with the locks (silk, suckers, the veins of a wing). */
const STRANDS = 0.25;
/** How much of a claw is out of the skin that had to be drawn back into it. */
const OUT = 0.7;
/** How much wider a lock may be drawn that stands for more than itself. */
const WIDER = 2;
/** Lines finer than a pixel from where these levels are seen. */
const FINE = ['whisker', 'whiskers'];
/** What stands in the skin of a toe or a jaw. */
const STANDS = ['claw', 'tooth'];
/** What counts as dull, by its roughness. */
const DULL = 0.6;
/** What lies on the white of an eye. */
const EYE = ['iris', 'pupil', 'glint'];
/** The longest a triangle may run over a tile, in repeats: what is longer is a sliver across a seam. */
const CAP = 1.5;

const arr = (m: SkinnedMesh, name: string) => m.geometry.getAttribute(name)?.array as ArrayLike<number> | undefined;

/** The levels that are asked for, `side` the most pixels their pictures have a side (0: as many as is usual); and the animal they were made of. */
export function animalLevels(config: AnimalConfig, lods = [1, 2, 3], side = 0): { levels: AnimalLevel[]; animal: Animal } {
  const own = config.detail ?? 1, made = new Map<number, Animal>();
  const at = (detail: number) => made.get(detail) ?? made.set(detail, new Animal({ ...config, detail })).get(detail)!;
  const levels = lods.map((lod) => {
    const animal = at(lod ? DRAWN * own : own), pos = arr(animal.meshes[0], 'position')!;
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < pos.length; i += 3) (lo = Math.min(lo, pos[i])), (hi = Math.max(hi, pos[i]));
    const tall = hi - lo;
    return weld(animal, lod, LEVELS[lod].triangles * (tall < SMALL ? FEWER : 1), tall, side);
  });
  return { levels, animal: at(DRAWN * own) };
}
/** What is drawn: a mesh of the animal's, or its skin made coarser. */
interface Drawn { mesh: SkinnedMesh; pos: ArrayLike<number>; nor: ArrayLike<number>; uv: ArrayLike<number>; si: ArrayLike<number>; sw: ArrayLike<number>; col?: ArrayLike<number>; idx: ArrayLike<number>; map: DataTexture | null; sink?: Pick<Sink, 'grids' | 'frame' | 'pockets'> }

/** The middle of a row of a grid in what `of` says of its vertices: a ring has the vertex of its seam twice. */
function mid(pos: ArrayLike<number>, of: ArrayLike<number>, v: number, C: number): V3 {
  const w = v + C - 1, n = C > 3 && hyp(pos[v * 3] - pos[w * 3], pos[v * 3 + 1] - pos[w * 3 + 1], pos[v * 3 + 2] - pos[w * 3 + 2]) < 1e-6 ? C - 1 : C, out: V3 = [0, 0, 0];
  for (let c = 0; c < n; c++) for (let e = 0; e < 3; e++) out[e] += of[(v + c) * 3 + e] / n;
  return out;
}
/**
 * What went altogether leaves its end and its colour to what it grew out of: a quill is a dark piece and a pale one, and
 * is as long and as pale at its tip without the second.
 */
function heir(d: Drawn, grids: number[]): void {
  const left = new Uint8Array(d.pos.length / 3), n = grids.length / 3, gone: { at: V3; end: V3; tint: V3 }[] = [], stay: number[] = [];
  for (let k = 0; k < d.idx.length; k++) left[d.idx[k]] = 1;
  const middle = (of: ArrayLike<number>, g: number, last: boolean) => mid(d.pos, of, grids[g * 3] + (last ? (grids[g * 3 + 1] - 1) * grids[g * 3 + 2] : 0), grids[g * 3 + 2]);
  for (let g = 0; g < n; g++) {
    if (left.subarray(grids[g * 3], grids[g * 3] + grids[g * 3 + 1] * grids[g * 3 + 2]).includes(1)) stay.push(g);
    else gone.push({ at: middle(d.pos, g, false), end: middle(d.pos, g, true), tint: d.col ? middle(d.col, g, true) : [0, 0, 0] });
  }
  if (!gone.length) return;
  const pos = Float32Array.from(d.pos), col = d.col && Float32Array.from(d.col);
  for (const g of stay) {
    let to = middle(d.pos, g, true), tint: V3 | null = null;
    // (a banded one is a chain of them)
    for (let i = 0, next; i < 8 && (next = gone.find((o) => hyp(o.at[0] - to[0], o.at[1] - to[1], o.at[2] - to[2]) < NEAR)); i++) (to = next.end), (tint = next.tint);
    if (!tint) continue;
    const C = grids[g * 3 + 2], v = grids[g * 3] + (grids[g * 3 + 1] - 1) * C;
    for (let c = 0; c < C; c++) for (let e = 0; e < 3; e++) (pos[(v + c) * 3 + e] = to[e]), col && (col[(v + c) * 3 + e] = tint[e]);
  }
  d.pos = pos;
  if (col) d.col = col;
  // (a ring drawn together to a point has a triangle less for each side)
  const same = (a: number, b: number) => pos[a * 3] === pos[b * 3] && pos[a * 3 + 1] === pos[b * 3 + 1] && pos[a * 3 + 2] === pos[b * 3 + 2], idx: number[] = [];
  for (let k = 0; k < d.idx.length; k += 3) { const [a, b, c] = [d.idx[k], d.idx[k + 1], d.idx[k + 2]]; if (!same(a, b) && !same(b, c) && !same(a, c)) idx.push(a, b, c); }
  d.idx = idx;
}
/**
 * Of locks that are as simple as they get and still too many, so many triangles' worth, and the wider for it: half of that goes to
 * the longest (an ear, a feather of the tail), and the rest evenly over all the others.
 */
function sparse(d: Drawn, grids: number[], to: number): void {
  const n = grids.length / 3, owner = new Int32Array(d.pos.length / 3).fill(-1), tris = new Int32Array(n), stay = new Uint8Array(n), long = new Float32Array(n), pos = Float32Array.from(d.pos), idx: number[] = [];
  for (let g = 0; g < n; g++) owner.fill(g, grids[g * 3], grids[g * 3] + grids[g * 3 + 1] * grids[g * 3 + 2]);
  let all = d.idx.length / 3, due = 0.5;
  for (let k = 0; k < d.idx.length; k += 3) if (owner[d.idx[k]] >= 0) tris[owner[d.idx[k]]]++;
  for (let g = 0; g < n; g++) if (tris[g]) {
    const R = grids[g * 3 + 1], C = grids[g * 3 + 2], a = mid(pos, pos, grids[g * 3], C), b = mid(pos, pos, grids[g * 3] + (R - 1) * C, C);
    long[g] = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  let first = to / 2, rest = to;
  for (const g of Array.from({ length: n }, (_, i) => i).filter((i) => tris[i]).sort((a, b) => long[b] - long[a] || a - b)) {
    if (first < tris[g]) break;
    (stay[g] = 1), (first -= tris[g]), (rest -= tris[g]), (all -= tris[g]);
  }
  const r = rest / all, wider = Math.min(WIDER, 1 / Math.sqrt(r));
  for (let g = 0; g < n; g++) {
    if (!tris[g] || stay[g] || (due += r) < 1) continue;
    (due -= 1), (stay[g] = 1);
    const C = grids[g * 3 + 2];
    for (let v = grids[g * 3], end = v + grids[g * 3 + 1] * C; v < end; v += C) {
      const m = mid(pos, pos, v, C);
      for (let c = 0; c < C; c++) for (let e = 0; e < 3; e++) pos[(v + c) * 3 + e] = m[e] + (pos[(v + c) * 3 + e] - m[e]) * wider;
    }
  }
  for (let k = 0; k < d.idx.length; k += 3) if (owner[d.idx[k]] < 0 || stay[owner[d.idx[k]]]) idx.push(d.idx[k], d.idx[k + 1], d.idx[k + 2]);
  (d.pos = pos), (d.idx = idx);
}
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const on = (a: V3, u: V3, s: number, v: V3, t: number): V3 => [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, a[2] + u[2] * s + v[2] * t];
const corner = (pos: ArrayLike<number>, v: number): V3 => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
/** The place of a triangle nearest to `p`: over its face, else on the nearest of its edges. */
function closest(a: V3, b: V3, c: V3, p: V3): V3 {
  const u = less(b, a), v = less(c, a), w = less(p, a), uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), det = uu * vv - uv * uv;
  if (det > 1e-30) {
    const s = (vv * wu - uv * wv) / det, t = (uu * wv - uv * wu) / det;
    if (s >= 0 && t >= 0 && s + t <= 1) return on(a, u, s, v, t);
  }
  const e = less(c, b), along = (from: V3, way: V3): V3 => on(from, way, clamp(dot(less(p, from), way) / (dot(way, way) || 1), 0, 1), way, 0);
  let best = a, least = Infinity;
  for (const q of [along(a, u), along(a, v), along(b, e)]) { const d = less(p, q), far = dot(d, d); if (far < least) (least = far), (best = q); }
  return best;
}
/** The place of a mesh nearest to `p`. */
function nearest(pos: ArrayLike<number>, idx: ArrayLike<number>, p: V3): V3 {
  let best = p, least = Infinity;
  for (let k = 0; k < idx.length; k += 3) {
    const q = closest(corner(pos, idx[k]), corner(pos, idx[k + 1]), corner(pos, idx[k + 2]), p), d = less(p, q), far = dot(d, d);
    if (far < least) (least = far), (best = q);
  }
  return best;
}
/** How far from `from` along `way` a mesh is first met, from either side, if that is less than `far`. */
function meets(pos: ArrayLike<number>, idx: ArrayLike<number>, from: V3, way: V3, far: number): number | null {
  let least = far;
  for (let k = 0; k < idx.length; k += 3) {
    const a = corner(pos, idx[k]), u = less(corner(pos, idx[k + 1]), a), v = less(corner(pos, idx[k + 2]), a), n = cross(way, v), det = dot(u, n);
    if (Math.abs(det) < 1e-30) continue;
    const w = less(from, a), s = dot(w, n) / det, m = cross(w, u), t = dot(way, m) / det, d = dot(v, m) / det;
    if (s >= 0 && t >= 0 && s + t <= 1 && d >= 0 && d < least) least = d;
  }
  return least < far ? least : null;
}
/**
 * What stands in the skin (a claw, a tooth) is drawn back into it where its root would be out of it: a toe is
 * shorter in a skin of few triangles, and the claw would lie before it.
 */
function seated(d: Drawn, grids: number[], skin: Drawn): void {
  const pos = Float32Array.from(d.pos);
  for (let g = 0; g < grids.length; g += 3) {
    const v = grids[g], C = grids[g + 2], end = v + grids[g + 1] * C, first = mid(d.pos, d.pos, v, C), last = mid(d.pos, d.pos, end - C, C);
    const near1 = nearest(skin.pos, skin.idx, first), near2 = nearest(skin.pos, skin.idx, last), far1 = Math.sqrt(dot(less(near1, first), less(near1, first))), far2 = Math.sqrt(dot(less(near2, last), less(near2, last)));
    const [root, at, off, tip, over] = far1 <= far2 ? [first, near1, far1, last, far2] : [last, near2, far2, first, far1];
    if (off > 0.85 * over) continue; // (it lies along the skin)
    const way = less(root, tip), long = Math.sqrt(dot(way, way)) || 1e-30, to: V3 = [way[0] / long, way[1] / long, way[2] / long], out = meets(skin.pos, skin.idx, tip, to, 4 * long);
    // (past a toe that is narrower as well: to the skin next to its root)
    const by = out === null ? less(at, root) : on([0, 0, 0], to, out > long ? out - OUT * long : 0, to, 0);
    for (let i = v; i < end; i++) for (let e = 0; e < 3; e++) pos[i * 3 + e] += by[e];
  }
  d.pos = pos;
}
/** The surfaces of a mesh that are no grids and have more than a few triangles, taken out of it. */
function sheets(d: Drawn): Drawn | null {
  const nv = d.pos.length / 3, one = joined(d.pos, d.idx), top = Int32Array.from({ length: nv }, (_, i) => i), find = (i: number) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; }, { grids } = d.sink!, own = new Uint8Array(nv), many = new Int32Array(nv), of: number[] = [], rest: number[] = [];
  for (let g = 0; g < grids.length; g += 3) own.fill(1, grids[g], grids[g] + grids[g + 1] * grids[g + 2]);
  for (let k = 0; k < d.idx.length; k += 3) if (!own[d.idx[k]]) for (const e of [1, 2]) { const a = find(one[d.idx[k]]), b = find(one[d.idx[k + e]]); if (a !== b) top[Math.max(a, b)] = Math.min(a, b); }
  for (let k = 0; k < d.idx.length; k += 3) if (!own[d.idx[k]]) many[find(one[d.idx[k]])]++;
  for (let k = 0; k < d.idx.length; k += 3) (!own[d.idx[k]] && many[find(one[d.idx[k]])] >= SHEET ? of : rest).push(d.idx[k], d.idx[k + 1], d.idx[k + 2]);
  if (!of.length) return null;
  d.idx = rest;
  return { ...d, idx: of, sink: undefined };
}
/** Those grids of a mesh that have so many points, by themselves; what is in none counts as large. */
function only(d: Drawn, of: (points: number) => boolean): Drawn {
  const { grids, frame, pockets } = d.sink!, stay = new Uint8Array(d.pos.length / 3), place = new Map<number, number>(), own: number[] = [], idx: number[] = [];
  for (let g = 0; g < grids.length; g += 3) if (of(grids[g + 1] * grids[g + 2])) place.set(g / 3, own.length / 3), own.push(grids[g], grids[g + 1], grids[g + 2]), stay.fill(1, grids[g], grids[g] + grids[g + 1] * grids[g + 2]);
  if (of(Infinity)) { const none = new Uint8Array(stay.length).fill(1); for (let g = 0; g < grids.length; g += 3) none.fill(0, grids[g], grids[g] + grids[g + 1] * grids[g + 2]); none.forEach((n, v) => n && (stay[v] = 1)); }
  for (let k = 0; k < d.idx.length; k += 3) if (stay[d.idx[k]]) idx.push(d.idx[k], d.idx[k + 1], d.idx[k + 2]);
  const moved = (list: number[], n: number) => { const out: number[] = []; for (let k = 0; k < list.length; k += n) if (place.has(list[k])) out.push(place.get(list[k])!, ...list.slice(k + 1, k + n)); return out; };
  return { ...d, idx, sink: { grids: own, frame: moved(frame, 3), pockets: moved(pockets, 4) } };
}
function weld(animal: Animal, lod: number, most: number, tall: number, side: number): AnimalLevel {
  const { meshes, sinks } = animal, own = LEVELS[lod], set = side && side < own.atlas ? { atlas: side, coat: Math.min(own.coat, side >> 1) } : own, skin = meshes[0], size = Math.max(tall, 0.05) / 1.75;
  const all: Drawn[] = meshes.filter((m) => !most || !FINE.includes(m.name)).map((m) => ({ mesh: m, pos: arr(m, 'position')!, nor: arr(m, 'normal')!, uv: arr(m, 'uv')!, si: arr(m, 'skinIndex')!, sw: arr(m, 'skinWeight')!, col: (m.material as MeshStandardMaterial).vertexColors ? arr(m, 'color') : undefined, idx: m.geometry.index!.array, map: (m.material as MeshStandardMaterial).map as DataTexture | null, sink: sinks.get(m) }));
  // 1. thin
  if (most) {
    // (each kind has a share of its own: of one budget the locks, which are many, would leave no hoof; what one has no use for goes to the next)
    // (and what is large among the locks, an ear, a lid or a bill, is no lock)
    const locks: Drawn[] = [], solid: Drawn[] = [], wide: Drawn[] = [], sum = (of: Drawn[]) => of.reduce((n, d) => n + d.idx.length / 3, 0);
    for (const d of all.slice()) {
      if (!sinks.has(d.mesh)) continue;
      const sheet = sheets(d);
      if (sheet) all.push(sheet), wide.push(sheet);
      if (d.mesh.userData.inkValleys !== false) {
        const { grids, frame, pockets } = d.sink!, n = grids.length / 3;
        const least = n * 6 > STRANDS * SOLID * most ? thin([{ pos: d.pos, si: d.si, sw: d.sw, idx: d.idx, grids, frame, pockets }], 0, 0.1 * size, Infinity, 0, 0, true).triangles : 0;
        (least > STRANDS * SOLID * most ? locks : solid).push(d);
        continue;
      }
      const large = only(d, (points) => points >= LARGE);
      if (large.idx.length) all.push(large), solid.push(large);
      locks.push(Object.assign(d, only(d, (points) => points < LARGE)));
    }
    const few = Math.min(sum(locks), Math.round(LOCKS * most)), firm = Math.min(sum(solid), Math.round(SOLID * most)), broad = sum(wide);
    for (const d of wide) d.idx = thinSurface({ pos: d.pos, nor: d.nor, si: d.si, sw: d.sw, idx: d.idx, col: d.col ?? new Float32Array(d.pos.length), shade: PANES * size, flat: FLAT * size }, Math.min(d.idx.length / 3, Math.round((SHEETS * most * d.idx.length) / 3 / broad)));
    const { atlas, color, coat } = animal.coarser(most - few - firm - sum(wide), set.coat);
    all[0] = { mesh: skin, pos: atlas.pos, nor: atlas.nor, uv: atlas.uv, si: atlas.si, sw: atlas.sw, col: color, idx: atlas.idx, map: coat };
    let left = most - atlas.idx.length / 3 - sum(wide);
    for (const d of solid) if (STANDS.includes(d.mesh.name)) seated(d, d.sink!.grids, all[0]);
    const thinned = (on: Drawn[], to: number) => {
      const of: ThinMesh[] = on.map((d) => { const { grids, frame, pockets } = d.sink!; return { pos: d.pos, si: d.si, sw: d.sw, idx: d.idx, grids, frame, pockets, col: d.col }; });
      thin(of, to, 0.1 * size, Infinity, PAINT * size, 0, true).idx.forEach((ix, i) => ((on[i].idx = ix), heir(on[i], of[i].grids)));
      const now = sum(on);
      if (on === locks && now > to) on.forEach((d, i) => sparse(d, of[i].grids, (to * d.idx.length) / 3 / now));
      left -= sum(on);
    };
    if (locks.length) thinned(locks, few);
    if (solid.length) thinned(solid, left);
  }

  // 2. the picture
  const input: AtlasInput = { tiles: [], squares: [], plains: [] };
  const where = all.map(({ mesh: m, uv, idx: ix, map }): { kind: 'tile' | 'square' | 'plain'; key: string } | null => {
    const mat = m.material as MeshStandardMaterial, look = { rough: mat.roughness, metal: mat.metalness };
    if (mat.transparent) return null;
    if (m === skin) return input.squares.push({ key: 'coat', data: map!.image.data as Uint8Array, size: map!.image.width, side: Math.min(set.coat, map!.image.width), ...look }), { kind: 'square', key: 'coat' };
    if (map?.image?.data) {
      // (a `uuid` is another one each time, and blocks of one size lie in the order of their names)
      const key = map.name || `#${all.findIndex((d) => (d.mesh.material as MeshStandardMaterial).map === mat.map)}`;
      let t = input.tiles.find((q) => q.key === key);
      if (!t) input.tiles.push((t = { key, data: map.image.data as Uint8Array, size: map.image.width, extU: 0.02, extV: 0.02, ...look }));
      for (let k = 0; k < ix.length; k += 3) {
        const run = (c: number) => { const a = uv[ix[k] * 2 + c], b = uv[ix[k + 1] * 2 + c], d = uv[ix[k + 2] * 2 + c]; return Math.max(a, b, d) - Math.min(a, b, d); }, u = run(0), v = run(1);
        if (u <= CAP && v <= CAP) (t.extU = Math.max(t.extU, u + 0.02)), (t.extV = Math.max(t.extV, v + 0.02));
      }
      return { kind: 'tile', key };
    }
    const key = `${look.rough}|${look.metal}`;
    if (!input.plains.some((q) => q.key === key)) input.plains.push({ key, glow: null, ...look });
    return { kind: 'plain', key };
  });
  // (there is always a white and dull spot, for a wound: eyes alone would be too bright a one)
  const dull = (): { key: string; rough: number } | undefined => input.plains.filter((p) => p.metal === 0 && p.rough >= DULL).sort((a, b) => b.rough - a.rough)[0];
  if (!dull()) input.plains.push({ key: '0.9|0', glow: null, rough: 0.9, metal: 0 });
  const A = set.atlas, atlas = sharpAtlas(input, A), spot = atlas.plain.get(dull()!.key)!;

  // 3. weld
  const make = () => ({ pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], ink: [] as number[], idx: [] as number[] });
  const solid = make(), glass = make(), surfaces: string[] = [];
  const surface = (m: SkinnedMesh) => {
    // (what has no line of its own is one with what it lies on, the eye or the coat; and locks lie on each other everywhere: the hollows between them are not drawn)
    const name = m.userData.ink ?? (EYE.includes(m.name) ? 'eyeWhite' : 'coat');
    if (!surfaces.includes(name)) surfaces.push(name);
    return (surfaces.indexOf(name) % 126) + (m.userData.inkValleys === false ? 128 : 0);
  };
  all.forEach(({ mesh: m, pos, nor, uv, si, sw, col, idx: ix }, i) => {
    if (!ix.length) return;
    const mat = m.material as MeshStandardMaterial, o = mat.transparent ? glass : solid, ink = mat.transparent ? 0 : surface(m), w = where[i];
    const tint = [mat.color.r, mat.color.g, mat.color.b];
    const q: Rect | null = w && atlas[w.kind].get(w.key)!, tiled = w?.kind === 'tile', at = new Map<number, number>(), side = q ? q.w : 0;
    for (let k = 0; k < ix.length; k += 3) {
      const low = (c: number) => (tiled ? Math.floor(Math.min(uv[ix[k] * 2 + c], uv[ix[k + 1] * 2 + c], uv[ix[k + 2] * 2 + c]) + 1e-6) : 0), du = low(0), dv = low(1), wrap = (n: number) => ((n % 64) + 64) % 64;
      for (let c = 0; c < 3; c++) {
        const v = ix[k + c], key = (v * 64 + wrap(du)) * 64 + wrap(dv);
        let n = at.get(key);
        if (n === undefined) {
          at.set(key, (n = o.pos.length / 3));
          for (let e = 0; e < 3; e++) o.pos.push(pos[v * 3 + e]), o.nor.push(nor[v * 3 + e]), o.col.push((col ? col[v * 3 + e] : 1) * tint[e]);
          if (mat.transparent) o.col.push(mat.opacity);
          else {
            o.ink.push(ink);
            if (tiled) o.uv.push((q!.x + Math.min(q!.w - 0.5, (uv[v * 2] - du) * atlas.r)) / A, (q!.y + Math.min(q!.h - 0.5, (uv[v * 2 + 1] - dv) * atlas.r)) / A);
            else if (w!.kind === 'square') o.uv.push((q!.x + uv[v * 2] * side) / A, (q!.y + uv[v * 2 + 1] * side) / A);
            else o.uv.push((q!.x + q!.w / 2) / A, (q!.y + q!.h / 2) / A);
          }
          // (weights go out as bytes that add up to 255 exactly)
          const sum = sw[v * 4] + sw[v * 4 + 1] + sw[v * 4 + 2] + sw[v * 4 + 3] || 1, b = [0, 1, 2, 3].map((e) => Math.floor((sw[v * 4 + e] / sum) * 255)), most = b.indexOf(Math.max(...b));
          b[most] += 255 - b[0] - b[1] - b[2] - b[3];
          for (let e = 0; e < 4; e++) o.si.push(b[e] ? si[v * 4 + e] : 0), o.sw.push(b[e]);
        }
        o.idx.push(n);
      }
    }
  });
  const arrays = (o: typeof solid, clear: boolean): GameArrays => ({
    position: new Float32Array(o.pos), normal: new Float32Array(o.nor), uv: clear ? null : new Float32Array(o.uv), inkId: clear ? null : new Uint8Array(o.ink),
    color: Uint16Array.from(o.col, (c) => Math.max(0, Math.min(65535, Math.round(c * 65535)))),
    skinIndex: new Uint8Array(o.si), skinWeight: new Uint8Array(o.sw), index: o.pos.length / 3 > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx),
    shapes: null, turns: null, tints: null,
  });
  return { lod, opaque: arrays(solid, false), glass: glass.idx.length ? arrays(glass, true) : null, atlas: atlas.px, side: A, made: lod ? null : atlas.made, glow: lod ? null : atlas.glow, small: lod ? 0 : atlas.side, white: [(spot.x + spot.w / 2) / A, (spot.y + spot.h / 2) / A], coat: Math.max(0, surfaces.indexOf('coat')), triangles: (solid.idx.length + glass.idx.length) / 3 };
}
