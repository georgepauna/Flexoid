#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../pouched.h"
#include "../prowlers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace prowlers;
using pouched::beats;
using pouched::call;
using pouched::erect;
using pouched::Frame;
using pouched::frame;
using pouched::longer;
using pouched::onBody;
using pouched::prop;
using pouched::talons;
using pouched::visage;
using pouched::yaw;

/** A mongoose's joints with the flesh that goes on them. */
struct Mongoose { QuadJoints joints; Frame look; };
/** Two ways to be a mongoose: high in the leg with a pear of a belly, made to stand up straight, and long and low, made to pour through a hedge. One unit is 50 cm. */
const Mongoose& FRAME(std::string_view name) {
  static const Mongoose sentry{
    {
      .body = {0.266, 0}, .loin = {0.276, -0.098}, .hips = {0.258, -0.196}, .chest = {0.266, 0.102},
      .neck = {{0.292, 0.16}, {0.322, 0.189}}, .head = {0.35, 0.213}, .jaw = {0.343, 0.245},
      .fore = {.x = 0.052, .foot = 0.055, .blade = {0.32, 0.12}, .shoulder = {0.226, 0.172}, .elbow = {0.15, 0.112}, .wrist = {0.044, 0.129}, .ball = {0.016, 0.153}},
      .hind = {.x = 0.056, .foot = 0.064, .hip = {0.228, -0.2}, .knee = {0.142, -0.12}, .hock = {0.034, -0.242}, .ball = {0.016, -0.172}},
    },
    {
      .bands = {{"Hips", -0.082, 0.018, 0.05, 0.04}, {"Hips", -0.018, 0.058, 0.096, 0.076}, {"Loin", 0, 0.06, 0.12, 0.081}, {"Body", 0.02, 0.055, 0.108, 0.071}, {"Chest", 0.03, 0.053, 0.1, 0.066}, {"Chest", 0.108, 0.04, 0.074, 0.053}},
      .neck = {{{0.052, 0.05, 0.06}, {0.046, 0.045, 0.05}, {0.044, 0.04, 0.042}}},
      .leg = 0.74,
      .muscle = 0.95,
    },
  };
  static const Mongoose stalker{
    {
      .body = {0.24, 0}, .loin = {0.25, -0.118}, .hips = {0.238, -0.23}, .chest = {0.234, 0.118},
      .neck = {{0.248, 0.19}, {0.265, 0.226}}, .head = {0.283, 0.258}, .jaw = {0.275, 0.291},
      .fore = {.x = 0.054, .foot = 0.057, .blade = {0.286, 0.138}, .shoulder = {0.198, 0.196}, .elbow = {0.134, 0.134}, .wrist = {0.04, 0.15}, .ball = {0.016, 0.174}},
      .hind = {.x = 0.058, .foot = 0.066, .hip = {0.208, -0.234}, .knee = {0.13, -0.15}, .hock = {0.034, -0.272}, .ball = {0.016, -0.204}},
    },
    {
      .bands = {{"Hips", -0.086, 0.018, 0.048, 0.042}, {"Hips", -0.018, 0.058, 0.084, 0.077}, {"Loin", 0, 0.06, 0.1, 0.078}, {"Body", 0.02, 0.058, 0.102, 0.075}, {"Chest", 0.03, 0.058, 0.1, 0.073}, {"Chest", 0.112, 0.042, 0.074, 0.058}},
      .neck = {{{0.056, 0.05, 0.062}, {0.05, 0.044, 0.052}, {0.045, 0.04, 0.043}}},
      .leg = 0.76,
      .muscle = 1,
    },
  };
  return name == "stalker" ? stalker : sentry;
}
/** Tails from their root, against the hips [up, behind]: a whip to lean on, a cone of hair, a long ringed plume. */
const List<YZ>& TAIL(std::string_view name) {
  static const Named<List<YZ>> all{
    {"whip", {{0.002, -0.086}, {-0.026, -0.154}, {-0.066, -0.224}, {-0.106, -0.294}, {-0.138, -0.37}, {-0.156, -0.45}, {-0.158, -0.532}}},
    {"cone", {{0, -0.088}, {-0.026, -0.16}, {-0.062, -0.236}, {-0.094, -0.316}, {-0.114, -0.4}, {-0.12, -0.486}, {-0.112, -0.57}}},
    {"plume", {{0.002, -0.09}, {-0.024, -0.168}, {-0.06, -0.248}, {-0.092, -0.334}, {-0.11, -0.424}, {-0.114, -0.516}, {-0.104, -0.608}, {-0.08, -0.698}}},
  };
  const auto* t = all.find(name);
  return t ? *t : all.at("whip");
}
/** A meerkat's, broad in the forehead with a nose like a pencil; a mongoose's, flat and wedged; a genet's, between a cat and a fox. */
const Face& FACE(std::string_view name) {
  static const Named<Face> all{
    {"meerkat", {
      .skull = {0.0625, 0.05, 0.062}, .at = {0.036, 0.028}, .cheek = {.at = {0.037, 0.011, 0.03}, .r = {0.034, 0.034, 0.038}}, .brow = 0.7, .base = 0.07, .long_ = 0.064,
      .muzzle = {{-0.4, 0.021, 0.044, 0.031, 0.031}, {0.18, 0.0145, 0.0305, 0.0235, 0.0235}, {0.6, 0.0105, 0.0195, 0.0165, 0.017}, {1, 0.0095, 0.0125, 0.0125, 0.012}},
      .jaw = {{-0.85, -0.009, 0.035, 0.019}, {0.2, -0.014, 0.0215, 0.0125}, {0.82, -0.0135, 0.012, 0.009}}, .lips = {-0.06, -0.0045, -0.0065},
      .eye = {0.0345, 0.0385, 0.0785}, .eyeR = 0.0148, .dir = {0.52, 0.06, 1}, .lid = 2, .slant = 17,
      .ear = {.at = {0.0565, 0.034, -0.006}, .way = {0.8, 0.5, -0.3}, .len = 0.03, .wide = 0.036, .face = {0.6, 0, 1}}, .nose = {0.0125, 0.0125, 0.003},
    }},
    {"mongoose", {
      .skull = {0.056, 0.041, 0.068}, .at = {0.032, 0.032}, .cheek = {.at = {0.035, 0.008, 0.035}, .r = {0.032, 0.03, 0.042}}, .brow = 0.8, .base = 0.078, .long_ = 0.07,
      .muzzle = {{-0.42, 0.02, 0.043, 0.028, 0.03}, {0.2, 0.0145, 0.031, 0.0215, 0.023}, {0.64, 0.011, 0.0225, 0.0165, 0.018}, {1, 0.0105, 0.0155, 0.0135, 0.014}},
      .jaw = {{-0.85, -0.009, 0.035, 0.019}, {0.2, -0.0145, 0.022, 0.0125}, {0.82, -0.014, 0.0135, 0.0095}}, .lips = {-0.1, -0.005, -0.0075},
      .eye = {0.0345, 0.0315, 0.0855}, .eyeR = 0.0118, .dir = {0.6, 0.08, 1}, .lid = 14, .slant = -6,
      .ear = {.at = {0.051, 0.037, -0.006}, .way = {0.82, 0.5, -0.25}, .len = 0.026, .wide = 0.036, .face = {0.65, 0.05, 1}}, .nose = {0.0135, 0.013, 0.003},
    }},
    {"genet", {
      .skull = {0.055, 0.044, 0.063}, .at = {0.035, 0.03}, .cheek = {.at = {0.032, 0.01, 0.032}, .r = {0.031, 0.031, 0.038}}, .brow = 0.5, .base = 0.073, .long_ = 0.07,
      .muzzle = {{-0.4, 0.021, 0.041, 0.029, 0.03}, {0.2, 0.0145, 0.028, 0.0215, 0.0225}, {0.66, 0.0105, 0.0215, 0.0165, 0.0175}, {1, 0.0095, 0.0145, 0.013, 0.0135}},
      .jaw = {{-0.85, -0.008, 0.034, 0.018}, {0.2, -0.014, 0.0205, 0.0122}, {0.82, -0.014, 0.0125, 0.009}}, .lips = {-0.08, -0.005, -0.0075},
      .eye = {0.0345, 0.0355, 0.0785}, .eyeR = 0.0168, .dir = {0.6, 0.08, 1}, .lid = 4, .slant = 8,
      .ear = {.at = {0.041, 0.061, -0.002}, .way = {0.42, 0.9, -0.1}, .len = 0.064, .wide = 0.034, .face = {0.42, 0, 1}, .tip = 0.25}, .nose = {0.0125, 0.0125, 0.003},
    }},
  };
  const Face* f = all.find(name);
  return f ? *f : all.at("meerkat");
}
const Mongoose& frameOf(const Traits& t) { return FRAME(t.options["frame"]); }
const Build& made(const Traits& t) {
  static const Make make{
    .joints = [](const Traits& t) {
      QuadJoints q = frameOf(t).joints;
      q.tail = mapped(TAIL(t.options["tail"]), [&](const YZ& e) { return YZ{max(0.018, q.hips[0] + e[0]), q.hips[1] + e[1]}; });
      return q;
    },
    .face = [](const Traits& t) { return FACE(t.options["face"]); },
    .big = 1.24,
  };
  return build(t, make);
}
/** How long a tail's locks are, by the kind of tail (0: it has none to speak of). */
double locks(const Traits& t) {
  const Str& tail = t.options["tail"];
  return (tail == "cone" ? 1.5 : tail == "plume" ? 1.0 : 0) * t.body["brush"] * (0.5 + 0.5 * t.body["fur"]);
}

// ---- the four a species is made of -----------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) { return bones(made(t)); }

void flesh(Kit& k) {
  const double F = k.b("fur"), br = k.b("brush");
  const Str kind = k.opt("tail");
  const auto tail = [&](double f) {
    if (kind == "cone") return lerp(0.036, 0.011, pow(f, 0.85)) * (0.75 + 0.25 * br);
    if (kind == "plume") return 0.0145 + 0.0125 * br * pow(sin(PI * clamp(0.1 + 0.8 * f, 0, 1)), 0.6);
    return lerp(0.0225, 0.0076, pow(f, 0.62)) + 0.002 * F;
  };
  Frame look = frameOf(k.traits).look;
  look.fat = 0.009 * F;
  look.paw = k.b("paws");
  look.hands = k.opt("frame") == "sentry";
  look.tail = [&](double f) { return Radius(tail(f) * (f > 0.99 ? 0.6 : 1)); };
  look.cell = 0.0098;
  frame(k, made(k.traits), look);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Build& m = made(t);
  const Str& pat = t.pattern;
  const QuadJoints& q = m.q;
  const Face& F = m.F;
  const V3 o = m.h(0, 0, 0), &E = F.eye;
  const double hy = o[1], hz = o[2], hs = m.hs, X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &tan = c["tan"];
  const bool fore = p.part == "foreleg", hind = p.part == "hindleg", leg = fore || hind, paw = p.part == "paw", muz = p.part == "muzzle" || p.part == "jaw", face = p.part == "head" || p.part == "cheek" || muz, tail = p.part == "tail", trunk = p.part == "trunk" || p.part == "neck", ear = p.on == "ear";
  const double n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.055, t.seed), ring = fringe(p, 9, t.seed), far = (Z - F.base) / m.long_, down = leg ? 1 - p.y / (fore ? q.fore.elbow[0] : q.hind.knee[0]) : 0;
  const auto line = [&](const List<V3>& l) { return p.from(mapped(l, [&](const V3& a) { return V3{a[0] * hs, hy + a[1] * hs, hz + a[2] * hs}; }), true) / hs; };
  const double s = p.on == "brush" ? min(1.0, p.s + showing(m, locks(t))) : p.s, pen = strokes(p, 0.036, 0.009, 0.7, 3), tick = strokes(p, 0.03, 0.0085, 0.55, 11), tip = edge(p.y - (hy + hs * (F.ear.at[1] + F.ear.len * t.body["ears"] * F.ear.way[1] * 0.62)), 0, 0.005);
  const double under = trunk ? p.under(-24 + 24 * j, 7) : 0, along = (q.body[1] + 0.02 - p.z) / (q.body[1] + 0.02 - q.tail[0][1]);
  p.set(coat);
  // bars across the back from the middle of it to the tail: how dark here, `count` of them, down to `low` degrees round the flank
  const auto bars = [&](double count, double low, double wide) {
    if (!((trunk || (hind && p.y > q.hips[0] - 0.06)) && along > 0 && along < 1.04)) return 0.0;
    const double v = along * count + 0.22 * j, e = v - floor(v);
    return edge(e, 0.5 - wide, 0.08) * (1 - edge(e, 0.5 + wide, 0.08)) * edge(p.round + 14 * j, low, 12);
  };
  if (pat == "meerkat") {
    p.mix(light, 0.35 * pen).mix(dark, 0.22 * tick * (face || leg ? 0.3 : 1)).mix(dark, 0.62 * bars(8, 14, 0.2)).mix(light, 0.75 * under).mix(tan, fore || paw ? 0.6 : hind ? 0.3 : 0);
    if (face) {
      // pale, with dark glasses it has never been seen without
      const double eye = 1 - edge(line({{E[0] - 0.007, E[1] - 0.006, E[2] + 0.012}, {E[0] + 0.004, E[1] + 0.001, E[2] - 0.006}}) + 0.0018 * ring, 0.0212, 0.0025);
      p.set(light).mix(coat, 0.62 * edge(Y + 0.25 * abs(p.nx) * 0.02, 0.052, 0.008) * edge(p.ny, 0.1, 0.2)).mix(tan, 0.45 * edge(-Z, -0.03, 0.03)).mix(dark, 0.95 * eye).mix(dark, muz ? 0.55 * edge(far, 0.62, 0.16) * edge(Y, 0.002, 0.005) : 0);
    }
    if (tail) p.set(tan).mix(dark, 0.2 * tick).mix(dark, edge(s + 0.05 * ring, 0.78, 0.04));
    if (ear) p.set(dark);
  } else if (pat == "banded") {
    p.mix(light, 0.45 * pen).mix(dark, 0.45 * tick).mix(dark, 0.88 * bars(10, -26, 0.27)).mix(light, 0.3 * under).mix(dark, leg ? 0.75 * edge(down + 0.12 * ring, -0.1, 0.15) : 0);
    if (paw) p.set(c["paws"]);
    if (face) p.mix(dark, 0.45 * (1 - edge(line({{E[0] - 0.01, E[1] - 0.004, E[2] + 0.014}, E}), 0.0125, 0.004)) + (muz ? 0.4 * edge(p.ny, 0.4, 0.2) : 0)).mix(tan, muz ? 0.5 * (1 - edge(p.ny, 0.1, 0.2)) : 0);
    if (tail) p.mix(dark, 0.35 * tick + edge(s + 0.06 * ring, 0.62, 0.12) * 0.9);
    if (ear) p.set(coat).mix(c["earIn"], 0.4);
  } else if (pat == "yellow") {
    p.mix(tan, 0.6 * pen).mix(dark, 0.3 * tick * (face ? 0.5 : 1)).mix(dark, 0.25 * edge(p.round + 26 * j, 54, 14) * (leg || face ? 0 : 1)).mix(light, 0.95 * under).mix(light, leg ? 0.6 * edge(down + 0.1 * ring, 0.2, 0.2) : paw ? 0.75 : 0);
    if (face) p.mix(light, max(1 - edge(Y + 0.15 * X, 0.003 + 0.0025 * ring, 0.004), 0.6 * (1 - edge(hypot(X - E[0] - 0.003, Y - E[1] - 0.0155), 0.0085, 0.004)))).mix(dark, 0.5 * (1 - edge(line({{E[0] - 0.012, E[1] - 0.004, E[2] + 0.016}, E}), 0.0105, 0.003)));
    if (tail) p.mix(light, edge(s + 0.05 * ring, 0.8, 0.03));
    if (ear) p.set(tan).mix(light, 0.5 * tip);
  } else if (pat == "grizzled") {
    // every hair ringed light and dark: salt and pepper
    const double salt = strokes(p, 0.028, 0.0075, 0.62, 5), pepper = strokes(p, 0.028, 0.0075, 0.62, 23);
    p.mix(light, 0.62 * salt * (face ? 0.6 : 1)).mix(dark, 0.5 * pepper * (face ? 0.5 : 1)).mix(dark, 0.25 * edge(p.round + 26 * j, 52, 14) * (leg || face ? 0 : 1)).mix(light, 0.35 * under).mix(dark, leg ? 0.6 * edge(down + 0.1 * ring, 0.05, 0.2) : 0);
    if (paw) p.set(c["paws"]);
    if (face) p.mix(tan, muz ? 0.72 : 0.5 * (1 - edge(Z, 0.05, 0.03)) * 0.3 + 0.62 * (1 - edge(line({{E[0] - 0.006, E[1] - 0.006, E[2] + 0.016}, {E[0] + 0.01, E[1] - 0.004, E[2] - 0.03}}), 0.02, 0.008))).mix(dark, 0.35 * (1 - edge(line({{E[0] - 0.01, E[1], E[2] + 0.012}, E}), 0.0108, 0.003)));
    if (tail) p.mix(dark, 0.5 * edge(s + 0.06 * ring, 0.86, 0.05));
    if (ear) p.set(tan).mix(coat, 0.5);
  } else if (pat == "genet") {
    const double dot = spots(p, 0.05, 0.34, t.seed), spine = trunk ? (1 - edge(abs(p.x) + 0.004 * j, 0.008, 0.003)) * edge(p.ny, 0.4, 0.2) : 0;
    p.mix(light, 0.3 * pen).mix(light, 0.7 * under).mix(dark, 0.92 * dot * (face || paw || tail ? 0 : leg ? 1 - edge(down, 0.4, 0.1) : 1 - under)).mix(tan, 0.35 * (trunk ? edge(p.round, 40, 14) : 0) * (1 - dot)).mix(dark, spine);
    if (leg) p.mix(dark, 0.55 * edge(down, 0.45, 0.12) * (hind ? 1 : 0.4));
    if (face) {
      const double cheek = 1 - edge(hypot((X - E[0] + 0.006) * 0.9, Y - E[1] + 0.0225), 0.0105, 0.003), brow = 0.6 * (1 - edge(hypot(X - E[0] - 0.002, Y - E[1] - 0.021), 0.0085, 0.004));
      p.mix(dark, muz ? 0.8 * (1 - edge(abs(far - 0.36), 0.2, 0.08)) * edge(X, 0.012, 0.004) : 0).mix(light, max(cheek, muz ? edge(far, 0.66, 0.08) * (1 - edge(Y, 0.012, 0.004)) : 0, 0.8 * (1 - edge(Y + 0.2 * X, 0, 0.004)), brow));
      p.mix(dark, 0.7 * (1 - edge(X, 0.0042, 0.002)) * edge(p.ny + p.nz * 0.4, 0.4, 0.1) * edge(far, -0.6, 0.2) * (1 - edge(far, 0.3, 0.1)));
    }
    if (tail) { const double v = s * 9.2 + 0.1 * ring, e = v - floor(v); p.set(light).mix(tan, 0.3 * pen).mix(dark, edge(e, 0.42, 0.05) * (1 - edge(e, 0.96, 0.03))); }
    if (ear) p.set(coat).mix(dark, 0.4 * tip);
  } else {
    p.mix(tan, 0.35 * pen).mix(light, 0.5 * under);
  }
  if (p.on == "earIn") p.set(c["earIn"]);
  if (paw && p.ny < -0.5) p.set(c["paws"]);
  if (face && p.on.empty()) {
    if (p.cut.empty()) p.mix(dark, 0.9 * (1 - edge(lipLine(p, m), 0.0026, 0.0016)));
    if (muz && far > 0.25 && far < 0.85 && abs(Y - 0.004) < 0.011 && cells(p.x, p.y, p.z, 0.0105 * hs, 3, 0.35).d < 0.15) p.tone(0.62);
    p.tone(1 + 0.1 * n);
  }
  combed(p, m);
}

void parts(Kit& k) {
  const Build& m = made(k.traits);
  const Str face = k.opt("face"), tail = k.opt("tail");
  const bool sentry = k.opt("frame") == "sentry", meer = face == "meerkat", genet = face == "genet";
  const double F = k.b("fur"), u = frameOf(k.traits).look.leg * k.b("paws");
  visage(k, m, {.iris = meer ? 0.92 : 0.94, .pupil = meer ? 0.66 : genet ? 0.6 : 0.52, .shape = face == "mongoose" ? "bar" : genet ? "slit" : "round", .glint = 0.36, .fang = meer ? 0.5 : 0.8, .many = 5, .whiskers = genet ? 1.2 : 0.7, .ears = {.cup = genet ? 0.6 : 0.35}});
  if (sentry) fingers(k, u * 1.05, 0.041);
  talons(k, u, 0.019 * k.b("claws"), {.fore = 1.35, .thick = 0.0042, .hands = sentry});
  fur(k, m, {.fur = F, .tail = locks(k.traits), .tailRise = tail == "plume" ? 0.2 : 0.16, .cheeks = genet ? 0.3 : F > 0.8 ? 0.45 : 0, .back = F < 0.7 ? 0.4 : 0.85});
  if (tail == "cone" && F > 0.7) longer(k, "lock", [](const ShagAt& e) { return e.part == "trunk" && e.s > 0.1 && e.s < 0.5 && e.n.y > 0 ? 0.6 : 0; }, 0.075 * F, {.gap = 0.05, .wide = 0.013, .rise = 0.16, .seed = 9, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.3, -0.2, -1); }});
  remember(k);
}

// ---- how they move ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** The belly under the ribs, where the hands go when they have nothing to do. */
V3 belly(const APose& p, const A& a, double x, double z, double off = 0.012) {
  const V3 b = p.skel.j("Body");
  return {x, b[1] - 0.104 * (0.6 + 0.4 * a.body["bulk"]) - off, b[2] + z};
}
struct Watch { double lean = 0, crouch = 0.12, tip = 0, left = 0, up = 0, tilt = 0, behind = 1; };
/** On guard, `k` of the way: bolt upright, belly out, the tail put down behind as a third leg, the hands on the belly, the nose level; from there the head looks `left` and `up`. */
void guard(APose& p, const A& a, double k, const Watch& o = {}) {
  const double l = o.left * k;
  const List<Str>& N = p.skel.roles.neck;
  const double n = double(N.size());
  p.spine({.arch = -7 * k});
  p.hips(5 * k);
  erect(p, a, k, 82 + o.lean, o.crouch, 0, o.tip);
  prop(p, a, k, o.behind);
  p.neck({.up = -42 * k});
  // (a head on a neck that stands turns about the upright, not about the neck of an animal on four feet)
  for (size_t i = 0; i < N.size(); i++) yaw(p, N[i], (84 - 42 * ((i + 1) / n)) * k, (l * 0.4) / n);
  p.level(k);
  p.head({.up = o.up * k, .left = l * 0.6, .tilt = o.tilt * k});
  onBody(p, a, "FL", "Body", belly(p, a, 0.019, 0.056), ramp(k, 0.35, 0.95), {.curl = 80});
  onBody(p, a, "FR", "Body", belly(p, a, -0.019, 0.042), ramp(k, 0.35, 0.95), {.curl = 80});
}
/** Which way it looks from its hill, by the time. */
double heading(double t) { return keys(t, {{0, 0}, {0.5, 0}, {0.68, 44}, {1.75, 41}, {1.9, 58}, {2.6, 56}, {2.86, -14}, {3.75, -12}, {3.93, -50}, {4.9, -47}, {5.02, -38}, {5.6, -40}, {5.86, 4}, {7.9, 0}, {8, 0}}); }

OwnClips clips() {
  OwnClips all{{"SneakFast", HUNTING()["SneakFast"]}};
  all.take(CURLED());
  all.take(SITTING());
  all.take({
    {"Jump", JUMP()},
    {"Scared", SCARED()},
    {"RiseUp", tidied(clip("Stand up to look", "stand", 0.95, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double d = hold(t, 0, 0.16, 0.2, 0.42), k = keys(t, {{0.12, 0}, {0.56, 1.05}, {0.74, 0.985}, {0.95, 1}});
      p.y -= 0.1 * d;
      p.neck({.up = 8 * d});
      guard(p, a, k, {.lean = -3 * hold(t, 0.4, 0.56, 0.6, 0.85)});
      p.ears({.back = -8 * k});
    }, {.into = "StandGuard", .marks = {{"up", 0.56}}}))},
    // the whole tribe eats because one of them does this: quick looks and long ones, one at the sky, one from the tips of its toes
    {"StandGuard", clip("Stand guard", "stand", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double l = heading(t), slow = (heading(t - 0.12) + heading(t - 0.26)) / 2, sky = hold(t, 2.68, 2.94, 3.56, 3.8), tall = hold(t, 6.05, 6.35, 7.15, 7.5), hop = hold(t, 5.95, 6.05, 6.08, 6.2);
      p.left += 0.13 * slow;
      p.x += (0.05 * slow) / 45 + 0.012 * wave(u * 2);
      guard(p, a, 1, {
        .lean = 1.2 * wave(u * 2 + 0.2) - 4 * sky + 2.5 * tall,
        .crouch = 0.16 + 0.18 * hop - 0.13 * tall,
        .tip = 27 * tall,
        .left = l - 0.13 * slow,
        .up = 31 * sky - 5 * hold(t, 0.62, 0.8, 1.7, 1.9) + 5 * tall + 2 * hold(t, 4, 4.2, 4.8, 5),
        .tilt = 9 * hold(t, 1.88, 2.02, 2.5, 2.7) - 7 * hold(t, 5, 5.12, 5.5, 5.7),
        .behind = 1 - 0.16 * tall,
      });
      // (a third of a breath: it listens)
      p.spine({.arch = 0.9 * wave(u * 6) * (1 - tall)});
      p.ears({.back = -8 - 6 * tall, .turn = 0.2 * l});
      // (its eyes go ahead of the head to where it is about to look)
      p.look(clamp((heading(t + 0.09) - heading(t)) * 0.7, -26, 26));
      p.tail({.left = -0.1 * slow});
      p.blink(blinks(t, 0.58, 2.74, 3.84, 5.72, 7.62));
    }, {.marks = {{"sky", 2.94}, {"tall", 6.35}}})},
    {"DropDown", tidied(clip("Down on all fours", "stand", 0.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      guard(p, a, keys(t, {{0, 1}, {0.1, 1.01}, {0.5, -0.03}, {0.8, 0}}), {.crouch = 0.12 + 0.3 * hold(t, 0.05, 0.2, 0.25, 0.45)});
      p.y -= 0.09 * hold(t, 0.4, 0.5, 0.54, 0.76);
      p.neck({.up = -6 * hold(t, 0.4, 0.5, 0.56, 0.78)});
    }, {.into = "Idle"}))},
    // the first hour of the day belongs to nobody but the belly
    {"Sunbathe", clip("Turn its belly to the sun", "rest", 9, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double nod = keys(t, {{0, 0}, {3.8, 0}, {5.6, 0.75}, {6.3, 1}, {6.42, 1.05}, {6.62, -0.2}, {7, 0}, {9, 0}}), wake = hold(t, 6.5, 6.6, 7.3, 7.8), sway = wave(u);
      p.roll += 2.2 * sway;
      p.x += 0.02 * sway;
      squat(p, a, 1, 70 + 1.5 * wave(u * 2) - 2 * nod);
      p.y += 0.05 + 0.13 * max(0.0, a.body["fur"] - 0.6);  // (a thick coat sits higher)
      p.spine({.arch = -20 + 10 * nod});
      p.neck({.up = 14 - 30 * nod}).head({.up = 12 - 26 * nod, .left = 24 * hold(t, 6.75, 6.9, 7.1, 7.35) - 20 * hold(t, 7.15, 7.35, 7.5, 7.75), .tilt = 6 * nod + 3 * sway});
      p.shift("H", {.out = 0.12, .ahead = 0.26, .splay = 8});
      // (its arms are held out: nothing is to come between it and the warmth)
      for (int s : {1, -1}) onBody(p, a, s > 0 ? "FL" : "FR", "Body", belly(p, a, s * (0.112 + 0.006 * wave(u + 0.1 * s)), 0.05, -0.012), 1, {.curl = 70});
      p.tail({.wave = 3, .at = u});
      p.ears({.out = 10 * (1 - wake)});
      p.breathe(u * 3, 1.3);
      p.blink(max((1 - wake) * lerp(0.86, 1, nod), blinks(t, 7.4)));
    })},
    // both hands as fast as they go; every now and then it has to know who is standing behind it
    {"DigFast", clip("Dig in a hurry", "tricks", 3.2, true, [](APose& p, double t, double, const A& a) {
      carried(p, a, 0.4);
      const double see = hold(t, 2.05, 2.2, 2.78, 2.95), w = 1 - see, f = 6.25, sp = wave(t * f);
      p.up -= 15 * w - 5 * see;
      p.y -= 0.12 * w;
      p.z -= 0.02 * sp * w;
      p.spine({.arch = 7 * w + 1.4 * wave(t * f * 2) * w});
      p.hips(3 * sp * w, 4 * wave(t * f) * w);
      p.neck({.up = -18 * w + 20 * see}).head({.up = 2 * w + 2.5 * wave(t * f + 0.2) * w + 2 * see, .left = 48 * hold(t, 2.22, 2.32, 2.42, 2.52) - 46 * hold(t, 2.46, 2.56, 2.68, 2.82)});
      struct Foot { const char* id; double at; };
      for (const Foot& e : {Foot{"FL", 0}, Foot{"FR", 0.5}}) {
        const double s = t * f + e.at, air = max(0.0, wave(s));
        p.shift(e.id, {.out = -0.03 * w, .up = 0.13 * air * w, .ahead = 0.13 * w + (0.02 - 0.2 * wave(s + 0.25)) * w, .flex = 22 * air * w});
        p.leg(e.id, {.flat = 1 - 0.6 * air * w, .curl = 22 * air * w});
      }
      // (what is heaped up behind it is kicked on by the hind feet, one after the other)
      for (const Foot& e : {Foot{"HL", 1.15}, Foot{"HR", 1.42}}) {
        const double s = hold(t, e.at, e.at + 0.1, e.at + 0.13, e.at + 0.27);
        p.shift(e.id, {.up = 0.15 * s, .ahead = 0.06 - 0.36 * s, .tip = 26 * s});
        p.leg(e.id, {.flat = 1 - 0.5 * s});
      }
      p.shift("H", {.out = 0.1});
      p.tail({.up = 26 * w + 12 * see, .wave = 5 * w, .at = t * 2.5});
      p.ears({.back = 24 * w - 8 * see});
      p.blink(max(0.42 * w, blinks(t, 2.12)));
    }, {.marks = {{"look", 2.2}}})},
    // up, the word that everybody knows, and down again before anybody has asked where
    {"Alarm", tidied(clip("Sound the alarm", "voice", 3.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.04, 0}, {0.34, 1.06}, {0.48, 0.99}, {0.6, 1}, {2.36, 1}, {2.72, -0.03}, {2.9, 0}}), sky = ramp(t, 0.36, 0.52) * (1 - ramp(t, 2.2, 2.4)), duck = hold(t, 2.5, 2.68, 2.76, 3.05), l = keys(t, {{0.3, 0}, {0.46, 26}, {1.36, 30}, {1.5, -8}, {2.2, -4}, {2.4, 0}});
      double b = 0;
      for (double c : {0.52, 0.84, 1.16, 1.6, 1.84}) b = max(b, hold(t, c, c + 0.05, c + 0.1, c + 0.22));
      guard(p, a, k, {.lean = -3 * sky - 4 * b, .crouch = 0.1 - 0.06 * b, .tip = 12 * b * k, .left = l, .up = 24 * sky + 10 * b});
      p.y -= 0.24 * duck;
      p.neck({.up = -14 * duck}).head({.up = 6 * duck});
      p.jaw(27 * b * k);
      p.turn("Tongue", -5 * b);
      p.tail({.up = 5 * b * k + 6 * duck});
      p.ears({.back = 10 * b - 8 * sky + 26 * duck});
      p.blink(max(0.35 * b, 0.4 * duck));
    }, {.into = "Idle", .marks = {{"call", 0.54}, {"down", 2.6}}}))},
    // what bites back is asked to bite first: a leap away from under it, and then it is bitten
    {"Strike", tidied(clip("Fight a snake", "fight", 3.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double low = hold(t, 0.02, 0.2, 2.9, 3.25), weave = keys(t, {{0.12, 0}, {0.34, 1}, {0.62, -1}, {0.86, 0.5}, {1, 0}}), back = hold(t, 0.94, 1.14, 1.34, 1.52), go = keys(t, {{1.36, 0}, {1.52, 1.06}, {1.7, 1}, {2.2, 0.72}, {2.75, 0.3}, {3.2, 0}});
      const double bite = hold(t, 1.5, 1.56, 2.5, 2.66), sh = bite * wave((t - 1.56) * 4.6) * hold(t, 1.62, 1.72, 2.25, 2.45), up = sin(PI * clamp((t - 0.96) / 0.34, 0, 1)), leap = sin(PI * clamp((t - 1.32) / 0.24, 0, 1)), brace = hold(t, 1.62, 1.85, 2.4, 2.7);
      p.y += -0.17 * low + 0.72 * up + 0.42 * leap - 0.1 * brace;
      p.z += -0.62 * back + 0.5 * go;
      p.x += 0.12 * weave;
      p.left += 8 * weave;
      p.up += 22 * back - 9 * leap - 3 * go;
      p.spine({.arch = 24 * back + 5 * low - 12 * leap + 9 * brace, .left = -11 * weave});
      // (both forefeet come down on it as the teeth do; then it hangs back in its heels and shakes)
      p.shift("F", {.out = 0.08 * low, .up = 0.8 * up + 0.5 * leap, .ahead = -0.62 * back + 0.5 * go + (0.34 * leap + 0.12 * brace)});
      p.shift("H", {.out = 0.08 * low, .up = 0.6 * up + 0.36 * leap, .ahead = (-0.62 * back + 0.5 * go) * 0.9 + (-0.24 * leap + 0.1 * brace)});
      p.leg("*", {.flat = 1 - 0.7 * max(up, leap), .curl = 40 * max(up, leap)});
      p.neck({.up = 5 * low + 20 * back - 14 * go - 10 * leap, .left = 13 * weave + 15 * sh}).head({.up = 10 * back - 8 * go, .left = -5 * weave + 24 * sh, .tilt = 9 * sh});
      p.jaw(9 * low * (1 - bite) + 36 * hold(t, 1.34, 1.46, 1.52, 1.58) + 7 * bite);
      p.ears({.back = 30 * low});
      p.tail({.up = 20 * low + 20 * back, .wave = 7, .at = t * 1.6});
      p.blink(max(0.3 * low, 0.7 * bite));
    }, {.into = "Idle", .marks = {{"dodge", 0.98}, {"hit", 1.54}}}))},
    // it is five in the morning and twelve of them have one blanket, which is each other
    {"Huddle", clip("Huddle up", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double wake = hold(t, 4.1, 4.4, 5.2, 5.9), n = 0.5 * wave(t * 9) * (1 - wake) * (0.6 + 0.4 * wave(u * 3)), snug = hold(t, 5.6, 6, 6.2, 6.7);
      p.roll -= 8 - 3 * wake + 2 * snug;
      squat(p, a, 1, 56 + 5 * wake);
      p.spine({.arch = 13 - 9 * wake + n, .left = 5});
      p.neck({.up = -12 + 24 * wake, .left = 12 - 8 * wake}).head({.up = -10 + 14 * wake + n, .left = 10 - 40 * hold(t, 4.45, 4.65, 5.05, 5.35), .tilt = -22 + 20 * wake});
      hands(p, a, 1, {.ahead = 0.3, .up = -0.46, .apart = 0.08, .curl = 62}, [&](int s) { return V3{0, 0.03 * s + 0.01 * n, 0}; });
      p.shift("H", {.out = -0.12, .splay = -14});
      p.tail({.sweep = 60, .wave = 2, .at = u});
      p.ears({.back = 6, .out = 14 * (1 - wake)});
      p.breathe(u * 3, 1.2);
      p.blink(max(0.94 * (1 - wake), blinks(t, 4.95)));
    })},
    // stiff in the leg, every hair on end, the tail a flagpole: twelve of these side by side are one large animal
    {"Threaten", clip("Bristle and bounce", "fight", 1.92, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double b = max(0.0, wave(t / 0.48 - 0.25)), h = 0.13 * b * b;
      p.y += 0.05 + h;
      p.shift("*", {.out = 0.04, .up = h});
      p.shift("F", {.ahead = 0.06 * wave(u)});
      p.spine({.arch = 26 - 5 * b, .left = 5 * wave(u)});
      p.up += 2 * b - 4;
      p.neck({.up = -20 + 5 * b, .left = 5 * wave(u)}).head({.up = 10, .left = 5 * wave(u + 0.1), .tilt = 5 * wave(u)});
      p.jaw(8 + 7 * b);
      p.tail({.up = 74 + 5 * b, .wave = 3, .at = u * 4});
      p.ears({.back = 26});
      p.blink(0.16);
    })},
    {"Call", call({.label = "Murmur to the others", .beats = {{0.25, 0.14}, {0.5, 0.12}, {0.95, 0.24}}, .gape = 10, .up = 7, .jerk = 2, .ears = -6, .end = 1.2})},
  });
  return all;
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
void helmet(Kit& k) {
  const auto c = k.crown();
  const double r = c.r, top = max(0.82, c.dome / r + 0.16);
  const Skin s = k.on("Head");
  const Mat4 m = c.m.clone().multiply(Mat4().makeRotationX(-0.07));
  const auto at = [&](double x, double y, double z) { return in(m, x * r, y * r, z * r); };
  const auto wide = [&](double y) { return 1.12 * sqrt(max(0.0, 1 - pow(clamp(y / top, 0, 1), 2.3))); };
  k.cap(c.at, r * 1.1);
  // a dish with a rolled edge, a little longer than it is wide
  List<V2> prof{{0.98, 0.02}, {1.34, -0.04}, {1.41, 0}, {1.38, 0.05}, {1.16, 0.13}};
  for (double f : {0.3, 0.45, 0.6, 0.74, 0.86, 0.95}) prof.push_back({wide(f * top), f * top});
  prof.push_back({0.001, top});
  turned(k, "steel", m, sized(prof, r), s, 34, [](Vec3& p) { p.z *= 1.07; });
  hoop(k, "steel", moved(m, 0, 0.005 * r, 0), 1.39 * r, 0.04 * r, s, 1.07);
  hoop(k, "strap", moved(m, 0, 0.2 * r, 0), 1.12 * r, 0.05 * r, s, 1.07);
  // the net: two families of cords that cross each other
  for (int g : {1, -1}) for (int i = 0; i < 9; i++) k.cord("net", filled(6, [&](int j) { const double f = j / 5.0, y = lerp(0.2, 0.97, f) * top, a = (i / 9.0) * TAU + g * f * 1.25, w = wide(y) * 1.012; return at(sin(a) * w, y + 0.012, cos(a) * w * 1.07); }), 0.017 * r, s, {.cols = 4});
  // what grows in it
  const auto grow = [&](double a, double y) { const double w = wide(y * top); return RingPoint{at(sin(a) * w, y * top, cos(a) * w * 1.07), Vec3(sin(a) * 0.8, 0.5 + y, cos(a) * 0.8).transformDirection(m)}; };
  struct Tuft { double a, y; int n; };
  for (const Tuft& e : {Tuft{0.9, 0.42, 5}, Tuft{2.6, 0.55, 5}, Tuft{4.1, 0.4, 5}, Tuft{5.5, 0.6, 4}}) for (int i = 0; i < e.n; i++) {
    const RingPoint g = grow(e.a, e.y);
    const double x = i - (e.n - 1) / 2.0;
    k.lock(g.p.clone().addScaledVector(g.n, -0.03 * r), g.n.clone().add(Vec3(0.3 * x * cos(e.a), 0.65, -0.3 * x * sin(e.a))), {.len = (0.78 - 0.1 * abs(x)) * r, .wide = 0.05 * r, .thick = 0.35, .droop = 0.35, .skin = s, .points = 5, .sink = i % 2 ? "straw" : "leaf", .belly = 0.35});
  }
  for (const V3& e : {V3{0.35, 0.5, 0.5}, V3{1.7, 0.42, 0.56}, V3{3.4, 0.45, 0.55}, V3{4.9, 0.5, 0.5}, V3{2.1, 0.8, 0.44}}) {
    const RingPoint g = grow(e[0], e[1]);
    for (double x : {-0.6, 0.6}) k.lock(g.p, g.n.clone().add(Vec3(x * cos(e[0]), 0.4, -x * sin(e[0]))), {.len = e[2] * r, .wide = 0.15 * r, .thick = 0.2, .droop = 0.3, .skin = s, .points = 6, .sink = "leaf", .belly = 0.5});
  }
  const RingPoint g = grow(0.62, 0.72);
  const Mat4 f = frameAt(g.p.clone().addScaledVector(g.n, 0.16 * r), g.n, UP);
  k.cord("leaf", {g.p, in(f, 0, 0, 0)}, 0.025 * r, s, {.cols = 5});
  plate(k, "flower", f, [&](double b) { return r * (0.13 + 0.12 * pow(abs(cos(b * 4)), 0.7)); }, 0.018 * r, s, {.dome = -0.03 * r, .cols = 48});
  k.bead("pollen", in(f, 0, 0.03 * r, 0), {0.085 * r, 0.05 * r, 0.085 * r}, s, {.rows = 6, .cols = 10});
  // the chin strap, buckled on the left
  const Build& e = made(k.traits);
  const List<RingPoint> w = k.strap("strap", e.h(0, 0.004, e.F.at[1] + 0.012), {0, -0.1, 1}, {.wide = 0.17 * r, .thick = 0.04 * r, .skin = [&](const Vec3&) { return s; }});
  buckle(k, "steel", w[int(round(w.size() * 0.27))], 0.12 * r, Vec3(0, -1, 0), s);
}

void whistle(Kit& k) {
  const Build& b = made(k.traits);
  const Skin s = k.on("Jaw");
  const double R = 0.0125 * b.hs;
  const Mat4 m = frameAt(b.h(0, b.F.lips[2] - 0.0015, b.z(1) + 0.004), {0, 1, 0.08});
  const auto at = [&](double x, double y, double d) { return in(m, x * R, y * R, d * R); };
  // the flat mouthpiece between its teeth, the drum before it, a slit on top
  sweep(k.sink("brass"), {at(0, 0.1, -1.1), at(0, 0.1, 0.4), at(0, 0.12, 1.5), at(0, 0.1, 2.3)}, [&](double f) { return Girth(R * lerp(0.62, 0.86, f), R * lerp(0.26, 0.5, f)); }, s, {.cols = 10, .caps = true, .up = UP});
  const Mat4 drum = frameAt(at(0, -0.42, 2.75), {1, 0, 0});
  turned(k, "brass", drum, mapped(List<V2>{{0.001, -0.84}, {0.96, -0.84}, {1.1, -0.74}, {1.1, 0.74}, {0.96, 0.84}, {0.001, 0.84}}, [&](const V2& e) { return V2{e[0] * R * 1.05, e[1] * R}; }), s, 24);
  for (double g : {0.9, -0.9}) hoop(k, "brass", moved(drum, 0, g * 0.86 * R, 0), R * 0.78, R * 0.1, s);
  pad(k, "dark", frameAt(at(0, 0.6, 1.75), {0, 1, 0.25}), {R * 0.6, R * 0.14, R * 0.27}, s, 0.6);
  hoop(k, "brass", frameAt(at(0, -0.75, 4.05), {0, 1, 0}), R * 0.34, R * 0.09, s);
  // a cord with a loop and two ends, short enough to run with
  k.cord("cord", {at(0, -0.8, 4.25), at(0.7, -1.9, 4.2), at(0.95, -3.2, 3.6), at(0.35, -3.9, 3.3), at(-0.3, -3.1, 3.5), at(-0.35, -1.9, 4.1), at(0, -0.8, 4.25)}, R * 0.13, s, {.cols = 6});
  for (int g : {1, -1}) {
    const Vec3 e = at(g * 0.5, -5.6, 2.9);
    k.cord("cord", {at(0.35, -3.9, 3.3), at(0.35 + g * 0.35, -4.7, 3.15), e}, R * 0.13, s, {.cols = 6});
    k.lock(e, {0.1 * g, -1, -0.1}, {.len = R * 1.1, .wide = R * 0.3, .thick = 0.9, .skin = s, .points = 5, .sink = "cord", .belly = 0.7});
  }
  k.bead("cord", at(0.35, -3.9, 3.3), R * 0.3, s, {.rows = 6, .cols = 8});
}

void binoculars(Kit& k) {
  const Anchor a = k.collar();
  const Vec3 z = a.ahead.clone().normalize();
  const double R = a.r * 0.27;
  constexpr int n = 28;
  const List<RingPoint> ring = k.ring(a.at, z, n);
  const Skin s = k.on("Chest");
  const V3 chest = k.j("Chest");
  // (as low on the breast as there is room above the ground: what is before the chest on four feet is under the chin on two)
  const Vec3 breast = *k.flesh.hit({0, chest[1], chest[2]}, {0, -1, 0.42}, 1, true), out = Vec3(0, -1, 0.42).normalize();
  const Vec3 way = z.clone().addScaledVector(out, -z.dot(out)).normalize();
  const Mat4 m = frameAt(breast.clone().addScaledVector(out, R * 1.02), way, out);
  const auto at = [&](double x, double y, double d) { return in(m, x * R, y * R, d * R); };
  k.press({at(-1, -1.6, -1), at(1, -1.6, -1), at(-1, 0, -1), at(1, 0, -1), at(-1, 1.4, -1), at(1, 1.4, -1)}, R * 1.5);
  k.strap("strap", a.at, z, {.wide = a.r * 0.13, .thick = a.r * 0.035, .arc = V2{-138, 138}, .skin = k.trunkAt});
  k.sides([&](int g) {
    const RingPoint& e = ring[g > 0 ? 10 : n - 10];
    List<Vec3> line{e.p.clone().addScaledVector(e.n, 0.004)};
    for (double f : {0.3, 0.55, 0.8}) {
      const auto q = k.flesh.onto(e.p.clone().lerp(at(g * 1.3, 0.8, -0.3), f), true);
      line.push_back(q.p.clone().addScaledVector(q.n, 0.006));
    }
    line.push_back(at(g * 1.5, 0.75, 0));
    k.cord("strap", line, Girth(a.r * 0.06, a.r * 0.022), k.trunkAt, {.up = e.n});
  });
  for (int g : {1, -1}) {
    const Mat4 t = moved(m, g * 0.98 * R, 0, 0);
    turned(k, "body", t, sized({{0.001, -1.75}, {0.88, -1.75}, {0.98, -1.6}, {0.98, -0.7}, {0.72, 0.1}, {0.72, 1.0}, {0.001, 1.0}}, R), s, 20);
    turned(k, "rubber", t, sized({{0.6, 0.95}, {0.6, 1.3}, {0.76, 1.5}, {0.76, 1.72}, {0.5, 1.74}, {0.4, 1.55}}, R), s, 18);
    for (double y : {-1.62, -0.72, 0.98}) hoop(k, "brass", moved(t, 0, y * R, 0), R * (y < 0 ? 0.97 : 0.7), R * 0.085, s);
    k.bead("lens", in(t, 0, -1.72 * R, 0), R * 0.8, s, {.rows = 8, .cols = 14, .warp = [&](Vec3& p) { p.addScaledVector(way, -0.72 * p.dot(way)); }});
    k.bead("lens", in(t, 0, 1.6 * R, 0), R * 0.5, s, {.rows = 6, .cols = 10, .warp = [&](Vec3& p) { p.addScaledVector(way, -0.75 * p.dot(way)); }});
  }
  // the bridge between them, and the wheel that is always turned the wrong way
  for (double y : {-0.55, 0.62}) pad(k, "brass", moved(m, 0, y * R, 0.05 * R), {R * 0.5, R * 0.17, R * 0.3}, s, 0.6);
  turned(k, "rubber", moved(m, 0, 0.02 * R, 0.18 * R), sized({{0.001, -0.34}, {0.42, -0.34}, {0.42, 0.34}, {0.001, 0.34}}, R), s, 20, [](Vec3& p, double b) { const double f = 1 + 0.07 * cos(b * 10); p.x *= f; p.z *= f; });
}

void sash(Kit& k) {
  const double r = k.need("girth").r;
  const V3 b0 = k.j("Body"), way{0.95, 0, 1};
  const Vec3 at(0, b0[1] - 0.02, b0[2] + 0.012), dir = Vec3(way).normalize();
  const List<RingPoint> out = k.strap("sash", at, way, {.wide = r * 0.5, .thick = r * 0.05, .cols = 40, .skin = k.trunkAt, .lie = true});
  for (int e : {-1, 1}) k.strap("edge", at.clone().addScaledVector(dir, e * r * 0.2), way, {.wide = r * 0.07, .thick = r * 0.05, .off = r * 0.055, .cols = 40, .skin = k.trunkAt, .lie = true});
  struct Place { Skin s; Mat4 m; };
  const auto place = [&](double f, double lift) { const RingPoint& q = out[int(round(f * out.size())) % out.size()]; return Place{k.trunkAt(q.p), frameAt(q.p.clone().addScaledVector(q.n, lift * r), q.n, dir)}; };
  // the badge where everybody sees it who is looked at: a sun with an eye in it
  const Place b = place(0.385, 0.03);
  const double R = r * 0.3;
  plate(k, "badge", b.m, [&](double a) { return R * (0.8 + 0.2 * cos(a * 11)); }, R * 0.09, b.s, {.dome = R * 0.1, .cols = 88});
  plate(k, "enamel", moved(b.m, 0, R * 0.13, 0), [&](double) { return R * 0.56; }, R * 0.06, b.s, {.dome = R * 0.07, .cols = 26});
  plate(k, "edge", moved(b.m, 0, R * 0.235, 0), [&](double a) { return R * (0.18 + 0.26 * pow(abs(cos(a)), 1.4)); }, R * 0.02, b.s, {.dome = R * 0.03, .cols = 30});
  k.bead("enamel", in(b.m, 0, R * 0.27, 0), {R * 0.15, R * 0.05, R * 0.15}, b.s, {.rows = 6, .cols = 12});
  hoop(k, "badge", moved(b.m, 0, R * 0.15, 0), R * 0.58, R * 0.05, b.s);
  // the notebook behind it on its left flank, stuck under the sash
  const Place c = place(0.21, 0.1);
  const double w = r * 0.3;
  const auto on = [&](double x, double y, double z) { return in(c.m, x * w, y * w, z * w); };
  const auto box = [&](std::string_view ch, double x, double y, double z, const V3& q) { pad(k, ch, moved(c.m, x * w, y * w, z * w), {q[0] * w, q[1] * w, q[2] * w}, c.s, 0.82); };
  k.press({on(-0.8, 0, -0.6), on(0.8, 0, -0.6), on(-0.8, 0, 0.6), on(0.8, 0, 0.6), on(0, 0, 0)}, w);
  box("paper", 0, 0.02, 0.02, {0.92, 0.13, 0.68});
  box("book", 0, 0.16, 0, {1, 0.045, 0.74});
  box("book", 0, -0.13, 0, {1, 0.045, 0.74});
  for (double x : {-0.6, -0.2, 0.2, 0.6}) hoop(k, "badge", moved(c.m, x * w, 0.02 * w, -0.78 * w).multiply(Mat4().makeRotationZ(PI / 2)), w * 0.2, w * 0.035, c.s);
  k.cord("edge", {on(-0.98, 0.21, 0.42), on(0, 0.235, 0.42), on(0.98, 0.21, 0.42)}, w * 0.045, c.s, {.cols = 5});
  // and the pencil, chewed at one end
  const Vec3 p0 = on(-0.95, 0.3, -0.1), p1 = on(0.7, 0.32, 0.12), d = p1.clone().sub(p0).normalize();
  k.cord("pencil", {p0, p0.clone().lerp(p1, 0.5), p1}, w * 0.085, c.s, {.cols = 6});
  k.spike("paper", {p1, p1.clone().addScaledVector(d, w * 0.16), p1.clone().addScaledVector(d, w * 0.32)}, w * 0.085, c.s, {.cols = 6, .steps = 3});
  k.bead("sash", p0, w * 0.1, c.s, {.rows = 5, .cols = 8});
}

void radio(Kit& k) {
  const Anchor a = k.need("saddle");
  const Skin s = k.trunkAt(a.at);
  const double r = a.r, z0 = a.at.z - r * 0.1, L = r * 0.82;
  const auto middle = [&](double z) {
    const double y = k.j("Body")[1];
    const auto t = k.flesh.hit({0, y, z}, {0, 1, 0}, 1, true);
    const auto b = k.flesh.hit({0, y, z}, {0, -1, 0}, 1, true);
    return V3{0, (t->y + b->y) / 2, z};
  };
  const auto at = [&](double x, double y, double z) { return Vec3(x * r, a.at.y + y * r, z0 + z * L); };
  const auto box = [&](std::string_view ch, double x, double y, double z, const V3& q, double square = 0.82) { pad(k, ch, Mat4().makeTranslation(at(x, y, z)), {q[0] * r, q[1] * r, q[2] * L}, s, square); };
  for (double f : {0.6, -0.6}) {
    const List<RingPoint> l = k.strap("strap", middle(z0 + f * L), {0, 0, 1}, {.wide = r * 0.17, .thick = r * 0.05, .skin = k.trunkAt});
    const RingPoint& q = l[int(round(l.size() * 0.28))];
    buckle(k, "metal", q, r * 0.12, Vec3(0, -1, 0), k.trunkAt(q.p));
  }
  List<Vec3> under;
  for (double z : {-0.8, 0.0, 0.8}) for (double x : {-0.5, 0.0, 0.5}) under.push_back(at(x, 0, z));
  k.press(under, r * 0.4);
  box("strap", 0, 0.06, 0, {0.62, 0.12, 0.98}, 0.7);
  box("box", 0, 0.46, 0, {0.58, 0.38, 0.95});
  for (double z : {-0.94, 0.94}) box("dark", 0, 0.46, z, {0.61, 0.41, 0.09}, 0.85);
  // its face is on the left: a dial, two knobs, a lamp, and slots to rustle out of
  const Mat4 F = frameAt(at(0.585, 0.46, 0), {1, 0, 0}, UP);
  const auto f = [&](double y, double z, double d = 0) { return in(F, -z * L, d * r, y * r); };
  turned(k, "metal", frameAt(f(0.12, 0.42), {1, 0, 0}), sized({{0.001, -0.02}, {0.2, -0.02}, {0.215, 0.045}, {0.17, 0.05}, {0.16, 0.025}, {0.001, 0.025}}, r), s, 22);
  k.cord("flag", {f(0.12, 0.42, 0.04), f(0.24, 0.5, 0.045)}, r * 0.014, s, {.cols = 5});
  for (double z : {0.0, -0.3}) turned(k, "dark", frameAt(f(0.17, z), {1, 0, 0}), sized({{0.001, -0.02}, {0.095, -0.02}, {0.085, 0.1}, {0.001, 0.1}}, r), s, 14, [](Vec3& p, double b) { const double q = 1 + 0.08 * cos(b * 7); p.x *= q; p.z *= q; });
  k.bead("lamp", f(0.18, -0.6, 0.01), {r * 0.05, r * 0.06, r * 0.06}, s, {.rows = 6, .cols = 10});
  for (double y : {-0.08, -0.16, -0.24}) k.cord("dark", {f(y, 0.62, 0.005), f(y, -0.1, 0.008)}, r * 0.022, s, {.cols = 5});
  // the receiver on top, in its fork, with a curly cord
  constexpr double T = 0.98;
  k.cord("dark", {at(-0.12, T, -0.62), at(-0.12, T + 0.1, -0.3), at(-0.12, T + 0.12, 0), at(-0.12, T + 0.1, 0.3), at(-0.12, T, 0.62)}, r * 0.075, s, {.cols = 8});
  for (double z : {-0.62, 0.62}) turned(k, "dark", Mat4().makeTranslation(at(-0.12, T - 0.1, z)), sized({{0.001, -0.02}, {0.17, -0.02}, {0.19, 0.06}, {0.1, 0.16}, {0.001, 0.17}}, r), s, 16);
  k.cord("dark", filled(36, [&](int i) { const double e = i / 35.0, b = e * TAU * 6.5; return at(-0.3 - 0.36 * sin(PI * e * 0.6), T - 0.08 - 0.62 * e + 0.055 * cos(b), lerp(0.6, 0.2, e) + 0.075 * sin(b)); }), r * 0.02, s, {.cols = 5});
  // the aerial: it stands up whether the animal does or not, and has a pennant so that somebody comes when it bends
  const Vec3 foot = at(0.36, 0.8, 0.72), up = Vec3(0.05, 0.86, 0.5).normalize();
  const auto P = [&](double l, double bend = 0) { return Vec3(foot.clone().addScaledVector(up, l * r).add(Vec3(0, 0, -bend * r))); };
  turned(k, "metal", frameAt(foot, up), sized({{0.001, -0.05}, {0.09, -0.05}, {0.09, 0.06}, {0.05, 0.2}, {0.001, 0.2}}, r), s, 12);
  k.cord("metal", {P(0), P(0.9), P(1.8, 0.05), P(2.6, 0.16)}, [&](double e) { return Girth(r * lerp(0.026, 0.011, e)); }, s, {.cols = 6});
  k.bead("flag", P(2.6, 0.16), r * 0.05, s, {.rows = 6, .cols = 8});
  const Vec3 back = Vec3(0, -0.42, -1).normalize(), a0 = P(2.5, 0.145), a1 = P(1.9, 0.07), down = a1.clone().sub(a0);
  k.cloth("flag", filled(9, [&](int i) {
    const double v = i / 8.0, high = 1 - 0.94 * v;
    const Vec3 c = a0.clone().lerp(a1, 0.5).addScaledVector(back, v * 1.05 * r).add(Vec3(0.08 * r * sin(v * 5.5), 0, 0));
    return mapped(List<double>{0, 0.33, 0.67, 1}, [&](double e) { return Vec3(c.clone().addScaledVector(down, (e - 0.5) * high)); });
  }), {.thick = r * 0.022, .even = 0, .skin = [&](const Vec3&) { return s; }, .press = false});
}

void signal(Kit& k) {
  const auto t = k.tail(0.8);
  const Skin s = t.skin;
  constexpr double H = 0.17, W = 0.105;
  const Vec3 up = UP.clone().addScaledVector(t.d, -0.25 * t.d.y).normalize(), o = t.p.clone().add(Vec3(t.r + 0.004, 0, 0)), back = t.d.clone().addScaledVector(up, -t.d.dot(up)).normalize();
  const auto P = [&](double y) { return Vec3(o.clone().addScaledVector(up, y * H)); };
  const auto skin = [&](const Vec3&) { return s; };
  // a stick bound to the tail with string, a knob on it, and the cloth in two halves, corner to corner
  k.cord("wood", {P(-0.1), P(0.5), P(1.06)}, 0.0042, s, {.cols = 7});
  k.bead("brass", P(1.08), 0.0078, s, {.rows = 7, .cols = 10});
  for (double e : {-0.013, -0.004, 0.005, 0.014}) k.strap("tie", t.p.clone().addScaledVector(t.d, e), t.d, {.wide = 0.0066, .thick = 0.0034, .off = [&](const Vec3& p) { return p.x > t.p.x + t.r * 0.6 ? 0.008 : 0.001; }, .cols = 14, .round = true, .skin = skin, .of = t.of});
  const auto at = [&](double u, double v) { return Vec3(P(lerp(0.36, 1, v)).addScaledVector(back, u * W).add(Vec3(0.011 * sin(u * 6.2 + v * 0.8) * min(1.0, u * 3), -0.012 * u * u, 0))); };
  for (bool half : {false, true}) k.cloth(half ? "yellow" : "red", filled(9, [&](int j) {
    const double v = j / 8.0, c = clamp(1 - v, 0.015, 0.985);
    return mapped(List<double>{0, 0.2, 0.4, 0.6, 0.8, 1}, [&](double f) { return at(half ? lerp(c, 1, f) : lerp(0, c, f), v); });
  }), {.thick = 0.0028, .even = 0, .skin = skin, .press = false});
  for (double v : {0.04, 0.96}) hoop(k, "brass", frameAt(at(0.0, v), up), 0.0062, 0.0014, s);
}

List<WearDef> wardrobe() {
  return {
    {.id = "meerkat-helmet", .label = "Lookout's helmet", .about = "With a net on it and a bush in the net. From a distance it is a bush that looks about.", .slot = "head",
     .channels = {{"steel", {"metal", "#6f7a52"}}, {"net", {"braid", "#3f4630"}}, {"strap", {"leather", "#7a5230"}}, {"straw", {"cloth", "#c9b25a"}}, {"leaf", {"cloth", "#6d9a45"}}, {"flower", {"cloth", "#f4f0e2"}}, {"pollen", {"plastic", "#e8a530"}}}, .build = helmet},
    {.id = "meerkat-whistle", .label = "Whistle", .about = "For the alarm, when there is no breath left to shout with. The pea in it is a real one.", .slot = "face",
     .channels = {{"brass", {"metal", "#d6a63c"}}, {"dark", {"rubber", "#2a211c"}}, {"cord", {"braid", "#c23b32"}}}, .build = whistle},
    {.id = "meerkat-binoculars", .label = "Binoculars", .about = "Found at the edge of a road. The eagle is now twice as large, which nobody had wished for.", .slot = "neck",
     .channels = {{"strap", {"braid", "#8a5a34"}}, {"body", {"leather", "#3a3f3a"}}, {"brass", {"metal", "#c79a4a"}}, {"rubber", {"rubber", "#211f22"}}, {"lens", {"glass", "#8fd0c4", 0.85}}}, .build = binoculars},
    {.id = "meerkat-sash", .label = "Sash of the watch", .about = "First watch, second watch, dinner watch. With a badge, a notebook and a pencil on a string.", .slot = "body",
     .channels = {{"sash", {"cloth", "#d9542f"}}, {"edge", {"cloth", "#f4e3b8"}}, {"badge", {"metal", "#dcae44"}}, {"enamel", {"plastic", "#2f6a78"}}, {"book", {"leather", "#3d4f6b"}}, {"paper", {"cloth", "#f5efdd"}}, {"pencil", {"plastic", "#e8b632"}}}, .build = sash},
    {.id = "meerkat-radio", .label = "Field radio", .about = "Hill to burrow, hill to burrow, come in. The burrow is asleep.", .slot = "back",
     .channels = {{"box", {"plastic", "#66754a"}}, {"dark", {"plastic", "#2d3228"}}, {"strap", {"braid", "#4c4531"}}, {"metal", {"metal", "#c9c8bf"}}, {"lamp", {"glow", "#ffb03a"}}, {"flag", {"cloth", "#e4572e"}}}, .build = radio},
    {.id = "meerkat-signal", .label = "Signal flag", .about = "Held up: eagle. Held down: snake. Waved about: it is so nice of you to come.", .slot = "tail",
     .channels = {{"wood", {"leather", "#c89a5e"}}, {"tie", {"braid", "#8a4a34"}}, {"red", {"cloth", "#d23c32"}}, {"yellow", {"cloth", "#f3c53d"}}, {"brass", {"metal", "#c9a04a"}}}, .build = signal},
  };
}

SpeciesDef meerkat() {
  return {
    .id = "meerkat",
    .label = "Meerkat",
    .about = "Somebody has to stand up straight and look. The mongooses, its cousins, look too, but lying down.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 0.5,
    .sliders = sliders(),
    .options = {{"face", {"Face", {"meerkat", "mongoose", "genet"}}}, {"frame", {"Frame", {"sentry", "stalker"}}}, {"tail", {"Tail", {"whip", "cone", "plume"}}}},
    .patterns = {"meerkat", "banded", "yellow", "grizzled", "genet", "plain"},
    .colors = {{"coat", "#c4a37a"}, {"dark", "#4a3325"}, {"light", "#f3e6cd"}, {"tan", "#dcc199"}, {"eyes", "#5a3218"}, {"nose", "#2f2320"}, {"earIn", "#5a4034"}, {"mouth", "#b4565a"}, {"paws", "#c9a98a"}, {"claws", "#3f342d"}, {"whisker", "#4a3a30"}},
    .breeds = {
      {"meerkat", {.label = "Meerkat", .about = "Dark glasses of its own, a belly that is a solar panel, and duty at ten.", .body = {{"fur", 0.55}, {"bulk", 1.02}, {"claws", 1.35}}}},
      {"sentinel", {.label = "Sentinel", .about = "Long, lean and always the one on the termite hill. Has not sat down since spring.", .size = 1.1, .body = {{"fur", 0.5}, {"bulk", 0.84}, {"legs", 1.14}, {"trunk", 1.12}, {"neck", 1.35}, {"head", 0.94}, {"eyes", 1.12}, {"claws", 1.4}, {"tail", 1.08}}, .colors = {{"coat", "#a3917a"}, {"dark", "#33271f"}, {"light", "#ece2d0"}, {"tan", "#c6b496"}, {"eyes", "#7a4a20"}},
        .clips = {{"Call", call({.label = "Sing the watchman's song", .beats = beats(6, 0.3, 0.46, 0.2), .gape = 13, .up = 24, .jerk = 3, .ears = -8, .end = 2.8})}}}},
      {"pup", {.label = "Pup", .about = "Three weeks old. Falls asleep standing, and then falls.", .size = 0.55, .body = {{"legs", 0.8}, {"trunk", 0.82}, {"neck", 0.66}, {"head", 1.36}, {"muzzle", 0.72}, {"ears", 0.9}, {"eyes", 1.25}, {"bulk", 1.12}, {"paws", 1.15}, {"claws", 0.7}, {"tail", 0.76}, {"fur", 1.05}, {"cheeks", 1.15}}, .colors = {{"coat", "#cbb08c"}, {"dark", "#6a4c38"}, {"light", "#f8efdc"}, {"tan", "#e2ccaa"}},
        .clips = {{"Call", call({.label = "Beg until somebody gives in", .beats = beats(9, 0.2, 0.19, 0.14), .gape = 24, .up = 26, .jerk = 5, .shake = 2, .end = 1.85})}}}},
      {"banded", {.label = "Banded mongoose", .about = "Twelve stripes, forty relations, and a snake does not stop for either.", .size = 1.18, .body = {{"fur", 0.8}, {"bulk", 1.16}, {"claws", 1.5}, {"muzzle", 0.96}, {"tail", 0.92}, {"brush", 0.75}}, .options = {{"face", "mongoose"}, {"frame", "stalker"}, {"tail", "cone"}}, .pattern = "banded", .colors = {{"coat", "#8b7a66"}, {"dark", "#2c231e"}, {"light", "#cdbda0"}, {"tan", "#a8947a"}, {"eyes", "#7a3a18"}, {"nose", "#3a2a26"}, {"paws", "#3a2e28"}, {"claws", "#2c241f"}, {"earIn", "#8a6a58"}},
        .clips = {{"Call", call({.label = "Churr", .beats = {{0.25, 0.9}, {1.25, 0.3}}, .gape = 14, .up = -5, .jerk = 2, .shake = 2.2, .ears = 10, .end = 1.6})}}}},
      {"yellow", {.label = "Yellow mongoose", .about = "The colour of the road, down to the white dot at the end of its tail.", .size = 1, .body = {{"fur", 0.95}, {"bulk", 0.94}, {"ears", 1.15}, {"brush", 1.2}, {"muzzle", 0.94}}, .options = {{"face", "mongoose"}, {"frame", "stalker"}, {"tail", "cone"}}, .pattern = "yellow", .colors = {{"coat", "#cf9445"}, {"dark", "#8a5a2a"}, {"light", "#fbf0da"}, {"tan", "#e6b76c"}, {"eyes", "#c0702a"}, {"nose", "#4a322a"}, {"paws", "#e8c896"}, {"claws", "#4a3a2e"}, {"earIn", "#d9a878"}},
        .clips = {{"Call", call({.label = "Purr and bark once", .beats = {{0.25, 0.8}, {1.3, 0.16}}, .gape = 17, .up = 5, .jerk = 5, .shake = 1, .end = 1.5})}}}},
      {"dwarf", {.label = "Dwarf mongoose", .about = "Fits into a coat pocket, lives in a chimney of clay, and is in charge there.", .size = 0.62, .body = {{"fur", 0.6}, {"legs", 0.82}, {"trunk", 0.86}, {"head", 1.16}, {"muzzle", 0.78}, {"eyes", 1.2}, {"bulk", 1.04}, {"tail", 0.78}, {"brush", 0.55}, {"ears", 0.92}}, .options = {{"face", "mongoose"}, {"frame", "stalker"}, {"tail", "cone"}}, .pattern = "grizzled", .colors = {{"coat", "#6e4430"}, {"dark", "#33201a"}, {"light", "#a87a58"}, {"tan", "#8f5c40"}, {"eyes", "#8a4218"}, {"nose", "#5a3a34"}, {"paws", "#3a2620"}, {"claws", "#2a1f1a"}, {"earIn", "#8a5a48"}},
        .clips = {{"Call", call({.label = "Tchee!", .beats = {{0.3, 0.1}, {0.46, 0.42}}, .gape = 27, .up = 18, .jerk = 7, .ears = 12, .end = 0.95})}}}},
      {"grey", {.label = "Grey mongoose", .about = "Salt, pepper, and quicker than a cobra by one tenth of a second. That is enough.", .size = 1.3, .body = {{"fur", 1.2}, {"trunk", 1.12}, {"bulk", 0.96}, {"brush", 1.3}, {"tail", 1.12}, {"claws", 1.1}, {"muzzle", 1.06}}, .options = {{"face", "mongoose"}, {"frame", "stalker"}, {"tail", "cone"}}, .pattern = "grizzled", .colors = {{"coat", "#8d8a80"}, {"dark", "#3e3a36"}, {"light", "#e6e0d0"}, {"tan", "#a8653f"}, {"eyes", "#b0401e"}, {"nose", "#7a4a3e"}, {"paws", "#4a3a32"}, {"claws", "#2f2824"}, {"earIn", "#b08468"}},
        .clips = {{"Call", call({.label = "Giggle and grumble", .beats = listOf<V2>(beats(5, 0.25, 0.13, 0.09), V2{1.05, 0.7}), .gape = 20, .up = -8, .jerk = 3, .shake = 2.6, .ears = 20, .end = 1.8})}}}},
      {"genet", {.label = "Genet", .about = "Not a cat, not a mongoose, and at home on the shelf before you have turned round.", .size = 1.35, .body = {{"fur", 0.55}, {"trunk", 1.14}, {"legs", 1.06}, {"bulk", 0.8}, {"neck", 1.2}, {"claws", 0.6}, {"head", 0.98}, {"brush", 1}, {"eyes", 1.08}}, .options = {{"face", "genet"}, {"frame", "stalker"}, {"tail", "plume"}}, .pattern = "genet", .colors = {{"coat", "#cdbb98"}, {"dark", "#33261f"}, {"light", "#f7efdf"}, {"tan", "#b08a58"}, {"eyes", "#8a5a1c"}, {"nose", "#4a3230"}, {"paws", "#c9b08a"}, {"claws", "#e0d4bc"}, {"earIn", "#d9ab94"}, {"whisker", "#f7f0e4"}},
        .clips = {{"Call", call({.label = "Hiccup in the dark", .beats = {{0.35, 0.12}, {0.75, 0.12}, {1.35, 0.14}}, .gape = 19, .up = 10, .jerk = 8, .ears = 4, .end = 1.55})}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = PROWL_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.09 ? 2.0 : 1.0; },
    .manner = {.neck = 3, .head = -3, .tail = 0, .tailRun = 46, .wag = 3, .wagRate = 0.3, .graze = 52, .low = true, .tempo = 1.15},
    .gaits = {
      {"walk", {.sway = 0.035, .roll = 3, .bend = 7}},
      {"trot", {.time = 0.9, .stride = 2, .flex = {55, 18}, .curl = 44, .roll = 2.4, .bend = 4}},
      {"slink", {.time = 0.85, .stride = 1.7, .ahead = {0.05, -0.12}, .carry = -0.24}},
      {"canter", {.time = 0.9, .stride = 2.6, .flex = {55, 22}, .curl = 44, .arch = {.much = 16, .at = 0}}},
      {"gallop", {.time = 0.8, .stride = 3.6, .flex = {50, 28}, .curl = 46, .bob = {.much = 0.12, .times = 1, .at = 0.88}, .arch = {.much = 26, .at = 0.93}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_meerkat() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::meerkat());
}
}  // namespace fx
