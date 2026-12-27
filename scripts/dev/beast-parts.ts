import '../../src/node';
import '../../src/animals/species';
import { Animal } from '../../src/animals/Animal';
for (const sp of process.argv.slice(2)) {
  const a = new Animal({ species: sp, detail: 0.5 } as never);
  for (const m of a.meshes) if (m.userData.inkValleys === false) { const g = a.sinks.get(m)!.grids, h = new Map<string, number>(); for (let i = 0; i < g.length; i += 3) h.set(g[i + 1] + 'x' + g[i + 2], (h.get(g[i + 1] + 'x' + g[i + 2]) ?? 0) + 1); console.log(sp, m.name, [...h].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n}·${k}`).join(' ')); }
}
