import { describe, expect, it } from 'vitest';
import { Object3D, Scene, Vector3 } from 'three';
import '../src/node';
import { CLIP_INFO, ClipName, Flexoid, mouthOf, PropId, propSpots } from '../src';
import { IRON, NEEDLE } from '../src/props/home';

// What is done with a thing in the hand is done where the thing works: for each clip that has a tool of its own, the point
// of the tool that does the work and where that has to be at the moment it does it, on a small body, a usual one and a big one.

type V3 = [number, number, number];
const at = (o: Object3D) => o.getWorldPosition(new Vector3());
/** A character in a clip with its things, put to a moment of it. */
function stage(name: ClipName, body: object = {}) {
  const f = new Flexoid({ body }, { game: { lod: 2 } }), scene = new Scene();
  scene.add(f.object);
  const act = f.play(name, { fade: 0 }), props = f.propsFor(name), lips = mouthOf(f.rig).clone().sub(f.rig.joints.Head).multiplyScalar(f.rig.K);
  const s = {
    f, props,
    to(t: number) {
      act.time = t;
      f.update(0);
      for (const p of props) f.propAt(p, t);
      scene.updateMatrixWorld(true);
      return s;
    },
    /** A point of one of its things, in the world: by the name of a spot of it, or in its own frame. */
    on(id: PropId, p: V3 | string): Vector3 {
      const thing = props.find((x) => x.id === id);
      expect(thing, `${name} has no ${id}`).toBeTruthy();
      return new Vector3(...(typeof p === 'string' ? propSpots(id)![p] : p)).applyMatrix4(thing!.object.matrixWorld);
    },
    lips: () => lips.clone().applyMatrix4(f.bones.Head.matrixWorld),
    place: (i: number) => new Vector3(...CLIP_INFO[name].world![i].at),
  };
  return s;
}
type Stage = ReturnType<typeof stage>;

/** clip, seconds, what is measured, what it is to be near, how near (metres; three of them: across, up, ahead), and the bodies it holds for (all). */
const WORKS: [clip: ClipName, times: number[], what: string, a: (s: Stage) => Vector3, b: (s: Stage) => Vector3, near: number | V3, heights?: number[]][] = [
  ['Iron', [0.4, 0.8, 1.4, 2.2], 'the sole of the iron on the cloth', (s) => s.on('clothesiron', [0, 0, IRON.sole]), (s) => s.place(0), [0.3, 0.035, 0.2]],
  ['Stamp', [1.44, 1.6], 'the face of the stamp on the paper', (s) => s.on('stamp', 'foot'), (s) => s.place(1), [0.03, 0.03, 0.03]],
  ['Stamp', [0.5], 'the face of the stamp on the pad', (s) => s.on('stamp', 'foot'), (s) => s.place(0), [0.03, 0.03, 0.03]],
  ['SipTea', [1.95, 2.1], 'the rim of the cup at the lips', (s) => s.on('teacup', 'mouth'), (s) => s.lips(), 0.065],
  ['SipTea', [0.1, 5], 'the cup on its saucer', (s) => s.on('teacup', 'foot'), (s) => s.on('saucer', 'cup'), 0.025],
  ['Knit', [0.3, 1.1, 3, 5.5], 'the points of the needles together', (s) => s.on('knitting', [0, NEEDLE - 0.03, 0]), (s) => s.on('knitneedle', [0, NEEDLE - 0.03, 0]), 0.075],
  ['GrindQuern', [0, 0.4, 0.85, 1.3], 'the palms on the rubbing stone', (s) => at(s.f.grips.L).add(at(s.f.grips.R)).multiplyScalar(0.5), (s) => at(s.props.find((p) => p.id === 'quern')!.object.getObjectByName('rubber')!).add(new Vector3(0, 0.055, -0.1)), 0.07],
  ['WashClothes', [0.05, 0.4, 1], 'the cloth on the board', (s) => at(s.f.grips.L).add(at(s.f.grips.R)).multiplyScalar(0.5), (s) => s.on('washboard', [0, 0.3, -0.045]), [0.02, 0.12, 0.13]],
  ['PaintPicture', [2.2, 3.2], 'the point of the brush at the canvas', (s) => s.on('paintbrush', [0, -0.095, 0]), (s) => s.on('easel', [0, 1.3, -0.02]), [0.17, 0.11, 0.05]],
  ['PaintPicture', [0.6], 'the point of the brush at the palette', (s) => s.on('paintbrush', [0, -0.095, 0]), (s) => s.on('palette', [0.03, 0.09, 0]), 0.05],
];

describe('the tool is where it works', () => {
  for (const [clip, times, what, a, b, near, heights = [1.4, 1.75, 2]] of WORKS)
    it(`${clip}: ${what}`, () => {
      for (const height of heights) {
        const s = stage(clip, { height });
        for (const t of times) {
          s.to(t);
          const d = a(s).sub(b(s)), who = `${clip} ${t} s, ${height} m: ${d.toArray().map((x) => x.toFixed(3))}`;
          if (typeof near === 'number') expect(d.length(), who).toBeLessThan(near);
          else near.forEach((n, i) => expect(Math.abs(d.getComponent(i)), who).toBeLessThan(n));
        }
      }
    });
});
