// Contact-sheet specs for scripts/shot.cjs of every part of the slots named, close on the head from the front and the
// side: what to look at after a change to the skull, for everything that is worn on it or round the neck.
//   npx tsx scripts/dev/slots.ts out%.json hair,beard,hat,glasses,mask,neck
//   node scripts/shot.cjs out0.json out0.png
// (32 cells a sheet; `%` in the name is the sheet's number)
import '../../src/node';
import { writeFileSync } from 'node:fs';
import { SLOTS, type SlotId, listParts } from '../../src';

const [out, names] = process.argv.slice(2);
if (!out || !names) throw new Error(`usage: slots.ts out%.json slot[,slot]   (${SLOTS.join(', ')})`);
const cells: object[] = [];
for (const slot of names.split(',') as SlotId[])
  for (const p of listParts(slot)) {
    const base = slot === 'hair' ? {} : { hair: 'short' };
    for (const [yaw, pitch] of [[25, 3], [110, 3]]) cells.push({ config: { parts: { ...base, [slot]: p.id } }, anim: 'Idle', time: 0.1, yaw, pitch, head: 2.6, label: yaw === 25 ? `${slot} ${p.id}` : '' });
  }
const per = 32;
for (let i = 0; i * per < cells.length; i++) writeFileSync(out.replace('%', String(i)), JSON.stringify({ cols: 8, w: 300, h: 330, bg: '#8d949c', cells: cells.slice(i * per, (i + 1) * per) }));
console.log(cells.length, 'cells,', Math.ceil(cells.length / per), 'sheets');
