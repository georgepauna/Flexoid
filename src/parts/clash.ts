import { PartDef, SlotId } from './types';

/** Two kinds of part that cannot be worn together. A side is a slot and, optionally, a tag a part of it must carry. */
export interface Clash {
  a: [SlotId, string?];
  b: [SlotId, string?];
  /** The side that comes off when both are asked for. */
  drop: 'a' | 'b';
  why: string;
}

/** What the catalogue cannot wear at once, found by looking: everything else is built to go together. */
export const CLASHES: Clash[] = [
  { a: ['hat', 'closed'], b: ['mask', 'rigid'], drop: 'b', why: 'a closed helmet leaves no room for a rigid mask' },
  { a: ['hat', 'sealed'], b: ['beard', 'long'], drop: 'b', why: 'a long beard hangs out through a sealed helmet' },
  { a: ['mask', 'eyes'], b: ['glasses'], drop: 'b', why: 'the mask has eye pieces of its own' },
  { a: ['mask', 'wrap'], b: ['beard', 'jaw'], drop: 'b', why: 'a beard pokes through cloth wrapped round the jaw' },
  { a: ['mask', 'drape'], b: ['beard', 'wide'], drop: 'b', why: 'a beard on the cheeks pokes out at the sides of a veil' },
  { a: ['shoulders'], b: ['harness', 'shoulder'], drop: 'b', why: 'both sit on the same shoulder' },
];

const on = (worn: Partial<Record<SlotId, PartDef | undefined>>, [slot, tag]: [SlotId, string?]) => {
  const p = worn[slot];
  return !!p && (!tag || !!p.tags?.includes(tag));
};

/** The clashes in a set of worn parts, each with the slot that should come off. */
export function findClashes(worn: Partial<Record<SlotId, PartDef | undefined>>): { clash: Clash; drop: SlotId; keep: SlotId }[] {
  const out: { clash: Clash; drop: SlotId; keep: SlotId }[] = [];
  const left = { ...worn };
  for (const clash of CLASHES) {
    if (!on(left, clash.a) || !on(left, clash.b)) continue;
    const drop = clash[clash.drop][0];
    out.push({ clash, drop, keep: clash[clash.drop === 'a' ? 'b' : 'a'][0] });
    delete left[drop];
  }
  return out;
}
