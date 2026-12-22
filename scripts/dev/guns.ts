import '../../src/node';
// What the guns and what goes with them cost: triangles as made, in a pack for the hands of who plays (level 0) and in one for everybody else's (`whole`).
//   npx tsx scripts/dev/guns.ts [id,…]
import { GUN_IDS, packProps, PropId, propPackData } from '../../src';
const ids = (process.argv[2]?.split(',') ?? [...GUN_IDS, 'fraggrenade', 'smokegrenade', 'flashgrenade', 'breachcharge']) as PropId[];
const near = propPackData(ids, { lod: 0, atlas: 1024, sharp: false });
for (const id of ids) {
  const parts = near.game.things!.filter((t) => t.id === id || t.id.startsWith(id + '/')).map((t) => `${t.id.slice(id.length + 1) || 'body'} ${t.arrays.index.length / 3}`);
  console.log(`${id.padEnd(13)} near: ${near.game.things!.filter((t) => t.id === id || t.id.startsWith(id + '/')).reduce((n, t) => n + t.arrays.index.length / 3, 0)} triangles in ${parts.length} meshes (${parts.join(', ')})`);
}
console.log(`the pack: ${(packProps(near).length / 1024).toFixed(0)} KB, ${near.game.side} px`);
for (const lod of [1, 2, 3] as const) {
  const far = propPackData(ids.map((id) => ({ id, whole: true })), { lod });
  console.log(`whole at level ${lod}: ${far.game.things!.map((t) => `${t.id} ${t.arrays.index.length / 3}`).join(', ')}; ${(packProps(far).length / 1024).toFixed(0)} KB, ${far.game.side} px`);
}
