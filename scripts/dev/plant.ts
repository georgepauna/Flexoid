import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, Locomotion, Planter, PRESETS } from '../../src';

// How far a foot that is down slides over the ground, with the planting pass and without: `npx tsx scripts/dev/plant.ts [speed] [turn °/s]`
const want = +(process.argv[2] ?? 1), spin = (+(process.argv[3] ?? 0) * Math.PI) / 180;
for (const on of [false, true]) {
  const f = new Flexoid(PRESETS.Scrapper), go = new Locomotion(f), feet = new Planter(f);
  feet.on = on;
  const dt = 1 / 60, at = { L: new Vector3(), R: new Vector3() }, v = new Vector3();
  let worst = 0, sum = 0, n = 0, yaw = 0;
  for (let i = 0; i < 600; i++) {
    // the speed asked for goes up and down, through the changes of gait
    const speed = go.update(dt, want * (1 + 0.8 * Math.sin(i / 90)));
    yaw += spin * dt;
    f.object.rotation.y = yaw;
    f.object.position.x += Math.sin(yaw) * speed * dt;
    f.object.position.z += Math.cos(yaw) * speed * dt;
    f.update(dt);
    feet.update(dt);
    f.object.updateMatrixWorld(true);
    for (const side of ['L', 'R'] as const) {
      const toes = f.getBone(side === 'L' ? 'LeftToes' : 'RightToes').getWorldPosition(v);
      const down = toes.y < f.rig.joints.LeftToes.y * f.rig.K + 0.006;
      if (down && i > 30) {
        const d = Math.hypot(toes.x - at[side].x, toes.z - at[side].z);
        if ((at[side] as any).down) (worst = Math.max(worst, d)), (sum += d), n++;
      }
      at[side].copy(toes);
      (at[side] as any).down = down;
    }
  }
  console.log(on ? 'planted' : 'as baked', `ball of a foot that is down: ${((sum / n) * 60 * 100).toFixed(2)} cm/s on average, ${(worst * 60 * 100).toFixed(1)} cm/s at worst, over ${n} frames`);
}
