// Where a body's seat, back, feet and hands are in the clips that sit:  npx tsx scripts/dev/seats.ts [preset or JSON config]
// Prints `contacts` for Sit, SitGround, Drive and Ride, in metres in the character's space, and its height.
import '../../src/node';
import { readFileSync } from 'node:fs';
import { CLIP_INFO, Flexoid, FlexoidConfig, PRESETS } from '../../src';

const arg = process.argv[2];
const config: FlexoidConfig = !arg ? {} : PRESETS[arg] ?? JSON.parse(arg.trim().startsWith('{') ? arg : readFileSync(arg, 'utf8'));
const f = new Flexoid(config, { faceResolution: 64 });
console.log(`height ${f.rig.params.height.toFixed(2)} m, scale ${f.rig.K.toFixed(3)}`);
for (const name of Flexoid.animations) {
  if (!CLIP_INFO[name].seat) continue;
  console.log(`${name}: ${CLIP_INFO[name].seat!.on} (${CLIP_INFO[name].seat!.thing})`);
  console.log(JSON.stringify(f.contacts(name), null, 1).replace(/\n\s+(-?[\d.]+,?)/g, ' $1').replace(/\n\s+\]/g, ' ]'));
}
