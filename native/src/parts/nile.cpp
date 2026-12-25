#include "nile.h"

#include "../body/body.h"
#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "tops.h"
#include "worlds.h"

// Along the Nile: linen, because the river gives flax and nobody needs wool, bleached white and set in pleats with a
// grooved board; colour is in the beads, the gold and the paint. A field hand has a cloth round the hips, a clerk a
// clean one, a lady two layers of something one can read through. (The kilt, the sheath, the striped headcloth, the
// broad collar and the braided wig are in `ancient.cpp` and `hair.cpp`.)

namespace fx::parts {

using back::stand, gear::on, hats::gapOf, tops::Fit;

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);

ChannelDef linen(const char* label = "Linen") { return {.label = label, .color = "#f1ecdd"}; }
ChannelDef gold(const char* label = "Gold") { return {.label = label, .color = "#d9ad45", .kind = "metal"}; }
ChannelDef blue(const char* label = "Blue glaze") { return {.label = label, .color = "#2f7a9a", .kind = "plastic"}; }
ChannelDef red(const char* label = "Red glaze") { return {.label = label, .color = "#b5472e", .kind = "plastic"}; }
ChannelDef pleatInk() {
  ChannelDef ink = INK;
  ink.label = "Pleats";
  return ink;
}

Over above(const Fit& fit, double up) { return [=](double th, double t) { return fit(th, t) + up; }; }

template <class... L> List<Cover> all(const Cover& one, const L&... more) {
  List<Cover> l{one};
  (l.insert(l.end(), more.begin(), more.end()), ...);
  return l;
}

/** The lines of pleats, without those nearer to the middle of the front than `clear`. */
List<double> beside(List<double> lines, double clear) {
  std::erase_if(lines, [=](double a) { return near(a, FRONT, clear) != 0; });
  return lines;
}

/** What a function gives for each of some places. */
template <class F> auto each(const List<double>& at, F&& f) {
  List<std::decay_t<decltype(f(0.0))>> out;
  for (const double a : at) out.push_back(f(a));
  return out;
}

/** Places on a cloth, to sweep along: where they are, and the weights of the nearest. */
List<Vec3> pointsOf(const List<Stitch>& on) {
  List<Vec3> pts;
  for (const Stitch& q : on) pts.push_back(q.p);
  return pts;
}
auto weightsOf(const List<Stitch>& on) {
  return [&on](const Vec3&, double f) { return on[size_t(round(f * double(on.size() - 1)))].s; };
}

/** A bead or a stone lost from a ragged piece: more of them from a torn one. */
bool lost(Ctx& c, double n, double torn = 0.5) { return c.ragged() && c.rand(n) < (c.torn() ? torn : 0.2); }

/** How far round from the front, in radians. */
double asideOf(double th) { return abs(mod(th - FRONT + PI + TAU, TAU) - PI); }

/** A rosette of a leopard: a broken ring of dark blots. */
void rosette(Ctx& c, const Vec3& p, const Vec3& n, const Skin& s, int i) {
  const Mat4 m = facing(p, n);
  const double r = 0.0125 + 0.003 * noise1(i * 5.3);
  const int k = 3 + (i % 2);
  for (int j = 0; j < k; j++) {
    const double a = (double(j) / k) * TAU + i;
    ball(c.m("spot"), facing(Vec3(cos(a) * r * 0.75, sin(a) * r, 0).applyMatrix4(m), n, {0.0068, 0.0078, 0.0013}), s, {.rows = 2, .cols = 7});
  }
}

/** A cobra rearing over a brow: its hood, its head, a coil behind. */
void cobra(Ctx& c, const Str& main, const Str& eye, const Vec3& p, const Vec3& out, double k, const Skin& s) {
  const auto at = [&](double o, double y) { return p.clone().addScaledVector(out, o * k).addScaledVector(Y, y * k); };
  const Vec3 side = Vec3().crossVectors(Y, out).normalize();
  sweep(c.m(main), {at(-0.002, -0.012), at(0.009, 0.002), at(0.011, 0.022), at(0.007, 0.04), at(0.012, 0.05), at(0.022, 0.05)}, [=](double f) { return Girth((0.0062 + 0.0095 * pow(max(0, sin(PI * min(1, f * 1.45))), 1.2)) * k, 0.0048 * k); }, s, {.cols = 9, .caps = true, .up = side});
  ball(c.m(main), facing(at(0.02, 0.0505), out, {0.0072 * k, 0.0058 * k, 0.0088 * k}), s, {.rows = 5, .cols = 8});
  for (const double e : {1, -1}) ball(c.m(eye), facing(at(0.022, 0.053).addScaledVector(side, e * 0.0056 * k), side.clone().multiplyScalar(e), 0.0026 * k), s, {.rows = 3, .cols = 5});
}

void bring() {
  // ---- on the body ---------------------------------------------------------------------------------

  registerPart({
    .id = "pleatedgown",
    .slot = "top",
    .filed = filed("ancient nile"),
    .label = "Pleated linen gown",
    .about = "A great width of the finest linen set in narrow pleats, put on over the head, gathered up at the sides so that it falls in fluted wings over the arms to the elbow, and held under the breast by a long red sash whose ends hang to the knee: court dress for lords and ladies alike, and for whoever reads them their letters.",
    .walks = {"gentry", "learned", "townsfolk", "performer", "traveller"},
    .tags = {"outer", "skirted", "halfsleeves"},
    .channels = {{"main", linen()}, {"sash", {.label = "Sash", .color = "#b0402f"}}, {"trim", {.label = "Fringed ends", .color = "#d9ad45", .kind = "braid"}}, {"ink", pleatInk()}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m("waist", 0.02);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + 0.6 * ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.085 * pow(near(th, FRONT, 0.42), 1.2)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      bustLines(c, "ink", fit, {.under = false});
      // pleats run from the shoulders down to the sash, closing in on it
      List<Stroke> pleats;
      for (const double a : {0.16, 0.36, 0.56, 0.76, 0.96}) for (const double s : {1, -1}) pleats.push_back({waist + 0.04 / L, t.m("collar", -0.03 - 0.05 * a), s * a * 0.7, s * a});
      for (const double mid : {FRONT, BACK}) torsoStrokes(c, "ink", above(fit, 0.0004), pleats, {.width = 0.0013, .taper = false}, mid);
      // the wings: a sleeve that widens to the elbow, longest at the back
      const double end = arm.m("elbow", -0.05);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.006, .slack = 0.02, .folds = 0.004});
      const Fit wide = [=, a0 = arm.m("shoulder", 0.03), a1 = arm.m("shoulder", 0.06)](double th, double tt) { return sl(th, tt) + (0.024 + 0.034 * near(th, BACK, 1.7)) * smoothstep(a0, end, tt) + 0.0036 * sin(th * 14) * smoothstep(a1, end, tt); };
      fittedSleeves(c, "main", end, wide, {.lip = 0.007, .ink = "ink", .neck = neck});
      List<Stroke> flutes;
      for (const double a : spread(0, TAU * (11.0 / 12), 12)) flutes.push_back({arm.m("shoulder", 0.075), end - 0.01 / AL, a, a});
      c.sides([&](Side side, double, SideBone) { strokes(c, "ink", c.tube("arm", side), above(wide, 0.0006), flutes, {.width = 0.0014, .taper = false}); });
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.36 : 0.1, .offset = O, .flare = 0.24, .pleats = 26, .pleatDepth = 0.011, .sharp = true, .rows = 24, .cols = 104, .bloom = 0.008, .clear = 0.024, .seat = 0.08});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, beside(pleatLines(shape, 2), 0.12), {0.04, 0.95}, 0.0036);
      // the sash, high, and its ends
      const double lo = waist - 0.02 / L, hi = waist + 0.034 / L;
      const auto over = [=](double k) { return O + 0.002 + 0.0075 * sqrt(max(0, sin(PI * k))); };
      c.loft("sash", t, {.from = lo, .to = hi, .cols = 48, .steps = 6, .offset = [=](double k, double th) { return over(k) + 0.0012 * sin(th * 3 + k * 9); }});
      for (const auto& [f0, f1, a0, a1] : List<V4>{{0.32, 0.46, 0.3, 3.0}, {0.68, 0.54, 1.1, 3.9}, {0.4, 0.56, 3.6, 6.1}})
        strokes(c, "ink", t, [=](double, double tt) { return over((tt - lo) / (hi - lo)) + 0.0014; }, {{lerp(lo, hi, f0), lerp(lo, hi, f1), a0, a1}}, {.width = 0.0018, .n = 14});
      for (const auto& [a, len] : List<V2>{{FRONT - 0.09, 0.62}, {FRONT + 0.08, 0.54}}) {
        if (c.torn() && a > FRONT) continue;
        const SkirtOpts tail = shape.with({.theta = V2{a - 0.075, a + 0.075}, .cols = 4, .extra = 0.006, .lip = 0});
        skirt(c, "sash", tail.with({.range = V2{0, len}}));
        skirt(c, "trim", tail.with({.range = V2{len - 0.045, len}, .extra = 0.0072}));
      }
      const Pt k = on(t, waist, FRONT, O + 0.012);
      ball(c.m("sash"), facing(k.p, k.n, {0.023, 0.02, 0.012}), skinAt(t, waist), {.rows = 5, .cols = 10});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", 0.02), c.t.torso.m("collar", -0.09)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.0))); },
  });

  registerPart({
    .id = "linenshirt",
    .slot = "top",
    .filed = filed("ancient nile"),
    .label = "Linen bag tunic",
    .about = "A length of linen folded in two, sewn up the sides and slit for the head, with a drawstring at the throat, a row of coloured stitching round the neck and a fringe left on at one side: under nothing or under everything, for the brickyard, the boat, the brewery, the tax office.",
    .walks = {"labourer", "townsfolk", "traveller", "rogue", "learned", "performer", "guard"},
    .tags = {"skirted", "halfsleeves", "ease"},
    .channels = {{"main", linen()}, {"trim", {.label = "Stitching", .color = "#b0402f", .kind = "braid"}}, {"cord", {.label = "Belt cord", .color = "#8a6a3e"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.002, waist = t.m("waist", -0.015);
      const Ease ease = torsoEase(c);
      const Fit fit = [=, w0 = t.m("waist", 0.0), w1 = t.m("waist", 0.05), w2 = t.m("waist", 0.13)](double th, double tt) { return O + ease(th, tt) + 0.006 * smoothstep(w0, w1, tt) * smoothstep(w2, w1, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.008 - 0.09 * pow(near(th, FRONT, 0.14), 0.7)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 32);
      bustLines(c, "ink", fit, {.under = false});
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU + 0.01) - 0.002 / L, f * TAU + 0.01}; }, above(fit, 0.0004), 0.0036, 72, 5);
      if (!c.ragged()) c.loft("trim", t, {.from = [y = t.m("neckBase", -0.04)] { return y; }, .to = [y = t.m("neckBase", -0.031)] { return y; }, .cols = 48, .steps = 2, .theta = V2{FRONT + 0.2, FRONT + TAU - 0.2}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0012; }, .tear = false});
      // the drawstring, tied at the throat
      const Pt q = on(t, t.m("neckBase", -0.012), FRONT, O + 0.005);
      const Skin sk = skinAt(t, t.m("neckBase", -0.012));
      for (const double s : {1, -1}) sweep(c.m("trim"), {q.p, on(t, t.m("neckBase", -0.04), FRONT + s * 0.07, O + 0.0045).p, on(t, t.m("neckBase", c.torn() ? -0.05 : -0.085), FRONT + s * 0.06, O + 0.006).p}, 0.0026, sk, {.cols = 5, .caps = true});
      const double end = arm.m("bicep", 0.01);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.007, .slack = 0.014, .folds = 0.004});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.6 : 0.47, .offset = O, .flare = 0.13, .pleats = 7, .pleatDepth = 0.012, .rows = 14, .cols = 64, .bloom = 0.006, .clear = 0.022, .seat = 0.07});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, beside(pleatLines(shape), 0.14), {0.05, 0.86}, 0.0052);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.935, 0.955}, .extra = 0.0012, .lip = 0}));
      // the fringe down one side
      if (!c.torn()) skirt(c, "main", shape.with({.theta = V2{-0.06, 0.1}, .cols = 3, .range = V2{0.02, 1}, .extra = 0.006, .lip = 0.004}));
      for (const double h : {0.006, -0.006}) piping(c, "cord", t, [&](double f) { return V2{waist + (h + 0.0016 * sin(f * TAU * 18)) / L, f * TAU}; }, above(fit, 0.0036), 0.0048, 60, 5);
      const Pt k = on(t, waist, FRONT + 0.45, O + 0.011);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("cord"), facing(k.p, k.n, {0.0125, 0.0125, 0.009}), hips, {.rows = 4, .cols = 8});
      for (const auto& [da, len] : List<V2>{{0.05, 0.12}, {-0.04, 0.16}})
        sweep(c.m("cord"), {k.p, onSkirt(c, shape, FRONT + 0.45 + da, k.p.y - len * 0.5, 0.008).p, onSkirt(c, shape, FRONT + 0.45 + da * 1.5, k.p.y - len, 0.007).p}, [](double f) { return 0.0036 + 0.003 * smoothstep(0.8, 1, f); }, hips, {.cols = 5, .caps = true});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.015), c.t.torso.m("collar", -0.09)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.0))); },
  });

  registerPart({
    .id = "leopardskin",
    .slot = "top",
    .filed = filed("ancient nile"),
    .label = "Leopard skin of a priest",
    .about = "The whole skin of a leopard, worn over one shoulder with the head on the breast and the paws hanging, claws gilded, the tail down behind, over a bare chest: whoever opens the mouths of the dead, and whoever has to be impressed by it.",
    .walks = {"learned", "gentry", "performer"},
    .tags = {"skirted", "sleeveless"},
    .channels = {{"main", {.label = "Skin", .color = "#d9a552", .kind = "fur"}}, {"spot", {.label = "Spots", .color = "#3a2416", .kind = "fur"}}, {"pale", {.label = "Muzzle & edge", .color = "#efdcb0", .kind = "fur"}}, {"gold", gold("Gilt claws & eyes")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.003, waist = t.m("waist", -0.01);
      const StrapLine st = strapLine(c, 0.13, 0.03, 0.02, 1, 0.055);
      const double low = t.m("chest", 0.0), high = t.m("collar", 0.0), mid = (high + low) / 2, amp = (high - low) / 2;
      const Line edge = [=](double th) { return mid + amp * cos(th); };
      const StrapLine top = oneStrap(st, edge);
      const Fit W = [=](double th, double tt) { return O + 0.002 * sin(th * 3 + tt * 30); };
      underBriefs(c, "main");
      bodice(c, "main", waist, top, [=](double, double th, double tt) { return W(th, tt); }, {}, 26, 72);
      bustLines(c, "ink", W, {.under = false});
      piping(c, "pale", t, [&](double f) { return V2{min(top(f * TAU), edge(f * TAU) + 1), f * TAU}; }, above(W, 0.0006), 0.0052, 60, 5);
      const auto spotted = [&c](const Sewn& at) {
        for (int i = 0; i < 26; i++) {
          const double v = 0.12 + 0.72 * mod(i * 0.618, 1);
          const Stitch q = at(FRONT + (i / 26.0) * TAU + 0.2 * noise1(i * 3.1), v, 0.0012);
          rosette(c, q.p, q.n, q.s, i);
        }
      };
      skirt(c, "main", hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.06 : 0.2), .offset = O, .flare = 0.12, .hemFn = [](double th) { return 0.05 * sin(th * 2 + 0.6) + 0.018 * noise1(th * 5); }, .rows = 12, .cols = 60, .bloom = 0.006, .sewn = spotted}));
      for (int i = 0; i < 26; i++) {
        const double th = FRONT + (i / 26.0) * TAU + 0.3 * noise1(i * 2.7), y = lerp(waist + 0.03 / L, top(th) - 0.03 / L, mod(i * 0.618, 1));
        if (y < waist + 0.02 / L || (abs(th - FRONT) < 0.36 && y > t.m("waist", 0.06))) continue;
        const Pt q = on(t, y, th, W(th, y) + 0.001);
        rosette(c, q.p, q.n, skinAt(t, y), i + 7);
      }
      // the head on the breast, chin down
      const double hy = t.m("chest", -0.035);
      const Pt h = on(t, hy, FRONT - 0.06, O + 0.012);
      const Skin s = skinAt(t, hy);
      const Mat4 m = facing(h.p, h.n);
      const auto V = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
      const auto nf = [&](double x, double y, double z) { return Vec3(x, y, z).transformDirection(m); };
      const auto lump = [&](const char* ch, const Vec3& p, const Vec3& n, const Size3& size, int rows, int cols) { ball(c.m(ch), facing(p, n, size), s, {.rows = rows, .cols = cols}); };
      lump("main", V(0, 0.012, 0), h.n, {0.046, 0.043, 0.024}, 8, 14);
      lump("main", V(0, -0.022, 0.008), h.n, {0.029, 0.036, 0.024}, 7, 12);
      lump("pale", V(0, -0.042, 0.019), h.n, {0.0215, 0.0185, 0.0155}, 6, 12);
      lump("spot", V(0, -0.0365, 0.034), h.n, {0.0095, 0.0068, 0.005}, 4, 8);
      for (const double e : {1, -1}) {
        lump("main", V(e * 0.038, 0.044, 0.006), nf(e * 0.2, 0.2, 1), {0.0155, 0.0165, 0.007}, 5, 9);
        lump("spot", V(e * 0.038, 0.042, 0.0115), nf(e * 0.2, 0.2, 1), {0.0082, 0.0092, 0.004}, 3, 7);
        lump("gold", V(e * 0.0195, 0.002, 0.0235), nf(e * 0.35, 0, 1), {0.0088, 0.0066, 0.005}, 4, 8);
        lump("spot", V(e * 0.0195, 0.002, 0.0275), nf(e * 0.35, 0, 1), {0.0034, 0.0058, 0.003}, 3, 6);
        sweep(c.m("spot"), {V(e * 0.011, -0.004, 0.027), V(e * 0.014, -0.022, 0.028), V(e * 0.018, -0.036, 0.025)}, 0.0024, s, {.cols = 4, .caps = true});
        lump("spot", V(e * 0.013, 0.03, 0.022), h.n, {0.0065, 0.005, 0.0022}, 2, 6);
      }
      // paws: two down the front; the tail behind. They lie on the skin and go with it
      const Sewn cloth = overCloth(c);
      if (!c.torn()) for (const V3& paw : List<V3>{{FRONT + 0.72, t.m("waist", 0.05), 0.24}, {FRONT - 0.95, t.m("waist", 0.02), 0.27}}) {
        const double a = paw[0], len = paw[2];
        const Vec3 p0 = on(t, paw[1], a, O + 0.004).p;
        const List<Stitch> qs = each(spread(0, 1, 6), [&](double f) {
          const double y = p0.y - len * f;
          return f < 0.3 ? Stitch{on(t, t.tOf(y), a, O + 0.004 + 0.02 * f).p, {}, skinAt(t, t.tOf(y))} : cloth(a, y, 0.0125);
        });
        const Vec3 u(-sin(a), 0, cos(a)), out(cos(a), 0, sin(a));
        sweep(c.m("main"), pointsOf(qs), [](double f) { return Girth(0.021 - 0.004 * sin(PI * f) + 0.004 * smoothstep(0.8, 1, f), 0.0095); }, weightsOf(qs), {.cols = 9, .caps = true, .up = u});
        const Vec3 e = qs[5].p;
        for (const double x : {-0.013, 0.0, 0.013}) sweep(c.m("gold"), {e.clone().addScaledVector(u, x), e.clone().addScaledVector(u, x * 1.1).add(Vec3(0, -0.017, 0)).addScaledVector(out, 0.003)}, [](double f) { return 0.0044 * (1 - 0.8 * f); }, qs[5].s, {.cols = 5, .caps = true});
      }
      const List<Stitch> tail = each(spread(0, 1, 7), [&](double f) { return cloth(BACK + 0.08 * sin(f * 3), t.sOf(waist) - 0.06 - (c.torn() ? 0.2 : 0.46) * f, 0.011 + 0.008 * f); });
      sweep(c.m("main"), pointsOf(tail), [](double f) { return 0.0105 - 0.001 * f; }, weightsOf(tail), {.cols = 8, .caps = true});
      for (const int i : {2, 3, 4}) ball(c.m("spot"), xf(tail[i].p.toArray(), {0, 0, 0}, {0.0122, 0.0085, 0.0122}), tail[i].s, {.rows = 4, .cols = 8});
      ball(c.m("spot"), xf(tail[6].p.toArray(), {0, 0, 0}, {0.0122, 0.021, 0.0122}), tail[6].s, {.rows = 5, .cols = 8});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.01), c.t.torso.m("chest", -0.02)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "bandcuirass",
    .slot = "top",
    .filed = filed("ancient nile"),
    .label = "Banded cuirass",
    .about = "A corselet of linen glued in many layers and wound with stiff bands of red, blue and green, from under the arms to the hips, two straps over the shoulders and a gilt falcon spreading its wings across the breast: a charioteer, an archer of the guard, anybody paid in bread and beer to stand in front of a door.",
    .walks = {"guard", "rogue", "gentry", "traveller"},
    .tags = {"outer", "skirted", "sleeveless", "armor"},
    .channels = {{"main", linen("Glued linen")}, {"band", {.label = "Red bands", .color = "#a83a2a", .kind = "leather"}}, {"second", {.label = "Blue bands", .color = "#2f5f8a", .kind = "leather"}}, {"third", {.label = "Green bands", .color = "#3f7a55", .kind = "leather"}}, {"gold", gold()}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.outer, waist = t.m("waist", -0.02);
      const StrapLine line = strapLine(c, 0.13, 0.055, 0.035, 1, 0.044);
      const char* const CH[] = {"band", "main", "second", "main", "third", "main"};
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      rims(c, "band", *line.cut, [=] { return O; }, 0.0038);
      piping(c, "band", t, [&](double f) { return V2{line.cut->neck(f * TAU), f * TAU}; }, O, 0.0038, 48, 5);
      // the bands, each lapping over the one under it
      const double lo = waist, hi = t.m("chest", 0.005), n = 9;
      for (int i = 0; i < n; i++) {
        if (c.torn() && i % 4 == 2) continue;
        c.loft(CH[i % 6], t, {.from = lerp(lo, hi, i / n), .to = lerp(lo, hi, (i + 1) / n), .cols = 48, .steps = 3, .offset = [=](double k) { return O + 0.0016 + 0.0036 * k; }, .lipEnd = 0.003, .tear = false});
      }
      // the falcon: wings of three rows of feathers curving up from the middle to the straps
      if (!c.torn()) for (const double s : {1, -1}) for (int r = 0; r < 3; r++) {
        const double N = 8, R = 0.026;
        for (int i = 0; i < N - r; i++) {
          const double f = (i + 0.7) / N, x = FRONT + s * lerp(0.05, 0.8, f), y = t.m("chest", 0.03 + 0.024 * sin(f * 2.3) - R * r * 0.8);
          const Pt q = on(t, y, x, O + 0.0062 + 0.0007 * (2 - r));
          const Vec3 dir = Y.clone().multiplyScalar(-1).addScaledVector(X, -s * (0.1 + 0.55 * f)).normalize(), u = Vec3().crossVectors(dir, q.n).normalize();
          const auto along = [&](double by) { return q.p.clone().addScaledVector(dir, by); };
          sweep(c.m(r == 1 ? "second" : "gold"), {along(-0.011), along(0.006), along(0.0175)}, [](double k) { return Girth(0.0092 * pow(sin(PI * lerp(0.3, 0.92, k)), 0.6), 0.0017); }, skinAt(t, y), {.cols = 6, .caps = true, .up = u});
        }
      }
      const double y = t.m("chest", 0.02);
      const Pt q = on(t, y, FRONT, O + 0.0095);
      const Skin sk = skinAt(t, y);
      ball(c.m("gold"), facing(q.p, q.n, {0.0135, 0.026, 0.0068}), sk, {.rows = 6, .cols = 10});
      ball(c.m("gold"), facing(q.p.clone().addScaledVector(Y, 0.031), q.n, {0.0105, 0.0105, 0.008}), sk, {.rows = 5, .cols = 9});
      ball(c.m("band"), facing(q.p.clone().addScaledVector(Y, 0.052), q.n, {0.0125, 0.0125, 0.004}), sk, {.rows = 4, .cols = 11});
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.03 : 0.1), .offset = O, .flare = 0.08, .rows = 8, .cols = 52, .bloom = 0.004});
      skirt(c, "main", shape);
      const double rows[] = {0.1, 0.42, 0.74};
      for (int i = 0; i < 3; i++) skirt(c, CH[(i * 2) % 6], shape.with({.range = V2{rows[i], rows[i] + 0.2}, .extra = 0.0034, .lip = 0.002}));
      c.loft("gold", t, {.from = waist - 0.011 / L, .to = waist + 0.011 / L, .cols = 48, .steps = 3, .offset = [=](double k) { return O + 0.0052 + 0.003 * sin(PI * k); }});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.03)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "netdress",
    .slot = "top",
    .filed = filed("ancient nile"),
    .label = "Sheath with a net of beads",
    .about = "A plain close sheath of linen from under the breast to the ankle on two narrow straps, and over all of it a net of blue and red glazed beads in lozenges, with a heavy fringe that clicks: a singer in the temple, a rower on the king's pleasure boat, a lady who means to be heard coming.",
    .walks = {"performer", "gentry", "townsfolk"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", linen()}, {"bead", blue("Blue beads")}, {"second", red("Red beads")}, {"gold", gold("Gilt drops")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top, waist = t.m("waist", -0.02);
      const StrapLine line = strapLine(c, 0.13, 0.095, 0.075, 1, 0.026);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      bustLines(c, "ink", [=] { return O; });
      c.loft("second", t, {.from = [=](double th) { return line(th) - 0.013 / L; }, .to = [=](double th) { return line(th) + 0.001 / L; }, .cols = 48, .steps = 3, .offset = [=](double k) { return O + 0.0012 + 0.0022 * sin(PI * k); }, .tear = false});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.34 : 0.13, .offset = O, .flare = 0.05, .rows = 24, .cols = 64, .clear = 0.014, .seat = 0.07});
      const auto gone = [&c](int i) { return lost(c, i, 0.45); };
      // the net on the skirt: beads on a thread along every side of every lozenge
      const auto net = [=, &c](const Sewn& at) {
        const double N = 10, rows = 6;
        for (int r = 0; r < rows; r++) for (int i = 0; i < N; i++) for (const double s : {1, -1}) {
          if (gone(r * 40 + i * 2 + (s > 0 ? 1 : 0))) continue;
          const double a0 = FRONT + ((i + (r % 2) / 2.0) / N) * TAU, a1 = a0 + (s * TAU) / N / 2, v0 = 0.02 + (0.9 * r) / rows, v1 = 0.02 + (0.9 * (r + 1)) / rows;
          const List<Stitch> qs = each(spread(0, 1, 6), [&](double f) { return at(lerp(a0, a1, f), lerp(v0, v1, f), s > 0 ? 0.0056 : 0.0044); });
          sweep(c.m("bead"), pointsOf(qs), Girth(0.0056, 0.0026), weightsOf(qs), {.cols = 6, .caps = true, .up = Vec3().crossVectors(qs[2].n, qs[5].p.clone().sub(qs[0].p)).normalize()});
          if (s > 0) ball(c.m(r % 2 ? "gold" : "second"), facing(qs[0].p.clone().addScaledVector(qs[0].n, 0.0012), qs[0].n, {0.0115, 0.0115, 0.0046}), qs[0].s, {.rows = 4, .cols = 8});
        }
        for (int i = 0; i < 24; i++) {
          if (gone(700 + i)) continue;
          const Stitch q = at(FRONT + (i / 24.0) * TAU, 0.94, 0.0042);
          sweep(c.m(i % 2 ? "gold" : "bead"), {q.p, q.p.clone().addScaledVector(Y, -0.046).addScaledVector(q.n, 0.002)}, [](double f) { return 0.0052 + 0.0022 * f; }, q.s, {.cols = 6, .caps = true});
        }
      };
      skirt(c, "main", shape.with({.sewn = net}));
      skirt(c, "second", shape.with({.range = V2{0.915, 0.94}, .extra = 0.0034, .lip = 0}));
      // and on the body
      const double M = 10;
      const int R = 2;
      const auto y = [&](int r) { return lerp(waist, t.m("chest", -0.02), double(r) / R); };
      for (int r = 0; r < R; r++) for (const double s : {1, -1}) for (int i = 0; i < M; i++) {
        if (gone(400 + r * 30 + i * 2 + (s > 0 ? 1 : 0))) continue;
        const double a0 = FRONT + ((i + (r % 2) / 2.0) / M) * TAU;
        piping(c, "bead", t, [&](double f) { return V2{lerp(y(r), y(r + 1), f), a0 + s * (f * TAU) / M / 2}; }, O + 0.0018, 0.0052, 5, 5);
      }
      for (int r = 0; r <= R; r++) for (int i = 0; i < M; i++) {
        if (gone(500 + r * 30 + i)) continue;
        const Pt q = on(t, y(r), FRONT + ((i + (r % 2) / 2.0) / M) * TAU, O + 0.0062);
        ball(c.m(r % 2 ? "gold" : "second"), facing(q.p, q.n, {0.0115, 0.0115, 0.0046}), skinAt(t, y(r)), {.rows = 4, .cols = 8});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.0)), underBriefsCovers(c)); },
  });

  // ---- legs and feet -------------------------------------------------------------------------------

  registerPart({
    .id = "fieldcloth",
    .slot = "bottom",
    .filed = filed("ancient nile"),
    .label = "Field hand's kilt",
    .about = "A short piece of unbleached linen wound once round the hips, its two corners pulled through and knotted in front with a tongue of cloth hanging down between: for treading mud, hauling stone, poling a boat, and quick to wring out.",
    .walks = {"labourer", "rogue", "guard", "traveller", "townsfolk", "performer"},
    .channels = {{"main", {.label = "Unbleached linen", .color = "#d9ccaa"}}, {"trim", {.label = "Selvedge", .color = "#a8925f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.002, top = t.m("belt", 0.02);
      const bool slip = c.has("top", "skirted");
      underBriefs(c, "main");
      const auto corners = [](double th) { return 0.075 * pow(near(th, FRONT, 0.9), 1.2) - 0.018 * near(th, BACK, 1.2); };
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.d.hipY - (c.torn() ? 0.16 : 0.25), .offset = B, .flare = slip ? 0.04 : 0.12, .pleats = 5, .pleatDepth = slip ? 0.003 : 0.008, .hemFn = corners, .rows = 10, .cols = 60, .bloom = 0.004, .clear = 0.02, .seat = 0.05});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.93, 0.985}, .extra = 0.0012, .lip = 0}));
      const double lo = top - 0.022 / L, hi = top + 0.012 / L;
      const auto over = [=](double k) { return B + 0.002 + (slip ? 0.003 : 0.009) * sqrt(max(0, sin(PI * k))); };
      c.loft("main", t, {.from = lo, .to = hi, .cols = 44, .steps = 5, .offset = [=](double k, double th) { return over(k) + 0.0012 * sin(th * 4 + k * 5); }});
      if (slip) return;
      strokes(c, "ink", t, [=](double, double tt) { return over((tt - lo) / (hi - lo)) + 0.0014; }, {{lerp(lo, hi, 0.4), lerp(lo, hi, 0.6), FRONT + 0.4, FRONT + 3.2}, {lerp(lo, hi, 0.66), lerp(lo, hi, 0.42), FRONT + 2.8, FRONT + 5.9}}, {.width = 0.0018, .n = 16});
      // folds that run to the knot, the tongue, the knot
      strokes(c, "ink", t, [=] { return B + 0.004; }, {{top - 0.03 / L, top - 0.075 / L, FRONT + 0.2, FRONT + 0.75}, {top - 0.03 / L, top - 0.075 / L, FRONT - 0.2, FRONT - 0.75}}, {.width = 0.0022});
      if (!c.torn()) {
        const SkirtOpts tongue = shape.with({.pleats = 0, .theta = V2{FRONT - 0.17, FRONT + 0.17}, .hemFn = HemFn([] { return 0.02; }), .cols = 6, .extra = 0.006, .lip = 0.003});
        skirt(c, "main", tongue);
        skirt(c, "trim", tongue.with({.range = V2{0.92, 0.985}, .extra = 0.0074, .lip = 0}));
      }
      const Pt k = on(t, top - 0.006 / L, FRONT, B + 0.014);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("main"), facing(k.p, k.n, {0.024, 0.02, 0.014}), hips, {.rows = 6, .cols = 11});
      for (const double s : {1, -1}) sweep(c.m("main"), {k.p, k.p.clone().add(Vec3(s * 0.034, 0.008, -0.002)), k.p.clone().add(Vec3(s * 0.058, -0.012, -0.008))}, [](double f) { return Girth(0.0125 * (1 - 0.35 * f), 0.0045); }, hips, {.cols = 6, .caps = true, .up = Y});
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "starchedkilt",
    .slot = "bottom",
    .filed = filed("ancient nile"),
    .label = "Long kilt with a starched front",
    .about = "A kilt of sheer pleated linen to the calf over a short one, with a stiff three-cornered panel starched to stand out in front like the side of a pyramid and a coloured sash under the belly: an overseer, a judge, a man who has not lifted anything since the last flood.",
    .walks = {"gentry", "learned", "performer", "townsfolk", "guard"},
    .channels = {{"main", linen("Pleated linen")}, {"panel", {.label = "Starched panel", .color = "#fbf8ee"}}, {"sash", {.label = "Sash", .color = "#2f7a9a"}}, {"trim", {.label = "Gilt edge", .color = "#d9ad45", .kind = "braid"}}, {"ink", pleatInk()}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.002, top = t.m("belt", 0.035);
      const bool slip = c.has("top", "skirted");
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.5 : 0.3, .offset = B, .flare = slip ? 0.05 : 0.16, .pleats = 24, .pleatDepth = slip ? 0.002 : 0.008, .sharp = !slip, .rows = 18, .cols = 96, .bloom = 0.004, .clear = 0.022, .seat = 0.07});
      skirt(c, "main", shape);
      if (!slip) skirtLines(c, "ink", shape, beside(pleatLines(shape, 1), 0.42), {0.04, 0.96}, 0.0036);
      skirt(c, "trim", shape.with({.range = V2{0.965, 0.995}, .extra = 0.0014, .lip = 0}));
      c.loft("sash", t, {.from = [=](double th) { return top - (0.034 + 0.016 * near(th, FRONT, 1.1)) / L; }, .to = [=](double th) { return top + (0.01 + 0.012 * near(th, BACK, 1.2)) / L; }, .cols = 48, .steps = 5, .offset = [=](double k) { return B + 0.002 + 0.0055 * sqrt(max(0, sin(PI * k))); }});
      if (slip || c.has("belt", "apron")) return;
      // the panel: a point at the belt, widest below, held well out by its starch
      const auto panel = [&c](const Sewn& place) {
        const auto at = [&](double u, double f, double e = 0) { return place(FRONT + u * (0.05 + 0.36 * f), 0.62 * f, 0.015 + 0.012 * f + e); };
        for (const double o : {1, -1}) sheet(c.m("panel"), 12, 14, [&](double u, double v, Vec3& q) { q = at(u * 2 - 1, v, o > 0 ? 0 : -0.004).p; }, [&](const Vec3&, double u, double v) { return at(u * 2 - 1, v).s; }, o > 0 ? Z : Vec3(0, 0, -1));
        const auto edge = [&](const List<Stitch>& qs, const Vec3& up) { sweep(c.m("trim"), pointsOf(qs), Girth(0.0075, 0.0034), weightsOf(qs), {.cols = 6, .caps = true, .up = up}); };
        for (const double e : {1, -1}) edge(each(spread(0.02, 1, 13), [&](double f) { return at(e, f, 0.001); }), X);
        edge(each(spread(-1.02, 1.02, 11), [&](double u) { return at(u, 1, 0.002); }), Y);
      };
      skirt(c, "main", shape.with({.pleats = 0, .on = c.hung.empty() ? Lines() : c.hung.back().lines, .sewn = panel, .unseen = true}));
      const Pt k = on(t, top - 0.02 / L, FRONT, B + 0.012);
      ball(c.m("sash"), facing(k.p, k.n, {0.019, 0.016, 0.011}), skinAt(t, top), {.rows = 5, .cols = 9});
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "reedsandals",
    .slot = "boots",
    .filed = filed("ancient nile"),
    .label = "Reed sandals with a turned-up toe",
    .about = "Soles sewn of papyrus and palm leaf in long rows, their points turned up and back like the prow of a boat, a thong up between the toes to a band over the instep: carried in the hand on the way, put on at the door.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "guard", "rogue", "performer", "traveller"},
    .channels = {{"main", {.label = "Straps", .color = "#c9a65a", .kind = "straw"}}, {"sole", {.label = "Reed sole", .color = "#d9c288", .kind = "straw"}}, {"edge", {.label = "Bound edge", .color = "#8f7240", .kind = "straw"}}},
    .build = [](Ctx& c) {
      const BootSpec reed{.off = 0.0024, .top = 0, .sole = 0.011, .margin = 0.004, .crisp = 0.24, .toe = Toe::Point};
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, reed);
        const double H = reed.sole, k = sh.ft, x = c.d.hipX * sgn, toe = sgn > 0 ? 180 - 63 : 63;
        const Skin& hb = c.rigid(sh.footBone);
        const Skin& tb = c.rigid(boots::sideBone(side, "Toes"));
        const auto at = [&](double z, double a, double e = 0.003) {
          Pt q;
          sh.foot.surf(sh.fz(z), a * DEG, q.p, q.n);
          q.p.addScaledVector(q.n, e);
          return q;
        };
        sole(sh, "sole");
        // the prow
        const Vec3 tip = footEdge(sh, Vec3(x, H * 0.5, 0.06 * k), Vec3(-0.1 * sgn, 0, 1).normalize());
        const auto from = [&](double y, double z) { return tip.clone().add(Vec3(0, y, z)); };
        if (!(c.torn() && sgn > 0)) sweep(c.m("sole"), {from(0, -0.024 * k), from(0.002, 0.004 * k), from(0.02 * k, 0.022 * k), from(0.043 * k, 0.018 * k), from(0.05 * k, 0.0)}, [=](double f) { return Girth(0.017 * k * (1 - 0.72 * f), 0.0052 * k * (1 - 0.4 * f)); }, tb, {.cols = 8, .caps = true, .up = X});
        for (int i = 0; i < 7; i++) {
          Vec3 e = footEdge(sh, Vec3(x, H * 0.55, lerp(-0.03, 0.11, i / 6.0) * k), Vec3(sgn, 0, 0));
          ball(c.m("edge"), facing(e.add(Vec3(sgn * reed.margin, 0, 0)), Vec3(sgn, 0, 0), {0.0036 * k, 0.0056, 0.0022}), hb, {.rows = 3, .cols = 6});
        }
        // a thong between the toes, to a band across the instep
        const Vec3 post = at(0.1285, toe, 0.0036).p;
        const Pt inst = at(0.062, 90, 0.004);
        sweep(c.m("main"), {Vec3(post.x, H - 0.003, post.z), post}, 0.0042 * k, tb, {.cols = 6, .caps = true});
        seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.1285, 0.062, f)), lerp(toe, 90, pow(f, 1.4)) * DEG}; }, 0.0026, 0.0045 * k, 12);
        seam(sh, "main", [&](double f) { return V2{sh.fz(0.05 + 0.014 * sin(PI * f)), lerp(4, 176, f) * DEG}; }, 0.0028, 0.0066 * k, 14);
        ball(c.m("main"), facing(inst.p, inst.n, {0.009 * k, 0.009 * k, 0.005}), hb, {.rows = 4, .cols = 8});
        if (c.ragged()) return;
        const Vec3 heel(x, 0.044, -0.004 * k);
        List<Vec3> pts{at(0.05, sgn > 0 ? 18 : 162).p};
        for (int i = 0; i <= 12; i++) {
          const double a = lerp(-26, 206, i / 12.0) * DEG;
          const Vec3 dir(cos(a) * sgn, 0, -sin(a));
          pts.push_back(footEdge(sh, heel, dir).addScaledVector(dir, 0.0018));
        }
        pts.push_back(at(0.05, sgn > 0 ? 162 : 18).p);
        boots::strap(c.m("main"), pts, hb, 0.0042, 0.0017, Y);
      });
    },
  });

  // ---- on the head ---------------------------------------------------------------------------------

  registerPart({
    .id = "warcrown",
    .slot = "hat",
    .filed = filed("ancient nile"),
    .label = "Blue war crown",
    .about = "A tall helmet of blue leather that swells out over each ear like a pair of wings and is studded all over with little gold rings, a cobra rearing on the brow, two ribbons down the back: worn in a chariot, at the head of everybody, where the arrows are.",
    .walks = {"gentry", "guard"},
    .channels = {{"main", {.label = "Blue leather", .color = "#2b4f94", .kind = "leather"}}, {"gold", gold()}, {"eye", red("Eyes")}, {"ribbon", {.label = "Ribbons", .color = "#f1ecdd"}}},
    .hat = HatDef{.line = 0.7, .hair = "hide"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003;
      const Mat4 m = bandFrame(c, line - 0.014, g, {.tilt = -9});
      const List<V2> prof{{1.02, -0.008}, {1.055, 0.0}, {1.07, 0.05}, {1.06, 0.1}, {0.99, 0.146}, {0.84, 0.184}, {0.6, 0.212}, {0.32, 0.228}, {0, 0.233}};
      // it rakes back as it rises, and has an edge from the temple up and over on each side
      const auto form = [](Vec3& p, double a) {
        const double u = smoothstep(0.02, 0.2, p.y), side = pow(abs(cos(a)), 5);
        p.x *= 1 + 0.17 * side * sin(PI * min(1, p.y / 0.2));
        p.z -= 0.3 * u;
        p.z *= 1 - 0.06 * u;
      };
      lathe(c.m("main"), prof, m, hd, {.cols = 44, .warp = form});
      const auto R = [&](double y) {
        for (size_t i = 1; i + 1 < prof.size(); i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]));
        return 0.0;
      };
      const auto V = [&](double a, double y, double e = 0) {
        Vec3 p(R(y) * cos(a), y, R(y) * sin(a));
        form(p, a);
        const double r = either(hypot(p.x, p.z), 1);
        p.x *= 1 + e / r, p.z *= 1 + e / r;
        return p.applyMatrix4(m);
      };
      lathe(c.m("gold"), {{1.03, -0.012}, {1.078, -0.008}, {1.088, 0.012}, {1.066, 0.018}}, m, hd, {.cols = 44});
      // the edges, piped
      for (const double s : {1, -1}) sweep(c.m("main"), each(spread(0.02, 0.222, 12), [&](double y) { return V(s > 0 ? 0 : PI, y, 0.008); }), 0.0052 * hs, hd, {.cols = 6, .caps = true});
      int i = 0;
      for (const auto& [y, n] : List<V2>{{0.045, 18}, {0.079, 18}, {0.113, 17}, {0.146, 15}, {0.177, 11}, {0.203, 7}}) for (int k = 0; k < n; k++) {
        i++;
        const double a = ((k + mod(y * 100, 1)) / n) * TAU + 0.12;
        if (abs(cos(a)) > 0.985 || lost(c, i)) continue;
        const Vec3 p = V(a, y, 0.006), o = p.clone().sub(V(a, y, -0.3)).normalize();
        ball(c.m("gold"), facing(p, o, {0.0072 * hs, 0.0072 * hs, 0.0026 * hs}), hd, {.rows = 3, .cols = 8});
      }
      if (!c.torn()) cobra(c, "gold", "eye", V(FRONT, 0.018, 0.05), Z, 1.25 * hs, hd);
      // the ribbons from the back edge
      if (!c.ragged()) for (const double s : {1, -1}) {
        const Vec3 q = V(BACK + s * 0.07, 0.0, 0.02);
        const double y1 = c.d.shoulderY - 0.02;
        sweep(c.m("ribbon"), {q, q.clone().add(Vec3(s * 0.008, -0.05, -0.018)), Vec3(q.x + s * 0.018, lerp(q.y, y1, 0.6), q.z - 0.03), Vec3(q.x + s * 0.024, y1, q.z - 0.038)}, Girth(0.011 * hs, 0.0016 * hs), hd, {.cols = 6, .caps = true, .up = X});
      }
    },
  });

  registerPart({
    .id = "lotusband",
    .slot = "hat",
    .filed = filed("ancient nile"),
    .label = "Headband with a lotus",
    .about = "A band of beads and petals tied round the head, or the wig, with a blue lotus laid along the crown so that the flower hangs over the brow and can be smelled all evening: a guest at a banquet, a musician, a dancer.",
    .walks = {"performer", "gentry", "townsfolk", "learned"},
    .channels = {{"main", gold("Band")}, {"bead", blue("Beads")}, {"petal", {.label = "Petals", .color = "#8fb0e0"}}, {"heart", {.label = "Heart of the flower", .color = "#e8b62c"}}, {"stem", {.label = "Stem & sepals", .color = "#5f8a4a"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.05, 0.02}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.03;
      const Skin& hd = c.rigid(Head);
      const Fit over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.002; };
      const auto at = [&](double t, double th, double e) { return onHead(c, t, th, (over(th, t) + e) / hs); };
      hoop(c, "main", t0 - 0.018, t0 + 0.034, above(over, 0), 0.003, 40);
      for (int i = 0; i < 26; i++) {
        if (lost(c, i)) continue;
        const Pt q = at(t0 + 0.008, (i / 26.0) * TAU, 0.0042);
        ball(c.m(i % 2 ? "bead" : "petal"), facing(q.p, q.n, {0.0078 * hs, 0.0108 * hs, 0.0028 * hs}), hd, {.rows = 3, .cols = 7});
      }
      if (c.torn()) return;
      // the stem over the crown, the flower open over the brow
      List<Vec3> stem = each(spread(t0 + 0.05, 0.97, 7), [&](double t) { return at(t, BACK, 0.007).p; });
      for (const double t : spread(0.98, t0 + 0.06, 8)) stem.push_back(at(t, FRONT, 0.007).p);
      sweep(c.m("stem"), stem, 0.0052 * hs, hd, {.cols = 6, .caps = true});
      const Vec3 root = at(t0 + 0.06, FRONT, 0.012).p, down = at(t0 - 0.03, FRONT, 0.02).p.sub(root).normalize().addScaledVector(Z, 0.55).normalize();
      const Vec3 side = Vec3().crossVectors(down, Z).normalize(), up = Vec3().crossVectors(side, down).normalize();
      struct Whorl { int n; double open, len, w; const char* ch; };
      for (const auto& [n, open, len, w, ch] : {Whorl{7, 0.78, 0.05, 0.0105, "petal"}, Whorl{7, 0.42, 0.047, 0.0092, "petal"}, Whorl{5, 0.98, 0.042, 0.0085, "stem"}}) for (int i = 0; i < n; i++) {
        const double a = ((i + (open < 0.5 ? 0.5 : 0)) / n) * TAU;
        const Vec3 r = side.clone().multiplyScalar(cos(a)).addScaledVector(up, sin(a));
        const auto P = [&, open = open, len = len](double f) { return root.clone().addScaledVector(down, len * hs * f * (1 - 0.25 * open * f)).addScaledVector(r, len * hs * open * f * (0.5 + 0.5 * f) * 0.85); };
        sweep(c.m(ch), each({0, 0.35, 0.7, 1}, P), [&, w = w](double f) { return Girth(w * hs * pow(max(0, sin(PI * lerp(0.2, 0.97, f))), 0.8), 0.002 * hs); }, hd, {.cols = 6, .caps = true, .up = Vec3().crossVectors(r, down).normalize()});
      }
      ball(c.m("heart"), facing(root.clone().addScaledVector(down, 0.017 * hs), down, {0.0095 * hs, 0.0095 * hs, 0.011 * hs}), hd, {.rows = 5, .cols = 9});
    },
  });

  registerPart({
    .id = "bagkerchief",
    .slot = "hat",
    .filed = filed("ancient nile"),
    .label = "Linen bag kerchief",
    .about = "A square of linen tied tight across the brow and behind the ears, the rest of it gathered in a bag at the nape: brickmakers, bakers, nurses, embalmers, soldiers off duty, and the king when nobody is looking.",
    .walks = {"labourer", "townsfolk", "rogue", "guard", "traveller", "performer", "learned"},
    .channels = {{"main", linen()}, {"stripe", {.label = "Stripes", .color = "#8fa0ad"}}, {"ink", INK}},
    .hat = HatDef{.hair = "hide", .hidesEars = false},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, tF = c.t.head.m("hairline") - 0.004, g = 0.006 * hs;
      const Skin& hd = c.rigid(Head);
      const Line from = [=](double th) {
        const double a = asideOf(th) / DEG;
        return a < 62 ? tF : a < 84 ? lerp(tF, 0.62, smoothstep(62, 84, a)) : lerp(0.62, 0.2, smoothstep(96, 140, a));
      };
      c.loft("main", "head", {.from = from, .to = 1, .rows = 18, .cols = 48, .offset = [=](double k, double th) { return g + (0.004 * sin(th * 9) * near(th, BACK, 1.6) * (1 - k) + 0.006 * near(th, BACK, 1.3) * sin(PI * min(1, k * 1.4))) * hs; }, .lipStart = 0.005});
      hoop(c, "main", tF, tF + 0.045, g + 0.0012 * hs, 0.0032 * hs, 26, V2{FRONT - 1.25, FRONT + 1.25});
      if (!c.ragged()) for (const double y : {0.062, 0.15, 0.24}) hoop(c, "stripe", tF + y, tF + y + 0.04, g + 0.0009 * hs, 0.0008 * hs, 30, V2{FRONT - 1.35 - y, FRONT + 1.35 + y});
      // the bag
      const Vec3 p = onHead(c, 0.24, BACK, 0.012).p;
      const auto off = [&](double x, double y, double z) { return p.clone().add(Vec3(x * hs, y * hs, z * hs)); };
      const auto bulge = [=](double f) {
        const double k = pow(max(0, sin(PI * lerp(0.14, 0.93, f))), 0.7);
        return Girth(0.052 * hs * k, 0.03 * hs * k);
      };
      sweep(c.m("main"), {off(0, 0.05, 0.012), off(0, 0.018, -0.012), off(0, -0.022, -0.018), off(0, -0.062, -0.01), off(0, -0.082, -0.004)}, bulge, hd, {.cols = 14, .caps = true, .up = X});
      for (const double x : {-0.5, 0.0, 0.5}) sweep(c.m("ink"), each({0.02, -0.02, -0.055}, [&](double y) { return off(x * 0.055, y, -0.046 + 0.018 * abs(x) + (y < -0.04 ? 0.01 : 0)); }), 0.0017 * hs, hd, {.cols = 4, .caps = true});
      if (!c.torn()) for (const double s : {1, -1}) sweep(c.m("main"), {off(s * 0.012, 0.026, -0.03), off(s * 0.034, 0.006, -0.05), off(s * 0.042, -0.034, -0.046)}, [=](double f) { return Girth(0.0092 * hs * (0.6 + 0.5 * f), 0.002 * hs); }, hd, {.cols = 6, .caps = true, .up = X});
    },
  });

  registerPart({
    .id = "disccrown",
    .slot = "hat",
    .filed = filed("ancient nile"),
    .label = "Crown of horns and a disc",
    .about = "A gold circlet with a cobra at the brow, and standing on it the horns of a cow with the disc of the sun between them: a queen on the great days, a goddess in a procession, and the girl who plays her.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .channels = {{"main", gold()}, {"disc", {.label = "Disc", .color = "#d9582a", .kind = "metal"}}, {"bead", blue("Beads")}, {"eye", red("Eyes")}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.03, 0.06}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.005;
      const Skin& hd = c.rigid(Head);
      const Fit over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.002; };
      const auto at = [&](double t, double th, double e) { return onHead(c, t, th, (over(th, t) + e) / hs); };
      hoop(c, "main", t0 - 0.02, t0 + 0.045, above(over, 0), 0.0036, 40);
      for (int i = 0; i < 22; i++) {
        if (c.ragged() && i % 4 == 1) continue;
        const Pt q = at(t0 + 0.012, (i / 22.0) * TAU + 0.07, 0.0048);
        ball(c.m("bead"), facing(q.p, q.n, {0.0072 * hs, 0.0085 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 7});
      }
      cobra(c, "main", "eye", at(t0 + 0.02, FRONT, 0.005).p, Z, 1.0 * hs, hd);
      if (c.torn()) return;
      // a low drum on the crown of the head, and on it horns and disc
      const Vec3 top = at(1, FRONT, 0).p;
      const double y0 = top.y - 0.022 * hs, z0 = top.z + 0.004 * hs;
      const auto V = [&](double x, double y) { return Vec3(x * hs, y0 + y * hs, z0); };
      lathe(c.m("main"), {{0.05 * hs, 0}, {0.052 * hs, 0.004 * hs}, {0.046 * hs, 0.036 * hs}, {0.05 * hs, 0.042 * hs}, {0.0, 0.042 * hs}}, xf({0, y0, z0}), hd, {.cols = 22});
      ball(c.m("disc"), facing(V(0, 0.115), Z, {0.057 * hs, 0.057 * hs, 0.0085 * hs}), hd, {.rows = 8, .cols = 26});
      for (const double s : {1, -1}) sweep(c.m("main"), {V(s * 0.014, 0.04), V(s * 0.052, 0.062), V(s * 0.076, 0.108), V(s * 0.074, 0.16), V(s * 0.058, 0.205)}, [=](double f) { return 0.0108 * hs * (1 - 0.74 * pow(f, 1.3)); }, hd, {.cols = 8, .caps = true});
    },
  });

  // ---- the face, the neck --------------------------------------------------------------------------

  registerPart({
    .id = "kingsbeard",
    .slot = "beard",
    .filed = filed("ancient nile"),
    .label = "False beard of a king",
    .about = "A narrow plaited beard of goat hair and gold thread, straight or a little curved at the tip, held to the chin by a strap round the jaw: a sign of office, worn by whoever holds the office, whether or not they could grow one.",
    .walks = {"gentry", "learned"},
    .channels = {{"main", {.label = "Plait", .color = "#2a3a5a", .kind = "braid"}}, {"gold", gold("Gold thread")}, {"strap", {.label = "Strap", .color = "#2a211c", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, chin = c.t.head.m("chin"), len = (c.torn() ? 0.045 : 0.1) * hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 p = onHead(c, chin + 0.02, FRONT, 0.004).p;
      const auto P = [&](double f) { return p.clone().add(Vec3(0, -0.006 * hs - len * f, (0.004 + 0.018 * f * f + 0.006 * smoothstep(0.7, 1, f)) * hs)); };
      sweep(c.m("main"), each(spread(0, 1, 8), P), [=](double f) { return (0.0125 + 0.0045 * f) * hs * (f > 0.97 ? 0.82 : 1); }, hd, {.cols = 10, .caps = true});
      for (int i = 1; i < 7; i++) {
        const double f = i / 7.0, r = (0.0132 + 0.0045 * f) * hs;
        if ((c.ragged() && i % 3 == 0) || (c.torn() && f > 0.9)) continue;
        const Vec3 q = P(f);
        sweep(c.m("gold"), each(spread(0, TAU * (11.0 / 12), 12), [&](double a) { return q.clone().add(Vec3(cos(a) * r, 0.004 * hs * sin(a), sin(a) * r)); }), 0.0023 * hs, hd, {.closed = true, .cols = 5});
      }
      ball(c.m("gold"), xf({p.x, p.y - 0.004 * hs, p.z + 0.003 * hs}, {0, 0, 0}, {0.0145 * hs, 0.0072 * hs, 0.0145 * hs}), hd, {.rows = 5, .cols = 10});
      // the strap along the jaw to the ears
      for (const double s : {1, -1}) sweep(c.m("strap"), each(spread(0.08, 1.45, 9), [&](double a) { return onHead(c, lerp(chin + 0.02, 0.44, pow(a / 1.45, 1.7)), FRONT + s * a, 0.0025).p; }), 0.0024 * hs, hd, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "jackalmask",
    .slot = "mask",
    .filed = filed("ancient nile"),
    .label = "Jackal mask",
    .about = "A mask of painted wood and plaster with the long black muzzle and the tall ears of a jackal, gold round the eyes and inside the ears: the priest who wears it at the wrapping of the dead sees out through the throat, and speaks with somebody else's voice.",
    .walks = {"learned", "performer"},
    .tags = {"rigid", "eyes"},
    .channels = {{"main", {.label = "Black plaster", .color = "#23211f", .kind = "plastic"}}, {"gold", gold()}, {"eye", {.label = "Eyes", .color = "#f1ecdd", .kind = "plastic"}}, {"strap", {.label = "Ties", .color = "#d9ccaa"}}, {"ink", {.label = INK.label, .color = "#0d0b0a", .kind = INK.kind}}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, U = c.d.hh / 0.235, W = 80 * DEG;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const body::FaceInfo f = body::faceInfo(c);
      const Ease gap = faceGap(c, 0.0085 * U, 2.2);
      c.loft("main", "head", {
        .from = [=](double th) { return 0.03 + 0.2 * pow(asideOf(th) / W, 2.5); }, .to = [=, brow = head.m("brow")](double th) { return brow + 0.17 - 0.1 * pow(asideOf(th) / W, 3); },
        .rows = 18, .cols = 30, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double t) { return gap(th, t); }, .lipStart = 0.005, .lipEnd = 0.005,
      });
      Vec3 bridge, out;
      head.surf(head.m("nose"), FRONT, bridge, out);
      // the muzzle
      const Vec3 base(0, f.nose.y - 0.002 * U, bridge.z - 0.012 * U);
      const auto at = [&](double k, double x = 0, double y = 0) { return base.clone().add(Vec3(x * U, (0.004 - 0.03 * k + y) * U, 0.142 * k * U)); };
      const auto ry = [](double k) { return lerp(0.042, 0.0145, pow(k, 0.72)); };
      const auto rx = [](double k) { return lerp(0.041, 0.0125, pow(k, 0.7)); };
      sweep(c.m("main"), each(spread(0, 1, 11), [&](double k) { return at(k); }), [=](double k) { return Girth(ry(k) * U * (k > 0.96 ? 0.8 : 1), rx(k) * U * (k > 0.96 ? 0.8 : 1)); }, hd, {.cols = 14, .caps = true, .up = Y});
      ball(c.m("ink"), facing(at(1, 0, 0.006), Z, {0.0105 * U, 0.0088 * U, 0.0085 * U}), hd, {.rows = 5, .cols = 9});
      // the line of the mouth, the eyes, long and rimmed with gold
      for (const double s : {1, -1}) {
        sweep(c.m("gold"), each(spread(0.28, 0.96, 8), [&](double k) { return at(k, s * (rx(k) * 0.93 + 0.0008), -ry(k) * 0.42); }), 0.0021 * U, hd, {.cols = 4, .caps = true});
        const Vec3& e = s > 0 ? f.eyeL : f.eyeR;
        const double th = atan2(e.z - c.d.headZ, e.x);
        const auto q = [&](double dx, double dy, double o) {
          const double t = head.tOf(e.y + dy * U), h = th - (dx * s * U) / 0.075;
          Pt on;
          head.surf(t, h, on.p, on.n);
          on.p.addScaledVector(on.n, gap(h, t) + o);
          return on;
        };
        const Pt m = q(0.004, 0.008, 0.0015);
        ball(c.m("gold"), facing(m.p, m.n, {0.0205 * U, 0.0115 * U, 0.004 * U}), hd, {.rows = 4, .cols = 14});
        ball(c.m("eye"), facing(m.p.clone().addScaledVector(m.n, 0.0022 * U), m.n, {0.0142 * U, 0.0072 * U, 0.0036 * U}), hd, {.rows = 4, .cols = 12});
        ball(c.m("ink"), facing(m.p.clone().addScaledVector(m.n, 0.0042 * U), m.n, {0.0062 * U, 0.0066 * U, 0.0026 * U}), hd, {.rows = 4, .cols = 8});
        sweep(c.m("gold"), {q(0.018, 0.008, 0.002).p, q(0.034, 0.004, 0.0024).p, q(0.046, 0.007, 0.0022).p}, 0.0028 * U, hd, {.cols = 5, .caps = true});
        // the ear: tall, open to the front
        if (c.torn() && s < 0) continue;
        const Vec3 r = onHead(c, head.m("brow") + 0.13, FRONT - s * 0.62, 0.012).p, up = Vec3(s * 0.16, 1, -0.12).normalize();
        const auto E = [&](double y, double o = 0) { return r.clone().addScaledVector(up, y * hs).addScaledVector(Z, o * hs); };
        sweep(c.m("main"), {E(-0.024), E(0.02), E(0.06), E(0.098), E(0.124)}, [=](double k) { return Girth(0.0255 * hs * pow(max(0, sin(PI * lerp(0.3, 0.985, k))), 0.85), 0.0082 * hs * (1 - 0.5 * k)); }, hd, {.cols = 10, .caps = true, .up = X});
        sweep(c.m("gold"), {E(0.004, 0.0082), E(0.05, 0.0072), E(0.1, 0.0052)}, [=](double k) { return Girth(0.0132 * hs * pow(max(0, sin(PI * lerp(0.3, 0.97, k))), 0.85), 0.002 * hs); }, hd, {.cols = 7, .caps = true, .up = X});
        // the tie behind the ear
        const auto tie = [&](double k) {
          const double h = FRONT - s * lerp(W * 0.98, PI, k), t = 0.5 + 0.04 * k;
          return onHead(c, t, h, (hairOffsetAt(c, t, h) + 0.003) / hs).p;
        };
        sweep(c.m("strap"), each(spread(0, 1, 9), tie), 0.0034 * hs, hd, {.cols = 5});
      }
    },
  });

  registerPart({
    .id = "wingedpectoral",
    .slot = "neck",
    .filed = filed("ancient nile"),
    .label = "Winged pectoral",
    .about = "A gold plate cut out in the shape of a beetle with the wings of a falcon, inlaid with blue and red, hung on a double string of beads in front of the heart: for a vizier, for a general, and later for the journey.",
    .walks = {"gentry", "learned", "guard", "performer"},
    .channels = {{"main", gold()}, {"blue", blue()}, {"red", red()}, {"bead", {.label = "Beads", .color = "#3f8f86", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.115, .r = 0.0055, .heavy = 7, .n = 30, .start = -0.02});
      drawLoop(c, "main", l, 0.0028, 5);
      for (int i = 0; i < int(l.pts.size()); i++) {
        if (lost(c, i)) continue;
        const Vec3& p = l.pts[i];
        ball(c.m(i % 3 == 0 ? "red" : "bead"), facing(p, p.clone().sub(Vec3(0, p.y, -0.02)).normalize(), 0.0068), hangs(c, p), {.rows = 4, .cols = 7});
      }
      const Vec3 p = l.pts[l.low].clone().add(Vec3(0, -0.012, 0.006));
      const Skin s = hangs(c, p);
      const auto P = [&](double x, double y, double z = 0) { return p.clone().add(Vec3(x, y, z - 1.1 * x * x)); };
      // wings swept up on each side: three long feathers each, one under another, and a gold edge along the top
      const char* const feathers[] = {"main", "blue", "red", "bead"};
      for (const double e : {1, -1}) {
        if (c.torn() && e < 0) continue;
        for (int r = 0; r < 4; r++)
          sweep(c.m(feathers[r]), {P(e * 0.01, -0.004 - 0.0105 * r), P(e * (0.036 - 0.002 * r), -0.012 - 0.0112 * r, 0.001), P(e * (0.068 - 0.007 * r), 0.01 - 0.0135 * r), P(e * (0.088 - 0.012 * r), 0.038 - 0.0155 * r, -0.001)}, [=](double k) { return Girth(0.0066 * (1 - 0.3 * k), 0.003 - 0.0003 * r); }, s, {.cols = 6, .caps = true, .up = Y});
      }
      ball(c.m("blue"), facing(P(0, -0.014, 0.004), Z, {0.0165, 0.0225, 0.0095}), s, {.rows = 6, .cols = 12});
      ball(c.m("main"), facing(P(0, 0.01, 0.004), Z, {0.0125, 0.0085, 0.008}), s, {.rows = 5, .cols = 10});
      ball(c.m("red"), facing(P(0, 0.031, 0.003), Z, {0.0145, 0.0145, 0.0058}), s, {.rows = 4, .cols = 12});
      sweep(c.m("main"), {P(-0.0145, -0.011, 0.0085), P(0, -0.0115, 0.0142), P(0.0145, -0.011, 0.0085)}, 0.002, s, {.cols = 4});
      ball(c.m("main"), facing(P(0, -0.044, 0.003), Z, {0.012, 0.0085, 0.005}), s, {.rows = 4, .cols = 9});
    },
  });

  // ---- hip, belt and back --------------------------------------------------------------------------

  registerPart({
    .id = "hooksword",
    .slot = "hip",
    .filed = filed("ancient nile mideast"),
    .label = "Hook sword in the belt",
    .about = "A bronze sword whose blade goes straight for a hand and then swings out in a half moon, sharpened on the outside like an axe, pushed bare through a loop on a leather belt: it chops, it hooks a shield aside, and kings are painted holding one over people by the dozen.",
    .walks = {"guard", "rogue", "gentry"},
    .keeps = {{"hipL", "sword"}},
    .channels = {{"strap", {.label = "Belt & loop", .color = "#6a4026", .kind = "leather"}}, {"blade", {.label = "Bronze", .color = "#c08a3e", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2f2320", .kind = "plastic"}}, {"gold", gold()}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.02);
      const double th = 20 * DEG;
      const Pt a = hung(c, at, th, -0.03, 0.028);
      const Vec3 down(0.24, -0.83, -0.5), lean = down.clone().normalize(), out = a.n.clone().setY(0).normalize(), side = Vec3().crossVectors(down, out).normalize().negate();
      const Skin& sk = c.rigid(LeftHipGear);
      const auto P = [&](double y, double x = 0, double o = 0) { return a.p.clone().addScaledVector(lean, y).addScaledVector(side, x).addScaledVector(out, o); };
      // straight, then the half moon to the front, and the straight tip
      const auto arc = [&](double f) {
        const double u = smoothstep(0.3, 1, f);
        return P(lerp(0.02, 0.4, f), 0.062 * sin(PI * pow(u, 0.85)) * (u > 0 ? 1 : 0));
      };
      const double len = c.torn() ? 0.62 : 1;
      const auto edge = [=](double f) {
        const double g = f * len;
        return Girth(lerp(0.0095, 0.0215, smoothstep(0.32, 0.6, g)) * (1 - 0.86 * smoothstep(0.86, 1, g)), 0.0042);
      };
      sweep(c.m("blade"), each(spread(0, len, 16), arc), edge, sk, {.cols = 8, .caps = true, .up = side});
      if (!c.ragged()) sweep(c.m("gold"), each(spread(0.04, len * 0.86, 12), [&](double f) { return arc(f).addScaledVector(out, 0.0044); }), 0.0018, sk, {.cols = 4, .caps = true});
      c.keep("hipL", {.bone = LeftHipGear, .at = P(-0.05), .y = lean, .z = side, .pull = V3{0, -0.2, 0}}, [&] {
        sweep(c.m("grip"), {P(0.018), P(-0.02), P(-0.07), P(-0.1), P(-0.116)}, [](double f) { return 0.0102 + 0.0014 * sin(f * 9) + 0.004 * smoothstep(0.8, 1, f); }, sk, {.cols = 9, .caps = true});
        for (const double y : {0.016, -0.106}) ball(c.m("gold"), facing(P(y), lean, {0.0145, 0.0145, 0.0062}), sk, {.rows = 4, .cols = 10});
      });
      const Pt h = hanger(c, "strap", at, th, 0.014);
      sweep(c.m("strap"), {h.p, P(0.012, -0.013, 0.004), P(0.026, -0.0165, 0.003), P(0.026, 0, 0.0125), P(0.026, 0.0165, 0.003), P(0.012, 0.013, 0.004), h.p.clone().addScaledVector(side, 0.006)}, Girth(0.0085, 0.0019), sk, {.cols = 5, .up = Y});
    },
  });

  registerPart({
    .id = "beadapron",
    .slot = "belt",
    .filed = filed("ancient nile"),
    .label = "Gold belt with a bead apron",
    .about = "A broad belt of gold plates and, hanging from it in front, a long narrow panel of coloured beads that ends in a row of small cobras, with a bull's tail behind: over a kilt it says that everything within sight belongs to the wearer.",
    .walks = {"gentry", "performer", "guard"},
    .tags = {"apron"},
    .channels = {{"main", gold()}, {"blue", blue()}, {"red", red()}, {"green", {.label = "Green glaze", .color = "#3f8f6a", .kind = "plastic"}}, {"tail", {.label = "Bull's tail", .color = "#5a4030", .kind = "fur"}}},
    .build = [](Ctx& c) {
      const double W = 0.042;
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.085, .width = W, .thick = 0.0052});
      const char* const glaze[] = {"blue", "red", "green"};
      for (int i = 0; i < 18; i++) {
        if (lost(c, i)) continue;
        const Pt a = at(FRONT + ((i + 0.5) / 18) * TAU, 0.0042);
        slab(c.m(glaze[i % 3]), a, Y, 0.019, 0.026, 0.0042, hipSkin(c, a.p), {.square = 0.8, .rows = 4, .cols = 10});
      }
      const Pt b = at(FRONT, 0.005);
      slab(c.m("main"), b, Y, 0.05, 0.05, 0.0082, hipSkin(c, b.p), {.square = 0.65, .rows = 6, .cols = 14});
      ball(c.m("blue"), facing(b.p.clone().addScaledVector(b.n, 0.0048), b.n, {0.0105, 0.0142, 0.0042}), hipSkin(c, b.p), {.rows = 4, .cols = 11});
      // the panel: rows of beads as strips, narrower above; it lies on the skirts and goes with them
      const double len = c.torn() ? 0.16 : 0.3;
      const int R = 11;
      const Vec3 top = at(FRONT, 0.004, -W * 0.45).p;
      const Sewn cloth = overCloth(c);
      const Skin& swing = c.rigid(BeltFront);
      const auto place = [&](double x, double f) {
        const double y1 = top.y - len * f;
        if (!cloth) return Stitch{overSkirts(c, Vec3(x, y1, top.z), 0.0075 + 0.006 * f), {}, swing};
        Stitch q = cloth(atan2(top.z, x), y1, 0.0075 + 0.003 * f);
        if (f < 0.12 && q.p.z < top.z) q.p.z = lerp(top.z, q.p.z, f / 0.12);
        return q;
      };
      const char* const strips[] = {"main", "blue", "main", "red", "main", "green"};
      for (int r = 0; r < R; r++) {
        if (c.ragged() && c.rand(40 + r) < 0.15) continue;
        const double f = (r + 0.6) / R, h = (len / R) * 0.46;
        const List<Stitch> qs = each({-1, -0.5, 0, 0.5, 1}, [&](double x) { return place(x * lerp(0.028, 0.046, f), f); });
        sweep(c.m(strips[r % 6]), pointsOf(qs), Girth(h, 0.0036), weightsOf(qs), {.cols = 6, .caps = true, .up = Y});
      }
      if (!c.torn()) for (const double x : {-0.034, -0.0115, 0.0115, 0.034}) {
        const Stitch q = place(x, 1.02);
        const auto under = [&](double y, double z) { return q.p.clone().add(Vec3(0, y, z)); };
        sweep(c.m("main"), {q.p, under(-0.014, 0.003), under(-0.032, 0.003)}, [](double f) { return Girth(0.005 + 0.0045 * sin(PI * f), 0.0036); }, q.s, {.cols = 6, .caps = true, .up = X});
        ball(c.m("red"), facing(under(-0.041, 0.004), Z, 0.0072), q.s, {.rows = 4, .cols = 7});
      }
      // the tail
      const Vec3 q = at(BACK, 0.004, -W * 0.3).p;
      const double tl = c.torn() ? 0.25 : 0.52;
      const List<Stitch> tail = each({0, 0.25, 0.5, 0.75, 1}, [&](double f) {
        if (f == 0) return Stitch{q, {}, hipSkin(c, q)};
        return cloth ? cloth(BACK, q.y - tl * f, 0.012) : Stitch{overSkirts(c, q.clone().addScaledVector(Y, -tl * f), 0.012), {}, c.rigid(Hips)};
      });
      sweep(c.m("tail"), pointsOf(tail), [](double f) { return 0.0095 - 0.003 * f + 0.0095 * smoothstep(0.7, 0.9, f) * (1 - 0.55 * smoothstep(0.93, 1, f)); }, weightsOf(tail), {.cols = 8, .caps = true});
    },
  });

  registerPart({
    .id = "cowhideshield",
    .slot = "back",
    .filed = filed("ancient nile"),
    .label = "Round-topped hide shield",
    .about = "A shield of cowhide stretched with the hair on over a wooden frame, straight at the foot and round at the top like a door, brown patches on white, a rim of rawhide and one round boss above the middle: a wall of them kept the border for a thousand years.",
    .walks = {"guard", "traveller", "rogue"},
    .channels = {
      {"main", {.label = "Hide", .color = "#efe6d2", .kind = "fur"}},
      {"patch", {.label = "Patches", .color = "#7a4526", .kind = "fur"}},
      {"rim", {.label = "Rawhide edge", .color = "#a8794a", .kind = "leather"}},
      {"boss", {.label = "Boss", .color = "#c08a3e", .kind = "metal"}},
      {"frame", {.label = "Frame", .color = "#8a6236", .kind = "plastic"}},
      {"strap", {.label = "Strap", .color = "#6a4026", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = min(1.1, backScale(c)), A = 0.18 * s, H = 0.62 * s, cut = c.torn() ? 0.14 : 0;
      baldric(c, "strap", "boss", 0.016);
      const Mat4 M = xf({0.004, c.d.chestY - 0.39 * s, -(stand(c) + 0.036)}, {0, 180 * DEG, 0}).multiply(xf({0, 0, 0}, {0, 0, -4 * DEG}));
      const Vec3 away = Vec3(0, 0, 1).transformDirection(M);
      // half its width at a height: straight sides that spread a little, then a round top
      const auto wide = [&](double y) {
        const double r = H - A * 1.06;
        return y < r ? A * (0.9 + 0.16 * (y / r)) : A * 1.06 * sqrt(max(0, 1 - pow((y - r) / (A * 1.06), 2)));
      };
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, 0.008 + 0.022 * (1 - pow(x / A, 2)) + z).applyMatrix4(M); };
      const auto up = [&](double u) { return H * (1 - pow(1 - u, 1.7)); };
      const auto lowAt = [&](double x) { return cut * s * max(0, 1 - abs(x / A - 0.45) * 2.2); };
      const auto stiff = [&] { return chest; };
      for (const bool back : {false, true}) {
        const auto hide = [&](double u, double v, Vec3& q) {
          const double y0 = up(v) * 0.998, x = (u * 2 - 1) * wide(y0);
          q = P(x, max(y0, lowAt(x)), back ? -0.007 : 0);
        };
        sheet(c.m(back ? "frame" : "main"), 16, 12, hide, stiff, away.clone().multiplyScalar(back ? -1 : 1), true);
      }
      List<Vec3> rim;
      for (int i = 0; i <= 14; i++) rim.push_back(P(wide(up(i / 14.0)), up(i / 14.0), -0.003));
      for (int i = 13; i >= 0; i--) rim.push_back(P(-wide(up(i / 14.0)), up(i / 14.0), -0.003));
      if (cut) for (int i = 1; i < 6; i++) {
        const double x = lerp(-1, 1, i / 6.0) * wide(0);
        rim.push_back(P(x, lowAt(x), -0.003));
      }
      sweep(c.m("rim"), rim, 0.0072, chest, {.closed = true, .cols = 6});
      double q = 0;
      for (const V4& at : List<V4>{{-0.42, 0.78, 0.46, 0.13}, {0.44, 0.5, 0.4, 0.16}, {-0.4, 0.26, 0.4, 0.14}, {0.5, 0.12, 0.34, 0.08}}) {
        q++;
        const auto blot = [&](double u, double v, Vec3& o) {
          const double a = u * TAU, r = v * (1 + 0.15 * sin(a * 3 + q) + 0.08 * sin(a * 5 + q * 2)), py = max(0.006, min(H * 0.985, at[1] * H + sin(a) * at[3] * H * r));
          const double lim = wide(py) * 0.975, px = max(-lim, min(lim, at[0] * A + cos(a) * at[2] * A * r));
          o = P(px, py, 0.0014);
        };
        sheet(c.m("patch"), 4, 16, blot, stiff, away, true);
      }
      if (c.ragged()) return;
      ball(c.m("boss"), facing(P(0, H * 0.64, 0.002), away, {0.03 * s, 0.03 * s, 0.014 * s}), chest, {.rows = 6, .cols = 14});
      for (int i = 0; i < 8; i++) {
        const double a = (i / 8.0) * TAU;
        ball(c.m("boss"), facing(P(cos(a) * 0.041 * s, H * 0.64 + sin(a) * 0.041 * s, 0.001), away, {0.0052 * s, 0.0052 * s, 0.003}), chest, {.rows = 3, .cols = 6});
      }
    },
  });
}

}  // namespace

/** Along the Nile. (The Scribe, the Dancer and the Pharaoh are in `ancient.cpp`, the Weaver in `everyday.cpp`.) */
const Named<FlexoidConfig>& NILE_PRESETS() {
  static const Named<FlexoidConfig> all{
    // owns the river, the mud and everything that grows in it; is tired of the hat
    {"Rivermonarch", {
      .age = "adult", .build = "average", .features = "long",
      .body = {{"height", 1.76}, {"shoulders", 1.05}},
      .colors = {{"skin", "#a06a3c"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "light"},
      .parts = {{"hat", "warcrown"}, {"beard", "kingsbeard"}, {"bottom", "starchedkilt"}, {"belt", "beadapron"}, {"boots", "reedsandals"}, {"neck", "wingedpectoral"}, {"arms", "bracer"}},
    }},
    // runs beside the chariot, in front of it, and once under it
    {"Chariotrunner", {
      .age = "adult", .build = "athletic", .features = "lean",
      .body = {{"height", 1.8}, {"legs", 1.03}},
      .colors = {{"skin", "#8a5530"}, {"hair", "#17110d"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "neutral", .brows = "angry", .stubble = "light"},
      .parts = {{"hair", "short"}, {"hat", "bagkerchief"}, {"top", "bandcuirass"}, {"bottom", "fieldcloth"}, {"boots", "reedsandals"}, {"hip", "hooksword"}, {"back", "cowhideshield"}},
    }},
    // seventy days for each customer, and not one complaint in thirty years
    {"Embalmer", {
      .age = "elder", .build = "slight", .features = "fine",
      .body = {{"height", 1.72}},
      .colors = {{"skin", "#a8743f"}, {"hair", "#8a837a"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thin", .lines = "heavy"},
      .parts = {{"hair", "buzz"}, {"top", "leopardskin"}, {"bottom", "starchedkilt"}, {"boots", "reedsandals"}, {"mask", "jackalmask"}},
    }},
    // sings the sun up. It has never yet dared to stay down
    {"Sunsinger", {
      .age = "adult", .build = "average", .frame = "feminine", .features = "round",
      .body = {{"height", 1.64}},
      .colors = {{"skin", "#a8703f"}, {"hair", "#120d0b"}, {"eyes", "#2e2018"}, {"mouth", "#9a4238"}},
      .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
      .parts = {{"hair", "bob"}, {"hat", "disccrown"}, {"top", "netdress"}, {"bottom", "briefs"}, {"boots", "reedsandals"}, {"arms", "bangles"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_nile() { parts::bring(); } }
