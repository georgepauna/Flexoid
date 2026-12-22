import type { MatKind } from './parts/types';
import { braided, cells, fbm, fr, h2, noise, normalsFromHeight, sat, ss, strokes, tex, TextureSet, toSRGB } from './textures';

/**
 * Tiles for the realistic end of the style dial: what a material is made of, thread by thread and pore by pore, as
 * colour, normals and roughness. Made as the inked ones are (`textures.ts`): plain arithmetic, one set a kind and wear
 * level, shared by everything of that kind and tinted by the material's colour.
 *
 * Heights are in millimetres, so a thread stands as high as a thread does.
 */
const SIZE = 512;

interface Grain { r: number; g: number; b: number; /** Height, mm. */ h: number; /** 0 a mirror, 1 chalk. */ rough: number; metal: number }
interface Weave {
  /** Tiles per UV unit of 0.25 m, even: 4, 2 or (a printed pattern) 1. */
  repeat: number;
  /** How high it wrinkles by itself, mm: such a kind gets one tile a UV unit, with the weave in it `repeat` times over. */
  drape?: number;
  at(u: number, v: number, o: Grain): void;
}
const grey = (o: Grain, a: number) => (o.r = o.g = o.b = a);
const round = (x: number) => Math.sqrt(Math.max(0, 1 - 4 * x * x));
const _c: [number, number] = [0, 0];

/** A plain weave of `n` threads a tile, each going over one and under the next: height 0..1, and how deep between threads a place is. */
function woven(u: number, v: number, n: number, over: (x: number, y: number) => boolean, o: { h: number; warp: boolean }): void {
  // (no thread is laid quite straight)
  const x = u * n + 0.35 * (noise(u, v, 9, 24, 31) - 0.5), y = v * n + 0.35 * (noise(u, v, 24, 9, 37) - 0.5);
  const a = fr(x) - 0.5, b = fr(y) - 0.5, warp = over(((Math.floor(x) % n) + n) % n, ((Math.floor(y) % n) + n) % n);
  o.warp = warp;
  // (over the other thread it is a barrel, and it dives at either end)
  o.h = warp ? round(a) * (0.55 + 0.45 * Math.cos(Math.PI * b)) : round(b) * (0.55 + 0.45 * Math.cos(Math.PI * a));
}
const _w = { h: 0, warp: false };
/** Threads that are thicker and darker here and there, along both ways of the cloth. */
const slub = (u: number, v: number, seed: number) => 0.5 * (noise(u, v, 96, 5, seed) - 0.5) + 0.5 * (noise(u, v, 5, 96, seed + 7) - 0.5);

function plain(u: number, v: number, o: Grain, n = 64): number {
  woven(u, v, n, (x, y) => ((x + y) & 1) === 0, _w);
  o.h = 0.11 * _w.h + 0.05 * slub(u, v, 3);
  o.rough = 0.94;
  return 0.82 + 0.13 * _w.h + 0.09 * slub(u, v, 3) + 0.03 * (fbm(u, v, 3, 3, 7) - 0.5);
}

const WEAVES: Partial<Record<MatKind, Weave>> = {
  cloth: { repeat: 4, drape: 3.4, at: (u, v, o) => void grey(o, plain(u, v, o)) },
  camo: {
    repeat: 1,
    drape: 3.2,
    at(u, v, o) {
      const a = plain(fr(u * 4), fr(v * 4), o);
      const dark = ss(0.55, 0.572, fbm(u, v, 3, 3, 71)), pale = ss(0.6, 0.618, fbm(u, v, 5, 4, 97)) * (1 - dark);
      o.r = a * 0.9 * (1 - 0.5 * dark + 0.14 * pale), o.g = a * 0.9 * (1 - 0.53 * dark + 0.12 * pale), o.b = a * 0.9 * (1 - 0.6 * dark + 0.03 * pale);
    },
  },
  stripe: {
    repeat: 1,
    drape: 3,
    at(u, v, o) {
      const a = plain(fr(u * 4), fr(v * 4), o), f = fr(v * 5), band = ss(0.02, 0.035, f) * (1 - ss(0.485, 0.5, f));
      o.r = a * (1 - 0.8 * band), o.g = a * (1 - 0.78 * band), o.b = a * (1 - 0.7 * band);
    },
  },
  check: {
    repeat: 1,
    drape: 2.6,
    at(u, v, o) {
      // a two-and-two twill of thick wool: a thread is dark or not by which of the bands it lies in, and what shows is
      // the thread that lies on top, so that a crossing of two bands is solid and the rest of a band half and half
      const n = 200;
      woven(u, v, n, (x, y) => ((x + y) & 3) < 2, _w);
      const f = fr((_w.warp ? u : v) * 4), dark = f > 0.11 && f < 0.45 && !(f > 0.262 && f < 0.298) ? 0.62 : f > 0.738 && f < 0.782 ? 0.5 : 0;
      const fibre = noise(u, v, 220, 60, 33) - 0.5;
      o.h = 0.1 * _w.h + 0.07 * fibre;
      o.rough = 0.98;
      const a = 0.84 + 0.12 * _w.h + 0.08 * fibre + 0.04 * (fbm(u, v, 3, 3, 7) - 0.5);
      o.r = a * (1 - dark), o.g = a * (1 - 1.04 * dark), o.b = a * (1 - 1.07 * dark);
    },
  },
  braid: {
    repeat: 4,
    drape: 0.8,
    at(u, v, o) {
      // cords laid side by side, each a run of slanting stitches; the pattern is two threads changing places
      const n = 40, x = u * n + 0.2 * (noise(u, v, 9, 24, 31) - 0.5), cord = 1 - Math.pow(Math.abs(2 * fr(x) - 1), 2.4), slant = (Math.floor(x) & 1) ? 1 : -1;
      const st = 1 - Math.pow(Math.abs(2 * fr(v * 60 + slant * 0.6 * fr(x)) - 1), 3), dark = 0.62 * braided(u, v), fibre = noise(u, v, 180, 60, 33) - 0.5;
      o.h = 0.1 * cord * (0.55 + 0.45 * st) + 0.03 * fibre;
      o.rough = 0.92;
      const a = 0.8 + 0.14 * cord * (0.5 + 0.5 * st) + 0.06 * fibre;
      o.r = a * (1 - dark), o.g = a * (1 - 1.04 * dark), o.b = a * (1 - 1.07 * dark);
    },
  },
  denim: {
    repeat: 4,
    drape: 3,
    at(u, v, o) {
      // three over and one under, a step along at every thread: the white weft shows as fine slanting rows
      woven(u, v, 64, (x, y) => ((x + y) & 3) !== 0, _w);
      const streak = noise(u, v, 80, 3, 5) - 0.5;
      o.h = 0.13 * _w.h + 0.05 * streak;
      o.rough = 0.92;
      const a = (_w.warp ? 0.62 + 0.16 * _w.h : 0.93) + 0.14 * streak + 0.06 * (fbm(u, v, 3, 3, 5) - 0.5);
      o.r = a, o.g = a, o.b = a;
    },
  },
  knit: {
    repeat: 4,
    drape: 1.8,
    at(u, v, o) {
      // two legs to a stitch, leaning together: rows of small Vs
      const n = 22, x = fr(u * n) - 0.5, leg = Math.abs(x), y = fr(v * n * 1.3 + leg * 1.25), bulge = round((leg - 0.25) * 1.9) * (0.45 + 0.55 * Math.sin(Math.PI * y));
      const fibre = noise(u, v, 180, 60, 9) - 0.5;
      o.h = 0.55 * bulge + 0.05 * fibre;
      o.rough = 0.98;
      grey(o, 0.58 + 0.36 * bulge + 0.08 * fibre);
    },
  },
  felt: {
    repeat: 4,
    drape: 1.6,
    at(u, v, o) {
      const f = 0.5 * noise(u, v, 200, 60, 41) + 0.5 * noise(u, v, 60, 200, 43);
      o.h = 0.14 * f + 0.1 * fbm(u, v, 12, 3, 45);
      o.rough = 1;
      grey(o, 0.84 + 0.2 * (f - 0.5) + 0.05 * (fbm(u, v, 4, 3, 47) - 0.5));
    },
  },
  leather: {
    repeat: 2,
    drape: 1.9,
    at(u, v, o) {
      // grain: plates of a millimetre or two with creases between them, larger ones run together
      cells(u + 0.012 * (fbm(u, v, 8, 2, 3) - 0.5), v + 0.012 * (fbm(u, v, 8, 2, 13) - 0.5), 72, 2, _c);
      const fine = ss(0.02, 0.28, _c[1] - _c[0]);
      cells(u + 0.05 * (fbm(u, v, 4, 3, 23) - 0.5), v + 0.05 * (fbm(u, v, 4, 3, 33) - 0.5), 9, 12, _c);
      const fold = ss(0, 0.09, _c[1] - _c[0]), wear = fbm(u, v, 3, 4, 2);
      o.h = 0.07 * fine + 0.1 * fold;
      o.rough = 0.6 - 0.14 * wear + 0.12 * (1 - fine);
      const a = 0.86 + 0.06 * fine + 0.05 * (fold - 1) + 0.14 * (wear - 0.5);
      o.r = a, o.g = a * 0.985, o.b = a * 0.97;
    },
  },
  metal: {
    repeat: 2,
    at(u, v, o) {
      const dent = fbm(u, v, 5, 3, 12), haze = fbm(u, v, 3, 4, 4), brush = noise(u, v, 6, 220, 8) - 0.5;
      o.h = 0.22 * dent + 0.004 * brush;
      o.rough = 0.36 + 0.24 * (haze - 0.5) + 0.08 * brush;
      o.metal = 1;
      grey(o, 0.94 + 0.08 * (haze - 0.5) - 0.1 * ss(0.62, 0.8, fbm(u, v, 6, 3, 19)));
    },
  },
  mail: {
    repeat: 4,
    at(u, v, o) {
      // rings of 7 mm, each row half a ring along from the last and lying a little over it
      const n = 12, row = Math.floor(v * n), x = fr(u * n + (row % 2) * 0.5) - 0.5, y = fr(v * n) - 0.5;
      const ring = (dx: number, dy: number) => { const d = Math.sqrt(dx * dx + dy * dy * 0.8); return round((d - 0.42) / 0.26) * (0.75 - 0.5 * dy); };
      const h = Math.max(ring(x, y), ring(x - 0.5, y - 1), ring(x + 0.5, y - 1), ring(x - 0.5, y + 1), ring(x + 0.5, y + 1));
      o.h = 0.9 * h;
      o.rough = 0.42;
      o.metal = h > 0.05 ? 1 : 0;
      grey(o, h > 0.02 ? 0.55 + 0.45 * h : 0.1);
    },
  },
  skin: {
    repeat: 4,
    at(u, v, o) {
      const s = skinGrain(u, v), m = fbm(u, v, 4, 4, 21) - 0.5, spot = ss(0.7, 0.86, noise(u, v, 40, 40, 25)) * ss(0.45, 0.7, noise(u, v, 7, 7, 27));
      o.h = 0.05 * s;
      o.rough = 1;
      const a = 0.965 + 0.02 * (s - 0.7);
      o.r = a + 0.05 * m, o.g = a - 0.04 + 0.09 * m - 0.03 * spot, o.b = a - 0.022 + 0.11 * m - 0.045 * spot;
    },
  },
  hair: {
    repeat: 4,
    at(u, v, o) {
      // single hairs, in small bundles that part and close along the way
      const w = u + 0.006 * (noise(u, v, 12, 3, 61) - 0.5), one = noise(w, v, 210, 2, 9), bunch = noise(w, v, 46, 2, 5), tuft = noise(w, v, 14, 2, 15);
      o.h = 0.1 * one + 0.24 * bunch;
      o.rough = 0.5 + 0.2 * (1 - one);
      grey(o, 0.5 + 0.3 * one * (0.5 + 0.5 * bunch) + 0.2 * bunch + 0.1 * (tuft - 0.5));
    },
  },
  fur: {
    repeat: 2,
    at(u, v, o) {
      const lean = 0.03 * (fbm(u, v, 5, 2, 63) - 0.5), one = noise(u + lean, v, 200, 14, 9), tuft = noise(u + 2 * lean, v, 34, 9, 5);
      o.h = 0.3 * one + 0.9 * tuft;
      o.rough = 0.95;
      grey(o, 0.42 + 0.3 * one + 0.36 * tuft);
    },
  },
  rubber: {
    repeat: 2,
    at(u, v, o) {
      const g = noise(u, v, 200, 200, 31);
      o.h = 0.012 * g + 0.04 * fbm(u, v, 5, 2, 35);
      o.rough = 0.7 + 0.12 * (fbm(u, v, 4, 3, 33) - 0.5);
      grey(o, 0.93 + 0.05 * (fbm(u, v, 3, 3, 37) - 0.5));
    },
  },
  plastic: {
    repeat: 2,
    at(u, v, o) {
      o.h = 0.01 * noise(u, v, 170, 170, 51);
      o.rough = 0.42 + 0.16 * (fbm(u, v, 4, 4, 53) - 0.5);
      grey(o, 0.97);
    },
  },
  straw: {
    repeat: 2,
    at(u, v, o) {
      // plaited: flat straws over and under each other on the slant, in bands sewn one to the next
      const band = fr(v * 12), k = Math.floor(v * 12), x = u * 28 + (k % 2) * 0.5, up = band < 0.5, s = fr(up ? x + band : x - band);
      const straw = round(s - 0.5) * round((band - 0.5) * 0.98), fibre = noise(u, v, 200, 50, 6) - 0.5;
      o.h = 0.6 * straw + 0.04 * fibre;
      o.rough = 0.72;
      const a = 0.55 + 0.4 * straw + 0.12 * fibre + 0.08 * (h2(Math.floor(x), k, 6) - 0.5);
      o.r = a, o.g = a * 0.97, o.b = a * 0.9;
    },
  },
};

/** The skin's own relief, 0..1: plates under a millimetre, some of them run together, with pores between them. */
export function skinGrain(u: number, v: number): number {
  cells(u + 0.01 * (fbm(u, v, 10, 2, 3) - 0.5), v + 0.01 * (fbm(u, v, 10, 2, 13) - 0.5), 76, 21, _c);
  return ss(0.02, 0.4, _c[1] - _c[0]) - 0.5 * (1 - ss(0.05, 0.2, _c[0])) * ss(0.5, 0.8, noise(u, v, 60, 60, 29));
}

/** Soft ridges that wander, meet and run out, 0..1, with smooth cloth between them: how a cloth lies that has been worn for an hour. */
function wrinkle(u: number, v: number, seed: number): number {
  const wu = u + 0.09 * (noise(u, v, 3, 2, seed) - 0.5) * 2, wv = v + 0.09 * (noise(u, v, 2, 3, seed + 1) - 0.5) * 2;
  const crest = (n: number, k: number) => Math.pow(1 - Math.min(1, Math.abs(n - 0.5) * k), 2);
  const long = crest(noise(wu, wv, 3, 5, seed + 2), 2.1) * ss(0.3, 0.7, noise(u, v, 4, 4, seed + 3));
  const short = crest(noise(wu, wv, 7, 9, seed + 4), 2) * ss(0.45, 0.8, noise(u, v, 5, 4, seed + 5));
  return 0.62 * long + 0.22 * short + 0.3 * noise(wu, wv, 3, 4, seed + 6);
}

const CLEAN = new Set<MatKind>(['skin', 'hair', 'eye', 'glass', 'glow']);
const cache = new Map<string, TextureSet | null>();
/** The realistic tiles of a kind at a wear level: colour, normals, and roughness with metalness; null for what is smooth (glass, eyes, lamps). */
export function realTextures(kind: MatKind, wear = 0): TextureSet | null {
  const level = CLEAN.has(kind) ? 0 : Math.min(3, Math.max(0, Math.round(wear))), key = `${kind}:${level}`;
  let set = cache.get(key);
  if (set !== undefined) return set;
  const p = WEAVES[kind];
  if (!p) return cache.set(key, null), null;
  const F = p.drape ? 1024 : SIZE, D = p.drape ? F / p.repeat : F, n = D * D;
  const alb = new Uint8Array(n * 4), orm = new Uint8Array(n * 4), H = new Float32Array(n);
  const iron = kind === 'metal' || kind === 'mail', hard = iron || kind === 'plastic' || kind === 'rubber' || kind === 'leather';
  const seed = kind.length * 131 + kind.charCodeAt(0) * 17, metal = kind === 'metal';
  // use: scratches in what is hard, threads pulled in what is woven
  const marks = level || metal ? strokes(seed + 700, hard ? { n: (metal ? 10 : 2) + 12 * level, per: [1, 3], len: [30, 260], width: 0.7, angle: 0.3, spread: 1.6, gap: 9 } : { n: 7 * level, per: [1, 4], len: [16, 70], width: 1.1, angle: Math.PI / 2, spread: 1.6, gap: 5, bow: 0.2 }, D) : null;
  const o: Grain = { r: 1, g: 1, b: 1, h: 0, rough: 0.9, metal: 0 };
  for (let y = 0, i = 0; y < D; y++)
    for (let x = 0; x < D; x++, i++) {
      const u = (x + 0.5) / D, v = (y + 0.5) / D;
      o.metal = 0;
      p.at(u, v, o);
      if (marks && marks[i]) {
        const m = marks[i];
        o.h -= (hard ? 0.035 : -0.06) * m;
        o.rough += (iron ? 0.12 : 0) * m;
        const k = iron ? 1 + 0.06 * m : hard ? 1 + 0.16 * m : 1 + 0.1 * m;
        (o.r *= k), (o.g *= k), (o.b *= k);
      }
      if (level) {
        // dirt gathers in patches with a soft edge, and in what lies deep; iron rusts there
        const a = sat(ss(0.62 - 0.07 * level, 0.78 - 0.05 * level, fbm(u, v, 3, 5, seed + 900)) + 0.6 * ss(0.68, 0.75, fbm(u, v, 9, 3, seed + 901))) * (iron ? 0.24 * level : 0.05 + 0.07 * level);
        if (iron) {
          (o.r *= 1 - 0.5 * a), (o.g *= 1 - 0.78 * a), (o.b *= 1 - 0.92 * a);
          o.metal *= 1 - a, (o.rough = o.rough + (0.95 - o.rough) * a), (o.h += 0.08 * a * noise(u, v, 120, 120, 77));
        } else (o.r *= 1 - 0.75 * a), (o.g *= 1 - 0.9 * a), (o.b *= 1 - 1.05 * a), (o.rough += (0.96 - o.rough) * a);
      }
      H[i] = o.h;
      const q = i * 4;
      (alb[q] = toSRGB(o.r)), (alb[q + 1] = toSRGB(o.g)), (alb[q + 2] = toSRGB(o.b)), (alb[q + 3] = 255);
      (orm[q] = 255), (orm[q + 1] = Math.round(255 * sat(o.rough))), (orm[q + 2] = Math.round(255 * sat(o.metal))), (orm[q + 3] = 255);
    }
  let map = alb, rough = orm, high = H, side = D;
  if (p.drape) {
    // the wrinkles on a coarse lattice, read smoothly between its points, with the weave laid over them; they lie
    // darker between the ridges, and more of them the longer a thing has been worn
    const L = 256, W = new Float32Array(L * L), amp = p.drape * (1 + 0.15 * level);
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) W[y * L + x] = wrinkle(x / L, y / L, seed + 40);
    high = new Float32Array(F * F), side = SIZE;
    const step = L / F, cub = (a: number, b: number, c: number, d: number, t: number) => ((1 - t) ** 3 * a + (3 * t ** 3 - 6 * t * t + 4) * b + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * c + t ** 3 * d) / 6;
    const rows = new Float32Array(F * L);
    for (let y = 0; y < L; y++) for (let x = 0; x < F; x++) {
      const g = x * step, k = Math.floor(g), at = (q: number) => W[y * L + ((k + q + L) & (L - 1))];
      rows[y * F + x] = cub(at(-1), at(0), at(1), at(2), g - k);
    }
    const soft = new Float32Array(F * F);
    for (let y = 0; y < F; y++) {
      const g = y * step, k = Math.floor(g), f = g - k, a = ((k - 1 + L) & (L - 1)) * F, b = (k & (L - 1)) * F, c = ((k + 1) & (L - 1)) * F, d = ((k + 2) & (L - 1)) * F;
      for (let x = 0; x < F; x++) {
        const w = (soft[y * F + x] = cub(rows[a + x], rows[b + x], rows[c + x], rows[d + x], f));
        high[y * F + x] = amp * w + H[(y % D) * D + (x % D)];
      }
    }
    // colour and roughness at half that
    map = new Uint8Array(SIZE * SIZE * 4), rough = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0, q = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, q += 4) {
      const w = 1 - 0.06 * (1 - Math.min(1, 1.7 * soft[2 * y * F + 2 * x]));
      const a = ((2 * y) % D) * D, b = ((2 * y + 1) % D) * D, x0 = (2 * x) % D, x1 = (2 * x + 1) % D;
      for (let c = 0; c < 4; c++) {
        const mean = (s: Uint8Array) => (s[(a + x0) * 4 + c] + s[(a + x1) * 4 + c] + s[(b + x0) * 4 + c] + s[(b + x1) * 4 + c]) / 4;
        map[q + c] = c < 3 ? mean(alb) * w : 255;
        rough[q + c] = mean(orm);
      }
    }
  }
  const repeat = p.drape ? 1 : p.repeat;
  set = {
    map: tex(map, true, side),
    // (a slope is a height over a way, both in millimetres; the way is from the texel before to the one after)
    normalMap: tex(normalsFromHeight(high, F, F, F / (2 * (250 / repeat))), false, F),
    roughnessMap: tex(rough, false, side),
    repeat,
  };
  set.map.name = `real_${kind}${level ? '_' + level : ''}`;
  set.normalMap!.name = set.map.name + '_normal';
  set.roughnessMap!.name = set.map.name + '_rough';
  cache.set(key, set);
  return set;
}
