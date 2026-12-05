import '../../src/node';
import { listParts, SLOTS, THEMES, WALKS } from '../../src/index';

// What each walk of life can wear in each world: `npx tsx scripts/dev/walks.ts [theme] [walk]`
const [theme, walk] = process.argv.slice(2);
for (const t of THEMES) {
  if (theme && theme !== 'all' && t !== theme) continue;
  for (const w of WALKS) {
    if (walk && w !== walk) continue;
    console.log(`\n== ${t} / ${w}`);
    for (const s of SLOTS) {
      const ps = listParts(s, t).filter((p) => p.walks?.includes(w));
      const any = listParts(s, t).filter((p) => !p.walks).length;
      console.log(`  ${s.padEnd(9)} ${ps.map((p) => p.id).join(' ')}${any ? `  (+${any} for anyone)` : ''}`);
    }
  }
}
