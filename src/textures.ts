import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three';
import type { MatKind } from './parts/types';
import { hyp } from './core/math';

/**
 * Procedural, tileable comic-style textures: one small hand-inked tile per
 * material kind, shared by every material of that kind and tinted by the
 * material colour. Everything is plain typed-array maths, so it works in Node
 * as well.
 *
 * Conventions: UVs are in units of 0.25 m (see builder.addGrid) and each kind
 * repeats `repeat` times per unit, baked into the UVs.
 */
export interface TextureSet {
  /** Albedo multiplier (sRGB), tinted by material.color. */
  map: DataTexture;
  /** The grain as normals, and how rough it is (green) and how much metal (blue): only a realistic surface has them. */
  normalMap?: DataTexture;
  roughnessMap?: DataTexture;
  /** Tiles per UV unit (0.25 m). Always even, so closed loops stay seamless. */
  repeat: number;
}

const SIZE = 256;

// ---- tileable noise ----------------------------------------------------------
export function h2(x: number, y: number, seed: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
const sm = (t: number) => t * t * (3 - 2 * t);

// the corners of the cells asked about, per noise (its cells and its seed): drawn once, asked for by every texel of the tile
let lattices = new Map<number, Float64Array>();
/** Value noise with fx × fy cells per tile (u, v in 0..1). */
export function noise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const id = fx + 256 * (fy + 256 * seed);
  let at = lattices.get(id);
  if (!at) {
    lattices.set(id, (at = new Float64Array(fx * fy)));
    for (let y = 0; y < fy; y++) for (let x = 0; x < fx; x++) at[y * fx + x] = h2(x, y, seed);
  }
  const x = u * fx;
  const y = v * fy;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const tx = sm(x - ix);
  const ty = sm(y - iy);
  const x0 = mod(ix, fx), x1 = mod(ix + 1, fx), y0 = mod(iy, fy) * fx, y1 = mod(iy + 1, fy) * fx;
  const a = at[y0 + x0], b = at[y0 + x1], c = at[y1 + x0], d = at[y1 + x1];
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
export function fbm(u: number, v: number, f: number, oct: number, seed: number): number {
  let s = 0, a = 0.5, n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * noise(u, v, f, f, seed + o * 17);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}
/** Worley noise: [F1, F2] distances in cell units, f cells per tile. */
export function cells(u: number, v: number, f: number, seed: number, out: [number, number]): [number, number] {
  const x = u * f;
  const y = v * f;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const px = cx + h2(mod(cx, f), mod(cy, f), seed);
      const py = cy + h2(mod(cx, f), mod(cy, f), seed + 91);
      const d = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y));
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  out[0] = f1;
  out[1] = f2;
  return out;
}
export const fr = (x: number) => x - Math.floor(x);
export const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ss = (a: number, b: number, x: number) => sm(sat((x - a) / (b - a)));

// ---- ink ---------------------------------------------------------------------
/**
 * Pen strokes, rasterised into a tile that wraps: clusters of roughly parallel
 * strokes (hatching), each one tapered like a brush-pen line.
 */
export interface StrokeSpec {
  /** Clusters per tile. */
  n: number;
  /** Strokes per cluster. */
  per: [number, number];
  /** Stroke length, pixels. */
  len: [number, number];
  /** Widest half-width, pixels. */
  width: number;
  /** Mean direction (radians, 0 = along u) and how far clusters stray from it. */
  angle: number;
  spread: number;
  /** Distance between the strokes of a cluster, pixels. */
  gap: number;
  /** Sideways bow of a stroke as a fraction of its length. */
  bow?: number;
}

export function strokes(seed: number, sp: StrokeSpec, SIZE = 256): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  let k = 0;
  const rnd = () => h2(k++, seed, 77);
  const stamp = (x: number, y: number, r: number, a: number) => {
    const x0 = Math.floor(x - r - 1), x1 = Math.ceil(x + r + 1), y0 = Math.floor(y - r - 1), y1 = Math.ceil(y + r + 1);
    for (let yy = y0; yy <= y1; yy++)
      for (let xx = x0; xx <= x1; xx++) {
        const ex = xx + 0.5 - x, ey = yy + 0.5 - y, d = ex * ex + ey * ey;
        if (d >= (r + 0.6) * (r + 0.6)) continue;
        const c = a * sat(r + 0.6 - Math.sqrt(d));
        const i = mod(yy, SIZE) * SIZE + mod(xx, SIZE);
        if (c > out[i]) out[i] = c;
      }
  };
  for (let c = 0; c < sp.n; c++) {
    const cx = rnd() * SIZE, cy = rnd() * SIZE;
    const ang = sp.angle + (rnd() - 0.5) * 2 * sp.spread;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const count = Math.round(lerp(sp.per[0], sp.per[1], rnd()));
    const base = lerp(sp.len[0], sp.len[1], rnd());
    for (let s = 0; s < count; s++) {
      const off = (s - (count - 1) / 2) * sp.gap * (0.8 + 0.4 * rnd());
      const len = base * (0.55 + 0.6 * rnd());
      const slide = (rnd() - 0.5) * base * 0.35;
      const bow = (sp.bow ?? 0.04) * len * (rnd() - 0.5) * 2;
      const w = sp.width * (0.7 + 0.5 * rnd());
      const a = 0.75 + 0.25 * rnd();
      const steps = Math.ceil(len * 2);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const along = (t - 0.5) * len + slide;
        const side = off + bow * Math.sin(Math.PI * t);
        // a pen line: quick to full width, long tapering tail
        const r = w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8);
        stamp(cx + dx * along - dy * side, cy + dy * along + dx * side, r, a);
      }
    }
  }
  return out;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- patterns ------------------------------------------------------------------
/** One texel of a pattern: albedo multiplier (grey or rgb). */
interface Texel {
  r: number;
  g: number;
  b: number;
}
interface Pattern {
  repeat: number;
  /** Dark pen strokes and how black they go. */
  ink?: StrokeSpec;
  dark?: number;
  /** Light strokes: scuffs, scratches, worn highlights. */
  wear?: StrokeSpec;
  light?: number;
  /** The flat painted base under the lines. */
  base(u: number, v: number, o: Texel): void;
}
const _c: [number, number] = [0, 0];
/**
 * Brushed-on tone: broad patches with a soft but visible edge, the way flat
 * colour laid down by hand pools darker in places. Returns a signed offset.
 */
function wash(u: number, v: number, seed: number, amount: number): number {
  const a = fbm(u, v, 2, 3, seed);
  const b = fbm(u, v, 4, 2, seed + 50);
  return amount * (0.6 * (ss(0.44, 0.56, a) - 0.5) + 0.5 * (b - 0.5));
}
const grey = (o: Texel, a: number) => (o.r = o.g = o.b = a);
const UP = Math.PI / 2;

/** How dark a band woven on tablets is at a place of its tile (0 … 1): a net of lozenges, two to the tile either way, with a smaller lozenge in each, its edges in steps. */
export function braided(u: number, v: number): number {
  const N = 14, at = (x: number) => Math.abs((Math.floor(fr(x * 2) * N) + 0.5) / N - 0.5), d = at(u) + at(v);
  return Math.max(1 - ss(0.07, 0.1, Math.abs(d - 0.5)), 1 - ss(0.13, 0.16, d));
}

/**
 * The comic look: flat painted colour with soft tonal blotches, hand-drawn
 * hatching and a few worn highlights. No fine weave or grain: lines carry the
 * material instead, as in an inked drawing.
 */
const PATTERNS: Partial<Record<MatKind, Pattern>> = {
  cloth: {
    repeat: 2,
    // few clusters of long strokes: a patch of hatching reads as shading, scattered ticks read as dirt
    ink: { n: 2, per: [5, 8], len: [70, 150], width: 1.3, angle: UP + 0.5, spread: 0.35, gap: 7.5, bow: 0.05 },
    dark: 0.8,
    wear: { n: 3, per: [1, 3], len: [30, 70], width: 1.6, angle: UP, spread: 0.7, gap: 8 },
    light: 0.1,
    base(u, v, o) {
      grey(o, 0.9 + wash(u, v, 7, 0.13));
    },
  },
  camo: {
    repeat: 1,
    ink: { n: 2, per: [4, 7], len: [70, 150], width: 1.3, angle: UP + 0.5, spread: 0.35, gap: 7.5, bow: 0.05 },
    dark: 0.8,
    wear: { n: 3, per: [1, 3], len: [30, 70], width: 1.6, angle: UP, spread: 0.7, gap: 8 },
    light: 0.1,
    base(u, v, o) {
      // cloth printed to break up a shape: the channel's colour in three tones, big hard-edged blotches of a dark one
      // (gone a little brown) and smaller ones of a pale one over the middle tone
      const dark = ss(0.555, 0.575, fbm(u, v, 3, 3, 71)), pale = ss(0.6, 0.62, fbm(u, v, 5, 4, 97)) * (1 - dark);
      const a = 0.8 + wash(u, v, 7, 0.08);
      o.r = a * (1 - 0.5 * dark + 0.22 * pale);
      o.g = a * (1 - 0.53 * dark + 0.2 * pale);
      o.b = a * (1 - 0.6 * dark + 0.06 * pale);
    },
  },
  stripe: {
    repeat: 1,
    ink: { n: 2, per: [4, 7], len: [70, 150], width: 1.3, angle: UP + 0.5, spread: 0.35, gap: 7.5, bow: 0.05 },
    dark: 0.8,
    wear: { n: 3, per: [1, 3], len: [30, 70], width: 1.6, angle: UP, spread: 0.7, gap: 8 },
    light: 0.1,
    base(u, v, o) {
      // cloth woven in hoops: the channel's colour and a blue-black band of the same width, 5 cm from band to band,
      // their edges a little unsteady as a brush would leave them
      const f = fr(v * 5 + 0.012 * Math.sin(u * 6 * Math.PI * 2)), band = ss(0.03, 0.06, f) * (1 - ss(0.47, 0.5, f));
      const a = 0.92 + wash(u, v, 7, 0.1);
      o.r = a * (1 - 0.8 * band);
      o.g = a * (1 - 0.78 * band);
      o.b = a * (1 - 0.7 * band);
    },
  },
  check: {
    repeat: 2,
    ink: { n: 2, per: [4, 7], len: [60, 130], width: 1.3, angle: UP + 0.5, spread: 0.35, gap: 7.5, bow: 0.05 },
    dark: 0.7,
    wear: { n: 3, per: [1, 3], len: [30, 70], width: 1.6, angle: UP, spread: 0.7, gap: 8 },
    light: 0.1,
    base(u, v, o) {
      // wool woven in checks, 6 cm from one to the next (two to the tile, so that a closed loop of a half tile meets):
      // the channel's colour, a broad dark band along either way of the cloth, darkest where two cross, a thin line of
      // the same down the middle of what is left between them, and a pale thread down the middle of the band
      const one = (x: number, y: number) => {
        const f = fr(x * 2 + 0.014 * Math.sin(y * 4 * Math.PI * 2)), at = (c: number, w: number) => 1 - ss(w - 0.012, w + 0.012, Math.abs(f - c));
        return 0.5 * at(0.28, 0.17) - 0.34 * at(0.28, 0.018) + 0.34 * at(0.76, 0.022);
      };
      const a = 0.96 + wash(u, v, 7, 0.08), d = one(u, v), e = one(v, u);
      o.r = a * (1 - d) * (1 - e);
      o.g = a * (1 - 1.04 * d) * (1 - 1.04 * e);
      o.b = a * (1 - 1.06 * d) * (1 - 1.06 * e);
    },
  },
  braid: {
    repeat: 4,
    ink: { n: 2, per: [2, 4], len: [30, 70], width: 1.2, angle: UP + 0.8, spread: 0.3, gap: 8 },
    dark: 0.6,
    wear: { n: 3, per: [1, 3], len: [20, 50], width: 1.6, angle: UP, spread: 0.7, gap: 8 },
    light: 0.1,
    base(u, v, o) {
      // a band woven on tablets: lozenges 3 cm across with a smaller one in each (two to the tile, so that a closed loop
      // of a half tile meets), in steps of a thread and a half, dark on the channel's colour
      const a = 0.97 + wash(u, v, 13, 0.06), d = 0.7 * braided(u, v);
      o.r = a * (1 - d);
      o.g = a * (1 - 1.05 * d);
      o.b = a * (1 - 1.08 * d);
    },
  },
  denim: {
    repeat: 2,
    ink: { n: 3, per: [4, 7], len: [60, 140], width: 1.3, angle: UP + 0.4, spread: 0.3, gap: 7, bow: 0.05 },
    dark: 0.8,
    wear: { n: 6, per: [2, 5], len: [30, 90], width: 2.2, angle: UP, spread: 0.3, gap: 6 },
    light: 0.2,
    base(u, v, o) {
      // faint twill, drawn as broken diagonal dashes
      const d = fr((u + v) * 40);
      const twill = ss(0.0, 0.25, d) * (1 - ss(0.25, 0.5, d)) * ss(0.45, 0.6, noise(u, v, 24, 24, 3));
      const a = 0.88 + wash(u, v, 5, 0.14) + 0.06 * twill;
      o.r = a;
      o.g = a;
      o.b = a * 0.99;
    },
  },
  knit: {
    repeat: 2,
    ink: { n: 2, per: [4, 7], len: [60, 130], width: 1.25, angle: UP + 0.5, spread: 0.35, gap: 7.5 },
    dark: 0.75,
    base(u, v, o) {
      // ribs drawn as rows of short dark ticks
      const rib = fr(u * 20);
      const tick = (1 - ss(0.0, 0.16, Math.abs(rib - 0.5))) * ss(0.25, 0.4, Math.sin(Math.PI * fr(v * 20 + 0.5 * Math.floor(u * 20))));
      grey(o, 0.92 - 0.16 * tick + wash(u, v, 9, 0.1));
    },
  },
  leather: {
    repeat: 2,
    ink: { n: 7, per: [3, 6], len: [18, 56], width: 1.25, angle: 0.6, spread: 1.6, gap: 5, bow: 0.1 },
    dark: 0.85,
    wear: { n: 7, per: [1, 3], len: [14, 50], width: 1.8, angle: 0.3, spread: 1.6, gap: 6 },
    light: 0.26,
    base(u, v, o) {
      const a = 0.86 + wash(u, v, 2, 0.2);
      o.r = a;
      o.g = a * 0.985;
      o.b = a * 0.97;
    },
  },
  metal: {
    repeat: 2,
    ink: { n: 6, per: [2, 4], len: [20, 80], width: 1.1, angle: 0.4, spread: 1.6, gap: 5 },
    dark: 0.85,
    wear: { n: 12, per: [1, 4], len: [20, 120], width: 1.3, angle: 0.2, spread: 1.6, gap: 4 },
    light: 0.38,
    base(u, v, o) {
      // dents and grime as soft dark patches
      const grime = ss(0.55, 0.8, fbm(u, v, 3, 3, 12));
      grey(o, 0.86 - 0.24 * grime + wash(u, v, 4, 0.12));
    },
  },
  mail: {
    repeat: 3,
    ink: { n: 3, per: [3, 5], len: [30, 90], width: 1.2, angle: UP + 0.4, spread: 0.5, gap: 7 },
    dark: 0.7,
    base(u, v, o) {
      // rows of rings, each row half a ring along from the last: drawn as dark C-shapes with a lit top
      const n = 18;
      const row = Math.floor(v * n);
      const x = fr(u * n + (row % 2) * 0.5) - 0.5;
      const y = fr(v * n) - 0.5;
      const d = hyp(x, y * 1.15);
      const ring = 1 - ss(0.06, 0.13, Math.abs(d - 0.34));
      const lit = ring * ss(0.0, 0.3, -y) * 0.5;
      const hole = 1 - ss(0.12, 0.24, d);
      grey(o, 0.8 - 0.42 * ring * (1 - lit) - 0.2 * hole + 0.16 * lit + wash(u, v, 61, 0.12));
    },
  },
  skin: {
    repeat: 2,
    ink: { n: 3, per: [3, 5], len: [14, 34], width: 1.0, angle: 0.9, spread: 0.5, gap: 5 },
    dark: 0.11,
    base(u, v, o) {
      const m = fbm(u, v, 3, 3, 21);
      o.r = 0.97 + 0.03 * (m - 0.5);
      o.g = 0.96 + 0.05 * (m - 0.5);
      o.b = 0.95 + 0.07 * (m - 0.5);
    },
  },
  hair: {
    repeat: 2,
    // the locks are modelled, so the pen only adds a few strands and highlights along them
    ink: { n: 13, per: [1, 2], len: [90, 220], width: 2, angle: UP, spread: 0.1, gap: 7, bow: 0.04 },
    dark: 0.5,
    wear: { n: 16, per: [1, 3], len: [70, 180], width: 2.6, angle: UP, spread: 0.1, gap: 7, bow: 0.04 },
    light: 0.6,
    base(u, v, o) {
      // (strands: broad ones, and fine ones over them)
      grey(o, 0.82 + 0.12 * (noise(u, v, 16, 2, 5) - 0.5) + 0.13 * (noise(u, v, 56, 2, 9) - 0.5));
    },
  },
  fur: {
    repeat: 2,
    ink: { n: 40, per: [1, 3], len: [14, 40], width: 1.3, angle: UP, spread: 0.45, gap: 5, bow: 0.1 },
    dark: 0.5,
    wear: { n: 26, per: [1, 2], len: [14, 36], width: 1.4, angle: UP, spread: 0.45, gap: 5, bow: 0.1 },
    light: 0.22,
    base(u, v, o) {
      grey(o, 0.84 + 0.1 * (fbm(u, v, 4, 2, 15) - 0.5));
    },
  },
  rubber: {
    repeat: 2,
    ink: { n: 4, per: [2, 4], len: [16, 50], width: 1.2, angle: 0, spread: 1.6, gap: 6 },
    dark: 0.8,
    wear: { n: 4, per: [1, 2], len: [14, 40], width: 1.4, angle: 0, spread: 1.6, gap: 6 },
    light: 0.16,
    base(u, v, o) {
      grey(o, 0.9 + wash(u, v, 31, 0.12));
    },
  },
  felt: {
    repeat: 2,
    ink: { n: 4, per: [3, 5], len: [26, 70], width: 1.25, angle: UP + 0.5, spread: 0.8, gap: 7 },
    dark: 0.75,
    base(u, v, o) {
      grey(o, 0.9 + wash(u, v, 41, 0.12));
    },
  },
  straw: {
    repeat: 2,
    ink: { n: 9, per: [2, 4], len: [20, 60], width: 1.3, angle: 0, spread: 0.3, gap: 6 },
    dark: 0.5,
    base(u, v, o) {
      // plaited bands with a dark line between them
      const band = fr(v * 16);
      const line = 1 - ss(0.0, 0.12, Math.min(band, 1 - band));
      const a = 0.92 - 0.3 * line + 0.08 * (noise(u, v, 32, 16, 6) - 0.5);
      o.r = a;
      o.g = a * 0.98;
      o.b = a * 0.93;
    },
  },
};

export function tex(data: Uint8Array, srgb: boolean, size = SIZE): DataTexture {
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** height field → glTF-convention normal map (wraps at the edges). */
export function normalsFromHeight(h: Float32Array, w: number, hgt: number, strength: number, wrap = true): Uint8Array {
  const out = new Uint8Array(w * hgt * 4);
  const ix = (x: number, y: number) => {
    if (wrap) return mod(y, hgt) * w + mod(x, w);
    return Math.min(hgt - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x));
  };
  for (let y = 0; y < hgt; y++)
    for (let x = 0; x < w; x++) {
      const at = y * w + x, inner = x > 0 && x < w - 1 && y > 0 && y < hgt - 1;
      const dx = (inner ? h[at + 1] - h[at - 1] : h[ix(x + 1, y)] - h[ix(x - 1, y)]) * strength;
      const dy = (inner ? h[at + w] - h[at - w] : h[ix(x, y + 1)] - h[ix(x, y - 1)]) * strength;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * w + x) * 4;
      out[o] = Math.round((-dx * il * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((dy * il * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((il * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  return out;
}

/** Linear 0 to 1 as an sRGB byte: `Math.round(255 * x ** (1 / 2.2))`, looked up (a guess, then up to where the next byte begins). */
const STARTS = Float64Array.from({ length: 257 }, (_, v) => (v < 1 ? -Infinity : v > 255 ? Infinity : Math.pow((v - 0.5) / 255, 2.2)));
const GUESS = Uint8Array.from({ length: 4097 }, (_, i) => Math.round(255 * Math.pow(Math.max(0, i - 0.01) / 4096, 1 / 2.2)));
export function toSRGB(x: number): number {
  if (!(x > 0)) return 0;
  if (x >= 1) return 255;
  let v = GUESS[(x * 4096) | 0];
  while (x >= STARTS[v + 1]) v++;
  return v;
}
const CACHE = new Map<string, TextureSet>();
// smooth kinds have no texture of their own, but they do scuff
const SCUFFED: Pattern = {
  repeat: 2,
  base(_u, _v, o) {
    grey(o, 0.97);
  },
};
const UNWORN = new Set<MatKind>(['skin', 'hair', 'eye', 'glass', 'glow']);

/**
 * The shared inked texture of a material kind, or null for smooth kinds (glass,
 * plastic, eyes). `wear` 1..3 gives the same drawing with use on it: scuffs,
 * stains and frayed threads on cloth, scratches and rust on metal. `hatch` is how
 * strong the pen's hatching is, from 0 (none) to 1; hair and fur, which are drawn
 * with the pen and not shaded with it, keep theirs.
 */
export function getTextures(kind: MatKind, wear = 0, hatch = 1): TextureSet | null {
  if ((kind === 'hair' || kind === 'fur') && hatch > 0.4) hatch = 1;
  const level = UNWORN.has(kind) ? 0 : Math.min(3, Math.max(0, Math.round(wear)));
  const p = PATTERNS[kind] ?? (level ? SCUFFED : undefined);
  if (!p) return null;
  const key = (level ? `${kind}:${level}` : kind) + (hatch < 1 ? `~${hatch}` : '');
  let set = CACHE.get(key);
  if (set) return set;
  const n = SIZE * SIZE;
  const alb = new Uint8Array(n * 4);
  const seed = kind.length * 131 + kind.charCodeAt(0) * 17 + kind.charCodeAt(kind.length - 1);
  const ink = p.ink ? strokes(seed, p.ink) : null;
  const worn = p.wear ? strokes(seed + 500, p.wear) : null;
  const iron = kind === 'metal' || kind === 'mail';
  const hard = iron || kind === 'plastic' || kind === 'rubber';
  // use: light scuffs everywhere, long scratches on hard things, loose dark threads on cloth
  const scuff = level ? strokes(seed + 700, hard ? { n: 9 * level, per: [1, 3], len: [20, 130], width: 1.0, angle: 0.3, spread: 1.6, gap: 4 } : { n: 4 * level + 2, per: [1, 3], len: [12, 46], width: 1.6, angle: UP, spread: 1.2, gap: 5 }) : null;
  const fray = level > 1 ? strokes(seed + 800, hard ? { n: 5 * level, per: [1, 2], len: [8, 30], width: 1.4, angle: 0.9, spread: 1.6, gap: 4 } : { n: 7 * (level - 1), per: [2, 4], len: [8, 24], width: 1.0, angle: 0, spread: 1.6, gap: 4, bow: 0.2 }) : null;
  const o: Texel = { r: 1, g: 1, b: 1 };
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      p.base((x + 0.5) / SIZE, (y + 0.5) / SIZE, o);
      const i = y * SIZE + x;
      let up = worn ? (p.light ?? 0.2) * worn[i] : 0;
      // ink is mixed by eye, not in linear light: otherwise a pen line dries to mid grey
      let down = ink && ink[i] ? Math.pow(1 - hatch * (p.dark ?? 0.5) * ink[i], 2.2) : 1;
      let sr = 1, sg = 1, sb = 1;
      if (level) {
        const u = (x + 0.5) / SIZE, v = (y + 0.5) / SIZE;
        up += (hard ? 0.3 : 0.1 + 0.03 * level) * scuff![i];
        if (fray && fray[i]) down *= Math.pow(1 - (hard ? 0.55 : 0.5) * fray[i], 2.2);
        // stains with an edge: brown on cloth, rust on metal
        const st = ss(0.64 - 0.05 * level, 0.69 - 0.05 * level, fbm(u, v, 3, 3, seed + 900));
        const sp = level > 1 ? ss(0.7, 0.73, fbm(u, v, 9, 2, seed + 901)) : 0;
        const a = Math.min(1, st + 0.7 * sp) * (iron ? 0.16 + 0.1 * level : 0.07 + 0.045 * level);
        if (iron) {
          sr = 1 - 0.55 * a;
          sg = 1 - 1.05 * a;
          sb = 1 - 1.4 * a;
        } else {
          sr = 1 - 0.8 * a;
          sg = 1 - 0.95 * a;
          sb = 1 - 1.15 * a;
        }
      }
      alb[i * 4] = toSRGB((o.r + up) * down * sr);
      alb[i * 4 + 1] = toSRGB((o.g + up) * down * sg);
      alb[i * 4 + 2] = toSRGB((o.b + up) * down * sb);
      alb[i * 4 + 3] = 255;
    }
  lattices = new Map();
  set = { map: tex(alb, true), repeat: p.repeat };
  set.map.name = level ? `${kind}_ink_${level}` : `${kind}_ink`;
  CACHE.set(key, set);
  return set;
}

/** The tile a texture of `getTextures` is of (told by its name) with its hatching as strong as `hatch`; null for a texture that is no such tile. */
export function hatched(name: string, hatch: number): Uint8Array | null {
  const m = /^(\w+)_ink(?:_(\d))?$/.exec(name);
  return (m && (getTextures(m[1] as MatKind, +(m[2] ?? 0), hatch)?.map.image.data as Uint8Array | undefined)) ?? null;
}

/** Tiles per UV unit for a kind (1 when it has no texture). */
export function uvRepeat(kind: MatKind): number {
  return PATTERNS[kind]?.repeat ?? 1;
}
