// A light hit during a strike: how far chest and head go from where they would be, and that the strike's hand keeps its mark.
import '../../src/node';
import { Quaternion } from 'three';
import { Flexoid, type ClipName } from '../../src';
const run = (hit: number | null, clip: ClipName | null, gait: ClipName, much = 1) => {
  const f = new Flexoid({}, { faceResolution: 64 }), marks: string[] = [], rows: [Quaternion, Quaternion][] = [];
  f.play(gait, { fade: 0 }); if (clip) f.gesture(clip, { fade: 0.1 });
  let t = 0; f.onMark = (k) => marks.push(`${k.kind}@${t.toFixed(2)}`);
  for (let i = 0; i < 60; i++) {
    if (i === 12 && hit !== null) f.bearing.jolt(hit, much);
    f.update(1 / 60), (t += 1 / 60), f.object.updateMatrixWorld(true);
    rows.push([f.getBone('Chest').getWorldQuaternion(new Quaternion()), f.getBone('Head').getWorldQuaternion(new Quaternion())]);
  }
  return { rows, marks };
};
for (const clip of ['CutQuick', 'BurstQuick', null] as const) for (const from of [0, 90, 180, -90]) {
  const a = run(null, clip, 'Run'), b = run(from, clip, 'Run');
  const d = [0, 1].map((k) => a.rows.map((r, i) => (r[k].angleTo(b.rows[i][k]) * 180) / Math.PI));
  console.log(String(clip).padEnd(11), String(from).padStart(4), 'chest', d[0].filter((_, i) => i % 4 === 0).map((x) => x.toFixed(0)).join(' '), '| head', d[1].filter((_, i) => i % 4 === 0).map((x) => x.toFixed(0)).join(' '), '|', a.marks.join() === b.marks.join() ? 'same marks' : 'MARKS DIFFER', b.marks.join(' '));
}
process.exit(0);
