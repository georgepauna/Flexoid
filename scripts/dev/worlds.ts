// What each world holds: `npx tsx scripts/dev/worlds.ts [world]`. Parts in it, those that are its own (they name one of
// its cultures or genres, or for a world of an era alone, that era), tops, bottoms and footwear, and the walks of life
// that have nothing of their own to put on there.
import '../../src/node';
import { asked, culturesIn, erasIn, genresIn, listParts, randomConfig, randomWardrobe, SLOTS, WALKS, WORLD_IDS, WORLDS } from '../../src';

const only = process.argv[2];
for (const id of WORLD_IDS) {
  if (only && id !== only) continue;
  const w = WORLDS[id], a = asked({ world: id })!;
  const all = SLOTS.flatMap((s) => listParts(s, a)).filter((p) => erasIn(p) || culturesIn(p));
  const own = all.filter((p) => (w.cultures.length || w.genres.length ? [...(culturesIn(p) ?? []), ...(genresIn(p) ?? [])].some((x) => (w.cultures as readonly string[]).includes(x) || (w.genres as readonly string[]).includes(x)) : true));
  const n = (slot: string, of = all) => of.filter((p) => p.slot === slot).length;
  const bare = WALKS.filter((walk) => (['top', 'bottom', 'boots'] as const).some((s) => !listParts(s, a).some((p) => p.walks?.includes(walk) || (!p.walks && erasIn(p)))));
  console.log(`${id.padEnd(12)} ${String(all.length).padStart(3)} parts, ${String(own.length).padStart(3)} its own (top ${n('top', own)}, bottom ${n('bottom', own)}, boots ${n('boots', own)}, hat ${n('hat', own)}); in all top ${n('top')}, bottom ${n('bottom')}, boots ${n('boots')}${bare.length ? '; nothing for: ' + bare.join(', ') : ''}`);
  if (only) {
    for (const s of SLOTS) console.log(`  ${s}: ${listParts(s, a).filter((p) => erasIn(p) || culturesIn(p)).map((p) => (own.includes(p) && (w.cultures.length || w.genres.length) ? p.id.toUpperCase() : p.id)).join(' ')}`);
    for (let seed = 1; seed <= 12; seed++) {
      const c = randomConfig(seed, { world: id, walk: WALKS[seed % WALKS.length] });
      const of = (s: string) => { const x = (c.parts as any)[s]; return typeof x === 'string' ? x : (x?.id ?? '-'); };
      console.log(`  ${seed} ${WALKS[seed % WALKS.length]} ${randomWardrobe(seed, { world: id })?.own ?? ''}: ${['hat', 'top', 'bottom', 'boots', 'cape', 'neck', 'belt', 'back'].map(of).join(' ')}`);
    }
  }
}
