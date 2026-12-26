import { Matrix4, Vector3 } from 'three';
import { BoneName, Skin } from '../core/bones';
import { CarryId, carryTurn, Kept } from '../carry';
import { noting } from '../host';
import { loft, LoftGrid, LoftOpts, MeshBuilder, rigid, Sink } from '../core/builder';
import { Dims, Rig, TubeName } from '../core/rig';
import { Tube } from '../core/tube';
import { clamp, smoothstep, TAU } from '../core/math';
import { shoulderSkin, ShoulderSkin } from '../body/shoulder';
import { hipSkin, HipSkin } from '../body/hip';
import { foldAt, hollow, sleeve, SLEEVE, wide } from './folds';
import { CAP, capped, CAP_COLS, Floor, floorOf, laid } from './floor';
import { Limb, Tears } from './tear';
import { LIMB_SLOTS, stumpCap, Stump, trimLoft } from '../limbs';
import type { Trunk } from './lie';
import { Among, Asked, asked, belongs, erasIn, erasOf, Filed, Theme, themesOf } from './worlds';

const ONE = new Vector3(1, 1, 1);

export const SLOTS = ['hair', 'beard', 'hat', 'glasses', 'top', 'bottom', 'boots', 'gloves', 'cape', 'neck', 'back', 'belt', 'harness', 'arms', 'legs', 'mask', 'shoulders', 'hip', 'wear', 'falseleg', 'falsehand', 'aid', 'ears', 'marks'] as const;
export type SlotId = (typeof SLOTS)[number];

export const SLOT_LABELS: Record<SlotId, string> = {
  hair: 'Hair',
  beard: 'Facial hair',
  hat: 'Hat',
  glasses: 'Glasses',
  top: 'Top',
  bottom: 'Bottom',
  boots: 'Boots',
  gloves: 'Gloves',
  cape: 'Cape',
  neck: 'Neckwear',
  back: 'Back',
  belt: 'Belt',
  harness: 'Harness',
  arms: 'Arm gear',
  legs: 'Leg gear',
  mask: 'Mask',
  shoulders: 'Shoulders',
  hip: 'Hip',
  wear: 'Wear & tear',
  falseleg: 'False leg',
  falsehand: 'False hand',
  aid: 'Walking aid',
  ears: 'Earrings',
  marks: 'Skin marks',
};

/** What each slot is for, in a sentence. */
export const SLOT_ABOUT: Record<SlotId, string> = {
  hair: 'The haircut. Its colour is colors.hair.',
  beard: 'Facial hair, in the hair colour.',
  hat: 'Anything worn on the head: hats, helmets, headsets.',
  glasses: 'Eyewear.',
  top: 'The garment on the upper body. Empty is a bare chest.',
  bottom: 'The garment on the legs.',
  boots: 'Footwear. Empty is bare feet.',
  gloves: 'Handwear.',
  cape: 'A cloak or cape hanging from the shoulders.',
  neck: 'Something round the neck: a scarf, a tie, jewellery, a collar.',
  back: 'One thing carried on the back: a bag, a weapon, an instrument, a pack.',
  belt: 'A belt over the clothes at the waist.',
  harness: 'Straps or a vest over the chest, on top of the top.',
  arms: 'Gear on the arms, over the sleeves.',
  legs: 'Gear on the legs, over the trousers.',
  mask: 'Something over the face.',
  shoulders: 'Something on the shoulders, over the top.',
  hip: 'One thing hanging at the hip, from the belt or a strap of its own.',
  wear: 'The mending a hard life leaves: patches, stitches, tape.',
  falseleg: 'What stands in for a missing leg (`missing.leg`): a peg, a pylon, a blade, a machine. Drawn only where a leg is missing.',
  falsehand: 'What stands in for a missing hand (`missing.hand`): a hook, a carved or an iron hand, a machine. Drawn only where a hand is missing.',
  aid: 'Something to lean on, in one hand: a crutch, a cane. For anyone, with a leg missing or not.',
  ears: 'Jewellery in the lobes of the ears: in both, or in one (a variant).',
  marks: 'What is on the skin itself, where it is bare: the seams of a made body, paint.',
};

export { THEMES, THEME_LABELS } from './worlds';
export type { Theme } from './worlds';

/**
 * Walks of life: who would wear a part. A part lists the ones it suits; with no list it suits anyone,
 * and with an empty list nobody gets it by chance (underwear, costume pieces).
 */
export const WALKS = ['labourer', 'townsfolk', 'learned', 'gentry', 'guard', 'rogue', 'traveller', 'performer'] as const;
export type Walk = (typeof WALKS)[number];
export const WALK_LABELS: Record<Walk, string> = { labourer: 'Labourer', townsfolk: 'Townsfolk', learned: 'Learned', gentry: 'Gentry', guard: 'Guard', rogue: 'Rogue', traveller: 'Traveller', performer: 'Performer' };
export const WALK_ABOUT: Record<Walk, string> = {
  labourer: 'Works with the hands: farmer, miller, smith, carter, builder, mechanic, hauler, deck or field hand.',
  townsfolk: 'Ordinary people at home, in the shop and in the street: shopkeeper, innkeeper, clerk, driver, student.',
  learned: 'Lives by knowledge: healer, medic, nurse, scholar, scribe, scientist, priest, wizard.',
  gentry: 'The well-off and those who rule: noble, rich merchant, official, executive.',
  guard: 'Carries arms for a living: watchman, soldier, knight, police, security, trooper.',
  rogue: 'Outside the law or the walls: outlaw, raider, smuggler, street tough, scavenger.',
  traveller: 'On the road: carter, courier, pilgrim, hunter, ranger, pilot, adventurer.',
  performer: 'Dresses to be looked at: minstrel, jester, dancer, athlete, reveller, anyone in costume.',
};

/** How a colour channel is shaded. */
export type MatKind = 'cloth' | 'camo' | 'stripe' | 'check' | 'braid' | 'denim' | 'knit' | 'felt' | 'straw' | 'leather' | 'rubber' | 'metal' | 'mail' | 'skin' | 'hair' | 'fur' | 'glass' | 'plastic' | 'eye' | 'glow';

export interface ChannelDef {
  label: string;
  /** Hex colour, or "@skin" / "@hair" / "@eyes" to follow the character palette. */
  color: string;
  kind?: MatKind;
  /** 0..1, only for glass. */
  opacity?: number;
  /** `false` on a thing's channel (`props/`): no ink lines round it. For what is thin and light, chalk on a board or the strings of a racket, which the lines would cover. */
  ink?: false;
}

/** A stretch of a body tube that a part hides completely (saves triangles). */
export interface Cover {
  tube: TubeName;
  from: number;
  to: number;
}

/** A part says where it belongs with `eras`, `cultures` and `genres` (see `worlds.ts`; `...filed('sail europe')` writes them); with none it goes anywhere. */
export interface PartDef extends Filed {
  id: string;
  slot: SlotId;
  label: string;
  channels: Record<string, ChannelDef>;
  build(c: Ctx): void;
  covers?(c: Ctx): Cover[];
  /** Hats, and masks that cover the head: where it sits and how it treats hair. */
  hat?: { line?: number; hair?: 'keep' | 'tuck' | 'hide'; hidesEars?: boolean; low?: number; band?: [number, number] };
  /** Tags other parts can react to (e.g. "hood", "longsleeve"). */
  tags?: string[];
  /** The themes its eras come to, filled in when it is registered. A part written with themes and no eras gets the eras from them (`historic` is the five from `medieval` to `machine`). */
  themes?: Theme[];
  /** One plain sentence: what it looks like and who would wear it. Read by people and by language models choosing parts. */
  about?: string;
  /** Who would wear it (see WALKS). Leave out for anyone; an empty list keeps it out of random characters. */
  walks?: Walk[];
  /** The frame that mostly wears it, where one does: a dress, a kilt. People picked by chance seldom wear it on the other. */
  frame?: 'masculine' | 'feminine';
  /** The carry points it gives, and what kind of thing is kept at each (see carry.ts): `{ hipL: 'sword' }`. Its `build` places each with `c.keep`. */
  keeps?: Partial<Record<CarryId, string>>;
  /**
   * Other ways the same part is made, by name, each with a few words for a person choosing (`PartSelection.variant`):
   * `{ rolled: { label: 'Sleeves rolled to the elbow' } }`. `build` and `covers` read which with `c.variant`. A
   * variant keeps the part's channels; where other parts should treat it differently it says its own `tags` (a shirt
   * with its sleeves rolled is `halfsleeves`), and they are what `c.has` answers with while it is worn so. `from` is
   * the wear level at which the part is made so of itself, asked or not (a shirt worn `ragged` has its sleeves rolled).
   */
  variants?: Record<string, { label: string; tags?: string[]; from?: number }>;
  /** Sliders of its own, by name (`PartSelection.shape`): how far each goes and where it stands when nothing is said. */
  shape?: Record<string, PartShape>;
  /** As it is worn, what its sliders were set to (`wornAs`); never on a definition. */
  shaped?: Record<string, number>;
}

/** A slider a part offers. */
export interface PartShape {
  label: string;
  min: number;
  max: number;
  base: number;
  /** What it does, in a few words. */
  about: string;
}

/** What of `asked` a part takes: the sliders it has, within their ends and to two places, and only those moved off their base. */
export function shapeOf(def: PartDef, asked: unknown): Record<string, number> | undefined {
  if (!def.shape || !asked || typeof asked !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, s] of Object.entries(def.shape)) {
    const v = (asked as Record<string, unknown>)[k];
    if (typeof v !== 'number' || !isFinite(v)) continue;
    const at = Math.round(Math.min(s.max, Math.max(s.min, v)) * 100) / 100;
    if (at !== s.base) out[k] = at;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The way a part is made: the variant asked for where it offers it, else the one it takes of itself at this wear level (0 pristine to 3 torn), else null. */
export function madeAs(def: PartDef, asked: string | null | undefined, level: number): string | null {
  if (asked && def.variants?.[asked]) return asked;
  for (const name in def.variants) if (level >= (def.variants[name].from ?? Infinity)) return name;
  return null;
}

const AS = new WeakMap<PartDef, Map<string, PartDef>>();
/** A part as it is worn in a variant or shaped by its sliders, for the other parts to ask about: itself, or the same with the variant's tags and what the sliders say. One object a part and a variant, so that a build knows when what it asked about has changed. */
export function wornAs(def: PartDef, variant: string | null | undefined, shaped?: Record<string, number>): PartDef {
  const tags = variant ? def.variants?.[variant]?.tags : undefined;
  if (!tags && !shaped) return def;
  const key = (tags ? variant : '') + (shaped ? JSON.stringify(Object.entries(shaped).sort()) : '');
  let by = AS.get(def);
  if (!by) AS.set(def, (by = new Map()));
  // (a slider being dragged leaves one behind for every place it passes)
  if (by.size > 300) by.clear();
  let as = by.get(key);
  if (!as) by.set(key, (as = { ...def, ...(tags ? { tags } : {}), ...(shaped ? { shaped } : {}) }));
  return as;
}

export type Side = 'L' | 'R';

/** Everything a part needs while it draws itself. All lengths are reference metres. */
export class Ctx {
  d: Dims;
  t: Record<TubeName, Tube>;
  /** Mesh density multiplier. */
  detail = 1;
  /** A build that is thinned afterwards (a game build with a budget) has its head as fine as the full build's, and thins it from there: the face is painted along the head's own rows. */
  headDetail: number | null = null;
  /** Folds are modelled in the cloth instead of drawn on it with the pen (`Style.lines`): `strokes` sees to it. */
  modelled = false;
  /** Hair in fine strands instead of chunky locks: a surface that is real (`Style.surface`), in a build that is not thinned. */
  combed = false;
  /** Drawn in big flat triangles (`Style.surface`, `facet/`): what is made of hairs or of lines elsewhere is a few shards. */
  facet = false;
  /** How natural its proportions are, 0 to 1 (`Style.shape`). */
  natural = 0;
  /** How far its face and its hair are a cartoon's, 0 to 1: half in a storybook (`toonOf`). */
  toon = 0;
  /** Drawn with a cartoon's few clean lines (`Style.lines`). */
  flat = false;
  /** The part being built, and how worn it is: 0 pristine, 1 worn, 2 ragged, 3 torn. */
  part: PartDef | null = null;
  condition = 0;
  /** The tears of the part being built. */
  tears = new Tears(this);
  /** Start a part: `keepHem` builds it again with the body hem left whole, `hemAt` with only the hem at that height torn. */
  begin(part: PartDef | null, condition: number, keepHem = false, hemAt: number | null = null): void {
    this.part = part;
    this.condition = condition;
    this.tears = new Tears(this);
    this.cut = [];
    this.bodies.clear();
    this.floors = [];
    this.shoulderCloth = null;
    this.kept = [];
    this.capped = new Map();
    if (keepHem) this.tears.keep('torso');
    this.tears.hemAt = hemAt;
  }
  /** Leave the hems on this limb whole whatever the condition: a bodice that ends in a waist seam, a sleeve sewn to a glove. */
  keepHem(limb: Limb): void {
    this.tears.keep(limb);
  }
  /** Nothing of this part tears, however worn: it only fades, stains and scratches. */
  whole(): void {
    this.tears.off = true;
  }
  /** Hems fray and trims come off from here on. */
  get ragged(): boolean {
    return this.condition >= 2;
  }
  get torn(): boolean {
    return this.condition >= 3;
  }
  /** A number in 0..1 that stays the same for this part and this n: which button is missing, which plate is dented. */
  rand(n = 0): number {
    const id = this.part ? this.part.slot + '/' + this.part.id : '';
    let h = 2166136261 ^ Math.imul(n + 1, 0x9e3779b1);
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return (h >>> 0) / 4294967296;
  }
  b!: MeshBuilder;
  /** Where limbs end that are missing (`config.missing`); none, usually. Set before anything is built. */
  stumps: Stump[] = [];
  /** The stump of the missing leg or hand, if one is missing: what a false leg or hand is built on. */
  stump(limb: 'leg' | 'hand'): Stump | null {
    return this.stumps.find((s) => s.limb === limb) ?? null;
  }
  /** The part being built is worn the other way round (`mirror` on its selection): the hand a walking aid is in. */
  mirrored = false;
  /** The closed ends drawn over stumps by the part being built, as vertex ranges per sink: `amputate` leaves them be. */
  capped = new Map<Sink, number[]>();
  /** The carry points the part being built has placed so far (`keep`). */
  kept: Kept[] = [];
  /** False: the part is built without the things it keeps. They are out, in a hand or as objects of their own. */
  filled = true;
  /** The way the part being built is made: a variant it offers (`PartDef.variants`), asked for or taken of itself at its wear level (`madeAs`); null as it usually is. */
  variant: string | null = null;
  /** The points whose thing is out as an object of its own (`Flexoid.thing`), so not drawn with the part either. */
  out = new Set<CarryId>();
  /** One kept thing is built by itself, into `solo` (`Flexoid.thing`): the rest of the part is drawn as ever, to be thrown away. */
  alone: CarryId | null = null;
  solo: MeshBuilder | null = null;
  /** Set: a thing at home is drawn into a builder of its own, by its point, and not with the part (a game build thins it by itself). */
  apart: Map<CarryId, MeshBuilder> | null = null;
  /**
   * A place this part keeps a thing, and the thing in it. `at` is where the hand takes the thing, `y` the way its
   * handle runs out of the fist past the thumb (down a blade, to an axe's head, up a pistol's grip to the slide)
   * and `z` the way the knuckles face when it is held (a barrel, the edge that cuts), in the rest pose; `pull` the
   * way out, in those axes (`CarryInfo.pull`). `draw` draws the thing where it is kept, stiff on `bone`, with `c.m`
   * as ever, and is handed the matrix that puts the thing's own frame there; leave it out where the thing is lost.
   * It is not called when the part is worn `filled: false`. Returns that matrix, for what is drawn round the thing.
   * `inside`: the place is a pocket or a bag, and what is kept there is out of sight (`keepIn` in pockets.ts places those).
   */
  keep(id: CarryId, o: { bone: BoneName; at: Vector3; y: Vector3; z: Vector3; pull?: [number, number, number]; inside?: boolean }, draw?: ((m: Matrix4) => void) | null): Matrix4 {
    const holds = this.part?.keeps?.[id];
    if (!holds) throw new Error(`Part ${this.part?.id} places a carry point "${id}" that its \`keeps\` does not name`);
    const q = carryTurn(o.y, o.z);
    this.kept.push({ id, bone: o.bone, at: o.at.clone(), q, holds, pull: o.pull ?? [0, 0, 0], thing: !!draw, ...(o.inside ? { inside: true as const } : {}) });
    const m = new Matrix4().compose(o.at, q, ONE);
    if (!draw) return m;
    if (this.alone === id && this.solo) {
      const all = this.b;
      this.b = this.solo;
      draw(m);
      this.b = all;
    } else if (this.home(id) && !this.alone) {
      // apart, it is drawn whole as it is alone: what its carrier hides of it says what the carrier has to go round
      const all = this.b;
      if (this.apart) this.apart.set((this.alone = id), (this.b = new MeshBuilder()));
      draw(m);
      this.b = all;
      if (this.apart) this.alone = null;
    }
    return m;
  }
  /** The thing kept at a point is in its place, drawn with the part. False: draw what keeps it empty, with its mouth open. */
  home(id: CarryId): boolean {
    return this.filled && !this.out.has(id);
  }
  /**
   * What the part being built has asked about the rest of the outfit, and the answers: which part
   * is in a slot, where the hat sits. `Flexoid` keeps a part's meshes for as long as every answer
   * stays the same, so whatever a part's shape depends on has to be asked through this context.
   */
  reads = new Map<string, unknown>();
  private outfit: Partial<Record<SlotId, PartDef>> = {};
  private head = { hatLine: null as number | null, hideHair: false, hideEars: false, hoodUp: false, cloth: null as Trunk | null };
  /** The parts worn, by slot: for whoever lists them. The library's own parts ask with `wears`, which a version of it without JavaScript can note too. */
  worn: Partial<Record<SlotId, PartDef>> = noting(this.outfit, (slot, def) => this.reads.set(slot, def));
  /** The part worn in a slot. */
  wears(slot: SlotId): PartDef | undefined {
    const def = this.outfit[slot];
    this.reads.set(slot, def);
    return def;
  }
  /** Put a part into a slot. */
  wear(slot: SlotId, def: PartDef): void {
    this.outfit[slot] = def;
  }
  /** The skirts of the top and bottom built so far, in order (`skirt` adds its own), each with the rows and columns it was drawn in. */
  hung: { slot: SlotId; shape: import('./util').SkirtOpts; lines: NonNullable<import('./util').SkirtOpts['on']>; keep?: number }[] = [];
  /** The skirts the part being built has drawn so far, each with its rows and columns: at low detail its trims lie on those (`skirt`). */
  cut: { shape: import('./util').SkirtOpts; lines: NonNullable<import('./util').SkirtOpts['on']>; keep?: number }[] = [];
  /** Those skirts, for what hangs over them: an apron is cut to the same shape, so it depends on both parts and on how they hang. */
  get skirts(): Ctx['hung'] {
    this.reads.set('top', this.outfit.top);
    this.reads.set('bottom', this.outfit.bottom);
    this.reads.set('skirts', JSON.stringify(this.hung));
    return this.hung;
  }
  /** Set while a hat that tucks hair is worn. */
  get hatLine(): number | null {
    this.reads.set('hatLine', this.head.hatLine);
    return this.head.hatLine;
  }
  set hatLine(v: number | null) {
    this.head.hatLine = v;
  }
  get hideHair(): boolean {
    this.reads.set('hideHair', this.head.hideHair);
    return this.head.hideHair;
  }
  set hideHair(v: boolean) {
    this.head.hideHair = v;
  }
  get hideEars(): boolean {
    this.reads.set('hideEars', this.head.hideEars);
    return this.head.hideEars;
  }
  set hideEars(v: boolean) {
    this.head.hideEars = v;
  }
  /** A hood is up: hair should stay flat and close to the head. */
  get hoodUp(): boolean {
    this.reads.set('hoodUp', this.head.hoodUp);
    return this.head.hoodUp;
  }
  set hoodUp(v: boolean) {
    this.head.hoodUp = v;
  }
  /** How far out the top stands round the trunk, as it was drawn: what is hung over it lies on that (`dressed` in lie.ts). */
  get cloth(): Trunk | null {
    this.reads.set('cloth', this.head.cloth);
    return this.head.cloth;
  }
  set cloth(v: Trunk | null) {
    this.head.cloth = v;
  }
  private readonly bound = (): boolean => (['neck', 'cape', 'hat'] as const).some((k) => !!this.outfit[k]?.tags?.includes('wound'));
  /** Something is wound round the neck, or comes down round it from a hood: a collar lies under that. Only the answer counts, not which part gives it. */
  get wound(): boolean {
    const v = this.bound();
    this.reads.set('wound', v);
    return v;
  }
  /** What of the body the parts built so far cover (`Flexoid` builds the slots in their order, and `marks` is the last). */
  covered: Cover[] = [];
  /** The same, for a part that draws on the skin and stops where the clothes begin: it is drawn again when what is covered changes. */
  get under(): Cover[] {
    this.reads.set('under', JSON.stringify(this.covered));
    return this.covered;
  }
  /** Whether every answer in `reads` (as `[...c.reads]` of an earlier build) would be the same now. */
  same(reads: [string, unknown][]): boolean {
    for (const [k, v] of reads) if ((k === 'skirts' ? JSON.stringify(this.hung) : k === 'under' ? JSON.stringify(this.covered) : k === 'wound' ? this.bound() : k in this.head ? this.head[k as keyof typeof this.head] : this.outfit[k as SlotId]) !== v) return false;
    return true;
  }
  private memos = new Map<string, { value: unknown; reads: Map<string, unknown> }>();
  /**
   * A value worked out once per build and shared between parts (the scalp, the ease of the top).
   * Every part that asks for it depends on what it was worked out from, not only the first.
   */
  memo<T>(key: string, make: () => T): T {
    let m = this.memos.get(key);
    if (!m) {
      const outer = this.reads;
      this.reads = new Map();
      try {
        m = { value: make(), reads: this.reads };
      } finally {
        this.reads = outer;
      }
      this.memos.set(key, m);
    }
    for (const [k, v] of m.reads) this.reads.set(k, v);
    return m.value as T;
  }

  constructor(public rig: Rig) {
    this.d = rig.dims;
    this.t = rig.tubes;
  }

  m(channel: string): Sink {
    const s = this.b.sink(channel);
    if (this.combed) s.combed = true;
    return s;
  }
  n(cols: number): number {
    return Math.max(6, Math.round(cols * this.detail));
  }
  J(bone: BoneName): Vector3 {
    return this.rig.joints[bone];
  }
  rigid(bone: BoneName): Skin {
    return rigid(bone);
  }
  has(slot: SlotId, tag?: string): boolean {
    const p = this.wears(slot);
    return !!p && (!tag || !!p.tags?.includes(tag));
  }
  /** Run once per side: sgn is +1 for the character's left, -1 for the right. */
  sides(fn: (side: Side, sgn: number, bone: (n: string) => BoneName) => void): void {
    fn('L', 1, (n) => ('Left' + n) as BoneName);
    fn('R', -1, (n) => ('Right' + n) as BoneName);
  }
  tube(name: 'arm' | 'hand' | 'leg' | 'foot', side: Side): Tube {
    return this.t[(name + side) as TubeName];
  }
  /** Draw a piece on a tube of the body, torn and laid on what it is sewn to; tells where its points are (null where a limb is missing). */
  loft(channel: string, tube: Tube | TubeName, o: LoftOpts): LoftGrid | null {
    let drawn: LoftGrid | null = null;
    const tb = typeof tube === 'string' ? this.t[tube] : tube;
    const defCols: Record<string, number> = { torso: 36, neck: 14, head: 24, arm: 14, hand: 12, leg: 16, foot: 14 };
    const base = defCols[tb.name.replace(/[LR]$/, '')] ?? 16;
    const r = o.rows ?? 18;
    const rows = typeof r === 'function' ? (t: number) => r(t) * this.detail : r * this.detail;
    const skin = o.skin ?? this.held(tb);
    const sink = this.m(channel);
    let cols = o.cols ?? base;
    let dense: typeof rows = rows;
    let whole = false;
    // (in the faceted look a wide sleeve falls in folds)
    const soft = this.facet && (tb === this.t.armL || tb === this.t.armR) && !/metal|plastic/.test(this.part?.channels[channel]?.kind ?? ''), off = o.offset;
    let hangs: ((th: number, t: number) => number) | null = null;
    if (soft && off !== undefined) {
      const at = typeof off === 'function' ? off : () => off, to = (th: number) => (typeof o.to === 'function' ? o.to(th) : (o.to ?? 1));
      if (Array.from({ length: 12 }, (_, i) => (i * TAU) / 12).some((th) => at(1, th, to(th)) > 0.05)) (hangs = (th, t) => at(1, th, t)), (cols = Math.max(cols, SLEEVE.cols));
      o = { ...o, offset: (k, th, t) => sleeve(at(k, th, t), th) };
    }
    const bust = this.rig.bust;
    if (tb === this.t.torso && bust) {
      // two forms and a hollow to show: what covers a bust is finer than a torso needs otherwise, with a column down the middle
      // (and finer again over a very full one: its forms turn more sharply into the hollow, and two layers cut by
      // different lines, a shirt and the waistcoat over it, go through each other where their flat faces are wide)
      const sweep = o.theta ? o.theta[1] - o.theta[0] : TAU, fine = 1 + 0.5 * smoothstep(0.044, 0.066, bust.depth);
      cols = Math.max(Math.round(cols * fine), o.theta ? Math.ceil((sweep * fine) / 0.158) : 2 * Math.round(20 * fine));
      const mid = o.theta ? (o.theta[0] + o.theta[1]) / 2 : Math.PI / 2;
      const a = typeof o.from === 'function' ? o.from(mid) : (o.from ?? 0);
      const b = typeof o.to === 'function' ? o.to(mid) : (o.to ?? 1);
      const t0 = tb.tOf(bust.foldY - 0.03), t1 = tb.tOf(bust.apexY + 0.07);
      const across = a < t1 && b > t0;
      // layers lie millimetres apart, and two coarse grids cut through each other over a form: there
      // cloth stays as fine at low detail as it is at full
      whole = across && this.detail < 1;
      if (across && (b - a) * tb.length > 0.1 && !o.steps && !o.ks) {
        const more = 1.35 * fine;
        if (!whole) dense = typeof rows === 'function' ? (t: number) => rows(t) * more : rows * more;
        // an edge that is a line of its own takes rows as a count, evenly spaced: all of them stay
        else if (typeof o.from === 'function' || typeof o.to === 'function') dense = typeof r === 'function' ? rows : r * more;
        else dense = (t: number) => (typeof r === 'function' ? r(t) : r) * more * (t > t0 && t < t1 ? 1 : this.detail);
      }
    }
    this.tears.draw(channel, tb, { ...o, skin, cols: whole ? Math.max(6, Math.round(cols)) : this.n(cols), rows: dense }, sink, (opts) => {
      if (tb === this.t.torso && opts.cols) {
        const [th0, th1] = opts.theta ?? [0, TAU];
        const a = typeof opts.from === 'function' ? opts.from((th0 + th1) / 2) : (opts.from ?? 0);
        const b = typeof opts.to === 'function' ? opts.to((th0 + th1) / 2) : (opts.to ?? 1);
        if ((b - a) * tb.length > 0.2) {
          this.facets = { from: th0, step: (th1 - th0) / opts.cols };
          const off = opts.offset ?? 0;
          // (an edge may be a line of its own: how far up the piece a place is goes by the edges at that angle)
          const at = (e: number | ((th: number) => number) | undefined, th: number, or: number) => (typeof e === 'function' ? e(th) : (e ?? or));
          const own = typeof off === 'function' ? (th: number, t: number) => { const u = at(opts.from, th, 0); return off(clamp((t - u) / Math.max(1e-4, at(opts.to, th, 1) - u), 0, 1), th, t); } : () => off;
          // (a strip of the same cloth laid down the front is not the body)
          if (th1 - th0 > 2.5 || !this.bodies.has(channel)) this.bodies.set(channel, { off: own, sink, from: sink.count, to: sink.count });
        }
      }
      // on a limb that is missing the piece ends at the stump, and cloth is closed over it
      const cut = this.part && this.stumps.length && !LIMB_SLOTS.includes(this.part.slot as (typeof LIMB_SLOTS)[number]) ? trimLoft(this.stumps, this.part.slot, tb, opts) : { o: opts, cap: null };
      if (!cut) return;
      const long = this.bodies.get(channel), on = tb === this.t.torso && long?.sink === sink && long.from === sink.count ? long : null;
      const grid = loft(sink, tb, this.part && !o.warp ? laid(this.floors, tb, { ...cut.o, skin: o.skin }, skin) : cut.o);
      drawn = grid;
      if (hangs) {
        // (from the first row that stands off)
        const n = grid.thetas.length, on = (r: number, j: number) => wide(hangs!(grid.thetas[j], grid.t[r * n + j]));
        let from = 0;
        while (from < grid.rows - 1 && !grid.thetas.some((_, j) => on(from, j))) from++;
        sink.folds.push(grid.base + from * grid.vc, grid.base + grid.rows * grid.vc);
        for (let r = from; r < grid.rows; r++) for (let j = 0; j < grid.vc; j++) sink.tones[grid.base + r * grid.vc + j] = hollow(on(r, j % n), foldAt(SLEEVE.crest, grid.thetas[j % n]));
      }
      // (a piece shaped by a warp alone has no gap to tell what lies on it by)
      const floor = this.part && channel !== 'ink' && !(o.warp && o.offset === undefined) && floorOf(tb, sink, cut.o, grid);
      if (floor) this.floors.push(tb === this.t.torso ? { ...floor, seen: (p) => 1 - capped(this.d, p, 0.012), round: (p, th) => smoothstep(this.d.shoulderY - 0.19, this.d.shoulderY - 0.127, p.y) * smoothstep(CAP.sweep + 0.1, CAP.sweep, Math.asin(Math.min(1, Math.abs(Math.sin(th))))), cloth: CAP_COLS } : floor);
      if (on) on.to = sink.count;
      if (cut.cap && (this.part!.slot === 'top' || this.part!.slot === 'bottom')) {
        const from = sink.count;
        if (stumpCap(sink, cut.cap, opts, opts.cols ?? 16)) this.capped.set(sink, [...(this.capped.get(sink) ?? []), from, sink.count]);
      }
    });
    return drawn;
  }
  /**
   * Whatever is worn over the shoulder or the hip moves with it the way the skin does: the weights of a piece on
   * `tb` that brings none of its own, for a loft made past `Ctx.loft` (a seam on a trouser leg).
   */
  held(tb: Tube): LoftOpts['skin'] {
    const hs = this.hip;
    if (tb === this.t.legL || tb === this.t.legR) return (s, _k, _th, _t, p) => hs.leg(s, p);
    if (tb !== this.t.torso && tb !== this.t.armL && tb !== this.t.armR) return undefined;
    const ss = this.shoulders;
    return tb === this.t.torso ? (s, _k, _th, _t, p) => (ss.torso(s, p), hs.torso(s, p)) : (s, _k, _th, _t, p) => ss.arm(s, p);
  }
  /** The cloth drawn so far in this part, for what is sewn to it to lie on (parts/floor.ts). */
  floors: Floor[] = [];
  /** The columns of the last long piece lofted on the torso: where its flat faces begin, and how wide they are (see piping). */
  facets: { from: number; step: number } | null = null;
  /** The last long piece lofted on the torso in each channel, its gap and its points: the body of a garment, which its shoulders run on from (`shoulderCaps`). */
  bodies = new Map<string, { off: (theta: number, t: number) => number; sink: Sink; from: number; to: number }>();
  /** The cloth over the shoulder of the garment being built (`shoulderCaps` leaves it for its sleeves). */
  shoulderCloth: ((x: number, theta: number) => number) | null = null;
  private shoulder?: ShoulderSkin;
  private hips?: HipSkin;
  /** How the skin by the shoulder is shared between the trunk, the collar bone and the arm: the one field the skin and whatever is worn there share. */
  get shoulders(): ShoulderSkin {
    return (this.shoulder ??= shoulderSkin(this));
  }
  /** How much of what lies at the hip goes with the thigh: the one field the skin and whatever is worn there share. */
  get hip(): HipSkin {
    return (this.hips ??= hipSkin(this.d, this.t.torso));
  }
}

const REGISTRY = new Map<SlotId, Map<string, PartDef>>();
for (const s of SLOTS) REGISTRY.set(s, new Map());

/** Add a part to the catalogue. Your own parts register the same way. */
export function registerPart(def: PartDef): PartDef {
  if (!def.eras && !def.also) def.eras = erasOf(def.themes);
  def.themes = themesOf(erasIn(def));
  REGISTRY.get(def.slot)!.set(def.id, def);
  return def;
}
export function getPart(slot: SlotId, id: string | null | undefined): PartDef | undefined {
  return id ? REGISTRY.get(slot)!.get(id) : undefined;
}
/** A `registerPart` that files everything under one theme unless the part names its own. */
export const themed =
  (...themes: Theme[]) =>
  (def: PartDef): PartDef =>
    registerPart({ themes, ...def });
/** The parts of a slot; with a theme, a world or an era, culture and genres (`{ world: 'norse' }`), only those that belong there. */
export function listParts(slot: SlotId, among?: Among | Asked): PartDef[] {
  const all = [...REGISTRY.get(slot)!.values()];
  const a = among && typeof among === 'object' && 'eras' in among ? among : asked(among);
  return a ? all.filter((p) => belongs(p, a)) : all;
}
