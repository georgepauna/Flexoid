import { chance, clamp, hyp, smoothstep as ss } from '../core/math';

/**
 * The one picture of the faceted look, drawn once for all figures. Its left half is sixteen uneven nets: a triangle of cloth is laid
 * over one of them, corner on corner, and is of three to fourteen smaller triangles then, each in a tone of its own, which its mesh
 * need not have. Its right half is the dabs of a nearly dry brush alone, for what has no net; in the nets they are drawn in already.
 * So all a pixel does for its paint is to read one place. What it reads is a share of the colour, lighter over a half and darker under it.
 */
export const WIDE = 512, HIGH = 256;
/** A net's square, and how far within it the triangle lies: what is past its sides is as at them. */
export const CELL = 128, EDGE = 4;
/** How broad the triangles are that take a net of each kind (metres, a side), and how many corners it has: on its three sides beside the ends, and within. */
export const KINDS = [0.036, 0.049, 0.064, 0.085];
const CORNERS = [[[1, 1, 0, 0], [1, 1, 1, 0], [0, 0, 1, 1], [1, 0, 1, 0]], [[1, 1, 1, 1], [1, 2, 1, 0], [1, 1, 0, 1], [2, 1, 1, 0]], [[1, 1, 2, 2], [2, 1, 1, 2], [1, 2, 2, 1], [2, 2, 1, 1]], [[2, 2, 2, 3], [2, 3, 2, 3], [3, 2, 2, 2], [2, 2, 3, 3]]];
/** How far the small triangles differ, how much lighter or darker a line between two is, and how broad it is, a share of a side. */
const NET = 0.42, LINE = 0.4, THIN = 0.034;
/** Dabs to a side of each kind of net; and to a pixel of the picture on the right. */
const DABS = [25, 33, 40, 40];
export const FINE = 1 / 3;
/** Blots, and in them short dabs. */
export const BLOT = 0.35, STREAK = 0.5;

const fract = (x: number) => x - Math.floor(x);
const h = (a: number, b: number): number => { const k = fract((a * 0.1031 + 7.13) * (b * 0.1131 + 3.71)); return fract(k * (k + 33.33) * 17.17); };
/** Noise that keeps the four corners of the square it was last in: the next pixel is mostly in the same. */
function noise() {
  let i = NaN, j = NaN, p = 0, q = 0, P = 0, Q = 0;
  return (x: number, y: number): number => {
    const a = Math.floor(x), b = Math.floor(y), u = ss(0, 1, x - a), v = ss(0, 1, y - b);
    if (a !== i || b !== j) (i = a), (j = b), (p = h(a, b)), (q = h(a, b + 1)), (P = h(a + 1, b)), (Q = h(a + 1, b + 1));
    const low = p + (P - p) * u, high = q + (Q - q) * u;
    return low + (high - low) * v - 0.5;
  };
}
function brush() {
  const blots = noise(), dry = noise();
  return (x: number, y: number): number => { const blot = blots(x * 0.21 + 50, y * 0.13 + 50); return BLOT * blot + STREAK * dry(x + 1.5 * blot + 90, y * 0.45 + 90) * (1 + 1.6 * blot); };
}

type P = [number, number];
/** The small triangles of a net, by corners in a triangle of sides 1 with its first side level: every three with no fourth in the circle through them. */
function net([a, b, c, inner]: number[], n: number): P[][] {
  const top = Math.sqrt(3) / 2, ends: P[] = [[0, 0], [1, 0], [0.5, top]], at: P[] = [...ends];
  [a, b, c].forEach((many, k) => {
    const from = ends[k], to = ends[(k + 1) % 3];
    for (let i = 1; i <= many; i++) { const u = (i + 0.5 * (chance(n, k, i, 1) - 0.5)) / (many + 1); at.push([from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u]); }
  });
  for (let i = 0; i < inner; i++) {
    // (of some places by chance the one furthest from what is there)
    let best: P = [0.5, 0.3], far = -1;
    for (let k = 0; k < 10; k++) {
      const v = chance(n, i, k, 2), u = chance(n, i, k, 3), p: P = [u + v > 1 ? 1 - u + (1 - v) / 2 : u + v / 2, top * (u + v > 1 ? 1 - v : v)];
      const d = Math.min(1.7 * p[1], 1.7 * (top * p[0] - p[1] / 2), 1.7 * (top * (1 - p[0]) - p[1] / 2), ...at.map((q) => hyp(q[0] - p[0], q[1] - p[1])));
      if (d > far) (far = d), (best = p);
    }
    at.push(best);
  }
  const out: P[][] = [];
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) for (let k = j + 1; k < at.length; k++) {
    const [p, q, r] = [at[i], at[j], at[k]], turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (Math.abs(turn) < 1e-4) continue;
    const pp = p[0] ** 2 + p[1] ** 2, qq = q[0] ** 2 + q[1] ** 2, rr = r[0] ** 2 + r[1] ** 2;
    const x = (pp * (q[1] - r[1]) + qq * (r[1] - p[1]) + rr * (p[1] - q[1])) / (2 * turn), y = (pp * (r[0] - q[0]) + qq * (p[0] - r[0]) + rr * (q[0] - p[0])) / (2 * turn), R = hyp(p[0] - x, p[1] - y);
    if (at.every((s) => s === p || s === q || s === r || hyp(s[0] - x, s[1] - y) > R - 1e-9)) out.push(turn > 0 ? [p, q, r] : [p, r, q]);
  }
  return out;
}

/** The picture: four numbers to a pixel, 0 to 255, each of a net or a field of dabs of its own; its first row is where the second number of a place is 0. */
export function netPicture(): Uint8Array {
  const data = new Uint8Array(WIDE * HIGH * 4), put = (x: number, y: number, k: number, v: number) => (data[(y * WIDE + x) * 4 + k] = Math.round(clamp(0.5 + 0.5 * v, 0, 1) * 255));
  for (let kind = 0; kind < 4; kind++)
    for (let which = 0; which < 4; which++) {
      const n = kind * 4 + which, cells = net(CORNERS[kind][which], n), area = cells.map(([p, q, r]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      // (one after the other in the golden section: neighbours are seldom alike; and on the whole as light as it was)
      const tone = cells.map((_, i) => 2 * fract(0.618034 * i + chance(n, 5, 0, 4)) - 1), mean = tone.reduce((s, t, i) => s + t * area[i], 0) / area.reduce((s, t) => s + t, 0);
      // of each side of each: how far within it a place is, as three numbers, a share of its length, and whether it is a lighter line (1), a darker one (-1) or none
      const sides = new Float64Array(cells.length * 15);
      cells.forEach((c, i) => c.forEach((p, k) => {
        const q = c[(k + 1) % 3], x = chance(i, k, n, 5), rim = Math.min(p[1] + q[1], 1.732 * p[0] - p[1] + (1.732 * q[0] - q[1]), 1.732 * (1 - p[0]) - p[1] + (1.732 * (1 - q[0]) - q[1])) < 1e-6;
        sides.set([p[1] - q[1], q[0] - p[0], (q[1] - p[1]) * p[0] - (q[0] - p[0]) * p[1], hyp(q[0] - p[0], q[1] - p[1]), rim ? 0 : x < 0.3 ? 1 : x < 0.5 ? -1 : 0], i * 15 + k * 5);
      }));
      const X = (which & 1) * CELL, Y = (which >> 1) * CELL, span = CELL - 2 * EDGE, turn = 2.4 * n, cs = Math.cos(turn), sn = Math.sin(turn), dabs = brush(), within = (o: number, x: number, y: number) => sides[o] * x + sides[o + 1] * y + sides[o + 2];
      for (let j = 0; j < CELL; j++)
        for (let i = 0; i < CELL; i++) {
          let sum = 0;
          for (let s = 0; s < 4; s++) {
            // (past the slope: the nearest place on it)
            let u = Math.max(0, (i + 0.25 + 0.5 * (s & 1) - EDGE) / span), v = Math.max(0, (j + 0.25 + 0.5 * (s >> 1) - EDGE) / span);
            const over = (u + v - 1) / 2;
            if (over > 0) (u = clamp(u - over, 0, 1)), (v = 1 - u);
            const x = u + v / 2, y = v * 0.8660254037844386;
            let at = 0, most = -1;
            for (let k = 0; k < cells.length; k++) {
              const o = k * 15, p = within(o, x, y);
              if (p <= most) continue;
              const least = Math.min(p, within(o + 5, x, y), within(o + 10, x, y));
              if (least > most) (most = least), (at = k);
            }
            sum += NET * (tone[at] - mean);
            for (let o = at * 15; o < at * 15 + 15; o += 5) if (sides[o + 4]) sum += LINE * sides[o + 4] * (1 - ss(0, THIN, within(o, x, y) / sides[o + 3]));
          }
          const x = (i + 0.5 - EDGE) / span, y = (j + 0.5 - EDGE) / span, dx = (x + y / 2) * DABS[kind], dy = 0.866 * y * DABS[kind];
          put(X + i, Y + j, kind, sum / 4 + dabs(dx * cs - dy * sn + 61 * n, dx * sn + dy * cs + 37 * n));
        }
    }
  for (let k = 0; k < 4; k++) {
    const dabs = brush();
    for (let j = 0; j < HIGH; j++) for (let i = 0; i < HIGH; i++) put(2 * CELL + i, j, k, dabs(i * FINE + 100 * k, j * FINE));
  }
  return data;
}
