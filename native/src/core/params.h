#pragma once
#include "../base.h"

namespace fx {

/** Body shape sliders. Everything is a multiplier around 1 unless noted. */
struct BodyParams {
  /** Total standing height in metres (crown to floor, no shoes or hat). */
  double height = 1.75;
  double headSize = 1;
  double neckLength = 1;
  double shoulders = 1;
  double chest = 1;
  double waist = 1;
  double hips = 1;
  /** 0..1.5 */
  double bust = 0;
  /** 0..1 */
  double belly = 0;
  double arms = 1;
  double legs = 1;
  double armLength = 1;
  double legLength = 1;
  double hands = 1;
  double feet = 1;
  double jaw = 1;
  double eyeSize = 1;
  double eyeSpacing = 1;
  double noseSize = 1;
  double earSize = 1;
  /** 0 = round ears, 1 = long pointed ears. */
  double earPoint = 0;
  /** 0..1: posture, from standing straight to the bent back of great age. Changes every clip, not the mesh. */
  double stoop = 0;
  double faceWidth = 1;
  double cheeks = 1;
  double chin = 1;
  double noseWidth = 1;
  /** -1..1: the nose in profile, from scooped and turned up, through straight (0), to high and hooked. */
  double noseBridge = 0;
  double lips = 1;
  double mouthWidth = 1;
  /** -1..1: the outer corners of the eyes turned down, level with the stylised default (0), or turned up. */
  double eyeTilt = 0;
  /** 0..1: how far the fingernails run out past the fingertips. */
  double nails = 0;
  /** Fullness of the buttocks. */
  double seat = 1;
  /** Thickness of the forearms, on top of `arms`. */
  double forearms = 1;

  /** A slider by its name, as a config says it: `P["seat"]` is `P.seat`. */
  double& operator[](std::string_view key);
  double operator[](std::string_view key) const;
  /** All of them by name, in the order of `BODY_PARAMS`: a whole body goes wherever some sliders of one do. */
  operator Named<double>() const;
  bool operator==(const BodyParams&) const = default;
};

/** Some of the sliders, by name: `Partial<BodyParams>`. */
using SomeBody = Named<double>;

struct ParamSpec {
  std::string_view key;
  std::string_view label;
  double min;
  double max;
  double def;
  /** How far the slider goes for a caricature (`FlexoidConfig.caricature`), where that is further than a person's. */
  Opt<V2> wide;
  /** 'Build', 'Proportions' or 'Face'. */
  std::string_view group;
  /** What the slider does, in a sentence. */
  std::string_view about;
  double BodyParams::*field;
};

inline constexpr ParamSpec BODY_PARAMS[] = {
  {.key = "height", .label = "Height (m)", .min = 1.0, .max = 2.3, .def = 1.75, .group = "Build", .about = "Standing height in metres. 1.75 is an average adult; a child is 1.1 to 1.5.", .field = &BodyParams::height},
  {.key = "shoulders", .label = "Shoulders", .min = 0.75, .max = 1.4, .def = 1, .wide = V2{0.65, 1.7}, .group = "Build", .about = "Shoulder width. 1 is broad and heroic; 0.85 to 0.92 for a slight or feminine frame.", .field = &BodyParams::shoulders},
  {.key = "chest", .label = "Chest", .min = 0.8, .max = 1.45, .def = 1, .wide = V2{0.7, 1.65}, .group = "Build", .about = "Depth and width of the rib cage. 1 is a deep, athletic chest.", .field = &BodyParams::chest},
  {.key = "waist", .label = "Waist", .min = 0.75, .max = 1.6, .def = 1, .wide = V2{0.6, 2.1}, .group = "Build", .about = "Girth at the waist. Under 0.9 is narrow; over 1.15 reads as stout.", .field = &BodyParams::waist},
  {.key = "hips", .label = "Hips", .min = 0.8, .max = 1.4, .def = 1, .wide = V2{0.7, 1.8}, .group = "Build", .about = "Width of the hips.", .field = &BodyParams::hips},
  {.key = "bust", .label = "Bust", .min = 0, .max = 1.5, .def = 0, .group = "Build", .about = "0 is a flat chest, 1 a full bust, 1.5 a very full one.", .field = &BodyParams::bust},
  {.key = "belly", .label = "Belly", .min = 0, .max = 1, .def = 0, .group = "Build", .about = "0 is a flat stomach, 1 a big round belly.", .field = &BodyParams::belly},
  {.key = "arms", .label = "Arm thickness", .min = 0.7, .max = 1.7, .def = 1, .wide = V2{0.5, 2.2}, .group = "Build", .about = "Thickness of the arms: muscle or bulk. 1 is strong, 0.8 thin, 1.4 a strongman.", .field = &BodyParams::arms},
  {.key = "legs", .label = "Leg thickness", .min = 0.7, .max = 1.6, .def = 1, .wide = V2{0.5, 2.2}, .group = "Build", .about = "Thickness of the legs.", .field = &BodyParams::legs},
  {.key = "headSize", .label = "Head size", .min = 0.8, .max = 1.7, .def = 1, .wide = V2{0.7, 2.2}, .group = "Proportions", .about = "Head size against the body. Children are 1.15 to 1.35.", .field = &BodyParams::headSize},
  {.key = "neckLength", .label = "Neck length", .min = 0.5, .max = 1.6, .def = 1, .wide = V2{0.3, 2.2}, .group = "Proportions", .about = "Length of the neck.", .field = &BodyParams::neckLength},
  {.key = "armLength", .label = "Arm length", .min = 0.8, .max = 1.2, .def = 1, .group = "Proportions", .about = "Length of the arms.", .field = &BodyParams::armLength},
  {.key = "legLength", .label = "Leg length", .min = 0.7, .max = 1.25, .def = 1, .group = "Proportions", .about = "Length of the legs against the trunk. Children and stocky people are under 1.", .field = &BodyParams::legLength},
  {.key = "hands", .label = "Hand size", .min = 0.8, .max = 1.5, .def = 1, .wide = V2{0.65, 2}, .group = "Proportions", .about = "Hand size. 1 is the oversized comic-book hand; 0.85 is natural.", .field = &BodyParams::hands},
  {.key = "feet", .label = "Foot size", .min = 0.8, .max = 1.5, .def = 1, .wide = V2{0.65, 2}, .group = "Proportions", .about = "Foot size. 1 is large; 0.85 is natural.", .field = &BodyParams::feet},
  {.key = "jaw", .label = "Jaw width", .min = 0.75, .max = 1.25, .def = 1, .wide = V2{0.65, 1.5}, .group = "Face", .about = "Jaw width: 0.8 narrow and soft, 1.2 square and heavy.", .field = &BodyParams::jaw},
  {.key = "eyeSize", .label = "Eye size", .min = 0.75, .max = 1.3, .def = 1, .wide = V2{0.6, 1.8}, .group = "Face", .about = "Eye size. Larger eyes read as younger and softer.", .field = &BodyParams::eyeSize},
  {.key = "eyeSpacing", .label = "Eye spacing", .min = 0.9, .max = 1.12, .def = 1, .wide = V2{0.85, 1.25}, .group = "Face", .about = "Distance between the eyes.", .field = &BodyParams::eyeSpacing},
  {.key = "noseSize", .label = "Nose size", .min = 0.3, .max = 1.75, .def = 1, .wide = V2{0.2, 2.6}, .group = "Face", .about = "0.3 is a button nose, 1 average, 1.75 very large.", .field = &BodyParams::noseSize},
  {.key = "earSize", .label = "Ear size", .min = 0.6, .max = 1.6, .def = 1, .wide = V2{0.4, 3}, .group = "Face", .about = "Ear size.", .field = &BodyParams::earSize},
  {.key = "earPoint", .label = "Ear point", .min = 0, .max = 1, .def = 0, .group = "Face", .about = "0 is a round human ear, 1 a long pointed ear.", .field = &BodyParams::earPoint},
  {.key = "stoop", .label = "Stoop", .min = 0, .max = 1, .def = 0, .group = "Proportions", .about = "Posture: 0 stands straight, 1 has the bent back, forward head and soft knees of great age.", .field = &BodyParams::stoop},
  {.key = "faceWidth", .label = "Face width", .min = 0.88, .max = 1.14, .def = 1, .wide = V2{0.84, 1.25}, .group = "Face", .about = "Width of the whole head against its height: under 1 a long, narrow face, over 1 a broad one.", .field = &BodyParams::faceWidth},
  {.key = "cheeks", .label = "Cheeks", .min = 0.6, .max = 1.5, .def = 1, .wide = V2{0.4, 2}, .group = "Face", .about = "Fullness of the cheeks and the lower face: 0.7 hollow and gaunt, 1.3 round and full; children are about 1.4.", .field = &BodyParams::cheeks},
  {.key = "chin", .label = "Chin", .min = 0.6, .max = 1.4, .def = 1, .wide = V2{0.4, 2}, .group = "Face", .about = "Size of the chin: under 1 small, round and set back, over 1 broad and jutting.", .field = &BodyParams::chin},
  {.key = "noseWidth", .label = "Nose width", .min = 0.7, .max = 1.5, .def = 1, .wide = V2{0.6, 1.6}, .group = "Face", .about = "Width of the nose at the nostrils.", .field = &BodyParams::noseWidth},
  {.key = "noseBridge", .label = "Nose bridge", .min = -1, .max = 1, .def = 0, .group = "Face", .about = "The nose in profile: -1 scooped and turned up (a snub nose), 0 straight, 1 high-bridged and hooked.", .field = &BodyParams::noseBridge},
  {.key = "lips", .label = "Lips", .min = 0.5, .max = 1.6, .def = 1, .wide = V2{0.4, 2.2}, .group = "Face", .about = "Fullness of the lips: 0.6 thin and pale, 1.4 full.", .field = &BodyParams::lips},
  {.key = "mouthWidth", .label = "Mouth width", .min = 0.8, .max = 1.3, .def = 1, .wide = V2{0.75, 1.45}, .group = "Face", .about = "Width of the mouth.", .field = &BodyParams::mouthWidth},
  {.key = "eyeTilt", .label = "Eye tilt", .min = -1, .max = 1, .def = 0, .group = "Face", .about = "Slant of the eyes: -1 the outer corners turned down, 1 turned up.", .field = &BodyParams::eyeTilt},
  {.key = "nails", .label = "Nail length", .min = 0, .max = 1, .def = 0, .group = "Proportions", .about = "Fingernails: 0 cut short, 0.4 long, 1 very long. Their colour is `colors.nails`; left out, they are unpainted.", .field = &BodyParams::nails},
  {.key = "seat", .label = "Seat", .min = 0.5, .max = 1.6, .def = 1, .wide = V2{0.4, 2}, .group = "Build", .about = "Fullness of the buttocks: 0.6 flat, 1 firm and athletic; over 1 the cheeks round out and stand out higher up, 1.6 very full.", .field = &BodyParams::seat},
  {.key = "forearms", .label = "Forearms", .min = 0.8, .max = 1.25, .def = 1, .wide = V2{0.6, 2}, .group = "Build", .about = "Thickness of the forearms against the rest of the arm: 1 is strong, 1.25 a dock worker.", .field = &BodyParams::forearms},
};

/** Sliders added after the first release come last, and `randomConfig`'s first generator leaves them alone. */
inline constexpr std::string_view LATER_PARAMS[] = {"stoop", "faceWidth", "cheeks", "chin", "noseWidth", "noseBridge", "lips", "mouthWidth", "eyeTilt", "nails", "seat", "forearms"};

inline constexpr BodyParams DEFAULT_BODY{};

/** The ends of a slider: a person's, or a caricature's. */
V2 sliderRange(const ParamSpec& spec, bool caricature = false);

/** Sliders on top of a base: the defaults, or what `personBody` gives for an age, build, frame and features. `caricature`: as far as each goes for one. */
BodyParams resolveBody(const SomeBody& p = {}, const BodyParams& base = DEFAULT_BODY, bool caricature = false);

}  // namespace fx
