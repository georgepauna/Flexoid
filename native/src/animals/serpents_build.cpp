#include "serpents.h"

// (the built half of `serpents.ts`: the flesh along the line, the scales on it, and what is worn round it; the skeleton and how it lies
// are in `serpents.cpp`)
namespace fx::animals::serpents {

namespace {

double frac(double v) { return v - floor(v); }
/** How many scales there are to every place of the middle line: they grow with the body. */
const Doubles& count(const SerpentSkel& k, double key, double wide) {
  Doubles t(FINE + 1);
  for (int i = 0; i < FINE; i++) t[i + 1] = t[i] + k.long_ / FINE / (max(0.006, k.thick(((i + 0.5) * k.long_) / FINE)) * wide);
  return k.counts[key] = std::move(t);
}
/** Where on the middle line (0 to 1) so many of them have been, near place `i`. */
double back(const Doubles& t, int i, double v) {
  while (i > 0 && t[i] > v) i--;
  while (i < FINE - 1 && t[i + 1] < v) i++;
  return (i + (v - t[i]) / (t[i + 1] - t[i])) / FINE;
}
/** A point put into a list of three numbers each. */
void put(Floats& all, int i, const Vec3& p) { all[i * 3] = float(p.x), all[i * 3 + 1] = float(p.y), all[i * 3 + 2] = float(p.z); }

}  // namespace

void trunk(Kit& k, const TrunkOptions& o) {
  const SerpentSkel& s = skelOf(k);
  const int n = int(s.seg.size()), per = o.per;
  const double to = o.to, from = orElse(o.from, s.long_);
  const auto bone = [&](int i) { return s.ribs[i].empty() ? s.spine[i] : s.ribs[i]; };
  const auto piece = [&](int a, int b) {
    // bones a to b, away from the middle, with half of the ones before and after them, whose skin it shares there
    const int way = b >= a ? 1 : -1;
    const double near = way > 0 ? s.joint[a] : s.joint[a + 1], far = way > 0 ? s.joint[b + 1] : s.joint[b], half = (s.long_ / n) * 0.5, first = clamp(near + way * half, to, from), end = clamp(far - way * half, to, from);
    List<int> list;
    for (int i = a - 2 * way; way > 0 ? i <= b + 2 * way : i >= b + 2 * way; i += way) if (i >= 0 && i < n) list.push_back(i);
    // (few keys, but two close together at each end, or it leaves its line there: the next piece goes on from it)
    const double run = abs(end - first), nk = max(1.0, round(run / half / 4)), close = min(0.12, half * 0.5 / run);
    Doubles at{0, close};
    for (int i = 0; i < nk - 1; i++) at.push_back((i + 1) / nk);
    at.push_back(1 - close), at.push_back(1);
    const auto keys = mapped(at, [&](double f) {
      const double v = lerp(first, end, f);
      const V3 w = s.wide(v);
      const Place here = s.place(v);
      const Vec3 q = o.drop ? here.p.clone().addScaledVector(here.u, -o.drop(v, w)) : here.p;
      return TubeKey{{q.x, q.y, q.z}, o.wide ? o.wide(v, w) : Radius(w)};
    });
    k.flesh.tube({.part = o.part, .bones = mapped(list, bone), .keys = keys, .k = o.k, .side = s.place((first + end) / 2).x});
    // (where one bone gives way to the next: at the joint between them, whichever bone swells there)
    Doubles cuts;
    for (size_t e = 1; e < list.size(); e++) { const int i = list[e]; cuts.push_back(abs((way > 0 ? s.joint[i] : s.joint[i + 1]) - first)), cuts.push_back(half * 2); }
    k.flesh.forms.back()->cuts = std::move(cuts);
  };
  for (int a = s.mid; a < n; a += per) { const int b = min(n - 1, a + per - 1); if (s.joint[a] > to) piece(a, b); }
  for (int a = s.mid - 1; a >= 0; a -= per) { const int b = max(0, a - per + 1); if (s.joint[a + 1] < from) piece(a, b); }
}

Where where(double x, double y, double z, const SerpentSkel& k) {
  const double* F = k.flat.data();
  double best = INF;
  int i = 0;
  const auto far = [&](int j) { const double *f = F + j * 12, u = f[0] - x, v = f[1] - y, w = f[2] - z; return u * u + v * v + w * w; };
  for (int j = 0; j <= FINE; j += 4) { const double d = far(j); if (d < best) best = d, i = j; }
  for (int j = i > 3 ? i - 3 : 0, e = i < FINE - 3 ? i + 3 : FINE; j <= e; j++) { const double d = far(j); if (d < best) best = d, i = j; }
  const double* f = F + i * 12;
  const double dx = x - f[0], dy = y - f[1], dz = z - f[2], on = dx * f[3] + dy * f[4] + dz * f[5], a = dx * f[9] + dy * f[10] + dz * f[11], b = dx * f[6] + dy * f[7] + dz * f[8];
  // (between two of its places: by how far along the bend this is, not how far along the middle)
  const double* m = F + (on > 0 ? max(0, i - 1) : min(FINE, i + 1)) * 12;
  const double on2 = (x - m[0]) * m[3] + (y - m[1]) * m[4] + (z - m[2]) * m[5], t = on == on2 ? 0 : clamp(on / (on - on2), 0, 1);
  return {((i + (on > 0 ? -t : t)) * k.long_) / FINE, atan2(a, b) / DEG, sqrt(a * a + b * b), a, b};
}

Scale scaleAt(const SerpentSkel& k, const Where& w, const ScaleOptions& o) {
  const double belly = o.belly, long_ = o.long_, plate = o.plate, W = (belly * 2) / o.rows, key = o.rows * 1000 + long_;
  const auto known = k.counts.find(key);
  const Doubles& t = known != k.counts.end() ? known->second : count(k, key, W * DEG * long_);
  const double f = clamp(w.s / k.long_, 0, 1) * FINE;
  const int i = min(FINE - 1, int(floor(f)));
  const double n = t[i] + (t[i + 1] - t[i]) * (f - i);
  if (abs(w.round) > belly) {
    const double v = n * plate, c = floor(v), g = v - c;
    return {.s = back(t, i, (c + 0.5) / plate) * k.long_, .round = 180, .id = frac(sin(c * 12.9898) * 43758.5453), .edge = min(g, 1 - g) * 2, .tail = g > 0.5, .belly = true, .keel = 1};
  }
  const double c = w.round / W + 0.5, a = n + c, b = n - c, ia = floor(a), ib = floor(b), fa = a - ia, fb = b - ib, near = min(fa, fb), far = min(1 - fa, 1 - fb);
  return {.s = back(t, i, (ia + ib + 1) / 2) * k.long_, .round = ((ia - ib) / 2 - 0.5) * W, .id = frac(sin(ia * 12.9898 + ib * 78.233) * 43758.5453), .edge = min(near, far) * 2, .tail = far < near, .belly = false, .keel = abs(fa - fb)};
}

List<RingPoint> hoop(Kit& k, double s, int n, double off) {
  const Place q = skelOf(k).place(s);
  return k.ring(q.p, q.d, n, off);
}
List<RingPoint> band(Kit& k, std::string_view channel, double s, const StrapOptions& o) {
  const Place q = skelOf(k).place(s);
  StrapOptions own = o;
  if (!own.skin) own.skin = k.skinAt;
  return k.strap(channel, q.p, q.d, own);
}

List<List<RingPoint>> sleeve(Kit& k, std::string_view channel, double a, double b, const Of<double(double f, double round)>& off, const SleeveOptions& o) {
  const SerpentSkel& S = skelOf(k);
  const int R = o.rows ? o.rows : max(4, k.n(round((b - a) / 0.03))), n = k.n(o.cols);
  const auto at = [&](double f, int j, double h = 1) { const double r = (double(j) / n) * 360; return S.on(lerp(a, b, f), r, h * off(f, r)); };
  List<V2> rows{{0, 0.1}, {0, 0.75}};
  for (int i = 0; i <= R; i++) rows.push_back({(i + 0.12 * (i == 0 ? 1 : i == R ? -1 : 0)) / R, 1});
  rows.push_back({1, 0.75}), rows.push_back({1, 0.1});
  const int many = int(rows.size());
  Floats P(many * n * 3), H(P.size());
  List<Skin> skins;
  for (int i = 0; i < many; i++) {
    const auto [f, h] = rows[i];
    const Place mid = S.place(lerp(a, b, f));
    const int e = i < 2 ? 1 : i > many - 3 ? -1 : 0;
    for (int j = 0; j < n; j++) {
      const RingPoint q = at(f, j, h);
      put(P, i * n + j, q.p);
      put(H, i * n + j, q.n.clone().multiplyScalar(e ? 0.35 : 1).addScaledVector(mid.d, e));
      skins.push_back(k.skinAt(q.p.clone().addScaledVector(q.n, -h * 0.01)));
    }
  }
  addGrid(k.sink(channel), many, n, P, [&](int i, int j) -> const Skin& { return skins[i * n + j]; }, {.closed = true, .hint = &H});
  return filled(R + 1, [&](int i) { return filled(n, [&](int j) { return at(double(i) / R, j); }); });
}

void ribbon(Kit& k, std::string_view channel, const List<V2>& line, double half, double thick, const Of<double(double s)>& off) {
  const SerpentSkel& S = skelOf(k);
  const auto at = mapped(line, [&](const V2& q) { return S.on(q[0], q[1], off(q[0])); });
  constexpr V2 prof[] = {{-1, 0.1}, {-1, 0.7}, {-0.86, 1}, {0, 1.08}, {0.86, 1}, {1, 0.7}, {1, 0.1}, {0, 0}};
  const int n = int(line.size()), m = int(std::size(prof));
  Floats P((n + 2) * m * 3), H(P.size());
  List<Skin> skins;
  for (int i = 0; i < n + 2; i++) {
    const int j = std::clamp(i - 1, 0, n - 1), e = i == 0 ? -1 : i == n + 1 ? 1 : 0;
    const bool end = i != j + 1;
    const RingPoint& q = at[j];
    const Vec3 d = at[min(n - 1, j + 1)].p.clone().sub(at[max(0, j - 1)].p).normalize(), x = Vec3().crossVectors(q.n, d).normalize();
    for (int c = 0; c < m; c++) {
      const auto [a, h] = prof[c];
      put(P, i * m + c, q.p.clone().addScaledVector(x, a * half * (end ? 0.96 : 1)).addScaledVector(q.n, thick * (end ? 0.5 : h)));
      put(H, i * m + c, x.clone().multiplyScalar(abs(a) > 0.95 ? a : a * 0.2).addScaledVector(q.n, c == m - 1 ? -1 : h > 0.8 ? 1 : 0.1).addScaledVector(d, 2 * e));
      skins.push_back(k.skinAt(q.p));
    }
  }
  addGrid(k.sink(channel), n + 2, m, P, [&](int i, int j) -> const Skin& { return skins[i * m + j]; }, {.closed = true, .hint = &H});
}

void scarf(Kit& k, double a, double wide, double long_) {
  const SerpentSkel& S = skelOf(k);
  const double w = S.thick(a + wide * 0.8);
  const auto roll = [=](double f, double r) { return 0.012 + w * 0.42 * pow(sin(PI * clamp(f * 0.94 + 0.03, 0, 1)), 0.6) * (1 + 0.1 * sin((r / 360) * TAU * 5 + f * 4)); };
  sleeve(k, "wool", a + wide * 0.8, a + wide * 1.85, roll, {.rows = 8});
  sleeve(k, "wool", a, a + wide * 1.05, [=](double f, double r) { return roll(f, r) * 1.16; }, {.rows = 8});
  // one end longer than the other, each with two stripes and a fringe
  const double s0 = a + wide * 1.4, half = w * 0.5;
  for (const V2& end : {V2{1, long_}, V2{-1, long_ * 0.75}}) {
    const double side = end[0], e = s0 + end[1], u = long_ / 0.4;
    const auto at = [&](double s) { return V2{s, side * (24 + 10 * sin((s - s0) * 9))}; };
    const auto strip = [&](std::string_view sink, double from, double to, double off) { ribbon(k, sink, filled(15, [&](int i) { return at(lerp(from, to, i / 14.0)); }), half, 0.011, off); };
    strip("wool", s0, e, 0.013);
    strip("stripe", e - 0.13 * u, e - 0.09 * u, 0.0165);
    strip("stripe", e - 0.06 * u, e - 0.02 * u, 0.0165);
    const RingPoint q = S.on(at(e)[0], at(e)[1], 0.013);
    const Vec3 d = S.place(e).d, x = Vec3().crossVectors(q.n, d).normalize();
    for (int i = 0; i < 5; i++) k.lock(q.p.clone().addScaledVector(x, (i - 2) * half * 0.42), d.clone().negate().addScaledVector(x, (i - 2) * 0.08), {.len = 0.05 * u, .wide = 0.0085, .thick = 0.8, .flat = x, .skin = k.skinAt(q.p), .sink = "wool", .belly = 0.6});
  }
}

}  // namespace fx::animals::serpents
