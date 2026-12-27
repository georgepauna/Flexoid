import '../../src/node';
import { Flexoid } from '../../src';
import { curve } from '../../src/anim/pose';
const nods = curve([[0, 0], [1.4, 0.3], [3.1, 1], [3.7, 0.95], [4.25, -0.08], [4.8, 0.04], [6, 0]], true);
console.log([0, 1, 2, 3, 3.4, 4, 5].map((t) => nods(t).toFixed(2)).join(' '), [0, 1, 2, 3, 3.4, 4, 5].map((t) => nods(t / 6).toFixed(2)).join(' '));
const f = new Flexoid({}, { faceResolution: 64 }), c = f.getClip('Dazed' as never) as any;
for (const b of ['Head', 'Neck', 'Spine']) { const t = c.tracks.find((x: any) => x.name === b + '.quaternion'); console.log(b, t.times.length, [0, 3, 3.4, 4.2].map((s) => { const i = t.times.findIndex((x: number) => x >= s); return (t.values[i * 4] * 114.6).toFixed(1); }).join(' ')); }
