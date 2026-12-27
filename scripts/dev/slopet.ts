import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, Planter } from '../../src';
const T20 = Math.tan((20 * Math.PI) / 180), [clip = 'Walk', land = 'up', from = '180', n = '40'] = process.argv.slice(2);
const ground = { up: (_x: number, z: number) => z * T20, down: (_x: number, z: number) => -z * T20, across: (x: number) => x * T20 }[land] as (x: number, z: number) => number;
const f = new Flexoid({}, { faceResolution: 64 }); f.play(clip as never, { fade: 0 });
const feet = new Planter(f, { ground } as never), K = f.rig.K, v = CLIP_INFO[clip as 'Walk'].speed ?? 0, p = new Vector3(), j = f.rig.joints.LeftToes.y * K, c20 = Math.cos((20 * Math.PI) / 180);
for (let i = 0; i < +from + +n; i++) {
  f.object.position.z += v / 60; f.object.position.y = ground(0, f.object.position.z);
  f.update(1 / 60); f.object.updateMatrixWorld(true);
  const clipAt = (['Left', 'Right'] as const).map((s) => [f.getBone(`${s}Foot`).getWorldPosition(p).y - f.object.position.y, f.getBone(`${s}Toes`).getWorldPosition(p).y - f.object.position.y]);
  feet.update(1 / 60); f.object.updateMatrixWorld(true);
  if (i < +from) continue;
  const cm = (x: number) => (x * 100).toFixed(1).padStart(5);
  console.log(String(i), ...(feet as any).feet.map((o: any, k: number) => { f.getBone(k ? 'RightToes' : 'LeftToes').getWorldPosition(p); return `${o.down ? o.pivot.padEnd(4) : '-   '} ball ${cm((p.y - ground(p.x, p.z)) * c20 - j)} heel ${cm((o.heelAt.y - ground(o.heelAt.x, o.heelAt.z)) * c20)} lift ${cm(o.lift)} tilt ${((2 * Math.acos(Math.min(1, Math.abs(o.tilt.w)))) * 57.3).toFixed(0).padStart(2)} clip ${cm(clipAt[k][0])}${cm(clipAt[k][1])} |`; }), 'sink', cm(feet.sink));
}
