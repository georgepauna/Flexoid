// A walking aid through clips, measured: how high its foot is, in how many frames it stands on the ground and how
// evenly the ground goes by under it there, the most the wrist jumps from one frame to the next, and how far the arm
// is stretched. A foot under the floor, a wrist that jumps or an arm at 100% in a clip that should be at ease is a fault.
//   npx tsx scripts/dev/aid.ts cane Idle,Walk,Limp,Run,Sit,Talk [usual,elder,child,heavy,small,tall] [v]
// `v` prints every frame: the foot of the aid, the wrist, the arm's length, the foot it goes with, the aid's lean.
import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { Flexoid } from '../../src';
import type { ClipName, FlexoidConfig } from '../../src';

const [, , aidId = 'cane', clips = 'Idle,Walk', who = 'usual', verbose] = process.argv;
const people: Record<string, FlexoidConfig> = { usual: {}, elder: { age: 'elder' }, child: { age: 'child' }, heavy: { build: 'heavy' }, small: { frame: 'feminine', body: { height: 1.52 } }, tall: { body: { height: 1.98 }, build: 'heavy' } };
for (const w of who.split(',')) {
  if (!people[w]) throw new Error(`no body "${w}": ${Object.keys(people).join(', ')}`);
  const f = new Flexoid({ ...people[w], parts: { aid: aidId } });
  const aid = f.aid;
  if (!aid) throw new Error(`no aid "${aidId}"`);
  const K = f.rig.K, S = aid.hand === 'L' ? 'Left' : 'Right', s = aid.hand === 'L' ? 1 : -1, F = aid.foot === 'L' ? 'Left' : 'Right';
  const bone = (name: string) => f.object.getObjectByName(name)!;
  const arm = f.rig.joints[`${S}LowerArm`].distanceTo(f.rig.joints[`${S}UpperArm`]) + f.rig.joints[`${S}Hand`].distanceTo(f.rig.joints[`${S}LowerArm`]);
  for (const name of clips.split(',') as ClipName[]) {
    const t0 = performance.now(), clip = f.getClip(name), ms = performance.now() - t0;
    f.mixer.stopAllAction();
    f.play(name, { fade: 0 });
    const n = Math.round(clip.duration * 30), wrists: Vector3[] = [], steps: number[] = [], rows: string[] = [];
    let low = 9, high = -9, on = 0, jump = 0, most = 0, last: Vector3 | null = null;
    for (let i = 0; i <= n; i++) {
      f.mixer.setTime((i / 30) % (clip.duration + 1e-6));
      f.object.updateMatrixWorld(true);
      const wrist = bone(S + 'Hand').getWorldPosition(new Vector3()), q = bone(S + 'Hand').getWorldQuaternion(new Quaternion());
      const tip = new Vector3(aid.tip[0] * s, aid.tip[1], aid.tip[2]).multiplyScalar(K).applyQuaternion(q).add(wrist);
      const foot = bone(F + 'Toes').getWorldPosition(new Vector3()), reach = wrist.distanceTo(bone(S + 'UpperArm').getWorldPosition(new Vector3())) / K;
      if (tip.y < 0.003) on++;
      if (tip.y < 0.003 && last && last.y < 0.003 && i < n) steps.push(Math.hypot(tip.x - last.x, tip.z - last.z));
      wrists.push(wrist);
      if (i > 1) jump = Math.max(jump, wrists[i].clone().addScaledVector(wrists[i - 1], -2).add(wrists[i - 2]).length());
      (low = Math.min(low, tip.y)), (high = Math.max(high, tip.y)), (most = Math.max(most, reach)), (last = tip);
      const lean = (Math.acos(Math.min(1, (wrist.y - tip.y) / wrist.distanceTo(tip))) * 180) / Math.PI;
      rows.push(`${String(i).padStart(4)}  foot of it ${tip.toArray().map((v) => v.toFixed(3)).join(' ')}  wrist ${wrist.toArray().map((v) => v.toFixed(3)).join(' ')}  arm ${((reach / arm) * 100).toFixed(0)}%  ${F} foot y ${foot.y.toFixed(3)} z ${foot.z.toFixed(3)}  lean ${lean.toFixed(0)}`);
    }
    const mid = steps.slice().sort((a, b) => a - b)[steps.length >> 1] ?? 0, uneven = Math.max(0, ...steps.map((x) => Math.abs(x - mid)));
    console.log(`${w} ${aidId} ${name}${clip.userData.mirrored ? ' (mirrored)' : ''}: baked in ${ms.toFixed(0)} ms; foot ${(low * 100).toFixed(1)}..${(high * 100).toFixed(1)} cm; on the ground ${on} of ${n + 1} frames, ${(mid * 1000).toFixed(0)} mm a frame, uneven by ${(uneven * 1000).toFixed(1)} mm; wrist jumps ${(jump * 1000).toFixed(0)} mm; arm at most ${((most / arm) * 100).toFixed(0)}%`);
    if (verbose) console.log(rows.join('\n'));
  }
  f.dispose();
}
