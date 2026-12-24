import { expect, it } from 'vitest';
import '../src/node';
import { AnimalGroup, listSpecies } from '../src/animals';
import { look } from '../scripts/dev/animal-faults';

/** One test for every animal of these groups: all its breeds built, all it wears put on, all its clips gone through, a file written. Coarse: what is looked for shows at any detail. */
export function eachOf(...groups: AnimalGroup[]): void {
  it.each(listSpecies().filter((s) => groups.includes(s.group)).map((s) => s.id))('%s is sound', async (id) => {
    const faults: string[] = [];
    await look(id, { detail: 0.4, moments: 30, points: 200 }, (bad, s) => void (bad && faults.push(s)));
    expect(faults).toEqual([]);
  });
}
