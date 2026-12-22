// What a clip asks of a body that has weight: how fast its weight falls and is pushed up, whether it flies as a thrown
// thing does while no foot is down, whether it is over its feet where it stands still, and how fast its joints turn.
//   npx tsx scripts/dev/body.ts              every clip, one line each, and under each what it asks that a body cannot do
//   npx tsx scripts/dev/body.ts Run Jump     only these, with a table over time
import '../../src/node';
import { CLIP_INFO, ClipName, Flexoid } from '../../src';
import { clipMotion, GRAVITY, weightFaults } from '../../src';

const only = process.argv.slice(2) as ClipName[];
const f = new Flexoid({ style: { motion: Number(process.env.STYLE ?? 0.7) } }, { faceResolution: 64 }); // STYLE=0: as the clips move in that style (`style.ts`)
if (process.env.WORK) for (const name of only) f.workAt(name, JSON.parse(process.env.WORK)); // WORK='{"height":0.4}': the clips named done at that (`Flexoid.workAt`)
const pad = (v: number, n = 6, d = 1) => v.toFixed(d).padStart(n);
console.log('clip                 fall/g  push/g  side/g  air s  air/g  off cm  at     turn °/s  bone');
for (const name of only.length ? only : Flexoid.animations) {
  if (name === 'TPose') continue;
  const m = clipMotion(f, name);
  const w = m.worst;
  console.log(`${name.padEnd(20)} ${pad(w.fall / GRAVITY, 6, 2)}  ${pad(w.push / GRAVITY, 6, 2)}  ${pad(w.side / GRAVITY, 6, 2)}  ${pad(w.air, 5, 2)}  ${w.air ? pad(w.airFall / GRAVITY, 5, 2) : '    -'}  ${m.stands ? pad(w.off * 100, 6, 0) : '     -'}  ${m.stands ? pad(w.offAt, 5, 2) : '    -'}  ${pad(w.turn, 8, 0)}  ${w.turnBone} ${w.turnAt.toFixed(2)}`);
  for (const fault of weightFaults(f, name)) console.log(`   ! ${fault}`);
  if (only.length) {
    console.log('     t   com y   vy     ay/g   ax/g  L  R  off cm');
    m.frames.forEach((fr, i) => {
      if (i % 2 === 0) console.log(`  ${pad(fr.t, 5, 2)} ${pad(fr.com.y, 6, 3)} ${pad(fr.v.y, 6, 2)} ${pad(fr.a.y / GRAVITY, 6, 2)} ${pad(Math.hypot(fr.a.x, fr.a.z) / GRAVITY, 6, 2)}  ${fr.down[0] ? '_' : '^'}  ${fr.down[1] ? '_' : '^'}  ${pad(fr.off * 100, 5, 0)}`);
    });
  }
}
