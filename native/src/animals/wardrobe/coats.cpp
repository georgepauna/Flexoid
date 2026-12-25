#include "coats.h"

#include "../../core/math.h"
#include "../wear.h"
#include "necks.h"

namespace fx::animals::wardrobe {

Trunk trunk(Kit& k) {
  const Anchor& g = k.need("girth");
  const Roles& roles = k.skel.roles;
  const double hips = roles.back.empty() ? g.at.z - g.r * 2 : k.j(roles.back.back())[2];
  const List<Str>& ahead = roles.neck.empty() ? roles.front : roles.neck;
  const double throat = ahead.empty() ? g.at.z + g.r : k.j(roles.neck.empty() ? ahead.back() : ahead[0])[2];
  const auto top = k.flesh.hit(g.at, {0, 1, 0}, 2, true);
  return {g, hips, max(g.at.z + g.r * 0.35, throat), (top ? *top : g.at).y, g.r * 0.05};
}
Anchor breast(Kit& k, double z) {
  constexpr int n = 12;
  const Vec3 m = core(k)(z), top = onRibs(k, m, 0, 0);
  const Str bone = k.skel.roles.neck.empty() ? k.skel.names[0] : k.skel.roles.neck[0];
  const Vec3 c(k.j(bone));
  const auto hit = k.flesh.hit(c, {0, -0.5, 1}, 1, true);
  const Vec3 low = hit ? *hit : c + Vec3(0, -0.05, 0.05);
  Vec3 ahead = Vec3(0, low.z - top.z, top.y - low.y).normalize(), mid;
  const auto ring = k.ring(top.clone().lerp(low, 0.5), ahead, n);
  for (const RingPoint& q : ring) mid.add(q.p);
  mid.multiplyScalar(1.0 / n);
  if (ahead.z < 0) ahead.negate();
  double r = 0;
  for (const RingPoint& q : ring) r += q.p.distanceTo(mid);
  return {bone, mid, {0, ahead.z, -ahead.y}, ahead, r / n};
}

namespace {

/** What has a trunk of another shape. */
const List<Str> LEVEL{"bird", "swimmer", "serpent", "crawler", "tentacled"};
List<Str> notLevel(const List<Str>& more) { return listOf<Str>(LEVEL, more); }

struct BeltOptions { double wide = 0, thick = 0; Of<double(const Vec3& p)> over = 0.002; double buckle = 0.31; };
/** A strap round the trunk with its buckle low on the left; over cloth it stands out as far as `over` says at a height. */
void belt(Kit& k, std::string_view strap, std::string_view metal, const Vec3& at, const BeltOptions& o) {
  const auto s = k.strap(strap, at, {0, 0, 1}, {.wide = o.wide, .thick = o.thick, .off = o.over, .lie = true});
  const RingPoint& b = s[int(fx::round(double(s.size()) * o.buckle))];
  buckle(k, metal, b, o.wide * 1.1, {0, 1, 0}, k.trunkAt(b.p));
}
/** A cushion on cloth: the points of it from one row and column to another, swollen in the middle and sewn down at its edges. */
void pad(Kit& k, std::string_view channel, const Sheet& cloth, const V2& rows, const V2& cols, double h) {
  constexpr int R = 10, C = 10, N = C + 1;
  const int lastRow = int(cloth.size()) - 1, lastCol = int(cloth[0].size()) - 1;
  const auto at = [&](double u, double v) {
    const double a = clamp(lerp(rows[0], rows[1], u), 0, lastRow), b = clamp(lerp(cols[0], cols[1], v), 0, lastCol);
    const int i = min(lastRow - 1, int(floor(a))), j = min(lastCol - 1, int(floor(b)));
    return cloth[i][j].clone().lerp(cloth[i][j + 1], b - j).lerp(cloth[i + 1][j].clone().lerp(cloth[i + 1][j + 1], b - j), a - i);
  };
  const auto swell = [](double x) { return pow(1 - pow(abs(x * 2 - 1), 5), 0.5); };
  List<Vec3> all;
  for (int i = 0; i <= R; i++) for (int j = 0; j <= C; j++) {
    const double u = double(i) / R, v = double(j) / C;
    const Vec3 along = at(min(1, u + 0.02), v) - at(max(0, u - 0.02), v), across = at(u, max(0, v - 0.02)) - at(u, min(1, v + 0.02));
    all.push_back(at(u, v) + Vec3().crossVectors(along, across).normalize() * (h * swell(u) * swell(v) - h * 0.04));
  }
  // (only its outside: its edges are sunk in the cloth it is sewn on)
  const auto skins = mapped(all, k.trunkAt);
  Floats P(all.size() * 3), H(P.size());
  for (size_t i = 0; i < all.size(); i++) all[i].toArray(P, int(i) * 3), k.flesh.normal(all[i]).toArray(H, int(i) * 3);
  addGrid(k.sink(channel), R + 1, N, P, [&](int i, int j) -> const Skin& { return skins[i * N + j]; }, {.hint = &H});
}
const Vec3& nearest(const Sheet& cloth, const Vec3& p) {
  const Vec3* b = &cloth[0][0];
  double d = INF;
  for (const auto& row : cloth) for (const Vec3& q : row) if (const double e = q.distanceToSquared(p); e < d) d = e, b = &q;
  return *b;
}
/** The middle of an edge of cloth. */
Vec3 middle(const List<Seam>& line) {
  Vec3 m;
  for (const Seam& e : line) m.add(e.p);
  return m.multiplyScalar(1 / double(line.size()));
}

void jumper(Kit& k) {
  const Trunk b = trunk(k);
  const Anchor &g = b.g, &a = k.collar();
  const LegDef* fl = nullptr;
  List<Str> foreBones, hindBones;
  for (const LegDef& l : k.skel.legs) {
    const bool fore = l.kind == "fore";
    if (fore && !fl) fl = &l;
    List<Str>& to = fore ? foreBones : hindBones;
    to.insert(to.end(), l.bones.begin(), l.bones.end());
    to.push_back(l.toe);
  }
  const Forms fore = k.only(foreBones), hind = k.only(hindBones), head = k.only({k.skel.roles.head});
  const V3 elbow = fl ? k.j(fl->bones[1]) : V3{}, wrist = fl ? k.j(fl->bones.size() > 2 ? fl->bones[2] : fl->toe) : elbow;
  const Vec3 cuff(0, lerp(elbow[1], wrist[1], 0.42), lerp(elbow[2], wrist[2], 0.42)), down = Vec3(0, wrist[1] - elbow[1], wrist[2] - elbow[2]).normalize(), c = a.at + a.ahead * (-a.r * 0.3);
  const double rear = lerp(b.hips, g.at.z, 0.42);
  const auto inside = [&](const Vec3& p, std::string_view, const Prim& f) {
    if (head.includes(f)) return -0.02;
    return min((c - p).dot(a.ahead), hind.includes(f) ? min(-0.004, p.z - rear) : p.z - rear, fore.includes(f) ? -Vec3(0, p.y - cuff.y, p.z - cuff.z).dot(down) : 9);
  };
  // two bands and a row of diamonds between them
  const double w = g.r * 0.09, z0 = lerp(rear, c.z, 0.36), z1 = lerp(rear, c.z, 0.66), mid = (z0 + z1) / 2;
  const auto diamonds = [&](const Vec3& p) {
    const double s = g.r * 0.4, u = abs(mod(mod(p.y / s, 1) + 1, 1) - 0.5) * s;
    return s * 0.27 - u * 0.8 - abs(p.z - mid) * 0.8;
  };
  const auto pattern = [&](const Vec3& p, std::string_view, const Prim& f) { return fore.includes(f) ? -0.01 : max(w - abs(p.z - z0), w - abs(p.z - z1), diamonds(p)); };
  for (const List<Seam>& edge : k.shell("knit", g.r * 0.045, inside, {.even = 4, .also = {"band", pattern}})) {
    const Vec3 m = middle(edge);
    const bool up = m.distanceTo(c) < a.r * 0.9;
    const double r = up ? a.r * 0.17 : g.r * 0.07;
    const Vec3 second = up ? a.ahead * (a.r * 0.24) : m.z < lerp(rear, g.at.z, 0.4) ? Vec3(0, 0, r * 1.25) : Vec3(0, r * 1.25, 0);
    k.hem("rib", edge, r);
    k.hem("rib", mapped(edge, [&](const Seam& e) { return Seam{e.p + second, e.skin}; }), r * 0.95);
  }
}

void raincoat(Kit& k) {
  const Trunk b = trunk(k);
  const Anchor& g = b.g;
  const double t = b.t, z0 = lerp(b.hips, g.at.z, -0.08), z1 = lerp(g.at.z, b.chest, 0.72);
  const Anchor a = breast(k, z1);
  const double low = max(k.skel.afloat ? -9 : 0.025, min(b.top - g.r * 1.35, g.at.y - g.r * 0.35));
  const Sheet out = k.cover("oil", backBetween(k, z0, z1, 8), {
    .reach = g.r * 2.6, .off = t * 0.7, .thick = t, .rows = 26, .hem = "seam", .over = true,
    .to = [&](double f) { return low + g.r * 0.35 * smoothstep(0.82, 1, f) + g.r * 0.55 * pow(smoothstep(0.16, 0, f), 2); },
  });
  const int half = int(out[0].size()) / 2, last = int(out.size()) - 1;
  // the seam down the back, and the one that sets on the shoulders
  const auto way = [&](const Vec3& p) { return (p - core(k)(p.z)).normalize(); };
  const auto lift = [&](const Vec3& p) { return p + way(p) * (t * 0.25); };
  List<Vec3> spine, shoulders;
  for (const auto& row : out) spine.push_back(lift(row[half]));
  k.cord("seam", spine, Girth(t * 0.5, t * 0.3), k.trunkAt, {.cols = 5, .per = 1.5});
  const auto& set = out[int(fx::round(last * 0.7))];
  for (size_t i = 0; i < set.size(); i += 2) shoulders.push_back(lift(set[i]));
  k.cord("seam", shoulders, Girth(t * 0.5, t * 0.3), k.trunkAt, {.cols = 5, .per = 2});
  belt(k, "oil", "metal", g.at, {.wide = g.r * 0.22, .thick = t, .over = [&](const Vec3& p) { return t * (p.y > low - g.r * 0.05 ? 2.2 : 0.5); }});
  // a stand-up collar that closes under the throat, and a tab with two studs
  const Neck neck = band(k, "oil", {.wide = 0.42, .thick = 0.08, .a = &a});
  const RingPoint f = neck.at(0);
  k.hem("seam", mapped(neck.ring, [&](const RingPoint& e) { return Seam{e.p + neck.d * (a.r * 0.22), neck.skin(e.p)}; }), a.r * 0.045);
  const Spot tab = facing(k, f.p, outward(f), neck.d, a.r * 0.3, neck.skin(f.p));
  tab.ball("oil", {0, 0, 0}, {0.62, 0.16, 0.8}, {.rows = 6, .cols = 12, .warp = [](Vec3& p) { p.x = sign(p.x) * pow(abs(p.x), 0.6); p.z = sign(p.z) * pow(abs(p.z), 0.6); }});
  for (double z : {-0.36, 0.36}) tab.turn({.to = V3{0, 0.12, z}}).lathe("metal", {{0, 0.12}, {0.12, 0.11}, {0.2, 0.04}, {0.2, -0.04}}, {.cols = 12});
  // the hood lies on the shoulders, open, with its lining showing
  constexpr int round = 22;
  const RingPoint s = neck.at(0.5);
  const Vec3 z = square(neck.d, s.n);
  const Spot hood = facing(k, s.p + z * (-a.r * 0.35), s.n, z, a.r, k.neckAt(s.p));
  const auto lip = filled(round, [&](int i) {
    const double q = (double(i) / round) * TAU;
    return V3{sin(q) * 0.92, 0.34 + 0.12 * cos(q) - 0.2 * pow(abs(sin(q)), 2), 0.1 + cos(q) * 0.62};
  });
  for (bool lining : {false, true}) {
    const double size = lining ? 0.93 : 1;
    const Sheet bag = filled(6, [&](int i) {
      const double v = i / 5.0, w = sqrt(1 - v * v * 0.98);
      return filled(round + 1, [&](int j) {
        const auto [x, y, ahead] = lip[j % round];
        return hood.at(x * w * size, lerp(y, -0.16, pow(v, 0.8)) + (1 - size) * 0.6 * v, lerp(ahead, -0.25, v) * (0.35 + 0.65 * w) * size);
      });
    });
    k.cloth(lining ? "inside" : "oil", bag, {.off = a.r * (lining ? 0.08 : 0.05), .thick = a.r * 0.03, .even = 1, .skin = k.neckAt, .press = false});
  }
  k.cord("seam", mapped(lip, [&](const V3& p) { return hood.at(p); }), a.r * 0.055, k.neckAt, {.closed = true, .cols = 6});
  // the pocket on its left
  const V2 rows{lerp(last * 0.3, last * 0.52, 0), lerp(last * 0.3, last * 0.52, 1)}, cols{lerp(half * 0.12, half * 0.42, 0), lerp(half * 0.12, half * 0.42, 1)};
  pad(k, "oil", out, rows, cols, t * 1.4);
  const auto flap = filled(7, [&](int i) {
    const Vec3& p = out[int(fx::round(lerp(rows[0], rows[1], i / 6.0)))][int(fx::round(cols[1]))];
    return lift(p).addScaledVector(way(p), t * 0.4);
  });
  k.cord("seam", flap, Girth(t * 0.75, t * 0.6), k.trunkAt, {.cols = 6});
}

void safetyvest(Kit& k) {
  const Trunk b = trunk(k);
  const Anchor& g = b.g;
  const double t = b.t, z0 = lerp(b.hips, g.at.z, 0.42), z1 = lerp(g.at.z, b.chest, 0.7), low = min(b.top - g.r * 1.15, g.at.y - g.r * 0.05);
  const Sheet out = k.cover("cloth", backBetween(k, z0, z1), {.reach = g.r * 2.2, .off = t * 0.6, .thick = t * 0.8, .hem = "edge", .over = true, .to = [&](double f) { return low + g.r * 0.3 * smoothstep(0.75, 1, f); }});
  const int R = int(out.size()) - 1, C = int(out[0].size()) - 1;
  const auto way = [&](const Vec3& p) { return (p - core(k)(p.z)).normalize(); };
  const auto stripe = [&](const List<Vec3>& pts, const Fn<Vec3(int i)>& along) {
    const double w = g.r * 0.085;
    k.cloth("silver", mapped(pts, [&](const Vec3& p, int i) {
      return mapped(List<double>{-1, -0.33, 0.33, 1}, [&](double s) { return p.clone().addScaledVector(along(i), s * w).addScaledVector(way(p), t * 0.22); });
    }), {.off = -1, .thick = t * 0.22, .even = 0, .skin = k.trunkAt, .press = false});
  };
  // two stripes round it, one down each side of the spine
  for (double f : {0.24, 0.74}) {
    const int r = int(fx::round(R * f));
    stripe(out[r], [&](int i) { return square(out[r + 1][i] - out[r - 1][i], way(out[r][i])); });
  }
  for (double f : {0.31, 0.69}) {
    const int c = int(fx::round(C * f));
    stripe(mapped(out, [&](const List<Vec3>& r) { return r[c]; }), [&](int i) { return square(out[i][min(C, c + 1)] - out[i][c - 1], way(out[i][c])); });
  }
  belt(k, "edge", "metal", g.at, {.wide = g.r * 0.17, .thick = t, .over = [&](const Vec3& p) { return t * (p.y > low - g.r * 0.05 ? 2 : 0.4); }});
  const Anchor a = breast(k, lerp(z0, z1, 0.93));
  const Neck neck = band(k, "edge", {.wide = 0.17, .thick = 0.05, .a = &a});
  const RingPoint e = neck.at(0.02);
  buckle(k, "metal", e, a.r * 0.19, {1, 0, 0}, neck.skin(e.p));
}

void cape(Kit& k) {
  const Trunk b = trunk(k);
  const Anchor& g = b.g;
  const double t = b.t, z0 = lerp(b.hips, g.at.z, -0.3), z1 = lerp(g.at.z, b.chest, 0.78);
  const Anchor a = breast(k, lerp(z0, z1, 0.98));
  const double low = max(k.skel.afloat ? -9 : 0.025, b.top - g.r * 1.45);
  k.cover("cloth", backBetween(k, z0, z1, 9), {
    .reach = g.r * 2.8, .off = t * 0.8, .thick = t * 0.8, .rows = 34, .cols = 34, .flare = 0.22, .hem = "hem", .over = true,
    .to = [&](double f) { return low + g.r * 0.75 * smoothstep(0.55, 1, f); },
    .wave = [&](double f, double v, int side) { return g.r * 0.15 * smoothstep(0.25, 1, v) * (0.7 + sin(f * 23 + side * 0.7)) * (1 - 0.6 * smoothstep(0.7, 1, f)); },
  });
  // a collar of fur rolled round the neck over its front edge, and the cord
  const Neck neck = band(k, "collar", {.wide = 0.32, .thick = 0.1, .round = true, .a = &a});
  constexpr int N = 26;
  for (int i = 0; i < N; i++) for (double h : {-0.11, 0.02, 0.13}) {
    const RingPoint e = neck.at((i + (h > 0 ? 0.5 : 0)) / N);
    const Vec3 across = Vec3().crossVectors(neck.d, e.n);
    k.lock(e.p + neck.d * (h * a.r) + e.n * (-a.r * 0.03), neck.d * (-1 + h * 3) + e.n * 0.35 + across * (0.4 * sin(i * 4.1 + h * 9)), {.len = a.r * (0.3 + 0.06 * sin(i * 2.9)), .wide = a.r * 0.085, .thick = 0.5, .droop = 0.25, .skin = neck.skin(e.p), .points = 4, .sink = "collar", .belly = 0.4});
  }
  const RingPoint f = neck.at(0);
  const Vec3 o = outward(f);
  bow(k, "cord", f.p + o * (a.r * 0.12), o, square({0, 1, 0}, o), a.r * 0.42, neck.skin(f.p), {.ends = 1.6, .wide = 0.45});
}

void lifejacket(Kit& k) {
  const Trunk b = trunk(k);
  const Anchor& g = b.g;
  const double t = b.t, z0 = lerp(b.hips, g.at.z, 0.3), z1 = lerp(g.at.z, b.chest, 0.62), low = min(b.top - g.r * 1.3, g.at.y - g.r * 0.2);
  const Sheet out = k.cover("canvas", backBetween(k, z0, z1), {.reach = g.r * 2.3, .off = t * 0.5, .thick = t * 0.8, .over = true, .to = [&](double f) { return low + g.r * 0.25 * smoothstep(0.75, 1, f); }});
  const double R = double(out.size()) - 1, C = double(out[0].size()) - 1;
  // two rows of blocks a side, three behind each other, and one along the spine
  for (int i = 0; i < 3; i++) for (const V2& c : {V2{0.015, 0.2}, V2{0.225, 0.4}, V2{0.6, 0.775}, V2{0.8, 0.985}}) pad(k, "block", out, {R * (i / 3.0 + 0.02), R * ((i + 1) / 3.0 - 0.02)}, {C * c[0], C * c[1]}, g.r * 0.17);
  pad(k, "block", out, {R * 0.03, R * 0.97}, {C * 0.425, C * 0.575}, g.r * 0.13);
  const auto m = core(k);
  for (double f : {0.335, 0.665}) belt(k, "strap", "metal", m(lerp(z0, z1, f)), {.wide = g.r * 0.15, .thick = t * 0.9, .over = [&](const Vec3& p) { return (p.y > low - g.r * 0.05 ? g.r * 0.16 + t : t * 0.4) * 0.72; }, .buckle = 0.36});
  // the handle on its back, and the patch that shines
  const double middle = lerp(z0, z1, 0.5), l = (z1 - z0) * 0.2;
  List<Vec3> handle;
  for (const V2& at : {V2{-1, 0.22}, V2{-0.8, 0.42}, V2{0, 0.52}, V2{0.8, 0.42}, V2{1, 0.22}}) handle.push_back(onRibs(k, m(middle + l * at[0]), 0, g.r * at[1]));
  k.cord("strap", handle, Girth(g.r * 0.075, g.r * 0.035), k.trunkAt(g.at), {.up = {1, 0, 0}});
  for (int s : {1, -1}) {
    Vec3 p = nearest(out, onRibs(k, m(lerp(z0, z1, 0.17)), s * 0.62, 0));
    const Vec3 n = (p - m(p.z)).normalize();
    p.addScaledVector(n, g.r * 0.17);
    facing(k, p, n, {0, 1, 0}, g.r * 0.2, k.trunkAt(p)).ball("silver", {0, 0, 0}, {0.75, 0.12, 0.45}, {.rows = 6, .cols = 12, .warp = [](Vec3& q) { q.x = sign(q.x) * pow(abs(q.x), 0.5); q.z = sign(q.z) * pow(abs(q.z), 0.5); }});
  }
  // the collar holds it at the chest, the whistle hangs from it
  const Anchor a = breast(k, lerp(z0, z1, 0.95));
  const Neck neck = band(k, "strap", {.wide = 0.16, .thick = 0.05, .a = &a});
  const RingPoint e = neck.at(0.07);
  const double w = a.r * 0.8;
  const Onto end = k.flesh.onto(e.p + Vec3(0, -w * 0.7, 0), true);
  const Vec3 q = end.p + end.n * (w * 0.12);
  k.cord("silver", {e.p, e.p.clone().lerp(q, 0.5).addScaledVector(e.n, w * 0.1), q}, w * 0.025, neck.skin(e.p), {.cols = 5});
  k.cord("metal", {q, q + Vec3(0, -w * 0.14, 0), q + Vec3(0, -w * 0.3, w * 0.02)}, w * 0.075, neck.skin(e.p));
  k.bead("metal", q + Vec3(0, -w * 0.3, w * 0.07), w * 0.115, neck.skin(e.p), {.rows = 6, .cols = 10});
}

List<WearDef> coats() {
  return {
    {
      .id = "jumper", .label = "Knitted jumper", .about = "Knitted by an aunt who had measured somebody else, with a roll neck, short sleeves and a pattern across the back.", .slot = "body",
      .channels = {{"knit", {.kind = "knit", .color = "#3f6d8c"}}, {"band", {.kind = "knit", .color = "#f0e4c8"}}, {"rib", {.kind = "knit", .color = "#c2543a"}}},
      .not_ = notLevel({"cat", "dog", "turtle", "hedgehog", "bat", "pterosaur", "dragon"}),
      .build = jumper,
    },
    {
      .id = "raincoat", .label = "Raincoat", .about = "Yellow oilskin with a hood that is never up, press studs and one deep pocket.", .slot = "body",
      .channels = {{"oil", {.kind = "rubber", .color = "#e8b83a"}}, {"seam", {.kind = "cloth", .color = "#fff0c0"}}, {"inside", {.kind = "stripe", .color = "#4a6f8f"}}, {"metal", {.kind = "metal", .color = "#c8ccd0"}}},
      .not_ = notLevel({"dog", "badger", "frog", "turtle", "hedgehog", "kangaroo", "bat", "raccoon", "pterosaur", "dragon"}),
      .build = raincoat,
    },
    {
      .id = "safetyvest", .label = "Safety vest", .about = "Orange, with silver stripes that light up in headlamps. It makes any animal look like it knows where the road works are.", .slot = "body",
      .channels = {{"cloth", {.kind = "cloth", .color = "#ef6a2c"}}, {"silver", {.kind = "glow", .color = "#d9dede"}}, {"edge", {.kind = "cloth", .color = "#e6e24a"}}, {"metal", {.kind = "plastic", .color = "#38383c"}}},
      .not_ = notLevel({"turtle", "hedgehog", "kangaroo", "bat", "pterosaur", "dragon"}),
      .build = safetyvest,
    },
    {
      .id = "cape", .label = "Travelling cape", .about = "Plain heavy cloth that swings when it turns round, tied under the throat with a cord.", .slot = "body",
      .channels = {{"cloth", {.kind = "cloth", .color = "#4f6a52"}}, {"hem", {.kind = "braid", .color = "#c9a455"}}, {"collar", {.kind = "fur", .color = "#8b6b4e"}}, {"cord", {.kind = "braid", .color = "#e6d3a0"}}},
      .not_ = notLevel({"cat", "panda", "fox", "turtle", "hedgehog", "bear", "bat", "pterosaur", "dragon", "crocodile"}),
      .build = cape,
    },
    {
      .id = "lifejacket", .label = "Life jacket", .about = "Blocks of cork in canvas, a handle to be lifted out by, and a whistle on a string.", .slot = "body",
      .channels = {{"canvas", {.kind = "cloth", .color = "#d7532f"}}, {"block", {.kind = "cloth", .color = "#ee7a3a"}}, {"strap", {.kind = "braid", .color = "#3a4350"}}, {"metal", {.kind = "metal", .color = "#c9ced3"}}, {"silver", {.kind = "plastic", .color = "#eef0ea"}}},
      .not_ = notLevel({"turtle", "hedgehog", "kangaroo", "bat", "pterosaur", "dragon"}),
      .build = lifejacket,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_coats() { animals::registerWear(animals::wardrobe::coats()); }
}  // namespace fx
