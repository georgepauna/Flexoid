import '../../src/node';
import '../../src/animals/species';
import { Animal } from '../../src/animals/Animal';
const a = new Animal({ species: process.argv[2], detail: 0.5 } as never);
console.log(Object.keys(a.bones).join(' '));
