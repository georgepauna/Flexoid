import { Box3, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { BONE_INDEX, BoneName, PHALANGES } from './core/bones';
import { Rig } from './core/rig';
import { Pose, Solver } from './anim/pose';
import { fingerBones, fistOn, girthOf, gripFrame, Hand } from './hold';

/**
 * How a thing is handled, said by the thing: where a thumb and the fingers take it, where it is eaten or drunk from,
 * what it stands on and which way is up. A hand that takes it goes to those spots, opened as wide as they are apart;
 * it is carried the right way up, brought to the mouth by the part that is drunk from, and put down on its base.
 *
 *     const cup = handled(cupMesh, {
 *       // round its side: the thumb on the near side, the fingers on the far one, the palm to its right
 *       grasps: [{ thumb: [0, 0.085, -0.034], fingers: [0, 0.065, 0.034], palm: [-1, 0, 0], round: true }],
 *       mouth: [0, 0.15, -0.034],    // the rim, on the side of whoever holds it (a straw's end in the middle: [0, 0.19, 0])
 *       tip: 40,                     // tipped that far to be drunk from
 *       base: [0, 0, 0],             // it stands on its origin
 *       level: true,                 // and is carried upright
 *     });
 *
 * Points are in the thing's own space, in metres, the thing made as a character is: +Y up, +X to its left, and +Z
 * away from whoever holds it, so that its own -Z side is the one turned to the holder (and to the mouth). The spots
 * are given for a right hand; a left hand takes them mirrored across the thing's own X = 0 (most things are the same
 * on both sides; `hand` on a grasp says it is for one hand only, as given). A thing that says nothing is held as ever:
 * by its origin, as `hold.ts` has it.
 *
 * A hand takes a thing one of three ways, and the thumb comes round to face the fingers in each (`Pose.hand`):
 *
 * - **Round it** (a spot grasp): the fingers curl round the far side and the thumb stands on the near one, the palm
 *   some 6 cm behind the two. The spots are no further apart than a hand opens with its fingers still bent, 8 or
 *   9 cm; a wider thing is taken across a chord near its edge, or the palm would have to be inside it.
 * - **Laid on it** (a spot grasp that is `flat`): the four fingers lie across its top and the thumb is under it,
 *   the palm behind its edge: a burger, a book, a plate by its edge. `fingers` is where the first joint of the index
 *   finger lies, on top: the fingers run on from there away from the `palm` side, some 7 cm, the others beside it.
 *   `thumb` is a spot underneath, and what it says is how thick the thing is there: the thumb is where the hand has
 *   it under the fingers, a little back toward the palm (a thing up to 7 or 8 cm thick fits, a thin one with the
 *   thumb curled up under the fingers). What still lies on a table has nothing under it: it is taken, and put
 *   down, with the hand laid over it and the thumb beside it, and the thumb comes under once it is up (`Grip.lift`).
 * - **In the fist** (a handle grasp): the fingers round a haft and the thumb over them. A handle that is taken
 *   `either` way round is taken palm down or thumb inwards, not palm up from underneath.
 */
export type P3 = readonly [number, number, number];

/** One way a hand takes a thing. */
export type Grasp = SpotGrasp | HandleGrasp;
interface GraspBase {
  /** For this hand alone, the spots as given. */
  hand?: Hand;
  /** The same all round (a cup, a bottle, a ball, a stick): the hand comes at it from wherever the arm is. A spot grasp turns about the thing's `up` through its origin, a handle about its own length. */
  round?: boolean;
}
/** Between the thumb and the fingers: a cup by its side, a ball, or with `flat` a burger, a book, a plate by its edge. */
export interface SpotGrasp extends GraspBase {
  /** Where the pad of the thumb lies on it; with `flat`, a spot on the side of it the thumb is on (how thick the thing is, square to the fingers: the thumb itself is where the hand has it). */
  thumb: P3;
  /** Where the pads of the fingers lie: the middle finger's tip, the others beside it; with `flat`, the first joint of the index finger. */
  fingers: P3;
  /** The side the palm is on, as a direction from between the two spots: the palm faces the other way, at the thing (with `flat`, the fingers run across the thing away from it). Left out, the hand lies whichever way round the arm comes. */
  palm?: P3;
  /**
   * The fingers are laid across it along their length and the thumb is on the other side, the palm behind its edge:
   * a burger with the four fingers on top and the thumb underneath, a book, a plate by its edge. While it lies on a
   * table the hand lies over it, the thumb beside it (`Grip.lift`). Without it the fingers curl round the thing: a
   * cup, a ball, a bottle.
   */
  flat?: boolean;
}
/** A haft, a hilt, a handle the fist closes round. */
export interface HandleGrasp extends GraspBase {
  /** The middle of the fist on it. */
  handle: P3;
  /** The way it runs out of the fist past the thumb (default +Y). */
  along?: P3;
  /** The way the knuckles face (default +Z). */
  front?: P3;
  /** How thick it is, metres (default 0.03). */
  thick?: number;
  /** The fist may lie on it either way round, the thumb to one end or the other: the handle of a case or a bucket, a rail, a rung. */
  either?: boolean;
  /** With `round`: how far to either side of `front` the knuckles may face when it is taken, degrees (default 180: from all sides). A case's handle is taken from above it and from either side, not from inside the case. */
  arc?: number;
}

export interface Handling {
  /** The ways a hand takes it; the one that suits the arm is used. None: by its origin, in the fist. */
  grasps?: Grasp[];
  /** Where it is eaten or drunk from: the rim of a cup, the end of a straw, the edge of a burger. With a `round` grasp, as it is for the grasp as given: it turns with the hand. */
  mouth?: P3;
  /** Degrees it is tipped towards the mouth when it is there: a cup far, a burger hardly (default 0). */
  tip?: number;
  /** The point it stands on when it is put down (default: its origin). */
  base?: P3;
  /** The way that is up when it stands (default +Y). */
  up?: P3;
  /** Carried that way up, as far as a wrist turns: a cup, a bowl, a tray, a candle. */
  level?: boolean;
  /** Where its weight is (default: the middle of its `box`, or its origin): what hangs under a hand that lets it (`hanging`). */
  weight?: P3;
  /** Kilograms. */
  mass?: number;
  /** The room it takes up: its middle (default its origin) and its size. What it is kept clear of the world by while it is in a hand, where the world can say (`Terrain.overlap`, `sweep`). */
  box?: { at?: P3; size: P3 };
  /** Other ways it lies, by name (`put(hand, at, { lie: 'flat' })`): the point it lies on and the way that is up then, as `base` and `up` are for the way it stands. */
  lies?: Record<string, { base: P3; up: P3 }>;
  /** Points of it by name, for a hand or the eyes to go to (`spot(thing, 'clasp')`). */
  spots?: Record<string, P3>;
  /**
   * Where on it somebody sits (a chair, a couch, a bench, a ledge): the top of the seat under the middle of the hips,
   * and the way the sitter faces, degrees about its up from its own +Z (default 0). `tuck`: metres the sitter draws
   * it in after sitting down, the way the sitter faces (a chair that stands pulled out from a table), and pushes it
   * back by before getting up. `performer.sit(thing)` takes the nearest free one.
   */
  seats?: { at: P3; turn?: number; tuck?: number }[];
  /** It hangs from the hand that has it, its `weight` straight under the point it is held by, where the take says nothing else (`keep`): a bucket by its bail, a sack by its neck. */
  hangs?: boolean;
}

/** Says how a thing is handled, and gives the thing back. */
export function handled<T extends Object3D>(thing: T, how: Handling): T {
  thing.userData.handling = how;
  return thing;
}
/**
 * The kinds of thing a game hands about, each held its own way. What a kind needs to know of a thing is the room it
 * takes up (`KindBox`), as it stands or lies at rest with +Y up:
 *
 * - `key`: pinched by its bow, between the thumb and the fingers. The bow is the end of its longest side at the lower
 *   coordinate.
 * - `sheet`, `book`: the fingers laid across the top and the thumb underneath, by the edge turned to whoever has it
 *   (its -Z) or by the edge beside the hand; carried level. Its thinnest side is its thickness, whichever way it was made.
 * - `bar`: in the fist at its middle, either way round, from any side: a rod, a tool, a stick. Its longest side is its length.
 * - `cup`: round its side, the thumb towards whoever has it; drunk from its rim, carried level, stood on its foot. Up
 *   to 9 cm across where the hand has it.
 * - `bucket`: by the top of its bail, which crosses it along X, the knuckles down; it hangs.
 * - `sack`: by the top of its neck, the fist across it as on a bail and the top two centimetres inside the fist; it hangs.
 * - `box`: a small one. Between thumb and fingers across its narrower side where a hand opens that wide (8.5 cm), else
 *   with the fingers laid on its top and the thumb under its edge (up to 8 cm thick); carried level.
 */
export type HandledKind = 'key' | 'sheet' | 'book' | 'bar' | 'cup' | 'bucket' | 'sack' | 'box';
export const HANDLED_KINDS: readonly HandledKind[] = ['key', 'sheet', 'book', 'bar', 'cup', 'bucket', 'sack', 'box'];
/** The room a thing takes up in its own space, as it stands or lies at rest: its middle (default its origin) and its size across (X), up (Y) and deep (Z), metres. */
export interface KindBox {
  at?: P3;
  size: P3;
}

/** How a thing of a kind and a size is handled: what `handled` is told for it. */
export function handlingFor(kind: HandledKind, box: KindBox): Handling {
  const c = box.at ?? [0, 0, 0], s = box.size, lo = [0, 1, 2].map((i) => c[i] - s[i] / 2), hi = [0, 1, 2].map((i) => c[i] + s[i] / 2);
  // the sides by their length, and a point or a direction said along three of them in whatever order
  const by = [0, 1, 2].sort((a, b) => s[a] - s[b]), [thin, , long] = by;
  const at = (axes: number[], v: number[]): P3 => ((p) => (axes.forEach((a, i) => (p[a] = v[i])), p as unknown as P3))([c[0], c[1], c[2]]);
  const dir = (axis: number, sign = 1): P3 => ((d) => ((d[axis] = sign), d as unknown as P3))([0, 0, 0]);
  const whole = { box: { at: [c[0], c[1], c[2]] as P3, size: [s[0], s[1], s[2]] as P3 } };
  const stands = { base: [c[0], lo[1], c[2]] as P3, ...whole };
  switch (kind) {
    case 'key': {
      // the bow: an eighth of its length in from that end, a thumb on one face and the fingers on the other
      const bow = lo[long] + Math.min(0.012, s[long] * 0.2), t = Math.max(s[thin], 0.002) / 2;
      return { grasps: [{ thumb: at([long, thin], [bow, c[thin] - t]), fingers: at([long, thin], [bow, c[thin] + t]), palm: dir(long, -1) }], base: at([thin], [lo[thin]]), up: dir(thin), ...whole };
    }
    case 'sheet':
    case 'book': {
      // laid as it lies: `thin` is up for it; the two edges a hand comes to are the one turned to the holder and the one on the hand's side
      const [a, b] = thin === 1 ? [0, 2] : thin === 2 ? [0, 1] : [2, 1], top = hi[thin], under = lo[thin];
      const edge = (e: number, o: number): Grasp => ({ flat: true, palm: dir(e, -1), fingers: at([e, o, thin], [lo[e] + 0.013, c[o] + (e === a ? -1 : 1) * Math.min(0.025, s[o] * 0.2), top]), thumb: at([e, o, thin], [lo[e] + 0.035, c[o] + (e === a ? -1 : 1) * Math.min(0.025, s[o] * 0.2), under]) });
      return { grasps: [edge(b, a), edge(a, b)], base: at([thin], [under]), up: dir(thin), level: true, ...whole };
    }
    case 'bar':
      return { grasps: [{ handle: [c[0], c[1], c[2]], along: dir(long), front: dir(long === 2 ? 0 : 2), thick: Math.min(Math.max(s[by[1]], 0.012), 0.05), either: true, round: true }], base: at([1], [lo[1]]), ...whole };
    case 'cup': {
      const r = Math.min(s[0], s[2], 0.09) / 2;
      return { grasps: [{ thumb: [c[0], lo[1] + 0.57 * s[1], c[2] - r], fingers: [c[0], lo[1] + 0.43 * s[1], c[2] + r], palm: [-1, 0, 0], round: true }], mouth: [c[0], hi[1], c[2] - Math.min(s[0], s[2]) / 2], tip: 40, level: true, ...stands };
    }
    case 'bucket':
      return { grasps: [{ handle: [c[0], hi[1] - 0.008, c[2]], along: [1, 0, 0], front: [0, -1, 0], thick: 0.016, either: true, round: true, arc: 100 }], weight: [c[0], lo[1] + 0.4 * s[1], c[2]], hangs: true, ...stands };
    case 'sack':
      // a fist across the top of its neck, as on a bail: a thing that does not bend hangs straight from nothing else
      return { grasps: [{ handle: [c[0], hi[1] - Math.min(0.02, 0.05 * s[1]), c[2]], along: [1, 0, 0], front: [0, -1, 0], thick: 0.024, either: true, round: true, arc: 100 }], weight: [c[0], lo[1] + 0.35 * s[1], c[2]], hangs: true, ...stands };
    case 'box': {
      // across its narrower side where a hand opens that wide, the palm on the side of the hand; else laid on its top by the edge turned to the holder
      const narrow = s[2] <= s[0] ? 2 : 0;
      if (s[narrow] <= 0.085) return { grasps: [{ thumb: at([narrow, 1], [narrow === 2 ? lo[2] : hi[0], c[1] + 0.07 * s[1]]), fingers: at([narrow, 1], [narrow === 2 ? hi[2] : lo[0], c[1] - 0.07 * s[1]]), palm: narrow === 2 ? [-1, 0, 0] : [0, 0, -1], round: Math.abs(s[0] - s[2]) < 0.01 }], level: true, ...stands };
      const laid = (e: number, o: number): Grasp => ({ flat: true, palm: dir(e, -1), fingers: at([e, o, 1], [lo[e] + 0.013, c[o] + (e === 0 ? -1 : 1) * Math.min(0.025, s[o] * 0.2), hi[1]]), thumb: at([e, o, 1], [lo[e] + 0.035, c[o] + (e === 0 ? -1 : 1) * Math.min(0.025, s[o] * 0.2), Math.max(lo[1], hi[1] - 0.08)]) });
      return { grasps: [laid(2, 0), laid(0, 2)], level: true, ...stands };
    }
  }
}

const _km = new Matrix4(), _ki = new Matrix4(), _kp = new Vector3();
/** The room a thing's meshes take up, in the thing's own space. */
export function ownBox(thing: Object3D): KindBox {
  thing.updateWorldMatrix(true, true);
  _ki.copy(thing.matrixWorld).invert();
  const box = new Box3();
  thing.traverse((o) => {
    const g = (o as Mesh).geometry;
    if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    _km.multiplyMatrices(_ki, o.matrixWorld);
    for (let i = 0; i < 8; i++) box.expandByPoint(_kp.set(i & 1 ? g.boundingBox!.max.x : g.boundingBox!.min.x, i & 2 ? g.boundingBox!.max.y : g.boundingBox!.min.y, i & 4 ? g.boundingBox!.max.z : g.boundingBox!.min.z).applyMatrix4(_km));
  });
  if (box.isEmpty()) return { size: [0, 0, 0] };
  // (to a tenth of a millimetre: a mesh's corners are single floats)
  const fine = (v: Vector3) => v.toArray().map((x) => Math.round(x * 1e4) / 1e4) as unknown as P3;
  return { at: fine(box.getCenter(_kp)), size: fine(box.getSize(_kp)) };
}
/**
 * Says of a thing of the game's own that it is of a kind (`HandledKind`), and gives the thing back: handled as that
 * kind is, by its size. The size is measured on its meshes where no `box` is given (a thing with none, a physics
 * body's proxy, is told its box). `more` is laid over what the kind says: a cup's own `tip`, a `mass`, `spots`.
 */
export function handledAs<T extends Object3D>(thing: T, kind: HandledKind, box?: KindBox, more: Handling = {}): T {
  return handled(thing, { ...handlingFor(kind, box ?? ownBox(thing)), ...more });
}

/** What a thing has said of itself, if anything. */
export const handlingOf = (thing: Object3D | null | undefined): Handling | null => (thing?.userData.handling as Handling | undefined) ?? null;
/** A named point of a thing (its `spots`), wherever the thing is now: something to look at or reach for. */
export function spot(thing: Object3D, name: string): () => Vector3 {
  const p = handlingOf(thing)?.spots?.[name];
  if (!p) throw new Error(`This thing has no spot "${name}" (handled(thing, { spots }))`);
  const out = new Vector3();
  return () => (thing.updateWorldMatrix(true, false), thing.localToWorld(out.set(p[0], p[1], p[2])));
}
/** Where its weight is, in its own space. */
export function weightOf(how: Handling | null, out = new Vector3()): Vector3 {
  return out.set(...(how?.weight ?? how?.box?.at ?? [0, 0, 0]));
}

/** A hand on a thing: where the hand's own bone is and how it is turned, in the thing's own space, and the fingers. */
export interface Grip {
  grasp: Grasp | null;
  /** Radians the grasp was turned round a `round` thing, and rolled about the line from thumb to fingers. */
  spin: number;
  roll: number;
  /**
   * Of a hand laid on a thing (a `flat` grasp): how far the thumb has come under it. 0: the hand lies over the thing
   * with the thumb beside it, as it is taken from a table and put down on one; 1: the thing is in the hand, the palm
   * behind its edge and the thumb underneath. 1 for every other grasp.
   */
  lift: number;
  /** The hand bone, in the thing's space (metres; the thing is not scaled). */
  position: Vector3;
  quaternion: Quaternion;
  /** The finger rotations that have it, as `closedHand` gives them, and those of the hand opened for it, on its way there. */
  fingers: Record<string, number[]>;
  open: Record<string, number[]>;
}

const side = (hand: Hand) => (hand === 'L' ? 'Left' : 'Right');
const v3 = (p: P3 | undefined, d: P3, mirror = false) => new Vector3(...(p ?? d)).multiply(_m.set(mirror ? -1 : 1, 1, 1));
const _m = new Vector3(), _q = new Quaternion(), _b = new Matrix4();
const hd = (rig: Rig) => (rig.dims.handLen / 0.172) * rig.K;

export interface Pads {
  thumb: Vector3;
  fingers: Vector3;
  /** The way each pad faces: what it presses on lies that way from it. */
  thumbFaces: Vector3;
  fingersFace: Vector3;
  /** Of fingers laid on a thing (`lay`): the way they run along it, from under the index's first joint to the middle finger's tip. */
  lies?: Vector3;
  q: Record<string, number[]>;
}
/**
 * How a hand is shaped to have a thing: the fingers' curl, the thumb's own, how far it is brought round to oppose
 * them, how flat the fingers lie and how far the thumb stands out (`Pose.hand`). With `lay` the fingers lie on the
 * thing along their length, and their pad is the one under the first joint of the index finger, not a fingertip's.
 */
export interface HandShape {
  curl: number;
  /** The index finger's own curl, where it is not the others': 0 with the rest curled is a finger that points. */
  index?: number;
  thumb?: number;
  oppose?: number;
  flat?: number;
  span?: number;
  lay?: boolean;
}
const padsOf = new WeakMap<Rig, Map<string, Pads>>();
/**
 * Where the pads of the thumb and of the fingers (the middle finger's tip; under the index's first joint with `lay`)
 * are with the hand closed that far, from the hand's own bone and in its axes (the character's units), and the
 * finger rotations of that hand.
 */
export function handPads(rig: Rig, hand: Hand, shape: number | HandShape): Pads {
  const sh = typeof shape === 'number' ? { curl: shape } : shape, curl = sh.curl, thumb = sh.thumb ?? Math.min(1.1, curl + 0.2), oppose = sh.oppose ?? 0, flat = sh.flat ?? 0, span = sh.span ?? 0;
  const key = `${hand}${curl.toFixed(3)} ${thumb.toFixed(3)} ${oppose.toFixed(3)} ${flat.toFixed(3)} ${span.toFixed(3)}${sh.lay ? ' lay' : ''}${sh.index === undefined ? '' : ` i${sh.index.toFixed(3)}`}`, all = padsOf.get(rig) ?? new Map<string, Pads>();
  padsOf.set(rig, all);
  const had = all.get(key);
  if (had) return had;
  const frame = new Solver(rig, false).solve(new Pose().fingers(hand, curl, sh.index ?? null, thumb).hand(hand, oppose, flat, span));
  const faces = { Thumb: new Vector3(), Middle: new Vector3(), Index: new Vector3() };
  const tip = (finger: 'Thumb' | 'Middle' | 'Index', first = false) => {
    const at = new Vector3(), turn = new Quaternion();
    let from = rig.joints[`${side(hand)}Hand` as BoneName], step = new Vector3();
    for (const p of first ? PHALANGES.slice(0, 1) : PHALANGES) {
      const bone = `${side(hand)}${finger}${p}` as BoneName;
      step = new Vector3().subVectors(rig.joints[bone], from);
      at.add(step.clone().applyQuaternion(turn));
      turn.multiply(frame.q[BONE_INDEX[bone]]);
      from = rig.joints[bone];
    }
    // the last bone is about as long as the one before it; the pad is short of its end, on the skin of the side that closes
    const pad = finger === 'Thumb' ? new Vector3(0.3 * (hand === 'L' ? 1 : -1), -0.6, -0.74).normalize() : new Vector3(0, -1, 0);
    faces[finger].copy(pad).applyQuaternion(turn);
    // (the first joint's own pad is the middle of its bone)
    if (first) step.subVectors(rig.joints[`${side(hand)}${finger}Intermediate` as BoneName], from).multiplyScalar(0.55 / 0.7);
    return at.add(step.multiplyScalar(0.7).applyQuaternion(turn)).add(pad.multiplyScalar(rig.fingers[finger].radius).applyQuaternion(turn)).multiplyScalar(rig.K);
  };
  const pads: Pads = { thumb: tip('Thumb'), fingers: sh.lay ? tip('Index', true) : tip('Middle'), thumbFaces: faces.Thumb, fingersFace: sh.lay ? faces.Index : faces.Middle, q: Object.fromEntries(fingerBones(hand).map((b) => [b, frame.q[BONE_INDEX[b]].toArray().map((v) => +v.toFixed(5))])) };
  // (laid, the fingers touch the thing from the first joint to the tips: that line is the way they lie, the hand's own width left out of it)
  if (sh.lay) pads.lies = tip('Middle').sub(pads.fingers).setZ(0).normalize();
  all.set(key, pads);
  return pads;
}
/** The way the backs of laid fingers face, in the hand's axes: square to the way they lie, the thing under them the other way. */
const laidBack = (p: Pads) => new Vector3(0, 1, 0).addScaledVector(p.lies!, -p.lies!.y).normalize();
/** How thick a thing the laid hand has: from the thumb's pad to the fingers', square to the fingers. */
export const laidGap = (p: Pads): number => p.fingers.clone().sub(p.thumb).dot(laidBack(p));
/** The most a hand closes with something between thumb and fingers: past it the fingers go by the thumb. */
const SHUT = 0.66;
/**
 * The fingers laid on a thing: bent at the knuckles and all but straight beyond, so that the palm stands behind the
 * thing's edge and not on top of it (`curl`); over a thing that still lies, bent back there, the palm raised over
 * it as a hand comes at a table from above (`over`). The thumb, standing out from the palm, curls that much of its
 * span back to lie under the thing (`out`); come all the way in, it curls up under the fingers by `up` at the most.
 */
const LAY = { over: -0.2, curl: 0.29, flat: 0.85, out: 0.8, up: 0.9 };
const made = new WeakMap<Rig, Map<Grasp | null, Map<string, Grip>>>();
/**
 * The hand opened so that the pads of the thumb and of the fingers are that far apart (metres), the thumb brought
 * round to face the fingers. Curled round a thing, the fingers close on it and the thumb stands out the further the
 * wider it is. With `flat` it is the hand that is laid on a thing that thick and has it (`handLaid`).
 */
export function handOpen(rig: Rig, hand: Hand, width: number, flat = false): Pads {
  if (flat) return handLaid(rig, hand, width);
  // (to the half centimetre: the pads are soft)
  const want = Math.round(width * 200) / 200, w = want / (hd(rig) || 1);
  const span = Math.min(1, Math.max(0, (w - 0.03) / 0.05));
  const shape = (k: number): HandShape => ({ curl: k, thumb: 0.15, oppose: 1, span });
  const gap = (k: number) => ((p) => p.thumb.distanceTo(p.fingers))(handPads(rig, hand, shape(k)));
  let lo = 0, hi = SHUT;
  if (want >= gap(lo)) return handPads(rig, hand, shape(lo));
  if (want <= gap(hi)) return handPads(rig, hand, shape(hi));
  for (let i = 0; i < 8; i++) {
    const mid = Math.round(((lo + hi) / 2) * 200) / 200;
    if (gap(mid) > want) lo = mid;
    else hi = mid;
  }
  return handPads(rig, hand, shape(hi));
}
/**
 * The hand laid on a thing that thick (metres, from the thumb's pad to the fingers' square to the fingers:
 * `laidGap`). The fingers lie along its top and stay as they are: it is the thumb that comes up from underneath, from
 * standing out of the palm for a thick thing to lying along under the fingers, and curled up to them for a thin one.
 *
 * `lift` is how far the thumb has come under it. At 1 the thing is in the hand: the knuckles bent, the palm behind
 * its edge, the thumb under it facing the fingers. At 0 the hand lies over a thing that is still on a table, the
 * fingers along its top as they will be and the thumb down beside it; between the two, as the hand comes round the
 * edge with the fingers where they lie.
 */
export function handLaid(rig: Rig, hand: Hand, thick: number, lift = 1): Pads {
  const want = Math.round(thick * 200) / 200, u = Math.max(0, Math.min(1, lift));
  const shape = (k: number, u: number) => ({ curl: lerp(LAY.over, LAY.curl, u), flat: LAY.flat, lay: true, oppose: 1, span: Math.max(0, 1 - k), thumb: k < 1 ? (1 - k) * LAY.out * u : (k - 1) * LAY.up });
  const end = (u: number) => {
    // (beside a thing that lies, the thumb is short of what it lies on)
    const gap = (k: number) => laidGap(handPads(rig, hand, shape(k, u))) + (u ? 0 : Math.min(0.015 * hd(rig), want / 2));
    let lo = 0, hi = 2;
    if (want >= gap(lo)) return shape(lo, u);
    if (want <= gap(hi)) return shape(hi, u);
    for (let i = 0; i < 8; i++) {
      const mid = Math.round(((lo + hi) / 2) * 200) / 200;
      if (gap(mid) > want) lo = mid;
      else hi = mid;
    }
    return shape(hi, u);
  };
  if (u <= 0 || u >= 1) return handPads(rig, hand, end(u));
  // (on the way round, each joint is that far between where the two ends have it)
  const a = end(0), b = end(1);
  return handPads(rig, hand, { ...a, curl: lerp(a.curl, b.curl, u), span: lerp(a.span, b.span, u), thumb: lerp(a.thumb, b.thumb, u) });
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The grasps of a thing a hand may use. */
export function graspsFor(thing: Object3D, hand: Hand): Grasp[] {
  return (handlingOf(thing)?.grasps ?? []).filter((g) => !g.hand || g.hand === hand);
}

/**
 * A hand on a thing by one of its grasps: where the hand bone is, in the thing's space. `spin` turns the grasp round
 * a `round` thing; `roll` turns the hand about the line from thumb to fingers where the grasp names no palm side, and
 * a fist the other way round on a handle that is taken `either` way (any `roll` past a quarter turn).
 * With no grasp (a thing that says nothing) it is the fist on the thing's origin, as `hold` has always had it.
 */
export function gripOn(rig: Rig, hand: Hand, thing: Object3D | null, grasp: Grasp | null, spin = 0, roll = 0, lift = 1): Grip {
  // (a hand comes round the edge of a thing in twenty steps)
  lift = grasp && !('handle' in grasp) && grasp.flat ? Math.round(Math.max(0, Math.min(1, lift)) * 20) / 20 : 1;
  // (worked out once for a body: a grasp is tried from all sides every frame a hand is on its way)
  const of = made.get(rig) ?? new Map<Grasp | null, Map<string, Grip>>(), key = `${hand} ${spin.toFixed(4)} ${roll.toFixed(4)} ${lift}`;
  made.set(rig, of);
  if (!of.has(grasp)) of.set(grasp, new Map());
  const had = of.get(grasp)!.get(key);
  if (had) return had;
  const how = handlingOf(thing), s = hand === 'L' ? 1 : -1, g = gripFrame(rig, hand);
  const out: Grip = { grasp, spin, roll, lift, position: new Vector3(), quaternion: new Quaternion(), fingers: {}, open: {} };
  of.get(grasp)!.set(key, out);
  if (!grasp || 'handle' in grasp) {
    const at = v3(grasp?.handle, [0, 0, 0]), y = v3(grasp?.along, [0, 1, 0]).normalize(), z = v3(grasp?.front, [0, 0, 1]);
    z.addScaledVector(y, -z.dot(y)).normalize();
    if (grasp?.round) z.applyAxisAngle(y, spin);
    // (the other way round: the thumb to the other end, the knuckles where they were)
    if (grasp?.either && Math.cos(roll) < 0) y.negate();
    const frame = new Quaternion().setFromRotationMatrix(_b.makeBasis(new Vector3().crossVectors(y, z), y, z));
    // the grip point of the hand on the handle, its axes along the handle's
    out.quaternion.copy(frame).multiply(_q.copy(g.quaternion).invert());
    out.position.copy(at).sub(g.position.clone().applyQuaternion(out.quaternion));
    // the fist as far closed as the handle is thick, and a handle too thick for the hollow of it against the palm (`fistOn`)
    const fist = fistOn(rig, hand, girthOf(grasp?.thick ?? 0.03));
    out.position.sub(_m.fromArray(fist.at).applyQuaternion(frame));
    out.fingers = fist.fingers;
    out.open = handPads(rig, hand, { curl: fist.curl - 0.3, thumb: 0.1, oppose: 0.7, span: 0.4 }).q;
    return out;
  }
  const mirror = hand === 'L' && !grasp.hand, up = v3(how?.up, [0, 1, 0]).normalize();
  const T = v3(grasp.thumb, [0, 0, 0], mirror), F = v3(grasp.fingers, [0, 0, 0], mirror), palm = grasp.palm ? v3(grasp.palm, [0, 0, 0], mirror) : null;
  if (grasp.round) for (const p of [T, F, palm]) p?.applyAxisAngle(up, spin);
  const frameOf = (u: Vector3, v: Vector3) => {
    const a = u.clone().normalize(), b = v.clone().addScaledVector(a, -v.dot(a));
    // (no side to speak of: any one will do)
    if (b.lengthSq() < 1e-10) b.set(a.y, a.z, a.x).addScaledVector(a, -b.dot(a));
    b.normalize();
    return new Quaternion().setFromRotationMatrix(_b.makeBasis(a, b, new Vector3().crossVectors(a, b)));
  };
  const u = F.clone().sub(T);
  if (grasp.flat) {
    // laid on it: the fingers run across it away from the palm's side (with none named, a way turned by `roll`), and it
    // is as thick as the thumb's spot is from theirs square to that. The fingers lie on their spot along the thing,
    // whatever the hand: it is the thumb that is where this hand has it under them, and what the hand does not open
    // (or shut) of the way to its spot is shared between the two
    const a = palm ? palm.clone().negate().normalize() : new Vector3(u.y, u.z, u.x).cross(u).normalize().applyAxisAngle(u.clone().normalize(), roll);
    const n = u.clone().addScaledVector(a, -u.dot(a)), thick = n.length(), pads = handLaid(rig, hand, thick, lift);
    out.quaternion.copy(frameOf(a, n)).multiply(frameOf(pads.lies!, new Vector3(0, 1, 0)).invert());
    // (shared once the thumb is under it; laid over it, the fingers are on their spot and the thumb beside the thing)
    const short = (laidGap(handLaid(rig, hand, thick, 1)) - thick) * lift;
    out.position.copy(F).sub(pads.fingers.clone().applyQuaternion(out.quaternion)).addScaledVector(n.normalize(), short / 2);
    out.fingers = pads.q;
    out.open = handLaid(rig, hand, thick + 0.035 * hd(rig), lift).q;
    return out;
  }
  const pads = handOpen(rig, hand, T.distanceTo(F));
  // in the hand: from the thumb's pad to the fingers', and the way the back of the hand faces (what is held is before the palm)
  const mid = pads.thumb.clone().add(pads.fingers).multiplyScalar(0.5), inHand = frameOf(pads.fingers.clone().sub(pads.thumb), new Vector3(0, 1, 0));
  // on the thing: from spot to spot, and the palm's side (or, with none named, a side turned by `roll`)
  const onThing = frameOf(u, palm ?? new Vector3(u.y, u.z, u.x).cross(u));
  if (!palm) onThing.premultiply(_q.setFromAxisAngle(u.normalize(), roll));
  out.quaternion.copy(onThing).multiply(inHand.invert());
  out.position.copy(T).add(F).multiplyScalar(0.5).sub(mid.applyQuaternion(out.quaternion));
  out.fingers = pads.q;
  out.open = handOpen(rig, hand, T.distanceTo(F) + 0.035 * hd(rig)).q;
  return out;
}

/**
 * The grasp of a thing that suits an arm, and how it is turned: the hand lies along the way the arm comes from
 * (`from`: the shoulder, in the scene), thumb up or towards the middle of the body where there is a choice (`left`:
 * the body's own left, in the scene), and near. A hand comes at a thing from above or from its own side, palm down or
 * inwards; palm up from underneath is the last way it takes hold. Tries every grasp the hand may use, a `round` one
 * from all sides and one that goes `either` way both ways.
 *
 * With `as`, for the thing as it will be and not as it is: its origin `at` and its `turn` in the scene (where it is to
 * be put down), and with `as.grip` only as far as a hand that has it already can change its hold without letting go:
 * the same grasp, the fist the same way round, turned about a `round` one.
 *
 * `lift`: for a hand laid on a thing, how far the thumb is under it (`Grip.lift`): 0 to take a thing that lies.
 */
export function bestGrip(rig: Rig, hand: Hand, thing: Object3D, from: Vector3, left?: Vector3, as?: { at: Vector3; turn: Quaternion; grip?: Grip }, lift = as?.grip?.lift ?? 1): Grip {
  const grasps = as?.grip ? [as.grip.grasp!] : graspsFor(thing, hand), s = hand === 'L' ? 1 : -1;
  if (!grasps.length || !grasps[0]) return as?.grip ?? gripOn(rig, hand, thing, null);
  thing.updateWorldMatrix(true, false);
  const turn = as ? as.turn : thing.getWorldQuaternion(new Quaternion()), at = new Vector3(), arm = new Vector3(), axis = new Vector3();
  let best: Grip | null = null, most = -Infinity;
  for (const grasp of grasps) {
    const spins = grasp.round ? 16 : 1, rolls = as?.grip ? 1 : 'handle' in grasp ? (grasp.either ? 2 : 1) : grasp.palm ? 1 : 12;
    // (a handle that is not free all round: over the arc it is)
    const arc = 'handle' in grasp && grasp.round && grasp.arc !== undefined && grasp.arc < 180 ? (grasp.arc * Math.PI) / 180 : 0;
    for (let i = 0; i < spins; i++)
      for (let j = 0; j < rolls; j++) {
        const grip = gripOn(rig, hand, thing, grasp, arc ? (i / (spins - 1) - 0.5) * 2 * arc : (i / spins) * Math.PI * 2, as?.grip ? as.grip.roll : (j / rolls) * Math.PI * 2, lift);
        if (as) at.copy(grip.position).applyQuaternion(turn).add(as.at);
        else thing.localToWorld(at.copy(grip.position));
        const far = arm.copy(at).sub(from).length();
        arm.divideScalar(far || 1);
        _q.copy(turn).multiply(grip.quaternion);
        // the hand along the arm, the thumb's side up, and the wrist on the near side of the thing
        let score = axis.set(s, 0, 0).applyQuaternion(_q).dot(arm) + 0.25 * axis.set(0, 0, 1).applyQuaternion(_q).y - 0.6 * far;
        // (the thumb's side of a right hand to the body's left, of a left hand to its right)
        if (left) score -= 0.35 * s * axis.set(0, 0, 1).applyQuaternion(_q).dot(left);
        if (score > most) (most = score), (best = grip);
      }
  }
  return best!;
}

/** A point of a thing as a grip has it (its `mouth`, turned with a `round` grasp and mirrored for a left hand), in the thing's space. */
export function pointFor(thing: Object3D | null, grip: Grip | null, hand: Hand, p: P3): Vector3 {
  const g = grip?.grasp, out = v3(p, [0, 0, 0], !!g && !('handle' in g) && hand === 'L' && !g.hand);
  if (g?.round && !('handle' in g)) out.applyAxisAngle(v3(handlingOf(thing)?.up, [0, 1, 0]).normalize(), grip!.spin);
  return out;
}

const _u = new Vector3(), _a = new Vector3(), _x = new Vector3(), _h = new Vector3(), _f = new Quaternion();
/**
 * The turn of a thing in the scene that has its `up` along `up` and the side it is eaten or drunk from (its own -Z,
 * where it has no such point) towards `toward`: how a thing is carried level, the mouth's side to whoever carries it,
 * and how it is at the mouth. Both directions in the scene, `toward` made square to `up`.
 *
 * A thing with no side of its own (taken by a grasp that is the same all round, and drunk from, if at all, at its
 * middle: a cup with a straw, a ball) is turned for the hand instead: so that the hand on it lies along `along`.
 * With `any`, so is every thing taken by a grasp that is the same all round, whatever side it is eaten from: when it
 * is held out or put down, and not kept for oneself. `own`: the thing's own way up to use in place of its `up` (one of its `lies`).
 */
export function thingTurn(thing: Object3D | null, grip: Grip | null, hand: Hand, up: Vector3, toward: Vector3, out = new Quaternion(), along?: Vector3, any = false, own?: P3): Quaternion {
  const how = handlingOf(thing), u = v3(own ?? how?.up, [0, 1, 0]).normalize();
  // its own side that is turned there: where the mouth is from its middle, level
  let a = pointFor(thing, grip, hand, how?.mouth ?? [0, 0, -1]), sided = !!how?.mouth;
  a.addScaledVector(u, -a.dot(u));
  if (a.lengthSq() < 2.5e-5) (a = pointFor(thing, grip, hand, [0, 0, -1])).addScaledVector(u, -a.dot(u)), (sided = false);
  if (a.lengthSq() < 1e-8) a.set(u.y, u.z, u.x).addScaledVector(u, -a.dot(u));
  a.normalize();
  _f.setFromRotationMatrix(_b.makeBasis(_x.crossVectors(u, a), u, a)).invert();
  _u.copy(up).normalize();
  _a.copy(toward).addScaledVector(_u, -toward.dot(_u)).normalize();
  if (along && grip?.grasp?.round && (any || !sided)) {
    // the hand's own length on the thing, level: that goes along `along`, and the thing with it
    _h.set(hand === 'L' ? 1 : -1, 0, 0).applyQuaternion(grip.quaternion);
    _h.addScaledVector(u, -_h.dot(u));
    if (_h.lengthSq() > 0.09) _a.copy(along).addScaledVector(_u, -along.dot(_u)).normalize().applyAxisAngle(_u, -Math.atan2(_x.crossVectors(a, _h).dot(u), a.dot(_h)));
  }
  return out.setFromRotationMatrix(_b.makeBasis(_x.crossVectors(_u, _a), _u, _a)).multiply(_f);
}

/**
 * Where a hand is that has a thing by a grip, the thing being at `origin` with `turn` in the scene: the turn of the
 * hand's bone, and where its grip point is (`gripAt`: the grip point on the hand bone, `flexoid.grips[hand].position`).
 */
export function handOn(grip: Grip, origin: Vector3, turn: Quaternion, gripAt: Vector3, outAt: Vector3, outTurn: Quaternion): void {
  outTurn.copy(turn).multiply(grip.quaternion);
  outAt.copy(gripAt).applyQuaternion(outTurn).add(_x.copy(grip.position).applyQuaternion(turn)).add(origin);
}
