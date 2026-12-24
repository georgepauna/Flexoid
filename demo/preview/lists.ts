// The people and the clips in the order they are listed, the steps through them, and the blocks that choose among plain values.
import { ClipName, CLIP_GROUPS, CLIP_INFO, ClipGroup, Flexoid, PRESET_GROUPS, PRESETS, WorldId } from '../../src';
import type { Actor } from './actor';
import type { Block, Option } from './ui';

export const PRESET_LIST: { name: string; world: WorldId; label: string }[] = PRESET_GROUPS.flatMap((g) => g.names.map((name) => ({ name, world: g.world, label: g.label })));
export const CLIP_LIST: ClipName[] = CLIP_GROUPS.flatMap((g) => Flexoid.animations.filter((n) => CLIP_INFO[n].group === g));

const wrap = (i: number, n: number) => ((i % n) + n) % n;

export function setPreset(actor: Actor, name: string): void {
  actor.setConfig(PRESETS[name], name);
}
export function stepPreset(actor: Actor, d: number): void {
  const i = PRESET_LIST.findIndex((p) => p.name === actor.preset);
  setPreset(actor, PRESET_LIST[i < 0 ? 0 : wrap(i + d, PRESET_LIST.length)].name);
}
export function setClip(actor: Actor, name: ClipName): void {
  actor.gesture(null);
  actor.play(name);
}
export function stepClip(actor: Actor, d: number): void {
  setClip(actor, CLIP_LIST[wrap(CLIP_LIST.indexOf(actor.chosen) + d, CLIP_LIST.length)]);
}

/** The ready-made people as pictures, world by world; `among`: only these. */
export function people(current: string | null, pick: (name: string) => void, among?: Set<string>): Option[] {
  const out: Option[] = [];
  for (const g of PRESET_GROUPS) {
    const names = g.names.filter((n) => !among || among.has(n));
    if (names.length) out.push({ label: g.label, head: true }, ...names.map((name) => ({ label: name, pic: `people:${name}`, current: name === current, pick: () => pick(name) })));
  }
  return out;
}
export const clipOption = (c: ClipName, current: boolean, pick: () => void): Option => ({ label: CLIP_INFO[c].label, pic: `clip:${c}`, current, pick });
/** Clips as pictures, under a heading for each group they are of. */
export function clips(list: readonly ClipName[], current: ClipName | null, pick: (c: ClipName) => void): Option[] {
  const out: Option[] = [];
  for (const g of CLIP_GROUPS) {
    const of = list.filter((c) => CLIP_INFO[c].group === g);
    if (of.length) out.push({ label: g, head: true }, ...of.map((c) => clipOption(c, c === current, () => pick(c))));
  }
  return out;
}
export const ofGroup = (g: ClipGroup): ClipName[] => CLIP_LIST.filter((c) => CLIP_INFO[c].group === g);

export function presetItem(actor: Actor, label: string): Block {
  return { kind: 'pick', label, value: actor.preset ?? 'Their own', step: (d) => stepPreset(actor, d), list: () => people(actor.preset, (n) => setPreset(actor, n)) };
}
/** A row that goes through a list of plain values. */
export function choice<T>(label: string, options: readonly T[], current: T, set: (v: T) => void, show: (v: T) => string = String): Block {
  const i = options.indexOf(current);
  return { kind: 'pick', label, value: show(i < 0 ? current : options[i]), step: (d) => set(options[wrap(i + d, options.length)]), list: () => options.map((o) => ({ label: show(o), current: o === current, pick: () => set(o) })) };
}
/** The same few values, all in sight. */
export function chips<T>(label: string | undefined, options: readonly T[], current: T, set: (v: T) => void, show: (v: T) => string = String, about?: (v: T) => string | undefined, line = false): Block {
  return { kind: 'chips', label, line, options: options.map((o) => ({ label: show(o), note: about?.(o), current: o === current, pick: () => set(o) })) };
}
/** 'lightBrown' as it is read: 'Light brown'. */
export const capital = (s: string): string => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ [A-Z]/g, (c) => c.toLowerCase());
