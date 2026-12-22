import { BodyParams } from './core/params';
import { FaceOptions } from './body/body';
import { SlotId } from './parts/types';
import type { Age, BodyFrame, Build, Features } from './person';
import type { Missing } from './limbs';
import type { StyleOption } from './style';

/** How used a piece is: fresh from the shop, lived in, frayed and stained, or falling apart. */
export const CONDITIONS = ['pristine', 'worn', 'ragged', 'torn'] as const;
export type Condition = (typeof CONDITIONS)[number];
export const CONDITION_ABOUT: Record<Condition, string> = {
  pristine: 'Fresh colours, clean cloth, whole hems.',
  worn: 'Faded and scuffed, with the first stains.',
  ragged: 'Dirty, frayed at the hems, trims coming off, a hole or two.',
  torn: 'Falling apart: a sleeve gone, knees and elbows through, rust and mud.',
};

export interface PartSelection {
  id: string;
  /** Per-channel colour overrides (hex). */
  colors?: Record<string, string>;
  /** Overrides the character's overall condition for this one piece. */
  condition?: Condition;
  /**
   * The part made another way, by a name the part itself offers (`listParts(slot)`: `variants`): `{ id: 'shirt',
   * variant: 'rolled' }` has its sleeves rolled to the elbow. Same colours, same tags. A name the part does not offer
   * is dropped.
   */
  variant?: string;
  /**
   * Sliders of the part's own, by the names it offers (`listParts(slot)`: `shape`): `{ id: 'long', shape: { length: 1.3,
   * wave: 1.5 } }` is hair that falls further and waves more. One left out stays as the part is made; one the part does
   * not offer is dropped, and a value past its ends is brought back to them.
   */
  shape?: Record<string, number>;
  /**
   * False: worn without the things it keeps: an empty scabbard, an empty holster. The carry points are there all the
   * same (`flexoid.carry`), for a sword or a pistol of your own. Default true.
   */
  filled?: boolean;
  /**
   * A part that keeps a thing, worn the other way round: the scabbard on the right hip, the holster on the left, for a
   * hand on the other side. Default: as the character is (`leftHanded`). Other parts are worn one way only.
   */
  mirror?: boolean;
}

export interface Palette {
  skin: string;
  hair: string;
  eyes: string;
  /** Defaults to the hair colour. */
  brows?: string;
  mouth: string;
  /** Painted fingernails. Left out: unpainted, a paler tone of the skin. */
  nails?: string;
}

/** A complete, JSON-serialisable character description. */
export interface FlexoidConfig {
  /**
   * Who this is: `age` ('child', 'adult', 'elder'), `build` ('slight', 'average', 'athletic', 'heavy', 'heroic'),
   * `frame` ('masculine', 'feminine') and `features` (the kind of face: 'even', 'square', 'long', 'round', 'heart',
   * 'hawk', 'broad', 'fine', 'heavy', 'lean') set what the sliders, the face lines and the hair colour start from.
   * Anything in `body`, `face` and `colors` still wins. Default: an adult of heroic build with even features.
   */
  age?: Age;
  build?: Build;
  frame?: BodyFrame;
  features?: Features;
  body?: Partial<BodyParams>;
  /**
   * The sliders in `body` may go further than a person's: a nose like a cucumber, ears like a bat's, forearms like
   * hams (`BODY_PARAMS`: `wide`). What is worn is made to fit, as ever; at the far ends expect a layer to look
   * through another now and then. Default false: a slider past its ends is brought back to them.
   */
  caricature?: boolean;
  /**
   * How realistic or how drawn the character is: 'realistic' (0), 'semirealistic' (0.35), 'inked' (0.7, the house
   * style and the default) or a number between them; or its parts one by one, `{ shape: 0.7, surface: 0, lines: 0 }`
   * (`Style`). `styleScene` sets a scene's light and ink to go with it.
   */
  style?: StyleOption;
  colors?: Partial<Palette>;
  face?: Partial<FaceOptions>;
  parts?: Partial<Record<SlotId, PartSelection | string | null>>;
  /** How used everything worn is. Single pieces can override it. Default 'pristine'. */
  condition?: Condition;
  /** Mesh density: 0.6 (low-poly) … 1 (default) … 1.6 (smooth close-ups). */
  detail?: number;
  /**
   * Left-handed: the clips with something in a hand or taken from the body, and the fight, are played the other way
   * round (`isHanded` says which), and what the outfit keeps is worn on the other side: the sword on the right hip.
   */
  leftHanded?: boolean;
  /**
   * A limb that is not there: `{ leg: 'L' }` (`legAt`: 'shin', the default, or 'thigh'), `{ hand: 'R' }` (`handAt`:
   * 'wrist' or 'forearm'), or both. The body and what is worn end at the stump, closed. The slots `falseleg` and
   * `falsehand` are what is worn there instead, and `aid` is a crutch or a cane.
   */
  missing?: Missing;
}

export const DEFAULT_PALETTE: Palette = { skin: '#e8b592', hair: '#4a3222', eyes: '#3d6b8c', mouth: '#8a3b3b' };

export const SKIN_TONES = ['#f6d7c0', '#eec1a0', '#e8b592', '#d39c75', '#b97d56', '#96603f', '#70442b', '#4c2d1c', '#8fbf6a', '#7fa8d9', '#c9a3e0', '#b9bec7'];
export const HAIR_TONES = ['#16110e', '#3a2618', '#4a3222', '#7a4a26', '#b0733a', '#d9a760', '#f0d79a', '#f3efe6', '#9a9a9a', '#b83a2a', '#e06a9c', '#4a78d0', '#3fae7a', '#7d4fc0'];
/** What the tones are called, in the same order: the first eight skins are human, the first nine hair colours natural. */
export const SKIN_TONE_NAMES = ['pale', 'fair', 'light', 'tan', 'light brown', 'brown', 'dark brown', 'very dark', 'green', 'blue', 'violet', 'grey'];
export const HAIR_TONE_NAMES = ['black', 'dark brown', 'brown', 'chestnut', 'ginger', 'dark blond', 'blond', 'white', 'grey', 'dyed red', 'dyed pink', 'dyed blue', 'dyed green', 'dyed purple'];
