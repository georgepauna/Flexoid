// How far the heel and the ball of a foot that bears weight are off the ground: 20 degrees up, down and across, and steps of 18 cm.
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, Planter } from '../../src';
const T20 = Math.tan((20 * Math.PI) / 180);
const lands: Record<string, (x: number, z: number) => number> = {
  flat: () => 0, up: (_x, z) => z * T20, down: (_x, z) => -z * T20, across: (x) => x * T20, slant: (x, z) => ((x + z) / Math.SQRT2) * T20,
  steps: (_x, z) => Math.floor(z / 0.3) * 0.18, stepsDown: (_x, z) => -Math.floor(z / 0.3) * 0.18,
};
const only = process.argv.slice(2);
for (const [land, ground] of Object.entries(lands)) {
  if (only.length && !only.includes(land)) continue;
  for (const clip of ['Idle', 'Walk', 'Run'] as const) {
    const f = new Flexoid(JSON.parse(process.env.WHO ?? '{}'), { faceResolution: 64 });
    f.play(clip, { fade: 0 });
    const v = CLIP_INFO[clip].speed ?? 0;
    const feet = new Planter(f, { ground: (x: number, z: number) => ground(x, z) } as never), K = f.rig.K;
    let held = 0, late = 0, longest = 0, worst = 0, at = 0, sum = 0, n = 0; const p = new Vector3();
    for (let i = 0; i < 240; i++) {
      const dt = 1 / 60;
      f.object.position.z += v * dt;
      f.object.position.y = ground(0, f.object.position.z);
      f.update(dt); feet.update(dt); f.object.updateMatrixWorld(true);
      if (i < 60) continue;
      for (const o of (feet as any).feet) if (o.down) { held++; if (!feet.contacts.includes(o.contact)) { late++; o.gap = (o.gap ?? 0) + 1; longest = Math.max(longest, o.gap); } else o.gap = 0; } else o.gap = 0;
      for (const c of feet.contacts) {
        // the ball stands as high over the ground as the joint of the toes does over a level floor
        const L = c.bone === 'LeftFoot', b = f.getBone(L ? 'LeftToes' : 'RightToes').getWorldPosition(p), nrm = c.normal as Vector3;
        const j = f.rig.joints.LeftToes.y * K, foot = (feet as any).feet[L ? 0 : 1];
        const off = c.part === 'ball' ? Math.abs((b.y - ground(b.x, b.z)) * nrm.y - j) : Math.abs(foot.heelAt.y - ground(foot.heelAt.x, foot.heelAt.z));
        sum += off; n++;
        if (off > worst) (worst = off), (at = i);
      }
    }
    console.log(land.padEnd(10), clip.padEnd(5), `worst ${(worst * 100).toFixed(1)} cm (frame ${at}), mean ${((sum / n) * 100).toFixed(1)} cm, ${n} samples, on its way ${late} of ${held}, at most ${longest} frames`);
  }
}
