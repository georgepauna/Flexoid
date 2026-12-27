import '../../src/node';
import { Vector3 } from 'three';
import { Animal } from '../../src/animals';
import { AnimalFigure, animalData } from '../../src/animals/figure';
import { packGame, unpackGame } from '../../src/game/pack';
for (const s of process.argv.slice(2)) {
  const a = new Animal({ species: s, detail: 0.5 }), d = animalData(a), bytes = packGame(d as never), t0 = performance.now(), back = unpackGame(bytes) as never as typeof d, t1 = performance.now(), f = new AnimalFigure(back), t2 = performance.now();
  console.log(s, (bytes.length / 1e6).toFixed(2), 'MB read', (t1 - t0).toFixed(1), 'made', (t2 - t1).toFixed(2), 'height', d.height.toFixed(2), 'reach', d.reach.toFixed(2), 'holds:', d.clips.filter((c) => c.holds).map((c) => c.name).join(' '), '| into:', d.clips.filter((c) => c.into).map((c) => c.name + '>' + c.into).join(' '));
  let worst = 0;
  const v = new Vector3(), w = new Vector3();
  for (const n of ['Walk', 'Attack', 'Eat'].filter((x) => a.clipNames.includes(x))) {
    a.play(n, { fade: 0.2 }); f.play(n, { fade: 0.2 });
    for (let i = 0; i < 40; i++) {
      a.update(0.04); const m = f.update(0.04);
      for (const x of m) console.log('  ', x.clip, x.kind, x.at.toFixed(3));
      a.object.updateMatrixWorld(true); f.object.updateMatrixWorld(true);
      f.bones.forEach((b, j) => { worst = Math.max(worst, v.setFromMatrixPosition(b.matrixWorld).distanceTo(w.setFromMatrixPosition(a.skeleton.bones[j].matrixWorld))); });
    }
  }
  const look = (x: number, y: number, z: number) => { f.play('Idle', { fade: 0 }); f.watched = new Vector3(x, y, z); for (let i = 0; i < 60; i++) f.update(0.03); const e = f.eye(), q = (f as any).turned(d.look.head, new (f.bones[0].quaternion.constructor as any)()), g = new Vector3(0, 0, 1).applyQuaternion(q); return `${(Math.atan2(g.x, g.z) * 57.3).toFixed(0)}/${(Math.asin(g.y) * 57.3).toFixed(0)}`; };
  console.log('  apart', worst.toExponential(1), 'eye', f.eye().toArray().map((x) => x.toFixed(2)).join(' '), 'left', look(5, 1, 1), 'right down', look(-3, 0, 3), 'up', look(0, 5, 5), 'behind', look(0, 1, -5));
  f.watched = null; for (let i = 0; i < 200; i++) f.update(0.03);
  a.play('Idle', { fade: 0 }); a.action; f.play('Idle', { fade: 0 }); a.update(0.5); f.update(0.5); a.object.updateMatrixWorld(true); f.object.updateMatrixWorld(true);
  worst = 0; f.bones.forEach((b, j) => { worst = Math.max(worst, v.setFromMatrixPosition(b.matrixWorld).distanceTo(w.setFromMatrixPosition(a.skeleton.bones[j].matrixWorld))); });
  console.log('  after looking', worst.toExponential(1));
}
