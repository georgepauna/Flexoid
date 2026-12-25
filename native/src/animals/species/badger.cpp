#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../prowlers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace prowlers;

/** Two frames: a badger's, broad and flat on bow legs, and a weasel's, a long tube with its legs at the ends. One unit is 80 cm. */
const QuadJoints& FRAME(std::string_view name) {
  static const QuadJoints stout{
    .body = {0.262, 0}, .loin = {0.276, -0.105}, .hips = {0.262, -0.212}, .chest = {0.246, 0.1},
    .neck = {{0.244, 0.176}, {0.244, 0.212}}, .head = {0.246, 0.248}, .jaw = {0.239, 0.284},
    .fore = {.x = 0.092, .foot = 0.088, .blade = {0.318, 0.13}, .shoulder = {0.206, 0.198}, .elbow = {0.142, 0.122}, .wrist = {0.045, 0.142}, .ball = {0.018, 0.172}},
    .hind = {.x = 0.092, .foot = 0.1, .hip = {0.224, -0.22}, .knee = {0.14, -0.128}, .hock = {0.046, -0.262}, .ball = {0.018, -0.19}},
  };
  static const QuadJoints long_{
    .body = {0.226, 0.05}, .loin = {0.254, -0.085}, .hips = {0.226, -0.212}, .chest = {0.2, 0.19},
    .neck = {{0.224, 0.272}, {0.254, 0.318}}, .head = {0.282, 0.354}, .jaw = {0.275, 0.39},
    .fore = {.x = 0.056, .foot = 0.054, .blade = {0.246, 0.222}, .shoulder = {0.166, 0.274}, .elbow = {0.112, 0.206}, .wrist = {0.038, 0.226}, .ball = {0.016, 0.25}},
    .hind = {.x = 0.058, .foot = 0.064, .hip = {0.19, -0.224}, .knee = {0.12, -0.142}, .hock = {0.04, -0.262}, .ball = {0.016, -0.196}},
  };
  return name == "long" ? long_ : stout;
}
/** Tails: a short one, a rudder along the ground, a plume over the back, a brush, a thin one with a tuft. */
const List<YZ>& TAIL(std::string_view name) {
  static const Named<List<YZ>> all{
    {"short", {{0.262, -0.305}, {0.244, -0.345}, {0.22, -0.385}, {0.196, -0.425}, {0.176, -0.465}}},
    {"rudder", {{0.23, -0.305}, {0.19, -0.375}, {0.148, -0.45}, {0.11, -0.53}, {0.08, -0.61}, {0.058, -0.69}, {0.045, -0.77}}},
    {"plume", {{0.29, -0.295}, {0.35, -0.352}, {0.43, -0.39}, {0.52, -0.402}, {0.605, -0.385}, {0.675, -0.335}, {0.715, -0.265}}},
    {"brush", {{0.25, -0.3}, {0.222, -0.365}, {0.19, -0.43}, {0.165, -0.5}, {0.152, -0.575}, {0.15, -0.65}, {0.158, -0.72}}},
    {"whip", {{0.236, -0.298}, {0.215, -0.355}, {0.196, -0.415}, {0.182, -0.475}, {0.175, -0.535}, {0.175, -0.595}, {0.182, -0.655}}},
  };
  const auto* t = all.find(name);
  return t ? *t : all.at("short");
}
/** A badger's wedge, a weasel's flat small one, an otter's broad one all whisker pads, a skunk's pointed one, a wolverine's like a small bear's. */
const Face& FACE(std::string_view name) {
  static const Named<Face> all{
    {"badger", {
      .skull = {0.072, 0.05, 0.07}, .at = {0.036, 0.036}, .cheek = {.at = {0.05, 0.008, 0.036}, .r = {0.042, 0.036, 0.044}}, .brow = 0.7, .base = 0.082, .long_ = 0.108,
      .muzzle = {{-0.24, 0.022, 0.05, 0.034, 0.035}, {0.26, 0.016, 0.037, 0.027, 0.028}, {0.7, 0.0115, 0.0275, 0.0215, 0.022}, {1, 0.0105, 0.0215, 0.018, 0.018}},
      .jaw = {{-0.55, -0.01, 0.041, 0.021}, {0.3, -0.0165, 0.027, 0.0145}, {0.86, -0.0175, 0.017, 0.011}}, .lips = {-0.02, -0.006, -0.0105},
      .eye = {0.0365, 0.04, 0.0945}, .eyeR = 0.0112, .dir = {0.62, 0.06, 1}, .lid = 12, .slant = -4,
      .ear = {.at = {0.063, 0.05, 0.002}, .way = {0.66, 0.72, -0.2}, .len = 0.034, .wide = 0.027, .face = {0.6, 0, 1}}, .nose = {0.016, 0.0185, 0.003},
    }},
    {"weasel", {
      .skull = {0.062, 0.043, 0.068}, .at = {0.036, 0.034}, .cheek = {.at = {0.036, 0.01, 0.038}, .r = {0.034, 0.03, 0.04}}, .brow = 0.6, .base = 0.08, .long_ = 0.05,
      .muzzle = {{-0.5, 0.022, 0.045, 0.029, 0.031}, {0.2, 0.0165, 0.034, 0.0235, 0.0245}, {0.7, 0.012, 0.0245, 0.0185, 0.0185}, {1, 0.0115, 0.018, 0.0145, 0.0145}},
      .jaw = {{-1, -0.008, 0.036, 0.018}, {0.2, -0.0135, 0.0245, 0.0125}, {0.82, -0.014, 0.0155, 0.0095}}, .lips = {-0.1, -0.004, -0.0075},
      .eye = {0.0345, 0.0385, 0.086}, .eyeR = 0.0138, .dir = {0.62, 0.08, 1}, .lid = 4, .slant = 4,
      .ear = {.at = {0.049, 0.052, 0.002}, .way = {0.66, 0.74, -0.14}, .len = 0.029, .wide = 0.027, .face = {0.5, 0, 1}}, .nose = {0.017, 0.0125, 0.003},
    }},
    {"otter", {
      .skull = {0.076, 0.045, 0.074}, .at = {0.034, 0.034}, .cheek = {.at = {0.048, 0.006, 0.04}, .r = {0.04, 0.034, 0.046}}, .brow = 0.6, .base = 0.086, .long_ = 0.046,
      .muzzle = {{-0.5, 0.02, 0.055, 0.031, 0.034}, {0.2, 0.013, 0.047, 0.0275, 0.029}, {0.7, 0.0095, 0.0395, 0.0235, 0.0245}, {1, 0.0105, 0.0285, 0.0185, 0.0185}},
      .jaw = {{-0.9, -0.011, 0.045, 0.019}, {0.2, -0.0205, 0.033, 0.014}, {0.76, -0.0215, 0.0225, 0.0105}}, .lips = {-0.14, -0.006, -0.0125},
      .eye = {0.0395, 0.04, 0.0895}, .eyeR = 0.0128, .dir = {0.55, 0.2, 1}, .lid = 8, .slant = 6,
      .ear = {.at = {0.066, 0.036, -0.002}, .way = {0.82, 0.5, -0.28}, .len = 0.024, .wide = 0.022, .face = {0.55, 0.1, 1}}, .nose = {0.021, 0.0205, 0.004},
    }},
    {"skunk", {
      .skull = {0.06, 0.045, 0.063}, .at = {0.037, 0.036}, .cheek = {.at = {0.036, 0.011, 0.036}, .r = {0.032, 0.031, 0.038}}, .brow = 0.6, .base = 0.074, .long_ = 0.07,
      .muzzle = {{-0.32, 0.024, 0.043, 0.03, 0.032}, {0.26, 0.018, 0.0295, 0.0235, 0.0245}, {0.7, 0.013, 0.021, 0.018, 0.0185}, {1, 0.0125, 0.0165, 0.0145, 0.015}},
      .jaw = {{-0.75, -0.006, 0.034, 0.018}, {0.25, -0.012, 0.021, 0.0125}, {0.82, -0.013, 0.013, 0.0095}}, .lips = {-0.06, -0.002, -0.0065},
      .eye = {0.032, 0.0415, 0.0845}, .eyeR = 0.0125, .dir = {0.62, 0.06, 1}, .lid = 8, .slant = 0,
      .ear = {.at = {0.048, 0.056, 0.002}, .way = {0.6, 0.78, -0.16}, .len = 0.032, .wide = 0.027, .face = {0.55, 0, 1}}, .nose = {0.018, 0.014, 0.003},
    }},
    {"bear", {
      .skull = {0.076, 0.055, 0.069}, .at = {0.042, 0.036}, .cheek = {.at = {0.05, 0.012, 0.034}, .r = {0.043, 0.04, 0.042}}, .brow = 1.2, .base = 0.084, .long_ = 0.07,
      .muzzle = {{-0.34, 0.024, 0.052, 0.034, 0.036}, {0.24, 0.0175, 0.038, 0.0275, 0.0285}, {0.7, 0.013, 0.0285, 0.0225, 0.0225}, {1, 0.0125, 0.0215, 0.0175, 0.0175}},
      .jaw = {{-0.75, -0.009, 0.042, 0.021}, {0.25, -0.0155, 0.028, 0.0145}, {0.82, -0.0165, 0.018, 0.0115}}, .lips = {-0.06, -0.004, -0.009},
      .eye = {0.037, 0.046, 0.0915}, .eyeR = 0.0118, .dir = {0.5, 0.04, 1}, .lid = 18, .slant = -10,
      .ear = {.at = {0.061, 0.066, 0}, .way = {0.55, 0.82, -0.14}, .len = 0.034, .wide = 0.032, .face = {0.45, 0, 1}}, .nose = {0.018, 0.0175, 0.003},
    }},
  };
  const Face* f = all.find(name);
  return f ? *f : all.at("badger");
}
const Build& made(const Traits& t) {
  static const Make make{
    .joints = [](const Traits& t) { QuadJoints q = FRAME(t.options["frame"]); q.tail = TAIL(t.options["tail"]); return q; },
    .face = [](const Traits& t) { return FACE(t.options["face"]); },
    .big = 1.26,
  };
  return build(t, make);
}
/** How long a tail's locks are, by the kind of tail (0: it has none). */
double locks(const Traits& t) {
  const Str& tail = t.options["tail"];
  const double thick = tail == "short" ? 0.85 : tail == "plume" ? 2.6 : tail == "brush" ? 1.1 : 0;
  return thick * (t.body["brush"] * (0.5 + 0.5 * t.body["fur"]));
}

// ---- the four a species is made of -----------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) { return bones(made(t)); }

void flesh(Kit& k) {
  const Build& m = made(k.traits);
  const double F = k.b("fur"), br = k.b("brush");
  const bool long_ = k.opt("frame") == "long";
  const Str kind = k.opt("tail");
  const auto tail = [&](double f) {
    if (kind == "short") return lerp(0.036, 0.024, f) * (0.6 + 0.4 * br);
    if (kind == "rudder") return lerp(0.056, 0.013, pow(f, 0.85)) * (0.7 + 0.3 * br);
    if (kind == "whip") return lerp(0.0165, 0.0115, f) + 0.007 * br * edge(f, 0.7, 0.12);
    if (kind == "plume") return 0.018 + 0.05 * br * pow(sin(PI * clamp(0.1 + 0.8 * f, 0, 1)), 0.7);
    return 0.016 + 0.034 * br * pow(sin(PI * clamp(0.12 + 0.8 * f, 0, 1)), 0.6);
  };
  BodyLook look;
  if (long_) {
    look.bands = {{"Hips", -0.082, 0.016, 0.055, 0.038}, {"Hips", -0.012, 0.058, 0.082, 0.07}, {"Loin", 0, 0.06, 0.09, 0.068}, {"Body", 0, 0.06, 0.082, 0.066}, {"Chest", -0.02, 0.064, 0.082, 0.067}, {"Chest", 0.07, 0.054, 0.07, 0.056}};
    look.neck = {{{0.052, 0.052, 0.054}, {0.049, 0.047, 0.05}, {0.047, 0.04, 0.044}}};
    look.leg = 0.72, look.muscle = 0.98;
  } else {
    look.bands = {{"Hips", -0.098, 0.024, 0.075, 0.062}, {"Hips", -0.02, 0.082, 0.115, 0.125}, {"Loin", 0, 0.09, 0.145, 0.142}, {"Body", 0.02, 0.086, 0.145, 0.138}, {"Chest", 0.03, 0.082, 0.128, 0.122}, {"Chest", 0.115, 0.052, 0.088, 0.086}};
    look.neck = {{{0.092, 0.066, 0.08}, {0.082, 0.058, 0.068}, {0.062, 0.048, 0.052}}};
    look.leg = 1.02, look.muscle = 1.05;
  }
  if (k.opt("face") == "otter") {
    constexpr double thick[] = {1.25, 1.42, 1.3};
    for (int i = 0; i < 3; i++) { V3& n = look.neck[i]; n = {n[0] * thick[i], n[1] * 1.12, n[2] * 1.3}; }
  }
  look.fat = 0.012 * F * (long_ ? 0.7 : 1);
  look.paw = k.b("paws");
  look.web = k.opt("feet") == "webbed";
  look.tail = [&](double f) { return tail(f) * (f > 0.99 ? 0.55 : 1); };
  look.cell = long_ ? 0.0098 : 0.0115;
  body(k, m, look);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Build& m = made(t);
  const Str& pat = t.pattern;
  const QuadJoints& q = m.q;
  const Face& F = m.F;
  const V3 o = m.h(0, 0, 0), &E = F.eye, &A = F.ear.at;
  const double hy = o[1], hz = o[2], hs = m.hs, X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &tan = c["tan"];
  const bool fore = p.part == "foreleg", hind = p.part == "hindleg", leg = fore || hind, paw = p.part == "paw", muz = p.part == "muzzle" || p.part == "jaw", face = p.part == "head" || p.part == "cheek" || muz, tail = p.part == "tail", neck = p.part == "neck", trunk = p.part == "trunk" || neck;
  const double n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.055, t.seed), ring = fringe(p, 9, t.seed), far = (Z - F.base) / m.long_, down = leg ? 1 - p.y / (fore ? q.fore.elbow[0] : q.hind.knee[0]) : 0;
  const auto line = [&](const List<V3>& l) { return p.from(mapped(l, [&](const V3& a) { return V3{a[0] * hs, hy + a[1] * hs, hz + a[2] * hs}; }), true) / hs; };
  const bool ear = p.on == "ear";
  const double s = p.on == "brush" ? min(1.0, p.s + showing(m, locks(t))) : p.s, pen = strokes(p, 0.036, 0.0095, 0.7, 3), tip = edge(p.y - (hy + hs * (A[1] + F.ear.len * t.body["ears"] * F.ear.way[1] * 0.45)), 0, 0.005);
  // how far below the shoulders and the back a place is: 1 on the belly and the legs
  const double under = trunk ? p.under(-20 + 26 * j, 7) : 0;
  p.set(coat);
  if (pat == "striped") {
    if (face) {
      // black from beside the nose through the eye and over the ear, white between and below, black under the chin
      const double v = (Z - E[2]) / (m.z(0.8) - E[2]), mid = v > 0 ? lerp(E[0] + 0.001, 0.0185, v) : lerp(E[0] + 0.001, A[0] - 0.007, min(1.0, -v * (m.z(0.8) - E[2]) / 0.085)), wide = v > 0 ? lerp(0.0135, 0.006, min(1.0, v)) : lerp(0.0135, 0.0165, min(1.0, -v * 2));
      const double bar = (1 - edge(abs(X - mid) + 0.002 * ring, wide, 0.0025)) * edge(Y, lerp(E[1] - 0.019, 0.008, clamp(v, 0, 1)), 0.003) * (1 - edge(v, 0.94, 0.05));
      p.set(light).mix(dark, max(bar, edge(-Y - 0.3 * X, 0.024, 0.004) * (p.part == "jaw" ? 1 - edge(far, 0.45, 0.1) : 1)));
      if (muz) p.mix(tan, 0.35 * edge(p.ny, 0.5, 0.2) * edge(far, 0.55, 0.1));
    } else if (neck && p.s > 0.4) {
      const double w = abs(p.round - 34), a = edge(p.s + 0.2 * j, 0.62, 0.08);
      p.mix(light, 0.45 * pen).mix(light, a * (p.round > 50 || (p.round < 14 && p.round > -28) ? 0.95 : 0)).mix(dark, a * (1 - edge(w, 17, 4)) + p.under(-34 + 16 * j, 6));
    } else if (tail) p.mix(light, 0.45 + 0.3 * pen);
    else p.mix(light, 0.5 * pen).mix(dark, 0.35 * edge(p.round + 30 * j, 55, 12) * (leg ? 0 : 1)).mix(tan, 0.3 * edge(n, 0.08, 0.05)).mix(dark, max(under, leg ? edge(down + 0.16 * ring, -0.55, 0.05) : 0, paw ? 1 : 0));
    if (ear) p.set(dark).mix(light, tip);
  } else if (pat == "mantle") {
    // the mantle: from the brow over the crown, the nape and the back to the root of the tail, whitest at its edge
    const double over = face ? edge(Y + 0.0025 * ring - 0.25 * min(0.05, X), E[1] + 0.013, 0.003) * (1 - edge(Z, E[2] + 0.012, 0.004)) : trunk ? edge(p.round + 14 * j, 17, 3) : tail ? edge(p.round + 20 * j, 25, 6) * (1 - edge(s, 0.42, 0.05)) : 0;
    const double rim = face ? 1 - edge(Y - 0.25 * min(0.05, X), E[1] + 0.024, 0.004) : 1 - edge(p.round + 14 * j, 31, 6);
    p.set(dark).mix(coat, 0.6 * pen).mix(tan, over).mix(light, over * max(rim, 0.55 * pen + 0.25));
    if (ear) p.set(dark);
  } else if (pat == "skunk") {
    // a white cap that parts behind the neck into two stripes along the back and runs into the tail; a thin line down the brow
    const double v = trunk ? clamp((q.neck[0][1] + 0.03 - p.z) / 0.2, 0, 1) : 0, mid = lerp(90, 47, v), wide = lerp(38, 15, v);
    const double white = face ? max((1 - edge(X, 0.0065, 0.002)) * edge(p.ny + p.nz, 0.4, 0.1) * edge(Z, 0.03, 0.01), edge(Y, 0.074, 0.004) * (1 - edge(Z, 0.05, 0.006))) : trunk ? 1 - edge(abs(p.round + 9 * j - mid), wide, 3) : 0;
    p.set(coat).mix(tan, 0.35 * pen * (face ? 0 : 1)).mix(light, white);
    if (tail) p.mix(light, max(edge(abs(p.round) + 24 * j, 52, 8) * 0.9, 0.8 * edge(noise(p.x, p.y, p.z, 0.03, t.seed + 4), 0.6, 0.04), edge(s + 0.05 * ring, 0.8, 0.03)));
    if (ear) p.set(coat);
  } else if (pat == "otter") {
    p.mix(dark, 0.5 * edge(p.round + 20 * j, 50, 14) * (leg || face ? 0 : 1)).mix(dark, leg ? 0.5 * edge(down, 0.2, 0.2) : paw ? 0.7 : 0).mix(tan, 0.35 * pen * (face ? 0 : 1)).mix(light, trunk ? 0.85 * p.under(neck ? -8 + 16 * j : -40 + 20 * j, 8) : 0);
    if (tail) p.mix(light, 0.35 * p.under(-40, 14));
    if (face) p.mix(dark, 0.35 * edge(Y, E[1] + 0.012, 0.012)).mix(light, 0.9 * max(1 - edge(Y + 0.28 * X - 0.05 * clamp(Z - 0.05, 0, 1), 0.012 + 0.0025 * ring, 0.004), muz ? 1 - edge(Y - 0.06 * far, 0.012, 0.004) : 0));
  } else if (pat == "polecat") {
    // pale underwool shows through dark guard hairs, a mask over the eyes in a white face
    if (face) {
      const double mask = 1 - edge(line({{0.008, E[1] - 0.004, E[2] + 0.02}, {E[0], E[1] - 0.001, E[2]}, {E[0] + 0.02, E[1] - 0.006, E[2] - 0.03}}) + 0.003 * ring, 0.0165, 0.003);
      p.set(light).mix(dark, 0.6 * edge(Y, 0.068, 0.006)).mix(dark, 0.92 * mask);
    } else p.mix(dark, 0.4 * pen + 0.5 * edge(p.round + 26 * j, 50, 10) * (leg ? 0 : 1)).mix(tan, 0.5 * under).mix(dark, max(leg ? edge(down + 0.16 * ring, -0.1, 0.05) : 0, paw ? 1 : 0, tail ? edge(s + 0.08 * ring, 0.3, 0.05) : 0, neck ? 0.7 * p.under(-24 + 20 * j, 8) : 0));
    if (ear) p.set(dark).mix(light, tip);
  } else if (pat == "stoat" || pat == "ermine") {
    const bool white = pat == "ermine";
    p.mix(tan, (white ? 0.4 : 0.35) * pen * (face ? 0.5 : 1));
    if (!white) p.mix(light, max(trunk ? p.under(-10 + 14 * j, 3) : 0, face ? 1 - edge(Y + 0.12 * X, 0.004 + 0.0025 * ring, 0.0025) : 0, fore ? edge(-p.nx * sign(p.x), 0.3, 0.1) : 0, paw && p.z > 0 ? 1 : 0));
    if (tail) p.mix(dark, edge(s + 0.07 * ring, 0.62, 0.03));
  } else if (pat == "bib") {
    p.mix(dark, 0.3 * edge(p.round + 26 * j, 55, 10) * (leg ? 0 : 1)).mix(tan, 0.45 * pen * (face ? 0.4 : 1)).mix(dark, max(leg ? 0.9 * edge(down + 0.16 * ring, -0.15, 0.06) : 0, paw ? 1 : 0, tail ? 0.8 * edge(s, 0.35, 0.2) : 0));
    // the bib, from the chin to between the forelegs
    p.mix(light, trunk ? p.under(-6 + 18 * j, 4) * edge(p.z, q.chest[1] - 0.02 + 0.03 * j, 0.012) * (1 - edge(abs(p.x), 0.05, 0.008) * (p.z < q.neck[0][1] ? 1 : 0)) : face ? 1 - edge(Y + 0.15 * X, -0.012 + 0.0025 * ring, 0.003) : 0);
    if (muz) p.mix(dark, 0.4 * edge(far, 0.3, 0.2) * edge(Y, 0.006, 0.004));
    if (ear) p.set(coat).mix(light, tip);
  } else if (pat == "glutton") {
    // the pale band from behind the shoulder over the flank and the rump to the tail
    const double low = trunk ? p.y - lerp(q.chest[0] + 0.035, q.hips[0] + 0.045, clamp((q.chest[1] - p.z) / (q.chest[1] - q.hips[1]), 0, 1)) : 1, pale = trunk ? (1 - edge(abs(low + 0.03 * j), 0.026, 0.006)) * (1 - edge(p.z, q.chest[1] + 0.03 * j, 0.015)) : 0;
    p.mix(dark, 0.45 * edge(p.round + 26 * j, 45, 12) * (leg ? 0 : 1)).mix(tan, 0.35 * pen).mix(light, 0.9 * pale).mix(dark, max(under * 0.7, leg ? edge(down + 0.16 * ring, -0.4, 0.06) : 0, paw ? 1 : 0));
    if (tail) p.mix(light, 0.75 * (1 - edge(s + 0.05 * ring, 0.3, 0.05))).mix(dark, 0.7 * edge(s + 0.05 * ring, 0.55, 0.06));
    if (face) p.mix(light, 0.75 * edge(Y, E[1] + 0.016 + 0.0025 * ring, 0.004) * (1 - edge(Y, 0.088, 0.005))).mix(dark, max(muz ? 0.85 : 0, 1 - edge(line({{E[0] - 0.02, E[1] - 0.01, E[2] + 0.012}, {E[0] + 0.012, E[1] - 0.004, E[2] - 0.01}}), 0.019, 0.004)));
    if (neck) p.mix(light, 0.7 * p.under(-40 + 20 * j, 6) * edge(p.s, 0.2, 0.1));
    if (ear) p.set(dark).mix(light, 0.8 * tip);
  } else p.mix(tan, 0.35 * pen).mix(light, 0.4 * under);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (paw && p.ny < -0.5) p.set(c["paws"]);
  if (face && p.on.empty()) {
    if (p.cut.empty()) p.mix(c["nose"], 0.9 * (1 - edge(lipLine(p, m), 0.0026, 0.0016)));
    if (muz && far > 0.25 && far < 0.85 && abs(Y - 0.004) < 0.013 && cells(p.x, p.y, p.z, 0.0105 * hs, 3, 0.35).d < 0.16) p.tone(0.55);
  }
  combed(p, m);
}

void parts(Kit& k) {
  const Build& m = made(k.traits);
  const bool long_ = k.opt("frame") == "long";
  const Str face = k.opt("face");
  const double u = (long_ ? 0.72 : 1.02) * k.b("paws");
  faceParts(k, m, {.pupil = 0.66, .fang = face == "badger" ? 0.9 : 1, .whiskers = face == "otter" ? 1.25 : face == "weasel" ? 0.85 : 0.9, .glint = 0.34});
  claws(k, u, (long_ ? 0.013 : 0.026) * k.b("claws"), {.fore = face == "badger" ? 1.7 : 1.25, .web = k.opt("feet") == "webbed", .thick = long_ ? 0.0034 : 0.0048});
  fur(k, m, {.fur = k.b("fur"), .tail = locks(k.traits), .tailRise = k.opt("tail") == "plume" ? 0.3 : 0.18, .cheeks = long_ ? 0 : face == "badger" ? 0.8 : 1, .back = 0.85});
  remember(k);
}

// ---- its own ways ------------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** 1 for the long-bodied ones: their backs do half of the running. */
double lithe(const A& a) { return a.options["frame"] == "long" ? 1 : 0; }
/** One of the plan's running clips, with the back of a long one looping up and down. */
AnimalClip looping(const Str& name, double arch, double at) {
  const AnimalClip& plan = QUADRUPED()[name];
  return plan.with({.fn = [first = plan.fn, arch, at](APose& p, double t, double u, const A& a) {
    first(p, t, u, a);
    p.spine({.arch = arch * lithe(a) * cos(PI * 2 * (u - at))});
    p.tail({.at = u, .turns = 0.45, .dip = -3 * lithe(a)});
  }});
}
/** How far a tail has to come up over the back: one that stands up already, half as far. */
double plume(const A& a) { return a.options["tail"] == "plume" ? 0.5 : 1; }
/** Afloat on its back, the water at its flanks. */
void afloat(APose& p, double u, const A& a) {
  carried(p, a);
  p.through = true;
  p.draft = p.skel.at[0].y / a.L;
  p.roll += 180 + 5 * wave(u);
  p.y += -0.12 + 0.05 * wave(u * 2);
  p.up += 5 + 2 * wave(u + 0.3);
  p.neck({.up = -26}).head({.up = -16});
  p.leg("H", {.splay = 10, .free = 1, .joints = {34, -26, 18, 30}});
  p.tail({.up = 6 + 5 * wave(u + 0.2), .wave = 6, .at = u});
}
/** Both forepaws at a place before the belly, in leg lengths from between the shoulders along its own trunk: out, under it as it stands, ahead. */
void onBelly(APose& p, const A& a, const V3& at, double curl) {
  const Now now(p, a);
  const V3 s = p.skel.j("LeftUpperArm");
  for (const auto& [id, g] : {std::pair("FL", 1), std::pair("FR", -1)}) reach(p, a, id, now.at("Chest", {at[0] * g * a.L, s[1] - at[1] * a.L, s[2] + at[2] * a.L}), 1, {.curl = curl});
}

OwnClips clips() {
  OwnClips all = standing("Periscope", 8);
  all.take(CURLED());
  all.take({
    {"Jump", JUMP()},
    {"Scared", SCARED()},
    {"Run", looping("Run", 24, 0.93)},
    {"Canter", looping("Canter", 18, 0.02)},
    {"Dig", DIG()},
    {"Call", clip("Growl and yap", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a growl that climbs into two yaps
      const double g = hold(t, 0.05, 0.25, 0.7, 0.85), y = hold(t, 0.8, 0.87, 0.92, 1.02) + hold(t, 1.1, 1.17, 1.22, 1.36);
      p.y -= 0.05 * g - 0.03 * y;
      p.up += 5 * y - 2 * g;
      p.neck({.up = 12 * y - 6 * g}).head({.up = 12 * y + 1.5 * g * wave(t * 9), .left = 5 * g * wave(t * 1.4)});
      p.jaw(8 * g + 2 * g * wave(t * 9) + 25 * y);
      p.spine({.arch = 7 * g - 5 * y});
      p.ears({.back = 24 * g + 10 * y});
      p.tail({.up = 10 * g + 16 * y});
      p.blink(0.3 * g + 0.4 * y);
    }, {.marks = {{"call", 0.85}}})},
    {"StampFeet", clip("Stamp its feet", "tricks", 1.6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the last warning but one: both forefeet drum, the tail goes up
      const double left = max(0.0, wave(t * 2.5)), right = max(0.0, wave(t * 2.5 + 0.5));
      p.up -= 3 - 2 * wave(t * 5);
      p.y += 0.03 * wave(t * 5 + 0.2) - 0.03;
      p.leg("FL", {.up = 0.24 * left, .flat = 1 - 0.4 * left, .flex = 30 * left}).leg("FR", {.up = 0.24 * right, .flat = 1 - 0.4 * right, .flex = 30 * right});
      p.roll += 1.6 * wave(t * 2.5);
      p.spine({.arch = 14});
      p.hips(-6);
      p.neck({.up = -12}).head({.up = -4, .left = 4 * wave(u)});
      p.tail({.up = 34, .curl = 26, .wave = 5, .at = t * 2.5});
      p.ears({.back = 26});
      p.jaw(5);
      p.blink(0.25);
    })},
    {"RaiseTail", clip("Raise its tail", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // every hair of it, and a look over the shoulder to see whether that has been understood
      const double k = keys(t, {{0, 0}, {0.5, 1.1}, {0.7, 0.97}, {0.85, 1}, {1.8, 1}, {2.3, 0}}), l = hold(t, 0.6, 0.9, 1.6, 2);
      p.up -= 7 * k;
      p.hips(-10 * k);
      p.leg("H", {.tip = 22 * k});
      p.y += 0.04 * k;
      p.tail({.up = 48 * k * plume(a), .curl = 34 * k, .wave = 5 * k, .at = t * 2});
      p.scales.set(p.skel.roles.tail[0], {1 + 0.2 * k, 1 + 0.2 * k, 1 + 0.2 * k});
      p.spine({.left = 14 * l});
      p.neck({.left = 38 * l}).head({.up = 4 * l, .left = 34 * l});
      p.ears({.back = 18 * k});
      p.blink(blinks(t, 1.25));
    })},
    {"Spray", clip("Spray", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // bent into a horseshoe, so that both ends face the enemy
      const double k = hold(t, 0.05, 0.4, 1.4, 1.95), s = hold(t, 0.72, 0.8, 1.15, 1.3);
      p.spine({.arch = 6 * k, .left = 52 * k});
      p.up -= 8 * k;
      p.hips(-12 * k - 5 * s + 1.4 * s * wave(t * 11));
      p.neck({.up = -8 * k, .left = 36 * k}).head({.left = 30 * k});
      p.shift("H", {.out = 0.05 * k, .ahead = 0.06 * k});
      p.leg("H", {.tip = 18 * k + 14 * s});
      p.tail({.up = 58 * k * plume(a), .curl = 40 * k + 18 * s, .wave = 3 * s, .at = t * 6});
      p.scales.set("Tail1", {1 + 0.22 * k, 1 + 0.22 * k, 1 + 0.22 * k});
      p.jaw(7 * s);
      p.ears({.back = 30 * k});
      p.blink(0.35 * k + 0.6 * s);
    }, {.marks = {{"spray", 0.78}}})},
    {"HandStand", clip("Stand on its hands", "tricks", 2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // hind legs in the air, tail over all: the last warning
      const V3 sh = p.skel.j("LeftUpperArm"), el = p.skel.j("LeftForearm"), wr = p.skel.j("LeftHand");
      const double w = wave(u), arm = hypot(sh[1] - el[1], sh[2] - el[2]) + hypot(el[1] - wr[1], el[2] - wr[2]) + wr[1];
      p.up -= 62 + 4 * w;
      p.spine({.arch = -14, .left = 5 * w});
      p.neck({.up = 30}).head({.up = 26, .left = 9 * wave(u + 0.2)});
      const Vec3 now = Now(p, a).at("LeftUpperArm");
      const double st = max(0.0, wave(t * 2)), st2 = max(0.0, -wave(t * 2));
      p.y += (0.95 * arm - now.y) / a.L;
      p.z += (p.skel.j("LeftPaw")[2] - 0.02 - now.z) / a.L + 0.04 * w;
      p.x += 0.05 * wave(u * 2);
      p.leg("FL", {.up = 0.13 * st, .flex = 16 * st}).leg("FR", {.up = 0.13 * st2, .flex = 16 * st2});
      p.leg("H", {.splay = 24, .free = 1, .joints = {-14 + 10 * w, -8 - 8 * w, 26, 20}});
      p.tail({.up = 10, .curl = 40, .wave = 5, .at = u * 2});
      p.ears({.back = 16});
      p.blink(blinks(t, 1.1));
    })},
    {"WarDance", clip("War dance", "tricks", 1.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // four hops a round, stiff-legged and sideways, the back a hoop, the mouth open: nobody has ever been this dangerous
      const double h = abs(sin(PI * u * 4)), sd = wave(u), v = wave(u * 2);
      p.x += 0.75 * wave(u + 0.25);
      p.y += 0.52 * h - 0.05;
      p.left += 34 * sd;
      p.up += 13 * wave(u * 2 + 0.1);
      p.roll += -9 * wave(u + 0.25) * h;
      p.leg("*", {.up = 0.52 * h, .flat = 1 - 0.8 * h, .curl = 22 * h});
      p.shift("F", {.ahead = -0.16}).shift("H", {.ahead = 0.22});
      const Now now(p, a);
      for (const LegDef& l : p.skel.legs) {
        const Str root = Str(l.side > 0 ? "Left" : "Right") + (l.id[0] == 'F' ? "UpperArm" : "Thigh");
        const V3 r = p.skel.j(root);
        const Vec3 n = now.at(root);
        p.shift(l.id, {.out = ((n.x - r[0]) * l.side) / a.L, .ahead = (n.z - r[2]) / a.L});
      }
      p.spine({.arch = 58 + 18 * h, .left = 16 * v});
      p.hips(16);
      p.neck({.up = 14, .left = -12 * v}).head({.up = 12, .left = -8 * v, .tilt = 14 * v});
      p.jaw(17 + 6 * h);
      p.ears({.back = 14});
      p.tail({.up = 22, .wave = 16, .at = u * 4});
      p.blink(blinks(t, 0.9));
    })},
    {"Slide", clip("Slide on its belly", "tricks", 1.2, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // arms along its sides and the world in its face
      p.lie = 1;
      p.sink = 0;
      p.up += 2 * wave(u * 2);
      p.spine({.arch = -5 + 3 * wave(u * 2 + 0.2), .left = 7 * wave(u)});
      p.neck({.up = 16, .left = -7 * wave(u)}).head({.up = -4, .left = -5 * wave(u)});
      p.leg("F", {.splay = 22, .free = 1, .joints = {-66, -14, 12, -46}}).leg("H", {.splay = 12, .free = 1, .joints = {-64, 10, -40, -26}});
      p.tail({.up = 12, .wave = 6, .at = u});
      p.ears({.back = 24});
      p.jaw(8 + 2 * wave(u * 2));
      p.blink(0.3);
    }, {.speed = 7})},
    // (a long one's elbows go down with its chest: it is held up a little until it has folded them)
    {"LieDown", QUADRUPED()["LieDown"].with({.fn = [](APose& p, double t, double u, const A& a) {
      QUADRUPED()["LieDown"].fn(p, t, u, a);
      if (lithe(a)) p.sink -= 0.08 * hold(t, 0.8, 1.15, 1.45, 1.8);
    }})},
    {"Swim", QUADRUPED()["Swim"].with({.length = 1.1, .fn = [](APose& p, double t, double u, const A& a) {
      if (!lithe(a)) return QUADRUPED()["Swim"].fn(p, t, u, a);
      // it swims with all of its length: a wave from the shoulders to the end of the tail, the feet trailing
      carried(p, a);
      p.through = true;
      p.draft = waterline(p.skel, a.L);
      p.y += 0.06 * wave(u);
      p.up += 3 + 5 * wave(u + 0.25);
      p.spine({.arch = 16 * wave(u + 0.1), .left = 3 * wave(u)});
      p.neck({.up = 8}).level(0.8);
      p.leg("F", {.splay = 14, .free = 1, .joints = {-52 + 8 * wave(u), -20, 16, -60}});
      for (const auto& [id, at] : {std::pair("HL", 0.0), std::pair("HR", 0.12)}) p.leg(id, {.splay = 14, .free = 1, .joints = {-34 + 26 * wave(u + 0.3 + at), -8 - 14 * wave(u + 0.2 + at), -20, -34 + 26 * wave(u + 0.1 + at)}});
      p.tail({.up = 4, .at = u + 0.35, .turns = 0.8, .dip = 11});
      p.ears({.back = 22});
    }, .speed = 2.1})},
    {"FloatOnBack", clip("Float on its back", "water", 5, true, [](APose& p, double t, double u, const A& a) {
      afloat(p, u, a);
      p.neck({.left = 12 * wave(u)}).head({.left = 10 * wave(u + 0.05), .tilt = 5 * wave(u * 2)});
      onBelly(p, a, {0.1, 0.44 + 0.02 * wave(u * 2), -0.34}, 100);
      p.blink(max(blinks(t, 0.8, 4.4), hold(t, 2, 2.4, 3.2, 3.5)));
    })},
    {"CrackShell", clip("Crack a shell on its belly", "water", 2.4, true, [](APose& p, double t, double u, const A& a) {
      afloat(p, u, a);
      // up, and down on the stone on its chest, three times; then it looks what there is to eat
      double hit = 0, shut = 0;
      for (double at : {0.25, 0.7, 1.15}) hit = hit + hold(t, at - 0.18, at - 0.04, at - 0.02, at + 0.05), shut = max(shut, hold(t, at - 0.12, at - 0.03, at + 0.02, at + 0.12));
      const double eat = hold(t, 1.4, 1.6, 2, 2.3);
      p.neck({.up = -8 * eat - 3 * hit}).head({.up = -12 * eat});
      onBelly(p, a, {0.08, 0.44 + 0.46 * hit + 0.14 * eat, -0.3 + 0.12 * hit + 0.62 * eat}, lerp(96, 40, max(hit, eat)));
      p.jaw(eat * (8 + 7 * wave(t * 5)));
      p.blink(shut * 0.8);
    }, {.marks = {{"crack", 0.25}}})},
  });
  return all;
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A profile that many times as big. */
List<V2> sized(const List<V2>& prof, double by) { return mapped(prof, [&](const V2& e) { return V2{e[0] * by, e[1] * by}; }); }
Mat4 moved(const Mat4& m, double x, double y, double z) { return m.clone().multiply(Mat4().makeTranslation(x, y, z)); }

void miner(Kit& k) {
  const HatPlace c = crown(k);
  const double r = c.r;
  const Mat4 m = c.at(0, 0.02, 0.02);
  turned(k, "shell", m, sized({{1.02, -0.24}, {1.22, -0.27}, {1.25, -0.23}, {1.0, -0.17}, {0.95, 0.05}, {0.84, 0.32}, {0.6, 0.53}, {0.28, 0.64}, {0.001, 0.66}}, r), c.skin, 30, [](Vec3& p, double, int i) { p.z *= 1.06; if (i < 4 && p.z > 0) p.z *= 1.12; });
  // a ridge over the crown and a rib on either side of it
  for (double x : {-0.42, 0.0, 0.42}) k.cord("shell", mapped(List<double>{-0.92, -0.62, 0, 0.62, 0.92}, [&](double q) { return Vec3(Vec3(x * r * (1 - 0.25 * q * q), r * (0.67 * sqrt(max(0.02, 1 - (q * q + x * x) * 0.92))), q * r * 0.98).applyMatrix4(m)); }), Girth(r * 0.05, r * (x ? 0.04 : 0.075)), c.skin, {.cols = 6});
  hoop(k, "band", moved(m, 0, -r * 0.12, 0), r * 1.0, r * 0.05, c.skin, 1.07);
  // the lamp on its bracket
  const Mat4 l = moved(m, 0, r * 0.2, r * 0.94).multiply(Mat4().makeRotationX(PI / 2 - 0.12));
  turned(k, "metal", l, sized({{0.24, -0.16}, {0.3, -0.02}, {0.33, 0.16}, {0.39, 0.2}, {0.39, 0.26}, {0.32, 0.27}}, r), c.skin, 18);
  turned(k, "lens", l, sized({{0.33, 0.24}, {0.2, 0.29}, {0.001, 0.31}}, r), c.skin, 16);
  const auto on = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  k.cord("band", {on(0, r * 0.45, r * 0.72), on(0, r * 0.7, 0), on(0, r * 0.3, -r * 0.95)}, r * 0.035, c.skin, {.cols = 5});
  const Build& M = made(k.traits);
  const Face::Cheek& ck = M.F.cheek;
  const auto side = [&](int g) { return on(g * r * 0.9, r * 0.12, -r * 0.12); };
  const auto jaw = [&](int g) { return M.h(g * (ck.at[0] + ck.r[0]) * 0.98, ck.at[1] - 0.004, ck.at[2]); };
  lash(k, "band", {side(1), jaw(1), M.h(0, M.F.at[0] - M.F.skull[1] - 0.02, M.F.at[1] + 0.012), jaw(-1), side(-1)}, {.wide = r * 0.13, .thick = r * 0.03, .skin = c.skin, .n = 24});
}

void goggles(Kit& k) {
  const Build& b = made(k.traits);
  const Face& F = b.F;
  const double R = F.eyeR * b.hs * k.b("eyes") * 1.75;
  const Skin s = k.on("Head");
  List<Vec3> out, inn;
  k.sides([&](int g, const Str& side) {
    const Vec3 e = v3(k.j(side + "Eye")), d = Vec3(F.dir[0] * g, F.dir[1], F.dir[2]).normalize();
    const Mat4 m = frameAt(e.clone().addScaledVector(d, -R * 0.22), d, UP);
    turned(k, "pad", m, sized({{1.05, -0.5}, {1.42, -0.1}, {1.34, 0.5}, {1.16, 0.72}}, R), s, 20);
    turned(k, "rim", m, sized({{1.1, 0.62}, {1.32, 0.66}, {1.34, 0.82}, {1.2, 0.96}, {1.04, 0.92}, {1.02, 0.7}}, R), s, 20);
    turned(k, "lens", m, sized({{1.06, 0.8}, {0.6, 0.98}, {0.001, 1.06}}, R), s, 18);
    const Vec3 x = Vec3().crossVectors(UP, d).normalize();
    out.push_back(e.clone().addScaledVector(x, g * R * 1.3).addScaledVector(d, R * 0.1));
    inn.push_back(e.clone().addScaledVector(x, -g * R * 1.2).addScaledVector(d, R * 0.72));
  });
  const auto bridge = k.flesh.hit({0, inn[0].y, inn[0].z - 0.05}, {0, 0.75, 0.66}, 0.4);
  const Vec3 mid = bridge ? *bridge : inn[0];
  const auto beside = [&](const Vec3& p) { return Vec3(mid.clone().setX(p.x * 0.5).addScaledVector(UP, R * 0.05)); };
  k.cord("rim", {inn[0], beside(inn[0]), mid.clone().add(Vec3(0, R * 0.14, R * 0.12)), beside(inn[1]), inn[1]}, R * 0.12, s);
  const V3& e = F.ear.at;
  const auto temple = [&](int g) { return b.h(g * (F.skull[0] + 0.004), e[1] - 0.026, F.at[1] + 0.004); };
  const auto behind = [&](int g) { return b.h(g * F.skull[0] * 0.86, e[1] - 0.022, F.at[1] - 0.034); };
  lash(k, "strap", {out[0], temple(1), behind(1), b.h(0, F.at[0] + 0.012, F.at[1] - F.skull[2]), behind(-1), temple(-1), out[1]}, {.wide = R * 0.62, .thick = R * 0.12, .skin = s, .n = 30});
}

void fish(Kit& k) {
  const Build& b = made(k.traits);
  const double hs = b.hs, y = lerp(b.F.lips[1], b.F.lips[2], 0.72), len = 0.105 * hs;
  const Vec3 c = v3(b.h(0, y - 0.004, b.z(0.66)));
  const Skin s = k.on("Jaw");
  const auto thick = [](double f) { return pow(sin(PI * pow(clamp(f, 0, 1), 0.72)), 0.8); };
  const auto at = [&](double f, double dy = 0) { return Vec3(lerp(len, -len, f), c.y - 0.62 * len * pow(abs(f - 0.48) * 2, 1.8) * 0.5 + dy, c.z + 0.012 * hs * abs(f - 0.5)); };
  // it hangs down on both sides of the jaws: a head to the left, a tail to the right
  sweep(k.sink("scale"), filled(13, [&](int i) { return at(i / 12.0 * 0.86); }), [&](double f) { const double t = thick(f * 0.93 + 0.06); return Girth(0.0225 * hs * (0.22 + 0.78 * t), 0.0125 * hs * (0.25 + 0.75 * t)); }, s, {.cols = 12, .caps = true, .up = UP});
  sweep(k.sink("belly"), filled(13, [&](int i) { return at(0.03 + i / 12.0 * 0.7, -0.0055 * hs); }), [&](double f) { return Girth(0.0178 * hs * thick(f), 0.0128 * hs * thick(f)); }, s, {.cols = 10, .caps = true, .up = UP});
  for (int e : {1, -1}) k.lock(at(0.84), {-1, e * 0.75 - 0.35, 0}, {.len = 0.042 * hs, .wide = 0.013 * hs, .thick = 0.22, .flat = {0, 1, 0}, .skin = s, .sink = "fin", .belly = 0.6});
  // (its back fin beyond the snout, not in it)
  k.lock(at(0.72, 0.012 * hs), {-0.8, 0.5, 0}, {.len = 0.026 * hs, .wide = 0.009 * hs, .thick = 0.2, .flat = {0, 1, 0}, .skin = s, .sink = "fin", .belly = 0.35});
  k.lock(at(0.3, 0.017 * hs), {-0.5, 0.75, 0}, {.len = 0.024 * hs, .wide = 0.01 * hs, .thick = 0.2, .flat = {0, 1, 0}, .skin = s, .sink = "fin", .belly = 0.35});
  k.lock(at(0.26, -0.004 * hs).add(Vec3(0, 0, 0.012 * hs)), {-0.8, -0.35, 0.4}, {.len = 0.026 * hs, .wide = 0.008 * hs, .thick = 0.25, .flat = {0, 1, 0}, .skin = s, .sink = "fin"});
  const Vec3 eye = at(0.1, 0.003 * hs).add(Vec3(0, 0, 0.0098 * hs));
  k.bead("eye", eye, {0.0056 * hs, 0.0056 * hs, 0.003 * hs}, s, {.rows = 6, .cols = 10});
  k.bead("dark", eye.clone().add(Vec3(0, 0, 0.0022 * hs)), {0.003 * hs, 0.003 * hs, 0.0016 * hs}, s, {.rows = 5, .cols = 8});
  k.cord("fin", mapped(List<double>{0.2, 0.215, 0.2}, [&](double f, int i) { return Vec3(at(f, (0.013 - 0.0125 * i) * hs).add(Vec3(0, 0, 0.0108 * hs))); }), 0.0014 * hs, s, {.cols = 4});
}

void shellOnString(Kit& k) {
  const Anchor& a = k.need("neck");
  const auto out = k.strap("cord", a.at, a.ahead, {.wide = a.r * 0.12, .thick = a.r * 0.07, .round = true, .skin = k.skinAt});
  const int middle = int(round(out.size() / 2.0));
  const RingPoint& low = out[middle];
  const Skin s = k.skinAt(low.p);
  const double R = min(a.r * 0.56, (low.p.y - 0.025) / 1.75);
  const Vec3 face = Vec3(0, 0.12, 1).addScaledVector(low.n, 0.2).normalize();
  const Mat4 m = frameAt(low.p.clone().add(Vec3(0, -R * 0.6, R * 0.3)), face, {0, -1, 0});
  // a fan with a scalloped edge, and its ribs from the hinge out
  plate(k, "shell", m, [&](double q) { const double v = sin(q); return R * (v > -0.35 ? 1 : lerp(1, 0.4, (-0.35 - v) / 0.65)) * (1 + (v > -0.3 ? 0.035 * cos(q * 14) : 0)); }, R * 0.06, s, {.dome = R * 0.3, .cols = 42});
  for (int i = -3; i <= 3; i++) {
    const double q = PI / 2 + i * 0.42;
    const auto d = [&](double f, double y) { return Vec3(Vec3(cos(q) * R * f, y * R, -R * 0.5 + (sin(q) * R + R * 0.5) * f).applyMatrix4(m)); };
    k.cord("rib", {d(0.12, 0.27), d(0.5, 0.32), d(0.82, 0.2), d(0.97, 0.08)}, R * 0.036, s, {.cols = 5});
  }
  for (int e : {-1, 0, 1}) k.bead("shell", Vec3(Vec3(e * R * 0.2, R * 0.05, -R * 0.6).applyMatrix4(m)), {R * 0.14, R * 0.12, R * 0.12}, s, {.rows = 6, .cols = 8});
  for (int d : {-3, -2, 2, 3}) { const Vec3& q = out[middle + d].p; k.bead(abs(d) == 2 ? "bead" : "rib", q, a.r * (abs(d) == 2 ? 0.105 : 0.075), k.skinAt(q), {.rows = 6, .cols = 10}); }
}

void waistcoat(Kit& k) {
  const double g = k.need("girth").r, t = g * 0.05;
  const V3 n1 = k.j("Neck1");
  constexpr int rows = 20;
  const Shell s = shell(k, listOf<V3>(backLine(k, 0.26, 0.98, 6), V3{0, n1[1] - 0.012, n1[2] - 0.012}), {.thick = t, .rows = rows, .most = 0.04});
  const int C = int(s.grid[0].size()), left = int(round(0.14 * C)), right = int(round(0.86 * C));
  // wool before and at the sides, silk over the back
  band(k, "silk", s, {0, rows}, {.cols = {{right, left + C}}});
  band(k, "cloth", s, {0, rows}, {.cols = {{left, right}}});
  hem(k, "trim", s, t * 0.9, "rows");
  // a collar of silk, turned over at the neck
  band(k, "silk", s, {rows - 3, rows}, {.lift = t * 0.55});
  k.cord("trim", filled(37, [&](int i) { const OnShell e = on(s, (rows - 3.0) / rows, i / 36.0); return Vec3(e.p.clone().addScaledVector(e.n, t * 0.45)); }), t * 0.4, k.trunkAt, {.cols = 5});
  const auto along = [&](double g) { return mapped(List<double>{0, 0.25, 0.5, 0.75, 1}, [&](double r) { const OnShell e = on(s, r, g); return Vec3(e.p.clone().addScaledVector(e.n, t * 0.1)); }); };
  for (double f : {0.14, 0.86}) k.cord("trim", along(f), t * 0.35, k.trunkAt, {.cols = 5});
  // the edge under the belly with its buttons
  k.cord("trim", along(0.52), t * 0.4, k.trunkAt, {.cols = 5});
  for (int i = 0; i < 5; i++) { const OnShell e = on(s, 0.12 + 0.19 * i, 0.485); k.bead("gold", e.p.clone().addScaledVector(e.n, t * 0.4), g * 0.055, e.skin, {.rows = 6, .cols = 10}); }
  // a pocket on each flank; out of the left one hangs the chain
  const auto pocket = [&](double f) {
    const int up = f < 0.5 ? -1 : 1;
    const double a = f + up * 0.05, b = f - up * 0.06;
    seam(k, "trim", s, {{0.34, a}, {0.34, b}, {0.6, b}, {0.6, a}}, t * 0.3);
    seam(k, "trim", s, {{0.33, a}, {0.61, a}}, t * 0.6, 0.3);
    const OnShell e = on(s, 0.47, a);
    return Vec3(e.p.clone().addScaledVector(e.n, t * 0.9));
  };
  const Vec3 top = pocket(0.27);
  pocket(0.73);
  const OnShell knob = on(s, 0.88, 0.33), watch = on(s, 0.47, 0.25);
  const Vec3 end = knob.p.clone().addScaledVector(knob.n, t);
  chain(k, "gold", top, end, g * 0.16, g * 0.042, k.trunkAt);
  k.bead("gold", end, g * 0.06, knob.skin, {.rows = 6, .cols = 10});
  const Mat4 wm = frameAt(watch.p.clone().addScaledVector(watch.n, t * 0.9), watch.n, UP);
  turned(k, "gold", wm, sized({{0.001, -0.03}, {0.13, -0.03}, {0.155, 0.0}, {0.13, 0.035}, {0.001, 0.045}}, g), watch.skin, 18);
  hoop(k, "gold", moved(wm, 0, 0, g * 0.18), g * 0.035, g * 0.012, watch.skin);
}

void raincoat(Kit& k) {
  const double g = k.need("girth").r, t = g * 0.055;
  const V3 n1 = k.j("Neck1");
  constexpr int rows = 22;
  const Shell s = shell(k, listOf<V3>(backLine(k, 0.02, 0.98, 7), V3{0, n1[1], n1[2]}), {
    .thick = t,
    .arc = [](double f) { const double a = lerp(112, 168, smoothstep(0.55, 0.92, f)); return V2{-a, a}; },
    .rows = rows,
    .most = 0.06,
    .flare = [=](double f, double d) { return g * 0.13 * smoothstep(60, 115, abs(d)) * (1 - 0.7 * f); },
  });
  band(k, "shell", s, {0, rows}, {.lining = "lining"});
  hem(k, "shell", s, t * 0.85);
  // its hood lies on the nape
  const OnShell nape = on(s, 0.93, 0.5);
  const Mat4 hm = frameAt(nape.p.clone().add(Vec3(0, g * 0.07, -g * 0.12)), {0, 1, -0.15});
  pad(k, "shell", hm, {g * 0.72, g * 0.2, g * 0.42}, nape.skin, 0.2, [](Vec3& p) { p.y -= 0.75 * p.x * p.x; });
  k.cord("lining", mapped(List<double>{-1, -0.55, 0, 0.55, 1}, [&](double x) { return Vec3(Vec3(x * g * 0.66, g * (0.14 - 0.33 * x * x), g * (0.34 - 0.1 * x * x)).applyMatrix4(hm)); }), g * 0.055, nape.skin);
  // the belt lies over it and is buckled at the flank
  constexpr int r = rows / 2;
  const List<Vec3> way = mapped(s.grid[r], [&](const Vec3& p, int j) { return Vec3(p.clone().addScaledVector(s.nor[r][j], t * 0.5)); });
  const int last = int(way.size()) - 1;
  sweep(k.sink("belt"), way, Girth(t * 0.55, g * 0.095), [&](const Vec3&, double f) { return s.skin[r][int(round(f * last))]; }, {.cols = 6, .caps = true, .up = s.nor[r][int(round(way.size() / 2.0))]});
  for (double f : {0.2, 0.8}) { const OnShell e = on(s, 0.5, f); buckle(k, "metal", {e.p.clone().addScaledVector(e.n, t * 1.2), e.n}, g * 0.27, UP, e.skin); }
  for (double f : {0.66, 0.8}) for (double v : {0.075, 0.925}) { const OnShell e = on(s, f, v); turned(k, "button", frameAt(e.p.clone().addScaledVector(e.n, t * 0.3), e.n), sized({{0.07, -0.02}, {0.078, 0.02}, {0.05, 0.035}, {0.001, 0.02}}, g), e.skin, 12); }
  for (double v : {0.2, 0.8}) {
    const int up = v < 0.5 ? -1 : 1;
    const double a = v + up * 0.05, b = v - up * 0.06;
    seam(k, "shell", s, {{0.14, a}, {0.14, b}, {0.37, b}, {0.37, a}}, t * 0.4);
    seam(k, "lining", s, {{0.13, a}, {0.38, a}}, t * 0.55, 0.2);
  }
}

void bandolier(Kit& k) {
  const double g = k.need("girth").r, t = g * 0.06;
  const V3 c = k.j("Chest");
  const auto wide = [&](const List<V2>& l) { return mapped(l, [&](const V2& e) { return V2{e[0] * g * 1.55, e[1] * g * 1.45}; }); };
  for (int e : {1, -1}) {
    const Vec3 across(0.62 * e, 0.12, 1);
    const auto s = k.strap("belt", {0, c[1] - g * 0.05, c[2] - g * 0.12}, across, {.wide = g * 0.24, .thick = t, .off = t * (e > 0 ? 0.3 : 1.25), .limbs = false});
    const int n = int(s.size());
    // bottles on the outer side, one beside the other
    for (int i = 0; i < 4; i++) {
      const double f = e > 0 ? 0.9 - 0.075 * i : 0.1 + 0.075 * i;
      const RingPoint& q = s[int(round(f * n)) % n];
      const Mat4 m = frameAt(q.p.clone().addScaledVector(q.n, g * 0.07), across.clone().normalize(), q.n);
      const Skin sk = k.trunkAt(q.p);
      turned(k, "bottle", m, wide({{0.001, -0.19}, {0.055, -0.185}, {0.062, -0.15}, {0.062, 0.06}, {0.03, 0.12}, {0.03, 0.15}}), sk, 10);
      turned(k, "cork", m, wide({{0.034, 0.13}, {0.038, 0.19}, {0.001, 0.2}}), sk, 8);
      turned(k, "loop", m, wide({{0.07, -0.07}, {0.078, -0.06}, {0.078, 0.02}, {0.07, 0.03}}), sk, 10);
    }
    const RingPoint& b = s[int(round(n * (e > 0 ? 0.24 : 0.76)))];
    buckle(k, "metal", b, g * 0.26, Vec3().crossVectors(across, b.n), k.trunkAt(b.p));
  }
}

void toolroll(Kit& k) {
  const double g = k.need("girth").r, R = g * 0.3, W = g * 1.0;
  const V3 b = k.j("Body");
  const auto over = k.flesh.hit({0, b[1], b[2]}, UP, 2, true);
  const Vec3 top = over ? *over : Vec3(b), c = top.clone().add(Vec3(0, R * 0.88, 0));
  const Skin s = k.on("Body");
  const auto x = [&](double v, double y = 0, double z = 0) { return Vec3(c.clone().add(Vec3(v * W, y * R, z * R))); };
  List<Vec3> under;
  for (double v : {-0.8, -0.4, 0.0, 0.4, 0.8}) for (double z : {-0.8, 0.0, 0.8}) under.push_back(k.flesh.onto(x(v, -1, z), true).p);
  k.press(under, g * 0.3);
  // the roll, with its end turned in like a snail's shell
  sweep(k.sink("leather"), {x(-1), x(-0.94), x(0), x(0.94), x(1)}, [&](double f) { return Girth(R * (f < 0.02 || f > 0.98 ? 0.93 : 1)); }, s, {.cols = 18, .caps = true, .up = UP});
  for (int e : {1, -1}) k.cord("strap", filled(15, [&](int i) { const double a = i * 0.62; return x(e * 1.012, sin(a) * (0.92 - 0.055 * i), cos(a) * (0.92 - 0.055 * i)); }), R * 0.035, s, {.cols = 4});
  k.cord("strap", mapped(List<double>{-0.98, -0.5, 0, 0.5, 0.98}, [&](double v) { return x(v, 0.55, 0.86); }), R * 0.05, s, {.cols = 5});
  for (double e : {0.52, -0.52}) {
    sweep(k.sink("strap"), filled(16, [&](int i) { const double a = (i / 16.0) * TAU; return x(e, sin(a) * 1.05, cos(a) * 1.05); }), Girth(R * 0.07, g * 0.075), s, {.closed = true, .cols = 6, .up = {1, 0, 0}});
    buckle(k, "metal", {x(e, 0.62, 0.92), Vec3(0, 0.55, 0.83)}, g * 0.2, Vec3(0, 0.83, -0.55), s);
  }
  k.strap("strap", {0, b[1] - 0.01, b[2]}, {0, 0, 1}, {.wide = g * 0.17, .thick = g * 0.05});
  // the tools look out at the ends
  k.cord("wood", {x(-0.9, 0.2, 0.1), x(1.32, 0.26, 0.1)}, R * 0.12, s, {.cols = 8});
  plate(k, "steel", frameAt(x(1.52, 0.27, 0.1), {0, 0.25, 1}, {1, 0, 0}), [&](double a) { return R * (sin(a) > 0 ? lerp(0.62, 0.95, sin(a)) : pow(pow(abs(cos(a)), 6) + pow(abs(sin(a)), 6), -1 / 6.0) * 0.6); }, R * 0.05, s, {.dome = R * 0.12});
  k.cord("wood", {x(0.9, -0.25, -0.3), x(-1.36, -0.3, -0.3)}, R * 0.11, s, {.cols = 8});
  k.cord("steel", {x(-1.33, -0.95, -0.55), x(-1.36, -0.5, -0.34), x(-1.36, -0.3, -0.3), x(-1.36, 0.15, -0.3), x(-1.3, 0.7, -0.5)}, Girth(R * 0.1, R * 0.13), s, {.cols = 6});
  k.cord("wood", {x(-0.8, 0.45, 0.35), x(-1.16, 0.45, 0.35)}, R * 0.13, s, {.cols = 8});
  k.cord("metal", {x(-1.13, 0.45, 0.35), x(-1.2, 0.45, 0.35)}, R * 0.17, s, {.cols = 8});
  for (int i = 0; i < 9; i++) {
    const double a = i * 2.4, q = 0.12 * sqrt(i / 9.0);
    k.lock(x(-1.18, 0.45 + sin(a) * q, 0.35 + cos(a) * q), {-1, sin(a) * 0.12, cos(a) * 0.12}, {.len = R * 0.42, .wide = R * 0.07, .thick = 0.8, .skin = s, .points = 3, .sink = "bristle", .belly = 0.6});
  }
}

List<WearDef> wardrobe() {
  const ChannelLook metal{"metal", "#c2b48c"};
  return {
    {.id = "badger-miner", .label = "Miner's helmet", .about = "Dented where the roof was lower than it looked, with a lamp in front and a strap under the chin.", .slot = "head",
     .channels = {{"shell", {"plastic", "#d8a531"}}, {"band", {"leather", "#4a3424"}}, {"metal", metal}, {"lens", {"glow", "#fff0b8"}}}, .for_ = {"badger", "raccoon", "hedgehog"}, .build = miner},
    {.id = "badger-goggles", .label = "Goggles", .about = "Against the dust of its own digging: round glasses in brass, on a wide strap.", .slot = "face",
     .channels = {{"rim", {"metal", "#c39345"}}, {"pad", {"leather", "#6b4128"}}, {"lens", {"glass", "#8fd0c8", 0.35}}, {"strap", {"leather", "#352820"}}}, .for_ = {"badger", "raccoon", "hedgehog"}, .build = goggles},
    {.id = "badger-fish", .label = "Fish", .about = "Crosswise in the mouth, still surprised.", .slot = "face",
     .channels = {{"scale", {"rubber", "#7f9fb0"}}, {"belly", {"rubber", "#dfe6e2"}}, {"fin", {"cloth", "#4f6f82"}}, {"eye", {"eye", "#f2ead0"}}, {"dark", {"eye", "#16181a"}}}, .for_ = {"badger", "raccoon"}, .build = fish},
    {.id = "badger-shell", .label = "Shell on a string", .about = "The best one of a whole summer, with a bead on either side.", .slot = "neck",
     .channels = {{"cord", {"braid", "#8a6a45"}}, {"shell", {"plastic", "#f0d9c4"}}, {"rib", {"plastic", "#d99a84"}}, {"bead", {"plastic", "#3f7f8a"}}}, .for_ = {"badger", "raccoon", "hedgehog"}, .build = shellOnString},
    {.id = "badger-waistcoat", .label = "Waistcoat", .about = "Checked wool with a silk back, a watch in the pocket and a chain to show that there is one.", .slot = "body",
     .channels = {{"cloth", {"check", "#7d4a35"}}, {"silk", {"cloth", "#37505a"}}, {"trim", {"cloth", "#2b2320"}}, {"gold", {"metal", "#d9ae4c"}}}, .for_ = {"badger", "raccoon"}, .build = waistcoat},
    {.id = "badger-raincoat", .label = "Raincoat", .about = "Waxed and yellow, with the hood turned back, a belt and big buttons.", .slot = "body",
     .channels = {{"shell", {"rubber", "#e6b52f"}}, {"lining", {"cloth", "#4b6470"}}, {"belt", {"leather", "#51402f"}}, {"metal", metal}, {"button", {"plastic", "#3a4a52"}}}, .for_ = {"badger", "raccoon"}, .build = raincoat},
    {.id = "badger-bandolier", .label = "Bandolier", .about = "Two belts crossed over the chest, with corked bottles in the loops: for whoever has to be ready for anything.", .slot = "body",
     .channels = {{"belt", {"leather", "#6e4629"}}, {"loop", {"leather", "#4a2f1d"}}, {"metal", metal}, {"bottle", {"glass", "#7fc08a", 0.75}}, {"cork", {"felt", "#c59a63"}}}, .for_ = {"badger", "raccoon"}, .build = bandolier},
    {.id = "badger-toolroll", .label = "Tool roll", .about = "A spade, a pick and a brush, rolled up in leather: everything a house needs that one digs oneself.", .slot = "back",
     .channels = {{"leather", {"leather", "#8a5a34"}}, {"strap", {"leather", "#4a3020"}}, {"metal", metal}, {"steel", {"metal", "#9aa4aa"}}, {"wood", {"straw", "#b98a52"}}, {"bristle", {"hair", "#d8c49a"}}}, .for_ = {"badger", "raccoon"}, .build = toolroll},
  };
}

SpeciesDef badger() {
  return {
    .id = "badger",
    .label = "Badger",
    .about = "A striped digger with bow legs and its own mind, and the whole long-bodied family: skunk, otter, ferret, stoat, marten and wolverine.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 0.8,
    .sliders = sliders(),
    .options = {
      {"face", {"Face", {"badger", "weasel", "otter", "skunk", "bear"}}},
      {"frame", {"Frame", {"stout", "long"}}},
      {"tail", {"Tail", {"short", "rudder", "plume", "brush", "whip"}}},
      {"feet", {"Feet", {"claws", "webbed"}}},
    },
    .patterns = {"striped", "mantle", "skunk", "otter", "polecat", "stoat", "ermine", "bib", "glutton", "plain"},
    .colors = {{"coat", "#8b867e"}, {"dark", "#25211f"}, {"light", "#f3eee2"}, {"tan", "#b3a68f"}, {"eyes", "#3a2415"}, {"nose", "#1b1716"}, {"earIn", "#4a403b"}, {"mouth", "#5a252c"}, {"paws", "#2b2523"}, {"claws", "#d8cbb0"}, {"whisker", "#efe9dc"}},
    .breeds = {
      {"badger", {.label = "Badger", .about = "Two black stripes over a white face, and a front door it digs itself."}},
      {"honey", {.label = "Honey badger", .about = "A white mantle thrown over a black one, and no fear of anybody, whatever their size.", .size = 0.95, .body = {{"legs", 1.1}, {"bulk", 0.92}, {"trunk", 1.06}, {"muzzle", 0.72}, {"ears", 0.6}, {"tail", 1.05}, {"claws", 1.35}, {"cheeks", 0.95}, {"fur", 0.6}, {"neck", 1.05}}, .pattern = "mantle", .colors = {{"coat", "#2b2624"}, {"dark", "#1d1917"}, {"light", "#d9d3c6"}, {"tan", "#a39b8d"}, {"earIn", "#2b2422"}}}},
      {"skunk", {.label = "Skunk", .about = "Black with two white stripes and a plume held high: read it as a notice.", .size = 0.62, .body = {{"legs", 0.92}, {"bulk", 0.94}, {"trunk", 0.86}, {"cheeks", 0.95}, {"claws", 0.8}, {"fur", 1.25}, {"brush", 1.1}}, .options = {{"face", "skunk"}, {"tail", "plume"}}, .pattern = "skunk", .colors = {{"coat", "#2a2624"}, {"dark", "#1c1918"}, {"light", "#f7f3e8"}, {"tan", "#4a423d"}, {"earIn", "#3a312d"}}}},
      {"otter", {.label = "Otter", .about = "Sleek as a wet stone, with webbed feet, a rudder and a face full of whiskers.", .size = 1.12, .body = {{"legs", 1.12}, {"bulk", 1.5}, {"trunk", 0.95}, {"neck", 0.72}, {"head", 1.04}, {"brush", 1.35}, {"paws", 1.2}, {"claws", 0.45}, {"fur", 0}, {"tail", 1}}, .options = {{"face", "otter"}, {"frame", "long"}, {"tail", "rudder"}, {"feet", "webbed"}}, .pattern = "otter", .colors = {{"coat", "#7a5638"}, {"dark", "#4c3423"}, {"light", "#e5d3b4"}, {"tan", "#a9825a"}, {"earIn", "#5d4230"}, {"paws", "#4b3527"}, {"nose", "#2a1f1b"}}}},
      {"ferret", {.label = "Ferret", .about = "A sock with a mask and a plan, in and out of every trouser leg.", .size = 0.56, .body = {{"fur", 0.55}, {"brush", 0.75}, {"tail", 0.86}}, .options = {{"face", "weasel"}, {"frame", "long"}, {"tail", "brush"}}, .pattern = "polecat", .colors = {{"coat", "#d8c19a"}, {"dark", "#4a3527"}, {"light", "#f5ead4"}, {"tan", "#a98760"}, {"earIn", "#e3b9a4"}, {"nose", "#c98683"}, {"paws", "#4a3527"}, {"claws", "#d9c7ac"}}}},
      {"stoat", {.label = "Stoat", .about = "Chestnut above, cream below, a black end to its tail and no patience.", .size = 0.44, .body = {{"bulk", 0.86}, {"trunk", 1.06}, {"neck", 1.2}, {"legs", 1.02}, {"head", 0.94}, {"eyes", 1.05}, {"fur", 0.1}, {"brush", 0.8}, {"tail", 0.92}, {"claws", 0.6}}, .options = {{"face", "weasel"}, {"frame", "long"}, {"tail", "whip"}}, .pattern = "stoat", .colors = {{"coat", "#a8622f"}, {"dark", "#241b17"}, {"light", "#f7ecd2"}, {"tan", "#c98a52"}, {"earIn", "#d8a98b"}, {"paws", "#a8622f"}, {"nose", "#4a2a24"}, {"claws", "#4d3a2e"}}}},
      {"ermine", {.label = "Stoat in winter", .about = "The same one in its white coat; it could not hide the end of its tail.", .size = 0.44, .body = {{"bulk", 0.9}, {"trunk", 1.06}, {"neck", 1.2}, {"legs", 1.02}, {"head", 0.96}, {"eyes", 1.05}, {"fur", 0.16}, {"brush", 0.9}, {"tail", 0.92}, {"claws", 0.6}}, .options = {{"face", "weasel"}, {"frame", "long"}, {"tail", "whip"}}, .pattern = "ermine", .colors = {{"coat", "#f3efe6"}, {"dark", "#1f1a18"}, {"light", "#ffffff"}, {"tan", "#ded5c4"}, {"earIn", "#e6c4b4"}, {"paws", "#e6ddcd"}, {"nose", "#7a4a45"}, {"claws", "#8a7a6a"}}}},
      {"marten", {.label = "Marten", .about = "A brown shadow in the treetops with an apricot bib and ears for squirrels.", .size = 0.72, .body = {{"bulk", 0.95}, {"legs", 1.26}, {"trunk", 0.92}, {"neck", 1}, {"ears", 1.45}, {"muzzle", 1.12}, {"fur", 0.75}, {"brush", 1.05}, {"tail", 1}, {"claws", 1}}, .options = {{"face", "weasel"}, {"frame", "long"}, {"tail", "brush"}}, .pattern = "bib", .colors = {{"coat", "#6e4429"}, {"dark", "#34221a"}, {"light", "#f0c67a"}, {"tan", "#94623b"}, {"earIn", "#d9b795"}, {"paws", "#34221a"}, {"nose", "#2a1d19"}}}},
      {"wolverine", {.label = "Wolverine", .about = "As strong as three of its size, with a pale stripe along its flanks and snow-shoe paws.", .size = 1.25, .body = {{"legs", 1.32}, {"bulk", 1.02}, {"trunk", 1}, {"paws", 1.3}, {"claws", 1.3}, {"cheeks", 1.05}, {"fur", 1.4}, {"brush", 1.35}, {"tail", 0.86}, {"neck", 1}}, .options = {{"face", "bear"}, {"tail", "brush"}}, .pattern = "glutton", .colors = {{"coat", "#4a3224"}, {"dark", "#231a16"}, {"light", "#c89b62"}, {"tan", "#8a6242"}, {"earIn", "#3a2a22"}, {"paws", "#211916"}, {"claws", "#e3d8c2"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 100,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = PROWL_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.09 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = -4, .tail = 0, .tailRun = 10, .wag = 5, .wagRate = 0.4, .graze = 50, .low = true, .tempo = 1.1},
    .gaits = {
      {"walk", {.roll = 3.4, .bend = 8}},
      {"trot", {.time = 1.0, .stride = 1.95, .flex = {55, 18}, .curl = 44, .roll = 3}},
      {"canter", {.time = 0.95, .stride = 2.6, .flex = {55, 22}, .curl = 44, .arch = {.much = 10, .at = 0}}},
      {"gallop", {.time = 0.85, .stride = 3.6, .flex = {50, 28}, .curl = 46, .bob = {.much = 0.11, .times = 1, .at = 0.88}, .arch = {.much = 18, .at = 0.93}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_badger() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::badger());
}
}  // namespace fx
