import { BODY_PARAMS, BodyParams } from './core/params';
import { FACE_OPTIONS, FaceOptions } from './body/body';
import { FlexoidConfig, HAIR_TONES, SKIN_TONES } from './config';
import { listParts, SlotId, SLOTS, Theme } from './parts/types';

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

/** A random but coherent character. Pass a seed for a repeatable result, and a theme to dress it for one kind of world. */
export function randomConfig(seed: number = Math.floor(Math.random() * 2 ** 31), opts: { theme?: Theme | null } = {}): FlexoidConfig {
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
    const options = listParts(slot, opts.theme);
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
  // most people look after their clothes; a few have been through something
  const w = r();
  const condition = w < 0.4 ? 'pristine' : w < 0.75 ? 'worn' : w < 0.92 ? 'ragged' : 'torn';
  return {
    condition,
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

function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, Math.min(1, s), l];
}

const DYED = new Set(['cloth', 'denim', 'knit', 'felt', 'straw', 'plastic', 'fur']);

/**
 * The same outfit in another colourway. Every dyed channel moves round the
 * colour wheel by the same amount, so colours that matched still match and
 * accents stay accents; greys stay grey, leather stays in its browns, lights
 * get a colour of their own, and metal, glass, skin and hair are left alone.
 * Each seed gives one colourway of the colours the config has now.
 */
export function recolor(config: FlexoidConfig, seed: number = Math.floor(Math.random() * 2 ** 31)): FlexoidConfig {
  const r = rng(Math.imul(seed + 1, 0x9e3779b1) ^ 0x85ebca6b);
  const turn = r();
  const rich = 0.7 + r() * 0.6;
  const light = (r() - 0.5) * 0.12;
  const glow = r();
  const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  const parts: FlexoidConfig['parts'] = {};
  for (const slot of SLOTS) {
    const sel = config.parts?.[slot];
    const id = typeof sel === 'string' ? sel : sel?.id;
    const def = id ? listParts(slot).find((p) => p.id === id) : undefined;
    if (!sel || !def) {
      if (sel !== undefined) parts[slot] = sel;
      continue;
    }
    const own = typeof sel === 'object' ? sel.colors : undefined;
    const colors: Record<string, string> = { ...own };
    for (const [ch, cd] of Object.entries(def.channels)) {
      const kind = cd.kind ?? 'cloth';
      const from = own?.[ch] ?? cd.color;
      if (!/^#[0-9a-f]{6}$/i.test(from) || ch === 'ink') continue;
      const [h, s, l] = toHsl(from);
      const wobble = (r() - 0.5) * 0.1;
      if (kind === 'glow') colors[ch] = hsl((h + glow) % 1, s, l);
      else if (kind === 'leather') colors[ch] = hsl(clamp(h + (r() - 0.5) * 0.05, 0, 0.12), s * (0.8 + 0.4 * r()), clamp(l + wobble, 0.06, 0.6));
      else if (!DYED.has(kind)) continue;
      else if (s < 0.1) colors[ch] = hsl(h, s, clamp(l + wobble + light, 0.05, 0.92));
      else colors[ch] = hsl((h + turn + (r() - 0.5) * 0.04) % 1, clamp(s * rich, 0.05, 0.85), clamp(l + wobble * 0.6 + light, 0.1, 0.8));
    }
    const out: { id: string; colors?: Record<string, string>; condition?: (typeof sel & object)['condition'] } = { id: def.id };
    if (Object.keys(colors).length) out.colors = colors;
    if (typeof sel === 'object' && sel.condition) out.condition = sel.condition;
    parts[slot] = out;
  }
  return { ...config, parts };
}
