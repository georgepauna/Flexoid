// `node:fs` as a bundled test gets it (scripts/test.ts): the same, and what it read is written down, for the next run to see
// whether it still says the same. What is not here is not to be had: a test that needs more is one of ALWAYS there.
import * as fs from 'node:fs';

/** How to ask the same again: the runner does. */
export const ASK: Record<string, (path: string, o?: unknown) => unknown> = {
  readFileSync: (p, o) => fs.readFileSync(p, o as 'utf8'),
  readdirSync: (p, o) => fs.readdirSync(p, o as { recursive: true }),
  existsSync: (p) => fs.existsSync(p),
  size: (p) => fs.statSync(p).size,
};
const read = ((globalThis as { __read?: Set<string> }).__read ??= new Set());
const asked = (how: string) => (path: string | URL, o?: unknown): unknown => { read.add(JSON.stringify([how, path instanceof URL ? path.href : path, o])); return ASK[how](path as string, o); };
export const readFileSync = asked('readFileSync'), readdirSync = asked('readdirSync'), existsSync = asked('existsSync');
export const statSync = (path: string) => ({ get size() { return asked('size')(path); } });
