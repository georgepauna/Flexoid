#include "caravan.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "tops.h"

/**
 * The cities at the edge of the desert and the roads between them: the bazaar, the coffee house, the caravanserai, the
 * walls and the riders outside them. Cloth is wide and hangs from the shoulder or the girdle; stripes run down it, gold
 * thread and coins are sewn on it, and shoes turn up at the toe. (The long robe, the kaftan, the full trousers and the
 * head cloth are in nations, the turban and the veil in historic.)
 */
namespace fx::parts {

using boots::X, boots::Y, boots::Z, gear::on, tops::Fit;

namespace {

constexpr const char *BRASS = "#c9a14a", *STEEL = "#8b939b";
ChannelDef embroidery(const char* color = "#dca24a", const char* label = "Embroidery") { return {.label = label, .color = color, .kind = "braid"}; }

/** A stroke for each of a row of angles: `make(angle, i)`. */
template <class F> List<Stroke> strokesAt(const List<double>& angles, F&& make) {
  List<Stroke> l;
  for (int i = 0; i < static_cast<int>(angles.size()); i++) l.push_back(make(angles[i], i));
  return l;
}

/** What a part hides: a stretch of the trunk, and what else there is. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** A place round the hips, and the angle it takes up. */
struct Share { double a, w; };
/** `n` places round the hips from the angle `from` on, evenly by length and not by angle (the body is flat before and behind: equal angles are far apart there). */
List<Share> roundHips(Ctx& c, double from, int n) {
  constexpr int N = 240;
  const Tube& t = c.t.torso;
  const double hips = t.m("hips");
  Doubles run{0};
  Vec3 p = t.pos(hips, from);
  for (int i = 1; i <= N; i++) {
    const Vec3 q = t.pos(hips, from + (double(i) / N) * TAU);
    run.push_back(run[i - 1] + q.distanceTo(p) + 0.0004);
    p = q;
  }
  const auto at = [&](double f) {
    int i = 0;
    while (i < N - 1 && run[i + 1] < f * run[N]) i++;
    return from + ((i + (f * run[N] - run[i]) / (run[i + 1] - run[i])) / N) * TAU;
  };
  List<Share> l;
  for (const double i : spread(0, n - 1, n)) {
    const double a0 = at(i / n), a1 = at((i + 1) / n);
    l.push_back({(a0 + a1) / 2, a1 - a0});
  }
  return l;
}

struct Stripes {
  Fit fit;
  Line neck;
  double waist = 0;
  SkirtOpts shape;
  List<Share> at;
  /** The sleeves, how far down the arm they go, and the angles round it of their stripes. */
  Fit sleeve;
  double end = 0;
  List<double> along;
};
/** Stripes woven down the length of a garment: on the body from the waist to its neckline, on down the skirt, and along both sleeves to `end`. */
void stripesDown(Ctx& c, const Str& channel, const Stripes& o) {
  const Tube& t = c.t.torso;
  const Tube& arm = c.t.armL;
  const double L = t.length;
  for (const auto& [a, w] : o.at) {
    const double half = w * 0.17;
    ridge(c, channel, t, o.waist, o.neck(a) - 0.004 / L, a, half, [fit = o.fit](double, double th, double tt) { return fit(th, tt) + 0.0005; }, 0.0007, 26);
    skirt(c, channel, o.shape.with({.theta = V2{a - half, a + half}, .cols = 2, .range = V2{0.01, 0.99}, .extra = o.shape.extra + 0.0013, .lip = 0}));
  }
  c.sides([&](Side side, double, SideBone) {
    for (const double a : o.along) c.loft(channel, c.tube("arm", side), {.from = arm.m("shoulder", 0.045), .to = o.end - 0.004 / arm.length, .rows = finer(arm, arm.m("elbow"), 24), .cols = 2, .theta = V2{a - 0.16, a + 0.16}, .offset = [sleeve = o.sleeve](double, double th, double tt) { return sleeve(th, tt) + 0.0011; }});
  });
}

/** A sleeve wide in the forearm and gathered at the wrist, hanging more below the arm than it stands above it. */
Fit gathered(Ctx& c, double base, double end, double full, double folds = 7) {
  const Tube& arm = c.t.armL;
  const double AL = arm.length, s0 = arm.m("shoulder", 0.04), e = arm.m("elbow");
  return [=](double th, double tt) { return base + full * smoothstep(s0, e, tt) * (1 - 0.94 * smoothstep(end - 0.06 / AL, end - 0.012 / AL, tt)) * (0.42 + 0.58 * near(th, BACK, 1.9)) * (0.86 + 0.14 * sin(th * folds + tt * 9)); };
}

/** A coin sewn on by its edge, hanging flat. */
void coin(Ctx& c, const Str& channel, const Vec3& p, const Vec3& n, double r, const Skin& s) { ball(c.m(channel), facing(p, n, {r, r, r * 0.2}), s, {.rows = 3, .cols = 8}); }

}  // namespace

void girdleShawl(Ctx& c, const Str& channel, const Str& fringe, double lo, double hi, double off, const SkirtOpts& shape, const GirdleShawl& o) {
  const Tube& t = c.t.torso;
  const double L = t.length, fat = o.fat, th = o.knot;
  const auto over = [=](double tt) { return off + fat * sqrt(max(0, sin(PI * min(1, max(0, (tt - lo) / (hi - lo)))))); };
  c.loft(channel, t, {.from = lo, .to = hi, .cols = 48, .steps = 6, .offset = [=](double, double a, double tt) { return over(tt) + 0.0012 * sin(a * 3 + tt * 60); }});
  for (const auto& [f0, f1, a0, a1] : {V4{0.3, 0.42, 0.2, 2.6}, V4{0.68, 0.56, 0.9, 3.4}, V4{0.34, 0.5, 3.3, 5.7}, V4{0.72, 0.6, 4.1, 6.4}}) strokes(c, "ink", t, [=](double, double tt) { return over(tt) + 0.0014; }, {{lerp(lo, hi, f0), lerp(lo, hi, f1), a0, a1}}, {.width = 0.0019, .n = 14});
  if (c.torn()) return;
  const double mid = (lo + hi) / 2;
  const Pt k = on(t, mid, th, over(mid) + 0.002);
  const Skin sk = hipSkin(c, k.p);
  ball(c.m(channel), facing(k.p, k.n, {0.018, (hi - lo) * L * 0.42, 0.011}), sk, {.rows = 6, .cols = 10});
  const double y = k.p.y, len = min(0.92, (o.drop + (hi - lo) * L * 0.5) / (shape.top - shape.hem));
  for (const auto& [da, f] : {V2{-0.05, 1}, V2{0.12, 0.78}}) {
    skirt(c, channel, shape.with({.theta = V2{th + da - 0.07, th + da + 0.07}, .cols = 4, .range = V2{0.01, len * f}, .extra = shape.extra + 0.0058 + (da > 0 ? 0.002 : 0), .lip = 0.002}));
    if (c.ragged()) continue;
    const double yh = shape.top - (shape.top - shape.hem) * len * f;
    for (const double x : {-0.055, -0.02, 0.015, 0.05}) {
      const Vec3 a = onSkirt(c, shape, th + da + x, yh + 0.004, 0.006).p, b = onSkirt(c, shape, th + da + x * 1.2, yh - 0.028, 0.006).p;
      if (b.y < y) sweep(c.m(fringe), {a, a.clone().lerp(b, 0.5), b}, [](double q) { return 0.0021 + 0.0012 * q; }, c.rigid(Hips), {.cols = 4, .caps = true});
    }
  }
}

namespace {

void bringTops() {
  registerPart({
    .id = "mirrormail",
    .slot = "top",
    .filed = filed("medieval-sail mideast"),
    .label = "Mail and plate coat",
    .about = "A shirt of mail to the hip with rows of small steel plates let into it over the belly and the back and a round polished disc on the breast, worn over a long quilted coat whose sleeves and skirts show, a bright shawl wound round the waist: a rider of the city guard, a captain who takes caravans across, somebody's bodyguard.",
    .walks = {"guard"},
    .tags = {"outer", "skirted", "ease", "longsleeve", "thicksleeves"},
    .channels = {
      {"mail", {.label = "Mail", .color = "#8d949c", .kind = "mail"}},
      {"plate", {.label = "Plates & disc", .color = "#aeb4b8", .kind = "metal"}},
      {"gilt", {.label = "Rims & boss", .color = BRASS, .kind = "metal"}},
      {"under", {.label = "Quilted coat", .color = "#7a2f3a"}},
      {"sash", {.label = "Shawl", .color = "#d9a23a"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = neckline(c, 0.004);
      underBriefs(c, "under");
      bodice(c, "mail", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the coat under it: a standing collar, long sleeves quilted along the arm, skirts to the knee
      c.loft("under", "torso", {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = t.m("neckBase", 0.034), .steps = 5, .theta = V2{FRONT + 0.16, FRONT + TAU - 0.16}, .offset = [=](double k) { return lerp(O - 0.001, 0.012, k) + 0.003 * sin(PI * k); }, .lipEnd = 0.006});
      const double end = arm.m("elbow", -0.02), wrist = arm.m("wrist", -0.01);
      const Fit ml = fitted(c, O - 0.002, {.tight = 0.002, .slack = 0}), us = fitted(c, LAYER.top - 0.002, {.tight = 0.002, .slack = 0.005, .folds = 0.003});
      fittedSleeves(c, "mail", end, ml, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("under", tube, {.from = end - 0.04 / AL, .to = wrist, .rows = finer(arm, arm.m("elbow"), 24), .offset = [=](double, double th, double tt) { return us(th, tt); }, .lipEnd = 0.006});
        strokes(c, "ink", tube, [=](double th, double tt) { return us(th, tt) + 0.0005; }, strokesAt(spread(0, 300 * DEG, 6), [&](double a, int) { return Stroke{end + 0.012 / AL, wrist - 0.03 / AL, a, a}; }), {.width = 0.0016, .taper = false, .n = 10});
        if (!c.ragged()) for (const double h : {0.0, 0.02}) band(c, "gilt", tube, wrist - (0.012 + h) / AL, wrist - (0.004 + h) / AL, us(0, wrist) + 0.0004, 0.002);
      });
      const SkirtOpts coat = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.44, .offset = O - 0.004, .flare = 0.15, .pleats = 8, .pleatDepth = 0.014, .cols = 56, .bloom = 0.006});
      skirt(c, "under", coat);
      skirtLines(c, "ink", coat, pleatLines(coat), {0.5, 0.93}, 0.004);
      if (!c.ragged()) skirt(c, "gilt", coat.with({.range = V2{0.95, 0.985}, .extra = 0.0018, .lip = 0}));
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.165, .offset = O, .flare = 0.06, .hemFn = [](double th) { return 0.024 * abs(mod((th * 10) / TAU, 1) * 2 - 1); }, .rows = 12, .cols = 48, .extra = 0.004, .bloom = 0.011});
      skirt(c, "mail", shape);
      // plates let into the mail: three columns before, two behind, each lapping over the one under it
      const double lo = waist + 0.052 / L, hi = t.m("chest", -0.035);
      constexpr int R = 5;
      const auto column = [&](double mid, double x, double w) {
        for (int i = 0; i < R; i++) {
          if (c.ragged() && c.rand(i * 7 + round((x + mid) * 20)) < (c.torn() ? 0.45 : 0.2)) continue;
          const double a = lerp(lo, hi, double(i) / R), b = lerp(lo, hi, (i + 1.12) / R);
          c.loft("plate", t, {.from = a, .to = b, .cols = 5, .steps = 3, .theta = V2{mid + x - w, mid + x + w}, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0018 + 0.0042 * (1 - k) - 0.0024 * pow(abs(th - mid - x) / w, 3); }, .lipStart = 0.004, .tear = false});
        }
      };
      for (const double x : {-0.42, 0.0, 0.42}) column(FRONT, x, 0.185);
      for (const double x : {-0.27, 0.27}) column(BACK, x, 0.235);
      // the disc on the breast: a rim, a ring of studs and a boss
      const double breast = t.m("chest", 0.035);
      const Pt at = on(t, breast, FRONT, fit(FRONT, breast) + 0.004);
      const Skin& sk = c.rigid(Chest);
      const Mat4 m = facing(at.p, at.n);
      const auto P = [&](double r, double a, double z) { return Vec3(r * cos(a), r * sin(a), z).applyMatrix4(m); };
      const double k = min(1.12, max(0.86, t.ring(t.m("chest")).r[0] / 0.17));
      ball(c.m("plate"), facing(at.p, at.n, {0.056 * k, 0.056 * k, 0.017}), sk, {.rows = 8, .cols = 22});
      List<Vec3> rim;
      for (const double a : spread(0, TAU * (23.0 / 24), 24)) rim.push_back(P(0.0555 * k, a, 0.002));
      sweep(c.m("gilt"), rim, 0.0046, sk, {.closed = true, .cols = 6});
      ball(c.m("gilt"), facing(P(0, 0, 0.0145), at.n, {0.0145, 0.0145, 0.0095}), sk, {.rows = 5, .cols = 12});
      for (const double a : spread(0, TAU * (7.0 / 8), 8)) ball(c.m("gilt"), facing(P(0.036 * k, a, 0.0125), at.n, 0.0042), sk, {.rows = 3, .cols = 6});
      if (!c.torn()) for (const double s : {1, -1}) piping(c, "gilt", t, [&](double f) { return V2{lerp(t.m("chest", 0.07), neck(FRONT - s * 0.9) - 0.012 / L, f), FRONT - s * lerp(0.2, 0.85, f)}; }, [=](double th, double tt) { return fit(th, tt) + 0.003; }, 0.0034, 10, 5);
      girdleShawl(c, "sash", "sash", waist - 0.034 / L, waist + 0.034 / L, O + 0.004, coat.with({.offset = O, .extra = 0.0055, .bloom = 0.011}), {.knot = FRONT - 0.6, .drop = 0.19});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "coindress",
    .slot = "top",
    .filed = filed("medieval-sail mideast"),
    .label = "Dancer's dress with coins",
    .about = "A close bodice of bright cloth with coins sewn along its edge, over a thin blouse with wide sleeves gathered at the wrist, a very full skirt to the ankle with bands of gold thread, and round the hips a scarf knotted at one side with coins all along its hem that ring at every step: a dancer in a palace, at a wedding or in the yard of an inn.",
    .walks = {"performer", "townsfolk"},
    .frame = "feminine",
    .tags = {"skirted", "sleeves", "lowneck"},
    .channels = {
      {"main", {.label = "Bodice", .color = "#a3263c"}},
      {"skirt", {.label = "Skirt", .color = "#c24a2e"}},
      {"blouse", {.label = "Blouse", .color = "#f0e2c4"}},
      {"scarf", {.label = "Hip scarf", .color = "#2f6f74"}},
      {"trim", embroidery()},
      {"coins", {.label = "Coins", .color = "#e0b34c", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, S = LAYER.top - 0.0035, O = LAYER.top + 0.001, waist = t.m("waist", -0.04);
      const Fit fit = [=] { return O; };
      const Line neck = neckline(c, 0.05);
      underBriefs(c, "skirt");
      // the blouse: a drawn-up round neck, sleeves full to the wrist
      const double end = arm.m("wrist", -0.018);
      const Fit sl = gathered(c, S, end, 0.03);
      bodice(c, "blouse", t.m("chest", -0.1), neck, S, {}, 20);
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.002 / L, f * TAU}; }, S + 0.001, 0.0036, 48, 4);
      fittedSleeves(c, "blouse", end, sl, {.neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        strokes(c, "ink", tube, [=](double th, double tt) { return sl(th, tt) + 0.0004; }, strokesAt(spread(20 * DEG, 340 * DEG, 7), [&](double a, int i) { return Stroke{end - (0.1 + 0.03 * (i % 3)) / AL, end - 0.02 / AL, a, a}; }), {.width = 0.0017});
        if (!c.torn()) band(c, "trim", tube, end - 0.022 / AL, end + 0.002 / AL, S + 0.001, 0.0026);
      });
      // the bodice, cut low and straight, held by two bands over the shoulders
      const StrapLine line = strapLine(c, 0.115, 0.105, 0.07, 1, 0.03);
      bodice(c, "main", waist, line, O);
      collarTrim(c, "trim", line, O, 0.018);
      bustLines(c, "ink", fit);
      for (const double s : {1, -1}) strokes(c, "ink", t, O + 0.0005, {{waist + 0.012 / L, t.m("chest", -0.03), FRONT - s * 0.5, FRONT - s * 0.62}, {waist + 0.012 / L, t.m("chest", -0.06), FRONT - s * 1.25, FRONT - s * 1.2}}, {.width = 0.0017, .taper = false});
      const auto lose = [&](int i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.6 : 0.3); };
      const auto row = [&](int first, int n, double w, double drop, double r) {
        int id = first;
        for (const double th : spread(FRONT - w, FRONT + w, n)) {
          if (lose(id++)) continue;
          const double tt = line.cut->neck(th) - drop / L;
          const Pt at = on(t, tt, th, O + 0.0042);
          coin(c, "coins", at.p, at.n, r, skinAt(t, tt));
        }
      };
      row(0, 11, 0.72, 0.03, 0.0098);
      row(11, 8, 0.52, 0.047, 0.0088);
      // the skirt, with two bands of gold thread; the scarf over it, longest at the left hip
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.07, .offset = O - 0.002, .flare = 0.42, .pleats = 13, .pleatDepth = 0.024, .rows = 24, .cols = 78, .bloom = 0.004, .clear = 0.02, .seat = 0.08});
      skirt(c, "skirt", shape);
      skirt(c, "trim", shape.with({.range = V2{0.935, 0.985}, .extra = 0.002, .lip = 0.003}));
      skirt(c, "trim", shape.with({.range = V2{0.82, 0.845}, .extra = 0.0018, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.3, 0.8});
      constexpr double KN = 0.35, H = 0.2;
      const auto low = [](double th) { return 0.052 + 0.07 * near(th, KN, 1.2) + 0.045 * near(th, KN + PI, 1.5); };
      const SkirtOpts wrap = shape.with({.hem = shape.top - H, .flare = shape.flare * (H / (shape.top - shape.hem)), .pleats = 6, .pleatDepth = 0.004, .hemFn = HemFn([=](double th) { return 0.055 + low(th) - H; }), .rows = 10, .cols = 60, .extra = 0.0065});
      skirt(c, "scarf", wrap);
      band(c, "scarf", t, waist - 0.014 / L, waist + 0.014 / L, O + 0.0035, 0.007, {.cols = 48});
      for (const double a : {KN + 0.7, KN + 1.3, KN - 0.7, KN - 1.3, KN + 2.2}) skirtLines(c, "ink", wrap.with({.extra = 0.0068}), {a}, {0.15, 0.8}, 0.006);
      const Pt kp = on(t, waist, KN, O + 0.012);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("scarf"), facing(kp.p, kp.n, {0.021, 0.017, 0.013}), hips, {.rows = 5, .cols = 9});
      if (!c.torn()) for (const auto& [da, len] : {V2{-0.09, 0.15}, V2{0.08, 0.19}}) {
        const Vec3 half = onSkirt(c, wrap, KN + da, kp.p.y - 0.05, 0.012).p, tip = onSkirt(c, shape, KN + da * 1.6, kp.p.y - len, 0.013).p;
        sweep(c.m("scarf"), {kp.p, half, tip}, [](double f) { return Girth(0.011 + 0.012 * f, 0.0032); }, hips, {.cols = 6, .caps = true, .up = Z});
      }
      // the coins along its hem
      constexpr int n = 44;
      for (int i = 0; i < n; i++) {
        if (lose(100 + i)) continue;
        const double th = (double(i) / n) * TAU, y = shape.top - 0.055 - low(th) - 0.004;
        const Pt p = onSkirt(c, wrap, th, y, 0.0045);
        coin(c, "coins", p.p, p.n, 0.0098, hipSkin(c, p.p));
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.04), c.t.torso.m("collar", -0.13)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.018))); },
  });

  registerPart({
    .id = "yokedress",
    .slot = "top",
    .filed = filed("medieval-sail mideast"),
    .label = "Embroidered long dress",
    .about = "A loose dark dress to the ankle, its whole breast a square panel of cross-stitch, two bands of the same running down the skirt from hip to hem and round the cuffs, a slit at the throat, a woven girdle: a village woman at the well, a market seller, a mother of six with keys to the storehouse.",
    .walks = {"labourer", "townsfolk", "traveller", "learned", "gentry"},
    .frame = "feminine",
    .tags = {"skirted", "sleeves"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#26293a"}},
      {"trim", embroidery("#c8433a")},
      {"girdle", {.label = "Girdle", .color = "#c98f3a"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0015, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = neckline(c, 0.004);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the panel: from the neck to under the breast, a slit in it, its lower edge fringed with little lozenges
      const double lo = t.m("chest", -0.075), W = 0.62;
      c.loft("trim", t, {.from = lo, .to = [=](double th) { return neck(th) - 0.003 / L; }, .rows = 18, .cols = 16, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0014; }, .lipStart = 0.002, .tear = false});
      piping(c, "girdle", t, [&](double f) {
        const double u = f * 3;
        if (u < 1) return V2{lerp(neck(FRONT - W) - 0.006 / L, lo, u), FRONT - W};
        if (u < 2) return V2{lo, FRONT - W + 2 * W * (u - 1)};
        return V2{lerp(lo, neck(FRONT + W) - 0.006 / L, u - 2), FRONT + W};
      }, [=](double th, double tt) { return fit(th, tt) + 0.0018; }, 0.0021, 45, 4);
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0022; }, {{neck(FRONT) - 0.095 / L, neck(FRONT) - 0.002 / L, FRONT, FRONT}}, {.width = 0.0032, .taper = false, .n = 8});
      piping(c, "girdle", t, [&](double f) { return V2{neck(f * TAU) - 0.003 / L, f * TAU}; }, [=](double th, double tt) { return fit(th, tt) + 0.0012; }, 0.0028, 44, 4);
      bustLines(c, "ink", fit, {.under = false});
      const Fit drawn = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      torsoStrokes(c, "ink", drawn, {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.8}, {t.m("waist", 0.09), t.m("waist", 0.05), 0.9, 0.5}});
      torsoStrokes(c, "ink", drawn, {{t.m("waist", 0.08), t.m("waist", 0.035), 1.3, 0.7}, {t.m("chest", 0.06), t.m("chest", 0.03), 1.3, 0.8}}, {}, BACK);
      // sleeves that widen to the wrist, faced with the same work
      const double end = arm.m("wrist", -0.02), wide = arm.m("elbow", -0.02);
      const Fit base = fitted(c, O - 0.001, {.tight = 0.004, .slack = 0.005, .folds = 0.003});
      const Fit sl = [=](double th, double tt) { return base(th, tt) + 0.03 * pow(smoothstep(wide, end, tt), 1.4) * (0.25 + 0.75 * near(th, BACK, 1.7)); };
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { c.loft("trim", c.tube("arm", side), {.from = end - 0.05 / AL, .to = end - 0.004 / AL, .cols = 22, .steps = 4, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0014; }, .tear = false}); });
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.075, .offset = O, .flare = 0.2, .pleats = 6, .pleatDepth = 0.02, .rows = 24, .cols = 54, .bloom = 0.006, .clear = 0.024, .seat = 0.08});
      skirt(c, "main", shape);
      for (const double a : {FRONT - 0.62, FRONT + 0.62}) skirt(c, "trim", shape.with({.theta = V2{a - 0.105, a + 0.105}, .cols = 4, .range = V2{0.14, 0.9}, .extra = 0.0018, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.915, 0.98}, .extra = 0.002, .lip = 0.003}));
      List<double> folds = pleatLines(shape);
      folds.push_back(FRONT - 0.2), folds.push_back(FRONT + 0.24);
      std::erase_if(folds, [](double a) { return near(a, FRONT - 0.62, 0.16) + near(a, FRONT + 0.62, 0.16) != 0; });
      skirtLines(c, "ink", shape, folds, {0.2, 0.88}, 0.007);
      girdleShawl(c, "girdle", "girdle", waist - 0.026 / L, waist + 0.024 / L, O + 0.001, shape, {.knot = FRONT + 0.42, .drop = 0.22, .fat = 0.0075});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.04))); },
  });

  registerPart({
    .id = "stripedgown",
    .slot = "top",
    .filed = filed("medieval-sail mideast"),
    .label = "Striped gown with a shawl",
    .about = "A gown to the calf of glossy cotton striped from shoulder to hem, one front lapped over the other and nothing to hold it but a big shawl wound round the waist, long loose sleeves, a white shirt at the throat: the coffee seller, the scribe, the story teller, the man who can get you a camel.",
    .walks = {"townsfolk", "learned", "performer", "labourer", "traveller", "gentry", "rogue"},
    .tags = {"outer", "skirted", "longsleeve", "ease"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#d8b06a"}},
      {"stripe", {.label = "Stripes", .color = "#7a2c30"}},
      {"shirt", {.label = "Shirt", .color = "#efe8d8"}},
      {"sash", {.label = "Shawl", .color = "#2f5f66"}},
      {"fringe", {.label = "Fringe", .color = "#e6d6ac"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.outer - 0.002, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = vneck(c, 0.15, 0.62), under = neckline(c, 0.004);
      underBriefs(c, "main");
      bodice(c, "shirt", neck(FRONT) - 0.03 / L, under, O - 0.0068, V2{FRONT - 0.8, FRONT + 0.8}, 14, 16);
      piping(c, "shirt", t, [&](double f) { return V2{under(f * TAU) - 0.001 / L, f * TAU}; }, O - 0.006, 0.0036, 44, 4);
      strokes(c, "ink", t, O - 0.006, {{neck(FRONT), under(FRONT) - 0.006 / L, FRONT, FRONT}}, {.width = 0.002, .taper = false, .n = 8});
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 30);
      const double end = arm.m("wrist", -0.004), elbow = arm.m("elbow");
      const Fit base = fitted(c, O - 0.003, {.tight = 0.006, .slack = 0.01, .folds = 0.004});
      const Fit sl = [=](double th, double tt) { return base(th, tt) + 0.016 * smoothstep(elbow, end, tt) * (0.4 + 0.6 * near(th, BACK, 1.7)); };
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.d.ankleY + (c.torn() ? 0.2 : 0.12), .offset = O, .flare = 0.2, .pleats = 5, .pleatDepth = 0.016, .rows = 20, .cols = 64, .bloom = 0.005, .clear = 0.04, .seat = 0.09, .split = 0.11});
      skirt(c, "main", shape);
      // (none on the edge of the lap itself)
      const double lap = FRONT + 0.22;
      stripesDown(c, "stripe", {.fit = fit, .neck = neck, .waist = waist, .shape = shape, .at = roundHips(c, lap, 20), .sleeve = sl, .end = end, .along = spread(20 * DEG, 340 * DEG, 7)});
      collarTrim(c, "main", neck, O + 0.0004, 0.022);
      // the edge of the front that lies on top, from the point of the neck down to the hem
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0008; }, {{waist, neck(FRONT) - 0.004 / L, lap, FRONT + 0.02}}, {.width = 0.0036, .taper = false, .n = 10});
      skirtLines(c, "ink", shape, {lap}, {0, 0.99}, 0.0085);
      skirtLines(c, "ink", shape, {FRONT - 0.9, FRONT + 1.2, BACK - 0.6, BACK + 0.7}, {0.2, 0.9});
      bodyLines(c, "ink", fit, waist + 0.05 / L);
      girdleShawl(c, "sash", "fringe", waist - 0.05 / L, waist + 0.042 / L, O + 0.0015, shape, {.knot = FRONT - 0.55, .drop = 0.24, .fat = 0.011});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.18)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.02))); },
  });
}

// ---- legs and feet --------------------------------------------------------------------------------

double shin(const Ctx& c) { return c.t.legL.m("ankle", -0.026); }

void bringBreeches() {
  registerPart({
    .id = "shinbreeches",
    .slot = "bottom",
    .filed = filed("medieval-sail mideast"),
    .label = "Baggy breeches close at the shin",
    .about = "Trousers with so much cloth between waist and knee that they hang in a bag, and from the knee down cut close as a stocking, braided up the front of the shin and hooked shut behind: porters, sailors, mountain men, a guard who may have to run.",
    .walks = {"labourer", "guard", "rogue", "traveller", "performer", "townsfolk"},
    .tags = {"trousers", "full"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#3d4f63"}},
      {"braid", {.label = "Braid & cord", .color = "#c9a04a"}},
      {"hooks", {.label = "Hooks", .color = STEEL, .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, top = seat(c, "main", B), knee = leg.m("knee", 0.05), end = shin(c), torn = leg.m("knee", 0.16);
      const Ease fold = creases(leg, leg.m("knee", -0.02), BACK, 0.003);
      // under a skirt the bag lies flatter on the front of the thigh, where the skirt comes down on it in a lap
      const double lap = c.has("top", "skirted") ? 0.35 : 0;
      const auto bag = [=, held = hemmedIn(c)](double sgn, double th, double t) {
        const double k = min(1, max(0, t / knee)), full = (0.22 * smoothstep(0.04, 0.4, k) + 0.78 * smoothstep(0.45, 0.8, k)) * sqrt(max(0, 1 - pow(k, 8))) * held(sgn, th, t), inside = near(th, outer(sgn) + PI, 1.7);
        return B + 0.0008 + full * (0.044 * (1 - 0.6 * inside) * (1 - lap * near(th, FRONT, 1.1)) + 0.004 * sin(th * 6 + 0.7) * smoothstep(0.2, 0.8, k)) + (t > 0 && t < knee ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", [=, bare = c.torn()](double sgn) { return bare && sgn < 0 ? torn : end; }, [=](double, double th, double t, double sgn) { return bag(sgn, th, t); }, 0.005, finer(leg, leg.m("knee", 0.02), 30, 0.12));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Fit off = [=](double th, double t) { return bag(sgn, th, t); };
        const bool cut = c.torn() && sgn < 0;
        strokes(c, "ink", tube, off, strokesAt(spread(0.3, 0.3 + TAU * (9.0 / 10), 10), [&](double a, int i) { return Stroke{knee - 0.012 / L, knee - (0.09 + 0.03 * (i % 3)) / L, a, a + 0.05 * (i % 2 ? 1 : -1)}; }), {.width = 0.0024});
        legLines(c, "ink", tube, sgn, off, leg.m("knee", -0.03), {.stack = false});
        // braid: a figure on the front of the shin, two cords round the top
        for (const double h : {0.004, 0.018}) piping(c, "braid", tube, [&](double f) { return V2{knee + h / L, f * TAU}; }, B + 0.0016, 0.0026, 28, 4);
        if (cut) return;
        for (const double s : {1, -1}) piping(c, "braid", tube, [&](double f) { return V2{lerp(knee + 0.03 / L, end - 0.02 / L, f), FRONT + s * (0.16 + 0.24 * pow(abs(sin(f * PI * 2.5)), 0.8))}; }, B + 0.0014, 0.0023, 34, 4);
        piping(c, "braid", tube, [&](double f) { return V2{end - 0.008 / L, f * TAU}; }, B + 0.0014, 0.0026, 24, 4);
        // the opening behind, and its hooks
        strokes(c, "ink", tube, off, {{knee + 0.03 / L, end - 0.012 / L, BACK, BACK}}, {.width = 0.0022, .taper = false, .n = 12});
        for (int i = 0; i < 7; i++) if (!(c.ragged() && i % 3 == 1)) rivets(c, "hooks", tube, lerp(knee + 0.045 / L, end - 0.03 / L, i / 6.0), {BACK - 0.13}, B + 0.002, 0.0042);
      });
      const double T = c.t.torso.length;
      band(c, "main", "torso", top - 0.026 / T, top + 0.002 / T, B, 0.0046);
      for (const double s : {1, -1}) {
        piping(c, "braid", "torso", [&](double f) { return V2{top - (0.012 + 0.075 * f) / T, FRONT + s * (0.04 + 0.06 * f)}; }, B + 0.005, 0.0024, 5, 5);
        strokes(c, "ink", "torso", B + 0.0005, {{top - 0.03, top * 0.45, FRONT + s * 0.4, FRONT + s * 0.2}, {top - 0.03, top * 0.6, FRONT + s * 0.85, FRONT + s * 0.78}}, {.width = 0.0016, .taper = false});
      }
    },
    .covers = [](Ctx& c) {
      const double low = shin(c) - 0.02;
      return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {"legL", 0, low}, {"legR", 0, c.torn() ? c.t.legL.m("knee", 0.11) : low}};
    },
  });
}

}  // namespace

Vec3 toeTip(const Shoe& sh) {
  Vec3 tip = sh.foot.ring(0.99).c;
  tip.y = max(tip.y, sh.s.sole * 0.6);
  sh.warp(tip);
  return tip;
}

namespace {

const BootSpec SLIPPER{.off = 0.0062, .top = 0.006, .topFn = [](double th) { return 0.004 * near(th, BACK, 1.1) - 0.014 * near(th, FRONT, 1.3); }, .shaftOff = [](double k) { return SHAFT - 0.0008 + 0.0006 * (1 - k); }, .throat = 0.05, .sole = 0.0065, .margin = 0.0022, .crisp = 0.45, .toe = Toe::Curl};
const BootSpec CURLBOOT{.off = 0.0075, .top = 0.27, .topFn = [](double th) { return 0.045 * near(th, FRONT, 0.9) - 0.022 * near(th, BACK, 0.8); }, .shaftOff = [](double k) { return SHAFT + 0.0075 * (1 - k); }, .fit = SHAFT, .throat = 0.024, .sole = 0.009, .margin = 0.0026, .heel = 0.016, .crisp = 0.35, .toe = Toe::Curl};

void bringShoes() {
  registerPart({
    .id = "curlslippers",
    .slot = "boots",
    .filed = filed("medieval-sail mideast"),
    .label = "Slippers with a turned-up toe",
    .about = "Low slippers of soft red leather whose toes run out to a point and curl up and back, a leaf of gold thread worked on the instep and a silk tuft on each tip: for carpets, courtyards, the counting house and the bath, and shuffled through the bazaar with the heel trodden down.",
    .walks = {"townsfolk", "gentry", "learned", "performer", "labourer"},
    .channels = {
      {"main", {.label = "Leather", .color = "#a83428", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#5a3b24", .kind = "leather"}},
      {"trim", {.label = "Gold thread & edge", .color = "#d9b04a"}},
      {"tuft", {.label = "Tuft", .color = "#2f5f8a", .kind = "felt"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Shoe sh = shoe(c, side, sgn, SLIPPER);
        const Skin& tb = c.rigid(bone("Toes"));
        upper(sh, "main", 30);
        sole(sh, "sole");
        welt(sh, "sole", 0.0018);
        shaft(sh, "main");
        collar(sh, "trim", 0.0026, 0.0004, 20);
        // a leaf on the instep, with its rib and two pairs of veins
        const auto leaf = [&](double f, double s) { return V2{sh.fz(lerp(0.078, 0.142, f)), (90 + s * 30 * sin(PI * pow(f, 0.8))) * DEG}; };
        for (const double s : {1, -1}) {
          seam(sh, "trim", [&](double f) { return leaf(f, s); }, 0.0008, 0.0017, 10);
          for (const double f0 : {0.3, 0.55}) {
            const V2 a = leaf(f0, 0), b = leaf(f0 + 0.16, s * 0.72);
            seam(sh, "trim", [&](double f) { return V2{lerp(a[0], b[0], f), lerp(a[1], b[1], f)}; }, 0.0008, 0.0013, 4);
          }
        }
        seam(sh, "trim", [&](double f) { return leaf(f * 0.95, 0); }, 0.0008, 0.0014, 8);
        if (c.torn() && sgn > 0) return;
        const Vec3 tip = toeTip(sh);
        ball(c.m("tuft"), facing(tip.clone().add(Vec3(0, 0.004, -0.005)), Z, 0.0105 * sh.ft), tb, {.rows = 5, .cols = 8, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.16 * sin(p.x * 14 + p.y * 9) * cos(p.z * 11)); }});
        for (const double x : {-0.005, 0.0, 0.005}) sweep(c.m("tuft"), {tip, tip.clone().add(Vec3(x, 0.002, -0.013)), tip.clone().add(Vec3(x * 1.7, -0.008, -0.019))}, [](double f) { return 0.0024 + 0.0008 * f; }, tb, {.cols = 4, .caps = true});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, SLIPPER); },
  });

  registerPart({
    .id = "curlboots",
    .slot = "boots",
    .filed = filed("medieval-sail mideast"),
    .label = "Soft boots with a turned-up toe",
    .about = "Riding boots of supple yellow leather to below the knee, higher in front than behind, the toe drawn out and turned up to keep it in the stirrup, a low heel, a seam down the side and a tassel at the top: horsemen, couriers, the guard at the gate, a merchant who does not travel in the baggage.",
    .walks = {"guard", "traveller", "gentry", "rogue", "performer"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#c48a35", .kind = "leather"}},
      {"trim", {.label = "Facing & seams", .color = "#7a2c26", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#40281a", .kind = "leather"}},
      {"tassel", {.label = "Tassels", .color = "#d9b04a"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const BootSpec& s = CURLBOOT;
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        upper(sh, "main", 30);
        sole(sh, "sole");
        welt(sh, "sole", 0.002);
        shaft(sh, "main");
        // a facing round the top that follows its cut, and the seams
        const auto edge = [leg = &leg, top = s.top, topFn = s.topFn](double th, double down) { return leg->m("ankle", -top - topFn(th) + down); };
        shaft(sh, "trim", [](double k) { return 0.0008 + 0.0016 * sin(PI * k); }, {.from = [=](double th) { return edge(th, -0.001); }, .to = [=](double th) { return edge(th, 0.034); }, .cols = 24, .steps = 4, .lipStart = 0.005});
        for (const double a : {0.0, PI}) shaftSeam(sh, "trim", [&](double f) { return V2{lerp(s.top - 0.03, 0.012, f), a}; }, 0.0006, 0.0019, 16);
        seam(sh, "trim", [&](double f) { return V2{sh.fz(0.088 + 0.05 * sin(PI * f)), (90 + lerp(-70, 70, f)) * DEG}; }, 0.0006, 0.0018, 14);
        shaftBand(sh, "trim", 0.004, 0.018, 0.0008, 0.0022);
        if (c.torn()) return;
        const double tt = leg.m("ankle", -s.top - 0.032);
        const Skin sk = skinAt(leg, tt);
        Vec3 n;
        const Vec3 p = onShaft(sh, tt, FRONT, 0.004, &n);
        ball(c.m("tassel"), facing(p, n, {0.0066, 0.0066, 0.005}), sk, {.rows = 4, .cols = 7});
        if (!c.ragged()) for (const double x : {-0.0045, 0.0, 0.0045}) sweep(c.m("tassel"), {p, p.clone().add(Vec3(x, -0.02, 0)).addScaledVector(n, 0.0015), p.clone().add(Vec3(x * 1.8, -0.044, 0))}, [](double f) { return 0.0024 + 0.0014 * f; }, sk, {.cols = 4, .caps = true});
      });
    },
    .covers = [](Ctx& c) {
      BootSpec s = CURLBOOT;
      s.top = CURLBOOT.top - 0.03;
      return bootCovers(c, s);
    },
  });
}

// ---- on the head -----------------------------------------------------------------------------------

void bringHats() {
  registerPart({
    .id = "spikehelm",
    .slot = "hat",
    .filed = filed("medieval-sail mideast"),
    .label = "Spiked helm with a mail curtain",
    .about = "A tall fluted helm of bright steel that draws up to a long four-edged spike, a sliding bar before the nose, two brackets for plumes, a gilt band round the brow, and mail hanging from the rim to the shoulders: the rider of the guard, the man on the gate tower.",
    .walks = {"guard"},
    .channels = {
      {"main", {.label = "Steel", .color = STEEL, .kind = "metal"}},
      {"trim", {.label = "Gilt band & fittings", .color = BRASS, .kind = "metal"}},
      {"mail", {.label = "Mail curtain", .color = "#868d95", .kind = "mail"}},
      {"plume", {.label = "Plumes", .color = "#d8d2c2", .kind = "felt"}},
      {"ink", INK},
    },
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.002, F = 18;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -3});
      const auto dent = [&](Vec3& p, double a) {
        const double w = c.ragged() ? near(a, 30 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.19, 0.12, p.y) : 0, s = 1 - 0.1 * w - 0.022 * pow(abs(sin((a * F) / 2)), 0.6) * smoothstep(0.045, 0.075, p.y) * smoothstep(0.235, 0.18, p.y);
        p.x *= s, p.z *= s;
      };
      lathe(c.m("main"), {{1.03, -0.004}, {1.045, 0.03}, {1.04, 0.07}, {0.985, 0.105}, {0.87, 0.142}, {0.69, 0.178}, {0.46, 0.21}, {0.25, 0.233}, {0.12, 0.25}, {0, 0.252}}, m, hd, {.cols = 72, .warp = dent});
      lathe(c.m("trim"), {{1.034, -0.009}, {1.066, -0.005}, {1.064, 0.036}, {1.038, 0.041}}, m, hd, {.cols = 44});
      lathe(c.m("trim"), {{0.3, 0.229}, {0.26, 0.24}, {0.13, 0.252}, {0.1, 0.262}, {0.13, 0.27}, {0.1, 0.278}, {0.06, 0.282}}, m, hd, {.cols = 14});
      if (!c.torn()) lathe(c.m("main"), {{0.075, 0.275}, {0.084, 0.288}, {0.05, 0.318}, {0.02, 0.35}, {0, 0.362}}, m, hd, {.cols = 4});
      for (int i = 0; i < 14; i++) {
        const double a = ((i + 0.5) / 14) * TAU;
        ball(c.m("main"), facing(Vec3(cos(a) * 1.066, 0.0155, sin(a) * 1.066).applyMatrix4(m), Vec3(cos(a), 0, sin(a)), {0.0046 * hs, 0.0046 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 6});
      }
      // the nose bar in its bracket: from the brow to the lip, spread at the end like a leaf
      const Vec3 b0 = Vec3(0, 0.12, 1.075).applyMatrix4(m), b1 = Vec3(0, 0.012, 1.09).applyMatrix4(m);
      const double y1 = head.sOf(head.m("nose")) - 0.02 * hs;
      double z1 = b1.z;
      for (const double y : spread(b1.y, y1, 9)) z1 = max(z1, noseAt(c, y) + 0.0075 * hs);
      List<Vec3> pts{b0, b1};
      for (const double f : {0.4, 0.7, 0.88, 1.0}) pts.push_back(Vec3(0, lerp(b1.y, y1, f), lerp(b1.z, z1, f)));
      if (!c.torn()) sweep(c.m("trim"), pts, [&](double f) { return Girth((0.0056 + 0.0085 * pow(smoothstep(0.62, 0.88, f), 1.2)) * (1 - 0.55 * smoothstep(0.93, 1, f)) * hs, 0.003 * hs); }, hd, {.cols = 7, .caps = true, .up = X});
      for (const double y : {0.07, 0.012}) {
        const Vec3 p = Vec3(0, y, 1.088).applyMatrix4(m);
        sweep(c.m("main"), {p.clone().add(Vec3(-0.0105 * hs, 0, -0.004)), p.clone().add(Vec3(0, 0, 0.0036)), p.clone().add(Vec3(0.0105 * hs, 0, -0.004))}, Girth(0.0046 * hs, 0.0022 * hs), hd, {.cols = 5, .caps = true, .up = Y});
      }
      // a plume either side of it
      for (const double s : {1, -1}) {
        if (c.ragged() && s < 0) continue;
        const double a = FRONT + s * 0.42;
        const Vec3 p = Vec3(cos(a) * 1.075, 0.05, sin(a) * 1.075).applyMatrix4(m), up = Vec3(-s * 0.1, 1, 0.1).normalize(), e = p.clone().addScaledVector(up, 0.018 * hs);
        sweep(c.m("trim"), {p.clone().addScaledVector(up, -0.012 * hs), e}, [&](double f) { return (0.0042 + 0.0016 * f) * hs; }, hd, {.cols = 7, .caps = true});
        if (c.torn()) continue;
        sweep(c.m("plume"), {e, e.clone().addScaledVector(up, 0.035 * hs), e.clone().addScaledVector(up, 0.075 * hs).add(Vec3(-s * 0.006, 0, -0.012 * hs)), e.clone().addScaledVector(up, 0.095 * hs).add(Vec3(-s * 0.012, 0, -0.036 * hs))}, [&](double f) { return Girth(0.0105 * hs * pow(sin(PI * lerp(0.1, 0.94, f)), 0.7), 0.0042 * hs); }, hd, {.cols = 7, .caps = true, .up = X});
      }
      const double hem = c.d.shoulderY + (c.torn() ? 0.07 : 0.03), holes = c.ragged() ? 0.014 : 0;
      curtain(c, "mail", {.a0 = 60, .top = line - 0.03, .bottom = [=](double a) { return hem + 0.02 * smoothstep(100, 62, a) + holes * noise1(a * 0.17); }, .gap = [=](double a) { return (g + 0.003 + 0.013 * smoothstep(80, 140, a)) / hs; }, .thick = 0.005, .hang = 0.24, .rows = 12, .cols = 48});
    },
  });

  registerPart({
    .id = "coincap",
    .slot = "hat",
    .filed = filed("medieval-sail mideast"),
    .label = "Cap of coins with a veil",
    .about = "A small round cap sewn all over with coins, a double row of them hanging across the brow and a chain of beads down each temple, a thin veil pinned to it that covers the hair and falls to the shoulder blades: a bride's dowry worn on the head, a dancer, a woman of the tents with everything she owns about her.",
    .walks = {"performer", "townsfolk", "gentry", "traveller"},
    .frame = "feminine",
    .channels = {
      {"main", {.label = "Cap", .color = "#7a2433"}},
      {"coins", {.label = "Coins", .color = "#e0b34c", .kind = "metal"}},
      {"beads", {.label = "Beads", .color = "#2f8a86", .kind = "plastic"}},
      {"veil", {.label = "Veil", .color = "#d8c7a2"}},
    },
    .hat = HatDef{.line = 0.72, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.0035, lo = line + 0.03;
      const Skin& hd = c.rigid(Head);
      dome(c, "main", lo, g + 0.001, {}, 36, 12);
      hoop(c, "main", lo - 0.004, lo + 0.055, g + 0.001, 0.0034, 36);
      // rows of coins, each lapping over the one below
      int id = 0;
      for (int r = 0; r < 4; r++) {
        const double tt = lerp(lo + 0.09, 0.97, r / 3.4), n = max(6, round(22 * sqrt(max(0.05, 1 - pow((tt - lo) / (1.01 - lo), 1.7)))));
        for (int i = 0; i < n; i++) {
          if (c.ragged() && c.rand(id++) < (c.torn() ? 0.55 : 0.28)) continue;
          const Pt at = onHead(c, tt, ((i + (r % 2) / 2.0) / n) * TAU, (g + 0.0036) / hs);
          coin(c, "coins", at.p, at.n.clone().add(Vec3(0, 0.25, 0)).normalize(), 0.0115 * hs, hd);
        }
      }
      // the fringe over the brow, and the beads before the ears
      const auto fringe = [&](double drop, int n, double w) {
        for (const double th : spread(FRONT - w, FRONT + w, n)) {
          if (c.ragged() && c.rand(id++) < (c.torn() ? 0.55 : 0.3)) continue;
          const Pt at = onHead(c, lo - drop, th, (g + 0.0034 - 0.002 * (drop > 0.03 ? 1 : 0)) / hs);
          coin(c, "coins", at.p, at.n, 0.0084 * hs, hd);
        }
      };
      fringe(0.004, 15, 1.1);
      fringe(0.05, 13, 0.95);
      if (!c.torn()) for (const double s : {1, -1}) for (int i = 0; i < 7; i++) {
        const Pt at = onHead(c, lo - 0.05 - 0.058 * i, FRONT + s * lerp(0.93, 0.86, i / 6.0), 0.0085);
        ball(c.m(i == 6 ? "coins" : i % 3 == 1 ? "main" : "beads"), facing(at.p, at.n, (i == 6 ? 0.0078 : 0.0056) * hs), hd, {.rows = 4, .cols = 7});
      }
      // the veil: from under the cap down over the temples, the ears and all the hair, to the shoulder blades
      const auto wav = [](double a) { return 0.004 * abs(cos((180 - a) * DEG * 5)); };
      const double hem = c.d.chestY + (c.torn() ? 0.16 : 0.045);
      const bool ragged = c.ragged();
      curtain(c, "veil", {.a0 = 50, .top = 0.84, .bottom = [=](double a) { return hem + 0.13 * smoothstep(125, 60, a) + (ragged ? 0.016 * noise1(a * 0.21) : 0); }, .gap = [=](double a) { return (g + 0.004) / hs + 0.014 * smoothstep(55, 120, a) + wav(a) * smoothstep(50, 80, a); }, .thick = 0.0032, .gapTop = (g - 0.001) / hs, .join = 0.6, .hang = 0.34, .rows = 16, .cols = 48});
    },
  });
}

// ---- round the shoulders, on the back and at the girdle --------------------------------------------------

void bringCarried() {
  registerPart({
    .id = "stripedcloak",
    .slot = "cape",
    .filed = filed("medieval-sail mideast"),
    .label = "Striped wool cloak",
    .about = "A heavy square-cut cloak of camel hair and goat hair woven in broad stripes that run from the shoulder to the shin, a flat band worked in gold thread round the neck, tied across the breast with two tasselled cords: a blanket by night, a tent in the wind, and the way one tribe knows another from far off.",
    .walks = {"traveller", "gentry", "labourer", "learned", "guard", "townsfolk"},
    .channels = {
      {"main", {.label = "Wool", .color = "#e2d6ba"}},
      {"stripe", {.label = "Stripes", .color = "#4a3526"}},
      {"lining", {.label = "Lining", .color = "#a8926c"}},
      {"trim", embroidery("#dca24a", "Neck band & cords")},
    },
    .build = [](Ctx& c) {
      CloakSpec spec{.hemY = c.d.ankleY + (c.torn() ? 0.24 : 0.14), .hemW = 0.29, .folds = 3, .foldDepth = 0.026, .lean = 0.025, .cols = 30};
      if (c.ragged()) spec.hemFn = [](double a) { return 1 - 0.035 * noise1(a * 9 + 1); };
      const Cloak k = cloak(c, "main", "lining", spec);
      const auto skinOf = capeSkin(c);
      // three broad stripes and a narrow one beside each
      for (const auto& [a, w] : {V2{-0.76, 0.095}, V2{-0.26, 0.095}, V2{0.26, 0.095}, V2{0.76, 0.095}, V2{-0.51, 0.02}, V2{0, 0.02}, V2{0.51, 0.02}}) sheet(c.m("stripe"), c.n(30), w > 0.05 ? 7 : 2, [&, a = a, w = w](double u, double v, Vec3& out) { out = k.point(a + (u * 2 - 1) * w, lerp(0.004, 0.992, v), -0.0016); }, [&](const Vec3& p) { return skinOf(p.y); }, Vec3(0, 0, -1));
      const Tube& t = c.t.torso;
      for (const auto& [th, w] : {V2{BACK + 0.336, 0.125}, V2{BACK - 0.336, 0.125}, V2{BACK + 0.98, 0.125}, V2{BACK - 0.98, 0.125}, V2{0.17, 0.11}, V2{PI - 0.17, 0.11}, V2{FRONT + 0.78, 0.13}, V2{FRONT - 0.78, 0.13}, V2{FRONT + 0.26, 0.13}, V2{FRONT - 0.26, 0.13}}) {
        c.loft("stripe", t, {.from = k.edge, .to = t.m("neckBase", 0.004), .cols = 4, .steps = 5, .theta = V2{th - w, th + w}, .warp = [yoke = k.yoke](Vec3& p, double, double x, double tt) { p = yoke(tt, x, 0.0016); }, .tear = false});
      }
      // the band round the neck and down the front of the yoke
      c.loft("trim", t, {.from = t.m("neckBase", -0.02), .to = t.m("neckBase", 0.013), .cols = 36, .steps = 4, .warp = [yoke = k.yoke](Vec3& p, double f, double th, double tt) { p = yoke(tt, th, 0.002 + 0.0015 * sin(PI * f)); }, .tear = false});
      if (c.torn()) return;
      // the cords: tied in a bow, a tassel on each end
      const Vec3 at = k.yoke(k.edge(FRONT) + 0.004 / t.length, FRONT, 0.006), n = Vec3(0, 0.15, 1).normalize();
      const Skin& chest = c.rigid(Chest);
      ball(c.m("trim"), facing(at, n, {0.0085, 0.0075, 0.0065}), chest, {.rows = 4, .cols = 8});
      for (const double s : {1, -1}) {
        sweep(c.m("trim"), {at, at.clone().add(Vec3(s * 0.017, 0.009, 0.003)), at.clone().add(Vec3(s * 0.026, -0.004, 0.003)), at.clone().add(Vec3(s * 0.011, -0.007, 0.003)), at}, 0.0024, chest, {.cols = 5});
        const Vec3 e = on(t, t.tOf(at.y - 0.085 - 0.018 * s), FRONT - s * 0.13, k.gap - 0.004).p;
        sweep(c.m("trim"), {at, at.clone().lerp(e, 0.5).add(Vec3(0, 0, 0.002)), e}, 0.0024, chest, {.cols = 5});
        if (!c.ragged()) sweep(c.m("trim"), {e, e.clone().add(Vec3(0, -0.006, 0.001)), e.clone().add(Vec3(0, -0.034, 0))}, [](double f) { return 0.0036 + 0.0042 * smoothstep(0, 0.3, f); }, chest, {.cols = 7, .caps = true});
      }
    },
  });

  registerPart({
    .id = "rugroll",
    .slot = "back",
    .filed = filed("medieval-sail mideast"),
    .label = "Rolled carpets",
    .about = "Two knotted carpets rolled up tight and roped together across the back, a big red one and a small blue one, the pattern showing on the outside and the fringe hanging from both ends: a seller on the way to market, a pilgrim, somebody moving house.",
    .walks = {"traveller", "labourer", "townsfolk"},
    .channels = {
      {"main", {.label = "Carpet", .color = "#9a2f2a", .kind = "felt"}},
      {"border", embroidery("#d8a955", "Borders")},
      {"small", {.label = "Small carpet", .color = "#2f4f73", .kind = "felt"}},
      {"fringe", {.label = "Fringe", .color = "#e6dcc2"}},
      {"rope", {.label = "Rope", .color = "#b99b67"}},
      {"strap", {.label = "Strap", .color = "#4a2f1c", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = BRASS, .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle", 0.018);
      const double s = min(1.1, backScale(c));
      const Mat4 M = Mat4().makeTranslation(0, c.d.chestY - 0.02, -(back::stand(c) + 0.004)).multiply(xf({0, 0, 0}, {0, 180 * DEG, 0}, s));
      const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(M); };
      const auto roll = [&](const Str& ch, double y, double z, double r, double half, double lean, double seed) {
        const Mat4 R = xf({0, y, z}, {0, 0, 90 * DEG + lean}), spun = M.clone().multiply(R);
        const auto at = [&](double x, double a, double q) { return Vec3(cos(a) * q, x, sin(a) * q).applyMatrix4(R).applyMatrix4(M); };
        const auto tied = [&](Vec3& p) {
          const double f = 1 - 0.1 * exp(-pow((abs(p.y) - half * 0.5) / 0.012, 2));
          p.x *= f, p.z *= f;
        };
        lathe(c.m(ch), {{r * 0.6, -half + 0.006}, {r * 0.94, -half}, {r, -half + 0.008}, {r * 1.02, 0}, {r, half - 0.008}, {r * 0.94, half}, {r * 0.6, half - 0.006}}, spun, chest, {.cols = 26, .warp = tied});
        // borders near both ends and a row of figures between them
        for (const double e : {1, -1}) {
          lathe(c.m("border"), {{r * 1.006, e * half * 0.68 - 0.012}, {r * 1.03, e * half * 0.68 - 0.011}, {r * 1.03, e * half * 0.68 + 0.011}, {r * 1.006, e * half * 0.68 + 0.012}}, spun, chest, {.cols = 26});
          List<V2> end{{0, e * (half - 0.0072)}, {r * 0.7, e * (half - 0.0068)}};
          if (e > 0) std::swap(end[0], end[1]);
          lathe(c.m("ink"), end, spun, chest, {.cols = 14});
          List<Vec3> spiral;
          for (int i = 0; i < 26; i++) spiral.push_back(at(e * (half - 0.003), (i / 25.0) * TAU * 2.2 + seed, r * (0.12 + 0.72 * (i / 25.0))));
          sweep(c.m(ch), spiral, 0.0052 * s, chest, {.cols = 5});
          if (c.torn()) continue;
          for (int i = 0; i < 11; i++) {
            if (c.ragged() && i % 3 == 0) continue;
            const double a = (i / 11.0) * TAU + seed;
            const Vec3 p = at(e * half, a, r * 0.9), q = p.clone().add(Vec3(-e * 0.02 * s, -0.008, 0)), w = q.clone().add(Vec3(-e * 0.008 * s, -0.024 * s, 0));
            sweep(c.m("fringe"), {p, q, w}, [&](double f) { return (0.0026 + 0.0012 * f) * s; }, chest, {.cols = 4, .caps = true});
          }
        }
        for (int i = 0; i < 6; i++) {
          const double a = (i / 6.0) * TAU + 0.3;
          for (const double x : {-half * 0.26, half * 0.26, 0.0}) {
            const Vec3 p = at(x, a + (x != 0 ? 0 : 0.52), r * 1.012), n = p.clone().sub(at(x, a, 0)).normalize();
            ball(c.m("border"), facing(p, n, {0.0135 * s, 0.0135 * s, 0.003 * s}, x != 0 ? 0.785 : 0), chest, {.rows = 2, .cols = 4});
          }
        }
      };
      roll("main", 0.02, 0.078, 0.069, 0.245, 0.06, 1);
      roll("small", 0.128, 0.062, 0.045, 0.19, -0.05, 4);
      for (const double x : {0.115, -0.115}) {
        if (c.torn() && x > 0) continue;
        // the rope round both, by height and depth
        List<Vec3> rope;
        for (const auto& [y, z] : {V2{0.172, 0.055}, V2{0.165, 0.09}, V2{0.12, 0.112}, V2{0.075, 0.13}, V2{0.03, 0.15}, V2{-0.022, 0.138}, V2{-0.048, 0.1}, V2{-0.05, 0.06}, V2{-0.03, 0.02}, V2{0.02, 0.004}, V2{0.11, 0.012}, V2{0.155, 0.026}}) rope.push_back(P(x + (x > 0 ? 1 : -1) * 0.002 * sin(y * 40), y - 0.06 * x, z));
        sweep(c.m("rope"), rope, [&](double f) { return (0.0052 + 0.0007 * sin(f * 240)) * s; }, chest, {.closed = true, .cols = 6});
        for (const double dx : {-0.009, 0.008}) sweep(c.m("rope"), {P(x, 0.05 - 0.06 * x, 0.148), P(x + dx, 0.028 - 0.06 * x, 0.157), P(x + dx * 1.8, -0.006 - 0.06 * x, 0.152)}, 0.0035 * s, chest, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "girdledagger",
    .slot = "hip",
    .filed = filed("medieval-sail mideast"),
    .label = "Curved dagger in a worked belt",
    .about = "A broad belt sewn with silver thread and, upright in the front of it, a dagger in a sheath bent like a hook, the hilt of horn with two silver studs: every grown man of the mountain towns wears one, and nearly every one of them only cuts melons with it.",
    .walks = {"townsfolk", "guard", "rogue", "traveller", "gentry", "labourer"},
    .keeps = {{"hipR", "dagger"}},
    .channels = {
      {"strap", {.label = "Belt", .color = "#5a3a22", .kind = "leather"}},
      {"trim", embroidery("#c8c4b4", "Silver thread")},
      {"sheath", {.label = "Sheath", .color = "#3f5a45", .kind = "leather"}},
      {"metal", {.label = "Fittings", .color = "#c3c6c8", .kind = "metal"}},
      {"blade", {.label = "Blade", .color = "#aab0b5", .kind = "metal"}},
      {"grip", {.label = "Hilt", .color = "#4a3426", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.004);
      const Skin& hips = c.rigid(Hips);
      const double th = FRONT + 0.5;
      // a panel of silver thread across the front of the belt
      List<Vec3> pts;
      for (const double a : spread(FRONT - 0.72, FRONT + 0.98, 18)) pts.push_back(at(a, 0.0032).p);
      sweep(c.m("trim"), pts, Girth(0.0145, 0.0022), [&](const Vec3& p) { return hipSkin(c, p); }, {.cols = 6, .caps = true, .up = Y});
      const Pt top = hung(c, at, th, 0.012, 0.011);
      const Vec3 out = top.n, side = Vec3().crossVectors(Y, out).normalize();  // (to the character's left as it faces the front)
      // the sheath: straight down, then round to the right and up in a hook
      const auto curve = [&](double f, double w = 0, double o = 0) {
        const double a = 1.9 * pow(smoothstep(0.35, 1, f), 1.2), s = f * 0.15;
        const Vec3 q = top.p.clone().addScaledVector(Y, -(s - 0.045 * pow(smoothstep(0.35, 1, f), 2) * 1.6)).addScaledVector(side, -0.062 * pow(smoothstep(0.3, 1, f), 1.5)).addScaledVector(out, o + 0.004 * f);
        return overSkirts(c, q, 0.0085 + o).addScaledVector(side, w * cos(a)).addScaledVector(Y, -w * sin(a));
      };
      List<Vec3> sheath;
      for (const double f : spread(c.torn() || !c.home("hipR") ? 0.04 : 0, 1, 12)) sheath.push_back(curve(f));
      sweep(c.m("sheath"), sheath, [](double f) { return Girth(0.0078 * (1 - 0.3 * f), 0.0185 * (1 - 0.42 * f)); }, hips, {.cols = 10, .caps = true, .up = out});
      if (!c.ragged()) for (const double f : {0.1, 0.46, 0.66}) sweep(c.m("metal"), {curve(f - 0.035), curve(f + 0.035)}, Girth(0.0096 * (1 - 0.3 * f), 0.0198 * (1 - 0.42 * f)), hips, {.cols = 10, .caps = true, .up = out});
      ball(c.m("metal"), facing(curve(1), side, {0.0085, 0.0085, 0.0085}), hips, {.rows = 5, .cols = 8});
      // the hilt: waisted in the middle, broad at the head
      const auto P = [&](double y, double w = 0, double o = 0) { return top.p.clone().addScaledVector(Y, y).addScaledVector(side, w).addScaledVector(out, o); };
      Fn<void(const Mat4&)> dagger;
      if (!c.torn()) dagger = [&] {
        sweep(c.m("grip"), {P(0.002), P(0.022), P(0.05), P(0.078), P(0.1)}, [](double f) { return Girth(0.0205 - 0.011 * sin(PI * min(1, f * 1.02)) + 0.002 * f, 0.0085); }, hips, {.cols = 9, .caps = true, .up = side});
        for (const double y : {0.012, 0.09}) for (const double x : {-0.009, 0.009}) ball(c.m("metal"), facing(P(y, x, 0.0082), out, {0.0046, 0.0046, 0.003}), hips, {.rows = 3, .cols = 7});
        sweep(c.m("metal"), {P(-0.002), P(0.006)}, Girth(0.0215, 0.0098), hips, {.cols = 9, .caps = true, .up = side});
        if (!c.alone.empty()) for (const double o : {1, -1}) sheet(c.m("blade"), 2, 12, [&](double u, double v, Vec3& p) {
          const double f = u * 0.93;
          p = curve(f, (v * 2 - 1) * 0.0155 * (1 - 0.35 * f) * (1 - pow(f, 5)), o * 0.0022 * (1 - abs(v * 2 - 1)));
        }, [&] { return hips; }, out.clone().multiplyScalar(o));
      };
      c.keep("hipR", {.bone = Hips, .at = P(0.05), .y = Vec3(0, -1, 0), .z = side.clone().negate(), .pull = {0, -0.15, 0}}, dagger);
      hanger(c, "strap", at, th, 0.012);
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& CARAVAN_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has shut the gate at sunset for nineteen years; nobody has ever been one minute late twice
    {"Gatecaptain", {
      .build = "athletic",
      .features = "hawk",
      .body = {{"height", 1.84}, {"shoulders", 1.08}, {"chest", 1.08}, {"arms", 1.08}},
      .colors = {{"skin", "#a8714a"}, {"hair", "#1c1512"}, {"eyes", "#4a3018"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "full"},
        {"hat", "spikehelm"},
        {"top", "mirrormail"},
        {"bottom", dyed("salwar", {{"main", "#2f4a5c"}})},
        {"boots", "curlboots"},
        {"gloves", "bracers"},
        {"hip", dyed("scabbard", {{"scabbard", "#3f2a4a"}, {"metal", "#c9a14a"}})},
      },
    }},
    // the coins are her own, and she can tell by ear if one is missing
    {"Sanddancer", {
      .build = "athletic",
      .frame = "feminine",
      .features = "heart",
      .body = {{"height", 1.67}},
      .colors = {{"skin", "#c08a5e"}, {"hair", "#1a1210"}, {"eyes", "#3a5a3a"}, {"mouth", "#a8424a"}},
      .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
      .parts = {
        {"hair", "long"},
        {"hat", dyed("coincap", {{"veil", "#e8d3a8"}})},
        {"top", "coindress"},
        {"bottom", dyed("salwar", {{"main", "#e8c86a"}, {"band", "#a3263c"}})},
        {"boots", dyed("curlslippers", {{"main", "#2f6f74"}, {"tuft", "#a3263c"}})},
        {"ears", "hoop"},
      },
    }},
    // stops every night where the prince is about to open the door
    {"Storyteller", {
      .age = "elder",
      .build = "slight",
      .features = "long",
      .body = {{"height", 1.74}},
      .colors = {{"skin", "#b98a64"}, {"hair", "#e2ded4"}, {"eyes", "#4a3a20"}},
      .face = {.mouth = "smile", .brows = "thick", .lines = "heavy"},
      .parts = {
        {"hair", "balding"},
        {"beard", "long"},
        {"hat", dyed("turban", {{"main", "#e9e2cf"}, {"cap", "#7a2c30"}, {"jewel", "#2f5f66"}})},
        {"top", "stripedgown"},
        {"bottom", "salwar"},
        {"boots", "curlslippers"},
      },
    }},
    // forty days out and forty back, and never once the shorter way
    {"Roadmaster", {
      .build = "heavy",
      .features = "broad",
      .body = {{"height", 1.77}},
      .colors = {{"skin", "#9c6a45"}, {"hair", "#2a1d16"}, {"eyes", "#3a2818"}},
      .face = {.mouth = "smile", .brows = "thick", .eyes = "narrow", .stubble = "heavy", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", "keffiyeh"},
        {"top", dyed("thawb", {{"main", "#c9b48c"}})},
        {"bottom", "shinbreeches"},
        {"boots", dyed("curlboots", {{"main", "#8a5a34"}, {"trim", "#3a2a1c"}})},
        {"cape", "stripedcloak"},
        {"hip", "girdledagger"},
      },
      .condition = "worn",
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_caravan() {
  parts::bringTops();
  parts::bringBreeches();
  parts::bringShoes();
  parts::bringHats();
  parts::bringCarried();
}
}  // namespace fx
