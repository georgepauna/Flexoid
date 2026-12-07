// A flexoid gone limp, in numbers and on a sheet: where the hips and the head are as it falls, how fast its fastest point goes,
// when it lies still and how `lies()` reads it; with a file name, a contact-sheet spec of the fall and the getting up as well.
//   npx tsx scripts/dev/doll.ts [clip=Idle] [bone=Chest] [dir=0,0,-1] [speed=4] [out.json] [config=Scrapper] [yaws=90,20] [missing leg, as L:shin or R:thigh]
//   node scripts/shot.cjs out.json out.png
// The blow is on `bone`, along `dir` (the figure faces +Z: 0,0,-1 is a shove from the front), at `speed` m/s; speed 0 just lets go.
import { writeFileSync } from 'node:fs';
import '../../src/node';
import { Vector3 } from 'three';
import { BoneName, ClipName, Flexoid, PRESETS, Ragdoll } from '../../src';

const [clip = 'Idle', bone = 'Chest', dir = '0,0,-1', speed = '4', out, config = 'Scrapper', yaws = '90,20', gone] = process.argv.slice(2);
const way = dir.split(',').map(Number) as [number, number, number];
const cfg = gone ? { ...PRESETS[config], missing: { leg: gone.split(':')[0] as 'L' | 'R', legAt: gone.split(':')[1] as 'shin' | 'thigh' } } : PRESETS[config];
const f = new Flexoid(cfg);
const doll = new Ragdoll(f);
const DT = 1 / 60;
f.play(clip as ClipName, { fade: 0 });
for (let i = 0; i < 10; i++) (f.update(DT), doll.update(DT));
doll.start(+speed ? { blow: { bone: bone as BoneName, dir: new Vector3(...way), speed: +speed } } : {});
const was = doll.points.map((p) => p.at.clone());
let rest = -1;
console.log('    t   hips y  head y  lowest  fastest m/s'.concat('  of'));
for (let i = 1; i <= 300 && rest < 0; i++) {
  f.update(DT);
  doll.update(DT);
  let fastest = 0, lowest = Infinity, which = '';
  doll.points.forEach((p, k) => {
    if (p.at.distanceTo(was[k]) / DT > fastest) (fastest = p.at.distanceTo(was[k]) / DT, which = p.bone);
    lowest = Math.min(lowest, p.at.y - p.radius);
    was[k].copy(p.at);
  });
  if (doll.atRest) rest = i * DT;
  if (i % 6 === 0 || doll.atRest) console.log(`${(i * DT).toFixed(2).padStart(5)}  ${doll.points[0].at.y.toFixed(3).padStart(6)}  ${doll.points[3].at.y.toFixed(3).padStart(6)}  ${lowest.toFixed(3).padStart(6)}  ${fastest.toFixed(2).padStart(6)}  ${which}`);
}
const lies = doll.lies();
console.log(rest < 0 ? 'not at rest after 5 s' : `at rest after ${rest.toFixed(2)} s`, `on its ${lies.on}: ${lies.clip} from ${lies.at.toArray().map((x) => x.toFixed(2)).join(' ')}, yaw ${((lies.yaw * 180) / Math.PI).toFixed(0)}°`);
if (out) {
  const cells: object[] = [], blow = +speed ? [bone, ...way, +speed] : undefined, end = rest < 0 ? 3 : rest;
  const falls = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1.2, end], ups = [0, 0.2, 0.5, 1, 1.5];
  for (const yaw of yaws.split(',').map(Number)) {
    const view = { config: gone ? cfg : config, anim: clip, time: 0.2, yaw, pitch: yaw === 90 ? 5 : 22, dist: 2.7, y: 0.32, z: lies.at.z / f.rig.params.height / 2, x: lies.at.x / f.rig.params.height / 2 };
    for (const after of falls) cells.push({ ...view, doll: { after, blow }, label: `${after.toFixed(2)}` });
    for (const up of ups) cells.push({ ...view, doll: { after: end, blow, up }, label: `${lies.clip} ${up.toFixed(2)}` });
  }
  writeFileSync(out, JSON.stringify({ cols: falls.length + ups.length, w: 290, h: 270, cells }));
  console.log(`${cells.length} cells -> ${out}`);
}
