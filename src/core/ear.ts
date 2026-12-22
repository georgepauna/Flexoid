import { Vector3 } from 'three';
import { DEG } from './math';
import type { Dims } from './rig';
import type { Tube } from './tube';

/** Height of the head the ear's own measures are drawn for (chin to crown, metres, at `U` = 1). */
export const HH = 0.229;
const _p = new Vector3(), _n = new Vector3();

/** Where an ear sits on a head and which way it grows: `U` the scale of the head, `es` that of the ear on it. */
export interface EarFrame {
  O: Vector3;
  up: Vector3;
  out: Vector3;
  back: Vector3;
  es: number;
  U: number;
}

export function earOn(head: Tube, d: Dims, earSize: number, sgn: number): EarFrame {
  const U = d.hh / HH;
  const es = earSize * U;
  // The ear grows out of the side of the head just in front of where the head is widest. Its front edge lies on the
  // skull, as upright as the skull is there; from it the ear stands off the head by a good twenty degrees, so that its
  // face looks out and a little forward (from the front quarter an ear is seen, not its edge), and it leans back at the top.
  const f0 = 0.4, zAt = 0.006 * U;
  const onSkull = (f: number, o: Vector3) => {
    const t = head.tOf(d.chinY + f * d.hh);
    let prev = 1e9;
    for (let deg = 40; deg >= -40; deg -= 2) {
      head.surf(t, (sgn > 0 ? deg : 180 - deg) * DEG, _p, _n);
      const z = _p.z - d.headZ;
      if (z <= zAt) {
        const k = prev > 1e8 ? 0 : (zAt - z) / (prev - z);
        head.surf(t, (sgn > 0 ? deg + 2 * k : 180 - deg - 2 * k) * DEG, _p, _n);
        break;
      }
      prev = z;
    }
    return o.copy(_p);
  };
  const O = onSkull(f0, new Vector3());
  const lean = onSkull(f0 + 0.08, new Vector3()).sub(onSkull(f0 - 0.08, new Vector3())).normalize();
  const offA = 18 * DEG, tiltA = 14 * DEG;
  const back = new Vector3(sgn * Math.sin(offA), 0, -Math.cos(offA));
  const eUp = lean.clone().multiplyScalar(Math.cos(tiltA)).addScaledVector(back, Math.sin(tiltA)).normalize();
  const eOut = new Vector3().crossVectors(eUp, back).normalize();
  if (eOut.x * sgn < 0) eOut.negate();
  const eBack = new Vector3().crossVectors(eOut, eUp).normalize();
  if (eBack.z > 0) eBack.negate();
  O.addScaledVector(eBack, 0.0098 * es).addScaledVector(eOut, 0.002 * es);
  return { O, up: eUp, out: eOut, back: eBack, es, U };
}
/** The lobe of an ear in the ear's own outline (`earFrame`): the middle of its pad along `back` and `up`, and how far out its front and its back are there. */
export const LOBE = { back: 0.0017, up: -0.0219, front: 0.0018, behind: -0.0075, foot: -0.0285 };
/** Where an earlobe is pierced. */
export const pierced = (f: EarFrame): Vector3 => f.O.clone().addScaledVector(f.back, LOBE.back * f.es).addScaledVector(f.up, LOBE.up * f.es).addScaledVector(f.out, ((LOBE.front + LOBE.behind) / 2) * f.es);
