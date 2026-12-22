import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Painted contact shadows between the pieces of a character: under the chin,
 * inside a collar, beneath a hat brim or a coat's skirts, where a pack sits
 * on the back. The whole figure is dropped into a coarse grid of "is there
 * surface here"; a vertex is then darkened by how much surface it finds a
 * little way out along its normal. The result is multiplied into the vertex
 * colours that `paintShading` made, so it exports with the mesh. This one
 * darkens float colours in place, as the game build wants them.
 */
export function shadeOcclusion(geometries: BufferGeometry[], K: number, amount = 1): void {
  const shade = occlusion(geometries, K, amount);
  if (!shade) return;
  for (const g of geometries) {
    const col = g.getAttribute('color') as BufferAttribute | undefined;
    if (!col) continue;
    const c = col.array as Float32Array;
    shade(g, (i, r, gr, b) => {
      c[i] *= r;
      c[i + 1] *= gr;
      c[i + 2] *= b;
    });
    col.needsUpdate = true;
  }
}

/**
 * The same shadows over colours that are kept apart from the mesh: `base` holds the painted
 * shading of each geometry as it was made, and the geometry's own colours, bytes (a quarter of
 * the size, and no visible difference), are written afresh from it. So a character can be shaded
 * again when one piece of it changes, without the others being built again. Returns the
 * geometries whose colours changed. `less` is the part of the shadows a geometry takes, for one that has others of its own.
 */
export function shadeFrom(geometries: BufferGeometry[], base: (g: BufferGeometry) => Float32Array | undefined, K: number, amount = 1, less?: (g: BufferGeometry) => number): BufferGeometry[] {
  const shade = occlusion(geometries, K, amount, less);
  const changed: BufferGeometry[] = [];
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(Math.fround(v) * 255)));
  for (const g of geometries) {
    const from = base(g);
    const col = g.getAttribute('color') as BufferAttribute | undefined;
    if (!from || !col) continue;
    const out = col.array as Uint8Array;
    let differs = false;
    const put = (i: number, v: number) => {
      if (out[i] !== v) {
        out[i] = v;
        differs = true;
      }
    };
    if (shade)
      shade(g, (i, r, gr, b) => {
        put(i, byte(from[i] * r));
        put(i + 1, byte(from[i + 1] * gr));
        put(i + 2, byte(from[i + 2] * b));
      });
    else for (let i = 0; i < from.length; i++) put(i, byte(from[i]));
    if (differs) {
      col.needsUpdate = true;
      changed.push(g);
    }
  }
  return changed;
}

/** For each vertex of a geometry, what its red, green and blue are to be multiplied by. */
type Shade = (g: BufferGeometry, each: (i: number, r: number, g: number, b: number) => void) => void;

function occlusion(geometries: BufferGeometry[], K: number, amount: number, less?: (g: BufferGeometry) => number): Shade | null {
  if (amount <= 0) return null;
  const V = 0.011 * K;
  const all = field(geometries, V);
  if (!all) return null;
  // (a mesh that paints its own takes the shadows of the others alone: a nose is not a hat over the lip under it)
  // (and only what is near it is put in a grid again)
  const own = geometries.filter((g) => g.userData.ownShade);
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const g of own) {
    const p = g.getAttribute('position').array as ArrayLike<number>;
    for (let i = 0; i < p.length; i += 3)
      for (let a = 0; a < 3; a++) {
        box[a] = Math.min(box[a], p[i + a] - 9 * V);
        box[a + 3] = Math.max(box[a + 3], p[i + a] + 9 * V);
      }
  }
  const others = own.length ? field(geometries.filter((g) => !g.userData.ownShade), V, box) : null;
  return (g, each) => {
    const at = g.userData.ownShade ? others : all;
    // (skin has its hollows painted deep already: with all of this over them, the crook under a jaw is a bruise)
    const most = g.userData.bareSkin ? 0.42 : 0.62, part = less ? less(g) : 1;
    const p = g.getAttribute('position').array as ArrayLike<number>;
    const n = g.getAttribute('normal').array as ArrayLike<number>;
    for (let i = 0; i < p.length; i += 3) {
      if (!at) {
        each(i, 1, 1, 1);
        continue;
      }
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const a = n[i], b = n[i + 1], d = n[i + 2];
      // near, middle and far: something touching, something close by, something looming
      const near = at(x + a * 2.6 * V, y + b * 2.6 * V, z + d * 2.6 * V);
      const mid = at(x + a * 4.5 * V, y + b * 4.5 * V, z + d * 4.5 * V);
      const far = at(x + a * 7.5 * V, y + b * 7.5 * V, z + d * 7.5 * V);
      let o = (1.5 * near + 1.3 * mid + 1.0 * far - 0.06) * amount;
      o = (o < 0 ? 0 : o > most ? most : o) * part;
      each(i, 1 - o * 1.04, 1 - o * 1.08, 1 - o * 0.96);
    }
  };
}

/** How much surface there is about a place (0..1): the figure in a coarse grid of cells `V` across, softened. */
function field(geometries: BufferGeometry[], V: number, within?: number[]): ((x: number, y: number, z: number) => number) | null {
  const inside = (p: ArrayLike<number>, i: number) => !within || (p[i] > within[0] && p[i] < within[3] && p[i + 1] > within[1] && p[i + 1] < within[4] && p[i + 2] > within[2] && p[i + 2] < within[5]);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const g of geometries) {
    const p = g.getAttribute('position').array as ArrayLike<number>;
    for (let i = 0; i < p.length; i += 3) {
      if (!inside(p, i)) continue;
      for (let a = 0; a < 3; a++) {
        if (p[i + a] < lo[a]) lo[a] = p[i + a];
        if (p[i + a] > hi[a]) hi[a] = p[i + a];
      }
    }
  }
  if (!isFinite(lo[0])) return null;
  const PAD = 8;
  const nx = Math.ceil((hi[0] - lo[0]) / V) + 2 * PAD;
  const ny = Math.ceil((hi[1] - lo[1]) / V) + 2 * PAD;
  const nz = Math.ceil((hi[2] - lo[2]) / V) + 2 * PAD;
  if (nx * ny * nz > 12e6) return null; // something is far out of place: skip rather than stall
  const ox = lo[0] - PAD * V, oy = lo[1] - PAD * V, oz = lo[2] - PAD * V;
  let occ = new Uint8Array(nx * ny * nz);
  // a figure fills little of its box: each row of cells along x knows between which columns it holds anything
  const rows = ny * nz;
  const hit = new Uint8Array(rows);
  const mark = (x: number, y: number, z: number) => {
    // (never under nought: cut off is rounded down)
    const row = (((y - oy) / V) | 0) + ny * (((z - oz) / V) | 0);
    occ[(((x - ox) / V) | 0) + nx * row] = 255;
    hit[row] = 1;
  };
  for (const g of geometries) {
    const p = g.getAttribute('position').array as ArrayLike<number>;
    const ix = g.index!.array as ArrayLike<number>;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      if (!inside(p, a) || !inside(p, b) || !inside(p, c)) continue;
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
  let first = new Int16Array(rows).fill(nx), last = new Int16Array(rows).fill(-1);
  for (let r = 0; r < rows; r++) {
    if (!hit[r]) continue;
    first[r] = occ.indexOf(255, r * nx) - r * nx;
    last[r] = occ.lastIndexOf(255, r * nx + nx - 1) - r * nx;
  }
  // soften: two box blurs along each axis, over the stretches that hold something; each spreads them by a cell
  let tmp = new Uint8Array(occ.length);
  const blur = (step: number) => {
    const a = new Int16Array(rows).fill(nx), b = new Int16Array(rows).fill(-1);
    const by = step === 1 ? 0 : step === nx ? 1 : ny;
    for (let r = 0; r < rows; r++) {
      if (!by) {
        if (last[r] >= 0) {
          a[r] = first[r] - 1;
          b[r] = last[r] + 1;
        }
        continue;
      }
      for (let q = r - by; q <= r + by; q += by) {
        if (q < 0 || q >= rows || last[q] < 0) continue;
        if (first[q] < a[r]) a[r] = first[q];
        if (last[q] > b[r]) b[r] = last[q];
      }
    }
    for (let r = 0; r < rows; r++) for (let i = r * nx + a[r], e = r * nx + b[r]; i <= e; i++) tmp[i] = (occ[i - step] + 2 * occ[i] + occ[i + step]) >> 2;
    first = a;
    last = b;
    [occ, tmp] = [tmp, occ];
  };
  for (let pass = 0; pass < 2; pass++) {
    blur(1);
    blur(nx);
    blur(nx * ny);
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
  return at;
}
