import '../../src/node';
// The barrel of a gun held on its target (`Aimer`) over the gaits: how far it is off with nothing done, how far with the aimer, and what the waist could not follow, in degrees.
//   npx tsx scripts/dev/aim.ts [gait,…]
import { Vector3 } from 'three';
import { Aimer, ClipName, Flexoid, makeProp } from '../../src';
const f = new Flexoid({ parts: { top: 'longsleeve', bottom: 'cargo' } }, { game: { lod: 3 } }), gun = makeProp('carbine'), aim = new Aimer(f), D = Math.PI / 180;
f.hold(gun, 'R', { fingers: false });
const off = (yaw: number, pitch: number) => { f.object.updateMatrixWorld(true); const w = new Vector3(0, 0, 1).transformDirection(gun.matrixWorld), t = new Vector3(Math.sin(yaw * D) * Math.cos(pitch * D), Math.sin(pitch * D), Math.cos(yaw * D) * Math.cos(pitch * D)); return Math.acos(Math.min(1, w.dot(t))) / D; };
for (const gait of (process.argv[2]?.split(',') ?? ['Idle', 'Crouch', 'Walk', 'Run', 'Sneak', 'WalkBack', 'StrafeLeft', 'StrafeRight', 'AimGun']) as ClipName[]) {
  const row: string[] = [];
  for (const [yaw, pitch, lean] of [[0, 0, 0], [0, 25, 0], [0, 40, 0], [0, -50, 0], [40, 0, 0], [60, 0, 0], [-10, 0, 0], [-20, 0, 0], [0, 0, 20], [0, 0, -20]]) {
    f.play(gait, { fade: 0 });
    if (gait !== 'AimGun') f.gesture('AimGun', { fade: 0 });
    else f.gesture(null, { fade: 0 });
    let raw = 0, after = 0, short = 0;
    for (let i = 0; i < 40; i++) {
      f.update(1 / 30);
      aim.release(), (raw = Math.max(raw, off(0, 0)));
      Object.assign(aim, { yaw, pitch, lean }), aim.update();
      after = Math.max(after, off(yaw, pitch)), (short = Math.max(short, aim.short));
    }
    if (!row.length) row.push(`left alone ${raw.toFixed(1)}`);
    row.push(`${yaw}/${pitch}${lean ? '/' + lean : ''}: ${after.toFixed(1)}${short > 0.05 ? ` (short ${short.toFixed(1)})` : ''}`);
  }
  console.log(gait.padEnd(12), row.join('  '));
}
