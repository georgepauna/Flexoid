import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, ClipName, PRESETS } from '../../src';
// One foot of a gait followed over the ground while the body is moved at the clip's own speed: where its ankle and its
// toes are in the world through a stride, what the step and the flight come to, and how far the foot slides while it is down.
//   npx tsx scripts/dev/stance.ts Run [preset] [rows=1 to print the stride]
const [name = 'Run', preset = '', rows = ''] = process.argv.slice(2);
const f = new Flexoid(preset ? PRESETS[preset] : undefined), clip = f.getClip(name as ClipName), K = f.rig.params.height / 1.75;
const speed = (clip.userData.speed as number) * K, T = clip.duration, N = 120;
f.play(name as ClipName, { fade: 0 });
const a = new Vector3(), t = new Vector3(), o = new Vector3(), down: [number, number][] = [];
let prev: Vector3 | null = null, slide = 0, worst = 0, downL = 0, downR = 0, both = 0, none = 0, hipLo = 9, hipHi = -9;
for (let i = 0; i <= N; i++) {
  const time = (i / N) * T;
  f.update(i ? T / N : 0);
  f.object.position.z = speed * time;
  f.object.updateMatrixWorld(true);
  f.bones.LeftFoot.getWorldPosition(a);
  f.bones.LeftToes.getWorldPosition(t);
  f.bones.RightToes.getWorldPosition(o);
  const hips = f.bones.Hips.getWorldPosition(new Vector3()).y;
  hipLo = Math.min(hipLo, hips), hipHi = Math.max(hipHi, hips);
  const L = t.y < 0.045 * K, R = o.y < 0.045 * K;
  if (i < N) (L && downL++, R && downR++, L && R && both++, !L && !R && none++);
  if (L && prev) { const v = Math.abs(t.z - prev.z) / (T / N); slide += v; worst = Math.max(worst, v); down.push([time, t.z]); }
  prev = L ? t.clone() : null;
  if (rows) console.log(time.toFixed(3), 'ankle z', (a.z - speed * time).toFixed(3), 'y', a.y.toFixed(3), 'toes z(world)', t.z.toFixed(3), 'y', t.y.toFixed(3), L ? 'down' : '', 'hips', hips.toFixed(3));
}
const step = (speed * T) / 2;
console.log(`${name} ${preset}: ${speed.toFixed(2)} m/s  stride ${T.toFixed(2)} s  step ${step.toFixed(2)} m  down ${((downL / N) * T).toFixed(3)} s  in the air per step ${(((none / N) * T) / 2).toFixed(3)} s (${((speed * (none / N) * T) / 2).toFixed(2)} m)  hips up and down ${((hipHi - hipLo) * 100).toFixed(1)} cm  toes slide while down: mean ${(slide / Math.max(1, down.length)).toFixed(2)} worst ${worst.toFixed(2)} m/s, ${down.length ? (down[down.length - 1][1] - down[0][1]).toFixed(3) : 0} m over the stance`);
