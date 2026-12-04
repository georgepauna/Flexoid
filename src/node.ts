/**
 * Node support for exportGLB: three's GLTFExporter expects the browser's
 * FileReader, and a canvas to encode textures with. Import this module once
 * before exporting.
 */
import { deflateSync } from 'node:zlib';

const g = globalThis as any;
if (typeof g.FileReader === 'undefined') {
  g.FileReader = class {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    onload: (() => void) | null = null;
    readAsArrayBuffer(blob: Blob): void {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onload?.();
        this.onloadend?.();
      });
    }
    readAsDataURL(blob: Blob): void {
      blob.arrayBuffer().then((buf) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;
        this.onload?.();
        this.onloadend?.();
      });
    }
  };
}

// ---- just enough canvas for GLTFExporter to write DataTextures as PNG ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
/** RGBA8 pixels → PNG (RGB when fully opaque). */
export function encodePNG(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
  let opaque = true;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) { opaque = false; break; }
  const bpp = opaque ? 3 : 4;
  const raw = new Uint8Array((width * bpp + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      raw[o++] = rgba[i];
      raw[o++] = rgba[i + 1];
      raw[o++] = rgba[i + 2];
      if (!opaque) raw[o++] = rgba[i + 3];
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = opaque ? 2 : 6;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { png.set(p, at); at += p.length; }
  return png;
}

if (typeof g.ImageData === 'undefined') {
  g.ImageData = class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  };
}
if (typeof g.OffscreenCanvas === 'undefined' && typeof g.document === 'undefined') {
  g.OffscreenCanvas = class {
    private pixels: { data: Uint8ClampedArray; width: number; height: number } | null = null;
    constructor(public width: number, public height: number) {}
    getContext(): unknown {
      const self = this;
      return {
        translate() {},
        scale() {},
        putImageData(img: { data: Uint8ClampedArray; width: number; height: number }) {
          self.pixels = img;
        },
        drawImage() {
          throw new Error('flexoid/node: only DataTexture images can be exported');
        },
      };
    }
    async convertToBlob(o: { type?: string } = {}): Promise<Blob> {
      const p = this.pixels;
      if (!p) throw new Error('flexoid/node: empty canvas');
      return new Blob([encodePNG(p.data, p.width, p.height) as BlobPart], { type: o.type ?? 'image/png' });
    }
  };
}
export {};
