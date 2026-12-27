// How high a work clip meets its work, on bodies of three sizes and at several heights that they are told (`Flexoid.workAt`):
//   npx tsx scripts/dev/worktop.ts Hammer Saw Forge Chisel [--heights 0.6,0.75,0.9,1.1]
// For every height: how far the lowest point of the thing in the right hand is over (+) or under (-) the top at the clip's
// first `strike` and at its lowest over the whole clip, how far each hand's lowest skin is, and how far ahead the thing meets it. Centimetres.
import { type SkinnedMesh, Mesh, Vector3 } from 'three';
import '../../src/node';
import { CLIP_INFO, type ClipName, Flexoid } from '../../src';

const args = process.argv.slice(2), i = args.indexOf('--heights'), heights = i < 0 ? [0.6, 0.75, 0.9, 1.1] : args.splice(i, 2)[1].split(',').map(Number);
const v = new Vector3(), cm = (x: number): string => (x * 100).toFixed(1).padStart(6);
for (const name of args as ClipName[]) {
  console.log(`${name}\n  body  told   strike  lowest   hand R  hand L   ahead  aside`);
  for (const tall of [1.6, 1.75, 1.9]) {
    const f = new Flexoid({ body: { height: tall } }, { faceResolution: 64 }), skin = f.object.getObjectByName('body_skin') as SkinnedMesh, pos = skin.geometry.getAttribute('position'), bone = skin.geometry.getAttribute('skinIndex'), much = skin.geometry.getAttribute('skinWeight');
    // the skin of each hand, by what moves it
    const of = (side: 'Left' | 'Right') => Array.from({ length: pos.count }, (_, k) => k).filter((k) => { let w = 0; for (let e = 0; e < 4; e++) if (new RegExp(`^${side}(Hand|Thumb|Index|Middle|Ring|Little|Pinky)`).test(skin.skeleton.bones[bone.getComponent(k, e)].name)) w += much.getComponent(k, e); return w > 0.8; });
    const hands = [of('Right'), of('Left')];
    for (const height of [undefined, ...heights]) {
      f.workAt(name, height === undefined ? null : { height });
      const things = f.propsFor(name);
      for (const p of things) f.hold(p.object, p.hand, p.hold);
      f.play(name, { fade: 0 });
      const { duration, marks } = CLIP_INFO[name], top = height ?? 0, strike = marks!.find((m) => m.kind === 'strike')!.t, worst = [Infinity, Infinity, Infinity];
      const low = (): [number, Vector3] => {
        let y = Infinity; const at = new Vector3();
        for (const p of things) if (p.hand === 'R') p.object.traverse((o) => { if (o instanceof Mesh && o.visible) { const a = o.geometry.getAttribute('position'); for (let k = 0; k < a.count; k++) if ((v.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld)).y < y) y = v.y, at.copy(v); } });
        return [y, at];
      };
      const show = (t: number): void => { f.play(name, { fade: 0, at: t }), f.update(0), f.object.updateMatrixWorld(true); };
      for (let t = 0; t < duration; t += 1 / 60) { show(t); worst[0] = Math.min(worst[0], low()[0]); if (Math.round(t * 60) % 4 === 0) hands.forEach((h, e) => { for (const k of h) worst[1 + e] = Math.min(worst[1 + e], skin.getVertexPosition(k, v).applyMatrix4(skin.matrixWorld).y); }); }
      show(strike);
      const [y, at] = low();
      console.log(`  ${tall.toFixed(2)}  ${height === undefined ? '   -' : height.toFixed(2)}   ${cm(y - top)}  ${cm(worst[0] - top)}   ${cm(worst[1] - top)}  ${cm(worst[2] - top)}   ${cm(at.z)} ${cm(at.x)}`);
      for (const p of things) f.release(p.hand);
    }
  }
}
