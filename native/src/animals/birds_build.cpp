#include <unordered_map>

#include "../core/prims.h"
#include "birds.h"
#include "paint.h"

// What a bird is covered with: its feathers, its beak, its legs and feet, their paint, and what is worn over them.
namespace fx::animals::birds {

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0);

const Named<V2>& toesOf(const BirdJoints& q) {
  static const Named<V2> usual{{"In", {0.095, -36}}, {"Mid", {0.125, -2}}, {"Out", {0.1, 34}}, {"Back", {0.055, 168}}};
  return q.toes.empty() ? usual : q.toes;
}
/** A point put into a list of three numbers each. */
void put(Floats& all, int i, double x, double y, double z) { all[i * 3] = float(x), all[i * 3 + 1] = float(y), all[i * 3 + 2] = float(z); }
void put(Floats& all, int i, const Vec3& p) { put(all, i, p.x, p.y, p.z); }

double wild(double n) { const double s = sin(n * 91.7 + 3.1) * 43758.5; return s - floor(s); }
/** The vertices of the skin in no order, always the same one. */
List<int> strewn(int n, double seed = 0) {
  const Doubles at = filled(n, [&](int i) { return wild(i + 13 * seed); });
  List<int> order(n);
  std::iota(order.begin(), order.end(), 0);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return at[a] < at[b]; });
  return order;
}
/** Where feathers have grown already: whether a place is free of them. */
class Grown {
  double gap;
  std::unordered_map<int64_t, List<Vec3>> all;
  int64_t box(double v) const { return static_cast<int64_t>(floor(v / gap)) + 1048576; }
  static int64_t key(int64_t x, int64_t y, int64_t z) { return (x << 42) + (y << 21) + z; }
 public:
  explicit Grown(double gap) : gap(gap) {}
  void add(const Vec3& p) { all[key(box(p.x), box(p.y), box(p.z))].push_back(p); }
  bool free(const Vec3& p, double far) const {
    const int64_t a = box(p.x), b = box(p.y), c = box(p.z);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      const auto here = all.find(key(a + x, b + y, c + z));
      if (here != all.end()) for (const Vec3& q : here->second) if (q.distanceTo(p) < far) return false;
    }
    return true;
  }
};

/** The rows and the columns of a feather, as numbers and as the paint's table has them. */
struct Blade {
  Doubles v, u;
  List<Str> vs, us;
  Blade(Doubles v_, Doubles u_) : v(std::move(v_)), u(std::move(u_)), vs(mapped(v, text)), us(mapped(u, text)) {}
};
/** (the rows of one that is bent: closer together towards its end) */
Doubles bent(int n) { return filled(n, [&](int i) { return sin(((double(i) / (n - 1)) * PI) / 2) * 0.4 + (double(i) / (n - 1)) * 0.6; }); }
const Blade& FINE(int fine) {
  static const List<Blade> all{
    {{0, 0.38, 0.66, 0.8, 0.86, 0.96, 1}, {-1, -0.7, -0.6, 0.6, 0.7, 1}},
    {{0, 0.16, 0.3, 0.42, 0.54, 0.66, 0.78, 0.88, 0.95, 0.985, 1}, {-1, -0.8, -0.13, 0, 0.13, 0.8, 1}},
    {{0, 0.09, 0.17, 0.25, 0.33, 0.41, 0.49, 0.57, 0.65, 0.73, 0.8, 0.87, 0.92, 0.96, 0.985, 1}, {-1, -0.8, -0.13, 0, 0.13, 0.8, 1}},
    {bent(29), {-1, -0.8, -0.13, 0, 0.13, 0.8, 1}},
    {{0, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92, 1}, {-1, -0.4, 0.4, 1}},
  };
  return all[fine];
}
/** The same from afar (`detail` under 0.65): there are fewer of them then, and each is bigger. */
const Blade& COARSE(int fine) {
  static const List<Blade> all{
    {{0, 0.5, 0.8, 0.88, 1}, {-1, -0.65, 0.65, 1}},
    {{0, 0.25, 0.5, 0.75, 0.93, 1}, {-1, -0.7, 0, 0.7, 1}},
    {{0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.95, 1}, {-1, -0.7, 0, 0.7, 1}},
    {bent(12), {-1, -0.7, 0, 0.7, 1}},
    {{0, 0.35, 0.65, 0.88, 1}, {-1, 0, 1}},
  };
  return all[fine];
}
/** How much further apart, and wider, feathers are at a kit's detail. */
double sparse(const Kit& k) { return 1 / sqrt(clamp(k.detail, 0.3, 1)); }

/** `x.toFixed(3)`: by the number as it is, and what lies in the middle goes up (`printf` takes the even one). */
Str thousandths(double x) {
  const double v = abs(x), p = v * 1000, n = floor(p), over = (p - n) - 0.5 + std::fma(v, 1000, -p);
  const int all = static_cast<int>(n) + (over >= 0 ? 1 : 0);
  const Str last = std::to_string(1000 + all % 1000);
  return (x < 0 ? "-" : "") + std::to_string(all / 1000) + "." + last.substr(1);
}

/** The line of a feather that lies on the body from `root` on, however that bends under it, its tip `rise` over it. */
List<Vec3> lies(const Kit& k, const Vec3& root, const Vec3& n, const Vec3& dir, double len, double rise, bool trunkOnly, double lift = 0) {
  List<Vec3> out{root.clone().addScaledVector(n, -0.004)};
  Vec3 p = root, d = dir, m = n;
  for (int i = 1; i <= 3; i++) {
    p.addScaledVector(d, len / 3);
    const double off = k.flesh.at(p, {}, trunkOnly);
    if (abs(off) < len * 0.35) {
      m = k.flesh.normal(p, {}, trunkOnly);
      p.addScaledVector(m, -off);
      d.addScaledVector(m, -d.dot(m)).normalize();
    }
    out.push_back(p.clone().addScaledVector(m, 0.006 + lift + rise * pow(double(i) / 3, 1.3)));
  }
  return out;
}

/** The coat of a bird that has its feathers: what is worn finds them there. (One bird's, kept by its kit.) */
struct Coat { Sink* sink; };

}  // namespace

// ---- feathers ----------------------------------------------------------------------------------------------------------------------------------
const Barb* barb(const Spot& p) {
  if (p.on.empty() || p.on[0] != '~') return nullptr;
  // (asked for at every vertex of every feather: each place of the table is read once)
  static thread_local PerThread<std::unordered_map<Str, Barb>> barbs;
  const auto [at, first] = barbs().try_emplace(Str(p.on));
  if (first) {
    const Str& on = at->first;
    const size_t i = on.find('~', 1), v = on.find('~', i + 1), u = on.find('~', v + 1);
    at->second = {on.substr(1, i - 1), std::strtod(on.c_str() + i + 1, nullptr), std::strtod(on.c_str() + v + 1, nullptr), std::strtod(on.c_str() + u + 1, nullptr)};
  }
  return &at->second;
}

void feather(Kit& k, std::string_view kind, const FeatherOptions& o) {
  const Blade& blade = (k.detail < 0.65 ? COARSE : FINE)(o.fine);
  const Curve c = curve(o.line);
  const Vec3 out0 = Vec3(o.out).normalize();
  double len = 0;
  for (size_t i = 1; i < o.line.size(); i++) len = len + o.line[i].distanceTo(o.line[i - 1]);
  const int nr = static_cast<int>(blade.v.size()), nc = static_cast<int>(blade.u.size());
  const double from = clamp(1 - (o.wide / len) * lerp(1.1, 5, o.tip), 0.12, 0.92);
  Floats P(nr * nc * 3), H(P.size());
  List<Skin> skins;
  skins.reserve(nr);
  for (int r = 0; r < nr; r++) {
    const double v = blade.v[r];
    const Vec3 q = c(v), t = c(min(1, v + 0.04)).sub(c(max(0, v - 0.04))).normalize(), side = Vec3().crossVectors(out0, t).normalize(), out = Vec3().crossVectors(t, side);
    const double e = clamp((v - from) / (1 - from), 0, 1), end = lerp(sqrt(max(0, 1 - e * e)), 1 - pow(e, 1.35), o.tip);
    const double w = o.wide * lerp(0.5, 1, smoothstep(0, 0.3, v)) * max(end, 0.02) * (o.notch ? lerp(1, o.slim, smoothstep(*o.notch - 0.08, *o.notch + 0.08, v)) : 1) * (o.stalk ? lerp(*o.stalk, 1, smoothstep(0.55, 0.75, v)) : 1);
    for (int j = 0; j < nc; j++) {
      const double u = blade.u[j];
      // (the edges of a round tip come back from it, or the end is cut square)
      put(P, r * nc + j, q.clone().addScaledVector(side, u * w).addScaledVector(out, -o.cup * w * u * u - o.droop * len * v * v + (abs(u) < 0.05 ? 0.05 * w : 0)));
      put(H, r * nc + j, out);
    }
    skins.push_back(o.skin(v));
  }
  Sink& s = k.sink("coat");
  const int base = s.count();
  addGrid(s, nr, nc, P, [&](int i) -> const Skin& { return skins[i]; }, {.hint = &H});
  if (o.flat) for (int i = base; i < s.count(); i++) Vec3().fromArray(s.nor, i * 3).multiplyScalar(1 - o.flat).addScaledVector(out0, o.flat).normalize().toArray(s.nor, i * 3);
  const Str row = "~" + Str(kind) + "~" + thousandths(o.i) + "~";
  for (int r = 0; r < nr; r++) for (int j = 0; j < nc; j++) k.tags.push_back({"coat", base + r * nc + j, base + r * nc + j + 1, row + blade.vs[r] + "~" + blade.us[j], {}, 1});
}

void plumage(Kit& k, const PlumageOptions& o) {
  const Curve c = curve(o.line);
  double len = 0;
  for (size_t i = 1; i < o.line.size(); i++) len = len + o.line[i].distanceTo(o.line[i - 1]);
  const double far = sparse(k), gap = o.gap * far, slope = birdOf(k.skel).slope * DEG;
  const int rows = static_cast<int>(max(2, round(len / gap)));
  const Vec3 back = Vec3(0, -sin(slope), -cos(slope)).multiplyScalar(0.92).add(Vec3(0, -0.42, 0));
  const Str kind = o.kind.empty() ? "body" : o.kind;
  Grown near(gap);
  int n = 0;
  const auto grow = [&](const Vec3& p, double s, const Str* own = nullptr) {
    const Vec3 nn = k.flesh.normal(p, {}, true);
    const Weighed at = k.flesh.weigh(p.x, p.y, p.z, {}, true);
    const std::string_view part = own ? *own : at.form ? std::string_view(at.form->part) : std::string_view();
    const double much = o.where ? o.where({p, nn, s, part}) : 1;
    if (much <= 0) return;
    near.add(p);
    Vec3 w = o.way ? Vec3(o.way(p, nn)) : back.clone().lerp(Vec3(0, -1, 0), smoothstep(-0.1, 0.45, -nn.dot(back)));
    w.addScaledVector(nn, -w.dot(nn));
    if (w.lengthSq() < 1e-4) w.copy(Y).negate().addScaledVector(nn, nn.y);
    // (no two alike: a little shorter, a little askew)
    const double v = 0.92 + 0.16 * wild(n), long_ = o.len * much * v * lerp(1, far, 0.5);
    const Vec3 dir = w.normalize().applyAxisAngle(nn, (wild(n + 0.5) - 0.5) * 0.2);
    feather(k, kind, {.line = lies(k, p, nn, dir, long_, long_ * o.rise, true, o.lift), .out = nn, .wide = o.wide * much * v * far, .tip = o.tip, .cup = 0.12, .droop = o.droop, .fine = o.fine, .skin = at.skin, .i = s, .flat = 0.62});
    n++;
  };
  for (int r = 0; r <= rows; r++) {
    const double s = double(r) / rows;
    const Vec3 m = c(s), z = c(min(1, s + 0.03)).sub(c(max(0, s - 0.03))).normalize();
    const List<RingPoint> first = k.ring(m, z, 12);
    double round_ = 0;
    for (int i = 0; i < 12; i++) round_ = round_ + first[i].p.distanceTo(first[(i + 1) % 12].p);
    const int num = static_cast<int>(max(5, round(round_ / (gap * 1.05))));
    Vec3 up = Vec3(0, 1, 0).addScaledVector(z, -z.y);
    if (up.lengthSq() < 1e-3) up.set(0, 0, 1).addScaledVector(z, -z.z);
    up.normalize();
    const Vec3 x = Vec3().crossVectors(up, z).normalize();
    for (int i = 0; i < num; i++) {
      const double a = ((i + (r % 2 ? 0.5 : 0)) / num) * TAU;
      const Opt<Vec3> p = k.flesh.hit(m, up.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a)), 0.8, true);
      if (p) grow(*p, s);
    }
  }
  // what the rows have left bare: the front of the breast, a bulge between two of them
  const FleshMesh& m = *k.skinMesh;
  const List<Str> fill = o.fill ? *o.fill : o.kind.empty() ? List<Str>{"trunk"} : List<Str>();
  if (fill.empty()) return;
  const List<Vec3> line = filled(21, [&](int i) { return c(double(i) / 20); });
  for (const int i : strewn(static_cast<int>(m.pos.size() / 3))) {
    const Prim& f = *k.flesh.forms[m.form[i]];
    if (f.group || !includes(fill, f.part) || m.dug[i]) continue;
    const Vec3 p = Vec3().fromArray(m.pos, i * 3);
    if (!near.free(p, gap * 0.86)) continue;
    int best = 0;
    for (int j = 0; j < 21; j++) if (line[j].distanceTo(p) < line[best].distanceTo(p)) best = j;
    grow(p, double(best) / 20, &f.part);
  }
}

void tufts(Kit& k, std::string_view kind, const Fn<double(const ShagAt& q)>& where, const TuftOptions& o) {
  const FleshMesh& m = *k.skinMesh;
  const double far = sparse(k), gap = o.gap * far;
  Grown near(gap);
  for (const int i : strewn(static_cast<int>(m.pos.size() / 3), o.seed)) {
    if (m.dug[i]) continue;
    const Vec3 p = Vec3().fromArray(m.pos, i * 3), n = Vec3().fromArray(m.nor, i * 3);
    const Place at = k.flesh.place(m.form[i], p.x, p.y, p.z);
    const double big = where({p.x, p.y, p.z, at.part, at.s, at.round, n});
    if (big <= 0 || !near.free(p, gap)) continue;
    near.add(p);
    Vec3 d = o.way(p, n);
    d.addScaledVector(n, -d.dot(n));
    if (d.lengthSq() < 1e-5) continue;
    const double v = big * (0.85 + 0.3 * wild(i)), len = o.len * v * lerp(1, far, 0.5);
    const List<Vec3> line = lies(k, p, n, d.normalize(), len, len * o.rise, false);
    feather(k, kind, {.line = line, .out = n, .wide = o.wide * v * far, .tip = o.tip, .cup = 0.12, .fine = o.fine, .skin = k.skinAt(p), .i = at.s, .flat = 0.62});
  }
}

// ---- the wing ----------------------------------------------------------------------------------------------------------------------------------
void wing(Kit& k, const WingOptions& o) {
  const Five quills = birdOf(k.skel).rest.quills;
  const double far = sparse(k), W = o.wide * far, thick = o.thick, camber = o.camber;
  const auto few = [&](double n) { return static_cast<int>(max(2, round(n / far))); };
  const int np = few(o.primaries), ns = few(o.secondaries), nt = few(o.tertials);
  const auto piece = [](double w) { return static_cast<int>(min(3, floor(w))); };
  const auto five = [&](const Five& a, double w) { const int i = piece(w); return lerp(a[i], a[i + 1], w - i); };
  k.sides([&](int s, const Str& side) {
    std::array<Vec3, 5> J;
    for (int i = 0; i < 5; i++) J[i] = v3(k.j(side + (i == 0 ? "Arm" : i == 1 ? "Forearm" : i == 2 ? "Hand" : i == 3 ? "Quill4" : "Quill5"))).add(Vec3(o.off * s, 0, 0));
    const auto at = [&](double w) { const int i = piece(w); return J[i].clone().lerp(J[i + 1], w - i); };
    const auto skin = [&](double w) {
      const int i = piece(w);
      const double t = w - i;
      return t ? k.skel.skin({{side + QUILLS()[i], 1 - t}, {side + QUILLS()[i + 1], t}}) : k.skel.skin({{side + QUILLS()[i], 1 - t}});
    };
    // `w` is how far along the wing: 0 the shoulder, 1 the elbow, 2 the wrist, 4 the end of the hand; `lead` how far ahead of the bones the root is
    struct More { double tip = 0.2; Opt<double> notch; double slim = 0.5; int fine = 1; Opt<double> droop; };
    const auto grow = [&](std::string_view kind, double w, double len, double wide, double layer, double lead, const More& more) {
      const double a = five(quills, w) * DEG;
      const Vec3 d(0, -cos(a), sin(a)), r = at(w).add(Vec3(layer * s, 0, 0)).addScaledVector(d, -lead);
      feather(k, kind, {.line = {r, r.clone().addScaledVector(d, len)}, .out = {double(s), 0, 0}, .wide = wide, .tip = more.tip, .cup = 0.12, .droop = orElse(more.droop, camber), .notch = more.notch, .slim = more.slim, .fine = more.fine, .skin = skin(w), .i = w / 4});
    };
    const double e = thick * 0.075;
    for (int i = 0; i < np; i++) {
      const double t = double(i) / (np - 1), w = 2.03 + 1.97 * t;
      More more{.tip = o.tip * lerp(0.4, 1, t), .slim = 0.52};
      if (o.notch && t > 0.35) more.notch = lerp(*o.notch + 0.2, *o.notch, t);
      grow("primary", w, five(o.long_, w), W * lerp(0.95, 0.72, t), (np - 1 - i) * e - thick * 0.6, thick * 0.3, more);
    }
    for (int i = 0; i < ns; i++) { const double t = double(i) / (ns - 1), w = lerp(1.98, 1.04, t); grow("secondary", w, five(o.long_, w), W, (np + i) * e - thick * 0.6, thick * 0.3, {.tip = 0.05}); }
    for (int i = 0; i < nt; i++) { const double t = (i + 0.6) / nt, w = 1 - 0.8 * t; grow("tertial", w, five(o.long_, w), W * 1.1, (np + ns + i) * e - thick * 0.6, thick * 0.2, {.tip = 0.1}); }
    // over their roots: a long row, a middle one, and small ones up to the edge; and one row under
    const int rows = o.coverts;
    const auto top = [&](double w) { return (w < 2 ? (np + (2 - w) * ns) * e : ((4 - w) / 2) * np * e) - thick * 0.6; };
    for (int r = 0; r < rows; r++) {
      const double f = 0.52 * pow(0.66, r);
      const int n = static_cast<int>(round((np + ns + nt) * lerp(0.62, 0.8, double(r) / max(1, rows - 1))));
      for (int i = 0; i < n; i++) {
        const double w = lerp(3.85, 0.12, (i + (r % 2) * 0.5) / n);
        grow("covert", w, min(five(o.long_, w), o.long_[2]) * f, W * (0.92 - 0.12 * r), top(w) + thick * (0.45 + 0.32 * r), thick * (0.5 + 0.75 * r), {.tip = 0.05, .fine = 0, .droop = camber * 0.6});
      }
    }
    for (int i = 0, n = np + 4; i < n; i++) { const double w = lerp(3.8, 0.3, double(i) / (n - 1)); grow("under", w, min(five(o.long_, w), o.long_[2]) * 0.5, W * 0.95, -thick * 0.95, thick * 0.4, {.tip = 0.05, .fine = 0, .droop = -camber * 0.5}); }
    // the arm itself, flat, one piece to a bone, each round at its ends so that they turn on each other
    Sink& S = k.sink("coat");
    const auto limb = [&](const Vec3& a, const Vec3& b, double r0, double r1, const Str& bone) {
      const int from = S.count(), n = 8, cols = k.n(10);
      const Vec3 d = b - a;
      const double l = d.length();
      const Vec3 y = d.clone().multiplyScalar(1 / l), z = Vec3(s, 0, 0).addScaledVector(y, -y.x * s).normalize(), x = Vec3().crossVectors(y, z);
      Floats P((n + 1) * cols * 3), H(P.size());
      const Skin sk = k.on(side + bone);
      for (int i = 0; i <= n; i++) {
        const double v = double(i) / n, q = lerp(-r0, l + r1, 0.5 - 0.5 * cos(PI * v)), t = clamp(q / l, 0, 1), r = lerp(r0, r1, t), over = q < 0 ? -q / r0 : q > l ? (q - l) / r1 : 0, w = r * sqrt(max(0, 1 - over * over));
        for (int j = 0; j < cols; j++) {
          const double g = (double(j) / cols) * TAU;
          put(P, i * cols + j, a.clone().addScaledVector(y, q).addScaledVector(x, cos(g) * w).addScaledVector(z, sin(g) * w * 0.62));
          put(H, i * cols + j, x.x * cos(g) + z.x * sin(g), x.y * cos(g) + z.y * sin(g), x.z * cos(g) + z.z * sin(g));
        }
      }
      addGrid(S, n + 1, cols, P, [&]() -> const Skin& { return sk; }, {.closed = true, .hint = &H});
      k.tags.push_back({"coat", from, S.count(), "~wing~0~0.3~0.4", {}, 1});
    };
    limb(J[0], J[1], thick * 1.5, thick * 1.2, "Arm");
    limb(J[1], J[2], thick * 1.2, thick * 1.1, "Forearm");
    limb(J[2], J[4], thick * 1.1, thick * 0.7, "Hand");
    // the skin between the arm and the forearm, with its own small feathers: it is the wing's leading edge when it is stretched
    const int n = 6, m = 5, from = S.count();
    Floats P((n + 1) * (m + 1) * 3), H(P.size());
    const auto web = [&](double f, double t) { return J[0].clone().lerp(J[1], f).lerp(J[2].clone().lerp(J[1], f), t); };
    const auto between = [&](double t) { return k.skel.skin({{side + "Arm", 1 - t}, {side + "Forearm", t}}); };
    const List<Skin> ws = filled(m + 1, [&](int j) { return between(double(j) / m); });
    for (int i = 0; i <= n; i++) for (int j = 0; j <= m; j++) {
      Vec3 p = web((double(i) / n) * 0.96, double(j) / m);
      p.x += s * thick * 0.35;
      put(P, i * (m + 1) + j, p);
      put(H, i * (m + 1) + j, s, 0, 0);
    }
    addGrid(S, n + 1, m + 1, P, [&](int, int j) -> const Skin& { return ws[j]; }, {.hint = &H});
    k.tags.push_back({"coat", from, S.count(), "~wing~0~0.3~0.4", {}, 1});
    const double small = o.long_[2] * 0.24;
    for (int i = 0; i < 5; i++) for (const double t : {0.06, 0.24, 0.42, 0.6, 0.78, 0.95}) {
      Vec3 p = web(i / 5.2 + mod(t * 10, 2) * 0.04, t);
      const double a = quills[1] * DEG;
      const Vec3 d(0, -cos(a), sin(a));
      p.x += s * (thick * 0.7 + top(1.5) * 0.7 + (5 - i) * e);
      const double b = t < 0.5 ? smoothstep(0, 0.5, t) * 0.5 : 0.5 + 0.5 * smoothstep(0.5, 1, t);
      feather(k, "lesser", {.line = {p, p.clone().addScaledVector(d, small)}, .out = {double(s), 0, 0}, .wide = W * 0.72, .tip = 0.05, .cup = 0.2, .droop = camber, .fine = 0, .skin = between(b), .i = t});
    }
  });
}

// ---- the tail ----------------------------------------------------------------------------------------------------------------------------------
void tailFan(Kit& k, const TailOptions& o) {
  BirdInfo& info = birdOf(k.skel);
  const double far = sparse(k), open = o.open, B = o.tent * DEG, root = orElse(o.root, o.wide * 1.2), W = o.wide * far;
  const int n = static_cast<int>(max(3, round(o.n / far)));
  const Vec3 a = v3(k.j("Tail1"));
  const Vec3 axis = (k.skel.roles.tail.size() > 1 ? v3(k.j("Tail2")) : Vec3(0, info.joints.tail[1][0], info.joints.tail[1][1])).sub(a).normalize(), N(0, -axis.z, axis.y);
  if (o.kind == "tail") info.tent = o.tent;
  const auto grow = [&](std::string_view kind, double t, double len, double wide, double lift, int fine, double tip, double droop) {
    const int s = t < 0 ? -1 : 1;
    const double m = abs(t), b = B * smoothstep(0, 0.35, m), g = m * open * DEG;
    const Vec3 lat = Vec3(s * cos(b), 0, 0).addScaledVector(N, -sin(b)), d = axis.clone().multiplyScalar(cos(g)).addScaledVector(lat, sin(g)), out = N.clone().multiplyScalar(cos(b)).add(Vec3(s * sin(b), 0, 0));
    const Vec3 p = a.clone().addScaledVector(axis, -0.02).addScaledVector(lat, m * root).addScaledVector(out, lift);
    const double f = m * info.fans;
    const int i = static_cast<int>(min(info.fans - 1, floor(f)));
    const double w = f - i;
    const Str fan = (s > 0 ? "Left" : "Right") + Str("Fan");
    const Skin skin = info.fans ? k.skel.skin({{i ? fan + std::to_string(i) : "Tail1", 1 - w}, {fan + std::to_string(i + 1), w}}) : k.on("Tail1");
    feather(k, kind, {.line = {p, p.clone().addScaledVector(d, len)}, .out = out, .wide = wide, .tip = tip, .droop = droop, .fine = fine, .skin = skin, .i = m});
  };
  const double step = W * 0.05;
  for (int i = 0; i < n; i++) { const double t = n > 1 ? (double(i) / (n - 1)) * 2 - 1 : 0; grow(o.kind, t, o.len(abs(t)), W, -abs(t) * n * step * 0.5 + (i % 2) * 0.0004, o.fine, o.tip, o.droop); }
  for (int r = 0; r < o.coverts; r++) for (const bool under : {false, true}) {
    const int c = static_cast<int>(max(3, round(n * 0.7) - r));
    for (int i = 0; i < c; i++) {
      const double t = ((i + (r % 2) * 0.5) / (c - 0.5)) * 1.9 - 0.95;
      grow(under ? "undertail" : "uppertail", t, o.len(abs(t)) * (0.44 - 0.14 * r), W * 0.95, (under ? -1 : 1) * (0.006 + 0.005 * r) - abs(t) * n * step * 0.5, 0, 0.1, under ? -0.05 : 0.05);
    }
  }
}

// ---- the crest ---------------------------------------------------------------------------------------------------------------------------------
void crest(Kit& k, const CrestOptions& o) {
  const int n = o.n;
  const Vec3 a = o.from, b = o.to;
  const Str bone = !o.bone.empty() ? o.bone : k.skel.has("Crest") ? "Crest" : "Head";
  for (int i = 0; i < n; i++) {
    const double t = n > 1 ? double(i) / (n - 1) : 0.5, side = ((i % 3) - 1) * o.spread * DEG, up = lerp(o.lean[0], o.lean[1], t) * DEG;
    const Vec3 d(sin(side), sin(up) * cos(side), cos(up) * cos(side)), out((i % 2 ? -1 : 1) * 0.8, -cos(up) * 0.6, sin(up) * 0.6);
    const double len = o.len(t), bend = o.droop;
    const Vec3 root = a.clone().lerp(b, t).addScaledVector(d, -0.004);
    const auto at = [&](double v) { return root.clone().addScaledVector(d, len * v).add(Vec3(0, -bend * len * v * v * max(0.3, -cos(up)), -bend * len * v * v * max(0, sin(up)) * -0.6)); };
    const double w = bone == "Head" ? 0 : lerp(1, 0.35, t);
    const Skin skin = w ? k.skel.skin({{"Head", 1 - w}, {bone, w}}) : k.on("Head");
    feather(k, o.kind, {.line = {at(0), at(0.25), at(0.5), at(0.75), at(1)}, .out = out, .wide = o.wide, .tip = o.tip, .cup = 0.3, .stalk = o.stalk, .fine = 1, .skin = skin, .i = t});
  }
}
void globe(Kit& k, const Pt& at, double r, double wide, const GlobeOptions& o) {
  const Vec3 c = at;
  const Skin skin = k.on(!o.bone.empty() ? o.bone : k.skel.has("Crest") ? "Crest" : "Head");
  const double far = sparse(k);
  const int n = static_cast<int>(round(o.n / (far * far)));
  for (int i = 0; i < n; i++) {
    const double y = 1 - (double(i) / n) * 1.45, a = i * 2.39996, q = sqrt(max(0, 1 - y * y));
    const Vec3 d(cos(a) * q, y, sin(a) * q);
    // (the eyes see out from under it)
    if (d.z > 0.15 && d.y < o.face) continue;
    const Vec3 root = c.clone().addScaledVector(d, r * 0.62), way = d.clone().add(Vec3(0, 0.05 - 0.5 * q, d.z > 0 ? 0 : -0.12)).normalize();
    feather(k, "crest", {.line = {root, root.clone().addScaledVector(d, r * 0.52).addScaledVector(way, r * 0.16), root.clone().addScaledVector(d, r * 0.7).addScaledVector(way, r * 0.62)}, .out = d, .wide = wide * far, .tip = 0.15, .fine = 0, .skin = skin, .i = double(i) / n, .flat = 0.55});
  }
}

// ---- beaks -------------------------------------------------------------------------------------------------------------------------------------
const Rec<ChannelLook>& BIRD_CHANNELS() {
  static const Rec<ChannelLook> all{
    {"beak", {.kind = "leather", .color = "beak"}}, {"beakTip", {.kind = "leather", .color = "beakTip"}}, {"mouth", {.kind = "skin", .color = "mouth"}},
    {"nostril", {.kind = "rubber", .color = "#2b211c"}}, {"web", {.kind = "leather", .color = "legs"}}, {"claw", {.kind = "leather", .color = "claws"}},
  };
  return all;
}

void beak(Kit& k, const BeakOptions& o) {
  const double y0 = o.at[1], z0 = o.at[2], len = o.len, wide = o.wide, full = o.full;
  constexpr int rows = 14, cols = 10;
  const auto W = [&](double f) { return wide * pow(max(0, 1 - pow(max(0, f), 1 / full + 0.4)), full) * (1 + o.spoon * smoothstep(0.25, 0.8, f)); };
  const auto mid = [&](double f) { return y0 - len * o.bend * f * f; };
  const auto half = [&](std::string_view bone, double L, double H, int s) {
    const Skin skin = k.on(bone);
    struct Row { double z, y, w, h; };
    const auto row = [&](double f) {
      const double g = max(0, f), h = H * pow(max(0, 1 - pow(g, 1 / full + 0.5)), full * 0.9), drop = s > 0 ? o.hook * len * pow(g, 4) : 0;
      return Row{z0 + L * f, mid(g * (L / len)) - drop, W(f) * (s > 0 ? 1 : 0.9), max(h, 0.0004) + (s > 0 ? drop * 0.35 : 0)};
    };
    const auto shell = [&](std::string_view channel, double a, double b, int n) {
      Floats P((n + 1) * (cols + 1) * 3), Hn(P.size());
      for (int i = 0; i <= n; i++) {
        const Row r = row(lerp(a, b, pow(double(i) / n, 0.85)));
        for (int j = 0; j <= cols; j++) {
          const double q = (double(j) / cols) * PI, c = cos(q);
          put(P, i * (cols + 1) + j, sign(c) * pow(abs(c), 0.8) * r.w, r.y + s * pow(sin(q), 1.1) * r.h, r.z);
          put(Hn, i * (cols + 1) + j, c, s * sin(q) + 0.001, 0.1);
        }
      }
      addGrid(k.sink(channel), n + 1, cols + 1, P, [&]() -> const Skin& { return skin; }, {.hint = &Hn});
    };
    if (o.tip < 1) shell("beak", -0.25, o.tip, 9), shell("beakTip", o.tip, 1, 7);
    else shell("beak", -0.25, 1, rows);
    // what is seen when it opens
    Floats P((rows + 1) * 5 * 3), Hn(P.size());
    for (int i = 0; i <= rows; i++) {
      const Row r = row(lerp(-0.2, 0.97, double(i) / rows));
      for (int j = 0; j < 5; j++) {
        const double u = double(j) / 2 - 1;
        put(P, i * 5 + j, u * r.w * 0.94, r.y + s * (0.12 + 0.3 * (1 - u * u)) * r.h, r.z);
        put(Hn, i * 5 + j, 0, -s, 0);
      }
    }
    addGrid(k.sink("mouth"), rows + 1, 5, P, [&]() -> const Skin& { return skin; }, {.hint = &Hn});
  };
  half("Head", len, o.high, 1);
  half("Jaw", len * o.lower, o.low, -1);
  k.cord("tongue", {{0, y0 - o.low * 0.2, z0}, {0, mid(0.35) - o.low * 0.1, z0 + len * 0.35}, {0, mid(0.65) - o.low * 0.05, z0 + len * 0.65}}, Girth(o.low * 0.18, wide * 0.42), k.on("Jaw"));
  const double ns = o.nostril;
  if (ns > 0) k.sides([&](int s) { k.bead("nostril", {s * W(ns) * 0.62, mid(ns) + o.high * 0.56 * (1 - ns * 0.6), z0 + len * ns}, {wide * 0.12, o.high * 0.12, len * 0.075}, k.on("Head"), {.rows = 4, .cols = 6}); });
}

// ---- legs and feet -----------------------------------------------------------------------------------------------------------------------------
void legs(Kit& k, const LegOptions& o) {
  Flesh& f = k.flesh;
  // (from afar the cells of the skin would be too big for a thing as thin as this: they grow more slowly, and the leg with them)
  f.cell *= pow(clamp(k.detail, 0.2, 1), 0.3);
  const double least = (0.66 * f.cell) / min(1, k.detail), shank = max(o.shank, least), toe = max(orElse(o.toe, o.shank * 0.85), least * 0.62);
  const V2 drum = o.drum ? *o.drum : V2{shank * 1.7, shank * 2}, thigh = o.thigh;
  const Named<V2>& toes = toesOf(birdOf(k.skel).joints);
  f.both([&] { f.limb("leg", 0.045, [&] {
    const Vec3 h = v3(k.j("LeftThigh")), n = v3(k.j("LeftShin")), c = v3(k.j("LeftFoot")), b = v3(k.j("LeftToe")), m = n.clone().lerp(c, 0.55), low = n.clone().lerp(c, 0.86);
    f.tube({.part = "thigh", .bones = {"LeftThigh", "LeftShin"}, .keys = {
      {{h.x, h.y - 0.02, h.z}, thigh}, {{n.x, n.y + 0.02, n.z - 0.03}, {thigh[0] * 0.92, thigh[1] * 0.86}}, {{m.x, m.y, m.z}, {lerp(thigh[0], drum[0], 0.55), lerp(thigh[1], drum[1], 0.6)}}, {{low.x, low.y, low.z}, drum},
    }, .k = 0.018, .side = {1, 0, 0}});
    // dry and scaly, thick at the joints
    const auto down = [&](double v) { return V3{lerp(c.x, b.x, v), lerp(c.y, b.y, v), lerp(c.z, b.z, v)}; };
    f.tube({.part = "shank", .bones = {"LeftShin", "LeftFoot", "LeftToe"}, .keys = {
      {{low.x, low.y, low.z}, shank * 1.02}, {{c.x, c.y, c.z}, {shank * 1.12, shank * 1.35}}, {down(0.3), {shank * 0.9, shank * 1.05}},
      {down(0.75), {shank * 0.92, shank * 1.05}}, {{b.x, max(b.y, toe * 1.1) + toe * 0.3, b.z}, {shank * 1.15, shank * 1.1}},
    }, .k = 0.01, .side = {1, 0, 0}});
    for (const std::string_view name : TOES) {
      const V2* d = toes.find(name);
      if (!d) continue;
      const Str t(name);
      const double a = (*d)[1] * DEG, long_ = (*d)[0];
      const auto on = [&](double v, double y) { return V3{b.x + sin(a) * long_ * v, y * toe, b.z + cos(a) * long_ * v}; };
      // (knuckles: a toe is a row of pads)
      f.tube({.part = "toe", .bones = {"LeftToe", "LeftToe" + t, "LeftTip" + t}, .keys = {
        {on(0, 1.25), toe * 1.05}, {on(0.28, 1.15), {toe * 1.02, toe * 1.08}}, {on(0.46, 1.0), {toe * 0.84, toe * 0.88}}, {on(0.64, 1.02), {toe * 0.95, toe * 0.98}}, {on(0.8, 0.86), {toe * 0.74, toe * 0.76}}, {on(0.93, 0.86), {toe * 0.78, toe * 0.8}},
      }, .k = 0.006, .side = {cos(a), 0, -sin(a)}});
    }
  }); });
  f.finer('y', 0, toe * 3.2, 2);
}
void claws(Kit& k, double len, double r, double hook) {
  const Named<V2>& toes = toesOf(birdOf(k.skel).joints);
  k.sides([&](int s, const Str& side) {
    const Vec3 b = v3(k.j(side + "Toe"));
    for (const std::string_view t : TOES) {
      const V2* d = toes.find(t);
      if (!d) continue;
      const double a = (*d)[1] * DEG;
      const Vec3 w(sin(a) * s, 0, cos(a)), p = b.clone().addScaledVector(w, (*d)[0] * 0.95).setY(r * 1.5);
      k.spike("claw", {p, p.clone().addScaledVector(w, len * 0.55).add(Vec3(0, len * 0.2 * hook + r * 0.4, 0)), p.clone().addScaledVector(w, len).add(Vec3(0, -len * 0.55 * hook, 0))}, r, k.on(side + "Tip" + Str(t)), {.cols = 7, .steps = 6});
    }
  });
}
void webs(Kit& k, double deep, double thick) {
  const Named<V2>& toes = toesOf(birdOf(k.skel).joints);
  k.sides([&](int s, const Str& side) {
    const Vec3 b = v3(k.j(side + "Toe"));
    const auto on = [&](const V2& toe, double v) { return Vec3(b.x + s * sin(toe[1] * DEG) * toe[0] * v, 0, b.z + cos(toe[1] * DEG) * toe[0] * v); };
    // what moves a place so far along a toe, `much` of it, added to what does already
    const auto along = [&](Named<double>& all, const Str& t, double v, double much) {
      const double w = smoothstep(0.05, 0.2, v), e = smoothstep(0.45, 0.65, v);
      for (const auto& [bone, x] : {std::pair(side + "Toe", 1 - w), std::pair(side + "Toe" + t, w * (1 - e)), std::pair(side + "Tip" + t, w * e)}) { double& sum = all[bone]; sum = sum + x * much; }
    };
    for (const auto& [A, B] : {std::pair<Str, Str>("In", "Mid"), std::pair<Str, Str>("Mid", "Out")}) {
      const V2 *qa = toes.find(A), *qb = toes.find(B);
      if (!qa || !qb) continue;
      for (const int top : {1, 0}) {
        constexpr int n = 8, m = 6;
        Floats P((n + 1) * (m + 1) * 3), H(P.size());
        List<Skin> sk;
        for (int i = 0; i <= n; i++) for (int j = 0; j <= m; j++) {
          // (its edge hangs in between two toes)
          const double u = double(j) / m, v = (double(i) / n) * deep * (1 - 0.2 * 4 * u * (1 - u));
          const Vec3 p = on(*qa, v).lerp(on(*qb, v), u);
          Named<double> all;
          along(all, A, v, 1 - u);
          along(all, B, v, u);
          put(P, i * (m + 1) + j, p.x, 0.006 + top * thick + 0.004 * (1 - v), p.z);
          put(H, i * (m + 1) + j, 0, top ? 1 : -1, 0);
          sk.push_back(k.skel.skin(all));
        }
        addGrid(k.sink("web"), n + 1, m + 1, P, [&](int i, int j) -> const Skin& { return sk[i * (m + 1) + j]; }, {.hint = &H});
      }
    }
  });
}

// ---- paint -------------------------------------------------------------------------------------------------------------------------------------
V3 scallops(const Spot& p, double size, double lanes, double seed) {
  const double y = p.along / (size * 0.8), a = ((90 - p.round) / 180) * lanes;
  // the row nearest the head lies over the next: the first whose tip comes this far
  for (double r = floor(y) - 1; r <= floor(y) + 1; r++) {
    const double f = (y - r) / 1.6, x = a + (toInt(r) & 1 ? 0.5 : 0), c = round(x), u = abs(x - c) * 2;
    if (f < 0 || f > 1) continue;
    const double tip = 0.62 + 0.38 * sqrt(max(0, 1 - u * u));
    if (f > tip) continue;
    return {edge(f, tip - 0.13, 0.08), wild(r * 31.7 + c * 7.3 + seed + (p.side > 0 ? 0 : 0.37)), f / tip};
  }
  return {0, 0, 0};
}
void scales(Spot& p, const RGB& skin, const RGB& line, double size) {
  p.set(skin);
  const bool front = p.part == "toe" ? p.round > 5 : p.round > -15;
  const double f = p.along / size, d = abs(f - floor(f) - 0.5) * 2;
  if (front) p.mix(line, 0.75 * edge(d, 0.8, 0.14));
  else { const Cell c = cells(p.x, p.y, p.z, size * 0.75, 3, 0.5); p.mix(line, 0.55 * (1 - edge(c.d2 - c.d, 0.12, 0.1))); }
}

// ---- places ------------------------------------------------------------------------------------------------------------------------------------
void places(Kit& k, const V2& thick) {
  k.kept.set<Coat>({&k.sink("coat")});
  const List<Str>& neck = k.skel.roles.neck;
  const double y1 = k.j("LeftShin")[1];
  const Vec3 a = v3(k.j(neck.empty() ? "Chest" : neck[0])), d = v3(k.j("Head")).sub(a);
  const double l = either(d.length(), 1);
  if (thick[0] || thick[1]) k.flesh.relief([=](double x, double y, double z) {
    const double v = (x * d.x + (y - a.y) * d.y + (z - a.z) * d.z) / (l * l);
    return smoothstep(y1 - 0.06, y1 + 0.02, y) * lerp(thick[0], thick[1], smoothstep(0, 0.3, v)) * (1 - smoothstep(0.62, 0.8, v));
  }, max(thick[0], thick[1]));
  const Vec3 c = v3(k.j("Body")), e = v3(k.j("Chest"));
  Vec3 p = c.clone().lerp(e, 0.35);
  const Opt<Vec3> top = k.flesh.hit(p, Y, 1, true);
  const Opt<Vec3> low = k.flesh.hit(p, Y.clone().negate(), 1, true);
  if (top && low) p.y = (top->y + low->y) / 2;
  const Opt<Vec3> side = k.flesh.hit(p, X, 1, true);
  k.anchor("girth", {.bone = "Body", .at = p, .ahead = e - c, .r = either(side ? side->x : p.x, 0.1)});
  k.anchor("perch", {.bone = "Body", .at = {0, 0, k.j("LeftToe")[2]}, .r = 0.05});
}

// ---- what is worn over feathers ----------------------------------------------------------------------------------------------------------------
List<List<Seam>> cloth(Kit& k, std::string_view channel, double off, const Fn<double(const Vec3& p, std::string_view part)>& where) {
  const FleshMesh& m = *k.skinMesh;
  const int nv = static_cast<int>(m.pos.size() / 3);
  Sink& s = k.sink(channel);
  const auto P = [&](int i) { return Vec3().fromArray(m.pos, i * 3); };
  const auto N = [&](int i) { return Vec3().fromArray(m.nor, i * 3); };
  Doubles f(nv);
  for (int i = 0; i < nv; i++) f[i] = fround(either(where(P(i), k.flesh.forms[m.form[i]]->part), 1e-7));
  const int base = s.count();
  List<Seam> out;  // (of each vertex from `base` on)
  std::unordered_map<int64_t, int> made;
  const auto at = [&](int a, int b) {
    const auto [is, first] = made.try_emplace(int64_t(min(a, b)) * nv + max(a, b));
    if (!first) return is->second;
    const double t = a == b ? 0 : f[a] / (f[a] - f[b]);
    Vec3 p = P(a).lerp(P(b), t);
    const Vec3 n = N(a).lerp(N(b), t).normalize();
    Skin skin{};
    for (int e = 0; e < 4; e++) {
      float &x = skin[m.si[a * 4 + e]], &y = skin[m.si[b * 4 + e]];
      x = float(x + (1 - t) * m.sw[a * 4 + e]);
      y = float(y + t * m.sw[b * 4 + e]);
    }
    p.addScaledVector(n, off + max(0, -k.flesh.at(p)));
    const int i = s.vertex(p, n, (abs(n.x) > 0.55 ? p.y : p.x) * 5, p.z * 5, skin);
    is->second = i;
    out.push_back({p, skin});
    return i;
  };
  // the edge goes from each of its vertices to the next, in the order they were found
  List<std::pair<int, int>> next;
  std::unordered_map<int, int> nth;
  for (size_t t = 0; t < m.idx.size(); t += 3) {
    List<int> poly, cut;
    for (int e = 0; e < 3; e++) {
      const int a = m.idx[t + e], b = m.idx[t + (e + 1) % 3];
      if (f[a] > 0) poly.push_back(at(a, a));
      if ((f[a] > 0) != (f[b] > 0)) { const int c = f[a] > 0 ? at(a, b) : at(b, a); poly.push_back(c); cut.push_back(f[a] > 0 ? c : -c - 1); }
    }
    for (size_t e = 1; e + 1 < poly.size(); e++) s.idx.insert(s.idx.end(), {poly[0], poly[e], poly[e + 1]});
    if (cut.size() == 2) {
      const int from = cut[0] >= 0 ? cut[0] : cut[1], to = -(cut[0] < 0 ? cut[0] : cut[1]) - 1;
      const auto [is, first] = nth.try_emplace(from, static_cast<int>(next.size()));
      if (first) next.push_back({from, to}); else next[is->second].second = to;
    }
  }
  List<List<Seam>> lines;
  for (const auto& start : next) {
    List<Seam> line;
    int i = start.first;
    for (auto is = nth.find(i); is != nth.end(); is = nth.find(i)) line.push_back(out[i - base]), i = next[is->second].second, nth.erase(is);
    if (line.size() > 8) lines.push_back(std::move(line));
  }
  return lines;
}

void press(Kit& k, const Fn<double(const Vec3& p, std::string_view part)>& where, const List<Str>& kinds) {
  const Coat* coat = k.kept.find<Coat>();
  if (!coat) return;
  Sink &s = *coat->sink, as;
  for (const Kit::Tag& t : k.tags) {
    if (t.sink != "coat" || !(t.on == "lock" || (startsWith(t.on, "~") && includes(kinds, t.on.substr(1, t.on.find('~', 1) - 1))))) continue;
    for (int i = t.from; i < t.to; i++) {
      Vec3 p = Vec3().fromArray(s.pos, i * 3);
      const double d = k.flesh.at(p);
      const Weighed at = k.flesh.weigh(p.x, p.y, p.z);
      if (where(p, at.form ? std::string_view(at.form->part) : std::string_view()) <= 0) continue;
      const Vec3 n = k.flesh.normal(p);
      p.addScaledVector(n, min(0, -0.009 - d));
      p.toArray(s.pos, i * 3);
      // (from here on it moves as the cloth over it does, not as its own root)
      const int j = as.vertex(p, n, 0, 0, k.skinAt(p));
      for (int e = 0; e < 4; e++) s.si[i * 4 + e] = as.si[j * 4 + e], s.sw[i * 4 + e] = as.sw[j * 4 + e];
    }
  }
}

void hem(Kit& k, std::string_view channel, const List<Seam>& line, const Girth& r) {
  const int n = static_cast<int>(line.size()), w = static_cast<int>(max(2, round(double(n) / 40))), step = max(1, n / 48);
  List<Vec3> pts;
  List<int> pick;
  for (int i = 0; i < n; i++) {
    if (i % step != 0 || n - i < step) continue;
    Vec3 m;
    for (int d = -w; d <= w; d++) m.add(line[(i + d + n) % n].p);
    pts.push_back(m.multiplyScalar(1.0 / (2 * w + 1)));
    pick.push_back(i);
  }
  const int many = static_cast<int>(pick.size());
  sweep(k.sink(channel), pts, r, [&](const Vec3&, double f) { return line[pick[static_cast<int>(round(f * many)) % many]].skin; }, {.closed = true, .cols = 8});
}

void ribbon(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, double size, const Skin& skin, double ends) {
  const Vec3 x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x).normalize();
  const auto same = [&](const Vec3&) { return skin; };
  for (const int s : {1, -1}) {
    for (const int side : {1, -1}) sheet(k.sink(channel), 8, 8, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1, w = 0.2 + 0.42 * pow(v, 0.7) - 0.1 * pow(v, 6), deep = sin(PI * min(1, v * 0.96 + 0.04)) * 0.17 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.035 * cos(a * 7) * (1 - v * 0.6) * v * 2;
      out = at.clone().addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, (a * w + 0.12 * v) * size).addScaledVector(n, size * (0.12 + side * deep + fold));
    }, same, n.clone().multiplyScalar(side));
    // (its ends are cut on the slant)
    if (ends) for (const int side : {1, -1}) sheet(k.sink(channel), 8, 4, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1;
      out = at.clone().addScaledVector(x, s * size * (0.1 + 0.42 * v + a * (0.1 + 0.08 * v))).addScaledVector(y, -size * ends * (v * 1.05 + 0.14 * a * s * v)).addScaledVector(n, size * (0.07 + 0.06 * sin(v * 5) + side * 0.012));
    }, same, n.clone().multiplyScalar(side));
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.16), {size * 0.2, size * 0.23, size * 0.17}, skin, {.rows = 7, .cols = 10, .warp = [](Vec3& p) { p.x *= 1 - 0.18 * cos(p.y * 6); }});
}

}  // namespace fx::animals::birds
