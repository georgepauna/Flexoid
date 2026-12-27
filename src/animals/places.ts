import { Vector3 } from 'three';
import type { PatchPlace, PatchSite } from '../patch';
import type { Animal } from './Animal';
import type { AnimalShape } from './body';

/** How thick a person's trunk is, half through: a wound is as large on an animal as it is on a person beside its own. */
const TRUNK = 0.15;

/** How large a wound is on it, against one on a person of 1.75 m. */
export const woundSize = (shapes: AnimalShape[]): number => Math.max(0.02, ...shapes.filter((s) => s.name === 'body').map((s) => s.r)) / TRUNK;

/**
 * Where an animal may have a wound or a bandage: the places a person has, by the same names, as far as it has such a part.
 * `upperArm` and `forearm` are of its foreleg, `thigh` and `shin` of its hind leg. Blood runs down it as it stands on its feet.
 */
export function animalPlaces(animal: Animal, shapes: AnimalShape[]): PatchPlace[] {
  const { skel } = animal.inside, K = animal.scale, { roles } = skel, size = woundSize(shapes), out: PatchPlace[] = [], num = (n: string) => skel.index[n];
  const at = (b: number): Vector3 => skel.at[b].clone().multiplyScalar(K), under = (all: string[]) => all.filter((n) => n in skel.index).map(num), far = 3 * TRUNK * size;
  const trunk = [0, ...under([...roles.front, ...roles.back])], neck = under(roles.neck), head = num(roles.head), bone = new Set(trunk);
  // (what hangs on the trunk and is of no part, a shoulder blade or a rib, has its skin as well, and so has the root of a leg)
  skel.names.forEach((n, i) => { if (bone.has(skel.parent[i]) && !neck.includes(i) && i !== head && !roles.tail.includes(n)) bone.add(i); });
  // (a wound is in the hide under a horn or a slab that may break off, not in that)
  for (const n of [...(animal.species.breaks?.hurt ?? []), ...(animal.species.breaks?.badly ?? [])]) bone.delete(num(n));
  for (const l of skel.legs) bone.add(num(l.bones[0]));
  const side = [...bone].sort((a, b) => a - b), last = roles.back.length ? num(roles.back[roles.back.length - 1]) : 0, first = roles.front.length ? num(roles.front[roles.front.length - 1]) : 0, back = at(last).sub(at(first)), level = back.lengthSq() > 0 ? back : new Vector3(0, 0, -1);
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    const put = (where: PatchSite, mid: Vector3, down: Vector3, look: number[], on: number[], round?: Vector3) =>
      out.push({ where, side: s, mid: mid.toArray(), down: down.toArray(), out: [look[0] * g, look[1], look[2]], ...(round ? { round: round.toArray() } : {}), on, reach: far });
    const low = (much: number) => new Vector3(0, -much * size, 0), along = (k: number) => at(first).addScaledVector(level, k);
    if (roles.eye && head !== undefined) {
      const eye = at(num((g > 0 ? 'Left' : 'Right') + roles.eye)), joint = at(head), on = [head, ...under([roles.jaw ?? '', 'Left' + roles.eye, 'Right' + roles.eye, 'Left' + roles.lid, 'Right' + roles.lid])], inner = (k: number) => { const p = eye.clone().lerp(joint, k); p.x *= 0.5; return p; };
      put('head', inner(0.35), new Vector3(0, -0.1, 0.2).multiplyScalar(size), [0.35, 1, 0.1], on, eye.clone().add(at(num((g > 0 ? 'Right' : 'Left') + roles.eye))).multiplyScalar(0.5).sub(joint));
      put('cheek', inner(0.6), low(0.2), [1, -0.1, 0.1], on);
    }
    if (neck.length) {
      const a = at(neck[0]), b = head !== undefined ? at(head) : at(neck[neck.length - 1]), way = b.clone().sub(a);
      put('neck', a.addScaledVector(way, 0.5), low(0.25), [1, 0.15, 0], [...neck, ...(neck.length < 3 ? side : [])], way.negate());
    }
    // (under the neck, between its forelegs)
    put('chest', along(-0.05), low(0.3), [0.45, -0.1, 1], [...side, ...neck.slice(0, 1)], level);
    put('side', along(0.5), low(0.4), [1, 0, 0], side, level);
    put('belly', along(0.55), new Vector3(-0.3 * g * size, -0.3 * size, 0), [0.75, -0.75, 0], side, level);
    put('back', along(0.42), new Vector3(0.35 * g * size, -0.2 * size, 0), [0.5, 1, 0], side, level);
    const fore = skel.legs.find((l) => l.kind === 'fore' && l.side === g), hind = skel.legs.find((l) => l.kind === 'hind' && l.side === g);
    for (const l of [fore, hind]) {
      if (!l) continue;
      const joints = [...l.bones, l.toe].map(num), way = (i: number) => at(joints[i + 1]).sub(at(joints[i])), on = [...joints, ...under(l.blade ? [l.blade] : [])], mid = (i: number, k: number) => at(joints[i]).addScaledVector(way(i), k);
      if (l === fore) put('shoulder', mid(0, 0.1), low(0.3), [1, 0, 0.1], [...on, ...side]), put('upperArm', mid(0, 0.65), way(0), [1, 0, 0.2], on), joints.length > 2 && put('forearm', mid(1, 0.4), way(1), [1, 0, 0.3], on);
      else put('thigh', mid(0, 0.45), way(0), [1, 0, 0.1], [...on, ...side]), joints.length > 2 && put('shin', mid(1, 0.4), way(1), [1, 0, 0.2], on);
    }
  }
  return out;
}
