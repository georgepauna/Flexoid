// `vitest` as a bundled test gets it (scripts/test.ts): the same, but of a file's tests only those that this process is given;
// and what a test asked for that was cut out of the program is written down, for it to be asked again where that is there.
import type * as Vitest from 'vitest';

/** What the runner says and is told: `at` which tests are for this program (null: all but those of `not`), `of` these the `nth` of so many. */
export interface Share { nth: number; of: number; at: string[] | null; not: string[]; seen: string[]; mine: number; said: Record<string, 'passed' | 'failed' | 'cut'>; whole: boolean }
// (handed over by the file that runs the program: brought from here it would be another vitest, that knows nothing of the run)
const g = globalThis as unknown as { __vitest: typeof Vitest; __share: Share; __cut?: string }, share = g.__share, all = g.__vitest.it, path: string[] = [];
export const { afterAll, afterEach, expect, vi } = g.__vitest;
/** What is done ahead of the tests: where it cannot be, for want of what was cut out, all of the file is asked again. */
const ahead = (when: 'beforeAll' | 'beforeEach') => (fn: () => unknown, ms?: number): void => g.__vitest[when](async () => {
  g.__cut = undefined;
  try { await fn(); } catch (e) { if (!g.__cut) throw e; }
  if (g.__cut) share.whole = true;
}, ms);
export const beforeAll = ahead('beforeAll'), beforeEach = ahead('beforeEach');

/** A group of tests that cannot even be listed without what was cut out has all of the file asked again. */
export function describe(name: string, fn: () => void): void {
  g.__vitest.describe(name, () => {
    path.push(name);
    try { fn(); } catch (e) { if (!g.__cut) throw e; share.whole = true; } finally { path.pop(); }
  });
}
const at = share.at && new Set(share.at), not = new Set(share.not);
const mine = (key: string): boolean => (share.seen.push(key), (at ? at.has(key) : !not.has(key)) && share.mine++ % share.of === share.nth);
const kept = (key: string, fn: (...a: never[]) => unknown) => async (...a: unknown[]): Promise<void> => {
  if (share.whole) return;
  g.__cut = undefined, share.said[key] = 'failed';
  try { await fn(...(a as never[])); } catch (e) { if (!g.__cut) throw e; }
  // (also where the test itself took the error for the one it waited for)
  share.said[key] = g.__cut ? 'cut' : 'passed';
};
type Fn = (...a: never[]) => unknown;
/** (options may stand ahead of the test, or its time behind it) */
type Test = (name: string, ...rest: [fn: Fn, ms?: number] | [options: Vitest.TestOptions, fn: Fn]) => void;
/** A test by its groups, its name and, where others of the file are called the same, its number. */
const keyOf = (name: string): string => { const key = [...path, name].join(' > '), n = times.get(key) ?? 0; times.set(key, n + 1); return n ? `${key} #${n + 1}` : key; };
const times = new Map<string, number>();
const given = (key: string, [a, b]: Parameters<Test> extends [string, ...infer R] ? R : never): [Vitest.TestOptions, never] =>
  typeof a === 'function' ? [b === undefined ? {} : { timeout: b as number }, kept(key, a) as never] : [a, kept(key, b as Fn) as never];
export const it = Object.assign(((name, ...rest) => { const key = keyOf(name); if (mine(key)) all(name, ...given(key, rest)); }) as Test, {
  each: <T>(rows: readonly T[]): Test => (name, ...rest) =>
    rows.forEach((row) => { const key = keyOf(name); if (mine(key)) all.each([row])(name, ...given(key, rest)); }),
});
