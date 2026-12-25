// src/host.ts where there is no JavaScript: no clock and no dice of its own (the game that runs it has those), and what
// is to be done later waits until the game gives it its turn.
let seed = 1, clock = 0;
/** From here on `anySeed` gives other seeds. */
export const shake = (n: number): void => { seed = (Math.abs(Math.floor(n)) % 2147483646) + 1; };
export const anySeed = (): number => (seed = (seed * 48271) % 2147483647);
/** What time it is, for `now`. */
export const setClock = (ms: number): void => { clock = ms; };
export const now = (): number => clock;

export class Later<T> {
  done = false;
  value: T | undefined = undefined;
  error: Error | null = null;
}
export function later<T>(how: (done: (v: T) => void, failed: (e: Error) => void) => void): Later<T> {
  const l = new Later<T>();
  how((v) => { l.value = v; l.done = true; }, (e) => { l.error = e; l.done = true; });
  return l;
}
export function atOnce<T>(v: T): Later<T> {
  const l = new Later<T>();
  l.value = v;
  l.done = true;
  return l;
}

let first: (() => void)[] = [], then: (() => void)[] = [];
export const soon = (f: () => void): void => { first.push(f); };
export const nextTurn = (f: () => void): void => { then.push(f); };
/** Do what has been put off: once a frame. */
export function turn(): void {
  const due = then;
  then = [];
  for (const f of due) f();
  while (first.length) { const now = first; first = []; for (const f of now) f(); }
}

/** What went wrong where nobody was waiting to hear it, for the game to look at. */
export const complaints: Error[] = [];
export const complain = (e: Error): void => { complaints.push(e); };

export function bytesOf(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) < 0xe000) c = 0x10000 + ((c - 0xd800) << 10) + (text.charCodeAt(++i) - 0xdc00);
    else if (c >= 0xd800 && c < 0xe000) c = 0xfffd;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}
export function textOf(b: Uint8Array): string {
  const out: string[] = [];
  for (let i = 0; i < b.length; ) {
    const c = b[i++];
    if (c < 0x80) out.push(String.fromCharCode(c));
    else if (c < 0xe0) out.push(String.fromCharCode(((c & 31) << 6) | (b[i++] & 63)));
    else if (c < 0xf0) { const d = b[i++] & 63, e = b[i++] & 63; out.push(String.fromCharCode(((c & 15) << 12) | (d << 6) | e)); }
    else {
      const d = b[i++] & 63, e = b[i++] & 63, f = b[i++] & 63, n = (((c & 7) << 18) | (d << 12) | (e << 6) | f) - 0x10000;
      out.push(String.fromCharCode(0xd800 + (n >> 10)), String.fromCharCode(0xdc00 + (n & 1023)));
    }
  }
  return out.join('');
}

/** (the library asks through `Ctx.wears`, which notes by itself: only code from outside, which is JavaScript, lists `Ctx.worn`) */
export const noting = <T extends object>(o: T, _note: (name: string, answer: unknown) => void): T => o;
