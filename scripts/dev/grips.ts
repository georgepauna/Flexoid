// Where the grips point through a clip:  npx tsx scripts/dev/grips.ts Chop [steps]
// Per sample: each grip's +Y and +Z in the character's space (x left, y up, z forward), and the line from the right grip to the left.
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, ClipName, Flexoid } from '../../src';

const f = new Flexoid({}, { faceResolution: 64 });
const fmt = (v: Vector3) => `(${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)})`.padEnd(21);
for (const name of process.argv[2].split(',') as ClipName[]) {
  const n = +(process.argv[3] ?? 8);
  const d = CLIP_INFO[name].duration;
  console.log(`${name} (${d}s)   t     R at                  R+Y                   R+Z                   L at                  L+Y                   L+Z                   R>L            dist`);
  f.play(name, { fade: 0 });
  for (let i = 0; i <= n; i++) {
    const t = (d * i) / n;
    f.mixer.setTime(Math.min(t, d - 1e-4));
    f.object.updateMatrixWorld(true);
    const out: string[] = [];
    const at: Vector3[] = [];
    for (const hand of ['R', 'L'] as const) {
      const m = f.grips[hand].matrixWorld;
      const p = new Vector3().setFromMatrixPosition(m);
      at.push(p);
      out.push(fmt(p), fmt(new Vector3().setFromMatrixColumn(m, 1)), fmt(new Vector3().setFromMatrixColumn(m, 2)));
    }
    const rl = at[1].clone().sub(at[0]);
    console.log(`  ${t.toFixed(2).padStart(12)}  ${out.join(' ')} ${fmt(rl.clone().normalize())} ${rl.length().toFixed(2)}`);
  }
}
