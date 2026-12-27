import type { MatKind } from '../parts/types';
import type { StyleOption } from '../style';
import type { Gait } from './gait';
import type { Kit } from './kit';
import type { RGB, Spot } from './paint';
import type { APose } from './pose';
import type { Skel } from './skel';

export const ANIMAL_GROUPS = ['pets', 'farm', 'forest', 'savanna', 'jungle', 'cold', 'water', 'air', 'small', 'old', 'tales'] as const;
export type AnimalGroup = (typeof ANIMAL_GROUPS)[number];
export const ANIMAL_GROUP_LABELS: Record<AnimalGroup, string> = { pets: 'At home', farm: 'On the farm', forest: 'Woods and hills', savanna: 'Savanna and desert', jungle: 'Jungle and swamp', cold: 'Ice and snow', water: 'In the water', air: 'In the air', small: 'Small things', old: 'Long ago', tales: 'Out of stories' };

/** Where an animal wears something. */
export const WEAR_SLOTS = ['head', 'face', 'neck', 'body', 'back', 'feet', 'tail'] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];
export const WEAR_SLOT_LABELS: Record<WearSlot, string> = { head: 'Head', face: 'Face', neck: 'Neck', body: 'Body', back: 'Back', feet: 'Feet', tail: 'Tail' };

/** The whole animal, as JSON. */
export interface AnimalConfig {
  species: string;
  /** One of the species' breeds, forms or kin: where the sliders, the options and the colours start. */
  breed?: string;
  /** Bigger or smaller than its breed is (1). */
  size?: number;
  /** The species' own sliders, 1 as the breed has them. */
  body?: Record<string, number>;
  /** The species' own choices: `{ ears: 'floppy' }`. */
  options?: Record<string, string>;
  /** A pattern of the species' coat, and colours by name. */
  pattern?: string;
  colors?: Record<string, string>;
  /** What it wears, by slot: an id, or an id with colours. */
  wear?: Partial<Record<WearSlot, string | WearPick>>;
  /** What it wears, from new to worn out, 0 to 3. */
  worn?: number;
  /** Its hide has been taken, or its feathers: a second look for one that somebody has worked on, on the same bones (`stripped.ts`). */
  stripped?: boolean;
  /** Which of the coats of its kind: where the patches fall. */
  seed?: number;
  style?: StyleOption;
  /** 1 as drawn; less is a coarser mesh and a smaller texture (0.5 a quarter of both). */
  detail?: number;
}
export interface WearPick {
  id: string;
  colors?: Record<string, string>;
}

/** One moment of a clip: `t` in seconds, `u` 0 to 1 along it. */
export type ClipFn = (p: APose, t: number, u: number, a: ClipContext) => void;
export interface ClipContext {
  /** The leg length in metres, and in the animal's own units. */
  leg: number;
  L: number;
  manner: Manner;
  gaits: Record<string, Gait>;
  /** How long this clip is as `fn` counts it. */
  length: number;
  body: Record<string, number>;
  options: Record<string, string>;
  /** Another clip of this animal's, as it does that, laid into a pose: at `u` (0 to 1, and round again) of the way through. How a clip is laid over the animal's own walk or run. */
  own(name: string, p: APose, u: number): void;
  /** How many seconds a clip of its takes. */
  lasts(name: string): number;
}
export const CLIP_KINDS = ['stand', 'move', 'rest', 'eat', 'voice', 'feel', 'fight', 'tricks', 'air', 'water'] as const;
export type ClipKind = (typeof CLIP_KINDS)[number];
export const CLIP_KIND_LABELS: Record<ClipKind, string> = { stand: 'Standing about', move: 'Getting about', rest: 'Rest', eat: 'Food and drink', voice: 'Voice', feel: 'Feelings', fight: 'Hunt and fight', tricks: 'Its own ways', air: 'In the air', water: 'In the water' };
export interface AnimalClip {
  label: string;
  kind: ClipKind;
  /** Seconds, or a gait by its name: the clip is then one stride of it (or `strides`), and goes at its speed. */
  length: number | string;
  strides?: number;
  /** As long as the clip this animal has of that name, and going as that does (a share of its speed: `speed`): for what is laid over it with `ClipContext.own`. `length` is then only what is usual. */
  like?: string;
  loop: boolean;
  fn: ClipFn;
  /** The same before its species has laid it on the ground, where that is done to every clip: what `ClipContext.own` plays, or it would be done twice. */
  raw?: ClipFn;
  /** How long `length` really takes on a small animal and on a big one: true (as a loop of feeling: a mouse is quicker than a cow), or false for a clip that takes what it says. Default true. */
  tempo?: boolean;
  /**
   * How fast it moves over the ground, over 0 ahead: for a gait's clip a share of the gait's own speed (1), for another leg lengths a second,
   * or as fast as a gait, by its name.
   */
  speed?: number | string;
  /** Which way that is, degrees to its left of straight ahead (0). */
  heading?: number;
  /** For how many seconds from its beginning a clip that does not go round goes at that speed: a leap to where it comes down. */
  travels?: number;
  /** The clip a one-shot ends in, that goes on from its last frame ('Lie' after 'LieDown'). */
  into?: string;
  /** The clip whose pose it begins in, where that is not standing: the last of a one-shot, the first of a loop. */
  from?: string;
  /** What it does to somebody, where it is a blow or something sent off. */
  blow?: AnimalBlow;
  /** Moments a game wants to know: `{ bite: 0.4 }`, seconds as `fn` counts them. */
  marks?: Record<string, number>;
}
/** What a game's rules read of an attack, without an animal or a picture. */
export interface AnimalBlow {
  /** What lands: `teeth`, `claws`, `horn`, `hoof`, `tail`, `body` (the weight of it), or `thrown` for what is sent off. */
  by: string;
  /** The bone that lands, or that it leaves from. */
  bone: string;
  /** How much of a blow it is: which of the three a player has to tell apart by the wind-up. */
  weight: 'quick' | 'heavy' | 'big';
  /** Seconds into the clip at which it lands, and from which it can turn and go again. */
  at: number;
  free: number;
  /** How far ahead of its place it gets as it lands, over how many degrees; 360 is all round. A clip says it in leg lengths, and an animal that is kept has it measured on its own body, metres (`animalData`): only what goes all round stays as the clip says. */
  reach: number;
  arc: number;
  /** Which way it goes, degrees to its left; nothing said: ahead. 180: at whoever is behind it. */
  to?: number;
}
/** How an animal of a kind carries itself, over the clips every one of its plan has. */
export interface Manner {
  /** The neck and the head as it stands about, degrees from how it is modelled. */
  neck?: number;
  head?: number;
  /** The tail as it stands about and as it runs: up, curled; and how much and how fast it wags (degrees, times a second). */
  tail?: number;
  tailRun?: number;
  curl?: number;
  wag?: number;
  wagRate?: number;
  /** How steeply the head points down when the muzzle is at the ground, degrees (55). */
  graze?: number;
  /** How far the head goes down in a threat or a butt, against what is usual (1): one built low, or with its head hung low, has the ground there. */
  bow?: number;
  /** The most the neck bends to bring it there, degrees: a short thick one 70. */
  bend?: number;
  /** Short legs under a long back: it sits only as high as its forelegs hold it, with the rump on the ground. */
  low?: boolean;
  /** How lively it is: 1; a sloth 0.4, a squirrel 2. */
  tempo?: number;
}

export interface SliderDef {
  label: string;
  min: number;
  max: number;
  def?: number;
}
export interface BreedDef {
  label: string;
  about: string;
  /** Its size against the species' (1). */
  size?: number;
  body?: Record<string, number>;
  options?: Record<string, string>;
  pattern?: string;
  colors?: Record<string, string>;
  manner?: Manner;
  /** What this breed does its own way, over the species': another voice, or null for a clip it has no antlers for. */
  clips?: Record<string, AnimalClip | null>;
  gaits?: Record<string, Partial<Gait>>;
  wear?: AnimalConfig['wear'];
}
export interface ChannelLook {
  kind: MatKind;
  /** A colour of the species (`colors`) by its name, or a hex. */
  color: string;
  /** For the kind `glass` only. */
  opacity?: number;
  /** false for what is too thin to be drawn round: whiskers. */
  ink?: false;
}

/** What a species is built from: the breed's sliders and choices with the config's over them. */
export interface Traits {
  body: Record<string, number>;
  options: Record<string, string>;
  pattern: string;
  seed: number;
  /** How far the style is a cartoon's or a storybook's (0 to 1): bigger heads and eyes. */
  toon: number;
}

export interface SpeciesDef {
  id: string;
  label: string;
  about: string;
  group: AnimalGroup;
  /** Which library of clips it starts from: `CLIP_PLANS`. */
  plan: string;
  /** Metres to one unit it is modelled in: a mouse is modelled about 1 long, as a horse is. */
  scale: number;
  /** Its sliders; every one is 1 unless its breed or `def` says otherwise. */
  sliders: Record<string, SliderDef>;
  options?: Record<string, { label: string; values: string[] }>;
  /** The first is what it has if nothing is said. */
  patterns?: string[];
  /** What its body goes by besides sliders and options: it is built again where that is another, and not only painted. */
  shapedBy?: ('pattern' | 'seed')[];
  /** Its colours by name, all of them ones a user may change. */
  colors: Record<string, string>;
  /** The first is the usual one. */
  breeds: Record<string, BreedDef>;
  skeleton(t: Traits): Skel;
  /** How far the mouth is open as it is modelled, degrees: the clips close it by that. */
  jawOpen?: number;
  /** How far down the upper lid turns to shut the eye, degrees (78). */
  lidShut?: number;
  /** The body, in one skin. */
  flesh(k: Kit): void;
  /** The coat: the colour of every place of it. `c` is the colours by name. */
  paint(p: Spot, c: Record<string, RGB>, t: Traits): void;
  /**
   * The pen's strokes along the fur (reference units): how long, how far apart, how many (0 to 1), how dark and how
   * light. null for a bare or a scaly skin, which has only what `paint` draws.
   */
  fur?: { len?: number; gap?: number; much?: number; dark?: number; light?: number } | null;
  /** Whatever is not the skin: eyes, ears, claws, horns, hair, feathers. */
  parts(k: Kit): void;
  /** What it is made as without its hide, where that is more than another skin: a sheep without wool, a lion without a mane. */
  under?: { body?: Record<string, number>; options?: Record<string, string> };
  /** Bones that are gone once it is hurt, and those that are gone besides once it is badly hurt, with all that hangs on them alone: a horn, a slab of its back. What was under it has to be there. */
  breaks?: { hurt?: string[]; badly?: string[] };
  /** The looks of the meshes `parts` draws, by channel. `coat` and `eyeWhite` … are there already (see `CHANNELS`). */
  channels?: Record<string, ChannelLook>;
  /** How much more of the coat's texture a place gets than the rest (its head: 2). */
  fine?(x: number, y: number, z: number, k: Kit): number;
  manner?: Manner;
  gaits?: Record<string, Partial<Gait>>;
  /** Its own clips, and its own way of doing the plan's. null leaves one of the plan's out. */
  clips?: Record<string, AnimalClip | null>;
  /** Things only this animal wears (or its kin: `for`). */
  wear?: WearDef[];
  /** Slots nothing is worn in: a snake's feet. */
  bare?: WearSlot[];
}

/** A thing an animal wears. It is laid on the body by `Kit`'s own measures, so one collar fits a mouse and an ox. */
export interface WearDef {
  id: string;
  label: string;
  about: string;
  slot: WearSlot;
  channels: Record<string, ChannelLook>;
  /** The species or plans it is for; none: all that have what it is hung on. */
  for?: string[];
  not?: string[];
  /** As a species' own. */
  shapedBy?: ('pattern' | 'seed')[];
  build(k: Kit): void;
}

const SPECIES = new Map<string, SpeciesDef>(), WEAR = new Map<string, WearDef>();
export function registerSpecies(d: SpeciesDef): SpeciesDef {
  SPECIES.set(d.id, d);
  for (const w of d.wear ?? []) registerWear({ for: [d.id], ...w });
  return d;
}
export function registerWear(...ds: WearDef[]): void {
  for (const d of ds) WEAR.set(d.id, d);
}
export const getSpecies = (id: string): SpeciesDef => {
  const d = SPECIES.get(id);
  if (!d) throw new Error(`no such animal: ${id} (there are ${[...SPECIES.keys()].join(', ')})`);
  return d;
};
export const listSpecies = (): SpeciesDef[] => [...SPECIES.values()];
export const getWear = (id: string): WearDef => {
  const d = WEAR.get(id);
  if (!d) throw new Error(`no such thing for an animal to wear: ${id}`);
  return d;
};
/** What an animal of a species can wear. */
export const wearFor = (species: string): WearDef[] => {
  const s = getSpecies(species);
  return [...WEAR.values()].filter((w) => !s.bare?.includes(w.slot) && (!w.for || w.for.includes(s.id) || w.for.includes(s.plan)) && !(w.not && (w.not.includes(s.id) || w.not.includes(s.plan))));
};
