// What "Random" draws from: a world, or an era and a culture apart, with or without the genres, for a walk of life or
// for anybody. One filter for the whole page, kept between visits. With nothing set, anything goes with anything.
import {
  asked, belongs, Culture, CULTURE_LABELS, CULTURES, culturesIn, Era, ERA_LABELS, ERAS, filings, Genre, GENRE_LABELS, GENRES, genresIn, labelOf, listParts, listProps, PartDef, presetGroupsIn, randomConfig,
  Setting, SLOTS, Walk, WALK_LABELS, WALKS, WORLD_IDS, worldHolds, WorldId, WORLDS,
} from '../../src';
import type { Actor } from './actor';
import { choice } from './lists';
import type { Item, Menu } from './ui';

interface Filter {
  world: WorldId | null;
  /** An era or a culture asked beside the world takes the place of the world's own. */
  era: Era | null;
  culture: Culture | null;
  genres: Genre[];
  walk: Walk | null;
}
const KEY = 'flexoid-random-1';
const NONE: Filter = { world: null, era: null, culture: null, genres: [], walk: null };
const within = <T>(x: unknown, all: readonly T[]): T | null => (all.includes(x as T) ? (x as T) : null);
function kept(): Filter {
  try {
    const f = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { world: within(f.world, WORLD_IDS), era: within(f.era, ERAS), culture: within(f.culture, CULTURES), genres: GENRES.filter((g) => f.genres?.includes?.(g)), walk: within(f.walk, WALKS) };
  } catch {
    return { ...NONE };
  }
}
export const filter: Filter = kept();
function set(change: Partial<Filter>): void {
  Object.assign(filter, change);
  try {
    localStorage.setItem(KEY, JSON.stringify(filter));
  } catch {
    // (a page with nowhere to keep it still works)
  }
}

/** What the filter asks the library for; null with nothing set. */
export function setting(f: Filter = filter): Setting | null {
  return f.world || f.era || f.culture || f.genres.length ? { world: f.world, era: f.era, culture: f.culture, genres: f.genres } : null;
}
/** The filter in a few words, for a button or a row. */
export function filterLabel(): string {
  const s = setting();
  const where = !s ? '' : filter.world && !filter.era && !filter.culture ? WORLDS[filter.world].label : labelOf({ ...s, genres: [] });
  const story = filter.genres.filter((g) => !filter.world || filter.era || filter.culture || !(WORLDS[filter.world].genres as readonly Genre[]).includes(g)).map((g) => GENRE_LABELS[g].toLowerCase());
  return [where, ...story, filter.walk ? WALK_LABELS[filter.walk].toLowerCase() : ''].filter(Boolean).join(', ') || 'Anything';
}

const parts = (s: Setting | null): PartDef[] => SLOTS.flatMap((slot) => listParts(slot, s));
/** How much the library holds for a setting: parts to wear, ready-made people, things to hold. */
export function holds(s: Setting | null = setting()): { parts: number; presets: number; things: number } {
  return { parts: parts(s).length, presets: presetGroupsIn(s).reduce((n, g) => n + g.names.length, 0), things: listProps({ among: s }).length };
}
const count = (s: Setting | null, things = true) => {
  const h = holds(s);
  return `${h.parts} parts · ${h.presets} people${things ? ` · ${h.things} things` : ''}`;
};

let seed = Math.floor(Math.random() * 1e6);
/** A new character from what the filter leaves: each drawn from one world, and where the world has every culture in it, from one of them. */
export function randomise(actor: Actor): void {
  actor.setConfig(randomConfig(++seed, { ...(setting() ?? {}), ...(filter.walk ? { walk: filter.walk } : {}) }));
}
/** A new character from the whole library, whatever the filter says: a tricorn on a samurai, if it comes to that. */
export function anything(actor: Actor): void {
  actor.setConfig(randomConfig(++seed));
}

/** The rows that set the filter. `changed` redraws what shows it. */
export function filterMenu(actor: Actor, changed: () => void): Menu {
  const put = (c: Partial<Filter>) => (set(c), changed());
  const s = setting();
  const w = filter.world ? WORLDS[filter.world] : null;
  // an era or a culture is counted with everything else as it is set now
  const withEra = (era: Era | null): Setting => ({ world: filter.world, era, culture: filter.culture, genres: filter.genres });
  const withCulture = (culture: Culture | null): Setting => ({ world: filter.world, era: filter.era, culture, genres: filter.genres });
  const eras = asked(withCulture(null))?.eras ?? [];
  /** The parts that are the dress of a culture, in the eras asked. */
  const ownOf = (c: Culture) => parts({ era: [...eras], culture: c, genres: filter.genres }).filter((p) => filings(p).some((f) => f.cultures?.includes(c) && belongs(f, { era: [...eras], genres: 'all' }))).length;
  const more = (g: Genre) => parts({ ...(s ?? {}), genres: [...new Set([...filter.genres, g])] }).filter((p) => genresIn(p)?.includes(g)).length;
  const items: Item[] = [
    { kind: 'head', label: `${filterLabel()}: ${count(s)}` },
    { kind: 'do', label: 'Random from this', run: () => randomise(actor) },
    {
      kind: 'pick',
      label: 'World',
      value: w ? w.label : 'Any',
      step: (d) => put({ world: [null, ...WORLD_IDS][([null, ...WORLD_IDS].indexOf(filter.world) + d + WORLD_IDS.length + 1) % (WORLD_IDS.length + 1)], era: null, culture: null, genres: [] }),
      list: () => [
        { label: `Any  ·  ${count(null, false)}`, current: !filter.world, pick: () => put({ world: null, era: null, culture: null, genres: [] }) },
        ...[true, false].flatMap((standing) => [
          { label: standing ? 'With a wardrobe of their own' : 'Mostly in what anyone wears', head: true },
          ...WORLD_IDS.filter((id) => worldHolds(id).standing === standing).map((id) => ({
            label: `${WORLDS[id].label}  ·  ${count({ world: id }, false)}${standing ? '' : ` · ${worldHolds(id).own} its own`}`,
            current: filter.world === id,
            // a world is its own eras, cultures and genres: what was set apart goes
            pick: () => put({ world: id, era: null, culture: null, genres: [...WORLDS[id].genres] }),
          })),
        ]),
      ],
    },
    choice<Era | null>('Era', [null, ...ERAS], filter.era, (era) => put({ era }), (e) => (e ? `${ERA_LABELS[e]}  ·  ${parts(withEra(e)).length} parts` : w ? `As the world: ${w.eras.map((x) => ERA_LABELS[x]).join(', ')}` : 'Any')),
    choice<Culture | null>('Culture', [null, ...CULTURES], filter.culture, (culture) => put({ culture }), (c) => (c ? `${CULTURE_LABELS[c]}  ·  ${ownOf(c)} its own` : w?.cultures.length ? `As the world: ${w.cultures.map((x) => CULTURE_LABELS[x]).join(', ')}` : 'Any, one to a person')),
    // (with nothing else set everything is in already, fantasy and horror with it)
    ...(s ? GENRES : []).map((g): Item => ({ kind: 'toggle', label: `${GENRE_LABELS[g]}  ·  ${more(g)} more`, on: filter.genres.includes(g), flip: () => put({ genres: filter.genres.includes(g) ? filter.genres.filter((x) => x !== g) : [...filter.genres, g] }) })),
    choice<Walk | null>('Walk of life', [null, ...WALKS], filter.walk, (walk) => put({ walk }), (x) => (x ? WALK_LABELS[x] : 'Anybody, any body')),
    { kind: 'do', label: 'Clear the filter', run: () => put({ ...NONE }) },
    { kind: 'do', label: 'Random from everything', value: 'whatever is set here', run: () => anything(actor) },
  ];
  return { title: 'Random from', items };
}

/** The dress of the filter's cultures alone, for a world that has them: what a row of the outfit can say is "its own". */
export const ownIn = (p: PartDef): boolean => {
  const a = asked(setting());
  return !!a?.cultures.length && !!culturesIn(p)?.some((c) => a.cultures.includes(c));
};
