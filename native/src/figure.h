#pragma once
#include "anim/gait.h"
#include "bearing.h"
#include "carry.h"
#include "config.h"
#include "core/rig.h"
#include "expression.h"
#include "game/data.h"
#include "game/lend.h"
#include "handling.h"
#include "hold.h"
#include "three/mixer.h"
#include "three/scene.h"

namespace fx {

struct Object3D;
namespace anim { struct Stance; }  // anim/fit.h

/** The meshes of a game build, by the names they go under. */
inline constexpr std::string_view GAME_MESHES[] = {"game_opaque", "game_glass", "game_face"};
using Meshes = Named<std::shared_ptr<SkinnedMesh>>;
/** A game build that is not shown: of another level, with its meshes and its baked things if it was shown before. */
struct Parked {
  std::shared_ptr<const game::GameData> data;
  Opt<Meshes> meshes = {};
  Named<game::GameMesh> baked = {};
  bool share = false;
};

/** A thing in a hand: where the hand has it (from the grip point), and where it was, while it is still on its way in. */
struct Held {
  std::shared_ptr<Object3D> object;
  std::shared_ptr<HandGrip> fingers;
  std::shared_ptr<const Grip> grip;
  /** In a fist closed to its own thickness (`fistOn`): the girth, and the fist of this body on it. */
  Opt<FistGirth> girth;
  Opt<Fist> fist;
  /** The forearm turned for the bail of a thing that hangs (`levelBar`). */
  Opt<Levelled> level;
  Vec3 at;
  Quat turn;
  struct Into { double t = 0, len = 0; Vec3 at; Quat turn; };
  Opt<Into> into;
  /** Not the hand's child (`place` false): where the hand has it, in the grip point's space. */
  struct Free { Vec3 at; Quat turn; };
  Opt<Free> free;
  /** What it was in when the hand took it, where that is not a character (this or another): it goes back there when it is let go. */
  std::weak_ptr<Object3D> from;
  /** It hangs from the hand: turned every frame so that it hangs straight down. */
  bool hangs = false;
};

/** How a clip is begun: see `PlayOptions`. */
struct StartOptions {
  /** Cross-fade time in seconds. Default 0.25. */
  Opt<double> fade = {};
  /** Default: as the clip says. */
  Opt<bool> loop = {};
  Opt<double> speed = {};
  /** Seconds into the clip at which it begins: a gait joined in step, a leap joined at the moment of the stride it is taken from. */
  double at = 0;
};
/** `Figure::express`. */
struct ExpressOptions {
  /** How much of the expression, 0 to 1. */
  double amount = 1;
  /** Whether the body goes with it: 1, or more or less of it, 0 for not at all; left out, it stays as it was told last. */
  Opt<double> body = {};
  /** The seconds the face takes to come (`Expression::wear`, which also wears two at once). */
  double over = 0;
};

using ActionPtr = std::shared_ptr<AnimationAction>;
using ClipPtr = std::shared_ptr<AnimationClip>;

/**
 * A figure that is made: the skeleton with the meshes on it, and all that is done with it from then on: poses and
 * clips, the face, things in the hands and on the outfit, the levels it is shown at. It knows nothing of how a body, a
 * garment, a prop or a clip is made, and must not: `Flexoid` stands on it, which makes all of these, and so does
 * `PlayFigure` (`play.h`), for a game that is sent none of it. What the wardrobe has to say here is asked for
 * by a method that `Flexoid` has its own of.
 *
 * A figure is of one thread; several can be on several.
 */
class Figure {
 public:
  /** Add this to your scene. */
  const std::shared_ptr<Group> object;
  /** Its bones, by `Bone`: turn them for a pose of your own, before `update`. */
  std::array<Joint*, BONE_COUNT> bones{};
  std::shared_ptr<Skeleton> skeleton;
  AnimationMixer mixer;
  /** The grip points: empty nodes on the hand bones where a held thing goes (see `hold`). */
  anim::PerHand<Object3D*> grips;
  /**
   * The carry points this outfit gives, by place: where a thing is kept while no hand has it (`carry.h`). Each is an
   * empty node on a bone with the axes of the thing kept there, as a grip point has those of the thing held: a prop
   * parented to `carry.at("hipL").node` sits in the scabbard, hilt up. `thing` gives the outfit's own sword or pistol.
   */
  Named<Carry> carry;
  /**
   * A clip that draws a thing or puts it away moves the outfit's own thing by itself: into the hand at its `take`,
   * back on its carry point at its `stow`. False leaves that to you (`onMark`).
   */
  bool handling = true;
  Rig rig;
  /** Called from `update` for each moment the playing clip goes through (see `ClipInfo.marks`): a footfall, the blow landing, the hand on the thing. */
  Fn<void(const anim::ClipMark& mark, const Str& clip)> onMark;
  /** Where the lips are, from the head bone: what is eaten or drunk from goes there. */
  Vec3 mouthAt;
  /**
   * A thing held by a grasp stays in the hand as the grasp has it, whatever a clip does with the grip point (a clip
   * drawn for a tool turns it, to point the tool: `Drink` keeps a cup upright so). For whoever turns the hand itself
   * to where the thing is to be, as the acting layer does; left off, the thing goes with the clip.
   */
  anim::PerHand<bool> firmly;
  /** What the blinks, the glances and the small motions come of. Another for every figure unless it is set, before the face is first asked for: then they are the same each time. */
  Opt<double> seed;

  Figure(const Figure&) = delete;
  Figure& operator=(const Figure&) = delete;
  virtual ~Figure();

  /**
   * What a clip depends on in a body. `skeleton` is the same for two characters
   * exactly when their skeletons are: clips baked for one fit the other
   * unchanged. The lengths are what `fitClip` needs to carry a clip over to a
   * body of other proportions.
   */
  anim::Stance stance() const;
  /** The options of a game build, every one filled in, or none for the full build. */
  Opt<game::GameSettings> gameOptions() const;
  /** Whether it is of the look made of flat triangles. */
  bool faceted() const { return surfaceKind(style.surface) == SurfaceKind::faceted; }
  /** The levels this character can be shown at (`setLevel`), as the options of each, every one filled in: one, unless it was made with several. None for the full build. */
  List<game::GameSettings> levels() const;
  /** Which of its `levels` is shown; with a worker, the one asked for, which may still be on its way. */
  int level() const { return at; }
  /** The build that is shown, as arrays and pictures; null for the full build. */
  const std::shared_ptr<const game::GameData>& gameBuild() const { return data; }

  /**
   * Show the character at another of its levels: the same skeleton, in the pose it is in, under another mesh. The
   * clip goes on, a hand keeps what it holds, the face what it wears, and the things the outfit keeps are those of
   * the new level wherever they are (in the scabbard, in a hand). A level that came with the build (a pack of
   * several) or was shown before is there at once: its meshes and its texture stay on the card, so a game can change
   * level by distance every frame. One that is not at hand is built first (in the worker if there is one: the level
   * shown stays until it arrives). A change to the character builds the level shown again and forgets the others,
   * which are then built when they are next asked for.
   */
  virtual void setLevel(int i);

  /**
   * The point between the two eyes as the head is now, in the space `object` stands in when `world` (default), or in
   * the character's own: where the camera of who plays it goes (`FirstPerson`).
   */
  Vec3 eyePoint(bool world = true);

  /** A bone to parent props to (weapons in a hand, a pet on a shoulder…). */
  Joint* getBone(Bone bone) const { return bones[bone]; }
  Joint* getBone(std::string_view name) const { return bones[boneOf(name)]; }
  /** The shoulders' own bones go with the arms, whatever turned those (`TURN_BONES`): `update` does this, and whoever turns an arm after it does it again. */
  void turnShoulders();

  /**
   * The clip that plays goes on at another speed from where it is (1 as it was drawn, 0 standing still), without beginning
   * again: a wind-up fitted to the time a game has for it, and what comes after the blow to another. False where none plays.
   */
  bool pace(double speed);
  /**
   * The clip that plays stays as it is until `resume`: from now on, or from the moment it comes to `at` seconds (a one-shot
   * that is past it already stays where it is, a loop goes round to it). It comes there to the moment, however long the
   * steps are, so a mark that lies behind it is not told before it goes on; one that lies right there is told as it
   * arrives. What is laid over it goes on, and so does a cross-fade. False where none plays.
   */
  bool pause(const Opt<double>& at = {});
  /** Whether what plays stands where `pause` has it, for `resume` to let it go on. */
  bool staying() const { return stays && stays->there; }
  /** What was paused goes on from where it stays. False where nothing was. */
  bool resume();

  /** Stop all that plays, and back to the T-pose. */
  virtual void stop();
  /** Back to the T-pose. */
  void resetPose();

  /**
   * The moving face: it wears what the playing clip asks for, looks about and blinks by itself, and does as it is
   * told (`expression().face = "angry"`, `expression().talking = true`, `expression().lookAt(point)`). The first use lays
   * the face shapes over the head and the eyes (see `expression.h`); a character that never asks for it is built
   * without them.
   */
  Expression& expression();
  /**
   * Body language: a posture of the trunk, the shoulders and the head over whatever plays, with the small motions of
   * a feeling (`bearing.h`). It does nothing until asked: `bearing().follow = true` has the body go with every
   * expression the face is told to wear (`BODY_LANGUAGE`), `bearing().as = "slump"` holds one of the person's own.
   */
  Bearing& bearing();
  /**
   * Wear an expression whatever plays (none: the clip's own again), as `expression().face` does, and say in the same
   * breath whether the body goes with it: `.body = 1` and it takes up the bearing and the motions of that
   * expression (a bowed head with `ashamed`, a start with `startled`), a number for more or less of them, and
   * left out the body stays as it was told last.
   */
  void express(const Opt<FaceName>& face, const ExpressOptions& opts = {});

  /**
   * Put something in a hand: it is parented to that hand's grip point (see `hold.h` for which way a thing
   * should face) and the fingers close round it whatever clip plays. Clips drawn for a tool turn the grip
   * point themselves, so the thing points where the work is. With `.place = false` it is not made the hand's child:
   * it stays where it is in the scene and `carried(hand)` says where the hand has it.
   *
   * A thing that was somewhere in the scene goes back there when it is let go. A hand that is full lets go of what
   * it had first, and a thing the outfit keeps (the holster's pistol) goes back to its place.
   */
  void hold(Object3D* object, Hand hand = Hand::R, HoldOptions opts = {});
  /** Whether a hand can take anything: a hand that is not there takes nothing, a false hand or a hook does as a hand does. */
  bool canHold(Hand hand) const;
  /**
   * Let go of what a hand holds; it is returned. One that was somewhere in the scene when it was taken is left there,
   * where the hand had it; any other is taken off the character (one the scene has taken out of the hand meanwhile
   * stays where the scene put it). `ease`: seconds over which the fingers open again
   * (default 0: at once).
   */
  std::shared_ptr<Object3D> release(Hand hand, double ease = 0);
  /** A hand lets go of what it has, to have something else or nothing: a thing the outfit keeps goes back to its place. */
  void putAway(Hand hand);
  /** Where what a hand holds goes back to when it is let go: what it was in in the scene when it was taken, or null. */
  Object3D* fromOf(Hand hand) const;
  /**
   * Where a thing held with `place` false is as the hand has it now: its matrix in the scene, for whoever moves it
   * there. None where the hand has nothing, or carries what it has itself.
   */
  Opt<Mat4> carried(Hand hand);
  /** The grip a hand has its thing by, for a thing that says how it is taken (`handling.h`). */
  std::shared_ptr<const Grip> gripOf(Hand hand) const;
  /**
   * The thing in a hand is in it another way: by `grip`, at once. For a thing that moves in the hand while it is held
   * (a handle that turns in the fist: a case kept hanging by `performer.keep`, or turned to be laid down; a thing
   * the fingers lie on, as the thumb comes under it). The fingers are as the grip has them.
   */
  void regrip(Hand hand, const std::shared_ptr<const Grip>& grip);
  /**
   * Shape the fingers of a hand that holds nothing, `weight` of the way from what the clip has them doing: a hand
   * opened for the thing it is going to (`grip.open`), or closed on something it does not take (`grip.fingers`). A
   * `hold` that follows closes from there. None or no weight gives the fingers back to the clip.
   */
  void shape(Hand hand, const Opt<FingerTurns>& fingers, double weight = 1);
  /** The thing the outfit keeps at a carry point, as an object of its own: null where it keeps none, or where the build was made with it drawn on the figure. */
  virtual Object3D* thing(const CarryId& id);
  /** Every thing of the outfit's that is an object of its own. */
  virtual List<Object3D*> thingsOut();
  /**
   * Put a thing on a carry point: what a hand holds (`stow(Hand::R, "hipL")`) or any object made the way a held thing is.
   * It sits there as it is carried, a sword hilt up in the scabbard, a pistol butt back in the holster.
   */
  void stow(Object3D* what, const CarryId& id);
  void stow(Hand what, const CarryId& id);
  /** What a hand holds, if anything. */
  Object3D* holding(Hand hand) const { return held[hand] ? held[hand]->object.get() : nullptr; }

  /** The skinned meshes of one slot (or of the body, "body"), e.g. to add outlines or swap materials. */
  List<SkinnedMesh*> getMeshes(std::string_view owner) const;
  /** Every mesh by its name, `<slot>_<channel>`, in the order they are drawn. */
  const Meshes& allMeshes() const { return meshes; }
  /**
   * How far what the character wears stands before its left and its right eye, in metres from the front of the eye:
   * the lens and frame of its spectacles, the cup of a goggle, a visor; 0 for a bare eye. What a clip brings to the
   * eye stops there (`ClipInfo.toEye`: the eyepiece of `Spyglass`).
   */
  V2 beforeEye() const { return {eyes[0] / 1000.0, eyes[1] / 1000.0}; }
  /** Triangle and vertex totals of the current build; for a game build, also what it was made from. */
  struct Stats { int triangles = 0, vertices = 0, meshes = 0; Opt<game::GameStats> game; };
  Stats stats() const;

 protected:
  anim::PerHand<Opt<Held>> held;
  /** A hand that has nothing but is shaped for something: opened for what it is about to take, or opening after it let go. */
  struct Loose { std::shared_ptr<HandGrip> fingers; double w = 0, rate = 0; };
  anim::PerHand<Opt<Loose>> loose;
  std::unique_ptr<Expression> live;
  std::unique_ptr<Bearing> carriage;
  Meshes meshes;
  ActionPtr action;
  /** The clips on their way in and out: how much of the body each has, and what it takes to get where it is going. */
  struct Blend { ActionPtr action; double w = 0; int to = 0; double rate = 0; };
  List<Blend> blend;
  Blend* blendOf(const AnimationAction* a);
  /** What of the configuration a finished figure goes by: its style, the detail it was made at, what is worn (and on which side), the better hand, what is missing. */
  Style style = resolveStyle();
  double detail = 1;
  Named<PartSelection> parts;
  bool leftHanded = false;
  Opt<Missing> missing;
  /** The hand a walking aid is in, kept closed on it while it holds nothing else. */
  std::shared_ptr<HandGrip> aidGrip;
  /** The levels a game build can be shown at (`setLevel`): the options of each and the size its face is painted at. `game()` is the one at `at`. */
  struct Rung { game::GameOptions game; int face = 0; };
  List<Rung> ladder;
  int at = 0;
  /** Builds of the other levels that are of the character as it is now, with their meshes if they were shown: at hand for `setLevel`. */
  std::map<int, Parked> parked;
  /** Counts the changes that make every build stale; and what the build shown is of. */
  int rev = 0;
  struct Shown { int rev = 0, at = 0; };
  Opt<Shown> shown;
  Opt<game::GameStats> gameStats;
  /** How far what is worn stands before the left and the right eye, in whole millimetres: what a clip that brings a thing to the eye is baked for. */
  std::array<int, 2> eyes{};
  /** The kept things that are out as objects of their own (`thing`), so not drawn with their parts. */
  List<CarryId> out;
  Named<std::shared_ptr<Group>> things;
  /** On a game build: the things that are out as the bake made them, by carry point. */
  Named<game::GameMesh> baked;
  /** The build shown is lent: other characters made of the same data show the same meshes (`fromGameData` with `share`). */
  bool sharing = false;
  struct RigKey { BodyParams body; double real = 0; bool operator==(const RigKey&) const = default; };
  Opt<RigKey> rigKey;
  std::shared_ptr<const game::GameData> data;

  explicit Figure(Str name);

  /** The options of the game build shown, as they were given; null for the full build. */
  const game::GameOptions* game() const { return at < int(ladder.size()) ? &ladder[at].game : nullptr; }
  /** Make the build of the level shown. */
  virtual void build() = 0;
  /** A build is shown: a new skeleton with it, or things kept elsewhere, and what plays has to follow. */
  virtual void settle(bool newRig) {}
  /** Begin a clip in place of what plays, over `fade` seconds. `apart`: what played was several clips, each of which has said what it has of the body. */
  ActionPtr start(const ClipPtr& clip, bool loop, const StartOptions& opts, bool apart = false);
  /** What plays, where its time is the figure's own to keep. */
  virtual AnimationAction* timed() const { return action.get(); }
  /** Where the clip that plays is to stay, and whether it has come there. */
  struct Stays { double at = 0; bool there = false; };
  Opt<Stays> stays;
  /** Before the mixer's step: a clip that is to stay somewhere goes no further than there. */
  void stay(double dt);
  /** Clips on their way in and out, a frame further. */
  void cross(double dt);
  /** After the clips: body language over them, then the hands on what they hold. */
  void limber(double dt);
  /** The things on it that have a cord (`cord.h`), and what a cord does not go through. */
  virtual List<Object3D*> corded();
  /** The cords of what it has go by where the hand has it now, over its own ground, clear of its trunk, its head and its legs. */
  void trail(double dt);
  /** The face goes with what `lead` plays. */
  void look(double dt, const AnimationAction* lead);
  /** The marks an action has come to since it was at `from`. */
  void passed(const AnimationAction& action, double from, const Str& name, const Fn<bool(const anim::ClipMark&)>& of = {});
  /** A playing clip has come to a mark: a thing of the outfit's own is taken or put away (`handling`), and whoever listens is told. */
  void atMark(const anim::ClipMark& mark, const Str& name, const AnimationClip& clip);
  /** The face is asked for: the shapes it is moved by have to be there, and it has to know where the eyes are. */
  virtual void giveFace();
  /** How a hand takes a thing of the library's where nothing else is said; none for one that is not (or is not known here). */
  struct Known { Fingers fingers = Fingers::open; bool hangs = false; };
  virtual Opt<Known> known(Object3D* object) { return {}; }
  /** A held thing where its hand has it: at the grip point, or as its grasp says; on its way there, as far as it has got. */
  void lay(Hand hand);
  void settleHands();
  /** What else hangs on the body and goes by what the bones have just done. */
  virtual void settleWorn() {}
  /** A thing in a hand that is drawn by the other (`PropDef.draws`: a bow): its string as far back as that hand is while an arrow is on it, and straight when none is. */
  void draw(Hand hand);
  /** The hand a walking aid is in closes on its handle, while it holds nothing else. */
  void gripAid(const Opt<Hand>& hand);
  void placeBones();
  /**
   * The skeleton for a body. It follows the body sliders alone: a change of
   * clothes leaves it, and the clip playing, as they are. True if it changed.
   */
  bool fit(const BodyParams& body);
  /** Put a game build in the scene in place of the one before: one just made, or one of another level that was at hand, with its meshes if it was shown before. */
  void show(Parked next, int of);
  void show(Parked next) { show(std::move(next), rev); }
  /** The builds of the other levels are of the character as it was: gone, and every build asked for before this is stale. */
  void forget() { rev++, parked.clear(); }
  void drop(std::string_view key);
  /** What the outfit puts before the eyes (metres), to the millimetre. True if that is something else than before. */
  virtual bool setEyes(const V2& before);
  /** Put the carry points the outfit gives on their bones, as nodes named like the place, and take away those it gives no more. Gives back those that are there now. */
  virtual List<KeptData> setCarry(const List<KeptData>& list);
  /** The things that are out as objects follow the outfit: made again when their part was (`fresh`; null: all of them), recoloured, and gone with a part that keeps no such thing. */
  void refreshThings(const List<Str>* fresh);
  /** The thing kept at a carry point as an object, as the bake of the build shown made it: one mesh on the figure's atlas, in a material like its own. False if it made none. */
  virtual bool makeThing(const CarryId& id, Group& g);
  /** Give the things the colours their parts have now: what a bake made has them. */
  virtual void tintThings() {}
  /**
   * A thing made for the hand of its side (`SLEEVED`: a slate lies on that hand with the fingers under its far half),
   * kept by a part worn the other way round: it is the other way round itself, as a prop made for the other hand is.
   */
  bool otherWay(const CarryId& id, const Str& slot) const;
  /** Take a thing's meshes off it, and unless `keep`, itself from wherever it is. */
  void scrap(Group& g, bool keep = false);
  /** Put a geometry in the scene under a name, in place of the mesh that had it before. */
  void place(const Str& key, std::shared_ptr<Geometry> geometry, std::shared_ptr<Material> material);

 private:
  Floats solid;
  /** Carry points that have just been taken away, with what sat on them, until the things have been seen to (`refreshThings`). */
  List<std::shared_ptr<Object3D>> gone;
};

}  // namespace fx
