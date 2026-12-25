#include "../../core/builder.h"
#include "../../core/math.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../rodents.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace rodents;
using hoppers::boxed, hoppers::stitches, hoppers::tape, hoppers::turned;

/** Thicker in the middle: from `a` at both ends of a tail to `b`; `at` under 1 brings the thick of it nearer to the root. */
double swell(double f, double a, double b, double at = 0.5) { return a + (b - a) * sin(PI * pow(clamp(f, 0, 1), at)); }
/** (All of them have as many bones, so that one clip moves them all.) */
TailForm tailForm(const Traits& t) {
  const double w = t.body["bush"];
  const Str& kind = t.options["tail"];
  if (kind == "brush") return {
    .line = {{0.15, -0.318}, {0.163, -0.375}, {0.205, -0.42}, {0.265, -0.444}, {0.325, -0.452}, {0.385, -0.452}, {0.445, -0.455}, {0.5, -0.468}, {0.55, -0.492}, {0.592, -0.526}},
    .r = [w](double f) { return V2{swell(f, 0.014, 0.034) * w, swell(f, 0.013, 0.027) * w}; },
    .kind = "fur", .hair = [](double f) { return 0.03 + 0.038 * sin(PI * min(1.0, 0.2 + 0.7 * f)); }, .rise = 0.42,
  };
  if (kind == "short") return {
    .line = {{0.142, -0.318}, {0.136, -0.35}, {0.128, -0.382}, {0.12, -0.414}, {0.113, -0.446}, {0.107, -0.478}, {0.102, -0.51}, {0.098, -0.542}, {0.095, -0.574}, {0.093, -0.606}},
    .r = [w](double f) { return V2{swell(f, 0.014, 0.027, 0.7) * w, swell(f, 0.014, 0.023, 0.7) * w}; },
    .kind = "fur", .hair = [](double f) { return 0.03 + 0.03 * f; }, .rise = 0.36,
  };
  if (kind == "flat") return {
    .line = {{0.15, -0.318}, {0.136, -0.376}, {0.118, -0.434}, {0.104, -0.494}, {0.096, -0.556}, {0.094, -0.618}, {0.098, -0.68}, {0.107, -0.742}, {0.12, -0.802}, {0.137, -0.86}},
    .r = [w](double f) { return V2{swell(f, 0.012, 0.045, 0.62) * w, swell(f, 0.011, 0.015) * w}; },
    .kind = "fur", .hair = [](double f) { return 0.022 + 0.02 * sin(PI * min(1.0, 0.15 + 0.8 * f)); }, .rise = 0.34,
  };
  if (kind == "paddle") return {
    .line = {{0.13, -0.318}, {0.103, -0.365}, {0.075, -0.412}, {0.053, -0.464}, {0.04, -0.519}, {0.034, -0.575}, {0.032, -0.631}, {0.032, -0.687}, {0.034, -0.742}, {0.037, -0.795}},
    .r = [w](double f) {
      const double blade = lerp(0.046, 0.108, sin((PI / 2) * clamp((f - 0.24) / 0.4, 0, 1))) * (f > 0.72 ? sqrt(max(0.06, 1 - pow((f - 0.72) / 0.3, 2))) : 1);
      return V2{(f < 0.24 ? 0.046 : blade) * w, lerp(0.045, 0.0165, clamp(f / 0.35, 0, 1)) - 0.004 * f};
    },
    .kind = "paddle",
  };
  return {
    .line = {{0.158, -0.318}, {0.17, -0.39}, {0.228, -0.45}, {0.314, -0.478}, {0.405, -0.472}, {0.492, -0.447}, {0.578, -0.436}, {0.655, -0.46}, {0.705, -0.52}, {0.712, -0.592}},
    .r = [w](double f) { return V2{swell(f, 0.024, 0.075, 0.6) * w, swell(f, 0.022, 0.058, 0.6) * w}; },
    .kind = "fur", .hair = [w](double f) { return (0.045 + 0.085 * sin(PI * min(1.0, 0.12 + 0.7 * f))) * w; }, .rise = 0.46,
  };
}
/** A squirrel's bones as it stands about: 1 unit = 30 cm. Longer in the body and the thigh than a mouse, its tail in an S over its back. */
const RodentForm& SQUIRREL() {
  static const RodentForm form{
    .id = "squirrel",
    .joints = {
      .body = {0.244, -0.02}, .loin = {0.266, -0.125}, .hips = {0.2, -0.228}, .chest = {0.214, 0.088},
      .neck = {{0.246, 0.14}, {0.27, 0.164}}, .head = {0.292, 0.182}, .jaw = {0.29, 0.245},
      .fore = {.x = 0.052, .foot = 0.055, .blade = {0.254, 0.062}, .shoulder = {0.186, 0.142}, .elbow = {0.124, 0.076}, .wrist = {0.044, 0.116}, .ball = {0.018, 0.142}},
      .hind = {.x = 0.084, .foot = 0.092, .hip = {0.192, -0.21}, .knee = {0.15, -0.012}, .hock = {0.032, -0.216}, .ball = {0.018, -0.044}},
    },
    .head = 1.42,
    .tail = tailForm,
    .more = [](Skel& s, const Traits& t) {
      if (t.options["sail"] != "yes") return;
      // three bones along each flank, that lift the edge of the skin out
      const double w = t.body["bulk"];
      const V3 body = s.j("Body"), chest = s.j("Chest"), waist = s.j("Waist");
      s.pair("SailA", "Ribs", {0.098 * w, chest[1] - 0.055, chest[2] - 0.045});
      s.pair("SailB", "Body", {0.113 * w, body[1] - 0.062, lerp(chest[2], waist[2], 0.5) - 0.015});
      s.pair("SailC", "Waist", {0.11 * w, waist[1] - 0.062, waist[2] + 0.02});
    },
  };
  return form;
}

/** A line that is at its points when it is asked for whole numbers, and not by its length. */
Fn<Vec3(double q)> through(const List<Vec3>& pts) {
  List<double> run{0};
  for (size_t i = 1; i < pts.size(); i++) run.push_back(run[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return [c = curve(pts), run](double q) {
    const int n = min(int(run.size()) - 2, int(floor(q)));
    return Vec3(c(lerp(run[n], run[n + 1], q - n) / run.back()));
  };
}
/** The skin between the wrists and the ankles: a frill along the flank as it stands, thrown wide by its bones in the air. */
void sail(Kit& k) {
  if (k.opt("sail") != "yes") return;
  constexpr int R = 27, C = 7;
  k.sides([&](int s, const Str& side) {
    const auto at = [&](const char* name, double x, double y, double z) { const V3 j = k.j(side + name); return Vec3(j[0] + x * s, j[1] + y, j[2] + z); };
    static const List<Str> bones{"Hand", "SailA", "SailB", "SailC", "Foot"};
    const auto root = through({at("UpperArm", 0.012, 0.0, -0.012), at("SailA", -0.006, 0.012, 0), at("SailB", -0.006, 0.014, 0), at("SailC", -0.004, 0.012, 0), at("Thigh", 0.03, 0.004, -0.045)});
    const auto rim = through({at("Hand", 0.012, 0.006, -0.008), at("SailA", 0.008, -0.036, -0.004), at("SailB", 0.01, -0.034, 0), at("SailC", 0.01, -0.036, 0), at("Foot", 0.012, 0.012, 0.004)});
    for (int face : {1, -1}) {
      Floats P(R * C * 3), H(P.size());
      List<Skin> skins;
      for (int i = 0; i < R; i++) {
        const double q = (i / (R - 1.0)) * 4;
        const Vec3 a = root(q), b = rim(q);
        const int n = min(3, int(floor(q)));
        const double f = q - n, m = lerp(f, f * f * (3 - 2 * f), 0.6);
        const Skin inner = k.skinAt(a), outer = k.skel.skin({{side + bones[n], 1 - m}, {side + bones[n + 1], m}});
        for (int j = 0; j < C; j++) {
          const double v = j / (C - 1.0), limb = max(0.0, 1 - min(q, 4 - q)), w = lerp(min(1.0, v * 2.2), v, limb);
          const Vec3 p = a.clone().lerp(b, v);
          Skin mixed = inner;
          for (size_t e = 0; e < mixed.size(); e++) mixed[e] = float(lerp(inner[e], outer[e], w));
          // (a bow of loose skin in the middle of it, and the two faces a hair apart)
          Vec3(p.x + s * (0.007 * sin(PI * v) + face * 0.0022 * (v < 1 ? 1 : 0.2)), p.y, p.z).toArray(P, (i * C + j) * 3);
          Vec3(s * face, 0, 0).toArray(H, (i * C + j) * 3);
          skins.push_back(mixed);
        }
      }
      k.coat(face > 0 ? "sail" : "under", [&](Sink& sink) { addGrid(sink, R, C, P, [&](int i, int j) -> const Skin& { return skins[i * C + j]; }, {.hint = &H}); });
    }
  });
}

// ---- the coat ---------------------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Colors& c, const Traits& t) {
  const Where W = whereOf(p, t);
  const Notes& N = W.N;
  const double u = W.u, v = W.v, z = W.z, wild = W.wild, fine = W.fine;
  const bool head = W.head, trunk = W.trunk, fore = W.fore, tail = W.tail, body = trunk || p.part == "haunch";
  const Str &pat = t.pattern, &kind = t.options["tail"];
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &rust = c["rust"];
  double low = W.low, feet = 0.022;
  if (p.part == "paddle" && p.on.empty()) {
    // the blade: plates that lie like tiles, and hair as far as its root
    const double k = edge(W.tailAt + 0.02 * wild, 0.2, 0.02);
    const Cell q = cells(p.x * 1.1, 0, p.z * 0.75, 0.021, 3, 0.35);
    const double line = 1 - edge(q.d2 - q.d, 0.09, 0.08);
    p.set(coat).mix(c["tail"], k).mix(dark, k * 0.62 * line);
    if (k > 0.5) p.on = "skin";
    return;
  }
  p.set(coat);
  if ((fore || W.hind) && p.nx * p.side < -0.35) low = 0.9;
  if (head) low = 1 - edge(v + 0.004 * wild + 0.4 * max(0.0, 0.055 - z), p.part == "cheek" ? -0.004 : 0.006, 0.006);
  if (p.part == "trunk") low = p.under(-24 + 9 * wild + 10 * jag(p, 0.05, t.seed), 4);
  const double ring = head ? 1 - edge(W.eyeD + 0.001 * wild, 0.0262, 0.003) : 0;
  if (pat == "red") {
    if (body) p.mix(dark, 0.32 * W.back).mix(dark, 0.26 * edge(fine + 0.3 * wild, 0.6, 0.25));
    if (head) p.mix(dark, 0.3 * edge(v + 0.006 * wild, 0.056, 0.03));
    p.mix(light, 0.96 * low).mix(light, 0.75 * ring);
  }
  if (pat == "grey") {
    // salt and pepper over grey, brown on the head, the flanks and the feet
    if (body) p.mix(dark, 0.3 * W.back).mix(light, 0.35 * edge(fine + 0.2 * wild, 0.45, 0.2)).mix(dark, 0.4 * (1 - edge(fine + 0.2 * wild, -0.5, 0.2)));
    if (head) p.mix(rust, 0.55 * edge(v + 0.006 * wild, 0.03, 0.03)).mix(rust, 0.5 * (p.part == "lip" || z > N.tip - 0.03 ? 1 : 0));
    if (p.part == "trunk") p.mix(rust, 0.6 * (1 - edge(abs(p.round + 14 - 8 * wild), 13, 6)) * edge(p.s, 0.3, 0.08));
    if (fore || p.part == "hindleg" || p.part == "foot") p.mix(rust, 0.6 * (1 - edge(p.y + 0.01 * wild, 0.11, 0.05)));
    p.mix(light, 0.96 * low).mix(light, 0.85 * ring);
  }
  if (pat == "plain") p.mix(light, 0.3 * low).mix(dark, 0.12 * W.back);
  if (pat == "striped") {
    // five dark lines down the back with two pale ones between them, and three of them over each cheek
    if (p.part == "trunk") low = p.under(-20 + 10 * wild, 4);
    p.mix(light, 0.96 * low);
    const double on = p.part == "trunk" ? 1 - edge(p.s, 0.97, 0.03) : p.part == "neck" ? 1 - edge(p.s, 0.35, 0.1) : p.part == "haunch" ? edge(p.y, 0.17, 0.03) : 0;
    const double r = p.round + 3 * wild + 5 * fine, half = max(0.4, min(1.0, sin(PI * clamp(p.part == "trunk" ? p.s * 0.92 + 0.05 : 0.9, 0, 1)) * 1.5));
    const auto bar = [&](double at, double wide) { return (1 - edge(abs(r - at), wide * half, 2.5)) * on; };
    p.mix(rust, 0.6 * bar(20, 22)).mix(dark, 0.94 * max(bar(90, 4.5), bar(58, 5), bar(33, 5))).mix(light, 0.96 * bar(45.5, 6.5));
    if (p.part == "haunch") p.mix(rust, 0.7);
    if (head) {
      const double a = v - 0.05 + 0.18 * (z - 0.075) + 0.0015 * wild, side = edge(u, 0.012, 0.004);
      const auto eye = [&](double y, double w) { return (1 - edge(abs(a - y), w, 0.0018)) * side; };
      p.mix(light, 0.95 * max(eye(0.0185, 0.0055), eye(-0.0165, 0.006) * edge(z, 0.0, 0.01)));
      p.mix(dark, 0.94 * max(eye(0.0285, 0.0036), eye(0.0005, 0.0048) * edge(abs(z - 0.078), 0.012, 0.004), eye(-0.0265, 0.0036) * edge(z, 0.005, 0.01) * (1 - edge(z, N.tip - 0.03, 0.01))));
    }
  }
  if (pat == "grizzled") {
    // coarse hair in three colours, a pale muzzle under a dark cap
    if (body || (tail && p.on != "brush")) p.mix(dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.05, t.seed), 0.52, 0.1) * edge(p.y, N.back - 0.1, 0.1)).mix(light, 0.5 * edge(fine + 0.3 * wild, 0.42, 0.25)).mix(rust, 0.6 * low);
    if (head) p.mix(dark, 0.72 * edge(v + 0.004 * wild - 0.25 * max(0.0, z - 0.09), 0.049, 0.01)).mix(light, 0.7 * edge(z + 0.006 * wild, N.tip - 0.034, 0.01) * edge(v, -0.02, 0.01));
    if (p.part == "neck") p.mix(rust, 0.5 * low);
    if (fore || p.part == "hindleg" || p.part == "foot") p.mix(rust, 0.5);
    feet = 0.018;
  }
  if (pat == "sandy") {
    if (body) p.mix(dark, 0.2 * edge(fine + 0.3 * wild, 0.4, 0.3)).mix(rust, 0.35 * W.back);
    p.mix(light, 0.7 * low);
    if (head) p.mix(dark, 0.55 * (1 - edge(abs(W.eyeD * 0.9) + 0.002 * wild, 0.027, 0.006)) * edge(v, 0.04, 0.02));
    feet = 0.018;
  }
  if (pat == "flyer") {
    if (body) p.mix(dark, 0.35 * W.back).mix(dark, 0.3 * edge(fine + 0.3 * wild, 0.5, 0.3));
    p.mix(light, 0.97 * low).mix(dark, 0.9 * ring);
    if (p.on == "sail") p.set(coat).mix(dark, 0.5 * edge(fine + 0.3 * wild, 0.2, 0.4) + 0.12);
    if (p.on == "under") p.set(light).mix(coat, 0.12);
  }
  if (pat == "beaver") {
    if (body || p.part == "hindleg") p.mix(dark, 0.35 * W.back).mix(rust, 0.4 * edge(fine + 0.35 * wild, 0.4, 0.3));
    if (head) p.mix(rust, 0.45 * (p.part == "cheek" ? 1 : 0.3)).mix(dark, 0.5 * edge(z + 0.004 * wild, N.tip - 0.024, 0.01));
    p.mix(rust, 0.5 * low);
    feet = 0.035;
  }
  if (tail) {
    const double f = W.tailAt, a = p.on == "brush" ? 1 : 0.6;
    if (pat == "grey") p.set(coat).mix(rust, 0.5 * (1 - a)).mix(dark, 0.35 * a * edge(0.5 + 0.5 * sin(f * 40 + 3 * wild), 0.6, 0.3)).mix(light, 0.55 * a * edge(wild + fine, -0.1, 0.5));
    else if (pat == "red") p.set(coat).mix(rust, 0.5).mix(dark, 0.3 * edge(wild + fine, 0.2, 0.4));
    else if (pat == "striped") p.set(coat).mix(dark, 0.7 * edge(abs(p.nx) + 0.2 * wild, 0.45, 0.25)).mix(light, 0.4 * edge(fine, 0.4, 0.3));
    else if (kind == "short") p.mix(dark, 0.85 * edge(f + 0.08 * wild, 0.55, 0.15));
    else if (pat == "flyer") p.set(coat).mix(dark, 0.5 * edge(f + 0.06 * wild, 0.45, 0.4)).mix(light, p.ny < -0.3 ? 0.6 : 0);
  }
  if (W.ear && p.on == "ear") p.mix(dark, 0.25);
  if (p.on == "tuft") p.set(coat).mix(dark, pat == "red" ? 0.45 : 0.2);
  bareFeet(p, c, W, feet, c["skin"]);
  if ((pat == "red" || pat == "grey" || pat == "striped") && p.part == "foot" && p.on != "skin") p.mix(rust, 0.3);
  rodentFace(p, c, t, W);
}

void parts(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs, w = k.b("bush");
  const Str kind = k.opt("tail");
  const bool plume = kind == "plume";
  RodentLook look{.ear = {.wide = 0.74, .long_ = 0.98, .cup = 0.95, .point = true}, .claws = 0.0105, .web = k.opt("toes") == "webbed" ? 0.86 : 0, .whiskers = 0.9, .lid = 4};
  if (k.opt("ears") == "small") look.ear = {.wide = 0.9, .cup = 0.85};
  rodentParts(k, look);
  if (kind != "paddle") brush(k, {.gap = plume ? 0.028 : 0.022, .wide = (plume ? 0.0145 : 0.0095) * w, .rise = orElse(N.tf.rise, 0.45), .flat = kind == "flat" ? 0.75 : 0.25});
  if (k.opt("tufts") == "yes") {
    // the tufts on its ears, that it has in winter
    const double e = k.b("ears");
    const Vec3 l = Vec3(0.62, 0.86, -0.2).normalize();
    k.sides([&](int s, const Str& side) {
      for (int i = 0; i < 9; i++) {
        const double q = (i / 9.0) * PI * 2, a = 0.066 * e + 0.004 * (i % 3), r = 0.0062;
        const V3 o = N.h((0.034 + l.x * a + cos(q) * r) * s, 0.058 + l.y * a, 0.004 + l.z * a + sin(q) * r);
        k.lock(o, {(0.42 + 0.12 * cos(q)) * s, 1, -0.3 + 0.12 * sin(q)}, {.len = (0.05 + 0.016 * (i % 2)) * hs * 1.1, .wide = 0.0085 * hs, .thick = 0.5, .droop = -0.05, .skin = k.on(side + "Ear2"), .points = 3, .on = "tuft"});
      }
    });
  }
  sail(k);
  rodentFur(k);
}

// ---- what it does ----------------------------------------------------------------------------------------------------------------------------------
/** The gliding skin thrown open, `k` of the way (nothing on one that has none). */
void spread(APose& p, double k, double flap = 0) {
  if (k <= 0.01) return;
  for (int s : {1, -1}) for (const auto& [name, much] : {std::pair("SailA", 4.6), std::pair("SailB", 5.2), std::pair("SailC", 4.2)}) {
    const Str bone = Str(s > 0 ? "Left" : "Right") + name;
    p.turn(bone, 0, 0, s * (74 * k + flap));
    p.scales.set(bone, {1, 1 + much * k, 1});
  }
}
/** The bark of one that has seen a cat: the whole animal jerks with it, and the tail last. */
void barks(APose& p, double k) {
  p.jaw(26 * k);
  p.z += 0.07 * k;
  p.up += 3 * k;
  p.spine({.arch = -8 * k});
  p.head({.up = 5 * k});
}
/** One beat after another, each `up` before its moment and `down` after it; all of them `late`. */
double beat(double t, std::initializer_list<double> at, double up = 0.05, double down = 0.16, double late = 0) {
  double most = 0;
  for (double each : at) { const double b = each + late; most = max(most, hold(t, b - up, b, b + 0.03, b + down)); }
  return most;
}
OwnClips clips() {
  using A = const ClipContext&;
  return rodentClips({
    {"Call", clip("Scold", "voice", 2.4, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // chuck, chuck, chuck, and a long one: head low, hands stamping, the tail thrown at every word
      const double last = hold(t, 1.42, 1.5, 1.86, 2), k = max(beat(t, {0.35, 0.6, 0.85, 1.1}), last * (0.75 + 0.25 * wave(t * 14))), in = hold(t, 0, 0.25, 2, 2.38);
      p.up -= 7 * in;
      p.y -= 0.06 * in;
      p.neck({.up = 6 * in}).head({.up = 4 * in, .left = 5 * wave(t * 0.8) * in});
      barks(p, k);
      p.leg("FL", {.up = 0.22 * beat(t, {0.35, 0.85}, 0.12, 0.05)});
      p.leg("FR", {.up = 0.22 * beat(t, {0.6, 1.1}, 0.12, 0.05)});
      ears(p, {.back = 26 * in});
      restTail(p, a, 0);
      flick(p, a, beat(t, {0.35, 0.6, 0.85, 1.1}, 0.07, 0.2, 0.07) + 0.8 * last * wave(t * 4));
      bristle(p, 0.8 * in);
      p.blink(0.1 * in);
    }, {.marks = {{"call", 0.35}}})},
    {"Whistle", clip("Whistle an alarm", "voice", 1.8, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // bolt upright, the head thrown back for it, twice
      const double k = hold(t, 0, 0.45, 1.33, 1.78), w = max(hold(t, 0.5, 0.58, 0.7, 0.82), hold(t, 0.92, 1, 1.12, 1.24));
      haunches(p, a, k, 60, 0.32);
      p.y += 0.09 * w;
      p.neck({.up = 10 * w}).head({.up = 20 * w});
      p.jaw(30 * w);
      hands(p, min(1.0, 2 * k), {.out = 0.2 + 0.12 * w, .up = -0.34 + 0.12 * w, .ahead = 0.5, .curl = 56});
      p.spine({.arch = -6 * w});
      ears(p, {.back = 16 * w});
      restTail(p, a, 0);
      flick(p, a, 0.9 * hold(t, 0.58, 0.68, 0.74, 0.9) + 0.9 * hold(t, 1, 1.1, 1.16, 1.32));
      p.blink(0.3 * w);
    }, {.marks = {{"call", 0.54}}})},
    {"StandGuard", clip("Stand guard", "tricks", 6, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      haunches(p, a, 1, 66, 0.45);
      const double l = snap(t, {{0, 0}, {0.9, 52}, {2.4, 12}, {3.1, -50}, {4.8, 0}}, 0.2);
      p.spine({.left = 0.22 * l});
      p.neck({.up = 4, .left = 0.42 * l}).head({.up = snap(t, {{0, 3}, {1.6, 12}, {2.4, 3}, {3.8, 14}, {4.8, 3}}), .left = 0.45 * l});
      // one hand on its belly, the other hanging
      hands(p, 1, {.out = 0.1, .up = -0.42, .ahead = 0.44, .curl = 50}, "FL");
      hands(p, 1, {.out = 0.22, .up = -0.5 + 0.03 * wave(u * 2), .ahead = 0.36, .curl = 66}, "FR");
      ear(p, 'L', {.back = -8, .turn = 18 * hold(t, 3, 3.1, 4.6, 4.8)});
      ear(p, 'R', {.back = -8, .turn = 18 * hold(t, 0.85, 0.95, 2.2, 2.4)});
      restTail(p, a, u);
      p.breathe(u * 10, 0.5);
      p.blink(blinks(t, 2.45, 4.85));
    })},
    {"FlickTail", clip("Flick its tail", "tricks", 3, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      const double k = beat(t, {0.4, 0.75, 1.1, 2.1, 2.45}, 0.08, 0.24);
      p.up += 3 + 1.5 * k;
      p.neck({.up = 5}).head({.up = -2, .left = snap(t, {{0, 0}, {1.5, 22}, {2.8, 0}})});
      p.spine({.arch = 6 * k});
      restTail(p, a, 0);
      flick(p, a, 1.15 * k - 0.35 * beat(t, {0.4, 0.75, 1.1, 2.1, 2.45}, 0.1, 0.2, 0.2), 9 * wave(t / 1.5) * k);
      ears(p, {.back = 8 * k});
      p.breathe(u * 9, 0.4);
      p.blink(blinks(t, 1.55));
    })},
    {"BuryNut", clip("Bury a nut", "tricks", 5, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // a hole, the nut pushed in with the nose, the earth patted down with both hands, and a look about: did anybody see?
      const double dig = hold(t, 0.2, 0.4, 1.35, 1.55), push = hold(t, 1.5, 1.75, 2.15, 2.4), pat = hold(t, 2.3, 2.5, 3.4, 3.6), up = hold(t, 3.5, 3.9, 4.5, 4.95), w = t * 6;
      p.up -= 9 * dig + 7 * pat;
      p.z += 0.05 * dig + 0.1 * pat;
      if (push > 0) p.muzzle = {.k = push, .y = 0.03 + 0.05 * max(0.0, wave(t * 5)) * push, .pitch = -44, .bend = a.manner.bend};
      p.spine({.arch = 12 * dig + 8 * pat});
      p.neck({.up = -10 * max(dig, pat)}).head({.up = -4 * dig - 14 * pat});
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) {
        const double s = wave(w + d), c = wave(w + d + 0.25), q = max(0.0, wave(t * 4 + d * 0.3));
        p.leg(id, {.out = -0.08 * dig - 0.04 * pat, .up = dig * (0.12 + 0.2 * max(0.0, c)) + 0.32 * pat * q, .ahead = dig * (0.24 + 0.32 * s) + 0.36 * pat, .flat = 1 - 0.8 * dig - 0.5 * pat * q, .curl = dig * (24 - 26 * s) - 14 * pat * q});
      }
      haunches(p, a, 0.9 * up, 46);
      p.head({.left = snap(t, {{3.6, 0}, {3.85, 40}, {4.25, -40}, {4.65, 0}}, 0.14) * up});
      hands(p, min(1.0, 2.4 * up), {.up = -0.34, .ahead = 0.5});
      ears(p, {.back = 20 * max(dig, push)});
      restTail(p, a, 0);
      flick(p, a, 0.8 * beat(t, {3.95, 4.35}, 0.08, 0.2));
      p.blink(max(0.3 * dig, 0.4 * push));
    }, {.into = "Idle", .marks = {{"dig", 0.4}, {"bury", 1.9}, {"pat", 2.5}}})},
    {"Glide", clip("Glide", "air", 2, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      p.through = true;
      // flat on the air: four feet out to the corners, the skin between them tight, the tail a rudder
      const double w = wave(u), fore = span(p.skel, "FL"), hind = span(p.skel, "HL");
      p.y += 2.2 + 0.08 * wave(u * 2);
      p.up -= 7 - 2 * wave(u * 2 + 0.2);
      p.roll += 5 * w;
      p.left += 2 * wave(u + 0.25);
      p.spine({.arch = -14});
      p.neck({.up = 6}).head({.up = 9 - 2 * wave(u * 2)});
      for (const LegDef& l : p.skel.legs) {
        const bool f = l.kind == "fore";
        const V3 hip = p.skel.j(l.bones[0]);
        const double R = f ? fore : hind, s = l.side;
        reach(p, l.id, point(p, f ? "Chest" : "Hips", {hip[0] + s * R * (f ? 0.95 : 0.6), hip[1] - 0.012 + 0.006 * wave(u * 6 + (s > 0 ? 0.3 : 0)), hip[2] + R * (f ? 0.16 : -0.42)}));
        LegPose& q = p.legs[l.id];
        q.flat = 0, q.lay = 0, q.curl = f ? -20 : 16, q.splay = f ? 60 : 80;
      }
      spread(p, 1, 4 * wave(t * 5));
      ears(p, {.back = 34 + 4 * wave(u * 4)});
      tailAs(p, 1, [u](double f) { return 2 + 6 * wave(u * 2 - 0.4 * f) * f; }, [u, w](double f) { return (-14 * w + 6 * wave(u * 2 - 0.5 * f)) * f; });
      p.blink(0.12);
    }, {.speed = 16})},
    {"Launch", clip("Leap off", "air", 0.9, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double low = hold(t, 0, 0.24, 0.28, 0.4), off = ramp(t, 0.3, 0.42), open = ramp(t, 0.44, 0.8), fore = span(p.skel, "FL"), hind = span(p.skel, "HL");
      p.through = true;
      p.y += -0.2 * low + 2.5 * sin((PI / 2) * clamp((t - 0.3) / 0.6, 0, 1));
      p.up += -5 * low + 30 * hold(t, 0.28, 0.42, 0.5, 0.82) - 7 * open;
      p.spine({.arch = 16 * low - 16 * off});
      p.neck({.up = 6 * open}).head({.up = -10 * hold(t, 0.28, 0.42, 0.5, 0.82) + 9 * open});
      for (const LegDef& l : p.skel.legs) {
        const bool f = l.kind == "fore";
        const V3 hip = p.skel.j(l.bones[0]);
        const double R = f ? fore : hind, s = l.side, k = f ? ramp(t, 0.26, 0.4) : ramp(t, 0.36, 0.5);
        // (first drawn out long behind and before, then flung apart)
        reach(p, l.id, point(p, f ? "Chest" : "Hips", {hip[0] + s * R * (f ? 0.95 : 0.6) * open, hip[1] - 0.012 - 0.03 * (1 - open), hip[2] + R * lerp(f ? 0.85 : -0.8, f ? 0.16 : -0.42, open)}), k);
        LegPose& q = p.legs[l.id];
        q.flat = 1 - k, q.lay = f ? 0 : 1 - ramp(t, 0.24, 0.36), q.curl = (f ? -20 : 16) * k, q.splay = (f ? 60 : 80) * open;
      }
      spread(p, open * (1 + 0.12 * sin(open * PI * 2) * (1 - open)));
      ears(p, {.back = 34 * off});
      if (off < 1) restTail(p, a, 0, 0.97 * (1 - off));
      tailAs(p, max(off, 0.3 * low), [open](double f) { return lerp(8, 2, open) * f; });
    }, {.into = "Glide", .marks = {{"leap", 0.36}}})},
    {"Hang", clip("Eat upside down", "tricks", 4, true, [](APose& p, double t, double u, A a) {
      // by its hind toes from the trunk of a tree (behind its back), the head up, both hands at its dinner
      climbing(p, 0.25, a, -1, 0);
      p.x += 0.02 * wave(u);
      p.spine({.arch = 6});
      p.neck({.up = 14}).head({.up = 22 + 2 * wave(t * 6), .left = snap(t, {{0, 0}, {1.6, 12}, {2.8, 0}}, 0.16)});
      nibble(p, a, t, 1, snap(t, {{0, 0}, {1.1, 0.5}, {2.4, 1}}, 0.25));
      ears(p, {.back = 6});
      p.breathe(u * 8, 0.4);
      p.blink(blinks(t, 1.7));
    })},
    {"Throw", clip("Throw a nut", "tricks", 2, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // up, a look along the arm, far back, and over the shoulder with all it has
      const double k = hold(t, 0, 0.5, 1.45, 1.96), back = hold(t, 0.45, 0.84, 0.9, 1.02), go = hold(t, 0.88, 1.02, 1.14, 1.5);
      haunches(p, a, k, 56, 0.3 * k);
      p.left += -26 * back + 16 * go;
      p.up += 6 * back - 14 * go;
      p.z += 0.1 * go;
      p.neck({.left = 20 * back - 8 * go}).head({.up = 6 * back + 6 * go, .left = 10 * back - 6 * go});
      hands(p, min(1.0, 2 * k), {.out = 0.3, .up = -0.1 + 0.2 * back - 0.4 * go, .ahead = 0.6 + 0.25 * back - 0.3 * go, .curl = 30}, "FL");
      hands(p, min(1.0, 2 * k), {.out = 0.28 + 0.34 * back - 0.1 * go, .up = lerp(-0.2, 0.42, max(back, 0.6 * go)), .ahead = 0.5 - 0.75 * back + 0.36 * go, .curl = 50 - 90 * go}, "FR");
      p.turn("RightFingers", 60 * (1 - ramp(t, 0.94, 1)) * k);
      ears(p, {.back = 14 * back + 20 * go});
      restTail(p, a, 0);
      flick(p, a, -0.5 * back + 1.1 * go);
      p.jaw(8 * go);
    }, {.into = "Idle", .marks = {{"throw", 0.98}}})},
    {"TailSlap", clip("Slap its tail down", "tricks", 2.2, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // the tail high, a breath, and down flat: everybody into the water
      double lift = 0, hit = 0;
      for (double b : {0.62, 1.22}) lift += hold(t, b - 0.44, b - 0.16, b - 0.09, b), hit += hold(t, b - 0.01, b + 0.03, b + 0.05, b + 0.3);
      const double in = hold(t, 0, 0.25, 1.7, 2.15);
      p.up += -7 * in * (1 - hit) - 5 * lift + 3 * hit;
      p.y += 0.07 * hit * wave(mod(t, 0.6) * 5) - 0.04 * in;
      p.hips(-12 * lift + 6 * hit);
      p.neck({.up = 8 * in}).head({.up = 5 * in, .left = 12 * snap(t, {{0, 0}, {0.8, 1}, {1.4, -1}, {2, 0}})});
      restTail(p, a, 0);
      if (tailKind(a) == Tail::plume) flick(p, a, 1.6 * hit - 1.2 * lift);
      else {
        p.turn(p.skel.roles.tail[0], 84 * lift, 0, 0);
        p.tail({.curl = -14 * lift});
      }
      p.leg("H", {.out = 0.06 * in});
      ears(p, {.back = 20 * hit});
      p.blink(max(0.9 * hold(t, 0.56, 0.62, 0.68, 0.84), 0.9 * hold(t, 1.16, 1.22, 1.28, 1.44)));
    }, {.into = "Alert", .marks = {{"slap", 0.62}, {"again", 1.22}}})},
  });
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
Skin blend(const Skin& a, const Skin& b, double t) {
  Skin out = a;
  for (size_t i = 0; i < out.size(); i++) out[i] = float(lerp(a[i], b[i], t));
  return out;
}
/** An oak leaf that lies on the back like a slate: from its stalk at `root` along `way`, `off` over the fur and its end `lift` higher, with its veins. */
void leaf(Kit& k, std::string_view channel, const Vec3& root, const Vec3& way, double len, double wide, double off, double lift) {
  const Onto at0 = k.flesh.onto(root);
  const Vec3 y = way.clone().addScaledVector(at0.n, -way.dot(at0.n)).normalize(), x = Vec3().crossVectors(at0.n, y).normalize();
  const Skin skin = k.skinAt(at0.p);
  const auto half = [&](double v) { return wide * pow(sin(PI * min(0.985, 0.06 + 0.92 * pow(v, 0.85))), 0.65) * (0.8 + 0.2 * cos((v * 4.2 + 0.45) * TAU)) * (0.72 + 0.34 * v); };
  const auto place = [&](double a, double v, double up = 0) {
    Onto e = k.flesh.onto(at0.p.clone().addScaledVector(y, len * v).addScaledVector(x, a * half(v)));
    const Vec3 n = e.n.lerp(at0.n, 0.35).normalize();
    return Vec3(e.p.addScaledVector(n, off + lift * v * v - 0.004 * a * a + 0.0016 * sin(v * 26) * a * a + up));
  };
  for (int g : {1, -1}) sheet(k.sink(channel), 22, 9, [&](double u, double v, Vec3& out) { out = place(u * 2 - 1, v, g * 0.0016); }, [&](const Vec3& p) { return blend(skin, k.skinAt(p), 0.6); }, at0.n * g);
  k.cord("vein", mapped(List<double>{-0.1, 0.2, 0.5, 0.8, 0.95}, [&](double v) { return Vec3(place(0, max(0.0, v), 0.0026).addScaledVector(y, v < 0 ? v * len : 0)); }), Girth(0.0026, 0.002), {}, {.cols = 5});
  for (double v : {0.22, 0.44, 0.66}) for (int g : {1, -1}) k.cord("vein", {place(0, v, 0.0022), place(g * 0.4, v + 0.09, 0.0024), place(g * 0.76, v + 0.15, 0.002)}, 0.0013, {}, {.cols = 4});
}
/** The cup of an acorn: a bowl by its outline from the rim to the stalk, with rows of scales that lap over each other towards the rim. */
void scales(Kit& k, const Mat4& m, const List<V2>& line, int rows, int round_, const Skin& skin, double size) {
  const Curve c = curve(mapped(line, [](const V2& p) { return Vec3(p[0], p[1], 0); }));
  const double S = m.getMaxScaleOnAxis();
  double most = -INF;
  for (const V2& p : line) most = max(most, p[0]);
  turned(k, "cap", line, m, skin, 28);
  for (int i = rows; i >= 1; i--) {
    const double f = lerp(0.12, 0.88, double(i) / rows);
    const Vec3 p = c(f), d = c(f - 0.04).sub(c(f + 0.04)).normalize();
    const double n = max(5.0, round(round_ * pow(p.x / most, 0.8)));
    for (int j = 0; j < n; j++) {
      const double a = ((j + 0.5 * (i % 2)) / n) * TAU, C = cos(a), N = sin(a);
      Vec3 out(-d.y * C, d.x, -d.y * N);
      if (out.x * C + out.z * N < 0) out.negate();
      k.lock(Vec3(p.x * C, p.y, p.x * N).applyMatrix4(m), Vec3(d.x * C, d.y, d.x * N).addScaledVector(out, 0.16).transformDirection(m),
        {.len = size * 1.4 * S, .wide = size * 1.02 * S * (0.5 + 0.5 * (p.x / most)), .thick = 0.3, .flat = out.clone().transformDirection(m), .skin = skin, .points = 4, .sink = "scale", .belly = 0.55});
    }
  }
}
/** An acorn that stands along the y axis of a matrix, its point up: 1 unit from its foot to its point. */
void acorn(Kit& k, const Mat4& m, const Skin& skin, bool stalk = true) {
  turned(k, "nut", {{0.0005, 0.1}, {0.36, 0.12}, {0.42, 0.3}, {0.43, 0.5}, {0.38, 0.72}, {0.26, 0.89}, {0.1, 0.97}, {0.045, 1.0}, {0.0005, 1.05}}, m, skin, 22);
  scales(k, m, {{0.44, 0.34}, {0.49, 0.28}, {0.5, 0.18}, {0.44, 0.07}, {0.3, 0.0}, {0.12, -0.03}, {0.0005, -0.035}}, 4, 11, skin, 0.16);
  if (stalk) k.cord("cap", mapped(List<Vec3>{{0, -0.02, 0}, {0.02, -0.12, 0}, {0.07, -0.22, 0.02}}, [&](const Vec3& p) { return Vec3(p.clone().applyMatrix4(m)); }), 0.055 * m.getMaxScaleOnAxis(), skin, {.cols = 6});
}

void acornCap(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs;
  const Mat4 m = crownAt(k, 0.043, 0.0745, 8, 10);
  const Skin s = k.on("Head");
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  mop(k);
  turned(k, "cap", {{0.034, 0.004}, {0.036, -0.003}, {0.041, -0.005}, {0.045, -0.002}, {0.0455, 0.003}}, m, s, 34);
  scales(k, m, {{0.0455, 0.002}, {0.0455, 0.011}, {0.0415, 0.0225}, {0.033, 0.033}, {0.02, 0.0395}, {0.007, 0.042}, {0.0005, 0.0425}}, 5, 15, s, 0.0135);
  k.cord("cap", {at(0, 0.04, 0), at(-0.002, 0.05, -0.002), at(-0.007, 0.06, -0.005), at(-0.015, 0.067, -0.007)}, Girth(0.0034 * hs, 0.0034 * hs), s, {.cols = 7});
  k.bead("scale", at(-0.0162, 0.0678, -0.0072), 0.0046 * hs, s, {.rows = 6, .cols = 8});
  // a leaf at the stalk
  const Vec3 root = at(0.001, 0.043, 0), d = Vec3(0.75, 0.42, -0.4).transformDirection(m), up = Vec3(-0.35, 0.9, 0.1).transformDirection(m), x = Vec3().crossVectors(d, up).normalize();
  const double L = 0.052 * hs;
  const auto put = [&](double a, double v, double l = 0) {
    const double half = 0.016 * hs * pow(sin(PI * min(0.98, 0.05 + 0.93 * v)), 0.7) * (0.8 + 0.22 * cos((v * 3.2 + 0.45) * TAU));
    return Vec3(root.clone().addScaledVector(d, L * v).addScaledVector(x, a * half).addScaledVector(up, 0.012 * hs * sin(v * 2.6) + 0.004 * hs * a * a + l));
  };
  for (int g : {1, -1}) sheet(k.sink("leaf"), 16, 7, [&](double u, double v, Vec3& out) { out = put(u * 2 - 1, v, g * 0.0009 * hs); }, [&] { return s; }, up * g);
  k.cord("vein", mapped(List<double>{0, 0.3, 0.6, 0.93}, [&](double v) { return put(0, v, 0.0012 * hs); }), 0.0013 * hs, s, {.cols = 5});
  for (double v : {0.25, 0.48, 0.7}) for (int g : {1, -1}) k.cord("vein", {put(0, v, 0.001 * hs), put(0.7 * g, v + 0.12, 0.001 * hs)}, 0.0008 * hs, s, {.cols = 4});
  k.strap("thread", N.h(0, 0.03, 0.044), {0, 0.1, 1}, {.wide = 0.0055 * hs, .thick = 0.0025 * hs, .off = 0.001, .limbs = true, .skin = [s] { return s; }});
}

void hardHat(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs;
  const Mat4 m = crownAt(k, 0.042, 0.0745, 7, 0);
  const Skin s = k.on("Head");
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  // the brim longer before than behind, and turned down
  const auto warp = [](Vec3& p) {
    const double r = hypot(p.x, p.z), over = max(0.0, r - 0.0455);
    p.z *= 1.04;
    if (over > 0) {
      const double f = p.z / r;
      p.z += over * (f > 0 ? 1.5 * f * f : 0.55);
      p.y -= over * (0.16 + 0.35 * max(0.0, f));
    }
  };
  const List<V2> dome{{0.0455, 0.004}, {0.0452, 0.016}, {0.0415, 0.03}, {0.033, 0.041}, {0.019, 0.0475}, {0.0005, 0.0495}};
  List<V2> shape{{0.041, -0.001}, {0.0535, -0.0018}, {0.0562, -0.0002}, {0.0545, 0.0022}, {0.047, 0.0026}};
  shape.insert(shape.end(), dome.begin(), dome.end());
  mop(k);
  turned(k, "shell", shape, m, s, 40, warp);
  turned(k, "band", {{0.0462, 0.0028}, {0.0472, 0.004}, {0.0468, 0.0092}, {0.0455, 0.0098}}, m, s, 34, [](Vec3& p) { p.z *= 1.04; });
  // three ribs from the brow over to the nape
  const Curve c = curve(mapped(dome, [](const V2& p) { return Vec3(p[0], p[1], 0); }));
  for (double x : {-0.015, 0.0, 0.015}) sweep(k.sink("shell"), filled(25, [&](int i) {
    const double f = -1 + i / 12.0;
    const Vec3 p = c(lerp(0.16, 1, 1 - abs(f)));
    const double z = sign(f) * sqrt(max(0.0, p.x * p.x - x * x * pow(p.x / 0.0455, 2)));
    return at(x * min(1.0, 0.4 + p.x / 0.05), p.y + 0.0006 - (p.x < 0.02 ? 0.2 * x * x / 0.02 : 0), z * 1.04);
  }), Girth((x ? 0.0032 : 0.0046) * hs, 0.0024 * hs), s, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
  // the lamp on its bracket, and a red square on the side, for whoever is in charge
  const Mat4 l = m.clone().multiply(Mat4().makeTranslation(0, 0.0225, 0.0455)).multiply(Mat4().makeRotationX(82 * D));
  turned(k, "metal", {{0.0005, -0.004}, {0.0105, -0.004}, {0.0118, 0.002}, {0.0128, 0.0085}, {0.0142, 0.0105}, {0.013, 0.0125}, {0.0112, 0.011}}, l, s, 22);
  turned(k, "lamp", {{0.0114, 0.0105}, {0.008, 0.0128}, {0.0005, 0.0138}}, l, s, 18);
  for (int g : {1, -1}) {
    const Vec3 e = at(g * 0.0455, 0.016, 0.002), n = Vec3(g, 0.18, 0).transformDirection(m), y = Vec3(0, 1, 0).transformDirection(m), z = Vec3(0, 0, 1).transformDirection(m);
    sheet(k.sink("mark"), 1, 4, [&](double u, double v, Vec3& out) {
      const double a = u * TAU + PI / 4;
      out.copy(e).addScaledVector(n, 0.0012 * hs).addScaledVector(z, cos(a) * 0.0088 * hs * v).addScaledVector(y, sin(a) * 0.0088 * hs * v);
    }, [&] { return s; }, n, true);
  }
  k.strap("band", N.h(0, 0.03, 0.044), {0, 0.1, 1}, {.wide = 0.0078 * hs, .thick = 0.0028 * hs, .off = 0.001, .limbs = true, .skin = [s] { return s; }});
}

void goggles(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs, r = 0.0185 * k.b("eyes") * hs;
  const V3 eye = N.eye;
  const Skin s = k.on("Head");
  k.sides([&](int g) {
    const Vec3 n = Vec3(g, 0.2, 0.66).normalize(), z = Vec3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = Vec3().crossVectors(n, z);
    const Mat4 m = Mat4().makeBasis(x, n, z).setPosition(Vec3(eye[0] * g, eye[1], eye[2])).scale(Vec3(r, r, r));
    const auto on = [&](double a, double R, double l) { return Vec3(Vec3(cos(a) * R, l, sin(a) * R).applyMatrix4(m)); };
    turned(k, "pad", {{1.02, -0.3}, {1.5, -0.32}, {1.58, 0.1}, {1.46, 0.62}, {1.2, 0.72}}, m, s, 28);
    turned(k, "brass", {{1.16, 0.62}, {1.42, 0.6}, {1.52, 0.72}, {1.5, 0.98}, {1.36, 1.1}, {1.2, 1.06}, {1.14, 0.9}}, m, s, 30);
    turned(k, "glass", {{1.2, 1.0}, {0.8, 1.16}, {0.4, 1.25}, {0.0005, 1.28}}, m, s, 24);
    for (int i = 0; i < 6; i++) k.bead("brass", on((i / 6.0) * TAU + 0.3, 1.5, 0.86), 0.1 * r, s, {.rows = 5, .cols = 7});
    // the strap, back over the cheek and under the ear to the nape
    List<Vec3> way{on(g > 0 ? 0.12 : PI - 0.12, 1.5, 0.1)};
    for (const V3& o : {V3{0.056 * g, 0.04, 0.04}, V3{0.054 * g, 0.035, 0.014}, V3{0.046 * g, 0.045, -0.02}, V3{0.028 * g, 0.06, -0.044}, V3{0, 0.066, -0.052}}) {
      const Onto e = k.flesh.onto(N.h(o[0], o[1], o[2]));
      way.push_back(e.p.clone().addScaledVector(e.n, 0.0035));
    }
    const Curve line = curve(way);
    const Edges strap = filled(22, [&](int i) {
      const Vec3 p = line(i / 21.0);
      const Onto e = k.flesh.onto(p);
      if (i > 2) return Edge{e.p.clone().addScaledVector(e.n, 0.0035 + 0.3 * 0.012 * k.b("fur")), e.n, s};
      return Edge{p, n.clone().lerp(e.n, 0.5).normalize(), s};
    });
    tape(k, "strap", strap, 0.0072 * hs, 0.0024 * hs);
    k.press(mapped(strap, [](const Edge& e) { return e.p; }), 0.02);
    const Edges rest(strap.begin() + 3, strap.end());
    for (int o : {1, -1}) stitches(k, "thread", mapped(rest, [&](const Edge& e, int i) {
      const Vec3 d = rest[min(i + 1, int(rest.size()) - 1)].p.clone().sub(rest[max(i - 1, 0)].p).normalize(), w = Vec3().crossVectors(d, e.n).normalize();
      return Edge{e.p.clone().addScaledVector(w, o * 0.0052 * hs).addScaledVector(e.n, 0.0026 * hs), e.n, e.skin};
    }), 0.0008 * hs, 2);
    if (g > 0) {
      const Edge& e = strap[7];
      buckle(k, "brass", {e.p.clone().addScaledVector(e.n, 0.003 * hs), e.n}, 0.017 * hs, strap[8].p - strap[6].p, SkinAt(s));
    }
  });
  // the bridge over the nose
  const Vec3 mid = *k.flesh.hit(N.h(0, 0.03, 0.09), {0, 1, 0.25}, 1);
  const auto side = [&](int g) {
    const Vec3 n = Vec3(g, 0.2, 0.66).normalize();
    return Vec3(Vec3(eye[0] * g, eye[1], eye[2]).addScaledVector(n, 0.55 * r).add(Vec3(-g * 1.12 * r, 0.12 * r, 0.8 * r)));
  };
  k.cord("brass", {side(1), mid + Vec3(0, 0.0045 * hs, 0), side(-1)}, 0.0032 * hs, s, {.cols = 8});
}

void carried(Kit& k) {
  const Notes& N = notes(k.traits);
  const double S = 0.05 * N.hs;
  acorn(k, Mat4().makeTranslation(Vec3(N.h(0.004, -0.046, N.tip + 0.03))).multiply(Mat4().makeRotationX(-52 * D)).multiply(Mat4().makeRotationZ(8 * D)).scale(Vec3(S, S, S)), k.on("Head"));
}

void leafCloak(Kit& k) {
  const Tailor t = tailor(k);
  const double lz = k.j("Loin")[2], bz = k.j("Body")[2], cz = k.j("Chest")[2], w = sqrt(k.b("bulk")), fat = 0.8 * t.fat, length = (bz - lz) * 1.32;
  const Anchor a = k.need("neck");
  // from the loin forward, every row over the one behind it
  struct Row { double z; List<double> degs; double len, wide; };
  const List<Row> rows{{lerp(lz, bz, 0.66), {-76, -38, 0, 38, 76}, 1, 1.15}, {lerp(bz, cz, 0.22), {-94, -57, -19, 19, 57, 94}, 0.96, 1.15}, {lerp(bz, cz, 0.72), {-78, -39, 0, 39, 78}, 0.9, 1.12}, {lerp(bz, cz, 1.22), {-58, -19, 19, 58}, 0.8, 1.02}};
  static const List<Str> hue{"gold", "red", "green", "gold", "red", "green", "red"};
  List<Vec3> under;
  for (int r = 0; r < int(rows.size()); r++) for (int i = 0; i < int(rows[r].degs.size()); i++) {
    const Row& row = rows[r];
    const double g = row.degs[i], sway = 0.18 * sin(i * 2.4 + r * 1.7);
    const Vec3 p = t.side(row.z, g);
    for (double v : {0.0, 0.25, 0.5, 0.75}) under.push_back(p + Vec3(0, 0, -v * length * row.len));
    leaf(k, hue[(i * 3 + r * 2) % hue.size()], p, Vec3(sin(g * D) * 0.34 + sway, -0.22 * abs(sin(g * D)), -1), length * row.len, 0.05 * w * row.wide, 0.006 + fat + 0.0036 * r + 0.0018 * (i % 2), 0.013);
  }
  k.press(mapped(under, [&](const Vec3& p) { return k.flesh.onto(p).p; }), 0.034);
  // a vine twisted round the neck, and an acorn on it
  const List<RingPoint> ring = k.ring(a.at.clone().addScaledVector(a.ahead, -0.016), a.ahead, 30, 0.009 + fat, false);
  for (double f : {0.0, PI}) sweep(k.sink("vine"), filled(90, [&](int i) {
    const double q = i / 3.0, b = i * 0.56 + f;
    const RingPoint &e = ring[int(floor(q)) % 30], &n = ring[(int(floor(q)) + 1) % 30];
    return Vec3(e.p.clone().lerp(n.p, mod(q, 1)).addScaledVector(e.n, 0.0042 * cos(b)).addScaledVector(a.ahead, 0.0042 * sin(b)));
  }), 0.0046, [&](const Vec3& p) { return k.skinAt(p); }, {.closed = true, .cols = 6});
  k.press(mapped(ring, [](const RingPoint& q) { return q.p; }), 0.024);
  const RingPoint& low = ring[15];
  const Skin s = k.skinAt(low.p);
  const double S = 0.044;
  acorn(k, Mat4().makeTranslation(low.p.x, low.p.y + 0.002, low.p.z + 0.011).multiply(Mat4().makeRotationX(196 * D)).scale(Vec3(S, S, S)), s, false);
  for (int g : {1, -1}) k.lock(low.p + Vec3(0, 0.004, 0.01), {double(g), 0.16, 0.25}, {.len = 0.042, .wide = 0.0125, .thick = 0.2, .droop = 0.3, .flat = {0, 0.2, 1}, .skin = s, .sink = "green", .belly = 0.5});
}

/** What hangs on a belt: a place at a point of it, by `a` along the belt, `v` up and `l` out, all of them in the belt's own size. */
struct Hung {
  Vec3 p, n, y, z;
  double S;
  Vec3 operator()(double a, double v, double l) const { return Vec3(p.clone().addScaledVector(z, a * S).addScaledVector(y, v * S).addScaledVector(n, l * S)); }
};
Hung hungAt(const RingPoint& e, double S) {
  const Vec3 y = Vec3(0, 1, 0).addScaledVector(e.n, -e.n.y).normalize();
  return {e.p, e.n, y, Vec3().crossVectors(e.n, y).normalize(), S};
}
void pouch(Kit& k, const RingPoint& L, double S) {
  const Skin s = k.trunkAt(L.p);
  const Hung on = hungAt(L, S);
  const Vec3 back = L.n * -1;
  Mat4 m = Mat4().makeBasis(on.z, on.y, back).setPosition(L.p);
  if (m.determinant() < 0) m.makeBasis(on.z * -1, on.y, back).setPosition(L.p);
  const Mat4 bag = m.clone().multiply(Mat4().makeTranslation(0, -0.017 * S, -0.0135 * S));
  const List<V2> lathe{{0.0005, -0.031}, {0.75, -0.03}, {0.96, -0.022}, {1, -0.006}, {0.98, 0.014}, {0.95, 0.025}, {0.88, 0.0255}, {0.84, 0.016}, {0.0005, 0.012}};
  turned(k, "pouch", mapped(lathe, [&](const V2& p) { return V2{p[0] * 0.034 * S, p[1] * S}; }), bag, s, 28, [](Vec3& p) {
    const double a = atan2(p.z, p.x), r = hypot(p.x, p.z), e = pow(pow(abs(cos(a)), 5) + pow(abs(sin(a)), 5), -0.2);
    p.x = cos(a) * r * e;
    p.z = sin(a) * r * e * 0.36;
  });
  k.cord("belt", filled(19, [&](int i) {
    const double a = (i / 18.0) * TAU, e = boxed(5)(a);
    return Vec3(Vec3(cos(a) * e * 0.0328 * S, 0.025 * S, sin(a) * e * 0.0118 * S).applyMatrix4(bag));
  }), 0.0022 * S, s, {.cols = 6});
  stitches(k, "thread", filled(23, [&](int i) {
    const double a = PI + (i / 22.0) * PI, e = boxed(4)(a);
    return Edge{on(cos(a) * e * 0.028, -0.01 + sin(a) * e * 0.031, 0.0262), L.n, s};
  }), 0.001 * S, 2);
  // a pencil, leaning
  const auto pencil = [&](double v) { return on(-0.019 + -0.12 * v, v, 0.012); };
  k.cord("yellow", {pencil(-0.01), pencil(0.02), pencil(0.043)}, 0.0036 * S, s, {.cols = 6});
  k.spike("wood", {pencil(0.043), pencil(0.05), pencil(0.056)}, 0.0036 * S, s, {.cols = 6, .steps = 4});
  k.bead("dark", pencil(0.0555), 0.0014 * S, s, {.rows = 4, .cols = 6});
  // a folding rule, with its marks
  for (const V3& o : {V3{0.001, 4, 0.03}, V3{0.0105, 9, 0.0245}}) box(k.sink("yellow"), m.clone().multiply(Mat4().makeTranslation(-o[0] * S, o[2] * 0.5 * S, -0.012 * S)).multiply(Mat4().makeRotationZ(o[1] * D)), {0.0085 * S, (o[2] + 0.026) * S, 0.0042 * S}, s);
  for (int i = 0; i < 4; i++) dot(k, "dark", on(0.0005 + 0.0015 * (i % 2), 0.015 + i * 0.0062, 0.0146), L.n, {0.0026 * S, 0.0005 * S}, s);
  // the nails that stick out
  for (const V2& o : {V2{0.021, 0.021}, V2{0.026, 0.017}, V2{0.0175, 0.018}}) {
    k.cord("metal", {on(o[0], 0, 0.011), on(o[0] + 0.001, o[1] * 0.5, 0.012), on(o[0] + 0.002, o[1], 0.013)}, 0.0011 * S, s, {.cols = 5});
    k.bead("metal", on(o[0] + 0.002, o[1], 0.013), {0.003 * S, 0.001 * S, 0.003 * S}, s, {.rows = 4, .cols = 7});
  }
}
void hammer(Kit& k, const RingPoint& R, double S) {
  const Skin s = k.trunkAt(R.p);
  const Hung on = hungAt(R, S);
  const auto shaft = [&](double v) { return on(v * 0.16, v, 0.0105); };
  k.cord("wood", {shaft(0.03), shaft(0.005), shaft(-0.025), shaft(-0.05)}, 0.0048 * S, s, {.cols = 8});
  k.cord("red", {shaft(-0.026), shaft(-0.04), shaft(-0.058)}, 0.0064 * S, s, {.cols = 8});
  k.cord("belt", {on(-0.012, 0.007, 0.0005), on(-0.009, 0.008, 0.013), on(0, 0.0085, 0.0185), on(0.011, 0.008, 0.013), on(0.014, 0.007, 0.0005)}, Girth(0.0062 * S, 0.002 * S), s, {.cols = 6, .up = on.y});
  const Vec3 middle = shaft(0.034);
  const auto head = [&](double a, double v = 0) { return Vec3(middle.clone().addScaledVector(on.z, a * S).addScaledVector(on.y, v * S)); };
  k.cord("metal", {head(-0.012), head(0), head(0.014)}, 0.0072 * S, s, {.cols = 9});
  k.cord("metal", {head(0.014), head(0.017), head(0.0215)}, 0.0092 * S, s, {.cols = 10});
  for (int e : {1, -1}) k.spike("metal", {head(-0.01).addScaledVector(R.n, e * 0.0035 * S), head(-0.021, -0.001).addScaledVector(R.n, e * 0.005 * S), head(-0.031, -0.0075).addScaledVector(R.n, e * 0.006 * S)}, 0.0048 * S, s, {.tip = 0.35, .cols = 7, .steps = 5});
}
void toolBelt(Kit& k) {
  const Anchor g = k.need("girth");
  const double z0 = lerp(k.j("LeftShin")[2] + 0.05, g.at.z, 0.55), S = clamp(0.35 + 0.65 * k.b("bulk"), 0.85, 1.4);
  const List<RingPoint> belt = k.strap("belt", {0, g.at.y + 0.002, z0}, {0, 0.12, 1}, {.wide = 0.024 * S, .thick = 0.006, .off = 0.003, .cols = 36});
  const int n = int(belt.size());
  const auto at = [&](double deg) {
    const double f = (mod(deg + 360, 360) / 360) * n;
    const RingPoint &a = belt[int(floor(f)) % n], &b = belt[(int(floor(f)) + 1) % n];
    return RingPoint{a.p.clone().lerp(b.p, mod(f, 1)), a.n.clone().lerp(b.n, mod(f, 1)).normalize()};
  };
  for (int e : {1, -1}) stitches(k, "thread", mapped(belt, [&](const RingPoint& p) { return Edge{p.p + Vec3(0, 0, e * 0.0095 * S), p.n, k.trunkAt(p.p)}; }), 0.001 * S, 2);
  const RingPoint b = at(32);
  buckle(k, "metal", b, 0.03 * S, Vec3(0, 0, 1).cross(b.n), SkinAt(k.trunkAt(b.p)));
  // on its left the pouch, with a pencil, a folding rule and the nails that stick out; on its right the hammer in its loop
  const RingPoint L = at(74), R = at(-72);
  pouch(k, L, S);
  hammer(k, R, S);
  List<Vec3> under;
  for (const RingPoint* e : {&L, &R}) for (double a : {-0.03, 0.0, 0.03}) for (double v : {0.02, -0.02, -0.05}) under.push_back(e->p + Vec3(0, v * S, a * S));
  k.press(under, 0.03);
}

List<WearDef> wardrobe() {
  const List<Str> kin{"mouse", "squirrel"};
  const ChannelLook nut{"plastic", "#b9742f"}, cap{"felt", "#6a4728"}, scale{"leather", "#a87a48"};
  return {
    {.id = "squirrel-acorncap", .label = "Acorn cap", .about = "What is left of last year's dinner, worn at a slant with the leaf still on.", .slot = "head",
     .channels = {{"cap", cap}, {"scale", scale}, {"leaf", {"cloth", "#c97a2c"}}, {"vein", {"cloth", "#7d4417"}}, {"thread", {"braid", "#5c4a32"}}}, .for_ = kin, .build = acornCap},
    {.id = "squirrel-hardhat", .label = "Hard hat", .about = "Yellow, with a lamp. Nobody sets foot on the dam without one.", .slot = "head",
     .channels = {{"shell", {"plastic", "#f0b722"}}, {"band", {"leather", "#4a4540"}}, {"metal", {"metal", "#b4bac0"}}, {"lamp", {"glow", "#fff3c0"}}, {"mark", {"plastic", "#d9502f"}}}, .for_ = kin, .build = hardHat},
    {.id = "squirrel-goggles", .label = "Flyer's goggles", .about = "Brass, glass and leather. The tears are from the wind, it says.", .slot = "face",
     .channels = {{"brass", {"metal", "#cf9c3f"}}, {"pad", {"leather", "#6b4128"}}, {"strap", {"leather", "#8a5531"}}, {"glass", {"glass", "#7fb0bd", 0.1}}, {"thread", {"cloth", "#ecd5a0"}}}, .for_ = kin, .build = goggles},
    {.id = "squirrel-acorn", .label = "Acorn", .about = "Not for eating now. For later, once it remembers where it has put it.", .slot = "face",
     .channels = {{"nut", nut}, {"cap", cap}, {"scale", scale}}, .for_ = kin, .build = carried},
    {.id = "squirrel-leafcloak", .label = "Cloak of leaves", .about = "Oak leaves laid like slates, tied with a vine. New every autumn.", .slot = "back",
     .channels = {{"gold", {"cloth", "#d59a34"}}, {"green", {"cloth", "#7d9142"}}, {"red", {"cloth", "#b5522b"}}, {"vein", {"cloth", "#5f3a1b"}}, {"vine", {"braid", "#5d6b35"}}, {"nut", nut}, {"cap", cap}, {"scale", scale}}, .for_ = kin, .build = leafCloak},
    {.id = "squirrel-toolbelt", .label = "Tool belt", .about = "Hammer, pencil, folding rule, nails. What the teeth cannot do, this does.", .slot = "body",
     .channels = {{"belt", {"leather", "#8a5a34"}}, {"pouch", {"leather", "#b07a45"}}, {"metal", {"metal", "#b9bfc5"}}, {"wood", {"leather", "#d9b178"}}, {"thread", {"cloth", "#f2dfae"}}, {"red", {"plastic", "#c6402f"}}, {"yellow", {"plastic", "#f0c23a"}}, {"dark", {"rubber", "#3a332e"}}}, .for_ = kin, .build = toolBelt},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------------
SpeciesDef squirrel() {
  return {
    .id = "squirrel",
    .label = "Squirrel",
    .about = "A tail with somebody very busy at the other end of it.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 0.3,
    .sliders = RODENT_SLIDERS(),
    .options = {{"tail", {"Tail", {"plume", "brush", "short", "flat", "paddle"}}}, {"ears", {"Ears", {"upright", "small"}}}, {"tufts", {"Ear tufts", {"no", "yes"}}}, {"sail", {"Gliding skin", {"no", "yes"}}}, {"toes", {"Toes", {"free", "webbed"}}}},
    .patterns = {"red", "grey", "plain", "striped", "grizzled", "sandy", "flyer", "beaver"},
    .colors = {{"coat", "#b0562a"}, {"dark", "#4a2a1c"}, {"light", "#f7ecdb"}, {"rust", "#cf7a3c"}, {"skin", "#a8705c"}, {"tail", "#4b4442"}, {"eyes", "#17100e"}, {"pupil", "#0d0a0a"}, {"nose", "#7a4a42"}, {"earIn", "#cf9a84"}, {"teeth", "#e8bc66"}, {"claws", "#3a2c26"}, {"mouth", "#a14a50"}, {"lips", "#6a3a34"}, {"rim", "#2e1c16"}},
    .breeds = {
      {"red", {.label = "Red squirrel", .about = "Fox red over white, with tufts on its ears and more tail than squirrel.", .body = {{"muzzle", 0.6}, {"blunt", 0.32}, {"head", 1.04}, {"cheeks", 1.12}}, .options = {{"tufts", "yes"}}}},
      {"grey", {.label = "Grey squirrel", .about = "Bigger, silver grey, and first at every feeder.", .size = 1.22, .body = {{"bulk", 1.14}, {"ears", 0.8}, {"head", 0.98}, {"muzzle", 0.85}, {"blunt", 0.35}, {"cheeks", 1.12}, {"bush", 1.08}, {"fur", 0.55}}, .pattern = "grey",
        .colors = {{"coat", "#8f8c88"}, {"dark", "#4b4645"}, {"light", "#f3f0ea"}, {"rust", "#a87a4e"}, {"skin", "#8d6a5c"}, {"earIn", "#b89484"}, {"nose", "#5b413c"}}}},
      {"black", {.label = "Black squirrel", .about = "Coal black from its nose to the end of its plume.", .size = 1.18, .body = {{"bulk", 1.05}, {"ears", 0.9}, {"trunk", 1.04}, {"muzzle", 0.75}, {"blunt", 0.34}, {"cheeks", 1.1}}, .pattern = "plain",
        .colors = {{"coat", "#39343a"}, {"dark", "#1b181c"}, {"light", "#6a6168"}, {"rust", "#4a4046"}, {"skin", "#4a3c3a"}, {"nose", "#2e2524"}, {"earIn", "#6b544f"}, {"rim", "#100d0f"}, {"eyes", "#0d0a0a"}}}},
      {"white", {.label = "White squirrel", .about = "One in a hundred thousand, and the whole park knows it.", .size = 1.15, .body = {{"bulk", 1.02}, {"bush", 1.1}, {"head", 1.03}, {"muzzle", 0.62}, {"blunt", 0.32}, {"cheeks", 1.12}}, .options = {{"tufts", "yes"}}, .pattern = "plain",
        .colors = {{"coat", "#f4f1ea"}, {"dark", "#c9beb2"}, {"light", "#fffefa"}, {"skin", "#e2a698"}, {"nose", "#d58f86"}, {"earIn", "#efbcb0"}, {"claws", "#c2a390"}, {"lips", "#9a5a58"}, {"rim", "#8a6a64"}}}},
      {"chipmunk", {.label = "Chipmunk", .about = "Stripes from its nose to its tail, and a week's shopping in its cheeks.", .size = 0.56, .body = {{"head", 1.12}, {"cheeks", 1.45}, {"ears", 0.62}, {"legs", 0.94}, {"trunk", 0.94}, {"bulk", 1.08}, {"eyes", 1.08}, {"muzzle", 0.9}, {"bush", 1.05}, {"fur", 0.3}}, .options = {{"tail", "brush"}, {"ears", "small"}}, .pattern = "striped",
        .colors = {{"coat", "#b3743c"}, {"dark", "#33231b"}, {"light", "#f8edd8"}, {"rust", "#c97f38"}, {"skin", "#c99482"}, {"earIn", "#c79a82"}}, .manner = {.tempo = 1.35}}},
      {"marmot", {.label = "Marmot", .about = "A cushion with chisels, who stands guard over a whole hillside and whistles.", .size = 2.3, .body = {{"bulk", 1.45}, {"legs", 0.9}, {"trunk", 1.06}, {"head", 0.94}, {"muzzle", 1.0}, {"blunt", 0.95}, {"cheeks", 1.25}, {"ears", 0.44}, {"eyes", 0.76}, {"feet", 0.9}, {"haunch", 0.95}, {"fur", 1.0}, {"teeth", 1.3}, {"tail", 0.95}, {"bush", 1.35}}, .options = {{"tail", "short"}, {"ears", "small"}}, .pattern = "grizzled",
        .colors = {{"coat", "#93714e"}, {"dark", "#3f3029"}, {"light", "#d9c39c"}, {"rust", "#bd8442"}, {"skin", "#4d3c34"}, {"nose", "#2f2522"}, {"earIn", "#7a5a46"}}, .manner = {.tail = 0, .tempo = 0.8}}},
      {"prairie", {.label = "Prairie dog", .about = "Sand coloured, upright, and always at its own front door.", .size = 1.45, .body = {{"bulk", 1.24}, {"legs", 0.86}, {"trunk", 1.08}, {"head", 0.98}, {"muzzle", 0.8}, {"blunt", 0.7}, {"cheeks", 1.2}, {"ears", 0.38}, {"eyes", 0.96}, {"feet", 0.84}, {"haunch", 0.92}, {"fur", 0.4}, {"tail", 0.72}, {"bush", 0.85}}, .options = {{"tail", "short"}, {"ears", "small"}}, .pattern = "sandy",
        .colors = {{"coat", "#c99a5f"}, {"dark", "#4a3526"}, {"light", "#f4e4c4"}, {"rust", "#b9793e"}, {"skin", "#8a6350"}, {"nose", "#3a2a26"}, {"earIn", "#a87a5c"}}, .manner = {.tail = 0, .tempo = 1.05}}},
      {"flyer", {.label = "Flying squirrel", .about = "All eyes, with a skin from wrist to ankle that turns it into a kite.", .size = 0.68, .body = {{"eyes", 1.38}, {"head", 1.06}, {"muzzle", 0.5}, {"ears", 0.8}, {"bulk", 0.92}, {"legs", 1.14}, {"hands", 1.1}, {"bush", 1.05}, {"fur", 0.5}}, .options = {{"tail", "flat"}, {"sail", "yes"}}, .pattern = "flyer",
        .colors = {{"coat", "#a08d76"}, {"dark", "#4d4037"}, {"light", "#f8f1e4"}, {"rust", "#b59468"}, {"skin", "#c99a8c"}, {"nose", "#c08478"}, {"earIn", "#d3ab9a"}, {"eyes", "#120d0c"}}, .manner = {.tail = 0, .tempo = 1.25}}},
      {"beaver", {.label = "Beaver", .about = "Builder of dams: orange teeth, webbed feet and a tail like an oar.", .size = 3.5, .body = {{"bulk", 1.5}, {"legs", 0.84}, {"trunk", 1.14}, {"head", 0.98}, {"muzzle", 1.1}, {"blunt", 1.1}, {"cheeks", 1.15}, {"ears", 0.42}, {"eyes", 0.62}, {"hands", 1.05}, {"feet", 1.45}, {"haunch", 1.0}, {"fur", 0.85}, {"teeth", 2}}, .options = {{"tail", "paddle"}, {"ears", "small"}, {"toes", "webbed"}}, .pattern = "beaver",
        .colors = {{"coat", "#74492c"}, {"dark", "#35211a"}, {"light", "#a87a4e"}, {"rust", "#9a6236"}, {"skin", "#4a3a36"}, {"tail", "#5a514e"}, {"nose", "#2a201e"}, {"earIn", "#5a3c30"}, {"teeth", "#e88a2a"}, {"claws", "#2a211e"}}, .manner = {.tail = 0, .tempo = 0.72}}},
    },
    .skeleton = [](const Traits& t) { return rodentSkeleton(t, SQUIRREL()); },
    .jawOpen = 7,
    .lidShut = 100,
    .flesh = [](Kit& k) { rodentFlesh(k, SQUIRREL()); },
    .paint = paint,
    .parts = parts,
    .channels = RODENT_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.07 ? 2.2 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 0, .wag = 3, .wagRate = 0.4, .graze = 40, .bend = 60, .tempo = 1.2},
    .gaits = RODENT_GAITS(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_squirrel() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::squirrel());
}
}  // namespace fx
