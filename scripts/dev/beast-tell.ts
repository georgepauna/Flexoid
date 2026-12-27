import '../../src/node';
import '../../src/animals/species';
import { animalLevels } from '../../src/animals/game';
(globalThis as any).TELL = 1;
for (const l of animalLevels({ species: process.argv[2] } as never, [1, 2, 3]).levels) console.log(l.lod, l.triangles, ((globalThis as any).TOLD ?? []).splice(0).join(' '));
