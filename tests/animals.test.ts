import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { SkinnedMesh } from 'three';
import '../src/node';
import { Animal, type AnimalConfig, ANIMAL_GROUPS, CLIP_KINDS, CLIP_PLANS, exportAnimal, getSpecies, getWear, listSpecies, WEAR_SLOTS, wearFor } from '../src/animals';

const meshes = (a: Animal): SkinnedMesh[] => { const out: SkinnedMesh[] = []; a.object.traverse((o) => (o as SkinnedMesh).isSkinnedMesh && out.push(o as SkinnedMesh)); return out; };
const at = (m: SkinnedMesh) => m.geometry.getAttribute('position').array;
const HEX = /^#[0-9a-f]{6}$/i;

describe('animals', () => {
  it('has every species that is written, and each says what it is', () => {
    const files = readdirSync('src/animals/species').filter((f) => f !== 'index.ts').map((f) => f.replace('.ts', ''));
    expect(listSpecies().map((s) => s.id).sort()).toEqual(files.sort());
    for (const s of listSpecies()) {
      expect(ANIMAL_GROUPS, s.id).toContain(s.group);
      expect(CLIP_PLANS[s.plan], `${s.id}: plan`).toBeDefined();
      expect(s.about.length, `${s.id}: about`).toBeGreaterThan(10);
      expect(Object.keys(s.breeds).length, `${s.id}: breeds`).toBeGreaterThanOrEqual(4);
      for (const [k, c] of Object.entries(s.colors)) expect(c, `${s.id}: ${k}`).toMatch(HEX);
      for (const [id, b] of Object.entries(s.breeds)) {
        const what = `${s.id} ${id}`;
        for (const k of Object.keys(b.body ?? {})) expect(s.sliders, what).toHaveProperty(k);
        for (const [k, v] of Object.entries(b.options ?? {})) expect(s.options?.[k]?.values, `${what}: ${k}`).toContain(v);
        for (const k of Object.keys(b.colors ?? {})) expect(s.colors, what).toHaveProperty(k);
        if (b.pattern) expect(s.patterns, what).toContain(b.pattern);
        for (const w of Object.values(b.wear ?? {})) if (w) expect(wearFor(s.id).map((d) => d.id), what).toContain(typeof w === 'string' ? w : w.id);
      }
    }
  });

  it('has every group gone through by one file', () => {
    const files = readdirSync('tests').filter((f) => f.endsWith('.test.ts')).map((f) => readFileSync(`tests/${f}`, 'utf8')).flatMap((s) => /eachOf\((.*)\)\)/.exec(s)?.[1].match(/\w+/g) ?? []);
    expect(files.sort()).toEqual([...ANIMAL_GROUPS].sort());
  });

  it('has clips and things to wear that say what they are', () => {
    for (const s of listSpecies()) {
      for (const [n, c] of [CLIP_PLANS[s.plan], s.clips, ...Object.values(s.breeds).map((b) => b.clips)].flatMap((c) => Object.entries(c ?? {}))) if (c) (expect(CLIP_KINDS, `${s.id} ${n}`).toContain(c.kind), expect(n).toMatch(/^[A-Z][A-Za-z0-9]*$/));
      for (const w of s.wear ?? []) {
        // (one that is registered twice under a name would take the other's place)
        expect(getWear(w.id).build, `${s.id}: ${w.id}`).toBe(w.build);
        expect(WEAR_SLOTS).toContain(w.slot);
        for (const [ch, look] of Object.entries(w.channels)) expect(look.color, `${w.id} ${ch}`).toMatch(HEX);
      }
    }
  });

  it('is made again from its JSON just as it was', () => {
    const a = new Animal({ species: 'dog', breed: 'husky', size: 1.1, body: { legs: 0.8 }, colors: { eyes: '#334455' }, wear: { neck: 'collar' }, detail: 0.3 }), b = new Animal(JSON.parse(JSON.stringify(a.toJSON())));
    expect(meshes(b).map((m) => m.name)).toEqual(meshes(a).map((m) => m.name));
    meshes(a).forEach((m, i) => expect(at(meshes(b)[i])).toEqual(at(m)));
    expect(meshes(a).some((m) => m.name.startsWith('neck_'))).toBe(true);
  });

  it('is only painted for another colour, and built for another shape', () => {
    const a = new Animal({ species: 'dog', detail: 0.3 }), body = meshes(a)[0].geometry;
    a.play('Walk');
    a.update(0.3);
    a.set({ colors: { coat: '#223344' }, pattern: 'plain' });
    expect(meshes(a)[0].geometry).toBe(body);
    a.set({ body: { legs: 0.6 } });
    expect(meshes(a)[0].geometry).not.toBe(body);
    expect(a.current).toBe('Walk');
    expect(a.leg).toBeLessThan(new Animal({ species: 'dog', detail: 0.3 }).leg * 0.8);
  });

  it('is made from any of its options, whichever breed they are put on', () => {
    // each of these once stopped it: a box has no arms to be held up, only the runner has a second bone in its tail, a quail has no third in its neck, nothing can be tied to a tail that is not there, and there are no studs without plates
    for (const config of [
      { species: 'jellyfish', breed: 'upsidedown', options: { form: 'box' } },
      { species: 'eagle', breed: 'seaeagle', options: { tail: 'streamers' } },
      { species: 'peacock', breed: 'quail', options: { cape: 'ruff' } },
      { species: 'rhino', options: { hide: 'plates' }, body: { folds: 0 } },
      ...['tailbow', 'tailbell', 'tailribbon'].map((tail) => ({ species: 'monkey', breed: 'capuchin', options: { tail: 'none' }, wear: { tail } })),
    ] as AnimalConfig[]) {
      const a = new Animal({ ...config, detail: 0.2 });
      expect(a.inside.skin.idx.length, JSON.stringify(config)).toBeGreaterThan(1000);
      a.dispose();
    }
  });
  it('goes faster on longer legs, and on from a one-shot into what it ends in', () => {
    const small = new Animal({ species: 'dog', size: 0.5, detail: 0.3 }), big = new Animal({ species: 'dog', size: 1.5, detail: 0.3 });
    expect(big.info('Walk').speed).toBeGreaterThan(small.info('Walk').speed * 1.4);
    expect(small.info('Run').speed).toBeGreaterThan(small.info('Walk').speed * 2);
    big.play('LieDown');
    for (let t = 0; t < big.info('LieDown').duration + 0.2; t += 0.05) big.update(0.05);
    expect(big.current).toBe('Lie');
  });

  it('is written to a file with its bones, its coat and its clips', async () => {
    const a = new Animal({ species: 'dog', detail: 0.3, wear: { neck: 'collar' } }), file = await exportAnimal(a, { animations: ['Walk', 'Sit'] });
    // (a GLB: twelve bytes, then the length of the JSON, its kind, and the JSON itself)
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, new DataView(file).getUint32(12, true))));
    expect(doc.animations.map((c: { name: string }) => c.name)).toEqual(['Walk', 'Sit']);
    expect(doc.skins[0].joints.length).toBe(a.skeleton.bones.length);
    expect(doc.meshes.length).toBe(meshes(a).length);
    expect(doc.images.length).toBeGreaterThan(0);
  });

  it('stays out of the library people come from', () => {
    // (`flexoid/animals` is a door of its own: a game with people only is not sent forty animals)
    for (const f of ['index', 'play', 'Flexoid', 'figure']) expect(readFileSync(`src/${f}.ts`, 'utf8')).not.toContain('/animals');
    expect(getSpecies('dog').label).toBe('Dog');
  });
});
