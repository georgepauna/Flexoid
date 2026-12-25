#include "bird.h"

#include "../gait.h"

namespace fx::animals::bird_clips {

using namespace birds;

namespace {

using A = ClipContext;

struct Own { double neck, head, tail, tailRun, curl, graze; };
Own M(const A& a) {
  const Manner& m = a.manner;
  return {orElse(m.neck, 0.0), orElse(m.head, 0.0), orElse(m.tail, 0.0), orElse(m.tailRun, 0.0), orElse(m.curl, 0.0), orElse(m.graze, 62.0)};
}

struct Side { const char* name; char id; double g; };
constexpr Side PAIR[] = {{"Left", 'L', 1}, {"Right", 'R', -1}};

void spin(APose& p, const Str& bone, const Vec3& axis, double deg) {
  if (!p.skel.has(bone) || !deg) return;
  Quat* q = p.turns.get(bone);
  if (!q) p.turns.set(bone, Quat()), q = p.turns.get(bone);
  q->multiply(Quat().setFromAxisAngle(axis, deg * DEG));
}
/** The toes left flat on the ground when the heel comes up off it. Every clip that goes through `alive` has it done. */
void level(APose& p) {
  for (const LegDef& l : p.skel.legs) {
    const LegPose& g = p.legs[l.id];
    const double tip = g.tip * g.flat * (1 - g.free);
    if (tip > 0.5) for (const std::string_view t : TOES) if (t != "Back" && p.skel.has("LeftToe" + Str(t))) spin(p, (l.side > 0 ? "LeftToe" : "RightToe") + Str(t), Vec3(1, 0, 0), -tip);
  }
}
void neckOut(APose& p, const A& a, double k, const Gaze& look = {}) {
  const double n = birdOf(p.skel).ways.neck;
  reach(p, a, lerp(62, 16, n), lerp(0.5, 0.92, n), k, look);
}

}  // namespace

// ---- words ---------------------------------------------------------------------------------------------------------------------------------------
APose& wings(APose& p, const Wings& o, char side) {
  const auto& [joints, ways, beak, slope, rest, fans, tent, loose] = birdOf(p.skel);
  const auto& open = ways.open;
  const double s = o.spread, f = o.fold, arm = s * (rest.arm - open.arm), fore = s * (1 - 0.4 * f) * (rest.fore - open.fore), hand = s * (1 - 0.7 * f) * (rest.hand - open.hand);
  Five quills;
  for (int i = 0; i < 5; i++) quills[i] = s * (i > 2 ? 1 - 0.7 * f : 1) * (rest.quills[i] - open.quills[i]);
  const Five under{arm, fore, hand, hand, hand};
  for (const auto& [name, id, g] : PAIR) {
    if (side && side != id) continue;
    const auto t = [&, &name = name, &g = g](std::string_view b, double x, double y = 0, double z = 0) { p.turn(name + Str(b), x, y * g, z * g); };
    if (o.sweep) t("Arm", 0, -o.sweep);
    t("Arm", 0, 0, o.raise + ways.droop * (1 - smoothstep(0, 30, o.raise)));
    if (o.pitch) t("Arm", 0, -o.pitch);
    t("Arm", arm);
    // (a joint further out bends up about the line ahead of the whole wing, wherever its own bone points)
    const auto joint = [&](std::string_view b, double own, double up, double bent) {
      if (bent) t(b, -up), t(b, 0, 0, bent), t(b, own);
      else t(b, own - up);
    };
    joint("Forearm", fore, arm, o.bend * 0.45);
    joint("Hand", hand, fore, o.bend * 0.55);
    for (int i = 0; i < 5; i++) t(QUILLS()[i], quills[i] - under[i]);
  }
  return p;
}
APose& fan(APose& p, double open, double flat) {
  const BirdInfo& b = birdOf(p.skel);
  const YZ &t0 = b.joints.tail[0], &t1 = b.joints.tail[1];
  const double l = either(hypot(t1[0] - t0[0], t1[1] - t0[1]), 1), k = clamp(open / 45, -0.4, 1) * flat;
  const Vec3 axis(0, (t1[0] - t0[0]) / l, (t1[1] - t0[1]) / l), up(0, -axis.z, axis.y);
  for (const auto& [side, id, g] : PAIR) for (int i = 1; i <= b.fans; i++) {
    const Str bone = side + ("Fan" + std::to_string(i));
    spin(p, bone, up, -open * g * (static_cast<double>(i) / b.fans));
    spin(p, bone, axis, -b.tent * k * 0.8 * g);
  }
  return p;
}
APose& toes(APose& p, const Grip& o, char side) {
  static const Named<V2> usual{{"In", {0, -36}}, {"Mid", {0, -2}}, {"Out", {0, 34}}, {"Back", {0, 168}}};
  const Named<V2>& said = birdOf(p.skel).joints.toes;
  const Named<V2>& all = said.empty() ? usual : said;
  for (const auto& [name, id, g] : PAIR) if (!side || side == id) for (const std::string_view t : TOES) {
    const V2* d = all.find(t);
    if (!d) continue;
    const double out = (*d)[1], a = out * DEG;
    const Vec3 across(cos(a), 0, -sin(a) * g);
    const Str toe = name + ("Toe" + Str(t));
    if (o.shut && abs(out) < 70) spin(p, toe, Vec3(0, 1, 0), -out * g * o.shut);
    if (o.grip) spin(p, toe, across, o.grip * 0.55), spin(p, name + ("Tip" + Str(t)), across, o.grip);
  }
  return p;
}
APose& tread(APose& p) {
  for (const LegDef& l : p.skel.legs) {
    const double c = clamp(p.legs[l.id].curl / 40, 0, 1.3);
    if (c > 0.01) toes(p, {.grip = 26 * c, .shut = 0.85 * min(1.0, c)}, l.side > 0 ? 'L' : 'R');
  }
  return p;
}
APose& dangling(APose& p, std::string_view id, double k, const V4& to, double splay) {
  if (k <= 0) return p;
  const auto& l = birdOf(p.skel).joints.leg;
  const auto way = [](const YZ& a, const YZ& b) { return atan2(b[1] - a[1], -(b[0] - a[0])) / DEG; };
  const V4 rest{way(l.hip, l.knee), way(l.knee, l.hock), way(l.hock, l.ball), 90};
  List<double> joints;
  double before = 0;
  for (int i = 0; i < 4; i++) {
    const double turn = to[i] - p.up - rest[i];
    joints.push_back(turn - before);
    before = turn;
  }
  return p.leg(id, {.splay = splay * k, .free = k, .joints = joints});
}
APose& over(APose& p, const A& a, double side) {
  p.x += (0.86 * side * abs(p.skel.where("LeftToe").x)) / a.L;
  p.roll -= 3 * side;
  return p;
}
double darts(double t, const V2* k, int n, double quick) {
  double v = k[0][1];
  for (int i = 1; i < n; i++) v = lerp(v, k[i][1], smoothstep(k[i][0], k[i][0] + quick, t));
  return v;
}
void carried(APose& p, const A& a, double run) {
  const Own m = M(a);
  p.neck({.up = m.neck}).head({.up = m.head}).tail({.up = lerp(m.tail, m.tailRun, run), .curl = m.curl});
}
void reach(APose& p, const A& a, double up, double much, double k, const Gaze& look) {
  const Skel& s = p.skel;
  const ChestAt c = chestOf(p, a.L);
  const Vec3 root = (s.where(s.roles.neck.empty() ? "Head" : s.roles.neck[0]) - s.where("Chest")).applyQuaternion(c.q).add(c.at);
  const double N = neckLength(s) * much;
  neckTo(p, a.L, root + Vec3(0, sin(up * DEG) * N, cos(up * DEG) * N), look, k);
}
Wings beat(double u, const BirdWays::Beat& o, double much, double mid) {
  const double v = u - floor(u), d = 0.56;
  const bool down = v < d;
  const double f = down ? v / d : (v - d) / (1 - d), e = 0.5 - 0.5 * cos(PI * f), h = down ? 1 - e : e;
  return {
    .raise = mid + much * lerp(-o.down, o.up, h),
    .sweep = much * (down ? lerp(-6, 13, e) : lerp(13, -6, e)),
    .fold = down ? 0 : o.fold * sin(PI * pow(f, 0.8)),
    .bend = much * (down ? 14 * sin(PI * f) : -34 * sin(PI * f)),
    .pitch = down ? 9 * sin(PI * f) : -12 * sin(PI * f),
  };
}
void flight(APose& p, const A& a, double k, const Flight& o) {
  const BirdInfo& b = birdOf(p.skel);
  p.up += (4 - b.slope * 0.92 + o.up) * k;
  p.roll -= o.bank * k;
  const double legs = o.legs * k;
  if (b.ways.legs == "up") dangling(p, "*", legs, {72, -64, 66, 40}, 4), toes(p, {.grip = 42 * legs, .shut = 0.7 * legs});
  else dangling(p, "*", legs, {16, -74, -88, -84}, -3), toes(p, {.grip = 10 * legs, .shut = 0.9 * legs});
  p.tail({.up = -(M(a).tail + 8) * k + clamp(-o.up * 0.4, -10, 10) * k});
  const List<YZ>& t = b.joints.tail;
  const double rise = atan2(t[1][0] - t[0][0], -(t[1][1] - t[0][1])) / DEG;
  p.tail({.up = -clamp(rise + b.slope * 0.5, -20, 60) * 0.8 * k});
  fan(p, orElse(o.fan, b.ways.fan) * k);
}
void brood(APose& p, const A& a, double k, double neck) {
  const double e = smoothstep(0, 1, k);
  p.lie = e;
  // (the knees of a long-legged one need room under it)
  p.sink = -0.26 * max(0.0, a.L - 0.48) * e;
  p.up -= birdOf(p.skel).slope * 0.55 * e;
  p.leg("*", {.out = 0.02 * e, .ahead = 0.12 * e, .lay = e, .splay = 10 * e});
  const Vec3 at = headAt(p, {.up = -0.2, .ahead = -0.1}) + Vec3(p.x, p.y, p.z) * a.L;
  if (neck > 0) neckTo(p, a.L, at, {}, e * neck);
}
void tuck(APose& p, const A& a, double k) {
  if (k <= 0) return;
  const Skel& s = p.skel;
  const ChestAt c = chestOf(p, a.L);
  const Vec3 &el = s.where("LeftForearm"), &sh = s.where("LeftArm");
  const double N = neckLength(s), e = smoothstep(0, 1, k);
  const Vec3 to = Vec3(lerp(sh.x, el.x, 0.5) * 0.72, max(sh.y, el.y) + 0.1 * N, lerp(sh.z, el.z, 0.25)).sub(s.where("Chest")).applyQuaternion(c.q).add(c.at);
  // (round by its left, and up on the way: not through its own neck)
  Vec3 mid = headAt(p, {.up = -0.05, .ahead = -0.25, .left = 0.42}) + Vec3(p.x, p.y, p.z) * a.L;
  neckTo(p, a.L, e < 0.5 ? headAt(p).lerp(mid, e * 2) : mid.lerp(to, e * 2 - 1), {.up = -16 * e, .left = 158 * e, .tilt = -10 * e, .arch = -e}, min(1.0, k * 4));
}
Wings settle(APose& p, double t) {
  const double r = ring(t, 5.5, 0.6);
  p.tail({.left = 11 * ring(t - 0.05, 6.5, 0.7)});
  p.roll += 1.5 * r;
  return {.spread = 0.04 * abs(r), .raise = t > 0 && t < 0.9 ? 9 * abs(r) : 0};
}

// ---- what hangs on it shakes ---------------------------------------------------------------------------------------------------------------------
namespace {

constexpr int SAMPLES = 72;
/** Where the head is all through a clip, for each clip a skeleton has played: how it looks up and to its left, how it is tilted, and how far ahead and aside it is. */
struct Heads { List<std::pair<std::shared_ptr<const AnimalClip>, List<Five>>> of; };

/** A clip after which what is loose swings on. */
struct Alive {
  std::shared_ptr<const AnimalClip> clip;

  const List<Five>& heads(const Skel& s, const A& a) const {
    Heads& all = s.kept.get<Heads>([] { return Heads(); });
    for (const auto& [c, h] : all.of) if (c == clip) return h;
    List<Five> h;
    const double long_ = either(neckLength(s), 0.1);
    for (int i = 0; i <= SAMPLES; i++) {
      APose p(s);
      const double u = static_cast<double>(i) / SAMPLES;
      clip->fn(p, u * a.length, clip->length.isGait() && clip->strides ? mod(u * clip->strides, 1) : u, a);
      ChestAt c = chestOf(p, a.L);
      Str from = "Chest";
      const auto on = [&](const Str& b) {
        c.at.add((s.where(b) - s.where(from)).applyQuaternion(c.q));
        if (const Quat* t = p.turns.get(b)) c.q.multiply(*t);
        from = b;
      };
      for (const Str& b : s.roles.neck) on(b);
      on("Head");
      const Vec3 f = Vec3(0, 0, 1).applyQuaternion(c.q), side = Vec3(1, 0, 0).applyQuaternion(c.q);
      h.push_back({asin(clamp(f.y, -1, 1)) / DEG, atan2(f.x, f.z) / DEG, asin(clamp(side.y, -1, 1)) / DEG, (c.at.z / long_) * 55, (c.at.x / long_) * 55});
    }
    all.of.emplace_back(clip, std::move(h));
    return all.of.back().second;
  }

  void operator()(APose& p, double t, double u, const A& a) const {
    clip->fn(p, t, u, a);
    level(p);
    const Named<double>& loose = birdOf(p.skel).loose;
    if (loose.empty()) return;
    const List<Five>& h = heads(p.skel, a);
    const double long_ = clip->length.isGait() ? gaitTime(a.gaits[clip->length.gait], a.leg) * (clip->strides ? clip->strides : 1) : clip->length.seconds, at = clamp(t / a.length, 0, 1);
    const auto get = [&](double v, int k) {
      const double x = (clip->loop ? v - floor(v) : clamp(v, 0, 1)) * SAMPLES;
      const int i = min(SAMPLES - 1, static_cast<int>(floor(x)));
      return lerp(h[i][k], h[i + 1][k], x - i);
    };
    // where the head was, felt through a spring
    Five lag{};
    double sum = 0;
    for (int i = 1; i <= 14; i++) {
      const double s = i * 0.03, g = exp(-s / 0.13) * sin(TAU * 3.1 * s);
      sum += g;
      for (int k = 0; k < 5; k++) {
        double d = get(at - s / long_, k) - get(at, k);
        if (k == 1) d -= 360 * round(d / 360);
        lag[k] += g * d;
      }
    }
    for (double& v : lag) v = clamp(v / either(sum, 1), -38, 38);
    const auto [up, left, tilt, z, x] = lag;
    for (const auto& [n, w] : loose) {
      const double m = abs(w), s = sign(w), nod = clamp((-up * 0.6 + z * s) * m, -42, 42), sway = clamp((-(left * 0.6 + x) * s + tilt * 0.5) * m, -42, 42);
      if (p.skel.has(n)) p.turn(n, nod, 0, sway);
      else p.turn("Left" + n, nod, 0, sway), p.turn("Right" + n, nod, 0, sway);
    }
  }
};

Clips alive(const Clips& clips) {
  Clips out = clips;
  for (auto& [name, c] : out) if (name != "Stand") c = bird_clips::alive(c);
  return out;
}

}  // namespace

AnimalClip alive(const AnimalClip& clip) { return clip.with({.fn = Alive{std::make_shared<const AnimalClip>(clip)}}); }
OwnClips alive(const OwnClips& clips) {
  OwnClips out = clips;
  for (auto& [name, c] : out) if (c && name != "Stand") c = alive(*c);
  return out;
}

// ---- the clips -------------------------------------------------------------------------------------------------------------------------------------
void felled(APose& p, const A& a, double k) {
  p.roll += 84 * k;
  p.lie = smoothstep(0.3, 1, k);
  p.sink = 0.03;
  const double f = smoothstep(0.1, 0.8, k);
  dangling(p, "L", f, {52, -6, 30, 62}, 8);
  // (the one it falls on is drawn in at once, or it would go into the ground)
  p.leg("R", {.up = 0.6 * smoothstep(0, 0.25, k), .flat = 1 - smoothstep(0.1, 0.4, k)});
  dangling(p, "R", smoothstep(0.06, 0.5, k), {74, -40, 60, 96}, 0);
  toes(p, {.grip = 34 * f}, 'L');
  toes(p, {.grip = 44 * smoothstep(0.25, 0.7, k), .shut = 0.6 * smoothstep(0, 0.3, k)}, 'R');
  p.neck({.up = -26 * f, .tilt = -34 * f}).head({.up = -8 * f, .tilt = -14 * f});
  p.tail({.up = -(M(a).tail + 8) * f});
  p.jaw(14 * f);
}

namespace {

/** On the way: the head is held where it is over the ground while the body goes on under it, and then thrust ahead, twice a stride. */
void bob(APose& p, const A& a, double u, double step, double k = 1) {
  const double much = birdOf(p.skel).ways.bob, N = neckLength(p.skel), A = min((step * a.L) / 2, (p.skel.roles.neck.size() > 2 ? 0.8 : 0.5) * N) * much * k;
  const double h = mod(u * 2 + 0.62, 1), f = 0.56, v = h < f ? 0 : (h - f) / (1 - f), m = (-1 / f) * (1 - f);
  const double z = h < f ? 0.5 - h / f : (2 * pow(v, 3) - 3 * v * v + 1) * -0.5 + (pow(v, 3) - 2 * v * v + v) * m + (-2 * pow(v, 3) + 3 * v * v) * 0.5 + (pow(v, 3) - v * v) * m;
  const double n = M(a).neck;
  neckTo(p, a.L, headAt(p, {.up = -0.03 - 0.03 * wave(v * 0.5) + 0.004 * n, .ahead = (A * z) / N - 0.004 * n}) + Vec3(0, p.y * a.L * 0.25, 0), {.up = M(a).head - 3 * wave(v * 0.5)});
}
void walk(APose& p, const A& a, double u, Gait g, const StrideWay& o = {}) {
  const double waddle = birdOf(p.skel).ways.waddle, w = waddle - 1, tame = clamp(sqrt(a.leg / 0.1), 0.5, 1);
  // (the legs of a chick go so fast that they cannot bend as far as a hen's)
  g.curl = orElse(g.curl, 0.0) * tame;
  g.tip = orElse(g.tip, 0.0) * tame;
  g.roll = orElse(g.roll, 0.0) * waddle;
  g.sway = orElse(g.sway, 0.0) * (1 + 0.9 * waddle);
  g.bend = orElse(g.bend, 0.0) * 0.5;
  stride(p, g, u, o);
  p.turn(p.skel.names[0], 0, 3 * waddle * wave(u + 0.25));
  p.tail({.up = 3 * wave(u * 2 + 0.1), .left = 5 * (1 + 0.6 * w) * wave(u + 0.1)});
  tread(p);
}
void turning(APose& p, const A& a, double u, int way) {
  carried(p, a);
  walk(p, a, u, a.gaits["walk"], {.much = 0.5, .turn = static_cast<double>(way)});
  // (the head is there first, in two jerks)
  const double l = way * (24 + 14 * wave(u * 2));
  neckTo(p, a.L, headAt(p, {.left = 0.12 * way}), {.up = M(a).head, .left = l});
}
/** The nibble of a beak going through feathers. */
void nibble(APose& p, double t, double k) { p.jaw((5 + 5 * wave(t * 7)) * k).head({.up = 2.5 * wave(t * 7 + 0.3) * k, .left = 2 * wave(t * 3.5) * k}); }
/** So much higher as well: how high the trunk is, or a part of it. */
Vec3 raised(const APose& p, const A& a, double much) { return {0, p.y * a.L * much, 0}; }

}  // namespace

const Clips& BIRD() {
  constexpr auto clip = clipOf;
  static const Clips all = alive(Clips{
    {"Stand", clip("Stand as modelled", "stand", 1, true, [](APose&) {}, {})},
    {"Idle", clip("Stand", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the weight on one leg, then on the other, and a foot drawn up for a moment as if it were cold
      const double side = keys(t, {{0, 0.3}, {1.6, 0.35}, {2.5, 1}, {4.4, 1}, {5.3, -0.35}, {6.3, -0.2}, {7, 0.3}}), lift = hold(t, 2.55, 3, 3.9, 4.35);
      over(p, a, side);
      p.breathe(u * 3, 0.8);
      p.leg("R", {.up = 0.24 * lift, .ahead = 0.06 * lift, .flat = 1 - lift, .curl = 30 * lift});
      toes(p, {.grip = 34 * lift, .shut = 0.7 * lift}, 'R');
      const double left = darts(t, {{0, 0}, {0.5, 16}, {1.35, 27}, {2.1, -8}, {3.3, -30}, {4.6, -12}, {5.6, 4}, {6.6, 0}}), up = darts(t, {{0, 0}, {0.5, 4}, {2.1, -5}, {3.3, 6}, {5.6, 0}}), tilt = darts(t, {{0, 0}, {1.35, 12}, {2.1, 0}, {3.32, -14}, {4.6, 0}});
      p.neck({.up = up, .left = left * 0.5}).head({.up = -up * 0.6, .left = left * 0.5, .tilt = tilt});
      p.tail({.up = 2.5 * wave(u * 2) + 7 * hold(t, 4.7, 4.78, 4.8, 5), .left = 7 * ring(t - 4.8, 5, 0.5)});
      wings(p, {.raise = 7 * hold(t, 5.7, 5.8, 5.85, 6.05)});
      p.blink(blinks(t, 0.55, 2.15, 3.35, 5.65));
    }, {})},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double left = darts(t, {{0, 0}, {0.4, 34}, {1.0, 58}, {1.9, 46}, {2.6, -14}, {3.2, -52}, {4.1, -66}, {4.9, -30}, {5.7, 12}, {6.5, 0}}), up = darts(t, {{0, 0}, {0.4, 8}, {1.9, 2}, {2.6, 10}, {4.1, -4}, {5.7, 12}, {6.5, 0}}), tilt = darts(t, {{0, 0}, {1, 16}, {1.9, -6}, {3.2, -18}, {4.9, 4}, {6.5, 0}});
      over(p, a, -left / 90);
      p.spine({.left = left * 0.1});
      p.breathe(u * 3, 0.7);
      neckTo(p, a.L, headAt(p, {.up = 0.07 + up * 0.008, .left = left * 0.0022}), {.up = up * 0.6 + M(a).head, .left = left, .tilt = tilt});
      p.tail({.up = 3 * wave(u * 2), .left = -left * 0.08});
      p.blink(blinks(t, 0.42, 1.02, 2.62, 4.12, 5.72));
    }, {})},
    {"Alert", clip("Prick itself up", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.up += 7;
      p.y += 0.05;
      const double left = darts(t, {{0, 0}, {0.9, 18}, {1.7, -16}, {2.9, -4}, {3.5, 0}}, 0.07), tilt = darts(t, {{0, 0}, {0.9, -5}, {1.7, 8}, {2.9, 0}}, 0.07);
      neckTo(p, a.L, headAt(p, {.up = 0.2, .ahead = -0.04, .left = left * 0.002}), {.up = M(a).head, .left = left, .tilt = tilt});
      p.tail({.up = 12});
      wings(p, {.raise = 4});
      p.breathe(u * 4, 0.5);
      p.blink(blinks(t, 1.72));
    }, {})},

    {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.3);
      walk(p, a, u, a.gaits["walk"]);
      bob(p, a, u, a.gaits["walk"].stride);
    }, {})},
    {"Run", clip("Run", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.up -= 9;
      // (low, so that a leg is never at its full stretch, where it would snap)
      const Gait& g = a.gaits["trot"];
      walk(p, a, u, g.with({.carry = orElse(g.carry, 0.0) - 0.09}));
      p.neck({.up = -10});
      neckTo(p, a.L, headAt(p, {.up = -0.12, .ahead = 0.34}) + Vec3(0, p.y * a.L * 0.4, 0.012 * wave(u * 2)), {.up = M(a).head + 3 * wave(u * 2 + 0.2)});
      wings(p, {.spread = 0.16 + 0.05 * wave(u * 2), .raise = 17 + 8 * wave(u * 2 + 0.15)});
      p.tail({.up = 4 + 5 * wave(u * 2 + 0.3)});
    }, {})},
    {"WalkBack", clip("Walk backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.up += 4;
      walk(p, a, 1 - u, a.gaits["walk"].with({.bob = {.much = 0.01, .times = 2, .at = 0}}), {.much = 0.55});
      neckTo(p, a.L, headAt(p, {.up = 0.05, .ahead = -0.05 + 0.05 * wave(u * 2)}), {.up = M(a).head});
    }, {.speed = -0.55})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { turning(p, a, u, 1); }, {})},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { turning(p, a, u, -1); }, {})},
    {"Sneak", clip("Stalk", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      p.up -= 6;
      walk(p, a, u, a.gaits["stalk"].with({.lift = 0.25, .carry = -0.12, .roll = 1.5}));
      // (a foot is held in the air before it is put down, and the head goes ahead as slowly)
      neckTo(p, a.L, headAt(p, {.up = -0.3, .ahead = 0.3 + 0.08 * wave(u * 2)}), {.up = M(a).head - 6});
      p.tail({.up = -8});
    }, {})},
    {"Hop", clip("Hop", "move", "bound", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.3);
      Gait g = a.gaits["bound"];
      const double down = g.down, air = hold(u, down * 0.7, down + 0.14, 0.78, 0.95);
      g.take({.beats = {{"L", 0}, {"R", 0}}, .curl = 34, .tip = 22, .pitch = {.much = 7, .at = 0.2}, .roll = 0, .bend = 0});
      g.arch = {}, g.bob = {}, g.nod = {};
      stride(p, g, u);
      tread(p);
      // down on both feet, and up between them as a thing thrown up is
      const double v = clamp((u - down) / (1 - down), 0, 1);
      p.y += -0.13 * cos((TAU * (u - down * 0.5)) / (2 * down)) * (u < down ? 1 : 0) + 4 * v * (1 - v) * 0.26;
      p.leg("*", {.up = max(p.legs["L"].up, 4 * v * (1 - v) * 0.38)});
      neckTo(p, a.L, headAt(p, {.up = -0.05, .ahead = 0.07}) + raised(p, a, p.skel.roles.neck.size() > 2 ? 0.6 : 0.92), {.up = M(a).head});
      p.tail({.up = 9 * wave(u + 0.15)});
      wings(p, {.raise = 5 * air});
    }, {})},
    {"Jump", clip("Jump", "move", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double crouch = hold(t, 0, 0.26, 0.3, 0.4), land = hold(t, 0.84, 0.94, 0.98, 1.2), air = hold(t, 0.36, 0.44, 0.76, 0.88), v = clamp((t - 0.38) / 0.48, 0, 1), rise = 4 * v * (1 - v) * 0.8;
      p.y += rise - 0.3 * crouch - 0.26 * land;
      p.up += -13 * crouch + 9 * hold(t, 0.36, 0.44, 0.5, 0.64) + 5 * hold(t, 0.66, 0.8, 0.84, 0.95);
      p.leg("*", {.up = rise + 0.16 * hold(t, 0.46, 0.6, 0.64, 0.8), .ahead = 0.14 * hold(t, 0.6, 0.78, 0.82, 0.95) - 0.12 * hold(t, 0.34, 0.42, 0.44, 0.56), .flat = 1 - air, .tip = 30 * hold(t, 0.3, 0.38, 0.38, 0.44), .curl = 40 * hold(t, 0.42, 0.52, 0.62, 0.76)});
      tread(p);
      const double w = hold(t, 0.12, 0.34, 0.9, 1.05);
      Wings f = beat(clamp((t - 0.3) * 4.4, 0, 2.6), birdOf(p.skel).ways.beat, 0.8);
      f.spread = w, f.raise *= w;
      wings(p, f);
      fan(p, 34 * w);
      neckTo(p, a.L, headAt(p, {.up = 0.1 * air - 0.14 * crouch - 0.1 * land, .ahead = 0.1 * crouch}) + raised(p, a, 0.8), {.up = M(a).head});
    }, {.marks = {{"leap", 0.38}, {"land", 0.86}}})},

    // ---- food
    {"Peck", clip("Peck", "eat", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.32, 1}, {1.2, 1}, {1.55, 0}}), jab = hold(t, 0.24, 0.32, 0.34, 0.44) + hold(t, 0.56, 0.62, 0.64, 0.74) + hold(t, 0.8, 0.86, 0.88, 1);
      beakTo(p, a.L, k, 0.2 - 0.19 * jab, M(a).graze + 8 * jab);
      p.jaw(14 * hold(t, 0.2, 0.28, 0.31, 0.36) + 12 * hold(t, 0.52, 0.58, 0.61, 0.66) + 12 * hold(t, 0.76, 0.82, 0.85, 0.9) + 8 * wave(t * 5) * hold(t, 1.2, 1.3, 1.5, 1.6));
      p.tail({.up = 10 * k});
      p.blink(blinks(t, 0.32, 0.62, 0.86));
    }, {.into = "Idle", .marks = {{"peck", 0.33}}})},
    {"EatStart", clip("Head down to eat", "eat", 0.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      beakTo(p, a.L, ramp(t, 0, 0.6), 0.16, M(a).graze);
      p.tail({.up = 10 * ramp(t, 0, 0.6)});
    }, {.into = "Eat"})},
    {"Eat", clip("Eat off the ground", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      double jab = 0, open = 0;
      for (const double b : {0.35, 0.8, 1.1, 2.2, 2.55, 3.4}) jab += hold(t, b - 0.09, b, b + 0.03, b + 0.16), open += 15 * hold(t, b - 0.1, b - 0.03, b, b + 0.04);
      const double left = darts(t, {{0, 0}, {0.55, 0.1}, {1.35, -0.14}, {2.3, -0.04}, {2.9, 0.08}, {3.7, 0}}), look = darts(t, {{0, 0}, {0.5, 9}, {1.35, -14}, {1.8, 10}, {2.9, 7}, {3.7, 0}}), up = hold(t, 1.35, 1.5, 1.85, 2.05);
      over(p, a, 0.3 * wave(u));
      beakTo(p, a.L, 1, 0.16 - 0.15 * jab + 0.32 * up, M(a).graze + 6 * jab - 22 * up, {.left = left, .look = look});
      p.jaw(open + (6 + 6 * wave(t * 6)) * up);
      p.tail({.up = 10 + 3 * jab, .left = 4 * wave(u * 2)});
      p.blink(blinks(t, 0.35, 1.1, 2.2, 3.4));
    }, {.marks = {{"peck", 0.35}}})},
    {"EatEnd", clip("Head up again", "eat", 0.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      beakTo(p, a.L, 1 - ramp(t, 0, 0.6), 0.16, M(a).graze);
      p.tail({.up = 10 * (1 - ramp(t, 0, 0.6))});
      p.jaw((5 + 5 * wave(t * 6)) * hold(t, 0.1, 0.2, 0.5, 0.65));
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the beak dipped and filled, and the head put back to let it run down
      const double k = keys(t, {{0, 0}, {0.6, 1}, {1.15, 1}, {1.7, 0}, {4, 0}}), back = hold(t, 1.35, 1.95, 2.9, 3.5);
      beakTo(p, a.L, k, 0.015, M(a).graze - 14);
      if (back > 0) neckTo(p, a.L, headAt(p, {.up = 0.12, .ahead = -0.06}), {.up = 46}, back);
      p.jaw(9 * hold(t, 0.45, 0.6, 1, 1.15) + (3.5 + 3.5 * wave(t * 5)) * back);
      p.up += 3 * back;
      p.breathe(u * 2, 0.5);
      p.tail({.up = 9 * k - 4 * back});
      p.blink(max(0.55 * back, blinks(t, 0.7, 3.6)));
    }, {.marks = {{"dip", 0.65}}})},
    {"Preen", clip("Preen", "feel", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const Skel& s = p.skel;
      const Vec3 &w = s.where("LeftHand"), &e = s.where("LeftForearm"), &c = s.where("Chest"), &h = s.where("Head");
      const double N = neckLength(s);
      // the breast; then under the lifted wing, from its bend back along the feathers; then the other shoulder
      const double breast = hold(t, 0.2, 0.7, 1.7, 2.1), wing = hold(t, 2.1, 2.7, 4.5, 5), other = hold(t, 5, 5.4, 6.3, 6.8), run = lerp(0, 1, (t - 2.7) / 1.8);
      p.breathe(u * 3, 0.7);
      over(p, a, -0.45 * wing + 0.4 * other);
      if (breast > 0) neckTo(p, a.L, {0.12 * N, lerp(c.y, h.y, 0.55), h.z + 0.05 * N}, {.up = -92, .left = 10}, breast);
      if (wing > 0) neckTo(p, a.L, {w.x + 0.32 * N, lerp(w.y, e.y, 0.7) + 0.42 * N + 0.02 * wave(t * 2), lerp(w.z, e.z, 0.15 + 0.5 * clamp(run, 0, 1)) + 0.16 * N}, {.up = -46, .left = 146, .tilt = -8}, wing);
      if (other > 0) neckTo(p, a.L, {-0.5 * N, lerp(c.y, h.y, 0.72), c.z + 0.35 * N}, {.up = -52, .left = -108}, other);
      nibble(p, t, max(breast, wing, other));
      wings(p, {.spread = 0.12 * wing, .raise = 26 * wing}, 'L');
      wings(p, {.raise = 8 * other}, 'R');
      p.tail({.up = -4 * wing, .left = -10 * wing + 6 * other});
      p.blink(max(0.5 * max(breast, wing, other), blinks(t, 2.1, 5, 6.5)));
    }, {})},

    // ---- voice and feelings
    {"Call", clip("Call", "voice", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.35, 1.35, 1.65), n = hold(t, 0.32, 0.4, 0.55, 0.66) + hold(t, 0.8, 0.88, 1.12, 1.28);
      p.up += 5 * k;
      neckTo(p, a.L, headAt(p, {.up = 0.12 * k, .ahead = 0.1 * k + 0.08 * n}), {.up = M(a).head + 12 * k + 8 * n});
      p.jaw(26 * n + 2 * n * wave(t * 12));
      p.spine({.arch = 4 * hold(t, 0.1, 0.3, 0.32, 0.42) - 5 * n});
      p.tail({.up = 4 * k - 8 * n});
      wings(p, {.raise = 5 * n});
      p.blink(0.35 * n);
    }, {.into = "Idle", .marks = {{"call", 0.34}}})},
    {"Happy", clip("Happy", "feel", 1.6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // from one foot to the other, with its wings fluttering
      const double s = wave(u), l = max(0.0, wave(u - 0.08)), r = max(0.0, -wave(u - 0.08));
      over(p, a, -0.75 * s);
      p.y += 0.05 * abs(s) - 0.05;
      p.leg("L", {.up = 0.26 * l, .flat = 1 - l, .curl = 36 * l}).leg("R", {.up = 0.26 * r, .flat = 1 - r, .curl = 36 * r});
      tread(p);
      p.up += 6 + 4 * wave(u * 2);
      neckTo(p, a.L, headAt(p, {.up = 0.1 + 0.06 * wave(u * 2 + 0.1), .left = 0.12 * s}), {.up = 8 + 5 * wave(u * 2 + 0.2), .tilt = 16 * s});
      wings(p, {.spread = 0.34, .raise = 34 + 17 * wave(t * 5), .bend = 8 * wave(t * 5 - 0.2)});
      p.tail({.up = 9, .left = 14 * wave(u * 2 + 0.2)});
      fan(p, 16);
      p.jaw(8 + 6 * wave(u * 4));
      p.blink(0.3);
    }, {})},
    {"Scared", clip("Cower", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.42;
      p.up -= 7;
      p.leg("*", {.out = 0.06});
      p.x += 0.006 * wave(t * 12.5);
      const double left = darts(t, {{0, -14}, {0.5, 16}, {1.1, -20}, {1.7, 10}, {2.2, -14}}, 0.07);
      neckTo(p, a.L, headAt(p, {.up = -0.34, .ahead = -0.1, .left = 0.02 * wave(t * 12.5)}) + raised(p, a, 0.8), {.up = 6, .left = left, .tilt = left * 0.3});
      wings(p, {.spread = 0.08, .raise = 13 + 2 * wave(t * 12.5)});
      p.tail({.up = -16, .left = 2 * wave(t * 12.5)});
      fan(p, -8);
      p.breathe(u * 6, 1.3);
      p.blink(0.05 + blinks(t, 0.52, 1.72));
    }, {})},
    {"FlapStand", clip("Stand up and flap", "feel", 2.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto& b = birdOf(p.skel).ways.beat;
      const double k = hold(t, 0.12, 0.42, 1.55, 1.9), dip = hold(t, 0, 0.16, 0.18, 0.36), n = max(0.0, t - 0.32) * b.rate;
      p.y += -0.12 * dip + 0.12 * k + 0.02 * k * wave(n);
      p.up += (26 - min(20.0, birdOf(p.skel).slope * 0.4)) * k - 6 * dip;
      p.leg("*", {.tip = 24 * k});
      neckTo(p, a.L, headAt(p, {.up = 0.12 * k, .ahead = 0.05 * k}) + raised(p, a, 0.5), {.up = M(a).head + 6 * k});
      Wings f = beat(n, b, 0.85, 88);
      const Wings s = settle(p, t - 1.85);
      f.raise = f.raise * k + s.raise, f.spread = 0.92 * k + s.spread;
      wings(p, f);
      fan(p, 26 * k);
      p.blink(blinks(t, 1.9));
    }, {.into = "Idle"})},
    {"ShakeOff", clip("Shake its feathers", "feel", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto f = [&](double d) { return hold(t, 0.15 + d, 0.35 + d, 0.85 + d, 1.15 + d) * wave(t * 6.5 - d * 2.4); };
      const double k = hold(t, 0, 0.25, 1, 1.45);
      p.leg("*", {.out = 0.05 * k});
      p.y -= 0.08 * k;
      p.up -= 6 * k;
      p.roll += 7 * f(0.12);
      p.neck({.up = -14 * k, .tilt = 20 * f(0.04)}).head({.left = 12 * f(0.03), .tilt = 24 * f(0)});
      wings(p, {.spread = 0.09 * k, .raise = 17 * k + 9 * f(0.15)}, 'L');
      wings(p, {.spread = 0.09 * k, .raise = 17 * k - 9 * f(0.15)}, 'R');
      p.tail({.up = 6 * k, .left = 24 * f(0.3)});
      fan(p, 18 * k);
      p.blink(hold(t, 0.1, 0.2, 0.95, 1.1));
    }, {.into = "Idle"})},
    {"Stretch", clip("Stretch a wing and a leg", "feel", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the wing and the leg of one side out behind; then both wings bent up over the back
      const double k = hold(t, 0.15, 0.9, 1.4, 1.9), up = hold(t, 1.9, 2.4, 2.7, 3.15);
      over(p, a, -0.92 * min(1.0, 1.3 * k));
      p.up -= 9 * k - 5 * up;
      p.y += 0.05 * up + 0.03 * k;
      const double lift = smoothstep(0, 0.4, k), back = smoothstep(0.3, 1, k);
      p.leg("L", {.up = 0.5 * lift, .flat = 1 - lift, .curl = 50 * lift});
      dangling(p, "L", back, {-30, -62, -58, -70}, 6);
      // (the toes shut as they pass over the ground, and spread when they are out behind)
      toes(p, {.grip = 200 * back * (1 - back) - 8 * back, .shut = 3.4 * back * (1 - back)}, 'L');
      wings(p, {.spread = 0.95 * k + 0.4 * up, .raise = 26 * k + 124 * up, .sweep = -34 * k, .fold = 0.6 * up, .bend = -14 * k}, 'L');
      wings(p, {.spread = 0.4 * up, .raise = 124 * up, .fold = 0.6 * up}, 'R');
      p.tail({.up = -6 * k, .left = 16 * k});
      fan(p, 30 * k);
      neckTo(p, a.L, headAt(p, {.up = -0.1 * k - 0.1 * up, .ahead = 0.16 * k + 0.3 * up, .left = -0.14 * k}), {.up = M(a).head, .left = 4 * k});
      p.blink(hold(t, 0.6, 1, 1.4, 1.7));
    }, {.into = "Idle"})},

    // ---- rest
    {"SitDown", clip("Settle down", "rest", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      p.up += 5 * hold(t, 0.1, 0.4, 0.5, 1);
      brood(p, a, keys(t, {{0, 0}, {0.18, 0.02}, {0.95, 1}, {1.6, 1}}));
      // (a shuffle, to get what is under it where it should be)
      p.roll += 4 * hold(t, 0.95, 1.05, 1.3, 1.6) * wave(t * 3.4);
      p.tail({.left = 8 * hold(t, 0.95, 1.05, 1.3, 1.6) * wave(t * 3.4 - 0.2)});
      wings(p, {.raise = 9 * hold(t, 0.4, 0.8, 1.1, 1.5)});
      p.blink(blinks(t, 1));
    }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      brood(p, a, 1);
      p.breathe(u * 3, 1.2);
      const double left = darts(t, {{0, 0}, {0.8, 22}, {2, 30}, {3, -18}, {4.4, -6}, {5.4, 0}}), tilt = darts(t, {{0, 0}, {2, 12}, {3, -8}, {4.4, 0}});
      p.neck({.left = left * 0.5}).head({.left = left * 0.5, .tilt = tilt});
      p.roll += 1.6 * hold(t, 3.5, 3.6, 3.9, 4.1) * wave(t * 4);
      wings(p, {.raise = 4 + wave(u * 3) + 5 * hold(t, 3.5, 3.65, 3.8, 4.1)});
      p.tail({.up = 1.5 * wave(u * 3)});
      p.blink(max(blinks(t, 0.82, 3.02, 5.42), 0.8 * hold(t, 4.5, 4.75, 5, 5.3)));
    }, {})},
    {"StandUp", clip("Stand up from sitting", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      p.up -= 9 * hold(t, 0, 0.3, 0.4, 0.85);
      brood(p, a, 1 - ramp(t, 0.12, 0.85));
      p.tail({.left = 9 * ring(t - 0.8, 5, 0.5)});
      wings(p, {.raise = 8 * hold(t, 0.1, 0.35, 0.5, 0.95)});
    }, {.into = "Idle"})},
    {"FallAsleep", clip("Put its head under its wing", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it nods, starts, and gives in
      const double nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.2, 2.5);
      brood(p, a, 1, 1 - smoothstep(0, 0.15, k));
      p.neck({.up = -14 * nod}).head({.up = -10 * nod});
      tuck(p, a, k);
      wings(p, {.raise = 4 + 12 * hold(t, 1.7, 2.2, 2.35, 2.7)}, 'L');
      wings(p, {.raise = 4}, 'R');
      p.blink(keys(t, {{0, 0}, {0.7, 0.9}, {1, 0.1}, {2.2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep with its head under its wing", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      brood(p, a, 1, 0);
      tuck(p, a, 1);
      p.breathe(u, 1.8);
      wings(p, {.raise = 4 + 1.5 * wave(u) + 4 * hold(t, 3.4, 3.5, 3.55, 3.8)}, 'L');
      wings(p, {.raise = 4 + 1.5 * wave(u)}, 'R');
      p.tail({.up = 1.5 * wave(u)});
      p.blink(1);
    }, {})},
    {"Perch", clip("Sit on a branch", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // (its feet stand on y = 0, on the top of the branch, with the toes shut round it)
      p.y -= 0.3;
      p.up += 5 + 2.5 * wave(u + 0.1);
      p.leg("*", {.out = -0.04});
      toes(p, {.grip = 24 + 2 * wave(u + 0.1)});
      p.z += 0.012 * wave(u);
      p.breathe(u * 3);
      const double left = darts(t, {{0, 0}, {0.7, 26}, {1.8, 8}, {2.7, -34}, {3.9, -20}, {5.1, 0}}), tilt = darts(t, {{0, 0}, {0.7, 8}, {1.8, 0}, {2.7, -12}, {5.1, 0}});
      neckTo(p, a.L, headAt(p, {.up = -0.12, .left = left * 0.002}) + raised(p, a, 0.75), {.up = M(a).head, .left = left, .tilt = tilt});
      p.tail({.up = -6 + 4 * wave(u + 0.3) + 8 * hold(t, 4.2, 4.28, 4.3, 4.5)});
      wings(p, {.raise = 6 * hold(t, 4.2, 4.35, 4.4, 4.7)});
      p.blink(blinks(t, 0.72, 2.72, 5.12));
    }, {})},

    // ---- in the air: how high is the caller's
    {"TakeOff", clip("Take off", "air", 1.15, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto& b = birdOf(p.skel).ways.beat;
      const double crouch = hold(t, 0, 0.26, 0.3, 0.42), k = ramp(t, 0.4, 0.95), leap = hold(t, 0.32, 0.46, 0.5, 0.95);
      p.y += -0.34 * crouch + 0.5 * leap;
      p.up += -8 * crouch + 26 * hold(t, 0.32, 0.5, 0.6, 1.1);
      p.leg("*", {.up = 0.5 * leap * (1 - k), .ahead = -0.3 * leap, .flat = 1 - smoothstep(0.42, 0.55, t), .tip = 40 * hold(t, 0.3, 0.4, 0.45, 0.6)});
      flight(p, a, k);
      // the wings go up in the crouch and come down as the feet leave; three beats, the last ends as Fly begins
      const double w = ramp(t, 0.08, 0.32);
      Wings f = t < 0.32 ? Wings{.raise = (90 + b.up) * w, .fold = 0.5 * (1 - w)} : beat((t - 0.32) / (0.83 / 3), b);
      f.spread = 0.2 + 0.8 * w - 0.2 * (1 - w);
      wings(p, f);
      const double e = ramp(t, 0.25, 0.6);
      neckTo(p, a.L, headAt(p, {.up = -0.12 * crouch, .ahead = 0.12 * crouch}) + raised(p, a, 0.7), {.up = 10 * crouch}, 1 - e);
      neckOut(p, a, e);
    }, {.into = "Fly", .marks = {{"leave", 0.42}}})},
    {"Fly", clip("Fly", "air", 0.34, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const auto& b = birdOf(p.skel).ways.beat;
      p.y += 0.11 * sin(TAU * (u - 0.3)) * (b.up + b.down) / 96;
      flight(p, a, 1, {.up = 2.5 * sin(TAU * (u - 0.1))});
      Wings f = beat(u, b);
      f.spread = 1;
      wings(p, f);
      neckOut(p, a, 1);
    }, {.speed = 11})},
    {"Glide", clip("Glide", "air", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      flight(p, a, 1, {.up = -2 + 1.5 * wave(u * 2), .bank = 5 * s});
      wings(p, {.spread = 1, .raise = 94 + 3 * s + 1.5 * wave(u * 3), .bend = 5 + 2 * wave(u * 3 + 0.1), .pitch = 3}, 'L');
      wings(p, {.spread = 1, .raise = 94 - 3 * s + 1.5 * wave(u * 3 + 0.2), .bend = 5 + 2 * wave(u * 3 + 0.3), .pitch = 3}, 'R');
      neckOut(p, a, 1, {.left = darts(t, {{0, 0}, {1.2, 9}, {2.6, -7}, {3.6, 0}}), .tilt = -5 * s});
      p.tail({.left = 5 * s});
      p.blink(blinks(t, 1.22, 2.62));
    }, {.speed = 12})},
    {"Soar", clip("Soar in a circle", "air", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      flight(p, a, 1, {.up = 1 + wave(u * 2), .bank = 17 + 3 * wave(u), .fan = birdOf(p.skel).ways.fan * 1.4});
      // wide open, the fingers bent up by the air, the inner wing a little shorter
      wings(p, {.spread = 0.96, .raise = 98 + 2 * wave(u * 2), .sweep = 5, .bend = 13 + 3 * wave(u * 3)}, 'L');
      wings(p, {.spread = 1, .raise = 98 + 2 * wave(u * 2 + 0.1), .sweep = 7, .bend = 16 + 3 * wave(u * 3 + 0.2)}, 'R');
      neckOut(p, a, 1, {.up = -10, .left = 12 + darts(t, {{0, 0}, {1, 16}, {2.7, -20}, {4.2, 6}, {5.8, 0}}), .tilt = -9});
      p.tail({.left = -8 + 4 * wave(u * 2)}).turn("Tail1", 0, 0, 9 + 4 * wave(u));
      p.blink(blinks(t, 1.02, 4.22));
    }, {.speed = 9})},
    {"Land", clip("Land", "air", 1.35, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it stands up in the air against its own wings, the feet ahead; then the knees take it and the wings are put away
      const BirdWays& ways = birdOf(p.skel).ways;
      const double k = 1 - ramp(t, 0.1, 0.6), brake = hold(t, 0, 0.35, 0.5, 0.75), hit = hold(t, 0.58, 0.72, 0.78, 1.1), shut = 1 - ramp(t, 0.74, 1.02);
      p.up += 30 * brake - 8 * hit;
      flight(p, a, k);
      p.y -= 0.3 * hit;
      if (t < 0.6) {
        const double r = ramp(t, 0.05, 0.4) * (1 - ramp(t, 0.42, 0.6));
        dangling(p, "*", max(k, r), {lerp(72, 60, r), lerp(-64, 0, r), lerp(66, 44, r), lerp(40, 112, r)}, 6);
        if (ways.legs == "behind") dangling(p, "*", max(k, r), {lerp(16, 60, r), lerp(-74, 0, r), lerp(-88, 44, r), lerp(-84, 112, r)}, 4);
      }
      Wings f = beat(t / 0.24, ways.beat, 1 - 0.3 * ramp(t, 0.5, 0.75), 84);
      const Wings s = settle(p, t - 1);
      f.raise = f.raise * shut + s.raise, f.spread = shut + s.spread, f.sweep = 18 * brake * shut;
      wings(p, f);
      fan(p, 40 * brake * (1 - k) + 14 * hit);
      const double e = ramp(t, 0.1, 0.55);
      neckOut(p, a, 1 - e);
      neckTo(p, a.L, headAt(p, {.up = -0.14 * hit, .ahead = 0.1 * hit + 0.06 * brake}) + raised(p, a, 0.7), {.up = M(a).head - 6 * brake}, e);
      p.blink(blinks(t, 0.72));
    }, {.into = "Idle", .marks = {{"touch", 0.6}}})},

    // (sitting on the water, which is y = 0)
    {"Swim", clip("Swim", "water", 1.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.through = true;
      p.draft = waterline(p.skel, a.L, 1.25);
      p.up += 2 + 1.2 * wave(u * 2) - birdOf(p.skel).slope * 0.5;
      p.y += 0.014 * wave(u * 2 + 0.2);
      p.roll += 1.6 * wave(u + 0.05);
      p.turn(p.skel.names[0], 0, 2.5 * wave(u + 0.3));
      // a foot pushes back with its toes spread and comes ahead with them shut
      for (const char id : {'L', 'R'}) {
        const double v = mod(u + (id == 'L' ? 0 : 0.5), 1);
        const bool push = v < 0.42;
        const double e = push ? smoothstep(0, 0.42, v) : 1 - smoothstep(0.42, 1, v), up = push ? 0 : sin((PI * (v - 0.42)) / 0.58);
        dangling(p, {&id, 1}, 1, {lerp(48, 30, e), lerp(-30, -52, e), lerp(58, -38, e) + 10 * up, lerp(112, 20, e) - 50 * up}, 4);
        toes(p, {.grip = 24 * up - 4, .shut = 0.85 * up}, id);
      }
      const double b = birdOf(p.skel).ways.bob;
      neckTo(p, a.L, headAt(p, {.up = -0.03, .ahead = 0.03 + (0.05 + 0.07 * b) * wave(u * 2 + 0.1)}), {.up = M(a).head});
      p.tail({.up = 2 * wave(u * 2), .left = 6 * wave(u + 0.55)});
    }, {.speed = 1.6})},

    // ---- fight
    {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.16;
      p.up -= 9;
      p.leg("L", {.ahead = 0.14}).leg("R", {.ahead = -0.1});
      neckTo(p, a.L, headAt(p, {.up = -0.42 + 0.02 * wave(t * 10), .ahead = 0.42 + 0.06 * wave(u * 2), .left = 0.08 * wave(u)}), {.up = M(a).head - 2, .left = 6 * wave(u), .tilt = 4 * wave(u + 0.2)});
      p.jaw(18 + 3 * wave(t * 10));
      wings(p, {.spread = 0.42, .raise = 38 + 3 * wave(t * 5), .bend = -6, .pitch = -14});
      p.tail({.up = 14});
      fan(p, 38);
      p.breathe(u * 4, 1.2);
      p.blink(0.12);
    }, {})},
    {"Attack", clip("Fly at it", "fight", 1.25, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a crouch, a leap with the feet first, a stab of the beak on the way down
      const auto& b = birdOf(p.skel).ways.beat;
      const double w = hold(t, 0, 0.24, 0.27, 0.36), v = clamp((t - 0.34) / 0.5, 0, 1), rise = 4 * v * (1 - v) * 0.62, kick = hold(t, 0.38, 0.52, 0.6, 0.78), stab = hold(t, 0.68, 0.8, 0.85, 1.02), land = hold(t, 0.82, 0.92, 0.96, 1.25), on = hold(t, 0.3, 0.6, 0.9, 1.25);
      p.y += -0.3 * w + rise - 0.22 * land;
      p.z += -0.12 * w + 0.36 * on;
      p.up += -8 * w + 26 * kick - 13 * stab;
      p.leg("*", {.ahead = 0.36 * on, .flat = 1 - hold(t, 0.34, 0.42, 0.74, 0.84)});
      for (const char id : {'L', 'R'}) {
        const double d = id == 'L' ? 0 : 0.07, c = hold(t, 0.38 + d, 0.52 + d, 0.6 + d, 0.74 + d);
        p.leg({&id, 1}, {.up = rise + 0.5 * c, .ahead = 0.36 * on + 0.52 * c, .curl = -20 * c});
        toes(p, {.grip = -16 * hold(t, 0.4 + d, 0.52 + d, 0.54 + d, 0.6 + d) + 40 * hold(t, 0.56 + d, 0.64 + d, 0.68 + d, 0.8 + d)}, id);
      }
      const double k = hold(t, 0.1, 0.32, 0.85, 1.1);
      Wings f = beat(max(0.0, t - 0.3) * b.rate * 0.9, b, 0.9, 92);
      f.raise *= k, f.spread = 0.9 * k;
      wings(p, f);
      fan(p, 38 * k);
      neckTo(p, a.L, headAt(p, {.up = -0.1 * w + 0.1 * kick - 0.34 * stab, .ahead = 0.05 * w - 0.12 * kick + 0.62 * stab}) + Vec3(0, p.y * a.L * 0.7, p.z * a.L * 0.9), {.up = 6 * kick - 24 * stab});
      p.jaw(20 * hold(t, 0.4, 0.5, 0.7, 0.8) + 10 * hold(t, 0.85, 0.9, 1, 1.1));
    }, {.into = "Idle", .marks = {{"kick", 0.54}, {"peck", 0.82}}})},
    {"Hurt", clip("Hit", "fight", 0.85, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.24, 0.72}, {0.66, -0.06}, {0.85, 0}});
      p.x -= 0.14 * k;
      p.z -= 0.1 * k;
      p.y -= 0.2 * k;
      p.roll += 13 * k;
      p.up += 8 * k;
      p.neck({.up = 14 * k, .left = 20 * k, .tilt = 14 * k}).head({.up = 10 * k, .tilt = 12 * k});
      p.jaw(26 * hold(t, 0, 0.07, 0.22, 0.42));
      wings(p, {.spread = 0.42 * max(0.0, k), .raise = 58 * k + 12 * ring(t - 0.1, 6, 0.5) * hold(t, 0.1, 0.12, 0.5, 0.7)});
      p.leg("L", {.out = 0.06 * k, .up = 0.16 * hold(t, 0.02, 0.1, 0.16, 0.32), .curl = 24 * k});
      p.tail({.up = -16 * k});
      fan(p, 28 * k);
      p.blink(hold(t, 0, 0.05, 0.26, 0.42));
    }, {.into = "Idle"})},
    {"Die", clip("Fall and lie dead", "fight", 2.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double b = hold(t, 0, 0.3, 0.55, 0.95), k = max(0.0, keys(t, {{0.4, 0}, {1.05, 1.03}, {1.24, 0.985}, {1.4, 1}}));
      p.y -= 0.22 * b * (1 - 1.5 * min(k, 1.0));
      p.up += 10 * hold(t, 0, 0.12, 0.2, 0.5) - 6 * b;
      felled(p, a, k);
      p.neck({.up = 26 * hold(t, 0, 0.12, 0.3, 0.8), .left = 14 * hold(t, 0.1, 0.3, 0.4, 0.8)}).head({.tilt = 6 * ring(t - 1.1, 2.4, 0.5)});
      // the wings fly up, and the one that is on top falls half open over it
      const double w = hold(t, 0, 0.16, 0.42, 0.85), end = ramp(t, 0.8, 1.3);
      wings(p, {.spread = 0.6 * w + 0.3 * end, .raise = 74 * w + 9 * ring(t - 0.1, 5, 0.7) * w + 16 * end + 5 * ring(t - 1.25, 3, 0.5)}, 'L');
      wings(p, {.spread = 0.6 * w * (1 - k), .raise = 74 * w * (1 - k)}, 'R');
      fan(p, 20 * w);
      p.blink(ramp(t, 1.2, 1.55));
    }, {.into = "Dead", .marks = {{"fall", 1.05}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      carried(p, a);
      felled(p, a, 1);
      wings(p, {.spread = 0.3, .raise = 16}, 'L');
      p.blink(1);
    }, {})},
  });
  return all;
}

}  // namespace fx::animals::bird_clips

namespace fx {
void bring_animals_clips_bird() {
  // (every species of the plan asks for it)
  if (!animals::CLIP_PLANS().has("bird")) animals::registerPlan("bird", animals::bird_clips::BIRD());
}
}  // namespace fx
