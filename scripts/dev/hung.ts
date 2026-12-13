// How plumb the things that hang from a fist are, clip by clip:  npx tsx scripts/dev/hung.ts [Clip,...]
// Per clip and thing: the most its +Z is off straight down (degrees; 0 while the handle only has to turn or cant in the fist, `HANG_CANT`), and when.
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, ClipName, Flexoid, getProp } from '../../src';

const f = new Flexoid({}, { faceResolution: 64 }), only = process.argv[2]?.split(','), z = new Vector3();
for (const name of Object.keys(CLIP_INFO) as ClipName[]) {
  if (only && !only.includes(name)) continue;
  const hands = CLIP_INFO[name].hands;
  const ids = (['L', 'R'] as const).flatMap((h) => [hands?.[h]?.prop, ...(hands?.[h]?.also ?? [])]).filter((id) => id && (getProp(id)?.hangs || (['L', 'R'] as const).some((h) => hands?.[h]?.hangs)));
  for (const id of new Set(ids)) {
    const props = f.propsFor(name, { prefer: [id!] }).filter((p) => p.hold.hangs && !p.borne && !p.world);
    if (!props.length) continue;
    f.play(name, { fade: 0 });
    const d = CLIP_INFO[name].duration;
    let worst = 0, when = 0;
    for (let i = 0; i <= 40; i++) {
      const t = Math.min((d * i) / 40, d - 1e-4);
      f.mixer.setTime(t);
      for (const p of props) f.propAt(p, t);
      f.update(0);
      f.object.updateMatrixWorld(true);
      for (const p of props) {
        if (f.holding(p.hand) !== p.object) continue;
        const off = (z.setFromMatrixColumn(p.object.matrixWorld, 2).normalize().angleTo(new Vector3(0, -1, 0)) * 180) / Math.PI;
        if (off > worst) (worst = off), (when = t);
      }
    }
    for (const p of props) f.release(p.hand);
    console.log(`${name.padEnd(16)} ${props.map((p) => p.id).join(',').padEnd(14)} off plumb ${worst.toFixed(1).padStart(5)} at ${when.toFixed(2)}`);
  }
}
