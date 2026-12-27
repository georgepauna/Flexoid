import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { Flexoid } from '../../src';
import { Pointer } from '../../src/world/aim';
for (const clip of ['Cast', 'WandCast', 'Attack', 'GreatSlash', 'Shoot', 'Throw', 'Channel', 'Punch'] as const) for (const over of [null, 'Walk', 'Run'] as const) {
  const row: string[] = [];
  for (const ang of [null, [0, 0], [0, 35], [0, -50], [35, 20]] as const) {
    const f = new Flexoid({}, { faceResolution: 64 }), a = new Pointer(f);
    f.play(over ?? 'Idle', { fade: 0 }); for (let i = 0; i < 30; i++) f.update(1 / 60);
    if (ang) [a.yaw, a.pitch] = ang, (a.on = true);
    if (over) f.gesture(clip); else f.play(clip);
    let fast = 0, hand = 0, acc = 0, at = 0; const q = new Quaternion(), w = new Quaternion(), p = new Vector3(), v = new Vector3(), l = new Vector3(), lv = new Vector3();
    for (let i = 0; i < 150; i++) {
      f.update(1 / 60); a.update(1 / 60); f.object.updateMatrixWorld(true);
      f.getBone('RightUpperArm').getWorldQuaternion(q); f.getBone('RightHand').getWorldPosition(p);
      v.copy(p).sub(l).multiplyScalar(60);
      if (i > 0) fast = Math.max(fast, (q.angleTo(w) * 180 / Math.PI) * 60), hand = Math.max(hand, v.length());
      if (i > 1) { const c = v.distanceTo(lv) * 60; if (c > acc) (acc = c), (at = i); }
      w.copy(q); l.copy(p); lv.copy(v);
    }
    row.push(`${ang ? ang.join('/') : 'plain'}: ${fast.toFixed(0)}/s ${hand.toFixed(1)} m/s ${acc.toFixed(0)} m/s2 @${(at / 60).toFixed(2)}`);
  }
  console.log(clip.padEnd(11), (over ?? '-').padEnd(5), row.join(' | '));
}
