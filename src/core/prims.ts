import { BoxGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { Skin } from './bones';
import { addGeometry, addGrid, Sink } from './builder';
import { TAU } from './math';

const _e = new Euler();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();

export type V3 = [number, number, number];

/** Compose a transform: position, XYZ euler rotation (radians), scale. */
export function xf(p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1): Matrix4 {
  _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ'));
  if (typeof s === 'number') _s.set(s, s, s);
  else _s.set(s[0], s[1], s[2]);
  return new Matrix4().compose(_p.set(p[0], p[1], p[2]), _q, _s);
}

/** Transform whose +Z axis points along `dir` (and +Y stays as upright as possible). */
export function facing(pos: Vector3, dir: Vector3, s: V3 | number = 1, roll = 0): Matrix4 {
  const z = dir.clone().normalize();
  const x = new Vector3().crossVectors(new Vector3(0, 1, 0), z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  const y = new Vector3().crossVectors(z, x);
  const m = new Matrix4().makeBasis(x, y, z);
  if (roll) m.multiply(new Matrix4().makeRotationZ(roll));
  const sc = typeof s === 'number' ? [s, s, s] : s;
  m.scale(new Vector3(sc[0], sc[1], sc[2]));
  m.setPosition(pos);
  return m;
}

export interface BallOpts {
  rows?: number;
  cols?: number;
  /** Deform the unit sphere before the transform is applied. */
  warp?: (p: Vector3) => void;
}

/** Unit sphere under a transform: smooth, seamless, no pinched poles. */
export function ball(sink: Sink, m: Matrix4, skinAt: Skin | ((p: Vector3) => Skin), o: BallOpts = {}): void {
  const rows = o.rows ?? 8;
  const cols = o.cols ?? 12;
  const P = new Float32Array((rows + 1) * cols * 3);
  const H = new Float32Array((rows + 1) * cols * 3);
  const skins: Skin[] = [];
  const c = new Vector3().setFromMatrixPosition(m);
  for (let i = 0; i <= rows; i++) {
    const a = (i / rows) * Math.PI;
    for (let j = 0; j < cols; j++) {
      const b = (j / cols) * TAU;
      _p.set(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
      if (o.warp) o.warp(_p);
      _p.applyMatrix4(m);
      const k = (i * cols + j) * 3;
      P[k] = _p.x; P[k + 1] = _p.y; P[k + 2] = _p.z;
      H[k] = _p.x - c.x; H[k + 1] = _p.y - c.y; H[k + 2] = _p.z - c.z;
      skins.push(typeof skinAt === 'function' ? skinAt(_p).slice() : skinAt);
    }
  }
  addGrid(sink, rows + 1, cols, P, (i, j) => skins[i * cols + j], { closed: true, hint: H });
}

export interface LatheOpts {
  cols?: number;
  /** Partial revolution [start, end] in radians. */
  arc?: [number, number];
  warp?: (p: Vector3, a: number, i: number) => void;
  flip?: boolean;
}

/**
 * Revolve a profile of [radius, height] points around +Y, then transform.
 * A non-uniform scale in the matrix gives elliptical hats that fit the head.
 */
export function lathe(sink: Sink, profile: [number, number][], m: Matrix4, skinAt: Skin | ((p: Vector3) => Skin), o: LatheOpts = {}): void {
  const cols = o.cols ?? 20;
  const closed = !o.arc;
  const a0 = o.arc ? o.arc[0] : 0;
  const a1 = o.arc ? o.arc[1] : TAU;
  const nc = closed ? cols : cols + 1;
  const rows = profile.length;
  const P = new Float32Array(rows * nc * 3);
  const H = new Float32Array(rows * nc * 3);
  const skins: Skin[] = [];
  const hint = new Vector3();
  for (let i = 0; i < rows; i++) {
    const [r, y] = profile[i];
    // outward hint from the profile direction (rotate the profile tangent by 90°)
    const pa = profile[Math.max(0, i - 1)];
    const pb = profile[Math.min(rows - 1, i + 1)];
    const tr = pb[0] - pa[0];
    const ty = pb[1] - pa[1];
    for (let j = 0; j < nc; j++) {
      const a = a0 + ((a1 - a0) * j) / cols;
      _p.set(Math.cos(a) * r, y, Math.sin(a) * r);
      if (o.warp) o.warp(_p, a, i);
      _p.applyMatrix4(m);
      const k = (i * nc + j) * 3;
      P[k] = _p.x; P[k + 1] = _p.y; P[k + 2] = _p.z;
      hint.set(Math.cos(a) * ty, -tr, Math.sin(a) * ty).transformDirection(m);
      H[k] = hint.x; H[k + 1] = hint.y; H[k + 2] = hint.z;
      skins.push(typeof skinAt === 'function' ? skinAt(_p).slice() : skinAt);
    }
  }
  addGrid(sink, rows, nc, P, (i, j) => skins[i * nc + j], { closed, hint: H, flip: o.flip });
}

/** Box with flat faces; size is the full extent. */
export function box(sink: Sink, m: Matrix4, size: V3, skinAt: Skin | ((p: Vector3) => Skin)): void {
  addGeometry(sink, new BoxGeometry(size[0], size[1], size[2]), m, skinAt);
}

/** Cylinder / cone along +Y, centred. */
export function cyl(sink: Sink, m: Matrix4, rTop: number, rBottom: number, h: number, skinAt: Skin | ((p: Vector3) => Skin), segs = 12): void {
  addGeometry(sink, new CylinderGeometry(rTop, rBottom, h, segs, 1), m, skinAt);
}

/** A free-form sheet: rows×cols points from a function (capes, brims, flaps). */
export function sheet(
  sink: Sink,
  rows: number,
  cols: number,
  fn: (u: number, v: number, out: Vector3) => void,
  skinAt: (p: Vector3, u: number, v: number) => Skin,
  hintDir: Vector3 | ((p: Vector3) => Vector3),
  closed = false,
): void {
  const nc = closed ? cols : cols + 1;
  const P = new Float32Array((rows + 1) * nc * 3);
  const H = new Float32Array((rows + 1) * nc * 3);
  const skins: Skin[] = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < nc; j++) {
      const u = j / cols;
      const v = i / rows;
      fn(u, v, _p);
      const k = (i * nc + j) * 3;
      P[k] = _p.x; P[k + 1] = _p.y; P[k + 2] = _p.z;
      const h = typeof hintDir === 'function' ? hintDir(_p) : hintDir;
      H[k] = h.x; H[k + 1] = h.y; H[k + 2] = h.z;
      skins.push(skinAt(_p, u, v).slice());
    }
  }
  addGrid(sink, rows + 1, nc, P, (i, j) => skins[i * nc + j], { closed, hint: H });
}
