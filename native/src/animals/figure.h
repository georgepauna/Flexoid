#pragma once
#include "../config.h"
#include "../game/data.h"
#include "../json.h"
#include "Animal.h"
#include "body.h"

namespace fx::animals {

/** A clip that is kept: what it says of itself, and its keys. */
struct AnimalKeptClip : AnimalClipInfo {
  game::ClipData data;
};
/**
 * An animal without what is drawn of it: all that a figure of it moves by, as plain data. Its clips are baked, each of them on the
 * body it was made for (a dog lies down on its own belly), which is why one that was not kept cannot be had from this.
 */
struct AnimalData {
  AnimalConfig config;
  /** How high it is as it stands, horns and all, and how far from its root it reaches in any pose of these clips, metres. */
  double height = 0, reach = 0;
  /** Its bones, the root first and each after the one it hangs on: their names, that one (-1: none), and where they are as it was made (metres). */
  List<Str> names;
  List<int> parents;
  Doubles at;
  /** Places on it (`mouth`, `saddle` …): the bone each goes with, where it is from there, and how it is turned. */
  struct Place { Str name; int bone = 0; V3 at{}; V4 turn{0, 0, 0, 1}; };
  List<Place> places;
  /** What it looks at something with: its neck from the body on, its head, its eyes, and where between them it looks from, seen from the joint of the head. */
  struct Look { List<int> neck; int head = 0; List<int> eyes; V3 from{}; };
  Look look;
  /** What gives way in it where it is hit: its trunk ahead of the root and behind it, the root of its tail, its ears; and the bones its legs hang on it by, which stay as they are. */
  struct Gives { List<int> front, back, tail, ears, legs; };
  Gives gives;
  /** The bones that are gone once it is hurt, and those besides once it is badly hurt (`SpeciesDef.breaks`). */
  struct Breaks { List<int> hurt, badly; };
  Breaks breaks;
  AnimalBody body;
  List<AnimalKeptClip> clips;
};

/** What there is to keep of an animal, with these clips or with every one it has. `config`: what it is to be made of again, where it was itself made more coarsely. */
AnimalData animalData(Animal& animal, const List<Str>& clips = {}, const AnimalConfig* config = nullptr);

/** The data as one block of bytes, and back. */
std::vector<uint8_t> packAnimal(const AnimalData& d);
AnimalData unpackAnimal(const std::vector<uint8_t>& bytes);

/** A config as JSON, and one a game hands over: a field whose value makes no sense is left out; `Refused` where it is no object. */
void writeJson(Json& j, const AnimalConfig& c);
AnimalConfig animalConfigOf(const JsonValue& json);

/** A mark of the clip that was passed, and where in it that lies. */
struct AnimalMark { Str kind; Str clip; double at = 0; };
struct AnimalFigurePlay : AnimalPlay { double at = 0; Opt<bool> loop; };

/** How badly it is off: `whole`, `hurt` or `badly`; and what it plays for a clip that is asked for, the first of these that was kept (where none was, the clip itself). */
enum class AnimalCondition { whole, hurt, badly };
const Named<List<Str>>& conditions(AnimalCondition c);

/**
 * An animal that moves, made of what was kept of one: bones and clips and nothing to draw. It takes no time worth speaking of,
 * and any number of them share their clips.
 *
 *   const auto data = std::make_shared<const AnimalData>(animalData(sheep));
 *   AnimalFigure one(data);
 *   one.play("Walk");
 *   for (const AnimalMark& m : one.update(dt)) if (m.kind == "bite") …
 */
class AnimalFigure {
 public:
  const std::shared_ptr<const AnimalData> data;
  /** The root of its bones, +Z ahead, in metres. */
  std::shared_ptr<Group> object = std::make_shared<Group>();
  List<std::shared_ptr<Joint>> bones;
  std::shared_ptr<Skeleton> skeleton;
  AnimationMixer mixer{object.get()};
  List<std::shared_ptr<Object3D>> places;
  /** The clip that plays; "" for none. */
  Str current;
  /** The point it looks at, in its own space; none: where its clip does. */
  Opt<Vec3> watched;

  explicit AnimalFigure(std::shared_ptr<const AnimalData> data);
  AnimalFigure(const AnimalFigure&) = delete;
  AnimalFigure& operator=(const AnimalFigure&) = delete;

  /** What it can play. */
  const AnimalKeptClip& clip(std::string_view name) const;
  AnimationAction& play(const Str& asked, const AnimalFigurePlay& o = {});
  AnimalCondition condition() const { return state; }
  /** How badly it is off, from now on: what plays goes over into the clip for that, from the same moment of its round. */
  void condition(AnimalCondition to);
  /**
   * It flinches from a blow, over whatever plays, which goes on: from so many degrees to its left (0: from the front, 180: from
   * behind), and how hard, 1 as a rule and 1.5 at the most. Its feet stay where the clip has them.
   */
  void flinch(double from = 0, double much = 1);
  /** The clip that plays goes on at another speed from where it is; 0: it stands still. Whether one plays. */
  bool pace(double speed);
  /** How many seconds into its clip it is. */
  double time() const { return action ? action->time : 0; }
  /** Everything stops, and it stands as it was made. */
  void stop();
  /** So many seconds further; the marks of the clip that were passed on the way. */
  List<AnimalMark> update(double dt);
  /** Between its eyes, in its own space. */
  Vec3 eye() const { return from(data->look.head, Vec3(data->look.from)); }

 private:
  std::shared_ptr<AnimationAction> action;
  bool goOn = true, over = false;
  /** The turn that is laid over the head, and over the eyes on top of it; the way the clip has the head by and by; and what the clip has the bones at that were turned. */
  Quat turn, glance;
  Opt<Quat> kept;
  bool lost = false;
  List<std::pair<int, Quat>> own;
  /** The clip that was asked for, and how: another may play for it (`condition`). */
  Str asked;
  AnimalFigurePlay how;
  AnimalCondition state = AnimalCondition::whole;
  /** The blows it still flinches from: where each came from, how hard, and how long ago. */
  struct Struck { double from, much, t; };
  List<Struck> struck;

  Vec3 from(int bone, Vec3 v) const;
  Quat turned(int bone) const;
  void lay(int bone, const Quat& by);
  void bare();
  void look(double dt);
  /** What it plays for a clip as it is off now. */
  Str as(const Str& name) const;
  void jolt(double dt);
  void give(const List<int>& bones, double up, double left, double over);
};

}  // namespace fx::animals
