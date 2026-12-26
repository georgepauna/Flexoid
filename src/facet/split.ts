import { BufferAttribute, BufferGeometry } from 'three';
import { hyp } from '../core/math';
import { chance } from './cut';

/**
 * A mesh with corners enough to be cut from. `cut` leaves corners that were there and makes none, so cloth drawn in two
 * columns would stay two columns broad: here every edge longer than `most` is parted, not quite in its middle, until none
 * is. `most` may be said by corner; of an edge the less of its two counts. `from` says of each new corner which one before it it was made after, for whatever is known by corner; `ends` which two it lies between, and `share` how far from the first of them.
 */
export function split(g: BufferGeometry, most: number | number[]): { geometry: BufferGeometry; from: number[]; ends: number[]; share: number[] } {
  const p = Array.from(g.getAttribute('position').array), old = p.length / 3, ends: number[] = [], share: number[] = [], from: number[] = [], each = typeof most === 'number' ? null : [...most];
  let ix = Array.from(g.index!.array);
  const long = (a: number, b: number): number => hyp(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  for (let round = 0; round < 12; round++) {
    const made = new Map<number, number>(), n = p.length / 3, out: number[] = [];
    /** The corner an edge is parted at, or -1 where it is short enough. */
    const parted = (a: number, b: number): number => {
      if (long(a, b) <= (each ? Math.min(each[a], each[b]) : (most as number))) return -1;
      const key = a < b ? a * n + b : b * n + a, was = made.get(key);
      if (was !== undefined) return was;
      // (the same place from either end, and for two edges that lie on each other, which is a seam)
      const d = p[a * 3] - p[b * 3] || p[a * 3 + 1] - p[b * 3 + 1] || p[a * 3 + 2] - p[b * 3 + 2], [u, v] = d < 0 ? [a, b] : [b, a], at = p.length / 3;
      const k = 0.36 + 0.28 * chance(p[u * 3] + p[v * 3], p[u * 3 + 1] + p[v * 3 + 1], p[u * 3 + 2] + p[v * 3 + 2], 3);
      for (let q = 0; q < 3; q++) p.push(p[u * 3 + q] + (p[v * 3 + q] - p[u * 3 + q]) * k);
      ends.push(u, v), share.push(k), from.push(u < old ? u : from[u - old]), each?.push(each[u]);
      made.set(key, at);
      return at;
    };
    for (let t = 0; t < ix.length; t += 3) {
      const v = [ix[t], ix[t + 1], ix[t + 2]], m = [parted(v[0], v[1]), parted(v[1], v[2]), parted(v[2], v[0])], many = m.filter((x) => x >= 0).length;
      if (!many) out.push(...v);
      else if (many === 3) out.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
      else {
        // (turned so that the first side is parted, and of two the second as well)
        const k = many === 1 ? m.findIndex((x) => x >= 0) : (m.findIndex((x) => x < 0) + 1) % 3, [a, b, c] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]], x = m[k], y = m[(k + 1) % 3];
        if (many === 1) out.push(a, x, c, x, b, c);
        else if (long(a, y) < long(x, c)) out.push(x, b, y, a, x, y, a, y, c);
        else out.push(x, b, y, a, x, c, x, y, c);
      }
    }
    ix = out;
    if (!made.size) break;
  }
  if (!from.length) return { geometry: g, from, ends, share };

  const geometry = new BufferGeometry(), nv = p.length / 3;
  /** What is said of each corner, said of the new ones as well. */
  const spread = (a: BufferAttribute, one = false): BufferAttribute => {
    const k = a.itemSize, to = new (a.array.constructor as new (n: number) => Float32Array)(nv * k);
    to.set(a.array as Float32Array);
    for (let i = 0; i < from.length; i++) {
      const v = (old + i) * k, u = ends[i * 2] * k, w = ends[i * 2 + 1] * k;
      for (let q = 0; q < k; q++) to[v + q] = to[u + q] + (to[w + q] - to[u + q]) * share[i];
      if (!one) continue;
      const l = hyp(to[v], to[v + 1], to[v + 2]) || 1;
      for (let q = 0; q < 3; q++) to[v + q] /= l;
    }
    return Object.assign(new BufferAttribute(to, k, a.normalized), { name: a.name });
  };
  for (const [name, a] of Object.entries(g.attributes)) if (name !== 'skinIndex' && name !== 'skinWeight') geometry.setAttribute(name, spread(a as BufferAttribute, name === 'normal'));
  const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  if (si && sw) {
    const Bones = si.array.constructor as new (n: number) => Float32Array, bones = new Bones(nv * 4), hung = new Float32Array(nv * 4), sum: [number, number][] = [];
    bones.set(si.array as Float32Array), hung.set(sw.array as Float32Array);
    for (let i = 0; i < from.length; i++) {
      // the four that hold the most of it, of all that hold either end
      sum.length = 0;
      for (const [v, much] of [[ends[i * 2], 1 - share[i]], [ends[i * 2 + 1], share[i]]])
        for (let k = 0; k < 4; k++) {
          const w = hung[v * 4 + k] * much;
          if (!w) continue;
          const has = sum.find((x) => x[0] === bones[v * 4 + k]);
          if (has) has[1] += w;
          else sum.push([bones[v * 4 + k], w]);
        }
      sum.sort((a, b) => b[1] - a[1]);
      sum.length = Math.min(4, sum.length);
      const all = sum.reduce((s, x) => s + x[1], 0) || 1;
      sum.forEach(([bone, w], k) => { (bones[(old + i) * 4 + k] = bone), (hung[(old + i) * 4 + k] = w / all); });
    }
    geometry.setAttribute('skinIndex', new BufferAttribute(bones, 4, si.normalized)), geometry.setAttribute('skinWeight', new BufferAttribute(hung, 4));
  }
  for (const name of ['position', 'normal', 'color'] as const) if (g.morphAttributes[name]) geometry.morphAttributes[name] = (g.morphAttributes[name] as BufferAttribute[]).map((a) => spread(a));
  geometry.morphTargetsRelative = g.morphTargetsRelative;
  geometry.setIndex(new BufferAttribute(nv > 65535 ? Uint32Array.from(ix) : Uint16Array.from(ix), 1));
  return { geometry, from, ends, share };
}
