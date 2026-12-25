#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/crawler.h"
#include "../crawlers.h"
#include "../kit.h"
#include "../paint.h"

namespace fx::animals {

namespace {

using namespace crawlers;
using namespace crawler_clips;

constexpr double DEG = PI / 180;
/** What it has in front: thin nippers; one that is as big as half of it; clubs, folded under the chin; long ones held out; broad ones like leaves. */
enum class Arms { small, snapper, clubs, long_, leaf };
/** Six rings of a tail, each with its pair of paddles (the last has the fan). */
constexpr int RINGS = 6;
constexpr double BEND[RINGS] = {20, 10, -9, -31, -50, -52};
/** The measures that bones, flesh, paint and parts have in common, before the legs lift it. */
struct Shape {
  Arms arms;
  /** The left claw and the right one. */
  V2 sizes;
  double W, H, y, zf, zb, eye;
  CrawlerJoints q;
  /** How steep the end of its tail lies, degrees. */
  double tilt;
};
const Shape& shapeOf(const Traits& t) {
  return t.kept.get<Shape>([&] {
    const auto& b = t.body;
    const Str& has = t.options["arms"];
    const Arms arms = has == "snapper" ? Arms::snapper : has == "clubs" ? Arms::clubs : has == "long" ? Arms::long_ : has == "leaf" ? Arms::leaf : Arms::small;
    const double c = b["claws"], hd = b["head"], th = b["thick"];
    const double z = arms == Arms::small ? 0.52 * c : arms == Arms::long_ || arms == Arms::leaf ? 0.95 * c : c;
    const V2 sizes = arms != Arms::snapper ? V2{z, z} : t.options["hand"] != "right" ? V2{2.15 * c, 0.6 * c} : V2{0.6 * c, 2.15 * c};
    const double W = 0.07 * th * b["wide"], H = 0.1 * th, y = 0.285, zf = 0.2 * hd, zb = -0.1, eye = 0.044 * b["eyes"] * (1 + 0.12 * t.toon), st = b["stalks"], f = b["feelers"], arch = b["arch"];
    // the line of its tail: up a little behind the back, over, and down to the fan
    List<YZ> line{{y + 0.012, zb + 0.012}};
    for (int i = 0; i < RINGS; i++) {
      const double l = 0.074 * b["long"] * (i == RINGS - 1 ? 1.15 : 1), w = BEND[i] * arch * DEG;
      const YZ p = line[i];
      line.push_back({p[0] + sin(w) * l, p[1] - cos(w) * l});
    }
    // (never with its end in the ground)
    const double low = 0.03 + 0.175 * b["fan"] * (0.32 + sin(DEG * (4 + 0.3 * 52 * arch))) - line[RINGS][0];
    if (low > 0) for (int i = 0; i <= RINGS; i++) line[i][0] += low * pow(double(i) / RINGS, 2);
    const auto leg = [&](double v, double way, double k) { return CrawlLeg{.hip = {W * 0.62, y - H * 0.72, lerp(zb, zf, v)}, .way = way, .knee = {0.085 * k, y + 0.012}, .ankle = {0.178 * k, 0.122}, .foot = 0.206 * k}; };
    const double ex = max(0.02 + W * 0.22 + eye * 0.55, eye * 1.06 + 0.004), ey = y + H * 0.42 + eye * 0.35, ez = zf + 0.012, a = b["reach"];
    // the arm: shoulder, elbow, wrist, the hinge of its finger, its tip
    const V3 s{W * 0.72, y - H * 0.55, zf - 0.08};
    const auto from = [&](double x, double up, double ahead) { return V3{s[0] + x * a, s[1] + up, s[2] + ahead * a}; };
    V3 elbow{}, w{};
    switch (arms) {
      case Arms::small: elbow = from(0.04, 0.03, 0.085), w = from(0.03, -0.012, 0.17); break;
      case Arms::snapper: elbow = from(0.075, 0.03, 0.06), w = from(0.095, 0.012, 0.125); break;
      case Arms::long_: elbow = from(0.09, 0.045, 0.11), w = from(0.115, 0.05, 0.23); break;
      case Arms::leaf: elbow = from(0.05, 0.02, 0.07), w = from(0.045, 0.015, 0.13); break;
      case Arms::clubs: elbow = from(0.045, -0.022, 0.13), w = from(0.035, 0.06, 0.185); break;
    }
    const V2 d = arms == Arms::long_ ? V2{0.13, 0.27} : arms == Arms::leaf ? V2{0.075, 0.17} : V2{0.095, 0.2};
    const V3 hinge = arms == Arms::clubs ? V3{w[0] - 0.004, w[1] - 0.112, w[2] + 0.024} : V3{w[0] - 0.14 * d[0], w[1] + 0.022, w[2] + d[0]};
    const V3 tip = arms == Arms::clubs ? V3{w[0] - 0.006, w[1] - 0.13, w[2] + 0.022} : V3{w[0] - 0.16 * d[1], w[1], w[2] + d[1]};
    const CrawlerJoints q{
      .body = {y, 0}, .head = {y, lerp(zb, zf, 0.52)}, .abdomen = line,
      .eye = {ex + 0.02 * (st - 1), ey + 0.034 * (st - 1), ez + 0.012 * (st - 1)},
      .stalk = {{ex * 0.5, ey - eye * 0.35 - 0.012 * st, zf - 0.03}},
      .jaws = {{0.026, y - H * 0.62, zf - 0.055}, {0.013, y - H * 0.62 - 0.052, zf + 0.026}},
      .palps = {{0.013, y, zf - 0.006}, {0.024, y + 0.012 + 0.022 * f, zf + 0.03 + 0.09 * f}, {0.05 + 0.03 * f, y + 0.015 + 0.13 * f, zf + 0.04 + 0.23 * f}},
      // (out under the eyes first, then up: in front of them they would hide them)
      .feelers = {{0.034, y - H * 0.24, zf - 0.004}, {ex + eye * 0.75 + 0.03 * f, y - H * 0.2 + 0.035 * f, zf + 0.03 + 0.1 * f}, {ex + eye + 0.15 * f, y + 0.24 * f, zf + 0.12 * f}, {ex + eye + 0.27 * f, y + 0.25 * f, zf - 0.33 * f}},
      .arms = CrawlerJoints::Arms{.at = {s, elbow, w, hinge, tip}, .size = sizes},
      .legs = {leg(0.72, 42, 1.04), leg(0.55, 14, 1), leg(0.38, -14, 1.02), leg(0.2, -42, 1.08)},
      .mouth = YZ{y - H * 0.62 - 0.03, zf + 0.02},
    };
    return Shape{arms, sizes, W, H, y, zf, zb, eye, q, BEND[RINGS - 1] * arch};
  });
}
/** A ring of the tail as it lies on the skeleton: where it begins and ends, which way it goes, half as wide and high as it is. */
struct Ring { Vec3 a, c, back, up; double w, h; Str bone; };
List<Ring> ringsOf(const Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const List<YZ>& pts = crawlerOf(k.skel).joints.abdomen;
  const List<Str>& names = k.skel.roles.back;
  const double rear = k.b("rear");
  return filled(RINGS, [&](int i) {
    const Vec3 a(0, pts[i][0], pts[i][1]), c(0, pts[i + 1][0], pts[i + 1][1]), back = c.clone().sub(a).normalize();
    const double v = double(i) / (RINGS - 1);
    return Ring{a, c, back, Vec3(1, 0, 0).cross(back).normalize().multiplyScalar(back.z < 0 ? 1 : -1), s.W * lerp(0.98, 0.5 * rear, v), s.H * lerp(0.94, 0.48 * min(1.1, rear), v) * std::array<double, RINGS>{1, 1.1, 1.13, 1.06, 1, 1}[i], names[i]};
  });
}
/** A blade of the fan, from its root: how far out it is spread, degrees, how long, half as wide. */
struct Blade { double x, way, long_, w; const char* bone; };
List<Blade> bladesOf(const Kit& k) {
  const double f = k.b("fan"), w = sqrt(k.b("rear"));
  return {{0, 0, 0.14 * f, 0.032 * w, "Abdomen6"}, {0.018, 27, 0.175 * f, 0.043 * w, "LeftFan"}, {0.03, 57, 0.175 * f, 0.045 * w, "LeftFan"}};
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** A side and when in a round it has its turn. */
struct Half { char id; double turn; };
constexpr Half HALVES[] = {{'L', 0}, {'R', 0.5}};
Str arm(char side) { return Str(1, side) + "A"; }
Str leg(char side, int n) { return Str(1, side) + std::to_string(n); }
/** The claw it is proud of, and the other one: 'L' or 'R'. */
struct Two { char big, small; };
Two both(const APose& p) { const V2 z = crawlerOf(p.skel).joints.arms->size; return z[1] > z[0] ? Two{'R', 'L'} : Two{'L', 'R'}; }
double humped(const A& a) { return a.body["arch"]; }
bool clubbed(const A& a) { return a.options["arms"] == "clubs"; }
/** Its swimming legs, `at` in strokes: one pair after the other from behind, quicker back than forward. `much` in degrees. */
void row(APose& p, double at, double much, double back = 0) {
  for (int i = 1; i < RINGS; i++) {
    const double v = at + i * 0.13, f = v - floor(v), s = f < 0.38 ? -cos((PI * f) / 0.38) : cos((PI * (f - 0.38)) / 0.62);
    p.turn("Paddle" + std::to_string(i), s * much - 0.12 * much + back);
  }
}
/** The fan of its tail spread, degrees (under 0: shut). */
void spread(APose& p, double open) { p.both("Fan", 0, -open, 0); }
/** Its walking legs folded away under its breast, `k` of the way. */
void tuck(APose& p, double k, double at = 0) {
  for (const Str& l : crawlerOf(p.skel).walk) {
    const int n = l[1] - '0';
    point(p, l, k, {.way = 84.0 - 11 * n, .up = -13 - 3 * n + 4 * wave(at + n * 0.2 + (l[0] == 'L' ? 0 : 0.5)), .far = 0.47});
  }
}
struct Swim { double k = 1, high = 0.9, nose = 3, beat = 36; };
/** In the water: its tail stretched, its legs away, its feelers streaming back. `at` counts the strokes. */
void swim(APose& p, const A& a, double at, const Swim& o = {}) {
  const double k = o.k;
  p.y += o.high * k;
  p.up += o.nose * k;
  tail(p, {.up = -4 * k, .curl = 40 * humped(a) * k});
  tuck(p, k, at);
  feel(p, {.up = -4 * k, .out = -10 * k, .curl = -8 * k, .wave = 4 * k, .at = at});
  lift(p, a.L, "A", k, {.out = -0.12, .up = 0.04, .ahead = 0.06});
  row(p, at, o.beat * k);
}
/** Sat up, its first legs in its lap, `k` of the way: on its own tail folded under it as a chair, or, where that chair would be higher than its legs are long, with the tail laid out behind it. */
void sitUp(APose& p, const A& a, double k) {
  const bool out = a.body["long"] > a.body["legs"] || humped(a) < 0.5;
  if (out) tail(p, {.up = 24 * k, .curl = 46 * humped(a) * k});
  else tail(p, {.up = -10 * k, .curl = -(64 + 30 * (1 - min(1.0, humped(a)))) * k});
  p.up += (out ? 30 : 40) * k;
  squat(p, a, k, true);
  p.shift("H", {.ahead = 0.16 * k});
  for (const char s : {'L', 'R'}) {
    const double d = s == 'L' ? 0 : 7;
    point(p, leg(s, 1), k, {.way = 64 + d, .up = -34 - d, .far = 0.62});
    point(p, leg(s, 2), k, {.way = 40 + d, .up = -46, .far = 0.66});
  }
  lift(p, a.L, "A", k, {.out = -0.22, .up = -0.12, .ahead = -0.12});
}
/** What is there in one clip only is modelled so many times too small. */
constexpr double POP = 30, GUEST = 60, FROTH = 24;
void bubbles(APose& p, double u, double k = 1) {
  for (int i = 0; i < 3; i++) { const double v = mod(u + i / 3.0, 1); show(p, "Bubble" + std::to_string(i + 1), max(0.5, FROTH * k * ramp(v, 0.02, 0.7) * (v < 0.92 ? 1 : 0))); }
}
/** One blow, `t` seconds from when it lands: out in a twentieth of a second, held, and folded away. */
double blow(APose& p, const A& a, char side, double t) {
  const double cock = hold(t, -0.42, -0.14, -0.05, -0.02), out = hold(t, -0.055, 0, 0.13, 0.42);
  const bool clubs = clubbed(a);
  point(p, arm(side), max(cock, out), {.way = lerp(58, 82, out), .up = lerp(20, clubs ? 10 : 4, out), .far = lerp(0.5, 0.97, out)});
  // (the club hangs from its wrist: it swings forward from there)
  if (clubs) wrist(p, {.up = -22 * cock + 96 * out, .out = -6 * out}, side);
  else wrist(p, {.out = -8 * out}, side);
  claws(p, clubs ? 4 : 2, side);
  return out;
}

OwnClips clips() {
  return {
    {"Call", clipOf("Click and crackle", "voice", 1.9, false, [](APose& p, double t, double, const A& a) {
      // three clicks and a roll of them, froth at its mouth
      constexpr double at[] = {0.45, 0.72, 1.0, 1.1, 1.2, 1.3};
      const Two two = both(p);
      const double k = hold(t, 0, 0.26, 1.5, 1.85);
      double c[2] = {0, 0}, j = 0;
      for (int i = 0; i < 6; i++) {
        const double x = at[i];
        c[i % 2] = max(c[i % 2], hold(t, x - 0.11, x - 0.03, x - 0.02, x));
        j += hold(t, x - 0.015, x + 0.01, x + 0.02, x + 0.07);
      }
      p.up += 10 * k;
      p.y += 0.08 * k - 0.05 * j;
      lift(p, a.L, "A", k, {.out = 0.2, .up = 0.42, .ahead = 0.12});
      claws(p, 3 + 54 * c[0], two.big);
      claws(p, 3 + 54 * c[1], two.small);
      wrist(p, {.up = 12 * k});
      jaws(p, 0.5 * k + 0.5 * j);
      feel(p, {.up = 9 * k + 3 * j, .out = 6 * k, .curl = 6 * k});
      palps(p, {.up = 14 * k - 10 * j});
      tail(p, {.up = -6 * k, .curl = -10 * k - 8 * j});
      spread(p, 12 * k);
      row(p, t * 1.6, 12 * k);
      if (t > 0.3 && t < 1.7) bubbles(p, (t - 0.3) / 0.7, 0.8);
      p.blink(0.45 * j);
    }, {.tempo = false, .marks = {{"call", 0.45}}})},
    {"Sit", clipOf("Sit on its tail", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      breathe(p, u * 2);
      sitUp(p, a, 1);
      fidget(p, u, 3, 0.7);
      gaze(p, {.up = -14 + 3 * wave(u + 0.3), .left = 12 * wave(u), .tilt = 6 * wave(u + 0.2)});
      row(p, u * 3, 5, -18);
      p.blink(blinks(t, 0.8, 2.7, 4.2));
    })},
    {"SitDown", clipOf("Sit down on its tail", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.75, 1.05}, {1.1, 1}});
      sitUp(p, a, k);
      gaze(p, {.up = -14 * k + 3 * k * wave(0.3), .tilt = 6 * k * wave(0.2)});
      feel(p, {.up = 8 * hold(t, 0, 0.4, 0.6, 1.1)});
      row(p, 0, 5 * k, -18 * k);
    }, {.into = "Sit"})},
    {"StandUp", clipOf("Stand up from sitting", "rest", 0.9, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 1}, {0.7, -0.04}, {0.9, 0}});
      sitUp(p, a, k);
      gaze(p, {.up = -14 * k});
      row(p, 0, 5 * k, -18 * k);
    }, {.into = "Idle"})},
    {"RowSwim", clipOf("Swim", "move", 1.5, true, [](APose& p, double t, double u, const A& a) {
      // the wave goes through its swimming legs from behind; it rises a little on each
      swim(p, a, u * 3, {.high = 0.95 + 0.05 * wave(u * 3), .nose = 4 + 2 * wave(u), .beat = 40});
      p.roll += 2.5 * wave(u + 0.2);
      tail(p, {.left = 4 * wave(u + 0.4)});
      spread(p, -10 + 3 * wave(u));
      gaze(p, {.left = 5 * wave(u)}, 1);
      p.blink(blinks(t, 0.9));
    }, {.speed = 0.5})},
    {"FlickBack", clipOf("Shoot off backward", "move", 1.7, false, [](APose& p, double t, double, const A& a) {
      // a clap of the tail under it, and it is gone the way it cannot see; a second one, and down (the game moves it, between the marks)
      const double c = hold(t, 0, 0.16, 0.2, 0.3), clap = hold(t, 0.2, 0.28, 0.44, 0.7) + 0.85 * hold(t, 0.72, 0.8, 0.94, 1.24), v = clamp((t - 0.22) / 1.02, 0, 1), air = hold(t, 0.22, 0.32, 1.06, 1.26);
      tail(p, {.up = 14 * c - 18 * clap, .curl = 40 * humped(a) * (c + 0.6 * air) - (110 + 40 * humped(a)) * clap});
      p.z -= 0.9 * hold(t, 0.22, 0.75, 1.15, 1.65);
      p.y += -0.2 * c + 3.4 * v * (1 - v) - 0.18 * hold(t, 1.2, 1.32, 1.36, 1.6);
      p.up += 7 * c - 15 * hold(t, 0.22, 0.32, 0.5, 0.75) - 12 * hold(t, 0.74, 0.84, 1.0, 1.25);
      // everything it has trails ahead of it
      for (const Str& l : crawlerOf(p.skel).walk) { const int n = l[1] - '0'; point(p, l, air, {.way = 86.0 - 7 * n, .up = -16.0 - 4 * n, .far = 0.8}); }
      for (const char s : {'L', 'R'}) point(p, arm(s), air, {.way = 84, .up = 4, .far = 0.96});
      if (clubbed(a)) wrist(p, {.up = 60 * air});
      feel(p, {.up = -8 * air, .out = -34 * air, .curl = -26 * air});
      palps(p, {.up = -10 * air});
      spread(p, 20 * c + 16 * air - 40 * clap);
      row(p, 0, 0, 26 * air);
      p.blink(0.85 * hold(t, 0.18, 0.26, 0.36, 0.55));
    }, {.tempo = false, .marks = {{"leap", 0.22}, {"land", 1.24}}})},
    {"FeelAbout", clipOf("Feel its way about", "tricks", 4.8, true, [](APose& p, double t, double u, const A& a) {
      // low in front; one feeler draws a circle over the ground while the other tries behind it, then the other way about
      const double l = 0.5 + 0.5 * wave(u), r = 1 - l, find = hold(t, 3.1, 3.2, 3.9, 4.2);
      p.up -= 6;
      p.y -= 0.08;
      p.z += 0.08 * wave(u + 0.1);
      p.x += 0.1 * wave(u);
      breathe(p, u * 4, 0.6);
      feel(p, {.up = -26 * l + 8 * r + 8 * wave(u * 4), .out = -26 * l + 34 * r + 9 * wave(u * 4 + 0.25), .curl = 14 * r - 6, .wave = 7, .at = u * 4}, 'L');
      feel(p, {.up = -26 * r + 8 * l + 8 * wave(u * 4 + 0.5), .out = -26 * r + 34 * l + 9 * wave(u * 4 + 0.75), .curl = 14 * l - 6, .wave = 7, .at = u * 4 + 0.4}, 'R');
      // the small ones flick, twice and wait
      for (const char s : {'L', 'R'}) {
        const double d = s == 'L' ? 0 : 0.11;
        double flick = 0;
        for (const double x : {0.5, 0.75, 1.9, 2.15, 3.3, 3.55, 4.4}) flick = max(flick, hold(t, x + d - 0.07, x + d, x + d + 0.01, x + d + 0.12));
        palps(p, {.up = 20 * flick - 4}, s);
      }
      gaze(p, {.up = -5, .left = 13 * wave(u) * (1 - find), .tilt = 6 * wave(u)}, 0.7);
      for (const Half& s : HALVES) {
        lift(p, a.L, arm(s.id), 1, {.out = 0.05, .up = -0.1 + 0.05 * wave(u * 4 + s.turn), .ahead = 0.05 + 0.08 * wave(u * 2 + s.turn)});
        claws(p, 6 + 12 * max(0.0, wave(u * 6 + s.turn)), s.id);
      }
      p.shift("L1", {.up = 0.4 * hold(t, 1.2, 1.32, 1.36, 1.5), .ahead = 0.1 * hold(t, 1.2, 1.34, 3.4, 3.5)}).shift("R1", {.up = 0.4 * hold(t, 3.4, 3.52, 3.56, 3.7)});
      tail(p, {.up = 3, .left = 5 * wave(u + 0.3)});
      row(p, u * 4, 9);
      p.blink(blinks(t, 0.6, 2.9, 4.3));
    })},
    {"Box", clipOf("Spar", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      // up on its toes, weaving, its fists before its face; a jab, a jab, and one that is meant
      const Two two = both(p);
      const auto jab = [&](double at, double w = 0.09) { return hold(t, at - w, at, at + 0.03, at + 0.2); };
      const double b = abs(wave(u * 3)), s = jab(0.6) + jab(1.0), g = jab(1.75, 0.13);
      const int side = two.big == 'L' ? 1 : -1;
      p.up += 13 - 5 * (s + g);
      p.y += 0.16 * b + 0.04;
      p.x += 0.12 * wave(u);
      p.z += 0.06 * s + 0.24 * g;
      p.roll += 4 * wave(u + 0.1);
      p.left += 5 * wave(u * 2) - 8 * side * s * 0.6 + 9 * side * g;
      struct Fist { char id; double k, turn; };
      for (const Fist& f : {Fist{two.small, min(1.0, s), 0}, Fist{two.big, g, 0.5}}) {
        const double k = f.k;
        point(p, arm(f.id), 1, {.way = lerp(64, 84, k), .up = lerp(26, 8, k) + 6 * wave(u * 3 + f.turn) * (1 - k), .far = lerp(0.52, 0.97, k)});
        if (clubbed(a)) wrist(p, {.up = lerp(22, 92, k)}, f.id);
        else wrist(p, {.up = lerp(24, 0, k), .out = lerp(-14, -6, k)}, f.id);
        claws(p, 2, f.id);
      }
      feel(p, {.up = 10, .out = 10, .wave = 5, .at = u * 3});
      tail(p, {.up = -6, .left = 6 * wave(u * 2), .curl = -10 - 16 * g});
      spread(p, 8 + 10 * g);
      row(p, u * 3, 14);
      gaze(p, {.up = -8}, 0.4);
      p.blink(max(0.2, 0.7 * hold(t, 1.7, 1.75, 1.8, 1.95)));
    }, {.tempo = false, .marks = {{"hit", 1.75}}})},
    {"Punch", clipOf("Punch", "fight", 1.7, false, [](APose& p, double t, double, const A& a) {
      // takes aim with both eyes; one, and with the other one two: each lands before one has seen it start, and leaves a flash
      const Two two = both(p);
      const double k = hold(t, 0, 0.3, 1.2, 1.6), first = blow(p, a, two.big, t - 0.56), second = blow(p, a, two.small, t - 0.98), jolt = hold(t, 0.55, 0.58, 0.6, 0.78) + hold(t, 0.97, 1.0, 1.02, 1.22);
      const int g = two.big == 'L' ? 1 : -1;
      p.up += 7 * k - 5 * (first + second) * 0.6;
      p.y -= 0.06 * k;
      p.z += -0.16 * hold(t, 0.15, 0.45, 0.5, 0.56) + 0.24 * (first + second) - 0.16 * jolt;
      p.left += -7 * g * first + 7 * g * second;
      gaze(p, {.up = -6 * k}, 0.4);
      feel(p, {.up = 9 * k - 8 * jolt, .out = 16 * k, .curl = -8 * jolt});
      tail(p, {.up = -5 * k, .curl = -12 * k - 14 * jolt});
      spread(p, 14 * k);
      row(p, t * 1.4, 10 * k);
      const double f = hold(t, 0.545, 0.575, 0.6, 0.72), n = hold(t, 0.965, 0.995, 1.02, 1.14);
      if (f > 0) show(p, "Pop", POP * f);
      if (n > 0) show(p, "Pop2", POP * 1.15 * n);
      p.blink(0.6 * max(hold(t, 0.56, 0.59, 0.62, 0.74), hold(t, 0.98, 1.01, 1.04, 1.16)));
    }, {.tempo = false, .marks = {{"hit", 0.56}, {"second", 0.98}}})},
    {"SnapClaw", clipOf("Fire its claw", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      // it cocks the claw open, wider, and holds it, aiming; then it shuts, and the shot throws it back
      const Two two = both(p);
      const int g = two.big == 'L' ? 1 : -1;
      const double aim = hold(t, 0.05, 0.5, 1.7, 2.15), open = keys(t, {{0.15, 3}, {0.62, 52}, {0.8, 50}, {1.02, 66}, {1.18, 66}, {1.215, 0}, {2.2, 3}}), kick = keys(t, {{1.2, 0}, {1.28, 1}, {1.45, 0.62}, {1.95, 0}}), shake = hold(t, 0.85, 1, 1.15, 1.2) * wave(t * 13);
      p.up += 9 * aim + 11 * kick;
      p.y += 0.05 * aim + 0.12 * kick;
      p.z -= 0.62 * kick;
      p.left -= 7 * g * aim;
      point(p, arm(two.big), aim, {.way = 76, .up = lerp(6, 30, kick) + 0.7 * shake, .far = lerp(0.92, 0.74, kick)});
      wrist(p, {.up = 14 * kick - 4 * aim, .out = -8 * aim}, two.big);
      claws(p, open, two.big);
      lift(p, a.L, arm(two.small), aim, {.out = 0.15, .up = 0.2});
      claws(p, 4 + 18 * aim, two.small);
      gaze(p, {.up = -10 * aim, .left = 5 * g * aim}, 0.5);
      feel(p, {.up = 6 * aim - 20 * kick, .out = 20 * aim, .curl = -20 * kick});
      palps(p, {.up = 14 * aim});
      tail(p, {.up = -5 * aim - 10 * kick, .curl = -14 * aim - 30 * kick});
      spread(p, 10 * aim + 12 * kick);
      row(p, t * 1.3, 9 * aim, 24 * kick);
      const double f = hold(t, 1.2, 1.25, 1.3, 1.55);
      if (f > 0) show(p, "Pop", POP * 1.5 * f);
      p.blink(max(blinks(t, 0.3), 0.35 * hold(t, 0.8, 0.95, 1.18, 1.2), 0.95 * hold(t, 1.2, 1.24, 1.36, 1.6)));
    }, {.tempo = false, .marks = {{"cock", 0.62}, {"snap", 1.21}}})},
    {"CleanCustomer", clipOf("Clean a customer", "tricks", 4.8, true, [](APose& p, double t, double u) {
      // it rocks from side to side, as the sign over the door, and picks: a scale, a tooth, behind the gill
      const double rock = wave(u * 2);
      p.roll += 6 * rock;
      p.x += 0.16 * wave(u * 2 + 0.08);
      p.up += 9 + 2 * wave(u * 4);
      p.y += 0.06 + 0.05 * wave(u * 4 + 0.2);
      p.z += 0.05 * wave(u * 2 + 0.25);
      breathe(p, u * 4, 0.5);
      const V3 m = crawlerOf(p.skel).mouth;
      for (const Half& s : HALVES) {
        // out to the fish, a tug, and to its own mouth with it
        const double d = s.turn, v = mod(u * 4 + d, 1), reach = hold(v, 0.0, 0.25, 0.45, 0.68), tug = hold(v, 0.28, 0.34, 0.38, 0.46), eat = hold(v, 0.6, 0.78, 0.9, 1);
        point(p, arm(s.id), 1, {.way = 80 + 5 * wave(u * 2 + d), .up = 12 + 9 * wave(u + d) - 3 * tug, .far = lerp(0.6, 0.97, reach) - 0.08 * tug});
        bring(p, arm(s.id), eat, {0.045, m[1] + 0.02, m[2] + 0.11});
        wrist(p, {.up = 6 * reach, .out = -30 * eat}, s.id);
        claws(p, 3 + 22 * hold(v, 0.1, 0.22, 0.26, 0.32), s.id);
      }
      jaws(p, 0.25 + 0.2 * wave(u * 12));
      feel(p, {.up = -10 + 7 * wave(u * 4), .out = -16 + 5 * wave(u * 2), .curl = -10, .wave = 6, .at = u * 4}, 'L');
      feel(p, {.up = -10 + 7 * wave(u * 4 + 0.4), .out = -16 - 5 * wave(u * 2), .curl = -10, .wave = 6, .at = u * 4 + 0.5}, 'R');
      palps(p, {.up = 8 * wave(u * 8)});
      gaze(p, {.up = 4, .left = 7 * wave(u + 0.1)}, 1);
      tail(p, {.up = 2, .left = -6 * rock});
      spread(p, 8);
      row(p, u * 4, 10);
      // the fish holds still, more or less, and opens wide
      show(p, "Guest", GUEST);
      p.turn("Guest", 2 * wave(u * 2 + 0.3), 3 * wave(u + 0.2), 4 * wave(u + 0.5));
      const double gape = 1 + 0.34 * hold(t, 0.6, 1.1, 2.6, 3.1) + 0.05 * wave(u * 4);
      p.scales.set("GuestMouth", {gape, gape, 1});
      p.turn("GuestMouth", 0.3);
      p.blink(blinks(t, 1.35, 3.6));
    }, {.tempo = false})},
  };
}

/** What a mantis does by itself. */
OwnClips MANTIS() {
  return alive({
    {"Call", clipOf("Rumble", "voice", 2.2, false, [](APose& p, double t, double, const A& a) {
      // deep, out of its shield: two long ones and a short, the whole of it humming
      const double k = hold(t, 0, 0.3, 1.8, 2.15), hum = hold(t, 0.35, 0.42, 0.85, 0.95) + hold(t, 1.05, 1.12, 1.4, 1.5) + hold(t, 1.58, 1.62, 1.72, 1.78), b = hum * wave(t * 14);
      p.up += 13 * k;
      p.y += 0.06 * k + 0.012 * b;
      p.x += 0.012 * b;
      tail(p, {.up = 6 * k, .curl = 24 * k + 1.5 * b});
      spread(p, 18 * k + 4 * b);
      lift(p, a.L, "A", k, {.out = 0.18, .up = 0.16, .ahead = 0.04});
      wrist(p, {.up = 6 * k, .out = 10 * k});
      feel(p, {.up = 12 * k + 2 * b, .out = 14 * k});
      palps(p, {.up = 16 * k});
      jaws(p, 0.3 * k + 0.15 * b);
      p.turn("LeftStalk", 0, 0, -10 * k);
      p.turn("RightStalk", 0, 0, 10 * k);
      row(p, t * 1.4, 12 * k);
      p.blink(0.3 * hum);
    }, {.tempo = false, .marks = {{"call", 0.38}}})},
    {"RollEyes", clipOf("Look two ways at once", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      // each eye goes where it likes; for a moment both look at the same thing, and it does not like that
      const auto j = [&](const List<V2>& k) { double v = k[0][1]; for (size_t i = 1; i < k.size(); i++) v = lerp(v, k[i][1], ramp(t, k[i][0], k[i][0] + 0.12)); return v; };
      p.turn("LeftStalk", j({{0, 0}, {0.4, -26}, {1.1, 14}, {2.3, 0}, {3.0, 20}, {3.7, 0}}), j({{0, 0}, {0.4, 22}, {1.1, 38}, {2.3, -14}, {3.0, 10}, {3.7, 0}}), j({{0, 0}, {0.7, 24}, {1.5, -18}, {2.3, 0}, {3.2, 16}, {3.75, 0}}));
      p.turn("RightStalk", j({{0, 0}, {0.75, 20}, {1.6, -22}, {2.35, 0}, {2.9, -20}, {3.65, 0}}), j({{0, 0}, {0.75, -30}, {1.6, 6}, {2.35, 14}, {2.9, -34}, {3.65, 0}}), j({{0, 0}, {0.3, -20}, {1.3, 22}, {2.35, 0}, {3.1, -20}, {3.7, 0}}));
      breathe(p, u * 3);
      fidget(p, u, 3, 0.6);
      p.up += 6;
      p.head({.tilt = 9 * hold(t, 2.4, 2.6, 2.85, 3.0)});
      lift(p, a.L, "A", 1, {.out = 0.05 + 0.03 * wave(u * 2), .up = 0.03 * wave(u * 2 + 0.2)});
      spread(p, 6 + 5 * wave(u));
      row(p, u * 4, 9);
      p.blink(blinks(t, 2.7, 3.55));
    }, {.tempo = false})},
  });
}
/** What the boxer does with what it holds. */
OwnClips BOXER() {
  return alive({
    {"Cheer", clipOf("Cheer with its anemones", "tricks", 2.4, true, [](APose& p, double t, double u) {
      // up left, up right, both, and a shake: go, team
      const double both = hold(t, 1.2, 1.36, 2.1, 2.36), l = hold(t, 0.02, 0.16, 0.42, 0.56) + both, r = hold(t, 0.6, 0.74, 1.0, 1.14) + both, sh = hold(t, 1.4, 1.5, 2.0, 2.1) * wave(t * 5), b = abs(wave(u * 4));
      p.y += 0.24 * b;
      p.up += 13;
      p.roll += -7 * (l - r);
      p.x += 0.12 * (l - r);
      for (const char s : {'L', 'R'}) {
        const double k = s == 'L' ? l : r, g = s == 'L' ? 1 : -1;
        point(p, arm(s), 1, {.way = lerp(46, 34, k) + 9 * sh * g, .up = lerp(8, 62, k) + 8 * sh, .far = lerp(0.62, 0.97, k)});
        wrist(p, {.up = 10 * k + 14 * sh, .out = 12 * k}, s);
        claws(p, 16, s);
      }
      feel(p, {.up = 10, .out = 6, .curl = 8, .wave = 8, .at = u * 4});
      tail(p, {.up = 4, .left = 9 * (l - r), .curl = -6 * b});
      spread(p, 12);
      row(p, u * 4, 16);
      gaze(p, {.up = 4, .left = 8 * (l - r), .tilt = 6 * (l - r)});
      p.blink(0.2);
    }, {.tempo = false})},
  });
}
struct Hang { double high = 0.7, nose = 9, beat = 30, bank = 0, look = 0; Opt<double> speed; };
/** Krill never stands about: it hangs in the water, rowing, and goes everywhere so. */
AnimalClip hangs(const Str& label, const Str& kind, double length, double strokes, const Hang& o = {}) {
  return clipOf(label, kind, length, true, [=](APose& p, double t, double u, const A& a) {
    swim(p, a, o.speed.value_or(0) < 0 ? -u * strokes : u * strokes, {.high = o.high + 0.14 * wave(u) + 0.03 * wave(u * strokes), .nose = o.nose + 3 * wave(u + 0.2), .beat = o.beat});
    p.roll += o.bank + 3 * wave(u + 0.25);
    gaze(p, {.left = o.look}, 0.8);
    tail(p, {.left = 4 * wave(u + 0.1) - o.bank * 0.7});
    spread(p, 3 * wave(u * 2));
    palps(p, {.up = 6 * wave(u * 2)});
    p.blink(blinks(t, length * 0.4, length * 0.85));
  }, {.speed = o.speed});
}
OwnClips KRILL() {
  return alive({
    {"Idle", hangs("Hang in the water", "stand", 4, 6)},
    {"LookAround", clipOf("Look about", "stand", 5, true, [](APose& p, double t, double u, const A& a) {
      swim(p, a, u * 8, {.high = 0.75 + 0.12 * wave(u), .nose = 10, .beat = 28});
      const double l = 34 * hold(t, 0.4, 0.6, 1.8, 2) - 34 * hold(t, 2.5, 2.7, 3.9, 4.2);
      gaze(p, {.up = 6 * wave(u * 2), .left = l}, 0.6);
      p.roll -= l * 0.2;
      tail(p, {.left = -l * 0.3});
      p.blink(blinks(t, 0.5, 2.6, 4.4));
    })},
    {"Alert", clipOf("Stop and listen", "stand", 3, true, [](APose& p, double t, double u, const A& a) {
      swim(p, a, u * 8, {.high = 0.95, .nose = 16, .beat = 14});
      feel(p, {.up = 16, .out = 26 + 6 * wave(u * 2), .curl = 14});
      spread(p, 14);
      p.blink(blinks(t, 2.2));
    })},
    {"Walk", hangs("Swim along", "move", 1.6, 3, {.high = 0.8, .nose = 3, .beat = 36, .speed = 0.3})},
    {"Run", hangs("Swim as fast as it can", "move", 1, 3, {.high = 0.9, .nose = -2, .beat = 46, .speed = 0.8})},
    {"Sneak", hangs("Drift nearer", "move", 3, 3, {.high = 0.45, .nose = 0, .beat = 16, .speed = 0.1})},
    {"WalkBack", hangs("Row backward", "move", 1.6, 3, {.high = 0.8, .nose = 12, .beat = 26, .speed = -0.2})},
    {"TurnLeft", hangs("Turn, left", "move", 1.5, 3, {.bank = -13, .look = 22})},
    {"TurnRight", hangs("Turn, right", "move", 1.5, 3, {.bank = 13, .look = -22})},
    {"SideLeft", hangs("Sidle, left", "move", 1.5, 3, {.bank = -7, .look = 10})},
    {"SideRight", hangs("Sidle, right", "move", 1.5, 3, {.bank = 7, .look = -10})},
    {"Swarm", clipOf("Swarm", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      // round and round with four hundred others: up, over and down again
      swim(p, a, u * 9, {.high = 1.5 + 0.55 * wave(u), .nose = 26 * wave(u + 0.25), .beat = 42});
      p.x += 0.55 * wave(u * 2);
      p.roll += 22 * wave(u * 2 + 0.2);
      p.left += 16 * wave(u * 2 + 0.25);
      tail(p, {.left = 10 * wave(u * 2 + 0.1), .curl = 8 * wave(u)});
      spread(p, 8 * wave(u * 3));
      p.blink(blinks(t, 1.2, 2.6));
    }, {.tempo = false})},
  });
}

/** How far its tail gives way under it when it lies, in the plan's clips. */
double flatIn(std::string_view name, double t) {
  if (name == "LieDown") return ramp(t, 0.1, 1.0);
  if (name == "GetUp") return 1 - ramp(t, 0.1, 0.9);
  return name == "Lie" || name == "FallAsleep" || name == "Sleep" ? 1 : name == "Scared" ? 0.6 : 0;
}
/** What the plan's clips get on top, all but those it does its own way: its tail gives way under it when it lies, its swimming legs fan, the fan of the tail goes with its mood. */
OwnClips plans(const OwnClips& own) {
  static const Named<double> OARS{{"Stand", 0}, {"Dead", 0}, {"Die", 5}, {"Sleep", 3}, {"FallAsleep", 4}, {"Lie", 5}, {"LieDown", 6}, {"GetUp", 6}, {"Walk", 13}, {"WalkBack", 13}, {"Run", 22}, {"Sneak", 7}, {"Jump", 24}, {"Happy", 16}, {"Scared", 6}, {"Alert", 5}, {"Attack", 18}};
  static const Named<double> FAN{{"Alert", 10}, {"Happy", 13}, {"Threaten", 18}, {"Scared", -14}, {"Sleep", -8}, {"Jump", 12}, {"Attack", 12}};
  OwnClips all;
  for (const auto& e : CRAWLER()) {
    const Str name = e.first;
    if (own.has(name)) continue;
    const AnimalClip& c = e.second;
    const double *oars = OARS.find(name), *fans = FAN.find(name), much = oars ? *oars : 8, fan = fans ? *fans : 0;
    all[name] = c.with({.fn = [name, much, fan, fn = c.fn, loop = c.loop](APose& p, double t, double u, const A& a) {
      if (const double flat = flatIn(name, t); flat != 0) tail(p, {.curl = 32 * humped(a) * flat});
      fn(p, t, u, a);
      const double n = max(1, round(a.length / 1.3)), k = loop ? 1 : hold(u, 0, 0.2, 0.8, 1);
      if (much != 0) row(p, u * n, much, name == "Jump" ? 14 * k : 0);
      if (fan != 0) spread(p, fan * k);
    }});
  }
  return all;
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
Mat4 basis(const Vec3& x, const Vec3& y, const Vec3& z, const Vec3& at) { return Mat4().makeBasis(x, y, z).setPosition(at); }
template <class F> List<Vec3> loop(int n, F at) { return filled(n, [&](int i) { return at((double(i) / n) * TAU); }); }

void tankHelmet(Kit& k) {
  const Anchor a = k.need("hat");
  const double r = min(a.r * 0.98, 0.1);
  const Skin s = k.on(a.bone);
  const auto same = [&] { return s; };
  const Mat4 m = k.stand("hat", {.up = -r * 0.34, .tilt = -3});
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  const auto dir = [&](double x, double y, double z) { return Vec3(x, y, z).transformDirection(m); };
  const auto dome = [&](double x, double q, double o = 0) { const double c = sqrt(max(0.0, 1 - x * x)); return P(x * (0.9 + o), cos(q) * c * (0.86 + o), sin(q) * c * (1.12 + o)); };
  ball(k.sink("leather"), m.clone().multiply(Mat4().makeScale(r * 0.9, r * 0.86, r * 1.12)), s, {.rows = 12, .cols = 20});
  // rolls of padding from front to back, stitched, one across the forehead, a rim round it
  for (const double x : {-0.56, -0.29, 0.0, 0.29, 0.56}) k.cord("pad", filled(13, [&](int i) { return dome(x, lerp(-1.36, 0.98, i / 12.0), 0.035); }), [&](double f) { const double w = min(1.0, 5 * f, 5 * (1 - f)); return Girth(r * 0.115 * (0.6 + 0.4 * w), r * 0.075 * (0.4 + 0.6 * w)); }, s, {.cols = 7, .up = dir(0, 1, 0)});
  k.cord("pad", filled(11, [&](int i) { const double q = lerp(-1.3, 1.3, i / 10.0); return P(sin(q) * 0.94, 0.3 + 0.16 * cos(q), cos(q) * 1.13); }), Girth(r * 0.13, r * 0.12), s, {.cols = 8});
  k.cord("strap", loop(26, [&](double q) { return P(sin(q) * 0.95, 0.14 + 0.07 * cos(q), cos(q) * 1.17); }), r * 0.05, s, {.closed = true, .cols = 6, .caps = false});
  // the goggles pushed up on it: two glasses in rubber, a band all round
  const auto gp = [&](double x, double o) { return dome(0, 0.7, o).add(dir(x, 0, 0).multiplyScalar(r)); };
  const Vec3 gn = dir(0, cos(0.72), sin(0.72) * 1.05);
  k.cord("strap", filled(15, [&](int i) { const double q = lerp(0.42, TAU - 0.42, i / 14.0); return P(sin(q) * 0.99, 0.62 - 0.16 * (1 - cos(q)), cos(q) * 0.99); }), Girth(r * 0.022, r * 0.075), s, {.cols = 6, .up = dir(0, 1, 0)});
  for (const int g : {1, -1}) {
    const Vec3 c = gp(0.36 * g, 0.13), x = dir(1, 0, 0), y = Vec3().crossVectors(gn, x).normalize();
    const auto at = [&](double q, double w, double o) { return c.clone().addScaledVector(x, cos(q) * w * r).addScaledVector(y, sin(q) * w * r * 0.82).addScaledVector(gn, o * r); };
    k.cord("rubber", loop(18, [&](double q) { return at(q, 0.3, 0); }), r * 0.085, s, {.closed = true, .cols = 7, .caps = false});
    k.cord("brass", loop(18, [&](double q) { return at(q, 0.27, 0.075); }), r * 0.035, s, {.closed = true, .cols = 6, .caps = false});
    sheet(k.sink("lens"), 3, 16, [&](double u, double v, Vec3& out) { out = at(u * TAU, 0.26 * v, 0.1 - 0.05 * v * v); }, same, gn, true);
  }
  k.cord("rubber", {gp(-0.1, 0.17), gp(0, 0.18), gp(0.1, 0.17)}, r * 0.05, s, {.cols = 6});
  // an earphone on either side, wired up over the back, and the strap under the chin
  for (const int g : {1, -1}) {
    const Mat4 e = basis(dir(0, 0, 1), dir(g, 0, 0), dir(0, g, 0), P(0.82 * g, 0.06, -0.08));
    lathe(k.sink("strap"), {{r * 0.42, -r * 0.1}, {r * 0.43, r * 0.1}, {r * 0.36, r * 0.2}, {r * 0.0005, r * 0.21}}, e, s, {.cols = 18});
    lathe(k.sink("brass"), {{r * 0.24, r * 0.17}, {r * 0.25, r * 0.25}, {r * 0.19, r * 0.29}, {r * 0.0005, r * 0.29}}, e, s, {.cols = 14});
    k.cord("rubber", {P(1.04 * g, 0.0, -0.25), P(1.02 * g, 0.1, -0.7), P(0.6 * g, 0.42, -1.12), P(0.12 * g, 0.5, -1.24)}, r * 0.032, s, {.cols = 5});
  }
  k.strap("strap", {0, k.j("Body")[1], a.at.z - r * 0.08}, {0, 0, 1}, {.wide = r * 0.15, .thick = r * 0.07, .off = 0.001});
}

void lemon(Kit& k) {
  const Anchor a = k.need("hat");
  const double r = min(a.r * 1.28, 0.125), t = 0.095;
  const Skin s = k.on(a.bone);
  const auto same = [&] { return s; };
  const Mat4 m = k.stand("hat", {.up = r * 0.09, .ahead = -r * 0.05, .tilt = -12}).multiply(Mat4().makeRotationZ(0.2));
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  const auto dir = [&](double x, double y, double z) { return Vec3(x, y, z).transformDirection(m); };
  // the rind, the white under it, and nine wedges on either face, each a cushion with drops in it
  lathe(k.sink("rind"), {{r * 0.93, -r * t}, {r * 0.99, -r * t * 0.6}, {r, r * t * 0.6}, {r * 0.93, r * t}}, m, s, {.cols = 36});
  for (const int g : {1, -1}) sheet(k.sink("pith"), 3, 36, [&](double u, double v, Vec3& out) { out = P(cos(u * TAU) * 0.94 * v, g * t * (1 - 0.12 * v), sin(u * TAU) * 0.94 * v); }, same, dir(0, g, 0), true);
  for (const int g : {1, -1}) for (int i = 0; i < 9; i++) sheet(k.sink("flesh"), 5, 8, [&](double u, double v, Vec3& out) {
    const double w = (i + 0.5) / 9 * TAU, h = sin(PI * clamp(u, 0, 1)) * sin(PI * clamp(v * 0.94 + 0.03, 0, 1)), d = lerp(0.12, 0.8, v), q = w + (u - 0.5) * lerp(0.2, 0.6, sqrt(v));
    out = P(cos(q) * d, g * (t * 0.86 + 0.045 * sqrt(h)), sin(q) * d);
  }, same, dir(0, g, 0));
  // the parasol, stuck through it and leaning
  const Vec3 up = dir(-0.36, 1, -0.3), root = P(0.26, 0, -0.1), top = root.clone().addScaledVector(up, r * 1.3), x = dir(1, 0, 0).addScaledVector(up, -dir(1, 0, 0).dot(up)).normalize(), z = Vec3().crossVectors(x, up);
  const auto can = [&](double q, double v, double o = 0) {
    const double fold = 0.5 + 0.5 * cos(q * 10), d = r * 0.78 * v * (1 - 0.05 * fold * v);
    return top.clone().addScaledVector(x, cos(q) * d).addScaledVector(z, sin(q) * d).addScaledVector(up, r * (-0.42 * pow(v, 1.25) + 0.035 * fold * v + o));
  };
  k.cord("stick", {root.clone().addScaledVector(up, -r * 0.22), top.clone().addScaledVector(up, r * 0.13)}, r * 0.024, s, {.cols = 6});
  k.bead("stick", top.clone().addScaledVector(up, r * 0.05), r * 0.05, s, {.rows = 5, .cols = 8});
  for (int i = 0; i < 10; i++) for (const int g : {1, -1}) sheet(k.sink(i % 2 ? "paper" : "paper2"), 5, 4, [&](double u, double v, Vec3& out) { out = can(((i + u) / 10) * TAU, v, 0.006 * g); }, same, up.clone().multiplyScalar(g));
  k.cord("paper", loop(40, [&](double q) { return can(q, 1); }), r * 0.014, s, {.closed = true, .cols = 5, .caps = false});
  for (int i = 0; i < 5; i++) k.cord("stick", {can((i / 5.0) * TAU + 0.31, 0.72, -0.03), root.clone().addScaledVector(up, r * 0.86)}, r * 0.011, s, {.cols = 4});
  const Vec3 c = P(-0.38, 0.27, 0.24);
  k.bead("cherry", c, {r * 0.19, r * 0.18, r * 0.19}, s, {.rows = 9, .cols = 13});
  k.bead("glint", c.clone().addScaledVector(dir(0.3, 0.7, 0.55).normalize(), r * 0.17), {r * 0.05, r * 0.035, r * 0.04}, s, {.rows = 4, .cols = 7});
  k.cord("mint", {c.clone().addScaledVector(dir(0, 1, 0), r * 0.16), P(-0.42, 0.62, 0.2), P(-0.26, 0.82, 0.12)}, r * 0.018, s, {.cols = 5});
  for (const V2& leaf : {V2{2.5, 0.42}, V2{3.35, 0.36}}) {
    const double w = leaf[0], l = leaf[1];
    const Vec3 d = dir(cos(w), 0.34, sin(w)), n = dir(-cos(w) * 0.34, 1, -sin(w) * 0.34), sd = Vec3().crossVectors(n, d).normalize(), o = P(-0.4, 0.14, 0.2);
    for (const int g : {1, -1}) sheet(k.sink("mint"), 8, 6, [&](double u, double v, Vec3& out) {
      const double e = (u - 0.5) * 2, b = sin(PI * pow(v, 0.8)) * 0.17 * (1 + 0.07 * sin(v * 40));
      out.copy(o).addScaledVector(d, v * l * r).addScaledVector(sd, e * b * r).addScaledVector(n, r * (0.06 * abs(e) * sin(PI * v) - 0.1 * v * v + 0.008 * g));
    }, same, n.clone().multiplyScalar(g));
  }
}

void pearls(Kit& k) {
  const Anchor a = k.need("neck");
  const double y = k.j("Body")[1], R = clamp(shapeOf(k.traits).W * 0.135, 0.0085, 0.0125);
  // each row a little further forward and lower than the one before it, its pearls growing towards the middle
  for (int n = 0; n < 3; n++) {
    const List<RingPoint> ring = k.ring({a.at.x, y, a.at.z + (n - 1) * R * 2.15}, a.ahead, 96, R * 0.62);
    const int many = int(ring.size());
    const auto at = [&](double f) { const double q = mod(mod(f, 1) + 1, 1) * many; const int i = toInt(floor(q)); return ring[i % many].p.clone().lerp(ring[(i + 1) % many].p, q - i); };
    double long_ = 0;
    for (int i = 0; i < many; i++) long_ += ring[i].p.distanceTo(ring[(i + 1) % many].p);
    const int count = max(12, toInt(floor(long_ / (R * 1.86))));
    for (int i = 0; i < count; i++) {
      const Vec3 p = at((i + (n % 2) * 0.5) / count);
      const double big = 0.86 + 0.22 * (1 - clamp((p.y - y) / 0.1, -1, 1)) * 0.5;
      const Skin skin = k.trunkAt(p);
      k.bead("pearl", p, R * big, skin, {.rows = 7, .cols = 10});
      if (p.y > y - 0.02) k.bead("shine", p.clone().add(Vec3(0.28 * sign(either(p.x, 1)), 0.7, 0.62).normalize().multiplyScalar(R * big * 0.88)), R * 0.27, skin, {.rows = 4, .cols = 6});
    }
  }
  // the clasp on its back: a fan of gold with ribs
  const Vec3 top = k.flesh.hit({0, y, a.at.z}, {0, 1, 0}, 1, true).value_or(Vec3(0, y + 0.1, a.at.z)), up(0, 1, 0);
  const Skin skin = k.trunkAt(top);
  const Vec3 z(0, 0, 1), x = Vec3().crossVectors(up, z).normalize(), c = top.clone().addScaledVector(up, R * 1.5).addScaledVector(z, -R * 2.6);
  for (const int g : {1, -1}) sheet(k.sink("gold"), 6, 24, [&](double u, double v, Vec3& out) {
    const double w = (u - 0.5) * 2.2, d = R * 6 * v * (1 + 0.05 * cos(w * 11) * v);
    out.copy(c).addScaledVector(z, cos(w) * d).addScaledVector(x, sin(w) * d).addScaledVector(up, R * ((1.3 * sin(PI * min(1.0, v * 0.86 + 0.06)) + 0.16 * cos(w * 11) * v) * (g > 0 ? 1 : 0.1) - 0.2));
  }, [&] { return skin; }, up.clone().multiplyScalar(g));
  k.bead("gold", c, R * 0.8, skin, {.rows = 6, .cols = 9});
}

void apron(Kit& k) {
  const Shape& sh = shapeOf(k.traits);
  const double W = sh.W, H = sh.H, y = k.j("Body")[1], z0 = sh.zb + 0.03, z1 = lerp(sh.zb, sh.zf, 0.6), low = y - H * 0.34, long_ = z1 - z0;
  const Skin skin = k.on("Body");
  // white cloth with a hem of red, and the stripes of the trade at both its ends
  k.shell("cloth", 0.0085, [&](const Vec3& p, std::string_view part) {
    return part == "shell" ? min(p.z - z0, z1 - p.z, p.y - low - 0.035 * pow(clamp((abs((p.z - (z0 + z1) / 2) / (long_ / 2)) - 0.72) / 0.28, 0, 1), 2)) : -1;
  }, {.even = 1, .hem = "red", .edge = Girth(0.0052, 0.0042)});
  const auto flank = [&](int s, double h, double z, double off) {
    const Vec3 from(0, h, z), p = k.flesh.hit(from, {s, 0, 0}, 1, true).value_or(from.clone().add(Vec3(s * W, 0, 0)));
    return p.clone().addScaledVector(k.flesh.normal(p.x, p.y, p.z), off);
  };
  const double mid = lerp(z0, z1, 0.5), pw = long_ * 0.27, pb = y - H * 0.2, pt = y + H * 0.36;
  for (const int s : {1, -1}) {
    // a pocket on either flank, its mouth turned over in red and standing off a little
    const Sheet grid = filled(7, [&](int i) {
      return filled(8, [&](int j) {
        const double e = j / 3.5 - 1;
        return flank(s, lerp(pb, pt, i / 6.0) - (i == 0 ? 0.004 * pow(abs(e), 2) * -2 : 0), mid + e * pw * s, 0.0115 + 0.007 * pow(i / 6.0, 2) * (1 - pow(e, 2)));
      });
    });
    k.cloth("pocket", grid, {.off = 0, .thick = 0.004, .hem = "pocket", .skin = [&] { return skin; }});
    k.cord("red", grid[6], Girth(0.0042, 0.0075), skin, {.cols = 6, .up = Vec3(s, 0, 0)});
    for (const int e : {0, 7}) k.cord("blue", mapped(List<int>{1, 2, 3, 4, 5}, [&](int i) { return grid[i][e].clone().lerp(grid[i][e ? 6 : 1], 0.35).add(Vec3(0.004 * s, 0, 0)); }), 0.0016, skin, {.cols = 4});
    const Vec3 o = flank(s, pt, mid, 0.0125);
    const auto out = [&](double dz, double up, double q = 0) { return o.clone().add(Vec3(s * (q + 0.002 - 0.1 * up), up, dz * s)); };
    if (s > 0) {
      // the comb, and the scissors by their rings
      const auto C = [&](double u, double v) { return out(-0.019 + v * 0.026 - u * 0.18 * 0.08, -0.006 + u * 0.086); };
      k.cord("comb", {C(0, 0), C(0.5, 0), C(1, 0)}, Girth(0.0036, 0.006), skin, {.cols = 6, .up = Vec3(0, 0, 1)});
      for (int i = 0; i < 15; i++) k.cord("comb", {C(0.1 + i * 0.062, 0.1), C(0.1 + i * 0.062, i % 14 ? 0.95 : 1.0)}, Girth(0.0022, i % 14 ? 0.0013 : 0.0026), skin, {.cols = 4});
      for (const int g : {1, -1}) {
        const Vec3 c = out(-0.034 + 0.0135 * g * -1 - 0.008, 0.058 + 0.007 * g, 0.004);
        k.cord("steel", loop(12, [&](double q) { return c.clone().add(Vec3(0, sin(q) * 0.0145, cos(q) * 0.0115)); }), 0.0034, skin, {.closed = true, .cols = 6, .caps = false});
        k.cord("steel", {c.clone().add(Vec3(0, -0.014, 0)), out(-0.038, 0.014, 0.004), out(-0.036 + 0.003 * g, -0.005, 0.002)}, Girth(0.0024, 0.0042), skin, {.cols = 5});
      }
      k.bead("steel", out(-0.038, 0.016, 0.0065), 0.0038, skin, {.rows = 5, .cols = 7});
    } else {
      // the toothbrush, bristles up, with a stripe of paste
      const auto B = [&](double u, double q = 0, double v = 0) { return out(0.006 - 0.028 * u + v, -0.006 + u * 0.115, q); };
      k.cord("handle", {B(0), B(0.3), B(0.55), B(0.68), B(0.74), B(1.03)}, [](double f) { return f < 0.5 ? Girth(0.0042, 0.0068) : f < 0.7 ? Girth(0.0034, 0.0042) : Girth(0.0036, 0.0078); }, skin, {.cols = 7, .up = Vec3(0, 0, 1)});
      for (int i = 0; i < 6; i++) for (const int e : {-1, 1}) k.cord("bristle", {B(0.78 + i * 0.046, 0.002, 0.0036 * e), B(0.78 + i * 0.046, 0.019, 0.0042 * e)}, Girth(0.0031, 0.0037), skin, {.cols = 5});
      k.cord("red", {B(0.79, 0.021), B(0.9, 0.023), B(1.0, 0.021)}, Girth(0.0032, 0.0028), skin, {.cols = 6});
    }
  }
  // tied under its breast, with a bow on top
  for (const double z : {z0 + long_ * 0.17, z1 - long_ * 0.12}) k.strap("red", {0, y, z}, {0, 0, 1}, {.wide = 0.0125, .thick = 0.004, .off = 0.0105});
  for (const double z : {z0 + long_ * 0.17 + 0.0155, z1 - long_ * 0.12 - 0.0155}) k.strap("blue", {0, y, z}, {0, 0, 1}, {.wide = 0.0085, .thick = 0.003, .off = 0.0122, .arc = V2{-112, 112}});
  const Vec3 top = k.flesh.hit({0, y, z0 + long_ * 0.17}, {0, 1, 0}, 1, true).value_or(Vec3(0, y + H, z0)), n = k.flesh.normal(top.x, top.y, top.z), b = top.clone().addScaledVector(n, 0.0185), z = Vec3(0, 0, 1).addScaledVector(n, -n.z).normalize();
  for (const int g : {1, -1}) {
    k.cord("red", mapped(List<V2>{{0, 0}, {0.026, 0.02}, {0.056, 0.013}, {0.06, -0.001}, {0.044, -0.008}, {0.02, -0.004}, {0, 0}}, [&](const V2& e) { return b.clone().add(Vec3(e[0] * g, 0, 0)).addScaledVector(n, e[1]).addScaledVector(z, 0.12 * e[0]); }), Girth(0.0016, 0.0105), skin, {.cols = 6, .up = z});
    k.cord("red", {b, b.clone().add(Vec3(0.02 * g, 0, 0)).addScaledVector(z, -0.026).addScaledVector(n, -0.004), b.clone().add(Vec3(0.038 * g, 0, 0)).addScaledVector(z, -0.056).addScaledVector(n, -0.012)}, Girth(0.0016, 0.0085), skin, {.cols = 6, .up = Vec3(1, 0, 0)});
  }
  k.bead("red", b, {0.0105, 0.0085, 0.0105}, skin, {.rows = 6, .cols = 9});
}

void gloves(Kit& k) {
  const CrawlerInfo& info = crawlerOf(k.skel);
  const Arms arms = shapeOf(k.traits).arms;
  const bool club = arms == Arms::clubs;
  k.sides([&](int s, const Str& side) {
    const CrawlerInfo::Claw& own = *info.claws[s > 0 ? 0 : 1];
    const V3& over0 = info.ways.clawOver;
    const Vec3 &c = k.skel.where(side + "Claw"), &h = k.skel.where(side + "Finger");
    const double len = own.tip.length();
    const Vec3 z = own.tip.clone().normalize(), over = club ? Vec3(-0.8 * s, 0, 0.5) : Vec3(over0[0] * s, over0[1], over0[2]), x = Vec3().crossVectors(over, z).normalize(), y = Vec3().crossVectors(z, x).normalize();
    const double R = max(own.r * (club ? 1.42 : arms == Arms::leaf ? 1.02 : 1.2), 0.036), mid = club ? 0.86 : 0.62, half = club ? R * 1.1 : max(R * 1.05, len * 0.47);
    const Skin claw = k.on(side + "Claw");
    const auto same = [&] { return claw; };
    const auto at = [&](double a, double b, double d = 0) { return c.clone().addScaledVector(z, a).addScaledVector(y, b).addScaledVector(x, d); };
    // the mitt: fat in front, a seam round it, a darker palm underneath
    const Vec3 o = at(len * mid, -R * 0.1);
    const auto hull = [&](const Vec3& d, double g = 1) { const double f = d.dot(z), fat = 1 + 0.15 * f; return o.clone().addScaledVector(z, f * half * g).addScaledVector(y, d.dot(y) * R * fat * g).addScaledVector(x, d.dot(x) * R * 0.95 * fat * g); };
    sheet(k.sink("glove"), 16, 24, [&](double u, double v, Vec3& out) {
      const double q = v * PI, a = u * TAU;
      out = hull(z.clone().multiplyScalar(-cos(q)).addScaledVector(x, sin(q) * cos(a)).addScaledVector(y, sin(q) * sin(a)));
    }, same, [&](const Vec3& p) { return p.clone().sub(o); }, true);
    k.cord("palm", loop(26, [&](double q) { return hull(z.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q)), 1.005); }), R * 0.045, claw, {.closed = true, .cols = 5, .caps = false});
    // its thumb goes with the finger that opens
    if (club) k.cord("glove", {at(len * mid - half * 0.55, R * 0.72, R * 0.2), at(len * mid - half * 0.05, R * 1.08, R * 0.3), at(len * mid + half * 0.55, R * 0.92, R * 0.26)}, [&](double f) { return Girth(R * (0.32 + 0.1 * sin(PI * f))); }, claw, {.cols = 12});
    else {
      const double turn = info.ways.clawOpen * DEG, l = len - h.clone().sub(c).dot(z);
      const Vec3 way = z.clone().multiplyScalar(cos(turn)).addScaledVector(y, sin(turn)), t = h.clone().addScaledVector(y, R * 0.16);
      k.cord("glove", {t.clone().addScaledVector(way, -l * 0.05), t.clone().addScaledVector(way, l * 0.5), t.clone().addScaledVector(way, l * 1.02)}, [&](double f) { return Girth(R * (0.5 + 0.12 * sin(PI * f))); }, k.on(side + "Finger"), {.cols = 14});
    }
    // the cuff, taped, with laces on its upper side and a bow
    const double cr = R * (club ? 0.62 : 0.72), c0 = club ? len * mid - half * 1.12 : -len * 0.05, cl = club ? half * 0.52 : max(len * 0.24, 0.03);
    const Mat4 m = basis(x, z, y.clone().negate(), at(c0, 0));
    lathe(k.sink("cuff"), {{cr * 0.7, -cl * 0.04}, {cr * 1.0, 0}, {cr * 1.08, cl * 0.12}, {cr * 1.04, cl * 0.5}, {cr * 1.12, cl * 0.9}, {cr * 1.02, cl * 1.02}, {cr * 0.7, cl * 1.04}}, m, claw, {.cols = 20});
    lathe(k.sink("tape"), {{cr * 1.02, cl * 0.24}, {cr * 1.13, cl * 0.27}, {cr * 1.13, cl * 0.52}, {cr * 1.02, cl * 0.55}}, m, claw, {.cols = 20});
    for (int i = 0; i < 3; i++) for (const int g : {1, -1}) k.cord("lace", mapped(List<int>{-1, 0, 1}, [&](int e) {
      const double v = 0.62 + i * 0.3 + 0.1 * e * g, q = e * 0.36, rr = v > 1.02 ? cr * 1.12 + (v - 1.02) * R * 0.5 : cr * 1.17;
      return at(c0 + cl * v, rr * cos(q), rr * sin(q));
    }), R * 0.045, claw, {.cols = 5});
    // a star on its outer side
    const Vec3 X = x.clone().multiplyScalar(x.x * s >= 0 ? 1 : -1);
    sheet(k.sink("star"), 4, 30, [&](double u, double v, Vec3& out) {
      const double q = u * TAU, five = abs(mod((q / TAU) * 5, 1) - 0.5) * 2, rr = lerp(0.2, 0.47, pow(five, 1.15)) * v, a = cos(q) * rr, b = sin(q) * rr;
      out = hull(X.clone().multiplyScalar(sqrt(1 - a * a - b * b)).addScaledVector(z, a).addScaledVector(y, b), 1.012 + 0.03 * (1 - pow(v, 6)));
    }, same, X, true);
  });
}

void motor(Kit& k) {
  const Ring r = ringsOf(k)[RINGS - 1];
  double fan = -INF;
  for (const Blade& l : bladesOf(k)) fan = max(fan, l.long_);
  const Shape& sh = shapeOf(k.traits);
  const Skin skin = k.on("Abdomen6");
  const auto same = [&] { return skin; };
  const double e = clamp(sh.W * 0.62, 0.033, 0.05);
  const Vec3 up = r.up, x = Vec3().crossVectors(up, r.back).normalize(), base = k.flesh.hit(r.a.clone().lerp(r.c, 0.42), up, 0.4, true).value_or(r.a.clone().lerp(r.c, 0.42).addScaledVector(up, r.h));
  // out over the fan, a little steeper up than that lies
  const double lean = (sh.tilt * 0.3 + 9) * DEG;
  const Vec3 d(0, sin(lean), -cos(lean));
  Vec3 n = Vec3().crossVectors(x, d).normalize();
  if (n.y < 0) n.negate();
  const Vec3 o = base.clone().addScaledVector(up, e * 0.85);
  const auto P = [&](double a, double b, double c) { return o.clone().addScaledVector(d, a * e).addScaledVector(n, b * e).addScaledVector(x, c * e); };
  const auto M = [&](double a, double b, double c) { return basis(x, n, d, P(a, b, c)); };
  // the bracket that holds it, a clamp on either side with its screw
  box(k.sink("block"), M(0.1, -0.62, 0), {e * 1.15, e * 0.42, e * 1.25}, skin);
  for (const int g : {1, -1}) {
    k.cord("steel", {P(0.1, -0.7, 0.55 * g), P(0.1, -1.05, 0.98 * g * max(1, r.w / e / 1.12)), P(0.1, -1.75, 1.08 * g * max(1, r.w / e / 1.05)), P(0.1, -2.15, 0.7 * g)}, Girth(e * 0.1, e * 0.22), skin, {.cols = 6, .up = d});
    const Vec3 q = P(0.1, -1.55, 1.12 * g * max(1, r.w / e / 1.05)), end = q.clone().addScaledVector(x, 0.42 * e * g);
    k.cord("steel", {q.clone().addScaledVector(x, -0.2 * e * g), end}, e * 0.09, skin, {.cols = 6});
    k.cord("brass", {end.clone().addScaledVector(n, -0.24 * e), end.clone().addScaledVector(n, 0.24 * e)}, e * 0.075, skin, {.cols = 6});
  }
  // the engine: a ribbed block, a hood with a band round it, a cap, a cord to pull, a pipe
  for (int i = 0; i < 4; i++) box(k.sink("block"), M(0.08, -0.34 + i * 0.13, 0), {e * (1.42 - 0.03 * i), e * 0.07, e * 1.55}, skin);
  box(k.sink("block"), M(0.08, -0.14, 0), {e * 1.2, e * 0.5, e * 1.35}, skin);
  const auto boxy = [](Vec3& p) {
    const auto g = [](double v) { return sign(v) * pow(abs(v), 0.62); };
    p.set(g(p.x), g(p.y), g(p.z));
    p.x *= 1 - 0.1 * p.y;
    p.z *= 1 - 0.1 * p.y;
  };
  ball(k.sink("hood"), M(0.05, 0.66, 0).multiply(Mat4().makeScale(e * 0.8, e * 0.58, e * 0.98)), skin, {.rows = 14, .cols = 24, .warp = boxy});
  ball(k.sink("band"), M(0.05, 0.5, 0).multiply(Mat4().makeScale(e * 0.835, e * 0.17, e * 1.015)), skin, {.rows = 10, .cols = 24, .warp = boxy});
  lathe(k.sink("grip"), {{e * 0.24, 0}, {e * 0.25, e * 0.12}, {e * 0.17, e * 0.18}, {0.0002, e * 0.18}}, M(0.3, 1.18, 0), skin, {.cols = 14});
  k.cord("steel", {P(-0.75, 0.62, 0.3), P(-1.12, 0.6, 0.32), P(-1.2, 0.3, 0.36)}, e * 0.035, skin, {.cols = 5});
  k.cord("grip", {P(-1.2, 0.3, 0.12), P(-1.2, 0.27, 0.6)}, e * 0.09, skin, {.cols = 7});
  k.cord("steel", {P(0.4, -0.1, 0.6), P(0.62, -0.12, 0.98), P(1.05, -0.02, 1.06), P(1.4, 0.16, 1.0)}, [&](double f) { return Girth(e * (0.09 + 0.08 * f)); }, skin, {.cols = 8});
  // the tiller, forward over its back
  k.cord("steel", {P(-0.6, -0.1, -0.35), P(-1.3, 0.1, -0.42), P(-1.9, 0.42, -0.42)}, e * 0.075, skin, {.cols = 6});
  k.cord("grip", {P(-1.75, 0.34, -0.42), P(-2.45, 0.72, -0.42)}, [&](double f) { return Girth(e * (0.14 + 0.02 * cos(f * 40))); }, skin, {.cols = 9});
  // the shaft, a plate over the screw, three blades and a brass nut
  const double end = (fan * 1.12) / e + 0.6;
  k.cord("block", {P(0.6, -0.3, 0), P(end * 0.5, -0.3, 0), P(end - 0.1, -0.3, 0)}, e * 0.13, skin, {.cols = 9});
  k.cord("steel", {P(0.7, -0.3, 0), P(1.05, -0.3, 0)}, e * 0.22, skin, {.cols = 10});
  ball(k.sink("block"), M(end + 0.05, -0.3, 0).multiply(Mat4().makeScale(e * 0.22, e * 0.22, e * 0.46)), skin, {.rows = 9, .cols = 12});
  k.cord("block", {P(end - 0.2, -0.02, 0), P(end + 0.15, 0.4, 0), P(end + 0.6, 0.44, 0)}, Girth(e * 0.05, e * 0.16), skin, {.cols = 6, .up = x});
  for (int i = 0; i < 3; i++) {
    const double q = (i / 3.0) * TAU + 0.5;
    const Vec3 ra = n.clone().multiplyScalar(cos(q)).addScaledVector(x, sin(q)), ta = Vec3().crossVectors(d, ra), c = P(end + 0.42, -0.3, 0);
    for (const int g : {1, -1}) sheet(k.sink("brass"), 7, 7, [&](double u, double v, Vec3& out) {
      const double w = (u - 0.5) * 2, b = 0.36 * sin(PI * (0.16 + 0.8 * v)) * w;
      out.copy(c).addScaledVector(ra, e * (0.12 + 0.72 * v)).addScaledVector(ta, e * b * 0.82).addScaledVector(d, e * (b * 0.6 + 0.035 * g * (1 - w * w) * (1 - v * v)));
    }, same, d.clone().multiplyScalar(g));
  }
  lathe(k.sink("brass"), {{e * 0.2, 0}, {e * 0.2, e * 0.16}, {e * 0.08, e * 0.36}, {0.0002, e * 0.38}}, basis(x, d, n.clone().negate(), P(end + 0.4, -0.3, 0)), skin, {.cols = 12});
}

List<WearDef> wardrobe() {
  return {
    {.id = "shrimp-tankhelmet", .label = "Tank driver's helmet", .about = "Padded leather with goggles and earphones. It has never seen a tank. It has been in one, with gravel and a plastic castle.", .slot = "head",
     .channels = {{"leather", {"leather", "#6d4a2c"}}, {"pad", {"leather", "#8a6038"}}, {"strap", {"leather", "#3b2a1e"}}, {"rubber", {"rubber", "#2b2a2e"}}, {"brass", {"metal", "#c9a24a"}}, {"lens", {"glass", "#8ccfe0", 0.45}}}, .build = tankHelmet},
    {.id = "shrimp-lemon", .label = "Slice of lemon", .about = "With a paper parasol, a cherry and two leaves of mint. It was in the glass when the glass was tipped into the harbour, and it suits it.", .slot = "head",
     .channels = {{"rind", {"plastic", "#f4c91f"}}, {"pith", {"plastic", "#fdf6d8"}}, {"flesh", {"plastic", "#fbdf55"}}, {"paper", {"cloth", "#e8486a"}}, {"paper2", {"cloth", "#fdf1dc"}}, {"stick", {"leather", "#c99f63"}}, {"mint", {"plastic", "#4fa558"}}, {"cherry", {"plastic", "#c51f33"}}}, .build = lemon},
    {.id = "shrimp-pearls", .label = "Three rows of pearls", .about = "A present from an oyster, who says there was nothing to it. The clasp is a small gold shell.", .slot = "neck",
     .channels = {{"pearl", {"plastic", "#fbf4ea"}}, {"shine", {.kind = "glow", .color = "#ffffff", .ink = false}}, {"gold", {"metal", "#e2b23c"}}}, .build = pearls},
    {.id = "shrimp-apron", .label = "Barber's apron", .about = "Worn on the back, because the front is full of legs. Comb and scissors on one side, a toothbrush on the other, for the bigger customers.", .slot = "body",
     .channels = {{"cloth", {"cloth", "#f6f1e6"}}, {"red", {"cloth", "#cf3340"}}, {"blue", {"cloth", "#2f5fa8"}}, {"pocket", {"cloth", "#e9e1d0"}}, {"comb", {"plastic", "#c9793a"}}, {"steel", {"metal", "#cfd5da"}}, {"handle", {"plastic", "#3f9f9a"}}, {"bristle", {"plastic", "#f4fbff"}}}, .build = apron},
    {.id = "shrimp-gloves", .label = "Boxing gloves", .about = "Blue leather with a star, taped at the wrist. The referee, a sea cucumber, asked for them after the last fight.", .slot = "feet",
     .channels = {{"glove", {"leather", "#2c57b4"}}, {"palm", {"leather", "#1f3f86"}}, {"cuff", {"cloth", "#f5efe0"}}, {"tape", {"cloth", "#e34a3a"}}, {"star", {"plastic", "#f7cf46"}}, {"lace", {"cloth", "#fbf6ea"}}}, .build = gloves},
    {.id = "shrimp-motor", .label = "Outboard motor", .about = "Four horsepower, two strokes, on a long shaft, because of the fan. For going backward it is no quicker than without, but one can sit down.", .slot = "tail",
     .channels = {{"hood", {"plastic", "#d8412f"}}, {"band", {"plastic", "#f7f1e2"}}, {"block", {"metal", "#7f878d"}}, {"steel", {"metal", "#c3cbd0"}}, {"grip", {"rubber", "#2a282c"}}, {"brass", {"metal", "#d9ab45"}}}, .build = motor},
  };
}

// ---- its bones, its body, its coat, and whatever else is on it ----------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Shape& sh = shapeOf(t);
  const bool clubs = sh.arms == Arms::clubs;
  const List<Str> froth{"Bubble1", "Bubble2", "Bubble3"};
  Skel s = crawler(onLegs(sh.q, t.body["legs"]), {.head = 0.4, .low = 0.84, .clawOpen = clubs ? 4.0 : 16.0, .clawOver = clubs ? V3{0, 0.1, -1} : V3{0.15, 1, 0}, .jaw = {26, 14, 0}, .plumb = froth});
  const CrawlerJoints J = crawlerOf(s).joints;
  const List<YZ>& pts = J.abdomen;
  const List<Str> names = s.roles.back;
  // (one bone for each pair of paddles: they beat together, one pair after the other)
  for (int i = 0; i < RINGS - 1; i++) s.bone("Paddle" + std::to_string(i + 1), names[i], {0, (pts[i][0] + pts[i + 1][0]) / 2 - 0.05, (pts[i][1] + pts[i + 1][1]) / 2});
  s.pair("Fan", names[RINGS - 1], {0.02, pts[RINGS][0], pts[RINGS][1]});
  // inside its claws, the big one's first
  const auto in = [&](bool left) {
    const V3 &w = sh.q.arms->at[2], &tip = sh.q.arms->at[4], &c = J.arms->at[2];
    const double z = sh.sizes[left ? 0 : 1], v = clubs ? 0.75 : 0.3;
    return V3{(c[0] + (tip[0] - w[0]) * v * z) * (left ? 1 : -1), c[1] + (tip[1] - w[1]) * v * z, c[2] + (tip[2] - w[2]) * v * z};
  };
  const bool left = !(sh.sizes[1] > sh.sizes[0]);
  s.bone("Pop", left ? "LeftClaw" : "RightClaw", in(left)).bone("Pop2", left ? "RightClaw" : "LeftClaw", in(!left)).bone("Guest", "Tow", s.j("Body")).bone("GuestMouth", "Guest", s.j("Body"));
  for (const Str& bubble : froth) s.bone(bubble, "Head", {0, J.head[0] - 0.02, J.head[1] + 0.05});
  return s;
}

/** The arms of a mantis: a thick thigh forward, a short shin up, and the club folded down under it with its spike. */
void clubs(Kit& k) {
  Flesh& f = k.flesh;
  CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerJoints::Arms& J = *info.joints.arms;
  k.sides([&](int s, const Str& side) {
    const auto at = [&](int i) { return Vec3(J.at[i][0] * s, J.at[i][1], J.at[i][2]); };
    const double c = J.size[s > 0 ? 0 : 1], r = 0.043 * c;
    const Vec3 a = at(0), b = at(1), w = at(2), way = at(4).sub(w), club = w.clone().addScaledVector(way, 0.78 * c);
    const auto off = [&](double y, double z) { return club.clone().add(Vec3(0, y * r, z * r)).toArray(); };
    info.claws[s > 0 ? 0 : 1] = CrawlerInfo::Claw{club.clone().add(Vec3(0, -r * 0.6, 0)).sub(w), r * 1.05};
    f.limb("arm" + side, 0.012, [&] {
      f.tube({.part = "arm", .bones = {side + "Arm"}, .keys = {{a.clone().lerp(b, -0.1).toArray(), {0.018, 0.022}}, {a.clone().lerp(b, 0.45).toArray(), {0.025, 0.034}}, {a.clone().lerp(b, 0.85).toArray(), {0.024, 0.03}}, {b.clone().lerp(a, -0.04).toArray(), 0.02}}, .k = 0.01});
      f.tube({.part = "forearm", .bones = {side + "Forearm"}, .keys = {{b.toArray(), 0.0185}, {b.clone().lerp(w, 0.55).toArray(), 0.0235}, {w.toArray(), 0.019}}, .k = 0.01});
    });
    f.limb("claw" + side, 0.008, [&] {
      f.tube({.part = "palm", .bones = {side + "Claw"}, .keys = {{w.clone().addScaledVector(way, -0.06).toArray(), 0.018}, {w.clone().addScaledVector(way, 0.4 * c).toArray(), {0.0165, 0.02}}, {club.toArray(), {0.02, 0.024}}}, .k = 0.01});
      f.ball({.part = "club", .bone = side + "Claw", .at = club.toArray(), .r = {r * 0.86, r, r * 0.96}, .k = 0.012});
      f.ball({.part = "club", .bone = side + "Claw", .at = club.clone().add(Vec3(0, -r * 0.35, r * 0.4)).toArray(), .r = r * 0.66, .k = 0.012});
    });
    // the spike lies up along the back of it
    f.limb("finger" + side, 0.006, [&] { f.tube({.part = "finger", .bones = {side + "Finger"}, .keys = {{club.clone().add(Vec3(0, -r * 0.4, -r * 0.7)).toArray(), 0.0125}, {club.clone().add(Vec3(0, r * 0.8, -r * 1.3)).toArray(), 0.0095}, {club.clone().add(Vec3(0, r * 1.9, -r * 1.05)).toArray(), thick(k, 0.005)}}, .k = 0.006}); });
  });
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Shape& sh = shapeOf(k.traits);
  const Arms arms = sh.arms;
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const double W = sh.W, H = sh.H, zf = sh.zf, zb = sh.zb, eye = sh.eye, y = J.body[0], st = k.b("stout"), nose = k.b("nose");
  f.cell = 0.0112;
  // the shield over head and breast in one, higher than wide
  const auto at = [&](double v, double w, double u, double d) { return TubeKey{{0, y, lerp(zb, zf, v)}, {w * W, u * H, d * H}}; };
  f.tube({.part = "shell", .bones = {"Body", "Head"}, .keys = {at(0, 0.94, 0.94, 0.72), at(0.3, 1.06, 1.05, 0.88), at(0.64, 1, 1, 0.86), at(0.86, 0.82, 0.8, 0.7), at(1, 0.52, 0.5, 0.44)}, .k = 0.012, .e = 2.25, .cap = 0.35});
  // its lower edge comes down over the roots of the legs
  f.both([&] { f.ball({.part = "shell", .bone = "Body", .at = {W * 0.72, y - H * 0.42, lerp(zb, zf, 0.34)}, .r = {0.022, H * 0.46, 0.44 * (zf - zb)}, .k = 0.02}); });
  const double g = lerp(zb, zf, 0.6);
  f.both([&] {
    f.crease({{0, y + H * 1.05, g - 0.06}, {W * 0.66, y + H * 0.74, g - 0.03}, {W * 1.05, y + H * 0.1, g + 0.03}, {W * 0.98, y - H * 0.4, g + 0.075}}, 0.011, 0.011, "shell");
    f.crease({{W * 1.02, y + H * 0.1, g + 0.03}, {W * 1.02, y + H * 0.18, g - 0.06}, {W * 0.98, y + H * 0.22, zb + 0.02}}, 0.01, 0.0042, "shell");
  });
  if (nose > 0.05) {
    const double z0 = lerp(zb, zf, 0.62), l = 0.13 * nose, u = y + H * 0.86;
    f.tube({.part = "beak", .bones = {"Head"}, .keys = {{{0, u - 0.012, z0}, {0.016, 0.026}}, {{0, u + 0.002, zf - 0.02}, {0.0135, 0.021}}, {{0, u + 0.004 + 0.05 * l, zf + l * 0.5}, {thick(k, 0.009), 0.0125}}, {{0, u + 0.22 * l, zf + l}, thick(k, 0.005)}}, .k = 0.016});
  }
  f.ball({.part = "face", .bone = "Head", .at = {0, y - H * 0.18, zf - 0.02}, .r = {W * 0.62, H * 0.42, 0.04}, .k = 0.016});
  // the rings of its tail, each under the one before it, with a lobe down either side; the second one's lies over both its neighbours
  const List<Ring> R = ringsOf(k);
  for (int i = RINGS - 1; i >= 0; i--) {
    const Ring& r = R[i];
    const Str part = "ring" + std::to_string(i);
    const double long_ = r.a.distanceTo(r.c);
    const auto P = [&](double v, double u = 0, double x = 0) { return r.a.clone().lerp(r.c, v).addScaledVector(r.up, u).add(Vec3(x, 0, 0)).toArray(); };
    f.tube({.part = part, .bones = {r.bone}, .keys = {{P(-0.16), {r.w * 0.9, r.h * 0.88, r.h * 0.6}}, {P(0.74), {r.w * 1.06, r.h * 1.06, r.h * 0.68}}, {P(1.12), {r.w * 0.94, r.h * 0.9, r.h * 0.6}}}, .k = 0.003, .e = 2.3, .cap = 0.3});
    if (i < RINGS - 1) f.both([&] { f.ball({.part = part, .bone = r.bone, .at = P(0.42, -r.h * 0.66, r.w * 0.8), .r = {0.0165, r.h * (i == 1 ? 0.62 : 0.5), long_ * (i == 1 ? 0.82 : 0.6)}, .k = 0.009, .turn = {atan2(r.back.y, -r.back.z) / DEG, 0, 0}}); });
  }
  // the fan: the pointed plate in the middle and two blades to either side
  const Vec3 end = R[RINGS - 1].c;
  const double lean = (sh.tilt * 0.3 - 4) * DEG;
  const List<Blade> blades = bladesOf(k);
  for (int n = 0; n < int(blades.size()); n++) {
    const Blade& l = blades[n];
    const double a = l.way * DEG, fall = n * 0.16;
    const Vec3 d = Vec3(sin(a) * cos(lean), sin(lean) - fall, -cos(a) * cos(lean)).normalize(), o = Vec3(l.x, end.y, end.z).addScaledVector(d, -0.02);
    const auto key = [&](double v, double w, double h) { return TubeKey{o.clone().addScaledVector(d, v * (l.long_ + 0.02)).toArray(), {max(0.011, l.w * w), h}}; };
    const auto draw = [&] {
      f.tube({.part = n ? "fan" : "telson", .bones = {l.bone}, .keys = n ? List<TubeKey>{key(0, 0.4, 0.013), key(0.5, 0.95, 0.011), key(0.82, 0.98, 0.0095), key(1, 0.7, 0.008)} : List<TubeKey>{key(0, 0.85, 0.017), key(0.5, 0.75, 0.014), key(1, 0.3, 0.0085)}, .k = 0.006, .side = {cos(a), -0.4 * n, sin(a)}, .e = 2, .cap = 0.5});
    };
    if (n) f.both([&] { f.limb("fan" + std::to_string(n), 0.003, draw); });
    else draw();
  }
  // small legs at its mouth, and the flat blades beside its feelers
  const V3 h0 = J.jaws[0], h1 = J.jaws[1], s = J.stalk[0], e = J.eye;
  f.both([&] {
    f.limb("jaw", 0.005, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{{h0[0], h0[1] + 0.012, h0[2]}, 0.013}, {{h0[0] + 0.004, h0[1] - 0.03, h0[2] + 0.02}, 0.0125}, {{h1[0] + 0.004, h1[1] + 0.004, h1[2] - 0.02}, 0.011}, {h1, thick(k, 0.007)}}, .k = 0.004}); });
    const double l = arms == Arms::clubs ? 0.17 : 0.115, w = arms == Arms::clubs ? 0.037 : 0.026;
    f.limb("blade", 0.006, [&] { f.tube({.part = "blade", .bones = {"Head"}, .keys = {{{W * 0.46, y - H * 0.18, zf - 0.03}, {w * 0.55, 0.011}}, {{W * 0.46 + 0.35 * l * 0.55, y - H * 0.18, zf - 0.03 + l * 0.6}, {w, 0.0105}}, {{W * 0.46 + 0.4 * l, y - H * 0.16, zf - 0.03 + l * 1.1}, {w * 0.72, 0.009}}}, .k = 0.006, .side = {1, 0.12, -0.35}}); });
    const auto on = [&](double v, double back = 0) { return V3{lerp(s[0], e[0], v), lerp(s[1], e[1], v), lerp(s[2], e[2], v) - back}; };
    f.limb("stalk", 0.008, [&] { f.tube({.part = "stalk", .bones = {"LeftStalk"}, .keys = {{{s[0] * 0.8, s[1], s[2] - 0.012}, thick(k, 0.019)}, {on(0.5), thick(k, min(0.02, eye * 0.5))}, {on(0.88, eye * 0.2), thick(k, eye * 0.66)}}, .k = 0.006}); });
  });
  legs(k, [&](int i) {
    LegLook look = LEGS().crab.by(0.0148 * st * V4{1.05, 1, 1, 1.05}[i]);
    look.flat = 0.85, look.bow = -0.02, look.coxa = 1.15;
    return look;
  });
  if (arms == Arms::clubs) return clubs(k);
  const double r = 0.0145 * st;
  pincers(k, [&](std::string_view side) -> PincerLook {
    if (arms == Arms::small) return {.arm = r, .fore = r * 1.05, .palm = {0.026, 0.033}, .finger = 0.5, .bow = 0.12};
    if (arms == Arms::long_) return {.arm = r * 1.05, .fore = r * 1.3, .palm = {0.026, 0.036}, .finger = 0.5, .bow = 0.14};
    if (arms == Arms::leaf) return {.arm = r * 1.05, .fore = r * 1.3, .palm = {0.018, 0.078}, .finger = 0.34, .bow = 0.3};
    const bool big = sh.sizes[side == "Left" ? 0 : 1] > 1;
    return {.arm = big ? 0.027 : r, .fore = big ? 0.034 : r * 1.1, .palm = {0.036, 0.047}, .finger = 0.42, .bow = 0.12};
  });
}

/** A band across: 1 within `half` of `at`. */
double hoop(double v, double at, double half, double wild = 0) { return 1 - edge(abs(v - at + wild), half, 0.012); }
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const double seed = t.seed, n = noise(p.x, p.y, p.z, 0.05, seed), ax = abs(p.x), top = edge(p.ny, -0.2, 0.35), W = shapeOf(t).W;
  const RGB &shellC = c["shell"], &light = c["light"], &dark = c["dark"], &mark = c["mark"], &accent = c["accent"], &legsC = c["legs"];
  const std::string_view part = p.part;
  const Str& pat = t.pattern;
  const LegPart* l = legOf(p);
  // (which ring of the tail it is on, or -1)
  const int ring = startsWith(part, "ring") ? part[4] - '0' : -1;
  const bool shell = part == "shell", telson = part == "telson", beak = part == "beak", back = ring >= 0 || shell || beak || telson, fan = part == "fan", blade = part == "blade", palm = part == "palm", finger = part == "finger";
  const bool arm = part == "arm" || part == "forearm" || palm || finger || part == "club", out = l && l->piece != "coxa" && ax > W * 1.02;
  const auto line = [&](double from, double to = 0.85) { return ring >= 0 ? edge(p.s, from, 0.02) * (1 - edge(p.s, to, 0.02)) : 0; };
  const auto blot = [&](double size, double more = 0) { return cloud(p.x, p.y, p.z, size, seed + more); };
  if (p.on == "paddle") {
    p.set(c["paddle"]).mix(legsC, 0.5 * edge(n, 0.5, 0.2));
    if (pat == "reef") p.mix(accent, 0.8 * edge(blot(0.05), 0.55, 0.05));
    p.tone(0.95 + 0.1 * n);
    return;
  }
  if (l && ax < W * 0.98) p.set(legsC).mix(light, 0.3);
  else if (l) p.set(legsC).mix(light, 0.35 * p.under(-35, 30)).mix(c["tips"], 0.8 * (l->piece == "foot" ? edge(p.s, 0.72, 0.1) : 0));
  else if (arm) p.set(c["claws"]).mix(light, 0.35 * p.under(-30, 30)).mix(c["tips"], finger ? edge(p.s, 0.45, 0.1) : 0);
  else if (fan) p.set(c["fan"]);
  else if (blade) p.set(c["fan"]).mix(light, 0.25);
  else if (part == "jaw" || part == "face" || part == "stalk") p.set(legsC).mix(shellC, part == "stalk" ? 0.5 : 0.25);
  else p.set(shellC);
  if (back && ring < 5) p.mix(light, 0.85 * (1 - edge(p.ny, -0.35, 0.25)));
  if (pat == "skunk") {
    if (back) p.set(shellC).mix(light, ring > 4 || telson || beak ? 0 : 1 - edge(p.round, 36 + 14 * n, 5) * edge(p.ny, 0.24 + 0.12 * n, 0.07)).mix(mark, 1 - edge(ax, 0.0125 + 0.004 * n, 0.003));
    if (fan) p.mix(mark, max(edge(p.s, 0.74, 0.04), 1 - edge(cells(p.x, p.y, p.z, 0.05, seed, 0.3).d, 0.22, 0.05)));
  } else if (pat == "bands") {
    // red and white by the ring; the shield red behind the eyes, white, and red again
    const double v = shell ? hoop(p.z, 0.1, 0.055, 0.02 * (n - 0.5)) + hoop(p.z, -0.055, 0.04, 0.02 * (n - 0.5)) : ring >= 0 ? (ring % 2 ? 1 : 0) * line(0.24, 0.84) : telson ? edge(p.s, 0.4, 0.05) : 0;
    if (back) p.mix(mark, clamp(v, 0, 1));
    if (out) p.mix(mark, l->piece == "femur" ? edge(p.s, 0.45, 0.03) : edge(p.s, 0.3, 0.03) * (1 - edge(p.s, 0.66, 0.03)));
    if (arm) p.mix(mark, palm ? edge(p.s, 0.12, 0.03) * (1 - edge(p.s, 0.42, 0.03)) : finger ? edge(p.s, 0.6, 0.04) : edge(p.s, 0.35, 0.03) * (1 - edge(p.s, 0.75, 0.03))).mix(accent, palm ? 0.8 * edge(p.s, 0.42, 0.02) * (1 - edge(p.s, 0.5, 0.02)) : 0);
    if (fan) p.mix(mark, edge(p.s, 0.35, 0.04) * (1 - edge(p.s, 0.75, 0.04)));
    if (beak) p.mix(mark, edge(p.s, 0.35, 0.05));
  } else if (pat == "tiger") {
    const double w = 0.12 * (n - 0.5);
    if (ring >= 0) p.mix(dark, 0.88 * line(0.42 + w, 0.72) * edge(p.ny, -0.75, 0.3)).mix(accent, 0.85 * line(0.735, 0.83));
    if (shell) { const double z = p.z + 0.35 * (p.y - 0.28); p.mix(dark, 0.85 * top * clamp(hoop(z, 0.12, 0.022, 0.05 * w) + hoop(z, 0.035, 0.026, 0.05 * w) + hoop(z, -0.06, 0.024, 0.05 * w), 0, 1)); }
    if (beak) p.mix(mark, 0.7 * edge(p.s, 0.4, 0.1));
    if (out) p.mix(accent, 0.85 * edge(p.s, 0.4, 0.03) * (1 - edge(p.s, 0.68, 0.03)));
    if (fan) p.mix(dark, 0.7 * (1 - edge(p.s, 0.45, 0.06))).mix(accent, 0.9 * hoop(p.s, 0.56, 0.06)).mix(mark, 0.85 * edge(p.s, 0.68, 0.05));
    if (arm) p.mix(accent, 0.8 * hoop(p.s, 0.45, 0.16));
  } else if (pat == "reef") {
    // green going to olive, a red and a blue line at the edge of each ring, eyes of blue on the shield, spots on the arms
    if (back) p.mix(dark, 0.35 * edge(blot(0.08), 0.55, 0.06) * top).mix(light, 0.35 * edge(blot(0.05, 4), 0.6, 0.05) * top);
    if (ring >= 0) p.mix(mark, line(0.62, 0.74) * edge(p.ny, -0.7, 0.2)).mix(accent, line(0.74, 0.84) * edge(p.ny, -0.7, 0.2));
    if (ring >= 4 || telson) { const double d = cells(p.x, p.y, p.z, 0.05, seed, 0.6).d; p.mix(accent, 0.9 * (1 - edge(d, 0.36, 0.05))).mix(light, 1 - edge(d, 0.18, 0.04)); }
    if (shell) { const double d = cells(p.x, p.y, p.z, 0.062, seed + 2, 0.7).d, low = 1 - edge(p.y, 0.31, 0.02); p.mix(mark, 0.95 * low * (1 - edge(d, 0.4, 0.05))).mix(light, low * (1 - edge(d, 0.24, 0.04))); }
    if (part == "arm" || part == "forearm") { const double d = cells(p.x, p.y, p.z, 0.036, seed, 0.6).d; p.set(legsC).mix(light, 0.95 * (1 - edge(d, 0.3, 0.06))).mix(dark, 0.7 * edge(d, 0.3, 0.03) * (1 - edge(d, 0.38, 0.03))); }
    if (fan) p.mix(dark, 0.5 * (1 - edge(p.s, 0.3, 0.1))).mix(mark, edge(p.s, 0.72, 0.03)).mix(light, edge(p.s, 0.86, 0.03)).mix(light, 0.9 * (1 - edge(cells(p.x, p.y, p.z, 0.05, seed, 0.4).d, 0.2, 0.04)));
    if (blade) p.set(mark).mix(light, edge(p.s, 0.75, 0.05)).mix(accent, 1 - edge(p.s, 0.3, 0.05));
    if (out) p.mix(accent, 0.8 * joints(p, 0.12));
  } else if (pat == "glass") {
    // what is in it shows: the gut along its back, a lunch, the muscles in their rows; dots of rust on top
    const double y = p.y - 0.285, inner = shell ? 1 - edge(hypot((p.z - 0.055) * 0.8, (y - 0.02) * 1.15), 0.05, 0.02) : 0;
    if (back) p.mix(light, 0.6 * edge(blot(0.09), 0.5, 0.1)).mix(accent, 0.75 * inner).mix(dark, 0.4 * inner * edge(blot(0.03), 0.55, 0.06)).mix(accent, 0.65 * (1 - edge(ax, 0.008, 0.004)) * (ring >= 0 ? 1 : 0));
    if (ring >= 0) p.mix(dark, 0.32 * (1 - edge(abs(mod(p.s * 2.2 + p.ny * 0.7, 0.5) - 0.25), 0.03, 0.03)) * (1 - top * 0.6));
    if (back || arm || l) p.mix(mark, 0.9 * (1 - edge(cells(p.x, p.y, p.z, 0.044, seed, 0.95).d, l || arm ? 0.12 : 0.15, 0.04)));
    if (l || arm) p.mix(mark, 0.75 * joints(p, 0.07));
    if (fan) p.mix(dark, 0.4 * edge(p.s, 0.86, 0.04)).mix(mark, 0.85 * hoop(p.s, 0.55, 0.05));
  } else if (pat == "dots") {
    if (back || arm || fan || blade) p.mix(mark, 0.92 * (1 - edge(cells(p.x, p.y, p.z, 0.036, seed, 0.95).d, 0.2 + 0.14 * n, 0.06))).mix(mark, 0.45 * edge(blot(0.09, 3), 0.6, 0.08) * top);
    if (shell) p.mix(accent, 0.8 * (1 - edge(hypot(p.z - 0.05, p.y - 0.27), 0.034, 0.014)));
    if (fan) p.mix(mark, 0.8 * edge(p.s, 0.8, 0.06));
  } else if (pat == "flowers") {
    // blots of rose with a rim of violet, a few with blue in them
    const Cell d = cells(p.x, p.y, p.z, l ? 0.05 : fan ? 0.06 : 0.082, seed, 0.75);
    const double w = 0.33 + 0.1 * (n - 0.5) + 0.05 * sin(d.id * 5), r = d.d;
    if (back || arm || fan || blade) p.mix(dark, 1 - edge(r, w + 0.055, 0.02)).mix(mark, 1 - edge(r, w, 0.02)).mix(accent, 0.85 * (sin(d.id * 12.9) > 0.1 ? 1 : 0) * (1 - edge(r, w * 0.42, 0.03)));
    if (out) p.mix(dark, 0.9 * hoop(p.s, 0.5, 0.21)).mix(accent, 0.9 * hoop(p.s, 0.5, 0.16));
  } else if (pat == "marbled") {
    if (back || fan || arm || blade) p.mix(dark, 0.6 * top * edge(blot(0.075), 0.56, 0.05)).mix(mark, 0.7 * top * edge(blot(0.06, 5), 0.6, 0.05));
    if (palm || finger) p.mix(dark, 0.7 * hoop(p.s, palm ? 0.46 : 0.3, 0.045, 0.03 * (n - 0.5))).mix(accent, 0.5 * edge(blot(0.05, 9), 0.58, 0.05));
    if (out) p.mix(dark, 0.6 * hoop(p.s, 0.5, 0.12));
    if (fan) p.mix(accent, 0.9 * edge(p.s, 0.82, 0.04));
  } else {
    if (back) p.mix(dark, 0.4 * edge(p.ny, 0.45 + 0.3 * (n - 0.5), 0.1)).mix(light, 0.75 * edge(-p.ny, -0.12, 0.1)).mix(mark, 0.85 * edge(p.ny, 0, 0.1) * (1 - edge(cells(p.x, p.y, p.z, 0.066, seed, 0.9).d, 0.17, 0.04)));
    if (fan) p.mix(light, 0.8 * edge(p.s, 0.76, 0.05));
  }
  // where each ring slides under the one before it: the same shadow on both, or the seam between them shows its teeth
  const bool clear = pat == "glass";
  if (ring >= 0) p.mix(dark, (clear ? 0.42 : 0.34) * max(edge(p.s, 0.86, 0.04), 1 - edge(p.s, 0.19, 0.05)));
  if (back || arm || l) p.mix(dark, (clear ? 0.05 : 0.16) * pits(p, 0.024, 0.18, seed));
  if (l) p.mix(dark, 0.25 * joints(p, 0.05));
  if (fan || blade || telson) p.mix(dark, 0.32 * (1 - edge(abs(mod(p.round, 90)), 5, 4)));
  if (p.on == "lid") p.set(pat == "bands" || pat == "flowers" ? mark : shellC).tone(1.06);
  if (p.on.empty()) p.on = "skin";
  p.tone(0.95 + 0.1 * n).mix({1, 1, 1}, (clear ? 0.85 : 0.6) * gloss(p, arm || l || clear ? 13 : 10));
}

/** Its swimming legs: a pair of leaves under each ring, a long one outside and a short one within. */
void paddles(Kit& k) {
  const double much = k.b("paddles");
  const List<Ring> rings = ringsOf(k);
  /** One leaf: how far out it hangs (in shares of the ring), its length and half width, how far back and out it leans. */
  struct Leaf { double x, len, w, lean, out; };
  for (int i = 0; i < RINGS - 1; i++) {
    const Ring& r = rings[i];
    const Skin skin = k.on("Paddle" + std::to_string(i + 1));
    const double l = 0.105 * much * std::array<double, 5>{0.95, 1, 1, 0.9, 0.76}[i];
    k.sides([&](int s) {
      for (const Leaf& f : {Leaf{0.74, l, 0.0225, 0.36, 0.34}, Leaf{0.3, l * 0.84, 0.017, 0.16, 0.06}}) {
        const Vec3 d = r.up.clone().multiplyScalar(-1).addScaledVector(r.back, f.lean).add(Vec3(f.out * s, 0, 0)).normalize(), root = r.a.clone().lerp(r.c, 0.5).addScaledVector(r.up, -r.h * 0.6).add(Vec3(f.x * r.w * s, 0, 0));
        Vec3 n = r.back.clone().addScaledVector(d, -d.dot(r.back)).normalize(), side = Vec3().crossVectors(d, n);
        // (turned to the side a good way, or nothing of them is seen from there)
        side.applyAxisAngle(d, 0.95 * s);
        n.applyAxisAngle(d, 0.95 * s);
        k.coat("paddle", [&](Sink& sink) {
          // (one place of the coat's texture for all of it: that has the strokes of hair)
          const size_t from = sink.uv.size();
          ball(sink, basis(side, d, n, root.clone().addScaledVector(d, f.len * 0.5)).multiply(Mat4().makeScale(f.w * sqrt(much), f.len * 0.56, 0.0052)), skin, {.rows = 9, .cols = k.n(12), .warp = [](Vec3& p) { p.x *= 0.72 + 0.4 * p.y; p.z += -0.9 * p.y * p.y; }});
          for (size_t e = from; e < sink.uv.size(); e++) sink.uv[e] = 0.03;
        });
      }
    });
  }
}
/** Lights along its side, as a krill has them: a small one under every ring, two at its breast. */
void lights(Kit& k) {
  const Shape& sh = shapeOf(k.traits);
  const double y = k.j("Body")[1];
  const List<Ring> rings = ringsOf(k);
  for (int i = 0; i < 5; i++) {
    const Ring& r = rings[i];
    k.sides([&](int s) { if (const Opt<Vec3> p = k.flesh.hit(r.a.clone().lerp(r.c, 0.5), r.up.clone().multiplyScalar(-0.35).add(Vec3(s, 0, 0)), 0.4, true)) k.bead("light", *p, 0.0115, k.on(r.bone), {.rows = 6, .cols = 9}); });
  }
  for (const double z : {0.0, 0.07}) k.sides([&](int s) { if (const Opt<Vec3> p = k.flesh.hit({0, y - sh.H * 0.1, z}, {s * sh.W, -sh.H * 0.4, 0}, 0.4, true)) k.bead("light", *p, 0.0125, k.on("Body"), {.rows = 6, .cols = 9}); });
}
/** A sea anemone in either claw: a stalk held by the fingers and a tuft of arms with a bud on each. */
void anemones(Kit& k) {
  k.sides([&](int s, const Str& side) {
    const Vec3 c = clawEdge(k, side, 0.72), up = Vec3(0.16 * s, 1, 0.34).normalize(), x = Vec3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = Vec3().crossVectors(x, up);
    const Skin skin = k.on(side + "Claw");
    const auto at = [&](double a, double r, double h) { return c.clone().addScaledVector(x, cos(a) * r).addScaledVector(z, sin(a) * r).addScaledVector(up, h); };
    k.cord("anemone", {at(0, 0, -0.034), at(0, 0, 0), at(0, 0, 0.036)}, [](double v) { return Girth(0.018 + 0.016 * v * v); }, skin, {.cols = 12});
    for (int i = 0; i < 26; i++) {
      const int ring = i < 5 ? 0 : i < 14 ? 1 : 2;
      const double a = i * 2.39996, e = V3{0.012, 0.042, 0.072}[ring] * (0.9 + 0.2 * sin(i * 7.3)), h = V3{0.1, 0.088, 0.058}[ring] * (0.92 + 0.16 * sin(i * 5.1));
      const Vec3 end = at(a + 0.25, e, 0.03 + h);
      k.cord("anemone", {at(a, 0.012 + 0.007 * ring, 0.03), at(a + 0.1, e * 0.62, 0.03 + h * 0.62), end}, Girth(0.0072, 0.0052), skin, {.cols = 5});
      k.bead("bud", end, 0.0098, skin, {.rows = 5, .cols = 7});
    }
  });
}

/** What is there in one clip only: the flash of a blow at either fist, froth before its mouth, and a fish that has come to be cleaned. */
void props(Kit& k) {
  const CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerJoints& J = info.joints;
  const bool clubs = shapeOf(k.traits).arms == Arms::clubs;
  const Str big = J.arms->size[1] > J.arms->size[0] ? "Right" : "Left";
  for (const Str bone : {"Pop", "Pop2"}) {
    const Str side = bone == "Pop" ? big : big == "Left" ? "Right" : "Left";
    const Vec3 o(k.j(bone)), tip = info.claws[side == "Left" ? 0 : 1]->tip, c = Vec3(k.j(side + "Claw")).add(tip).addScaledVector(tip.clone().normalize(), clubs ? 0.03 : 0.07);
    const Skin skin = k.on(bone);
    const auto at = [&](const Vec3& v) { return o.clone().addScaledVector(c.clone().add(v).sub(o), 1 / POP); };
    constexpr int n = 17;
    k.bead("flash", at(Vec3()), 0.034 / POP, skin, {.rows = 6, .cols = 9});
    for (int i = 0; i < n; i++) {
      const double y = 1 - (2.0 * i + 1) / n, r = sqrt(1 - y * y), a = i * 2.39996, l = i % 2 ? 0.075 : 0.125;
      const Vec3 d(cos(a) * r, y, sin(a) * r);
      k.spike("flash", {at(d.clone().multiplyScalar(0.012)), at(d.clone().multiplyScalar(l * 0.6)), at(d.clone().multiplyScalar(l))}, 0.0135 / POP, skin, {.cols = 4, .steps = 2});
      if (i % 3 == 0) k.bead("bubble", at(d.clone().multiplyScalar(0.13)), 0.014 / POP, skin, {.rows = 6, .cols = 8});
    }
  }
  const Vec3 m(k.j("Bubble1"));
  struct Bubble { const char* bone; Vec3 at; double r; };
  for (const Bubble& b : {Bubble{"Bubble1", {0.05, -0.02, 0.27}, 0.034}, Bubble{"Bubble2", {-0.055, -0.05, 0.25}, 0.04}, Bubble{"Bubble3", {0.0, 0.05, 0.29}, 0.028}}) {
    const double r = b.r;
    const Vec3 at = m.clone().add(b.at.clone().multiplyScalar(1 / FROTH));
    const Skin skin = k.on(b.bone);
    k.bead("froth", at, r / FROTH, skin, {.rows = 8, .cols = 11});
    k.bead("glint", at.clone().add(Vec3(-0.4 * r, 0.5 * r, 0.72 * r).multiplyScalar(1 / FROTH)), (r * 0.17) / FROTH, skin, {.rows = 4, .cols = 6});
  }
  // the customer: a round reef fish with thick lips, its eyes shut for pleasure, facing it
  constexpr double G = 1 / GUEST;
  const Vec3 o(k.j("Guest")), c(0, 0.07, J.arms->at[2][2] + info.claws[0]->tip.length() + 0.26);
  const Skin skin = k.on("Guest"), lip = k.on("GuestMouth");
  const auto g = [&](double x, double y, double z) { return o.clone().add(Vec3(x, y, z).add(c).multiplyScalar(1 / GUEST)); };
  const auto oval = [&](std::string_view channel, const Vec3& at, const V3& r, const BeadOptions& how, const Skin& on) { k.bead(channel, at, {r[0] * G, r[1] * G, r[2] * G}, on, how); };
  oval("guest", g(0, 0, 0), {0.115, 0.165, 0.235}, {.rows = 16, .cols = 24, .warp = [](Vec3& p) { const double v = p.z; p.y *= 1 - 0.3 * max(0.0, v) - 0.16 * max(0.0, -v); p.x *= 1 - 0.45 * max(0.0, v); }}, skin);
  oval("guestFin", g(0, 0.01, 0.285), {0.012, 0.13, 0.075}, {.rows = 9, .cols = 12, .warp = [](Vec3& p) { p.y *= 0.42 + 0.62 * (p.z * 0.5 + 0.5); p.z += 0.42 * abs(p.y) * abs(p.y); }}, skin);
  oval("guestFin", g(0, 0.15, 0.05), {0.012, 0.07, 0.13}, {.rows = 8, .cols = 14, .turn = {10, 0, 0}}, skin);
  oval("guestFin", g(0, -0.145, 0.08), {0.011, 0.05, 0.07}, {.rows = 7, .cols = 10, .turn = {-24, 0, 0}}, skin);
  for (const int s : {1, -1}) {
    oval("guestFin", g(0.125 * s, -0.035, 0.03), {0.012, 0.045, 0.07}, {.rows = 7, .cols = 10, .turn = {22, 34 * s, 0}}, skin);
    // an eye shut so that it smiles, a cheek, two bars down its side
    k.cord("pupil", filled(7, [&](int i) { const double q = lerp(0.25, PI - 0.25, i / 6.0); return g((0.094 + 0.006 * sin(q)) * s, 0.048 + 0.026 * sin(q), -0.115 + 0.034 * cos(q)); }), Girth(0.0062 * G, 0.0062 * G), skin, {.cols = 5});
    for (const V3& bar : {V3{-0.02, 0.105, 0.117}, V3{0.09, 0.09, 0.102}}) k.cord("guestBar", filled(7, [&](int i) { const double q = lerp(-1, 1, i / 6.0); return g(bar[2] * sqrt(1 - 0.62 * q * q) * s, q * bar[1], bar[0] + 0.02 * q * q); }), Girth(0.004 * G, 0.013 * G), skin, {.cols = 6, .up = Vec3(s, 0, 0)});
  }
  k.cord("guestLip", loop(16, [&](double a) { return g(cos(a) * 0.036, -0.018 + sin(a) * 0.036 * 0.92, -0.222); }), 0.0165 * G, lip, {.closed = true, .cols = 8, .caps = false});
  oval("pupil", g(0, -0.018, -0.216), {0.034, 0.031, 0.008}, {.rows = 6, .cols = 12}, lip);
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Shape& sh = shapeOf(t);
  const Arms arms = sh.arms;
  CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerJoints& J = info.joints;
  const double H = sh.H, zf = sh.zf, y = J.body[0], f = k.b("feelers"), nose = k.b("nose");
  const bool mantis = arms == Arms::clubs;
  k.eye({.at = J.eye, .r = sh.eye / (1 + 0.12 * t.toon), .dir = mantis ? V3{0.5, 0.1, 1} : V3{0.62, 0.12, 1}, .iris = 0.72, .pupil = mantis ? 0.42 : 0.64, .shape = mantis ? "bar" : "round", .lid = 8, .rim = 0.12, .glint = 0.28});
  feelers(k, "feeler", {0.0105, 0.0045}, {.pieces = toInt(round(10 + 6 * f)), .other = t.pattern == "bands" || t.pattern == "tiger" ? "band" : "", .knob = 0.22});
  // the small feelers, two whips on each root
  const List<V3>& pp = J.palps;
  k.sides([&](int s, const Str& side) {
    const auto m = [&](const V3& p, double x = 0, double u = 0, double z = 0) { return Vec3((p[0] + x) * s, p[1] + u, p[2] + z); };
    const SkinOpt skin = SkinAt(k.chain({side + "Palp1", side + "Palp2"}));
    if (arms == Arms::leaf) {
      k.cord("whisker", {m(pp[0]), m(pp[1])}, 0.008, skin, {.cols = 6});
      k.cord("whisker", {m(pp[1]), m(pp[1], 0.012, 0.03, 0.03), m(pp[1], 0.02, 0.09, 0.05)}, [](double v) { return Girth(0.008 + 0.03 * sin(PI * min(1.0, v * 0.86 + 0.1)), 0.006); }, skin, {.cols = 10, .up = Vec3(0.3 * s, 0.4, 1)});
    } else {
      k.cord("whisker", {m(pp[0]), m(pp[1], -0.004, 0, -0.02)}, Girth(0.011, 0.0095), skin, {.cols = 6});
      for (const int g : {1, -1}) k.cord("whisker", {m(pp[1], -0.004, 0, -0.02), m(pp[1], 0.012 * g, 0.012 * g, 0.03), m(pp[2], 0.03 * f * g, g > 0 ? 0.02 : -0.07 * f, g > 0 ? -0.02 : 0.03)}, [](double v) { return Girth(lerp(0.0072, 0.004, v)); }, skin, {.cols = 5});
    }
  });
  // the saw on its beak
  if (nose > 0.35 && k.opt("beak") != "plain") {
    const int n = toInt(round(4 + 3 * nose));
    for (int i = 0; i < n; i++) {
      const double z = lerp(zf - 0.075, zf + 0.13 * nose * 0.78, double(i) / (n - 1));
      if (const Opt<Vec3> q = k.flesh.hit({0, y + H * 0.7, z}, {0, 1, 0}, 0.4, true)) k.spike("thorn", {q->clone().add(Vec3(0, -0.006, -0.004)), q->clone().add(Vec3(0, 0.011, 0.004)), q->clone().add(Vec3(0, 0.017, 0.015))}, 0.0062, k.on("Head"), {.cols = 5, .steps = 3});
    }
  }
  paddles(k);
  if (arms == Arms::snapper || arms == Arms::long_) for (const Str side : {"Left", "Right"}) {
    const double z = sh.sizes[side == "Left" ? 0 : 1];
    const int n = z > 1 ? 4 : 3;
    for (int i = 0; i < n; i++) k.bead("nip", clawEdge(k, side, lerp(0.25, 0.8, double(i) / (n - 1))), 0.0062 * z * (i % 2 ? 0.8 : 1.1), k.on(side + "Claw"), {.rows = 4, .cols = 6});
  }
  tips(k, 0.012, 0.0042, "thorn");
  if (k.opt("fringe") == "feathered") bristles(k, [](const ShagAt& p) { return (startsWith(p.part, "tibia") || startsWith(p.part, "foot") || startsWith(p.part, "jaw")) && p.n.z * 0.6 + p.n.y * -0.5 > 0.1 ? 1 : 0; }, {.len = 0.045, .wide = 0.0022, .gap = 0.0135, .rise = 0.85, .droop = 0, .sink = "whisker"});
  if (k.opt("lights") == "glowing") lights(k);
  if (k.opt("held") == "anemones" && !mantis) anemones(k);
  k.anchor("hat", {.bone = "Head", .at = k.flesh.hit({0, y, lerp(-0.1, zf, 0.7)}, {0, 1, 0}, 1, true).value_or(Vec3(0, y + H, 0.1)), .up = {0, 1, 0.05}, .r = 0.085 * k.b("thick")});
  // (its nose is the end of its beak; and what is held in the mouth is measured there, not across to its arms)
  if (nose > 0.35) k.anchor("nose", {.bone = "Head", .at = {0, y + H * 0.86 + 0.026 * nose, zf + 0.12 * nose}, .up = {0, 0.3, 1}, .r = 0.03});
  else k.anchor("nose", {.bone = "Head", .at = {0, y - H * 0.05, zf + 0.022}, .up = {0, 0.3, 1}, .r = 0.034});
  k.anchor("trunkHold", {.bone = "Head", .at = {0, y - H * 0.6, zf + 0.035}, .r = 0.023});
  places(k, {.neck = PlacesOptions::Neck{{y, lerp(-0.1, zf, 0.5)}, {0.12, 1}}, .saddle = YZ{y, -0.03}, .girth = YZ{y, 0}});
  // (the fan is a limb of its own: how low it is has to be said)
  const Vec3 end = ringsOf(k)[RINGS - 1].c;
  const double lean = sh.tilt * 0.3 - 4;
  const int bone = k.skel.index["Abdomen6"];
  const List<Blade> blades = bladesOf(k);
  for (int n = 0; n < int(blades.size()); n++) {
    const Blade& l = blades[n];
    for (const int s : {1, -1}) {
      if (n == 0 && s < 0) continue;
      for (const double v : {0.6, 1.0}) info.probes.push_back({Vec3((l.x + sin(l.way * DEG) * l.long_ * v) * s, end.y + (sin(lean * DEG) - n * 0.16) * l.long_ * v - 0.012, end.z - cos(l.way * DEG) * l.long_ * v), bone});
    }
  }
  props(k);
}

SpeciesDef shrimp() {
  const auto none = [](OwnClips clips, std::initializer_list<const char*> without) { for (const char* name : without) clips[name] = std::nullopt; return clips; };
  const OwnClips own = clips();
  return {
    .id = "shrimp",
    .label = "Shrimp",
    .about = "A humped back, a fan for a tail and more legs than it can count: cleaners with white feelers, a mantis with a punch, one with a claw like a pistol, prawns, krill, and a boxer with two anemones.",
    .group = "water",
    .plan = "crawler",
    .scale = 0.17,
    .sliders = {
      {"long", {"Length of the tail", 0.65, 1.5}},
      {"thick", {"Stoutness", 0.7, 1.45}},
      {"wide", {"Width", 0.7, 1.6}},
      {"arch", {"Hump of the back", 0, 1.5}},
      {"rear", {"Width of the tail", 0.7, 2.4}},
      {"head", {"Head and shield", 0.7, 1.4}},
      {"nose", {"Beak between the eyes", 0, 2.2}},
      {"eyes", {"Eyes", 0.55, 1.7}},
      {"stalks", {"Eye stalks", 0.5, 2.4}},
      {"feelers", {"Feelers", 0.35, 1.8}},
      {"claws", {"Claws", 0.6, 1.6}},
      {"reach", {"Length of the arms", 0.7, 1.6}},
      {"legs", {"Legs", 0.75, 1.5}},
      {"stout", {"Stoutness of the legs", 0.7, 1.8}},
      {"paddles", {"Swimming legs", 0.4, 1.8}},
      {"fan", {"Fan of the tail", 0.6, 1.7}},
    },
    .options = {
      {"arms", {"Arms", {"small", "snapper", "clubs", "long", "leaf"}}},
      {"hand", {"The big claw", {"left", "right"}}},
      {"held", {"In its claws", {"nothing", "anemones"}}},
      {"beak", {"Its beak", {"saw", "plain"}}},
      {"lights", {"Lights", {"none", "glowing"}}},
      {"fringe", {"Legs", {"bare", "feathered"}}},
    },
    .patterns = {"skunk", "plain", "bands", "tiger", "reef", "glass", "dots", "flowers", "marbled"},
    .colors = {{"shell", "#d8402f"}, {"light", "#f3c877"}, {"dark", "#7a1f1c"}, {"mark", "#fbf4ea"}, {"accent", "#fbf4ea"}, {"legs", "#f0c070"}, {"claws", "#f3d7a0"}, {"tips", "#fbf4ea"}, {"eyes", "#3a2430"}, {"feeler", "#fdfaf2"}, {"fan", "#d8402f"}, {"paddle", "#f4d9a4"}},
    .breeds = {
      {"cleaner", {.label = "Cleaner shrimp", .about = "Red, with a white stripe down its back and the longest white feelers in the reef. It keeps a shop, and fishes queue at it.", .body = {{"feelers", 1.35}, {"legs", 1.08}}, .options = {{"arms", "small"}}, .pattern = "skunk", .clips = none({}, {"Punch", "SnapClaw", "Box"})}},
      {"mantis", {.label = "Mantis shrimp", .about = "Every colour there is and four that only it can see. Under its chin are two clubs that hit like bullets.", .size = 1.6, .body = {{"arch", 0.14}, {"rear", 2.05}, {"wide", 1.25}, {"thick", 0.98}, {"head", 0.84}, {"nose", 0.12}, {"eyes", 1.12}, {"stalks", 2}, {"feelers", 0.62}, {"claws", 1.25}, {"legs", 0.82}, {"stout", 1.25}, {"paddles", 1.05}, {"fan", 1.15}, {"long", 1.08}}, .options = {{"arms", "clubs"}, {"beak", "plain"}}, .pattern = "reef", .colors = {{"shell", "#2f9468"}, {"light", "#f0cf62"}, {"dark", "#143c3c"}, {"mark", "#ee5a2c"}, {"accent", "#3b7fe0"}, {"legs", "#ee7f38"}, {"claws", "#e23b2e"}, {"tips", "#ffe08a"}, {"eyes", "#c0508a"}, {"feeler", "#ff8a4a"}, {"fan", "#2a62c8"}, {"paddle", "#f2556a"}}, .clips = none(MANTIS(), {"SnapClaw", "CleanCustomer"})}},
      {"glass", {.label = "Glass shrimp", .about = "One can see through it, and what it had for lunch. It is easier to find by its shadow.", .size = 0.7, .body = {{"thick", 0.86}, {"wide", 0.9}, {"nose", 1.35}, {"legs", 1.15}, {"stout", 0.72}, {"arch", 1.12}, {"eyes", 0.95}, {"stalks", 1.25}, {"reach", 1.25}, {"claws", 0.8}, {"feelers", 1.1}}, .options = {{"arms", "small"}}, .pattern = "glass", .colors = {{"shell", "#bfe0e6"}, {"light", "#e8f6f4"}, {"dark", "#3f7f94"}, {"mark", "#e88a4a"}, {"accent", "#6b8f3e"}, {"legs", "#cfe8ec"}, {"claws", "#d6eef0"}, {"tips", "#f0b05a"}, {"eyes", "#20242c"}, {"feeler", "#e4f4f6"}, {"fan", "#c8e6ea"}, {"paddle", "#dcf0f0"}}, .clips = none({}, {"Punch", "SnapClaw", "Box"})}},
      {"pistol", {.label = "Pistol shrimp", .about = "One claw is as big as half of it. When that shuts, the sea goes off like a shot, and whoever was near it lies on his back.", .size = 0.9, .body = {{"thick", 1.12}, {"wide", 1.15}, {"head", 1.05}, {"nose", 0.42}, {"eyes", 0.8}, {"stalks", 0.6}, {"legs", 0.92}, {"stout", 1.3}, {"arch", 0.78}, {"feelers", 0.95}, {"rear", 1.15}}, .options = {{"arms", "snapper"}, {"beak", "plain"}}, .pattern = "marbled", .colors = {{"shell", "#8a9a4c"}, {"light", "#eadfa4"}, {"dark", "#3f4a26"}, {"mark", "#c9c47a"}, {"accent", "#e8a03c"}, {"legs", "#d9a45a"}, {"claws", "#e07a34"}, {"tips", "#f7e6b4"}, {"eyes", "#2a2420"}, {"feeler", "#f0924a"}, {"fan", "#6d8240"}, {"paddle", "#e9c98a"}}, .clips = none({}, {"Punch", "CleanCustomer"})}},
      {"tiger", {.label = "Tiger prawn", .about = "The big one with stripes: a saw on its forehead, a tail that is all muscle, and feelers it could tie a bow in.", .size = 2, .body = {{"long", 1.28}, {"thick", 1.12}, {"nose", 1.95}, {"feelers", 1.7}, {"paddles", 1.35}, {"fan", 1.18}, {"arch", 1.12}, {"legs", 0.98}, {"eyes", 0.98}, {"stalks", 1.2}, {"stout", 1.05}}, .options = {{"arms", "small"}}, .pattern = "tiger", .colors = {{"shell", "#b9ad8c"}, {"light", "#ece2c0"}, {"dark", "#3b3a48"}, {"mark", "#d9573a"}, {"accent", "#e8c25a"}, {"legs", "#d8674a"}, {"claws", "#cf8a5a"}, {"tips", "#f4e2b4"}, {"eyes", "#241f26"}, {"feeler", "#e2593c"}, {"fan", "#8a4a5a"}, {"paddle", "#e87a4e"}}, .clips = none({}, {"Punch", "SnapClaw", "CleanCustomer"})}},
      {"krill", {.label = "Krill", .about = "Never alone: it is one of four hundred million million. Lamps along its sides, feathers on its legs, and always on the way.", .size = 0.5, .body = {{"thick", 0.76}, {"long", 1.12}, {"head", 0.9}, {"nose", 0.4}, {"eyes", 1.4}, {"stalks", 0.8}, {"legs", 0.95}, {"stout", 0.72}, {"claws", 0.6}, {"paddles", 1.7}, {"fan", 1}, {"feelers", 0.75}, {"arch", 0.72}}, .options = {{"arms", "small"}, {"beak", "plain"}, {"lights", "glowing"}, {"fringe", "feathered"}}, .pattern = "dots", .colors = {{"shell", "#f6b8a0"}, {"light", "#fbe3d2"}, {"dark", "#c23a2c"}, {"mark", "#e2452f"}, {"accent", "#7fae4a"}, {"legs", "#f7a88c"}, {"claws", "#f7b8a0"}, {"tips", "#e2452f"}, {"eyes", "#15131a"}, {"feeler", "#f2674e"}, {"fan", "#ee7a62"}, {"paddle", "#fbd0bc"}}, .clips = none(KRILL(), {"Punch", "SnapClaw", "Box", "CleanCustomer"})}},
      {"boxer", {.label = "Boxer shrimp", .about = "Striped like a barber's pole, with a sea anemone in each fist. The anemones sting. It is not known what they think of it.", .size = 0.95, .body = {{"feelers", 1.4}, {"thick", 0.95}, {"claws", 1.05}, {"reach", 1.12}, {"legs", 1.12}, {"nose", 0.85}, {"arch", 1.1}, {"stout", 0.95}}, .options = {{"arms", "long"}, {"held", "anemones"}}, .pattern = "bands", .colors = {{"shell", "#fbf2ea"}, {"light", "#fbf2ea"}, {"dark", "#7c1b22"}, {"mark", "#d5272e"}, {"accent", "#7a4fb0"}, {"legs", "#fbeee4"}, {"claws", "#fbf2ea"}, {"tips", "#d5272e"}, {"eyes", "#2a1c24"}, {"feeler", "#fffaf4"}, {"fan", "#fbf2ea"}, {"paddle", "#f4a6a0"}}, .clips = BOXER()}},
      {"harlequin", {.label = "Harlequin shrimp", .about = "Painted like china, with claws like two plates. It eats nothing but starfish, and starts at the toes.", .size = 0.75, .body = {{"thick", 1.08}, {"wide", 1.1}, {"long", 0.86}, {"head", 1.02}, {"nose", 0.75}, {"feelers", 0.55}, {"eyes", 0.95}, {"stalks", 1.3}, {"stout", 1.35}, {"arch", 1.25}, {"fan", 0.95}, {"claws", 1.1}}, .options = {{"arms", "leaf"}, {"beak", "plain"}}, .pattern = "flowers", .colors = {{"shell", "#fbf1e2"}, {"light", "#fff8ee"}, {"dark", "#6a3f7c"}, {"mark", "#ef8fb4"}, {"accent", "#4f7fd6"}, {"legs", "#fbf1e2"}, {"claws", "#fbf1e2"}, {"tips", "#6a7fd0"}, {"eyes", "#5a78c8"}, {"feeler", "#f3a9c4"}, {"fan", "#fbf1e2"}, {"paddle", "#f7c9d8"}}, .clips = none({}, {"Punch"})}},
      {"baby", {.label = "Baby shrimp", .about = "Three weeks old. Mostly eyes. It has fallen over its feelers twice this morning.", .size = 0.36, .body = {{"head", 1.22}, {"thick", 1.12}, {"long", 0.7}, {"eyes", 1.62}, {"stalks", 0.7}, {"legs", 0.8}, {"stout", 1.25}, {"feelers", 0.55}, {"claws", 0.85}, {"nose", 0.32}, {"fan", 0.82}, {"paddles", 0.95}, {"arch", 1.15}}, .options = {{"arms", "small"}, {"beak", "plain"}}, .pattern = "plain", .colors = {{"shell", "#ff9a66"}, {"light", "#ffe0b8"}, {"dark", "#c4553a"}, {"mark", "#fff0d8"}, {"accent", "#ffd0a0"}, {"legs", "#ffbe8a"}, {"claws", "#ffc894"}, {"tips", "#fff0d8"}, {"eyes", "#2c2030"}, {"feeler", "#ffb07a"}, {"fan", "#ff7f56"}, {"paddle", "#ffd9b4"}}, .clips = none({}, {"Punch", "SnapClaw"})}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"feeler", {.kind = "plastic", .color = "feeler", .ink = false}}, {"band", {.kind = "plastic", .color = "shell", .ink = false}}, {"whisker", {.kind = "plastic", .color = "feeler", .ink = false}}, {"thorn", {"plastic", "tips"}}, {"nip", {"plastic", "tips"}}, {"light", {.kind = "glow", .color = "#8ff0ff", .ink = false}}, {"anemone", {"leather", "#f2b8c6"}}, {"bud", {.kind = "plastic", .color = "#8fd06a", .ink = false}},
      {"flash", {.kind = "glow", .color = "#fff2a0", .ink = false}}, {"bubble", {"glass", "#e4f6fc", 0.5, false}}, {"froth", {"glass", "#cdebf6", 0.45}}, {"guest", {"plastic", "#4a92d2"}}, {"guestFin", {"plastic", "#f5bf3a"}}, {"guestBar", {.kind = "plastic", .color = "#e9f4fb", .ink = false}}, {"guestLip", {"plastic", "#f0a08c"}},
    },
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[0] ? 1.2 : 1.0; },
    .gaits = crawl(8),
    .clips = plans(own).take(alive(own)),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_shrimp() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::shrimp());
}
}  // namespace fx
