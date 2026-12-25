#include "crawler.h"

namespace fx::animals::crawler_clips {

using namespace crawlers;

namespace {

using A = ClipContext;
struct Flank { Str name; int g; char s; };
const std::array<Flank, 2>& PAIR() { static const std::array<Flank, 2> both{Flank{"Left", 1, 'L'}, Flank{"Right", -1, 'R'}}; return both; }
/** One side, and what is told apart by it: how many degrees, or how much of a round or how many seconds later. */
struct Of2 { char s; double d; };
bool meant(const Flank& f, char side) { return !side || side == f.s; }
Str id(char side, int leg) { return side + std::to_string(leg); }
Str arm(char side) { return Str(1, side) + "A"; }
/** Legs on a side. */
int perSide(const APose& p) { return static_cast<int>(crawlerOf(p.skel).walk.size()) / 2; }
bool armed(const APose& p) { return !crawlerOf(p.skel).arms.empty(); }

/** What `drawIn` asked of a leg, in units: brought to leg lengths where the clip's own is known (`Alive`, which takes the pose out again). */
struct Drawn { Str id; double out, ahead; };
std::unordered_map<const APose*, List<Drawn>>& allDrawn() { static thread_local PerThread<std::unordered_map<const APose*, List<Drawn>>> all; return all(); }

APose& thin(APose& p, const Str& name, const Bend& o, char side) {
  int n = 0;
  while (p.skel.has("Left" + name + std::to_string(n + 1))) n++;
  for (const Flank& f : PAIR()) if (meant(f, side)) for (int i = 0; i < n; i++) {
    const double w = o.wave * wave(o.at - (0.4 * i) / n), root = i ? 0 : 1;
    p.turn(f.name + name + std::to_string(i + 1), -(o.up * (i ? 0.3 / max(1, n - 1) : 0.7) + o.curl / n + w), o.out * root * f.g, 0);
  }
  return p;
}

}  // namespace

// ---- words -------------------------------------------------------------------------------------------------------------------------------------
APose& jaws(APose& p, double open, char side) {
  const auto& [x, y, z] = crawlerOf(p.skel).ways.jaw;
  for (const Flank& f : PAIR()) if (meant(f, side)) p.turn(f.name + "Jaw", x * open, y * open * f.g, z * open * f.g).turn(f.name + "Fang", -58 * open);
  return p;
}
APose& claws(APose& p, double open, char side) {
  const CrawlerInfo& info = crawlerOf(p.skel);
  const auto& [x, y, z] = info.ways.clawOver;
  for (const Flank& f : PAIR()) if (meant(f, side)) {
    const Str finger = f.name + "Finger";
    if (!p.skel.has(finger)) continue;
    // (it turns in the plane of the two fingers)
    const auto& t = info.joints.arms->at;
    Vec3 way((t[4][0] - t[2][0]) * f.g, t[4][1] - t[2][1], t[4][2] - t[2][2]);
    way.normalize();
    const Vec3 ax = way.cross(Vec3(x * f.g, y, z)).normalize();
    p.turns.remove(finger);
    spin(p, finger, {ax.x, ax.y, ax.z}, abs(open - info.ways.clawOpen) < 0.01 ? 0.01 : open - info.ways.clawOpen);
  }
  return p;
}
APose& wrist(APose& p, const Wrist& o, char side) {
  for (const Flank& f : PAIR()) if (meant(f, side)) p.turn(f.name + "Claw", -o.up, o.out * f.g, -o.over * f.g);
  return p;
}
APose& feel(APose& p, const Bend& o, char side) { return thin(p, "Feeler", o, side); }
APose& palps(APose& p, const Bend& o, char side) { return thin(p, "Palp", o, side); }
APose& tail(APose& p, const Hind& o) {
  const List<Str>& b = p.skel.roles.back;
  for (size_t i = 0; i < b.size(); i++) p.turn(b[i], (i ? 0 : o.up) + o.curl / b.size(), -o.left / b.size());
  return p;
}
APose& gaze(APose& p, const Turn& o, double eyes) {
  const double h = crawlerOf(p.skel).ways.head, chest = p.skel.roles.front.empty() ? 0 : 0.35;
  const auto& [up, left, tilt] = o;
  p.head({.up = up * h * (1 - chest), .left = left * h * (1 - chest), .tilt = tilt * h});
  if (chest) p.spine({.arch = -up * h * chest * 2, .left = left * h * chest * 2});
  p.left += left * (1 - h) * 0.55;
  p.up += up * (1 - h) * 0.6;
  p.roll -= tilt * (1 - h) * 0.6;
  return p.look(clamp(left * eyes, -24, 24), clamp(up * eyes, -16, 16));
}
APose& squat(APose& p, const A& a, double k, bool all) {
  if (k) p.y -= (lowest(p, a.L) / a.L) * k * (all ? 1 : crawlerOf(p.skel).ways.low);
  return p;
}
APose& drawIn(APose& p, double k, double much) {
  const Vec3& root = p.skel.at[0];
  for (const Str& i : legIds(p, "W")) {
    const LegDef& l = legDef(p.skel, i);
    const Vec3& r = p.skel.where(l.toe);
    allDrawn()[&p].push_back({i, (-(r.x - root.x) * l.side) * much * k, -(r.z - root.z) * much * k});
  }
  return p;
}
APose& onBack(APose& p, const A& a, double k, double way, double down) {
  if (crawlerOf(p.skel).ways.sideways) p.up += 180 * k;
  else p.roll += 180 * k * way;
  p.y -= (lowest(p, a.L) / a.L) * down;
  return p;
}
APose& curlUp(APose& p, double k, double open) {
  if (k <= 0) return p;
  const Vec3& root = p.skel.at[0];
  for (const Str& i : legIds(p, "W")) {
    const LegDef& l = legDef(p.skel, i);
    const Vec3& h = p.skel.where(l.bones[0]);
    const double way = atan2(h.z - root.z, (h.x - root.x) * l.side * 1.6 + 0.02) / DEG;
    point(p, i, k, {.way = way * lerp(0.7, 1, open), .up = lerp(-82, -34, open), .far = lerp(0.45, 0.8, open)});
  }
  return p;
}
APose& go(APose& p, const A& a, const Gait& gait, double u, const Way& o) {
  const CrawlerInfo& info = crawlerOf(p.skel);
  const List<LegPose> kept = mapped(info.arms, [&](const Str& i) { return p.legs[i]; });
  const double yaw = info.ways.sideways && !o.straight && !o.side && !o.turn ? -78 : 0;
  stride(p, gait, u, {.much = o.much, .back = o.back, .side = o.side, .turn = o.turn});
  for (size_t i = 0; i < kept.size(); i++) p.legs[info.arms[i]] = kept[i];
  if (yaw) {
    // the whole of it stands across its way, and its feet with it
    p.left += yaw;
    const double c = cos(yaw * DEG), s = sin(yaw * DEG);
    const Vec3& root = p.skel.at[0];
    for (const Str& i : legIds(p, "W")) {
      const LegDef& l = legDef(p.skel, i);
      const Vec3& r = p.skel.where(l.toe);
      const double x = r.x - root.x, z = r.z - root.z;
      p.shift(i, {.out = ((x * c + z * s - x) * l.side) / a.L, .ahead = (-x * s + z * c - z) / a.L, .toe = yaw * l.side});
    }
  }
  return p;
}
APose& cases(APose& p, double open, char side) {
  const auto& [x, y, z] = crawlerOf(p.skel).ways.caseOpen;
  for (const Flank& f : PAIR()) if (meant(f, side)) p.turn(f.name + "Case", 0, y * open * f.g).turn(f.name + "Case", x * open, 0, z * open * f.g);
  return p;
}
APose& wings(APose& p, double open, double up, char side) {
  const auto& all = crawlerOf(p.skel).ways.wings;
  for (size_t i = 0; i < all.size(); i++) {
    const auto& w = all[i];
    const auto& [x, y, z] = w.open;
    const double q = i ? clamp(up * 0.85, -1, 1) : up;
    for (const Flank& f : PAIR()) if (meant(f, side)) {
      const Str name = f.name + (i ? "Hind" : "Wing");
      p.turn(name, 0, 0, (q > 0 ? q * w.beat[0] : q * w.beat[1]) * open * f.g);
      p.turn(name, 0, y * open * f.g).turn(name, x * open + 16 * q * open, 0, z * open * f.g);
      if (w.grow) {
        const double g2 = lerp(1, w.grow, clamp(open, 0, 1));
        p.scales.set(name, {g2, g2, g2});
        p.turn(name, 0.2);
      }
      if (w.tip) p.turn(name + "Tip", (*w.tip)[0] * open, (*w.tip)[1] * open * f.g, (*w.tip)[2] * open * f.g + 14 * q * open * f.g);
    }
  }
  return p;
}
APose& aloft(APose& p, const A&, double k, const Aloft& o) {
  const int n = perSide(p);
  p.up += (crawlerOf(p.skel).ways.air + o.up) * k;
  p.roll -= o.bank * k;
  for (int i = 1; i <= n; i++) {
    const double f = static_cast<double>(i - 1) / max(1, n - 1);
    for (char s : {'L', 'R'}) point(p, id(s, i), k, {.way = lerp(58, -64, f), .up = lerp(-34, -48, f) + (s == 'L' ? 4 : -3), .far = lerp(0.62, 0.8, f)});
  }
  return p;
}
APose& fidget(APose& p, double u, double n, double much) {
  const double m = much * crawlerOf(p.skel).ways.fidget;
  const auto w = [&](double at) { return wave(u * n + at); };
  feel(p, {.up = 7 * m * w(0), .out = 8 * m * wave(u * (n + 1) + 0.2), .wave = 5 * m, .at = u * n}, 'L');
  feel(p, {.up = 6 * m * w(0.36), .out = 9 * m * wave(u * (n + 1) + 0.62), .wave = 5 * m, .at = u * n + 0.3}, 'R');
  palps(p, {.up = 9 * m * wave(u * 2 * n), .curl = 6 * m * wave(u * 2 * n + 0.2)}, 'L');
  palps(p, {.up = 9 * m * wave(u * 2 * n + 0.45), .curl = 6 * m * wave(u * 2 * n + 0.7)}, 'R');
  return p;
}
APose& breathe(APose& p, double at, double much) {
  const double s = wave(at) * much;
  p.y += 0.02 * s;
  if (const auto& back = p.skel.roles.back; !back.empty()) p.turn(back[0], 1.4 * s + 0.2), p.scales.set(back[0], {1 + 0.014 * s, 1 + 0.02 * s, 1 + 0.008 * s});
  return p;
}

namespace {

/** A clip at the end of which it is worked out what its words have asked for. */
struct Alive {
  ClipFn fn;
  bool still;

  void operator()(APose& p, double t, double u, const A& a) const {
    fn(p, t, u, a);
    if (!still && armed(p)) for (const Flank& f : PAIR()) if (!p.turns.has(f.name + "Finger")) claws(p, 4, f.s);
    if (const auto it = allDrawn().find(&p); it != allDrawn().end()) {
      for (const Drawn& d : it->second) p.shift(d.id, {.out = d.out / a.L, .ahead = d.ahead / a.L});
      allDrawn().erase(it);
    }
    settle(p, a.L);
  }
};
AnimalClip alive(const Str& name, const AnimalClip& c) { return c.fn.target<Alive>() ? c : c.with({.fn = Alive{c.fn, name == "Stand"}}); }

}  // namespace

OwnClips alive(const OwnClips& clips) {
  OwnClips out = clips;
  for (auto& [name, c] : out) if (c) c = alive(name, *c);
  return out;
}
OwnClips alive(const Clips& plan, const OwnClips& own) {
  OwnClips all;
  for (const auto& [name, c] : plan) all[name] = c;
  for (const auto& [name, c] : own) all[name] = c;
  return alive(all);
}

// ---- poses several clips share -------------------------------------------------------------------------------------------------------------------------
void lie(APose& p, const A& a, double k) {
  drawIn(p, k, 0.24);
  if (armed(p)) lift(p, a.L, "A", k, {.out = -0.35, .up = -0.12, .ahead = -0.12});
  squat(p, a, k);
}
void sit(APose& p, const A& a, double k) {
  p.up += 30 * k;
  tail(p, {.up = 6 * k});
  squat(p, a, k, true);
  p.shift("H", {.out = 0.1 * k, .ahead = 0.25 * k});
  if (armed(p)) return void(lift(p, a.L, "A", k, {.out = -0.3, .up = -0.1, .ahead = -0.1}));
  for (const auto& [s, d] : {Of2{'L', 0}, Of2{'R', 6}}) {
    point(p, id(s, 1), k, {.way = 62 + d, .up = -26 - d, .far = 0.6});
    if (perSide(p) > 3) point(p, id(s, 2), k, {.way = 34 + d, .up = -34, .far = 0.66});
  }
}
void bow(APose& p, const A& a, double k, double y, double nose) {
  if (k <= 0) return;
  const V3& m = crawlerOf(p.skel).mouth;
  const Vec3& root = p.skel.at[0];
  const double up = p.up - nose * k, r = up * DEG;
  p.up = up;
  const double h = root.y + p.y * a.L + (m[1] - root.y) * cos(r) + (m[2] - root.z) * sin(r);
  p.y -= ((h - y * a.L) / a.L) * k;
  p.z += 0.08 * k;
}
void menace(APose& p, double k, double d) {
  for (const auto& [name, g, s] : PAIR()) {
    if (armed(p)) { point(p, arm(s), k, {.way = 34, .up = 44 + 6 * d * g, .far = 0.92}); continue; }
    point(p, id(s, 1), k, {.way = 50 + 5 * d * g, .up = 58 + 7 * d * g, .far = 0.92});
    if (perSide(p) > 3) point(p, id(s, 2), k * 0.55, {.way = 34, .up = 30, .far = 0.9});
  }
}
double beatAt(double t, double rate) {
  const double v = t * rate - floor(t * rate);
  return v < 0.44 ? cos((PI * v) / 0.44) : -cos((PI * (v - 0.44)) / 0.56);
}

namespace {

void dead(APose& p, double k, double open) {
  curlUp(p, k, open);
  if (armed(p)) for (const auto& [s, w] : {Of2{'L', 30}, Of2{'R', 44}}) point(p, arm(s), k, {.way = w, .up = lerp(-36, -6, open), .far = 0.62}), claws(p, 11, s);
  palps(p, {.curl = -30 * k});
}
void asleep(APose& p, double k) {
  gaze(p, {.up = -k, .tilt = 6 * k}, 0);
  feel(p, {.up = -13 * k, .out = 14 * k, .curl = -10 * k});
  palps(p, {.up = 3 * k});
}
/** Its food brought up to its mouth in turns by the pincers or by what stands by its jaws, `k` of the way, `u` along a round of three bites. */
void eats(APose& p, double k, double u) {
  const V3& m = crawlerOf(p.skel).mouth;
  jaws(p, k * (0.35 + 0.35 * wave(u * 6)));
  palps(p, {.up = k * 14 * wave(u * 6 + 0.1), .curl = 12 * k}, 'L');
  palps(p, {.up = -k * 14 * wave(u * 6 + 0.1), .curl = 12 * k}, 'R');
  for (const auto& [s, d] : {Of2{'L', 0}, Of2{'R', 0.5}}) {
    if (!armed(p)) { p.shift(id(s, 1), {.out = -0.3 * k, .up = 0.16 * k * max(0, wave(u * 3 + d)), .ahead = -0.1 * k}); continue; }
    // down to the ground, a pinch of it, up to the mouth
    const double v = 0.5 - 0.5 * wave(u * 3 + d + 0.25), low = p.skel.where(s == 'L' ? "LeftWrist" : "RightWrist").y;
    bring(p, arm(s), k, {lerp(0.2, 0.1, v), lerp(low * 0.62, m[1] + 0.02, v), lerp(m[2] + 0.16, m[2] + 0.1, v)});
    wrist(p, {.up = k * lerp(-26, 16, v), .out = -k * lerp(24, 62, v)}, s);
    claws(p, 5 + 18 * k * hold(mod(u * 3 + d, 1), 0.05, 0.2, 0.25, 0.35), s);
  }
}
/** Round on the spot. */
void turnRound(APose& p, double u, const A& a, int way) {
  go(p, a, "walk", u, {.much = 0.62, .turn = static_cast<double>(way)});
  gaze(p, {.left = 24.0 * way});
  fidget(p, u, 1, 0.7);
  tail(p, {.left = -7.0 * way});
}
void sidestep(APose& p, double u, const A& a, int way) {
  go(p, a, "walk", u, {.side = 0.8 * way});
  gaze(p, {.left = 10.0 * way});
  fidget(p, u, 1, 0.7);
}
/** From one of `k` (seconds, and how much) to the next in jerks: quickly there, then quite still. */
double jerks(double t, std::initializer_list<V2> k) {
  double v = (*k.begin())[1];
  for (const V2* i = k.begin() + 1; i != k.end(); i++) v = lerp(v, (*i)[1], smoothstep((*i)[0], (*i)[0] + 0.16, t));
  return v;
}

/** A plan's own clips, each made ready to play. */
Clips ready(std::initializer_list<std::pair<Str, AnimalClip>> clips) {
  Clips out;
  for (const auto& [name, c] : clips) out[name] = alive(name, c);
  return out;
}

}  // namespace

const Clips& CRAWLER() {
  static const Clips all = ready({
    {"Stand", clipOf("Stand as modelled", "stand", 1, true, [](APose&) {})},
    {"Idle", clipOf("Stand", "stand", 6, true, [](APose& p, double t, double u) {
      p.x += 0.07 * wave(u);
      p.roll -= 1.2 * wave(u);
      breathe(p, u * 3);
      fidget(p, u, 4);
      gaze(p, {.up = 4 * wave(u + 0.2), .left = 12 * hold(t, 0.8, 0.95, 2.3, 2.45) - 10 * hold(t, 3.6, 3.72, 4.9, 5.1), .tilt = 7 * hold(t, 3.8, 3.95, 4.8, 5)});
      tail(p, {.left = 3 * wave(u + 0.1)});
      tap(p, "R2", hold(t, 1.5, 1.6, 1.62, 1.74)).shift("L3", {.up = 0.4 * hold(t, 4.2, 4.3, 4.32, 4.44)});
      if (armed(p)) {
        p.leg("LA", {.up = 0.06 * wave(u * 2)}).leg("RA", {.up = 0.06 * wave(u * 2 + 0.4)});
        claws(p, 4 + 14 * hold(t, 2.4, 2.5, 2.55, 2.62) + 14 * hold(t, 2.7, 2.8, 2.82, 2.9), 'L');
        claws(p, 4 + 12 * hold(t, 5, 5.12, 5.2, 5.3), 'R');
      }
      p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
    })},
    {"LookAround", clipOf("Look about", "stand", 6, true, [](APose& p, double t, double u) {
      const double l = jerks(t, {{0, 0}, {0.6, 24}, {1.1, 40}, {2.4, 14}, {2.9, -26}, {3.4, -42}, {4.9, -12}, {5.5, 0}}), up = jerks(t, {{0, 0}, {1.1, 9}, {1.9, -4}, {3.4, 13}, {4.2, 2}, {5.5, 0}});
      gaze(p, {.up = up, .left = l, .tilt = l * 0.16});
      p.x -= l * 0.002;
      breathe(p, u * 3, 0.8);
      fidget(p, u, 4, 0.7);
      feel(p, {.up = 8});
      tap(p, "L1", armed(p) ? 0 : hold(t, 1.05, 1.13, 1.16, 1.26)).shift("R1", {.up = 0.4 * hold(t, 3.35, 3.43, 3.45, 3.55)});
      p.blink(blinks(t, 0.62, 2.95, 5.3));
    })},
    {"Alert", clipOf("Stop and listen", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      p.y += 0.24;
      p.up += 7;
      gaze(p, {.up = 6, .left = 7 * hold(t, 1, 1.08, 2, 2.1) - 6 * hold(t, 2.6, 2.68, 3.4, 3.5)});
      feel(p, {.up = 20, .out = 4 + 7 * wave(u * 2), .curl = 8});
      palps(p, {.up = 10});
      tail(p, {.up = 4});
      breathe(p, u * 4, 0.5);
      if (armed(p)) lift(p, a.L, "A", 1, {.out = 0.1, .up = 0.3}), claws(p, 20);
      else point(p, "R1", hold(t, 0.2, 0.45, 3.4, 3.8), {.way = 56, .up = 14 + 3 * wave(u * 3), .far = 0.74});
      p.blink(blinks(t, 3.1));
    })},

    {"Walk", clipOf("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "walk", u);
      fidget(p, u, 1, 0.8);
      tail(p, {.left = 3 * wave(u + 0.15)});
      if (crawlerOf(p.skel).ways.sideways) gaze(p, {.up = 2, .left = 26}, 0.8);
      if (armed(p)) lift(p, a.L, "LA", 1, {.up = 0.08 + 0.08 * wave(u * 2), .ahead = 0.04 * wave(u)}), lift(p, a.L, "RA", 1, {.up = 0.08 + 0.08 * wave(u * 2 + 0.2), .ahead = -0.04 * wave(u)});
    })},
    {"Run", clipOf("Run", "move", "run", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "run", u);
      p.up -= 3;
      feel(p, {.up = 6, .out = -8, .wave = 7, .at = u});
      palps(p, {.up = 16});
      tail(p, {.up = 4 + 3 * wave(u * 2), .left = 4 * wave(u + 0.15)});
      if (crawlerOf(p.skel).ways.sideways) gaze(p, {.up = 2, .left = 30}, 0.8);
      if (armed(p)) lift(p, a.L, "A", 1, {.out = 0.05, .up = 0.3 + 0.12 * wave(u * 2 + 0.1)}), claws(p, 14);
    })},
    {"WalkBack", clipOf("Walk backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "walk", 1 - u, {.much = 0.6});
      p.up += 3;
      feel(p, {.up = 10, .wave = 6, .at = u});
      palps(p, {.up = 8 + 6 * wave(u * 2)});
    }, {.speed = -0.6})},
    {"TurnLeft", clipOf("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { turnRound(p, u, a, 1); })},
    {"TurnRight", clipOf("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { turnRound(p, u, a, -1); })},
    {"SideLeft", clipOf("Sidestep, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { sidestep(p, u, a, 1); }, {.speed = 0})},
    {"SideRight", clipOf("Sidestep, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { sidestep(p, u, a, -1); }, {.speed = 0})},
    {"Sneak", clipOf("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "stalk", u);
      p.up -= 3;
      feel(p, {.up = -6, .out = -4, .wave = 6, .at = u});
      palps(p, {.up = 6 * wave(u * 2)}, 'L');
      palps(p, {.up = 6 * wave(u * 2 + 0.5)}, 'R');
      tail(p, {.up = 3});
      if (crawlerOf(p.skel).ways.sideways) gaze(p, {.left = 24}, 0.8);
      if (armed(p)) lift(p, a.L, "A", 1, {.out = -0.2, .up = -0.05});
    })},
    {"Jump", clipOf("Jump", "move", 1.4, false, [](APose& p, double t, double, const A& a) {
      // (as long in the air as so small a thing needs to be seen there)
      const double crouch = hold(t, 0, 0.26, 0.28, 0.56), v = clamp((t - 0.38) / 0.66, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.4, 0.5, 0.92, 1.02), land = hold(t, 0.94, 1.14, 1.16, 1.4);
      p.y += -0.36 * crouch + 0.94 * rise - 0.3 * land;
      p.z += -0.1 * crouch;
      p.up += -4 * crouch + keys(t, {{0.3, 0}, {0.48, 18}, {0.72, 2}, {0.98, -12}, {1.14, 3}, {1.4, 0}});
      const int n = perSide(p);
      for (int i = 1; i <= n; i++) for (char s : {'L', 'R'}) point(p, id(s, i), air, {.way = lerp(62, -70, static_cast<double>(i - 1) / max(1, n - 1)), .up = keys(t, {{0.4, -52}, {0.68, -8}, {1.0, -48}}), .far = keys(t, {{0.4, 0.92}, {0.66, 0.66}, {1.0, 0.86}})});
      feel(p, {.up = 14 * crouch - 16 * air, .curl = 10 * land});
      palps(p, {.up = 24 * air});
      tail(p, {.up = -8 * crouch + 12 * hold(t, 0.4, 0.6, 0.85, 1.15)});
      if (armed(p)) lift(p, a.L, "A", 1, {.out = 0.2 * air, .up = -0.2 * crouch + 0.7 * air - 0.2 * land});
    }, {.marks = {{"leap", 0.4}, {"land", 1.02}}})},

    {"SitDown", clipOf("Sit back", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      sit(p, a, keys(t, {{0, 0}, {0.75, 1.05}, {1.1, 1}}));
      feel(p, {.up = 8 * hold(t, 0, 0.4, 0.6, 1.1)});
    }, {.into = "Sit"})},
    {"Sit", clipOf("Sit", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      breathe(p, u * 2);
      sit(p, a, 1);
      fidget(p, u, 3, 0.8);
      gaze(p, {.up = -8 + 3 * wave(u + 0.3), .left = 10 * wave(u), .tilt = 6 * wave(u + 0.2)});
      p.blink(blinks(t, 0.8, 2.7, 4.2));
    })},
    {"StandUp", clipOf("Stand up from sitting", "rest", 0.9, false, [](APose& p, double t, double, const A& a) { sit(p, a, keys(t, {{0, 1}, {0.7, -0.04}, {0.9, 0}})); }, {.into = "Idle"})},
    {"LieDown", clipOf("Let itself down", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      p.up -= 5 * hold(t, 0.1, 0.6, 0.7, 1.3);
      lie(p, a, keys(t, {{0.1, 0}, {1.1, 1.0}, {1.5, 1}}));
      p.shift("R3", {.up = 0.3 * hold(t, 0.5, 0.6, 0.62, 0.74)}).shift("L2", {.up = 0.3 * hold(t, 0.7, 0.8, 0.82, 0.94)});
      feel(p, {.up = -6 * ramp(t, 0.4, 1.2)});
    }, {.into = "Lie"})},
    {"Lie", clipOf("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      breathe(p, u * 2, 0.8);
      lie(p, a, 1);
      feel(p, {.up = -6});
      fidget(p, u, 3, 0.5);
      gaze(p, {.left = 9 * wave(u), .tilt = 5 * wave(u + 0.25)});
      p.blink(blinks(t, 0.7, 3, 4.9));
    })},
    {"FallAsleep", clipOf("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double u, const A& a) {
      lie(p, a, 1);
      asleep(p, keys(t, {{0, 0}, {0.7, 0.4}, {1.1, 0.2}, {2.2, 1}}));
      fidget(p, u, 1, 0.4 * (1 - ramp(t, 0.6, 2)));
      p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1, 0.3}, {1.8, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clipOf("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      lie(p, a, 1);
      asleep(p, 1);
      breathe(p, u, 1.8);
      feel(p, {.up = 9 * hold(t, 3, 3.06, 3.1, 3.3)}, 'L').shift("R2", {.up = 0.12 * hold(t, 1.4, 1.45, 1.48, 1.56)});
      p.blink(1);
    })},
    {"GetUp", clipOf("Get up", "rest", 1.3, false, [](APose& p, double t, double, const A& a) {
      p.up += 6 * hold(t, 0.1, 0.5, 0.6, 1.1);
      lie(p, a, 1 - keys(t, {{0.1, 0}, {0.9, 1.0}, {1.3, 1}}));
      feel(p, {.up = -6 * (1 - ramp(t, 0.2, 0.9)) + 8 * hold(t, 0.4, 0.7, 0.8, 1.2)});
    }, {.into = "Idle"})},

    {"EatStart", clipOf("Down to eat", "eat", 0.8, false, [](APose& p, double t, double, const A& a) { bow(p, a, ramp(t, 0, 0.75), 0.3), eats(p, ramp(t, 0.2, 0.8), 0); }, {.into = "Eat"})},
    {"Eat", clipOf("Eat", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      bow(p, a, 1, 0.3 + 0.03 * wave(u * 3));
      eats(p, 1, u);
      breathe(p, u * 2, 0.6);
      feel(p, {.up = -8 + 5 * wave(u * 3), .out = 6 * wave(u * 2)});
      p.blink(blinks(t, 1.2, 2.6));
    })},
    {"EatEnd", clipOf("Up from eating", "eat", 0.8, false, [](APose& p, double t, double, const A& a) {
      const double k = 1 - ramp(t, 0.1, 0.8);
      bow(p, a, k, 0.3);
      eats(p, k, t * 0.6);
    }, {.into = "Idle"})},
    {"Drink", clipOf("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      bow(p, a, 1, 0.1 + 0.03 * wave(u * 6), 28);
      jaws(p, 0.2 + 0.14 * wave(u * 6));
      palps(p, {.up = 8 * wave(u * 6)});
      feel(p, {.up = 12, .wave = 4, .at = u * 2});
      tail(p, {.up = 4 + 2 * wave(u * 6 + 0.2)});
      breathe(p, u * 2, 0.5);
      if (armed(p)) lift(p, a.L, "A", 1, {.out = 0.4, .up = 0.35});
      p.blink(blinks(t, 1.4));
    })},
    {"Groom", clipOf("Clean itself", "eat", 3.6, true, [](APose& p, double t, double u) {
      // one after the other through its jaws, from the shin to the tip
      const V3& m = crawlerOf(p.skel).mouth;
      const auto h = [&](double d) { return hold(t, 0.1 + d, 0.4 + d, 1.35 + d, 1.65 + d); };
      for (const auto& [name, g, s] : PAIR()) {
        const double d = g > 0 ? 0 : 1.8, k = h(d), pull = 0.5 - 0.5 * wave(clamp((t - d - 0.4) / 0.95, 0, 1) * 2 + 0.25);
        bring(p, armed(p) ? arm(s) : id(s, 1), k, {0.13 * pull, m[1] + 0.02 + 0.1 * pull, m[2] + 0.13 + 0.05 * pull});
        if (armed(p)) wrist(p, {.out = -60 * k}, s), claws(p, 4, s);
        gaze(p, {.up = -5 * k, .left = 13 * k * g, .tilt = 9 * k * g}, 0.3);
        feel(p, {.up = 10 * k}, s);
      }
      jaws(p, 0.25 + 0.2 * wave(u * 9));
      palps(p, {.up = 10 * wave(u * 9), .curl = 10});
      p.up += 5;
      breathe(p, u * 2, 0.6);
      p.blink(max(0.35 * h(0), 0.35 * h(1.8)));
    })},

    {"Call", clipOf("Rasp", "voice", 1.8, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0.05, 0.3, 1.3, 1.7), rasp = k * wave(t * 11);
      p.up += 9 * k;
      p.y += 0.1 * k;
      tail(p, {.up = -10 * k + 5 * rasp});
      jaws(p, 0.4 * k + 0.2 * rasp);
      feel(p, {.up = 14 * k + 3 * rasp, .curl = 10 * k});
      palps(p, {.up = 20 * k + 8 * rasp});
      if (armed(p)) lift(p, a.L, "A", 1, {.out = 0.1 * k, .up = 0.5 * k}), claws(p, 4 + 22 * k * abs(wave(t * 2.5)));
    }, {.marks = {{"call", 0.3}}})},

    {"Happy", clipOf("Happy", "feel", 1.6, true, [](APose& p, double, double u) {
      const double b = abs(wave(u * 2));
      p.y += 0.3 * b - 0.08;
      p.roll += 5 * wave(u * 2 + 0.12);
      p.left += 5 * wave(u + 0.1);
      tail(p, {.up = 8, .left = 13 * wave(u * 2)});
      feel(p, {.up = 12, .curl = 12, .wave = 9, .at = u * 2});
      palps(p, {.up = 20 * wave(u * 4)}, 'L');
      palps(p, {.up = -20 * wave(u * 4)}, 'R');
      for (const auto& [s, d] : {Of2{'L', 0}, Of2{'R', 0.5}}) {
        if (armed(p)) point(p, arm(s), 1, {.way = 46, .up = 30 + 16 * wave(u * 2 + d), .far = 0.8}), claws(p, 6 + 20 * max(0, wave(u * 4 + d)), s);
        else point(p, id(s, 1), smoothstep(-0.5, 0.2, wave(u * 2 + d)), {.way = 58, .up = 34 + 26 * wave(u * 2 + d), .far = 0.86});
      }
      gaze(p, {.up = 6, .tilt = 9 * wave(u + 0.1)});
      p.blink(0.22);
    })},
    {"Scared", clipOf("Cower", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      p.up -= 4;
      p.z -= 0.2;
      drawIn(p, 1, 0.26);
      tail(p, {.up = -6, .curl = -6});
      squat(p, a, 0.8);
      p.x += 0.012 * wave(t * 12.5);
      p.roll += 0.8 * wave(t * 12.5);
      feel(p, {.up = -14, .out = 34, .curl = -20, .wave = 3, .at = t * 10});
      palps(p, {.up = 24, .curl = 30});
      const V3& m = crawlerOf(p.skel).mouth;
      if (armed(p)) bring(p, "A", 1, {0.1, m[1] + 0.05, m[2] + 0.12});
      gaze(p, {.up = 10, .left = 8 * hold(t, 0.8, 0.88, 1.3, 1.4) - 8 * hold(t, 1.6, 1.68, 2, 2.1)}, 0.9);
      p.blink(0.12 + 0.6 * hold(t, 1.42, 1.48, 1.5, 1.58));
      breathe(p, u * 6, 0.6);
    })},
    {"ShakeOff", clipOf("Shake itself", "feel", 1.4, false, [](APose& p, double t) {
      const auto f = [&](double d) { return hold(t, 0.1 + d, 0.25 + d, 0.8 + d, 1.0 + d) * wave(t * 6 - d * 2); };
      p.y += 0.1 * hold(t, 0, 0.2, 1, 1.3);
      p.roll += 11 * f(0.08);
      p.head({.tilt = 16 * f(0)});
      tail(p, {.left = 12 * f(0.2)});
      feel(p, {.up = 10 * f(0.1), .curl = 14 * f(0.16)});
      palps(p, {.up = 16 * f(0.05)});
      p.blink(hold(t, 0.1, 0.2, 0.85, 1));
    })},
    {"Stretch", clipOf("Stretch", "feel", 2.8, false, [](APose& p, double t) {
      // the front down and its first legs far out; then the hind ones, one at a time
      const double f = hold(t, 0.1, 0.8, 1.25, 1.8);
      p.up -= 13 * f;
      p.y += 0.12 * f;
      p.z -= 0.3 * f;
      if (!armed(p)) p.shift("F", {.ahead = 0.5 * f});
      else for (char s : {'L', 'R'}) point(p, arm(s), f, {.way = 62, .up = 4, .far = 0.96});
      tail(p, {.up = 14 * f});
      jaws(p, 0.8 * hold(t, 0.6, 0.9, 1.2, 1.6));
      feel(p, {.up = 12 * f, .curl = -14 * f});
      for (const auto& [s, d] : {Of2{'L', 1.6}, Of2{'R', 2}}) point(p, id(s, perSide(p)), hold(t, d, d + 0.25, d + 0.4, d + 0.7), {.way = -66, .up = -4, .far = 0.94});
      p.blink(hold(t, 0.5, 0.9, 1.3, 1.7));
    })},

    {"Threaten", clipOf("Threaten", "fight", 2.4, true, [](APose& p, double t, double u) {
      p.up += 20;
      p.y += 0.2;
      p.z -= 0.15;
      menace(p, 1, wave(u * 2));
      jaws(p, 0.8 + 0.12 * wave(t * 5));
      claws(p, 34 + 8 * wave(u * 2));
      palps(p, {.up = 26, .out = 14});
      feel(p, {.up = 8, .out = 14, .wave = 4, .at = u * 3});
      p.roll += 3 * wave(u);
      p.x += 0.1 * wave(u);
      tail(p, {.up = -10});
      gaze(p, {.up = -8});
      p.blink(0.22);
      breathe(p, u * 3, 0.6);
    })},
    {"Attack", clipOf("Lunge and strike", "fight", 1.05, false, [](APose& p, double t) {
      const double w = hold(t, 0, 0.26, 0.29, 0.5), s = hold(t, 0.28, 0.5, 0.56, 1);
      p.z += -0.32 * w + 0.7 * s;
      p.y += 0.05 * w - 0.15 * s;
      p.up += 16 * w - 9 * s;
      if (armed(p)) for (const auto& [i, d] : {Of2{'L', 0}, Of2{'R', 6}}) point(p, arm(i), max(w, s), {.way = lerp(30, 74, s), .up = lerp(46, 2, s) + d, .far = lerp(0.6, 0.96, s)}), claws(p, 40 * hold(t, 0.1, 0.28, 0.46, 0.51) + 4, i);
      else for (const auto& [i, d] : {Of2{'L', 0}, Of2{'R', 5}}) point(p, id(i, 1), hold(t, 0.02, 0.24, 0.5, 0.72), {.way = lerp(44, 74, s) - d, .up = lerp(62, -16, s) + d, .far = lerp(0.8, 0.95, s)});
      jaws(p, hold(t, 0.12, 0.36, 0.45, 0.6) + 0.3 * hold(t, 0.6, 0.68, 0.72, 0.85));
      palps(p, {.up = 24 * s});
      feel(p, {.up = 8 * w, .out = 16 * max(w, s), .curl = -12 * s});
      tail(p, {.up = -8 * w + 7 * s});
      p.shift("H", {.tip = 0});
    }, {.marks = {{"bite", 0.49}}})},
    {"Hurt", clipOf("Hit", "fight", 0.75, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.26, 0.7}, {0.6, -0.07}, {0.75, 0}});
      p.x -= 0.24 * k;
      p.z -= 0.2 * k;
      p.y -= 0.18 * k;
      p.roll += 13 * k;
      p.left += 9 * k;
      lift(p, a.L, "L2", hold(t, 0, 0.08, 0.2, 0.45), {.out = 0.2, .up = 0.7});
      if (armed(p)) lift(p, a.L, "A", max(0, k), {.out = -0.2, .up = 0.4});
      else lift(p, a.L, "L1", hold(t, 0, 0.08, 0.26, 0.5), {.out = 0.1, .up = 0.9});
      feel(p, {.up = -10 * k, .out = 22 * k, .curl = -16 * k});
      tail(p, {.up = -8 * k, .left = 10 * k});
      jaws(p, 0.6 * hold(t, 0, 0.08, 0.2, 0.4));
      p.blink(0.9 * hold(t, 0, 0.1, 0.25, 0.42));
    })},
    {"Die", clipOf("Fall on its back", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      // it staggers, is thrown over on its back with its legs drawn in; they are flung up, beat once more and curl in for good
      const double sway = hold(t, 0, 0.16, 0.2, 0.4), k = keys(t, {{0.2, 0}, {0.64, 0.46}, {1.08, 1.03}, {1.18, 0.985}, {1.28, 1}});
      p.roll -= 9 * sway;
      p.y -= 0.2 * sway;
      onBack(p, a, max(0, k), -1, smoothstep(0.3, 1, k));
      // (over the knees of the legs on that side)
      p.y += ((0.24 * longOf(p.skel, "L2")) / a.L) * sin(PI * clamp(k, 0, 1));
      dead(p, ramp(t, 0.2, 0.55), ramp(t, 1, 1.2) * (1 - ramp(t, 1.35, 1.95) + 0.25 * max(0, ring(t - 1.35, 3, 0.6))));
      feel(p, {.up = 12 * hold(t, 0, 0.15, 0.4, 0.8) - 14 * ramp(t, 0.8, 1.4), .out = 16 * ramp(t, 0.8, 1.3)});
      jaws(p, 0.5 * ramp(t, 0.1, 0.3));
      p.blink(max(0.9 * hold(t, 0.02, 0.12, 0.2, 0.32), ramp(t, 1.65, 2.02)));
    }, {.tempo = false, .into = "Dead", .marks = {{"fall", 1.08}}})},
    {"Dead", clipOf("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      onBack(p, a, 1);
      dead(p, 1, 0);
      feel(p, {.up = -14, .out = 16});
      jaws(p, 0.5);
      p.blink(1);
    })},
  });
  return all;
}

const Clips& FLYING() {
  static const Clips all = ready({
    {"OpenWings", clipOf("Open its wings", "tricks", 2.4, false, [](APose& p, double t) {
      const double k = keys(t, {{0.1, 0}, {0.55, 1.06}, {0.75, 0.97}, {1, 1}, {1.7, 1}, {2.2, 0}}), w = hold(t, 0.4, 0.8, 1.5, 1.95);
      cases(p, k);
      wings(p, w, 0.12 * w * wave(t * 5));
      p.up += 5 * k;
      p.y += 0.1 * k;
      feel(p, {.up = 10 * k, .out = 8 * k});
      tail(p, {.up = 4 * k});
      p.blink(blinks(t, 0.5, 1.9));
    })},
    {"TakeOff", clipOf("Take off", "air", 1.2, false, [](APose& p, double t, double, const A& a) {
      const double c = hold(t, 0.1, 0.42, 0.46, 0.6), k = ramp(t, 0.52, 0.95);
      cases(p, keys(t, {{0, 0}, {0.32, 1.05}, {0.45, 1}}));
      wings(p, ramp(t, 0.16, 0.42), beatAt(t - 1.2, crawlerOf(p.skel).ways.rate) * ramp(t, 0.3, 0.45));
      p.y += -0.4 * c + 0.9 * k;
      aloft(p, a, k, {.up = 12 * hold(t, 0.5, 0.7, 0.8, 1.2)});
      p.up -= 6 * c;
      feel(p, {.up = 10 * c + 6 * k, .out = 10 * k});
    }, {.tempo = false, .into = "Fly", .marks = {{"leave", 0.55}}})},
    {"Fly", clipOf("Fly", "air", 1, true, [](APose& p, double t, double u, const A& a) {
      const double b = beatAt(t, round(crawlerOf(p.skel).ways.rate));
      cases(p, 1 + 0.03 * b);
      wings(p, 1, b);
      p.y += 0.9 + 0.1 * wave(u) - 0.05 * b;
      p.x += 0.08 * wave(u + 0.25);
      aloft(p, a, 1, {.up = 3 * wave(u + 0.2), .bank = 4 * wave(u + 0.25)});
      feel(p, {.up = 6 + 3 * wave(u * 2), .out = 10});
      palps(p, {.up = -10});
      tail(p, {.up = -4 + 3 * wave(u + 0.4)});
      p.blink(blinks(t, 0.6));
    }, {.tempo = false, .speed = 9})},
    {"Hover", clipOf("Hang in the air", "air", 2, true, [](APose& p, double t, double u, const A& a) {
      const double b = beatAt(t, round(crawlerOf(p.skel).ways.rate));
      cases(p, 1);
      wings(p, 1, b);
      p.y += 0.9 + 0.22 * wave(u) - 0.05 * b;
      p.x += 0.2 * wave(u + 0.25);
      aloft(p, a, 1, {.up = 12, .bank = 6 * wave(u + 0.25)});
      gaze(p, {.up = -6, .left = 10 * wave(u)});
      feel(p, {.up = 8 + 4 * wave(u * 2), .out = 10});
      p.blink(blinks(t, 0.7, 1.5));
    }, {.tempo = false})},
    {"Land", clipOf("Land", "air", 1.2, false, [](APose& p, double t, double, const A& a) {
      const double k = 1 - ramp(t, 0.1, 0.5), hit = hold(t, 0.42, 0.54, 0.58, 0.85), shut = 1 - ramp(t, 0.62, 0.95);
      wings(p, shut, beatAt(t, crawlerOf(p.skel).ways.rate) * (1 - ramp(t, 0.45, 0.62)));
      cases(p, 1 - keys(t, {{0.75, 0}, {1.05, 1.03}, {1.2, 1}}));
      p.y += 0.9 * k - 0.4 * hit;
      aloft(p, a, k, {.up = 14 * hold(t, 0, 0.2, 0.3, 0.5)});
      feel(p, {.up = 6 * k - 8 * hit, .out = 10 * k});
      tail(p, {.up = -4 * k});
      p.blink(blinks(t, 0.56));
    }, {.tempo = false, .into = "Idle", .marks = {{"touch", 0.48}}})},
  });
  return all;
}

}  // namespace fx::animals::crawler_clips

namespace fx {
void bring_animals_clips_crawler() {
  if (animals::CLIP_PLANS().has("crawler")) return;
  animals::registerPlan("crawler", animals::crawler_clips::CRAWLER());
}
}  // namespace fx
