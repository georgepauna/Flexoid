import '../../src/node';
import { type Mesh, Vector3 } from 'three';
import { CLIP_INFO, type ClipName, Flexoid } from '../../src';
const f = new Flexoid({ parts: { hair: 'crop', top: 'tunic', bottom: 'trousers', boots: 'boots' } }, { faceResolution: 32 }), v = new Vector3();
console.log('height', f.height ?? '');
for (const n of Object.keys(CLIP_INFO).filter((n) => CLIP_INFO[n as ClipName].blow || process.argv.slice(2).includes(n)) as ClipName[]) {
  const c = CLIP_INFO[n], m = c.marks!.find((k) => k.kind === 'strike'); if (!m) continue;
  const things = f.propsFor(n);
  for (const p of things) f.hold(p.object, p.hand, p.hold);
  f.play(n, { fade: 0 });
  let last = 0; const rows: string[] = [];
  let reach = 0, low = 999, highA = -999; const seen: [number, number, number, number][] = [];
  for (let t = 0; t <= m.t + 0.16; t += 1 / 60) {
    f.update(t - last); last = t;
    f.object.updateMatrixWorld(true);
    if (t < m.t - 0.2) continue;
    let far = 0, at = [0, 0, 0];
    const see = (w: Vector3) => { const d = Math.hypot(w.x, w.z); if (d > far && w.z > -5) far = d, at = [w.x, w.y, w.z]; };
    const objs = m.bone === 'RightShoulder' ? [] : things.map((p) => p.object);
    for (const o of objs) o.traverse((q) => { const g = (q as Mesh).geometry; if (!g) return; const P = g.getAttribute('position'); for (let i = 0; i < P.count; i += 3) see(v.fromBufferAttribute(P, i).applyMatrix4(q.matrixWorld)); });
    if (!objs.length) for (const b of ['RightUpperArm', 'RightLowerArm', 'RightHand']) see(f.object.getObjectByName(b)!.getWorldPosition(v));
    seen.push([t, far, (Math.atan2(at[0], at[2]) * 180) / Math.PI, at[1]]);
  }
  console.log(n, 'strike', m.t, things.map((p) => p.id).join(), c.blow, '\n  ', seen.filter((_, i) => i % 2 === 0).map(([t, d, a, y]) => `${(t - m.t).toFixed(2)}: ${d.toFixed(2)}m ${a.toFixed(0)}° h${y.toFixed(2)}`).join(' | '));
  for (const p of things) p.object.removeFromParent();
}
