import { AnimationAction, Euler, Object3D, Quaternion, Vector3 } from 'three';
import { CLIP_INFO, ClipName } from '../anim/clips';
import { reachEnd, reachTo } from '../anim/reach';
import type { Flexoid, PlayOptions } from '../Flexoid';
import type { Hand, HoldOptions } from '../hold';
import { Locomotion } from '../locomotion';
import { FLAT, Room, Terrain } from './contact';
import { leanTrunk, turnChest, turnHead } from './legs';
import { Planter } from './plant';
import type { Solid } from './ragdoll';
import { Met, Rooms, steer } from './room';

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
 *     ann.take('R', cup, { then: () => ann.flexoid.gesture('Drink', { part: 'R' }) });   // the hand goes to it, has it, and then
 *     ann.sit({ at: chairSeatTop, yaw: 0 });                                             // walks up to it, turns, sits down
 *
 * What to do when is the game's: a `Performer` says whether it is still at it (`busy`) and, to whoever asked with a
 * `then`, the moment it is done; a command that is overtaken by another never says so. `cast.update` keeps the
 * order a frame needs: everyone means to go somewhere, the legs give the speed for it, bodies are kept apart, the
 * clips and the faces move on, the feet are held to the ground, and last the look and the reach are laid over the clip.
 */

/** What a performer can be told to look at or reach for: a point, a thing (where it is in the scene), another performer (its eyes), or a point worked out each frame. */
export type Sight = Vector3 | Object3D | Performer | (() => Vector3);

export interface GoOptions {
  /** A gait, or metres a second. Default: Walk. */
  pace?: ClipName | number;
  /** Which way to face once there: radians about the vertical (0 along +z), or something to face. Left out: as it arrived. */
  face?: number | Sight | null;
  /** How much room it leaves others on the way, as `steer`: 1 passes clear, 0 has not looked. */
  care?: number;
  /** Straight there, not round what is solid. */
  straight?: boolean;
  /** Called once it is there and turned. */
  then?: () => void;
}
/** Somewhere to sit, in the scene: the top of the seat under the middle of the hips of whoever sits there, and the way that one faces. */
export interface Seat {
  at: Vector3;
  yaw: number;
}
export interface SitOptions {
  pace?: ClipName | number;
  care?: number;
  /** Seated at a stroke, for one the scene finds sitting. */
  now?: boolean;
  /** Called once it sits (or, of `rise`, stands). */
  then?: () => void;
}
export interface WatchOptions {
  /** How much of the turn the head takes of what it can, 0 to 1 (default 0.9): the eyes do the rest. 0 looks with the eyes alone. */
  head?: number;
  /** How much the chest helps where the neck is not enough, 0 to 1 (default 1). */
  chest?: number;
  /** The eyes stay on it even where the playing clip sends them somewhere of its own. */
  firm?: boolean;
}
export interface ReachOptions {
  /** Seconds to get there, and to let go again. Default 0.35. */
  ease?: number;
  /** As `reachTo`: the turn the hand is to have in the scene, the side the elbow is to be on, the wrist and not the grip to the point. */
  turn?: Quaternion;
  pole?: Vector3;
  wrist?: boolean;
  /** Called once the hand is there. */
  then?: () => void;
}
export interface HandOptions {
  /** Seconds for the hand to get there, and as long to come back. Default 0.5. */
  ease?: number;
  /** The eyes go with the hand for as long as it is on its way (default true): one looks at what one takes. */
  look?: boolean;
  /** Called once the thing has changed hands (or lies where it was put). */
  then?: () => void;
}
export interface PerformerOptions {
  /** What is moved about the scene: the flexoid's own `object`, or something it is inside. */
  root?: Object3D;
  /** How it stands when it has nothing else to do. Default Idle. */
  stance?: ClipName;
  /** Plays a clip, where something stands between this and the flexoid. Default: `flexoid.play`. */
  play?: (name: ClipName, opts: PlayOptions) => AnimationAction | null;
}

const TAU = Math.PI * 2, DEG = Math.PI / 180;
/** A turn on the spot smaller than this is a shuffle of the feet, with no clip of its own. */
const SHUFFLE = 14 * DEG;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const ease = (u: number) => u * u * (3 - 2 * u);
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3();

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
const within = (b: Foot, x: number, z: number, grow: number) => ((l) => Math.abs(l[0]) < b.hx + grow && Math.abs(l[1]) < b.hz + grow)(local(b, x, z));
/** Does the straight way from one point to another go through a box grown by `grow`? */
function crosses(b: Foot, x0: number, z0: number, x1: number, z1: number, grow: number): boolean {
  const [ax, az] = local(b, x0, z0), [bx, bz] = local(b, x1, z1);
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[ax, bx - ax, b.hx + grow], [az, bz - az, b.hz + grow]]) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) >= h) return false;
      continue;
    }
    const u = (-h - p) / d, v = (h - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return false;
  }
  return true;
}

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

/**
 * The way from one spot to another round what is solid, for a body that takes `room` metres to each side: the marks
 * to pass, the last of them the place itself. The shortest way by the corners of the solids, each grown by the room
 * the body takes. A place right up against a solid (at a table, in a doorway) is still gone to: what the start or the
 * end lies too near counts for no more than itself there. Where there is no way round, straight there.
 */
export function wayRound(from: Vector3, to: Vector3, solids: Solid[], room = 0.3, height = 1.75): Vector3[] {
  const boxes = footprints(solids, from.y, height);
  // how much each is grown: by the body's room, or by next to nothing where the body already is, or is to be, nearer than that
  const grow = boxes.map((b) => (within(b, from.x, from.z, room) || within(b, to.x, to.z, room) ? 0.02 : room));
  const live = boxes.map((b, i) => !within(b, from.x, from.z, grow[i]) && !within(b, to.x, to.z, grow[i]));
  const blocked = (x0: number, z0: number, x1: number, z1: number) => boxes.some((b, i) => live[i] && crosses(b, x0, z0, x1, z1, grow[i] - 0.004));
  if (!blocked(from.x, from.z, to.x, to.z)) return [to.clone()];
  // the corners to go by, a little clear of each
  const nodes: [number, number][] = [[from.x, from.z], [to.x, to.z]];
  boxes.forEach((b, i) => {
    if (!live[i]) return;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const lx = sx * (b.hx + grow[i] + 0.03), lz = sz * (b.hz + grow[i] + 0.03), x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c;
        if (!boxes.some((o, k) => k !== i && live[k] && within(o, x, z, grow[k]))) nodes.push([x, z]);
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
      if (done[i]) continue;
      const d = far[at] + Math.hypot(nodes[i][0] - nodes[at][0], nodes[i][1] - nodes[at][1]);
      if (d < far[i] && !blocked(nodes[at][0], nodes[at][1], nodes[i][0], nodes[i][1])) (far[i] = d), (by[i] = at);
    }
  }
  if (far[1] === Infinity) return [to.clone()];
  const way: Vector3[] = [];
  for (let i = 1; i > 0; i = by[i]) way.unshift(new Vector3(nodes[i][0], to.y, nodes[i][1]));
  way[way.length - 1].copy(to);
  return way;
}

// ---- the cast ------------------------------------------------------------------------------------------------------

/** Everyone who acts in one place, and the place: its ground and what stands in it. */
export class Cast {
  /** The ground: what feet are put on. */
  terrain: Terrain;
  /** What nobody walks through: boxes (a table, a wall, a counter) and posts, where they stand now. Change it as the set changes. */
  solids: Solid[];
  readonly rooms = new Rooms();
  readonly all: Performer[] = [];

  constructor(opts: { terrain?: Terrain; solids?: Solid[] } = {}) {
    this.terrain = opts.terrain ?? FLAT;
    this.solids = opts.solids ?? [];
  }

  add(flexoid: Flexoid, opts: PerformerOptions = {}): Performer {
    const p = new Performer(this, flexoid, opts);
    this.all.push(p);
    return p;
  }
  remove(p: Performer): void {
    const i = this.all.indexOf(p);
    if (i >= 0) this.all.splice(i, 1);
    this.rooms.remove(p.met);
  }

  /** Once a frame, in place of every flexoid's own `update`. */
  update(dt: number): void {
    for (const p of this.all) p.think(dt);
    this.rooms.update(dt);
    for (const p of this.all) p.settle(dt);
  }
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
  /** What the look is making of the head and the chest now, degrees: for whoever wants to see it. */
  readonly looks = { head: 0, down: 0, chest: 0 };
  private way: Vector3[] = [];
  private bound: { pace: ClipName | number; face: number | Sight | null; care: number } | null = null;
  private spin: { from: number; by: number; t: number; len: number; clip: boolean } | null = null;
  private then: (() => void) | null = null;
  private part: { action: AnimationAction; name: ClipName; hold: boolean } | null = null;
  private slide = new Vector3();
  private gaze: { on: Sight; head: number; chest: number; firm: boolean } | null = null;
  private arms: Record<Hand, { on: Sight | null; weight: number; ease: number; at: Vector3; how?: ReachOptions; then?: (() => void) | null }> = { L: { on: null, weight: 0, ease: 0.35, at: new Vector3() }, R: { on: null, weight: 0, ease: 0.35, at: new Vector3() } };
  /** Where it sits, while it does. */
  seat: Seat | null = null;
  private upright: ClipName = 'Idle';
  private shift: { from: Vector3; to: Vector3; t: number; len: number; then: (() => void) | null } | null = null;
  private after: (() => void) | null = null;
  /** The solids it is let into: those the place it was last sent to lies right up against. */
  private free: Solid[] = [];
  private glance: { on: Sight; hand: Hand } | null = null;
  private clip: (name: ClipName, opts: PlayOptions) => AnimationAction | null;
  private walked = 0;
  private lost = false;
  private eyed = false;
  private bent = false;

  /** Made by `Cast.add`. */
  constructor(readonly cast: Cast, readonly flexoid: Flexoid, opts: PerformerOptions = {}) {
    this.root = opts.root ?? flexoid.object;
    this.stance = opts.stance ?? 'Idle';
    this.clip = opts.play ?? ((name, o) => flexoid.play(name, o));
    this.feet = new Planter(flexoid, cast.terrain);
    // (the legs come to a stand in this one's own stance)
    this.legs = new Locomotion(flexoid, { play: (name, o) => this.clip(name === 'Idle' ? this.stance : name, o) });
    this.room = { at: this.root.position, radius: 0.28, height: 1.75, going: new Vector3(), mass: 70 };
    this.met = cast.rooms.add(this.room, this);
    this.met.planted = true;
    this.clip(this.stance, { fade: 0 });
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
    return this.state !== 'still' || !!this.shift || this.slide.lengthSq() > 1e-6;
  }
  /** Where its eyes are, in the scene. */
  eyes(out = new Vector3()): Vector3 {
    return this.flexoid.getBone('Head').localToWorld(out.copy(this.flexoid.expression.eyeAt));
  }

  /** Put somewhere at a stroke, facing a way. `y` for a floor that is not at 0, or for the top of what it sits or lies on. */
  place(x: number, z: number, yaw = this.yaw, y = this.cast.terrain.ground(x, z)): this {
    this.root.position.set(x, y, z);
    this.yaw = yaw;
    if (this.seat) (this.seat = null), (this.fixed = false), (this.stance = this.upright);
    this.free = [];
    this.halt();
    this.feet.reset();
    this.looks.head = this.looks.down = this.looks.chest = 0;
    return this;
  }

  /** How it stands (or sits, or lies) from now on when it has nothing else to do: a clip that loops. */
  stand(name: ClipName, fade = 0.35): this {
    this.stance = name;
    if (this.state === 'still' || this.state === 'acting') {
      this.part = null;
      this.state = 'still';
      this.clip(name, { fade });
    }
    return this;
  }

  /**
   * Play a clip out with the whole body, and go back to the stance when it is done; a clip that ends in another
   * (`CLIP_INFO[name].into`: a draw into its guard) goes on into that and stays in it until told something else. `hold` stays in the clip's last pose.
   * A clip that loops is a way of standing: see `stand`. Arms and a head over whatever the legs do are a gesture: `flexoid.gesture`.
   */
  play(name: ClipName, opts: PlayOptions & { hold?: boolean; then?: () => void } = {}): AnimationAction | null {
    if (opts.loop ?? CLIP_INFO[name].loop) return this.stand(name, opts.fade), null;
    this.halt(false);
    this.after = opts.then ?? null;
    const action = this.clip(name, opts);
    if (action) (this.part = { action, name, hold: !!opts.hold }), (this.state = 'acting');
    return action;
  }

  /**
   * Go to a place: round what is solid (`cast.solids`), bending its way round the others, slowing into the last steps,
   * and there to the hand's breadth; then turned to `face`. From a standstill it turns first if the way lies behind it.
   */
  goTo(x: number, z: number, opts: GoOptions = {}): this {
    const to = new Vector3(x, this.at.y, z), K = this.flexoid.rig.params.height / 1.75;
    this.halt(false);
    this.after = opts.then ?? null;
    this.free = this.against(to);
    this.way = opts.straight ? [to] : wayRound(this.at, to, this.cast.solids, 0.34 * K, this.room.height);
    this.bound = { pace: opts.pace ?? 'Walk', face: opts.face ?? null, care: opts.care ?? 1 };
    const first = this.way[0], off = wrap(Math.atan2(first.x - this.at.x, first.z - this.at.z) - this.yaw);
    const start = () => ((this.state = 'going'), (this.walked = 0), this.legs.reset());
    if (Math.abs(off) > 75 * DEG && this.at.distanceTo(first) > 0.25 * K) this.turnBy(off, start);
    else start();
    return this;
  }

  /** Turn on the spot, with the feet: to a way to face (radians), or to face something. */
  turnTo(face: number | Sight, then?: () => void): this {
    this.halt(false);
    this.after = then ?? null;
    this.turnBy(wrap(this.heading(face) - this.yaw), null);
    return this;
  }

  /**
   * Sit down on something: it walks to the front of the seat, turns its back to it and sits (`SitDown`, into `Sit`).
   * From then on it stays put (`fixed`) until `rise`. The seat is where the top of the thing is under the hips and the
   * way the sitter faces: the character is set to it seat to seat (`flexoid.contacts('Sit')`), so a chair of any height
   * takes any body, the feet hanging or sinking by the difference. The solid of the chair itself is no obstacle to
   * the one who sits on it.
   */
  sit(seat: Seat, opts: SitOptions = {}): this {
    const f = this.flexoid, c = f.contacts('Sit')!, s = Math.sin(seat.yaw), co = Math.cos(seat.yaw);
    const root = new Vector3(seat.at.x - (c.seat[0] * co + c.seat[2] * s), seat.at.y - c.seat[1], seat.at.z - (-c.seat[0] * s + c.seat[2] * co));
    const down = () => ((this.seat = seat), (this.fixed = true), this.stance !== 'Sit' && (this.upright = this.stance), (this.stance = 'Sit'));
    if (opts.now) {
      this.place(root.x, root.z, seat.yaw, root.y);
      down();
      this.clip('Sit', { fade: 0 });
      return this;
    }
    const step = this.seatStep();
    this.goTo(root.x + s * step, root.z + co * step, {
      pace: opts.pace,
      care: opts.care,
      face: seat.yaw,
      then: () => {
        // the clip begins standing that step ahead of where it sits: the root goes back under it as the clip comes in
        down();
        this.yaw = seat.yaw;
        const action = this.clip('SitDown', { fade: 0.2 });
        if (action) (this.part = { action, name: 'SitDown', hold: false }), (this.state = 'acting');
        this.shift = { from: this.at.clone(), to: root, t: 0, len: 0.2, then: null };
        this.after = opts.then ?? null;
      },
    });
    return this;
  }

  /** Get up from where it sits (`StandUp`), to stand before the seat as it stood before it sat down. */
  rise(opts: { then?: () => void } = {}): this {
    if (!this.seat) return this;
    this.halt(false);
    const action = this.clip('StandUp', { fade: 0.2 });
    if (action) (this.part = { action, name: 'StandUp', hold: true }), (this.state = 'acting');
    this.after = () => {
      // the clip ends standing a step ahead of the seat: the root comes forward under it as the stance comes in
      const step = this.seatStep(), to = new Vector3(this.at.x + Math.sin(this.yaw) * step, 0, this.at.z + Math.cos(this.yaw) * step);
      to.y = this.cast.terrain.ground(to.x, to.z);
      this.seat = null;
      this.stance = this.upright;
      this.free = this.against(to);
      this.clip(this.stance, { fade: 0.25 });
      this.shift = { from: this.at.clone(), to, t: 0, len: 0.25, then: () => ((this.fixed = false), this.feet.reset(), opts.then?.()) };
    };
    return this;
  }
  /** How far ahead of the spot it sits over a body stands to sit down, and stands once it is up: where `Sit` has its left heel. */
  private seatStep(): number {
    const f = this.flexoid;
    return f.contacts('Sit')!.feet.L.heel[2] - f.rig.joints.LeftFoot.z * f.rig.K;
  }
  /** The solids a spot lies right up against: nearer than a body stays clear of them. */
  private against(p: Vector3): Solid[] {
    const room = 0.19 * (this.flexoid.rig.params.height / 1.75);
    return this.cast.solids.filter((o) => footprints([o], p.y, this.room.height).some((b) => within(b, p.x, p.z, room)));
  }
  private finish(): void {
    const then = this.after;
    this.after = null;
    then?.();
  }

  /** Stop where it is and stand. */
  halt(stand = true): this {
    const was = this.state;
    this.way = [];
    this.bound = this.spin = this.then = this.part = this.after = this.shift = null;
    this.slide.set(0, 0, 0);
    this.state = 'still';
    this.legs.reset();
    if (stand && was !== 'still') this.clip(this.stance, { fade: 0.25 });
    return this;
  }

  /**
   * Look at something with the eyes, the head and the chest, each as far as it goes and the eyes first: until told
   * otherwise, wherever it or the thing goes. What is behind it is not looked at (turn to it with `turnTo`). `null` lets go.
   */
  watch(on: Sight | null, opts: WatchOptions = {}): this {
    this.gaze = on ? { on, head: opts.head ?? 0.9, chest: opts.chest ?? 1, firm: !!opts.firm } : null;
    return this;
  }

  /**
   * Take a hand to something and keep it there, over whatever the clip has made of the arm; `null` gives the arm back.
   * Where the thing is further off than the arm is long (on a table, low down), the trunk leans to it.
   */
  reach(hand: Hand, on: Sight | null, opts: ReachOptions = {}): this {
    const arm = this.arms[hand];
    arm.on = on;
    arm.ease = opts.ease ?? 0.35;
    arm.then = (on && opts.then) || null;
    if (on) arm.how = opts;
    // (at once: there, or gone, before the next frame)
    if (arm.ease <= 0) (arm.weight = on ? 1 : 0), on || reachEnd(this.flexoid, hand);
    if (this.glance?.hand === hand) this.glance = null;
    return this;
  }

  /**
   * Take a thing in a hand: the hand goes to it, closes on it (`flexoid.hold`) and comes back with it. The eyes go
   * with the hand. Stand within reach of it first: an arm and a bow of the trunk, about 0.9 m from the shoulder.
   */
  take(hand: Hand, thing: Object3D, opts: HandOptions & { hold?: HoldOptions } = {}): this {
    const ease = opts.ease ?? 0.5;
    this.reach(hand, thing, {
      ease,
      then: () => {
        this.flexoid.hold(thing, hand, opts.hold);
        this.reach(hand, null, { ease });
        opts.then?.();
      },
    });
    if (opts.look !== false) this.glance = { on: thing, hand };
    return this;
  }

  /**
   * Put down what a hand holds: the hand takes it to the place, lets go and comes back. The thing is left there, a
   * child of `onto` (default: whatever the performer itself stands in), with the `turn` given in that one's frame, or
   * turned as it was in the hand.
   */
  put(hand: Hand, at: Sight, opts: HandOptions & { onto?: Object3D; turn?: Euler | Quaternion } = {}): this {
    const ease = opts.ease ?? 0.5;
    this.reach(hand, at, {
      ease,
      then: () => {
        const held = this.flexoid.grips[hand].children[0], turn = held?.getWorldQuaternion(new Quaternion()), thing = this.flexoid.release(hand), onto = opts.onto ?? this.root.parent;
        if (thing && onto) {
          onto.updateWorldMatrix(true, false);
          onto.add(thing);
          thing.position.copy(onto.worldToLocal(spot(at, new Vector3())));
          if (opts.turn instanceof Euler) thing.rotation.copy(opts.turn);
          else thing.quaternion.copy(opts.turn ?? onto.getWorldQuaternion(new Quaternion()).invert().multiply(turn!));
        }
        this.reach(hand, null, { ease });
        opts.then?.();
      },
    });
    if (opts.look !== false) this.glance = { on: at, hand };
    return this;
  }

  /**
   * Hand what is in a hand to someone else: both reach to where their hands meet, the thing changes hands, and both
   * come back. The other takes it with `opts.hand`, or the empty hand that is nearer. The two stand within reach of
   * each other first: about 1.2 m between them.
   */
  give(hand: Hand, to: Performer, opts: HandOptions & { hand?: Hand } = {}): this {
    const ease = opts.ease ?? 0.5, side = (h: Hand) => (h === 'L' ? 'LeftUpperArm' : 'RightUpperArm') as 'LeftUpperArm' | 'RightUpperArm';
    const mine = () => this.flexoid.getBone(side(hand)).getWorldPosition(new Vector3());
    const empty = (['L', 'R'] as const).filter((h) => !to.flexoid.grips[h].children.length);
    const from = mine(), far = (h: Hand) => to.flexoid.getBone(side(h)).getWorldPosition(new Vector3()).distanceTo(from);
    const other = opts.hand ?? (empty.length ? empty : (['L', 'R'] as const)).reduce((a, b) => (far(b) < far(a) ? b : a));
    const a = new Vector3(), b = new Vector3();
    // between the two shoulders, a hand's length under the lower of them
    const meet = () => {
      this.flexoid.getBone(side(hand)).getWorldPosition(a);
      to.flexoid.getBone(side(other)).getWorldPosition(b);
      return a.set((a.x + b.x) / 2, Math.min(a.y, b.y) - 0.16 + Math.abs(a.y - b.y) * 0.35, (a.z + b.z) / 2);
    };
    let there = 0;
    const met = () => {
      if (++there < 2) return;
      const thing = this.flexoid.release(hand);
      if (thing) to.flexoid.hold(thing, other);
      this.reach(hand, null, { ease });
      to.reach(other, null, { ease });
      opts.then?.();
    };
    this.reach(hand, meet, { ease, then: met });
    to.reach(other, meet, { ease, then: met });
    if (opts.look !== false) (this.glance = { on: meet, hand }), (to.glance = { on: meet, hand: other });
    return this;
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
    if (stepped) this.clip(this.stance, { fade: 0.25 });
    this.finish();
  }

  /** @internal first in the frame: where it means to go, and the step towards it. */
  think(dt: number): void {
    const K = this.flexoid.rig.params.height / 1.75, room = this.room, met = this.met, at = this.at;
    room.radius = 0.28 * K;
    room.height = this.flexoid.rig.params.height;
    room.mass = 70 * K ** 3;
    room.going.set(0, 0, 0);
    met.yaw = this.yaw;
    met.planted = this.state !== 'going';
    met.away = this.fixed;
    if (dt <= 0) return;
    this.act(dt);
    // (after the rest: a shift begun this frame goes with the fade of the clip that began with it)
    if (this.shift) {
      const s = this.shift;
      s.t += dt;
      at.lerpVectors(s.from, s.to, Math.min(1, s.t / s.len));
      if (s.t >= s.len) (this.shift = null), s.then?.();
    }
  }
  private act(dt: number): void {
    const K = this.flexoid.rig.params.height / 1.75, room = this.room, met = this.met, at = this.at;
    if (this.state === 'turning' && this.spin) {
      const s = this.spin;
      s.t += dt;
      this.yaw = s.from + s.by * Math.min(1, s.t / s.len);
      if (s.t >= s.len) this.turned();
    } else if (this.state === 'going' && this.bound) {
      const way = this.way;
      // a mark on the way is passed near it, the last one is gone to
      while (way.length > 1 && Math.hypot(way[0].x - at.x, way[0].z - at.z) < 0.3 * K) way.shift();
      const d = _a.set(way[0].x - at.x, 0, way[0].z - at.z), near = d.length();
      let left = near;
      for (let i = 1; i < way.length; i++) left += way[i].distanceTo(way[i - 1]);
      const ahead = d.x * Math.sin(this.yaw) + d.z * Math.cos(this.yaw);
      // there: the last of it is taken up as it comes to a stand (and a place it has walked past by a little is not circled)
      if (way.length === 1 && (near < 0.1 * K || (near < 0.45 * K && ahead < 0.02 && this.walked > 0.3))) return void this.arrive();
      const b = this.bound, pace = typeof b.pace === 'number' ? b.pace : this.legs.speedOf(b.pace);
      const slow = 0.5 * this.legs.speedOf(this.legs.gaits[0]);
      const others = this.cast.all.filter((p) => p !== this && !p.fixed).map((p) => p.room);
      const want = steer(room, others, d.multiplyScalar(Math.min(pace, Math.max(slow, left * 2.2)) / Math.max(near, 1e-6)), b.care, 1.6, _b);
      let asked = want.length();
      if (asked > 0.05) {
        const off = wrap(Math.atan2(want.x, want.z) - this.yaw);
        this.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, off)) + met.pivot;
        // a turn still to be made holds the step back: it does not set off sideways
        asked *= Math.max(0.3, Math.cos(off));
      }
      const speed = this.legs.update(dt, asked * met.slow), go = Math.max(speed, Math.min(asked, 0.3 * K));
      room.going.set(Math.sin(this.yaw) * go, 0, Math.cos(this.yaw) * go);
      at.x += Math.sin(this.yaw) * speed * dt;
      at.z += Math.cos(this.yaw) * speed * dt;
      this.walked += speed * dt;
    } else if (this.state === 'acting' && this.part) {
      const p = this.part, a = p.action;
      if (a.paused || a.time >= a.getClip().duration - 1e-3) {
        const into = CLIP_INFO[p.name].into as ClipName | undefined;
        this.part = null;
        this.state = 'still';
        if (into && CLIP_INFO[into]) this.clip(into, { fade: 0.1 });
        else if (!p.hold && !CLIP_INFO[p.name].holds) this.clip(this.stance, { fade: 0.3 });
        this.finish();
      }
    }
  }

  private arrive(): void {
    const to = this.way[0], face = this.bound!.face;
    this.slide.set(to.x - this.at.x, 0, to.z - this.at.z);
    this.way = [];
    this.bound = null;
    this.state = 'still';
    this.legs.reset();
    const by = face === null ? 0 : wrap(this.heading(face) - this.yaw);
    // (a turn round has its own clip, and the stance comes after it; a shuffle is done standing)
    if (Math.abs(by) < SHUFFLE) this.clip(this.stance, { fade: 0.3 });
    if (face !== null) this.turnBy(by, null);
    else this.finish();
  }

  /** @internal last in the frame, when everyone has moved: kept apart, the clip and the face, the feet, the look and the reach. */
  settle(dt: number): void {
    const f = this.flexoid, at = this.at, met = this.met, K = f.rig.params.height / 1.75;
    if (!this.fixed && dt > 0) {
      at.x += met.push.x;
      at.z += met.push.z;
      // the last hand's breadth to the place, as it comes to a stand
      if (this.slide.lengthSq() > 0) {
        const k = 1 - Math.exp(-dt / 0.12);
        at.addScaledVector(this.slide, k);
        this.slide.multiplyScalar(1 - k);
        if (this.slide.lengthSq() < 1e-6) this.slide.set(0, 0, 0);
      }
      keepOut(at, this.free.length ? this.cast.solids.filter((o) => !this.free.includes(o)) : this.cast.solids, 0.17 * K, this.room.height);
      at.y = this.cast.terrain.ground(at.x, at.z, at.y);
    }
    // ---- the look: the eyes go there; the head takes most of the turn, the chest what the neck has not got ----
    // (a hand on its way to a thing has the eyes, whatever else is watched)
    const g = this.glance ? { on: this.glance.on, head: 0.7, chest: 0.4, firm: false } : this.gaze, l = this.looks;
    let head = 0, down = 0, chest = 0, seen: Vector3 | null = null;
    if (g) {
      this.root.updateWorldMatrix(true, false);
      seen = spot(g.on, _c);
      const from = this.eyes(_d), dx = seen.x - from.x, dz = seen.z - from.z;
      const to = wrap(Math.atan2(dx, dz) - this.yaw) / DEG, dip = Math.atan2(from.y - seen.y, Math.hypot(dx, dz)) / DEG;
      // (not at what is behind it; and once it has let go, not again until that is well round to the side)
      if (Math.abs(to) < (this.lost ? 110 : 128)) {
        this.lost = false;
        chest = Math.sign(to) * Math.min(28, Math.max(0, Math.abs(to) - 38) * 0.5) * g.chest;
        head = Math.max(-66, Math.min(66, to - chest)) * g.head;
        down = Math.max(-32, Math.min(38, dip)) * g.head * 0.85;
      } else this.lost = true;
    }
    // (the eyes are this one's to send only while it watches something)
    if (g || this.eyed) f.expression.lookAt(seen, g?.firm);
    this.eyed = !!g;
    f.update(dt);
    this.feet.terrain = this.cast.terrain;
    this.feet.on = !this.fixed;
    this.feet.update(dt);
    this.root.updateWorldMatrix(true, false);
    // (a frame of no time, as while a game is paused, moves nothing on)
    const k = dt > 0 ? 1 - Math.exp(-dt / 0.16) : 0, kc = dt > 0 ? 1 - Math.exp(-dt / 0.28) : 0;
    l.head += (head - l.head) * k;
    l.down += (down - l.down) * k;
    l.chest += (chest - l.chest) * kc;
    const small = (v: number) => (Math.abs(v) < 0.05 ? 0 : v);
    // ---- the reach: what the arm has not the length for, the trunk leans to ----
    let back = 0, aside = 0;
    const there: (() => void)[] = [];
    const reaching = (['L', 'R'] as const).filter((hand) => {
      const arm = this.arms[hand];
      if (!arm.on && arm.weight <= 0) return false;
      if (arm.on) spot(arm.on, arm.at);
      const step = dt > 0 ? dt / Math.max(arm.ease, 1e-3) : 0;
      arm.weight = Math.max(0, Math.min(1, arm.weight + (arm.on ? step : -step)));
      if (arm.on && arm.weight >= 1 && arm.then) there.push(arm.then), (arm.then = null);
      if (arm.weight <= 0) reachEnd(f, hand);
      return arm.weight > 0;
    });
    if (reaching.length || this.bent) {
      // (measured on the trunk as the clip has it)
      leanTrunk(f, this.root, 0, 0);
      f.getBone('Spine').updateWorldMatrix(true, true);
      for (const hand of reaching) {
        const arm = this.arms[hand], side = hand === 'L' ? 'Left' : 'Right';
        const s = f.getBone(`${side}UpperArm`).getWorldPosition(_a), e = f.getBone(`${side}LowerArm`).getWorldPosition(_b), w = f.getBone(`${side}Hand`).getWorldPosition(_c);
        const long = s.distanceTo(e) + e.distanceTo(w) + w.distanceTo(f.grips[hand].getWorldPosition(_d));
        const to = _d.copy(arm.at).sub(s), short = to.length() - 0.9 * long;
        if (short <= 0) continue;
        // the shoulder goes about the waist it leans from: so far over, and no further than a body bows
        const rise = Math.max(0.2 * K, s.y - f.getBone('Spine').getWorldPosition(_e).y);
        const lean = (Math.min(0.62, short / rise) / DEG) * ease(arm.weight), level = Math.hypot(to.x, to.z) || 1;
        const fwd = (to.x * Math.sin(this.yaw) + to.z * Math.cos(this.yaw)) / level, left = (to.x * Math.cos(this.yaw) - to.z * Math.sin(this.yaw)) / level;
        if (Math.abs(lean * fwd) > Math.abs(back)) back = -lean * fwd;
        if (Math.abs(lean * left) > Math.abs(aside)) aside = lean * left * 0.7;
      }
      this.bent = Math.abs(back) + Math.abs(aside) > 0.05;
      leanTrunk(f, this.root, small(back), small(aside));
    }
    turnChest(f, this.root, small(met.turn + l.chest), small(met.lean));
    // (a trunk that bows to a thing has already taken the head that far down: the look is at the thing, not at the floor under it)
    turnHead(f, this.root, small(l.head), small(l.down + back * Math.cos(l.head * DEG)));
    // (eased in and out: slow off the mark and slow onto it)
    for (const hand of reaching) reachTo(f, hand, this.arms[hand].at, ease(this.arms[hand].weight), this.arms[hand].how);
    // (told last, when the frame is whole: what they ask for begins with the next one)
    for (const then of there) then();
  }
}

/** Where something that can be looked at is, in the scene. */
function spot(on: Sight, out: Vector3): Vector3 {
  if (on instanceof Performer) return on.eyes(out);
  if (typeof on === 'function') return out.copy(on());
  if ((on as Object3D).isObject3D) return (on as Object3D).getWorldPosition(out);
  return out.copy(on as Vector3);
}
