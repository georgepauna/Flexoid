import '../../src/node';
import { Flexoid, BONE_NAMES } from '../../src';
const f = new Flexoid({}, { faceResolution: 64 });
const [a, b] = ['Wounded', 'WoundedStand'].map((n) => { const x = f.play(n as never, { fade: 0 }); x.time = 0; f.update(0); return new Map(BONE_NAMES.map((n: any) => f.getBone(n)).map((o: any) => [o.name, o.quaternion.clone()])); });
console.log([...a].map(([n, q]) => [n, q.angleTo(b.get(n)!) * 57.3] as const).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([n, d]) => `${n} ${d.toFixed(0)}`).join('  '));
