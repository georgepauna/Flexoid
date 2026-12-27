import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, limiting, strains } from '../../src';
for (const el of [-0.4, -1, -2]) for (const ro of [-80, -50, -20, 10, 40]) {
  Object.assign(globalThis, { EL: el, RO: ro });
  const out: string[] = [];
  for (const on of [true, false]) {
    limiting.on = on;
    const f = new Flexoid({ body: { height: 1.75 + ro / 1e5 + el / 1e4 } }, { faceResolution: 64 }); f.play('ChannelQuick', { fade: 0 }), f.update(0.5), f.object.updateMatrixWorld(true);
    const p = (b: string) => f.getBone(b as never).getWorldPosition(new Vector3()), d = p('RightMiddle1' in f.bones ? 'RightMiddle1' : 'RightHand').sub(p('RightLowerArm'));
    const e = f.getBone('RightHand').matrixWorld.elements;
    if (on) out.push(['x', 'y', 'z'].map((n, i) => `${n}(${[0, 1, 2].map((k) => e[i * 4 + k].toFixed(2)).join(' ')})`).join(' '));
    else out.push(strains((b) => f.getBone(b).quaternion).filter((s) => s.over > 1).map((s) => `${s.joint} ${s.what} +${s.over.toFixed(0)}`).join(', '));
  }
  console.log(el, ro, out.join(' | '));
}
process.exit(0);
