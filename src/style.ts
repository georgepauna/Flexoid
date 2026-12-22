import { ACESFilmicToneMapping, DirectionalLight, NeutralToneMapping, Scene, ToneMapping, WebGLRenderer, Texture } from 'three';
import { studio } from './studio';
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
  /** How it moves: a person's narrower stance, straighter legs and hanging arms at 0, the comic's broad poses at 0.7. */
  motion: number;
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
  if (s && typeof s === 'object') return { shape: num(s.shape, INKED), surface: num(s.surface, INKED), lines: num(s.lines, INKED), motion: num(s.motion, INKED) };
  const v = typeof s === 'string' ? (STYLES[s] ?? INKED) : num(s, INKED);
  return { shape: v, surface: v, lines: v, motion: v };
}
/** A style as a configuration says it: nothing for the house style, a number where its parts agree. */
export function styleJSON(s: Style): { style?: StyleOption } {
  if (s.shape === s.surface && s.surface === s.lines && s.lines === s.motion) return s.shape === INKED ? {} : { style: s.shape };
  return { style: { ...s } };
}
/** How real a part of a style is, 1 to 0: 0 from the house style on. */
export const realOf = (v: number): number => Math.max(0, 1 - v / INKED);
/** Folds are modelled and seams sewn from here down, and the pen draws them from here up: a line half as black is only dirt. */
export const modelled = (s: Style): boolean => s.lines <= 0.4;

/** How a scene is lit and drawn for a style. */
export interface SceneLook {
  toneMapping: ToneMapping;
  exposure: number;
  /** The lamp's strength, the light from behind, and what comes from all round (`Scene.environmentIntensity`). */
  key: number;
  rim: number;
  sky: number;
  /** Whether the ink is drawn round things (`InkRenderer.enabled`). */
  ink: boolean;
}
/**
 * The light and the ink that go with a style, and set on what is given of a scene: a comic is lit evenly, so that its
 * paint is seen; a real surface is told by one strong lamp and what falls dark beside it. The scene needs an
 * environment (`Scene.environment`) for metal and wet eyes to have something to mirror; a real style brings its own
 * (`studio`), and softer shadows that begin where things touch, and what was there comes back with a drawn one.
 */
export function styleScene(style: StyleOption, on: { renderer?: WebGLRenderer; scene?: Scene; key?: DirectionalLight; rim?: DirectionalLight; ink?: { enabled: boolean } } = {}): SceneLook {
  const s = resolveStyle(style), r = realOf(s.surface), mix = (a: number, b: number) => a + (b - a) * r;
  const look: SceneLook = { toneMapping: r > 0.4 ? ACESFilmicToneMapping : NeutralToneMapping, exposure: 1, key: mix(1.15, 2.6), rim: mix(0.7, 1.2), sky: mix(1.05, 0.85), ink: !modelled(s) };
  if (on.renderer) (on.renderer.toneMapping = look.toneMapping), (on.renderer.toneMappingExposure = look.exposure);
  if (on.scene) {
    on.scene.environmentIntensity = look.sky;
    const kept = on.scene.userData as { drawnSky?: Texture | null; studio?: Texture };
    if (r > 0.4 && on.renderer) {
      if (kept.drawnSky === undefined) kept.drawnSky = on.scene.environment;
      on.scene.environment = kept.studio ??= studio(on.renderer);
    } else if (kept.drawnSky !== undefined) (on.scene.environment = kept.drawnSky), delete kept.drawnSky;
  }
  if (on.key) {
    const sh = on.key.shadow, kept = on.key.userData as { drawnShadow?: { radius: number; bias: number; normalBias: number } };
    if (r > 0.4) {
      kept.drawnShadow ??= { radius: sh.radius, bias: sh.bias, normalBias: sh.normalBias };
      Object.assign(sh, { radius: 4, bias: -0.0005, normalBias: 0.004 });
    } else if (kept.drawnShadow) Object.assign(sh, kept.drawnShadow), delete kept.drawnShadow;
  }
  if (on.key) on.key.intensity = look.key;
  if (on.rim) on.rim.intensity = look.rim;
  if (on.ink) on.ink.enabled = look.ink;
  return look;
}

/** A person's proportions, by slider: [what the everyday build has in the house style, what a person has for that, how much of what departs from it is kept]. */
const NATURAL: Partial<Record<keyof BodyParams, [number, number, number]>> = {
  shoulders: [0.9, 0.88, 0.7],
  chest: [0.93, 0.88, 0.75],
  waist: [1.02, 1.05, 0.95],
  arms: [0.82, 0.78, 0.7],
  legs: [0.9, 0.86, 0.8],
  hands: [0.86, 0.8, 0.5],
  feet: [0.9, 0.82, 0.5],
  headSize: [1, 0.97, 0.6],
  eyeSize: [1, 0.8, 0.45],
  forearms: [1, 0.88, 0.8],
  neckLength: [1, 1.04, 1],
  jaw: [1, 0.97, 0.8],
  lips: [1, 0.96, 0.8],
  eyeSpacing: [1, 0.885, 1],
  mouthWidth: [1, 0.885, 1],
};
/** The sliders of a body as a style has them: at 0.7 as they are, at 0 with a person's proportions. */
export function styledBody(p: BodyParams, shape: number): BodyParams {
  const r = realOf(shape);
  if (!r) return p;
  const out = { ...p };
  for (const [k, [usual, natural, keep]] of Object.entries(NATURAL) as [keyof BodyParams, [number, number, number]][]) out[k] = p[k] + (natural + (p[k] - usual) * keep - p[k]) * r;
  return out;
}
