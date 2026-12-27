import '../../src/node';
import { Animal } from '../../src/animals';
import { listSpecies } from '../../src/animals/types';
import { animalData } from '../../src/animals/figure';
import { Vector3, Line3 } from 'three';
const only = process.argv.slice(2);
for (const s of listSpecies()) {
  if (only.length && !only.includes(s.id)) continue;
  const a = new Animal({ species: s.id, detail: 0.5 }), d = animalData(a, ['Idle']), b = d.body, p = a.meshes[0].geometry.getAttribute('position'), v = new Vector3(), c = new Vector3();
  let inside = 0, far = 0;
  const lines = b.shapes.map((x) => new Line3(new Vector3(...x.from), new Vector3(...x.to)));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const off = Math.min(...lines.map((l, k) => l.closestPointToPoint(v, true, c).distanceTo(v) - b.shapes[k].r)); if (off < d.height * 0.03) inside++; far = Math.max(far, off / d.height); }
  const run = b.gaits.find((g) => g.clip === 'Run') ?? b.gaits.at(-1), names = [...new Set(b.shapes.map((x) => x.name))].map((n) => n + b.shapes.filter((x) => x.name === n).length).join(' ');
  console.log(`${s.id.padEnd(12)} h ${d.height.toFixed(2)} l ${b.length.toFixed(2)} w ${b.width.toFixed(2)} bar ${b.bar.toFixed(2)} ${run ? `${run.clip} ${run.speed.toFixed(1)} r ${run.circle.toFixed(1)}` : '-'} | in ${((100 * inside) / p.count).toFixed(0)}% far ${far.toFixed(2)} | body r ${b.shapes.filter((x) => x.name === 'body').map((x) => (x.r / d.height).toFixed(2)).join()} | ${names}`);
}
