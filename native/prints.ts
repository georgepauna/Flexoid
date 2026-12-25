// The fingerprints made by the C++ (scripts/dev/prints.ts has what is in them): how many jobs an area has, and the lines of one.
// With it goes all that a game is given (flexoid.ts), so that both are held to Node by one build.
import { AREAS } from '../scripts/dev/prints';

export * from './flexoid';

const kept = new Map<string, (() => string[])[]>();
const jobs = (area: string): (() => string[])[] => {
  let all = kept.get(area);
  if (!all) kept.set(area, (all = AREAS[area]()));
  return all;
};
export const count = (area: string): number => jobs(area).length;
export const lines = (area: string, i: number): string => jobs(area)[i]().join('\n');
