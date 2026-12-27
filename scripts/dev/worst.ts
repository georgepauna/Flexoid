import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, type ClipName } from '../../src';
const D = Math.PI / 180, f = new Flexoid({}, { faceResolution: 64 });
const gaits = Object.keys(CLIP_INFO).filter((n) => /^(Walk|Run|Jog|Sprint|Pace|Strafe|Sneak)/.test(n) && (CLIP_INFO as any)[n].speed && CLIP_INFO[n as ClipName].loop) as ClipName[];
console.log(gaits.join(' '));
for (const n of ['CutQuick', 'HewQuick', 'StaffQuick', 'StabQuick', 'PunchQuick', 'CastQuick', 'BurstQuick'] as ClipName[]) {
  const m = CLIP_INFO[n].marks!.find((m) => m.kind === 'strike' || m.kind === 'launch')!.t, weapon = /Cut|Hew|Staff|Stab/.test(n), all: [number, string][] = [];
  for (const g of gaits) for (let i = 0; i < 12; i++) {
    f.stop(), f.play(g, { fade: 0, at: (i / 12) * CLIP_INFO[g].duration }), f.gesture(n, { fade: 0.1 });
    for (let t = 0; t < m - 1e-6; t += 1 / 60) f.update(1 / 60);
    f.object.updateMatrixWorld(true);
    const v = new Vector3(), w = new Vector3();
    if (weapon) v.set(0, 1, 0).transformDirection(f.grips.R.matrixWorld);
    else for (const s of n === 'BurstQuick' ? ['Left', 'Right'] : ['Right']) v.add(f.getBone(`${s}Hand` as 'Hips').getWorldPosition(new Vector3()).sub(f.getBone(`${s}UpperArm` as 'Hips').getWorldPosition(w)));
    all.push([Math.atan2(v.x, v.z) / D, g]);
  }
  all.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
  console.log(n.padEnd(11), all.slice(0, 7).map(([a, g]) => `${g} ${a.toFixed(1)}`).join(', '), '| over 10:', all.filter(([a]) => Math.abs(a) > 10).length, 'of', all.length);
}
process.exit(0);
