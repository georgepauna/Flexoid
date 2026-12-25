import { Vector3 } from 'three';
import { lerp, smoothstep, hyp } from './math';
import { leave, smin, solid } from './solid';
import { makeRing, Tube } from './tube';

/**
 * The curves where the trunk runs into a thigh, for tuning: how wide the hollow is that the two meet in (metres).
 * `fold` is it under the inner half of a cheek, `cheek` further out.
 * Under the seat it is a fold; in the groin and at the side of the hip a wide sweep, and wider still in the middle
 * of the front, where the two groins run together over the wedge the trunk ends in (`pubis`).
 */
export const HOLLOW = { fold: 0.01, cheek: 0.03, groin: 0.022, pubis: 0.045, flank: 0.036 };

/**
 * The cheeks of a full seat, for tuning: what they are at the top of the Seat slider (reference metres, for hips of
 * the usual size). `at` is the middle of the left one: out from the middle of the body, over the hip joints, behind
 * the trunk's axis; `r` its half sizes the same three ways. `join` is how wide the hollow is that a cheek runs into
 * the trunk in, `mid` how far to either side of the middle the two round into each other, and `from` how much of
 * its size a cheek has where the slider is at 1: small enough to lie inside the trunk, so nothing starts with a jump.
 */
export const CHEEK = { at: [0.066, -0.028, 0.086], r: [0.07, 0.068, 0.07], join: 0.022, mid: 0.02, from: 0.67 };

/** A cheek as it is on one body: how full the seat is (0..1), and the left one's middle and half sizes (the right is its mirror image). */
export interface Cheeks {
  full: number;
  at: Vector3;
  r: Vector3;
}

/**
 * The cheeks of a seat that is `full` (0..1, over the top of the Seat slider): none where it is not. The trunk's rings
 * are one form right across, two cheeks only by their square corners, which is what a firm seat needs. A full one
 * is two rounds with a valley between them, fullest higher up, each with an underside of its own: a ball on each
 * side, which grows out of the trunk as the slider goes up. `wide` and `deep` are how much wider and deeper than
 * usual the hips are.
 */
export function makeCheeks(full: number, hipY: number, wide: number, deep: number): Cheeks | null {
  if (full <= 0) return null;
  const k = lerp(CHEEK.from, 1, full), [x, y, z] = CHEEK.at, [rx, ry, rz] = CHEEK.r;
  return { full, at: new Vector3(k * x * wide, hipY + y, -k * z * deep), r: new Vector3(k * rx * wide, k * ry, k * rz * deep) };
}

/** Both cheeks as a solid: how far outside the nearer one a point is, along the line from its middle. */
function cheekSolid({ at, r }: Cheeks): (q: Vector3) => number {
  const least = Math.min(r.x, r.y, r.z);
  return (q) => {
    const x = hyp(q.x, CHEEK.mid) - at.x, y = q.y - at.y, z = q.z - at.z, d = hyp(x, y, z);
    return d < 1e-9 ? -least : d * (1 - 1 / hyp(x / r.x, y / r.y, z / r.z));
  };
}

/** The trunk and the left thigh, each as a solid, and how wide the hollow between them is at a point. */
export interface Hips {
  T: (q: Vector3) => number;
  L: (q: Vector3) => number;
  wide: (q: Vector3) => number;
}

/**
 * The hips as one form: the trunk and a thigh run together, with a hollow where they meet that is a fold behind and
 * a sweep in front and at the side. A full seat's cheeks are part of the trunk.
 */
export function hipsSolid(torso: Tube, leg: Tube, cheeks: Cheeks | null): Hips {
  const half = torso.ring(torso.m('hips'), makeRing()).r[0];
  const trunk = solid(torso), ball = cheeks && cheekSolid(cheeks);
  return {
    T: ball ? (q) => smin(trunk(q), ball(q), CHEEK.join) : trunk,
    L: solid(leg),
    wide(q) {
      // (the fold under a cheek is of its inner half: further out the seat runs over into the thigh)
      const x = Math.abs(q.x), k = lerp(lerp(HOLLOW.fold, HOLLOW.cheek, smoothstep(0.3, 0.75, x / half)), HOLLOW.groin, smoothstep(-0.05, 0.03, q.z));
      return lerp(lerp(k, HOLLOW.pubis, smoothstep(0.01, 0.045, q.z) * (1 - smoothstep(0.035, 0.075, x))), HOLLOW.flank, smoothstep(0.55, 0.95, x / half));
    },
  };
}

/**
 * The hips as cloth lies on them, for tuning (metres): the least width of the hollow between trunk and thigh
 * (`join`: cloth spans a fold that skin goes into), how far a seat goes under a trouser leg once the thigh has
 * taken over from the trunk (`under`), and how far the hollow still stands off the thigh where it starts to and
 * where it has got there (`proud`: no further than the thinnest thing worn on a leg is thick, or skin shows).
 */
export const SEAT = { join: 0.03, under: 0.006, proud: [0.0025, 0.0005] };

/** How far out the hips are, by height and direction, and where the middle of the torso's rings is at each height: never written to once it is made. */
interface Seat {
  table: Float32Array;
  mid: Float32Array;
}
/** Those of the bodies that were asked for last, 13 KB each. */
const seats = new Map<string, Seat>(), SEATS = 32;

/**
 * What lies over the torso's own surface at the hips, for whatever is worn there: the trunk and the thighs as one
 * form, as the skin has them (`hipsSolid`). A seat drawn on the torso then lies on the hips as they are, out over
 * the top of each thigh and round under the buttocks, and is not a bag that the legs come out of; where the thigh
 * has taken over and the hollow between has run out it goes under, so a trouser leg drawn on the leg crosses it
 * with nothing open between. Worked out once, on first use: how far out the form is from the middle of the torso's
 * rings, by height and direction. The right side is the left's mirror image. `body` says which body this is: one of
 * the same has the same table, and it is nine tenths of what the skeleton of another figure of a person takes.
 */
export function seatRelief(torso: Tube, leg: Tube, cheeks: Cheeks | null, body: string): (p: Vector3) => void {
  const NY = 48, NA = 64;
  // (from where the torso ends between the legs to a little over the heads of the thighs, where the trunk is nothing else)
  const y0 = torso.sOf(0), y1 = leg.ring(0, makeRing()).c.y + 0.01;
  // (how far out, and where the middle of the torso's rings is at each height: they stand forward of its axis low down)
  let seat: Seat | null = null;
  const build = (): Seat => {
    const { T, L, wide } = hipsSolid(torso, leg, cheeks);
    const f = (q: Vector3) => smin(T(q), L(q), Math.max(SEAT.join, wide(q)));
    const o = new Vector3(), d = new Vector3(), q = new Vector3(), ring = makeRing();
    const t = new Float32Array((NY + 1) * (NA + 1)), mid = new Float32Array(NY + 1);
    for (let i = 0; i <= NY; i++) {
      const y = lerp(y0, y1, i / NY);
      o.set(0, y, (mid[i] = torso.ring(torso.tOf(y), ring).c.z));
      for (let j = 0; j <= NA; j++) {
        const az = -Math.PI / 2 + (Math.PI * j) / NA;
        const r = leave(f, o, d.set(Math.cos(az), 0, Math.sin(az)), 0.35);
        const a = T(q.copy(o).addScaledVector(d, r)), b = L(q);
        // (how far the hollow stands off the nearer of the two forms here: nothing, away from where they meet)
        const proud = Math.min(a, b) - smin(a, b, Math.max(SEAT.join, wide(q)));
        t[i * (NA + 1) + j] = Math.max(0, r - (a > b ? SEAT.under * (1 - smoothstep(SEAT.proud[1], SEAT.proud[0], proud)) : 0));
      }
    }
    return { table: t, mid };
  };
  return (p) => {
    if (p.y <= y0 || p.y >= y1) return;
    if (!seat) {
      seat = seats.get(body) ?? build();
      // (the one asked for longest ago goes first)
      seats.delete(body), seats.set(body, seat);
      if (seats.size > SEATS) seats.delete(seats.keys().next().value!);
    }
    const { table, mid } = seat;
    const u = ((p.y - y0) / (y1 - y0)) * NY, i = Math.min(NY - 1, Math.floor(u)), fu = u - i;
    const z0 = lerp(mid[i], mid[i + 1], fu), dz = p.z - z0, r = hyp(p.x, dz);
    if (r < 1e-6) return;
    const v = (Math.atan2(dz, Math.abs(p.x)) / Math.PI + 0.5) * NA, j = Math.min(NA - 1, Math.floor(v)), fv = v - j;
    const a = i * (NA + 1) + j, b = a + NA + 1;
    const out = lerp(lerp(table[a], table[a + 1], fv), lerp(table[b], table[b + 1], fv), fu);
    // (the torso's own at its end, where it closes between the legs, and at the top)
    const k = lerp(1, out / r, smoothstep(y0, y0 + 0.008, p.y) * (1 - smoothstep(y1 - 0.015, y1, p.y)));
    p.x *= k;
    p.z = z0 + dz * k;
  };
}
