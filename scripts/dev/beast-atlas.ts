import '../../src/node';
import { listSpecies } from '../../src/animals';
import { animalLevels } from '../../src/animals/game';
let bad = 0; const all = listSpecies(), [k, n] = process.argv.slice(2).map(Number);
for (let i = k; i < all.length; i += n) for (const [breed] of Object.entries(all[i].breeds).filter((_, j) => j % 3 === 0)) for (const lod of [0, 1]) try { animalLevels({ species: all[i].id, breed, detail: 0.5 }, [lod], 256); } catch (e) { bad++; console.log(all[i].id, breed, lod, (e as Error).message); }
console.log('done', k, bad);
