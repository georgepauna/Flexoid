#include "insects.h"

namespace fx::animals::insects {

namespace {

constexpr int LUT = 160;

/** `x.toFixed(5)` for a number from 0 up, as a whole number of hundred-thousandths: by the number as it is, and what lies in the middle goes up. */
int64_t hundredThousandths(double x) {
  const double p = x * 100000, n = floor(p), over = (p - n) - 0.5 + std::fma(x, 100000, -p);
  return static_cast<int64_t>(n) + (over >= 0 ? 1 : 0);
}
/** A place [s, v] of a wing by five decimals of each: places that are the same to the eye are one vertex. */
uint64_t placeKey(const V2& p) { return (static_cast<uint64_t>(hundredThousandths(p[0])) << 32) | static_cast<uint32_t>(hundredThousandths(p[1])); }

}  // namespace

// ---- wings -------------------------------------------------------------------------------------------------------------------------------------
WingForm::WingForm(WingPlan p) : plan(std::move(p)) {
  auto line = [](const List<YZ>& edge) { const Curve way = curve(mapped(edge, [](const YZ& q) { return Vec3(q[0], q[1], 0); })); return filled(LUT + 1, [&](int i) { return way(double(i) / LUT); }); };
  f = line(plan.front), b = line(plan.back), e = line(plan.end);
  if (plan.bays) {
    const auto [bays, deep] = *plan.bays;
    // (each is measured against the one before it as that has already been moved)
    for (int i = 0; i <= LUT; i++) {
      const Vec3 t = e[min(LUT, i + 1)].clone().sub(e[max(0, i - 1)]).normalize();
      const double k = abs(sin(PI * bays * (double(i) / LUT)));
      e[i].add(Vec3(t.y, -t.x, 0).multiplyScalar(deep * (pow(k, 0.6) - 0.5) * pow(sin(PI * clamp(double(i) / LUT, 0.02, 0.98)), 0.3)));
    }
  }
  a = Vec3(plan.along).normalize();
  c = Vec3(plan.ahead);
  c.addScaledVector(a, -c.dot(a)).normalize();
  n = Vec3().crossVectors(c, a).normalize();
  o = Vec3(plan.root);
}
Vec3 WingForm::look(const List<Vec3>& l, double t) {
  const double u = clamp(t, 0, 1) * LUT;
  const int i = static_cast<int>(min(LUT - 1, floor(u)));
  return l[i].clone().lerp(l[i + 1], u - i);
}
V2 WingForm::flat(double s, double v) const {
  const Vec3 F = look(f, v), B = look(b, v), E = look(e, s), &F1 = f[LUT], &B1 = b[LUT];
  const double g = v * v;
  return {lerp(B.x, F.x, s) + g * (E.x - lerp(B1.x, F1.x, s)), lerp(B.y, F.y, s) + g * (E.y - lerp(B1.y, F1.y, s))};
}
Vec3 WingForm::at(double s, double v, double lift) const {
  const V2 p = flat(s, v);
  const double up = lift + plan.camber * sin(PI * min(1, v * 0.9 + 0.1)) * (1 - pow(2 * s - 1, 2)) + (plan.folds ? (*plan.folds)[1] * cos(TAU * (*plan.folds)[0] * s) * smoothstep(0, 0.4, v) : 0.0);
  return o.clone().addScaledVector(a, p[0]).addScaledVector(c, p[1]).addScaledVector(n, up);
}
WingSpot WingForm::spot(double s, double v) const {
  const V2 p = flat(s, v);
  auto to = [&](const List<Vec3>& l) {
    double m = INF;
    for (int i = 0; i <= LUT; i += 2) m = min(m, pow(l[i].x - p[0], 2) + pow(l[i].y - p[1], 2));
    return sqrt(m);
  };
  return {.s = s, .v = v, .x = p[0], .y = p[1], .rim = to(e), .fore = to(f), .aft = to(b)};
}
WingMark WingForm::from(const List<YZ>& line) const {
  const Curve way = curve(mapped(line, [](const YZ& q) { return Vec3(q[0], q[1], 0); }));
  const List<V2> p = filled(15, [&](int i) { const Vec3 t = way(double(i) / 14); return flat(t.x, t.y); });
  return [p](const WingSpot& q) {
    double m = INF;
    for (int i = 0; i < 14; i++) {
      const double ax = p[i][0], ay = p[i][1], dx = p[i + 1][0] - ax, dy = p[i + 1][1] - ay, t = clamp(((q.x - ax) * dx + (q.y - ay) * dy) / either(dx * dx + dy * dy, 1), 0, 1);
      m = min(m, pow(q.x - ax - dx * t, 2) + pow(q.y - ay - dy * t, 2));
    }
    return sqrt(m);
  };
}
WingForm::Skins WingForm::skin(const Kit& k, const Str& side, const Str& bone, const Str& tip, double fold) const {
  Skins S;
  for (int i = 0; i < 25; i++) {
    const double t = tip.empty() ? 0 : smoothstep(fold - 0.16, fold + 0.16, double(i) / 24);
    S.of[i] = t > 0 ? k.skel.skin({{side + bone, 1 - t}, {side + tip, t}}) : k.skel.skin({{side + bone, 1.0}});
  }
  return S;
}
void WingForm::draw(Kit& k, const WingDraw& o) const {
  const double size = o.size / sqrt(clamp(k.detail, 0.25, 1.5));
  auto len = [](const List<Vec3>& l) { double sum = 0; for (size_t i = 1; i < l.size(); i++) sum += l[i].distanceTo(l[i - 1]); return sum; };
  const int R = static_cast<int>(max(6, round(max(len(f), len(b)) / size))), C = static_cast<int>(max(5, round(max(len(e), 0.1) / size)));
  using P = V2;
  struct Piece { List<P> p; int l; };
  struct Group { Str name, sink; List<List<P>> polys; };
  bool sided = false;
  for (const WingLayer& l : o.layers) sided = sided || l.face;
  std::unordered_map<uint64_t, WingSpot> spots;
  auto spotAt = [&](const P& p) -> const WingSpot& {
    const uint64_t key = placeKey(p);
    if (const auto q = spots.find(key); q != spots.end()) return q->second;
    return spots.emplace(key, spot(p[0], p[1])).first->second;
  };
  for (const int face : o.glass.empty() || sided ? List<int>{1, -1} : List<int>{1}) {
    List<const WingLayer*> own;
    for (const WingLayer& l : o.layers) if (!l.face || l.face == face) own.push_back(&l);
    List<Group> out;
    auto put = [&](const Str& name, const Str& sink, const List<P>& p) {
      for (Group& g : out) if (g.name == name) return g.polys.push_back(p);
      out.push_back({name, sink, {p}});
    };
    for (int i = 0; i < R; i++) for (int j = 0; j < C; j++) {
      const P q[4] = {{double(j) / C, double(i) / R}, {double(j + 1) / C, double(i) / R}, {double(j + 1) / C, double(i + 1) / R}, {double(j) / C, double(i + 1) / R}};
      const bool odd = (i + j) % 2;
      for (const List<P>& tri : {odd ? List<P>{q[0], q[1], q[2]} : List<P>{q[0], q[1], q[3]}, odd ? List<P>{q[0], q[2], q[3]} : List<P>{q[1], q[2], q[3]}}) {
        List<Piece> polys{{tri, -1}};
        for (int n = 0; n < static_cast<int>(own.size()); n++) {
          List<Piece> next;
          for (const Piece& g : polys) {
            const Doubles d = mapped(g.p, [&](const P& x) { return own[n]->f(spotAt(x)); });
            if (std::all_of(d.begin(), d.end(), [](double x) { return x >= 0; })) { next.push_back(g); continue; }
            if (std::all_of(d.begin(), d.end(), [](double x) { return x <= 0; })) { next.push_back({g.p, n}); continue; }
            List<P> in, rest;
            for (size_t m = 0; m < g.p.size(); m++) {
              const P &x = g.p[m], &y = g.p[(m + 1) % g.p.size()];
              const double d0 = d[m], d1 = d[(m + 1) % d.size()];
              if (d0 <= 0) in.push_back(x);
              if (d0 >= 0) rest.push_back(x);
              if (d0 * d1 < 0) { const double t = d0 / (d0 - d1); const P z{lerp(x[0], y[0], t), lerp(x[1], y[1], t)}; in.push_back(z), rest.push_back(z); }
            }
            if (in.size() > 2) next.push_back({in, n});
            if (rest.size() > 2) next.push_back({rest, g.l});
          }
          polys = std::move(next);
        }
        for (const Piece& g : polys) {
          if (g.l < 0) { put(o.glass.empty() ? o.ground : Str("glass"), o.glass, g.p); continue; }
          const WingLayer& l = *own[g.l];
          if (l.on.empty() && l.sink.empty()) continue;
          if (l.sink.empty()) put(l.on + (l.tone ? "@" + text(l.tone) : Str()), "", g.p);
          else if (face > 0) put("sink:" + l.sink, l.sink, g.p);
        }
      }
    }
    for (const Group& w : out) k.sides([&](int g, const Str& side) { fill(k, w.sink, w.name, w.polys, face, g, skin(k, side, o.bone, o.tip, o.fold)); });
  }
  if (o.vein.empty()) return;
  k.sides([&](int g, const Str& side) {
    const Skins S = skin(k, side, o.bone, o.tip, o.fold);
    auto m = [&](Vec3 p) { return p.setX(p.x * g); };
    const Vec3 up = m(n);
    auto cord = [&](const List<YZ>& line, const Fn<V2(double)>& w, int cols = 4) {
      const Curve way = curve(mapped(line, [](const YZ& q) { return Vec3(q[0], q[1], 0); }));
      const int many = k.n(max(4, static_cast<int>(line.size()) * 3));
      const List<Vec3> sv = filled(many + 1, [&](int i) { return way(double(i) / many); });
      sweep(k.sink(o.vein), mapped(sv, [&](const Vec3& q) { return m(at(q.x, q.y)); }), [&](double f) { return Girth(w(f)); }, [&](const Vec3&, double f) { return S(sv[static_cast<int>(round(f * many))].y); }, {.cols = cols, .up = up});
    };
    for (const List<YZ>& l : o.veins) cord(l, [&](double f) { return V2{o.r[0] * lerp(1.5, 0.8, f), o.r[1] * lerp(1.7, 0.75, f)}; });
    const double rim = o.edge.value_or(o.r[1] * 1.6);
    if (rim > 0) cord({{1, 0}, {1, 0.25}, {1, 0.5}, {1, 0.75}, {1, 1}}, [&](double f) { return V2{rim * lerp(1.1, 0.5, f), rim * lerp(1.3, 0.55, f)}; }, 6);
    for (const List<YZ>& l : o.net) strip(k.sink(o.vein), l, o.netWide, g, S);
  });
}
void WingForm::fill(Kit& k, const Str& sink, const Str& name, const List<List<V2>>& polys, int face, int g, const Skins& skin) const {
  Sink& s = k.sink(sink.empty() ? "coat" : sink);
  const int from = s.count();
  std::unordered_map<uint64_t, int> made;
  const double lift = sink.empty() ? 0.0016 * face : 0, e = 0.004;
  auto vertex = [&](const V2& q) {
    const uint64_t key = placeKey(q);
    if (const auto i = made.find(key); i != made.end()) return i->second;
    const double a = q[0], v = q[1], v0 = max(0.02, v);
    Vec3 p = at(a, v, lift);
    const Vec3 dv = at(a, min(1, v0 + e)).sub(at(a, v0 - e)), ds = at(min(1, a + e), v0).sub(at(max(0, a - e), v0));
    Vec3 out = Vec3().crossVectors(ds, dv).normalize();
    if (!std::isfinite(out.x) || out.lengthSq() < 0.5) out = n;
    if (out.dot(n) < 0) out.negate();
    out.multiplyScalar(face);
    p.setX(p.x * g), out.setX(out.x * g);
    return made[key] = s.vertex(p, out, 0.03, 0.03, skin(v));
  };
  auto P = [&](int i) { return Vec3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); };
  for (const List<V2>& q : polys) {
    const List<int> id = mapped(q, vertex);
    for (size_t i = 1; i + 1 < id.size(); i++) {
      const int a = id[0], b = id[i], c = id[i + 1];
      if (a == b || b == c || a == c) continue;
      const Vec3 A = P(a), way = P(b).sub(A).cross(P(c).sub(A));
      if (way.lengthSq() < 1e-16) continue;
      if (way.dot(Vec3(s.nor[a * 3], s.nor[a * 3 + 1], s.nor[a * 3 + 2])) >= 0) s.idx.insert(s.idx.end(), {a, b, c});
      else s.idx.insert(s.idx.end(), {a, c, b});
    }
  }
  // (one colour all over: the coat is asked for it once, at a place far from whatever is shaved or pressed)
  if (sink.empty() && s.count() > from) k.tags.push_back({.sink = "coat", .from = from, .to = s.count(), .on = "w:" + name, .at = {0, 9, 0}, .tip = 1});
}
void WingForm::strip(Sink& s, const List<YZ>& line, double w, int g, const Skins& skin) const {
  const List<Vec3> pts = mapped(line, [&](const YZ& q) { return at(q[0], q[1]); });
  const Vec3 up(n.x * g, n.y, n.z);
  const int base = s.count(), last = static_cast<int>(pts.size()) - 1;
  for (int i = 0; i <= last; i++) {
    const Vec3 t = pts[min(last, i + 1)].clone().sub(pts[max(0, i - 1)]), x = Vec3().crossVectors(t, n).normalize();
    for (const int e : {1, -1}) { Vec3 q = pts[i].clone().addScaledVector(x, w * e); s.vertex(q.setX(q.x * g), up, 0, 0, skin(line[i][1])); }
    if (i) s.idx.insert(s.idx.end(), {base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2, base + i * 2 - 1, base + i * 2 + 1});
  }
}

Venation venation(const Doubles& ends, const WingCell& cell) {
  const double lo = cell.lo, hi = cell.hi, to = cell.to;
  Doubles inner;
  for (const double e : ends) if (e >= lo && e <= hi) inner.push_back(e);
  const int many = static_cast<int>(inner.size());
  const List<List<YZ>> rays = mapped(ends, [&](double e) {
    const int i = static_cast<int>(std::find(inner.begin(), inner.end(), e) - inner.begin());
    const YZ q = i < many ? YZ{many > 1 ? lerp(lo, hi, double(i) / (many - 1)) : (lo + hi) / 2, to} : e < lo ? YZ{lo, to * (0.3 + 0.65 * (e / lo))} : YZ{hi, to * (0.3 + 0.65 * ((1 - e) / (1 - hi)))};
    return List<YZ>{q, {lerp(q[0], e, 0.62), lerp(q[1], 1, 0.38)}, {lerp(q[0], e, 0.92), lerp(q[1], 1, 0.72)}, {e, 1}};
  });
  auto sAt = [rays](int k, double v) -> double {
    if (k < 0) return 0;
    if (k >= static_cast<int>(rays.size())) return 1;
    const List<YZ>& r = rays[k];
    size_t i = 0;
    while (i < r.size() - 2 && v > r[i + 1][1]) i++;
    return lerp(r[i][0], r[i + 1][0], clamp((v - r[i][1]) / (r[i + 1][1] - r[i][1]), 0, 1));
  };
  Venation out;
  out.lines = {{{lo, 0.03}, {lo, to * 0.5}, {lo, to}}, {{hi, 0.03}, {hi, to * 0.5}, {hi, to}}, {{lo, to}, {(lo + hi) / 2, to * 0.96}, {hi, to}}};
  out.lines.insert(out.lines.end(), rays.begin(), rays.end());
  out.cells = static_cast<int>(ends.size()) + 1;
  out.mid = [sAt](int k, double v) { const double a = sAt(k - 1, v), b = sAt(k, v); return Venation::Mid{(a + b) / 2, b - a}; };
  return out;
}
Opt<WingTint> wingTint(std::string_view on) {
  if (!startsWith(on, "w:")) return std::nullopt;
  on.remove_prefix(2);
  const size_t at = on.find('@');
  if (at == std::string_view::npos) return WingTint{on, 1};
  return WingTint{on.substr(0, at), std::strtod(Str(on.substr(at + 1)).c_str(), nullptr)};
}
WingMark disc(const WingForm& w, double s, double v, const Two& r, double turn) {
  const V2 at = w.flat(s, v);
  const double a = r[0], b = r[1], c = cos(turn * DEG), d = sin(turn * DEG), m = min(a, b);
  return [=](const WingSpot& q) { const double u = q.x - at[0], t = q.y - at[1]; return (hypot((u * c + t * d) / a, (t * c - u * d) / b) - 1) * m; };
}
WingMark allOf(List<WingMark> f) { return [f = std::move(f)](const WingSpot& q) { double m = -INF; for (const WingMark& g : f) m = max(m, g(q)); return m; }; }
WingMark anyOf(List<WingMark> f) { return [f = std::move(f)](const WingSpot& q) { double m = INF; for (const WingMark& g : f) m = min(m, g(q)); return m; }; }

// ---- the body ----------------------------------------------------------------------------------------------------------------------------------
void tuft(Kit& k, const Fn<double(const ShagAt& p)>& where, const TuftOptions& o) {
  k.shag(where, {.len = o.len, .wide = o.wide, .thick = 0.5, .droop = o.droop, .points = 3, .belly = 0.34, .gap = o.gap, .rise = o.rise, .seed = o.seed, .way = o.way, .vary = 0.6});
}
void grooves(Kit& k, std::string_view part, const List<Groove>& at, double wide, double deep) {
  for (const Groove& q : at) k.flesh.crease(filled(13, [&](int i) {
    const double a = (double(i) / 12) * TAU, c = cos(a), y = c > 0 ? c * q.up : c * q.down;
    return V3{sin(a) * q.w, q.y + y, q.z + q.lean * y};
  }), wide, deep, part);
}
Spiral spiral(const V3& from, double r, double turns, int n) {
  constexpr int N = 40;
  const V3 c{from[0], from[1] - r * 0.2, from[2] - r};
  Spiral out;
  out.pts = filled(N + 1, [&](int i) { const double t = double(i) / N, a = 0.2 - t * turns * TAU, R = r * (1 - 0.72 * t); return V3{c[0], c[1] + sin(a) * R, c[2] + cos(a) * R}; });
  out.pts[0] = from;
  out.joints = filled(n, [&](int i) { return out.pts[static_cast<int>(round((double(i) / n) * N))]; });
  return out;
}
Fn<Skin(double f)> along(const Kit& k, const List<Str>& bones) {
  return [skel = &k.skel, bones](double f) {
    const int last = static_cast<int>(bones.size()) - 1;
    const double u = clamp(f, 0, 1) * bones.size() - 0.5;
    const int i = static_cast<int>(clamp(floor(u), 0, last)), j = min(last, i + 1);
    const double t = clamp(u - i, 0, 1);
    return i == j ? skel->skin({{bones[i], 1.0}}) : skel->skin({{bones[i], 1 - t}, {bones[j], t}});
  };
}

// ---- clips -------------------------------------------------------------------------------------------------------------------------------------
OwnClips over(const Saying& say, const OwnClips& from) {
  OwnClips out;
  for (const auto& e : from) {
    if (e.first == "Stand" || !e.second) { out.push_back(e); continue; }
    out.emplace_back(e.first, e.second->with({.fn = [say, fn = e.second->fn, name = e.first](APose& p, double t, double u, const ClipContext& a) { say(p, t, u, a, name); fn(p, t, u, a); }}));
  }
  return out;
}
OwnClips over(const Saying& say) {
  OwnClips from;
  for (const auto& e : crawler_clips::CRAWLER()) from.emplace_back(e.first, e.second);
  return over(say, from);
}

void plant(APose& p, const ClipContext& a, std::string_view bone, double big) {
  if (!p.skel.has(bone)) return;
  p.scales.set(bone, {big, big * max(0.3, 1 + (p.y * a.L) / p.skel.at[0].y), big});
  p.turn(bone, 0.3);
}
void roam(APose& p, const ClipContext& a, double t, const Fn<Way(double t)>& path, const RoamOptions& o) {
  const Vec3& root = p.skel.at[0];
  const Way q = path(t);
  const double down = o.down;
  p.x += q.x;
  p.z += q.z;
  p.left += q.left;
  for (const Str& id : crawlers::legIds(p, "W")) {
    const LegDef& l = *std::find_if(p.skel.legs.begin(), p.skel.legs.end(), [&](const LegDef& x) { return x.id == id; });
    const Vec3& r = p.skel.where(l.toe);
    const double* beat = o.beats.find(id);
    const double b = beat ? *beat : 0, v = t / o.time - b, n = floor(v), f = v - n;
    auto put = [&](double m) {
      const Way w = path((m + b + down / 2) * o.time);
      const double c = cos(w.left * DEG), s = sin(w.left * DEG), x = r.x - root.x, z = r.z - root.z;
      return Way{root.x + w.x * a.L + x * c + z * s, root.z + w.z * a.L - x * s + z * c, w.left};
    };
    const double u = clamp((f - down) / (1 - down), 0, 1), e = smoothstep(0, 1, u);
    const Way A = put(n), B = u > 0 ? put(n + 1) : A;
    p.shift(id, {.out = ((lerp(A.x, B.x, e) - r.x) * l.side) / a.L, .up = o.lift * sin(PI * u), .ahead = (lerp(A.z, B.z, e) - r.z) / a.L, .toe = lerp(A.left, B.left, e) * l.side});
  }
}

// ---- for what is worn --------------------------------------------------------------------------------------------------------------------------
Frame frame(const Kit& k, std::string_view name, double r, const FrameOptions& o) {
  const Anchor& a = k.need(name);
  const Mat4 m = k.stand(name, {.up = o.up * r, .ahead = o.ahead * r, .tilt = o.tilt});
  return {.P = {m, r}, .d = {m}, .m = m, .s = k.on(a.bone), .r = r};
}
void clasp(Kit& k, std::string_view channel, const RingPoint& at, double w, const Vec3& way, const Skin& skin) {
  const Vec3 x = way.clone().addScaledVector(at.n, -way.dot(at.n)).normalize(), z = Vec3().crossVectors(at.n, x).normalize();
  auto q = [&](double u, double v) { return at.p.clone().addScaledVector(at.n, w * 0.1).addScaledVector(x, u * w * 0.55).addScaledVector(z, v * w * 0.8); };
  k.cord(channel, {q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)}, w * 0.13, skin, {.closed = true, .cols = 6, .caps = false});
  k.cord(channel, {q(-1, 0), q(0, 0.05), q(1.15, 0)}, w * 0.09, skin, {.cols = 5});
}

void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& w, const Vec3& up, const SkinAt& skin, const RibbonOptions& o) {
  const Curve c = curve(pts);
  const int n = o.other.empty() ? 1 : o.n;
  const double t = o.thick ? *o.thick : w(0.5) * 0.12;
  const int per = static_cast<int>(max(3, round(double(pts.size() * 5) / n)));
  for (int i = 0; i < n; i++) sweep(k.sink(i % 2 ? std::string_view(o.other) : channel), filled(per + 1, [&](int j) { return c((i + double(j) / per) / n); }), [&](double f) { return Girth(t, w((i + f) / n)); }, [&](const Vec3& p) { return skin(p); }, {.cols = 6, .caps = true, .up = up});
  if (!o.fringe) return;
  const Vec3 e = c(1), d = e.clone().sub(c(0.96)).normalize(), x = Vec3().crossVectors(d, up).normalize();
  for (int i = 0; i < 6; i++) {
    const Vec3 a = e.clone().addScaledVector(x, w(1) * (i / 2.5 - 1) * 0.92);
    k.cord(i % 2 && !o.other.empty() ? std::string_view(o.other) : channel, {a, a.clone().addScaledVector(d, o.fringe * 0.55), a.clone().addScaledVector(d, o.fringe).addScaledVector(up, -0.12 * o.fringe)}, t * 0.95, skin, {.cols = 5});
  }
}
void tie(Kit& k, std::string_view channel, std::string_view knot, const Vec3& at, const TieOptions& o) {
  const Vec3 x = o.x.clone().normalize(), z = o.out.clone().addScaledVector(x, -o.out.dot(x)).normalize(), y = Vec3().crossVectors(z, x);
  auto P = [&](double u, double v, double q) { return at.clone().addScaledVector(x, u * o.w).addScaledVector(y, v * o.w).addScaledVector(z, q * o.w); };
  for (const int g : {1, -1}) {
    const Curve c = curve(mapped(List<V2>{{0.04, 0.05}, {0.42, 0.2}, {0.82, 0.24}, {1, 0.11}, {0.82, -0.01}, {0.42, 0.02}, {0.04, 0.02}}, [&](const V2& q) { return P(q[0] * g, -o.droop * q[0] * q[0], q[1]); }));
    sweep(k.sink(channel), filled(21, [&](int i) { return c(double(i) / 20); }), [&](double f) { const double u = 1 - abs(2 * f - 1); return Girth(o.w * lerp(0.13, o.high, pow(u, 0.7)), o.w * 0.028); }, o.skin, {.cols = 8, .caps = true, .up = y});
    // (the fold where it goes into the knot)
    k.cord(knot, {P(0.12 * g, 0.02, 0.18), P(0.34 * g, 0.03, 0.235), P(0.5 * g, 0.01, 0.25)}, o.w * 0.016, o.skin, {.cols = 4});
    if (o.tails) ribbon(k, channel, {P(0.06 * g, -0.05, 0.06), P(0.2 * g, -o.tails * 0.4, 0.14), P(0.24 * g, -o.tails * 0.72, 0.05), P(0.36 * g, -o.tails, 0.1)}, [&](double f) { return o.w * lerp(0.09, 0.16, f); }, z, o.skin, {.thick = o.w * 0.025});
  }
  k.bead(knot, P(0, 0, 0.1), {o.w * 0.17, o.w * 0.2, o.w * 0.13}, o.skin, {.rows = 7, .cols = 10, .turn = {0, 0, 0}});
}

namespace {
/** Where the way `d` out of a head comes through its skin; no further than `far` (the body begins behind a short neck). Eyes that are most of the head (an anchor `domes`: the left one) count as skin. */
RingPoint onSkull(const Kit& k, const Vec3& c, const Vec3& d, double far) {
  const Opt<Vec3> p = k.flesh.hit(c, d, 1, true);
  if (const Anchor* e = k.anchors.find("domes")) {
    double t = p ? min(far, p->distanceTo(c)) : 0;
    Opt<Vec3> on;
    for (const int s : {1, -1}) {
      const Vec3 o(e->at.x * s, e->at.y, e->at.z);
      const double b = d.dot(o.clone().sub(c)), q = b * b - o.distanceToSquared(c) + e->r * e->r;
      if (q > 0 && b + sqrt(q) > t) t = b + sqrt(q), on = o;
    }
    if (on) { const Vec3 at = c.clone().addScaledVector(d, t); return {at, at.clone().sub(*on).normalize().lerp(d, 0.45).normalize()}; }
  }
  if (!p || p->distanceTo(c) > far) return {c.clone().addScaledVector(d, min(far, 0.05 + far)), d};
  return {*p, k.flesh.normal(*p, {}, true)};
}
}  // namespace
Skull::Skull(const Kit& k, const Pt& from, const Pt& up, double far) : k(&k), c(from), x(1, 0, 0), y(v3(up).normalize()), z(Vec3().crossVectors(x, y).normalize()), far(far) {}
RingPoint Skull::operator()(double az, double polar, double off) const {
  const double a = az * DEG, q = polar * DEG;
  RingPoint p = onSkull(*k, c, y.clone().multiplyScalar(cos(q)).addScaledVector(z, sin(q) * cos(a)).addScaledVector(x, sin(q) * sin(a)), far);
  p.p.addScaledVector(p.n, off);
  return p;
}
void lens(Kit& k, const LensChannels& ch, const Vec3& at, const Vec3& out, double r, const Skin& skin) {
  const Vec3 y = out.clone().normalize(), x = Vec3(0, 1, 0).cross(y).normalize(), z = Vec3().crossVectors(x, y);
  const Mat4 m = basis(x, y, z, at);
  auto l = [&](const Str& c, const List<V2>& prof) { lathe(k.sink(c), mapped(prof, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }), m, skin, {.cols = 22}); };
  l(ch.seal, {{0.82, -0.42}, {1.12, -0.4}, {1.12, 0.02}, {0.82, 0.04}});
  l(ch.rim, {{0.8, -0.02}, {1.18, -0.02}, {1.2, 0.2}, {1.06, 0.32}, {0.86, 0.3}, {0.82, 0.12}});
  l(ch.glass, {{0.88, 0.16}, {0.62, 0.3}, {0.3, 0.36}, {0, 0.38}});
}
void daisy(Kit& k, std::string_view petal, std::string_view heart, const Vec3& at, const Vec3& up, double r, const Skin& skin, int n) {
  const Vec3 y = up.clone().normalize(), x = Vec3(0.3, 0.1, 1).cross(y).normalize(), z = Vec3().crossVectors(x, y);
  auto d = [&](double a, double R, double h) { return at.clone().addScaledVector(x, cos(a) * R * r).addScaledVector(z, sin(a) * R * r).addScaledVector(y, h * r); };
  for (int i = 0; i < n; i++) {
    const double a = (double(i) / n) * TAU;
    sweep(k.sink(petal), {d(a, 0.2, 0.05), d(a, 0.55, 0.22), d(a, 0.85, 0.2), d(a, 1, 0.1)}, [&](double f) { return Girth(r * 0.05, r * (0.12 + 0.2 * sin(PI * min(1, f * 0.8 + 0.12)))); }, skin, {.cols = 6, .caps = true, .up = y});
  }
  k.bead(heart, d(0, 0, 0.14), {r * 0.32, r * 0.24, r * 0.32}, skin, {.rows = 6, .cols = 10});
}
List<RingPoint> hood(Kit& k, std::string_view channel, const HoodOptions& o) {
  const Vec3 y = Vec3(o.up).normalize(), x(1, 0, 0), z = Vec3().crossVectors(x, y).normalize(), c(o.from);
  const int R = o.rows, C = k.n(o.cols);
  const Skin skin = k.on(o.bone);
  List<List<RingPoint>> pts;
  for (int i = 0; i <= R; i++) pts.push_back(filled(C, [&](int j) {
    const double a = (double(j) / C) * TAU, q = max(0.02, double(i) / R) * o.reach((a / TAU) * 360) * DEG;
    RingPoint p = onSkull(k, c, y.clone().multiplyScalar(cos(q)).addScaledVector(z, sin(q) * cos(a)).addScaledVector(x, sin(q) * sin(a)), o.far);
    p.p.addScaledVector(p.n, o.off + (o.rise ? o.rise(double(i) / R) : 0));
    return p;
  }));
  for (const auto& [lift, g] : {V2{o.thick, 1}, V2{0, -1}}) {
    Floats P((R + 1) * C * 3), H(P.size());
    for (int i = 0; i <= R; i++) for (int j = 0; j < C; j++) {
      const RingPoint& q = pts[i][j];
      const int m = (i * C + j) * 3;
      for (int w = 0; w < 3; w++) P[m + w] = float(q.p[w] + q.n[w] * lift), H[m + w] = float(q.n[w] * g);
    }
    addGrid(k.sink(channel), R + 1, C, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
  }
  List<Vec3> all;
  for (const auto& row : pts) for (const RingPoint& q : row) all.push_back(q.p);
  k.press(all, 0.034);
  const List<RingPoint> rim = mapped(pts[R], [&](const RingPoint& q) { return RingPoint{q.p.clone().addScaledVector(q.n, o.thick * 0.5), q.n}; });
  k.cord(o.rim.empty() ? channel : std::string_view(o.rim), mapped(rim, [](const RingPoint& q) { return q.p; }), o.rimR.value_or(o.thick * 0.9), skin, {.closed = true, .cols = 6, .caps = false});
  return rim;
}

// ---- more parts --------------------------------------------------------------------------------------------------------------------------------
void plume(Kit& k, std::string_view channel, const List<V3>& pts, double r, double len, const PlumeOptions& o) {
  const int n = static_cast<int>(round(o.n * clamp(k.detail, 0.5, 1)));
  k.sides([&](int s, const Str& side) {
    const Curve c = curve(mapped(pts, [&](const V3& p) { return Vec3(p[0] * s, p[1], p[2]); }));
    const Fn<Skin(const Vec3&)> skin = k.chain(filled(static_cast<int>(pts.size()) - 1, [&](int i) { return side + "Feeler" + std::to_string(i + 1); }));
    sweep(k.sink(channel), filled(13, [&](int i) { return c(double(i) / 12); }), [&](double f) { return Girth(r * lerp(1.2, 0.5, f)); }, [&](const Vec3& p) { return skin(p); }, {.cols = 6, .caps = true});
    for (int i = 0; i < n; i++) for (const int g : {1, -1}) {
      const double v = lerp(0.12, 0.97, double(i) / (n - 1));
      const Vec3 p = c(v), t = c(min(1, v + 0.04)).sub(c(max(0, v - 0.04))).normalize();
      Vec3 x(s * 0.55, 0.5, -0.65);
      const double l = len * pow(sin(PI * clamp(0.12 + 0.8 * v, 0, 1)), 0.8);
      x.addScaledVector(t, -x.dot(t)).normalize();
      const Vec3 e = p.clone().addScaledVector(x, l * g).addScaledVector(t, l * 0.55), m = p.clone().lerp(e, 0.5).addScaledVector(t, -l * 0.08);
      sweep(k.sink(channel), {p, m, e}, [&](double f) { return Girth(r * o.wide * lerp(1, 0.4, f)); }, skin(p), {.cols = 4, .caps = true});
    }
  });
}
void bloom(Kit& k, std::string_view bone, double big, const V3& at, double r, int petals, double tilt) {
  const Vec3 c(k.j(bone)), up(0, cos(tilt * DEG), -sin(tilt * DEG)), x(1, 0, 0), z = Vec3().crossVectors(x, up), o(at);
  const Skin s = k.on(bone);
  auto P = [&](Vec3 p) { return p.sub(c).multiplyScalar(1 / big).add(c); };
  auto q = [&](double u, double h, double w) { return P(o.clone().addScaledVector(x, u * r).addScaledVector(up, h * r).addScaledVector(z, w * r)); };
  for (int i = 0; i < petals; i++) {
    const double a = (double(i) / petals) * TAU, low = i % 2 ? -0.05 : 0.02;
    auto d = [&](double R, double h) { return q(cos(a) * R, h, sin(a) * R); };
    sweep(k.sink("petal"), {d(0.28, 0), d(0.62, 0.13 + low), d(0.95, 0.08 + low), d(1.12, -0.03 + low)}, [&](double f) { return Girth((r / big) * 0.028, (r / big) * (0.13 + 0.1 * sin(PI * min(1, f * 0.85 + 0.1)))); }, s, {.cols = 6, .caps = true, .up = up});
  }
  const Mat4 m = basis(x, up, z, P(o.clone().addScaledVector(up, r * 0.03)));
  k.bead("heart", Vec3().setFromMatrixPosition(m), {(r * 0.36) / big, (r * 0.2) / big, (r * 0.36) / big}, s, {.rows = 8, .cols = 14});
  for (int i = 0; i < 22; i++) { const double a = i * 2.4, R = 0.32 * sqrt((i + 0.5) / 22); k.bead("heart", q(cos(a) * R, 0.03 + 0.2 * sqrt(1 - pow(R / 0.38, 2)), sin(a) * R), (r * 0.045) / big, s, {.rows = 4, .cols = 6}); }
  const Vec3 foot(at[0] + r * 0.12, 0, at[2] + r * 0.5);
  k.cord("stem", {q(0, -0.02, 0), P(o.clone().lerp(foot, 0.5).add(Vec3(0, 0, r * 0.22))), P(foot)}, (r * 0.065) / big, s, {.cols = 7});
  // leaves round its foot, on the ground
  for (const double w : {0.5, 2.1, 3.6, 5.2}) {
    auto d = [&](double R, double h) { return P(Vec3(foot.x + cos(w) * R * r, h * r, foot.z + sin(w) * R * r)); };
    k.spike("stem", {d(0, 0.05), d(0.4, 0.26), d(0.8, 0.2), d(1.15, 0.04)}, (r * 0.17) / big, s, {.tip = 0.08, .cols = 7, .flat = 0.2, .up = {0, 1, 0}, .steps = 7});
  }
}

}  // namespace fx::animals::insects
