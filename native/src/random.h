// Characters drawn by chance, each from a seed (src/random.ts).
#pragma once
#include "config.h"
#include "parts/worlds.h"
#include "person.h"

namespace fx {

/** Small seedable generator (mulberry32): each call gives the next number in 0..1. */
struct Rng {
  uint32_t a = 0;
  double operator()();
};
inline Rng rng(double seed) { return {toUint(seed)}; }

/** Whether a limb is missing: `true` for one drawn by chance, or the limbs themselves. */
struct MissingAsked {
  bool any = false;
  Opt<Missing> limbs;
  MissingAsked() = default;
  MissingAsked(bool any) : any(any) {}
  MissingAsked(const Missing& limbs) : any(true), limbs(limbs) {}
};

struct RandomOptions {
  /** Who it is: each one of `AGES`, `BUILDS`, `FRAMES` and `FEATURES`. */
  Opt<Str> age = {};
  Opt<Str> build = {};
  Opt<Str> frame = {};
  Opt<Str> features = {};
  /** One of `WORLD_IDS`: what a world's name stands for. */
  Opt<parts::WorldId> world = {};
  parts::OneOrMore era = std::nullopt;
  parts::OneOrMore culture = std::nullopt;
  parts::OneOrMore genres = std::nullopt;
  /** Dress the character from one kind of world: one of the six themes. A `world`, or an `era`, a `culture` and `genres`, say it more closely and are taken instead where given. */
  Opt<parts::Theme> theme = {};
  /** Dress it for a walk of life. With this, or an age, build, frame or features, the result is an ordinary person of that kind. */
  Opt<Str> walk = {};
  /**
   * A limb is missing: true for one drawn by chance (a leg or a hand, sometimes both, with what that world wears in
   * its place, or nothing, and a crutch or a cane), or the limbs themselves (`Missing{.leg = Side::L}`). Left out, as usual, nobody is missing anything.
   */
  MissingAsked missing = {};
};

/**
 * What a random character is dressed from. A theme is the whole of it, as ever. A world, or an era, that names no
 * culture has people of every culture in it, but each of them keeps to one: the seed draws it (by how much each has to
 * wear there, most often none, which is what anyone wears), and the parts are that culture's and anyone's.
 */
Opt<parts::Asked> randomWardrobe(double seed, const RandomOptions& opts = {});

struct MissingDrawn {
  Missing missing;
  Named<PartChoice> parts;
};
/** What a random character with a limb missing has: the limbs, and what is worn and carried for them. Drawn from a stream of its own, so the rest of the character is the one its seed always gave. */
Opt<MissingDrawn> randomMissing(double seed, const RandomOptions& opts, const Opt<parts::Asked>& among);
Opt<MissingDrawn> randomMissing(double seed, const RandomOptions& opts = {});

/**
 * A random but coherent character. Pass a seed for a repeatable result, and a theme to dress it for one kind
 * of world. With a walk of life (or an age, build, frame or features) it is one of the people of that world, built by
 * `randomPerson`; without, anything the wardrobe holds on a body of any shape.
 */
FlexoidConfig randomConfig(double seed, const RandomOptions& opts = {});
/** With a seed nobody chose. */
FlexoidConfig randomConfig();

/** A face of one's own: the sliders of its shape, strayed from `base` by a draw that depends on nothing but the seed. */
SomeBody randomFace(double seed, const BodyParams& base = DEFAULT_BODY, double spread = 1);
/** The kind of face a seed has: like `randomFace`, a draw that depends on nothing but the seed. */
Str randomFeatures(double seed, std::string_view frame = "masculine");

/**
 * One of the ordinary people of a world: a labourer, a clerk, a guard, a child of the town. The age, build
 * and frame are drawn as they fall in such a crowd (or taken from the options), the clothes are those that
 * walk of life wears in that theme, nothing clashes, skin runs over the whole range of tones and hair goes
 * with it. The same seed and options always give the same person.
 */
FlexoidConfig randomPerson(double seed, const RandomOptions& opts = {});

/**
 * The same outfit in another colourway. Every dyed channel moves round the
 * colour wheel by the same amount, so colours that matched still match and
 * accents stay accents; greys stay grey, leather stays in its browns, lights
 * get a colour of their own, and metal, glass, skin and hair are left alone.
 * Each seed gives one colourway of the colours the config has now.
 */
FlexoidConfig recolor(const FlexoidConfig& config, double seed);
FlexoidConfig recolor(const FlexoidConfig& config);

}  // namespace fx
