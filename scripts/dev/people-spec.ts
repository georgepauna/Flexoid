// Contact-sheet specs of ordinary people, for scripts/shot.cjs.
//   npx tsx scripts/dev/people-spec.ts out.json presets [theme]         the everyday presets, front and back
//   npx tsx scripts/dev/people-spec.ts out.json <theme|all> [walk[,walk]] [n]   n random people of each walk of life (AGE=child for one age)
import '../../src/node';
import { writeFileSync } from 'node:fs';
import { EVERYDAY_PRESETS, FlexoidConfig, randomConfig, Theme, THEMES, Walk, WALKS } from '../../src';

const [out, what = 'presets', a, b] = process.argv.slice(2);
if (!out) throw new Error('usage: people-spec.ts out.json presets|<theme>|all [walk] [n]');
const cell = (config: FlexoidConfig, label: string, yaw = 20, anim = 'Idle') => ({ config, anim, time: 0.5, yaw, pitch: 0, dist: 2.0, y: 0.5, label });
const cells: ReturnType<typeof cell>[] = [];
let cols = 8;
if (what === 'presets') {
  const names = Object.keys(EVERYDAY_PRESETS).filter((n) => !a || EVERYDAY_PRESETS[n].theme === a);
  for (const yaw of [20, 200]) for (const n of names) cells.push(cell(EVERYDAY_PRESETS[n].config, n, yaw, yaw === 20 ? 'Idle' : 'Walk'));
  cols = names.length > 9 ? Math.ceil(names.length / 2) : names.length;
} else {
  const n = +(b ?? 8);
  cols = n;
  const themes = what === 'all' ? [null] : [what as Theme];
  if (themes[0] && !THEMES.includes(themes[0])) throw new Error(`no theme ${what}`);
  for (const theme of themes)
    for (const walk of WALKS.filter((w) => !a || a === 'all' || a.split(',').includes(w)) as Walk[])
      for (let i = 0; i < n; i++) {
        const c = randomConfig(100 + i, { theme, walk, ...(process.env.AGE ? { age: process.env.AGE as 'child' } : {}) });
        cells.push(cell(c, `${walk} ${i} ${c.age![0]}${c.frame![0]} ${c.build}`));
      }
}
writeFileSync(out, JSON.stringify({ cols, w: 300, h: 560, cells }));
console.log(`${cells.length} cells`);
