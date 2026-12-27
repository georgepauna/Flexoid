#include "../../core/builder.h"
#include "../../core/math.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../rodents.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace rodents;
using hoppers::along, hoppers::bow, hoppers::boxed, hoppers::button, hoppers::hem, hoppers::patch, hoppers::Patch, hoppers::shell, hoppers::stitches, hoppers::tape, hoppers::turned;

/** Where the hair along a tail is thickest: from nought up and down again. */
double swell(double f, double from, double by) { return sin(PI * min(1.0, from + by * f)); }
TailForm tailForm(const Traits& t) {
  const double w = t.body["bush"];
  const Str& kind = t.options["tail"];
  const auto bare = [w](double a, double b) { return [=](double f) { const double r = lerp(a, b, pow(f, 0.8)) * w; return V2{r, r}; }; };
  static const List<YZ> LONG{{0.118, -0.302}, {0.088, -0.366}, {0.053, -0.432}, {0.031, -0.506}, {0.024, -0.583}, {0.025, -0.66}, {0.034, -0.737}, {0.058, -0.81}, {0.1, -0.874}, {0.158, -0.922}};
  if (kind == "tuft") return {.line = LONG, .r = bare(0.0225, 0.0115), .kind = "thin", .hair = [](double f) { return 0.012 + 0.05 * edge(f, 0.8, 0.25); }};
  if (kind == "bush") return {
    .line = {{0.138, -0.302}, {0.132, -0.362}, {0.142, -0.422}, {0.172, -0.475}, {0.216, -0.515}, {0.27, -0.538}, {0.328, -0.542}},
    .r = [w](double f) { const double s = swell(f, 0.22, 0.75); return V2{(0.016 + 0.03 * s) * w, (0.016 + 0.027 * s) * w}; },
    .kind = "fur", .hair = [w](double f) { return (0.03 + 0.045 * swell(f, 0.15, 0.72)) * w; },
  };
  if (kind == "stub") return {.line = {{0.122, -0.305}, {0.128, -0.33}, {0.138, -0.352}}, .r = [w](double f) { return V2{(0.019 - 0.008 * f) * w, (0.017 - 0.007 * f) * w}; }, .kind = "fur", .hair = [] { return 0.012; }};
  return {.line = LONG, .r = bare(0.025, 0.0105), .kind = "bare"};
}
/** A mouse's bones as it stands about, which is crouched: 1 unit = 12 cm. The knee is at the elbow and the whole hind foot lies on the ground. */
const RodentForm& MOUSE() {
  static const RodentForm form{
    .id = "mouse",
    .joints = {
      .body = {0.216, -0.015}, .loin = {0.246, -0.112}, .hips = {0.184, -0.208}, .chest = {0.18, 0.08},
      .neck = {{0.2, 0.13}, {0.216, 0.154}}, .head = {0.222, 0.174}, .jaw = {0.22, 0.24},
      .fore = {.x = 0.053, .foot = 0.052, .blade = {0.212, 0.06}, .shoulder = {0.154, 0.132}, .elbow = {0.105, 0.074}, .wrist = {0.038, 0.105}, .ball = {0.017, 0.127}},
      .hind = {.x = 0.084, .foot = 0.087, .hip = {0.174, -0.19}, .knee = {0.13, -0.02}, .hock = {0.03, -0.196}, .ball = {0.017, -0.054}},
    },
    .head = 1.55,
    .tail = tailForm,
  };
  return form;
}

/** The hair of a guinea pig grows out of whorls: where they are, by the body's own measures. */
List<Vec3> whorls(Kit& k) {
  const V3 hips = k.j("Hips"), chest = k.j("Chest"), body = k.j("Body");
  const double hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], by = body[1], bz = body[2];
  return mapped(List<V3>{{0.2, hy + 0.02, hz - 0.02}, {-0.2, hy + 0.02, hz - 0.02}, {0.2, by, bz + 0.03}, {-0.2, by, bz + 0.03}, {0.04, by + 0.3, lerp(bz, hz, 0.5)}, {0.2, cy, cz + 0.02}, {-0.2, cy, cz + 0.02}, {0, cy + 0.3, cz}}, [&](const V3& p) { return k.flesh.onto(p, true).p; });
}

// ---- the coat ---------------------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Colors& c, const Traits& t) {
  const Where W = whereOf(p, t);
  const Notes& N = W.N;
  const double u = W.u, v = W.v, z = W.z, wild = W.wild, fine = W.fine;
  const bool head = W.head, trunk = W.trunk, body = trunk || p.part == "haunch";
  const Str &pat = t.pattern, &tail = t.options["tail"];
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &rust = c["rust"];
  double low = W.low, feet = 0.03;
  p.set(coat);
  // the inside of the legs and the lower half of the face go with the belly
  if ((W.fore || W.hind) && p.nx * p.side < -0.35) low = 0.9;
  if (head) low = 1 - edge(v + 0.004 * wild + 0.35 * max(0.0, 0.06 - z), p.part == "cheek" ? -0.008 : 0.004, 0.006);
  if (pat == "wild" || pat == "golden" || pat == "striped") {
    if (body || W.tail) p.mix(dark, (pat == "golden" ? 0.22 : 0.42) * W.back).mix(dark, 0.34 * edge(fine + 0.3 * wild, 0.55, 0.25));
    if (head) p.mix(dark, 0.34 * edge(v + 0.006 * wild, 0.055, 0.03) * (1 - edge(u, 0.026, 0.02)));
    if (trunk && p.part == "trunk") p.mix(rust, 0.5 * (1 - edge(p.y, N.back - 0.04, 0.07)) * (1 - low));
  }
  if (pat == "wild") p.mix(light, 0.94 * low);
  if (pat == "plain") p.mix(light, 0.45 * low);
  if (pat == "golden") {
    // white to the flanks, a white flash behind the cheek with a dark one before it
    if (p.part == "trunk") low = p.under(-14 + 14 * wild + 12 * jag(p, 0.05, t.seed), 5);
    if (W.fore) low = max(low, edge(p.s, 0.45, 0.05));
    p.mix(light, 0.97 * low);
    if (p.part == "cheek" || p.part == "neck" || p.part == "head") {
      const double a = z + 0.55 * (v - 0.01) + 0.003 * wild, side = edge(u, 0.036, 0.008) * (1 - edge(v, 0.038, 0.008));
      p.mix(dark, 0.75 * side * edge(a, 0.012, 0.004) * (1 - edge(a, 0.026, 0.004))).mix(light, side * edge(a, -0.014, 0.004) * (1 - edge(a, 0.012, 0.004)));
    }
  }
  if (pat == "striped") {
    // one dark line from the crown to the tail, and a flank in three arches
    if (p.part == "trunk") low = p.under(-16 + 15 * cos(((p.z - N.fore) / 0.125) * PI * 2) + 5 * wild, 5);
    p.mix(light, 0.95 * low);
    const double x = abs(p.x) + 0.003 * wild;
    if (trunk || head) p.mix(dark, 0.9 * (1 - edge(x, 0.012, 0.005)) * edge(p.ny, 0.25, 0.1) * (head ? 1 - edge(z, 0.07, 0.01) : 1));
  }
  if (pat == "hooded") {
    // the hood down to the shoulders, and a stripe on from it that comes and goes
    const double nape = p.part == "neck" ? 0.6 * p.ny - 0.8 * p.nz : 1;
    const double hood = head || p.on == "lid" ? 1
      : p.part == "neck" ? edge(nape + 0.2 * wild, -0.45, 0.06)
      : p.part == "foreleg" ? 1 - edge(p.s + 0.05 * wild, 0.3, 0.03)
      : trunk ? edge(p.z + 0.022 * wild + 0.03 * jag(p, 0.05, t.seed), N.fore - 0.045, 0.006) * (1 - p.under(-34 + 14 * wild, 6)) : 0;
    const double w = 0.02 + 0.02 * noise(0, 0, p.z, 0.06, t.seed) + 0.006 * wild;
    const double line = p.part == "trunk" ? 1 - edge(abs(p.x), w * (p.z < N.fore - 0.2 ? 0.8 + 1.6 * edge(noise(0, 1, p.z, 0.05, t.seed + 2), 0.4, 0.1) : 1), 0.005)
      : p.part == "tail" && p.on.empty() ? edge(p.ny, 0.4, 0.2) * 0.8 : 0;
    p.set(light).mix(coat, max(hood, W.ear ? 1.0 : 0.0, line * edge(p.ny, 0.1, 0.1)));
    if (hood > 0.5) p.mix(dark, 0.3 * edge(fine, 0.5, 0.3));
  }
  if (pat == "patched") {
    // three colours thrown over it in blocks, and a blaze
    const double s = t.seed * 7, a = patches(p, 0.24, 0.5, s), b = patches(p, 0.26, 0.45, s + 5);
    const double blaze = head ? 1 - edge(u + 0.002 * wild, z > N.tip - 0.05 ? 0.03 : 0.0105 + 0.01 * edge(v, 0.06, 0.03), 0.003) : 0;
    const double mid = p.part == "trunk" ? edge(p.z + 0.02 * wild, N.fore - 0.14, 0.006) * (1 - edge(p.z + 0.02 * wild, N.fore, 0.006)) : 0;
    p.set(coat).mix(dark, head ? (p.side > 0 ? edge(W.eyeD + 0.0015 * wild, 0.0275, 0.002) : 0) : a).mix(light, max(b * (head ? 0 : 1), mid, blaze));
    if (W.ear) p.set(dark);
  }
  if (pat == "coarse") {
    if (body) p.mix(rust, 0.5 * edge(cloud(p.x, p.y, p.z, 0.09, t.seed), 0.5, 0.12)).mix(dark, 0.35 * edge(fine + 0.3 * wild, 0.45, 0.3));
    p.mix(light, 0.35 * low);
    if (head) p.mix(dark, 0.75 * edge(z + 0.006 * wild - 0.2 * max(0.0, v - 0.03), N.tip - 0.036, 0.012));
    if (W.fore || p.part == "hindleg" || p.part == "foot") p.mix(dark, 0.55 * (1 - edge(p.y + 0.02 * wild, 0.12, 0.06)));
  }
  const bool tuft = tail == "tuft";
  if (W.tail && tail != "long") p.mix(dark, 0.6 * edge(W.tailAt + 0.05 * wild, tuft ? 0.8 : 0.1, 0.1) * (p.on == "brush" || tuft ? 1 : 0.6));
  if (W.ear && pat != "hooded" && pat != "patched") p.mix(c["earIn"], 0.35);
  if (pat == "patched") feet = 0.022;
  bareFeet(p, c, W, feet, pat == "patched" && patches(p, 0.24, 0.5, t.seed * 7) > 0.5 ? dark : c["skin"]);
  rodentFace(p, c, t, W);
}

void parts(Kit& k) {
  const Str tail = k.opt("tail"), ears = k.opt("ears");
  const double w = k.b("bush"), fur = k.b("fur");
  const bool coarse = k.traits.pattern == "coarse";
  RodentLook look{.claws = coarse ? 0.012 : 0.006, .whiskers = coarse ? 0.6 : 1};
  if (ears == "small") look.ear = {.wide = 0.85, .cup = 0.9};
  else if (ears == "petal") look.ear = {.wide = 1.15, .long_ = 0.95, .cup = 0.45};
  rodentParts(k, look);
  if (tail == "tuft") brush(k, {.gap = 0.02, .wide = 0.0075 * w, .rise = 0.28});
  if (tail == "bush") brush(k, {.gap = 0.022, .wide = 0.0105 * w, .rise = 0.5});
  if (k.opt("coat") == "whorls") {
    const List<Vec3> at = whorls(k);
    k.shag([](const ShagAt& q) { return q.part == "trunk" || q.part == "haunch" || (q.part == "neck" && q.s < 0.7) ? 0.95 : 0; }, {.len = 0.03 + 0.03 * fur, .wide = 0.0125, .thick = 0.36, .droop = 0.12, .points = 3, .gap = 0.0235, .rise = 0.3, .seed = 8, .way = [at](const Vec3& p) {
      const Vec3* near = &at[0];
      for (const Vec3& b : at) if (b.distanceToSquared(p) < near->distanceToSquared(p)) near = &b;
      return Vec3((p - *near).normalize().add(Vec3(0, -0.25, -0.15)));
    }});
    // the crest on its forehead
    const Vec3 o(notes(k.traits).h(0, 0.086, 0.04));
    const Skin skin = k.on("Head");
    for (int i = 0; i < 14; i++) {
      const double a = (i / 14.0) * PI * 2, r = i % 2 ? 0.008 : 0.004;
      const Onto q = k.flesh.onto(o + Vec3(sin(a) * r, 0, cos(a) * r));
      k.lock(q.p, {sin(a), 0.75, cos(a)}, {.len = 0.036, .wide = 0.0095, .thick = 0.4, .droop = 0.5, .skin = skin, .points = 3});
    }
  }
  rodentFur(k);
}

// ---- what it does ----------------------------------------------------------------------------------------------------------------------------------
/** On its hind feet, the hips over them, as somebody walks who has read about it: one foot before the other, the hands swinging against them. */
void strut(APose& p, const ClipContext& a, double u, double half, double high = 0.5) {
  stood(p, a);
  haunches(p, a, 1, 66, high);
  p.z -= 0.1;
  for (const auto& [id, d] : {std::pair("HL", 0.0), std::pair("HR", 0.5)}) {
    sole(p, id, step(u, d, 0.6), {.half = half, .mid = 0.02, .lift = 0.26, .roll = 0.25, .curl = 16, .keep = 0.4});
    p.legs[id].lay *= 0.9;
  }
  p.x += 0.13 * wave(u - 0.05);
  p.roll -= 4 * wave(u - 0.05);
  p.y += 0.05 * cos(4 * PI * (u - 0.3));
  p.hips(0, 9 * cos(2 * PI * (u - 0.05)), 0);
}
OwnClips clips() {
  using A = const ClipContext&;
  return rodentClips({
    {"Call", clip("Squeak", "voice", 1.7, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // up on its toes, everything it has into it, three times
      double w = 0;
      for (double b : {0.5, 0.74, 0.98}) { const bool last = b == 0.98; w = max(w, hold(t, b - 0.06, b, b + 0.05 + 0.06 * last, b + 0.15 + 0.08 * last)); }
      const double k = hold(t, 0, 0.44, 1.2, 1.67);
      haunches(p, a, k, 50, 0.12);
      p.y += 0.12 * w;
      p.neck({.up = 8 * w}).head({.up = 16 * w - 2, .tilt = 5 * wave(t * 1.3) * k});
      p.jaw(30 * w);
      hands(p, min(1.0, 2 * k), {.out = 0.2 + 0.1 * w, .up = -0.24 + 0.16 * w, .ahead = 0.55, .curl = 50 - 30 * w});
      p.spine({.arch = -7 * w});
      ears(p, {.back = 6 + 20 * w});
      restTail(p, a, 0);
      if (tailKind(a) == Tail::cord) p.tail({.curl = 26 * w});
      p.blink(0.75 * w);
    }, {.marks = {{"call", 0.48}}})},
    {"RunWheel", clip("Run in its wheel", "tricks", "trot", true, [](APose& p, double, double u, A a) {
      stood(p, a, 0.7);
      // the ground comes up before it and behind it, and goes away under it for ever
      const double R = 7.4, L = legOf(p.skel);
      trip(p, a, u, a.gaits["trot"]);
      p.y += 0.09 + (a.body["heels"] > 0.4 ? -0.1 : 0.6 * max(0.0, a.body["bulk"] - 1.05)) - 0.04 * cos(4 * PI * (u - 0.46));
      p.z += 0.06;
      p.up += 5;
      p.spine({.arch = -12, .left = 5 * cos(2 * PI * u)});
      p.neck({.up = 10}).head({.up = 4 + 2 * wave(u * 2)});
      for (const LegDef& l : p.skel.legs) {
        LegPose& q = p.legs[l.id];
        const double z = (p.skel.where(l.toe).z / L + q.ahead) + 0.3;
        q.up += R - sqrt(max(0.1, R * R - z * z));
        q.tip += (-asin(z / R) / D) * 0.12;
      }
      ears(p, {.back = 26 + 5 * wave(u * 2)});
      runTail(p, a, u * 2, 22, 6);
      p.blink(0.1);
    }, {.speed = 0})},
    {"Strut", clip("Walk on its hind legs", "tricks", "walk", true, [](APose& p, double, double u, A a) {
      strut(p, a, u, a.gaits["walk"].stride * 0.6 * 0.5 * 0.7);
      const double w = cos(2 * PI * (u - 0.05));
      p.neck({.up = 4, .left = -3 * w}).head({.up = 2 + 2 * wave(u * 2), .left = -4 * w});
      hands(p, 1, {.out = 0.24, .up = -0.42 + 0.06 * max(0.0, -w), .ahead = 0.4 - 0.3 * w, .curl = 40}, "FL");
      hands(p, 1, {.out = 0.24, .up = -0.42 + 0.06 * max(0.0, w), .ahead = 0.4 + 0.3 * w, .curl = 40}, "FR");
      ears(p, {.back = 4 * wave(u * 2)});
      if (tailKind(a) == Tail::cord) tailAs(p, 1, [](double f) { return -30 * (1 - f) + 34 * f; }, [u](double f) { return 16 * wave(u - 0.4 * f) * f; });
      else restTail(p, a, u);
    }, {.speed = 0.7})},
    {"Thrust", clip("Thrust, as with a sword", "fight", 1.96, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // on guard, a feint, and a lunge as long as it is itself; back on guard before anybody has seen it
      const double k = hold(t, 0, 0.58, 1.36, 1.94), feint = hold(t, 0.48, 0.6, 0.64, 0.76), draw = hold(t, 0.68, 0.84, 0.88, 0.98), go = hold(t, 0.84, 1.1, 1.18, 1.5), guard = k * (1 - go);
      haunches(p, a, k, 58, 0.3 * k);
      p.left += 34 * k - 16 * go;
      p.z += 0.5 * go - 0.08 * draw + 0.08 * feint;
      p.y -= 0.12 * go + 0.05 * draw;
      p.up -= 15 * go;
      // (the right foot goes out with it, the left stays where it was)
      p.leg("HR", {.out = 0.06 * k, .up = 0.2 * hold(t, 0.86, 0.94, 0.96, 1.04) + 0.12 * hold(t, 1.14, 1.26, 1.26, 1.41), .ahead = 0.35 * k + 0.95 * go});
      p.leg("HL", {.ahead = -0.2 * k, .lay = 1 - 0.7 * go, .toe = 30 * k});
      p.neck({.left = -20 * k + 8 * go}).head({.up = 9 * go - 2, .left = -14 * k + 6 * go});
      hands(p, min(1.0, 2 * k), {.out = 0.12, .up = -0.12 - 0.05 * go + 0.1 * draw, .ahead = 0.55 * guard + 0.98 * go + 0.25 * feint - 0.2 * draw, .curl = -6}, "FR");
      hands(p, min(1.0, 2 * k), {.out = 0.62, .up = 0.12 * k + 0.2 * go, .ahead = 0.1 - 0.35 * go, .curl = 60}, "FL");
      p.turn("RightFingers", 34 * k);
      ears(p, {.back = 10 * k + 24 * go});
      if (tailKind(a) == Tail::cord) tailAs(p, 1, [k](double f) { return lerp(-42 * (1 - f) + 2, 10 + 40 * f, k); }, [k](double f) { return 24 * f * (1 - k); });
      else restTail(p, a, 0);
      p.blink(0.15 * k);
    }, {.into = "Idle", .marks = {{"hit", 1.08}}})},
    {"Bow", clip("Bow", "feel", 2.8, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // up, one hand on the heart, the other thrown wide, and down as far as a mouse goes
      const double k = hold(t, 0, 0.62, 2.1, 2.76), d = hold(t, 0.66, 1.15, 1.5, 2.05);
      haunches(p, a, k, 60, 0.22);
      p.up -= 34 * d;
      p.z -= 0.12 * d;
      p.spine({.arch = 16 * d});
      p.neck({.up = -10 * d}).head({.up = -12 * d});
      p.leg("HR", {.ahead = -0.3 * d});
      hands(p, min(1.0, 2 * k), {.out = 0.02, .up = -0.2, .ahead = 0.42 - 0.12 * d, .curl = 60}, "FL");
      hands(p, min(1.0, 2 * k), {.out = 0.25 + 0.6 * d, .up = -0.2 + 0.3 * hold(t, 0.45, 0.75, 0.85, 1.15) - 0.1 * d, .ahead = 0.5 - 0.35 * d, .curl = 20}, "FR");
      ears(p, {.back = 16 * d});
      restTail(p, a, 0);
      p.blink(0.9 * d);
    })},
  });
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** A closed ring of `n` places: `at` gives each by its angle. */
template <class F> List<Vec3> ring(int n, F at) { return filled(n, [&](int i) { return Vec3(at((double(i) / n) * TAU)); }); }
/** Some of a line, from one place to before another. */
Edges some(const Edges& line, double from, double to) { return Edges(line.begin() + int(from), line.begin() + min(int(line.size()), int(to))); }
/** Knitting: a flat piece along a line in bands of two wools, and a fringe at its end. */
void knitted(Kit& k, const Edges& line, double wide, double thick, int bands, double fringe) {
  const int n = int(line.size()) - 1;
  const double step = double(n) / bands;
  for (int b = 0; b < bands; b++) tape(k, b % 3 == 2 ? "band" : "wool", some(line, round(b * step), round((b + 1) * step) + 1), wide, thick);
  const Edge& e = line[n];
  const Vec3 d = e.p.clone().sub(line[n - 1].p).normalize(), x = Vec3().crossVectors(d, e.n).normalize();
  if (fringe) for (int i = 0; i < 7; i++) {
    const double across = i / 3.0 - 1;
    const Vec3 a = e.p.clone().addScaledVector(x, across * wide * 0.86).addScaledVector(e.n, thick * 0.4), q = a.clone().addScaledVector(d, fringe * (0.85 + 0.3 * ((i * 5) % 3) / 2)).addScaledVector(x, across * 0.12 * fringe);
    k.cord("band", {a, a.clone().lerp(q, 0.5).addScaledVector(e.n, thick * 0.3), q}, wide * 0.13, e.skin, {.cols = 5});
  }
}

void thimble(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs;
  const Mat4 m = crownAt(k, 0.044, 0.074, 10, -9);
  const Skin s = k.on("Head");
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  const List<V2> wall{{0.0365, 0.011}, {0.0345, 0.024}, {0.0325, 0.037}, {0.0298, 0.048}, {0.0245, 0.0555}, {0.013, 0.0595}, {0.0005, 0.0605}};
  mop(k);
  List<V2> shape{{0.033, -0.006}, {0.0395, -0.0045}, {0.0412, -0.0005}, {0.0395, 0.0035}, {0.0372, 0.005}, {0.038, 0.0078}, {0.0372, 0.0102}};
  shape.insert(shape.end(), wall.begin(), wall.end());
  turned(k, "steel", shape, m, s, 34);
  turned(k, "felt", {{0.0398, -0.0075}, {0.041, -0.0055}, {0.0395, -0.003}}, m, s, 30);
  // rows of dents, every one between two of the row below it
  const Curve c = curve(mapped(wall, [](const V2& p) { return Vec3(p[0], p[1], 0); }));
  int row = 0;
  for (double f : {0.13, 0.27, 0.41, 0.55, 0.68, 0.8}) {
    const Vec3 p = c(f), d = c(f + 0.02).sub(c(f - 0.02)).normalize();
    const double n = round((TAU * p.x) / 0.0118);
    for (int j = 0; j < n; j++) {
      const double a = ((j + 0.5 * (row % 2)) / n) * TAU;
      const Vec3 out = Vec3(d.y * cos(a), -d.x, d.y * sin(a)).transformDirection(m);
      dot(k, "dent", at(cos(a) * p.x, p.y, sin(a) * p.x), out, 0.0036 * hs * (0.6 + 0.4 * (p.x / 0.036)), s, 0.0008 * hs);
    }
    row++;
  }
  for (int j = 0; j < 7; j++) {
    const double a = (j / 7.0) * TAU;
    dot(k, "dent", at(cos(a) * 0.0078, 0.0602, sin(a) * 0.0078), Vec3(0, 1, 0).transformDirection(m), 0.0026 * hs, s, 0.0008 * hs);
  }
  // held on by a red thread, tied under the chin
  k.strap("thread", N.h(0, 0.03, 0.044), {0, 0.1, 1}, {.wide = 0.0058 * hs, .thick = 0.0026 * hs, .off = 0.001, .limbs = true, .skin = [s] { return s; }});
}

void nightcap(Kit& k) {
  const double hs = notes(k.traits).hs;
  const Mat4 m = crownAt(k, 0.043, 0.07, 6, -7);
  const Skin s = k.on("Head");
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  const Curve line = curve({at(0, 0.004, 0), at(0, 0.03, -0.002), at(0.002, 0.054, -0.014), at(0.008, 0.066, -0.042), at(0.022, 0.058, -0.074), at(0.036, 0.034, -0.096), at(0.043, 0.004, -0.106)});
  mop(k);
  // the bag of it in bands, that goes over between the ears and hangs down behind one of them
  constexpr int N = 13;
  const auto r = [&](double f) { return hs * (f < 0.16 ? lerp(0.041, 0.0375, f / 0.16) : lerp(0.0375, 0.006, pow((f - 0.16) / 0.84, 0.72))) * (1 + 0.05 * sin(f * 34)); };
  for (int i = 0; i < N; i++) sweep(k.sink(i % 2 ? "linen" : "stripe"), filled(5, [&](int j) { return line((i + j / 4.0) / N); }), [&](double f) { return Girth(r((i + f) / N) * (1 + 0.05 * sin(PI * f))); }, s, {.cols = k.n(20), .caps = i == N - 1});
  // a thick knitted edge
  sweep(k.sink("cuff"), ring(40, [&](double a) { return at(cos(a) * 0.041, 0.002 + 0.0012 * sin(a * 20), sin(a) * 0.0425); }), [&](double f) { return Girth(0.0088 * hs * (1 + 0.06 * cos(f * TAU * 20))); }, s, {.closed = true, .cols = 9});
  const Vec3 e = line(1).add(Vec3(0, -0.006 * hs, 0));
  k.bead("bobble", e, 0.0125 * hs, s, {.rows = 8, .cols = 12});
  for (int i = 0; i < 40; i++) {
    const double y = 1 - (i + 0.5) / 20, a = i * 2.4, q = sqrt(1 - y * y);
    const Vec3 d(cos(a) * q, y, sin(a) * q);
    k.lock(e.clone().addScaledVector(d, 0.009 * hs), d, {.len = 0.0115 * hs, .wide = 0.0042 * hs, .thick = 0.6, .skin = s, .points = 3, .sink = "bobble"});
  }
}

void monocle(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs, r = 0.0185 * k.b("eyes") * hs, R = r * 1.3;
  const Skin s = k.on("Head");
  const Vec3 n = Vec3(1, 0.2, 0.72).normalize(), c = Vec3(N.eye).addScaledVector(n, r * 1.02), y = Vec3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = Vec3().crossVectors(y, n);
  const auto on = [&](double a, double q, double l = 0) { return Vec3(c.clone().addScaledVector(x, cos(a) * q).addScaledVector(y, sin(a) * q).addScaledVector(n, l)); };
  sweep(k.sink("gold"), ring(30, [&](double a) { return on(a, R); }), 0.0027 * hs, s, {.closed = true, .cols = 8});
  sheet(k.sink("glass"), 3, 24, [&](double u, double v, Vec3& out) { out = on(u * TAU, R * v * 0.98, r * 0.16 * (1 - v * v)); }, [&] { return s; }, n, true);
  // the little wing it is held by, and the cord from it round to the back of the neck
  const Vec3 w = on(-60 * D, R * 1.14);
  k.bead("gold", w, {0.0036 * hs, 0.0036 * hs, 0.0022 * hs}, s, {.rows = 5, .cols = 8});
  const Vec3 nape = tailor(k).n1.clone().add(Vec3(0, 0.02, -0.02)), low = orElse(k.flesh.hit(nape, {1, -0.35, 0.25}, 1), nape), back = orElse(k.flesh.hit(nape, {0.45, 1, -0.2}, 1), nape);
  const Onto q = k.flesh.onto(N.h(0.05, 0.004, 0.05));
  const Curve path = curve({w, w.clone().lerp(q.p, 0.55).addScaledVector(q.n, 0.012 * hs).add(Vec3(0.004, -0.012 * hs, 0)), q.p.clone().addScaledVector(q.n, 0.004), low.clone().add(Vec3(0.007, -0.002, 0)), low.clone().lerp(back, 0.55).add(Vec3(0.012, 0.006, 0)), back.clone().add(Vec3(0.002, 0.004, 0))});
  k.cord("cord", filled(15, [&](int i) {
    const Vec3 p = path(i / 14.0);
    if (i < 6) return p;
    const Onto e = k.flesh.onto(p);
    return Vec3(e.p.clone().addScaledVector(e.n, 0.004));
  }), 0.0021 * hs, SkinAt([&](const Vec3& p) { return p.distanceTo(w) < 0.03 * hs ? s : k.skinAt(p); }), {.cols = 5});
}

void cheese(Kit& k) {
  const Notes& N = notes(k.traits);
  const double hs = N.hs, H = 0.024, L = 0.058, W = 0.025;
  const Skin s = k.on("Head");
  const Mat4 m = Mat4().makeTranslation(Vec3(N.h(0.002, -0.036, N.tip - 0.021))).multiply(Mat4().makeRotationX(9 * D)).multiply(Mat4().makeRotationY(-14 * D)).scale(Vec3(hs, hs, hs).multiplyScalar(1.12));
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  // the wedge from above: two bites out of its point, the round side with the rind
  List<V2> line{{0.0035, 0.002}, {0.006, 0.0065}, {0.0068, 0.0072}};
  for (int i = 1; i <= 8; i++) line.push_back({lerp(0.0068, W, i / 8.0), lerp(0.0072, L, i / 8.0)});
  const auto back = filled(9, [&](int i) { const double x = lerp(W, -W, i / 8.0); return V2{x, L + 0.0062 * (1 - pow(x / W, 2))}; });
  line.insert(line.end(), back.begin() + 1, back.begin() + 8);
  for (int i = 8; i >= 1; i--) line.push_back({-lerp(0.0062, W, i / 8.0), lerp(0.0062, L, i / 8.0)});
  for (const V2& p : {V2{-0.0066, 0.0045}, V2{-0.0034, 0.0052}, V2{-0.002, 0.0012}}) line.push_back(p);
  std::reverse(line.begin(), line.end());
  slab(k, "cheese", line, H, m, s, {.round = 0.0016});
  sweep(k.sink("rind"), mapped(back, [&](const V2& p) { return at(p[0], H / 2, p[1] + 0.0006); }), Girth((H / 2 + 0.0008) * hs, 0.0026 * hs), s, {.cols = 8, .caps = true, .up = up});
  // holes: on the top and in both cut sides, with a lip round each
  const auto hole = [&](const Vec3& p, const Vec3& n, double r) {
    dot(k, "hole", p, n, {r * hs, r * 0.86 * hs}, s, 0.0005 * hs);
    const bool upright = abs(n.y) < 0.9;
    const Vec3 y = (upright ? Vec3(0, 1, 0) : Vec3(0, 0, 1)).addScaledVector(n, -(upright ? n.y : n.z)).normalize(), x = Vec3().crossVectors(y, n);
    sweep(k.sink("cheese"), ring(14, [&](double a) { return p.clone().addScaledVector(x, cos(a) * r * hs).addScaledVector(y, sin(a) * r * 0.86 * hs).addScaledVector(n, 0.0004 * hs); }), 0.0011 * hs, s, {.closed = true, .cols = 5});
  };
  for (const V3& o : {V3{0.004, 0.024, 0.0034}, V3{-0.007, 0.041, 0.0058}, V3{0.01, 0.046, 0.0042}, V3{0.001, 0.055, 0.0026}}) hole(at(o[0], H, o[1]), up, o[2]);
  static const List<V3> LEFT{{0.3, 0.013, 0.0046}, {0.62, 0.009, 0.0062}, {0.85, 0.017, 0.0035}}, RIGHT{{0.36, 0.01, 0.0052}, {0.66, 0.0155, 0.0048}, {0.88, 0.0075, 0.0038}};
  for (int g : {1, -1}) {
    const Vec3 n = Vec3(g * (L - 0.007), 0, -(W - 0.0066)).normalize().transformDirection(m);
    for (const V3& o : g > 0 ? LEFT : RIGHT) hole(at(g * lerp(0.0065, W, o[0]), o[1], lerp(0.0068, L, o[0])), n, o[2]);
  }
}

void scarf(Kit& k) {
  const Anchor a = k.need("neck");
  const Tailor t = tailor(k);
  const double w = clamp(a.r * 0.5, 0.032, 0.06), th = 0.0105;
  const Vec3 o = a.at.clone().addScaledVector(a.ahead, -0.006);
  // twice round, the second time a little lower
  k.strap("wool", o.clone().addScaledVector(a.ahead, -0.35 * w), a.ahead.clone().add(Vec3(0.12, 0, 0)), {.wide = w, .thick = th, .off = 0.004, .round = true, .skin = k.skinAt});
  k.strap("wool", o.clone().addScaledVector(a.ahead, 0.24 * w), a.ahead.clone().add(Vec3(-0.14, 0.05, 0)), {.wide = w * 0.86, .thick = th * 1.15, .off = 0.007, .round = true, .skin = k.skinAt});
  // the knot at its left, one end down over the breast, the other over the shoulder on the back
  const List<RingPoint> round = k.ring(o, a.ahead, 36, 0.012);
  const RingPoint& knot = round[13];
  const Skin s = k.skinAt(knot.p);
  const auto lay = [&](const Pts& pts, int n) {
    Edges l = along(k, pts, 0.007, n);
    for (size_t i = 0; i < l.size(); i++) l[i].p.addScaledVector(l[i].n, 0.008 * max(0.0, 1 - i / 5.0));
    return l;
  };
  const Vec3 down = orElse(k.flesh.hit({0, t.sh.y - 0.01, t.sh.z - 0.01}, {0.42, -0.42, 1}, 1), knot.p);
  const double z1 = lerp(k.j("Body")[2], k.j("Chest")[2], 0.75);
  const Vec3 up = t.side(z1, 34), far = t.side(z1 - 0.1, 44);
  knitted(k, lay({knot.p, knot.p.clone().lerp(down, 0.5), down}, 14), w * 0.42, 0.007, 7, w * 0.5);
  knitted(k, lay({knot.p, round[8].p, up, far}, 20), w * 0.42, 0.007, 10, w * 0.5);
  k.bead("wool", knot.p.clone().addScaledVector(knot.n, 0.006), {w * 0.42, w * 0.44, w * 0.34}, s, {.rows = 8, .cols = 12});
  k.cord("band", filled(7, [&](int i) {
    const double q = (i / 6.0 - 0.5) * 2.4;
    return Vec3(knot.p.clone().addScaledVector(knot.n, 0.006 + w * 0.36 * cos(q)).add(Vec3(0, sin(q) * w * 0.42, 0)));
  }), w * 0.07, s, {.cols = 6});
}

void tag(Kit& k) {
  const Anchor a = k.need("neck");
  const int n = int(max(24.0, round((TAU * a.r * 1.15) / 0.0145)));
  const List<RingPoint> chain = k.ring(a.at, a.ahead, n, 0.005, true);
  const RingPoint* low = &chain[0];
  for (const RingPoint& q : chain) if (q.p.y < low->p.y) low = &q;
  for (const RingPoint& q : chain) k.bead("steel", q.p, 0.0058, k.skinAt(q.p), {.rows = 6, .cols = 8});
  k.press(mapped(chain, [](const RingPoint& q) { return q.p; }), 0.02);
  const Tailor t = tailor(k);
  const Edge breast = t.front(0.004, 0.3, 0.42)[0];
  const Skin s = k.on("Neck1");
  const double W = 0.04, H = 0.029;
  const Vec3 n1 = Vec3(0, -0.64, 0.77).normalize(), up = Vec3(0, 0.77, 0.64).normalize(), c = breast.p.clone().addScaledVector(n1, 0.022 + 0.5 * t.fat).add(Vec3(0, 0.004, 0)), x(1, 0, 0);
  const auto p = [&](double u, double v, double l = 0) { return Vec3(c.clone().addScaledVector(x, u * W).addScaledVector(up, v * H).addScaledVector(n1, 0.005 + l)); };
  // (it hangs before the breast, a little under the upright, so that it is read when the mouse sits up)
  const auto corner = boxed(5);
  List<V2> plate = filled(28, [&](int i) { const double b = (-double(i) / 28) * TAU, e = corner(b); return V2{cos(b) * e * W, sin(b) * e * H}; });
  std::reverse(plate.begin(), plate.end());
  slab(k, "plate", plate, 0.005, Mat4().makeBasis(x, n1, up.clone().negate()).setPosition(c), s, {.round = 0.0014});
  sweep(k.sink("steel"), ring(28, [&](double b) { const double e = corner(b) * 0.98; return p(cos(b) * e, sin(b) * e, -0.0015); }), 0.0026, s, {.closed = true, .cols = 6});
  List<Vec3> under;
  for (double u : {-0.9, 0.0, 0.9}) for (double v : {-1.0, 0.0, 1.0}) under.push_back(p(u, v, -0.004));
  k.press(under, 0.034);
  // hung by a split ring through a hole in its top
  const Vec3 e = p(0, 0.78, 0.001), from = low->p.clone().add(Vec3(0, -0.002, 0)), out = n1 * 0.006;
  dot(k, "print", e, n1, 0.0044, s);
  k.cord("steel", {e.clone().addScaledVector(n1, 0.001), e.clone().lerp(from, 0.45).add(out), from + out, from.clone().lerp(e, 0.4).addScaledVector(n1, 0.001), e}, 0.0026, s, {.cols = 5});
  // No 7, stamped
  const auto pen = [&](const List<V2>& pts, double w = 0.0027) { k.cord("print", mapped(pts, [&](const V2& q) { return p(q[0], q[1], 0.0006); }), w, s, {.cols = 5}); };
  pen({{-0.68, -0.52}, {-0.68, 0.38}});
  pen({{-0.68, 0.38}, {-0.3, -0.52}});
  pen({{-0.3, -0.52}, {-0.3, 0.38}});
  pen(filled(9, [](int i) { return V2{-0.02 + 0.13 * cos(i * 0.785), 0.18 + 0.19 * sin(i * 0.785)}; }), 0.0019);
  pen({{-0.14, -0.2}, {0.1, -0.2}}, 0.0019);
  pen({{0.28, 0.42}, {0.74, 0.42}}, 0.0037);
  pen({{0.74, 0.42}, {0.55, -0.02}, {0.46, -0.58}}, 0.0037);
}

void waistcoat(Kit& k) {
  const Tailor t = tailor(k);
  const V3 bl = k.j("Loin"), bo = k.j("Body");
  const double th = 0.0068, kz = min(k.j("LeftShin")[2] + 0.056, t.sh.z - 0.1);
  const auto back = [&](const Vec3& p) { return p.y - (lerp(bl[1], bo[1], clamp((p.z - bl[2]) / (bo[2] - bl[2]), 0, 1)) - 0.045) - 0.25 * (bo[2] - p.z); };
  const auto f = [&](const Vec3& p, std::string_view part) {
    if (part != "trunk" && part != "neck") return -1.0;
    return min(p.z - lerp(kz + 0.016 * smoothstep(0.045, 0.1, abs(p.x)), bl[2] + 0.004, smoothstep(bo[1] - 0.005, bo[1] + 0.04, p.y)), t.arm(p), t.haunch(p), t.neck(p) + 0.006);
  };
  const List<Edges> tweed = shell(k, "tweed", th, [&](const Vec3& p, std::string_view part) { return min(f(p, part), -back(p)); });
  const List<Edges> silk = shell(k, "silk", th, [&](const Vec3& p, std::string_view part) { return min(f(p, part), back(p)); });
  for (const List<Edges>* all : {&tweed, &silk}) for (const Edges& l : *all) hem(k, "piping", l, {0.0036, 0.0052});
  // down the breast: the edge that is buttoned over, four buttons on it, the buttonholes sewn round
  const Edges line = t.front(th + 0.001, 0.16, 0.92);
  tape(k, "tweed", line, 0.013, 0.003);
  for (int g : {1, -1}) stitches(k, "piping", mapped(line, [&](const Edge& e) { return Edge{e.p.clone().add(Vec3(0.0098 * g, 0, 0)).addScaledVector(e.n, 0.0034), e.n, e.skin}; }), 0.001, 2);
  for (int i : {3, 8, 13, 18}) button(k, "brass", {line[i].p.clone().addScaledVector(line[i].n, 0.0032), line[i].n, line[i].skin}, 0.0074, "hole");
  // a pocket on its left with the corner of a handkerchief
  const Vec3 at = t.side(kz + 0.026, 148);
  const Patch p = patch(k, "tweed", at, {.r = {0.0185, 0.0135}, .off = th, .thick = 0.0032, .shape = boxed(6), .up = {0, 0, 1}, .hem = "piping", .edge = 0.0019});
  for (const V3& o : {V3{-0.35, -0.3, 0.9}, V3{0.1, 0.05, 1.25}, V3{0.5, 0.35, 0.8}}) {
    const Vec3 root = p(o[0], 0.55, -0.002).p, tip = p(o[0] + o[1], 0.55 + o[2], 0.004).p;
    k.lock(root, tip - root, {.len = 0.022, .wide = 0.0088, .thick = 0.35, .skin = k.skinAt(at), .points = 4, .sink = "hanky"});
  }
}

void sword(Kit& k) {
  const Tailor t = tailor(k);
  const double bodyZ = k.j("Body")[2], bodyY = k.j("Body")[1], z0 = lerp(bodyZ, k.j("Chest")[2], 0.12), fat = 0.6 * t.fat, R = clamp(0.076 * k.b("bulk"), 0.06, 0.095);
  const auto over = [&](double z, double deg, double off) {
    const Vec3 p = t.side(z, deg), n = k.flesh.normal(p, {}, true);
    return Onto{p.clone().addScaledVector(n, off), n};
  };
  const Onto near = over(z0, 30, 0);
  const Vec3 n = near.n.clone().lerp(Vec3(0.5, 0.86, 0), 0.5).normalize(), z = Vec3(0, 0, 1).addScaledVector(n, -n.z).normalize(), x = Vec3().crossVectors(n, z);
  const Skin s = k.trunkAt(near.p);
  // the thread, twice across from the right shoulder to the left side
  const Vec3 g = k.need("girth").at;
  for (const V2& o : {V2{0, 0.0085}, V2{0.013, 0.007}}) k.strap("thread", {0, g.y + 0.004, g.z - 0.004 - o[0]}, {0.5, 0.18, 1}, {.wide = o[1], .thick = 0.0045, .off = 0.003, .round = true, .skin = k.skinAt});
  // the needle under the shield, slantwise: its point behind the left flank, its eye over the right shoulder; as low as the back lets it lie
  const double L = 0.148 * max(1.0, 0.4 + 0.6 * k.b("trunk"));
  const Vec3 a = over(z0 + 0.5 * L, -26, 0.02 + fat).p, b = over(z0 - 1.6 * L, 38, 0.012 + fat).p;
  const Vec3 dir = a.clone().sub(b).normalize(), up = Vec3(0, 1, 0).addScaledVector(dir, -dir.y).normalize(), c = b.clone().addScaledVector(dir, 1.45 * L), u = Vec3().crossVectors(dir, up).normalize();
  double lift = 0;
  for (double f = -1.4; f < 0.8; f += 0.1) {
    const Vec3 q = c.clone().addScaledVector(dir, f * L), o(q.x * 0.3, bodyY - 0.05, q.z);
    Vec3 w = q - o;
    const double l = w.length();
    if (const Opt<Vec3> e = k.flesh.hit(o, w.normalize(), 1, true)) lift = max(lift, e->distanceTo(o) + 0.009 + fat - l);
  }
  const auto at = [&](double f, double e = 0) { return Vec3(c.clone().addScaledVector(dir, f * L).addScaledVector(up, lift + e)); };
  k.cord("needle", mapped(List<double>{-1.25, -1, -0.6, -0.2, 0.2, 0.62, 0.86}, [&](double f) { return at(f); }), 0.006, s, {.cols = 8});
  k.spike("needle", {at(-1.25), at(-1.42), at(-1.56)}, 0.006, s, {.cols = 8, .steps = 4});
  // (the eye of it: two wires round a slit, threaded)
  for (int e : {1, -1}) k.cord("needle", {at(0.84), at(0.9, e * 0.0056), at(0.97, e * 0.0056), at(1.04, e * 0.0056), at(1.1)}, 0.0032, s, {.cols = 6});
  k.bead("needle", at(1.1), {0.0052, 0.0052, 0.0052}, s, {.rows = 6, .cols = 8});
  k.cord("grip", {at(0.97).addScaledVector(x, 0.004), at(0.98).add(Vec3(-0.012, -0.004, 0.006)), at(0.98).add(Vec3(-0.017, -0.026, 0.002)), at(0.98).add(Vec3(-0.013, -0.045, 0.006))}, 0.0021, s, {.cols = 5});
  // a guard of a bent pin, the grip wound with thread
  for (int i = 0; i < 9; i++) {
    const Vec3 q = at(0.6 + i * 0.028);
    sweep(k.sink("grip"), ring(10, [&](double v) { return q.clone().addScaledVector(up, cos(v) * 0.0078).addScaledVector(u, sin(v) * 0.0078); }), 0.0032, s, {.closed = true, .cols = 5});
  }
  const Vec3 guard = at(0.57);
  k.cord("brass", mapped(List<double>{-1, -0.8, -0.4, 0, 0.4, 0.8, 1}, [&](double f) { return Vec3(guard.clone().addScaledVector(u, f * 0.03).addScaledVector(dir, 0.009 * f * f * f * f - 0.002)); }), 0.0036, s, {.cols = 7});
  for (int f : {1, -1}) k.bead("brass", guard.clone().addScaledVector(u, f * 0.0305).addScaledVector(dir, 0.008), 0.005, s, {.rows = 6, .cols = 8});
  // the button over it, with a rim, sewn on through its four holes
  const Mat4 m = Mat4().makeBasis(x, n, z).setPosition(near.p.clone().addScaledVector(n, 0.02 + fat)).scale(Vec3(R, R, R));
  const auto on = [&](double v, double r, double h) { return Vec3(Vec3(cos(v) * r, h, sin(v) * r).applyMatrix4(m)); };
  turned(k, "button", {{0.02, -0.02}, {0.8, -0.06}, {0.99, 0.0}, {1.03, 0.09}, {0.98, 0.17}, {0.88, 0.19}, {0.79, 0.14}, {0.68, 0.1}, {0.3, 0.13}, {0.0005, 0.14}}, m, s, 36);
  for (int i = 0; i < 4; i++) dot(k, "hole", on((i / 4.0) * TAU + PI / 4, 0.27, 0.133), n, 0.1 * R, s, 0.0008);
  for (const V2& w : {V2{45, 225}, V2{135, 315}}) for (double o : {0.03, -0.03}) k.cord("thread", {on(w[0] * D + o * 3, 0.25, 0.12), on(w[0] * D, 0.13, 0.19), on(w[1] * D, 0.13, 0.19), on(w[1] * D - o * 3, 0.25, 0.12)}, 0.0024, s, {.cols = 5});
  List<Vec3> under;
  for (double i : {-1.0, -0.5, 0.0, 0.5, 1.0}) for (double j : {-1.0, -0.5, 0.0, 0.5, 1.0}) under.push_back(near.p.clone().addScaledVector(x, i * R).addScaledVector(z, j * R));
  k.press(under, R * 0.42);
}

void satchel(Kit& k) {
  const Tailor t = tailor(k);
  const Vec3 g = k.need("girth").at;
  const double z0 = lerp(k.j("Loin")[2], k.j("Body")[2], 0.62);
  const Vec3 hip = t.side(z0, 70), n = k.flesh.normal(hip, {}, true).setZ(0).lerp(Vec3(1, 0.25, 0), 0.5).normalize(), z(0, 0, 1), y = Vec3().crossVectors(z, n).normalize();
  const Skin s = k.trunkAt(hip);
  const double W = clamp(0.122 * k.b("bulk"), 0.105, 0.155), H = W * 0.74, T = 0.04;
  const Vec3 c = hip.clone().addScaledVector(n, T / 2 + 0.006 + 0.4 * t.fat).addScaledVector(y, -0.012);
  const Mat4 m = Mat4().makeBasis(z, y, n).setPosition(c);
  const auto at = [&](double a, double b, double d) { return Vec3(Vec3(a * W * 0.5, b * H * 0.5, d * T * 0.5).applyMatrix4(m)); };
  // the bag: a cushion with corners, wider at the bottom
  constexpr int R = 13, C = 28;
  const auto pw = [](double q, double e) { return sign(q) * pow(abs(q), e); };
  Floats P(R * C * 3), G(P.size());
  for (int i = 0; i < R; i++) for (int j = 0; j < C; j++) {
    const double b = (i / 12.0 - 0.5) * PI, a = (j / 28.0) * TAU, r = pw(max(0.0, cos(b)), 0.3);
    const Vec3 p = at(pw(cos(a), 0.38) * r * (1.03 - 0.05 * sin(b)), pw(sin(b), 0.55), pw(sin(a), 0.5) * r * (0.95 - 0.16 * sin(b)));
    p.toArray(P, (i * C + j) * 3);
    (p - c).toArray(G, (i * C + j) * 3);
  }
  addGrid(k.sink("leather"), R, C, P, [&](int, int) -> const Skin& { return s; }, {.closed = true, .hint = &G});
  // two letters stick out behind the flap
  struct Letter { double a, w, tip, d; };
  for (const Letter& l : {Letter{-0.3, 0.9, -9, -0.45}, Letter{0.24, 0.8, 7, -0.1}}) {
    const Mat4 on = m.clone().multiply(Mat4().makeTranslation(l.a * W * 0.5, H * 0.5 + 0.006, l.d * T * 0.5)).multiply(Mat4().makeRotationZ(l.tip * D));
    box(k.sink("paper"), on, {l.w * W * 0.5, 0.044, 0.003}, s);
    if (l.a > 0) k.bead("wax", Vec3(0, 0.012, 0.002).applyMatrix4(on), {0.0055, 0.0055, 0.003}, s, {.rows = 6, .cols = 10});
  }
  // the flap over the front, stitched round, with a strap and a buckle
  const auto flap = [&](double u, double v, double l = 0) {
    const double f = v * 1.5, down = max(0.0, f - 0.42);
    return at(u * (1.05 - 0.16 * max(0.0, v - 0.7)), f < 0.42 ? 1.02 + 0.09 * sin((f / 0.42) * 1.57) : 1.11 - down * 1.5 + 0.14 * u * u * v, (f < 0.42 ? lerp(-0.9, 0.86, f / 0.42) : 0.86 + 0.32 * sin(min(1.0, down / 0.45) * 1.57)) + l);
  };
  for (const V2& o : {V2{1, 0.1}, V2{-1, 0}}) sheet(k.sink("dark"), 12, 14, [&](double u, double v, Vec3& out) { out = flap(u * 2 - 1, v, o[1]); }, [&] { return s; }, n * o[0]);
  List<Vec3> rim;
  for (int i = 0; i < 9; i++) rim.push_back(flap(-1, 0.1 + i * 0.1125, 0.06));
  for (int i = 0; i < 9; i++) rim.push_back(flap(-0.8 + i * 0.2, 1, 0.06));
  for (int i = 0; i < 9; i++) rim.push_back(flap(1, 1 - i * 0.1125, 0.06));
  k.cord("leather", rim, 0.0026, s, {.cols = 6});
  stitches(k, "thread", filled(27, [&](int i) { return Edge{flap(-0.86 + (i / 26.0) * 1.72, 0.93, 0.14), n, s}; }), 0.0011, 2);
  const Vec3 last = flap(0, 0.98, 0.18);
  const Curve band = curve({flap(0, 0.62, 0.18), flap(0, 0.8, 0.18), last, at(0, -0.42, 1.12)});
  tape(k, "leather", filled(9, [&](int i) { return Edge{band(i / 8.0), n, s}; }), 0.0085, 0.0032);
  buckle(k, "brass", {last.clone().addScaledVector(n, 0.005), n}, 0.021, z, SkinAt(s));
  // the strap goes over the right shoulder and between the hands
  const List<RingPoint> q = k.strap("dark", {0, g.y + 0.004, lerp(g.z, z0, 0.42)}, {0.72, 0.1, 1}, {.wide = 0.0165, .thick = 0.0045, .off = 0.003, .skin = k.skinAt});
  const double many = double(q.size());
  Edges seam;
  for (size_t i = 0; i < q.size(); i++) if (i > many * 0.52 && i < many * 0.97) seam.push_back({q[i].p, q[i].n, k.skinAt(q[i].p)});
  stitches(k, "thread", seam, 0.001, 2);
  const RingPoint& b = q[size_t(round(many * 0.86))];
  buckle(k, "brass", b, 0.019, Vec3(0.6, 0.1, 0.9), SkinAt(k.skinAt(b.p)));
  List<Vec3> under;
  for (double a : {-1.0, 0.0, 1.0}) for (double e : {-1.0, 0.0, 1.0}) under.push_back(at(a, e, -1));
  k.press(under, 0.05);
}

void tailBow(Kit& k) {
  const Notes& N = notes(k.traits);
  const TailForm& tf = N.tf;
  const bool cord = tf.kind == "bare" || tf.kind == "thin";
  const Curve c = curve(N.tail);
  const double f = cord ? 0.42 : N.tail.size() > 4 ? 0.13 : 0.3;
  const Vec3 p = c(f), d = c(f + 0.03).sub(c(f - 0.03)).normalize();
  Vec3 n = Vec3(1, 0, 0).cross(d).normalize();
  const Skin skin = k.chain(k.skel.roles.tail)(p);
  const V2 r = tf.r(f);
  const double a = r[0], b = r[1], size = cord ? 0.088 : 0.07 + 0.5 * a;
  if (n.y < 0 && abs(d.y) < 0.8) n.negate();
  // (on a tail that stands up it is tied at the back)
  if (abs(d.y) >= 0.8 && n.z > 0) n.negate();
  Vec3 at = p.clone().addScaledVector(n, b + 0.004 + (cord ? 0 : 0.5 * (tf.hair ? tf.hair(f) : 0) * 0.5));
  sweep(k.sink("ribbon"), ring(16, [&](double q) { return p.clone().add(Vec3(sin(q) * (a + 0.003 + (cord ? 0 : 0.008)), 0, 0)).addScaledVector(n, cos(q) * (b + 0.003 + (cord ? 0 : 0.008))); }), size * 0.085, skin, {.closed = true, .cols = 7});
  // (it leans back, to be seen from behind as well as from above)
  const Vec3 face = n.clone().multiplyScalar(0.7).addScaledVector(d, 0.72).normalize(), y = d.clone().multiplyScalar(-0.7).addScaledVector(n, 0.72).normalize(), x = Vec3().crossVectors(y, face).normalize();
  at.addScaledVector(n, size * 0.16);
  bow(k, "ribbon", at, face, size, skin, {.ends = 0.62, .up = y});
  for (int g : {1, -1}) sweep(k.sink("edge"), filled(9, [&](int i) {
    const double v = -1 + i / 4.0;
    return Vec3(at.clone().addScaledVector(x, g * size * (1.045 - 0.08 * v * v)).addScaledVector(y, size * (v * 0.46 + 0.1)).addScaledVector(face, size * 0.13));
  }), size * 0.035, skin, {.cols = 6, .caps = true});
}

List<WearDef> wardrobe() {
  const List<Str> kin{"mouse", "squirrel"};
  return {
    {.id = "mouse-thimble", .label = "Thimble helmet", .about = "Found under a sewing box. Dented once, by a cat, and worn since.", .slot = "head",
     .channels = {{"steel", {"metal", "#b9c0c6"}}, {"dent", {"metal", "#6c747c"}}, {"thread", {"braid", "#b8483c"}}, {"felt", {"felt", "#d8c39a"}}}, .for_ = kin, .build = thimble},
    {.id = "mouse-nightcap", .label = "Nightcap", .about = "Striped, with a bobble at the end, and never on straight.", .slot = "head",
     .channels = {{"stripe", {"cloth", "#5d82a8"}}, {"linen", {"cloth", "#f2ead6"}}, {"cuff", {"knit", "#fbf6ea"}}, {"bobble", {"felt", "#d85a4a"}}}, .for_ = kin, .build = nightcap},
    {.id = "mouse-monocle", .label = "Monocle", .about = "For reading the small print on a cheese.", .slot = "face",
     .channels = {{"gold", {"metal", "#d6a640"}}, {"glass", {"glass", "#7fb0bd", 0.1}}, {"cord", {"cloth", "#2c2530"}}}, .for_ = kin, .build = monocle},
    {.id = "mouse-cheese", .label = "Wedge of cheese", .about = "Carried by one corner. It suits everything that is done with the hands at the mouth.", .slot = "face",
     .channels = {{"cheese", {"rubber", "#f4c542"}}, {"hole", {"rubber", "#c98f1e"}}, {"rind", {"leather", "#c5562e"}}}, .for_ = kin, .build = cheese},
    {.id = "mouse-scarf", .label = "Knitted scarf", .about = "Two wools, both ends of a ball. One end always hangs behind.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c2453d"}}, {"band", {"knit", "#f1dfb4"}}}, .for_ = kin, .build = scarf},
    {.id = "mouse-tag", .label = "Laboratory number", .about = "A plate on a chain of beads. It answers to its name as well.", .slot = "neck",
     .channels = {{"steel", {"metal", "#c6ccd0"}}, {"plate", {"metal", "#e8c25a"}}, {"print", {"plastic", "#3a3532"}}}, .for_ = kin, .build = tag},
    {.id = "mouse-waistcoat", .label = "Waistcoat", .about = "Check before, silk behind, four buttons and a pocket. The last button is left open, as it should be.", .slot = "body",
     .channels = {{"tweed", {"check", "#4f7a58"}}, {"silk", {"stripe", "#8f3f4a"}}, {"piping", {"cloth", "#ecd59a"}}, {"brass", {"metal", "#dcae48"}}, {"hole", {"cloth", "#33281f"}}, {"hanky", {"cloth", "#f6efe2"}}}, .for_ = kin, .build = waistcoat},
    {.id = "mouse-sword", .label = "Needle and button", .about = "A darning needle for a sword, a coat button for a shield, and both carried on a length of thread.", .slot = "back",
     .channels = {{"needle", {"metal", "#cdd3d8"}}, {"button", {"plastic", "#c94a3a"}}, {"hole", {"plastic", "#5a1f1b"}}, {"thread", {"braid", "#e6cf9c"}}, {"grip", {"braid", "#3f5f86"}}, {"brass", {"metal", "#cf9f42"}}}, .for_ = kin, .build = sword},
    {.id = "mouse-satchel", .label = "Courier's satchel", .about = "For letters no bigger than a stamp. Delivered by the back door, at night.", .slot = "back",
     .channels = {{"leather", {"leather", "#9a5f34"}}, {"dark", {"leather", "#5d3821"}}, {"brass", {"metal", "#d3a748"}}, {"thread", {"cloth", "#f0d9a6"}}, {"paper", {"cloth", "#f7f0dd"}}, {"wax", {"rubber", "#b8322c"}}}, .for_ = kin, .build = satchel},
    {.id = "mouse-bow", .label = "Bow on the tail", .about = "Tied half way down a bare tail, or at the root of a bushy one.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#5a7fc0"}}, {"edge", {"cloth", "#dfe8f6"}}}, .for_ = kin, .build = tailBow},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------------
SpeciesDef mouse() {
  return {
    .id = "mouse",
    .label = "Mouse",
    .about = "Two ears, a nose, and gone.",
    .group = "small",
    .plan = "quadruped",
    .scale = 0.12,
    .sliders = RODENT_SLIDERS(),
    .options = {{"tail", {"Tail", {"long", "tuft", "bush", "stub"}}}, {"ears", {"Ears", {"round", "small", "petal"}}}, {"coat", {"Coat", {"smooth", "whorls"}}}},
    .patterns = {"wild", "plain", "hooded", "golden", "striped", "patched", "coarse"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#94806a"}, {"dark", "#4d4138"}, {"light", "#e9dfce"}, {"rust", "#b08657"}, {"skin", "#e3a698"}, {"tail", "#cf9a8c"}, {"eyes", "#1b1311"}, {"pupil", "#0d0a0a"}, {"nose", "#dc8f86"}, {"earIn", "#e6a99c"}, {"teeth", "#f0dcae"}, {"claws", "#efe0cf"}, {"mouth", "#a14a50"}, {"lips", "#7a4742"}, {"rim", "#33261f"}},
    .breeds = {
      {"house", {.label = "House mouse", .about = "Grey-brown, all ears and tail. Lives behind the skirting board."}},
      {"white", {.label = "White mouse", .about = "Snow white with ruby eyes, and used to being looked at.", .pattern = "plain",
        .colors = {{"coat", "#f3efe8"}, {"dark", "#cbbdb2"}, {"light", "#fffdf8"}, {"eyes", "#e2566a"}, {"pupil", "#8a1226"}, {"skin", "#f0b3aa"}, {"tail", "#eab0a6"}, {"nose", "#eba39c"}, {"earIn", "#f2b9b0"}, {"lips", "#9a5a58"}, {"rim", "#d09a94"}}}},
      {"field", {.label = "Field mouse", .about = "Rust red over white, with bigger eyes, longer feet and the longest jump.", .size = 1.08, .body = {{"eyes", 1.14}, {"ears", 1.12}, {"tail", 1.14}, {"feet", 1.22}, {"haunch", 1.12}, {"legs", 1.1}, {"bulk", 0.92}},
        .colors = {{"coat", "#b4773f"}, {"dark", "#5c3a22"}, {"light", "#f8efdf"}, {"rust", "#c98a45"}, {"skin", "#e8b3a2"}, {"earIn", "#d99a86"}}, .manner = {.tempo = 1.35}}},
      {"rat", {.label = "Brown rat", .about = "Three times the mouse, with a long nose, a scaly tail and a plan.", .size = 2.6, .body = {{"bulk", 1.12}, {"trunk", 1.16}, {"head", 0.8}, {"muzzle", 1.7}, {"blunt", 0.28}, {"ears", 0.68}, {"eyes", 0.76}, {"legs", 1.05}, {"tail", 0.95}, {"bush", 1.35}, {"hands", 1.05}, {"feet", 1.05}, {"teeth", 1.25}, {"fur", 0.7}},
        .colors = {{"coat", "#7b624b"}, {"dark", "#3b2f27"}, {"light", "#b8a68e"}, {"rust", "#8f7049"}, {"skin", "#cc9486"}, {"tail", "#a87c70"}, {"earIn", "#c08a7c"}, {"teeth", "#dfae52"}}, .manner = {.tempo = 1.05}}},
      {"hooded", {.label = "Hooded rat", .about = "White with a dark hood and a stripe down its back. Knows its name.", .size = 2.4, .body = {{"bulk", 1.08}, {"trunk", 1.12}, {"head", 0.84}, {"muzzle", 1.55}, {"blunt", 0.3}, {"ears", 0.74}, {"eyes", 0.8}, {"legs", 1.02}, {"tail", 0.95}, {"bush", 1.3}, {"teeth", 1.15}, {"fur", 0.5}}, .pattern = "hooded",
        .colors = {{"coat", "#40383a"}, {"dark", "#221d20"}, {"light", "#f5f0e7"}, {"skin", "#eab0a4"}, {"tail", "#dca396"}, {"earIn", "#b98078"}, {"teeth", "#e6bb62"}}, .manner = {.tempo = 1.05}}},
      {"hamster", {.label = "Golden hamster", .about = "A purse with legs: whatever it finds goes in its cheeks.", .size = 1.55, .body = {{"bulk", 1.3}, {"trunk", 0.86}, {"legs", 0.84}, {"head", 0.98}, {"muzzle", 0.4}, {"blunt", 0.6}, {"cheeks", 1.5}, {"ears", 0.6}, {"eyes", 0.98}, {"feet", 0.78}, {"haunch", 0.92}, {"fur", 0.8}}, .options = {{"tail", "stub"}}, .pattern = "golden",
        .colors = {{"coat", "#cf8c43"}, {"dark", "#5d3a20"}, {"light", "#fbf2e0"}, {"rust", "#dca45c"}, {"earIn", "#a98478"}, {"teeth", "#e8c06a"}}, .manner = {.tempo = 1.05}}},
      {"dwarf", {.label = "Dwarf hamster", .about = "A grey ball with one stripe, not much bigger than a walnut.", .size = 0.82, .body = {{"bulk", 1.32}, {"trunk", 0.74}, {"legs", 0.86}, {"head", 1.04}, {"muzzle", 0.3}, {"blunt", 0.55}, {"cheeks", 1.25}, {"ears", 0.58}, {"eyes", 1.12}, {"feet", 0.8}, {"haunch", 0.9}, {"fur", 0.75}}, .options = {{"tail", "stub"}}, .pattern = "striped",
        .colors = {{"coat", "#9d958f"}, {"dark", "#37302f"}, {"light", "#f6f1e8"}, {"rust", "#b0a08e"}, {"earIn", "#b89a92"}}, .manner = {.tempo = 1.25}}},
      {"guinea", {.label = "Guinea pig", .about = "Long and low, in three colours that all grow in different directions.", .size = 2.9, .body = {{"bulk", 1.3}, {"trunk", 1.16}, {"legs", 0.82}, {"head", 0.96}, {"muzzle", 1.0}, {"blunt", 1.05}, {"cheeks", 1.2}, {"ears", 0.62}, {"eyes", 0.82}, {"feet", 0.8}, {"haunch", 0.88}, {"fur", 0.8}, {"teeth", 1}}, .options = {{"tail", "stub"}, {"ears", "petal"}, {"coat", "whorls"}}, .pattern = "patched",
        .colors = {{"coat", "#c97b35"}, {"dark", "#362a27"}, {"light", "#f6efe2"}, {"skin", "#dba294"}, {"earIn", "#b98a7e"}, {"nose", "#c98a80"}}, .manner = {.tail = 0, .tempo = 0.95}}},
      {"gerbil", {.label = "Gerbil", .about = "Sand coloured, on long hind feet, with a tuft at the end of its tail.", .size = 1.25, .body = {{"legs", 1.22}, {"haunch", 1.14}, {"feet", 1.38}, {"ears", 0.62}, {"eyes", 1.18}, {"head", 0.98}, {"muzzle", 0.8}, {"tail", 0.92}, {"bulk", 0.98}, {"fur", 0.6}}, .options = {{"tail", "tuft"}},
        .colors = {{"coat", "#cc9857"}, {"dark", "#5a3f2a"}, {"light", "#f8eedb"}, {"rust", "#dcab69"}, {"skin", "#e2b49c"}, {"earIn", "#d8a48c"}, {"claws", "#3a2f2a"}}, .manner = {.tempo = 1.2}}},
      {"chinchilla", {.label = "Chinchilla", .about = "So much fur that nobody has found the animal, with ears like saucers.", .size = 2.8, .body = {{"bulk", 1.2}, {"trunk", 0.9}, {"head", 1.02}, {"muzzle", 0.7}, {"blunt", 0.45}, {"cheeks", 1.15}, {"ears", 1.12}, {"eyes", 1.14}, {"feet", 1.1}, {"haunch", 1.12}, {"fur", 1.25}}, .options = {{"tail", "bush"}}, .pattern = "plain",
        .colors = {{"coat", "#8f97a5"}, {"dark", "#3f434f"}, {"light", "#eceef0"}, {"skin", "#c7a7a2"}, {"earIn", "#b99a9a"}, {"nose", "#b98a88"}, {"teeth", "#e2b45c"}}, .manner = {.tail = 0, .tempo = 1.1}}},
      {"capybara", {.label = "Capybara", .about = "As big as a sheep and the calmest creature on any bank. Everybody sits on it.", .size = 12, .body = {{"legs", 1.32}, {"limbs", 1.5}, {"trunk", 1.14}, {"bulk", 1.24}, {"head", 0.98}, {"muzzle", 1.75}, {"blunt", 1.6}, {"cheeks", 0.95}, {"ears", 0.4}, {"eyes", 0.56}, {"hands", 1.35}, {"feet", 1.12}, {"heels", 0.9}, {"haunch", 1.04}, {"fur", 0.45}, {"teeth", 0.7}}, .options = {{"tail", "stub"}, {"ears", "small"}}, .pattern = "coarse",
        .colors = {{"coat", "#9a6a3f"}, {"dark", "#3f2b20"}, {"light", "#c39a68"}, {"rust", "#b5824c"}, {"skin", "#5a4438"}, {"nose", "#3a2a24"}, {"earIn", "#6e4c3a"}, {"teeth", "#e0b65e"}, {"claws", "#2f2622"}, {"eyes", "#2a1a12"}}, .manner = {.tail = 0, .tempo = 0.62}}},
      {"pup", {.label = "Mouse pup", .about = "Two weeks old and just out of the nest: a head, and hardly anything to carry it.", .size = 0.78, .body = {{"head", 1.3}, {"ears", 0.62}, {"eyes", 1.12}, {"legs", 0.92}, {"trunk", 0.76}, {"muzzle", 0.3}, {"blunt", 0.3}, {"tail", 0.72}, {"bulk", 0.98}, {"cheeks", 1.15}, {"feet", 0.9}, {"fur", 0.2}, {"teeth", 0}},
        .colors = {{"coat", "#a8927c"}, {"light", "#efe3d3"}, {"skin", "#eab0a4"}, {"tail", "#e0a79a"}}, .manner = {.tempo = 1.02}}},
    },
    .skeleton = [](const Traits& t) { return rodentSkeleton(t, MOUSE()); },
    .jawOpen = 7,
    .lidShut = 100,
    .flesh = [](Kit& k) { rodentFlesh(k, MOUSE()); },
    .paint = paint,
    .parts = parts,
    .channels = RODENT_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.07 ? 2.2 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 0, .wag = 4, .wagRate = 0.5, .graze = 40, .bow = 0.8, .bend = 60, .tempo = 1.2},
    .gaits = RODENT_GAITS(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_mouse() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::mouse());
}
}  // namespace fx
