import { BODY_PARAMS, BodyParams, DEFAULT_BODY } from './core/params';
import type { FaceOptions } from './body/body';
import type { Palette } from './config';

/**
 * Who a character is, in three words. Each moves the *defaults* of the body sliders (and for age, of the
 * face lines and the hair colour); whatever a config sets itself still wins. With none of them given the
 * defaults are the ones Flexoid always had: an adult with the heroic build.
 */
export interface Person {
  age?: Age;
  build?: Build;
  frame?: BodyFrame;
}

export const AGES = ['child', 'adult', 'elder'] as const;
export type Age = (typeof AGES)[number];
export const BUILDS = ['slight', 'average', 'athletic', 'heavy', 'heroic'] as const;
export type Build = (typeof BUILDS)[number];
export const FRAMES = ['masculine', 'feminine'] as const;
export type BodyFrame = (typeof FRAMES)[number];

export const AGE_ABOUT: Record<Age, string> = {
  child: 'About ten years old: 1.36 m, a large head on a small body, short legs, big eyes, a smooth face.',
  adult: 'Grown up. The default.',
  elder: 'Old: a little shorter and thinner, a bent back and a forward head, grey hair, a deeply lined face.',
};
export const BUILD_ABOUT: Record<Build, string> = {
  slight: 'Thin and narrow: small shoulders, thin arms and legs.',
  average: 'An everyday body: neither trained nor heavy. The default for children and elders.',
  athletic: 'Fit and lean: good shoulders, a trim waist, some muscle.',
  heavy: 'Stout: a wide waist, a belly, thick limbs, a short neck.',
  heroic: 'The comic-book hero: very broad shoulders, a deep chest, thick arms, big hands. The default for adults.',
};
export const FRAME_ABOUT: Record<BodyFrame, string> = {
  masculine: 'Wider shoulders, narrower hips, a heavier jaw. The default.',
  feminine: 'Narrower shoulders and waist, wider hips, a bust, a lighter jaw, about ten centimetres shorter.',
};

/** The three words of a config, leaving out anything that is not one of the choices. */
export function personOf(c: { age?: unknown; build?: unknown; frame?: unknown }): Person {
  const out: Person = {};
  if (AGES.includes(c.age as Age)) out.age = c.age as Age;
  if (BUILDS.includes(c.build as Build)) out.build = c.build as Build;
  if (FRAMES.includes(c.frame as BodyFrame)) out.frame = c.frame as BodyFrame;
  return out;
}

type Sliders = Partial<BodyParams>;
/** The builds, as slider values. Heroic is the sliders' own defaults. */
const BUILD: Record<Build, Sliders> = {
  slight: { shoulders: 0.83, chest: 0.86, waist: 0.9, hips: 0.93, arms: 0.74, legs: 0.82, hands: 0.84, feet: 0.87, neckLength: 1.05 },
  average: { shoulders: 0.9, chest: 0.93, waist: 1.02, arms: 0.82, legs: 0.9, hands: 0.86, feet: 0.9, belly: 0.1 },
  athletic: { shoulders: 0.96, chest: 0.97, waist: 0.94, arms: 0.9, legs: 0.96, hands: 0.9, feet: 0.92 },
  heavy: { shoulders: 0.97, chest: 1.08, waist: 1.38, hips: 1.16, belly: 0.62, arms: 0.98, legs: 1.08, hands: 0.9, feet: 0.92, neckLength: 0.85, jaw: 1.08 },
  heroic: {},
};
/** What a frame or an age does to a build: factors on the sliders. */
const FEMININE: Sliders = { height: 0.94, shoulders: 0.9, chest: 0.94, waist: 0.92, hips: 1.08, arms: 0.88, hands: 0.93, feet: 0.92, jaw: 0.88, noseSize: 0.85, eyeSize: 1.06 };
const BUST: Record<Build, number> = { slight: 0.35, average: 0.5, athletic: 0.42, heavy: 0.72, heroic: 0.55 };
const CHILD: Sliders = { headSize: 1.32, legLength: 0.86, armLength: 0.96, shoulders: 0.84, chest: 0.88, hips: 0.95, arms: 0.88, legs: 0.9, neckLength: 0.78, jaw: 0.82, eyeSize: 1.24, noseSize: 0.5, earSize: 1.06 };
const ELDER: Sliders = { height: 0.97, shoulders: 0.95, chest: 0.97, waist: 1.05, arms: 0.9, legs: 0.92, neckLength: 0.94, earSize: 1.1, noseSize: 1.1 };

/** The body sliders such a person starts from. With nothing given: `DEFAULT_BODY`. */
export function personBody(person: Person = {}): BodyParams {
  const age = person.age ?? 'adult';
  const build = person.build ?? (age === 'adult' ? 'heroic' : 'average');
  const out: BodyParams = { ...DEFAULT_BODY, ...BUILD[build] };
  const times = (f: Sliders, strength = 1) => {
    for (const k of Object.keys(f) as (keyof BodyParams)[]) out[k] *= 1 + (f[k]! - 1) * strength;
  };
  if (person.frame === 'feminine') {
    // a child's frame is nearly the same either way
    times(FEMININE, age === 'child' ? 0.25 : 1);
    out.bust = age === 'child' ? 0 : BUST[build];
  }
  if (age === 'child') {
    times(CHILD);
    out.height = 1.36;
    out.belly *= 0.5;
  } else if (age === 'elder') {
    times(ELDER);
    out.belly += 0.1;
    out.stoop = 0.55;
  }
  for (const p of BODY_PARAMS) out[p.key] = Math.round(Math.min(p.max, Math.max(p.min, out[p.key])) * 1000) / 1000;
  return out;
}

/** The face and hair an age and a frame start from. */
export function personFace(person: Person = {}): Partial<FaceOptions> {
  const lashes: Partial<FaceOptions> = person.frame === 'feminine' ? { lashes: 'full' } : {};
  return person.age === 'child' ? { lines: 'none', brows: 'thin', ...lashes } : person.age === 'elder' ? { lines: 'aged', ...lashes } : lashes;
}
export const ELDER_HAIR = '#9a9a9a';
export function personColors(person: Person = {}): Partial<Palette> {
  return person.age === 'elder' ? { hair: ELDER_HAIR } : {};
}
