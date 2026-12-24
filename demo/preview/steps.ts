// What there is to choose for a person, step by step: who, the body, the face, what is worn, how they move.
import {
  AGES, AGE_ABOUT, BODY_PARAMS, BodyParams, BUILDS, BUILD_ABOUT, CLIP_GROUPS, CLIP_INFO, Condition, CONDITION_ABOUT, CONDITIONS, EXPRESSION_FAMILIES, FACE_OPTIONS, FaceName, FaceOptions, FEATURES, FEATURES_ABOUT, FlexoidConfig,
  FRAMES, FRAME_ABOUT, getPart, getProp, HAIR_TONE_NAMES, HAIR_TONES, listParts, listProps, Missing, Palette, PartDef, PartSelection, Person, personBody, PROP_KINDS, PropId, recolor, SKIN_TONE_NAMES, SKIN_TONES, sliderRange,
  SLOT_ABOUT, SLOT_LABELS, SlotId, SLOTS,
} from '../../src';
import type { Actor } from './actor';
import type { App } from './app';
import { dye, EYES, LIPS, NAILS } from './colour';
import { filter, filterLabel, filterPage, peopleIn, randomise, setting, worldStrip } from './filter';
import { capital, chips, CLIP_LIST, clipOption, clips, ofGroup, people, setPreset } from './lists';
import type { People } from './people';
import { castBlocks } from './take';
import type { Block, Option, Page } from './ui';

const LIMBS: SlotId[] = ['falseleg', 'falsehand', 'aid'], ON_FACE: SlotId[] = ['hair', 'beard'];
/** What is worn, in the order one dresses; what is a limb's is under the body as marks on the skin are, hair under the face. */
const WORN: SlotId[] = [...(['top', 'bottom', 'boots', 'hat', 'gloves', 'cape', 'glasses', 'mask', 'neck', 'ears', 'back', 'belt', 'hip', 'harness', 'shoulders', 'arms', 'legs', 'wear'] as SlotId[])];
WORN.push(...SLOTS.filter((s) => !WORN.includes(s) && !LIMBS.includes(s) && !ON_FACE.includes(s) && s !== 'marks'));

export function page(v: People, section: string): Page {
  return section === 'body' ? body(v) : section === 'face' ? face(v) : section === 'wear' ? wear(v) : section === 'move' ? move(v) : who(v);
}

/** The parts of a step along its top. */
function strip<K extends 'body' | 'face' | 'wear' | 'move'>(v: People, k: K, of: [string, string, boolean?][], then?: (id: string) => void): Option[] {
  return of.map(([id, label, dot]) => ({ label, dot, current: v.open[k] === id, pick: () => (((v.open[k] as string) = id), (v.open.adjust = null), (v.app.mixing = null), then?.(id)) }));
}
/** The one row that says what the lists are narrowed to, where they are. */
const narrowed = (v: People): Block[] => (setting() ? [{ kind: 'sub', label: `Only: ${filterLabel()}`, value: 'change', menu: () => filterPage(v.actor, () => v.app.changed()) }] : []);

// ---- who -----------------------------------------------------------------------------

function who(v: People): Page {
  const a = v.actor, app = v.app, changed = () => app.changed();
  return {
    title: 'Who',
    strip: worldStrip(changed),
    blocks: [
      ...castBlocks(app),
      { kind: 'bar', options: [{ label: 'Surprise me', note: 'Somebody new from what is chosen here', pick: () => randomise(a) }, { label: 'New colours', note: 'The same outfit in other colours that go together', pick: () => a.setConfig(recolor(a.config, 1 + Math.floor(Math.random() * 1e6)), a.preset) }, { label: 'Narrow down…', note: 'Era, culture, fantasy and horror, a walk of life', pick: () => app.nav.open(() => filterPage(a, changed)) }] },
      ...(filter.era || filter.culture || filter.walk ? narrowed(v) : []),
      { kind: 'tiles', shape: 'tall', options: people(a.preset, (n) => setPreset(a, n), peopleIn()) },
      { kind: 'head', label: 'Two at once', note: 'A and B meet each other under Play, Duo.' },
      { kind: 'chips', options: [0, 1].map((i) => ({ label: `${'AB'[i]}: ${app.actors[i]?.preset ?? (app.actors[i] ? 'their own' : 'not made yet')}`, current: i === app.active, pick: () => i !== app.active && v.other() })) },
    ],
  };
}

/** Who it is, where they are played with and not dressed: somebody else in one tap, and the way to their wardrobe. */
export function anyone(app: App, a: Actor, dress = true): Block[] {
  const changed = () => app.changed();
  return [
    { kind: 'bar', options: [{ label: 'Surprise me', pick: () => randomise(a) }, ...(dress ? [{ label: 'Dress them…', note: 'Everything about them, under People', pick: () => ((app.active = app.actors.indexOf(a)), app.show('people', 'wear')) }] : []), { label: 'Narrow down…', pick: () => app.nav.open(() => filterPage(a, changed)) }] },
    { kind: 'chips', line: true, options: worldStrip(changed) },
    { kind: 'tiles', shape: 'tall', options: people(a.preset, (n) => setPreset(a, n), peopleIn()) },
  ];
}

// ---- body ------------------------------------------------------------------------------

function sliders(v: People, group: string): Block[] {
  const a = v.actor, f = a.flex, now = f.getBody();
  return BODY_PARAMS.filter((p) => p.group === group).map((p): Block => {
    const [min, max] = sliderRange(p, f.isCaricature);
    return { kind: 'range', label: p.label, value: now[p.key], min, max, step: 0.01, set: (x) => v.later(`body.${p.key}`, () => a.change((g) => g.setBody({ [p.key]: x } as Partial<BodyParams>))) };
  });
}
/** Back to what the age, the build, the frame and the features give. */
const asBuilt = (v: People, group: string): NonNullable<Extract<Block, { kind: 'head' }>['act']> => ({
  label: 'Reset',
  run: () => {
    const a = v.actor, base = personBody(a.flex.getPerson());
    a.change((f) => f.setBody(Object.fromEntries(BODY_PARAMS.filter((p) => p.group === group).map((p) => [p.key, base[p.key]]))));
  },
});
/** The kind of person: a choice sets the sliders, which can still be moved. */
function kind<K extends keyof Person>(v: People, label: string, k: K, options: readonly string[], about: Record<string, string>): Block {
  const w = v.actor.flex.getPerson(), usual: Record<string, string> = { age: 'adult', build: w.age && w.age !== 'adult' ? 'average' : 'heroic', frame: 'masculine', features: 'even' };
  return chips(label, options, (w[k] as string | undefined) ?? usual[k], (x) => v.actor.change((f) => f.setPerson({ [k]: x } as Person)), capital, (x) => about[x]);
}
const palette = (v: People, k: keyof Palette, label: string, tones: readonly string[], names?: readonly string[], none?: string): Block[] => {
  const a = v.actor, f = a.flex;
  return dye(v.app, `pal.${k}`, label, f.getColor(k), (c) => v.later(`pal.${k}`, () => a.change((x) => x.setColor(k, c), true)), { tones, names, none: none ? { label: none, on: f.getPalette()[k] === undefined, pick: () => a.change((x) => x.setColor(k, null), true) } : undefined });
};

function body(v: People): Page {
  const a = v.actor, f = a.flex, at = v.open.body, heads = (f.rig.params.height / (f.rig.dims.hh * f.rig.K)).toFixed(1), missing = f.getMissing() ?? {};
  const lack = (m: Missing) => a.change((x) => x.setMissing({ ...missing, ...m }));
  const wide: Block = { kind: 'toggle', label: 'Caricature', note: 'The sliders go further than a person’s', on: f.isCaricature, flip: () => a.change((x) => x.setCaricature(!x.isCaricature)) };
  const blocks: Block[] =
    at === 'build' ? [{ kind: 'head', label: `${f.rig.params.height.toFixed(2)} m, ${heads} heads high`, act: asBuilt(v, 'Build') }, ...sliders(v, 'Build'), wide]
    : at === 'proportions' ? [{ kind: 'head', label: `${f.rig.params.height.toFixed(2)} m, ${heads} heads high`, act: asBuilt(v, 'Proportions') }, ...sliders(v, 'Proportions'), wide]
    : at === 'skin' ? [...palette(v, 'skin', 'Skin', SKIN_TONES, SKIN_TONE_NAMES), ...palette(v, 'nails', 'Nails', NAILS, undefined, 'Unpainted'), ...slot(v, 'marks')]
    : at === 'limbs' ? [
      chips('Left leg', [false, true], missing.leg === 'L', (x) => lack({ leg: x ? 'L' : undefined }), (x) => (x ? 'Missing' : 'There')),
      chips('Right leg', [false, true], missing.leg === 'R', (x) => lack({ leg: x ? 'R' : undefined }), (x) => (x ? 'Missing' : 'There')),
      ...(missing.leg ? [chips<Missing['legAt']>('It ends', ['shin', 'thigh'], missing.legAt ?? 'shin', (legAt) => lack({ legAt }), (x) => (x === 'thigh' ? 'Above the knee' : 'Below the knee')), ...slot(v, 'falseleg')] : []),
      chips('Left hand', [false, true], missing.hand === 'L', (x) => lack({ hand: x ? 'L' : undefined }), (x) => (x ? 'Missing' : 'There')),
      chips('Right hand', [false, true], missing.hand === 'R', (x) => lack({ hand: x ? 'R' : undefined }), (x) => (x ? 'Missing' : 'There')),
      ...(missing.hand ? [chips<Missing['handAt']>('It ends', ['wrist', 'forearm'], missing.handAt ?? 'wrist', (handAt) => lack({ handAt }), (x) => (x === 'forearm' ? 'On the forearm' : 'At the wrist')), ...slot(v, 'falsehand')] : []),
      ...slot(v, 'aid'),
      ...(f.getPart('aid') ? [chips('In', [false, true], !!f.getPart('aid')!.mirror, (mirror) => reselect(v, 'aid', ({ mirror: _, ...rest }) => (mirror ? { ...rest, mirror } : rest)), (x) => (x ? 'The other hand' : 'The usual hand'))] : []),
    ]
    : [
      kind(v, 'Age', 'age', AGES, AGE_ABOUT), kind(v, 'Build', 'build', BUILDS, BUILD_ABOUT), kind(v, 'Frame', 'frame', FRAMES, FRAME_ABOUT),
      { kind: 'toggle', label: 'Left-handed', on: f.isLeftHanded, flip: () => a.change((x) => x.setLeftHanded(!x.isLeftHanded)) }, wide,
    ];
  return { title: 'Body', strip: strip(v, 'body', [['kind', 'Kind'], ['build', 'Build'], ['proportions', 'Proportions'], ['skin', 'Skin'], ['limbs', 'Limbs', !!(missing.leg || missing.hand || f.getPart('aid'))]]), blocks };
}

// ---- face --------------------------------------------------------------------------------

const FACE_LABELS: Record<keyof FaceOptions, string> = { eyes: 'Eyes', lashes: 'Lashes', brows: 'Brows', mouth: 'Mouth', stubble: 'Stubble', lines: 'Lines' };
function face(v: People): Page {
  const a = v.actor, f = a.flex, at = v.open.face, app = v.app, now = f.getFace();
  const own = (k: keyof FaceOptions) => chips(FACE_LABELS[k], FACE_OPTIONS[k] as string[], now[k] as string, (x) => a.change((g) => g.setFace({ [k]: x } as Partial<FaceOptions>)), capital);
  const flip = (label: string, k: 'alive' | 'talking' | 'body', note: string): Block => ({ kind: 'toggle', label, note, on: a.face[k], flip: () => (a.setFace({ [k]: !a.face[k] }), app.changed()) });
  const families = Object.entries(EXPRESSION_FAMILIES), mood = EXPRESSION_FAMILIES[v.open.mood as keyof typeof EXPRESSION_FAMILIES] ? v.open.mood : (families.find(([, of]) => a.face.held && (of as readonly string[]).includes(a.face.held))?.[0] ?? families[0][0]);
  const hold = (held: FaceName | null) => (a.setFace({ held }), app.changed());
  const blocks: Block[] =
    at === 'beard' ? slot(v, 'beard')
    : at === 'eyes' ? [own('eyes'), ...palette(v, 'eyes', 'Eye colour', EYES), own('lashes'), own('brows'), ...palette(v, 'brows', 'Brow colour', HAIR_TONES, HAIR_TONE_NAMES, 'As the hair'), own('mouth'), ...palette(v, 'mouth', 'Lips', LIPS), own('stubble'), own('lines')]
    : at === 'features' ? [kind(v, 'A kind of face', 'features', FEATURES, FEATURES_ABOUT), { kind: 'head', label: 'By hand', act: asBuilt(v, 'Face') }, ...sliders(v, 'Face')]
    : at === 'mood' ? [
      { kind: 'chips', line: true, options: families.map(([name]) => ({ label: capital(name), current: name === mood, pick: () => (v.open.mood = name) })) },
      { kind: 'tiles', shape: 'square', options: [{ label: 'As the clip asks', note: 'The face that goes with what they do', current: !a.face.held, pick: () => hold(null) }, ...(EXPRESSION_FAMILIES[mood as keyof typeof EXPRESSION_FAMILIES] as readonly FaceName[]).map((n) => ({ label: capital(n), pic: `face:${n}`, current: a.face.held === n, pick: () => hold(n) }))] },
      flip('The body goes with it', 'body', 'A bowed head with shame, a start with a fright'),
      flip('The face acts', 'alive', 'It wears what each clip asks for, blinks, and looks about'),
      flip('Talking', 'talking', 'The mouth works at words'),
      { kind: 'toggle', label: 'Eyes on you', note: 'As far as they turn, where the clip leaves them free', on: app.settings.watch, flip: () => ((app.settings.watch = !app.settings.watch), app.changed()) },
    ]
    : [...palette(v, 'hair', 'Hair colour', HAIR_TONES, HAIR_TONE_NAMES), ...slot(v, 'hair')];
  return { title: 'Face', strip: strip(v, 'face', [['hair', 'Hair'], ['beard', 'Beard', !!f.getPart('beard')], ['eyes', 'Eyes and mouth'], ['features', 'Features'], ['mood', 'Expression', !!a.face.held]]), blocks };
}

// ---- wear ------------------------------------------------------------------------------------

/** What the library says of a slot, without what is only for who writes code. */
const said = (about: string) => about.replace(/ \([^)]*`[^)]*\)/g, '').replace(/[^.]*(colors\.|`)[^.]*\.[^.\s]*\.?/g, '').trim();
/** What is worn in a slot, changed and put on again. */
function reselect(v: People, slot: SlotId, change: (s: PartSelection) => PartSelection): void {
  v.actor.change((f) => {
    const s = f.getPart(slot);
    if (s) f.setPart(slot, change(s));
  });
}
/** Another piece into a slot: its wear goes over to it, and so do the sliders that it has too. */
export function put(v: People, slot: SlotId, id: string | null): void {
  v.actor.change((f) => {
    const was = f.getPart(slot);
    f.setPart(slot, id && (was?.condition || was?.shape) ? { id, condition: was.condition, shape: was.shape } : id);
  });
}
const CONDITION = (c: Condition | null) => (c ? capital(c) : 'As the outfit');

/** What is worn there with all that can be changed about it, one thing at a time, and under it what else there is. */
function slot(v: People, s: SlotId, about = true): Block[] {
  const a = v.actor, f = a.flex, app = v.app, sel = f.getPart(s), def = sel ? getPart(s, sel.id) : undefined, out: Block[] = [];
  if (sel && def) {
    const pal = f.getPalette(), tone = (c: string) => (c.startsWith('@') ? ((pal[c.slice(1) as keyof Palette] as string | undefined) ?? pal.hair) : c);
    const open = v.open.adjust, tab = (id: string, label: string, swatch?: string, dot?: boolean): Option => ({ label, swatch, dot, current: open === id, pick: () => ((v.open.adjust = open === id ? null : id), (app.mixing = null)) });
    const colours = Object.entries(def.channels), wears = !ON_FACE.includes(s) && !LIMBS.includes(s) && s !== 'marks';
    out.push({ kind: 'head', label: def.label, note: about ? def.about : undefined, act: { label: 'Take off', run: () => put(v, s, null) } });
    out.push({ kind: 'chips', line: true, options: [
      ...colours.map(([ch, c]) => tab(`c.${ch}`, c.label, tone(sel.colors?.[ch] ?? c.color))),
      ...(def.variants ? [tab('made', 'Made', undefined, !!sel.variant)] : []),
      ...(def.shape ? [tab('shape', 'Shape', undefined, !!sel.shape)] : []),
      ...(wears ? [tab('worn', 'Condition', undefined, !!sel.condition)] : []),
    ] });
    const ch = open?.startsWith('c.') ? open.slice(2) : null, c = ch ? def.channels[ch] : undefined;
    if (ch && c)
      out.push(...dye(app, `${s}.${ch}`, c.label, tone(sel.colors?.[ch] ?? c.color), (x) => v.later(`${s}.${ch}`, () => a.change((g) => g.setPartColor(s, ch, x), true)), {
        none: { label: 'As it is made', on: !sel.colors?.[ch], pick: () => reselect(v, s, (x) => { const { [ch]: _, ...colors } = x.colors ?? {}; return { ...x, colors }; }) },
      }));
    else if (open === 'made' && def.variants) out.push(chips<string | null>('Made', [null, ...Object.keys(def.variants)], sel.variant ?? null, (x) => reselect(v, s, ({ variant: _, ...rest }) => (x ? { ...rest, variant: x } : rest)), (x) => (x ? def.variants![x].label : 'As usual')));
    else if (open === 'worn' && wears) out.push(chips<Condition | null>('Condition', [null, ...CONDITIONS], sel.condition ?? null, (x) => a.change((g) => g.setCondition(x, s), true), CONDITION, (x) => (x ? CONDITION_ABOUT[x] : undefined)));
    else if (open === 'shape' && def.shape)
      out.push(...Object.entries(def.shape).map(([k, d]): Block => ({ kind: 'range', label: d.label, note: d.about, value: sel.shape?.[k] ?? d.base, min: d.min, max: d.max, step: 0.01, set: (x) => v.later(`${s}.${k}`, () => reselect(v, s, (y) => ({ ...y, shape: { ...y.shape, [k]: x } }))) })), { kind: 'do', label: 'As it is made', run: () => reselect(v, s, ({ shape: _, ...rest }) => rest) });
  } else if (about) out.push({ kind: 'head', label: SLOT_LABELS[s], note: said(SLOT_ABOUT[s]) });
  const parts = listParts(s, LIMBS.includes(s) ? null : setting()), all: PartDef[] = def && !parts.some((p) => p.id === def.id) ? [def, ...parts] : parts;
  out.push(...(LIMBS.includes(s) ? [] : narrowed(v)));
  out.push({ kind: 'tiles', shape: 'square', options: [{ label: 'None', current: !sel, pick: () => put(v, s, null) }, ...all.map((p) => ({ label: p.label, note: p.about, pic: `part-${s}:${p.id}`, current: sel?.id === p.id, pick: () => put(v, s, p.id) }))] });
  return out;
}

/** The clothes in the colours they were made in. */
function undyed(cfg: FlexoidConfig): FlexoidConfig {
  const parts = Object.fromEntries(Object.entries(cfg.parts ?? {}).map(([s, sel]) => {
    if (!sel || typeof sel !== 'object') return [s, sel];
    const { colors: _, ...rest } = sel;
    return [s, rest];
  }));
  return { ...cfg, parts };
}

function wear(v: People): Page {
  const a = v.actor, f = a.flex, at = v.open.wear, app = v.app, to = (s: SlotId | 'outfit') => ((v.open.wear = s), (v.open.adjust = null), (app.mixing = null), v.aimAt(s === 'outfit' ? null : s));
  const on = WORN.filter((s) => f.getPart(s)), off = WORN.filter((s) => !f.getPart(s));
  const blocks: Block[] = at !== 'outfit' ? slot(v, at) : [
    chips('Condition', CONDITIONS, f.getCondition(), (c) => a.change((x) => x.setCondition(c), true), capital, (c) => CONDITION_ABOUT[c]),
    { kind: 'bar', options: [{ label: 'New colours', note: 'Every dyed piece together, so that the outfit still matches', pick: () => a.setConfig(recolor(a.config, 1 + Math.floor(Math.random() * 1e6)), a.preset) }, { label: 'Colours as made', pick: () => a.setConfig(undyed(a.config), a.preset) }, { label: 'Narrow down…', pick: () => app.nav.open(() => filterPage(a, () => app.changed())) }] },
    { kind: 'tiles', shape: 'square', options: on.map((s) => { const d = getPart(s, f.getPart(s)!.id); return { label: d?.label ?? SLOT_LABELS[s], sub: SLOT_LABELS[s], note: d?.about, pic: `part-${s}:${d?.id}`, pick: () => to(s) }; }) },
    ...(off.length ? [{ kind: 'chips', label: 'Put on', options: off.map((s) => ({ label: SLOT_LABELS[s], note: said(SLOT_ABOUT[s]), pick: () => to(s) })) } as Block] : []),
  ];
  return { title: 'Wear', strip: strip(v, 'wear', [['outfit', 'Outfit'], ...WORN.map((s): [string, string, boolean] => [s, SLOT_LABELS[s], !!f.getPart(s)])], (id) => to(id as SlotId)), blocks };
}

// ---- move ---------------------------------------------------------------------------------------

function move(v: People): Page {
  const a = v.actor, app = v.app, at = v.open.move, o = v.open, g = v.gait;
  const things = () => {
    const now = a.props[o.hand], d = now ? getProp(now as PropId) : undefined, kinds = PROP_KINDS.filter((k) => listProps({ among: setting() }).some((p) => p.kind === k)), shown = kinds.includes(o.kind as never) ? o.kind : kinds[0];
    const hold = (id?: string) => (a.setProps({ ...a.props, [o.hand]: id }), a.replay(0.2), app.changed());
    return [
      chips('Hand', ['R', 'L'] as const, o.hand, (h) => (o.hand = h), (h) => `${h === 'R' ? 'Right' : 'Left'}: ${a.props[h] ? (getProp(a.props[h] as PropId)?.label ?? a.props[h]) : 'empty'}`),
      ...(d ? [{ kind: 'head', label: d.label, note: d.about.replace(/`(\w+)`/g, (_, c) => CLIP_INFO[c as keyof typeof CLIP_INFO]?.label ?? c), act: { label: 'Put away', run: () => hold() } } as Block] : []),
      ...narrowed(v),
      { kind: 'chips', line: true, options: kinds.map((k) => ({ label: capital(k), current: k === shown, pick: () => (o.kind = k) })) },
      { kind: 'tiles', shape: 'square', options: listProps({ among: setting() }).filter((p) => p.kind === shown).map((p) => ({ label: p.label, note: p.about.replace(/`/g, ''), pic: `thing:${p.id}`, current: now === p.id, pick: () => hold(now === p.id ? undefined : p.id) })) },
    ] as Block[];
  };
  const blocks: Block[] =
    at === 'speed' ? [
      { kind: 'range', label: 'Speed', value: g.speed, min: 0, max: 10, step: 0.05, set: (speed) => v.go({ speed }), show: (x) => `${x.toFixed(1)} m/s` },
      chips('The fastest', ['leaps', 'sprint'] as const, g.top, (top) => v.go({ top }), (x) => (x === 'leaps' ? 'Opens into leaps' : 'Is a sprint')),
      { kind: 'range', label: 'Jump height', value: g.height, min: 0.1, max: 1.5, step: 0.05, set: (height) => (g.height = height), show: (x) => `${x.toFixed(2)} m` },
      { kind: 'bar', options: [{ label: 'Jump', pick: () => v.jump() }, { label: 'Stand still', off: !v.going, pick: () => v.play('Idle') }] },
      { kind: 'note', label: 'The legs go at any speed in step, as a game has them, from a stroll to a sprint and past it.' },
    ]
    : at === 'over' ? [
      { kind: 'note', label: 'The arms of one clip over the legs of another: pick a walk or a run under Clips, then something to do with the hands.' },
      { kind: 'tiles', shape: 'square', options: [{ label: 'Nothing', current: !a.over, pick: () => v.over(null) }, ...clips(CLIP_LIST.filter((c) => CLIP_INFO[c].gesture), a.over, (c) => v.over(c))] },
    ]
    : at === 'hands' ? things()
    : [
      { kind: 'chips', line: true, options: CLIP_GROUPS.map((x) => ({ label: x, current: x === o.group, pick: () => (o.group = x) })) },
      { kind: 'tiles', shape: 'square', options: ofGroup(o.group).map((c) => clipOption(c, !v.going && a.chosen === c, () => v.play(c))) },
    ];
  return { title: 'Move', strip: strip(v, 'move', [['clips', 'Clips'], ['over', 'With the arms', !!a.over], ['hands', 'In the hands', !!(a.props.L || a.props.R)], ['speed', 'Any speed', !!v.going]]), blocks };
}
