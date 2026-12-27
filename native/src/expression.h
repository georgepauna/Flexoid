#pragma once
#include "core/bones.h"
#include "core/math.h"
#include "three/math.h"

namespace fx {
struct Object3D;
struct Mesh;

/**
 * A face that moves. Shapes lie over the head and the eyes as morph targets, in the
 * built character and in the exported file under the same names.
 *
 * On the head:
 *
 *   mouthOpen  the jaw swings down and the lips part
 *   blink      the eyelids close over the eyes
 *   smile      the corners of the mouth go up and out, and the cheeks rise
 *   frown      the corners go down, the lower lip pushes up
 *   stretch    the mouth is pulled wide and thin: a grimace, gritted teeth
 *   pucker     the lips draw together and push forward: "oo", a whistle
 *   sneer      the upper lip lifts off the lower and the nose wrinkles
 *   browUp     the brows rise
 *   browDown   the brows come down and together
 *   browSad    their inner ends rise, the outer ones sink
 *   squint     the lower lids come up, the upper ones a little down
 *   wide       the upper lids draw back
 *   browLeft, browRight    that brow alone goes up in an arch, the other a little down: a brow cocked
 *   smirkLeft, smirkRight  that corner of the mouth alone goes up and back, and the mouth a little its way
 *   press      the lips are pressed together and rolled in, thin: something held back
 *   pout       the lower lip is pushed up and out, and the chin bunches under it
 *   winkLeft, winkRight    that eye alone shuts, the cheek under it coming up
 *
 * Left is the character's own left. A face has a side of its own (`Expression.side`): on a face of the other side
 * an expression's one-sided shapes are worn the other way round, so a cast does not all smirk alike.
 *
 * On the eyes, whose irises are discs of their own on the white:
 *
 *   lookLeft, lookRight, lookUp, lookDown   the irises go that way (left is the character's own left)
 *   irisSmall                               the irises shrink: a fright; the last four set
 *                                           a small iris right on an eye that is turned: each is worn as much as `irisSmall` times the look it is named for
 *
 * `Expression` drives them: a named expression (`EXPRESSIONS`), the playing clip's own (`act`), eyes that look
 * about and at things, blinks, and a mouth that talks. Nothing is rebuilt and no clip is touched.
 */
enum class FaceShape : uint8_t {
  // on the head (HEAD_SHAPES; a new one goes at the end of these: games that drive the face in their own code count on the order)
  mouthOpen, blink, smile, frown, stretch, pucker, sneer, browUp, browDown, browSad, squint, wide, browLeft, browRight, smirkLeft, smirkRight, press, pout, winkLeft, winkRight, bare, puff,
  // on the eyes (EYE_SHAPES)
  lookLeft, lookRight, lookUp, lookDown, irisSmall, irisSmallLeft, irisSmallRight, irisSmallUp, irisSmallDown,
};
/** The first `HEAD_SHAPE_COUNT` are the head's, the `EYE_SHAPE_COUNT` after them the eyes'. */
using HeadShape = FaceShape;
using EyeShape = FaceShape;
inline constexpr int HEAD_SHAPE_COUNT = 22, EYE_SHAPE_COUNT = 9, FACE_SHAPE_COUNT = HEAD_SHAPE_COUNT + EYE_SHAPE_COUNT;
/** Their names, in their order. */
inline constexpr std::array<std::string_view, HEAD_SHAPE_COUNT> HEAD_SHAPES = {"mouthOpen", "blink", "smile", "frown", "stretch", "pucker", "sneer", "browUp", "browDown", "browSad", "squint", "wide", "browLeft", "browRight", "smirkLeft", "smirkRight", "press", "pout", "winkLeft", "winkRight", "bare", "puff"};
inline constexpr std::array<std::string_view, EYE_SHAPE_COUNT> EYE_SHAPES = {"lookLeft", "lookRight", "lookUp", "lookDown", "irisSmall", "irisSmallLeft", "irisSmallRight", "irisSmallUp", "irisSmallDown"};
inline constexpr std::array<std::string_view, FACE_SHAPE_COUNT> FACE_SHAPES = [] {
  std::array<std::string_view, FACE_SHAPE_COUNT> all{};
  for (int i = 0; i < FACE_SHAPE_COUNT; i++) all[i] = i < HEAD_SHAPE_COUNT ? HEAD_SHAPES[i] : EYE_SHAPES[i - HEAD_SHAPE_COUNT];
  return all;
}();
/** Something for each shape of a face: `of[FaceShape::smile]`. */
template <class T> struct ByShape : std::array<T, FACE_SHAPE_COUNT> {
  using std::array<T, FACE_SHAPE_COUNT>::operator[];
  T& operator[](FaceShape s) { return (*this)[static_cast<size_t>(s)]; }
  const T& operator[](FaceShape s) const { return (*this)[static_cast<size_t>(s)]; }
};

/** The mouth for one sound of a line: how far open, how round and how wide (each 0 to 1), and how long it takes beside the others. */
struct Sound {
  double open = 0, round = 0, wide = 0, len = 0;
  /** The lips meet for it (an m, a b, a p), whatever the face holds them at. */
  bool shut = false;
};
struct Speech {
  List<Sound> sounds;
  double length = 0;
};
/**
 * What a mouth does to say a line: one `Sound` for each letter that is heard (or for a few letters that are one sound:
 * sh, ch, th, ph, ng, oo, ee), and the lips at rest for the spaces and the stops (a comma is a breath, a full stop a
 * longer one). `length` is the sum of the sounds' lengths: about twelve to a second of ordinary speech. What stands in
 * brackets is not said. The text is UTF-8.
 */
Speech speechOf(const Str& text);
/** Seconds one unit of a `Sound`'s length takes at an ordinary pace of speech. */
inline constexpr double SPEECH_PACE = 0.11;
/** How far the eyes turn at a look of 1, radians: sideways until the iris is in the corner of the eye, less far up and down. */
inline constexpr struct { double side = 21 * DEG, up = 11 * DEG, down = 15 * DEG; } GAZE;

/** How much of each shape there is in an expression. */
using Mix = ByShape<double>;
/**
 * The expressions a face can be asked for by name, each a mix of the shapes. `blink` in a mix is how far the eyes
 * are shut while it lasts (blinks come on top), `mouthOpen` how far the mouth hangs open (talking comes on top).
 * A one-sided shape is written for the left; the face's own `side` says which side it is worn on.
 * `EXPRESSION_FAMILIES` groups them for a list, `GLANCES` says where the eyes go under one, and what the body does
 * with one is `BODY_LANGUAGE` (`bearing.h`).
 */
const Named<Mix>& EXPRESSIONS();
/** The name of an expression: a key of `EXPRESSIONS`. */
using FaceName = Str;
const List<FaceName>& FACE_NAMES();
/** Every expression in one family, for a list to choose from. */
const Named<List<FaceName>>& EXPRESSION_FAMILIES();

/**
 * What the eyes do by themselves under an expression, where nothing else has them (a clip's own look, a point they
 * are kept on): thought looks up and aside, shame at the floor, a mind made up straight at whoever it is.
 */
struct Glance {
  /** Where they go, each -1 to 1: to the face's own side (`Expression.side`), and up. */
  Opt<V2> look;
  /** How much of the time they are there, the rest back where they were looking (0.75 where nothing is said): eyes that never come back are a mask. */
  Opt<double> hold;
  /** How restless they are, as `FaceKey.dart`: 0 a fixed stare, 1 as anyone's, 3 darting about. */
  Opt<double> dart;
  /** How often they blink beside the usual (1 where nothing is said): 0 not at all. */
  Opt<double> blinks;
};
const Named<Glance>& GLANCES();

/** One moment of what a clip asks of the face: from `t` seconds into the clip until the next. */
struct FaceKey {
  double t = 0;
  FaceName face;
  /** How much of it, 0 to 1 (1 where nothing is said). */
  Opt<double> amount;
  /** Where the eyes look, each -1 to 1: to the character's left, and up. Straight ahead where nothing is said. */
  Opt<V2> look;
  /** How restless the eyes are: 0 a fixed stare, 1 as anyone's (where nothing is said), 3 darting about. */
  Opt<double> dart;
  /** The mouth works at words. */
  bool talk = false;
  /** The eyes blink as it begins. */
  bool blink = false;
  /** How quickly the face gets there, seconds (0.08 where nothing is said): a blow lands faster, a mood comes on slower. */
  Opt<double> ease;
};
/** What a clip asks of the face while it plays. */
struct FaceTrack {
  /** In order of time. */
  List<FaceKey> keys;
  /**
   * A loop's face goes round once in so many rounds of the clip (1 where nothing is said): a walk of one second wears a face that
   * changes over ten. The keys' `t` then runs on past the clip's length, up to `rounds` times it.
   */
  Opt<double> rounds;
};
/**
 * The key of a track that is in force at a time: the last one begun; in a loop, before the first, the last. Null where there is none.
 * For a face that takes several rounds, `time` counts on through them (`round * duration + time`).
 */
const FaceKey* faceAt(const FaceTrack* track, double time, bool loop = true);

/** A clip as the face has to know it (`Expression::act`): which one it is (by any address that is its own), what it asks of the face, and its length. */
struct ActedClip {
  const void* clip = nullptr;
  const FaceTrack* face = nullptr;
  double duration = 0;
};

/**
 * Drives the face shapes of one character: a Flexoid (`flexoid.expression`) or anything else built with its face.
 * Call `update(dt)` once a frame, after the animation.
 */
class Expression {
 public:
  /** How far the mouth is open, 0 to 1: set it from the loudness of a voice, or leave it at 0 and use `talking`. */
  double mouth = 0;
  /** How far the eyes are shut, 0 to 1: 1 asleep, 0.3 narrowed. Blinks come on top. */
  double eyes = 0;
  /** Speak without a voice: the mouth works at words, with rests between them, for as long as this is true. */
  bool talking = false;
  /** Off, `update` does nothing and the face stays as it is, whatever is asked of it meanwhile: for one too far off for a face to show. */
  bool on = true;
  /** Blink every few seconds. */
  bool blinking = true;
  /** The expression worn whatever plays, or none: then the face is the playing clip's (`acting`), and at rest the `mood`. */
  Opt<FaceName> face;
  /** How much of `face`, 0 to 1. */
  double amount = 1;
  /** A face, and how much of it, 0 to 1. */
  struct Worn { FaceName face; double amount = 1; };
  /** Faces worn beside `face`, each with its own amount (`wear`). */
  List<Worn> also;
  /** A person's own resting face: what shows where nothing else is asked, and under what is asked in part. */
  FaceName mood = "neutral";
  /** Wear what the playing clip asks for (`act`). Off, a clip plays with the face it finds. */
  bool acting = true;
  /** The eyes move about by themselves, in small jumps, as anyone's do. */
  bool wandering = true;
  /** The eyes go where an expression sends them by itself (`GLANCES`): aside in thought, down in shame. */
  bool glancing = true;
  /**
   * The side a face does one-sided things on: the corner a smirk goes up at, the brow that is cocked, the eye that
   * winks, and the side the eyes slide away to. Expressions are written for the left; a face of the right wears them
   * the other way round. Give the people of a scene different ones.
   */
  Side side = Side::L;
  struct Look { double x = 0, y = 0; };
  /** Where the eyes are told to look, each -1 to 1: `x` to the character's left, `y` up. A clip's own look and `lookAt` go before it. */
  Look look;
  /** Where the eyes are in the head bone's own space, metres at the character's size: what `lookAt` measures from. A Flexoid sets it. */
  Vec3 eyeAt{0, 0.085, 0.075};
  /** Shapes set by hand, each 0 to 1, on top of everything else: `shapes[FaceShape::browUp] = 1`. */
  ByShape<double> shapes{};
  /** What is on the face now: the mouth and the lids as `mouth`, `eyes` and blinks have them, every shape as it is shown, and where the eyes look. */
  struct { double mouth = 0, eyes = 0; Look look; ByShape<double> shapes{}; } shown;

  /** `seed`: what its blinks and glances come of; with none, every face made has another. */
  explicit Expression(Object3D* root, Opt<double> seed = {});

  /** True if anything under this object carries a face shape. */
  static bool has(Object3D* root);
  /** Find the meshes again: after the character was rebuilt, or the loaded tree changed. */
  void refresh();
  /** Blink now. */
  void blink();
  /**
   * Wear several faces at once, each with its amount (0 to 1: they are added up, so half a grief and half an anger are one face), or none
   * (the clip's own again), and take so many seconds to get there: grief that comes over four of them, evenly from the face there is
   * now, however long a frame is. Said once; 0 is the usual quick change.
   */
  void wear(const List<Worn>& faces, double over = 0);
  /**
   * Say a line without a voice: the mouth makes the shape of each sound of the text in turn (open for an a, round for
   * an o, shut for an m, at rest at a comma), over `seconds`, or at an ordinary pace. Gives back how long that takes,
   * for whoever times the scene by it. `say("")` breaks off. It is the mouth alone: an expression stays on the face
   * round it, and `talking` is for speech with no words to go by.
   */
  double say(const Str& text, Opt<double> seconds = {});
  /** A line is being said (`say`). */
  bool speaking() const { return line.has_value(); }
  /**
   * Keep the eyes on a point of the scene (world space), as far as they turn: past that they give up and look ahead.
   * None lets go. The head is the clip's business; this is the eyes alone. Where the playing clip sends the eyes
   * somewhere itself (down to a pocket, along a line of print) the clip has them, unless `firm`. `far`: past their reach they
   * wait in the corner for the head that comes after them (`Watcher::turn`).
   */
  void lookAt(const Opt<Vec3>& point, bool firm = false, bool far = false);
  /**
   * What the playing clip asks of the face at this moment: hand over the clip and the time it is at. `Flexoid.update` does this for the clip it plays.
   * A loop's face may take several rounds of the clip (`FaceTrack.rounds`): they are counted here as the time comes
   * round, or say which `round` it is where that has to be the same for everyone.
   */
  void act(const ActedClip& clip, double time = 0, bool loop = true, Opt<double> round = {});
  /** Be at once what `update` would come to in time: for a still picture. */
  void settle();
  void update(double dt, bool now = false);

 private:
  Object3D* root;
  struct Target { Mesh* mesh; std::array<int, FACE_SHAPE_COUNT> at; };
  List<Target> targets;
  uint32_t chance = 1;  // where its small repeatable source of chance is
  double rand();
  double said = 0;  // the mouth as the talking has it now
  struct Line { List<Sound> sounds; double t = 0, pace = 1; };
  Opt<Line> line;
  struct { double round = 0, wide = 0, shut = 0, talk = 0; } lips;  // what a line makes of the lips besides opening them
  struct { double t = 0, len = 0, peak = 0, left = 0; } syllable;
  struct { double wait = 0, t = -1; } lid;
  std::array<float, HEAD_SHAPE_COUNT + 1> worn{};  // the expression as it is on the face now
  Opt<FaceKey> cue;
  const FaceKey* cued = nullptr;  // which key that is a copy of
  struct { const void* clip = nullptr; double time = 0, round = 0; } playing;
  struct { double x = 0, y = 0, ox = 0, oy = 0, wait = 0.5; bool lost = false, away = true; FaceName of; } gaze;
  Opt<Vec3> target;
  bool firm = false, far = false;
  /** A face that is on its way, in the time it was given. */
  struct Way { std::array<float, HEAD_SHAPE_COUNT + 1> from; double t, over; };
  Opt<Way> way;
  Object3D* head = nullptr;
  void show();
};

}  // namespace fx
