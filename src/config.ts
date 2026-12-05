import { BodyParams } from './core/params';
import { FaceOptions } from './body/body';
import { SlotId } from './parts/types';

/** How used a piece is: fresh from the shop, lived in, frayed and stained, or falling apart. */
export const CONDITIONS = ['pristine', 'worn', 'ragged', 'torn'] as const;
export type Condition = (typeof CONDITIONS)[number];

export interface PartSelection {
  id: string;
  /** Per-channel colour overrides (hex). */
  colors?: Record<string, string>;
  /** Overrides the character's overall condition for this one piece. */
  condition?: Condition;
}

export interface Palette {
  skin: string;
  hair: string;
  eyes: string;
  /** Defaults to the hair colour. */
  brows?: string;
  mouth: string;
}

/** A complete, JSON-serialisable character description. */
export interface FlexoidConfig {
  body?: Partial<BodyParams>;
  colors?: Partial<Palette>;
  face?: Partial<FaceOptions>;
  parts?: Partial<Record<SlotId, PartSelection | string | null>>;
  /** How used everything worn is. Single pieces can override it. Default 'pristine'. */
  condition?: Condition;
  /** Mesh density: 0.6 (low-poly) … 1 (default) … 1.6 (smooth close-ups). */
  detail?: number;
}

export const DEFAULT_PALETTE: Palette = { skin: '#e8b592', hair: '#4a3222', eyes: '#3d6b8c', mouth: '#8a3b3b' };

export const SKIN_TONES = ['#f6d7c0', '#eec1a0', '#e8b592', '#d39c75', '#b97d56', '#96603f', '#70442b', '#4c2d1c', '#8fbf6a', '#7fa8d9', '#c9a3e0', '#b9bec7'];
export const HAIR_TONES = ['#16110e', '#3a2618', '#4a3222', '#7a4a26', '#b0733a', '#d9a760', '#f0d79a', '#f3efe6', '#9a9a9a', '#b83a2a', '#e06a9c', '#4a78d0', '#3fae7a', '#7d4fc0'];
