// A scene on a drill square: a sergeant and four recruits on their first morning. It is here for what a scene asks
// of several flexoids at once: told the same thing in the same moment, in step, in a row, in file, and one of them
// always a little wrong.
import * as THREE from 'three';
import type { BoneName, ClipName, FaceName, FlexoidConfig, GesturePart, Sight } from '../../src';
import { clearView, closeUp, overShoulder, twoShot } from '../../src';
import { at, Cue, Place, say, Shot, shot, Show } from './cues';
import type { Staged } from './scenes';
import { box, cyl, floor, group, mat, StageSet } from './set';

const recruit = (c: Partial<FlexoidConfig> & { hair: string; skin: string; hairColor: string; height: number }, tee: string): FlexoidConfig => ({
  features: c.features,
  build: c.build,
  frame: c.frame,
  body: { height: c.height },
  colors: { skin: c.skin, hair: c.hairColor },
  face: c.face,
  parts: { hair: c.hair, top: { id: 'tee', colors: { main: tee } }, bottom: { id: 'cargo', colors: { main: '#5b6248' } }, boots: { id: 'combat', colors: { main: '#2a2622' } }, neck: 'dogtags' },
});
export const DRILL_CAST: Record<string, FlexoidConfig> = {
  // the sergeant: square, weathered, a voice that carries
  brandt: {
    features: 'heavy',
    build: 'athletic',
    body: { height: 1.83 },
    colors: { skin: '#b07a55', hair: '#3a332c', eyes: '#4a5a66' },
    face: { brows: 'thick', lines: 'heavy', eyes: 'narrow' },
    parts: { hair: 'buzz', beard: 'moustache', hat: { id: 'peaked', colors: { main: '#4d5540' } }, top: { id: 'shirt', colors: { main: '#6f7558' } }, bottom: { id: 'trousers', colors: { main: '#4d5540' } }, boots: { id: 'combat', colors: { main: '#1e1b18' } }, belt: 'dress', shoulders: 'rank' },
  },
  rue: recruit({ features: 'fine', build: 'athletic', frame: 'feminine', height: 1.7, skin: '#8a5a3c', hair: 'bun', hairColor: '#1a1412' }, '#8b8f76'),
  // the one who is always a little wrong
  pim: recruit({ features: 'round', build: 'slight', height: 1.72, skin: '#e6bd9a', hair: 'short', hairColor: '#b0672c', face: { eyes: 'round', lines: 'none' } }, '#8b8f76'),
  odd: recruit({ features: 'long', build: 'heavy', height: 1.93, skin: '#d9ab86', hair: 'buzz', hairColor: '#6a5a40', face: { brows: 'thick' } }, '#8b8f76'),
  kell: recruit({ features: 'heart', build: 'average', height: 1.76, skin: '#c48f68', hair: 'buzz', hairColor: '#15110f' }, '#8b8f76'),
};
export const DRILL_NAMES: Record<string, string> = { brandt: 'Sgt. Brandt', rue: 'Rue', pim: 'Pim', odd: 'Odd', kell: 'Kell' };

const GRAVEL = mat('#9c8f78'), PAINT = mat('#ece6d6'), HUT = mat('#7d8a6a'), ROOF = mat('#4c5346'), POLE = mat('#d8d8d2', 0.5, 0.4), FLAG = mat('#b8442f'), GLASS = mat('#cfe0ea', 0.3), DOOR = mat('#4a3a2a');

/** The square: gravel, a painted line to stand on, a hut behind and a flagpole. */
export class Square extends StageSet {
  constructor() {
    super();
    this.sky = '#b9c9d6';
    const root = this.root, hut = { x: -0.5, z: -5.2, w: 11, h: 2.9, d: 3 };
    root.add(
      floor(GRAVEL, 30, 22, 0, 0, 1),
      box(PAINT, 6.4, 0.006, 0.09, 0, 0.003, 0.32),
      box(HUT, hut.w, hut.h, hut.d, hut.x, hut.h / 2, hut.z),
      box(ROOF, hut.w + 0.5, 0.16, hut.d + 0.6, hut.x, hut.h + 0.08, hut.z),
      box(DOOR, 1.0, 2.1, 0.06, hut.x - 3.2, 1.05, hut.z + hut.d / 2 + 0.02),
      // a flagpole on its plinth, and a bench under the windows
      box(PAINT, 0.7, 0.3, 0.7, 4.6, 0.15, -2.6),
      cyl(POLE, 0.035, 0.045, 6.4, 4.6, 3.5, -2.6, 10),
      box(FLAG, 1.3, 0.8, 0.02, 5.28, 6.2, -2.6),
      box(DOOR, 2.4, 0.06, 0.34, 1.4, 0.44, hut.z + hut.d / 2 + 0.3),
    );
    for (const x of [-1.2, 0.6, 2.4, 4.0]) root.add(box(GLASS, 1.0, 0.8, 0.05, hut.x + x - 1, 1.7, hut.z + hut.d / 2 + 0.02));
    for (const x of [0.4, 2.4]) root.add(box(DOOR, 0.08, 0.44, 0.3, x, 0.22, hut.z + hut.d / 2 + 0.3));
    this.solid(hut.x, hut.z, hut.w, hut.h, hut.d);
    this.solid(4.6, -2.6, 0.7, 0.3, 0.7);
    root.add(group());
  }
}

/** Where the recruits stand, left to right as the sergeant sees them, and where he stands to face them. */
const LINE = ['rue', 'pim', 'odd', 'kell'] as const, X0 = -1.7, GAP = 1.15, FRONT = 2.5;
const HALF = Math.PI / 2;

const vec = () => new THREE.Vector3();
const eyes = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.eyes(o).setY(o.y + up))(vec());
const bone = (who: string, name: BoneName, up = 0): Place => ((o) => (s: Show) => s.who[who].actor.bone(name, o).setY(o.y + up))(vec());
type Frame = NonNullable<Shot['frame']>;
const close = (who: string, opts?: Parameters<typeof closeUp>[1]): Frame => (s, out) => clearView(s.cast, closeUp(s.who[who].body, opts, out));
const past = (of: string, on: string, opts?: Parameters<typeof overShoulder>[2]): Frame => (s, out) => overShoulder(s.who[of].body, s.who[on].body, opts, out);
const both = (a: string, b: string, opts?: Parameters<typeof twoShot>[2]): Frame => (s, out) => clearView(s.cast, twoShot(s.who[a].body, s.who[b].body, opts, out));

export function drill(_set: Square): Staged {
  const B = (s: Show, who: string) => s.who[who].body;
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(s.who[who].actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: { part?: GesturePart; loop?: boolean; fade?: number; mirror?: boolean; hold?: number; then?: () => void } = {}) => B(s, who).gesture(name, opts);
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => B(s, who).watch(typeof on === 'string' ? B(s, on) : on, { firm });
  /** The squad but for the one who is late. */
  const sharp = LINE.filter((n) => n !== 'pim');
  let show: Show | null = null;
  const boots: Sight = ((o) => () => show!.who.pim.actor.bone('LeftFoot', o))(vec());

  const begin = (s: Show) => {
    show = s;
    s.cast.reset();
    for (const p of Object.values(s.who)) {
      const e = p.actor.flex.expression;
      p.actor.flex.gesture(null, { fade: 0 });
      e.face = null;
      e.amount = 1;
    }
    LINE.forEach((who, i) => B(s, who).place(X0 + i * GAP, 0, 0).stand('StandEasy', 0));
    B(s, 'brandt').place(5.2, FRONT, -HALF).stand('Stand', 0);
    s.who.brandt.actor.flex.expression.mood = 'stern';
    gesture(s, 'pim', 'LookAround', { loop: true, fade: 0 });
  };

  // The scene goes by what its people do: each part is begun by the end of the one before (he is there, they have
  // turned), and within a part things follow at their own short distances. Only the opening is on the clock.
  type Part = (s: Show) => void;
  const part = (steps: [number, Part][]): Part => (s) => steps.forEach(([dt, run]) => (dt > 0 ? s.wait(dt, () => run(s)) : run(s)));

  const march: Part = part([
    [0, (s) => (s.speak('brandt', 'At the double… MARCH!'), s.cut({ name: 'at the double', from: [3.6, 1.7, 5.4], at: [-1.6, 1.1, 0.4], fov: 38, to: { at: [-5, 1.1, 0.6] }, over: 5 }))],
    // (in file, each as far behind the one ahead as they stood apart; the last one late off the mark, and catching up)
    [1.2, (s) => LINE.forEach((who, i) => who !== 'pim' && B(s, who).goTo(-12 + i * GAP, 0, { pace: 'Jog', straight: true, care: 0 }))],
    [1.5, (s) => (B(s, 'brandt').stand('HandsOnHips'), watch(s, 'brandt', 'pim'))],
    [2.0, (s) => (B(s, 'pim').goTo(-12 + GAP, 0, { pace: 'Run', straight: true, care: 0 }), face(s, 'pim', 'effort'))],
    [4.8, (s) => s.cut({ name: 'eight weeks', frame: close('brandt', { size: 'bust', side: 24 }) })],
    [5.2, (s) => (s.speak('brandt', 'Eight weeks.'), face(s, 'brandt', 'tired', 0.7))],
    [7.0, (s) => (gesture(s, 'brandt', 'ShakeHead'), face(s, 'brandt', 'smile', 0.5))],
  ]);
  const turn: Part = part([
    [0, (s) => (s.speak('brandt', 'Squad! Right… FACE!'), s.cut({ name: 'right face', from: [2.8, 1.6, 4.8], at: [-0.1, 1.2, 0], fov: 32 }))],
    [1.3, (s) => sharp.forEach((who) => B(s, who).turnTo(-HALF))],
    // (the other right: nose to nose with the one beside him)
    [1.35, (s) => B(s, 'pim').turnTo(HALF)],
    [2.7, (s) => (watch(s, 'odd', 'pim'), watch(s, 'pim', 'odd'), face(s, 'pim', 'smile', 0.5), face(s, 'odd', 'stern'), s.cut({ name: 'nose to nose', frame: both('pim', 'odd', { fov: 26 }) }))],
    [3.8, (s) => gesture(s, 'odd', 'ShakeHead')],
    [4.8, (s) => (face(s, 'pim', 'worried'), watch(s, 'pim', null), B(s, 'pim').turnTo(-HALF, () => (face(s, 'pim', null), watch(s, 'odd', null), face(s, 'odd', null), s.wait(1.6, () => march(s)))))],
    [5.0, (s) => gesture(s, 'brandt', 'ShakeHead')],
  ]);
  // (a salute is held until it is returned: the squad's until the sergeant's hand comes down)
  const HELD = 0.8, down = (s: Show, who: string) => gesture(s, who, null, { part: 'both', fade: 0.3 });
  const salute: Part = part([
    [0, (s) => (s.speak('brandt', 'Squad! Sa-LUTE!'), s.cut({ name: 'salute', from: [3.6, 1.55, 4.9], at: [-0.2, 1.3, 0.2], fov: 34 }))],
    [0.9, (s) => sharp.forEach((who) => gesture(s, who, 'Salute', { hold: HELD }))],
    // (with the wrong hand)
    [1.0, (s) => gesture(s, 'pim', 'Salute', { hold: HELD, mirror: true })],
    [1.5, (s) => gesture(s, 'brandt', 'Salute', { hold: HELD })],
    [2.3, (s) => (watch(s, 'brandt', 'pim', true), face(s, 'brandt', 'doubt'), s.cut({ name: 'the wrong hand', frame: close('pim', { size: 'waist', side: -24 }) }))],
    [3.8, (s) => (s.speak('brandt', 'Other hand, Pim.'), s.cut({ name: 'Brandt waits', frame: close('brandt', { size: 'bust', side: -20 }) }))],
    [5.0, (s) => (down(s, 'pim'), face(s, 'pim', 'worried', 0.6), s.cut({ name: 'the right hand', frame: close('pim', { size: 'waist', side: 24 }) }))],
    [5.5, (s) => gesture(s, 'pim', 'Salute', { hold: HELD })],
    [7.0, (s) => (down(s, 'brandt'), s.cut({ name: 'and down', from: [3.6, 1.55, 4.9], at: [-0.2, 1.3, 0.2], fov: 34 }))],
    [7.4, (s) => LINE.forEach((who) => down(s, who))],
    [8.6, (s) => (face(s, 'pim', null), face(s, 'brandt', null), watch(s, 'brandt', null), turn(s))],
  ]);
  /** Before the one whose boots are wrong. */
  const inspect: Part = part([
    [0, (s) => (watch(s, 'brandt', boots, true), s.cut({ name: 'the boots', from: [X0 + GAP + 1.5, 0.45, 1.7], at: bone('pim', 'LeftFoot', 0.1), fov: 26 }))],
    [0.9, (s) => s.speak('brandt', 'Recruit. Your boots.')],
    [2.2, (s) => (watch(s, 'pim', boots), face(s, 'pim', 'curious'), s.cut({ name: 'Pim', frame: past('brandt', 'pim', { size: 'bust' }) }))],
    [3.5, (s) => (watch(s, 'pim', 'brandt'), face(s, 'pim', 'smile', 0.6), s.speak('pim', 'Yes, Sergeant. One on each foot, Sergeant.'))],
    [4.0, (s) => watch(s, 'brandt', 'pim', true)],
    [6.3, (s) => (s.speak('brandt', 'The OTHER foot. Each.'), s.cut({ name: 'Brandt', frame: past('pim', 'brandt', { size: 'bust' }) }))],
    [8.0, (s) => (watch(s, 'pim', boots), face(s, 'pim', 'worried'), s.cut({ name: 'Pim looks', frame: close('pim', { size: 'full', side: 62 }) }))],
    [9.1, (s) => (s.speak('pim', '…Oh.'), watch(s, 'odd', 'pim'), face(s, 'odd', 'smug', 0.7))],
    [10.0, (s) => (gesture(s, 'brandt', 'Facepalm'), watch(s, 'brandt', null), s.cut({ name: 'the sergeant despairs', frame: both('brandt', 'pim', { fov: 30 }) }))],
    [12.4, (s) => (watch(s, 'pim', null), watch(s, 'odd', null), face(s, 'odd', null), face(s, 'pim', null), B(s, 'brandt').goTo(0, FRONT, { face: Math.PI, then: () => salute(s) }))],
  ]);
  /** He is there: the squad is called to attention. */
  const attention: Part = part([
    [0, (s) => (s.speak('brandt', 'Squad! Atten-SHUN!'), s.cut({ name: 'attention', from: [-3.6, 1.35, 3.0], at: [0.3, 1.25, 0], fov: 30, to: { from: [-3.2, 1.35, 2.6] } }))],
    [0.75, (s) => sharp.forEach((who) => (B(s, who).stand('Stand', 0.14), watch(s, who, null)))],
    // (one of them has not been listening)
    [1.5, (s) => (gesture(s, 'pim', null), B(s, 'pim').play('Startled', { then: () => B(s, 'pim').stand('Stand', 0.2) }), face(s, 'pim', 'surprise'))],
    [2.0, (s) => watch(s, 'brandt', 'pim', true)],
    [3.6, (s) => (face(s, 'pim', null), s.cut({ name: 'down the line', from: [3.9, 1.5, 2.4], at: eyes('brandt', -0.25), fov: 30, lag: 0.4 }), B(s, 'brandt').goTo(X0 + GAP, 1.25, { pace: 0.9, face: Math.PI, then: () => inspect(s) }))],
  ]);

  const sheet: Cue[] = [
    shot(0, { name: 'the square', from: [5.4, 2.3, 8.6], at: [0.4, 1.0, 0.6], fov: 36, to: { from: [4.6, 1.9, 7.4] } }),
    at(0.4, (s) => B(s, 'brandt').goTo(0, FRONT, { face: Math.PI, then: () => attention(s) })),
    at(1.0, (s) => gesture(s, 'odd', 'Yawn', { loop: false })),
    at(2.4, (s) => sharp.forEach((who) => watch(s, who, 'brandt'))),
  ];
  return { length: 54, sheet, begin };
}
