import { cleanMissing, LIMB_SLOTS, Missing } from './limbs';
import { BODY_PARAMS, BodyParams, DEFAULT_BODY, LATER_PARAMS } from './core/params';
import { FACE_OPTIONS, FaceOptions } from './body/body';
import { Condition, FlexoidConfig, HAIR_TONES, PartSelection, SKIN_TONES } from './config';
import { findClashes } from './parts/clash';
import { getPart, listParts, PartDef, shapeOf, SlotId, SLOTS, Theme, Walk } from './parts/types';
import { Asked, asked, Culture, CULTURES, Setting } from './parts/worlds';
import { Age, AGES, BodyFrame, Build, BUILDS, Features, FEATURES, FRAMES, Person, personBody } from './person';

/** Small seedable generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** How often each slot is left empty in a random character. */
const EMPTY_CHANCE: Record<SlotId, number> = { hair: 0.06, beard: 0.72, hat: 0.5, glasses: 0.68, top: 0.03, bottom: 0, boots: 0.08, gloves: 0.6, cape: 0.72, neck: 0.72, back: 0.75, belt: 0.45, harness: 0.7, arms: 0.6, legs: 0.6, mask: 0.85, shoulders: 0.8, hip: 0.6, wear: 0.65, falseleg: 1, falsehand: 1, aid: 1, ears: 0.8, marks: 1 };

export interface RandomOptions extends Person, Setting {
  /** Dress the character from one kind of world: one of the six themes. A `world`, or an `era`, a `culture` and `genres`, say it more closely and are taken instead where given. */
  theme?: Theme | null;
  /** Dress it for a walk of life. With this, or an age, build, frame or features, the result is an ordinary person of that kind. */
  walk?: Walk;
  /**
   * A limb is missing: true for one drawn by chance (a leg or a hand, sometimes both, with what that world wears in
   * its place, or nothing, and a crutch or a cane), or the limbs themselves (`{ leg: 'L' }`). Left out, as usual, nobody is missing anything.
   */
  missing?: boolean | Missing;
}

/** The dress of a culture alone: what makes somebody one of its people. */
const DRESS: SlotId[] = ['top', 'bottom'];

/**
 * What a random character is dressed from. A theme is the whole of it, as ever. A world, or an era, that names no
 * culture has people of every culture in it, but each of them keeps to one: the seed draws it (by how much each has to
 * wear there, most often none, which is what anyone wears), and the parts are that culture's and anyone's.
 */
export function randomWardrobe(seed: number, opts: Pick<RandomOptions, 'theme' | keyof Setting> = {}): Asked | null {
  const where = asked({ world: opts.world, era: opts.era, culture: opts.culture, genres: opts.genres });
  if (!where) return asked(opts.theme);
  if (where.cultures.length) return where;
  const dressed = (own: Culture | null) => (['top', 'bottom', 'boots'] as SlotId[]).every((s) => listParts(s, { ...where, own }).some((p) => p.walks?.length !== 0));
  const plain = new Set(DRESS.flatMap((s) => listParts(s, { ...where, own: null })));
  const odds = [null, ...CULTURES].map((own) => (!dressed(own) ? 0 : own ? DRESS.flatMap((s) => listParts(s, { ...where, own })).filter((p) => !plain.has(p)).length : plain.size));
  const r = rng(Math.imul(seed + 1, 0x9e3779b1) ^ 0x51ed270b);
  let x = r() * odds.reduce((a, b) => a + b, 0);
  const i = odds.findIndex((o) => (x -= o) < 0);
  return { ...where, own: i > 0 ? CULTURES[i - 1] : null };
}

const isLimbSlot = (slot: SlotId): boolean => (LIMB_SLOTS as readonly string[]).includes(slot);

/** What a random character with a limb missing has: the limbs, and what is worn and carried for them. Drawn from a stream of its own, so the rest of the character is the one its seed always gave. */
export function randomMissing(seed: number, opts: Pick<RandomOptions, 'theme' | 'missing' | keyof Setting> = {}, among: Asked | null = randomWardrobe(seed, opts)): { missing: Missing; parts: Partial<Record<SlotId, string | null>> } | null {
  if (!opts.missing) return null;
  const r = rng(Math.imul(seed + 11, 0x27d4eb2f) ^ 0x165667b1);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const side = () => (r() < 0.5 ? 'L' : 'R') as 'L' | 'R';
  const which = r(), high = r(), up = r();
  const drawn: Missing = which < 0.45 ? { leg: side() } : which < 0.9 ? { hand: side() } : { leg: side(), hand: side() };
  if (drawn.leg && high < 0.25) drawn.legAt = 'thigh';
  if (drawn.hand && up < 0.25) drawn.handAt = 'forearm';
  const missing = cleanMissing(opts.missing === true ? drawn : opts.missing);
  if (!missing) return null;
  const of = (slot: SlotId, bare: number) => {
    const options = listParts(slot, among);
    const none = r() < bare, id = options.length ? pick(options).id : null;
    return none ? null : id;
  };
  const leg = of('falseleg', 0.2), hand = of('falsehand', 0.3), aid = of('aid', 0.45);
  // nobody stands on one leg for long with nothing to lean on
  const lean = listParts('aid', among).find((p) => p.tags?.includes('crutch'))?.id ?? null;
  return { missing, parts: { falseleg: missing.leg ? leg : null, falsehand: missing.hand ? hand : null, aid: missing.leg ? (leg ? aid : (lean ?? aid)) : null } };
}

/** Stones as they are set in an ear: pearl, garnet, jade, sapphire, amber, jet, turquoise. */
const STONES = ['#e9e4d6', '#8a1c2a', '#2f8a7a', '#2c5fa8', '#c8862a', '#1c1c22', '#3fb0b8'];

/**
 * What a character drawn by chance wears in its ears, where `often` of them wear anything there. Earrings came after
 * the rest and are drawn from a stream of their own, as what is for a missing limb is, so that a seed gives the
 * character it always gave. `single` is how many of the wearers have one ear done and not both.
 */
function randomEars(seed: number, among: Asked | null, often: number, single = 0.1, suits: (p: PartDef) => boolean = () => true): PartSelection | string | null {
  const r = rng(Math.imul(seed + 17, 0x2c1b3c6d) ^ 0x297a2d39);
  const any = r(), which = r(), one = r(), side = r(), set = r(), stone = r(), silver = r();
  // (the jewels that hang in a lobe: what else is worn in an ear is not put there by chance)
  const options = listParts('ears', among).filter((p) => p.tags?.includes('jewel') && suits(p));
  if (!options.length || any >= often) return null;
  const def = options[Math.floor(which * options.length)], sel: PartSelection = { id: def.id }, colors: Record<string, string> = {};
  if (one < single) sel.variant = side < 0.5 ? 'left' : 'right';
  if (def.channels.stone && set < 0.6) colors.stone = STONES[Math.floor(stone * STONES.length)];
  if (silver < 0.35) colors.main = '#c4c8ce';
  if (Object.keys(colors).length) sel.colors = colors;
  return sel.variant || sel.colors ? sel : def.id;
}

/** A character as drawn, with the limbs asked for missing. */
/** Nobody's hair is quite the cut in the book: some of its sliders strayed a little, drawn from a stream of its own as the earrings are. */
function ownHair(seed: number, hair: PartSelection | string | null | undefined): PartSelection | string | null | undefined {
  if (typeof hair !== 'string') return hair;
  const def = getPart('hair', hair), r = rng(Math.imul(seed + 23, 0x165667b1) ^ 0x5bd1e995), shape: Record<string, number> = {};
  for (const [k, s] of Object.entries(def?.shape ?? {})) {
    const any = r(), far = (r() + r() - 1) * 0.55;
    if (any < 0.6) shape[k] = s.base + far * (far < 0 ? s.base - s.min : s.max - s.base);
  }
  const own = def && shapeOf(def, shape);
  return own ? { id: hair, shape: own } : hair;
}

function less(config: FlexoidConfig, seed: number, opts: RandomOptions): FlexoidConfig {
  const m = randomMissing(seed, opts);
  return m ? { ...config, parts: { ...config.parts, ...m.parts }, missing: m.missing } : config;
}

/**
 * A random but coherent character. Pass a seed for a repeatable result, and a theme to dress it for one kind
 * of world. With a walk of life (or an age, build, frame or features) it is one of the people of that world, built by
 * `randomPerson`; without, anything the wardrobe holds on a body of any shape.
 */
export function randomConfig(seed: number = Math.floor(Math.random() * 2 ** 31), opts: RandomOptions = {}): FlexoidConfig {
  if (opts.walk || opts.age || opts.build || opts.frame || opts.features) return randomPerson(seed, opts);
  return less(drawConfig(seed, opts), seed, opts);
}

function drawConfig(seed: number, opts: RandomOptions): FlexoidConfig {
  const r = rng(seed), among = randomWardrobe(seed, opts);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  // a small palette of related hues keeps the outfit from looking like confetti
  const base = r();
  const hues = [base, (base + 0.08 + r() * 0.1) % 1, (base + 0.45 + r() * 0.15) % 1];
  // worn, everyday colours: mostly muted, the odd saturated accent
  const cloth = () => (r() < 0.35 ? hsl(0.08, 0.06, 0.1 + r() * 0.7) : hsl(pick(hues), 0.14 + r() * (r() < 0.2 ? 0.5 : 0.28), 0.2 + r() * 0.36));

  const body: Partial<BodyParams> = {};
  for (const p of BODY_PARAMS) {
    if (LATER_PARAMS.includes(p.key)) continue;
    // cluster around the default with the occasional outlier
    const spread = r() < 0.2 ? 1 : 0.45;
    // (the top of the bust slider is for whoever asks for it: a figure drawn at random has the bust it had when the slider ended at 1)
    const max = p.key === 'bust' ? Math.min(1, p.max) : p.max;
    const v = p.def + (r() + r() - 1) * spread * (r() < 0.5 ? p.def - p.min : max - p.def);
    body[p.key] = Math.round(Math.min(max, Math.max(p.min, v)) * 100) / 100;
  }
  if (r() < 0.5) body.bust = 0;
  if (r() < 0.7) body.belly = 0;
  if (r() < 0.85) body.earPoint = 0;
  // the shape of the face came later: it is drawn from streams of its own, so a seed still gives the character it always gave, with a face of its own
  const features = randomFeatures(seed, body.bust ? 'feminine' : 'masculine');
  const typed = personBody({ features });
  for (const k of ['jaw', 'eyeSize', 'eyeSpacing', 'noseSize', 'earSize'] as const) {
    const p = BODY_PARAMS.find((q) => q.key === k)!;
    body[k] = Math.round(Math.min(p.max, Math.max(p.min, (body[k]! * typed[k]) / DEFAULT_BODY[k])) * 100) / 100;
  }
  Object.assign(body, randomFace(seed, typed));

  const face = {} as FaceOptions;
  // the lashes go with the body and take no draw of their own, so a seed gives the character it always gave
  for (const k of Object.keys(FACE_OPTIONS) as (keyof FaceOptions)[]) if (k !== 'lashes') (face as any)[k] = pick(k === 'lines' ? FACE_OPTIONS.lines.slice(0, 3) : FACE_OPTIONS[k]);
  face.lashes = body.bust ? 'full' : 'plain';
  if (r() < 0.6) face.mouth = 'neutral';
  if (r() < 0.55) face.stubble = 'none';

  const parts: FlexoidConfig['parts'] = {};
  for (const slot of SLOTS) {
    // what is for a missing limb takes no draw, nor do earrings, which have a stream of their own: a seed gives the character it always gave
    if (isLimbSlot(slot) || slot === 'ears' || slot === 'marks') continue;
    const options = listParts(slot, among);
    if (!options.length || r() < EMPTY_CHANCE[slot]) {
      parts[slot] = null;
      continue;
    }
    const def = pick(options);
    const colors: Record<string, string> = {};
    const main = def.channels.main;
    // recolour cloth-like main channels; leave skin/hair/metal/glass defaults alone
    if (main && !main.color.startsWith('@') && (!main.kind || ['cloth', 'denim', 'knit', 'felt', 'leather'].includes(main.kind)) && r() < 0.85) colors.main = cloth();
    parts[slot] = Object.keys(colors).length ? { id: def.id, colors } : def.id;
  }
  parts.ears = randomEars(seed, among, 1 - EMPTY_CHANCE.ears);
  parts.hair = ownHair(seed, parts.hair);
  // most people look after their clothes; a few have been through something
  const w = r();
  const condition = w < 0.4 ? 'pristine' : w < 0.75 ? 'worn' : w < 0.92 ? 'ragged' : 'torn';
  return {
    features,
    condition,
    body,
    face,
    parts,
    colors: {
      skin: pick(r() < 0.96 ? SKIN_TONES.slice(0, 8) : SKIN_TONES),
      hair: pick(r() < 0.92 ? HAIR_TONES.slice(0, 9) : HAIR_TONES),
      eyes: pick(['#4a3222', '#5a3d25', '#3a2618', '#6b5a3a', '#56708c', '#4a78a8', '#4d7a4a', '#6f7a80']),
    },
  };
}

/** How far each slider of the face's shape strays from where it starts: as a share of the start, or (either side of 0) as such. */
const FACE_SPREAD: Partial<Record<keyof BodyParams, number>> = { faceWidth: 0.1, cheeks: 0.24, chin: 0.26, noseWidth: 0.26, noseBridge: 0.85, lips: 0.3, mouthWidth: 0.15, eyeTilt: 0.8 };

/** A face of one's own: the sliders of its shape, strayed from `base` by a draw that depends on nothing but the seed. */
export function randomFace(seed: number, base: BodyParams = DEFAULT_BODY, spread = 1): Partial<BodyParams> {
  const r = rng(Math.imul(seed + 7, 0x85ebca6b) ^ 0x1b873593);
  const out: Partial<BodyParams> = {};
  for (const key of Object.keys(FACE_SPREAD) as (keyof BodyParams)[]) {
    const p = BODY_PARAMS.find((q) => q.key === key)!;
    const d = (r() + r() - 1) * FACE_SPREAD[key]! * spread;
    out[key] = Math.round(Math.min(p.max, Math.max(p.min, p.min < 0 ? base[key] + d : base[key] * (1 + d))) * 100) / 100;
  }
  return out;
}

type Odds<T extends string> = Partial<Record<T, number>>;

/** How often each kind of face turns up: any of them on anybody, some more on one frame than the other. */
const FEATURE_ODDS: Record<BodyFrame, Record<Features, number>> = {
  masculine: { even: 2, square: 2, long: 1.4, round: 1.2, heart: 0.5, hawk: 1.2, broad: 1.4, fine: 0.6, heavy: 1.2, lean: 1.4 },
  feminine: { even: 2, square: 0.7, long: 1.2, round: 1.4, heart: 2, hawk: 0.8, broad: 1.4, fine: 2, heavy: 0.6, lean: 1 },
};

/** The kind of face a seed has: like `randomFace`, a draw that depends on nothing but the seed. */
export function randomFeatures(seed: number, frame: BodyFrame = 'masculine'): Features {
  const odds = FEATURE_ODDS[frame];
  let x = rng(Math.imul(seed + 13, 0xc2b2ae35) ^ 0x27d4eb2f)() * FEATURES.reduce((s, k) => s + odds[k], 0);
  for (const k of FEATURES) if ((x -= odds[k]) < 0) return k;
  return 'even';
}

/** Who does the work of a town: the builds of each walk of life, by how common they are. */
const BUILD_ODDS: Record<Walk, Odds<Build>> = {
  labourer: { average: 4, heavy: 2.5, athletic: 2.5, slight: 1 },
  townsfolk: { average: 5, slight: 2, heavy: 2.5, athletic: 0.5 },
  learned: { average: 4, slight: 3.5, heavy: 2.5 },
  gentry: { average: 4, slight: 2.5, heavy: 3, athletic: 0.5 },
  guard: { athletic: 5, heroic: 2.5, average: 1.5, heavy: 1 },
  rogue: { athletic: 4, slight: 3, average: 2.5, heroic: 0.5 },
  traveller: { average: 4, athletic: 3, slight: 2, heavy: 1 },
  performer: { average: 4, slight: 3, athletic: 2.5, heavy: 0.5 },
};
/** Children and elders among them. Nobody sends a child to stand guard. */
const AGE_ODDS: Record<Walk, Odds<Age>> = {
  labourer: { adult: 0.77, elder: 0.17, child: 0.06 },
  townsfolk: { adult: 0.68, elder: 0.2, child: 0.12 },
  learned: { adult: 0.7, elder: 0.3 },
  gentry: { adult: 0.7, elder: 0.24, child: 0.06 },
  guard: { adult: 0.94, elder: 0.06 },
  rogue: { adult: 0.92, elder: 0.08 },
  traveller: { adult: 0.74, elder: 0.2, child: 0.06 },
  performer: { adult: 0.8, elder: 0.1, child: 0.1 },
};
/** How often an ordinary person wears something in a slot, and what each walk of life changes about that. */
const WORN: Record<SlotId, number> = { hair: 0.96, beard: 0.35, hat: 0.3, glasses: 0.12, top: 1, bottom: 1, boots: 1, gloves: 0.1, cape: 0.04, neck: 0.25, back: 0.1, belt: 0.45, harness: 0.12, arms: 0.15, legs: 0.05, mask: 0.02, shoulders: 0.02, hip: 0.3, wear: 0.1, falseleg: 0, falsehand: 0, aid: 0, ears: 0.35, marks: 0 };
const WORN_BY: Record<Walk, Partial<Record<SlotId, number>>> = {
  labourer: { hat: 0.45, gloves: 0.3, harness: 0.4, belt: 0.5, hip: 0.4, wear: 0.25, ears: 0.2 },
  townsfolk: { neck: 0.3 },
  learned: { glasses: 0.4, neck: 0.35, hip: 0.35 },
  gentry: { hat: 0.45, gloves: 0.3, cape: 0.2, neck: 0.5, arms: 0.3, ears: 0.6 },
  guard: { ears: 0.15, hat: 0.6, gloves: 0.6, cape: 0.15, back: 0.35, belt: 0.8, harness: 0.5, legs: 0.4, shoulders: 0.45, hip: 0.5 },
  rogue: { hat: 0.4, gloves: 0.4, cape: 0.15, back: 0.3, mask: 0.25, hip: 0.5, wear: 0.25, ears: 0.5 },
  traveller: { hat: 0.5, cape: 0.2, neck: 0.4, back: 0.65, hip: 0.45, wear: 0.2 },
  performer: { hat: 0.35, neck: 0.4, arms: 0.3, cape: 0.12, ears: 0.55 },
};
/** Who goes armed. A part tagged `weapon` is left to them. */
const ARMED: Walk[] = ['guard', 'rogue', 'traveller', 'gentry'];
/** Hair by who wears it; a cut not named here is picked like any other part. */
const HAIR_ODDS: Record<'man' | 'woman' | 'boy' | 'girl' | 'oldman' | 'oldwoman', Record<string, number>> = {
  man: { short: 4, buzz: 2, quiff: 2, balding: 1, spiky: 1, afro: 1, ponytail: 0.6, long: 0.6, bun: 0.3, bob: 0.2, pigtails: 0, braid: 0.2, plaits: 0,
    undercut: 1.6, sidepart: 2.5, flattop: 0.5, bowl: 0.4, pixie: 0, mullet: 0.4, curls: 1.6, ringlets: 0.1, locs: 0.5, cornrows: 0.4, puffs: 0, topknot: 0.4, sideknot: 0.8, halfup: 0.1, crownbraid: 0, chignon: 0, sidebraid: 0, tonsure: 1.5, sidecut: 0.2, beehive: 0, spacebuns: 0 },
  woman: { ponytail: 3, bob: 3, long: 3, bun: 2.5, short: 1, afro: 1, pigtails: 0.5, quiff: 0.3, buzz: 0.2, spiky: 0.2, balding: 0, braid: 2, plaits: 1,
    undercut: 0.2, sidepart: 0.2, flattop: 0, bowl: 0.1, pixie: 1.4, mullet: 0.1, curls: 0.8, ringlets: 1.6, locs: 0.6, cornrows: 0.4, puffs: 0.3, topknot: 0.2, sideknot: 0, halfup: 1.8, crownbraid: 1, chignon: 1.8, sidebraid: 1.4, tonsure: 0, sidecut: 0.5, beehive: 0.4, spacebuns: 0.3 },
  boy: { short: 4, spiky: 2, quiff: 1, afro: 1, buzz: 1, bob: 0.6, ponytail: 0.2, long: 0.2, bun: 0, pigtails: 0, balding: 0, mohawk: 0, braid: 0, plaits: 0,
    undercut: 0.6, sidepart: 1, flattop: 0.2, bowl: 1.5, pixie: 0, mullet: 0.1, curls: 1.6, ringlets: 0, locs: 0.2, cornrows: 0.4, puffs: 0, topknot: 0, sideknot: 0, halfup: 0, crownbraid: 0, chignon: 0, sidebraid: 0, tonsure: 0, sidecut: 0, beehive: 0, spacebuns: 0 },
  girl: { pigtails: 3, ponytail: 3, bob: 2.5, long: 2, short: 1, afro: 1, bun: 0.6, spiky: 0.2, quiff: 0.1, buzz: 0, balding: 0, mohawk: 0, braid: 2, plaits: 2.5,
    undercut: 0, sidepart: 0, flattop: 0, bowl: 0.5, pixie: 0.5, mullet: 0, curls: 0.8, ringlets: 1.5, locs: 0.3, cornrows: 0.6, puffs: 1.2, topknot: 0, sideknot: 0, halfup: 1.2, crownbraid: 0.5, chignon: 0, sidebraid: 1, tonsure: 0, sidecut: 0, beehive: 0, spacebuns: 1 },
  oldman: { balding: 4, short: 3, buzz: 1.5, long: 0.4, ponytail: 0.3, quiff: 0.3, afro: 0.3, spiky: 0, bun: 0, bob: 0, pigtails: 0, mohawk: 0, braid: 0, plaits: 0,
    undercut: 0, sidepart: 2, flattop: 0.1, bowl: 0.2, pixie: 0, mullet: 0.1, curls: 0.6, ringlets: 0, locs: 0.2, cornrows: 0, puffs: 0, topknot: 0.1, sideknot: 0.2, halfup: 0, crownbraid: 0, chignon: 0, sidebraid: 0, tonsure: 1.5, sidecut: 0, beehive: 0, spacebuns: 0 },
  oldwoman: { bun: 4, bob: 3, short: 2, long: 1, ponytail: 0.6, afro: 0.5, pigtails: 0, quiff: 0, buzz: 0, spiky: 0, balding: 0, mohawk: 0, braid: 1.5, plaits: 0.3,
    undercut: 0, sidepart: 0.1, flattop: 0, bowl: 0.2, pixie: 1.2, mullet: 0, curls: 2, ringlets: 0.2, locs: 0.2, cornrows: 0, puffs: 0, topknot: 0, sideknot: 0, halfup: 0.2, crownbraid: 0.8, chignon: 2.5, sidebraid: 0.2, tonsure: 0, sidecut: 0, beehive: 0.5, spacebuns: 0 },
};
/** How the clothes of each walk of life have been kept: pristine, worn, ragged, torn. */
const KEPT: Record<Walk, number[]> = {
  labourer: [0.2, 0.55, 0.22, 0.03],
  townsfolk: [0.45, 0.45, 0.1, 0],
  learned: [0.7, 0.28, 0.02, 0],
  gentry: [0.78, 0.22, 0, 0],
  guard: [0.3, 0.55, 0.13, 0.02],
  rogue: [0.15, 0.45, 0.3, 0.1],
  traveller: [0.2, 0.5, 0.26, 0.04],
  performer: [0.5, 0.4, 0.1, 0],
};
/** Hues of everyday cloth by how common they are: blue, brown, olive, ochre, dull red, teal, and now and then purple or pink. */
const DYES: Record<string, number> = { 0.6: 3, 0.07: 3, 0.21: 2, 0.12: 1.5, 0.01: 1.5, 0.5: 1, 0.78: 0.4, 0.92: 0.3 };
const WORSE: Condition[] = ['pristine', 'worn', 'ragged', 'torn'];
const BROWN_EYES = ['#4a3222', '#5a3d25', '#3a2618', '#6b5a3a'];
const LIGHT_EYES = ['#56708c', '#4a78a8', '#4d7a4a', '#6f7a80'];

/**
 * One of the ordinary people of a world: a labourer, a clerk, a guard, a child of the town. The age, build
 * and frame are drawn as they fall in such a crowd (or taken from the options), the clothes are those that
 * walk of life wears in that theme, nothing clashes, skin runs over the whole range of tones and hair goes
 * with it. The same seed and options always give the same person.
 */
export function randomPerson(seed: number = Math.floor(Math.random() * 2 ** 31), opts: RandomOptions = {}): FlexoidConfig {
  // a stream of its own, so a seed gives unrelated people with and without a walk of life
  const r = rng(Math.imul(seed + 1, 0x9e3779b1) ^ 0x27d4eb2f);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const weigh = <T extends string>(odds: Odds<T>): T => {
    const keys = (Object.keys(odds) as T[]).filter((k) => odds[k]! > 0);
    let x = r() * keys.reduce((s, k) => s + odds[k]!, 0);
    for (const k of keys) if ((x -= odds[k]!) < 0) return k;
    return keys[keys.length - 1];
  };
  const among = randomWardrobe(seed, opts);
  // (what is asked for one era alone, and whether hair comes out of a bottle there)
  const only = among?.eras.length === 1 ? among.eras[0] : null;
  const bottled = !among || !among.eras.length || among.eras.some((e) => e === 'modern' || e === 'scifi' || e === 'wasteland');
  const walk = opts.walk ?? 'townsfolk';
  // all are drawn even when an option overrides one, so giving one of them does not change the others
  const drawn = { age: weigh(AGE_ODDS[walk]), frame: pick(FRAMES), build: weigh(BUILD_ODDS[walk]), young: weigh<Build>({ average: 3, slight: 1.5, heavy: 1 }) };
  const age: Age = AGES.includes(opts.age!) ? opts.age! : drawn.age;
  const frame: BodyFrame = FRAMES.includes(opts.frame!) ? opts.frame! : drawn.frame;
  // the very young and the very old are not built like people who lift for a living
  const build: Build = BUILDS.includes(opts.build!) ? opts.build! : age === 'adult' ? drawn.build : drawn.young;
  const man = frame === 'masculine';

  // people of one build are not copies of each other
  const features: Features = FEATURES.includes(opts.features!) ? opts.features! : randomFeatures(seed, frame);
  const base = personBody({ age, build, frame, features });
  const body: Partial<BodyParams> = {};
  const vary = (key: keyof BodyParams, by: number) => {
    const p = BODY_PARAMS.find((q) => q.key === key)!;
    body[key] = Math.round(Math.min(p.max, Math.max(p.min, base[key] * (1 + (r() + r() - 1) * by))) * 100) / 100;
  };
  vary('height', 0.05);
  const STRAY = { shoulders: 0.05, waist: 0.05, jaw: 0.15, eyeSize: 0.14, eyeSpacing: 0.1, noseSize: 0.3, earSize: 0.16 } as const;
  for (const k of Object.keys(STRAY) as (keyof typeof STRAY)[]) vary(k, STRAY[k]);
  // (the rest of the face's shape from a stream of its own, as in `randomConfig`; a child's face strays less from a child's)
  Object.assign(body, randomFace(seed, base, age === 'child' ? 0.5 : 0.7));

  const hard = walk === 'labourer' || walk === 'guard' || walk === 'rogue' || walk === 'traveller';
  const face: Partial<FaceOptions> = {
    mouth: r() < 0.55 ? 'neutral' : weigh({ smile: 3, frown: hard ? 2 : 1, neutral: 1 }),
    brows: age === 'child' ? weigh({ thin: 3, soft: 2, worried: 0.4 }) : man ? weigh({ soft: 3, thick: 3, thin: 1, angry: walk === 'guard' || walk === 'rogue' ? 2 : 0.6, worried: 0.6 }) : weigh({ soft: 4, thin: 3, thick: 0.8, angry: 0.3, worried: 0.5 }),
    eyes: weigh({ round: 4, tall: 2, sleepy: 1.2, narrow: 1.5 }),
  };
  const shadow = r(), lined = r();
  // the lines of the face follow the age; hard living and youth show on some adults
  if (age === 'adult') face.lines = lined < (hard ? 0.3 : 0.12) ? 'heavy' : lined > 0.82 ? 'none' : 'light';

  const tone = Math.floor(r() * 8);
  const natural: Record<string, number> = tone >= 5 ? { 0: 6, 1: 3, 2: 1 } : tone >= 3 ? { 0: 4, 1: 4, 2: 3, 3: 1.5, 5: 0.3 } : { 0: 1.5, 1: 3, 2: 3, 3: 2.5, 4: 1.5, 5: 2.5, 6: 2 };
  const greying = r(), dyed = r(), bottle = pick(HAIR_TONES.slice(9));
  let hair = HAIR_TONES[+weigh(natural)];
  if (age === 'elder' ? greying < 0.9 : age === 'adult' && greying < 0.07) hair = greying < (age === 'elder' ? 0.3 : 0.02) ? HAIR_TONES[7] : HAIR_TONES[8];
  else if (age === 'adult' && bottled && dyed < (walk === 'performer' || walk === 'rogue' ? 0.15 : 0.02)) hair = bottle;
  const eyes = pick(r() < (tone >= 4 ? 0.92 : 0.5) ? BROWN_EYES : LIGHT_EYES);

  // a small palette, as in `randomConfig`, in the dyes working clothes come in; those who dress to be seen use the whole wheel
  const showy = walk === 'performer' || walk === 'gentry';
  const dye = () => {
    const wheel = r(), common = +weigh(DYES) + (r() - 0.5) * 0.06;
    return showy ? wheel : (common + 1) % 1;
  };
  const hue = dye();
  const hues = [hue, (hue + 0.04 + r() * 0.06) % 1, dye()];
  const loud = showy ? 0.25 : 0.04;
  const cloth = () => (r() < 0.4 ? hsl(0.08, 0.06, 0.12 + r() * 0.66) : hsl(pick(hues), 0.1 + r() * (r() < loud ? 0.45 : 0.2), 0.2 + r() * 0.32));

  const hairOdds = HAIR_ODDS[age === 'child' ? (man ? 'boy' : 'girl') : age === 'elder' ? (man ? 'oldman' : 'oldwoman') : man ? 'man' : 'woman'];
  const armed = ARMED.includes(walk) && age !== 'child';
  const suits = (p: PartDef) => !p.walks || p.walks.includes(walk);
  const chance = (slot: SlotId) => {
    if (slot === 'beard') return !man || age === 'child' ? 0 : age === 'elder' ? 0.5 : 0.35;
    if (slot === 'hair') return age === 'elder' && man ? 0.82 : man ? 0.94 : 1;
    if (age === 'child' && (slot === 'mask' || slot === 'shoulders' || slot === 'cape')) return 0;
    const p = WORN_BY[walk][slot] ?? WORN[slot];
    return slot === 'glasses' && age === 'elder' ? p + 0.25 : slot === 'wear' && only === 'wasteland' ? p + 0.25 : p;
  };
  const worn: Partial<Record<SlotId, PartDef>> = {};
  const parts: FlexoidConfig['parts'] = {};
  for (const slot of SLOTS) {
    if (isLimbSlot(slot) || slot === 'ears' || slot === 'marks') continue;
    const wear = r() < chance(slot);
    const all = listParts(slot, among).filter((p) => (armed || !p.tags?.includes('weapon')) && (slot !== 'bottom' || !p.tags?.includes('onepiece')));
    // everyone is dressed: where a walk of life has nothing of its own in this world, anything that anyone wears will do
    const dress = slot === 'top' || slot === 'bottom' || slot === 'boots';
    const fits = (p: PartDef) => !p.frame || p.frame === frame;
    let options = all.filter(suits);
    if (dress && !options.some(fits)) options = all.filter((p) => p.walks?.length !== 0);
    const odds: Record<string, number> = {};
    for (const p of options) odds[p.id] = (slot === 'hair' ? (hairOdds[p.id] ?? 1) : p.walks ? 2.5 : 1) * (p.frame && p.frame !== frame ? 0.1 : 1);
    const any = options.some((p) => odds[p.id] > 0);
    const id = any ? weigh(odds) : '';
    const paint = r(), colour = cloth();
    // a one-piece suit brings its own legs, in its own colours
    const suit = slot === 'bottom' && worn.top?.tags?.includes('onepiece') ? getPart('bottom', worn.top.id) : undefined;
    const def = suit ?? (wear && any ? options.find((p) => p.id === id) : undefined);
    if (!def) {
      parts[slot] = null;
      continue;
    }
    worn[slot] = def;
    const colors: Record<string, string> = {};
    const main = def.channels.main;
    if (suit) {
      const top = parts.top;
      if (typeof top === 'object' && top?.colors) for (const [ch, c] of Object.entries(top.colors)) if (def.channels[ch]) colors[ch] = c;
    } else if (main && !main.color.startsWith('@') && (!main.kind || ['cloth', 'denim', 'knit', 'felt'].includes(main.kind)) && paint < 0.7) colors.main = colour;
    parts[slot] = Object.keys(colors).length ? { id: def.id, colors } : def.id;
  }
  for (const { drop } of findClashes(worn)) parts[drop] = null;
  // women's ears mostly, a few men's (one ear as often as two) and fewer children's, and none under what covers the ears
  parts.ears = worn.hat?.hat?.hidesEars ? null : randomEars(seed, among, chance('ears') * (man ? 0.2 : 1) * (age === 'child' ? 0.35 : 1), man ? 0.5 : 0.06, suits);
  parts.hair = ownHair(seed, parts.hair);
  const jaw = typeof parts.beard === 'string' && getPart('beard', parts.beard)?.tags?.includes('jaw');
  face.stubble = man && age !== 'child' && !jaw && shadow < 0.3 ? (shadow < 0.18 ? 'light' : 'heavy') : 'none';

  const kept = r(), slip = r();
  let level = KEPT[walk].findIndex((_, i, odds) => kept < odds.slice(0, i + 1).reduce((a, b) => a + b, 0));
  if (level < 0) level = 1;
  // nothing stays new for long out there
  if (only === 'wasteland' && slip < 0.6) level = Math.min(3, level + 1);
  return less({ age, build, frame, features, condition: WORSE[level], body, face, parts, colors: { skin: SKIN_TONES[tone], hair, eyes } }, seed, opts);
}

function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, Math.min(1, s), l];
}

const DYED = new Set(['cloth', 'denim', 'knit', 'felt', 'straw', 'plastic', 'fur']);

/**
 * The same outfit in another colourway. Every dyed channel moves round the
 * colour wheel by the same amount, so colours that matched still match and
 * accents stay accents; greys stay grey, leather stays in its browns, lights
 * get a colour of their own, and metal, glass, skin and hair are left alone.
 * Each seed gives one colourway of the colours the config has now.
 */
export function recolor(config: FlexoidConfig, seed: number = Math.floor(Math.random() * 2 ** 31)): FlexoidConfig {
  const r = rng(Math.imul(seed + 1, 0x9e3779b1) ^ 0x85ebca6b);
  const turn = r();
  const rich = 0.7 + r() * 0.6;
  const light = (r() - 0.5) * 0.12;
  const glow = r();
  const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  const parts: FlexoidConfig['parts'] = {};
  for (const slot of SLOTS) {
    const sel = config.parts?.[slot];
    const id = typeof sel === 'string' ? sel : sel?.id;
    const def = id ? listParts(slot).find((p) => p.id === id) : undefined;
    if (!sel || !def) {
      if (sel !== undefined) parts[slot] = sel;
      continue;
    }
    const own = typeof sel === 'object' ? sel.colors : undefined;
    const colors: Record<string, string> = { ...own };
    for (const [ch, cd] of Object.entries(def.channels)) {
      const kind = cd.kind ?? 'cloth';
      const from = own?.[ch] ?? cd.color;
      if (!/^#[0-9a-f]{6}$/i.test(from) || ch === 'ink') continue;
      const [h, s, l] = toHsl(from);
      const wobble = (r() - 0.5) * 0.1;
      if (kind === 'glow') colors[ch] = hsl((h + glow) % 1, s, l);
      else if (kind === 'leather') colors[ch] = hsl(clamp(h + (r() - 0.5) * 0.05, 0, 0.12), s * (0.8 + 0.4 * r()), clamp(l + wobble, 0.06, 0.6));
      else if (!DYED.has(kind)) continue;
      else if (s < 0.1) colors[ch] = hsl(h, s, clamp(l + wobble + light, 0.05, 0.92));
      else colors[ch] = hsl((h + turn + (r() - 0.5) * 0.04) % 1, clamp(s * rich, 0.05, 0.85), clamp(l + wobble * 0.6 + light, 0.1, 0.8));
    }
    // all else the piece was asked with stays: its condition, how it is made, the hand it is on
    const { colors: _, ...rest } = typeof sel === 'object' ? sel : { id: def.id };
    parts[slot] = Object.keys(colors).length ? { ...rest, colors } : rest;
  }
  return { ...config, parts };
}
