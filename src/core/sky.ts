import { BufferAttribute, BufferGeometry } from 'three';

/**
 * How much of the light from all round is kept from each vertex about a head by the head itself, its hair and what is
 * worn: under a jaw, beside a nose, in an ear, between locks. The head is put into a grid of 3.5 mm cells and rays are
 * sent through it; 0 (nothing in the way) to 1 is an attribute (`shade`) that skin and hair in a realistic style take
 * off the light of the scene's environment (`flesh.ts`), which no shadow map does. `lo` and `hi` are the corners of the
 * place that counts, in the geometries' own lengths; what is `sheer` (hair) lets some of it through.
 */
export function skyShade(all: BufferGeometry[], lit: BufferGeometry[], lo: [number, number, number], hi: [number, number, number], K: number, sheer: ReadonlySet<BufferGeometry> = new Set()): void {
  const V = 0.0035 * K, nx = Math.ceil((hi[0] - lo[0]) / V), ny = Math.ceil((hi[1] - lo[1]) / V), nz = Math.ceil((hi[2] - lo[2]) / V), grid = new Uint8Array(nx * ny * nz);
  const within = (x: number, y: number, z: number) => x > lo[0] && y > lo[1] && z > lo[2] && x < hi[0] && y < hi[1] && z < hi[2];
  // (hair first: a cell that something solid is in as well is solid)
  for (const g of [...all].sort((a, b) => +sheer.has(b) - +sheer.has(a))) {
    const is = sheer.has(g) ? 2 : 1;
    const p = g.getAttribute('position').array, ix = g.index!.array;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      if (!within(p[a], p[a + 1], p[a + 2]) || !within(p[b], p[b + 1], p[b + 2]) || !within(p[c], p[c + 1], p[c + 2])) continue;
      // (a single hair keeps no light off)
      const ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], az = p[b + 2] - p[a + 2], bx = p[c] - p[a], by = p[c + 1] - p[a + 1], bz = p[c + 2] - p[a + 2];
      if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 0.0005 * K * Math.max(Math.hypot(ax, ay, az), Math.hypot(bx, by, bz))) continue;
      // every triangle, a point to a cell
      const e1 = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), e2 = Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]), n = Math.max(1, Math.ceil(Math.max(e1, e2) / V));
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n, v = j / n, w = 1 - u - v;
          grid[(Math.floor((p[a] * w + p[b] * u + p[c] * v - lo[0]) / V) * ny + Math.floor((p[a + 1] * w + p[b + 1] * u + p[c + 1] * v - lo[1]) / V)) * nz + Math.floor((p[a + 2] * w + p[b + 2] * u + p[c + 2] * v - lo[2]) / V)] = is;
        }
    }
  }
  // even directions over a ball; those behind a surface are left out, and the rest count by how square they come to it
  const RAYS = 72, D = Array.from({ length: RAYS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
  for (const g of lit) {
    const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, out = new Uint8Array(p.length / 3);
    for (let i = 0; i < out.length; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], c = n[i * 3 + 2];
      if (!within(x, y, z)) continue;
      let sum = 0, met = 0;
      for (const [dx, dy, dz] of D) {
        const cos = dx * a + dy * b + dz * c;
        if (cos < 0.08) continue;
        // (the sky is brighter than the floor)
        const w = cos * (0.75 + 0.35 * dy);
        sum += w;
        // (clear of the cells its own surface lies in)
        const from = (1.3 + 0.9 / Math.max(0.35, cos)) * V;
        let qx = (x + a * 1.1 * V + dx * from - lo[0]) / V, qy = (y + b * 1.1 * V + dy * from - lo[1]) / V, qz = (z + c * 1.1 * V + dz * from - lo[2]) / V;
        for (let s = 0; s < 34; s++) {
          if (qx < 0 || qy < 0 || qz < 0 || qx >= nx || qy >= ny || qz >= nz) break;
          const is = grid[((qx | 0) * ny + (qy | 0)) * nz + (qz | 0)];
          if (is) {
            // (what is a hand's breadth off keeps less from it than what touches)
            met += w * (1 - (0.45 * s) / 34) * (is > 1 ? 0.6 : 1);
            break;
          }
          (qx += dx), (qy += dy), (qz += dz);
        }
      }
      out[i] = Math.round(255 * Math.min(1, met / Math.max(1e-6, sum)));
    }
    g.setAttribute('shade', new BufferAttribute(out, 1, true));
  }
}
