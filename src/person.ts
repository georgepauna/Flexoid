import { BODY_PARAMS, BodyParams, DEFAULT_BODY } from './core/params';
import type { FaceOptions } from './body/body';
import type { Palette } from './config';

/**
 * Who a character is, in four words. Each moves the *defaults* of the body sliders (and for age, of the
 * face lines and the hair colour); whatever a config sets itself still wins. With none of them given the
 * defaults are the ones Flexoid always had: an adult with the heroic build and even features.
 */
export interface Person {
  age?: Age;
  build?: Build;
  frame?: BodyFrame;
  features?: Features;
}

export const AGES = ['child', 'adult', 'elder'] as const;
export type Age = (typeof AGES)[number];
export const BUILDS = ['slight', 'average', 'athletic', 'heavy', 'heroic'] as const;
export type Build = (typeof BUILDS)[number];
export const FRAMES = ['masculine', 'feminine'] as const;
export type BodyFrame = (typeof FRAMES)[number];
export const FEATURES = ['even', 'square', 'long', 'round', 'heart', 'hawk', 'broad', 'fine', 'heavy', 'lean'] as const;
export type Features = (typeof FEATURES)[number];

export const AGE_ABOUT: Record<Age, string> = {
  child: 'About ten years old: 1.36 m, a large head on a small body, short legs, and a round, smooth face: full cheeks, a small chin, a short nose, big eyes.',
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

export const FEATURES_ABOUT: Record<Features, string> = {
  even: 'Regular features, neither one thing nor another. The default.',
  square: 'A broad jaw and a strong chin under a wide face, a straight thin mouth: the soldier, the smith.',
  long: 'A long narrow face with hollow cheeks and a long, high-bridged nose: the scholar, the clerk.',
  round: 'A wide face with full cheeks, a small chin and a short turned-up nose: the cook, the innkeeper.',
  heart: 'Wide across the cheekbones and down to a small chin, with large eyes and full lips.',
  hawk: 'A big hooked nose between close, narrow eyes, over sunken cheeks and a thin mouth.',
  broad: 'A broad flat nose, full lips and a wide mouth, the eyes set well apart.',
  fine: 'Small, delicate features: a narrow jaw, a little nose, large eyes that slant up.',
  heavy: 'A big face: jowls, a thick nose, a heavy chin, small eyes, large ears.',
  lean: 'Skin over bone: sharp cheekbones, hollow cheeks, a long chin, a wide thin mouth.',
};

/** The four words of a config, leaving out anything that is not one of the choices. */
export function personOf(c: { age?: unknown; build?: unknown; frame?: unknown; features?: unknown }): Person {
  const out: Person = {};
  if (AGES.includes(c.age as Age)) out.age = c.age as Age;
  if (BUILDS.includes(c.build as Build)) out.build = c.build as Build;
  if (FRAMES.includes(c.frame as BodyFrame)) out.frame = c.frame as BodyFrame;
  if (FEATURES.includes(c.features as Features)) out.features = c.features as Features;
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
/** What a frame or an age does to a build: factors on the sliders, and what is added to those that run either side of 0. */
const FEMININE: Sliders = { height: 0.94, shoulders: 0.9, chest: 0.94, waist: 0.88, hips: 1.08, arms: 0.88, hands: 0.93, feet: 0.92, jaw: 0.88, noseSize: 0.85, eyeSize: 1.06, chin: 0.86, lips: 1.14, cheeks: 1.06, noseWidth: 0.93 };
const FEMININE_ADD: Sliders = { eyeTilt: 0.25 };
/** How rounded the seat of a grown woman is. */
const SEAT: Record<Build, number> = { slight: 1.1, average: 1.2, athletic: 1.25, heavy: 1.3, heroic: 1.25 };
const BUST: Record<Build, number> = { slight: 0.35, average: 0.5, athletic: 0.42, heavy: 0.72, heroic: 0.55 };
// a child's face is round where an adult's is long: full cheeks down to a small chin, a short nose turned up, a small mouth
const CHILD: Sliders = { headSize: 1.32, legLength: 0.86, armLength: 0.96, shoulders: 0.84, chest: 0.88, hips: 0.95, arms: 0.88, legs: 0.9, neckLength: 0.78, jaw: 0.86, eyeSize: 1.16, noseSize: 0.5, earSize: 1.06, faceWidth: 1.05, cheeks: 1.4, chin: 0.68, noseWidth: 0.92, lips: 0.74, mouthWidth: 0.86 };
const CHILD_ADD: Sliders = { noseBridge: -0.75 };
const ELDER: Sliders = { height: 0.97, shoulders: 0.95, chest: 0.97, waist: 1.05, arms: 0.9, legs: 0.92, neckLength: 0.94, earSize: 1.1, noseSize: 1.1, cheeks: 0.86, lips: 0.8, eyeSize: 0.92 };
const ELDER_ADD: Sliders = { noseBridge: 0.2, eyeTilt: -0.25 };
// features: a face is told from another by a few things that go together, not by one slider a little off
const FACE: Record<Features, [Sliders, Sliders?]> = {
  even: [{}],
  square: [{ jaw: 1.16, faceWidth: 1.06, chin: 1.22, cheeks: 0.94, noseWidth: 1.12, lips: 0.86, mouthWidth: 1.08, eyeSize: 0.93 }],
  long: [{ faceWidth: 0.9, jaw: 0.93, cheeks: 0.8, chin: 1.15, noseSize: 1.2, noseWidth: 0.86, lips: 0.82, eyeSpacing: 0.95, earSize: 1.08 }, { noseBridge: 0.45 }],
  round: [{ faceWidth: 1.09, cheeks: 1.3, chin: 0.8, noseSize: 0.8, noseWidth: 1.12, lips: 1.12, eyeSize: 1.04 }, { noseBridge: -0.5 }],
  heart: [{ faceWidth: 1.04, jaw: 0.86, chin: 0.74, cheeks: 1.1, noseSize: 0.82, noseWidth: 0.9, lips: 1.22, eyeSize: 1.1 }, { noseBridge: -0.3, eyeTilt: 0.5 }],
  hawk: [{ faceWidth: 0.96, noseSize: 1.45, noseWidth: 0.88, cheeks: 0.78, chin: 1.08, lips: 0.74, eyeSize: 0.92, eyeSpacing: 0.94 }, { noseBridge: 1, eyeTilt: -0.25 }],
  broad: [{ faceWidth: 1.04, noseSize: 1.05, noseWidth: 1.4, lips: 1.42, mouthWidth: 1.14, eyeSpacing: 1.06, cheeks: 1.1 }, { noseBridge: -0.4 }],
  fine: [{ jaw: 0.87, faceWidth: 0.95, chin: 0.86, noseSize: 0.75, noseWidth: 0.8, lips: 0.92, mouthWidth: 0.9, eyeSize: 1.1, earSize: 0.9 }, { eyeTilt: 0.7 }],
  heavy: [{ jaw: 1.18, faceWidth: 1.1, cheeks: 1.26, chin: 1.25, noseSize: 1.28, noseWidth: 1.28, lips: 0.84, eyeSize: 0.86, earSize: 1.15 }],
  lean: [{ faceWidth: 0.96, jaw: 1.03, cheeks: 0.66, chin: 1.18, noseWidth: 0.92, lips: 0.76, mouthWidth: 1.12, eyeSize: 0.95 }, { noseBridge: 0.3, eyeTilt: -0.4 }],
};

/** The body sliders such a person starts from. With nothing given: `DEFAULT_BODY`. */
export function personBody(person: Person = {}): BodyParams {
  const age = person.age ?? 'adult';
  const build = person.build ?? (age === 'adult' ? 'heroic' : 'average');
  const out: BodyParams = { ...DEFAULT_BODY, ...BUILD[build] };
  const times = (f: Sliders, add: Sliders, strength = 1) => {
    for (const k of Object.keys(f) as (keyof BodyParams)[]) out[k] *= 1 + (f[k]! - 1) * strength;
    for (const k of Object.keys(add) as (keyof BodyParams)[]) out[k] += add[k]! * strength;
  };
  if (person.frame === 'feminine') {
    // a child's frame is nearly the same either way
    times(FEMININE, FEMININE_ADD, age === 'child' ? 0.25 : 1);
    out.bust = age === 'child' ? 0 : BUST[build];
    if (age === 'adult') out.seat = SEAT[build];
  }
  if (age === 'child') {
    times(CHILD, CHILD_ADD);
    out.height = 1.36;
    out.belly *= 0.5;
  } else if (age === 'elder') {
    times(ELDER, ELDER_ADD);
    out.belly += 0.1;
    out.stoop = 0.55;
  }
  // (a child's features are still mostly a child's)
  const [f, add] = FACE[person.features ?? 'even'];
  times(f, add ?? {}, age === 'child' ? 0.5 : 1);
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
