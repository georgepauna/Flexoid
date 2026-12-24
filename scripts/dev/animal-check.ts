// What is wrong with an animal, in numbers: npx tsx scripts/dev/animal-check.ts dog[,cat] [--clips Walk,Run] [--breeds pug] [--all]
// Its meshes in every breed, everything it can wear, and in every clip: feet that slide while they stand, feet the leg
// cannot reach, whatever goes under the ground, loops that do not close, joints that jump, a file that does not export.
// `!` is a fault, `?` something to look at. --all goes through every breed's clips (otherwise the first breed's) and looks for legs grown together.
import '../../src/node';
import '../../src/animals/wear';
import { readdirSync } from 'node:fs';
import { getSpecies } from '../../src/animals/types';
import { look, webs } from './animal-faults';

const args = process.argv.slice(2), opt = (k: string) => { const i = args.indexOf('--' + k); return i < 0 ? undefined : args[i + 1] ?? ''; };
const files = (d: string) => { try { return readdirSync(new URL(`../../src/animals/${d}`, import.meta.url)).filter((f) => f !== 'index.ts').map((f) => f.replace('.ts', '')); } catch { return []; } };
const ids = !args[0] || args[0] === 'all' ? files('species') : args[0].split(',');
// (somebody else's file that does not run yet is not to stop this one)
for (const f of files('wardrobe')) await import(`../../src/animals/wardrobe/${f}.ts`).catch((e) => console.log(`left out wardrobe/${f}: ${e.message}`));
let faults = 0;
for (const id of ids) {
  await import(`../../src/animals/species/${id}.ts`);
  const t0 = performance.now();
  console.log(`${id}: ${Object.keys(getSpecies(id).breeds).length} breeds`);
  const say = (bad: boolean, s: string): void => { if (bad) faults++; console.log(`  ${bad ? '!' : '?'} ${s}`); };
  const head = await look(id, { clips: opt('clips')?.split(','), breeds: opt('breeds')?.split(','), all: args.includes('--all') }, say);
  if (args.includes('--all')) webs(id, say);
  console.log(`  ${head}\n  ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(faults ? `${faults} faults` : 'no faults');
process.exit(faults ? 1 : 0);
