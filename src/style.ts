import type { InkOptions } from './ink';
import { ACESFilmicToneMapping, DirectionalLight, NeutralToneMapping, Scene, ToneMapping, WebGLRenderer, Texture } from 'three';
import { studio } from './studio';
import type { BodyParams } from './core/params';

/**
 * How realistic or how drawn a character is: one dial from 0 (a person as a camera sees one) to 1 (a cartoon), with
 * the house style, a hand-inked comic, at 0.7. The dial moves several things at once, and each can be set apart.
 * It has four stops, each a look of its own (`STYLES`), and between two of them it goes from the one to the other.
 */
export interface Style {
  /** Proportions: a person's at 0, a storybook's big head and big eyes at 0.35, a comic hero's broad shoulders and big hands at 0.7, a cartoon's round eyes on a head a quarter of the figure at 1. */
  shape: number;
  /** What things are made of: skin with pores, woven cloth, brushed metal and wet eyes at 0, soft paint at 0.35, paint and hatching at 0.7, flat colour with one hard shadow at 1. */
  surface: number;
  /** Folds and seams: modelled in the cloth and sewn up to 0.4, with a thin soft outline from 0.28; drawn with the pen at 0.7, and only the few that matter at 1. */
  lines: number;
  /** How it moves: a person's narrower stance, straighter legs and hanging arms at 0, the comic's broad poses at 0.7. */
  motion: number;
}
export const STYLES = { realistic: 0, semirealistic: 0.35, inked: 0.7, cartoon: 1 } as const;
export type StyleName = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as StyleName[];
/** A name, a place on the dial, or its parts one by one (what is left out is as the house style has it). */
export type StyleOption = StyleName | number | Partial<Style>;
export const STYLE_ABOUT: Record<StyleName, string> = {
  realistic: 'Natural proportions, skin with pores, woven cloth with modelled folds, no ink.',
  semirealistic: 'A storybook: a big head and big warm eyes, soft paint, a thin brown outline.',
  inked: 'The house style: a hand-inked comic with heroic proportions.',
  cartoon: 'A cartoon: a very big head, round white eyes, flat colour with one hard shadow, a bold clean outline.',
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
/** How far it is a storybook's, 0 to 1: all of it at 0.35, none at 0 and in the house style. */
export const storyOf = (v: number): number => Math.max(0, 1 - Math.abs(v - STYLES.semirealistic) / STYLES.semirealistic);
/** How far it is a cartoon's, 0 to 1: nothing up to the house style, half of it in a storybook. */
export const toonOf = (v: number): number => Math.max(0.5 * storyOf(v), (v - INKED) / (1 - INKED));
/** What surfaces are made of at a place on the dial: what cannot be half one thing changes there. */
export type SurfaceKind = 'real' | 'painted' | 'inked' | 'flat';
export const surfaceKind = (v: number): SurfaceKind => (v < 0.28 ? 'real' : v < 0.5 ? 'painted' : v < 0.85 ? 'inked' : 'flat');
/** How real a surface is, 1 to 0: 0 from where it is paint. */
export const photoOf = (v: number): number => (surfaceKind(v) === 'real' ? realOf(v) : 0);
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
  /** How the ink is drawn, where it is not as the scene has it (`InkRenderer.dress`). */
  pen: InkOptions | null;
}
const PENS: Record<SurfaceKind, InkOptions | null> = {
  real: null,
  painted: { color: '#2e1a10', thickness: 0.7, silhouette: 1.7, creases: 0.15, valleys: 0.25 },
  inked: null,
  flat: { color: '#24140d', thickness: 1.25, silhouette: 2, creases: 0.1, valleys: 0 },
};
/**
 * The light and the ink that go with a style, and set on what is given of a scene: a comic is lit evenly, so that its
 * paint is seen; a real surface is told by one strong lamp and what falls dark beside it. The scene needs an
 * environment (`Scene.environment`) for metal and wet eyes to have something to mirror; a real style brings its own
 * (`studio`), and softer shadows that begin where things touch, and what was there comes back with a drawn one.
 */
export function styleScene(style: StyleOption, on: { renderer?: WebGLRenderer; scene?: Scene; key?: DirectionalLight; rim?: DirectionalLight; ink?: { enabled: boolean; dress?(o: InkOptions | null): unknown } } = {}): SceneLook {
  const s = resolveStyle(style), kind = surfaceKind(s.surface), r = photoOf(s.surface), mix = (a: number, b: number) => a + (b - a) * r;
  // (paint has its light and shade from the lamp; flat colour, from where the lamp is and is not)
  const [key, rim, sky] = kind === 'painted' ? [1.9, 1.3, 0.8] : kind === 'flat' ? [1.5, 0, 0.95] : [mix(1.15, 2.6), mix(0.7, 1.2), mix(1.05, 0.85)];
  const pen = PENS[surfaceKind(s.lines)];
  const look: SceneLook = { toneMapping: r ? ACESFilmicToneMapping : NeutralToneMapping, exposure: 1, key, rim, sky, ink: surfaceKind(s.lines) !== 'real', pen };
  if (on.renderer) (on.renderer.toneMapping = look.toneMapping), (on.renderer.toneMappingExposure = look.exposure);
  if (on.scene) {
    on.scene.environmentIntensity = look.sky;
    const kept = on.scene.userData as { drawnSky?: Texture | null; studio?: Texture };
    if (r && on.renderer) {
      if (kept.drawnSky === undefined) kept.drawnSky = on.scene.environment;
      on.scene.environment = kept.studio ??= studio(on.renderer);
    } else if (kept.drawnSky !== undefined) (on.scene.environment = kept.drawnSky), delete kept.drawnSky;
  }
  if (on.key) {
    const sh = on.key.shadow, kept = on.key.userData as { drawnShadow?: { radius: number; bias: number; normalBias: number } };
    if (r) {
      kept.drawnShadow ??= { radius: sh.radius, bias: sh.bias, normalBias: sh.normalBias };
      Object.assign(sh, { radius: 4, bias: -0.0005, normalBias: 0.004 });
    } else if (kept.drawnShadow) Object.assign(sh, kept.drawnShadow), delete kept.drawnShadow;
  }
  if (on.key) on.key.intensity = look.key;
  if (on.rim) on.rim.intensity = look.rim;
  if (on.ink) (on.ink.enabled = look.ink), on.ink.dress?.(pen);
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
/** A storybook's: slight, with the head of a child on it and eyes to match. */
const STORY: typeof NATURAL = {
  ...NATURAL,
  headSize: [1, 1.28, 1],
  eyeSize: [1, 1.28, 0.7],
  neckLength: [1, 0.85, 1],
  legLength: [1, 0.92, 1],
  shoulders: [0.9, 0.82, 0.7],
  chest: [0.93, 0.86, 0.8],
  hands: [0.86, 0.9, 0.6],
  feet: [0.9, 0.98, 0.6],
  faceWidth: [1, 1.05, 0.9],
  jaw: [1, 1.0, 0.8],
  chin: [1, 0.86, 0.8],
  cheeks: [1, 1.18, 0.8],
  noseSize: [1, 0.72, 0.8],
  noseBridge: [0, -0.3, 1],
  lips: [1, 0.8, 0.8],
  eyeSpacing: [1, 1.04, 1],
  mouthWidth: [1, 1.14, 1],
  earSize: [1, 1.1, 1],
};
/** A cartoon's: all head, hands and feet. */
const TOON: typeof NATURAL = {
  ...STORY,
  headSize: [1, 1.62, 1.1],
  eyeSize: [1, 1.32, 0.5],
  neckLength: [1, 0.62, 1],
  legLength: [1, 0.78, 1],
  shoulders: [0.9, 0.8, 0.9],
  arms: [0.82, 0.84, 1],
  legs: [0.9, 0.9, 1],
  forearms: [1, 0.9, 1],
  hands: [0.86, 1.12, 0.6],
  feet: [0.9, 1.22, 0.6],
  faceWidth: [1, 1.12, 0.9],
  jaw: [1, 1.12, 1],
  chin: [1, 0.8, 1],
  cheeks: [1, 1.3, 1],
  noseSize: [1, 1.1, 1],
  noseWidth: [1, 1.15, 1],
  noseBridge: [0, -0.6, 1],
  eyeSpacing: [1, 1.1, 1],
  mouthWidth: [1, 1.3, 1],
  earSize: [1, 1.25, 1],
};
/** The sliders of a body as a style has them: at 0.7 as they are, at each of the other stops with proportions of its own, and between two stops on the way from the one to the other. */
export function styledBody(p: BodyParams, shape: number): BodyParams {
  if (shape === INKED) return p;
  const at = (table: typeof NATURAL): BodyParams => {
    const out = { ...p };
    for (const [k, [usual, there, keep]] of Object.entries(table) as [keyof BodyParams, [number, number, number]][]) out[k] = there + (p[k] - usual) * keep;
    return out;
  };
  const stops: [number, BodyParams][] = [[0, at(NATURAL)], [STYLES.semirealistic, at(STORY)], [INKED, p], [1, at(TOON)]], n = Math.min(2, stops.findIndex(([v], i) => i === 3 || shape < stops[i + 1][0]));
  const [[v0, a], [v1, b]] = [stops[n], stops[n + 1]], f = (shape - v0) / (v1 - v0), out = { ...p };
  for (const k of Object.keys(p) as (keyof BodyParams)[]) out[k] = f >= 1 ? b[k] : a[k] + (b[k] - a[k]) * f;
  return out;
}
