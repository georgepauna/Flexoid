// What is said and drawn by lot, where the fingerprints (scripts/dev/prints.ts) have a few people only: chance in every theme,
// world, time, walk of life and build, new colours for a person, the catalogue with its text and its schemas, configs that a
// language model got wrong and what is made of them, letters, the studio's light, and what the library asks of its host.
// This is Node's half; native/src/test/area_words.cpp is the same for the C++, line for line. How both are called: native/test/notes.ts.
//
// Two things differ on purpose and are not held against each other: the style "toString", which TypeScript takes by mistake
// for one of its styles, and the order in which the few words of a piece or a limb are written (`inOrder`).
import { type Color, Mesh, type MeshBasicMaterial, PMREMGenerator, Raycaster, Scene, Vector3 } from 'three';
import '../../src/node';
import '../../src/parts/all';
import { catalogueText, configSchema, describeCatalogue, type SchemaOptions, validateConfig, wornParts, worldHolds } from '../../src/catalogue';
import { type FlexoidConfig, SKIN_TONES } from '../../src/config';
import { BODY_PARAMS } from '../../src/core/params';
import { bytesOf as bytesOfHost, textOf as textOfHost } from '../../src/host';
import { unmarked } from '../../src/letters';
import { listParts, SLOTS, type SlotId, WALKS } from '../../src/parts/types';
import { type Among, CULTURES, ERAS, GENRES, THEMES, WORLD_IDS } from '../../src/parts/worlds';
import { PRESETS } from '../../src/presets';
import { randomConfig, randomFace, randomFeatures, randomMissing, randomPerson, randomWardrobe, recolor, rng } from '../../src/random';
import { studio } from '../../src/studio';
import { anySeed, atOnce, bytesOf, complain, complaints, later, nextTurn, now, setClock, shake, soon, textOf, turn } from '../stand/host';
import { area, comes, type Job, Log, type Notes, pick } from './notes';

type Chance = () => number;
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const json = JSON.stringify;
/** JSON with the names of each object in order but for the parts, which lie over each other as they stand, and without what is empty. */
function inOrder(v: Json, stay = false): string {
  if (Array.isArray(v)) return `[${v.map((x) => inOrder(x)).join()}]`;
  if (!v || typeof v !== 'object') return json(v);
  return `{${(stay ? Object.keys(v) : Object.keys(v).sort()).map((k) => [k, inOrder(v[k], k === 'parts')]).filter(([, x]) => x !== '{}').map(([k, x]) => `${k}:${x}`).join()}}`;
}
const ordered = (v: unknown): string => inOrder(JSON.parse(json(v)));
/** `n` people from a seed on, five a key. */
function people(to: Notes, from: number, n: number, who: (seed: number) => unknown): void {
  for (let i = from; i < from + n; i += 5) to.say(`from${i}`, [0, 1, 2, 3, 4].map((k) => json(who(i + k))));
}

// ---- by chance -------------------------------------------------------------------------------------------------------------
function dice(to: Notes): void {
  to.say('rng', [0, 1, 7, -3, 4294967295, 123456789012].map((seed) => { const r = rng(seed); return [r(), r(), r(), r()]; }));
  for (let i = 1; i <= 60; i += 10) to.say(`faces${i}`, Array.from({ length: 10 }, (_, k) => [json(randomFace(i + k)), json(randomFace(i + k, undefined, 0.4)), randomFeatures(i + k), randomFeatures(i + k, 'feminine')]));
  to.say('wardrobes', Array.from({ length: 40 }, (_, i) => {
    const a = randomWardrobe(i, i % 4 ? { era: ['medieval', 'sail'], culture: i % 3 ? undefined : 'norse', genres: i % 2 ? 'all' : undefined } : i % 8 ? { theme: 'scifi' } : {});
    return a ? [a.eras.join(), a.cultures.join(), a.genres === 'all' ? 'all' : a.genres.join(), a.own === undefined ? 'any' : a.own ?? 'none'] : ['nothing'];
  }));
  to.say('missing', Array.from({ length: 60 }, (_, i) => { const m = randomMissing(i, { missing: true, theme: THEMES[i % 6] }); return m ? [ordered(m.missing), json(m.parts)] : ['nobody']; }));
}
const BUILDS = ['slight', 'heavy', 'heroic', 'nonsense'], KINDS = ['hawk', 'round', 'none such'];
const chances = (): Job[] => [
  ['dice', dice],
  ...[201, 241, 281, 321, 361, 401, 441, 481].map((from): Job => [`anyone ${from}`, (to) => people(to, from, 40, (i) => randomConfig(i))]),
  ...THEMES.map((theme): Job => [`theme ${theme}`, (to) => {
    people(to, 11, 10, (i) => randomConfig(i, { theme }));
    for (const age of ['child', 'adult', 'elder'] as const) for (const frame of ['masculine', 'feminine'] as const) to.say(`${age}-${frame}`, [1, 2, 3, 4].map((i) => json(randomPerson(i, { theme, age, frame }))));
  }]),
  ...WORLD_IDS.map((world): Job => [`world ${world}`, (to) => { people(to, 11, 10, (i) => randomConfig(i, { world })); for (const walk of WALKS) to.say(walk, json(randomConfig(101, { walk, world })), json(randomConfig(102, { walk, world }))); }]),
  ...ERAS.map((era): Job => [`era ${era}`, (to) => { for (const culture of CULTURES) to.say(culture, json(randomConfig(1, { era, culture })), json(randomConfig(2, { era, culture }))); }]),
  ...WALKS.map((walk): Job => [`walk ${walk}`, (to) => people(to, 1, 30, (i) => randomPerson(i, { walk }))]),
  ['genres', (to) => people(to, 1, 30, (i) => randomConfig(i, { era: ['medieval', 'renaissance'], genres: i % 3 ? GENRES[i % 2] : 'all' }))],
  ['builds', (to) => people(to, 1, 30, (i) => randomConfig(i, { build: BUILDS[i % 4], features: KINDS[i % 3] } as object))],
  ['limbs', (to) => {
    people(to, 1, 60, (i) => randomConfig(i, { missing: true, ...(i % 2 ? { theme: THEMES[i % 6] } : { walk: WALKS[i % 8] }) }));
    people(to, 101, 20, (i) => randomConfig(i, { missing: { leg: i % 2 ? 'L' : 'R', legAt: i % 3 ? 'shin' : 'thigh' } }));
  }],
  // every third person of the presets in other colours
  ...blocks(Object.keys(PRESETS).filter((_, i) => i % 3 === 0), 25).map((names, b): Job => [`recolour ${b}`, (to) => blocks(names, 5).forEach((some, k) => to.say(`from${k * 5}`, some.map((n, i) => ordered(recolor(PRESETS[n], b * 25 + k * 5 + i)))))]),
];
function blocks<T>(all: readonly T[], n: number): T[][] { return Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n)); }

// ---- the catalogue ---------------------------------------------------------------------------------------------------------
const AMONG: [string, Among | undefined][] = [
  ['all', undefined], ...THEMES.map((t): [string, Among] => [t, t]), ...WORLD_IDS.map((w): [string, Among] => [`in-${w}`, { world: w }]),
  ['sail-europe', { era: 'sail', culture: 'europe' }], ['frontier', { culture: 'frontier' }], ['fantasy', { era: 'medieval', genres: ['fantasy'] }],
];
function catalogue(to: Notes, name: string, among: Among | undefined, i: number): void {
  to.say('described', json(describeCatalogue(among))), to.say('text', catalogueText(among));
  // (every way of a schema for some of them, for each of the others two)
  let k = 0;
  for (const colors of ['none', 'main', 'all'] as const) for (const parts of ['slots', 'list', 'union'] as const) for (const more of [false, true]) {
    const how: SchemaOptions = { colors, parts, ...(more ? { limbs: true, sliders: ['height', 'waist', 'nails'] } : {}) };
    if (i % 12 === 1 || k++ % 9 === i % 9) to.say(`${colors}-${parts}${more ? '-more' : ''}`, json(configSchema(among, how)));
  }
}

// ---- configs that are wrong ------------------------------------------------------------------------------------------------
const JUNK: Json[] = [null, '', ' ', 'none', 'None', 7, -1, 0, 1.5, 99, true, false, [], {}, [1, 'a'], { id: 'x' }, 'nonsense', '#abc', '#ABCDEF', 'abcdef', '#12', 'L', 'left', 'Right', 'shin', 'HERO-IC', 'Adult', 'realistic', 'inked', 'worn', 'Worn', 'open', 'smile', { shape: 0.5, surface: 2, odd: 1, lines: 'x' }, { shape: 'x' }];
const TINTS: Json[] = ['#aabbcc', '#AbC', 'fff', '', null, 'red', 5, '#123456'], STATES: Json[] = ['pristine', 'worn', 'torn', '', 'Torn', 3, null];
const YES: Json[] = [true, false, false, 'no', null], SLOTTED: string[] = [...SLOTS, 'Hat', 'shoe'];
/** The words of a config that are one word each, and what may stand there. */
const WORDS: [string, Json[]][] = [
  ['age', ['child', 'Adult', 'elder ']], ['build', ['slight', 'he-roic', 'fat']], ['frame', ['masculine', 'FEMININE']], ['features', ['hawk', 'nose']], ['condition', ['worn', 'torn', 'Torn']],
  ['style', ['inked', 'cartoon', 0.35, 2, -1, { shape: 0.2, lines: 3 }]], ['caricature', [true, true, false]], ['leftHanded', [true, false]], ['detail', [1, 0.1, 3, 0.77]],
];
const PALETTE: Json[] = [...SKIN_TONES.slice(0, 3), '#ABC', 'aBcDeF', ' #123456 ', 'blue', 4, '', '#1234567'], FACES: Json[] = ['none', 'light', 'smile', 'soft', 'round', 'plain', 'full', '', 5];
const LIMBS: [string, Json[]][] = [['leg', ['L', 'left', 'R', 'none', 'x']], ['legAt', ['shin', 'THIGH', 'left', '']], ['hand', ['R', 'right', 'l', 3]], ['handAt', ['wrist', 'fore arm', 'x']], ['odd', [1]]];

function piece(r: Chance, slot: string, list: boolean): Json {
  const home = listParts((SLOTS as readonly string[]).includes(slot) ? (slot as SlotId) : 'hat'), p = pick(r, comes(r, 0.9) ? home : listParts(pick(r, SLOTS)));
  const id = comes(r, 0.15) ? p.label : pick(r, [p.id, p.id, p.id, p.id.toUpperCase(), `${p.id[0].toUpperCase()}-${p.id.slice(1)}`, ` ${p.id}`]);
  if (!list && comes(r, 0.4)) return comes(r, 0.1) ? pick(r, JUNK) : id;
  const e: Record<string, Json> = {};
  if (list) e.slot = comes(r, 0.85) ? slot : pick(r, [...SLOTTED, ...JUNK]);
  e.id = id;
  if (comes(r, 0.6)) {
    const c: Record<string, Json> = {};
    for (const ch of Object.keys(p.channels)) if (comes(r, 0.7)) c[ch] = pick(r, TINTS);
    if (comes(r, 0.2)) c.odd = '#123456';
    e.colors = comes(r, 0.1) ? pick(r, JUNK) : c;
  }
  if (comes(r, 0.3)) e.condition = pick(r, STATES);
  if (comes(r, 0.4)) e.variant = pick(r, [...Object.keys(p.variants ?? {}), 'odd', '', 4]);
  if (comes(r, 0.4)) {
    const c: Record<string, Json> = {};
    for (const [k, s] of Object.entries(p.shape ?? {})) if (comes(r, 0.8)) c[k] = pick(r, [s!.min, s!.max, s!.base, s!.min - 1, s!.max + 0.333, (s!.min + s!.max) / 2.03, 'x', null]);
    if (comes(r, 0.2)) c.odd = 1;
    e.shape = comes(r, 0.1) ? pick(r, JUNK) : c;
  }
  if (comes(r, 0.3)) e.filled = pick(r, YES);
  if (comes(r, 0.3)) e.mirror = pick(r, YES);
  if (comes(r, 0.1)) e.odd = pick(r, JUNK);
  return e;
}
/** A config with something wrong in most of what it says. */
function broken(r: Chance): Json {
  const c: Record<string, Json> = {};
  /** Some of the words, each now and then with what it cannot be. */
  const some = (name: string, much: number, odds: number, words: [string, Json[]][]) => {
    if (!comes(r, much)) return;
    const all: Record<string, Json> = {};
    for (const [k, w] of words) if (comes(r, odds)) all[k] = pick(r, w);
    c[name] = comes(r, 0.1) ? pick(r, JUNK) : all;
  };
  for (const [k, words] of WORDS) if (comes(r, 0.4)) c[k] = pick(r, comes(r, 0.15) ? JUNK : words);
  some('body', 0.5, 0.2, [...BODY_PARAMS.map((p): [string, Json[]] => [p.key, [p.min, p.max, p.def, p.min - 0.5, p.max + 0.123, -1, 'x', null, (p.min + p.max) / 1.97]]), ['odd', [1]]]);
  some('colors', 0.5, 0.4, ['skin', 'hair', 'eyes', 'brows', 'mouth', 'nails', 'teeth'].map((k) => [k, PALETTE]));
  some('face', 0.5, 0.4, ['lines', 'mouth', 'brows', 'eyes', 'stubble', 'lashes', 'nose'].map((k) => [k, FACES]));
  some('missing', 0.4, 0.5, LIMBS);
  if (comes(r, 0.95)) {
    const slots = SLOTTED.filter(() => comes(r, 0.5));
    if (comes(r, 0.4)) c.parts = [...slots, ...slots.slice(0, 2)].map((s) => (comes(r, 0.05) ? pick(r, JUNK) : piece(r, s, true)));
    else if (comes(r, 0.05)) c.parts = pick(r, JUNK);
    else c.parts = Object.fromEntries(slots.map((s) => [s, piece(r, s, false)]));
  }
  if (comes(r, 0.1)) c.odd = pick(r, JUNK);
  return c;
}
/** What is made of them, among all and among some by turns: put right once, and nothing to put right the second time. */
function repair(to: Notes, from: number, inputs: Json[]): void {
  const config = new Log(), changes = new Log(), worn = new Log(), again = new Log();
  inputs.forEach((c, k) => {
    const i = from + k, among = i % 2 ? AMONG[i % AMONG.length][1] : undefined, v = validateConfig(JSON.parse(json(c)), among);
    config.add(ordered(v.config)), changes.add(json(v.changes)), worn.add(ordered(wornParts(v.config))), again.add(json(validateConfig(v.config, among).changes));
  });
  to.say('given', inputs.map(ordered)), to.say('config', config), to.say('changes', changes), to.say('worn', worn), to.say('again', again);
}
const repairs = (): Job[] => [
  ['repair junk', (to) => repair(to, 0, JUNK)],
  ...blocks(Object.values(PRESETS).filter((_, i) => i % 5 === 0), 20).map((some, b): Job => [`repair presets ${b}`, (to) => repair(to, b * 20, some as Json[])]),
  ...[0, 1, 2, 3, 4].map((b): Job => [`repair people ${b}`, (to) => repair(to, b * 20, Array.from({ length: 20 }, (_, i) => randomConfig(b * 20 + i, i % 3 ? {} : { missing: true }) as Json))]),
  ...Array.from({ length: 100 }, (_, b): Job => [`repair ${b}`, (to) => { const r = rng(1000 + b); repair(to, b * 20, Array.from({ length: 20 }, () => broken(r))); }]),
];

// ---- letters, light and the host -------------------------------------------------------------------------------------------
function letters(to: Notes): void {
  let all = '';
  for (let c = 1; c < 0x3000; c++) all += String.fromCharCode(c);
  const texts = [all, 'Zażółć gęślą jaźń', 'ß é 😀 Ångström', '', 'かが한글', 'e\u0301'];
  to.say('unmarked', texts.map(unmarked));
  to.say('bytes', texts.map((s) => [bytesOf(s), textOf(bytesOf(s)), bytesOfHost(s).length, textOfHost(bytesOfHost(s))]));
}
/** Where it is light in the studio that src/studio.ts puts up, asked of three.js: it is taken as it is handed over to be made a picture of. */
function light(to: Notes): void {
  let scene = new Scene();
  const was = PMREMGenerator.prototype.fromScene;
  PMREMGenerator.prototype.fromScene = (s) => { scene = s; throw new Error('taken'); };
  try { studio(null!); } catch (e) { if ((e as Error).message !== 'taken') throw e; } finally { PMREMGenerator.prototype.fromScene = was; }
  scene.updateMatrixWorld(true);
  // (the walls are a shader there)
  const lamps = scene.children.filter((o) => ((o as Mesh).material as MeshBasicMaterial).isMeshBasicMaterial), N = 6000;
  const rise = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const wall = (y: number) => mix([0.24, 0.21, 0.185], mix([0.2, 0.19, 0.18], [0.3, 0.31, 0.33], rise(-0.2, 0.9, y)), rise(-0.35, -0.1, y));
  let log = new Log();
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * i + 1) / N, s = Math.sqrt(1 - y * y), a = i * 2.399963229728653, d = new Vector3(s * Math.cos(a), y, s * Math.sin(a));
    const hit = new Raycaster(new Vector3(), d).intersectObjects(lamps)[0] as { object: Mesh } | undefined, c = hit && ((hit.object.material as MeshBasicMaterial).color as Color);
    log.add(c ? [c.r, c.g, c.b] : wall(y));
    if (i % 1000 === 999) to.say(`${i + 1}`, log), (log = new Log());
  }
}
/** What the library asks of its host, as native/stand/host.ts has it: seeds, a clock, what is put off, what comes later. */
function host(to: Notes): void {
  const seeds = new Log();
  for (const n of [5, -7.5, 0, 123456789012, NaN]) shake(n), seeds.add(anySeed(), anySeed());
  to.say('seeds', seeds);
  let done = '';
  nextTurn(() => { done += 'b', soon(() => (done += 'c')), nextTurn(() => (done += 'e')); }), nextTurn(() => (done += 'd')), soon(() => (done += 'a'));
  turn(), (done += '|'), turn(), turn();
  to.say('turns', done);
  setClock(12.5), complain(new Error('x')), complain(new Error('y'));
  to.say('clock', now(), complaints.splice(0).map((e) => e.message), complaints.splice(0).length);
  let say: (v: number) => void = () => {}, fail: (e: Error) => void = () => {};
  const one = later<number>((d) => (say = d)), two = later<number>((_, f) => (fail = f)), three = atOnce(3), before = [one.done, two.done, three.done];
  say(1), fail(new Error('lost'));
  to.say('later', before, one.done, one.value, two.done, two.error?.message, three.value);
}

// ---- all of it -------------------------------------------------------------------------------------------------------------
area('words', (): Job[] => [
  ['letters', letters],
  ['light', light],
  ['host', host],
  ['holds', (to) => WORLD_IDS.forEach((w) => { const h = worldHolds(w); to.say(w, h.parts, h.own, h.standing); })],
  ...AMONG.map(([name, among], i): Job => [`catalogue ${name}`, (to) => catalogue(to, name, among, i)]),
  ...chances(),
  ...repairs(),
]);
