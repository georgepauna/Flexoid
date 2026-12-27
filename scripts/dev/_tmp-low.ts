import '../../src/node';
import { Vector3, SkinnedMesh } from 'three';
import { Flexoid } from '../../src/index';
// how low the skin of each bone gets (cm), and where the joints are: _tmp-low.ts Clip t1,t2 [Clip t…]
const f = new Flexoid({ parts: { top: 'tshirt', bottom: 'jeans' } } as any, { faceResolution: 64 });
const a = process.argv.slice(2), v = new Vector3();
for (let i = 0; i < a.length; i += 2) for (const t of a[i + 1].split(',').map(Number)) {
  f.play(a[i] as any, { fade: 0, at: t } as any); f.update(0); f.object.updateMatrixWorld(true);
  const low = new Map<string, number>();
  f.object.traverse((o: any) => {
    if (!(o instanceof SkinnedMesh) || !o.visible) return;
    const p = o.geometry.getAttribute('position'), si = o.geometry.getAttribute('skinIndex'), sw = o.geometry.getAttribute('skinWeight');
    for (let k = 0; k < p.count; k++) {
      let b = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(k, j) > sw.getComponent(k, b)) b = j;
      o.getVertexPosition(k, v); o.localToWorld(v);
      const n = o.skeleton.bones[si.getComponent(k, b)].name; if (v.y < (low.get(n) ?? 9)) low.set(n, v.y);
    }
  });
  const j = (n: string) => ((f.bones as any)[n].getWorldPosition(v), `${(v.x * 100).toFixed(0)},${(v.y * 100).toFixed(0)},${(v.z * 100).toFixed(0)}`);
  console.log(`${a[i]} ${t}: ` + [...low].filter(([, y]) => y < Number(process.env.LOW ?? 0)).sort((x, y) => x[1] - y[1]).map(([n, y]) => `${n} ${(y * 100).toFixed(1)}`).join('  '));
  console.log('   joints x,y,z cm: ' + ['Hips', 'LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot', 'RightLowerLeg', 'RightFoot', 'Chest', 'Head', 'LeftLowerArm', 'LeftHand', 'RightLowerArm', 'RightHand', 'LeftToes', 'RightToes'].map((n) => `${n} ${j(n)}`).join('  '));
}
