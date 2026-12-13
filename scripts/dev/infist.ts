// How far a clip turns a thing in the hand that has it:  npx tsx scripts/dev/infist.ts [Clip,...]
// Per clip and hand whose grip the clip aims (`Pose.grip`): the most the handle is canted out of the fist's own line
// (degrees: the fingers cannot follow that), the turn about the handle at that moment, and when.
import '../../src/node';
import { Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { CLIP_INFO, ClipName, Flexoid } from '../../src';

const f = new Flexoid({}, { faceResolution: 64 }), only = process.argv[2]?.split(','), y = new Vector3(), q = new Quaternion(), r = new Quaternion();
const rows: [number, string][] = [];
for (const name of Object.keys(CLIP_INFO) as ClipName[]) {
  if (only && !only.includes(name)) continue;
  const clip = f.getClip(name, false);
  for (const hand of ['L', 'R'] as const) {
    const track = clip.tracks.find((t) => t.name === f.grips[hand].name + '.quaternion') as QuaternionKeyframeTrack | undefined;
    if (!track) continue;
    const rest = f.grips[hand].quaternion.clone().invert();
    let worst = 0, when = 0, twist = 0;
    for (let i = 0; i < track.times.length; i++) {
      r.copy(rest).multiply(q.fromArray(track.values, i * 4)); // the turn in the grip's own axes
      const cant = (y.set(0, 1, 0).applyQuaternion(r).angleTo(new Vector3(0, 1, 0)) * 180) / Math.PI;
      if (cant > worst) (worst = cant), (when = track.times[i]), (twist = (2 * Math.atan2(r.y, r.w) * 180) / Math.PI);
    }
    const use = CLIP_INFO[name].hands?.[hand];
    rows.push([worst, `${name.padEnd(18)} ${hand} ${(use?.grip ?? '-').padEnd(7)} ${(use?.prop ?? '').padEnd(12)} cant ${worst.toFixed(0).padStart(4)}  twist ${(((twist + 540) % 360) - 180).toFixed(0).padStart(5)}  at ${when.toFixed(2)}`]);
  }
}
for (const [, s] of rows.sort((a, b) => b[0] - a[0])) console.log(s);
