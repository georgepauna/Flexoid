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
 * its knee and is its shin in every clip (no clip turns it), so nothing changes for whoever only plays clips; a `Cloth`
 * (`src/world/cloth.ts`) turns them at run time, so that a hem hangs and swings and is not carried up by a heel.
 */
export const CLOTH_BONES = ['LeftHem', 'RightHem'] as const;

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
