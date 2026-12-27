import '../../src/node';
// the two of a help: how far apart their hands are while they have each other, and how near the helper's other hand is to a body
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, HELP_UP } from '../../src';
for (const [take, how, hand] of [['HelpUpTake', 'back', 'L'], ['HelpUpTakeFront', 'front', 'R'], ['HelpUpTakeSide', 'side', 'R']] as const) for (const [ha, hb] of [[1.75, 1.75], [1.55, 1.95], [1.95, 1.55]]) for (const mirror of ha === hb ? [false, true] : [false]) {
  const a = new Flexoid({ body: { height: ha } } as any, { faceResolution: 64 }), b = new Flexoid({ body: { height: hb } } as any, { faceResolution: 64 }), P = new Vector3(), Q = new Vector3(), at = HELP_UP[how], m = mirror ? -1 : 1;
  a.object.position.set(m * at.left, 0, at.ahead); a.object.rotation.y = (m * at.yaw * Math.PI) / 180;
  a.play('HelpUpGive', { fade: 0, mirror } as any), b.play(take, { fade: 0, mirror } as any);
  let worst = 0, when = 0; const o = (h: string) => (mirror ? (h === 'L' ? 'R' : 'L') : h) as 'L' | 'R';
  for (let t = 0; t < 4.3; t += 1 / 30) { a.update(1 / 30), b.update(1 / 30); a.object.updateMatrixWorld(true), b.object.updateMatrixWorld(true);
    const d = a.grips[o('L')].getWorldPosition(P).distanceTo(b.grips[o(hand)].getWorldPosition(Q)) * 100; if (process.env.SHOW && ha === hb && !mirror && t > 2.55 && t < 3.9) { const k = [a.grips.L.getWorldPosition(P).toArray(), b.grips[hand].getWorldPosition(Q).toArray(), b.bones[hand === 'L' ? 'LeftUpperArm' : 'RightUpperArm'].getWorldPosition(new Vector3()).toArray(), a.bones.LeftUpperArm.getWorldPosition(new Vector3()).toArray()]; console.log(t.toFixed(2), d.toFixed(0), k.map((v) => v.map((n) => (n * 100).toFixed(0)).join(',')).join('  |  ')); }
    if (t > 2.6 && t < 3.8 && d > worst) (worst = d), (when = t); }
  console.log(take, ha, hb, mirror ? 'mirrored' : '', worst.toFixed(1), 'cm at', when.toFixed(2));
}
