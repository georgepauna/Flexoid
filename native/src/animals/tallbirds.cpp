#include "tallbirds.h"

#include <cstdio>
#include <cstdlib>

namespace fx::animals::tallbirds {

using namespace birds;
using namespace bird_clips;
using A = ClipContext;

namespace {

/** `x.toFixed(digits)`: to the nearest, a half away from nought. */
Str fixed(double x, int digits) {
  const double by = digits == 3 ? 1000 : 100, a = abs(x), y = a * by, whole = floor(y), rest = y - whole;
  const double n = rest > 0.5 || (rest == 0.5 && std::fma(a, by, -y) >= 0) ? whole + 1 : whole;
  char out[40];
  std::snprintf(out, sizeof out, "%s%.*f", x < 0 ? "-" : "", digits, n / by);
  return out;
}
double wild(double n) { const double s = sin(n * 78.23 + 1.7) * 43758.5; return s - floor(s); }
/** Points of the plan's own list of joints: the neck, from its root. */
List<V3> neckOf(const Kit& k) { return mapped(k.skel.roles.neck, [&](const Str& b) { return k.j(b); }); }
void put(Floats& to, int at, const Vec3& p) { for (int e = 0; e < 3; e++) to[at + e] = float(p[e]); }

}  // namespace

// ---- a table of them ---------------------------------------------------------------------------------------------------------------------------
double Family::headOf(const Traits& t) const {
  const double* head = t.body.find("head");
  return buildOf(t).head * (head ? *head : 1) * (1 + 0.18 * t.toon);
}
const BirdJoints& Family::jointsOf(const Traits& t) const {
  struct Made { BirdJoints j; };
  return t.kept.get<Made>([&] {
    const auto b = [&](std::string_view name, double other = 1) { const double* v = t.body.find(name); return v ? *v : other; };
    BirdJoints q = buildOf(t).joints;
    const double l = b("bill");
    q.beak = {lerp(q.jaw[0], q.beak[0], l), lerp(q.jaw[1], q.beak[1], l)};
    BirdJoints j = shapedBird(q, {.legs = b("legs"), .trunk = b("length"), .neck = b("neck"), .tail = b("tail"), .wing = b("wings"), .toes = b("feet"), .head = headOf(t), .wide = 0.5 + 0.5 * b("bulk"), .stance = b("stance", 0)});
    return Made{last ? last(j, t) : j};
  }).j;
}
OnHead Family::onHead(const Spot& p, const Traits& t) const {
  const BirdJoints& j = jointsOf(t);
  const double hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs;
  return {.x = abs(p.x) / hs, .y = y, .z = z, .ey = y - (j.eye[1] - j.head[0]) / hs, .ez = z - (j.eye[2] - j.head[1]) / hs};
}
V2 Family::inside(const Traits& t, double y, double z) const {
  const BirdJoints& j = jointsOf(t);
  const auto [by, bz] = j.body;
  const double a = atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]), C = cos(a), S = sin(a);
  return {(y - by) * C - (z - bz) * S, (z - bz) * C + (y - by) * S};
}

// ---- the skin ----------------------------------------------------------------------------------------------------------------------------------
void figure(Kit& k, const Build& B, double hs, const FigureOptions& o) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), L = k.b("length"), deep = 0.45 + 0.55 * w, thick = 0.75 + 0.25 * w;
  const auto T = trunk(k);
  const auto h = k.local("Head", hs);
  const List<V3> n = neckOf(k);
  const V3 tr = k.j("Tail1"), c = k.j("Chest");
  List<TubeKey> body = mapped(B.trunk, [&](const V5& r) { return TubeKey{T(0, r[1] * deep, r[0] * L), {r[2] * w, r[3] * (0.6 + 0.4 * w), r[4] * deep}}; });
  body.push_back({{0, tr[1] - 0.006, tr[2] + 0.004}, B.stern});
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = body, .k = 0.05});
  const double slim = k.b("neckwide");
  List<TubeKey> neck{{{0, lerp(n[0][1], c[1], 0.35), lerp(n[0][2], c[2], 0.3)}, B.neck[0] * thick}};
  for (size_t i = 0; i < n.size(); i++) neck.push_back({n[i], B.neck[i + 1] * (i ? 0.5 + 0.5 * thick : thick) * lerp(1, slim, min(1, double(i) / 2))});
  neck.push_back({h(0, 0, 0.006), B.neck.back() * hs});
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", k.skel.roles.neck, "Head"), .keys = neck, .k = o.join});
  for (const auto& [of, kk] : {std::pair(B.skull, 0.03), std::pair(B.cheek, 0.026)}) {
    const auto [y, z, a, b, l, turn] = of;
    if (a) f.ball({.part = "head", .bone = "Head", .at = h(0, y, z), .r = {a * hs, b * hs, l * hs}, .k = kk * hs, .turn = {turn, 0, 0}});
  }
  const V3 e = k.j("LeftEye");
  const double r = B.eye * hs, br = o.brow;
  if (br > 0) f.both([&] { f.ball({.part = "head", .bone = "Head", .at = {e[0] * 0.86, e[1] + r * 0.98, e[2] - r * 0.1}, .r = {r * 0.55 * br, r * 0.42 * br, r * 1.25}, .k = r * 0.9, .turn = {8, 0, 0}}); });
  stilts(k, {.thigh = {B.thigh[0] * (0.6 + 0.4 * w), B.thigh[1]}, .drum = B.drum ? *B.drum : V2{B.shank * 1.6, B.shank * 1.9}, .shank = B.shank, .toe = B.toe, .bare = B.bare, .knob = B.knob});
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.1, 0)[1], o.finer);
}

void stilts(Kit& k, const StiltOptions& o) {
  k.flesh.cell *= pow(clamp(k.detail, 0.2, 1), 0.3);
  Flesh& f = k.flesh;
  const double least = (0.66 * f.cell) / min(1, k.detail), R = max(o.shank, least), toe = max(o.toe, least * 0.62);
  const Named<V2>& all = birdOf(k.skel).joints.toes;
  const auto [side, down] = o.thigh;
  f.both([&] { f.limb("leg", 0.045, [&] {
    const Vec3 h = v3(k.j("LeftThigh")), n = v3(k.j("LeftShin")), c = v3(k.j("LeftFoot")), b = v3(k.j("LeftToe"));
    const auto on = [&](double v) { return n.clone().lerp(c, v).toArray(); };
    const auto foot = [&](double v) { return c.clone().lerp(b, v).toArray(); };
    const V3 m = on(o.bare * 0.6), low = on(o.bare);
    f.tube({.part = "thigh", .bones = {"LeftThigh", "LeftShin"}, .keys = {
      {{h.x, h.y - 0.02, h.z}, o.thigh}, {{n.x, n.y + 0.02, n.z - 0.03}, {side * 0.92, down * 0.86}}, {m, {lerp(side, o.drum[0], 0.5), lerp(down, o.drum[1], 0.55)}}, {low, o.drum},
    }, .k = 0.018, .side = {1, 0, 0}});
    // dry and scaly, thick at the joints
    List<TubeKey> shin;
    if (o.bare < 0.8) shin = {{on(o.bare - 0.06), {R * 1.06, R * 1.16}}, {on(lerp(o.bare, 1, 0.5)), {R * 0.96, R * 1.04}}};
    else shin = {{low, {R * 1.02, R * 1.02}}};
    shin.push_back({c.toArray(), {R * max(1, o.knob * 0.92), R * o.knob * 1.1}});
    shin.push_back({foot(0.22), {R * 0.92, R * 1.04}});
    shin.push_back({foot(0.75), {R * 0.92, R * 1.02}});
    shin.push_back({{b.x, max(b.y, toe * 1.1) + toe * 0.3, b.z}, {R * 1.18, R * 1.12}});
    f.tube({.part = "shank", .bones = {"LeftShin", "LeftFoot", "LeftToe"}, .keys = shin, .k = 0.01, .side = {1, 0, 0}});
    for (const std::string_view t : TOES) {
      const V2* d = all.find(t);
      if (!d) continue;
      const double a = ((*d)[1] * PI) / 180, far = (*d)[0], g = t == "Mid" ? 1.06 : 1;
      const auto at = [&](double v, double y) { return V3{b.x + sin(a) * far * v, y * toe, b.z + cos(a) * far * v}; };
      f.tube({.part = "toe", .bones = {"LeftToe", "LeftToe" + Str(t), "LeftTip" + Str(t)}, .keys = {
        {at(0, 1.25), toe * 1.05 * g}, {at(0.28, 1.15), {toe * 1.02 * g, toe * 1.08}}, {at(0.46, 1.0), {toe * 0.84 * g, toe * 0.88}}, {at(0.64, 1.02), {toe * 0.95 * g, toe * 0.98}}, {at(0.8, 0.86), {toe * 0.74 * g, toe * 0.76}}, {at(0.93, 0.86), {toe * 0.78 * g, toe * 0.8}},
      }, .k = 0.006, .side = {cos(a), 0, -sin(a)}});
    }
  }); });
  f.finer('y', 0, toe * 3.2, 2);
}

// ---- the coat ----------------------------------------------------------------------------------------------------------------------------------
void coat(Kit& k, const Build& B, const CoatOptions& o) {
  const auto T = trunk(k);
  const double L = k.b("length"), wl = k.b("wings"), fl = k.b("fluff"), g = o.gap, low = k.j("LeftShin")[1];
  const List<V3> n = neckOf(k);
  plumage(k, {
    .line = {T(0, 0.01, 0.31 * L), T(0, 0, 0.2 * L), T(0, 0, 0.05 * L), T(0, 0, -0.1 * L), T(0, 0.01, -0.22 * L), k.j("Tail1")}, .gap = g, .len = g * o.long_ * (0.6 + 0.4 * fl), .wide = g * 0.7, .rise = 0.12,
    .where = [&](const PlumageAt& q) {
      if (q.part == "head") return 0.0;
      if (q.part == "neck") return q.p.y > n[0][1] + 0.012 ? 0 : 0.55;
      return (q.p.y < low ? 0.85 : 1) * (o.back ? o.back(q.p) : 1) * lerp(0.62, 1.06, smoothstep(0.02, 0.3, q.s));
    },
    .fine = o.fine,
  });
  // from the breast into the neck they get smaller and smaller, `collar` joints up
  const double up = o.collar;
  if (up > 0) {
    const int last = static_cast<int>(n.size()) - 1, i = min(last, static_cast<int>(floor(up)));
    List<Vec3> line{v3(n[i]).lerp(v3(n[min(last, i + 1)]), up - i)};
    for (int m = i; m >= 0; m--) line.push_back(v3(n[m]));
    line.push_back({0, n[0][1] - 0.05, n[0][2] - 0.035});
    const bool hackles = o.collarLong && *o.collarLong;
    plumage(k, {
      .line = line, .gap = g * 0.5, .len = g * orElse(o.collarLong, 1.05), .wide = g * 0.33, .kind = "collar", .tip = hackles ? 0.7 : 0.1, .rise = 0.09,
      .where = [](const PlumageAt& q) { return lerp(0.72, 1, q.s); }, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.3, -1, -0.35); }, .fine = hackles ? 4 : 0,
    });
  }
  if (o.fluff != 0) tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" && q.s > 0.12 ? (q.s > 0.86 ? 0.65 : 1) : 0; }, {.gap = g * 0.7, .len = g * 1.35 * fl * o.fluff, .wide = g * 0.45, .rise = 0.17, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.2, -1, -0.35); }});
  WingOptions w{.primaries = 10, .secondaries = 12, .long_ = B.wing, .wide = B.wide, .tip = 0.35, .coverts = 3, .thick = 0.02, .camber = 0.08, .off = 0};
  for (double& l : w.long_) l = l * wl;
  if (o.wing) o.wing(w);
  wrap(k, B, 0, [&] { wing(k, w); underwing(k, o.under); });
}

void wrap(Kit& k, const Build& B, double off, const Fn<void()>& draw) {
  Sink& s = k.sink("coat");
  const int from = s.count();
  const double w = k.b("bulk"), L = k.b("length"), deep = 0.45 + 0.55 * w, x0 = k.j("LeftArm")[0] + off;
  const InTrunk at = inTrunk(k);
  List<V5> rows = B.trunk;
  std::stable_sort(rows.begin(), rows.end(), [](const V5& a, const V5& b) { return a[0] > b[0]; });
  const int last = static_cast<int>(rows.size()) - 1;
  draw();
  for (int i = from; i < s.count(); i++) {
    const Vec3 p(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
    const auto [y, z] = at(p);
    const double f = z / L;
    int n = 0;
    while (n <= last && !(rows[n][0] < f)) n++;
    const bool behind = n > last;
    const int j = behind ? last : max(1, n);
    const V5 &a = rows[j - 1], &c = rows[j];
    const double t = behind ? 1 : clamp((a[0] - f) / either(a[0] - c[0], 1), 0, 1);
    const auto g = [&](int e) { return lerp(a[e], c[e], t); };
    // (behind the last row the tail takes over)
    const double past = max(0, rows[last][0] - f), W = max(0.03, g(2) * w * (1 - 1.6 * past)), up = y - g(1) * deep, h = up > 0 ? g(3) * (0.6 + 0.4 * w) + 0.018 : g(4) * deep;
    const double e = clamp(up / h, -1.15, 1.35), x = max(0.3, 1 - (up > 0 ? 0.52 : 0.3) * e * e) * (W + 0.012) + (abs(p.x) - x0);
    s.pos[i * 3] = sign(p.x) * max(0.006, x);
  }
}

void underwing(Kit& k, double longer) {
  Sink& s = k.sink("coat");
  struct One { int i; double v; };
  List<One> all;
  double was = -1;
  const auto done = [&] {
    if (all.empty()) return;
    double top = -INF;
    for (const One& e : all) top = max(top, e.v);
    const auto mid = [&](double v) {
      Vec3 m;
      int many = 0;
      for (const One& e : all) if (e.v == v) m.add({s.pos[e.i * 3], s.pos[e.i * 3 + 1], s.pos[e.i * 3 + 2]}), many++;
      return m.multiplyScalar(1.0 / many);
    };
    const Vec3 root = mid(0), d = mid(top).sub(root);
    const double len = d.length();
    for (const One& e : all) {
      s.pos[e.i * 3] += d.x * e.v * (longer - 1) - sign(root.x) * len * 0.14 * e.v;
      s.pos[e.i * 3 + 1] += d.y * e.v * (longer - 1);
      s.pos[e.i * 3 + 2] += d.z * e.v * (longer - 1);
    }
    all.clear();
  };
  for (const Kit::Tag& t : k.tags) if (t.sink == "coat" && startsWith(t.on, "~under~")) {
    const double v = std::strtod(t.on.c_str() + t.on.find('~', 7) + 1, nullptr);
    if (v < was) done();
    was = v;
    all.push_back({t.from, v});
  }
  done();
}

// ---- bills -------------------------------------------------------------------------------------------------------------------------------------
void bill(Kit& k, const BillLine& o) {
  const Along l = along(o.line);
  const int n = o.rows, cols = k.n(14), across = cols + 1;
  Doubles fs = filled(n + 1, [&](int i) { return 1 - pow(1 - double(i) / n, 1.25); });
  for (const double c : o.cuts) fs.push_back(c - 0.004), fs.push_back(c + 0.004);
  std::stable_sort(fs.begin(), fs.end());
  const int nr = static_cast<int>(fs.size());
  for (const int s : {1, -1}) {
    const bool upper = s > 0;
    const Skin skin = k.on(upper ? "Head" : "Jaw");
    const double end = upper ? 1 : o.lower, e = upper ? o.ridge : o.keel, slim = upper ? 1 : o.slim;
    const Str kind = upper ? "bill" : "billLow";
    const Fn<double(double)>& H = upper ? o.high : o.low;
    Floats P(nr * across * 3), N(P.size());
    for (int i = 0; i < nr; i++) {
      const double g = fs[i], f = g * end;
      const Vec3 c = l.at(f), y = l.up(f);
      const double w = max(0.0005, o.wide(g) * slim), h = max(0.0005, H(g));
      for (int j = 0; j <= cols; j++) {
        const double q = (double(j) / cols) * PI, x = cos(q), v = sin(q);
        const Vec3 p = c.clone().addScaledVector(y, s * pow(v, e) * h);
        const int m = (i * across + j) * 3;
        put(P, m, {sign(x) * pow(abs(x), 0.85) * w, p.y, p.z});
        put(N, m, {x, y.y * s * v + 0.001 * s, y.z * s * v});
      }
    }
    Sink& S = k.sink("coat");
    const int base = S.count();
    addGrid(S, nr, across, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &N});
    for (int i = 0; i < nr; i++) for (int j = 0; j <= cols; j++) {
      const int at = base + i * across + j;
      k.tags.push_back({.sink = "coat", .from = at, .to = at + 1, .on = "~" + kind + "~0~" + fixed(fs[i], 3) + "~" + fixed(cos((double(j) / cols) * PI), 3)});
    }
    // what is seen when it opens
    Floats M((n + 1) * 5 * 3), Mn(M.size());
    for (int i = 0; i <= n; i++) {
      const double g = (double(i) / n) * 0.985;
      const Vec3 c = l.at(g * end), y = l.up(g * end);
      const double w = max(0.0005, o.wide(g) * slim * 0.95), h = min(H(g), o.wide(g));
      for (int j = 0; j < 5; j++) {
        const double u = double(j) / 2 - 1;
        const Vec3 p = c.clone().addScaledVector(y, s * (0.08 + 0.4 * (1 - u * u)) * h);
        put(M, (i * 5 + j) * 3, {u * w, p.y, p.z});
        put(Mn, (i * 5 + j) * 3, {0, -s * y.y, -s * y.z});
      }
    }
    addGrid(k.sink("mouth"), n + 1, 5, M, [&](int, int) -> const Skin& { return skin; }, {.hint = &Mn});
  }
  if (o.tongue) {
    const List<Vec3> pts = mapped(Doubles{0.2, 0.4, 0.6, 0.72}, [&](double f) { return l.at(f).addScaledVector(l.up(f), -min(o.low(f), 0.012) * 0.12); });
    k.cord("tongue", pts, Girth(min(o.low(0.4), 0.02) * 0.16, o.wide(0.4) * 0.45), k.on("Jaw"));
  }
  if (o.nostril) {
    const auto [f, y, len] = *o.nostril;
    const Vec3 c = l.at(f).addScaledVector(l.up(f), o.high(f) * y), t = l.t(f);
    const double q = acos(clamp(y, 0, 1)), x = o.wide(f) * pow(sin(q), 0.85) * 0.98;
    const Radius r(0.0016 + len * 0.08, len * 0.2, len * 0.5);
    k.sides([&](int s) { k.bead("nostril", {s * x, c.y, c.z}, r, k.on("Head"), {.rows = 5, .cols = 8, .turn = {-atan2(t.y, t.z) * (180 / PI), 0, 0}}); });
  }
}
Fn<double(double f)> taper(double a, double b, double round, double bend) {
  return [=](double f) { return lerp(a, b, pow(clamp(f, 0, 1), bend)) * (round >= 1 ? 1 : sqrt(max(0, 1 - pow(clamp((f - round) / (1 - round), 0, 1), 2.2)))); };
}

// ---- paint -------------------------------------------------------------------------------------------------------------------------------------
Sort sort(const Barb& b) {
  static const List<Str> little{"body", "collar", "covert", "lesser", "fluff", "under", "uppertail", "undertail", "head", "cape"};
  const bool small = includes(little, b.kind);
  return {
    .small = small, .quill = b.kind == "primary" || b.kind == "secondary" || b.kind == "tertial", .tail = b.kind == "tail", .shaft = abs(b.u) < 0.05,
    .rim = small ? max(edge(abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : max(edge(abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05)),
  };
}
void drawn(Spot& p, const Barb& b, double much) {
  const Sort f = sort(b);
  const double v = p.c[0] + p.c[1] + p.c[2];
  const bool pale = v > 1.75, dark = v < 0.6;
  if (dark) p.mix({0.62, 0.66, 0.78}, 0.1 * f.rim * much);
  else p.tone(1 - (pale ? 0.16 : 0.25) * f.rim * much);
  if (!f.shaft) return;
  if (dark) p.mix({0.62, 0.66, 0.78}, 0.12);
  else p.tone(f.tail || f.quill ? (pale ? 0.82 : 1.25) : 0.92);
}
double bars(const Barb& b, double n, double fill, double slant) {
  const double f = b.v * n + slant * abs(b.u), d = abs(f - floor(f) - 0.5) * 2;
  return 1 - edge(d, fill, 0.12);
}

// ---- plumes ------------------------------------------------------------------------------------------------------------------------------------
void loose(Kit& k, std::string_view kind, const LooseOptions& o) {
  const Curve c = curve(o.line);
  const Vec3 out0 = v3(o.out).normalize();
  const int rows = static_cast<int>(max(6, fx::round(o.rows * (k.detail < 0.65 ? 0.7 : 1))));
  constexpr double us[] = {-1, -0.55, 0, 0.55, 1};
  Floats P((rows + 1) * 5 * 3), H(P.size());
  List<Skin> skins;
  for (int r = 0; r <= rows; r++) {
    const double v = double(r) / rows, full = sqrt(max(0.0004, 1 - pow(max(0, (v - 0.55) / 0.45), 2.2))) * lerp(0.35, 1, smoothstep(0, 0.35, v));
    const Vec3 q = c(v), t = c(min(1, v + 0.05)).sub(c(max(0, v - 0.05))).normalize();
    const Vec3 side = Vec3().crossVectors(out0, t).normalize(), out = Vec3().crossVectors(t, side);
    for (int j = 0; j < 5; j++) {
      // (locks: in and out by turns, each lock running a little ahead)
      const double u = us[j], lock = abs(u) < 0.1 ? 0 : (r % 2 ? 0.16 : -0.14) + 0.14 * (wild(o.seed + r * 3.1 + j) - 0.5), w = o.wide * full * (1 + lock * abs(u));
      const Vec3 p = q.clone().addScaledVector(side, u * w).addScaledVector(out, -o.cup * w * u * u + 0.1 * o.wide * sin(r * 1.7 + j * 2 + o.seed) * abs(u)).addScaledVector(t, abs(u) * o.wide * 0.3 * (r % 2 ? 1 : 0.2) * (r < rows ? 1 : 0));
      put(P, (r * 5 + j) * 3, p);
      put(H, (r * 5 + j) * 3, out);
    }
    skins.push_back(o.skin(v));
  }
  Sink& s = k.sink(o.sink.empty() ? "coat" : o.sink);
  const int base = s.count();
  addGrid(s, rows + 1, 5, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &H});
  if (o.flat) for (int i = base; i < s.count(); i++) {
    const Vec3 p = Vec3(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]).multiplyScalar(1 - o.flat).addScaledVector(out0, o.flat).normalize();
    for (int e = 0; e < 3; e++) s.nor[i * 3 + e] = p[e];
  }
  if (!o.sink.empty()) return;
  for (int r = 0; r <= rows; r++) for (int j = 0; j < 5; j++) {
    const int at = base + r * 5 + j;
    k.tags.push_back({.sink = "coat", .from = at, .to = at + 1, .on = "~" + Str(kind) + "~" + fixed(o.i, 3) + "~" + fixed(double(r) / rows, 3) + "~" + fixed(us[j] * (r % 2 ? 1 : 0.8), 2)});
  }
}

void plumes(Kit& k, std::string_view kind, const PlumeRows& o) {
  const auto T = trunk(k);
  const double L = k.b("length"), far = k.detail < 0.65 ? 0.6 : 1;
  const int rows = static_cast<int>(max(4, fx::round(o.rows * sqrt(far)))), n = static_cast<int>(max(4, fx::round(o.n * far)));
  const Vec3 back = v3(T(0, 0, -1)).sub(v3(T(0, 0, 0)));
  for (int r = 0; r < rows; r++) for (int i = -n; i < n + (r % 2 ? 0 : 1); i++) {
    const double f = double(r) / (rows - 1), q = (i + (r % 2 ? 0.5 : 0)) / n, a = q * o.round * (PI / 180), z = lerp(o.from, o.to, f) * L, sd = r * 31 + i * 7.3;
    const Vec3 c = v3(T(0, 0, z)), d = v3(T(sin(a), cos(a), z)).sub(c).normalize();
    Opt<Vec3> p = k.flesh.hit(c, d, 1, true);
    if (!p) continue;
    const Vec3 m = k.flesh.normal(p->x, p->y, p->z);
    Vec3 way = back.clone().add({0, -o.hang * abs(q) * 1.1, 0}).add({0.24 * (wild(sd) - 0.5), 0, 0});
    const double len = o.len(f, abs(q)) * (0.85 + 0.3 * wild(sd + 3));
    way.addScaledVector(m, -way.dot(m)).normalize();
    p->addScaledVector(m, -0.006);
    const List<Vec3> line = mapped(Doubles{0, 0.32, 0.68, 1}, [&](double v) {
      return p->clone().addScaledVector(way, len * v * (1 - 0.1 * v)).addScaledVector(m, len * (o.lift * sin(PI * min(1, v * 1.15)) + o.curl * v * v * v)).add({0, -len * 0.16 * v * v, 0});
    });
    loose(k, kind, {.line = line, .out = m, .wide = o.wide, .skin = k.skinAt(*p), .i = f, .seed = sd, .rows = 9, .flat = 0.35});
  }
}
void hair(Kit& k, const Fn<double(const ShagAt& p)>& where, const HairOptions& o) {
  k.shag(where, {.len = o.len, .wide = o.wide, .thick = 0.42, .droop = o.droop, .points = 4, .belly = 0.4, .gap = o.gap, .rise = o.rise, .way = [back = o.back](const Vec3&, const Vec3& n) { return Vec3(sign(either(n.x, 1)) * min(0.5, abs(n.x)) * 0.8, -0.75, -back); }, .vary = o.vary});
}
void lashes(Kit& k, double r, const V3& dir, const LashOptions& o) {
  const int N = o.n;
  const double len = r * o.len;
  const Vec3 n0 = Vec3(dir).normalize();
  k.sides([&](int s, const Str& side) {
    const Vec3 e = v3(k.j(side + "Eye")), n = n0.clone().setX(n0.x * s), x = Vec3().crossVectors(UP, n).normalize(), y = Vec3().crossVectors(n, x).normalize();
    for (int i = 0; i < N; i++) {
      const double f = double(i) / (N - 1), q = lerp(-64, 58, f) * (PI / 180) * s, l = len * (1 - 0.22 * abs(f * 2 - 1));
      const Vec3 d = x.clone().multiplyScalar(sin(q)).addScaledVector(y, cos(q)), a = e.clone().addScaledVector(d, r * 0.86).addScaledVector(n, r * 0.62), way = n.clone().multiplyScalar(0.8).addScaledVector(d, 0.55);
      k.spike(o.channel, {a, a.clone().addScaledVector(way, l * 0.5), a.clone().addScaledVector(way, l * 0.85).addScaledVector(y, l * 0.42)}, r * 0.1, k.on(side + "Lid"), {.tip = 0.2, .cols = 5, .steps = 4});
    }
  });
}

// ---- words for their clips ---------------------------------------------------------------------------------------------------------------------
AnimalClip more(const AnimalClip& c, const ClipFn& fn, ClipMore o) {
  o.fn = [first = c.fn, fn](APose& p, double t, double u, const A& a) { first(p, t, u, a); fn(p, t, u, a); };
  return c.with(o);
}
AnimalClip upon(std::string_view name, const ClipFn& fn, ClipMore o) { return more(BIRD()[name], fn, std::move(o)); }

void nestle(APose& p, const A& a, double k, const Nest& o) {
  if (k <= 0) return;
  const Skel& s = p.skel;
  const ChestAt c = chestOf(p, a.L);
  const V3 sh = s.j("LeftArm");
  const double e = smoothstep(0, 1, k);
  const Vec3 to = Vec3(sh[0] * 0.22, sh[1] + o.high, sh[2] - o.back).sub(s.where("Chest")).applyQuaternion(c.q).add(c.at), mid = headOn(p, a, {.up = 0.02, .ahead = -0.22, .left = 0.4});
  neckTo(p, a.L, e < 0.5 ? headOn(p, a).lerp(mid, e * 2) : mid.clone().lerp(to, e * 2 - 1), {.up = o.up * e, .left = 170 * e, .tilt = -6 * e, .arch = -e}, min(1, k * 4));
}

namespace {

/** Asleep with the bill in the feathers of the back. */
OwnClips inBed(const Bed& bed) {
  return {
    {"FallAsleep", BIRD()["FallAsleep"].with({.label = "Put its bill in its back", .fn = [bed](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.2, 2.5);
      brood(p, a, 1, 1 - smoothstep(0, 0.15, k));
      p.neck({.up = -14 * nod}).head({.up = -10 * nod});
      nestle(p, a, k, bed(a.options));
      wings(p, a, {.raise = 4 + 7 * hold(t, 1.7, 2.2, 2.35, 2.7)});
      p.blink(keys(t, {{0, 0}, {0.7, 0.9}, {1, 0.1}, {2.2, 1}}));
    }})},
    {"Sleep", BIRD()["Sleep"].with({.label = "Sleep with its bill in its back", .fn = [bed](APose& p, double t, double u, const A& a) {
      carried(p, a);
      brood(p, a, 1, 0);
      nestle(p, a, 1, bed(a.options));
      p.breathe(u, 1.8);
      wings(p, a, {.raise = 4 + 1.5 * wave(u) + 3 * hold(t, 3.4, 3.5, 3.55, 3.8)});
      p.tail({.up = 1.5 * wave(u), .left = 6 * hold(t, 3.4, 3.45, 3.7, 3.9) * wave(t * 6)});
      p.blink(1);
    }})},
  };
}

}  // namespace

OwnClips folded(double sink, double splay, double air, const Bed& bed) {
  OwnClips out;
  for (const Str name : {"SitDown", "Sit", "StandUp", "FallAsleep", "Sleep"}) out[name] = BIRD()[name];
  if (bed) out.take(alive(inBed(bed)));
  for (auto& [name, c] : out) c = more(*c, [=](APose& p) { p.sink -= sink * p.lie; p.leg("*", {.splay = splay * p.lie}); });
  out["Land"] = upon("Land", [=](APose& p, double t) { p.y += air * hold(t, 0.02, 0.2, 0.42, 0.6); });
  return out;
}
Quat headTurn(const APose& p, double L) {
  Quat q = chestOf(p, L).q;
  for (const Str& b : listOf<Str>(p.skel.roles.neck, "Head")) if (const Quat* t = p.turns.get(b)) q.multiply(*t);
  return q;
}
void plumb(APose& p, const A& a, const List<Str>& bones, double much) {
  if (std::none_of(bones.begin(), bones.end(), [&](const Str& b) { return p.skel.has(b); })) return;
  const Quat q = headTurn(p, a.L);
  const Vec3 x = X.clone().applyQuaternion(q);
  const Quat back = q.clone().invert().multiply(Quat().setFromAxisAngle(UP, atan2(-x.z, x.x)));
  // (a head upside down has its wattles on its cheeks, and not through its skull)
  const double w = 2 * acos(clamp(abs(back.w), 0, 1)), k = much * min(1, 1.9 / max(w, 0.01));
  const Quat t = Quat().slerp(back, k);
  for (const Str& b : bones) if (p.skel.has(b)) {
    const Quat* was = p.turns.get(b);
    p.turns.set(b, t.clone().multiply(was ? *was : Quat()));
  }
}
OwnClips hung(const OwnClips& clips, const List<Str>& bones, double much) {
  OwnClips all, out = clips;
  for (const auto& [name, c] : BIRD()) all[name] = c;
  all.take(clips);
  for (const auto& [name, c] : all) if (c && name != "Stand") out[name] = c->with({.fn = [fn = c->fn, bones, much](APose& p, double t, double u, const A& a) { fn(p, t, u, a); plumb(p, a, bones, much); }});
  return out;
}

// ---- what they wear is made with --------------------------------------------------------------------------------------------------------------
InTrunk inTrunk(const Kit& k) {
  const BirdInfo& b = birdOf(k.skel);
  return {.by = b.joints.body[0], .bz = b.joints.body[1], .c = cos((b.slope * PI) / 180), .s = sin((b.slope * PI) / 180)};
}
Mat4 upright(const Vec3& at, const Vec3& y, double size, const Vec3& ahead) {
  const Vec3 u = y.clone().normalize();
  Vec3 z = ahead.clone().addScaledVector(u, -ahead.dot(u));
  if (z.lengthSq() < 1e-4) z.set(1, 0, 0).addScaledVector(u, -u.x);
  z.normalize();
  const Vec3 x = Vec3().crossVectors(u, z).multiplyScalar(size);
  return Mat4().makeBasis(x, u.clone().multiplyScalar(size), z.multiplyScalar(size)).setPosition(at);
}
List<Vec3> circle(const Vec3& at, const Vec3& n, double r, int steps) {
  const Mat4 m = upright(at, n, r);
  return filled(steps, [&](int i) { const double q = (double(i) / steps) * TAU; return Vec3(sin(q), 0, cos(q)).applyMatrix4(m).clone(); });
}
void loop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAlong& skin, const Vec3& up) { sweep(k.sink(channel), pts, r, skin, {.closed = true, .cols = 7, .up = up}); }
void flat(Kit& k, const List<Vec3>& at, double near) {
  press(k, [&](const Vec3& p) { return std::any_of(at.begin(), at.end(), [&](const Vec3& q) { return q.distanceToSquared(p) < near * near; }) ? 1 : -1; }, {"body", "collar", "cape", "head", "hackle"});
}
void ribbonOn(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& out, const Of<double(double f)>& wide, double thick, const Fn<Skin(const Vec3& p)>& skin) {
  constexpr double prof[6][2] = {{-1, 0}, {-1, 0.8}, {-0.8, 1}, {0.8, 1}, {1, 0.8}, {1, 0}};
  const int n = static_cast<int>(pts.size());
  Floats P(n * 6 * 3), N(P.size());
  const List<Skin> sk = mapped(pts, [&](const Vec3& p) { return skin(p); });
  for (int i = 0; i < n; i++) {
    const Vec3 t = pts[min(n - 1, i + 1)].clone().sub(pts[max(0, i - 1)]).normalize(), o = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), x = Vec3().crossVectors(o, t);
    const double w = wide(double(i) / (n - 1));
    for (int j = 0; j < 6; j++) {
      const auto& [a, b] = prof[j];
      put(P, (i * 6 + j) * 3, pts[i].clone().addScaledVector(x, a * w * 0.5).addScaledVector(o, b * thick));
      put(N, (i * 6 + j) * 3, {o.x + a * 0.4 * x.x, o.y + a * 0.4 * x.y, o.z + a * 0.4 * x.z});
    }
  }
  addGrid(k.sink(channel), n, 6, P, [&](int i, int) -> const Skin& { return sk[i]; }, {.hint = &N});
}
void bale(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const Skin& skin, double hard, const Fn<void(Vec3& p)>& warp) {
  const auto s = [&](double v) { return sign(v) * pow(abs(v), hard); };
  ball(k.sink(channel), m.clone().scale(Vec3(r)), skin, {.rows = 14, .cols = k.n(24), .warp = [&](Vec3& p) { p.set(s(p.x), s(p.y), s(p.z)); if (warp) warp(p); }});
}
Shank shankOf(const Kit& k, const Str& side, double f) {
  const Vec3 a = v3(k.j(side + "Foot")), b = v3(k.j(side + "Toe")), p = a.clone().lerp(b, f);
  const Opt<Vec3> h = k.flesh.hit(p, {side == "Left" ? 1.0 : -1.0, 0, 0}, 0.1);
  return {.p = p, .up = a.clone().sub(b).normalize(), .r = h ? h->distanceTo(p) : 0.02};
}
NeckRing neckRing(Kit& k, double f) {
  const Curve c = curve(mapped(listOf<Str>(k.skel.roles.neck, "Head"), [&](const Str& b) { return k.j(b); }));
  const Vec3 p = c(f), d = c(min(1, f + 0.08)).sub(c(max(0, f - 0.08))).normalize();
  const List<RingPoint> q = k.ring(p, d, 14);
  Vec3 at;
  for (const RingPoint& e : q) at.add(e.p);
  at.multiplyScalar(1.0 / 14);
  double r = 0;
  for (const RingPoint& e : q) r = r + e.p.distanceTo(at);
  return {.at = at, .ahead = d, .r = r / 14};
}
HatPlace hatOn(const Kit& k, double c, const HatOptions& o) {
  const Anchor& a = k.need("hat");
  const double r = a.r * c;
  return {.r = r, .m = k.stand("hat", {.up = o.up * r, .ahead = o.ahead * r, .tilt = o.tilt}).multiply(Mat4().makeRotationZ((o.roll * PI) / 180)).scale({r, r, r}), .s = k.on(a.bone)};
}
List<Vec3> hoop(const HatPlace& P, double r, const Of<double(double q)>& y, int n, double wide) {
  return filled(n, [&](int i) { const double q = (double(i) / n) * TAU; return P(sin(q) * r * wide, y(q), cos(q) * r); });
}
void chinStrap(Kit& k, std::string_view channel, const Vec3& from, double r, std::string_view slider) {
  const Vec3 j = v3(k.j("Jaw"));
  const double hz = k.j("Head")[2];
  const Skin h = k.on("Head");
  const Vec3 low = k.flesh.hit({0, j.y - r * 0.6, hz}, {0, -0.75, 1}, 1).value_or(j);
  k.sides([&](int s) {
    const Vec3 a = from.clone().setX(from.x * s);
    List<Vec3> pts{a};
    for (const double f : {0.35, 0.7}) pts.push_back(k.flesh.hit({0, lerp(a.y, low.y, f), lerp(a.z, low.z, f)}, {double(s), 0, 0.05}, 1).value_or(a.clone().lerp(low, f)).add({s * r * 0.9, 0, 0}));
    pts.push_back(low.clone().add({s * r * 1.5, -r * 0.8, 0}));
    pts.push_back(low.clone().add({0, -r * 1.1, 0}));
    k.cord(channel, pts, Girth(r * 0.45, r), h, {.cols = 6});
  });
  if (!slider.empty()) k.bead(slider, low.clone().add({0, -r * 1.4, 0}), {r * 1.7, r * 1.2, r * 1.7}, h, {.rows = 6, .cols = 9});
}
void tiedBow(Kit& k, std::string_view channel, std::string_view knot, const Vec3& at, const Vec3& n, double size, const Skin& skin, const Vec3& level) {
  const Vec3 z = n.clone().normalize(), x = level.clone().addScaledVector(z, -level.dot(z)).normalize(), y = Vec3().crossVectors(z, x);
  for (const int s : {1, -1}) {
    const Mat4 m = Mat4().makeBasis(x.clone().multiplyScalar(size * 0.52 * s), y.clone().multiplyScalar(size * 0.5), z.clone().multiplyScalar(size * 0.2 * s)).setPosition(at.clone().addScaledVector(x, s * size * 0.56).addScaledVector(z, size * 0.1));
    ball(k.sink(channel), m, skin, {.rows = 14, .cols = 22, .warp = [](Vec3& p) {
      const auto sq = [](double v) { return sign(v) * pow(abs(v), 0.6); };
      const double f = (p.x + 1) / 2, e = lerp(0.3, 1, smoothstep(0, 0.85, f));
      p.x = sq(p.x) - 0.12 * (1 - p.y * p.y) * smoothstep(0.7, 1, f);
      p.y = sq(p.y) * e;
      p.z = p.z * (0.55 + 0.45 * f) + 0.3 * (1 - f) * cos(p.y * 7);
    }});
  }
  bale(k, knot, Mat4().makeBasis(x, y, z).setPosition(at.clone().addScaledVector(z, size * 0.13)), {size * 0.14, size * 0.2, size * 0.13}, skin, 0.7);
}
HatPlace strawHat(Kit& k, const StrawHat& o) {
  const HatPlace H = hatOn(k, o.c, {.ahead = o.ahead, .up = o.up, .tilt = o.tilt, .roll = o.roll});
  const double B = o.brim, h = o.high, soft = o.soft;
  const auto bend = [&](Vec3& p, double q) {
    const double e = max(0, hypot(p.x, p.z) - 1);
    p.y += soft * e * (0.45 * sin(q * 3 + 0.8) + 0.3 * sin(q * 2) - 0.35 * e);
  };
  List<V2> top{{B - 0.02, -0.03}, {B + 0.04, 0.02}};
  for (int i = 0; i <= 16; i++) top.push_back({lerp(B, 1.0, double(i) / 16), 0.05 + (i % 2 ? 0.024 : 0)});
  for (int i = 0; i <= 14; i++) {
    const double q = (double(i) / 14) * PI * 0.5;
    top.push_back({max(0.001, pow(cos(q), 0.5) * (i % 2 ? 1.0 : 0.965)), 0.08 + pow(sin(q), 0.85) * h});
  }
  lathe(k.sink("straw"), top, H.m, H.s, {.cols = k.n(38), .warp = bend});
  lathe(k.sink("straw"), {{B - 0.02, -0.03}, {lerp(1, B, 0.5), 0}, {0.96, 0.01}}, H.m, H.s, {.cols = k.n(38), .warp = bend, .flip = true});
  lathe(k.sink("band"), {{0.99, 0.08}, {1.07, 0.1}, {1.055, 0.4}, {0.97, 0.42}}, H.m, H.s, {.cols = k.n(28)});
  tuckAway(k, H.m);
  return H;
}
void tuckAway(Kit& k, const Mat4& m) {
  const Mat4 back = m.clone().invert();
  press(k, [&](const Vec3& p) { const Vec3 q = p.clone().applyMatrix4(back); return q.y > -0.15 && hypot(q.x, q.z) < 1.12 ? 1 : -1; }, {"crest", "head", "body", "collar", "plume"});
}

}  // namespace fx::animals::tallbirds
