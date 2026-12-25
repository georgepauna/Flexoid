#pragma once
#include "../Flexoid.h"
#include "../anim/clips.h"
#include "../locomotion.h"
#include "contact.h"
#include "legs.h"
#include "plant.h"
#include "room.h"

namespace fx::world {

/*
 * Flexoids that act in a place: told where to go, which way to face, what to look at and what to lay a hand on, they
 * do it with their own legs, necks and eyes, round what stands in the place and round each other.
 *
 *     Cast cast({.solids = solids({{.at = {0, 0, 1}, .size = Vec3(1.2, 0.75, 0.8)}})});   // a table
 *     const auto ann = cast.add(flexoidA), ben = cast.add(flexoidB);
 *     ann->place(-2, 0, 0);
 *     ann->goTo(0.9, 1, {.face = ben});    // round the table, and facing Ben once there
 *     ben->watch(ann);                     // eyes, head and chest, as far as each goes
 *     // each frame, in place of the flexoids' own update:
 *     cast.update(dt);
 *
 *     ann->take(Hand::R, cup, {.then = [=] { ann->gesture("Drink", {.part = "R"}); }});   // the hand goes to it, has it, and then
 *     ann->sit(chair);                                                                    // walks up to it, turns, sits down
 *
 * A thing that says how it is handled (`handled` in handling.h: where the thumb and the fingers take it, where it is
 * drunk from, what it stands on) is handled so: the hand comes to those spots turned for them and opened as wide,
 * closes on the thing, carries it level in front of the body, brings the part that is drunk from to the mouth as the
 * head is turned just then, and puts it down on its base.
 *
 * The scene is the game's, and stays so. A thing in a hand is not made the hand's: it stays in what it is in, and the
 * cast only moves it there, through `cast.write`, to where the hand has it (a game with physics moves a body there
 * instead). The cast asks the world what it needs (`Terrain`: the ground, what is solid, whether a box is clear) and
 * keeps no world of its own; what is the scene's to say of a thing (how it hangs, where it goes) the scene says, on
 * the thing (`handled`) or with the command (`take(hand, bag, {.keep = hanging, .way = way})`). `cast.on` hears everything
 * that changes hands, as it happens.
 *
 * What to do when is the game's: a `Performer` says whether it is still at it (`busy`) and, to whoever asked with a
 * `then`, the moment it is done, or with a `fail` that it could not be; a command that is overtaken by another never
 * says so. `cast.update` keeps the order a frame needs: everyone means to go somewhere, the legs give the speed for
 * it, bodies are kept apart, the clips and the faces move on, the feet are held to the ground, the look and the reach
 * are laid over the clip, and last what the hands have is put where they have it.
 *
 * Where something else says where everybody is (a server, a player's stick), `lead` gives a performer its place and
 * it goes there on its own legs without deciding anything: see there.
 *
 * (The flexoids are the game's and have to outlive their time in the cast; the things they are told of are held on to
 * for as long as they are told of them.)
 */

class Cast;
class Performer;
using anim::ClipName;

/** What a performer can be told to look at or reach for: a point, a thing (where it is in the scene), another performer (its eyes), or a point worked out each frame. */
class Sight {
  std::variant<std::monostate, Vec3, std::shared_ptr<Object3D>, std::shared_ptr<Performer>, Fn<Vec3()>> on;
 public:
  /** Nothing. */
  Sight() = default;
  Sight(std::nullptr_t) {}
  Sight(std::nullopt_t) {}
  /** (as it is now: a point that moves is given as a function) */
  Sight(const Vec3& point) : on(point) {}
  Sight(Object3D* thing);
  template <class T> requires std::is_base_of_v<Object3D, T> Sight(const std::shared_ptr<T>& thing) : Sight(static_cast<Object3D*>(thing.get())) {}
  Sight(Performer* who);
  Sight(Performer& who) : Sight(&who) {}
  Sight(const std::shared_ptr<Performer>& who) : Sight(who.get()) {}
  template <class F> requires(!std::is_base_of_v<Sight, std::decay_t<F>> && std::is_invocable_r_v<Vec3, std::decay_t<F>&>)
  Sight(F&& each) : on(std::in_place_index<4>, std::forward<F>(each)) {}

  explicit operator bool() const { return on.index() != 0; }
  /** Which it is, or null. */
  const std::shared_ptr<Object3D>& thing() const;
  const std::shared_ptr<Performer>& performer() const;
  bool isFn() const { return on.index() == 4; }
  /** Where it is, in the scene. */
  Vec3 spot() const;
};

/** Which way to face: radians about the vertical (0 along +z), or something to face. */
struct FaceTo : std::variant<double, Sight> {
  template <class N> requires std::is_arithmetic_v<N> FaceTo(N yaw) : variant(static_cast<double>(yaw)) {}
  template <class S> requires(!std::is_base_of_v<FaceTo, std::decay_t<S>> && !std::is_arithmetic_v<std::decay_t<S>> && std::is_constructible_v<Sight, S>)
  FaceTo(S&& on) : variant(std::in_place_index<1>, std::forward<S>(on)) {}
  const double* yaw() const { return std::get_if<double>(this); }
  const Sight* on() const { return std::get_if<Sight>(this); }
};
/** How fast to go: a gait, or metres a second. */
struct Pace {
  ClipName clip = "Walk";
  Opt<double> speed = {};
  Pace() = default;
  Pace(ClipName clip) : clip(std::move(clip)) {}
  Pace(const char* clip) : clip(clip) {}
  template <class N> requires std::is_arithmetic_v<N> Pace(N speed) : speed(static_cast<double>(speed)) {}
};
/** Why something asked for was not done: the seat, or every seat of the thing, is somebody else's; the hand falls short of the place. */
enum class Unable : uint8_t { taken, tooShort };

struct GoOptions {
  Pace pace = {};
  /** Which way to face once there. Left out: as it arrived. */
  Opt<FaceTo> face = {};
  /**
   * It faces `face` all the way, and not the way it goes: it steps back or aside where the way lies so (backing off
   * someone with its eyes on them, a few steps along a counter it works at), and does not turn round to set off.
   */
  bool facing = false;
  /** How much room it leaves others on the way, as `steer`: 1 passes clear, 0 has not looked. */
  double care = 1;
  /** Straight there, not round what is solid. */
  bool straight = false;
  /** Called once it is there and turned. */
  Fn<void()> then = {};
};
/**
 * Somewhere to sit that is not part of anything (a step, the edge of a stage): the top of it under the middle of the
 * hips of whoever sits there, and the way that one faces. A seat that is part of something is said on the thing
 * (`handled(chair, {.seats = …})`), and `sit(chair)`.
 */
struct Seat {
  Vec3 at;
  double yaw = 0;
  /** Metres the one who has sat down draws in what it sits on, the way it faces, and pushes it back by before getting up. */
  double tuck = 0;
};
struct SitOptions {
  Pace pace = {};
  double care = 1;
  /** Seated at a stroke, for one the scene finds sitting. */
  bool now = false;
  /** Which of a thing's seats (`handled(couch, {.seats = …})`). Default: the nearest that is nobody else's. */
  Opt<int> seat = {};
  /** Called once it sits. */
  Fn<void()> then = {};
  /** Called in place of `then` where that seat, or every seat of the thing, is somebody else's (sat on, or being gone to): it stays as it is. */
  Fn<void(Unable why)> fail = {};
};
/** Where a thing is in the scene, and how it is turned. */
struct Where {
  Vec3 at;
  Quat turn;
};
/**
 * How a thing in a hand is held where the scene has it, which the hand alone would not: a case that hangs from its
 * handle, a lantern, a bucket, a slider on a rail. Asked every frame with the thing where the hand alone would have it
 * (`wants`) and the point the hand has it by (`by`, in the scene), it answers where the thing is to be; the hand goes
 * there and round to suit, a `round` handle turning in the fist as far as it may. It is the scene that knows why a
 * thing is held as it is; a flexoid only has to know that it is. `hanging` is one ready made. An empty one: the thing
 * goes as the hand does.
 */
using Keep = Fn<Where(Object3D* thing, const Where& wants, const Vec3& by)>;
/** What a thing is written for: a hand has it, or it is a part of the scene that is moved (a chair drawn in). */
enum class Written : uint8_t { held, part };
/**
 * Writes a thing where the cast has it: `world` is its matrix in the scene. The default puts it there in what it is
 * in; a game with physics moves a kinematic body there as well. The thing itself is to be there when this returns:
 * the cast reads it back the next frame, and one that has gone elsewhere was moved by the scene, and is the scene's.
 */
using Write = Fn<void(Object3D* thing, const Mat4& world, Written why)>;
/** Why a thing left a hand: put down, taken by another hand, freed by the scene (`cast.free`), moved by something other than the cast, or the cast reset. */
enum class LetWhy : uint8_t { put, given, freed, taken, reset };
/** What happened in a frame, in the order it did (`cast.on`, `cast.events`). */
struct CastEvent {
  enum class Kind : uint8_t {
    /** A hand has a thing, taken `from` somebody or from nobody. */
    took,
    /** A thing has left a hand: `why`, and how fast it went (`velocity`). */
    let,
    /** A hand did not get to where it was sent, `by` so many metres. */
    fellShort,
    /** What a hand has has caught on something, and the hand is `by` so many metres from where it would be. */
    blocked,
    /** What somebody sits on has been drawn in or pushed back: `part`. */
    moved,
    /** The ground is gone from under it; it is down again, `drop` metres lower; it has pushed off to leap a gap on its way. */
    fell, landed, leapt
  };
  Kind kind = Kind::took;
  std::shared_ptr<Performer> who;
  Opt<Hand> hand = {};
  std::shared_ptr<Object3D> thing = {};
  std::shared_ptr<Performer> from = {};
  LetWhy why = LetWhy::put;
  Vec3 velocity = {};
  double by = 0;
  std::shared_ptr<Object3D> part = {};
  double drop = 0;
};
/** A thing a hand has, as the cast sees it. */
struct Hold {
  std::shared_ptr<Object3D> thing;
  /** How the scene holds it, if it does. */
  Keep keep;
  /** How fast it goes, metres a second in the scene. */
  Vec3 velocity;
  /** It is held fast by something it caught on (and its holder stands while it is). */
  bool blocked = false;
};
struct WatchOptions {
  /** How much of the turn the head takes of what it can, 0 to 1: the eyes do the rest. 0 looks with the eyes alone. */
  double head = 0.9;
  /** How much the chest helps where the neck is not enough, 0 to 1. */
  double chest = 1;
  /**
   * How much the upper body turns to it from the waist, 0 to 1: at 1 it takes a good half of the turn, as far as a back
   * twists, and the head and the eyes the rest. For one who talks with somebody and cannot turn their feet to them: on
   * a seat, or lying (where a little is a lot: about 0.3).
   */
  double trunk = 0;
  /** The eyes stay on it even where the playing clip sends them somewhere of its own. */
  bool firm = false;
};
struct ReachOptions {
  /** Seconds to get there, and to let go again. */
  double ease = 0.35;
  /**
   * As `reachTo`: the turn the hand is to have in the scene (`handTurn` makes one from the way the fingers run and the
   * way the back of the hand faces), the side the elbow is to be on, the wrist and not the grip to the point. A turn
   * worked out each frame goes with what the hand is on: a palm laid to one's own jaw, as the head has it now. With
   * none, the hand is turned as the clip has it, wherever the arm takes it.
   */
  Of<Quat()> turn = {};
  Opt<Vec3> pole = {};
  bool wrist = false;
  /** False: to the thing's own place with the hand as it is, though the thing says where it is taken hold of (handling.h). */
  bool grasp = true;
  /**
   * The point of the thing in the hand that goes there, in place of the hand's own grip point: in the thing's space,
   * or one of its `spots` by name. The tongue of a belt to its buckle, the foot of a staff to the ground, a key to a lock.
   */
  Opt<std::variant<P3, Str>> by = {};
  /** Called once the hand is there. */
  Fn<void()> then = {};
  /**
   * Called where the hand cannot get there, or can no longer keep to it. Whether it can is asked as it is sent, of the
   * place and of the way there (`docs/INTERACTION.md`, "A hand that reaches"): one that cannot does not set out, and
   * one sent on from another place comes back from that. One that was there and has lost the thing it was on (it has
   * gone out of reach) stays reaching: it is the caller's to call back.
   */
  Fn<void(Unable why)> fail = {};
};
struct PointOptions {
  /** `finger`: the index finger out and the others curled. `open`: the whole hand, flat, as one shows a way. */
  enum class With : uint8_t { finger, open };
  /** `down`: the back of the hand up. `in`: the thumb up, the palm to the body's middle. */
  enum class Palm : uint8_t { down, in };
  /** Seconds for the arm to come up, and to come down again. */
  double ease = 0.45;
  With hand = With::finger;
  Palm palm = Palm::down;
  /** Called once the arm is out. */
  Fn<void()> then = {};
  /** Called where the arm does not go that way (behind its own back): turn to it first. */
  Fn<void(Unable why)> fail = {};
};
/** How a hand holds a thing: `HoldOptions`, each as it was said or left to the cast. */
struct HeldHow {
  Opt<Fingers> fingers = {};
  Opt<FistGirth> thick = {};
  std::shared_ptr<const Grip> grip = {};
  Opt<double> ease = {};
  /** Whether it goes into the hand; left out, as it comes: a thing of the scene stays in what it is in. */
  Opt<bool> place = {};
  Opt<bool> hangs = {};
};
struct TakeOptions {
  /** Seconds for the hand to get there, and as long to come back. */
  double ease = 0.5;
  /** The eyes go with the hand for as long as it is on its way: one looks at what one takes. */
  bool look = true;
  /** How the hand holds it (`flexoid.hold`). */
  HeldHow hold = {};
  /** In the hand at once: for one the scene finds holding it. */
  bool now = false;
  /** How the scene holds it while it is in the hand (see `Performer::keep`): for this hold, and gone with it. */
  Opt<Keep> keep = {};
  /**
   * The way it comes out from where it is, in the scene (out of a cupboard: towards the room), before the hand brings
   * it back: it goes that way until it can come back clear of what is solid, as far as `by` metres (default 0.5).
   * Left out: up, as far as 0.2 m, off what it stands on. Only for a thing with a `box`, and only where the world can
   * say what is clear (`Terrain::overlap` and `sweep`).
   */
  Opt<Vec3> way = {};
  Opt<double> by = {};
  /** Called once the thing has changed hands. */
  Fn<void()> then = {};
  /** Called in place of `then` where the hand could not get there: the hand comes back, as it was. */
  Fn<void(Unable why)> fail = {};
};
struct PutOptions {
  /** As `TakeOptions`. */
  double ease = 0.5;
  bool look = true;
  /** What it is left in, once it lies: default whatever it is in already. */
  std::shared_ptr<Object3D> onto = {};
  /** How it is to lie, in the frame of what it lies in (`onto`, or what it is in). Left out: stood on its base, as it is brought. */
  struct Turn : Quat {
    Turn(const Quat& q) : Quat(q) {}
    Turn(const Euler& e) { setFromEuler(e); }
  };
  Opt<Turn> turn = {};
  /** One of the ways it lies (`handled(thing, {.lies = …})`), in place of standing on its base. */
  Str lie = {};
  /** The side of it that is turned to its holder (its own -Z, or where it is drunk from) is turned to this: a way (radians, as `yaw`) or something there. */
  Opt<FaceTo> face = {};
  /** Called once the thing lies where it was put; in place of it, where the hand could not get there. */
  Fn<void()> then = {};
  Fn<void(Unable why)> fail = {};
};
struct GiveOptions {
  /** As `TakeOptions`. */
  double ease = 0.5;
  bool look = true;
  /** The hand the other takes it with. Default: the empty one that is nearer. */
  Opt<Hand> hand = {};
  Fn<void()> then = {};
  Fn<void(Unable why)> fail = {};
};
/** `Performer::stand`. */
struct StandOptions {
  double fade = 0.35;
  /** The other way round, left for right; or not; left out, as the character plays the clip. */
  Opt<bool> mirror = {};
};
/** `Performer::play`: `PlayOptions`, and what comes after. */
struct ActOptions {
  Opt<double> fade = {};
  Opt<bool> loop = {};
  Opt<double> speed = {};
  double at = 0;
  Opt<bool> mirror = {};
  /** It stays in the clip's last pose. */
  bool hold = false;
  /** Called once the clip has been played out. */
  Fn<void()> then = {};
};
/** `Performer::gesture`: `GestureOptions`, and what comes after. */
struct ShowOptions {
  Opt<double> fade = {};
  Opt<bool> loop = {};
  Opt<double> speed = {};
  anim::GesturePart part = {};
  Opt<double> hold = {};
  Opt<bool> mirror = {};
  /** Called once a gesture that plays once has played out. */
  Fn<void()> then = {};
};
struct PerformerOptions {
  /** What is moved about the scene: the flexoid's own `object`, or something it is inside. */
  std::shared_ptr<Object3D> root = {};
  /** How it stands when it has nothing else to do. */
  ClipName stance = "Idle";
  /** The stance the other way round, left for right (`stand(name, {.mirror = true})`): the weight on the other leg, so that two who stand alike are not one figure twice. Default: as the character plays the clip. */
  Opt<bool> mirror = {};
  /** Plays a clip, where something stands between this and the flexoid. Default: `flexoid.play`. */
  Fn<ActionPtr(const ClipName& name, const PlayOptions& opts)> play = {};
};

// ---- what is solid -------------------------------------------------------------------------------------------------

/**
 * A spot kept out of what is solid: moved out of every box and away from every post it is in, by the shortest way,
 * `room` metres clear of it. `y` and `height` say what stands there (what is overhead or underfoot is not in its way).
 * Moves the spot it is given.
 */
Vec3& keepOut(Vec3& p, const Solids& solids, double room = 0, double height = 1.75);
Vec3& keepOut(Vec3& p, const Solid& solid, double room = 0, double height = 1.75);

/**
 * The way from one spot to another round what is solid, for a body that takes `room` metres to each side: the marks
 * to pass, the last of them the place itself. It is a way the walker is let go (`Performer`, which holds a body off
 * what is solid by the same rule): no nearer anything than a body is held off it (half its room), but that a body
 * which is nearer than that already is not thrown out, only kept from coming nearer still, and that the last of the way
 * comes as near as the place lies. Of such ways the shortest, a stretch counted longer where it is nearer something
 * than it need be: the body's room off what it only passes, a little more than it is held off what the start or the
 * place lies near. So it goes on along a gap it just fits and through a door it just fits, and round by the open where
 * that is not much further. Where there is no such way, one that only keeps out of what the start or the place lies
 * right up against; where there is none, straight there.
 */
List<Vec3> wayRound(const Vec3& from, const Vec3& to, const Solids& solids, double room = 0.3, double height = 1.75);

// ---- the cast ------------------------------------------------------------------------------------------------------

/** The writer a cast has unless it is given one: the thing is put there in what it is in. */
void writeInto(Object3D* thing, const Mat4& world, Written why = Written::held);

struct CastOptions {
  Opt<Terrain> terrain = {};
  Solids solids = {};
  Write write = {};
  std::shared_ptr<Object3D> loose = {};
};

/** Everyone who acts in one place, and the place: its ground and what stands in it. */
class Cast {
 public:
  /** The world, as far as the cast asks it: the ground, what is solid, whether a box is clear (`solidWorld` makes one from boxes). */
  Terrain terrain;
  /** What nobody walks through where the terrain does not say (`terrain.solids`): the list the cast was given, to be changed as the scene does. */
  Solids own;
  /** Puts a thing where the cast has it (a thing in a hand, a chair drawn in): default `writeInto`. */
  Write write;
  /** Where a thing that was in nothing goes when it is let go of: default, what the one who had it stands in. */
  std::shared_ptr<Object3D> loose;
  Rooms rooms;
  List<std::shared_ptr<Performer>> all;
  /** What happened in the last `update`, in the order it did. */
  List<CastEvent> events;

  explicit Cast(const CastOptions& opts = {});
  Cast(const Cast&) = delete;
  Cast& operator=(const Cast&) = delete;
  ~Cast();

  /** What nobody walks through, as it stands now: the terrain's (`terrain.solids`), or the list the cast was given. */
  Solids solids() const { return around({}); }

  std::shared_ptr<Performer> add(Flexoid& flexoid, const PerformerOptions& opts = {});
  /**
   * Out of the cast: what its hands have is let go of where they have it (`let`, `freed`: a thing the hand had as
   * its own goes into what the holder stands in, or `loose`), a `give` to or from it given up on, and the flexoid's
   * eyes, hands and arms are its own again. The figure itself is not reset: it stays where it was, in the clip it
   * was playing (one that sat still sits, with no seat any more), and its `update` is the game's to call again.
   * To have it as new, `flexoid.play` or `stop` it and put its `object` where it belongs.
   */
  void remove(Performer* p);
  void remove(const std::shared_ptr<Performer>& p) { remove(p.get()); }

  /** Hear of everything that happens, as each frame ends: `fn` is called with each event in turn. Gives the way to stop. */
  Fn<void()> on(Fn<void(const CastEvent& e)> fn);

  /** Once a frame, in place of every flexoid's own `update`. */
  void update(double dt);

  /**
   * Everyone as they were when added, with nothing to do, standing in their stance where they are (one who sat,
   * before its seat, as it stands up): holds end (`let`,
   * why `reset`, a thing the hand had as its own going into `loose`), gestures stop, and keeps, reaches, looks, seats
   * and tucks are forgotten. Nothing in the scene is moved: what the scene has (a chair that was drawn in, a case that
   * was put down) it puts back itself, before this or after.
   */
  void reset();

  /** Takes a thing out of whoever's hand has it, to stay where it is until it is taken up. */
  void free(Object3D* thing) { letGo(thing, LetWhy::freed); }
  /** Who has a thing in a hand, if anybody. */
  std::shared_ptr<Performer> holder(const Object3D* thing) const;

 private:
  friend class Performer;
  /** A give under way: `check`, once a frame, ends it where one side has gone on to something else; `end` where one of the two has left the cast. */
  struct Giving { Performer *a, *b; Fn<void()> check, end; };
  /** A thing let go of, on its way to lie where it was put. */
  struct Laid {
    std::shared_ptr<Object3D> thing;
    std::shared_ptr<Performer> who;
    Hand hand;
    /** The hold was the cast's to tell of. */
    bool own;
    Vec3 from;
    Quat was;
    Vec3 at;
    Quat turn;
    double t, len;
    std::shared_ptr<Object3D> onto;
    const Object3D* parent;
    Opt<Vec3> wrote;
  };

  /** The frames of time there have been: those posed only every few take turns by it. */
  int frame = 0;
  /** How far each thing sat on is drawn in, of its seats' `tuck` (a seat that is part of nothing: by its sitter). */
  std::unordered_map<const void*, double> tucks;
  List<std::shared_ptr<const Fn<void(const CastEvent&)>>> told;
  List<CastEvent> coming;
  /** Gives under way, each until it is done, given up or overtaken. */
  List<std::shared_ptr<const Giving>> gives;
  List<std::shared_ptr<Laid>> laid;

  /** What is solid, less what is on any of `skip` (one of the cast, and what it carries). */
  Solids around(const Skip& skip) const { return terrain.solids ? terrain.solids(skip) : own; }
  /** Whether one is in the cast. */
  bool has(const Performer* p) const;
  /** A give under way between two of the cast; gives the way to forget it. */
  Fn<void()> giving(Giving g);
  void tell(CastEvent e) { coming.push_back(std::move(e)); }
  /** Whether a thing is nowhere of its own, or is part of one of the cast, and so goes into a hand as the hand's. */
  bool bodily(const Object3D* thing) const;
  /**
   * Out of whoever's hand has it: it stays where it is. One the hand had as its own (it was in nothing, or was
   * somebody's) goes into `loose` where the hand had it; one the scene has taken out of the hand stays out.
   */
  void letGo(Object3D* thing, LetWhy why);
  void letGo(Object3D* thing, LetWhy why, double open);
  /**
   * A thing let go of comes to lie where it was put, from where the hand had it (`from`, in the scene) over
   * `len` seconds; then it is told of (`own`: the hold was the cast's to tell of).
   */
  void lay(const std::shared_ptr<Object3D>& thing, const Mat4& from, const Vec3& at, const Quat& turn, double len, const std::shared_ptr<Object3D>& onto, Performer& who, Hand hand, bool own);
  /** A thing (or every thing, null) that was on its way to lie is not any more: taken up, or the cast reset. Its `let` is told now. */
  void unlay(const Object3D* thing, LetWhy why);
  void laidOut(const Laid& l, LetWhy why);
  void lie(double dt);
};

// ---- one who acts --------------------------------------------------------------------------------------------------

/** Made by `Cast::add`, and held by the cast. */
class Performer : public std::enable_shared_from_this<Performer> {
 public:
  /**
   * `still`: standing (or sitting, or lying) as its stance has it. `going`: on its way. `turning`: on the spot.
   * `acting`: a clip of its own is being played out.
   */
  enum class State : uint8_t { still, going, turning, acting };

  Cast& cast;
  Flexoid& flexoid;
  /** What is moved about the scene. */
  const std::shared_ptr<Object3D> root;

 private:
  /** (before the legs, which come to a stand by it) */
  Fn<ActionPtr(const ClipName& name, const PlayOptions& opts)> clip;

 public:
  /** Its feet, held where they come down. */
  Planter feet;
  /** Its legs: the gait for the speed it goes at. */
  Locomotion legs;
  /** The room it takes among the others, and what came of meeting them. */
  Room room;
  const std::shared_ptr<Met> met;
  /** How it stands when it has nothing else to do. Set it with `stand`. */
  ClipName stance;
  State state = State::still;
  /** It stays where it was put (it sits on something, lies on something): nothing pushes it, and its feet are left to the clip. */
  bool fixed = false;
  /**
   * Its feet held where they come down (`feet`). Off, the legs are the clip's: a walk that is led at another speed than
   * the gait's slides a little, which from afar does not show, and a frame costs two ground lookups and two leg solves less.
   */
  bool planting = true;
  /**
   * It leaps the gaps on its way (`goTo`): a hop at a walk, a leap at a run, as wide as that gait leaps and half as
   * wide again. Off, it looks for none, which is a dozen ground lookups a frame less while it walks; either way, one
   * with no ground under it falls (`fell`, `landed`).
   */
  bool leaps = true;
  /**
   * How often it is posed: every `update` of the cast (1), or every second, every third: for one too far off for it to
   * show. Where it is, the way it faces and what its hands have are seen to every frame all the same; the clip, the
   * face, the look and the reach move on when its turn comes, by all the time since they last did, so a gait keeps its
   * step, and no mark and nothing that was to be said when a thing is done is left out or comes twice: each comes up
   * to that many frames late. Its feet are the clip's meanwhile, whatever `planting` says. Those of a cast take turns
   * among themselves, so that as few as can be fall to one frame, whichever of the cast they are at the time: a game
   * sets this by how far off each is and need keep no rota of its own.
   */
  double every = 1;
  /** What the look is making of the head and the chest now, degrees: for whoever wants to see it. */
  struct { double head = 0, down = 0, chest = 0, waist = 0; } looks;
  /** Where it sits, while it does: on a thing, where that seat of it is now. */
  std::shared_ptr<const Seat> seat;

  /** (`Cast::add`) */
  Performer(Cast& cast, Flexoid& flexoid, const PerformerOptions& opts = {});
  Performer(const Performer&) = delete;
  Performer& operator=(const Performer&) = delete;
  ~Performer();

  /** Where it stands: the root's own place, to read and to set. */
  Vec3& at() { return root->position; }
  const Vec3& at() const { return root->position; }
  /** Which way it faces, radians about the vertical: 0 along +z, a quarter turn to its left is +π/2. */
  double yaw();
  void setYaw(double v);
  /** Still at what it was last told: on its way, turning, or playing a clip out. */
  bool busy() const;
  /** Where its eyes are, in the scene. */
  Vec3 eyes();
  /**
   * Where its face is, for whoever films it: its eyes, without what the head does on its neck from one moment to the
   * next. A shake of the head or a nod hardly moves this; a body that walks, leans, sits down or gets up does at
   * once, and a head that stays bowed or turned draws it after over a second or two, so it is where the eyes are
   * whenever the head is still. A camera aimed here holds one who acts and does not tremble with every nod, which
   * one aimed at `eyes()` does: `closeUp`, `overShoulder` and `twoShot` are aimed here.
   */
  Vec3 head();
  /**
   * The way its face is turned, round the upright, radians: its body's way (`yaw`) and as far as its look has turned
   * its head and chest to what it watches. Not what a clip does with the head: a shake of it is no turn.
   */
  double facing();

  /** Put somewhere at a stroke, facing a way (left out: as it does). `y` for a floor that is not the ground's, or for the top of what it sits or lies on. */
  Performer& place(double x, double z, Opt<double> yaw = {}, Opt<double> y = {});

  /**
   * Moved from outside: for a game in which something else says where everybody is (a server, a player's stick).
   * Give it its place as often as it is known, every frame or a few times a second: the body goes from where it is
   * to the place given last in the time the places come at, so places that come evenly make an even walk one place
   * behind (a game that smooths what it hears itself calls this every frame, and the body is there every frame).
   * The legs take the gait for the speed it is moved at, the feet stay where they come down, and it faces `yaw`,
   * or the way it goes where none is given; moved backwards or sideways of the way it faces, it steps back or
   * aside. A place more than three metres off is gone to at a stroke.
   *
   * Whoever leads it has seen to the rest: it is not pushed by the others, not kept out of what is solid and not
   * put on the ground (`y`, or the terrain's height where none is given). Everything else is as ever: `watch`,
   * `reach`, `take`, `put`, `give`, `stand`, `play`. `sit` sits it down from where it stands, so lead it to
   * `seatFront(seat)` first; while it sits, and as it sits down and gets up, where it is led is not taken.
   * `lead(nullptr)` hands it back to stand where it is; `goTo` and `turnTo` do so too, and walk it themselves.
   */
  Performer& lead(double x, double z, Opt<double> yaw = {}, Opt<double> y = {});
  Performer& lead(std::nullptr_t);

  /** Where a body stands to sit down on a seat, and the way it faces there: where to `lead` it before `sit`, and where it stands again after `rise`. */
  struct Front { double x, z, yaw; };
  Front seatFront(const Seat& seat);

  /**
   * How it stands (or sits, or lies) from now on when it has nothing else to do: a clip that loops. `mirror` has it the
   * other way round, left for right (the weight of `Listen` on the other leg, so that two who listen are not one
   * figure twice), or not (`false`); left out, as the character plays the clip.
   */
  Performer& stand(const ClipName& name, const StandOptions& opts = {});

  /**
   * Play a clip out with the whole body, and go back to the stance when it is done; a clip that ends in another than it began in
   * (`ClipInfo::into`: a draw into its guard) goes on into that and stays in it until told something else. `hold` stays in the clip's last pose.
   * A clip that loops (`ClipInfo::loop`: `Wave`, `Talk`, `Write`) is not played out: it becomes the stance
   * (`stand`, the other way round with `mirror`), null is given back and `then` is never called. `loop = false` plays it once round as any other clip.
   * Arms and a head over whatever the legs do are a gesture: `flexoid.gesture`.
   */
  ActionPtr play(const ClipName& name, const ActOptions& opts = {});

  /**
   * Go to a place: round what is solid (`cast.solids`), bending its way round the others, slowing into the last steps,
   * and there to the hand's breadth; then turned to `face`. From a standstill it turns first if the way lies behind it
   * (with `facing` it faces `face` from the first step, and goes backwards or sideways of that as the way lies); one
   * who sits gets up first (`rise`).
   */
  Performer& goTo(double x, double z, const GoOptions& opts = {});

  /**
   * Jump, that high (metres the body is thrown up; left out, as high as its gait leaps by itself): on its way
   * somewhere, off the next foot that can push off, and on in step from where it comes down; standing, on the spot,
   * and `then` when it stands again. Sent somewhere meanwhile, it goes as soon as it has landed.
   */
  Performer& jump(Opt<double> height = {}, Fn<void()> then = {});

  /** Turn on the spot, with the feet: to a way to face (radians), or to face something. */
  Performer& turnTo(const FaceTo& face, Fn<void()> then = {});

  /**
   * Sit down on something: it walks to the front of the seat, turns its back to it and sits (`SitDown`, into `Sit`).
   * From then on it stays put (`fixed`) until `rise`, on the seat wherever that goes. A thing says where it is sat on
   * (`handled(chair, {.seats = …})`); a seat that is part of nothing is a `Seat`. The seat is where the top of the thing
   * is under the hips and the way the sitter faces: the character is set to it seat to seat (`flexoid.contacts("Sit")`),
   * so a chair of any height takes any body, the feet hanging or sinking by the difference. The solid of the chair
   * itself is no obstacle to the one who sits on it. A seat is this one's from the call: nobody else sent to the same
   * thing goes for it, and one that is somebody else's is `fail(Unable::taken)`. One who sits somewhere else gets up first.
   *
   * A `Seat` held by a pointer is the same one whenever it is given, and may be moved with its sitter on it; one given
   * as it is, is as good as new each time.
   */
  Performer& sit(Object3D* thing, const SitOptions& opts = {});
  Performer& sit(std::shared_ptr<const Seat> seat, const SitOptions& opts = {});
  Performer& sit(const Seat& seat, const SitOptions& opts = {}) { return sit(std::make_shared<const Seat>(seat), opts); }

  /**
   * Get up from where it sits (`StandUp`), to stand before the seat as it stood before it sat down, having pushed a
   * seat that was drawn in back first. Told again as it gets up, it is `then` that changes; with nothing to get up
   * from, `then` is called at once.
   */
  Performer& rise(Fn<void()> then = {});

  /** Stop where it is and stand. */
  Performer& halt(bool stand = true);

  /**
   * Look at something with the eyes, the head and the chest, each as far as it goes and the eyes first: until told
   * otherwise, wherever it or the thing goes. What is behind it is not looked at (turn to it with `turnTo`). Null lets go.
   * With `trunk` the upper body turns to it from the waist as well: one on a seat turned to whom it speaks with. One
   * that lies turns about its own length, the head on its pillow, wherever the thing is.
   */
  Performer& watch(const Sight& on, const WatchOptions& opts = {});

  /**
   * Take a hand to something and keep it there, over whatever the clip has made of the arm; null gives the arm back.
   * Where the thing is further off than the arm is long (on a table, low down), the trunk leans to it. A free hand
   * sent to a thing that says where it is taken hold of (a handle, a rail: `handled`) closes on it there.
   */
  Performer& reach(Hand hand, const Sight& on, const ReachOptions& opts = {});

  /**
   * The hand points at something, however far off, until `point(hand, nullptr)`: the arm out towards it from the
   * shoulder, the hand along the way. It goes on pointing at a thing that moves, and as the body turns.
   */
  Performer& point(Hand hand, const Sight& on, const PointOptions& opts = {});

  /**
   * Take a thing in a hand: the hand goes to it, closes on it (`flexoid.hold`) and comes back with it. The eyes go
   * with the hand. Stand within reach of it first: an arm and a bow of the trunk, about 0.9 m from the shoulder.
   * A thing that says how it is taken (`handled`) is taken so, from the side the arm comes from. Where the hand cannot
   * get to it, `fail` is called and the hand comes back empty: the fingers close on nothing they are not at.
   */
  Performer& take(Hand hand, Object3D* thing, const TakeOptions& opts = {});

  /**
   * Says how the thing in a hand is held where that is not the hand's to say (see `Keep`): for the hold the hand has
   * now, or else for the next thing it takes; it ends with that hold. An empty one: the thing goes as the hand does
   * again, which is how everything is held that nothing is said of. `take(hand, thing, {.keep = …})` says it with the take.
   */
  Performer& keep(Hand hand, const Keep& keep);
  /** What a hand has, as the cast sees it; null where it has nothing. */
  std::shared_ptr<const Hold> has(Hand hand) const;

  /**
   * Put down what a hand holds: the hand takes it to the place, lets go and comes back. The thing stays in what it is
   * in (or is left in `onto`), with the `turn` asked for, or turned as it was in the hand. A thing that says how it is
   * handled is stood on its base there, the way up it stands (or laid one of the ways it `lies`), the hand turning it
   * so on the way; it comes to lie over the moment the fingers take to open, and is told of then (`let`, `put`).
   */
  Performer& put(Hand hand, const Sight& at, const PutOptions& opts = {});

  /**
   * Hand what is in a hand to someone else: both reach to where their hands meet, the thing changes hands, and both
   * come back. The other takes it with `opts.hand`, or the empty hand that is nearer. The two stand within reach of
   * each other first: about 1.2 m between them. A hand sent elsewhere ends it: the giver's before it has given it
   * says nothing, the other's before it has it is `fail`, and once it has it, `then`.
   */
  Performer& give(Hand hand, Performer& to, const GiveOptions& opts = {});

  /**
   * Lay a gesture over whatever the body does (`flexoid.gesture`), and say when it is done: `then` once one that
   * plays once has played out, as it begins to let go. One that is stopped or played again before then says nothing.
   */
  ActionPtr gesture(const ClipName& name, const ShowOptions& opts = {});
  /** The gestures end (`flexoid.letGo`): all of them, or those of a `part`. */
  void letGo(const ShowOptions& opts = {});

 private:
  friend class Cast;
  /** What an arm is at, and a thing in a hand (perform_arm.h). */
  struct Arm;
  struct Holding;
  /** One seat of a thing. */
  struct Pick { std::shared_ptr<Object3D> thing; int index = 0; };
  /** What the legs of one that is moved another way than it faces are at: nothing, their `gait`, or a clip that steps back or aside. */
  struct Steps { Str legs; ActionPtr action; };
  struct Bound : Steps { Pace pace; Opt<FaceTo> face; double care = 1; bool straight = false, facing = false; Vec3 go; };
  struct Spin { double from = 0, by = 0, t = 0, len = 0; bool clip = false; };
  /** The clip the whole body plays out (`down`: the sitting down of a `sit`). */
  struct Part { ActionPtr action; ClipName name; bool hold = false, down = false; };
  struct Shift { Vec3 from, to; double t = 0, len = 0; Fn<void()> then; };
  struct Hitch { Vec3 by; double from = 0, to = 0, done = 0, t = 0, len = 0; Fn<void()> then; };
  struct Rising { Fn<void()> then; Opt<Pick> pick; };
  struct Led : Steps { Vec3 to; Opt<double> yaw; double t = 0, every = 0; Vec3 going; };
  struct Air { Vec3 v; double from = 0, t = 0; bool clip = false, on = false; };
  struct Across { Vec3 to; bool off = false; double t = 0, y = 0; };

  /** How the root is turned, as angles about its axes, and the turn that was of: whoever turns it otherwise is asked anew. */
  Euler turned;
  Quat turnedAs;
  /** How far the eyes are from where a head straight on its neck would have them (`head`), as the root is turned and eased over a second and more; and where they were in the last frame. */
  Opt<Vec3> headOff;
  Vec3 eyesWere;
  List<Vec3> way;
  std::shared_ptr<Bound> bound;
  std::shared_ptr<Spin> spin;
  Fn<void()> then;
  std::shared_ptr<Part> part;
  Vec3 slide;
  struct Gaze { Sight on; double head = 0, chest = 0, trunk = 0; bool firm = false; };
  Opt<Gaze> gaze;
  anim::PerHand<std::shared_ptr<Arm>> arms;
  /** The thing it sits on, and which of its seats; the one it is on its way to sit on; and that seat as it is now. */
  Opt<Pick> sitsOn, going;
  /** It is getting up: what is done once it stands, and the seat it is to sit on then. */
  std::shared_ptr<Rising> rising;
  const std::shared_ptr<Seat> mine = std::make_shared<Seat>();
  /** Gestures that say when they are done. */
  struct Gestured { ActionPtr action; Fn<void()> then; double fade = 0, t = 0; };
  List<Gestured> gestured;
  ClipName upright = "Idle";
  /** Which way round the stance is played, and the one it stands in again when it gets up: left for right, or not, or as the character plays the clip. */
  Opt<bool> flipped, uprightFlipped;
  std::shared_ptr<Shift> shift;
  /** The seat being drawn in or pushed back with its sitter on it (from and to how far in), and how far in it is now, 0 to 1 of its `tuck`. */
  std::shared_ptr<Hitch> hitch;
  /** Sat down while it could not draw its seat in (another was on the way to it, or moving it): it does once it can. */
  bool owed = false;
  /** Getting up while another draws in or pushes back what it sits on: once that is done, it pushes it back and gets up. */
  Fn<void()> waitUp;
  /** How far a seat that is part of nothing has been drawn in, and the hands laid on it to move it (on which errand each). */
  Vec3 drawn;
  struct Steady { Hand hand; int errand; };
  List<Steady> steady;
  /** What is said once it is done with what it was last told; asked whether it still is what it was. */
  std::shared_ptr<const Fn<void()>> after;
  /** The solids the place it was last sent to lies right up against: on the last of the way there, and once there, it is let as near them as that lies. */
  Solids free;
  /** How far off each solid it was, of those it was nearer than a body is kept, when it was last held: it is not thrown back out, only kept from coming nearer. */
  List<std::pair<std::shared_ptr<Solid>, double>> nigh;
  struct Glance { Sight on; Hand hand; };
  Opt<Glance> glance;
  double walked = 0;
  /** The last mark on the way it has passed. */
  Opt<Vec3> passed;
  /** Whether it is making for the first mark of its way already, the nearest it has come to it, and how long since it last came nearer. */
  bool making = false;
  double best = INF, stall = 0;
  /** The place it was last sent to, or stood up at: what that lies right up against (`free`) holds it no nearer than that. */
  Vec3 goal;
  bool lost = false, eyed = false;
  anim::PerHand<double> fed;
  bool bent = false;
  /** How far the trunk is leant for the hands this frame, back and aside, and turned at the waist, degrees. */
  V3 leant{};
  /** The body's own frame once it lies (`lie`), and whether the look turns about that and not about the root. */
  Mat4 lain;
  bool lies = false;
  /** Counts the times it has been reset: what was to be said before is not. */
  int epoch = 0;
  anim::PerHand<bool> firm;
  /** Nothing under it: how it goes (metres a second), the height it left the ground at, how long it has fallen, and whether it is in the clip of a fall yet. */
  std::shared_ptr<Air> air;
  /** Down from a fall on its way somewhere: the clip that takes the landing, after which it goes on. */
  ActionPtr landing;
  /** In a jump of its own: the height it stands at under it, how far over that it is and how fast that changes. */
  struct Lift { double base = 0, y = 0, v = 0; };
  Opt<Lift> lift;
  /** A jump on the spot, with what comes after it. */
  struct Hop { Fn<void()> then; bool off = false; };
  Opt<Hop> hop;
  /** A leap over a gap on its way: where it has to come down at the nearest and how high the ground is there, and the height it flies over (from where it pushed off to there). */
  std::shared_ptr<Across> across;
  /** Posed every few frames (`every`): its turn among those of the cast that are (the cast's to give, every frame), the time since it was last posed, and whether it ever was. */
  int turn;
  double unposed = 0;
  bool posed = false;
  /** Led from outside (`lead`): the place given last, how long ago and how often places come, how it is moving, and what its legs make of that. */
  std::shared_ptr<Led> led;

  /** How big it is against a body of 1.75 m. */
  double size() const { return flexoid.rig.params.height / 1.75; }
  /** What the look turns about. */
  Framed about() const { return lies ? Framed(lain) : Framed(root); }
  /** The stance played: the way round it was asked for (`stand`). */
  ActionPtr rest(double fade);
  PlayOptions asStood(PlayOptions o) const;
  /**
   * Whether the body lies, and its own frame where it does (`lain`, which `about` then is): its up along the trunk,
   * hips to neck, its ahead the way the front of the hips faces, taken over from the root's as the trunk goes from
   * `LIES[0]` to `LIES[1]` degrees off the upright. A look turns a head about the neck it is on: for one who stands
   * or sits that is the upright, and the root says it; for one on its back it is the body's own length.
   */
  bool lie();
  /** Where the eyes would be with the head straight on its neck but for its look: carried by the chest, turned and bowed as far as the look has it. */
  Vec3 headStill();

  // perform_tell.cpp: what it is told
  Performer& sit(const std::shared_ptr<Object3D>& thing, const std::shared_ptr<const Seat>& on, const SitOptions& opts);
  /**
   * The seat drawn in under its sitter (`way` 1) or pushed back (-1), by the seat's `tuck`: in two hitches, a hand
   * on each side of it where the hand is free. What it is part of is moved through the cast's writer (`write`, as a
   * `part`), and the sitter goes with the seat. A thing several sit on (a bench) is drawn in by the last of those
   * sent to it as that one sits, and pushed back by the first to get up, with whoever still sits on it.
   */
  void draw(int way, Fn<void()> then = {});
  /** How far what it sits on is drawn in now, of its tuck, whoever drew it in (the cast keeps it: `tucks`). */
  double inward() const;
  void setInward(double v);
  const void* tucked() const { return sitsOn ? static_cast<const void*>(sitsOn->thing.get()) : this; }
  bool on(const Object3D* thing) const { return sitsOn && sitsOn->thing.get() == thing; }
  /** Whether another of the cast, on the same thing, is drawing it in or pushing it back. */
  bool movedByAnother(const Object3D* thing) const;
  /** Whether it is on its way to sit on a thing, or getting up to. */
  bool nearing(const Object3D* thing) const;
  /**
   * Out of the scene's way: how far what it sat on, or was coming to, is drawn in is the scene's, where nobody else of
   * the cast sits on it (or, out of the cast, is on the way to it) to push it back.
   */
  void forsake(bool placed = false);
  /**
   * Whether a thing it sits on may be drawn in now: nobody else moving it, on the way to it, sitting down on it or
   * getting up from it, nor standing right before its seats (it would go into their legs; behind or beside it, it goes
   * away from them or past them).
   */
  bool mayDraw(Object3D* on);
  /**
   * A draw-in it owes, once it can: nobody moving the thing, on the way to it, getting up from it or sitting down on
   * it, nor standing right before its seats (it would go into their legs).
   */
  void owe();
  /** The hands that were on the seat come away from it (those that are still on it, and not sent elsewhere since). */
  void unsteady(double ease = 0.3);
  /** A seat of a thing, where the thing is now. */
  Seat seatOf(Object3D* thing, int index) const;
  /** Whether somebody else sits on a seat of a thing, or is on the way to. */
  bool taken(const Object3D* thing, int index) const;
  /** The nearest seat of a thing that is nobody else's: -1 where there is none. */
  int freeSeat(Object3D* thing, int n) const;
  /** Where the root is for a seat: the seat under the middle of the hips (`contacts("Sit")`), facing its way. */
  Vec3 under(const Seat& seat);
  /** One who sits is where its seat is, and faces its way: a chair drawn in, a seat on something that moves. */
  void onSeat();
  /** A thing moved by so much in the scene, through the cast's writer. */
  void shove(Object3D* thing, const Vec3& by);
  /** How far ahead of the spot it sits over a body stands to sit down, and stands once it is up: where `Sit` has its left heel. */
  double seatStep();
  /** The solids a spot lies right up against: nearer than a body stays clear of them. */
  Solids against(const Vec3& p) const;
  /**
   * How far it is held off a solid (`settle`), the rule `wayRound` finds its way by: as far off as a body is kept; where
   * it is nearer than that already (it set off there, was put there, was let there), no nearer than it is, and it is
   * not thrown back out; on the last of the way (and once there) what the place lies right up against, as near as the
   * place lies; and held up there on the last of the way (at a corner of it, steered round another), right up to it,
   * unless the place is behind it.
   */
  double holdOf(const std::shared_ptr<Solid>& o, double near, bool last) const;
  /** Takes down how near it is to what is solid, where that is nearer than a body is kept (`nigh`). */
  void nighNow();
  /** Whether the straight way from where it is to a spot is as clear of what is solid as it is held. */
  bool clearTo(const Vec3& to) const;
  /** What is solid, less what this one is or carries. */
  Solids solids() const;
  void finish();
  /** The arm is the clip's again. */
  void drop(Hand hand);
  /** The hand comes back from where it was sent, as it is. */
  void back(Hand hand, double ease);
  /** The hand stays as it has got to be, until it is called back: while the fingers close, or open. */
  void stay(Hand hand);
  /**
   * The hand has got to a thing and takes it, out of whoever's hand it is in: by the grasp it came to it with (or
   * `grip`). A thing in the scene stays in what it is in, the cast putting it where the hand has it; one that is in
   * nothing, or is somebody's (an outfit's pistol), goes into the hand. Gives the seconds the fingers take over it,
   * or nothing where the hand can take nothing (it is not there). `keep`, of a take, is for this hold.
   */
  Opt<double> close(Hand hand, const std::shared_ptr<Object3D>& thing, const HeldHow& hold = {}, const std::shared_ptr<const Grip>& mine = {}, const Opt<Keep>& keep = {});
  /**
   * A hold is over: told of (unless `why` is left out: put down, it is told of once it lies), its keep gone with it.
   * One of something other than `thing`, the thing the hand had last, was lost to other means than the cast's.
   */
  void ended(Hand hand, Opt<LetWhy> why, const Object3D* thing = nullptr);
  /** The thing in a hand as the hand has it now: its matrix in the scene. */
  Mat4 heldMatrix(Hand hand);
  /** The same, as a place and a turn. */
  Where as(Hand hand);
  /**
   * How far a thing just taken has to come out along `way` before it can come back to the hand's own place clear of
   * what is solid (as far as `most`): where it would catch going straight back (a case on a shelf, a cup under a
   * cupboard). Nothing where it has no box, or the world cannot say.
   */
  double outOf(Hand hand, Object3D* thing, const Vec3& way, double most);
  /**
   * Where it is to stand once it is reset: before its seat, where it would have got up to (still coming back
   * onto it, where it stood to sit); getting up, where it was getting up to; else where it is.
   */
  Vec3 standing();
  /** Back to how it was when added, at `at`, in its stance: see `Cast::reset`. The seat is left as it is. */
  void reset(const Vec3& at);
  /**
   * Out of the cast: what it does it stops doing, and the eyes, the hands, the arms, the head, the trunk and
   * the feet are the flexoid's own again (the clip's, as it has them).
   */
  void leave();

  // perform_go.cpp: the frame, but for what it looks at and what its hands are at
  double heading(const FaceTo& face) const;
  void turnBy(double by, Fn<void()> then);
  void turnedRound();
  /** First in the frame: where it means to go, and the step towards it. */
  void think(double dt);
  /** Led: the step to the place given last, and the legs for the speed that makes. */
  void follow(double dt);
  /**
   * The legs of one that is moved another way than it faces (`go`, metres a second): its gait where that is ahead of
   * it, a step back or aside where it is not (it stays with one until the way is clearly another), and its stance
   * where it hardly moves. `st` keeps which. Says whether it steps.
   */
  bool sidle(double dt, const Vec3& go, const std::shared_ptr<Steps>& st);
  void act(double dt);
  /**
   * A gap in the ground on the way: leapt in stride (hopped, at a walk), off the last foot that comes down before
   * the edge. Seen a few strides off, the strides up to it are shortened so that one ends at the edge, as a runner's
   * are. One too wide for the gait it comes at is not leapt: whoever sends it over an edge sends it down.
   */
  void gap(double left);
  /** Whether the ground is gone under the length of its feet, and not only at the one place under its middle. */
  bool unfooted(double drop);
  /**
   * Nothing under it: it falls as anything does, going on the way it went, and takes the landing in its knees. On
   * its way somewhere (`goTo`), it goes on from where it comes down; whatever else it was doing is over, and says nothing.
   */
  void fall(double dt, double ground);
  void arrive();
  /**
   * One posed only every few frames (`every`) is about to play something else: the clip it leaves has the time it is
   * owed first, so that none of its marks is lost and the new one begins at its beginning, and it is posed whole in this frame.
   */
  void makeUp();
  /** Last in the frame, when everyone has moved: kept apart, the clip and the face, the feet, the look and the reach. */
  void settle(double dt);
  /** Its place as the others left it: held off what is solid, on the ground, or over it in a leap. */
  void stood(double dt);

  // perform_hand.cpp: what its hands are at
  /** Last of all in the frame: what each hand has is put where the hand has it, kept out of what is solid. */
  void carry(double dt);
  /**
   * Whether the thing in a hand has been moved, or put in something else (or out of the scene), by anything but the
   * cast since it was last put where the hand has it (`free`: it stays in the scene as it is held), or taken out of
   * the hand that had it as its own.
   */
  bool strayed(Hand hand, Holding& held, Object3D* thing, bool free);
  /**
   * Whether a thing in one of this one's hands was moved by the scene since the cast last put it there, as
   * `carry` will find at the end of the frame: if so it is let go of now (`taken`), and is the scene's.
   */
  bool lapsed(Object3D* thing);
  /**
   * A thing in a hand kept out of what is solid, as the world says (`Terrain::overlap`): pushed out the shortest way
   * and the hand with it, at once, and let back smoothly. Where the arm cannot follow it has caught on something: the
   * one who has it stands until it is clear (`blocked`). `m`, where the thing is, goes with it.
   */
  void clear(Hand hand, Holding& held, const Handling& how, Mat4& m, double dt);
  /**
   * How far the clip has each hand at the mouth with something to eat or drink in it, 0 to 1: read off the clip alone,
   * before the look turns the head away from where the clip has it.
   */
  anim::PerHand<double> feeding(double dt);
  /**
   * How far the trunk leans for a hand to get to a place, back and aside, degrees: what the arm has not the length
   * for. Measured on the trunk as the clip has it (`leanTrunk(f, root, 0, 0)` first).
   */
  V2 bowFor(Hand hand, const Vec3& at);
  /** Whether a hand is on its way to a thing by one of its grasps: a free hand, or one that is to take it and does not have it yet. */
  bool coming(Hand hand) const;
  /** A hand on its way to a thing it takes by a grasp: which grasp, where that has the hand, and the fingers opened for it. */
  void comeTo(Hand hand, double dt);
  /**
   * One hand, last in the frame: where the reach sends it, and what the thing in it asks. A thing carried level is
   * held in front of the body the way up it stands, and one that is eaten or drunk from goes to the mouth by the part
   * that is, as far as the clip brings the hand there. The wrist turns no further than a wrist does.
   */
  void hand(Hand hand, double dt, double fed);
  void lay(Hand hand, double dt, double fed);
  /** Which way something is from a place, level: a way given as radians about the vertical, or something there. */
  static Vec3 toward(const FaceTo& face, const Vec3& from);
};

/**
 * The turn of a hand in the scene, from the way its fingers run and the way the back of it faces (as near that as is
 * square to the fingers): what `reach` takes as `turn`. The hand bone's own axes: its fingers along its X, out from
 * the body; its back along its Y.
 */
Quat handTurn(Hand hand, const Vec3& fingers, const Vec3& back);

/**
 * A thing that hangs from the hand that has it, its weight (`handled(thing, {.weight = …})`) straight under the point the
 * hand has it by: a case by its handle, a bucket, a lantern. `take(hand, bag, {.keep = hanging})`.
 */
Where hanging(Object3D* thing, const Where& wants, const Vec3& by);

}  // namespace fx::world
