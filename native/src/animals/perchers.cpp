#include "perchers.h"

#include <charconv>
#include <cstdio>

namespace fx::animals::perchers {

using namespace birds;
using namespace bird_clips;

namespace {

const Vec3 X(1, 0, 0);

double slider(const Traits& t, std::string_view name) { const double* v = t.body.find(name); return v ? *v : 1; }
/** Whether a feather is one of the big ones, that are quills. */
bool quill(const Barb& b) { return b.kind == "primary" || b.kind == "secondary" || b.kind == "tertial" || b.kind == "tail"; }

}  // namespace

BirdJoints jointsOf(const Build& B, const Traits& t, double hs) {
  const auto g = [&](std::string_view n) { return slider(t, n); };
  const double* stance = t.body.find("stance");
  BirdJoints j = shapedBird(B.joints, {.legs = g("legs"), .neck = g("neck"), .tail = g("tail"), .wing = g("wings"), .toes = g("feet"), .head = hs, .wide = 0.45 + 0.55 * g("bulk"), .stance = stance ? *stance : 0});
  // (the beak grows from its root)
  const double l = g("beak");
  j.beak = {lerp(j.jaw[0], j.beak[0], l), lerp(j.jaw[1], j.beak[1], l)};
  return j;
}
Skel sitter(const BirdJoints& j, const BirdWays& ways, const Build& B, double hs, int fans) {
  Skel s = bird(j, ways, fans);
  const YZ n = j.neck[0];
  const auto T = [&](double y, double z) {
    const double a = atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]);
    return V3{0, j.body[0] + y * cos(a) + z * sin(a), j.body[1] + z * cos(a) - y * sin(a)};
  };
  s.bone("Throat", s.roles.neck[0], {0, lerp(n[0], j.head[0], 0.55), j.head[1] + 0.03 * hs});
  s.bone("Breast", "Chest", T(-B.breast[1] * 0.4, B.breast[0] * 0.8)).bone("Belly", "Body", T(-B.belly[1] * 0.4, B.belly[0]));
  return s;
}
void figure(Kit& k, const Build& B, double hs, const FigureOptions& o) {
  Flesh& f = k.flesh;
  // (`d` is how full it is under against how broad)
  const double w = k.b("bulk"), d = 0.3 + 0.7 * w, n = 0.4 + 0.6 * w;
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  const List<Str>& names = k.skel.roles.neck;
  const int many = int(names.size());
  const V3 tl = k.j("Tail1");
  const auto [bz, bd, bw, bh, bl] = B.breast;
  const auto [cz, cd, cw, ch, cl] = B.belly;
  const auto [ky, kz, kw, kh, kl] = B.skull;
  f.cell = o.cell;
  List<TubeKey> keys = mapped(B.trunk, [&](const Five& q) { return TubeKey{T(0, q[1], q[0]), {q[2] * w, q[3] * d, q[4] * d}}; });
  keys.push_back({{0, tl[1] - 0.004, tl[2] + 0.012}, B.stern});
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = keys, .k = 0.05});
  f.ball({.part = "trunk", .bone = "Breast", .at = T(0, -bd * d, bz), .r = {bw * w, bh * d, bl * d}, .k = 0.07});
  f.ball({.part = "trunk", .bone = "Belly", .at = T(0, -cd * d, cz), .r = {cw * w, ch * d, cl * d}, .k = 0.07});
  List<TubeKey> neck = mapped(names, [&](const Str& b, int i) { return TubeKey{k.j(b), B.neck[i] * lerp(n, hs, double(i) / many)}; });
  neck.push_back({h(0, 0.01, 0.0), B.neck[many] * hs});
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", names, "Head"), .keys = neck, .k = 0.055});
  const V3 throat = k.j("Throat");
  const double r = B.neck[many] * hs;
  f.ball({.part = "neck", .bone = "Throat", .at = {0, throat[1], throat[2] + r * 0.42}, .r = {r * 0.72, r * 0.6, r * 0.55}, .k = 0.05});
  f.ball({.part = "head", .bone = "Head", .at = h(0, ky, kz), .r = {kw * hs, kh * hs, kl * hs}, .k = 0.04 * hs});
  f.both([&] { const auto& q = B.cheek; f.ball({.part = "head", .bone = "Head", .at = h(q[0], q[1], q[2]), .r = {q[3] * hs, q[4] * hs, q[5] * hs}, .k = 0.04 * hs}); });
  const double feet = 0.4 + 0.6 * k.b("feet");
  birds::legs(k, {.thigh = {B.thigh[0] * (0.5 + 0.5 * w), B.thigh[1] * (0.5 + 0.5 * w)}, .drum = V2{B.thigh[0] * 0.52, B.thigh[1] * 0.5}, .shank = B.shank * lerp(feet, 1, 0.4), .toe = B.toe * feet});
  f.finer('y', h(0, ky - kh, 0)[1], h(0, ky + kh, 0)[1], 1.5);
}

// ---- where a place is, for the paint ---------------------------------------------------------------------------------------------------------------
Loc& Loc::at(const Spot& p) {
  const double a = atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]), C = cos(a), S = sin(a), dy = p.y - j.body[0], dz = p.z - j.body[1];
  x = abs(p.x) / hs;
  y = (p.y - j.head[0]) / hs;
  z = (p.z - j.head[1]) / hs;
  ey = (p.y - j.eye[1]) / hs;
  ez = (p.z - j.eye[2]) / hs;
  up = dy * C - dz * S;
  along = dz * C + dy * S;
  round = atan2(up, abs(p.x)) / DEG;
  high = clamp((p.y - j.neck[0][0]) / either(j.head[0] - j.neck[0][0], 1), -1, 2);
  fore = atan2(p.z - lerp(j.neck[0][1], j.head[1], high) - 0.02, abs(p.x)) / DEG;
  return *this;
}
double rimOf(const Barb& b) {
  return quill(b) ? max(edge(abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05)) : max(edge(abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04));
}
void finish(Spot& p, const Barb& b, const Opt<RGB>& sheen, double much) {
  const double rim = rimOf(b), sum = p.c[0] + p.c[1] + p.c[2];
  const bool dark = sum < 0.75, big = quill(b);
  if (dark) {
    if (sheen) p.mix(*sheen, much * ((big ? 0.5 : 0.28) * edge(b.u, 0.15, 0.4) * (0.3 + 0.8 * noise(p.x, p.y, p.z, 0.05, 5)) + 0.4 * rim));
    else p.tone(1 + 0.7 * rim * much);
  } else p.tone(1 - (sum > 2.2 ? 0.13 : 0.22) * rim * much);
  if (big && abs(b.u) < 0.05) p.tone(dark ? 1.5 : 0.8);
}
bool big(const Barb* b) {
  static constexpr std::string_view kinds[] = {"primary", "secondary", "tertial", "covert", "lesser", "under", "wing"};
  return b && includes(kinds, b->kind);
}
double oval(const Loc& l, double y, double z, double ry, double rz, double tip) {
  const double a = (tip * PI) / 180, u = l.y - y, v = l.z - z, dy = u * cos(a) - v * sin(a), dz = v * cos(a) + u * sin(a);
  return (1 - hypot(dy / ry, dz / rz)) * min(ry, rz);
}
double eyeline(const Loc& l, double thick, double front, double back, double drop) {
  return inside(min(thick * (1 - 0.35 * smoothstep(0.02, 0.09, abs(l.ez))) - abs(l.ey + 0.003 - drop * l.ez), front - l.ez, l.ez + back));
}

// ---- the feathers ----------------------------------------------------------------------------------------------------------------------------------
void coat(Kit& k, const Build& B, double hs, const CoatOptions& o) {
  const TrunkFrame T = trunk(k);
  const double soft = o.soft, gap = o.gap, z0 = B.trunk.front()[0], zn = B.trunk.back()[0];
  const List<Str>& names = k.skel.roles.neck;
  const V3 n0 = k.j(names[0]), h0 = k.j("Head");
  const double top = lerp(n0[1], h0[1], o.collar);
  const auto h = k.local("Head", hs);
  plumage(k, {
    .line = {T(0, 0, z0 + 0.06), T(0, 0, z0 * 0.7), T(0, -0.012, z0 * 0.2), T(0, -0.01, zn * 0.6), T(0, 0, zn), k.j("Tail1")},
    .gap = gap, .len = 0.098 * soft, .wide = 0.034, .tip = 0.12, .rise = 0.14,
    .where = [&](const PlumageAt& q) { return q.part == "head" || q.p.y > top ? 0.0 : lerp(0.8, 1.05, q.s); },
    .fine = 1,
  });
  // small ones from under the cheeks down over the first rows
  Pts down{h(0, -0.01, -0.005)};
  for (int i = int(names.size()) - 1; i >= 0; i--) down.push_back(v3(k.j(names[i])));
  down.push_back(v3(T(0, 0.01, z0 * 0.62)));
  plumage(k, {
    .line = down, .gap = gap * 0.66, .len = 0.072 * soft * lerp(1, hs, 0.5), .wide = 0.021, .kind = "ruff", .tip = 0.3, .rise = 0.09,
    .where = [&](const PlumageAt& q) { return q.p.y > lerp(top, h0[1] - 0.02 * hs, 0.55) ? 0.0 : 0.7 + 0.45 * q.s; },
    .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.35, -1, -0.5 - 0.5 * q.y); },
    .fine = 4, .lift = 0.005,
  });
  if (o.head) {
    const double kz = B.skull[1], kh = B.skull[3], kl = B.skull[4], front = h(0, 0, kz + kl * 0.8)[2];
    const V3 e = k.j("LeftEye");
    tufts(k, "head", [&](const ShagAt& q) {
      const double f = (q.z - h0[2]) / hs;
      return (q.part == "head" || (q.part == "neck" && q.y > top - 0.02)) && q.z < front && hypot(abs(q.x) - e[0], q.y - e[1], q.z - e[2]) > kh * 0.33 * hs ? lerp(1.05, 0.55, clamp((f - kz) / kl + 0.4, 0, 1)) : 0.0;
    }, {.gap = 0.0215 * hs, .len = 0.05 * hs * o.head, .wide = 0.0148 * hs, .tip = 0.35, .rise = 0.08, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.1, -0.35 - 0.4 * max(0.0, -q.y), -1); }, .fine = 4});
  }
  tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" ? 1.0 : 0.0; }, {.gap = 0.032, .len = 0.07 * o.thigh * soft, .wide = 0.021, .tip = 0.25, .rise = 0.16, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.2, -1, -0.34); }});
  const double wl = k.b("wings");
  Five long_ = o.wing;
  for (double& l : long_) l *= wl;
  wing(k, {.primaries = o.primaries, .secondaries = o.secondaries, .tertials = 3, .long_ = long_, .wide = o.wide * lerp(1, wl, 0.5), .tip = o.tip, .notch = o.notch, .coverts = 3, .thick = 0.019, .camber = 0.09, .off = o.off});
  underwing(k, 1.4);
  tailFan(k, o.tail);
}
void underwing(Kit& k, double longer) {
  Sink& s = k.sink("coat");
  const auto at = [&](int i) { return Vec3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); };
  struct Place { int i; double v; };
  List<Place> all;
  const auto done = [&] {
    if (all.empty()) return;
    const auto mid = [&](double v) {
      Vec3 m;
      int n = 0;
      for (const Place& e : all) if (e.v == v) m.add(at(e.i)), n++;
      return Vec3(m.multiplyScalar(1.0 / n));
    };
    double end = -INF;
    for (const Place& e : all) end = max(end, e.v);
    const Vec3 root = mid(0), d = mid(end).sub(root);
    // (and a little further off, or it comes through the quills over it where the fan is open)
    const double off = sign(root.x) * d.length() * 0.14;
    for (const auto& [i, v] : all) s.pos[i * 3] += d.x * v * (longer - 1) - off * v, s.pos[i * 3 + 1] += d.y * v * (longer - 1), s.pos[i * 3 + 2] += d.z * v * (longer - 1);
    all.clear();
  };
  double was = -1;
  Spot p;
  for (const Kit::Tag& t : k.tags) {
    if (t.sink != "coat" || !startsWith(t.on, "~under~")) continue;
    p.on = t.on;
    const double v = barb(p)->v;
    if (v < was) done();
    was = v;
    all.push_back({t.from, v});
  }
  done();
}

// ---- beaks -----------------------------------------------------------------------------------------------------------------------------------------
YZ bow(const Bow& b, double t) {
  const double s = 1 - t, w[] = {s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t};
  YZ at{0, 0};
  for (int i = 0; i < 4; i++) at[0] = at[0] + w[i] * b[i][0], at[1] = at[1] + w[i] * b[i][1];
  return at;
}
void arched(Kit& k, const Arched& o) {
  const double y0 = o.at[1], z0 = o.at[2], sq = o.square, low = o.lower;
  const int n = o.rows, cols = 14, W = cols + 1;
  const auto f = [&](int i) { return pow(double(i) / n, 0.9); };
  for (const bool up : {true, false}) {
    if (!up && !o.only.empty()) break;
    const Skin skin = k.on(up ? !o.bone.empty() ? o.bone : k.skel.has("Bill") ? "Bill" : "Head" : "Jaw");
    struct Row { YZ e, a; double w; };
    const auto row = [&](double v) { return Row{bow(o.edge, up ? v : v * low), bow(up ? o.back : o.chin, v), up ? o.wide(v) : o.wide(v * low) * 0.88 * pow(max(0.0, 1 - pow(v, 5)), 0.5)}; };
    Floats P((n + 1) * W * 3), N(P.size()), M((n + 1) * 5 * 3), Mn(M.size());
    Sink& s = k.sink("coat");
    const int base = s.count();
    for (int i = 0; i <= n; i++) {
      const Row q = row(f(i)), g = row(f(i) * 0.985);
      for (int j = 0; j <= cols; j++) {
        const double a = (double(j) / cols) * PI, c = cos(a), h = sin(a), v = pow(h, up ? 0.9 : 1.1);
        const int m = (i * W + j) * 3;
        Vec3(sign(c) * pow(abs(c), sq) * max(q.w, 0.0008), y0 + lerp(q.e[0], q.a[0], v), z0 + lerp(q.e[1], q.a[1], v)).toArray(P, m);
        Vec3(c, (up ? 0.9 : -0.9) * h + 0.001, 0.3 * h).toArray(N, m);
      }
      // what is seen when it opens
      for (int j = 0; j < 5; j++) {
        const double u = j / 2.0 - 1, d = 0.05 + 0.4 * (1 - u * u);
        const int m = (i * 5 + j) * 3;
        Vec3(u * g.w * 0.86, y0 + lerp(g.e[0], g.a[0], d), z0 + lerp(g.e[1], g.a[1], d)).toArray(M, m);
        Vec3(0, up ? -1 : 1, 0).toArray(Mn, m);
      }
    }
    const auto all = [&](int, int) -> const Skin& { return skin; };
    addGrid(s, n + 1, W, P, all, {.hint = &N});
    const Str name = up ? !o.only.empty() ? o.only : "up" : "low";
    for (int i = 0; i <= n; i++) for (int j = 0; j < W; j++) {
      char at[48];
      std::snprintf(at, sizeof at, "=%.3f=%.3f", f(i), sin((double(j) / cols) * PI));
      k.tags.push_back({"coat", base + i * W + j, base + i * W + j + 1, "=" + name + at, {}, 1});
    }
    addGrid(k.sink("mouth"), n + 1, 5, M, all, {.hint = &Mn});
  }
}
const Horn* horn(const Spot& p) {
  if (p.on.empty() || p.on[0] != '=') return nullptr;
  static thread_local PerThread<std::map<Str, Horn, std::less<>>> mine;
  auto& all = mine();
  const auto known = all.find(p.on);
  if (known != all.end()) return &known->second;
  // "=up=0.250=0.900"
  const size_t f = p.on.find('=', 1), v = p.on.find('=', f + 1);
  const auto number = [&](size_t from, size_t to) { double x = 0; std::from_chars(p.on.data() + from, p.on.data() + to, x); return x; };
  const Str name(p.on.substr(1, f - 1));
  return &all.emplace(Str(p.on), Horn{name != "low", name, number(f + 1, v), number(v + 1, p.on.size())}).first->second;
}

// ---- the words of their clips ----------------------------------------------------------------------------------------------------------------------
AnimalClip upon(std::string_view name, ClipFn fn, const ClipMore& more) {
  const AnimalClip& of = BIRD()[name];
  AnimalClip c = of.with(more);
  c.fn = [was = of.fn, fn = std::move(fn)](APose& p, double t, double u, const ClipContext& a) { was(p, t, u, a), fn(p, t, u, a); };
  return c;
}
void gaze(APose& p, const ClipContext& a, const Look& look, const Held& o, double k) {
  const Skel& s = p.skel;
  const double N = neckLength(s), t = p.left * DEG, C = cos(t), S = sin(t);
  const auto round = [&](const Vec3& v) { return Vec3(v.x * C + v.z * S, v.y, v.z * C - v.x * S); };
  const Vec3 chest = s.where("Chest"), root = s.at[0], now = chestOf(p, a.L).at;
  Vec3 still = round(chest.clone().sub(root)).add(root), to = round(s.where("Head").clone().sub(chest).add(Vec3(o.left * N, o.up * N, o.ahead * N)));
  // (a neck of two pieces bends to one side only, the one it is bent to as it stands: `neckTo` left to itself goes from one side to the other in a moment)
  const auto j = mapped(listOf<Str>(s.roles.neck, "Head"), [&](const Str& b) { return s.where(b); });
  const auto lie = [&](int i) { return atan2(j[i + 1].z - j[i].z, j[i + 1].y - j[i].y); };
  Opt<double> arch = look.arch;
  if (!arch && j.size() == 3) arch = either(sign(lie(1) - lie(0)), 1);
  neckTo(p, a.L, to.add(still.lerp(now, 1 - o.keep)), {.up = orElse(a.manner.head, 0.0) + look.up, .left = look.left + p.left, .tilt = look.tilt, .arch = arch}, k);
}
void swell(APose& p, const Swell& o) {
  if (o.throat) { const double v = o.throat; p.scales.set("Throat", {1 + 0.26 * v, 1 + 0.2 * v, 1 + 0.36 * v}); }
  if (o.breast) { const double v = o.breast; p.scales.set("Breast", {1 + 0.24 * v, 1 + 0.18 * v, 1 + 0.22 * v}); }
  if (o.belly) { const double v = o.belly; p.scales.set("Belly", {1 + 0.28 * v, 1 + 0.22 * v, 1 + 0.14 * v}); }
}
void tuckLegs(APose& p, double k, double up) {
  dangling(p, "*", k, {66 + up, -62 + up, -86 + up, -76 + up}, -2);
  toes(p, {.grip = 34 * k, .shut = 0.6 * k});
}
void airborne(APose& p, const ClipContext& a, double up, const Airborne& o) {
  carried(p, a);
  flight(p, a, 1, {.up = up, .bank = o.bank, .fan = o.fan});
  tuckLegs(p, o.legs, up);
  gaze(p, a, {.up = orElse(o.look, up * 0.7), .left = o.left, .tilt = -o.bank * 0.8}, {.up = -0.1, .ahead = 0.25});
}
Wings between(const Wings& x, const Wings& y, double k) {
  return {lerp(x.spread, y.spread, k), lerp(x.raise, y.raise, k), lerp(x.sweep, y.sweep, k), lerp(x.fold, y.fold, k), lerp(x.bend, y.bend, k), lerp(x.pitch, y.pitch, k)};
}

void footAt(APose& p, const ClipContext& a, std::string_view id, const Place& at, double air) {
  const auto& [x, z, left] = at;
  const Skel& s = p.skel;
  const LegDef& l = *std::find_if(s.legs.begin(), s.legs.end(), [&](const LegDef& q) { return q.id == id; });
  const Vec3 root = s.at[0], r = s.where(l.toe);
  const double C = cos(left * DEG), S = sin(left * DEG), rx = r.x - root.x, rz = r.z - root.z;
  p.shift(id, {.out = ((rx * C + rz * S - rx) / a.L + x) * l.side, .up = air, .ahead = (rz * C - rx * S - rz) / a.L + z, .toe = left * l.side});
}
void standAt(APose& p, const ClipContext& a, const Place& at, double air) {
  p.x += at[0];
  p.z += at[1];
  p.left += at[2];
  for (const LegDef& l : p.skel.legs) footAt(p, a, l.id, at, air);
}
void stroll(APose& p, const ClipContext& a, const Fn<Place(double s)>& path, double s, double n, double lift) {
  const Place at = path(s);
  const double C = cos(at[2] * DEG), S = sin(at[2] * DEG), x = p.x, z = p.z;
  p.x = x * C + z * S + at[0];
  p.z = z * C - x * S + at[1];
  p.left += at[2];
  for (const char* id : {"L", "R"}) {
    const double o = *id == 'L' ? 0 : 0.5, w = s * n + o, k = floor(w), f = w - k, go = clamp((f - 0.56) / 0.44, 0, 1), up = sin(PI * go);
    footAt(p, a, id, path((k - o + 0.28 + smoothstep(0, 1, go)) / n), lift * up);
    p.legs[id].flat = 1 - 0.9 * min(1.0, up * 1.5);
    p.legs[id].curl += 26 * up;
    toes(p, {.grip = 22 * up, .shut = 0.7 * up}, *id);
  }
  const double v = sin(TAU * (s * n - 0.03));
  p.roll -= 2.4 * v;
}
HopAt hops(APose& p, const ClipContext& a, double t, const List<Hop>& list, const HopOptions& o) {
  Place at = o.from;
  double air = 0, knee = 0;
  for (const Hop& h : list) {
    const double t0 = h.t, v = clamp((t - t0) / o.time, 0, 1), end = t0 + o.time;
    air = max(air, 4 * v * (1 - v));
    knee = max(knee, hold(t, t0 - 0.16, t0 - 0.05, t0 - 0.04, t0 + 0.03), 0.8 * hold(t, end - 0.03, end + 0.05, end + 0.06, end + 0.2));
    for (int i = 0; i < 3; i++) at[i] = lerp(at[i], h.to[i], v);
  }
  standAt(p, a, at, (o.high + 0.16) * air);
  p.y += o.high * air - 0.17 * knee;
  p.up += -7 * knee + 6 * air;
  for (const char* id : {"L", "R"}) p.legs[id].flat = 1 - min(1.0, air * 1.6), p.legs[id].curl += 34 * air;
  toes(p, {.grip = 24 * air, .shut = 0.6 * air});
  return {knee, air};
}
double hopping(APose& p, const ClipContext& a, double u, const Gait& g, const HopWay& o) {
  carried(p, a, 0.3);
  const double d = g.down, v = clamp((u - d) / (1 - d), 0, 1), air = 4 * v * (1 - v), on = u < d ? sin((PI * u) / d) : 0, much = o.much, high = o.high * lerp(0.6, 1, much);
  Gait both = g;
  both.beats = {{"L", 0.0}, {"R", 0.02}};
  both.lift = 0.1;
  both.carry = -0.08;
  both.roll = both.bend = both.sway = 0;
  both.bob = {}, both.nod = {}, both.pitch = {};
  stride(p, both, u, {.much = much, .back = o.back, .turn = o.turn});
  p.shift("*", {.up = (high + 0.05) * air});
  tread(p);
  p.y += high * air - 0.13 * on;
  p.up += 6 * wave(u - d + 0.12) * much;
  p.tail({.up = 8 * wave(u - 0.1)});
  wings(p, a, {.raise = 5 * air});
  gaze(p, a, {}, {.keep = 0.45});
  return air;
}
const OwnClips& HOPS() {
  static const OwnClips all{
    {"Walk", clip("Hop along", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) { hopping(p, a, u); })},
    {"Run", clip("Bound along", "move", "trot", true, [](APose& p, double, double u, const ClipContext& a) {
      const double air = hopping(p, a, u, a.gaits["trot"], {.high = 0.42});
      p.up -= 7;
      gaze(p, a, {}, {.up = -0.03, .ahead = 0.08, .keep = 0.12});
      wings(p, a, {.spread = 0.14 + 0.1 * air, .raise = 16 + 12 * air});
      fan(p, 8 * air);
    })},
    {"WalkBack", clip("Hop backward", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) {
      hopping(p, a, u, a.gaits["walk"], {.much = 0.5, .back = true});
      p.up += 4;
      gaze(p, a, {}, {.up = 0.08, .keep = 0.4});
    }, {.speed = -0.5})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) {
      hopping(p, a, u, a.gaits["walk"], {.much = 0.45, .turn = 1});
      gaze(p, a, {.left = 24 + 12 * wave(u)}, {.left = 0.1, .keep = 0.4});
    })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) {
      hopping(p, a, u, a.gaits["walk"], {.much = 0.45, .turn = -1});
      gaze(p, a, {.left = -24 - 12 * wave(u)}, {.left = -0.1, .keep = 0.4});
    })},
    {"Hop", clip("Hop high", "move", "bound", true, [](APose& p, double, double u, const ClipContext& a) {
      const double air = hopping(p, a, u, a.gaits["bound"], {.high = 0.62});
      p.leg("*", {.up = p.legs["L"].up + 0.08 * air});
      wings(p, a, {.spread = 0.1 * air, .raise = 14 * air});
    })},
  };
  return all;
}
const Named<Gait>& HOPPING() {
  static const Named<Gait> all{
    {"walk", {.time = 1.5, .stride = 1.5, .down = 0.42, .lift = 0.1, .ahead = {0.0, 0.0}, .curl = 34, .tip = 18}},
    {"trot", {.time = 1.45, .stride = 2.6, .down = 0.34, .lift = 0.1, .ahead = {0.0, 0.0}, .curl = 40, .tip = 24}},
    {"bound", {.time = 1.9, .stride = 2.2, .down = 0.34, .lift = 0.1, .ahead = {0.0, 0.0}, .curl = 40, .tip = 22}},
  };
  return all;
}

AnimalClip bounding(double n, double length, double rise, double on) {
  return clip("Fly in bounds", "air", length, true, [=](APose& p, double, double u, const ClipContext& a) {
    const BirdWays& ways = birdOf(p.skel).ways;
    const auto w = [](double v) { return sin(TAU * (v - 0.4)); };
    const double shut = hold(u, on - 0.02, on + 0.1, 0.88, 0.995), v = min(u / on, 1.0) * n;
    p.y += rise * (w(u) - w(0));
    airborne(p, a, 13 * cos(TAU * (u - 0.4)) + 1.5 * sin(TAU * (v - 0.1)) * (1 - shut), {.fan = lerp(ways.fan, 0, shut), .look = 3});
    wings(p, a, between(spread(beat(v, ways.beat)), {.spread = 0.06, .raise = 4}, shut));
  }, {.tempo = false, .speed = 8});
}
const OwnClips& PERCHED() {
  static const OwnClips all{
    {"Perch", clip("Sit on a branch", "rest", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      p.through = true;
      // (the branch is under y = 0: the toes go round it)
      toes(p, {.grip = 27 + 2 * wave(u * 2)});
      p.y -= 0.24;
      p.leg("*", {.out = -0.05});
      const double slip = ring(t - 5.2, 1.6, 1.1) * (t > 5.2 ? 1 : 0);
      const double left = darts(t, {{0, 0}, {0.6, 32}, {1.7, 14}, {2.6, -38}, {3.7, -24}, {4.6, 10}, {6.6, 40}, {7.4, 0}}, 0.08);
      const double tilt = darts(t, {{0, 0}, {0.6, 14}, {1.7, 0}, {3.7, -18}, {4.6, 0}, {6.6, 10}, {7.4, 0}}, 0.08);
      p.up += 4 + 1.5 * wave(u * 2) - 9 * slip;
      p.breathe(u * 4, 0.9);
      gaze(p, a, {.left = left, .tilt = tilt}, {.up = -0.12, .keep = 0.6});
      p.tail({.up = 12 * slip - 9 * hold(t, 2.55, 2.62, 2.66, 2.86)});
      wings(p, a, {.raise = 10 * max(0.0, slip) + 5 * hold(t, 2.55, 2.65, 2.7, 2.9)});
      p.blink(blinks(t, 0.62, 2.62, 4.62, 6.62));
    })},
    {"TakeOff", upon("TakeOff", [](APose& p, double t) {
      const double l = 0.24 * hold(t, 0.46, 0.66, 0.85, 1.15);
      p.y += l;
      p.shift("*", {.up = l});
      tuckLegs(p, ramp(t, 0.5, 0.95));
    })},
    {"Fly", upon("Fly", [](APose& p) { tuckLegs(p, 1); })},
    {"Glide", upon("Glide", [](APose& p) { tuckLegs(p, 1); })},
    {"Land", upon("Land", [](APose& p, double t) { p.y += 0.56 * hold(t, 0, 0.12, 0.32, 0.72); })},
    {"Sit", upon("Sit", [](APose& p, double, double u) { swell(p, {.breast = 0.25 + 0.1 * wave(u * 3), .belly = 0.3 + 0.12 * wave(u * 3)}); })},
    {"Sleep", upon("Sleep", [](APose& p, double, double u) { swell(p, {.breast = 0.65 + 0.16 * wave(u), .belly = 0.7 + 0.2 * wave(u)}); })},
    {"FallAsleep", upon("FallAsleep", [](APose& p, double t) { swell(p, {.breast = 0.25 + 0.4 * ramp(t, 0.6, 2.4), .belly = 0.3 + 0.4 * ramp(t, 0.6, 2.4)}); })},
    {"Die", upon("Die", [](APose& p, double t, double, const ClipContext& a) {
      p.y += 0.1 * hold(t, 0.3, 0.52, 0.8, 1.1);
      wings(p, a, {.spread = -0.18 * ramp(t, 0.8, 1.3), .raise = -13 * ramp(t, 0.8, 1.3)}, 'L');
    })},
    {"Dead", upon("Dead", [](APose& p, double, double, const ClipContext& a) { wings(p, a, {.spread = -0.18, .raise = -13}, 'L'); })},
    // (such short necks turn too fast in the time a hen takes)
    {"EatStart", BIRD()["EatStart"].with({.length = 0.85, .fn = [](APose& p, double t, double u, const ClipContext& a) { BIRD()["EatStart"].fn(p, t * (0.6 / 0.85), u, a); }})},
    {"EatEnd", BIRD()["EatEnd"].with({.length = 0.95, .fn = [](APose& p, double t, double u, const ClipContext& a) { BIRD()["EatEnd"].fn(p, t * (0.7 / 0.95), u, a); }})},
    {"Swim", std::nullopt},
  };
  return all;
}
const OwnClips& PASTIMES() {
  static const OwnClips all{
    {"PuffUp", clip("Puff up against the cold", "feel", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // a ball with a beak in it; now and then it shivers, and draws up one foot and then the other
      const double shiver = hold(t, 1.7, 1.85, 2.5, 2.8), one = hold(t, 0.2, 0.6, 1.4, 1.7), other = hold(t, 2.9, 3.3, 4.3, 4.7), s = shiver * wave(t * 9), b = 0.13 * wave(u * 2);
      over(p, a, -0.85 * one + 0.85 * other);
      p.y -= 0.2;
      p.up += 3;
      p.roll += 1.6 * s;
      swell(p, {.throat = 0.45, .breast = 1.1 + b, .belly = 1.25 + b});
      for (const char* id : {"L", "R"}) {
        const double k = *id == 'L' ? one : other;
        p.leg(id, {.up = 0.26 * k, .flat = 1 - k, .curl = 34 * k});
        toes(p, {.grip = 40 * k, .shut = 0.7 * k}, *id);
      }
      gaze(p, a, {.up = -5, .left = darts(t, {{0, -8}, {1.7, 10}, {3, 16}, {4.6, -8}}, 0.12), .tilt = 2 * s}, {.up = -0.42, .ahead = -0.1, .left = 0.02 * s});
      wings(p, a, {.spread = 0.05, .raise = 13 + 3 * s});
      p.tail({.up = -4 + 2 * s});
      p.blink(max(0.3 + 0.7 * shiver, blinks(t, 0.4, 3.2)));
    })},
    {"Bathe", clip("Bathe in a puddle", "tricks", 4.2, true, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      p.through = true;
      // the breast goes in and throws the water over the back, twice; then the whole bird is a brush in a bucket
      const double dip = hold(t, 0.2, 0.42, 0.5, 0.72) + hold(t, 0.95, 1.17, 1.25, 1.47), up = hold(t, 0.52, 0.74, 0.78, 0.98) + hold(t, 1.27, 1.49, 1.53, 1.75), shake = hold(t, 1.8, 2.0, 3.2, 3.45), w = shake * wave(t * 5), v = shake * wave(t * 5 + 0.25);
      p.y -= 0.34 + 0.08 * dip;
      p.up += -20 * dip + 16 * up;
      p.leg("*", {.out = 0.05});
      p.roll += 7 * w;
      swell(p, {.breast = 0.6, .belly = 0.7});
      gaze(p, a, {.up = -34 * dip + 26 * up, .left = 9 * w + darts(t, {{0, 0}, {3.5, 26}, {3.95, 0}}, 0.09), .tilt = -13 * v}, {.up = -0.5 * dip + 0.1 * up - 0.15 * shake, .ahead = 0.3 * dip});
      const double spread = 0.12 + 0.1 * dip + 0.24 * shake, raise = 18 + 26 * dip + 14 * up + 30 * shake;
      wings(p, a, {.spread = spread, .raise = raise + 15 * w, .bend = 9 * v}, 'L');
      wings(p, a, {.spread = spread, .raise = raise - 15 * w, .bend = -9 * v}, 'R');
      p.tail({.up = 8 + 8 * dip, .left = 18 * v});
      fan(p, 20 + 14 * shake);
      p.jaw(5 * up);
      p.blink(max(0.75 * dip, 0.65 * shake, blinks(t, 3.55)));
    }, {.marks = {{"splash", 0.45}, {"splash2", 1.2}, {"shake", 1.95}}})},
  };
  return all;
}
AnimalClip sing(const Str& label, double length, const List<Note>& notes, const SongWay& o) {
  return clip(label, "voice", length, false, [=](APose& p, double t, double, const ClipContext& a) {
    carried(p, a);
    const double k = hold(t, 0.02, 0.32, length - 0.5, length - 0.12), up = o.up, j = o.jerk, w = o.wings;
    double open = 0, high = 0, hit = 0;
    for (const auto& [b, l, h, hz] : notes) {
      const double n = hold(t, b - 0.07, b, b + l, b + l + 0.09);
      open += n * (hz ? 0.62 + 0.38 * wave((t - b) * hz) : 1);
      high += n * h;
      hit += hold(t, b - 0.09, b, b + 0.02, b + 0.2);
    }
    p.up += (0.35 * up * k + 3 * j * hit) * 0.8;
    p.y += 0.03 * k - 0.05 * j * hit;
    swell(p, {.throat = 0.45 * k + 0.85 * open, .breast = 0.45 * k + 0.12 * open, .belly = 0.2 * k});
    gaze(p, a, {.up = up * k + 13 * high + 4 * j * hit, .left = o.sway * wave(t * 0.42) * k, .tilt = 3 * wave(t * 0.7) * k}, {.up = 0.14 * k + 0.05 * high, .ahead = 0.08 * hit});
    p.jaw(o.wide * open);
    p.tail({.up = -o.tail * hit});
    wings(p, a, {.spread = 0.1 * w * k, .raise = w * k * (12 + 4 * wave(t * 8)) + 3 * hit});
    if (o.crest) p.turn("Crest", o.crest * k);
    p.blink(max(0.28 * min(1.0, open), blinks(t, length - 0.3)));
  }, {.into = "Idle", .marks = {{"call", notes[0].at}}});
}
const AnimalClip& HANG() {
  static const AnimalClip hang = clip("Hang upside down", "tricks", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
    carried(p, a);
    p.through = true;
    const double s = 9 * wave(u * 3), free = hold(t, 2.5, 2.9, 3.6, 4.0), h = 0.95;
    p.roll += 180;
    p.y += 1.15;
    p.up += s;
    p.z += h * sin(s * DEG);
    dangling(p, "*", 1, {26 + s, -20 + s, 24 + s, 96 + s}, 2);
    toes(p, {.grip = 40});
    if (free > 0) {
      constexpr double to[] = {70, -70, 40, -30};
      p.leg("R", {.joints = mapped(p.legs["R"].joints, [&](double v, int i) { return lerp(v, to[i], free); })});
      toes(p, {.grip = -20 * free}, 'R');
    }
    const double left = darts(t, {{0, 0}, {0.7, 34}, {1.6, 12}, {2.4, -30}, {4.2, -44}, {5.3, 0}}, 0.12);
    p.neck({.up = 24 + 5 * wave(u * 3 + 0.2), .left = left * 0.4}).head({.up = 16, .left = left * 0.6, .tilt = left * 0.25});
    swell(p, {.breast = 0.2, .belly = 0.2});
    wings(p, a, {.spread = 0.05 + 0.24 * free, .raise = 7 + 6 * abs(wave(u * 3 + 0.1)) + 26 * free, .bend = 6 * free * wave(t * 3)});
    p.tail({.up = 6 * wave(u * 3 + 0.3)});
    fan(p, 14 * free);
    p.jaw(9 * hold(t, 4.3, 4.4, 4.5, 4.65));
    p.blink(blinks(t, 0.72, 2.42, 5.32));
  });
  return hang;
}
const OwnClips& SHUFFLE() {
  static const OwnClips all = [] {
    OwnClips s;
    for (const auto& way : {std::pair<const char*, int>("Walk", 0), {"Run", 0}, {"WalkBack", 0}, {"TurnLeft", 1}, {"TurnRight", -1}}) {
      const double w = way.second, ahead = way.first == Str("Run") ? 0.12 : 0;
      s[way.first] = upon(way.first, [=](APose& p, double, double u, const ClipContext& a) { gaze(p, a, {.left = w * (26 + 12 * wave(u * 2))}, {.ahead = ahead, .left = 0.1 * w, .keep = 0.4}); });
    }
    return s;
  }();
  return all;
}
const Named<Gait>& SHUFFLING() {
  static const Named<Gait> all{
    {"walk", {.time = 0.9, .stride = 0.9, .down = 0.62, .lift = 0.12, .tip = 16}},
    {"trot", {.time = 0.85, .stride = 1.4, .down = 0.5, .lift = 0.14, .tip = 18, .carry = -0.04}},
  };
  return all;
}

// ---- the pieces of what they wear ------------------------------------------------------------------------------------------------------------------
const List<Str>& KIN() {
  static const List<Str> kin{"parrot", "songbird", "pigeon"};
  return kin;
}
V3 facing(const Vec3& n) { return {-asin(clamp(n.y, -1, 1)) / DEG, atan2(n.x, n.z) / DEG, 0}; }
Mat4 upright(const Vec3& at, const Vec3& y, double size, const Vec3& ahead) {
  const Vec3 u = y.clone().normalize();
  Vec3 z = ahead.clone().addScaledVector(u, -ahead.dot(u));
  if (z.lengthSq() < 1e-4) z.copy(X).addScaledVector(u, -u.x);
  z.normalize();
  return Mat4().makeBasis(Vec3().crossVectors(u, z).multiplyScalar(size), u * size, z * size).setPosition(at);
}
List<Vec3> circle(const Vec3& at, const Vec3& n, double r, int steps) {
  const Mat4 m = upright(at, n, r);
  return filled(steps, [&](int i) { const double a = (double(i) / steps) * TAU; return Vec3(Vec3(sin(a), 0, cos(a)).applyMatrix4(m)); });
}
void loop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAt& skin, int cols) { sweep(k.sink(channel), pts, r, skin, {.closed = true, .cols = cols}); }
OnHead onHead(Kit& k, double c, const HeadWay& o) {
  // (a peaked crown has it further ahead, before the peak)
  const Anchor& a = k.need("hat");
  const double r = a.r * c;
  const Vec3 q = a.at.clone().addScaledVector(a.up, a.r * 0.3).addScaledVector(a.ahead, -a.r * 0.6);
  const Mat4 m = k.stand("hat", {.up = o.up * r, .ahead = o.ahead * r + (k.flesh.at(q) < 0 ? 0.32 * a.r : 0), .tilt = o.tilt}).multiply(Mat4().makeRotationZ(o.roll * DEG)).scale({r, r, r});
  return {r, m, k.on("Head"), {m}};
}
List<Vec3> hoop(const HatSpace& P, double r, double y, int n) {
  return filled(n, [&](int i) { const double a = (double(i) / n) * TAU; return P(sin(a) * r, y, cos(a) * r); });
}
void crush(Kit& k) { press(k, [](const Vec3&, std::string_view) { return 1.0; }, {"crest"}); }
void band(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& out, const Of<double(double f)>& wide, double thick, const SkinAt& skin) {
  constexpr V2 prof[] = {{-1, 0}, {-1, 0.7}, {-0.82, 1}, {0.82, 1}, {1, 0.7}, {1, 0}, {0, -0.05}, {-1, 0}};
  constexpr int cols = 8;
  const int n = int(pts.size());
  Floats P(n * cols * 3), N(P.size());
  const List<Skin> sk = mapped(pts, [&](const Vec3& p) { return skin(p); });
  for (int i = 0; i < n; i++) {
    const Vec3 t = pts[min(n - 1, i + 1)].clone().sub(pts[max(0, i - 1)]).normalize(), o = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), x = Vec3().crossVectors(o, t);
    const double w = (wide.isValue() ? wide.value() : wide(double(i) / (n - 1))) / 2;
    for (int j = 0; j < cols; j++) {
      const auto [a, b] = prof[j];
      const int m = (i * cols + j) * 3;
      const double g = j > 5 ? -1 : 1;
      pts[i].clone().addScaledVector(x, a * w).addScaledVector(o, b * thick).toArray(P, m);
      Vec3(g * o.x + a * 0.4 * x.x, g * o.y + a * 0.4 * x.y, g * o.z + a * 0.4 * x.z).toArray(N, m);
    }
  }
  addGrid(k.sink(channel), n, cols, P, [&](int i, int) -> const Skin& { return sk[i]; }, {.hint = &N});
}
List<RingPoint> along(Kit& k, const Pts& pts, int n, const Of<double(double f)>& off) {
  const Curve c = curve(pts);
  return filled(n + 1, [&](int i) {
    const double f = double(i) / n;
    const Onto q = k.flesh.onto(c(f), true);
    return RingPoint{q.p.clone().addScaledVector(q.n, off(f)), q.n};
  });
}
List<Vec3> strung(const List<Vec3>& pts, int n) {
  List<Vec3> c = pts;
  c.push_back(pts[0]);
  Doubles len{0};
  for (size_t i = 1; i < c.size(); i++) len.push_back(len[i - 1] + c[i].distanceTo(c[i - 1]));
  return filled(n, [&](int i) {
    const double w = (double(i) / n) * len.back();
    int j = 1;
    while (len[j] < w) j++;
    return Vec3(c[j - 1].clone().lerp(c[j], (w - len[j - 1]) / either(len[j] - len[j - 1], 1)));
  });
}
NeckRing neckRing(Kit& k, double f, double lean) {
  const Curve c = curve(mapped(listOf<Str>(k.skel.roles.neck, "Head"), [&](const Str& b) { return v3(k.j(b)); }));
  const Vec3 p = c(f), d = c(min(1.0, f + 0.15)).sub(c(max(0.0, f - 0.15))).normalize().add(Vec3(0, 0, lean)).normalize();
  const auto q = k.ring(p, d, 16);
  Vec3 at;
  for (const RingPoint& e : q) at.add(e.p);
  at.multiplyScalar(1.0 / 16);
  double r = 0;
  for (const RingPoint& e : q) r += e.p.distanceTo(at);
  return {at, d, r / 16};
}
int foremost(const List<RingPoint>& ring, double x) {
  double z = 0;
  for (const RingPoint& q : ring) z += q.p.z;
  z /= double(ring.size());
  const auto off = [&](const RingPoint& q) { return abs(q.p.x - x) + (q.p.z < z ? 1 : 0); };
  int b = 0;
  for (size_t i = 0; i < ring.size(); i++) if (off(ring[i]) < off(ring[b])) b = int(i);
  return b;
}
EyeAt eyeOf(Kit& k) {
  const Vec3 e = v3(k.j("LeftEye")), n = k.flesh.normal(e.x + 0.01, e.y, e.z);
  return {e, Vec3(max(0.4, n.x), n.y * 0.3, clamp(n.z, 0.1, 0.8)).normalize(), k.need("hat").r * 0.3};
}
InBill inBill(Kit& k, double f) {
  const Vec3 a = v3(k.j("Jaw")).setX(0), b = v3(birdOf(k.skel).beak).setX(0), out = b.clone().sub(a).normalize();
  return {a.clone().lerp(b, f), out, Vec3(0, out.z, -out.y), k.need("hat").r, k.on("Head")};
}
ShankAt shankAt(Kit& k, const Str& side, double f) {
  const Vec3 a = v3(k.j(side + "Foot")), b = v3(k.j(side + "Toe")), p = a.clone().lerp(b, f);
  const auto h = k.flesh.hit(p, X * (side == "Left" ? 1 : -1), 0.1);
  return {p, a.clone().sub(b).normalize(), h ? h->distanceTo(p) : 0.015, k.on(side + "Foot")};
}
void bared(Kit& k, const Vec3& at, double near) {
  press(k, [&](const Vec3& p, std::string_view part) { return part == "shank" && p.distanceTo(at) < near ? 1.0 : -1.0; }, {"fluff", "boot"});
}

namespace {
constexpr int CAP_ROWS = 20, CAP_COLS = 40;
}
Vec3 Cap::dir(double a, double t) const { return u.clone().multiplyScalar(cos(t * DEG)).addScaledVector(fw, sin(t * DEG) * cos(a * DEG)).addScaledVector(X, sin(t * DEG) * sin(a * DEG)); }
double Cap::size(double a, double t) const {
  const double x = (mod(mod(a, 360) + 360, 360) / 360) * CAP_COLS, y = clamp(t / 8, 0, CAP_ROWS - 1.001);
  const int i = int(floor(y)), j = int(floor(x)) % CAP_COLS;
  const auto g = [&](int m) { return lerp(R[m][j], R[m][(j + 1) % CAP_COLS], x - floor(x)); };
  return lerp(g(i), g(i + 1), y - i);
}
Vec3 Cap::at(double a, double t, double lift) const {
  Vec3 p = c.clone().addScaledVector(dir(a, t), size(a, t) + o.off + lift);
  if (o.warp) o.warp(p, a, t);
  return p;
}
RingPoint Cap::on(double a, double t, double lift) const {
  const Vec3 d = dir(a, t);
  Vec3 n = t < 8 ? u : Vec3().crossVectors(at(a, t + 3, 0).sub(at(a, t - 3, 0)), at(a + 4, t, 0).sub(at(a - 4, t, 0))).normalize();
  if (n.dot(d) < 0) n.negate();
  return {at(a, t, o.thick + lift), n};
}
Cap cap(Kit& k, std::string_view channel, const CapOptions& o) {
  constexpr int nt = CAP_ROWS, na = CAP_COLS;
  const Anchor& h = k.need("hat");
  const Vec3 e = eyeOf(k).e;
  Cap q;
  q.o = o;
  q.s = k.on("Head");
  q.c = Vec3(0, lerp(e.y, h.at.y, 0.12), lerp(e.z, h.at.z, 0.55));
  q.u = Vec3(0, cos(o.tilt * DEG), -sin(o.tilt * DEG));
  q.fw = Vec3(0, -q.u.z, q.u.y);
  const double far = max(h.at.distanceTo(q.c) * 1.4, h.r * 1.45);
  List<Doubles>& R = q.R;
  R = filled(nt, [&](int i) {
    return filled(na, [&](int j) {
      const auto at = k.flesh.hit(q.c, q.dir((j * 360.0) / na, i * 8), far * 2);
      return min(i < 9 ? far * 1.7 : far, at ? at->distanceTo(q.c) : far);
    });
  });
  double top = 0;
  for (double r : R[0]) top += r;
  R[0].assign(na, top / na);
  for (int n = 0; n < o.stiff; n++) {
    const List<Doubles> was = R;
    for (int i = 0; i < nt; i++) for (int j = 0; j < na; j++) {
      const Doubles& row = was[i];
      R[i][j] = max(row[j], (row[(j + 1) % na] + row[(j + na - 1) % na] + was[max(i - 1, 0)][j] + was[min(i + 1, nt - 1)][j]) / 4);
    }
  }
  const int rows = o.rows, nc = k.n(44);
  Floats P((rows + 3) * nc * 3), N(P.size());
  for (int i = 0; i < rows + 3; i++) for (int j = 0; j < nc; j++) {
    // over its edge and a little way in under it
    const double a = (double(j) / nc) * 360, t = q.low(a) * min(1.0, double(i) / rows) - (i == rows + 2 ? 6 : 0);
    RingPoint g = q.on(a, t);
    if (i > rows) g = {q.at(a, t, 0), g.n.negate()};
    g.p.toArray(P, (i * nc + j) * 3);
    g.n.toArray(N, (i * nc + j) * 3);
  }
  addGrid(k.sink(channel), rows + 3, nc, P, [&](int, int) -> const Skin& { return q.s; }, {.closed = true, .hint = &N});
  press(k, [&](const Vec3& p, std::string_view) {
    const Vec3 d = p.clone().sub(q.c);
    const double l = d.length();
    return l > far * 1.9 ? -1.0 : q.low(atan2(d.x, d.dot(q.fw)) / DEG) - acos(clamp(d.dot(q.u) / l, -1, 1)) / DEG - 1;
  }, {"body", "hackle", "ruff", "head"});
  crush(k);
  return q;
}
void rimOfCap(Kit& k, std::string_view channel, const Cap& c, const Girth& r, double up, int n) {
  loop(k, channel, filled(n, [&](int i) { const double a = (double(i) / n) * 360; return c.on(a, c.low(a) - up, -r.along * 0.35).p; }), r, c.s);
}
void flower(Kit& k, const Vec3& at, const Vec3& n, double r, const Skin& s, const FlowerOptions& o) {
  const Mat4 m = upright(at, n);
  const Vec3 x = Vec3().setFromMatrixColumn(m, 0), z = Vec3().setFromMatrixColumn(m, 2);
  for (int l = 0; l < o.rows; l++) for (int i = 0; i < o.petals; i++) {
    const double w = ((i + l * 0.5) / o.petals) * TAU, g = 1 - 0.25 * l;
    const Vec3 d = x.clone().multiplyScalar(sin(w)).addScaledVector(z, cos(w));
    k.lock(at.clone().addScaledVector(d, r * 0.1), d.clone().addScaledVector(n, o.rise + 0.5 * l), {.len = r * g, .wide = r * o.wide * g, .thick = 0.22, .flat = n.clone().cross(d), .skin = s, .sink = o.petal, .belly = 0.64});
  }
  k.bead(o.middle, at.clone().addScaledVector(n, r * 0.14), {r * 0.2, r * 0.2, r * 0.16}, s, {.rows = 7, .cols = 10, .turn = facing(n)});
}

}  // namespace fx::animals::perchers
