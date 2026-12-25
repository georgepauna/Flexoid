#include "owl.h"

#include "../../core/prims.h"
#include "../birds.h"
#include "../paint.h"
#include "eagle.h"

namespace fx::animals::owl {

using namespace birds;
using namespace bird_clips;
using eagle::airborne, eagle::bale, eagle::between, eagle::circle, eagle::clip, eagle::facing, eagle::flat, eagle::foremost, eagle::hooked, eagle::InTrunk, eagle::inTrunk, eagle::level, eagle::loop, eagle::OPEN,
  eagle::ribbonOn, eagle::rimmed, eagle::Shell, eagle::shell, eagle::spread, eagle::tuckLegs, eagle::underwing, eagle::upon, eagle::upright;

namespace {

// ---- the builds ------------------------------------------------------------------------------------------------------------------------------------
struct Build { BirdJoints joints; BirdWays ways; };
// (the head is the same on both: its joint stands under the middle of it, so that it can go right round)
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    {"owl", {
      .joints = {
        .body = {0.385, -0.025}, .hips = {0.295, -0.075}, .chest = {0.49, 0.03}, .neck = {{0.54, 0.052}, {0.61, 0.056}}, .head = {0.68, 0.06}, .jaw = {0.715, 0.145}, .beak = {0.663, 0.212}, .eye = {0.056, 0.76, 0.158},
        .tail = {{0.27, -0.135}, {0.07, -0.22}},
        .leg = {.x = 0.076, .foot = 0.092, .hip = {0.265, -0.01}, .knee = {0.212, 0.055}, .hock = {0.108, -0.018}, .ball = {0.028, 0.03}},
        .toes = {{"In", {0.088, -30}}, {"Mid", {0.1, 6}}, {"Out", {0.082, 128}}, {"Back", {0.07, 176}}},
        .wing = {.x = {0.12, 0.178, 0.17, 0.148}, .shoulder = {0.55, 0.045}, .elbow = {0.37, -0.1}, .wrist = {0.475, 0.08}, .tip = {0.315, -0.015}, .lie = Five{-33, -31, -32, -35, -37}},
      },
      .ways = {.bob = 0, .waddle = 2.2, .legs = "behind", .neck = 0.1, .open = {.arm = -14, .fore = 22, .hand = -8, .quills = {-97, -94, -84, -50, -16}}, .beat = {.up = 52, .down = 38, .fold = 0.6, .rate = 2.8}, .fan = 24},
    }},
    // down with two eyes in it
    {"chick", {
      .joints = {
        .body = {0.31, -0.02}, .hips = {0.25, -0.05}, .chest = {0.38, 0.015}, .neck = {{0.4, 0.028}, {0.45, 0.032}}, .head = {0.5, 0.035}, .jaw = {0.535, 0.12}, .beak = {0.488, 0.182}, .eye = {0.057, 0.582, 0.133},
        .tail = {{0.22, -0.12}, {0.13, -0.17}},
        .leg = {.x = 0.076, .foot = 0.09, .hip = {0.23, -0.01}, .knee = {0.185, 0.045}, .hock = {0.1, -0.02}, .ball = {0.028, 0.03}},
        .toes = {{"In", {0.085, -30}}, {"Mid", {0.095, 6}}, {"Out", {0.08, 128}}, {"Back", {0.065, 176}}},
        .wing = {.x = {0.1, 0.158, 0.156, 0.142}, .shoulder = {0.42, 0.03}, .elbow = {0.29, -0.075}, .wrist = {0.365, 0.055}, .tip = {0.27, -0.01}, .lie = Five{-34, -31, -31, -33, -35}},
      },
      .ways = {.bob = 0, .waddle = 3.6, .legs = "behind", .neck = 0.1, .beat = {.up = 46, .down = 34, .fold = 0.5, .rate = 5}, .fan = 16},
    }},
  };
  return all;
}
bool chick(const Traits& t) { return t.options["build"] == "chick"; }
double headOf(const Traits& t) { return t.body["head"] * (1 + 0.14 * t.toon); }
BirdJoints jointsOf(const Traits& t) {
  const auto& b = t.body;
  return shapedBird(BUILDS().at(t.options["build"]).joints, {.legs = b["legs"], .tail = b["tail"], .wing = b["wings"], .toes = b["talons"], .head = headOf(t), .wide = 0.5 + 0.5 * b["bulk"], .stance = b["stance"]});
}
struct Face { BirdJoints j; };
const BirdJoints& faceOf(const Traits& t) { return t.kept.get<Face>([&] { return Face{jointsOf(t)}; }).j; }

// ---- the face --------------------------------------------------------------------------------------------------------------------------------------
constexpr double MID = 0.066;
/** How far out the rim of the facial disc is, `a` radians from the top round to the bottom (in the head's own units). */
double rimAt(const Traits& t, double a) {
  const double d = t.body["disc"];
  const auto bump = [&](double at, double w) { return exp(-pow((a - at) / w, 2)); };
  const Str& kind = t.options["face"];
  if (kind == "heart") return 0.121 * d * (1 - 0.44 * bump(0, 0.34) + 0.05 * bump(0.85, 0.5) - 0.1 * bump(2.35, 0.55) + 0.07 * bump(PI, 0.35));
  if (kind == "flat") return 0.104 * d * (1 - 0.3 * bump(0, 0.5) + 0.1 * bump(1.5, 0.6) - 0.12 * bump(PI, 0.7));
  return 0.117 * d * (1 - 0.24 * bump(0, 0.36) + 0.05 * bump(1.3, 0.7) - 0.06 * bump(PI, 0.6));
}
struct OnFace { double x, y, z, q, e, a; };
/** A place on the head in its own units, and how far out in the disc it is: 0 between the eyes, 1 its rim. */
OnFace onFace(const Traits& t, double px, double py, double pz) {
  const BirdJoints& j = faceOf(t);
  const double hs = headOf(t), x = px / hs, y = (py - j.head[0]) / hs, z = (pz - j.head[1]) / hs, a = atan2(abs(x), y - MID), dx = abs(x) - 0.056, dy = y - 0.08;
  return {x, y, z, z < 0 ? 9 : hypot(x, y - MID) / rimAt(t, a) + 5 * max(0.0, 0.052 - z), hypot(dx, dy), atan2(dy, dx)};
}

using Cs = Rec<RGB>;
void head(Spot& p, const Cs& c, const Traits& t, const Barb* b = nullptr) {
  const auto [x, y, z, q, e, a] = onFace(t, p.x, p.y, p.z);
  const Str &kind = t.options["face"], &crown = t.options["crown"], &brow = t.options["brow"];
  p.set(c["head"]);
  if (crown == "spots") p.mix(c["light"], b ? edge(b->v, 0.62, 0.05) * (1 - edge(abs(b->u), 0.5, 0.2)) : 0);
  if (crown == "streaks") p.mix(c["dark"], b ? 0.8 * (1 - edge(abs(b->u), 0.4, 0.2)) : 0);
  if (b || q > 1.12) return;
  // the disc: the feathers go out from each eye like rays, darker about it
  const bool heart = kind == "heart";
  const double ray = 0.5 + 0.5 * sin(a * 23 + 5 * noise(p.x, p.y, p.z, 0.03, 2)), f = noise(cos(a) * 0.1, sin(a) * 0.1, e * 0.25, 0.012, 5);
  p.set(c["disc"]).tone(1 - 0.13 * edge(ray, 0.72, 0.1) * edge(e, 0.045, 0.01) - 0.08 * f);
  if (t.options["rings"] == "rings") p.mix(c["dark"], 0.6 * edge(cos((e - 0.052) * 420), 0.25, 0.3) * edge(e, 0.046, 0.004));
  p.mix(c["rim"], edge(q, 0.935, 0.02));
  p.mix(c["mask"], (heart ? 0.85 : 0.9) * (1 - edge(e, heart ? 0.043 : 0.05, 0.02)) * (heart ? edge(-(abs(x) - 0.056) + (y - 0.08) * -0.6, -0.005, 0.02) : 1));
  // white from the beak up between the eyes and over them; and a white chin
  if (brow != "none") {
    const double up = abs(abs(x) - (0.006 + 0.62 * max(0.0, y - 0.05))) - 0.0125, over = abs(y - (0.095 + 0.044 * t.body["eyes"] - 5 * pow(abs(x) - 0.062, 2))) - 0.0115;
    p.mix(c["brow"], max(edge(-up, 0, 0.004) * edge(y, 0.045, 0.01) * (1 - edge(y, 0.13, 0.006)), edge(-over, 0, 0.004) * edge(abs(x), 0.03, 0.01) * (1 - edge(abs(x), 0.105, 0.01))));
    if (brow == "moustache") p.mix(c["brow"], edge(0.024 - hypot((abs(x) - 0.028) * 0.62, y - 0.012), 0, 0.005)).mix(c["dark"], edge(0.013 - hypot(x, (y + 0.006) * 0.8), 0, 0.004));
  }
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** A place in the trunk's own frame: up from its axis, along it. */
V2 lying(const Traits& t, double y, double z) {
  const BirdJoints& j = faceOf(t);
  const double a = atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]), C = cos(a), S = sin(a), dy = y - j.body[0], dz = z - j.body[1];
  return {dy * C - dz * S, dz * C + dy * S};
}
void plume(Spot& p, const Barb& b, const Cs& c, const Traits& t) {
  const Str &pat = t.pattern, &kind = b.kind;
  const bool quill = kind == "primary" || kind == "secondary" || kind == "tertial", tail = kind == "tail" || kind == "uppertail" || kind == "undertail", small = !quill && kind != "tail", shaft = abs(b.u) < 0.05;
  const double rim = small ? max(edge(abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : max(edge(abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05));
  if (kind == "head") { head(p, c, t, &b); p.tone(1 - 0.16 * rim); return; }
  if (kind == "rim") { p.set(c["rim"]).mix(c["disc"], 0.8 * (1 - edge(b.v, 0.36, 0.08))).mix(c["head"], 0.55 * edge(b.v, 0.86, 0.05)); return; }
  if (kind == "whisker" || kind == "brow") { p.set(c["brow"]).tone(1 - 0.12 * rim); return; }
  if (kind == "tuft") { p.set(c["tuft"]).mix(c["head"], 0.9 * edge(abs(b.u), 0.55, 0.12)); return; }
  const auto [up, along] = lying(t, p.y, p.z);
  const bool front = kind == "fluff" || (kind == "body" && up < 0.0 && (p.nz > 0.02 || up < -0.05));
  p.set(c[kind == "fluff" ? "legging" : front ? "breast" : tail ? "tail" : quill ? "wing" : kind == "under" ? "lining" : "coat"]);
  if (kind == "tertial") p.mix(c["coat"], 0.6);
  if ((quill || kind == "tail") && t.options["bars"] == "bars") {
    const double n = kind == "tail" ? 4.4 : 5.2, f = b.v * n + 0.22 * abs(b.u), d = abs(f - floor(f) - 0.5) * 2;
    p.mix(c["bar"], 0.85 * (1 - edge(d, 0.42, 0.12)) * (b.v < 0.93 ? 1 : 0));
  }
  if (front && kind == "body") {
    // (drawn for where a narrow feather has its vertices: across at 0.4, along at 0.2, 0.32 … 0.8, 0.92)
    const bool mid = abs(b.u) < 0.5;
    const double v = b.v, odd = sin(b.i * 91 + round(p.x * 26) * 2.4);
    if (pat == "barred") p.mix(c["dark"], 0.88 * (v > 0.62 && v < 0.84 ? 1 : 0)).mix(c["throat"], along > 0.15 ? 0.94 : 0);
    if (pat == "streaked") p.mix(c["dark"], mid ? 0.92 * edge(v, 0.12, 0.05) * (1 - edge(v, 0.9, 0.02)) : v > 0.5 && v < 0.6 ? 0.55 : 0);
    if (pat == "spotted") p.mix(c["dark"], mid && v > 0.75 && v < 0.85 && odd > -0.25 ? 0.95 : 0);
    if (pat == "flecked") p.mix(c["dark"], v > 0.75 && v < 0.85 && odd > 0.1 && along < 0.13 ? 0.8 : 0);
    if (pat == "scaled") p.mix(c["dark"], (mid ? 0.92 * edge(v, 0.4, 0.05) : 0.5 * edge(v, 0.6, 0.05)) * (1 - edge(v, 0.86, 0.02)));
  }
  if (!front && small && !tail && kind != "under") {
    // the back is bark: dark along the shaft, and a pale drop at the end of a feather here and there
    if (pat == "flecked") p.mix(c["dark"], 0.85 * (b.v > 0.62 && b.v < 0.82 && abs(b.u) < 0.72 && sin(b.i * 57 + p.x * 40) > -0.6 ? 1 : 0));
    else {
      p.mix(c["dark"], (pat == "spotted" ? 0.35 : 0.62) * edge(b.v, 0.15, 0.1) * (1 - edge(abs(b.u), 0.22, 0.14))).mix(c["dark"], 0.3 * edge(noise(p.x, p.y, p.z, 0.016, 4), 0.62, 0.08));
      if (pat == "spotted" || pat == "scaled" || kind != "body") p.mix(c["light"], 0.95 * edge(0.2 - hypot((b.v - 0.84) * 1.6, (b.u - (kind == "covert" ? 0.35 : 0)) * 0.42), 0, 0.04));
    }
  }
  const bool pale = p.c[0] + p.c[1] + p.c[2] > 1.75;
  p.tone(1 - (pale ? 0.15 : 0.24) * rim);
  if (shaft && !small) p.tone(pale ? 0.82 : 1.25);
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
struct Look { double up = 0, tilt = 0; };
/** The head turned right round on the top of the neck, `left` degrees and more than half a circle if it likes: each joint of the neck does its share. */
void swivel(APose& p, double left, const Look& o = {}) {
  const List<Str> b = listOf<Str>(p.skel.roles.neck, "Head");
  for (const Str& n : b) p.turn(n, 0, left / b.size(), 0);
  p.turn("Head", -o.up, 0, -o.tilt);
}
/** One eye shut, `k` of the way. */
void wink(APose& p, std::string_view side, double k) {
  const auto [x, y, z] = p.skel.lidAxis;
  const double g = side == "Left" ? 1 : -1;
  const Str n = Str(side) + "Lid";
  const Quat* was = p.turns.get(n);
  Quat q = was ? *was : Quat();
  p.turns.set(n, q.multiply(Quat().setFromAxisAngle({x, y * g, z * g}, (k * 90 * PI) / 180)));
}
void swell(APose& p, double k) { if (k > 0.001) p.scales.set("Throat", {1 + 0.34 * k, 1 + 0.26 * k, 1 + 0.5 * k}); }
void horns2(APose& p, double k) { p.both("Tuft", -26 * k, 0, 12 * k); }
/** The head drawn in between the shoulders. */
void sunk(APose& p, const ClipContext& a, double k, const Gaze& look = {}) { neckTo(p, a.L, headAt(p, {.up = -0.46 * k, .ahead = 0.05 * k}).add(Vec3(0, p.y * a.L * 0.9, p.z * a.L)), look, 1); }
bool barn(const ClipContext& a) { return a.options["face"] == "heart"; }

/** Hoo. (Hu.) Hu, hu, hoooo: it bows to each, and its throat fills. */
void hoot(APose& p, double t, const ClipContext& a) {
  const auto note = [&](double b, double l) { return hold(t, b - 0.12, b, b + l, b + l + 0.2); };
  const double n = note(0.6, 0.5) + 0.6 * note(1.85, 0.06) + 0.8 * note(2.2, 0.06) + 0.85 * note(2.5, 0.06) + note(2.85, 0.75), k = hold(t, 0.1, 0.5, 3.6, 4.1);
  p.up -= 11 * k + 5 * n;
  p.y -= 0.05 * k;
  neckTo(p, a.L, headAt(p, {.up = -0.08 * k, .ahead = 0.14 * k + 0.1 * n}).add(Vec3(0, p.y * a.L * 0.6, 0)), {.up = level(a) - 4 * k - 5 * n, .left = 5 * wave(t * 0.3) * k});
  p.jaw(8 * n);
  swell(p, 0.25 * k + 0.85 * n + 0.05 * n * wave(t * 9));
  wings(p, a, {.raise = 5 * k + 4 * n});
  p.tail({.up = 7 * k + 9 * n});
  horns2(p, 0.5 * k);
  p.blink(max(0.5 * n, blinks(t, 1.6, 3.95)));
}
/** What a barn owl has instead: a scream like a gate. */
void screech(APose& p, double t, const ClipContext& a) {
  const double k = hold(t, 0.1, 0.45, 2.3, 2.9), n = hold(t, 0.5, 0.6, 2.05, 2.25), r = n * wave(t * 15);
  p.up += -8 * k + 0.8 * r;
  neckTo(p, a.L, headAt(p, {.up = 0.02 * k, .ahead = 0.2 * k + 0.02 * r, .left = 0.12 * wave(t * 0.6) * k}), {.up = level(a) + 10 * n, .tilt = 7 * wave(t * 0.6) * k});
  p.jaw(34 * n + 2 * r);
  swell(p, 0.5 * n);
  wings(p, a, {.spread = 0.24 * k, .raise = 24 * k + 3 * r, .sweep = 8 * k});
  p.tail({.up = 6 * k});
  fan(p, 14 * k);
  p.blink(max(0.45 * n, blinks(t, 2.5)));
}
/** Twice as big: both wings up beside it like shields with their backs to you, low in the middle, and it sways. */
void puff(APose& p, double t, const ClipContext& a, double k) {
  const double s = wave(t * 0.55), v = mod(t, 1.8), clap = hold(v, 1.0, 1.04, 1.06, 1.1) + hold(v, 1.2, 1.24, 1.26, 1.3);
  over(p, a, 0.5 * s * k);
  p.y -= 0.16 * k;
  p.up -= 15 * k;
  p.leg("*", {.out = 0.06 * k});
  p.scales.set("Chest", {1 + 0.1 * k, 1 + 0.06 * k, 1 + 0.1 * k});
  neckTo(p, a.L, headAt(p, {.up = -0.3 * k, .ahead = 0.22 * k, .left = 0.24 * s * k}).add(Vec3(0, p.y * a.L * 0.8, 0)), {.up = level(a) - 2 * k, .tilt = -10 * s * k});
  for (int g : {1, -1}) wings(p, a, {.spread = 0.94 * k, .raise = (104 + 5 * s * g) * k, .sweep = 16 * k, .bend = 16 * k, .pitch = 62 * k}, g > 0 ? 'L' : 'R');
  p.jaw(16 * (hold(v, 0.9, 1.0, 1.0, 1.05) + hold(v, 1.1, 1.18, 1.18, 1.25)) * k + 5 * k - 5 * clap * k);
  p.tail({.up = 10 * k});
  fan(p, 36 * k);
  horns2(p, -1.4 * k);
  p.blink(0.0);
}

/** On long legs with no neck to speak of it has to sit down on its heels to get at anything on the ground: `k` of the way. */
AnimalClip squat(const Str& name, const Fn<double(double t)>& k) {
  return BIRD()[name].with({.fn = [=](APose& p, double t, double u, const ClipContext& a) { p.y -= k(t) * clamp(0.86 - (1.5 * neckLength(p.skel)) / a.L, 0, 0.5); BIRD()[name].fn(p, t, u, a); }});
}

/** What it does on the ground. */
OwnClips afoot() {
  return {
    {"Idle", clip("Stand", "stand", 10, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // nothing moves but the head, and that all at once; a slow blink, as if it cost something
      over(p, a, keys(t, {{0, 0.2}, {4, 0.25}, {5.2, -0.4}, {9, -0.35}, {10, 0.2}}));
      p.breathe(u * 3, 0.8);
      const double left = darts(t, {{0, 0}, {1.2, 48}, {3.4, 40}, {4.4, -62}, {6.8, -54}, {8.2, 0}}, 0.22), tilt = darts(t, {{0, 0}, {3.4, 14}, {4.4, 0}, {6.8, -10}, {8.2, 0}}, 0.25), shrug = hold(t, 8.8, 9.1, 9.25, 9.7);
      swivel(p, left, {.up = level(a) + darts(t, {{0, 0}, {1.2, -6}, {4.4, 5}, {8.2, 0}}, 0.22), .tilt = tilt});
      wings(p, a, {.raise = 6 * shrug + 2 * shrug * wave(t * 6)});
      p.tail({.up = 1.5 * wave(u * 3) - 4 * shrug});
      p.blink(max(hold(t, 2.4, 2.62, 2.72, 3.0), hold(t, 5.6, 5.85, 5.95, 6.3), blinks(t, 1.25, 4.5, 8.25, 9.1)));
    })},
    {"LookAround", clip("Look about", "stand", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      const double left = darts(t, {{0, 0}, {0.6, 70}, {1.4, 152}, {2.8, 96}, {3.4, -40}, {4.1, -120}, {5.0, -168}, {6.6, -60}, {7.2, 0}}, 0.26);
      over(p, a, -left / 260);
      p.breathe(u * 3, 0.7);
      swivel(p, left, {.up = level(a) + darts(t, {{0, 0}, {1.4, 8}, {3.4, -8}, {5, 6}, {7.2, 0}}, 0.26), .tilt = darts(t, {{0, 0}, {2.8, 12}, {3.4, 0}, {6.6, -12}, {7.2, 0}}, 0.26)});
      p.tail({.up = 1.5 * wave(u * 3), .left = -left * 0.03});
      p.blink(blinks(t, 0.7, 1.55, 3.5, 5.1, 7.3));
    })},
    {"Alert", upon("Alert", [](APose& p) { horns2(p, 1); })},
    {"Call", clip("Hoot", "voice", 4.3, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      if (barn(a)) screech(p, t * 0.72, a);
      else hoot(p, t, a);
    }, {.into = "Idle", .marks = {{"call", 0.6}, {"long", 2.85}}})},
    {"HeadTurn", clip("Turn its head three quarters round", "tricks", 6, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // round by its left, slowly and without a stop, till it looks at you over the other shoulder; and back in one go
      const double left = keys(t, {{0, 0}, {0.35, -7}, {2.7, 270}, {4.1, 270}, {4.35, 276}, {5.0, -5}, {5.35, 0}}), k = hold(t, 0.2, 0.7, 4.3, 5);
      p.breathe(t * 0.4, 0.8);
      p.y += 0.03 * k;
      swivel(p, left, {.up = level(a) + 4 * k, .tilt = 12 * hold(t, 2.9, 3.2, 3.8, 4.15)});
      wings(p, a, {.raise = 5 * ring(t - 5.0, 4, 0.4) * (t > 5 ? 1 : 0)});
      p.tail({.up = 2 * k});
      p.blink(max(hold(t, 3.3, 3.45, 3.55, 3.75), hold(t, 4.95, 5.05, 5.1, 5.3)));
    }, {.into = "Idle", .marks = {{"round", 2.7}, {"back", 4.35}}})},
    {"HeadTilt", clip("Look at you upside down", "tricks", 4, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // the face goes round like the hand of a clock, in jerks, and stays where it is
      const double eye = p.skel.j("LeftEye")[1], top = p.skel.j("Head")[1], neck = p.skel.j("Neck1")[1];
      const double tilt = darts(t, {{0, 0}, {0.25, 32}, {1.0, 74}, {1.7, 118}, {3.2, 0}}, 0.3), k = min(1.0, tilt / 60), q = (tilt * PI) / 180, R = (eye - top) * 0.85, d = -0.4 * k * (top - neck);
      p.breathe(t * 0.4, 0.8);
      over(p, a, 0.3 * k);
      neckTo(p, a.L, headAt(p).add(Vec3(-sin(q) * R + p.x * a.L, (1 - cos(q)) * R + d, 0.02 * k)), {.up = level(a) + 3 * k, .tilt = tilt});
      p.blink(blinks(t, 0.4, 1.95, 2.35, 3.3));
      horns2(p, 0.6 * k);
    }, {.into = "Idle"})},
    {"HeadBob", clip("Bob its head to measure how far", "tricks", 3.2, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // the eyes cannot turn in the head, so the head goes round: down, over, up, each a jerk, and the face looks at the one place all the while
      const double x = darts(t, {{0, 0}, {0.3, 0.42}, {0.95, 0.42}, {1.25, -0.4}, {1.9, -0.4}, {2.35, 0.1}, {2.8, 0}}, 0.2), y = darts(t, {{0, 0}, {0.3, -0.12}, {0.65, -0.42}, {1.25, -0.2}, {1.6, -0.46}, {1.9, -0.1}, {2.35, 0.02}, {2.8, 0}}, 0.2);
      over(p, a, 0.55 * x);
      p.y += 0.22 * y;
      p.up -= 5;
      p.spine({.left = 0});
      p.roll -= 9 * x;
      neckTo(p, a.L, headAt(p, {.up = y, .ahead = 0.14, .left = x * 1.05}).add(Vec3(p.x * a.L * 0.5, p.y * a.L, 0)), {.up = level(a) - 7, .left = -11 * x, .tilt = 16 * x});
      p.tail({.up = 3, .left = -5 * x});
      p.breathe(u * 2, 0.4);
      p.blink(blinks(t, 1.3));
    })},
    {"Wink", clip("Wink", "tricks", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      const double k = hold(t, 0.2, 0.5, 1.7, 2.1), w = hold(t, 0.85, 0.98, 1.3, 1.48), nod = hold(t, 0.88, 1.0, 1.05, 1.3);
      swivel(p, 7 * k, {.up = level(a) + 5 * k - 9 * nod, .tilt = -16 * k});
      p.y += 0.02 * k - 0.02 * nod;
      wink(p, "Left", w);
      p.blink(max(0.12 * w, blinks(t, 0.32, 1.95)));
      horns2(p, 0.7 * k);
      p.breathe(t * 0.5, 0.7);
    }, {.into = "Idle", .marks = {{"wink", 0.98}}})},
    {"PuffUp", clip("Puff itself up", "feel", 5.2, false, [](APose& p, double t, double, const ClipContext& a) { carried(p, a), puff(p, t, a, keys(t, {{0, 0}, {0.55, 1.05}, {0.8, 1}, {4.3, 1}, {5.0, 0}})); }, {.into = "Idle"})},
    {"Threaten", clip("Threaten", "fight", 3.6364, true, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // (two sways of `puff`, so that the loop shuts)
      puff(p, t, a, 1);
      p.jaw(8);
    })},
    {"Pounce", clip("Pounce", "fight", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // it has heard something in the grass: the face down to it, a crouch, up without a sound and down on it with both feet
      const double hear = hold(t, 0, 0.18, 0.62, 0.8), crouch = hold(t, 0.4, 0.68, 0.7, 0.98), v = clamp((t - 0.8) / 0.6, 0, 1), rise = 4 * v * (1 - v) * 0.62, land = hold(t, 1.36, 1.52, 1.6, 2.0), on = hold(t, 0.74, 1.2, 1.9, 2.4), look = hold(t, 1.3, 1.5, 1.95, 2.3), k = hold(t, 0.6, 0.84, 1.75, 2.3);
      p.y += -0.24 * crouch + rise - 0.2 * land;
      p.z += -0.1 * crouch + 0.34 * on;
      p.up += -12 * hear - 9 * crouch + 26 * hold(t, 0.95, 1.12, 1.25, 1.42) - 10 * look;
      p.leg("*", {.up = rise + 0.24 * hold(t, 0.95, 1.12, 1.2, 1.36), .ahead = 0.34 * on, .flat = 1 - hold(t, 0.78, 0.86, 1.3, 1.4)});
      p.leg("*", {.ahead = 0.34 * on + 0.5 * hold(t, 0.93, 1.12, 1.22, 1.38), .curl = -18 * hold(t, 0.95, 1.12, 1.24, 1.36)});
      toes(p, {.grip = -14 * hold(t, 0.95, 1.12, 1.26, 1.34) + 22 * hold(t, 1.34, 1.42, 1.9, 2.2)});
      const Wings f = beat(clamp((t - 0.72) / 0.42, 0, 1.5), {.up = 54, .down = 30, .fold = 0.4}, 0.9, 96);
      Wings w = between(f, {.raise = 74, .sweep = 18, .bend = -18, .pitch = 8}, ramp(t, 1.24, 1.42));
      w.spread = 0.92 * k, w.raise *= k, w.bend *= k, w.sweep *= k;
      wings(p, a, w);
      fan(p, 40 * k);
      p.tail({.up = -8 * k});
      const double lean = darts(t, {{0, 0}, {0.12, 0.2}, {0.4, -0.16}, {0.62, 0}}, 0.1);
      neckTo(p, a.L, headAt(p, {.up = -0.2 * hear - 0.24 * look, .ahead = 0.22 * hear + 0.2 * look, .left = lean}).add(Vec3(0, p.y * a.L * 0.9, p.z * a.L * 0.9)), {.up = level(a) - 30 * hear - 26 * hold(t, 0.8, 1.0, 1.25, 1.4) - 40 * look, .tilt = 60 * lean});
      p.jaw(12 * hold(t, 1.0, 1.15, 1.3, 1.45));
      p.blink(blinks(t, 1.42, 2.35));
    }, {.into = "Idle", .marks = {{"leap", 0.8}, {"land", 1.4}}})},

    {"Peck", squat("Peck", [](double t) { return hold(t, 0, 0.32, 1.2, 1.55); })},
    {"EatStart", squat("EatStart", [](double t) { return ramp(t, 0, 0.6); })},
    {"Eat", squat("Eat", [](double) { return 1.0; })},
    {"EatEnd", squat("EatEnd", [](double t) { return 1 - ramp(t, 0, 0.6); })},
    {"Drink", squat("Drink", [](double t) { return hold(t, 0, 0.6, 1.15, 1.7); })},
    // (the wing on top lies on it, it does not hover)
    {"Die", upon("Die", [](APose& p, double t, double, const ClipContext& a) { p.sink -= 0.04 * ramp(t, 0.35, 0.8), wings(p, a, {.spread = -0.18 * ramp(t, 0.8, 1.3), .raise = -13 * ramp(t, 0.8, 1.3)}, 'L'); })},
    {"Dead", upon("Dead", [](APose& p, double, double, const ClipContext& a) { p.sink -= 0.04, wings(p, a, {.spread = -0.18, .raise = -13}, 'L'); })},
  };
}
/** Asleep (the head stays where it is, it only sinks), and in the air. */
OwnClips asleepAndAloft() {
  return {
    {"FallAsleep", clip("Fall asleep", "rest", 3, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      const double k = ramp(t, 0.3, 2.6), nod = hold(t, 0.9, 1.3, 1.35, 1.6);
      brood(p, a, 1, 1);
      sunk(p, a, lerp(0.45, 1.05, k), {.up = -10 * k - 9 * nod, .tilt = 5 * k});
      p.breathe(t * 0.35, 1.2);
      wings(p, a, {.raise = 4 * k});
      p.blink(max(keys(t, {{0, 0}, {0.7, 0.5}, {1.2, 0.9}, {1.6, 0.35}, {2.3, 1}}), 0));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double, double u, const ClipContext& a) {
      carried(p, a);
      brood(p, a, 1, 1);
      sunk(p, a, 1.05 - 0.05 * wave(u), {.up = -10 + 1.5 * wave(u), .tilt = 5});
      p.breathe(u, 1.8);
      wings(p, a, {.raise = 4 + 1.5 * wave(u)});
      p.blink(1);
    })},
    {"DaySleep", clip("Sleep by day on a branch", "rest", 9, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // up against the trunk with everything drawn in; once one eye opens a crack, sees that it is still day, and shuts
      const double eye = hold(t, 4.2, 4.7, 5.7, 6.4), left = 26 * hold(t, 4.5, 4.75, 5.5, 5.9);
      p.y -= 0.24;
      p.up += 6 + 1.6 * wave(u * 2);
      p.leg("*", {.out = -0.03});
      toes(p, {.grip = 16 + 2 * wave(u * 2)});
      p.breathe(u * 2, 1.7);
      sunk(p, a, 0.95 - 0.06 * wave(u * 2), {.up = -9 + 1.5 * wave(u * 2), .left = left, .tilt = 6 - 10 * hold(t, 4.5, 4.75, 5.5, 5.9)});
      wings(p, a, {.raise = 3 + 1.2 * wave(u * 2) + 6 * hold(t, 7.2, 7.35, 7.45, 7.8)});
      p.tail({.up = 2 * wave(u * 2) - 4 * hold(t, 7.2, 7.35, 7.45, 7.8)});
      wink(p, "Left", 1 - 0.55 * eye);
      wink(p, "Right", 1);
      horns2(p, 0.4);
    })},

    // ---- in the air
    {"TakeOff", upon("TakeOff", [](APose& p, double t) {
      const double l = 0.16 * hold(t, 0.42, 0.66, 0.76, 1.15);
      p.y += l;
      p.leg("*", {.up = p.legs["L"].up + l + 0.06 * hold(t, 0.44, 0.6, 0.66, 0.9)});
      tuckLegs(p, ramp(t, 0.55, 1.1));
    })},
    {"Fly", upon("Fly", [](APose& p) { tuckLegs(p, 1); }, {.length = 0.52})},
    {"Glide", upon("Glide", [](APose& p) { tuckLegs(p, 1); })},
    {"Soar", upon("Soar", [](APose& p) { tuckLegs(p, 1); })},
    {"Land", upon("Land", [](APose& p, double t) { p.y += 0.34 * hold(t, 0, 0.12, 0.4, 0.66); })},
    {"SilentGlide", clip("Quarter a field without a sound", "air", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
      // low and slow: three soft beats, then it hangs between its raised wings with its face to the ground and listens left and right
      const double flap = hold(t, 0, 0.35, 1.75, 2.3), s = wave(u), look = darts(t, {{0, 0}, {2.4, 34}, {3.5, -30}, {4.6, -44}, {5.4, 0}}, 0.24);
      p.y += 0.1 * flap * sin(TAU * (t / 0.62 - 0.3)) + 0.05 * wave(u);
      airborne(p, a, 1 + 2 * wave(u + 0.3), {.bank = 8 * s, .fan = 20 + 8 * (1 - flap), .look = -36, .left = look});
      const Wings f = spread(beat(t / 0.62, {.up = 46, .down = 30, .fold = 0.4}));
      for (int g : {1, -1}) {
        Wings w = OPEN;
        w.raise = 107 + 4 * s * g + 1.5 * wave(u * 4 + 0.2 * g), w.bend = 9 + 2 * wave(u * 3);
        wings(p, a, between(w, f, flap), g > 0 ? 'L' : 'R');
      }
      p.tail({.up = -3, .left = 6 * s});
      p.blink(blinks(t, 2.45, 4.7));
    }, {.speed = 5})},
  };
}
OwnClips clips() {
  OwnClips all;
  for (const auto& [name, clip] : BIRD()) all[name] = clip;
  return plumb(all.take(alive(afoot().take(asleepAndAloft()))));
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const Vec3 X(1, 0, 0), UP(0, 1, 0);
/** A star of five points lying on a place, `r` big. */
void star(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, double r, double spin = 0) {
  const Mat4 m = upright(at, n, r);
  const Skin S = k.skinAt(at);
  const auto P = [&](double a, double l, double y) { return Vec3(Vec3(sin(a) * l, y, cos(a) * l).applyMatrix4(m)); };
  k.bead(channel, at, {r * 0.42, r * 0.42, r * 0.16}, S, {.rows = 5, .cols = 10, .turn = facing(n)});
  for (int i = 0; i < 5; i++) { const double a = (i / 5.0) * TAU + spin; k.spike(channel, {P(a, 0.1, 0.03), P(a, 0.62, 0.02), P(a, 1, -0.05)}, r * 0.36, S, {.cols = 6, .flat = 0.4, .up = n, .steps = 3}); }
}
/** What hangs on a cord: the knot and its threads. */
void tassel(Kit& k, std::string_view channel, std::string_view knot, const Vec3& at, double size, const Skin& skin) {
  k.bead(channel, at, {size * 0.2, size * 0.24, size * 0.2}, skin, {.rows = 6, .cols = 10});
  loop(k, knot, circle(at.clone().add(Vec3(0, -size * 0.2, 0)), UP, size * 0.15, 10), size * 0.05, skin);
  for (int i = 0; i < 13; i++) {
    const double a = i * 2.4, o = sqrt(i / 13.0);
    k.lock(at.clone().add(Vec3(sin(a) * o * size * 0.1, -size * 0.16, cos(a) * o * size * 0.1)), {sin(a) * 0.22 * o, -1, cos(a) * 0.22 * o}, {.len = size * (0.85 - 0.1 * o), .wide = size * 0.09, .thick = 0.7, .droop = 0.1, .skin = skin, .sink = Str(channel), .belly = 0.6});
  }
}
/** Something drawn over the head down to `low`, `off` out from it and `thick`, in the head's own units. */
Shell headShell(Kit& k, std::string_view channel, const Fn<double(double a)>& low, double off = 0.005, double thick = 0.005) {
  const double hs = headOf(k.traits);
  press(k, [](const Vec3&, std::string_view part) { return part == "head" ? 1.0 : -1.0; }, {"tuft"});
  return shell(k, channel, {.at = k.local("Head", hs)(0, 0.06, -0.004), .tilt = 6, .low = low, .off = off * hs, .thick = thick * hs, .stiff = 9, .far = 0.15 * hs});
}

void cap(Kit& k) {
  const double hs = headOf(k.traits), w = (chick(k.traits) ? 0.118 : 0.132) * hs;
  const Skin H = k.on("Head");
  const Shell s = headShell(k, "cap", [](double a) { return lerp(44, 82, smoothstep(30, 125, abs(a))); });
  rimmed(k, "band", s, 0.0052 * hs);
  // the board, a little to the back and to one side; under it the cloth it sits on
  const RingPoint top = s.on(0, 0);
  const Vec3 up = Vec3(0.1, 1, -0.13).normalize();
  const Mat4 m = upright(top.p.clone().addScaledVector(up, 0.012 * hs), up, 1, Vec3(0.32, 0, 1));
  const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x * w, y * hs, z * w).applyMatrix4(m)); };
  bale(k, "board", m, {w, 0.0058 * hs, w}, H, 0.16);
  lathe(k.sink("cap"), {{0.052 * hs, -0.034 * hs}, {0.06 * hs, -0.006 * hs}, {0.001, -0.004 * hs}}, m, H, {.cols = 22});
  constexpr V2 corners[] = {{-1, -1}, {1, -1}, {1, 1}, {-1, 1}};
  List<Vec3> edges;
  for (int i = 0; i < 4; i++) for (double f : {0.03, 0.35, 0.65, 0.97}) {
    const auto [x, z] = corners[i];
    const auto [a, b] = corners[(i + 1) % 4];
    edges.push_back(P(lerp(x, a, f) * 0.995, 0, lerp(z, b, f) * 0.995));
  }
  loop(k, "band", edges, 0.0034 * hs, H);
  // the button, the cord over the edge, the tassel
  k.bead("cord", P(0, 0.0075, 0), {0.0125 * hs, 0.0062 * hs, 0.0125 * hs}, H, {.rows = 6, .cols = 12});
  const Vec3 e = P(0.98, 0.0085, 0.5), end = e.clone().add(Vec3(0.012 * hs, -0.058 * hs, 0.004 * hs));
  k.cord("cord", {P(0, 0.0105, 0), P(0.4, 0.0085, 0.24), P(0.8, 0.0085, 0.42), e, e.clone().add(Vec3(0.0095 * hs, -0.012 * hs, 0.003 * hs)), end}, 0.0031 * hs, H, {.cols = 6});
  tassel(k, "gold", "cord", end, 0.056 * hs, H);
}

void nightcap(Kit& k) {
  const double hs = headOf(k.traits);
  const Skin H = k.on("Head");
  const Shell s = headShell(k, "cap", [](double a) { return lerp(48, 88, smoothstep(25, 125, abs(a))); }, 0.006, 0.007);
  // the turned-up edge, ribbed
  const auto edgeAt = [&](double a) { return s.on(a, s.low(a) - 3, 0.001 * hs); };
  constexpr int n = 58;
  loop(k, "brim", filled(n, [&](int i) { return edgeAt((double(i) / n) * 360).p; }), Girth(0.0155 * hs, 0.0115 * hs), H);
  for (int i = 0; i < 44; i++) {
    const double a = (i / 44.0) * 360;
    const RingPoint c = edgeAt(a);
    const Vec3 u = s.on(a, s.low(a) - 9).p.sub(c.p).normalize();
    Pts rib;
    for (double f : {-1.0, -0.4, 0.4, 1.0}) rib.push_back(c.p.clone().addScaledVector(u, f * 0.0115 * hs).addScaledVector(c.n, (0.0118 - 0.006 * f * f) * hs));
    k.cord("brim", rib, 0.0032 * hs, H, {.cols = 5});
  }
  // the point of it: up, over and down beside the cheek, in rings of two colours
  const Vec3 top = s.on(180, 8).p;
  const auto from = [&](double x, double y, double z) { return Vec3(top.clone().add(Vec3(x * hs, y * hs, z * hs))); };
  const Curve q = curve({from(0, -0.03, 0), from(0.012, 0.03, -0.01), from(0.07, 0.052, -0.022), from(0.132, 0.018, -0.03), from(0.158, -0.052, -0.026)});
  const auto R = [&](double f) { return lerp(0.088, 0.017, pow(f, 0.72)) * hs; };
  constexpr int rings = 9;
  for (int i = 0; i < rings; i++) {
    const double a = double(i) / rings, b = (i + 1.0) / rings;
    k.spike(i % 2 ? "stripe" : "cap", {q(a), q((a + b) / 2), q(b + 0.012)}, R(a) * (i % 2 ? 1.02 : 1), H, {.tip = R(b) / R(a), .cols = k.n(18), .steps = 4});
  }
  loop(k, "stripe", filled(40, [&](int i) { return s.on(i * 9, 27 + 6 * max(0.0, cos((i * 9 * PI) / 180 + PI)), 0.001 * hs).p; }), Girth(0.0048 * hs, 0.0085 * hs), H);
  const Vec3 tip = q(1).add(Vec3(0.004 * hs, -0.018 * hs, 0));
  k.bead("bobble", tip, 0.02 * hs, H, {.rows = 8, .cols = 12});
  for (int i = 0; i < 26; i++) {
    const double y = 1 - (2 * i + 1) / 26.0, a = i * 2.4, c = sqrt(1 - y * y);
    k.lock(tip, {sin(a) * c, y, cos(a) * c}, {.len = 0.031 * hs, .wide = 0.0085 * hs, .thick = 0.8, .droop = 0.05, .skin = H, .sink = "bobble", .belly = 0.7});
  }
}

void glasses(Kit& k) {
  const double hs = headOf(k.traits), re = 0.0395 * hs * k.b("eyes"), R = max(re * 1.24, 0.043 * hs);
  const Skin H = k.on("Head");
  const auto h = k.local("Head", hs);
  const Vec3 e = v3(k.j("LeftEye")), N = Vec3(0.2, 0.0, 1).normalize(), c = e.clone().addScaledVector(N, re * 1.06);
  const auto mir = [](const Vec3& p, double g) { return Vec3(p.x * g, p.y, p.z); };
  // (low on the beak, as one looks over them)
  const Onto cheek = k.flesh.onto(h(0.125, 0.07, 0.02));
  const Onto ear = k.flesh.onto(h(0.13, 0.07, -0.05));
  const Onto behind = k.flesh.onto(h(0.115, 0.05, -0.085));
  const Vec3 out = c.clone().add(Vec3(R * 0.98, R * 0.16, -R * 0.22)), hinge = out.clone().add(Vec3(0.004 * hs, 0, -0.004 * hs));
  const List<Vec3> bow{hinge, cheek.p.clone().addScaledVector(cheek.n, 0.0145 * hs), ear.p.clone().addScaledVector(ear.n, 0.013 * hs), behind.p};
  k.sides([&](int g) {
    const auto M = [&](const Vec3& q) { return mir(q, g); };
    const Vec3 n = M(N);
    loop(k, "frame", circle(M(c), n, R, 30), Girth(0.0042 * hs, 0.0036 * hs), H);
    const Mat4 lens = upright(M(c), n, R * 0.98);
    lathe(k.sink("glass"), {{1, 0}, {0.7, 0.05}, {0.35, 0.075}, {0.001, 0.08}}, lens, H, {.cols = 22});
    k.cord("frame", mapped(bow, M), Girth(0.0028 * hs, 0.0042 * hs), H, {.cols = 6});
    k.bead("frame", M(hinge), {0.005 * hs, 0.0072 * hs, 0.006 * hs}, H, {.rows = 5, .cols = 8});
    // the pads on the beak
    const Vec3 pad = M(c.clone().add(Vec3(-R * 0.86, -R * 0.42, -0.004 * hs)));
    k.bead("frame", pad, {0.0035 * hs, 0.008 * hs, 0.0055 * hs}, H, {.rows = 5, .cols = 8});
  });
  const Vec3 a = c.clone().add(Vec3(-R * 0.93, R * 0.34, R * 0.1));
  const double top = max(a.z, e.z + re) + 0.004 * hs;
  k.cord("frame", {a, Vec3(a.x * 0.45, a.y + 0.011 * hs, top), Vec3(0, a.y + 0.0135 * hs, top + 0.001), Vec3(-a.x * 0.45, a.y + 0.011 * hs, top), mir(a, -1)}, 0.0036 * hs, H, {.cols = 7});
  // the chain from bow to bow behind the neck, link by link
  const Vec3& s0 = bow[2];
  const Curve line = curve({s0, Vec3(s0.x * 1.07, s0.y - 0.058 * hs, s0.z - 0.012 * hs), Vec3(s0.x * 0.93, s0.y - 0.108 * hs, s0.z - 0.055 * hs), Vec3(s0.x * 0.5, s0.y - 0.128 * hs, s0.z - 0.1 * hs), Vec3(0, s0.y - 0.134 * hs, s0.z - 0.112 * hs)});
  constexpr int n = 21;
  for (int g : {1, -1}) for (int i = 0; i < n; i++) {
    Vec3 p = mir(line((i + 0.5) / n), g);
    const Vec3 d = mir(line((i + 1.0) / n), g).sub(p).normalize();
    const Onto q = k.flesh.onto(p);
    const double off = p.clone().sub(q.p).dot(q.n);
    if (off < 0.013 * hs) p.addScaledVector(q.n, 0.013 * hs - off);
    if (i % 2) k.bead("chain", p, 0.0036 * hs, H, {.rows = 4, .cols = 6});
    else k.cord("chain", {p.clone().addScaledVector(d, -0.007 * hs), p, p.clone().addScaledVector(d, 0.007 * hs)}, 0.0021 * hs, H, {.cols = 5});
  }
}

void letter(Kit& k) {
  const Vec3 tip = v3(birdOf(k.skel).beak);
  const Skin H = k.on("Head");
  const double z = k.need("hat").r / 0.13, a = 0.07 * z, b = 0.047 * z;
  const bool owl = tip.z - k.j("Head")[2] < 0.19 * z * 1.2;
  // it hangs from the end of the beak by its upper edge, a little askew
  const Vec3 n = Vec3(0.06, 0.1, 1).normalize(), y = Vec3(0.13, 1, -0.1).normalize(), x = Vec3().crossVectors(y, n).normalize();
  const Vec3 c = tip.clone().add(Vec3(0, owl ? 0.012 * z : 0.008 * z, owl ? (k.opt("build") == "chick" ? 0.01 : -0.006) * z : -0.014 * z)).addScaledVector(y, -b * 0.82);
  const Mat4 m = Mat4().makeBasis(x, Vec3().crossVectors(n, x), n).setPosition(c);
  const auto P = [&](double u, double v, double w = 0) { return Vec3(Vec3(u * a, v * b, w * z).applyMatrix4(m)); };
  const auto skin = [&](const Vec3&) { return H; };
  bale(k, "paper", m, {a, b, 0.0042 * z}, H, 0.14);
  // the flap and the folds under it, the seal, and a ribbon round it
  for (int g : {1, -1}) {
    k.cord("fold", {P(g * 0.97, 0.93, 0.0044), P(g * 0.5, 0.42, 0.0048), P(0, -0.1, 0.005)}, 0.0016 * z, H, {.cols = 5});
    k.cord("fold", {P(g * 0.97, -0.93, 0.0044), P(g * 0.6, -0.5, 0.0046), P(g * 0.32, -0.18, 0.0046)}, 0.0012 * z, H, {.cols = 5});
  }
  k.bead("wax", P(0, -0.1, 0.0062), {0.0135 * z, 0.0135 * z, 0.0042 * z}, H, {.rows = 7, .cols = 14, .warp = [](Vec3& e) { const double q = atan2(e.y, e.x); e.x *= 1 + 0.1 * sin(q * 5 + 1), e.y *= 1 + 0.1 * sin(q * 5 + 1); }, .turn = facing(n)});
  loop(k, "wax", circle(P(0, -0.1, 0.0098), n, 0.0075 * z, 14), 0.0012 * z, H);
  for (int g : {1, -1}) ribbonOn(k, "ribbon", {P(g * 0.02, -0.16, 0.0054), P(g * 0.12, -0.62, 0.0072), P(g * 0.2, -1.22, 0.004)}, {n, n, n}, 0.0085 * z, 0.0012 * z, skin);
  // who it is for, on the back
  const Vec3 back = n.clone().negate();
  for (const auto& [v, u0, u1] : {V3{0.2, -0.4, 0.5}, V3{-0.14, -0.4, 0.34}, V3{-0.48, -0.1, 0.5}}) {
    Pts line;
    for (int i = 0; i < 9; i++) line.push_back(P(-lerp(u0, u1, i / 8.0), v + 0.05 * sin(i * 2.6), -0.0043));
    k.cord("ink", line, 0.0013 * z, H, {.cols = 5});
  }
  ribbonOn(k, "wax", {P(-0.84, 0.78, -0.0042), P(-0.72, 0.78, -0.0042), P(-0.6, 0.78, -0.0042)}, {back, back, back}, 0.02 * z, 0.0012 * z, skin);
}

void lantern(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r, g = k.need("girth").r;
  const Vec3 z = a.ahead.clone().normalize();
  const auto& S = k.skinAt;
  const TrunkFrame T = trunk(k);
  const Skin W = k.on(k.skel.has("Pendant") ? "Pendant" : "Chest");
  const auto band = k.strap("strap", a.at.clone().addScaledVector(z, -r * 0.14), z.clone().add(Vec3(0, 0.1, 0.25)).normalize(), {.wide = r * 0.3, .thick = r * 0.075, .off = r * 0.02, .round = true, .skin = S});
  flat(k, band, r * 0.4);
  const RingPoint& f = band[int(round(band.size() / 2.0))];
  const double q = g / 0.15, u = 0.021 * q;
  // the ring in front, and the lantern hung from it upon the breast
  const Vec3 eye = f.p.clone().addScaledVector(f.n, r * 0.1);
  k.bead("brass", eye, {r * 0.14, r * 0.14, r * 0.07}, S(f.p), {.rows = 6, .cols = 12, .turn = facing(f.n)});
  const Onto low = k.flesh.onto(T(0, -0.8 * g, 0.12), true);
  Vec3 at(0, eye.y - u * 5.2, 0);
  double out = -INF;
  for (double d : {-2.1, -1.0, 0.0, 1.0, 2.0}) {
    const auto hit = k.flesh.hit(Vec3(0, at.y + d * u, low.p.z - 0.1), {0, 0, 1}, 0.5, true);
    out = max(out, hit ? hit->z : 0);
  }
  at.z = max(out + 0.012 + u * 1.32, eye.z + u * 0.2);
  const Vec3 ring = at.clone().add(Vec3(0, u * 3.9, 0));
  loop(k, "brass", circle(eye.clone().lerp(ring, 0.42).add(Vec3(0, u * 0.1, 0)), X, eye.distanceTo(ring) * 0.62, 16), u * 0.14, W);
  const Mat4 m = upright(at, UP, u);
  const auto P = [&](double x, double y, double d) { return Vec3(Vec3(x, y, d).applyMatrix4(m)); };
  loop(k, "iron", circle(ring.clone().add(Vec3(0, -u * 0.45, 0)), {0, 0, 1}, u * 0.55, 14), u * 0.13, W);
  lathe(k.sink("iron"), {{0.001, -2.12}, {1.18, -2.12}, {1.26, -2.0}, {1.26, -1.72}, {1.02, -1.62}, {0.001, -1.6}}, m, W, {.cols = 20});
  lathe(k.sink("iron"), {{1.0, 1.42}, {1.32, 1.46}, {1.36, 1.6}, {1.05, 1.85}, {0.52, 2.45}, {0.46, 2.72}, {0.62, 2.78}, {0.5, 3.0}, {0.001, 3.08}}, m, W, {.cols = 20});
  loop(k, "brass", circle(P(0, 1.5, 0), UP, u * 1.36, 20), u * 0.09, W);
  loop(k, "brass", circle(P(0, -1.86, 0), UP, u * 1.27, 20), u * 0.09, W);
  for (int i = 0; i < 4; i++) {
    const double w = (i + 0.5) * (TAU / 4);
    const auto c = [&](double y, double l = 1.06) { return P(sin(w) * l, y, cos(w) * l); };
    k.cord("iron", {c(-1.7), c(-0.6, 1.1), c(0.5, 1.1), c(1.5)}, u * 0.1, W, {.cols = 6});
  }
  loop(k, "iron", circle(P(0, 0, 0), UP, u * 1.08, 20), u * 0.07, W);
  lathe(k.sink("glass"), {{0.86, -1.62}, {0.98, -1.2}, {1.0, 0.0}, {0.96, 1.1}, {0.84, 1.45}}, m, W, {.cols = 20});
  lathe(k.sink("wax"), {{0.42, -1.62}, {0.42, -0.62}, {0.32, -0.55}, {0.001, -0.6}}, m, W, {.cols = 12});
  k.spike("flame", {P(0, -0.55, 0), P(0.05, 0.05, 0.03), P(-0.06, 0.85, 0)}, u * 0.36, W, {.tip = 0.04, .cols = 9, .steps = 6});
  k.bead("flame", P(0, -0.3, 0), {u * 0.37, u * 0.42, u * 0.37}, W, {.rows = 6, .cols = 9});
  press(k, [&](const Vec3& p, std::string_view) { return abs(p.x) < u * 1.5 && abs(p.y - at.y) < u * 2.4 && p.z > 0 ? 1.0 : -1.0; }, {"body", "hackle"});
}

void mantle(Kit& k) {
  const InTrunk L = inTrunk(k);
  const bool young = chick(k.traits);
  const Anchor& a = k.need("neck");
  const double w = k.need("girth").r / 0.16, y0 = young ? 0.02 : 0.055;
  const Vec3 z = a.ahead.clone().normalize(), root = a.at.clone().addScaledVector(z, -a.r * 0.18);
  // (its hem runs in points; it stops at the neck, where its collar stands)
  const auto where = [&](const Vec3& p, std::string_view part) {
    if (part != "trunk" && part != "neck") return -0.02;
    const auto [up, along] = L(p);
    const double an = atan2(p.x, up), tip = 0.5 + 0.5 * cos(an * 7);
    return min(along - y0 * w - 0.03 * abs(sin(an)) + 0.05 * w * tip * tip + (up > 0 ? 0.075 * w : 0) * abs(cos(an)), a.r * 0.02 - p.clone().sub(root).dot(z));
  };
  press(k, [&](const Vec3& p, std::string_view part) { return where(p, part) + 0.018; }, {"body", "hackle", "fluff"});
  auto lines = cloth(k, "cloth", 0.0095, where);
  std::stable_sort(lines.begin(), lines.end(), [](const auto& p, const auto& q) { return p.size() > q.size(); });
  for (const auto& l : lines) hem(k, "trim", l, 0.0052);
  // the collar: a stiff one, open in front, turned out at its edge
  const auto& S = k.skinAt;
  const auto ring = k.ring(root, z, 40, 0.004);
  const int n = int(ring.size()), front = foremost(ring);
  constexpr double gap = 0.075;
  const auto at = [&](double f, double v, double off) {
    const double i = mod(mod(f - 0.5 + double(front) / n, 1) + 1, 1) * n, t = i - floor(i);
    const RingPoint &q = ring[int(floor(i)) % n], &e = ring[(int(floor(i)) + 1) % n];
    const Vec3 o = q.n.clone().lerp(e.n, t).normalize();
    const double high = (0.32 + 0.2 * cos(f * TAU)) * a.r;
    return Vec3(q.p.clone().lerp(e.p, t).addScaledVector(z, v * high).addScaledVector(o, 0.004 + off + a.r * (0.05 + 0.26 * v * v)));
  };
  List<Vec3> rim;
  for (int turn : {1, -1}) {
    constexpr int rows = 6, cols = 34;
    const double off = turn > 0 ? 0.0045 : 0;
    Sink& m = k.sink(turn > 0 ? "cloth" : "lining");
    const int base = m.count();
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
      const double f = 0.5 + gap + (double(j) / cols) * (1 - 2 * gap);
      const Vec3 p = at(f, double(i) / rows, off), from = p.clone().sub(root), o = from.clone().addScaledVector(z, -from.dot(z)).normalize().multiplyScalar(turn);
      m.vertex(p, o.clone().addScaledVector(z, -0.4 * turn).normalize(), j / 8.0, i / 8.0, S(at(f, 0, 0)));
      if (turn > 0 && i == rows) rim.push_back(at(f, 1, 0.002));
    }
    const auto P3 = [&](int v) { return Vec3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); };
    for (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) {
      const int q = base + i * (cols + 1) + j, e[] = {q, q + 1, q + cols + 2, q + cols + 1};
      const Vec3 nn = P3(e[1]).sub(P3(e[0])).cross(P3(e[3]).sub(P3(e[0]))), o(m.nor[q * 3], m.nor[q * 3 + 1], m.nor[q * 3 + 2]);
      if (nn.dot(o) > 0) m.idx.insert(m.idx.end(), {e[0], e[1], e[2], e[0], e[2], e[3]});
      else m.idx.insert(m.idx.end(), {e[0], e[2], e[1], e[0], e[3], e[2]});
    }
  }
  Pts trim{at(0.5 + gap, 0.02, 0.002), at(0.5 + gap, 0.5, 0.002)};
  for (size_t i = 0; i < rim.size(); i += 2) trim.push_back(rim[i]);
  trim.push_back(at(0.5 - gap, 0.5, 0.002));
  trim.push_back(at(0.5 - gap, 0.02, 0.002));
  k.cord("trim", trim, 0.0042, S, {.cols = 6});
  // the moon in front
  const RingPoint& fr = ring[front];
  const Vec3 c = fr.p.clone().addScaledVector(fr.n, 0.016);
  const double R = 0.024 * w;
  const Mat4 mm = upright(c, fr.n, R);
  const auto sickle = [&](int i) { const double q = 0.55 + (i / 8.0) * (TAU - 1.7); return Vec3(Vec3(sin(q + 0.5) * 0.8, 0, cos(q + 0.5) * 0.8).applyMatrix4(mm)); };
  k.spike("moon", {sickle(4), sickle(5), sickle(6), sickle(7), sickle(8)}, R * 0.3, S(c), {.tip = 0.12, .cols = 8, .steps = 10});
  k.spike("moon", {sickle(4), sickle(3), sickle(2), sickle(1), sickle(0)}, R * 0.3, S(c), {.tip = 0.12, .cols = 8, .steps = 10});
  star(k, "star", c.clone().addScaledVector(fr.n, 0.002), fr.n, R * 0.42, 0.3);
  // the stars, big and small, on the breast and between the wings
  const TrunkFrame T = trunk(k);
  constexpr Five stars[] = {{0.062, -0.1, 0.15, 0.0145, 0.2}, {-0.05, -0.12, 0.13, 0.0165, 0.5}, {0.022, -0.13, 0.115, 0.0095, 0}, {-0.085, -0.07, 0.175, 0.01, 0.9}, {0.096, -0.06, 0.12, 0.0105, 0.4}, {0.03, 0.12, 0.14, 0.0165, 0.7}, {-0.035, 0.12, 0.17, 0.011, 0.1}, {-0.02, 0.12, 0.1, 0.0125, 0.3}};
  for (const auto& [x, y, d, r, spin] : stars) {
    const Onto q = k.flesh.onto(T(x * w, y, d * (young ? 0.8 : 1) + (young ? 0.01 : 0)), true);
    const Vec3 p = q.p.clone().addScaledVector(q.n, 0.0112);
    if (where(p, "trunk") > r * 0.8) star(k, "star", p, q.n, r * w, spin);
  }
}

List<WearDef> wardrobe() {
  return {
    {.id = "owl-cap", .label = "Scholar's cap", .about = "A black board with a button and a golden tassel. It has read all the books in the barn.", .slot = "head",
     .channels = {{"cap", {"cloth", "#2b2f45"}}, {"board", {"cloth", "#33384f"}}, {"band", {"cloth", "#7a2230"}}, {"gold", {"hair", "#e0b04a"}}, {"cord", {"braid", "#d29c36"}}}, .build = cap},
    {.id = "owl-nightcap", .label = "Nightcap", .about = "Striped, with a bobble, for sleeping by day.", .slot = "head",
     .channels = {{"cap", {"knit", "#4a6a94"}}, {"stripe", {"knit", "#e9e4d2"}}, {"brim", {"knit", "#f0e2c4"}}, {"bobble", {"knit", "#f0e2c4"}}}, .build = nightcap},
    {.id = "owl-glasses", .label = "Reading glasses", .about = "Round, in brass, on a little chain, so that they are not lost in the straw.", .slot = "face",
     .channels = {{"frame", {"metal", "#d0a445"}}, {"glass", {.kind = "glass", .color = "#e8f6f8", .opacity = 0.1, .ink = false}}, {"chain", {"metal", "#b98f3c"}}}, .build = glasses},
    {.id = "owl-letter", .label = "A letter", .about = "Sealed with red wax, held in the beak, and addressed to somebody in particular.", .slot = "face",
     .channels = {{"paper", {"cloth", "#f3e8cd"}}, {"fold", {"cloth", "#cdb98f"}}, {"ink", {.kind = "cloth", .color = "#4a4038", .ink = false}}, {"wax", {"plastic", "#b3231f"}}, {"ribbon", {"cloth", "#b3231f"}}}, .for_ = {"owl", "crow"}, .build = letter},
    {.id = "owl-lantern", .label = "Lantern", .about = "An iron lantern on a leather collar. The owl does not need it. It is for those who come behind.", .slot = "neck",
     .channels = {{"iron", {"metal", "#4c4f55"}}, {"brass", {"metal", "#cf9f45"}}, {"strap", {"leather", "#5a3624"}}, {"glass", {"glass", "#ffd98a", 0.38}}, {"flame", {"glow", "#ffb63a"}}, {"wax", {"plastic", "#f3e6c4"}}}, .for_ = {"owl", "crow"}, .build = lantern},
    {.id = "owl-mantle", .label = "Stargazer's mantle", .about = "Midnight blue, a moon for a clasp, and the stars sewn on where they were that night.", .slot = "body",
     .channels = {{"cloth", {"cloth", "#2c3a6e"}}, {"lining", {"cloth", "#8c3b4a"}}, {"trim", {"braid", "#d8b04c"}}, {"star", {"metal", "#f0cf62"}}, {"moon", {"metal", "#eef0e2"}}}, .build = mantle},
  };
}

// ---- the animal ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const BirdJoints j = jointsOf(t);
  Skel s = bird(j, BUILDS().at(t.options["build"]).ways, 1);
  const double h = headOf(t);
  s.bone("Throat", "Chest", {0, lerp(j.neck[0][0], j.neck[1][0], 0.55), j.neck[0][1] + 0.05});
  s.bone("Pendant", "Chest", {0, j.neck[0][0] - 0.05, j.neck[0][1] + 0.1});
  if (t.options["tufts"] != "none" && !chick(t)) s.pair("Tuft", "Head", {0.062 * h, j.head[0] + 0.15 * h, j.head[1] + 0.05 * h}), dangle(s, {{"Tuft", 0.35}});
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double w = k.b("bulk"), hs = headOf(t), br = k.b("brow");
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  const List<V3> n = mapped(k.skel.roles.neck, [&](const Str& b) { return k.j(b); });
  const V3 tl = k.j("Tail1");
  const auto G = [&](double x, double u, double d) { return Radius(x * w, u * (0.4 + 0.6 * w), d * (0.4 + 0.6 * w)); };
  f.cell = 0.0135;
  if (chick(t)) f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = {{T(0, 0.0, 0.14), G(0.128, 0.115, 0.12)}, {T(0, -0.012, 0.03), G(0.168, 0.148, 0.15)}, {T(0, -0.012, -0.08), G(0.158, 0.132, 0.145)}, {{0, tl[1] + 0.01, tl[2] + 0.02}, 0.055}}, .k = 0.06});
  else f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = {{T(0, 0.004, 0.17), G(0.128, 0.105, 0.115)}, {T(0, -0.012, 0.08), G(0.166, 0.135, 0.15)}, {T(0, -0.022, -0.04), G(0.172, 0.135, 0.155)}, {T(0, -0.012, -0.14), G(0.13, 0.095, 0.12)}, {{0, tl[1] + 0.005, tl[2] + 0.015}, {0.05, 0.044}}}, .k = 0.055});
  f.ball({.part = "trunk", .bone = "Body", .at = T(0, -0.07, 0.0), .r = {0.13 * w, 0.09, 0.15}, .k = 0.06});
  // hardly a neck: the head stands on the shoulders
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", k.skel.roles.neck, "Head"), .keys = {{{0, n[0][1] - 0.02, n[0][2]}, 0.12 * (0.5 + 0.5 * w)}, {{0, n[1][1], n[1][2] - 0.032}, 0.108 * lerp(1, hs, 0.5)}, {h(0, 0.0, -0.012), 0.1 * hs}}, .k = 0.05});
  const V3 throat = k.j("Throat");
  f.ball({.part = "neck", .bone = "Throat", .at = {0, throat[1] - 0.01, throat[2] + 0.012}, .r = {0.085, 0.06, 0.05}, .k = 0.05});
  // a wide low skull with its face cut off flat
  const double low = k.opt("face") == "flat" ? 0.9 : 1;
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.066, -0.004), .r = {0.137 * hs, 0.119 * hs * low, 0.115 * hs}, .k = 0.04 * hs});
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.06, 0.045), .r = {0.118 * hs, 0.1 * hs * low, 0.066 * hs}, .k = 0.03 * hs});
  // the ridge between the two halves of the disc, and the brows
  f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0, 0.03, 0.1), 0.02 * hs}, {h(0, 0.075, 0.104), 0.015 * hs}, {h(0, 0.13, 0.072), 0.014 * hs}}, .k = 0.02 * hs});
  if (br > 0.05) f.both([&] {
    const auto r = [&](double r) { return max(0.003, r * hs * br); };
    f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0.02, 0.092, 0.112), r(0.0085)}, {h(0.058, 0.124 * lerp(1, low, 0.5), 0.1), r(0.0125)}, {h(0.1, 0.13 * low, 0.06), r(0.008)}}, .k = 0.014 * hs});
  });
  // the dish: sunk about the eyes, its rim raised
  f.relief([&t, hs](double x, double y, double z) {
    const OnFace o = onFace(t, x, y, z);
    return o.q > 1.5 || o.z < 0.02 ? 0.0 : hs * (0.0085 * exp(-pow((o.q - 1) / 0.09, 2)) - 0.012 * smoothstep(0.98, 0.6, o.q) * smoothstep(0.012, 0.04, abs(o.x)));
  }, 0.012 * hs);
  legs(k, {.thigh = {0.086 * (0.5 + 0.5 * w), 0.092}, .drum = V2{0.05, 0.054}, .shank = k.opt("feet") == "bare" ? 0.0155 : 0.021, .toe = 0.0165 * (0.5 + 0.5 * k.b("talons"))});
  f.finer('y', h(0, -0.04, 0)[1], h(0, 0.17, 0)[1], 1.35);
}

void paint(Spot& p, const Cs& c, const Traits& t) {
  if (const Barb* b = barb(p)) return plume(p, *b, c, t);
  const auto coat = [&]() -> const RGB& { return c[p.part == "thigh" ? "legging" : lying(t, p.y, p.z)[0] < 0.0 ? "breast" : "coat"]; };
  if (p.part == "shank" || p.part == "toe") {
    if (p.on.empty() && t.options["feet"] == "bare") return scales(p, c["legs"], c["scale"], 0.018);
    p.set(c["legging"]).tone(p.on.empty() ? 0.9 : 1);
  } else if (p.on == "lid") p.set(c["disc"]).mix(c["mask"], 0.45);
  else if (p.on == "lock") p.set(p.part == "head" ? c["head"] : coat());
  else if (p.part == "head") head(p, c, t);
  else p.set(coat()).tone(0.88);
}

/** The stiff little feathers that stand round the disc, and the bristles about the beak. */
void rays(Kit& k, const Kit::Local& h, double hs) {
  const Traits& t = k.traits;
  const Skin H = k.on("Head");
  const int n = chick(t) ? 44 : 60;
  const double wide = 0.0088 * hs * (0.6 + 0.4 * t.body["disc"]), high = h(0, 0.1, 0)[1];
  const bool brows = t.options["brow"] == "brows";
  const auto on = [&](double a, double q) { const double r = rimAt(t, abs(a)) * q; return k.flesh.onto(h(sin(a) * r, MID + cos(a) * r, 0.115 - 0.45 * max(0.0, r - 0.05))); };
  for (int row = 0; row < 2; row++) for (int i = 0; i < n; i++) {
    const double a = ((i + row * 0.5) / n) * 2 * PI - PI, l = 1 + 0.12 * sin(i * 5.1);
    const Onto A = on(a, row ? 0.86 : 0.93);
    const Onto B = on(a, row ? 1.0 : 1.09);
    if (brows && abs(A.p.x) > 0.026 * hs && abs(A.p.x) < 0.09 * hs && A.p.y > high) continue;
    const Vec3 mid = A.p.clone().lerp(B.p, 0.55).addScaledVector(A.n, 0.007 * hs), end = A.p.clone().lerp(B.p, l).addScaledVector(B.n, (row ? 0.007 : 0.004) * hs);
    feather(k, "rim", {.line = {A.p.clone().addScaledVector(A.n, 0.0005), mid, end}, .out = A.n.clone().lerp(B.n, 0.5).add(Vec3(0, 0, 0.5)), .wide = wide, .tip = 0.15, .cup = 0.25, .fine = 0, .skin = H, .i = double(i) / n, .flat = 0.4});
  }
  if (t.options["face"] == "heart" || chick(t)) return;
  const V3 b = h(0, 0.03, 0.112);
  k.sides([&](int s) {
    for (int i = 0; i < 4; i++) {
      const double f = i / 3.0, l = lerp(0.032, 0.046, f) * hs;
      const Onto p = k.flesh.onto({s * lerp(0.008, 0.02, f) * hs, b[1] + lerp(0.026, -0.012, f) * hs, b[2]});
      const Vec3 d = Vec3(s * lerp(0.35, 0.75, f), lerp(0.3, -1, f), 0.45).normalize(), m = p.p.clone().addScaledVector(d, l * 0.5).addScaledVector(p.n, 0.006 * hs);
      const Onto o = k.flesh.onto(p.p.clone().addScaledVector(d, l));
      feather(k, "whisker", {.line = {p.p, m, o.p.clone().addScaledVector(o.n, 0.004 * hs)}, .out = p.n, .wide = 0.0105 * hs, .tip = 0.6, .cup = 0.3, .fine = 4, .skin = H, .i = f, .flat = 0.4});
    }
  });
}
/** The horns: feathers that stand up over the outer ends of the brows. */
void horns(Kit& k, const Kit::Local& h, double hs) {
  const Str kind = k.opt("tufts");
  if (kind == "none") return;
  const double g = k.b("tufts") * (kind == "stubs" ? 0.5 : 1);
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Tuft");
    for (int i = 0; i < 9; i++) {
      const double f = i / 8.0, l = lerp(0.115, 0.075, abs(f - 0.3) * 1.4) * hs * g;
      const Onto o = k.flesh.onto(h(s * lerp(0.044, 0.088, f), 0.165, lerp(0.075, 0.02, f)));
      const Vec3 d = Vec3(s * lerp(0.34, 0.75, f), 1, lerp(-0.05, -0.5, f)).normalize(), p = o.p.clone().addScaledVector(o.n, -0.006 * hs);
      feather(k, "tuft", {.line = {p, p.clone().addScaledVector(d, l * 0.55), p.clone().addScaledVector(d, l).add(Vec3(s * 0.004, 0, -0.012 * hs))}, .out = {s * 0.25, 0.2, 1}, .wide = 0.0165 * hs, .tip = 0.55, .cup = 0.35, .fine = 1, .skin = skin, .i = f});
    }
  });
}
/** Feathers down to the claws. */
void slippers(Kit& k, double fl) {
  tufts(k, "fluff", [](const ShagAt& q) { return q.part == "shank" && q.y > 0.03 ? 1.0 : 0.0; }, {.gap = 0.02, .len = 0.05 * fl, .wide = 0.0155, .tip = 0.2, .rise = 0.25, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.3, -1, 0.1); }});
  const V3 left = k.j("LeftToe"), right = k.j("RightToe");
  k.shag([](const ShagAt& q) { return q.part == "toe" && q.n.y > -0.1 ? 1.0 : 0.0; }, {.len = 0.03 * fl, .wide = 0.0085, .thick = 0.55, .droop = 0.2, .gap = 0.0145, .rise = 0.25, .way = [=](const Vec3& p, const Vec3& n) { const V3& b = p.x > 0 ? left : right; return Vec3(p.x - b[0], -0.012, p.z - b[2] + n.z * 0.004); }});
}
/** What an owlet has: down all over, and the first feathers of its wings. */
void owlet(Kit& k, double fl, double wl) {
  const Traits& t = k.traits;
  // (under the chin the down lies close: standing off it would be a second beak)
  const double chin = k.local("Head", headOf(t))(0, -0.052, 0)[1];
  const auto throat = [&](const ShagAt& q) { return q.part != "thigh" && q.part != "head" && q.n.z > 0.1 && q.y > chin - 0.055; };
  const ShagOptions down{.len = 0.066 * fl, .wide = 0.0205, .thick = 0.6, .droop = 0.3, .gap = 0.0315, .rise = 0.38, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.8, -0.6); }, .vary = 0.6};
  k.shag([&](const ShagAt& q) { return throat(q) ? 0.0 : q.part == "trunk" || q.part == "neck" ? 1.0 : q.part == "thigh" ? 0.8 : 0.0; }, down);
  ShagOptions close = down;
  close.len = 0.05 * fl, close.rise = 0.06, close.droop = 0.05, close.vary = 0.2;
  close.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -1, -0.3); };
  k.shag([&](const ShagAt& q) { return throat(q) && q.y < chin ? 1.0 : 0.0; }, close);
  ShagOptions round = down;
  round.len = 0.046 * fl, round.wide = 0.0175, round.gap = 0.0265;
  round.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.5, 0.05 + 0.4 * n.y, -0.8); };
  k.shag([&](const ShagAt& q) { return q.part == "head" && onFace(t, q.x, q.y, q.z).q > 1.04 ? 1.0 : 0.0; }, round);
  slippers(k, fl * 0.8);
  wing(k, {.primaries = 7, .secondaries = 7, .tertials = 2, .long_ = {0.1 * wl, 0.13 * wl, 0.14 * wl, 0.13 * wl, 0.09 * wl}, .wide = 0.028, .coverts = 2, .thick = 0.026, .off = 0.022});
  tailFan(k, {.n = 6, .len = 0.07 * k.b("tail"), .wide = 0.024, .open = 16, .coverts = 0});
  claws(k, 0.03 * k.b("talons"), 0.0075, 0.8);
  places(k, {0.034, 0.034});
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t), fl = k.b("fluff"), wl = k.b("wings"), tl = k.b("tail"), bk = k.b("beak"), brow = k.b("brow");
  const auto h = k.local("Head", hs);
  const TrunkFrame T = trunk(k);
  const bool young = chick(t), heart = k.opt("face") == "heart";
  const V3 tip = birdOf(k.skel).beak;
  k.eye({.at = k.j("LeftEye"), .r = 0.0395 * hs * k.b("eyes"), .dir = {0.26, 0.02, 1}, .iris = 0.94, .pupil = heart || young ? 0.7 : 0.52, .lid = young ? 8.0 : clamp(12 + 9 * brow, 0, 26), .slant = young ? 4.0 : heart ? 4.0 : -14 * brow, .rim = 0.3, .glint = 0.3});
  const V3 at = h(0, 0.032, 0.112);
  const double bl = max(0.02, tip[2] - at[2]) * lerp(1, bk, 0.6);
  hooked(k, {.at = at, .len = bl, .wide = 0.0195 * hs * lerp(1, bk, 0.5), .high = 0.021 * hs, .low = 0.012 * hs, .hook = ((at[1] - tip[1]) * bk) / bl, .arch = 1.1, .cere = 0.26, .tip = 0.6});
  rays(k, h, hs);
  if (young) return owlet(k, fl, wl);
  // big soft feathers in rows, and small ones over the head behind the disc
  const double chin = h(0, -0.052, 0)[1], neck = k.j("Neck1")[1];
  plumage(k, {
    .line = {T(0, 0, 0.25), T(0, -0.01, 0.17), T(0, -0.015, 0.05), T(0, -0.01, -0.08), T(0, 0, -0.16), k.j("Tail1")}, .gap = 0.05, .len = 0.1 * lerp(1, fl, 0.5), .wide = 0.04, .tip = 0.04, .rise = 0.2 * fl,
    .where = [&](const PlumageAt& q) { return q.part == "head" || (q.p.y > chin && q.n.z > 0) ? 0.0 : q.p.y > neck ? 0.72 : lerp(0.85, 1.05, q.s); },
    .fine = t.pattern == "streaked" ? 1 : 4,
  });
  tufts(k, "body", [&](const ShagAt& q) { return q.part == "neck" && (q.y < chin || q.n.z < 0) ? 0.8 : 0.0; }, {.gap = 0.034, .len = 0.075, .wide = 0.026, .tip = 0.05, .rise = 0.22, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.2, -1, -0.25 * (1 - q.z)); }, .fine = 4});
  tufts(k, "head", [&](const ShagAt& q) {
    const double out = onFace(t, q.x, q.y, q.z).q;
    return q.part == "head" && out > 1.06 ? clamp(0.55 + 0.6 * (out - 1), 0.6, 1.05) : 0.0;
  }, {.gap = 0.0255 * hs, .len = 0.062 * hs, .wide = 0.0185 * hs, .tip = 0.1, .rise = 0.12 * lerp(1, fl, 0.5), .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.3, -0.5 - 0.5 * max(0.0, -q.y), -1); }});
  horns(k, h, hs);
  tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" ? 1.0 : 0.0; }, {.gap = 0.034, .len = 0.095 * lerp(1, fl, 0.7), .wide = 0.03, .tip = 0.05, .rise = 0.2, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.2, -1, -0.2); }});
  if (k.opt("feet") == "feathered") slippers(k, fl);
  wing(k, {.primaries = 10, .secondaries = 11, .long_ = {0.32 * wl, 0.37 * wl, 0.38 * wl, 0.39 * wl, 0.31 * wl}, .wide = 0.041, .tip = 0.02, .coverts = 3, .thick = 0.024, .camber = 0.09, .off = 0.014});
  underwing(k, 1.7);
  tailFan(k, {.n = 10, .len = [&](double m) { return 0.24 * tl * (1 - 0.1 * m * m); }, .wide = 0.036, .open = 14, .tent = 12, .tip = 0.02, .coverts = 2, .fine = 2});
  claws(k, 0.044 * k.b("talons"), 0.0095, 0.9);
  places(k);
}

Rec<BreedDef> breeds() {
  return {
    {"tawny", {.label = "Tawny owl", .about = "Round, brown and wide awake at midnight. It is the one that says hoo.", .options = {{"brow", "brows"}, {"crown", "streaks"}}, .pattern = "streaked"}},
    {"barn", {.label = "Barn owl", .about = "A white heart for a face, on long legs, in a coat of gold and pearls. It does not hoot: it screams.", .size = 0.9, .body = {{"legs", 1.36}, {"bulk", 0.8}, {"tail", 0.8}, {"eyes", 0.76}, {"brow", 0}, {"head", 1.06}, {"stance", 4}, {"wings", 1.12}, {"fluff", 0.75}, {"disc", 1.05}, {"beak", 1.05}}, .options = {{"face", "heart"}}, .pattern = "spotted",
      .colors = {{"coat", "#d49b4e"}, {"breast", "#fbf5e8"}, {"legging", "#fbf5e8"}, {"head", "#cf9548"}, {"disc", "#fdf9f0"}, {"rim", "#a9692c"}, {"brow", "#ffffff"}, {"mask", "#c79a70"}, {"wing", "#d9a258"}, {"lining", "#fcf7ec"}, {"tail", "#deaf6c"}, {"bar", "#8f6a44"}, {"dark", "#6f533c"}, {"light", "#fbf1de"}, {"eyes", "#1b1310"}, {"cere", "#e8d3c0"}, {"beak", "#eadbc6"}, {"beakTip", "#cdb79a"}, {"legs", "#d9bfa4"}, {"scale", "#a78a70"}}}},
    {"horned", {.label = "Great horned owl", .about = "The tiger of the woods: horns that are no horns, ears that are not where they seem, and a frown for everybody.", .size = 1.35, .body = {{"bulk", 1.12}, {"brow", 1.7}, {"talons", 1.25}, {"head", 1.04}, {"eyes", 1.04}, {"tufts", 1.15}}, .options = {{"tufts", "horns"}, {"crown", "streaks"}, {"brow", "brows"}}, .pattern = "barred",
      .colors = {{"coat", "#7a6049"}, {"breast", "#e3cda8"}, {"legging", "#dcc29a"}, {"head", "#6d5440"}, {"disc", "#c6854a"}, {"rim", "#241b17"}, {"brow", "#f1e8d6"}, {"mask", "#7a4a2a"}, {"wing", "#69523f"}, {"lining", "#e0cba6"}, {"tail", "#7f6650"}, {"bar", "#3a2c22"}, {"dark", "#3a2b21"}, {"light", "#d9c4a0"}, {"tuft", "#2b201a"}, {"eyes", "#f2b71f"}, {"cere", "#6d6860"}, {"beak", "#4c4a4a"}, {"beakTip", "#252427"}}}},
    {"snowy", {.label = "Snowy owl", .about = "White as the north, with slippers of feathers and the smile of one who has already eaten.", .size = 1.4, .body = {{"head", 0.92}, {"bulk", 1.18}, {"eyes", 0.86}, {"brow", 0.6}, {"disc", 0.94}, {"fluff", 1.35}, {"beak", 0.9}, {"tail", 1.05}, {"stance", -6}}, .options = {{"face", "flat"}}, .pattern = "flecked",
      .colors = {{"coat", "#f4f3ee"}, {"breast", "#fbfaf6"}, {"legging", "#fdfcf9"}, {"head", "#f9f8f4"}, {"disc", "#fdfcf9"}, {"rim", "#e4e2da"}, {"brow", "#ffffff"}, {"mask", "#b9b4aa"}, {"throat", "#ffffff"}, {"wing", "#efeee8"}, {"lining", "#ffffff"}, {"tail", "#f3f2ec"}, {"bar", "#6a665f"}, {"dark", "#5f5a53"}, {"light", "#ffffff"}, {"eyes", "#f3cb35"}, {"cere", "#55524f"}, {"beak", "#3a3836"}, {"beakTip", "#1f1e1e"}, {"legs", "#e9e5da"}}}},
    {"grey", {.label = "Great grey owl", .about = "More feathers than owl: rings about two small yellow eyes, and a white bow tie under the beak.", .size = 1.5, .body = {{"head", 1.27}, {"disc", 1.13}, {"eyes", 0.66}, {"brow", 0.3}, {"tail", 1.5}, {"bulk", 1.06}, {"fluff", 1.3}, {"beak", 0.9}, {"talons", 0.85}, {"wings", 1.12}}, .options = {{"rings", "rings"}, {"brow", "moustache"}}, .pattern = "streaked",
      .colors = {{"coat", "#6d6a66"}, {"breast", "#b3aea6"}, {"legging", "#a7a29a"}, {"head", "#66635f"}, {"disc", "#c3beb5"}, {"rim", "#3a3735"}, {"brow", "#f7f4ec"}, {"mask", "#4c4845"}, {"wing", "#5d5a57"}, {"lining", "#bdb8b0"}, {"tail", "#65625e"}, {"bar", "#393634"}, {"dark", "#403d3b"}, {"light", "#cfcac1"}, {"eyes", "#f0d53f"}, {"cere", "#cdb45a"}, {"beak", "#dcc364"}, {"beakTip", "#b79c42"}}}},
    {"little", {.label = "Little owl", .about = "As big as a fist, flat on top, and cross about it.", .size = 0.62, .body = {{"legs", 1.3}, {"head", 1.08}, {"bulk", 1.04}, {"tail", 0.66}, {"brow", 1.8}, {"eyes", 1.12}, {"disc", 0.95}, {"talons", 0.86}, {"wings", 0.9}, {"fluff", 0.8}}, .options = {{"face", "flat"}, {"brow", "brows"}, {"crown", "spots"}}, .pattern = "scaled",
      .colors = {{"coat", "#7d6248"}, {"breast", "#f1e7d0"}, {"legging", "#f1e8d6"}, {"head", "#735942"}, {"disc", "#cfbc9c"}, {"rim", "#574232"}, {"brow", "#fbf6e9"}, {"mask", "#8c7256"}, {"wing", "#6f563f"}, {"lining", "#efe3ca"}, {"tail", "#765c44"}, {"bar", "#e2d0ac"}, {"dark", "#6b523c"}, {"light", "#f6ecd4"}, {"eyes", "#f4d02c"}, {"cere", "#a9b06a"}, {"beak", "#d6cf7c"}, {"beakTip", "#b2a950"}, {"legs", "#d8cda0"}}, .manner = {.tempo = 1.2}}},
    {"burrowing", {.label = "Burrowing owl", .about = "It lives in a hole in the ground and stands before the door on stilts all day, to see who comes.", .size = 0.66, .body = {{"legs", 2.25}, {"head", 0.96}, {"bulk", 0.82}, {"tail", 0.6}, {"brow", 1.3}, {"eyes", 1.06}, {"disc", 0.92}, {"talons", 0.8}, {"stance", 6}, {"fluff", 0.62}, {"wings", 0.95}}, .options = {{"face", "flat"}, {"brow", "brows"}, {"crown", "spots"}, {"feet", "bare"}}, .pattern = "spotted",
      .colors = {{"coat", "#96703f"}, {"breast", "#f3e5c8"}, {"legging", "#f5ebd6"}, {"head", "#8a6538"}, {"disc", "#c59f6b"}, {"rim", "#5d4125"}, {"brow", "#fcf8ec"}, {"mask", "#7d5a34"}, {"wing", "#835f37"}, {"lining", "#f0e0c0"}, {"tail", "#8a673e"}, {"bar", "#e9d3a4"}, {"dark", "#8a6437"}, {"light", "#fbf1da"}, {"eyes", "#f6d231"}, {"cere", "#a5a06a"}, {"beak", "#cfc98e"}, {"beakTip", "#a39d63"}, {"legs", "#b8a98c"}, {"scale", "#84775f"}}, .manner = {.tempo = 1.2}}},
    {"owlet", {.label = "Owlet", .about = "Three weeks old, all down and astonishment.", .size = 0.72, .body = {{"eyes", 1.14}, {"head", 1.1}, {"beak", 0.85}, {"talons", 0.86}, {"brow", 0}, {"disc", 0.92}}, .options = {{"build", "chick"}, {"bars", "none"}}, .pattern = "plain",
      .colors = {{"coat", "#b3a592"}, {"breast", "#cabdaa"}, {"legging", "#d3c8b7"}, {"head", "#bfb2a0"}, {"disc", "#8d7a68"}, {"rim", "#5d4c40"}, {"mask", "#4f4037"}, {"wing", "#8f7d6b"}, {"lining", "#e6dfd2"}, {"tail", "#a19281"}, {"dark", "#a99d8d"}, {"light", "#f3eee4"}, {"eyes", "#2b1b14"}, {"cere", "#b9ab98"}, {"beak", "#cfc2a8"}, {"beakTip", "#a7987c"}, {"legs", "#dcd3c2"}}}},
  };
}

SpeciesDef species() {
  Rec<ChannelLook> channels = BIRD_CHANNELS();
  channels["cere"] = {"skin", "cere"};
  return {
    .id = "owl",
    .label = "Owl",
    .about = "A face like a dish, a head that goes nearly all the way round, and not a sound.",
    .group = "forest",
    .plan = "bird",
    .scale = 0.42,
    .sliders = {
      {"legs", {"Legs", 0.7, 2.4}},
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"head", {"Head", 0.75, 1.4}},
      {"disc", {"Facial disc", 0.75, 1.15}},
      {"eyes", {"Eyes", 0.65, 1.3}},
      {"brow", {"Brow", 0, 1.8}},
      {"tufts", {"Ear tufts", 0.4, 1.8}},
      {"beak", {"Beak", 0.6, 1.6}},
      {"stance", {"Stance", -22, 16, 0}},
      {"wings", {"Wings", 0.7, 1.35}},
      {"tail", {"Tail", 0.5, 1.7}},
      {"talons", {"Talons", 0.6, 1.5}},
      {"fluff", {"Fluff", 0.5, 1.6}},
    },
    .options = {
      {"build", {"Age", {"owl", "chick"}}},
      {"face", {"Face", {"round", "heart", "flat"}}},
      {"tufts", {"Ear tufts", {"none", "horns", "stubs"}}},
      {"rings", {"Rings in the disc", {"none", "rings"}}},
      {"brow", {"White in the face", {"none", "brows", "moustache"}}},
      {"crown", {"Crown", {"plain", "spots", "streaks"}}},
      {"bars", {"Bars", {"bars", "none"}}},
      {"feet", {"Legs", {"feathered", "bare"}}},
    },
    .patterns = {"plain", "streaked", "barred", "spotted", "scaled", "flecked"},
    .shapedBy = {"pattern"},
    .colors = {
      {"coat", "#8a6242"}, {"breast", "#dcc09a"}, {"legging", "#d2b58e"}, {"head", "#80583a"}, {"disc", "#c9a27a"}, {"rim", "#4a3022"}, {"brow", "#f0e4cc"}, {"mask", "#6e4a34"}, {"throat", "#f3ead6"}, {"tuft", "#3d2a1f"}, {"wing", "#74503a"}, {"lining", "#e2caa6"}, {"tail", "#7d5840"}, {"bar", "#45301f"}, {"dark", "#4b3222"}, {"light", "#f0dfc0"},
      {"eyes", "#2a1a12"}, {"cere", "#a89a78"}, {"beak", "#d7c79a"}, {"beakTip", "#a89668"}, {"mouth", "#c67a78"}, {"legs", "#c9b48c"}, {"scale", "#8f7a58"}, {"claws", "#2b2422"},
    },
    .breeds = breeds(),
    .skeleton = skeleton,
    .lidShut = 96,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.03 ? 2.6 : y < 0.12 ? 1.3 : 1.0; },
    .manner = {.tail = 0},
    .gaits = {{"walk", {.time = 1.2, .stride = 1.0, .down = 0.62, .lift = 0.28, .curl = 40, .tip = 20}}, {"trot", {.time = 0.66, .stride = 1.8, .lift = 0.34}}, {"bound", {.time = 0.73, .stride = 1.7, .lift = 0.34}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

OwnClips plumb(OwnClips clips) {
  for (auto& [name, c] : clips) {
    if (!c || name == "Stand") continue;
    c->fn = [was = c->fn](APose& p, double t, double u, const ClipContext& a) {
      was(p, t, u, a);
      const Quat q = chestOf(p, a.L).q;
      const Vec3 f = Vec3(0, 0, 1).applyQuaternion(q);
      const Euler e = Euler(0, 0, 0, Euler::YXZ).setFromQuaternion(q.clone().invert().multiply(Quat().setFromAxisAngle({0, 1, 0}, abs(f.y) > 0.98 ? 0 : atan2(f.x, f.z))));
      p.turn("Pendant", clamp(e.x * 57.3, -80, 5), 0, clamp(e.z * 57.3, -40, 40));
    };
  }
  return clips;
}

}  // namespace fx::animals::owl

namespace fx {
void bring_animals_species_owl() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::owl::species());
}
}  // namespace fx
