#pragma once
#include "core/bones.h"
#include "hold.h"
#include "three/math.h"

namespace fx {

/**
 * How a thing is handled, said by the thing: where a thumb and the fingers take it, where it is eaten or drunk from,
 * what it stands on and which way is up. A hand that takes it goes to those spots, opened as wide as they are apart;
 * it is carried the right way up, brought to the mouth by the part that is drunk from, and put down on its base.
 *
 *     handled(cup, {
 *       // round its side: the thumb on the near side, the fingers on the far one, the palm to its right
 *       .grasps = {SpotGrasp{.round = true, .thumb = {0, 0.085, -0.034}, .fingers = {0, 0.065, 0.034}, .palm = P3{-1, 0, 0}}},
 *       .mouth = P3{0, 0.15, -0.034},    // the rim, on the side of whoever holds it (a straw's end in the middle: {0, 0.19, 0})
 *       .tip = 40,                       // tipped that far to be drunk from
 *       .base = P3{0, 0, 0},             // it stands on its origin
 *       .level = true,                   // and is carried upright
 *     });
 *
 * Points are in the thing's own space, in metres, the thing made as a character is: +Y up, +X to its left, and +Z
 * away from whoever holds it, so that its own -Z side is the one turned to the holder (and to the mouth). The spots
 * are given for a right hand; a left hand takes them mirrored across the thing's own X = 0 (most things are the same
 * on both sides; `hand` on a grasp says it is for one hand only, as given). A thing that says nothing is held as ever:
 * by its origin, as `hold.h` has it.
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
using P3 = V3;

/** Between the thumb and the fingers: a cup by its side, a ball, or with `flat` a burger, a book, a plate by its edge. */
struct SpotGrasp {
  /** For this hand alone, the spots as given. */
  Opt<Hand> hand;
  /** The same all round (a cup, a bottle, a ball, a stick): the hand comes at it from wherever the arm is. A spot grasp turns about the thing's `up` through its origin, a handle about its own length. */
  bool round = false;
  /** Where the pad of the thumb lies on it; with `flat`, a spot on the side of it the thumb is on (how thick the thing is, square to the fingers: the thumb itself is where the hand has it). */
  P3 thumb{};
  /** Where the pads of the fingers lie: the middle finger's tip, the others beside it; with `flat`, the first joint of the index finger. */
  P3 fingers{};
  /** The side the palm is on, as a direction from between the two spots: the palm faces the other way, at the thing (with `flat`, the fingers run across the thing away from it). Left out, the hand lies whichever way round the arm comes. */
  Opt<P3> palm;
  /**
   * The fingers are laid across it along their length and the thumb is on the other side, the palm behind its edge:
   * a burger with the four fingers on top and the thumb underneath, a book, a plate by its edge. While it lies on a
   * table the hand lies over it, the thumb beside it (`Grip.lift`). Without it the fingers curl round the thing: a
   * cup, a ball, a bottle.
   */
  bool flat = false;
};
/** A haft, a hilt, a handle the fist closes round. */
struct HandleGrasp {
  Opt<Hand> hand;
  bool round = false;
  /** The middle of the fist on it. */
  P3 handle{};
  /** The way it runs out of the fist past the thumb. */
  P3 along{0, 1, 0};
  /** The way the knuckles face. */
  P3 front{0, 0, 1};
  /** How thick it is, metres. */
  double thick = 0.03;
  /** The fist may lie on it either way round, the thumb to one end or the other: the handle of a case or a bucket, a rail, a rung. */
  bool either = false;
  /** With `round`: how far to either side of `front` the knuckles may face when it is taken, degrees (180: from all sides). A case's handle is taken from above it and from either side, not from inside the case. */
  double arc = 180;
};
/** One way a hand takes a thing. */
struct Grasp : std::variant<SpotGrasp, HandleGrasp> {
  using variant::variant;
  const SpotGrasp* spot() const { return std::get_if<SpotGrasp>(this); }
  const HandleGrasp* handle() const { return std::get_if<HandleGrasp>(this); }
  const Opt<Hand>& hand() const { return spot() ? spot()->hand : handle()->hand; }
  bool round() const { return spot() ? spot()->round : handle()->round; }
  bool flat() const { return spot() && spot()->flat; }
};

struct Handling {
  /** The ways a hand takes it; the one that suits the arm is used. None: by its origin, in the fist. */
  Opt<List<Grasp>> grasps;
  /** Where it is eaten or drunk from: the rim of a cup, the end of a straw, the edge of a burger. With a `round` grasp, as it is for the grasp as given: it turns with the hand. */
  Opt<P3> mouth;
  /** Degrees it is tipped towards the mouth when it is there: a cup far, a burger hardly (default 0). */
  Opt<double> tip;
  /** The point it stands on when it is put down (default: its origin). */
  Opt<P3> base;
  /** The way that is up when it stands (default +Y). */
  Opt<P3> up;
  /** Carried that way up, as far as a wrist turns: a cup, a bowl, a tray, a candle. */
  Opt<bool> level;
  /** Where its weight is (default: the middle of its `box`, or its origin): what hangs under a hand that lets it (`hanging`). */
  Opt<P3> weight;
  /** Kilograms. */
  Opt<double> mass;
  /** The room it takes up: its middle (default its origin) and its size. What it is kept clear of the world by while it is in a hand, where the world can say (`Terrain.overlap`, `sweep`). */
  struct Box { Opt<P3> at; P3 size{}; };
  Opt<Box> box;
  /** Other ways it lies, by name (`put(hand, at, { lie: 'flat' })`): the point it lies on and the way that is up then, as `base` and `up` are for the way it stands. */
  struct Lie { P3 base{}, up{}; };
  Opt<Named<Lie>> lies;
  /** Points of it by name, for a hand or the eyes to go to (`spot(thing, "clasp")`). */
  Opt<Named<P3>> spots;
  /**
   * Where on it somebody sits (a chair, a couch, a bench, a ledge): the top of the seat under the middle of the hips,
   * and the way the sitter faces, degrees about its up from its own +Z (default 0). `tuck`: metres the sitter draws
   * it in after sitting down, the way the sitter faces (a chair that stands pulled out from a table), and pushes it
   * back by before getting up. `performer.sit(thing)` takes the nearest free one.
   */
  struct Seat { P3 at{}; double turn = 0; double tuck = 0; };
  Opt<List<Seat>> seats;
  /** It hangs from the hand that has it, its `weight` straight under the point it is held by, where the take says nothing else (`keep`): a bucket by its bail, a sack by its neck. */
  Opt<bool> hangs;
  /** What the other says laid over what this one does: `{ ...this, ...more }`. */
  Handling& take(const Handling& more);
};

/** Says how a thing is handled, and gives the thing back. */
Object3D* handled(Object3D* thing, Handling how);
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
enum class HandledKind : uint8_t { key, sheet, book, bar, cup, bucket, sack, box };
inline constexpr std::string_view HANDLED_KINDS[] = {"key", "sheet", "book", "bar", "cup", "bucket", "sack", "box"};
/** The room a thing takes up in its own space, as it stands or lies at rest: its middle (default its origin) and its size across (X), up (Y) and deep (Z), metres. */
struct KindBox {
  P3 at{};
  P3 size{};
};

/** How a thing of a kind and a size is handled: what `handled` is told for it. */
Handling handlingFor(HandledKind kind, const KindBox& box);
/** The room a thing's meshes take up, in the thing's own space. */
KindBox ownBox(Object3D* thing);
/**
 * Says of a thing of the game's own that it is of a kind (`HandledKind`), and gives the thing back: handled as that
 * kind is, by its size. The size is measured on its meshes where no `box` is given (a thing with none, a physics
 * body's proxy, is told its box). `more` is laid over what the kind says: a cup's own `tip`, a `mass`, `spots`.
 */
Object3D* handledAs(Object3D* thing, HandledKind kind, const Opt<KindBox>& box = {}, const Handling& more = {});

/** What a thing has said of itself, if anything. */
std::shared_ptr<const Handling> handlingOf(const Object3D* thing);
/** A named point of a thing (its `spots`), wherever the thing is now: something to look at or reach for. */
Fn<Vec3()> spot(Object3D* thing, const Str& name);
/** Where its weight is, in its own space. */
Vec3 weightOf(const Handling* how);

/** A hand on a thing: where the hand's own bone is and how it is turned, in the thing's own space, and the fingers. */
struct Grip {
  /** (null: the fist on the thing's origin) */
  std::shared_ptr<const Grasp> grasp;
  /** Radians the grasp was turned round a `round` thing, and rolled about the line from thumb to fingers. */
  double spin = 0;
  double roll = 0;
  /**
   * Of a hand laid on a thing (a `flat` grasp): how far the thumb has come under it. 0: the hand lies over the thing
   * with the thumb beside it, as it is taken from a table and put down on one; 1: the thing is in the hand, the palm
   * behind its edge and the thumb underneath. 1 for every other grasp.
   */
  double lift = 1;
  /** The hand bone, in the thing's space (metres; the thing is not scaled). */
  Vec3 position;
  Quat quaternion;
  /** The finger rotations that have it, as `closedHand` gives them, and those of the hand opened for it, on its way there. */
  FingerTurns fingers;
  FingerTurns open;
};

struct Pads {
  Vec3 thumb;
  Vec3 fingers;
  /** The way each pad faces: what it presses on lies that way from it. */
  Vec3 thumbFaces;
  Vec3 fingersFace;
  /** Of fingers laid on a thing (`lay`): the way they run along it, from under the index's first joint to the middle finger's tip. */
  Opt<Vec3> lies;
  FingerTurns q;
};
/**
 * How a hand is shaped to have a thing: the fingers' curl, the thumb's own, how far it is brought round to oppose
 * them, how flat the fingers lie and how far the thumb stands out (`Pose.hand`). With `lay` the fingers lie on the
 * thing along their length, and their pad is the one under the first joint of the index finger, not a fingertip's.
 */
struct HandShape {
  double curl = 0;
  /** The index finger's own curl, where it is not the others': 0 with the rest curled is a finger that points. */
  Opt<double> index;
  /** (left out: a little more than the fingers) */
  Opt<double> thumb;
  double oppose = 0;
  double flat = 0;
  double span = 0;
  bool lay = false;
};
/**
 * Where the pads of the thumb and of the fingers (the middle finger's tip; under the index's first joint with `lay`)
 * are with the hand closed that far, from the hand's own bone and in its axes (the character's units), and the
 * finger rotations of that hand.
 */
Pads handPads(const Rig& rig, Hand hand, const HandShape& shape);
inline Pads handPads(const Rig& rig, Hand hand, double curl) { return handPads(rig, hand, HandShape{.curl = curl}); }
/** How thick a thing the laid hand has: from the thumb's pad to the fingers', square to the fingers. */
double laidGap(const Pads& p);
/**
 * The hand opened so that the pads of the thumb and of the fingers are that far apart (metres), the thumb brought
 * round to face the fingers. Curled round a thing, the fingers close on it and the thumb stands out the further the
 * wider it is. With `flat` it is the hand that is laid on a thing that thick and has it (`handLaid`).
 */
Pads handOpen(const Rig& rig, Hand hand, double width, bool flat = false);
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
Pads handLaid(const Rig& rig, Hand hand, double thick, double lift = 1);

/** The grasps of a thing a hand may use. */
List<std::shared_ptr<const Grasp>> graspsFor(const Object3D* thing, Hand hand);

/**
 * A hand on a thing by one of its grasps: where the hand bone is, in the thing's space. `spin` turns the grasp round
 * a `round` thing; `roll` turns the hand about the line from thumb to fingers where the grasp names no palm side, and
 * a fist the other way round on a handle that is taken `either` way (any `roll` past a quarter turn).
 * With no grasp (a thing that says nothing) it is the fist on the thing's origin, as `hold` has always had it.
 */
Grip gripOn(const Rig& rig, Hand hand, const Object3D* thing, const std::shared_ptr<const Grasp>& grasp, double spin = 0, double roll = 0, double lift = 1);

/** A thing as it will be and not as it is: its origin and its turn in the scene. */
struct GripAs {
  Vec3 at;
  Quat turn;
  /** Only as far as a hand that has it already can change its hold without letting go. */
  const Grip* grip = nullptr;
};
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
Grip bestGrip(const Rig& rig, Hand hand, Object3D* thing, const Vec3& from, const Opt<Vec3>& left = {}, const Opt<GripAs>& as = {}, const Opt<double>& lift = {});

/** A point of a thing as a grip has it (its `mouth`, turned with a `round` grasp and mirrored for a left hand), in the thing's space. */
Vec3 pointFor(const Object3D* thing, const Grip* grip, Hand hand, const P3& p);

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
Quat thingTurn(const Object3D* thing, const Grip* grip, Hand hand, const Vec3& up, const Vec3& toward, const Opt<Vec3>& along = {}, bool any = false, const Opt<P3>& own = {});

/**
 * Where a hand is that has a thing by a grip, the thing being at `origin` with `turn` in the scene: the turn of the
 * hand's bone, and where its grip point is (`gripAt`: the grip point on the hand bone, `flexoid.grips[hand].position`).
 */
void handOn(const Grip& grip, const Vec3& origin, const Quat& turn, const Vec3& gripAt, Vec3& outAt, Quat& outTurn);

}  // namespace fx
