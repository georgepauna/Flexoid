import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { BoneName, HelperBone } from './core/bones';
import type { SlotId } from './parts/types';
import type { Hand } from './hold';

/**
 * Things kept on the body. Where a thing is while no hand has it is a carry
 * point: an empty node on a bone, named as below and written to the exported
 * file with the skeleton, as the grip points are. A point is there only where
 * the outfit gives one (a scabbard, a holster): `flexoid.carry` lists those a
 * character has, and a part's `keeps` those it brings.
 *
 * A carry point has the axes of the thing kept there, the same ones a grip
 * point gives it in the hand (hold.ts: +Y along the handle out past the thumb,
 * +Z the way the knuckles face, the origin where the hand takes it). So one
 * model serves both: parented to the carry point it sits as it is carried, a
 * sword hilt up in its scabbard, a pistol butt back in its holster; parented
 * to the grip point it is in the fist.
 */
export const CARRY_NAMES = {
  hipL: 'LeftHipCarry',
  hipR: 'RightHipCarry',
  beltFront: 'BeltFrontCarry',
  beltBack: 'BeltBackCarry',
  thighL: 'LeftThighCarry',
  thighR: 'RightThighCarry',
  chest: 'ChestCarry',
  backL: 'LeftBackCarry',
  backR: 'RightBackCarry',
  sideL: 'LeftSideCarry',
  sideR: 'RightSideCarry',
  pocketL: 'LeftPocketCarry',
  pocketR: 'RightPocketCarry',
  seatL: 'LeftSeatCarry',
  seatR: 'RightSeatCarry',
  breastL: 'LeftBreastCarry',
  breastR: 'RightBreastCarry',
  insideL: 'LeftInsideCarry',
  insideR: 'RightInsideCarry',
  pouchL: 'LeftPouchCarry',
  pouchR: 'RightPouchCarry',
  packL: 'LeftPackCarry',
  packR: 'RightPackCarry',
} as const;
/**
 * The places: on the belt at either hip, in front and in the small of the back; low on a thigh; on the chest; across
 * the back with the handle over either shoulder; slung at either side (a satchel). And the ones a hand goes into: a
 * trouser's front pocket and the pocket on its seat, a breast pocket, the pocket inside a coat, a pouch on the belt
 * and the side pocket of a pack, each on the side of the body it is named for.
 */
export type CarryId = keyof typeof CARRY_NAMES;
export const CARRY_IDS = Object.keys(CARRY_NAMES) as CarryId[];

/** What a carry point says of itself: on `flexoid.carry`, and in the node's extras in a file (`userData.carry` once three has loaded it). */
export interface CarryInfo {
  id: CarryId;
  /** The slot of the part that gives it. */
  slot: SlotId;
  /** What is kept there, in a word: 'sword', 'dagger', 'pistol', a 'canteen', 'flashlight', 'radio', 'keys' or 'wrench' on the belt, a 'datapad' in its sleeve, 'item' in a pocket. A clip that draws says which kinds it is for. */
  holds: string;
  /** The way out: which way and how far the thing travels before it is free, in its own axes and in metres. A blade leaves its scabbard hilt first, [0, -length, 0] (on the back only until its point is over the rim of the cup, from where it is lifted out of the tray); a pistol its holster butt first, [0, 0, -depth]. Zeros where it only has to be lifted off. */
  pull: [number, number, number];
  /** The part has a thing of its own to keep there (`flexoid.thing(id)` is that thing as an object); false where it is lost (a torn scabbard) or there never was one. */
  thing: boolean;
  /** That thing is drawn in its place as part of the costume. False once it is out as an object of its own, or the part is worn with `filled: false`. */
  filled: boolean;
  /** The place is a pocket, a pouch or a bag: what is put there is out of sight (`flexoid.stow` hides it, a game should too), and the point is where the hand has it, a hand's length inside the mouth. */
  inside?: true;
}

/** A carry point of a character: what it says, and the node itself, a child of its bone. */
export interface Carry extends CarryInfo {
  node: Object3D;
  bone: BoneName;
}

/** Cloth that lies over a place and is held out of the way of a hand that goes there: the helper bone it is on, and that bone's turn with the cloth all the way back (pitch, yaw and roll in degrees). */
export interface Aside {
  bone: HelperBone;
  to: [number, number, number];
}

/** A carry point as a part gives it while it is built: on a bone, at a place and a turn in the rest pose, in reference metres. */
export interface Kept {
  id: CarryId;
  bone: BoneName;
  at: Vector3;
  q: Quaternion;
  holds: string;
  pull: [number, number, number];
  thing: boolean;
  inside?: true;
}

/**
 * What a coat whose fronts can be swept back (tag `swept`, `SkirtOpts.sweep`) lays over a place, and how far that
 * side's front goes round the thigh to the back to be clear of a hand there: past the side for a holster on the
 * thigh, to the side for a trouser pocket and for what hangs at the hip (a scabbard that is laid level, a holster),
 * part of the way for the pocket on the seat, which the arm reaches under it.
 */
export function underTails(id: CarryId): Aside | undefined {
  const m = /^(pocket|thigh|seat|hip)([LR])$/.exec(id);
  if (!m) return undefined;
  const by = m[1] === 'thigh' ? 150 : m[1] === 'seat' ? 60 : 110;
  return { bone: m[2] === 'L' ? 'LeftSkirt' : 'RightSkirt', to: [0, m[2] === 'L' ? by : -by, 0] };
}

/** What a pocket holds, as a carry point says it (`CarryInfo.holds`): a thing small enough for one hand, a coin or a key between the fingers, a phone or a flask in the palm. */
export const ITEM = 'item';

/** What hangs on the belt in plain sight and is lifted off it (`CarryInfo.holds` of each): a hand takes these as it takes what is in a pocket. */
export const HUNG = ['canteen', 'flashlight', 'radio', 'keys', 'wrench', 'flask'];
/**
 * What stands in an open sleeve on the belt with its face out (`CarryInfo.holds`): a hand goes in behind it with its
 * back to the body, and has the thing lying on its palm face up when it turns it up before the body. It is worn on
 * the side of the hand that does not write, which holds it while the other does: a left-hander's on the right.
 */
export const SLEEVED = ['datapad'];
/**
 * A thing the hand of its own side takes, whichever hand the character is better with: what is in a pocket, what
 * hangs on the belt. Anything else is a weapon, drawn by the hand that fights with it wherever it hangs, and worn on
 * the other side by a left-hander.
 */
export const nearHand = (holds: string): boolean => holds === ITEM || HUNG.includes(holds) || SLEEVED.includes(holds);

/** A carry point of a worn part as plain numbers (reference metres): what a game build made on another thread sends with its mesh. */
export interface KeptData extends Omit<Kept, 'at' | 'q'> {
  slot: SlotId;
  filled: boolean;
  at: [number, number, number];
  q: [number, number, number, number];
}

/** What a clip that takes a thing from the body, or puts it back, is drawn for. */
export interface ClipCarry {
  /** The hand that takes it. */
  hand: Hand;
  /** The places it can take it from, the likeliest first: a character is given the first its outfit has. */
  points: CarryId[];
  /** The kinds of thing (`CarryInfo.holds`) it is for. */
  holds: string[];
  /** The other hand takes one as well, from the same place on its own side, at a mark of its own: a dagger from each hip. */
  both?: true;
}
/** The same of a baked clip (`clip.userData.carry`, the animation's extras in a file): the one place this body takes it from. */
export interface ClipCarried {
  hand: Hand;
  point: CarryId;
  holds: string;
  /** The outfit the clip was baked for gives that point. False: it goes where such a thing is usually carried. */
  given: boolean;
  /** And what the other hand takes, of a clip that is for both (`ClipCarry.both`). */
  other?: Omit<ClipCarried, 'other'>;
}
/** What a baked clip's hand takes or puts back at a mark of that hand's. */
export const carriedBy = (use: ClipCarried | undefined, bone: string): ClipCarried | undefined => (use?.other && bone.startsWith(use.other.hand === 'L' ? 'Left' : 'Right') ? use.other : use);

const swap = (s: string, a: string, b: string) => (s.startsWith(a) ? b + s.slice(a.length) : s.startsWith(b) ? a + s.slice(b.length) : s);
/** The same place on the other side of the body. */
export const mirrorCarry = (id: CarryId): CarryId => (/[LR]$/.test(id) ? id.slice(0, -1) + (id.endsWith('L') ? 'R' : 'L') : id) as CarryId;
export const mirrorBone = (bone: BoneName): BoneName => swap(bone, 'Left', 'Right') as BoneName;

/** A carry point's turn from the way two of the thing's axes point: its +Y, and as near as can be its +Z. */
export function carryTurn(y: Vector3, z: Vector3): Quaternion {
  const Y = y.clone().normalize();
  const Z = z.clone().addScaledVector(Y, -z.dot(Y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(Y, Z), Y, Z));
}

/** A carry point on the other side of the body: the thing itself is not mirrored, so its own left changes sides (but for what is made for one hand, `SLEEVED`, which is made for the other). */
export function mirrorKept(k: Kept): Kept {
  const flip = (v: Vector3) => {
    v.applyQuaternion(k.q);
    return v.setX(-v.x);
  };
  return { ...k, id: mirrorCarry(k.id), bone: mirrorBone(k.bone), at: k.at.clone().setX(-k.at.x), q: carryTurn(flip(new Vector3(0, 1, 0)), flip(new Vector3(0, 0, 1))) };
}

/** The same clip for the other hand. */
export const mirrorUse = (use: ClipCarry): ClipCarry => ({ ...use, hand: use.hand === 'L' ? 'R' : 'L', points: use.points.map(mirrorCarry) });

/** The carry points of a character loaded from an exported file, by place. */
export function carryPoints(root: Object3D): Partial<Record<CarryId, Carry>> {
  const out: Partial<Record<CarryId, Carry>> = {};
  root.traverse((node) => {
    const info = node.userData.carry as CarryInfo | undefined;
    if (info?.id && CARRY_NAMES[info.id] === node.name && node.parent) out[info.id] = { ...info, node, bone: node.parent.name as BoneName };
  });
  return out;
}
