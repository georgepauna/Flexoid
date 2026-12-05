// What the motion itself says about a clip's moments, to write and check `marks` in CLIP_INFO:
//   npx tsx scripts/dev/marks.ts            every clip: footfalls, take-offs, and where each hand and foot is fastest and furthest out
//   npx tsx scripts/dev/marks.ts Punch Kick only these, with a table of samples
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, ClipName, Flexoid } from '../../src';
import { Pose } from '../../src/anim/pose';

const only = process.argv.slice(2) as ClipName[];
const f = new Flexoid({}, { faceResolution: 64 });
const K = f.rig.K;
const STEP = 1 / 120;
const LIMBS = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const;
const v = new Vector3();

for (const name of only.length ? only : Flexoid.animations) {
  const info = CLIP_INFO[name];
  const action = f.play(name, { fade: 0 });
  const n = Math.round(info.duration / STEP);
  const at = (i: number) => {
    action.time = Math.min(i * STEP, info.duration - 1e-4);
    f.mixer.update(0);
    f.object.updateMatrixWorld(true);
    const chest = f.bones.Chest.getWorldPosition(new Vector3());
    return {
      hips: f.bones.Hips.getWorldPosition(new Vector3()).y / K,
      limbs: LIMBS.map((b) => f.bones[b].getWorldPosition(new Vector3())),
      toes: (['LeftToes', 'RightToes'] as const).map((b) => f.bones[b].getWorldPosition(new Vector3()).y / K),
      chest,
    };
  };
  const frames = Array.from({ length: n + 1 }, (_, i) => at(i));
  // a foot's height is its lower end: the ankle, or the ball when the heel is up
  const sole = (i: number, s: number) => Math.min(frames[i].limbs[2 + s].y / K - 0.085, frames[i].toes[s] - 0.03);
  const speed = (i: number, l: number) => (i === 0 ? 0 : v.copy(frames[i].limbs[l]).sub(frames[i - 1].limbs[l]).length() / STEP / K);
  const out = (i: number, l: number) => v.copy(frames[i].limbs[l]).sub(frames[i].chest).length() / K;
  const lines: string[] = [];
  for (let s = 0; s < 2; s++) {
    // footfalls: down through 15 mm after having been above 40 mm; take-offs the other way
    const floor = Math.min(...frames.map((_, i) => sole(i, s)));
    // a loop is gone round twice, so that a foot in the air at the start is seen to come down
    let up = sole(0, s) - floor > 0.04;
    const falls: string[] = [];
    for (let k = 0; k <= (info.loop ? 2 * n : n); k++) {
      const i = k % n;
      const y = sole(i, s) - floor;
      const say = info.loop ? k >= n : true;
      if (!up && y > 0.04) (up = true), say && falls.push(`up ${(i * STEP).toFixed(2)}`);
      else if (up && y < 0.015) (up = false), say && falls.push(`DOWN ${(i * STEP).toFixed(2)}`);
    }
    const peak = Math.max(...frames.map((_, i) => sole(i, s) - floor));
    if (falls.length) lines.push(`  ${'LR'[s]} foot (lifts ${(peak * 100).toFixed(0)} cm): ${falls.join(', ')}`);
  }
  // what the clip itself asks of each foot: its sole's height in leg lengths, the plant being where that reaches the ground
  const fn = (info as unknown as { fn: (p: Pose, t: number, u: number) => void }).fn;
  const pose = new Pose();
  const yOf = (t: number, s: number) => {
    pose.reset();
    fn(pose, t, t / info.duration);
    const ft = s ? pose.footR : pose.footL;
    return ft.free > 0.5 ? 1 : ft.y;
  };
  for (let s = 0; s < 2; s++) {
    const m = Math.round(info.duration * 240);
    let up = yOf(0, s) > 0.02;
    const plants: string[] = [];
    for (let k = 0; k <= (info.loop ? 2 * m : m); k++) {
      const i = info.loop ? k % m : k;
      const y = yOf(i / 240, s);
      const say = info.loop ? k >= m : true;
      if (!up && y > 0.02) (up = true), say && plants.push(`off ${(i / 240).toFixed(2)}`);
      else if (up && y < 0.004) (up = false), say && plants.push(`PLANT ${(i / 240).toFixed(2)}`);
    }
    if (plants.length) lines.push(`  ${'LR'[s]} foot asked: ${plants.join(', ')}`);
  }
  for (let l = 0; l < 4; l++) {
    let fast = 0, far = 0;
    for (let i = 1; i <= n; i++) {
      if (speed(i, l) > speed(fast, l)) fast = i;
      if (out(i, l) > out(far, l)) far = i;
    }
    if (speed(fast, l) > 1.5) lines.push(`  ${LIMBS[l]}: fastest ${speed(fast, l).toFixed(1)} m/s at ${(fast * STEP).toFixed(2)}, furthest out ${out(far, l).toFixed(2)} m at ${(far * STEP).toFixed(2)}`);
  }
  let low = 0;
  for (let i = 0; i <= n; i++) if (frames[i].hips < frames[low].hips) low = i;
  let high = 0;
  for (let i = 0; i <= n; i++) if (frames[i].hips > frames[high].hips) high = i;
  if (frames[high].hips - frames[low].hips > 0.15) lines.push(`  hips: lowest ${frames[low].hips.toFixed(2)} at ${(low * STEP).toFixed(2)}, highest ${frames[high].hips.toFixed(2)} at ${(high * STEP).toFixed(2)}`);
  const marks = (info as { marks?: unknown }).marks;
  console.log(`${name} (${info.group}, ${info.duration}s${info.loop ? ', loop' : ''})${marks ? ' marks ' + JSON.stringify(marks) : ''}`);
  if (lines.length) console.log(lines.join('\n'));
  if (only.length) {
    console.log('     t   Lsole Rsole  hips | speed LH   RH   LF   RF | out LH   RH   LF   RF');
    for (let i = 0; i <= n; i += 4) {
      console.log(`  ${(i * STEP).toFixed(2)}  ${(sole(i, 0) * 100).toFixed(0).padStart(5)} ${(sole(i, 1) * 100).toFixed(0).padStart(5)} ${frames[i].hips.toFixed(2).padStart(5)} |     ${[0, 1, 2, 3].map((l) => speed(i, l).toFixed(1).padStart(4)).join(' ')} |   ${[0, 1, 2, 3].map((l) => out(i, l).toFixed(2).padStart(4)).join(' ')}`);
    }
  }
}
