// The presets and the clips in the order they are flicked through, and the menu rows and steps that choose among them.
import { ClipName, CLIP_GROUPS, CLIP_INFO, CONDITIONS, Flexoid, PRESET_GROUPS, PRESETS, randomConfig, Theme } from '../../src';
import type { Actor } from './actor';
import type { Chip, Item, Option } from './ui';

export const PRESET_LIST: { name: string; theme: Theme; world: string }[] = PRESET_GROUPS.flatMap((g) => g.names.map((name) => ({ name, theme: g.theme, world: g.label })));
export const CLIP_LIST: ClipName[] = CLIP_GROUPS.flatMap((g) => Flexoid.animations.filter((n) => CLIP_INFO[n].group === g));

/** Chips with a heading before each group, and which chip is which entry. */
function grouped<T>(list: T[], group: (t: T) => string, label: (t: T) => string, img: boolean): { chips: Chip[]; at: number[] } {
  const chips: Chip[] = [], at: number[] = [];
  let last = '';
  for (const t of list) {
    if (group(t) !== last) chips.push({ label: (last = group(t)), head: true });
    at.push(chips.length);
    chips.push({ label: label(t), img: img ? '' : undefined });
  }
  return { chips, at };
}
export const presetChips = () => grouped(PRESET_LIST, (p) => p.world, (p) => p.name, true);
export const clipChips = () => grouped(CLIP_LIST, (c) => CLIP_INFO[c].group, (c) => CLIP_INFO[c].label, false);

const wrap = (i: number, n: number) => ((i % n) + n) % n;

export function setPreset(actor: Actor, name: string): void {
  actor.setConfig(PRESETS[name], name);
}
export function stepPreset(actor: Actor, d: number): void {
  const i = PRESET_LIST.findIndex((p) => p.name === actor.preset);
  setPreset(actor, PRESET_LIST[i < 0 ? 0 : wrap(i + d, PRESET_LIST.length)].name);
}
/** To the first preset of the next world, or of the one before. */
export function stepWorld(actor: Actor, d: number): void {
  const i = Math.max(0, PRESET_LIST.findIndex((p) => p.name === actor.preset));
  const g = PRESET_GROUPS.findIndex((x) => x.theme === PRESET_LIST[i].theme);
  setPreset(actor, PRESET_GROUPS[wrap(g + d, PRESET_GROUPS.length)].names[0]);
}
export function stepClip(actor: Actor, d: number): void {
  actor.gesture(null);
  actor.play(CLIP_LIST[wrap(CLIP_LIST.indexOf(actor.chosen) + d, CLIP_LIST.length)]);
}
let seed = Math.floor(Math.random() * 1e6);
export function randomise(actor: Actor, theme?: Theme | null): void {
  actor.setConfig(randomConfig(++seed, { theme }));
}
export function stepWear(actor: Actor, d = 1): void {
  actor.change((f) => f.setCondition(CONDITIONS[wrap(CONDITIONS.indexOf(f.getCondition()) + d, CONDITIONS.length)]), true);
}

export function presetItem(actor: Actor, label = 'Preset'): Item {
  return {
    kind: 'pick',
    label,
    value: actor.preset ?? 'custom',
    step: (d) => stepPreset(actor, d),
    list: () => {
      const out: Option[] = [];
      for (const g of PRESET_GROUPS) {
        out.push({ label: g.label, head: true });
        for (const name of g.names) out.push({ label: name, current: name === actor.preset, pick: () => setPreset(actor, name) });
      }
      return out;
    },
  };
}
export function clipItem(actor: Actor, label = 'Clip', only?: (c: ClipName) => boolean): Item {
  const list = only ? CLIP_LIST.filter(only) : CLIP_LIST;
  return {
    kind: 'pick',
    label,
    value: CLIP_INFO[actor.chosen].label,
    step: (d) => (actor.gesture(null), actor.play(list[wrap(list.indexOf(actor.chosen) + d, list.length)])),
    list: () => {
      const out: Option[] = [];
      for (const g of CLIP_GROUPS) {
        out.push({ label: g, head: true });
        for (const c of list) if (CLIP_INFO[c].group === g) out.push({ label: CLIP_INFO[c].label, current: c === actor.chosen, pick: () => (actor.gesture(null), actor.play(c)) });
      }
      return out;
    },
  };
}
/** A row that goes through a list of plain values. */
export function choice<T>(label: string, options: readonly T[], current: T, set: (v: T) => void, show: (v: T) => string = String, swatch?: (v: T) => string): Item {
  const i = options.indexOf(current);
  return {
    kind: 'pick',
    label,
    value: i < 0 ? show(current) : show(options[i]),
    swatch: swatch?.(current),
    step: (d) => set(options[wrap(i + d, options.length)]),
    list: () => options.map((o) => ({ label: show(o), current: o === current, swatch: swatch?.(o), pick: () => set(o) })),
  };
}
