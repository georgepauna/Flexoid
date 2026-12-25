#include "firstcities.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "beards.h"
#include "boots.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "tops.h"

/**
 * The first cities, on the two rivers and in the hills round them: mud brick, bronze, sheep. Everything here has a
 * fringe. Cloth is finished with it, a person's own is as good as a signature (they press it into the clay), and the
 * oldest dress of all, the fleece, is nothing else. Beards are curled with hot irons and cut square. (The wrapped robe,
 * the turban and the veil are older parts, shared with their neighbours; the hook sword is in `nile.cpp`.)
 */
namespace fx::parts {

using gear::on;
using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
const ChannelDef BRONZE{.label = "Bronze", .color = "#b98542", .kind = "metal"}, GOLD{.label = "Gold", .color = "#d9ad45", .kind = "metal"}, FRINGE{.label = "Fringe", .color = "#e6d3a4", .kind = "braid"};
/** Beads and seals of blue stone, and of red. */
ChannelDef lapis(const char* label) { return {.label = label, .color = "#2a4f9a", .kind = "plastic"}; }
ChannelDef carnelian(const char* label) { return {.label = label, .color = "#b5432a", .kind = "plastic"}; }

/** `[one, ...more, ...last]`: what a part covers. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** The points of these places, for a sweep along them. */
template <class P> List<Vec3> points(const List<P>& of) {
  List<Vec3> l;
  for (const P& q : of) l.push_back(q.p);
  return l;
}
/** The weights of the place nearest to `f` of the way along them. */
template <class P> const Skin& skinAlong(const List<P>& of, double f) { return of[static_cast<int>(round(f * (static_cast<double>(of.size()) - 1)))].s; }

/** `n` angles from 0 on, all round. */
List<double> allRound(int n) { return spread(0, TAU * ((n - 1.0) / n), n); }

/** The gap of cloth that lies `more` over another, as a loft takes it. */
Off over(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
/** The same for what is drawn on it. */
Over above(const Fit& fit, double more) { return [=](double th, double tt) { return fit(th, tt) + more; }; }

/** A fringe along a skirt at `v` of its length: a braid, and under it threads side by side with a tooth of dark between. */
void fringed(Ctx& c, const Str& ch, const SkirtOpts& shape, double v, double len) {
  const double e = shape.extra;
  const SkirtOpts base = shape.with({.lip = 0, .sewn = nullptr});
  skirt(c, ch, base.with({.range = V2{v, v + 0.028}, .extra = e + 0.0034}));
  if (c.torn()) return;
  skirt(c, ch, base.with({.range = V2{v + 0.02, min(1, v + len)}, .extra = e + 0.0022, .lip = 0.003}));
  const int n = static_cast<int>(round(TAU / 0.13));
  List<double> dark;
  for (const double a : spread(0, TAU - TAU / n, n)) if (near(a + TAU / n / 2, FRONT, 0.05) == 0) dark.push_back(a + TAU / n / 2);
  skirtLines(c, "ink", base.with({.extra = e + 0.0022}), dark, {v + 0.032, min(0.995, v + len - 0.004)}, 0.0044);
}

/** `n` angles all round, as far from one another along the cloth as they can be (by equal angles what is sewn on thins out over a flat front); `shift` moves them on by a part of a step. */
List<double> evenly(int n, const Fn<Vec3(double th)>& at, double shift = 0) {
  constexpr int N = 72;
  Doubles sum{0};
  Vec3 last = at(FRONT);
  for (int i = 1; i <= N; i++) {
    const Vec3 q = at(FRONT + (double(i) / N) * TAU);
    sum.push_back(sum[i - 1] + q.distanceTo(last));
    last = q;
  }
  int k = 0;
  List<double> out;
  for (int i = 0; i < n; i++) {
    const double w = ((i + shift) / n) * sum[N];
    while (k < N - 1 && sum[k + 1] < w) k++;
    out.push_back(FRONT + ((k + (w - sum[k]) / (sum[k + 1] - sum[k])) / N) * TAU);
  }
  return out;
}
/** Every other row is moved on by half a step. */
double shifted(int row) { return row % 2 ? 0.5 : 0; }

/** A braid along a line drawn on a skirt, `v` of its length at an angle, with threads hanging from it `len` of the length long: for an edge that slants. Every point has the weights of the cloth under it. */
void edged(Ctx& c, const Sewn& at, const V2& theta, const Fn<double(double f)>& v, double len, int n, double lift = 0) {
  const auto th = [&](double f) { return lerp(theta[0], theta[1], f); };
  const auto low = [&](double f) { return min(0.995, v(f) + len * (c.ragged() && noise1(f * n * 0.7) > 0.3 ? 0.45 : 1)); };
  List<Stitch> braid;
  for (const double f : spread(0, 1, n + 1)) braid.push_back(at(th(f), v(f), lift + 0.0075));
  if (!c.torn()) {
    const auto thread = [&](double u, double k, double off) { return at(th(u), lerp(v(u), low(u), k), off); };
    sheet(c.m("fringe"), 5, n, [&](double u, double k, Vec3& q) { q.copy(thread(u, k, lift + 0.0036 + 0.002 * k).p); }, [&](const Vec3&, double u, double k) { return thread(u, k, 0).s; }, [](const Vec3& p) { return Vec3(p.x, 0, p.z); });
    for (int i = 1; i < n; i += n > 60 ? 2 : 1) {
      const double f = (i + 0.5) / n;
      List<Stitch> qs;
      for (const double k : {0.2, 0.6, 0.98}) qs.push_back(thread(f, k, lift + 0.0044 + 0.002 * k));
      sweep(c.m("ink"), points(qs), 0.0011, [&](const Vec3&, double k) { return skinAlong(qs, k); }, {.cols = 3});
    }
  }
  sweep(c.m("trim"), points(braid), Girth(0.0092, 0.003), [&](const Vec3&, double f) { return skinAlong(braid, f); }, {.cols = 6, .caps = true, .up = Y});
}

// ---- on the body -----------------------------------------------------------------------------------

void bringDress() {
  registerPart({
    .id = "tasseltunic",
    .slot = "top",
    .filed = filed("ancient mideast"),
    .label = "Long tunic with a tasselled hem",
    .about = "A close tunic of wool to the shin with short sleeves, little rosettes woven all over it, a band at every edge and a hem of tassels, held in by a broad belt with a narrow one over it: a clerk, a merchant, a guard at the gate, a musician; the plainer and shorter, the lower down the stairs.",
    .walks = {"townsfolk", "learned", "guard", "gentry", "labourer", "traveller", "performer", "rogue"},
    .tags = {"outer", "skirted", "halfsleeves"},
    .channels = {
      {"main", {.label = "Wool", .color = "#8a3a34"}},
      {"trim", {.label = "Woven bands", .color = "#d9b45a", .kind = "braid"}},
      {"fringe", FRINGE},
      {"belt", {.label = "Belt", .color = "#3f2a1e", .kind = "leather"}},
      {"metal", BRONZE},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.006, waist = t.m("waist", -0.015);
      const Fit fit = [=, ease = torsoEase(c)](double th, double tt) { return O + 0.4 * ease(th, tt); };
      const Line neck = neckline(c, 0.012);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, over(fit));
      bustLines(c, "ink", fit, {.under = false});
      c.loft("trim", t, {.from = [=](double th) { return neck(th) - 0.02 / L; }, .to = [=](double th) { return neck(th) + 0.001 / L; }, .cols = 48, .steps = 3, .offset = [=](double k, double th) { return fit(th, neck(th)) + 0.0012 + 0.0016 * sin(PI * k); }, .tear = false});
      const double end = arm.m("bicep", 0.02);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.003, .slack = 0.006, .folds = 0.002});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.022 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.0024);
        if (c.torn()) return;
        const Skin s = skinAt(tube, end);
        for (int i = 0; i < 16; i++) {
          if (c.ragged() && i % 4 == 1) continue;
          const double a = (i / 16.0) * TAU;
          const Pt q = on(tube, end, a, sl(a, end) + 0.001);
          sweep(c.m("fringe"), {q.p, q.p.clone().addScaledVector(Y, -0.02).addScaledVector(q.n, 0.002)}, [](double f) { return 0.0028 + 0.0016 * f; }, s, {.cols = 5, .caps = true});
        }
      });
      // rosettes: a disc in a ring, in rows that do not line up
      const auto rose = [&c](const Vec3& p, const Vec3& n, const Skin& s) { ball(c.m("trim"), facing(p, n, {0.0128, 0.0128, 0.0026}), s, {.rows = 3, .cols = 9}); };
      for (int r = 0; r < 4; r++) {
        const double y = lerp(waist + 0.05 / L, t.m("chest", 0.03), r / 3.0);
        int i = 0;
        for (const double a : evenly(10, [&](double th) { return t.pos(y, th); }, shifted(r))) {
          const int nth = i++;
          if (y > neck(a) - 0.035 / L || (c.ragged() && c.rand(r * 10 + nth) < 0.2)) continue;
          const Pt q = on(t, y, a, fit(a, y) + 0.0012);
          rose(q.p, q.n, skinAt(t, y));
        }
      }
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.5 : 0.3, .offset = O, .flare = 0.1, .pleats = 5, .pleatDepth = 0.006, .rows = 18, .cols = 64, .bloom = 0.004, .clear = 0.022, .seat = 0.07, .sewn = [=, &c](const Sewn& at) {
        for (int r = 0; r < 4; r++) {
          const double v = 0.14 + 0.165 * r;
          int i = 0;
          for (const double a : evenly(11, [&](double th) { return at(th, v).p; }, shifted(r))) {
            const int nth = i++;
            if (c.ragged() && c.rand(60 + r * 11 + nth) < 0.2) continue;
            const Stitch q = at(a, v, 0.0016);
            rose(q.p, q.n, q.s);
          }
        }
      }});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.8, 0.845}, .extra = 0.0014, .lip = 0, .sewn = nullptr}));
      fringed(c, "fringe", shape, 0.87, 0.125);
      // the broad belt, the narrow one on it
      c.loft("belt", t, {.from = waist - 0.03 / L, .to = waist + 0.032 / L, .cols = 48, .steps = 5, .offset = [=](double k, double th) { return fit(th, waist) + 0.001 + 0.0046 * pow(max(0, sin(PI * k)), 0.35); }});
      c.loft("trim", t, {.from = waist - 0.008 / L, .to = waist + 0.01 / L, .cols = 48, .steps = 3, .offset = [=](double k, double th) { return fit(th, waist) + 0.0056 + 0.0026 * sin(PI * k); }});
      const Pt b = on(t, waist, FRONT + 0.1, O + 0.0098);
      ball(c.m("metal"), facing(b.p, b.n, {0.0145, 0.0145, 0.004}), skinAt(t, waist), {.rows = 4, .cols = 11});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.015), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.01))); },
  });

  registerPart({
    .id = "fringedshawl",
    .slot = "top",
    .filed = filed("ancient mideast"),
    .label = "Great fringed shawl",
    .about = "A shawl of ten feet of heavy wool, dyed purple and fringed a hand deep all round, wound about the body from the ankle up so that the fringe climbs it in a spiral, and thrown over the left shoulder: a king, a governor, a rich widow. It takes a servant to put on and there is no hurrying in it, which is what it is for.",
    .walks = {"gentry", "learned"},
    .tags = {"outer", "skirted", "halfsleeves"},
    .channels = {{"main", {.label = "Shawl", .color = "#5a2f5f"}}, {"under", {.label = "Tunic", .color = "#e6dcc2"}}, {"trim", {.label = "Woven border", .color = "#d9ad45", .kind = "braid"}}, {"fringe", FRINGE}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, S = LAYER.top, O = LAYER.outer - 0.001, waist = t.m("waist", -0.01);
      const Line nk = neckline(c, 0.008);
      const Fit fit = [=](double th, double tt) { return O + 0.0016 * sin(th * 3 + tt * 34); };
      underBriefs(c, "under");
      bodice(c, "under", waist, nk, S);
      piping(c, "trim", t, [&](double f) { return V2{nk(f * TAU) - 0.002 / L, f * TAU}; }, S + 0.0006, 0.0034, 44, 5);
      const double end = arm.m("bicep", 0.04);
      const Fit sl = fitted(c, S, {.tight = 0.003, .slack = 0.005, .folds = 0.002});
      fittedSleeves(c, "under", end, sl, {.ink = "ink", .neck = nk});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.02 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.002); });
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.34 : 0.1, .offset = O, .flare = 0.1, .rows = 24, .cols = 66, .bloom = 0.004, .clear = 0.02, .seat = 0.07, .sewn = [&c](const Sewn& at) {
        // the border climbs it in a spiral, twice round, with its fringe
        const double step = TAU / c.n(66), a = round((FRONT + 1.1) / step) * step;
        edged(c, at, {a, a + 2 * TAU}, [](double f) { return 0.03 + 0.8 * f; }, 0.085, 2 * c.n(66), 0.003);
      }});
      skirt(c, "main", shape);
      fringed(c, "fringe", shape, 0.9, 0.095);
      // over the left shoulder
      const StrapLine st = strapLine(c, 0.13, 0.03, 0.02, 1, 0.05);
      const double low = t.m("chest", 0.0), high = t.m("collar", 0.0), mid = (high + low) / 2, amp = (high - low) / 2;
      const StrapLine top = oneStrap(st, [=](double th) { return mid + amp * cos(th); });
      bodice(c, "main", waist - 0.02 / L, top, over(fit), {}, 24, 72);
      const double half = 0.055 / L, m2 = t.m("waist", 0.1), a2 = (high - t.m("waist", -0.02)) / 2;
      const LoHi wrap = overLeft(st, [=](double th) { return m2 + a2 * cos(th) - half; }, [=](double th) { return m2 + a2 * cos(th) + half; });
      const Line lo = wrap.lo, hi = wrap.hi;
      const auto across = [=](double f) { return [=](double th) { return lerp(lo(th), hi(th), f); }; };
      c.loft("main", "torso", tops::overShoulder(c, over(fit, 0.0065), {.from = lo, .to = hi, .rows = 8, .cols = 72, .lipStart = 0.004, .lipEnd = 0.004}));
      c.loft("trim", "torso", tops::overShoulder(c, over(fit, 0.0078), {.from = across(0.02), .to = across(0.24), .rows = 2, .cols = 72}));
      if (!c.torn()) {
        c.loft("fringe", "torso", {.from = [=](double th) { return max(waist - 0.01 / L, lo(th) - 0.036 / L); }, .to = [=](double th) { return lo(th) + 0.004 / L; }, .rows = 2, .cols = 72, .theta = V2{FRONT - 0.75, FRONT + 1.0}, .offset = over(fit, 0.0052), .lipStart = 0.002});
        List<Stroke> threads;
        for (const double a : spread(FRONT - 0.7, FRONT + 0.95, 14)) threads.push_back({max(waist, lo(a) - 0.034 / L), lo(a) - 0.002 / L, a, a});
        strokes(c, "ink", "torso", above(fit, 0.0058), threads, {.width = 0.0016, .taper = false});
      }
      List<Stroke> folds;
      for (const auto& [a, b] : List<V2>{{FRONT - 0.9, FRONT + 0.3}, {FRONT + 0.2, FRONT + 1.15}, {BACK - 0.9, BACK + 0.9}}) folds.push_back({lerp(lo(a), hi(a), 0.6), lerp(lo(b), hi(b), 0.75), a, b});
      strokes(c, "ink", "torso", above(fit, 0.0072), folds, {.width = 0.0019, .n = 12});
      bustLines(c, "ink", fit, {.under = false});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.01), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.03))); },
  });

  registerPart({
    .id = "scalecoat",
    .slot = "top",
    .filed = filed("ancient mideast nile"),
    .label = "Coat of bronze scales",
    .about = "Eight hundred scales of bronze laced in rows onto a coat of leather, each lapping over two below it, with short scaled sleeves, over a wool shirt whose fringe shows at the knee, and a broad belt to take the weight off the shoulders: a chariot soldier, a king's own guard. It comes in at the shoulder and jingles like a purse.",
    .walks = {"guard"},
    .tags = {"outer", "skirted", "halfsleeves", "thicksleeves", "armor"},
    .channels = {
      {"main", {.label = "Scales", .color = BRONZE.color, .kind = BRONZE.kind}},
      {"lace", {.label = "Leather coat", .color = "#4a2f20", .kind = "leather"}},
      {"under", {.label = "Wool shirt", .color = "#7a3a34"}},
      {"fringe", FRINGE},
      {"belt", {.label = "Belt", .color = "#3a2519", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.02);
      const Fit fit = [=, ease = torsoEase(c)](double th, double tt) { return O + 0.5 * ease(th, tt); };
      const Line neck = neckline(c, 0.008);
      const auto gone = [&c](double i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.34 : 0.1); };
      underBriefs(c, "under");
      bodice(c, "lace", waist, neck, over(fit));
      piping(c, "lace", t, [&](double f) { return V2{neck(f * TAU) - 0.002 / L, f * TAU}; }, O + 0.001, 0.0056, 48, 6);
      const auto scale = [&c](const Vec3& p, const Vec3& n, const Skin& s) { ball(c.m("main"), facing(p, n.clone().addScaledVector(Y, 0.16).normalize(), {0.0205, 0.0265, 0.0036}), s, {.rows = 3, .cols = 9}); };
      const double rowH = 0.0335 / L, y1 = t.m("chest", 0.075);
      int r = 0;
      for (double y = waist + 0.03 / L; y < y1; y += rowH, r++) {
        int i = 0;
        for (const double a : evenly(27, [&](double th) { return t.pos(y, th); }, shifted(r))) {
          const int nth = i++;
          if (y > neck(a) - 0.028 / L || (y > t.m("chest", 0.0) && abs(cos(a)) > 0.86) || gone(r * 40 + nth)) continue;
          const Pt q = on(t, y, a, fit(a, y) + 0.0022);
          scale(q.p, q.n, skinAt(t, y));
        }
      }
      // the shirt's sleeves and, over them, the coat's
      const double end = arm.m("bicep", 0.0), e2 = arm.m("elbow", -0.02);
      const Fit us = fitted(c, LAYER.top - 0.001, {.tight = 0.003, .slack = 0.006, .folds = 0.003}), sl = fitted(c, O - 0.001, {.tight = 0.003, .slack = 0.002});
      fittedSleeves(c, "lace", end, sl, {.lip = 0.007, .neck = neck});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("under", tube, {.from = end - 0.03 / AL, .to = e2, .rows = 10, .offset = over(us), .lipEnd = 0.005});
        band(c, "fringe", tube, e2 - 0.018 / AL, e2 + 0.001 / AL, us(0, e2) + 0.0002, 0.002);
        for (int k = 0; k < 3; k++)
          for (int i = 0; i < 10; i++) {
            if (gone(500 + k * 14 + i + (sgn > 0 ? 60 : 0))) continue;
            const double a = ((i + shifted(k)) / 10) * TAU, y = end - (0.01 + 0.032 * k) / AL;
            if (k > 1 && sin(a) < -0.5) continue;
            const Pt q = on(tube, y, a, sl(a, y) + 0.0022);
            ball(c.m("main"), facing(q.p, q.n, {0.0198, 0.0245, 0.0036}), skinAt(tube, y), {.rows = 3, .cols = 9});
          }
      });
      const SkirtOpts shirt = hipLength({.top = t.sOf(waist), .hem = c.torn() ? 0.64 : 0.5, .offset = O - 0.004, .flare = 0.13, .pleats = 6, .pleatDepth = 0.006, .rows = 14, .cols = 60, .bloom = 0.004, .clear = 0.024});
      skirt(c, "under", shirt);
      fringed(c, "fringe", shirt, 0.88, 0.115);
      skirt(c, "lace", shirt.with({.hem = c.d.hipY - (c.torn() ? 0.1 : 0.21), .offset = O, .pleats = 0, .rows = 10, .cols = 56, .extra = 0.004, .sewn = [=](const Sewn& at) {
        for (int k = 0; k < 5; k++) {
          const double v = 0.24 + 0.165 * k;
          int i = 0;
          for (const double a : evenly(32, [&](double th) { return at(th, v).p; }, shifted(k))) {
            if (gone(700 + k * 40 + i++)) continue;
            const Stitch q = at(a, v, 0.003);
            scale(q.p, q.n, q.s);
          }
        }
      }}));
      c.loft("belt", t, {.from = waist - 0.036 / L, .to = waist + 0.036 / L, .cols = 48, .steps = 5, .offset = [=](double k, double th) { return fit(th, waist) + 0.003 + 0.0058 * pow(max(0, sin(PI * k)), 0.35); }});
      for (const double h : {-0.022, 0.022}) piping(c, "main", t, [&](double f) { return V2{waist + h / L, f * TAU}; }, [&](double th) { return fit(th, waist) + 0.0078; }, 0.0028, 44, 5);
      for (int i = 0; i < 12; i++) {
        if (gone(990 + i)) continue;
        const double a = FRONT + ((i + 0.5) / 12) * TAU;
        const Pt q = on(t, waist, a, fit(a, waist) + 0.0092);
        ball(c.m("main"), facing(q.p, q.n, {0.0098, 0.0098, 0.003}), skinAt(t, waist), {.rows = 3, .cols = 9});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", -0.03))); },
  });

  registerPart({
    .id = "flouncedgown",
    .slot = "top",
    .filed = filed("ancient mideast"),
    .label = "Flounced gown",
    .about = "A gown to the ankle made of one flounce under another from the breast down, each a hand deep and pleated, leaving the right shoulder bare, with a gold band along its upper edge: a priestess, a queen, the goddess in the painting over both of them.",
    .walks = {"gentry", "learned", "performer", "townsfolk", "labourer", "traveller"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", {.label = "Wool", .color = "#e6d6b0"}}, {"second", {.label = "Every other flounce", .color = "#c9704a"}}, {"trim", {.label = "Gold band", .color = "#d9ad45", .kind = "braid"}}, {"ink", {.label = "Pleats", .color = INK.color, .kind = INK.kind}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.001, waist = t.m("waist", -0.01);
      const StrapLine st = strapLine(c, 0.13, 0.03, 0.02, 1, 0.044);
      const double low = t.m("chest", 0.045), high = t.m("collar", 0.0), mid = (high + low) / 2, amp = (high - low) / 2;
      const Line edge = [=](double th) { return mid + amp * cos(th); };
      underBriefs(c, "main");
      bodice(c, "main", waist, oneStrap(st, edge), O, {}, 26, 72);
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      // the gold band along the slant, over the left shoulder
      const double w = 0.02 / L;
      const LoHi gold = overLeft(st, [=](double th) { return edge(th) - w; }, edge);
      c.loft("trim", "torso", tops::overShoulder(c, O + 0.0026, {.from = gold.lo, .to = gold.hi, .rows = 3, .cols = 72, .lipEnd = 0.002}));
      // two flounces on the body, seven on the skirt
      const auto drape = [&](const char* ch, double y0, double y1, double e) {
        c.loft(ch, t, {.from = [=](double th) { return y0 - (0.004 * sin(th * 24)) / L; }, .to = y1, .cols = 96, .steps = 4, .offset = [=](double k, double th) { return O + 0.0015 + e * (1 - k) + 0.003 * sin(th * 24) * (1 - k); }, .lipStart = 0.003, .tear = false});
      };
      const double y0 = waist - 0.004 / L, y1 = t.m("waist", 0.075), y2 = t.m("chest", -0.055);
      drape("second", y1, y2, 0.0105);
      drape("main", y0, y1 + 0.022 / L, 0.0115);
      for (const auto& [from, to] : List<V2>{{y1, y2}, {y0, y1}}) {
        List<Stroke> pleats;
        for (const double a : allRound(24)) pleats.push_back({from + 0.004 / L, lerp(from, to, 0.75), a, a});
        strokes(c, "ink", t, [=, from = from, to = to](double th, double tt) { return O + 0.0024 + 0.0115 * (1 - (tt - from) / (to - from)) + 0.002 * sin(th * 24); }, pleats, {.width = 0.0014, .taper = false});
      }
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.36 : 0.08, .offset = O, .flare = 0.2, .pleats = 24, .pleatDepth = 0.004, .rows = 24, .cols = 96, .bloom = 0.004, .clear = 0.022, .seat = 0.08});
      skirt(c, "main", shape);
      List<double> pleats;
      for (const double a : pleatLines(shape)) if (near(a, FRONT, 0.13) == 0 && near(a, BACK, 0.13) == 0) pleats.push_back(a);
      const int N = 7, S = 3;
      for (int i = N - 1; i >= 0; i--) {
        const double v0 = double(i) / N, v1 = (i + 1.12) / N;
        for (int k = 0; k < S; k++) skirt(c, i % 2 ? "main" : "second", shape.with({.range = V2{lerp(v0, v1, double(k) / S), min(1, lerp(v0, v1, (k + 1.0) / S) + 0.004)}, .extra = 0.003 + 0.0042 * (k + 1), .lip = k == S - 1 ? 0.004 : 0}));
        skirtLines(c, "ink", shape.with({.extra = 0.0125}), pleats, {lerp(v0, v1, 0.34), min(0.995, lerp(v0, v1, 0.96))}, 0.0036);
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.01), c.t.torso.m("chest", 0.02)), underBriefsCovers(c)); },
  });
}

// ---- legs and feet --------------------------------------------------------------------------------

const BootSpec HEEL{.off = 0.0024, .top = 0, .sole = 0.013, .margin = 0.0035, .crisp = 0.24, .toe = Toe::Round};
const BootSpec LACED{.off = 0.0062, .top = 0.24, .topFn = [](double th) { return 0.012 * near(th, FRONT, 1); }, .fit = SHAFT, .throat = 0.03, .sole = 0.012, .margin = 0.003, .crisp = 0.4, .toe = Toe::Round};

void bringLegs() {
  registerPart({
    .id = "fleeceskirt",
    .slot = "bottom",
    .filed = filed("prehistoric | ancient mideast"),
    .label = "Skirt of fleece",
    .about = "A sheepskin with the wool outside, wound round the hips and combed into long locks that hang in rows like the feathers of a bird, a rolled girdle to hold it: the first thing anybody wore in the first town there was, and priests went on wearing it two thousand years after everyone else had cloth.",
    .walks = {"gentry", "learned", "labourer", "performer", "guard", "townsfolk"},
    .channels = {{"main", {.label = "Fleece", .color = "#cfc09c", .kind = "fur"}}, {"lock", {.label = "Locks", .color = "#ece2ca", .kind = "fur"}}, {"girdle", {.label = "Girdle", .color = "#a8703a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.003, top = t.m("belt", 0.04);
      const bool slip = c.has("top", "skirted");
      underBriefs(c, "main");
      const double waist = t.sOf(top), hem = c.torn() ? 0.54 : 0.36;
      skirt(c, "main", ownThigh({.top = waist, .hem = hem, .offset = B, .flare = slip ? 0.08 : 0.22, .rows = 18, .cols = 66, .bloom = 0.01, .clear = 0.024, .seat = 0.07, .sewn = [=, &c](const Sewn& at) {
        // the locks: a leaf each, thick in the middle, in rows that lap
        const int rows = 5;
        for (int r = rows - 1; r >= 0; r--) {
          List<double> places = evenly(20, [&](double th) { return at(th, (r + 0.5) / rows).p; }, shifted(r));
          for (const double d : r % 2 ? List<double>{-0.36, 0, 0.36} : List<double>{-0.18, 0.18}) places.push_back(FRONT + d);
          const double v0 = 0.01 + (0.93 * r) / rows, len = 1.42 / rows, e = slip ? 0.0015 : 0.004, wide = lerp(0.023, 0.031, r / (rows - 1.0));
          for (int i = 0; i < static_cast<int>(places.size()); i++) {
            if (c.ragged() && c.rand(r * 30 + i) < (c.torn() ? 0.36 : 0.14)) continue;
            const double a = places[i];
            List<Stitch> qs;
            for (const double f : spread(0, 1, 6)) qs.push_back(at(a + 0.05 * sin(f * 3 + i * 2.1 + r) * f, min(1, v0 + len * f), e + (slip ? 0.002 : 0.008) * f));
            if (v0 + len > 1) qs[5].p.y -= (v0 + len - 1) * (waist - hem) * 0.6;
            sweep(c.m("lock"), points(qs), [&](double f) {
              const double w = pow(max(0, sin(PI * lerp(0.2, 0.985, f))), 0.75);
              return Girth(wide * w, (slip ? 0.0024 : 0.0062) * w);
            }, [&](const Vec3&, double f) { return skinAlong(qs, f); }, {.cols = 7, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
          }
        }
      }}));
      if (c.has("belt")) return;
      const double fat = slip ? 0.005 : 0.013, lo = top - 0.026 / L, hi = top + 0.014 / L;
      c.loft("girdle", t, {.from = lo, .to = hi, .cols = 44, .steps = 6, .offset = [=](double k, double th) { return B + 0.003 + fat * sqrt(max(0, sin(PI * k))) + 0.001 * sin(th * 16 + k * 6); }});
      if (slip) return;
      List<Stroke> twist;
      for (const double a : allRound(16)) twist.push_back({lo + 0.006 / L, hi - 0.006 / L, a, a + 0.16});
      strokes(c, "ink", t, B + 0.004 + fat, twist, {.width = 0.0018});
    },
    .covers = [](Ctx& c) { return underBriefsCovers(c); },
  });

  registerPart({
    .id = "fringekilt",
    .slot = "bottom",
    .filed = filed("ancient mideast"),
    .label = "Kilt with a fringed edge",
    .about = "A length of wool wrapped round the hips to the knee with its fringed edge coming down slantwise across the front, two bands woven in above the hem, a knotted cord for a belt: porters, potters, archers, thieves, and gentlemen in the hot months.",
    .walks = {"labourer", "rogue", "guard", "traveller", "townsfolk", "performer", "gentry", "learned"},
    .channels = {{"main", {.label = "Wool", .color = "#b08a5a"}}, {"trim", {.label = "Woven bands", .color = "#7a2f2a", .kind = "braid"}}, {"fringe", FRINGE}, {"cord", {.label = "Cord", .color = "#5a3a24"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.002, top = t.m("belt", 0.04);
      const bool slip = c.has("top", "skirted");
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.62 : 0.47, .offset = B, .flare = slip ? 0.05 : 0.15, .pleats = 5, .pleatDepth = slip ? 0.003 : 0.009, .rows = 14, .cols = 62, .bloom = 0.005, .clear = 0.022, .seat = 0.07, .sewn = [=, &c](const Sewn& at) {
        if (!slip) edged(c, at, {FRONT + 0.52, FRONT - 0.5}, [](double f) { return 0.03 + 0.8 * f; }, 0.12, 18, 0.001);
      }});
      skirt(c, "main", shape);
      for (const double v : {0.68, 0.77}) skirt(c, "trim", shape.with({.range = V2{v, v + 0.035}, .extra = 0.0012, .lip = 0}));
      fringed(c, "fringe", shape, 0.86, 0.135);
      if (slip) {
        band(c, "cord", "torso", top - 0.016 / L, top + 0.004 / L, B + 0.001, 0.003);
        return;
      }
      List<double> pleats;
      for (const double a : pleatLines(shape)) if (near(a, FRONT, 0.6) == 0) pleats.push_back(a);
      skirtLines(c, "ink", shape, pleats, {0.08, 0.64}, 0.006);
      if (c.has("belt")) return;
      // two strands twisted, a knot, and its ends
      for (const double s : {0, 1}) piping(c, "cord", t, [&](double f) { return V2{top + (-0.006 + 0.004 * sin(f * TAU * 20 + s * PI)) / L, f * TAU}; }, [&](double th) { return B + 0.0065 + 0.003 * cos(th * 20 + s * PI); }, 0.0056, 80, 5);
      const Pt k = on(t, top - 0.006 / L, FRONT - 0.6, B + 0.013);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("cord"), facing(k.p, k.n, {0.015, 0.014, 0.0105}), hips, {.rows = 5, .cols = 9});
      for (const auto& [da, len] : List<V2>{{0.06, 0.14}, {-0.05, 0.18}}) {
        const Vec3 e = onSkirt(c, shape, FRONT - 0.6 + da * 1.5, k.p.y - len, 0.01).p;
        sweep(c.m("cord"), {k.p, onSkirt(c, shape, FRONT - 0.6 + da, k.p.y - len * 0.5, 0.01).p, e}, 0.0044, hips, {.cols = 6, .caps = true});
        sweep(c.m("fringe"), {e.clone().addScaledVector(Y, 0.006), e.clone().addScaledVector(Y, -0.03)}, [](double f) { return 0.0062 + 0.0035 * f; }, hips, {.cols = 7, .caps = true});
      }
    },
    .covers = [](Ctx& c) { return underBriefsCovers(c); },
  });

  registerPart({
    .id = "heelsandals",
    .slot = "boots",
    .filed = filed("ancient mideast"),
    .label = "Sandals with a closed heel",
    .about = "A sole with a cup of leather round the heel, dyed in two colours, laced to the foot by a cord that goes from side to side over the instep and round the great toe: what the kings wear on the walls, and what their porters wear under them.",
    .walks = {"townsfolk", "learned", "gentry", "guard", "labourer", "traveller", "performer", "rogue"},
    .channels = {{"main", {.label = "Heel cup", .color = "#8a3a2a", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#6a4a2c", .kind = "leather"}}, {"second", {.label = "Second colour", .color = "#2f4f7a", .kind = "leather"}}, {"cord", {.label = "Cord", .color = "#d9c08a"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, HEEL);
        const double H = HEEL.sole, k = sh.ft, toe = sgn > 0 ? 180 - 63 : 63;
        const Skin &hb = c.rigid(sh.footBone), &tb = c.rigid(side == Side::L ? LeftToes : RightToes);
        sole(sh, "sole");
        // the cup: a wall round the heel in two colours, highest behind
        const auto ring = [&](double h, double a) {
          const Vec3 dir(cos(a) * sgn, 0, -sin(a));
          return Pt{footEdge(sh, Vec3(c.d.hipX * sgn, max(h, 0.012), 0.0), dir).addScaledVector(dir, 0.0022), dir};
        };
        struct Wall { const char* ch; double y0, y1, e; };
        for (const Wall& w : {Wall{"main", H * 0.7, 0.036, 0.0014}, Wall{"second", 0.034, 0.062, 0}})
          for (const double o : {1, -1})
            sheet(c.m(w.ch), 4, 18, [&](double u, double v, Vec3& q) {
              const double a = lerp(-0.62, PI + 0.62, u), hi = w.y1 - 0.02 * pow(abs(2 * u - 1), 3) * (w.y1 > 0.05 ? 1 : 0.4);
              const Pt r = ring(lerp(w.y0, hi, v), a);
              q.copy(r.p).addScaledVector(r.n, w.e + (o > 0 ? 0.0024 : 0));
            }, [&] { return hb; }, Vec3(0, 0, -o));
        List<Vec3> edge;
        const List<double> turn = spread(-0.62, PI + 0.62, 16);
        for (int i = 0; i < 16; i++) edge.push_back(ring(0.061 - 0.02 * pow(abs((2 * i) / 15.0 - 1), 3), turn[i]).p.addScaledVector(ring(0.05, turn[i]).n, 0.0016));
        sweep(c.m("cord"), edge, 0.0028, hb, {.cols = 5, .caps = true});
        // the cord: three crossings, and round the great toe
        for (const auto& [z0, z1] : List<V2>{{0.036, 0.05}, {0.056, 0.05}, {0.056, 0.072}})
          if (!(c.torn() && z1 > 0.07)) seam(sh, "cord", [&, z0 = z0, z1 = z1](double f) { return V2{sh.fz(lerp(z0, z1, f)), lerp(6, 174, f) * DEG}; }, 0.0026, 0.0042 * k, 14);
        Vec3 post, n;
        sh.foot.surf(sh.fz(0.1285), toe * DEG, post, n);
        post.addScaledVector(n, 0.0036);
        sweep(c.m("cord"), {Vec3(post.x, H - 0.003, post.z), post}, 0.0038 * k, tb, {.cols = 6, .caps = true});
        seam(sh, "cord", [&](double f) { return V2{sh.fz(lerp(0.1285, 0.066, f)), lerp(toe, 90, pow(f, 1.4)) * DEG}; }, 0.0026, 0.004 * k, 12);
        seam(sh, "cord", [&](double f) { return V2{sh.fz(0.112 + 0.004 * sin(PI * f)), lerp(toe, sgn > 0 ? 176 : 4, f) * DEG}; }, 0.0024, 0.0036 * k, 8);
      });
    },
  });

  registerPart({
    .id = "lacedboots",
    .slot = "boots",
    .filed = filed("ancient mideast"),
    .label = "Laced campaign boots",
    .about = "Boots of ox hide to the middle of the shin, laced up the front over a tongue with twelve turns of cord and tied under the knee, two bands of a lighter hide sewn on for looks: the best thing the army ever gave anybody, taken off the dead first.",
    .walks = {"guard", "rogue", "traveller", "labourer"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Ox hide", .color = "#6a4228", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#3f281a", .kind = "leather"}},
      {"band", {.label = "Light bands", .color = "#b98a5a", .kind = "leather"}},
      {"lace", {.label = "Laces", .color = "#d9c08a"}},
      {"tongue", {.label = "Tongue", .color = "#8a5a38", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const double top = LACED.top;
        const Shoe sh = shoe(c, side, sgn, LACED);
        upper(sh, "main", 28);
        sole(sh, "sole");
        welt(sh, "band", 0.002);
        shaft(sh, "main");
        collar(sh, "band", 0.0036, 0.0006, 22);
        for (const double h : {0.06, 0.14}) shaftBand(sh, "band", h, h + 0.02, 0.0006, 0.002);
        // the tongue, with the lace crossing over it
        for (const double x : {-0.18, -0.06, 0.06, 0.18}) shaftSeam(sh, "tongue", [&](double f) { return V2{lerp(0.018, top - 0.012, f), FRONT + x}; }, 0.0012, 0.0056, 14);
        const double n = c.ragged() ? 6 : 9;
        for (int i = 0; i < n; i++) {
          if (c.torn() && i > 4) continue;
          const double y0 = lerp(0.024, top - 0.03, i / n), y1 = lerp(0.024, top - 0.03, (i + 1) / n);
          for (const double e : {1, -1}) shaftSeam(sh, "lace", [&](double f) { return V2{lerp(y0, y1, f), FRONT + e * lerp(-0.34, 0.34, f)}; }, 0.006, 0.0026, 6);
        }
        if (!c.torn()) shaftSeam(sh, "lace", [&](double f) { return V2{top - 0.018, f * TAU}; }, 0.0034, 0.0034, 28);
        seam(sh, "band", [&](double f) { return V2{sh.fz(0.118 + 0.008 * sin(PI * f)), lerp(8, 172, f) * DEG}; }, 0.0007, 0.0026, 14);
        shaftSeam(sh, "band", [&](double f) { return V2{lerp(top - 0.02, 0.02, f), BACK}; }, 0.0006, 0.0022, 12);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, LACED); },
  });
}

// ---- on the head -----------------------------------------------------------------------------------

void bringHeadgear() {
  registerPart({
    .id = "rollcap",
    .slot = "hat",
    .filed = filed("ancient mideast"),
    .label = "Cap with a rolled brim",
    .about = "A round cap of close-curled lambskin with its edge turned up into a brim as thick as a wrist: rulers of small cities wear it on their statues, and so does anybody who has once had his likeness made.",
    .walks = {"gentry", "learned", "townsfolk", "performer", "traveller"},
    .channels = {{"main", {.label = "Cap", .color = "#8a6a48", .kind = "fur"}}, {"brim", {.label = "Rolled brim", .color = "#6a4c32", .kind = "fur"}}, {"curl", {.label = "Curls", .color = "#a8845c", .kind = "fur"}}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -5});
      const auto at = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      lathe(c.m("main"), {{1.02, 0.03}, {1.04, 0.07}, {0.98, 0.112}, {0.82, 0.145}, {0.55, 0.168}, {0.25, 0.178}, {0, 0.18}}, m, hd, {.cols = 36});
      lathe(c.m("brim"), {{1.0, -0.006}, {1.1, -0.006}, {1.2, 0.008}, {1.245, 0.034}, {1.21, 0.062}, {1.1, 0.074}, {1.0, 0.07}}, m, hd, {.cols = 40});
      // snail curls, in rows
      const Vec3 mid = at(0, 0, 0.02);
      const double R = 0.0168 * hs;
      int i = 0;
      struct Row { double y, r; int n; };
      for (const auto& [y, r, n] : List<Row>{{0.012, 1.225, 25}, {0.042, 1.245, 25}, {0.07, 1.14, 23}, {0.092, 1.03, 21}, {0.122, 0.945, 19}, {0.148, 0.79, 15}, {0.166, 0.55, 10}, {0.177, 0.26, 5}})
        for (int k = 0; k < n; k++) {
          i++;
          if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.22)) continue;
          const double a = ((k + (i % 3) * 0.1 + (y > 0.04 ? 0.5 : 0)) / n) * TAU;
          const Vec3 p = at(r, a, y);
          ball(c.m("curl"), facing(p, p.clone().sub(mid).normalize(), {R, R * 0.96, R * 0.52}), hd, {.rows = 3, .cols = 9});
        }
    },
  });

  registerPart({
    .id = "conehelm",
    .slot = "hat",
    .filed = filed("ancient mideast"),
    .label = "Pointed bronze helmet",
    .about = "A tall cone of bronze beaten from one sheet, with two raised ribs that cross over the brow, flaps of leather and scales over the ears and a curtain of the same behind: a spearman of the line. The arrows of three empires have slid off it.",
    .walks = {"guard", "rogue"},
    .channels = {{"main", BRONZE}, {"trim", {.label = "Ribs & rim", .color = "#d9a95a", .kind = "metal"}}, {"flap", {.label = "Leather flaps", .color = "#5a3a24", .kind = "leather"}}, {"scale", {.label = "Scales", .color = "#a87838", .kind = "metal"}}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.014, g, {.tilt = -5});
      const List<V2> cone{{1.02, -0.008}, {1.07, 0.0}, {1.06, 0.045}, {0.97, 0.095}, {0.77, 0.15}, {0.5, 0.21}, {0.26, 0.268}, {0.1, 0.312}, {0.045, 0.335}, {0, 0.34}};
      const auto radius = [&](double y) {
        for (size_t i = 1; i + 1 < cone.size(); i++)
          if (y <= cone[i + 1][1]) return lerp(cone[i][0], cone[i + 1][0], (y - cone[i][1]) / (cone[i + 1][1] - cone[i][1]));
        return 0.0;
      };
      const bool ragged = c.ragged();
      const auto dent = [=](Vec3& p) {
        if (!ragged) return;
        const double k = near(atan2(p.z, p.x), 0.7, 0.5) * near(p.y, 0.09, 0.06);
        p.x *= 1 - 0.16 * k;
        p.z *= 1 - 0.16 * k;
      };
      const auto at = [&](double a, double y, double e) {
        const double r = radius(y) + e;
        Vec3 p(r * cos(a), y, r * sin(a));
        dent(p);
        return p.applyMatrix4(m);
      };
      lathe(c.m("main"), cone, m, hd, {.cols = 36, .warp = [=](Vec3& p, double, int) { dent(p); }});
      lathe(c.m("trim"), {{1.03, -0.012}, {1.095, -0.01}, {1.1, 0.01}, {1.076, 0.016}}, m, hd, {.cols = 40});
      // the ribs: up from the temples, crossing at the brow, round to the back
      for (const double s : {1, -1})
        for (const double h : {0.0, 0.02}) {
          List<Vec3> rib;
          for (const double f : spread(-0.35, 1, 14)) rib.push_back(at(FRONT + s * f * 2.4, 0.028 + h + 0.1 * pow(max(0, 1 - abs(f) / 0.75), 1.4), 0.008));
          sweep(c.m("trim"), rib, 0.0042 * hs, hd, {.cols = 6, .caps = true});
        }
      for (const double y : {0.15, 0.17}) {
        List<Vec3> ring;
        for (const double a : allRound(24)) ring.push_back(at(a, y, 0.006));
        sweep(c.m("trim"), ring, 0.0034 * hs, hd, {.closed = true, .cols = 5});
      }
      // flaps, with scales on them
      const Tube& head = c.t.head;
      const double y0 = line - 0.03, yl = head.sOf(y0 + 0.02), yc = head.sOf(head.m("chin")) + 0.014 * hs, nape = c.d.shoulderY + (c.torn() ? 0.08 : 0.05);
      curtain(c, "flap", {.a0 = 58, .top = y0, .bottom = [=](double a) { return a > 116 ? nape : lerp(yl, yc, pow(near(a * DEG, 82 * DEG, 0.52), 0.5)); }, .gap = (g + 0.009) / hs, .thick = 0.007, .hang = 0.12, .rows = 10, .cols = 84, .rigid = true});
      if (c.torn()) return;
      for (const double s : {1, -1})
        for (int r = 0; r < 4; r++)
          for (int i = 0; i < (r == 3 ? 2 : 3); i++) {
            if (c.ragged() && c.rand(r * 5 + i + (s > 0 ? 30 : 0)) < 0.25) continue;
            const double a = 70 + 11 * i + (r % 2 ? 5 : 0);
            const Pt q = onHead(c, lerp(y0 - 0.07, 0.2, r / 3.0), FRONT - s * a * DEG, (g + 0.0185) / hs + 0.004);
            ball(c.m("scale"), facing(q.p, q.n, {0.0118 * hs, 0.0155 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 8});
          }
    },
  });

  registerPart({
    .id = "flutedcrown",
    .slot = "hat",
    .filed = filed("ancient mideast"),
    .label = "Tall felt crown with a spike",
    .about = "A tall cap of white felt like a flowerpot upside down with a small cone standing on its top, three bands of gold rosettes round it and two fringed ribbons down the back: only one person in the world may wear it, and that person is the king of the world, it says so on the wall.",
    .walks = {"gentry"},
    .channels = {{"main", {.label = "Felt", .color = "#efe7d4", .kind = "felt"}}, {"band", {.label = "Bands", .color = "#a8322f"}}, {"gold", GOLD}, {"ribbon", {.label = "Ribbons", .color = "#a8322f"}}, {"fringe", FRINGE}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, sag = c.torn() ? 0.03 : 0;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -6});
      const auto radius = [](double y) { return lerp(1.045, 0.74, y / 0.205); };
      const auto lean = [=](Vec3& p) { p.z -= sag * 14 * pow(max(0, p.y) / 0.2, 2) * 0.05; };
      const auto at = [&](double a, double y, double e) {
        const double r = radius(y) + e;
        Vec3 p(r * cos(a), y, r * sin(a));
        lean(p);
        return p.applyMatrix4(m);
      };
      const LatheOpts leaning{.cols = 40, .warp = [=](Vec3& p, double, int) { lean(p); }};
      lathe(c.m("main"), {{1.02, -0.006}, {radius(0), 0.0}, {radius(0.1), 0.1}, {radius(0.2), 0.198}, {0.7, 0.207}, {0.4, 0.214}, {0.22, 0.22}, {0.16, 0.24}, {0.1, 0.268}, {0.035, 0.288}, {0, 0.29}}, m, hd, leaning);
      for (const auto& [y, h] : List<V2>{{0.004, 0.03}, {0.086, 0.022}, {0.17, 0.022}}) {
        lathe(c.m("band"), {{radius(y) + 0.004, y}, {radius(y) + 0.022, y + 0.004}, {radius(y + h) + 0.022, y + h - 0.004}, {radius(y + h) + 0.004, y + h}}, m, hd, leaning);
        for (int i = 0; i < 18; i++) {
          if (c.ragged() && c.rand(i + y * 900) < (c.torn() ? 0.5 : 0.2)) continue;
          const double a = (i / 18.0) * TAU + 0.05;
          ball(c.m("gold"), facing(at(a, y + h / 2, 0.024), Vec3(cos(a), 0, sin(a)), {0.0082 * hs, 0.0082 * hs, 0.0026 * hs}), hd, {.rows = 3, .cols = 8});
        }
      }
      // flutes between the bands
      for (int i = 0; i < 24; i++) {
        const double a = (i / 24.0) * TAU;
        for (const auto& [y0, y1] : List<V2>{{0.038, 0.082}, {0.112, 0.166}}) sweep(c.m("gold"), {at(a, y0, 0.004), at(a, y1, 0.004)}, 0.0015 * hs, hd, {.cols = 3});
      }
      if (c.ragged()) return;
      for (const double s : {1, -1}) {
        const Vec3 q = at(BACK + s * 0.1, 0.004, 0.02);
        const double y1 = c.d.shoulderY - 0.05;
        const Vec3 end(q.x + s * 0.02, y1, q.z - 0.04);
        sweep(c.m("ribbon"), {q, q + Vec3(s * 0.008, -0.05, -0.016), Vec3(q.x + s * 0.016, lerp(q.y, y1, 0.6), q.z - 0.03), end}, Girth(0.0125 * hs, 0.0018 * hs), hd, {.cols = 6, .caps = true, .up = X});
        for (const double x : {-0.008, 0.0, 0.008}) sweep(c.m("fringe"), {end + Vec3(x * hs, 0.002, 0), end + Vec3(x * hs, -0.028, 0)}, 0.0032 * hs, hd, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "leafdiadem",
    .slot = "hat",
    .filed = filed("ancient mideast"),
    .label = "Diadem of gold leaves",
    .about = "Gold leaves as thin as breath hung in rows on strings of blue and red beads across the brow and all round, ribbons of gold over the hair, and at the back a comb with three gold flowers on tall stems that tremble: she was buried in it, and forty people with her to hold the mirror.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Gold leaves", .color = GOLD.color, .kind = GOLD.kind}}, {"blue", lapis("Blue stone")}, {"red", carnelian("Red stone")}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.06, 0.05}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") + 0.01;
      const Skin& hd = c.rigid(Head);
      const auto at = [&](double t, double th, double e) { return onHead(c, t, th, (hairOffsetAt(c, t, th) + 0.002 + e) / hs); };
      const auto gone = [&](int i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.2); };
      for (int r = 0; r < 2; r++) {
        const double t = r ? t0 - 0.018 : t0 + 0.028;
        List<Vec3> string;
        for (const double a : allRound(36)) string.push_back(at(t, a, 0.0026).p);
        sweep(c.m("main"), string, 0.0024 * hs, hd, {.closed = true, .cols = 5});
        for (int i = 0; i < 26; i++) {
          if (gone(r * 60 + i)) continue;
          const Pt q = at(t, ((i + 0.5) / 26) * TAU, 0.0036);
          ball(c.m(i % 2 ? "blue" : "red"), facing(q.p, q.n, {0.0072 * hs, 0.0058 * hs, 0.0046 * hs}), hd, {.rows = 4, .cols = 7});
        }
        // the leaves hang from it
        for (int i = 0; i < 17; i++) {
          if (gone(r * 60 + 30 + i)) continue;
          const double a = FRONT + ((i + shifted(r)) / 17) * TAU;
          List<Vec3> leaf;
          for (const double f : {0.0, 0.4, 0.8, 1.0}) leaf.push_back(at(t - 0.012 - (r ? 0.082 : 0.075) * f, a, 0.0052 + 0.004 * sin(PI * f)).p);
          sweep(c.m("main"), leaf, [&](double f) { return Girth(0.0125 * hs * pow(max(0, sin(PI * lerp(0.16, 0.97, f))), 0.8), 0.0015 * hs); }, hd, {.cols = 6, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
        }
      }
      // ribbons over the hair, and the comb
      for (const double s : {1, -1}) {
        List<Vec3> ribbon;
        for (const double f : spread(0, 1, 12)) ribbon.push_back(at(lerp(t0 + 0.06, 0.93, sin(f * PI)), f < 0.5 ? FRONT + s * 0.5 : FRONT + PI - s * 0.5, 0.0034).p);
        sweep(c.m("main"), ribbon, Girth(0.0052 * hs, 0.0014 * hs), hd, {.cols = 5, .caps = true, .up = X});
      }
      if (c.torn()) return;
      const Vec3 root = at(0.74, BACK, 0.006).p;
      for (const auto& [x, h] : List<V2>{{-0.5, 0.115}, {0, 0.145}, {0.5, 0.115}}) {
        const Vec3 top = root + Vec3(x * 0.085 * hs, h * hs, -0.034 * hs), mid = root.clone().lerp(top, 0.5).add(Vec3(0, 0.004 * hs, -0.01 * hs));
        sweep(c.m("main"), {root, mid, top}, 0.0024 * hs, hd, {.cols = 5});
        for (int i = 0; i < 6; i++) {
          const double a = (i / 6.0) * TAU;
          ball(c.m("main"), facing(top.clone().addScaledVector(Vec3(cos(a), sin(a), 0), 0.0095 * hs), Vec3(cos(a) * 0.3, sin(a) * 0.3, 1).normalize(), {0.0068 * hs, 0.0068 * hs, 0.0022 * hs}), hd, {.rows = 3, .cols = 7});
        }
        ball(c.m("blue"), facing(top.clone().addScaledVector(Z, 0.002 * hs), Z, 0.0062 * hs), hd, {.rows = 4, .cols = 8});
      }
    },
  });

  registerPart({
    .id = "browcloth",
    .slot = "hat",
    .filed = filed("ancient mideast"),
    .label = "Cloth wound round the brow",
    .about = "A strip of striped wool wound twice round the head to keep the hair and the sweat off the face, tied at the back with its fringed ends hanging: brick carriers, boatmen, shepherds, and people who would rather not be recognised by their haircut.",
    .walks = {"labourer", "rogue", "traveller", "townsfolk", "performer", "guard"},
    .channels = {{"main", {.label = "Wool", .color = "#a8573a"}}, {"stripe", {.label = "Stripes", .color = "#e6d3a4"}}, {"fringe", FRINGE}, {"ink", INK}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.06, 0.05}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.02;
      const Skin& hd = c.rigid(Head);
      const auto hair = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.002; };
      for (const auto& [s, h] : List<V2>{{1, 0.0}, {-1, 0.0024}}) {
        const Line lo = [=, s = s](double th) { return t0 - 0.03 + s * 0.014 * cos(th); }, hi = [=, s = s](double th) { return t0 + 0.04 + s * 0.014 * cos(th); };
        c.loft("main", "head", {.from = lo, .to = hi, .cols = 44, .steps = 5, .offset = [=, h = h](double k, double th, double t) { return hair(th, t) + h + 0.0052 * hs * sqrt(max(0, sin(PI * k))); }});
        if (s > 0 || c.ragged()) continue;
        for (const double f : {0.28, 0.64}) c.loft("stripe", "head", {.from = [=](double th) { return lerp(lo(th), hi(th), f); }, .to = [=](double th) { return lerp(lo(th), hi(th), f + 0.11); }, .cols = 44, .steps = 2, .offset = [=, h = h](double, double th, double t) { return hair(th, t) + h + 0.0078 * hs; }});
      }
      // the knot and its ends
      const Pt k = onHead(c, t0 + 0.005, BACK, (hair(BACK, t0) + 0.01) / hs);
      ball(c.m("main"), facing(k.p, k.n, {0.0165 * hs, 0.0145 * hs, 0.011 * hs}), hd, {.rows = 5, .cols = 9});
      for (const auto& [s, l] : List<V2>{{1, 0.105}, {-1, 0.13}}) {
        if (c.torn() && s > 0) continue;
        const Vec3 end = k.p + Vec3(s * 0.038 * hs, -l * hs, -0.016 * hs);
        sweep(c.m("main"), {k.p, k.p + Vec3(s * 0.022 * hs, -0.03 * hs, -0.018 * hs), k.p + Vec3(s * 0.034 * hs, -(l * 0.6) * hs, -0.022 * hs), end}, [&](double f) { return Girth((0.008 + 0.0065 * f) * hs, 0.0022 * hs); }, hd, {.cols = 6, .caps = true, .up = X});
        for (const double x : {-0.009, 0.0, 0.009}) sweep(c.m("fringe"), {end + Vec3(x * hs, 0.002, 0), end + Vec3(x * hs, -0.022 * hs, 0)}, 0.0032 * hs, hd, {.cols = 5, .caps = true});
      }
    },
  });
}

// ---- the face, the neck ---------------------------------------------------------------------------------

void bringBeardAndBeads() {
  registerPart({
    .id = "curledbeard",
    .slot = "beard",
    .filed = filed("ancient mideast"),
    .label = "Beard curled in rows and cut square",
    .about = "A beard to the breastbone, curled with hot irons into rows of tight ringlets one above the other, waves combed between them, and cut off straight at the bottom like a hedge: it is oiled every morning, and it is most of what is meant by dignity.",
    .walks = {"gentry", "learned", "guard"},
    .tags = {"jaw", "wide", "long"},
    .channels = BEARD,
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube &t = c.t.torso, &head = c.t.head;
      const double hs = d.hs;
      moustache(c, 1.15, 1.6, 23);
      jawBeard(c, FULL_TOP, 0.014, 98, 0.018);
      // rows of curls over the jaw
      const auto curl = [&](const Vec3& p, const Vec3& n, double r, const Skin& s) { ball(c.m("main"), facing(p, n, {r, r, r * 0.6}), s, {.rows = 4, .cols = 8}); };
      for (const auto& [t0, w] : List<V2>{{0.13, 1.25}, {0.06, 1.2}})
        for (int i = 0; i < 11; i++) {
          if (c.ragged() && c.rand(i + t0 * 100) < 0.2) continue;
          const double a = FRONT + ((i + 0.5) / 11 - 0.5) * 2 * w;
          const Pt q = onHead(c, t0 + 0.12 * pow(abs(a - FRONT) / w, 2), a, 0.019);
          curl(q.p, q.n, 0.0105 * hs, c.rigid(Head));
        }
      // the block of it, in front of the chest, as a slab with a flat foot
      const double chin = d.chinY, len = (c.torn() ? 0.075 : 0.135) * hs;
      const auto front = [&](double y) {
        const double tt = t.tOf(y);
        if (tt > t.m("neckBase")) return -9.0;
        Vec3 p, n;
        t.surf(tt, FRONT, p, n);
        return p.z + topLayer(c) + 0.012;
      };
      Vec3 jaw, n;
      head.surf(head.tOf(chin + 0.03 * hs), FRONT, jaw, n);
      const double z0 = jaw.z - 0.018 * hs;
      double z = z0;
      List<Vec3> pts;
      for (const double v : spread(0.028, -len / hs, 7)) {
        const double y = chin + v * hs;
        z = max(z - 0.001, z0 - 0.004 * hs, front(y));
        pts.push_back(Vec3(0, y, z));
      }
      const auto sk = [&](const Vec3& p) {
        const double h = 0.4 + 0.6 * smoothstep(d.neckY - 0.01, chin + 0.01, p.y);
        const Skin& own = c.rigid(Head);
        Skin a = c.rigid(Chest);
        for (size_t i = 0; i < a.size(); i++) a[i] = static_cast<float>(a[i] * (1 - h) + own[i] * h);
        return a;
      };
      const auto wide = [=](double f) { return lerp(0.05, 0.057, f) * hs; };
      sweep(c.m("main"), pts, [&](double f) { return Girth(wide(f), 0.0165 * hs); }, sk, {.cols = 14, .caps = true, .up = X});
      const int R = c.torn() ? 4 : 7, N = 6;
      for (int r = 0; r < R; r++) {
        const double f = (r + 0.7) / R, i = f * 6;
        const int whole = static_cast<int>(floor(i));
        const Vec3 p = pts[min(5, whole)].clone().lerp(pts[min(6, whole + 1)], mod(i, 1));
        for (int k = 0; k < N; k++) {
          if (c.ragged() && c.rand(60 + r * 8 + k) < 0.18) continue;
          const double x = ((k + 0.5) / N) * 2 - 1;
          const Vec3 q = p + Vec3(x * wide(f) * 0.93, 0, 0.0155 * hs * sqrt(1 - 0.75 * x * x));
          // (every third row is combed in waves)
          if (r % 3 == 2) sweep(c.m("main"), {q + Vec3(0, 0.011 * hs, 0), q + Vec3(0.003 * hs, 0, 0.002), q + Vec3(0, -0.011 * hs, 0)}, 0.0062 * hs, sk(q), {.cols = 6, .caps = true});
          else curl(q, Vec3(x * 0.7, 0, 1).normalize(), 0.0112 * hs, sk(q));
        }
      }
    },
  });

  registerPart({
    .id = "sealstring",
    .slot = "neck",
    .filed = filed("ancient mideast"),
    .label = "String of beads with a seal",
    .about = "Long beads of blue stone and red, with gold between, and hanging from them a little stone roller carved all round with a scene: a bull, a star, a man before a god. Rolled over wet clay it is its owner's name, and losing it is announced by a trumpeter.",
    .walks = {"learned", "gentry", "townsfolk", "performer", "traveller"},
    .channels = {{"main", lapis("Blue beads")}, {"second", carnelian("Red beads")}, {"gold", GOLD}, {"seal", {.label = "Seal", .color = "#e0dccf", .kind = "plastic"}}, {"ink", {.label = "Carving", .color = INK.color, .kind = INK.kind}}},
    .build = [](Ctx& c) {
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.112, .r = 0.0055, .heavy = 5, .n = 30, .start = -0.02});
      const int N = static_cast<int>(l.pts.size());
      drawLoop(c, "gold", l, 0.0022, 5);
      for (int i = 0; i < N; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.2)) continue;
        const Vec3 &a = l.pts[i], &b = l.pts[(i + 1) % N];
        const Skin s = hangs(c, a);
        const auto on = [&](double f) { return a.clone().lerp(b, f); };
        sweep(c.m(i % 2 ? "second" : "main"), {on(0.12), on(0.5), on(0.82)}, [](double f) { return 0.0058 * pow(sin(PI * lerp(0.2, 0.8, f)), 0.6); }, s, {.cols = 6, .caps = true});
        if (i % 2) ball(c.m("gold"), facing(on(0.96), b.clone().sub(a).normalize(), {0.0056, 0.0056, 0.003}), s, {.rows = 3, .cols = 7});
      }
      // the seal, on its two caps
      const Vec3 p = l.pts[l.low] + Vec3(0, -0.01, 0.005), roller = p + Vec3(0, -0.018, 0.0);
      const Skin s = hangs(c, p);
      const auto at = [&](double x, double y, double z) { return roller + Vec3(x, y, z); };
      cyl(c.m("seal"), xf({roller.x, roller.y, roller.z}, {0, 0, 90 * DEG}), 0.0098, 0.0098, 0.034, s, 14);
      for (const double x : {-0.019, 0.019}) ball(c.m("gold"), facing(at(x, 0, 0), Vec3(sign(x), 0, 0), {0.0102, 0.0102, 0.0038}), s, {.rows = 4, .cols = 10});
      for (const double x : {-0.011, -0.003, 0.005, 0.012}) sweep(c.m("ink"), {at(x, 0.0055, 0.0085), at(x + 0.002, 0, 0.0102), at(x - 0.001, -0.0055, 0.0085)}, 0.0013, s, {.cols = 4});
      for (const double x : {-0.019, 0.019}) sweep(c.m("gold"), {at(x, 0.006, 0), at(x * 0.6, 0.017, -0.001), p}, 0.0016, s, {.cols = 4});
    },
  });
}

// ---- arms, hip, belt and back ---------------------------------------------------------------------------

void bringGear() {
  registerPart({
    .id = "rosettebands",
    .slot = "arms",
    .filed = filed("ancient mideast"),
    .label = "Rosette wristbands and coiled armlets",
    .about = "A gold band on each wrist with a rosette as big as an egg yolk on it, worn like a watch that has nothing to tell, and on each upper arm a rod of gold coiled once and a half with a ram's head at either end.",
    .walks = {"gentry", "guard", "performer", "learned"},
    .channels = {{"main", GOLD}, {"stone", carnelian("Stones")}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, w = armGapH(c, true) + 0.002, u = armGap(c) + 0.0048;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double y = arm.m("wrist", -0.024), b = arm.m("bicep", 0.004);
        band(c, "main", tube, y - 0.0105 / AL, y + 0.0105 / AL, w - 0.001, 0.0042);
        if (!(c.torn() && sgn > 0)) {
          const Pt q = on(tube, y, 90 * DEG, w + 0.0044);
          const Skin s = skinAt(tube, y);
          const Mat4 m = facing(q.p, q.n);
          for (int i = 0; i < 8; i++) {
            const double a = (i / 8.0) * TAU;
            ball(c.m("main"), facing(Vec3(cos(a) * 0.0118, sin(a) * 0.0118, 0).applyMatrix4(m), q.n, {0.0066, 0.0066, 0.0028}), s, {.rows = 3, .cols = 7});
          }
          ball(c.m("stone"), facing(q.p.clone().addScaledVector(q.n, 0.001), q.n, {0.0072, 0.0072, 0.0042}), s, {.rows = 4, .cols = 9});
        }
        if (c.torn()) return;
        // the coil
        const Skin s = skinAt(tube, b);
        List<Vec3> coil;
        for (const double f : spread(0, 1, 30)) coil.push_back(on(tube, b + (0.022 * (f - 0.5)) / AL, (-20 + 540 * f) * DEG, u).p);
        sweep(c.m("main"), coil, 0.0052, s, {.cols = 7, .caps = true});
        for (const int e : {0, 29}) {
          const Vec3 &p = coil[e], d = p.clone().sub(coil[e ? 27 : 2]).normalize();
          ball(c.m("main"), facing(p.clone().addScaledVector(d, 0.004), d, {0.0088, 0.0078, 0.012}), s, {.rows = 5, .cols = 9});
          ball(c.m("stone"), facing(p.clone().addScaledVector(d, 0.006).addScaledVector(on(tube, b, 0, 0).n, 0.002), d, 0.0036), s, {.rows = 3, .cols = 6});
        }
      });
    },
  });

  registerPart({
    .id = "tabletpouch",
    .slot = "hip",
    .filed = filed("ancient mideast"),
    .label = "Tablets, reed and pouch",
    .about = "A leather pouch at the hip with two clay tablets sticking out of it, covered to the edges in small wedges, a cut reed pushed through the flap to write with and a lump of wet clay in a rag below: a scribe, a tax collector, a merchant who trusts nobody's memory and least of all yours.",
    .walks = {"learned", "townsfolk", "traveller", "gentry"},
    .channels = {
      {"strap", {.label = "Belt & loops", .color = "#5a3a24", .kind = "leather"}},
      {"main", {.label = "Pouch", .color = "#8a5a34", .kind = "leather"}},
      {"clay", {.label = "Tablets", .color = "#c9a070", .kind = "plastic"}},
      {"ink", {.label = "Wedges", .color = INK.color, .kind = INK.kind}},
      {"reed", {.label = "Reed", .color = "#d9c588", .kind = "straw"}},
      {"rag", {.label = "Rag & clay", .color = "#a89a80"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.02);
      const double th = 20 * DEG;
      const Pt a = hung(c, at, th, -0.05, 0.02);
      const Vec3 out = a.n.clone().setY(0).normalize(), side = Vec3().crossVectors(Y, out).normalize();
      const Skin& sk = c.rigid(LeftHipGear);
      // it leans as far out of plumb as the skirt under it pushes it: a place so far down it, to the side and out
      const Vec3 lean = overSkirts(c, a.p.clone().addScaledVector(Y, -0.12), 0.026).sub(a.p).normalize(), up = lean.clone().negate();
      const auto put = [&](double y, double x = 0, double o = 0) { return a.p.clone().addScaledVector(lean, y).addScaledVector(side, x).addScaledVector(out, o); };
      // the tablets, one before the other, then the pouch round them
      for (int i = 0; i < (c.torn() ? 1 : 2); i++) {
        const double x = i ? 0.014 : -0.012, y = i ? 0.014 : 0, o = i ? 0.014 : 0;
        slab(c.m("clay"), {put(y, x, o), out}, up, 0.058, 0.076, 0.012, sk, {.square = 0.62, .rows = 6, .cols = 14});
        for (int r = 0; r < 4; r++)
          for (int k = 0; k < 4; k++) {
            if (noise1(r * 5 + k * 3 + i * 7) < -0.4) continue;
            const Vec3 q = put(y - 0.028 + r * 0.0095, x + (k - 1.5) * 0.0115, o + 0.0076);
            const double dx = (k + r) % 2 ? 0.0036 : 0.0;
            sweep(c.m("ink"), {q.clone().addScaledVector(side, -dx).addScaledVector(up, 0.003), q.clone().addScaledVector(side, dx).addScaledVector(up, -0.003)}, [](double f) { return 0.0016 * (1 - 0.7 * f); }, sk, {.cols = 4, .caps = true});
          }
      }
      slab(c.m("main"), {put(0.056, 0, 0.008), out}, up, 0.09, 0.082, 0.026, sk, {.square = 0.7, .taper = -0.06, .rows = 7, .cols = 16});
      List<Vec3> flap;
      for (const double x : spread(-1, 1, 9)) flap.push_back(put(0.02 + 0.004 * x * x, x * 0.044, 0.022 - 0.014 * x * x));
      sweep(c.m("strap"), flap, Girth(0.0055, 0.002), sk, {.cols = 5, .caps = true, .up = up});
      // the reed, through two slits
      if (!c.ragged()) {
        sweep(c.m("reed"), {put(-0.052, 0.036, 0.022), put(0.02, 0.03, 0.026), put(0.095, 0.022, 0.022)}, 0.0044, sk, {.cols = 7, .caps = true});
        for (const double y : {0.034, 0.066}) sweep(c.m("strap"), {put(y, 0.02, 0.023), put(y, 0.028, 0.0315), put(y, 0.037, 0.022)}, Girth(0.0045, 0.0016), sk, {.cols = 5, .up = up});
      }
      const Vec3 r = put(0.116, -0.022, 0.01);
      ball(c.m("rag"), facing(r, out, {0.017, 0.018, 0.0145}), sk, {.rows = 6, .cols = 10});
      sweep(c.m("rag"), {r.clone().addScaledVector(up, 0.012), r.clone().addScaledVector(up, 0.028)}, [](double f) { return 0.0062 - 0.002 * f; }, sk, {.cols = 6, .caps = true});
      for (const double x : {-0.026, 0.026}) sweep(c.m("strap"), {at(th + x * 6, 0.006, 0.006).p, put(-0.016, x, -0.004), put(0.026, x, 0.004)}, Girth(0.0068, 0.002), sk, {.cols = 5, .caps = true, .up = side});
      hanger(c, "strap", at, th, 0.02);
    },
  });

  registerPart({
    .id = "broadgirdle",
    .slot = "belt",
    .filed = filed("ancient mideast"),
    .label = "Broad girdle with fringed ends",
    .about = "A belt of leather as wide as a hand, edged with bronze and covered with cloth in a pattern of rosettes, wound over the tunic, two long tasselled cords hanging from it at the side with a dagger pushed through behind them: an officer, a huntsman, a prince.",
    .walks = {"guard", "gentry", "performer", "rogue", "traveller"},
    .channels = {
      {"main", {.label = "Girdle", .color = "#7a2f34"}},
      {"metal", BRONZE},
      {"fringe", FRINGE},
      {"cord", {.label = "Cords", .color = "#d9b45a", .kind = "braid"}},
      {"grip", {.label = "Dagger grip", .color = "#e6dcc4", .kind = "plastic"}},
      {"sheath", {.label = "Sheath", .color = "#4a2f20", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const double W = 0.074;
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.105, .width = W, .thick = 0.0056});
      const Skin& hips = c.rigid(Hips);
      for (const double e : {-0.44, 0.44}) {
        List<Vec3> edge;
        for (const double a : allRound(48)) edge.push_back(at(a, 0.0044, W * e).p);
        sweep(c.m("metal"), edge, 0.0038, [&](const Vec3& p) { return hipSkin(c, p); }, {.closed = true, .cols = 6});
      }
      for (int i = 0; i < 18; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.2)) continue;
        const Pt q = at(FRONT + ((i + 0.5) / 18) * TAU, 0.0042);
        const Skin s = hipSkin(c, q.p);
        ball(c.m("cord"), facing(q.p, q.n, {0.0158, 0.0158, 0.0026}), s, {.rows = 3, .cols = 8});
        ball(c.m("metal"), facing(q.p.clone().addScaledVector(q.n, 0.0018), q.n, {0.0076, 0.0076, 0.0036}), s, {.rows = 3, .cols = 8});
      }
      // the cords, from a knot at the side
      const Pt k = at(FRONT + 0.62, 0.0062, -W * 0.36);
      const Sewn cloth = overCloth(c);
      ball(c.m("cord"), facing(k.p, k.n, {0.0135, 0.0125, 0.0095}), hipSkin(c, k.p), {.rows = 5, .cols = 9});
      for (const auto& [x, len] : List<V2>{{-0.014, 0.23}, {0.014, 0.28}}) {
        if (c.torn() && x > 0) continue;
        const Vec3 sd = Vec3().crossVectors(Y, k.n).normalize();
        List<Stitch> qs{{k.p, k.n, hipSkin(c, k.p)}};
        for (const double f : spread(0, 1, 6)) {
          if (!f) continue;
          const Vec3 p = k.p.clone().addScaledVector(Y, -len * f).addScaledVector(sd, x * f * 1.6);
          qs.push_back(cloth ? cloth(atan2(p.z, p.x), p.y, 0.008) : Stitch{overSkirts(c, p, 0.009), k.n, hips});
        }
        const Stitch& e = qs[5];
        sweep(c.m("cord"), points(qs), 0.0052, [&](const Vec3&, double f) { return skinAlong(qs, f); }, {.cols = 6, .caps = true});
        ball(c.m("cord"), xf({e.p.x, e.p.y, e.p.z}, {0, 0, 0}, 0.0105), e.s, {.rows = 5, .cols = 8});
        sweep(c.m("fringe"), {e.p.clone().addScaledVector(Y, -0.004), e.p.clone().addScaledVector(Y, -0.056).addScaledVector(k.n, 0.002)}, [](double f) { return 0.0072 + 0.0048 * f; }, e.s, {.cols = 8, .caps = true});
      }
      // the dagger, slantwise at the back of the hip
      if (c.torn()) return;
      const Pt q = at(FRONT + 1.35, 0.0085);
      const Vec3 sd = Vec3().crossVectors(Y, q.n).normalize(), dn = Y.clone().multiplyScalar(-0.86).addScaledVector(sd, 0.5).normalize(), wd = Vec3().crossVectors(dn, q.n).normalize();
      const auto down = [&](double y) {
        const Vec3 p = q.p.clone().addScaledVector(dn, y);
        return y > 0.03 ? overSkirts(c, p, 0.0095) : p;
      };
      const SweepOpts flat{.cols = 8, .caps = true, .up = wd};
      sweep(c.m("sheath"), {down(-0.03), down(0.03), down(0.09), down(0.14)}, [](double f) { return Girth(0.0145 * (1 - 0.5 * f * f), 0.0068); }, hips, flat);
      sweep(c.m("metal"), {down(0.128), down(0.146), down(0.158)}, [](double f) { return Girth(0.0098 * (1 - 0.6 * f), 0.0078 * (1 - 0.5 * f)); }, hips, flat);
      sweep(c.m("grip"), {down(-0.03), down(-0.05), down(-0.075), down(-0.094)}, [](double f) { return Girth(0.0125 - 0.0052 * sin(PI * f), 0.0072); }, hips, flat);
      sweep(c.m("metal"), {down(-0.028), down(-0.036)}, Girth(0.0165, 0.0088), hips, flat);
    },
  });

  registerPart({
    .id = "wickershield",
    .slot = "back",
    .filed = filed("ancient mideast"),
    .label = "Tall wicker shield",
    .about = "A shield as tall as whoever carries it and a head more, plaited of reeds and bound with leather in bands, its upper end bent over backwards to stop what comes from the top of a wall: one holds it, the other shoots from behind it, and both hope.",
    .walks = {"guard", "traveller"},
    .channels = {
      {"main", {.label = "Reeds", .color = "#d0b27a", .kind = "straw"}},
      {"band", {.label = "Leather bands", .color = "#7a3a2a", .kind = "leather"}},
      {"rim", {.label = "Bound edge", .color = "#5a3a24", .kind = "leather"}},
      {"metal", BRONZE},
      {"strap", {.label = "Strap", .color = "#5a3a24", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = min(1.08, backScale(c)), A = 0.165 * s, H = 0.86 * s, top = c.torn() ? 0.8 : 1;
      baldric(c, "strap", "metal", 0.017);
      const Mat4 M = xf({0.004, c.d.chestY - 0.52 * s, -(back::stand(c) + 0.034)}, {0, 180 * DEG, 0}).multiply(xf({0, 0, 0}, {0, 0, -3 * DEG}));
      const Vec3 away = Vec3(0, 0, 1).transformDirection(M);
      // (its bent end leans over the wearer: back towards the head, but clear of it)
      const auto wide = [=](double v) { return A * (1 - 0.32 * pow(smoothstep(0.62, 1, v), 1.3)); };
      const auto bend = [](double v) { return 0.05 * pow(smoothstep(0.58, 0.85, v), 1.2) - 0.03 * smoothstep(0.84, 1, v); };
      const auto at = [&](double x, double v, double z) { return Vec3(x, v * H, 0.008 + 0.034 * (1 - pow(x / A, 2)) + bend(v) + z).applyMatrix4(M); };
      for (const bool inside : {false, true})
        sheet(c.m("main"), 20, 16, [&](double u, double v, Vec3& q) {
          const double w = v * top * (1 - (c.torn() ? 0.12 * abs(sin(u * 9)) * v : 0));
          q.copy(at((u * 2 - 1) * wide(w), w, inside ? -0.012 : 0.0018 * sin(u * PI * 16)));
        }, [&] { return chest; }, away.clone().multiplyScalar(inside ? -1 : 1), true);
      // the reeds, the bands that bind them, the edge
      for (int i = 1; i < 11; i++) {
        const double x = (i / 11.0) * 2 - 1;
        List<Vec3> reed;
        for (const double v : spread(0.01, 0.985 * top, 12)) reed.push_back(at(x * wide(v), v, 0.002));
        sweep(c.m("main"), reed, 0.0056 * s, chest, {.cols = 5, .caps = true});
      }
      const Vec3 up = Vec3(0, 1, 0).transformDirection(M);
      for (const double v : {0.08, 0.24, 0.4, 0.56, 0.72, 0.88}) {
        if (v > top || (c.ragged() && (v == 0.4 || v == 0.72))) continue;
        List<Vec3> across;
        for (const double x : spread(-1, 1, 11)) across.push_back(at(x * wide(v) * 0.99, v, 0.0062));
        sweep(c.m("band"), across, Girth(0.0145 * s, 0.0026), chest, {.cols = 6, .caps = true, .up = up});
        for (const double x : {-0.62, 0.0, 0.62}) ball(c.m("metal"), facing(at(x * wide(v), v, 0.0085), away, {0.0078 * s, 0.0078 * s, 0.0036}), chest, {.rows = 3, .cols = 8});
      }
      List<Vec3> rim;
      const auto edge = [&](double x, double v) { rim.push_back(at(x * wide(v), v, -0.004)); };
      for (int i = 0; i <= 14; i++) edge(1, (i / 14.0) * top);
      if (!c.torn()) for (int i = 1; i < 7; i++) edge(lerp(1, -1, i / 7.0), 1);
      for (int i = 14; i >= 0; i--) edge(-1, (i / 14.0) * top);
      for (int i = 1; i < 7; i++) edge(lerp(-1, 1, i / 7.0), 0);
      sweep(c.m("rim"), rim, 0.0088, chest, {.closed = true, .cols = 7});
    },
  });

  registerPart({
    .id = "bulllyre",
    .slot = "back",
    .filed = filed("ancient mideast"),
    .label = "Lyre with a bull's head",
    .about = "A lyre with a box shaped like a boat, a bull's head of gold with a blue beard on its prow, two arms, a crossbar and eleven strings: it lows in the lower notes, everybody agrees, and it is played before the soup and after the funeral.",
    .walks = {"performer", "learned"},
    .channels = {
      {"main", {.label = "Wood", .color = "#6a3f22", .kind = "plastic"}},
      {"inlay", {.label = "Inlay", .color = "#efe6d0", .kind = "plastic"}},
      {"gold", {.label = "Gold head & bar", .color = GOLD.color, .kind = GOLD.kind}},
      {"blue", lapis("Beard & eyes")},
      {"string", {.label = "Strings", .color = "#efe8d8"}},
      {"strap", {.label = "Strap", .color = "#7a3a2a", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = min(1.1, backScale(c));
      baldric(c, "strap", "gold", 0.017);
      const Mat4 M = slung(c, 0.02, -0.03, 0).multiply(xf({0, 0, -0.004}, {0, 180 * DEG, 0})).multiply(xf({0, -0.02, 0}, {0, 0, 12 * DEG}, s));
      const auto at = [&](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(M); };
      const Vec3 out = Vec3(0, 0, 1).transformDirection(M), rt = Vec3(1, 0, 0).transformDirection(M), up = Vec3(0, 1, 0).transformDirection(M);
      // the box, and a border of shell round its face
      slab(c.m("main"), {at(0, -0.13, 0.004), out}, up, 0.26 * s, 0.13 * s, 0.036 * s, chest, {.square = 0.78, .rows = 8, .cols = 18});
      const V2 edge[] = {{-0.112, -0.178}, {0.112, -0.178}, {0.112, -0.082}, {-0.112, -0.082}};
      for (int i = 0; i < 4; i++) {
        const V2 &a = edge[i], &b = edge[(i + 1) % 4];
        const int n = i % 2 ? 4 : 9;
        for (int k = 0; k < n; k++) {
          if (c.ragged() && c.rand(i * 20 + k) < 0.25) continue;
          const double f = (k + 0.5) / n;
          ball(c.m(k % 3 == 1 ? "blue" : "inlay"), facing(at(lerp(a[0], b[0], f), lerp(a[1], b[1], f), 0.0305), out, {0.0108 * s, 0.0108 * s, 0.003}), chest, {.rows = 2, .cols = 8});
        }
      }
      // two arms and the bar
      for (const double e : {1, -1}) sweep(c.m("main"), {at(e * 0.105, -0.1, 0.006), at(e * 0.112, 0.04, 0.006), at(e * 0.122, 0.19, 0.006)}, Girth(0.0125 * s, 0.0085 * s), chest, {.cols = 8, .caps = true, .up = rt});
      for (const double e : {1, -1})
        for (const double y : {-0.01, 0.06, 0.13}) sweep(c.m("inlay"), {at(e * 0.1, y, 0.0155), at(e * 0.128, y, 0.0155)}, 0.003 * s, chest, {.cols = 4, .caps = true});
      sweep(c.m("gold"), {at(-0.148, 0.186, 0.008), at(0, 0.19, 0.008), at(0.148, 0.186, 0.008)}, 0.0108 * s, chest, {.cols = 9, .caps = true});
      for (int i = 0; i < 6; i++) {
        if ((c.torn() && i % 3) || (c.ragged() && i % 4 == 2)) continue;
        const double x = lerp(-0.08, 0.08, i / 5.0);
        sweep(c.m("string"), {at(x, 0.19, 0.02), at(x * 0.85, -0.03, 0.026), at(x * 0.62, -0.15, 0.034)}, 0.0032 * s, chest, {.cols = 5});
        sweep(c.m("inlay"), {at(x - 0.003, 0.18, 0.018), at(x + 0.003, 0.202, 0.018)}, 0.0042 * s, chest, {.cols = 5, .caps = true});
      }
      sweep(c.m("gold"), {at(-0.07, -0.13, 0.029), at(0.07, -0.13, 0.029)}, 0.0058 * s, chest, {.cols = 6, .caps = true});
      // the bull: on the prow, looking out to the side
      const auto bull = [&](double x, double y, double z = 0) { return at(0.142 + x, -0.1 + y, 0.006 + z); };
      sweep(c.m("gold"), {bull(-0.022, -0.02), bull(0.004, 0.006), bull(0.024, 0.006), bull(0.046, -0.012), bull(0.056, -0.022)}, [&](double f) { return lerp(0.0265, 0.0135, pow(f, 0.8)) * s; }, chest, {.cols = 10, .caps = true});
      for (const double e : {1, -1}) {
        sweep(c.m("gold"), {bull(0.012, 0.024, e * 0.014), bull(0.014, 0.04, e * 0.03), bull(0.02, 0.062, e * 0.024)}, [&](double f) { return 0.0062 * s * (1 - 0.75 * f); }, chest, {.cols = 7, .caps = true});
        sweep(c.m("gold"), {bull(0.006, 0.016, e * 0.02), bull(0.0, 0.012, e * 0.042)}, [&](double f) { return Girth(0.0085 * s * (1 - 0.6 * f), 0.0036 * s); }, chest, {.cols = 6, .caps = true, .up = up});
        ball(c.m("blue"), facing(bull(0.03, 0.012, e * 0.0165), out.clone().multiplyScalar(e), {0.0052 * s, 0.0046 * s, 0.0036}), chest, {.rows = 4, .cols = 7});
      }
      for (const auto& [x, l] : List<V2>{{0.03, 0.05}, {0.042, 0.058}, {0.018, 0.04}}) sweep(c.m("blue"), {bull(x, -0.018), bull(x + 0.002, -0.018 - l * 0.5), bull(x - 0.002, -0.018 - l)}, [&](double f) { return 0.0085 * s * (1 - 0.45 * f); }, chest, {.cols = 7, .caps = true});
    },
  });
}

}  // namespace

/** The first cities. (Nobody lived there before this file.) */
const Named<FlexoidConfig>& FIRSTCITIES_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // king of the four corners of the world, and of the canal, when it is dredged
    {"Cornerking", {
      .age = "adult",
      .build = "heavy",
      .features = "hawk",
      .body = {{"height", 1.8}, {"shoulders", 1.06}},
      .colors = {{"skin", "#b07a4c"}, {"hair", "#17110e"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
      .parts = {{"hair", "long"}, {"beard", "curledbeard"}, {"hat", "flutedcrown"}, {"top", "fringedshawl"}, {"bottom", "briefs"}, {"boots", "heelsandals"}, {"arms", "rosettebands"}},
    }},
    // holds the shield for somebody who shoots better than they thank
    {"Wallbreaker", {
      .age = "adult",
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.79}},
      .colors = {{"skin", "#a56f43"}, {"hair", "#1a1310"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "frown", .brows = "angry", .stubble = "heavy"},
      .parts = {{"hat", "conehelm"}, {"top", "scalecoat"}, {"bottom", "briefs"}, {"boots", "lacedboots"}, {"back", "wickershield"}},
    }},
    // shaves twice a day, for the moon likes a clean face; wears what was worn before there was cloth
    {"Moonpriest", {
      .age = "elder",
      .build = "slight",
      .features = "long",
      .body = {{"height", 1.73}},
      .colors = {{"skin", "#b5825a"}, {"hair", "#cfc8ba"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "neutral", .brows = "thin", .lines = "heavy"},
      .parts = {{"bottom", "fleeceskirt"}, {"boots", "heelsandals"}, {"neck", "sealstring"}},
    }},
    // plays before the soup and after the funeral, and once by mistake the other way about
    {"Bullharper", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "heart",
      .body = {{"height", 1.65}},
      .colors = {{"skin", "#b5794d"}, {"hair", "#1a120e"}, {"eyes", "#2e2018"}, {"mouth", "#a04a40"}},
      .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"hat", "leafdiadem"}, {"top", "flouncedgown"}, {"bottom", "briefs"}, {"boots", "heelsandals"}, {"back", "bulllyre"}},
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_firstcities() {
  parts::bringDress();
  parts::bringLegs();
  parts::bringHeadgear();
  parts::bringBeardAndBeads();
  parts::bringGear();
}
}  // namespace fx
