import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, GAIT, Locomotion, Planter, PRESETS, stairsGround, stairsSlope, type Stairs } from '../../src';
const s: Stairs = { kind: 'stairs', origin: new Vector3(0, 0, 1.5), dir: new Vector3(0, 0, 1), rise: 0.17, run: 0.3, count: 8, width: 1.4 }, top = s.rise * s.count, end = s.origin.z + s.run * s.count;
const ground = (x: number, z: number) => (z >= end ? top : Math.max(0, stairsGround(s, x, z)));
const f = new Flexoid(PRESETS.Scrapper), go = new Locomotion(f), feet = new Planter(f, { ground }), K = f.rig.K, root = f.object.position.set(0, top, end + 0.9), p = new Vector3();
f.object.rotation.y = Math.PI; feet.stairs = s; go.stride = (2 * s.run) / (go.speedOf('Walk') * GAIT.Walk.time);
for (let i = 0; i < 140; i++) {
  root.z -= go.update(1 / 60, go.speedOf('Walk') * go.stride) / 60;
  root.y = root.z < s.origin.z - 0.15 ? 0 : root.z > end + 0.15 ? top : stairsSlope(s, 0, root.z);
  f.update(1 / 60); feet.update(1 / 60); f.object.updateMatrixWorld(true);
  if (i < 96 || i > 126) continue;
  const c = (q: number) => (q * 100).toFixed(1).padStart(6);
  console.log(i, ...(feet as any).feet.map((o: any) => { const t = o.toes.getWorldPosition(p); return `${o.down ? o.pivot.padEnd(4) : '-   '} ball ${c(t.y - ground(t.x, t.z) - f.rig.joints.LeftToes.y * K)} heel ${c(o.heelAt.y - ground(o.heelAt.x, o.heelAt.z))} lift ${c(o.lift)} z ${c((end - t.z))}${c(end - o.heelAt.z)} off ${c(o.off.z)} push ${o.push.toFixed(2)} |`; }), 'even', c((feet as any).even), 'sink', c(feet.sink), 'at', c(end - root.z));
}
