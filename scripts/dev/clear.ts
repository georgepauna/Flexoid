// the least height of the toes over the floor while the foot swings, mm, and the deepest while it is down
import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid } from '../../src/Flexoid';
import { Locomotion } from '../../src/locomotion';
const f = new Flexoid({} as never), DEG = Math.PI / 180, dt = 1 / 120, a = new Vector3(), t = new Vector3(), was = new Vector3();
for (const arg of process.argv.slice(2)) { const [v, h] = arg.split(',').map(Number), go = new Locomotion(f); go.reset(); go.heading = h; f.object.position.set(0, 0, 0);
const step = () => { const s = go.update(dt, v), w = go.way * DEG; f.object.position.x += Math.sin(w) * s * dt; f.object.position.z += Math.cos(w) * s * dt; f.update(dt); f.object.updateMatrixWorld(true); };
for (let i = 0; i < 300; i++) step();
const j = f.rig.joints, K = f.rig.K; let least = 1e9, at = 0, deep = 1e9, dat = 0; f.getBone('LeftToes' as never).getWorldPosition(was);
for (let i = 0; i < 200; i++) { step(); f.getBone('LeftFoot' as never).getWorldPosition(a); f.getBone('LeftToes' as never).getWorldPosition(t); const u = (go as any).u, sp = Math.hypot(t.x - was.x, t.z - was.z) / dt, y = (t.y - j.LeftToes.y * K) * 1000; was.copy(t);
  if (sp > 0.5 * v + 1 && y < least) (least = y), (at = u); if (y < deep) (deep = y), (dat = u); }
console.log(arg.padEnd(9), 'swing toe', least.toFixed(0), 'mm at', at.toFixed(2), ' lowest', deep.toFixed(0), 'at', dat.toFixed(2), [...(go as any).share.keys()].join()); }
