import '../../src/node';
// The two of a revival: how far apart their hands are while they have each other, and the needle from the chest, in centimetres.
import { Vector3 } from 'three';
import { Flexoid, REVIVE } from '../../src';
const [ha = 1.75, hb = 1.75] = process.argv.slice(2).map(Number);
const a = new Flexoid({ body: { height: ha } }), b = new Flexoid({ body: { height: hb } }), P = new Vector3(), Q = new Vector3();
a.object.position.set(REVIVE.left, 0, REVIVE.ahead);
a.object.rotation.y = (REVIVE.yaw * Math.PI) / 180;
a.play('ReviveGive', { fade: 0 }), b.play('ReviveTake', { fade: 0 });
for (let t = 0; t <= 4.9; t += 0.1) {
  a.update(t ? 0.1 : 0), b.update(t ? 0.1 : 0);
  a.object.updateMatrixWorld(true), b.object.updateMatrixWorld(true);
  const hands = a.grips.L.getWorldPosition(P).distanceTo(b.grips.L.getWorldPosition(Q)) * 100, c = b.bones.Chest.getWorldPosition(Q).clone(), r = a.grips.R.getWorldPosition(P);
  console.log(t.toFixed(1), 'hands', hands.toFixed(0), ' right hand', r.toArray().map((v) => v.toFixed(2)).join(' '), ' chest', c.toArray().map((v) => v.toFixed(2)).join(' '));
}
