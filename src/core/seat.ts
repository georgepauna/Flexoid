import { Vector3 } from 'three';
import { lerp, smoothstep } from './math';
import { leave, smin, solid } from './solid';
import { makeRing, Tube } from './tube';

/**
 * The curves where the trunk runs into a thigh, for tuning: how wide the hollow is that the two meet in (metres).
 * Under the seat it is a fold; in the groin and at the side of the hip a wide sweep, and wider still in the middle
 * of the front, where the two groins run together over the wedge the trunk ends in (`pubis`).
 */
export const HOLLOW = { fold: 0.008, groin: 0.022, pubis: 0.045, flank: 0.034 };

/** The trunk and the left thigh, each as a solid, and how wide the hollow between them is at a point. */
export interface Hips {
  T: (q: Vector3) => number;
  L: (q: Vector3) => number;
  wide: (q: Vector3) => number;
}

/** The hips as one form: the trunk and a thigh run together, with a hollow where they meet that is a fold behind and a sweep in front and at the side. */
export function hipsSolid(torso: Tube, leg: Tube): Hips {
  const half = torso.ring(torso.m('hips'), makeRing()).r[0];
  return {
    T: solid(torso),
    L: solid(leg),
    wide(q) {
      const x = Math.abs(q.x), k = lerp(HOLLOW.fold, HOLLOW.groin, smoothstep(-0.05, 0.03, q.z));
      return lerp(lerp(k, HOLLOW.pubis, smoothstep(0.01, 0.045, q.z) * (1 - smoothstep(0.035, 0.075, x))), HOLLOW.flank, smoothstep(0.55, 0.9, x / half));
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

/**
 * What lies over the torso's own surface at the hips, for whatever is worn there: the trunk and the thighs as one
 * form, as the skin has them (`hipsSolid`). A seat drawn on the torso then lies on the hips as they are, out over
 * the top of each thigh and round under the buttocks, and is not a bag that the legs come out of; where the thigh
 * has taken over and the hollow between has run out it goes under, so a trouser leg drawn on the leg crosses it
 * with nothing open between. Worked out once, on first use: how far out the form is from the middle of the torso's
 * rings, by height and direction. The right side is the left's mirror image.
 */
export function seatRelief(torso: Tube, leg: Tube): (p: Vector3) => void {
  const NY = 48, NA = 64;
  // (from where the torso ends between the legs to a little over the heads of the thighs, where the trunk is nothing else)
  const y0 = torso.sOf(0), y1 = leg.ring(0, makeRing()).c.y + 0.01;
  // (how far out, and where the middle of the torso's rings is at each height: they stand forward of its axis low down)
  let table: Float32Array | null = null;
  const mid = new Float32Array(NY + 1);
  const build = (): Float32Array => {
    const { T, L, wide } = hipsSolid(torso, leg);
    const f = (q: Vector3) => smin(T(q), L(q), Math.max(SEAT.join, wide(q)));
    const o = new Vector3(), d = new Vector3(), q = new Vector3(), ring = makeRing();
    const t = new Float32Array((NY + 1) * (NA + 1));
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
    return t;
  };
  return (p) => {
    if (p.y <= y0 || p.y >= y1) return;
    table ??= build();
    const u = ((p.y - y0) / (y1 - y0)) * NY, i = Math.min(NY - 1, Math.floor(u)), fu = u - i;
    const z0 = lerp(mid[i], mid[i + 1], fu), dz = p.z - z0, r = Math.hypot(p.x, dz);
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
