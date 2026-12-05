import { MeshBuilder } from '../core/builder';
import { Rig } from '../core/rig';
import { CarryId, ClipCarry, Kept, mirrorCarry, mirrorKept } from '../carry';
import { Ctx, listParts, SLOTS } from '../parts/types';
import '../parts/all';

const usual = new WeakMap<Rig, Map<string, Kept | null>>();

/**
 * Where a thing of a kind is usually carried at a place, on a body in plain clothes: where the first part that
 * keeps one there (or its mirror image, for the other side) would put it. A clip baked for a character whose
 * outfit has no such point sends the hand there.
 */
export function usualCarry(rig: Rig, id: CarryId, holds: string): Kept | null {
  let made = usual.get(rig);
  if (!made) usual.set(rig, (made = new Map()));
  const key = id + ' ' + holds;
  if (made.has(key)) return made.get(key)!;
  let found: Kept | null = null;
  for (const from of new Set([id, mirrorCarry(id)])) {
    if (found) break;
    for (const slot of SLOTS) {
      const def = listParts(slot).find((p) => p.keeps?.[from] === holds);
      if (!def) continue;
      const c = new Ctx(rig);
      c.b = new MeshBuilder();
      c.begin(def, 0);
      def.build(c);
      const k = c.kept.find((q) => q.id === from);
      if (k) found = from === id ? k : mirrorKept(k);
      break;
    }
  }
  made.set(key, found);
  return found;
}

/** The place a clip takes its thing from on one body: the first of its places the outfit has with a thing of its kind, else where one is usually carried. */
export function clipCarry(use: ClipCarry, rig: Rig, kept: Kept[]): { kept: Kept; given: boolean } | null {
  for (const id of use.points) {
    const k = kept.find((q) => q.id === id && use.holds.includes(q.holds));
    if (k) return { kept: k, given: true };
  }
  for (const id of use.points) for (const holds of use.holds) {
    const k = usualCarry(rig, id, holds);
    if (k) return { kept: k, given: false };
  }
  return null;
}
