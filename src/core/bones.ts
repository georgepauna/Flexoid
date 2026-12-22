/**
 * The Flexoid skeleton. Names follow Unity's Humanoid convention so the rig
 * auto-maps in Unity and retargets cleanly in Blender / Godot / Unreal.
 * Every bone has an identity rest rotation (T-pose, +Y up, facing +Z).
 */
export const BONE_DEFS = [
  ['Root', null],
  ['Hips', 'Root'],
  ['Spine', 'Hips'],
  ['Chest', 'Spine'],
  ['Neck', 'Chest'],
  ['Head', 'Neck'],
  ['LeftShoulder', 'Chest'],
  ['LeftUpperArm', 'LeftShoulder'],
  ['LeftLowerArm', 'LeftUpperArm'],
  ['LeftHand', 'LeftLowerArm'],
  ['RightShoulder', 'Chest'],
  ['RightUpperArm', 'RightShoulder'],
  ['RightLowerArm', 'RightUpperArm'],
  ['RightHand', 'RightLowerArm'],
  ['LeftUpperLeg', 'Hips'],
  ['LeftLowerLeg', 'LeftUpperLeg'],
  ['LeftFoot', 'LeftLowerLeg'],
  ['LeftToes', 'LeftFoot'],
  ['RightUpperLeg', 'Hips'],
  ['RightLowerLeg', 'RightUpperLeg'],
  ['RightFoot', 'RightLowerLeg'],
  ['RightToes', 'RightFoot'],
  ['Cape1', 'Chest'],
  ['Cape2', 'Cape1'],
  ['Cape3', 'Cape2'],
  ['Cape4', 'Cape3'],
  ['LeftThumbProximal', 'LeftHand'],
  ['LeftThumbIntermediate', 'LeftThumbProximal'],
  ['LeftThumbDistal', 'LeftThumbIntermediate'],
  ['LeftIndexProximal', 'LeftHand'],
  ['LeftIndexIntermediate', 'LeftIndexProximal'],
  ['LeftIndexDistal', 'LeftIndexIntermediate'],
  ['LeftMiddleProximal', 'LeftHand'],
  ['LeftMiddleIntermediate', 'LeftMiddleProximal'],
  ['LeftMiddleDistal', 'LeftMiddleIntermediate'],
  ['LeftRingProximal', 'LeftHand'],
  ['LeftRingIntermediate', 'LeftRingProximal'],
  ['LeftRingDistal', 'LeftRingIntermediate'],
  ['LeftLittleProximal', 'LeftHand'],
  ['LeftLittleIntermediate', 'LeftLittleProximal'],
  ['LeftLittleDistal', 'LeftLittleIntermediate'],
  ['RightThumbProximal', 'RightHand'],
  ['RightThumbIntermediate', 'RightThumbProximal'],
  ['RightThumbDistal', 'RightThumbIntermediate'],
  ['RightIndexProximal', 'RightHand'],
  ['RightIndexIntermediate', 'RightIndexProximal'],
  ['RightIndexDistal', 'RightIndexIntermediate'],
  ['RightMiddleProximal', 'RightHand'],
  ['RightMiddleIntermediate', 'RightMiddleProximal'],
  ['RightMiddleDistal', 'RightMiddleIntermediate'],
  ['RightRingProximal', 'RightHand'],
  ['RightRingIntermediate', 'RightRingProximal'],
  ['RightRingDistal', 'RightRingIntermediate'],
  ['RightLittleProximal', 'RightHand'],
  ['RightLittleIntermediate', 'RightLittleProximal'],
  ['RightLittleDistal', 'RightLittleIntermediate'],
  // what hangs on the body and is moved by a hand: see HELPER_BONES
  ['LeftHipGear', 'Hips'],
  ['RightHipGear', 'Hips'],
  ['LeftSkirt', 'LeftUpperLeg'],
  ['RightSkirt', 'RightUpperLeg'],
  ['LeftLapel', 'Chest'],
  ['RightLapel', 'Chest'],
  ['BackGear', 'Chest'],
  // what hangs below the knee of a long skirt, a robe or a coat: see CLOTH_BONES
  ['LeftHem', 'LeftLowerLeg'],
  ['RightHem', 'RightLowerLeg'],
  // what such cloth does where a thigh is lifted under it: see LAP_BONES
  ['LeftBend', 'LeftUpperLeg'],
  ['RightBend', 'RightUpperLeg'],
  ['LeftLap', 'LeftUpperLeg'],
  ['RightLap', 'RightUpperLeg'],
  ['LeftBendLap', 'LeftBend'],
  ['RightBendLap', 'RightBend'],
  ['LeftFall', 'LeftHem'],
  ['RightFall', 'RightHem'],
  ['LeftDrape', 'LeftFall'],
  ['RightDrape', 'RightFall'],
  // the skin round a shoulder joint: see TURN_BONES
  ['LeftDeltoid', 'LeftShoulder'],
  ['RightDeltoid', 'RightShoulder'],
  ['LeftArmTwist', 'LeftDeltoid'],
  ['RightArmTwist', 'RightDeltoid'],
  // what hangs and swings: see HANG_BONES
  ['Pendant', 'Chest'],
  ['PendantTip', 'Pendant'],
  ['BeltFront', 'Hips'],
  ['LeftBelt', 'Hips'],
  ['RightBelt', 'Hips'],
  ['LeftEarring', 'Head'],
  ['RightEarring', 'Head'],
  ['Tail', 'Head'],
  ['TailTip', 'Tail'],
  ['LeftTail', 'Head'],
  ['RightTail', 'Head'],
] as const;

/**
 * Bones no part of the body hangs on: each is there for whatever the outfit gives it, a thing a hand moves on its way
 * to something else. A scabbard at the hip that is tilted to let its blade out (`HipGear`), one across the back
 * (`BackGear`), the front of a coat below the waist that is swept back off a holster or a pocket (`Skirt`, which hangs on
 * the thigh so that the cloth on it goes with the leg until a hand moves it), and its front over the chest that is
 * opened to get at the pocket inside (`Lapel`). They stay where they are in every clip that does not use them.
 */
export const HELPER_BONES = ['LeftHipGear', 'RightHipGear', 'LeftSkirt', 'RightSkirt', 'LeftLapel', 'RightLapel', 'BackGear'] as const;
export type HelperBone = (typeof HELPER_BONES)[number];

/**
 * The cloth of a long skirt, a robe or a coat below the knee hangs on these instead of on the shin itself. Each sits at
 * its knee, and every clip turns it (`hangCloth` in clips.ts): four fifths of the way with its shin while the figure
 * stands or goes, since a hem hangs from the hip and is only pushed by the leg, and all of the way where the thigh is
 * lifted and the cloth hangs from the knee. A `Cloth` (`src/world/cloth.ts`) turns them at run time instead, so that a
 * hem hangs and swings and is not carried up by a heel.
 */
export const CLOTH_BONES = ['LeftHem', 'RightHem'] as const;

/**
 * Cloth that hangs from the hips has its standing shape on the thighs and the hems: a flare stands off the legs. Where
 * both thighs are lifted under it (a seat, a squat, lying on the back) the cloth in front of each leg lies on it instead,
 * and hangs from the knee below it. These carry that, and every clip turns them by how far the thighs are lifted
 * (`hangCloth` in clips.ts), so nothing changes while a figure stands or walks:
 *
 * - `Bend` is the cloth over the knee: it sits at the knee and turns half as far as the cloth above and below it do,
 *   so the front of a skirt goes round a bent knee in two folds and not through it.
 * - `Fall` is the cloth in front below the knee: it sits at the knee on the hem's bone, and where the shin goes back
 *   under a lifted thigh (the haunches, feet tucked under a chair) it hangs plumb from the knee instead of going in
 *   under the lap with the shin, as far as the ground under the knee lets it. Behind, the cloth stays the shin's.
 * - `Lap`, `BendLap` and `Drape` are the thigh, `Bend` and `Fall` again, each turned about the hip joint as it was
 *   at rest: a point of cloth shares its weight between the two by how far it stands off the leg, and so comes down
 *   on it (`skirt` in parts/util.ts).
 */
/** How far the lap bones are turned where a thigh is lifted all the way, radians: the most a point of cloth comes down is this times its depth under the hip joint. */
export const LAP_TURN = 0.32;
/** Half the height of the piece of cloth that goes round a knee (`Bend`), reference metres. */
export const LAP_BEND = 0.04;
export const LAP_BONES = ['LeftBend', 'RightBend', 'LeftLap', 'RightLap', 'LeftBendLap', 'RightBendLap', 'LeftFall', 'RightFall', 'LeftDrape', 'RightDrape'] as const;

/**
 * An arm overhead with its palm to the front is a quarter turn of lift from where it was built and a quarter turn
 * about its own length, and skin shared straight between the trunk and a bone that far from it falls in to little more
 * than half as thick between the two: an arm with a waist at its root and a pit under it. So the turn about the arm's
 * length is kept out of the shoulder. `Deltoid` sits at the arm's joint and points where the arm points, without that
 * turn: the skin round the joint is shared between the trunk and it (`shoulderSkin`). `ArmTwist` hangs on it with half
 * the turn, and the skin of the upper arm goes from the one by the other to the arm's own bone on the way to the
 * biceps (`buildRig`). Each is set from its arm's bone wherever that is turned (`armTurn` in turn.ts): by a clip as
 * it is baked, and by the character itself each frame, so an arm a hand has taken somewhere has them right as well.
 * `[where it points, half its turn, the arm]`.
 */
export const TURN_BONES = [['LeftDeltoid', 'LeftArmTwist', 'LeftUpperArm'], ['RightDeltoid', 'RightArmTwist', 'RightUpperArm']] as const;

/**
 * What hangs on a body by one end hangs on these, and gravity moves them (`swingAll` in anim/hang.ts, in every clip;
 * a `Cloth` at run time): straight at rest, never into the body, and off it when the body leans away from under them.
 *
 * - `Pendant` is what goes round the neck and down the chest: it turns about the sides of the neck, and `PendantTip`,
 *   at the middle of the chest, carries what is longer than that (a tie, a pass on a ribbon, the end of a scarf).
 * - `BeltFront`, `LeftBelt` and `RightBelt` hang from the belt, in the middle and over the pockets: a pouch, a purse,
 *   a lantern. A lifted thigh pushes them up and out.
 * - `Earring` hangs from the lobe of its ear.
 * - `Tail` and `TailTip` are hair tied at the back of the head, `LeftTail` and `RightTail` a bunch at each side.
 */
export const HANG_BONES = ['Pendant', 'PendantTip', 'BeltFront', 'LeftBelt', 'RightBelt', 'LeftEarring', 'RightEarring', 'Tail', 'TailTip', 'LeftTail', 'RightTail'] as const;
export type HangBone = (typeof HANG_BONES)[number];

export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const;
export const PHALANGES = ['Proximal', 'Intermediate', 'Distal'] as const;
export type FingerName = (typeof FINGERS)[number];

export type BoneName = (typeof BONE_DEFS)[number][0];

export const BONE_NAMES: BoneName[] = BONE_DEFS.map((d) => d[0]);
export const BONE_COUNT = BONE_DEFS.length;
export const BONE_INDEX = Object.fromEntries(BONE_DEFS.map((d, i) => [d[0], i])) as Record<BoneName, number>;
export const BONE_PARENT = Object.fromEntries(BONE_DEFS.map((d) => [d[0], d[1]])) as Record<BoneName, BoneName | null>;

/** Dense per-bone weights. Reduced to the 4 strongest influences on emit. */
export type Skin = Float32Array;

export function skin(w: Partial<Record<BoneName, number>>): Skin {
  const s = new Float32Array(BONE_COUNT);
  for (const k in w) s[BONE_INDEX[k as BoneName]] = w[k as BoneName]!;
  return s;
}

/** out = a blended toward b by w (w = 0 → all a). */
export function skinRamp(out: Skin, a: BoneName, b: BoneName, w: number): Skin {
  out.fill(0);
  out[BONE_INDEX[a]] += 1 - w;
  out[BONE_INDEX[b]] += w;
  return out;
}

export function skinMix(out: Skin, a: Skin, b: Skin, w: number): Skin {
  for (let i = 0; i < BONE_COUNT; i++) out[i] = a[i] * (1 - w) + b[i] * w;
  return out;
}

/** Swap Left/Right bone weights (for mirrored geometry). */
const MIRROR_INDEX = BONE_NAMES.map((n) => {
  const m = n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n;
  return BONE_INDEX[m as BoneName];
});
export function skinMirror(out: Skin, a: Skin): Skin {
  const tmp = new Float32Array(BONE_COUNT);
  for (let i = 0; i < BONE_COUNT; i++) tmp[MIRROR_INDEX[i]] = a[i];
  out.set(tmp);
  return out;
}

export const mirrorBone = (n: BoneName): BoneName =>
  (n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n) as BoneName;
