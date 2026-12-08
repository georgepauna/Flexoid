import '../../src/node';
import { writeFileSync } from 'node:fs';
import { SLOTS, listParts } from '../../src';
const out = process.argv[2];
const slots = (process.argv[3] ?? '').split(',');
console.log((SLOTS as readonly string[]).map((s) => `${s}:${listParts(s as any).length}`).join(' '));
const cells: any[] = [];
for (const slot of slots) for (const p of listParts(slot as any)) {
  const base: any = slot === 'hair' ? {} : { hair: 'short' };
  for (const [yaw, pitch] of [[25, 3], [110, 3]]) cells.push({ config: { parts: { ...base, [slot]: p.id } }, anim: 'Idle', time: 0.1, yaw, pitch, head: 2.6, label: yaw === 25 ? `${slot} ${p.id}` : '' });
}
const per = 32;
for (let i = 0; i * per < cells.length; i++) writeFileSync(out.replace('%', String(i)), JSON.stringify({ cols: 8, w: 300, h: 330, bg: '#8d949c', cells: cells.slice(i * per, (i + 1) * per) }));
console.log(cells.length, 'cells', Math.ceil(cells.length / per), 'sheets');
