import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

export type Data = ArrayBufferView | string | readonly number[];
/** The letter by which `native/port.py` reads an array back. */
const kindOf = (d: ArrayBufferView): string => (d instanceof Float32Array ? 'f' : d instanceof Float64Array ? 'd' : d instanceof Uint16Array ? 'H' : d instanceof Uint32Array ? 'I' : d instanceof Int32Array ? 'i' : 'B');
/** The first 12 hex digits of the SHA-256 of all of it, one after the other. With FLEX_DUMP the numbers themselves go into that folder, by the hash. */
export const hash = (...all: Data[]): string => {
  const h = createHash('sha256');
  for (const d of all) {
    if (typeof d === 'string') h.update(d);
    else {
      const a = ArrayBuffer.isView(d) ? d : Float64Array.from(d);
      h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
  }
  const hex = h.digest('hex').slice(0, 12), dump = process.env.FLEX_DUMP;
  if (dump) all.forEach((d, i) => { const a = typeof d === 'string' ? d : ArrayBuffer.isView(d) ? d : Float64Array.from(d); writeFileSync(`${dump}/${hex}.${i}.${typeof a === 'string' ? 's' : kindOf(a)}.bin`, typeof a === 'string' ? a : new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); });
  return hex;
};
