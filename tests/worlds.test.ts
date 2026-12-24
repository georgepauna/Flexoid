import '../src/node';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { asked, belongs, catalogueText, configSchema, CULTURE_LABELS, CULTURES, culturesIn, describeCatalogue, ERA_LABELS, ERAS, erasIn, erasOf, filed, filings, GENRE_LABELS, GENRES, genresIn, getPart, HISTORIC, labelOf, listParts, listProps, PartDef, PRESET_GROUPS, presetGroupsIn, PRESETS, randomConfig, randomPerson, randomWardrobe, SLOTS, SlotId, THEMES, themesOf, validateConfig, WALKS, WORLD_IDS, worldHolds, WORLDS } from '../src';

const worn = (parts: Record<string, unknown> = {}): PartDef[] => SLOTS.flatMap((s) => { const x = parts[s] as { id?: string } | string | null; return getPart(s, typeof x === 'string' ? x : x?.id) ?? []; });

// The words shared with the libraries that make the rest of such a world: each has this same file, letter for letter, and
// a test like the first two here, so that none has to read another (`read` in the file says what is what).
interface Words { ages: [string, string][]; cultures: [string, string][]; genres: [string, string][]; apart: string[]; worlds: { id: string; label: string; ages: string[]; cultures: string[]; genres: string[] }[]; belongs: { tags: string[]; in: string[] }[] }
const words = JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8')) as Words;
// (nothing is made here of a culture that is nobody's but its own: it is left out, and its worlds with it)
const apart = (cultures: string[]) => cultures.some((c) => words.apart.includes(c));
const shared = words.worlds.filter((w) => !apart(w.cultures));

describe('worlds', () => {
  it('spells the eras, cultures, genres and worlds as the other libraries of such a world do', () => {
    expect(ERAS.map((e) => [e, ERA_LABELS[e]])).toEqual(words.ages);
    expect(CULTURES.map((c) => [c, CULTURE_LABELS[c]])).toEqual(words.cultures.filter(([c]) => !apart([c])));
    expect(GENRES.map((g) => [g, GENRE_LABELS[g]])).toEqual(words.genres);
    expect(WORLD_IDS.map((id) => ({ id, label: WORLDS[id].label, ages: WORLDS[id].eras, cultures: WORLDS[id].cultures, genres: WORLDS[id].genres }))).toEqual(shared);
    expect(words.worlds.filter((w) => !shared.includes(w)).map((w) => w.id)).toEqual(['alien']);
  });

  it('puts a thing in the same worlds as they do, by its words', () => {
    const asks = words.belongs.filter((b) => !apart(b.tags));
    expect(asks.length).toBeGreaterThan(15);
    for (const { tags, in: at } of asks) expect(WORLD_IDS.filter((world) => belongs(filed(tags.join(' ')), { world })), tags.join(' ') || 'no word').toEqual(at.filter((id) => shared.some((w) => w.id === id)));
  });

  it('refuses a world that is not there, wherever one is asked for', () => {
    for (const id of ['alien', 'nowhere', 'Norse', 'historic', 'toString', '']) {
      const world = id as 'norse', among = { world };
      const doors: Record<string, () => unknown> = {
        asked: () => asked(among), 'asked beside an era': () => asked({ world, era: 'sail' }), belongs: () => belongs(filed('medieval'), among), labelOf: () => labelOf(among),
        listParts: () => listParts('hat', among), listProps: () => listProps({ among }), presetGroupsIn: () => presetGroupsIn(among), worldHolds: () => worldHolds(world),
        describeCatalogue: () => describeCatalogue(among), catalogueText: () => catalogueText(among), configSchema: () => configSchema(among),
        validateConfig: () => validateConfig({ parts: { hat: 'tricorn' } }, among), 'validateConfig of nothing worn': () => validateConfig({}, among), 'validateConfig of no config': () => validateConfig(null, among),
        randomConfig: () => randomConfig(1, among), 'randomConfig with a walk': () => randomConfig(1, { world, walk: 'guard' }), 'randomConfig beside a theme': () => randomConfig(1, { world, theme: 'scifi' }), randomPerson: () => randomPerson(1, among), randomWardrobe: () => randomWardrobe(1, among),
      };
      for (const [door, ask] of Object.entries(doors)) {
        let said = '';
        try { ask(); } catch (e) { said = (e as Error).message; }
        expect(said, `${door} "${id}"`).toContain(`no world "${id}"`);
        expect(said, `${door} "${id}"`).toContain(WORLD_IDS.join(', '));
        // (who asks for this one is told where the people are)
        expect(said.includes('nobody there is a person'), `${door} "${id}"`).toBe(id === 'alien');
      }
    }
    // no world asked is still the whole library
    for (const world of [null, undefined]) {
      expect(asked({ world })).toBeNull();
      expect(labelOf({ world })).toBe('Everything');
      expect(listParts('hat', { world })).toEqual(listParts('hat'));
      expect(presetGroupsIn({ world })).toEqual(PRESET_GROUPS);
      expect(randomConfig(3, { world })).toEqual(randomConfig(3));
      expect(asked({ world, era: 'sail' })!.eras).toEqual(['sail']);
    }
  });

  it('reads a filing in words', () => {
    expect(filed('medieval-steam eastasia')).toEqual({ eras: ['medieval', 'renaissance', 'sail', 'steam'], cultures: ['eastasia'] });
    expect(filed('fantasy medieval renaissance')).toEqual({ eras: ['medieval', 'renaissance'], genres: ['fantasy'] });
    expect(filed('steam machine europe | modern')).toEqual({ eras: ['steam', 'machine'], cultures: ['europe'], also: [{ eras: ['modern'] }] });
    expect(filed('horror')).toEqual({ genres: ['horror'] });
    expect(() => filed('medieval europa')).toThrow();
    expect(() => filed('steam-medieval')).toThrow();
    // a top hat: Europe's in its day, anyone's now
    const hat = filed('steam machine europe | modern');
    expect(belongs(hat, { world: 'gaslight' })).toBe(true);
    expect(belongs(hat, { era: 'steam', culture: 'eastasia' })).toBe(false);
    expect(belongs(hat, { era: 'modern', culture: 'eastasia' })).toBe(true);
    expect(erasIn(hat)).toEqual(['steam', 'machine', 'modern']);
    expect(themesOf(erasIn(hat))).toEqual(['historic', 'modern']);
    expect(erasOf(['historic', 'modern'])).toEqual([...HISTORIC, 'modern']);
  });

  it('files every part in words it knows, and keeps the six themes as they were', () => {
    for (const slot of SLOTS) {
      for (const p of listParts(slot)) {
        for (const f of filings(p)) {
          for (const e of f.eras ?? []) expect(ERAS, `${slot}/${p.id}`).toContain(e);
          for (const c of f.cultures ?? []) expect(CULTURES, `${slot}/${p.id}`).toContain(c);
          for (const g of f.genres ?? []) expect(GENRES, `${slot}/${p.id}`).toContain(g);
        }
        expect(p.themes, `${slot}/${p.id}`).toEqual(themesOf(erasIn(p)));
        // a theme leaves no culture and no genre out: it is its eras and nothing else
        for (const theme of THEMES) expect(belongs(p, theme), `${slot}/${p.id} ${theme}`).toBe(!p.themes || p.themes.includes(theme));
      }
      expect(listParts(slot, 'historic').map((p) => p.id)).toEqual(listParts(slot).filter((p) => !erasIn(p) || erasIn(p)!.some((e) => HISTORIC.includes(e))).map((p) => p.id));
      expect(listParts(slot, { era: HISTORIC, genres: 'all' }).map((p) => p.id)).toEqual(listParts(slot, 'historic').map((p) => p.id));
    }
  });

  it('files the things for the hands the same way', () => {
    for (const p of listProps()) {
      for (const f of filings(p)) {
        for (const e of f.eras ?? []) expect(ERAS, p.id).toContain(e);
        for (const c of f.cultures ?? []) expect(CULTURES, p.id).toContain(c);
        for (const g of f.genres ?? []) expect(GENRES, p.id).toContain(g);
      }
      expect(p.ages, p.id).toEqual(themesOf(erasIn(p)));
    }
    const ids = (among: Parameters<typeof listParts>[1] & object) => listProps({ among: among as never }).map((p) => p.id);
    expect(listProps({ age: 'historic' }).map((p) => p.id)).toEqual(listProps().filter((p) => !p.ages || p.ages.includes('historic')).map((p) => p.id));
    expect(ids({ world: 'eastasia' })).toContain('katana');
    expect(ids({ world: 'medieval' })).not.toContain('katana');
    expect(ids({ world: 'medieval' })).not.toContain('wand');
    expect(ids({ world: 'fantasy' })).toContain('wand');
    expect(ids({ world: 'sail' })).toContain('flintlock');
    expect(ids({ world: 'medieval' })).not.toContain('flintlock');
    expect(listProps({ kind: 'weapon', among: { world: 'classical' } }).map((p) => p.id)).toContain('gladius');
  });

  it('offers a part with a genre only where the genre is asked for', () => {
    const ids = (slot: SlotId, among: Parameters<typeof listParts>[1]) => listParts(slot, among).map((p) => p.id);
    expect(ids('hat', { world: 'medieval' })).not.toContain('wizard');
    expect(ids('hat', { world: 'fantasy' })).toContain('wizard');
    expect(ids('hat', 'historic')).toContain('wizard');
    expect(ids('top', { world: 'gaslight' })).not.toContain('bandages');
    expect(ids('top', { world: 'gothic' })).toContain('bandages');
    expect(ids('hat', { era: 'medieval', genres: ['fantasy'] })).toContain('wizard');
    // and the dress of one tradition is not offered to another
    expect(ids('hat', { world: 'medieval' })).not.toContain('kabuto');
    expect(ids('hat', { world: 'eastasia' })).toContain('kabuto');
    expect(ids('hat', { world: 'eastasia' })).not.toContain('greathelm');
    expect(ids('hat', { world: 'sail' })).toContain('tricorn');
    expect(ids('hat', { world: 'caravan' })).not.toContain('tricorn');
    // a world's own eras and cultures give way to those asked beside it
    expect(ids('hat', { world: 'medieval', culture: 'norse' })).toContain('viking');
  });

  it('dresses the people of a world from that world, each from one culture', () => {
    for (const world of WORLD_IDS) {
      const a = asked({ world })!;
      for (let seed = 1; seed <= 60; seed++) {
        const walk = WALKS[seed % WALKS.length];
        const person = randomConfig(seed, { world, walk });
        expect(randomConfig(seed, { world, walk }), `${world} ${seed}`).toEqual(person);
        for (const slot of ['top', 'bottom'] as const) expect(person.parts![slot], `${world} ${seed} ${slot}`).toBeTruthy();
        for (const cfg of [randomConfig(seed, { world }), person]) {
          const what = `${world} ${seed}`;
          const own = randomWardrobe(seed, { world })!.own;
          // a world that names its cultures has them all at home in it; one that names none has people of each, one apiece
          expect(own === undefined, what).toBe(a.cultures.length > 0);
          for (const p of worn(cfg.parts)) expect(belongs(p, own === undefined ? a : { ...a, own }), `${what} ${p.slot}/${p.id} of ${own}`).toBe(true);
          expect(validateConfig(cfg, { world }).changes.filter((c) => / part$/.test(c.problem)), what).toEqual([]);
        }
      }
    }
    // an era by itself is every culture of that era, and still one to a person
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const own = randomWardrobe(seed, { era: 'medieval' })!.own;
      seen.add(String(own));
      for (const p of worn(randomConfig(seed, { era: 'medieval', walk: 'townsfolk' }).parts)) expect(belongs(p, { ...asked({ era: 'medieval' })!, own }), `${seed} ${p.slot}/${p.id} of ${own}`).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(3);
    // with nothing asked, anything goes with anything, as ever
    expect(randomWardrobe(5)).toBeNull();
    expect(randomWardrobe(5, { theme: 'historic' })).toEqual(asked('historic'));
  });

  it('keeps Rome, the Nile and the ages to come out of an iron-age village', () => {
    const among = { world: 'ironage' } as const;
    const held = new Set(SLOTS.flatMap((s) => listParts(s, among)));
    // the dress of the other peoples of its time, whatever it is filed under beside
    for (const world of ['classical', 'nile', 'firstcities'] as const)
      for (const p of SLOTS.flatMap((s) => listParts(s, { world })))
        if (filings(p).some((f) => f.eras?.includes('ancient') && f.cultures && !f.cultures.includes('europe'))) expect(held.has(p), `${p.slot}/${p.id}`).toBe(false);
    // (these were once anyone's)
    for (const [slot, id] of [['top', 'wraprobe'], ['hair', 'nilewig'], ['hair', 'wig'], ['hat', 'bowler']] as const) expect(held.has(getPart(slot, id)!), `${slot}/${id}`).toBe(false);
    for (let seed = 1; seed <= 300; seed++) {
      const on = worn(randomConfig(seed, { ...among, walk: WALKS[seed % WALKS.length] }).parts);
      for (const slot of ['top', 'bottom', 'boots']) expect(on.some((p) => p.slot === slot), `${seed} ${slot}`).toBe(true);
      for (const p of on) expect(held.has(p), `${seed} ${p.slot}/${p.id}`).toBe(true);
    }
  });

  it('says what each world holds, and which stand', () => {
    const cat = describeCatalogue();
    expect(cat.worlds.map((w) => w.id)).toEqual(WORLD_IDS);
    for (const w of cat.worlds) {
      expect(w, w.id).toMatchObject(worldHolds(w.id));
      expect(w.own, w.id).toBeLessThanOrEqual(w.parts);
      // every world dresses a person, its own wardrobe or not
      for (const slot of ['top', 'bottom', 'boots'] as const) expect(listParts(slot, { world: w.id }).length, `${w.id} ${slot}`).toBeGreaterThan(1);
    }
    // the worlds the six themes began as all stand
    for (const id of ['stoneage', 'classical', 'medieval', 'modern', 'scifi', 'wasteland'] as const) expect(worldHolds(id).standing, id).toBe(true);
    // and so does the village north of Rome, that wore what anyone wore until it had a wardrobe of its own
    expect(worldHolds('ironage')).toMatchObject({ standing: true });
    for (const [slot, id] of [['top', 'checkedtunic'], ['top', 'tubedress'], ['bottom', 'checkedtrousers'], ['boots', 'hideshoes'], ['hat', 'cheekhelm'], ['back', 'longshield']] as const) {
      const p = getPart(slot, id)!;
      expect(belongs(p, { world: 'ironage' }), `${slot}/${id}`).toBe(true);
      for (const world of ['classical', 'nile', 'medieval', 'norse'] as const) expect(belongs(p, { world }), `${slot}/${id} in ${world}`).toBe(false);
    }
    // the north too, which had a horned helmet and little else
    expect(worldHolds('norse')).toMatchObject({ standing: true });
    for (const [slot, id] of [['top', 'braidtunic'], ['top', 'aprondress'], ['bottom', 'boundtrousers'], ['boots', 'flapshoes'], ['hat', 'furcap'], ['cape', 'wolfpelt'], ['arms', 'armrings']] as const) {
      const p = getPart(slot, id)!;
      expect(belongs(p, { world: 'norse' }), `${slot}/${id}`).toBe(true);
      for (const world of ['ironage', 'medieval', 'steppe', 'fantasy'] as const) expect(belongs(p, { world }), `${slot}/${id} in ${world}`).toBe(false);
    }
    // and the ones that came by the caravan roads and over the sea
    for (const [world, own, others] of [
      ['caravan', [['top', 'mirrormail'], ['top', 'coindress'], ['bottom', 'shinbreeches'], ['boots', 'curlslippers'], ['hat', 'spikehelm'], ['cape', 'stripedcloak']], ['medieval', 'steppe', 'southasia', 'firstcities']],
      ['americas', [['top', 'hidedress'], ['top', 'warshirt'], ['bottom', 'flapleggings'], ['boots', 'highmoccasins'], ['hat', 'featherbonnet'], ['harness', 'bonebreastplate']], ['medieval', 'steppe', 'africa', 'southseas']],
      ['steppe', [['top', 'sheepcoat'], ['top', 'feltvest'], ['bottom', 'ridingtrousers'], ['boots', 'feltboots'], ['hat', 'pointedcap'], ['hip', 'bowcase']], ['medieval', 'norse', 'caravan', 'eastasia']],
      ['southasia', [['top', 'courtcoat'], ['top', 'tiedjacket'], ['bottom', 'bunchtrousers'], ['boots', 'workedshoes'], ['hat', 'studcap'], ['hip', 'punchdagger']], ['medieval', 'eastasia', 'africa', 'americas']],
      ['africa', [['top', 'stripsmock'], ['top', 'quiltarmour'], ['bottom', 'drawbreeches'], ['boots', 'hidesandals'], ['hat', 'herdhat'], ['back', 'hideshield']], ['medieval', 'southasia', 'southseas', 'americas']],
      ['southseas', [['top', 'barkwrap'], ['top', 'fibrearmour'], ['bottom', 'barkkilt'], ['boots', 'cordsandals'], ['hat', 'leafvisor'], ['cape', 'feathercloak']], ['medieval', 'southasia', 'africa', 'eastasia']],
      ['nile', [['top', 'linenshirt'], ['top', 'bandcuirass'], ['bottom', 'starchedkilt'], ['boots', 'reedsandals'], ['hat', 'bagkerchief'], ['back', 'cowhideshield']], ['classical', 'firstcities', 'ironage', 'africa']],
      ['firstcities', [['top', 'tasseltunic'], ['top', 'fringedshawl'], ['bottom', 'fringekilt'], ['boots', 'heelsandals'], ['hat', 'rollcap'], ['back', 'wickershield']], ['classical', 'nile', 'ironage', 'caravan']],
    ] as const) {
      expect(worldHolds(world), world).toMatchObject({ standing: true });
      for (const [slot, id] of own) {
        const p = getPart(slot, id)!;
        expect(belongs(p, { world }), `${slot}/${id}`).toBe(true);
        for (const other of others) expect(belongs(p, { world: other }), `${slot}/${id} in ${other}`).toBe(false);
      }
    }
    const part = cat.slots.find((s) => s.id === 'hat')!.parts.find((p) => p.id === 'tophat')!;
    expect(part).toMatchObject({ eras: ['steam', 'machine', 'modern'], cultures: ['europe'], genres: [], themes: ['historic', 'modern'] });
    const norse = describeCatalogue({ world: 'norse' });
    expect(norse).toMatchObject({ theme: null, among: 'The Norse north' });
    expect(norse.slots.find((s) => s.id === 'hat')!.parts.map((p) => p.id)).toEqual(listParts('hat', { world: 'norse' }).map((p) => p.id));
    expect(norse.presets.map((p) => p.name)).toEqual(PRESET_GROUPS.find((g) => g.world === 'norse')!.names);
    expect(catalogueText({ world: 'norse' })).toContain('# Flexoid wardrobe: The Norse north');
    // (starred: it stands)
    expect(catalogueText()).toContain('- norse*: The Norse north (medieval; norse)');
    expect(catalogueText()).toContain('- steppe*: Riders of the steppe (medieval, renaissance; steppe)');
    // (a star: it stands on a wardrobe of its own, which every world does)
    for (const w of WORLD_IDS) expect(catalogueText()).toContain(`- ${w}*: `);
    const schema = configSchema({ world: 'eastasia' }, { colors: 'none' }) as { properties: { parts: { properties: Record<string, { enum: string[] }> } } };
    expect(schema.properties.parts.properties.hat.enum).toEqual([...listParts('hat', { world: 'eastasia' }).map((p) => p.id), 'none']);
    expect(validateConfig({ parts: { hat: 'tricorn', top: 'kimono', bottom: 'hakama' } }, { world: 'eastasia' }).changes.map((c) => c.path)).toEqual(['parts.hat']);
  });

  it('lists every preset under one world', () => {
    const names = PRESET_GROUPS.flatMap((g) => g.names);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(Object.keys(PRESETS).sort());
    expect(PRESET_GROUPS.map((g) => g.world)).toEqual(WORLD_IDS.filter((w) => PRESET_GROUPS.some((g) => g.world === w)));
    const astray: string[] = [];
    for (const g of PRESET_GROUPS) {
      expect(g.label).toBe(WORLDS[g.world].label);
      expect(g.theme).toBe(themesOf(WORLDS[g.world].eras)![0]);
      // the piece that makes a preset what it is, on the body, is of its world's time or of its people (the rest may be borrowed)
      for (const name of g.names) {
        const top = worn(PRESETS[name].parts as Record<string, unknown>).find((p) => p.slot === 'top');
        if (!top || !(erasIn(top) || culturesIn(top))) continue;
        const w = WORLDS[g.world];
        if (!(belongs(top, { era: w.eras, genres: 'all' }) || (w.cultures.length > 0 && belongs(top, { culture: w.cultures, genres: 'all' }) && !!culturesIn(top)))) astray.push(`${name} in ${g.world}`);
      }
    }
    // (a handful borrow even that: a boatman of the south seas in a vest, a hero in what no age has worn)
    expect(astray.length, astray.join(', ')).toBeLessThan(6);
  });
});
