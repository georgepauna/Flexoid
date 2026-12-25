// Scenes of those who act: bodies that fall, and performers in a cast who go, sit, look, reach, take, give, are led, fall
// and leap. (native/src/test/world_worldB.cpp is the same for the C++.)
import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { ClipName } from '../../src/anim/clips';
import type { FlexoidConfig } from '../../src/config';
import type { BoneName } from '../../src/core/bones';
import type { Flexoid } from '../../src/Flexoid';
import { handled, HANDLED_KINDS, handledAs, type HandledKind, type KindBox } from '../../src/handling';
import type { Terrain } from '../../src/world/contact';
import { Cast, type CastEvent, hanging, handTurn, keepOut, Performer, type PerformerOptions, type Seat, wayRound, writeInto } from '../../src/world/perform';
import { Ragdoll, type Solid } from '../../src/world/ragdoll';
import { type Mounted, solidWorld } from '../../src/world/solids';
import { BODIES, type Body, DT, figure, type Scene, type Tale } from './world';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const DEG = Math.PI / 180;
const box = (x: number, z: number, w: number, d: number, h = 0.75, yaw = 0): Solid => ({ at: v(x, 0, z), size: v(w, h, d), yaw });
const post = (x: number, z: number, radius: number, height: number): Solid => ({ at: v(x, 0, z), radius, height });
const table = () => box(0, 1.5, 1.4, 0.8);
/** The same for each of the three bodies. */
const each = (name: string, play: (t: Tale, body: Body) => void): Scene[] => (Object.keys(BODIES) as Body[]).map((body) => [`${name} ${body}`, (t) => play(t, body)]);

// ---- bodies that fall --------------------------------------------------------------------------------------------------------
type FallOptions = NonNullable<Parameters<Ragdoll['start']>[0]>;
/** A body that stands (or whatever else its clip has it do) and is a doll from some moment on. */
class Doll {
  readonly f: Flexoid;
  readonly doll: Ragdoll;
  constructor(readonly t: Tale, body: Body, clip: ClipName, at = 0, terrain?: Terrain, more: FlexoidConfig = {}) {
    this.f = figure(body, more);
    this.doll = terrain ? new Ragdoll(this.f, terrain) : new Ragdoll(this.f);
    this.f.play(clip, { fade: 0, at });
    this.run(8);
  }
  step(): void {
    this.f.update(DT);
    this.doll.update(DT);
    this.t.say('doll', this.doll.active, this.doll.atRest);
    if (this.doll.active) for (const p of this.doll.points) this.t.say(p.bone, p.at, p.radius);
    // (the shoulders' own bones, which go with whatever turned the arm: here the doll, after the figure's `update`)
    this.f.object.updateMatrixWorld(true);
    for (const bone of ['LeftDeltoid', 'LeftArmTwist', 'RightDeltoid', 'RightArmTwist'] as const) this.t.thing(bone, this.f.getBone(bone));
    this.t.step(this.f);
  }
  run(steps: number): void { for (let i = 0; i < steps; i++) this.step(); }
  start(opts: FallOptions = {}): void { this.doll.start(opts); }
  /** Down until it lies still. */
  down(most = 300): void { for (let i = 0; i < most && !this.doll.atRest; i++) this.step(); }
  lies() {
    const l = this.doll.lies();
    this.t.say(`${l.on} ${l.clip}`, l.at, l.yaw);
    return l;
  }
  /** And up again, the clip taking it from the doll. */
  up(): void {
    const l = this.lies();
    this.f.object.position.copy(l.at);
    this.f.object.rotation.set(0, l.yaw, 0);
    this.f.play(l.clip, { fade: 0 });
    this.f.update(0);
    this.doll.release(0.3);
    this.doll.update(0);
    this.run(60);
  }
}
const blow = (bone: BoneName, x: number, y: number, z: number, speed: number): FallOptions => ({ blow: { bone, dir: v(x, y, z), speed } });
const falls = (): Scene[] => [
  ...each('ragdoll falls back and gets up', (t, body) => {
    const d = new Doll(t, body, 'Idle');
    d.start(blow('Chest', 0, 0, -1, 4));
    d.down();
    d.up();
  }),
  ...each('ragdoll falls on its front out of a walk', (t, body) => {
    const d = new Doll(t, body, 'Walk');
    d.start(blow('Chest', 0, 0, 1, 4));
    d.down();
    d.up();
  }),
  ...each('ragdoll goes limp', (t, body) => {
    const d = new Doll(t, body, 'Idle');
    d.start();
    d.run(20);
    d.lies();
    d.down();
    d.doll.release();
    d.run(30);
  }),
  ...each('ragdoll is thrown', (t, body) => {
    const d = new Doll(t, body, 'Fall');
    d.f.object.position.y = 1.5;
    d.f.object.rotation.set(0, 0.7, 0);
    d.run(5);
    d.start({ velocity: v(2, -3, 0) });
    d.run(40);
    // struck again on its way, and again as it lies
    d.start({ velocity: v(0.5, 1, 0.5), ...blow('LeftHand', 0.3, 1, 0.2, 5) });
    d.down();
    d.start(blow('Head', 1, 0.2, 0, 7));
    d.down();
  }),
  ...each('ragdoll is struck off its feet to the side', (t, body) => {
    const d = new Doll(t, body, 'Idle', 0.78);
    d.start(blow('Hips', 1, 0, 0, 12));
    d.down(400);
    d.lies();
  }),
  ...each('ragdoll falls against what is solid', (t, body) => {
    const d = new Doll(t, body, 'Idle', 0, { ground: (x, _z, from) => ((h) => (from !== undefined && h > from + 0.36 ? 0 : h))(x < -0.7 ? 2 : 0) });
    d.doll.solids = [box(0, -1, 1.2, 0.6, 0.6), box(0.9, -0.2, 0.4, 0.4, 0.5, 0.6), post(0.5, 0.4, 0.2, 2)];
    d.start(blow('Chest', -0.6, 0, -1, 4));
    d.down(400);
  }),
  ...each('ragdoll falls down a slope', (t, body) => {
    const d = new Doll(t, body, 'Run', 0.2, { ground: (_x, z) => Math.max(-1.2, Math.min(0, -0.5 * z)) });
    d.start({ velocity: v(0, 0, 3), ...blow('Spine', 0.2, 0, 1, 3) });
    d.down(400);
    d.up();
  }),
  ...each('ragdoll falls off a seat', (t, body) => {
    const d = new Doll(t, body, 'Sit');
    d.doll.solids = [box(0, -0.2, 0.5, 0.4, 0.4)];
    d.start(blow('Head', 0.4, 0, 1, 3));
    d.down(400);
  }),
  ...each('ragdoll falls, lies and is dragged', (t, body) => {
    const d = new Doll(t, body, 'Run', 0.1);
    d.start({ velocity: v(0.4, 0, 1.5), ...blow('RightHand', 0.5, 0.6, -1, 6) });
    d.down();
    d.lies();
    d.run(12);
    // by a hand along the ground, by both arms, and by a box that shoves it on
    for (let i = 0; i < 15; i++) d.start(blow('LeftHand', 1, 0.3, -0.4, 2.2)), d.run(5);
    for (let i = 0; i < 10; i++) d.start(blow(i % 2 ? 'LeftLowerArm' : 'RightLowerArm', -0.2, 0.5, -1, 2.5)), d.run(4);
    const by = box(d.doll.points[0].at.x, d.doll.points[0].at.z + 1.6, 2, 0.4, 0.5, 0.2);
    d.doll.solids = [by];
    d.start();
    for (let i = 0; i < 60; i++) (by.at.z -= 1.5 * DT), d.step();
    d.down();
    d.up();
  }),
  ...each('ragdoll falls without a shin', (t, body) => {
    const d = new Doll(t, body, 'Idle', 0, undefined, { missing: { leg: 'L', legAt: 'shin' } });
    d.start(blow('Chest', 0, 0, -1, 4));
    d.down();
  }),
  ...each('ragdoll falls without a hand and a thigh', (t, body) => {
    const d = new Doll(t, body, 'Idle', 0, undefined, { missing: { leg: 'R', legAt: 'thigh', hand: 'L' } });
    d.start(blow('Chest', 0.5, 0, 1, 4));
    d.down();
    d.up();
  }),
];

// ---- a stage -----------------------------------------------------------------------------------------------------------------
const STATES = ['still', 'going', 'turning', 'acting'];
type CastOptions = NonNullable<ConstructorParameters<typeof Cast>[0]>;
/** A cast, what there is in its scene, and all that comes of it told every step. */
class Stage {
  readonly scene = new Object3D();
  cast!: Cast;
  who: [string, Performer][] = [];
  readonly what: [string, Object3D][] = [];
  constructor(readonly t: Tale, opts: CastOptions = {}) { this.world(opts); }
  /** Another cast in another world, with nobody in it yet. */
  world(opts: CastOptions = {}): void {
    for (const [, p] of this.who) this.cast.remove(p);
    this.who = [];
    this.cast = new Cast(opts);
    this.cast.on((e) => this.told(e));
  }
  join(name: string, f: Flexoid, opts: PerformerOptions = {}): Performer {
    this.scene.add(opts.root ?? f.object);
    const p = this.cast.add(f, opts);
    this.who.push([name, p]);
    return p;
  }
  body(name: string, body: Body, opts: PerformerOptions = {}, more: FlexoidConfig = {}): Performer { return this.join(name, figure(body, more), opts); }
  part(p: Performer): void {
    this.cast.remove(p);
    this.who = this.who.filter(([, q]) => q !== p);
  }
  thing(name: string, o: Object3D, at: Vector3): Object3D {
    o.position.copy(at);
    this.scene.add(o);
    this.what.push([name, o]);
    return o;
  }
  private name(p?: Performer | null): string { return p ? (this.who.find(([, q]) => q === p)?.[0] ?? 'somebody') : 'nobody'; }
  private called(o?: Object3D): string { return o ? (this.what.find(([, q]) => q === o)?.[0] ?? 'something') : 'nothing'; }
  private told(e: CastEvent): void {
    const word = `${this.name(e.who)} ${e.kind} ${e.hand ?? '-'} ${this.called(e.thing)}`;
    if (e.kind === 'took') this.t.say(`${word} from ${this.name(e.from)}`);
    else if (e.kind === 'let') this.t.say(`${word} ${e.why}`, e.velocity);
    else if (e.kind === 'short' || e.kind === 'blocked') this.t.say(word, e.by);
    else if (e.kind === 'moved') this.t.say(`${word} ${this.called(e.part)}`);
    else if (e.kind === 'landed') this.t.say(word, e.drop);
    else this.t.say(word);
  }
  /** What says so when it is called. */
  says = (word: string) => (): void => this.t.say(word);
  fails = (word: string) => (why: string): void => this.t.say(`${word}: ${why}`);
  step(dt = DT): void {
    this.cast.update(dt);
    this.hear();
  }
  hear(): void {
    for (const [name, p] of this.who) this.t.say(name, p.at, p.yaw, STATES.indexOf(p.state), p.busy, p.looks.head, p.looks.down, p.looks.chest, p.looks.waist);
    for (const [name, o] of this.what) this.t.thing(name, o);
    this.t.step(...this.who.map(([, p]) => p.flexoid));
  }
  run(seconds: number, also?: () => void): void {
    for (let i = 0, n = Math.round(seconds * 60); i < n; i++) this.step(), also?.();
  }
  /** Until nobody is busy, or for so long. */
  until(seconds = 20, also?: () => void): void {
    for (let i = 0, n = Math.round(seconds * 60); i < n; i++) {
      this.step(), also?.();
      if (i > 12 && this.cast.all.every((p) => !p.busy)) break;
    }
  }
}
const size = (p: Performer) => p.flexoid.rig.params.height / 1.75;
/** A place before somebody, as it is for a body of 1.75 m, in the scene. */
const before = (p: Performer, x: number, y: number, z: number): Vector3 => {
  p.root.updateWorldMatrix(true, false);
  return p.root.localToWorld(v(x, y, z).multiplyScalar(size(p)));
};

// ---- things ------------------------------------------------------------------------------------------------------------------
const aCup = () => handled(new Object3D(), { grasps: [{ thumb: [0, 0.028, -0.04], fingers: [0, 0.002, 0.038], palm: [-1, 0, 0], round: true }], mouth: [0, 0.188, 0], tip: 14, base: [0, -0.065, 0], level: true });
const aBurger = () => handled(new Object3D(), { grasps: [{ thumb: [-0.03, -0.034, -0.025], fingers: [-0.052, 0.036, -0.025], palm: [-1, 0, 0], round: true, flat: true }], mouth: [0, 0.004, -0.065], tip: 8, base: [0, -0.039, 0], level: true });
const anApple = () => handled(new Object3D(), { grasps: [{ thumb: [0, 0, -0.038], fingers: [0, 0, 0.038], round: true }], mouth: [0, 0.01, -0.036], tip: 5, base: [0, -0.038, 0] });
const aBag = () => handled(new Object3D(), {
  grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }], weight: [0, 0, 0.2], box: { at: [0, 0, 0.2], size: [0.1, 0.44, 0.3] },
  lies: { flat: { base: [-0.05, 0, 0.2], up: [1, 0, 0] } },
});
const aStrap = () => handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], thick: 0.02, either: true, round: true }], spots: { tip: [0, 0.22, 0] } });
const aKnob = () => handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], along: [1, 0, 0], thick: 0.022, either: true, round: true }] });
const aBench = () => handled(new Object3D(), { seats: [{ at: [-0.35, 0.45, 0], tuck: 0.2 }, { at: [0.35, 0.45, 0], tuck: 0.2 }] });
const aCouch = () => handled(new Object3D(), { seats: [{ at: [0, 0.45, 0] }, { at: [0.7, 0.45, 0] }] });

// ---- the sums ----------------------------------------------------------------------------------------------------------------
const sums = (): Scene[] => [
  ['perform ways round', (t) => {
    const way = (name: string, from: Vector3, to: Vector3, solids: Solid[], room?: number, height?: number) => {
      const marks = wayRound(from, to, solids, room, height);
      t.say(name, marks.length);
      for (const m of marks) t.say('by', m);
      t.step();
    };
    way('nothing', v(0, 0, 0), v(0, 0, 3), []);
    way('beside', v(0, 0, 0), v(2, 0, 0), [table()]);
    way('table', v(0, 0, 0), v(0, 0, 3), [table()], 0.3);
    way('against', v(0, 0, 3), v(0, 0, 0.95), [table()], 0.3);
    way('rug', v(0, 0, 0), v(0, 0, 3), [{ at: v(0, 0, 1.5), size: v(2, 0.02, 2) }]);
    way('lamp', v(0, 0, 0), v(0, 0, 3), [{ at: v(0, 2.1, 1.5), size: v(1, 0.3, 1) }]);
    way('lamp for a giant', v(0, 0, 0), v(0, 0, 3), [{ at: v(0, 2.1, 1.5), size: v(1, 0.3, 1) }], 0.4, 2.3);
    way('from against', v(0, 0, 1.09), v(0, 0, 3), [table()], 0.3);
    way('from in it', v(0, 0, 1.15), v(0, 0, 3), [table()], 0.3);
    way('to against', v(0.1, 0, 2.6), v(0.1, 0, 1.095), [table()], 0.3);
    way('into a gap', v(0, 0, -1.5), v(0, 0, 0.55), [box(0, 0, 1.6, 0.8), box(0, 1.1, 1.6, 0.8)], 0.34);
    for (const [door, x] of [[0.65, 1], [0.55, 1.05]]) {
      const l = 0.67 - door / 2 + 3, r = 3 - 0.67 - door / 2;
      way('door', v(-1.6, 0, 3.6), v(x, 0, -0.9), [box(0, -3, 6, 0.2, 2.5), box(-3, 0, 0.2, 6, 2.5), box(3, 0, 0.2, 6, 2.5), box(-3 + l / 2, 3, l, 0.2, 2.5), box(3 - r / 2, 3, r, 0.2, 2.5), box(0, -0.6, 1.8, 0.8)], 0.34);
    }
    way('big', v(-0.35, 0, 0.65), v(-1.92, 0, 0.5), [box(0, 0, 2, 0.9), box(0, 1.025, 1.8, 0.35, 0.45), ...[-0.7, 0, 0.7].map((x) => box(x, -1.055, 0.45, 0.45, 0.9)), box(1.605, 0, 0.45, 0.45, 0.9)], 0.4, 2.05);
    way('turned', v(-2, 0, 0), v(2, 0, 0.1), [box(0, 0, 1, 1, 1, 0.5), post(1, -0.6, 0.3, 1), post(-1, 0.5, 0.2, 2), box(0.2, 1.2, 0.5, 2, 1, -0.3)]);
    // shut in on all sides
    way('no way', v(0, 0, 0), v(0, 0, 3), [box(0, 1, 3, 0.2), box(0, -1, 3, 0.2), box(1, 0, 0.2, 3), box(-1, 0, 0.2, 3)]);
  }],
  ['perform kept out', (t) => {
    const all = [table(), post(3, 0, 0.2, 2), box(-2, 0, 1, 0.4, 1, 0.7)];
    for (let i = 0; i < 40; i++) {
      const x = -3 + (i % 8) * 0.9, z = -0.4 + Math.floor(i / 8) * 0.55;
      t.say('out', keepOut(v(x, 0, z), all, 0.2), keepOut(v(x, 0, z), all), keepOut(v(x, 0.8, z), all, 0.1, 1.2));
      t.step();
    }
    t.say('post', keepOut(v(3, 0, 0), all, 0.1), keepOut(v(3.05, 0, 0), [all[1]], 0.1), keepOut(v(0.6, 0, 1.5), [all[0]], 0.2));
  }],
  ['perform turns', (t) => {
    for (let i = 0; i < 12; i++) {
      const a = i * 0.7, x = v(Math.cos(a), 0.3 * Math.sin(2 * a), Math.sin(a)), y = v(0.2, 1, 0.1 * i);
      t.say('hand', handTurn('L', x, y), handTurn('R', x, y));
      const o = new Object3D(), bag = aBag(), wants = { at: v(0.1 * i, 1, 0.3), turn: new Quaternion().setFromEuler(new Euler(a, 0.3, 0.1 * i)) };
      const out = hanging(bag, wants, { at: new Vector3(), turn: new Quaternion() }, v(0.1 * i, 1.1, 0.25));
      t.say('hangs', out.at, out.turn);
      // (one whose weight is at the hand hangs as it is)
      const as = hanging(new Object3D(), wants, { at: new Vector3(), turn: new Quaternion() }, wants.at);
      t.say('as it is', as.at, as.turn);
      o.position.set(1, 2, 3), o.rotation.set(0.1, a, 0), o.scale.setScalar(2);
      o.add(bag);
      writeInto(bag, new Matrix4().compose(out.at, out.turn, v(1, 1, 1)), 'held');
      t.say('in', bag.position, bag.quaternion, bag.scale);
      bag.removeFromParent();
      writeInto(bag, new Matrix4().compose(out.at, out.turn, v(1, 2, 1)), 'part');
      t.say('alone', bag.position, bag.quaternion, bag.scale);
      t.step();
    }
  }],
];

// ---- going about -------------------------------------------------------------------------------------------------------------
const goes = (): Scene[] => [
  ...each('perform goes round a table', (t, body) => {
    const s = new Stage(t, { solids: [table()] }), ann = s.body('ann', body);
    ann.place(0, 0, 0).goTo(0.2, 3, { face: -Math.PI / 2, then: s.says('there') });
    s.until();
    ann.goTo(-2.2, 0.96, { then: s.says('there') });
    s.until();
    // from right up against it, out of it, and to a place against it
    ann.place(0, 1.15, 0).goTo(0, 3, { then: s.says('there') });
    s.until();
    ann.place(0.1, 2.6, 0).goTo(0.1, 1.095, { then: s.says('there') });
    s.until();
    ann.place(0.84, 1.5, 0).goTo(-2.2, 0.96, { then: s.says('there') });
    s.until();
  }),
  ...each('perform goes at every pace', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    s.run(0.3);
    ann.goTo(0, 6, { pace: 'Run', then: s.says('there') });
    s.until();
    // sent on before it is there, and stopped
    ann.goTo(1, 1, { pace: 3.1, straight: true, then: s.says('never') });
    s.run(1.2);
    ann.goTo(6, 4, { pace: 'Sprint', face: () => v(0, 1, 0), then: s.says('there') });
    s.until();
    ann.goTo(0, 0, { pace: 0.5, then: s.says('never') });
    s.run(1);
    ann.halt();
    s.run(0.5);
    ann.goTo(ann.at.x + 0.05, ann.at.z, { face: 0, then: s.says('hardly gone') });
    s.until();
    ann.goTo(ann.at.x, ann.at.z + 2);
    s.run(0.7);
    ann.halt(false);
    s.run(0.7);
  }),
  ...each('perform goes with its face to somebody', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ben.place(0, 1, Math.PI);
    ann.place(0, 0, 0);
    s.run(0.3);
    ann.goTo(0, -1.3, { face: ben, facing: true, then: s.says('back') });
    s.until(8);
    ann.goTo(1.4, -1.3, { face: ben, facing: true, then: s.says('aside') });
    s.until(8);
    ann.goTo(0, -1.3, { face: ben, then: s.says('round') });
    s.until(8);
    ann.goTo(-1.4, 0, { face: 0.4, facing: true, pace: 'Run', care: 0.5 });
    s.until(8);
  }),
  ...each('perform turns where it stands', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ben.place(2, -2, 0);
    ann.place(0, 0, 0).goTo(0, -2.5);
    s.until();
    ann.turnTo(ben, s.says('to ben'));
    s.until();
    ann.turnTo(ann.yaw + 8 * DEG, s.says('a little'));
    s.until();
    ann.turnTo(ann.yaw - 100 * DEG, s.says('round'));
    s.until();
    ann.turnTo(ann.yaw + 0.001, s.says('at once'));
    s.until();
    ann.turnTo(v(-3, 0, 1), s.says('never'));
    s.run(0.2);
    ann.turnTo(() => ben.at, s.says('to where he is'));
    s.until();
    t.say('facing', ann.facing, ann.eyes(), ann.head());
  }),
  ...each('perform goes with what it is in', (t, body) => {
    const loose = new Object3D(), s = new Stage(t, { loose }), f = figure(body), root = new Object3D(), cup = aCup();
    root.add(f.object);
    s.scene.add(loose);
    loose.position.set(1, 0.5, 0), (loose.rotation.y = 0.6);
    const ann = s.join('ann', f, { root });
    ann.place(0.5, 0, 2.5).goTo(0, 1.6, { face: 1, then: s.says('there') });
    s.until();
    t.thing('its own', f.object);
    // what was in nothing goes into the hand, and from there to where what is let go of goes
    ann.take('R', cup, { now: true });
    s.run(0.4);
    s.cast.free(cup);
    s.run(0.1);
    t.say('loose', cup.parent === loose, cup.position, cup.quaternion);
    ann.lead(0, 1.6, 1, 0.4);
    s.run(0.2);
    ann.lead(0.1, 1.7, 1.1, 0.5);
    s.run(0.4);
  }),
  ...each('perform goes through others', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual'), cal = s.body('cal', 'child', { stance: 'Sit' });
    cal.fixed = true;
    cal.place(0.3, 3.4, 0);
    ann.place(0, -2, 0).goTo(0, 2, { then: s.says('ann there') });
    ben.place(0, 2, Math.PI).goTo(0, -2, { then: s.says('ben there') });
    s.until();
    ann.goTo(0.4, 5, { then: s.says('ann past') });
    ben.goTo(0.1, 5.5, { straight: true, pace: 'Run', care: 0, then: s.says('ben past') });
    s.until();
  }),
  ...each('perform finds its way out', (t, body) => {
    // moved by the scene behind a box as it sets off
    const s = new Stage(t, { solids: [box(0, 1.63, 1.6, 0.35, 0.45), box(0, 2.6, 1.6, 0.8)] }), ann = s.body('ann', body), f = ann.flexoid;
    ann.place(-0.69, 1.93, 0).goTo(-0.55, 1.97, { then: s.says('there') });
    s.step();
    ann.at.set(-0.55, 0, 1.34);
    s.until(10);
    // a corridor, set off in it turned towards one side
    s.world({ solids: [box(0, -0.5, 8, 1), box(0, 0.7, 8, 1)] });
    const ben = s.join('ben', f);
    for (const yaw of [Math.PI + 50 * DEG, Math.PI - 50 * DEG]) {
      ben.place(0, 0.1, yaw).goTo(2.2, 0.1, { then: s.says('through') });
      s.until(10);
    }
    // a door narrower than the room a body is given, and past the corner of a table to a place against it
    const l = 0.67 - 0.325 + 3, r = 3 - 0.67 - 0.325;
    s.world({ solids: [box(0, -3, 6, 0.2, 2.5), box(-3, 0, 0.2, 6, 2.5), box(3, 0, 0.2, 6, 2.5), box(-3 + l / 2, 3, l, 0.2, 2.5), box(3 - r / 2, 3, r, 0.2, 2.5), box(0, -0.6, 1.8, 0.8)] });
    const cal = s.join('cal', f);
    cal.place(-1.6, 3.6, Math.PI).goTo(1, -0.9, { then: s.says('in') });
    s.until(15);
  }),
  ...each('perform goes to a corner where a child stands', (t, body) => {
    const s = new Stage(t, { solids: [box(0, 0, 1.6, 0.8)] }), ann = s.body('ann', body), kid = s.body('kid', 'child');
    kid.place(0.6, -1, 0);
    ann.place(1.6, -0.6, -Math.PI / 2).goTo(0.3, -0.58, { then: s.says('there') });
    s.until(10);
    // out along a table a little turned, from between it and its chair
    const yaw = -0.018;
    s.world({ solids: [box(0, 0, 1.206, 0.686, 0.75, yaw), box(-0.125, 0.815, 0.45, 0.45, 0.9, yaw), box(0.365, 0.791, 0.45, 0.45, 0.9, yaw), box(-0.209, -0.949, 0.45, 0.45, 0.9, yaw), box(-1.161, 1.6, 1.32, 0.366, 2, yaw)] });
    const ben = s.join('ben', ann.flexoid);
    ben.place(-0.105, 0.497, 0).goTo(2.885, -1.349, { then: s.says('out') });
    s.until(12);
  }),
  ...each('perform is stopped with no time', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual'), k = size(ann);
    ann.place(0, 0, 0);
    ben.place(1.6, 0.4, Math.PI);
    const bag = s.thing('bag', aBag(), v(0, 0, 0)), head = ann.flexoid.getBone('Head');
    // (a palm to its own jaw: the place and the turn of the hand are the head's, as it is turned to whom it watches)
    const jaw = () => head.localToWorld(v(-0.09, 0.02, 0.09).multiplyScalar(k));
    const lie = () => ((h) => handTurn('R', v(-0.15, 0.95, -0.25).applyQuaternion(h), v(-0.85, 0, 0.5).applyQuaternion(h)))(head.getWorldQuaternion(new Quaternion()));
    ann.watch(ben).reach('R', jaw, { grasp: false, turn: lie, pole: v(-0.25, -1, 0.2) }).take('L', bag, { now: true, keep: hanging });
    ben.goTo(1.6, -2.5);
    for (let i = 0; i < 90; i++) {
      s.step();
      if (i % 9 === 4) for (let j = 0; j < 3; j++) s.step(0);
    }
    // and what is asked for at once is there at once
    ann.reach('L', before(ann, 0.2, 1.1, 0.45), { ease: 0 });
    s.step(0);
    s.step(0);
    s.step();
  }),
];

// ---- looking -----------------------------------------------------------------------------------------------------------------
const looks = (): Scene[] => [
  ...each('perform looks about', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    s.run(0.2);
    const y = ann.eyes().y, at = (deg: number, far = 3) => v(Math.sin(deg * DEG) * far, y, Math.cos(deg * DEG) * far);
    ann.watch(at(30));
    s.run(1);
    ann.watch(at(-95));
    s.run(1.5);
    ann.watch(at(170));
    s.run(1);
    ann.watch(at(60), { head: 0.5, chest: 0, firm: true });
    s.run(1);
    ann.watch(v(0.3, 0.1, 0.6), { trunk: 0.7 });
    s.run(1);
    ann.watch(null);
    s.run(1);
    t.say('eyes', ann.eyes(), ann.head(), ann.facing);
  }),
  ...each('perform looks round from a seat and a bed', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0).stand('Sit', 0);
    s.run(0.4);
    const y = ann.eyes().y, at = (deg: number) => v(Math.sin(deg * DEG) * 1.4, y, Math.cos(deg * DEG) * 1.4);
    ann.watch(at(70));
    s.run(1);
    ann.watch(at(70), { trunk: 1 });
    s.run(1);
    ann.watch(at(-120), { trunk: 1 });
    s.run(1.5);
    ann.watch(null);
    s.run(1);
    ann.stand('Lie', 0);
    s.run(0.4);
    for (const side of [1, -1]) {
      ann.watch(v(0.8 * side, 1.5, ann.eyes().z + 0.5), { trunk: 0.3 });
      s.run(1.2);
      s.step(0);
    }
    ann.watch(null);
    s.run(1);
    ann.stand('Sit');
    s.run(0.6);
  }),
  ...each('perform watches somebody go by', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual'), lamp = s.thing('lamp', new Object3D(), v(0, 2, 4));
    ann.place(0, 0, 0).watch(ben);
    ben.watch(ann, { firm: true });
    ben.place(-2.5, 1.6, Math.PI / 2).goTo(2.5, 1.6);
    s.until();
    ann.watch(lamp);
    s.run(1, () => (lamp.position.x += 0.02));
  }),
];

// ---- reaching ----------------------------------------------------------------------------------------------------------------
const reaches = (): Scene[] => [
  ...each('perform reaches for a place', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0.3);
    s.run(0.3);
    ann.reach('R', before(ann, -0.15, 1.2, 0.45), { ease: 0.3, then: s.says('near'), fail: s.fails('near') });
    s.run(0.8);
    ann.reach('R', before(ann, -0.2, 1, 0.55), { ease: 0.4, then: s.says('far'), fail: s.fails('far') });
    s.run(1);
    ann.reach('R', null, { ease: 0.3 });
    s.run(0.5);
    ann.reach('L', before(ann, 0.3, 1.3, 0.35), { turn: new Quaternion().setFromEuler(new Euler(0.3, 0.2, 1)), pole: v(1, 0, 0), wrist: true, then: s.says('turned') });
    s.run(0.8);
    ann.reach('L', null);
    s.run(0.5);
  }),
  ...each('perform reaches all round itself', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    s.run(0.2);
    for (const [x, y, z] of [[-0.6, 0.6, 0], [-0.4, 1.8, 0], [-0.2, 0.9, 0.5], [0.2, 1.2, 0.25], [0, 1.5, -0.3], [-0.6, 1.2, 0.25], [0.2, 0.6, 0.5], [-0.4, 0.9, -0.3], [-0.2, 1.7, 0.55]]) {
      let failed = false;
      ann.reach('R', before(ann, x, y, z), { ease: 0.3, then: s.says('there'), fail: (why) => (s.fails('not there')(why), (failed = true)) });
      s.step();
      if (failed) ann.reach('R', null, { ease: 0.2 });
      s.run(failed ? 0.2 : 0.7);
      ann.reach('R', null, { ease: 0.2 });
      s.run(0.3);
    }
  }),
  ...each('perform is sent on, and after a handle that moves', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), door = s.thing('door', new Object3D(), v(0, 0, 0)), knob = aKnob();
    door.add(knob);
    ann.place(0, 0, 0);
    s.run(0.3);
    ann.reach('R', before(ann, -0.3, 1.45, 0.4), { ease: 0.3 });
    s.run(0.6);
    ann.reach('R', before(ann, -0.1, 0.95, 0.42), { ease: 0.4, then: s.says('on') });
    s.run(0.2);
    ann.reach('R', before(ann, -0.4, 1.2, 0.3), { ease: 0.4, turn: () => new Quaternion().setFromEuler(new Euler(0, 0.4, -0.5)), then: s.says('and on') });
    s.run(0.8);
    ann.reach('R', null, { ease: 0.2 });
    s.run(0.1);
    knob.position.copy(before(ann, -0.25, 1.1, 0.45));
    ann.reach('R', knob, { ease: 0.3, then: s.says('knob') });
    s.run(0.8, () => (door.rotation.y -= 0.004));
    ann.reach('R', null, { ease: 0.4 });
    s.run(0.6, () => (door.position.x += 0.6 * DT));
    // one well over the shoulder is not gone for
    door.position.set(0, 0, 0), door.rotation.set(0, 0, 0);
    knob.position.copy(before(ann, -0.2, 1.75, 0.6));
    ann.reach('R', knob, { ease: 0.3, then: s.says('over'), fail: s.fails('over') });
    s.run(0.5);
    // and one that goes out of reach is let go of
    knob.position.copy(before(ann, -0.2, 1.1, 0.45));
    ann.reach('R', knob, { ease: 0.2, fail: s.fails('lost') });
    s.run(1.5, () => (door.position.z += 0.5 * DT));
  }),
  ...each('perform points', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), far = v(6, 2.6, 5);
    ann.place(0, 0, 0);
    ann.point('L', far, { then: s.says('shown') });
    s.run(1);
    ann.point('L', v(-2, 1.2, 6), { hand: 'open', palm: 'in' });
    s.run(1);
    ann.point('L', v(0.5, 1.4, -6), { fail: s.fails('behind') });
    s.run(1.2);
    ann.point('L', null);
    ann.point('R', () => v(-1, 6, 0.1), { ease: 0.3 });
    s.run(0.8);
    ann.reach('R', before(ann, -0.2, 1.2, 0.4));
    s.run(0.6);
  }),
  ...each('perform brings a point of a thing to a place', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), strap = s.thing('strap', aStrap(), v(0, 0, 0));
    ann.place(0, 0, 0).take('R', strap, { now: true });
    const place = before(ann, -0.1, 1.25, 0.38);
    ann.reach('R', () => place, { by: 'tip', ease: 0.4, then: s.says('the tip') });
    s.run(1.2);
    place.copy(before(ann, -0.2, 1.1, 0.42));
    s.run(0.4);
    ann.reach('R', place, { by: [0, 0.1, 0], ease: 0.4, then: s.says('its middle') });
    s.run(1);
    ann.reach('R', place, { by: 'no such spot' });
    s.run(0.4);
  }),
];

// ---- clips and gestures ------------------------------------------------------------------------------------------------------
const acts = (): Scene[] => [
  ...each('perform plays and shows', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body, { stance: 'Stand' });
    ann.place(0, 0, 0);
    ann.play('Shrug', { then: () => (t.say('shrugged'), ann.turnTo(0.4, s.says('and turned'))) });
    s.until();
    ann.play('DrawPistol');
    s.until();
    ann.play('Wait');
    s.run(0.4);
    ann.play('Bow', { hold: true, speed: 1.4, at: 0.2, fade: 0.1, then: s.says('bowed') });
    s.until();
    ann.stand('Idle', { fade: 0.1 });
    ann.gesture('Nod', { then: s.says('never') });
    s.run(0.3);
    ann.gesture('Nod', { then: s.says('nodded') });
    s.run(2.5);
    ann.gesture('Point', { part: 'R', fade: 0.1, then: s.says('never') });
    s.run(0.3);
    ann.gesture(null);
    s.run(0.4);
    ann.play('Attack', { then: s.says('never') });
    s.run(0.3);
    ann.goTo(1, 1);
    s.until();
  }),
  ...each('perform is made anew as it plays', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), f = ann.flexoid;
    ann.place(0, 0, 0);
    ann.gesture('Point', { then: s.says('pointed') });
    ann.play('Bow', { then: s.says('bowed') });
    s.run(0.3);
    f.setBody({ height: f.rig.params.height + 0.1 });
    s.run(0.5);
    s.until(6);
    ann.play('Attack', { then: s.says('struck') });
    s.run(0.2);
    f.setLeftHanded(true);
    s.until(4);
    s.run(1);
  }),
  ...each('perform stands the other way round', (t, body) => {
    const s = new Stage(t), f = figure(body), couch = handled(new Object3D(), { seats: [{ at: [0, 0.45, 0] }] });
    s.world({ terrain: solidWorld([{ on: couch, at: [0, 0, -0.1], size: [0.8, 0.45, 0.7] }]) });
    s.thing('couch', couch, v(0, 0, -2));
    const ann = s.join('ann', f, { play: (name, o) => (t.say(`plays ${name}`, o.mirror === undefined ? 2 : o.mirror), f.play(name, o)) });
    const ben = s.body('ben', 'usual', { stance: 'Listen', mirror: true });
    ann.place(0, 0, 0);
    ben.place(2, 0, 0);
    ann.stand('Listen', 0);
    s.run(0.4);
    ann.stand('Listen', { mirror: true, fade: 0 });
    s.run(0.4);
    ann.goTo(0, 1);
    s.until();
    ann.play('Nod');
    s.until();
    ann.turnTo(1.2);
    s.until();
    ann.sit(couch);
    s.until();
    ann.rise();
    s.until();
    ann.play('Wait', { mirror: true, fade: 0 });
    ann.stand('Wait', { mirror: false });
    ann.stand('Wait', 0.2);
    s.run(0.5);
  }),
];

// ---- sitting -----------------------------------------------------------------------------------------------------------------
/** A table, and a bench at it that two sit on. */
function atTable(t: Tale, body: Body): { s: Stage; bench: Object3D; ann: Performer; ben: Performer } {
  const s = new Stage(t), bench = aBench();
  s.world({ terrain: solidWorld([box(0, 2.6, 1.6, 0.8), { on: bench, at: [0, 0, -0.05], size: [1.2, 0.45, 0.35] }]) });
  s.thing('bench', bench, v(0, 0, 1.68));
  const ann = s.body('ann', body), ben = s.body('ben', 'usual');
  ann.place(-0.5, 0.6, 0);
  ben.place(0.5, 0.6, 0);
  return { s, bench, ann, ben };
}
const sits = (): Scene[] => [
  ...each('perform sits on a seat', (t, body) => {
    const s = new Stage(t, { solids: [box(2, 2, 0.5, 0.5, 0.45)] }), ann = s.body('ann', body), seat: Seat = { at: v(2, 0.45, 2), yaw: Math.PI / 2 };
    ann.place(0, 0, 0).sit(seat, { then: s.says('sat') });
    s.until();
    t.say('seated', ann.seat === seat, ann.fixed);
    ann.gesture('Wave', { part: 'L' });
    ann.sit(seat, { now: true });
    s.run(0.5);
    ann.rise({ then: s.says('up') });
    s.run(0.4);
    t.say('seated', ann.seat === seat);
    s.until();
    ann.goTo(0, 0);
    s.until();
    // found seated, on a seat of another height; told to go, to jump, to turn, it gets up first
    ann.sit({ at: v(-2, 0.6, 0), yaw: 0 }, { now: true, then: s.says('found') });
    ann.goTo(-2, 1.5, { then: s.says('gone') });
    s.until();
    ann.sit({ at: v(-2, 0.4, 2.5), yaw: 1 }, { now: true });
    ann.jump(0.6, s.says('jumped'));
    // (up first; and one who jumps on the spot is not said to be busy)
    s.until();
    s.run(3);
    ann.sit({ at: v(-2, 0.4, 2.5), yaw: 1 }, { now: true });
    ann.turnTo(-1, s.says('turned'));
    s.until();
    ann.sit({ at: v(-2, 0.4, 2.5), yaw: 1 }, { now: true });
    ann.sit({ at: v(-1, 0.45, 0.5), yaw: 2, tuck: 0.15 }, { pace: 'Run', care: 0.5, then: s.says('elsewhere') });
    s.until();
    ann.sit(ann.seat!, { now: true });
    s.run(0.3);
    ann.rise();
    s.until();
  }),
  ...each('perform sits on a chair at a table', (t, body) => {
    const s = new Stage(t), f = figure(body), c = f.contacts('Sit')!, chair = handled(new Object3D(), { seats: [{ at: [0, c.seat[1], c.seat[2]], tuck: 0.2 }] });
    const world: (Solid | Mounted)[] = [], parts: Object3D[] = [];
    s.world({ terrain: solidWorld(world), write: (thing, m, why) => (t.say(`written ${why}`), parts.push(thing), writeInto(thing, m, why)) });
    s.thing('chair', chair, v(2, 0, 0));
    world.push({ on: chair, at: [0, 0, 0.1], size: [0.46, c.seat[1], 0.4] }, box(2, 1, 1.4, 0.8));
    const ann = s.join('ann', f);
    ann.place(0, 0, 0).sit(chair, { then: s.says('sat') });
    s.until();
    ann.rise({ then: s.says('up') });
    s.until();
    // stopped as it draws it in, and as it pushes it back
    ann.sit(chair);
    for (let i = 0; i < 1200 && chair.position.z < 0.06; i++) s.step();
    ann.halt();
    s.run(0.5);
    ann.rise();
    for (let i = 0; i < 300 && chair.position.z > 0.03; i++) s.step();
    ann.halt();
    s.run(0.5);
    ann.rise();
    s.until();
    ann.sit(chair);
    s.until();
    ann.place(0, 0, 0);
    s.run(0.3);
    t.say('parts', parts.length);
  }),
  ...each('perform sits as it can', (t, body) => {
    // without the clips to sit down and to stand up with, and with another way to sit asked for meanwhile
    const s = new Stage(t), f = figure(body), chair = handled(new Object3D(), { seats: [{ at: [0, 0.45, -0.05], tuck: 0.2 }] }), couch = handled(new Object3D(), { seats: [{ at: [0, 0.45, 0], turn: 90 }] });
    s.thing('chair', chair, v(0, 0, -1.03));
    s.thing('couch', couch, v(1, 0, 1));
    couch.scale.x = -1;
    const ann = s.join('ann', f, { play: (name, o) => (name === 'SitDown' || name === 'StandUp' ? null : f.play(name, o)) });
    ann.place(0, 0, 0).sit(couch, { now: true });
    s.run(0.2);
    ann.place(0, -2.2, 0).sit(chair, { then: s.says('sat') });
    let asked = false;
    s.until(15, () => { if (ann.seat && !asked) (asked = true), ann.stand('Wave'); });
    s.run(0.3);
    ann.rise({ then: s.says('up') });
    s.until();
    s.world();
    const ben = s.join('ben', f);
    ben.place(0, -2.2, 0).sit(chair, { then: s.says('sat') });
    s.until(15, () => { if (f.playing === 'SitDown' && ben.stance !== 'Wave') ben.play('Wave'); });
    ben.play('SitDown');
    s.run(0.2);
    ben.stand('Sit');
    s.run(0.3);
    ben.play('Startled', { then: s.says('never') });
    s.run(0.4);
    ben.goTo(-2, 0);
    s.until();
  }),
  ...each('perform two sit on a couch', (t, body) => {
    const s = new Stage(t), couch = aCouch();
    s.world({ terrain: solidWorld([{ on: couch, at: [0.35, 0, -0.1], size: [1.5, 0.45, 0.7] }]) });
    s.thing('couch', couch, v(0, 0, 2));
    const ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ann.place(0.9, 3.4, Math.PI).sit(couch, { then: s.says('ann sat') });
    ben.place(0.5, 3.6, Math.PI).sit(couch, { then: s.says('ben sat') });
    s.until(15);
    ann.sit(couch, { seat: 0, fail: s.fails('hers') });
    ann.sit(couch, { seat: 1, fail: s.fails('his') });
    s.run(0.3);
    // (it goes with them when it is moved)
    couch.position.x += 0.5, couch.rotation.y += 0.3;
    s.run(0.2);
    ann.rise();
    s.run(0.3);
    ann.stand('Idle');
    ann.goTo(1.4, 3.6, { then: s.says('ann gone') });
    s.until(12);
    ben.goTo(-1, 4, { then: s.says('ben gone') });
    s.until(12);
    ann.sit(couch, { now: true });
    s.run(0.2);
    s.cast.reset();
    s.run(0.4);
  }),
  ...each('perform two at a bench', (t, body) => {
    const { s, bench, ann, ben } = atTable(t, body);
    ann.sit(bench, { then: s.says('ann sat') });
    ben.sit(bench, { then: s.says('ben sat') });
    s.until(15);
    ann.rise();
    s.until(6);
    ben.rise();
    s.until(6);
    ben.goTo(0, 3.4, { then: s.says('round') });
    s.until(15);
    ben.sit(bench, { now: true });
    ben.rise();
    s.run(1);
    ben.stand('Wait');
    ben.place(2, 0);
    // everyone is stood up as she sits down
    ann.sit(bench);
    for (let i = 0; i < 900 && !ann.seat; i++) s.step();
    s.cast.reset();
    s.run(0.3);
  }),
  ...each('perform a bench drawn in by one who is gone', (t, body) => {
    const { s, bench, ann, ben } = atTable(t, body);
    let drew: Performer | null = null;
    s.cast.on((e) => { if (e.kind === 'moved') drew ??= e.who; });
    ann.sit(bench);
    ben.sit(bench);
    s.until(15);
    const stays = drew === ann ? ben : ann;
    s.part(drew === ann ? ann : ben);
    stays.rise();
    s.until(6);
    stays.goTo(0.5, 0.6, { then: s.says('back') });
    s.until(15);
  }),
  ...each('perform a bench that waits for another', (t, body) => {
    const { s, bench, ann, ben } = atTable(t, body);
    ben.place(2.5, -3, 0);
    ann.sit(bench, { then: s.says('ann sat') });
    ben.sit(bench, { then: s.says('never') });
    s.run(4);
    ben.goTo(3, -3);
    s.run(4);
    ann.rise();
    s.until(8);
    // she gets up as he draws it in
    ben.sit(bench, { now: true, seat: 1 });
    ann.sit(bench, { seat: 0 });
    for (let i = 0; i < 900 && bench.position.z < 1.72; i++) s.step();
    ben.rise();
    s.until(10);
    // one who stands before it keeps it from being drawn in; beside it, not
    ben.place(0.35, 2.03, Math.PI);
    ann.place(-0.5, 0.6, 0).sit(bench, { seat: 0 });
    s.run(6);
    ben.goTo(2, 0);
    s.run(4);
    ann.sit(bench, { now: true, seat: 0 });
    ann.rise();
    s.until(8);
  }),
  ...each('perform sits by the gap a body fits, and past a child', (t, body) => {
    // three chairs a little short of a table: in by the end of the row, and along between the chairs and the table
    const s = new Stage(t), world: (Solid | Mounted)[] = [box(0, 1.2, 3, 0.8)];
    s.world({ terrain: solidWorld(world) });
    const chairs = [-0.7, 0, 0.7].map((x, i) => {
      const chair = s.thing(`chair ${i}`, handled(new Object3D(), { seats: [{ at: [0, 0.45, -0.05], tuck: 0.2 }] }), v(x, 0, 0.22));
      world.push({ on: chair, size: [0.46, 0.45, 0.4] });
      return chair;
    });
    const ann = s.body('ann', body), kid = s.body('kid', 'child');
    kid.place(4, -2, 0);
    ann.place(0, -1, 0).sit(chairs[1], { then: s.says('sat') });
    s.until();
    // a child standing still at the far end of the gap between a bench and its table
    const bench = handled(new Object3D(), { seats: [-0.55, 0, 0.55].map((x) => ({ at: [x, 0.45, 0] as [number, number, number], tuck: 0.2 })) });
    s.world({ terrain: solidWorld([box(0, 2.6, 1.6, 0.8), { on: bench, at: [0, 0, -0.05], size: [1.6, 0.45, 0.35] }]) });
    s.thing('bench', bench, v(0, 0, 1.68));
    const ben = s.join('ben', ann.flexoid), cal = s.join('cal', kid.flexoid);
    cal.place(-0.7, 1.95, 0);
    ben.place(0.3, 3.24, Math.PI).sit(bench, { seat: 2, then: s.says('sat') });
    s.until();
  }),
  ...each('perform a bench with one behind it and beside it', (t, body) => {
    const { s, bench, ann, ben } = atTable(t, body);
    for (const [x, z] of [[0, 1.2], [1, 1.68]]) {
      ben.place(x, z, Math.PI);
      ann.place(-0.5, 0.6, 0).sit(bench, { seat: 0, then: s.says('sat') });
      s.until(15);
      ann.rise({ then: s.says('up') });
      s.until(8);
    }
    // a seat that is part of nothing, sat on again at a stroke, is as far in
    const seat: Seat = { at: v(0, 0.45, -2), yaw: 0, tuck: 0.2 };
    ben.place(3, 0);
    ann.place(0, -3, 0).sit(seat);
    s.until(15);
    ann.sit(seat, { now: true });
    ann.play('Startled', { then: s.says('never') });
    s.run(0.6);
    ann.goTo(-2, 0, { then: s.says('gone') });
    s.until(10);
  }),
];

// ---- things ------------------------------------------------------------------------------------------------------------------
const handles = (): Scene[] => [
  ...each('perform takes a thing, gives it, puts it down', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ann.place(0, 0, 0);
    ben.place(0, 1.1, Math.PI);
    const cup = s.thing('cup', new Object3D(), before(ann, -0.2, 1, 0.45));
    ann.watch(v(3, ann.eyes().y, 0.5));
    ann.take('R', cup, { then: s.says('taken') });
    s.run(1.6);
    t.say('holder', s.cast.holder(cup) === ann, ann.has('R')?.velocity, ann.has('L') === null);
    ann.give('R', ben, { then: s.says('given'), fail: s.fails('given') });
    s.run(2);
    const p = s.cast.holder(cup) ?? ben, hand = p.flexoid.holding('L') === cup ? 'L' : 'R';
    p.put(hand, before(p, hand === 'L' ? 0.2 : -0.2, 0.95, 0.45), { onto: s.scene, then: s.says('put'), fail: s.fails('put') });
    s.run(2);
  }),
  ...each('perform carries a cup', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    const cup = s.thing('cup', aCup(), before(ann, -0.2, 1, 0.45));
    s.run(0.2);
    ann.take('R', cup, { then: s.says('taken') });
    s.run(1.4);
    ann.goTo(0, 2);
    s.until();
    ann.sit({ at: v(1, ann.flexoid.contacts('Sit')!.seat[1], 2), yaw: 0 });
    s.until();
    s.run(0.5);
    ann.put('R', before(ann, -0.2, 0.75, 0.42), { then: s.says('put'), fail: s.fails('put') });
    s.run(1.6);
  }),
  ...each('perform drinks and hands it over', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual'), cup = s.thing('cup', aCup(), v(0, 0, 0));
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    ann.flexoid.hold(cup, 'L');
    ann.watch(v(-2, ann.eyes().y, 1.5));
    s.run(0.6);
    ann.gesture('Drink', { then: s.says('drunk') });
    s.run(3);
    ann.watch(null);
    ann.give('L', ben, { hand: 'R', then: s.says('given'), fail: s.fails('given') });
    s.run(2.2);
  }),
  ...each('perform eats', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    const burger = s.thing('burger', aBurger(), before(ann, -0.2, 0.84, 0.42)), apple = s.thing('apple', anApple(), before(ann, 0.2, 1, 0.4));
    s.run(0.2);
    ann.take('R', burger, { then: s.says('taken'), fail: s.fails('taken') });
    s.run(1.4);
    ann.gesture('Eat', { part: 'R', loop: false });
    s.run(3);
    ann.put('R', before(ann, -0.2, 0.8, 0.42), { then: s.says('put'), fail: s.fails('put') });
    s.run(1.6);
    ann.take('L', apple, { ease: 0.3 });
    s.run(1.2);
    ann.gesture('Eat', { part: 'L', loop: false });
    s.run(3);
  }),
  ...each('perform lays a hand on things and takes one from the game', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), f = ann.flexoid;
    ann.place(0, 0, 0);
    const bar = s.thing('bar', handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], front: [0, 0, 1], thick: 0.02 }] }), before(ann, -0.2, 1.15, 0.45)), crate = s.thing('crate', new Object3D(), before(ann, 0.4, 1.2, 0.3));
    s.run(0.2);
    ann.reach('R', bar, { then: s.says('on it') });
    s.run(0.8);
    ann.reach('R', bar, { grasp: false });
    s.run(0.4);
    ann.reach('R', null);
    s.scene.updateWorldMatrix(true, true);
    f.hold(crate, 'L', { ease: 0.2 });
    s.run(0.4);
    f.release('L');
    s.run(0.3);
  }),
  ...each('perform carries a case', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    const bag = s.thing('bag', aBag(), before(ann, -0.22, 1.2, 0.45));
    bag.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(v(0, 0, -1), v(1, 0, 0), v(0, -1, 0)));
    s.run(0.2);
    ann.take('R', bag, { keep: hanging, then: s.says('taken'), fail: s.fails('taken') });
    s.run(1.8);
    ann.goTo(0.5, 2, { pace: 'Run' });
    s.until(8);
    t.say('how', bag.quaternion, ann.has('R')?.blocked);
    ann.put('R', before(ann, -0.2, 0.95, 0.4), { onto: s.scene, turn: new Euler(0, 0.4, Math.PI / 2), then: s.says('put'), fail: s.fails('put') });
    s.run(1.6);
    // held by a keep of the scene's own, which is taken off it again
    ann.take('R', bag, { now: true });
    ann.keep('R', (_thing, wants, out) => (out.at.copy(wants.at).setY(wants.at.y + 0.05), out.turn.copy(wants.turn), out));
    s.run(0.6);
    ann.keep('R', null);
    s.run(0.3);
    ann.keep('L', hanging);
    ann.reach('R', before(ann, -0.3, 1, 0.4));
    s.run(0.6);
  }),
  ...each('perform takes a case out of a cupboard', (t, body) => {
    const s = new Stage(t), f = figure(body), k = f.rig.params.height / 1.75, board = (x: number, y: number, z: number, w: number, h: number, d: number): Solid => ({ at: v(x * k, y * k, z * k), size: v(w * k, h * k, d * k) });
    const world = [board(0, 0.97, 0.73, 0.7, 0.03, 0.36), board(0, 1.6, 0.73, 0.7, 0.03, 0.36), board(0, 0.97, 0.92, 0.7, 0.66, 0.03), board(-0.36, 0.97, 0.73, 0.03, 0.66, 0.36), board(0.36, 0.97, 0.73, 0.03, 0.66, 0.36)];
    s.world({ terrain: solidWorld(world) });
    const ann = s.join('ann', f), bag = s.thing('bag', aBag(), v(-0.1 * k, 1.37 * k, 0.72 * k));
    bag.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ');
    ann.place(0, 0.12 * k, 0);
    s.run(0.2);
    ann.take('R', bag, { keep: hanging, way: v(0, 0, -1), then: s.says('taken'), fail: s.fails('taken') });
    s.run(3);
    ann.put('R', before(ann, -0.45, 0.8, 0.33), { lie: 'flat', face: ann, then: s.says('put'), fail: s.fails('put') });
    s.run(1.8);
    ann.take('R', bag, { by: 0.1, then: s.says('again'), fail: s.fails('again') });
    s.run(1.8);
    ann.put('R', before(ann, -0.3, 0.8, 0.4), { face: 0.5, ease: 0.3 });
    s.run(1.2);
  }),
  ...each('perform has something caught on a wall', (t, body) => {
    // (a board by its edge, across a passage that a body goes through and the board does not)
    const s = new Stage(t, { terrain: solidWorld([box(-0.8, 2.2, 1, 1.4, 2.5), box(0.8, 2.2, 1, 1.4, 2.5)]) }), ann = s.body('ann', body);
    const board = s.thing('board', handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }], weight: [0, 0, 0.2], box: { at: [0, 0, 0.2], size: [0.9, 0.1, 0.3] } }), v(0, 0, 0));
    ann.place(0, 0, 0).take('R', board, { now: true, keep: hanging });
    s.run(0.3);
    ann.goTo(0, 3.5, { straight: true, then: s.says('through') });
    s.until(5);
    t.say('caught', ann.has('R')?.blocked);
    ann.goTo(0, 0, { straight: true });
    s.until(5);
  }),
  ...each('perform handles things of every kind', (t, body) => {
    const SIZES: Record<HandledKind, KindBox> = {
      key: { size: [0.022, 0.003, 0.07] }, sheet: { size: [0.21, 0.001, 0.297] }, book: { size: [0.15, 0.03, 0.22] }, bar: { size: [0.022, 0.022, 0.6] },
      cup: { at: [0, 0.0475, 0], size: [0.076, 0.095, 0.076] }, bucket: { at: [0, 0.19, 0], size: [0.26, 0.38, 0.26] }, sack: { at: [0, 0.25, 0], size: [0.34, 0.5, 0.3] }, box: { at: [0, 0.035, 0], size: [0.16, 0.07, 0.1] },
    };
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    for (const kind of HANDLED_KINDS) {
      const thing = s.thing(kind, handledAs(new Object3D(), kind, SIZES[kind]), before(ann, -0.18, 0.95, 0.42));
      ann.take('R', thing, { ease: 0.3, then: s.says('taken'), fail: s.fails('taken') });
      s.run(1.4);
      ann.put('R', before(ann, -0.15, 0.95, 0.4), { ease: 0.3, look: false });
      s.run(0.5);
      s.cast.reset();
      s.step();
      s.scene.remove(thing);
      s.what.pop();
    }
  }),
];

// ---- whose a thing is --------------------------------------------------------------------------------------------------------
const changes = (): Scene[] => [
  ...each('perform a thing goes from hand to hand', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    const cup = s.thing('cup', aCup(), before(ann, -0.2, 1, 0.45));
    ann.take('R', cup, { ease: 0.3 });
    s.run(1.2);
    ann.give('R', ben, { hand: 'R', ease: 0.3 });
    s.run(1.6);
    const has = s.cast.holder(cup) ?? ann;
    has.put('R', before(has, -0.2, 0.95, 0.42), { ease: 0.3 });
    s.run(1.2);
    ben.take('R', cup, { ease: 0.3, fail: s.fails('ben') });
    s.run(0.2);
    // the scene takes it away
    cup.position.set(3, 0, 3);
    s.run(0.6);
    ann.take('R', cup, { now: true });
    s.run(0.2);
    ann.take('L', cup, { now: true });
    s.run(0.2);
    cup.position.copy(before(ann, 0.25, 0.95, 0.4));
    ann.take('L', cup, { ease: 0.3, then: s.says('again') });
    s.run(1);
    s.cast.reset();
    s.run(0.2);
  }),
  ...each('perform a pistol goes back to its holster', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body, {}, { parts: { hip: 'holster' } }), f = ann.flexoid;
    ann.place(0, 0, 0);
    const far = s.thing('far', aCup(), before(ann, -0.2, 1, 2.5)), near = s.thing('near', aCup(), before(ann, -0.2, 1, 0.45));
    ann.take('R', far, { fail: s.fails('far'), then: s.says('never') });
    s.run(1.2);
    const gun = f.thing('hipR')!;
    f.hold(gun, 'R');
    ann.take('R', near, { now: true });
    s.run(0.2);
    t.say('in the holster', gun.parent !== s.scene, gun.position);
    f.hold(gun, 'R');
    s.scene.attach(gun);
    ann.take('R', near, { now: true });
    s.run(0.2);
    ann.take('R', gun, { now: true });
    s.run(0.1);
    ann.take('L', gun, { now: true });
    s.run(0.2);
    ann.take('L', near, { now: true });
    s.run(0.2);
    t.say('gun', gun.position, gun.quaternion);
  }),
  ...each('perform the scene takes a thing back', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual'), f = ann.flexoid, b = ben.flexoid;
    ann.place(0, 0, 0);
    ben.place(1.2, 0, Math.PI);
    const cup = s.thing('cup', aCup(), before(ann, -0.25, 1, 0.35));
    ann.take('R', cup, { now: true });
    s.run(0.3);
    ann.put('R', before(ann, -0.3, 0.9, 0.4), { ease: 0, then: s.says('never') });
    cup.position.x += 0.4;
    s.run(0.5);
    // what the game passes from hand to hand itself, and what it took from a cart goes back there
    const apple = new Object3D(), cart = s.thing('cart', new Object3D(), before(ann, -0.4, 0.8, 0.4)), mug = aCup(), plate = s.thing('plate', new Object3D(), before(ann, -0.3, 1, 0.4));
    f.hold(apple, 'R');
    s.step();
    b.hold(apple, 'L');
    s.step();
    f.release('R');
    b.release('L');
    cart.add(mug);
    cart.rotation.y = 30 * DEG;
    f.hold(mug, 'R');
    s.run(0.1);
    ann.take('R', plate, { now: true });
    s.cast.free(plate);
    f.hold(mug, 'R');
    ann.put('R', before(ann, -0.2, 0.95, 0.35), { turn: new Euler(), then: s.says('put') });
    s.run(1.6);
    t.say('mug', mug.position, mug.quaternion, mug.parent === cart);
    ann.take('R', mug, { now: true });
    s.run(0.2);
    new Object3D().add(s.scene);
    s.run(0.1);
    s.scene.remove(cart);
    s.run(0.1);
    // a shelf the game puts it on, and things in what is not to scale
    ann.take('R', cup, { now: true });
    s.run(0.2);
    plate.attach(cup);
    s.run(0.2);
    for (const k of [0.01, 10]) {
      const node = new Object3D(), c = aCup(), at = before(ann, 0.3, 0.9, 0.35);
      s.scene.add(node);
      node.scale.setScalar(k);
      node.add(c);
      c.position.copy(at).divideScalar(k);
      ann.take('L', c, { now: true });
      s.run(0.2);
      c.position.x += 0.03 / k;
      s.run(0.1);
      c.position.x += 0.3 / k;
      s.run(0.1);
    }
  }),
  ...each('perform what is cut short', (t, body) => {
    const world: (Solid | Mounted)[] = [], s = new Stage(t, { terrain: solidWorld(world) }), ann = s.body('ann', body), ben = s.body('ben', 'usual'), f = ann.flexoid;
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    const cup = s.thing('cup', aCup(), before(ann, -0.2, 1, 0.45)), far = s.thing('far', aCup(), before(ann, -0.2, 1, 2.5)), down = before(ann, -0.2, 0.95, 0.42);
    const until = (ok: () => boolean) => { for (let i = 0; i < 180 && !ok(); i++) s.step(); };
    // everyone reset, or the thing taken, as it slides to its place
    ann.take('R', cup, { now: true });
    ann.put('R', down);
    until(() => !f.holding('R'));
    s.cast.reset();
    s.step();
    ann.take('R', cup, { now: true });
    ann.put('R', down);
    until(() => !f.holding('R'));
    ben.take('R', cup, { now: true });
    s.step();
    cup.removeFromParent();
    s.step();
    const apple = aCup();
    ben.take('R', apple, { now: true });
    s.step();
    apple.removeFromParent();
    s.step();
    // a thing with a box of its own is not in the way of the one who has it
    s.scene.add(cup);
    world.push({ on: cup, at: [0, -0.065, 0], size: [0.08, 0.2, 0.08] });
    ann.take('R', cup, { now: true });
    s.run(0.4);
    world.length = 0;
    s.cast.free(cup);
    ann.take('R', far, { keep: hanging, fail: s.fails('far') });
    s.run(0.8);
    ann.take('R', cup, { now: true });
    ann.gesture('Nod', { then: s.says('never') });
    s.run(0.4);
    ann.gesture(null);
    s.run(0.4);
    // a hand that is not there
    f.setMissing({ hand: 'L' });
    ann.take('L', cup, { now: true, fail: s.fails('no hand') });
    ann.take('L', cup, { fail: s.fails('no hand') });
    s.step();
    s.cast.free(cup);
    ben.take('R', cup, { now: true });
    ben.give('R', ann, { then: s.says('given'), fail: s.fails('given') });
    s.run(1.6);
    ben.give('R', ann, { hand: 'L', fail: s.fails('not to that hand') });
    ann.give('R', ben, { then: s.says('and back'), fail: s.fails('gone') });
    s.run(0.2);
    s.part(ben);
    s.run(0.5);
  }),
  ...each('perform a give that is gone on from', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual'), f = ann.flexoid;
    ann.place(0, 0, 0);
    ben.place(0, 1.1, Math.PI);
    const cup = s.thing('cup', aCup(), v(0, 0, 0)), far = s.thing('far', aCup(), v(-0.2, 1, 4));
    const give = (from: Performer, to: Performer) => from.give('R', to, { hand: 'R', ease: 0.4, then: s.says('given'), fail: s.fails('given') });
    ann.take('R', cup, { now: true });
    give(ann, ben);
    s.run(0.15);
    ben.reach('R', null);
    s.run(1);
    give(ann, ben);
    s.run(0.15);
    ann.reach('R', null);
    s.run(1);
    let off = s.cast.on((e) => { if (e.kind === 'took' && e.who === ben) ben.reach('R', null); });
    give(ann, ben);
    s.run(1.6);
    off();
    off = s.cast.on((e) => { if (e.kind === 'let' && e.who === ben && e.why === 'given') ben.take('R', far, { fail: s.fails('far') }); });
    give(ben, ann);
    s.run(2);
    off();
    // begun anew, and by other means
    give(ann, ben);
    s.run(0.15);
    give(ann, ben);
    s.run(0.2);
    ben.flexoid.hold(cup, 'L');
    s.run(1);
    // into a hand that has something else
    const full = s.thing('full', aCup(), v(0, 0, 0));
    ann.take('R', full, { now: true });
    ben.take('R', cup, { now: true });
    give(ben, ann);
    s.run(1.6);
    s.cast.free(full), s.cast.free(cup);
    // both hands at once, the one's end overtaking the other's
    cup.position.copy(before(ann, 0.2, 1, 0.45)), full.position.copy(before(ann, -0.2, 1, 0.45));
    ben.place(3, 0);
    ann.take('L', cup, { ease: 0.4, then: () => ann.reach('R', before(ann, -0.3, 1.2, 0.4), { then: s.says('reached') }) });
    ann.take('R', full, { ease: 0.4, then: s.says('taken') });
    s.run(1.6);
    // one with a full hand goes to another thing, and one who goes from the cast as it is told
    const next = s.thing('next', aCup(), before(ann, -0.25, 0.95, 0.45));
    ann.take('R', next, { ease: 0.4 });
    s.run(1.2);
    ann.give('L', ben, { fail: () => (t.say('too far'), s.part(ann)) });
    s.run(0.2);
    t.say('has', f.holding('L') === cup, f.holding('R') === next);
  }),
  ...each('perform too far apart to give', (t, body) => {
    for (const apart of [1.4, 2.2]) {
      const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual');
      ann.place(0, 0, 0);
      ben.place(0, apart, Math.PI);
      const cup = s.thing('cup', new Object3D(), before(ann, 0.25, 1, 0.35));
      ann.take('L', cup, { now: true });
      ann.give('L', ben, { then: s.says('given'), fail: s.fails('given') });
      s.run(1.2);
      ann.give('R', ben, { then: s.says('nothing given'), fail: s.fails('nothing given') });
      s.run(0.3);
      ann.reach('R', before(ann, -0.3, 1.1, 0.4));
      s.run(0.3);
    }
  }),
  ...each('perform a give sent on as it falls short', (t, body) => {
    // a child the giver can hold a thing out to and that cannot get to it: in which frame its reach falls short, and
    // then that frame with the giver's hand sent on
    const once = (k: number): number => {
      const s = new Stage(t), a = s.body('ann', body), b = s.body('kid', 'child'), cup = s.thing('cup', new Object3D(), v(0, 0, 0));
      a.place(0, 0, 0);
      b.place(0, 1.4 * size(a), Math.PI);
      cup.position.copy(before(a, 0.25, 1, 0.35));
      a.take('L', cup, { now: true });
      let i = 1, failed = 0;
      a.give('L', b, { fail: (why) => (s.fails('given')(why), (failed = i)) });
      for (; i < 200 && !failed; i++) {
        if (i === k) a.reach('L', before(a, 0.3, 1.1, 0.4));
        s.step();
      }
      t.say('failed', failed);
      return failed;
    };
    once(once(0));
  }),
];

// ---- led, falling and leaping ------------------------------------------------------------------------------------------------
/** Leads one along a way for some seconds, its place given so many times a second. */
function lead(s: Stage, p: Performer, seconds: number, where: (t: number) => [number, number, number?], hz = 10): void {
  const every = Math.round(60 / hz);
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) {
    if (i % every === 0) ((x, z, yaw) => p.lead(x, z, yaw ?? null))(...where(i * DT));
    s.step();
  }
}
const led = (): Scene[] => [
  ...each('perform is led', (t, body) => {
    const s = new Stage(t, { solids: [table()] }), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ben.place(0.15, 2.6, Math.PI);
    ann.place(0, 0, 0);
    lead(s, ann, 2.5, (u) => [0, 1.3 * u]);
    lead(s, ann, 0.8, () => [0, 3.25]);
    lead(s, ann, 1.5, (u) => [0, 3.25 + 3.5 * u], 60);
    // somewhere else at a stroke, and on its own again
    ann.lead(20, 20, 1);
    lead(s, ann, 0.4, () => [20, 20, 1]);
    ann.lead(null);
    ann.goTo(20, 21);
    s.until();
    ann.goTo(20, 30);
    lead(s, ann, 0.7, () => [20, 21.5]);
    ann.place(0, 0);
    s.run(0.2);
  }),
  ...each('perform is led with its face told', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    lead(s, ann, 2, (u) => [1.4 - 0.7 * u, -1.4, 0]);
    lead(s, ann, 0.5, () => [0, -1.4, 0]);
    lead(s, ann, 1.5, (u) => [0, -1.4, Math.min(u, 1) * 2]);
    ann.watch(v(3, 1.6, 2));
    lead(s, ann, 1, (u) => [0, -1.4 - 0.8 * u, 0]);
    ann.play('Shrug');
    lead(s, ann, 1, (u) => [0, -2.2 + 1.3 * u, 0]);
    ann.jump(0.8);
    lead(s, ann, 1, (u) => [0, -0.9 + 1.3 * u, 0]);
  }),
  ...each('perform is led to a seat', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), seat: Seat = { at: v(1, 0.45, 1), yaw: Math.PI / 2 }, front = ann.seatFront(seat);
    t.say('front', front.x, front.z, front.yaw);
    ann.place(0, 0, 0);
    const secs = Math.hypot(front.x, front.z) / 1.3;
    lead(s, ann, secs + 0.5, (u) => [front.x * Math.min(1, u / secs), front.z * Math.min(1, u / secs), ...(u < secs ? [] : [front.yaw]) as [number?]]);
    ann.sit(seat, { then: s.says('sat') });
    lead(s, ann, 2, () => [front.x, front.z, front.yaw]);
    lead(s, ann, 0.3, () => [0, 0, 0]);
    ann.rise({ then: s.says('up') });
    lead(s, ann, 2, () => [front.x, front.z, front.yaw]);
    lead(s, ann, 1, (u) => [front.x, front.z - 1.3 * u]);
    ann.sit(seat, { now: true });
    lead(s, ann, 0.3, () => [5, 5, 0]);
  }),
  ...each('perform is posed every third frame', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ann.every = 3, ann.planting = false, ann.flexoid.expression.on = false;
    ben.every = 2;
    ann.place(0, 0, 0);
    ben.place(1, 0, 0).goTo(1, 3);
    lead(s, ann, 2, (u) => [0, 1.3 * u]);
    lead(s, ann, 0.6, () => [0, 2.6]);
    ann.play('Kick', { then: s.says('kicked') });
    lead(s, ann, 1.6, () => [0, 2.6], 60);
    ann.play('Wave', { loop: false, then: s.says('waved') });
    lead(s, ann, 3, () => [0, 2.6]);
    ann.every = 1, ann.planting = true, ann.flexoid.expression.on = true;
    lead(s, ann, 0.5, () => [0, 2.6]);
  }),
  ...each('perform falls when the ground goes', (t, body) => {
    let open = false;
    const s = new Stage(t, { terrain: { ground: (x) => (open && Math.abs(x) < 1 ? -4 : 0) } }), ann = s.body('ann', body);
    ann.place(0, 0, 0);
    s.run(0.3);
    open = true;
    s.run(2.5);
  }),
  ...each('perform goes over a drop', (t, body) => {
    const s = new Stage(t, { terrain: { ground: (_x, z, y) => (z < 3 && !(y !== undefined && y < 0.7) ? 1.2 : 0) } }), ann = s.body('ann', body), ben = s.body('ben', 'usual');
    ann.place(0, 0, 0).goTo(0, 6, { straight: true, then: s.says('there') });
    // (one that stops short of the edge does not leap)
    ben.place(1, 0, 0).goTo(1, 2.6, { pace: 'Run', straight: true });
    s.until(12);
  }),
  ...each('perform leaps a gap', (t, body) => {
    for (const [wide, from, leaps, pace] of [[1.6, 0, true, 'Run'], [1.2, 0.6, true, 'Run'], [2.6, 0, true, 'Sprint'], [4.5, 1, true, 'Run'], [2.6, 2, false, 'Walk']] as const) {
      const s = new Stage(t, { terrain: { ground: (_x, z, y) => ((z > 5 && z < 5 + wide) || (y !== undefined && y < -0.5) ? -3 : 0) } }), ann = s.body('ann', body);
      ann.leaps = leaps;
      ann.place(0, from, 0).goTo(0, 9, { pace, straight: true, then: s.says('there') });
      s.until(8);
    }
  }),
  ...each('perform jumps', (t, body) => {
    const s = new Stage(t), ann = s.body('ann', body);
    ann.jump(1.2, s.says('jumped'));
    s.run(3.5);
    ann.jump(0.5).goTo(0, 8, { pace: 'Run', then: s.says('there') });
    s.run(1.8);
    ann.jump(1);
    s.until(6);
    ann.jump();
    s.run(0.2);
    ann.jump(1, s.says('never'));
    ann.stand('Wait');
    s.run(1.2);
    // a step up, a slope and a jump down
    s.world({ terrain: { ground: (_x, z) => (z < 1 ? 0 : z < 2 ? 0.18 : z < 4 ? 0.18 + (z - 2) * 0.3 : 0.5) } });
    const ben = s.join('ben', ann.flexoid);
    ben.place(0, 0, 0).goTo(0, 5.5, { straight: true });
    s.run(1.5);
    ben.jump(0.6);
    s.until(8);
    t.say('place', ben.place(0, 1.5).at.clone(), ben.place(0, 0.5, 1, 0.3).at);
  }),
];

export default (): Scene[] => [...falls(), ...sums(), ...goes(), ...looks(), ...reaches(), ...acts(), ...sits(), ...handles(), ...changes(), ...led()];
