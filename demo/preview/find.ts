// One field that finds anything there is: people, clothes, clips, faces, things, animals, and what the page can do.
import { BODY_PARAMS, CLIP_INFO, EXPRESSION_FAMILIES, FaceName, listParts, listProps, SLOT_LABELS, SLOTS, WORLDS } from '../../src';
import type { App } from './app';
import { capital, CLIP_LIST, PRESET_LIST, setPreset } from './lists';
import type { People } from './people';
import { put } from './steps';
import type { Block, Option, Page } from './ui';

/** What the page can do, among the kinds of things that are found. */
const HERE = 'On this page', MOST = 60;
export interface Hit { of: string; label: string; about?: string; pic?: string; run: () => void }
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** How well something answers: 2 by its name, 1 by what is said about it (only a whole word of more than three letters counts there), 0 not at all. */
export function fits(asked: string[], label: string, about = ''): number {
  const l = words(label), named = (x: string) => l.some((y) => y.startsWith(x));
  if (asked.every(named)) return 2 + (l[0]?.startsWith(asked[0]) ? 0.5 : 0) + (l.length === asked.length ? 0.4 : 0);
  const t = words(about);
  return asked.every((x) => named(x) || (x.length > 3 && t.includes(x))) ? 1 : 0;
}

let all: Hit[] | null = null, asked = '', only = '', animals: Hit[] | null = null, fetching = false;

/** What the page itself can do, by the words somebody may look for it with. */
function features(app: App, v: People): Hit[] {
  const to = (section: string, sub?: string) => () => {
    app.show('people', section);
    if (sub) ((v.open as Record<string, unknown>)[section] = sub), v.went(section);
  };
  const f = (label: string, about: string, run: () => void): Hit => ({ of: HERE, label, about, run });
  return [
    f('Save a model', 'glb gltf export download game file blender unity godot unreal', () => app.over('take')),
    f('The description', 'json config copy paste load code', () => app.over('take')),
    f('A cast', 'cast people file story npc names', () => app.over('take')),
    f('Style', 'style inked realistic cartoon drawn look shading', () => app.over('set')),
    f('Hologram', 'hologram light transparent projection', () => app.over('set')),
    f('Background', 'background wood forest dusk night paper ground', () => app.over('set')),
    f('Game build', 'game build level detail triangles lod performance', () => app.over('set')),
    f('Skin', 'skin tone colour nails polish', to('body', 'skin')),
    f('Marks', 'scars tattoo freckles marks warpaint', to('body', 'skin')),
    f('Missing leg or hand', 'missing amputee prosthesis false hook peg wheelchair crutch cane limb', to('body', 'limbs')),
    f('Age, build and frame', 'age child elder old young male female masculine feminine build heroic', to('body', 'kind')),
    f('Eye colour', 'eyes colour lips mouth brows stubble lashes lines makeup', to('face', 'eyes')),
    f('Hair colour', 'hair colour dye', to('face', 'hair')),
    f('Expression', 'expression mood feeling emotion smile talk', to('face', 'mood')),
    f('Outfit', 'clothes wear condition torn ragged worn colours', to('wear', 'outfit')),
    f('Any speed', 'speed walk run sprint jump locomotion gait', to('move', 'speed')),
    f('A gesture over a walk', 'gesture arms layer walk', to('move', 'over')),
    f('Things in the hands', 'hold hand prop tool weapon thing', to('move', 'hands')),
    f('Narrow down', 'filter era culture world genre walk of life', to('who')),
    f('World', 'world walk about game controller third person', () => app.show('world')),
    f('Two at once', 'duo fight greet meet respond two pair', () => app.show('duo')),
    f('Scenes', 'scene film story movie cinematic', () => app.show('scene')),
    ...BODY_PARAMS.map((p) => ({ of: HERE, label: p.label, about: `${p.group} slider body shape`, run: to(p.group === 'Face' ? 'face' : 'body', p.group === 'Face' ? 'features' : p.group.toLowerCase()) })),
  ];
}
function index(app: App): Hit[] {
  const v = app.views.find((x) => x.name === 'people') as People, a = () => app.actor();
  return [
    ...PRESET_LIST.map((p) => ({ of: 'People', label: p.name, about: `${p.label} ${WORLDS[p.world].label}`, pic: `people:${p.name}`, run: () => (app.show('people', 'who'), setPreset(a(), p.name)) })),
    ...SLOTS.flatMap((s) => listParts(s).map((p) => ({ of: SLOT_LABELS[s], label: p.label, about: `${p.about ?? ''} ${SLOT_LABELS[s]} ${(p.tags ?? []).join(' ')}`, pic: `part-${s}:${p.id}`, run: () => {
      const step = s === 'hair' || s === 'beard' ? 'face' : ['aid', 'falseleg', 'falsehand'].includes(s) ? 'body' : s === 'marks' ? 'body' : 'wear';
      if (step === 'face') v.open.face = s;
      else if (step === 'body') v.open.body = s === 'marks' ? 'skin' : 'limbs';
      else v.open.wear = s;
      v.open.adjust = null;
      app.show('people', step);
      put(v, s, p.id);
    } }))),
    ...CLIP_LIST.map((c) => ({ of: 'Clips', label: CLIP_INFO[c].label, about: `${CLIP_INFO[c].group} ${capital(c)}`, pic: `clip:${c}`, run: () => ((v.open.move = 'clips'), app.show('people', 'move'), v.play(c)) })),
    ...Object.entries(EXPRESSION_FAMILIES).flatMap(([family, names]) => (names as readonly FaceName[]).map((n) => ({ of: 'Faces', label: capital(n), about: family, pic: `face:${n}`, run: () => ((v.open.face = 'mood'), (v.open.mood = family), app.show('people', 'face'), a().setFace({ held: n })) }))),
    ...listProps().map((p) => ({ of: 'Things to hold', label: p.label, about: `${p.kind} ${p.about}`, pic: `thing:${p.id}`, run: () => {
      Object.assign(v.open, { move: 'hands', kind: p.kind });
      app.show('people', 'move');
      a().setProps({ ...a().props, [v.open.hand]: p.id });
      a().replay(0.2);
    } })),
    ...features(app, v),
  ];
}

export function findPage(app: App): Page {
  all ??= index(app);
  if (!animals && !fetching) {
    fetching = true;
    import('./animals').then((m) => ((animals = m.hits(app)), app.changed()), (e) => (console.error(e), (animals = [])));
  }
  const w = words(asked), blocks: Block[] = [{ kind: 'find', label: 'Find anything: a tricorn, a wave, an otter…', value: asked, set: (x) => (asked = x) }];
  if (!w.length) {
    const say = (label: string, q: string): Option => ({ label, pick: () => (asked = q) });
    blocks.push(
      { kind: 'note', label: 'People, clothes, clips, faces, things to hold, animals and their breeds, and what this page can do.' },
      { kind: 'chips', label: 'For instance', options: [say('Knight', 'knight'), say('Crown', 'crown'), say('Dance', 'dance'), say('Guitar', 'guitar'), say('Laugh', 'laugh'), say('Wolf', 'wolf'), say('Save a model', 'glb')] },
    );
    return { title: 'Find', blocks };
  }
  const found = [...all, ...(animals ?? [])].map((h) => ({ h, n: fits(w, h.label, h.about) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const here = found.filter((x) => x.h.of === HERE), seen = found.filter((x) => x.h.of !== HERE), kinds = [...new Set(seen.map((x) => x.h.of))];
  if (here.length) blocks.push({ kind: 'chips', label: HERE, options: here.slice(0, 8).map(({ h }) => ({ label: h.label, pick: h.run })) });
  if (kinds.length > 1) blocks.push({ kind: 'chips', line: true, options: [{ label: `All ${seen.length}`, current: !kinds.includes(only), pick: () => (only = '') }, ...kinds.map((k) => ({ label: `${k} ${seen.filter((x) => x.h.of === k).length}`, current: k === only, pick: () => (only = k) }))] });
  // the best of every kind first, so that a hat is not lost behind a hundred animals; then the rest as they answer
  const firsts = kinds.map((k) => seen.find((x) => x.h.of === k)!), shown = kinds.includes(only) ? seen.filter((x) => x.h.of === only) : [...firsts, ...seen.filter((x) => !firsts.includes(x))];
  if (shown.length) blocks.push({ kind: 'tiles', shape: 'square', options: shown.slice(0, MOST).map(({ h }) => ({ label: h.label, sub: h.of, note: h.about?.trim(), pic: h.pic, pick: h.run })) });
  if (shown.length > MOST) blocks.push({ kind: 'note', label: `And ${shown.length - MOST} more: another word narrows it down.` });
  if (!found.length) blocks.push({ kind: 'note', label: animals ? `Nothing here is called “${asked.trim()}”.` : 'Still looking among the animals…' });
  return { title: 'Find', blocks };
}
