import '../../src/node';
import { animalLevels } from '../../src/animals/game';
import { Animal } from '../../src/animals';
new Animal({ species: 'goat' });
for (const species of process.argv.slice(2)) { let t = performance.now(); const { levels } = animalLevels({ species }); const ms = performance.now() - t; console.log(species, Math.round(ms) + ' ms for three', levels.map((l) => `${l.lod}: ${l.triangles} tri ${l.opaque.position.length / 3} v, skin ${(l as any).skin ?? ''}`).join(' | ')); }
