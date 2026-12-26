/**
 * What the faceted look makes of somebody: how many triangles in each piece, how long their edges are, and how long the
 * build takes, beside the default look. `npx tsx scripts/dev/facets.ts [config.json | preset]`.
 */
import '../../src/node';
import { readFileSync } from 'node:fs';
import { Flexoid, PRESETS } from '../../src';

const arg = process.argv[2] ?? 'Knight', config = arg.endsWith('.json') ? JSON.parse(readFileSync(arg, 'utf8')) : PRESETS[arg];
for (const style of ['inked', 'faceted'] as const) {
  const t0 = performance.now(), f = new Flexoid({ ...config, style }), took = performance.now() - t0, rows: string[] = [];
  let tris = 0, verts = 0;
  for (const [key, m] of (f as any).meshes) {
    const ix = m.geometry.index, p = m.geometry.getAttribute('position').array, L: number[] = [];
    tris += ix.count / 3, verts += p.length / 3;
    for (let t = 0; t < ix.count; t += 3) for (let k = 0; k < 3; k++) { const a = ix.array[t + k] * 3, b = ix.array[t + ((k + 1) % 3)] * 3; L.push(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]) * 100); }
    L.sort((a, b) => a - b);
    rows.push(`  ${key.padEnd(16)} ${String(ix.count / 3).padStart(6)} triangles, edges ${[0.1, 0.5, 0.9].map((q) => L[Math.floor(L.length * q)].toFixed(1)).join(' / ')} cm`);
  }
  console.log(`${style}: ${tris} triangles, ${verts} corners, built in ${took.toFixed(0)} ms`);
  if (style === 'faceted') console.log(rows.join('\n'));
  f.dispose();
}
