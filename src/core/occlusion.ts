import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Painted contact shadows between the pieces of a character: under the chin,
 * inside a collar, beneath a hat brim or a coat's skirts, where a pack sits
 * on the back. The whole figure is dropped into a coarse grid of "is there
 * surface here"; a vertex is then darkened by how much surface it finds a
 * little way out along its normal. The result is multiplied into the vertex
 * colours that `paintShading` made, so it exports with the mesh.
 */
export function shadeOcclusion(geometries: BufferGeometry[], K: number, amount = 1): void {
  if (amount <= 0) return;
  const V = 0.011 * K;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const g of geometries) {
    const p = g.getAttribute('position').array as ArrayLike<number>;
    for (let i = 0; i < p.length; i += 3)
      for (let a = 0; a < 3; a++) {
        if (p[i + a] < lo[a]) lo[a] = p[i + a];
        if (p[i + a] > hi[a]) hi[a] = p[i + a];
      }
  }
  if (!isFinite(lo[0])) return;
  const PAD = 8;
  const nx = Math.ceil((hi[0] - lo[0]) / V) + 2 * PAD;
  const ny = Math.ceil((hi[1] - lo[1]) / V) + 2 * PAD;
  const nz = Math.ceil((hi[2] - lo[2]) / V) + 2 * PAD;
  if (nx * ny * nz > 12e6) return; // something is far out of place: skip rather than stall
  const ox = lo[0] - PAD * V, oy = lo[1] - PAD * V, oz = lo[2] - PAD * V;
  const occ = new Uint8Array(nx * ny * nz);
  const mark = (x: number, y: number, z: number) => {
    const ix = Math.floor((x - ox) / V), iy = Math.floor((y - oy) / V), iz = Math.floor((z - oz) / V);
    occ[ix + nx * (iy + ny * iz)] = 255;
  };
  for (const g of geometries) {
    const p = g.getAttribute('position').array as ArrayLike<number>;
    const ix = g.index!.array as ArrayLike<number>;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const ax = p[a], ay = p[a + 1], az = p[a + 2];
      const ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az;
      const wx = p[c] - ax, wy = p[c + 1] - ay, wz = p[c + 2] - az;
      const m = Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz), Math.abs(wx), Math.abs(wy), Math.abs(wz));
      const n = Math.min(24, Math.ceil(m / (V * 0.8)));
      if (n <= 1) {
        mark(ax, ay, az);
        continue;
      }
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const s = i / n, r = j / n;
          mark(ax + ux * s + wx * r, ay + uy * s + wy * r, az + uz * s + wz * r);
        }
    }
  }
  // soften: two box blurs along each axis
  const tmp = new Uint8Array(occ.length);
  const blur = (src: Uint8Array, dst: Uint8Array, step: number) => {
    const end = src.length - step;
    for (let i = step; i < end; i++) dst[i] = (src[i - step] + 2 * src[i] + src[i + step]) >> 2;
  };
  for (let pass = 0; pass < 2; pass++) {
    blur(occ, tmp, 1);
    blur(tmp, occ, nx);
    blur(occ, tmp, nx * ny);
    occ.set(tmp);
  }
  const at = (x: number, y: number, z: number): number => {
    const fx = (x - ox) / V - 0.5, fy = (y - oy) / V - 0.5, fz = (z - oz) / V - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx - 1 || iy >= ny - 1 || iz >= nz - 1) return 0;
    const tx = fx - ix, ty = fy - iy, tz = fz - iz;
    const i = ix + nx * (iy + ny * iz);
    const sy = nx, sz = nx * ny;
    const a = occ[i] + (occ[i + 1] - occ[i]) * tx;
    const b = occ[i + sy] + (occ[i + sy + 1] - occ[i + sy]) * tx;
    const c = occ[i + sz] + (occ[i + sz + 1] - occ[i + sz]) * tx;
    const d = occ[i + sz + sy] + (occ[i + sz + sy + 1] - occ[i + sz + sy]) * tx;
    const e = a + (b - a) * ty;
    const f = c + (d - c) * ty;
    return (e + (f - e) * tz) / 255;
  };
  for (const g of geometries) {
    const col = g.getAttribute('color') as BufferAttribute | undefined;
    if (!col) continue;
    const p = g.getAttribute('position').array as ArrayLike<number>;
    const n = g.getAttribute('normal').array as ArrayLike<number>;
    const c = col.array as Float32Array;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const a = n[i], b = n[i + 1], d = n[i + 2];
      // near, middle and far: something touching, something close by, something looming
      const near = at(x + a * 2.6 * V, y + b * 2.6 * V, z + d * 2.6 * V);
      const mid = at(x + a * 4.5 * V, y + b * 4.5 * V, z + d * 4.5 * V);
      const far = at(x + a * 7.5 * V, y + b * 7.5 * V, z + d * 7.5 * V);
      let o = (1.5 * near + 1.3 * mid + 1.0 * far - 0.06) * amount;
      o = o < 0 ? 0 : o > 0.62 ? 0.62 : o;
      c[i] *= 1 - o * 1.04;
      c[i + 1] *= 1 - o * 1.08;
      c[i + 2] *= 1 - o * 0.96;
    }
    col.needsUpdate = true;
  }
}

/** Store the painted vertex colours as bytes: a quarter of the size, and no visible difference. */
export function packColors(geometries: BufferGeometry[]): void {
  for (const g of geometries) {
    const col = g.getAttribute('color') as BufferAttribute | undefined;
    if (!col || !(col.array instanceof Float32Array)) continue;
    const src = col.array;
    const out = new Uint8Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(src[i] * 255)));
    g.setAttribute('color', new BufferAttribute(out, 3, true));
  }
}
