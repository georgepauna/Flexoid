import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid } from '../../src/Flexoid';
import { Locomotion } from '../../src/locomotion';
const f = new Flexoid({} as never), DEG = Math.PI / 180, dt = 1 / 120, go = new Locomotion(f), a = new Vector3(), t = new Vector3();
const [v, h, every] = process.argv.slice(2).map(Number); go.heading = h;
const step = () => { const s = go.update(dt, v), w = go.way * DEG; f.object.position.x += Math.sin(w) * s * dt; f.object.position.z += Math.cos(w) * s * dt; f.update(dt); f.object.updateMatrixWorld(true); };
for (let i = 0; i < 300; i++) step();
let was = new Vector3(); const j = f.rig.joints, K = f.rig.K;
for (let i = 0; i < 130; i++) { step(); f.getBone('LeftFoot' as never).getWorldPosition(a); f.getBone('LeftToes' as never).getWorldPosition(t); const u = (go as any).u; if (i % (every || 3) === 0) console.log(u.toFixed(2), 'toe', ((t.y - j.LeftToes.y * K) * 1000).toFixed(0), 'mm ankle', ((a.y - j.LeftFoot.y * K) * 1000).toFixed(0), 'mm  toe moves', (t.distanceTo(was) / dt).toFixed(2), 'm/s'); was.copy(t); }
