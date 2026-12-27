import '../../src/node';
import { Animal } from '../../src/animals';
import { clipData, packGame } from '../../src/game/pack';
for (const s of process.argv.slice(2)) {
  const a = new Animal({ species: s, detail: 0.5 }), t = performance.now();
  const c = a.clipNames.map((n) => clipData(a.getClip(n)));
  const ms = performance.now() - t;
  console.log(s, a.clipNames.length, 'clips', Object.keys(a.bones).length, 'bones', ms.toFixed(0), 'ms', (packGame(c as never).length / 1e6).toFixed(2), 'MB', 'neck', a.inside.skel.roles.neck.length, 'eye', a.inside.skel.roles.eye, 'head', a.inside.skel.roles.head, 'anchors', Object.keys(a.anchors).join(' '));
}
