import { cleanMissing, HAND_CUTS, LEG_CUTS, LIMB_SLOTS, Missing } from './limbs';
import { BODY_PARAMS, BodyParams, sliderRange } from './core/params';
import { DEFAULT_FACE, FACE_OPTIONS, FaceOptions } from './body/body';
import { CONDITION_ABOUT, CONDITIONS, DEFAULT_PALETTE, FlexoidConfig, HAIR_TONE_NAMES, HAIR_TONES, Palette, PartSelection, SKIN_TONE_NAMES, SKIN_TONES } from './config';
import { CarryId, ITEM } from './carry';
import { bareNails } from './materials';
import { FACETED, STYLE_NAMES, StyleName, STYLES } from './style';
import { CLASHES, findClashes } from './parts/clash';
import { getPart, listParts, MatKind, PartDef, shapeOf, SLOT_ABOUT, SLOT_LABELS, SlotId, SLOTS, Theme, THEME_LABELS, THEMES, Walk, WALK_ABOUT, WALK_LABELS, WALKS } from './parts/types';
import { Among, asked, belongs, Culture, CULTURE_ABOUT, CULTURE_LABELS, CULTURES, culturesIn, Era, ERA_ABOUT, ERA_LABELS, ERAS, erasIn, Genre, GENRE_ABOUT, GENRE_LABELS, GENRES, genresIn, labelOf, WORLD_IDS, WorldId, worldNamed, WORLDS } from './parts/worlds';
import { AGE_ABOUT, AGES, BUILD_ABOUT, BUILDS, FEATURES, FEATURES_ABOUT, FRAME_ABOUT, FRAMES, Person } from './person';
import { EVERYDAY_PRESETS } from './parts/everyday';
import { presetGroupsIn } from './presets';
import './parts/all';

// ---- the catalogue as plain data ---------------------------------------------------

export interface CataloguePart {
  id: string;
  label: string;
  /** What it looks like and who would wear it. */
  about: string;
  /** When it belongs (every era, for a part that goes anywhere), whose dress it is (none: anyone's) and the kind of story it is only found in (none: any). */
  eras: Era[];
  cultures: Culture[];
  genres: Genre[];
  /** The six themes its eras come to. */
  themes: Theme[];
  /** The walks of life it suits; empty: nobody wears it by chance. */
  walks: Walk[];
  /** The frame that mostly wears it, where one does. */
  frame?: 'masculine' | 'feminine';
  tags: string[];
  /** The carry points it gives, and what kind of thing it keeps at each: `{ hipL: 'sword' }`; 'item' is a pocket, a pouch or a bag, a place for a small thing with nothing of its own in it. Left out: it keeps nothing. */
  keeps?: Partial<Record<CarryId, string>>;
  /** Other ways it is made, by the name to ask for (`{ id, variant }`), each in a few words: `{ rolled: 'Sleeves rolled to the elbow' }`. Left out: it is made one way. */
  variants?: Record<string, string>;
  /** Sliders of its own, by the name to ask for (`{ id, shape: { length: 1.3 } }`). Left out: it has none. */
  shape?: Record<string, { label: string; min: number; max: number; default: number; about: string }>;
  /** The colours that can be set, with their defaults ("@skin", "@hair": follows the character). */
  channels: Record<string, { label: string; color: string; kind: MatKind }>;
}

export interface ClashSide {
  slot: SlotId;
  /** The tag that marks the parts concerned; without one, every part of the slot. */
  tag?: string;
  ids: string[];
}

export interface Catalogue {
  /** The theme this catalogue is narrowed to, or null: for everything, or for a world or an era asked by name (`among` says which). */
  theme: Theme | null;
  /** What it is narrowed to, in words: 'Everything', a theme's or a world's label, or the eras and cultures asked. */
  among: string;
  /** How to write a config, in a few sentences. */
  how: string[];
  themes: { id: Theme; label: string }[];
  /** When, where and in what kind of story a part belongs, and the worlds that name a few of them together. `standing` worlds dress a whole person from their own wardrobe; the others borrow most of it from what anyone wears. */
  eras: { id: Era; label: string; about: string }[];
  cultures: { id: Culture; label: string; about: string }[];
  genres: { id: Genre; label: string; about: string }[];
  worlds: { id: WorldId; label: string; eras: Era[]; cultures: Culture[]; genres: Genre[]; parts: number; own: number; standing: boolean }[];
  walks: { id: Walk; label: string; about: string }[];
  /** Who the character is, in four words: each sets where the body sliders (and for age, face lines and hair) start. */
  person: { key: keyof Person; about: string; default: string; options: { id: string; about: string }[] }[];
  slots: { id: SlotId; label: string; about: string; parts: CataloguePart[] }[];
  body: { key: keyof BodyParams; label: string; group: string; min: number; max: number; /** How far it goes with `caricature: true`, where that is further. */ wide?: [number, number]; default: number; about: string }[];
  face: { key: keyof FaceOptions; options: string[]; default: string; about: string }[];
  /** The colours of the person. `tones` are the ready-made ones, named; any hex colour is allowed. */
  colors: { key: keyof Palette; default: string; about: string; tones?: { name: string; color: string }[] }[];
  conditions: { id: string; about: string }[];
  /** A limb that is not there (`config.missing`): its keys, what each can be, and what it does. */
  missing: { key: keyof Missing; options: string[]; default?: string; about: string }[];
  /** Parts that cannot be worn together: any id of `a` with any id of `b`; `drops` names the slot that gives way. */
  clashes: { a: ClashSide; b: ClashSide; drops: SlotId; why: string }[];
  /** Ready-made characters, as worked examples: `PRESETS[name]` is the config. */
  presets: { name: string; world: WorldId; theme: Theme; walk?: Walk; about?: string }[];
}

const MISSING_ABOUT: Catalogue['missing'] = [
  { key: 'leg', options: ['L', 'R'], about: "The leg that is missing, the character's left or right. The trouser leg is closed over the stump and no boot is worn there. A falseleg stands where the foot was; without one, give an aid to lean on." },
  { key: 'legAt', options: [...LEG_CUTS], default: 'shin', about: 'Where the leg ends: below the knee, or above it (a false leg then has a hinge for a knee).' },
  { key: 'hand', options: ['L', 'R'], about: 'The hand that is missing. No glove is worn there. A bare stump holds nothing; a hook holds a thing in its bend, a falsehand with fingers (tag grips) closes on it.' },
  { key: 'handAt', options: [...HAND_CUTS], default: 'wrist', about: 'Where the arm ends: at the wrist, or half way up the forearm (the sleeve is closed over it).' },
];

const FACE_ABOUT: Record<keyof FaceOptions, string> = {
  mouth: 'The set of the mouth.',
  brows: 'The shape of the eyebrows.',
  eyes: 'The shape of the eyes.',
  stubble: 'Beard shadow painted on the jaw.',
  lines: 'How much ink is drawn into the face: none for a child or a smooth young face, light for most adults, heavy for a hard or weathered one, aged for the crow\'s feet and furrows of an elder.',
  lashes: 'How the upper eyelid is drawn: plain is one thin line, full a heavy lash line that runs out into a wing, as a woman\'s eyes are drawn in comics. The feminine frame starts from full.',
};
const PERSON: { key: keyof Person; about: string; default: string; options: readonly string[]; each: Record<string, string> }[] = [
  { key: 'age', about: 'How old.', default: 'adult', options: AGES, each: AGE_ABOUT },
  { key: 'build', about: 'How the body is built. Most people in a town are average, slight or heavy; athletic and heroic are for those who fight or train.', default: 'heroic', options: BUILDS, each: BUILD_ABOUT },
  { key: 'frame', about: 'The cut of the skeleton.', default: 'masculine', options: FRAMES, each: FRAME_ABOUT },
  { key: 'features', about: 'The kind of face. People in one place differ: give each a face of their own.', default: 'even', options: FEATURES, each: FEATURES_ABOUT },
];

const tones = (colors: string[], names: string[]) => colors.map((color, i) => ({ name: names[i], color }));
const toneList = (colors: string[], names: string[]) => colors.map((c, i) => `${names[i]} ${c}`).join(', ');
const COLOR_ABOUT: Record<keyof Palette, string> = {
  skin: `Skin tone, from ${toneList(SKIN_TONES.slice(0, 8), SKIN_TONE_NAMES)}; for other folk ${toneList(SKIN_TONES.slice(8), SKIN_TONE_NAMES.slice(8))}. People in one place differ: use the whole range, not the middle of it.`,
  hair: `Hair colour, also used by beards and brows: ${toneList(HAIR_TONES.slice(0, 9), HAIR_TONE_NAMES)}; or ${toneList(HAIR_TONES.slice(9), HAIR_TONE_NAMES.slice(9))}. Vary it from person to person; an elder left at the default is grey.`,
  eyes: 'Iris colour.',
  brows: 'Eyebrow colour; leave out to follow the hair.',
  mouth: 'Lip colour.',
  nails: 'Fingernail colour, for painted nails; leave out for unpainted ones. `body.nails` is their length.',
};

const describePart = (p: PartDef): CataloguePart => ({
  id: p.id,
  label: p.label,
  about: p.about ?? p.label + '.',
  eras: [...(erasIn(p) ?? ERAS)],
  cultures: [...(culturesIn(p) ?? [])],
  genres: [...(genresIn(p) ?? [])],
  themes: p.themes ? [...p.themes] : [...THEMES],
  walks: p.walks ? [...p.walks] : [...WALKS],
  ...(p.frame ? { frame: p.frame } : {}),
  tags: [...(p.tags ?? [])],
  ...(p.keeps ? { keeps: { ...p.keeps } } : {}),
  ...(p.variants ? { variants: Object.fromEntries(Object.entries(p.variants).map(([name, v]) => [name, v.label])) } : {}),
  ...(p.shape ? { shape: Object.fromEntries(Object.entries(p.shape).map(([name, { label, min, max, base, about }]) => [name, { label, min, max, default: base, about }])) } : {}),
  channels: Object.fromEntries(Object.entries(p.channels).map(([k, c]) => [k, { label: c.label, color: c.color, kind: c.kind ?? 'cloth' }])),
});

const clashSide = ([slot, tag]: [SlotId, string?], theme?: Among): ClashSide => ({
  slot,
  ...(tag ? { tag } : {}),
  ids: listParts(slot, theme).filter((p) => !tag || p.tags?.includes(tag)).map((p) => p.id),
});

/**
 * What a world holds: the parts filed in it (those that go anywhere are not counted), how many of them are its own
 * (they name one of its cultures or genres; for a world of an era alone, all of them), and whether it stands: its own
 * wardrobe has something for the body and for the legs, the head or the feet, a dozen pieces in all, so its people do
 * not look like the people of the world next door.
 */
export function worldHolds(id: WorldId): { parts: number; own: number; standing: boolean } {
  const w = worldNamed(id);
  const named: readonly string[] = [...w.cultures, ...w.genres];
  const all = SLOTS.flatMap((s) => listParts(s, { world: id })).filter((p) => erasIn(p) || culturesIn(p) || genresIn(p));
  const own = named.length ? all.filter((p) => [...(culturesIn(p) ?? []), ...(genresIn(p) ?? [])].some((x) => named.includes(x))) : all;
  const has = (...slots: SlotId[]) => own.some((p) => slots.includes(p.slot));
  return { parts: all.length, own: own.length, standing: own.length >= 12 && has('top') && has('bottom', 'hat', 'boots') };
}

/**
 * Everything a character can be made of, as plain JSON: the slots and their parts (with a sentence each on
 * what the part looks like and who would wear it), the body sliders, face options, palette and wear levels.
 * Pass a theme for one kind of world, or a world, an era, a culture (`{ world: 'norse' }`, `{ era: 'sail', culture: 'europe' }`).
 * Made to be handed to a language model, or to any tool that picks parts without seeing them.
 */
export function describeCatalogue(theme?: Among): Catalogue {
  return {
    theme: typeof theme === 'string' ? theme : null,
    among: labelOf(theme),
    how: [
      'A character is a FlexoidConfig: { age, build, frame, body, colors, face, parts, condition }. Every section and every key in it is optional.',
      'age, build, frame and features say who it is in four words, and set the body, the shape and the lines of the face and (for an elder) grey hair to match. Left out, the body is the adult comic-book hero with even features: for ordinary people say build "average", "slight" or "heavy", and give each a kind of face of their own.',
      'parts maps a slot to a part id, or to { id, colors: { channel: "#rrggbb" } } to recolour it. null or "none" leaves the slot empty. Ids are unique within a slot only.',
      'A part that says a variant is also made that way: { id: "shirt", variant: "rolled" } has its sleeves rolled to the elbow. Colours and everything else stay as they are.',
      'A part that says a shape (the hairstyles do) has sliders of its own: { id: "long", shape: { length: 1.3, wave: 1.5 } }. One left out stays as the part is made.',
      'body holds sliders, for what the four words do not say: one left out keeps the value they give it.',
      'Colours are six-digit hex strings. A channel left out, or given as "", keeps the default listed here.',
      'condition is how used the whole outfit is.',
      'A part that keeps something (keeps, as { place: thing }) is worn with it in place: a sword in the scabbard. { id, filled: false } wears it empty; leftHanded: true puts what is kept on the other side and the weapon in the left hand.',
      'A place that keeps "item" is a pocket, a pouch or a bag: empty, for a small thing of the game\'s own (a phone, a purse, a tool) that the pocket clips take out and put back. Such a part stays as it is on a left-hander; { id, mirror: true } wears it the other way round.',
      'caricature: true lets the body sliders go further than a person\'s, as far as each one\'s "wide" says: for a comic figure, not for an ordinary one.',
      'style is how realistic or how drawn the character is, 0 to 1 or by name: "realistic" (0), "semirealistic" (0.35) or "inked" (0.7, the comic, and the default); or "faceted", a look beside those, of big flat triangles. Give everyone in a scene the same one.',
      'missing: { leg: "L" } or { hand: "R" } (or both) takes a leg or a hand away: the body and the clothes end at a closed stump. The slots falseleg and falsehand are what is worn there instead (empty: a bare stump), and aid is a crutch or a cane; nobody has any of this unless the config says so.',
      'validateConfig(config, theme) repairs a config and lists what it changed; configSchema(theme) is a JSON Schema for answers.',
      'Where a theme is taken, a world can be given instead ({ world: "norse" }), or an era, a culture and genres apart ({ era: "sail", culture: "europe" }). A part with no culture is worn by anyone; a part with a genre is offered only where that genre is asked for.',
    ],
    themes: THEMES.map((id) => ({ id, label: THEME_LABELS[id] })),
    eras: ERAS.map((id) => ({ id, label: ERA_LABELS[id], about: ERA_ABOUT[id] })),
    cultures: CULTURES.map((id) => ({ id, label: CULTURE_LABELS[id], about: CULTURE_ABOUT[id] })),
    genres: GENRES.map((id) => ({ id, label: GENRE_LABELS[id], about: GENRE_ABOUT[id] })),
    worlds: WORLD_IDS.map((id) => ({ id, label: WORLDS[id].label, eras: [...WORLDS[id].eras], cultures: [...WORLDS[id].cultures], genres: [...WORLDS[id].genres], ...worldHolds(id) })),
    walks: WALKS.map((id) => ({ id, label: WALK_LABELS[id], about: WALK_ABOUT[id] })),
    person: PERSON.map((w) => ({ key: w.key, about: w.about, default: w.default, options: w.options.map((id) => ({ id, about: w.each[id] })) })),
    slots: SLOTS.map((id) => ({ id, label: SLOT_LABELS[id], about: SLOT_ABOUT[id], parts: listParts(id, theme).map(describePart) })),
    body: BODY_PARAMS.map((p) => ({ key: p.key, label: p.label, group: p.group, min: p.min, max: p.max, ...(p.wide ? { wide: p.wide } : {}), default: p.def, about: p.about })),
    face: (Object.keys(FACE_OPTIONS) as (keyof FaceOptions)[]).map((key) => ({ key, options: [...FACE_OPTIONS[key]], default: DEFAULT_FACE[key], about: FACE_ABOUT[key] })),
    colors: [
      { key: 'skin', default: DEFAULT_PALETTE.skin, about: COLOR_ABOUT.skin, tones: tones(SKIN_TONES, SKIN_TONE_NAMES) },
      { key: 'hair', default: DEFAULT_PALETTE.hair, about: COLOR_ABOUT.hair, tones: tones(HAIR_TONES, HAIR_TONE_NAMES) },
      { key: 'eyes', default: DEFAULT_PALETTE.eyes, about: COLOR_ABOUT.eyes },
      { key: 'brows', default: DEFAULT_PALETTE.hair, about: COLOR_ABOUT.brows },
      { key: 'mouth', default: DEFAULT_PALETTE.mouth, about: COLOR_ABOUT.mouth },
      { key: 'nails', default: bareNails(DEFAULT_PALETTE.skin), about: COLOR_ABOUT.nails },
    ],
    conditions: CONDITIONS.map((id) => ({ id, about: CONDITION_ABOUT[id] })),
    missing: MISSING_ABOUT,
    clashes: CLASHES.map((c) => ({ a: clashSide(c.a, theme), b: clashSide(c.b, theme), drops: c[c.drop][0], why: c.why })).filter((c) => c.a.ids.length && c.b.ids.length),
    presets: presetGroupsIn(theme).flatMap((g) =>
      g.names.map((name) => {
        const e = EVERYDAY_PRESETS[name];
        return e ? { name, world: g.world, theme: g.theme, walk: e.walk, about: e.about } : { name, world: g.world, theme: g.theme };
      }),
    ),
  };
}

/**
 * The same catalogue as a block of plain text, for a prompt: about a quarter of the JSON's size. One line per
 * part ("id: what it is. [who wears it] {colour channels}"), then the sliders, the face, the palette, wear
 * and what cannot be worn together.
 */
export function catalogueText(theme?: Among): string {
  const cat = describeCatalogue(theme);
  const out: string[] = [];
  out.push(`# Flexoid wardrobe${asked(theme) ? ': ' + cat.among : ''}`, '', ...cat.how, '');
  out.push('## Worlds', 'id: label (eras; cultures; genres). Starred: it dresses a whole person from a wardrobe of its own.', ...cat.worlds.map((w) => `- ${w.id}${w.standing ? '*' : ''}: ${w.label} (${[w.eras.join(', '), w.cultures.join(', '), w.genres.join(', ')].filter(Boolean).join('; ')})`), '');
  out.push('## Walks of life', 'In [brackets] after a part: who would wear it. No brackets: anyone.', ...cat.walks.map((w) => `- ${w.id}: ${w.about}`), '');
  out.push('## Who');
  for (const w of cat.person) out.push(`${w.key} (default ${w.default}): ${w.about}`, ...w.options.map((o) => `- ${o.id}: ${o.about}`));
  out.push('', '## Parts', 'One per slot. In {braces}: the colours that can be set.');
  for (const slot of cat.slots) {
    if (!slot.parts.length) continue;
    out.push('', `### ${slot.id} (${slot.label}): ${slot.about}`);
    for (const p of slot.parts) {
      const who = p.walks.length === WALKS.length ? '' : ` [${p.walks.join(', ') || 'nobody by chance'}]`;
      const own = Object.entries(p.keeps ?? {}).filter(([, what]) => what !== ITEM), places = Object.entries(p.keeps ?? {}).filter(([, what]) => what === ITEM);
      const keeps = (own.length ? ` (keeps ${own.map(([at, what]) => `${what} at ${at}`).join(', ')})` : '') + (places.length ? ` (a place for a small thing at ${places.map(([at]) => at).join(', ')})` : '');
      const made = p.variants ? ` (variant ${Object.entries(p.variants).map(([name, what]) => `"${name}": ${what.toLowerCase()}`).join('; ')})` : '';
      const shape = p.shape ? ` (shape ${Object.entries(p.shape).map(([name, s]) => `${name} ${s.min} to ${s.max}, ${s.default}`).join('; ')})` : '';
      out.push(`- ${p.id}: ${p.about}${who}${keeps}${made}${shape} {${Object.keys(p.channels).join(', ')}}`);
    }
  }
  out.push('', '## Body sliders', 'key: lowest to highest (default without age, build, frame or features). What it does.', ...cat.body.map((b) => `- ${b.key}: ${b.min} to ${b.max} (${b.default}). ${b.about}`));
  out.push('', '## Face', ...cat.face.map((f) => `- ${f.key}: ${f.options.join(', ')} (default ${f.default}). ${f.about}`));
  out.push('', '## Colours of the person', ...cat.colors.map((c) => `- ${c.key} (default ${c.default}): ${c.about}`));
  out.push('', '## Condition', ...cat.conditions.map((c) => `- ${c.id}: ${c.about}`));
  out.push('', '## Missing limbs', 'missing: { key: value }. Left out: nothing is missing.', ...cat.missing.map((m) => `- ${m.key}: ${m.options.join(', ')}${m.default ? ` (default ${m.default})` : ''}. ${m.about}`));
  if (cat.clashes.length) {
    const ids = (x: ClashSide) => `${x.slot} ${x.tag ? x.ids.join(', ') : '(any)'}`;
    out.push('', '## Not together', ...cat.clashes.map((c) => `- ${ids(c.a)} with ${ids(c.b)}: ${c.why}. The ${c.drops} comes off.`));
  }
  return out.join('\n') + '\n';
}

// ---- a JSON Schema for configs -----------------------------------------------------

export interface SchemaOptions {
  /**
   * Which colours an answer sets on a part: 'none' (ids only, the shortest answers), 'main' (the main colour
   * of each piece, the default) or 'all' (every channel any part of the slot has: complete, and long).
   */
  colors?: 'none' | 'main' | 'all';
  /**
   * The body sliders an answer sets on top of age, build, frame and features, which are always asked for. Default: none.
   * An answer may give -1 for "the usual value for such a person".
   */
  sliders?: (keyof BodyParams)[];
  /** True: an answer also says which limbs are missing (`missing`, with "none" for none) and fills the slots falseleg, falsehand and aid. Default false: nobody is missing anything. */
  limbs?: boolean;
  /**
   * How an answer says what is worn. 'slots' (the default): every slot by name, with "none" for an empty one. 'list':
   * a list of the pieces worn, each with its slot, and nothing said about the slots left empty: for a model that puts
   * something in every slot it is asked about. In it any id may be named with any slot (a strict format has no
   * unions to tie them), and `validateConfig` puts a part in the slot it belongs to. 'union': the same list with each
   * entry tied to its own slot's parts and colours by `anyOf`, for a format that takes unions.
   */
  parts?: 'slots' | 'list' | 'union';
}

type Schema = Record<string, unknown>;
/** Every key required, nothing else allowed: what a strict response format wants of an object. */
const obj = (properties: Record<string, Schema>, description?: string): Schema => ({
  type: 'object',
  ...(description ? { description } : {}),
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const hex = (what: string): Schema => ({ type: 'string', description: `${what} "#rrggbb", or "" for the default.` });
const choice = (options: readonly string[], description: string): Schema => ({ type: 'string', enum: [...options], description });

/**
 * A JSON Schema for a FlexoidConfig limited to one theme's parts (or to the whole catalogue), made to be
 * used as a strict response format: it has no optional keys, no unions and no numeric bounds, which is what
 * such formats cap or refuse. Every key is therefore required; "none" is the part id for an empty slot, ""
 * the colour for "keep the default" and -1 the slider for "the usual value". Slider ranges are in the
 * descriptions. The body comes from age, build, frame and features; name the sliders an answer should set as well.
 * With `parts: 'list'` what is worn is a list of pieces and an empty slot is one that is not named.
 * Pass whatever comes back through `validateConfig`, which clamps, clears the "none" and "", takes either form and reports.
 */
export function configSchema(theme?: Among, opts: SchemaOptions = {}): Schema {
  const colors = opts.colors ?? 'main';
  const sliders = BODY_PARAMS.filter((p) => opts.sliders?.includes(p.key));
  const slot = (id: SlotId): Schema => {
    const parts = listParts(id, theme);
    // everyone wears something on the legs: the one slot that cannot be empty
    const pick: Schema = { type: 'string', enum: [...parts.map((p) => p.id), ...(id === 'bottom' ? [] : ['none'])] };
    const about = `${SLOT_LABELS[id]}. ${SLOT_ABOUT[id]}`;
    if (colors === 'none') return { ...pick, description: about };
    const channels = colors === 'main' ? ['main'] : [...new Set(parts.flatMap((p) => Object.keys(p.channels)))];
    const what = (ch: string) => (colors === 'main' ? 'The main colour of the piece.' : `The ${ch} colour, where the chosen part has one.`);
    return obj({ id: pick, colors: obj(Object.fromEntries(channels.map((ch) => [ch, hex(what(ch))]))) }, about);
  };
  // a slot the theme has nothing for is left out
  const slots = SLOTS.filter((s) => listParts(s, theme).length && (opts.limbs || !(LIMB_SLOTS as readonly string[]).includes(s)));
  /** One piece of a list: its slot, its id and its colours, for the slots given (all of them, or the one of a union's branch). */
  const piece = (of: SlotId[]): Schema => {
    const parts = of.flatMap((s) => listParts(s, theme));
    const ids = (s: SlotId) => listParts(s, theme).map((p) => p.id).join(', ');
    const channels = colors === 'main' ? ['main'] : [...new Set(parts.flatMap((p) => Object.keys(p.channels)))];
    return obj(
      {
        slot: choice(of, of.length > 1 ? 'Where the piece is worn. ' + of.map((s) => `${s} (${SLOT_LABELS[s]}. ${SLOT_ABOUT[s]}): ${ids(s)}.`).join(' ') : `${SLOT_LABELS[of[0]]}. ${SLOT_ABOUT[of[0]]}`),
        id: { type: 'string', enum: [...new Set(parts.map((p) => p.id))], description: of.length > 1 ? 'The piece: one of the parts of its slot.' : 'The piece.' },
        ...(colors === 'none' ? {} : { colors: obj(Object.fromEntries(channels.map((ch) => [ch, hex(colors === 'main' ? 'The main colour of the piece.' : `The ${ch} colour, where the chosen part has one.`)]))) }),
      },
    );
  };
  const worn =
    'What the person has on: one entry for each piece, and none for a slot that stays empty. No slot twice, and always one for "bottom". ' +
    'List what such a person would wear and no more: hair, a top, a bottom and footwear, and for most people two to four things besides.';
  return obj(
    {
      ...Object.fromEntries(PERSON.map((w) => [w.key, choice(w.options, `${w.about} ${w.options.map((id) => `${id}: ${w.each[id]}`).join(' ')}`)])),
      ...(sliders.length ? { body: obj(Object.fromEntries(sliders.map((p) => [p.key, { type: 'number', description: `${p.about} ${p.min} to ${p.max}, or -1 for the usual value of the age, build, frame and features.` }])), 'Body sliders, on top of age, build, frame and features.') } : {}),
      colors: obj(Object.fromEntries((['skin', 'hair', 'eyes', 'mouth', 'nails'] as const).map((k) => [k, hex(COLOR_ABOUT[k])])), 'The colours of the person.'),
      face: obj(Object.fromEntries((Object.keys(FACE_OPTIONS) as (keyof FaceOptions)[]).map((k) => [k, choice(FACE_OPTIONS[k], `${FACE_ABOUT[k]} Default ${DEFAULT_FACE[k]}.`)]))),
      parts:
        opts.parts === 'list' || opts.parts === 'union'
          ? { type: 'array', description: worn, items: opts.parts === 'list' ? piece(slots) : { anyOf: slots.map((s) => piece([s])) } }
          : obj(Object.fromEntries(slots.map((s) => [s, slot(s)])), 'What is worn, one part per slot; "none" leaves a slot empty.'),
      ...(opts.limbs ? { missing: obj(Object.fromEntries(MISSING_ABOUT.map((m) => [m.key, choice(m.default ? m.options : ['none', ...m.options], m.about)])), 'A limb that is not there; "none" for a leg or a hand that is.') } : {}),
      condition: choice(CONDITIONS, 'How used the whole outfit is. ' + CONDITIONS.map((c) => `${c}: ${CONDITION_ABOUT[c]}`).join(' ')),
    },
    `A Flexoid character${asked(theme) ? ` for a ${labelOf(theme).toLowerCase()} world` : ''}.`,
  );
}

// ---- repairing a config ------------------------------------------------------------

export interface ConfigChange {
  /** Where in the config, e.g. "parts.hat" or "body.height". */
  path: string;
  problem: string;
  was: unknown;
  /** What is there now; undefined when the entry was taken out. */
  now: unknown;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** null, undefined and "" all mean "the default". */
const unset = (v: unknown) => v == null || (typeof v === 'string' && !v.trim());
/** "#abc", "ABCDEF", "#AbCdEf" → "#aabbcc" form, or null. */
function hexOf(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

/**
 * Make any object into a config that builds what it says. Returns the corrected config and a list of what
 * was changed: an age, build, frame or features that is none of the choices, unknown keys, slots and part ids (an id that only differs in spelling, or that is the part's
 * label, is repaired), parts from outside the theme, sliders out of range, colours that are not colours,
 * and parts that cannot be worn together. A config that needs no change comes back equal, with no changes.
 * `parts` may be a list of `{ slot, id, … }` as well (`configSchema`'s 'list' form): what comes back has it by slot, and
 * an entry whose id is no part of the slot it names goes to the one slot that has such a part.
 */
export function validateConfig(input: unknown, theme?: Among): { config: FlexoidConfig; changes: ConfigChange[] } {
  asked(theme); // (a world that is not there is refused, also where nothing is worn that would ask for it)
  const changes: ConfigChange[] = [];
  const note = (path: string, problem: string, was: unknown, now?: unknown) => changes.push({ path, problem, was, now });
  const config: FlexoidConfig = {};
  if (!isObj(input)) {
    note('', 'not a config object', input, {});
    return { config: { parts: { bottom: 'briefs' } }, changes };
  }
  for (const k of Object.keys(input)) if (!['age', 'build', 'frame', 'features', 'body', 'caricature', 'style', 'colors', 'face', 'parts', 'condition', 'detail', 'leftHanded', 'missing'].includes(k)) note(k, 'unknown key', input[k]);
  for (const w of PERSON) {
    const v = input[w.key];
    if (unset(v)) continue;
    const id = typeof v === 'string' ? w.options.find((o) => o === plain(v)) : undefined;
    if (!id) note(w.key, `not one of ${w.options.join(', ')}`, v);
    else {
      if (id !== v) note(w.key, 'spelling repaired', v, id);
      (config as Record<string, unknown>)[w.key] = id;
    }
  }
  /** Go through one section; null and undefined mean "the default" and pass silently. */
  const section = (name: string, each: (k: string, v: unknown, path: string) => void): void => {
    const v = input[name];
    if (v == null) return;
    if (!isObj(v)) return void note(name, 'not an object', v);
    for (const [k, x] of Object.entries(v)) if (!unset(x)) each(k, x, `${name}.${k}`);
  };

  const body: Partial<BodyParams> = {};
  section('body', (k, v, path) => {
    const spec = BODY_PARAMS.find((p) => p.key === k);
    if (!spec) return void note(path, 'unknown slider', v);
    if (typeof v !== 'number' || !isFinite(v)) return void note(path, 'not a number', v);
    // -1: the usual value for the age, build, frame and features
    if (v === -1) return;
    const [min, max] = sliderRange(spec, input.caricature === true), c = Math.min(max, Math.max(min, v));
    if (c !== v) note(path, `out of range ${min} to ${max}`, v, c);
    body[spec.key] = c;
  });
  if (input.body != null && isObj(input.body)) config.body = body;

  const colors: Partial<Palette> = {};
  section('colors', (k, v, path) => {
    if (!(k in COLOR_ABOUT)) return void note(path, 'unknown colour', v);
    const h = hexOf(v);
    if (!h) return void note(path, 'not a hex colour', v);
    if (h !== v) note(path, 'colour rewritten as #rrggbb', v, h);
    colors[k as keyof Palette] = h;
  });
  if (input.colors != null && isObj(input.colors)) config.colors = colors;

  const face: Partial<FaceOptions> = {};
  section('face', (k, v, path) => {
    const options = FACE_OPTIONS[k as keyof FaceOptions] as string[] | undefined;
    if (!options) return void note(path, 'unknown face option', v);
    if (!options.includes(v as string)) return void note(path, `not one of ${options.join(', ')}`, v);
    (face as Record<string, unknown>)[k] = v;
  });
  if (input.face != null && isObj(input.face)) config.face = face;

  if (!unset(input.condition)) {
    if (CONDITIONS.includes(input.condition as never)) config.condition = input.condition as FlexoidConfig['condition'];
    else note('condition', `not one of ${CONDITIONS.join(', ')}`, input.condition);
  }
  if (input.caricature != null) {
    if (typeof input.caricature !== 'boolean') note('caricature', 'not true or false', input.caricature);
    else if (input.caricature) config.caricature = true;
  }
  if (!unset(input.style)) {
    const s = input.style, parts = ['shape', 'surface', 'lines', 'motion'];
    if (typeof s === 'string') {
      if (s in STYLES) config.style = s as StyleName;
      else note('style', `not one of ${STYLE_NAMES.join(', ')}`, s);
    } else if (typeof s === 'number' || isObj(s)) {
      const range = (v: unknown, path: string): number | undefined => {
        if (typeof v !== 'number' || !isFinite(v)) return void note(path, 'not a number', v);
        // (2 is the faceted look, which is no place on the dial)
        const c = v === FACETED ? v : Math.min(1, Math.max(0, v));
        if (c !== v) note(path, 'outside 0 to 1', v, c);
        return c;
      };
      if (typeof s === 'number') config.style = range(s, 'style');
      else {
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(s)) {
          if (!parts.includes(k)) { note(`style.${k}`, 'unknown key', v); continue; }
          const c = range(v, `style.${k}`);
          if (c !== undefined) out[k] = c;
        }
        if (Object.keys(out).length) config.style = out;
      }
    } else note('style', 'not a name, a number or an object', s);
  }
  if (input.leftHanded != null) {
    if (typeof input.leftHanded !== 'boolean') note('leftHanded', 'not true or false', input.leftHanded);
    else if (input.leftHanded) config.leftHanded = true;
  }
  if (input.missing != null) {
    if (!isObj(input.missing)) note('missing', 'not an object', input.missing);
    else {
      const m: Record<string, string> = {};
      for (const [k, v] of Object.entries(input.missing)) {
        const about = MISSING_ABOUT.find((x) => x.key === k);
        if (!about) note(`missing.${k}`, 'unknown key', v);
        else if (unset(v) || v === 'none') continue;
        else {
          const word = typeof v === 'string' ? plain(v) : '';
          const id = about.options.find((o) => plain(o) === word) ?? (about.default ? undefined : { left: 'L', right: 'R' }[word]);
          if (!id) note(`missing.${k}`, `not one of ${about.options.join(', ')}`, v);
          else {
            if (id !== v) note(`missing.${k}`, 'spelling repaired', v, id);
            m[k] = id;
          }
        }
      }
      for (const [at, limb] of [['legAt', 'leg'], ['handAt', 'hand']]) {
        if (m[at] && !m[limb]) {
          note(`missing.${at}`, `no ${limb} is missing`, m[at]);
          delete m[at];
        }
      }
      if (m.leg || m.hand) config.missing = m as Missing;
    }
  }
  if (input.detail != null) {
    if (typeof input.detail !== 'number' || !isFinite(input.detail)) note('detail', 'not a number', input.detail);
    else {
      config.detail = Math.min(2, Math.max(0.4, input.detail));
      if (config.detail !== input.detail) note('detail', 'out of range 0.4 to 2', input.detail, config.detail);
    }
  }

  const parts: NonNullable<FlexoidConfig['parts']> = {};
  const worn: Partial<Record<SlotId, PartDef>> = {};
  /** The part of a slot by its id as given, by one that only differs in spelling, or by its label. */
  const partOf = (slot: SlotId, want: string): PartDef | undefined => {
    const all = listParts(slot);
    return getPart(slot, want) ?? all.find((p) => plain(p.id) === plain(want)) ?? all.find((p) => plain(p.label) === plain(want));
  };
  let given = input.parts;
  if (Array.isArray(given)) {
    // a list of what is worn: by slot from here on, the first entry of a slot staying
    const bySlot: Record<string, unknown> = {};
    given.forEach((e: unknown, i: number) => {
      const path = `parts[${i}]`;
      if (!isObj(e) || typeof e.id !== 'string') return void note(path, 'not { slot, id }', e);
      const id = e.id;
      if (unset(id) || plain(id) === 'none') return;
      const named = typeof e.slot === 'string' ? SLOTS.find((s) => plain(s) === plain(e.slot as string)) : undefined;
      // an id that is no part of the slot named, or none of this world, and a part of one other only, is worn there
      const own = named && partOf(named, id), home = own && belongs(own, theme) ? [] : SLOTS.filter((s) => partOf(s, id) && belongs(partOf(s, id)!, theme));
      const slot = home.length === 1 ? home[0] : named;
      if (!slot) return void note(`${path}.slot`, 'unknown slot', e.slot);
      if (slot !== e.slot) note(`${path}.slot`, named && slot !== named ? `${id} is worn in the slot ${slot}` : 'spelling repaired', e.slot, slot);
      if (slot in bySlot) return void note(path, `a second piece for the slot ${slot}`, e);
      const { slot: _, ...rest } = e;
      bySlot[slot] = rest;
    });
    given = bySlot;
  } else if (given != null && !isObj(given)) note('parts', 'not an object or a list', given);
  for (const [k, v] of Object.entries(isObj(given) ? given : {})) {
    const path = `parts.${k}`;
    if (!SLOTS.includes(k as SlotId)) {
      note(path, 'unknown slot', v);
      continue;
    }
    const slot = k as SlotId;
    if (v == null) {
      parts[slot] = null;
      continue;
    }
    const want = typeof v === 'string' ? v : isObj(v) ? v.id : undefined;
    if (typeof want !== 'string') {
      note(path, 'not a part id or { id }', v, null);
      parts[slot] = null;
      continue;
    }
    if (unset(want) || plain(want) === 'none') {
      parts[slot] = null;
      continue;
    }
    const def = partOf(slot, want);
    if (!def) {
      note(path, 'no such part', want, null);
      parts[slot] = null;
      continue;
    }
    if (def.id !== want) note(path, 'id repaired', want, def.id);
    if (!belongs(def, theme)) {
      note(path, `not ${/^[aeiou]/i.test(labelOf(theme)) ? 'an' : 'a'} ${labelOf(theme).toLowerCase()} part`, def.id, null);
      parts[slot] = null;
      continue;
    }
    const sel: PartSelection = { id: def.id };
    if (isObj(v)) {
      for (const key of Object.keys(v)) if (!['id', 'colors', 'condition', 'variant', 'shape', 'filled', 'mirror'].includes(key)) note(`${path}.${key}`, 'unknown key', v[key]);
      if (v.colors != null && !isObj(v.colors)) note(`${path}.colors`, 'not an object', v.colors);
      for (const [ch, col] of Object.entries(isObj(v.colors) ? v.colors : {})) {
        if (unset(col)) continue;
        if (!def.channels[ch]) {
          note(`${path}.colors.${ch}`, `no such colour on ${def.id}: it has ${Object.keys(def.channels).join(', ')}`, col);
          continue;
        }
        const h = hexOf(col);
        if (!h) {
          note(`${path}.colors.${ch}`, 'not a hex colour', col);
          continue;
        }
        if (h !== col) note(`${path}.colors.${ch}`, 'colour rewritten as #rrggbb', col, h);
        (sel.colors ??= {})[ch] = h;
      }
      if (!unset(v.condition)) {
        if (CONDITIONS.includes(v.condition as never)) sel.condition = v.condition as PartSelection['condition'];
        else note(`${path}.condition`, `not one of ${CONDITIONS.join(', ')}`, v.condition);
      }
      if (!unset(v.variant)) {
        if (typeof v.variant === 'string' && def.variants?.[v.variant]) sel.variant = v.variant;
        else note(`${path}.variant`, def.variants ? `${def.id} is made as ${Object.keys(def.variants).join(', ')}, or as it is` : `${def.id} is made one way`, v.variant);
      }
      if (!unset(v.shape)) {
        if (!isObj(v.shape)) note(`${path}.shape`, 'not an object', v.shape);
        else {
          for (const [k, n] of Object.entries(v.shape)) {
            const s = def.shape?.[k];
            if (!s) note(`${path}.shape.${k}`, def.shape ? `${def.id} has the sliders ${Object.keys(def.shape).join(', ')}` : `${def.id} has no sliders`, n);
            else if (typeof n !== 'number' || !isFinite(n)) note(`${path}.shape.${k}`, 'not a number', n);
            else if (n < s.min || n > s.max) note(`${path}.shape.${k}`, `outside ${s.min} to ${s.max}`, n, Math.min(s.max, Math.max(s.min, n)));
          }
          const shape = shapeOf(def, v.shape);
          if (shape) sel.shape = shape;
        }
      }
      // only a part that keeps something can be worn the other way round, and only one with a thing of its own empty
      for (const key of ['filled', 'mirror'] as const) {
        if (v[key] == null) continue;
        if (typeof v[key] !== 'boolean') note(`${path}.${key}`, 'not true or false', v[key]);
        else if (key === 'mirror' && slot === 'aid') sel.mirror = v.mirror as boolean;
        else if (!def.keeps) note(`${path}.${key}`, `${def.id} keeps nothing`, v[key]);
        else if (key === 'filled' && Object.values(def.keeps).every((what) => what === ITEM)) note(`${path}.${key}`, `${def.id} keeps nothing of its own`, v[key]);
        else if (key === 'mirror' || v[key] === false) sel[key] = v[key] as boolean;
      }
    }
    parts[slot] = Object.keys(sel).length > 1 ? sel : def.id;
    worn[slot] = def;
  }
  for (const { clash, drop, keep } of findClashes(worn)) {
    note(`parts.${drop}`, `cannot be worn with ${keep} ${worn[keep]!.id}: ${clash.why}`, worn[drop]!.id, null);
    parts[drop] = null;
    delete worn[drop];
  }
  // a false limb is worn where one is missing
  for (const [slot, limb] of [['falseleg', 'leg'], ['falsehand', 'hand']] as const) {
    if (!worn[slot] || cleanMissing(config.missing)?.[limb]) continue;
    note(`parts.${slot}`, `no ${limb} is missing (missing.${limb})`, worn[slot]!.id, null);
    parts[slot] = null;
    delete worn[slot];
  }
  // (a top that clothes the hips itself, a swimsuit, is enough below the waist)
  if (!worn.bottom && !worn.top?.tags?.includes('hips')) {
    note('parts.bottom', 'nothing worn below the waist', (isObj(given) ? given.bottom : undefined) ?? null, 'briefs');
    parts.bottom = 'briefs';
  }
  config.parts = parts;
  return { config, changes };
}

/**
 * What a config has on as a list, slot by slot in the usual order (`configSchema`'s 'list' form): for showing a model
 * people dressed the way its answer is wanted.
 */
export function wornParts(config: FlexoidConfig): ({ slot: SlotId } & PartSelection)[] {
  return SLOTS.flatMap((slot) => {
    const sel = config.parts?.[slot];
    return sel ? [{ slot, ...(typeof sel === 'string' ? { id: sel } : sel) }] : [];
  });
}
