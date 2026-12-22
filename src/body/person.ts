import { clamp, lerp, smoothstep as ss } from '../core/math';

/**
 * What a person's face has over the comic's broad forms: the fat and the muscle under the skin, and the folds between
 * them. All of it in metres on a life-size head: `ax` from the middle, `y` over the chin, `turn` degrees round the head.
 */
export interface Marks {
  /** The eye: its middle, its line, half its width, and how far its lower lid hangs. */
  xc: number; ye: number; w: number; hl: number;
  /** The mouth: its line and half its width; the foot of the nose and the nose's width (1 is usual). */
  ym: number; wm: number; yN: number; noseW: number;
  /** 0..1 each: a hard man's bones, age, a child's roundness; and how full the cheeks are (1 is usual). */
  hard: number; aged: number; round: number; cheeks: number;
}
const bell = (x: number, sx: number, y: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
/** How far a place is to the side of a line from (x0, y0) to (x1, y1), over 0 to its outside, and how far along it, 0..1. */
const beside = (x: number, y: number, x0: number, y0: number, x1: number, y1: number): [number, number] => {
  const dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy), t = ((x - x0) * dx + (y - y0) * dy) / (l * l);
  return [((x - x0) * -dy + (y - y0) * dx) / l, t];
};

export function flesh(ax: number, y: number, turn: number, m: Marks): number {
  const { xc, ye, w, hl, ym, wm, yN, noseW, hard, aged, round, cheeks } = m, lean = 1 - round;
  let d = 0;
  // the fat of the cheek, under the eye and out over the bone; it ends inward and down in the fold beside the mouth
  const [f, t] = beside(ax, y, 0.0165 * noseW, yN + 0.0085, wm + 0.0075, ym - 0.004);
  const fold = ss(-0.05, 0.22, t) * (1 - ss(0.72, 1.15, t));
  d += 0.0021 * bell(ax - 0.0345, 0.0125, y - (ye - 0.0275), 0.0125) * lerp(1, 0.7, hard);
  d += (0.0008 + 0.0011 * aged + 0.0004 * hard) * lean * fold * ss(-0.0016, 0.003, f) * Math.exp(-Math.max(0, f) / 0.012);
  d -= (0.00035 + 0.0008 * aged) * lean * fold * Math.exp(-((f / 0.0016) ** 2));
  // the trough that runs down and out from the inner corner of the eye, and over it the little roll of the lower lid
  const [g, s] = beside(ax, y, xc - 0.9 * w, ye - hl - 0.0025, xc + 0.35 * w, ye - hl - 0.0118);
  const along = ss(-0.1, 0.15, s) * (1 - ss(0.75, 1.3, s));
  d -= (0.0009 + 0.0009 * aged) * lean * along * Math.exp(-((g / 0.0028) ** 2));
  d += (0.0005 + 0.0008 * aged) * bell(ax - xc, 0.85 * w, y - (ye - hl - 0.004), 0.0026);
  // the muscle at each corner of the mouth, and the shade under it down to the chin
  d += 0.0013 * bell(ax - wm - 0.0052, 0.0045, y - ym - 0.0005, 0.007);
  d -= (0.0009 + 0.0008 * aged) * bell(ax - wm + 0.0005, 0.004, y - (ym - 0.0095), 0.0065);
  // the chin of a man is a square of two halves, a woman's one ball
  d += 0.0013 * hard * bell(ax - 0.0105, 0.0065, y - 0.0125, 0.0085) - 0.0004 * hard * bell(ax, 0.003, y - 0.011, 0.007);
  // the cheek between the bone and the jaw is let in, and the muscle that shuts the jaw stands behind it
  d -= 0.0018 * lean * clamp(1.4 - 0.9 * cheeks, 0, 1) * lerp(0.6, 1, hard) * bell(ax - 0.047, 0.011, y - 0.058, 0.016);
  d += lerp(0.0006, 0.0022, hard) * Math.exp(-(((turn - 74) / 13) ** 2) - ((y - 0.042) / 0.018) ** 2);
  // the two bosses of the forehead and the temple beside them
  d += 0.0009 * bell(ax - 0.027, 0.016, y - (ye + 0.052), 0.016);
  d -= 0.0014 * lean * Math.exp(-(((turn - 63) / 10) ** 2) - ((y - ye - 0.026) / 0.018) ** 2);
  return d;
}
