#include "estates.h"

#include "../config.h"
#include "../core/prims.h"
#include "boots.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "modern.h"
#include "tops.h"

/**
 * What a person was, worn where everybody could see it: the rolled hood of a town councillor and the steep cone of a lady,
 * a bishop's mitre and cope, the hood nobody looks at twice, shoes with more toe than foot, a mercenary in every colour at
 * once, the hooped gown, the plain collar and the tall black hat, and the short coat of a company of horse.
 */
namespace fx::parts {

using gear::on;
using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1), BEHIND(0, 0, -1);
/** Turns what a lathe makes, which stands on its axis, to lie flat on a surface that `facing` looks out of. */
const Mat4& TURN() { static const Mat4 m = xf({0, 0, 0}, {90 * DEG, 0, 0}); return m; }

/** The drawn lines of a garment, called something else. */
ChannelDef inkAs(const Str& label) { ChannelDef d = INK; d.label = label; return d; }

/** `[f(0), f(1) … f(n - 1)]` */
template <class F> auto each(int n, F f) {
  List<decltype(f(0))> l;
  for (int i = 0; i < n; i++) l.push_back(f(i));
  return l;
}

/** `[one, ...more, ...last]` */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** How round a strip of cloth stands between its edges at `a - w` and `a + w`: 0 at both, 1 in the middle. */
double arch(double th, double a, double w) { return cos(((th - a) / w) * (PI / 2)); }

void bringHeadgear() {
  registerPart({
    .id = "chaperon",
    .slot = "hat",
    .filed = filed("medieval renaissance europe"),
    .label = "Rolled hood",
    .about = "A padded ring of cloth round the head, its gathered crest flopping over one ear with a cut edge and its long tail brought forward over the other shoulder: a hood that somebody once put on by the wrong hole, and that stayed the fashion for eighty years.",
    .walks = {"gentry", "townsfolk", "learned", "performer"},
    .channels = {{"main", {.label = "Cloth", .color = "#8a2f2a"}}, {"trim", {.label = "Crest", .color = "#a8443a"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), GAP = gapOf(c, line);
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line, GAP, {.tilt = -7, .roll = 2});
      const Tube& t = c.t.torso;
      const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
      // the roll, a little uneven, its cloth wound round it
      const List<V2> ring = each(13, [](int i) { const double a = -(i / 12.0) * TAU - 1.2; return V2{1.13 + 0.27 * cos(a), 0.026 + 0.028 * sin(a)}; });
      lathe(c.m("main"), ring, m, hd, {.cols = 44, .warp = [](Vec3& p, double a) {
        const double k = 1 + 0.035 * sin(a * 9) + 0.02 * sin(a * 4 + 1);
        p.x *= k;
        p.z *= k;
        p.y += 0.004 * sin(a * 2 + 0.6);
      }});
      for (int i = 0; i < 13; i++) {
        const double a0 = (i / 13.0) * TAU;
        List<Vec3> pts;
        for (const double b : spread(-0.9, 2.4, 7)) {
          const double a = a0 + static_cast<double>(pts.size()) * 0.035;
          pts.push_back(P(cos(a) * (1.13 + 0.292 * cos(b)), 0.026 + 0.0305 * sin(b) + 0.004 * sin(a0 * 2 + 0.6), sin(a) * (1.13 + 0.292 * cos(b))));
        }
        sweep(c.m("ink"), pts, [&](double f) { return 0.0012 * hs * sin(PI * min(0.97, f + 0.05)) + 0.0003; }, hd, {.cols = 3});
      }
      // the cap inside it, and the crest: gathered up out of the middle, over the roll and down past one ear
      lathe(c.m("trim"), {{1.0, 0.02}, {0.93, 0.05}, {0.7, 0.07}, {0.35, 0.078}, {0, 0.08}}, m, hd, {.cols = 30, .warp = [](Vec3& p, double a) { p.y += 0.006 * sin(a * 7) * (1 - abs(hypot(p.x, p.z) - 0.5)); }});
      const double s = -1;
      const List<Vec3> path{P(0.45, 0.06, -0.1), P(-0.1 * s + 0.1, 0.1, -0.12), P(0.85 * s, 0.098, -0.1), P(1.42 * s, 0.05, -0.05), P(1.6 * s, -0.02, 0), P(1.62 * s, c.torn() ? -0.045 : -0.085, 0.02)};
      sweep(c.m("trim"), path, [=](double f) { return Girth(lerp(0.045, 0.074, f) * hs, lerp(0.016, 0.007, f) * hs); }, hd, {.cols = 12, .caps = true, .up = Z});
      for (int i = 0; i < 5; i++) {
        if (c.ragged() && (i == 1 || (c.torn() && i > 2))) continue;
        const Vec3 e = path[5].clone().add(Vec3(0, 0.008 * hs, (i - 2) * 0.0285 * hs));
        sweep(c.m("trim"), {e, e.clone().add(Vec3(s * 0.002, -0.024, 0).multiplyScalar(hs)), e.clone().add(Vec3(s * 0.001, -0.044, 0).multiplyScalar(hs))}, [=](double f) { return Girth(0.0155 * hs * sqrt(1 - 0.92 * f * f), 0.0042 * hs); }, hd, {.cols = 6, .caps = true, .up = Z});
      }
      for (const double z : {-0.03, 0.004, 0.036}) {
        List<Vec3> fold;
        for (int i = 2; i < 5; i++) fold.push_back(path[i].clone().add(Vec3(s * 0.0072 * hs, 0.009 * hs, z * hs)));
        sweep(c.m("ink"), fold, [=](double f) { return 0.0015 * hs * sin(PI * min(0.96, f + 0.08)) + 0.0002; }, hd, {.cols = 3});
      }
      // the tail, round the roll from behind and down over the other shoulder in front
      const double g = topGap(c) + 0.016, low = c.torn() ? t.m("chest", -0.1) : t.m("waist", 0.05);
      const ShoulderClear clear = shoulderClear(c, g);
      List<Vec3> tail{P(0.9, 0.02, -0.85), P(1.36, 0.0, -0.3), P(1.42, -0.055, 0.0), P(1.25, -0.13, 0.1)};
      for (const V2& at : {V2{t.m("shoulder", 0.012), 0.62}, V2{t.m("chest", 0.04), FRONT - 0.62}, V2{t.m("chest", -0.05), FRONT - 0.5}, V2{low, FRONT - 0.42}}) tail.push_back(clear(on(t, at[0], at[1], g).p));
      sweep(c.m("main"), tail, [=](double f) { return Girth(lerp(0.021, 0.027, f) * hs, 0.0048 * hs); }, [&](const Vec3& p) { return hangSkin(c, p.y); }, {.cols = 8, .caps = true, .up = Vec3(0.75, 0, -0.66).normalize()});
    },
  });

  registerPart({
    .id = "hennin",
    .slot = "hat",
    .filed = filed("medieval europe | fantasy"),
    .label = "Cone headdress",
    .about = "A tall cone of brocade set on the back of the head and leaning away from it, a black velvet band round the face and a veil of the finest lawn from its point down to the waist: the higher the lady the longer the cone, and no hair may be seen under it.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Brocade", .color = "#b98a3a"}}, {"band", {.label = "Velvet band", .color = "#241d26", .kind = "felt"}}, {"veil", {.label = "Veil", .color = "#f4efe6"}}, {"ink", inkAs("Pattern")}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), GAP = gapOf(c, line), H = c.torn() ? 0.26 : 0.36;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line, GAP, {.tilt = -24});
      // (leaning back the more the higher)
      const auto lean = [torn = c.torn()](Vec3& p) {
        const double k = p.y / 0.36;
        p.z -= 1.05 * k + 0.35 * k * k;
        if (torn) p.x += 0.5 * k * k;
      };
      const auto r = [](double y) { return 1.035 * pow(1 - y / 0.366, 0.92); };
      const auto P = [&](double a, double y, double up) {
        Vec3 p(cos(a) * (r(y) + up), y, sin(a) * (r(y) + up));
        lean(p);
        return p.applyMatrix4(m);
      };
      List<V2> cone = each(13, [&](int i) { const double y = 0.004 + (i / 12.0) * (H - 0.004); return V2{r(y), y}; });
      cone.push_back({0, H + 0.003});
      lathe(c.m("main"), cone, m, hd, {.cols = 32, .warp = lean});
      // a lozenge pattern woven in
      for (int i = 0; i < 9; i++)
        for (const double w : {1, -1}) {
          List<Vec3> pts;
          for (const double f : spread(0, 1, 9)) pts.push_back(P((i / 9.0) * TAU + w * f * 1.9, lerp(0.05, H * 0.96, f), 0.006));
          sweep(c.m("ink"), pts, [=](double f) { return (0.0014 - 0.0007 * f) * hs; }, hd, {.cols = 3});
        }
      // the band: round the face and down in two lappets beside it
      lathe(c.m("band"), {{1.045, -0.006}, {1.09, 0.002}, {1.085, 0.03}, {1.0, 0.04}}, m, hd, {.cols = 36, .warp = [=](Vec3& p) { if (p.y > 0.02) lean(p); }});
      for (const double s : {1, -1}) {
        const auto side = [&](double t, double a, double out) { return onHead(c, t, FRONT - s * a * DEG, out).p; };
        sweep(c.m("band"), {side(line - 0.02, 62, 0.02), side(0.5, 66, 0.014), side(0.32, 70, 0.013), side(0.17, 72, 0.018)}, Girth(0.014 * hs, 0.0036 * hs), hd, {.cols = 6, .caps = true, .up = Vec3(s * 0.4, 0, 0.9).normalize()});
      }
      // the little loop on the forehead, to pull it straight by
      sweep(c.m("band"), {P(FRONT - 0.06, 0.004, 0.05), P(FRONT - 0.045, -0.014, 0.05), P(FRONT + 0.045, -0.014, 0.05), P(FRONT + 0.06, 0.004, 0.05)}, 0.0024 * hs, hd, {.cols = 5, .caps = true});
      if (c.torn()) return;
      // the veil, hung over the point
      const Tube& t = c.t.torso;
      const Vec3 tip = P(BACK, H * 0.97, 0.0), back = on(t, t.m("waist", c.ragged() ? 0.12 : 0.02), BACK, topGap(c) + 0.05).p, mid = on(t, t.m("chest", 0.02), BACK, topGap(c) + 0.07).p;
      const auto by = [&](const Vec3& p) { return hangSkin(c, p.y); };
      const auto wide = [](double f) { return lerp(0.006, 0.15, pow(smoothstep(0.02, 1.25, f), 0.62)); };
      const List<Vec3> fall{P(FRONT, H * 0.9, 0.02), tip, tip.clone().add(Vec3(0, -0.012, -0.03)), tip.clone().lerp(mid, 0.22).add(Vec3(0, 0.0, -0.035)), tip.clone().lerp(mid, 0.55).add(Vec3(0, 0, -0.02)), mid.clone().add(Vec3(0, 0.02, -0.005)), back};
      sweep(c.m("veil"), fall, [=](double f) { return Girth(wide(f) * hs, 0.0028 * hs); }, by, {.cols = 16, .caps = true, .up = X});
      for (const double k : {-0.62, -0.2, 0.24, 0.66})
        sweep(c.m("ink"), each(6, [&](int i) { return fall[i + 1].clone().add(Vec3(k * wide((i + 1) / 6.0) * hs, 0, -0.0034 * hs)); }), [=](double f) { return (0.0004 + 0.0009 * f) * hs; }, by, {.cols = 3});
    },
  });

  registerPart({
    .id = "mitre",
    .slot = "hat",
    .filed = filed("medieval-modern europe"),
    .label = "Mitre",
    .about = "A cap of two stiff pointed shields, one before and one behind, joined by a soft fold, with a band of gold round the brow and up the middle and two tails down the back: a bishop on a feast day, and the other piece on the board.",
    .walks = {"learned", "gentry", "performer"},
    .channels = {{"main", {.label = "White silk", .color = "#f1ead8"}}, {"gold", {.label = "Gold bands", .color = "#d3a83f", .kind = "metal"}}, {"lining", {.label = "Lining", .color = "#8e2430"}}, {"gem", {.label = "Stones", .color = "#2f5f8a", .kind = "glass"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), GAP = gapOf(c, line), W = 1.42;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line, GAP, {.tilt = -5});
      const auto high = [=](double a, double mid) {
        const double d = min(1, abs(mod(a - mid + PI * 3, TAU) - PI) / W);
        return 0.225 - 0.15 * pow(d, 0.95) - 0.01 * d * d;
      };
      // k runs up the shield: it stands out a little to the sides and flattens towards the point
      const auto put = [=, torn = c.torn(), ragged = c.ragged()](Vec3& p, double a, double mid) {
        const double k = p.y, rr = hypot(p.x, p.z);
        p.x = cos(a) * rr * (1 + 0.13 * k);
        p.z = sin(a) * rr * (1 - 0.3 * k * k) + (torn ? -0.3 * k * k : 0);
        p.y = 0.003 + k * high(a, mid) * (ragged && mid == FRONT ? 1 - 0.09 * near(a, FRONT + 0.5, 0.4) : 1);
      };
      for (const double mid : {BACK, FRONT}) {
        const auto at = [&](double a, double k, double out) {
          Vec3 p(cos(a) * (1.03 + out), k, sin(a) * (1.03 + out));
          put(p, a, mid);
          return p.applyMatrix4(m);
        };
        const auto shield = [&](Vec3& p, double a) { put(p, a, mid); };
        const V2 round{mid - W, mid + W};
        lathe(c.m("main"), {{1.03, 0}, {1.03, 0.25}, {1.03, 0.5}, {1.03, 0.75}, {1.03, 1}}, m, hd, {.cols = 34, .arc = round, .warp = shield});
        lathe(c.m("lining"), {{0.985, 1}, {0.985, 0.75}, {0.985, 0.5}, {0.985, 0.25}, {0.985, 0}}, m, hd, {.cols = 34, .arc = round, .warp = shield});
        // the edge, bound in gold
        List<Vec3> edge;
        for (const double a : spread(mid - W, mid + W, 35)) edge.push_back(at(a, 1, -0.022));
        sweep(c.m("gold"), edge, 0.0042 * hs, hd, {.cols = 5, .caps = true});
        lathe(c.m("gold"), {{1.05, 0.1}, {1.05, 0.3}, {1.05, 0.5}, {1.05, 0.7}, {1.05, 0.93}}, m, hd, {.cols = 4, .arc = V2{mid - 0.15, mid + 0.15}, .warp = shield});
        if (c.torn() && mid == BACK) continue;
        for (const auto& [a, k] : {V2{0, 0.45}, V2{0, 0.72}, V2{-0.55, 0.55}, V2{0.55, 0.55}}) {
          if (c.ragged() && a > 0) continue;
          Vec3 p = at(mid + a, k, 0.03);
          const Vec3 n = Vec3(cos(mid + a), 0.1, sin(mid + a)).normalize();
          lathe(c.m("gold"), {{0, 0}, {0.0125 * hs, 0}, {0.0125 * hs, 0.003 * hs}, {0, 0.0035 * hs}}, facing(p, n, 1).multiply(TURN()), hd, {.cols = 12});
          ball(c.m("gem"), facing(p.addScaledVector(n, 0.0035 * hs), n, {0.0078 * hs, 0.0078 * hs, 0.0042 * hs}), hd, {.rows = 4, .cols = 9});
        }
      }
      // the soft fold between them, and the band round the brow
      lathe(c.m("lining"), {{1.0, 0.05}, {0.8, 0.075}, {0.4, 0.085}, {0, 0.086}}, m, hd, {.cols = 26});
      lathe(c.m("gold"), {{1.035, 0.0}, {1.065, 0.003}, {1.068, 0.033}, {1.04, 0.036}}, m, hd, {.cols = 40});
      for (int i = 0; i < 12; i++) {
        if (c.ragged() && i % 5 == 2) continue;
        const double a = ((i + 0.5) / 12) * TAU;
        const Vec3 p = Vec3(cos(a) * 1.075, 0.018, sin(a) * 1.075).applyMatrix4(m), n(cos(a), 0, sin(a));
        ball(c.m(i % 2 ? "gem" : "lining"), facing(p, n, {0.0062 * hs, 0.0062 * hs, 0.0036 * hs}), hd, {.rows = 4, .cols = 8});
      }
      // the two tails
      const Tube& t = c.t.torso;
      const auto by = [&](const Vec3& p) { return hangSkin(c, p.y); };
      for (const double s : c.torn() ? List<double>{1} : List<double>{1, -1}) {
        const double a = BACK + s * 0.42, y1 = c.d.shoulderY - 0.03;
        const Vec3 p0 = Vec3(cos(a) * 1.05, 0.004, sin(a) * 1.05).applyMatrix4(m), b = on(t, t.tOf(y1), BACK + s * 0.3, topGap(c) + 0.03).p, mid = p0.clone().lerp(b, 0.55).add(Vec3(0, 0, -0.03));
        sweep(c.m("main"), {p0, p0.clone().add(Vec3(0, -0.03 * hs, -0.02 * hs)), mid, b}, [=](double f) { return Girth(lerp(0.017, 0.024, f) * hs, 0.0024 * hs); }, by, {.cols = 6, .caps = true, .up = X});
        sweep(c.m("gold"), {mid.clone().lerp(b, 0.72).add(Vec3(0, 0, -0.0015)), b.clone().add(Vec3(0, -0.004, 0))}, Girth(0.0255 * hs, 0.0042 * hs), by, {.cols = 6, .caps = true, .up = X});
      }
    },
  });
}

void bringCopeAndHood() {
  registerPart({
    .id = "cope",
    .slot = "cape",
    .filed = filed("medieval-modern europe"),
    .label = "Cope",
    .about = "A great half circle of silk to the ankles, broad bands of gold down both its front edges, a shield where a hood once was hanging on the back and a clasp as big as a hand across the chest: heavy, and carried slowly.",
    .walks = {"learned", "gentry", "performer"},
    .channels = {{"main", {.label = "Silk", .color = "#8e2430"}}, {"lining", {.label = "Lining", .color = "#d9b45a"}}, {"gold", {.label = "Gold bands", .color = "#d3a83f"}}, {"clasp", {.label = "Clasp", .color = "#e0b84a", .kind = "metal"}}, {"gem", {.label = "Stone", .color = "#2f5f8a", .kind = "glass"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double L = t.length;
      CloakSpec cut{.hemY = d.ankleY + (c.torn() ? 0.16 : 0.03), .hemW = 0.38, .folds = 4, .foldDepth = 0.03, .lean = 0.05, .ink = "ink"};
      if (c.ragged()) cut.hemFn = [](double a) { return 1 - 0.03 * noise1(a * 11 + 3); };
      const Cloak k = cloak(c, "main", "lining", cut);
      const auto by = [skinOf = capeSkin(c)](const Vec3& p) { return skinOf(p.y); };
      // the bands: down each edge of the sheet, over the shoulder and down the front of the yoke
      const double W = 0.17;
      struct Strip { const char* ch; double a0, a1, out; };
      for (const double s : {1, -1}) {
        for (const Strip& b : {Strip{"gold", 0, W, 0.0026}, Strip{"main", W * 0.28, W * 0.72, 0.0042}})
          sheet(c.m(b.ch), c.n(30), 4, [&](double u, double v, Vec3& q) { q = k.point(s * (1 - lerp(b.a0, b.a1, u)), lerp(0.004, 0.99, v), -b.out); }, by, BEHIND);
        c.loft("gold", t, {.from = [=](double th) { return k.edge(th); }, .to = t.m("neckBase", 0.0), .cols = 8, .steps = 6, .theta = s > 0 ? V2{FRONT + 0.05, FRONT + 0.62} : V2{FRONT - 0.62, FRONT - 0.05}, .warp = [=](Vec3& p, double, double th, double tt) { p = k.yoke(tt, th, 0.0026); }, .tear = false});
        for (int i = 0; i < 9; i++) {
          if (c.ragged() && c.rand(i + (s > 0 ? 0 : 20)) < 0.25) continue;
          const Vec3 q = k.point(s * (1 - W / 2), 0.06 + i * 0.105, -0.0052);
          ball(c.m("gold"), facing(q, Vec3(s * 0.4, 0, -1).normalize(), {0.0085, 0.014, 0.0025}), by(q), {.rows = 4, .cols = 8});
        }
      }
      // the shield on the back, fringed
      const double S = 0.8;
      const auto P = [&](double u, double v, double out) {
        const double y = lerp(-0.02, 0.36, v * (1 - 0.62 * pow(abs(u), 2.6)));
        return k.point(u * S * (1 - 0.12 * v), max(0.004, y), -out);
      };
      sheet(c.m("gold"), 12, 16, [&](double u, double v, Vec3& q) { q = P(u * 2 - 1, v, 0.0085); }, by, BEHIND);
      sheet(c.m("main"), 11, 14, [&](double u, double v, Vec3& q) { q = P((u * 2 - 1) * 0.86, lerp(0.02, 0.86, v), 0.0108); }, by, BEHIND);
      if (!c.torn()) {
        const auto star = [&](double r, double a) { return P(sin(a) * r * 0.62, 0.42 - cos(a) * r * 0.78, 0.0128); };
        for (int i = 0; i < 4; i++) {
          const Vec3 a = star(0.44, (i / 4.0) * PI), b = star(-0.44, (i / 4.0) * PI);
          sweep(c.m("gold"), {a, b}, [](double f) { return Girth(0.002 + 0.0065 * sin(PI * f), 0.0022); }, by, {.cols = 6, .caps = true, .up = Vec3().crossVectors(a.clone().sub(b).normalize(), Z).normalize()});
        }
      }
      for (int i = 0; i < 23; i++) {
        if (c.ragged() && c.rand(i + 40) < 0.2) continue;
        const Vec3 q = P(lerp(-0.99, 0.99, i / 22.0), 1, 0.0085);
        sweep(c.m("gold"), {q, q.clone().add(Vec3(0, -0.024, -0.002))}, 0.0032, by(q), {.cols = 5, .caps = true});
      }
      // the clasp across the chest
      const double e = k.edge(FRONT) + 0.022 / L;
      const Vec3 at = k.yoke(e, FRONT, 0.005);
      const Skin& ch = c.rigid(Chest);
      Vec3 p, n;
      t.surf(e, FRONT, p, n);
      c.loft("clasp", t, {.from = e - 0.016 / L, .to = e + 0.016 / L, .cols = 10, .steps = 4, .theta = V2{FRONT - 0.34, FRONT + 0.34}, .lipStart = 0.003, .lipEnd = 0.003, .warp = [=](Vec3& q, double, double th, double tt) { q = k.yoke(tt, th, 0.0065); }, .tear = false});
      lathe(c.m("clasp"), {{0, 0}, {0.034, 0}, {0.034, 0.005}, {0.029, 0.0075}, {0.026, 0.004}, {0.018, 0.0085}, {0, 0.009}}, facing(at, n, 1).multiply(TURN()), ch, {.cols = 24, .warp = [](Vec3& q, double a) {
        const double f = 1 + 0.12 * cos(a * 4);
        q.x *= f;
        q.z *= f;
      }});
      ball(c.m("gem"), facing(at.clone().addScaledVector(n, 0.009), n, {0.0125, 0.0125, 0.007}), ch, {.rows = 5, .cols = 12});
    },
  });

  registerPart({
    .id = "executionerhood",
    .slot = "hat",
    .filed = filed("medieval-sail europe | fantasy horror"),
    .label = "Hood with eye holes",
    .about = "A bag of black cloth over the whole head and down onto the shoulders, two holes cut in it and a seam up the middle that ends in a slack point: worn so that nobody need know their neighbour is the headsman, though everybody does.",
    .walks = {"guard", "rogue", "performer"},
    .tags = {"closed"},
    .channels = {{"main", {.label = "Cloth", .color = "#1f1c20"}}, {"ink", inkAs("Seams")}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs, g = gapOf(c, lineOf(c) - 0.03) + 0.007 * hs, eyes = c.t.head.m("eyes"), tm = c.t.head.m("mouth");
      const Skin& hd = c.rigid(Head);
      const Tube& t = c.t.torso;
      const Ease slack = [=, nose = noseClear(c)](double th, double tt) { return g + 0.0035 * hs * noise1(th * 5 + tt * 7) + 0.85 * nose(th, tt) + 0.006 * hs * near(th, FRONT, 1.0) * near(tt, tm, 0.16) + 0.01 * hs * near(th, BACK, 1.4) * (1 - tt); };
      const auto more = [&](double extra) { return [=](double th, double tt) { return slack(th, tt) + extra; }; };
      const Off bag = [=](double, double th, double tt) { return slack(th, tt); };
      const HoleEdges cut = holes(eyes, {{.at = FRONT + 0.36, .w = 0.27, .up = 0.05, .down = 0.042}, {.at = FRONT - 0.36, .w = 0.27, .up = 0.05, .down = 0.042}});
      c.loft("main", "head", {.from = 0, .to = cut.bottom, .cols = 60, .steps = 14, .offset = bag});
      c.loft("main", "head", {.from = cut.top, .to = 1, .cols = 60, .steps = 16, .offset = bag});
      for (const double s : {1, -1})
        piping(c, "ink", "head", [&](double f) { const double a = f * TAU, w = 0.265; return V2{eyes + (sin(a) > 0 ? 0.049 : 0.041) * sin(a), FRONT + s * 0.36 + w * cos(a)}; }, more(0.0004), 0.0021 * hs, 24, 4);
      // the seam, and the slack point it ends in
      piping(c, "ink", "head", [&](double f) { return V2{lerp(eyes + 0.02, 0.97, f), FRONT}; }, more(0.0006), 0.0014 * hs, 20, 3);
      piping(c, "ink", "head", [&](double f) { return V2{lerp(0.03, eyes - 0.02, f), FRONT}; }, more(0.0006), 0.0014 * hs, 14, 3);
      const Vec3 top = onHead(c, 0.985, BACK, (g - 0.006 * hs) / hs).p;
      List<Vec3> point;
      for (const Vec3& v : {Vec3(0, -0.02, 0.012), Vec3(0.004, 0.034, -0.012), Vec3(0.016, 0.05, -0.058), Vec3(0.03, 0.018, -0.098), Vec3(0.036, -0.026, -0.112)}) point.push_back(top.clone().add(v.clone().multiplyScalar(hs)));
      sweep(c.m("main"), point, [=](double f) { return (0.066 * pow(1 - f, 0.95) + 0.006) * hs; }, hd, {.cols = 14, .caps = true});
      // down over the shoulders
      const Yoke y = yokeOn(c, 0.008);
      const double n = 11;
      const Line low = [=, &t, ragged = c.ragged(), torn = c.torn()](double th) { return t.m("neckBase", -0.082 - 0.03 * near(th, FRONT, 0.9) - 0.022 * near(th, BACK, 0.9) - (ragged ? 0.016 * noise1(th * 8) : 0.004 * cos(th * n)) + (torn ? 0.045 * near(th, FRONT + 1.0, 0.5) : 0)); };
      c.loft("main", t, {
        .from = low,
        .to = 1,
        .rows = 12,
        .cols = 44,
        .offset = [=, &c, &t](double f, double th, double tt) { return lerp(y.gap, 0.012, smoothstep(0.5, 0.85, f)) + napeAt(c, th, t.sOf(tt)); },
        .lipStart = 0.004,
        .warp = [=](Vec3& p, double f, double th, double tt) { if (f < 0.55) p = y.at(tt, th, 0.0035 * max(0, sin(th * n)) * (1 - f)); },
      });
      curtain(c, "main", {.a0 = 20, .top = 0.1, .bottom = [rest = c.d.shoulderY + 0.04](double) { return rest; }, .gap = [=](double a) { return (g + 0.012 * hs * smoothstep(90, 165, a)) / hs; }, .thick = 0.004, .hang = 0.2, .rows = 6, .cols = 36});
    },
  });
}

const BootSpec& POULAINE() {
  static const BootSpec s{.off = 0.0052, .top = 0.03, .topFn = [](double th) { return 0.012 * near(th, BACK, 1.2) - 0.012 * near(th, FRONT, 1.1); }, .shaftOff = [](double k) { return LAYER.boot + 0.0028 + 0.002 * (1 - k); }, .throat = 0.02, .sole = 0.0042, .margin = 0.0012, .crisp = 0.36, .toe = Toe::Long};
  return s;
}

void bringLongToes() {
  registerPart({
    .id = "poulaines",
    .slot = "boots",
    .filed = filed("medieval europe"),
    .label = "Long-toed shoes",
    .about = "Thin close shoes of dyed leather whose toes run on for half a foot after the foot has stopped, stuffed with moss to keep them up and pinked with little cuts: a law says how long for whom, and nobody has ever obeyed it.",
    .walks = {"gentry", "performer", "townsfolk"},
    .channels = {{"main", {.label = "Leather", .color = "#6a2430", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#3a2a20", .kind = "leather"}}, {"trim", {.label = "Strap & edge", .color = "#d2a94a", .kind = "leather"}}, {"metal", {.label = "Buckle", .color = "#c9b37a", .kind = "metal"}}, {"ink", inkAs("Cut work")}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, POULAINE());
        upper(sh, "main", 34);
        sole(sh, "sole");
        welt(sh, "sole", 0.0014);
        shaft(sh, "main");
        collar(sh, "trim", 0.0021, 0.0004, 24);
        // one strap over the instep, its buckle to the outside
        const double end = 90 - sgn * 52;
        if (!(c.torn() && sgn > 0)) {
          for (const double w : {-0.0032, 0.0032}) seam(sh, "trim", [&](double f) { return V2{sh.fz(0.044 + w), lerp(90 + sgn * 70, end, f) * DEG}; }, 0.001, 0.0032, 12);
          Vec3 n;
          const Vec3 at = onUpper(sh, sh.fz(0.044), end * DEG, 0.004, &n);
          ball(c.m("metal"), facing(at, n, {0.0062, 0.0075, 0.0028}), c.rigid(sh.footBone), {.rows = 4, .cols = 9});
        }
        // the cuts: a row of leaves up either side of a line down the top
        seam(sh, "ink", [&](double f) { return V2{lerp(sh.fz(0.075), 0.985, f), 90 * DEG}; }, 0.0004, 0.0011, 14);
        for (int i = 0; i < 4; i++)
          for (const double s : {1, -1}) {
            if (c.ragged() && c.rand(i * 2 + (s > 0 ? 1 : 0)) < 0.3) continue;
            const double z = 0.08 + i * 0.014;
            seam(sh, "ink", [&](double f) { return V2{sh.fz(z + 0.011 * f), (90 + s * lerp(9, 27, f)) * DEG}; }, 0.0002, 0.0019, 5);
          }
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, POULAINE()); },
  });
}

/** Where a leg of the hose stops: inside a shoe if there is one, otherwise just above the bare ankle. */
double footOfHose(Ctx& c) {
  const PartDef* boots = c.wears("boots");
  return boots && boots->id != "sandals" ? c.t.legL.m("ankle", 0.01) : c.t.legL.m("ankle", -0.034);
}

/** The mercenary's clothes, slashed all over. */
void bringSlashed() {
  registerPart({
    .id = "slashdoublet",
    .slot = "top",
    .filed = filed("renaissance europe"),
    .label = "Slashed doublet",
    .about = "A doublet cut to ribbons on purpose, so that the lining may be pulled out through every slit: great puffed sleeves in two colours, a square neck over a gathered shirt, a short skirt of tongues. The man who gets the pay of two may dress like four.",
    .walks = {"guard", "rogue", "performer"},
    .tags = {"outer", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "First colour", .color = "#b8342a", .kind = "felt"}}, {"second", {.label = "Second colour", .color = "#d8a838", .kind = "felt"}}, {"slash", {.label = "Lining", .color = "#f0e6cf"}}, {"shirt", {.label = "Shirt", .color = "#f4eee0"}}, {"trim", {.label = "Bands", .color = "#26222a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.001, hem = t.m("belt", 0.004);
      const Fit fit = [=] { return O; };
      // a square neck in front, a little lower than the shirt under it
      const Line neck = [&t](double th) { return t.m("neckBase", -0.016 - 0.058 * smoothstep(0.3, 0.55, near(th, FRONT, 1.0)) - 0.02 * smoothstep(0.3, 0.6, near(th, BACK, 1.0))); };
      c.loft("shirt", t, {.from = [=](double th) { return neck(th) - 0.03 / L; }, .to = t.m("neckBase", 0.012), .rows = 9, .cols = 72, .offset = [=](double k, double th) { return lerp(O - 0.0035, 0.0075, k) + 0.0016 * sin(th * 34); }, .lipEnd = 0.003, .tear = false});
      piping(c, "trim", t, [&](double f) { return V2{t.m("neckBase", 0.011), f * TAU}; }, 0.0095, 0.0028, 40, 5);
      bodice(c, "main", hem, neck, O, {}, 30);
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU), f * TAU}; }, O + 0.0008, 0.0042, 56, 5);
      bodyLines(c, "ink", fit, hem + 0.016 / L, {.front = 0.4});
      // the slits: three rows down the breast and the back, the lining puffed out of each
      const double half = 0.024 / L, w = 0.045;
      for (const double mid : {FRONT, BACK})
        for (const double s : {1, -1})
          for (int r = 0; r < 3; r++)
            for (int i = 0; i < 3; i++) {
              const double a = mid + s * (0.2 + 0.26 * i), y = t.m("chest", 0.0 - 0.067 * r + (mid == FRONT ? -0.02 : 0.01));
              if (c.ragged() && c.rand(r * 7 + i + (s > 0 ? 40 : 0) + (mid == FRONT ? 90 : 0)) < 0.18) {
                strokes(c, "ink", t, O + 0.0006, {{y - 0.022 / L, y + 0.022 / L, a, a}}, {.width = 0.0022});
                continue;
              }
              c.loft("slash", t, {.from = y - half, .to = y + half, .cols = 5, .steps = 6, .theta = V2{a - w, a + w}, .offset = [=](double k, double th) { return O - 0.0025 + 0.0066 * pow(max(0, sin(PI * k) * arch(th, a, w)), 0.5); }, .tear = false});
            }
      // the skirt of tongues, one of one colour, one of the other
      const int N = 12;
      const double wide = (TAU / N) * 0.54;
      for (int i = 0; i < N; i++) {
        if (c.ragged() && (i == 4 || (c.torn() && i % 4 == 1))) continue;
        const double a = ((i + 0.5) / N) * TAU;
        skirt(c, i % 2 ? "main" : "second", {.top = t.sOf(hem) + 0.006, .hem = c.d.hipY - 0.02, .offset = O - 0.002 + 0.0012 * (i % 2), .flare = 0.1, .theta = V2{a - wide, a + wide}, .hemFn = [=](double th) { return -0.018 * pow(abs((th - a) / wide), 2); }, .rows = 5, .cols = 6, .stiff = 0.3, .blend = V2{0.09, -0.02}, .clear = 0.042});
      }
      band(c, "trim", t, hem - 0.004 / L, hem + 0.014 / L, O + 0.0006, 0.0034);
      // the sleeves: a great puff to the elbow, a lesser one below it, close at the wrist; one arm in each colour
      const double wrist = arm.m("wrist", -0.008);
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.0035, .slack = 0.004, .folds = 0.003});
      fittedSleeves(c, "main", wrist, sl, {.neck = neck});
      struct Balloon { double from, to, big; int n; };
      const Balloon balloons[] = {{arm.m("shoulder", 0.012), arm.m("elbow", -0.04), 0.036, 9}, {arm.m("elbow", -0.03), arm.m("elbow", 0.1), 0.019, 7}};
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const char *ch = sgn > 0 ? "main" : "second", *other = sgn > 0 ? "second" : "main";
        for (int b = 0; b < 2; b++) {
          const double a0 = balloons[b].from, a1 = balloons[b].to, big = balloons[b].big;
          const int n = balloons[b].n;
          const double w = (TAU / n) * 0.36;
          const auto swell = [=, slack = c.torn() && sgn < 0 ? 0.6 : 1.0](double k) { return 0.003 + big * pow(max(0, sin(PI * clamp(k, 0, 1))), 0.62) * slack; };
          c.loft("slash", tube, {.from = a0, .to = a1, .cols = n * 4, .steps = 10, .offset = [=](double k, double th, double tt) { return sl(th, tt) + swell(k) + 0.0022 * sin(k * 40 + th * 3) * sin(PI * k); }, .tear = false});
          for (int i = 0; i < n; i++) {
            if (c.ragged() && c.rand(i + b * 11 + (sgn > 0 ? 50 : 0)) < 0.16) continue;
            const double a = ((i + 0.5) / n) * TAU;
            c.loft(i % 2 && b == 0 ? other : ch, tube, {.from = a0 - 0.003 / AL, .to = a1 + 0.003 / AL, .cols = 4, .steps = 10, .theta = V2{a - w, a + w}, .offset = [=](double k, double th, double tt) { return sl(th, tt) + swell(k) - 0.002 + (0.0072 + 0.05 * big) * pow(max(0, arch(th, a, w)), 0.45) * (0.35 + 0.65 * sin(PI * k)); }, .tear = false});
          }
          band(c, "trim", tube, a1 - 0.006 / AL, a1 + 0.011 / AL, sl(0, a1) + 0.0025, 0.004);
        }
        if (c.ragged() && sgn < 0) return;
        band(c, "trim", tube, wrist - 0.02 / AL, wrist + 0.003 / AL, sl(0, wrist) - 0.001, 0.0042);
        c.loft("shirt", tube, {.from = wrist - 0.004 / AL, .to = wrist + 0.022 / AL, .cols = 36, .steps = 3, .offset = [](double k, double th) { return 0.006 + 0.011 * k + 0.0035 * k * cos(th * 9); }, .lipEnd = 0.003});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", 0.004), c.t.torso.m("collar", -0.06)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "slashhose",
    .slot = "bottom",
    .filed = filed("renaissance europe"),
    .label = "Slashed hose",
    .about = "Hose of two kinds on one man: one leg paned in broad strips to the knee with the lining bagging out between them, the other cut across in rows of slits, both gartered with a bow and running on in stripes to the foot. It was asked once whether this was allowed. It was, for them.",
    .walks = {"guard", "rogue", "performer"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "First colour", .color = "#d8a838", .kind = "felt"}}, {"second", {.label = "Second colour", .color = "#b8342a", .kind = "felt"}}, {"slash", {.label = "Lining", .color = "#f0e6cf"}}, {"band", {.label = "Garters & band", .color = "#26222a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, top = seat(c, "main", B), knee = leg.m("knee", -0.045), a0 = leg.m("hip", 0.05), H = LAYER.under + 0.0024, low = footOfHose(c);
      const auto down = [=](double y) { return clamp(y / knee, 0, 1); };
      const auto swell = [=](double y) { return 0.021 * pow(max(0, sin(PI * pow(down(y), 0.85))), 0.6); };
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        if (sgn > 0) {
          // paned: strips of cloth from the hip to the garter, the lining bagging between them
          c.loft("slash", tube, {.from = 0, .to = knee, .cols = 44, .steps = 16, .offset = [=](double, double th, double y) { return B + swell(y) + 0.003 * sin(th * 5 + y * 60) * sin(PI * down(y)); }, .tear = false});
          const int n = 9;
          for (int i = 0; i < n; i++) {
            if (c.ragged() && c.rand(i + 3) < (c.torn() ? 0.35 : 0.15)) continue;
            const double a = ((i + 0.5) / n) * TAU, w = (TAU / n) * 0.36;
            c.loft(i % 2 ? "main" : "second", tube, {.from = a0 * 0.4, .to = knee + 0.002 / L, .cols = 4, .steps = 16, .theta = V2{a - w, a + w}, .offset = [=](double, double th, double y) { return B + swell(y) - 0.002 + 0.0078 * pow(max(0, arch(th, a, w)), 0.45); }, .tear = false});
          }
        } else {
          // slit: rows of cuts all the way round, a tuft of lining in each
          c.loft("second", tube, {.from = 0, .to = knee, .cols = 40, .steps = 18, .offset = [=](double, double, double y) { return B + swell(y) * 0.7; }});
          for (int r = 0; r < 5; r++)
            for (int i = 0; i < 7; i++) {
              if (c.ragged() && c.rand(r * 7 + i) < 0.16) continue;
              const double y = lerp(a0, knee - 0.045 / L, r / 4.0), a = ((i + (r % 2) * 0.5) / 7) * TAU, w = 0.2;
              c.loft("slash", tube, {.from = y - 0.01 / L, .to = y + 0.01 / L, .cols = 7, .steps = 4, .theta = V2{a - w, a + w}, .offset = [=](double f, double th, double yy) { return B + swell(yy) * 0.7 - 0.0015 + 0.0062 * pow(max(0, sin(PI * f) * arch(th, a, w)), 0.5); }, .tear = false});
            }
        }
        // the garter and its bow, and the stripes that run down to the foot
        band(c, "band", tube, knee - 0.006 / L, knee + 0.018 / L, B + 0.001, 0.0036);
        if (!(c.torn() && sgn < 0)) {
          const Pt q = on(tube, knee + 0.006 / L, sgn > 0 ? 0.35 : PI - 0.35, B + 0.006);
          const Skin s = skinAt(tube, knee);
          const Vec3 across = Vec3().crossVectors(Y, q.n).normalize();
          const auto by = [&](double x, double y) { return q.p.clone().addScaledVector(across, x).add(Vec3(0, y, 0)); };
          ball(c.m("band"), facing(q.p, q.n, {0.0085, 0.0075, 0.006}), s, {.rows = 4, .cols = 8});
          for (const double e : {1, -1}) {
            sweep(c.m("band"), {q.p, by(e * 0.026, 0.012), by(e * 0.03, -0.006), q.p}, 0.0042, s, {.cols = 5});
            sweep(c.m("band"), {q.p, by(e * 0.012, -0.03), by(e * 0.02, -0.055)}, Girth(0.0075, 0.0018), s, {.cols = 5, .caps = true, .up = across});
          }
        }
        c.loft(sgn > 0 ? "main" : "second", tube, {.from = knee, .to = low, .rows = 24, .cols = 26, .offset = H, .lipEnd = 0.002});
        for (int i = 0; i < 6; i++) ridge(c, sgn > 0 ? "second" : "slash", tube, knee + 0.018 / L, low - 0.004 / L, ((i + 0.5) / 6) * TAU, 0.2, [=] { return H + 0.0006; }, 0.0009, 24);
        strokes(c, "ink", tube, H + 0.0012, {{leg.m("calf", -0.05), leg.m("calf", 0.05), BACK - 0.5, BACK - 0.32}, {leg.m("calf", -0.03), leg.m("calf", 0.06), BACK + 0.5, BACK + 0.36}}, {.width = 0.0015});
      });
      c.loft("second", t, {.from = 0.0, .to = top - 0.03, .rows = 24, .cols = 14, .theta = V2{FRONT, BACK}, .offset = [=] { return B + 0.0008; }, .tear = false});
      strokes(c, "ink", t, B + 0.0014, {{top - 0.04, top * 0.3, FRONT, FRONT}, {top - 0.04, top * 0.3, BACK, BACK}}, {.width = 0.0018, .taper = false});
      band(c, "band", t, top - 0.034, top + 0.002, B, 0.0036);
    },
    .covers = [](Ctx& c) {
      const double end = footOfHose(c) - 0.012 / c.t.legL.length;
      return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {"legL", 0, end}, {"legR", 0, end}};
    },
  });
}

/** The plain collar and the tall black hat. */
void bringPlainPeople() {
  registerPart({
    .id = "fallingband",
    .slot = "neck",
    .filed = filed("renaissance sail europe"),
    .label = "Falling collar",
    .about = "A broad flat collar of white linen that falls from the throat out over the shoulders in two square corners, plain on a preacher and edged with lace on anybody who listens to one only on Sundays, tied with two little tassels.",
    .walks = {"learned", "gentry", "townsfolk", "guard", "labourer", "performer"},
    .channels = {{"main", {.label = "Linen", .color = "#f6f1e4"}}, {"lace", {.label = "Lace", .color = "#e6dcc6"}}, {"tie", {.label = "Ties", .color = "#efe7d4"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, GAP = 0.05;
      const Yoke y = yokeOn(c, 0.0075);
      // square corners in front, straight across behind
      const Line low = [&t, torn = c.torn()](double th) { return t.m("neckBase", -0.064 - 0.034 * smoothstep(0.35, 0.8, near(th, FRONT, 1.15)) - 0.012 * near(th, BACK, 1.1) + 0.012 * near(th, 0, 0.6) + 0.012 * near(th, PI, 0.6) + (torn ? 0.034 * near(th, FRONT + 0.6, 0.35) : 0)); };
      const V2 arc{FRONT + GAP, FRONT + TAU - GAP};
      c.loft("main", t, {
        .from = low,
        .to = t.m("neckBase", 0.022),
        .rows = 11,
        .cols = 60,
        .theta = arc,
        .offset = [=, &c, &t](double f, double th, double tt) { return lerp(y.gap, 0.0105, smoothstep(0.62, 0.95, f)) + napeAt(c, th, t.sOf(tt)); },
        .lipStart = 0.0035,
        .lipEnd = 0.003,
        .warp = [=](Vec3& p, double f, double th, double tt) { if (f < 0.72) p = y.at(tt, th, 0.0025 * sin(PI * f)); },
        .tear = false,
      });
      if (!c.ragged()) {
        const int n = 22;
        c.loft("lace", t, {.from = [=](double th) { return low(th) - (0.006 + 0.0062 * abs(cos((th * n) / 2))) / L; }, .to = [=](double th) { return low(th) + 0.007 / L; }, .rows = 3, .cols = n * 5, .theta = arc, .warp = [=](Vec3& p, double, double th, double tt) { p = y.at(tt, th, 0.0012); }, .tear = false});
      }
      // how far the collar lies off the body, for what is drawn on it
      const auto off = [&](double th, double tt) {
        Vec3 p = y.at(tt, th, 0.0012), q, n;
        t.surf(tt, th, q, n);
        return p.sub(q).dot(n);
      };
      for (const double s : {1, -1}) piping(c, "ink", t, [&](double f) { return V2{lerp(low(FRONT + s * 0.09) + 0.006 / L, t.m("neckBase", -0.012), f), FRONT + s * (GAP + 0.024)}; }, off, 0.0009, 8, 3);
      // the ties
      const Vec3 at = y.at(t.m("neckBase", -0.004), FRONT, 0.006);
      const Skin& ch = c.rigid(Chest);
      if (c.torn()) return;
      ball(c.m("tie"), facing(at, Z, {0.0068, 0.006, 0.005}), ch, {.rows = 4, .cols = 8});
      for (const double s : {1, -1}) {
        const Vec3 e = y.at(t.m("neckBase", -0.066 - 0.008 * s), FRONT + s * 0.05, 0.005);
        sweep(c.m("tie"), {at, at.clone().lerp(e, 0.5).add(Vec3(s * 0.003, 0, 0.003)), e}, 0.0017, ch, {.cols = 5});
        ball(c.m("tie"), facing(e, Z, {0.0052, 0.0052, 0.0048}), ch, {.rows = 4, .cols = 7});
        sweep(c.m("tie"), {e, e.clone().add(Vec3(0, -0.022, 0))}, [](double f) { return 0.0032 + 0.003 * f; }, ch, {.cols = 7, .caps = true});
      }
    },
  });

  registerPart({
    .id = "capotain",
    .slot = "hat",
    .filed = filed("renaissance sail europe"),
    .label = "Tall-crowned hat",
    .about = "A black felt hat with a tall crown cut off flat and a stiff brim, a plain ribbon round it and a square buckle in front: put on by all the world for thirty years, and kept by those who thought feathers a sin.",
    .walks = {"townsfolk", "learned", "gentry", "labourer", "traveller", "guard"},
    .channels = {{"main", {.label = "Felt", .color = "#23211f", .kind = "felt"}}, {"band", {.label = "Band", .color = "#4a4038"}}, {"buckle", {.label = "Buckle", .color = "#c9b37a", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, GAP = gapOf(c, lineOf(c)), H = 0.168;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -4});
      const bool ragged = c.ragged(), torn = c.torn();
      const auto worn = [=](Vec3& p) {
        const double k = p.y / H;
        if (ragged) {
          p.x += 0.1 * k * k;
          p.y -= 0.018 * k * near(atan2(p.z, p.x), 2.2, 1.1);
        }
        if (torn) p.z -= 0.22 * k * k;
      };
      brim(c, m, {.r1 = 1.72, .y = [](double r) { return 0.004 + 0.004 * (r - 1); }, .n = 7, .warp = [=](Vec3& p, double a) {
        const double k = max(0, hypot(p.x, p.z) - 1) / 0.72;
        p.y += (0.012 * cos(2 * a) + (ragged ? 0.012 * sin(a * 5) : 0)) * -k * k;
      }, .sweat = "band"});
      lathe(c.m("main"), {{1.03, 0.004}, {0.985, 0.045}, {0.92, 0.09}, {0.845, 0.135}, {0.795, 0.16}, {0.75, H}, {0.4, H + 0.001}, {0, H - 0.002}}, m, hd, {.cols = 34, .warp = worn});
      lathe(c.m("band"), {{1.036, 0.004}, {1.046, 0.008}, {1.0, 0.044}, {0.98, 0.045}}, m, hd, {.cols = 34, .warp = worn});
      if (torn) return;
      const auto P = [&](double x, double y) { return Vec3(x, y, sqrt(pow(1.045, 2) - x * x) + 0.02 - 0.9 * (y - 0.008)).applyMatrix4(m); };
      const double w = 0.21, a = 0.004, b = 0.047;
      const List<Vec3> corners{P(-w, a), P(w, a), P(w, b), P(-w, b), P(-w, a)};
      List<Vec3> frame;
      for (int i = 0; i < 4; i++)
        for (const double f : {0.0, 0.5, 0.96}) frame.push_back(f == 0 ? corners[i] : corners[i].clone().lerp(corners[i + 1], f));
      frame.push_back(corners[4]);
      sweep(c.m("buckle"), frame, 0.0032 * hs, hd, {.cols = 5});
      sweep(c.m("buckle"), {P(-w, 0.0255), P(0.02, 0.0255), P(w * 0.8, 0.0255)}, 0.0022 * hs, hd, {.cols = 5, .caps = true});
    },
  });
}

void bringHoopsAndTabard() {
  registerPart({
    .id = "farthingale",
    .slot = "top",
    .filed = filed("renaissance europe"),
    .label = "Hoop-skirt gown",
    .about = "A stiff gown over a cone of cane hoops: a flat bodice that runs down to a point, sleeves with a roll at the shoulder, the skirt split in front over a panel of figured silk that nobody was meant to think was only a panel. One does not sit in it so much as settle.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Gown", .color = "#2e4a3c", .kind = "felt"}}, {"panel", {.label = "Panel & sleeves", .color = "#d9c48e"}}, {"trim", {.label = "Gold braid", .color = "#c99a3a", .kind = "metal"}}, {"shirt", {.label = "Partlet", .color = "#f4eee0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0014, waist = t.m("waist", -0.022);
      const Fit fit = [=] { return O; };
      underBriefs(c, "main");
      // a square neck, filled in with fine linen up to the throat
      const Line neck = [&t](double th) { return t.m("neckBase", -0.03 - 0.042 * smoothstep(0.3, 0.55, near(th, FRONT, 1.05)) - 0.02 * near(th, BACK, 1.0)); };
      c.loft("shirt", t, {.from = [=](double th) { return neck(th) - 0.02 / L; }, .to = t.m("neckBase", 0.03), .rows = 9, .cols = 60, .theta = V2{FRONT + 0.04, FRONT + TAU - 0.04}, .offset = [=](double k, double th) { return lerp(O - 0.002, 0.007, k) + 0.0012 * sin(th * 30); }, .lipEnd = 0.003, .tear = false});
      bodice(c, "main", waist, neck, O, {}, 28);
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU), f * TAU}; }, O + 0.001, 0.0036, 56, 5);
      // the stomacher: a stiff wedge of the panel's silk, its point lying over the skirt
      const auto half = [=, low = waist - 0.02 / L, high = t.m("chest", 0.03)](double tt) { return lerp(0.1, 0.5, smoothstep(low, high, tt)); };
      c.loft("panel", t, {.from = waist, .to = [=](double th) { return neck(th) - 0.002 / L; }, .rows = 18, .cols = 12, .theta = V2{-1, 1}, .offset = [=] { return O + 0.0034; }, .warp = [=, &t](Vec3& p, double, double u, double tt) { p = on(t, tt, FRONT + u * half(tt), O + 0.0034 + 0.0012 * (1 - u * u)).p; }, .tear = false});
      for (const double s : {1, -1}) piping(c, "trim", t, [&](double f) { const double tt = lerp(waist, neck(FRONT + s * 0.45) - 0.002 / L, f); return V2{tt, FRONT + s * half(tt)}; }, O + 0.0042, 0.0034, 16, 5);
      if (!c.torn())
        for (int i = 0; i < 4; i++) {
          if (c.ragged() && i == 1) continue;
          const double tt = lerp(waist + 0.04 / L, t.m("chest", 0.0), i / 3.0);
          const Vec3 q = on(t, tt, FRONT, O + 0.0062).p;
          for (const double e : {1, -1}) sweep(c.m("trim"), {q, q.clone().add(Vec3(e * 0.014, 0.006, 0)), q.clone().add(Vec3(e * 0.016, -0.005, 0)), q}, 0.0024, skinAt(t, tt), {.cols = 5});
        }
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", [=] { return O + 0.0005; }, {{waist + 0.01 / L, t.m("chest", 0.01), 0.2, 0.42}}, {.taper = false}, BACK);
      // the cone: straight from the hips to the floor, on its hoops
      const HemFn frayed = c.ragged() ? HemFn([](double th) { return -0.03 * abs(sin(th * 4)); }) : HemFn();
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.18 : 0.02, .offset = O + 0.005, .flare = 0.9, .pleats = 0, .hemFn = frayed, .rows = 20, .cols = 60, .stiff = 0.42, .bloom = 0.03, .clear = 0.05};
      const V2 split{FRONT + 0.3, FRONT + TAU - 0.3};
      skirt(c, "panel", shape.with({.theta = V2{FRONT - 0.42, FRONT + 0.42}, .cols = 14}));
      skirt(c, "main", shape.with({.theta = split, .extra = 0.004, .lip = 0.004}));
      for (const V2& edge : {V2{FRONT + 0.29, FRONT + 0.36}, V2{FRONT + TAU - 0.36, FRONT + TAU - 0.29}}) skirt(c, "trim", shape.with({.theta = edge, .cols = 2, .extra = 0.0062, .lip = 0}));
      if (!c.ragged()) skirt(c, "trim", shape.with({.theta = split, .range = V2{0.955, 0.985}, .extra = 0.0062, .lip = 0}));
      skirtLines(c, "ink", shape.with({.extra = 0.004}), spread(FRONT + 0.75, FRONT + TAU - 0.75, 9), {0.03, 0.55}, 0.0055);
      // a figure in the panel: lozenges, the bigger the further down
      skirt(c, "trim", shape.with({
        .sewn = [&](const Sewn& at) {
          for (int i = 0; i < 7; i++) {
            if (c.ragged() && c.rand(i) < 0.3) continue;
            const Stitch m = at(FRONT, 0.09 + i * 0.13, 0.0028);
            const double r = 0.017 + 0.0024 * i;
            ball(c.m("trim"), facing(m.p, m.n, {r, r * 1.6, 0.003}), m.s, {.rows = 3, .cols = 4});
            if (i <= 1) continue;
            for (const double s : {1, -1}) {
              const Stitch q = at(FRONT + s * (0.15 + 0.012 * i), 0.025 + i * 0.13, 0.0028);
              ball(c.m("trim"), facing(q.p, q.n, {r * 0.55, r * 0.85, 0.003}), q.s, {.rows = 3, .cols = 4});
            }
          }
        },
        .unseen = true,
      }));
      // the roll at the waist that holds it all out
      c.loft("main", t, {.from = waist - 0.042 / L, .to = waist + 0.002 / L, .rows = 7, .cols = 40, .theta = V2{FRONT + 0.34, FRONT + TAU - 0.34}, .offset = [=](double k, double th) { return O + 0.008 + 0.017 * pow(max(0, sin(PI * k)), 0.7) * smoothstep(0.34, 0.9, abs(mod(th - FRONT + PI, TAU) - PI)); }, .tear = false});
      // the sleeves in the panel's silk, under a roll at the shoulder
      const double wrist = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.008, .folds = 0.003});
      fittedSleeves(c, "panel", wrist, sl, {.ink = "ink", .neck = neck, .halves = Halves{"main", "main"}});
      const V2 round{-62 * DEG, 242 * DEG};
      const auto roll = [=](double k, double th) { return 0.019 * pow(max(0, sin(PI * k)), 0.6) * smoothstep(round[0], 0, th) * smoothstep(round[1], 180 * DEG, th); };
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", -0.012), a1 = arm.m("shoulder", 0.052);
        c.loft("main", tube, {.from = a0, .to = a1, .cols = 30, .steps = 7, .theta = round, .offset = [=](double k, double th, double tt) { return sl(th, tt) + 0.0022 + roll(k, th); }, .tear = false});
        for (int i = 0; i < 6; i++) {
          if (c.ragged() && i % 3 == 1) continue;
          const double a = lerp(-0.35, PI + 0.35, i / 5.0);
          piping(c, "trim", tube, [&](double f) { return V2{lerp(a0 + 0.004 / AL, a1 - 0.004 / AL, f), a}; }, [&](double th, double tt) { return sl(th, tt) + 0.0032 + roll((tt - a0) / (a1 - a0), th); }, 0.0032, 9, 5);
        }
        if (c.ragged()) return;
        for (int r = 0; r < 4; r++) {
          const double tt = lerp(arm.m("bicep", 0.02), arm.m("wrist", -0.06), r / 3.0);
          piping(c, "trim", tube, [=](double f) { return V2{tt, f * TAU}; }, [=](double th, double y) { return sl(th, y) + 0.0008; }, 0.0021, 24, 4);
        }
        c.loft("shirt", tube, {.from = wrist - 0.004 / AL, .to = wrist + 0.024 / AL, .cols = 36, .steps = 3, .offset = [](double k, double th) { return 0.006 + 0.012 * k + 0.004 * k * cos(th * 9); }, .lipEnd = 0.003});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.022), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "ridertabard",
    .slot = "harness",
    .filed = filed("renaissance sail europe"),
    .label = "Rider's tabard",
    .about = "A short loose coat of four panels, before, behind and one over each arm, open at the sides so that sword and reins stay free, a great plain cross sewn on every one of them and silver braid round every edge: the company is known by it before anyone in it can be made out.",
    .walks = {"guard", "gentry"},
    .channels = {{"main", {.label = "Cloth", .color = "#28508a", .kind = "felt"}}, {"cross", {.label = "Cross", .color = "#f2ecdc", .kind = "felt"}}, {"trim", {.label = "Braid", .color = "#cfd2d6", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Yoke y = yokeOn(c, 0.0065);
      const double L = t.length, low = t.tOf(d.hipY + 0.05), top = t.m("neckBase", -0.012), HALF = 0.92;
      // front and back hang from the shoulders, clear of whatever is worn under them
      const Ease full = topEase(c);
      const auto ease = [=, chest = t.m("chest")](double tt, double th) { return 0.006 * smoothstep(chest, low, tt) + 1.1 * full(th, tt); };
      const auto wave = [=, high = t.m("waist", 0.1)](double th, double tt) { return 0.0045 * sin(th * 7) * smoothstep(high, low, tt); };
      const auto put = [=](double th, double tt, double e) { return y.at(tt, th, e + ease(tt, th) + wave(th, tt)); };
      const auto lie = [=](double e) { return [=](Vec3& p, double, double th, double tt) { p = put(th, tt, e); }; };
      const auto upTo = [=, chest = t.m("chest", 0.05)](double mid) { return [=](double th) { return lerp(chest, top, smoothstep(HALF + 0.02, HALF - 0.3, abs(th - mid))); }; };
      struct Bar { double a, b, u, v; };
      for (const double mid : {FRONT, BACK}) {
        c.loft("main", t, {.from = low, .to = upTo(mid), .rows = 26, .cols = 26, .theta = V2{mid - HALF, mid + HALF}, .lipStart = 0.004, .lipEnd = 0.003, .warp = lie(0)});
        for (const double s : {1, -1}) c.loft("trim", t, {.from = low, .to = upTo(mid), .rows = 26, .cols = 2, .theta = V2{mid + s * HALF - 0.04, mid + s * HALF}, .warp = lie(0.0018), .tear = false});
        if (!(c.torn() && mid == BACK))
          for (const Bar& bar : {Bar{t.m("waist", -0.02), t.m("chest", 0.045), -0.085, 0.085}, Bar{t.m("chest", -0.07), t.m("chest", -0.028), -0.34, 0.34}})
            c.loft("cross", t, {.from = bar.a, .to = bar.b, .rows = 14, .cols = 8, .theta = V2{mid + bar.u, mid + bar.v}, .warp = lie(0.0024 + (bar.u < -0.2 ? 0.0004 : 0)), .tear = false});
        // the ends of the arms split like a lily's leaves
        if (!c.ragged())
          for (const auto& [a, th] : {V2{t.m("chest", 0.045), mid}, V2{t.m("waist", -0.02), mid}, V2{t.m("chest", -0.049), mid - 0.34}, V2{t.m("chest", -0.049), mid + 0.34}}) {
            const Vec3 p = y.at(a, th, ease(a, th) + 0.0026);
            Vec3 over, n;
            t.surf(a, th, over, n);
            ball(c.m("cross"), facing(p, n, {0.0195, 0.0195, 0.0026}), skinAt(t, a), {.rows = 4, .cols = 12});
          }
        if (!c.skirts().empty() || c.has("top", "skirted")) continue;
        const HemFn frayed = c.ragged() ? HemFn([](double th) { return 0.02 * sin(th * 9); }) : HemFn();
        const SkirtOpts sk{.top = t.sOf(low) + 0.012, .hem = d.hipY - (c.torn() ? 0.05 : 0.13), .offset = y.gap + 0.006 + 1.1 * full(mid, low), .flare = 0.12, .pleats = 4, .pleatDepth = 0.008, .theta = V2{mid - HALF, mid + HALF}, .hemFn = frayed, .rows = 10, .cols = 24, .stiff = 0.2, .lip = 0.004, .clear = 0.04};
        skirt(c, "main", sk);
        if (!c.ragged()) skirt(c, "trim", sk.with({.range = V2{0.86, 0.95}, .extra = 0.002, .lip = 0}));
        for (const V2& edge : {V2{mid + HALF - 0.04, mid + HALF}, V2{mid - HALF, mid - HALF + 0.04}}) skirt(c, "trim", sk.with({.theta = edge, .cols = 2, .extra = 0.002, .lip = 0}));
      }
      piping(c, "trim", t, [=](double f) { return V2{top, f * TAU}; }, y.gap + 0.0012, 0.0042, 44, 5);
      // a panel over each arm, to the elbow
      const Tube& arm = c.t.armL;
      const double AL = arm.length, g = y.gap + 0.007 + (c.has("top", "ease") ? 0.012 : 0);
      const double start = arm.m("shoulder", -0.036), end = arm.m("elbow", 0.0), mid = 90 * DEG, W = 1.32;
      const auto o = [=](double k, double th) { return g + 0.018 * k + 0.003 * sin(th * 5) * k; };
      c.sides([&](Side side, double sgn, auto) {
        if (c.torn() && sgn < 0) return;
        const Tube& tube = c.tube("arm", side);
        c.loft("main", tube, {.from = start, .to = end, .rows = 14, .cols = 20, .theta = V2{mid - W, mid + W}, .offset = o, .lipEnd = 0.004});
        c.loft("trim", tube, {.from = end - 0.012 / AL, .to = end + 0.001 / AL, .rows = 2, .cols = 20, .theta = V2{mid - W, mid + W}, .offset = [=](double k, double th) { return o(lerp(0.94, 1, k), th) + 0.0018; }, .tear = false});
        for (const V2& edge : {V2{mid + W - 0.12, mid + W}, V2{mid - W, mid - W + 0.12}}) c.loft("trim", tube, {.from = arm.m("shoulder", 0.02), .to = end, .rows = 12, .cols = 2, .theta = edge, .offset = [=](double k, double th) { return o(lerp(0.24, 1, k), th) + 0.0018; }, .tear = false});
        for (const Bar& bar : {Bar{arm.m("bicep", -0.045), arm.m("bicep", 0.06), -0.15, 0.15}, Bar{arm.m("bicep", -0.008), arm.m("bicep", 0.022), -0.5, 0.5}})
          c.loft("cross", tube, {.from = bar.a, .to = bar.b, .rows = 8, .cols = 8, .theta = V2{mid + bar.u, mid + bar.v}, .offset = [=](double, double th, double tt) { return o((tt - start) / (end - start), th) + 0.0024; }, .tear = false});
      });
      const auto off = [&](double th, double tt) {
        Vec3 p = y.at(tt, th, ease(tt, th) + wave(th, tt) + 0.0006), q, n;
        t.surf(tt, th, q, n);
        return p.sub(q).dot(n);
      };
      strokes(c, "ink", t, off, {{t.m("waist", 0.0), low + 0.01 / L, FRONT - 0.5, FRONT - 0.56}, {t.m("waist", -0.01), low + 0.006 / L, FRONT + 0.52, FRONT + 0.6}, {t.m("waist", 0.02), low + 0.01 / L, BACK - 0.45, BACK - 0.5}, {t.m("waist", 0.0), low + 0.008 / L, BACK + 0.5, BACK + 0.56}}, {.width = 0.002});
    },
  });
}

void bring() {
  bringHeadgear();
  bringCopeAndHood();
  bringLongToes();
  bringSlashed();
  bringPlainPeople();
  bringHoopsAndTabard();
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& ESTATES_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has read the whole of the contract, and will read it again to you
    {"Cityfather", {
      .age = "adult", .build = "heavy", .features = "heavy",
      .body = {{"height", 1.74}, {"belly", 1}},
      .colors = {{"skin", "#dcab8b"}, {"hair", "#6a5140"}, {"eyes", "#5a6a5c"}, {"mouth", "#a5675a"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "bowl"}, {"hat", "chaperon"}, {"top", "houppelande"}, {"bottom", dyed("hose", {{"left", "#2b2a33"}, {"right", "#2b2a33"}})}, {"boots", "poulaines"}, {"neck", "chain"}},
    }},
    // cannot go through a door without thinking about it
    {"Conelady", {
      .age = "adult", .build = "slight", .frame = "feminine", .features = "fine",
      .body = {{"height", 1.66}},
      .colors = {{"skin", "#efc9b0"}, {"hair", "#b98a4a"}, {"eyes", "#5d7f92"}, {"mouth", "#b06a62"}},
      .face = {.mouth = "smile", .brows = "thin"},
      .parts = {{"hair", "chignon"}, {"hat", "hennin"}, {"top", "cotehardie"}, {"bottom", "briefs"}, {"boots", "poulaines"}, {"neck", "necklace"}},
    }},
    // walks slowly, since the whole town is watching the hem
    {"Prelate", {
      .age = "elder", .build = "average", .features = "long",
      .body = {{"height", 1.75}},
      .colors = {{"skin", "#e2b79a"}, {"hair", "#cfcac0"}, {"eyes", "#66757f"}, {"mouth", "#a0685c"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "tonsure"}, {"hat", "mitre"}, {"top", dyed("robe", {{"main", "#f0ead9"}})}, {"bottom", "briefs"}, {"cape", "cope"}, {"boots", "lowshoes"}, {"gloves", dyed("work", {{"main", "#8e2430"}})}},
    }},
    // buys his bread at the far end of the market, where they pretend not to know
    {"Headsman", {
      .age = "adult", .build = "heroic", .features = "broad",
      .body = {{"height", 1.84}, {"shoulders", 1.1}},
      .colors = {{"skin", "#c99878"}, {"hair", "#2f241d"}, {"eyes", "#4a4033"}, {"mouth", "#8d5a4c"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "buzz"}, {"hat", "executionerhood"}, {"top", dyed("vest", {{"main", "#3a2a22"}})}, {"bottom", dyed("trousers", {{"main", "#2a2622"}})}, {"boots", "tall"}, {"arms", "bracer"}, {"belt", "heavy"}},
    }},
    // is paid double, and spends it on the sleeves
    {"Doublepay", {
      .age = "adult", .build = "athletic", .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.06}},
      .colors = {{"skin", "#d7a582"}, {"hair", "#8a5a32"}, {"eyes", "#5f7a4e"}, {"mouth", "#a0604f"}},
      .face = {.mouth = "smile", .brows = "thick"},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", dyed("feathered", {{"main", "#26222a"}, {"feather", "#d8a838"}})}, {"top", "slashdoublet"}, {"bottom", "slashhose"}, {"boots", "lowshoes"}, {"belt", "swordbelt"}, {"hip", "scabbard"}},
    }},
    // fills a corridor from one wall to the other, and knows it
    {"Hoopmistress", {
      .age = "adult", .build = "average", .frame = "feminine", .features = "hawk",
      .body = {{"height", 1.67}},
      .colors = {{"skin", "#f0d0ba"}, {"hair", "#a4552e"}, {"eyes", "#6a7a5a"}, {"mouth", "#a85f55"}},
      .face = {.mouth = "neutral", .brows = "thin"},
      .parts = {{"hair", "crownbraid"}, {"top", "farthingale"}, {"bottom", "briefs"}, {"neck", "ruff"}, {"boots", "flats"}, {"ears", "drop"}},
    }},
    // has a sermon for this, too
    {"Plainpreacher", {
      .age = "adult", .build = "slight", .features = "long",
      .body = {{"height", 1.79}},
      .colors = {{"skin", "#e0b698"}, {"hair", "#4a3a2d"}, {"eyes", "#56636c"}, {"mouth", "#9a6457"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "bob"}, {"hat", "capotain"}, {"top", dyed("doublet", {{"main", "#26242a"}, {"slash", "#3a3a40"}, {"trim", "#1a191d"}, {"buttons", "#6a6660"}})}, {"neck", "fallingband"}, {"bottom", dyed("breeches", {{"main", "#26242a"}, {"stocking", "#3a3a40"}})}, {"boots", "buckled"}},
    }},
    // will be late for the duel, on account of the other duel
    {"Horseguard", {
      .age = "adult", .build = "athletic", .features = "heart",
      .body = {{"height", 1.78}},
      .colors = {{"skin", "#dfae8c"}, {"hair", "#3a281d"}, {"eyes", "#4f6a86"}, {"mouth", "#a5645a"}},
      .face = {.mouth = "smile", .brows = "thick"},
      .parts = {{"hair", "long"}, {"beard", "goatee"}, {"hat", dyed("capotain", {{"main", "#3a332c"}})}, {"top", PartSelection{.id = "openshirt", .variant = "tucked", .colors = {{"main", "#efe6d2"}}}}, {"harness", "ridertabard"}, {"neck", "fallingband"}, {"bottom", dyed("breeches", {{"main", "#28508a"}})}, {"boots", "buckettops"}, {"gloves", "gauntlets"}, {"belt", "swordbelt"}, {"hip", "scabbard"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_estates() { parts::bring(); } }
