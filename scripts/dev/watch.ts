// Where a watching head looks: the angle between its nose and what it was given, over clips; how soon it is there, and how hard it moves.
import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { Flexoid, Locomotion } from '../../src';
import { Watcher } from '../../src/world/look';
const D = Math.PI / 180, clips = (process.argv[2] ?? 'Idle,Walk,Run,AimGun,HitHead,Lie').split(','), chest = +(process.argv[3] ?? 0);
for (const clip of clips) for (const [y, p] of [[60, 0], [-60, 0], [70, 0], [0, 30], [0, -30], [60, 30], [-60, -30], [100, 0], [150, 0]]) {
  const f = new Flexoid(JSON.parse(process.env.WHO ?? '{}'), { faceResolution: 64 }), w = new Watcher(f);
  try { f.play(clip as never, { fade: 0, loop: true } as never); } catch (e) { console.log(clip, 'no'); break; }
  w.chest = chest;
  const q = new Quaternion(), was = new Quaternion(), e = new Vector3(), n = new Vector3();
  let worst = 0, sum = 0, k = 0, there = -1, speed = 0, first = 0;
  for (let i = 0; i < 180; i++) {
    f.update(1 / 60);
    if (i === 30) {
      // from where the clip looks: straight ahead of the figure, or of the head of one that lies
      f.object.updateMatrixWorld(true);
      f.eyePoint(e);
      f.getBone('Head').getWorldQuaternion(q);
      const lies = Math.abs(n.set(0, 1, 0).applyQuaternion(q).y) < 0.5;
      n.set(Math.sin(y * D) * Math.cos(p * D), Math.sin(p * D), Math.cos(y * D) * Math.cos(p * D));
      if (lies) n.applyQuaternion(q);
      w.on = e.clone().addScaledVector(n, 3);
    }
    w.update(1 / 60);
    f.object.updateMatrixWorld(true);
    f.getBone('Head').getWorldQuaternion(q);
    if (i > 30) speed = Math.max(speed, (q.angleTo(was) / D) * 60);
    was.copy(q);
    if (!w.on) continue;
    f.eyePoint(e);
    const off = n.set(0, 0, 1).applyQuaternion(q).angleTo(e.sub(w.on).negate()) / D;
    if (i === 30) first = off;
    if (there < 0 && off < 0.1 * first + 3) there = i - 30;
    if (i > 60) (worst = Math.max(worst, off)), (sum += off), k++;
  }
  console.log(clip.padEnd(8), `${y}/${p}`.padEnd(8), `off ${(sum / k).toFixed(1)} (worst ${worst.toFixed(1)}), there after ${(there / 60).toFixed(2)} s, fastest ${speed.toFixed(0)}/s, head ${w.yaw.toFixed(0)}/${w.down.toFixed(0)} chest ${w.chestYaw.toFixed(0)}`);
}
