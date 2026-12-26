#pragma once
#include "../base.h"
#include "../carry.h"
#include "../core/bones.h"
#include "../expression.h"
#include "contact.h"
#include "pose.h"

namespace fx::anim {

/** Which of a clip is laid over another (layer.h): one of the words "L", "R", "both", "head" and "upper"; empty where nothing was said. */
using GesturePart = Str;
/** One of the words "Basics", "Move", "Traverse", "Talk", "Feel", "Act", "Work", "Fight", "Ranged" and "View". */
using ClipGroup = Str;

/** What a hand has hold of in a clip, for a game that puts the thing in it (see `Flexoid.hold`). */
struct HandUse {
  /** What the clip was drawn for, in a few words. */
  Str thing{};
  /**
   * 'handle': the fist is round a haft, a hilt or a grip. Put the thing on this hand's grip point.
   * 'item': a small thing in the fingers or on the palm. On the grip point too, the fingers left to the clip.
   * 'support': the hand steadies what the other one holds. Nothing goes on it.
   * 'fixed': the hand is on something that stays where it is: a wheel, reins, the work on a bench. Nothing goes on it;
   * where the library makes the thing (`prop`: the pot of `Stir`) it stands where `ClipInfo.world` names it (`ClipProp.stands`).
   */
  Str grip{};
  /** Seconds into the clip at which the hand takes the thing up, and lets it go. Left out: it has it from the start, and to the end. */
  Opt<double> from{}, to{};
  /** The thing is brought to the mouth: eaten or drunk from. */
  bool mouth = false;
  /** The prop the clip was drawn with, where the library makes one (`props.ts`; `Flexoid.propsFor(name)` makes it for a body). Left out (empty): whatever the game has of the kind `thing` says. */
  Str prop{};
  /** Other props of the library's that this hand has in the same way: a slate where the clip was drawn with a clipboard (`propsFor(name, { prefer: ['slate'] })`). */
  List<Str> also{};
  /** The thing hangs from the fist and is let hang (a pail by its bail): `propsFor` has it held with `hangs`, so that it hangs straight down over any gait. */
  bool hangs = false;
};
/** What each hand has, where it has something: `.hands = {.R = of("sword", handle("a sword"))}`. */
struct HandUses {
  Opt<HandUse> L{}, R{};
  /** The left hand's thing is the one the clip is about: it comes first where the things of clips are listed (`clipProps`). */
  bool leftFirst = false;
  Opt<HandUse>& operator[](Hand h) { return h == Hand::L ? L : R; }
  const Opt<HandUse>& operator[](Hand h) const { return h == Hand::L ? L : R; }
  explicit operator bool() const { return L || R; }
};

/**
 * What happens at a marked moment of a clip.
 * 'step': a foot comes down and takes weight.
 * 'leap': the feet leave the ground. 'land': the body comes down on it, on its feet after a leap or on its back in a fall.
 * 'strike': the blow or the tool lands: do the damage, split the log.
 * 'launch': something is sent on its way: the stone leaves the hand, the arrow the string, the shot the barrel, the spell the fingers. Start it flying here.
 * 'struck': the blow this clip is the answer to arrives. Start the clip so that this meets the other one's 'strike'.
 * 'reach': the hand is on the thing: it is picked up or caught, the handle is taken, two hands meet.
 * 'release': the hand lets go of what it had: handed over, set down, let be.
 * 'take': a thing kept on the body leaves its place in the hand that reached for it: move it from the carry point to that hand's grip point.
 * 'stow': it is back in its place, the hand still on it: move it from the grip point to the carry point. The `release` follows.
 */
using MarkKind = Str;

/** A moment in a clip for a game to hang something on: a sound, a puff of dust, the damage, a thing changing hands. `{0.4, "step", LeftFoot}` */
struct ClipMark {
  /** Seconds into the clip. */
  double t = 0;
  MarkKind kind{};
  /** The bone that does it or takes it: a foot, the hand (for a weapon or a tool, the one that holds it), `Hips` for the body as a whole. Where it is in the world is where it happens. */
  Bone bone = Hips;
};

/** A thing a clip is done at (`ClipInfo.world`). */
struct ClipPlace {
  Str thing{};
  V3 at{};
  /**
   * The prop of the library's that stands there (`props.ts`), where it makes one: its grip point at `at`, its +Y
   * along `up` and its +Z along `fwd`. `Flexoid.propsFor(name)` gives it with where it stands (`ClipProp.stands`).
   */
  Str prop{};
  Opt<V3> up{}, fwd{};
  /**
   * Here is the far end of a cord of the thing in hand, by the cord's name (`PropDef.cords`): the ring of the halter a
   * lead rope is fast to. With `from` it is thrown and not fast: seconds into the clip at which it is sent on its way
   * here, there in `time` seconds, and held where it comes with `holds` (`ClipProp.cords`).
   */
  Str end{};
  Opt<double> from{}, time{};
  bool holds = false;
  /** It is thrown nowhere: what it has at its end is let go of `from` then on (the stone of a sling). */
  bool lets = false;
  /** And from when to when the other hand has the line again (`PropCord.other`), close to the first: both pull on it. */
  Opt<V2> again{};
  struct Made { Opt<double> tall{}, across{}; };
  /** Where that prop is made to measure (a trivet as high as the hearth was told): how high, and for how wide a pot (`PropOptions`). */
  Opt<Made> made{};
  /** The place is one of the body and not of the world: `at` and `made` grow with whoever plays the clip (what is pushed, at the height of the hands that push). */
  bool body = false;
  /** Whose it is, where both hands have a thing of the same kind with a place of its own (the spent cell and the new one). */
  Opt<Hand> hand{};
  /** The thing goes where the character goes (a cart that is pushed), and is not left standing where the clip began. */
  bool goes = false;
};

/**
 * A clip whirls a cord of the thing in hand (a sling, a noose, a hook on its line): which way that stands out from the
 * hand is `whirlAt(w, t)`, and `Flexoid.propAt` has the cord go by it (`Cord.swing`).
 */
struct ClipWhirl {
  /** The cord, by its name in the prop. */
  Str cord{};
  /** From when it is swung up to when it is let go, seconds into the clip. */
  double from = 0, to = 0;
  /** Turns a second at the start and at the end, and seconds from the one to the other. */
  V3 turns{};
  /** "over": round over the head, from the right to ahead to the left; "side": round beside the leg, from below to ahead to above. */
  Str round{};
  /** Where in its round it is let go, degrees from where that begins (the right; below). */
  double leaves = 0;
};
/** How far round a whirled cord is `t` seconds into its clip, radians (0: to the right, or below). */
double whirlTurn(const ClipWhirl& w, double t);
/** Which way a whirled cord stands out from the hand `t` seconds into its clip, in the character's space (to its left, up, ahead), and how much of it is whirled, 0..1. */
struct Whirled { V3 way; double much; };
Whirled whirlAt(const ClipWhirl& w, double t);

/**
 * What a clip is done at, where that is not the thing it was drawn at (`ClipInfo.world`, a seat's `desk`): a stove
 * that is lower, a desk that is higher, a pot of a game's own. `Flexoid.workAt(name, place)` has the clip baked for it.
 * Metres, whoever works there. A clip takes what it can use and leaves the rest; one that takes none ignores it.
 */
struct Workplace {
  /**
   * From the floor to the top the work is done on: what the pot of `Stir` stands on (0.8, down to a hearth of 0.35:
   * under 0.62 the cook is down on the haunches), the table of `Slice` and `Wipe` (0.9; 0.7 to 1.05), the desk of
   * `Write` (0.74 for a figure of 1.75 m; 0.6 to 0.9 of that), the top the head of `Hammer` comes down on, the
   * top of the wood of `Saw` (0.72), the anvil of `Forge` (0.76, the iron 2 cm thick on it) and the struck end of the chisel of `Chisel`, 21 cm over
   * what its edge is on (these four from 0.55 to 1.15), where the edge of `ChopLog` stops in a log on the ground (0.4; 0.2 to 0.8), what the foot of the cup of `PourOut` and `OfferCup` is on: a
   * table, or the hand that holds it out (0.975; 0.55 to 1.15), and what the pail of `SetDownPail` and `TakeUpPail`
   * stands on (the floor, 0; a bench or a rim up to 0.9).
   */
  Opt<double> height{};
  /** `Stir`, for a pot that is not the library's: how far its rim is above what it stands on (0.15), and how wide it is there (0.26). With either, or `handle: false`, the pot is the game's own and `propsFor` makes none. */
  Opt<double> deep{}, across{};
  /** `Stir`: false for a pot with no handle at its rim. The other hand is then on the thigh. */
  Opt<bool> handle{};
  /**
   * How far ahead of the figure's place it is, which is as far as an arm has it: the figure leans out to it. The middle of the pot of `Stir` (0.42
   * as drawn; 0.34 to 0.6), where `Hammer` strikes (0.38), `Forge` too (0.46), the chisel of `Chisel` (0.36) and where the saw of `Saw` goes
   * through the wood (0.5): of these four 6 cm less to 14 cm more.
   */
  Opt<double> ahead{};
  /**
   * `Stir`: the pot is over an open fire this wide (a fire pit, a ring of stones; metres across), and not on a top of
   * the game's. `propsFor` then gives a trivet that stands in the fire under the pot, as high as `height`, and the
   * clip's places name the middle of the fire (`placesOf`): ahead of the cook by half its width and 0.34 more, the
   * toes short of its edge. The pot is in that middle where an arm has it there (a fire up to 0.52 wide), and otherwise
   * 0.6 ahead, on the cook's side of the middle; `ahead` puts it somewhere else.
   */
  Opt<double> fire{};
  /** The `View` clips and those that aim: the gun they are played with (`carbine` as drawn), for the hands to be on its own fore-end and magazine and the eye behind its own sights. Empty: not said. */
  Str gun{};
  bool operator==(const Workplace&) const = default;
};

/**
 * What a part of a thing does while a clip plays (`PropDef.moves`, by name): `keys` how far of its way it is at each
 * moment; `held` from when to when the other hand has it (a magazine on its way out, a new one in), and `gone` while it
 * is nowhere to be seen. `workGun` does it to a gun. With `prop` it is a part of that thing of the clip's own (the handle
 * of a bellows, the ramrod of a musket), and `Flexoid.propAt` does it; `hand` is then the hand that has it, where that
 * is not the one the thing is not in.
 */
struct GunWork {
  Str prop{};
  Opt<Hand> hand{};
  Str part{};
  List<V2> keys{};
  List<V2> held{};
  List<V2> gone{};
};

/**
 * A thing that leaves the hand while the clip plays and comes back to one: a ball that is bounced, balls that are
 * juggled. It is in `hand` as the clip begins, and each of `ways` has it in the air from one moment to another (past
 * the end of a loop: into its next round) and then `into` a hand; by way of the floor with `bounce`, turning over
 * `spin` times. Where the hands are at those moments is worked out for each body as the clip is baked, and
 * `Flexoid.propAt` has the thing between them.
 */
struct ClipToss {
  Str prop{};
  List<Str> also{};
  Hand hand = Hand::R;
  struct Flight { double from = 0, to = 0; Hand into = Hand::R; bool bounce = false; double spin = 0; };
  List<Flight> ways{};
};

/**
 * What a clip does to a pose at a moment: `t` seconds in, `u` 0..1 of it. A lambda with any of
 * `(Pose& p, double t, double u)`, `(Pose& p, double t)` and `(Pose& p)` will do, or none of them for one that does nothing.
 */
class PoseFn {
  Fn<void(Pose&, double, double)> fn;
 public:
  PoseFn() = default;
  template <class F> requires(!std::is_same_v<std::decay_t<F>, PoseFn>)
  PoseFn(F f) {
    if constexpr (std::is_invocable_v<F&, Pose&, double, double>) fn = std::move(f);
    else if constexpr (std::is_invocable_v<F&, Pose&, double>) fn = [f = std::move(f)](Pose& p, double t, double) { f(p, t); };
    else if constexpr (std::is_invocable_v<F&, Pose&>) fn = [f = std::move(f)](Pose& p, double, double) { f(p); };
    else fn = [f = std::move(f)](Pose&, double, double) { f(); };
  }
  void operator()(Pose& p, double t, double u) const { fn(p, t, u); }
  explicit operator bool() const { return bool(fn); }
};

/** What a clip does to somebody as it lands (`ClipInfo.blow`), at its `strike` or `launch`. */
struct BlowInfo {
  /** Seconds into the clip from which the body can turn and go again: what is left of it only settles. */
  double free = 0;
  /** How far ahead of the figure's place what strikes gets as it lands, with the thing the clip was drawn with (`Lunge`: a sword; a longer blade gets as much further), and over how wide an arc; metres at 1.75 m, and degrees. 0 for what is sent off and flies. */
  double reach = 0;
  double arc = 0;
  /** What lands: "edge", "point", "weight" (a head or a board), "body", or "thrown" for something that was sent off. (The bone is in the clip's `strike` or `launch`.) */
  Str by{};
};

/** Where the other of two stands, seen from the one who plays the clip: metres to the left of it and ahead of it (at 1.75 m), turned so many degrees to the left of the way it faces. For a clip played mirrored, `left` and `yaw` with the other sign, and the other's clip mirrored as well. */
struct ClipOther {
  Str clip{};
  double left = 0, ahead = 0, yaw = 0;
};

/** From and to which height, and how far ahead, a clip can be told that its work is (`Workplace::height`, `Workplace::ahead`; metres, for `Write` of a figure of 1.75 m). */
struct ClipTakes {
  V2 height{};
  Opt<V2> ahead{};
};

/**
 * A clip as it is written, and what a game is told of it: `ClipDef` in TypeScript is this with `fn`. A table of clips is
 * a `Named<ClipDef>`, each `{"Wave", {.label = "Wave", .group = "Talk", .duration = 2.8, .loop = true, .fn = …}}`.
 */
struct ClipInfo {
  Str label{};
  /** Where the clip is filed: standing about, getting around on foot, getting over and through things, conversation, feeling, handling things, tool work, close combat, combat at range. */
  ClipGroup group{};
  double duration = 0;
  bool loop = false;
  /** A one-shot that ends in a pose to be held (lying dead) instead of back on its feet. */
  bool holds = false;
  /** Speed over the ground the motion implies (m/s at 1.75 m): the clip stays on the spot, so move the character at this speed. Drives the cape too. */
  Opt<double> speed{};
  /** Which way that speed goes, in degrees from straight ahead: 90 to the figure's left, -90 to its right, 180 backwards. Default 0. */
  Opt<double> heading{};
  /** For a clip that is under way only at first (a dodge, a throw backwards): how many seconds it goes at that speed from its beginning. After them it stays where it is. Left out: for the whole of it. */
  Opt<double> travels{};
  /** Degrees to turn the character, spread evenly over the clip, for the feet to hold their ground (left is positive). */
  Opt<double> turn{};
  /** Where the figure ends up from where it started (metres at 1.75 m: left, up, forward), for a clip that climbs out of its spot: put the character there when it ends. */
  Opt<V3> ends{};
  /** The stretch of a one-shot that can be gone round for as long as a game likes (seconds, from and to): the pose at its end is the one at its beginning. Played again with `at` its beginning and `fade` 0 when it comes to its end, or let go on. */
  Opt<V2> loops{};
  /** Which heights the thing it is done at can have, for a clip that `Flexoid::workAt` can be told one for. */
  Opt<ClipTakes> takes{};
  /** What the clip does to somebody, where it is a blow, a shot or a spell let go: what a game's rules read, without a figure or a picture. */
  Opt<BlowInfo> blow{};
  /** The clip is one half of an act of two, started in the same frame: which clips the other may have, and where the other one stands with each. */
  List<ClipOther> with{};
  /** What the hands have hold of, for the clips drawn with something in them. */
  HandUses hands{};
  /** What the body is sat on, for the clips that sit. Where the seat, the feet and the hands are depends on the body: see `contacts` on the baked clip. */
  Opt<SeatInfo> seat{};
  /**
   * The clip is done at things that stand in the world and have their own size, whoever works at them (a pot on a stove,
   * a table): what each is and where, in metres from the figure's place on the floor (to its left, up, ahead). Such a clip
   * is baked for the body's own size: a small body reaches up to what a tall one bends to.
   */
  List<ClipPlace> world{};
  /** The clip whirls a cord of the thing it is done with. */
  Opt<ClipWhirl> whirl{};
  /** The things the clip lets go of and has again (`propsFor` makes each of them). */
  List<ClipToss> tossed{};
  /** On a baked clip: what it was baked for, where the character was told (`Flexoid.workAt`). `world` and the `desk` of its `contacts` are then where that puts them. */
  Opt<Workplace> work{};
  struct Borne {
    Str prop{};
    /** `Chest`, `Hips` or `RightLowerArm`. */
    Bone bone = Chest;
    Str spot{};
    V3 at{}, up{}, fwd{};
    bool hangs = false;
  };
  /**
   * A thing the clip is drawn with that is in no hand: borne on a bone, both arms round it (a sack against the belly).
   * The prop's point `spot` (`propSpots`) is at `at` in the bone's frame (reference metres, x to the left), its +Y along
   * `up` and its +Z along `fwd`. `Flexoid.propsFor(name)` gives it with where it is on this body (`ClipProp.borne`),
   * and so any other thing the clip's hand takes (`also`) that has a point of that name: a parcel for the sack.
   * `hangs`: it hangs from that place by a hoop or a bail (a basket in the crook of an elbow): `up` and `fwd` are how
   * it is turned before it is let hang, and every frame it is turned from there the shortest way to have its +Z
   * straight down, its `spot` kept at `at`. A bone of the right arm is the left one's for a clip played mirrored.
   */
  Opt<Borne> borne{};
  /** Posed to a thing of its own size that is in the hands, with no place in the world to name (a spade of a metre, the spout of a kettle over a cup): baked for the body's own size, as a clip with `world` is. */
  bool sized = false;
  /** Brings a thing or a hand to the eye, and stops it at what the figure wears there (`Pose.beforeEye`): baked for the outfit's spectacles, as a clip with `carry` is for its pockets. */
  bool toEye = false;
  /** Its arms and head read over a gait too (a wave over a walk): which of them to lay over, one arm, both, the head alone, or all above the hips ('upper': a draw, where the trunk goes with the arm). Left out (empty) where the whole body is the gesture. */
  GesturePart gesture{};
  /**
   * Laid over a gait as an "upper" gesture, its trunk faces where the figure does, however far the gait has the hips turned to a side or
   * swings them: for what is struck, thrown or aimed ahead. A hand that finds a place on the hips goes with them instead.
   */
  bool squares = false;
  /** The clip's moments, in order: footfalls, the blow landing, the hand on the thing. Left out where it has none. */
  List<ClipMark> marks{};
  /**
   * The clip takes a thing from where it is kept on the body, or puts it back: with which hand, from which places and
   * what kinds of thing. The hand finds the place on each body; the baked clip says which place it was given (`BakedClip.carry`).
   */
  Opt<ClipCarry> carry{};
  /** The clip whose pose it begins in and the one whose pose it ends in: a draw ends in `Guard`, a parry begins in it too. The pose of a clip is its first, of one that `holds` its last. Which clip may follow which without a jump, then. Left out (empty): standing easy, as every one-shot starts and ends. */
  Str from{}, into{};
  /** A gait whose stride follows the body (`Manner`): the old and the heavy step shorter. `speed` here is that of a grown body in its prime; on a baked clip it is this body's. */
  bool paced = false;
  /** Too quick for thirty frames a second (a foot that goes back at 5 m/s): baked with twice as many. */
  bool fine = false;
  /** On a baked clip: it was baked the other way round, left for right, as a left-hander does it. Hands, marks and carry are those of the mirrored clip. */
  bool mirrored = false;
  /** Its hands are on a gun with parts of its own (`GUN_IDS`), and it is baked for the one the character has (`Flexoid.armed`). */
  bool armed = false;
  /** What the parts of the gun in its hands do meanwhile (`workGun`), or those of a thing of the clip's own (`GunWork.prop`). */
  List<GunWork> works{};
  /** What the clip asks of the face while it plays: expressions, where the eyes go, a mouth at words (face.ts). `Expression.act` wears it. */
  Opt<FaceTrack> face{};

  PoseFn fn{};
  /** How much of the body's own part is laid under the arms as the clip is baked (`bodily`), against what the clip leaves out by itself: 0 none, for a figure that is to stand like a post. Default 1. */
  Opt<double> body{};
};
using ClipDef = ClipInfo;

/**
 * The marks a clip came to between two of its times, in order. Call it each frame with the action's time before
 * and after the mixer's update. After `from`, up to and including `to`: a mark belongs to the step that arrives at
 * it, which is the frame that shows it (a time short of a mark by rounding counts as the mark's own). A mark at the
 * very start belongs to the step that begins there, since nothing arrives at 0 but by going round. When a loop has
 * gone round (`to` is the smaller) those to the end, then those from the start. Takes the marks of a `CLIP_INFO`
 * entry or of a clip, baked or loaded from a file.
 */
List<ClipMark> marksPassed(const List<ClipMark>& marks, double from, double to);

/**
 * One foot's path fore and aft over a stride, in leg lengths, for a gait that
 * stays on the spot. While u < stance the foot is planted and carried straight
 * back at a steady speed, from `front` to `-back`, so it does not slide when
 * the figure is moved forward at the clip's speed; then it swings forward
 * through `swing` ([u, z] keys), leaving and meeting the ground at that speed.
 */
Fn<double(double)> stride(double stance, double front, double back, const List<V2>& swing);

/**
 * `stride` with the swing as one throw of the leg and nothing in it that jerks. Off the ground the foot is still going
 * back as fast as the ground was (it lifts before it comes forward, and trails behind the body: `carry`, the share of
 * the swing over which that dies away), is thrown through, and is out ahead and already being drawn back at the
 * ground's speed as it comes down (`reach`, the same at that end: how far it is out before it lands). Its speed and
 * its change of speed have no step in them at either end. `open` holds the foot back longer and has it ahead sooner:
 * the legs are apart for more of the stride and pass each other quickly, as in a run.
 */
Fn<double(double)> strideThrown(double stance, double front, double back, double carry, double reach, double open = 0);
inline Fn<double(double)> strideThrown(double stance, double front, double back, double carry = 0.2) { return strideThrown(stance, front, back, carry, carry, 0); }

/** How far the weight of the arms and the legs of a pose is above its hips, as a share of the whole body's (leg lengths): what is thrown up there takes the hips down as much. */
double limbs(const Pose& p);

/** The numbers of a leap taken out of a gait: see `leapFrom`. */
struct Leaping {
  /** The gait it is taken out of: its pose function, the seconds of its stride, and the share of that at which the left foot pushes off for good. */
  PoseFn gait{};
  double stride = 0;
  double off = 0;
  /** Seconds in the air: how high it goes follows from that. */
  double air = 0;
  /** The share of the gait's stride a foot is down. */
  double down = 0;
  /** Seconds before the push at which the hips begin to load for it, and how far they give after the landing, in leg lengths. */
  double load = 0.11;
  double give = 0.05;
  /** How much higher the hips are as the foot meets the ground than the gait has them there: the leg reaches down for it. */
  double high = 0.06;
  /**
   * How much of a leap's own shape it has in the air, 0..1: the leg that will land reached out ahead with its knee up,
   * the one that pushed off trailed long behind, the chest brought up and the arms thrown wide. 0 (default): the
   * gait's own stride, held (a hop out of a walk is a longer step).
   */
  double thrown = 0;
  /**
   * 0..1: a leap for height and not for length: the leading knee driven up to the chest and the other heel under the
   * seat, both arms thrown up, the legs let down again for the ground, and a landing that goes deep.
   */
  double tall = 0;
};

/**
 * A leap out of a gait and back into it, with no step missed: the gait goes on as it is to the moment the left foot
 * pushes off, hangs at that moment of its stride for as long as the body is in the air, and goes on from where the
 * right foot comes down. The feet are on the ground only where the gait has them there, so they slide no more than
 * its own do. It begins and ends as the gait is at the start of its stride (the left foot coming down): start it there.
 * Gives the pose function, how long it is, and when it leaves the ground and meets it.
 */
struct Leapt { PoseFn fn; double duration, leap, land; };
Leapt leapFrom(const Leaping& o);

}  // namespace fx::anim
