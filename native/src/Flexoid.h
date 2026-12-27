#pragma once
#include "anim/contact.h"
#include "anim/layer.h"
#include "body/head.h"
#include "core/builder.h"
#include "figure.h"
#include "game/data.h"
#include "host.h"
#include "parts/types.h"
#include "person.h"
#include "works.h"

namespace fx {

namespace anim { struct ClipSource; class Gestures; }  // anim/fit.h, anim/layer.h
namespace game { struct BuildWorker; class PropPack; struct GamePiece; }  // game/serve.h, game/props.h, game/bake.h

/** One of the clips of a mix (`Flexoid::mix`): its share of the body, and the seconds into it. */
struct MixPart {
  Str name;
  double weight = 1;
  double time = 0;
  Opt<bool> mirror = {};
};

struct PlayOptions : StartOptions {
  /** The clip the other way round, left for right. Default: as the character is (a left-hander's handed clips are). */
  Opt<bool> mirror = {};
};
struct GestureOptions : anim::GestureOptions {
  Opt<bool> mirror = {};
};

/** A thing a clip was drawn with, made for a body (`Flexoid::propsFor`). */
struct ClipProp {
  Str id;
  /** The hand it goes in, as that character plays the clip. */
  Hand hand = Hand::R;
  std::shared_ptr<Object3D> object;
  /** How `hold` takes it: the fist closed on it, two fingers, or the hand left to the clip. */
  HoldOptions hold;
  /** Seconds into the clip at which the hand takes it up, and lets it go. Left out: from the start, and to the end. */
  Opt<double> from, to;
  /**
   * The thing is the world's and the hand is only on it (a pot on its stove, `ClipPlace.prop`): where it stands as
   * this character plays the clip, in the character's own space (metres from where it stands, as it faces; the same
   * for every body). `Flexoid::standProp` puts it there. In the hand it stands there too for as long as the clip
   * plays, but for a hand that has a walking aid.
   */
  struct Stands { V3 position{}; V4 quaternion{0, 0, 0, 1}; };
  Opt<Stands> stands;
  /** The thing is drawn by the other hand (a bow, `PropDef.draws`): the seconds into the clip between which that hand is on its string and an arrow on it. `propAt` says so to the thing (`Strung.on`), and the string follows the hand. */
  Opt<V2> strung;
  /** The far ends of its cords as this character plays the clip (`ClipPlace.end`), in the character's own space, as `stands`: fast there, or thrown there `from` seconds into the clip. `propAt` sees to it (`Cord::tie`, `Cord::fly`); tie an end to a thing of your own afterwards, and it is left as you have it. */
  struct End { Str name; V3 at{}; Opt<double> from, time; bool holds = false, lets = false; Opt<V2> again; };
  List<End> cords;
  /** The clip whirls one of its cords (`ClipInfo.whirl`), the other way round for a left-hander. */
  struct Whirl : anim::ClipWhirl { bool mirrored = false; };
  Opt<Whirl> whirl;
  /** What the clip does with the parts of it (`ClipInfo.works`): `propAt` moves them, and has them in the hand that takes them. */
  List<anim::GunWork> works;
  /** The clip lets go of it and has it again (`ClipInfo.tossed`): the hand that has it first, and its ways through the air on this body. `propAt` has it where it is. */
  struct Toss { Hand hand = Hand::R; List<TossWay> ways; V3 middle{}; double r = 0, duration = 0; bool loop = false; };
  Opt<Toss> tossed;
  /** It stands beside the character and goes where the character goes (`ClipPlace.goes`): `propAt` puts it into the character's own object. */
  bool goes = false;
  /** The thing is in no hand at any time: it only stands where `stands` says (the trivet under the pot of `Stir` over a fire). `hand` and `hold` say nothing then; `propAt` and `standProp` stand it. */
  bool world = false;
  /**
   * The thing is in no hand: it is borne on a bone, the arms round it (the sack of `CarryArms` on the chest,
   * `ClipInfo.borne`). Where it is in that bone's frame on this body: `Flexoid::bearProp` puts it there, and
   * `object->removeFromParent()` takes it off again. `hand` and `hold` say nothing then (`hand` is the side it is on).
   * `hangs`: it hangs from the bone (a basket by its hoop over a forearm, `CarryCrook`): `position` is then the place
   * on the bone, `hangs` the thing's own point that is kept there, and `quaternion` how it is turned before it is
   * let hang; every frame the character turns it so that its +Z is straight down. For a file played through a mixer
   * of the game's own: `hangPlumb(object, quaternion, position, hangs)` each frame.
   */
  struct Borne { Bone bone = Chest; V3 position{}; V4 quaternion{0, 0, 0, 1}; Opt<V3> hangs; };
  Opt<Borne> borne;
};

/** `Flexoid::prop`: what of a prop is not the body's own. */
struct PropAsked {
  Named<Str> colors = {};
  Opt<Condition> condition = {};
  bool mirror = false;
  Opt<double> tall = {}, across = {};
};
/** `Flexoid::propsFor`. */
struct PropsFor {
  Opt<bool> mirror = {};
  /** By prop, then by channel. */
  Named<Named<Str>> colors = {};
  Opt<Condition> condition = {};
  List<Str> prefer = {};
  const game::PropPack* pack = nullptr;
  Named<Str> keys = {};
  /** Nothing is made: what the pack has not is left out. */
  bool only = false;
};

/** How a `Flexoid` is to be made, beside what it is. */
struct FlexoidOptions {
  /** Side of the painted face, in pixels: 1024, or in a game build that of its square in the atlas. */
  Opt<int> faceResolution = {};
  /**
   * Builds the character game-ready: one skinned mesh with one texture (plus one for glass), thinned to a triangle
   * budget, with what is hidden under clothes left out. See `GameOptions`; `{{}}` has them all as they are. Several give
   * the character several levels on its one skeleton: the first is shown, and `setLevel` shows another. Only the level
   * shown is built until another is asked for; a `data` that carries the others (`GameData.further`) has them at hand.
   */
  List<game::GameOptions> game = {};
  /**
   * Has a game build made on another thread. Nothing then blocks: a change returns at once, the character stays as it
   * was, skeleton and all, until the new build arrives, and `ready` tells when it has. The skeleton
   * and the clips are there from the start; the first mesh is not.
   */
  std::shared_ptr<game::BuildWorker> worker = {};
  /** The kept things that are out as objects of their own from the first build on. */
  Opt<List<CarryId>> out = {};
  /**
   * A game build of this very configuration that is already made (kept from `Flexoid::gameData`, read
   * with `unpackGame`): it is shown as it is and nothing is built, here or in a worker, until something is
   * changed. `Flexoid::fromGameData(data)` is the same with the configuration and the options read off the build.
   */
  std::shared_ptr<const game::GameData> data = {};
  bool share = false;
};
/** A clip to be kept with a build: by its name alone the way round the character plays it, or the way that is said; and for what its work is done at (`workAt`), once for each place that is wished. */
struct ClipWish {
  Str clip;
  Opt<bool> mirror;
  Opt<anim::Workplace> work;
  ClipWish(Str clip, Opt<bool> mirror = {}, Opt<anim::Workplace> work = {}) : clip(std::move(clip)), mirror(mirror), work(std::move(work)) {}
  ClipWish(const char* clip) : clip(clip) {}
};

/** Which of the things an outfit keeps are to be objects of their own (`Flexoid::gameData`): those at these places, or all. */
struct FlexoidOut {
  List<CarryId> ids = {};
  bool all = false;
};
/** `Flexoid::fromGameData`. */
struct ShownOptions {
  std::shared_ptr<game::BuildWorker> worker = {};
  bool share = false;
};

/**
 * A customisable, rigged, animated humanoid.
 *
 *   Flexoid hero({.parts = {{"hat", "wizard"}, {"boots", "tall"}}});
 *   hero.play("Walk");
 *   // each frame: hero.update(dt)
 *
 * What changes it (`set…`) builds it again before it returns, unless it has a worker.
 */
class Flexoid : public Figure {
 public:
  using Options = FlexoidOptions;
  using Out = FlexoidOut;
  /** Every thing the outfit keeps as an object of its own, as a game that has them drawn and put away wants them. */
  inline static const Out ALL_OUT{.ids = {}, .all = true};

  explicit Flexoid(const FlexoidConfig& config = {}, const Options& options = {});
  ~Flexoid() override;

  /**
   * The walking aid this character has (`aidOf`; none without one): the hand it is in, how it is held, the foot it is
   * walked with. Its clips are baked with it (`bakeClip`'s `aid`), so a file or a pack made of them has the aid on the
   * ground too. Read it, do not set it: it follows the `aid` part and what is missing.
   */
  Opt<Aid> aid;

  void setLevel(int i) override;

  /**
   * Makes one game build after another of somebody who is changed in between, each the very build `gameData` makes of the same
   * configuration: what is the same in both is not made again. It keeps some megabytes for that. One thread at a time.
   */
  class Maker {
   public:
    /** What is given with every build: as `gameData` takes it. */
    explicit Maker(List<game::GameOptions> game = {}, Opt<int> faceResolution = {}, Out out = {}, List<ClipWish> clips = {});
    ~Maker();
    /** `which`: some of the levels alone, by their places in the list the maker was given, in the order they are wanted: the one that is seen first. The others can be asked for after it, and go on from it. */
    game::GameData make(const FlexoidConfig& config, List<int> which = {});

   private:
    List<game::GameOptions> game;
    Opt<int> face;
    Out out;
    List<ClipWish> clips;
    std::unique_ptr<Flexoid> last;
  };

  /**
   * A game build of a configuration as plain arrays, with no scene made: what a
   * worker computes (game/serve.h) and a character with a `worker` shows.
   *
   * `game` as a list of options makes one build for each: the first is what comes back, with the others on it
   * (`further`), each the very build it would be alone. `clips` keeps the named clips with it as this character
   * plays them (`GameData.clips`), or the way round that is said (`{"Point", true}`), so that one made from the build has them without baking. `packGame` takes all of it.
   */
  static game::GameData gameData(const FlexoidConfig& config, const List<game::GameOptions>& game, Opt<int> faceResolution = {}, const Out& out = {}, const List<ClipWish>& clips = {});
  static game::GameData gameData(const FlexoidConfig& config, const game::GameOptions& game = {}, Opt<int> faceResolution = {}, const Out& out = {}, const List<ClipWish>& clips = {});

  /**
   * A character from a game build that is already made, with nothing built: the build was kept (`packGame` makes
   * a file of it, `unpackGame` reads it) and says itself what it is a build of. It is whole at once, skeleton, mesh,
   * carry points and things, and is from then on a character like any other: a change builds it again, in the
   * `worker` if it has one. For a game that has things drawn and put away, make the build with them out
   * (`Flexoid::gameData(config, game, {}, Flexoid::ALL_OUT)`), or the first draw builds the character again without its sword.
   * A build that carries further levels gives a character with all of them (`levels`, `setLevel`), the first shown;
   * one that carries clips plays those as they were kept.
   *
   * `share` is for a crowd of few looks: every character made so of the same `data` (the same object) shows the
   * same geometry and materials, which are there once, however many there are. Skeleton, face and
   * things are each one's own. (The clips kept with the build are one for all made of it, shared or not.) The last of them takes the meshes with it, and one that is
   * changed (`setPart`, `setColor`) gets a build of its own and leaves the others as they are.
   */
  static std::unique_ptr<Flexoid> fromGameData(const std::shared_ptr<const game::GameData>& data, const ShownOptions& options = {});

  /**
   * Is there once the character shown is the one configured: at once, unless a
   * worker is still building. Says what went wrong if that build failed.
   */
  Later<bool> ready();

  // ---- configuration ---------------------------------------------------------

  /** Replace the whole look. Missing sections fall back to defaults. */
  void setConfig(const FlexoidConfig& config);
  /**
   * Become somebody else, or the same one with something changed, whose game build is already made (`gameData`, a `Maker`): it is
   * shown as it is and nothing is built. What plays goes on from the moment it is at, with the gestures, the face, and what is held; where the body is
   * another one the clips are baked for that. Its levels are those of the build, the first shown.
   */
  void setGameData(const std::shared_ptr<const game::GameData>& data);
  /**
   * Make this someone else: an age, a build, a frame, a kind of face, or several at once. The sliders go to what
   * such a person starts from (with a new kind of face alone, only those of the face: the body stays as it was set),
   * and with a new age the face lines and (to and from grey) the hair follow.
   */
  void setPerson(const Person& person);
  const Person& getPerson() const { return person; }
  /** Change body sliders, e.g. `setBody({{"height", 1.9}, {"shoulders", 1.2}})`. */
  void setBody(const SomeBody& params);
  /** Let the body sliders go as far as a caricature's (`FlexoidConfig.caricature`), or bring them back to a person's. */
  void setCaricature(bool on);
  bool isCaricature() const { return caricature; }
  /**
   * How realistic or how drawn it is (`FlexoidConfig.style`): 'realistic', 'semirealistic', 'inked', a number from 0 to 1,
   * or some of its parts (`SomeStyle{.surface = 0}`: the others stay as they are).
   */
  void setStyle(const StyleOption& style);
  /** The style's parts, each 0 (realistic) to 1. */
  const Style& getStyle() const { return style; }
  /** Wear a part, or `nullptr` to take the slot off. */
  void setPart(const Str& slot, const PartChoice& part);
  /** Recolour one channel of a worn part. No geometry is rebuilt. */
  void setPartColor(const Str& slot, const Str& channel, const Str& color);
  /** Change skin / hair / eyes / brows / mouth / nails colour. None for brows or nails: back to following the hair, to unpainted. */
  void setColor(std::string_view key, const Opt<Str>& color);
  /** A colour of the person as it is drawn: what the palette says, or what it follows where the palette leaves it out. */
  Str getColor(std::string_view key) const { return resolveColor("@" + Str(key)); }
  void setFace(const body::SomeFace& face);
  /** How used the outfit is, or with a slot, that one piece (none: follow the outfit again). */
  void setCondition(const Opt<Condition>& condition, const Str& slot = {});
  /** The condition a slot is built with (without a slot: the outfit's). */
  Condition getCondition(const Str& slot = {}) const;
  void setDetail(double detail);
  const PartSelection* getPart(std::string_view slot) const { return parts.find(slot); }
  const BodyParams& getBody() const { return body; }
  const Palette& getPalette() const { return palette; }
  const body::FaceOptions& getFace() const { return face; }
  /**
   * A leg or a hand that is missing, or none (`FlexoidConfig.missing`): `Missing{.leg = Hand::L}`, `{.hand = Hand::R, .handAt = "forearm"}`.
   * The body and what is worn end at the stump; the slots `falseleg` and `falsehand` are drawn on it. Every bone stays
   * and every clip plays. A hand that is gone holds nothing (`hold` does nothing there) unless a false hand is worn.
   */
  void setMissing(const Opt<Missing>& missing);
  const Opt<Missing>& getMissing() const { return missing; }
  /** The current look as a configuration, everything filled in. */
  FlexoidConfig toJSON() const;
  /**
   * Side of the painted face texture, in pixels (default 1024). Painting a
   * fine face takes a moment, so an interactive editor can keep this low
   * while sliders move and call `refineFace` when they stop.
   */
  void setFaceResolution(int px);
  /**
   * Paint the face at `px` a little at a time (about `budget` ms per slice,
   * between frames: `turn()`) and swap it in when it is ready. False if the
   * character changed in the meantime, so the result was dropped.
   */
  Later<bool> refineFace(int px = 1024, double budget = 8);
  /**
   * Regenerate the meshes from the current configuration. With a worker this
   * only asks for them: see `ready`. Of several levels, the one shown; the others when they are next shown.
   */
  void rebuild();

  // ---- animation ---------------------------------------------------------------

  /** Names of the built-in animations. */
  static List<Str> animations();
  /**
   * Baked clip for this character's proportions (cached). `mirror` gives it the other way round, left for right
   * (`ClipData.mirrored`); by default a left-handed character's handed clips are (`isHanded`), and a clip that
   * goes into a pocket or a bag where the outfit has one only on the other hand's side.
   */
  ClipPtr getClip(const Str& name, Opt<bool> mirror = {});
  /**
   * Clips as this character plays them, as plain arrays: to keep with its game build (`GameData.clips`; `Flexoid::gameData`
   * does it when given the names), so that a character made from the build has them without baking. Worth it for the
   * clips that are a body's own even where clips are shared (`clipsFrom`): one that sits, one that takes a thing from
   * the body, one done at a table. Each is the way round this character plays it (`mirror`).
   */
  List<game::ClipData> clipData(const List<ClipWish>& names);
  /**
   * Tell the character what a work clip is done at, where that is not what the clip was drawn at (`Workplace`): the
   * stove under the pot of `Stir` at 0.4 m, where the cook goes down on the haunches (`workAt("Stir", {{.height = 0.4}})`),
   * a pot of the game's own (`{ height, deep, across, handle }`), one further ahead or over an open fire (`ahead`, `fire`: a trivet under it), the table of `Slice` and `Wipe`, the desk of `Write`,
   * the table under the cup of `PourOut` (and the height `OfferCup` holds one out at, for the two to meet), what the pail
   * of `SetDownPail` and `TakeUpPail` stands on.
   * The clip is baked for it when next asked for, and what plays goes on at the new place; `propsFor` and `standProp`
   * stand the library's thing there, `placesOf(name, place)` and the baked clip (`ClipData.world`, `contacts(name)->desk`)
   * say where everything is. None is the clip as it was drawn. Kept with a pack (`clipData`) it is the clip as told,
   * and plays for a character that is told the same.
   */
  void workAt(const Str& name, const Opt<anim::Workplace>& place);
  /**
   * The gun this character has, for the clips that put its hands on one (`ClipInfo.armed`: the `View` clips and
   * those of a gun held on its target): baked for that gun's own fore-end, magazine and sights. As `workAt(name, {{.gun = gun}})`
   * for each of them. A clip is baked once for each gun it is played with and kept. Empty: as drawn, for the carbine.
   */
  void armed(const Str& gun);
  /** What the character was told a clip is done at (`workAt`), or none. */
  Opt<anim::Workplace> workOf(const Str& name) const;
  /**
   * Take clips from somewhere else instead of baking each for this body: from another character (`b.clipsFrom(a.asSource())`),
   * or from a set that was loaded (a `ClipSource`). A clip is then the other's fitted to this body (`fitClip`: the
   * hips by the length of the legs, the legs solved again so that the feet land; a third of a millisecond where a
   * bake takes 5 to 30), and the very same clip where the two skeletons are the same. It has what `fitClip` leaves:
   * the other's back, pace and arms, so a hand sent to a spot on the body misses by what the two differ. Four kinds
   * are still baked for this character itself, because they are made of what only it has: a clip that sits (its
   * `contacts` are measured on the body), one that takes a thing from the body or puts it back (it goes to where this
   * outfit keeps the thing), a gait while the outfit hangs something at a hip (it swings there), and one done at a
   * thing with its own size (`ClipInfo.world`: the hands are on a table that is as high for a small body as for a tall
   * one; `ClipInfo.sized`: the thing is in the hands, a spade of a metre). So is one that brings a hand to the eye (`toEye`), where the two do not wear as much before theirs, and any clip the other does not have. A clip is taken as the other has it when it is first asked for; `clipsFrom(nullptr)` bakes again.
   */
  void clipsFrom(std::shared_ptr<const anim::ClipSource> source);
  /** Its clips, for others to take theirs from (`clipsFrom`). It has to be there for as long as they do. */
  std::shared_ptr<const anim::ClipSource> asSource();
  /** Left-handed or not (`FlexoidConfig.leftHanded`): what plays goes over to the other hand, and what the outfit keeps to the other side. */
  void setLeftHanded(bool on);
  bool isLeftHanded() const { return leftHanded; }
  /**
   * Where this body touches what it sits on in a seated clip (`Sit`, `SitGround`, `Drive`, `Ride`): the seat's top, the
   * backrest, the soles, the grip points, the wheel. In the character's own space; `object->localToWorld` takes a point to the scene.
   * None for a clip that does not sit. The same numbers are in the baked clip (`ClipData.contacts`) and in an exported file.
   */
  Opt<anim::ClipContacts> contacts(const Str& name);
  ActionPtr play(const Str& name, const PlayOptions& opts = {});
  /**
   * Play several clips as one body: call it every frame before `update`, with how much of each there is and how many
   * seconds into it each is at the end of the frame. The weights are shares of whatever else is still going out, so
   * a mix comes in as a `play` does (over `fade` seconds) and goes out as one when the next clip is played. The one with the
   * most of the body is what is `playing`: its marks are told and its face is worn. `Locomotion` goes on this: two
   * gaits and a leap at the same moment of the stride.
   */
  ActionPtr mix(const List<MixPart>& parts, double fade = 0.25);
  /**
   * Lay a clip's arms and head over whatever plays, the trunk and the legs going on as they were: `gesture("Wave")` while
   * `Walk` plays. Which of it is laid over is the clip's own `gesture` in `ClipInfo` (one arm, both, or the head alone; the
   * neck and the head come with an arm; 'upper' takes the spine and the chest too), or `opts.part`. A gesture that does not loop hands the arms back as it ends;
   * `letGo()` ends those that do, `letGo({.part = part})` only what has something of that part. `play` leaves a gesture alone, `stop` ends it.
   * Several go together where each has an arm of its own (a phone in one hand and a wave with the other, a nod over either): one that wants an arm
   * that is taken sends the gesture that has it away, and the head goes with the one that came last (`Gestures`).
   */
  ActionPtr gesture(const Str& name, const GestureOptions& opts = {});
  /** `gesture(null)` in TypeScript: only `fade` and `part` say anything. */
  void letGo(const GestureOptions& opts = {});
  /** The gestures that play go on at another speed from where they are, as `pace` has the clip do; with a `part`, those that have something of it. False where there is none. */
  bool paceGesture(double speed, const Str& part = {});
  /** The clip the whole body plays (a one-shot that has run out is still it, held at its end). */
  Opt<Str> playing() const;
  /** How many seconds into it that clip is (in a loop, into this round of it); 0 where none plays. */
  double clipTime() const { return action ? action->time : 0; }
  /** Whether it plays the other way round, left for right. */
  bool clipMirrored() const;
  /** The gesture laid over what plays, while it has not begun to let go: of several, the one that came last. */
  Opt<Str> gesturing() const;
  /** Every gesture laid over what plays and not yet letting go, the oldest first. */
  List<Str> gestures() const;
  /** The same as the actions `gesture` gave for them. */
  List<ActionPtr> gestureActions() const;
  /** The action that plays on for one `play` or `gesture` gave, where the clip has been baked again since (new proportions): the same one where it has not. */
  ActionPtr renewed(ActionPtr a) const;
  void stop() override;
  /** Advance animation; call once per frame with the frame time in seconds. */
  void update(double dt);

  // ---- the things of a clip ----------------------------------------------------

  /** Whether what plays brings what this hand holds to the mouth: a clip, or a gesture, that eats or drinks with it. */
  bool feeds(Hand hand) const;
  /**
   * A prop of the library's (`props/index.h`: a broom, a pen, a book) made for this body: for the size of its hand, as worn
   * as its outfit, and with `mirror` the other way round, for the other hand. A new object each time, in the frame a
   * held thing has: the caller's to `hold` and to `release`.
   */
  std::shared_ptr<Group> prop(const Str& id, const PropAsked& opts = {});
  /**
   * The things a clip was drawn with, made for this body: one for each hand whose use names a prop
   * (`ClipInfo.hands`), with the hand it goes in as this character plays the clip (a left-hander's handed clips
   * are the other way round, and so is the thing), how `hold` takes it, and when it is in the hand where that is not
   * the whole clip. Nothing is put in a hand: `for (const auto& p : f.propsFor(name)) f.hold(p.object.get(), p.hand, p.hold)`
   * as the clip starts, `f.release(p.hand)` when it is over. Empty for a clip drawn for
   * no thing of the library's. `colors` are by prop, then by channel.
   *
   * `prefer` names props to have in place of the one the clip was drawn with, where the hand has them the same way
   * (the use's `also`): `{.prefer = {"slate"}}` gives a villager a slate in `TakeNotes`, `{.prefer = {"prybar"}}` a bar
   * in `Attack`, which is drawn for no thing in particular. The first that fits a hand is made for it.
   *
   * `pack`: a pack of props that is open (`PropPack`, `game/props.h`). What the pack has is taken out of it, one mesh
   * that is already made and the pack's own material, in the colours it was baked with (`colors` and `condition` say
   * nothing then); what it has not is made as ever. `keys` says which of the pack's, by prop, where one is there more
   * than once; without it, the one made for the hand nearest this character's in size.
   */
  List<ClipProp> propsFor(const Str& name, const PropsFor& opts = {});
  /**
   * Put a clip's thing where it is `t` seconds into its clip (`clipTime`): on its bone where the clip has it borne; in
   * its hand from the moment the clip takes it up to the moment it leaves it; standing where the clip has it before
   * and after, and for the whole clip where it is the world's. To call every frame while the clip plays, or once for
   * a thing that is in the hand all through: it does nothing where the thing is there already, and a thing it has
   * stood stays where it was stood when the character goes.
   */
  void propAt(const ClipProp& p, double t = 0);
  /** Put a thing a clip has borne on the body where the clip has it (`ClipProp.borne`): on its bone, where it goes as the body does. Does nothing for a thing that is held or stands. */
  void bearProp(const ClipProp& p);
  /**
   * Stand a thing of the world's where the clip that is done at it has it (`ClipProp.stands`): beside this character,
   * in whatever the character is in (its parent), where it stays when the character goes. Does nothing for a thing
   * that is only held, or while the character is in nothing.
   */
  void standProp(const ClipProp& p);

  // ---- what the outfit keeps -----------------------------------------------------

  /**
   * The thing the outfit keeps at a carry point, as an object of its own: the sword of the scabbard, the pistol of
   * the holster. It is made in the frame a held thing has (`hold.h`), one mesh a colour channel named
   * `<holds>_<channel>` in the part's colours, and sits on its carry point until `hold` takes it into a hand; `stow`
   * puts it back. From the first call the part is drawn without it, its mouth open. It follows the outfit: recoloured
   * and worn with its part, and gone from the character with a part that keeps no such thing.
   *
   * Null where the outfit keeps nothing there (no such part, a torn scabbard that lost its sword).
   */
  Object3D* thing(const CarryId& id) override;
  /** `thing(id, false)` in TypeScript: gives it back to the costume, and the part is drawn with it again. */
  void giveBack(const CarryId& id);
  /**
   * Every thing the outfit keeps, taken out as objects of their own in one go (as `thing(id)` does for one): for a
   * file in which a game moves the sword and the pistol itself. `giveBack()` gives them all back to the costume.
   */
  List<Object3D*> thingsOut() override;
  void giveBack();

 protected:
  void build() override;
  /** A new skeleton, or a thing kept elsewhere: what plays is baked again for it. */
  void settle(bool newRig) override;
  void giveFace() override;
  Opt<Known> known(Object3D* object) override;
  List<Object3D*> corded() override;
  void settleWorn() override;
  /** (a clip that brings a thing to the eye is baked again when what is before it changes) */
  bool setEyes(const V2& before) override;
  List<KeptData> setCarry(const List<KeptData>& list) override;
  /** (until a worker's build has brought it, and on a full build, a thing is its pieces as they are drawn) */
  bool makeThing(const CarryId& id, Group& g) override;
  void tintThings() override;

 private:
  struct Current { Str name; PlayOptions opts; };
  struct Mixed { ActionPtr action; Str name; Opt<bool> mirror; double weight = 0, time = 0, rate = 0; };
  /** One worn part: its slot, itself, and how it was asked for. */
  struct Worn { Str slot; const parts::PartDef* def; const PartSelection* sel; };
  /** What a slot, or the body, was last built from: its meshes are kept for as long as none of it changes. */
  struct Built {
    const parts::PartDef* def = nullptr;
    Str sig;
    parts::Reads reads;
    List<parts::Cover> covers;
    List<Str> keys;
    List<parts::Hung> skirts;
    List<KeptData> carry;
    V2 eyes{};
    std::shared_ptr<const parts::Trunk> cloth;
    /** For a game build: its pieces, and the shade each was painted with, before anything was laid over it. */
    List<game::GamePiece> pieces;
    List<Floats> shades;
  };
  /** Which clip a key of `clips` stands for, and the clip. */
  struct Baked { Str name; bool mirror = false; ClipPtr clip; };
  struct Sent { BodyParams body; int rev = 0, at = 0; };
  struct Laid { ClipPtr clip; Str name; GestureOptions opts; };
  /** Clips that came with a build that was given (`GameData.clips`): its own for as long as it has that skeleton and keeps its things where it did. */
  struct Own { int rig = 0, kept = 0, aid = 0; std::array<int, 2> eyes{}; Named<ClipPtr> clips; };
  struct ThingPiece { Str channel; std::shared_ptr<Geometry> geometry; std::shared_ptr<Material> material; std::shared_ptr<Sink> sink; bool ink = false; };
  using MaterialOf = Fn<std::shared_ptr<Material>(const Str& channel)>;
  using FindMeshes = Fn<List<Mesh*>(std::string_view prefix)>;

  Person person;
  BodyParams body;
  Palette palette;
  body::FaceOptions face;
  Condition condition = "pristine";
  int faceSize = 1024;
  int faceTicket = 0;
  Named<Baked> clips;
  /** Where its clips are taken from instead of baked (`clipsFrom`), and a number that changes when that does. */
  std::shared_ptr<const anim::ClipSource> lent;
  int lentVersion = 0;
  /** The things `propAt` has stood where their clip has them. */
  List<std::weak_ptr<Object3D>> stood;
  /** The things with a cord that stand in the world or are borne, whose cords go on moving; and which ends of a clip's thing were tied or thrown. */
  List<std::weak_ptr<Object3D>> roped;
  struct Told { std::weak_ptr<Object3D> object; List<Str> ends; };
  List<Told> told;
  /** The things that hang from a bone they are borne on (`bearProp`), each with where. */
  struct Hanging { std::weak_ptr<Object3D> object; ClipProp::Borne borne; };
  List<Hanging> hung;
  Opt<Current> current;
  bool caricature = false;
  /** (a count of the aid's changes, for the keys of the clips) */
  int aidVersion = 0;
  bool aidMoved = false;
  int rigVersion = 0;
  std::shared_ptr<const body::HeadGrid> headGrid;
  std::shared_ptr<anim::Gestures> layer;
  /** What each gesture laid over was asked with, by its clip. */
  List<Laid> laid;
  Opt<Own> own;
  /** What each work clip is done at, where the character was told (`workAt`). */
  Named<anim::Workplace> work;
  Named<Built> built;
  /** Parts that keep things, with all of them at home, as they are drawn to learn where those are (`For::kept`). */
  Named<Built> home;
  /** The carry points as clips are baked for them, and a number that changes when they do. */
  List<Kept> kept;
  Str keptKey;
  int keptVersion = 0;
  bool swept = false;
  bool keptMoved = false;
  bool eyesMoved = false;
  /** How far its clips are taken from the comic's poses to a person's (`calming`). */
  bool calmMoved = false;
  /** The painted shading of each mesh as it was made; the shadows between pieces are laid over it again at every change. */
  std::unordered_map<const Geometry*, Floats> base;
  /** A finished build of the configuration it begins with, to show in place of the first build. */
  std::shared_ptr<const game::GameData> given;
  std::shared_ptr<game::BuildWorker> worker;
  /** The build a worker is making: the body it is for, and what of. */
  std::shared_ptr<Sent> sent;
  /** The configuration changed after that build was asked for. */
  bool stale = false;
  List<Later<bool>> waiting;
  List<Mixed> mixed;
  /** (the clips of a mix are where whoever mixes them has them) */
  AnimationAction* timed() const override { return mixed.empty() ? action.get() : nullptr; }
  /** By the action that was, the one that plays on for it. */
  List<std::pair<std::weak_ptr<AnimationAction>, ActionPtr>> renewals;
  /** What is done later asks this whether the character is still there. */
  std::shared_ptr<int> alive = std::make_shared<int>(0);
  /** What a build is for: a figure to show, its game data alone, or no more than to learn what the outfit keeps. */
  enum class For : uint8_t { figure, data, kept };
  For wanted = For::figure;
  struct Drawn;
  std::unique_ptr<Drawn> drawn;
  /** How fine what is in `built` was drawn, where that is for game builds. */
  Str drawnWay;

  Flexoid(const FlexoidConfig& config, const Options& options, For wanted, int begins = 0);
  void rungs(const List<game::GameOptions>& list, const std::shared_ptr<const game::GameData>& given, Opt<int> faceResolution = {}, int begins = 0);

  void configure(const FlexoidConfig& config);
  void restyle(const Opt<StyleOption>& style);
  double calm() const;
  /** Whether what plays, the clip or a gesture, is one that takes a thing from the body (`carry`) or brings one to the eye (`toEye`). */
  bool playsOne(bool toEye) const;
  void arrived();
  /** The body the skeleton and the skin are made for: the sliders, in the proportions of the style. */
  BodyParams figure() const { return styledBody(body, style.shape); }
  void applyParts(const Named<PartChoice>& parts);
  Str resolveColor(std::string_view spec) const;
  Str channelColor(const parts::PartDef& def, const PartSelection& sel, const Str& ch) const;
  Str channelKind(const parts::PartDef& def, const Str& ch) const;
  Str bodyColor(std::string_view channel) const;
  void tint(Material& mat, const Str& color) const;
  void paintFace(Material& m, bool eye) const;
  double toonPaint() const;
  body::FaceColors faceColors() const;
  Material* findMaterial(std::string_view name) const;
  void refreshColors();
  void recolor(const Str& key);
  void repaint(game::GamePiece& p, const Str& slot) const;
  bool refit(const BodyParams& body);
  void rebake();
  void ask();
  void onBuilt(const std::shared_ptr<Sent>& of, const std::shared_ptr<const game::GameData>& data, const Str& error);
  void takeAid();
  std::unique_ptr<parts::Ctx> context(List<Worn>* worn = nullptr);
  int wearLevel(std::string_view slot, const PartSelection& sel) const;
  bool flips(const parts::PartDef& def, const PartSelection& sel) const;
  List<ThingPiece> thingPieces(const CarryId& id, const Str& slot);
  List<Str> commit(const Str& owner, MeshBuilder& b, List<Str>& seen, const MaterialOf& material, int wear = 0, double seed = 0, List<game::GamePiece>* pieces = nullptr, const parts::PartDef* def = nullptr);
  void skyOver();
  void layFace(const FindMeshes& of = {});
  static Str ownKey(const Str& name, bool mirror, const anim::Workplace* work);
  ClipPtr ownClip(const Str& name, bool mirror) const;
  ClipPtr borrowed(const Str& name, bool mirror) const;
  Str clipKey(const Str& name, bool mirror) const;
  bool mirrors(const Str& name, const Opt<bool>& asked = {}, bool live = false) const;
  bool unmix();
  void makeReady(const Str& name, bool mirror);
  void renew(const ActionPtr& was, const ActionPtr& now);
  V3 placed(const anim::ClipPlace& place, double s) const;
  void cordEnds(ClipProp& p, const Str& name, bool mirror) const;
  void borneOn(ClipProp& p, const Str& name, bool mirror) const;
  void putProp(const ClipProp& p, double t);
  void tossedAt(const ClipProp& p, double t);
  void cordsAt(const ClipProp& p, double t);
  void settleHung();
};

}  // namespace fx
