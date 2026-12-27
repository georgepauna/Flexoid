#include "caprines.h"

#include "clips/fight.h"

#include "../core/builder.h"
#include "../core/prims.h"
#include "wear.h"

namespace fx::animals::caprines {

using namespace quadruped_clips;

namespace {

/** The end of the lips of a head as it stands: what the clips bring to the ground. */
struct Lips { YZ at; };
/** The head by its own line, for what is worn on it. */
struct HeadLine { HeadFrame h; double hs = 1; List<V3> ear; Along reach; };
/** The left horn as it was drawn, row by row: its middle, its way, its front and side, and how thick it is that way. */
struct HornRow { Vec3 p, t, f, x; V2 r; };
struct LeftHorn { List<HornRow> rows; };

/** Which way a line of the head's frame goes. */
Vec3 along(const HeadFrame& h, double x, double y, double z) { return v3(h(x, y, z)).sub(v3(h(0, 0, 0))).normalize(); }
/** The first `n` whole numbers in an order by chance: by what `key` says of each. */
template <class F> List<int> strewn(int n, F key) {
  Doubles by(n);
  List<int> order(n);
  for (int i = 0; i < n; i++) order[i] = i, by[i] = key(i);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return by[a] < by[b]; });
  return order;
}
void put3(Floats& to, int at, double x, double y, double z) { to[at] = static_cast<float>(x), to[at + 1] = static_cast<float>(y), to[at + 2] = static_cast<float>(z); }

}  // namespace

HeadFrame headFrame(const V3& j, double size, double slope) { return {j, size, sin(slope * DEG), cos(slope * DEG)}; }
OnHead onHead(const V3& j, double size, double slope) { return {j, size, sin(slope * DEG), cos(slope * DEG)}; }
Level level(double slope) { return {sin(slope * DEG), cos(slope * DEG)}; }

Skel caprine(const QuadJoints& J, const Build& o) {
  QuadJoints q = shaped(J, {.legs = o.legs, .trunk = o.trunk, .neck = o.neck, .tail = o.tail, .head = o.head, .wide = o.wide});
  const HeadFrame h = headFrame({0, q.head[0], q.head[1]}, o.head, o.slope);
  const V3 jaw = h(o.jaw), end = h(0, -0.014, 0.242);
  q.jaw = {jaw[1], jaw[2]};
  q.eye = h(o.eye);
  q.ear = mapped(o.ear, [&](const V3& p) { return h(p); });
  Skel s = quadruped(q);
  s.kept.set(Lips{{end[1], end[2]}});
  s.kept.set(HeadLine{h, o.head, o.ear, {}});
  return s;
}

void legs(Kit& k, const LegsOptions& o) {
  Flesh& f = k.flesh;
  const double w = o.w, t = o.thin, wl = o.wool;
  const auto J = [&](const char* n) { return k.j(Str("Left") + n); };
  // (built coarse, a leg this thin falls between the cells: there it is a little thicker, and the cells across it finer)
  const double cell = f.cell / k.detail;
  const bool coarse = k.detail < 0.8;
  const auto R = [&](double x, double z) -> Radius { return coarse ? Radius(max(x, cell * 0.46), max(z, cell * 0.72)) : Radius(x, z); };
  if (coarse) for (const double x : {k.j("LeftPaw")[0], k.j("LeftToe")[0]}) for (const int s : {1, -1}) f.finer('x', x * s - 0.02, x * s + 0.02, 1.6);
  f.both([&] {
    const V3 sh = J("UpperArm"), el = J("Forearm"), wr = J("Hand"), ba = J("Paw"), hp = J("Thigh"), kn = J("Shin"), ho = J("Foot"), bt = J("Toe");
    const auto mid = [](const V3& a, const V3& b, double v, double z = 0) -> V3 { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + z}; };
    const auto foot = [&](const V3& b, const char* bone) {
      f.ball({.part = "hoofskin", .bone = bone, .at = {b[0], 0.032, b[2] + 0.012}, .r = {R(0.019 * t, 0).x, coarse ? 0.029 : 0.021, R(0, 0.022).y}, .k = 0.01});
    };
    f.limb("fore", 0.045, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.7, sh[1] + 0.13, sh[2] - 0.075}, {0.034 * w + wl * 0.4, 0.07 + wl * 0.4}},
        {{sh[0] * 0.98, sh[1] + 0.01, sh[2] - 0.02}, {0.045 * w + wl * 0.6, 0.066 * (0.6 + 0.4 * w) + wl * 0.6}},
        {{el[0], el[1] + 0.004, el[2] + 0.008}, {0.034 * (0.5 + 0.5 * w) + wl * 0.55, 0.05 + wl * 0.55}},
        {mid(el, wr, 0.45, 0.004), R(0.0225 * t, 0.029 * t)},
        {mid(el, wr, 0.84), R(0.0185 * t, 0.021 * t)},
        {{wr[0], wr[1] + 0.004, wr[2] + 0.003}, R(0.0225 * t, 0.0255 * t)},
        {mid(wr, ba, 0.26), R(0.0155 * t, 0.0175 * t)},
        {mid(wr, ba, 0.6), R(0.0145 * t, 0.0165 * t)},
        {{ba[0], ba[1] + 0.034, ba[2] - 0.002}, R(0.0185 * t, 0.021 * t)},
        {{ba[0], ba[1] + 0.006, ba[2] + 0.01}, R(0.0175 * t, 0.018 * t)},
      }, .k = 0.018, .straight = true});
      foot(ba, "LeftPaw");
    });
    f.limb("hind", 0.05, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.72, hp[1] + 0.025, hp[2] + 0.005}, {0.052 * w + wl * 0.4, 0.088 + wl * 0.4}},
        {mid(hp, kn, 0.5, -0.016), {0.052 * w + wl * 0.6, 0.079 * (0.6 + 0.4 * w) + wl * 0.6}},
        {{kn[0], kn[1], kn[2] - 0.018}, {0.036 * (0.5 + 0.5 * w) + wl * 0.6, 0.05 + wl * 0.6}},
        {mid(kn, ho, 0.5, -0.004), R(0.022 * t + wl * 0.3, 0.031 * t + wl * 0.3)},
        {mid(kn, ho, 0.86, 0.002), R(0.0155 * t, 0.021 * t)},
        {{ho[0], ho[1] - 0.006, ho[2] + 0.005}, R(0.0185 * t, 0.025 * t)},
        {mid(ho, bt, 0.28, 0.004), R(0.0155 * t, 0.0185 * t)},
        {mid(ho, bt, 0.62), R(0.0145 * t, 0.0165 * t)},
        {{bt[0], bt[1] + 0.034, bt[2] - 0.004}, R(0.0185 * t, 0.021 * t)},
        {{bt[0], bt[1] + 0.006, bt[2] + 0.009}, R(0.0175 * t, 0.018 * t)},
      }, .k = 0.018, .straight = true});
      // the point of the hock, with its tendon
      f.ball({.part = "hindleg", .bone = "LeftFoot", .at = {ho[0], ho[1] + 0.014, ho[2] - 0.0135}, .r = {0.012 * t, 0.026, 0.0125 * t}, .k = 0.022, .turn = {22, 0, 0}});
      foot(bt, "LeftToe");
    });
  });
  f.finer('y', 0, 0.075, 1.5);
}

void hooves(Kit& k, double thin) {
  for (const bool fore : {true, false}) {
    const V3 at = k.j(fore ? "LeftPaw" : "LeftToe");
    const double x = at[0], z = at[2];
    k.hoof(fore ? "Paw" : "Toe", {x, 0, z + 0.014}, {0.0285 * thin, 0.036}, 0.044, true);
    k.sides([&](int s, const Str& side) {
      for (const int c : {-1, 1}) k.bead("hoof", {(x + c * 0.011 * thin) * s, 0.058, z - 0.021}, {0.0062, 0.009, 0.0068}, k.on(side + (fore ? "Hand" : "Foot")), {.rows = 5, .cols = 6});
    });
  }
}

Along skull(Kit& k, const HeadFrame& h, double hs, const SkullOptions& o) {
  Flesh& f = k.flesh;
  const double w = o.wide * hs, jw = o.jaw * hs, rn = o.roman;
  const Along z{o.long_};
  const V3 S{o.slope, 0, 0};
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.026, 0.042), .r = {0.052 * w, 0.055 * hs, 0.066 * hs}, .k = 0.03 * hs, .turn = S});
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.046 + 0.006 * o.dome, 0.072), .r = {0.04 * w, 0.034 * hs * o.dome, 0.046 * hs}, .k = 0.024 * hs, .turn = S});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {h(0, 0.026, 0.085), {0.043 * w, (0.038 + 0.004 * rn) * hs, 0.048 * jw}},
    {h(0, 0.019, z(0.135)), {0.0355 * w, (0.035 + 0.013 * rn) * hs, 0.041 * jw}},
    {h(0, 0.01, z(0.18)), {0.031 * w, (0.033 + 0.01 * rn) * hs, 0.036 * jw}},
    {h(0, 0.001, z(0.219)), {0.0325 * w, (0.0315 + 0.003 * rn) * hs, 0.033 * jw}},
  }, .k = 0.026 * hs, .e = 2.4, .cap = 0.85});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.0265 * o.wide, -0.006, 0.068), .r = {0.023 * w, 0.044 * jw, 0.048 * hs}, .k = 0.022 * hs, .turn = S});
    // the eye sits in a ring of bone that stands out of the side of the head
    f.ball({.part = "head", .bone = "Head", .at = h(0.041 * o.wide, 0.053, 0.086), .r = {0.017 * hs, 0.017 * hs, 0.025 * hs}, .k = 0.016 * hs, .turn = S});
    // the nostrils: slanting slits with a wing over them
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.0175 * o.wide, 0.0135, z(0.234)), .r = {0.0125 * w, 0.0125 * hs, 0.016 * hs}, .k = 0.01 * hs, .turn = S});
    f.dig({.cut = "nostril", .at = h(0.018 * o.wide, 0.0125, z(0.248)), .r = {0.0038 * hs, 0.0092 * hs, 0.0105 * hs}, .k = 0.004 * hs, .turn = {o.slope + 24, 0, 36}});
    // the cheekbone, down from the eye
    f.crease({h(0.05, 0.03, 0.075), h(0.044, 0.022, z(0.115)), h(0.034, 0.012, z(0.15))}, 0.008 * hs, -0.0035 * hs);
    f.crease({h(0.048, 0.01, 0.105), h(0.04, 0.003, z(0.135)), h(0.03, -0.004, z(0.16))}, 0.008 * hs, 0.0035 * hs);
  });
  // the chin
  f.ball({.part = "muzzle", .bone = "Jaw", .at = h(0, -0.0225, z(0.212)), .r = {0.0195 * w, 0.0145 * jw, 0.027 * hs}, .k = 0.012 * hs, .turn = S});
  // (cut a little wider than the jaw shuts it: the lips meet and do not go through each other)
  f.mouth({.corner = h(0, -0.009, z(0.158)), .tip = h(0, -0.0105, z(0.245)), .open = o.open + 2.5, .gap = 0.006 * hs, .sag = -0.003 * hs});
  const V3 a = h(0, -0.055, z(0.27)), b = h(0, 0.1, 0);
  if (HeadLine* line = k.skel.kept.find<HeadLine>()) line->reach = z;
  f.finer('y', a[1], b[1], 1.7);
  return z;
}

// ---- strewn things: curls of wool, ringlets ------------------------------------------------------------------------------------------------------
Wool::Wool(const Flesh& f, const List<V3>& seeds, const SizeAt& size, Over over) : over(std::move(over)) {
  struct Put { Vec3 p; double gap; };
  List<Put> all;
  const auto near = [&](const Vec3& p, double gap) { return std::any_of(all.begin(), all.end(), [&](const Put& q) { return q.p.distanceToSquared(p) < gap * gap; }); };
  Vec3 n;
  for (const int i : strewn(static_cast<int>(seeds.size()), [](int i) { return hash(i * 1.7 + 3); })) {
    Vec3 p(seeds[i]);
    const auto s = size(p);
    if (!s || near(p, s->gap * 0.8)) continue;
    for (int t = 0; t < 4; t++) {
      const double d = f.at(p.x, p.y, p.z);
      f.normal(p.x, p.y, p.z, n);
      p.addScaledVector(n, -clamp(d, -0.05, 0.05));
    }
    const auto e = size(p);
    if (!e || near(p, e->gap * 0.8)) continue;
    all.push_back({p, e->gap});
    const double id = hash(i * 3.1 + 7);
    Vec3 a = Vec3(0, 1, 0).addScaledVector(n, -n.y);
    if (a.lengthSq() < 0.02) a.set(0, 0, 1).addScaledVector(n, -n.z);
    a.normalize();
    clumps.push_back({.c = p, .n = n, .a = a, .b = Vec3().crossVectors(n, a), .r = e->gap * (0.86 + 0.2 * id), .h = e->high * (0.8 + 0.4 * hash(i * 5.3)), .id = id});
    most = max(most, e->high * 1.2);
  }
  index();
}
void Wool::index() {
  // (what lies on the wool is further from the curls, and asks for more of them at once)
  const auto reach = [&](const Clump& q) { return pressed ? max(q.r * 1.3, 0.1) : max(q.r, q.h * 2); };
  V3 hi{-9, -9, -9};
  lo = {9, 9, 9};
  for (const Clump& q : clumps) for (int i = 0; i < 3; i++) lo[i] = min(lo[i], q.c[i] - reach(q)), hi[i] = max(hi[i], q.c[i] + reach(q));
  for (int i = 0; i < 3; i++) n[i] = max(1, toInt(ceil((hi[i] - lo[i]) / cell)));
  grid.assign(static_cast<size_t>(n[0]) * n[1] * n[2], {});
  for (const Clump& q : clumps) {
    const double R = reach(q);
    std::array<int, 3> a, b;
    for (int i = 0; i < 3; i++) a[i] = max(0, toInt(floor((q.c[i] - R - lo[i]) / cell))), b[i] = min(n[i] - 1, toInt(floor((q.c[i] + R - lo[i]) / cell)));
    for (int i = a[0]; i <= b[0]; i++) for (int j = a[1]; j <= b[1]; j++) for (int k = a[2]; k <= b[2]; k++) grid[i + n[0] * (j + n[1] * k)].push_back(&q);
  }
}
const List<const Clump*>* Wool::at(double x, double y, double z) const {
  const double i = floor((x - lo[0]) / cell), j = floor((y - lo[1]) / cell), k = floor((z - lo[2]) / cell);
  if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) return nullptr;
  return &grid[static_cast<int>(i) + n[0] * (static_cast<int>(j) + n[1] * static_cast<int>(k))];
}
namespace {
/** Where a place is over a clump: how far up from its foot, and how far out along the skin, squared and in its own radii. */
struct Over { double dx, dy, dz, up, r2; };
Over overOf(const Clump& q, double x, double y, double z) {
  const double dx = x - q.c.x, dy = y - q.c.y, dz = z - q.c.z, up = dx * q.n.x + dy * q.n.y + dz * q.n.z;
  return {dx, dy, dz, up, (dx * dx + dy * dy + dz * dz - up * up) / (q.r * q.r)};
}
}  // namespace
double Wool::height(double x, double y, double z) const {
  const auto* list = at(x, y, z);
  if (pressed) {
    // (smooth from one curl to the next, and out where the wool ends)
    double sum = 0, all = 0, near = 9;
    if (list) for (const Clump* q : *list) {
      const auto o = overOf(*q, x, y, z);
      const double w = exp(-2 * o.r2) * (1 - smoothstep(0.05, 0.1, abs(o.up)));
      if (o.r2 > 2.5 || w < 1e-4) continue;
      sum += w, all += w * q->h, near = min(near, o.r2);
    }
    return sum ? ((all / sum) * 1.1 + 0.007) * (1 - smoothstep(0.95, 1.5, near)) + over(x, y, z, pressed) : over(x, y, z, pressed);
  }
  double v = 0;
  if (list) for (const Clump* q : *list) {
    const auto o = overOf(*q, x, y, z);
    if (o.r2 >= 1 || abs(o.up) > 0.05) continue;
    const double h = q->h * sqrt(1 - o.r2);
    if (h > v) v = h;
  }
  return v + over(x, y, z, pressed);
}
Wool::On Wool::on(double x, double y, double z) const {
  const auto* list = at(x, y, z);
  if (!list) return {};
  double best = -1, next = -1;
  On top;
  for (const Clump* q : *list) {
    const auto o = overOf(*q, x, y, z);
    if (o.r2 >= 1 || abs(o.up) > 0.06) continue;
    const double h = q->h * sqrt(1 - o.r2);
    if (h > best) {
      next = best, best = h;
      top = {q, sqrt(o.r2), atan2(o.dx * q->b.x + o.dy * q->b.y + o.dz * q->b.z, o.dx * q->a.x + o.dy * q->a.y + o.dz * q->a.z), 0};
    } else if (h > next) next = h;
  }
  if (top) top.gap = next < 0 ? 1 : (best - next) / top.q->h;
  return top;
}

void overcoat(Kit& k, double high) {
  const double belly = k.j("LeftForearm")[1] - 0.03, ny = k.j("Neck3")[1], nz = k.j("Neck3")[2], hy = k.j("Head")[1], end = k.j(k.skel.roles.tail[0])[2];
  k.flesh.relief([=](double, double y, double z) {
    return high * smoothstep(belly - 0.04, belly + 0.02, y) * smoothstep(end + 0.02, end + 0.07, z) * (z < nz - 0.02 ? 1 : 1 - smoothstep(ny - 0.02, lerp(ny, hy, 0.6), y));
  }, high);
}
List<V3> ovals(const List<Oval>& keys, double step, bool ends) {
  List<V3> out;
  for (size_t i = 0; i + 1 < keys.size(); i++) {
    const Oval &a = keys[i], &b = keys[i + 1];
    const double dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], l = hyp(dy, dz);
    const int m = static_cast<int>(max(1.0, round(l / step)));
    // (up: across the line, in the side view)
    const double uy = abs(dz) / either(l, 1), uz = (dz > 0 ? -dy : dy) / either(l, 1);
    for (int j = 0; j < m; j++) {
      const double f = (j + 0.5) / m;
      V3 p, r;
      for (int c = 0; c < 3; c++) p[c] = lerp(a.p[c], b.p[c], f), r[c] = lerp(a.r[c], b.r[c], f);
      const int n = static_cast<int>(max(6.0, round((TAU * (r[0] + r[1] + r[2])) / 3 / step)));
      for (int e = 0; e < n; e++) {
        const double q = ((e + 0.5 * (out.size() % 2)) / n) * TAU, u = sin(q) * (sin(q) > 0 ? r[1] : r[2]);
        out.push_back({p[0] + cos(q) * r[0], p[1] + u * uy, p[2] + u * uz});
      }
    }
  }
  if (ends) for (const int s : {-1, 1}) {
    const Oval& k = s < 0 ? keys.front() : keys.back();
    for (const V3& p : globe(k.p, {k.r[0], (k.r[1] + k.r[2]) / 2, min(k.r[0], k.r[1], k.r[2])}, step)) if ((p[2] - k.p[2]) * s > 0) out.push_back(p);
  }
  return out;
}
List<V3> globe(const V3& c, const V3& r, double step) {
  const int n = static_cast<int>(max(8.0, round((12.57 * pow(pow(r[0] * r[1] * r[2], 1.0 / 3), 2)) / (step * step))));
  return filled(n, [&](int i) -> V3 {
    const double y = 1 - (2 * (i + 0.5)) / n, q = i * 2.39996, s = sqrt(1 - y * y);
    return {c[0] + cos(q) * s * r[0], c[1] + y * r[1], c[2] + sin(q) * s * r[2]};
  });
}

void ringlet(Kit& k, const Vec3& root, const Vec3& dir, const RingletOptions& o) {
  const int n = k.n(max(7.0, round(o.turns * 6.5)));
  const Vec3 d = dir.clone().normalize();
  Vec3 x = Vec3(0, 1, 0).cross(d);
  if (x.lengthSq() < 1e-3) x.set(1, 0, 0);
  x.normalize();
  const Vec3 y = Vec3().crossVectors(d, x);
  const List<Vec3> pts = filled(n + 1, [&](int i) -> Vec3 {
    const double v = double(i) / n, q = v * o.turns * TAU + o.phase, w = o.wind * min(1.0, v * 3) * (1 - 0.55 * v);
    return root.clone().addScaledVector(d, o.len * v * (1 - 0.25 * o.droop)).add(Vec3(0, -o.droop * o.len * v * v, 0)).addScaledVector(x, cos(q) * w - cos(o.phase) * o.wind * 0.3).addScaledVector(y, sin(q) * w);
  });
  k.coat(o.on, [&](Sink& s) {
    sweep(s, pts, [&](double v) { return o.r * (v < 0.15 ? 0.75 + 1.7 * v : 1 - 0.72 * pow((v - 0.15) / 0.85, 1.6)); }, k.skinAt(root), {.cols = 5, .caps = true});
  }, root, o.tip);
}
void strew(Kit& k, double gap, const Fn<double(const ShagAt& p)>& where, const Fn<void(const Vec3& p, const Vec3& n, double id)>& put) {
  const FleshMesh& m = *k.skinMesh;
  const double g = gap / sqrt(clamp(k.detail, 0.3, 1.5));
  List<Vec3> got;
  for (const int i : strewn(static_cast<int>(m.pos.size() / 3), [](int i) { return hash(i); })) {
    if (m.dug[i]) continue;
    const Vec3 p = Vec3().fromArray(m.pos, i * 3), n = Vec3().fromArray(m.nor, i * 3);
    const Place at = k.flesh.place(m.form[i], p.x, p.y, p.z);
    const double w = where({p.x, p.y, p.z, at.part, at.s, at.round, n});
    if (w <= 0 || hash(i * 3.7 + 1) > w || std::any_of(got.begin(), got.end(), [&](const Vec3& q) { return q.distanceToSquared(p) < g * g; })) continue;
    got.push_back(p);
    put(p, n, hash(i * 1.9 + 5));
  }
}

// ---- horns -----------------------------------------------------------------------------------------------------------------------------------------
void horns(Kit& k, const HornOptions& o, std::string_view name) {
  const int cols = k.n(o.cols), rings = o.rings, steps = o.steps ? o.steps : max(16, rings * 4);
  const double deep = o.deep;
  const Skin skin = k.on("Head");
  k.sides([&](int s) {
    const Curve c = curve(mapped(o.line, [&](const V3& p) { return Vec3(p[0] * s, p[1], p[2]); }));
    Floats P((steps + 3) * cols * 3), H(P.size());
    Vec3 f(o.front), t, x, v, q;
    f.x *= s;
    int row = 0;
    List<HornRow> seen;
    const auto emit = [&](double u, double size) {
      q.copy(c(u));
      t.copy(c(min(1.0, u + 0.02))).sub(c(max(0.0, u - 0.02))).normalize();
      f.addScaledVector(t, -f.dot(t)).normalize();
      x.crossVectors(t, f).multiplyScalar(s);
      // (a ring rises slowly and breaks off, each standing over the next)
      const double g = rings ? mod(u * rings, 1) : 1, ring = rings ? 1 - deep * (1 - 0.6 * u) * (1 - pow(sin(PI * pow(g, 0.7)), 0.5)) : 1;
      const double w = lerp(1, o.tip, pow(u, o.hold)) * ring * size, turn = o.screw * u * TAU;
      for (int j = 0; j < cols; j++) {
        const double a = (double(j) / cols) * TAU, ca = cos(a - turn), key = 1 + o.keel * (pow(max(0.0, ca), 4) - 0.35 * pow(max(0.0, -ca), 2));
        v.copy(f).multiplyScalar(cos(a) * o.r[1] * key).addScaledVector(x, sin(a) * o.r[0] * key).multiplyScalar(max(1e-4, w));
        const int n = (row * cols + j) * 3;
        put3(P, n, q.x + v.x, q.y + v.y, q.z + v.z);
        put3(H, n, v.x + t.x * (size < 0.5 ? (u > 0.5 ? 1 : -1) * 0.01 : 0), v.y + t.y * 0.001, v.z + t.z * 0.001);
      }
      if (size == 1) seen.push_back({q, t, f, x, {o.r[0] * (w / ring), o.r[1] * (w / ring)}});
      row++;
    };
    for (int i = 0; i <= steps; i++) emit(double(i) / steps, 1);
    emit(1, 0.45);
    emit(1, 0.001);
    addGrid(k.sink(name), row, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
    if (s < 0) return;
    k.kept.set(LeftHorn{std::move(seen)});
    const Vec3 e = c(1), d = e.clone().sub(c(0.95)).normalize(), r0 = c(0.16), d0 = c(0.24).sub(c(0.1)).normalize();
    const auto ahead = [](const Vec3& way) { return abs(way.z) > 0.9 ? V3{0, 1, 0} : V3{0, 0, 1}; };
    k.anchor("hornTip", {.bone = "Head", .at = e, .up = d, .ahead = ahead(d), .r = max(o.r[0], o.r[1]) * 0.4});
    k.anchor("hornRoot", {.bone = "Head", .at = r0, .up = d0, .ahead = ahead(d0), .r = max(o.r[0], o.r[1])});
  });
}
List<V3> curl(const V3& root, const CurlOptions& o) {
  const int n = 22;
  const double L = o.lean * DEG;
  return filled(n + 1, [&](int i) -> V3 {
    const double v = double(i) / n, q = v * o.turns * TAU, R = o.big * lerp(1, o.end, pow(v, 0.8)), cy = cos(q) * R * o.tall, cz = -sin(q) * R;
    return {root[0] + o.out * pow(v, 0.85), root[1] - o.big * o.tall * cos(L) + cy * cos(L) - cz * sin(L), root[2] + o.big * sin(L) * o.tall + cz * cos(L) - cy * sin(L)};
  });
}
List<V3> sweepBack(const V3& root, const SweepBackOptions& o) {
  const int n = 14;
  List<V3> pts{root};
  double y = root[1], z = root[2];
  for (int i = 1; i <= n; i++) {
    const double v = double(i) / n, a = (o.up + o.bend * pow(v, 0.9)) * DEG;
    y += (sin(a) * o.len) / n;
    z += (cos(a) * o.len) / n;
    pts.push_back({root[0] + o.out * pow(v, 1.3) - o.hook * pow(v, 5), y, z});
  }
  return pts;
}
List<V3> corkscrew(const V3& root, const V3& dir, const CorkscrewOptions& o) {
  const Vec3 d = Vec3(dir).normalize(), x = Vec3(0, 0, 1).cross(d).normalize(), y = Vec3().crossVectors(d, x);
  const int n = static_cast<int>(round(o.turns * 10)) + 4;
  return filled(n + 1, [&](int i) -> V3 {
    const double v = double(i) / n, q = v * o.turns * TAU, w = o.wind * sin(min(1.0, v * 2.5) * PI * 0.5) * (1 - 0.75 * v);
    return {root[0] + d.x * o.len * v + (x.x * cos(q) + y.x * sin(q)) * w, root[1] + d.y * o.len * v + (x.y * cos(q) + y.y * sin(q)) * w, root[2] + d.z * o.len * v + (x.z * cos(q) + y.z * sin(q)) * w};
  });
}

void dry(Kit& k, double w, double much) {
  if (much <= 0) return;
  Flesh& f = k.flesh;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), hips = k.j("Hips"), body = k.j("Body");
  const double hy = hips[1], hz = hips[2], by = body[1], bz = body[2];
  f.both([&] {
    f.crease({{sh[0] + 0.01, sh[1] + 0.15, sh[2] - 0.13}, {sh[0] + 0.03, sh[1] + 0.05, sh[2] - 0.115}, {el[0] + 0.035, el[1] + 0.03, el[2] - 0.05}}, 0.012, 0.008 * much);
    f.crease({{sh[0] + 0.02, sh[1] + 0.09, sh[2] + 0.02}, {sh[0] + 0.045 * w, sh[1] + 0.02, sh[2] + 0.028}, {sh[0] + 0.03, sh[1] - 0.05, sh[2] + 0.01}}, 0.011, 0.006 * much);
    f.crease({{hp[0], hp[1] + 0.09, hp[2] + 0.06}, {hp[0] + 0.035, hp[1] - 0.01, hp[2] + 0.085}, {kn[0] + 0.035, kn[1] + 0.02, kn[2] + 0.055}}, 0.014, 0.009 * much);
    f.crease({{hp[0] + 0.03, hp[1] - 0.06, hp[2] - 0.05}, {kn[0] + 0.035, kn[1] - 0.02, kn[2] - 0.03}, {kn[0] + 0.02, kn[1] - 0.07, kn[2] - 0.055}}, 0.011, 0.005 * much);
    for (int i = 0; i < 4; i++) f.crease({{0.09 * w, by + 0.035, bz + 0.045 - i * 0.034}, {0.125 * w, by - 0.05, bz + 0.05 - i * 0.036}, {0.095 * w, by - 0.125, bz + 0.06 - i * 0.03}}, 0.008, 0.0045 * much);
    f.ball({.part = "trunk", .at = {0.052 * w, hy + 0.028, hz + 0.05}, .r = {0.02, 0.016, 0.026}, .k = 0.022});
  });
}

void mouthful(Kit& k, const HeadFrame& h, double hs, const Reach& z) {
  k.cord("tongue", {h(0, -0.0225, z(0.152)), h(0, -0.0195, z(0.18)), h(0, -0.021, z(0.216))}, Girth(0.0055 * hs, 0.0145 * hs), k.on("Jaw"), {.up = along(h, 0, 1, 0)});
  k.teeth({h(0.003, -0.02, z(0.227)), h(0.0115, -0.02, z(0.22))}, 2, 0.0058 * hs, v3(h(0, 1, 0.25)).sub(v3(h(0, 0, 0))), "Jaw");
}
void beard(Kit& k, const HeadFrame& h, double hs, const Reach& z, double much) {
  if (much <= 0.05) return;
  const Skin skin = k.on("Jaw");
  for (int i = 0; i < 20; i++) {
    const double a = hash(i * 7.7), b = hash(i * 3.3 + 2), x = (i % 5 - 2) * 0.0068, v = (i / 5) / 3.0;
    k.lock(h(x, -0.03 + 0.004 * v, z(0.228) - 0.042 * v), {x * 5, -1, -0.02 - 0.02 * v + 0.08 * (a - 0.5)},
      {.len = (0.075 + 0.035 * a) * much * hs * (1 - 0.35 * abs(i % 5 - 2) / 2) * (1 - 0.45 * v), .wide = 0.0155 * hs * (0.6 + 0.4 * sqrt(much)), .thick = 0.8, .droop = 0.1, .curl = (b - 0.5) * 0.25, .skin = skin, .on = "beard", .belly = 0.25});
  }
}
bool gob(Spot& p, const Rec<RGB>& c, double x, double y, double z, double slope) {
  if (z < 0.14 || !p.on.empty()) return false;
  if (p.cut == "mouth") p.cut = {};
  const double up = abs(p.ny * cos(slope * DEG) + p.nz * sin(slope * DEG)), gap = 0.0065 + max(0.0, z - 0.158) * 0.095;
  if (up < 0.6 || abs(y + 0.0098) > gap || z < 0.15) return false;
  p.set(c["mouth"]).mix(c["dark"], max(edge(x, 0.017, 0.008), edge(z, 0.214, 0.012)));
  return true;
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
const Named<Gait>& GOING() {
  static const Named<Gait> all{
    {"trot", {.stride = 2, .lift = {0.2, 0.17}, .ahead = {0.08, 0}, .flex = {58, 22}, .carry = -0.045}},
    {"canter", {.time = 0.64, .stride = 2.6, .lift = {0.23, 0.2}, .ahead = {0.13, 0.03}, .flex = {62, 28}, .carry = -0.07, .bob = {0.06, 1, 0.95}, .pitch = {6, 0.05}}},
    {"gallop", {.time = 0.48, .stride = 3.8, .lift = {0.32, 0.28}, .ahead = {0.13, 0.08}, .flex = {62, 36}, .carry = -0.085, .arch = {20, 0.93}}},
  };
  return all;
}

namespace {

bool chose(const ClipContext& a, std::string_view option, std::string_view value) { const Str* v = a.options.find(option); return v && *v == value; }
double neckOf(const ClipContext& a) { return orElse(a.manner.neck, 0.0); }
/** How freely the tail goes up: a woolly one is as good as part of the rump. */
double tailOf(const ClipContext& a) { const double* wool = a.body.find("wool"); return !wool || chose(a, "coat", "hair") ? 1 : 1 - 0.75 * min(1.0, *wool); }
const Vec3& jointOf(const APose& p, std::string_view name) { return p.skel.at[p.skel.index[name]]; }

/** The foreleg folded in the knee (the wrist), the shank lying back under it. */
const std::array<double, 4> KNEEL{24, 2, -92, 10}, TUCKED{-38, 122, -166, -14};

/** A foot's step: from when, until when (seconds), and to where, in leg lengths ahead of where it stands at rest. */
struct Step { double from, to, ahead; };
/** A foot that takes steps. */
void step(APose& p, const Str& id, double t, const List<Step>& s, double high = 0.16) {
  double at = 0, up = 0, v = 0;
  for (const auto& [a, b, to] : s) {
    if (t < a) break;
    v = clamp((t - a) / (b - a), 0, 1);
    const double e = v * v * (3 - 2 * v);
    if (v < 1) up = high * sin(PI * pow(v, 0.8));
    at = lerp(at, to, e);
  }
  p.shift(id, {.up = up, .ahead = at, .flex = up > 0 ? (id[0] == 'F' ? 60 : 16) * (up / high) : 0});
  if (up > 0) p.leg(id, {.flat = 1 - 0.8 * sin(PI * v), .curl = 40 * sin(PI * v)});
}

}  // namespace

void rear(APose& p, const ClipContext& a, double deg) {
  const Vec3 &r = p.skel.at[0], &h = jointOf(p, "LeftThigh");
  const double y = h.y - r.y, z = h.z - r.z, c = cos(deg * DEG), s = sin(deg * DEG);
  p.up += deg;
  p.y += (y - y * c - z * s) / a.L;
  p.z += (z - z * c + y * s) / a.L;
}
void lips(APose& p, const ClipContext& a, double k, double over, double pitch) {
  const Skel& s = p.skel;
  const Vec3 &root = s.at[0], &hip = jointOf(p, "LeftThigh"), &head = jointOf(p, "Head");
  const List<Str>& neck = s.roles.neck;
  const Lips* lipsAt = s.kept.find<Lips>();
  const YZ end = lipsAt ? lipsAt->at : YZ{head.y, head.z + 0.2};
  const auto turned = [&](const Str& n) { const Quat* q = p.turns.get(n); return q ? (-2 * atan2(q->x, q->w)) / DEG : 0; };
  Doubles w{1.35, 1, 0.8};
  w.resize(neck.size(), NaN);
  double sum = 0, held = 0;
  for (const double x : w) sum += x;
  List<Vec3> chain{jointOf(p, "Chest")};
  Doubles base{turned("Chest")};
  for (const Str& n : neck) base.push_back(turned(n)), chain.push_back(jointOf(p, n));
  chain.push_back(head);
  for (const double x : base) held += x;
  /** How high the lips are with the neck bent by `b` and the forehand let down by `d` degrees. */
  const auto high = [&](double b, double d) {
    const double dy = hip.y - root.y, dz = hip.z - root.z, c = cos(-d * DEG), n = sin(-d * DEG);
    double y = root.y + p.y * a.L + (d ? dy - dy * c - dz * n : 0), ang = p.up - d;
    const auto go = [&](const Vec3& from, double toY, double toZ) { y += (toY - from.y) * cos(ang * DEG) + (toZ - from.z) * sin(ang * DEG); };
    go(root, chain[0].y, chain[0].z);
    ang += base[0];
    for (size_t i = 1; i < chain.size(); i++) {
      go(chain[i - 1], chain[i].y, chain[i].z);
      if (i < chain.size() - 1) ang += base[i] - (b * w[i - 1]) / sum;
    }
    ang = pitch;
    go(chain.back(), end[0], end[1]);
    return y;
  };
  const double goal = over * a.L;
  double bend = 0, d = 0;
  for (; d <= 26; d += 1) {
    double best = INF;
    for (double b = 0; b <= 125; b += 2.5) {
      const double y = high(b, d);
      if (y < best) best = y, bend = b;
      if (y <= goal) break;
    }
    if (best <= goal) break;
  }
  if (d) rear(p, a, -d * k);
  for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], (bend * k * w[i]) / sum);
  const double now = p.up + held - bend * k;
  p.head({.up = k * (pitch - now)});
  p.shift("FL", {.out = 0.006 * d * k, .ahead = 0.14 * k + 0.006 * d * k}).shift("FR", {.out = 0.006 * d * k, .ahead = -0.1 * k + 0.006 * d * k});
}
void kneel(APose& p, const ClipContext& a, double k, double late) {
  const double drop = jointOf(p, "LeftHand").y - 0.03, long_ = jointOf(p, "LeftUpperArm").z - jointOf(p, "LeftThigh").z, deg = asin(clamp(drop / long_, 0, 0.8)) / DEG;
  rear(p, a, -deg * k);
  const auto fold = [&](const char* id, double d) { p.leg(id, {.free = smoothstep(d, 0.55 + d, k), .joints = {KNEEL[0] + deg - 22, KNEEL[1], KNEEL[2], KNEEL[3]}}); };
  fold("FL", 0);
  fold("FR", late);
}
void couch(APose& p, double k, double free) {
  const double d = smoothstep(0, 1, k);
  p.lie = max(p.lie, d);
  p.sink = 0.03 * d;
  p.roll += 3 * d;
  p.leg("HL", {.out = 0.26 * d, .ahead = 0.4 * d, .lay = d, .splay = 32 * d}).leg("HR", {.out = 0.1 * d, .ahead = 0.5 * d, .lay = d, .splay = 16 * d});
  const auto tuck = [&](const char* id, double e) {
    static constexpr double OTHER[]{6, -10, 4, 0};
    LegPose& l = p.legs[id];
    const List<double> was = l.free ? l.joints : List<double>(TUCKED.begin(), TUCKED.end());
    l.joints = filled(4, [&](int i) { return lerp(i < static_cast<int>(was.size()) ? was[i] : 0, TUCKED[i] + e * OTHER[i], d); });
    l.free = max(l.free, d * free);
  };
  tuck("FL", 0);
  tuck("FR", 1);
}
void settle(APose& p, const ClipContext& a, double s) {
  kneel(p, a, smoothstep(0, 0.42, s) * (1 - smoothstep(0.48, 0.92, s)), 0.2);
  if (s > 0.42) for (const char* id : {"FL", "FR"}) p.legs[id].free = 1;
  if (s > 0.42 && p.legs["FL"].joints.empty()) for (const char* id : {"FL", "FR"}) p.legs[id].joints.assign(KNEEL.begin(), KNEEL.end());
  couch(p, smoothstep(0.45, 1, s));
}
void bleat(APose& p, double t, const ClipContext& a, const BleatOptions& o) {
  const double k = hold(t, 0.1, 0.38, 0.3 + o.long_, 0.62 + o.long_), v = hold(t, 0.3, 0.42, 0.24 + o.long_, 0.42 + o.long_), tremble = v * sin(TAU * o.rate * t);
  p.neck({.up = (0.35 * o.up - 0.4 * neckOf(a)) * k + 0.7 * tremble}).head({.up = o.up * k + 1.1 * tremble, .tilt = 4 * k});
  p.jaw(o.wide * v + 0.16 * o.wide * tremble);
  // the belly pushes
  p.spine({.arch = -5 * hold(t, 0.05, 0.28, 0.3, 0.5) + 7 * hold(t, 0.35, 0.5 + 0.6 * o.long_, 0.4 + o.long_, 0.7 + o.long_)});
  p.z += 0.045 * k;
  p.ears({.back = 12 * k + 2 * tremble, .out = 6 * k});
  p.tail({.up = 10 * k * tailOf(a), .wave = 12 * v, .at = t * 3});
  p.blink(0.45 * v);
}

namespace {

/** The jaw goes round sideways as it grinds: `at` in rounds. */
void chew(APose& p, double at, double much = 1) { p.jaw(much * (5 + 5 * cos(TAU * at))).turn("Jaw", 0, 8 * much * sin(TAU * at), 3 * much * sin(TAU * at)); }
/** How far the head is turned down where it grazes: the face stands steep, not upright. */
constexpr double GRAZE = 24;
/** Grass torn off and ground on the way to the next bite. */
void crop(APose& p, double t, double u) {
  const double pull = hold(mod(t, 1), 0.1, 0.2, 0.26, 0.4);
  chew(p, t * 2, 1.1);
  p.neck({.left = 12 * wave(u)}).head({.up = -5 * pull, .left = 5 * wave(u + 0.1) - 4 * pull});
}
/** The head laid back along its flank, as the flock sleeps. */
void doze(APose& p, const ClipContext& a, double k) {
  const double* wool = a.body.find("wool");
  const double w = chose(a, "coat", "hair") ? 0 : min(1.0, wool ? *wool : 0);
  p.neck({.up = -46 * k, .left = (118 - 24 * w) * k}).head({.up = (-4 + 6 * w) * k, .left = (44 - 6 * w) * k, .tilt = (-10 - 14 * w) * k});
  p.spine({.left = 14 * k});
  p.ears({.back = 10 * k, .out = 14 * k});
}

}  // namespace

const OwnClips& CAPRINE() {
  using A = ClipContext;
  constexpr auto clip = clipOf;
  static const OwnClips all = quadruped_clips::fights({"Jab", "Butt"}).take({
    // (they do not sit as a dog does)
    {"SitDown", std::nullopt}, {"Sit", std::nullopt}, {"StandUp", std::nullopt},
    {"LieDown", clip("Lie down, knees first", "rest", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      settle(p, a, keys(t, {{0.1, 0}, {0.95, 0.42}, {1.15, 0.45}, {2.1, 1}}));
      p.neck({.up = -16 * hold(t, 0.1, 0.8, 1.2, 2.1)}).head({.up = 16 * hold(t, 0.3, 0.9, 1.3, 2.1)});
      p.ears({.back = 10 * hold(t, 0.4, 0.8, 1.6, 2)});
      p.blink(hold(t, 1.7, 1.85, 1.95, 2.15));
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, 1);
      p.breathe(u * 2, 1.3);
      p.neck({.up = 3 * wave(u + 0.3), .left = 10 * wave(u)}).head({.left = 9 * wave(u), .tilt = 4 * wave(u + 0.2)});
      p.ears({.turn = 16 * hold(t, 1.4, 1.55, 2.1, 2.4)}, 'R').ears({.back = 14 * hold(t, 3.8, 3.9, 4, 4.2)}, 'L');
      p.blink(blinks(t, 0.7, 2.9, 4.8) + 0.12);
    }, {})},
    {"FallAsleep", clip("Fall asleep", "rest", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      couch(p, 1);
      // the head nods, comes up once more, and is laid down
      doze(p, a, keys(t, {{0, 0}, {0.7, 0.3}, {1.05, 0.12}, {1.5, 0.3}, {2.7, 1}}));
      p.blink(keys(t, {{0, 0.1}, {0.6, 0.8}, {1.02, 0.3}, {1.7, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, 1);
      doze(p, a, 1);
      p.spine({.arch = 2.4 * wave(u)});
      p.blink(1);
      p.ears({.back = 12 * hold(t, 3, 3.05, 3.1, 3.25)}, 'L');
      p.turn("Jaw", 0, 3 * hold(t, 1, 1.2, 1.3, 1.6) * wave(t * 2));
    }, {})},
    {"GetUp", clip("Get up, rump first", "rest", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      settle(p, a, keys(t, {{0, 1}, {0.15, 1}, {0.85, 0.44}, {1.05, 0.42}, {1.7, 0}}));
      // a swing of the head to throw its weight ahead
      p.neck({.up = keys(t, {{0, 0}, {0.3, 10}, {0.75, -20}, {1.3, 6}, {2, 0}})}).head({.up = keys(t, {{0, 0}, {0.75, 16}, {1.4, 0}})});
      p.ears({.back = 12 * hold(t, 0.3, 0.6, 1, 1.4)});
    }, {.into = "Idle"})},

    {"EatStart", clip("Head down to eat", "eat", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lips(p, a, keys(t, {{0, 0}, {0.75, 1.02}, {0.9, 1}}), 0.09, -GRAZE);
    }, {.into = "Eat"})},
    {"Eat", clip("Graze", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lips(p, a, 1, 0.09 + 0.09 * hold(t, 2.5, 2.75, 3.3, 3.75), -GRAZE + 6 * hold(t, 2.5, 2.75, 3.3, 3.75));
      crop(p, t, u);
      p.breathe(u * 2, 0.4);
      p.tail({.wave = 12 * hold(t, 1, 1.1, 1.6, 1.9), .at = t * 4});
      p.ears({.turn = 14 * hold(t, 1, 1.2, 1.7, 2)}, 'L').ears({.back = 4 * wave(t * 1.5)}, 'R');
      p.blink(blinks(t, 0.6, 2.5));
    }, {})},
    {"EatEnd", clip("Head up again, chewing", "eat", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lips(p, a, 1 - ramp(t, 0, 0.95), 0.09, -GRAZE);
      chew(p, t * 3, 1 - ramp(t, 0.7, 1));
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lips(p, a, 1, 0.03, -GRAZE + 14);
      // (it does not lap: it sucks, and one sees it run up the neck)
      p.jaw(3 + 2 * wave(t * 2));
      p.neck({.up = 1.2 * wave(t * 2 + 0.2)}).head({.up = -1 * wave(t * 2 + 0.1)});
      p.breathe(u * 2, 0.4);
      p.ears({.back = 6 + 5 * wave(t * 2)});
      p.tail({.wave = 10 * hold(t, 1.4, 1.5, 2, 2.3), .at = t * 4});
      p.blink(blinks(t, 1.4));
    }, {})},
    {"Sniff", clip("Sniff the ground", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lips(p, a, 1, 0.13 + 0.04 * wave(t), -GRAZE + 12);
      p.neck({.left = 15 * wave(u)}).head({.up = 2 * wave(t * 4), .left = 9 * wave(u + 0.06)});
      p.breathe(t * 2, 0.4);
      p.ears({.back = -8});
      p.jaw(1.5 + 1.5 * wave(t * 4));
      p.tail({.wave = 8, .at = t});
      p.blink(blinks(t, 1.8));
    }, {})},
    {"Chew", clip("Chew the cud", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lean(p, 0.7 * wave(u));
      p.breathe(u * 2, 0.8);
      const double c = 1 - hold(t, 4.7, 4.85, 5.75, 5.95);
      chew(p, t * 1.5, c);
      p.head({.up = 1.4 * wave(t * 1.5 + 0.2) * c, .left = 5 * wave(u + 0.1), .tilt = 2.5 * wave(t * 1.5) * c}).neck({.left = 4 * wave(u)});
      // it swallows, and the next ball of grass comes up the throat
      p.neck({.up = 7 * hold(t, 4.75, 5, 5.05, 5.3) - 4 * hold(t, 5.25, 5.4, 5.45, 5.7)}).head({.up = -5 * hold(t, 4.75, 5, 5.05, 5.3)});
      p.ears({.out = 5, .turn = 12 * hold(t, 2, 2.15, 2.6, 2.9)}, 'R').ears({.back = 16 * hold(t, 3.3, 3.36, 3.4, 3.6), .out = 5}, 'L');
      p.tail({.wave = 14 * hold(t, 1.1, 1.2, 1.7, 2), .at = t * 4});
      p.blink(max(0.28, blinks(t, 1.3, 3.4, 5.1)));
    }, {})},
    {"EatKneeling", clip("Graze on its knees", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      kneel(p, a, 1);
      lips(p, a, 1, 0.05 + 0.08 * hold(t, 2.5, 2.7, 3, 3.4), -22);
      p.leg("FL", {.out = 0, .ahead = 0}).leg("FR", {.out = 0, .ahead = 0});
      crop(p, t, u);
      p.tail({.wave = 12 * hold(t, 1, 1.1, 1.6, 1.9), .at = t * 4});
      p.ears({.back = 5 * wave(t * 1.5)}, 'L');
      p.blink(blinks(t, 0.8, 2.7));
    }, {})},
    {"Suckle", clip("Drink at its mother", "eat", 1.6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double push = hold(t, 0.7, 0.8, 0.86, 1.1);
      p.y -= 0.17;
      p.up -= 3;
      p.z += 0.08 * push;
      p.leg("F", {.out = 0.09}).leg("H", {.out = 0.05, .ahead = -0.08});
      p.neck({.up = 4 + 10 * push - neckOf(a)}).head({.up = 46 + 8 * push, .tilt = 7});
      p.jaw(9 + 4 * wave(t * 5));
      p.tail({.up = 38 * tailOf(a), .left = 34 * wave(t * 5) * (0.4 + 0.6 * tailOf(a)), .wave = 16, .at = t * 5, .turns = 0.3});
      p.hips(0, 3 * wave(t * 5));
      p.ears({.back = 14, .out = 8});
      p.blink(0.5);
      p.breathe(u, 0.6);
    }, {})},

    {"Threaten", clip("Lower its head and paw", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.up -= 3;
      p.y -= 0.05;
      p.neck({.up = -neckOf(a) - 30, .left = 4 * wave(u)}).head({.up = -16 + 1.5 * wave(t * 5), .tilt = 6 * wave(u + 0.2)});
      // a foreleg scrapes, twice
      const double s = hold(t, 0.25, 0.45, 0.5, 0.75) + hold(t, 1, 1.2, 1.25, 1.5), back = hold(t, 0.45, 0.72, 0.76, 1) + hold(t, 1.2, 1.47, 1.55, 1.9);
      p.leg("FL", {.up = 0.13 * s, .ahead = 0.2 * s - 0.24 * back, .tip = 34 * back, .flex = 44 * s});
      p.x -= 0.05 * hold(t, 0, 0.3, 1.6, 2.2);
      p.shift("FR", {.ahead = 0.06});
      p.ears({.back = 30, .out = 6});
      p.tail({.up = 10});
      p.blink(0.22);
      p.breathe(u * 3);
    }, {})},
    {"Attack", clip("Butt", "fight", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.28, 0.3, 0.42), s = hold(t, 0.32, 0.44, 0.5, 0.95), hook = keys(t, {{0.38, 0}, {0.5, 1}, {0.62, 0.5}, {0.95, 0}});
      p.z += -0.16 * w + 0.32 * s;
      p.y += -0.14 * w - 0.05 * s;
      p.up += -7 * w - 3 * s + 6 * hook;
      p.spine({.arch = 14 * w - 8 * s});
      // the brow goes in low, and comes up under what it has hit
      p.neck({.up = -(neckOf(a) + 34) * max(w, s) + 26 * hook}).head({.up = -30 * max(w, s * 0.9) + 34 * hook});
      p.leg("FL", {.up = 0.12 * hold(t, 0.3, 0.38, 0.38, 0.46), .ahead = 0.36 * s, .flex = 40 * hold(t, 0.3, 0.38, 0.38, 0.46)});
      p.leg("FR", {.up = 0.1 * hold(t, 0.34, 0.42, 0.42, 0.5), .ahead = 0.22 * s});
      p.leg("H", {.tip = 24 * s});
      p.ears({.back = 34 * max(w, s)});
      p.tail({.up = 16 * s});
      p.blink(hold(t, 0.4, 0.45, 0.5, 0.62));
    }, {.marks = {{"butt", 0.46}}})},
    {"ButtHeads", clip("Run up and butt heads", "tricks", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // two steps back, a crouch, a leap in, the crack of the horns, and a dazed walk home
      p.z += keys(t, {{0, 0}, {0.12, 0.02}, {0.72, -0.64}, {0.96, -0.74}, {1.2, -0.12}, {1.44, 0.84}, {1.52, 0.7}, {1.8, 0.64}, {2.1, 0.5}, {2.75, 0}, {3, 0}});
      const double crouch = hold(t, 0.72, 0.95, 1, 1.14), fly = hold(t, 1.1, 1.24, 1.32, 1.45), hit = t < 1.44 ? 0 : ring(t - 1.44, 3.2, 0.6), down1 = hold(t, 0.85, 1.12, 1.5, 1.8);
      p.y += -0.14 * crouch + 0.16 * fly - 0.07 * hold(t, 1.43, 1.5, 1.55, 1.8);
      p.up += -6 * crouch + 12 * hold(t, 1.04, 1.16, 1.18, 1.34) - 7 * hold(t, 1.3, 1.42, 1.5, 1.75);
      p.spine({.arch = 15 * crouch - 12 * hold(t, 1.1, 1.22, 1.26, 1.4) + 12 * hold(t, 1.4, 1.47, 1.52, 1.8)});
      static const Named<List<Step>> steps{
        {"FL", {{0.12, 0.4, -0.64}, {1.02, 1.43, 1}, {1.95, 2.2, 0.42}, {2.45, 2.7, 0}}}, {"FR", {{0.38, 0.66, -0.67}, {1.06, 1.46, 0.92}, {2.18, 2.44, 0.08}, {2.68, 2.88, 0}}},
        {"HR", {{0.14, 0.42, -0.6}, {1.12, 1.38, 0.6}, {2.0, 2.26, 0.3}, {2.5, 2.74, 0}}}, {"HL", {{0.4, 0.68, -0.66}, {1.15, 1.4, 0.52}, {2.24, 2.5, 0}}},
      };
      for (const auto& [id, s] : steps) step(p, id, t, s, t > 0.9 && t < 1.5 ? (id[0] == 'F' ? 0.58 : 0.3) : 0.12);
      p.neck({.up = -(neckOf(a) + 24) * down1 + 9 * hit, .left = 5 * hit}).head({.up = -34 * down1 + 18 * hit, .tilt = 13 * hit * smoothstep(1.44, 1.6, t)});
      p.neck({.up = -8 * hold(t, 1.7, 2, 2.4, 2.9)}).head({.tilt = 9 * hold(t, 1.7, 1.9, 2.5, 2.9) * wave(t * 1.6)});
      p.ears({.back = 34 * down1, .out = 16 * hold(t, 1.5, 1.7, 2.4, 2.9)});
      p.tail({.up = 18 * down1});
      p.blink(max(hold(t, 1.4, 1.44, 1.56, 1.72), blinks(t, 2, 2.3), 0.35 * hold(t, 1.6, 1.8, 2.4, 2.8)));
    }, {.marks = {{"leap", 1.1}, {"clash", 1.44}}})},
    {"Stamp", clip("Stamp its foot", "feel", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // up slowly, down all at once, twice
      const double up = hold(t, 0.12, 0.5, 0.56, 0.64) + 0.7 * hold(t, 0.8, 1.05, 1.1, 1.17), k = hold(t, 0, 0.3, 1.3, 1.75), jolt = t > 0.63 ? ring(t - 0.63, 5, 0.25) : 0, j2 = t > 1.165 ? ring(t - 1.165, 5, 0.25) : 0;
      p.leg("FL", {.up = 0.3 * up, .ahead = 0.1 * up, .flat = 1 - 0.7 * up, .flex = 78 * up});
      p.x -= 0.05 * k;
      p.y -= 0.018 * (jolt + j2);
      p.neck({.up = 14 * k}).head({.up = -8 * k - 5 * (jolt + j2)});
      p.up += 2.5 * k;
      p.ears({.back = -14 * k});
      p.tail({.up = 18 * k});
      p.breathe(t, 0.6);
    }, {.marks = {{"stamp", 0.63}, {"again", 1.165}}})},
    {"ScratchWithHorn", clip("Scratch its back", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the nose goes up and over its shoulder, and what stands on its head is drawn up and down the back
      const double k = hold(t, 0.1, 0.8, 2.6, 3.3), rub = hold(t, 0.7, 0.95, 2.35, 2.65), r = rub * wave(t * 2.6);
      p.spine({.arch = -8 * k, .left = 16 * k});
      // (without horns it nibbles at its flank instead)
      if (chose(a, "horns", "none")) p.neck({.up = (-16 - neckOf(a)) * k + 3 * r, .left = 96 * k + 3 * r}).head({.up = -8 * k + 5 * r, .left = 34 * k, .tilt = -14 * k}).jaw(rub * (5 + 4 * wave(t * 5)));
      else p.neck({.up = (30 - neckOf(a)) * k + 7 * r, .left = 36 * k + 4 * r}).head({.up = 50 * k + 13 * r, .left = 14 * k, .tilt = 24 * k}).jaw(4 * rub);
      lean(p, -0.9 * k);
      p.hips(0, 0, 3 * r);
      p.leg("HL", {.out = 0.06 * k}).leg("FR", {.out = 0.06 * k, .ahead = 0.08 * k});
      p.ears({.back = 12 * k, .out = 14 * k});
      p.tail({.up = 10 * k, .left = 12 * r, .wave = 10 * rub, .at = t * 3});
      p.blink(0.75 * hold(t, 0.9, 1.2, 2.2, 2.6));
    }, {})},
    // (a chest this deep on legs this short: the forefeet are drawn up higher over the thing it leaps)
    {"Jump", QUADRUPED()["Jump"].with({.fn = [](APose& p, double t, double u, const A& a) {
      QUADRUPED()["Jump"].fn(p, t, u, a);
      p.shift("F", {.up = 0.22 * hold(t, 0.34, 0.45, 0.52, 0.68)});
      p.tail({.up = 20 * hold(t, 0.4, 0.6, 0.7, 1) * tailOf(a)});
    }})},
    {"Pronk", clip("Leap off all fours", "move", 0.78, true, [](APose& p, double t, double, const A& a) {
      carried(p, a, 1);
      // straight up on four stiff legs: as high as the time in the air makes it, and a small one is sooner down again
      const double T = clamp(0.52 * sqrt(a.leg / 0.34), 0.36, 0.52), up = 0.13, v = clamp((t - up) / T, 0, 1), high = (9.81 * T * T) / 8 / a.leg, rise = 4 * v * (1 - v) * high, air = hold(t, up - 0.01, up + 0.06, up + T - 0.05, up + T);
      const double land = t > up + T ? sin(PI * (t - up - T) / (0.78 - T)) : t < up ? sin(PI * (t + 0.78 - up - T) / (0.78 - T)) : 0;
      p.y += rise - 0.17 * land;
      p.up += 7 * hold(t, up, up + 0.12, up + 0.16, up + T * 0.6) - 7 * hold(t, up + T * 0.45, up + T * 0.75, up + T * 0.8, up + T);
      p.spine({.arch = 10 * land + 8 * air});
      // (on the ground a foot goes back as fast as the body goes on)
      const double g = t < up ? (t + 0.78 - up - T) / (0.78 - T) : t > up + T ? (t - up - T) / (0.78 - T) : 0, far = 1.4 * (0.78 - T), ahead = t >= up && t <= up + T ? lerp(-far / 2, far / 2, smoothstep(0.1, 0.9, v)) : lerp(far / 2, -far / 2, g);
      p.leg("*", {.up = rise, .ahead = ahead, .flat = 1 - air, .curl = 14 * air});
      p.neck({.up = 14 * air - 4 * land}).level(0.6);
      p.head({.tilt = 5 * wave(v)});
      p.tail({.up = (34 * air + 10) * tailOf(a), .curl = 20 * air * tailOf(a)});
      p.ears({.back = -10 * air + 22 * hold(t, up + T * 0.4, up + T * 0.7, up + T, 0.76), .out = 10 * land});
    }, {.tempo = false, .speed = 1.4, .marks = {{"leap", 0.13}, {"land", 0.65}}})},
  });
  return all;
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
namespace {

/** Two ways across a normal: the level one, and the one that goes up. */
struct Across { Vec3 x, y; };
Across across(const Vec3& n) {
  Vec3 x = Vec3(0, 1, 0).cross(n);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  return {x, n.clone().cross(x).normalize()};
}
List<Vec3> pointsOf(const List<RingPoint>& l) { return mapped(l, [](const RingPoint& q) { return q.p; }); }
/** Round a thin part of the body, measured from its inside; what lies further off than `most` middling half widths belongs to something else. */
List<RingPoint> loop(Kit& k, const Vec3& c, const Vec3& n, int cols, double off, double most = 1.35) {
  const Across w = across(n.clone().normalize());
  List<Vec3> d(cols);
  Doubles l(cols);
  for (int i = 0; i < cols; i++) {
    const double a = (double(i) / cols) * TAU;
    d[i] = w.y.clone().multiplyScalar(cos(a)).addScaledVector(w.x, sin(a));
    const auto h = k.flesh.hit(c, d[i], 0.4);
    l[i] = h ? h->distanceTo(c) : 0.4;
  }
  Doubles sorted = l;
  std::stable_sort(sorted.begin(), sorted.end());
  const double mid = sorted[cols / 2];
  for (double& v : l) v = min(v, mid * most);
  return filled(cols, [&](int i) -> RingPoint { return {c.clone().addScaledVector(d[i], max(l[i], (l[i] + l[(i + 1) % cols] + l[(i + cols - 1) % cols]) / 3) + off), d[i]}; });
}
/** The middle line of the trunk over the back: `a` and `b` how far along, 0 the hips and 1 the withers; under 0 it goes on over the rump. */
List<V3> spineLine(Kit& k, double a, double b, int n = 8) {
  const Vec3 h = v3(k.j("Hips")).add(Vec3(0, -0.045, 0)), s = v3(k.j("Chest")).add(Vec3(0, -0.035, 0));
  const auto end = k.flesh.hit(h, {0, 0, -1}, 0.6, true);
  const double low = end ? end->z + 0.035 : h.z;
  return filled(n, [&](int i) -> V3 {
    const double f = lerp(a, b, double(i) / (n - 1)), z = max(low + 0.004 * i, lerp(h.z, s.z, f)), y = lerp(h.y, s.y, clamp(f, 0, 1));
    const auto t = k.flesh.hit({0, y, z}, {0, 1, 0}, 0.6, true);
    const auto u = k.flesh.hit({0, y, z}, {0, -1, 0}, 0.6, true);
    return {0, t && u ? t->y * 0.55 + u->y * 0.45 : y, z};
  });
}
const HeadLine& headOf(const Kit& k) {
  if (const HeadLine* l = k.skel.kept.find<HeadLine>()) return *l;
  throw Refused("this is worn on the head of a sheep or a goat");
}
/** A thin strap from one side of the crown to the other, under the jaw and not round the neck behind it. */
void chin(Kit& k, std::string_view ch, double wide, double thick) {
  const auto& [h, hs, ear, reach] = headOf(k);
  const Vec3 n = along(h, 0, 0.42, 1);
  const List<RingPoint> all = loop(k, v3(h(0, 0.008, 0.074)), n, 40, thick * 0.6, 1.5), q(all.begin() + 4, all.begin() + 37);
  sweep(k.sink(ch), pointsOf(q), Girth(wide, thick), k.on("Head"), {.cols = 6, .caps = true, .up = n});
  const RingPoint& low = q[16];
  k.bead(ch, low.p.clone().addScaledVector(low.n, thick), {0.0065 * hs, 0.0075 * hs, 0.0065 * hs}, k.on("Head"), {.rows = 5, .cols = 8});
}
/** Points along a curve, `m` stretches of it. */
List<Vec3> run(const List<Vec3>& p, int m) { const Curve c = curve(p); return filled(m + 1, [&](int i) { return c(double(i) / m); }); }
/** A bow of ribbon: tied at a point, seen from the side `n`, its loops along `x`. `ends` how long the ends are, in sizes. */
void bow(Kit& k, std::string_view ch, const Vec3& at, const Vec3& n, const Vec3& x, double size, const Skin& skin, double ends = 1.1) {
  Vec3 y = n.clone().cross(x).normalize();
  Sink& s = k.sink(ch);
  const double w = size * 0.27, th = size * 0.03;
  if (y.y < 0) y.negate();
  for (const int g : {1, -1}) {
    const auto P = [&](double a, double b, double c) -> Vec3 { return at.clone().addScaledVector(x, a * g * size).addScaledVector(n, b * size).addScaledVector(y, c * size); };
    sweep(s, run({P(0.02, 0.14, 0), P(0.4, 0.34, 0.08), P(0.86, 0.34, 0.14), P(1, 0.2, 0.14), P(0.82, 0.08, 0.1), P(0.4, 0.05, 0.04), P(0.02, 0.05, 0)}, 16),
      [&](double f) { return Girth(w * (0.36 + 0.64 * pow(sin(PI * clamp(f, 0.02, 0.98)), 0.7)), th); }, skin, {.cols = 6, .caps = true, .up = y});
    if (ends > 0) sweep(s, run({P(0.02, 0.1, 0), P(0.24, 0.16, -0.32 * ends), P(0.34, 0.08, -0.66 * ends), P(0.5, 0.16, -ends)}, 10), [&](double f) { return Girth(th, w * (0.4 + 0.5 * min(1.0, f * 2.5))); }, skin, {.cols = 6, .caps = true, .up = n});
  }
  ball(s, facing(at.clone().addScaledVector(n, size * 0.13), n, {size * 0.17, size * 0.22, size * 0.14}), skin, {.rows = 6, .cols = 8});
}
/** A meadow flower: petals round a knob, facing `n`. */
void flower(Kit& k, const Str& petal, const Str& heart, const Vec3& at, const Vec3& n, double r, const Skin& skin, int m = 6) {
  const Across w = across(n);
  for (int i = 0; i < m; i++) {
    const double q = (double(i) / m) * TAU + r * 90;
    const Vec3 d = w.x.clone().multiplyScalar(cos(q)).addScaledVector(w.y, sin(q));
    k.lock(at.clone().addScaledVector(d, r * 0.1), d.clone().addScaledVector(n, 0.28), {.len = r * 0.95, .wide = (r * 2.1) / m, .thick = 0.28, .flat = n.clone().cross(d), .skin = skin, .points = 3, .sink = petal, .belly = 0.66});
  }
  ball(k.sink(heart), facing(at.clone().addScaledVector(n, r * 0.13), n, {r * 0.3, r * 0.3, r * 0.2}), skin, {.rows = 5, .cols = 8});
}
void tassel(Kit& k, const Str& ch, const Vec3& at, double len, const Skin& skin, int n = 7) {
  k.bead(ch, at, len * 0.2, skin, {.rows = 5, .cols = 7});
  for (int i = 0; i < n; i++) k.lock(at, {cos(i * 2.4) * 0.3, -1, sin(i * 2.4) * 0.3}, {.len = len, .wide = len * 0.12, .thick = 0.8, .skin = skin, .points = 3, .sink = ch, .belly = 0.75});
}
void pompon(Kit& k, std::string_view ch, const Vec3& at, double r, const Skin& skin, double seed = 0) {
  k.bead(ch, at, r, skin, {.rows = 7, .cols = 10, .warp = [=](Vec3& p) {
    const double v = 1 + 0.16 * sin(p.x * 9 + seed) * sin(p.y * 9 + seed * 2) + 0.12 * sin(p.z * 11 + seed);
    p.multiplyScalar(v);
  }});
}
/** The point of a strap or a cloth `f` round it. */
const RingPoint& roundAt(const List<RingPoint>& out, double f) { const int n = static_cast<int>(out.size()); return out[(static_cast<int>(round(f * n)) % n + n) % n]; }
/** A ring of `n` points about `c`, over two ways across it. */
List<Vec3> hoop(int n, const Vec3& c, const Vec3& x, double rx, const Vec3& y, double ry) {
  return filled(n, [&](int i) -> Vec3 { const double e = (double(i) / n) * TAU; return c.clone().addScaledVector(x, cos(e) * rx).addScaledVector(y, sin(e) * ry); });
}

void bell(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = min(a.r, 0.085), w = r * 0.5, t = 0.0055 + r * 0.03;
  const auto out = k.strap("strap", a.at, a.ahead, {.wide = w, .thick = t, .cols = 36, .skin = k.skinAt});
  const RingPoint low = roundAt(out, 0.5), side = roundAt(out, 0.17), keeper = roundAt(out, 0.25);
  const Skin sk = k.skinAt(low.p);
  for (const RingPoint& q : out) for (const int s : {-1, 1}) k.bead("stitch", q.p.clone().addScaledVector(a.ahead, s * w * 0.36), w * 0.055, k.skinAt(q.p), {.rows = 3, .cols = 5});
  // the buckle, its pin, and the loose end of the strap through a keeper
  const Vec3 way = Vec3().crossVectors(a.ahead, side.n).normalize();
  const RingPoint b{side.p.clone().addScaledVector(side.n, t * 0.4), side.n};
  buckle(k, "metal", b, w * 1.12, way);
  k.cord("metal", {b.p.clone().addScaledVector(way, -w * 0.55), b.p.clone().addScaledVector(side.n, t * 0.6), b.p.clone().addScaledVector(way, w * 0.55)}, w * 0.075, k.skinAt(b.p), {.cols = 6});
  const auto over = [&](int s) -> Vec3 { return keeper.p.clone().addScaledVector(a.ahead, s * w * 0.56).addScaledVector(keeper.n, t * (s ? 0.1 : 0.7)); };
  k.cord("strap", {over(-1), over(0), over(1)}, Girth(t * 0.45, w * 0.13), k.skinAt(keeper.p), {.cols = 6, .up = keeper.n});
  // the bell hangs from a loop: a mouth that flares, a rib round it, a shoulder
  const Vec3 top = low.p.clone().addScaledVector(low.n, t * 0.6);
  const double R = r * 0.5;
  static const List<V2> PROFILE{{0.001, 1.98}, {0.34, 1.96}, {0.55, 1.82}, {0.64, 1.55}, {0.7, 1.05}, {0.78, 0.62}, {0.84, 0.58}, {0.84, 0.5}, {0.8, 0.46}, {0.9, 0.2}, {1.04, 0}, {1.02, -0.05}, {0.93, 0}, {0.76, 0.3}, {0.5, 1.5}, {0.001, 1.7}};
  lathe(k.sink("metal"), turned(mapped(PROFILE, [&](const V2& p) { return V2{p[0] * R, p[1] * R}; })), Mat4().makeTranslation(top.x, top.y - R * 2.32, top.z + R * 0.25), sk, {.cols = 20});
  k.cord("metal", filled(9, [&](int i) { const double q = (double(i) / 8) * TAU; return Vec3(top.x + sin(q) * R * 0.3, top.y - R * 0.12 + cos(q) * R * 0.32, top.z + R * 0.25); }), R * 0.075, sk, {.cols = 6});
  k.cord("clapper", {{top.x, top.y - R * 0.9, top.z + R * 0.25}, {top.x, top.y - R * 2.2, top.z + R * 0.25}}, R * 0.07, sk, {.cols = 5});
  k.bead("clapper", {top.x, top.y - R * 2.36, top.z + R * 0.25}, {R * 0.24, R * 0.28, R * 0.24}, sk, {.rows = 6, .cols = 9});
}

void wreath(Kit& k) {
  const HeadLine& head = headOf(k);
  const double hs = head.hs;
  const Skin sk = k.on("Head");
  const Vec3 n = Vec3(0, 1, 0.08).normalize();
  const auto brow = loop(k, v3(head.h(0, 0.056, 0.036)), n, 26, 0.006 * hs, 1.3);
  sweep(k.sink("stem"), pointsOf(brow), 0.0075 * hs, sk, {.closed = true, .cols = 7});
  for (int i = 0; i < static_cast<int>(brow.size()); i++) {
    const RingPoint& q = brow[i];
    const Vec3 up = q.n.clone().addScaledVector(n, 0.55).normalize(), p = q.p.clone().addScaledVector(up, 0.006 * hs).addScaledVector(n, (hash(i * 3) - 0.4) * 0.012 * hs);
    for (const int d : {-1, 1}) {
      k.lock(q.p, Vec3().crossVectors(n, q.n).multiplyScalar(d).addScaledVector(q.n, 0.7).addScaledVector(n, 0.7 * (hash(i * 5 + d) - 0.35)),
        {.len = (0.026 + 0.012 * hash(i + d)) * hs, .wide = 0.0068 * hs, .thick = 0.25, .flat = n, .skin = sk, .points = 3, .sink = "leaf", .belly = 0.45});
    }
    if (i % 2) continue;
    static constexpr const char* KINDS[]{"daisy", "poppy", "daisy", "corn"};
    const int kind = (i / 2) % 4;
    flower(k, KINDS[kind], "heart", p, up, (0.0185 + 0.006 * hash(i * 7)) * hs, sk, kind == 1 ? 5 : 8);
  }
}

void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double th = 0.011 + a.r * 0.07, w = a.r * 0.3 + 0.012;
  const Vec3 at = a.at.clone().addScaledVector(a.ahead, -w * 0.4);
  const auto wrap = [&](const Vec3& c, double tilt, double off, double wide, double roll) {
    const Vec3 z = a.ahead.clone().applyAxisAngle(Vec3(1, 0, 0), tilt * DEG);
    const auto q = loop(k, c, z, 30, off);
    sweep(k.sink("knit"), pointsOf(q), Girth(wide, roll), k.skinAt, {.closed = true, .cols = 10, .up = z});
    return q;
  };
  wrap(at.clone().addScaledVector(a.ahead, w * 0.62), -9, th * 0.5, w * 0.62, th);
  const auto under = wrap(at.clone().addScaledVector(a.ahead, -w * 0.5), 9, th * 0.75, w * 0.62, th * 1.05);
  // the ends come out from under it on the left of the breast, one longer than the other
  struct End { double f, long_; int seed; };
  for (const auto& [f, long_, seed] : {End{0.4, 1, 1}, End{0.47, 0.72, 2}}) {
    const double L = (0.16 + a.r * 0.6) * long_;
    const int m = 16;
    List<Vec3> pts{roundAt(under, f).p};
    for (int i = 1; i <= m; i++) {
      const double v = double(i) / m;
      const Vec3 last = pts[i - 1], q = last.clone().add(Vec3((seed == 1 ? 0.05 : -0.02) * L / m, -L / m, 0));
      const Onto on = k.flesh.onto(q);
      const Vec3 o = on.p.clone().addScaledVector(on.n, th * (seed == 1 ? 1.5 : 1.1) * (0.6 + 0.4 * v));
      pts.push_back(Vec3(q.x, q.y, max(o.z, last.z - (0.35 * L) / m)));
    }
    const Curve c = curve(pts);
    const Vec3 up = Vec3(0.25, 0.1, 1).normalize();
    const auto piece = [&](std::string_view ch, double f0, double f1, double fat = 1) {
      sweep(k.sink(ch), filled(7, [&](int i) { return c(lerp(f0, f1, double(i) / 6)); }), Girth(th * 0.62 * fat, w * 0.72 * fat), k.skinAt, {.cols = 9, .caps = true, .up = up});
    };
    piece("knit", 0, 0.62);
    piece("stripe", 0.61, 0.71, 1.02);
    piece("knit", 0.7, 0.8);
    piece("stripe", 0.79, 0.89, 1.02);
    piece("knit", 0.88, 1);
    const Vec3 e = c(0.99), x = Vec3(0, -1, 0).cross(up).normalize();
    const Skin sk = k.skinAt(e);
    for (int i = 0; i < 7; i++) {
      k.lock(e.clone().addScaledVector(x, (double(i) / 3 - 1) * w * 0.64), {0.06 * (i - 3) * 0.3, -1, 0.05 * sin(i * 5)},
        {.len = w * (0.85 + 0.25 * hash(i + seed)), .wide = w * 0.1, .thick = 0.9, .skin = sk, .points = 3, .sink = i % 2 ? "stripe" : "knit", .belly = 0.7});
    }
  }
}

void legwarmers(Kit& k) {
  k.sides([&](int, const Str& side) {
    for (const auto& [a, b] : {std::pair{"Hand", "Paw"}, std::pair{"Foot", "Toe"}}) {
      const Vec3 p = v3(k.j(side + a)), q = v3(k.j(side + b)), m = p.clone().lerp(q, 0.5), up(1, 0, 0);
      const auto h = k.flesh.hit(m, {1, 0, 0}, 0.2);
      const double r = (h ? abs(h->x - m.x) : 0.016) + 0.0055;
      const Skin sk = k.on(side + a);
      const int n = 22;
      const auto at = [&](double v) -> Vec3 { return p.clone().lerp(q, lerp(0.13, 0.86, v)); };
      // it lies in folds, more of them the further down
      const auto fold = [&](double v) { return r * (1.02 + 0.12 * v + 0.42 * pow(abs(sin(PI * 4 * pow(v, 0.75))), 0.6) * (0.3 + 0.7 * v)); };
      sweep(k.sink("knit"), filled(n + 1, [&](int i) { return at(double(i) / n); }), fold, sk, {.cols = 12, .up = up});
      for (const int v : {0, 1}) for (const double d : {0.0, 0.055}) {
        const Vec3 c = at(v ? 1 - d : d), t = q.clone().sub(p).normalize();
        const auto [x, y] = across(t);
        sweep(k.sink("cuff"), filled(14, [&, x = x, y = y](int i) -> Vec3 { const double e = (double(i) / 14) * TAU; return c.clone().addScaledVector(x, cos(e) * r * 1.16).addScaledVector(y, sin(e) * r * 1.16); }), r * 0.3, sk, {.closed = true, .cols = 6, .up = t});
      }
    }
  });
}

void wolfmask(Kit& k) {
  const HeadLine& head = headOf(k);
  const HeadFrame& h = head.h;
  const Along& reach = head.reach;
  const double hs = head.hs, e = 0.09;
  const Skin sk = k.on("Head");
  const int cols = 14;
  const auto d3 = [&](double x, double y, double z) { return along(h, x, y, z); };
  const auto middle = [&](double z) { return v3(h(0, 0.012 * smoothstep(0.12, 0.16, z), reach(z))); };
  List<List<RingPoint>> grid;
  // over the bridge of the nose from the brow to the lips, cut out for its own eyes
  const auto most = [&](double z) { return 82 - 47 * exp(-pow((z - e) / 0.03, 2)) - 26 * smoothstep(0.07, 0.04, z); };
  const auto felt = [&](const Vec3& c, const Vec3& d, double off) -> RingPoint { const auto p = k.flesh.hit(c, d, 0.3); return {(p ? *p : c.clone().addScaledVector(d, 0.03 * hs)).clone().addScaledVector(d, off), d}; };
  for (int i = 0; i <= 15; i++) {
    const double z = lerp(0.048, 0.226, double(i) / 15);
    const Vec3 c = middle(z);
    grid.push_back(filled(cols + 1, [&](int j) { const double q = lerp(most(z), -most(z), double(j) / cols) * DEG; return felt(c, d3(sin(q), cos(q), 0), (0.006 + 0.005 * exp(-pow(q / 0.35, 2))) * hs); }));
  }
  // (and down over the end of the nose)
  for (const double f : {0.45, 0.85, 1.25}) {
    const Vec3 c = v3(h(0, 0.012, reach(0.222)));
    grid.push_back(filled(cols + 1, [&](int j) { const double q = lerp(66, -66, double(j) / cols) * DEG; return felt(c, d3(sin(q), cos(q), f), 0.008 * hs); }));
  }
  const int rows = static_cast<int>(grid.size()) - 1;
  const auto put = [&](double lift, int sign) {
    Floats P((rows + 1) * (cols + 1) * 3), H(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
      const RingPoint& q = grid[i][j];
      const Vec3 p = q.p.clone().addScaledVector(q.n, lift);
      const int m = (i * (cols + 1) + j) * 3;
      put3(P, m, p.x, p.y, p.z);
      put3(H, m, q.n.x * sign, q.n.y * sign, q.n.z * sign);
    }
    addGrid(k.sink("felt"), rows + 1, cols + 1, P, [&](int, int) -> const Skin& { return sk; }, {.hint = &H});
  };
  put(0.003 * hs, 1);
  put(0, -1);
  // (its edge: down one side, along the end, up the other and back over the brow)
  List<RingPoint> rim;
  for (int i = 0; i <= rows; i++) rim.push_back(grid[i][0]);
  for (int j = 1; j <= cols; j++) rim.push_back(grid[rows][j]);
  for (int i = rows - 1; i >= 0; i--) rim.push_back(grid[i][cols]);
  for (int j = cols - 1; j >= 1; j--) rim.push_back(grid[0][j]);
  sweep(k.sink("hem"), mapped(rim, [&](const RingPoint& q) -> Vec3 { return q.p.clone().addScaledVector(q.n, 0.0015 * hs); }), 0.0027 * hs, sk, {.closed = true, .cols = 6});
  const auto on = [&](double z, double deg, double off = 0) -> RingPoint {
    const Vec3 c = middle(z), d = d3(sin(deg * DEG), cos(deg * DEG), 0);
    return {k.flesh.hit(c, d, 0.3).value().clone().addScaledVector(d, (0.009 + 0.005 * exp(-pow((deg * DEG) / 0.35, 2)) + off) * hs), d};
  };
  for (const int s : {1, -1}) {
    // a grim yellow eye beside the bridge, under a brow
    const RingPoint q = on(0.118, 27 * s);
    const Vec3 way = d3(0.75 * s, 0, -1);
    ball(k.sink("dark"), facing(q.p, q.n, {0.0135 * hs, 0.0115 * hs, 0.0025 * hs}), sk, {.rows = 6, .cols = 12});
    ball(k.sink("eye"), facing(q.p.clone().addScaledVector(q.n, 0.0012 * hs), q.n, {0.0105 * hs, 0.0085 * hs, 0.0035 * hs}), sk, {.rows = 6, .cols = 12});
    ball(k.sink("dark"), facing(q.p.clone().addScaledVector(q.n, 0.0042 * hs), q.n, {0.003 * hs, 0.0062 * hs, 0.0014 * hs}), sk, {.rows = 4, .cols = 8});
    k.lock(on(0.122, 6 * s, 0.003).p, way, {.len = 0.044 * hs, .wide = 0.0075 * hs, .thick = 0.5, .flat = q.n.clone().cross(way), .skin = sk, .sink = "dark", .belly = 0.5});
    // the pale cheek with its ruff, and the teeth
    for (int i = 0; i < 6; i++) {
      const RingPoint c = on(0.122 + 0.012 * i, 62 * s, -0.001);
      k.lock(c.p, d3(0.35 * s, -0.55, -1), {.len = (0.042 - 0.003 * i) * hs, .wide = 0.0085 * hs, .thick = 0.3, .flat = c.n.clone().cross(d3(0, 0, -1)), .skin = sk, .points = 4, .sink = "pale", .belly = 0.4});
    }
    for (int i = 0; i < 5; i++) {
      const RingPoint c = on(0.172 + 0.0145 * i, 80 * s, -0.002);
      k.spike("tooth", {c.p, c.p.clone().addScaledVector(d3(0.05 * s, -1, 0.1), (i == 3 ? 0.02 : 0.0115) * hs)}, 0.0046 * hs, sk, {.tip = 0.05, .cols = 7, .steps = 4});
    }
    // ears that stand, one of them bent
    const Vec3 r = on(0.066, 36 * s, -0.006).p, u = Vec3(0.3 * s, 1, 0.12).normalize(), f(0, 0, 0.0052 * hs), root = r.clone().add(f);
    const bool bent = s < 0;
    const Vec3 tip = r.clone().addScaledVector(u, 0.088 * hs).add(Vec3(0, bent ? -0.02 * hs : 0, bent ? 0.028 * hs : 0));
    k.spike("felt", {r, r.clone().addScaledVector(u, 0.046 * hs), tip}, 0.024 * hs, sk, {.tip = 0.05, .cols = 12, .flat = 0.32, .up = {0, 0, 1}, .steps = 10});
    k.spike("pale", {root.clone().addScaledVector(u, 0.012 * hs), root.clone().addScaledVector(u, 0.042 * hs), tip.clone().add(f).lerp(r, 0.18)}, 0.0125 * hs, sk, {.tip = 0.05, .cols = 10, .flat = 0.32, .up = {0, 0, 1}, .steps = 8});
  }
  const RingPoint& nose = grid[rows - 1][cols / 2];
  ball(k.sink("dark"), facing(nose.p, nose.n, {0.019 * hs, 0.0145 * hs, 0.0115 * hs}), sk, {.rows = 8, .cols = 12});
  chin(k, "cord", 0.003 * hs, 0.0024 * hs);
}

void wolfpelt(Kit& k) {
  const Anchor& g = k.need("girth");
  const double t = g.r * 0.05, u = min(g.r, 0.16) / 0.15;
  const int rows = 18, cols = 24, mid = cols / 2;
  const auto out = k.cover("hide", spineLine(k, -0.32, 1.1, 10), {
    .reach = [&](double f, int s) { return g.r * (1.35 + 0.16 * sin(f * 17 + s) + 0.12 * sin(f * 31) + 0.35 * max(smoothstep(0.75, 1, f), smoothstep(0.2, 0, f))); },
    .off = t * 0.5, .thick = t, .rows = rows, .cols = cols,
  });
  for (int i = 0; i < static_cast<int>(out.size()); i++) for (int j = 0; j < static_cast<int>(out[i].size()); j++) {
    const Vec3& p = out[i][j];
    const Onto on = k.flesh.onto(p, true);
    const double v = double(abs(j - mid)) / mid, s = sign(j - mid) * -1, id = hash(i * 31 + j);
    const Vec3 way = Vec3(s * 0.55 * v, -0.95 * v - 0.05, -0.75 + 0.4 * v).addScaledVector(on.n, 0.22);
    k.lock(p.clone().addScaledVector(on.n, -0.004), way, {.len = (0.05 + 0.03 * id) * u, .wide = 0.0155 * u, .thick = 0.35, .droop = 0.15, .flat = on.n.clone().cross(way), .skin = k.trunkAt(p), .points = 3, .sink = v > 0.8 ? "pale" : id > 0.72 ? "hide" : "fur"});
  }
  // the four paws hang down at its corners
  for (const int s : {1, -1}) for (const bool front : {true, false}) {
    const Vec3& a = out[front ? rows - 2 : 2][s > 0 ? 1 : cols - 1];
    const Skin sk = k.trunkAt(a);
    const double L = 0.115 * u, x = s * 0.012;
    const List<Vec3> pts{a.clone().add(Vec3(-x * 0.6, 0.03, 0)), a.clone().add(Vec3(x, -L * 0.45, 0)), a.clone().add(Vec3(x * 1.4, -L, 0.004))};
    sweep(k.sink("fur"), run(pts, 8), [&](double f) { return Girth(0.0105 * u, (0.03 - 0.009 * f) * u); }, sk, {.cols = 9, .caps = true, .up = {1, 0, 0}});
    const Vec3 e = pts[2].clone().add(Vec3(x * 0.3, -0.008, 0.006));
    k.bead("pale", e, {0.015 * u, 0.019 * u, 0.026 * u}, sk, {.rows = 7, .cols = 10});
    for (const int d : {-1, 0, 1}) k.spike("claw", {e.clone().add(Vec3(s * 0.006, -0.012 * u, d * 0.0135 * u)), e.clone().add(Vec3(s * 0.01, -0.034 * u, d * 0.0165 * u))}, 0.0042 * u, sk, {.tip = 0.1, .cols = 6, .steps = 4});
  }
  // the brush over the rump
  const Vec3& r0 = out[0][mid];
  const Skin sh = k.on("Hips");
  List<Vec3> brush{r0.clone().add(Vec3(0, 0.012, 0.03))};
  for (const double v : {0.25, 0.6, 1.0, 1.4, 1.8}) {
    const double x = 0.012 * v * v, y = r0.y - 0.15 * v * u + 0.03;
    const auto e = k.flesh.hit({x, y, r0.z - 0.4}, {0, 0, 1}, 0.8);
    brush.push_back(Vec3(x, y, min(e ? e->z : r0.z, r0.z) - 0.022 * u));
  }
  const Curve tl = curve(brush);
  sweep(k.sink("fur"), run(brush, 12), [&](double f) { return (0.014 + 0.021 * sin(PI * pow(f, 1.2))) * u; }, sh, {.cols = 9, .caps = true});
  for (int i = 0; i < 46; i++) {
    const double f = 0.12 + 0.88 * (double(i) / 45), q = i * 2.4;
    const Vec3 w = tl(min(1.0, f + 0.05)).sub(tl(f - 0.05)).normalize();
    const Across c = across(w);
    const Vec3 d = c.x.clone().multiplyScalar(cos(q)).addScaledVector(c.y, sin(q));
    k.lock(tl(f).addScaledVector(d, 0.018 * u * sin(PI * f)), w.clone().addScaledVector(d, 0.5), {.len = 0.055 * u, .wide = 0.0135 * u, .skin = sh, .points = 3, .sink = f > 0.8 ? "pale" : "fur"});
  }
  // the head lies on the neck and looks out over the sheep's own
  const Vec3 n1 = v3(k.j("Neck1")), n3 = v3(k.j("Neck3")), z = n3.clone().sub(n1).normalize(), y(0, z.z, -z.y), c = k.flesh.hit(n1.clone().lerp(n3, 0.42), y, 0.4).value_or(n1);
  const double H = 1.3 * u;
  const Skin sk = k.skinAt(c);
  const auto P = [&](double a, double b, double d) -> Vec3 { return c.clone().add(Vec3(a * H, 0, 0)).addScaledVector(y, b * H).addScaledVector(z, d * H); };
  const auto B = [&](std::string_view ch, const Vec3& at, const V3& r, int rows_ = 8, int cols_ = 12) { ball(k.sink(ch), facing(at, z, {r[0] * H, r[1] * H, r[2] * H}), sk, {.rows = rows_, .cols = cols_}); };
  B("fur", P(0, 0.018, -0.01), {0.058, 0.034, 0.06}, 10, 16);
  B("fur", P(0, 0.016, 0.058), {0.03, 0.022, 0.052}, 9, 12);
  B("pale", P(0, 0.006, 0.05), {0.033, 0.015, 0.055});
  B("dark", P(0, 0.024, 0.107), {0.013, 0.011, 0.011}, 6, 9);
  for (const int s : {1, -1}) {
    const Vec3 e = P(0.026 * s, 0.043, 0.022), en = y.clone().addScaledVector(z, 0.45).add(Vec3(0.45 * s, 0, 0)).normalize();
    const Across x = across(en);
    ball(k.sink("button"), facing(e, en, {0.0115 * H, 0.0115 * H, 0.0035 * H}), sk, {.rows = 6, .cols = 12});
    for (const int m : {1, -1}) {
      k.cord("dark", {e.clone().addScaledVector(x.x, 0.006 * H).addScaledVector(x.y, 0.006 * m * H).addScaledVector(en, 0.0025 * H), e.clone().addScaledVector(en, 0.0048 * H), e.clone().addScaledVector(x.x, -0.006 * H).addScaledVector(x.y, -0.006 * m * H).addScaledVector(en, 0.0025 * H)}, 0.0012 * H, sk, {.cols = 5});
    }
    k.spike("fur", {P(0.036 * s, 0.03, -0.028), P(0.05 * s, 0.066, -0.036), P(0.06 * s, 0.092, -0.052)}, 0.021 * H, sk, {.tip = 0.05, .cols = 10, .flat = 0.34, .up = z, .steps = 8});
    k.spike("pale", {P(0.038 * s, 0.042, -0.02), P(0.05 * s, 0.068, -0.029), P(0.058 * s, 0.084, -0.043)}, 0.0115 * H, sk, {.tip = 0.05, .cols = 8, .flat = 0.3, .up = z, .steps = 6});
    for (int i = 0; i < 7; i++) k.lock(P(0.05 * s, 0.022 - 0.004 * i, -0.02 - 0.008 * i), Vec3(0.8 * s, 0, 0).addScaledVector(y, -0.35).addScaledVector(z, -0.8), {.len = 0.045 * H, .wide = 0.012 * H, .skin = sk, .points = 3, .sink = i % 2 ? "pale" : "fur"});
    k.spike("claw", {P(0.016 * s, 0.002, 0.088), P(0.018 * s, -0.02, 0.092)}, 0.0045 * H, sk, {.tip = 0.05, .cols = 6, .steps = 4});
  }
  const RingPoint b = roundAt(k.strap("cord", g.at, {0, 0, 1}, {.wide = g.r * 0.075, .thick = t * 0.8, .off = t * 1.7, .round = true}), 0.32);
  bow(k, "cord", b.p, b.n, Vec3(0, 0, 1), g.r * 0.2, k.trunkAt(b.p));
}

void hat(Kit& k) {
  const Anchor& a = k.need("hat");
  const double hs = headOf(k).hs, R = max(a.r * 0.98, 0.05 * hs);
  const Skin sk = k.on("Head");
  const Mat4 m = k.stand("hat", {.up = -R * 0.16, .ahead = -R * 0.12, .tilt = 9});
  static const List<V2> PROFILE{{0.9, -0.06}, {1.3, -0.02}, {1.75, -0.03}, {2.02, -0.05}, {2.07, 0}, {2.02, 0.05}, {1.75, 0.055}, {1.3, 0.05}, {1.06, 0.1}, {1, 0.22}, {0.98, 0.55}, {0.93, 0.85}, {0.8, 1.06}, {0.55, 1.12}, {0.28, 1.08}, {0.001, 1.06}};
  lathe(k.sink("felt"), mapped(PROFILE, [&](const V2& p) { return V2{p[0] * R, p[1] * R}; }), m, sk, {.cols = 30, .warp = [&](Vec3& p, double q, int i) {
    const double l = hypot(p.x, p.z) / R;
    // the brim has been sat on: up at the sides, down before and behind, and a crease in the crown
    if (i < 9) p.y += R * max(0.0, l - 1.05) * (0.3 * cos(2 * q) + 0.1 * sin(3 * q + 1) - 0.06);
    else {
      p.y -= 0.26 * R * exp(-pow(p.x / (0.26 * R), 2)) * smoothstep(0.7, 1.05, p.y / R);
      p.x *= 1 - 0.1 * smoothstep(0.4, 1, p.y / R);
    }
  }});
  const auto at = [&](double q, double r, double y) { return Vec3(cos(q) * r * R, y * R, sin(q) * r * R).applyMatrix4(m); };
  const auto dir = [&](double x, double y, double z) { return Vec3(x, y, z).transformDirection(m); };
  for (const double y : {0.17, 0.26}) sweep(k.sink("band"), filled(28, [&](int i) { return at((double(i) / 28) * TAU, 1.035, y); }), 0.055 * R, sk, {.closed = true, .cols = 6, .up = dir(0, 1, 0)});
  // the feather in the cord, on the left
  const Vec3 q0 = at(-0.35, 1.07, 0.16), w = dir(0.28, 1, -0.75), side = dir(1, 0, 0.1);
  const List<Vec3> line{q0, q0.clone().addScaledVector(w, R * 0.7), q0.clone().addScaledVector(w, R * 1.35).addScaledVector(dir(0, 0, -1), R * 0.4)};
  const Curve f = curve(line);
  sweep(k.sink("vane"), run(line, 8), [&](double v) { return R * (0.035 - 0.02 * v); }, sk, {.cols = 6, .caps = true});
  for (int i = 0; i < 15; i++) for (const int s : {1, -1}) {
    const double v = 0.24 + 0.72 * (double(i) / 14);
    const Vec3 p = f(v), t = f(min(1.0, v + 0.04)).sub(f(v - 0.04)).normalize(), o = side.clone().cross(t).multiplyScalar(s);
    k.lock(p, t.clone().addScaledVector(o, 0.75), {.len = R * (0.34 - 0.13 * v), .wide = R * 0.062, .thick = 0.25, .flat = side.clone().cross(t), .skin = sk, .points = 3, .sink = i > 10 || i % 5 == 4 ? "vane" : "feather", .belly = 0.4});
  }
  chin(k, "strap", 0.0048 * hs, 0.002 * hs);
}

void ribbons(Kit& k) {
  const HeadLine& head = headOf(k);
  const double hs = head.hs;
  const Skin sk = k.on("Head");
  const LeftHorn* horn = k.kept.find<LeftHorn>();
  k.sides([&](int s) {
    const auto M = [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); };
    if (!horn) {
      const V3& e = head.ear[0];
      const Vec3 p = v3(head.h(e[0] * s, e[1] + 0.02, e[2] + 0.004)), n = Vec3(0.8 * s, 0.35, 0.75).normalize();
      const Onto on = k.flesh.onto(p);
      bow(k, "ribbon", on.p.clone().addScaledVector(n, 0.004 * hs), n, across(n).x, 0.048 * hs, sk, 1.7);
      return;
    }
    const List<HornRow>& line = horn->rows;
    const int L = static_cast<int>(line.size()) - 1;
    const auto at = [&](double u) -> const HornRow& { return line[static_cast<int>(round(clamp(u, 0, 1) * L))]; };
    const auto band = [&](std::string_view ch, double u, double wide, double fat = 1) {
      const HornRow& q = at(u);
      sweep(k.sink(ch), mapped(hoop(14, q.p, q.x, q.r[0] * fat, q.f, q.r[1] * fat), M), Girth(wide, 0.0022 * hs * fat), sk, {.closed = true, .cols = 6, .up = M(q.t)});
    };
    double long_ = 0;
    for (int i = 1; i <= L; i++) long_ += line[i].p.distanceTo(line[i - 1].p);
    const double w = min(0.0085 * hs, long_ * 0.045), step = (w * 2.05) / long_;
    for (int i = 0; i < 7; i++) band(i % 2 ? "ribbon2" : "ribbon", 0.17 + step * i, w * 1.02, 1.12);
    const HornRow& b = at(0.17 + step * 7);
    const Vec3 t0 = M(b.t);
    Vec3 out(0.75 * s, 0.1, 0.65);
    out.addScaledVector(t0, -out.dot(t0)).normalize();
    band("ribbon", 0.17 + step * 7, w * 0.8, 1.2);
    bow(k, "ribbon", M(b.p).addScaledVector(out, max(b.r[0], b.r[1]) * 0.95), out, across(out).x, max(0.026, min(0.038, long_ * 0.16)) * hs, sk, 1.9);
    const auto thick = [&](double u) { const HornRow& q = at(u); return max(q.r[0], q.r[1]); };
    sweep(k.sink("metal"), {M(at(0.86).p), M(at(0.9).p), M(at(0.95).p), M(at(1).p)}, [&](double f) { return thick(0.86 + 0.14 * f) * 1.02 + 0.002 * hs; }, sk, {.cols = 10, .caps = true});
    band("metal", 0.86, 0.003 * hs, 1.2);
    k.bead("metal", M(at(1).p), max(0.008 * hs, thick(1) * 1.7), sk, {.rows = 7, .cols = 10});
  });
}

/** Made boxier or leaner: each way of a unit ball to a power. */
void squared(Vec3& q, double e) { for (int a = 0; a < 3; a++) q[a] = sign(q[a]) * pow(abs(q[a]), e); }
void pack(Kit& k) {
  const Anchor &at = k.need("girth"), &sad = k.need("saddle");
  const Vec3 mid = at.at, up(0, 1, 0);
  const double r = min(at.r, 0.28 * sad.at.y), t = r * 0.05, z0 = sad.at.z + r * 0.25;
  const Skin body = k.on("Body");
  const auto top = [&](double z) { return k.flesh.hit({0, mid.y, z}, {0, 1, 0}, 2, true).value_or(sad.at); };
  const auto side = [&](double y, double z, int s) { return k.flesh.hit({0, y, z}, {double(s), 0, 0}, 2, true).value_or(Vec3(s * r, y, z)); };
  const Vec3 T = top(z0);
  k.cover("pad", spineLine(k, 0.22, 0.98), {.reach = min(at.r * 1.75, 0.42 * sad.at.y), .off = 0.006, .thick = t, .rows = 12, .hem = "hem"});
  for (const double dz : {0.42, -0.62}) {
    const RingPoint b = roundAt(k.strap("strap", {0, mid.y, z0 + dz * r}, {0, 0, 1}, {.wide = r * 0.17, .thick = t * 0.8, .off = 0.0055 + t * 1.3}), 0.36);
    buckle(k, "metal", b, r * 0.21, up, k.trunkAt(b.p));
  }
  // a strap round the breast keeps it from sliding back
  const V3 br = k.j("LeftUpperArm");
  List<Vec3> left, right;
  for (const RingPoint& q : k.ring({0, br[1] + 0.01, (z0 + br[2]) / 2}, {0, 1, 0.12}, 40, t * 0.8, true)) if (q.p.z > z0 + r * 0.45) (q.p.x > 0.002 ? left : right).push_back(q.p);
  std::stable_sort(left.begin(), left.end(), [](const Vec3& p, const Vec3& q) { return p.z < q.z; });
  std::stable_sort(right.begin(), right.end(), [](const Vec3& p, const Vec3& q) { return p.z > q.z; });
  k.cord("strap", listOf<Vec3>(left, right), Girth(t * 0.45, r * 0.08), k.trunkAt, {.cols = 6});
  // two crosses of wood, joined by a board on either side
  for (const double dz : {0.46, -0.46}) for (const int s : {1, -1}) {
    const Vec3 q = top(z0 + dz * r), lo = side(q.y - r * 0.5, q.z, s).add(Vec3(s * t * 2.2, 0, 0)), hi = q.clone().add(Vec3(-s * r * 0.27, r * 0.42, s * r * 0.045));
    k.cord("wood", {lo, lo.clone().lerp(hi, 0.5).add(Vec3(s * r * 0.11, r * 0.1, 0)), hi}, Girth(r * 0.055, r * 0.085), body, {.cols = 8, .up = {double(s), 0.6, 0}});
    k.bead("metal", q.clone().add(Vec3(0, r * 0.21, r * 0.12)), r * 0.035, body, {.rows = 4, .cols = 7});
  }
  for (const int s : {1, -1}) {
    const double x = side(T.y - r * 0.42, z0, s).x + s * t * 3;
    const Vec3 out = Vec3(s, 0.35, 0).normalize();
    k.cord("wood", {{x, T.y - r * 0.36, z0 - r * 0.72}, {x, T.y - r * 0.36, z0 + r * 0.72}}, Girth(r * 0.05, r * 0.13), body, {.cols = 8, .up = out});
    // the bag: full, with a flap over it, two straps and a sewn bottom
    const double w = r * 0.34, hi = r * 0.62, lo = r * 0.66;
    const Vec3 c(side(T.y - r * 0.95, z0, s).x + s * (w + t * 1.6), T.y - r * 0.98, z0);
    k.bead("bag", c, {w, hi, lo}, body, {.rows = 14, .cols = 22, .warp = [](Vec3& q) {
      squared(q, 0.6);
      const double b = 1 + 0.1 * max(0.0, -q.y);
      q.x *= b;
      q.z *= 0.96 + 0.05 * sin(q.y * 5);
    }});
    k.bead("trim", c.clone().add(Vec3(0, -hi * 0.7, 0)), {w * 1.06, hi * 0.36, lo * 1.02}, body, {.rows = 9, .cols = 22, .warp = [](Vec3& q) { squared(q, 0.55); }});
    k.bead("bag", c.clone().add(Vec3(s * w * 0.12, hi * 0.52, 0)), {w * 1.08, hi * 0.56, lo * 1.07}, body, {.rows = 10, .cols = 22, .warp = [](Vec3& q) { squared(q, 0.5); }});
    for (const double dz : {-0.5, 0.5}) {
      const auto e = [&](double yy, double xx) { return Vec3(c.x + s * w * xx, c.y + hi * yy, z0 + dz * lo); };
      k.cord("strap", {e(1.12, -0.5), e(1.12, 0.5), e(0.9, 1.16), e(0.3, 1.27), e(-0.1, 1.2), e(-0.5, 1.14)}, Girth(t * 0.4, r * 0.06), body, {.cols = 6, .up = out});
      buckle(k, "metal", {e(0.02, 1.27), Vec3(s, 0, 0)}, r * 0.17, up, body);
    }
    k.cord("strap", {{x, T.y - r * 0.36, z0}, {c.x, c.y + hi * 1.06, z0}}, Girth(t * 0.4, r * 0.07), body, {.cols = 6, .up = up});
  }
  // the roll lies between the crosses
  const double R = r * 0.25;
  const Vec3 a(0, T.y + r * 0.2 + R, z0);
  const int n = 4;
  for (const int e : {-1, 1}) {
    sweep(k.sink("roll"), filled(40, [&](int i) -> Vec3 {
      const double q = (double(i) / 39) * TAU * n, rr = R * lerp(0.16, 0.95, double(i) / 39);
      return a.clone().add(Vec3(e * r * 0.74, sin(q) * rr, cos(q) * rr));
    }), R * 0.1, body, {.cols = 5, .up = {1, 0, 0}});
  }
  static const List<V2> PROFILE{{0.001, -0.7}, {0.93, -0.7}, {1, -0.66}, {0.97, -0.3}, {1.02, 0}, {0.97, 0.3}, {1, 0.66}, {0.93, 0.7}, {0.001, 0.7}};
  lathe(k.sink("roll"), mapped(PROFILE, [&](const V2& p) { return V2{p[0] * R, p[1] * r}; }), Mat4().makeRotationZ(PI / 2).setPosition(a), body, {.cols = 18});
  for (const double e : {-0.4, 0.4}) {
    const Vec3 o(e * r, a.y, a.z);
    sweep(k.sink("strap"), filled(16, [&](int i) -> Vec3 { const double q = (double(i) / 16) * TAU; return o.clone().add(Vec3(0, sin(q) * R * 1.03, cos(q) * R * 1.03)); }), Girth(r * 0.05, t * 0.4), body, {.closed = true, .cols = 6, .up = {1, 0, 0}});
    buckle(k, "metal", {o.clone().add(Vec3(0, R * 0.75, R * 0.8)), Vec3(0, 0.7, 0.7)}, r * 0.13, Vec3(0, 0.7, -0.7), body);
  }
}

void blanket(Kit& k) {
  const Anchor& at = k.need("girth");
  const double high = k.need("saddle").at.y, r = min(at.r, 0.3 * high), t = r * 0.05;
  const int rows = 22, cols = 26, mid = cols / 2;
  const double* wool = k.traits.body.find("wool");
  const Vec3 centre = at.at;
  const auto out = k.cover("cloth", spineLine(k, wool && *wool > 0.3 && k.opt("coat") != "hair" ? -0.12 : 0.2, 0.98), {.reach = min(at.r * 1.95, 0.55 * high), .off = 0.0065, .thick = t, .rows = rows, .cols = cols, .hem = "hem"});
  const auto nor = [&](int i, int j) -> Vec3 {
    const Vec3 over = out[i][min(cols, j + 1)].clone().sub(out[i][max(0, j - 1)]);
    Vec3 n = out[min(rows, i + 1)][j].clone().sub(out[max(0, i - 1)][j]).cross(over).normalize();
    return n.dot(Vec3(out[i][j].x, 0.05, 0)) < 0 ? n.negate() : n;
  };
  const auto lift = [&](int i, int j, double l) -> Vec3 { return out[i][j].clone().addScaledVector(nor(i, j), t * l); };
  for (const int s : {1, -1}) {
    const auto c = [&](int m) { return mid + s * m; };
    const auto stripe = [&](std::string_view ch, int j, const Girth& g) { sweep(k.sink(ch), filled(rows - 1, [&](int i) { return lift(i + 1, c(j), 0.05); }), g, k.trunkAt, {.cols = 6, .caps = true, .up = Vec3(s, 0.4, 0).normalize()}); };
    stripe("border", mid - 2, {t * 0.45, r * 0.1});
    stripe("hem", mid - 4, {t * 0.4, r * 0.022});
    stripe("border", 2, {t * 0.45, r * 0.05});
    for (int i = 3; i < rows - 1; i += 4) {
      const Vec3 p = lift(i, c(mid - 7), 0.1), n = nor(i, c(mid - 7));
      const Across w = across(n);
      for (const double f : {1.0, 0.45}) {
        const Vec3 q = p.clone().addScaledVector(n, t * (f < 1 ? 0.75 : 0.45));
        const auto corner = [&](double a, double b) -> Vec3 { return q.clone().addScaledVector(w.x, a * f * r * 0.17).addScaledVector(w.y, b * f * r * 0.17); };
        quad(k, f < 1 ? "border" : "diamond", {corner(-1, 0), corner(0, -1.25), corner(1, 0), corner(0, 1.25)});
      }
    }
    for (int i = 0; i <= rows; i += 2) pompon(k, i % 4 ? "pompon2" : "pompon", out[i][c(mid)].clone().add(Vec3(0, -r * 0.055, 0)), r * 0.075, k.trunkAt(out[i][c(mid)]), i);
    for (const int i : {0, rows}) tassel(k, "pompon2", out[i][c(mid)].clone().add(Vec3(0, -r * 0.1, 0)), r * 0.3, k.trunkAt(out[i][c(mid)]));
  }
  const auto st = k.strap("strap", centre, {0, 0, 1}, {.wide = r * 0.17, .thick = t * 0.8, .off = 0.006 + t * 1.3, .arc = V2{112, 248}});
  for (const double f : {0.08, 0.92}) {
    const RingPoint& b = st[static_cast<int>(round(f * static_cast<double>(st.size() - 1)))];
    ball(k.sink("metal"), facing(b.p, b.n, {r * 0.085, r * 0.085, t * 0.5}), k.trunkAt(b.p), {.rows = 6, .cols = 12});
  }
}

void tailbow(Kit& k) {
  const Anchor& a = k.need("tail");
  const Skin sk = k.on(a.bone);
  const auto q = loop(k, a.at, a.ahead, 14, 0.002, 1.25);
  double r = 0;
  for (const RingPoint& e : q) r += e.p.distanceTo(a.at);
  r /= 14;
  sweep(k.sink("ribbon"), pointsOf(q), Girth(max(0.008, r * 0.3), 0.0028), sk, {.closed = true, .cols = 6, .up = a.ahead});
  // (on the side of it that is seen from behind, whether it stands up or hangs)
  Vec3 n(0, -a.ahead.z, a.ahead.y);
  if (n.z > 0) n.negate();
  n.normalize();
  const Vec3 face = n.clone().lerp(Vec3(0, 0, -1), 0.6).normalize();
  const RingPoint* back = &q[0];
  for (const RingPoint& e : q) if (e.n.dot(n) > back->n.dot(n)) back = &e;
  const double size = 0.04 + r * 0.5;
  bow(k, "ribbon", back->p, face, Vec3(1, 0, 0), size, sk, 1.4);
  k.bead("metal", back->p.clone().addScaledVector(face, size * 0.26).add(Vec3(0, -size * 0.34, 0)), size * 0.17, sk, {.rows = 8, .cols = 12});
  const auto slit = [&](int s) -> Vec3 { return back->p.clone().addScaledVector(face, size * (0.26 + (s ? 0.1 : 0.175))).add(Vec3(s * size * 0.13, -size * 0.36, 0)); };
  k.cord("metal", {slit(-1), slit(0), slit(1)}, size * 0.025, sk, {.cols = 5});
}

List<WearDef> wardrobe() {
  const List<Str> both{"sheep", "goat"}, goats{"goat", "sheep"}, sheep{"sheep"};
  return {
    {.id = "sheep-bell", .label = "Sheep bell", .about = "A beaten bell with its clapper on a stitched strap.", .slot = "neck",
     .channels = {{"strap", {"leather", "#6b3d24"}}, {"stitch", {"cloth", "#e3c68c"}}, {"metal", {"metal", "#c9a24e"}}, {"clapper", {"metal", "#5d564c"}}}, .for_ = both, .build = bell},
    {.id = "sheep-wreath", .label = "Flower wreath", .about = "Daisies, poppies and cornflowers wound round the brow.", .slot = "head",
     .channels = {{"stem", {"braid", "#5f7a3a"}}, {"leaf", {"cloth", "#6f9440"}}, {"daisy", {"cloth", "#f6f1e2"}}, {"poppy", {"cloth", "#d8412f"}}, {"corn", {"cloth", "#5573c8"}}, {"heart", {"knit", "#eab832"}}}, .for_ = both, .build = wreath},
    {.id = "sheep-scarf", .label = "Knitted scarf", .about = "Two turns round the neck and two fringed ends, knitted out of its own wool.", .slot = "neck",
     .channels = {{"knit", {"knit", "#b8473a"}}, {"stripe", {"knit", "#f0e2c0"}}}, .for_ = both, .build = scarf},
    {.id = "sheep-legwarmers", .label = "Leg warmers", .about = "Ribbed, a little too long, and sliding down on all four legs.", .slot = "feet",
     .channels = {{"knit", {"knit", "#d9843b"}}, {"cuff", {"knit", "#f0e2c0"}}}, .for_ = both, .build = legwarmers},
    {.id = "sheep-wolfmask", .label = "Wolf mask", .about = "A felt wolf's face on an elastic. It fools nobody.", .slot = "face",
     .channels = {{"felt", {"felt", "#7b7f88"}}, {"pale", {"felt", "#d8d4c8"}}, {"hem", {"cloth", "#3f424b"}}, {"eye", {"plastic", "#f0c03a"}}, {"dark", {"rubber", "#241f22"}}, {"tooth", {"plastic", "#f7f1df"}}, {"cord", {"braid", "#3f424b"}}}, .for_ = sheep, .build = wolfmask},
    {.id = "sheep-wolfpelt", .label = "Wolf's clothing", .about = "A shaggy grey pelt with paws, a brush and a head with buttons for eyes, tied on over the wool.", .slot = "body",
     .channels = {{"hide", {"fur", "#777982"}}, {"fur", {"fur", "#92949c"}}, {"pale", {"fur", "#d3cdbf"}}, {"button", {"plastic", "#e2ad35"}}, {"dark", {"rubber", "#2a2529"}}, {"cord", {"braid", "#8a5a34"}}, {"claw", {"plastic", "#efe6cf"}}}, .for_ = sheep, .build = wolfpelt},
    {.id = "goat-hat", .label = "Shepherd's hat", .about = "An old felt hat with a cord, a feather and a chin strap.", .slot = "head",
     .channels = {{"felt", {"felt", "#6b5a41"}}, {"band", {"braid", "#a8402f"}}, {"feather", {"cloth", "#4f7f8f"}}, {"vane", {"cloth", "#e9dfc4"}}, {"strap", {"leather", "#4a3020"}}}, .for_ = both, .build = hat},
    {.id = "goat-ribbons", .label = "Fair-day ribbons", .about = "Horns wound in two colours, with a bow at the root and a brass cap on the tip; bows at the ears for one without horns.", .slot = "head",
     .channels = {{"ribbon", {"cloth", "#c2332d"}}, {"ribbon2", {"cloth", "#f3ead4"}}, {"metal", {"metal", "#d3a944"}}}, .for_ = both, .build = ribbons},
    {.id = "goat-pack", .label = "Pack saddle", .about = "A wooden sawbuck on a pad with two canvas bags, a blanket roll and a breast strap.", .slot = "back",
     .channels = {{"pad", {"check", "#4f6f63"}}, {"hem", {"cloth", "#e3d3ae"}}, {"wood", {"straw", "#9a6b3a"}}, {"bag", {"denim", "#a98d5c"}}, {"trim", {"leather", "#6a4128"}}, {"strap", {"leather", "#4e3020"}}, {"metal", {"metal", "#c0b8a6"}}, {"roll", {"stripe", "#a8443a"}}}, .for_ = goats, .build = pack},
    {.id = "goat-blanket", .label = "Festival blanket", .about = "Woven in stripes with a row of diamonds, a border, and pompons all along its edge.", .slot = "body",
     .channels = {{"cloth", {"stripe", "#b23a35"}}, {"border", {"cloth", "#2f5f73"}}, {"hem", {"braid", "#e6b23c"}}, {"diamond", {"cloth", "#f0dfb2"}}, {"pompon", {"knit", "#e6b23c"}}, {"pompon2", {"knit", "#3f8a7a"}}, {"strap", {"braid", "#2f5f73"}}, {"metal", {"metal", "#d3a944"}}}, .for_ = goats, .build = blanket},
    {.id = "goat-tailbow", .label = "Tail bow", .about = "A wide ribbon tied round the tail, with a small bell in it.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#3f7fae"}}, {"metal", {"metal", "#d3a944"}}}, .for_ = goats, .build = tailbow},
  };
}

}  // namespace

}  // namespace fx::animals::caprines

namespace fx {
void bring_animals_caprines() { animals::registerWear(animals::caprines::wardrobe()); }
}  // namespace fx
