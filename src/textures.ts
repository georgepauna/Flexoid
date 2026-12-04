import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three';
import type { MatKind } from './parts/types';

/**
 * Procedural, tileable PBR detail textures: one small set per material kind,
 * shared by every material of that kind and tinted by the material colour.
 * Everything is plain typed-array maths, so it works in Node as well.
 *
 * Conventions: UVs are in units of 0.25 m (see builder.addGrid) and each kind
 * repeats `repeat` times per unit, baked into the UVs. Normal maps follow the
 * glTF convention (green up), used with normalScale.y < 0 as GLTFLoader does.
 */
export interface TextureSet {
  /** Albedo multiplier (sRGB), tinted by material.color. */
  map: DataTexture;
  normalMap: DataTexture;
  /** R = cavity occlusion, G = roughness, B = metalness multiplier (glTF ORM). */
  orm: DataTexture;
  /** Tiles per UV unit (0.25 m). Always even, so closed loops stay seamless. */
  repeat: number;
  /** Normal strength for the material. */
  bump: number;
}

const SIZE = 256;

// ---- tileable noise ----------------------------------------------------------
function h2(x: number, y: number, seed: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
const sm = (t: number) => t * t * (3 - 2 * t);

/** Value noise with fx × fy cells per tile (u, v in 0..1). */
function noise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const x = u * fx;
  const y = v * fy;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const tx = sm(x - ix);
  const ty = sm(y - iy);
  const x0 = mod(ix, fx), x1 = mod(ix + 1, fx), y0 = mod(iy, fy), y1 = mod(iy + 1, fy);
  const a = h2(x0, y0, seed), b = h2(x1, y0, seed), c = h2(x0, y1, seed), d = h2(x1, y1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
function fbm(u: number, v: number, f: number, oct: number, seed: number): number {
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
function cells(u: number, v: number, f: number, seed: number, out: [number, number]): [number, number] {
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
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  out[0] = f1;
  out[1] = f2;
  return out;
}
const fr = (x: number) => x - Math.floor(x);
const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ss = (a: number, b: number, x: number) => sm(sat((x - a) / (b - a)));

// ---- patterns ------------------------------------------------------------------
/** One texel of a pattern: height 0..1, albedo multiplier (grey or rgb), roughness 0..1. */
interface Texel {
  h: number;
  r: number;
  g: number;
  b: number;
  rough: number;
}
interface Pattern {
  repeat: number;
  bump: number;
  at(u: number, v: number, o: Texel): void;
}
const _c: [number, number] = [0, 0];
const grey = (o: Texel, a: number) => (o.r = o.g = o.b = a);

const PATTERNS: Partial<Record<MatKind, Pattern>> = {
  cloth: {
    repeat: 4,
    bump: 0.55,
    at(u, v, o) {
      const x = u * 64, y = v * 64;
      const fx = Math.sin(Math.PI * fr(x)), fy = Math.sin(Math.PI * fr(y));
      const over = (Math.floor(x) + Math.floor(y)) & 1;
      const thread = over ? fx * (0.5 + 0.5 * fy) : fy * (0.5 + 0.5 * fx);
      const slub = noise(u, v, 64, 6, 3) * 0.5 + noise(u, v, 6, 64, 4) * 0.5;
      o.h = sat(thread * 0.8 + slub * 0.2);
      grey(o, 0.8 + 0.12 * thread + 0.08 * fbm(u, v, 5, 3, 7) + 0.06 * (slub - 0.5));
      o.rough = 0.95 - 0.1 * thread;
    },
  },
  denim: {
    repeat: 4,
    bump: 0.7,
    at(u, v, o) {
      const x = u * 64, y = v * 64;
      // 3/1 twill: diagonal ridges of indigo warp over a pale weft
      const d = fr((x + y) / 4);
      const ridge = Math.sin(Math.PI * Math.min(1, d / 0.75));
      const weft = d > 0.75 ? Math.sin((Math.PI * (d - 0.75)) / 0.25) : 0;
      const thread = Math.sin(Math.PI * fr(x));
      const slub = noise(u, v, 96, 4, 11);
      o.h = sat(ridge * (0.55 + 0.45 * thread) + weft * 0.25);
      const fade = fbm(u, v, 4, 3, 5);
      const a = 0.66 + 0.16 * ridge * thread + 0.14 * (slub - 0.5) + 0.1 * (fade - 0.5);
      // the pale weft shows as lighter, slightly desaturated specks
      o.r = sat(a + 0.42 * weft);
      o.g = sat(a + 0.4 * weft);
      o.b = sat(a + 0.34 * weft);
      o.rough = 0.9 - 0.08 * ridge;
    },
  },
  knit: {
    repeat: 4,
    bump: 0.9,
    at(u, v, o) {
      const cx = fr(u * 16) - 0.5;
      const cy = fr(v * 20);
      // two strands per stitch forming a V
      const xs = 0.08 + 0.3 * cy;
      const dist = Math.min(Math.abs(cx - xs), Math.abs(cx + xs), Math.abs(Math.abs(cx) - (0.38 + 0.3 * (cy - 1))));
      const strand = ss(0.2, 0.02, dist);
      const fuzz = fbm(u, v, 48, 2, 21);
      o.h = sat(strand * 0.85 + fuzz * 0.15);
      grey(o, 0.74 + 0.2 * strand + 0.08 * (fuzz - 0.5) + 0.06 * (fbm(u, v, 4, 2, 2) - 0.5));
      o.rough = 0.97;
    },
  },
  leather: {
    repeat: 4,
    bump: 0.6,
    at(u, v, o) {
      cells(u, v, 22, 31, _c);
      const crease = ss(0.0, 0.16, _c[1] - _c[0]);
      cells(u, v, 6, 32, _c);
      const fold = ss(0.0, 0.07, _c[1] - _c[0]);
      const grain = fbm(u, v, 40, 2, 33);
      o.h = sat(crease * 0.6 + fold * 0.25 + grain * 0.15);
      const wear = fbm(u, v, 5, 3, 34);
      grey(o, 0.78 + 0.12 * crease + 0.08 * fold * crease + 0.1 * (wear - 0.5));
      o.rough = sat(0.4 + 0.22 * (1 - crease) + 0.22 * (wear - 0.35) + 0.1 * grain);
    },
  },
  metal: {
    repeat: 2,
    bump: 0.3,
    at(u, v, o) {
      const brush = noise(u, v, 6, 256, 41) * 0.6 + noise(u, v, 16, 128, 42) * 0.4;
      const ding = fbm(u, v, 6, 3, 43);
      cells(u, v, 5, 44, _c);
      const pit = ss(0.07, 0.0, _c[0]) * 0.6;
      o.h = sat(0.5 + 0.28 * (brush - 0.5) + 0.3 * (ding - 0.5) - 0.5 * pit);
      grey(o, 0.86 + 0.1 * brush + 0.08 * (ding - 0.5) - 0.2 * pit);
      o.rough = sat(0.26 + 0.3 * ding + 0.14 * brush + 0.3 * pit);
    },
  },
  skin: {
    repeat: 4,
    bump: 0.16,
    at(u, v, o) {
      cells(u, v, 60, 51, _c);
      const pore = ss(0.0, 0.34, _c[0]);
      const line = ss(0.0, 0.1, _c[1] - _c[0]);
      const mott = fbm(u, v, 6, 3, 52);
      o.h = sat(0.55 * pore + 0.45 * line);
      // blood shows through unevenly: mottle towards red, never grey
      const a = 0.93 + 0.07 * mott;
      o.r = sat(a + 0.02);
      o.g = sat(a - 0.03 * (1 - mott));
      o.b = sat(a - 0.045 * (1 - mott));
      o.rough = sat(0.5 + 0.16 * mott + 0.1 * (1 - line));
    },
  },
  hair: {
    repeat: 2,
    bump: 0.9,
    at(u, v, o) {
      // strands run along v
      const a = noise(u, v, 128, 3, 61);
      const b = noise(u, v, 48, 2, 62);
      const cl = noise(u, v, 14, 2, 63);
      o.h = sat(a * 0.45 + b * 0.3 + cl * 0.25);
      grey(o, sat(0.62 + 0.3 * (a - 0.5) + 0.34 * (cl - 0.5) + 0.2 * (b - 0.5)));
      o.rough = sat(0.38 + 0.3 * a);
    },
  },
  fur: {
    repeat: 4,
    bump: 1,
    at(u, v, o) {
      const a = noise(u, v, 96, 14, 71);
      const b = noise(u, v, 36, 6, 72);
      o.h = sat(a * 0.6 + b * 0.4);
      grey(o, sat(0.64 + 0.3 * (a - 0.5) + 0.36 * (b - 0.5)));
      o.rough = 1;
    },
  },
  rubber: {
    repeat: 4,
    bump: 0.3,
    at(u, v, o) {
      const n = fbm(u, v, 56, 2, 81);
      const w = fbm(u, v, 5, 3, 82);
      o.h = n;
      grey(o, 0.86 + 0.1 * (w - 0.5) + 0.06 * (n - 0.5));
      o.rough = sat(0.78 + 0.2 * (w - 0.5));
    },
  },
  felt: {
    repeat: 4,
    bump: 0.45,
    at(u, v, o) {
      const n = fbm(u, v, 40, 3, 91);
      const f = noise(u, v, 110, 20, 92) * 0.5 + noise(u, v, 20, 110, 93) * 0.5;
      o.h = sat(n * 0.6 + f * 0.4);
      grey(o, 0.82 + 0.14 * (n - 0.5) + 0.1 * (f - 0.5));
      o.rough = 1;
    },
  },
  straw: {
    repeat: 4,
    bump: 1,
    at(u, v, o) {
      const x = u * 16, y = v * 16;
      const fx = fr(x), fy = fr(y);
      const over = (Math.floor(x) + Math.floor(y)) & 1;
      // flat strips with rounded edges, fibres along each strip
      const edge = over ? ss(0, 0.16, fx) * ss(1, 0.84, fx) : ss(0, 0.16, fy) * ss(1, 0.84, fy);
      const dip = over ? 0.6 + 0.4 * Math.sin(Math.PI * fy) : 0.6 + 0.4 * Math.sin(Math.PI * fx);
      const fibre = over ? noise(u, v, 160, 8, 101) : noise(u, v, 8, 160, 102);
      o.h = sat(edge * dip * 0.85 + fibre * 0.15);
      const tone = h2(Math.floor(over ? x : y), over, 103);
      grey(o, sat(0.7 + 0.16 * edge * dip + 0.14 * (fibre - 0.5) + 0.12 * (tone - 0.5)));
      o.rough = 0.72 + 0.2 * fibre;
    },
  },
};

function tex(data: Uint8Array, srgb: boolean): DataTexture {
  const t = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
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
      const dx = (h[ix(x + 1, y)] - h[ix(x - 1, y)]) * strength;
      const dy = (h[ix(x, y + 1)] - h[ix(x, y - 1)]) * strength;
      const il = 1 / Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      out[o] = Math.round((-dx * il * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((dy * il * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((il * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  return out;
}

const toSRGB = (x: number) => Math.round(255 * Math.pow(sat(x), 1 / 2.2));
const CACHE = new Map<string, TextureSet>();

/** The shared detail textures of a material kind, or null for smooth kinds (glass, plastic, eyes). */
export function getTextures(kind: MatKind): TextureSet | null {
  const p = PATTERNS[kind];
  if (!p) return null;
  let set = CACHE.get(kind);
  if (set) return set;
  const n = SIZE * SIZE;
  const height = new Float32Array(n);
  const alb = new Uint8Array(n * 4);
  const orm = new Uint8Array(n * 4);
  const o: Texel = { h: 0, r: 1, g: 1, b: 1, rough: 1 };
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      p.at((x + 0.5) / SIZE, (y + 0.5) / SIZE, o);
      const i = y * SIZE + x;
      height[i] = o.h;
      alb[i * 4] = toSRGB(o.r);
      alb[i * 4 + 1] = toSRGB(o.g);
      alb[i * 4 + 2] = toSRGB(o.b);
      alb[i * 4 + 3] = 255;
      orm[i * 4] = Math.round(255 * sat(0.55 + 0.45 * o.h));
      orm[i * 4 + 1] = Math.round(255 * sat(o.rough));
      orm[i * 4 + 2] = 255;
      orm[i * 4 + 3] = 255;
    }
  set = {
    map: tex(alb, true),
    normalMap: tex(normalsFromHeight(height, SIZE, SIZE, 6), false),
    orm: tex(orm, false),
    repeat: p.repeat,
    bump: p.bump,
  };
  set.map.name = `${kind}_albedo`;
  set.normalMap.name = `${kind}_normal`;
  set.orm.name = `${kind}_orm`;
  CACHE.set(kind, set);
  return set;
}

/** Tiles per UV unit for a kind (1 when it has no detail textures). */
export function uvRepeat(kind: MatKind): number {
  return PATTERNS[kind]?.repeat ?? 1;
}
