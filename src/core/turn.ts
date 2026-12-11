import { Quaternion, Vector3 } from 'three';
import { smoothstep } from './math';

const _d = new Vector3(), _t = new Quaternion();

/**
 * An upper arm's rotation in two: where it points (`swing`, which has no turn about the arm's own length) and half of
 * its turn about that length (`half`), so that `swing · half · half` is the rotation. The skin of the shoulder goes
 * with the first and the turn comes on along the upper arm (`TURN_BONES`).
 *
 * A turn is only known to a whole turn: this takes the one nearest to what an arm does where it points, the palm to
 * the front of an arm overhead (a quarter turn outwards against the T-pose) and to the back of one behind the body,
 * so the place where the two halves jump apart is where no shoulder goes. `right`: a right arm's bone.
 */
export function armTurn(upper: Quaternion, right: boolean, swing: Quaternion, half: Quaternion): void {
  if (Math.hypot(upper.x, upper.w) < 1e-6) return void (swing.copy(upper), half.identity()); // straight through the chest
  // as a left arm: x out to the side, y up, z ahead (the turn about x reads the same on both sides)
  _d.set(right ? -1 : 1, 0, 0).applyQuaternion(upper);
  const behind = smoothstep(0.3, 0.9, -_d.z), from = (Math.PI / 2) * (behind - smoothstep(0, 0.8, _d.y) * (1 - behind));
  let turn = 2 * Math.atan2(upper.x, upper.w) - from;
  turn = from + turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
  half.set(Math.sin(turn / 4), 0, 0, Math.cos(turn / 4));
  swing.copy(upper).multiply(_t.set(-Math.sin(turn / 2), 0, 0, Math.cos(turn / 2)));
}
