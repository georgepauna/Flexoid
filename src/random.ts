import { BODY_PARAMS, BodyParams } from './core/params';
import { FACE_OPTIONS, FaceOptions } from './body/body';
import { FlexoidConfig, HAIR_TONES, SKIN_TONES } from './config';
import { listParts, SlotId, SLOTS } from './parts/types';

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
const EMPTY_CHANCE: Record<SlotId, number> = { hair: 0.06, beard: 0.72, hat: 0.5, glasses: 0.68, top: 0.03, bottom: 0, boots: 0.08, gloves: 0.6, cape: 0.72, neck: 0.72, back: 0.75, belt: 0.45, harness: 0.7, arms: 0.6, legs: 0.6, mask: 0.85, shoulders: 0.8, hip: 0.6, wear: 0.65 };

/** A random but coherent character. Pass a seed for a repeatable result. */
export function randomConfig(seed: number = Math.floor(Math.random() * 2 ** 31)): FlexoidConfig {
  const r = rng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  // a small palette of related hues keeps the outfit from looking like confetti
  const base = r();
  const hues = [base, (base + 0.08 + r() * 0.1) % 1, (base + 0.45 + r() * 0.15) % 1];
  // worn, everyday colours: mostly muted, the odd saturated accent
  const cloth = () => (r() < 0.35 ? hsl(0.08, 0.06, 0.1 + r() * 0.7) : hsl(pick(hues), 0.14 + r() * (r() < 0.2 ? 0.5 : 0.28), 0.2 + r() * 0.36));

  const body: Partial<BodyParams> = {};
  for (const p of BODY_PARAMS) {
    // cluster around the default with the occasional outlier
    const spread = r() < 0.2 ? 1 : 0.45;
    const v = p.def + (r() + r() - 1) * spread * (r() < 0.5 ? p.def - p.min : p.max - p.def);
    body[p.key] = Math.round(Math.min(p.max, Math.max(p.min, v)) * 100) / 100;
  }
  if (r() < 0.5) body.bust = 0;
  if (r() < 0.7) body.belly = 0;
  if (r() < 0.85) body.earPoint = 0;

  const face = {} as FaceOptions;
  for (const k of Object.keys(FACE_OPTIONS) as (keyof FaceOptions)[]) (face as any)[k] = pick(FACE_OPTIONS[k]);
  if (r() < 0.6) face.mouth = 'neutral';
  if (r() < 0.55) face.stubble = 'none';

  const parts: FlexoidConfig['parts'] = {};
  for (const slot of SLOTS) {
    const options = listParts(slot);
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
  return {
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
