import '../src/node';
import { Matrix4, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { bones, Figure, make, type Pose } from '../native/test/flexoid';
import { Flexoid } from '../src';
import { FINGERS, PHALANGES } from '../src/core/bones';

// Things in hands, as a game with a renderer of its own is told of them (native/include/flexoid.h, and here what it is in
// TypeScript): where each hand has what it holds.

const DT = 1 / 60;
let kept: Uint8Array, plain: Flexoid;
beforeAll(() => { kept = make('{}', { levels: [3], clips: ['Idle', 'Attack'] }).kept, plain = new Flexoid({}); }, 60000);

/** Three rows of four as a matrix. */
const matrix = (a: ArrayLike<number>, o = 0): Matrix4 => new Matrix4().fromArray([0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((r) => a[o + r * 4 + c]).concat(c === 3 ? 1 : 0)));
const grip = (p: Pose, hand: 'L' | 'R'): Matrix4 => matrix(p.grips, hand === 'L' ? 0 : 12);
/** The joints of a finger as a hand has it, seen from a handle: from the knuckle to the last joint, and on to the tip. */
function finger(p: Pose, hand: 'L' | 'R', name: string): Vector3[] {
  const names = bones(), from = grip(p, hand).invert(), side = hand === 'L' ? 'Left' : 'Right', K = plain.rig.K;
  const rest = PHALANGES.map((x) => plain.rig.joints[`${side}${name}${x}` as 'LeftIndexDistal'].clone().multiplyScalar(K));
  rest.push(rest[2].clone().multiplyScalar(1.6).addScaledVector(rest[1], -0.6));
  return rest.map((v, i) => v.applyMatrix4(matrix(p.bones, names.indexOf(`${side}${name}${PHALANGES[Math.min(i, 2)]}`) * 12)).applyMatrix4(from));
}
/** The angle the bones of a finger go round the handle, a line along +Y through the origin, degrees. */
function round(joints: Vector3[]): number {
  let turn = 0;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 10; k++) {
    const a = joints[i].clone().lerp(joints[i + 1], k / 10), b = joints[i].clone().lerp(joints[i + 1], (k + 1) / 10);
    turn += Math.atan2(a.z * b.x - a.x * b.z, a.x * b.x + a.z * b.z);
  }
  return Math.abs(turn) * (180 / Math.PI);
}

describe('the grip of a hand', () => {
  it('has a rod inside the closed fingers at every moment of a blow', () => {
    const f = new Figure(kept, 5), hand = bones().indexOf('RightHand') * 12;
    f.grasp('R', [0.03, 0.03]);
    // where the rod is in the hand, at the little finger, in the middle of the fist and at the forefinger
    const rod = (p: Pose): Vector3[] => [-0.04, 0, 0.04].map((y) => new Vector3(0, y, 0).applyMatrix4(grip(p, 'R')).applyMatrix4(matrix(p.bones, hand).invert()));
    const still = rod(f.pose()), end = f.play('Attack', { fade: 0 });
    for (let t = 0; t < end; t += DT) {
      f.update(DT);
      const p = f.pose(), at = t.toFixed(2);
      for (const x of FINGERS) if (x !== 'Thumb') expect(round(finger(p, 'R', x)), `${x} round it at ${at}`).toBeGreaterThan(100);
      rod(p).forEach((v, i) => expect(v.distanceTo(still[i]), `${i} at ${at}`).toBeLessThan(0.0101));
    }
  });
  it('is where a thing of the outfit is, once a hand has that', () => {
    const f = new Figure(make('{"parts":{"hip":"scabbard"}}', { levels: [3] }).kept, 1), at = (): Pose['things'][0] => f.pose().things.find((t) => t.id === 'hipL')!;
    f.play('Idle'), f.update(DT);
    expect([...f.pose().grips.slice(12)]).not.toEqual([...at().at]);
    f.take('hipL'), f.update(DT);
    expect([...f.pose().grips.slice(12)]).toEqual([...at().at]);
    const worn = at().at.slice();
    f.grasp('R'), f.update(DT);
    expect([...at().at]).not.toEqual([...worn]);
  });
  it('closes an open hand on what a game has for it, against the palm, and opens it again', () => {
    const f = new Figure(kept, 1), still = new Figure(kept, 1);
    const both = (): [Pose, Pose] => [f, still].map((x) => (x.play('Idle', { fade: 0 }), x.stop(), x.update(DT), x.pose())) as [Pose, Pose];
    f.grasp('L', [0.06, 0.03]);
    let [a, b] = both();
    const by = new Matrix4().copy(grip(b, 'L')).invert().multiply(grip(a, 'L'));
    // (3 cm further off its middle, which is to the thing's own right in a left hand)
    expect(new Vector3().setFromMatrixPosition(by).x).toBeLessThan(-0.012);
    expect(round(finger(a, 'L', 'Middle'))).toBeGreaterThan(round(finger(b, 'L', 'Middle')) + 60);
    f.open('L'), [a, b] = both();
    expect([...a.grips]).toEqual([...b.grips]);
    expect([...a.bones]).toEqual([...b.bones]);
    expect(() => f.grasp('R', [0, 0.03])).toThrow('thicker than nothing');
  });
});
