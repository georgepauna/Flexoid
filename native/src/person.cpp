#include "person.h"

namespace fx {
namespace {

using B = BodyParams;
using Sliders = List<std::pair<double B::*, double>>;
template <class T> const T& under(const List<std::pair<std::string_view, T>>& all, std::string_view name) {
  for (const auto& [k, v] : all) if (k == name) return v;
  throw std::out_of_range("nothing by the name " + Str(name));
}

/** The builds, as slider values. Heroic is the sliders' own defaults. */
const List<std::pair<std::string_view, Sliders>> BUILD = {
  {"slight", {{&B::shoulders, 0.83}, {&B::chest, 0.86}, {&B::waist, 0.9}, {&B::hips, 0.93}, {&B::arms, 0.74}, {&B::legs, 0.82}, {&B::hands, 0.84}, {&B::feet, 0.87}, {&B::neckLength, 1.05}}},
  {"average", {{&B::shoulders, 0.9}, {&B::chest, 0.93}, {&B::waist, 1.02}, {&B::arms, 0.82}, {&B::legs, 0.9}, {&B::hands, 0.86}, {&B::feet, 0.9}, {&B::belly, 0.1}}},
  {"athletic", {{&B::shoulders, 0.96}, {&B::chest, 0.97}, {&B::waist, 0.94}, {&B::arms, 0.9}, {&B::legs, 0.96}, {&B::hands, 0.9}, {&B::feet, 0.92}}},
  {"heavy", {{&B::shoulders, 0.97}, {&B::chest, 1.08}, {&B::waist, 1.38}, {&B::hips, 1.16}, {&B::belly, 0.62}, {&B::arms, 0.98}, {&B::legs, 1.08}, {&B::hands, 0.9}, {&B::feet, 0.92}, {&B::neckLength, 0.85}, {&B::jaw, 1.08}}},
  {"heroic", {}},
};
/** What a frame or an age does to a build: factors on the sliders, and what is added to those that run either side of 0. */
const Sliders FEMININE = {{&B::height, 0.94}, {&B::shoulders, 0.9}, {&B::chest, 0.94}, {&B::waist, 0.88}, {&B::hips, 1.08}, {&B::arms, 0.88}, {&B::hands, 0.93}, {&B::feet, 0.92}, {&B::jaw, 0.88}, {&B::noseSize, 0.85}, {&B::eyeSize, 1.06}, {&B::chin, 0.86}, {&B::lips, 1.14}, {&B::cheeks, 1.06}, {&B::noseWidth, 0.93}};
const Sliders FEMININE_ADD = {{&B::eyeTilt, 0.25}};
/** How rounded the seat of a grown woman is. (`SEAT` is what seat.h calls what is sat on.) */
const List<std::pair<std::string_view, double>> SEAT_OF = {{"slight", 1.1}, {"average", 1.2}, {"athletic", 1.25}, {"heavy", 1.3}, {"heroic", 1.25}};
const List<std::pair<std::string_view, double>> BUST = {{"slight", 0.35}, {"average", 0.5}, {"athletic", 0.42}, {"heavy", 0.72}, {"heroic", 0.55}};
// a child's face is round where an adult's is long: full cheeks down to a small chin, a short nose turned up, a small mouth
const Sliders CHILD = {{&B::headSize, 1.32}, {&B::legLength, 0.86}, {&B::armLength, 0.96}, {&B::shoulders, 0.84}, {&B::chest, 0.88}, {&B::hips, 0.95}, {&B::arms, 0.88}, {&B::legs, 0.9}, {&B::neckLength, 0.78}, {&B::jaw, 0.86}, {&B::eyeSize, 1.16}, {&B::noseSize, 0.5}, {&B::earSize, 1.06}, {&B::faceWidth, 1.05}, {&B::cheeks, 1.4}, {&B::chin, 0.68}, {&B::noseWidth, 0.92}, {&B::lips, 0.74}, {&B::mouthWidth, 0.86}};
const Sliders CHILD_ADD = {{&B::noseBridge, -0.75}};
const Sliders ELDER = {{&B::height, 0.97}, {&B::shoulders, 0.95}, {&B::chest, 0.97}, {&B::waist, 1.05}, {&B::arms, 0.9}, {&B::legs, 0.92}, {&B::neckLength, 0.94}, {&B::earSize, 1.1}, {&B::noseSize, 1.1}, {&B::cheeks, 0.86}, {&B::lips, 0.8}, {&B::eyeSize, 0.92}};
const Sliders ELDER_ADD = {{&B::noseBridge, 0.2}, {&B::eyeTilt, -0.25}};
// features: a face is told from another by a few things that go together, not by one slider a little off
struct Drawn { Sliders times, add; };
const List<std::pair<std::string_view, Drawn>> FACE = {
  {"even", {{}, {}}},
  {"square", {{{&B::jaw, 1.16}, {&B::faceWidth, 1.06}, {&B::chin, 1.22}, {&B::cheeks, 0.94}, {&B::noseWidth, 1.12}, {&B::lips, 0.86}, {&B::mouthWidth, 1.08}, {&B::eyeSize, 0.93}}, {}}},
  {"long", {{{&B::faceWidth, 0.9}, {&B::jaw, 0.93}, {&B::cheeks, 0.8}, {&B::chin, 1.15}, {&B::noseSize, 1.2}, {&B::noseWidth, 0.86}, {&B::lips, 0.82}, {&B::eyeSpacing, 0.95}, {&B::earSize, 1.08}}, {{&B::noseBridge, 0.45}}}},
  {"round", {{{&B::faceWidth, 1.09}, {&B::cheeks, 1.3}, {&B::chin, 0.8}, {&B::noseSize, 0.8}, {&B::noseWidth, 1.12}, {&B::lips, 1.12}, {&B::eyeSize, 1.04}}, {{&B::noseBridge, -0.5}}}},
  {"heart", {{{&B::faceWidth, 1.04}, {&B::jaw, 0.86}, {&B::chin, 0.74}, {&B::cheeks, 1.1}, {&B::noseSize, 0.82}, {&B::noseWidth, 0.9}, {&B::lips, 1.22}, {&B::eyeSize, 1.1}}, {{&B::noseBridge, -0.3}, {&B::eyeTilt, 0.5}}}},
  {"hawk", {{{&B::faceWidth, 0.96}, {&B::noseSize, 1.45}, {&B::noseWidth, 0.88}, {&B::cheeks, 0.78}, {&B::chin, 1.08}, {&B::lips, 0.74}, {&B::eyeSize, 0.92}, {&B::eyeSpacing, 0.94}}, {{&B::noseBridge, 1}, {&B::eyeTilt, -0.25}}}},
  {"broad", {{{&B::faceWidth, 1.04}, {&B::noseSize, 1.05}, {&B::noseWidth, 1.4}, {&B::lips, 1.42}, {&B::mouthWidth, 1.14}, {&B::eyeSpacing, 1.06}, {&B::cheeks, 1.1}}, {{&B::noseBridge, -0.4}}}},
  {"fine", {{{&B::jaw, 0.87}, {&B::faceWidth, 0.95}, {&B::chin, 0.86}, {&B::noseSize, 0.75}, {&B::noseWidth, 0.8}, {&B::lips, 0.92}, {&B::mouthWidth, 0.9}, {&B::eyeSize, 1.1}, {&B::earSize, 0.9}}, {{&B::eyeTilt, 0.7}}}},
  {"heavy", {{{&B::jaw, 1.18}, {&B::faceWidth, 1.1}, {&B::cheeks, 1.26}, {&B::chin, 1.25}, {&B::noseSize, 1.28}, {&B::noseWidth, 1.28}, {&B::lips, 0.84}, {&B::eyeSize, 0.86}, {&B::earSize, 1.15}}, {}}},
  {"lean", {{{&B::faceWidth, 0.96}, {&B::jaw, 1.03}, {&B::cheeks, 0.66}, {&B::chin, 1.18}, {&B::noseWidth, 0.92}, {&B::lips, 0.76}, {&B::mouthWidth, 1.12}, {&B::eyeSize, 0.95}}, {{&B::noseBridge, 0.3}, {&B::eyeTilt, -0.4}}}},
};

}  // namespace

Person personOf(const Opt<Str>& age, const Opt<Str>& build, const Opt<Str>& frame, const Opt<Str>& features) {
  Person out;
  if (age && includes(AGES, *age)) out.age = age;
  if (build && includes(BUILDS, *build)) out.build = build;
  if (frame && includes(FRAMES, *frame)) out.frame = frame;
  if (features && includes(FEATURES, *features)) out.features = features;
  return out;
}

BodyParams personBody(const Person& person) {
  const Str age = person.age.value_or("adult");
  const Str build = person.build.value_or(age == "adult" ? "heroic" : "average");
  BodyParams out = DEFAULT_BODY;
  for (const auto& [k, v] : under(BUILD, build)) out.*k = v;
  const auto times = [&](const Sliders& f, const Sliders& add, double strength = 1) {
    for (const auto& [k, v] : f) out.*k *= 1 + (v - 1) * strength;
    for (const auto& [k, v] : add) out.*k += v * strength;
  };
  if (person.frame == "feminine") {
    // a child's frame is nearly the same either way
    times(FEMININE, FEMININE_ADD, age == "child" ? 0.25 : 1);
    out.bust = age == "child" ? 0 : under(BUST, build);
    if (age == "adult") out.seat = under(SEAT_OF, build);
  }
  if (age == "child") {
    times(CHILD, CHILD_ADD);
    out.height = 1.36;
    out.belly *= 0.5;
  } else if (age == "elder") {
    times(ELDER, ELDER_ADD);
    out.belly += 0.1;
    out.stoop = 0.55;
  }
  // (a child's features are still mostly a child's)
  const Drawn& face = under(FACE, person.features.value_or("even"));
  times(face.times, face.add, age == "child" ? 0.5 : 1);
  for (const ParamSpec& p : BODY_PARAMS) out.*p.field = round(min(p.max, max(p.min, out.*p.field)) * 1000) / 1000;
  return out;
}

body::SomeFace personFace(const Person& person) {
  body::SomeFace out;
  if (person.age == "child") out.lines = "none", out.brows = "thin";
  else if (person.age == "elder") out.lines = "aged";
  if (person.frame == "feminine") out.lashes = "full";
  return out;
}

Named<Str> personColors(const Person& person) {
  if (person.age == "elder") return {{"hair", Str(ELDER_HAIR)}};
  return {};
}

}  // namespace fx
