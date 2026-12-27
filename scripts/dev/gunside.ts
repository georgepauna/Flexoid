import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, Pointer, type ClipName } from '../../src';
const D = Math.PI / 180, on = process.argv[2] === 'on';
for (const n of ['AimGun', 'AimCrossbow'] as ClipName[]) if (!on) delete (CLIP_INFO as any)[n].squares;
for (const n of ['AimGun', 'AimCrossbow'] as ClipName[]) for (const g of ['StrafeLeft', 'PaceLeft', 'RunLeft', 'PaceBackLeft', 'PaceAheadLeft', 'PaceRight', 'RunRight'] as ClipName[]) {
  const f = new Flexoid({}, { faceResolution: 64 }), out: string[] = [];
  for (const aimed of [false, true]) {
    const p = new Pointer(f); if (aimed) p.on = true;
    f.stop(), f.play(g, { fade: 0 }), f.gesture(n, { fade: 0 });
    let w = 0;
    for (let i = 0; i < 120; i++) { f.update(1 / 60), p.update(1 / 60), f.object.updateMatrixWorld(true); const v = new Vector3(0, 0, 1).transformDirection(f.grips.R.matrixWorld), a = Math.atan2(v.x, v.z) / D; if (i > 40 && Math.abs(a) > Math.abs(w)) w = a; }
    out.push(`${aimed ? 'aimed' : 'free'} ${w.toFixed(0)}`);
  }
  console.log(on ? 'squares' : 'as before', n, g, out.join('  '), (f.getClip(n).userData as any).squares);
}
process.exit(0);
