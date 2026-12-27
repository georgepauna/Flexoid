import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid } from '../../src/Flexoid';
import { Locomotion } from '../../src/locomotion';
const [v, h] = process.argv.slice(2).map(Number), f = new Flexoid({} as never), DEG = Math.PI / 180, dt = 1 / 120, go = new Locomotion(f, { top: 'sprint' }), a = new Vector3(), t = new Vector3(); go.heading = h;
const step = () => { const s = go.update(dt, v), w = go.way * DEG; f.object.position.x += Math.sin(w) * s * dt; f.object.position.z += Math.cos(w) * s * dt; f.update(dt); f.object.updateMatrixWorld(true); };
for (let i = 0; i < 300; i++) step();
const j = f.rig.joints, K = f.rig.K, t0 = new Vector3(), a0 = new Vector3(); let on = false;
const S = Math.sin(h * DEG), C = Math.cos(h * DEG), rel = (p: Vector3, q: Vector3) => { const x = p.x - q.x, z = p.z - q.z; return `${((x * S + z * C) * 100).toFixed(1)} ${((x * C - z * S) * 100).toFixed(1)}`; };
for (let i = 0; i < 100; i++) { step(); f.getBone('LeftFoot' as never).getWorldPosition(a); f.getBone('LeftToes' as never).getWorldPosition(t); const u = (go as any).u, ty = (t.y - j.LeftToes.y * K) * 1000, ay = (a.y - j.LeftFoot.y * K) * 1000;
  if (Math.min(ty, ay) < 6) { if (!on) t0.copy(t), a0.copy(a); on = true; console.log(u.toFixed(3), 'toe mm', ty.toFixed(1), 'ankle mm', ay.toFixed(1), ' toe along/across cm', rel(t, t0), ' ankle', rel(a, a0)); } else if (on) break; }
