import { Vector3 } from 'three';
import { clamp, hyp } from './math';
import { makeRing, Ring, Tube } from './tube';

// The body as one solid: each tube a field that is negative inside it and grows with the distance outside, and two
// tubes run together into one form with a hollow where they meet. A surface is then wherever the field is nought.

/** The lesser of two fields, rounded where they are within `k` of each other: two solids as one, with a fillet `k` wide between them. */
export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** How far outside a ring a point of its plane is, along the line from the ring's middle (negative inside): `du`, `dv` from the middle along the ring's axes. */
function off(r: Ring, du: number, dv: number): number {
  const q = hyp(du, dv);
  const ru = du >= 0 ? r.r[0] : r.r[1], rv = dv >= 0 ? r.r[2] : r.r[3];
  if (ru < 1e-6 || rv < 1e-6) return q;
  if (q < 1e-9) return -Math.min(ru, rv);
  const e = dv >= 0 ? r.e : r.eb, x = Math.abs(du) / ru, y = Math.abs(dv) / rv;
  // (on an axis the powers undo each other)
  if (x === 0 || y === 0) return q * (1 - 1 / (x + y));
  return q * (1 - 1 / (e === 2 ? hyp(x, y) : Math.pow(Math.pow(x, e) + Math.pow(y, e), 1 / e)));
}

/** A tube as a solid: how far outside its rings a point is (`off`), and past an end that closes in a point, how far from that point. */
export function solid(tube: Tube): (p: Vector3) => number {
  const ring = makeRing(), a = tube.axis, u = tube.u, v = tube.v;
  const c0 = tube.ring(0, makeRing()).c.clone(), c1 = tube.ring(1, makeRing()).c.clone();
  return (p) => {
    const s = tube.s0 + (p.x - c0.x) * a.x + (p.y - c0.y) * a.y + (p.z - c0.z) * a.z;
    if (s <= tube.s0) return p.distanceTo(c0);
    if (s >= tube.s1) return p.distanceTo(c1);
    const c = tube.ring((s - tube.s0) / tube.length, ring).c;
    const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z;
    return off(ring, x * u.x + y * u.y + z * u.z, x * v.x + y * v.y + z * v.z);
  };
}

const _q = new Vector3();
/**
 * How far along a ray from inside a solid its surface is: the last place it is left, coming in from `far`. `f` is
 * about how far outside a point is, so the way in is taken in steps of that, and the crossing is then where a
 * straight line through the two values on either side of it says (two or three goes: the field is all but straight
 * there; a side that stays put counts half each time, so a field with a bend in it is still closed in on).
 */
export function leave(f: (p: Vector3) => number, o: Vector3, d: Vector3, far: number): number {
  let out = far, r = far, vo = 0, vr = 0;
  for (let i = 0; i < 48 && vr >= 0; i++) {
    const v = f(_q.copy(o).addScaledVector(d, r));
    if (v < 0) vr = v;
    else {
      (out = r), (vo = v);
      r -= Math.max(0.9 * v, 2e-4);
      if (r <= 0) return 0;
    }
  }
  if (vr >= 0 || out === r) return r;
  for (let i = 0, side = 0; i < 14; i++) {
    const m = (r * vo - out * vr) / (vo - vr), v = f(_q.copy(o).addScaledVector(d, m));
    if (Math.abs(v) < 2e-6 || out - r < 4e-6) return m;
    if (v < 0) {
      if (side < 0) vo /= 2;
      (r = m), (vr = v), (side = -1);
    } else {
      if (side > 0) vr /= 2;
      (out = m), (vo = v), (side = 1);
    }
  }
  return (r * vo - out * vr) / (vo - vr);
}

const _g = new Vector3(), _e = new Vector3();
/** Put a point that is near a solid's surface on it: down the slope of the field, a few millimetres at most, in `steps` goes. */
export function onto(f: (p: Vector3) => number, p: Vector3, steps = 2): Vector3 {
  const e = 4e-4;
  for (let k = 0; k < steps; k++) {
    const v = f(p);
    _g.set(
      f(_e.set(p.x + e, p.y, p.z)) - f(_e.set(p.x - e, p.y, p.z)),
      f(_e.set(p.x, p.y + e, p.z)) - f(_e.set(p.x, p.y - e, p.z)),
      f(_e.set(p.x, p.y, p.z + e)) - f(_e.set(p.x, p.y, p.z - e)),
    ).multiplyScalar(0.5 / e);
    const l2 = _g.lengthSq();
    if (l2 < 1e-10) break;
    const most = 0.004 / Math.sqrt(l2);
    p.addScaledVector(_g, -clamp(v / l2, -most, most));
  }
  return p;
}
