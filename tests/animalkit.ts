import { expect, it } from 'vitest';
import type { MeshStandardMaterial, SkinnedMesh } from 'three';
import '../src/node';
import { Animal, AnimalGroup, type AnimalConfig, getSpecies, listSpecies } from '../src/animals';
import { look } from '../scripts/dev/animal-faults';
import { hash } from '../scripts/dev/hash';

/** All that is seen of an animal at rest, mesh by mesh. */
function seen(a: Animal): Record<string, unknown> {
  const of: Record<string, unknown> = {};
  a.object.traverse((o) => {
    const { isSkinnedMesh, name, geometry, material } = o as SkinnedMesh, { color, map } = (material ?? {}) as MeshStandardMaterial;
    if (isSkinnedMesh) of[name] = { ...Object.fromEntries(Object.entries(geometry.attributes).map(([k, v]) => [k, hash(v.array as Float32Array)])), tint: color.getHexString(), map: map && hash((map.image as { data: Uint8Array }).data) };
  });
  return of;
}

/** Two tests for every animal of these groups. That it is the same changed as made so. And all its breeds built, all it wears put on, all its clips gone through, a file written. Coarse: what is looked for shows at any detail. */
export function eachOf(...groups: AnimalGroup[]): void {
  each(listSpecies().filter((s) => groups.includes(s.group)).map((s) => s.id));
}
export function each(ids: string[]): void {
  it.each(ids)('%s is the same changed as made so', (id) => {
    const { breeds, patterns, colors } = getSpecies(id), was: AnimalConfig = { species: id, breed: Object.keys(breeds)[1], detail: 0.2 }, a = new Animal(was);
    // (another one after it: what is kept of the last one built is not this one's)
    const change = { seed: 7, pattern: patterns?.at(-1), colors: { [Object.keys(colors)[0]]: '#4a8f6c' } }, made = seen(new Animal({ ...was, ...change }));
    expect(seen(a.set(change))).toEqual(made);
  });
  it.each(ids)('%s is sound', async (id) => {
    const faults: string[] = [];
    await look(id, { detail: 0.4, moments: 30, points: 200 }, (bad, s) => void (bad && faults.push(s)));
    expect(faults).toEqual([]);
  });
}
