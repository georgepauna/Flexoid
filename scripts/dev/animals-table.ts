// The README's table of animals and the counts beside it, from what is registered. `npx tsx scripts/dev/animals-table.ts` puts them there; `--print` only shows them.
import { readFileSync, writeFileSync } from 'node:fs';
import '../../src/node';
import { ANIMAL_GROUPS, ANIMAL_GROUP_LABELS, CLIP_PLANS, listSpecies, wearFor } from '../../src/animals';

const all = listSpecies(), wear = new Set(all.flatMap((s) => wearFor(s.id).map((w) => w.id))), sum = (f: (s: (typeof all)[number]) => number) => all.reduce((n, s) => n + f(s), 0);
const clips = (s: (typeof all)[number]) => Object.entries({ ...CLIP_PLANS[s.plan], ...s.clips }).filter(([, c]) => c).length;
const counts = `${all.length} animals in ${sum((s) => Object.keys(s.breeds).length)} breeds, ${wear.size} things to wear, and ${Math.min(...all.map(clips))} to ${Math.max(...all.map(clips))} clips for each`;
const rows = ANIMAL_GROUPS.flatMap((g) => { const of = all.filter((s) => s.group === g); return of.length ? [`| ${ANIMAL_GROUP_LABELS[g]} | ${of.map((s) => `**${s.id}** (${Object.keys(s.breeds).join(', ')})`).join('; ')} |`] : []; });
const text = `${counts}:\n\n| | Animals, and their breeds |\n|---|---|\n${rows.join('\n')}`;
if (process.argv.includes('--print')) console.log(text);
else {
  const f = 'README.md', s = readFileSync(f, 'utf8'), a = '<!-- animals -->', b = '<!-- /animals -->', i = s.indexOf(a), j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error(`${f} has no place for the table (${a} … ${b})`);
  writeFileSync(f, `${s.slice(0, i + a.length)}\n${text}\n${s.slice(j)}`);
  console.log(counts);
}
