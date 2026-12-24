// What is taken away from here and what is brought: a model as GLB, its description as JSON, and a cast, a file of named people who are tuned one by one.
import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { CLIP_GROUPS, CLIP_INFO, ClipGroup, exportClips, exportGLB, EXPRESSION_FAMILIES, FaceName, Flexoid, FlexoidConfig, PRESETS } from '../../src';
import { CastFile, CastKept, CastPerson, castConfig, changed as tuned, keepCast, keptCast, readCast, sayer, writeCast } from '../castfile';
import { App, host, LEVELS } from './app';
import { chips } from './lists';
import type { People } from './people';
import type { Block, Page } from './ui';

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ---- to the disk ------------------------------------------------------------------------

const claude = (window as any).claude;
/** A page that is hosted asks its host to save; anywhere else the browser does. */
const downloads: Promise<any> = claude?.use ? Promise.resolve(claude.use('downloads')).catch(() => null) : Promise.resolve(null);
const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Gives somebody a file. Throws, with a sentence that can be shown, where nothing can be saved. */
async function give(name: string, type: string, data: Uint8Array): Promise<void> {
  if (host) {
    if (!host.save) throw new Error('this version of the app cannot save files. Copy the description instead, or use the page in a browser');
    let s = '';
    for (let i = 0; i < data.length; i += 32768) s += String.fromCharCode(...data.subarray(i, i + 32768));
    return host.save(name, type, btoa(s));
  }
  const cap = await downloads;
  if (cap) return cap.save({ filename: name, data });
  if (claude?.use) throw new Error('files cannot be saved in this view. Copy the description instead');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function attempt(app: App, fn: () => Promise<string>): Promise<void> {
  try {
    app.hud.toast(await fn(), 4);
  } catch (e: any) {
    app.hud.toast(e?.code === 'declined' ? 'Not saved.' : `Not saved: ${e?.message ?? e}.`, 6);
  }
}
let making = false;
/** A model made and saved, with the description that makes it again beside it where the host takes a zip. */
export function saveModel(app: App, name: string, what: string, make: () => Promise<ArrayBuffer>, config: () => unknown): void {
  if (making) return;
  making = true;
  app.hud.toast('Making the file…', 120);
  app.changed();
  // (a frame first: the button says that it is at work before the page stands still)
  setTimeout(() => attempt(app, async () => {
    const glb = new Uint8Array(await make());
    if (await downloads) {
      const zip = zipSync({ [`${name}.glb`]: glb, [`${name}.json`]: strToU8(JSON.stringify(config(), null, 2)) }, { level: 0 });
      await give(`${name}.zip`, 'application/zip', zip);
      return `Saved ${name}.zip: ${what} and its description, ${size(zip.length)}.`;
    }
    await give(`${name}.glb`, 'model/gltf-binary', glb);
    return `Saved ${name}.glb: ${what}, ${size(glb.length)}.`;
  }).finally(() => ((making = false), app.changed())), 60);
}
export const saveButton = (label: string, run: () => void): Block => ({ kind: 'bar', options: [{ label: making ? 'Making the file…' : label, off: making, pick: run }] });

async function copy(app: App, text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    app.hud.toast('Copied.');
  } catch {
    app.hud.toast('Copying is blocked here: mark the text and copy it by hand.', 5);
  }
}

// ---- a description, as text ---------------------------------------------------------------

/** The character or animal as JSON: to copy, to change by hand, to paste another over it. `use` throws if it is none. */
export function describe(app: App, name: string, now: () => unknown, use: (config: any) => void): () => Page {
  let draft: string | null = null, problem = '';
  const text = () => draft ?? JSON.stringify(now(), null, 2);
  const take = (s: string) => {
    try {
      use(JSON.parse(s));
      draft = null;
      problem = '';
      app.hud.toast('Done.');
    } catch (e: any) {
      draft = s;
      problem = `That cannot be used: ${e.message}.`;
    }
    app.changed();
  };
  return () => ({
    title: 'The description',
    blocks: [
      { kind: 'note', label: problem || 'Everything about them in JSON, as the library takes it. Change it here or paste another over it.' },
      { kind: 'text', label: 'Description in JSON', value: text(), set: (v) => (draft = v) },
      { kind: 'bar', options: [{ label: 'Use this', off: draft === null, pick: () => take(text()) }, { label: 'Copy', pick: () => void copy(app, text()) }, { label: 'Save as a file', pick: () => void attempt(app, async () => (await give(`${name}.json`, 'application/json', strToU8(text())), `Saved ${name}.json.`)) }, ...(draft === null ? [] : [{ label: 'Undo the changes', pick: () => ((draft = null), (problem = '')) }])] },
      { kind: 'file', label: 'Open a file…', accept: '.json,application/json', open: (_, t) => take(t) },
    ],
  });
}

// ---- a person ------------------------------------------------------------------------------

const groups = new Set<ClipGroup>(CLIP_GROUPS);
let what: 'both' | 'body' | 'clips' = 'both';
const WHAT = { both: 'With clips', body: 'Without clips', clips: 'The clips alone' };
export function takePerson(v: People): Page {
  const app = v.app, a = v.actor, name = `flexoid-${(a.preset ?? 'character').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const all = Flexoid.animations.filter((n) => n !== 'TPose'), chosen = all.filter((n) => groups.has(CLIP_INFO[n].group)), of = (g: ClipGroup) => all.filter((n) => CLIP_INFO[n].group === g).length;
  const make = async () => {
    await a.flex.ready;
    if (what === 'clips') return exportClips(a.flex, { animations: chosen });
    if (a.level === null) await a.flex.refineFace(1024, 40);
    return exportGLB(a.flex, { animations: what === 'both' && chosen.length ? chosen : 'none' });
  };
  return {
    title: 'Save and load',
    blocks: [
      { kind: 'head', label: 'A model for a game', note: 'A GLB file: the figure as it is dressed now, on its skeleton.' },
      chips('In the file', ['both', 'body', 'clips'] as const, what, (w) => (what = w), (w) => WHAT[w]),
      ...(what === 'clips' ? [] : [chips('Build', LEVELS.map((l) => l[0]), a.level, (l) => app.setLevel(l), (l) => LEVELS.find((x) => x[0] === l)![1], (l) => LEVELS.find((x) => x[0] === l)![2])]),
      ...(what === 'body' ? [] : [
        { kind: 'chips', label: `Clips: ${chosen.length} of ${all.length}`, options: [{ label: groups.size === CLIP_GROUPS.length ? 'None' : 'All', pick: () => (groups.size === CLIP_GROUPS.length ? groups.clear() : CLIP_GROUPS.forEach((g) => groups.add(g))) }, ...CLIP_GROUPS.map((g) => ({ label: `${g} ${of(g)}`, current: groups.has(g), pick: () => void (groups.delete(g) || groups.add(g)) }))] } as Block,
        ...(chosen.length > 200 ? [{ kind: 'note', label: 'All the clips make a big file and take a while. A game that has many people wants the clips once, alone, and everybody without.' } as Block] : []),
      ]),
      saveButton('Save the GLB', () => saveModel(app, what === 'clips' ? 'flexoid-clips' : name, what === 'body' ? 'the figure' : what === 'clips' ? `${chosen.length} clips` : `the figure with ${chosen.length} clips`, make, () => a.config)),
      { kind: 'head', label: 'The description', note: 'What makes this figure again, here or in code.' },
      { kind: 'sub', label: 'See, change, copy, load', value: 'JSON', menu: describe(app, name, () => a.config, (c: FlexoidConfig) => {
        if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error('a character is an object');
        a.setConfig(c);
      }) },
      { kind: 'head', label: 'A cast', note: 'A file of named people, for a story or a game: open it, tune them one by one, and save it again with only those lines changed.' },
      ...castFile(app),
    ],
  };
}

// ---- a cast -----------------------------------------------------------------------------------

let cast: CastFile | null = null, who: CastPerson | null = null, on = 0, sure = false, say: ReturnType<typeof sayer> | null = null;
const faceOf = (m: string | null | undefined): FaceName | null => (m && Object.values(EXPRESSION_FAMILIES).some((f) => (f as readonly string[]).includes(m)) ? (m as FaceName) : null);

/** Whoever of the cast is shown is as they are now; taken from the list of ready-made people, they are like that one from here on. */
export function castShown(app: App): void {
  if (!who?.now || app.active !== on) return;
  const a = app.actor(on);
  who.now.config = plain(a.config);
  if (cast?.shape === 'list' && a.preset && PRESETS[a.preset]) who.now.preset = a.preset;
}
function show(app: App, p: CastPerson): void {
  if (!cast || p.problem) return;
  castShown(app);
  const a = app.actor();
  // (nobody, while the figure changes over: what it is then is nobody's)
  who = null;
  a.setConfig(p.now ? plain(p.now.config) : castConfig(cast, p, PRESETS));
  if (!p.now) {
    const config = plain(a.config);
    p.now = { preset: p.preset, mood: p.mood, config, shown: plain(config) };
  }
  who = p;
  on = app.active;
  sure = false;
  a.setFace({ held: faceOf(p.now.mood) });
  app.changed();
}
function openCast(app: App, file: string, text: string): void {
  try {
    if (!text.trim()) throw new Error('there is nothing in it');
    const next = readCast(text, file, PRESETS), first = next.people.find((p) => !p.problem), bad = next.people.filter((p) => p.problem);
    cast = next;
    who = null;
    if (first) show(app, first);
    app.show('people', 'who');
    app.hud.toast(`${file}: ${next.people.length} people.${bad.length ? ` Not shown: ${bad.map((p) => `${p.name} (${p.problem})`).join(', ')}.` : ''}`, bad.length ? 8 : 3);
  } catch (e: any) {
    app.hud.toast(`That does not read as a cast: ${e.message}.`, 7);
  }
}
function closeCast(app: App): void {
  if (!sure && cast?.people.some(tuned)) return void (sure = true);
  cast = who = null;
  sure = false;
  app.actor().setFace({ held: null });
}
/** The file again, tried on a second character before it is given: what is written has to give what is seen. */
function written(app: App): { text: string; note: string } {
  castShown(app);
  const out = writeCast(cast!, PRESETS, (say ??= sayer()));
  return {
    text: out.text,
    note: (out.changed.length ? `Changed: ${out.changed.join(', ')}. ${out.changed.length < cast!.people.length ? 'Everyone else is as they came.' : ''}` : 'Nobody was changed: the file as it came.') + (out.flaws.length ? ` Written as near as could be, and not exactly: ${out.flaws.join(', ')}.` : ''),
  };
}
function castFile(app: App): Block[] {
  if (!cast) {
    let pasted = '';
    return [
      { kind: 'file', label: 'Open a cast…', accept: '.json,application/json', open: (n, t) => openCast(app, n, t) },
      { kind: 'sub', label: 'Paste a cast', menu: () => ({ title: 'Paste a cast', blocks: [
        { kind: 'note', label: 'An object with "people", each with a "name" and a "preset" or a "config"; or an object with a config for every name.' },
        { kind: 'text', label: 'The cast in JSON', value: pasted, set: (v) => (pasted = v) },
        { kind: 'bar', options: [{ label: 'Open it', pick: () => openCast(app, 'cast.json', pasted) }] },
      ] }) },
    ];
  }
  const n = cast.people.filter(tuned).length, file = cast.file;
  return [
    { kind: 'note', label: `${file} is open: ${cast.people.length} people, ${n || 'nobody'} changed.` },
    { kind: 'sub', label: 'Save the cast', value: file, menu: () => {
      if (!cast) return { title: 'The cast', blocks: [] };
      const { text, note } = written(app);
      return { title: 'The cast', blocks: [
        { kind: 'note', label: note },
        { kind: 'text', label: 'The cast in JSON', value: text, set: () => {} },
        { kind: 'bar', options: [{ label: 'Save the file', pick: () => void attempt(app, async () => (await give(file, 'application/json', strToU8(text)), `Saved ${file}.`)) }, { label: 'Copy', pick: () => void copy(app, text) }] },
      ] };
    } },
    { kind: 'do', label: sure ? `Drop ${n === 1 ? 'the change' : `${n} changes`} and put it away?` : 'Put the cast away', run: () => closeCast(app) },
  ];
}
/** The cast that is open, among who there is to choose from. */
export function castBlocks(app: App): Block[] {
  if (!cast) return [];
  castShown(app);
  const t = who?.now, stray = t?.mood && !faceOf(t.mood);
  return [
    { kind: 'chips', label: cast.file, options: cast.people.map((p) => ({ label: p.name, note: p.problem ?? (tuned(p) ? 'Changed' : undefined), dot: tuned(p), current: p === who, off: !!p.problem, pick: () => show(app, p) })) },
    ...(who && t ? [
      { kind: 'note', label: [cast.shape === 'list' ? (t.preset ? `${who.name} is like ${t.preset}.` : `${who.name} has a config of their own.`) : '', stray ? `Their mood, ${t.mood}, is not a face.` : ''].filter(Boolean).join(' ') || `${who.name}, as the file has them.` } as Block,
      ...(cast.shape === 'list' ? [{ kind: 'pick', label: 'Rests in', value: t.mood ?? 'none said', step: (d) => {
        const all = Object.values(EXPRESSION_FAMILIES).flat() as FaceName[], i = all.indexOf(t.mood as FaceName);
        mood(app, all[(i + d + all.length) % all.length]);
      }, list: () => Object.entries(EXPRESSION_FAMILIES).flatMap(([f, names]) => [{ label: f, head: true }, ...(names as readonly FaceName[]).map((x) => ({ label: x, pic: `face:${x}`, current: x === t.mood, pick: () => mood(app, x) }))]) } as Block] : []),
      { kind: 'bar', options: [{ label: `Revert ${who.name}`, off: !tuned(who), pick: () => { const p = who!; p.now = null; who = null; show(app, p); } }, { label: 'Save the cast…', pick: () => app.over('take') }] } as Block,
    ] : []),
  ];
}
function mood(app: App, m: FaceName): void {
  if (!who?.now) return;
  who.now.mood = m;
  app.actor(on).setFace({ held: m });
  app.changed();
}
export const castKept = (app: App): CastKept | undefined => (cast ? (castShown(app), keepCast(cast, who)) : undefined);
export function castAgain(app: App, kept: CastKept | undefined): void {
  if (!kept) return;
  try {
    const back = keptCast(kept, PRESETS);
    cast = back.cast;
    if (back.at) show(app, back.at);
  } catch {
    // a cast that no longer reads is let go
  }
}
export const castOpen = (): CastFile | null => cast;
