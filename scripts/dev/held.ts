// What a hand finds where it takes each thing of the library:  npx tsx scripts/dev/held.ts [id,...]
// Per prop: how `hold` takes it, the girth the fist closes on (cm: across its X, deep along its Z, and where its middle is), and the fist: each finger's curl and the thumb's.
import '../../src/node';
import { Flexoid, listProps, propFingers } from '../../src';
import { fistOn, Girth } from '../../src/hold';

const only = process.argv[2]?.split(','), f = new Flexoid({}, { faceResolution: 64 });
const cm = (v: number) => (v * 100).toFixed(1).padStart(5);
for (const def of listProps()) {
  if (only && !only.includes(def.id)) continue;
  const g = f.prop(def.id).userData.girth as Girth | null | undefined, fist = g ? fistOn(f.rig, 'R', g) : null;
  console.log(`${def.id.padEnd(14)} ${def.grip.padEnd(6)} ${String(propFingers(def)).padEnd(5)} ${def.wide ? 'wide ' : '     '}${def.hangs ? 'hangs ' : '      '}${def.thick ? 'said ' : '     '}` + (g ? `x${cm(g[1] - g[0])} z${cm(g[3] - g[2])}  mid x${cm((g[0] + g[1]) / 2)} z${cm((g[2] + g[3]) / 2)}  curl ${fist!.curl.toFixed(2)} thumb ${fist!.thumb.toFixed(2)}` : '-'));
}
