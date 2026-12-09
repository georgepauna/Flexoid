import '../../src/node';
import { Vector3 } from 'three';
import { ClipName, Flexoid, PRESETS } from '../../src';
// How near a leg is to straight through a clip (a leg at its full length snaps as it comes off it), and what the left foot's toes do:
//   npx tsx scripts/dev/reach.ts Walk [preset] [rows]
const [name = 'Walk', preset = '', n = '52'] = process.argv.slice(2);
const f = new Flexoid(preset ? PRESETS[preset] : undefined), clip = f.getClip(name as ClipName), T = clip.duration, N = +n;
const speed = ((clip.userData.speed as number) ?? 0) * (f.rig.params.height / 1.75);
f.play(name as ClipName, { fade: 0 });
const a = new Vector3(), b = new Vector3(), c = new Vector3();
const len = (side: 'Left' | 'Right') => {
  f.bones[`${side}UpperLeg`].getWorldPosition(a), f.bones[`${side}LowerLeg`].getWorldPosition(b), f.bones[`${side}Foot`].getWorldPosition(c);
  return a.distanceTo(c) / (a.distanceTo(b) + b.distanceTo(c));
};
for (let i = 0; i <= N; i++) {
  const t = (i / N) * T;
  f.update(i ? T / N : 0);
  f.object.position.z = speed * t;
  f.object.updateMatrixWorld(true);
  const L = len('Left'), R = len('Right');
  f.bones.LeftToes.getWorldPosition(a);
  console.log(t.toFixed(3), 'u', (i / N).toFixed(3), 'L', L.toFixed(4), L > 0.999 ? '!' : ' ', 'R', R.toFixed(4), R > 0.999 ? '!' : ' ', ' L toes z', a.z.toFixed(3), 'y', a.y.toFixed(3));
}
