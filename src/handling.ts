import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { BONE_INDEX, BoneName, PHALANGES } from './core/bones';
import { Rig } from './core/rig';
import { Pose, Solver } from './anim/pose';
import { fingerBones, GRIP_CURL, gripFrame, Hand } from './hold';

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
 * A hand is a clamp along its own length: the thumb's pad is the nearer to the wrist, the fingers' pads lie beyond
 * it, and the palm is some 6 cm behind the two. So of two spots the thumb's is the one on the side the arm comes
 * from, and the two are no further apart than a hand opens with its fingers still bent, 8 or 9 cm. A thing wider
 * than that is taken across a chord near its edge (a burger: 4 cm in from its rim, where it is 8 cm across), or the
 * palm would have to be inside it. The thumb does not come round under the palm: a grasp with the fingers on top and
 * the thumb underneath has the hand standing on end.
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
/** Between the thumb and the fingers: a cup by its side, a burger by its rim, a book by its spine, a ball. */
export interface SpotGrasp extends GraspBase {
  /** Where the pad of the thumb lies on it. */
  thumb: P3;
  /** Where the pads of the fingers lie: the middle finger's, the others beside it. */
  fingers: P3;
  /** The side the palm is on, as a direction from between the two spots: the palm faces the other way, at the thing. Left out, the hand lies whichever way round the arm comes. */
  palm?: P3;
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
}

/** Says how a thing is handled, and gives the thing back. */
export function handled<T extends Object3D>(thing: T, how: Handling): T {
  thing.userData.handling = how;
  return thing;
}
/** What a thing has said of itself, if anything. */
export const handlingOf = (thing: Object3D | null | undefined): Handling | null => (thing?.userData.handling as Handling | undefined) ?? null;

/** A hand on a thing: where the hand's own bone is and how it is turned, in the thing's own space, and the fingers. */
export interface Grip {
  grasp: Grasp | null;
  /** Radians the grasp was turned round a `round` thing, and rolled about the line from thumb to fingers. */
  spin: number;
  roll: number;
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

interface Pads {
  thumb: Vector3;
  fingers: Vector3;
  q: Record<string, number[]>;
}
const padsOf = new WeakMap<Rig, Map<string, Pads>>();
/**
 * Where the pads of the thumb and of the middle finger are with the hand closed that far, from the hand's own bone and
 * in its axes (the character's units), and the finger rotations of that hand.
 */
export function handPads(rig: Rig, hand: Hand, curl: number): Pads {
  const key = `${hand}${curl.toFixed(3)}`, all = padsOf.get(rig) ?? new Map<string, Pads>();
  padsOf.set(rig, all);
  const had = all.get(key);
  if (had) return had;
  const frame = new Solver(rig, false).solve(new Pose().fingers(hand, curl, null, Math.min(1.1, curl + 0.2)));
  const tip = (finger: 'Thumb' | 'Middle') => {
    const at = new Vector3(), turn = new Quaternion();
    let from = rig.joints[`${side(hand)}Hand` as BoneName], step = new Vector3();
    for (const p of PHALANGES) {
      const bone = `${side(hand)}${finger}${p}` as BoneName;
      step = new Vector3().subVectors(rig.joints[bone], from);
      at.add(step.clone().applyQuaternion(turn));
      turn.multiply(frame.q[BONE_INDEX[bone]]);
      from = rig.joints[bone];
    }
    // the last bone is about as long as the one before it; the pad is short of its end, on the skin of the side that closes
    const pad = finger === 'Thumb' ? new Vector3(0.3 * (hand === 'L' ? 1 : -1), -0.6, -0.74).normalize() : new Vector3(0, -1, 0);
    return at.add(step.multiplyScalar(0.7).applyQuaternion(turn)).add(pad.multiplyScalar(rig.fingers[finger].radius).applyQuaternion(turn)).multiplyScalar(rig.K);
  };
  const pads = { thumb: tip('Thumb'), fingers: tip('Middle'), q: Object.fromEntries(fingerBones(hand).map((b) => [b, frame.q[BONE_INDEX[b]].toArray().map((v) => +v.toFixed(5))])) };
  all.set(key, pads);
  return pads;
}
/** The most a hand closes with something between thumb and fingers: past it the fingers go by the thumb. */
const SHUT = 0.66;
const made = new WeakMap<Rig, Map<Grasp | null, Map<string, Grip>>>();
/** The hand opened so that the thumb and the fingers are that far apart (metres). */
export function handOpen(rig: Rig, hand: Hand, width: number): Pads {
  const gap = (curl: number) => ((p) => p.thumb.distanceTo(p.fingers))(handPads(rig, hand, curl));
  let lo = 0, hi = SHUT;
  // (to the half centimetre: the pads are soft)
  const want = Math.round(width * 200) / 200;
  if (want >= gap(0)) return handPads(rig, hand, 0);
  if (want <= gap(SHUT)) return handPads(rig, hand, SHUT);
  for (let i = 0; i < 7; i++) {
    const mid = Math.round(((lo + hi) / 2) * 200) / 200;
    if (gap(mid) > want) lo = mid;
    else hi = mid;
  }
  return handPads(rig, hand, hi);
}

/** The grasps of a thing a hand may use. */
export function graspsFor(thing: Object3D, hand: Hand): Grasp[] {
  return (handlingOf(thing)?.grasps ?? []).filter((g) => !g.hand || g.hand === hand);
}

/**
 * A hand on a thing by one of its grasps: where the hand bone is, in the thing's space. `spin` turns the grasp round
 * a `round` thing; `roll` turns the hand about the line from thumb to fingers where the grasp names no palm side.
 * With no grasp (a thing that says nothing) it is the fist on the thing's origin, as `hold` has always had it.
 */
export function gripOn(rig: Rig, hand: Hand, thing: Object3D | null, grasp: Grasp | null, spin = 0, roll = 0): Grip {
  // (worked out once for a body: a grasp is tried from all sides every frame a hand is on its way)
  const of = made.get(rig) ?? new Map<Grasp | null, Map<string, Grip>>(), key = `${hand} ${spin.toFixed(4)} ${roll.toFixed(4)}`;
  made.set(rig, of);
  if (!of.has(grasp)) of.set(grasp, new Map());
  const had = of.get(grasp)!.get(key);
  if (had) return had;
  const how = handlingOf(thing), s = hand === 'L' ? 1 : -1, g = gripFrame(rig, hand);
  const out: Grip = { grasp, spin, roll, position: new Vector3(), quaternion: new Quaternion(), fingers: {}, open: {} };
  of.get(grasp)!.set(key, out);
  if (!grasp || 'handle' in grasp) {
    const at = v3(grasp?.handle, [0, 0, 0]), y = v3(grasp?.along, [0, 1, 0]).normalize(), z = v3(grasp?.front, [0, 0, 1]);
    z.addScaledVector(y, -z.dot(y)).normalize();
    if (grasp?.round) z.applyAxisAngle(y, spin);
    const frame = new Quaternion().setFromRotationMatrix(_b.makeBasis(new Vector3().crossVectors(y, z), y, z));
    // the grip point of the hand on the handle, its axes along the handle's
    out.quaternion.copy(frame).multiply(_q.copy(g.quaternion).invert());
    out.position.copy(at).sub(g.position.clone().applyQuaternion(out.quaternion));
    // a thicker handle is closed round less far
    const thick = grasp?.thick ?? 0.03, curl = Math.max(0.5, Math.min(GRIP_CURL, GRIP_CURL - (thick / (hd(rig) || 1) - 0.03) * 5.5));
    out.fingers = handPads(rig, hand, curl).q;
    out.open = handPads(rig, hand, curl - 0.4).q;
    return out;
  }
  const mirror = hand === 'L' && !grasp.hand, up = v3(how?.up, [0, 1, 0]).normalize();
  const T = v3(grasp.thumb, [0, 0, 0], mirror), F = v3(grasp.fingers, [0, 0, 0], mirror), palm = grasp.palm ? v3(grasp.palm, [0, 0, 0], mirror) : null;
  if (grasp.round) for (const p of [T, F, palm]) p?.applyAxisAngle(up, spin);
  const pads = handOpen(rig, hand, T.distanceTo(F));
  const frameOf = (u: Vector3, v: Vector3) => {
    const a = u.clone().normalize(), b = v.clone().addScaledVector(a, -v.dot(a));
    // (no side to speak of: any one will do)
    if (b.lengthSq() < 1e-10) b.set(a.y, a.z, a.x).addScaledVector(a, -b.dot(a));
    b.normalize();
    return new Quaternion().setFromRotationMatrix(_b.makeBasis(a, b, new Vector3().crossVectors(a, b)));
  };
  // in the hand: from the thumb's pad to the fingers', and the way the back of the hand faces (what is held is before the palm)
  const mid = pads.thumb.clone().add(pads.fingers).multiplyScalar(0.5), inHand = frameOf(pads.fingers.clone().sub(pads.thumb), new Vector3(0, 1, 0));
  // on the thing: from spot to spot, and the palm's side (or, with none named, a side turned by `roll`)
  const u = F.clone().sub(T);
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
 * (`from`: the shoulder, in the scene), thumb up where there is a choice, and near. Tries every grasp the hand may use,
 * a `round` one from all sides.
 */
export function bestGrip(rig: Rig, hand: Hand, thing: Object3D, from: Vector3): Grip {
  const grasps = graspsFor(thing, hand), s = hand === 'L' ? 1 : -1;
  if (!grasps.length) return gripOn(rig, hand, thing, null);
  thing.updateWorldMatrix(true, false);
  const turn = thing.getWorldQuaternion(new Quaternion()), at = new Vector3(), arm = new Vector3(), axis = new Vector3();
  let best: Grip | null = null, most = -Infinity;
  for (const grasp of grasps) {
    const spins = grasp.round ? 16 : 1, rolls = 'handle' in grasp || grasp.palm ? 1 : 12;
    for (let i = 0; i < spins; i++)
      for (let j = 0; j < rolls; j++) {
        const grip = gripOn(rig, hand, thing, grasp, (i / spins) * Math.PI * 2, (j / rolls) * Math.PI * 2);
        thing.localToWorld(at.copy(grip.position));
        const far = arm.copy(at).sub(from).length();
        arm.divideScalar(far || 1);
        _q.copy(turn).multiply(grip.quaternion);
        // the hand along the arm, the thumb's side up, and the wrist on the near side of the thing
        const score = axis.set(s, 0, 0).applyQuaternion(_q).dot(arm) + 0.25 * axis.set(0, 0, 1).applyQuaternion(_q).y - 0.6 * far;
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
 * is held out or put down, and not kept for oneself.
 */
export function thingTurn(thing: Object3D | null, grip: Grip | null, hand: Hand, up: Vector3, toward: Vector3, out = new Quaternion(), along?: Vector3, any = false): Quaternion {
  const how = handlingOf(thing), u = v3(how?.up, [0, 1, 0]).normalize();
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
