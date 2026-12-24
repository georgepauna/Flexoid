/**
 * Where a part, a preset or a thing belongs: when (an era), where or in whose tradition (a culture), and in what kind
 * of story (a genre). The three do not depend on one another. A world is a name for a few of them, for menus and for
 * `randomConfig`. The ids are a convention shared with libraries that make the rest of such a world: keep the spellings
 * (`tests/words.json` is the list, the same file in each of them: a word is changed in all or in none).
 */

/** When, oldest first; the last two are what may come. */
export const ERAS = ['prehistoric', 'ancient', 'medieval', 'renaissance', 'sail', 'steam', 'machine', 'modern', 'scifi', 'wasteland'] as const;
export type Era = (typeof ERAS)[number];
export const ERA_LABELS: Record<Era, string> = {
  prehistoric: 'Stone age', ancient: 'Ancient world', medieval: 'Middle ages', renaissance: 'Renaissance', sail: 'Age of sail',
  steam: 'Age of steam', machine: 'Machine age', modern: 'Present day', scifi: 'Sci-fi', wasteland: 'Wasteland',
};
export const ERA_ABOUT: Record<Era, string> = {
  prehistoric: 'Before towns: hide, fur, bone and stone.',
  ancient: 'The first cities and the old empires, to the fall of the last of them.',
  medieval: 'Castle, abbey, village and market town: mail, wool, the long bow.',
  renaissance: 'Pike and shot, merchants and printers: doublet, ruff, morion, buff coat.',
  sail: 'Ocean ships, colonies, powder and wigs: tricorn, breeches, line coat, to the last wars fought in line.',
  steam: 'Railways, mills, gaslight, the settling of new country: top hat, crinoline, duster, bib overalls.',
  machine: 'Motor cars, wireless, aeroplanes, the two great wars and the years between: cloche, greatcoat, flying cap.',
  modern: 'The world as it is now.',
  scifi: 'What is to come.',
  wasteland: 'After the fall.',
};

/** Where, or whose tradition. A part with none is worn in any of them. */
export const CULTURES = ['europe', 'norse', 'mediterranean', 'nile', 'mideast', 'steppe', 'eastasia', 'southasia', 'southseas', 'africa', 'americas', 'frontier'] as const;
export type Culture = (typeof CULTURES)[number];
export const CULTURE_LABELS: Record<Culture, string> = {
  europe: 'Europe', norse: 'The north', mediterranean: 'Mediterranean', nile: 'The Nile', mideast: 'Desert cities', steppe: 'The steppe',
  eastasia: 'East Asia', southasia: 'South Asia', southseas: 'The south seas', africa: 'South of the desert', americas: 'First peoples of the Americas', frontier: 'Frontier',
};
export const CULTURE_ABOUT: Record<Culture, string> = {
  europe: 'Western and central Europe, and the tailored dress that went out from it.',
  norse: 'The cold coasts of the north: fur, iron, long halls.',
  mediterranean: 'Greece, Rome and the shores after them.',
  nile: 'The river kingdoms.',
  mideast: 'The Middle East and North Africa: robes and headcloths.',
  steppe: 'The grasslands of inner Asia: riders, felt, laced armour.',
  eastasia: 'Wrapped robes, lacquer, straw hats.',
  southasia: 'Draped and wrapped cloth.',
  southseas: 'South-east Asia and the Pacific.',
  africa: 'Africa south of the Sahara: printed and dyed cloth.',
  americas: 'Hide, beadwork, woven wool.',
  frontier: 'Settlers in new country: ranch, mining camp, a hat and a gun belt.',
};

/** What kind of story. The other way round from an era or a culture: a part with a genre is offered only where that genre is asked for. */
export const GENRES = ['fantasy', 'horror'] as const;
export type Genre = (typeof GENRES)[number];
export const GENRE_LABELS: Record<Genre, string> = { fantasy: 'Fantasy', horror: 'Horror' };
export const GENRE_ABOUT: Record<Genre, string> = {
  fantasy: 'Magic and other peoples: a staff that glows, pointed shoes, wings.',
  horror: 'What should be dead and is not: the bandages of the mummy, the vampire.',
};

export interface World {
  label: string;
  eras: readonly Era[];
  /** The cultures that are at home in it together; none listed, and every culture is, each person keeping to one. */
  cultures: readonly Culture[];
  genres: readonly Genre[];
}
const world = (label: string, eras: string, cultures = '', genres = ''): World => ({ label, eras: span(eras), cultures: cultures.split(' ').filter(Boolean) as Culture[], genres: genres.split(' ').filter(Boolean) as Genre[] });

/** The eras a word names: one, or a stretch of time (`medieval-steam`). */
function span(words: string): Era[] {
  const out: Era[] = [];
  for (const w of words.split(' ').filter(Boolean)) {
    const [a, b] = w.split('-') as Era[];
    const i = ERAS.indexOf(a), j = b ? ERAS.indexOf(b) : i;
    if (i < 0 || j < i) throw new Error(`no era "${w}"`);
    for (let k = i; k <= j; k++) if (!out.includes(ERAS[k])) out.push(ERAS[k]);
  }
  return out;
}

/**
 * The worlds, oldest first. The ids are the shared ones, with one left out on purpose: `alien`, which a library of
 * buildings has for what was not built by people. Everybody here is a person, so there is nobody to dress for it, and
 * as a world it would hold the people of `scifi` under another name.
 */
export const WORLDS = {
  stoneage: world('Stone age', 'prehistoric'),
  classical: world('Classical antiquity', 'ancient', 'mediterranean'),
  nile: world('Kingdoms of the Nile', 'ancient', 'nile'),
  firstcities: world('The first cities', 'ancient', 'mideast'),
  ironage: world('Iron-age Europe', 'ancient', 'europe'),
  medieval: world('Medieval Europe', 'medieval', 'europe'),
  norse: world('The Norse north', 'medieval', 'norse'),
  fantasy: world('Fantasy realm', 'medieval-renaissance', 'europe', 'fantasy'),
  caravan: world('Desert cities and caravans', 'medieval-sail', 'mideast'),
  steppe: world('Riders of the steppe', 'medieval-renaissance', 'steppe'),
  eastasia: world('Feudal East Asia', 'medieval-sail', 'eastasia'),
  southasia: world('Kingdoms of South Asia', 'medieval-sail', 'southasia'),
  southseas: world('The south seas', 'medieval-steam', 'southseas'),
  africa: world('Kingdoms south of the desert', 'medieval-sail', 'africa'),
  americas: world('First peoples of the Americas', 'medieval-steam', 'americas'),
  renaissance: world('Renaissance cities', 'renaissance', 'europe mediterranean'),
  sail: world('Age of sail', 'sail', 'europe'),
  // the settlers brought their tailors with them
  frontier: world('Frontier', 'steam', 'frontier europe'),
  gaslight: world('Gaslight and industry', 'steam', 'europe'),
  gothic: world('Gothic horror', 'steam', 'europe', 'horror'),
  interwar: world('Between the wars', 'machine'),
  modern: world('Present day', 'modern'),
  scifi: world('Sci-fi', 'scifi'),
  wasteland: world('Wasteland', 'wasteland'),
} as const satisfies Record<string, World>;
export type WorldId = keyof typeof WORLDS;
export const WORLD_IDS = Object.keys(WORLDS) as WorldId[];

/** The world of that name. One that is not there is refused: answered with the whole library, a game would get every age at once and never hear why. */
export function worldNamed(id: WorldId): World {
  if (WORLD_IDS.includes(id)) return WORLDS[id];
  const why = (id as string) === 'alien' ? ' (nobody there is a person; the people who go there are those of "scifi")' : '';
  throw new Error(`no world "${id}"${why}. The worlds: ${WORLD_IDS.join(', ')}`);
}

/**
 * The six kinds of world the library began with, still taken wherever a world is asked for. `historic` is the five eras
 * from the middle ages to the machine age together; each of the others is the era of the same name. A theme leaves no
 * culture and no genre out.
 */
export const THEMES = ['prehistoric', 'ancient', 'historic', 'modern', 'scifi', 'wasteland'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_LABELS: Record<Theme, string> = { prehistoric: 'Stone age', ancient: 'Ancient world', historic: 'Historic & fantasy', modern: 'Present day', scifi: 'Sci-fi', wasteland: 'Wasteland' };
export const HISTORIC: readonly Era[] = ['medieval', 'renaissance', 'sail', 'steam', 'machine'];

/** Where something is filed. Left out: any era, any culture, every story. */
export interface Filed {
  eras?: Era[];
  cultures?: Culture[];
  genres?: Genre[];
  /** Filed a second time, where it is at home on other terms: the dress of one tradition in its own day, and anybody's now. */
  also?: Filed[];
}

/**
 * A filing in words: `filed('medieval-steam eastasia')`, `filed('medieval renaissance fantasy')`. Eras, stretches of
 * eras, cultures and genres in any order; a word that is none of them is an error. A bar parts two filings of one
 * thing: `filed('steam machine europe | modern')` is a top hat, Europe's in the age of steam and anyone's today.
 */
export function filed(words: string): Filed {
  const [first, ...more] = words.split('|');
  if (more.length) return { ...filed(first), also: more.map(filed) };
  const out: Filed = {};
  const eras: string[] = [];
  for (const w of words.split(' ').filter(Boolean)) {
    if ((CULTURES as readonly string[]).includes(w)) (out.cultures ??= []).push(w as Culture);
    else if ((GENRES as readonly string[]).includes(w)) (out.genres ??= []).push(w as Genre);
    else eras.push(w);
  }
  if (eras.length) out.eras = span(eras.join(' '));
  return out;
}

/**
 * What is asked for: a world by name, or an era, a culture and genres apart (each one or several; given beside a world
 * they take the place of the world's own). No genre asked means none; `'all'` leaves none out. A world that is not in
 * `WORLD_IDS` is an error wherever it is asked for; null and undefined ask for none.
 */
export interface Setting {
  world?: WorldId | null;
  era?: Era | readonly Era[] | null;
  culture?: Culture | readonly Culture[] | null;
  genres?: readonly Genre[] | 'all' | null;
}
/** A theme, as always, or a `Setting`. Nothing: the whole library. */
export type Among = Theme | Setting | null | undefined;

export interface Asked {
  /** Empty: any era. */
  eras: readonly Era[];
  /** Empty: any culture. */
  cultures: readonly Culture[];
  genres: readonly Genre[] | 'all';
  /** One person's culture, where the cultures are not named: only that one's dress and what anyone wears (null: only what anyone wears). */
  own?: Culture | null;
}
const list = <T>(x: T | readonly T[] | null | undefined): readonly T[] => (x == null ? [] : Array.isArray(x) ? x : [x as T]);

/** What a theme or a `Setting` comes to; null where nothing is asked, and an error where a world is asked that is not there. */
export function asked(among: Among): Asked | null {
  if (!among) return null;
  if (typeof among === 'string') return { eras: among === 'historic' ? HISTORIC : [among], cultures: [], genres: 'all' };
  const w = among.world != null ? worldNamed(among.world) : undefined;
  if (!w && among.era == null && among.culture == null && among.genres == null) return null;
  return { eras: among.era != null ? list(among.era) : (w?.eras ?? []), cultures: among.culture != null ? list(among.culture) : (w?.cultures ?? []), genres: among.genres ?? w?.genres ?? [] };
}

const meet = <T>(a: readonly T[], b: readonly T[]) => a.some((x) => b.includes(x));

/** Whether something filed as `f` belongs among what is asked. */
export function belongs(f: Filed, among: Among | Asked): boolean {
  const a = among && typeof among === 'object' && 'eras' in among ? among : asked(among as Among);
  if (!a) return true;
  return fits(f, a) || !!f.also?.some((g) => fits(g, a));
}
function fits(f: Filed, a: Asked): boolean {
  if (f.eras && a.eras.length && !meet(f.eras, a.eras)) return false;
  if (f.cultures && (a.own !== undefined ? !f.cultures.includes(a.own!) : a.cultures.length && !meet(f.cultures, a.cultures))) return false;
  return a.genres === 'all' || !f.genres || f.genres.every((g) => (a.genres as readonly Genre[]).includes(g));
}
/** Every filing of a thing, and all the eras, cultures and genres they name between them. No eras where one of the filings leaves the era open: it is of any. */
export const filings = (f: Filed): Filed[] => [f, ...(f.also ?? [])];
const all = <K extends 'eras' | 'cultures' | 'genres'>(f: Filed, k: K): NonNullable<Filed[K]> | undefined => {
  const each = filings(f).map((g) => g[k] as string[] | undefined);
  if (k === 'eras' && each.some((x) => !x)) return undefined;
  const found = each.flatMap((x) => x ?? []);
  const order: readonly string[] = k === 'eras' ? ERAS : k === 'cultures' ? CULTURES : GENRES;
  return found.length ? (order.filter((x) => found.includes(x)) as NonNullable<Filed[K]>) : undefined;
};
export const erasIn = (f: Filed) => all(f, 'eras');
export const culturesIn = (f: Filed) => all(f, 'cultures');
export const genresIn = (f: Filed) => all(f, 'genres');

/** The themes of a set of eras, and back: for what was written before there were eras, and for what still reads themes. */
export function themesOf(eras: readonly Era[] | undefined): Theme[] | undefined {
  return eras && THEMES.filter((t) => (t === 'historic' ? meet(eras, HISTORIC) : eras.includes(t)));
}
export function erasOf(themes: readonly Theme[] | undefined): Era[] | undefined {
  return themes && ERAS.filter((e) => (HISTORIC.includes(e) ? themes.includes('historic') : themes.includes(e as Theme)));
}

/** A short name for what is asked, for a heading: the world's label, a theme's, or the eras and cultures by name. */
export function labelOf(among: Among): string {
  if (!among) return 'Everything';
  if (typeof among === 'string') return THEME_LABELS[among];
  const a = asked(among);
  if (!a) return 'Everything';
  if (among.world && among.era == null && among.culture == null && among.genres == null) return WORLDS[among.world].label;
  const names = [...a.eras.map((e) => ERA_LABELS[e]), ...a.cultures.map((c) => CULTURE_LABELS[c]), ...(a.genres === 'all' ? [] : a.genres.map((g) => GENRE_LABELS[g]))];
  return names.join(', ') || 'Everything';
}
