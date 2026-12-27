import '../../src/node';
import { Animal } from '../../src/animals';
for (const c of [{ species: 'sheep' }, { species: 'boar' }, { species: 'rabbit' }] as any[]) for (const detail of [1, 0.5, 0.35, 0.2]) {
  try { const t = performance.now(), a: any = new Animal({ ...c, detail }), ms = performance.now() - t; const out: string[] = []; let sum = 0;
    a.object.traverse((o: any) => { if (o.isSkinnedMesh) { const n = o.geometry.index.count / 3; sum += n; out.push(`${o.name} ${n} ${o.material.map ? o.material.map.image?.width ?? '?' : '-'} ${o.material.transparent ? 'glass' : ''}`); } });
    console.log(c.species, detail, Math.round(ms) + ' ms', sum, 'bones', a.skeleton.bones.length, '|', out.join(' | '), '|', Object.keys(a.anchors).join()); } catch (e: any) { console.log(c.species, e.message.slice(0, 300)); }
}
