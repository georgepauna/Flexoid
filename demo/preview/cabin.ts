// A scene in an airliner's cabin: the safety demonstration before take-off. It is here for what a scene asks of hands
// that show things: two halves of a belt brought together by their ends, arms that point at what is out of reach, a
// mask held to the face for as long as it takes to say so, and people in their seats who watch, copy, or do neither.
import * as THREE from 'three';
import type { BoneName, ClipName, FaceName, FlexoidConfig, GestureOptions, Sight } from '../../src';
import { handled, hanging } from '../../src';
import { at, Cue, Place, Player, say, Shot, shot, Show } from './cues';
import type { Staged } from './scenes';
import { box, cyl, floor, group, lit, mat, StageSet, wall } from './set';

const crew = (c: FlexoidConfig): FlexoidConfig => ({ ...c, parts: { top: { id: 'jacket', colors: { main: '#27406b' } }, neck: { id: 'scarf', colors: { main: '#c8452f' } }, boots: { id: 'lowshoes', colors: { main: '#1c1a1a' } }, ...c.parts } });
export const CABIN_CAST: Record<string, FlexoidConfig> = {
  // at the front, showing how it is done
  mara: crew({ features: 'heart', build: 'slight', frame: 'feminine', body: { height: 1.7 }, colors: { skin: '#c99672', hair: '#2a1a14', eyes: '#3a2a20' }, face: { lashes: 'full', mouth: 'smile' }, parts: { hair: 'bun', bottom: { id: 'skirt', colors: { main: '#27406b' } } } }),
  // down the aisle, seeing who listens
  jules: crew({ features: 'long', build: 'average', body: { height: 1.82 }, colors: { skin: '#e2b896', hair: '#5a3a22', eyes: '#4a6a7a' }, face: { lines: 'light' }, parts: { hair: 'short', bottom: { id: 'slacks', colors: { main: '#27406b' } } } }),
  // who has never flown, and means to do all of it right
  ned: { features: 'round', build: 'average', body: { height: 1.74 }, colors: { skin: '#e6c1a2', hair: '#8a6a3a', eyes: '#5a6a4a' }, face: { eyes: 'round', lines: 'light' }, parts: { hair: 'balding', glasses: 'round', top: { id: 'shirt', colors: { main: '#b8c4a8' } }, neck: { id: 'bowtie', colors: { main: '#7a3b2a' } }, bottom: 'slacks', boots: 'oxfords' } },
  // who has flown too often
  gus: { features: 'heavy', build: 'heavy', body: { height: 1.86 }, colors: { skin: '#b98562', hair: '#4a4038', eyes: '#3a2a20' }, face: { stubble: 'heavy', lines: 'heavy' }, parts: { hair: 'buzz', top: { id: 'suit', colors: { main: '#4a4a50', tie: '#3a5a6a' } }, bottom: { id: 'slacks', colors: { main: '#4a4a50' } }, boots: 'oxfords' } },
  // with something to finish reading
  ivy: { features: 'fine', build: 'slight', frame: 'feminine', body: { height: 1.68 }, colors: { skin: '#8a5a3c', hair: '#15100e', eyes: '#3a2a20' }, face: { lashes: 'full', lines: 'none' }, parts: { hair: 'afro', top: { id: 'hoodie', colors: { main: '#c9a53a' } }, bottom: 'jeans', boots: 'sneakers', hat: 'headphones' } },
  // on his first trip alone
  bo: { features: 'round', build: 'slight', body: { height: 1.34 }, colors: { skin: '#e8c4a4', hair: '#c9762e', eyes: '#4a6a3a' }, face: { eyes: 'round', lines: 'none' }, parts: { hair: 'spiky', top: { id: 'tee', colors: { main: '#c8452f' } }, bottom: 'shorts', boots: 'sneakers' } },
  // who brought a book
  nan: { features: 'fine', build: 'average', frame: 'feminine', body: { height: 1.6 }, colors: { skin: '#e2c0a8', hair: '#c8c4bc', eyes: '#5a6a7a' }, face: { lines: 'heavy' }, parts: { hair: 'bob', glasses: 'square', top: { id: 'longsleeve', colors: { main: '#8a6a8c' } }, neck: 'necklace', bottom: 'longskirt', boots: 'lowshoes' } },
};
export const CABIN_NAMES: Record<string, string> = { mara: 'Mara', jules: 'Jules', ned: 'Ned', gus: 'Gus', ivy: 'Ivy', bo: 'Bo', nan: 'Nan', cabin: 'Cabin' };

/** The cabin: half its width, its height, where the rows are (the middle of each seat's place, front to back) and the seats across. */
export const CABIN = { x: 1.5, h: 2.1, rows: [0.3, -0.55, -1.4, -2.25], seats: [-1.05, -0.55, 0.55, 1.05], front: 3.3, back: -3.6, counter: { x: 0.95, z: 1.95, w: 0.9, d: 1.3, h: 1.05 } };
/** Who sits where: the row, and the seat across. */
const PLACES: Record<string, [row: number, seat: number]> = { ned: [0, 1], gus: [0, 2], ivy: [1, 2], bo: [2, 1], nan: [2, 2] };

const CARPET = mat('#3a4a6a'), PANEL = mat('#e4e2dc'), TRIM = mat('#c8c6be'), SEAT = mat('#3f5f8a'), SEATDARK = mat('#2f4868'), GREY = mat('#8a9098', 0.5, 0.3), STRAP = mat('#5a5f66'), STEEL = mat('#c2c8ce', 0.35, 0.8);
const YELLOW = mat('#e8b92e'), RED = mat('#c8382c'), CLEAR = mat('#f1ead0', 0.4), CURTAIN = mat('#6a2f3a'), BLACK = mat('#22252a', 0.5);

/** How a half of the belt lies on a counter: flat, its end to the tail, along the arm of whoever stands by it to take it. */
const LYING = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));

export class Cabin extends StageSet {
  /** The two halves of a belt, the mask and the vest that are shown, and where they lie when nobody has them. */
  readonly buckle = group();
  readonly tongue = group();
  readonly mask = group();
  readonly vest = group();
  readonly phone = group();
  /** The top of the buckle, on its hinge: lifted, the belt comes apart. */
  readonly flap = group();
  readonly lamp = box(lit('#f2a23a', 0), 0.3, 0.07, 0.02, 0, CABIN.h - 0.2, CABIN.front - 0.02);
  /** Where the mask hangs once it has dropped, and where it is kept. */
  readonly maskUp = new THREE.Vector3(0.05, CABIN.h - 0.12, 1.42);
  readonly maskDown = new THREE.Vector3(0.05, 1.56, 1.42);
  private seats: THREE.Object3D[] = [];

  constructor() {
    super();
    const C = CABIN, root = this.root, len = C.front - C.back, mid = (C.front + C.back) / 2;
    this.sky = '#aebfd0';
    root.add(
      floor(CARPET, C.x * 2, len, 0, 0, mid),
      wall(PANEL, len, C.h, -C.x, C.h / 2, mid, Math.PI / 2),
      wall(PANEL, len, C.h, C.x, C.h / 2, mid, -Math.PI / 2),
      wall(PANEL, C.x * 2, C.h, 0, C.h / 2, C.back, 0),
      // the bulkhead at the front, with its doorway and curtain
      wall(PANEL, C.x - 0.45, C.h, -(C.x + 0.45) / 2, C.h / 2, C.front, Math.PI),
      wall(PANEL, C.x - 0.45, C.h, (C.x + 0.45) / 2, C.h / 2, C.front, Math.PI),
      box(CURTAIN, 0.9, 2.0, 0.03, 0, 1.0, C.front + 0.05),
      this.lamp,
    );
    const ceiling = wall(PANEL, C.x * 2, len, 0, C.h, mid, 0);
    ceiling.rotation.x = Math.PI / 2;
    root.add(ceiling);
    for (const sx of [-1, 1]) {
      // the bins overhead, the strip of lights and vents under them, the windows
      root.add(box(TRIM, 0.62, 0.36, len - 0.4, sx * (C.x - 0.31), C.h - 0.2, mid), box(GREY, 0.5, 0.03, len - 0.6, sx * (C.x - 0.36), C.h - 0.395, mid));
      for (const z of C.rows) root.add(box(lit('#dfeefa', 0.5), 0.02, 0.34, 0.26, sx * (C.x - 0.011), 1.18, z + 0.1));
      // the counters by the door at the front
      const K = C.counter;
      root.add(box(TRIM, K.w, K.h - 0.03, K.d, sx * K.x, (K.h - 0.03) / 2, K.z), box(GREY, K.w + 0.02, 0.03, K.d + 0.02, sx * K.x, K.h - 0.015, K.z));
      this.solid(sx * K.x, K.z, K.w, K.h, K.d);
      // (the rows of seats are solid as two blocks: the aisle is what is left)
      this.solid(sx * 0.9, (C.rows[0] + C.rows[3]) / 2 - 0.05, 1.2, 1.1, C.rows[0] - C.rows[3] + 1.0);
    }
    this.solid(-C.x - 0.05, mid, 0.1, C.h, len);
    this.solid(C.x + 0.05, mid, 0.1, C.h, len);
    this.solid(0, C.back - 0.05, C.x * 2, C.h, 0.1);
    // ---- what is shown ----
    // a belt in two halves: each a strap that runs up out of the fist, the buckle at the end of one and the flat
    // tongue at the end of the other. `tip` is where the two meet
    const strap = () => box(STRAP, 0.006, 0.2, 0.045, 0, 0.04, 0);
    this.flap.add(box(STEEL, 0.006, 0.035, 0.05, 0.003, 0.0175, 0));
    this.flap.position.set(0.007, 0.148, 0);
    this.buckle.add(strap(), box(STEEL, 0.014, 0.06, 0.055, 0, 0.17, 0), this.flap);
    this.tongue.add(strap(), box(STEEL, 0.004, 0.055, 0.03, 0, 0.165, 0));
    handled(this.buckle, { grasps: [{ handle: [0, 0, 0], thick: 0.02, either: true, round: true }], spots: { tip: [0, 0.2, 0], flap: [0.02, 0.165, 0] } });
    handled(this.tongue, { grasps: [{ handle: [0, 0, 0], thick: 0.02, either: true, round: true }], spots: { tip: [0, 0.2, 0] } });
    // a mask on its tube: taken round the cup, its open side to the face
    this.mask.add(cyl(YELLOW, 0.034, 0.046, 0.05, 0, 0, 0.005, 14).rotateX(Math.PI / 2), cyl(CLEAR, 0.004, 0.004, 0.5, 0, 0.25, 0.03, 6), box(CLEAR, 0.05, 0.1, 0.004, 0, -0.05, 0.036));
    handled(this.mask, { grasps: [{ thumb: [-0.04, 0, 0.012], fingers: [0.04, 0, 0.012], palm: [0, 0, 1] }], mouth: [0, 0.004, -0.02], tip: 0 });
    // a life vest, held up by its collar and hanging from the hand: two panels under the loop that goes over the head,
    // the strap round the waist with its clasp, the tube to blow it up by and the red toggle at its foot
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 8, 14, Math.PI), YELLOW);
    loop.position.set(0, -0.045, 0.02);
    this.vest.add(loop, box(BLACK, 0.31, 0.026, 0.036, 0, -0.3, 0.02), box(GREY, 0.035, 0.04, 0.042, 0, -0.3, 0.02), cyl(RED, 0.008, 0.008, 0.08, -0.085, -0.13, 0.04, 6), box(RED, 0.026, 0.06, 0.02, 0.1, -0.475, 0.03));
    for (const sx of [-1, 1]) this.vest.add(box(YELLOW, 0.14, 0.41, 0.03, sx * 0.078, -0.245, 0.02));
    handled(this.vest, { grasps: [{ handle: [0, 0.03, 0.02], along: [1, 0, 0], thick: 0.03, either: true }], weight: [0, -0.2, 0.02], mass: 0.5, spots: { toggle: [0.1, -0.44, 0.04], waist: [0, -0.3, 0.04] } });
    this.phone.add(box(BLACK, 0.009, 0.07, 0.145, 0, 0, 0.02), box(mat('#7fb7d9', 0.3), 0.002, 0.06, 0.125, 0.005, 0, 0.02));
    const K = C.counter, top = K.h + 0.004;
    // (each half lies with its end to the aisle, where the hand of that side takes it; the vest lies flat by the tongue)
    this.home(this.buckle, root, new THREE.Vector3(-0.57, top, 1.64), LYING);
    this.home(this.tongue, root, new THREE.Vector3(0.57, top, 1.64), LYING);
    this.home(this.vest, root, new THREE.Vector3(0.62, top + 0.02, 2.0), new THREE.Euler(Math.PI / 2, 0, Math.PI / 2));
    this.home(this.mask, root, this.maskUp);
    this.reset();
  }

  /** A seat to a seated body's measure: its back up to the head, an armrest on either side. */
  seat(c: Parameters<StageSet['chair']>[0], x: number, z: number): THREE.Group {
    const g = this.chair(c, undefined, SEAT, 0.44), back = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.05;
    g.add(box(SEATDARK, 0.44, 0.74, 0.07, 0, c.seat[1] + 0.34, back), box(SEAT, 0.26, 0.2, 0.09, 0, c.seat[1] + 0.78, back + 0.01));
    for (const sx of [-0.25, 0.25]) g.add(box(GREY, 0.05, 0.04, 0.4, sx, c.seat[1] + 0.2, back + 0.25));
    g.position.set(x, 0, z);
    this.root.add(g);
    this.seats.push(g);
    return g;
  }

  override reset(): void {
    super.reset();
    this.mask.visible = false;
    (this.lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
    this.flap.rotation.z = 0;
  }
}

const vec = () => new THREE.Vector3();
const eyes = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.eyes(o).setY(o.y + up))(vec());
const bone = (who: string, name: BoneName, up = 0): Place => ((o) => (s: Show) => s.who[who].actor.bone(name, o).setY(o.y + up))(vec());

export function cabin(set: Cabin): Staged {
  const B = (s: Show, who: string) => s.who[who].body;
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(s.who[who].actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: GestureOptions & { mirror?: boolean; then?: () => void } = {}) => B(s, who).gesture(name, opts);
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => B(s, who).watch(typeof on === 'string' ? B(s, on) : on, { firm });
  const sat: Record<string, THREE.Object3D> = {};
  let book: ReturnType<Player['actor']['flex']['propsFor']>[number] | null = null;
  let show: Show | null = null;
  /** A place before somebody, from the chest: so far to their own left, up and ahead. */
  const before = (who: string, left: number, up: number, ahead: number): Sight => ((o, q) => () => {
    const p = show!.who[who], yaw = p.body.yaw;
    p.actor.bone('Chest', o);
    q.set(left * Math.cos(yaw) + ahead * Math.sin(yaw), up, -left * Math.sin(yaw) + ahead * Math.cos(yaw));
    return o.add(q);
  })(vec(), vec());
  const lap = (who: string): Sight => ((o) => () => show!.who[who].actor.bone('Hips', o).add(new THREE.Vector3(0, 0.1, 0.22)))(vec());

  const furnish = (players: Record<string, Player>) => {
    const C = CABIN, any = players.ned.actor.flex.contacts('Sit')!;
    C.rows.forEach((z, r) => C.seats.forEach((x, i) => {
      const who = Object.keys(PLACES).find((n) => PLACES[n][0] === r && PLACES[n][1] === i);
      const seat = set.seat(who ? players[who].actor.flex.contacts('Sit')! : any, x, z);
      if (who) sat[who] = seat;
    }));
    // (what she reads is the book the clip was drawn for, made for her hand)
    book = players.nan.actor.flex.propsFor('Read', { colors: { book: { main: '#3f6a5a' } } })[0];
    set.root.add(book.object);
  };

  const begin = (s: Show) => {
    show = s;
    s.cast.reset();
    set.reset();
    for (const p of Object.values(s.who)) {
      const e = p.actor.flex.expression;
      p.actor.flex.gesture(null, { fade: 0 });
      e.face = null;
      e.amount = 1;
    }
    for (const who of Object.keys(PLACES)) B(s, who).sit(sat[who], { now: true });
    B(s, 'mara').place(0, 1.75, Math.PI).stand('HandsClasped', 0);
    B(s, 'jules').place(0, -3.1, 0).stand('HandsClasped', 0);
    // one asleep already, one reading, one with a phone
    face(s, 'gus', 'asleep');
    watch(s, 'gus', lap('gus'));
    B(s, 'ivy').take('R', set.phone, { now: true, hold: { fingers: false } });
    gesture(s, 'ivy', 'Phone', { loop: true, fade: 0 });
    watch(s, 'ivy', null);
    B(s, 'nan').take(book!.hand, book!.object, { now: true, hold: book!.hold });
    gesture(s, 'nan', 'Read', { loop: true, fade: 0 });
    for (const who of ['ned', 'bo']) watch(s, who, 'mara');
    face(s, 'ned', 'worried', 0.6);
    face(s, 'bo', 'curious');
    s.who.mara.actor.flex.expression.mood = 'kind';
    s.who.jules.actor.flex.expression.mood = 'calm';
  };

  type Part = (s: Show) => void;
  const part = (steps: [number, Part][]): Part => (s) => steps.forEach(([dt, run]) => (dt > 0 ? s.wait(dt, () => run(s)) : run(s)));
  const chest = before('mara', 0, 0.08, 0.3);
  // (in a cabin the seats are in the way of a camera that is worked out: these are set where there is a clear view)
  const NED = { from: [-0.95, 1.15, 1.25] as [number, number, number], at: bone('ned', 'Head', -0.04), fov: 32 };

  // ---- 5. thank you ----
  const thanks: Part = part([
    [0, (s) => (s.speak('cabin', 'Thank you for listening. Those of you who did.'), s.cut({ name: 'thank you', from: [0.8, 1.6, -3.0], at: [0, 1.2, 1.2], fov: 40 }), watch(s, 'mara', null), face(s, 'mara', 'smile', 0.7))],
    [1.6, (s) => gesture(s, 'mara', 'Nod')],
    [3.4, (s) => (B(s, 'mara').goTo(0, CABIN.front + 0.9, { straight: true }), B(s, 'jules').goTo(0, 1.6, { straight: true, face: Math.PI }))],
    [4.0, (s) => (face(s, 'ned', 'fear', 0.6), gesture(s, 'ned', 'Scared', { loop: true }), s.cut({ name: 'Ned', ...NED }))],
    [6.2, (s) => (s.speak('ned', 'Is it too late to take the train?'), watch(s, 'ned', 'jules'))],
    [8.6, (s) => (gesture(s, 'ned', null), s.cut({ name: 'Jules', from: [-0.95, 1.58, -0.5], at: eyes('jules', -0.32), fov: 40 }), watch(s, 'jules', 'ned'), face(s, 'jules', 'smile'), gesture(s, 'jules', 'Nod'))],
  ]);
  // ---- 4. phones away: the other one comes up the aisle ----
  const devices: Part = part([
    [0, (s) => (s.speak('cabin', 'Phones and anything else with a screen go away for take-off.'), s.cut({ name: 'the aisle', from: [0.1, 1.6, 1.3], at: eyes('jules', -0.3), fov: 40, lag: 0.3 }), B(s, 'jules').goTo(0, -0.1, { straight: true, pace: 0.9, face: 2.26, then: () => phone(s) }), watch(s, 'jules', 'ivy'))],
  ]);
  const phone: Part = part([
    [0.3, (s) => s.cut({ name: 'Ivy', from: [0.25, 1.6, 0.55], at: bone('ivy', 'Head', -0.1), fov: 40 })],
    [1.2, (s) => (s.speak('jules', 'That one too, please.'), B(s, 'jules').point('R', set.phone, { hand: 'open', palm: 'in' }))],
    [2.6, (s) => (watch(s, 'ivy', 'jules'), face(s, 'ivy', 'surprise', 0.7), gesture(s, 'ivy', null))],
    [3.5, (s) => (face(s, 'ivy', 'smile', 0.5), B(s, 'ivy').put('R', lap('ivy'), { ease: 0.5 }), B(s, 'jules').point('R', null))],
    [4.6, (s) => (gesture(s, 'jules', 'Nod'), s.cut({ name: 'and Gus', from: [-0.2, 1.5, 1.5], at: bone('gus', 'Head'), fov: 30 }), watch(s, 'jules', 'gus'))],
    [6.4, (s) => (s.speak('gus', '(snores)', 1.4), gesture(s, 'jules', 'Shrug'))],
    [8.6, (s) => thanks(s)],
  ]);
  // ---- 3. the vest ----
  const vest: Part = part([
    [0, (s) => (s.speak('cabin', 'Your life vest is under your seat.'), s.cut({ name: 'the vest', from: [-0.5, 1.45, 0.7], at: eyes('mara', -0.4), fov: 48 }))],
    [0.3, (s) => B(s, 'mara').take('R', set.vest, { ease: 0.6, keep: hanging, then: () => B(s, 'mara').reach('R', before('mara', -0.2, 0.42, 0.3), { ease: 0.6 }) })],
    [2.9, (s) => s.speak('cabin', 'Over your head, and the strap round your waist.')],
    [3.2, (s) => (B(s, 'mara').point('L', () => set.vest.localToWorld(vec().set(0, -0.3, 0.04)), { hand: 'open', palm: 'in' }), watch(s, 'mara', set.vest))],
    [6.0, (s) => (s.speak('cabin', 'Pull the red toggle to fill it. Outside the aircraft. Not in your seat.'), B(s, 'mara').point('L', () => set.vest.localToWorld(vec().set(0.1, -0.44, 0.04))))],
    [7.4, (s) => (watch(s, 'mara', 'ned', true), face(s, 'mara', 'stern', 0.5), s.cut({ name: 'not in your seat', ...NED }), face(s, 'ned', 'fear', 0.5))],
    [10.0, (s) => (face(s, 'mara', null), B(s, 'mara').point('L', null), B(s, 'mara').put('R', new THREE.Vector3(0.62, CABIN.counter.h + 0.02, 2.0), { ease: 0.7, turn: new THREE.Euler(Math.PI / 2, 0, Math.PI / 2), then: () => s.wait(0.6, () => devices(s)) }), watch(s, 'mara', null))],
  ]);
  // ---- 2. the mask ----
  const mask: Part = part([
    [0, (s) => (s.speak('cabin', 'If the cabin loses pressure, a mask will drop from above you.'), s.cut({ name: 'the mask', from: [0.9, 1.55, -0.1], at: eyes('mara', 0.05), fov: 30 }))],
    [1.6, (s) => ((set.mask.visible = true), s.move(0.5, (u) => set.mask.position.lerpVectors(set.maskUp, set.maskDown, u)), watch(s, 'mara', set.mask), face(s, 'bo', 'ooh'))],
    // (held to the face for as long as it takes to say so: the clip that takes a hand to the mouth, stopped there)
    [3.0, (s) => B(s, 'mara').take('R', set.mask, { ease: 0.5, then: () => (watch(s, 'mara', null), gesture(s, 'mara', 'Drink', { part: 'R', hold: 1.3 })) })],
    [3.4, (s) => s.speak('cabin', 'Pull it down, hold it over your nose and mouth, and breathe.')],
    [7.0, (s) => (s.speak('cabin', 'Your own first. Then the one beside you.'), s.cut({ name: 'the one beside you', from: [0, 1.3, 1.25], at: [0, 0.98, 0.3], fov: 62 }), watch(s, 'ned', 'gus'), face(s, 'ned', 'doubt'))],
    [9.6, (s) => (watch(s, 'ned', 'mara'), s.cut({ name: 'and away', from: [0.9, 1.55, -0.1], at: eyes('mara', 0.05), fov: 30 }), gesture(s, 'mara', null, { part: 'R' }))],
    [10.2, (s) => B(s, 'mara').put('R', set.maskDown, { ease: 0.5, then: () => (s.move(0.5, (u) => set.mask.position.lerpVectors(set.maskDown, set.maskUp, u), () => (set.mask.visible = false)), s.wait(0.9, () => vest(s))) })],
  ]);
  // ---- 1b. the exits ----
  const C = CABIN, exits = { rearL: new THREE.Vector3(-C.x, 1.3, C.back), rearR: new THREE.Vector3(C.x, 1.3, C.back), wingL: new THREE.Vector3(-C.x - 2, 1.35, -1), wingR: new THREE.Vector3(C.x + 2, 1.35, -1), frontL: new THREE.Vector3(-C.x - 1.5, 1.5, 2), frontR: new THREE.Vector3(C.x + 1.5, 1.5, 2) };
  const show2 = (s: Show, who: string, a: THREE.Vector3 | null, b: THREE.Vector3 | null) => (B(s, who).point('L', a, { hand: 'open', palm: 'in' }), B(s, who).point('R', b, { hand: 'open', palm: 'in' }));
  const ways: Part = part([
    [0, (s) => (s.speak('cabin', 'This aircraft has six exits.'), s.cut({ name: 'the exits', from: [0.3, 1.6, -3.2], at: [0, 1.25, 1.4], fov: 42 }), ((set.lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.6))],
    // (the ones named L are on the side of her own left hand: she faces the tail, and Bo the other way)
    [1.8, (s) => (s.speak('cabin', 'Two behind you…'), show2(s, 'mara', exits.rearL, exits.rearR))],
    [2.4, (s) => (show2(s, 'bo', exits.frontR, exits.frontL), face(s, 'bo', 'grin'))],
    [4.2, (s) => (s.speak('cabin', 'two over the wings…'), show2(s, 'mara', exits.wingL, exits.wingR), s.cut({ name: 'over the wings', from: [-0.6, 1.5, -0.6], at: eyes('mara', -0.15), fov: 36 }))],
    [6.6, (s) => (s.speak('cabin', 'and two at the front. Find yours now. It may be behind you.'), show2(s, 'mara', exits.frontL, exits.frontR))],
    [7.2, (s) => (s.cut({ name: 'Bo shows the way', from: [0.08, 1.2, -0.72], at: bone('bo', 'Head', -0.08), fov: 42 }), watch(s, 'nan', 'bo'), face(s, 'nan', 'smile', 0.6))],
    [9.4, (s) => (watch(s, 'ned', new THREE.Vector3(0, 1.2, C.back)), face(s, 'ned', 'worried'), s.cut({ name: 'Ned looks', ...NED }))],
    [11.2, (s) => (show2(s, 'mara', null, null), show2(s, 'bo', null, null), watch(s, 'ned', 'mara'), watch(s, 'nan', null), face(s, 'nan', null), ((set.lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = 0))],
    [12.2, (s) => mask(s)],
  ]);
  // ---- 1. the belt: its two halves taken, brought together by their ends, and parted again ----
  const belt: Part = (s) => {
    const mara = B(s, 'mara');
    s.speak('cabin', 'Your seat belt. The flat end goes into the buckle.');
    const wide: Shot = { name: 'the belt', from: [0.42, 1.5, 0.5], at: eyes('mara', -0.25), fov: 46 };
    s.cut(wide);
    let have = 0;
    const apart = () => (mara.reach('L', before('mara', 0.1, 0.1, 0.32), { ease: 0.45, by: 'tip' }), mara.reach('R', before('mara', -0.1, 0.1, 0.32), { ease: 0.45, by: 'tip' }));
    const back = () => {
      let down = 0;
      const done = () => ++down === 2 && s.wait(0.5, () => ways(s));
      mara.put('L', set.buckle.userData.home, { ease: 0.6, turn: LYING, then: done });
      mara.put('R', set.tongue.userData.home, { ease: 0.6, turn: LYING, then: done });
      watch(s, 'mara', null);
    };
    const open = () => (s.speak('cabin', 'To open it, lift the top of the buckle.'), s.wait(1.5, () => (s.move(0.25, (u) => (set.flap.rotation.z = -1.0 * u)), s.wait(0.35, apart), s.wait(1.0, () => s.cut({ ...wide, name: 'and open' })), s.wait(2.6, back))));
    const join = () => {
      let there = 0;
      const click = () => ++there === 2 && (s.cut({ name: 'click', from: [0.3, 1.32, 0.9], at: chest as () => THREE.Vector3, fov: 22 }), s.wait(1.0, () => s.speak('cabin', 'Pull the strap until it is snug.')), s.wait(3.6, open), face(s, 'ned', 'focus'), B(s, 'ned').reach('L', lap('ned'), { ease: 0.6 }), B(s, 'ned').reach('R', lap('ned'), { ease: 0.7 }), watch(s, 'ned', lap('ned')));
      mara.reach('L', chest, { ease: 0.6, by: 'tip', then: click });
      mara.reach('R', chest, { ease: 0.6, by: 'tip', then: click });
    };
    const got = () => ++have === 2 && (apart(), watch(s, 'mara', 'ned'), s.wait(1.6, join));
    mara.take('L', set.buckle, { ease: 0.6, then: got });
    mara.take('R', set.tongue, { ease: 0.6, then: got });
    s.wait(9.5, () => (B(s, 'ned').reach('L', null), B(s, 'ned').reach('R', null), watch(s, 'ned', 'mara'), face(s, 'ned', 'proud', 0.7)));
  };

  set.buckle.userData.home = new THREE.Vector3(-0.57, CABIN.counter.h + 0.004, 1.64);
  set.tongue.userData.home = new THREE.Vector3(0.57, CABIN.counter.h + 0.004, 1.64);
  const sheet: Cue[] = [
    shot(0, { name: 'the cabin', from: [0.55, 1.75, -3.3], at: [0, 1.15, 1.2], fov: 44, to: { from: [0.4, 1.6, -2.6] } }),
    say(0.8, 'cabin', 'Good morning, and welcome aboard.'),
    say(3.2, 'cabin', 'Two minutes of your attention now, please. It is less than it sounds.'),
    at(3.4, (s) => gesture(s, 'mara', 'Nod')),
    shot(4.4, { name: 'who is listening', from: [0.2, 1.45, 1.45], at: [0, 1.0, -0.4], fov: 46, to: { from: [-0.2, 1.45, 1.45] } }),
    at(7.6, (s) => belt(s)),
  ];
  return { length: 92, sheet, begin, furnish };
}
