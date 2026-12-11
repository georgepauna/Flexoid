// A scene on two roofs at night and in the street below: a courier, two of the night watch, and a telephone that
// rings. It is here for what a scene asks of ground at several heights: a run that leaps a gap in stride, one who
// stops at the edge instead, the way down by what there is to drop onto, and a thing handed over at the end of it.
import * as THREE from 'three';
import type { ClipName, FaceName, FlexoidConfig, GestureOptions, Sight } from '../../src';
import { handled } from '../../src';
import { at, Cue, Place, say, shot, Show } from './cues';
import type { Staged } from './scenes';
import { box, cyl, floor, group, lit, mat, StageSet } from './set';

const watch_ = (c: FlexoidConfig): FlexoidConfig => ({ ...c, parts: { hat: { id: 'utilitycap', colors: { main: '#27303c' } }, top: { id: 'hivis' }, bottom: { id: 'slacks', colors: { main: '#27303c' } }, boots: 'workboots', hip: 'flashlight', belt: 'utility', ...c.parts } });
export const ROOFS_CAST: Record<string, FlexoidConfig> = {
  // the courier: light, quick, and expected somewhere else
  vesper: { features: 'fine', build: 'athletic', frame: 'feminine', body: { height: 1.7 }, colors: { skin: '#b9825c', hair: '#1d1512', eyes: '#3a2a20' }, face: { lashes: 'full' }, parts: { hair: 'ponytail', top: { id: 'bomber', colors: { main: '#2f6f6a' } }, bottom: { id: 'joggers', colors: { main: '#33363d' } }, boots: { id: 'runner', colors: { main: '#d8d2c4' } }, back: 'messenger', gloves: 'fingerless' } },
  // the night watch: one who runs, and one who has run before
  finch: watch_({ features: 'long', build: 'slight', body: { height: 1.8 }, colors: { skin: '#e2bc9c', hair: '#a06a3a', eyes: '#4a6a7a' }, face: { lines: 'none' }, parts: { hair: 'short' } }),
  holt: watch_({ features: 'heavy', build: 'heavy', body: { height: 1.86 }, colors: { skin: '#a8765a', hair: '#3a332c', eyes: '#3a2a20' }, face: { lines: 'heavy', brows: 'thick' }, parts: { hair: 'buzz', beard: 'moustache' } }),
};
export const ROOFS_NAMES: Record<string, string> = { vesper: 'Vesper', finch: 'Finch', holt: 'Holt', street: 'In the street' };

/** The roofs and what is below them, along x: how high each is, and from where to where. The alley is between the first two. */
export const TOPS: { name: string; from: number; to: number; y: number }[] = [
  { name: 'first roof', from: -11, to: -1.2, y: 4.5 },
  { name: 'second roof', from: 1.2, to: 7, y: 4.5 },
  { name: 'shed', from: 7, to: 9.6, y: 3.0 },
  { name: 'crates', from: 9.6, to: 11.6, y: 1.5 },
];
const DEEP = 3, BOX = { x: 14.4, z: -1.2 };

const BRICK = mat('#5a4650'), BRICKDARK = mat('#40343e'), TAR = mat('#2e3038'), STONE = mat('#55575e'), TIN = mat('#5a6a72', 0.5, 0.4), WOOD = mat('#7a5c3a'), RED = mat('#9a2f2a'), GLASS = mat('#9fc0cc', 0.3), BLACK = mat('#1c1d21', 0.5);
const WINDOW = lit('#f0c36a', 0.9), DIM = lit('#8fa3c8', 0.35);

export class Roofs extends StageSet {
  /** The handset of the telephone in the street, on its hook; and the lamp of the box, which shows that it rings. */
  readonly handset = group();
  readonly lamp = box(lit('#f6d37a', 0.4), 0.7, 0.12, 0.7, BOX.x, 2.34, BOX.z);

  constructor() {
    super();
    const root = this.root;
    this.sky = '#1a2136';
    this.light = 0.62;
    // the ground is the top of whatever is there, to whoever is up there; to one who is below, it is a wall
    const top = (x: number, z: number) => (Math.abs(z) <= DEEP ? TOPS.find((t) => x >= t.from && x <= t.to)?.y ?? 0 : 0);
    this.ground = { ground: (x, z, from) => ((y) => (from !== undefined && y > from + 0.45 ? 0 : y))(top(x, z)) };
    root.add(floor(STONE, 60, 40, 2, 0, 4));
    for (const t of TOPS) {
      const w = t.to - t.from, mid = (t.from + t.to) / 2, roof = t.y > 4, m = t.name === 'shed' ? TIN : t.name === 'crates' ? WOOD : BRICK;
      root.add(box(m, w, t.y, DEEP * 2, mid, t.y / 2, 0));
      this.solid(mid, 0, w, t.y, DEEP * 2);
      if (!roof) continue;
      // tar on top, a low wall round it but for where the roofs face each other, and lit windows to the street
      root.add(floor(TAR, w - 0.3, DEEP * 2 - 0.3, mid, t.y + 0.004, 0));
      for (const sz of [-1, 1]) root.add(box(BRICKDARK, w, 0.3, 0.16, mid, t.y + 0.15, sz * (DEEP - 0.08)));
      for (let x = t.from + 1.1; x < t.to - 0.6; x += 1.9) for (const y of [1.4, 3.1]) root.add(box((Math.round(x * 3 + y) & 3) === 0 ? DIM : WINDOW, 0.8, 1.0, 0.04, x, y, DEEP + 0.02));
    }
    // the far end of the first roof is walled, and has the head of the stair on it
    root.add(box(BRICKDARK, 0.16, 0.3, DEEP * 2, -10.92, 4.65, 0), box(BRICK, 1.7, 2.2, 1.9, -9.4, 5.6, -1.6), box(TAR, 1.9, 0.12, 2.1, -9.4, 6.76, -1.6), box(BLACK, 0.05, 1.9, 0.9, -8.53, 5.45, -1.6));
    this.solid(-9.4, -1.6, 1.7, 2.2, 1.9, 0, 4.5);
    // a chimney on each, and a water tank on the second
    root.add(box(BRICKDARK, 0.7, 1.3, 0.7, -5.5, 5.15, -2.2), box(BRICKDARK, 0.7, 1.1, 0.7, 4.2, 5.05, 2.1), cyl(TIN, 0.8, 0.8, 1.3, 3.0, 5.6, -1.9, 12), cyl(TIN, 0.1, 0.85, 0.4, 3.0, 6.45, -1.9, 12));
    this.solid(-5.5, -2.2, 0.7, 1.3, 0.7, 0, 4.5);
    this.solid(4.2, 2.1, 0.7, 1.1, 0.7, 0, 4.5);
    this.solid(3.0, -1.9, 1.6, 1.7, 1.6, 0, 4.5);
    // the telephone box in the street: four posts, a roof with a lamp in it, the telephone on its back wall
    const B = BOX;
    for (const [dx, dz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) root.add(box(RED, 0.08, 2.3, 0.08, B.x + dx, 1.15, B.z + dz));
    root.add(box(RED, 0.95, 0.14, 0.95, B.x, 2.44, B.z), this.lamp, box(RED, 0.84, 2.3, 0.05, B.x, 1.15, B.z - 0.44), box(GLASS, 0.05, 1.5, 0.76, B.x + 0.44, 1.35, B.z), box(BLACK, 0.3, 0.42, 0.12, B.x, 1.38, B.z - 0.36), box(mat('#c8c2b4'), 0.16, 0.16, 0.02, B.x, 1.34, B.z - 0.295));
    this.solid(B.x, B.z - 0.44, 0.9, 2.3, 0.1);
    this.solid(B.x + 0.44, B.z, 0.1, 2.3, 0.9);
    // the handset: taken round its middle, its ends to the ear and the mouth
    this.handset.add(cyl(BLACK, 0.016, 0.016, 0.17, 0, 0, 0, 8), box(BLACK, 0.045, 0.03, 0.05, 0, 0.085, 0.012), box(BLACK, 0.045, 0.03, 0.05, 0, -0.085, 0.012));
    handled(this.handset, { grasps: [{ handle: [0, 0, 0], thick: 0.018, either: true, round: true }] });
    this.home(this.handset, root, new THREE.Vector3(B.x - 0.21, 1.4, B.z - 0.27));
    // a lamp post, so that the street is somewhere
    root.add(cyl(BLACK, 0.05, 0.07, 3.6, 18.5, 1.8, 1.0, 8), box(lit('#f6d9a0', 1.2), 0.3, 0.12, 0.3, 18.5, 3.62, 1.0));
    this.reset();
  }

  ring(on: boolean): void {
    (this.lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 1.8 : 0.4;
  }

  override reset(): void {
    super.reset();
    this.ring(false);
  }
}

const HALF = Math.PI / 2;
const vec = () => new THREE.Vector3();
const eyes = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.eyes(o).setY(o.y + up))(vec());

export function roofs(set: Roofs): Staged {
  const B = (s: Show, who: string) => s.who[who].body;
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(s.who[who].actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: GestureOptions & { mirror?: boolean; then?: () => void } = {}) => B(s, who).gesture(name, opts);
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => B(s, who).watch(typeof on === 'string' ? B(s, on) : on, { firm });
  /** Where one stands to use the telephone, and where the one who is handed it stands. */
  const AT = { x: BOX.x - 0.08, z: BOX.z + 0.2 }, BY = { x: BOX.x - 0.95, z: BOX.z + 0.75 };
  let ringing = false;

  const begin = (s: Show) => {
    s.cast.reset();
    set.reset();
    for (const p of Object.values(s.who)) {
      const e = p.actor.flex.expression;
      p.actor.flex.gesture(null, { fade: 0 });
      e.face = null;
      e.amount = 1;
    }
    B(s, 'vesper').place(-5.2, 1.4, HALF * 0.4).stand('Idle', 0);
    B(s, 'finch').place(-9.9, 0.4, HALF);
    B(s, 'holt').place(-10.4, -0.1, HALF);
    watch(s, 'vesper', new THREE.Vector3(BOX.x, 2, BOX.z));
    s.who.vesper.actor.flex.expression.mood = 'calm';
    s.who.holt.actor.flex.expression.mood = 'stern';
    // the telephone rings until it is answered: its lamp goes with it
    ringing = true;
    const ring = () => ringing && (set.ring(true), s.wait(0.5, () => (set.ring(false), s.wait(0.7, ring))));
    ring();
    said = there = false;
    // each leap is cut to as it is pushed off for; and when the second of them is over, she goes on
    s.hear((e, who) => {
      if (e.kind === 'leapt' && who === 'vesper') s.cut({ name: 'the leap', from: [0.3, 5.5, 6.4], at: [0, 5.3, 0], fov: 40 });
      if (e.kind === 'leapt' && who === 'finch') s.cut({ name: 'and Finch', from: [5.2, 5.7, 2.4], at: [-0.2, 5.3, 0.2], fov: 44 }), descend(s);
    });
  };

  type Part = (s: Show) => void;
  const part = (steps: [number, Part][]): Part => (s) => steps.forEach(([dt, run]) => (dt > 0 ? s.wait(dt, () => run(s)) : run(s)));

  // ---- 4. the call ----
  const handed: Part = part([
    [0, (s) => (gesture(s, 'finch', 'Phone', { loop: true }), watch(s, 'finch', null), face(s, 'finch', 'curious'), B(s, 'vesper').goTo(21, 2.5, { straight: true }), s.cut({ name: 'Finch listens', from: [BOX.x - 1.0, 1.5, BOX.z + 2.9], at: eyes('finch', -0.1), fov: 26 }))],
    [0.6, (s) => B(s, 'finch').turnTo(0.25)],
    [1.8, (s) => (s.speak('finch', 'Hello? …Mum?'), face(s, 'finch', 'surprise', 0.8))],
    [4.2, (s) => (s.speak('finch', 'No. No, I am at work.'), face(s, 'finch', 'worried', 0.6), B(s, 'holt').place(9.2, 4.6, HALF).goTo(BY.x - 0.9, BY.z + 1.3, { pace: 'Jog', face: B(s, 'finch') }))],
    [7.0, (s) => (s.cut({ name: 'the street', from: [BOX.x - 2.2, 1.5, BOX.z + 6.4], at: [BOX.x - 0.6, 1.15, BOX.z + 0.8], fov: 34 }), gesture(s, 'holt', 'Tired', { loop: true }), face(s, 'holt', 'tired'))],
    [8.2, (s) => (s.speak('holt', 'Where… is she?'), watch(s, 'holt', 'finch'))],
    [10.2, (s) => (s.speak('finch', 'She says to be home by ten.'), watch(s, 'finch', 'holt'), face(s, 'finch', 'sad', 0.5))],
  ]);
  // (she has had her say, and he has got there: whichever is the later begins it)
  let said = false, there = false;
  const meet = (s: Show) => said && there && caught(s);
  const call: Part = part([
    [0.3, (s) => ((ringing = false), set.ring(false), s.cut({ name: 'the box', from: [BOX.x - 1.5, 1.5, BOX.z + 3.0], at: [BOX.x - 0.2, 1.3, BOX.z + 0.1], fov: 34 }), B(s, 'vesper').take('R', set.handset, { ease: 0.5, then: () => (gesture(s, 'vesper', 'Phone', { loop: true }), watch(s, 'vesper', null)) }))],
    [2.2, (s) => s.speak('vesper', "It's done. Yes. Two of them, on my heels.")],
    [5.2, (s) => (B(s, 'vesper').turnTo(-1.0), face(s, 'vesper', 'smile', 0.6), s.speak('vesper', 'One. The other took the stairs.'))],
    [7.6, (s) => ((said = true), meet(s))],
  ]);
  const caught: Part = part([
    [0, (s) => (watch(s, 'vesper', 'finch'), B(s, 'vesper').turnTo(B(s, 'finch')), s.cut({ name: 'out of breath', from: [BOX.x + 1.2, 1.45, BOX.z + 2.9], at: eyes('finch', -0.2), fov: 30 }))],
    [1.0, (s) => s.speak('finch', 'You… are… coming… with…')],
    [3.4, (s) => (gesture(s, 'vesper', null), s.cut({ name: 'for you', from: [BOX.x - 1.4, 1.45, BOX.z + 3.1], at: [BOX.x - 0.5, 1.3, BOX.z + 0.5], fov: 30 }))],
    [3.8, (s) => (s.speak('vesper', "It's for you."), gesture(s, 'finch', null), B(s, 'vesper').give('R', B(s, 'finch'), { hand: 'R', ease: 0.55, then: () => handed(s), fail: () => handed(s) }))],
  ]);
  // ---- 3. down to the street: she by what there is to drop onto, he after her when he has looked at it ----
  const descend: Part = part([
    [1.5, (s) => (watch(s, 'vesper', null), s.cut({ name: 'the way down', from: [13.6, 2.6, 6.8], at: [9.6, 2.3, 0], fov: 42 }), B(s, 'vesper').goTo(AT.x, AT.z, { pace: 'Jog', straight: true, face: Math.PI, then: () => call(s) }))],
  ]);
  const after: Part = part([
    [0.2, (s) => (watch(s, 'finch', new THREE.Vector3(10.5, 1.5, 0)), face(s, 'finch', 'worried'))],
    [1.4, (s) => (s.speak('finch', 'Oh, come on.'), s.cut({ name: 'Finch at the edge', from: [8.4, 5.3, 3.4], at: eyes('finch', -0.3), fov: 36 }))],
    [3.4, (s) => (face(s, 'finch', 'effort'), watch(s, 'finch', null), s.cut({ name: 'after her', from: [13.6, 2.6, 6.8], at: [9.6, 2.3, 0], fov: 42 }), B(s, 'finch').goTo(BY.x, BY.z, { pace: 'Jog', straight: true, face: B(s, 'vesper'), then: () => ((there = true), gesture(s, 'finch', 'Tired', { loop: true }), face(s, 'finch', 'tired'), watch(s, 'finch', 'vesper'), meet(s)) }))],
  ]);
  // ---- 2. the gap: one of the watch stops at it, the other goes back for a run at it ----
  const balk: Part = part([
    [0.2, (s) => (watch(s, 'holt', new THREE.Vector3(0, 0, 0)), watch(s, 'finch', new THREE.Vector3(0, 0, 0)), s.cut({ name: 'the edge', from: [0.9, 5.5, 2.6], at: [-2.6, 5.5, 0.1], fov: 40 }), face(s, 'holt', 'worried'))],
    [1.8, (s) => (s.speak('holt', "I'll take the stairs."), watch(s, 'holt', 'finch'), watch(s, 'finch', 'holt'))],
    [3.6, (s) => (watch(s, 'holt', null), B(s, 'holt').goTo(-9.7, 0.5, { pace: 'Jog' }), watch(s, 'finch', 'vesper'), face(s, 'finch', 'focus'), B(s, 'finch').goTo(-5.6, 0.2, { pace: 'Jog', straight: true, face: HALF, then: () => B(s, 'finch').goTo(5.2, 0.2, { pace: 'Sprint', straight: true, then: () => after(s) }) }))],
    [4.4, (s) => s.cut({ name: 'a run at it', from: [2.6, 5.6, 4.4], at: [-2.2, 5.2, 0], fov: 46 })],
  ]);
  const run: Part = part([
    [0, (s) => (s.speak('vesper', 'No.'), face(s, 'vesper', 'smug'))],
    [0.9, (s) => (watch(s, 'vesper', null), face(s, 'vesper', 'focus'), B(s, 'vesper').goTo(5.6, -0.3, { pace: 'Sprint', straight: true, then: () => (B(s, 'vesper').turnTo(-HALF), watch(s, 'vesper', 'finch'), face(s, 'vesper', 'smile', 0.5)) }), s.cut({ name: 'she runs', from: [-1.2, 5.4, 6.6], at: eyes('vesper', -0.5), fov: 44, lag: 0.25 }))],
    [1.3, (s) => (s.speak('holt', 'Oi!'), B(s, 'holt').goTo(-2.5, -0.5, { pace: 'Run', straight: true, face: HALF, then: () => balk(s) }), B(s, 'finch').goTo(-2.4, 0.7, { pace: 'Run', straight: true, face: HALF }))],
  ]);
  // ---- 1. the roof ----
  const out: Part = part([
    [0, (s) => (B(s, 'holt').goTo(-8.0, -0.2, { pace: 'Jog', straight: true, face: HALF, then: () => stay(s) }), B(s, 'finch').goTo(-8.3, 0.9, { pace: 'Jog', straight: true, face: HALF }))],
    [0.4, (s) => s.cut({ name: 'the watch', from: [-4.6, 5.9, 3.1], at: [-8.6, 5.6, 0], fov: 38 })],
  ]);
  const stay: Part = part([
    [0, (s) => (s.speak('holt', 'You! Stay where you are!'), gesture(s, 'holt', 'Point', { hold: 0.6 }), watch(s, 'holt', 'vesper'), watch(s, 'finch', 'vesper'), B(s, 'vesper').turnTo(B(s, 'holt')), watch(s, 'vesper', 'holt'))],
    [2.2, (s) => (s.cut({ name: 'she looks at the gap', from: [-2.2, 5.8, 0.5], at: eyes('vesper', -0.1), fov: 30 }), watch(s, 'vesper', new THREE.Vector3(2.5, 4.6, 0)), B(s, 'vesper').turnTo(HALF))],
    [4.2, (s) => (watch(s, 'vesper', 'holt'), gesture(s, 'holt', null), run(s))],
  ]);

  const sheet: Cue[] = [
    shot(0, { name: 'the roofs', from: [3.5, 7.2, 13], at: [1, 3.4, 0], fov: 44, to: { from: [-1.5, 6.3, 8.5], at: [-2.6, 5.0, 0.6] }, over: 5 }),
    say(1.2, 'street', '(a telephone rings)', 1.6),
    at(3.6, (s) => out(s)),
  ];
  return { length: 60, sheet, begin };
}
