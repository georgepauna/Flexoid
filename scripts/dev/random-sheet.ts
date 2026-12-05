// Dev tool: a contact-sheet spec of random characters, one row per theme.
//   npx tsx scripts/dev/random-sheet.ts out.json [seed,seed,...]
//   node scripts/shot.cjs out.json out.png
import { writeFileSync } from 'node:fs';
import { randomConfig, THEMES } from '../../src';

const out = process.argv[2];
if (!out) throw new Error('usage: npx tsx scripts/dev/random-sheet.ts out.json [seed,seed,...]');
const seeds = (process.argv[3] ?? '11,23,37,58,71,96').split(',').map(Number);
const cells: object[] = [];
for (const theme of THEMES) for (const s of seeds) cells.push({ config: randomConfig(s, { theme }), anim: 'Idle', time: 0.5, yaw: 25, dist: 2.1, y: 0.5, label: `${theme} ${s}` });
writeFileSync(out, JSON.stringify({ cols: seeds.length, w: 380, h: 620, cells }));
console.log(`${cells.length} cells -> ${out}`);
