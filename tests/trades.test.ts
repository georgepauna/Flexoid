import { describe, expect, it } from 'vitest';
import { Object3D, Scene, Vector3 } from 'three';
import '../src/node';
import { ALOFT } from '../src/anim/aloft';
import { ARTS } from '../src/anim/arts';
import { drawn, PASTIMES } from '../src/anim/pastimes';
import { RITES } from '../src/anim/rites';
import { TRADES } from '../src/anim/trades';
import { CLIP_INFO, ClipName, eyeOf, Flexoid, mouthOf, PropId, propSpots } from '../src';
import { BARBELL, GOLFCLUB, PANPIPES, RACKET, TRUMPET } from '../src/props/arts';
import { IRON, NEEDLE } from '../src/props/home';
import { CHURN, JAWTRAP, PLOUGH, WINNOW } from '../src/props/farm';
import { CONTROLLER, PANEL, PLACARD, PLANTFLAG } from '../src/props/gadget';
import { BLACKBOARD, MICROSCOPE, STRETCHER } from '../src/props/learn';
import { DETONATOR, GLASSPIPE } from '../src/props/oddments';
import { ACCORDION, BAGPIPES, SKIPROPE } from '../src/props/pastimes';
import { BRACE, FILE, GOLDPAN, LOOM, PLANE, POTTERSWHEEL, TILLER } from '../src/props/trade';

// What is done with a thing in the hand is done where the thing works: for each clip that has a tool of its own, the point
// of the tool that does the work and where that has to be at the moment it does it, on a small body, a usual one and a big one.

type V3 = [number, number, number];
const at = (o: Object3D) => o.getWorldPosition(new Vector3());
/** A character in a clip with its things, put to a moment of it. */
function stage(name: ClipName, body: object = {}) {
  const f = new Flexoid({ body }, { game: { lod: 2 } }), scene = new Scene();
  scene.add(f.object);
  const act = f.play(name, { fade: 0 }), props = f.propsFor(name), lips = mouthOf(f.rig).clone().sub(f.rig.joints.Head).multiplyScalar(f.rig.K), eye = eyeOf(f.rig).sub(f.rig.joints.Head);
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
    /** The right eye. */
    eye: () => f.bones.Head.localToWorld(eye.clone().setX(-eye.x)),
    place: (i: number) => new Vector3(...CLIP_INFO[name].world![i].at),
  };
  return s;
}
type Stage = ReturnType<typeof stage>;
/** A point of a thing that is made to the measure of whoever has it. */
const grown = (s: Stage, p: V3) => p.map((x) => x * s.f.rig.K) as V3;
/** The tip of a forefinger. */
const tip = (s: Stage, side: 'Left' | 'Right') => at(s.f.bones[`${side}IndexDistal`]).multiplyScalar(1.8).addScaledVector(at(s.f.bones[`${side}IndexIntermediate`]), -0.8);
/** Between the two hands. */
const hands = (s: Stage) => at(s.f.grips.L).add(at(s.f.grips.R)).multiplyScalar(0.5);

/** clip, seconds, what is measured, what it is to be near, how near (metres; three of them: across, up, ahead), and the bodies it holds for (all). */
const WORKS: [clip: ClipName, times: number[], what: string, a: (s: Stage) => Vector3, b: (s: Stage) => Vector3, near: number | V3, heights?: number[]][] = [
  ['Iron', [0.4, 0.8, 1.4, 2.2], 'the sole of the iron on the cloth', (s) => s.on('clothesiron', [0, 0, IRON.sole]), (s) => s.place(0), [0.3, 0.035, 0.2]],
  ['Stamp', [1.44, 1.6], 'the face of the stamp on the paper', (s) => s.on('stamp', 'foot'), (s) => s.place(1), [0.03, 0.03, 0.03]],
  ['Stamp', [0.5], 'the face of the stamp on the pad', (s) => s.on('stamp', 'foot'), (s) => s.place(0), [0.03, 0.03, 0.03]],
  ['SipTea', [1.95, 2.1], 'the rim of the cup at the lips', (s) => s.on('teacup', 'mouth'), (s) => s.lips(), 0.065],
  ['SipTea', [0.1, 5], 'the cup on its saucer', (s) => s.on('teacup', 'foot'), (s) => s.on('saucer', 'cup'), 0.025],
  ['Knit', [0.3, 1.1, 3, 5.5], 'the points of the needles together', (s) => s.on('knitting', [0, NEEDLE - 0.03, 0]), (s) => s.on('knitneedle', [0, NEEDLE - 0.03, 0]), 0.075],
  ['GrindQuern', [0, 0.4, 0.85, 1.3], 'the palms on the rubbing stone', hands, (s) => at(s.props.find((p) => p.id === 'quern')!.object.getObjectByName('rubber')!).add(new Vector3(0, 0.055, -0.1)), 0.07],
  ['WashClothes', [0.05, 0.4, 1], 'the cloth on the board', hands, (s) => s.on('washboard', [0, 0.3, -0.045]), [0.02, 0.12, 0.13]],
  ['PaintPicture', [2.2, 3.2], 'the point of the brush at the canvas', (s) => s.on('paintbrush', [0, -0.095, 0]), (s) => s.on('easel', [0, 1.3, -0.02]), [0.17, 0.11, 0.05]],
  ['PaintPicture', [0.6], 'the point of the brush at the palette', (s) => s.on('paintbrush', [0, -0.095, 0]), (s) => s.on('palette', [0.03, 0.09, 0]), 0.05],
  // field and craft
  ['Churn', [0.1, 0.5, 0.9, 1.6], 'the hands on the stick of the churn', hands, (s) => s.on('churn', [0, CHURN.hold, 0]), [0.03, 0.4, 0.05]],
  ['Plough', [0.1, 0.5, 1], 'the left hand on its handle', (s) => at(s.f.grips.L), (s) => s.on('plough', grown(s, [PLOUGH.apart / 2, PLOUGH.tall, 0])), 0.08],
  ['Plough', [0.1, 0.5, 1], 'the right hand on its handle', (s) => at(s.f.grips.R), (s) => s.on('plough', grown(s, [-PLOUGH.apart / 2, PLOUGH.tall, 0])), 0.08],
  ['Winnow', [0.1, 0.6, 1.2], 'the left hand on the rim of the basket', (s) => at(s.f.grips.L), (s) => s.on('winnowbasket', [-2 * WINNOW.r, 0, 0]), 0.06],
  ['Bore', [0.2, 1, 2], 'the end of the bit in the beam', (s) => s.on('brace', [0, BRACE.tip, 0]), (s) => s.place(0), [0.05, 0.05, 0.05]],
  ['Plane', [0.3, 0.7, 1.1], 'the sole of the plane on the board', (s) => s.on('handplane', [0, -PLANE.sole, 0.08]), (s) => s.place(0), [0.06, 0.03, 0.3]],
  ['File', [0.2, 0.6, 1], 'the file on the work in the vice', (s) => s.on('handfile', [0, FILE / 2, 0]), (s) => s.place(0), [0.12, 0.05, 0.2]],
  ['Weave', [0.4, 1.5, 2.4, 3.6], 'the hands at the threads, over the cloth that is woven', hands, (s) => s.on('loom', [0, LOOM.fell + 0.05, 0]), [0.35, 0.16, 0.16]],
  ['ThrowPot', [0.5, 2, 4], 'the hands on either side of the pot', hands, (s) => s.on('potterswheel', [0, POTTERSWHEEL.top + POTTERSWHEEL.h * 0.72 + POTTERSWHEEL.rise / 2, 0]), [0.02, 0.05, 0.03]],
  ['Pan', [0.4, 1.2, 2.2], 'the other hand on the rim of the pan', (s) => at(s.f.grips.L), (s) => s.on('goldpan', [-2 * GOLDPAN.r, 0, 0]), 0.06],
  ['SetTrap', [TRADES.Trap.flat, 2.5], 'the hands on the jaws of the trap', hands, (s) => s.on('jawtrap', [0, JAWTRAP.y, 0]), [0.06, 0.09, 0.06]],
  ['Steer', [0.5, 3, 6], 'the hand on the end of the tiller', (s) => at(s.f.grips.R), (s) => s.props.find((p) => p.id === 'tiller')!.object.getObjectByName('bar')!.localToWorld(new Vector3(...grown(s, [0, TILLER.tall, TILLER.long]))), 0.06],
  ['Milk', [0, 1], 'the one who milks on the stool', (s) => at(s.f.bones.Hips), (s) => s.on('milkingstool', grown(s, [0, 0.33, 0])), [0.05, 0.2, 0.12]],
  ['Spin', [0.2, 2, 4], 'the wool of the distaff by the hand', (s) => at(s.f.grips.L), (s) => s.on('distaff', [0, 0.5, 0]), 0.21],
  ['Chisel', [0.2], 'the head of the wedge under the hammer', (s) => s.on('chisel', 'head'), (s) => at(s.f.grips.L), 0.12],
  // arms and rites
  ['ShoulderFire', [0.2, 0.8, 2], 'the left hand under the front of the launcher', (s) => at(s.f.grips.L), (s) => s.on('rocketlauncher', 'fore'), 0.04],
  ['CastLots', [RITES.Lots.cast - 0.05], 'the lots over the cloth', (s) => at(s.f.grips.R), (s) => s.place(0), [0.3, 0.8, 0.3]],
  // play, learning and service
  ['Serve', [ARTS.Serve.hit], 'the strings of the racket at the ball', (s) => s.on('tennisracket', [0, RACKET.mid, 0]), (s) => s.place(0), 0.12, [1.75]],
  ['Swing', [0.2, ARTS.Swing.hit], 'the head of the club at the ball', (s) => s.on('golfclub', [0, GOLFCLUB, 0]), (s) => s.place(0), [0.06, 0.06, 0.06]],
  ['PressBar', [0.1, 1.8], 'the left fist on the bar', (s) => at(s.f.grips.L), (s) => s.on('barbell', [0, BARBELL.apart, 0]), 0.03],
  ['PlayTrumpet', [0.6, 1.4, 2.6], 'the mouthpiece at the lips', (s) => s.on('trumpet', TRUMPET.mouth), (s) => s.lips(), 0.03],
  ['PlayTrumpet', [0.6, 2.6], 'the left hand round its tubes', (s) => at(s.f.grips.L), (s) => s.on('trumpet', TRUMPET.other), 0.03],
  ['PlayPanpipes', [0.2, 1.4, 3.2], 'the lips on the row of reeds', (s) => s.lips(), (s) => s.on('panpipes', [PANPIPES.mouth[0], PANPIPES.mouth[1], PANPIPES.half]), [PANPIPES.half + 0.02, 0.05, 0.03]],
  ['Game', [0.4, 2, 4], 'the left hand on its horn', (s) => at(s.f.grips.L), (s) => s.on('gamepad', [CONTROLLER.apart, 0, 0]), 0.05],
  ['Drip', ARTS.Drip.drops, 'the point of the pipette over the mouth of the glass', (s) => s.on('pipette', [0, -0.19, 0]), (s) => s.on('testtube', [0, 0.08, 0]), [0.02, 0.03, 0.02]],
  ['Peer', [0.5, 2.5, 4], 'the right eye at the eyepiece', (s) => s.eye(), (s) => s.on('microscope', MICROSCOPE.eye), 0.04],
  ['ChalkUp', [1.4, 2.7, 4.1], 'the point of the chalk on the board, along its line', (s) => s.on('chalk', [0, -0.033, 0]), (s) => s.on('blackboard', [0, BLACKBOARD.line, 0]), [BLACKBOARD.wide / 2, 0.03, 0.03]],
  ['BearStretcher', [0.1, 0.6], 'the left hand on the other pole', (s) => at(s.f.grips.L), (s) => s.on('stretcher', [STRETCHER.apart, 0, 0]), 0.03],
  ['Protest', [0.2, 1.3], 'the left fist on the stick', (s) => at(s.f.grips.L), (s) => s.on('placard', [0, PLACARD.other, 0]), 0.03],
  ['PlantFlag', [ARTS.Flag.in, 1.5], 'the lower fist on the pole', (s) => at(s.f.grips.L), (s) => s.on('plantflag', [0, PLANTFLAG.other, 0]), 0.04],
  ['PlantFlag', [ARTS.Flag.home + 0.1], 'the flag where it is to stand', (s) => s.on('plantflag', [0, 0, 0]), (s) => s.place(0), [0.03, 0.03, 0.03]],
  // at the panel of a ship
  ['Console', [0.3, 1.2, 1.7, 7], 'the right hand on the knob of the slider', (s) => tip(s, 'Right'), (s) => at(s.props.find((p) => p.id === 'controlpanel')!.object.getObjectByName('slider')!), 0.06],
  ...ALOFT.Console.flicks.map((t, i): (typeof WORKS)[number] => ['Console', [t], `the right hand on the switch, ${i + 1}`, (s) => tip(s, 'Right'), (s) => s.on('controlpanel', [PANEL.switches[0] + i * PANEL.switches[3], PANEL.switches[1], PANEL.switches[2]]), 0.09]),
  ['Console', [ALOFT.Console.press], 'the left hand on the button', (s) => tip(s, 'Left'), (s) => s.on('controlpanel', [0, 1, 2].map((i) => (i ? PANEL.near[i - 1] + (PANEL.far[i - 1] - PANEL.near[i - 1]) * PANEL.button[1] : PANEL.button[0])) as V3), 0.05],
  // what few do and somebody does
  ['Blow', [1, 2, 4.2], 'the mouthpiece of the pipe at the lips', (s) => s.on('glasspipe', [0, GLASSPIPE.mouth, 0]), (s) => s.lips(), 0.03],
  ['Blow', [1, 4.2, 6], 'the left hand on the pipe', (s) => at(s.f.grips.L), (s) => s.on('glasspipe', [0, GLASSPIPE.other, 0]), 0.04],
  ['Plunge', [0.9, 1.5], 'the hands on the bar that is up', hands, (s) => s.on('detonator', [0, DETONATOR.bar, DETONATOR.ahead]), 0.05],
  ['Plunge', [PASTIMES.Plunge.down + 0.05, 2.8], 'the hands on the bar that is down', hands, (s) => s.on('detonator', [0, DETONATOR.bar - DETONATOR.down, DETONATOR.ahead]), 0.05],
  ['SkipRope', [0.1, 0.3, 0.45], 'the left hand on the other handle', (s) => at(s.f.grips.L), (s) => s.on('skippingrope', grown(s, [0, -SKIPROPE.apart, 0])), 0.05],
  ['PlayBagpipes', [0.4, 1.5, 3], 'the blowpipe at the lips', (s) => s.on('bagpipes', grown(s, BAGPIPES.mouth)), (s) => s.lips(), 0.035],
  ['PlayBagpipes', [0.4, 1.5, 3], 'the left hand on the chanter', (s) => at(s.f.grips.L), (s) => s.on('bagpipes', [0, BAGPIPES.other, 0]), 0.04],
  ...[0.4, 1, 1.9, 3.2].map((t): (typeof WORKS)[number] => ['PlayAccordion', [t], `the left hand on the end that is drawn out, ${t} s`, (s) => at(s.f.grips.L), (s) => s.on('accordion', [ACCORDION.apart + ACCORDION.drawn * drawn(t / 4), 0, 0]), 0.06]),
  ['ListenChest', [1, 3.6], 'the disc on the breast that is listened to', (s) => at(s.f.grips.R), (s) => s.place(0), [0.12, 0.09, 0.12]],
  ['Dowse', [0.4, 3.1, 4.5], 'the left hand on the other arm of the rod', (s) => at(s.f.grips.L), (s) => s.on('diviningrod', [0.26, 0, 0]), 0.04],
  ['PickLitter', [PASTIMES.PickLitter.shut], 'the claws on the litter', (s) => s.on('litterpicker', [0, 0.05, 0.9]), (s) => s.place(0), [0.07, 0.1, 0.07]],
  ['PickLitter', [PASTIMES.PickLitter.open], 'the claws over the mouth of the bin', (s) => s.on('litterpicker', [0, 0.05, 0.9]), (s) => s.place(1), [0.08, 0.14, 0.08]],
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
