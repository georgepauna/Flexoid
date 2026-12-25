#include "longnecks.h"

#include <mutex>

#include "../core/prims.h"
#include "gait.h"

namespace fx::animals::longnecks {

using namespace quadruped_clips;

HeadFrame headFrame(const V3& j, double size, double slope) { return {j, size, sin(slope * DEG), cos(slope * DEG)}; }
Body& bodyOf(const Skel& s) { return *s.kept.find<Body>(); }
Skel longneck(const QuadJoints& J, const Build& o) {
  QuadJoints q = shaped(J, {.legs = o.legs, .trunk = o.trunk, .neck = o.neck, .tail = o.tail, .head = o.head, .wide = o.wide});
  const HeadFrame h = headFrame({0, q.head[0], q.head[1]}, o.head, o.slope);
  const V3 jaw = h(o.jaw);
  q.jaw = {jaw[1], jaw[2]}, q.eye = h(o.eye), q.ear = mapped(o.ear, h);
  Skel s = quadruped(q);
  const auto tongue = [](size_t i) { return i ? "Tongue" + std::to_string(i + 1) : Str("Tongue"); };
  for (size_t i = 0; i < o.tongue.size(); i++) s.bone(tongue(i), i ? tongue(i - 1) : Str("Jaw"), h(o.tongue[i]));
  const List<Vec3> chain = mapped(listOf<Str>(s.roles.neck, "Head"), [&](const Str& n) { return s.where(n); });
  Body b{.h = h, .hs = o.head, .slope = o.slope, .lips = h(o.lips), .ear = q.ear, .face = o.lips[2], .breast = q.fore.elbow[0], .belly = q.hind.knee[0]};
  for (size_t i = 0; i + 1 < chain.size(); i++) {
    const Vec3 way = chain[i + 1].clone().sub(chain[i]);
    b.rest.push_back(atan2(way.y, way.z) / DEG), b.long_.push_back(way.length());
  }
  s.kept.set<Body>(std::move(b));
  return s;
}
void measure(Kit& k) {
  Body& b = bodyOf(k.skel);
  const auto low = [&](double z, double y) { const auto p = k.flesh.hit({0, y, z}, {0, -1, 0}, 1, true); return p ? p->y : y - 0.15; };
  const V3 el = k.j("LeftForearm"), kn = k.j("LeftShin");
  b.breast = low(el[2] + 0.02, k.j("Chest")[1] - 0.03);
  b.belly = low(kn[2] - 0.02, k.j("Loin")[1] - 0.04);
}

namespace {
struct Remembered { Str id; Rec<double> body; Rec<Str> options; double toon; std::shared_ptr<const void> what; };
std::mutex remembering;
List<Remembered>& remembered() { static List<Remembered> all; return all; }
Remembered* ofTraits(std::string_view id, const Traits& t) {
  for (Remembered& r : remembered()) if (r.id == id && r.toon == t.toon && r.body == t.body && r.options == t.options) return &r;
  return nullptr;
}
}  // namespace
void keepBy(std::string_view id, const Traits& t, std::shared_ptr<const void> v) {
  const std::lock_guard one(remembering);
  if (Remembered* r = ofTraits(id, t)) return void(r->what = std::move(v));
  List<Remembered>& all = remembered();
  all.push_back({Str(id), t.body, t.options, t.toon, std::move(v)});
  if (all.size() > 60) all.erase(all.begin());
}
std::shared_ptr<const void> keptBy(std::string_view id, const Traits& t) {
  const std::lock_guard one(remembering);
  const Remembered* r = ofTraits(id, t);
  return r ? r->what : nullptr;
}

// ---- cells over the skin -----------------------------------------------------------------------------------------------------------------------
List<Strewn> strewn(Kit& k, const Fn<double(double x, double y, double z, std::string_view part)>& gap) {
  List<Strewn> out;
  for (const Prim* form : k.flesh.forms) {
    const Prim& q = *form;
    if (q.n < 2) continue;
    const Doubles& d = q.d;
    // (a place on its middle line, the ways to its side, up and down there, and how wide it is that way)
    const auto at = [&](double s) {
      int i = 0;
      while (i < q.n - 2 && s > d[(i + 1) * NODE + 12]) i++;
      const int o = i * NODE, m = o + NODE;
      const double t = clamp((s - d[o + 12]) / either(d[o + 13], 1), 0, 1);
      std::array<double, 12> n;
      for (int c = 0; c < 12; c++) n[c] = lerp(d[o + c], d[m + c], t);
      return n;
    };
    double s = 0;
    for (int row = 0; s <= q.length; row++) {
      const auto n = at(s);
      const double g = gap(n[0], n[1], n[2], q.part);
      if (g <= 0) { s += 0.02; continue; }
      const double step = g * 0.3;
      const int m = static_cast<int>(max(5.0, ceil((TAU * ((n[9] + (n[10] + n[11]) / 2) / 2)) / step)));
      for (int j = 0; j < m; j++) {
        const double a = (TAU * (j + 0.5 * (row % 2))) / m, c = cos(a) * n[9], v = sin(a), u = v * (v > 0 ? n[10] : n[11]);
        const V3 p{n[0] + n[3] * c + n[6] * u, n[1] + n[4] * c + n[7] * u, n[2] + n[5] * c + n[8] * u};
        const double f = k.flesh.at(p[0], p[1], p[2]);
        if (f > -0.014) out.push_back({p, gap(p[0], p[1], p[2], q.part)});
      }
      s += step;
    }
  }
  return out;
}

namespace {
/** `x ** 2`: the same bits as `pow` gives, asked for at every pixel of a coat. */
double sq(double x) { return x * x; }
double squared(const V3& q, double x, double y, double z) { return sq(q[0] - x) + sq(q[1] - y) + sq(q[2] - z); }
}  // namespace
Net::Net(const List<Strewn>& places, double seed, int even) {
  double most = 0.03;
  for (const Strewn& q : places) most = max(most, q.gap);
  side = most * 1.05;
  List<std::pair<double, int>> order;
  for (int i = 0; i < int(places.size()); i++) if (places[i].gap > 0) order.push_back({hash(i * 1.31 + seed * 7.7), i});
  std::stable_sort(order.begin(), order.end(), [](const auto& a, const auto& b) { return a.first < b.first; });
  V3 hi{-9, -9, -9};
  for (const Strewn& q : places) for (int c = 0; c < 3; c++) lo[c] = min(lo[c], q.p[c] - 0.06), hi[c] = max(hi[c], q.p[c] + 0.06);
  for (int c = 0; c < 3; c++) n[c] = static_cast<int>(max(1.0, ceil((hi[c] - lo[c]) / side)));
  grid.resize(size_t(n[0]) * n[1] * n[2]);
  for (const auto& e : order) { const Strewn& q = places[e.second]; if (!close(q.p, q.gap * 0.86)) put(q.p, q.gap); }
  // (each moved into the middle of its own places: the cells come out of about one size and with straight sides)
  for (int pass = 0; pass < even; pass++) {
    List<V4> sum(at.size(), V4{});
    for (const Strewn& q : places) {
      if (q.gap <= 0) continue;
      const int i = nearest(q.p[0], q.p[1], q.p[2]);
      if (i >= 0) sum[i][0] += q.p[0], sum[i][1] += q.p[1], sum[i][2] += q.p[2], sum[i][3]++;
    }
    List<V3> moved = at;
    for (size_t i = 0; i < moved.size(); i++) if (sum[i][3]) for (int c = 0; c < 3; c++) moved[i][c] = lerp(at[i][c], sum[i][c] / sum[i][3], 0.8);
    const Doubles gaps = gap;
    for (List<int>& g : grid) g.clear();
    at.clear(), gap.clear();
    for (size_t i = 0; i < moved.size(); i++) put(moved[i], gaps[i]);
  }
}
void Net::put(const V3& p, double gap) {
  std::array<int, 3> i;
  for (int c = 0; c < 3; c++) i[c] = static_cast<int>(clamp(floor((p[c] - lo[c]) / side), 0, n[c] - 1));
  grid[i[0] + n[0] * (i[1] + n[1] * i[2])].push_back(size());
  at.push_back(p);
  this->gap.push_back(gap);
}
/** Whatever is in the box a place is in and in those beside it, until `f` says that it is enough. */
template <class F> void Net::each(double x, double y, double z, F f) const {
  const double i = floor((x - lo[0]) / side), j = floor((y - lo[1]) / side), k = floor((z - lo[2]) / side);
  if (!(i >= -1 && j >= -1 && k >= -1 && i <= n[0] && j <= n[1] && k <= n[2])) return;
  for (int c = max(0, int(k) - 1); c <= int(k) + 1 && c < n[2]; c++)
    for (int b = max(0, int(j) - 1); b <= int(j) + 1 && b < n[1]; b++)
      for (int a = max(0, int(i) - 1); a <= int(i) + 1 && a < n[0]; a++)
        for (const int e : grid[a + n[0] * (b + n[1] * c)]) if (f(e)) return;
}
bool Net::close(const V3& p, double gap) const {
  bool is = false;
  each(p[0], p[1], p[2], [&](int i) { const V3& q = at[i]; return is = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < gap; });
  return is;
}
int Net::nearest(double x, double y, double z) const {
  double best = INF;
  int is = -1;
  each(x, y, z, [&](int i) { const double d = squared(at[i], x, y, z); if (d < best) best = d, is = i; return false; });
  return is;
}
Opt<Cell> Net::on(double x, double y, double z) const {
  double best = INF, edge = INF;
  int m = -1;
  each(x, y, z, [&](int e) { const double d = squared(at[e], x, y, z); if (d < best) best = d, m = e; return false; });
  if (m < 0) return std::nullopt;
  const V3& p = at[m];
  each(x, y, z, [&](int e) {
    if (e == m) return false;
    const V3& q = at[e];
    const double d = squared(q, x, y, z), l = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), v = (d - best) / either(2 * l, 1);
    if (v < edge) edge = v;
    return false;
  });
  return Cell{.d = sqrt(best), .edge = edge, .id = hash(m * 3.7 + 1), .x = p[0] - x, .y = p[1] - y, .z = p[2] - z, .gap = gap[m]};
}

// ---- legs --------------------------------------------------------------------------------------------------------------------------------------
void legs(Kit& k, const LegsOptions& o) {
  Flesh& f = k.flesh;
  const double w = o.arm, g = o.thigh, t = o.thin, n = o.knee, wl = o.wool, to = o.to, high = o.high, fo = o.foot;
  const auto J = [&](const char* b) { return k.j(Str("Left") + b); };
  // (built coarse, a leg this thin falls between the cells: there it is thicker, and the cells across it finer)
  const double cell = f.cell / k.detail;
  const bool coarse = k.detail < 0.8;
  const auto R = [&](double x, double z) -> V2 { return coarse ? V2{max(x, cell * 0.5), max(z, cell * 0.72)} : V2{x, z}; };
  const auto W = [&](double v) { return wl * (1 - smoothstep(to - 0.12, to + 0.1, v)); };
  if (coarse) for (const double x : {J("Paw")[0], J("Toe")[0]}) for (const int s : {1, -1}) f.finer('x', x * s - 0.025, x * s + 0.025, 1.6);
  const auto mid = [](const V3& a, const V3& b, double v, double z = 0) -> V3 { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + z}; };
  f.both([&] {
    const V3 sh = J("UpperArm"), el = J("Forearm"), wr = J("Hand"), ba = J("Paw"), hp = J("Thigh"), kn = J("Shin"), ho = J("Foot"), bt = J("Toe");
    f.limb("fore", 0.05, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.78, sh[1] + high, sh[2] - 0.55 * high}, {0.036 * w + wl * 0.5, 0.075 * w + wl * 0.5}},
        {{sh[0] * 0.98, sh[1] + 0.0, sh[2] - 0.03}, {0.052 * w + wl, 0.076 * w + wl}},
        {{el[0], el[1] + 0.015, el[2] + 0.012}, {0.042 * w + W(0.1), 0.057 * w + W(0.1)}},
        {mid(el, wr, 0.38, 0.006), R(0.03 * t + W(0.38), 0.037 * t + W(0.38))},
        {mid(el, wr, 0.8, 0.001), R(0.0215 * t + W(0.8), 0.0245 * t + W(0.8))},
        {{wr[0], wr[1] + 0.012, wr[2] + 0.004}, R(0.0225 * t + 0.0085 * n + W(0.95), 0.025 * t + 0.0085 * n + W(0.95))},
        {{wr[0], wr[1] - 0.016, wr[2] + 0.003}, R(0.021 * t + 0.0075 * n + W(1.05), 0.0225 * t + 0.0075 * n + W(1.05))},
        {mid(wr, ba, 0.28), R(0.0175 * t, 0.0205 * t)},
        {mid(wr, ba, 0.66), R(0.0165 * t, 0.0195 * t)},
        {{ba[0], ba[1] + 0.022, ba[2] - 0.004}, R((0.0195 * t + 0.0045 * n) * lerp(1, fo, 0.3), (0.022 * t + 0.0045 * n) * lerp(1, fo, 0.3))},
        {{ba[0], ba[1] - 0.012, ba[2] + 0.008}, R(0.02 * t * lerp(1, fo, 0.7), 0.022 * t * lerp(1, fo, 0.7))},
        {{ba[0], 0.031, ba[2] + 0.018}, R(0.0215 * t * fo, 0.0235 * t * fo)},
      }, .k = 0.018});
      if (o.pad) o.pad(ba, "LeftPaw");
    });
    f.limb("hind", 0.055, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.75, hp[1] + 0.045, hp[2] + 0.005}, {0.058 * g + wl * 0.5, 0.092 * g + wl * 0.5}},
        {mid(hp, kn, 0.45, -0.02), {0.058 * g + wl, 0.09 * g + wl}},
        {{kn[0], kn[1] + 0.005, kn[2] - 0.028}, {0.042 * g + W(0.1), 0.06 * g + W(0.1)}},
        {mid(kn, ho, 0.45, -0.006), R(0.0275 * t + W(0.5), 0.038 * t + W(0.5))},
        {mid(kn, ho, 0.82, 0.003), R(0.02 * t + W(0.85), 0.0265 * t + W(0.85))},
        {{ho[0], ho[1] - 0.006, ho[2] + 0.006}, R(0.0205 * t + 0.005 * n + W(1.02), 0.027 * t + 0.005 * n + W(1.02))},
        {mid(ho, bt, 0.28, 0.003), R(0.0175 * t, 0.0215 * t)},
        {mid(ho, bt, 0.66), R(0.0165 * t, 0.0195 * t)},
        {{bt[0], bt[1] + 0.022, bt[2] - 0.004}, R((0.0195 * t + 0.0045 * n) * lerp(1, fo, 0.3), (0.022 * t + 0.0045 * n) * lerp(1, fo, 0.3))},
        {{bt[0], bt[1] - 0.012, bt[2] + 0.008}, R(0.02 * t * lerp(1, fo, 0.7), 0.022 * t * lerp(1, fo, 0.7))},
        {{bt[0], 0.031, bt[2] + 0.018}, R(0.0215 * t * fo, 0.0235 * t * fo)},
      }, .k = 0.018});
      // the point of the hock and the tendon up from it
      f.ball({.part = "hindleg", .bone = "LeftFoot", .at = {ho[0], ho[1] + 0.02, ho[2] - 0.02 * t - 0.004}, .r = {0.0125 * t, 0.032, 0.0135 * t}, .k = 0.02, .turn = {18, 0, 0}});
      if (o.pad) o.pad(bt, "LeftToe");
    });
    // the edges of the shoulder and the thigh, and the fold of the flank
    f.crease({{sh[0] + 0.01, sh[1] + 0.22, sh[2] - 0.13}, {sh[0] + 0.04, sh[1] + 0.08, sh[2] - 0.125}, {el[0] + 0.05, el[1] + 0.05, el[2] - 0.055}}, 0.015, 0.0085);
    f.crease({{sh[0] - 0.01, sh[1] + 0.2, sh[2] - 0.01}, {sh[0] + 0.03, sh[1] + 0.08, sh[2] + 0.025}, {sh[0] + 0.02, sh[1], sh[2] + 0.045}}, 0.014, -0.006);
    f.crease({{hp[0] + 0.02, hp[1] + 0.07, hp[2] + 0.115}, {hp[0] + 0.05, hp[1] - 0.05, hp[2] + 0.115}, {kn[0] + 0.04, kn[1] + 0.01, kn[2] + 0.035}}, 0.015, 0.0085);
  });
  f.finer('y', 0, 0.06, 1.35);
}

void tongue(Kit& k, const List<V3>& pts, const V2& r) {
  const Curve c = curve(pts);
  sweep(k.sink("tongue"), filled(33, [&](int i) { return c(double(i) / 32); }), [&](double f) { const double w = sqrt(1 - smoothstep(0.72, 1.12, f)); return Girth(r[0] * (0.5 + 0.5 * w), r[1] * w); }, k.chain({"Tongue", "Tongue2", "Tongue3", "Tongue4"}), {.cols = 8, .caps = true});
}

// ---- a long neck and where it goes ------------------------------------------------------------------------------------------------------------
namespace {
const Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
Quat about(const Vec3& axis, double angle) { Quat q; q.setFromAxisAngle(axis, angle); return q; }
/** The turn of what looks `up` and to its `left` in the world, degrees. */
Quat facing(double up, double left, double tilt = 0) { Quat q = about(Y, left * DEG); q.multiply(about(X, -up * DEG)).multiply(about(Z, -tilt * DEG)); return q; }
double pitchOf(const APose& p, std::string_view n) { const Quat* q = p.turns.get(n); return q ? (-2 * atan2(q->x, q->w)) / DEG : 0; }
}  // namespace
void along(APose& p, double k, const Fn<Way(double f, int i)>& to, const Way& head, bool own) {
  const List<Str>& neck = p.skel.roles.neck;
  const Doubles& rest = bodyOf(p.skel).rest;
  const int n = static_cast<int>(neck.size());
  Quat was;
  if (!own) was = facing(p.up, p.left), was.multiply(about(Z, p.roll * DEG));
  for (const Str& b : listOf<Str>(p.skel.names[0], p.skel.roles.front)) if (const Quat* q = p.turns.get(b)) was.multiply(*q);
  const auto put = [&](const Str& b, const Quat& want) {
    const Quat* turned = p.turns.get(b);
    Quat q = turned ? *turned : Quat(), back = was;
    back.invert().multiply(want);
    p.turns.set(b, q.slerp(back, clamp(k, 0, 1)));
    was = want;
  };
  for (int i = 0; i < n; i++) { const Way w = to(n > 1 ? double(i) / (n - 1) : 0, i); put(neck[i], facing(w.up - rest[i], w.left, w.tilt)); }
  put(p.skel.roles.head, facing(head.up, head.left, head.tilt));
}
void rear(APose& p, const ClipContext& a, double deg) {
  const Vec3 &r = p.skel.at[0], &h = p.skel.where("LeftThigh");
  const double y = h.y - r.y, z = h.z - r.z, c = cos(deg * DEG), s = sin(deg * DEG);
  p.up += deg;
  p.y += (y - y * c - z * s) / a.L;
  p.z += (z - z * c + y * s) / a.L;
}
YZ placed(const APose& p, const ClipContext& a, std::string_view name) {
  const Vec3 &r = p.skel.at[0], &j = p.skel.where(name);
  const double y = j.y - r.y, z = j.z - r.z, c = cos(p.up * DEG), s = sin(p.up * DEG);
  return {r.y + p.y * a.L + y * c + z * s, r.z + p.z * a.L + z * c - y * s};
}
double reach(APose& p, const ClipContext& a, double k, const Reach& o) {
  const Body& b = bodyOf(p.skel);
  const Vec3 &root = p.skel.at[0], &hip = p.skel.where("LeftThigh"), &chest = p.skel.where("Chest"), &n1 = p.skel.where("Neck1"), &hd = p.skel.where("Head");
  const int n = static_cast<int>(b.rest.size());
  const double bent = pitchOf(p, "Chest"), curve = o.curve, steep = o.steep;
  const auto high = [&](double e, double d) {
    const double u = p.up - d, sn = sin(u * DEG), cs = cos(u * DEG), s0 = sin(p.up * DEG), c0 = cos(p.up * DEG), dy = hip.y - root.y, dz = hip.z - root.z;
    double y = root.y + p.y * a.L + (dy * c0 + dz * s0) - (dy * cs + dz * sn) + (chest.y - root.y) * cs + (chest.z - root.z) * sn;
    y += (n1.y - chest.y) * cos((u + bent) * DEG) + (n1.z - chest.z) * sin((u + bent) * DEG);
    for (int i = 0; i < n; i++) y += b.long_[i] * sin((e + curve * (double(i) / (n - 1) - 0.5)) * DEG);
    return y + (b.lips[1] - hd.y) * cos(o.pitch * DEG) + (b.lips[2] - hd.z) * sin(o.pitch * DEG);
  };
  const double goal = o.over * a.L;
  const auto find = [&](auto fn, double lo, double hi) {
    for (int i = 0; i < 18; i++) { const double c = (lo + hi) / 2; if (fn(c) > goal) hi = c; else lo = c; }
    return (lo + hi) / 2;
  };
  double d = o.bow;
  if (high(steep, d) > goal) d = -find([&](double v) { return high(steep, -v); }, -d - 26, -d);
  const double e = find([&](double v) { return high(v, d); }, steep, 86);
  if (d) rear(p, a, -d * k);
  along(p, k, [&](double f) { return Way{e + curve * (f - 0.5), o.left * (0.35 + 0.65 * f)}; }, {o.pitch, o.left, o.tilt});
  return d * k;
}
void straddle(APose& p, const ClipContext& a, double l, double r, double apart, double much) {
  const V3 sh = p.skel.j("LeftUpperArm"), ba = p.skel.j("LeftPaw");
  const double full = hypot(sh[1] - ba[1], sh[2] - ba[2], sh[0] - ba[0]) * 0.992;
  const auto [y, z] = placed(p, a, "LeftUpperArm");
  struct One { const char* id; double k, s; };
  for (const auto& [id, k, s] : {One{"FL", l, 1}, One{"FR", r, -1}}) {
    const double to = ba[2] + s * apart * a.L, dz = to - z, out = sqrt(max(0.0, full * full - pow(y - ba[1], 2) - dz * dz)) + (sh[0] - ba[0]), lift = sin(PI * clamp(k, 0, 1));
    p.shift(id, {.out = (max(0.0, out) * k * much) / a.L, .up = 0.05 * lift, .ahead = s * apart * k, .toe = 10 * k});
  }
}

namespace {
double way(double y, double z) { return atan2(z, -y) / DEG; }
}  // namespace
void couch(APose& p, const ClipContext& a, double kl, double kr, double h, double side, double crouch) {
  const Skel& s = p.skel;
  const Body& b = bodyOf(s);
  const Vec3 &hip = s.where("LeftThigh"), &sh = s.where("LeftUpperArm"), &el = s.where("LeftForearm"), &wr = s.where("LeftHand"), &ba = s.where("LeftPaw");
  const auto len = [](const Vec3& x, const Vec3& y) { return hypot(x.y - y.y, x.z - y.z); };
  const double k = (kl + kr) / 2, up = len(sh, el), fo = len(el, wr), low = 0.03;
  const double kneel = max(0.0, min(b.breast, el.y - fo * 0.97 - low)), front = kneel * k + (b.breast - kneel - 0.006) * h * k, back = (b.belly - 0.012) * max(h, crouch);
  const Vec3& root = s.at[0];
  const double pitch = atan2(back - front, sh.z - hip.z) / DEG;
  p.up += pitch;
  p.y -= (back + ((front - back) * (root.z - hip.z)) / (sh.z - hip.z)) / a.L;
  p.roll += 5 * h * side;
  const auto [Sy, Sz] = placed(p, a, "LeftUpperArm");
  const double u = p.up, r0 = way(el.y - sh.y, el.z - sh.z), r1 = way(wr.y - el.y, wr.z - el.z), r2 = way(ba.y - wr.y, ba.z - wr.z);
  for (int i = 0; i < 2; i++) {
    const double ki = i ? kr : kl;
    if (ki <= 0) continue;
    // two bones from the shoulder to the knee on the ground, the elbow behind; the shank lies back under the forearm
    const double wy = low, wz = el.z + p.z * a.L + 0.06 + (sh.z - el.z + 0.05 + 0.03 * i * side) * h, dy = wy - Sy, dz = wz - Sz, d = clamp(hypot(dy, dz), abs(up - fo) + 0.003, up + fo - 0.003), t = way(dy, dz);
    const double B = acos(clamp((up * up + d * d - fo * fo) / (2 * up * d), -1, 1)) / DEG, G = acos(clamp((fo * fo + d * d - up * up) / (2 * fo * d), -1, 1)) / DEG;
    const double j0 = t - B - r0 - u, j1 = t + G - r1 - j0 - u, j2 = -97 - r2 - j0 - j1 - u;
    p.leg(i ? "FR" : "FL", {.flat = 1 - ki, .free = ki, .joints = {j0, j1, j2, -24}});
  }
  const double c = max(h, crouch);
  if (c > 0) {
    // (the hock as far behind the hip as the shank is longer than the thigh: anywhere nearer the knee would stand up beside the back)
    const double l = max(0.0, smoothstep(0.35, 1, c));
    const Vec3 &kn = s.where("LeftShin"), &ho = s.where("LeftFoot"), &bt = s.where("LeftToe");
    const auto [Hy, Hz] = placed(p, a, "LeftThigh");
    const double far = max(0.03, len(kn, ho) - 0.78 * len(hip, kn)), ahead = (Hz - sqrt(max(0.0, far * far - pow(Hy - 0.03, 2))) + len(ho, bt) - bt.z) / a.L;
    p.leg("HL", {.out = lerp(0.1, 0.22, side) * c, .up = -0.03 * l, .ahead = ahead * c, .lay = l, .splay = lerp(12, 24, side) * c});
    p.leg("HR", {.out = lerp(0.1, 0.02, side) * c, .up = -0.03 * l, .ahead = (ahead + 0.06 * side) * c, .lay = l, .splay = lerp(12, 10, side) * c});
  }
}
void chew(APose& p, double at, double much, double wide) {
  p.jaw(much * (4.5 + 4.5 * sin(TAU * at)));
  p.turn("Jaw", 0, wide * much * sin(TAU * (at + 0.22)), 0.35 * wide * much * sin(TAU * (at + 0.22)));
  p.head({.tilt = 1.4 * much * sin(TAU * (at + 0.2))});
}
void follow(APose& p, double u, const Follow& o) {
  const List<Str>& neck = p.skel.roles.neck;
  const int n = static_cast<int>(neck.size());
  for (int i = 0; i < n; i++) {
    const double f = double(i) / max(1, n - 1), v = u - (o.lag * f) / o.times;
    p.turn(neck[i], (-o.nod / n) * sin(TAU * o.times * (v - o.at)), (o.side / n) * sin(TAU * (u - o.lag * f)), 0);
  }
}
void carry(APose& p, const ClipContext& a, double k, const Carry& o) {
  const Doubles& rest = bodyOf(p.skel).rest;
  const double up = o.up + orElse(a.manner.neck, 0.0), l = o.left;
  along(p, k, [&](double f, int i) { return Way{rest[i] + up + o.curve * (f - 0.5), l * (0.25 + 0.75 * f)}; }, {o.head + orElse(a.manner.head, 0.0), l + o.turn, o.tilt});
}
void lap(APose& p, double k, double up, double side, double far) {
  if (k <= 0) return;
  p.scales.set("Tongue", {1 + 0.5 * far * k, 1 + far * k, 1 + far * k});
  p.turn("Tongue", 3 * k);
  // (round the axes of the face, which points down)
  const double s = bodyOf(p.skel).slope * DEG;
  const Vec3 over(0, cos(s), sin(s));
  struct One { const char* b; double u, l; };
  for (const auto& [b, u, l] : {One{"Tongue2", 0.42, 0.4}, One{"Tongue3", 0.33, 0.4}, One{"Tongue4", 0.25, 0.2}}) if (p.skel.has(b)) p.turns.set(b, about(over, side * l * k * DEG).multiply(about(X, -up * u * k * DEG)));
}

// ---- how they go about ------------------------------------------------------------------------------------------------------------------------
namespace {
AnimalClip going(const Str& label, const char* gait, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, "move", gait, true, std::move(fn), more); }
void step(APose& p, double u, double n, double times, double at, double side) { follow(p, u, {.nod = n, .times = times, .at = at, .side = side, .lag = 0.14}); }
ClipFn turned(const Ways& w, double way) {
  return [w, way](APose& p, double, double u, const ClipContext& a) {
    carried(p, a);
    stride(p, a.gaits["walk"], u, {.much = 0.5, .turn = way});
    p.spine({.left = 12 * way});
    step(p, u, w.nod[0] * 0.4, 2, 0.08, 0);
    const List<Str>& neck = p.skel.roles.neck;
    const double n = double(neck.size());
    for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], 0, (44 * way * (1.4 - (0.8 * double(i)) / n)) / n);
    p.head({.left = 8 * way}).level(0.8);
    p.tail({.wave = 5, .at = u, .turns = 0.4});
  };
}
}  // namespace
void stoop(APose& p, const ClipContext& a, const Ways& w, double k, double over, const Stoop& o) {
  const double l = orElse(o.l, k), r = orElse(o.r, k), d = reach(p, a, k, {.over = over, .pitch = orElse(o.pitch, w.graze.pitch), .bow = w.graze.bow, .curve = w.graze.curve, .left = o.left, .tilt = o.tilt});
  straddle(p, a, l, r, w.graze.apart, d > 3 ? 1 : 0);
  p.leg("H", {.splay = 4 * k});
}
OwnClips longClips(const Ways& w) {
  constexpr auto clip = clipOf;
  using A = ClipContext;
  const auto shake = [](const Ways& w, APose& p, double at, double much) { if (w.shake) w.shake(p, at, much); };
  return {
    {"Idle", clip("Stand", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the weight on one side, a hind foot put up on its tip on the other
      const double s = sin(TAU * u) * 0.9, rest = hold(t, 0.8, 1.4, 2.6, 3.2);
      lean(p, s);
      p.leg("HR", {.ahead = 0.05 * rest, .tip = 26 * rest});
      p.breathe(u * 2);
      follow(p, u, {.nod = 3, .times = 1, .at = 0.1, .side = 9, .lag = 0.16});
      p.head({.up = 3 * hold(t, 4.2, 4.8, 5.6, 6.3), .left = 5 * wave(u - 0.1), .tilt = 3 * wave(u + 0.2)});
      p.ears({.back = 14 * hold(t, 4.4, 4.5, 4.6, 4.8) + 14 * hold(t, 4.9, 5, 5.1, 5.3), .turn = 20 * hold(t, 1.2, 1.35, 1.9, 2.1)}, 'L').ears({.back = 18 * hold(t, 3.4, 3.55, 3.7, 3.95)}, 'R');
      wag(p, t, orElse(a.manner.wag, 6.0), 3.0 / 7);
      p.blink(blinks(t, 0.9, 3.1, 3.4, 5.4));
    }, {})},
    {"Walk", going("Walk", "walk", [=](APose& p, double, double u, const A& a) {
      carried(p, a, 0.15);
      stride(p, a.gaits["walk"], u);
      step(p, u, w.nod[0], 2, 0.08, w.side);
      p.level(0.75);
      p.tail({.wave = 6, .at = u, .turns = 0.4});
      p.ears({.back = 5 + 5 * wave(u * 2 + 0.1)});
      shake(w, p, u * 2 + 0.1, 0.6);
    })},
    {"Trot", going("Pace", "trot", [=](APose& p, double, double u, const A& a) {
      carried(p, a, 0.4);
      stride(p, a.gaits["trot"], u);
      step(p, u, w.nod[1], 2, 0.05, w.side * 1.2);
      p.level(0.8);
      p.tail({.wave = 7, .at = u, .turns = 0.4, .dip = 3});
      p.ears({.back = 10 + 8 * wave(u * 2 + 0.2)});
      shake(w, p, u * 2 + 0.2, 1);
    })},
    {"Canter", going("Canter", "canter", [=](APose& p, double, double u, const A& a) {
      carried(p, a, 0.7);
      stride(p, a.gaits["canter"], u);
      step(p, u, w.nod[2], 1, -0.15, 0);
      p.level(0.85);
      p.tail({.at = u, .turns = 0.4, .dip = 7});
      p.ears({.back = 14 + 10 * wave(u + 0.3)});
      shake(w, p, u, 1);
    })},
    {"Run", going("Run", "gallop", [=](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      stride(p, a.gaits["gallop"], u);
      p.neck({.up = -8});
      step(p, u, w.nod[3], 1, -0.17, 0);
      // (the hind feet land outside the fore ones)
      p.shift("H", {.out = 0.08});
      p.level(0.8);
      p.tail({.at = u, .turns = 0.45, .dip = 9});
      p.ears({.back = 26 + 10 * wave(u + 0.3)});
      p.jaw(6 + 3 * wave(u));
      shake(w, p, u, 1.2);
    })},
    {"WalkBack", going("Walk backward", "walk", [=](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 5});
      stride(p, a.gaits["walk"].with({.bob = {.much = 0.01, .times = 2, .at = 0}}), 1 - u, {.much = 0.55});
      step(p, 1 - u, w.nod[0] * 0.7, 2, 0.1, w.side);
      p.level(0.8);
      p.ears({.back = 12});
      p.tail({.wave = 4, .at = u});
    }, {.speed = -0.55})},
    {"TurnLeft", going("Turn on the spot, left", "walk", turned(w, 1))},
    {"TurnRight", going("Turn on the spot, right", "walk", turned(w, -1))},

    {"LieDown", clip("Lie down", "rest", 3.4, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      // one knee, the other, and the hindquarters after them; the neck goes against it
      const double kl = ramp(t, 0.35, 1), kr = ramp(t, 0.75, 1.4), h = ramp(t, 1.7, 2.8);
      couch(p, a, kl, kr, h, w.aside * h);
      carry(p, a, 1, {.up = -16 * hold(t, 0.1, 0.8, 1.2, 1.9) + 9 * hold(t, 1.6, 2.2, 2.5, 3.3), .head = -8 * hold(t, 0, 0.5, 1.2, 1.8)});
      p.ears({.back = 14 * hold(t, 0.4, 0.8, 2.6, 3)});
      p.blink(blinks(t, 1.5, 2.9));
      shake(w, p, t * 2.4, hold(t, 0.9, 1.1, 2.6, 3.3));
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 6, true, [=](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1, w.aside);
      p.breathe(u * 2, 1.1);
      carry(p, a, 1, {.up = 3 * wave(u + 0.3), .left = 14 * wave(u), .turn = 8 * wave(u - 0.08), .tilt = 3 * wave(u + 0.2)});
      p.tail({.sweep = 20, .wave = 4, .at = u});
      p.ears({.turn = 16 * hold(t, 1.4, 1.6, 2.3, 2.6)}, 'R').ears({.back = 16 * hold(t, 3.6, 3.7, 3.8, 4)}, 'L');
      p.blink(blinks(t, 0.7, 2.9, 4.8));
    }, {})},
    {"GetUp", clip("Get up", "rest", 3, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the neck thrown forward lifts the hindquarters, and thrown back the forehand
      const double h = 1 - ramp(t, 0.5, 1.3), kr = 1 - ramp(t, 1.4, 2), kl = 1 - ramp(t, 1.75, 2.45);
      couch(p, a, kl, kr, h, w.aside * h);
      carry(p, a, 1, {.up = 10 * hold(t, 0, 0.35, 0.4, 0.7) - 24 * hold(t, 0.4, 0.8, 1.1, 1.6) + 8 * hold(t, 1.4, 1.8, 2, 2.8), .head = -6 * hold(t, 0.4, 0.8, 1.1, 1.5)});
      p.ears({.back = 18 * hold(t, 0.3, 0.6, 1.8, 2.3)});
      p.blink(blinks(t, 0.3, 2.4));
      shake(w, p, t * 2.4, hold(t, 0.5, 0.8, 2.2, 3));
    }, {.into = "Idle"})},

    {"EatStart", clip("Head down to eat", "eat", 1.8, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      stoop(p, a, w, ramp(t, 0.1, 1.7), 0.04, {.l = ramp(t, 0.2, 0.9), .r = ramp(t, 0.8, 1.5)});
    }, {.into = "Eat"})},
    {"Eat", clip("Eat off the ground", "eat", 5, true, [=](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it takes hold with its lips, tears, and has a look about with its mouth full
      const double up = hold(t, 3, 3.4, 4.1, 4.6);
      stoop(p, a, w, 1, 0.035 + 0.14 * up, {.left = 10 * wave(u), .pitch = w.graze.pitch + 16 * up, .tilt = 5 * wave(u * 2)});
      p.head({.up = (1 - up) * 3 * wave(t * 1.6 + 0.2)});
      p.jaw((1 - up) * (4 + 4 * wave(t * 1.6)));
      chew(p, t * 2, up, 8);
      p.breathe(u * 2, 0.4);
      p.ears({.turn = 18 * hold(t, 1, 1.2, 1.7, 2)}, 'L').ears({.back = 14 * hold(t, 3.4, 3.5, 3.6, 3.8)}, 'R');
      wag(p, t, orElse(a.manner.wag, 6.0), 2.0 / 5);
      p.blink(blinks(t, 0.6, 2.5, 3.6));
    }, {})},
    {"EatEnd", clip("Head up again", "eat", 1.8, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      stoop(p, a, w, 1 - ramp(t, 0.1, 1.6), 0.035, {.l = 1 - ramp(t, 0.9, 1.6), .r = 1 - ramp(t, 0.35, 1)});
      chew(p, t * 2, hold(t, 0.3, 0.6, 1.4, 1.8), 8);
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [=](APose& p, double t, double u, const A& a) {
      carried(p, a);
      stoop(p, a, w, 1, 0.012 + 0.004 * wave(t * 2), {});
      p.jaw(5 + 4 * wave(t * 2));
      lap(p, 0.3 + 0.3 * wave(t * 2 + 0.2), 0, 0, 0.4);
      // the draught goes up the long neck, gulp by gulp
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], 1.1 * sin(TAU * (t * 2 - double(i) / double(neck.size()))));
      p.breathe(u * 2, 0.4);
      p.ears({.back = 8 + 4 * wave(u)}).ears({.turn = 22 * hold(t, 1.7, 1.85, 2.2, 2.4)}, 'R');
      p.tail({.wave = 4, .at = u});
      p.blink(blinks(t, 1.4));
    }, {})},
    {"Sniff", clip("Sniff the ground", "eat", 4, true, [=](APose& p, double t, double u, const A& a) {
      carried(p, a);
      stoop(p, a, w, 1, 0.09 + 0.035 * wave(t / 2), {.left = 22 * wave(u), .pitch = w.graze.pitch + 8, .tilt = 5 * wave(u + 0.1)});
      p.head({.up = 1.6 * wave(t * 4)});
      p.breathe(t * 2, 0.4);
      p.jaw(1.5 + 1.5 * wave(t * 4));
      p.ears({.back = -6});
      wag(p, t, orElse(a.manner.wag, 6.0), 0.5);
      p.blink(blinks(t, 1.8, 3.2));
    }, {})},

    {"ShakeOff", clip("Shake itself", "feel", 2, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it starts at the lips and runs down all of that neck to the tail
      const auto f = [&](double d) { return hold(t, 0.1 + d, 0.35 + d, 0.95 + d, 1.3 + d) * wave(t * 4 - d * 2.4); };
      const double on = hold(t, 0, 0.25, 1.4, 1.9);
      p.leg("*", {.out = 0.07 * on});
      p.y -= 0.03 * on;
      p.neck({.up = -9 * on});
      p.head({.up = -8 * on, .left = 10 * f(0.06), .tilt = 24 * f(0)});
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) { const double v = f(0.05 + 0.25 * (1 - double(i) / double(neck.size()))); p.turn(neck[i], 0, 13 * v, 5 * v); }
      p.turn("Chest", 0, 0, 5 * f(0.34)).turn("Loin", 0, 0, 5 * f(0.4)).hips(0, 0, 8 * f(0.45));
      p.ears({.back = 16 * f(0.1), .out = 34 * abs(f(0.02))});
      p.tail({.left = 26 * f(0.5), .wave = 14 * hold(t, 0.6, 0.8, 1.4, 1.8), .at = t * 4});
      p.jaw(5 * on + 3 * f(0));
      p.blink(hold(t, 0.1, 0.2, 1.2, 1.4));
      shake(w, p, t * 4 - 0.9, 1.2 * hold(t, 0.4, 0.6, 1.4, 1.9));
    }, {})},

    {"Die", clip("Fall and lie dead", "fight", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double b = hold(t, 0, 0.5, 0.7, 1.2), k = keys(t, {{0.5, 0}, {1.35, 1.02}, {1.55, 0.985}, {1.75, 1}});
      p.y -= 0.2 * b;
      p.up -= 9 * b;
      down(p, max(0.0, k));
      // the neck comes down after the rest of it, like a mast
      const double n = keys(t, {{0.7, 0}, {1.75, 1}, {2.8, 1}}), hop = 7 * max(0.0, ring(t - 1.75, 1.6, 0.8)) * ramp(t, 1.7, 1.76);
      p.neck({.up = 12 * hold(t, 0, 0.3, 0.5, 1), .left = 26 * hold(t, 0.3, 0.8, 0.9, 1.5)});
      flop(p, n, hop);
      p.jaw(5 * ramp(t, 0.1, 0.4) + 3);
      p.ears({.back = 20 * ramp(t, 0.7, 1.2)});
      p.blink(ramp(t, 1.6, 2.1));
    }, {.into = "Dead", .marks = {{"fall", 1.35}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      carried(p, a);
      down(p, 1);
      flop(p, 1, 0);
      p.jaw(8);
      p.ears({.back = 20});
      p.blink(1);
    }, {})},
  };
}
void flop(APose& p, double k, double hop) {
  const Body& b = bodyOf(p.skel);
  // (it hangs from the middle of the trunk: down over its first half as far as the trunk is thicker than the neck, and flat from there)
  const double drop = asin(clamp(0.085 / (b.whole() * 0.5), 0, 0.5)) / DEG;
  along(p, k, [&](double f, int i) { return Way{b.rest[i] * 0.55 + 12, -drop * 1.5 * (1 - smoothstep(0.35, 0.8, f)) + 4 + hop * f}; }, {-6, 5 + hop, 0}, true);
}

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------
namespace {
const Vec3 DOWN{0, -1, 0};
/** Points round a ring: `f(cos, sin)`. */
template <class F> List<Vec3> loop(int n, F f) { return filled(n, [&](int i) -> Vec3 { return f(cos((double(i) / n) * TAU), sin((double(i) / n) * TAU)); }); }
List<Vec3> placesOf(const List<RingPoint>& ring) { return mapped(ring, [](const RingPoint& q) { return q.p; }); }
/** A profile, its radii times `r` and its heights times `h`. */
List<V2> scaled(std::initializer_list<V2> p, double r, double h) { return mapped(p, [&](const V2& e) -> V2 { return {e[0] * r, e[1] * h}; }); }
/** Rows of points and which way is out there, as a grid takes them. */
struct Points {
  int cols;
  Floats P, H;
  Points(int rows, int cols) : cols(cols), P(rows * cols * 3), H(rows * cols * 3) {}
  void set(int i, int j, const Vec3& p, const Vec3& n) {
    const int o = (i * cols + j) * 3;
    P[o] = float(p.x), P[o + 1] = float(p.y), P[o + 2] = float(p.z);
    H[o] = float(n.x), H[o + 1] = float(n.y), H[o + 2] = float(n.z);
  }
};
double signedPow(double a, double e) { return sign(a) * pow(abs(a), e); }
}  // namespace

void tassel(Kit& k, std::string_view yarn, std::string_view knot, const Vec3& p, double len, const Skin& skin, const Vec3& dir) {
  const Vec3 y = dir.clone().normalize().negate();
  Vec3 x = abs(y.x) > 0.9 ? Vec3(0, 0, 1) : Vec3(1, 0, 0);
  const Vec3 z = Vec3().crossVectors(x, y).normalize();
  x.crossVectors(y, z);
  const Mat4 m = Mat4().makeBasis(x, y, z).setPosition(p);
  k.bead(knot, p, len * 0.15, skin, {.rows = 5, .cols = 8});
  lathe(k.sink(yarn), animals::turned(scaled({{0.001, 0}, {0.12, -0.04}, {0.16, -0.12}, {0.1, -0.2}, {0.17, -0.42}, {0.205, -0.9}, {0.15, -0.95}, {0.001, -0.88}}, len, len)), m, skin, {.cols = 12, .warp = [&](Vec3& q, double a, int i) {
    if (i >= 4) return;
    const double w = 1 + 0.16 * sin(a * 6);
    q.x *= w, q.z *= w;
    if (i < 3) q.y += len * 0.05 * sin(a * 3 + p.x * 90);
  }});
  List<Vec3> tie = loop(8, [&](double c, double d) { return p.clone().addScaledVector(y, -len * 0.2).addScaledVector(x, c * len * 0.105).addScaledVector(z, d * len * 0.105); });
  tie.push_back(p.clone().addScaledVector(y, -len * 0.2).addScaledVector(x, len * 0.105));
  k.cord(knot, tie, len * 0.028, skin, {.cols = 5});
}
void pompon(Kit& k, const Str& yarn, const Vec3& p, double r, const Skin& skin) {
  k.bead(yarn, p, r * 0.8, skin, {.rows = 6, .cols = 9});
  for (int i = 0; i < 26; i++) {
    const double y = 1 - (2 * (i + 0.5)) / 26, a = i * 2.4, q = sqrt(1 - y * y);
    const Vec3 d(cos(a) * q, y, sin(a) * q);
    k.lock(p.clone().addScaledVector(d, r * 0.45), d, {.len = r * (0.62 + 0.2 * hash(i * 3.3)), .wide = r * 0.27, .thick = 0.8, .skin = skin, .points = 3, .sink = yarn, .belly = 0.55});
  }
}
void jingle(Kit& k, std::string_view metal, std::string_view dark, const Vec3& p, double r, const Skin& skin) {
  const Vec3 c = p.clone().add(Vec3(0, -r * 1.25, 0));
  k.cord(metal, loop(9, [&](double a, double b) { return p.clone().add(Vec3(a * r * 0.3, b * r * 0.32 - r * 0.12, 0)); }), r * 0.09, skin, {.cols = 5});
  k.bead(metal, c, {r, r * 1.02, r}, skin, {.rows = 9, .cols = 14});
  sweep(k.sink(metal), loop(16, [&](double a, double b) { return c.clone().add(Vec3(a * r * 1.02, 0, b * r * 1.02)); }), r * 0.1, skin, {.closed = true, .cols = 5});
  // (the slit runs under it, with a hole at each end)
  k.cord(dark, mapped(Doubles{-0.62, -0.3, 0, 0.3, 0.62}, [&](double v) -> Vec3 { return c.clone().add(Vec3(sin(v * 1.5) * r * 0.98, -cos(v * 1.5) * r * 0.98, 0)); }), Girth(r * 0.09, r * 0.05), skin, {.cols = 5, .up = {0, 0, 1}});
  for (const double v : {-0.94, 0.94}) k.bead(dark, c.clone().add(Vec3(sin(v) * r * 0.97, -cos(v) * r * 0.97, 0)), r * 0.16, skin, {.rows = 4, .cols = 7});
}
void fringe(Kit& k, const Str& yarn, const List<Vec3>& line, double len, double gap, const SkinAt& skin, double out) {
  const Curve c = curve(line);
  double all = 0;
  for (size_t i = 1; i < line.size(); i++) all += line[i].distanceTo(line[i - 1]);
  const int n = static_cast<int>(max(2.0, round(all / gap)));
  for (int i = 0; i <= n; i++) {
    const Vec3 p = c(double(i) / n), t = c(min(1.0, (i + 0.5) / n)).sub(c(max(0.0, (i - 0.5) / n))).setY(0).normalize();
    Vec3 o(t.z, 0, -t.x);
    if (o.dot(p) < 0) o.negate();
    const Vec3 dir = Vec3(t.x * 0.12 * (hash(i) - 0.5), -1, t.z * 0.12 * (hash(i) - 0.5)).addScaledVector(o, out);
    k.lock(p, dir, {.len = len * (0.86 + 0.28 * hash(i * 1.7)), .wide = gap * 0.44, .thick = 0.55, .flat = t, .skin = skin(p), .points = 3, .sink = yarn, .belly = 0.68});
  }
}
void band(Kit& k, std::string_view channel, const List<Vec3>& pts, double wide, double thick, const SkinAlong& skin, const Vec3& up) {
  const Curve c = curve(pts);
  const int n = max(6, int(pts.size()) * 3);
  sweep(k.sink(channel), filled(n + 1, [&](int i) { return c(double(i) / n); }), Girth(wide / 2, thick / 2), skin, {.cols = 8, .caps = true, .up = up});
}
NeckLine::NeckLine(const Kit& k) : c(mapped(listOf<Str>(k.skel.roles.neck, "Head"), [&](const Str& b) { return Vec3(k.j(b)); })) {}
NeckLine::At NeckLine::operator()(double f) const { return {c(f), c(min(1.0, f + 0.03)).sub(c(max(0.0, f - 0.03))).normalize()}; }
Sleeve::Sleeve(Kit& k, double from, double to, int rows, int cols) : from(from), to(to), rows(rows), cols(cols) {
  const NeckLine at = neckLine(k);
  for (int i = 0; i <= rows; i++) { const auto q = at(lerp(from, to, double(i) / rows)); R.push_back(k.ring(q.p, q.d, cols, 0, true)); }
}
RingPoint Sleeve::operator()(double f, double a, double off) const {
  const double u = clamp((f - from) / (to - from), 0, 1) * rows, v = mod(mod(a, 1) + 1, 1) * cols;
  const int i = static_cast<int>(min(double(rows - 1), floor(u))), j = static_cast<int>(floor(v)) % cols, j2 = (j + 1) % cols;
  const double s = u - i, t = v - floor(v);
  const auto mix = [&](Vec3 RingPoint::* q) -> Vec3 { const Vec3 on = (R[i + 1][j].*q).clone().lerp(R[i + 1][j2].*q, t); return (R[i][j].*q).clone().lerp(R[i][j2].*q, t).lerp(on, s); };
  const Vec3 n = mix(&RingPoint::n).normalize();
  return {mix(&RingPoint::p).addScaledVector(n, off), n};
}
void ribbon(Kit& k, const Fn<Str(int i)>& channel, const Fn<RingPoint(double u, double w)>& at, int n, int piece, double thick, const SkinAt& skin) {
  // (round its two edges and over its outside)
  static const List<V2> EDGE{{-1, 0}, {-1, 0.55}, {-0.8, 0.95}, {0, 1.1}, {0.8, 0.95}, {1, 0.55}, {1, 0}};
  const int rows = static_cast<int>(EDGE.size());
  for (int from = 0, m = 0; from < n; from += piece, m++) {
    const int cols = min(piece, n - from) + 1;
    Points g(rows, cols);
    List<Skin> sk(rows * cols);
    for (int j = 0; j < cols; j++)
      for (int i = 0; i < rows; i++) {
        const RingPoint q = at(double(from + j) / n, EDGE[i][0]);
        g.set(i, j, q.p.clone().addScaledVector(q.n, EDGE[i][1] * thick), q.n);
        sk[i * cols + j] = skin(q.p);
      }
    addGrid(k.sink(channel(m)), rows, cols, g.P, [&](int i, int j) -> const Skin& { return sk[i * cols + j]; }, {.hint = &g.H});
  }
}
List<RingPoint> fall(Kit& k, const Vec3& p, double len, int n, double off, const Vec3& way) {
  List<RingPoint> out;
  Vec3 q = p, m;
  for (int i = 0; i <= n; i++) {
    k.flesh.normal(q.x, q.y, q.z, m);
    if (k.flesh.at(q.x, q.y, q.z) < off) { const Onto o = k.flesh.onto(q); q.copy(o.p).addScaledVector(o.n, off); }
    out.push_back({q, m});
    q.addScaledVector(way, len / n);
  }
  return out;
}
Sheet poncho(Kit& k, double f, const Fn<double(double a)>& long_, const PonchoOptions& o) {
  const auto at = neckLine(k)(f);
  const int cols = 48, rows = 16;
  const List<RingPoint> ring = k.ring(at.p, at.d, cols, o.off, true);
  List<List<RingPoint>> grid = mapped(ring, [&](const RingPoint& r, int j) {
    const double step = long_(double(j) / cols) / rows;
    List<RingPoint> col{r};
    Vec3 q = r.p, n, way = at.d.clone().negate().addScaledVector(r.n, 0.9).normalize();
    for (int i = 1; i <= rows; i++) {
      // along the skin as it goes, always a little more downward, and off it where it turns under
      const bool on = k.flesh.at(q.x, q.y, q.z, {}, true) < o.off + 0.012;
      if (on) {
        const Vec3 m = col[i - 1].n, pull = DOWN.clone().addScaledVector(m, -DOWN.dot(m));
        way.addScaledVector(m, -way.dot(m)).normalize().addScaledVector(pull, 0.42 * (1 - max(0.0, m.y))).normalize();
      } else way.addScaledVector(DOWN, 0.5).normalize();
      q.addScaledVector(way, step);
      const double s = k.flesh.at(q.x, q.y, q.z, {}, true);
      k.flesh.normal(q.x, q.y, q.z, n, {}, true);
      if (s < o.off || (s < o.off + 0.012 && n.y > 0.1)) { const Onto p = k.flesh.onto(q, true); q.copy(p.p).addScaledVector(p.n, o.off); }
      way.copy(q).sub(col[i - 1].p).normalize();
      if (!on) k.flesh.normal(q.x, q.y, q.z, n, {}, true);
      const Vec3 flat = n.clone().addScaledVector(way, -n.dot(way));
      col.push_back({q, (flat.lengthSq() > 0.02 ? flat : col[i - 1].n).clone().normalize()});
    }
    return col;
  });
  // (smoothed round, or every column has its own mind)
  const double elbow = k.j("LeftForearm")[1];
  for (int pass = 0; pass < 4; pass++)
    for (int i = 1; i <= rows; i++) {
      const List<Vec3> p = mapped(grid, [&](const List<RingPoint>& c) { return c[i].p; });
      for (int j = 0; j < cols; j++) {
        Vec3& c = grid[j][i].p;
        const Vec3 m = p[(j + 1) % cols].clone().add(p[(j + cols - 1) % cols]).multiplyScalar(0.5);
        if (pass < 3) c.lerp(m, 0.5);
        // (over the shoulders, but not round a leg)
        const bool bare = c.y < elbow + 0.02;
        if (!(k.flesh.at(c.x, c.y, c.z, {}, bare) < o.off)) continue;
        const Onto q = k.flesh.onto(c, bare);
        if (q.p.distanceTo(c) < 0.05) c.copy(q.p).addScaledVector(q.n, o.off);
      }
    }
  List<Vec3> all;
  for (const auto& c : grid) for (const RingPoint& q : c) all.push_back(q.p);
  bed(k, all, 0.035);
  k.press(all, 0.035);
  const auto skins = mapped(grid, [&](const List<RingPoint>& c) { return mapped(c, [&](const RingPoint& q) { return o.skin(q.p.clone().addScaledVector(q.n, -o.off)); }); });
  for (const double sign : {1.0, -1.0}) {
    Points g(rows + 1, cols);
    for (int j = 0; j < cols; j++) for (int i = 0; i <= rows; i++) { const RingPoint& q = grid[j][i]; g.set(i, j, q.p.clone().addScaledVector(q.n, sign > 0 ? o.thick : 0), q.n.clone().multiplyScalar(sign)); }
    addGrid(k.sink(o.cloth), rows + 1, cols, g.P, [&](int i, int j) -> const Skin& { return skins[j][i]; }, {.closed = true, .hint = &g.H});
  }
  for (const int i : {0, rows}) sweep(k.sink(o.hem), mapped(grid, [&](const List<RingPoint>& c) -> Vec3 { return c[i].p.clone().addScaledVector(c[i].n, o.thick * 0.5); }), o.thick * (i ? 0.9 : 1.6), [&](const Vec3&, double u) { return skins[static_cast<int>(round(u * cols)) % cols][i]; }, {.closed = true, .cols = 6});
  return mapped(grid, [&](const List<RingPoint>& c) { return mapped(c, [&](const RingPoint& q) -> Vec3 { return q.p.clone().addScaledVector(q.n, o.thick); }); });
}
void shanks(Kit& k, const Fn<void(const Fn<List<RingPoint>(double f, int n, double off)>& at, const Skin& skin, int s, bool fore)>& fn, std::string_view only) {
  for (const bool fore : {true, false}) {
    if (!only.empty() && (only == "fore") != fore) continue;
    const Str a = fore ? "Hand" : "Foot", b = fore ? "Paw" : "Toe";
    k.sides([&](int s, const Str& side) {
      Vec3 p(k.j("Left" + a)), q(k.j("Left" + b)), d = q.clone().sub(p).normalize();
      p.x *= s, q.x *= s, d.x *= s;
      fn([&](double f, int n, double off) { return k.ring(p.clone().lerp(q, f), d.clone().negate(), n, off, true); }, k.on(side + a), s, fore);
    });
  }
}
Vec3 topAt(Kit& k, double z) {
  const auto p = k.flesh.hit({0, k.j("Body")[1] - 0.02, z}, {0, 1, 0}, 2, true);
  return p ? *p : Vec3(0, k.j("Body")[1] + 0.1, z);
}
namespace {
/** `Kit::ring` for one side of the trunk only, from the top down: `count` of `n` places, or until one lies below `low`. */
List<Vec3> flank(Kit& k, const Vec3& c, const Vec3& z, int s, int n, int count, double off, double low = -INF) {
  Vec3 up = Vec3(0, z.z, -z.y).normalize(), m;
  List<Vec3> out;
  if (up.y < 0) up.negate();
  for (int i = 0; i < count; i++) {
    const double a = (double(i) / n) * TAU;
    const Vec3 d = up.clone().multiplyScalar(cos(a)).setX(s * sin(a));
    const auto on = k.flesh.hit(c, d, 1.5, true);
    Vec3 p = on ? *on : c.clone().addScaledVector(d, 0.05);
    if (off) {
      k.flesh.normal(p.x, p.y, p.z, m, {}, true);
      m.addScaledVector(z, -m.dot(z));
      if (m.lengthSq() < 0.05 || m.dot(d) < 0.2) m.copy(d);
      p.addScaledVector(m.normalize(), off);
    }
    out.push_back(p);
    if (p.y < low) break;
  }
  return out;
}
/** A line from end to end of another, at its places along the body. */
template <class P> List<V3> straight(const List<P>& l) {
  const V3 a = Pt(l.front()).v(), b = Pt(l.back()).v();
  return mapped(l, [&](const P& e) -> V3 { const Pt p(e); return {p.x, lerp(a[1], b[1], (p.z - a[2]) / (b[2] - a[2])), p.z}; });
}
}  // namespace
Fn<double(double f, int side)> downTo(Kit& k, const Pts& line, const Of<double(double f)>& y) {
  return [&k, c = curve(line), y](double f) {
    const double goal = y(f);
    const List<Vec3> ring = flank(k, c(f), c(min(1.0, f + 0.02)).sub(c(max(0.0, f - 0.02))).normalize(), 1, 48, 20, 0);
    int widest = 0;
    for (int i = 0; i < int(ring.size()); i++) if (ring[i].x > ring[widest].x + 1e-5) widest = i;
    double len = 0;
    for (int i = 1; i <= widest; i++) {
      const double l = ring[i].distanceTo(ring[i - 1]);
      if (ring[i].y < goal) return max(0.03, len + (l * (ring[i - 1].y - goal)) / (ring[i - 1].y - ring[i].y));
      len += l;
    }
    return max(0.03, len + max(0.0, ring[widest].y - goal));
  };
}
void bed(Kit& k, const List<Vec3>& pts, double near) {
  if (!k.fur || pts.empty()) return;
  using Box = std::array<int, 3>;
  std::map<Box, List<Vec3>> cells;
  const auto boxOf = [&](const Vec3& p) -> Box { return {int(floor(p.x / near)), int(floor(p.y / near)), int(floor(p.z / near))}; };
  for (const Vec3& p : pts) cells[boxOf(p)].push_back(p);
  const auto under = [&](const Vec3& p) {
    const Box b = boxOf(p);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      const auto at = cells.find({b[0] + x, b[1] + y, b[2] + z});
      if (at != cells.end()) for (const Vec3& e : at->second) if (e.distanceToSquared(p) < near * near) return true;
    }
    return false;
  };
  for (const Kit::Tag& t : k.tags) {
    if (t.on != "lock" || !t.at) continue;
    Sink* m = Kit::drawnIn(*k.fur, t.sink);
    const Vec3 at = t.at;
    if (!m || !under(at)) continue;
    // (deep enough that `Kit::press`, coming after it, has nothing left to do here: finding the skin for every point is what takes the time)
    Vec3 q;
    k.flesh.normal(at.x, at.y, at.z, q).multiplyScalar(-0.075).add(at);
    for (int i = t.from; i < t.to; i++) m->pos[i * 3] = q.x, m->pos[i * 3 + 1] = q.y, m->pos[i * 3 + 2] = q.z;
  }
}
List<V3> evenLine(Kit& k, double from, double to, int n) { return straight(backLine(k, from, to, n)); }
Vec3 above(const List<Vec3>& row, int s, double up) {
  const int half = static_cast<int>(row.size() >> 1);
  const auto at = [&](int i) -> const Vec3& { return row[s > 0 ? i : int(row.size()) - 1 - i]; };
  double l = 0;
  for (int i = 1; i <= half; i++) {
    const double d = at(i).distanceTo(at(i - 1));
    if (l + d >= up) return at(i - 1).clone().lerp(at(i), (up - l) / d);
    l += d;
  }
  return at(half);
}
void bedded(Kit& k) {
  k.coverBy = [&k](std::string_view channel, const Pts& line, const CoverOptions& own) {
    // (an animal without that option, the giraffe, counts as humped, as it does in the TypeScript)
    const bool humps = own.reach.isValue() && k.opt("humps") != "none";
    CoverOptions o = own;
    Pts l = line;
    if (humps) {
      l = straight(line);
      const double fore = topAt(k, line.front().z).y, hind = topAt(k, line.back().z).y;
      o.rows = max(20, o.rows), o.reach = downTo(k, l, min(fore, hind) - own.reach.value() * 0.92);
    }
    k.pressBy = [&k](const List<Vec3>& pts, double near, const PressOptions&) { bed(k, pts, clamp(near, 0.03, 0.06)); k.ownPress(pts, near); };
    Sheet grid = k.ownCover(channel, l, o);
    k.pressBy = nullptr;
    return grid;
  };
}
List<Vec3> side(Kit& k, double z, int s, double y, double off) {
  List<Vec3> out;
  double x = 0;
  for (Vec3& p : flank(k, Vec3(0, k.j("Body")[1] - 0.03, z), Vec3(0, 0, 1), s, 48, 21, off, y)) {
    if (p.y < y) break;
    if (abs(p.x) < x) p.x = s * x;
    x = abs(p.x);
    out.push_back(p);
  }
  out.push_back(Vec3(s * x, y, z));
  return out;
}
void girth(Kit& k, std::string_view strap, std::string_view metal, double z, double wide, double thick, double off) {
  const List<RingPoint> s = k.strap(strap, {0, k.j("Body")[1] - 0.03, z}, {0, 0, 1}, {.wide = wide, .thick = thick, .off = off});
  const RingPoint& b = s[static_cast<int>(round(double(s.size()) * 0.32))];
  buckle(k, metal, b, wide * 1.15, Vec3(0, 1, 0), k.trunkAt(b.p));
}
V3 hornAt(const Kit& k, double v) { const double g = k.b("horns"); return bodyOf(k.skel).h(0.0215 + 0.006 * v, 0.052 + 0.082 * g * v, 0.022 - 0.022 * g * v); }

namespace {
/** How much of a camel's curve its neck has: that of an animal without humps to choose goes straight up. */
double hangs(const Kit& k) { return clamp(k.b("curve") * (k.opt("humps").empty() ? 0 : 1), 0, 1); }
/** Points round something in a plane, found from outside: a ring from within ends at the mouth's own gap. Index 0 is the top. */
List<Vec3> wrap(Kit& k, const V3& centre, const Vec3& normal, int n, double off, double far) {
  const Vec3 c(centre), u(0, normal.z, -normal.y);
  return loop(n, [&](double x, double y) -> Vec3 {
    const Vec3 d = u.clone().multiplyScalar(x).setX(y);
    const auto p = k.flesh.hit(c.clone().addScaledVector(d, far), d.clone().negate(), far);
    return (p ? *p : c.clone().addScaledVector(d, 0.012)).clone().addScaledVector(d, off);
  });
}
/** How far along the face a place before the eyes is: 0 just before them, 1 the end of the lips. */
double faceAt(const Kit& k, double v) { return lerp(0.1, bodyOf(k.skel).face, v); }
/** What comes out of the top of its head: the line of a horn, or of an ear that stands up, on the left; and how thick it is there. */
struct Hole { List<Vec3> pts; V2 r; };
List<Hole> holes(const Kit& k) {
  const Body& b = bodyOf(k.skel);
  const Str horns = k.opt("horns");
  List<Hole> out;
  if (!horns.empty() && horns != "none") {
    if (horns == "broad") out.push_back({{Vec3(b.h(0.024, 0.045, 0)), Vec3(b.h(0.05, 0.095, -0.018)), Vec3(b.h(0.085, 0.15, -0.03))}, {0.019 * b.hs, 0.026 * b.hs}});
    else out.push_back({mapped(Doubles{0, 0.35, 0.7, 1}, [&](double v) { return Vec3(hornAt(k, v)); }), {0.0175 * b.hs, 0.0175 * b.hs}});
  }
  if (!k.opt("ears").empty() && b.ear.back()[1] > b.ear[0][1] + 0.03 * b.hs) out.push_back({mapped(b.ear, [](const V3& q) { return Vec3(q); }), {0.019 * b.hs, 0.0125 * b.hs}});
  return out;
}

void scarf(Kit& k) {
  const double len = bodyOf(k.skel).whole(), r = k.need("neck").r, wide = min(0.095, r * 1.15), t = 0.0135, from = k.opt("humps") == "none" ? 0.24 : lerp(0.12, 0.27, hangs(k)), to = 0.86;
  const Sleeve lie = sleeve(k, 0.02, 0.96, 24);
  const double turns = clamp(round(((to - from) * len) / (wide * 1.22)), 2, 8), half = wide / len / 2;
  // (every turn lies on the one below it)
  const int n = static_cast<int>(turns * 26);
  const auto at = [&](double u, double w) { const double f = lerp(from, to, u); return lie(f + w * half * 1.12, 0.36 + u * turns, 0.004 + 0.006 * (1 - w)); };
  const auto channel = [](int i) -> Str { return i % 3 == 2 ? "stripe" : "wool"; };
  ribbon(k, channel, at, n, 6, t, k.skinAt);
  const List<Vec3> under = filled(n * 3, [&](int i) { return at(double(i) / (n * 3), 0).p; });
  bed(k, under, wide * 0.6);
  k.press(under, wide * 0.62);
  // both ends come out in front and hang
  const auto end = [&](double u, double l, double x) {
    const RingPoint a = at(u, 0);
    const Vec3 top = a.p.clone().addScaledVector(a.n, t * 1.4);
    const Skin skin = k.skinAt(a.p);
    const List<RingPoint> path = fall(k, top, l, 12, t * 1.6, Vec3(x, -1, 0.05).normalize());
    const Vec3 z = a.n.clone().setY(0).normalize(), side = Vec3().crossVectors(Vec3(0, 1, 0), z).normalize();
    const Curve c = curve(placesOf(path));
    ribbon(k, channel, [&](double v, double w) { return RingPoint{c(v).addScaledVector(side, (w * wide) / 2).addScaledVector(z, 0.006 * sin(v * 7 + w)), z}; }, 18, 3, t, skin);
    const Vec3 low = c(1);
    fringe(k, "fringe", mapped(Doubles{-1, -0.5, 0, 0.5, 1}, [&](double w) -> Vec3 { return low.clone().addScaledVector(side, (w * wide) / 2).addScaledVector(z, t * 0.5); }), wide * 0.55, wide * 0.17, skin);
    k.bead("wool", top, {wide * 0.5, wide * 0.42, t * 2}, skin, {.rows = 6, .cols = 10});
  };
  const double root = at(0.02, 0).p.y, drop = max(0.12, (root - k.j("LeftHand")[1]) * 0.8);
  end(0.14 / turns, drop, 0.05);
  end(0.14 / turns + 0.02, drop * 0.78, -0.12);
}

void bowtie(Kit& k) {
  const NeckLine line = neckLine(k);
  double free = 0.66;
  for (const double f : {0.92, 0.88, 0.84, 0.8, 0.76, 0.72, 0.68}) {
    const auto at = line(f);
    const List<RingPoint> q = k.ring(at.p, at.d, 8, 0, true);
    if (q[4].p.distanceTo(at.p) < 1.35 * q[2].p.distanceTo(at.p) + 0.012) { free = f; break; }
  }
  const auto at = line(free);
  const Skin s = k.chain({k.skel.roles.neck.back(), "Head"})(at.p);
  const List<RingPoint> ring = k.strap("collar", at.p, at.d, {.wide = 0.03, .thick = 0.008, .off = 0.003, .cols = 32, .limbs = true, .skin = [&](const Vec3&) { return s; }});
  const RingPoint& q = ring[static_cast<int>(round(double(ring.size()) / 2))];
  const double R = max(0.055, k.need("neck").r);
  const Vec3 y = at.d, z = q.n, x = Vec3().crossVectors(y, z).normalize(), c = q.p.clone().addScaledVector(z, 0.012);
  const auto on = [&](double a, double b, double e = 0) -> Vec3 { return c.clone().addScaledVector(x, a * R).addScaledVector(y, b * R).addScaledVector(z, e * R); };
  // two lobes, gathered at the knot and bulging, with their folds
  const auto high = [&](double v) { return (0.3 + 0.52 * pow(v, 0.75) - 0.12 * pow(v, 6)) * R; };
  const auto deep = [&](double v) { return (0.17 + 0.16 * sin(PI * min(1.0, v * 1.02))) * R; };
  for (const double g : {1.0, -1.0}) {
    sweep(k.sink("silk"), filled(11, [&](int i) { return on(g * (0.1 + 1.24 * (double(i) / 10)), 0.02 * sin(i), 0.1 * sin((double(i) / 10) * PI)); }), [&](double v) { return Girth(high(v), deep(v)); }, s, {.cols = 16, .caps = true, .up = y});
    for (const double b : {-0.42, 0.05, 0.46}) k.cord("knot", mapped(Doubles{0.16, 0.4, 0.68}, [&](double v) { return on(g * (0.1 + 1.24 * v), (b * high(v)) / R * (0.6 + 0.5 * v), 0.1 * sin(v * PI) + (deep(v) / R) * sqrt(1 - pow(b * (0.6 + 0.5 * v), 2)) + 0.004); }), R * 0.018, s, {.cols = 5});
    for (const auto& [a, b] : List<V2>{{0.42, 0.2}, {0.62, -0.3}, {0.86, 0.12}, {0.8, 0.52}, {1.08, -0.18}, {1.1, 0.42}, {1.02, -0.58}}) {
      const double v = (a - 0.1) / 1.24, h = (b * R) / high(v);
      k.lock(on(g * a, b, 0.1 * sin(v * PI) + (deep(v) / R) * sqrt(max(0.05, 1 - h * h)) - 0.03), z, {.len = R * 0.05, .wide = R * 0.062, .thick = 1, .skin = s, .points = 3, .sink = "dot", .belly = 0.7});
    }
    sweep(k.sink("silk"), mapped(Doubles{0, 0.35, 0.75, 1}, [&](double v) { return on(g * (0.12 + 0.34 * v), -0.18 - 0.86 * v, -0.02 + 0.05 * sin(v * 3)); }), [&](double v) { return Girth(R * (0.1 + 0.13 * v), R * 0.035); }, s, {.cols = 8, .caps = true, .up = x});
  }
  k.bead("knot", on(0, 0, 0.12), {R * 0.24, R * 0.27, R * 0.22}, s, {.rows = 8, .cols = 12, .warp = [](Vec3& e) { if (max(abs(e.x), abs(e.y)) > 0.4) e.z *= 1.05; }});
  k.bead("button", ring[static_cast<int>(round(double(ring.size()) * 0.04))].p, 0.008, s, {.rows = 5, .cols = 8});
}

void necklaces(Kit& k) {
  const double len = bodyOf(k.skel).whole();
  const Sleeve lie = sleeve(k, 0.02, 0.96, 24, 32);
  const double t = 0.0095, step = (t * 2.02) / len, low = lerp(0.14, 0.3, hangs(k));
  const auto circle = [&](double f, double off, int n) { return filled(n, [&](int j) { return lie(f, double(j) / n, off).p; }); };
  const std::string_view rows = "mrmbmwmmrmb";
  const double top = min(0.9, low + 0.3 + step * 8);
  // a stack at the root of the neck, and a short one under the chin
  const auto stack = [&](double from, std::string_view what) {
    for (int i = 0; i < int(what.size()); i++) {
      const char w = what[i];
      const double f = from + step * (i + 0.5);
      if (f > 0.95) continue;
      if (w == 'm') sweep(k.sink("metal"), circle(f, t * 0.8, 40), t, k.skinAt, {.closed = true, .cols = 8});
      else {
        List<Vec3> c = circle(f, t * 0.85, 48);
        double all = 0;
        for (int j = 0; j < 48; j++) all += c[j].distanceTo(c[(j + 1) % 48]);
        const int n = static_cast<int>(round(all / (t * 2.15)));
        c.push_back(Vec3(c[0]));
        const Curve way = curve(c);
        for (int j = 0; j < n; j++) { const Vec3 p = way(double(j) / n); k.bead(w == 'r' ? "red" : w == 'b' ? "blue" : j % 3 ? "white" : "red", p, t * 1.04, k.skinAt(p), {.rows = 5, .cols = 7}); }
      }
    }
  };
  stack(low, rows);
  stack(max(top, low + step * (double(rows.size()) + 3)), "mbmrm");
  // coins and drops along the front of the lowest
  for (int i = -5; i <= 5; i++) {
    const RingPoint q = lie(low - step * 0.2, 0.5 + i * 0.045, t * 1.1);
    const Skin s = k.skinAt(q.p);
    const List<RingPoint> way = fall(k, q.p, 0.03, 2, t * 1.1);
    const Vec3 p = way[2].p, n = q.n;
    const double big = i % 2 ? 0.0145 : 0.019;
    k.cord("cord", placesOf(way), 0.0024, s, {.cols = 5});
    k.bead("metal", p, big, s, {.rows = 6, .cols = 12, .warp = [&](Vec3& e) { const double d = e.dot(n); e.addScaledVector(n, -d * 0.78); }});
    k.bead(i % 2 ? "red" : "blue", p.clone().addScaledVector(n, big * 0.18), big * 0.34, s, {.rows = 4, .cols = 7});
  }
}

void warmers(Kit& k) {
  shanks(k, [&](const auto& at, const Skin& skin) {
    const int rows = 20, cols = 18;
    const auto rings = filled(rows + 1, [&](int i) { const double f = lerp(0.03, 0.88, double(i) / rows); return at(f, cols, 0.004 + 0.0045 * (0.5 + 0.5 * sin(i * 1.9)) + 0.006 * smoothstep(0.55, 1, double(i) / rows)); });
    for (int b = 0; b < 5; b++) {
      const int m = rows / 5 + 1;
      Points g(m, cols);
      for (int i = 0; i < m; i++) for (int j = 0; j < cols; j++) { const RingPoint& q = rings[b * 4 + i][j]; g.set(i, j, q.p.clone().addScaledVector(q.n, 0.0022 * (j % 2)), q.n); }
      addGrid(k.sink(b % 2 ? "stripe" : "wool"), m, cols, g.P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &g.H});
    }
    for (const int i : {0, rows}) for (const double e : {-0.35, 0.65}) {
      const double r = i ? 0.0095 : 0.0085;
      sweep(k.sink("cuff"), mapped(rings[i], [&](const RingPoint& q) -> Vec3 { return q.p.clone().add(Vec3(0, (i ? -1 : 1) * e * r * 1.5, 0)); }), r, skin, {.closed = true, .cols = 7});
    }
  });
}

void kneebells(Kit& k) {
  shanks(k, [&](const auto& at, const Skin& skin, int s, bool fore) {
    const List<RingPoint> ring = at(fore ? 0.13 : 0.14, 24, 0.0045);
    const double r = ring[0].p.distanceTo(ring[12].p) / 2;
    struct One { double d, w; const char* ch; };
    for (const One& e : {One{0, 0.0105, "band"}, One{-0.012, 0.0035, "trim"}, One{0.012, 0.0035, "trim"}}) sweep(k.sink(e.ch), mapped(ring, [&](const RingPoint& q) -> Vec3 { return q.p.clone().add(Vec3(0, e.d, 0)); }), Girth(e.w, 0.0045), skin, {.closed = true, .cols = 8});
    for (int i = 0; i < 7; i++) {
      const RingPoint& q = ring[static_cast<int>(round((double(i) / 7) * 24 + 1.5)) % 24];
      jingle(k, "metal", "dark", q.p.clone().addScaledVector(q.n, 0.007).add(Vec3(0, -0.009, 0)), 0.0088 + 0.12 * max(0.0, r - 0.03), skin);
    }
    const RingPoint& out = ring[s > 0 ? 6 : 18];
    tassel(k, "yarn", "trim", out.p.clone().addScaledVector(out.n, 0.011).add(Vec3(0, 0.002, 0)), 0.058, skin);
  }, "fore");
}

void ponchoOf(Kit& k) {
  const double g = k.need("girth").r, t = 0.0075;
  const NeckLine line = neckLine(k);
  double f = 0.5;
  for (const double v : {0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5}) if (line(v).d.y > 0.5) { f = v; break; }
  // (a square with its corners before, behind and at the sides)
  const double more = line(f).p.distanceTo(line(0.1).p) * 0.6;
  const auto far = [&](double a) { const double v = abs(mod(a * 4, 1) - 0.5) * 2; return more + g * (1.45 + 0.6 * pow(v, 1.3)) * (a > 0.35 && a < 0.65 ? 0.92 : 1); };
  // (on a neck that starts level it hangs before the legs, and must not go with them)
  const Fn<Skin(const Vec3&)> skin = f > 0.12 ? k.chain(listOf<Str>(k.skel.names[0], k.skel.roles.front, k.skel.roles.neck)) : k.skinAt;
  const Sheet grid = poncho(k, f, far, {.off = 0.011, .thick = t, .cloth = "cloth", .hem = "hem", .skin = skin});
  const int n = static_cast<int>(grid.size()), last = static_cast<int>(grid[0].size()) - 1;
  List<Vec3> edge = mapped(grid, [&](const List<Vec3>& c) { return c[last]; });
  edge.push_back(grid[0][last]);
  fringe(k, "fringe", edge, g * 0.24, g * 0.075, skin, 0.06);
  // a row of diamonds round it, each with a dot
  for (int j = 0; j < n; j += 4) {
    const List<Vec3>& c = grid[j];
    const int i = 10;
    const Vec3 p = c[i], x = grid[(j + 1) % n][i].clone().sub(grid[(j + n - 1) % n][i]), y = c[i - 2].clone().sub(c[i + 2]);
    Vec3 z = Vec3().crossVectors(x, y).normalize();
    if (z.dot(k.flesh.normal(p, {}, true)) < 0) z.negate();
    const double w = min(0.03, x.length() * 0.62), h = min(0.034, y.length() * 0.34);
    const Skin s = skin(p);
    const Vec3 dir = y.clone().normalize(), e = Vec3().crossVectors(z, dir).normalize();
    struct One { const char* ch; double q, o; };
    for (const One& m : {One{"diamond", 1, 0.0022}, One{"dot", 0.42, 0.0045}}) k.bead(m.ch, p.clone().addScaledVector(z, m.o), 1, s, {.rows = 4, .cols = 4, .warp = [&](Vec3& v) { const V3 was = v.toArray(); v.set(0, 0, 0).addScaledVector(e, was[0] * w * m.q).addScaledVector(dir, was[2] * h * m.q).addScaledVector(z, was[1] * 0.0035); }});
  }
}

void eartassels(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const double hs = b.hs;
  const Curve c = curve(b.ear);
  const Str name = k.skel.roles.ears[0];
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + name);
    Vec3 p = c(0.52), d = c(0.62).sub(c(0.42)).normalize(), out = Vec3(1, 0, 0).addScaledVector(d, -d.x).normalize();
    for (Vec3* v : {&p, &d, &out}) v->x *= s;
    // sewn through the ear, three colours to a side, each a little lower
    const char* yarns[] = {"pink", "yellow", "blue"};
    for (int i = 0; i < 3; i++) {
      const Vec3 q = p.clone().addScaledVector(d, (i - 1) * 0.012 * hs).addScaledVector(out, (0.013 + 0.004 * i) * hs).add(Vec3(0, 0, (1 - i) * 0.012 * hs));
      k.cord("thread", {p.clone().addScaledVector(out, -0.008 * hs), p.clone().addScaledVector(out, 0.009 * hs), q}, 0.0022 * hs, skin, {.cols = 5});
      tassel(k, yarns[i], "knot", q, (0.058 + 0.012 * i) * hs, skin);
    }
    k.bead("knot", p.clone().addScaledVector(out, -0.01 * hs), 0.007 * hs, skin, {.rows = 5, .cols = 8});
  });
}

void panniers(Kit& k) {
  const double g = k.need("girth").r, t = 0.008, z0 = k.j("Body")[2], by = k.j("Body")[1];
  const List<V3> line = evenLine(k, 0.2, 0.84, 8);
  const double low = by - g * 0.55;
  const Sheet out = k.cover("blanket", line, {.reach = downTo(k, line, low), .off = t * 0.6, .thick = t, .rows = 18, .cols = 28, .hem = "hem"});
  const int cols = static_cast<int>(out[0].size());
  const Skin body = k.on("Body");
  for (const int j : {0, cols - 1}) fringe(k, "yarn", mapped(out, [&](const List<Vec3>& r) { return r[j]; }), g * 0.2, g * 0.07, k.trunkAt, 0.05);
  girth(k, "strap", "metal", k.need("girth").at.z, g * 0.16, t, t * 2.2);
  for (const int s : {1, -1}) {
    const Vec3 q = *k.flesh.hit({0, by - 0.05, z0}, {double(s), 0, 0}, 2, true);
    const double w = g * 0.34, h = g * 0.68, l = g * 0.62, top = topAt(k, z0).y, y = top - max(g * 0.95, topAt(k, z0).y - by - g * 0.05);
    const Vec3 c(q.x + s * (w * 0.5 + t * 2), y - h * 0.32, z0);
    // the bag: full below, drawn in at its mouth
    k.bead("bag", c, 1, body, {.rows = 14, .cols = 24, .warp = [&](Vec3& v) { const double Y = v.y; v.set(signedPow(v.x, 0.6) * w * 0.55 * (Y > 0 ? 1 - 0.35 * Y : 1), signedPow(Y, 0.55) * h * 0.55, signedPow(v.z, 0.45) * l * 0.55 * (Y > 0 ? 1 - 0.12 * Y : 1)); }});
    // its flap, two straps with buckles, and a tassel at either corner
    const double face = c.x + s * w * 0.5;
    sweep(k.sink("flap"), {Vec3(q.x + s * t * 2, c.y + h * 0.5, z0), Vec3(c.x, c.y + h * 0.585, z0), Vec3(face - s * w * 0.12, c.y + h * 0.48, z0), Vec3(face + s * 0.004, c.y + h * 0.22, z0), Vec3(face + s * 0.007, c.y + h * 0.02, z0)}, [&](double f) { return Girth(l * (0.53 - 0.06 * f), 0.006); }, body, {.cols = 10, .caps = true, .up = {0, 0, 1}});
    for (const double dz : {-0.28, 0.28}) {
      const double zz = z0 + dz * l;
      band(k, "strap", {Vec3(c.x, c.y + h * 0.6, zz), Vec3(face - s * w * 0.08, c.y + h * 0.5, zz), Vec3(face + s * 0.012, c.y + h * 0.2, zz), Vec3(face + s * 0.013, c.y - h * 0.22, zz)}, g * 0.075, 0.007, body, {0, 0, 1});
      buckle(k, "metal", {Vec3(face + s * 0.018, c.y - h * 0.04, zz), Vec3(s, 0, 0)}, g * 0.12, Vec3(0, 1, 0), body);
      // over the back to its fellow
      List<Vec3> over = side(k, zz, s, c.y + h * 0.75, t * 2.6);
      over.push_back(Vec3(c.x - s * w * 0.1, c.y + h * 0.61, zz));
      band(k, "strap", over, g * 0.075, 0.007, k.trunkAt, {0, 0, 1});
    }
    for (const int dz : {-1, 1}) tassel(k, "yarn", "knot", Vec3(c.x + s * w * 0.2, c.y - h * 0.46, z0 + dz * l * 0.46), g * 0.3, body);
  }
  // the rug, rolled up behind
  const double zr = lerp(k.j("Loin")[2], k.j("Hips")[2], 0.25), R = g * 0.23, W = g * 0.95;
  const Vec3 c = topAt(k, zr).add(Vec3(0, R + t, 0));
  const Skin lo = k.on("Loin");
  sweep(k.sink("rug"), mapped(Doubles{-1, -0.98, -0.5, 0, 0.5, 0.98, 1}, [&](double v) -> Vec3 { return c.clone().add(Vec3(v * W, -v * v * R * 0.5, 0)); }), [&](double f) { return Girth(R * (f < 0.01 || f > 0.99 ? 0.86 : 1)); }, lo, {.cols = 18, .caps = true});
  for (const int s : {1, -1}) {
    k.cord("hem", filled(40, [&](int i) -> Vec3 { const double a = i * 0.42, r = R * (0.94 - 0.022 * i); return c.clone().add(Vec3(s * (W + 0.0065), -R * 0.5 + cos(a) * r, sin(a) * r)); }), 0.0042, lo, {.cols = 5});
    sweep(k.sink("strap"), loop(18, [&](double a, double b) { return c.clone().add(Vec3(s * W * 0.55, -R * 0.15 + a * (R + 0.003), b * (R + 0.003))); }), Girth(g * 0.05, 0.005), lo, {.closed = true, .cols = 8, .up = {1, 0, 0}});
    List<Vec3> down{c.clone().add(Vec3(s * W * 0.55, -R * 1.05, R * 0.3))};
    for (const Vec3& p : side(k, zr + R * 0.3, s, low + g * 0.25, t * 2.4)) if (abs(p.x) > W * 0.55) down.push_back(p);
    band(k, "strap", down, g * 0.07, 0.007, k.trunkAt, {0, 0, 1});
  }
}

void headstall(Kit& k) {
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, slope = body.slope;
  const Skin s = k.on("Head");
  const auto z = [&](double v) { return faceAt(k, v); };
  const Vec3 d(0, -sin(slope * DEG), cos(slope * DEG)), u(0, d.z, -d.y);
  const double w = 0.0135 * hs, t = 0.0036 * hs;
  const Fn<Skin(const Vec3&)> stiff = [&](const Vec3&) { return s; };
  const auto lay = [&](const char* channel, const Vec3& c, double wide, double off, const Opt<V2>& arc, const Fn<Skin(const Vec3&)>& skin) { return k.strap(channel, c, d, {.wide = wide, .thick = t, .off = off, .cols = 32, .limbs = true, .arc = arc, .skin = skin}); };
  // round the nose and over the brow, each band edged on both sides
  const V2 open{-118, 118};
  const Vec3 cn(h(0, -0.008, z(0.36))), cb(h(0, 0, 0.048));
  const List<RingPoint> nose = lay("band", cn, w, 0.001, {}, k.skinAt), brow = lay("band", cb, w * 1.15, 0.001, open, stiff);
  for (const double e : {-1.0, 1.0}) lay("trim", cn.clone().addScaledVector(d, e * w * 0.56), w * 0.2, 0.0014, {}, k.skinAt), lay("trim", cb.clone().addScaledVector(d, e * w * 0.63), w * 0.2, 0.0014, open, stiff);
  // (the throat's cord goes under the chin, also where the neck goes straight down behind it)
  const double lead = (slope - (k.opt("humps").empty() ? 0 : 34)) * DEG;
  k.strap("rope", h(0, 0, 0.05), Vec3(0, -sin(lead), cos(lead)), {.wide = w * 0.42, .thick = t, .off = 0.001, .cols = 32, .limbs = true, .arc = V2{112, 248}, .skin = stiff});
  const auto lie = [&](const V3& from, const Vec3& to, double off) { const auto on = k.flesh.hit(from, to, 0.6); const Vec3 p = on ? *on : Vec3(from), n = k.flesh.normal(p.x, p.y, p.z); return RingPoint{p.clone().addScaledVector(n, off), n}; };
  for (const double g : {1.0, -1.0}) {
    const List<RingPoint> cheek = filled(9, [&](int i) { return lie(h(0, lerp(-0.008, -0.006, double(i) / 8), lerp(z(0.36), 0.048, double(i) / 8)), Vec3(g, 0, 0), t * 0.6); });
    const RingPoint &c = cheek[0], &b = cheek[8];
    band(k, "band", placesOf(cheek), w * 0.9, t * 1.6, s, u);
    // a ring where the bands meet, a pompon by the ear and a tassel at the cheek
    sweep(k.sink("metal"), loop(14, [&](double x, double y) { return c.p.clone().add(Vec3(g * t, 0, 0)).addScaledVector(u, x * w * 0.75).addScaledVector(d, y * w * 0.75); }), 0.0023 * hs, k.skinAt(c.p), {.closed = true, .cols = 6});
    tassel(k, "tassel", "knot", c.p.clone().add(Vec3(g * 0.006 * hs, -0.006 * hs, 0)), 0.062 * hs, k.skinAt(c.p));
    pompon(k, "pompon", b.p.clone().addScaledVector(b.n, 0.006 * hs), 0.0125 * hs, s);
    tassel(k, "tassel", "knot", b.p.clone().addScaledVector(b.n, 0.007 * hs).add(Vec3(0, -0.012 * hs, 0)), 0.075 * hs, s);
  }
  // down the middle of the face, with a row of brass, and a crest of pompons on the brow
  const List<RingPoint> mid = filled(9, [&](int i) { return lie(h(0, 0, lerp(0.048, z(0.36), double(i) / 8)), u, t * 0.6); });
  band(k, "band", placesOf(mid), w * 0.95, t * 1.6, s, {1, 0, 0});
  for (const int i : {2, 4, 6}) k.bead("metal", mid[i].p.clone().addScaledVector(mid[i].n, t * 0.8), 0.0048 * hs, s, {.rows = 5, .cols = 8});
  for (int i = 0; i < 5; i++) {
    const double a = 26 * (i - 2);
    const RingPoint& q = brow[static_cast<int>(round(((a + 118) / 236) * double(brow.size() - 1)))];
    pompon(k, i % 2 ? "pompon2" : "pompon", q.p.clone().addScaledVector(q.n, 0.007 * hs), (a ? 0.0115 : 0.015) * hs, s);
  }
  // the rope from under the chin, wound once round the neck and tied, so that nobody treads on it
  const RingPoint& chin = nose[static_cast<int>(round(double(nose.size()) / 2))];
  const Sleeve over = sleeve(k, 0.34, 0.96, 16);
  const Vec3 a = chin.p.clone().addScaledVector(chin.n, 0.003 * hs);
  const double rope = 0.0048 * hs, wool = k.opt("humps") == "none" ? 0.01 : 0;
  const List<RingPoint> turn = filled(17, [&](int i) { return over(0.83 - 0.0065 * i, 0.4 - i * 0.066, rope * 1.1 + wool); });
  const Vec3 b = turn[0].p;
  const RingPoint& e = turn[16];
  const Vec3 tie = e.p.clone().addScaledVector(e.n, rope * 1.6);
  const double drop = min(0.34, (0.09 * hs) / body.whole());
  const List<RingPoint> tail = mapped(Doubles{0, 0.34, 0.67, 1}, [&](double v) { return over(0.726 - v * drop, 0.4 - 16 * 0.066, rope * 1.4 + wool); });
  bed(k, placesOf(listOf<RingPoint>(turn, tail)), 0.026 + wool);
  k.press(placesOf(turn), 0.026 + wool);
  k.cord("rope", listOf<Vec3>(a, a.clone().lerp(b, 0.45).add(Vec3(0.006, -0.05 * hs, 0)), placesOf(turn)), rope, k.skinAt, {.cols = 7});
  k.bead("rope", tie, {rope * 2.1, rope * 2.4, rope * 1.8}, k.skinAt(e.p), {.rows = 6, .cols = 9});
  k.cord("rope", placesOf(tail), rope, k.skinAt, {.cols = 7});
  tassel(k, "pompon2", "knot", tail[3].p, 0.045 * hs, k.skinAt(tail[3].p), tail[3].p.clone().sub(tail[2].p));
  sweep(k.sink("metal"), loop(12, [&](double x, double y) { return a.clone().add(Vec3(x * 0.008 * hs, y * 0.008 * hs - 0.005 * hs, 0)); }), 0.0022 * hs, k.skinAt(chin.p), {.closed = true, .cols = 6});
}

void muzzlenet(Kit& k) {
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, slope = body.slope;
  const auto z = [&](double v) { return faceAt(k, v); };
  const Vec3 d(0, -sin(slope * DEG), cos(slope * DEG));
  const Skin s = k.on("Head");
  const int M = 9, R = 4;
  const double off = 0.007 * hs;
  List<List<Vec3>> rings = filled(R + 1, [&](int i) { const double v = lerp(0.42, 0.95, double(i) / R); return wrap(k, h(0, -0.016 - 0.01 * v, z(v)), d, M * 2, off, 0.11 * hs); });
  const Vec3 tip(h(0, -0.022, z(1) + 0.012));
  rings.push_back(mapped(rings[R], [&](const Vec3& p) -> Vec3 { return p.clone().lerp(tip, 0.42).addScaledVector(d, 0.008 * hs); }));
  const int S = static_cast<int>(rings.size());
  // meshes on the bias: every cord goes one step round for one step on
  for (const int w : {1, -1}) for (int j = 0; j < M; j++) k.cord("net", listOf<Vec3>(mapped(rings, [&](const List<Vec3>& r, int i) { return r[(((j * 2 + w * i) % (M * 2)) + M * 2) % (M * 2)]; }), tip), 0.003 * hs, k.skinAt, {.cols = 5});
  for (int i = 1; i < S; i++) for (int j = 0; j < M; j++) k.bead("knot", rings[i][(j * 2 + (i % 2)) % (M * 2)], 0.0052 * hs, k.skinAt, {.rows = 5, .cols = 7});
  k.bead("knot", tip, 0.006 * hs, k.skinAt, {.rows = 5, .cols = 8});
  sweep(k.sink("rim"), rings[0], 0.0046 * hs, k.skinAt, {.closed = true, .cols = 8});
  // held up by a band behind the ears
  for (const double g : {1.0, -1.0}) {
    const List<Vec3> p = mapped(Doubles{0, 0.25, 0.5, 0.75, 1}, [&](double v) -> Vec3 {
      const V3 from = h(0, lerp(-0.016, 0.006, v), lerp(z(0.42), 0.026, v));
      const auto on = k.flesh.hit(from, {g, 0, 0}, 0.5);
      const Vec3 q = on ? *on : Vec3(from), n = k.flesh.normal(q.x, q.y, q.z);
      return q.clone().addScaledVector(n, 0.002 * hs);
    });
    band(k, "rim", p, 0.009 * hs, 0.0045 * hs, s, {0, d.z, -d.y});
    tassel(k, "yarn", "knot", p[0].clone().add(Vec3(g * 0.006 * hs, 0, 0)), 0.05 * hs, k.skinAt(p[0]));
  }
  k.strap("rim", h(0, 0.004, 0.024), d, {.wide = 0.009 * hs, .thick = 0.0035 * hs, .off = 0.001, .limbs = true, .arc = V2{-96, 96}, .skin = [&](const Vec3&) { return s; }});
}

void sunhat(Kit& k) {
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, slope = body.slope;
  const bool humps = !k.opt("humps").empty();
  const Skin s = k.on("Head");
  const Vec3 top = *k.flesh.hit(h(0, 0.01, 0.03), {0, 1, 0}, 0.5);
  const double tilt = ((slope - 14) * 0.45 - (humps ? 7 : 0)) * DEG;
  const Vec3 x(1, 0, 0), y(0, cos(tilt), sin(tilt)), z(0, -sin(tilt), cos(tilt)), c = top.clone().addScaledVector(y, (body.ear.back()[1] > body.ear[0][1] + 0.03 * hs ? -0.002 : 0.012) * hs);
  const Mat4 m = Mat4().makeBasis(x, y, z).setPosition(c);
  const double R = 0.152 * hs, r = 0.056 * hs;
  const auto on = [&](double a, double rr, double u) -> Vec3 { return c.clone().addScaledVector(x, sin(a) * rr).addScaledVector(z, cos(a) * rr).addScaledVector(y, u); };
  const auto wave2 = [&](double a, double rr) { return ((rr - r) / (R - r)) * hs * (0.009 * sin(a * 3 + 1) - 0.011 * cos(a * 2)); };
  const List<V2> rows = scaled({{0.001, 0.071}, {0.022, 0.07}, {0.042, 0.063}, {0.0525, 0.05}, {0.056, 0.026}, {0.058, 0.004}, {0.072, 0.0}, {0.092, -0.0015}, {0.112, -0.004}, {0.132, -0.009}, {0.152, -0.016}}, hs, hs);
  const auto warp = [&](Vec3& p, double a) { const double d = hypot(p.x, p.z); if (d > r * 1.05) p.y += wave2(a, d); };
  // (a lathe's profile goes upwards for its outside, and down for its inside)
  lathe(k.sink("straw"), animals::turned(rows), m, s, {.cols = 40, .warp = warp});
  lathe(k.sink("straw"), mapped(rows, [&](const V2& p, int i) -> V2 { return {max(0.001, p[0] - (i < 6 ? 0.003 * hs : 0)), p[1] - 0.0035 * hs}; }), m, s, {.cols = 40, .warp = warp});
  sweep(k.sink("edge"), filled(48, [&](int i) { const double a = (double(i) / 48) * TAU; Vec3 p(cos(a) * R, 0, sin(a) * R); warp(p, a); p.y -= 0.0175 * hs; p.applyMatrix4(m); return p; }), 0.0042 * hs, s, {.closed = true, .cols = 7});
  // rings of plaiting, the ribbon, and a flower on it
  const auto round_ = [&](double a, double b) { return loop(36, [&](double u, double w) { return c.clone().addScaledVector(x, u * a * hs).addScaledVector(z, w * a * hs).addScaledVector(y, b * hs); }); };
  sweep(k.sink("edge"), round_(0.046, 0.0605), 0.0018 * hs, s, {.closed = true, .cols = 5});
  sweep(k.sink("edge"), round_(0.0575, 0.034), 0.0018 * hs, s, {.closed = true, .cols = 5});
  sweep(k.sink("band"), round_(0.0592, 0.0145), Girth(0.0098 * hs, 0.0026 * hs), s, {.closed = true, .cols = 8, .up = y});
  const Vec3 f = on(0.75, 0.064 * hs, 0.017 * hs), n = Vec3(sin(0.75), 0.25, cos(0.75)).normalize(), e = Vec3().crossVectors(Vec3(0, 1, 0), n).normalize(), u = Vec3().crossVectors(n, e);
  for (int i = 0; i < 9; i++) {
    const double a = (double(i) / 9) * TAU;
    const Vec3 d = e.clone().multiplyScalar(cos(a)).addScaledVector(u, sin(a));
    k.lock(f.clone().addScaledVector(d, 0.003 * hs), d.clone().addScaledVector(n, 0.3), {.len = 0.023 * hs, .wide = 0.0068 * hs, .thick = 0.35, .flat = Vec3().crossVectors(n, d), .skin = s, .points = 4, .sink = "petal", .belly = 0.62});
  }
  k.bead("heart", f.clone().addScaledVector(n, 0.004 * hs), 0.0075 * hs, s, {.rows = 6, .cols = 9});
  for (const double v : {0.35, -0.3}) k.cord("band", {f, on(0.75 + v, 0.078 * hs, 0.004 * hs), on(0.75 + v * 2.1, 0.108 * hs, 0.002 * hs)}, Girth(0.0018 * hs, 0.0068 * hs), s, {.cols = 6, .up = y});
  // a hem round every hole
  for (const Hole& line : holes(k)) {
    const Curve at = curve(line.pts);
    // (where the line comes out through the straw: from under it to over it)
    const double hit = [&] {
      bool out = true;
      for (int i = 0; i <= 60; i++) {
        const Vec3 p = at(double(i) / 60).sub(c);
        const double q = hypot(p.x, p.dot(z)), hh = p.dot(y), lid = q < r ? 0.066 * hs * sqrt(max(0.0, 1 - pow(q / r, 4))) : 0.0;
        if (hh > lid && !out) return double(i) / 60;
        out = i ? hh - lid > 0 : hh > lid;
      }
      return -1.0;
    }();
    if (hit < 0) continue;
    for (const double g : {1.0, -1.0}) {
      Vec3 p = at(hit), d = at(min(1.0, hit + 0.05)).sub(at(max(0.0, hit - 0.05))).normalize();
      p.x *= g, d.x *= g;
      const Vec3 a = Vec3().crossVectors(d, Vec3(0, 0, 1)).normalize(), b = Vec3().crossVectors(d, a);
      sweep(k.sink("hem"), loop(14, [&](double v, double w) { return p.clone().addScaledVector(a, v * line.r[0]).addScaledVector(b, w * line.r[1]); }), 0.0036 * hs, s, {.closed = true, .cols = 6});
    }
  }
  k.press(filled(60, [&](int i) { return on(i * 2.4, sqrt(double(i) / 60) * 0.07 * hs, 0.004 * hs); }), 0.02 * hs);
  // (under the chin, where a neck goes straight down behind it)
  const double lead = humps ? 34 : 0;
  const List<RingPoint> cord = k.strap("cord", h(0, -0.005, 0.066), Vec3(0, -sin((slope - lead) * DEG), cos((slope - lead) * DEG)), {.wide = 0.007 * hs, .thick = 0.004 * hs, .off = 0.002, .limbs = true, .arc = lead ? V2{30, 330} : V2{58, 302}, .round = true, .skin = [&](const Vec3&) { return s; }});
  bed(k, placesOf(cord), 0.03);
}

void howdah(Kit& k) {
  const double g = k.need("girth").r, t = 0.0075, zc = k.j("Body")[2] + 0.005, W = g * 0.92, L = g * 1.12;
  const Skin body = k.on("Body");
  const List<V3> line = evenLine(k, 0.12, 0.86, 9);
  const Sheet out = k.cover("cloth", line, {.reach = downTo(k, line, k.j("Body")[1] - g * 0.7), .off = t * 0.6, .thick = t, .rows = 20, .cols = 28, .hem = "hem"});
  const int cols = static_cast<int>(out[0].size());
  for (const int j : {0, cols - 1}) fringe(k, "fringe", mapped(out, [&](const List<Vec3>& r) { return r[j]; }), g * 0.24, g * 0.075, k.trunkAt, 0.05);
  for (const int e : {1, -1}) sweep(k.sink("hem"), mapped(Sheet(out.begin() + 1, out.end() - 1), [&](const List<Vec3>& r) { Vec3 q = above(r, e, g * 0.24); q.setX(q.x + sign(q.x) * t * 0.4); return q; }), Girth(g * 0.035, t * 0.5), k.trunkAt, {.cols = 6});
  for (const double z : {k.need("girth").at.z, zc - L * 0.3}) girth(k, "strap", "metal", z, g * 0.13, t, t * 2.2);
  // the floor stands level on four feet, whatever the back under it does
  double most = -INF;
  for (const double v : {-1.0, -0.5, 0.0, 0.5, 1.0}) most = max(most, topAt(k, zc + v * L).y);
  const double high = most + g * 0.12, pole = g * 1.6, th = g * 0.06;
  const auto B = [&](double x, double y, double z, double a, double b, double c) { box(k.sink("wood"), Mat4().makeRotationX(0).setPosition(x, y, z), {a, b, c}, body); };
  B(0, high, zc, W * 2, th, L * 2);
  for (const double s : {1.0, -1.0}) B(s * W * 0.94, high + th * 0.9, zc, th * 1.1, th * 1.3, L * 2.08), B(0, high + th * 0.9, zc + s * L * 0.98, W * 2.02, th * 1.3, th * 1.1);
  for (const double s : {1.0, -1.0}) for (const double e : {1.0, -1.0}) {
    const double x = s * W * 0.94, z = zc + e * L * 0.96;
    const Vec3 a = topAt(k, z - e * g * 0.12), side = *k.flesh.hit({0, a.y - g * 0.34, z - e * g * 0.12}, {s, 0, 0}, 2, true);
    k.cord("wood", {Vec3(side.x + s * t * 1.6, side.y, side.z), Vec3(lerp(side.x, x, 0.6), lerp(side.y, high, 0.55), lerp(side.z, z, 0.5)), Vec3(x * 0.98, high, z)}, g * 0.05, body, {.cols = 8});
    // turned poles with a brass ball on the top
    lathe(k.sink("wood"), scaled({{0.05, 0}, {0.05, 0.12}, {0.034, 0.16}, {0.045, 0.2}, {0.034, 0.24}, {0.032, 0.6}, {0.044, 0.64}, {0.032, 0.68}, {0.03, 1}, {0.001, 1}}, g, pole), Mat4().setPosition(x, high + th, z), body, {.cols = 9});
    for (int i = 1; i < 5; i++) k.cord("wood", {Vec3(x, high + th, zc + e * L * 0.96 * (double(i) / 5)), Vec3(x, high + g * 0.4, zc + e * L * 0.96 * (double(i) / 5))}, g * 0.02, body, {.cols = 5});
  }
  for (const double s : {1.0, -1.0}) {
    k.cord("wood", {Vec3(s * W * 0.94, high + g * 0.42, zc - L * 0.96), Vec3(s * W * 0.94, high + g * 0.42, zc + L * 0.96)}, g * 0.032, body, {.cols = 7});
    for (int i = -3; i <= 3; i++) k.cord("wood", {Vec3((double(i) / 4) * W * 0.94, high + th, zc - L * 0.96), Vec3((double(i) / 4) * W * 0.94, high + g * 0.42, zc - L * 0.96)}, g * 0.02, body, {.cols = 5});
  }
  k.cord("wood", {Vec3(-W * 0.94, high + g * 0.42, zc - L * 0.96), Vec3(W * 0.94, high + g * 0.42, zc - L * 0.96)}, g * 0.032, body, {.cols = 7});
  const auto pillow = [&](double x, double y, double z, double a, double b, double c, double turn) { k.bead("cushion", {x, y, z}, 1, body, {.rows = 8, .cols = 16, .warp = [=](Vec3& v) { v.set(signedPow(v.x, 0.5) * a, v.y * b, signedPow(v.z, 0.5) * c); }, .turn = {turn, 0, 0}}); };
  pillow(0, high + g * 0.13, zc + L * 0.05, W * 0.8, g * 0.1, L * 0.78, 0);
  for (const double x : {-0.42, 0.42}) pillow(x * W, high + g * 0.4, zc - L * 0.7, W * 0.36, g * 0.09, g * 0.26, -72);
  // the roof, tented up to a knob, with a scalloped edge
  const double y0 = high + th + pole;
  const int n = 32, R = 9;
  const auto RY = [&](double f) { return y0 + g * (0.02 + 0.62 * pow(1 - f, 1.35)); };
  const auto square = [&](double a) -> V2 { const double c = cos(a), s = sin(a), m = pow(pow(abs(c), 7) + pow(abs(s), 7), -1.0 / 7); return {c * m * W * 1.12, s * m * L * 1.1}; };
  for (const double sign : {1.0, -1.0}) {
    const double lift = sign > 0 ? 0 : -g * 0.03;
    Points q(R, n);
    for (int i = 0; i < R; i++) for (int j = 0; j < n; j++) {
      const double f = max(0.02, double(i) / (R - 1));
      const auto [x, z] = square((double(j) / n) * TAU);
      q.set(i, j, Vec3(x * f, RY(f) + lift, zc + z * f), Vec3(x * 0.4 * sign, sign * 0.3, z * 0.4 * sign));
    }
    addGrid(k.sink("roof"), R, n, q.P, [&](int, int) -> const Skin& { return body; }, {.closed = true, .hint = &q.H});
  }
  List<Vec3> rim = filled(48, [&](int j) { const auto [x, z] = square((double(j) / 48) * TAU); return Vec3(x, RY(1) - g * 0.015, zc + z); });
  sweep(k.sink("hem"), rim, g * 0.045, body, {.closed = true, .cols = 7});
  rim.push_back(Vec3(rim[0]));
  fringe(k, "fringe", rim, g * 0.24, g * 0.09, body);
  k.bead("metal", {0, RY(0) + g * 0.05, zc}, g * 0.09, body, {.rows = 8, .cols = 12});
  k.spike("metal", {{0, RY(0) + g * 0.08, zc}, {0, RY(0) + g * 0.2, zc}, {0, RY(0) + g * 0.34, zc}}, g * 0.04, body, {.cols = 8, .steps = 4});
  for (const double s : {1.0, -1.0}) for (const double e : {1.0, -1.0}) tassel(k, "fringe", "metal", Vec3(s * W * 1.02, RY(1) - g * 0.06, zc + e * L * 1.0), g * 0.34, body);
}

List<WearDef> things() {
  using namespace LOOKS;
  const List<Str> both{"giraffe", "camel"};
  return {
    {.id = "giraffe-scarf", .label = "A very long scarf", .about = "Four metres of knitting, wound round and round, and the fringe still hangs to its knees.", .slot = "neck",
     .channels = {{"wool", knit("#c23b32")}, {"stripe", knit("#f0dfb8")}, {"fringe", knit("#c23b32")}}, .for_ = both, .build = scarf},
    {.id = "giraffe-bowtie", .label = "Bow tie", .about = "Tied where a neck ends, which is a long way up.", .slot = "neck",
     .channels = {{"silk", cloth("#7a2f6b")}, {"dot", cloth("#f3e3c0")}, {"knot", cloth("#642457")}, {"collar", cloth("#f4efe4")}, {"button", metal("#d9b75a")}}, .for_ = both, .build = bowtie},
    {.id = "giraffe-necklaces", .label = "A stack of necklaces", .about = "Coils of brass and rows of beads, one for every year, with coins on the lowest.", .slot = "neck",
     .channels = {{"metal", metal("#d2a13c")}, {"red", {"plastic", "#b7322b"}}, {"blue", {"plastic", "#2f5f93"}}, {"white", {"plastic", "#f1e8d4"}}, {"cord", leather("#3c2a20")}}, .for_ = both, .build = necklaces},
    {.id = "giraffe-warmers", .label = "Leg warmers", .about = "Ribbed and striped, slouching over the hooves: nobody has more leg to keep warm.", .slot = "feet",
     .channels = {{"wool", knit("#3f7f86")}, {"stripe", knit("#f1c95c")}, {"cuff", knit("#d95f43")}}, .for_ = both, .build = warmers},
    {.id = "camel-kneebells", .label = "Bells at the knee", .about = "A plaited band under each foreknee, with brass bells: heard before it is seen.", .slot = "feet",
     .channels = {{"band", braid("#a5312c")}, {"trim", cloth("#e5c266")}, {"metal", metal("#d5a541")}, {"dark", leather("#33261c")}, {"yarn", knit("#2f6b74")}}, .for_ = both, .build = kneebells},
    {.id = "camel-poncho", .label = "Poncho", .about = "Woven in stripes, a hole for the neck in the middle, its corners over the shoulders.", .slot = "body",
     .channels = {{"cloth", {"stripe", "#b5432f"}}, {"hem", braid("#f0dcae")}, {"diamond", cloth("#2f6f7a")}, {"dot", cloth("#efc24e")}, {"fringe", knit("#f0dcae")}}, .for_ = both, .build = ponchoOf},
    {.id = "camel-eartassels", .label = "Ear tassels", .about = "Bright yarn through the ears, as every herd has its own.", .slot = "head",
     .channels = {{"pink", knit("#d8397b")}, {"yellow", knit("#f0bd35")}, {"blue", knit("#2d7fa8")}, {"knot", knit("#f4ead2")}, {"thread", braid("#c22f3a")}}, .for_ = both, .build = eartassels},
    {.id = "camel-panniers", .label = "Woven bags", .about = "A striped blanket and two bags on it, a rolled rug behind and tassels at every corner.", .slot = "back",
     .channels = {{"blanket", {"stripe", "#a93a55"}}, {"hem", braid("#f0d89a")}, {"bag", {"stripe", "#3d6f8e"}}, {"flap", cloth("#d9873a")}, {"yarn", knit("#e9b93c")}, {"knot", knit("#f4ead2")}, {"strap", leather("#6a4129")}, {"metal", metal("#c9a550")}, {"rug", {"check", "#7d3b68"}}}, .for_ = both, .build = panniers},
    {.id = "camel-headstall", .label = "Woven headstall", .about = "Bands of braid with pompons on the brow, tassels at the cheeks and a rope to lead it by.", .slot = "face",
     .channels = {{"band", braid("#a8302f")}, {"trim", cloth("#edc55a")}, {"pompon", knit("#e0862f")}, {"pompon2", knit("#2f7f8c")}, {"tassel", knit("#c23a5e")}, {"knot", cloth("#edc55a")}, {"rope", braid("#d9c08a")}, {"metal", metal("#c9a24a")}}, .for_ = both, .build = headstall},
    {.id = "camel-muzzlenet", .label = "Muzzle net", .about = "Knotted cord round the lips: for one who eats the load, or bites, or spits.", .slot = "face",
     .channels = {{"net", braid("#e0c684")}, {"rim", braid("#8a4a2e")}, {"knot", cloth("#e0c684")}, {"yarn", knit("#c4453a")}}, .for_ = both, .build = muzzlenet},
    {.id = "giraffe-sunhat", .label = "Sun hat", .about = "A wide straw hat with holes cut for whatever comes out of the top of its owner.", .slot = "head",
     .channels = {{"straw", wood("#e2bf6c")}, {"edge", braid("#c89a48")}, {"band", cloth("#c43d4f")}, {"hem", cloth("#f3e6c8")}, {"petal", cloth("#f6f0df")}, {"heart", knit("#e8b130")}, {"cord", braid("#c43d4f")}}, .for_ = both, .build = sunhat},
    {.id = "giraffe-howdah", .label = "Howdah", .about = "A seat with a roof on a fringed cloth: four poles, a rail, cushions, and the best view there is.", .slot = "back",
     .channels = {{"cloth", cloth("#7c2740")}, {"hem", braid("#e5b84f")}, {"fringe", knit("#e5b84f")}, {"wood", wood("#8c5a33")}, {"roof", {"stripe", "#c4553a"}}, {"cushion", cloth("#2f6d74")}, {"metal", metal("#d8ac49")}, {"strap", leather("#5b3826")}}, .for_ = both, .build = howdah},
  };
}
}  // namespace

}  // namespace fx::animals::longnecks

namespace fx {
void bring_animals_longnecks() {
  static const bool once = [] { animals::registerWear(animals::longnecks::things()); return true; }();
  (void)once;
}
}  // namespace fx
