// A colour to choose: a row of dyes, and behind the last of them the hue, the strength and the light by hand.
import { Color, SRGBColorSpace } from 'three';
import type { App } from './app';
import type { Block, Option } from './ui';

export const DYES = ['#15181c', '#3a3f47', '#7b838c', '#c9ced4', '#f3efe6', '#5a3a22', '#8a5a34', '#c49a6c', '#7a2f2f', '#c23b2b', '#e0703a', '#f2c230', '#8a9a3a', '#3f8f3a', '#2f6b5a', '#3d6b8c', '#2b4a8a', '#59a0d8', '#5a3f8a', '#a04a90', '#e06a9c'];
export const EYES = ['#4a3222', '#5a3d25', '#6b5a3a', '#4d7a4a', '#56708c', '#3d6b8c', '#4a78a8', '#7d8a94', '#3fae7a', '#b83a2a', '#c9a030'];
export const LIPS = ['#8a3b3b', '#a04a4c', '#b0404a', '#7a3a34', '#5b3a35', '#c0606a'];
export const NAILS = ['#b3122b', '#e0457b', '#f2a4b8', '#7a1f3d', '#3a1d5c', '#2f6f8f', '#1c1c20', '#f1e9dc'];

const RAINBOW = 'conic-gradient(#e33,#ee3,#3c3,#3cc,#33e,#c3c,#e33)', _c = new Color();
const hex = (h: number, s: number, l: number) => '#' + _c.setHSL(h, s, l, SRGBColorSpace).getHexString();
/** Any CSS colour as six digits. */
export const plain = (c: string): string => '#' + _c.set(c).getHexString();

export interface Dyeing {
  tones?: readonly string[];
  names?: readonly string[];
  /** What the first swatch is called that takes the colour off again, and whether it is off now. */
  none?: { label: string; on: boolean; pick: () => void };
}
/** The blocks for one colour. `id` tells it from the others that may be mixed. */
export function dye(app: App, id: string, label: string, now: string, set: (c: string) => void, o: Dyeing = {}): Block[] {
  const at = plain(now), tones = o.tones ?? DYES, m = app.mixing?.id === id ? app.mixing : null, known = tones.some((t) => t.toLowerCase() === at);
  const options: Option[] = tones.map((t, i) => ({ label: o.names?.[i] ?? t, swatch: t, current: !o.none?.on && t.toLowerCase() === at, pick: () => ((app.mixing = null), set(t)) }));
  if (o.none) options.unshift({ label: o.none.label, swatch: 'linear-gradient(45deg,#fff 45%,#d33 46% 54%,#fff 55%)', current: o.none.on, pick: () => ((app.mixing = null), o.none!.pick()) });
  options.push({ label: 'Mix a colour', swatch: known && !m ? RAINBOW : `radial-gradient(${at} 55%,transparent 57%),${RAINBOW}`, current: !!m || (!known && !o.none?.on), pick: () => {
    if (m) return void (app.mixing = null);
    const hsl = _c.set(now).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
    app.mixing = { id, ...hsl };
  } });
  const out: Block[] = [{ kind: 'swatches', label, options }];
  if (m) {
    const mix = (c: Partial<{ h: number; s: number; l: number }>) => (Object.assign(m, c), set(hex(m.h, m.s, m.l)));
    out.push(
      { kind: 'range', label: 'Hue', value: Math.round(m.h * 360), min: 0, max: 360, step: 3, set: (v) => mix({ h: v / 360, s: m.s < 0.02 ? 0.5 : m.s }), show: (v) => `${v}°`, track: 'linear-gradient(90deg,#e33,#ee3,#3c3,#3cc,#33e,#c3c,#e33)' },
      { kind: 'range', label: 'Strength', value: Math.round(m.s * 100), min: 0, max: 100, step: 2, set: (v) => mix({ s: v / 100 }), show: (v) => `${v}%`, track: `linear-gradient(90deg,${hex(m.h, 0, m.l)},${hex(m.h, 1, m.l)})` },
      { kind: 'range', label: 'Light', value: Math.round(m.l * 100), min: 2, max: 98, step: 2, set: (v) => mix({ l: v / 100 }), show: (v) => `${v}%`, track: `linear-gradient(90deg,#000,${hex(m.h, m.s, 0.5)},#fff)` },
    );
  }
  return out;
}
