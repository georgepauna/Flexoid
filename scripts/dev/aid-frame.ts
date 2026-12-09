import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { Flexoid } from '../../src/Flexoid';

// How each hand hangs in Idle, as its hand bone sees it: the way down, to the body and forward, the height of the grip
// point and the shoulder from it. What IDLE_HAND in src/parts/limbs.ts is filled in from (x times -1 for the right hand;
// drop = (shoulderY - gripY) / (arm + 0.084 * hand scale)).   npx tsx scripts/dev/aid-frame.ts
for (const who of [{}] as any[]) {
  const f = new Flexoid({ ...who, parts: { aid: 'cane' } });
  f.play('Idle');
  for (const t of [0.5]) {
    f.update(t);
    f.object.updateMatrixWorld(true);
    const K = (f as any).rig.K;
    for (const S of ['Right', 'Left']) {
      const hand = f.getBone(`${S}Hand` as any);
      const grip = f.object.getObjectByName(`${S}Grip`)!;
      const q = hand.getWorldQuaternion(new Quaternion()).invert();
      const g = grip.getWorldPosition(new Vector3());
      const sh = f.getBone(`${S}UpperArm` as any).getWorldPosition(new Vector3());
      const down = new Vector3(0, -1, 0).applyQuaternion(q);
      const toSh = sh.clone().sub(g).applyQuaternion(q).multiplyScalar(1 / K);
      const d = (f as any).rig.dims;
      console.log('  inward', new Vector3(S === 'Right' ? 1 : -1, 0, 0).applyQuaternion(q).toArray().map((v) => +v.toFixed(3)), 'fwd', new Vector3(0, 0, 1).applyQuaternion(q).toArray().map((v) => +v.toFixed(3)));
      console.log(JSON.stringify(who), S, 'down', down.toArray().map((v) => +v.toFixed(3)), 'gripY', +(g.y / K).toFixed(3), 'shoulderY', d.shoulderY.toFixed(3), 'arm', (Math.abs(d.wristX) - d.shX).toFixed(3), 'toShoulder', toSh.toArray().map((v) => +v.toFixed(3)), 'idx', f.getBone(`${S}IndexProximal` as any).quaternion.toArray().map((v) => +v.toFixed(2)));
    }
  }
}
