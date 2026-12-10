import type { Object3D, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Solid } from './ragdoll';

/**
 * One touch between a body and something else, whichever of the two brought it about. A foot on a tread, a hand on a
 * rung, a crutch on the floor, a bar in the chest and another flexoid's shoulder are all this record with different
 * fields filled: what the body does to the world is a contact that `holds`, what the world does to the body is one
 * with a `blow`, and many are both (a hand pressed on a ledge that is moving).
 */
export interface Contact {
  /** The bone that touches. */
  bone: BoneName;
  /**
   * Which of it: the `heel` or the `ball` of a foot, the `grip` of a hand (the middle of the fist) or its `palm`,
   * the `tip` of what the bone carries or ends in (a cane, a crutch, a peg). Left out: the bone's own joint.
   */
  part?: 'heel' | 'ball' | 'grip' | 'palm' | 'tip';
  /** Where, in the scene, and which way the surface faces there. */
  at: Vector3;
  normal?: Vector3;
  /**
   * What the touch holds the bone to. `pin`: the point stays where it is and the bone may turn about it (a heel or a
   * ball on the ground, a fist round a rung). `fix`: no turning either (a foot flat on a tread). `slide`: free along
   * `along` (a hand running up a rail). Left out: nothing is held, it only pushes.
   */
  holds?: 'pin' | 'fix' | 'slide';
  along?: Vector3;
  /** How much of the hold is in force, 0..1: a hold is eased in and out. */
  weight?: number;
  /** What it does to the body: which way the thing was going, how fast (m/s) and how much of it there is (kg; Infinity for the world itself). */
  blow?: { dir: Vector3; speed: number; mass: number };
  /** What is touched, for whoever reads the record: a thing's name, another flexoid. */
  by?: unknown;
}

/** Steps up a slope: `origin` is the foot of the first riser at the middle of its width, `dir` the way up (level, unit length). */
export interface Stairs {
  kind: 'stairs';
  origin: Vector3;
  dir: Vector3;
  rise: number;
  run: number;
  count: number;
  width: number;
}
/** A ladder: `base` is the ground under the middle of its rungs, `facing` the way a climber looks (level, unit length), the first rung `first` above the base and one every `spacing` up to `top`. */
export interface Ladder {
  kind: 'ladder';
  base: Vector3;
  facing: Vector3;
  top: number;
  spacing: number;
  first: number;
  /** Between the rails, and how far above the top the rails go on (hands may hold them there). */
  width: number;
  over?: number;
}
/** The edge of something that can be got up onto: from `a` to `b` at the height of its top, `inward` the level way onto it, with `depth` of floor behind the edge. */
export interface Ledge {
  kind: 'ledge';
  a: Vector3;
  b: Vector3;
  inward: Vector3;
  depth: number;
}
/** A thing that can be picked up and carried: its box (width, height, depth), its mass in kilograms, where its middle is and how it is turned. */
export interface Carryable {
  kind: 'carry';
  size: Vector3;
  mass: number;
  at: Vector3;
  yaw: number;
  /** A handle on top (a pail, a case): it is carried in one hand by that, whatever its size. */
  handle?: boolean;
  /** Whose it is, for the game. */
  thing?: unknown;
}
export type Affordance = Stairs | Ladder | Ledge | Carryable;

/**
 * What a flexoid can ask of the world it is in. A game gives an object with these; the library keeps none of its own.
 * Lengths are metres in the scene.
 */
export interface Terrain {
  /** How high the ground is at a place. `from` is the height the asker is at: a floor more than a step above that is a wall, not ground. */
  ground(x: number, z: number, from?: number): number;
  /** How the ground itself is moving there (a belt, a turning floor), metres a second: what stands on it is carried along. */
  motion?(x: number, y: number, z: number, out: Vector3): Vector3;
  /** What can be climbed, got onto or picked up within `reach` of a point. */
  near?(at: Vector3, reach: number): Affordance[];
  /**
   * What nobody walks through, as it stands now: the same objects on every call, moved where what they are on has
   * moved (`solidWorld` gives this). Not what is on anything in `skip` (whoever asks, and what it carries).
   */
  solids?(skip?: readonly Object3D[]): Solid[];
  /**
   * The first thing a box meets on the straight way from where it is to `to` (its middle there), not turning: a
   * thing in a hand on its way. Null where nothing is in the way. What is in `skip`, or on it, does not count.
   */
  sweep?(box: Box, to: Vector3, skip: readonly Object3D[], out: Hit): Hit | null;
  /** How deep a box is in what it is in, and the shortest way out of it: null where it is clear. */
  overlap?(box: Box, skip: readonly Object3D[], out: Hit): Hit | null;
}

/** A box in the scene turned any way: its middle, its size and its turn. What a thing in a hand takes up. */
export interface Box {
  at: Vector3;
  size: Vector3;
  turn: Quaternion;
}
/** What a box ran into, or is in: how far along its way it got (0..1), how deep it is in, the way out, and what it met. */
export interface Hit {
  t: number;
  depth: number;
  normal: Vector3;
  by: unknown;
}

/** Level ground at 0 with nothing on it. */
export const FLAT: Terrain = { ground: () => 0 };

// ---- stairs ---------------------------------------------------------------------------------------

/** How far up a flight a point is, along it and across it (metres from the foot of the first riser and from the middle). */
export function alongStairs(s: Stairs, x: number, z: number): [along: number, across: number] {
  const dx = x - s.origin.x, dz = z - s.origin.z;
  return [dx * s.dir.x + dz * s.dir.z, dx * s.dir.z - dz * s.dir.x];
}
/** The height of the tread under a point, or -Infinity off the flight. Before the first riser it is the floor the flight stands on. */
export function stairsGround(s: Stairs, x: number, z: number): number {
  const [d, w] = alongStairs(s, x, z);
  if (Math.abs(w) > s.width / 2 || d < 0 || d > s.run * s.count) return -Infinity;
  return s.origin.y + s.rise * Math.min(s.count, Math.floor(d / s.run + 1e-6) + 1);
}
/** The line the body goes up: through the noses of the treads, so the hips rise steadily while the feet go up in steps. */
export function stairsSlope(s: Stairs, x: number, z: number): number {
  const [d] = alongStairs(s, x, z);
  return s.origin.y + s.rise * Math.min(Math.max(d / s.run + 0.5, 0), s.count);
}
/**
 * Where a foot that would come down at a point should come down instead, to be wholly on a tread: moved along the
 * flight so that `heel` behind the point and `toe` ahead of it are both on one tread (the nearest that will have it).
 * Off the flight the point is given back as it is.
 */
export function onTread(s: Stairs, x: number, z: number, heel: number, toe: number, out: { x: number; z: number }): { x: number; z: number } {
  const [d, w] = alongStairs(s, x, z);
  out.x = x;
  out.z = z;
  if (Math.abs(w) > s.width / 2 || d < -toe || d > s.run * s.count + heel) return out;
  // the tread the middle of the foot is over; the floor below the flight is tread -1, the landing above it the last
  const mid = d + (toe - heel) / 2, i = Math.floor(mid / s.run);
  const lo = i * s.run + heel, hi = (i + 1) * s.run - toe;
  let to = d;
  if (i < 0) to = Math.min(d, -toe);
  else if (i >= s.count) to = Math.max(d, s.run * s.count + heel);
  else to = lo > hi ? (lo + hi) / 2 : Math.min(Math.max(d, lo), hi);
  out.x += (to - d) * s.dir.x;
  out.z += (to - d) * s.dir.z;
  return out;
}

// ---- ladders --------------------------------------------------------------------------------------

/** The height of a ladder's rung, counted from 0 at the lowest, and the number of the rung nearest a height. */
export const rungHeight = (l: Ladder, i: number): number => l.base.y + l.first + i * l.spacing;
export const rungNear = (l: Ladder, y: number): number => Math.min(Math.max(Math.round((y - l.base.y - l.first) / l.spacing), 0), Math.floor((l.top - l.base.y - l.first) / l.spacing + 1e-6));
/** A point on a rung: `side` metres to the climber's left of its middle. */
export function onRung(l: Ladder, i: number, side: number, out: Vector3): Vector3 {
  return out.set(l.base.x + l.facing.z * side, rungHeight(l, i), l.base.z - l.facing.x * side);
}

// ---- ledges ---------------------------------------------------------------------------------------

/** How a ledge of a given height is got onto by a body of a given height. */
export type LedgeWay = 'step' | 'vault' | 'mantle' | 'hang';
/** A kerb is stepped onto, a table climbed with a hand and a knee, a wall as high as the chest pulled up onto, and anything up to a jump's reach caught and hung from first. Null: out of reach. */
export function ledgeWay(height: number, body: number): LedgeWay | null {
  const h = height / body;
  return h < 0.22 ? 'step' : h < 0.62 ? 'vault' : h < 0.98 ? 'mantle' : h < 1.52 ? 'hang' : null;
}

// ---- carrying -------------------------------------------------------------------------------------

/** How a thing is carried. */
export type CarryWay = 'hand' | 'arms' | 'hug';
/**
 * By its size and weight against the body's: a small light thing (or one with a handle) in one hand, a box in both
 * arms in front, a thing too wide or deep for that hugged against the chest. `load` is how hard it is on the one who
 * carries, 0..1: a tenth of the body's own weight is nothing, half of it all there is.
 */
export function carryWay(c: Pick<Carryable, 'size' | 'mass' | 'handle'>, body: number, bodyMass = 70 * (body / 1.75) ** 2): { way: CarryWay; load: number } {
  const load = Math.min(Math.max((c.mass / bodyMass - 0.08) / 0.42, 0), 1);
  const big = Math.max(c.size.x, c.size.z) / body, small = Math.max(c.size.x, c.size.y, c.size.z) / body;
  const way: CarryWay = c.handle || (small < 0.17 && c.mass / bodyMass < 0.1) ? 'hand' : big > 0.3 || c.size.y / body > 0.34 ? 'hug' : 'arms';
  return { way, load };
}

// ---- what comes the other way (seams: nothing here acts yet) -------------------------------------

/**
 * How well a body is keeping its feet, for the day blows are answered by more than a clip: each `Contact` with a
 * `blow` adds to `push`; a little is leaned into (`steady`), more takes a step to catch (`stepping`), more than a step
 * can catch puts it down (`falling`, then `limp` on the ground, a rag doll), and it gets up from however it lies (`rising`).
 */
export interface Balance {
  state: 'steady' | 'stepping' | 'falling' | 'limp' | 'rising';
  /** The speed the blows have given the weight and not yet been caught, metres a second, level. */
  push: Vector3;
  /** How far the weight is from over the feet, metres, level. */
  off: Vector3;
}
/** The room a body takes up among others: an upright capsule that goes where it is going. Two that would overlap are the pair to keep apart. */
export interface Room {
  at: Vector3;
  radius: number;
  height: number;
  /** Metres a second: with it, where the two will be nearest and how much of their paths overlaps, which is what tells a brush from a bump. */
  going: Vector3;
  mass: number;
}
