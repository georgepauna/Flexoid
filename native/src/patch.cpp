#include "patch.h"

#include <unordered_map>

#include "core/bones.h"
#include "core/math.h"
#include "facet/light.h"

namespace fx {

using game::GameArrays;

namespace {
struct Site {
  std::string_view name;
  /** From this joint to that one is down the limb; where there is none (`NO_BONE`), it is straight down. */
  Bone bone, to;
  /** How far along, and what is added (reference metres, for the left side). */
  double at;
  V3 add;
  /** Which way it looks out, for the left side. */
  V3 out;
  /** The bones whose surface it may lie on; and those of loose cloth, which take a wound and no bandage. */
  List<Bone> on, loose;
  /** How far from the middle the surface may be. */
  double reach;
};
const Site& siteOf(std::string_view name) {
  static const List<Bone> TRUNK{Hips, Spine, Chest, Neck, LeftShoulder, RightShoulder, LeftDeltoid, RightDeltoid, LeftUpperLeg, RightUpperLeg};
  static const List<Bone> ARM{LeftShoulder, LeftDeltoid, LeftArmTwist, LeftUpperArm, LeftLowerArm, LeftHand}, LEG{LeftUpperLeg, LeftBend, LeftLowerLeg, LeftFoot};
  static const List<Bone> LAPELS{LeftLapel, RightLapel}, SKIRTS{LeftSkirt, LeftLap, LeftBendLap}, HEMS{LeftHem, LeftFall, LeftDrape};
  static const List<Site> SITES{
    {.name = "head", .bone = Head, .to = NO_BONE, .at = 0, .add = {0.028, 0.158, 0.01}, .out = {0.3, 0.12, 1}, .on = {Head}, .loose = {}, .reach = 0.24},
    {.name = "cheek", .bone = Head, .to = NO_BONE, .at = 0, .add = {0.036, 0.055, 0.01}, .out = {0.62, 0, 1}, .on = {Head}, .loose = {}, .reach = 0.24},
    {.name = "neck", .bone = Neck, .to = NO_BONE, .at = 0, .add = {0.01, 0.045, 0}, .out = {0.8, 0, 0.7}, .on = {Neck, Head, Chest}, .loose = {}, .reach = 0.2},
    {.name = "shoulder", .bone = LeftUpperArm, .to = LeftLowerArm, .at = 0.08, .add = {}, .out = {0.1, 0.8, 0.7}, .on = ARM, .loose = LAPELS, .reach = 0.25},
    {.name = "chest", .bone = Chest, .to = Spine, .at = -0.45, .add = {0.06, 0, 0}, .out = {0.15, 0, 1}, .on = TRUNK, .loose = LAPELS, .reach = 0.35},
    {.name = "belly", .bone = Spine, .to = Hips, .at = 0.2, .add = {0.03, 0, 0}, .out = {0.1, 0, 1}, .on = TRUNK, .loose = LAPELS, .reach = 0.4},
    {.name = "side", .bone = Spine, .to = Hips, .at = -0.2, .add = {}, .out = {1, 0, 0.45}, .on = TRUNK, .loose = LAPELS, .reach = 0.35},
    {.name = "back", .bone = Chest, .to = Spine, .at = -0.2, .add = {0.06, 0, 0}, .out = {0.1, 0, -1}, .on = TRUNK, .loose = {}, .reach = 0.35},
    {.name = "upperArm", .bone = LeftUpperArm, .to = LeftLowerArm, .at = 0.55, .add = {}, .out = {0, 0.75, 0.65}, .on = ARM, .loose = {}, .reach = 0.2},
    {.name = "forearm", .bone = LeftLowerArm, .to = LeftHand, .at = 0.45, .add = {}, .out = {0, 0.8, 0.6}, .on = ARM, .loose = {}, .reach = 0.18},
    {.name = "thigh", .bone = LeftUpperLeg, .to = LeftLowerLeg, .at = 0.5, .add = {}, .out = {0.45, 0, 1}, .on = LEG, .loose = SKIRTS, .reach = 0.28},
    {.name = "shin", .bone = LeftLowerLeg, .to = LeftFoot, .at = 0.4, .add = {}, .out = {0.3, 0, 1}, .on = LEG, .loose = HEMS, .reach = 0.24},
  };
  for (const Site& s : SITES) if (s.name == name) return s;
  throw Refused("there is no place \"" + Str(name) + "\" for a wound");
}

double dot(const V3& a, const V3& b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
V3 cross(const V3& a, const V3& b) { return {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
V3 unit(const V3& a) {
  const double l = either(hyp(a[0], a[1], a[2]), 1);
  return {a[0] / l, a[1] / l, a[2] / l};
}
V3 less(const V3& a, const V3& b) { return {a[0] - b[0], a[1] - b[1], a[2] - b[2]}; }
V3 more(const V3& a, const V3& b, double t) { return {a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t}; }

/** What a triangle of a pattern is painted: the colour of what is under it times `times`, and `plus` that; one that has nothing of what is under it is of its own (`times` 0). */
struct Look {
  V3 times{}, plus{};
  bool own = false, ink = false;
  bool operator==(const Look&) const = default;
};
/** A piece of a pattern, of three or four corners: where each is (across and down, or round and down for a bandage) and how high it stands. */
struct Cell {
  std::array<V3, 4> at;
  Look look;
};

constexpr Look of(double r, double g, double b, bool ink = false) { return {.times = {0, 0, 0}, .plus = {r, g, b}, .own = true, .ink = ink}; }
constexpr Look over(const V3& times, const V3& plus = {0, 0, 0}) { return {.times = times, .plus = plus}; }
constexpr Look DEEP = of(0.085, 0.004, 0.006), FLESH = of(0.34, 0.018, 0.018), BLOOD = of(0.24, 0.008, 0.008), SOAKED = over({0.5, 0.07, 0.07}, {0.085, 0.003, 0.003}), SORE = over({1, 0.6, 0.54});
constexpr Look HOLLOW = of(0.13, 0.06, 0.055), PALE = of(0.55, 0.31, 0.24), DULL = over({0.84, 0.77, 0.75});
constexpr Look TORN = over({0.3, 0.28, 0.27}), TORN_WET = over({0.22, 0.03, 0.03}, {0.05, 0.002, 0.002});
constexpr Look LINEN = of(0.6, 0.53, 0.42, true), SEAM = of(0.34, 0.29, 0.22, true), SPOT = of(0.27, 0.02, 0.016);

/** An outline round the middle of a wound: half as long and half as wide as it is, how high it stands and how ragged it is. */
struct Ring {
  double long_, wide, high, rag;
  Look look;
  int until;
};

/** So many corners has an outline at each level, and so many steps a bandage round a limb. */
constexpr int CORNERS[] = {14, 10, 8, 6}, STEPS[] = {12, 8, 8, 6};
/** How much further from the surface it all is at each level: further off a card tells depths less well apart. */
constexpr double CLEAR[] = {1, 1.4, 2.6, 4.5};

/** A wound's pattern, in metres of a body of 1.75 m: x across the limb and y down it. */
List<Cell> woundCells(const Patch& p, bool cloth, const Look& skin, int lod, Rng& random) {
  List<Cell> cells;
  const int n = CORNERS[lod];
  const double size = p.size;
  const bool wet = p.bleeds;
  Look smeared = skin;
  smeared.plus = {skin.plus[0] * 0.62, skin.plus[1] * 0.16, skin.plus[2] * 0.16};
  const auto slit = [&](double x0, double y0, double turn, double long_, double wide, double rag, double soak, bool shallow) {
    const double cos_ = cos(turn), sin_ = sin(turn);
    List<Ring> rings;
    if (!shallow) rings.push_back({0.88, 0.66, 0.0009, rag, wet ? DEEP : HOLLOW, 1});
    rings.push_back({1, 1, 0.0013, rag, wet ? FLESH : PALE, 3});
    if (cloth) rings.push_back({1.12, 1.5, 0.0012, rag + 0.12, wet ? smeared : skin, 1}), rings.push_back({1.3, 2.05, 0.0021, rag + 0.3, wet ? TORN_WET : TORN, 2});
    else rings.push_back({1.14, shallow ? 1.8 : 2, 0.0007, rag * 0.6, wet ? SORE : DULL, shallow ? 1 : 2});
    if (cloth && wet) rings.push_back({1.5 + soak * 0.4, 4 + soak * 3, 0.0006, 0.3, SOAKED, 3});
    // (one end is where it went in, wide, and it runs out to the other in a bow: two ends alike are a mouth)
    double bend = 0;
    if (!shallow) bend = random() < 0.5 ? -1 : 1, bend *= 0.5 + 0.7 * random();
    List<V2> last;
    double was = rings[0].high;
    for (const Ring& r : rings) {
      const bool soaked = r.look == SOAKED;
      // (its numbers are drawn at every level, so that a wound has the same edge wherever it is seen from)
      std::array<double, CORNERS[0]> edge;
      for (double& e : edge) e = 1 + (random() - 0.5) * 2 * r.rag;
      // (what soaks into cloth has no corners)
      if (soaked) {
        const double one = edge[0];
        double was = edge[CORNERS[0] - 1];
        for (int i = 0; i < CORNERS[0]; i++) {
          const double now = edge[i], next = i + 1 < CORNERS[0] ? edge[i + 1] : one;
          edge[i] = 0.25 * was + 0.5 * now + 0.25 * next, was = now;
        }
      }
      if (r.until < lod) continue;
      List<V2> now;
      for (int i = 0; i < n; i++) {
        const double a = double(i) / n * TAU, k = edge[i * CORNERS[0] / n], c = cos(a), s = sin(a);
        // (soaked cloth is round and hangs lower; an edge comes to a point at its two ends)
        const double drop = soaked ? soak * wide * 1.6 : 0, u = c * long_ * r.long_ * (i % (n / 2) ? k : 1), w = soaked ? s * wide * r.wide * k : (s * (0.45 + 0.55 * abs(s)) * (1 + 0.45 * c) * r.wide * k + bend * (1 - c * c)) * wide;
        now.push_back({x0 + u * cos_ - w * sin_, y0 + u * sin_ + w * cos_ + drop});
      }
      for (int i = 0; i < n; i++) {
        const int j = (i + 1) % n;
        const V2 &a = now[i], &b = now[j];
        if (last.empty()) {
          if (i % 2) continue;
          const V2& c = now[(i + 2) % n];
          cells.push_back({{{{x0, y0, r.high * 0.6}, {a[0], a[1], r.high}, {b[0], b[1], r.high}, {c[0], c[1], r.high}}}, r.look});
        } else {
          const V2 &c = last[i], &d = last[j];
          cells.push_back({{{{c[0], c[1], was}, {a[0], a[1], r.high}, {b[0], b[1], r.high}, {d[0], d[1], was}}}, r.look});
        }
      }
      last = now, was = r.high;
    }
  };
  /** Blood that has run down from (x, y). */
  const auto run = [&](double x, double y, double long_, double wide) {
    const double bend = (random() - 0.5) * 0.012, h = 0.0005;
    const V3 list[] = {{x, y, wide * 0.9}, {x + bend * 0.5, y + long_ * 0.45, wide * 0.6}, {x + bend, y + long_ * 0.86, wide * 0.8}, {x + bend, y + long_, wide * 0.2}};
    for (int i = 0; i < 3; i++) {
      const auto [ax, ay, aw] = list[i];
      const auto [bx, by, bw] = list[i + 1];
      cells.push_back({{{{ax - aw, ay, h}, {ax + aw, ay, h}, {bx + bw, by, h}, {bx - bw, by, h}}}, BLOOD});
    }
  };
  double turn = 0;
  if (p.turn) turn = *p.turn * DEG;
  else {
    const double lies = std::array<double, 4>{-25, 35, -40, 20}[int(floor(random() * 4))];
    turn = (lies + (random() - 0.5) * 20) * DEG;
  }
  const auto runs = [&](int many, double long_, double spread) {
    for (int i = 0; i < many; i++) {
      const double x = ((i + 0.5) / many - 0.5) * spread + (random() - 0.5) * 0.004;
      const double l = long_ * (0.55 + 0.75 * random());
      const double w = 0.0022 + 0.0014 * random();
      if (wet && !cloth && (lod < 2 || i == 0)) run(x * size, x * size * tan(turn) * 0.9, l * size, w * size * (lod > 1 ? 1.6 : 1));
    }
  };
  /** A second tear beside a long one, by how long it is and how far from it. */
  const auto beside = [&](double long_, double off) {
    const double s = random() < 0.5 ? -1 : 1, x = 0.012 * (random() - 0.5) * size, y = s * off * 0.0092 * size;
    if (lod < 3) slit(x * cos(turn) - y * sin(turn), x * sin(turn) + y * cos(turn), turn + 0.12 * (random() - 0.5), 0.058 * long_ * size, 0.0046 * size, 0.25, 0, false);
  };
  if (p.what == "cut") runs(2, 0.05, 0.05), slit(0, 0, turn, 0.036 * size, 0.0052 * size, 0.14, 0.5, false);
  else if (p.what == "gash") runs(4, 0.075, 0.09), slit(0, 0, turn, 0.058 * size, 0.0092 * size, 0.3, 0.7, false), beside(0.62, 2.9);
  else if (p.what == "stab") runs(2, 0.07, 0.014), slit(0, 0, turn, 0.0155 * size, 0.0072 * size, 0.12, 1, false);
  else for (int i = 0; i < 4; i++) {
    const double off = (i - 1.5) * 0.0145 + (random() - 0.5) * 0.004;
    const double slide = (random() - 0.5) * 0.026;
    const double l = 0.018 + 0.016 * random();
    if (lod < 3 || i % 2) slit((slide * cos(turn) - off * sin(turn)) * size, (slide * sin(turn) + off * cos(turn)) * size, turn, l * size, 0.0026 * size, 0.2, 0.1, true);
  }
  return cells;
}

/** A bandage's pattern: x round the limb (radians, the middle of its outside at 0) and y down it (metres). */
List<Cell> bandageCells(const Patch& p, int lod, Rng& random) {
  List<Cell> cells;
  // (narrower round a head, over the brows and under the crown)
  const int n = STEPS[lod], turns = std::array{3, 3, 2, 1}[lod];
  const double size = p.size * (p.where == "head" ? 0.8 : 1), tall = 0.072 * size;
  /** So far down at an angle, and so high, from one edge to the next: the strips lie side by side, and nothing under another. */
  struct Edge {
    double y, high;
    Look look;
  };
  List<V2> leans;
  for (int i = 0; i <= turns; i++) {
    const double much = (random() - 0.5) * (turns > 1 ? 0.012 : 0.004) * size;
    const double from = random() * TAU;
    leans.push_back({much, from});
  }
  for (int t = 0; t < turns; t++) {
    // (each turn covers the upper edge of the one under it; its own lower edge is folded and dark, and by that they are told apart)
    const auto y = [&](int k) { return (double(k) / turns - 0.5) * tall; };
    const double lift = 0.0036 + (turns - 1 - t) * 0.0007;
    List<Edge> turn;
    if (!t) turn.push_back({y(t), 0.0005, LINEN});
    turn.push_back({y(t) + (t ? 0 : tall * 0.045), lift, LINEN}), turn.push_back({y(t + 1) - tall * 0.04, lift, SEAM}), turn.push_back({y(t + 1), t + 1 < turns ? lift - 0.0012 : 0.0005, SEAM});
    for (int i = 0; i < n; i++) {
      const double a = double(i) / n * TAU - PI, b = double(i + 1) / n * TAU - PI;
      // (an edge between two turns leans as one)
      const auto at = [&](int k, double x) { const auto [much, from] = leans[k > int(turn.size()) - 3 ? t + 1 : t]; return turn[k].y + much * sin(x + from); };
      for (int k = 0; k + 1 < int(turn.size()); k++)
        cells.push_back({{{{a, at(k, a), turn[k].high}, {b, at(k, b), turn[k].high}, {b, at(k + 1, b), turn[k + 1].high}, {a, at(k + 1, a), turn[k + 1].high}}}, turn[k].look});
    }
  }
  if (p.bleeds) {
    const int m = CORNERS[lod];
    List<V2> round;
    for (int i = 0; i < m; i++) {
      const double a = double(i) / m * TAU, k = 1 + (random() - 0.5) * 0.4;
      round.push_back({cos(a) * 0.36 * k, (sin(a) * 0.017 * k + 0.002) * size});
    }
    for (int i = 0; i < m; i += 2) {
      const V2 &a = round[i], &b = round[(i + 1) % m], &c = round[(i + 2) % m];
      cells.push_back({{{{0, 0, 0.0062}, {a[0], a[1], 0.0058}, {b[0], b[1], 0.0058}, {c[0], c[1], 0.0058}}}, SPOT});
    }
  }
  return cells;
}

using Three = std::array<V3, 3>;
/** How high a triangle is over a point of the plane, if it is there. */
Opt<double> heightOf(const Three& t3, double x, double y) {
  const auto& [a, b, c] = t3;
  const double area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (abs(area) < 1e-12) return {};
  const double s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area, t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
  if (!(s >= 0 && t >= 0 && s + t <= 1)) return {};
  return a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t;
}
bool above(const Three& at, double x, double y, double z) {
  const Opt<double> h = heightOf(at, x, y);
  return h && *h > z;
}
/** Triangles in a plane, each corner with how high it is: which of them lie under others. */
struct Grid {
  static constexpr int N = 12;
  List<Three> all;
  double x0, x1, y0, y1;
  std::array<List<int>, N * N> bins{};

  void fill() {
    for (size_t i = 0; i < all.size(); i++) {
      const auto [ax, bx] = span(all[i], 0);
      const auto [ay, by] = span(all[i], 1);
      for (int y = ay; y <= by; y++) for (int x = ax; x <= bx; x++) bins[y * N + x].push_back(int(i));
    }
  }
  int bin(double v, int k) const {
    const double lo = k ? y0 : x0, hi = k ? y1 : x1;
    return int(max(0, min(N - 1, floor((v - lo) / (hi - lo) * N))));
  }
  std::pair<int, int> span(const Three& t, int k) const { return {bin(min(t[0][k], t[1][k], t[2][k]), k), bin(max(t[0][k], t[1][k], t[2][k]), k)}; }
  /** Whether this one is under others all over: at its middle, near each corner and where the pattern is, by more than two millimetres. */
  bool covered(int i) const {
    const auto& [a, b, c] = all[i];
    const auto under = [&](double x, double y, double z) {
      const List<int>& here = bins[bin(y, 1) * N + bin(x, 0)];
      return std::any_of(here.begin(), here.end(), [&](int k) { return k != i && above(all[k], x, y, z + 0.002); });
    };
    int asked = 0;
    static constexpr V3 AT[] = {{1.0 / 3, 1.0 / 3, 1.0 / 3}, {0.9, 0.05, 0.05}, {0.05, 0.9, 0.05}, {0.05, 0.05, 0.9}};
    for (const auto& [r, s, t] : AT) {
      const double x = a[0] * r + b[0] * s + c[0] * t, y = a[1] * r + b[1] * s + c[1] * t, z = a[2] * r + b[2] * s + c[2] * t;
      // (what of it is past the pattern need not be hidden)
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (!under(x, y, z)) return false;
      asked++;
    }
    // (one that is larger than the pattern has it between its corners)
    for (int k = 0; k < 9; k++) {
      const double x = x0 + (x1 - x0) * (k % 3 + 0.5) / 3, y = y0 + (y1 - y0) * (floor(k / 3.0) + 0.5) / 3;
      const Opt<double> z = heightOf(all[i], x, y);
      if (!z) continue;
      if (!under(x, y, *z)) return false;
      asked++;
    }
    return asked > 0;
  }
};

/** Where a corner is that was made already: of which piece of the pattern, in what place, and on what spot of the picture. */
using Spot = std::array<int, 6>;
struct SpotHash {
  size_t operator()(const Spot& s) const {
    uint64_t h = 1469598103934665603ull;
    for (const int x : s) h = (h ^ uint32_t(x)) * 1099511628211ull;
    return size_t(h ^ h >> 32);
  }
};
struct Out {
  Floats pos, nor, uv, shaped;
  List<uint8_t> ink, si, sw;
  List<uint16_t> col;
  List<uint32_t> idx;
  std::unordered_map<Spot, int, SpotHash> at;
  /** The shapes, the turns and the tints of what it lies on, one list for each. */
  std::array<List<Floats>, 3> laid;
  int many() const { return int(pos.size() / 3); }
};
uint16_t colour(double c) { return static_cast<uint16_t>(toInt(max(0, min(65535, round(c * 65535))))); }

/** All that is laid on one level. */
struct Laying {
  const Ground& ground;
  const double K = ground.K;
  const int lod = ground.lod;
  const bool faceted = ground.faceted;
  Look skin;
  int linen = 0;
  List<Out> outs;
  List<List<uint8_t>> mostly;

  explicit Laying(const Ground& g) : ground(g), outs(g.meshes.size()) {
    // which bone each corner hangs on most
    for (const GameArrays* m : g.meshes) {
      List<uint8_t>& of = mostly.emplace_back(m->vertices());
      for (size_t v = 0; v < of.size(); v++) {
        int b = 0;
        for (int k = 1; k < 4; k++) if (m->skinWeight[v * 4 + k] > m->skinWeight[v * 4 + b]) b = k;
        of[v] = m->skinIndex[v * 4 + b];
      }
    }
    skin = g.tone ? of((*g.tone)[0] * 0.85, (*g.tone)[1] * 0.85, (*g.tone)[2] * 0.85) : of(0.4, 0.22, 0.15);
    // linen is a surface of its own, and has a line round it
    for (const GameArrays* m : g.meshes) if (m->inkId) for (const uint8_t x : *m->inkId) linen = std::max(linen, (x & 127) + 1);
    for (size_t i = 0; i < outs.size(); i++) for (int k = 0; k < 3; k++) if (const auto& by = shapesOf(*g.meshes[i], k)) outs[i].laid[k].resize(by->size());
  }
  static const Opt<Named<Floats>>& shapesOf(const GameArrays& m, int k) { return k == 0 ? m.shapes : k == 1 ? m.turns : m.tints; }

  /** A corner on a triangle of the figure: so much of each of its three, and so high above it. */
  int point(Out& o, const GameArrays& m, const std::array<uint32_t, 3>& v, const V3& s, double high, const Look& look, int cell, const V3* lift, const V3& face) {
    const auto mix = [&](const auto& from, int per, int k) { return from[v[0] * per + k] * s[0] + from[v[1] * per + k] * s[1] + from[v[2] * per + k] * s[2]; };
    const V3 nor = faceted ? face : unit({mix(m.normal, 3, 0), mix(m.normal, 3, 1), mix(m.normal, 3, 2)});
    V3 pos;
    for (int k = 0; k < 3; k++) pos[k] = mix(m.position, 3, k) + (lift ? *lift : nor)[k] * high;
    const bool white = look.own && ground.white;
    const double u = white ? (*ground.white)[0] : m.uv ? mix(*m.uv, 2, 0) : 0, w = white ? (*ground.white)[1] : m.uv ? mix(*m.uv, 2, 1) : 0;
    // (one that is there already: of the same piece of the pattern, in the same place, and on the same spot of the picture)
    const auto near = [](double x) { return toInt(round(x)); };
    const auto [had, first] = o.at.emplace(Spot{cell, near(pos[0] * 20000), near(pos[1] * 20000), near(pos[2] * 20000), near(u * 8192), near(w * 8192)}, o.many());
    if (!first) return had->second;
    for (int k = 0; k < 3; k++) o.pos.push_back(float(pos[k])), o.nor.push_back(float(nor[k]));
    const int per = int(m.color.size()) / m.vertices();
    for (int k = 0; k < 3; k++) o.col.push_back(colour(mix(m.color, per, k) / 65535 * look.times[k] + look.plus[k]));
    o.uv.push_back(float(u)), o.uv.push_back(float(w));
    // (a wound is one with what it is in, and what is in it is no crease)
    const int on = m.inkId ? (*m.inkId)[v[0]] : 0;
    o.ink.push_back(uint8_t((look.ink ? std::min(linen, 125) : on) | 128));
    // what it hangs on: the four that count for most of all that its three corners hang on
    List<std::pair<int, double>> hangs;
    for (int c = 0; c < 3; c++) for (int k = 0; k < 4; k++) {
      const double much = m.skinWeight[v[c] * 4 + k] * s[c];
      const int b = m.skinIndex[v[c] * 4 + k];
      if (!(much > 0)) continue;
      const auto h = std::find_if(hangs.begin(), hangs.end(), [&](const auto& h) { return h.first == b; });
      if (h != hangs.end()) h->second += much;
      else hangs.push_back({b, much});
    }
    std::stable_sort(hangs.begin(), hangs.end(), [](const auto& a, const auto& b) { return a.second != b.second ? a.second > b.second : a.first < b.first; });
    if (hangs.size() > 4) hangs.resize(4);
    double all = 0;
    for (const auto& h : hangs) all = all + h.second;
    std::array<int, 4> whole{};
    int sum = 0;
    for (size_t k = 0; k < hangs.size(); k++) whole[k] = int(round(hangs[k].second / all * 255)), sum += whole[k];
    whole[0] += 255 - sum;
    for (size_t k = 0; k < 4; k++) o.si.push_back(uint8_t(k < hangs.size() ? hangs[k].first : 0)), o.sw.push_back(uint8_t(whole[k]));
    for (int what = 0; what < 3; what++) for (size_t i = 0; i < o.laid[what].size(); i++) {
      const Floats& by = shapesOf(m, what)->data()[i].second;
      for (int k = 0; k < 3; k++) o.laid[what][i].push_back(float(mix(by, 3, k) * (what == 2 ? look.times[k] : 1)));
    }
    return had->second;
  }
  /** Of flat triangles the first corner says what each is: one of its own, beside the first of the piece. */
  int facet(Out& o, int like, const Look& look, const GameArrays& m, uint32_t says, const V3& n) {
    const int at = o.many();
    V3 own;
    if (look.own) own = facet::greyed(look.plus[0], look.plus[1], look.plus[2]);
    else for (int k = 0; k < 3; k++) own[k] = m.color[says * 3 + k] / 65535.0 * look.times[k] + look.plus[k];
    for (int k = 0; k < 3; k++) { const float p = o.pos[like * 3 + k]; o.pos.push_back(p), o.nor.push_back(float(n[k])), o.col.push_back(colour(own[k])); }
    for (int k = 0; k < 4; k++) { const uint8_t b = o.si[like * 4 + k], w = o.sw[like * 4 + k]; o.si.push_back(b), o.sw.push_back(w); }
    o.uv.push_back(0), o.uv.push_back(0), o.ink.push_back(0);
    for (int what = 0; what < 3; what++) for (Floats& list : o.laid[what]) for (int k = 0; k < 3; k++) { const float x = what ? 0 : list[like * 3 + k]; list.push_back(x); }
    return at;
  }

  /** False where it found nothing to lie on. */
  bool lay(const Patch& p) {
    const PatchPlace* own = nullptr;
    if (ground.places) {
      for (const PatchPlace& s : *ground.places) if (!own && s.where == p.where && s.side == p.side) own = &s;
      if (!own) return false;
    }
    const Site& site = siteOf(p.where);
    const bool right = p.side == 'R', ring = p.what == "bandage";
    const double way = right ? -1 : 1;
    Rng random = rng(p.seed * 7919 + double(&site - &siteOf("head")) * 131 + (right ? 17 : 0));
    const auto name = [&](Bone b) { return right ? mirrorBone(b) : b; };
    const auto joint = [&](Bone b) -> V3 { const int i = name(b) * 3; return {ground.joints[i], ground.joints[i + 1], ground.joints[i + 2]}; };
    const V3 from = own ? own->mid : joint(site.bone), along_ = own ? (ring && own->round ? *own->round : own->down) : site.to != NO_BONE ? less(joint(site.to), from) : V3{0, -0.2 * K, 0}, down = unit(along_), &add = site.add;
    const double reach = own ? own->reach : site.reach * K;
    const V3 mid = own ? more(from, along_, p.along) : more({from[0] + (ring ? 0 : add[0] * way * K), from[1] + (add[1] + (ring && p.where == "head" ? 0.014 : 0)) * K, from[2] + add[2] * K}, along_, site.at + p.along);
    std::array<bool, BONE_COUNT> allowed{};
    if (own) for (const int b : own->on) allowed[b] = true;
    else for (const Bone b : site.on) allowed[name(b)] = true;
    if (!own && !ring) for (const Bone b : site.loose) allowed[name(b)] = true;
    // (a skirt has corners that go with the thigh as well as those that hang: what goes round the leg goes round it under the whole of that)
    std::array<bool, 128> hangs{};
    if (!own && ring && includes(site.loose, LeftSkirt)) for (size_t i = 0; i < ground.meshes.size(); i++) if (const auto& ink = ground.meshes[i]->inkId)
      for (size_t v = 0; v < ink->size(); v++) for (const Bone b : site.loose) if (mostly[i][v] == b || mostly[i][v] == mirrorBone(b)) hangs[(*ink)[v] & 127] = true;
    // which way out: across the limb, turned about it
    const V3 asked = unit(own ? own->out : V3{site.out[0] * way, site.out[1], site.out[2]}), flat = unit(more(asked, down, -dot(asked, down))), side = cross(down, flat);
    const double a = p.round * DEG;
    const V3 out = unit(more({flat[0] * cos(a), flat[1] * cos(a), flat[2] * cos(a)}, side, sin(a) * (dot(side, {1, 0, 0}) < 0 ? -1 : 1)));

    const auto each = [&](const auto& visit) {
      for (size_t i = 0; i < ground.meshes.size(); i++) {
        const GameArrays& m = *ground.meshes[i];
        const List<uint8_t>& on = mostly[i];
        const auto corner = [&](uint32_t v) -> V3 { return {m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]}; };
        for (size_t t = 0; t < m.index.size(); t += 3) {
          const uint32_t x = m.index[t], y = m.index[t + 1], z = m.index[t + 2];
          if (!allowed[on[x]] || !allowed[on[y]] || !allowed[on[z]] || (m.inkId && hangs[(*m.inkId)[x] & 127])) continue;
          const V3 a = corner(x), b = corner(y), c = corner(z), n = cross(less(b, a), less(c, a));
          const double l = hyp(n[0], n[1], n[2]);
          if (l > 1e-12) visit(int(i), t, a, b, c, V3{n[0] / l, n[1] / l, n[2] / l});
        }
      }
    };
    // the outermost of the surface the way out goes through
    double far = -1;
    V3 facing = out;
    bool cloth = false;
    // (a wound of the head is in the skin where there is any, and not in the brim of a hat that stands out before it)
    const bool onSkin = !ring && (p.where == "head" || p.where == "cheek");
    const auto find = [&](bool bare) { each([&](int i, size_t t, const V3& a, const V3& b, const V3& c, const V3& n) {
      if (bare && !ground.bare[i][ground.meshes[i]->index[t]]) return;
      const double d = dot(n, out);
      if (d < 0.05) return;
      const double s = dot(n, less(a, mid)) / d;
      if (s <= far || s > reach) return;
      const V3 q = more(mid, out, s);
      if (dot(cross(less(b, a), less(q, a)), n) < 0 || dot(cross(less(c, b), less(q, b)), n) < 0 || dot(cross(less(a, c), less(q, c)), n) < 0) return;
      far = s, facing = n, cloth = !ground.bare[i][ground.meshes[i]->index[t]];
    }); };
    if (onSkin) find(true);
    const bool bareOnly = far >= 0;
    if (!bareOnly) find(false);
    if (far < 0) return false;
    const List<Cell> cells = ring ? bandageCells(p, lod, random) : woundCells(p, cloth, skin, lod, random);
    struct Box { double x0 = INF, x1 = -INF, y0 = INF, y1 = -INF; };
    List<Box> boxes;
    Box all;
    for (const Cell& c : cells) {
      Box& b = boxes.emplace_back();
      for (const V3& q : c.at) b.x0 = min(b.x0, q[0]), b.x1 = max(b.x1, q[0]), b.y0 = min(b.y0, q[1]), b.y1 = max(b.y1, q[1]);
      all.x0 = min(all.x0, b.x0), all.x1 = max(all.x1, b.x1), all.y0 = min(all.y0, b.y0), all.y1 = max(all.y1, b.y1);
    }

    // a frame on the surface; or, for what goes round, one about the limb
    const V3 hit = more(mid, out, far), up = unit(more(out, facing, 1)), across = unit(cross(up, down)), along = cross(across, up), about = cross(down, out);
    const auto place = [&](const V3& q) -> V3 {
      if (!ring) { const V3 d = less(q, hit); return {dot(d, across) / K, dot(d, along) / K, dot(d, up) / K}; }
      const V3 d = less(q, mid);
      const double x = dot(d, out), y = dot(d, about);
      return {atan2(y, x), dot(d, down) / K, hyp(x, y) / K};
    };
    /** What of the figure is under the pattern: its corners there, and how far out each is. */
    struct Under { int i; size_t t; V3 n; };
    List<Under> under;
    Grid hides{.all = {}, .x0 = all.x0, .x1 = all.x1, .y0 = all.y0, .y1 = all.y1};
    each([&](int i, size_t t, const V3& a, const V3& b, const V3& c, const V3& n) {
      const V3 pa = place(a);
      V3 pb = place(b), pc = place(c);
      if (max(pa[1], pb[1], pc[1]) < all.y0 || min(pa[1], pb[1], pc[1]) > all.y1) return;
      if (ring) {
        // (only what looks out from the limb; and one that lies over where the round begins is taken as it goes on past it)
        const V3 r = less(more(more(a, b, 1), c, 1), {mid[0] * 3, mid[1] * 3, mid[2] * 3}), o = unit(more(r, down, -dot(r, down)));
        if (dot(n, o) < 0.1 || min(pa[2], pb[2], pc[2]) * K > reach) return;
        for (V3* q : {&pb, &pc}) (*q)[0] += (*q)[0] - pa[0] > PI ? -TAU : (*q)[0] - pa[0] < -PI ? TAU : 0;
        for (const double turn : {-TAU, 0.0, TAU}) if (max(pa[0], pb[0], pc[0]) + turn > all.x0 && min(pa[0], pb[0], pc[0]) + turn < all.x1)
          under.push_back({i, t, n}), hides.all.push_back({V3{pa[0] + turn, pa[1], pa[2]}, V3{pb[0] + turn, pb[1], pb[2]}, V3{pc[0] + turn, pc[1], pc[2]}});
        return;
      }
      if (dot(n, up) < 0.15 || max(pa[2], pb[2], pc[2]) < -0.06 || min(pa[2], pb[2], pc[2]) > 0.05) return;
      if (max(pa[0], pb[0], pc[0]) > all.x0 && min(pa[0], pb[0], pc[0]) < all.x1) under.push_back({i, t, n}), hides.all.push_back({pa, pb, pc});
    });

    /** What of the pattern is on this triangle of the figure, whose corners are at `w` in it. */
    const auto on = [&](const Under& u, const Three& w) {
      const GameArrays& m = *ground.meshes[u.i];
      Out& o = outs[u.i];
      const std::array<uint32_t, 3> v{m.index[u.t], m.index[u.t + 1], m.index[u.t + 2]};
      const double area = (w[1][0] - w[0][0]) * (w[2][1] - w[0][1]) - (w[2][0] - w[0][0]) * (w[1][1] - w[0][1]);
      if (abs(area) < 1e-12) return;
      const double lx = min(w[0][0], w[1][0], w[2][0]), hx = max(w[0][0], w[1][0], w[2][0]), ly = min(w[0][1], w[1][1], w[2][1]), hy = max(w[0][1], w[1][1], w[2][1]);
      List<V3> poly, before;
      List<int> at;
      for (size_t which = 0; which < cells.size(); which++) {
        const Cell& cell = cells[which];
        const Box& box = boxes[which];
        if (box.x0 >= hx || box.x1 <= lx || box.y0 >= hy || box.y1 <= ly) continue;
        // the cell's corners with how high each is, cut by the three sides of the figure's triangle
        poly.assign(cell.at.begin(), cell.at.end());
        for (int e = 0; e < 3 && poly.size() > 2; e++) {
          const double ax = w[e][0], ay = w[e][1], bx = w[(e + 1) % 3][0], by = w[(e + 1) % 3][1];
          const auto inside = [&](const V3& p) { return ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) * (area < 0 ? -1 : 1); };
          std::swap(poly, before), poly.clear();
          for (size_t k = 0; k < before.size(); k++) {
            const V3 &p0 = before[k], &p1 = before[(k + 1) % before.size()];
            const double d0 = inside(p0), d1 = inside(p1);
            if (d0 >= 0) poly.push_back(p0);
            if ((d0 < 0) != (d1 < 0)) {
              const double s = d0 / (d0 - d1);
              poly.push_back({p0[0] + (p1[0] - p0[0]) * s, p0[1] + (p1[1] - p0[1]) * s, p0[2] + (p1[2] - p0[2]) * s});
            }
          }
        }
        double room = 0;
        for (size_t k = 1; k + 1 < poly.size(); k++) room += (poly[k][0] - poly[0][0]) * (poly[k + 1][1] - poly[0][1]) - (poly[k + 1][0] - poly[0][0]) * (poly[k][1] - poly[0][1]);
        if (poly.size() < 3 || abs(room) < 1e-9) continue;
        // the same way round as the triangle it lies on
        if ((room < 0) != (area < 0)) std::reverse(poly.begin(), poly.end());
        at.clear();
        for (const V3& p : poly) {
          const double s = ((p[0] - w[0][0]) * (w[2][1] - w[0][1]) - (w[2][0] - w[0][0]) * (p[1] - w[0][1])) / area, r = ((w[1][0] - w[0][0]) * (p[1] - w[0][1]) - (p[0] - w[0][0]) * (w[1][1] - w[0][1])) / area;
          // (flat triangles that meet would part if each lifted what is on it its own way)
          V3 lift = up;
          if (ring) for (int k = 0; k < 3; k++) lift[k] = out[k] * cos(p[0]) + about[k] * sin(p[0]);
          at.push_back(point(o, m, v, {1 - s - r, s, r}, p[2] * CLEAR[lod] * K, cell.look, faceted ? -1 : int(which), faceted ? &lift : nullptr, u.n));
        }
        for (size_t k = 1; k + 1 < at.size(); k++) {
          if (faceted) { const int first = facet(o, at[0], cell.look, m, v[0], u.n); o.idx.insert(o.idx.end(), {uint32_t(first), uint32_t(at[k]), uint32_t(at[k + 1])}); }
          else if (at[0] != at[k] && at[k] != at[k + 1] && at[0] != at[k + 1]) o.idx.insert(o.idx.end(), {uint32_t(at[0]), uint32_t(at[k]), uint32_t(at[k + 1])});
        }
      }
    };
    // what lies under another layer all over is not seen, and has nothing of it
    hides.fill();
    for (size_t k = 0; k < under.size(); k++) if (!(bareOnly && !ground.bare[under[k].i][ground.meshes[under[k].i]->index[under[k].t]]) && !hides.covered(int(k))) on(under[k], hides.all[k]);
    return true;
  }
};
}  // namespace

List<uint8_t> bareOf(const GameArrays& a, const Opt<int>& skin) {
  List<uint8_t> out(a.vertices());
  if (a.inkId && skin) for (size_t v = 0; v < out.size(); v++) out[v] = (*a.inkId)[v] % 128 == *skin;
  if (a.bare) for (size_t k = 0; k < a.bare->size(); k += 2) std::fill_n(out.begin() + (*a.bare)[k], (*a.bare)[k + 1], uint8_t(1));
  return out;
}

Patched layPatches(const Ground& ground, const List<Patch>& patches) {
  Laying all(ground);
  Patched out;
  for (size_t i = 0; i < patches.size(); i++) if (!all.lay(patches[i])) out.missed.push_back(int(i));
  for (size_t i = 0; i < all.outs.size(); i++) {
    Out& o = all.outs[i];
    const GameArrays& m = *ground.meshes[i];
    Opt<GameArrays>& to = out.meshes.emplace_back();
    if (o.idx.empty()) continue;
    GameArrays& a = to.emplace();
    a.position = std::move(o.pos), a.normal = std::move(o.nor), a.color = std::move(o.col), a.skinIndex = std::move(o.si), a.skinWeight = std::move(o.sw), a.index = std::move(o.idx);
    if (m.uv) a.uv = std::move(o.uv);
    if (!ground.faceted && m.inkId) a.inkId = std::move(o.ink);
    for (int k = 0; k < 3; k++) for (size_t n = 0; n < o.laid[k].size(); n++) {
      Floats& by = o.laid[k][n];
      if (std::none_of(by.begin(), by.end(), [](float x) { return x != 0; })) continue;
      Opt<Named<Floats>>& into = k == 0 ? a.shapes : k == 1 ? a.turns : a.tints;
      if (!into) into.emplace();
      into->emplace_back(Laying::shapesOf(m, k)->data()[n].first, std::move(by));
    }
  }
  return out;
}

List<Patch> woundsOf(std::string_view how, bool bleeds, double seed) {
  if (how == "whole") return {};
  if (how != "hurt" && how != "badly") throw Refused("a person is whole, hurt or badly hurt, not \"" + Str(how) + "\"");
  Rng random = rng(seed * 104729 + 11);
  const auto side = [&] { return random() < 0.5 ? 'L' : 'R'; };
  const char a = side();
  const char b = side(), c = a == 'L' ? 'R' : 'L';
  List<Patch> all;
  const auto add = [&](const char* what, const char* where, char side, double size = 0) {
    Patch p{.what = what, .where = where, .side = side, .bleeds = bleeds};
    p.along = (random() - 0.5) * 0.16;
    p.round = (random() - 0.5) * 24;
    p.size = 0.9 + random() * 0.3;
    p.seed = floor(random() * 1000) + 1;
    if (size != 0) p.size = size;
    all.push_back(std::move(p));
  };
  add("cut", "upperArm", a);
  const char* const face = random() < 0.5 ? "cut" : "graze";
  add(face, "cheek", b, 0.62), add("cut", "thigh", c), add("graze", "forearm", c);
  if (how == "hurt") return all;
  const char* const front = random() < 0.5 ? "chest" : "belly";
  add("gash", front, c, 1.2), add("gash", "side", a), add("stab", "shoulder", c, 1.25), add("gash", "shin", a, 0.85), add("cut", "head", a, 0.75), add("gash", "back", b, 1.1);
  return all;
}

}  // namespace fx
