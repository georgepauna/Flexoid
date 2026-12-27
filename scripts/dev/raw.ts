import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid } from '../../src/Flexoid';
import { CLIP_INFO } from '../../src/anim/clips';
const f = new Flexoid({} as never), a = new Vector3();
console.log('K', f.rig.K, 'height/1.75', f.rig.params.height / 1.75, 'hip joint', f.rig.joints.LeftUpperLeg.y, 'ankle', f.rig.joints.LeftFoot.y);
for (const n of process.argv.slice(2)) { const c = CLIP_INFO[n as never] as any, h = ((c.heading ?? 0) * Math.PI) / 180; f.play(n as never, { fade: 0 }); let p0 = 0; const out: string[] = [];
  f.update(0); for (let i = 1; i <= 10; i++) { const u0 = 0.05, u = u0 + (i - 1) * 0.02; f.update(i === 1 ? u0 * c.duration : 0.02 * c.duration); f.object.updateMatrixWorld(true); f.getBone('LeftToes' as never).getWorldPosition(a); const p = a.x * Math.sin(h) + a.z * Math.cos(h); if (i === 1) p0 = p; else out.push((((p0 - p) / ((i - 1) * 0.02 * c.duration)) / f.rig.K).toFixed(3)); }
  console.log(n, 'speed', c.speed, 'the foot goes back at', out.join(' ')); }
