import '../src/node';
import { describe, expect, it } from 'vitest';
import { asked, belongs, catalogueText, configSchema, CULTURES, culturesIn, describeCatalogue, ERAS, erasIn, erasOf, filed, filings, GENRES, genresIn, getPart, HISTORIC, listParts, listProps, PartDef, PRESET_GROUPS, PRESETS, randomConfig, randomWardrobe, SLOTS, SlotId, THEMES, themesOf, validateConfig, WALKS, WORLD_IDS, worldHolds, WORLDS } from '../src';

const worn = (parts: Record<string, unknown> = {}): PartDef[] => SLOTS.flatMap((s) => { const x = parts[s] as { id?: string } | string | null; return getPart(s, typeof x === 'string' ? x : x?.id) ?? []; });

describe('worlds', () => {
  it('spells the eras, cultures, genres and worlds as the other libraries of such a world do', () => {
    expect([...ERAS]).toEqual(['prehistoric', 'ancient', 'medieval', 'renaissance', 'sail', 'steam', 'machine', 'modern', 'scifi', 'wasteland']);
    expect([...CULTURES]).toEqual(['europe', 'norse', 'mediterranean', 'nile', 'mideast', 'steppe', 'eastasia', 'southasia', 'southseas', 'africa', 'americas', 'frontier']);
    expect([...GENRES]).toEqual(['fantasy', 'horror']);
    expect(WORLD_IDS).toEqual(['stoneage', 'classical', 'nile', 'firstcities', 'ironage', 'medieval', 'norse', 'fantasy', 'caravan', 'steppe', 'eastasia', 'southasia', 'southseas', 'africa', 'americas', 'renaissance', 'sail', 'frontier', 'gaslight', 'gothic', 'interwar', 'modern', 'scifi', 'wasteland']);
    for (const id of WORLD_IDS) {
      const w = WORLDS[id];
      expect(w.eras.length, id).toBeGreaterThan(0);
      for (const e of w.eras) expect(ERAS, id).toContain(e);
      for (const c of w.cultures) expect(CULTURES, id).toContain(c);
      for (const g of w.genres) expect(GENRES, id).toContain(g);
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
