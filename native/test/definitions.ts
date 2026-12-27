// What the definitions say, field by field: every kind of animal, what animals wear, the clips of each plan, every garment,
// preset, thing and clip. The other areas have what is drawn from them; a label, a word for a model, a mark or a slider that
// is not asked for shows only here. This is Node's half; native/src/test/area_definitions.cpp is the same for the C++, line for
// line. How both are called: native/test/notes.ts. A line is a definition and a key in it one of its fields, so `check` names
// the fields that differ, and `dump` shows the first place in each with what both have there.
//
// It goes through whatever a definition has: a field C++ does not know is told too. Functions are left out, except where
// they only give points (a thing's `spots`, how a cord lies). These count as the same, as C++ has no difference there:
// - a field that is not there, and one that is false, an empty text, list or table (but for `SAID`: no walk of life at all is
//   another thing than any);
// - a field that is not there, and one that has the value it is then taken to have (`USUAL`);
// - a number and a pair of twice that number (a gait's `lift`), an id and a pick of that id with no colours (a breed's `wear`).
// The order of a table's names is told (`{main,trim}`), for the first breed is the usual one and channels are drawn in order;
// the order of a struct's own fields is not, nor what nothing goes by (`LOOSE`).
import '../../src/node';
import '../../src/animals/wear';
import '../../src/animals/wardrobe';
import '../../src/animals/species';
import '../../src/parts/all';
import { CLIP_PLANS } from '../../src/animals/clips';
import { GAITS } from '../../src/animals/gait';
import { ANIMAL_GROUP_LABELS, CLIP_KIND_LABELS, listSpecies, type SpeciesDef, WEAR_SLOT_LABELS, type WearDef, wearFor } from '../../src/animals/types';
import { CLIP_INFO } from '../../src/anim/clips';
import { handlingOf } from '../../src/handling';
import { girthOf } from '../../src/hold';
import { EVERYDAY_PRESETS } from '../../src/parts/everyday';
import { listParts, SLOT_ABOUT, SLOT_LABELS, SLOTS, WALK_ABOUT, WALK_LABELS } from '../../src/parts/types';
import { CULTURE_ABOUT, CULTURE_LABELS, ERA_ABOUT, ERA_LABELS, GENRE_ABOUT, GENRE_LABELS, THEME_LABELS, WORLDS } from '../../src/parts/worlds';
import { PRESET_GROUPS, PRESETS } from '../../src/presets';
import { makeProp } from '../../src/props';
import { DEFS, PROP_KINDS, type PropDef } from '../../src/props/base';
import { area, type Job, type Notes, ordered } from './notes';

/** What a field is where it is not said, by its place without the names in a table and the numbers in a list. */
const USUAL: Record<string, string> = {
  // an animal
  jawOpen: '0', lidShut: '78', 'sliders.def': '1', 'breeds.size': '1', 'fur.len': '0.055', 'fur.gap': '0.013', 'fur.much': '0.34', 'fur.dark': '0.4', 'fur.light': '0.2',
  ...Object.fromEntries(['clips', 'breeds.clips'].flatMap((c) => [[`${c}.tempo`, 'true'], [`${c}.strides`, '0']])),
  // a garment and a thing
  ...Object.fromEntries(['channels', 'wear.channels'].flatMap((c) => [[`${c}.kind`, 'cloth'], [`${c}.opacity`, '1'], [`${c}.ink`, 'true']])), 'hat.hair': 'tuck',
  'cords.out': '0,0,1', 'cords.taper': '1', 'cords.weight': '0', 'cords.stiff': '0', 'cords.drag': '0.35', 'cords.tip': '0', 'cords.tipThick': '0', 'cords.opens.from': '2', 'cords.opens.rate': '9', 'cords.opens.holds': '1',
  'handling.grasps.along': '0,1,0', 'handling.grasps.front': '0,0,1', 'handling.grasps.thick': '0.03', 'handling.grasps.arc': '180', 'handling.seats.turn': '0', 'handling.seats.tuck': '0',
  // a clip
  'tossed.ways.spin': '0',
};
const FILED = ['eras', 'cultures', 'genres'];
/** Lists that say something when they are empty. */
const SAID = new Set(['walks', 'themes', 'ages', 'variants.tags', ...FILED, ...FILED.map((k) => `also.${k}`)]);
/** What is by name, in an order that counts: all other objects have fields. */
const TABLES = new Set([
  'sliders', 'options', 'colors', 'breeds', 'channels', 'wear.channels', ...['', 'breeds.'].flatMap((at) => ['clips', 'clips.marks', 'gaits', 'gaits.beats'].map((k) => at + k)),
  'breeds.body', 'breeds.options', 'breeds.colors', 'breeds.wear', 'breeds.wear.colors', 'under.body', 'under.options', 'keeps', 'variants', 'shape', 'moves', 'cords', 'spots', 'handling.lies', 'handling.spots', 'hands',
]);
/** Tables whose order nothing goes by: that of an animal's clips is told by `has`, that of the hands where each holds another thing of the library (`clipProps`). */
const LOOSE = new Set(['clips', 'breeds.clips', 'hands']);
/** Left behind in two of the starfish's gaits, where the beats were once: nothing reads it. And who else wears what a species brings along: each kind adds itself as it is registered, to the one that all share here and to its own copy in C++ (the line of the wear has all of them). */
const PAST = new Set(['gaits.off', 'wear.for']);
/** What says something by being there, even with nothing in it. */
const THERE = new Set(['hat', 'work', 'world.made', 'cords.opens']);

/** The fields of a definition, each with the lines that tell it. */
class Told {
  private readonly of = new Map<string, string[]>();
  private put(at: string, what: string): void {
    const key = at.split('.')[0], lines = this.of.get(key) ?? [];
    lines.push(`${at} ${what}`), this.of.set(key, lines);
  }
  /** `at`: its place in the definition; `kind`: that without names and numbers; `table`: false for what is in a table itself. */
  tell(at: string, kind: string, v: unknown, table = TABLES.has(kind)): this {
    if (v === undefined || typeof v === 'function' || PAST.has(kind)) return this;
    if (/gaits\.(lift|ahead|flex)$/.test(kind) && typeof v === 'number') v = [v, v];
    if (kind === 'breeds.wear' && typeof v === 'string') v = { id: v };
    if (v === null) this.put(at, 'none');
    else if (Array.isArray(v) && !v.length) SAID.has(kind) && this.put(at, '[]');
    else if (typeof v !== 'object' || (Array.isArray(v) && v.every((x) => typeof x !== 'object'))) {
      const usual = USUAL[kind];
      if (String(v) !== (usual ?? '') && (v !== false || usual)) this.put(at, String(v));
    } else if (Array.isArray(v)) v.forEach((x, i) => this.tell(`${at}.${i}`, kind, x, false));
    else {
      const of = v as Record<string, unknown>, names = Object.keys(of).filter((k) => of[k] !== undefined);
      if (THERE.has(kind)) this.put(at, 'there');
      if (table && names.length && !LOOSE.has(kind)) this.put(at, `{${names}}`);
      for (const k of names) table ? this.tell(`${at}.${k}`, kind, of[k], false) : this.tell(`${at}.${k}`, `${kind}.${k}`, of[k]);
    }
    return this;
  }
  /** Each of its fields. */
  all(def: object): this { for (const [k, v] of Object.entries(def)) this.tell(k, k, v); return this; }
  to(notes: Notes): void { for (const key of [...this.of.keys()].sort()) notes.say(key, this.of.get(key)!.sort()); }
}
const told = (name: string, all: (t: Told) => void): Job => [name, (to) => { const t = new Told(); all(t), t.to(to); }];

function species(s: SpeciesDef): Job {
  return told(`species ${s.id}`, (t) => {
    // (its clips over those of its plan: some say those once more, which makes no difference)
    t.all({ ...s, clips: { ...CLIP_PLANS[s.plan], ...s.clips } });
    // which clips each breed has in the end
    for (const [b, breed] of Object.entries(s.breeds)) t.tell(`has.${b}`, 'has', Object.entries({ ...CLIP_PLANS[s.plan], ...s.clips, ...breed.clips }).filter(([, c]) => c).map(([k]) => k));
  });
}
/** Everything an animal can wear. */
const wears = (): WearDef[] => [...new Set(listSpecies().flatMap((s) => wearFor(s.id)))];
function prop(def: PropDef): Job {
  return told(`prop ${def.id}`, (t) => {
    // (where it only gives points, what a function gives)
    const cords = def.cords && Object.fromEntries(Object.entries(def.cords).map(([k, c]) => [k, { ...c, rest: c.rest && [0, 0.5, 1].map((u) => c.rest!(u)) }]));
    const moves = def.moves && Object.fromEntries(Object.entries(def.moves).map(([k, m]) => [k, { ...m, bends: !!m.shift }]));
    t.all({ ...def, cords, moves, thick: def.thick === undefined ? undefined : girthOf(def.thick), spots: def.spots?.({ hand: 1, body: 1 }), handling: handlingOf(makeProp(def.id)) ?? undefined });
    t.tell('spotsSmall', 'spots', def.spots?.({ hand: 0.8, body: 0.7 }));
  });
}
function preset(name: string): Job {
  const day = EVERYDAY_PRESETS[name], group = PRESET_GROUPS.find((g) => g.names.includes(name));
  return told(`preset ${name}`, (t) => t.all({ config: ordered(PRESETS[name]), theme: day?.theme, walk: day?.walk, about: day?.about, world: group?.world, age: group?.theme, group: group?.label, everyday: !!group?.everyday.includes(name) }));
}

// ---- all of it -------------------------------------------------------------------------------------------------------------
area('definitions', (): Job[] => [
  told('words', (t) => {
    const all: Record<string, Record<string, string>> = {
      animalGroups: ANIMAL_GROUP_LABELS, wearSlots: WEAR_SLOT_LABELS, clipKinds: CLIP_KIND_LABELS, eras: ERA_LABELS, eraAbout: ERA_ABOUT, cultures: CULTURE_LABELS, cultureAbout: CULTURE_ABOUT,
      genres: GENRE_LABELS, genreAbout: GENRE_ABOUT, themes: THEME_LABELS, walks: WALK_LABELS, walkAbout: WALK_ABOUT, slots: SLOT_LABELS, slotAbout: SLOT_ABOUT,
    };
    for (const [k, words] of Object.entries(all)) for (const [id, w] of Object.entries(words)) t.tell(`${k}.${id}`, 'word', w);
    t.tell('propKinds', 'word', PROP_KINDS);
  }),
  told('worlds', (t) => Object.entries(WORLDS).forEach(([id, w]) => t.tell(id, 'worlds', w))),
  told('gaits', (t) => Object.entries(GAITS).forEach(([k, g]) => t.tell(k, 'gaits', g, false))),
  ...Object.entries(CLIP_PLANS).sort(([a], [b]) => (a < b ? -1 : 1)).map(([plan, clips]) => told(`plan ${plan}`, (t) => { t.tell('names', 'word', Object.keys(clips)); for (const [k, c] of Object.entries(clips)) t.tell(k, 'clips', c, false); })),
  ...listSpecies().map(species),
  ...wears().map((w) => told(`wear ${w.id}`, (t) => t.all(w))),
  ...SLOTS.flatMap((slot) => listParts(slot).map((p) => told(`part ${slot} ${p.id}`, (t) => t.all(p)))),
  ...Object.keys(PRESETS).map(preset),
  ...[...DEFS.values()].map(prop),
  ...Object.entries(CLIP_INFO).map(([n, info]) => told(`clip ${n}`, (t) => { t.all(info), info.hands?.L?.prop && info.hands.R?.prop && info.hands.L.prop !== info.hands.R.prop && t.tell('first', 'word', Object.keys(info.hands)[0]); })),
]);
