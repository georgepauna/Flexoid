// What "Random" draws from: a world, or an era and a culture apart, with or without the genres, for a walk of life or
// for anybody. One filter for the whole page, kept between visits. With nothing set, anything goes with anything.
import {
  asked, belongs, Culture, CULTURE_LABELS, CULTURES, culturesIn, Era, ERA_LABELS, ERAS, filings, Genre, GENRE_LABELS, GENRES, genresIn, labelOf, listParts, listProps, PartDef, presetGroupsIn, randomConfig,
  Setting, SLOTS, Walk, WALK_ABOUT, WALK_LABELS, WALKS, WORLD_IDS, worldHolds, WorldId, WORLDS,
} from '../../src';
import type { Actor } from './actor';
import { chips } from './lists';
import type { Block, Option, Page } from './ui';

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

let seed = Math.floor(Math.random() * 1e6);
/** A new character from what the filter leaves: each drawn from one world, and where the world has every culture in it, from one of them. */
export function randomise(actor: Actor): void {
  actor.setConfig(randomConfig(++seed, { ...(setting() ?? {}), ...(filter.walk ? { walk: filter.walk } : {}) }));
}
/** A new character from the whole library, whatever the filter says: a tricorn on a samurai, if it comes to that. */
export function anything(actor: Actor): void {
  actor.setConfig(randomConfig(++seed));
}

/** The page that sets the filter. Everything that is listed is narrowed with it: people, clothes, things to hold. */
export function filterPage(actor: Actor, changed: () => void): Page {
  const put = (c: Partial<Filter>) => (set(c), changed());
  const s = setting(), w = filter.world ? WORLDS[filter.world] : null;
  // an era or a culture is counted with everything else as it is set now
  const withEra = (era: Era | null): Setting => ({ world: filter.world, era, culture: filter.culture, genres: filter.genres });
  const eras = asked({ world: filter.world, era: filter.era, culture: null, genres: filter.genres })?.eras ?? [];
  /** The parts that are the dress of a culture, in the eras asked. */
  const ownOf = (c: Culture) => parts({ era: [...eras], culture: c, genres: filter.genres }).filter((p) => filings(p).some((f) => f.cultures?.includes(c) && belongs(f, { era: [...eras], genres: 'all' }))).length;
  const h = holds(s);
  return {
    title: 'Narrow it down',
    blocks: [
      { kind: 'head', label: filterLabel(), note: `${h.parts} things to wear, ${h.presets} people, ${h.things} things to hold. Lists and Surprise me keep to it.` },
      { kind: 'bar', options: [{ label: 'Surprise me', pick: () => randomise(actor) }, { label: 'Clear', off: !s && !filter.walk, pick: () => put({ ...NONE }) }] },
      worlds(put),
      chips<Era | null>('Era', [null, ...ERAS], filter.era, (era) => put({ era }), (e) => (e ? ERA_LABELS[e] : w ? 'As the world' : 'Any'), (e) => (e ? `${parts(withEra(e)).length} things to wear` : undefined)),
      chips<Culture | null>('Culture', [null, ...CULTURES], filter.culture, (culture) => put({ culture }), (c) => (c ? CULTURE_LABELS[c] : w?.cultures.length ? 'As the world' : 'Any, one to a person'), (c) => (c ? `${ownOf(c)} things of its own` : undefined)),
      // (with nothing else set everything is in already, fantasy and horror with it)
      ...(s ? [{ kind: 'chips' as const, label: 'And with it', options: GENRES.map((g) => ({ label: GENRE_LABELS[g], current: filter.genres.includes(g), pick: () => put({ genres: filter.genres.includes(g) ? filter.genres.filter((x) => x !== g) : [...filter.genres, g] }) })) }] : []),
      chips<Walk | null>('Surprise me makes', [null, ...WALKS], filter.walk, (walk) => put({ walk }), (x) => (x ? WALK_LABELS[x] : 'Anybody'), (x) => (x ? WALK_ABOUT[x] : undefined)),
      { kind: 'do', label: 'Surprise me from everything', value: 'whatever is set', run: () => anything(actor) },
    ],
  };
}
/** A world is its own eras, cultures and genres: what was set apart goes. */
const toWorld = (id: WorldId | null): Partial<Filter> => ({ world: id, era: null, culture: null, genres: id ? [...WORLDS[id].genres] : [] });
export const setWorld = (id: WorldId | null): void => set(toWorld(id));
const worlds = (put: (c: Partial<Filter>) => void): Block => ({
  kind: 'chips',
  label: 'World',
  options: [null, ...WORLD_IDS].map((id) => ({ label: id ? WORLDS[id].label : 'Everything', note: id ? `${worldHolds(id).parts} things to wear, ${worldHolds(id).own} its own` : undefined, current: filter.world === id && (!!id || !setting()), pick: () => put(toWorld(id)) })),
});
/** The worlds along the top of a page. */
export const worldStrip = (changed: () => void): Option[] => (worlds((c) => (set(c), changed())) as Extract<Block, { kind: 'chips' }>).options;
/** Who of the ready-made people the filter leaves; null: all of them. */
export function peopleIn(): Set<string> | undefined {
  const s = setting();
  return s ? new Set(presetGroupsIn(s).flatMap((g) => g.names)) : undefined;
}

/** The dress of the filter's cultures alone, for a world that has them: what a row of the outfit can say is "its own". */
export const ownIn = (p: PartDef): boolean => {
  const a = asked(setting());
  return !!a?.cultures.length && !!culturesIn(p)?.some((c) => a.cultures.includes(c));
};
