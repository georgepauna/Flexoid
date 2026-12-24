import { Flexoid, FlexoidConfig } from '../src';

/**
 * A cast file: a file of named people (a game's, say), opened in the page (demo/preview/take.ts) to be tuned one after another and
 * written back as it was but for whoever was changed. (Not the library's `Cast`, which is who acts in a scene.) Nothing here touches the page, so the tests run it in Node, and nothing in the
 * library knows of it: a cast is a thing of the page.
 *
 * Two shapes of file are read, and each is written back in its own:
 *
 *   list   { …, "people": [ { "name": "ana", "preset": "Mechanic", "mood": "calm", "with": { … } }, … ] }
 *          Someone is one of the presets by name, with `with` laid over it (see `over`), and may say the face
 *          they rest in (`mood`, one of the named expressions). An entry may give a whole `config` in place of a
 *          preset. Whatever else the file or an entry holds is kept as it is.
 *   map    { "Ana": { …a whole config… }, "Bo": { … } }
 *
 * A tuned person of the first shape is written as their preset and the least `with` that makes them again, so
 * the file stays something a person can read, and whoever was not touched keeps their line byte for byte.
 */

type Json = any;
const isObj = (v: unknown): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Deep equality of two JSON values; a key that is missing is the same as one that is null. */
export function same(a: Json, b: Json): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[k], b[k])) return false;
  return true;
}

/**
 * `more` laid over `base`: an object goes over an object key by key, anything else takes the place of what was
 * there, and null takes a key away. This is the whole rule of a cast's `with`, and whoever bakes a cast applies
 * the same one.
 */
export function over(base: Json, more: Json): Json {
  if (!isObj(more) || !isObj(base)) return more;
  const out: Record<string, Json> = { ...base };
  for (const [k, v] of Object.entries(more)) {
    if (v === null) delete out[k];
    else out[k] = over(base[k], v);
  }
  return out;
}

/** What to lay over `raw` to get `edited`. `norm` is `raw` as a character says it back: where that already agrees with `edited`, nothing is said. */
function differ(raw: Json, norm: Json, edited: Record<string, Json>): Record<string, Json> {
  const r = isObj(raw) ? raw : {}, n = isObj(norm) ? norm : {}, out: Record<string, Json> = {};
  for (const k of new Set([...Object.keys(r), ...Object.keys(n), ...Object.keys(edited)])) {
    const e = edited[k];
    if (same(n[k], e)) continue;
    if (e == null) {
      if (r[k] != null) out[k] = null;
    } else if (isObj(e) && (isObj(r[k]) || (r[k] == null && isObj(n[k])))) {
      // a group the preset leaves out altogether (its sliders, say) still gets only what is other in it
      const sub = differ(r[k], n[k], e);
      if (Object.keys(sub).length) out[k] = sub;
    } else out[k] = clone(e);
  }
  return out;
}

/** One overlay that does what `a` and then `b` do. */
function both(a: Json, b: Json): Json {
  if (!isObj(a) || !isObj(b)) return clone(b);
  const out: Record<string, Json> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in a ? both(a[k], v) : clone(v);
  return out;
}

/**
 * A character that says a config back whole (`setConfig(c).toJSON()`) without building it: what it says is settled
 * before anything is built, and building is what takes the time. This is the `say` of everything below.
 */
export function sayer(): (c: FlexoidConfig) => FlexoidConfig {
  class Mute extends Flexoid {
    mute = false;
    override rebuild(): this {
      return this.mute ? this : super.rebuild();
    }
  }
  const f = new Mute({}, { faceResolution: 16 });
  f.mute = true;
  return (c) => clone(f.setConfig(c).toJSON());
}

/** The paths to everything an overlay says, and the overlay without one of them (and without what that leaves empty). */
function leaves(d: Json, at: string[] = []): string[][] {
  return isObj(d) && Object.keys(d).length ? Object.entries(d).flatMap(([k, v]) => leaves(v, [...at, k])) : [at];
}
const reach = (d: Json, path: string[]): Json => path.reduce((v, k) => (isObj(v) ? v[k] : undefined), d);
function without(d: Record<string, Json>, [k, ...rest]: string[]): Record<string, Json> {
  const out = { ...d };
  if (rest.length && isObj(d[k])) {
    const sub = without(d[k], rest);
    if (Object.keys(sub).length) out[k] = sub;
    else delete out[k];
  } else delete out[k];
  return out;
}

/**
 * The least `with` that makes `edited` out of `raw`. `say` is a character saying a config back whole (a Flexoid's
 * `setConfig(c).toJSON()`): what a preset leaves to its defaults is not written out, and what is written is
 * tried: the overlay is laid over `raw`, said back, and mended until it gives `edited`. What stands alone at the
 * top (an age, a build) is said first, since the sliders follow it and most of them then need no saying.
 * `from` is the `with` they had: it is kept as it was written, and only added to, so a file under version
 * control changes where the person did. `exact` is false if nothing gave `edited`, which is a fault here.
 */
export function overlayOf(raw: FlexoidConfig, edited: FlexoidConfig, say: (c: FlexoidConfig) => FlexoidConfig, from: Record<string, Json> = {}): { with: Record<string, Json>; exact: boolean } {
  const want = clone(edited) as Record<string, Json>, gives = (d: Json) => same(say(over(raw, d)), want);
  let d = clone(from);
  for (let i = 0; i < 8; i++) {
    const made = over(raw, d), got = say(made);
    if (same(got, want)) {
      // what a change back to the preset made needless (it says what the preset says) goes again; what was
      // written by hand stays
      for (const path of leaves(d)) {
        if (!path.length || same(reach(from, path), reach(d, path)) || !same(reach(raw, path), reach(d, path))) continue;
        const less = without(d, path);
        if (gives(less)) d = less;
      }
      return { with: d, exact: true };
    }
    const step = differ(made, got, want), first = Object.fromEntries(Object.entries(step).filter(([, v]) => !isObj(v)));
    d = both(d, Object.keys(first).length ? first : step);
  }
  // everything said outright
  d = differ(raw, {}, want);
  return { with: d, exact: gives(d) };
}

/** A person as tuned in the page. */
export interface Tuned {
  preset: string | null;
  mood: string | null;
  /** The whole character, as it says itself. */
  config: FlexoidConfig;
  /** That config as it was when they were first shown here: what "changed" is measured against. */
  shown: FlexoidConfig;
}
export interface CastPerson {
  name: string;
  /** The preset the file says they are like, and the face it says they rest in. */
  preset: string | null;
  mood: string | null;
  /** Their entry as the file has it: an object of a list, a config of a map. */
  entry: Json;
  /** Why they cannot be shown (a preset this Flexoid does not have); they are written back as they came. */
  problem?: string;
  /** Null until someone looks at them. */
  now: Tuned | null;
}
export interface CastFile {
  file: string;
  text: string;
  shape: 'list' | 'map';
  root: Json;
  people: CastPerson[];
}

/** Read a cast file. Throws, with a sentence that can be shown, if it is neither shape. */
export function readCast(text: string, file: string, presets: Record<string, FlexoidConfig>): CastFile {
  let root: Json;
  try {
    root = JSON.parse(text);
  } catch (e: any) {
    throw new Error(`not JSON (${e.message})`);
  }
  if (!isObj(root)) throw new Error('expected an object: { "people": [ … ] }, or a name for every config');
  const people: CastPerson[] = [];
  const list = Array.isArray(root.people);
  if (list) {
    for (const entry of root.people as Json[]) {
      if (!isObj(entry) || typeof entry.name !== 'string' || !entry.name) throw new Error('every one of "people" needs a "name"');
      const preset = typeof entry.preset === 'string' ? entry.preset : null;
      const p: CastPerson = { name: entry.name, preset, mood: typeof entry.mood === 'string' ? entry.mood : null, entry, now: null };
      if (preset && !presets[preset]) p.problem = `this Flexoid has no preset "${preset}"`;
      else if (!preset && !isObj(entry.config)) p.problem = 'neither a "preset" nor a "config"';
      people.push(p);
    }
  } else {
    // one character's config has names too, and they are not people
    if (Object.keys(root).some((k) => ['body', 'colors', 'face', 'parts'].includes(k))) throw new Error('this is one character, not a cast; The description takes it');
    for (const [name, entry] of Object.entries(root)) {
      if (!isObj(entry)) throw new Error(`"${name}" is not a config; a cast is { "people": [ … ] }, or a name for every config`);
      people.push({ name, preset: null, mood: null, entry, now: null });
    }
  }
  if (!people.length) throw new Error('nobody is in it');
  const twice = people.find((p, i) => people.findIndex((q) => q.name === p.name) !== i);
  if (twice) throw new Error(`"${twice.name}" is in it twice`);
  return { file, text, shape: list ? 'list' : 'map', root, people };
}

/** The config the file asks for: what a bake of the cast would build. */
export function castConfig(cast: CastFile, p: CastPerson, presets: Record<string, FlexoidConfig>): FlexoidConfig {
  if (cast.shape === 'map') return clone(p.entry);
  if (p.preset) return isObj(p.entry.with) ? over(presets[p.preset], p.entry.with) : clone(presets[p.preset]);
  return clone(p.entry.config);
}

/** Whether they are other than the file has them. */
export function changed(p: CastPerson): boolean {
  const t = p.now;
  return !!t && (t.preset !== p.preset || t.mood !== p.mood || !same(t.config, t.shown));
}

/** Their entry as it is to be written: the file's own, with what was tuned in it. `flaws` takes the name of anyone whose `with` could not be made exact. */
function entryOf(cast: CastFile, p: CastPerson, presets: Record<string, FlexoidConfig>, say: (c: FlexoidConfig) => FlexoidConfig, flaws: string[]): Json {
  const t = p.now!;
  if (cast.shape === 'map') return clone(t.config);
  const out: Record<string, Json> = { ...p.entry };
  if (t.mood) out.mood = t.mood;
  if (t.preset === p.preset && same(t.config, t.shown)) return out;
  if (!t.preset) {
    out.config = clone(t.config);
    return out;
  }
  const made = overlayOf(presets[t.preset], t.config, say, t.preset === p.preset && isObj(p.entry.with) ? p.entry.with : {});
  if (!made.exact) flaws.push(p.name);
  // in the order a hand would write it: who, like whom, in what mood, how they differ, and the rest as it was
  const { name, preset: _p, mood, with: _w, config: _c, ...rest } = out;
  return { name, preset: t.preset, ...(mood ? { mood } : {}), ...(Object.keys(made.with).length ? { with: made.with } : {}), ...rest };
}

/** JSON on one line with a space after every comma and colon, as a hand (and Python) writes it. */
export function inline(v: Json): string {
  if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
  if (isObj(v)) return `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')}}`;
  return JSON.stringify(v);
}

/**
 * The cast as a file again. Nobody changed: the text that came in. A list that has a line a person: only the
 * lines of those who changed are written anew. Otherwise the whole file, indented as it was.
 */
export function writeCast(cast: CastFile, presets: Record<string, FlexoidConfig>, say: (c: FlexoidConfig) => FlexoidConfig): { text: string; changed: string[]; flaws: string[] } {
  const who = cast.people.filter(changed), flaws: string[] = [];
  if (!who.length) return { text: cast.text, changed: [], flaws };
  const entries = new Map(who.map((p) => [p, entryOf(cast, p, presets, say, flaws)]));
  const names = who.map((p) => p.name);
  if (cast.shape === 'list') {
    // a line a person, in the file's order: the lines that are one whole object and nothing else
    const lines = cast.text.split('\n'), at = lines.map((l, i) => (/^\s*\{.*\}\s*,?\s*$/.test(l) ? i : -1)).filter((i) => i >= 0);
    const fits = at.length === cast.people.length && at.every((i, k) => {
      try {
        return same(JSON.parse(lines[i].trim().replace(/,$/, '')), cast.people[k].entry);
      } catch {
        return false;
      }
    });
    if (fits) {
      cast.people.forEach((p, k) => {
        if (!entries.has(p)) return;
        const l = lines[at[k]];
        lines[at[k]] = l.slice(0, l.length - l.trimStart().length) + inline(entries.get(p)) + (/,\s*$/.test(l) ? ',' : '') + (l.endsWith('\r') ? '\r' : '');
      });
      return { text: lines.join('\n'), changed: names, flaws };
    }
  }
  const root = cast.shape === 'list' ? { ...cast.root, people: cast.people.map((p) => entries.get(p) ?? p.entry) } : Object.fromEntries(cast.people.map((p) => [p.name, entries.get(p) ?? p.entry]));
  const indent = /\n([ \t]+)\S/.exec(cast.text)?.[1] ?? '  ';
  return { text: JSON.stringify(root, null, indent) + (cast.text.endsWith('\n') ? '\n' : ''), changed: names, flaws };
}

/** What of a cast is kept between visits: the file, who is shown, and whoever was tuned. */
export interface CastKept {
  file: string;
  text: string;
  at: string | null;
  tuned: Record<string, Tuned>;
}
export const keepCast = (cast: CastFile, at: CastPerson | null): CastKept => ({ file: cast.file, text: cast.text, at: at?.name ?? null, tuned: Object.fromEntries(cast.people.filter((p) => p.now).map((p) => [p.name, p.now!])) });
export function keptCast(kept: CastKept, presets: Record<string, FlexoidConfig>): { cast: CastFile; at: CastPerson | null } {
  const cast = readCast(kept.text, kept.file, presets);
  for (const p of cast.people) if (kept.tuned?.[p.name] && !p.problem) p.now = kept.tuned[p.name];
  return { cast, at: cast.people.find((p) => p.name === kept.at && !p.problem) ?? null };
}
