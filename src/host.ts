/**
 * What JavaScript and the browser give that is no arithmetic and no plain data: a clock, dice, something done later,
 * an object that notes what it is asked. Everything the library takes of that kind it takes from here, so that a
 * version of the library that runs without JavaScript has one file to write for itself (`native/stand/host.ts`).
 */

/** A seed nobody chose. */
export const anySeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** Milliseconds on a clock that only goes forward. */
export const now = (): number => performance.now();

/** Something that will be there later. */
export type Later<T> = Promise<T>;
export const later = <T>(how: (done: (v: T) => void, failed: (e: Error) => void) => void): Later<T> => new Promise<T>(how);
export const atOnce = <T>(v: T): Later<T> => Promise.resolve(v);

/** Run when whoever is calling is done, before anything else. */
export const soon = (f: () => void): void => queueMicrotask(f);
/** Run once what is waiting has had its turn: a frame drawn, a click seen to. */
export const nextTurn = (f: () => void): void => void setTimeout(f, 0);

/** Say that something went wrong where nobody is waiting to hear it. */
export const complain = (e: Error): void => console.error(e);

/** Text as UTF-8, and back. */
export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
export const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** The object, telling `note` of every name it is asked for and what the answer was; `'*'` and an answer that is like no other, where all its names are asked for. */
export function noting<T extends object>(o: T, note: (name: string, answer: unknown) => void): T {
  return new Proxy(o, {
    get: (of, k) => {
      const v = of[k as keyof T];
      if (typeof k === 'string') note(k, v);
      return v;
    },
    has: (of, k) => {
      if (typeof k === 'string') note(k, of[k as keyof T]);
      return k in of;
    },
    ownKeys: (of) => {
      note('*', NaN);
      return Reflect.ownKeys(of);
    },
  });
}
