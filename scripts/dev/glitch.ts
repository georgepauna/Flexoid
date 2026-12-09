import '../../src/node';
import { Vector3 } from 'three';
import { BoneName, ClipName, Flexoid, Locomotion, Planter } from '../../src';
// Where a clip or a gait jerks: the hardest changes of speed of each bone, in g, and when (for a loop, over three rounds, seam included):
//   npx tsx scripts/dev/glitch.ts Walk            the clip by itself
//   npx tsx scripts/dev/glitch.ts go 1.28         through Locomotion at a speed (m/s); `go+feet` with the Planter as well
const [what = 'Walk', arg = '1.28'] = process.argv.slice(2);
const BONES: BoneName[] = ['Hips', 'Chest', 'Head', 'LeftHand', 'RightHand', 'LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot', 'LeftToes', 'RightToes'];
const f = new Flexoid(), dt = 1 / 120;
const go = what.startsWith('go') ? new Locomotion(f) : null, feet = what === 'go+feet' ? new Planter(f) : null;
if (!go) f.play(what as ClipName, { fade: 0 });
const dur = go ? 1.1 : f.getClip(what as ClipName).duration, time = go ? 6 : dur * 3;
const p = BONES.map(() => [new Vector3(), new Vector3(), new Vector3()]), at = new Vector3(), v0 = new Vector3(), v1 = new Vector3();
const worst = BONES.map(() => [] as [number, number][]);
let z = 0, n = 0;
for (let t = 0; t < time; t += dt, n++) {
  if (go) z += go.update(dt, +arg) * dt;
  f.update(dt);
  f.object.position.z = z;
  f.object.updateMatrixWorld(true);
  feet?.update(dt);
  f.object.updateMatrixWorld(true);
  BONES.forEach((bone, i) => {
    f.bones[bone].getWorldPosition(at);
    // in the body's own frame: the steady travel is not a jerk
    at.z -= z;
    const [a, b, c] = p[i];
    a.copy(b), b.copy(c), c.copy(at);
    if (n < 3 || (go && t < 1.5)) return;
    v0.copy(b).sub(a), v1.copy(c).sub(b);
    worst[i].push([v1.sub(v0).length() / dt / dt / 9.81, t]);
  });
}
console.log(`${what} ${go ? arg + ' m/s' : dur.toFixed(2) + ' s'}  (change of speed in g; the median, then the hardest moments)`);
BONES.forEach((bone, i) => {
  const all = worst[i].map(([g]) => g).sort((a, b) => a - b), med = all[all.length >> 1];
  // the peaks, a tenth of a second apart at least
  const peaks: [number, number][] = [];
  for (const w of [...worst[i]].sort((a, b) => b[0] - a[0])) if (peaks.length < 6 && !peaks.some(([, t]) => Math.abs(t - w[1]) < 0.1)) peaks.push(w);
  console.log(bone.padEnd(14), med.toFixed(1).padStart(5), ' ', peaks.map(([g, t]) => `${g.toFixed(0)} @${(go ? t : t % dur).toFixed(2)}`).join('  '));
});
