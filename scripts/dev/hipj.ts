// how evenly the hips go up and down over a slope: the most the head's height changes its speed in a frame (m/s2), and its range about the slope
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, Planter } from '../../src';
const T20 = Math.tan((20 * Math.PI) / 180), p = new Vector3();
for (const [land, s] of [['flat', 0], ['up', T20], ['down', -T20]] as const) for (const clip of ['Walk', 'Run'] as const) {
  const f = new Flexoid({}, { faceResolution: 64 }); f.play(clip, { fade: 0 });
  const feet = new Planter(f, { ground: (_x: number, z: number) => z * s } as never), y: number[] = [];
  for (let i = 0; i < 200; i++) { f.object.position.z += CLIP_INFO[clip].speed! / 60; f.object.position.y = f.object.position.z * s; f.update(1 / 60); feet.update(1 / 60); f.object.updateMatrixWorld(true); if (i > 80) y.push(f.getBone('Hips').getWorldPosition(p).y - f.object.position.y); }
  let a = 0; for (let i = 1; i < y.length - 1; i++) a = Math.max(a, Math.abs(y[i + 1] - 2 * y[i] + y[i - 1]) * 3600);
  console.log(land, clip, `range ${((Math.max(...y) - Math.min(...y)) * 100).toFixed(1)} cm, most ${a.toFixed(0)} m/s2`);
}
