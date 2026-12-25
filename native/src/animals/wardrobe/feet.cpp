#include "../../core/math.h"
#include "fit.h"

namespace fx::animals::wardrobe {
namespace {

constexpr int ROWS = 9, COLS = 24;

/** A foot as it stands: its outline at every height from the ground (row 0) to `top`, drawn tight round toes, claws, hoofs and webs. */
struct Foot {
  Kit& k;
  double ground, top, len, wide;
  /** The middle of each row, how far out its outline is there all round, and the bones that move it. */
  List<Vec3> c;
  List<Doubles> r;
  List<List<Skin>> skins;

  /** A place on it: `v` from the ground (0) to the top (1) and on up, `a` round from straight ahead by the left, `off` out from it. */
  Vec3 at(double v, double a, double off = 0) const {
    const double y = clamp(v, 0, 1) * (ROWS - 1), b = mod(mod((a / TAU) * COLS, COLS) + COLS, COLS);
    const int i = min(ROWS - 2, int(floor(y))), j = int(floor(b));
    const double t = y - i, u = b - j;
    const auto out = [&](int n) { return lerp(r[n][j % COLS], r[n][(j + 1) % COLS], u); };
    const double far = lerp(out(i), out(i + 1), t) + off;
    const Vec3 m = c[i].clone().lerp(c[i + 1], t);
    return {m.x + sin(a) * far, lerp(ground, top, v), m.z + cos(a) * far};
  }
  const Skin& skin(double v, double a) const { return skins[int(fx::round(clamp(v, 0, 1) * (ROWS - 1)))][int(fx::round((mod(a / TAU, 1) + 1) * COLS)) % COLS]; }

  /** Part of it as cloth: heights `v` (each with how far it stands off), and from which angle to which. */
  void wall(std::string_view channel, const List<V2>& v, const Opt<V2>& arc = {}, double ribs = 0) const {
    const int nc = arc ? 14 : k.n(ribs ? 48 : 30), n = arc ? nc + 1 : nc, rows = int(v.size());
    Floats P(rows * n * 3), H(P.size());
    List<Skin> own;
    for (int i = 0; i < rows; i++) for (int j = 0; j < n; j++) {
      const auto [h, off] = v[i];
      const double a = arc ? lerp((*arc)[0], (*arc)[1], double(j) / nc) : (double(j) / nc) * TAU;
      at(h, a, off + (ribs ? ribs * cos(j * PI) : 0)).toArray(P, (i * n + j) * 3);
      Vec3(sin(a), 0, cos(a)).toArray(H, (i * n + j) * 3);
      own.push_back(skin(h, a));
    }
    addGrid(k.sink(channel), rows, n, P, [&](int i, int j) -> const Skin& { return own[i * n + j]; }, {.closed = !arc, .hint = &H});
  }
  /** Its underside, closed over. */
  void sole(std::string_view channel, double v, double off) const {
    constexpr double rings[] = {0.001, 0.6, 1};
    const int nc = k.n(24);
    Floats P(3 * nc * 3), H(P.size());
    const Vec3 middle = (at(v, 0) + at(v, PI)) * 0.5;
    for (int i = 0; i < 3; i++) for (int j = 0; j < nc; j++) {
      middle.clone().lerp(at(v, (double(j) / nc) * TAU, off), rings[i]).toArray(P, (i * nc + j) * 3);
      Vec3(0, -1, 0).toArray(H, (i * nc + j) * 3);
    }
    addGrid(k.sink(channel), 3, nc, P, [&](int, int j) -> const Skin& { return skin(0, (double(j) / nc) * TAU); }, {.closed = true, .hint = &H});
  }
  void hoop(std::string_view channel, double v, double off, const Girth& w) const {
    const int n = k.n(28);
    k.cord(channel, filled(n, [&](int j) { return at(v, (double(j) / n) * TAU, off); }), w, [&](const Vec3& p) { return skin(v, atan2(p.x - c[0].x, p.z - c[0].z)); }, {.closed = true, .cols = 7});
  }
};

/** What of an animal is grown at its feet, by the name of its channel or of what it is painted as. */
bool grownThere(std::string_view name) {
  for (std::string_view s : {"toe", "finger", "web", "disc", "pad", "nail", "claw", "hoof", "foot", "scale", "scute"}) if (name.find(s) != name.npos) return true;
  return false;
}
using Bones = std::array<bool, BONE_COUNT>;
/** Vertices of one of the animal's meshes: where each is, and how much of it goes with some bones. */
struct Points { int from, to; Fn<Vec3(int i)> at; Fn<double(int i, const Bones& set)> share; };
template <class M> Points pointsOf(const M& m, int from, int to) {
  return {from, to, [&m](int i) { return Vec3().fromArray(m.pos, i * 3); }, [&m](int i, const Bones& set) {
    double s = 0;
    for (int e = 0; e < 4; e++) if (set[m.si[i * 4 + e]]) s += m.sw[i * 4 + e];
    return s;
  }};
}
/** What of a foot is on the ground, or near enough: a small animal in the distance has few points there. */
List<Vec3> onGround(const List<Vec3>& pts, double ground, double high) {
  List<Vec3> q = pts;
  for (double h = high; h < 0.4; h *= 1.35) {
    q.clear();
    for (const Vec3& p : pts) if (p.y < ground + h) q.push_back(p);
    if (q.size() >= 14) break;
  }
  return q;
}
double extent(const List<Vec3>& pts, int way) {
  double lo = INF, hi = -INF;
  for (const Vec3& p : pts) lo = min(lo, p[way]), hi = max(hi, p[way]);
  return hi - lo;
}

/** The outline of some points round their middle, by the turn: the tightest round them that has no hollows. */
Doubles outline(const List<Vec3>& pts, const Vec3& middle) {
  const auto far = filled(COLS, [&](int j) {
    const double a = (double(j) / COLS) * TAU, sx = sin(a), cz = cos(a);
    double h = 0;
    for (const Vec3& p : pts) h = max(h, (p.x - middle.x) * sx + (p.z - middle.z) * cz);
    return h;
  });
  return filled(COLS, [&](int j) {
    double v = INF;
    for (int e = -5; e <= 5; e++) v = min(v, far[(j + e + COLS) % COLS] / cos((double(e) / COLS) * TAU));
    return v;
  });
}
/** Evened out from row to row, never tighter than it was. */
void even(Foot& f) {
  const auto r = f.r;
  const auto c = f.c;
  for (int i = 1; i < ROWS - 1; i++) {
    f.c[i].x = (c[i - 1].x + c[i].x * 2 + c[i + 1].x) / 4;
    f.c[i].z = (c[i - 1].z + c[i].z * 2 + c[i + 1].z) / 4;
    for (int j = 0; j < COLS; j++) {
      const double a = (double(j) / COLS) * TAU, d = (f.c[i].x - c[i].x) * sin(a) + (f.c[i].z - c[i].z) * cos(a);
      f.r[i][j] = max(r[i][j] - d, (r[i - 1][j] + r[i][j] * 2 + r[i + 1][j]) / 4 - d);
    }
  }
}

/** One foot of an animal, up to `high`; none if there is next to nothing of it. */
Opt<Foot> measured(Kit& k, const LegDef& l, const List<Points>& meshes, double high) {
  const Skel& skel = k.skel;
  const Str& last = l.bones.back();
  Bones foot{};
  for (size_t i = 0; i < skel.names.size(); i++) foot[i] = skel.names[i] == last || skel.isUnder(skel.names[i], l.toe);
  Bones above = foot;
  above[skel.index[l.bones[l.bones.size() - 2]]] = true;
  List<Vec3> pts, leg;
  for (const Points& o : meshes) for (int i = o.from; i < o.to; i++) {
    if (o.share(i, foot) > 0.5) pts.push_back(o.at(i));
    else if (o.share(i, above) > 0.6) leg.push_back(o.at(i));
  }
  if (pts.size() < 8) return {};
  double ground = INF;
  for (const Vec3& p : pts) ground = min(ground, p.y);
  const double joint = skel.j(last)[1] - ground;
  const auto under = onGround(pts, ground, max(0.012, joint * 0.25));
  const double along = extent(under, 2), across = extent(under, 0), len = max(along, across), top = ground + clamp(joint * 0.9, len * 0.45, len * 1.25) * high, step = (top - ground) / (ROWS - 1);
  for (const Vec3& p : leg) if (p.y < top * 1.1 + 0.02) pts.push_back(p);

  Foot f{k, ground, top, len, min(along, across), {}, {}, {}};
  for (int i = 0; i < ROWS; i++) {
    const double y = ground + step * i;
    List<Vec3> q;
    const auto slab = [&](double h) { q.clear(); for (const Vec3& p : pts) if (abs(p.y - y) < h) q.push_back(p); };
    slab(step * 0.75);
    for (int e = 1; q.size() < 10 && e < 6; e++) slab(step * (0.75 + e * 0.5));
    if (q.size() < 4) {
      f.c.push_back(i ? Vec3(f.c[i - 1]) : under[0]);
      f.r.push_back(i ? Doubles(f.r[i - 1]) : Doubles(COLS, len / 3));
      continue;
    }
    Vec3 lo = q[0], hi = q[0];
    for (const Vec3& p : q) lo.min(p), hi.max(p);
    f.c.push_back({(lo.x + hi.x) / 2, y, (lo.z + hi.z) / 2});
    f.r.push_back(outline(q, f.c[i]));
  }
  even(f);
  even(f);
  const Forms forms = k.only({last, l.toe});
  for (int i = 0; i < ROWS; i++) f.skins.push_back(filled(COLS, [&](int j) {
    const double a = (double(j) / COLS) * TAU;
    return k.flesh.weigh(f.c[i].x + sin(a) * f.r[i][j] * 0.85, ground + step * i, f.c[i].z + cos(a) * f.r[i][j] * 0.85, forms).skin;
  }));
  return f;
}
/** All the feet, two, four, six or eight, each measured by itself; `high` how far up the leg: 1 is over the ankle, about as high as the foot is long. */
List<Foot> feet(Kit& k, double high) {
  const auto& sinks = k.own().sinks;
  List<Points> meshes{pointsOf(*k.skinMesh, 0, int(k.skinMesh->pos.size() / 3))};
  for (const auto& [name, s] : sinks) if (grownThere(name)) meshes.push_back(pointsOf(*s, 0, s->count()));
  for (const Kit::Tag& t : k.tags) if (!startsWith(t.on, "~") && grownThere(t.on) && !grownThere(t.sink)) {
    if (const auto* s = sinks.find(t.sink)) meshes.push_back(pointsOf(**s, t.from, t.to));
  }
  List<Foot> all, out;
  for (const LegDef& l : k.skel.legs) if (auto f = measured(k, l, meshes, high)) all.push_back(std::move(*f));
  // (hands and claws are not walked on)
  double floor = INF;
  for (const Foot& f : all) floor = min(floor, f.ground);
  for (const Foot& f : all) if (f.ground < floor + 0.05) out.push_back(f);
  return out;
}
/** Fur under boots and socks lies flat. */
void flatten(Kit& k, const Foot& f) { k.press(filled(60, [&](int i) { return f.at((i % 5) / 4.0, (i / 12.0) * TAU); }), max(0.016, f.len * 0.3)); }

void socks(Kit& k) {
  const bool many = k.skel.legs.size() > 4;
  for (const Foot& f : feet(k, many ? 1.9 : 1.12)) {
    const double t = clamp(f.len * 0.055, many ? 0.0045 : 0.0022, 0.0065);
    flatten(k, f);
    const auto band = [&](std::string_view channel, double a, double b, double o = 1) { f.wall(channel, {{a, t * o}, {(a + b) / 2, t * (o + 0.12)}, {b, t * o}}); };
    f.sole("toe", 0.004, t * 0.6);
    f.wall("toe", {{0.004, t * 0.6}, {0.05, t}, {0.13, t * 1.05}});
    // the toes are the third colour as high up as they go
    band("knit", 0.13, 0.42);
    f.wall("toe", {{0.02, t * 0.9}, {0.12, t * 1.35}, {0.24, t * 1.35}, {0.34, t * 1.0}}, V2{-0.95, 0.95});
    band("stripe", 0.42, 0.53, 1.02);
    band("knit", 0.53, 0.64);
    band("stripe", 0.64, 0.75, 1.02);
    band("knit", 0.75, 0.86);
    f.wall("toe", {{0.85, t * 1.05}, {0.87, t * 1.7}, {0.96, t * 1.95}, {1.03, t * 1.7}, {1.03, t * 0.4}, {0.97, -t}}, {}, t * 0.2);
  }
}

void boots(Kit& k) {
  for (const Foot& f : feet(k, 1.3)) {
    const double t = clamp(f.len * 0.1, 0.004, 0.012), h = f.top - f.ground, s = clamp((f.len * 0.13) / h, 0.05, 0.2);
    flatten(k, f);
    // the sole stands out under it, in ribs
    f.sole("sole", 0.003, t * 1.5);
    f.wall("sole", {{0.003, t * 1.5}, {s * 0.12, t * 1.95}, {s * 0.9, t * 1.95}, {s, t * 1.7}, {s * 1.02, t * 0.9}});
    constexpr int ribs = 22;
    for (int i = 0; i < ribs; i++) {
      const double a = ((i + 0.5) / ribs) * TAU;
      const Vec3 out(sin(a), 0, cos(a));
      box(k.sink("sole"), Mat4().makeBasis({out.z, 0, -out.x}, {0, 1, 0}, out).setPosition(f.at(s * 0.52, a, t * 2.05)), {min(f.wide, f.len) * 0.09, s * h * 0.76, t * 0.6}, f.skin(0, a));
    }
    f.wall("rubber", {{s * 0.9, t * 1.15}, {lerp(s, 1, 0.12), t * 1.3}, {lerp(s, 1, 0.3), t * 1.15}, {0.5, t}, {0.7, t}, {0.93, t * 1.15}});
    // a cap over the toes, the stripe and the rolled edge
    f.wall("rubber", {{s, t * 1.35}, {lerp(s, 1, 0.1), t * 1.75}, {lerp(s, 1, 0.24), t * 1.6}, {lerp(s, 1, 0.3), t * 1.1}}, V2{-1, 1});
    f.wall("stripe", {{0.8, t * 1.1}, {0.81, t * 1.45}, {0.9, t * 1.5}, {0.91, t * 1.1}});
    f.wall("rubber", {{0.93, t * 1.15}, {1.0, t * 1.3}, {1.01, t * 0.7}, {0.96, -t * 0.5}});
    f.hoop("rubber", 1.0, t * 1.1, t * 0.55);
    const auto behind = [&](double v, double off) { return f.at(v, PI, off); };
    k.cord("stripe", {behind(0.86, t * 1.4), behind(1.08, t * 2.0), behind(1.17, t * 1.6), behind(1.08, t * 0.8), behind(0.95, t * 0.4)}, Girth(f.len * 0.055, t * 0.3), f.skin(1, PI), {.cols = 6, .up = {1, 0, 0}});
  }
}

List<WearDef> forFeet() {
  return {
    {
      .id = "socks", .label = "Knitted socks", .about = "As many as it has feet, all from the same ball of wool, with toes and cuffs in another colour.", .slot = "feet",
      .channels = {{"knit", {.kind = "knit", .color = "#c4503f"}}, {"stripe", {.kind = "knit", .color = "#f2e6ca"}}, {"toe", {.kind = "knit", .color = "#35607c"}}},
      .not_ = {"butterfly", "cat", "octopus", "sloth", "spider", "seal", "crow", "jellyfish", "starfish", "frog", "ant", "bat", "bee", "dragonfly", "centipede"},
      .build = socks,
    },
    {
      .id = "boots", .label = "Rubber boots", .about = "For puddles: thick ribbed soles, a stripe round the top and a loop to pull them on by.", .slot = "feet",
      .channels = {{"rubber", {.kind = "rubber", .color = "#d8a92f"}}, {"sole", {.kind = "rubber", .color = "#4a3b35"}}, {"stripe", {.kind = "plastic", .color = "#f3ead6"}}},
      .not_ = {"ant", "beetle", "chicken", "crocodile", "dog", "duck", "pig", "seal", "butterfly", "octopus", "jellyfish", "starfish", "camel", "frog", "bat", "bee", "boar", "centipede", "dragonfly", "penguin"},
      .build = boots,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_feet() { animals::registerWear(animals::wardrobe::forFeet()); }
}  // namespace fx
