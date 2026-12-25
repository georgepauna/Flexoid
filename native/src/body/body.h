#pragma once
#include "../core/rig.h"
#include "head.h"

namespace fx::parts { struct Ctx; struct Cover; }
namespace fx::body {

/** The words of a face, as a config writes them. */
struct FaceOptions {
  /** smile, neutral, frown, open */
  Str mouth = "neutral";
  /** soft, thin, thick, angry, worried, none */
  Str brows = "soft";
  /** round, tall, sleepy, narrow */
  Str eyes = "round";
  /** Beard shadow painted on the jaw: none, light, heavy. */
  Str stubble = "none";
  /** How much ink is drawn into the face: just the features (none), the main planes (light), every furrow (heavy), or the lines of old age as well (aged). */
  Str lines = "light";
  /** How the upper eyelid is drawn: one plain line (plain), or a heavy lash line that runs out into a wing (full). */
  Str lashes = "plain";
  bool operator==(const FaceOptions&) const = default;
};
/** Some of the words of a face: `Partial<FaceOptions>`. */
struct SomeFace {
  Opt<Str> mouth, brows, eyes, stubble, lines, lashes;
  /** `{ ...face, ...this }`. */
  FaceOptions over(FaceOptions face) const;
  /** `{ ...this, ...other }`. */
  SomeFace& take(const SomeFace& other);
  bool operator==(const SomeFace&) const = default;
};

/** The words there are for each, by the option's name. */
const Named<List<Str>>& FACE_OPTIONS();
/** neutral, soft, round, none, light, plain. */
const FaceOptions& DEFAULT_FACE();

/** Where the face features sit, for parts that need to line up with them. */
struct FaceInfo {
  Vec3 eyeL, eyeR, eyeDir;
  double eyeR0 = 0;
  Vec3 earL, nose, mouth;
};
FaceInfo faceInfo(parts::Ctx& c);

HeadGrid buildBody(parts::Ctx& c, const FaceOptions& face, const List<parts::Cover>& covers);

/** The thumb. `grow` puffs it out for gloves. */
void thumb(parts::Ctx& c, const Str& channel, double sgn, double grow);
/** The four fingers. `grow` puffs them out for gloves. */
void fingers(parts::Ctx& c, const Str& channel, double sgn, double grow);
/**
 * One jointed finger (or the thumb) as a glove or a made hand has it: a tapered sweep with a little swell at
 * each knuckle, weighted to its three bones. `grow` puffs it out for gloves.
 */
void finger(parts::Ctx& c, const Str& channel, double sgn, Finger name, double grow = 0);

/** The cleft of the seat, for tuning: how deep and how wide the cut is, and how deep the valley the cheeks round into (metres). */
inline constexpr struct { double depth = 0.015, width = 0.02, valley = 0.008; } CLEFT;

/**
 * The relief the body is drawn with on a tube (muscle, the bust, the ankle bones): it moves a point of the tube's own
 * surface to where the skin is. For what lies on the bare skin and has to stay on it (`marks`).
 */
Fn<void(Vec3& p, double theta, double t)> skinForm(parts::Ctx& c, TubeName tube);
inline Fn<void(Vec3& p, double theta, double t)> skinForm(parts::Ctx& c, std::string_view tube) { return skinForm(c, tubeOf(tube)); }

}  // namespace fx::body
