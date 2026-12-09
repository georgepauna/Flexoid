// A contact-sheet spec for scripts/shot.cjs of clips through time: a row for each clip and angle, evenly spaced moments across.
//   npx tsx scripts/dev/strip.ts out.json Run,Sprint [moments=8] [yaws=90,25] [config=Scrapper] [w=240] [h=380]
//   node scripts/shot.cjs out.json out.png
// 90 is the figure's left side (it faces left on the sheet), 25 a front three-quarter. A loop is shown once round, a one-shot from its first frame to its last.
import { writeFileSync } from 'node:fs';
import '../../src/node';
import { CLIP_INFO, ClipName } from '../../src';

const [out, clips, n = '8', yaws = '90,25', config = 'Scrapper', w = '240', h = '380'] = process.argv.slice(2);
if (!out || !clips) throw new Error('usage: strip.ts out.json Clip[,Clip] [moments] [yaws] [config] [w] [h]');
const cells: object[] = [];
for (const name of clips.split(',') as ClipName[]) {
  const info = CLIP_INFO[name];
  if (!info) throw new Error(`no clip ${name}`);
  for (const yaw of yaws.split(',').map(Number))
    for (let i = 0; i < +n; i++) {
      const t = Math.min((info.duration * i) / (info.loop ? +n : +n - 1), info.duration - 0.001);
      cells.push({ config, anim: name, time: +t.toFixed(3), yaw, pitch: 5, dist: 2, y: 0.5, label: `${name} ${t.toFixed(2)}` });
    }
}
writeFileSync(out, JSON.stringify({ cols: +n, w: +w, h: +h, cells }));
console.log(`${cells.length} cells -> ${out}`);
