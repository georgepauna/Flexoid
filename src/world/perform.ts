import { AnimationAction, Euler, LoopOnce, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { CLIP_INFO, ClipName } from '../anim/clips';
import type { GestureOptions } from '../anim/layer';
import type { Flexoid, PlayOptions } from '../Flexoid';
import { bestGrip, graspsFor, Grip, gripOn, Handling, handlingOf, handOn, handPads, P3, pointFor, thingTurn, weightOf } from '../handling';
import type { Hand, HoldOptions } from '../hold';
import { Locomotion } from '../locomotion';
import { Box, FLAT, Hit, Room, Terrain } from './contact';
import { Framed, handClear, handEnd, handTo, leanTrunk, turnChest, turnHead } from './legs';
import { elbowOf, forced } from '../anim/reach';
import { Planter } from './plant';
import type { Solid } from './ragdoll';
import { Met, Rooms, steer } from './room';
import { SKIN } from './solids';
import { hyp } from '../core/math';

/**
 * Flexoids that act in a place: told where to go, which way to face, what to look at and what to lay a hand on, they
 * do it with their own legs, necks and eyes, round what stands in the place and round each other.
 *
 *     const cast = new Cast({ solids: [{ at: new Vector3(0, 0, 1), size: new Vector3(1.2, 0.75, 0.8) }] });   // a table
 *     const ann = cast.add(flexoidA), ben = cast.add(flexoidB);
 *     ann.place(-2, 0, 0);
 *     ann.goTo(0.9, 1, { face: ben });     // round the table, and facing Ben once there
 *     ben.watch(ann);                      // eyes, head and chest, as far as each goes
 *     // each frame, in place of the flexoids' own update:
 *     cast.update(dt);
 *
 *     ann.take('R', cup, { then: () => ann.gesture('Drink', { part: 'R' }) });   // the hand goes to it, has it, and then
 *     ann.sit(chair);                                                          // walks up to it, turns, sits down
 *
 * A thing that says how it is handled (`handled` in `handling.ts`: where the thumb and the fingers take it, where it
 * is drunk from, what it stands on) is handled so: the hand comes to those spots turned for them and opened as wide,
 * closes on the thing, carries it level in front of the body, brings the part that is drunk from to the mouth as the
 * head is turned just then, and puts it down on its base.
 *
 * The scene is the game's, and stays so. A thing in a hand is not made the hand's: it stays in what it is in, and the
 * cast only moves it there, through `cast.write`, to where the hand has it (a game with physics moves a body there
 * instead). The cast asks the world what it needs (`Terrain`: the ground, what is solid, whether a box is clear) and
 * keeps no world of its own; what is the scene's to say of a thing (how it hangs, where it goes) the scene says, on
 * the thing (`handled`) or with the command (`take(hand, case, { keep: hanging, way })`). `cast.on` hears everything
 * that changes hands, as it happens.
 *
 * What to do when is the game's: a `Performer` says whether it is still at it (`busy`) and, to whoever asked with a
 * `then`, the moment it is done, or with a `fail` that it could not be; a command that is overtaken by another never
 * says so. `cast.update` keeps the order a frame needs: everyone means to go somewhere, the legs give the speed for
 * it, bodies are kept apart, the clips and the faces move on, the feet are held to the ground, the look and the reach
 * are laid over the clip, and last what the hands have is put where they have it.
 *
 * Where something else says where everybody is (a server, a player's stick), `lead` gives a performer its place and
 * it goes there on its own legs without deciding anything: see there.
 */

/** What a performer can be told to look at or reach for: a point, a thing (where it is in the scene), another performer (its eyes), or a point worked out each frame. */
export type Sight = Vector3 | Object3D | Performer | (() => Vector3);

export interface GoOptions {
  /** A gait, or metres a second. Default: Walk. */
  pace?: ClipName | number;
  /** Which way to face once there: radians about the vertical (0 along +z), or something to face. Left out: as it arrived. */
  face?: number | Sight | null;
  /**
   * It faces `face` all the way, and not the way it goes: it steps back or aside where the way lies so (backing off
   * someone with its eyes on them, a few steps along a counter it works at), and does not turn round to set off.
   */
  facing?: boolean;
  /** How much room it leaves others on the way, as `steer`: 1 passes clear, 0 has not looked. */
  care?: number;
  /** Straight there, not round what is solid. */
  straight?: boolean;
  /** Called once it is there and turned. */
  then?: () => void;
}
/**
 * Somewhere to sit that is not part of anything (a step, the edge of a stage): the top of it under the middle of the
 * hips of whoever sits there, and the way that one faces. A seat that is part of something is said on the thing
 * (`handled(chair, { seats })`), and `sit(chair)`.
 */
export interface Seat {
  at: Vector3;
  yaw: number;
  /** Metres the one who has sat down draws in what it sits on, the way it faces, and pushes it back by before getting up. */
  tuck?: number;
}
export interface SitOptions {
  pace?: ClipName | number;
  care?: number;
  /** Seated at a stroke, for one the scene finds sitting. */
  now?: boolean;
  /** Which of a thing's seats (`handled(couch, { seats })`). Default: the nearest that is nobody else's. */
  seat?: number;
  /** Called once it sits (or, of `rise`, stands). */
  then?: () => void;
  /** Called in place of `then` where that seat, or every seat of the thing, is somebody else's (sat on, or being gone to): it stays as it is. */
  fail?: (why: 'taken') => void;
}
/** Where a thing is in the scene, and how it is turned. */
export interface Where {
  at: Vector3;
  turn: Quaternion;
}
/**
 * How a thing in a hand is held where the scene has it, which the hand alone would not: a case that hangs from its
 * handle, a lantern, a bucket, a slider on a rail. Asked every frame with the thing where the hand alone would have it
 * (`wants`) and the point the hand has it by (`by`, in the scene), it answers where the thing is to be (into `out`);
 * the hand goes there and round to suit, a `round` handle turning in the fist as far as it may. It is the scene that
 * knows why a thing is held as it is; a flexoid only has to know that it is. `hanging` is one ready made.
 */
export type Keep = (thing: Object3D, wants: Readonly<Where>, out: Where, by: Vector3) => Where;
/**
 * Writes a thing where the cast has it: `world` is its matrix in the scene. The default puts it there in what it is
 * in; a game with physics moves a kinematic body there as well. The thing itself is to be there when this returns:
 * the cast reads it back the next frame, and one that has gone elsewhere was moved by the scene, and is the scene's.
 */
export type Write = (thing: Object3D, world: Matrix4, why: 'held' | 'part') => void;
/** Why a thing left a hand: put down, taken by another hand, freed by the scene (`cast.free`), moved by something other than the cast, or the cast reset. */
export type LetWhy = 'put' | 'given' | 'freed' | 'taken' | 'reset';
/** What happened in a frame, in the order it did (`cast.on`, `cast.events`). */
export type CastEvent = { who: Performer; hand?: Hand; thing?: Object3D } & (
  | { kind: 'took'; from: Performer | null }
  | { kind: 'let'; why: LetWhy; velocity: Vector3 }
  | { kind: 'short'; by: number }
  | { kind: 'blocked'; by: number }
  | { kind: 'moved'; part: Object3D }
  /** The ground is gone from under it; it is down again, `drop` metres lower; it has pushed off to leap a gap on its way. */
  | { kind: 'fell' }
  | { kind: 'landed'; drop: number }
  | { kind: 'leapt' }
);
/** A thing a hand has, as the cast sees it. */
export interface Hold {
  readonly thing: Object3D;
  /** How the scene holds it (`keep`), if it does. */
  readonly keep: Keep | null;
  /** How fast it goes, metres a second in the scene. */
  readonly velocity: Vector3;
  /** It is held fast by something it caught on (and its holder stands while it is). */
  readonly blocked: boolean;
}
export interface WatchOptions {
  /** How much of the turn the head takes of what it can, 0 to 1 (default 0.9): the eyes do the rest. 0 looks with the eyes alone. */
  head?: number;
  /** How much the chest helps where the neck is not enough, 0 to 1 (default 1). */
  chest?: number;
  /**
   * How much the upper body turns to it from the waist, 0 to 1 (default 0): at 1 it takes a good half of the turn, as
   * far as a back twists (`TRUNK_MOST`), and the head and the eyes the rest. For one who talks with somebody and
   * cannot turn their feet to them: on a seat, or lying (where a little is a lot: about 0.3).
   */
  trunk?: number;
  /** The eyes stay on it even where the playing clip sends them somewhere of its own. */
  firm?: boolean;
}
export interface ReachOptions {
  /** Seconds to get there, and to let go again. Default 0.35. */
  ease?: number;
  /**
   * As `reachTo`: the turn the hand is to have in the scene (`handTurn` makes one from the way the fingers run and the
   * way the back of the hand faces), the side the elbow is to be on, the wrist and not the grip to the point. A turn
   * worked out each frame goes with what the hand is on: a palm laid to one's own jaw, as the head has it now. With
   * none, the hand is turned as the clip has it, wherever the arm takes it.
   */
  turn?: Quaternion | (() => Quaternion);
  pole?: Vector3;
  wrist?: boolean;
  /** False: to the thing's own place with the hand as it is, though the thing says where it is taken hold of (`handling.ts`). */
  grasp?: boolean;
  /**
   * The point of the thing in the hand that goes there, in place of the hand's own grip point: in the thing's space,
   * or one of its `spots` by name. The tongue of a belt to its buckle, the foot of a staff to the ground, a key to a lock.
   */
  by?: P3 | string;
  /** Called once the hand is there. */
  then?: () => void;
  /**
   * Called where the hand cannot get there, or can no longer keep to it. Whether it can is asked as it is sent, of the
   * place and of the way there (`docs/INTERACTION.md`, "A hand that reaches"): one that cannot does not set out, and
   * one sent on from another place comes back from that. One that was there and has lost the thing it was on (it has
   * gone out of reach) stays reaching: it is the caller's to call back.
   */
  fail?: (why: 'short') => void;
}
export interface PointOptions {
  /** Seconds for the arm to come up, and to come down again. Default 0.45. */
  ease?: number;
  /** `finger` (default): the index finger out and the others curled. `open`: the whole hand, flat, as one shows a way. */
  hand?: 'finger' | 'open';
  /** `down` (default): the back of the hand up. `in`: the thumb up, the palm to the body's middle. */
  palm?: 'down' | 'in';
  /** Called once the arm is out. */
  then?: () => void;
  /** Called where the arm does not go that way (behind its own back): turn to it first. */
  fail?: (why: 'short') => void;
}
export interface HandOptions {
  /** Seconds for the hand to get there, and as long to come back. Default 0.5. */
  ease?: number;
  /** The eyes go with the hand for as long as it is on its way (default true): one looks at what one takes. */
  look?: boolean;
  /** Called once the thing has changed hands (or lies where it was put). */
  then?: () => void;
  /** Called in place of `then` where the hand could not get there: the hand comes back, as it was. */
  fail?: (why: 'short') => void;
}
export interface TakeOptions extends HandOptions {
  /** How the hand holds it (`flexoid.hold`). */
  hold?: HoldOptions;
  /** In the hand at once: for one the scene finds holding it. */
  now?: boolean;
  /** How the scene holds it while it is in the hand (see `keep`): for this hold, and gone with it. */
  keep?: Keep | null;
  /**
   * The way it comes out from where it is, in the scene (out of a cupboard: towards the room), before the hand brings
   * it back: it goes that way until it can come back clear of what is solid, as far as `by` metres (default 0.5).
   * Left out: up, as far as 0.2 m, off what it stands on. Only for a thing with a `box`, and only where the world can
   * say what is clear (`Terrain.overlap` and `sweep`).
   */
  way?: Vector3;
  by?: number;
}
export interface PutOptions extends HandOptions {
  /** What it is left in, once it lies: default whatever it is in already. */
  onto?: Object3D;
  /** How it is to lie, in the frame of what it lies in (`onto`, or what it is in). Left out: stood on its base, as it is brought. */
  turn?: Euler | Quaternion;
  /** One of the ways it lies (`handled(thing, { lies })`), in place of standing on its base. */
  lie?: string;
  /** The side of it that is turned to its holder (its own -Z, or where it is drunk from) is turned to this: a way (radians, as `yaw`) or something there. */
  face?: number | Sight;
}
export interface PerformerOptions {
  /** What is moved about the scene: the flexoid's own `object`, or something it is inside. */
  root?: Object3D;
  /** How it stands when it has nothing else to do. Default Idle. */
  stance?: ClipName;
  /** The stance the other way round, left for right (`stand(name, { mirror })`): the weight on the other leg, so that two who stand alike are not one figure twice. Default: as the character plays the clip. */
  mirror?: boolean;
  /** Plays a clip, where something stands between this and the flexoid. Default: `flexoid.play`. */
  play?: (name: ClipName, opts: PlayOptions) => AnimationAction | null;
}

/** What an arm is at. */
interface Arm {
  on: Sight | null;
  weight: number;
  ease: number;
  at: Vector3;
  how?: ReachOptions;
  then?: (() => void) | null;
  /** A thing the hand goes to by one of its grasps, to take it or to lie on it: the grasp, and the hand on the thing as it comes round to that. */
  grab: { thing: Object3D; take: boolean; grip: Grip | null; at: Vector3; turn: Quaternion } | null;
  /** What it holds, as the cast sees it; and the keep that the next thing it takes is to be held by. */
  held: Holding | null;
  next: Keep | null;
  /** How far the keep of what it holds has come in. */
  keeping: number;
  /** What it holds is being put down: the turn it is to have there, in the scene (left out: as it is carried), and the one it has; another way it lies, and what it is turned to. */
  set: { turn: Quaternion | null; now: Quaternion; up?: P3; base?: P3; face?: number | Sight } | null;
  /** How far short of where it was sent the hand came last frame, how long it has been so, and what is told if it stays so. */
  gap: number;
  short: number;
  fail: ((why: 'short') => void) | null;
  /** The hand stays as it got there: it has closed on a thing, or let one go. */
  stay: { at: Vector3; turn: Quaternion | null } | null;
  wait: { t: number; then: () => void } | null;
  /** It has just let a thing go: the fingers as they open off it, and for how long they have. */
  let: { open: Record<string, number[]>; t: number } | null;
  /** Where the reach last sent the grip point, and the hand's turn there if it had one. */
  sent: Vector3;
  turn: Quaternion | null;
  q: Quaternion;
  /** How far a thing that is carried level has come to be, and whether the arm is this one's just now. */
  carry: number;
  live: boolean;
  /** How far the thumb of a hand laid on its thing has come under it (`Grip.lift`). */
  lift: number;
  /** The fingers a hand that points has, for as long as it is out. */
  fingers: Record<string, number[]> | null;
  /** Where the hand was last, sent by a point of what it holds (`ReachOptions.by`): the next frame goes on from there. */
  by: Vector3;
  /** A thing at the mouth that goes as the hand does: how far it is rolled about the way to the lips for the arm's sake, radians, and where that is going. */
  roll: number;
  rollTo: number;
  /** Counts the times it has been sent: what was to be said of an errand it has been sent off since is not. */
  errand: number;
  /**
   * Sent this frame, and not yet asked whether it can get there; by how much it cannot (0: it can); and one that is
   * not asked at the outset, what it goes to being still on its way to where it can (a thing held out to it).
   */
  fresh: boolean;
  cannot: number;
  late: boolean;
  /** How far the trunk leans for this hand once it is there: back and aside, degrees. */
  bow: [number, number];
  /**
   * Sent on to another place while it was out: how far what it goes to is still behind the place it was sent (it
   * leaves from where it was, and comes to rest there as a hand does), how fast that closes, how far it was at the
   * outset and the turn it had there; and that it has just been sent on, the place not yet known.
   */
  lag: Vector3;
  lagV: Vector3;
  lagFrom: number;
  lagTurn: Quaternion | null;
  sentOn: boolean;
  /** What of the trunk's lean is this hand's, this frame; and the turn the hand had in the scene when it was last laid. */
  leans: [number, number];
  did: Quaternion;
  /** The errand `sent` is of: the place this hand was last sent is one of the errand it is on. And the errand `at` was last asked for. */
  sentFor: number;
  foundFor: number;
  /** The errand the trunk's lean was last asked for. */
  leantFor: number;
  /** The arm as the last frame laid it: the errand it was on, what was in the hand, its three bones, and where the shoulder it hangs from was in the scene. */
  laidFor: number;
  laidWith: Object3D | null;
  laid: [Quaternion, Quaternion, Quaternion];
  laidOn: Matrix4;
  /** The side of the line from shoulder to hand the last frame's solve put the elbow on, in the scene, and whether there was one; and the same of the solve that holds a thing as it is kept (`keep`), which comes after it and goes on from its own. */
  side: Vector3;
  sided: boolean;
  keptSide: Vector3;
  keptSided: boolean;
}
const arm = (): Arm => ({ on: null, weight: 0, ease: 0.35, at: new Vector3(), grab: null, held: null, next: null, keeping: 0, set: null, gap: Infinity, short: 0, fail: null, stay: null, wait: null, let: null, sent: new Vector3(), turn: null, q: new Quaternion(), carry: 0, live: false, lift: 1, fingers: null, by: new Vector3(), roll: 0, rollTo: 0, errand: 0, fresh: false, cannot: 0, late: false, bow: [0, 0], lag: new Vector3(), lagV: new Vector3(), lagFrom: 0, lagTurn: null, sentOn: false, leans: [0, 0], did: new Quaternion(), sentFor: -1, foundFor: -1, leantFor: -1, laidFor: -1, laidWith: null, laid: [new Quaternion(), new Quaternion(), new Quaternion()], laidOn: new Matrix4(), side: new Vector3(), sided: false, keptSide: new Vector3(), keptSided: false });
/** A give under way: `check`, once a frame, ends it where one side has gone on to something else; `end` where one of the two has left the cast. */
type Giving = { a: Performer; b: Performer; check: () => void; end: () => void };
type Rising = { then: (() => void) | null; pick: { thing: Object3D; index: number } | null };
/** A thing in a hand: how the scene keeps it, where the cast last put it (in what, and where in that), how fast it goes, and how it comes out from where it was. */
interface Holding extends Hold {
  keep: Keep | null;
  velocity: Vector3;
  blocked: boolean;
  /** Taken by the cast, and so told of; or found in the hand. */
  own: boolean;
  parent: Object3D | null;
  /** What all it is in is in, the scene itself: what it is in taken out of that takes it out of the scene. */
  top: Object3D;
  wrote: Vector3 | null;
  was: Vector3 | null;
  out: { from: Vector3; way: Vector3; to: number; t: number; len: number; then: () => void } | null;
  /** How far it is pushed out of what is solid, and how long it has been held fast. */
  push: Vector3;
  fast: number;
}
const holding = (thing: Object3D, keep: Keep | null, own: boolean): Holding => ({ thing, keep, own, velocity: new Vector3(), blocked: false, parent: thing.parent, top: topOf(thing), wrote: null, was: null, out: null, push: new Vector3(), fast: 0 });
function topOf(o: Object3D): Object3D {
  while (o.parent) o = o.parent;
  return o;
}
/** How far short of a place a hand may be and still be there, metres for a body 1.75 m tall; and how much of that it may be short when it is asked, before it sets off, whether it can get there. */
const GAP = 0.05, SURE = 0.6;
/** The least time the thumb of a hand laid on a thing takes to come under it, or out from under it, seconds. */
const LIFT = 0.15;
/** How fast an elbow goes round the line from its shoulder to its hand where what the arm keeps to asks it to another side, radians a second. */
const SWING = 8;
/** How far round from where it hangs an elbow may have to go on the way to a place, radians, for the place to be one an arm goes to; and where on the way it is asked. */
const ROUND = 60 * (Math.PI / 180), WAY = [1, 0.75, 0.5, 0.25];
const _bow: [number, number] = [0, 0];
/** The rolls a thing at the mouth is tried at (it is not eaten upside down), and how much better another has to be before the hand changes to it, degrees of wrist. */
const ROLLS = [-80, -60, -40, -20, 0, 20, 40, 60, 80].map((d) => (d * Math.PI) / 180), ROLL_KEEPS = 8;
const HANDS = ['L', 'R'] as const;
/** Seconds the fingers take to close on a thing, and to open off one. */
const CLOSE = 0.16, OPEN = 0.14;
const UP = new Vector3(0, 1, 0);

const TAU = Math.PI * 2, DEG = Math.PI / 180;
/** A turn on the spot smaller than this is a shuffle of the feet, with no clip of its own. */
const SHUFFLE = 14 * DEG;
/** How far below it the ground may be and still be a step down, metres for a body of 1.75 m: past that it is a fall. And what falls, falls at this. */
const DROP = 0.45, G = 9.81;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const ease = (u: number) => u * u * (3 - 2 * u);
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3();
const _sa = new Vector3(), _sb = new Vector3();
const _fwd = new Vector3(), _left = new Vector3(), _v = new Vector3(), _w = new Vector3(), _o = new Vector3();
const _pa = new Vector3(), _pm = new Vector3(), _pr = new Vector3(), _qa = new Quaternion(), _qc = new Quaternion(), _qm = new Quaternion(), _qr = new Quaternion(), _qf = new Quaternion(), _ql = new Quaternion(), _qg = new Quaternion(), _pl = new Vector3(), _pg = new Vector3(), _t = new Quaternion(), _m4 = new Matrix4(), _s3 = new Vector3();
const _wm = new Matrix4(), _ws = new Vector3(), _one = new Vector3(1, 1, 1), _hm = new Matrix4();
const _pb = new Vector3(), _pt = new Vector3(), _ph = new Vector3(), _qb = new Quaternion();
const _wa: Where = { at: new Vector3(), turn: new Quaternion() }, _wi: Where = { at: new Vector3(), turn: new Quaternion() }, _seat: Seat = { at: new Vector3(), yaw: 0 };
const _hit: Hit = { t: 0, depth: 0, normal: new Vector3(), by: null }, _box: Box = { at: new Vector3(), size: new Vector3(), turn: new Quaternion() };

// ---- what is solid -------------------------------------------------------------------------------------------------

/** A solid as it stands on the floor: a box seen from above, half as wide and half as deep as `hx`, `hz`. A post is the square round it. */
interface Foot {
  x: number;
  z: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
}
/** The solids that are in the way of something `height` tall standing at `y`: not what is overhead, not what is underfoot. */
function footprints(solids: Solid[], y: number, height: number): Foot[] {
  const out: Foot[] = [];
  for (const o of solids) {
    const top = o.at.y + ('size' in o ? o.size.y : o.height);
    if (o.at.y > y + height || top < y + 0.12) continue;
    const yaw = 'size' in o ? (o.yaw ?? 0) : 0;
    out.push({ x: o.at.x, z: o.at.z, hx: 'size' in o ? o.size.x / 2 : o.radius, hz: 'size' in o ? o.size.z / 2 : o.radius, c: Math.cos(yaw), s: Math.sin(yaw) });
  }
  return out;
}
const local = (b: Foot, x: number, z: number): [number, number] => [(x - b.x) * b.c - (z - b.z) * b.s, (x - b.x) * b.s + (z - b.z) * b.c];
/** How far a spot is clear of a solid, as `keepOut` measures it (less than 0: inside it); Infinity where it is not in the way there. */
function clearOf(o: Solid, p: Vector3, height: number): number {
  const b = footprints([o], p.y, height)[0];
  if (!b) return Infinity;
  const [lx, lz] = local(b, p.x, p.z);
  return Math.max(Math.abs(lx) - b.hx, Math.abs(lz) - b.hz);
}
const within = (b: Foot, x: number, z: number, grow: number) => ((l) => Math.abs(l[0]) < b.hx + grow && Math.abs(l[1]) < b.hz + grow)(local(b, x, z));
/** How much of the straight way from one point to another, as a part of it, lies in a box grown by `grow`. */
function span(b: Foot, x0: number, z0: number, x1: number, z1: number, grow: number): number {
  const [ax, az] = local(b, x0, z0), [bx, bz] = local(b, x1, z1);
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[ax, bx - ax, b.hx + grow], [az, bz - az, b.hz + grow]]) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) >= h) return 0;
      continue;
    }
    const u = (-h - p) / d, v = (h - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return 0;
  }
  return t1 - t0;
}
/** Does the straight way from one point to another go through a box grown by `grow`? */
const crosses = (b: Foot, x0: number, z0: number, x1: number, z1: number, grow: number) => span(b, x0, z0, x1, z1, grow) > 0;

/**
 * A spot kept out of what is solid: moved out of every box and away from every post it is in, by the shortest way,
 * `room` metres clear of it. `y` and `height` say what stands there (what is overhead or underfoot is not in its way).
 */
export function keepOut(p: Vector3, solids: Solid[], room = 0, height = 1.75): Vector3 {
  for (const b of footprints(solids, p.y, height)) {
    const [lx, lz] = local(b, p.x, p.z), ox = b.hx + room - Math.abs(lx), oz = b.hz + room - Math.abs(lz);
    if (ox <= 0 || oz <= 0) continue;
    const along = ox < oz, sx = along ? (Math.sign(lx) || 1) * ox : 0, sz = along ? 0 : (Math.sign(lz) || 1) * oz;
    p.x += sx * b.c + sz * b.s;
    p.z += -sx * b.s + sz * b.c;
  }
  return p;
}

/** What a way may be out by where it runs just as near as a body is held, and how much longer a stretch of it counts that is nearer something than it need be. */
const SLACK = 0.004, TIGHT = 1;

/**
 * The way from one spot to another round what is solid, for a body that takes `room` metres to each side: the marks
 * to pass, the last of them the place itself. It is a way the walker is let go (`Performer`, which holds a body off
 * what is solid by the same rule): no nearer anything than a body is held off it (half its room), but that a body
 * which is nearer than that already is not thrown out, only kept from coming nearer still, and that the last of the way
 * comes as near as the place lies. Of such ways the shortest, a stretch counted longer where it is nearer something
 * than it need be: the body's room off what it only passes, a little more than it is held off what the start or the
 * place lies near. So it goes on along a gap it just fits and through a door it just fits, and round by the open where
 * that is not much further. Where there is no such way, one that only keeps out of what the start or the place lies
 * right up against; where there is none, straight there.
 */
export function wayRound(from: Vector3, to: Vector3, solids: Solid[], room = 0.3, height = 1.75): Vector3[] {
  const boxes = footprints(solids, from.y, height), hold = room / 2, close = room * (0.19 / 0.34);
  const clear = (b: Foot, x: number, z: number) => ((l) => Math.max(Math.abs(l[0]) - b.hx, Math.abs(l[1]) - b.hz))(local(b, x, z));
  const c0 = boxes.map((b) => clear(b, from.x, from.z)), c1 = boxes.map((b) => clear(b, to.x, to.z));
  // how far off each the way keeps where it can
  const ease = boxes.map((_, i) => (c0[i] < room || c1[i] < room ? hold : room) + 0.03);
  const search = (loose: boolean): Vector3[] | null => {
    // how far off each a body is held (looser: only out of what the start or the place lies right up against)
    const keep = boxes.map((_, i) => (loose && (c0[i] < close || c1[i] < close) ? 0.02 : hold));
    // the marks, and how far each is clear of each box: the start, the place, then the corners
    const nodes: [number, number][] = [[from.x, from.z], [to.x, to.z]], off = [c0, c1];
    // how long a leg counts, Infinity where a body is not let go it: from a mark it is nearer a box than it is held off
    // it, no nearer (it is not thrown out, and does not come nearer); the last leg, as near as the place lies
    const leg = (a: number, c: number): number => {
      const [x0, z0] = nodes[a], [x1, z1] = nodes[c];
      let tight = 0;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i], g = Math.min(off[a][i], c === 1 ? c1[i] : Infinity, keep[i]) - SLACK;
        if (b.hx + g > 0 && b.hz + g > 0 && span(b, x0, z0, x1, z1, g) > 0) return Infinity;
        tight += span(b, x0, z0, x1, z1, ease[i] - SLACK);
      }
      return hyp(x1 - x0, z1 - z0) * (1 + TIGHT * tight);
    };
    const direct = leg(0, 1);
    if (direct <= from.distanceTo(to) + 1e-9) return [to.clone()];
    // a mark off a box, unless it is nearer another than a body could be there
    const mark = (i: number, lx: number, lz: number) => {
      const b = boxes[i], x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c, far = boxes.map((o) => clear(o, x, z));
      if (!far.some((f, k) => k !== i && f < Math.min(keep[k], c0[k]) - SLACK)) nodes.push([x, z]), off.push(far);
    };
    boxes.forEach((b, i) => {
      // its corners: as far off as the way keeps where it can, and as near as a body is held (a gap it just fits)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const o of [ease[i], Math.max(keep[i], hold)]) mark(i, sx * (b.hx + o), sz * (b.hz + o));
      // nearer than that the start or the place lies along one of its sides: the ends of that side, as near as that
      // lies, for the way out along it and the way in
      for (const n of [0, 1]) {
        const c = off[n][i];
        if (c >= keep[i]) continue;
        const [lx, lz] = local(b, ...nodes[n]);
        if (Math.abs(lz) - b.hz >= Math.abs(lx) - b.hx) for (const s of [-1, 1]) mark(i, s * (b.hx + keep[i]), (Math.sign(lz) || 1) * (b.hz + c));
        else for (const s of [-1, 1]) mark(i, (Math.sign(lx) || 1) * (b.hx + c), s * (b.hz + keep[i]));
      }
    });
    // the shortest way over them
    const n = nodes.length, far = new Array<number>(n).fill(Infinity), by = new Array<number>(n).fill(-1), done = new Array<boolean>(n).fill(false);
    far[0] = 0;
    for (;;) {
      let at = -1;
      for (let i = 0; i < n; i++) if (!done[i] && far[i] < Infinity && (at < 0 || far[i] < far[at])) at = i;
      if (at < 0 || at === 1) break;
      done[at] = true;
      for (let i = 1; i < n; i++) {
        if (done[i] || far[at] + hyp(nodes[i][0] - nodes[at][0], nodes[i][1] - nodes[at][1]) >= far[i]) continue;
        const d = far[at] + leg(at, i);
        if (d < far[i]) (far[i] = d), (by[i] = at);
      }
    }
    if (far[1] === Infinity) return null;
    const way: Vector3[] = [];
    for (let i = 1; i > 0; i = by[i]) way.unshift(new Vector3(nodes[i][0], to.y, nodes[i][1]));
    way[way.length - 1].copy(to);
    return way;
  };
  return search(false) ?? search(true) ?? [to.clone()];
}

// ---- the cast ------------------------------------------------------------------------------------------------------

/** The writer a cast has unless it is given one: the thing is put there in what it is in. */
export const writeInto: Write = (thing, world) => {
  const p = thing.parent;
  if (p) p.updateWorldMatrix(true, false), _wm.copy(p.matrixWorld).invert().multiply(world);
  else _wm.copy(world);
  _wm.decompose(thing.position, thing.quaternion, _ws);
};

/** Everyone who acts in one place, and the place: its ground and what stands in it. */
export class Cast {
  /** The world, as far as the cast asks it: the ground, what is solid, whether a box is clear (`solidWorld` makes one from boxes). */
  terrain: Terrain;
  /** Puts a thing where the cast has it (a thing in a hand, a chair drawn in): default `writeInto`. */
  write: Write;
  /** Where a thing that was in nothing goes when it is let go of: default, what the one who had it stands in. */
  loose: Object3D | null;
  readonly rooms = new Rooms();
  readonly all: Performer[] = [];
  /** @internal how far each thing sat on is drawn in, of its seats' `tuck` (a seat that is part of nothing: by its sitter). */
  readonly tucks = new Map<object, number>();
  /** What happened in the last `update`, in the order it did. */
  events: CastEvent[] = [];
  /** @internal the frames of time there have been: those posed only every few take turns by it. */
  frame = 0;
  private own: Solid[];
  private told: ((e: CastEvent) => void)[] = [];
  private coming: CastEvent[] = [];

  constructor(opts: { terrain?: Terrain; solids?: Solid[]; write?: Write; loose?: Object3D } = {}) {
    this.terrain = opts.terrain ?? FLAT;
    this.own = opts.solids ?? [];
    this.write = opts.write ?? writeInto;
    this.loose = opts.loose ?? null;
  }

  /** What nobody walks through, as it stands now: the terrain's (`terrain.solids`), or the list the cast was given. */
  get solids(): Solid[] {
    return this.around([]);
  }
  /** @internal the same, less what is on any of `skip` (one of the cast, and what it carries). */
  around(skip: readonly Object3D[]): Solid[] {
    return this.terrain.solids ? this.terrain.solids(skip) : this.own;
  }

  add(flexoid: Flexoid, opts: PerformerOptions = {}): Performer {
    const p = new Performer(this, flexoid, opts);
    this.all.push(p);
    return p;
  }
  /**
   * Out of the cast: what its hands have is let go of where they have it (`let`, `freed`: a thing the hand had as
   * its own goes into what the holder stands in, or `loose`), a `give` to or from it given up on, and the flexoid's
   * eyes, hands and arms are its own again. The figure itself is not reset: it stays where it was, in the clip it
   * was playing (one that sat still sits, with no seat any more), and its `update` is the game's to call again.
   * To have it as new, `flexoid.play` or `stop` it and put its `object` where it belongs.
   */
  remove(p: Performer): void {
    if (!this.all.includes(p)) return;
    for (const hand of HANDS) {
      const thing = p.flexoid.holding(hand);
      if (thing) this.letGo(thing, 'freed');
      else p.ended(hand, 'taken');
    }
    p.leave();
    // (what a give says as it ends may change the cast: it is looked up again after)
    for (const g of [...this.gives]) if (this.gives.has(g) && (g.a === p || g.b === p)) g.end();
    const i = this.all.indexOf(p);
    if (i >= 0) this.all.splice(i, 1), this.rooms.remove(p.met);
  }
  /** Gives under way, each until it is done, given up or overtaken. */
  private gives = new Set<Giving>();
  /** @internal a give under way between two of the cast; gives the way to forget it. */
  giving(g: Giving): () => void {
    this.gives.add(g);
    return () => void this.gives.delete(g);
  }

  /** Hear of everything that happens, as each frame ends: `fn` is called with each event in turn. Gives the way to stop. */
  on(fn: (e: CastEvent) => void): () => void {
    this.told.push(fn);
    return () => void this.told.splice(this.told.indexOf(fn) >>> 0, 1);
  }
  /** @internal */
  tell(e: CastEvent): void {
    this.coming.push(e);
  }

  /** Once a frame, in place of every flexoid's own `update`. */
  update(dt: number): void {
    // (one taken out of the cast, or added, by something said on the way is left out of, or waits for, the next step)
    const all = [...this.all], each = (fn: (p: Performer) => void) => all.forEach((p) => this.all.includes(p) && fn(p));
    if (dt > 0) {
      this.frame++;
      // those posed only every few frames take turns among themselves, whoever else is in the cast: counted by their
      // place among all, two of them with one between would fall to the same frame of every two
      let turn = 0;
      for (const p of all) if (p.every >= 1.5) p.turn = turn++;
    }
    each((p) => p.think(dt));
    // (in a frame of no time nobody meets anybody: what the last one found, a bump to be told of, a step aside, is still to come)
    if (dt > 0) this.rooms.update(dt);
    each((p) => p.settle(dt));
    // (one ended by what another said, or by a reset, is not looked at again)
    if (dt > 0) for (const g of [...this.gives]) if (this.gives.has(g)) g.check();
    // and last, what the hands have is put where they have it, and what was put down comes to lie
    each((p) => p.carry(dt));
    this.lie(dt);
    this.events = this.coming;
    this.coming = [];
    for (const e of this.events) for (const fn of [...this.told]) fn(e);
  }

  /**
   * Everyone as they were when added, with nothing to do, standing in their stance where they are (one who sat,
   * before its seat, as it stands up): holds end (`let`,
   * why `reset`, a thing the hand had as its own going into `loose`), gestures stop, and keeps, reaches, looks, seats
   * and tucks are forgotten. Nothing in the scene is moved: what the scene has (a chair that was drawn in, a case that
   * was put down) it puts back itself, before this or after.
   */
  reset(): void {
    this.unlay(null, 'reset');
    this.gives.clear();
    // (where each is to stand is worked out before anyone is moved: one on a bench stands as far out as it is drawn in)
    const at = this.all.map((p) => p.standing());
    this.tucks.clear();
    this.all.forEach((p, i) => p.reset(at[i]));
  }

  /** Takes a thing out of whoever's hand has it, to stay where it is until it is taken up. */
  free(thing: Object3D): void {
    this.letGo(thing, 'freed');
  }
  /** Who has a thing in a hand, if anybody. */
  holder(thing: Object3D): Performer | null {
    return this.all.find((p) => p.flexoid.holding('L') === thing || p.flexoid.holding('R') === thing) ?? null;
  }
  /** @internal a thing that is nowhere of its own, or is part of one of the cast, and so goes into a hand as the hand's. */
  bodily(thing: Object3D): boolean {
    return !thing.parent || this.all.some((p) => inside(thing.parent!, p.flexoid.object));
  }
  /**
   * @internal out of whoever's hand has it: it stays where it is. One the hand had as its own (it was in nothing, or
   * was somebody's) goes into `loose` where the hand had it; one the scene has taken out of the hand stays out.
   */
  letGo(thing: Object3D, why: LetWhy, open = OPEN): void {
    for (const p of this.all)
      for (const hand of HANDS) {
        if (p.flexoid.holding(hand) !== thing) continue;
        const m = p.heldMatrix(hand, new Matrix4()), mine = thing.parent === p.flexoid.grips[hand];
        p.flexoid.release(hand, open);
        p.ended(hand, why, thing);
        const into = mine && this.bodily(thing) ? (this.loose ?? p.root.parent) : null;
        if (into) into.add(thing), this.write(thing, m, 'held');
      }
  }

  private laid: { thing: Object3D; who: Performer; hand: Hand; own: boolean; from: Vector3; was: Quaternion; at: Vector3; turn: Quaternion; t: number; len: number; onto: Object3D | null; parent: Object3D | null; wrote: Vector3 | null }[] = [];
  /**
   * @internal a thing let go of comes to lie where it was put, from where the hand had it (`from`, in the scene) over
   * `len` seconds; then it is told of (`own`: the hold was the cast's to tell of).
   */
  lay(thing: Object3D, from: Matrix4, at: Vector3, turn: Quaternion, len: number, onto: Object3D | null, who: Performer, hand: Hand, own: boolean): void {
    this.unlay(thing, 'put');
    const l = { thing, who, hand, own, from: new Vector3(), was: new Quaternion(), at: at.clone(), turn: turn.clone(), t: 0, len, onto, parent: thing.parent, wrote: null };
    from.decompose(l.from, l.was, _s3);
    this.laid.push(l);
    if (len <= 0) this.lie(0);
  }
  /** @internal a thing (or every thing, `null`) that was on its way to lie is not any more: taken up, or the cast reset. Its `let` is told now. */
  unlay(thing: Object3D | null, why: LetWhy): void {
    this.laid = this.laid.filter((l) => (thing && l.thing !== thing) || void this.laidOut(l, why));
  }
  private laidOut(l: { thing: Object3D; who: Performer; hand: Hand; own: boolean }, why: LetWhy): void {
    if (l.own) this.tell({ kind: 'let', who: l.who, hand: l.hand, thing: l.thing, why, velocity: new Vector3() });
  }
  private lie(dt: number): void {
    this.laid = this.laid.filter((l) => {
      // (taken up again, or moved by the scene meanwhile: it is not lying down any more, but it was put)
      if (this.holder(l.thing) || l.thing.parent !== l.parent || (l.wrote && l.thing.position.distanceToSquared(l.wrote) > 1e-6)) return void this.laidOut(l, 'put'), false;
      const k = l.len > 0 ? ease(Math.min(1, (l.t += dt) / l.len)) : 1;
      this.write(l.thing, _m4.compose(_pa.lerpVectors(l.from, l.at, k), _qa.slerpQuaternions(l.was, l.turn, k), _one), 'held');
      l.wrote = l.thing.position.clone();
      if (k < 1) return true;
      if (l.onto && l.thing.parent !== l.onto) l.onto.attach(l.thing);
      this.laidOut(l, 'put');
      return false;
    });
  }
}

/** Whether `o` is `of` or inside it. */
function inside(o: Object3D, of: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === of) return true;
  return false;
}

// ---- one who acts --------------------------------------------------------------------------------------------------

export class Performer {
  /** What is moved about the scene. */
  readonly root: Object3D;
  /** Its feet, held where they come down. */
  readonly feet: Planter;
  /** Its legs: the gait for the speed it goes at. */
  readonly legs: Locomotion;
  /** The room it takes among the others, and what came of meeting them. */
  readonly room: Room;
  readonly met: Met;
  /** How it stands when it has nothing else to do. Set it with `stand`. */
  stance: ClipName;
  /** `still`: standing (or sitting, or lying) as its stance has it. `going`: on its way. `turning`: on the spot. `acting`: a clip of its own is being played out. */
  state: 'still' | 'going' | 'turning' | 'acting' = 'still';
  /** It stays where it was put (it sits on something, lies on something): nothing pushes it, and its feet are left to the clip. */
  fixed = false;
  /**
   * Its feet held where they come down (`feet`). Off, the legs are the clip's: a walk that is led at another speed than
   * the gait's slides a little, which from afar does not show, and a frame costs two ground lookups and two leg solves less.
   */
  planting = true;
  /**
   * It leaps the gaps on its way (`goTo`): a hop at a walk, a leap at a run, as wide as that gait leaps and half as
   * wide again. Off, it looks for none, which is a dozen ground lookups a frame less while it walks; either way, one
   * with no ground under it falls (`fell`, `landed`).
   */
  leaps = true;
  /**
   * How often it is posed: every `update` of the cast (1), or every second, every third: for one too far off for it to
   * show. Where it is, the way it faces and what its hands have are seen to every frame all the same; the clip, the
   * face, the look and the reach move on when its turn comes, by all the time since they last did, so a gait keeps its
   * step, and no mark and nothing that was to be said when a thing is done is left out or comes twice: each comes up
   * to that many frames late. Its feet are the clip's meanwhile, whatever `planting` says. Those of a cast take turns
   * among themselves, so that as few as can be fall to one frame, whichever of the cast they are at the time: a game
   * sets this by how far off each is and need keep no rota of its own.
   */
  every = 1;
  /** What the look is making of the head and the chest now, degrees: for whoever wants to see it. */
  readonly looks = { head: 0, down: 0, chest: 0, waist: 0 };
  /** How far the eyes are from where a head straight on its neck would have them (`head`), as the root is turned and eased over a second and more; and where they were in the last frame. */
  private headOff: Vector3 | null = null;
  private eyesWere = new Vector3();
  private way: Vector3[] = [];
  private bound: { pace: ClipName | number; face: number | Sight | null; care: number; straight: boolean; facing: boolean; go: Vector3; legs: ClipName | 'gait' | null; action: AnimationAction | null } | null = null;
  private spin: { from: number; by: number; t: number; len: number; clip: boolean } | null = null;
  private then: (() => void) | null = null;
  /** The clip the whole body plays out (`down`: the sitting down of a `sit`). */
  private part: { action: AnimationAction; name: ClipName; hold: boolean; down?: boolean } | null = null;
  private slide = new Vector3();
  private gaze: { on: Sight; head: number; chest: number; trunk: number; firm: boolean } | null = null;
  private arms: Record<Hand, Arm> = { L: arm(), R: arm() };
  /** Where it sits, while it does: on a thing, where that seat of it is now. */
  seat: Seat | null = null;
  /** The thing it sits on, and which of its seats; the one it is on its way to sit on; and that seat as it is now. */
  private sitsOn: { thing: Object3D; index: number } | null = null;
  private going: { thing: Object3D; index: number } | null = null;
  /** It is getting up: what is done once it stands, and the seat it is to sit on then. */
  private rising: Rising | null = null;
  private mine: Seat = { at: new Vector3(), yaw: 0 };
  /** Gestures that say when they are done. */
  private gestured: { action: AnimationAction; then: () => void; fade: number; t: number }[] = [];
  private upright: ClipName = 'Idle';
  /** Which way round the stance is played, and the one it stands in again when it gets up: left for right, or not, or as the character plays the clip. */
  private flipped: boolean | undefined;
  private uprightFlipped: boolean | undefined;
  private shift: { from: Vector3; to: Vector3; t: number; len: number; then: (() => void) | null } | null = null;
  /** The seat being drawn in or pushed back with its sitter on it (from and to how far in), and how far in it is now, 0 to 1 of its `tuck`. */
  private hitch: { by: Vector3; from: number; to: number; done: number; t: number; len: number; then: (() => void) | null } | null = null;
  /** Sat down while it could not draw its seat in (another was on the way to it, or moving it): it does once it can. */
  private owed = false;
  /** Getting up while another draws in or pushes back what it sits on: once that is done, it pushes it back and gets up. */
  private waitUp: (() => void) | null = null;
  /** How far a seat that is part of nothing has been drawn in, and the hands laid on it to move it. */
  private drawn = new Vector3();
  private steady: { hand: Hand; on: Sight }[] = [];
  private after: (() => void) | null = null;
  /** The solids the place it was last sent to lies right up against: on the last of the way there, and once there, it is let as near them as that lies. */
  private free: Solid[] = [];
  /** How far off each solid it was, of those it was nearer than a body is kept, when it was last held: it is not thrown back out, only kept from coming nearer. */
  private nigh = new Map<Solid, number>();
  private glance: { on: Sight; hand: Hand } | null = null;
  private clip: (name: ClipName, opts: PlayOptions) => AnimationAction | null;
  private walked = 0;
  /** The last mark on the way it has passed. */
  private passed: Vector3 | null = null;
  /** The mark it is making for, the nearest it has come to it, and how long since it last came nearer. */
  private making: Vector3 | null = null;
  private best = Infinity;
  private stall = 0;
  /** The place it was last sent to, or stood up at: what that lies right up against (`free`) holds it no nearer than that. */
  private goal = new Vector3();
  private lost = false;
  private eyed = false;
  private fed: Record<Hand, number> = { L: 0, R: 0 };
  private bent = false;
  /** How far the trunk is leant for the hands this frame: back and aside, degrees. */
  private leant: [number, number, number] = [0, 0, 0];
  /** The body's own frame once it lies (`lie`), and whether the look turns about that and not about the root. */
  private lain = { matrixWorld: new Matrix4() };
  private lies = false;
  private get about(): Framed {
    return this.lies ? this.lain : this.root;
  }
  /** Counts the times it has been reset: what was to be said before is not. */
  private epoch = 0;
  private firm: Record<Hand, boolean>;
  /** Nothing under it: how it goes (metres a second), the height it left the ground at, how long it has fallen, and whether it is in the clip of a fall yet. */
  private air: { v: Vector3; from: number; t: number; clip: boolean; on: boolean } | null = null;
  /** Down from a fall on its way somewhere: the clip that takes the landing, after which it goes on. */
  private landing: AnimationAction | null = null;
  /** A leap over a gap on its way: where it has to come down at the nearest and how high the ground is there, and the height it flies over (from where it pushed off to there). */
  /** In a jump of its own: the height it stands at under it, how far over that it is and how fast that changes; and a jump on the spot, with what comes after it. */
  private lift: { base: number; y: number; v: number } | null = null;
  private hop: { then: (() => void) | null; off: boolean } | null = null;
  private across: { to: Vector3; off: boolean; t: number; y: number } | null = null;
  /** Posed every few frames (`every`): its turn among those of the cast that are (the cast's to give, every frame), the time since it was last posed, and whether it ever was. */
  /** @internal */
  turn: number;
  private unposed = 0;
  private posed = false;
  /** Led from outside (`lead`): the place given last, how long ago and how often places come, how it is moving, and what its legs make of that. */
  private led: { to: Vector3; yaw: number | null; t: number; every: number; going: Vector3; legs: ClipName | 'gait' | null; action: AnimationAction | null } | null = null;

  /** Made by `Cast.add`. */
  constructor(readonly cast: Cast, readonly flexoid: Flexoid, opts: PerformerOptions = {}) {
    this.root = opts.root ?? flexoid.object;
    this.stance = opts.stance ?? 'Idle';
    this.flipped = opts.mirror;
    const play = opts.play ?? ((name, o) => flexoid.play(name, o));
    this.clip = (name, o) => (this.makeUp(), play(name, o));
    this.feet = new Planter(flexoid, cast.terrain);
    this.turn = cast.all.length;
    // (the hands are turned here to where a thing is to be: it stays in them as it was taken)
    this.firm = { ...flexoid.firmly };
    flexoid.firmly.L = flexoid.firmly.R = true;
    // (the legs come to a stand in this one's own stance)
    this.legs = new Locomotion(flexoid, { play: (name, o) => (name === 'Idle' ? this.clip(this.stance, this.asStood(o)) : this.clip(name, o)) });
    this.room = { at: this.root.position, radius: 0.28, height: 1.75, going: new Vector3(), mass: 70 };
    this.met = cast.rooms.add(this.room, this);
    this.met.planted = true;
    this.rest(0);
  }

  /** The stance played: the way round it was asked for (`stand`). */
  private rest(fade: number): AnimationAction | null {
    return this.clip(this.stance, this.asStood({ fade }));
  }
  private asStood(o: PlayOptions): PlayOptions {
    return this.flipped === undefined ? o : { ...o, mirror: this.flipped };
  }

  /** Where it stands: the root's own place, to read and to set. */
  get at(): Vector3 {
    return this.root.position;
  }
  /** Which way it faces, radians about the vertical: 0 along +z, a quarter turn to its left is +π/2. */
  get yaw(): number {
    return this.root.rotation.y;
  }
  set yaw(v: number) {
    this.root.rotation.y = v;
  }
  /** Still at what it was last told: on its way, turning, or playing a clip out. */
  get busy(): boolean {
    return this.state !== 'still' || !!this.shift || !!this.hitch || !!this.waitUp || !!this.air || this.slide.lengthSq() > 1e-6;
  }
  /** Where its eyes are, in the scene. */
  eyes(out = new Vector3()): Vector3 {
    return this.flexoid.getBone('Head').localToWorld(out.copy(this.flexoid.expression.eyeAt));
  }
  /**
   * Where its face is, for whoever films it: its eyes, without what the head does on its neck from one moment to the
   * next. A shake of the head or a nod hardly moves this; a body that walks, leans, sits down or gets up does at
   * once, and a head that stays bowed or turned draws it after over a second or two, so it is where the eyes are
   * whenever the head is still. A camera aimed here holds one who acts and does not tremble with every nod, which
   * one aimed at `eyes()` does: `closeUp`, `overShoulder` and `twoShot` are aimed here.
   */
  head(out = new Vector3()): Vector3 {
    if (!this.headOff) return this.eyes(out);
    return this.headStill(out).add(_hd.copy(this.headOff).applyQuaternion(this.root.getWorldQuaternion(_hq)));
  }
  /**
   * Whether the body lies, and its own frame where it does (`lain`, which `about` then is): its up along the trunk,
   * hips to neck, its ahead the way the front of the hips faces, taken over from the root's as the trunk goes from
   * `LIES[0]` to `LIES[1]` degrees off the upright. A look turns a head about the neck it is on: for one who stands
   * or sits that is the upright, and the root says it; for one on its back it is the body's own length.
   */
  private lie(): boolean {
    const f = this.flexoid, r = this.root.matrixWorld.elements, h = f.getBone('Hips').matrixWorld.elements;
    const up = _lu.setFromMatrixPosition(f.getBone('Neck').matrixWorld).sub(_la.setFromMatrixPosition(f.getBone('Hips').matrixWorld)).normalize();
    const off = Math.acos(Math.max(-1, Math.min(1, up.x * r[4] + up.y * r[5] + up.z * r[6]))) / DEG;
    const w = Math.max(0, Math.min(1, (off - LIES[0]) / (LIES[1] - LIES[0]))), k = w * w * (3 - 2 * w);
    if (k <= 0) return (this.lies = false);
    up.multiplyScalar(k).add(_la.set(r[4], r[5], r[6]).multiplyScalar(1 - k)).normalize();
    const ahead = _la.set(h[8], h[9], h[10]).multiplyScalar(k).add(_ll.set(r[8], r[9], r[10]).multiplyScalar(1 - k));
    ahead.addScaledVector(up, -ahead.dot(up)).normalize();
    this.lain.matrixWorld.makeBasis(_ll.crossVectors(up, ahead), up, ahead);
    return (this.lies = true);
  }
  /** Where the eyes would be with the head straight on its neck but for its look: carried by the chest, turned and bowed as far as the look has it. */
  private headStill(out: Vector3): Vector3 {
    const f = this.flexoid, at = f.getBone('Head').position;
    _hd.copy(f.expression.eyeAt).applyAxisAngle(_hx, this.looks.down * DEG).applyAxisAngle(_hy, this.facing);
    return f.getBone('Neck').getWorldPosition(out).add(_hd).add(_hd.copy(at).applyQuaternion(f.getBone('Chest').getWorldQuaternion(_hq)));
  }
  /**
   * The way its face is turned, round the upright, radians: its body's way (`yaw`) and as far as its look has turned
   * its head and chest to what it watches. Not what a clip does with the head: a shake of it is no turn.
   */
  get facing(): number {
    return this.yaw + (this.looks.head + this.looks.chest + this.looks.waist) * DEG;
  }

  /** Put somewhere at a stroke, facing a way. `y` for a floor that is not at 0, or for the top of what it sits or lies on. */
  place(x: number, z: number, yaw = this.yaw, y = this.cast.terrain.ground(x, z)): this {
    this.root.position.set(x, y, z);
    this.yaw = yaw;
    // (off a seat at a stroke, standing: what it sat on is left as it is, for the scene to put back)
    this.forsake(true);
    this.drawn.set(0, 0, 0);
    if (this.seat || this.rising) (this.seat = null), (this.fixed = false), (this.stance = this.upright), (this.flipped = this.uprightFlipped), this.rest(0);
    this.sitsOn = this.going = null;
    this.owed = false;
    this.free = [];
    // (and is left where it is put, right up against something or in it)
    this.nighNow();
    // (hands that were on a seat come off it at once: it is somewhere else now)
    this.unsteady(0);
    this.halt();
    this.air = this.across = this.landing = this.lift = null;
    this.feet.reset();
    this.looks.head = this.looks.down = this.looks.chest = this.looks.waist = 0;
    // (one that is led stays where it was put until it is led on)
    if (this.led) this.led.to.set(x, y, z), (this.led.yaw = yaw), this.led.going.set(0, 0, 0);
    return this;
  }

  /**
   * Moved from outside: for a game in which something else says where everybody is (a server, a player's stick).
   * Give it its place as often as it is known, every frame or a few times a second: the body goes from where it is
   * to the place given last in the time the places come at, so places that come evenly make an even walk one place
   * behind (a game that smooths what it hears itself calls this every frame, and the body is there every frame).
   * The legs take the gait for the speed it is moved at, the feet stay where they come down, and it faces `yaw`,
   * or the way it goes where none is given; moved backwards or sideways of the way it faces, it steps back or
   * aside. A place more than three metres off is gone to at a stroke.
   *
   * Whoever leads it has seen to the rest: it is not pushed by the others, not kept out of what is solid and not
   * put on the ground (`y`, or the terrain's height where none is given). Everything else is as ever: `watch`,
   * `reach`, `take`, `put`, `give`, `stand`, `play`. `sit` sits it down from where it stands, so lead it to
   * `seatFront(seat)` first; while it sits, and as it sits down and gets up, where it is led is not taken.
   * `lead(null)` hands it back to stand where it is; `goTo` and `turnTo` do so too, and walk it themselves.
   */
  lead(x: number | null, z = 0, yaw: number | null = null, y?: number): this {
    if (x === null) {
      if (this.led) (this.led = null), this.halt();
      return this;
    }
    const first = !this.led, led = (this.led ??= { to: new Vector3(), yaw: null, t: 0, every: 0, going: new Vector3(), legs: null, action: null });
    // (it walks nowhere of its own while it is led)
    if (this.bound || this.spin) this.halt(false);
    led.to.set(x, y ?? this.cast.terrain.ground(x, z, this.at.y), z);
    led.yaw = yaw;
    const K = this.flexoid.rig.params.height / 1.75;
    if (first || hyp(x - this.at.x, z - this.at.z) > 3 * K) {
      if (!this.fixed) this.at.copy(led.to), yaw !== null && (this.yaw = yaw), this.feet.reset();
      led.going.set(0, 0, 0);
      led.every = 0;
    } else led.every = led.every > 0 ? led.every + (Math.min(led.t, 0.5) - led.every) * 0.5 : Math.min(led.t, 0.5);
    led.t = 0;
    return this;
  }

  /** Where a body stands to sit down on a seat, and the way it faces there: where to `lead` it before `sit`, and where it stands again after `rise`. */
  seatFront(seat: Seat): { x: number; z: number; yaw: number } {
    const c = this.flexoid.contacts('Sit')!, s = Math.sin(seat.yaw), co = Math.cos(seat.yaw), step = this.seatStep();
    return { x: seat.at.x - (c.seat[0] * co + c.seat[2] * s) + s * step, z: seat.at.z - (-c.seat[0] * s + c.seat[2] * co) + co * step, yaw: seat.yaw };
  }

  /**
   * How it stands (or sits, or lies) from now on when it has nothing else to do: a clip that loops. `mirror` has it the
   * other way round, left for right (the weight of `Listen` on the other leg, so that two who listen are not one
   * figure twice), or not (`false`); left out, as the character plays the clip. A number is the `fade`.
   */
  stand(name: ClipName, opts: number | { fade?: number; mirror?: boolean } = {}): this {
    const { fade = 0.35, mirror } = typeof opts === 'number' ? { fade: opts } : opts;
    // (getting up: it is how it stands once it is up)
    if (this.rising) (this.upright = name), (this.uprightFlipped = mirror);
    if (this.seat && this.rising) return this;
    this.stance = name;
    this.flipped = mirror;
    // (sitting down: it is how it sits once down, and the sitting down goes on)
    if (this.seat && this.part?.down) return this;
    // (in a jump on the spot: it stands so once it is down)
    if (this.hop) return this;
    if (this.state === 'still' || this.state === 'acting') {
      this.part = null;
      this.state = 'still';
      this.rest(fade);
    }
    return this;
  }

  /**
   * Play a clip out with the whole body, and go back to the stance when it is done; a clip that ends in another than it began in
   * (`CLIP_INFO[name].into`: a draw into its guard) goes on into that and stays in it until told something else. `hold` stays in the clip's last pose.
   * A clip that loops (`CLIP_INFO[name].loop`: `Wave`, `Talk`, `Write`) is not played out: it becomes the stance
   * (`stand`, the other way round with `mirror`), `null` is given back and `then` is never called. `loop: false` plays it once round as any other clip.
   * Arms and a head over whatever the legs do are a gesture: `flexoid.gesture`.
   */
  play(name: ClipName, opts: PlayOptions & { hold?: boolean; then?: () => void } = {}): AnimationAction | null {
    if (opts.loop ?? CLIP_INFO[name].loop) return this.stand(name, { fade: opts.fade, mirror: opts.mirror }), null;
    this.halt(false);
    this.after = opts.then ?? null;
    const action = this.clip(name, opts);
    if (action) (this.part = { action, name, hold: !!opts.hold }), (this.state = 'acting');
    return action;
  }

  /**
   * Go to a place: round what is solid (`cast.solids`), bending its way round the others, slowing into the last steps,
   * and there to the hand's breadth; then turned to `face`. From a standstill it turns first if the way lies behind it
   * (with `facing` it faces `face` from the first step, and goes backwards or sideways of that as the way lies); one
   * who sits gets up first (`rise`).
   */
  goTo(x: number, z: number, opts: GoOptions = {}): this {
    // (one who sits gets up first)
    if (this.seat || this.rising) return this.rise({ then: () => this.goTo(x, z, opts) });
    if (this.hop) return (this.hop = { then: () => this.goTo(x, z, opts), off: true }), this;
    const to = new Vector3(x, this.at.y, z), K = this.flexoid.rig.params.height / 1.75;
    this.led = null;
    this.halt(false);
    this.after = opts.then ?? null;
    this.free = this.against(to);
    this.goal.copy(to);
    this.way = opts.straight ? [to] : wayRound(this.at, to, this.solids(), 0.34 * K, this.room.height);
    this.passed = this.making = null;
    this.stall = 0;
    const facing = !!opts.facing && opts.face !== undefined && opts.face !== null;
    this.bound = { pace: opts.pace ?? 'Walk', face: opts.face ?? null, care: opts.care ?? 1, straight: !!opts.straight, facing, go: new Vector3(), legs: null, action: null };
    const first = this.way[0], off = wrap(Math.atan2(first.x - this.at.x, first.z - this.at.z) - this.yaw);
    const start = () => ((this.state = 'going'), (this.walked = 0), this.legs.reset());
    if (!facing && Math.abs(off) > 75 * DEG && this.at.distanceTo(first) > 0.25 * K) this.turnBy(off, start);
    else start();
    return this;
  }

  /**
   * Jump, that high (metres the body is thrown up; left out, as high as its gait leaps by itself): on its way
   * somewhere, off the next foot that can push off, and on in step from where it comes down; standing, on the spot,
   * and `then` when it stands again. Sent somewhere meanwhile, it goes as soon as it has landed.
   */
  jump(height?: number, then?: () => void): this {
    if (this.seat || this.rising) return this.rise({ then: () => this.jump(height, then) });
    if (this.state !== 'going' && !this.led) {
      if (this.hop || this.air) return this;
      this.halt(false);
      this.hop = { then: then ?? null, off: false };
    }
    this.legs.jump(height);
    return this;
  }

  /** Turn on the spot, with the feet: to a way to face (radians), or to face something. */
  turnTo(face: number | Sight, then?: () => void): this {
    if (this.seat || this.rising) return this.rise({ then: () => this.turnTo(face, then) });
    this.led = null;
    this.halt(false);
    this.after = then ?? null;
    this.turnBy(wrap(this.heading(face) - this.yaw), null);
    return this;
  }

  /**
   * Sit down on something: it walks to the front of the seat, turns its back to it and sits (`SitDown`, into `Sit`).
   * From then on it stays put (`fixed`) until `rise`, on the seat wherever that goes. A thing says where it is sat on
   * (`handled(chair, { seats })`); a seat that is part of nothing is a `Seat`. The seat is where the top of the thing
   * is under the hips and the way the sitter faces: the character is set to it seat to seat (`flexoid.contacts('Sit')`),
   * so a chair of any height takes any body, the feet hanging or sinking by the difference. The solid of the chair
   * itself is no obstacle to the one who sits on it. A seat is this one's from the call: nobody else sent to the same
   * thing goes for it, and one that is somebody else's is `fail('taken')`. One who sits somewhere else gets up first.
   */
  sit(on: Seat | Object3D, opts: SitOptions = {}): this {
    const thing = (on as Object3D).isObject3D ? (on as Object3D) : null;
    let pick: { thing: Object3D; index: number } | null = null;
    if (thing) {
      const n = handlingOf(thing)?.seats?.length ?? 0;
      if (!n) throw new Error('Nothing to sit on here: say where with handled(thing, { seats })');
      const index = opts.seat ?? this.freeSeat(thing, n);
      if (index < 0 || this.taken(thing, index)) return opts.fail?.('taken'), this;
      pick = { thing, index };
    }
    // (one who sits somewhere else gets up first, the seat its own meanwhile)
    if ((this.seat || this.rising) && !opts.now) {
      this.rise({ then: () => this.sit(on, pick ? { ...opts, seat: pick.index } : opts) });
      if (this.rising) this.rising.pick = pick;
      return this;
    }
    const seat = pick ? this.seatOf(pick.thing, pick.index, this.mine) : (on as Seat), root = this.under(seat, new Vector3());
    const down = () => ((this.seat = seat), (this.sitsOn = pick), (this.going = null), (this.fixed = true), this.slide.set(0, 0, 0), this.stance !== 'Sit' && ((this.upright = this.stance), (this.uprightFlipped = this.flipped)), (this.stance = 'Sit'), (this.flipped = undefined));
    if (opts.now) {
      // (put back on what it sits on, that stays as far in as it is: a thing, or the same seat that is part of nothing)
      const same = pick ? pick.thing === this.sitsOn?.thing : on === this.seat && !this.sitsOn;
      const kept = same ? this.inward : 0, was = same && !pick ? this.drawn.clone() : null;
      this.place(root.x, root.z, seat.yaw, root.y);
      down();
      if (kept) this.inward = kept;
      if (was) this.drawn.copy(was), this.onSeat();
      this.clip('Sit', { fade: 0 });
      opts.then?.();
      return this;
    }
    const step = this.seatStep(), s = Math.sin(seat.yaw), co = Math.cos(seat.yaw);
    const sitDown = () => {
      // (where the seat is now: what it is part of may have moved while this one came)
      if (pick) this.seatOf(pick.thing, pick.index, seat), this.under(seat, root);
      // the clip begins standing that step ahead of where it sits: the root goes back under it as the clip comes in
      down();
      this.yaw = seat.yaw;
      const action = this.clip('SitDown', { fade: 0.2 });
      if (action) (this.part = { action, name: 'SitDown', hold: false, down: true }), (this.state = 'acting');
      // (where there is no clip to sit down with, it sits as it slides back onto the seat, and is down once there)
      // (and down, as it was asked to sit meanwhile, `stand`: with no clip to sit down with, it is so already)
      const seated = () => (action && this.stance !== 'Sit' && this.rest(0.3), this.draw(1, opts.then));
      this.shift = { from: this.at.clone(), to: root, t: 0, len: 0.2, then: action ? null : () => this.after === seated && this.finish() };
      this.after = seated;
      if (!action) this.rest(0.2);
    };
    // (one that is led was brought before the seat by whoever leads it)
    if (this.led) return this.halt(false), sitDown(), this;
    this.goTo(root.x + s * step, root.z + co * step, { pace: opts.pace, care: opts.care, face: seat.yaw, then: sitDown });
    // (the seat is this one's from now: nobody else sent to the same thing goes for it)
    this.going = pick;
    return this;
  }

  /**
   * Get up from where it sits (`StandUp`), to stand before the seat as it stood before it sat down, having pushed a
   * seat that was drawn in back first. Told again as it gets up, it is `then` that changes; with nothing to get up
   * from, `then` is called at once.
   */
  rise(opts: { then?: () => void } = {}): this {
    if (this.rising) return (this.rising.then = opts.then ?? null), (this.rising.pick = null), this;
    if (!this.seat) return opts.then?.(), this;
    // (what it was at as it sat, sitting down or a clip, is overtaken)
    this.after = null;
    const r: Rising = { then: opts.then ?? null, pick: null };
    const up = () => {
      // (a slide back onto the seat that is still under way goes on under the clip)
      this.halt(false);
      this.rising = r;
      const action = this.clip('StandUp', { fade: 0.2 });
      if (action) (this.part = { action, name: 'StandUp', hold: true }), (this.state = 'acting');
      this.after = () => {
        // the clip ends standing a step ahead of the seat: the root comes forward under it as the stance comes in
        // (less what another still has drawn in of a thing several sit on; still sliding back onto the seat, where it stood)
        const to = this.standing();
        this.seat = this.sitsOn = null;
        this.drawn.set(0, 0, 0);
        this.stance = this.upright;
        this.flipped = this.uprightFlipped;
        this.free = this.against(to);
        this.goal.copy(to);
        this.rest(0.25);
        // (one that is led stands there until it is led on)
        if (this.led) this.led.to.copy(to), (this.led.yaw = this.yaw), this.led.going.set(0, 0, 0);
        this.shift = { from: this.at.clone(), to, t: 0, len: 0.25, then: () => ((this.fixed = false), this.feet.reset(), (this.rising = null), r.then?.()) };
      };
      if (!action) this.finish();
    };
    this.rising = r;
    // (a seat being drawn in is drawn in, and then pushed back as far)
    if (this.hitch) this.hitch.then = this.hitch.to > this.hitch.from ? () => this.draw(-1, up) : up;
    else this.draw(-1, up);
    return this;
  }
  /**
   * The seat drawn in under its sitter (`way` 1) or pushed back (-1), by the seat's `tuck`: in two hitches, a hand
   * on each side of it where the hand is free. What it is part of is moved through the cast's writer (`write`, as a
   * `part`), and the sitter goes with the seat. A thing several sit on (a bench) is drawn in by the last of those
   * sent to it as that one sits, and pushed back by the first to get up, with whoever still sits on it.
   */
  private draw(way: 1 | -1, then?: () => void): void {
    const seat = this.seat, f = this.flexoid, on = this.sitsOn?.thing, moving = !!on && this.cast.all.some((p) => p !== this && p.sitsOn?.thing === on && p.hitch);
    if (!seat?.tuck) return void then?.();
    // (a thing several sit on: in already, or being moved, or another still to sit on it, it is drawn in once it can
    // be, by the last to sit; one who gets up as another moves it waits for that, then pushes it back, the others on it)
    if (way > 0 && (this.inward > 0 || moving || (!!on && !this.mayDraw(on)))) return (this.owed = true), void then?.();
    if (way < 0 && moving) return void (this.waitUp = () => this.draw(-1, then));
    const to = way > 0 ? 1 : 0, far = to - this.inward;
    if (Math.abs(far) < 1e-6) return void then?.();
    const c = f.contacts('Sit')!, K = f.rig.params.height / 1.75;
    this.hitch = { by: new Vector3(Math.sin(seat.yaw), 0, Math.cos(seat.yaw)).multiplyScalar(seat.tuck * far), from: this.inward, to, done: 0, t: 0, len: 0.5 + 1.6 * seat.tuck * Math.abs(far), then: then ?? null };
    this.steady = HANDS.filter((hand) => !f.holding(hand) && !this.arms[hand].on).map((hand) => ({ hand, on: () => this.root.localToWorld(new Vector3((hand === 'L' ? 0.2 : -0.2) * K, c.seat[1] - 0.02 * K, c.seat[2] + 0.04 * K)) }));
    for (const s of this.steady) this.reach(s.hand, s.on, { ease: 0.25 });
  }
  /** How far what it sits on is drawn in now, of its tuck, whoever drew it in (the cast keeps it: `tucks`). */
  private get inward(): number {
    return this.cast.tucks.get(this.sitsOn?.thing ?? this) ?? 0;
  }
  private set inward(v: number) {
    const key = this.sitsOn?.thing ?? this;
    if (v > 1e-6) this.cast.tucks.set(key, v);
    else this.cast.tucks.delete(key);
  }
  /** Whether it is on its way to sit on a thing, or getting up to. */
  private nearing(thing: Object3D): boolean {
    return this.going?.thing === thing || this.rising?.pick?.thing === thing;
  }
  /**
   * Out of the scene's way: how far what it sat on, or was coming to, is drawn in is the scene's, where nobody else of
   * the cast sits on it (or, out of the cast, is on the way to it) to push it back.
   */
  private forsake(placed = false): void {
    this.cast.tucks.delete(this);
    for (const t of [this.sitsOn?.thing, this.going?.thing, this.rising?.pick?.thing])
      if (t && !this.cast.all.some((p) => p !== this && (p.sitsOn?.thing === t || (!placed && p.nearing(t))))) this.cast.tucks.delete(t);
  }
  /**
   * Whether a thing it sits on may be drawn in now: nobody else moving it, on the way to it, sitting down on it or
   * getting up from it, nor standing right before its seats (it would go into their legs; behind or beside it, it goes
   * away from them or past them).
   */
  private mayDraw(on: Object3D): boolean {
    const n = handlingOf(on)?.seats?.length ?? 0, K = this.flexoid.rig.params.height / 1.75;
    const seats = Array.from({ length: n }, (_, i) => ((s) => ({ x: s.at.x, z: s.at.z, s: Math.sin(s.yaw), c: Math.cos(s.yaw) }))(this.seatOf(on, i, _seat)));
    // (before a seat: ahead of it as far as one stands up from it, and within a body's breadth of it to the side)
    const before = (p: Performer) =>
      seats.some((s) => {
        const dx = p.at.x - s.x, dz = p.at.z - s.z, f = s.s * dx + s.c * dz;
        return f > -0.1 * K && f < 0.75 * K && Math.abs(s.c * dx - s.s * dz) < 0.55 * K;
      });
    return !this.cast.all.some((p) => p !== this && (p.nearing(on) || (p.sitsOn?.thing === on ? !!p.hitch || !!p.rising || !!p.shift || p.state !== 'still' : !p.seat && before(p))));
  }
  /**
   * A draw-in it owes, once it can: nobody moving the thing, on the way to it, getting up from it or sitting down on
   * it, nor standing right before its seats (it would go into their legs).
   */
  private owe(): void {
    const on = this.sitsOn?.thing;
    if (!on || !this.seat || this.rising) return void (this.owed = false);
    if (this.state !== 'still' || this.hitch || this.shift) return;
    if (this.cast.all.some((p) => p !== this && p.sitsOn?.thing === on && p.hitch)) return;
    if (this.inward > 0) return void (this.owed = false);
    if (!this.mayDraw(on)) return;
    this.owed = false;
    this.draw(1);
  }
  /** The hands that were on the seat come away from it (those that are still on it, and not sent elsewhere since). */
  private unsteady(ease = 0.3): void {
    for (const s of this.steady) if (this.arms[s.hand].on === s.on) this.reach(s.hand, null, { ease });
    this.steady = [];
  }
  /** A seat of a thing, where the thing is now. */
  private seatOf(thing: Object3D, index: number, out: Seat): Seat {
    const s = handlingOf(thing)!.seats![index];
    thing.updateWorldMatrix(true, false);
    out.at.set(...s.at).applyMatrix4(thing.matrixWorld);
    // (the way it faces turned in the thing's own frame: on a thing that is mirrored, mirrored with it)
    const t = (s.turn ?? 0) * DEG, d = _v.set(Math.sin(t), 0, Math.cos(t)).transformDirection(thing.matrixWorld);
    out.yaw = Math.atan2(d.x, d.z);
    out.tuck = s.tuck;
    return out;
  }
  /** Whether somebody else sits on a seat of a thing, or is on the way to. */
  private taken(thing: Object3D, index: number): boolean {
    return this.cast.all.some((p) => p !== this && [p.sitsOn, p.going, p.rising?.pick].some((s) => s?.thing === thing && s.index === index));
  }
  /** The nearest seat of a thing that is nobody else's: -1 where there is none. */
  private freeSeat(thing: Object3D, n: number): number {
    let best = -1, far = Infinity;
    for (let i = 0; i < n; i++) {
      if (this.taken(thing, i)) continue;
      const d = this.seatOf(thing, i, _seat).at.distanceTo(this.at);
      if (d < far) (far = d), (best = i);
    }
    return best;
  }
  /** Where the root is for a seat: the seat under the middle of the hips (`contacts('Sit')`), facing its way. */
  private under(seat: Seat, out: Vector3): Vector3 {
    const c = this.flexoid.contacts('Sit')!, s = Math.sin(seat.yaw), co = Math.cos(seat.yaw);
    return out.set(seat.at.x - (c.seat[0] * co + c.seat[2] * s), seat.at.y - c.seat[1], seat.at.z - (-c.seat[0] * s + c.seat[2] * co));
  }
  /** One who sits is where its seat is, and faces its way: a chair drawn in, a seat on something that moves. */
  private onSeat(): void {
    const seat = this.sitsOn ? this.seatOf(this.sitsOn.thing, this.sitsOn.index, this.mine) : this.seat!;
    this.under(seat, this.at).add(this.drawn);
    this.yaw = seat.yaw;
  }
  /** A thing moved by so much in the scene, through the cast's writer. */
  private shove(thing: Object3D, by: Vector3): void {
    thing.updateWorldMatrix(true, false);
    const m = _hm.copy(thing.matrixWorld), e = m.elements;
    (e[12] += by.x), (e[13] += by.y), (e[14] += by.z);
    this.cast.write(thing, m, 'part');
  }

  /** How far ahead of the spot it sits over a body stands to sit down, and stands once it is up: where `Sit` has its left heel. */
  private seatStep(): number {
    const f = this.flexoid;
    return f.contacts('Sit')!.feet.L.heel[2] - f.rig.joints.LeftFoot.z * f.rig.K;
  }
  /** The solids a spot lies right up against: nearer than a body stays clear of them. */
  private against(p: Vector3): Solid[] {
    const room = 0.19 * (this.flexoid.rig.params.height / 1.75);
    return this.solids().filter((o) => footprints([o], p.y, this.room.height).some((b) => within(b, p.x, p.z, room)));
  }
  /**
   * How far it is held off a solid (`settle`), the rule `wayRound` finds its way by: as far off as a body is kept; where
   * it is nearer than that already (it set off there, was put there, was let there), no nearer than it is, and it is
   * not thrown back out; on the last of the way (and once there) what the place lies right up against, as near as the
   * place lies; and held up there on the last of the way (at a corner of it, steered round another), right up to it,
   * unless the place is behind it.
   */
  private holdOf(o: Solid, near: number, last: boolean): number {
    const was = Math.min(near, this.nigh.get(o) ?? near), h = this.room.height;
    if (!last || !this.free.includes(o)) return was;
    const b = this.state === 'going' && this.stall > 0.5 ? footprints([o], this.at.y, h)[0] : null;
    return Math.min(was, clearOf(o, this.goal, h), b && !crosses(b, this.at.x, this.at.z, this.goal.x, this.goal.z, 0) ? 0 : near);
  }
  /** Takes down how near it is to what is solid, where that is nearer than a body is kept (`nigh`). */
  private nighNow(): void {
    const near = 0.17 * (this.flexoid.rig.params.height / 1.75), h = this.room.height;
    this.nigh.clear();
    for (const o of this.solids()) {
      const c = clearOf(o, this.at, h);
      if (c < near) this.nigh.set(o, c);
    }
  }
  /** Whether the straight way from where it is to a spot is as clear of what is solid as it is held. */
  private clearTo(to: Vector3): boolean {
    const at = this.at, h = this.room.height, near = 0.17 * (this.flexoid.rig.params.height / 1.75), last = this.way.length <= 1;
    return !this.solids().some((o) => {
      const b = footprints([o], at.y, h)[0], g = this.holdOf(o, near, last) - 0.01;
      return !!b && b.hx + g > 0 && b.hz + g > 0 && crosses(b, at.x, at.z, to.x, to.z, g);
    });
  }
  /** What is solid, less what this one is or carries. */
  private solids(): Solid[] {
    const f = this.flexoid;
    return this.cast.around([this.root, ...HANDS.flatMap((h) => f.holding(h) ?? [])]);
  }
  private finish(): void {
    const then = this.after;
    this.after = null;
    then?.();
  }

  /** Stop where it is and stand. */
  halt(stand = true): this {
    const was = this.state;
    // (stopped as it came up off the seat: it stands where it has got to; stopped as it drew the seat in or pushed it
    // back: the seat stays where it has got to, and the hands on it come away)
    if (this.rising && !this.seat) (this.fixed = false), this.feet.reset();
    this.unsteady();
    this.way = [];
    this.bound = this.spin = this.then = this.part = this.after = this.hitch = this.going = this.rising = this.waitUp = null;
    // (a slide back onto the seat it has sat down on goes on: it is seated)
    if (!this.seat) this.shift = null;
    this.slide.set(0, 0, 0);
    this.state = 'still';
    this.landing = null;
    const hopping = !!this.hop;
    this.hop = null;
    this.legs.reset();
    this.legs.trim = 1;
    if (this.led) this.led.legs = this.led.action = null;
    if (stand && (was !== 'still' || hopping)) this.rest(0.25);
    return this;
  }

  /**
   * Look at something with the eyes, the head and the chest, each as far as it goes and the eyes first: until told
   * otherwise, wherever it or the thing goes. What is behind it is not looked at (turn to it with `turnTo`). `null` lets go.
   * With `trunk` the upper body turns to it from the waist as well: one on a seat turned to whom it speaks with. One
   * that lies turns about its own length, the head on its pillow, wherever the thing is.
   */
  watch(on: Sight | null, opts: WatchOptions = {}): this {
    this.gaze = on ? { on, head: opts.head ?? 0.9, chest: opts.chest ?? 1, trunk: opts.trunk ?? 0, firm: !!opts.firm } : null;
    return this;
  }

  /**
   * Take a hand to something and keep it there, over whatever the clip has made of the arm; `null` gives the arm back.
   * Where the thing is further off than the arm is long (on a table, low down), the trunk leans to it. A free hand
   * sent to a thing that says where it is taken hold of (a handle, a rail: `handled`) closes on it there.
   */
  reach(hand: Hand, on: Sight | null, opts: ReachOptions = {}): this {
    const arm = this.arms[hand], thing = on && (on as Object3D).isObject3D ? (on as Object3D) : null;
    // (called back, where it was last sent is still where it comes back from)
    if (arm.sentFor === arm.errand && !on) arm.sentFor++;
    arm.errand++;
    arm.on = on;
    arm.ease = opts.ease ?? 0.35;
    arm.then = (on && opts.then) || null;
    arm.fail = (on && opts.fail) || null;
    arm.short = arm.cannot = 0;
    arm.fresh = !!on;
    arm.late = false;
    // (sent on from where it is out to, it goes on from there: not there at a stroke, and not home first)
    arm.sentOn = !!on && arm.weight > 0 && arm.ease > 0;
    if (!arm.sentOn && on) arm.lag.set(0, 0, 0), arm.lagV.set(0, 0, 0), (arm.lagFrom = 0);
    arm.set = arm.stay = arm.wait = null;
    // (a thing still coming out from where it was stops coming out: the hand is somewhere else now)
    if (arm.held) arm.held.out = null;
    // (sent somewhere else, a hand that pointed is a hand again)
    if (on && arm.fingers) this.flexoid.shape(hand, arm.fingers, 0), (arm.fingers = null);
    if (on) {
      arm.how = opts;
      arm.let = null;
      arm.grab = thing && opts.grasp !== false && !this.flexoid.holding(hand) && graspsFor(thing, hand).length ? { thing, take: false, grip: null, at: new Vector3(), turn: new Quaternion() } : null;
    }
    // (at once: there, or gone, before the next frame)
    if (arm.ease <= 0) (arm.weight = on ? 1 : 0), on || (this.drop(hand), handEnd(this.flexoid, hand), (arm.live = false));
    if (this.glance?.hand === hand) this.glance = null;
    return this;
  }
  /** The arm is the clip's again. */
  private drop(hand: Hand): void {
    const arm = this.arms[hand];
    arm.grab = arm.set = arm.stay = arm.turn = arm.let = null;
    this.flexoid.shape(hand, null);
  }
  /** The hand comes back from where it was sent, as it is. */
  private back(hand: Hand, ease: number): void {
    const arm = this.arms[hand];
    arm.on = arm.then = arm.fail = null;
    arm.ease = ease;
    if (this.glance?.hand === hand) this.glance = null;
  }
  /** The hand stays as it has got to be, until it is called back: while the fingers close, or open. */
  private stay(hand: Hand): void {
    const arm = this.arms[hand];
    arm.stay = { at: arm.sent.clone(), turn: arm.turn ? arm.turn.clone() : null };
    arm.on = arm.stay.at;
    arm.grab = arm.set = arm.then = arm.fail = null;
  }
  /**
   * The hand has got to a thing and takes it, out of whoever's hand it is in: by the grasp it came to it with (or
   * `grip`). A thing in the scene stays in what it is in, the cast putting it where the hand has it; one that is in
   * nothing, or is somebody's (an outfit's pistol), goes into the hand. Gives the seconds the fingers take over it,
   * or null where the hand can take nothing (it is not there). `keep`, of a take, is for this hold.
   */
  private close(hand: Hand, thing: Object3D, hold: HoldOptions = {}, mine: Grip | null = null, keep?: Keep | null): number | null {
    const f = this.flexoid, arm = this.arms[hand];
    if (!f.canHold(hand)) return null;
    // (it has it already: nothing changes hands)
    if (f.holding(hand) === thing) return keep !== undefined && arm.held && (arm.held.keep = keep), 0;
    // (a hold the hand has lost by other means than the cast's is over)
    if (arm.held && arm.held.thing !== f.holding(hand)) this.ended(hand, 'taken');
    const g = arm.grab, grip = mine ?? (g?.thing === thing && hold.fingers === undefined ? g.grip : null);
    // (one the scene has moved, or taken out of the scene, since the cast last put it where a hand has it is the
    // scene's again: taken from nobody)
    let from = this.cast.holder(thing);
    if (from?.lapsed(thing)) from = null;
    // (from its own other hand, that had it as the hand's own, it stays its own: an outfit's pistol can still go back)
    const other = HANDS.find((h) => h !== hand && f.holding(h) === thing && thing.parent === f.grips[h]);
    if (other) this.ended(other, 'given', thing);
    else this.cast.letGo(thing, 'given');
    this.cast.unlay(thing, 'put');
    // (a hand that has something else lets go of it there: an outfit's pistol goes back to its holster, a thing the
    // hand had as its own stays where the hand had it, and one the scene has taken meanwhile stays the scene's)
    const old = f.holding(hand), was = old && this.heldMatrix(hand, new Matrix4()), own = !!old && old.parent === f.grips[hand];
    if (old) this.ended(hand, arm.held?.thing === old && this.strayed(hand, arm.held, old, !!f.carried(hand)) ? 'taken' : 'freed');
    f.hold(thing, hand, { ...(grip ? { grip, ease: mine ? 0 : CLOSE } : {}), ...hold, place: hold.place ?? this.cast.bodily(thing) });
    const into = own && (!old!.parent || (this.cast.bodily(old!) && !inside(old!.parent, f.object))) ? (this.cast.loose ?? this.root.parent) : null;
    if (into) into.add(old!), this.cast.write(old!, was!, 'held');
    // (a thing that says it hangs does, where nobody said how it is kept)
    arm.held = holding(thing, keep !== undefined ? keep : (arm.next ?? (handlingOf(thing)?.hangs ? hanging : null)), true);
    arm.lift = f.gripOf(hand)?.lift ?? 1;
    // (one that is carried level is so from the first: the hand that took it has it as it lay, and it is the reach
    // alone that takes it from there to where it is carried, not the clip's wrist by the way)
    if (handlingOf(thing)?.level) arm.carry = 1;
    // (one that stays in the scene is where it was taken: moved from there before the cast has put it anywhere, it is the scene's)
    if (f.carried(hand)) arm.held.wrote = thing.position.clone();
    arm.next = null;
    arm.keeping = 0;
    this.cast.tell({ kind: 'took', who: this, hand, thing, from });
    if (!grip || mine) return 0;
    this.stay(hand);
    return CLOSE;
  }
  /**
   * The hand points at something, however far off, until `point(hand, null)`: the arm out towards it from the
   * shoulder, the hand along the way. It goes on pointing at a thing that moves, and as the body turns.
   */
  point(hand: Hand, on: Sight | null, opts: PointOptions = {}): this {
    const f = this.flexoid, arm = this.arms[hand], ease = opts.ease ?? 0.45;
    if (!on) return this.reach(hand, null, { ease });
    const side = hand === 'L' ? 'Left' : 'Right', s = hand === 'L' ? 1 : -1, turn = new Quaternion(), to = new Vector3();
    const S = new Vector3(), way = new Vector3(), back = new Vector3(), across = new Vector3();
    const aim = (): Vector3 => {
      const fore = f.getBone(`${side}LowerArm`), wrist = f.getBone(`${side}Hand`);
      f.getBone(`${side}UpperArm`).getWorldPosition(S);
      const long = S.distanceTo(fore.getWorldPosition(to)) + to.distanceTo(wrist.getWorldPosition(back)) + f.grips[hand].getWorldPosition(to).distanceTo(back);
      way.copy(spot(on, to)).sub(S).normalize();
      // the back of the hand up (or out, the thumb up), square to the way; straight up or down, it is turned to the front
      back.set(0, 1, 0).addScaledVector(way, -way.y);
      if (back.lengthSq() < 0.04) back.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), back.addScaledVector(way, -back.dot(way));
      back.normalize();
      across.crossVectors(way, back);
      if (opts.palm === 'in') back.copy(across).multiplyScalar(-s), across.crossVectors(way, back);
      handTurn(hand, way, back, turn);
      return to.copy(S).addScaledVector(way, long * 0.95);
    };
    this.reach(hand, aim, { ease, turn, then: opts.then, fail: opts.fail });
    // (an arm that points is not asked whether it can get there: it points as near that way as an arm goes)
    arm.fresh = false;
    arm.fingers = handPads(f.rig, hand, opts.hand === 'open' ? { curl: 0.04, thumb: 0.1 } : { curl: 0.95, index: 0, thumb: 0.75 }).q;
    return this;
  }
  /**
   * @internal a hold is over: told of (unless `why` is null: put down, it is told of once it lies), its keep gone with
   * it. One of something other than `thing`, the thing the hand had last, was lost to other means than the cast's.
   */
  ended(hand: Hand, why: LetWhy | null, thing?: Object3D): void {
    const arm = this.arms[hand], h = arm.held;
    if (!h) return;
    if (thing && h.thing !== thing) why = 'taken';
    arm.held = null;
    arm.keeping = 0;
    // (gone from the hand while it was still coming out from where it was: the hand comes back without it)
    if (h.out) this.back(hand, arm.ease);
    if (h.own && why) this.cast.tell({ kind: 'let', who: this, hand, thing: h.thing, why, velocity: h.velocity.clone() });
  }
  /** @internal the thing in a hand as the hand has it now: its matrix in the scene. */
  heldMatrix(hand: Hand, out: Matrix4): Matrix4 {
    const f = this.flexoid, thing = f.holding(hand)!;
    return f.carried(hand, out) ?? (thing.updateWorldMatrix(true, false), out.copy(thing.matrixWorld));
  }
  /** The same, as a place and a turn. */
  private as(hand: Hand, out: Where): Where {
    this.heldMatrix(hand, _hm).decompose(out.at, out.turn, _s3);
    return out;
  }

  /**
   * Take a thing in a hand: the hand goes to it, closes on it (`flexoid.hold`) and comes back with it. The eyes go
   * with the hand. Stand within reach of it first: an arm and a bow of the trunk, about 0.9 m from the shoulder.
   * A thing that says how it is taken (`handled`) is taken so, from the side the arm comes from. Where the hand cannot
   * get to it, `fail` is called and the hand comes back empty: the fingers close on nothing they are not at.
   */
  take(hand: Hand, thing: Object3D, opts: TakeOptions = {}): this {
    const ease = opts.ease ?? 0.5, f = this.flexoid;
    // (a hand that is not there does not go for it; one that has it already has it)
    if (!f.canHold(hand)) return opts.fail?.('short'), this;
    if (f.holding(hand) === thing && !this.lapsed(thing)) {
      // (what the hand was doing with it, a put or a give, is overtaken: it comes back with it)
      if (this.arms[hand].on) this.reach(hand, null, { ease });
      if (opts.keep !== undefined) this.keep(hand, opts.keep);
      return opts.then?.(), this;
    }
    if (opts.now) {
      this.reach(hand, null, { ease: 0 });
      const left = _b.set(1, 0, 0).applyQuaternion(this.root.quaternion), shoulder = f.getBone(hand === 'L' ? 'LeftUpperArm' : 'RightUpperArm').getWorldPosition(_a);
      const grip = graspsFor(thing, hand).length && opts.hold?.fingers === undefined ? bestGrip(f.rig, hand, thing, shoulder, left) : null;
      if (this.close(hand, thing, opts.hold, grip, opts.keep) === null) opts.fail?.('short');
      else opts.then?.();
      return this;
    }
    this.reach(hand, thing, {
      ease,
      fail: () => (this.back(hand, ease), opts.fail?.('short')),
      then: () => {
        const wait = this.close(hand, thing, opts.hold, null, opts.keep), back = () => (this.back(hand, ease), opts.then?.());
        if (wait === null) return void (this.back(hand, ease), opts.fail?.('short'));
        // (out from where it was first, where it would catch on that coming straight back)
        const done = () => {
          const arm = this.arms[hand], way = (opts.way ?? UP).clone().normalize();
          // (gone from the hand while the fingers closed: it comes back without it, and says nothing)
          if (arm.held?.thing !== thing) return void this.back(hand, ease);
          const to = arm.stay ? this.outOf(hand, thing, way, opts.by ?? (opts.way ? 0.5 : 0.2)) : 0;
          if (to > 0) arm.held.out = { from: arm.stay!.at.clone(), way, to, t: 0, len: 0.15 + to / 0.55, then: back };
          else back();
        };
        if (wait > 0) this.arms[hand].wait = { t: wait, then: done };
        else done();
      },
    });
    // (a hand that has something else goes to it by its grasp all the same: it lets go of the other there)
    const a = this.arms[hand];
    if (!a.grab && f.holding(hand) && graspsFor(thing, hand).length) a.grab = { thing, take: true, grip: null, at: new Vector3(), turn: new Quaternion() };
    if (a.grab) a.grab.take = true;
    if (opts.look !== false) this.glance = { on: thing, hand };
    return this;
  }
  /**
   * How far a thing just taken has to come out along `way` before it can come back to the hand's own place clear of
   * what is solid (as far as `most`): where it would catch going straight back (a case on a shelf, a cup under a
   * cupboard). Nothing where it has no box, or the world cannot say.
   */
  private outOf(hand: Hand, thing: Object3D, way: Vector3, most: number): number {
    const t = this.cast.terrain, how = handlingOf(thing), K = this.flexoid.rig.params.height / 1.75;
    if (!how?.box || !t.overlap || !t.sweep) return 0;
    const where = this.as(hand, _wa), box: Box = { at: new Vector3(...(how.box.at ?? [0, 0, 0])).applyQuaternion(where.turn).add(where.at), size: new Vector3(...how.box.size), turn: where.turn.clone() };
    // where it is when the hand is back: beside the hip, as an arm hangs (the same wherever along the way it starts)
    const grip = this.flexoid.grips[hand].getWorldPosition(new Vector3()), home = this.root.localToWorld(new Vector3((hand === 'L' ? 0.2 : -0.2) * K, 0.8 * K, 0.08 * K));
    const start = box.at.clone(), there = start.clone().add(home).sub(grip), skip = [thing, this.root];
    for (let s = 0; s <= most * K + 1e-9; s += 0.02) {
      box.at.copy(start).addScaledVector(way, s);
      if ((t.overlap(box, skip, _hit) && _hit.depth > SKIN) || t.sweep(box, there, skip, _hit)) continue;
      return s > 0 ? Math.min(most * K, s + 0.03 * K) : 0;
    }
    return most * K;
  }

  /**
   * Says how the thing in a hand is held where that is not the hand's to say (see `Keep`): for the hold the hand has
   * now, or else for the next thing it takes; it ends with that hold. `null`: the thing goes as the hand does again,
   * which is how everything is held that nothing is said of. `take(hand, thing, { keep })` says it with the take.
   */
  keep(hand: Hand, keep: Keep | null): this {
    const arm = this.arms[hand], thing = this.flexoid.holding(hand);
    if (!thing) return (arm.next = keep), this;
    // (a thing put in the hand by other means than the cast's is held from now as the cast sees it)
    if (arm.held?.thing !== thing) this.ended(hand, 'taken'), (arm.held = holding(thing, null, false));
    arm.held!.keep = keep;
    return this;
  }
  /** What a hand has, as the cast sees it. */
  has(hand: Hand): Hold | null {
    return this.arms[hand].held;
  }

  /**
   * Put down what a hand holds: the hand takes it to the place, lets go and comes back. The thing stays in what it is
   * in (or is left in `onto`), with the `turn` asked for, or turned as it was in the hand. A thing that says how it is
   * handled is stood on its base there, the way up it stands (or laid one of the ways it `lies`), the hand turning it
   * so on the way; it comes to lie over the moment the fingers take to open, and is told of then (`let`, `put`).
   */
  put(hand: Hand, at: Sight, opts: PutOptions = {}): this {
    const ease = opts.ease ?? 0.5, f = this.flexoid, had = f.holding(hand);
    // the turn asked for, in the scene: it is given in the frame of what it will lie in (a thing the hand has as its
    // own will lie in what it was taken from in the scene, or else in what the hand's holder stands in)
    const asked = (thing: Object3D | null) => {
      if (!opts.turn) return null;
      const p = thing?.parent, frame = opts.onto ?? (p && p !== f.grips[hand] ? p : (f.fromOf(hand) ?? this.cast.loose ?? this.root.parent)) ?? null;
      const q = opts.turn instanceof Euler ? new Quaternion().setFromEuler(opts.turn) : opts.turn.clone();
      return frame ? frame.getWorldQuaternion(new Quaternion()).multiply(q) : q;
    };
    const lies = (thing: Object3D | null) => (opts.lie ? (handlingOf(thing)?.lies?.[opts.lie] ?? null) : null);
    this.reach(hand, at, {
      ease,
      fail: () => (this.back(hand, ease), opts.fail?.('short')),
      then: () => {
        const arm = this.arms[hand], thing = f.holding(hand), how = handlingOf(thing), done = () => (this.back(hand, ease), opts.then?.());
        // (taken out of the hand on the way: there is nothing to put down, and nothing to say)
        // (or moved, or taken out of the scene, by the scene this frame: out of the hand where the scene put it)
        if (thing !== had || (thing && this.lapsed(thing))) return void this.back(hand, ease);
        if (how && f.gripOf(hand)) arm.let = { open: f.gripOf(hand)!.open, t: 0 };
        if (thing) {
          // how it is to lie: as asked, or as it was brought; its base (or what it lies on) where it was put
          const was = this.heldMatrix(hand, new Matrix4()), turn = asked(thing) ?? arm.set?.now.clone() ?? new Quaternion().setFromRotationMatrix(was);
          const place = spot(at, new Vector3()).sub(new Vector3(...(lies(thing)?.base ?? how?.base ?? [0, 0, 0])).applyQuaternion(turn));
          const own = arm.held?.thing === thing && arm.held.own;
          f.release(hand, how ? OPEN : 0);
          // (the fingers open off it from how they had it, from this frame on)
          if (arm.let) f.shape(hand, arm.let.open, 1e-3);
          this.ended(hand, null);
          // (one the hand had as its own lies in what its holder stands in)
          if (this.cast.bodily(thing)) (opts.onto ?? this.cast.loose ?? this.root.parent)?.add(thing);
          this.cast.lay(thing, was, place, turn, how ? OPEN : 0, opts.onto ?? null, this, hand, own);
        }
        if (!how) return void done();
        this.stay(hand);
        arm.wait = { t: OPEN * 0.8, then: done };
      },
    });
    const thing = had, lie = lies(thing);
    if (handlingOf(thing)) this.arms[hand].set = { turn: asked(thing), now: new Quaternion(), up: lie?.up, base: lie?.base, face: opts.face };
    if (opts.look !== false) this.glance = { on: at, hand };
    return this;
  }

  /**
   * Hand what is in a hand to someone else: both reach to where their hands meet, the thing changes hands, and both
   * come back. The other takes it with `opts.hand`, or the empty hand that is nearer. The two stand within reach of
   * each other first: about 1.2 m between them. A hand sent elsewhere ends it: the giver's before it has given it
   * says nothing, the other's before it has it is `fail`, and once it has it, `then`.
   */
  give(hand: Hand, to: Performer, opts: HandOptions & { hand?: Hand } = {}): this {
    const ease = opts.ease ?? 0.5, side = (h: Hand) => (h === 'L' ? 'LeftUpperArm' : 'RightUpperArm') as 'LeftUpperArm' | 'RightUpperArm';
    const mine = () => this.flexoid.getBone(side(hand)).getWorldPosition(new Vector3());
    // (a hand that is not there is not held out)
    const can = HANDS.filter((h) => to.flexoid.canHold(h)), empty = can.filter((h) => !to.flexoid.holding(h));
    if (!can.length || (opts.hand && !can.includes(opts.hand))) return opts.fail?.('short'), this;
    const from = mine(), far = (h: Hand) => to.flexoid.getBone(side(h)).getWorldPosition(new Vector3()).distanceTo(from);
    const other = opts.hand ?? (empty.length ? empty : can).reduce((a, b) => (far(b) < far(a) ? b : a));
    const a = new Vector3(), b = new Vector3();
    // between the two shoulders, a hand's length under the lower of them
    const meet = () => {
      this.flexoid.getBone(side(hand)).getWorldPosition(a);
      to.flexoid.getBone(side(other)).getWorldPosition(b);
      return a.set((a.x + b.x) / 2, Math.min(a.y, b.y) - 0.16 + Math.abs(a.y - b.y) * 0.35, (a.z + b.z) / 2);
    };
    // a thing that says how it is taken is taken so, by the other where the giver holds it out (a full hand as well)
    const thing = this.flexoid.holding(hand), grasped = !!thing && graspsFor(thing, other).length > 0, target: Sight = grasped ? thing! : meet;
    // going to meet, the fingers closing on it there, or over; each side is on it for as long as its hand has not been
    // sent elsewhere since, and each that is still on it comes back at the end
    let there = 0, phase: 'going' | 'waiting' | 'over' = 'going', w: Arm['wait'] = null, ga: Arm, ge = 0, ta: Arm, te = 0;
    const giver = () => this.arms[hand] === ga && ga.errand === ge, taker = () => to.arms[other] === ta && ta.errand === te;
    const over = (then?: () => void) => {
      if (phase === 'over') return;
      if (giver()) this.back(hand, ease);
      if (taker()) to.back(other, ease);
      phase = 'over';
      forget();
      then?.();
    };
    // (a reach that falls short in the frame the giver's hand is sent elsewhere: nothing is said, as below)
    const said = () => opts.fail?.('short'), done = () => over(opts.then), fail = () => over(giver() && this.flexoid.holding(hand) === thing ? said : undefined);
    // once a frame, and as the hands meet: a give one side has gone on from is over. The giver's hand sent elsewhere
    // (or the thing gone from it) before it is given: nothing is said. The other's: it is given up on; once the thing
    // has changed hands, done.
    const check = () => {
      if (phase === 'going') {
        // (the other has taken it by other means: it is given)
        if (thing && this.flexoid.holding(hand) !== thing && HANDS.some((h) => to.flexoid.holding(h) === thing)) done();
        else if (this.flexoid.holding(hand) !== thing || !giver()) over();
        else if (!taker()) fail();
      } else if (phase === 'waiting' && (to.arms[other].wait !== w || !taker())) done();
    };
    const met = () => {
      if (++there < 2 || phase !== 'going') return;
      // (moved or taken out of the scene since the cast last put it in the hand: the scene's, and not given)
      if (thing) this.lapsed(thing);
      check();
      if (phase !== 'going') return;
      // (the giver's fingers open off it as the other's close)
      const grip = this.flexoid.gripOf(hand), wait = thing ? to.close(other, thing) : 0;
      if (wait === null) return void fail();
      if (wait <= 0) return void done();
      if (grip) this.arms[hand].let = { open: grip.open, t: 0 };
      this.stay(hand);
      phase = 'waiting';
      w = to.arms[other].wait = { t: wait, then: done };
    };
    const forget = this.cast.giving({ a: this, b: to, check, end: () => (phase === 'waiting' ? done() : over(said)) });
    this.reach(hand, meet, { ease, then: met, fail });
    to.reach(other, target, { ease, then: met, fail });
    const g = to.arms[other];
    if (grasped && !g.grab) g.grab = { thing: thing!, take: true, grip: null, at: new Vector3(), turn: new Quaternion() };
    if (g.grab) g.grab.take = true;
    // (what the other goes to is still at the giver's side: whether it can get to it is seen when the two have met)
    g.late = true;
    (ga = this.arms[hand]), (ge = ga.errand), (ta = g), (te = g.errand);
    if (opts.look !== false) (this.glance = { on: meet, hand }), (to.glance = { on: meet, hand: other });
    return this;
  }

  /**
   * Lay a gesture over whatever the body does (`flexoid.gesture`), and say when it is done: `then` once one that
   * plays once has played out, as it begins to let go. One that is stopped or played again before then says nothing.
   */
  gesture(name: ClipName | null, opts: GestureOptions & { mirror?: boolean; then?: () => void } = {}): AnimationAction | null {
    const action = this.flexoid.gesture(name, opts);
    // (played again: what was to be said of it before is not)
    if (action) this.gestured = this.gestured.filter((g) => this.flexoid.renewed(g.action) !== action);
    if (action && opts.then) this.gestured.push({ action, then: opts.then, fade: opts.fade ?? 0.25, t: action.time });
    return action;
  }

  /**
   * @internal where it is to stand once it is reset: before its seat, where it would have got up to (still coming back
   * onto it, where it stood to sit); getting up, where it was getting up to; else where it is.
   */
  standing(): Vector3 {
    const at = this.at.clone(), seat = this.seat;
    if (seat && this.shift) return at.copy(this.shift.from);
    if (seat) {
      const step = this.seatStep() - (seat.tuck ?? 0) * this.inward;
      at.set(at.x + Math.sin(this.yaw) * step, 0, at.z + Math.cos(this.yaw) * step).setY(this.cast.terrain.ground(at.x, at.z));
    } else if (this.rising && this.shift) at.copy(this.shift.to);
    return at;
  }
  /** @internal back to how it was when added, at `at`, in its stance: see `Cast.reset`. The seat is left as it is. */
  reset(at = this.standing()): void {
    const f = this.flexoid;
    this.epoch++;
    for (const hand of HANDS) {
      const thing = f.holding(hand);
      if (thing) this.cast.letGo(thing, 'reset', 0);
      else this.ended(hand, 'taken');
      this.reach(hand, null, { ease: 0 });
      this.arms[hand] = arm();
    }
    this.gestured = [];
    f.gesture(null, { fade: 0 });
    this.gaze = this.glance = null;
    this.fed.L = this.fed.R = 0;
    this.place(at.x, at.z, this.yaw, at.y);
    // (and is let into what it stands right up against, as one sent there is)
    this.free = this.against(this.at);
    this.goal.copy(this.at);
    this.rest(0);
  }
  /**
   * @internal out of the cast: what it does it stops doing, and the eyes, the hands, the arms, the head, the trunk and
   * the feet are the flexoid's own again (the clip's, as it has them).
   */
  leave(): void {
    const f = this.flexoid;
    // (what it sat on stays drawn in for another on it, or on the way to it, to push back as it gets up)
    this.forsake();
    this.epoch++;
    this.halt(false);
    for (const hand of HANDS) this.reach(hand, null, { ease: 0 });
    this.gestured = [];
    if (this.eyed) f.expression.lookAt(null);
    this.gaze = this.glance = null;
    this.eyed = this.bent = false;
    this.looks.head = this.looks.down = this.looks.chest = this.looks.waist = 0;
    turnHead(f, this.root, 0, 0);
    turnChest(f, this.root, 0, 0);
    leanTrunk(f, this.root, 0, 0);
    this.feet.reset();
    f.firmly.L = this.firm.L;
    f.firmly.R = this.firm.R;
  }

  // ---- the frame ---------------------------------------------------------------------------------

  private heading(face: number | Sight): number {
    if (typeof face === 'number') return face;
    const p = spot(face, _a);
    return Math.atan2(p.x - this.at.x, p.z - this.at.z);
  }

  private turnBy(by: number, then: (() => void) | null): void {
    this.then = then;
    const size = Math.abs(by);
    this.spin = { from: this.yaw, by, t: 0, len: 0.3, clip: false };
    if (size < 1 * DEG) return void this.turned();
    this.state = 'turning';
    // a little way round is a shuffle of the feet where it stands; more is a step round, or several
    if (size < SHUFFLE) return;
    const name: ClipName = by > 0 ? 'TurnLeft' : 'TurnRight', info = CLIP_INFO[name], full = Math.abs(info.turn ?? 90) * DEG;
    const steps = Math.ceil(size / (1.25 * full)), each = size / steps / full, len = info.duration * steps * Math.min(1.1, Math.max(0.62, each));
    this.clip(name, { fade: 0.15, loop: steps > 1, speed: (info.duration * steps) / len });
    this.spin = { from: this.yaw, by, t: 0, len, clip: true };
  }
  private turned(): void {
    const then = this.then, stepped = this.spin?.clip;
    this.spin = this.then = null;
    this.state = 'still';
    if (then) return void then();
    if (stepped) this.rest(0.25);
    this.finish();
  }

  /** @internal first in the frame: where it means to go, and the step towards it. */
  think(dt: number): void {
    const K = this.flexoid.rig.params.height / 1.75, room = this.room, met = this.met, at = this.at;
    room.radius = 0.28 * K;
    room.height = this.flexoid.rig.params.height;
    room.mass = 70 * K ** 3;
    // (a frame of no time: it is going where it was going, and has met whom it had met)
    if (dt <= 0) return;
    room.going.set(0, 0, 0);
    met.yaw = this.yaw;
    met.planted = this.state !== 'going';
    met.away = this.fixed;
    if (this.led) (this.led.t += dt), this.fixed || this.shift || this.hitch || this.follow(dt);
    this.act(dt);
    if (this.hitch && this.seat) {
      // two hitches, each a quick pull and a rest: what it sits on is moved, and the sitter goes with the seat
      const h = this.hitch, u = Math.min(1, (h.t += dt) / h.len), k = 0.5 * (ease(Math.min(1, u / 0.36)) + ease(Math.max(0, Math.min(1, (u - 0.52) / 0.36)))), step = _a.copy(h.by).multiplyScalar(k - h.done);
      h.done = k;
      this.inward = h.from + (h.to - h.from) * k;
      if (this.sitsOn) this.shove(this.sitsOn.thing, step);
      else this.drawn.add(step);
      if (u >= 1) {
        this.hitch = null;
        this.unsteady();
        if (this.sitsOn) this.cast.tell({ kind: 'moved', who: this, part: this.sitsOn.thing });
        h.then?.();
      }
    }
    if (this.waitUp && !this.cast.all.some((p) => p !== this && p.sitsOn?.thing === this.sitsOn?.thing && p.sitsOn && p.hitch)) {
      const w = this.waitUp;
      this.waitUp = null;
      w();
    }
    if (this.owed) this.owe();
    if (this.seat && !this.shift) this.onSeat();
    // (sliding back onto a seat on something, to where that seat is now)
    if (this.seat && this.shift && this.sitsOn) this.under(this.seatOf(this.sitsOn.thing, this.sitsOn.index, this.mine), this.shift.to).add(this.drawn);
    // (after the rest: a shift begun this frame goes with the fade of the clip that began with it)
    if (this.shift) {
      const s = this.shift;
      s.t += dt;
      at.lerpVectors(s.from, s.to, Math.min(1, s.t / s.len));
      if (s.t >= s.len) (this.shift = null), s.then?.();
    }
  }
  /** Led: the step to the place given last, and the legs for the speed that makes. */
  private follow(dt: number): void {
    const led = this.led!, at = this.at, x = at.x, z = at.z;
    // there by the time the next place is due
    const k = led.every > led.t ? dt / (led.every - led.t + dt) : 1;
    at.lerp(led.to, k);
    const e = 1 - Math.exp(-dt / 0.12), go = led.going;
    go.x += ((at.x - x) / dt - go.x) * e;
    go.z += ((at.z - z) / dt - go.z) * e;
    if (go.lengthSq() < 1e-6) go.set(0, 0, 0);
    this.room.going.copy(go);
    const speed = go.length(), walk = this.legs.walk;
    if (led.yaw !== null) this.yaw += wrap(led.yaw - this.yaw) * k;
    else if (speed > 0.2 * walk) this.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, wrap(Math.atan2(go.x, go.z) - this.yaw)));
    if (this.state === 'acting' || this.state === 'turning') return;
    this.state = this.sidle(dt, go, led) ? 'going' : 'still';
  }
  /**
   * The legs of one that is moved another way than it faces (`go`, metres a second): its gait where that is ahead of
   * it, a step back or aside where it is not (it stays with one until the way is clearly another), and its stance
   * where it hardly moves. `st` keeps which. Says whether it steps.
   */
  private sidle(dt: number, go: Vector3, st: { legs: ClipName | 'gait' | null; action: AnimationAction | null }): boolean {
    const speed = go.length(), walk = this.legs.walk;
    const off = Math.abs(wrap(Math.atan2(go.x, go.z) - this.yaw)) / DEG, left = go.x * Math.cos(this.yaw) - go.z * Math.sin(this.yaw) > 0, was = st.legs;
    const keep = (name: ClipName) => (was === name ? 12 : 0);
    let legs: ClipName | 'gait' | null = null;
    if (speed > (was ? 0.14 : 0.2) * walk) legs = off < 62 + (was === 'gait' ? 12 : 0) ? 'gait' : off > 118 - keep('WalkBack') ? 'WalkBack' : left ? 'StrafeLeft' : 'StrafeRight';
    if (legs !== was) {
      st.legs = legs;
      st.action = null;
      // (the legs come to a stand by themselves where they were a gait's, if the gait has not yet)
      if (!legs && (was !== 'gait' || this.legs.gaits.includes(this.legs.clip as ClipName))) this.rest(0.25);
      if (was === 'gait') this.legs.reset();
      if (legs && legs !== 'gait') st.action = this.clip(legs, { fade: 0.22 });
    }
    // (moved from outside, or as it has eased into already: the legs are at that speed at once)
    if (legs === 'gait') this.legs.update(dt, speed, true);
    else if (legs && st.action) st.action.timeScale = Math.max(0.45, Math.min(1.4, speed / Math.max(this.legs.speedOf(legs), 1e-3)));
    return !!legs;
  }

  private act(dt: number): void {
    const K = this.flexoid.rig.params.height / 1.75, room = this.room, met = this.met, at = this.at;
    // (falling, it does nothing of its own; down from a fall on its way, it goes on once the landing is taken)
    if (this.air) return;
    if (this.landing) {
      const a = (this.landing = this.flexoid.renewed(this.landing));
      if (this.state === 'going' && a.time < a.getClip().duration - 0.3) return;
      this.landing = null;
      this.legs.reset();
    }
    if (this.hop) {
      // (with somewhere to go after it, it is off again as soon as the landing is taken)
      const { then, off } = this.hop;
      this.legs.update(dt, off ? 0.3 * K : 0);
      if (this.legs.busy) return;
      this.hop = null;
      return void then?.();
    }
    if (this.state === 'turning' && this.spin) {
      const s = this.spin;
      s.t += dt;
      this.yaw = s.from + s.by * Math.min(1, s.t / s.len);
      if (s.t >= s.len) this.turned();
    } else if (this.state === 'going' && this.bound) {
      let way = this.way;
      // a mark on the way is passed near it, the last one is gone to
      while (way.length > 1 && hyp(way[0].x - at.x, way[0].z - at.z) < 0.3 * K) this.passed = way.shift()!;
      let near = hyp(way[0].x - at.x, way[0].z - at.z);
      // (no nearer the next mark for a while: steered round the others to behind a solid, the way is found again from here)
      if (way[0] !== this.making || near < this.best - 0.01 * K) (this.making = way[0]), (this.best = near), (this.stall = 0);
      else if ((this.stall += dt) > 1.2 && !this.bound.straight && !this.clearTo(way[0])) {
        way = this.way = wayRound(at, this.goal, this.solids(), 0.34 * K, room.height);
        (this.passed = null), (this.making = way[0]), (this.best = near = hyp(way[0].x - at.x, way[0].z - at.z)), (this.stall = 0);
      }
      const d = _a.set(way[0].x - at.x, 0, way[0].z - at.z);
      let left = near;
      for (let i = 1; i < way.length; i++) left += way[i].distanceTo(way[i - 1]);
      // (how far it is ahead: of the way it faces, or of the way it goes where it faces something else)
      const b = this.bound, gone = b.facing ? b.go.length() : 0;
      const ahead = b.facing ? (gone > 1e-3 ? (d.x * b.go.x + d.z * b.go.z) / gone : 1) : d.x * Math.sin(this.yaw) + d.z * Math.cos(this.yaw);
      // there: the last of it is taken up as it comes to a stand (and a place it has walked past by a little is not circled)
      if (way.length === 1 && (near < 0.1 * K || (near < 0.45 * K && ahead < 0.02 && this.walked > 0.3))) return void this.arrive();
      // (told to sprint, it sprints; told a speed, it goes at that as its legs would: past a fast run, in leaps)
      this.legs.top = b.pace === 'Sprint' ? 'sprint' : 'leaps';
      const pace = typeof b.pace === 'number' ? b.pace : this.legs.speedOf(b.pace);
      const slow = 0.5 * this.legs.walk;
      const others = this.cast.all.filter((p) => p !== this && !p.fixed).map((p) => p.room);
      // (a corner passed a little early, and straight on from here is too near what it went round: along the way, a step ahead)
      const p = this.passed;
      if (p && !this.clearTo(way[0])) {
        const len = p.distanceTo(way[0]), u = ((at.x - p.x) * (way[0].x - p.x) + (at.z - p.z) * (way[0].z - p.z)) / Math.max(len, 1e-6) + 0.3 * K;
        if (u < len) d.set(p.x + ((way[0].x - p.x) * u) / len - at.x, 0, p.z + ((way[0].z - p.z) * u) / len - at.z);
      }
      const want = steer(room, others, d.multiplyScalar(Math.min(pace, Math.max(slow, left * 2.2)) / Math.max(d.length(), 1e-6)), b.care, 1.6, _b);
      if (b.facing) {
        // facing something all the way: it turns to that as it goes, and its legs step the way it is moved, no
        // faster than a step back or aside can be taken
        this.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, wrap(this.heading(b.face!) - this.yaw))) + met.pivot;
        const most = b.legs && b.legs !== 'gait' ? 1.3 * this.legs.speedOf(b.legs) : pace, e = 1 - Math.exp(-dt / 0.12);
        want.multiplyScalar(met.slow).clampLength(0, most);
        b.go.x += (want.x - b.go.x) * e;
        b.go.z += (want.z - b.go.z) * e;
        room.going.copy(b.go);
        at.addScaledVector(b.go, dt);
        this.walked += b.go.length() * dt;
        this.sidle(dt, b.go, b);
        return;
      }
      let asked = want.length();
      if (asked > 0.05) {
        const off = wrap(Math.atan2(want.x, want.z) - this.yaw);
        this.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, off)) + met.pivot;
        // a turn still to be made holds the step back: it does not set off sideways
        asked *= Math.max(0.3, Math.cos(off));
      }
      // (a thing in a hand that has caught on something holds it where it is until it is clear)
      const fast = HANDS.some((h) => this.arms[h].held?.blocked);
      this.gap(left);
      let speed = this.legs.update(dt, fast ? 0 : asked * met.slow);
      const j = this.across;
      if (j && this.legs.airborne) {
        // over the gap: the leap is up for as long as takes it to the other side at the speed it ran (`leap(far)`), and
        // what is left of the way is fitted to what is left of that time (no foot is down to slip), by a little
        if (!j.off) (j.off = true), (j.y = at.y), this.cast.tell({ kind: 'leapt', who: this });
        speed = Math.min(1.15 * speed, Math.max(speed, hyp(j.to.x - at.x, j.to.z - at.z) / Math.max(this.legs.flight, dt)));
      } else if (j && (j.off || (j.t += dt) > 0.8)) this.across = null; // (down again; or the legs never found the foot for it)
      const go = fast ? 0 : Math.max(speed, Math.min(asked, 0.3 * K));
      room.going.set(Math.sin(this.yaw) * go, 0, Math.cos(this.yaw) * go);
      at.x += Math.sin(this.yaw) * speed * dt;
      at.z += Math.cos(this.yaw) * speed * dt;
      this.walked += speed * dt;
    } else if (this.state === 'acting' && this.part) {
      // (baked again for new proportions, the clip goes on in another action)
      const p = this.part, a = (p.action = this.flexoid.renewed(p.action));
      // (one that is told to wait somewhere, `Flexoid.pause`, is not over, wherever that is)
      if (!this.flexoid.staying && (a.paused || a.time >= a.getClip().duration - 1e-3)) {
        const { from, into, holds } = CLIP_INFO[p.name];
        this.part = null;
        this.state = 'still';
        // (one that ends where it began, a blow out of the guard, changes nothing of how it stood)
        if (into && into !== from && !holds) this.clip(into as ClipName, { fade: 0.1 });
        else if (!p.hold && !holds) this.rest(0.3);
        this.finish();
      }
    }
  }

  /**
   * A gap in the ground on the way: leapt in stride (hopped, at a walk), off the last foot that comes down before
   * the edge. Seen a few strides off, the strides up to it are shortened so that one ends at the edge, as a runner's
   * are. One too wide for the gait it comes at is not leapt: whoever sends it over an edge sends it down.
   */
  private gap(left: number): void {
    // (far off, one gait at a time does)
    this.legs.blend = this.every <= 1;
    const legs = this.legs, In = this.across || !this.leaps ? null : legs.leapIn();
    if (!In) return void (this.across || (legs.trim = 1));
    const K = this.flexoid.rig.params.height / 1.75, at = this.at, sx = Math.sin(this.yaw), cz = Math.cos(this.yaw), by = 0.1 * K, drop = DROP * K;
    // (a step with the strides as they are drawn)
    const full = In.step / legs.trim;
    const down = (d: number) => at.y - this.cast.terrain.ground(at.x + sx * d, at.z + cz * d, at.y) > drop;
    // the edge: looked for three strides out in long steps, then found to a few centimetres
    const out = In.to + In.step + 2 * full;
    let edge = 3 * by;
    while (edge <= out && !down(edge)) edge += 3 * by;
    // (none, or one its way ends short of)
    if (edge > out || edge - 3 * by > left) return void (legs.trim = 1);
    for (edge -= 2 * by; !down(edge); edge += by);
    if (edge > left) return void (legs.trim = 1);
    if (down(edge - by / 2)) edge -= by / 2;
    // where the last foot is to push off (`aim`, a hand's breadth short of the edge) and no later than where (`last`);
    // and the other side, as far over its edge as a foot is long: no further than a leap can be stretched
    const last = edge - by / 2, aim = last - by, x = aim - In.to;
    let far = edge + by;
    while (far <= aim + In.most && down(far)) far += by;
    const to = far + 0.25 * K;
    if (down(far) || to - aim > In.most || In.to > last) return void (legs.trim = 1);
    // other feet come down before it: so many strides, each as much shorter as brings the last of them to the edge
    const n = Math.ceil(x / full), short = n > 0 ? x / n / full : 0;
    if (short >= 0.5) return void (legs.trim = Math.min(1, short));
    // this is the last foot before it (as far short of the edge as it is, where it came on the gap too late to fit its strides)
    if (to - In.to > In.most) return;
    legs.leap(to - In.to);
    this.across = { to: new Vector3(at.x + sx * to, this.cast.terrain.ground(at.x + sx * to, at.z + cz * to, at.y), at.z + cz * to), off: false, t: 0, y: at.y };
  }

  /** Whether the ground is gone under the length of its feet, and not only at the one place under its middle. */
  private unfooted(drop: number): boolean {
    const at = this.at, g = this.cast.terrain, K = this.flexoid.rig.params.height / 1.75, x = Math.sin(this.yaw) * 0.15 * K, z = Math.cos(this.yaw) * 0.15 * K;
    return at.y - g.ground(at.x + x, at.z + z, at.y) > drop && at.y - g.ground(at.x - x, at.z - z, at.y) > drop;
  }

  /**
   * Nothing under it: it falls as anything does, going on the way it went, and takes the landing in its knees. On
   * its way somewhere (`goTo`), it goes on from where it comes down; whatever else it was doing is over, and says nothing.
   */
  private fall(dt: number, ground: number): void {
    const at = this.at;
    let air = this.air;
    if (!air) {
      const on = this.state === 'going' && !!this.bound;
      air = this.air = { v: new Vector3(this.room.going.x, 0, this.room.going.z), from: at.y, t: 0, clip: false, on };
      this.across = this.landing = null;
      if (on) this.legs.reset(), (this.legs.trim = 1);
      else this.halt(false);
      this.cast.tell({ kind: 'fell', who: this });
    }
    air.t += dt;
    at.addScaledVector(air.v, dt).y -= 0.5 * G * dt * dt;
    air.v.y -= G * dt;
    this.room.going.set(air.v.x, 0, air.v.z);
    // (a moment with nothing under it is a long step down; after that it is a body that falls)
    if (!air.clip && air.t > 0.12 && at.y > ground) (air.clip = true), this.clip('Fall', { fade: 0.15 });
    if (at.y > ground) return;
    const drop = air.from - ground;
    at.y = ground;
    this.air = null;
    this.feet.reset();
    this.cast.tell({ kind: 'landed', who: this, drop });
    // (the way it has still to go is found again from where it is now)
    if (air.on && this.bound) (this.way = this.bound.straight ? [this.goal.clone()] : wayRound(at, this.goal, this.solids(), 0.34 * (this.flexoid.rig.params.height / 1.75), this.room.height)), (this.passed = this.making = null);
    if (air.clip && air.on) this.landing = this.clip('Land', { fade: 0.06 });
    else if (air.clip) this.play('Land', { fade: 0.06 });
  }

  private arrive(): void {
    const to = this.way[0], face = this.bound!.face;
    this.slide.set(to.x - this.at.x, 0, to.z - this.at.z);
    this.way = [];
    this.bound = null;
    this.making = null;
    this.stall = 0;
    this.state = 'still';
    this.legs.reset();
    const by = face === null ? 0 : wrap(this.heading(face) - this.yaw);
    // (a turn round has its own clip, and the stance comes after it; a shuffle is done standing)
    if (Math.abs(by) < SHUFFLE) this.rest(0.3);
    if (face !== null) this.turnBy(by, null);
    else this.finish();
  }

  /**
   * One posed only every few frames (`every`) is about to play something else: the clip it leaves has the time it is
   * owed first, so that none of its marks is lost and the new one begins at its beginning, and it is posed whole in this frame.
   */
  private makeUp(): void {
    if (this.unposed <= 0) return;
    this.flexoid.update(this.unposed);
    this.unposed = 0;
    this.posed = false;
  }

  /** @internal last in the frame, when everyone has moved: kept apart, the clip and the face, the feet, the look and the reach. */
  settle(dt: number): void {
    const f = this.flexoid, at = this.at, met = this.met, K = f.rig.params.height / 1.75;
    if (!this.fixed && !this.led && dt > 0) {
      at.x += met.push.x;
      at.z += met.push.z;
      // the last hand's breadth to the place, as it comes to a stand
      if (this.slide.lengthSq() > 0) {
        const k = 1 - Math.exp(-dt / 0.12);
        at.addScaledVector(this.slide, k);
        this.slide.multiplyScalar(1 - k);
        if (this.slide.lengthSq() < 1e-6) this.slide.set(0, 0, 0);
      }
      // held off what is solid, each as far as it is held off it (`holdOf`)
      const near = 0.17 * K, h = this.room.height, last = this.way.length <= 1;
      for (const o of this.solids()) keepOut(at, [o], this.holdOf(o, near, last), h);
      // on the ground: down a step with it, and up one. Over a gap in a leap, it comes to the height of the other
      // side as it flies, as high above the straight way there as its time in the air has it thrown; with nothing
      // under it otherwise, it falls
      const j = this.across;
      let l = this.lift;
      if (this.legs.airborne && !j) {
        // a jump of its own: as high over where it stood as its time in the air has it
        if (!l) (l = this.lift = { base: at.y, y: 0, v: 0 }), this.cast.tell({ kind: 'leapt', who: this });
        (l.v = (this.legs.rise - l.y) / dt), (l.y = this.legs.rise);
      } else if (l) {
        // (down; or taken out of it by something else in the air, the rest of the way down)
        l.y += (l.v -= G * dt) * dt;
        if (l.y <= 0) (at.y = l.base), (l = this.lift = null);
      }
      const from = l ? l.base : at.y, ground = this.cast.terrain.ground(at.x, at.z, from), gone = from - ground > DROP * K;
      if (j?.off && this.legs.airborne) (j.y += (j.to.y - j.y) * Math.min(1, dt / Math.max(this.legs.flight, dt))), (at.y = j.y + this.legs.rise);
      else if (l) {
        if (!gone) l.base += (ground - l.base) * Math.min(1, dt / Math.max(this.legs.flight, dt));
        at.y = l.base + l.y;
      } else if (this.air || (gone && this.unfooted(DROP * K))) this.fall(dt, ground);
      // (a crack narrower than a foot is stood over)
      else if (!gone) at.y = ground;
    }
    // (where it is now, also where something else has put it: on a seat, moved by the scene)
    if (dt > 0) this.nighNow();
    // one posed only every few frames waits for its turn, and then makes up the time (a new one is posed at once)
    const every = Math.max(1, Math.round(this.every));
    if (dt > 0) {
      this.unposed += dt;
      if (every > 1 && this.posed && (this.cast.frame + this.turn) % every) return;
      dt = this.unposed;
      this.unposed = 0;
      this.posed = true;
    }
    // ---- the look: the eyes go there; the head takes most of the turn, the chest what the neck has not got ----
    // (a hand on its way to a thing has the eyes, whatever else is watched)
    const g = this.glance ? { on: this.glance.on, head: 0.7, chest: 0.4, trunk: 0, firm: false } : this.gaze, l = this.looks;
    let head = 0, down = 0, chest = 0, waist = 0, seen: Vector3 | null = null;
    // (asked while it watches, and after for as long as it lies: what is left of a look goes out about what it came in about)
    // (and not in a frame of no time, which asks nothing again: what it turns about is what it turned about)
    const lying = (g || this.lies) && (dt > 0 ? (this.root.updateWorldMatrix(true, false), this.lie()) : this.lies);
    if (g) {
      seen = spot(g.on, _c);
      const from = this.eyes(_d), dx = seen.x - from.x, dz = seen.z - from.z;
      let to = wrap(Math.atan2(dx, dz) - this.yaw) / DEG, dip = Math.atan2(from.y - seen.y, hyp(dx, dz)) / DEG;
      // (one that lies has its own left, ahead and up: where the thing is, is asked in those)
      if (lying) {
        const m = this.lain.matrixWorld.elements, way = _lw.copy(seen).sub(from);
        const x = way.x * m[0] + way.y * m[1] + way.z * m[2], y = way.x * m[4] + way.y * m[5] + way.z * m[6], z = way.x * m[8] + way.y * m[9] + way.z * m[10];
        (to = Math.atan2(x, z) / DEG), (dip = Math.atan2(-y, hyp(x, z)) / DEG);
      }
      // (not at what is behind it; and once it has let go, not again until that is well round to the side)
      if (Math.abs(to) < (this.lost ? 110 : 128)) {
        this.lost = false;
        // (the chest's own help, or the half and more that a trunk turned to it takes: whichever is more. Of that the
        // waist has what the trunk was asked for, a little under half of it, and the chest the rest)
        const turned = Math.min(TRUNK_MOST, Math.abs(to) * TRUNK_SHARE) * g.trunk;
        waist = Math.sign(to) * turned * WAIST_SHARE;
        chest = Math.sign(to) * Math.max(turned, Math.min(28, Math.max(0, Math.abs(to) - 38) * 0.5) * g.chest) - waist;
        head = Math.max(-66, Math.min(66, to - chest - waist)) * g.head;
        down = Math.max(-32, Math.min(38, dip)) * g.head * 0.85;
      } else this.lost = true;
    }
    // (the eyes are this one's to send only while it watches something; a frame of no time sends them nowhere new)
    if (dt > 0 || (g && !this.eyed)) {
      if (g || this.eyed) f.expression.lookAt(seen, g?.firm);
      this.eyed = !!g;
    }
    f.update(dt);
    const fed = this.feeding(dt);
    this.feet.terrain = this.cast.terrain;
    // (in the air, of a fall or of a leap over a gap, no foot is put anywhere)
    this.feet.on = !this.fixed && this.planting && every === 1 && !this.air && !this.lift && !(this.across?.off && this.legs.airborne);
    this.feet.update(dt);
    this.root.updateWorldMatrix(true, false);
    // (a frame of no time, as while a game is paused, moves nothing on)
    const k = dt > 0 ? 1 - Math.exp(-dt / 0.16) : 0, kc = dt > 0 ? 1 - Math.exp(-dt / 0.28) : 0;
    l.head += (head - l.head) * k;
    l.down += (down - l.down) * k;
    l.chest += (chest - l.chest) * kc;
    l.waist += (waist - l.waist) * kc;
    const small = (v: number) => (Math.abs(v) < 0.05 ? 0 : v);
    // ---- the reach: what the arm has not the length for, the trunk leans to ----
    let back = 0, aside = 0;
    // The trunk as it is turned to what is watched and leant to what a hand is sent to (the waist is given back to the
    // clip once it is neither), and the chest and the head on it. A trunk that bows to a thing has already taken the
    // head that far down: the look is at the thing, not at the floor under it.
    const swung = this.leant[2] !== 0;
    this.leant[2] = small(l.waist);
    const trunk = (lean: boolean, bowed: number) => {
      if (lean) leanTrunk(f, this.root, this.leant[0], this.leant[1], this.leant[2], this.about);
      turnChest(f, this.about, small(met.turn + l.chest), small(met.lean));
      turnHead(f, this.about, small(l.head), small(l.down + bowed * Math.cos(l.head * DEG)));
    };
    // What a hand is sent to may be on the body itself (its own face, a thing that rides its chest): it is asked
    // where it is on the trunk as this frame has it, turned to what is watched and leant as it last was, not on the
    // clip's. Asked on the clip's, a hand goes to where its face would be if it looked nowhere.
    const own = (hand: Hand): boolean => ((arm) => !!arm.on && !arm.stay && !this.coming(hand) && (typeof arm.on === 'function' || !!(arm.on as Object3D).isObject3D))(this.arms[hand]);
    const mine = HANDS.some(own), bowed = this.leant[0], found: Hand[] = [];
    if (mine) trunk(this.bent || swung || !!this.leant[2] || !!bowed || !!this.leant[1], bowed);
    // (what is to be said is said last, and not where something said before it has sent the arm off since, or reset it)
    const there: (() => void)[] = [], epoch = this.epoch;
    const tell = (hand: Hand | null, then: () => void) => {
      const arm = hand && this.arms[hand], n = arm?.errand;
      there.push(() => this.epoch === epoch && (!hand || (this.arms[hand] === arm && arm.errand === n)) && then());
    };
    const reaching = HANDS.filter((hand) => {
      const arm = this.arms[hand];
      // (a wait that is up is still on through this frame: what it hands over to begins with the next)
      if (arm.wait && dt > 0 && arm.wait.t > 0 && (arm.wait.t -= dt) <= 0) {
        const w = arm.wait;
        tell(hand, () => arm.wait === w && ((arm.wait = null), w.then()));
      }
      if (!arm.on && arm.weight <= 0) return false;
      const step = dt > 0 ? dt / Math.max(arm.ease, 1e-3) : 0;
      arm.weight = Math.max(0, Math.min(1, arm.weight + (arm.on ? step : -step)));
      if (arm.fingers && !f.holding(hand)) f.shape(hand, arm.fingers, arm.weight > 0 ? Math.max(1e-3, ease(arm.weight)) : 0);
      if (arm.weight <= 0) return (arm.fingers = null), this.drop(hand), false;
      // (fingers that have let go open off the thing, and are the clip's again as the hand comes away)
      if (arm.let && !f.holding(hand)) f.shape(hand, arm.let.open, Math.max(1e-3, (arm.let.t += Math.max(dt, 0)) < OPEN ? arm.let.t / OPEN : ease(arm.weight)));
      // (a thing just taken comes out from where it was before the hand brings it back)
      const out = arm.held?.out;
      if (out && arm.stay && dt > 0) {
        const u = Math.min(1, (out.t += dt) / out.len);
        arm.stay.at.copy(out.from).addScaledVector(out.way, out.to * ease(u));
        if (u >= 1) (arm.held!.out = null), tell(hand, out.then);
      }
      // (a frame of no time asks nothing again: the place is where it was last found, unless the hand has only now
      // been sent. What it is sent to may have moved on since it was asked, by someone posed later in the frame)
      if (arm.stay) arm.at.copy(arm.stay.at);
      else if (this.coming(hand)) (dt > 0 || !arm.grab!.grip) && this.comeTo(hand, dt);
      else if (arm.on && (dt > 0 || arm.foundFor !== arm.errand)) spot(arm.on, arm.at), (arm.foundFor = arm.errand), found.push(hand);
      return true;
    });
    if (reaching.length || this.bent) {
      // (measured on the trunk as the clip has it)
      leanTrunk(f, this.root, 0, 0);
      f.getBone('Spine').updateWorldMatrix(true, true);
      for (const hand of reaching) {
        const arm = this.arms[hand];
        // (to where the hand itself is going, which for a thing it puts down is not where the thing will stand: the
        // place it was last sent, or is on its way to from another. In the frame it is sent on, where to is not yet
        // known, the trunk stays as it was)
        // (nor is it asked again in a frame of no time, once it has been for this errand)
        if (!arm.sentOn && (dt > 0 || arm.leantFor !== arm.errand)) {
          const b = this.bowFor(hand, arm.sentFor === arm.errand ? arm.sent : arm.at, arm.bow), k = ease(arm.weight);
          (arm.leans[0] = b[0] * k), (arm.leans[1] = b[1] * k), (arm.leantFor = arm.errand);
        }
        if (Math.abs(arm.leans[0]) > Math.abs(back)) back = arm.leans[0];
        if (Math.abs(arm.leans[1]) > Math.abs(aside)) aside = arm.leans[1];
      }
      this.bent = Math.abs(back) + Math.abs(aside) > 0.05;
      (this.leant[0] = small(back)), (this.leant[1] = small(aside));
    } else this.leant[0] = this.leant[1] = 0;
    trunk(reaching.length > 0 || this.bent || swung || !!this.leant[2], back);
    // (and where the trunk has leant on since, what is on it has gone with it)
    if (this.leant[0] !== bowed || back !== bowed) for (const hand of found) if (own(hand)) spot(this.arms[hand].on!, this.arms[hand].at);
    // where the face is for a camera (`head`): what the head does on its neck is followed slowly, a shake of it hardly
    // (and at a stroke where the body was put somewhere, or posed anew)
    f.getBone('Head').updateWorldMatrix(true, false);
    // (in a frame of no time: where it is not exactly where it was)
    const eyes = this.eyes(_he), from = this.root.worldToLocal(_hf.copy(eyes)), sudden = from.distanceTo(this.eyesWere) > (dt > 0 ? 6 * dt : 1e-6);
    const off = eyes.sub(this.headStill(_hs)).applyQuaternion(this.root.getWorldQuaternion(_hq).invert());
    if (!this.headOff || sudden) (this.headOff ??= new Vector3()).copy(off);
    else this.headOff.lerp(off, 1 - Math.exp(-dt / 1.2));
    this.eyesWere.copy(from);
    for (const hand of HANDS) this.hand(hand, dt, fed[hand]);
    // a hand that is there says so; one that stays short of it is given up on, sooner where it was there and lost it
    for (const hand of HANDS) {
      const arm = this.arms[hand];
      // (asked as it was sent: one that cannot get there at all, as the body stands, is given up on before it sets off)
      if (arm.on && arm.cannot > 0 && dt > 0) {
        this.cast.tell({ kind: 'short', who: this, hand, thing: arm.grab?.thing, by: arm.cannot });
        const fail = arm.fail;
        arm.cannot = 0;
        // (and it does not go: it is the clip's, or comes back from where it was out to)
        this.back(hand, arm.ease);
        if (fail) tell(hand, () => fail('short'));
        continue;
      }
      // (on its way: coming up to it, or sent on to it from somewhere else)
      if (!arm.on || arm.weight < 1 || arm.lag.lengthSq() > (GAP * K * 0.5) ** 2) {
        arm.short = 0;
        continue;
      }
      // (told that it falls short it is not there again for a hair's breadth: a body that breathes and looks about would have it told over and over)
      if (arm.gap <= GAP * K * (arm.short >= 0.25 && !arm.then && !arm.fail ? 0.5 : 1)) {
        arm.short = 0;
        // (a frame of no time calls nothing)
        if (arm.then && dt > 0) tell(hand, arm.then), (arm.then = null);
        continue;
      }
      const was = arm.short;
      if (dt > 0 && (arm.short += dt) >= (arm.then ? 0.6 : 0.25) && was < (arm.then ? 0.6 : 0.25)) {
        this.cast.tell({ kind: 'short', who: this, hand, thing: arm.grab?.thing, by: arm.gap });
        const fail = arm.fail;
        arm.fail = arm.then = null;
        if (fail) tell(hand, () => fail('short'));
      }
    }
    // gestures that have played out
    this.gestured = this.gestured.filter((g) => {
      // (where it begins to let go, at the speed it plays at now; baked again for new proportions, it goes on in another action)
      const a = (g.action = f.renewed(g.action)), end = a.getClip().duration - g.fade * Math.abs(a.timeScale) - 1e-3;
      // (played again from the start, or stopped before its end, though it fades out past that: overtaken)
      if (a.time < g.t - 1e-6 || (!f.gestureActions.includes(a) && a.time < end)) return false;
      g.t = a.time;
      if (a.loop !== LoopOnce || a.time < end) return true;
      // (and not where something said before it has played it again)
      const t = a.time;
      tell(null, () => f.renewed(a).time >= t - 1e-6 && g.then());
      return false;
    });
    // (told last, when the frame is whole: what they ask for begins with the next one)
    for (const then of there) then();
  }

  /** @internal last of all in the frame: what each hand has is put where the hand has it, kept out of what is solid. */
  carry(dt: number): void {
    const f = this.flexoid;
    for (const hand of HANDS) {
      const arm = this.arms[hand], thing = f.holding(hand);
      // (let go of, or another thing put in the hand, by other means than the cast's)
      if (arm.held && arm.held.thing !== thing) this.ended(hand, 'taken');
      if (!thing) continue;
      const held = (arm.held ??= holding(thing, null, false)), m = f.carried(hand, _m4), how = handlingOf(thing), grip = f.grips[hand];
      // (one the hand had as its own that the game has held again in the same hand, left where it is: it is from there now)
      if (m && held.parent === grip && thing.parent !== grip) (held.parent = thing.parent), (held.top = topOf(thing)), (held.wrote = null);
      // (moved by anything but the cast: that one's again)
      // (out of this hand only: the scene may have put it in another's)
      if (this.strayed(hand, held, thing, !!m)) {
        f.release(hand, OPEN), this.ended(hand, 'taken', thing);
        continue;
      }
      if (!m) held.parent = grip;
      const clear = how?.box && this.cast.terrain.overlap && !arm.set && !held.out;
      if (m) {
        if (clear) this.clear(hand, held, how, m, dt);
        this.cast.write(thing, m, 'held');
        (held.wrote ??= new Vector3()).copy(thing.position);
      } else if (clear) this.clear(hand, held, how, this.heldMatrix(hand, _m4), dt);
      // how fast it goes, from where it has been
      thing.getWorldPosition(_pa);
      if (held.was && dt > 0) held.velocity.subVectors(_pa, held.was).divideScalar(dt);
      (held.was ??= new Vector3()).copy(_pa);
    }
  }
  /**
   * Whether the thing in a hand has been moved, or put in something else (or out of the scene), by anything but the
   * cast since it was last put where the hand has it (`free`: it stays in the scene as it is held), or taken out of
   * the hand that had it as its own.
   */
  private strayed(hand: Hand, held: Holding, thing: Object3D, free: boolean): boolean {
    const grip = this.flexoid.grips[hand];
    // (one the hand had as its own that the game has held again in the same hand, left where it is, is not)
    if (!free) return thing.parent !== grip;
    if (held.parent === grip) return false;
    if (thing.parent !== held.parent) return true;
    // (taken out of the scene with what it is in; not where the scene itself is put in something, or mounted later)
    const top = topOf(thing);
    if (top !== held.top) {
      if (!inside(thing, held.top) && top !== topOf(this.root)) return true;
      held.top = top;
    }
    // (10 cm as the scene measures it, whatever the scale of what it is in)
    const p = thing.parent;
    if (!held.wrote || !p) return false;
    p.updateWorldMatrix(true, false);
    return _sa.copy(thing.position).applyMatrix4(p.matrixWorld).distanceTo(_sb.copy(held.wrote).applyMatrix4(p.matrixWorld)) > 0.1;
  }
  /**
   * @internal whether a thing in one of this one's hands was moved by the scene since the cast last put it there, as
   * `carry` will find at the end of the frame: if so it is let go of now (`taken`), and is the scene's.
   */
  lapsed(thing: Object3D): boolean {
    const f = this.flexoid;
    let out = false;
    for (const hand of HANDS) {
      const h = this.arms[hand].held;
      if (f.holding(hand) === thing && h?.thing === thing && this.strayed(hand, h, thing, !!f.carried(hand))) f.release(hand, OPEN), this.ended(hand, 'taken', thing), (out = true);
    }
    return out;
  }
  /**
   * A thing in a hand kept out of what is solid, as the world says (`Terrain.overlap`): pushed out the shortest way
   * and the hand with it, at once, and let back smoothly. Where the arm cannot follow it has caught on something: the
   * one who has it stands until it is clear (`blocked`).
   */
  private clear(hand: Hand, held: Holding, how: Handling, m: Matrix4, dt: number): void {
    const f = this.flexoid, t = this.cast.terrain, box = _box, need = _pm.set(0, 0, 0), skip = [held.thing, this.root];
    m.decompose(_pr, box.turn, _s3);
    box.size.set(...how.box!.size);
    box.at.set(...(how.box!.at ?? [0, 0, 0])).applyMatrix4(m);
    for (let i = 0; i < 3; i++) {
      if (!t.overlap!(box, skip, _hit) || _hit.depth <= SKIN) break;
      need.addScaledVector(_hit.normal, _hit.depth - SKIN / 2);
      box.at.addScaledVector(_hit.normal, _hit.depth - SKIN / 2);
    }
    if (need.lengthSq() >= held.push.lengthSq()) held.push.copy(need);
    else held.push.lerp(need, dt > 0 ? 1 - Math.exp(-dt / 0.12) : 0);
    if (held.push.lengthSq() < 1e-6) {
      held.push.set(0, 0, 0);
      held.fast = 0;
      held.blocked = false;
      return;
    }
    const to = f.grips[hand].getWorldPosition(_pr).add(held.push), bone = f.getBone(hand === 'L' ? 'LeftHand' : 'RightHand');
    const left = handTo(f, hand, to, 1, { turn: bone.getWorldQuaternion(_qa) });
    // (the arm is given back to the clip before the next frame's push: one push is not laid on the last)
    this.arms[hand].live = true;
    f.carried(hand, m);
    // (a frame of no time leaves it as it was: held fast, or not)
    if (dt > 0) held.fast = left > 0.05 ? held.fast + dt : 0;
    const fast = held.fast > 0.25;
    if (fast && !held.blocked) this.cast.tell({ kind: 'blocked', who: this, hand, thing: held.thing, by: left });
    held.blocked = fast;
  }

  /**
   * How far the clip has each hand at the mouth with something to eat or drink in it, 0 to 1: read off the clip alone,
   * before the look turns the head away from where the clip has it.
   */
  private feeding(dt: number): Record<Hand, number> {
    const f = this.flexoid, out = this.fed, K = f.rig.params.height / 1.75, k = dt > 0 ? 1 - Math.exp(-dt / 0.07) : 0;
    let clear = false;
    for (const hand of HANDS) {
      if (!handlingOf(f.holding(hand))?.mouth || !f.feeds(hand)) {
        out[hand] = out[hand] < 0.01 ? 0 : out[hand] * (1 - k);
        continue;
      }
      if (!clear) turnHead(f, this.root, 0, 0), (clear = true);
      handClear(f, hand);
      const head = f.getBone('Head');
      head.updateWorldMatrix(true, false);
      const far = f.grips[hand].getWorldPosition(_a).distanceTo(head.localToWorld(_b.copy(f.mouthAt))) / K;
      // (all the way from where an arm hangs: the thing comes up as the clip's hand does, and is at the lips when that is)
      out[hand] += (1 - Math.max(0, Math.min(1, (far - 0.2) / 0.42)) - out[hand]) * k;
    }
    return out;
  }

  /**
   * How far the trunk leans for a hand to get to a place, back and aside, degrees: what the arm has not the length
   * for. Measured on the trunk as the clip has it (`leanTrunk(f, root, 0, 0)` first).
   */
  private bowFor(hand: Hand, at: Vector3, out: [number, number]): [number, number] {
    const f = this.flexoid, K = f.rig.params.height / 1.75;
    const side = hand === 'L' ? 'Left' : 'Right';
    const s = f.getBone(`${side}UpperArm`).getWorldPosition(_a), e = f.getBone(`${side}LowerArm`).getWorldPosition(_b), w = f.getBone(`${side}Hand`).getWorldPosition(_c);
    const long = s.distanceTo(e) + e.distanceTo(w) + w.distanceTo(f.grips[hand].getWorldPosition(_d));
    // (an arm is all but straight before the trunk goes after the hand)
    const to = _d.copy(at).sub(s), reach = 0.95 * long;
    out[0] = out[1] = 0;
    if (to.length() <= reach) return out;
    // the shoulder goes over about the waist it leans from, towards the thing: as far as brings it within reach
    // (a thing low on a table takes a deeper bow than one as far off at the height of the chest), and no further
    // than a body bows to a thing there: deep to what is down on a table or the floor, less to what is level with
    // the shoulder, and hardly to what is over it (nobody bows to reach up). Measured in the plane of the way to
    // the thing and the vertical.
    const rise = to.y / long, most = rise > 0 ? BOW.level + (BOW.up - BOW.level) * ease(clamp01(rise / 0.5)) : BOW.level + (BOW.down - BOW.level) * ease(clamp01((-rise - 0.1) / 0.5));
    const level = hyp(to.x, to.z) || 1, hx = to.x / level, hz = to.z / level, waist = f.getBone('Spine').getWorldPosition(_e);
    const rx = s.x - waist.x, rz = s.z - waist.z, ra = rx * hx + rz * hz, ru = Math.max(0.2 * K, s.y - waist.y), rs = rz * hx - rx * hz;
    const tx = at.x - waist.x, tz = at.z - waist.z, ta = tx * hx + tz * hz, tu = at.y - waist.y, ts = tz * hx - tx * hz;
    const far = (t: number) => hyp(ta - (ra * Math.cos(t) + ru * Math.sin(t)), tu - (ru * Math.cos(t) - ra * Math.sin(t)), ts - rs);
    let bow = most;
    if (far(bow) <= reach) {
      let lo = 0;
      for (let i = 0; i < 10; i++) far((lo + bow) / 2) <= reach ? (bow = (lo + bow) / 2) : (lo = (lo + bow) / 2);
    } else for (let t = 0; t < most; t += most / 10) if (far(t) < far(bow)) bow = t;
    // (forward for what is ahead; back, or aside, a body leans little)
    const fwd = (to.x * Math.sin(this.yaw) + to.z * Math.cos(this.yaw)) / level, left = (to.x * Math.cos(this.yaw) - to.z * Math.sin(this.yaw)) / level;
    out[0] = Math.min(BOW.back, -bow * fwd) / DEG;
    out[1] = Math.max(-BOW.aside, Math.min(BOW.aside, bow * left * 0.7)) / DEG;
    return out;
  }

  /** Whether a hand is on its way to a thing by one of its grasps: a free hand, or one that is to take it and does not have it yet. */
  private coming(hand: Hand): boolean {
    const g = this.arms[hand].grab, has = this.flexoid.holding(hand);
    return !!g && (g.take ? has !== g.thing : !has);
  }
  /** A hand on its way to a thing it takes by a grasp: which grasp, where that has the hand, and the fingers opened for it. */
  private comeTo(hand: Hand, dt: number): void {
    const f = this.flexoid, arm = this.arms[hand], g = arm.grab!, fresh = !g.grip;
    g.thing.updateWorldMatrix(true, false);
    // the grasp that suits the arm as the body is now, until the hand is nearly there; and the hand comes round to it
    // (a hand that only lies on a handle it can turn about goes on turning as the thing moves: a door that swings)
    if (fresh || (arm.on && (arm.weight < 0.6 || (!g.take && g.grip!.grasp?.round && 'handle' in g.grip!.grasp)))) g.grip = bestGrip(f.rig, hand, g.thing, f.getBone(hand === 'L' ? 'LeftUpperArm' : 'RightUpperArm').getWorldPosition(_a), _b.set(1, 0, 0).applyQuaternion(this.root.quaternion), undefined, 0);
    const grip = g.grip!, k = fresh ? 1 : dt > 0 ? 1 - Math.exp(-dt / 0.09) : 0;
    // (called back, it comes away from where it let go: it does not go on after a thing that moves on, a door still swinging)
    if (arm.on || fresh) {
      g.at.lerp(grip.position, k);
      g.turn.slerp(grip.quaternion, k);
      arm.turn = g.thing.getWorldQuaternion(arm.q).multiply(g.turn);
      arm.at.copy(f.grips[hand].position).applyQuaternion(arm.q).add(g.thing.localToWorld(_a.copy(g.at)));
    }
    // the fingers: opened for it on the way and, on a thing that is not taken, shut on it once there
    const w = ease(arm.weight);
    if (!arm.on) f.shape(hand, g.take ? grip.open : grip.fingers, w);
    else if (g.take || w < 0.7) f.shape(hand, grip.open, g.take ? w : w / 0.7);
    else f.shape(hand, grip.fingers, (w - 0.7) / 0.3);
  }

  /**
   * One hand, last in the frame: where the reach sends it, and what the thing in it asks. A thing carried level is
   * held in front of the body the way up it stands, and one that is eaten or drunk from goes to the mouth by the part
   * that is, as far as the clip brings the hand there. The wrist turns no further than a wrist does.
   */
  private hand(hand: Hand, dt: number, fed: number): void {
    const f = this.flexoid, arm = this.arms[hand], side = hand === 'L' ? 'Left' : 'Right', thing = f.holding(hand) ?? null;
    const bones = [f.getBone(`${side}UpperArm`), f.getBone(`${side}LowerArm`), f.getBone(`${side}Hand`)], on = bones[0].parent!;
    on.updateWorldMatrix(true, false);
    // A frame of no time lays nothing again: the arm is as the frame before left it where it is on the same errand
    // with the same thing in the hand, nothing has written its bones since, and the shoulder it hangs from is where
    // it was. What an arm is laid by goes on from frame to frame (the grip coming round in the fist, the elbow
    // swinging to its side), and laid again without time it would go on a step.
    if (dt <= 0 && arm.live && arm.laidFor === arm.errand && arm.laidWith === thing && on.matrixWorld.equals(arm.laidOn) && bones.every((bone, i) => bone.quaternion.equals(arm.laid[i]))) return;
    this.lay(hand, dt, fed);
    arm.laidFor = arm.live ? arm.errand : -1;
    arm.laidWith = thing;
    arm.laidOn.copy(on.matrixWorld);
    bones.forEach((bone, i) => arm.laid[i].copy(bone.quaternion));
  }
  private lay(hand: Hand, dt: number, fed: number): void {
    const f = this.flexoid, arm = this.arms[hand], thing = f.holding(hand), how = handlingOf(thing), K = f.rig.params.height / 1.75;
    const kept = thing && arm.held?.thing === thing ? arm.held.keep : null;
    arm.gap = Infinity;
    arm.carry = how?.level ? Math.min(1, arm.carry + (dt > 0 ? dt / 0.4 : 0)) : 0;
    // (said of a thing in the hand, it comes round to it; not while the fingers close on it or it is still coming out
    // from where it was, unless it was as it is kept from the first: a case taken hanging hangs on the way out)
    arm.keeping = kept && (!(arm.held?.out || arm.wait) || arm.keeping >= 1) ? Math.min(1, arm.keeping + (dt > 0 ? dt / 0.4 : 0)) : 0;
    let wr = ease(arm.weight);
    const c = ease(arm.carry), wa = how ? c + (1 - c) * fed : 0, wasOut = arm.sentOn;
    if (wr <= 0 && wa <= 0 && !kept) {
      if (arm.live) handEnd(f, hand), (arm.live = false);
      arm.sided = arm.keptSided = false;
      return;
    }
    arm.live = true;
    const s = hand === 'L' ? 1 : -1, side = hand === 'L' ? 'Left' : 'Right', at = f.grips[hand].position;
    if (wr <= 0 && wa <= 0) handClear(f, hand);
    let grip = thing ? (f.gripOf(hand) ?? gripOn(f.rig, hand, null, null)) : null;
    // a thing the fingers lie on is taken, and put down, with the hand over it and the thumb beside it: nothing gets
    // under what lies on a table. The thumb comes under as the hand comes back with the thing, no faster than a thumb
    // does, and stays there; put down, it comes out again over the last of the way
    const laid = grip?.grasp && !('handle' in grip.grasp) && grip.grasp.flat ? grip.grasp : null;
    if (laid && f.gripOf(hand) === grip) {
      const to = arm.wait ? 0 : arm.set && arm.on ? Math.min(arm.lift, 1 - ease(clamp01((arm.weight - 0.5) / 0.45))) : arm.on ? 1 : Math.max(arm.lift, 1 - ease(arm.weight));
      if (dt > 0) arm.lift += Math.max(-dt / LIFT, Math.min(dt / LIFT, to - arm.lift));
      const was = grip!;
      f.regrip(hand, (grip = gripOn(f.rig, hand, thing, laid, was.spin, was.roll, arm.lift)));
      // (the turn a hand keeps where it took the thing is the thing's, not its own: the hand comes round the thing)
      if (grip !== was) for (const q of [arm.turn, arm.stay?.turn]) q?.multiply(_qf.copy(was.quaternion).invert()).multiply(grip.quaternion);
    }
    const fwd = _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), left = _left.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // as it is carried: the way up it stands, the side it is drunk from to whoever carries it (and one that has no
    // such side, the way the hand lies easiest: out before the body and a little across it)
    if (grip && how) thingTurn(thing, grip, hand, UP, _v.copy(fwd).negate(), _t, _w.copy(fwd).addScaledVector(left, -0.35 * s)), _qc.copy(_qa.copy(_t).multiply(grip.quaternion));
    if (wa > 0 && grip) {
      handClear(f, hand);
      const S = f.getBone(`${side}UpperArm`).getWorldPosition(_a), E = f.getBone(`${side}LowerArm`).getWorldPosition(_b), W = f.getBone(`${side}Hand`).getWorldPosition(_c);
      f.grips[hand].getWorldPosition(_pa);
      if (c > 0) {
        // where the clip has the forearm hanging, or lying another way than this hand needs it, the thing is held in
        // front: the elbow by the side, the forearm out before the body and as steep as the hand lies (no steeper
        // than a forearm is held up: the wrist does the rest)
        const lies = _d.set(s, 0, 0).applyQuaternion(_qa), hangs = _e.copy(W).sub(E).normalize();
        const rise = Math.max(-0.15, Math.min(0.64, lies.y)), aside = Math.max(-0.4, Math.min(0.4, lies.dot(left))) - 0.12 * s;
        lies.copy(fwd).addScaledVector(left, aside).normalize().multiplyScalar(Math.sqrt(1 - rise * rise)).setY(rise);
        const a = Math.max(ease(clamp01((-hangs.y - 0.25) / 0.5)), ease(clamp01((lies.angleTo(hangs) / DEG - 35) / 35)));
        const upper = S.distanceTo(E), lower = E.distanceTo(W);
        _w.copy(S).addScaledVector(left, 0.03 * s * K).addScaledVector(fwd, 0.03 * K).addScaledVector(UP, -upper).addScaledVector(lies, lower).add(_o.copy(at).applyQuaternion(_qa));
        // seated, it is held over the lap and not in it: its base clear of the thighs
        const hip = f.getBone(`${side}UpperLeg`).getWorldPosition(_o), knee = f.getBone(`${side}LowerLeg`).getWorldPosition(_v), lap = ease(clamp01(((knee.y - hip.y) / (knee.distanceTo(hip) || 1) + 0.75) / 0.5));
        const top = Math.max(hip.y, knee.y) + 0.1 * K;
        _pa.lerp(_w, a);
        const base = _pa.y - _o.copy(at).applyQuaternion(_qa).y + _o.copy(grip.position).negate().add(_v.set(...(how!.base ?? [0, 0, 0]))).applyQuaternion(_t).y;
        _pa.y += lap * Math.max(0, top - base);
      }
      if (fed > 0) {
        // at the mouth: the part that is drunk from to the lips as the head is now, tipped to them
        const head = f.getBone('Head');
        head.updateWorldMatrix(true, false);
        const lips = head.localToWorld(_d.copy(f.mouthAt)), face = _e.set(0, 0, 1).transformDirection(head.matrixWorld).setY(0);
        if (face.lengthSq() < 1e-6) face.copy(fwd);
        face.normalize();
        const tip = (how!.tip ?? 0) * DEG * ease(clamp01((fed - 0.5) / 0.5)), part = pointFor(thing, grip, hand, how!.mouth!);
        // (a hand comes to a mouth across the face)
        const toward = _w.copy(face).multiplyScalar(-Math.cos(tip)).addScaledVector(UP, -Math.sin(tip));
        thingTurn(thing, grip, hand, _v.copy(UP).multiplyScalar(Math.cos(tip)).addScaledVector(face, -Math.sin(tip)), toward, _t, _o.crossVectors(UP, face).multiplyScalar(-s).addScaledVector(face, 0.3));
        lips.addScaledVector(face, 0.012 * K);
        if (!how!.level) {
          // it goes as the hand does: only the side it is eaten from has to be to the lips. Rolled about the way
          // there it is the same bite, and the roll that leaves the wrist straightest and the elbow lowest is the one
          const base = _qc.copy(_t), wristBone = f.getBone(`${side}Hand`), upper = f.getBone(`${side}UpperArm`), fore = f.getBone(`${side}LowerArm`);
          const tried = (roll: number): number => {
            _t.setFromAxisAngle(toward, roll).multiply(base);
            handOn(grip!, _o.copy(part).applyQuaternion(_t).negate().add(lips), _t, at, _pm, _qm);
            const short = handTo(f, hand, _pm, 1, { turn: _qm, firm: false });
            const q = wristBone.quaternion, bent = (2 * Math.acos(Math.min(1, Math.abs(q.w)))) / DEG, off = wristBone.getWorldQuaternion(_qr).angleTo(_qm) / DEG;
            const high = (fore.getWorldPosition(_o).y - upper.getWorldPosition(_v).y) / (_o.distanceTo(_v) || 1);
            return bent + 2 * off + 600 * short + 45 * Math.max(0, high + 0.15) + 0.08 * Math.abs(roll / DEG);
          };
          let least = tried(arm.rollTo) - ROLL_KEEPS, best = arm.rollTo;
          for (const roll of ROLLS) {
            const cost = tried(roll);
            if (cost < least) (least = cost), (best = roll);
          }
          arm.rollTo = best;
          // (fresh to the mouth it is there at once; after that it comes round, it does not jump)
          if (fed < 0.05) arm.roll = best;
          else if (dt > 0) arm.roll += Math.max(-4 * dt, Math.min(4 * dt, best - arm.roll));
          _t.setFromAxisAngle(toward, arm.roll).multiply(base);
        }
        for (let pass = 0; ; pass++) {
          handOn(grip, _o.copy(part).applyQuaternion(_t).negate().add(lips), _t, at, _pm, _qm);
          if (pass) break;
          // what the wrist gives of that turn is what the thing gets: the part still goes to the lips
          handTo(f, hand, _pm, 1, { turn: _qm, firm: !!how!.level });
          f.getBone(`${side}Hand`).getWorldQuaternion(_t).multiply(_qr.copy(grip.quaternion).invert());
        }
        if (c > 0) _pa.lerp(_pm, fed / wa), _qa.slerp(_qm, fed / wa);
        else _pa.copy(_pm), _qa.copy(_qm);
      }
    }
    // ---- where the reach has it ----
    let to: Vector3 = arm.at, turn: Quaternion | null = null, goal: Vector3 = arm.at, goalTurn: Quaternion | null = null, there: Grip | null = null;
    const plain = !arm.stay && !arm.grab && !(grip && how);
    if (wr > 0) {
      // (a thing that is the same all round is held out, and put down, the way the arm comes: the hand along the reach)
      const out = () => _w.copy(arm.at).sub(f.getBone(`${side}UpperArm`).getWorldPosition(_a)).setY(0).normalize();
      if (arm.stay) (to = arm.stay.at), (turn = arm.stay.turn);
      else if (grip && how && arm.set) {
        // put down: its base (or what it lies on) to the place, turned as it is to stand (or lie) there, the side of it
        // that is turned to its holder turned as asked
        const set = arm.set, base = set.base ?? how.base ?? [0, 0, 0], toward = set.face === undefined ? _v.copy(fwd).negate() : this.toward(set.face, arm.at, _v);
        const lie = set.turn ? set.now.copy(set.turn) : thingTurn(thing, grip, hand, UP, toward, set.now, set.face === undefined ? out() : undefined, set.face === undefined, set.up);
        const g = grip.grasp, origin = _o.set(...base).applyQuaternion(lie).negate().add(arm.at);
        if ((set.turn || set.up || set.face !== undefined) && g?.round && 'handle' in g && f.gripOf(hand) === grip && dt > 0) {
          // told how it is to lie, a handle turns in the fist on the way there: to the side of it the arm comes at it
          // from when it lies so, and the wrist is not left to make up the difference
          const want = (there = bestGrip(f.rig, hand, thing!, f.getBone(`${side}UpperArm`).getWorldPosition(_a), left, { at: origin, turn: lie, grip }));
          const far = want.spin - grip.spin, most = Math.max(3 * dt, DEG);
          if (Math.abs(far) > 1e-6) f.regrip(hand, (grip = Math.abs(far) <= most ? want : gripOn(f.rig, hand, thing, g, Math.round((grip.spin + Math.sign(far) * most) / DEG) * DEG, grip.roll)));
        }
        // (and a thing the fingers lie on is put down with the hand over it: so it is there)
        if (laid && f.gripOf(hand) === grip) there = gripOn(f.rig, hand, thing, laid, grip.spin, grip.roll, 0);
        handOn(grip, origin, lie, at, (to = _pr), (turn = _qr));
        // (whether it can get there is asked of the hand as it will have the handle there, not as it has it setting out)
        if (there && there !== grip) handOn(there, origin, lie, at, (goal = _pg), (goalTurn = _qg));
      } else if (this.coming(hand)) turn = arm.turn;
      else if (grip && how?.level) turn = thingTurn(thing, grip, hand, UP, _v.copy(fwd).negate(), _qr, out(), true).multiply(grip.quaternion);
      else turn = ((t) => (typeof t === 'function' ? t() : t) ?? null)(arm.how?.turn);
      // (the place itself, and the turn there: what is asked of, before the hand sets off, whether it can get there)
      if (goal !== _pg) (goal = _pg.copy(to)), (goalTurn = turn ? _qg.copy(turn) : null);
      // sent on from where it was out to: what it goes to starts from there, and comes to rest at the place it was
      // sent as a hand does, neither there at a stroke nor home first
      if (arm.sentOn && dt > 0) {
        arm.sentOn = false;
        arm.lag.copy(arm.sent).sub(to);
        arm.lagFrom = arm.lag.length();
        if (arm.lagFrom > 0.01 * K) arm.lagTurn = (arm.lagTurn ?? new Quaternion()).copy(arm.did);
        else arm.lag.set(0, 0, 0), arm.lagV.set(0, 0, 0), (arm.lagFrom = 0);
      } else if (arm.lagFrom > 0 && dt > 0 && arm.on) {
        // (a spring that neither overshoots nor stops dead, there in about the time the hand is given; called back on
        // the way, the hand comes home from where it has got to)
        const w = 6 / Math.max(arm.ease, 0.05), e = Math.exp(-w * dt), v = _o.copy(arm.lagV).addScaledVector(arm.lag, w);
        arm.lag.addScaledVector(v, dt).multiplyScalar(e);
        arm.lagV.addScaledVector(v, -w * dt).multiplyScalar(e);
        if (arm.lag.lengthSq() < 1e-8) arm.lag.set(0, 0, 0), arm.lagV.set(0, 0, 0), (arm.lagFrom = 0);
      }
      if (arm.lagFrom > 0) {
        to = _pl.copy(to).add(arm.lag);
        if (turn) turn = _ql.copy(arm.lagTurn!).slerp(turn, ease(clamp01(1 - arm.lag.length() / arm.lagFrom)));
      }
      arm.sent.copy(to);
      arm.sentFor = arm.errand;
      arm.turn = turn ? arm.q.copy(turn) : null;
    }
    let W = wa + (1 - wa) * wr, k = wr / W;
    // (a turn the hand has for the sake of a thing that goes as the hand does gives where the wrist would have to bend far)
    // (and the elbow goes round from the side it was on in the frame before no faster than an elbow swings; the less
    // of the arm is the reach's, the more it is the clip's to say)
    const near = arm.sided ? arm.side : undefined, most = (SWING * Math.max(dt, 0)) / Math.max(W, 0.1);
    const as = { turn: turn ?? undefined, pole: plain ? arm.how?.pole : undefined, wrist: plain ? arm.how?.wrist : undefined, firm: !(wa > 0 && wr <= 0 && !how?.level), near, most };
    // sent this frame, it is asked whether it can get there at all: the arm laid as it would lie there, the trunk
    // leant as far as it would lean for it. The same arm and the same lean that take it there, so the two agree
    // (but for what changes on the way, the grasp coming round as the body leans: so it is asked a little more
    // strictly than a hand that has got there is, `SURE`, and what is doubtful is not set out for). And the way there
    // is asked of as well, at a few places on it: one on which the elbow would have to go far round from where it
    // hangs to keep the arm out of the trunk and the shoulder in its range is no way an arm takes.
    const asked = arm.fresh && !!arm.on && wr > 0 && dt > 0;
    if (dt > 0) arm.fresh = false;
    if (asked && !arm.late) {
      leanTrunk(f, this.root, 0, 0);
      f.getBone('Spine').updateWorldMatrix(false, true);
      const bow = this.bowFor(hand, goal, _bow), probe = { ...as, turn: undefined as Quaternion | undefined, near: undefined };
      for (const u of WAY) {
        leanTrunk(f, this.root, bow[0] * ease(u), bow[1] * ease(u), this.leant[2], this.about);
        f.getBone('Spine').updateWorldMatrix(false, true);
        forced.most = 0;
        probe.turn = goalTurn ? _qf.copy(goalTurn) : undefined;
        // (sent on from another place, it goes from there with the whole of the arm; else out from where the clip has it)
        const far = arm.lagFrom > 0 ? handTo(f, hand, _o.copy(goal).addScaledVector(arm.lag, 1 - u), 1, probe) : handTo(f, hand, goal, u, probe);
        if (u === 1 && far > SURE * GAP * K) arm.cannot = far;
        else if (forced.most > ROUND) arm.cannot = Math.max(far, GAP * K);
        if (arm.cannot) break;
      }
      leanTrunk(f, this.root, this.leant[0], this.leant[1], this.leant[2], this.about);
      f.getBone('Spine').updateWorldMatrix(false, true);
      // (and one that cannot does not set out: not by the little a first frame would take it)
      if (arm.cannot > 0 && !wasOut) (arm.weight = 0), (wr = 0), (W = wa), (k = 0);
    }
    if (wa > 0 && wr > 0) (to = _pa.lerp(to, k)), (turn = turn ? _qa.slerp(turn, k) : _qa), (as.turn = turn);
    else if (wa > 0) (to = _pa), (turn = _qa), (as.turn = turn);
    const wristBone = f.getBone(`${side}Hand`);
    // (sent on to a place where the hand is as the clip has it: it comes round to that from the turn it had)
    if (arm.lagFrom > 0 && wr > 0 && !as.turn) {
      handTo(f, hand, to, W, as);
      as.turn = _ql.copy(arm.lagTurn!).slerp(wristBone.getWorldQuaternion(_qf), ease(clamp01(1 - arm.lag.length() / arm.lagFrom)));
    }
    // by a point of what it holds: where the hand has to be for that point to be there depends on how the hand is
    // turned there, which is the arm's to say. So the hand is sent, what the point is off by is taken off, and again
    const part = wr > 0 && grip && thing && arm.on && !arm.set && !arm.stay ? arm.how?.by : undefined, point = part ? (typeof part === 'string' ? handlingOf(thing)?.spots?.[part] : part) : null;
    if (point) {
      // (from the grip point to that point of the thing, in the hand's own axes)
      const off = _pb.set(...point).sub(grip!.position).applyQuaternion(_qb.copy(grip!.quaternion).invert()).sub(at), goal = _ph.copy(to);
      to = arm.by.lengthSq() ? _pt.copy(arm.by) : _pt.copy(goal);
      for (let i = 0; i < 4; i++) {
        handTo(f, hand, to, W, as);
        to.lerp(_o.copy(off).applyQuaternion(wristBone.getWorldQuaternion(_qb)).negate().add(goal), 0.8);
      }
      arm.by.copy(to);
    } else arm.by.set(0, 0, 0);
    // (the side a solve has put the elbow on: what the next frame's goes on from. The solve's own word for it, not
    // read off the arm, which a shoulder at the end of its range leaves a little off it: a frame of no time is then
    // given the very side it comes to, and is the frame before)
    const sided = (was: Vector3): boolean => ((e) => !!e && (was.copy(e.side), true))(elbowOf(f, hand));
    const solve = (how: typeof as): void => {
      const gap = handTo(f, hand, to, W, how);
      wristBone.getWorldQuaternion(arm.did);
      // (one still on its way to where it was sent on to is not there yet)
      if (wr >= 1) arm.gap = gap + arm.lag.length();
      arm.sided = sided(arm.side);
    };
    solve(as);
    // (the thing it has is not kept as the scene has it, from this frame: this arm is the one that is seen now, and
    // goes on from where the one seen in the frame before had its elbow, which was the other solve's)
    const alone = (): void => {
      if (arm.keptSided && W > 0) solve({ ...as, near: arm.keptSide });
      arm.keptSided = false;
    };
    if (!kept || !grip) return alone();
    // ---- held as the scene has it ----
    // asked with the thing where the hand alone would have it, here and now; the hand goes where that puts the point
    // it has the thing by, and round to suit. A handle that turns in the fist takes what of the turn is about its own
    // length (no faster than a thing swings), the wrist the rest. Being put down, it comes to lie as it is put.
    const bone = f.getBone(`${side}Hand`), wants = this.as(hand, _wa), by = f.grips[hand].getWorldPosition(_pa), is = kept(thing!, wants, _wi, by);
    // (one that is as it is kept already, taken hanging, is kept so from now: there is nothing for it to come round to)
    if (arm.keeping < 1 && !arm.set && wants.turn.angleTo(is.turn) < 2 * DEG && wants.at.distanceToSquared(is.at) < 1e-4) arm.keeping = 1;
    // (being put down, or on its way to take something else, it is the reach's as far as that has the arm)
    const g = grip.grasp, kw = ease(arm.keeping) * (arm.set || this.coming(hand) ? 1 - wr : 1);
    if (g?.round && 'handle' in g && arm.keeping > 0 && !arm.set && !arm.grab && dt > 0 && f.gripOf(hand) === grip) {
      const y = _v.set(...(g.along ?? [0, 1, 0])).normalize(), q = _qr.copy(wants.turn).invert().multiply(is.turn);
      const turn = -2 * Math.atan2((q.x * y.x + q.y * y.y + q.z * y.z) * Math.sign(q.w || 1), Math.abs(q.w)), arc = g.arc !== undefined && g.arc < 180 ? g.arc * DEG : Infinity;
      const far = Math.max(-arc, Math.min(arc, grip.spin + turn)) - grip.spin, most = Math.max(5 * dt, DEG);
      if (Math.abs(far) > DEG / 2) f.regrip(hand, (grip = gripOn(f.rig, hand, thing, g, Math.round((grip.spin + Math.max(-most, Math.min(most, far))) / DEG) * DEG, grip.roll)));
    }
    if (kw <= 0) return alone();
    handOn(grip, is.at, is.turn, at, _pm, _qm);
    // (this solve goes on from where it had the elbow itself in the frame before; in its first, from where the reach's did)
    handTo(f, hand, _pm.lerp(by, 1 - kw), 1, { turn: bone.getWorldQuaternion(_qa).slerp(_qm, kw), near: arm.keptSided ? arm.keptSide : near, most: SWING * Math.max(dt, 0) });
    bone.getWorldQuaternion(arm.did);
    arm.keptSided = sided(arm.keptSide);
  }

  /** Which way something is from a place, level: a way given as radians about the vertical, or something there. */
  private toward(face: number | Sight, from: Vector3, out: Vector3): Vector3 {
    if (typeof face === 'number') return out.set(Math.sin(face), 0, Math.cos(face));
    // (one who acts is where it stands, not where its head has got to as it bends over)
    return (face instanceof Performer ? out.copy(face.at) : spot(face, out)).sub(from).setY(0).normalize();
  }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Of the way round to what it watches, how much a trunk that turns to it takes (`watch` with `trunk`), the most it takes (degrees: a back twists some 50), and how much of that is the waist's and not the chest's. */
const TRUNK_SHARE = 0.55, TRUNK_MOST = 42, WAIST_SHARE = 0.45;
/** How far off the upright a trunk is, degrees, where a look begins to turn about the body's own length, and where it does so wholly. */
const LIES: [number, number] = [35, 65];
const _lu = new Vector3(), _la = new Vector3(), _ll = new Vector3(), _lw = new Vector3();

/**
 * The turn of a hand in the scene, from the way its fingers run and the way the back of it faces (as near that as is
 * square to the fingers): what `reach` takes as `turn`. The hand bone's own axes: its fingers along its X, out from
 * the body; its back along its Y.
 */
export function handTurn(hand: Hand, fingers: Vector3, back: Vector3, out = new Quaternion()): Quaternion {
  const s = hand === 'L' ? 1 : -1, x = _tx.copy(fingers).normalize(), y = _ty.copy(back).addScaledVector(x, -back.dot(x)).normalize();
  return out.setFromRotationMatrix(_tm.makeBasis(_tz.copy(x).multiplyScalar(s), y, _tw.crossVectors(x, y).multiplyScalar(s)));
}
const _tx = new Vector3(), _ty = new Vector3(), _tz = new Vector3(), _tw = new Vector3(), _tm = new Matrix4();

/**
 * A thing that hangs from the hand that has it, its weight (`handled(thing, { weight })`) straight under the point the
 * hand has it by: a case by its handle, a bucket, a lantern. `take(hand, case, { keep: hanging })`.
 */
export const hanging: Keep = (thing, wants, out, by) => {
  const w = weightOf(handlingOf(thing), _kw).applyQuaternion(wants.turn).add(wants.at).sub(by);
  if (w.lengthSq() < 1e-10) return out.at.copy(wants.at), out.turn.copy(wants.turn), out;
  _kq.setFromUnitVectors(w.normalize(), _kd.set(0, -1, 0));
  out.turn.copy(wants.turn).premultiply(_kq);
  out.at.copy(wants.at).sub(by).applyQuaternion(_kq).add(by);
  return out;
};
const _kw = new Vector3(), _kd = new Vector3(), _kq = new Quaternion();
const _hd = new Vector3(), _he = new Vector3(), _hf = new Vector3(), _hs = new Vector3(), _hq = new Quaternion(), _hx = new Vector3(1, 0, 0), _hy = new Vector3(0, 1, 0);
/**
 * The furthest the trunk leans to what a hand is sent to, at the waist, radians: bowed to a thing down on a table or
 * the floor (about 46°), to one level with the shoulder (30°: leaning in), to one half an arm over the shoulder or
 * more (10°: nobody bows to reach up), leant back to one that is behind, and aside.
 */
const BOW = { down: 0.8, level: 0.52, up: 0.17, back: 0.12, aside: 0.3 };

/** Where something that can be looked at is, in the scene. */
function spot(on: Sight, out: Vector3): Vector3 {
  if (on instanceof Performer) return on.eyes(out);
  if (typeof on === 'function') return out.copy(on());
  if ((on as Object3D).isObject3D) return (on as Object3D).getWorldPosition(out);
  return out.copy(on as Vector3);
}
