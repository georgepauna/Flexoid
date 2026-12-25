import { createHash } from 'node:crypto';

export type Data = ArrayBufferView | string | readonly number[];
/** The first 12 hex digits of the SHA-256 of all of it, one after the other. */
export const hash = (...all: Data[]): string => {
  const h = createHash('sha256');
  for (const d of all) {
    if (typeof d === 'string') h.update(d);
    else {
      const a = ArrayBuffer.isView(d) ? d : Float64Array.from(d);
      h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
  }
  return h.digest('hex').slice(0, 12);
};
