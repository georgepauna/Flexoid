export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const saturate = (x: number) => clamp(x, 0, 1);

export function smoothstep(a: number, b: number, x: number): number {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** 0 outside [a,d], 1 inside [b,c], smooth in between. */
export function band(a: number, b: number, c: number, d: number, x: number): number {
  return smoothstep(a, b, x) * (1 - smoothstep(c, d, x));
}

/** The length of a vector: `Math.hypot`, which minds numbers too big or small to be squared and takes twice the time for it. */
export const hyp = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);

/** Signed power: keeps the sign of x. */
export const spow = (x: number, p: number) => (p === 1 ? x : x < 0 ? -Math.pow(-x, p) : Math.pow(x, p));

/** Cheap deterministic hash noise in [0,1). */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A number from 0 to 1 that is always the same for the same place. */
export const chance = (x: number, y: number, z: number, n: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + n * 53.3) * 43758.5453;
  return s - Math.floor(s);
};

/** Smooth periodic value noise on a circle / line. */
export function noise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i), hash(i + 1), u);
}

/** Wrap an angle difference into [-PI, PI]. */
export function angDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Small seedable generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
