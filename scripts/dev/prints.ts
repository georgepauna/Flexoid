// The areas of the fingerprints (fingerprints.ts), as jobs that each give a line or more. native/src/test/prints.cpp is the
// same for the C++: a change to what is made here, or to how it is written down, is made there as well.
import type { BufferGeometry, SkinnedMesh } from 'three';
import '../../src/parts/all';
import '../../src/animals/wear';
import '../../src/animals/wardrobe';
import '../../src/animals/species';
import { Animal } from '../../src/animals/Animal';
import { strippedAs } from '../../src/animals/stripped';
import { type AnimalConfig, listSpecies, wearFor } from '../../src/animals/types';
import type { FlexoidConfig } from '../../src/config';
import { Flexoid } from '../../src/Flexoid';
import type { GameArrays, GameData } from '../../src/game/data';
import { listParts, SLOTS, THEMES } from '../../src/parts/types';
import { WORLD_IDS } from '../../src/parts/worlds';
import { PRESETS } from '../../src/presets';
import { PROP_IDS, propPieces } from '../../src/props';
import { randomConfig, rng } from '../../src/random';
import { STYLE_NAMES } from '../../src/style';
import { getTextures } from '../../src/textures';
import { type Data, hash } from './hash';

/** The styles of the dial. (What is drawn by chance goes by their number, so the faceted look is not one of these: it has prints of its own.) */
const DRAWN = STYLE_NAMES.filter((n) => n !== 'faceted');

const line = (name: string, of: Record<string, Data | null | undefined>) => `${name} ${Object.entries(of).filter(([, d]) => d != null).map(([k, d]) => `${k}:${hash(d!)}`).join(' ')}`;
const geometry = (g: BufferGeometry): Data[] => [...Object.entries(g.attributes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, a]) => a.array as Float32Array), g.index!.array as Uint32Array];

/** The same data with every object's names in the order of the alphabet: a preset says the same whatever order it is written in. */
const ordered = (v: unknown): unknown => (Array.isArray(v) ? v.map(ordered) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, w]) => [k, ordered(w)])) : v);

/** The lines of a game build. */
function person(at: string, d: GameData): string[] {
  const mesh = (what: string, a: GameArrays | null) => (a ? [line(`${at} ${what}`, { position: a.position, normal: a.normal, uv: a.uv, inkId: a.inkId, color: a.color, skinIndex: a.skinIndex, skinWeight: a.skinWeight, index: a.index, ...Object.fromEntries((['shapes', 'turns', 'tints'] as const).filter((k) => a[k]).map((k) => [k, hash(...Object.entries(a[k]!).flat())])) })] : []);
  return [line(at, { skeleton: d.source!.skeleton, atlas: d.atlas, made: d.made, glow: d.glow, relief: d.relief, stuff: d.stuff, carry: JSON.stringify(d.carry ?? null) }), ...mesh('opaque', d.opaque), ...mesh('face', d.face), ...mesh('glass', d.glass), ...(d.things ?? []).flatMap((t) => mesh(t.id, t.arrays))];
}
/** The line of an animal: its flesh, its coat's picture, every mesh. */
function beast(name: string, config: AnimalConfig): string {
  const a = new Animal(config), { skin } = a.inside, meshes: Data[] = [], coats: Data[] = [];
  a.object.traverse((o) => { const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return; meshes.push(m.name, ...geometry(m.geometry)); const map = (m.material as { map?: { name: string; image: { data: Uint8Array } } | null }).map; if (map?.name === 'coat') coats.push(map.image.data); });
  const at = line(name, { position: skin.pos, normal: skin.nor, index: skin.idx, skinIndex: skin.si, skinWeight: skin.sw });
  a.dispose();
  return `${at} meshes:${hash(...meshes)}${coats.length ? ` coat:${hash(...coats)}` : ''}`;
}

/** Each area as jobs, a line or more each, so that shares of it can be made side by side. */
export const AREAS: Record<string, (want?: (name: string) => boolean) => (() => string[])[]> = {
  // JavaScript's own functions, over numbers from near nothing to a few thousand: where these differ nothing else can agree
  maths: () => {
    // (the numbers themselves by multiplying alone, or they would differ first)
    const N = 200000, r = rng(1), to = (sizes: number[]) => Array.from({ length: N }, () => (r() - 0.5) * sizes[Math.floor(r() * sizes.length)]);
    const xs = to([1e-4, 1e-2, 1, 8, 100, 2000]), ys = to([0.1, 1, 6, 30]), unit = xs.map(() => r() * 2 - 1);
    const of: Record<string, (x: number, y: number, u: number) => number> = {
      sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: (_x, _y, u) => Math.asin(u), acos: (_x, _y, u) => Math.acos(u), atan: Math.atan, atan2: (x, y) => Math.atan2(x, y),
      exp: (_x, y) => Math.exp(y), log: (x) => Math.log(Math.abs(x)), pow: (x, y) => Math.pow(Math.abs(x), y), cbrt: Math.cbrt, tanh: Math.tanh, sqrt: (x) => Math.sqrt(Math.abs(x)),
      hypot2: (x, y) => Math.hypot(x, y), hypot3: (x, y, u) => Math.hypot(x, y, u), round: Math.round, fround: (x) => Math.fround(x),
    };
    return [() => [line('inputs', { x: xs, y: ys, u: unit })], ...Object.entries(of).map(([name, f]) => () => [line(name, { out: xs.map((x, i) => f(x, ys[i], unit[i])) })])];
  },
  // what is there, in the order it is registered, and what chance makes of it
  configs: () => [
    () => SLOTS.map((s) => line(`slot ${s}`, { ids: listParts(s).map((p) => p.id).join() })),
    () => [line('props', { ids: PROP_IDS.join() }), line('clips', { ids: Flexoid.animations.join() }), line('species', { ids: listSpecies().map((s) => `${s.id}:${Object.keys(s.breeds)}`).join() }), line('presets', { all: Object.keys(PRESETS).map((name) => name + JSON.stringify(ordered(JSON.parse(JSON.stringify(PRESETS[name]))))).join('\n') })],
    ...Array.from({ length: 200 }, (_, i) => () => [line(`random ${i + 1}`, { json: JSON.stringify(randomConfig(i + 1)) })]),
    ...THEMES.map((theme) => () => [1, 2, 3].map((seed) => line(`random ${seed} theme ${theme}`, { json: JSON.stringify(randomConfig(seed, { theme })) }))),
    ...WORLD_IDS.map((world) => () => [1, 2, 3].map((seed) => line(`random ${seed} world ${world}`, { json: JSON.stringify(randomConfig(seed, { world })) }))),
  ],
  tiles: () =>
    (['cloth', 'camo', 'stripe', 'check', 'braid', 'denim', 'knit', 'felt', 'straw', 'leather', 'rubber', 'metal', 'mail', 'skin', 'hair', 'fur', 'glass', 'plastic', 'eye', 'glow'] as const).flatMap((kind) =>
      [0, 1, 2, 3].map((wear) => () => { const t = getTextures(kind, wear); return t ? [line(`${kind} ${wear}`, { map: t.map.image.data as Uint8Array })] : []; })),
  // game builds, at every level: array by array, so that a difference says where it is
  people: () => Object.keys(PRESETS).filter((_, i) => i % 40 === 0).flatMap((name) => ([0, 1, 2, 3] as const).map((lod) => () => person(`${name} ${lod}`, Flexoid.gameData(PRESETS[name], { lod, face: true }, undefined, 'all')))),
  // what no preset asks for: people drawn by chance in every style, and animals of any breed, shape, coat and age of what they wear
  chance: () => [
    ...Array.from({ length: 96 }, (_, i) => () => {
      const r = rng(9000 + i), style = i % 5 < 4 ? DRAWN[i % 5] : r(), lod = Math.floor(r() * 4) as 0 | 1 | 2 | 3, own = r() < 0.7, how = { lod, face: r() < 0.8, ...(own ? {} : { atlas: [1024, 512, 256, 256][lod] }) };
      // (what is refused, as an atlas that is too small, has to be refused by both)
      const things = r() < 0.6 ? 'all' : [];
      try { return person(`somebody ${i} ${lod}`, Flexoid.gameData({ ...randomConfig(5000 + i), style }, how, undefined, things)); } catch (e) { return [line(`somebody ${i} ${lod}`, { refused: (e as Error).message })]; }
    }),
    ...Array.from({ length: 64 }, (_, i) => () => {
      const r = rng(7000 + i), of = <T>(all: T[]): T => all[Math.floor(r() * all.length)], s = of(listSpecies()), things = wearFor(s.id);
      const config: AnimalConfig = { species: s.id, breed: of(Object.keys(s.breeds)), size: 0.8 + r() * 0.5, seed: i, detail: 0.3 + r() * 0.3, style: of(DRAWN), worn: Math.floor(r() * 4), wear: {} };
      config.body = Object.fromEntries(Object.entries(s.sliders).filter(() => r() < 0.4).map(([k, d]) => [k, d.min + r() * (d.max - d.min)]));
      if (s.options) config.options = Object.fromEntries(Object.entries(s.options).filter(() => r() < 0.4).map(([k, o]) => [k, of(o.values)]));
      if (s.patterns && r() < 0.5) config.pattern = of(s.patterns);
      for (let n = 0; n < 2 && things.length; n++) { const w = of(things); config.wear![w.slot] = w.id; }
      return [beast(`${i} ${s.id} ${config.breed}`, config)];
    }),
  ],
  // every part by itself on the usual body, as the full build has it, and the body as the part leaves it
  parts: (want = () => true) => SLOTS.flatMap((slot) => listParts(slot).filter((p) => want(`${slot} ${p.id} `)).map((p) => () => {
    const f = new Flexoid({ parts: { [slot]: p.id } } as FlexoidConfig, { faceResolution: 64 }), of: Record<string, Data[]> = {};
    f.object.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh) (of[m.name.startsWith(`${slot}_`) ? m.name.slice(slot.length + 1) : 'rest'] ??= []).push(m.name, ...geometry(m.geometry)); });
    f.dispose();
    return [`${slot} ${p.id} ${Object.entries(of).map(([k, all]) => `${k}:${hash(...all)}`).join(' ')}`];
  })),
  clips: () => ([['usual', {}], ['child', { age: 'child' }]] as [string, FlexoidConfig][]).flatMap(([who, config]) => {
    let f: Flexoid | null = null;
    return Flexoid.animations.map((name) => () => { const c = (f ??= new Flexoid(config, { faceResolution: 64 })).clipData([name])[0]; return [line(`${who} ${name}`, { tracks: c.tracks.join(), keys: c.keys, times: c.times, values: c.values })]; });
  }),
  props: () => PROP_IDS.map((id) => () => { const all = propPieces(id); return [`${id} ${all.map((p) => `${p.part ? `${p.part}/` : ''}${p.channel}:${hash(...geometry(p.geometry))}`).join(' ')}`]; }),
  // the first breed of every kind: its flesh, its coat's picture, every mesh; and that without its hide or its feathers
  animals: () => listSpecies().flatMap((s) => { const breed = Object.keys(s.breeds)[0]; return [false, ...(strippedAs(s) ? [true] : [])].map((stripped) => () => [beast(`${s.id} ${breed}${stripped ? ' stripped' : ''}`, { species: s.id, breed, detail: 0.4, ...(stripped ? { stripped } : {}) })]); }),
};
