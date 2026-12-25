#pragma once
#include "../base.h"
#include "../carry.h"
#include "../limbs.h"
#include "../three/mixer.h"
#include "../works.h"
#include "contact.h"
#include "gait.h"

namespace fx::anim {

using ClipName = Str;
using ClipPtr = std::shared_ptr<AnimationClip>;

/** What a baked clip says of itself (`AnimationClip::userData`): its `CLIP_INFO`, and what baking found out for the one body. */
struct ClipData : ClipInfo {
  ClipData() = default;
  ClipData(ClipInfo info) : ClipInfo(std::move(info)) {}
  /** For a clip that sits: where this body's seat, feet and hands are. */
  Opt<ClipContacts> contacts{};
  /** For one that lets go of a thing and has it again (`tossed`): where the hands are then. */
  List<List<TossWay>> ways{};
  /** For one that draws or puts away: the place this body takes the thing from. (`carry` in TypeScript, where the clip's own `ClipCarry` was.) */
  Opt<ClipCarried> carried{};
  /** How far what the figure wears stands before its left and its right eye, in metres, where the clip was baked for that. */
  Opt<V2> beforeEye{};
  /** How far the clip was taken from the comic's broad poses to a person's, 0..1. */
  double calm = 0;
  /** On a half of a clip (`upperBody`, `lowerBody`): the clip it is of, and which part. */
  Str of{}, part{};
};

/** Every clip there is, by its name, in the order they are filed in. */
const Named<ClipInfo>& CLIP_INFO();
/** The names of all of them. */
const List<ClipName>& CLIP_NAMES();
/** The clips that are baked for the gun a character has (`ClipInfo.armed`). */
const List<ClipName>& ARMED();
/** The groups the clips are sorted into, in display order. */
const List<ClipGroup>& CLIP_GROUPS();

/**
 * How far the cloth in front of each leg has come down on it, 0..1 for the left and the right: by how far the thigh is
 * lifted (from a third of the way to level, to two thirds), and only as far as the other thigh is lifted as well. In a
 * seat and a squat it lies in the lap; in a kick, a running stride and a step up it is drawn tight from the lifted
 * knee to the leg that stands, and stays the sheet it is cut as.
 */
V2 lapOf(const Quat& hips, const Quat& left, const Quat& right);
/** The same from how much the front of each thigh faces up in the scene: 1 level, 0 hanging. */
V2 settled(double l, double r);

/**
 * A left-hander does these the other way round: the clips drawn with something in a hand or taken from the body, and
 * the fight. The rest are the same for everyone (a handshake is with the right hand, a turn to the left goes left).
 */
bool isHanded(const ClipName& name);
/**
 * The hand a clip has a loose thing in from its start, where it is that hand's alone: holding it, handing it over,
 * putting it away. Played on a character with a thing in one hand only, such a clip goes with the hand that has it.
 * `handled` counts a thing held by a handle as well (a bottle drunk from): what was lifted off the belt is used by
 * the hand that took it.
 */
Opt<Hand> itemHand(const ClipName& name, bool handled = false);
/** The hand that eats or drinks in a clip: played on a character with a thing in one hand only, it is that hand that does. */
Opt<Hand> mouthHand(const ClipName& name);
/**
 * The things a clip is done at (`ClipInfo.world`) where a character was told what that is (`Flexoid::workAt`): the pot
 * of `Stir` on a hearth of 0.4 m has its rim at 0.55. As `CLIP_INFO().at(name).world` for a clip that takes nothing of it.
 */
List<ClipPlace> placesOf(const ClipName& name, const Workplace* work = nullptr);
/** The clips drawn with a prop of the library's, or that take it as well (`also`), and the hand that has it in each as a right-hander plays them. */
struct ClipHand { ClipName clip; Hand hand; };
List<ClipHand> clipsOf(std::string_view prop);
/** A clip on foot that goes somewhere: what hangs at a hip swings in it (`hipSwing`), so it is baked for what the outfit hangs there. */
bool swings(const ClipName& name);
/** Does an outfit hang anything at a hip, for such a clip to swing? */
bool hangs(const List<Kept>& kept);
/**
 * The hand a clip acts with, where it is one hand's: the one whose wrist goes far from where it hangs in `Idle`
 * while the other's stays nearer its own place (a wave, a salute, a finger pointed); none where both hands do or
 * neither does, as in a gait. It is measured on the skeleton given. Who has a walking aid in
 * that hand does such a clip with the other (`Flexoid` plays it mirrored).
 */
Opt<Hand> actingHand(const ClipName& name, const Rig& rig);

/** What a clip is baked for besides the skeleton: see `bakeClip`. */
struct BakeOptions {
  double precision = 0.1;
  List<Kept> kept{};
  bool mirror = false;
  bool swept = false;
  Opt<Aid> aid{};
  Opt<Workplace> work{};
  V2 beforeEye{};
  double calm = 0;
};
/**
 * Bake a named animation for one skeleton, sampled at 30 frames a second.
 * `precision` is how far, in degrees, a joint may stray from those samples
 * so that keys can be left out (the hips get about half a millimetre for each
 * tenth of a degree); 0 keeps every frame.
 *
 * A clip that takes a thing from the body or puts it back (`ClipInfo.carry`)
 * is baked for the place this character keeps it: `kept` is what the outfit gives
 * (`flexoid.carry` as `Kept`; `Flexoid` passes it), and without it the usual place of
 * such a thing on this body. `ClipData.carried` says which place it was, and whether
 * the outfit gave it. `mirror` bakes the clip for the other hand, under the same name
 * (`ClipInfo.mirrored`): its hands, marks and carry point are those of the other side.
 * `aid`: the walking aid this character has (`aidOf`), whose arm is laid over the clip
 * (`aidLayer`: it is walked in a gait and stands on the floor where the arm is at rest).
 * `beforeEye`: how far what the figure wears stands before its left and its right eye, in metres
 * (`Flexoid::beforeEye`), for a clip that brings a thing or a hand to the eye (`toEye`); where anything is, the clip
 * says what it was baked for (`ClipData.beforeEye`).
 * `calm`: 0..1, how far the clip is taken from the comic's broad poses to a person's (`calming`); it says so (`ClipData.calm`).
 */
ClipPtr bakeClip(const ClipName& name, const Rig& rig, const BakeOptions& o = {});

}  // namespace fx::anim
