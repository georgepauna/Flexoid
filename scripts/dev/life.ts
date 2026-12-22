import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { CLIP_INFO, ClipName, Flexoid } from '../../src';
// What the body measure cannot see: whether a clip is alive. For each clip, how much the hips travel (cm) and turn, and the
// chest and the head (degrees), how alike the two arms are (0..1, 1: twins), the share of its time in which next to nothing
// moves, the hardest stop (how much of its speed a hand loses in a tenth of a second at its worst, 0..1, and how fast it went).
//   npx tsx scripts/dev/life.ts [Clip …]
const names = (process.argv.length > 2 ? process.argv.slice(2) : Flexoid.animations.filter((n) => n !== 'TPose')) as ClipName[];
const f = new Flexoid({}, { faceResolution: 64 }), HZ = 30, deg = 180 / Math.PI;
const JOINTS = ['Hips', 'Spine', 'Chest', 'Head', 'LeftUpperArm', 'LeftLowerArm', 'RightUpperArm', 'RightLowerArm', 'LeftUpperLeg', 'RightUpperLeg', 'LeftLowerLeg', 'RightLowerLeg'] as const;
const between = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * deg;
console.log(`${'clip'.padEnd(18)} group     sec  hips cm  hips°  chest°  head°  twins  still  stop  m/s`);
for (const name of names) {
  const a = f.play(name, { fade: 0 }), T = CLIP_INFO[name].duration, n = Math.round(T * HZ);
  const q: Quaternion[][] = [], hip: Vector3[] = [], hands: [Vector3, Vector3][] = [], turn = (b: 'Hips' | 'Chest' | 'Head') => f.bones[b].getWorldQuaternion(new Quaternion());
  const w: Quaternion[][] = [];
  for (let i = 0; i <= n; i++) {
    a.time = Math.min(i / HZ, T - 1e-4);
    f.mixer.update(0);
    f.object.updateMatrixWorld(true);
    q.push(JOINTS.map((b) => f.bones[b].quaternion.clone()));
    w.push([turn('Hips'), turn('Chest'), turn('Head')]);
    hip.push(f.bones.Hips.getWorldPosition(new Vector3()));
    hands.push([f.bones.LeftHand.getWorldPosition(new Vector3()), f.bones.RightHand.getWorldPosition(new Vector3())]);
  }
  const range = (k: number) => Math.max(...w.map((x) => Math.max(...w.filter((_, j) => j % 4 === 0).map((y) => between(x[k], y[k])))));
  const span = Math.max(...hip.map((x) => Math.max(...hip.filter((_, j) => j % 4 === 0).map((y) => x.distanceTo(y))))) * 100;
  let still = 0, twins = 0, moved = 0;
  for (let i = 1; i <= n; i++) {
    const rate = Math.max(...q[i].map((x, k) => between(x, q[i - 1][k]))) * HZ;
    if (rate < 2.5) still++;
    // the arms: how far the one moved is from the mirror of the other
    const l = hands[i][0].clone().sub(hands[i - 1][0]), r = hands[i][1].clone().sub(hands[i - 1][1]);
    r.x *= -1;
    const m = Math.max(l.length(), r.length());
    (twins += Math.max(0, m - l.distanceTo(r))), (moved += m);
  }
  let stop = 0, at = 0;
  for (const s of [0, 1] as const) {
    const v = hands.slice(1).map((h, i) => h[s].distanceTo(hands[i][s]) * HZ);
    for (let i = 1; i + 3 < v.length; i++) if (v[i] > 0.8 && (v[i] - Math.min(v[i + 1], v[i + 2], v[i + 3])) * Math.min(1, v[i] / 2) > stop * at) (at = v[i]), (stop = 1 - Math.min(v[i + 1], v[i + 2], v[i + 3]) / v[i]);
  }
  console.log(`${name.padEnd(18)} ${CLIP_INFO[name].group.padEnd(8)} ${T.toFixed(1).padStart(4)} ${span.toFixed(1).padStart(8)} ${range(0).toFixed(0).padStart(6)} ${range(1).toFixed(0).padStart(7)} ${range(2).toFixed(0).padStart(6)} ${(moved > 0.05 ? twins / moved : 0).toFixed(2).padStart(6)} ${(still / n).toFixed(2).padStart(6)} ${stop.toFixed(2).padStart(5)} ${at.toFixed(1).padStart(4)}`);
}
