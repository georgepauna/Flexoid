// A clip's joints that are asked past their range, over its time.
import '../../src/node';
import { CLIP_INFO, Flexoid, limiting, strains, type ClipName } from '../../src';
limiting.on = process.env.HELD === '1';
for (const n of process.argv.slice(2) as ClipName[]) {
  const f = new Flexoid({}, { faceResolution: 64 }), a = f.play(n, { fade: 0 }), d = CLIP_INFO[n].duration;
  console.log(n);
  for (let t = 0; t <= d; t += 1 / 30) {
    a.time = Math.min(t, d - 1e-4), f.update(0);
    const l = strains((b) => f.getBone(b).quaternion).filter((s) => s.over > 1).sort((x, y) => y.over - x.over);
    if (l.length) console.log(`  ${t.toFixed(2)}  ${l.map((s) => `${s.joint} ${s.what} ${s.value.toFixed(0)} (+${s.over.toFixed(0)})`).join(', ')}`);
  }
}
process.exit(0);
