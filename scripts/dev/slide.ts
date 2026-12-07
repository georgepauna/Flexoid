import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, Locomotion } from '../../src';
// How far a foot that is down moves over the ground while `Locomotion` takes a body through its gaits, a leap and a roll:
//   npx tsx scripts/dev/slide.ts            (speeds in m/s; a planted foot should be near 0)
const f = new Flexoid(), go = new Locomotion(f), dt = 1 / 60;
const at = new Vector3(), was = { LeftToes: new Vector3(), RightToes: new Vector3() };
let z = 0;
const run = (label: string, time: number, want: (t: number) => number, act?: [number, () => void]) => {
  const down: number[] = [], clips = new Set<string>();
  let air = 0;
  for (let t = 0; t < time; t += dt) {
    if (act && Math.abs(t - act[0]) < dt / 2) act[1]();
    z += go.update(dt, want(t)) * dt;
    f.update(dt);
    f.object.position.z = z;
    f.object.updateMatrixWorld(true);
    clips.add(go.clip);
    if (go.airborne) air += dt;
    for (const bone of ['LeftToes', 'RightToes'] as const) {
      f.bones[bone].getWorldPosition(at);
      if (at.y < 0.05 * f.rig.K && was[bone].y < 0.05 * f.rig.K) down.push(Math.abs(at.z - was[bone].z) / dt);
      was[bone].copy(at);
    }
  }
  down.sort((a, b) => a - b);
  const mean = down.reduce((a, b) => a + b, 0) / Math.max(1, down.length);
  console.log(label.padEnd(26), `mean ${mean.toFixed(2)}  90% under ${(down[Math.floor(down.length * 0.9)] ?? 0).toFixed(2)}  worst ${(down[down.length - 1] ?? 0).toFixed(2)} m/s  in the air ${air.toFixed(2)} s  ${[...clips].join(' ')}`);
  return mean;
};
run('walk', 3, () => 1.28);
run('walk, slow to quick', 4, (t) => 0.8 + 0.2 * t);
run('walk to sprint', 6, (t) => 1.2 + 0.75 * t);
run('run', 3, () => 3.5);
run('run, a leap', 2, () => 3.5, [0.5, () => go.leap()]);
run('walk, a hop', 3, () => 1.28, [1, () => go.leap()]);
run('sprint, a bound', 3, () => 5.3, [1.5, () => go.leap()]);
run('run, a roll', 3, () => 3.5, [1, () => go.roll()]);
run('run to a stand', 2, (t) => Math.max(0, 3.5 - 4 * t));
