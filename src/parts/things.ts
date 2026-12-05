import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { ball, cyl, lathe, V3, xf } from '../core/prims';
import { Ctx } from './types';

/**
 * Things a character keeps on the body and takes in the hand, drawn in their own frame: the one a grip point gives
 * a held thing (hold.ts), +Y along the handle and out past the thumb, +Z the way it faces, the origin where the
 * hand takes it. `M` puts that frame where the thing is kept: the matrix `c.keep` hands to what draws it.
 */

/**
 * A pouch cut to what it holds: a block with its edges cut, wider at the top by `taper` and leaning over by `lean`
 * (both as shares of its half width). In a frame with x across, y up and z out: its centre and its half sizes.
 */
export function pocket(sink: Sink, M: Matrix4, at: V3, half: V3, skin: Skin, o: { taper?: number; lean?: number; turn?: V3; k?: number; rows?: number; cols?: number } = {}): void {
  const k = o.k ?? 0.8;
  const taper = o.taper ?? 0;
  const lean = o.lean ?? 0;
  ball(sink, M.clone().multiply(xf(at, o.turn ?? [0, 0, 0], half)), skin, {
    rows: o.rows ?? 6,
    cols: o.cols ?? 8,
    warp: (q) => {
      q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z), k));
      q.x = q.x * (1 + taper * q.y) + lean * q.y;
    },
  });
}

/** A block with its edges cut, in a thing's frame: its centre, its half sizes, and how it is turned. */
export const block = pocket;

/** A strap or bar bent through points of a thing's frame, `w` half across the thing and `t` half thick. */
export function bent(sink: Sink, M: Matrix4, pts: V3[], w: number, t: number, skin: Skin): void {
  const side = new Vector3(1, 0, 0).transformDirection(M);
  sweep(sink, pts.map((p) => new Vector3(p[0], p[1], p[2]).applyMatrix4(M)), (): [number, number] => [w, t], skin, { cols: 6, up: side, caps: true });
}

/** A service pistol: a slide over its frame, a trigger guard and a raked grip. The barrel runs along +Z, the hand is on the grip. */
export function pistol(c: Ctx, gun: string, grip: string, M: Matrix4, skin: Skin): void {
  const g = c.m(gun);
  block(g, M, [0, 0.062, 0.052], [0.0125, 0.017, 0.092], skin, { k: 0.84 });
  block(g, M, [0, 0.038, 0.058], [0.011, 0.011, 0.07], skin);
  bent(g, M, [[0, 0.03, 0.03], [0, 0.007, 0.034], [0, 0.004, 0.058], [0, 0.03, 0.07]], 0.0055, 0.0026, skin);
  // sights, hammer and the muzzle standing out of the slide
  block(g, M, [0, 0.082, -0.03], [0.0045, 0.004, 0.006], skin);
  block(g, M, [0, 0.082, 0.132], [0.0028, 0.004, 0.005], skin);
  block(g, M, [0, 0.068, -0.043], [0.004, 0.009, 0.006], skin);
  cyl(g, M.clone().multiply(xf([0, 0.064, 0.146], [Math.PI / 2, 0, 0])), 0.0068, 0.0068, 0.01, skin, 8);
  // the grip, raked back, and the foot of the magazine
  block(c.m(grip), M, [0, -0.008, -0.003], [0.0128, 0.051, 0.021], skin, { turn: [0.24, 0, 0] });
  block(g, M, [0, -0.061, -0.016], [0.0115, 0.0045, 0.0215], skin, { turn: [0.24, 0, 0] });
}

/**
 * The open mouth of a holster or a sleeve: a welt turned over its rim and down the inside to a floor, so it reads as
 * hollow with or without the thing in it. `M` has +Y out of the mouth, its origin at the rim; x and z are half sizes.
 */
export function mouth(sink: Sink, M: Matrix4, x: number, z: number, skin: Skin, deep = 0.014, tall = 0.03): void {
  const square = (p: Vector3, a: number) => {
    const s = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), 0.8);
    p.x *= s;
    p.z *= s;
  };
  lathe(sink, [[1, -tall], [1.03, -0.005], [1, 0], [0.93, 0.003], [0.86, 0], [0.84, -deep], [0, -deep]], M.clone().scale(new Vector3(x, 1, z)), skin, { cols: 12, warp: square });
}

/** The frame of a holster round a pistol kept at `M`: x across it the way the pistol's +Y goes (forward, on a hip), y up out of the mouth, z outward; the origin is the pistol's. */
export const holsterFrame = (M: Matrix4): Matrix4 => M.clone().multiply(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0)));

/**
 * A holster round the pistol (or blaster) kept at `M`: a pouch cut to the gun, straight along the slide and raked in
 * from under the trigger guard to the muzzle, with a welted mouth that is open whether the gun is in it or not.
 * `long` is how far down from the gun's grip it reaches, `thick` its half thickness.
 */
export function holster(sink: Sink, M: Matrix4, skin: Skin, long = 0.16, thick = 0.018): void {
  const H = holsterFrame(M);
  pocket(sink, H, [0.0475, -(long + 0.027) / 2, 0], [0.0385, (long - 0.027) / 2, thick], skin, { taper: 0.143, lean: -0.143, k: 0.86, rows: 8, cols: 12 });
  mouth(sink, H.clone().multiply(new Matrix4().makeTranslation(0.042, -0.015, 0)), 0.0475, thick + 0.0015, skin);
}
