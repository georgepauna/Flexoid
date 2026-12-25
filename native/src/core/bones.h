#pragma once
#include "../base.h"

namespace fx {

/**
 * The Flexoid skeleton. Names follow Unity's Humanoid convention so the rig
 * auto-maps in Unity and retargets cleanly in Blender / Godot / Unreal.
 * Every bone has an identity rest rotation (T-pose, +Y up, facing +Z).
 */
enum Bone : uint8_t {
  Root, Hips, Spine, Chest, Neck, Head, LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand, RightShoulder, RightUpperArm, RightLowerArm, RightHand,
  LeftUpperLeg, LeftLowerLeg, LeftFoot, LeftToes, RightUpperLeg, RightLowerLeg, RightFoot, RightToes, Cape1, Cape2, Cape3, Cape4, LeftThumbProximal,
  LeftThumbIntermediate, LeftThumbDistal, LeftIndexProximal, LeftIndexIntermediate, LeftIndexDistal, LeftMiddleProximal, LeftMiddleIntermediate,
  LeftMiddleDistal, LeftRingProximal, LeftRingIntermediate, LeftRingDistal, LeftLittleProximal, LeftLittleIntermediate, LeftLittleDistal,
  RightThumbProximal, RightThumbIntermediate, RightThumbDistal, RightIndexProximal, RightIndexIntermediate, RightIndexDistal, RightMiddleProximal,
  RightMiddleIntermediate, RightMiddleDistal, RightRingProximal, RightRingIntermediate, RightRingDistal, RightLittleProximal, RightLittleIntermediate,
  RightLittleDistal, LeftHipGear, RightHipGear, LeftSkirt, RightSkirt, LeftLapel, RightLapel, BackGear, LeftHem, RightHem, LeftBend, RightBend,
  LeftLap, RightLap, LeftBendLap, RightBendLap, LeftFall, RightFall, LeftDrape, RightDrape, LeftDeltoid, RightDeltoid, LeftArmTwist, RightArmTwist,
  Pendant, PendantTip, BeltFront, LeftBelt, RightBelt, LeftEarring, RightEarring, Tail, TailTip, LeftTail, RightTail,
};
inline constexpr int BONE_COUNT = 90;
inline constexpr Bone NO_BONE = static_cast<Bone>(255);

/** A bone's name, and the bone of a name (`Refused` where there is none; `NO_BONE` from `findBone`). */
const Str& boneName(Bone b);
Bone boneOf(std::string_view name);
Bone findBone(std::string_view name);
/** All of them in their order. */
const std::array<Bone, BONE_COUNT>& BONES();
/** The bone it hangs on, `NO_BONE` for the root. */
Bone parentOf(Bone b);

/**
 * Bones no part of the body hangs on: each is there for whatever the outfit gives it, a thing a hand moves on its way
 * to something else. A scabbard at the hip that is tilted to let its blade out (`HipGear`), one across the back
 * (`BackGear`), the front of a coat below the waist that is swept back off a holster or a pocket (`Skirt`, which hangs on
 * the thigh so that the cloth on it goes with the leg until a hand moves it), and its front over the chest that is
 * opened to get at the pocket inside (`Lapel`). They stay where they are in every clip that does not use them.
 */
inline constexpr Bone HELPER_BONES[] = {LeftHipGear, RightHipGear, LeftSkirt, RightSkirt, LeftLapel, RightLapel, BackGear};

/**
 * The cloth of a long skirt, a robe or a coat below the knee hangs on these instead of on the shin itself. Each sits at
 * its knee, and every clip turns it (`hangCloth` in clips.ts): four fifths of the way with its shin while the figure
 * stands or goes, since a hem hangs from the hip and is only pushed by the leg, and all of the way where the thigh is
 * lifted and the cloth hangs from the knee. A `Cloth` (`src/world/cloth.ts`) turns them at run time instead, so that a
 * hem hangs and swings and is not carried up by a heel.
 */
inline constexpr Bone CLOTH_BONES[] = {LeftHem, RightHem};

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
inline constexpr double LAP_TURN = 0.32;
/** Half the height of the piece of cloth that goes round a knee (`Bend`), reference metres. */
inline constexpr double LAP_BEND = 0.04;
inline constexpr Bone LAP_BONES[] = {LeftBend, RightBend, LeftLap, RightLap, LeftBendLap, RightBendLap, LeftFall, RightFall, LeftDrape, RightDrape};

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
inline constexpr Bone TURN_BONES[2][3] = {{LeftDeltoid, LeftArmTwist, LeftUpperArm}, {RightDeltoid, RightArmTwist, RightUpperArm}};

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
inline constexpr Bone HANG_BONES[] = {Pendant, PendantTip, BeltFront, LeftBelt, RightBelt, LeftEarring, RightEarring, Tail, TailTip, LeftTail, RightTail};

/** The one side or the other: `'L' | 'R'`, of a hand, a foot, an eye. */
enum class Hand : uint8_t { L, R };
using Side = Hand;
inline constexpr Hand SIDES[] = {Hand::L, Hand::R};
inline constexpr Hand other(Hand h) { return h == Hand::L ? Hand::R : Hand::L; }
/** "L" or "R", and "Left" or "Right" as in a bone's name. */
inline const char* letter(Hand h) { return h == Hand::L ? "L" : "R"; }
inline const char* leftRight(Hand h) { return h == Hand::L ? "Left" : "Right"; }

enum class Finger : uint8_t { Thumb, Index, Middle, Ring, Little };
enum class Phalanx : uint8_t { Proximal, Intermediate, Distal };
inline constexpr Finger FINGERS[] = {Finger::Thumb, Finger::Index, Finger::Middle, Finger::Ring, Finger::Little};
inline constexpr Phalanx PHALANGES[] = {Phalanx::Proximal, Phalanx::Intermediate, Phalanx::Distal};
inline constexpr std::string_view FINGER_NAMES[] = {"Thumb", "Index", "Middle", "Ring", "Little"};
/** `${side}${finger}${phalanx}`: the left hand's or the right's. */
inline constexpr Bone fingerBone(bool left, Finger f, Phalanx p) { return static_cast<Bone>((left ? LeftThumbProximal : RightThumbProximal) + 3 * static_cast<int>(f) + static_cast<int>(p)); }

/** Dense per-bone weights. Reduced to the 4 strongest influences on emit. */
using Skin = std::array<float, BONE_COUNT>;

inline constexpr Skin NO_SKIN{};
/** `skin({{Chest, 0.4}, {Spine, 0.6}})` */
Skin skin(std::initializer_list<std::pair<Bone, double>> w);
/** out = a blended toward b by w (w = 0 → all a). */
Skin& skinRamp(Skin& out, Bone a, Bone b, double w);
Skin& skinMix(Skin& out, const Skin& a, const Skin& b, double w);
/** Swap Left/Right bone weights (for mirrored geometry). */
Skin& skinMirror(Skin& out, const Skin& a);
Bone mirrorBone(Bone b);

}  // namespace fx
