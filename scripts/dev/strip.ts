// A contact-sheet spec for scripts/shot.cjs of clips through time: a row for each clip and angle, evenly spaced moments across.
//   npx tsx scripts/dev/strip.ts out.json Run,Sprint [moments=8] [yaws=90,25] [config=Scrapper] [w=240] [h=380]
//   node scripts/shot.cjs out.json out.png
// `CutQuick@Run` is the gesture laid over the clip, both from their first frame, for as long as the gesture takes.
// 90 is the figure's left side (it faces left on the sheet), 25 a front three-quarter. A loop is shown once round, a one-shot from its first frame to its last.
import { writeFileSync } from 'node:fs';
import '../../src/node';
import { CLIP_INFO, ClipName } from '../../src';

const [out, clips, n = '8', yaws = '90,25', config = 'Scrapper', w = '240', h = '380'] = process.argv.slice(2);
if (!out || !clips) throw new Error('usage: strip.ts out.json Clip[,Clip] [moments] [yaws] [config] [w] [h]');
const cells: object[] = [];
for (const asked of clips.split(',')) {
  const [name, under] = asked.split('@') as ClipName[], info = CLIP_INFO[name], below = under && CLIP_INFO[under];
  if (!info || (under && !below)) throw new Error(`no clip ${asked}`);
  for (const yaw of yaws.split(',').map(Number))
    for (let i = 0; i < +n; i++) {
      const t = Math.min((info.duration * i) / (info.loop ? +n : +n - 1), info.duration - 0.001);
      cells.push({ config, ...(below ? { anim: under, time: +(t % below.duration).toFixed(3), over: name, overTime: +t.toFixed(3) } : { anim: name, time: +t.toFixed(3) }), yaw, pitch: 5, dist: 2, y: 0.5, label: `${asked} ${t.toFixed(2)}` });
    }
}
writeFileSync(out, JSON.stringify({ cols: +n, w: +w, h: +h, cells }));
console.log(`${cells.length} cells -> ${out}`);
