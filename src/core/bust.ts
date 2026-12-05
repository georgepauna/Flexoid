import { Vector3 } from 'three';
import { smoothstep } from './math';

/**
 * The bust: two rounded forms on the front of the rib cage. They are part of the torso's own surface, so clothes are
 * drawn over them like over any other part of the body, and what stretches from one to the other (a shirt, a
 * breastplate) spans most of the hollow between them, which bare skin does not.
 */
export interface Bust {
  /** How far the forms stand off the chest wall at their fullest. */
  depth: number;
  /** Where each is fullest, and the fold under it: x from the middle, y in the torso's own heights. */
  apexX: number;
  apexY: number;
  foldY: number;
  /** How far the surface stands off the chest wall at a point of the front: as cloth lies over it, or the bare skin. */
  height(x: number, y: number, bare?: boolean): number;
  /** Move a point out to the surface: `at` is where on the chest wall it stands, if it has been moved off it since. */
  lift(p: Vector3, bare?: boolean, at?: Vector3): void;
}

const _d = new Vector3();

/** `size` is the bust slider (0..1), `half` half the width of the rib cage where it is widest. */
export function makeBust(size: number, hipY: number, half: number): Bust {
  const depth = 0.066 * Math.pow(size, 0.8);
  const apexX = 0.53 * half;
  // fuller ones sit a little lower and reach further down
  const apexY = hipY + 0.343 - 0.02 * size;
  const wide = 0.39 * half + 0.01 * size;
  const up = 0.086 + 0.01 * size;
  const down = 0.05 + 0.014 * size;
  // towards the middle the skin stops short of it, the fuller the closer; cloth is held up most of the way across,
  // and hangs a little way down from the fullest point before it is back on the ribs
  const inSkin = Math.min(wide * (0.84 + 0.16 * size), apexX - 0.012);
  const inCloth = 2.1 * apexX;
  const HANG = 1.45;
  const height = (x: number, y: number, bare = false): number => {
    // rounded across the middle, where the two sides of what spans it meet
    const dx = Math.hypot(x, 0.012) - apexX;
    const u = dx / (dx > 0 ? wide : bare ? inSkin : inCloth);
    const v = (y - apexY) / (y > apexY ? up : bare ? down : down * HANG);
    const q = u * u + v * v;
    if (q >= 1) return 0;
    // a long slope down from the collarbone and a round underside with a fold below it, which eases out towards the
    // middle: there the form runs into the chest without an edge
    const a = q > 1e-9 ? v / Math.sqrt(q) : 0;
    const b = u < 0 && q > 1e-9 ? (u * u) / q : 0;
    const under = bare ? (u < 0 ? -0.5 * a * a : -0.5) : 0.1;
    return depth * Math.pow(1 - q, 1.3 + 0.7 * b + (a > 0 ? 0.4 : under) * a * a);
  };
  // they point a little apart and, the fuller the more, down
  const dir = (x: number): Vector3 => _d.set(0.24 * Math.tanh(x / (0.5 * apexX)), -(0.06 + 0.14 * size), 1).normalize();
  const front = (z: number) => smoothstep(0, 0.05, z);
  return {
    depth,
    apexX,
    apexY,
    foldY: apexY - down,
    height,
    lift(p, bare, at = p) {
      const h = height(at.x, at.y, bare) * front(at.z);
      if (h > 0) p.addScaledVector(dir(at.x), h);
    },
  };
}
