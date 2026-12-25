// scripts/dev/hash.ts where there is no node:crypto: SHA-256 written out (FIPS 180-4).
import { bytesOf } from './host';

export type Data = ArrayBufferView | string | readonly number[];
const K = new Int32Array(64), START = new Int32Array(8);
{
  // the first 32 bits of what comes after the point in the cube roots and the square roots of the first primes
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) prime = false;
    if (!prime) continue;
    const c = Math.cbrt(p), q = Math.sqrt(p);
    K[n] = ((c - Math.floor(c)) * 4294967296) | 0;
    if (n < 8) START[n] = ((q - Math.floor(q)) * 4294967296) | 0;
    n++;
  }
}

class Sha {
  private readonly h = START.slice();
  private readonly w = new Int32Array(64);
  private readonly block = new Uint8Array(64);
  private filled = 0;
  private length = 0;
  update(b: Uint8Array): void {
    this.length += b.length;
    let i = 0;
    while (i < b.length) {
      const n = Math.min(64 - this.filled, b.length - i);
      for (let k = 0; k < n; k++) this.block[this.filled + k] = b[i + k];
      this.filled += n;
      i += n;
      if (this.filled === 64) { this.turn(); this.filled = 0; }
    }
  }
  private turn(): void {
    const w = this.w, b = this.block, h = this.h;
    for (let i = 0; i < 16; i++) w[i] = (b[i * 4] << 24) | (b[i * 4 + 1] << 16) | (b[i * 4 + 2] << 8) | b[i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3), s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h[0], c = h[1], d = h[2], e = h[3], f = h[4], g = h[5], j = h[6], k = h[7];
    for (let i = 0; i < 64; i++) {
      const s1 = ((f >>> 6) | (f << 26)) ^ ((f >>> 11) | (f << 21)) ^ ((f >>> 25) | (f << 7)), t1 = (k + s1 + ((f & g) ^ (~f & j)) + K[i] + w[i]) | 0;
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), t2 = (s0 + ((a & c) ^ (a & d) ^ (c & d))) | 0;
      k = j, j = g, g = f, f = (e + t1) | 0, e = d, d = c, c = a, a = (t1 + t2) | 0;
    }
    h[0] += a, h[1] += c, h[2] += d, h[3] += e, h[4] += f, h[5] += g, h[6] += j, h[7] += k;
  }
  hex(): string {
    const bits = this.length * 8, end = new Uint8Array((this.filled < 56 ? 64 : 128) - this.filled);
    end[0] = 128;
    for (let i = 0; i < 7; i++) end[end.length - 1 - i] = Math.floor(bits / 256 ** i) % 256;
    this.update(end);
    let out = '';
    for (const x of this.h) out += (x >>> 0).toString(16).padStart(8, '0');
    return out;
  }
}
export function hash(...all: Data[]): string {
  const s = new Sha();
  for (const d of all) {
    if (typeof d === 'string') s.update(bytesOf(d));
    else {
      const a = ArrayBuffer.isView(d) ? d : Float64Array.from(d);
      s.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
  }
  return s.hex().slice(0, 12);
}
