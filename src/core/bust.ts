import { Vector3 } from 'three';
import { lerp, smoothstep } from './math';

/**
 * The bust: two rounded forms on the front of the rib cage. They are part of the torso's own surface, so clothes are
 * drawn over them like over any other part of the body. What is stretched from one to the other is held off the
 * hollow between them, the stiffer the further: `span` says how far, for whatever is being drawn.
 */
export interface Bust {
  /** How far the forms stand off the chest wall at their fullest. */
  depth: number;
  /** Where each is fullest, and the fold under it: x from the middle, y in the torso's own heights. */
  apexX: number;
  apexY: number;
  foldY: number;
  /**
   * How what is drawn now lies over the two forms: 0 as the skin does, into the hollow between them and the fold under
   * them, 1 a stiff sheet held up from one to the other (a breastplate). It is set for each part as it is built.
   */
  span: number;
  /** Set when a point on the forms is asked for at the span set: what is drawn there depends on whatever set it, and nothing else does. */
  asked: boolean;
  /** How far the surface stands off the chest wall at a point of the front, for a span (the one set, unless given). */
  height(x: number, y: number, span?: number): number;
  /** Move a point out to the surface: `at` is where on the chest wall it stands, if it has been moved off it since. */
  lift(p: Vector3, span?: number, at?: Vector3): void;
}

const _d = new Vector3();

/** `size` is the bust slider (0..1.5), `half` half the width of the rib cage where it is widest. */
export function makeBust(size: number, hipY: number, half: number): Bust {
  const depth = 0.068 * Math.pow(size, 0.8);
  const apexX = 0.51 * half;
  // fuller ones sit a little lower and reach further down
  const apexY = hipY + 0.352 - 0.018 * size;
  // (out to the side they run round onto the ribs under the arm)
  const wide = 0.46 * half + 0.012 * size;
  const up = 0.1 + 0.01 * size;
  const down = 0.052 + 0.014 * size;
  // towards the middle the skin stops short of it, the fuller the closer; a sheet is held up most of the way across,
  // and hangs a little way down from the fullest point before it is back on the ribs
  const inSkin = Math.min(wide * (0.84 + 0.16 * size), apexX - 0.012);
  const inCloth = 2.1 * apexX;
  const HANG = 1.45;
  const form = (x: number, y: number, bare: boolean): number => {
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
    return depth * Math.pow(1 - q, 1.25 + 0.7 * b + (a > 0 ? 0.35 : under) * a * a);
  };
  // they point a little apart and, the fuller the more, down
  const dir = (x: number): Vector3 => _d.set(0.24 * Math.tanh(x / (0.5 * apexX)), -(0.06 + 0.14 * size), 1).normalize();
  const front = (z: number) => smoothstep(0, 0.05, z);
  const bust: Bust = {
    depth,
    apexX,
    apexY,
    foldY: apexY - down,
    span: 1,
    asked: false,
    // cloth lies between the skin and the sheet
    height(x, y, span) {
      // a sheet reaches everywhere the skin does: where it is flat, how a thing lies makes no difference
      const sheet = form(x, y, false);
      if (!sheet) return 0;
      if (span === undefined) {
        bust.asked = true;
        span = bust.span;
      }
      return span >= 1 ? sheet : span <= 0 ? form(x, y, true) : lerp(form(x, y, true), sheet, span);
    },
    lift(p, span, at = p) {
      const h = bust.height(at.x, at.y, span) * front(at.z);
      if (h > 0) p.addScaledVector(dir(at.x), h);
    },
  };
  return bust;
}
