import '../../src/node';
// The arms alone of presets, as a first-person view has them (`GameOptions.only`): meshes, triangles, texture and bytes.
//   npx tsx scripts/dev/arms.ts [Preset,…] [lod]
import { Flexoid, FlexoidConfig, packGame, PRESETS } from '../../src';
const [names = Object.keys(PRESETS).slice(0, 12).join(), lods = '0,1'] = process.argv.slice(2);
for (const name of names.split(','))
  for (const lod of lods.split(',').map(Number) as (0 | 1 | 2)[]) {
    const t = performance.now(), d = Flexoid.gameData(PRESETS[name] as FlexoidConfig, { lod, only: 'arms' }), ms = performance.now() - t;
    console.log(`${name.padEnd(14)} level ${lod}: ${d.stats.triangles} triangles, ${d.opaque.position.length / 3} vertices, ${1 + (d.glass ? 1 : 0)} mesh, ${d.side} px, ${(packGame(d).length / 1024).toFixed(0)} KB, ${ms.toFixed(0)} ms`);
  }
