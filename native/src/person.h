#pragma once
#include "body/body.h"
#include "core/params.h"

namespace fx {

/**
 * Who a character is, in four words. Each moves the *defaults* of the body sliders (and for age, of the
 * face lines and the hair colour); whatever a config sets itself still wins. With none of them given the
 * defaults are the ones Flexoid always had: an adult with the heroic build and even features.
 */
struct Person {
  /** Each one of `AGES`, `BUILDS`, `FRAMES` and `FEATURES`, or nothing. */
  Opt<Str> age, build, frame, features;
  bool operator==(const Person&) const = default;
};

inline constexpr std::string_view AGES[] = {"child", "adult", "elder"};
inline constexpr std::string_view BUILDS[] = {"slight", "average", "athletic", "heavy", "heroic"};
inline constexpr std::string_view FRAMES[] = {"masculine", "feminine"};
inline constexpr std::string_view FEATURES[] = {"even", "square", "long", "round", "heart", "hawk", "broad", "fine", "heavy", "lean"};

/** What each word stands for, in the order of its list. */
inline constexpr std::pair<std::string_view, std::string_view> AGE_ABOUT[] = {
  {"child", "About ten years old: 1.36 m, a large head on a small body, short legs, and a round, smooth face: full cheeks, a small chin, a short nose, big eyes."},
  {"adult", "Grown up. The default."},
  {"elder", "Old: a little shorter and thinner, a bent back and a forward head, grey hair, a deeply lined face."},
};
inline constexpr std::pair<std::string_view, std::string_view> BUILD_ABOUT[] = {
  {"slight", "Thin and narrow: small shoulders, thin arms and legs."},
  {"average", "An everyday body: neither trained nor heavy. The default for children and elders."},
  {"athletic", "Fit and lean: good shoulders, a trim waist, some muscle."},
  {"heavy", "Stout: a wide waist, a belly, thick limbs, a short neck."},
  {"heroic", "The comic-book hero: very broad shoulders, a deep chest, thick arms, big hands. The default for adults."},
};
inline constexpr std::pair<std::string_view, std::string_view> FRAME_ABOUT[] = {
  {"masculine", "Wider shoulders, narrower hips, a heavier jaw. The default."},
  {"feminine", "Narrower shoulders and waist, wider hips, a bust, a lighter jaw, about ten centimetres shorter."},
};
inline constexpr std::pair<std::string_view, std::string_view> FEATURES_ABOUT[] = {
  {"even", "Regular features, neither one thing nor another. The default."},
  {"square", "A broad jaw and a strong chin under a wide face, a straight thin mouth: the soldier, the smith."},
  {"long", "A long narrow face with hollow cheeks and a long, high-bridged nose: the scholar, the clerk."},
  {"round", "A wide face with full cheeks, a small chin and a short turned-up nose: the cook, the innkeeper."},
  {"heart", "Wide across the cheekbones and down to a small chin, with large eyes and full lips."},
  {"hawk", "A big hooked nose between close, narrow eyes, over sunken cheeks and a thin mouth."},
  {"broad", "A broad flat nose, full lips and a wide mouth, the eyes set well apart."},
  {"fine", "Small, delicate features: a narrow jaw, a little nose, large eyes that slant up."},
  {"heavy", "A big face: jowls, a thick nose, a heavy chin, small eyes, large ears."},
  {"lean", "Skin over bone: sharp cheekbones, hollow cheeks, a long chin, a wide thin mouth."},
};

/** The four words of a config, leaving out anything that is not one of the choices. */
Person personOf(const Opt<Str>& age, const Opt<Str>& build, const Opt<Str>& frame, const Opt<Str>& features);

/** The body sliders such a person starts from. With nothing given: `DEFAULT_BODY`. */
BodyParams personBody(const Person& person = {});

/** The face and hair an age and a frame start from. */
body::SomeFace personFace(const Person& person = {});
inline constexpr std::string_view ELDER_HAIR = "#9a9a9a";
/** Those colours of the palette that an age has of its own, by name. */
Named<Str> personColors(const Person& person = {});

}  // namespace fx
