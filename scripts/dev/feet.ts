import '../../src/node';
import { Vector3 } from 'three';
import { ClipName, Flexoid, PRESETS } from '../../src';

// Where the ankle and the ball of each foot are over a clip, above the floor: `npx tsx scripts/dev/feet.ts Walk [n]`
const name = (process.argv[2] ?? 'Walk') as ClipName, n = +(process.argv[3] ?? 16);
const f = new Flexoid(PRESETS.Scrapper);
const a = f.play(name, { fade: 0 }), d = a.getClip().duration, v = new Vector3();
for (let i = 0; i < n; i++) {
  a.time = (d * i) / n;
  f.update(0);
  f.object.updateMatrixWorld(true);
  const at = (b: 'LeftFoot' | 'LeftToes' | 'RightFoot' | 'RightToes') => f.getBone(b).getWorldPosition(v).toArray().map((x) => x.toFixed(3)).join(' ');
  console.log(a.time.toFixed(2), '| L ankle', at('LeftFoot'), 'ball', at('LeftToes'), '| R ankle', at('RightFoot'), 'ball', at('RightToes'));
}
