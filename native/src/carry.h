#pragma once
#include "core/bones.h"
#include "hold.h"
#include "three/math.h"

namespace fx {

/**
 * Things kept on the body. Where a thing is while no hand has it is a carry
 * point: an empty node on a bone, named as below and written to the exported
 * file with the skeleton, as the grip points are. A point is there only where
 * the outfit gives one (a scabbard, a holster): `flexoid.carry` lists those a
 * character has, and a part's `keeps` those it brings.
 *
 * A carry point has the axes of the thing kept there, the same ones a grip
 * point gives it in the hand (hold.h: +Y along the handle out past the thumb,
 * +Z the way the knuckles face, the origin where the hand takes it). So one
 * model serves both: parented to the carry point it sits as it is carried, a
 * sword hilt up in its scabbard, a pistol butt back in its holster; parented
 * to the grip point it is in the fist.
 */
/**
 * The places: on the belt at either hip, in front and in the small of the back; low on a thigh; on the chest; across
 * the back with the handle over either shoulder; slung at either side (a satchel). And the ones a hand goes into: a
 * trouser's front pocket and the pocket on its seat, a breast pocket, the pocket inside a coat, a pouch on the belt
 * and the side pocket of a pack, each on the side of the body it is named for.
 */
using CarryId = Str;
/** A place and the name of its node. */
inline constexpr std::pair<std::string_view, std::string_view> CARRY_NAMES[] = {
  {"hipL", "LeftHipCarry"}, {"hipR", "RightHipCarry"}, {"beltFront", "BeltFrontCarry"}, {"beltBack", "BeltBackCarry"}, {"thighL", "LeftThighCarry"},
  {"thighR", "RightThighCarry"}, {"chest", "ChestCarry"}, {"backL", "LeftBackCarry"}, {"backR", "RightBackCarry"}, {"sideL", "LeftSideCarry"},
  {"sideR", "RightSideCarry"}, {"pocketL", "LeftPocketCarry"}, {"pocketR", "RightPocketCarry"}, {"seatL", "LeftSeatCarry"}, {"seatR", "RightSeatCarry"},
  {"breastL", "LeftBreastCarry"}, {"breastR", "RightBreastCarry"}, {"insideL", "LeftInsideCarry"}, {"insideR", "RightInsideCarry"},
  {"pouchL", "LeftPouchCarry"}, {"pouchR", "RightPouchCarry"}, {"packL", "LeftPackCarry"}, {"packR", "RightPackCarry"},
};
/** `CARRY_NAMES[id]`, empty for no such place. */
Str carryName(std::string_view id);
/** All of them in their order. */
const List<CarryId>& CARRY_IDS();

/** What a carry point says of itself: on `flexoid.carry`, and in the node's extras in a file (`UserData.carry`). */
struct CarryInfo {
  CarryId id;
  /** The slot of the part that gives it. */
  Str slot;
  /** What is kept there, in a word: 'sword', 'dagger', 'pistol', a 'canteen', 'flashlight', 'radio', 'keys' or 'wrench' on the belt, a 'datapad' in its sleeve, 'item' in a pocket. A clip that draws says which kinds it is for. */
  Str holds;
  /** The way out: which way and how far the thing travels before it is free, in its own axes and in metres. A blade leaves its scabbard hilt first, [0, -length, 0] (on the back only until its point is over the rim of the cup, from where it is lifted out of the tray); a pistol its holster butt first, [0, 0, -depth]. Zeros where it only has to be lifted off. */
  V3 pull{};
  /** The part has a thing of its own to keep there (`flexoid.thing(id)` is that thing as an object); false where it is lost (a torn scabbard) or there never was one. */
  bool thing = false;
  /** That thing is drawn in its place as part of the costume. False once it is out as an object of its own, or the part is worn with `filled: false`. */
  bool filled = false;
  /** The place is a pocket, a pouch or a bag: what is put there is out of sight (`flexoid.stow` hides it, a game should too), and the point is where the hand has it, a hand's length inside the mouth. */
  bool inside = false;
};

/** A carry point of a character: what it says, and the node itself, a child of its bone. */
struct Carry : CarryInfo {
  Object3D* node = nullptr;
  Bone bone = NO_BONE;
};

/** Cloth that lies over a place and is held out of the way of a hand that goes there: the helper bone it is on, and that bone's turn with the cloth all the way back (pitch, yaw and roll in degrees). */
struct Aside {
  Bone bone = NO_BONE;
  V3 to{};
};

/** A carry point as a part gives it while it is built: on a bone, at a place and a turn in the rest pose, in reference metres. */
struct Kept {
  CarryId id;
  Bone bone = NO_BONE;
  Vec3 at;
  Quat q;
  Str holds;
  V3 pull{};
  bool thing = false;
  bool inside = false;
};

/**
 * What a coat whose fronts can be swept back (tag `swept`, `SkirtOpts.sweep`) lays over a place, and how far that
 * side's front goes round the thigh to the back to be clear of a hand there: past the side for a holster on the
 * thigh, to the side for a trouser pocket and for what hangs at the hip (a scabbard that is laid level, a holster),
 * part of the way for the pocket on the seat, which the arm reaches under it.
 */
Opt<Aside> underTails(const CarryId& id);

/** What a pocket holds, as a carry point says it (`CarryInfo.holds`): a thing small enough for one hand, a coin or a key between the fingers, a phone or a flask in the palm. */
inline constexpr const char* ITEM = "item";

/** What hangs on the belt in plain sight and is lifted off it (`CarryInfo.holds` of each): a hand takes these as it takes what is in a pocket. */
inline constexpr std::string_view HUNG[] = {"canteen", "flashlight", "radio", "keys", "wrench", "flask"};
/**
 * What stands in an open sleeve on the belt with its face out (`CarryInfo.holds`): a hand goes in behind it with its
 * back to the body, and has the thing lying on its palm face up when it turns it up before the body. It is worn on
 * the side of the hand that does not write, which holds it while the other does: a left-hander's on the right.
 */
inline constexpr std::string_view SLEEVED[] = {"datapad"};
/**
 * A thing the hand of its own side takes, whichever hand the character is better with: what is in a pocket, what
 * hangs on the belt. Anything else is a weapon, drawn by the hand that fights with it wherever it hangs, and worn on
 * the other side by a left-hander.
 */
inline bool nearHand(std::string_view holds) { return holds == ITEM || includes(HUNG, holds) || includes(SLEEVED, holds); }

/** A carry point of a worn part as plain numbers (reference metres): what a game build made on another thread sends with its mesh. */
struct KeptData {
  CarryId id;
  Bone bone = NO_BONE;
  Str holds;
  V3 pull{};
  bool thing = false;
  bool inside = false;
  Str slot;
  bool filled = false;
  V3 at{};
  V4 q{0, 0, 0, 1};
};

/** What a clip that takes a thing from the body, or puts it back, is drawn for. */
struct ClipCarry {
  /** The hand that takes it. */
  Hand hand = Hand::R;
  /** The places it can take it from, the likeliest first: a character is given the first its outfit has. */
  List<CarryId> points;
  /** The kinds of thing (`CarryInfo.holds`) it is for. */
  List<Str> holds;
  /** The other hand takes one as well, from the same place on its own side, at a mark of its own: a dagger from each hip. */
  bool both = false;
};
/** The same of a baked clip (`clip.userData.carry`, the animation's extras in a file): the one place this body takes it from. */
struct ClipTaken {
  Hand hand = Hand::R;
  CarryId point;
  Str holds;
  /** The outfit the clip was baked for gives that point. False: it goes where such a thing is usually carried. */
  bool given = false;
};
struct ClipCarried : ClipTaken {
  /** And what the other hand takes, of a clip that is for both (`ClipCarry.both`). */
  Opt<ClipTaken> other{};
};
/** What a baked clip's hand takes or puts back at a mark of that hand's. */
const ClipTaken& carriedBy(const ClipCarried& use, Bone bone);

/** The same place on the other side of the body. */
CarryId mirrorCarry(const CarryId& id);

/** A carry point's turn from the way two of the thing's axes point: its +Y, and as near as can be its +Z. */
Quat carryTurn(const Vec3& y, const Vec3& z);

/** A carry point on the other side of the body: the thing itself is not mirrored, so its own left changes sides (but for what is made for one hand, `SLEEVED`, which is made for the other). */
Kept mirrorKept(const Kept& k);

/** The same clip for the other hand. */
ClipCarry mirrorUse(const ClipCarry& use);

/** The carry points of a character loaded from an exported file, by place. */
Named<Carry> carryPoints(Object3D* root);

}  // namespace fx
