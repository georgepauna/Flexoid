import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, Locomotion } from '../../src';
const [speed, h] = process.argv.slice(2).map(Number), DEG = Math.PI / 180, DT = 1 / 120;
const f = new Flexoid({}, { faceResolution: 64 }), K = f.rig.K, go = new Locomotion(f, { top: 'sprint' }), p = new Vector3(), o = new Vector3();
go.heading = h;
let was: number[] = [];
for (let i = 0; i < 260; i++) {
  const v = go.update(DT, speed); f.update(DT);
  f.object.position.x += Math.sin(go.way * DEG) * v * DT; f.object.position.z += Math.cos(go.way * DEG) * v * DT;
  f.object.updateMatrixWorld(true);
  if (i < 170) continue;
  const row = ['LeftToes', 'LeftFoot'].map((n) => { f.bones[n as 'LeftToes'].getWorldPosition(p); return [p.x * Math.sin(h * DEG) + p.z * Math.cos(h * DEG), p.y - f.rig.joints[n as 'LeftToes'].y * K]; });
  console.log(i, 'u', (go as any).u.toFixed(3), 'toes y', (row[0][1] * 1000).toFixed(0), 'v', was.length ? ((row[0][0] - was[0]) / DT).toFixed(2) : '', '| heel y', (row[1][1] * 1000).toFixed(0), 'v', was.length ? ((row[1][0] - was[1]) / DT).toFixed(2) : '');
  was = [row[0][0], row[1][0]];
}
