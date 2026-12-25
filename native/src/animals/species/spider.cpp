#include "../../core/prims.h"
#include "../clips/crawler.h"
#include "../crawlers.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace crawlers;
using namespace crawler_clips;

constexpr double BIG = 24;
/** How big its head is, which much of it is measured by. */
double headOf(const Kit& k) { return k.b("head") * (1 + 0.1 * k.traits.toon); }
/** A web's wheel and a thread, both made BIG times bigger in the clips that show them. The wheel stands upright behind its hub. */
void silk(Kit& k) {
  const Vec3 c(k.j("Body"));
  const double deep = c.y - 0.02, R = 0.86, w = 0.0042 / BIG;
  constexpr int n = 15;
  const auto at = [&](double r, double a) { return c.clone().add(Vec3(sin(a) * r, cos(a) * r, -deep).multiplyScalar(1 / BIG)); };
  const auto spoke = [&](int i) { return (i / n + double(i % n) / n) * TAU + 0.12 * sin((i % n) * 7.3); };
  const auto far = [&](int i) { return R * (1 + 0.1 * sin((i % n) * 4.1)); };
  const auto line = [&](const List<Vec3>& pts, double r, std::string_view bone) { sweep(k.sink("silk"), pts, r, k.on(bone), {.cols = 3}); };
  for (int i = 0; i < n; i++) {
    line({at(0.01, spoke(i)), at(far(i) * 1.14, spoke(i))}, w * 1.1, "Web1");
    line({at(far(i), spoke(i)), at((far(i) + far(i + 1)) * 0.47, (spoke(i) + spoke(i + 1)) / 2), at(far(i + 1), spoke(i + 1))}, w * 1.1, "Web1");
  }
  // the spiral: each piece of it sags a little between two spokes
  for (int j = 0; j < 11.5 * n; j++) {
    const auto r = [&](int q) { return 0.09 + (double(q) / n) * 0.066; };
    const double a = spoke(j), b = spoke(j + 1);
    line({at(r(j), a), at((r(j) + r(j + 1)) * 0.485, (a + b) / 2), at(r(j + 1), b)}, w, j < 5 * n ? "Web2" : "Web3");
  }
  const Vec3 t(k.j("Thread"));
  k.cord("silk", {t, t.clone().add(Vec3(0, 1.7 / BIG, 0))}, 0.006 / BIG, k.on("Thread"), {.cols = 5});
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** Its left and its right side, and when in a round each has its turn. */
struct Half { char id; int sign; double turn; };
constexpr Half HALVES[] = {{'L', 1, 0}, {'R', -1, 0.5}};
Str leg(char side, int n) { return Str(1, side) + std::to_string(n); }

/** Up on its web, head down, `k` of the way from the ground, turned `round` degrees about the hub. */
void onWeb(APose& p, const A& a, double k, double round) {
  p.up -= 90 * k;
  p.y += ((1.0 - p.skel.at[0].y) / a.L) * k;
  p.turn("Body", 0, round);
  aboard(p, "W", k);
}
/** Its hind feet at the spinners by turns, drawing thread. */
void draw(APose& p, double k, double at) {
  const V3 t = p.skel.j("Thread");
  for (const Half& s : HALVES) { const double v = 0.5 - 0.5 * wave(at + s.turn); bring(p, leg(s.id, 4), k, {lerp(0.03, 0.13, v), t[1] - 0.05 - 0.03 * v, t[2] - 0.04 - 0.12 * v}); }
}

OwnClips clips() {
  return {
    {"Call", clipOf("Drum", "voice", 2.4, false, [](APose& p, double t) {
      // it has no voice: it drums on the leaf it stands on, with its feet, its palps and its hind body
      const double k = hold(t, 0, 0.25, 1.9, 2.3);
      const auto r = [&](double d, double hz, double on, double off) { return hold(t, on, on + 0.05, off - 0.05, off) * max(0.0, wave(t * hz + d)); };
      p.up += 5 * k;
      for (const Half& s : HALVES) {
        const double b = r(s.turn, 5, 0.25, 0.95) + r(s.turn, 5, 1.3, 1.9);
        p.shift(leg(s.id, 1), {.up = 0.75 * b, .ahead = 0.2 * k});
        palps(p, {.up = 30 * (r(s.turn, 8, 0.8, 1.35) + b * 0.5)}, s.id);
      }
      tail(p, {.up = -7 * k + 5 * k * wave(t * 13)});
      gaze(p, {.up = 5 * k, .tilt = 6 * hold(t, 0.9, 1, 1.3, 1.4)});
      p.blink(blinks(t, 0.2, 2.05));
    }, {.marks = {{"call", 0.3}}})},
    {"Wave", clipOf("Wave hello", "tricks", 2.4, false, [](APose& p, double t) {
      const double k = hold(t, 0.1, 0.4, 1.9, 2.25), w = wave(t * 2.4);
      p.up += 11 * k;
      p.x -= 0.18 * k;
      point(p, "L1", k, {.way = 44 + 5 * w, .up = 58 + 17 * w, .far = 0.92});
      palps(p, {.up = 16 * k * w}, 'L');
      palps(p, {.up = -10 * k * w}, 'R');
      gaze(p, {.up = 2 * k, .left = 9 * k, .tilt = 12 * k}, 0.2);
      tail(p, {.left = 7 * k * wave(t * 2.4 + 0.2)});
      p.blink(blinks(t, 0.55, 1.6));
    })},
    {"Dance", clipOf("Dance for a lady", "tricks", 4.8, true, [](APose& p, double t, double u) {
      // side to side with both arms up, then the arms say it by turns; the hind body stands up and shivers
      const double a = hold(u, 0.02, 0.07, 0.46, 0.5), b = hold(u, 0.52, 0.57, 0.93, 0.98), beat = wave(u * 6), side = wave(u * 3);
      p.up += 9 + 5 * a;
      p.y += 0.12 * abs(beat);
      p.x += 0.42 * side;
      p.roll -= 7 * side;
      for (const auto& [s, g, d] : HALVES) {
        const double v = wave(u * 6 + d);
        point(p, leg(s, 1), 1, {.way = 38 + 8 * beat * g * a, .up = lerp(52, 24, b) + a * (18 + 8 * beat) + b * 46 * v, .far = 0.93});
        p.shift(leg(s, 2), {.up = 0.5 * max(0.0, wave(u * 3 + (g > 0 ? 0.25 : 0.75)))});
        p.shift(leg(s, 4), {.up = 0.4 * max(0.0, wave(u * 3 + (g > 0 ? 0.7 : 0.2)))});
        palps(p, {.up = 26 * wave(u * 12 + d), .out = 6}, s);
      }
      tail(p, {.up = 30 + 8 * a + 3 * wave(u * 42) * b, .left = -12 * side});
      gaze(p, {.left = -8 * side, .tilt = 8 * side});
      p.blink(blinks(t, 2.4, 4.6));
    }, {.tempo = false})},
    {"Pounce", clipOf("Pounce", "fight", 2, false, [](APose& p, double t) {
      // low, its hind end shifting for the right place; one long flat leap, and down on it with all it has; then back step by step
      const double low = hold(t, 0, 0.35, 0.5, 0.7), v = clamp((t - 0.6) / 0.5, 0, 1), air = hold(t, 0.6, 0.7, 1.0, 1.1), on = hold(t, 1.02, 1.16, 1.4, 1.6), z = 1.9 * keys(t, {{0.56, 0}, {1.12, 1}, {1.45, 1}, {1.95, 0}});
      p.y += -0.35 * low + 2.6 * v * (1 - v) - 0.26 * on;
      p.z += z - 0.2 * low;
      p.up += -4 * low + keys(t, {{0.56, 0}, {0.74, 17}, {1.04, -12}, {1.25, -7}, {1.6, 0}});
      tail(p, {.up = 5 * low - 9 * on, .left = 9 * low * wave(t * 4)});
      p.shift("*", {.ahead = z});
      for (const char s : {'L', 'R'}) {
        point(p, leg(s, 1), max(air, on * 0.8), {.way = 70, .up = lerp(16, -34, on), .far = 0.88});
        point(p, leg(s, 2), max(air, on * 0.6), {.way = 48, .up = lerp(4, -36, on), .far = 0.86});
        point(p, leg(s, 3), air, {.way = -34, .up = -26, .far = 0.9});
        point(p, leg(s, 4), air, {.way = -72, .up = -24, .far = 0.95});
        for (int n = 1; n <= 4; n++) p.shift(leg(s, n), {.up = 0.4 * max(0.0, wave((t - 1.45) * 4 + (n + (s == 'L' ? 0 : 1)) / 2.0)) * hold(t, 1.46, 1.55, 1.85, 1.95)});
      }
      jaws(p, hold(t, 0.8, 0.98, 1.08, 1.18) + 0.4 * hold(t, 1.2, 1.26, 1.32, 1.4));
      palps(p, {.up = 24 * air});
      gaze(p, {.up = 6 * low}, 0.6);
      p.blink(0.9 * hold(t, 1.06, 1.14, 1.2, 1.34));
    }, {.tempo = false, .marks = {{"leap", 0.6}, {"bite", 1.08}}})},
    {"SpinWeb", clipOf("Spin a web", "tricks", 7, false, [](APose& p, double t, double, const A& a) {
      // up into the wheel's spokes, and round and round it laying the spiral
      const double k = keys(t, {{0.1, 0}, {2.3, 1}}), r = 720 * ramp(t, 1.9, 6.4), way = ramp(t, 1.8, 2.3) * (1 - ramp(t, 6, 6.4));
      go(p, a, "walk", mod(t * 1.6, 1), {.much = 0.6 * way, .turn = 1});
      onWeb(p, a, k, r);
      show(p, "Web1", max(0.5, BIG * ramp(t, 0.1, 1.4)));
      show(p, "Web2", max(0.5, BIG * ramp(t, 1.9, 3.8)));
      show(p, "Web3", max(0.5, BIG * ramp(t, 3.6, 6.1)));
      draw(p, way, t * 1.6);
      tail(p, {.up = -9 * way, .left = 7 * wave(t * 0.8) * way});
      palps(p, {.up = 10 * wave(t * 3) * way});
      gaze(p, {.up = 15 * ramp(t, 6, 6.6)});
      p.blink(blinks(t, 0.9, 3.0, 5.0, 6.6));
    }, {.tempo = false, .into = "OnWeb"})},
    {"OnWeb", clipOf("Wait on its web", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      // the web gives under it; it plucks a thread to hear whether anybody is there
      const double pluck = hold(t, 2.2, 2.4, 2.8, 3), shake = t > 3 ? exp(-3 * (t - 3)) * wave((t - 3) * 5) * (1 - ramp(t, 4.4, 5)) : 0;
      onWeb(p, a, 1, 0);
      p.y += 0.02 * wave(u * 2) + 0.06 * shake;
      p.z += 0.05 * wave(u) + 0.1 * shake;
      for (const std::string_view web : {"Web1", "Web2", "Web3"}) show(p, web, BIG);
      breathe(p, u * 2);
      fidget(p, u, 3, 0.7);
      lift(p, a.L, "R1", pluck, {.out = -0.2, .up = 0.5 + 0.2 * wave(t * 3)});
      gaze(p, {.up = 15 + 4 * wave(u), .left = 10 * hold(t, 0.8, 0.9, 1.8, 1.95) - 9 * hold(t, 3.05, 3.12, 4.2, 4.35), .tilt = 8 * hold(t, 3.05, 3.12, 4.2, 4.35)});
      p.blink(blinks(t, 0.82, 3.08, 4.6));
    }, {.tempo = false})},
    {"HangOnThread", clipOf("Hang on its thread", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      const double s = wave(u);
      aloft(p, a, 1, {.up = -80});
      p.y += (0.95 - p.skel.at[0].y) / a.L + 0.35 * wave(u + 0.25);
      p.x += 0.35 * s;
      p.left += 24 * wave(u + 0.1);
      p.turn("Body", 0, 0, 7 * wave(u - 0.08));
      show(p, "Thread", BIG);
      // the legs feel about it, the last two are at the thread by turns
      for (const Half& side : HALVES) {
        const double d = side.turn;
        point(p, leg(side.id, 1), 1, {.way = 52, .up = 26 + 10 * wave(u * 2 + d), .far = 0.8});
        point(p, leg(side.id, 2), 1, {.way = 18, .up = 10 + 8 * wave(u * 2 + d + 0.2), .far = 0.84});
        point(p, leg(side.id, 3), 1, {.way = -22, .up = -4 + 8 * wave(u * 2 + d + 0.4), .far = 0.8});
      }
      draw(p, 1, u * 4);
      palps(p, {.up = 8 * wave(u * 4)});
      gaze(p, {.up = 18, .left = -8 * s});
      p.blink(blinks(t, 1.1, 3.4));
    }, {.tempo = false})},
    {"Whirl", clipOf("Whirl till it is a blur", "tricks", 1.6, true, [](APose& p, double t) {
      // what a cellar spider does when it is found
      const double at = t * 5;
      p.x += 0.3 * wave(at);
      p.z += 0.26 * wave(at + 0.25);
      p.y += -0.15 + 0.04 * wave(at * 2);
      p.roll -= 5 * wave(at + 0.1);
      p.up += 4 * wave(at + 0.35);
      palps(p, {.up = 20});
      p.blink(0.35);
    }, {.tempo = false})},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** A bow of ribbon: two loops, a knot and two ends, tied at `c`; `x` the way across it, `up` the way it stands. */
void ribbon(Kit& k, std::string_view channel, const Vec3& c, const Vec3& x, const Vec3& up, double r, const Skin& skin) {
  const Vec3 out = Vec3().crossVectors(x, up).normalize();
  const auto at = [&](double a, double b, double d = 0) { return c.clone().addScaledVector(x, a * r).addScaledVector(up, b * r).addScaledVector(out, d * r); };
  const Girth flat(r * 0.05, r * 0.24);
  for (const int s : {1, -1}) {
    k.cord(channel, {at(0, 0), at(0.55 * s, 0.42, 0.1), at(1.05 * s, 0.5, 0.05), at(1.12 * s, 0.12), at(0.6 * s, -0.02, -0.08), at(0, 0)}, flat, skin, {.cols = 8, .up = out});
    k.cord(channel, {at(0, 0), at(0.35 * s, -0.4, 0.08), at(0.7 * s, -0.92, 0.02)}, flat, skin, {.cols = 8, .up = out});
  }
  k.bead(channel, c, {r * 0.17, r * 0.17, r * 0.17}, skin, {.rows = 6, .cols = 10});
}

void topHat(Kit& k) {
  const Anchor a = k.need("hat");
  const double r = min(a.r * 0.62, 0.11), h = r * 1.75;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -0.006, .ahead = -r * 0.1, .tilt = -6}).multiply(Mat4().makeRotationZ(-0.16));
  lathe(k.sink("felt"), {{r * 0.2, -0.004}, {r * 1.0, 0.0}, {r * 1.5, r * 0.1}, {r * 1.62, r * 0.24}, {r * 1.56, r * 0.28}, {r * 1.46, r * 0.17}, {r * 1.0, r * 0.1}, {r * 0.94, r * 0.3}, {r * 0.9, h * 0.6}, {r * 1.02, h * 0.97}, {r * 0.98, h}, {r * 0.9, h * 0.985}, {0.0005, h * 0.97}}, m, s, {.cols = 22});
  lathe(k.sink("band"), {{r * 0.96, r * 0.1}, {r * 1.05, r * 0.14}, {r * 1.03, r * 0.46}, {r * 0.92, r * 0.5}}, m, s, {.cols = 22});
  const auto p = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  k.cord("feather", {p(-0.98, 0.3, 0.1), p(-1.22, 0.95, -0.12), p(-1.2, 1.6, -0.55), p(-0.95, 1.9, -0.95)}, Girth(r * 0.03, r * 0.17), s, {.cols = 6});
}

void glasses(Kit& k) {
  const double h = headOf(k), r = 0.05 * h * k.b("eyes") * (1 + 0.12 * k.traits.toon), w = r * 0.075;
  const Vec3 c(crawlerOf(k.skel).joints.eye);
  const Skin s = k.on("Head");
  const auto rim = [&](const Vec3& at, const Vec3& d, double R) {
    const Vec3 x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
    k.cord("wire", filled(18, [&](int i) { const double q = (i / 18.0) * TAU; return at.clone().addScaledVector(x, cos(q) * R).addScaledVector(y, sin(q) * R); }), w, s, {.closed = true, .cols = 6, .caps = false});
  };
  for (const int g : {1, -1}) {
    const Vec3 d = Vec3(0.16 * g, 0.04, 1).normalize(), at = c.clone().setX(c.x * g).addScaledVector(d, r * 0.72);
    rim(at, d, r * 0.88);
    // a small one beside it
    const Vec3 o(0, k.j("Head")[1] + 0.03 * h * k.b("brow"), k.j("Head")[2] + 0.07 * h), d2 = Vec3(g, 0.32, 0.62).normalize(), q = k.flesh.hit(o, d2).value_or(o);
    const double r2 = 0.03 * h * k.b("eyes");
    rim(q.clone().addScaledVector(d2, r2 * 0.45), d2, r2);
    const Vec3 a = at.clone().add(Vec3(r * 0.86 * g, 0, 0)), b = q.clone().addScaledVector(d2, r2 * 0.45).add(Vec3(-r2 * 0.4 * g, 0, r2 * 0.9));
    k.cord("wire", {a, a.clone().lerp(b, 0.5).add(Vec3(0.006 * g, 0.004, 0.006)), b}, w, s, {.cols = 5});
    if (g > 0) k.cord("wire", {at.clone().add(Vec3(-r * 0.86, r * 0.1, 0)), Vec3(0, at.y + r * 0.42, at.z + r * 0.3), at.clone().setX(-at.x).add(Vec3(r * 0.86, r * 0.1, 0))}, w * 1.2, s, {.cols = 6});
    const Anchor n = k.need("neck");
    List<Vec3> back{q.clone().addScaledVector(d2, r2 * 0.3).add(Vec3(0, 0, -r2 * 0.8))};
    for (const double f : {0.2, 0.5, 0.8, 1.0}) { Onto on = k.flesh.onto(q.clone().lerp(Vec3(0.0, n.at.y + n.r * 0.75, n.at.z), f)); back.push_back(on.p.addScaledVector(on.n, 0.004)); }
    k.cord("cord", back, w * 1.1, s, {.cols = 5});
  }
}

void scarf(Kit& k) {
  const Anchor a = k.need("neck");
  const double w = a.r * 0.5, t = a.r * 0.17;
  const List<RingPoint> ring = k.strap("wool", a.at, a.ahead, {.wide = w, .thick = t, .round = true, .skin = k.trunkAt});
  const Skin s = k.on("Body");
  const RingPoint at = ring[toInt(round(ring.size() * 0.09))];
  k.bead("wool", at.p.clone().addScaledVector(at.n, t * 0.1), {w * 0.42, w * 0.36, w * 0.42}, s, {.rows = 7, .cols = 10});
  for (const V2& end : {V2{1.2, 0.75}, V2{0.95, -0.12}}) {
    // back over the shoulder, on the skin where there is some
    constexpr int m = 5;
    const double long_ = a.r * 1.5 * end[0], out = end[1];
    List<Vec3> pts{at.p.clone().addScaledVector(at.n, t * 0.2)};
    for (int j = 1; j <= m; j++) {
      Vec3 q = pts[j - 1].clone().add(Vec3(out * (1.3 - double(j) / m), -0.25, -1).normalize().multiplyScalar(long_ / m));
      const Onto on = k.flesh.onto(q, true);
      if (q.distanceTo(on.p) < t * 1.8 || q.clone().sub(on.p).dot(on.n) < 0) q.copy(on.p).addScaledVector(on.n, t * 1.6);
      pts.push_back(q);
    }
    const auto along = [&](double v) { const double q = v * m; const int b = min(m - 1, toInt(floor(q))); return pts[b].clone().lerp(pts[b + 1], q - b); };
    struct Band { double from, to; const char* channel; };
    for (const Band& b : {Band{0, 0.55, "wool"}, Band{0.55, 0.68, "stripe"}, Band{0.68, 0.76, "wool"}, Band{0.76, 0.89, "stripe"}, Band{0.89, 1, "wool"}}) k.cord(b.channel, {along(b.from), along((b.from + b.to) / 2), along(b.to)}, Girth(t * 0.42, w * 0.38), s, {.cols = 8, .up = at.n});
    const Vec3 e = pts[m], d = pts[m].clone().sub(pts[m - 1]).normalize(), across = Vec3().crossVectors(d, at.n).normalize();
    for (int j = -2; j <= 2; j++) k.lock(e.clone().addScaledVector(across, (j * w * 0.36) / 2.3), d.clone().addScaledVector(across, j * 0.08), {.len = w * 0.42, .wide = w * 0.07, .thick = 0.8, .flat = across, .skin = s, .points = 2, .sink = "wool"});
  }
}

void socks(Kit& k) { sleeve(k, "wool", {.from = 0.04, .to = 1, .off = 0.007, .rim = "stripe", .other = "stripe", .n = 5, .toe = true}); }

void saddle(Kit& k) {
  const Anchor g = k.need("girth"), a = k.need("saddle");
  const double r = g.r, t = r * 0.055, z = g.at.z, low = g.at.y;
  k.cover("cloth", mapped(List<double>{-0.62, -0.3, 0, 0.3, 0.6}, [&](double f) { return V3{0, low, z + f * r}; }), {.reach = r * 1.15, .off = t * 0.7, .thick = t, .rows = 12, .hem = "hem"});
  shave(k, [&](const Vec3& p) { return p.z < z + r * 0.72 && p.z > z - r * 0.74 && p.y > low - r * 0.1; });
  const List<RingPoint> ring = k.strap("strap", g.at, {0, 0, 1}, {.wide = r * 0.2, .thick = t, .off = t * 1.9, .skin = k.trunkAt});
  const auto on = [&](double f) { return ring[toInt(round(ring.size() * f))]; };
  const RingPoint b = on(0.32);
  buckle(k, "metal", b, r * 0.24, Vec3(0, 1, 0), k.trunkAt(b.p));
  // the seat: low in the middle, high behind and in front
  const Skin s = k.on(a.bone);
  const Vec3 top = a.at.clone().addScaledVector(a.up, t * 2.2);
  const auto P = [&](double x, double y, double w) { return top.clone().addScaledVector(Vec3().crossVectors(a.up, a.ahead), x * r).addScaledVector(a.up, y * r).addScaledVector(a.ahead, w * r); };
  k.cord("leather", {P(0, 0.3, -0.52), P(0, 0.16, -0.36), P(0, 0.07, -0.08), P(0, 0.1, 0.2), P(0, 0.26, 0.38)}, Girth(r * 0.09, r * 0.3), s, {.cols = 12, .up = a.up});
  k.cord("leather", {P(-0.32, 0.02, -0.44), P(-0.22, 0.36, -0.54), P(0, 0.46, -0.58), P(0.22, 0.36, -0.54), P(0.32, 0.02, -0.44)}, r * 0.075, s, {.cols = 8});
  k.cord("leather", {P(-0.24, 0.02, 0.32), P(-0.14, 0.3, 0.4), P(0, 0.42, 0.44), P(0.14, 0.3, 0.4), P(0.24, 0.02, 0.32)}, r * 0.065, s, {.cols = 8});
  k.bead("metal", P(0, 0.5, 0.45), r * 0.075, s, {.rows = 6, .cols = 8});
  for (const int x : {1, -1}) {
    const Vec3 h = on(x > 0 ? 0.2 : 0.8).p.clone().add(Vec3(0, 0, r * 0.14)), foot = h.clone().add(Vec3(x * r * 0.12, -r * 0.42, 0));
    const Skin sk = k.trunkAt(h);
    const auto iron = [&](double y, double w) { return foot.clone().add(Vec3(0, y, w)); };
    k.cord("strap", {P(x * 0.26, 0.06, 0.06), h.clone().add(Vec3(x * t * 2, 0, 0)), foot}, Girth(t * 0.35, r * 0.05), sk, {.cols = 6, .up = Vec3(x, 0, 0)});
    k.cord("metal", {foot, iron(-r * 0.1, r * 0.1), iron(-r * 0.22, r * 0.09), iron(-r * 0.22, -r * 0.09), iron(-r * 0.1, -r * 0.1), foot}, r * 0.026, sk, {.cols = 6});
  }
  // the rest, a hook on the near side, and the lance lying in it
  const Vec3 hook = P(0.46, 0.22, 0.2), dir = a.ahead.clone().add(Vec3(0.06, 0.2, 0)).normalize();
  const auto L = [&](double f) { return hook.clone().addScaledVector(dir, f * r); };
  k.cord("metal", {P(0.26, 0.04, 0.2), P(0.4, 0.06, 0.2), P(0.54, 0.12, 0.2), P(0.56, 0.26, 0.2)}, r * 0.035, s, {.cols = 6});
  k.spike("lance", {L(-1.1), L(0.6), L(2.5)}, r * 0.07, s, {.tip = 0.4, .cols = 8, .steps = 10});
  k.spike("metal", {L(2.46), L(2.62), L(2.8)}, r * 0.05, s, {.cols = 8});
  k.spike("metal", {L(-0.34), L(-0.24), L(-0.12)}, r * 0.19, s, {.tip = 0.4, .cols = 12});
  const Vec3 f0 = L(2.2);
  k.cord("flag", {f0, f0.clone().add(Vec3(0, r * 0.02, -r * 0.3)), f0.clone().add(Vec3(r * 0.04, -r * 0.03, -r * 0.62)), f0.clone().add(Vec3(-r * 0.02, r * 0.02, -r * 0.9))}, Girth(r * 0.018, r * 0.13), s, {.cols = 6, .up = Vec3(1, 0, 0)});
}

void parcel(Kit& k) {
  const Anchor g = k.need("girth"), a = k.need("saddle");
  const double r = g.r * 0.66;
  const Skin s = k.on(a.bone);
  const Vec3 c = a.at.clone().addScaledVector(a.up, r * 0.42);
  k.bead("silk", c, {r * 0.8, r * 0.7, r * 1.35}, s, {.rows = 12, .cols = 18, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.05 * sin(p.x * 5 + p.y * 7) * cos(p.z * 6)); }});
  // threads wound about it this way and that, and round the body
  for (int i = 0; i < 7; i++) {
    const double q = i * 1.3, o = (i % 3 - 1) * 0.3;
    const Vec3 n = Vec3(sin(q) * 0.8, 0.5 * cos(q * 1.7), 1).normalize(), x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x);
    k.cord("silk", filled(16, [&](int j) {
      const double w = (j / 16.0) * TAU;
      const Vec3 d = Vec3().addScaledVector(x, cos(w)).addScaledVector(y, sin(w)).addScaledVector(n, o).normalize();
      return c.clone().add(Vec3(d.x * 0.82 * r, d.y * 0.72 * r, d.z * 1.37 * r));
    }), r * 0.03, s, {.closed = true, .cols = 4, .caps = false});
  }
  for (const double z : {-0.45, 0.45}) k.strap("string", g.at.clone().add(Vec3(0, 0, z * r)), {0, 0, 1}, {.wide = r * 0.09, .thick = r * 0.06, .round = true, .skin = k.trunkAt});
  k.cord("string", mapped(List<double>{-1, -0.6, 0, 0.6, 1}, [&](double f) { return c.clone().add(Vec3(f * r * 0.83, sqrt(max(0.0, 1 - f * f)) * r * 0.74 - (abs(f) == 1 ? r * 0.3 : 0), 0)); }), r * 0.045, s, {.cols = 6});
  ribbon(k, "ribbon", c.clone().add(Vec3(0, r * 0.78, 0)), Vec3(1, 0, 0), Vec3(0, 0.75, -0.65).normalize(), r * 0.7, s);
}

void bow(Kit& k) {
  const Anchor at = k.need("waist");
  const Skin s = k.on("Abdomen");
  const double t = at.r * 0.16;
  const List<RingPoint> ring = k.strap("ribbon", at.at, at.ahead, {.wide = at.r * 0.7, .thick = t, .skin = [=] { return s; }});
  const Vec3 top = ring[0].p.clone().addScaledVector(ring[0].n, t * 1.4);
  ribbon(k, "ribbon", top, Vec3(1, 0, 0), Vec3(0, 0.96, -0.28).normalize(), min(max(at.r * 1.7, 0.06), k.need("girth").r * 0.62), s);
}

List<WearDef> wardrobe() {
  return {
    {.id = "spider-tophat", .label = "Top hat", .about = "A felt top hat the size of a thimble, a little over one eye, with a silk band and a feather.", .slot = "head",
     .channels = {{"felt", {"felt", "#2c2a33"}}, {"band", {"cloth", "#b8322f"}}, {"feather", {"cloth", "#e7c65a"}}}, .build = topHat},
    {.id = "spider-glasses", .label = "Glasses", .about = "Wire glasses with a rim for every eye that looks ahead, on a cord behind the head.", .slot = "face",
     .channels = {{"wire", {"metal", "#c79a3b"}}, {"cord", {"leather", "#4a2c22"}}}, .build = glasses},
    {.id = "spider-scarf", .label = "Scarf", .about = "A knitted scarf round the groove behind the head, its two ends down one side, with fringes.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c8432f"}}, {"stripe", {"knit", "#efe2c4"}}}, .build = scarf},
    {.id = "spider-socks", .label = "Eight little socks", .about = "Knitted ones, striped, all eight of a pair.", .slot = "feet",
     .channels = {{"wool", {"knit", "#d8572f"}}, {"stripe", {"knit", "#f3ead2"}}}, .build = socks},
    {.id = "spider-saddle", .label = "Saddle and lance rest", .about = "A tiny knight's saddle on a quilted cloth over the hind body, with a girth, stirrups, and a lance in its rest.", .slot = "back",
     .channels = {{"cloth", {"check", "#39597d"}}, {"hem", {"braid", "#d8b04a"}}, {"leather", {"leather", "#7a4326"}}, {"strap", {"leather", "#4b2a1b"}}, {"metal", {"metal", "#c9c3b2"}}, {"lance", {"stripe", "#b8322f"}}, {"flag", {"cloth", "#d8b04a"}}}, .build = saddle},
    {.id = "spider-parcel", .label = "Parcel", .about = "Something for later, wrapped in silk and tied up with a bow. Best not to ask what is in it.", .slot = "back",
     .channels = {{"silk", {"cloth", "#e9e6dc"}}, {"string", {"braid", "#9a7d4e"}}, {"ribbon", {"cloth", "#c0392b"}}}, .build = parcel},
    {.id = "spider-bow", .label = "Bow", .about = "A satin ribbon round the waist, tied in a bow on top.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#d85a86"}}}, .build = bow},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const double h = b["head"] * (1 + 0.1 * t.toon), w = b["belly"], l = b["long"] * sqrt(w), g = b["fangs"], wide = 0.9 + 0.1 * h;
  const auto H = [&](double x, double y, double z) { return V3{x * h, 0.285 + y * h, 0.07 + z * h}; };
  Skel s = crawler(onLegs({
    .body = {0.27, 0},
    .head = {0.285 + 0 * h, 0.07 + 0 * h},
    .abdomen = {{0.275, -0.155}, {0.29 + 0.03 * w, -0.155 - 0.21 * l}, {0.27, -0.155 - 0.45 * l}},
    .eye = H(0.064, 0.05 * b["brow"], 0.165),
    .jaws = {H(0.046, -0.04, 0.13), H(0.05 * sqrt(g), -0.04 - 0.105 * g, 0.18), H(0.02, -0.05 - 0.135 * g, 0.15)},
    .palps = {H(0.095, -0.055, 0.1), H(0.135, -0.02, 0.2), H(0.115, -0.13, 0.255)},
    .legs = {
      {.hip = {0.125 * wide, 0.235, 0.085}, .way = 54, .knee = {0.2, 0.43}, .ankle = {0.38, 0.17}, .foot = 0.47, .toe = 6},
      {.hip = {0.14 * wide, 0.235, 0.028}, .way = 18, .knee = {0.18, 0.41}, .ankle = {0.34, 0.16}, .foot = 0.42},
      {.hip = {0.14 * wide, 0.235, -0.032}, .way = -17, .knee = {0.17, 0.4}, .ankle = {0.33, 0.15}, .foot = 0.41},
      {.hip = {0.12 * wide, 0.235, -0.09}, .way = -52, .knee = {0.2, 0.42}, .ankle = {0.4, 0.16}, .foot = 0.5, .toe = -4},
    },
  }, b["legs"]), {.head = 0.45, .jaw = {-14, 16, 0}, .plumb = {"Thread"}});
  // the thread it hangs on, and a web in three pieces: tiny, inside it, till a clip has use for them
  const YZ end = crawlerOf(s).joints.abdomen[2];
  s.bone("Thread", "Abdomen2", {0, end[0], end[1]});
  for (const char* web : {"Web1", "Web2", "Web3"}) s.bone(web, "Tow", s.j("Body"));
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double h = headOf(k), brow = k.b("brow"), w = k.b("belly"), st = k.b("stout"), g = k.b("fangs");
  const auto H = k.local("Head", h), B = k.local("Body");
  const Str shape = k.opt("shape");
  f.cell = 0.0112;
  // the forebody: a thorax the legs come out of, and a head set off from it by a groove
  f.tube({.part = "thorax", .bones = {"Body"}, .keys = {
    {B(0, -0.005, -0.165), {0.06, 0.05, 0.04}},
    {B(0, 0.012, -0.1), {0.14, 0.09, 0.07}},
    {B(0, 0.02, 0), {0.168, 0.105, 0.085}},
    {B(0, 0.014, 0.09), {0.13, 0.09, 0.08}},
  }, .k = 0.03, .e = 2.2});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {H(0, 0.012, -0.03), {0.115 * h, 0.085 * h * brow, 0.08 * h}},
    {H(0, 0.024 * brow, 0.05), {0.138 * h, 0.108 * h * brow, 0.08 * h}},
    {H(0, 0.03 * brow, 0.12), {0.132 * h, 0.1 * h * brow, 0.075 * h}},
    {H(0, 0.03 * brow, 0.165), {0.104 * h, 0.075 * h * brow, 0.06 * h}},
  }, .k = 0.03, .e = 2.5});
  // the groove between them, and the dimple with its rays on the back
  const auto groove = [&] { f.crease({H(0.0, 0.13 * brow, -0.045), H(0.08, 0.1 * brow, -0.03), H(0.135, 0.03, 0.005), H(0.13, -0.03, 0.04)}, 0.012, 0.012); };
  groove();
  f.both([&] {
    groove();
    for (const auto& [x, z] : {V2{0.13, 0.05}, V2{0.16, -0.02}, V2{0.12, -0.1}}) f.crease({B(0.012, 0.12, -0.05), B(x * 0.6, 0.105, lerp(-0.05, z, 0.6)), B(x, 0.05, z)}, 0.009, 0.007, "thorax");
  });
  f.crease({B(0, 0.13, -0.075), B(0, 0.13, -0.03)}, 0.012, 0.014);
  f.both([&] {
    f.limb("jaw", 0.012, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {
      {H(0.046, -0.01, 0.12), 0.042 * h * sqrt(g)},
      {H(0.05, -0.04 - 0.03 * g, 0.165), 0.05 * h * sqrt(g)},
      {H(0.05 * sqrt(g), -0.04 - 0.11 * g, 0.18), 0.036 * h * sqrt(g)},
    }, .k = 0.01}); });
    const double pr = thick(k, 0.026 * sqrt(h * st));
    f.limb("palp", 0.01, [&] { f.tube({.part = "palp", .bones = {"LeftPalp1", "LeftPalp2"}, .keys = {
      {H(0.088, -0.055, 0.08), pr},
      {H(0.13, -0.025, 0.18), pr * 0.95},
      {H(0.135, -0.05, 0.22), pr * 0.9},
      {H(0.118, -0.12, 0.25), pr * 1.2},
      {H(0.113, -0.142, 0.258), pr * 0.8},
    }, .k = 0.01}); });
  });
  const double r = 0.024 * st;
  legs(k, [&](int i) { return LEGS().spider.by(r * V4{1.12, 1, 0.95, 1.05}[i]); });
  // the hind body on its waist
  const V3 A = k.j("Abdomen"), M = k.j("Abdomen2");
  const YZ end = crawlerOf(k.skel).joints.abdomen[2];
  const auto at = [&](double v, double y = 0) { return V3{0, lerp(A[1], v < 0.5 ? lerp(A[1], M[1], v * 2) : lerp(M[1], end[0], v * 2 - 1), 1) + y, lerp(A[2], end[1], v)}; };
  // (how far along it, half its width, how far up and down)
  const List<V4> prof = shape == "globe" ? List<V4>{{0.02, 0.05, 0.05, 0.05}, {0.14, 0.14, 0.14, 0.12}, {0.45, 0.2, 0.215, 0.18}, {0.75, 0.165, 0.17, 0.16}, {0.97, 0.06, 0.06, 0.06}}
    : shape == "shoulders" ? List<V4>{{0.02, 0.05, 0.06, 0.05}, {0.12, 0.15, 0.16, 0.1}, {0.32, 0.205, 0.19, 0.12}, {0.65, 0.15, 0.13, 0.12}, {0.98, 0.045, 0.04, 0.05}}
    : List<V4>{{0.02, 0.05, 0.05, 0.05}, {0.14, 0.12, 0.12, 0.1}, {0.42, 0.165, 0.155, 0.13}, {0.72, 0.135, 0.125, 0.12}, {0.98, 0.045, 0.045, 0.045}};
  f.tube({.part = "waist", .bones = {"Body", "Abdomen"}, .keys = {{B(0, 0, -0.13), 0.05}, {at(0.06), 0.045}}, .k = 0.012});
  f.tube({.part = "abdomen", .bones = {"Abdomen", "Abdomen2"}, .keys = mapped(prof, [&](const V4& e) { return TubeKey{at(e[0], 0.012 * w), {e[1] * w, e[2] * w, e[3] * w}}; }), .k = 0.012});
  // the spinners it lets its thread out of
  f.both([&] { f.ball({.part = "spinner", .bone = "Abdomen2", .at = {0.022 * w, end[0] - 0.012 * w, end[1] - 0.012}, .r = {0.013, 0.013, 0.034}, .k = 0.008}); });
}

/** The hind body's own drawing. */
void hind(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const double x = abs(p.x), up = edge(p.round, 8, 6), s = p.s, seed = t.seed, n = noise(p.x, p.y, p.z, 0.05, seed) - 0.5, back = up * edge(s, 0.08, 0.03) * (1 - edge(s, 0.95, 0.03));
  const RGB &light = c["light"], &mark = c["mark"];
  const Str& pat = t.pattern;
  if (pat == "spots") {
    // a pale band round the front, and pairs of spots down the back
    p.mix(light, up * edge(s, 0.1, 0.03) * (1 - edge(s + n * 0.06, 0.24, 0.03)));
    for (const auto& [v, w, r] : {V3{0.45, 0.06, 0.03}, V3{0.66, 0.05, 0.024}, V3{0.84, 0.032, 0.018}}) p.mix(v < 0.5 ? mark : light, up * (1 - edge(hypot((s - v) * 0.45, x - w), r, 0.008)));
  } else if (pat == "keyhole") {
    // a round hole and the slot that opens under it, with a thin pale line round them
    const double y = (s - 0.46) * 0.58, slot = y > 0 && y < 0.17 ? x - (0.018 + 0.2 * y) : 1, d = min(hypot(x, y) - 0.058, slot);
    p.mix(light, back * (1 - edge(d, 0.011, 0.006))).mix(mark, back * (1 - edge(d, 0, 0.006)));
  } else if (pat == "leaf") {
    // a leaf with a wavy edge, darker than the coat, veins of light in it, and a row of dots across her shoulders
    const double v = clamp((s - 0.12) / 0.8, 0, 1), w = 0.135 * sqrt(sin(PI * pow(v, 0.72))) * (1 + 0.2 * sin(v * 26)), d = x - w;
    p.mix(light, 0.55 * edge(cloud(p.x, p.y, p.z, 0.07, seed), 0.5, 0.1) * up);
    p.mix(light, back * (1 - edge(abs(d), 0.011, 0.007))).mix(mark, back * (1 - edge(d, -0.008, 0.008)));
    p.mix(light, back * (1 - edge(x, 0.007 + 0.012 * edge(sin(v * 21), 0.4, 0.4), 0.006)) * edge(v, 0.06, 0.03));
    p.mix(light, back * (1 - edge(abs(x * 0.9 - mod(v * 5, 1) * 0.13), 0.006, 0.005)) * (d < -0.01 ? 0.7 : 0));
  } else if (pat == "stripes") {
    p.mix(c["dark"], back * (1 - edge(abs(x - 0.06 - 0.015 * sin(s * 30)), 0.022, 0.012)) * 0.85);
    p.mix(light, back * (1 - edge(x, 0.03 + 0.012 * sin(s * 30), 0.012)));
    p.mix(mark, back * (1 - edge(x, 0.016 * (1 - s), 0.006)) * (1 - edge(s, 0.5, 0.05)));
    p.mix(light, 0.6 * edge(cloud(p.x, p.y, p.z, 0.05, seed), 0.56, 0.05) * (1 - up));
  } else if (pat == "chevrons") {
    const double v = s * 6 - x * 9, f = v - floor(v);
    p.mix(mark, back * (1 - edge(x, 0.11, 0.02)) * (1 - edge(f, 0.34, 0.08)) * 0.9);
  } else p.mix(light, 0.35 * edge(cloud(p.x, p.y, p.z, 0.06, seed), 0.6, 0.06) * up);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const double seed = t.seed;
  const RGB &dark = c["dark"], &light = c["light"], &bands = c["bands"];
  const Str& pat = t.pattern;
  if (const LegPart* leg = legOf(p); leg || p.part == "palp") {
    p.set(c["legs"]);
    const std::string_view n = leg ? std::string_view(leg->piece) : "femur";
    const Str& way = t.options["rings"];
    if (way == "rings" && n != "coxa") p.mix(bands, rings(p, n == "foot" ? 3 : 2, 0.46, 0.2) * 0.95);
    if (way == "knees") p.mix(bands, n == "tibia" ? edge(p.s, 0.02, 0.03) * (1 - edge(p.s, 0.24, 0.05)) + edge(p.s, 0.86, 0.04) * 0.8 : n == "foot" ? edge(p.s, 0.06, 0.03) * (1 - edge(p.s, 0.17, 0.04)) * 0.8 : n == "femur" ? edge(p.s, 0.94, 0.03) : 0);
    p.tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.05, seed));
    if (leg) p.mix(dark, 0.75 * (1 - edge(min(p.s, 1.02 - p.s), 0.035, 0.03)));
  } else if (p.part == "jaw") p.set(c["jaws"]).tone(0.85 + 0.35 * edge(p.ny, 0.1, 0.5));
  else {
    p.set(c["coat"]).mix(dark, 0.45 * p.under(-25, 40));
    if (p.on == "lid") p.tone(1.12).mix(light, 0.12);
    if (p.part == "abdomen") hind(p, c, t);
    else if (p.part == "thorax" || p.part == "head") {
      const double x = abs(p.x);
      if (pat == "stripes") p.mix(light, (1 - edge(x, 0.036 + 0.012 * noise(p.x, p.y, p.z, 0.04, 3), 0.012)) * edge(p.round, 30, 10)).mix(light, 0.8 * edge(p.round, -22, 8) * (1 - edge(p.round, 2, 8)));
      if (pat == "spots") p.mix(light, 0.9 * (1 - edge(abs(p.round - 4), 9, 5)) * edge(noise(p.x, p.y, p.z, 0.04, 8), 0.3, 0.1));
      if (pat == "chevrons" || pat == "leaf") p.mix(light, 0.5 * edge(cloud(p.x, p.y, p.z, 0.09, seed), 0.52, 0.08) * edge(p.round, 0, 20));
    }
  }
  if (t.options["coat"] == "smooth") {
    if (p.on.empty()) p.on = "skin";
    p.mix({1, 1, 1}, 0.62 * (p.part == "abdomen" ? gloss(p, 13, {0.75, 0.62, 0.3}) : gloss(p, 20)));
  }
}

void parts(Kit& k) {
  const double h = headOf(k), brow = k.b("brow"), e = k.b("eyes"), fuzz = k.b("fuzz"), g = k.b("fangs");
  const auto H = k.local("Head", h);
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  k.eye({.at = J.eye, .r = 0.05 * h * e, .dir = {0.16, 0.04, 1}, .iris = 0.72, .pupil = 0.62, .lid = 8, .rim = 0.16, .glint = 0.3});
  // the other six: beside them, and up on the crown
  orb(k, H(0, 0.03 * brow, 0.07), 0.024 * h * e, {1, 0.32, 0.62});
  orb(k, H(0.03, 0.03 * brow, 0.0), 0.024 * h * e, {0.8, 1, 0.25});
  orb(k, H(0.02, 0.03 * brow, 0.05), 0.013 * h * e, {0.5, 1, 0.28});
  const V3 &a = J.jaws[1], &tip = J.jaws[2];
  k.sides([&](int s, const Str& side) { k.spike("fang", {{a[0] * s, a[1] + 0.012, a[2] - 0.004}, {lerp(a[0], tip[0], 0.3) * s, lerp(a[1], tip[1], 0.7), a[2] + 0.012}, {tip[0] * s, tip[1], tip[2]}}, 0.013 * h * g, k.on(side + "Fang"), {.cols = 7, .steps = 5}); });
  if (fuzz > 0.1 && k.opt("coat") != "smooth") {
    using Q = const ShagAt&;
    const double st = k.b("stout"), q = sqrt(fuzz);
    bristles(k, [](Q p) { return startsWith(p.part, "femur") || startsWith(p.part, "tibia") || startsWith(p.part, "foot") ? (p.s < 0.98 ? 0.8 : 0) : p.part == "palp" ? 0.9 : 0; }, {.len = 0.042 * q * sqrt(st), .wide = 0.0048 * sqrt(st), .gap = 0.027 / sqrt(fuzz), .rise = 0.5, .tip = 1.25, .seed = 3});
    bristles(k, [](Q p) { return p.part == "abdomen" ? 0.95 : p.part == "thorax" ? (p.round > -10 ? 0.7 : 0) : p.part == "head" ? (p.round > 28 && p.s < 0.9 ? 0.7 : 0) : p.part == "jaw" ? 0.5 : 0; }, {.len = 0.05 * q, .wide = 0.0065, .gap = 0.027 / sqrt(fuzz), .rise = 0.36, .tip = 1.2, .seed = 9});
  }
  silk(k);
  places(k, {.neck = PlacesOptions::Neck{{k.j("Head")[1] + 0.005, k.j("Head")[2] - 0.02}, {0.25, 1}}});
  // (what it carries it carries on its hind body, where no leg is in the way of a girth)
  const V3 q = k.j("Abdomen"), m = k.j("Abdomen2"), mid{0, lerp(q[1], m[1], 0.75), lerp(q[2], m[2], 0.85)};
  const Vec3 top = *k.flesh.hit(mid, {0, 1, 0});
  const Vec3 wide = *k.flesh.hit(mid, {1, 0, 0}, 2, true);
  const Vec3 n = k.flesh.normal(top.x, top.y, top.z);
  k.anchor("girth", {.bone = "Abdomen", .at = mid, .r = wide.x});
  k.anchor("saddle", {.bone = "Abdomen", .at = top, .up = {0, n.y, n.z}, .r = wide.x});
  // (the waist: wherever between its two halves it is thinnest)
  V3 waist{};
  double thin = INF;
  for (const double d : {-0.035, -0.027, -0.019, -0.011, -0.003, 0.005}) {
    const V3 at{0, q[1], q[2] + d};
    const Opt<Vec3> side = k.flesh.hit(at, {1, 0, 0}, 1, true);
    if (const double r = side ? side->x : 1; r < thin) thin = r, waist = at;
  }
  k.anchor("waist", {.bone = "Abdomen", .at = waist, .up = {0, 1, 0}, .ahead = {0, 0.1, 1}, .r = thin});
  k.anchor("rider", {.bone = "Abdomen", .at = top, .up = {0, 1, 0}, .r = wide.x});
}

SpeciesDef spider() {
  return {
    .id = "spider",
    .label = "Spider",
    .about = "Eight legs, eight eyes and a waist: a hunter that leaps, one that weaves, one as big as a hand. Drawn as big as a palm, whatever its kind is in life.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.16,
    .sliders = {
      {"legs", {"Legs", 0.7, 2}},
      {"stout", {"Stoutness of the legs", 0.4, 1.8}},
      {"head", {"Head", 0.65, 1.4}},
      {"brow", {"Height of the head", 0.7, 1.4}},
      {"belly", {"Hind body", 0.6, 1.7}},
      {"long", {"Length of the hind body", 0.7, 1.6}},
      {"eyes", {"Eyes", 0.6, 1.5}},
      {"fangs", {"Jaws", 0.6, 1.6}},
      {"fuzz", {"Hair", 0, 2}},
    },
    .options = {
      {"coat", {"Skin", {"hairy", "smooth"}}},
      {"rings", {"Legs", {"plain", "rings", "knees"}}},
      {"shape", {"Hind body", {"egg", "globe", "shoulders"}}},
    },
    .patterns = {"plain", "chevrons", "leaf", "stripes", "keyhole", "spots"},
    .colors = {{"coat", "#5b4a3e"}, {"light", "#d9c39a"}, {"dark", "#2a211d"}, {"mark", "#c9392c"}, {"legs", "#5b4a3e"}, {"bands", "#d9c39a"}, {"jaws", "#3b2a24"}, {"eyes", "#6b8f3a"}, {"fang", "#2a1a18"}},
    .breeds = {
      {"jumping", {.label = "Jumping spider", .about = "Small, furry and curious, with two huge eyes in front. It looks before it leaps.", .size = 0.62, .body = {{"legs", 0.78}, {"stout", 1.15}, {"head", 1.3}, {"brow", 1.2}, {"belly", 0.95}, {"eyes", 1.4}, {"fuzz", 1.2}, {"long", 0.95}}, .options = {{"rings", "rings"}}, .pattern = "spots", .colors = {{"coat", "#3a3a42"}, {"light", "#e9e4d6"}, {"dark", "#1d1c22"}, {"legs", "#45444c"}, {"bands", "#c9c4b8"}, {"jaws", "#2f9a86"}, {"eyes", "#5a8f5c"}, {"mark", "#e08a3c"}}}},
      {"tarantula", {.label = "Tarantula", .about = "As big as a hand and as shy as a mouse, in long hair, with bright knees.", .size = 1.35, .body = {{"legs", 1.08}, {"stout", 1.6}, {"head", 1.12}, {"brow", 1}, {"belly", 1.15}, {"eyes", 1.12}, {"fuzz", 1.7}, {"fangs", 1.25}}, .options = {{"rings", "knees"}}, .pattern = "plain", .colors = {{"coat", "#4a3831"}, {"light", "#d8b48a"}, {"dark", "#1d1614"}, {"legs", "#33282a"}, {"bands", "#e0702a"}, {"jaws", "#2a2120"}, {"eyes", "#c98a3a"}}}},
      {"widow", {.label = "Black widow", .about = "Black and glossy, all globe and thin long legs, with a red keyhole on her back for a warning.", .size = 0.7, .body = {{"legs", 1.24}, {"stout", 0.7}, {"head", 0.9}, {"brow", 1}, {"belly", 1.26}, {"eyes", 1.25}, {"fuzz", 0}, {"fangs", 0.8}}, .options = {{"coat", "smooth"}, {"shape", "globe"}}, .pattern = "keyhole", .colors = {{"coat", "#211d24"}, {"light", "#e8dccb"}, {"dark", "#100e13"}, {"legs", "#262129"}, {"bands", "#5b2a2c"}, {"jaws", "#1c181e"}, {"eyes", "#d2453a"}, {"mark", "#d5291f"}}}},
      {"orbweaver", {.label = "Orb weaver", .about = "The one that hangs a wheel of thread across the garden path, with a leaf drawn on her broad back.", .size = 0.8, .body = {{"legs", 1.08}, {"stout", 0.95}, {"head", 0.95}, {"brow", 0.95}, {"belly", 1.34}, {"eyes", 1.2}, {"fuzz", 0.7}, {"fangs", 0.85}, {"long", 0.95}}, .options = {{"rings", "rings"}, {"shape", "shoulders"}}, .pattern = "leaf", .colors = {{"coat", "#b0672c"}, {"light", "#f1d9a6"}, {"dark", "#4a2715"}, {"legs", "#c98a45"}, {"bands", "#6b3a1c"}, {"jaws", "#8a4d24"}, {"eyes", "#3c7a68"}, {"mark", "#7a3a1a"}}}},
      {"wolf", {.label = "Wolf spider", .about = "She builds no web: she runs her supper down, in a striped coat the colour of dead leaves.", .size = 0.9, .body = {{"legs", 1.16}, {"stout", 1.02}, {"head", 1.08}, {"brow", 1.1}, {"belly", 0.98}, {"long", 1.15}, {"eyes", 1.22}, {"fuzz", 1.0}, {"fangs", 1.05}}, .options = {{"rings", "rings"}}, .pattern = "stripes", .colors = {{"coat", "#6a5642"}, {"light", "#d6c199"}, {"dark", "#33271e"}, {"legs", "#7d6850"}, {"bands", "#4a3a2c"}, {"jaws", "#4a372a"}, {"eyes", "#c7a04a"}, {"mark", "#2c211a"}}}},
      {"cellar", {.label = "Cellar spider", .about = "Next to nothing on legs of no end, up in the corner of the ceiling. It shakes when it is looked at.", .size = 1, .body = {{"legs", 1.66}, {"stout", 0.8}, {"head", 0.86}, {"brow", 1.1}, {"belly", 0.74}, {"long", 1.5}, {"eyes", 1.4}, {"fuzz", 0}, {"fangs", 0.7}}, .options = {{"coat", "smooth"}, {"rings", "knees"}}, .pattern = "chevrons", .colors = {{"coat", "#cdbb9a"}, {"light", "#efe4c8"}, {"dark", "#8c7656"}, {"legs", "#cbb48c"}, {"bands", "#5f4a34"}, {"jaws", "#a58a64"}, {"eyes", "#7a8f4a"}, {"mark", "#8f7450"}}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.04, .gap = 0.011, .much = 0.4, .dark = 0.35, .light = 0.24},
    .parts = parts,
    .channels = {{"fang", {"plastic", "fang"}}, {"silk", {.kind = "plastic", .color = "#eef1f4", .ink = false}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.12 ? 1.5 : 1.0; },
    .gaits = crawl(8),
    .clips = alive(clips()),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_spider() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::spider());
}
}  // namespace fx
