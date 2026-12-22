import type { BodyParams } from './core/params';

/**
 * How realistic or how drawn a character is: one dial from 0 (a person as a camera sees one) to 1 (a cartoon), with
 * the house style, a hand-inked comic, at 0.7. The dial moves several things at once, and each can be set apart.
 * The way from 0 to 0.7 is built; what lies above 0.7 is still the comic.
 */
export interface Style {
  /** Proportions: a person's at 0, a comic hero's broad shoulders, big hands and big eyes at 0.7. */
  shape: number;
  /** What things are made of: skin with pores, woven cloth, brushed metal and wet eyes at 0, painted and hatched at 0.7. */
  surface: number;
  /** Folds and seams: modelled in the cloth and sewn at 0, drawn with the pen at 0.7. */
  lines: number;
}
export const STYLES = { realistic: 0, semirealistic: 0.35, inked: 0.7 } as const;
export type StyleName = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as StyleName[];
/** A name, a place on the dial, or its parts one by one (what is left out is as the house style has it). */
export type StyleOption = StyleName | number | Partial<Style>;
export const STYLE_ABOUT: Record<StyleName, string> = {
  realistic: 'Natural proportions, skin with pores, woven cloth with modelled folds, no ink.',
  semirealistic: 'In between: painted surfaces with some of the real grain, and no ink.',
  inked: 'The house style: a hand-inked comic with heroic proportions.',
};

const INKED = STYLES.inked;
const num = (v: unknown, or: number): number => (typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : or);
/** Every part of a style, from any way of saying it; the house style for what makes no sense. */
export function resolveStyle(s?: StyleOption | null): Style {
  if (s && typeof s === 'object') return { shape: num(s.shape, INKED), surface: num(s.surface, INKED), lines: num(s.lines, INKED) };
  const v = typeof s === 'string' ? (STYLES[s] ?? INKED) : num(s, INKED);
  return { shape: v, surface: v, lines: v };
}
/** A style as a configuration says it: nothing for the house style, a number where its parts agree. */
export function styleJSON(s: Style): { style?: StyleOption } {
  if (s.shape === s.surface && s.surface === s.lines) return s.shape === INKED ? {} : { style: s.shape };
  return { style: { ...s } };
}
/** How real a part of a style is, 1 to 0: 0 from the house style on. */
export const realOf = (v: number): number => Math.max(0, 1 - v / INKED);
/** Folds are modelled and seams sewn from here down, and the pen draws them from here up: a line half as black is only dirt. */
export const modelled = (s: Style): boolean => s.lines <= 0.4;

/** A person's proportions, by slider: [what the everyday build has in the house style, what a person has for that, how much of what departs from it is kept]. */
const NATURAL: Partial<Record<keyof BodyParams, [number, number, number]>> = {
  shoulders: [0.9, 0.88, 0.7],
  chest: [0.93, 0.88, 0.75],
  waist: [1.02, 1.05, 0.95],
  arms: [0.82, 0.78, 0.7],
  legs: [0.9, 0.86, 0.8],
  hands: [0.86, 0.8, 0.5],
  feet: [0.9, 0.82, 0.5],
  headSize: [1, 0.96, 0.85],
  eyeSize: [1, 0.8, 0.6],
  forearms: [1, 0.88, 0.8],
  neckLength: [1, 1.04, 1],
  jaw: [1, 0.97, 0.8],
  lips: [1, 0.96, 0.8],
};
/** The sliders of a body as a style has them: at 0.7 as they are, at 0 with a person's proportions. */
export function styledBody(p: BodyParams, shape: number): BodyParams {
  const r = realOf(shape);
  if (!r) return p;
  const out = { ...p };
  for (const [k, [usual, natural, keep]] of Object.entries(NATURAL) as [keyof BodyParams, [number, number, number]][]) out[k] = p[k] + (natural + (p[k] - usual) * keep - p[k]) * r;
  return out;
}
