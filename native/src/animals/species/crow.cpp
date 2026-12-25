#include "../../core/prims.h"
#include "../birds.h"
#include "../clips/bird.h"
#include "../paint.h"
#include "../wear.h"
#include "eagle.h"
#include "owl.h"

namespace fx::animals {

namespace {

using namespace birds;
using namespace bird_clips;
using eagle::airborne, eagle::between, eagle::clip, eagle::facing, eagle::foremost, eagle::InTrunk, eagle::inTrunk, eagle::level, eagle::loop, eagle::OPEN, eagle::ribbonOn, eagle::Shank, eagle::shankOf, eagle::Shell, eagle::shell,
  eagle::spread, eagle::TUCK, eagle::tuckLegs, eagle::underwing, eagle::upon, eagle::upright;

// ---- the build -------------------------------------------------------------------------------------------------------------------------------------
const BirdJoints& JOINTS() {
  static const BirdJoints joints{
    .body = {0.485, -0.02}, .hips = {0.42, -0.115}, .chest = {0.55, 0.075}, .neck = {{0.63, 0.122}, {0.68, 0.146}}, .head = {0.735, 0.162}, .jaw = {0.734, 0.212}, .beak = {0.722, 0.41}, .eye = {0.0505, 0.779, 0.224},
    .tail = {{0.4, -0.19}, {0.27, -0.41}},
    .leg = {.x = 0.07, .foot = 0.08, .hip = {0.395, -0.03}, .knee = {0.32, 0.05}, .hock = {0.18, -0.035}, .ball = {0.022, 0.02}},
    .toes = {{"In", {0.082, -26}}, {"Mid", {0.112, 2}}, {"Out", {0.086, 30}}, {"Back", {0.078, 180}}},
    .wing = {.x = {0.092, 0.142, 0.134, 0.104}, .shoulder = {0.605, 0.075}, .elbow = {0.445, -0.115}, .wrist = {0.555, 0.1}, .tip = {0.415, -0.08}, .lie = Five{-59, -56, -55, -57, -59}},
  };
  return joints;
}
const BirdWays& WAYS() {
  static const BirdWays ways{.bob = 0.55, .waddle = 1.7, .legs = "behind", .neck = 0.6, .open = {.arm = -14, .fore = 26, .hand = -10, .quills = {-98, -94, -80, -40, -2}}, .beat = {.up = 50, .down = 42, .fold = 0.58, .rate = 3.4}, .fan = 20};
  return ways;
}
double headOf(const Traits& t) { return t.body["head"] * (1 + 0.16 * t.toon); }
BirdJoints jointsOf(const Traits& t) {
  const auto& b = t.body;
  BirdJoints j = shapedBird(JOINTS(), {.legs = b["legs"], .neck = b["neck"], .tail = 0.6 + 0.4 * b["tail"], .wing = b["wings"], .toes = b["feet"], .head = headOf(t), .wide = 0.4 + 0.6 * b["bulk"], .stance = b["stance"]});
  // (the beak's end goes by how long that is)
  const double root = j.head[1] + 0.082 * headOf(t);
  j.beak = {j.beak[0] - 0.05 * (b["bend"] - 0.3) * b["beak"], root + (j.beak[1] - root) * b["beak"]};
  return j;
}
struct Face { BirdJoints j; };
const BirdJoints& faceOf(const Traits& t) { return t.kept.get<Face>([&] { return Face{jointsOf(t)}; }).j; }
/** A place in the trunk's own frame: up from its axis, along it. */
V2 lying(const Traits& t, double y, double z) {
  const BirdJoints& j = faceOf(t);
  const double a = atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]), C = cos(a), S = sin(a), dy = y - j.body[0], dz = z - j.body[1];
  return {dy * C - dz * S, dz * C + dy * S};
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
using Cs = Rec<RGB>;
/** How far to the front of the neck a place is: 1 the middle of the throat, -1 the nape. */
double fore(const Traits& t, const Spot& p) {
  const BirdJoints& j = faceOf(t);
  const YZ l[] = {j.chest, j.neck[0], j.neck[1], j.head};
  int i = 0;
  while (i < 2 && p.y > l[i + 1][0]) i++;
  const double z = p.z - lerp(l[i][1], l[i + 1][1], clamp((p.y - l[i][0]) / either(l[i + 1][0] - l[i][0], 1), 0, 1));
  return z / either(hypot(z, p.x), 1);
}
/** The head: the crown, the nape behind the eye, the throat, and what is drawn in it. */
void head(Spot& p, const Cs& c, const Traits& t, const Barb* b = nullptr) {
  const BirdJoints& j = faceOf(t);
  const double hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs, ey = (j.eye[1] - j.head[0]) / hs, ez = (j.eye[2] - j.head[1]) / hs, back = ez - z;
  const Str& pat = t.pattern;
  p.set(c["head"]);
  // the cap ends behind the eye and a little under it
  p.mix(c["nape"], edge(back + 0.35 * (y - ey), pat == "naped" ? 0.024 : 0.085, 0.012));
  p.mix(c["throat"], edge(-(y - ey) - 0.03 - 0.25 * back, 0, 0.008) * (1 - edge(back, 0.07, 0.02)));
  if (pat == "jay") {
    p.mix(c["dark"], edge(0.0175 - hypot((back + 0.022) * 0.55, (y - ey + 0.05 + 0.25 * back) * 0.85), 0, 0.004));
    if (y > ey + 0.012) p.mix(c["light"], 0.75 * edge(back, -0.045, 0.02) * (1 - edge(back, 0.04, 0.03))).mix(c["dark"], b && abs(b->u) < 0.5 && b->v > 0.3 ? 0.9 : 0);
  }
  if (pat == "speckled") p.mix(c["light"], b ? 0.95 * edge(b->v, 0.6, 0.05) * (1 - edge(abs(b->u), 0.55, 0.2)) * (y > ey + 0.018 ? 0 : 1) : 0);
}
void plume(Spot& p, const Barb& b, const Cs& c, const Traits& t) {
  const Str &pat = t.pattern, &kind = b.kind;
  const bool quill = kind == "primary" || kind == "secondary" || kind == "tertial", tail = kind == "tail", rump = kind == "uppertail" || kind == "undertail", small = !quill && !tail;
  const double rim = small ? max(edge(abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : max(edge(abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05));
  const auto [up, along] = lying(t, p.y, p.z);
  const bool front = kind == "body" && up < -0.01 && (p.nz > 0.1 || up < -0.045);
  p.set(c[kind == "fluff" ? "legging" : front ? "breast" : "coat"]);
  if (kind == "hackle") p.set(c["nape"]).mix(c["throat"], edge(fore(t, p), 0.34, 0.12));
  if (kind == "beard") p.set(c["throat"]);
  if (kind == "head" || kind == "crest") head(p, c, t, &b);
  if (kind == "bristle") p.set(c["bristle"]);
  if (tail) p.set(c["tail"]);
  if (rump) p.set(c["rump"]);
  if (quill) p.set(c["wing"]).mix(c["coat"], kind == "tertial" && pat == "jay" ? 0.4 : 0);
  if (kind == "covert" || kind == "lesser") p.mix(c["wing"], kind == "covert" ? 0.85 : 0.55);
  if (kind == "under") p.set(c["lining"]);
  if (pat == "pied") {
    // white below, over the shoulders, and in the hand of the wing where it opens
    if (front) p.mix(c["light"], along < 0.142 ? 1 : 0);
    if (kind == "lesser" || (kind == "covert" && b.i < 0.34) || (kind == "tertial" && b.v < 0.5)) p.set(c["light"]);
    if (kind == "primary") p.mix(c["light"], edge(b.v, 0.3, 0.03) * (1 - edge(b.v, 0.86, 0.03)) * (abs(b.u) < 0.72 ? 1 : 0));
    if (kind == "under") p.set(c["wing"]);
  }
  if (pat == "jay") {
    // a blue ladder at the wrist, a white window behind it
    if (kind == "covert" && b.i > 0.46) { const double f = b.v * 4.6 + 0.2 * abs(b.u), d = abs(f - floor(f) - 0.5) * 2; p.set(c["patch"]).mix(c["light"], 0.35 * edge(d, 0.6, 0.1)).mix(c["dark"], 0.95 * (1 - edge(d, 0.36, 0.08))); }
    if (kind == "secondary") p.mix(c["light"], edge(b.v, 0.36, 0.03) * (1 - edge(b.v, 0.68, 0.03)));
    if (kind == "primary") p.mix(c["light"], 0.7 * edge(b.u, 0.4, 0.1));
    if (rump) p.set(c["light"]);
  }
  if (pat == "speckled" && small && !rump && kind != "under" && kind != "head" && kind != "bristle" && kind != "covert") p.mix(c["light"], 0.95 * edge(b.v, 0.6, 0.05) * (1 - edge(abs(b.u), 0.5, 0.2)));
  if (pat == "speckled" && (tail || rump)) p.mix(c["light"], tail ? edge(b.v, 0.86, 0.02) : 1);
  // black is never only black: on one vane of a feather lies the sky, and its rim is lighter; a pale one has a dark rim
  const double sum = p.c[0] + p.c[1] + p.c[2];
  const bool dark = sum < 0.75, pale = sum > 1.7;
  if (dark) p.mix(c[small ? "sheen" : "gloss"], (small ? 0.3 : 0.55) * edge(b.u, 0.15, 0.4) * (0.3 + 0.8 * noise(p.x, p.y, p.z, 0.05, 5))).mix(c["sheen"], 0.42 * rim);
  else p.tone(1 - (pale ? 0.16 : 0.24) * rim);
  if (abs(b.u) < 0.05 && !small) p.tone(pale ? 0.8 : dark ? 0.72 : 1.25);
}

/** A jay's crest, that stands on its head. */
void topknot(Kit& k, const Kit::Local& h, double hs) {
  if (k.opt("crest") == "none") return;
  const Skin H = k.on(k.skel.has("Crest") ? "Crest" : "Head");
  constexpr int n = 16;
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1), x = (((i * 7) % n) / 15.0 - 0.5) * 0.07, l = lerp(0.062, 0.082, sin(f * PI)) * hs * k.b("crest");
    const Onto o = k.flesh.onto(h(x, 0.11, lerp(0.07, -0.03, f)));
    const Vec3 d = Vec3(x * 4, lerp(0.75, 0.3, f), -1).normalize(), p = o.p.clone().addScaledVector(o.n, -0.005 * hs);
    feather(k, "crest", {.line = {p, p.clone().addScaledVector(d, l * 0.5), p.clone().addScaledVector(d, l).add(Vec3(0, -0.012 * hs, 0))}, .out = o.n, .wide = 0.0135 * hs, .tip = 0.5, .cup = 0.3, .fine = 4, .skin = H, .i = f});
  }
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
/** The beard and the throat under it swollen with a word. */
void swell(APose& p, double k) { if (k > 0.001) p.scales.set("Throat", {1 + 0.2 * k, 1 + 0.16 * k, 1 + 0.5 * k}), p.turn("Throat", -16 * k); }
/** One eye turned on a thing ahead of it: the head to one side (`left` over 0: the right eye), tipped towards it. */
void oneEye(APose& p, const ClipContext& a, double left, double tilt, double up, const HeadMove& at = {}) {
  neckTo(p, a.L, headAt(p, at).add(Vec3(p.x * a.L * 0.4, p.y * a.L * 0.8, p.z * a.L * 0.8)), {.up = level(a) + up, .left = left, .tilt = tilt});
}

/** Craaa, craaa, craaa: each one is thrown out from the tail up, with the wings half lifted and the tail spread. */
void caw(APose& p, double t, const ClipContext& a, std::initializer_list<V2> notes, double k) {
  double n = 0, w = 0;
  for (const auto& [b, l] : notes) n += hold(t, b - 0.09, b, b + l, b + l + 0.16), w += hold(t, b - 0.3, b - 0.14, b - 0.1, b);
  const double rough = n * wave(t * 13);
  over(p, a, 0.15 * wave(t * 0.5) * k);
  p.up += -13 * n + 5 * w + 0.5 * rough;
  p.y -= 0.07 * k + 0.05 * n - 0.03 * w;
  neckTo(p, a.L, headAt(p, {.up = -0.02 * k - 0.2 * n + 0.08 * w, .ahead = 0.1 * k + 0.3 * n - 0.12 * w}).add(Vec3(0, p.y * a.L * 0.6, 0)), {.up = level(a) + 3 * k + 13 * n - 7 * w, .tilt = 4 * wave(t * 0.7) * k});
  p.jaw(29 * n + 1.5 * rough);
  swell(p, 0.25 * k + 0.75 * n);
  wings(p, a, {.spread = 0.05 * k + 0.12 * n, .raise = 7 * k + 15 * n + 2 * rough, .sweep = 4 * n});
  p.tail({.up = 4 * k - 9 * n});
  fan(p, 5 * k + 26 * n);
  p.turn("Crest", 30 * k + 14 * n);
  p.blink(max(0.5 * n, blinks(t, 0.12)));
}
/** A magpie's, a jay's: a rattle, and the tail goes with it. */
void chatter(APose& p, double t, const ClipContext& a) {
  const double k = hold(t, 0.05, 0.3, 2.3, 2.75), n = hold(t, 0.36, 0.42, 1.05, 1.15) + hold(t, 1.42, 1.48, 2.2, 2.3), r = n * wave(t * 9.5);
  p.up += -7 * k + 1.4 * r;
  p.y += 0.03 * k;
  neckTo(p, a.L, headAt(p, {.up = 0.12 * k + 0.02 * r, .ahead = 0.06 * k + 0.05 * r}), {.up = level(a) + 8 * k + 3 * r, .left = 16 * wave(t * 0.55) * k});
  p.jaw(13 * n + 9 * r);
  swell(p, 0.5 * n);
  wings(p, a, {.raise = 6 * k + 3 * r});
  p.tail({.up = 16 * k + 9 * r, .left = 5 * wave(t * 1.1) * k});
  fan(p, 9 * k);
  p.turn("Crest", 40 * k);
  p.blink(blinks(t, 1.25, 2.6));
}
/** The beard hangs from the breast as much as from the neck: where that is laid back over the shoulder, it stays below. */
OwnClips hanging(OwnClips clips) {
  for (auto& [name, c] : clips) {
    if (!c || name == "Stand") continue;
    c->fn = [was = c->fn](APose& p, double t, double u, const ClipContext& a) {
      was(p, t, u, a);
      const Quat* q = p.turns.get("Neck1");
      if (!q) return;
      const double k = smoothstep(25, 75, 2 * acos(min(1.0, abs(q->w))) * 57.3);
      if (!(k > 0)) return;
      Quat back = Quat().slerp(q->clone().invert(), k);
      const Quat* throat = p.turns.get("Throat");
      p.turns.set("Throat", back.multiply(throat ? *throat : Quat()));
    };
  }
  return clips;
}

/** On the ground, and what it is up to there. */
OwnClips afoot() {
  return {
    {"Idle", clip("Stand", "stand", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // nothing about it is slow: it looks, and looks again with the other eye; the wings are shuffled into place, the tail twitches
      const double left = darts(t, {{0, 0}, {0.7, 38}, {1.5, 54}, {2.3, -14}, {3.1, -58}, {4.4, -44}, {5.3, 22}, {6.6, 0}}, 0.13), tilt = darts(t, {{0, 0}, {1.5, 14}, {2.3, 0}, {3.1, -20}, {4.4, -6}, {5.3, 9}, {6.6, 0}}, 0.13);
      const double up = darts(t, {{0, 0}, {1.5, -8}, {2.3, 4}, {3.1, -14}, {4.4, 2}, {6.6, 0}}, 0.13), flick = hold(t, 2.52, 2.6, 2.64, 2.76) + 0.8 * hold(t, 2.8, 2.88, 2.92, 3.06), shuffle = hold(t, 5.7, 5.8, 6.1, 6.3);
      over(p, a, keys(t, {{0, 0.2}, {2.1, 0.25}, {2.9, -0.5}, {6.0, -0.45}, {7.2, 0.2}, {8, 0.2}}));
      p.breathe(u * 4, 0.8);
      neckTo(p, a.L, headAt(p, {.up = 0.012 * wave(u * 4) - 0.05 * min(1.0, abs(tilt) / 20), .left = left * 0.0014}), {.up = level(a) + up, .left = left, .tilt = tilt});
      wings(p, a, {.spread = 0.05 * flick, .raise = 9 * flick + 5 * shuffle + 3 * shuffle * wave(t * 7)});
      p.tail({.up = 1.5 * wave(u * 4) - 9 * flick, .left = 8 * ring(t - 6.2, 5, 0.5)});
      fan(p, 9 * flick);
      p.blink(blinks(t, 0.74, 2.34, 3.14, 5.34, 7.3));
    })},
    {"Call", clip("Caw", "voice", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      if (a.options["tail"] == "steps" || a.options["crest"] == "crest") chatter(p, t, a);
      else if (a.body["beard"] > 0.9) caw(p, t, a, {{0.62, 0.34}, {1.72, 0.5}}, hold(t, 0.1, 0.45, 2.5, 3.05));
      else caw(p, t, a, {{0.5, 0.26}, {1.16, 0.26}, {1.82, 0.34}}, hold(t, 0.1, 0.4, 2.35, 2.95));
    }, {.into = "Idle", .marks = {{"call", 0.5}, {"long", 1.8}}})},
    {"Hop", upon("Hop", [](APose& p, double, double u, const ClipContext& a) {
      // one foot is always first, and the wings help a little
      const double down = a.gaits["bound"].down, air = hold(u, down * 0.6, down + 0.12, 0.76, 0.95);
      p.leg("L", {.ahead = p.legs["L"].ahead + 0.07}).leg("R", {.ahead = p.legs["R"].ahead - 0.06});
      wings(p, a, {.spread = 0.08 * air, .raise = 13 * air});
      p.tail({.up = -5 * air});
    })},
    {"Strut", clip("Strut", "tricks", "strut", true, [](APose& p, double t, double u, const ClipContext& a) {
      Rec<Gait> gaits = a.gaits;
      gaits["walk"] = a.gaits["strut"];
      BIRD()["Walk"].fn(p, t, u, {.leg = a.leg, .L = a.L, .manner = a.manner, .gaits = gaits, .length = a.length, .body = a.body, .options = a.options});
      // the breast first, the shoulders after it, and the head says yes to itself at every step
      const double s = wave(u - 0.05), n = wave(u * 2 + 0.1);
      p.up += 7 + 1.5 * n;
      p.roll += 5 * s;
      p.left += 7 * wave(u + 0.2);
      p.scales.set("Chest", {1.05, 1.02, 1.06});
      p.neck({.up = 8}).head({.up = -5 + 6 * n, .left = -7 * wave(u + 0.2), .tilt = -4 * s});
      wings(p, a, {.raise = 7 + 3 * n, .sweep = 3});
      p.tail({.up = 5 - 3 * n, .left = -9 * wave(u + 0.1)});
      fan(p, 5);
      p.turn("Crest", 24);
      p.blink(0.22);
    })},
    {"Tilt", clip("Look with one eye", "tricks", 4.4, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // first with this eye, then with that; it does not trust the first
      const double l = darts(t, {{0, 0}, {0.25, 66}, {1.05, 72}, {1.6, -64}, {2.5, -72}, {3.1, -58}, {3.7, 0}}, 0.15), tilt = darts(t, {{0, 0}, {0.25, 22}, {1.05, 40}, {1.6, -20}, {2.5, -44}, {3.1, -30}, {3.7, 0}}, 0.15);
      const double k = hold(t, 0.2, 0.5, 3.6, 4.0), low = darts(t, {{0, 0}, {1.05, 1}, {1.6, 0.3}, {2.5, 1.2}, {3.1, 0.8}, {3.7, 0}}, 0.15);
      over(p, a, l / 130);
      p.up -= 5 * k + 3 * low;
      oneEye(p, a, l, tilt, -9 * low, {.up = -0.09 * low, .ahead = 0.16 * k + 0.05 * low, .left = -l * 0.002});
      p.tail({.up = 5 * k, .left = -l * 0.06});
      p.breathe(t * 0.6, 0.6);
      p.turn("Crest", 18 * k);
      p.blink(blinks(t, 0.3, 1.64, 2.9, 3.74));
    }, {.into = "Idle"})},
    {"UseTool", clip("Fish with a twig", "tricks", 7, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // one look into the hole; the twig goes in and is worked, the head on its side; out with it, what hangs on it is eaten; and proud
      const double peek = hold(t, 0.15, 0.4, 0.95, 1.15), k = hold(t, 1.0, 1.4, 3.7, 4.0), work = hold(t, 1.5, 1.7, 3.3, 3.5), w = wave(t * 2.3), pull = hold(t, 3.45, 3.75, 4.2, 4.5), eat = hold(t, 4.3, 4.6, 5.3, 5.6), jab = hold(t, 4.62, 4.7, 4.74, 4.84) + hold(t, 4.96, 5.04, 5.08, 5.18), gulp = hold(t, 5.6, 5.85, 6.2, 6.6);
      over(p, a, 0.3 * k - 0.4 * eat);
      p.leg("*", {.out = 0.03 * k});
      if (peek > 0) p.up -= 16 * peek, oneEye(p, a, 62 * peek, 26 * peek, -14 * peek, {.up = -0.34 * peek, .ahead = 0.24 * peek});
      beakTo(p, a.L, k, 0.42 + 0.07 * w * work + 0.12 * hold(t, 2.4, 2.55, 2.6, 2.8), 34 + 5 * w * work, {.ahead = 0.75, .left = 0.03 * wave(t * 1.1) * work, .look = 9 * wave(t * 0.75) * work});
      if (k > 0) p.head({.tilt = 24 * k + 12 * wave(t * 1.15) * work});
      beakTo(p, a.L, eat, 0.2 - 0.17 * clamp(jab, 0, 1), 58, {.ahead = 0.55});
      const double h = max(pull * (1 - k), gulp);
      if (h > 0) neckTo(p, a.L, headAt(p, {.up = 0.1, .ahead = 0.02}), {.up = level(a) + 14 + 9 * hold(t, 5.86, 5.96, 6.0, 6.1) + 7 * hold(t, 6.14, 6.22, 6.26, 6.36), .left = 20 * pull * (1 - k)}, h);
      p.jaw(4 * k + 13 * hold(t, 4.5, 4.62, 4.66, 4.74) + 12 * hold(t, 4.88, 4.98, 5.0, 5.08) + 9 * gulp * hold(t, 5.8, 5.9, 6.0, 6.1));
      p.tail({.up = 9 * k + 9 * eat + 2 * w * work});
      wings(p, a, {.raise = 3 * work * w + 10 * hold(t, 6.3, 6.4, 6.45, 6.6)});
      p.blink(max(blinks(t, 1.1, 2.6, 4.66, 6.2), 0.0));
    }, {.into = "Idle", .marks = {{"in", 1.5}, {"out", 3.6}, {"eat", 4.68}}})},
    {"PickShiny", clip("Take something shiny", "tricks", 6.6, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // it has seen it. Is anybody looking? It has not seen it. It has it.
      const double see = hold(t, 0.1, 0.25, 0.85, 1.0), left = darts(t, {{0, 0}, {0.95, 78}, {1.4, -82}, {1.9, 0}}, 0.13), k = hold(t, 2.0, 2.24, 2.44, 2.75), up = hold(t, 2.5, 2.85, 5.6, 6.1);
      const double turn = darts(t, {{0, 0}, {2.9, 34}, {3.5, -30}, {4.1, 20}, {4.6, -86}, {5.05, 86}, {5.6, 0}}, 0.16), tilt = darts(t, {{0, 0}, {2.9, 26}, {3.5, -28}, {4.1, 16}, {4.6, 0}}, 0.16), creep = hold(t, 1.85, 2.1, 2.5, 2.9);
      over(p, a, 0.3 * see + left / 300);
      p.y -= 0.1 * creep;
      if (see > 0) p.up -= 9 * see;
      if (k <= 0) oneEye(p, a, 58 * see + left + turn, 30 * see + tilt * up, -20 * see + 9 * up, {.up = -0.16 * see + 0.09 * up, .ahead = 0.2 * see});
      beakTo(p, a.L, k, 0.02, 60, {.ahead = 0.9});
      p.jaw(18 * hold(t, 2.06, 2.2, 2.24, 2.32) + 4 * hold(t, 2.3, 2.4, 5.9, 6.2));
      wings(p, a, {.spread = 0.05 * creep, .raise = 7 * creep + 12 * hold(t, 2.86, 2.95, 3.0, 3.15) + 5 * hold(t, 4.5, 4.7, 5.4, 5.8)});
      p.tail({.up = 10 * k + 5 * see, .left = 6 * ring(t - 2.95, 5, 0.5) * (t > 2.95 ? 1 : 0)});
      p.turn("Crest", 24 * see + 20 * hold(t, 4.5, 4.6, 5.5, 5.7));
      p.breathe(t * 0.7, 0.6);
      p.blink(blinks(t, 0.98, 1.44, 2.3, 3.54, 5.1));
    }, {.into = "Idle", .marks = {{"take", 2.3}}})},

    // (the wing on top lies on it, it does not hover)
    {"Die", upon("Die", [](APose& p, double t, double, const ClipContext& a) { wings(p, a, {.spread = -0.18 * ramp(t, 0.8, 1.3), .raise = -13 * ramp(t, 0.8, 1.3)}, 'L'); })},
    {"Dead", upon("Dead", [](APose& p, double, double, const ClipContext& a) { wings(p, a, {.spread = -0.18, .raise = -13}, 'L'); })},
  };
}
/** In the air. */
OwnClips aloft() {
  return {
    {"TakeOff", upon("TakeOff", [](APose& p, double t) {
      const double l = 0.1 * hold(t, 0.42, 0.66, 0.76, 1.15);
      p.y += l;
      p.leg("*", {.up = p.legs["L"].up + l + 0.05 * hold(t, 0.44, 0.6, 0.66, 0.9)});
      tuckLegs(p, ramp(t, 0.55, 1.1));
    })},
    {"Fly", upon("Fly", [](APose& p) { tuckLegs(p, 1); })},
    {"Glide", upon("Glide", [](APose& p) { tuckLegs(p, 1); })},
    {"Soar", upon("Soar", [](APose& p) { tuckLegs(p, 1); })},
    {"Land", upon("Land", [](APose& p, double t) { p.y += 0.24 * hold(t, 0, 0.12, 0.2, 0.58); })},
    {"Mob", clip("Mob a hawk", "air", 2.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // down at it with the feet out and a scream, up again over it, and once more from the other side
      const double low = pow(0.5 + 0.5 * cos(TAU * (u - 0.42)), 2), rise = 0.5 - 0.5 * cos(TAU * (u - 0.5)), s = wave(u), note = hold(t, 0.72, 0.8, 1.02, 1.14) + hold(t, 1.26, 1.33, 1.5, 1.62), up = -20 * sin(TAU * (u - 0.17)) + 20 * low;
      p.y += 0.19 + 0.5 * rise - 0.24 * low + 0.07 * sin(TAU * (u * 7 - 0.3));
      airborne(p, a, up, {.bank = 20 * s, .fan = 16 + 26 * low, .legs = 1 - low, .look = lerp(-6, -30, low), .left = -14 * s});
      const auto out = [&](int i, double v) { return lerp(TUCK[i] + up, v, low); };
      dangling(p, "*", 1, {out(0, 58), out(1, -28), out(2, 10), out(3, 70)}, 5 * low);
      toes(p, {.grip = lerp(26, -14, low), .shut = 0.5 * (1 - low)});
      Wings w = OPEN;
      w.raise = 116, w.sweep = 12, w.bend = 12;
      wings(p, a, between(w, spread(beat(u * 7, {.up = 52, .down = 40, .fold = 0.55})), 1 - 0.45 * low));
      p.jaw(27 * note + 1.5 * note * wave(t * 13));
      swell(p, note);
      p.tail({.left = -12 * s});
      p.turn("Crest", 30);
    }, {.speed = 5})},
    {"Tumble", clip("Tumble for the fun of it", "air", 1.9, false, [](APose& p, double t, double u, const ClipContext& a) {
      // half shut, over on its back, a croak upside down, and round
      const double r = keys(t, {{0, 0}, {0.22, -14}, {0.72, 176}, {0.98, 188}, {1.5, 366}, {1.75, 360}}), k = hold(t, 0.1, 0.4, 1.15, 1.6), on = hold(t, 0.62, 0.74, 0.95, 1.08);
      airborne(p, a, 6 * hold(t, 0, 0.2, 0.3, 0.6) - 8 * k, {.fan = 18 - 10 * k});
      p.roll += r;
      p.y += 0.3 * hold(t, 0.05, 0.35, 0.45, 0.95) - 0.12 * hold(t, 0.8, 1.2, 1.3, 1.85);
      Wings w = OPEN;
      w.raise = 93 + 3 * wave(u);
      wings(p, a, between(w, {.spread = 0.52, .raise = 62, .sweep = 10, .fold = 0.3, .bend = 4}, k));
      p.jaw(20 * on);
      swell(p, on);
      p.blink(blinks(t, 0.5));
    }, {.speed = 5, .into = "Glide", .marks = {{"over", 0.78}}})},
  };
}
OwnClips clips() {
  OwnClips all;
  for (const auto& [name, clip] : BIRD()) all[name] = clip;
  return hanging(owl::plumb(all.take(alive(afoot().take(aloft())))));
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const Vec3 UP(0, 1, 0), FW(0, 0, 1);
struct InBeak { Vec3 p; double w, hs; };
/** Between the two halves of the beak, `f` of the way to its end, and how high and wide the upper one is there. */
InBeak inBeak(Kit& k, double f) {
  const double hs = headOf(k.traits);
  const V3 a = k.local("Head", hs)(0, 0.01, 0.092);
  const double len = birdOf(k.skel).beak[2] - a[2];
  return {{0, a[1] - 0.075 * k.b("bend") * len * f * f - 0.001, a[2] + len * f}, 0.0225 * hs * pow(1 - f * f, 0.62), hs};
}
/** A ring of points about a place, square to `n`, its first one on the side `y`. */
List<Vec3> circleOn(const Vec3& at, const Vec3& n, const Vec3& y, double r, int steps = 22) {
  const Vec3 x = Vec3().crossVectors(y, n).normalize(), v = Vec3().crossVectors(n, x);
  return filled(steps, [&](int i) { const double a = (double(i) / steps) * TAU; return Vec3(at.clone().addScaledVector(v, cos(a) * r).addScaledVector(x, sin(a) * r)); });
}
List<Vec3> points(const List<RingPoint>& ring) { return mapped(ring, [](const RingPoint& q) { return q.p; }); }
List<Vec3> outward(const List<RingPoint>& ring) { return mapped(ring, [](const RingPoint& q) { return q.n; }); }

void waistcoat(Kit& k) {
  const InTrunk L = inTrunk(k);
  const TrunkFrame T = trunk(k);
  const auto& S = k.trunkAt;
  const V3 neck = k.j("Neck1");
  const double w = k.need("girth").r / 0.125, nz = neck[2], vy = neck[1] - 0.06;
  // to the hips behind, longer in two points before; the neck a deep V in front
  const auto where = [&](const Vec3& p, std::string_view part) {
    if (part != "trunk" && part != "neck") return -0.02;
    const auto [up, along] = L(p);
    const double x = abs(p.x), front = smoothstep(0.03, -0.04, up - 0.35 * max(0.0, along - 0.1));
    return min(along + lerp(0.035, 0.058, front) + 0.03 * front * max(0.0, 1 - abs(x - 0.035 * w) / (0.035 * w)), 0.2 - along + 0.06 * front, p.z > nz - 0.07 ? (vy + 1.25 * x - p.y) * 0.8 : 1);
  };
  press(k, [&](const Vec3& p, std::string_view part) { return where(p, part) + 0.016; }, {"body", "hackle", "fluff", "beard"});
  for (const auto& l : cloth(k, "wool", 0.0085, where)) hem(k, "trim", l, 0.0042);
  // a place on the breast: `a` degrees down from the way it points, or as one looks at it from in front
  const Vec3 o = v3(T(0, 0, 0.06)), mid = v3(T(0, 0, 0)), ax = v3(T(0, 0, 1)).sub(mid), dn = v3(T(0, -1, 0)).sub(mid);
  const auto hit = [&](const Vec3& from, const Vec3& d, double off) {
    const auto found = k.flesh.hit(from, d, 0.4, true);
    const Vec3 p = found ? *found : from.clone().addScaledVector(d, 0.1), n = k.flesh.normal(p.x, p.y, p.z);
    return RingPoint{p.clone().addScaledVector(n, off), n};
  };
  const auto at = [&](double x, double a, double off = 0.009) { return hit(o.clone().add(Vec3(x * w, 0, 0)), ax.clone().multiplyScalar(cos(a / 57.3)).addScaledVector(dn, sin(a / 57.3)), off); };
  const auto fr = [&](double x, double y, double off = 0.009) { return hit(Vec3(x * w, y, nz - 0.08), FW, off); };
  const Vec3 top = Vec3(0, vy, fr(0, vy).p.z).sub(o);
  const double a0 = atan2(top.dot(dn), top.dot(ax)) * 57.3 + 3, a1 = 100;
  // the edge where it buttons, and the buttons, each sewn on with a cross
  const List<RingPoint> line = filled(9, [&](int i) { return at(0.012, lerp(a0, a1, i / 8.0), 0.0095); });
  ribbonOn(k, "wool", points(line), outward(line), 0.024 * w, 0.0028, S);
  k.cord("trim", mapped(line, [&](const RingPoint& q) { return Vec3(q.p.clone().add(Vec3(-0.012 * w, 0, 0)).addScaledVector(q.n, 0.0018)); }), 0.002, S, {.cols = 5});
  for (int i = 0; i < 5; i++) {
    const RingPoint q = at(0.012, lerp(a0 + 6, a1 - 12, i / 4.0), 0.0135);
    const Mat4 m = upright(q.p, q.n, 0.0082 * w);
    const Skin skin = S(q.p);
    lathe(k.sink("button"), {{1, -0.3}, {1.06, 0.1}, {0.92, 0.36}, {0.72, 0.2}, {0.001, 0.16}}, m, skin, {.cols = 14});
    for (int e : {1, -1}) k.cord("lapel", {Vec3(-0.3, 0.22, -0.3 * e).applyMatrix4(m), Vec3(0, 0.34, 0).applyMatrix4(m), Vec3(0.3, 0.22, 0.3 * e).applyMatrix4(m)}, 0.0007 * w, skin, {.cols = 4});
  }
  // the lapels, folded back from the neck, with their notch; two pockets
  k.sides([&](int s) {
    const auto v = [&](double x, double dy, double off) { return fr(s * x, vy + 1.25 * x * w + dy, off); };
    const auto strip = [&](const RingPoint& a, const RingPoint& b, double lift, double wide, double thick) { ribbonOn(k, "lapel", {a.p, a.p.clone().lerp(b.p, 0.5).addScaledVector(a.n, lift), b.p}, {a.n, a.n, b.n}, wide * w, thick, S); };
    List<RingPoint> pts;
    for (const auto& [x, dy, off] : {V3{0.005, -0.004, 0.0125}, V3{0.022, -0.009, 0.0135}, V3{0.042, -0.012, 0.0135}, V3{0.06, -0.01, 0.0125}, V3{0.076, -0.006, 0.011}}) pts.push_back(v(x, dy, off));
    ribbonOn(k, "lapel", points(pts), outward(pts), 0.028 * w, 0.0035, S);
    const RingPoint a = v(0.04, -0.016, 0.0136);
    const RingPoint b = v(0.054, -0.052, 0.0128);
    strip(a, b, 0.001, 0.022, 0.0038);
    const RingPoint c = fr(s * 0.04, vy - 0.092, 0.01);
    const RingPoint d = fr(s * 0.074, vy - 0.082, 0.01);
    strip(c, d, 0.0015, 0.012, 0.0026);
  });
  // the watch chain from a buttonhole into the left pocket
  const Vec3 a = at(0.012, lerp(a0 + 6, a1 - 12, 0.25), 0.016).p;
  const Vec3 b = fr(0.057, vy - 0.086, 0.014).p;
  const Vec3 sag(0, -0.02 * w, 0.004);
  const Curve c = curve({a, a.clone().lerp(b, 0.35).add(sag), a.clone().lerp(b, 0.7).add(sag), b});
  for (int i = 0; i < 15; i++) {
    Vec3 p = c((i + 0.5) / 15);
    const Onto q = k.flesh.onto(p, true);
    const double d = p.clone().sub(q.p).dot(q.n);
    if (d < 0.0135) p.addScaledVector(q.n, 0.0135 - d);
    if (i % 2) { k.bead("chain", p, 0.003 * w, S(p), {.rows = 4, .cols = 6}); continue; }
    const Vec3 way = c((i + 1) / 15.0).sub(c(i / 15.0)).normalize();
    loop(k, "chain", filled(8, [&](int e) { return Vec3(p.clone().addScaledVector(way, cos((e / 8.0) * TAU) * 0.0056 * w).add(Vec3(0, sin((e / 8.0) * TAU) * 0.0035 * w, 0))); }), 0.0013 * w, S(p));
  }
}

void plagueHat(Kit& k) {
  const double hs = headOf(k.traits);
  const Skin H = k.on("Head");
  const Shell s = shell(k, "felt", {.at = k.local("Head", hs)(0, 0.03, 0.022), .tilt = 4, .low = [](double) { return 62.0; }, .off = 0.004 * hs, .thick = 0.004 * hs, .stiff = 12, .far = 0.1 * hs});
  // the brim stands on the edge of the cap: wide, bent up at the sides, down before and behind
  const Vec3 up = Vec3(0, 1, -0.07).normalize();
  const List<Vec3> ring = filled(36, [&](int i) { return s.on(i * 10, 58, -0.001).p; });
  Vec3 c;
  for (const Vec3& p : ring) c.add(p);
  c.multiplyScalar(1.0 / 36);
  double R = 0;
  for (const Vec3& p : ring) R += p.distanceTo(c);
  R /= 36;
  const Mat4 m = upright(c, up, R);
  const auto P = [&](double a, double l, double y) {
    Vec3 p = Vec3(sin(a) * l, y, cos(a) * l * 1.08).applyMatrix4(m);
    const double x = p.x / R, z = (p.z - c.z) / R, q = max(0.0, hypot(x, z) - 1);
    p.y += R * q * (0.34 * min(1.0, x * x) - 0.12 * min(1.0, z * z));
    return p;
  };
  constexpr V2 rows[] = {{0.86, 0.03}, {1.12, 0.05}, {1.5, 0.06}, {1.95, 0.05}, {2.0, 0.0}, {1.95, -0.05}, {1.5, -0.03}, {1.12, -0.05}, {0.86, -0.06}};
  constexpr int n = 9;
  const int cols = k.n(44);
  Sink& sink = k.sink("felt");
  const int base = sink.count();
  for (int i = 0; i < n; i++) for (int j = 0; j < cols; j++) {
    const auto [l, y] = rows[i];
    const double a = (double(j) / cols) * TAU;
    sink.vertex(P(a, l, y), i == 4 ? Vec3(sin(a), 0, cos(a)) : up.clone().multiplyScalar(i < 4 ? 1 : -1), j / 6.0, l, H);
  }
  for (int i = 0; i + 1 < n; i++) for (int j = 0; j < cols; j++) { const int a = base + i * cols + j, b = base + i * cols + ((j + 1) % cols); sink.idx.insert(sink.idx.end(), {a, a + cols, b, b, a + cols, b + cols}); }
  loop(k, "felt", filled(48, [&](int i) { return P((i / 48.0) * TAU, 1.98, 0); }), 0.0032 * hs, H);
  // the crown over the cap, low and flat, dented on top; the band and its buckle
  const Mat4 crown = m.clone().scale(Vec3(1, 1, 1.06));
  lathe(k.sink("felt"), {{1.04, 0.02}, {1.0, 0.3}, {0.93, 0.78}, {0.86, 0.98}, {0.72, 1.03}, {0.4, 0.93}, {0.001, 0.9}}, crown, H, {.cols = k.n(32)});
  lathe(k.sink("band"), {{1.045, 0.06}, {1.075, 0.08}, {1.05, 0.33}, {1.0, 0.35}}, crown, H, {.cols = k.n(32)});
  buckle(k, "metal", {Vec3(sin(0.5) * 1.065, 0.2, cos(0.5) * 1.065 * 1.06).applyMatrix4(m), Vec3(sin(0.5), 0.12, cos(0.5)).normalize()}, 0.028 * hs, UP, H);
  // the lavender stuck in it on the other side
  for (int i = 0; i < 3; i++) {
    const double w = -1.35 - i * 0.16, l = (0.092 - 0.01 * abs(i - 1)) * hs;
    const Vec3 a = Vec3(sin(w) * 1.05, 0.12, cos(w) * 1.1).applyMatrix4(m), d = Vec3(-0.35 - 0.12 * i, 1, -0.32 + 0.22 * i).normalize(), end = a.clone().addScaledVector(d, l);
    k.cord("stalk", {a, a.clone().addScaledVector(d, l * 0.5).add(Vec3(0, 0, 0.003 * hs)), end}, 0.0016 * hs, H, {.cols = 5});
    for (int j = 0; j < 8; j++) {
      const double f = j / 7.0, o = j * 2.4;
      const Vec3 p = a.clone().lerp(end, 0.48 + 0.55 * f).add(Vec3(sin(o), 0, cos(o)).multiplyScalar(0.0045 * hs * (1 - 0.6 * f)));
      k.bead("bloom", p, {0.0066 * hs * (1 - 0.4 * f), 0.0078 * hs, 0.0066 * hs * (1 - 0.4 * f)}, H, {.rows = 4, .cols = 6});
    }
  }
}

void goldRing(Kit& k) {
  const InBeak b = inBeak(k, 0.72);
  const Skin H = k.on("Head");
  const double hs = b.hs, R = 0.033 * hs;
  const Vec3 n = Vec3(0.3, 0.1, 1).normalize(), y = UP.clone().addScaledVector(n, -n.y).normalize(), c = b.p.clone().addScaledVector(y, -R * 0.93);
  loop(k, "gold", circleOn(c, n, y, R), Girth(0.0044 * hs, 0.0066 * hs), H);
  // the setting: a cup with four claws, and a stone cut in facets
  const Mat4 m = upright(c.clone().addScaledVector(y, -R - 0.002 * hs), y.clone().negate(), 0.0165 * hs, n);
  lathe(k.sink("gold"), {{0.3, -0.35}, {0.55, -0.1}, {0.92, 0.25}, {1.0, 0.45}, {0.9, 0.5}, {0.001, 0.42}}, m, H, {.cols = 14});
  lathe(k.sink("stone"), {{0.86, 0.42}, {1.02, 0.72}, {0.72, 1.12}, {0.001, 1.18}}, m, H, {.cols = 8});
  for (int i = 0; i < 4; i++) {
    const double a = (i + 0.5) * (TAU / 4);
    const auto q = [&](double l, double h) { return Vec3(Vec3(sin(a) * l, h, cos(a) * l).applyMatrix4(m)); };
    k.cord("gold", {q(0.9, 0.3), q(1.08, 0.7), q(0.86, 1.04)}, 0.0016 * hs, H, {.cols = 5});
  }
}

void key(Kit& k) {
  const InBeak b = inBeak(k, 0.76);
  const Skin H = k.on("Head");
  const double hs = b.hs, r = 0.0058 * hs;
  const Vec3 x = Vec3(1, -0.1, 0.05).normalize(), z = Vec3(0, 0.35, 1).addScaledVector(x, -x.dot(Vec3(0, 0.35, 1))).normalize(), y = Vec3().crossVectors(z, x);
  const Mat4 m = Mat4().makeBasis(x, y, z).setPosition(b.p.clone().addScaledVector(x, 0.012 * hs));
  const auto P = [&](double a, double b, double c = 0) { return Vec3(Vec3(a * hs, b * hs, c * hs).applyMatrix4(m)); };
  const auto skin = [&](const Vec3&) { return H; };
  k.cord("iron", {P(-0.062, 0), P(0, 0), P(0.066, 0)}, r, H, {.cols = 10});
  for (double a : {-0.05, 0.036, 0.05}) loop(k, "iron", circleOn(P(a, 0), x, y, r * 1.25), r * 0.42, H);
  // the bow: three rings round a small one
  for (int w = 0; w < 3; w++) { const double a = ((w - 1) * 100 * PI) / 180; loop(k, "iron", circleOn(P(0.0855 + 0.0145 * cos(a), 0.0195 * sin(a)), z, y, 0.0125 * hs), r * 0.72, H); }
  // the bit with its cuts
  for (const auto& [a, b0, b1, w] : {V4{-0.052, -0.004, -0.036, 0.0052}, V4{-0.0385, -0.004, -0.024, 0.0052}, V4{-0.027, -0.004, -0.034, 0.0042}}) ribbonOn(k, "iron", {P(a, b0, -0.0026), P(a, (b0 + b1) / 2, -0.0026), P(a, b1, -0.0026)}, {z, z, z}, w * 2.3 * hs, 0.0054 * hs, skin);
  ribbonOn(k, "iron", {P(-0.058, -0.0075, -0.0026), P(-0.04, -0.0075, -0.0026), P(-0.022, -0.0075, -0.0026)}, {z, z, z}, 0.011 * hs, 0.0054 * hs, skin);
  // a loop of red cord and its ends
  const Vec3 o = P(0.108, 0.0);
  const auto from = [&](double dx, double dy, double dz) { return Vec3(o.clone().add(Vec3(dx * hs, dy * hs, dz))); };
  k.cord("cord", {from(0, 0.006, 0), from(0.011, -0.004, 0), from(0.004, -0.03, 0.002), from(0.01, -0.062, 0.0)}, 0.0026 * hs, H, {.cols = 6});
  k.cord("cord", {from(0, 0.006, 0.003), from(-0.006, -0.006, 0.004), from(0.0, -0.028, 0.004), from(-0.006, -0.052, 0.002)}, 0.0026 * hs, H, {.cols = 6});
  k.bead("cord", from(0.001, -0.017, 0.002), 0.0052 * hs, H, {.rows = 5, .cols = 8});
}

void twig(Kit& k) {
  const InBeak at = inBeak(k, 0.8);
  const Vec3& p = at.p;
  const double hs = at.hs;
  const Skin H = k.on("Head");
  const auto to = [&](const Vec3& v, double x, double y, double z) { return Vec3(v.clone().add(Vec3(x * hs, y * hs, z * hs))); };
  const Vec3 f = v3(birdOf(k.skel).beak).sub(inBeak(k, 0.4).p).normalize(), a = to(p, 0.05, 0.004, -0.075), b = to(p.clone().addScaledVector(f, 0.13 * hs), -0.05, -0.022, 0);
  const Curve c = curve({a, p, to(p.clone().lerp(b, 0.55), 0, 0.006, 0), b});
  k.cord("bark", {c(0), c(0.2), c(0.42), c(0.62), c(0.74)}, 0.0052 * hs, H, {.cols = 8});
  k.cord("wood", {c(0.73), c(0.85), c(1)}, 0.0042 * hs, H, {.cols = 7});
  // the hook at its end, where a side twig was
  k.spike("wood", {b, to(b, -0.006, 0.004, 0.006), to(b, -0.003, 0.018, -0.004)}, 0.0044 * hs, H, {.tip = 0.3, .cols = 7, .steps = 5});
  for (double v : {0.24, 0.5, 0.63}) k.bead("bark", c(v), {0.0066 * hs, 0.0066 * hs, 0.0066 * hs}, H, {.rows = 5, .cols = 8});
  k.bead("wood", a, 0.0046 * hs, H, {.rows = 4, .cols = 8});
  // one leaf it left on
  const Vec3 r = c(0.26), d = Vec3(0.75, 0.6, 0.1).normalize(), side = Vec3().crossVectors(d, FW).normalize();
  const double l = 0.05 * hs;
  constexpr int rows = 7;
  for (int g : {1, -1}) {
    const List<Vec3> pts = filled(rows, [&](int i) { const double v = double(i) / (rows - 1); return Vec3(r.clone().addScaledVector(d, (0.16 + 0.84 * v) * l).add(Vec3(0, 0.006 * hs * sin(v * PI), 0))); });
    const Vec3 out = FW.clone().addScaledVector(side, g * 0.35);
    for (int i = 0; i + 1 < rows; i++) {
      const double u = (i + 0.5) / (rows - 1), wide = 0.0165 * hs * pow(sin(PI * pow(u, 0.75)), 0.8);
      ribbonOn(k, "leaf", {pts[i].clone().addScaledVector(side, g * wide * 0.5), pts[i + 1].clone().addScaledVector(side, g * wide * 0.5)}, {out, out}, wide * 1.06, 0.0009 * hs, [&](const Vec3&) { return H; });
    }
  }
  k.cord("bark", {to(r, 0, 0, 0.0012), to(r.clone().addScaledVector(d, 0.3 * l), 0, 0.005, 0.0012), to(r.clone().addScaledVector(d, 0.96 * l), 0, 0, 0.0012)}, 0.0011 * hs, H, {.cols = 5});
}

void stockings(Kit& k) {
  const double F = k.j("LeftFoot")[1], B = k.j("LeftToe")[1], hi = F - 0.012, lo = B + 0.022;
  press(k, [](const Vec3&, std::string_view part) { return part == "shank" ? 1.0 : -1.0; }, {"fluff"});
  constexpr int n = 6;
  const double s = (hi - lo) / n;
  const auto leg = [&](const Vec3& p, std::string_view part) { return part == "shank" ? min(hi - p.y, p.y - lo) : -0.02; };
  cloth(k, "yarn", 0.0052, leg);
  for (int i = 1; i < n; i += 2) cloth(k, "stripe", 0.0066, [&](const Vec3& p, std::string_view part) { return min(leg(p, part), s * 0.5 - abs(p.y - (lo + (i + 0.5) * s))); });
  k.sides([&](int, const Str& side) {
    // turned over at the top with a ribbed edge, tight at the ankle
    const Shank top = shankOf(k, side, (F - hi) / (F - B));
    const Shank low = shankOf(k, side, (F - lo) / (F - B));
    const Skin S = k.on(side + "Foot");
    loop(k, "stripe", circleOn(top.p, top.up, FW, top.r + 0.0062), Girth(0.0042, 0.0085), S);
    for (const Vec3& p : circleOn(top.p, top.up, FW, top.r + 0.0098, 16)) k.cord("stripe", {p.clone().addScaledVector(top.up, -0.0068), p, p.clone().addScaledVector(top.up, 0.0068)}, 0.0019, S, {.cols = 5});
    loop(k, "yarn", circleOn(low.p, low.up, FW, low.r + 0.0045), 0.0036, S);
  });
}

List<WearDef> wardrobe() {
  return {
    {.id = "crow-waistcoat", .label = "Waistcoat", .about = "Checked wool, five horn buttons, a pocket, and in the pocket somebody's watch.", .slot = "body",
     .channels = {{"wool", {"check", "#8c4a3c"}}, {"lapel", {"cloth", "#5a2c2a"}}, {"trim", {"braid", "#d8b468"}}, {"button", {"plastic", "#e6d4a8"}}, {"chain", {"metal", "#e0b04a"}}}, .build = waistcoat},
    {.id = "crow-plaguehat", .label = "Plague doctor's hat", .about = "Waxed black leather with a brim to keep the bad air off, and a sprig of lavender. The beak it had already.", .slot = "head",
     .channels = {{"felt", {"leather", "#2e2a30"}}, {"band", {"leather", "#6d3a2c"}}, {"metal", {"metal", "#cda04a"}}, {"stalk", {"cloth", "#6f8a4c"}}, {"bloom", {"knit", "#9a7cc4"}}}, .build = plagueHat},
    {.id = "crow-ring", .label = "A ring", .about = "Gold, with a red stone. It was lying there. On a dressing table.", .slot = "face",
     .channels = {{"gold", {"metal", "#e4b140"}}, {"stone", {"plastic", "#c9213a"}}}, .build = goldRing},
    {.id = "crow-key", .label = "A key", .about = "Old, iron, as long as its head. Something is now going to stay shut.", .slot = "face",
     .channels = {{"iron", {"metal", "#8d8478"}}, {"cord", {"cloth", "#b8342e"}}}, .build = key},
    {.id = "crow-twig", .label = "A twig", .about = "Cut to length, stripped, bent at the end. It is a tool, and it was not the first try.", .slot = "face",
     .channels = {{"bark", {"leather", "#7a5a3c"}}, {"wood", {"leather", "#d9bd8c"}}, {"leaf", {"cloth", "#6f9a45"}}}, .build = twig},
    {.id = "crow-stockings", .label = "Striped stockings", .about = "Hand-knitted, one pair, no two rows the same. Nobody ever asks a crow if its feet are cold.", .slot = "feet",
     .channels = {{"yarn", {"knit", "#c8472f"}}, {"stripe", {"knit", "#f1e2bd"}}}, .build = stockings},
  };
}

// ---- the animal ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const BirdJoints j = jointsOf(t);
  Skel s = bird(j, WAYS(), 2);
  const double hs = headOf(t);
  s.bone("Throat", "Neck1", {0, lerp(j.neck[0][0], j.neck[1][0], 0.6), j.neck[0][1] + 0.05});
  s.bone("Pendant", "Chest", {0, j.neck[0][0] - 0.06, j.neck[0][1] + 0.07});
  if (t.options["crest"] != "none") s.bone("Crest", "Head", {0, j.head[0] + 0.08 * hs, j.head[1] + 0.02 * hs}), dangle(s, {{"Crest", 0.3}});
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), hs = headOf(k.traits), deep = k.b("deep");
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  const V3 tl = k.j("Tail1"), throat = k.j("Throat");
  const List<Str>& names = k.skel.roles.neck;
  const List<V3> n = mapped(names, [&](const Str& b) { return k.j(b); });
  const auto G = [&](double x, double u, double d) { return Radius(x * w, u * (0.45 + 0.55 * w), d * (0.45 + 0.55 * w)); };
  f.cell = 0.0125;
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = {
    {T(0, 0.008, 0.205), G(0.078, 0.07, 0.08)}, {T(0, -0.006, 0.125), G(0.118, 0.098, 0.12)}, {T(0, -0.02, 0.01), G(0.13, 0.1, 0.135)}, {T(0, -0.016, -0.105), G(0.108, 0.08, 0.13)}, {{0, tl[1] + 0.004, tl[2] + 0.012}, {0.046, 0.038}},
  }, .k = 0.05});
  f.ball({.part = "trunk", .bone = "Chest", .at = T(0, -0.062, 0.09), .r = {0.096 * w, 0.07, 0.115}, .k = 0.06});
  f.ball({.part = "trunk", .bone = "Body", .at = T(0, -0.08, -0.02), .r = {0.092 * w, 0.076, 0.15}, .k = 0.06});
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", names, "Head"), .keys = {{{0, n[0][1] - 0.04, n[0][2] - 0.018}, {0.1 * w, 0.094}}, {n[1], 0.078 * lerp(1, hs, 0.5)}, {h(0, 0.004, 0.0), 0.066 * hs}}, .k = 0.045});
  f.ball({.part = "neck", .bone = "Throat", .at = {0, throat[1], throat[2] - 0.01}, .r = {0.052, 0.05, 0.034 + 0.016 * min(1.0, k.b("beard"))}, .k = 0.045});
  // a long low skull that runs out into the beak
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.03, 0.026), .r = {0.0595 * hs, 0.058 * hs, 0.079 * hs}, .k = 0.035 * hs});
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.014, 0.078), .r = {0.034 * hs, (0.03 + 0.008 * deep) * hs, 0.042 * hs}, .k = 0.032 * hs});
  f.both([&] { f.ball({.part = "head", .bone = "Head", .at = h(0.03, 0.004, 0.03), .r = {0.032 * hs, 0.034 * hs, 0.046 * hs}, .k = 0.03 * hs}); });
  legs(k, {.thigh = {0.066 * (0.5 + 0.5 * w), 0.082}, .drum = V2{0.037, 0.043}, .shank = 0.0138, .toe = 0.0128 * (0.4 + 0.6 * k.b("feet"))});
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.6);
}

void paint(Spot& p, const Cs& c, const Traits& t) {
  const Barb* b = barb(p);
  if (p.part == "shank" || p.part == "toe") {
    if (p.on.empty()) return scales(p, c["legs"], c["scale"], 0.018);
    if (!b) return void(p.set(c["legging"]).tone(0.85));
  }
  if (b) return plume(p, *b, c, t);
  if (p.on == "lid") return void(p.set(c["head"]).tone(t.pattern == "jay" ? 0.9 : 1.25));
  if (p.part == "head") return head(p, c, t);
  if (p.part == "neck") return void(p.set(c["nape"]).mix(c["throat"], edge(fore(t, p), 0.34, 0.12)).tone(0.9));
  const auto [up, along] = lying(t, p.y, p.z);
  const bool thigh = p.part == "thigh", low = up < -0.01;
  p.set(c[thigh ? "legging" : low ? "breast" : "coat"]);
  if (t.pattern == "pied" && low && along < 0.142 && !thigh) p.set(c["light"]);
  p.tone(0.86);
}

/** Stiff little feathers that lie ahead over the nostrils; the beak's line at `at`. */
void bristles(Kit& k, const Kit::Local& h, double hs, const V3& at) {
  const Skin H = k.on("Head");
  const double r = 0.031 * hs * k.b("deep");
  k.sides([&](int s) {
    for (int i = 0; i < 7; i++) {
      const double f = i / 6.0, l = lerp(0.048, 0.036, f) * hs * lerp(1, k.b("beak"), 0.5);
      const Onto p = k.flesh.onto(h(s * lerp(0.007, 0.034, f), lerp(0.05, 0.012, f), 0.1));
      const Vec3 d = Vec3(s * lerp(0.1, 0.0, f), lerp(-0.22, -0.02, f), 1).normalize(), a = p.p.clone().addScaledVector(p.n, -0.002);
      Vec3 e = a.clone().addScaledVector(d, l);
      e.y = min(e.y, at[1] + r * lerp(1.12, 0.45, f));
      e.x = s * max(abs(e.x), lerp(0.004, 0.0215, f) * hs);
      feather(k, "bristle", {.line = {a, a.clone().lerp(e, 0.5).addScaledVector(p.n, 0.0035 * hs), e}, .out = p.n.clone().add(Vec3(0, 0.4, 0)), .wide = 0.0078 * hs, .tip = 0.8, .cup = 0.3, .fine = 0, .skin = H, .i = f});
    }
  });
}
/** A raven's beard: long pointed ones under the chin that stand off when it speaks. */
void hackles(Kit& k, double beard) {
  const V3 th = k.j("Throat");
  const Skin S = k.on("Throat");
  for (int row = 0; row < 4; row++) for (int i = 0; i < 7; i++) {
    const double a = ((i - 3 + (row % 2) * 0.5) / 3.6) * 1.05, y = th[1] + lerp(0.034, -0.045, row / 3.0), l = lerp(0.05, 0.075, row / 3.0) * lerp(0.7, 1.15, beard) * (1 - 0.12 * abs(a));
    const auto o = k.flesh.hit({0, y, th[2] - 0.05}, {sin(a), 0, cos(a)}, 0.3);
    if (!o) continue;
    const Vec3 n = k.flesh.normal(o->x, o->y, o->z), d = Vec3(sin(a) * 0.22, -1, 0.3 - 0.2 * (1 - beard)).normalize(), p = o->clone().addScaledVector(n, 0.002);
    feather(k, "beard", {.line = {p, p.clone().addScaledVector(d, l * 0.5).addScaledVector(n, 0.012 * beard), p.clone().addScaledVector(d, l).addScaledVector(n, 0.013 * beard)}, .out = n, .wide = 0.0115, .tip = 0.85, .cup = 0.35, .fine = 4, .skin = S, .i = (i + row * 0.3) / 7});
  }
  // what presses fur flat, a collar, a bandana, presses these too
  k.pressBy = [&k, was = k.pressBy](const List<Vec3>& pts, double near, const PressOptions&) {
    was ? was(pts, near, {}) : k.ownPress(pts, near, {});
    press(k, [&](const Vec3& p, std::string_view) { for (const Vec3& q : pts) if (q.distanceToSquared(p) < near * near * 1.6) return 1.0; return -1.0; }, {"beard"});
  };
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), wl = k.b("wings"), tw = 0.27 * k.b("tail"), fl = k.b("fluff"), deep = k.b("deep"), beard = k.b("beard");
  const auto h = k.local("Head", hs);
  const TrunkFrame T = trunk(k);
  const V3 tip = birdOf(k.skel).beak, eye = k.j("LeftEye"), mid = h(0, 0, 0);
  const bool bare = k.opt("bristles") == "bare";
  k.eye({.at = eye, .r = 0.021 * hs, .dir = {1, 0.05, 0.62}, .iris = 0.9, .pupil = 0.5, .lid = 12, .slant = -8, .rim = 0.3, .glint = 0.32});
  const V3 at = h(0, 0.01, 0.092);
  beak(k, {.at = at, .len = tip[2] - at[2], .wide = 0.0225 * hs * lerp(1, deep, 0.5), .high = 0.031 * hs * deep, .low = 0.0155 * hs * lerp(1, deep, 0.7), .full = 0.62, .hook = 0.07 + 0.05 * (deep - 0.5), .bend = 0.075 * k.b("bend"), .lower = 0.94, .tip = 0.6, .nostril = bare ? 0.2 : 0});
  if (!bare) bristles(k, h, hs, at);
  Pts line{h(0, 0.004, 0.012), h(0, 0.0, -0.014)};
  const List<Str>& necks = k.skel.roles.neck;
  for (int i = int(necks.size()) - 1; i >= 0; i--) line.push_back(v3(k.j(necks[i])));
  line.push_back(v3(T(0, 0.015, 0.175)));
  const double top = k.j(necks[0])[1] + 0.012, chin = h(0, -0.03, 0)[1];
  plumage(k, {
    .line = {T(0, 0, 0.25), T(0, -0.01, 0.16), T(0, -0.02, 0.03), T(0, -0.01, -0.09), T(0, 0, -0.16), k.j("Tail1")}, .gap = 0.0425, .len = 0.092, .wide = 0.031, .tip = 0.15, .rise = 0.12,
    .where = [&](const PlumageAt& q) { return q.part == "head" || q.p.y > top ? 0.0 : lerp(0.85, 1.05, q.s); },
    .fine = k.traits.pattern == "speckled" ? 4 : 1,
  });
  plumage(k, {
    .line = line, .gap = 0.0255, .len = 0.09, .wide = 0.0165, .kind = "hackle", .tip = 0.5, .rise = 0.09,
    .where = [&](const PlumageAt& q) { return q.part == "head" && (q.n.z > 0.2 || q.s < 0.1) && q.p.y > chin ? 0.0 : 0.62 + 0.5 * q.s; },
    .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.35, -1, -0.5 - 0.5 * q.y); },
    .fine = 4, .lift = 0.006,
  });
  tufts(k, "head", [&](const ShagAt& q) {
    const double z = (q.z - mid[2]) / hs, y = (q.y - mid[1]) / hs;
    return (q.part == "head" || (q.part == "neck" && z < 0.03)) && z < 0.095 && y > -0.035 && hypot(q.z - eye[2], q.y - eye[1]) > 0.0235 * hs ? lerp(1, 0.62, clamp(z / 0.08, 0, 1)) : 0.0;
  }, {.gap = 0.0185 * hs, .len = 0.043 * hs, .wide = 0.0128 * hs, .tip = 0.35, .rise = 0.09, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.1, -0.3 - 0.4 * max(0.0, -q.y), -1); }, .fine = 4});
  if (beard > 0.05) hackles(k, beard);
  tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" ? 1.0 : 0.0; }, {.gap = 0.03, .len = 0.082 * fl, .wide = 0.0215, .tip = 0.25, .rise = 0.17, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.2, -1, -0.34); }});
  const bool round = k.opt("wing") == "round";
  Five long_ = round ? Five{0.24, 0.3, 0.31, 0.32, 0.24} : Five{0.24, 0.31, 0.34, 0.42, 0.36};
  for (double& l : long_) l *= wl;
  wing(k, {.primaries = 9, .secondaries = 10, .tertials = 3, .long_ = long_, .wide = 0.031, .tip = 0.3, .notch = round ? 0.62 : 0.5, .coverts = 3, .thick = 0.019, .camber = 0.07, .off = 0.011});
  underwing(k, 1.4);
  const Str tk = k.opt("tail");
  const bool steps = tk == "steps", wedge = tk == "wedge";
  tailFan(k, {.n = 12, .len = [&](double m) { return wedge ? tw * (1.12 - 0.44 * m) : steps ? tw * (1.08 - 0.62 * m) : tw * (1 - 0.1 * m * m); }, .wide = 0.029, .open = steps ? 7.0 : 12.0, .tent = steps ? 20.0 : 14.0, .tip = 0.15, .coverts = 2, .fine = 2});
  claws(k, 0.03 * k.b("feet"), 0.007, 0.8);
  topknot(k, h, hs);
  places(k);
}

Rec<BreedDef> breeds() {
  return {
    {"carrion", {.label = "Carrion crow", .about = "Black from the beak to the toes, and it has been watching you for some time."}},
    {"raven", {.label = "Raven", .about = "Half as big again, with a beard, an axe of a beak and a wedge for a tail. It can wait.", .size = 1.4, .body = {{"beak", 1.14}, {"deep", 1.38}, {"bend", 0.9}, {"beard", 1.25}, {"neck", 1.18}, {"head", 1.04}, {"bulk", 1.06}, {"wings", 1.1}, {"tail", 1.18}, {"fluff", 1.1}}, .options = {{"tail", "wedge"}},
      .colors = {{"coat", "#1f1f27"}, {"breast", "#1f1f27"}, {"head", "#1a1a21"}, {"nape", "#21212b"}, {"throat", "#20202b"}, {"legging", "#1e1e25"}, {"wing", "#1a1a22"}, {"tail", "#1a1a22"}, {"rump", "#1f1f27"}, {"sheen", "#5a557f"}, {"gloss", "#4b4d86"}}}},
    {"hooded", {.label = "Hooded crow", .about = "A crow in a grey waistcoat, that kept the hood and the sleeves.",
      .colors = {{"coat", "#9a9da3"}, {"breast", "#aaacb0"}, {"legging", "#8e9198"}, {"nape", "#9a9da3"}, {"rump", "#8f9299"}, {"throat", "#22242d"}, {"lining", "#8a8d95"}}}},
    {"magpie", {.label = "Magpie", .about = "Black and white and full of green and blue, with a tail as long as the rest of it. Lock up your spoons.", .size = 0.88, .body = {{"tail", 2.05}, {"head", 0.98}, {"beak", 0.72}, {"deep", 0.86}, {"bulk", 0.9}, {"legs", 1.12}, {"wings", 0.84}, {"stance", -4}, {"fluff", 0.8}}, .options = {{"tail", "steps"}, {"wing", "round"}}, .pattern = "pied",
      .colors = {{"coat", "#1e1f25"}, {"breast", "#1e1f25"}, {"head", "#1b1c21"}, {"nape", "#1e1f25"}, {"throat", "#1b1c21"}, {"legging", "#1e1f25"}, {"wing", "#18263a"}, {"tail", "#123a3c"}, {"rump", "#1e1f25"}, {"sheen", "#545d7c"}, {"gloss", "#1f9a86"}, {"light", "#f7f6f0"}}}},
    {"jackdaw", {.label = "Jackdaw", .about = "A small one with a silver scarf and an eye like a pearl. It lives in your chimney.", .size = 0.74, .body = {{"beak", 0.62}, {"deep", 0.86}, {"head", 1.1}, {"bulk", 1.02}, {"neck", 0.86}, {"tail", 0.86}, {"legs", 0.96}, {"stance", 6}}, .pattern = "naped",
      .colors = {{"coat", "#33353f"}, {"breast", "#41434d"}, {"head", "#1c1d25"}, {"nape", "#a9acb5"}, {"throat", "#3a3c46"}, {"legging", "#3b3d47"}, {"wing", "#23252e"}, {"tail", "#23252e"}, {"rump", "#33353f"}, {"sheen", "#5b6284"}, {"gloss", "#46548a"}, {"eyes", "#dfe6e6"}}}},
    {"jay", {.label = "Jay", .about = "Pink as a dawn, with a piece of blue sky at the wrist. It plants the oaks and forgets where.", .size = 0.78, .body = {{"beak", 0.6}, {"deep", 0.92}, {"head", 1.12}, {"bulk", 0.98}, {"tail", 1.18}, {"wings", 0.86}, {"legs", 1.02}, {"neck", 0.9}, {"crest", 1}}, .options = {{"crest", "crest"}, {"wing", "round"}}, .pattern = "jay",
      .colors = {{"coat", "#b88874"}, {"breast", "#d2a893"}, {"head", "#c49682"}, {"nape", "#bd8c78"}, {"throat", "#f2e6da"}, {"legging", "#cfa590"}, {"bristle", "#a87b68"}, {"wing", "#262832"}, {"lining", "#c7b6ae"}, {"tail", "#22232c"}, {"rump", "#f3f1ea"}, {"sheen", "#4c587f"}, {"gloss", "#3a4b74"}, {"dark", "#1b1c24"}, {"patch", "#3f93dd"}, {"eyes", "#a9d0e4"}, {"legs", "#a98270"}, {"scale", "#7f5f52"}, {"claws", "#4a3a34"}}}},
    {"chough", {.label = "Chough", .about = "Red stockings, a red sickle of a beak, and the best flyer on the cliff.", .size = 0.86, .body = {{"beak", 1.12}, {"deep", 0.62}, {"bend", 2.5}, {"head", 0.96}, {"wings", 1.16}, {"bulk", 0.94}, {"tail", 0.94}, {"legs", 1.05}}, .options = {{"bristles", "bare"}},
      .colors = {{"coat", "#1f2127"}, {"breast", "#1f2127"}, {"head", "#1c1d23"}, {"nape", "#202228"}, {"throat", "#1f2127"}, {"legging", "#1e2026"}, {"wing", "#1a1c22"}, {"tail", "#1a1c22"}, {"rump", "#1f2127"}, {"sheen", "#4d6184"}, {"gloss", "#2f6e8f"}, {"beak", "#d23b2a"}, {"beakTip", "#a92a20"}, {"legs", "#d8402d"}, {"scale", "#96271d"}, {"claws", "#26171a"}}}},
    {"nutcracker", {.label = "Nutcracker", .about = "Chocolate, and snowed on. It remembers ten thousand places where it has put a nut.", .size = 0.8, .body = {{"beak", 0.86}, {"deep", 0.82}, {"bulk", 0.96}, {"tail", 0.86}, {"wings", 0.94}, {"head", 1.02}, {"stance", 2}}, .pattern = "speckled",
      .colors = {{"coat", "#6a4a38"}, {"breast", "#75523e"}, {"head", "#3f2b22"}, {"nape", "#5e4131"}, {"throat", "#75523e"}, {"legging", "#6a4a38"}, {"bristle", "#6e5240"}, {"wing", "#2a2324"}, {"lining", "#4b3a34"}, {"tail", "#262123"}, {"rump", "#f3efe4"}, {"sheen", "#5a5168"}, {"gloss", "#435073"}, {"dark", "#2a1c16"}, {"light", "#f5f0e4"}, {"eyes", "#2a1a14"}}}},
    {"white", {.label = "White raven", .about = "One in ten thousand. It brings news, and nobody has yet agreed whether good.", .size = 1.36, .body = {{"beak", 1.12}, {"deep", 1.34}, {"bend", 0.9}, {"beard", 1.25}, {"neck", 1.18}, {"head", 1.04}, {"bulk", 1.05}, {"wings", 1.1}, {"tail", 1.18}, {"fluff", 1.1}}, .options = {{"tail", "wedge"}},
      .colors = {{"coat", "#eeece6"}, {"breast", "#f5f3ee"}, {"head", "#f3f1ec"}, {"nape", "#edebe6"}, {"throat", "#f7f5f1"}, {"legging", "#efede8"}, {"bristle", "#e0ddd5"}, {"wing", "#e6e3dc"}, {"lining", "#f7f6f2"}, {"tail", "#e6e3dc"}, {"rump", "#eeece6"}, {"sheen", "#cfd3e2"}, {"gloss", "#c5cadb"}, {"eyes", "#6fa7d2"}, {"beak", "#d8c0b2"}, {"beakTip", "#bb9f92"}, {"mouth", "#d5868a"}, {"legs", "#cfae9f"}, {"scale", "#a98678"}, {"claws", "#8d7468"}}}},
  };
}

SpeciesDef crow() {
  return {
    .id = "crow",
    .label = "Crow",
    .about = "The cleverest thing in feathers. It knows your face, your hours and where you keep your keys.",
    .group = "forest",
    .plan = "bird",
    .scale = 0.44,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.5}},
      {"bulk", {"Bulk", 0.72, 1.35}},
      {"head", {"Head", 0.78, 1.35}},
      {"neck", {"Neck", 0.7, 1.5}},
      {"beak", {"Beak length", 0.5, 1.4}},
      {"deep", {"Beak depth", 0.5, 1.5}},
      {"bend", {"Beak bend", 0, 3, 0.3}},
      {"crest", {"Crest", 0.4, 1.8}},
      {"beard", {"Throat hackles", 0, 1.6, 0.25}},
      {"fluff", {"Trousers", 0.5, 1.6}},
      {"stance", {"Stance", -20, 18, 0}},
      {"wings", {"Wings", 0.7, 1.3}},
      {"tail", {"Tail", 0.6, 2.3}},
      {"feet", {"Feet", 0.7, 1.4}},
    },
    .options = {
      {"tail", {"Tail", {"round", "wedge", "steps"}}},
      {"wing", {"Wing", {"fingers", "round"}}},
      {"crest", {"Crest", {"none", "crest"}}},
      {"bristles", {"Bristles on the beak", {"bristles", "bare"}}},
    },
    .patterns = {"plain", "naped", "pied", "jay", "speckled"},
    .shapedBy = {"pattern"},
    .colors = {
      {"coat", "#24252b"}, {"breast", "#25262c"}, {"legging", "#232429"}, {"head", "#1f2025"}, {"nape", "#26272e"}, {"throat", "#24252b"}, {"bristle", "#18191d"}, {"wing", "#1f2026"}, {"lining", "#35363e"}, {"tail", "#1f2026"}, {"rump", "#24252b"}, {"sheen", "#56607e"}, {"gloss", "#475883"}, {"dark", "#15161c"}, {"light", "#f3f1ea"}, {"patch", "#3f8fd6"},
      {"eyes", "#3a2418"}, {"beak", "#2b2c33"}, {"beakTip", "#1d1e24"}, {"mouth", "#b0616a"}, {"legs", "#2a2b31"}, {"scale", "#4a4c57"}, {"claws", "#17181d"},
    },
    .breeds = breeds(),
    .skeleton = skeleton,
    .lidShut = 96,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = BIRD_CHANNELS(),
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.05 ? 2.4 : y < 0.2 ? 1.5 : 1.0; },
    .manner = {.tail = 0},
    .gaits = {{"walk", {.time = 0.86, .stride = 1.35, .down = 0.6, .lift = 0.3, .curl = 42, .tip = 22}}, {"trot", {.time = 0.5, .stride = 2.0, .lift = 0.36}}, {"bound", {.time = 0.76, .stride = 1.8, .lift = 0.36}}, {"strut", {.time = 1.05, .stride = 1.2, .down = 0.6, .lift = 0.4, .curl = 52, .tip = 26, .roll = 2, .bend = 1}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_crow() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::crow());
}
}  // namespace fx
