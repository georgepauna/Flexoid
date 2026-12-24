import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import { clamp, hyp, smoothstep } from '../core/math';
import { Flesh, FleshMesh } from './flesh';
import type { V3 } from './skel';

/** A colour as paint is mixed: red, green, blue, 0 to 1, as on the screen. */
export type RGB = [number, number, number];
export const rgb = (hex: string): RGB => {
  const h = hex.replace('#', ''), n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const hexOf = (c: RGB): string => '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

/** One place of the coat, as the paint is asked about it. */
export class Spot {
  /** Where it is on the animal as it stands, and the way out. */
  x = 0;
  y = 0;
  z = 0;
  nx = 0;
  ny = 1;
  nz = 0;
  /** The form it is on (`TubeForm.part`), how far along it (0 to 1, and in units), the angle round it in degrees (0 to its side, 90 up, -90 under), and which side of the animal. */
  part = '';
  s = 0;
  along = 0;
  round = 0;
  wide = 0.1;
  /** How far past the form's end it is (on a ball: ahead of its middle), and how wide the form is there: what the pen's strokes are laid by. */
  past = 0;
  girth = 0.1;
  side = 1;
  /** What is dug out here (`mouth`, `nostril`), or null. */
  cut: string | null = null;
  /** Something that is not the skin itself but has the coat's colour: a lock of hair, an ear's shell ('ear', 'earIn', 'lock', 'lid' …). '' for the skin. */
  on = '';
  /** The colour so far. */
  c: RGB = [1, 1, 1];

  /** All of it this colour. */
  set(c: RGB): this {
    this.c[0] = c[0];
    this.c[1] = c[1];
    this.c[2] = c[2];
    return this;
  }
  /** So much of another colour over it (0 to 1). */
  mix(c: RGB, w = 1): this {
    if (w > 0) {
      const k = w > 1 ? 1 : w;
      for (let i = 0; i < 3; i++) this.c[i] += (c[i] - this.c[i]) * k;
    }
    return this;
  }
  /** Darker (under 1) or lighter. */
  tone(v: number): this {
    for (let i = 0; i < 3; i++) this.c[i] *= v;
    return this;
  }
  /** How near it is to a point, 1 at it and 0 from `r` on. */
  near(p: V3, r: number, soft = 1): number {
    const d = hyp(this.x - p[0], this.y - p[1], this.z - p[2]);
    return 1 - smoothstep(r * (1 - soft), r, d);
  }
  /** How far it is from a line through points. `mirrored`: from the same line on the other side as well. */
  from(line: V3[], mirrored = false): number {
    let m = Infinity;
    const x = mirrored ? Math.abs(this.x) : this.x;
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (this.y - a[1]) * dy + (this.z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1);
      m = Math.min(m, hyp(x - a[0] - dx * t, this.y - a[1] - dy * t, this.z - a[2] - dz * t));
    }
    return m;
  }
  /** How much this place is underneath: 1 under the belly, 0 on the back. `at` is the angle where it changes (0: halfway up the side; -40: well under), `soft` over how many degrees. */
  under(at = -20, soft = 30): number {
    return 1 - smoothstep(at - soft / 2, at + soft / 2, this.round);
  }
}

// ---- patterns: all of them of a place in space, so they run on from the trunk to a leg and an ear without a seam ------------------------------
const h3 = (x: number, y: number, z: number, s: number): number => {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(s + 1, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};
/** Smooth noise, 0 to 1; `size` is how big a blob of it is, reference units. */
export function noise(x: number, y: number, z: number, size: number, seed = 0): number {
  x /= size; y /= size; z /= size;
  // (written out: it is asked a few million times for one coat)
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const p0 = h3(i, j, k, seed), p1 = h3(i + 1, j, k, seed), p2 = h3(i, j + 1, k, seed), p3 = h3(i + 1, j + 1, k, seed), q0 = h3(i, j, k + 1, seed), q1 = h3(i + 1, j, k + 1, seed), q2 = h3(i, j + 1, k + 1, seed), q3 = h3(i + 1, j + 1, k + 1, seed);
  const r0 = p0 + (p1 - p0) * u, r1 = p2 + (p3 - p2) * u, s0 = q0 + (q1 - q0) * u, s1 = q2 + (q3 - q2) * u, m0 = r0 + (r1 - r0) * v, m1 = s0 + (s1 - s0) * v;
  return m0 + (m1 - m0) * w;
}
/** Noise with finer noise on it. */
export const cloud = (x: number, y: number, z: number, size: number, seed = 0): number => 0.55 * noise(x, y, z, size, seed) + 0.3 * noise(x, y, z, size * 0.47, seed + 11) + 0.15 * noise(x, y, z, size * 0.21, seed + 23);
const _cell = { d: 0, d2: 0, id: 0, x: 0, y: 0, z: 0 };
/**
 * The nearest of points strewn through space, one to a cell of `size`: how far it is (`d`, in cells), how far the next
 * is (`d2`), a number of its own (`id`, 0 to 1) and where it is from here (`x`, `y`, `z`). Spots, rosettes, scales, a
 * giraffe's patches (`d2 - d` is small on the lines between them). The result is overwritten by the next call.
 */
export function cells(x: number, y: number, z: number, size: number, seed = 0, jitter = 0.8): typeof _cell {
  x /= size; y /= size; z /= size;
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  _cell.d = _cell.d2 = 9;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const u = i + a, v = j + b, w = k + c, px = u + 0.5 + (h3(u, v, w, seed) - 0.5) * jitter - x, py = v + 0.5 + (h3(u, v, w, seed + 7) - 0.5) * jitter - y, pz = w + 0.5 + (h3(u, v, w, seed + 13) - 0.5) * jitter - z, d = Math.sqrt(px * px + py * py + pz * pz);
        if (d < _cell.d) (_cell.d2 = _cell.d), (_cell.d = d), (_cell.id = h3(u, v, w, seed + 29)), (_cell.x = px), (_cell.y = py), (_cell.z = pz);
        else if (d < _cell.d2) _cell.d2 = d;
      }
  return _cell;
}
/** An edge as a brush leaves it: 0 below `at`, 1 above, over `soft`. */
export const edge = (v: number, at: number, soft = 0.04): number => smoothstep(at - soft / 2, at + soft / 2, v);
/** Round spots strewn over the coat, 0 to 1: `size` from one to the next, `fill` how much of that a spot is (0.3), no two alike. */
export function spots(p: Spot, size: number, fill = 0.32, seed = 0, soft = 0.06): number {
  const w = size * 0.3, c = cells(p.x + (noise(p.x, p.y, p.z, w, seed + 3) - 0.5) * w * 0.7, p.y + (noise(p.x, p.y, p.z, w, seed + 5) - 0.5) * w * 0.7, p.z, size, seed);
  return 1 - edge(c.d, fill * (0.65 + 0.7 * c.id), soft);
}
/** A leopard's rosettes: [the broken ring, the middle of it], each 0 to 1. */
export function rosettes(p: Spot, size: number, seed = 0): [number, number] {
  const w = size * 0.35, c = cells(p.x + (noise(p.x, p.y, p.z, w, seed + 3) - 0.5) * w, p.y + (noise(p.x, p.y, p.z, w, seed + 5) - 0.5) * w, p.z, size, seed, 0.7), r = 0.4 * (0.8 + 0.35 * c.id), d = c.d;
  const a = Math.atan2(c.y + c.x, c.z) + c.id * 6, gaps = edge(0.5 + 0.5 * Math.sin(a * 3 + c.id * 9), 0.22, 0.2);
  return [(1 - edge(d, r, 0.05)) * edge(d, r * 0.55, 0.05) * gaps, 1 - edge(d, r * 0.55, 0.05)];
}
/** Patches with a wandering edge, as on a cow or a cat: `much` of the coat (0 to 1) at blobs of `size`. */
export function patches(p: Spot, size: number, much = 0.5, seed = 0, soft = 0.02): number {
  const v = cloud(p.x, p.y, p.z, size, seed);
  return edge(v, 0.5 + (0.5 - much) * 0.42, soft);
}
/** Stripes across a coordinate `v` (any: `p.z`, `p.along`), one every `gap`, `fill` of it dark, wandering by `wild`. They run to a point where `fill` goes to 0. */
export function stripes(p: Spot, v: number, gap: number, fill = 0.45, wild = 0.5, seed = 0, soft = 0.08): number {
  if (fill <= 0) return 0;
  const w = (noise(p.x, p.y, p.z, gap * 2.6, seed) - 0.5) * wild * 2 + (noise(p.x, p.y, p.z, gap * 0.9, seed + 4) - 0.5) * wild * 0.5, u = v / gap + w, f = Math.abs(u - Math.floor(u) - 0.5) * 2;
  return 1 - edge(f, fill, soft);
}
/**
 * Pen strokes that lie along the fur, 0 to 1: `len` long and `gap` apart (reference units), `much` of the places that
 * could have one. They follow the form the place is on, from its first key to its last.
 */
export function strokes(p: Spot, len = 0.05, gap = 0.012, much = 0.4, seed = 0): number {
  // (the lanes are the form's meridians, so that over its rounded end they run together as a whorl does, and not in rings)
  const lane = ((p.round + 180) * Math.PI * Math.max(0.02, p.girth)) / 180 / gap + (noise(p.x, p.y, p.z, len * 1.4, seed + 1) - 0.5) * 2.4, i = Math.floor(lane), v = (p.along + p.past) / len + h3(i, 3, p.side + 2, seed) * 7, j = Math.floor(v), f = v - j;
  if (h3(i, j, p.side + 5, seed + 2) > much) return 0;
  // thick at its root, and out to a point
  const w = 0.42 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(f * 1.15, 0, 1), 0.6)), 0.8), off = Math.abs(lane - i - 0.5);
  return 1 - smoothstep(w * 0.55, w, off);
}

// ---- the coat's own texture --------------------------------------------------------------------------------------------------------------------
export interface Atlas {
  /** The mesh again with its vertices apart where two pieces of the texture meet, and where each is on it. */
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  si: Uint16Array;
  sw: Float32Array;
  idx: Uint32Array;
  /** For each vertex, the one of the flesh mesh it is. */
  of: Uint32Array;
  /** Side of the texture, pixels. */
  size: number;
}

/**
 * The skin laid out flat: pieces of it that face one of six ways, each seen from there, packed into a square. `fine`
 * says how many times more room a place gets than the rest (the head).
 */
export function layOut(m: FleshMesh, size: number, fine: (x: number, y: number, z: number) => number = () => 1): Atlas {
  const nt = m.idx.length / 3, nv = m.pos.length / 3, dir = new Uint8Array(nt), P = m.pos, N = m.nor;
  for (let t = 0; t < nt; t++) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { const v = m.idx[t * 3 + k] * 3; (x += N[v]), (y += N[v + 1]), (z += N[v + 2]); }
    const a = Math.abs(x) * 1.1, b = Math.abs(y), c = Math.abs(z);
    dir[t] = a >= b && a >= c ? (x > 0 ? 0 : 1) : b >= c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
  }
  // which triangles lie beside which
  const beside = new Int32Array(nt * 3).fill(-1), edges = new Map<number, number>();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = m.idx[t * 3 + k], b = m.idx[t * 3 + ((k + 1) % 3)], key = Math.min(a, b) * nv + Math.max(a, b), o = edges.get(key);
    if (o === undefined) edges.set(key, t * 3 + k);
    else (beside[t * 3 + k] = Math.floor(o / 3)), (beside[o] = t);
  }
  // (what stands in front of itself, a leg before the belly, would lie on it in the texture: a piece takes no triangle
  // where it has one already at another depth, and that one begins a piece of its own)
  const step = Math.max(1, Math.floor(nt / 400));
  let edge = 0, many = 0;
  for (let t = 0; t < nt; t += step, many++) { const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3; edge += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
  const mid = new Float32Array(nt * 3), taken = new Map<number, number>(), side = many / Math.max(1e-6, 1.3 * edge);
  for (let t = 0; t < nt * 3; t++) { const v = m.idx[t] * 3, o = Math.floor(t / 3) * 3; (mid[o] += P[v] / 3), (mid[o + 1] += P[v + 1] / 3), (mid[o + 2] += P[v + 2] / 3); }
  const lies = (t: number): boolean => {
    const d = dir[t] >> 1, a = mid[t * 3 + (d === 0 ? 2 : 0)], b = mid[t * 3 + (d === 1 ? 2 : 1)], h = mid[t * 3 + d], x = Math.floor(a * side), y = Math.floor(b * side), key = (x + 4096) * 8192 + y + 4096;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const was = taken.get(key + i * 8192 + j); if (was !== undefined && Math.abs(was - h) * side > (i || j ? 4.5 : 2.6)) return false; }
    if (!taken.has(key)) taken.set(key, h);
    return true;
  };
  const piece = new Int32Array(nt), stack: number[] = [], sizes: number[] = [];
  const flood = () => {
    piece.fill(-1);
    sizes.length = 0;
    for (let s = 0; s < nt; s++) {
      if (piece[s] >= 0) continue;
      const id = sizes.length;
      let n = 0;
      taken.clear();
      lies(s);
      stack.push(s);
      piece[s] = id;
      while (stack.length) {
        const t = stack.pop()!;
        n++;
        for (let k = 0; k < 3; k++) { const o = beside[t * 3 + k]; if (o >= 0 && piece[o] < 0 && dir[o] === dir[t] && lies(o)) (piece[o] = id), stack.push(o); }
      }
      sizes.push(n);
    }
  };
  flood();
  // (a scrap goes over to what lies round it, where that sees it at all)
  for (let pass = 0; pass < 4; pass++) {
    let moved = 0;
    for (let t = 0; t < nt; t++) {
      if (sizes[piece[t]] > 24) continue;
      for (let k = 0; k < 3; k++) {
        const o = beside[t * 3 + k];
        if (o < 0 || dir[o] === dir[t] || sizes[piece[o]] <= sizes[piece[t]]) continue;
        const v = m.idx[t * 3] * 3, d = dir[o], f = [N[v], -N[v], N[v + 1], -N[v + 1], N[v + 2], -N[v + 2]][d];
        if (f < 0.25) continue;
        dir[t] = d;
        moved++;
        break;
      }
    }
    if (!moved) break;
    flood();
  }
  const np = sizes.length, box = Array.from({ length: np }, () => [Infinity, Infinity, -Infinity, -Infinity]), more = new Float64Array(np), U = (t: number, v: number): [number, number] => { const o = v * 3, d = dir[t] >> 1; return d === 0 ? [P[o + 2], P[o + 1]] : d === 1 ? [P[o], P[o + 2]] : [P[o], P[o + 1]]; };
  for (let t = 0; t < nt; t++) {
    const b = box[piece[t]];
    let f = 0;
    for (let k = 0; k < 3; k++) {
      const v = m.idx[t * 3 + k], [x, y] = U(t, v);
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
      f += fine(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]) / 3;
    }
    more[piece[t]] += f / sizes[piece[t]];
  }
  // packed on shelves, the tallest first, as big as the square takes them
  const GAP = Math.max(2, Math.round(size / 256)), order = box.map((_, i) => i), at: [number, number][] = [];
  const fits = (scale: number): boolean => {
    const h = (i: number) => (box[i][3] - box[i][1]) * more[i] * scale + 2 * GAP, w = (i: number) => (box[i][2] - box[i][0]) * more[i] * scale + 2 * GAP;
    order.sort((a, b) => h(b) - h(a));
    let x = 0, y = 0, tall = 0;
    for (const i of order) {
      if (w(i) > size) return false;
      if (x + w(i) > size) (x = 0), (y += tall), (tall = 0);
      tall = Math.max(tall, h(i));
      if (y + tall > size) return false;
      at[i] = [x + GAP, y + GAP];
      x += w(i);
    }
    return true;
  };
  let a = 1, b = size * 40;
  for (let i = 0; i < 24; i++) { const c = Math.sqrt(a * b); if (fits(c)) a = c; else b = c; }
  if (!fits(a)) throw new Error('the coat does not fit its texture');
  const made = new Map<number, number>(), of: number[] = [], uv: number[] = [], idx = new Uint32Array(m.idx.length);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const v = m.idx[t * 3 + k], p = piece[t], key = p * nv + v;
    let i = made.get(key);
    if (i === undefined) {
      const [x, y] = U(t, v);
      made.set(key, (i = of.length));
      of.push(v);
      uv.push((at[p][0] + (x - box[p][0]) * more[p] * a) / size, (at[p][1] + (y - box[p][1]) * more[p] * a) / size);
    }
    idx[t * 3 + k] = i;
  }
  const n = of.length, out: Atlas = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: Float32Array.from(uv), si: new Uint16Array(n * 4), sw: new Float32Array(n * 4), idx, of: Uint32Array.from(of), size };
  for (let i = 0; i < n; i++) {
    const v = of[i];
    for (let c = 0; c < 3; c++) (out.pos[i * 3 + c] = P[v * 3 + c]), (out.nor[i * 3 + c] = N[v * 3 + c]);
    for (let c = 0; c < 4; c++) (out.si[i * 4 + c] = m.si[v * 4 + c]), (out.sw[i * 4 + c] = m.sw[v * 4 + c]);
  }
  return out;
}

export type Paint = (p: Spot) => void;

/** The coat painted: every pixel of the texture that is skin is asked for once. */
export function paintCoat(flesh: Flesh, m: FleshMesh, a: Atlas, paint: Paint, texture?: DataTexture): DataTexture {
  const S = a.size, data = (texture?.image.data as Uint8Array | undefined) ?? new Uint8Array(S * S * 4), full = new Uint8Array(S * S), p = new Spot(), n = new Vector3();
  data.fill(0);
  for (let t = 0; t < a.idx.length; t += 3) {
    const [i, j, k] = [a.idx[t], a.idx[t + 1], a.idx[t + 2]], x0 = a.uv[i * 2] * S, y0 = a.uv[i * 2 + 1] * S, x1 = a.uv[j * 2] * S, y1 = a.uv[j * 2 + 1] * S, x2 = a.uv[k * 2] * S, y2 = a.uv[k * 2 + 1] * S;
    const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(det) < 1e-9) continue;
    const u0 = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 0.5)), u1 = Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2) + 0.5)), v0 = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 0.5)), v1 = Math.min(S - 1, Math.ceil(Math.max(y0, y1, y2) + 0.5));
    const of = a.of[i], form = m.form[of], near = m.dug[of] || m.dug[a.of[j]] || m.dug[a.of[k]];
    for (let v = v0; v <= v1; v++)
      for (let u = u0; u <= u1; u++) {
        const px = u + 0.5 - x0, py = v + 0.5 - y0, b = (px * (y2 - y0) - (x2 - x0) * py) / det, c = ((x1 - x0) * py - px * (y1 - y0)) / det, w = 1 - b - c;
        if (w < -0.001 || b < -0.001 || c < -0.001) continue;
        const o = v * S + u;
        if (full[o]) continue;
        full[o] = 1;
        p.x = a.pos[i * 3] * w + a.pos[j * 3] * b + a.pos[k * 3] * c;
        p.y = a.pos[i * 3 + 1] * w + a.pos[j * 3 + 1] * b + a.pos[k * 3 + 1] * c;
        p.z = a.pos[i * 3 + 2] * w + a.pos[j * 3 + 2] * b + a.pos[k * 3 + 2] * c;
        n.set(a.nor[i * 3] * w + a.nor[j * 3] * b + a.nor[k * 3] * c, a.nor[i * 3 + 1] * w + a.nor[j * 3 + 1] * b + a.nor[k * 3 + 1] * c, a.nor[i * 3 + 2] * w + a.nor[j * 3 + 2] * b + a.nor[k * 3 + 2] * c).normalize();
        p.nx = n.x; p.ny = n.y; p.nz = n.z;
        flesh.place(form, p.x, p.y, p.z, p);
        p.cut = near ? flesh.cutAt(p.x, p.y, p.z) : null;
        p.on = '';
        paint(p);
        const q = o * 4;
        for (let e = 0; e < 3; e++) data[q + e] = clamp(p.c[e], 0, 1) * 255;
        data[q + 3] = 255;
      }
  }
  // the colour runs out over the edges of the pieces, or the lines between them show
  let sum = [0, 0, 0], cnt = 0;
  for (let o = 0; o < S * S; o += 7) if (full[o]) (sum[0] += data[o * 4]), (sum[1] += data[o * 4 + 1]), (sum[2] += data[o * 4 + 2]), cnt++;
  sum = sum.map((v) => v / (cnt || 1));
  let front: number[] = [];
  for (let o = 0; o < S * S; o++) if (full[o]) front.push(o);
  for (let pass = 0; pass < Math.max(3, S / 200); pass++) {
    const next: number[] = [];
    for (const o of front) {
      const x = o % S, y = (o / S) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = x + dx, v = y + dy, q = v * S + u;
        if (u < 0 || v < 0 || u >= S || v >= S || full[q]) continue;
        full[q] = 1;
        for (let e = 0; e < 4; e++) data[q * 4 + e] = data[o * 4 + e];
        next.push(q);
      }
    }
    front = next;
  }
  for (let o = 0; o < S * S; o++) if (!full[o]) { for (let e = 0; e < 3; e++) data[o * 4 + e] = sum[e]; data[o * 4 + 3] = 255; }
  if (texture) {
    texture.needsUpdate = true;
    return texture;
  }
  const tx = new DataTexture(data, S, S, RGBAFormat, UnsignedByteType);
  tx.colorSpace = SRGBColorSpace;
  tx.magFilter = LinearFilter;
  tx.minFilter = LinearMipmapLinearFilter;
  tx.generateMipmaps = true;
  tx.anisotropy = 4;
  tx.needsUpdate = true;
  tx.name = 'coat';
  return tx;
}
