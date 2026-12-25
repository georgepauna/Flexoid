#include "steppe.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "caravan.h"
#include "gear.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "norse.h"

/**
 * The wide grass from the river mouths to the great wall: tents of felt, herds, and everybody on a horse by the age of
 * three. What they wear is cut for the saddle. Coats lap over the breast and are split or wide below; wool, felt, sheepskin
 * and, from the caravans, silk; everything worth having is small enough to wear, so belts, caps and horses carry the
 * silver. (The wrapped coat, the coat of plates and the full trousers are in nations; the fur boots and the hat with ear
 * flaps in the older files.)
 */
namespace fx::parts {

using boots::X, boots::Y, boots::Z, gear::on, hats::gapOf, tops::Fit;

Fn<double(double t)> lapStrip(Ctx& c, const Str& channel, const Ease& fit, const LapStrip& o) {
  const Tube& t = c.t.torso;
  const double L = t.length, W = o.W, from = o.from, waist = o.waist, half = o.half, v0 = o.neck(FRONT) - 0.006 / L;
  const Fn<double(double x, double t)> lift = o.lift ? o.lift : Fn<double(double x, double t)>([] { return 0.0024; });
  const Fn<double(double t)> slant = [=](double tt) { return lerp(W, from, smoothstep(waist + 0.01 / L, v0, tt)); };
  c.loft(channel, "torso", {.from = [=] { return waist - 0.003 / L; }, .to = [=] { return v0; }, .rows = 22, .cols = o.cols, .theta = V2{-half, half}, .warp = [=, t = &t](Vec3& p, double, double th, double tt) {
    const double a = slant(tt) + th;
    Vec3 n;
    t->surf(tt, a, p, n);
    p.addScaledVector(n, fit(a, tt) + lift(th / half, tt));
  }, .tear = false});
  return slant;
}

namespace {

constexpr const char *SILVER = "#c0c4c7", *GILT = "#cfa54c";
ChannelDef applique(const char* label = "Woven edges") { return {.label = label, .color = "#e0b04e", .kind = "braid"}; }

/** What a part hides: a stretch of the trunk, and what else there is. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

void bringTops() {
  registerPart({
    .id = "sheepcoat",
    .slot = "top",
    .filed = filed("medieval-machine steppe"),
    .label = "Sheepskin coat",
    .about = "A long coat of sheepskin worn with the wool inside: the pale skin outside, the fleece standing out in a thick roll at the collar, down the edge that laps over the breast, round the cuffs and the hem, a bright sash wound over it that holds a knife, a bowl and a snuff bottle. Winter on the open grass, forty below.",
    .walks = {"labourer", "traveller", "rogue", "townsfolk", "performer", "learned", "guard"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves", "ease"},
    .channels = {{"main", {.label = "Skin side", .color = "#d8bd8c", .kind = "leather"}}, {"fleece", {.label = "Fleece", .color = "#efe6d2", .kind = "fur"}}, {"sash", {.label = "Sash", .color = "#c4622a"}}, {"trim", {.label = "Seams", .color = "#7a5230", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.003, waist = t.m("waist", -0.03), W = FRONT - 0.62;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = vneck(c, 0.07, 0.6);
      const auto fluff = [](double a, double s) { return 0.0035 * noise1(a * 9 + s) + 0.002 * sin(a * 23 + s); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 28);
      // the collar: the wool turned out all round the neck
      c.loft("fleece", t, {.from = [=](double th) { return neck(th) - 0.036 / L; }, .to = [=](double th) { return neck(th) + 0.018 / L; }, .cols = 48, .steps = 7, .offset = [=](double k, double th) { return O - 0.002 + (0.018 + fluff(th, 2)) * pow(sin(PI * lerp(0.06, 0.94, k)), 0.6); }, .tear = false});
      lapStrip(c, "fleece", fit, {.W = W, .neck = neck, .waist = waist, .half = 0.13, .lift = [=](double x, double tt) { return 0.001 + (0.0115 + fluff(tt * 60, 7)) * pow(max(0, 1 - x * x), 0.45); }, .from = FRONT - 0.02, .cols = 7});
      const double end = arm.m("wrist", -0.006), shoulder = arm.m("shoulder", 0.05);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.007, .slack = 0.011, .folds = 0.0035});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("fleece", tube, {.from = end - 0.045 / AL, .to = end + 0.008 / AL, .cols = 24, .steps = 6, .offset = [=](double k, double th) { return sl(th, end) - 0.001 + (0.013 + fluff(th, 4)) * pow(sin(PI * lerp(0.06, 0.94, k)), 0.6); }, .tear = false});
        piping(c, "trim", tube, [=](double f) { return V2{lerp(shoulder, end - 0.05 / AL, f), BACK}; }, [=](double th, double tt) { return sl(th, tt) + 0.0006; }, 0.0019, 18, 4);
      });
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.36 : 0.46), .offset = O, .flare = 0.2, .pleats = 5, .pleatDepth = 0.014, .rows = 15, .cols = 56, .bloom = 0.012, .clear = 0.024, .seat = 0.06, .crease = 0.01});
      skirt(c, "main", shape);
      skirt(c, "fleece", shape.with({.theta = V2{W - 0.12, W + 0.12}, .cols = 6, .range = V2{0, 0.94}, .extra = 0.007, .lip = 0.004}));
      for (const auto& [a, b, ex] : {V3{0.925, 0.96, 0.008}, V3{0.945, 1, 0.0125}}) skirt(c, "fleece", shape.with({.range = V2{a, b}, .extra = ex, .lip = 0.007}));
      // seams where one skin is sewn to the next
      const double low = waist + 0.045 / L, high = t.m("chest", -0.03);
      for (const double a : {0.35, PI - 0.35}) piping(c, "trim", t, [=](double f) { return V2{lerp(low, high, f), a}; }, [=](double th, double tt) { return fit(th, tt) + 0.0006; }, 0.002, 12, 4);
      skirtLines(c, "trim", shape, {0.2, PI - 0.2, BACK}, {0.12, 0.92}, 0.007);
      List<double> folds = pleatLines(shape);
      std::erase_if(folds, [=](double a) { return near(a, W, 0.3) != 0; });
      skirtLines(c, "ink", shape, folds, {0.2, 0.86});
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", [=](double th, double tt) { return fit(th, tt) + 0.0004; }, {{t.m("waist", 0.1), t.m("waist", 0.06), 1.3, 0.8}});
      girdleShawl(c, "sash", "sash", waist - 0.04 / L, waist + 0.038 / L, O + 0.007, shape.with({.extra = 0.006}), {.knot = FRONT + 0.75, .drop = 0.2, .fat = 0.0095});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.1)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "ridingjacket",
    .slot = "top",
    .filed = filed("medieval-sail steppe"),
    .label = "Crossed riding jacket",
    .about = "A short close jacket of wool or silk crossed over the breast to the side and edged all round with a woven band, the skirts cut off at the hip so that nothing gets under a saddle, tight sleeves that come down over the backs of the hands, a cord wound round the waist: scouts, thieves of horses, acrobats and boys who win races.",
    .walks = {"guard", "rogue", "performer", "traveller", "labourer", "townsfolk", "gentry"},
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Cloth", .color = "#7a2c3a"}}, {"trim", applique()}, {"shirt", {.label = "Shirt", .color = "#e9dfc8"}}, {"cord", {.label = "Cord", .color = "#e6d3a0"}}, {"knot", {.label = "Buttons", .color = "#d9a640", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, waist = t.m("waist", -0.03), W = FRONT - 0.95;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = vneck(c, 0.085, 0.55), under = neckline(c, 0.004);
      underBriefs(c, "main");
      bodice(c, "shirt", neck(FRONT) - 0.03 / L, under, O - 0.0068, V2{FRONT - 0.75, FRONT + 0.75}, 12, 14);
      c.loft("shirt", t, {.from = [=](double th) { return under(th) - 0.008 / L; }, .to = t.m("neckBase", 0.022), .cols = 40, .steps = 4, .offset = [=](double k) { return lerp(O - 0.006, 0.008, k) + 0.002 * sin(PI * k); }, .lipEnd = 0.004, .tear = false});
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 30);
      collarTrim(c, "trim", neck, O, 0.026);
      const double half = 0.085;
      const auto slant = lapStrip(c, "trim", fit, {.W = W, .neck = neck, .waist = waist, .half = half, .from = FRONT - 0.03});
      // little ball buttons with loops down the edge
      for (const double f : {0.28, 0.52, 0.76}) {
        if (c.ragged() && f > 0.6) continue;
        const double tt = lerp(neck(FRONT), waist, f), a = slant(tt) - half - 0.03;
        const Pt p = on(t, tt, a, fit(a, tt) + 0.004);
        ball(c.m("knot"), facing(p.p, p.n, 0.0066), skinAt(t, tt), {.rows = 4, .cols = 7});
        piping(c, "cord", t, [=](double g) { return V2{tt + (0.006 * sin(TAU * g)) / L, a + 0.02 + 0.11 * abs(g - 0.5) * 2}; }, [=](double th, double y) { return fit(th, y) + 0.0034; }, 0.0018, 9, 4);
      }
      const double end = arm.m("wrist", 0.012), b = arm.m("bicep", 0.02);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.036 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.0026);
        c.loft("trim", tube, {.from = b - 0.012 / AL, .to = b + 0.012 / AL, .cols = 22, .steps = 2, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0016; }, .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
      });
      bustLines(c, "ink", fit, {.under = false});
      const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      torsoStrokes(c, "ink", over, {{t.m("waist", 0.075), t.m("waist", 0.03), -1.3, -0.85}, {t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.85}});
      torsoStrokes(c, "ink", over, {{t.m("waist", 0.08), t.m("waist", 0.035), 1.3, 0.7}, {t.m("chest", 0.06), t.m("chest", 0.03), 1.3, 0.8}}, {}, BACK);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.12 : 0.17), .offset = O, .flare = 0.1, .pleats = 4, .pleatDepth = 0.008, .cols = 52, .bloom = 0.008});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.theta = V2{W - half, W + half}, .cols = 4, .range = V2{0, 0.99}, .extra = 0.0024, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.86, 0.985}, .extra = 0.0022, .lip = 0.002}));
      for (const double a : {0.0, PI}) {
        skirt(c, "trim", shape.with({.theta = V2{a - 0.07, a + 0.07}, .cols = 2, .range = V2{0.42, 0.99}, .extra = 0.003, .lip = 0}));
        skirtLines(c, "ink", shape.with({.extra = 0.003}), {a}, {0.4, 1}, 0.008);
      }
      // the cord: three turns, knotted at the side with its ends hanging
      for (int i = 0; i < 3; i++) {
        const double y = 0.012 * (i - 1);
        piping(c, "cord", t, [=](double f) { return V2{waist + (y + 0.003 * sin(f * TAU + i)) / L, f * TAU}; }, O + 0.004, 0.0058, 44, 6);
      }
      const Pt k = on(t, waist, FRONT + 0.6, O + 0.011);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("cord"), facing(k.p, k.n, {0.0135, 0.0125, 0.0095}), hips, {.rows = 5, .cols = 8});
      if (c.torn()) return;
      for (const auto& [da, len] : {V2{-0.05, 0.13}, V2{0.07, 0.17}})
        sweep(c.m("cord"), {k.p, overSkirts(c, k.p + Vec3(da * -0.2, -len * 0.5, 0), 0.01), overSkirts(c, k.p + Vec3(da * -0.35, -len, 0), 0.01)}, [](double f) { return 0.0052 + (f > 0.86 ? 0.004 : 0); }, hips, {.cols = 6, .caps = true});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.12)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.004))); },
  });

  registerPart({
    .id = "feltvest",
    .slot = "top",
    .filed = filed("medieval-steam steppe"),
    .label = "Long vest over a gown",
    .about = "A gown of silk or cotton to the ankle with a small standing collar and long close sleeves full at the shoulder, and over it a sleeveless coat to the shin, open down the front, bound along every edge with a broad woven band and with discs of silver sewn down both sides: a married woman, who runs the tent, the herd and most of what is said about both.",
    .walks = {"townsfolk", "gentry", "labourer", "learned", "performer", "traveller"},
    .frame = "feminine",
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Vest", .color = "#2f4f73", .kind = "felt"}}, {"gown", {.label = "Gown", .color = "#b5453a"}}, {"trim", applique()}, {"disc", {.label = "Silver discs", .color = SILVER, .kind = "metal"}}, {"coral", {.label = "Coral", .color = "#d9532f", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, S = LAYER.top + 0.001, O = LAYER.outer - 0.001, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); }, low = [=](double th, double tt) { return S + 0.7 * ease(th, tt); };
      const Line nk = neckline(c, 0.004);
      underBriefs(c, "gown");
      bodice(c, "gown", waist, nk, [=](double, double th, double tt) { return low(th, tt); });
      c.loft("trim", t, {.from = [=](double th) { return nk(th) - 0.01 / L; }, .to = t.m("neckBase", 0.03), .cols = 40, .steps = 5, .offset = [=](double k) { return lerp(S, 0.0085, k) + 0.002 * sin(PI * k); }, .lipEnd = 0.005, .tear = false});
      strokes(c, "ink", t, [=](double th, double tt) { return low(th, tt) + 0.0005; }, {{waist + 0.02 / L, nk(FRONT) - 0.006 / L, FRONT, FRONT}}, {.width = 0.0022, .taper = false});
      for (const double y : {0.03, 0.075, 0.12}) rivets(c, "coral", t, nk(FRONT) - y / L, {FRONT}, [=](double th, double tt) { return low(th, tt) + 0.002; }, 0.0062);
      // the sleeves stand up at the shoulder and are close from the elbow down
      const double end = arm.m("wrist", -0.002), s0 = arm.m("shoulder", 0), s1 = arm.m("shoulder", 0.06), s2 = arm.m("shoulder", 0.09), elbow = arm.m("elbow", -0.03);
      const Fit base = fitted(c, S, {.tight = 0.002, .slack = 0.004, .folds = 0.0025});
      const Fit sl = [=](double th, double tt) { return base(th, tt) + 0.02 * smoothstep(s0, s1, tt) * smoothstep(elbow, s2, tt) * (0.75 + 0.25 * cos(th * 8)); };
      fittedSleeves(c, "gown", end, sl, {.ink = "ink", .neck = nk});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.045 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.0026);
        band(c, "main", tube, end - 0.056 / AL, end - 0.047 / AL, sl(0, end) + 0.0002, 0.002);
      });
      const SkirtOpts under = ownThigh({.top = t.sOf(waist), .hem = 0.09, .offset = S, .flare = 0.22, .pleats = 8, .pleatDepth = 0.018, .rows = 22, .cols = 56, .bloom = 0.004, .clear = 0.018, .seat = 0.08});
      skirt(c, "gown", under);
      skirt(c, "trim", under.with({.range = V2{0.93, 0.985}, .extra = 0.0018, .lip = 0}));
      skirtLines(c, "ink", under, pleatLines(under), {0.3, 0.9}, 0.008);
      // the vest: cut away round the arms, a hand's breadth open before
      const StrapLine line = strapLine(c, 0.1, 0.05, 0.022, 1, 0.05);
      const double GAP = 0.17, V = 0.79;
      const V2 th{FRONT + GAP, FRONT + TAU - GAP};
      bodice(c, "main", waist, line, [=](double, double a, double tt) { return fit(a, tt); }, th);
      const Line edge = line.cut->neck;
      c.loft("trim", t, {.from = [=](double a) { return edge(a) - 0.024 / L; }, .to = [=](double a) { return edge(a) - 0.001 / L; }, .cols = 42, .steps = 3, .theta = th, .offset = [=](double, double a, double tt) { return fit(a, tt) + 0.002; }, .lipStart = 0.002, .tear = false});
      // (on the gown's own lines and folds: two skirts of two cuts come through each other in a stride)
      const SkirtOpts vest = under.with({.theta = th, .extra = 0.0075});
      skirt(c, "main", vest.with({.range = V2{0, V}}));
      skirt(c, "main", vest.with({.range = V2{V - 0.02, V}, .extra = 0.004, .lip = 0}));
      for (const double s : {1, -1}) {
        const double a = FRONT + s * (GAP + 0.075), b = FRONT + s * (GAP + 0.24);
        ridge(c, "trim", t, waist, edge(a) - 0.004 / L, a, 0.085, [=](double, double x, double tt) { return fit(x, tt) + 0.0004; }, 0.0022, 22);
        skirt(c, "trim", vest.with({.theta = V2{a - 0.085, a + 0.085}, .cols = 3, .range = V2{0, V}, .extra = 0.0099, .lip = 0}));
        for (int i = 0; i < 5; i++) {
          if (c.ragged() && c.rand(i * 2 + (s > 0 ? 1 : 0)) < (c.torn() ? 0.6 : 0.3)) continue;
          const double tt = lerp(waist + 0.03 / L, t.m("chest", 0.03), i / 4.0);
          const Pt p = on(t, tt, b, fit(b, tt) + 0.003);
          const Skin sk = skinAt(t, tt);
          ball(c.m("disc"), facing(p.p, p.n, {0.0105, 0.0105, 0.0032}), sk, {.rows = 3, .cols = 10});
          if (i % 2 == 0) ball(c.m("coral"), facing(p.p.clone().addScaledVector(p.n, 0.003), p.n, {0.0042, 0.0042, 0.003}), sk, {.rows = 3, .cols = 6});
        }
      }
      skirt(c, "trim", vest.with({.range = V2{V - 0.075, V}, .extra = 0.0099, .lip = 0}));
      skirtLines(c, "ink", vest, {FRONT + 1.1, FRONT - 1.1, BACK - 0.5, BACK + 0.5}, {0.2, V - 0.09});
      rims(c, "trim", *line.cut, [=](double a, double tt) { return fit(a, tt) + 0.001; }, 0.0034);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });
}

// ---- legs and feet --------------------------------------------------------------------------------

/** Where the trousers are tied, over the ankle. */
double tied(Ctx& c) { return c.t.legL.m("ankle", -0.022); }

const BootSpec& FELTBOOT() {
  static const BootSpec s{.off = 0.0105, .top = 0.29, .topFn = [](double th) { return 0.016 * near(th, FRONT, 1); }, .shaftOff = [](double k) { return SHAFT + 0.004 + 0.008 * (1 - k); }, .fit = SHAFT + 0.002, .throat = 0.026, .sole = 0.018, .margin = 0.0045, .arch = 0.003, .crisp = 0.4, .toe = Toe::Point};
  return s;
}

void bringLegs() {
  registerPart({
    .id = "ridingtrousers",
    .slot = "bottom",
    .filed = filed("medieval-steam steppe"),
    .label = "Riding trousers faced with hide",
    .about = "Wool trousers easy in the thigh and narrow at the shin, the seat and all the inside of the leg faced with a piece of soft hide where they meet the saddle, tied at the ankle with a cord so that they stay down in the boot: whoever wears them walks badly and does not care.",
    .walks = {"guard", "rogue", "traveller", "labourer", "performer", "townsfolk", "gentry", "learned"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Wool", .color = "#4b4a52"}}, {"hide", {.label = "Hide facing", .color = "#9c6b3f", .kind = "leather"}}, {"stitch", {.label = "Stitching & cord", .color = "#e0cfa0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &leg = c.t.legL, &T = c.t.torso;
      const double B = LAYER.bottom + 0.001, L = leg.length, TL = T.length, top = seat(c, "main", B), end = tied(c), knee = leg.m("knee", 0.01), above = leg.m("knee", -0.12), below = leg.m("knee", 0.1);
      const Ease fold = creases(leg, knee, BACK, 0.0035);
      const auto off = [=](double sgn, double th, double t) { return B + 0.013 * smoothstep(0.04, 0.3, t) * (1 - smoothstep(above, below, t)) * (1 - 0.7 * near(th, outer(sgn) + PI, 1.6)) + 0.002 + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", [torn = c.torn(), cut = leg.m("knee", 0.18), end](double sgn) { return torn && sgn < 0 ? cut : end; }, [=](double, double th, double t, double sgn) { return off(sgn, th, t); }, 0.005, finer(leg, knee, 28, 0.13));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Fit fit = [=](double th, double t) { return off(sgn, th, t); };
        const double inner = outer(sgn) + PI, a = leg.m("hip", 0.02), b = leg.m("knee", 0.14), narrows = leg.m("knee", -0.16);
        const auto w = [=](double t) { return 1.12 - 0.45 * smoothstep(narrows, b, t); };
        // the facing runs down the inside to below the knee, wide at the fork and narrow at its end
        c.loft("hide", tube, {.from = a, .to = b, .rows = finer(leg, knee, 22, 0.13), .cols = 12, .theta = V2{-1, 1}, .lipEnd = 0.002, .warp = [=, tube = &tube](Vec3& p, double, double x, double t) {
          const double th = inner + x * w(t);
          Vec3 n;
          tube->surf(t, th, p, n);
          p.addScaledVector(n, fit(th, t) + 0.0016);
        }, .tear = false});
        for (const double s : {1, -1}) piping(c, "stitch", tube, [=](double f) {
          const double t = lerp(a + 0.01, b, f);
          return V2{t, inner + s * w(t) * 0.93};
        }, [=](double th, double t) { return fit(th, t) + 0.002; }, 0.0016, 24, 4);
        legLines(c, "ink", tube, sgn, fit, end, {.stack = false});
        if (c.torn() && sgn < 0) return;
        for (const double h : {0.008, 0.017}) piping(c, "stitch", tube, [=](double f) { return V2{end - h / L, f * TAU}; }, B + 0.0024, 0.0024, 22, 4);
      });
      // and over the seat
      const double hem = T.m("hips", -0.024);
      c.loft("hide", T, {.from = 0.01, .to = T.m("hips", -0.02), .cols = 16, .steps = 6, .theta = V2{BACK - 1.0, BACK + 1.0}, .offset = [=] { return B + 0.0018; }, .lipEnd = 0.002, .tear = false});
      piping(c, "stitch", T, [=](double f) { return V2{hem, BACK - 0.97 + 1.94 * f}; }, B + 0.0022, 0.0016, 18, 4);
      band(c, "main", T, top - 0.026 / TL, top + 0.002 / TL, B, 0.0044);
      for (const double s : {1, -1}) piping(c, "stitch", T, [=](double f) { return V2{top - (0.012 + 0.085 * f) / TL, FRONT + s * (0.03 + 0.06 * f)}; }, B + 0.005, 0.0024, 5, 5);
    },
    .covers = [](Ctx& c) { return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {"legL", 0, tied(c) - 0.02}, {"legR", 0, c.torn() ? c.t.legL.m("knee", 0.13) : tied(c) - 0.02}}; },
  });

  registerPart({
    .id = "feltboots",
    .slot = "boots",
    .filed = filed("medieval-machine steppe"),
    .label = "Felt boots with a turned-up toe",
    .about = "Tall stiff boots of leather on a sole of felt two fingers thick, the toe turned up so as not to hurt the earth, or to find the stirrup, depending on who is asked, scrolls cut out of coloured leather and sewn on the leg, and the worked edge of a felt stocking standing out at the top.",
    .walks = {"guard", "rogue", "performer", "traveller", "labourer", "townsfolk", "gentry", "learned"},
    .tags = {"tall"},
    .channels = {{"main", {.label = "Leather", .color = "#5a3626", .kind = "leather"}}, {"scroll", {.label = "Scrolls", .color = "#2f7a5e", .kind = "leather"}}, {"sock", {.label = "Felt stocking", .color = "#e6dcc2", .kind = "felt"}}, {"sole", {.label = "Felt sole", .color = "#d8cba8", .kind = "felt"}}, {"trim", applique("Stocking edge")}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, FELTBOOT());
        upper(sh, "main", 30);
        sole(sh, "sole");
        welt(sh, "scroll", 0.0024);
        shaft(sh, "main");
        collar(sh, "scroll", 0.0032, 0.0006, 22);
        // the stocking, standing a finger above the leather
        const auto rise = [leg = &sh.leg](double by) { return [=](double th) { return leg->m("ankle", -FELTBOOT().top - FELTBOOT().topFn(th) + by); }; };
        shaft(sh, "sock", [](double k) { return -0.002 - 0.003 * k; }, {.from = rise(-0.036), .to = rise(0.02), .cols = 24, .steps = 4, .lipStart = 0.004, .tear = false});
        if (!c.ragged()) shaft(sh, "trim", -0.0006, {.from = rise(-0.034), .to = rise(-0.012), .cols = 24, .steps = 2, .lipStart = 0, .tear = false});
        // a scroll on either side of the leg and one over the toes: two horns that curl in from a stem
        const auto horn = [&](double h0, double a) {
          for (const double e : {1, -1}) shaftSeam(sh, "scroll", [=](double f) {
            const double r = 0.03 * (1 - 0.62 * f), q = (225 - 345 * f) * DEG;
            return V2{h0 + 0.0212 + r * sin(q), a + e * (0.0212 + r * cos(q)) / 0.052};
          }, 0.001, 0.0044, 20);
        };
        for (const double a : {0.0, PI}) {
          horn(0.14, a);
          horn(0.088, a);
          shaftSeam(sh, "scroll", [=](double f) { return V2{lerp(0.05, 0.145, f), a}; }, 0.001, 0.0044, 6);
        }
        for (const double e : {1, -1}) seam(sh, "scroll", [&](double f) { return V2{sh.fz(0.085 + 0.055 * sin(f * PI * 0.8)), (90 + e * 52 * pow(sin(f * PI * 0.72), 0.8)) * DEG}; }, 0.0006, 0.0032, 14);
        // the turned-up nose, sewn on in front of the toes
        const Vec3 tip = toeTip(sh);
        const double k = sh.ft;
        List<Vec3> nose;
        for (const auto& [y, z] : {V2{-0.004, -0.036}, V2{0.0, -0.016}, V2{0.009, 0.001}, V2{0.024, 0.009}, V2{0.04, 0.008}, V2{0.05, 0.001}}) nose.push_back(tip + Vec3(0, y * k, z * k));
        sweep(c.m("main"), nose, [=](double f) { return V2{0.0185 * k * (1 - 0.66 * f), 0.0135 * k * (1 - 0.6 * f)}; }, c.rigid(side == Side::L ? LeftToes : RightToes), {.cols = 9, .caps = true, .up = X});
        shaftBand(sh, "scroll", 0.012, 0.034, 0.0006, 0.0026);
        shaftSeam(sh, "main", [](double f) { return V2{lerp(FELTBOOT().top - 0.02, 0.04, f), BACK}; }, 0.0006, 0.003, 10);
      });
    },
    .covers = [](Ctx& c) {
      BootSpec s = FELTBOOT();
      s.top -= 0.01;
      return bootCovers(c, s);
    },
  });
}

// ---- on the head -----------------------------------------------------------------------------------

using Profile = List<V2>;

void bringHats() {
  registerPart({
    .id = "pointedcap",
    .slot = "hat",
    .filed = filed("medieval-steam steppe"),
    .label = "Pointed cap with a fur brim",
    .about = "A tall cap of quilted silk that goes up to a point with a red knot on it, a brim of dark fur turned up all round and split before and behind, and two red ribbons hanging down the back: a rider in his good clothes.",
    .walks = {"gentry", "traveller", "guard", "townsfolk", "labourer", "performer", "rogue", "learned"},
    .channels = {{"main", {.label = "Silk", .color = "#2f5f8a"}}, {"trim", applique("Seams")}, {"fur", {.label = "Fur", .color = "#4a3527", .kind = "fur"}}, {"knot", {.label = "Knot & ribbons", .color = "#b8342a"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.04) + 0.002;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.02, g, {.tilt = -6});
      const auto soft = [&](Vec3& p) {
        const double k = smoothstep(0.16, 0.36, p.y);
        p.z -= (c.ragged() ? 0.38 : 0.05) * k * k, p.y -= (c.ragged() ? 0.07 : 0) * k * k;
      };
      const Profile prof{{1.02, -0.006}, {1.04, 0.05}, {0.99, 0.1}, {0.86, 0.146}, {0.66, 0.188}, {0.45, 0.228}, {0.27, 0.268}, {0.135, 0.308}, {0.05, 0.338}, {0, 0.342}};
      lathe(c.m("main"), prof, m, hd, {.cols = 36, .warp = [&](Vec3& p, double a) {
        const double s = 1 - 0.03 * pow(abs(cos(3 * (a - FRONT))), 8) * smoothstep(0.02, 0.09, p.y);
        p.x *= s, p.z *= s, soft(p);
      }});
      for (int i = 0; i < 6; i++) {
        const double a = FRONT + (i * TAU) / 6;
        List<Vec3> pts;
        for (size_t j = 2; j + 1 < prof.size(); j++) {
          const auto& [r, y] = prof[j];
          Vec3 q(cos(a) * (r * 0.98 + 0.012), y, sin(a) * (r * 0.98 + 0.012));
          soft(q);
          pts.push_back(q.applyMatrix4(m));
        }
        sweep(c.m("trim"), pts, [=](double f) { return V2{0.006 * hs * (1 - 0.5 * f), 0.0026 * hs}; }, hd, {.cols = 5, .up = Vec3(-sin(a), 0, cos(a))});
      }
      // the brim: turned up, tallest at the sides, a notch before and behind
      furRoll(c, "fur", m, {{1.03, -0.03}, {1.12, -0.028}, {1.19, -0.008}, {1.21, 0.022}, {1.2, 0.05}, {1.15, 0.072}, {1.06, 0.076}, {1.0, 0.06}});
      for (const double a : {FRONT, BACK}) {
        List<Vec3> notch;
        for (const auto& [r, y] : {V2{1.13, -0.03}, V2{1.215, 0.0}, V2{1.225, 0.035}, V2{1.17, 0.07}}) notch.push_back(Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m));
        sweep(c.m("ink"), notch, [=](double f) { return (0.0022 + 0.0035 * f) * hs; }, hd, {.cols = 5, .caps = true});
      }
      Vec3 tip(0, 0.344, 0);
      soft(tip);
      tip.applyMatrix4(m);
      if (!c.torn()) {
        ball(c.m("knot"), facing(tip.clone().addScaledVector(Y, 0.007 * hs), Y, {0.012 * hs, 0.012 * hs, 0.011 * hs}), hd, {.rows = 6, .cols = 9});
        List<Vec3> turn;
        for (const double a : spread(0, TAU * (9.0 / 10), 10)) turn.push_back(tip + Vec3(cos(a) * 0.0105 * hs, 0, sin(a) * 0.0105 * hs));
        sweep(c.m("knot"), turn, 0.003 * hs, hd, {.closed = true, .cols = 5});
      }
      // the ribbons, from under the brim behind
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        const Vec3 p0 = Vec3(s * 0.16, 0.0, -1.18).applyMatrix4(m);
        const double len = (c.ragged() ? 0.11 : 0.19) * hs;
        List<Vec3> ribbon;
        for (const double f : {0.0, 0.25, 0.5, 0.75, 1.0}) ribbon.push_back({p0.x + s * 0.02 * hs * f, p0.y - len * f, p0.z - 0.012 * hs * sin(f * 3)});
        sweep(c.m("knot"), ribbon, Girth(0.0105 * hs, 0.0013 * hs), hd, {.cols = 6, .caps = true, .up = X});
      }
    },
  });

  registerPart({
    .id = "tallheaddress",
    .slot = "hat",
    .filed = filed("medieval-renaissance steppe"),
    .label = "Tall headdress",
    .about = "A column of birch bark covered in red silk standing half a yard over a close cap, wider at the top, with strings of pearls and beads wound round it and hanging at both temples, a tuft of feathers above and a silk veil behind: a woman of a great tent. She takes care in doorways.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Silk", .color = "#b03230"}}, {"trim", applique()}, {"pearl", {.label = "Pearls", .color = "#efe9dc", .kind = "plastic"}}, {"bead", {.label = "Beads", .color = "#2f8a86", .kind = "plastic"}}, {"veil", {.label = "Veil", .color = "#e6cf9a"}}, {"gold", {.label = "Settings", .color = GILT, .kind = "metal"}}, {"plume", {.label = "Feathers", .color = "#3a3f5a", .kind = "felt"}}},
    .hat = HatDef{.line = 0.72, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, lo = line + 0.03;
      const Skin& hd = c.rigid(Head);
      dome(c, "main", lo, g + 0.001, {}, 36, 12);
      hoop(c, "trim", lo - 0.004, lo + 0.07, g + 0.0016, 0.0034, 36);
      // the column: it leans back a little, out of round towards the front
      const Mat4 m = bandFrame(c, line + 0.02, g, {.tilt = -9});
      const Profile prof{{0.8, 0.028}, {0.68, 0.06}, {0.5, 0.105}, {0.43, 0.16}, {0.44, 0.23}, {0.52, 0.29}, {0.6, 0.325}, {0.61, 0.333}, {0.5, 0.337}, {0, 0.337}};
      const auto P = [&](double r, double a, double y) { return Vec3(Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m)); };
      const auto R = [&](double y) {
        for (int i = 0; i < 7; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]));
        return 0.6;
      };
      lathe(c.m("main"), prof, m, hd, {.cols = 28});
      for (const double y : {0.095, 0.21, 0.312}) lathe(c.m("trim"), {{R(y - 0.012) + 0.004, y - 0.013}, {R(y - 0.012) + 0.022, y - 0.011}, {R(y + 0.012) + 0.022, y + 0.011}, {R(y + 0.012) + 0.004, y + 0.013}}, m, hd, {.cols = 28});
      int id = 0;
      const auto lose = [&] { return c.ragged() && c.rand(id++) < (c.torn() ? 0.6 : 0.25); };
      // pearls in a net round it, a set stone before
      for (int i = 0; i < 14; i++)
        for (const double s : {1, -1}) {
          const double a = (i / 14.0) * TAU;
          if (lose()) continue;
          const double y = lerp(0.122, 0.185, (sin(a * 3 * s) + 1) / 2);
          ball(c.m("pearl"), facing(P(R(y) + 0.018, a, y), Vec3(cos(a), 0, sin(a)), 0.0048 * hs), hd, {.rows = 4, .cols = 6});
        }
      const auto stone = [&](double y, double r, const char* ch) {
        const Vec3 p = P(R(y) + 0.02, FRONT, y), n = Vec3(0, 0.05, 1).normalize();
        ball(c.m("gold"), facing(p, n, {r * 1.35 * hs, r * 1.35 * hs, 0.004 * hs}), hd, {.rows = 3, .cols = 10});
        ball(c.m(ch), facing(p.clone().addScaledVector(n, 0.003 * hs), n, {r * hs, r * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 9});
      };
      stone(0.262, 0.012, "bead");
      stone(0.154, 0.0095, "gold");
      // the strings before the ears, and a row of pearls over the brow
      for (const double th : spread(FRONT - 1.0, FRONT + 1.0, 15)) {
        if (lose()) continue;
        const Pt q = onHead(c, lo - 0.008, th, (g + 0.004) / hs);
        ball(c.m("pearl"), facing(q.p, q.n, 0.0046 * hs), hd, {.rows = 4, .cols = 6});
      }
      if (!c.torn())
        for (const double s : {1, -1})
          for (int j = 0; j < 2; j++)
            for (int i = 0; i < 9 - j * 2; i++) {
              const Pt q = onHead(c, lo - 0.05 - 0.052 * i, FRONT + s * (1.02 + (j ? 0.13 : 0) - 0.006 * i), 0.0095);
              ball(c.m(i % 4 == 3 ? "gold" : i % 2 ? "bead" : "pearl"), facing(q.p, q.n, (i % 4 == 3 ? 0.0072 : 0.0052) * hs), hd, {.rows = 4, .cols = 7});
            }
      curtain(c, "veil", {
        .a0 = 62,
        .top = 0.84,
        .bottom = [&](double a) { return c.d.chestY + (c.torn() ? 0.14 : -0.02) + 0.15 * smoothstep(125, 60, a) + (c.ragged() ? 0.016 * noise1(a * 0.21) : 0); },
        .gap = [&](double a) { return (g + 0.003) / hs + 0.012 * smoothstep(62, 120, a) + 0.004 * abs(cos((180 - a) * DEG * 5)); },
        .thick = 0.0032,
        .gapTop = (g - 0.001) / hs,
        .join = 0.6,
        .hang = 0.34,
        .rows = 16,
        .cols = 48,
      });
      if (c.torn()) return;
      for (int i = 0; i < 7; i++) {
        const double a = (i / 7.0) * TAU + 0.2, k = i == 6 ? 0 : 0.18;
        const Vec3 p = P(k * 0.5, a, 0.333), up = Vec3(cos(a) * k, 1, sin(a) * k - 0.1).normalize();
        sweep(c.m("plume"), {p, p.clone().addScaledVector(up, 0.04 * hs), p.clone().addScaledVector(up, 0.078 * hs).add(Vec3(cos(a) * 0.012, -0.004, sin(a) * 0.012))}, [=](double f) { return V2{0.0095 * hs * pow(sin(PI * lerp(0.12, 0.95, f)), 0.7), 0.003 * hs}; }, hd, {.cols = 6, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
      }
    },
  });

  registerPart({
    .id = "plumehelm",
    .slot = "hat",
    .filed = filed("medieval-renaissance steppe"),
    .label = "Horseman's helm with a plume",
    .about = "A helm of eight iron plates riveted to ribs, a small peak over the eyes, a tube at the top with a tail of red horsehair streaming from it, and round the back and the cheeks three rows of laced scales that hang to the collar: heavy horse, a captain of a hundred.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Plates", .color = "#7d858c", .kind = "metal"}}, {"trim", {.label = "Ribs & rim", .color = GILT, .kind = "metal"}}, {"scale", {.label = "Scales", .color = "#8d949a", .kind = "metal"}}, {"lace", {.label = "Lacing", .color = "#7a2a26", .kind = "leather"}}, {"plume", {.label = "Horsehair", .color = "#b02c24", .kind = "hair"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -3});
      const auto at = [&](double r, double a, double y) { return Vec3(Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m)); };
      const Profile prof{{1.03, -0.004}, {1.05, 0.03}, {1.03, 0.072}, {0.94, 0.112}, {0.78, 0.148}, {0.56, 0.18}, {0.33, 0.206}, {0.13, 0.224}, {0, 0.228}};
      const auto dent = [&](Vec3& p, double a) {
        const double w = c.ragged() ? near(a, 40 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.19, 0.12, p.y) : 0, s = 1 - 0.1 * w;
        p.x *= s, p.z *= s;
      };
      lathe(c.m("main"), prof, m, hd, {.cols = 40, .warp = dent});
      for (int i = 0; i < 8; i++) {
        const double a = FRONT + ((i + 0.5) / 8) * TAU;
        List<Vec3> rib;
        for (size_t j = 1; j + 1 < prof.size(); j++) {
          Vec3 p((prof[j][0] + 0.014) * cos(a), prof[j][1], (prof[j][0] + 0.014) * sin(a));
          dent(p, a);
          rib.push_back(p.applyMatrix4(m));
        }
        sweep(c.m("trim"), rib, [=](double f) { return V2{0.0092 * hs * (1 - 0.45 * f), 0.0028 * hs}; }, hd, {.cols = 5, .up = Vec3(-sin(a), 0, cos(a))});
        for (const int j : {1, 3}) ball(c.m("main"), facing(rib[j], Vec3(cos(a), 0.3, sin(a)).normalize(), 0.0042 * hs), hd, {.rows = 3, .cols = 6});
      }
      lathe(c.m("trim"), {{1.036, -0.01}, {1.07, -0.006}, {1.066, 0.026}, {1.04, 0.031}}, m, hd, {.cols = 40});
      // the peak, from above and from below
      const auto peak = [&](double y, const Vec3& way) {
        sheet(c.m("trim"), 3, 14, [&](double u, double v, Vec3& out) {
          const double a = FRONT + (u - 0.5) * 1.5, k = cos((u - 0.5) * PI);
          out = at(1.05 + 0.2 * v * pow(max(0, k), 0.6), a, y - 0.028 * v);
        }, [&] { return hd; }, way);
      };
      peak(0.006, Vec3(0, 1, 0.3));
      peak(0, Vec3(0, -1, -0.3));
      // the tube and what streams from it
      const Vec3 top = at(0, 0, 0.224), axis = (at(0, 0, 0.3) - top).normalize();
      lathe(c.m("trim"), {{0.2, 0.216}, {0.16, 0.226}, {0.07, 0.234}, {0.062, 0.275}, {0.075, 0.282}, {0.05, 0.287}, {0, 0.287}}, m, hd, {.cols = 14});
      if (!c.torn()) {
        const Vec3 p = top.clone().addScaledVector(axis, 0.058 * hs);
        const auto V = [&](double x, double y, double z) { return p + Vec3(x, y, z) * hs; };
        const int N = c.ragged() ? 7 : 13;
        for (int i = 0; i < N; i++) {
          const double a = double(i) / (N - 1) - 0.5, r = noise1(i * 3.7);
          sweep(c.m("plume"), {p, V(a * 0.03, 0.03 + 0.012 * r, -0.012), V(a * 0.09, 0.034 + 0.01 * r, -0.05), V(a * 0.14, 0.004 - 0.01 * r, -0.1), V(a * 0.16, -0.06 - 0.02 * r, -0.128 - 0.012 * r), V(a * 0.15, -0.125 - 0.045 * r, -0.128 - 0.02 * r)},
            [=](double f) { return V2{(0.0088 - 0.0068 * f * f) * hs * (0.6 + 0.4 * smoothstep(0, 0.2, f)), 0.0062 * hs * (1 - 0.7 * f)}; }, hd, {.cols = 6, .caps = true, .up = X});
        }
      }
      // scales: three rows, the lowest under the one above, each plate a tongue
      const Tube& head = c.t.head;
      const double y0 = head.sOf(line - 0.02), y1 = c.d.shoulderY + 0.045, h = (y0 - y1) / 3;
      for (int r = 2; r >= 0; r--) {
        const double yt = y0 - r * h + 0.012, a0 = 66 + r * 1.5;
        if (c.torn() && r == 2) continue;
        const auto stands = [=](double a, double base) { return (g + base - 0.0015 * r + 0.008 * smoothstep(80, 140, a) * (r + 1) * 0.5) / hs; };
        curtain(c, "scale", {
          .a0 = a0,
          .top = head.tOf(yt),
          .bottom = [=](double a) { return yt - h - 0.006 - 0.02 * pow(abs(sin((a / 20 + r / 2.0) * PI)), 0.55) * hs + 0.012 * smoothstep(100, 64, a) * r; },
          .gap = [=](double a) { return stands(a, 0.003); },
          .thick = 0.0046,
          .hang = 0.24,
          .rows = 4,
          .cols = 118,
          .rigid = r == 0,
        });
        curtain(c, "lace", {.a0 = a0, .top = head.tOf(yt - h * 0.45), .bottom = [=] { return yt - h * 0.45 - 0.0065; }, .gap = [=](double a) { return stands(a, 0.0046); }, .thick = 0.002, .hang = 0.24, .rows = 2, .cols = 48, .rigid = r == 0});
      }
    },
  });
}

// ---- hands, neck, belt, shoulders and back ------------------------------------------------------------------

/** How long the falconer's cuff is. */
constexpr double HAWK = 0.17;

void bringHands() {
  registerPart({
    .id = "hawkglove",
    .slot = "gloves",
    .filed = filed("medieval-machine steppe | medieval-renaissance europe mideast eastasia"),
    .label = "Falconer's glove",
    .about = "One long glove of thick buff leather on the left hand, its wide cuff to the elbow edged with a woven band, a tassel at its point and a ring with two thongs for the bird; the right hand bare but for a strap round the wrist. A hunter with an eagle, a page with a sparrowhawk.",
    .walks = {"traveller", "gentry", "rogue", "labourer", "performer"},
    .tags = {"cuffed"},
    .channels = {{"main", {.label = "Leather", .color = "#b58a55", .kind = "leather"}}, {"trim", applique()}, {"thong", {.label = "Thongs & strap", .color = "#4a2f1e", .kind = "leather"}}, {"ring", {.label = "Ring", .color = SILVER, .kind = "metal"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const double AL = c.t.armL.length, wrist = c.t.armL.m("wrist", 0);
        const bool sleeved = c.wears("top") != nullptr;
        if (side == Side::R) {
          for (const double h : {0.018, 0.027}) piping(c, "thong", arm, [=](double f) { return V2{wrist - h / AL, f * TAU}; }, 0.0045 + (sleeved ? LAYER.top + 0.004 : 0), 0.0032, 22, 5);
          return;
        }
        hand(c, "main", side, sgn, PALM + 0.002);
        points(c, "thong", side, PALM + 0.0036);
        const double len = c.torn() ? HAWK * 0.6 : HAWK, e = wrist - len / AL;
        const auto wide = [=](double k, double th) { return 0.012 + 0.02 * pow(k, 1.3) + 0.012 * k * near(th, BACK, 1.4) + (sleeved ? 0.008 : 0); };
        cuff(c, "main", side, len, wide, 0.006);
        c.loft("trim", arm, {.from = e - 0.001 / AL, .to = e + 0.02 / AL, .cols = 24, .steps = 3, .offset = [=](double k, double th) { return wide(1 - k * 0.12, th) + 0.0022; }, .lipStart = 0.003, .tear = false});
        if (c.ragged()) return;
        // the tassel at the point of the cuff, and the ring
        const double tt = e + 0.004 / AL, t2 = wrist - 0.05 / AL;
        Vec3 p, n, q, qn;
        arm.surf(tt, BACK, p, n);
        p.addScaledVector(n, wide(1, BACK) + 0.003);
        const Skin sk = skinAt(arm, tt);
        const Vec3 down(0, -1, 0);
        ball(c.m("thong"), facing(p, n, 0.0062), sk, {.rows = 4, .cols = 7});
        for (const double x : {-0.006, 0.0, 0.006}) sweep(c.m("thong"), {p, p.clone().addScaledVector(down, 0.024).addScaledVector(X, x), p.clone().addScaledVector(down, 0.052).addScaledVector(X, x * 1.8)}, [](double f) { return 0.0027 + 0.001 * f; }, sk, {.cols = 4, .caps = true});
        arm.surf(t2, FRONT + sgn * 0.6, q, qn);
        q.addScaledVector(qn, wide(0.3, FRONT) + 0.004);
        List<Vec3> ring;
        for (const double x : spread(0, TAU * 0.9, 10)) ring.push_back(q + Vec3(0.0085 * cos(x), 0.0085 * sin(x) - 0.006, 0));
        sweep(c.m("ring"), ring, 0.002, skinAt(arm, t2), {.closed = true, .cols = 5});
      });
    },
    // (the right hand is bare)
    .covers = [](Ctx& c) {
      List<Cover> l = gloveCovers(c, HAWK * 0.55, false);
      std::erase_if(l, [](const Cover& x) { return !x.tube.ends_with('L'); });
      return l;
    },
  });

  registerPart({
    .id = "coralbeads",
    .slot = "neck",
    .filed = filed("medieval-machine steppe"),
    .label = "Coral beads and a charm box",
    .about = "Three strings of coral with turquoise and amber between, the lowest carrying a small square box of worked silver that holds a prayer nobody has unrolled in a hundred years: a bride's share of the herd, in a shape that can be ridden away with.",
    .walks = {"gentry", "performer", "townsfolk", "learned", "labourer"},
    .channels = {{"main", {.label = "Coral", .color = "#c9452e", .kind = "plastic"}}, {"blue", {.label = "Turquoise", .color = "#3fa39a", .kind = "plastic"}}, {"amber", {.label = "Amber", .color = "#d9942e", .kind = "plastic"}}, {"box", {.label = "Silver", .color = SILVER, .kind = "metal"}}, {"cord", {.label = "Cord", .color = "#4a2f1e"}}},
    .build = [](Ctx& c) {
      const int rows = c.torn() ? 1 : 3;
      for (int j = 0; j < rows; j++) {
        const Loop l = loop(c, {.low = c.d.shoulderY + 0.012 - 0.036 * j, .r = 0.0052, .heavy = 2, .n = 44 + 6 * j});
        const int N = int(l.pts.size());
        drawLoop(c, "cord", l, 0.0016, 4);
        for (int i = 0; i < N; i++) {
          const Vec3& q = l.pts[i];
          const double front = abs(mod(i - l.low + N * 1.5, N) - N / 2.0);
          if (front > N * 0.4 || (c.ragged() && c.rand(i + j * 50) < 0.25)) continue;
          const bool big = mod(front, 6) == 3;
          const double r = big ? 0.0078 : 0.0056;
          ball(c.m(big ? (j % 2 ? "amber" : "blue") : "main"), facing(q, l.out[i], {r, r, r * 0.9}), hangs(c, q), {.rows = 4, .cols = 7});
        }
        if (j != rows - 1 || c.torn()) continue;
        // the box, under the lowest of them
        const Vec3 p = l.pts[l.low];
        const Drop h = drop(c, p, 0.05, 0.004);
        const auto at = [&](double x, double y, double o = 0) { return Vec3(p.clone().addScaledVector(h.down, y).addScaledVector(X, x).addScaledVector(h.n, o)); };
        const Skin sk = hangs(c, p);
        slab(c.m("box"), {at(0, 0.028), h.n}, -h.down, 0.04, 0.036, 0.011, sk, {.square = 0.7, .rows = 6, .cols = 12});
        ball(c.m("blue"), facing(at(0, 0.028, 0.006), h.n, {0.0075, 0.0075, 0.004}), sk, {.rows = 4, .cols = 9});
        for (const double x : {-0.013, 0.013})
          for (const double y : {0.0165, 0.0395}) ball(c.m("main"), facing(at(x, y, 0.0056), h.n, 0.0032), sk, {.rows = 3, .cols = 6});
        for (const double x : {-0.012, 0.0, 0.012}) {
          const Vec3 a = at(x, 0.047), b = at(x * 1.15, 0.066);
          sweep(c.m("box"), {a, b}, 0.0011, sk, {.cols = 4});
          ball(c.m("box"), facing(b, h.n, {0.0034, 0.0052, 0.0026}), sk, {.rows = 3, .cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "plaquebelt",
    .slot = "belt",
    .filed = filed("medieval-sail steppe"),
    .label = "Belt with plaques and straps",
    .about = "A leather belt set all round with square gilt plaques and, hanging from it, a row of narrow straps each with a metal tongue at its end, for a knife, a whetstone, a purse: how many straps a man has is how much he matters.",
    .walks = {"guard", "gentry", "traveller", "rogue", "performer"},
    .channels = {{"main", {.label = "Leather", .color = "#3a261a", .kind = "leather"}}, {"plaque", {.label = "Plaques & tongues", .color = GILT, .kind = "metal"}}, {"stone", {.label = "Stones", .color = "#3f8f86", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const double W = 0.036;
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.078, .width = W, .thick = 0.0052});
      const Skin& hips = c.rigid(Hips);
      for (int i = 0; i < 14; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.2)) continue;
        const Pt a = at(FRONT + ((i + 0.5) / 14) * TAU, 0.0036);
        const Skin s = hipSkin(c, a.p);
        slab(c.m("plaque"), a, Y, 0.0265, 0.0265, 0.0052, s, {.square = 0.75, .rows = 5, .cols = 10});
        ball(c.m(i % 2 ? "stone" : "plaque"), facing(a.p.clone().addScaledVector(a.n, 0.0026), a.n, {0.0062, 0.0062, 0.0038}), s, {.rows = 3, .cols = 8});
      }
      const Pt b = at(FRONT, 0.004);
      const Skin bs = hipSkin(c, b.p);
      slab(c.m("plaque"), b, Y, 0.05, 0.042, 0.0072, bs, {.square = 0.6, .rows = 6, .cols = 14});
      ball(c.m("stone"), facing(b.p.clone().addScaledVector(b.n, 0.0044), b.n, {0.0105, 0.0085, 0.0042}), bs, {.rows = 4, .cols = 10});
      // the straps, a knot of them on each side
      const Doubles places{0.5, 0.78, 1.06, PI - 1.06, PI - 0.78, PI - 0.5, BACK - 0.35, BACK + 0.35};
      for (int i = 0; i < 8; i++) {
        if (c.torn() && i % 2) continue;
        const Pt p = at(places[i], 0.003, -W * 0.4);
        const double len = 0.12 + 0.035 * (i % 3);
        const Vec3 side = Vec3().crossVectors(Y, p.n).normalize();
        List<Vec3> q{p.p};
        for (const double f : {0.3, 0.65, 1.0}) q.push_back(overSkirts(c, p.p.clone().addScaledVector(Y, -len * f), 0.006));
        sweep(c.m("main"), q, Girth(0.0068, 0.0018), hips, {.cols = 6, .caps = true, .up = side});
        const Vec3& e = q[3];
        sweep(c.m("plaque"), {e.clone().addScaledVector(Y, 0.014), e.clone().addScaledVector(Y, 0.002), e.clone().addScaledVector(Y, -0.016)}, [](double f) { return V2{0.0088 * (1 - 0.55 * f * f), 0.0032}; }, hips, {.cols = 7, .caps = true, .up = side});
        ball(c.m("plaque"), facing(q[1].clone().addScaledVector(p.n, 0.002), p.n, {0.005, 0.005, 0.0025}), hips, {.rows = 3, .cols = 7});
      }
    },
  });
}

void bringBack() {
  registerPart({
    .id = "feltcloak",
    .slot = "cape",
    .filed = filed("medieval-machine steppe"),
    .label = "Shaggy felt cloak",
    .about = "A cloak of felt a finger thick, black and shaggy outside, stiff enough to stand up by itself, wide at the shoulder and to the shin: it keeps out rain, snow and most arrows, covers the horse as well, and is a tent for one when pegged down.",
    .walks = {"labourer", "traveller", "guard", "rogue"},
    .channels = {{"main", {.label = "Felt", .color = "#2f2a28", .kind = "fur"}}, {"tuft", {.label = "Shag", .color = "#453d38", .kind = "fur"}}, {"lining", {.label = "Inside", .color = "#6b6058", .kind = "felt"}}, {"trim", applique("Neck band")}, {"tie", {.label = "Ties", .color = "#8a3b2a", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Cloak k = cloak(c, "main", "lining", {.hemY = d.ankleY + d.legL * (c.torn() ? 0.42 : 0.26), .hemW = 0.35, .folds = 1, .foldDepth = 0.02, .lean = 0.05, .hemFn = [ragged = c.ragged()](double a) { return 1 - 0.012 * noise1(a * 14) - (ragged ? 0.05 * noise1(a * 7 + 3) : 0); }, .cols = 28});
      const auto skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      // the shag: locks in rows, combed downward
      const int R = 9;
      for (int r = 0; r < R; r++)
        for (int i = 0; i < 15; i++) {
          if (c.ragged() && c.rand(r * 20 + i) < 0.22) continue;
          const double a = lerp(-0.94, 0.94, (i + (r % 2 ? 0.5 : 0) + 0.4 * noise1(r * 7 + i)) / 15), v = 0.03 + (0.9 * r) / R + 0.03 * noise1(i * 3 + r);
          if (abs(a) > 0.97) continue;
          List<Vec3> lock;
          for (const double f : {0.0, 0.5, 1.0}) lock.push_back(k.point(a + 0.03 * f * sin(i * 2 + r), min(0.992, v + 0.085 * f), -0.0045 - 0.005 * sin(PI * f)));
          sweep(c.m("tuft"), lock, [](double f) { return V2{0.0125 * pow(sin(PI * lerp(0.15, 0.96, f)), 0.8), 0.003}; }, by, {.cols = 5, .caps = true, .up = X});
        }
      c.loft("trim", t, {.from = t.m("neckBase", -0.024), .to = t.m("neckBase", 0.013), .cols = 36, .steps = 4, .warp = [yoke = k.yoke](Vec3& p, double f, double th, double tt) { p = yoke(tt, th, 0.0024 + 0.0024 * sin(PI * f)); }, .tear = false});
      if (c.torn()) return;
      const Vec3 at = k.yoke(k.edge(FRONT) + 0.012 / t.length, FRONT, 0.006);
      const Skin& chest = c.rigid(Chest);
      ball(c.m("tie"), facing(at, Z, {0.0095, 0.0085, 0.007}), chest, {.rows = 4, .cols = 8});
      for (const double s : {1, -1}) {
        sweep(c.m("tie"), {at, at + Vec3(s * 0.04, 0.012, -0.006)}, 0.0036, chest, {.cols = 5});
        const Vec3 e = on(t, t.tOf(at.y - 0.09), FRONT - s * 0.12, k.gap - 0.004).p;
        sweep(c.m("tie"), {at, at.clone().lerp(e, 0.5).add(Vec3(0, 0, 0.002)), e}, 0.0034, chest, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "horsefiddle",
    .slot = "back",
    .filed = filed("medieval-machine steppe"),
    .label = "Fiddle with a horse's head",
    .about = "A fiddle with a box for a body, two strings of horsehair, a long neck and at the end of it a horse's head carved with its mane flying, slung across the back with its bow pushed through the strap: it can do a gallop, a neigh, the wind, and on occasion a tune.",
    .walks = {"performer", "traveller"},
    .channels = {{"main", {.label = "Body", .color = "#a8622c", .kind = "plastic"}}, {"face", {.label = "Face", .color = "#e0bf85", .kind = "plastic"}}, {"neckwood", {.label = "Neck & head", .color = "#5f3a20", .kind = "plastic"}}, {"mane", {.label = "Mane & tuning pegs", .color = "#2a2019", .kind = "plastic"}}, {"string", {.label = "Strings", .color = "#e9e2d0"}}, {"strap", {.label = "Strap", .color = "#8a3b2a", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = SILVER, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const auto skin = [&] { return chest; };
      baldric(c, "strap", "buckle", 0.017);
      const double s = 1.05 * min(1.1, backScale(c));
      const Mat4 M = slung(c, 0.03, -0.05, 0) * xf({0, 0, 0}, {0, 180 * DEG, 0}) * xf({0, 0, 0}, {0, 0, 24 * DEG}, s);
      const auto P = [&](double x, double y, double z = 0) { return Vec3(Vec3(x, y, z).applyMatrix4(M)); };
      const Vec3 up = Vec3(0, 0, 1).transformDirection(M), rt = Vec3(1, 0, 0).transformDirection(M);
      // the box: narrow at the top, wide at the foot
      const auto box = [&](const Str& ch, double z0, double z1, double k) {
        const auto w = [=](double v) { return lerp(0.062, 0.088, v) * k; };
        const auto y = [=](double v) { return lerp(0.005 - 0.006 * (1 - k) * 10, -0.19 + 0.006 * (1 - k) * 10, v); };
        for (const double e : {1, -1}) sheet(c.m(ch), 3, 4, [&](double u, double v, Vec3& out) { out = P((u * 2 - 1) * w(v), y(v), e > 0 ? z1 : z0); }, skin, up * e);
        for (const double e : {1, -1}) sheet(c.m(ch), 3, 2, [&](double u, double v, Vec3& out) { out = P(e * w(v), y(v), lerp(z0, z1, u)); }, skin, rt * e);
        for (const double v : {0, 1}) sheet(c.m(ch), 2, 4, [&](double u, double q, Vec3& out) { out = P((u * 2 - 1) * w(v), y(v), lerp(z0, z1, q)); }, skin, (P(0, v != 0 ? -1 : 1) - P(0, 0)).normalize());
      };
      box("main", -0.03, 0.03, 1);
      box("face", 0.028, 0.0325, 0.93);
      for (const double e : {1, -1}) {
        List<Vec3> hole;
        for (const double f : {0.0, 0.25, 0.5, 0.75, 1.0}) hole.push_back(P(e * (0.036 + 0.008 * sin(f * TAU)), lerp(-0.055, -0.115, f), 0.0332));
        sweep(c.m("ink"), hole, 0.0022 * s, chest, {.cols = 4, .caps = true});
      }
      // neck and head
      sweep(c.m("neckwood"), {P(0, -0.02, 0.012), P(0, 0.12, 0.012), P(0, 0.26, 0.01), P(0, 0.33, 0.006)}, [=](double f) { return (0.0115 - 0.0015 * f) * s; }, chest, {.cols = 9, .caps = true});
      const auto H = [&](double x, double y, double z) { return P(x, 0.33 + y, 0.006 + z); };
      if (!c.torn()) {
        sweep(c.m("neckwood"), {H(0, -0.01, 0), H(0, 0.028, -0.004), H(0, 0.056, 0.004), H(0, 0.068, 0.02)}, [=](double f) { return V2{(0.0105 + 0.002 * sin(PI * f)) * s, (0.017 - 0.002 * f) * s}; }, chest, {.cols = 9, .caps = true, .up = rt});
        sweep(c.m("neckwood"), {H(0, 0.068, 0.008), H(0, 0.062, 0.03), H(0, 0.05, 0.05), H(0, 0.042, 0.062)}, [=](double f) { return V2{(0.0125 - 0.004 * f) * s, (0.0155 - 0.0065 * f) * s}; }, chest, {.cols = 9, .caps = true, .up = rt});
        for (const double e : {1, -1}) {
          sweep(c.m("neckwood"), {H(e * 0.007, 0.078, 0.01), H(e * 0.0085, 0.098, 0.009)}, [=](double f) { return 0.0045 * (1 - 0.75 * f) * s; }, chest, {.cols = 6, .caps = true});
          ball(c.m("mane"), facing(H(e * 0.0125, 0.066, 0.029), rt * e, 0.0026 * s), chest, {.rows = 3, .cols = 6});
        }
        for (int i = 0; i < 7; i++) sweep(c.m("mane"), {H(0, 0.076 - 0.0135 * i, 0.002 - 0.006 * min(1, i / 2.0)), H(0, 0.076 - 0.0135 * i, -0.018), H(0, 0.066 - 0.0135 * i, -0.031)}, [=](double f) { return V2{0.0042 * s * (1 - 0.6 * f), 0.0085 * s * (1 - 0.6 * f)}; }, chest, {.cols = 6, .caps = true, .up = rt});
      }
      for (const auto& [y, e] : {V2{0.285, 1}, V2{0.255, -1}}) {
        sweep(c.m("mane"), {P(e * 0.006, y, 0.01), P(e * 0.042, y, 0.01)}, 0.004 * s, chest, {.cols = 6, .caps = true});
        ball(c.m("mane"), facing(P(e * 0.05, y, 0.01), rt, {0.0085 * s, 0.0085 * s, 0.0115 * s}), chest, {.rows = 5, .cols = 8});
      }
      // the bridge, the strings and the bow
      sweep(c.m("neckwood"), {P(-0.024, -0.14, 0.039), P(0, -0.138, 0.042), P(0.024, -0.14, 0.039)}, Girth(0.0035 * s, 0.0075 * s), chest, {.cols = 5, .caps = true, .up = up});
      for (const double e : {-0.006, 0.006}) {
        if (c.ragged() && e > 0) continue;
        sweep(c.m("string"), {P(e * 0.5, 0.28, 0.022), P(e * 1.4, -0.138, 0.0475), P(e, -0.188, 0.034)}, 0.0019 * s, chest, {.cols = 4});
      }
      if (c.torn()) return;
      sweep(c.m("neckwood"), {P(-0.13, 0.13, 0.048), P(-0.05, 0.022, 0.066), P(0.04, -0.1, 0.066), P(0.115, -0.2, 0.05)}, 0.0045 * s, chest, {.cols = 6, .caps = true});
      sweep(c.m("string"), {P(-0.118, 0.116, 0.052), P(0.106, -0.187, 0.053)}, Girth(0.0052 * s, 0.0014 * s), chest, {.cols = 5, .up = up});
    },
  });

  registerPart({
    .id = "bowcase",
    .slot = "hip",
    .filed = filed("ancient-renaissance steppe"),
    .label = "Bow case and quiver",
    .about = "A flat leather case on the left hip with half a short horn bow sticking out of it, strung and ready, its face worked with a running beast, and on the right hip a quiver that opens forward, the arrows feathers uppermost: a rider can loose twelve before the first one lands.",
    .walks = {"guard", "rogue", "traveller"},
    .channels = {{"strap", {.label = "Belt", .color = "#3a261a", .kind = "leather"}}, {"main", {.label = "Case & quiver", .color = "#8a3b2a", .kind = "leather"}}, {"trim", applique("Edges")}, {"metal", {.label = "Fittings", .color = GILT, .kind = "metal"}}, {"bow", {.label = "Bow", .color = "#6a4426", .kind = "plastic"}}, {"horn", {.label = "Horn & sinew", .color = "#2a221e", .kind = "plastic"}}, {"shaft", {.label = "Arrows", .color = "#d2b27e", .kind = "plastic"}}, {"feather", {.label = "Feathers", .color = "#ece4d2", .kind = "felt"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.012);
      // A stiff flat thing lies on the skirts as a board would: on their widest point, leaning out with them. In its own
      // frame x is forward along the hip, y down and o out; its middle runs along `axis`, `w` to either side
      using Axis = Fn<V2(double f)>;
      struct Board {
        Vec3 a, out, fwd, dir;
        Axis axis;
        double b0 = 0, slope = 0, y0 = 0, y1 = 0;
        Vec3 operator()(double x, double y, double o = 0) const { return a.clone().addScaledVector(Y, -y).addScaledVector(fwd, x).addScaledVector(out, o + b0 + slope * max(0, (y - y0) / (y1 - y0))); }
        Vec3 mid(double f, double o) const { const V2 q = axis(f); return (*this)(q[0], q[1], o); }
      };
      const auto board = [&](double th, double lift, const Axis& axis, double w) {
        const Pt h = hung(c, at, th, -0.03, lift);
        Board b{.a = h.p, .out = h.n.clone().setY(0).normalize(), .axis = axis};
        const Vec3 side = Vec3().crossVectors(Y, b.out).normalize();
        b.fwd = side.z > 0 ? side : -side;
        b.dir = Vec3().addScaledVector(b.fwd, 0.92).addScaledVector(Y, -0.38).normalize();
        const auto need = [&](double f) {
          double m = 0;
          const V2 q = axis(f);
          for (const double e : {-1, 0, 1}) {
            const Vec3 p = b.a.clone().addScaledVector(Y, -q[1]).addScaledVector(b.fwd, q[0] + e * w);
            m = max(m, (overSkirts(c, p, 0.02) - p).dot(b.out));
          }
          return m;
        };
        b.b0 = need(0);
        for (const double f : {0.25, 0.5, 0.75, 1.0}) b.slope = max(b.slope, (need(f) - b.b0) / f);
        b.y0 = axis(0)[1], b.y1 = axis(1)[1];
        return b;
      };
      const auto along = [](const Board& P, const List<double>& fs) {
        List<Vec3> l;
        for (const double f : fs) l.push_back(P.mid(f, 0.004));
        return l;
      };
      // a rivet on the thing, and the strap from it to the belt
      const auto hold = [&](const Vec3& p, const Board& P, double th, const Skin& sk) {
        ball(c.m("metal"), facing(p, P.out, {0.0068, 0.0068, 0.004}), sk, {.rows = 4, .cols = 8});
        sweep(c.m("strap"), {p, at(th, 0.004).p}, Girth(0.0062, 0.0018), sk, {.cols = 5, .up = P.fwd});
      };

      // ---- the case
      {
        const double th = 12 * DEG;
        const Skin& sk = c.rigid(LeftHipGear);
        const Board P = board(th, 0.016, [](double f) { return V2{lerp(0.045, -0.12, f), lerp(-0.05, 0.33, f)}; }, 0.045);
        const auto w = [](double f) { return lerp(0.066, 0.036, pow(f, 0.8)); };
        sweep(c.m("main"), along(P, spread(0, 1, 9)), [=](double f) { return V2{w(f), 0.0105 * (1 - 0.35 * f)}; }, sk, {.cols = 14, .caps = true, .up = P.dir});
        for (const double f : {0.02, 0.3, 0.97}) sweep(c.m("trim"), along(P, {f - 0.02, f + 0.02}), Girth(w(f) + 0.0022, 0.0128 * (1 - 0.35 * f)), sk, {.cols = 14, .up = P.dir});
        // the beast on its face: a curved back, four legs, a tail
        if (!c.ragged()) {
          const auto line = [&](const List<V2>& uv, double r = 0.0024) {
            List<Vec3> pts;
            for (const auto& [u, v] : uv) pts.push_back(P.mid(v, 0.0148 - 0.003 * v).addScaledVector(P.dir, u * w(v)));
            sweep(c.m("trim"), pts, r, sk, {.cols = 5, .caps = true});
          };
          line({{0.62, 0.36}, {0.5, 0.44}, {0.1, 0.47}, {-0.3, 0.52}, {-0.55, 0.48}}, 0.0036);
          for (const double u : {0.4, 0.22, -0.2, -0.38}) line({{u, 0.46}, {u + 0.12, 0.53}, {u + 0.02, 0.59}});
          line({{-0.55, 0.48}, {-0.7, 0.54}, {-0.6, 0.6}});
          line({{0.62, 0.36}, {0.72, 0.4}, {0.6, 0.43}});
        }
        // the bow: its upper half, bending back and then forward again to the nock
        if (!c.torn()) {
          List<Vec3> wood, horn;
          for (const auto& [x, y] : {V2{0.02, 0.06}, V2{0.055, -0.05}, V2{0.085, -0.12}, V2{0.095, -0.19}, V2{0.085, -0.245}, V2{0.1, -0.29}, V2{0.13, -0.315}}) {
            if (!wood.empty()) horn.push_back(P(x + 0.0052, y, 0.004));
            wood.push_back(P(x, y, 0.004));
          }
          sweep(c.m("bow"), wood, [](double f) { return V2{0.0105 * (1 - 0.45 * f), 0.0062 * (1 - 0.3 * f)}; }, sk, {.cols = 7, .caps = true, .up = P.out});
          sweep(c.m("horn"), horn, [](double f) { return 0.0038 * (1 - 0.3 * f); }, sk, {.cols = 5, .caps = true});
          sweep(c.m("horn"), {P(0.11, -0.3, 0.004), P(0.142, -0.32, 0.004)}, [](double f) { return 0.0056 * (1 - 0.4 * f); }, sk, {.cols = 6, .caps = true});
          sweep(c.m("feather"), {P(0.124, -0.306, 0.004), P(0.075, -0.16, 0.007), P(0.028, -0.03, 0.006)}, 0.0016, sk, {.cols = 4});
        }
        for (const double f : {0.06, 0.34}) {
          const V2 q = P.axis(f);
          hold(P(q[0] - 0.02, q[1] - 0.012, 0.012), P, th + (f < 0.2 ? 0.14 : -0.2), sk);
        }
      }
      // ---- the quiver
      {
        const double th = PI - 14 * DEG;
        const Skin& sk = c.rigid(RightHipGear);
        const Board P = board(th, 0.02, [](double f) { return V2{lerp(0.05, -0.1, f), lerp(-0.03, 0.31, f)}; }, 0.035);
        sweep(c.m("main"), along(P, spread(0, 1, 8)), [](double f) { return V2{lerp(0.034, 0.044, f), 0.0185}; }, sk, {.cols = 12, .caps = true, .up = P.dir});
        for (const double f : {0.03, 0.5, 0.96}) sweep(c.m("trim"), along(P, {f - 0.022, f + 0.022}), Girth(lerp(0.034, 0.044, f) + 0.0024, 0.0208), sk, {.cols = 12, .up = P.dir});
        for (int i = 0; i < 7; i++) {
          if (c.ragged() && i % 2) continue;
          const double u = (i / 6.0 - 0.5) * 0.05, o = 0.004 + 0.009 * ((i % 2) - 0.5) * 2, tip = -0.125 - 0.014 * ((i * 2) % 3);
          const auto A = [&](double y) { return Vec3(P(0.05 - 0.44 * (y + 0.03), y, o).addScaledVector(P.dir, u)); };
          sweep(c.m("shaft"), {A(0.02), A(tip)}, 0.0025, sk, {.cols = 5, .caps = true});
          for (int e = 0; e < 3; e++) {
            const double an = (e / 3.0) * TAU + i;
            const Vec3 n = Vec3().addScaledVector(P.out, cos(an)).addScaledVector(P.dir, sin(an));
            sweep(c.m("feather"), {A(tip + 0.052).addScaledVector(n, 0.004), A(tip + 0.022).addScaledVector(n, 0.0056), A(tip + 0.01).addScaledVector(n, 0.0044)}, [](double f) { return V2{0.0052 * sin(PI * lerp(0.2, 0.9, f)), 0.0009}; }, sk, {.cols = 4, .caps = true, .up = n});
          }
        }
        for (const double f : {0.08, 0.4}) {
          const V2 q = P.axis(f);
          hold(P(q[0] - 0.012, q[1] - 0.01, 0.024), P, th - (f < 0.2 ? 0.14 : -0.2), sk);
        }
      }
      hanger(c, "strap", at, 20 * DEG, 0.01);
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& STEPPE_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has a hundred riders and a mother who still tells them what to wear
    {"Hundredcaptain", {
      .build = "athletic",
      .features = "broad",
      .body = {{"height", 1.8}, {"shoulders", 1.08}},
      .colors = {{"skin", "#c18a5c"}, {"hair", "#17110d"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "plaits"},
        {"beard", dyed("moustache", {{"main", "#17110d"}})},
        {"hat", "plumehelm"},
        {"top", "lamellar"},
        {"bottom", dyed("ridingtrousers", {{"main", "#5a2a26"}})},
        {"boots", dyed("feltboots", {{"main", "#2e2420"}, {"scroll", "#a5342a"}})},
        {"belt", "plaquebelt"},
        {"hip", "bowcase"},
      },
    }},
    // the eagle weighs as much as a lamb and is let go in its tenth spring
    {"Eaglehunter", {
      .age = "elder",
      .build = "average",
      .features = "hawk",
      .body = {{"height", 1.72}},
      .colors = {{"skin", "#b97f54"}, {"hair", "#cfcac0"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"beard", "goatee"},
        {"hat", dyed("pointedcap", {{"main", "#8a2f2a"}, {"fur", "#b5733a"}})},
        {"top", "sheepcoat"},
        {"bottom", "ridingtrousers"},
        {"boots", "feltboots"},
        {"gloves", "hawkglove"},
        {"belt", "plaquebelt"},
      },
    }},
    // knows four hundred songs, three hundred and ninety of them about a horse
    {"Horsefiddler", {
      .build = "average",
      .features = "round",
      .body = {{"height", 1.7}},
      .colors = {{"skin", "#c48f62"}, {"hair", "#17110d"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "smile", .brows = "soft"},
      .parts = {
        {"hair", "long"},
        {"hat", "pointedcap"},
        {"top", dyed("ridingjacket", {{"main", "#2f5f8a"}, {"cord", "#c4622a"}})},
        {"bottom", dyed("ridingtrousers", {{"main", "#6a5a44"}})},
        {"boots", "feltboots"},
        {"back", "horsefiddle"},
      },
    }},
    // eleven tents, four thousand sheep, one doorway high enough
    {"Tentmistress", {
      .build = "average",
      .frame = "feminine",
      .features = "heart",
      .body = {{"height", 1.68}},
      .colors = {{"skin", "#c9966a"}, {"hair", "#17110d"}, {"eyes", "#2e2018"}, {"mouth", "#a5483e"}},
      .face = {.mouth = "neutral", .brows = "thin", .lashes = "full"},
      .parts = {
        {"hair", "bun"},
        {"hat", "tallheaddress"},
        {"top", "feltvest"},
        {"bottom", "briefs"},
        {"boots", "feltboots"},
        {"neck", "coralbeads"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_steppe() {
  parts::bringTops();
  parts::bringLegs();
  parts::bringHats();
  parts::bringHands();
  parts::bringBack();
}
}  // namespace fx
