// A fingerprint of what every animal builds, to show that a change leaves them all as they were:
//   npx tsx scripts/dev/animal-digest.ts dog,cat > after.txt   on both sides, then diff. Without names: all of them.
// Every breed as the tests build it (every mesh, its weights, its coat's picture, its joints and places), the first one in
// everything it can wear and once in full detail. --full: every breed in full detail. The time goes to stderr.
import '../../src/node';
import { createHash, Hash } from 'node:crypto';
import { DataTexture, MeshStandardMaterial, SkinnedMesh } from 'three';
import { Animal, AnimalConfig, getSpecies, listSpecies, wearFor } from '../../src/animals';

const bytes = (h: Hash, a: ArrayLike<number> & ArrayBufferView) => h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
function digest(config: AnimalConfig): string {
  const a = new Animal(config), h = createHash('sha1'), { skin, solver } = a.inside;
  let tris = 0;
  a.object.traverse((o) => {
    h.update(`${o.name} ${o.position.toArray()} ${o.quaternion.toArray()}`);
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    for (const [name, attr] of Object.entries(m.geometry.attributes).sort(([a], [b]) => (a < b ? -1 : 1))) bytes(h.update(name), attr.array as Float32Array);
    bytes(h, m.geometry.index!.array as Uint32Array);
    const mat = m.material as MeshStandardMaterial, map = mat.map as DataTexture | null;
    h.update(mat.color.getHexString());
    if (map?.name === 'coat') bytes(h, map.image.data as Uint8Array);
    tris += m.geometry.index!.count / 3;
  });
  // (the flesh's own mesh: what form each vertex is of, and what is dug there, are in no attribute)
  for (const k of [skin.pos, skin.nor, skin.idx, skin.si, skin.sw, skin.form, skin.dug]) bytes(h, k);
  h.update(JSON.stringify([solver.tailThick, solver.L, a.scale, a.leg]));
  a.dispose();
  return `${h.digest('hex').slice(0, 16)} ${tris} tris`;
}

const args = process.argv.slice(2), names = args.find((a) => !a.startsWith('--')), ids = names ? names.split(',') : listSpecies().map((s) => s.id);
for (const id of ids) {
  const t0 = performance.now(), breeds = Object.keys(getSpecies(id).breeds);
  for (const breed of breeds) console.log(`${id} ${breed} ${digest({ species: id, breed, detail: 0.4 })}`);
  for (const breed of args.includes('--full') ? breeds : breeds.slice(0, 1)) console.log(`${id} ${breed} full ${digest({ species: id, breed, detail: 1 })}`);
  // (in outfits, a thing to a slot, as `animal-faults.ts` puts them on)
  const all = wearFor(id), slots = [...new Set(all.map((w) => w.slot))].map((s) => all.filter((w) => w.slot === s));
  for (let i = 0; i < Math.max(0, ...slots.map((l) => l.length)); i++) {
    const wear = Object.fromEntries(slots.flatMap((l) => (l[i] ? [[l[i].slot, l[i].id]] : [])));
    console.log(`${id} ${breeds[0]} in ${Object.values(wear).join('+')} ${digest({ species: id, breed: breeds[0], detail: 0.3, wear })}`);
  }
  console.error(`${id} ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
