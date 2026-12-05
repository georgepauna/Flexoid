import { BufferAttribute, BufferGeometry } from 'three';

const h3 = (x: number, y: number, z: number, seed: number): number => {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(seed + 1, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};
const fade = (t: number) => t * t * (3 - 2 * t);
function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  const c = (a: number, b: number, d: number) => h3(xi + a, yi + b, zi + d, seed);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Dirt painted into a part's vertex colours: stains in patches the size of a
 * hand, and mud that climbs from the ground up the boots and trouser legs.
 * `level` is 1 (worn) to 3 (torn); it goes on top of the painted shading and
 * exports with it.
 */
export function grime(geometry: BufferGeometry, K: number, level: number, seed: number): void {
  const col = geometry.getAttribute('color') as BufferAttribute | undefined;
  if (!col || level <= 0 || !(col.array instanceof Float32Array)) return;
  const pos = geometry.getAttribute('position').array as ArrayLike<number>;
  const c = col.array;
  const amount = [0, 0.2, 0.36, 0.5][Math.min(3, level)];
  const start = [0, 0.56, 0.5, 0.45][Math.min(3, level)];
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i] / K, y = pos[i + 1] / K, z = pos[i + 2] / K;
    const n = 0.6 * noise3(x * 8, y * 8, z * 8, seed) + 0.3 * noise3(x * 19, y * 19, z * 19, seed + 5) + 0.1 * noise3(x * 47, y * 47, z * 47, seed + 9);
    // patches with an edge, as a stain has, and a second finer spatter
    const stain = ss(start, start + 0.07, n);
    const spatter = ss(0.66, 0.7, noise3(x * 31, y * 31, z * 31, seed + 17)) * (level > 1 ? 1 : 0.4);
    const mud = 1 - ss(0.03, 0.42, y);
    const a = Math.min(0.62, amount * (0.12 + 0.75 * stain + 0.35 * spatter + 0.9 * mud * (0.5 + 0.5 * n)));
    c[i] *= 1 - a * 0.82;
    c[i + 1] *= 1 - a * 0.95;
    c[i + 2] *= 1 - a * 1.12;
  }
  col.needsUpdate = true;
}
