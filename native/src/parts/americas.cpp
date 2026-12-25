/**
 * The old Americas: the wide grass, the woods by the lakes and the terraces of the high mountains, each with a way of its
 * own. On the plains and in the woods it is smoked hide with a fringe, beads and quills in bands; in the mountains wool and
 * cotton woven to the shape they are worn in, squares and steps in it, and long pins of silver. (The fringed shirt, the
 * poncho and the moccasins are in `nations.cpp`; the leggings, the hide boots, the feather band and the tooth necklace in
 * `prehistoric.cpp`.)
 */
#include "americas.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "prehistoric.h"
#include "tops.h"

namespace fx::parts {

using americas::fringe, gear::on, hats::gapOf, tops::Fit;

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0);
const char* const SILVER = "#c3c8cb";
ChannelDef HIDE(const Str& color = "#c9a878", const Str& label = "Hide") { return {.label = label, .color = color, .kind = "leather"}; }
ChannelDef FRINGE(const Str& color = "#a37f52") { return {.label = "Fringe", .color = color, .kind = "leather"}; }
ChannelDef BEADWORK(const Str& color = "#2f7a96", const Str& label = "Beadwork") { return {.label = label, .color = color, .kind = "braid"}; }

/** One list after the other. */
template <class T> List<T> all(List<T> one, const List<T>& more, const List<T>& last = {}) {
  one.insert(one.end(), more.begin(), more.end());
  one.insert(one.end(), last.begin(), last.end());
  return one;
}

}  // namespace

void americas::fringe(Ctx& c, const Str& channel, const AnyTube& tube, const Of<double(double theta)>& at, double len, double dir, const Fit& off, const FringeOpts& o) {
  const double L = orElse(o.L, c.t.torso.length);
  const double a = o.theta[0], b = o.theta[1];
  const int n = o.n;
  const auto cut = [=, ragged = c.ragged()](double th) { return (0.35 + 0.65 * zig(th, a, b - a, n)) * (ragged ? 0.55 + 0.45 * noise1(th * 7 + len * 90) : 1); };
  const Line top = [=](double th) { return at(th) - (dir * 0.004) / L; }, end = [=](double th) { return at(th) + (dir * len * cut(th)) / L; };
  c.loft(channel, tube.in(c), {.from = dir > 0 ? top : end, .to = dir > 0 ? end : top, .cols = n, .steps = 3, .theta = V2{a, b}, .offset = [=](double k, double th, double tt) { return off(th, tt) + 0.0012 + 0.003 * (dir > 0 ? k : 1 - k); }, .tear = false});
}

namespace {

/** Two thongs tied through the cloth, their ends hanging, a bead at the knot: sewn on a skirt in rows. */
void ties(Ctx& c, const Str& thong, const Str& bead, const SkirtOpts& shape, const List<double>& at, double v, double len, double extra = 0) {
  for (size_t i = 0; i < at.size(); i++) {
    const double a = at[i];
    if (c.ragged() && c.rand(i * 5 + round(v * 40)) < (c.torn() ? 0.6 : 0.3)) continue;
    for (const double s : {1, -1}) skirt(c, thong, shape.with({.theta = V2{a + s * 0.013 - 0.009, a + s * 0.013 + 0.009}, .cols = 2, .range = V2{v, v + len * (s > 0 ? 1 : 0.8)}, .extra = extra + 0.0032, .lip = 0}));
    skirt(c, bead, shape.with({.theta = V2{a - 0.024, a + 0.024}, .cols = 2, .range = V2{v - 0.012, v + 0.006}, .extra = extra + 0.0036, .lip = 0}));
  }
}

/** A figure in steps, as a loom makes it: `rows` bars one over another, each narrower than the last, upward (1) from the waist on the body or downward (-1) on the skirt. */
void steps(Ctx& c, const Str& channel, const Fit& fit, const SkirtOpts& shape, double mid, double half, int rows, double h, int dir, double base = 0, double lift = 0.0016) {
  const Tube& t = c.t.torso;
  const double L = t.length, y0 = t.tOf(shape.top), len = shape.top - shape.hem;
  for (int i = 0; i < rows; i++) {
    const double w = half * (1 - double(i) / rows), a = base + i * h, b = a + h;
    const int cols = static_cast<int>(max(2, round(w * 14)));
    if (dir > 0) c.loft(channel, t, {.from = y0 + a / L, .to = y0 + b / L, .cols = cols, .steps = 1, .theta = V2{mid - w, mid + w}, .offset = [=](double, double th, double tt) { return fit(th, tt) + lift; }, .tear = false});
    else skirt(c, channel, shape.with({.theta = V2{mid - w, mid + w}, .cols = cols, .range = V2{max(0.002, a / len), b / len}, .extra = shape.extra + lift, .lip = 0}));
  }
}

/** A small four-stepped square on a yoke. */
void steps4(Ctx& c, const Tube& t, const Fit& fit, double a, double at) {
  const double L = t.length, h = 0.0085;
  for (const auto& [w, y] : List<V2>{{0.035, -1}, {0.075, 0}, {0.035, 1}}) c.loft(w > 0.05 ? "figure" : "second", t, {.from = at + ((y - 0.5) * h) / L, .to = at + ((y + 0.5) * h) / L, .cols = 2, .steps = 1, .theta = V2{a - w, a + w}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0024; }, .tear = false});
}

double LEGEND(const Ctx& c) { return c.t.legL.m("ankle", -0.02); }

const BootSpec& HIGHMOC() {
  static const BootSpec s{.off = 0.0066, .top = 0.33, .topFn = [](double th) { return 0.012 * near(th, FRONT, 1); }, .shaftOff = [](double k) { return SHAFT + 0.004 * (1 - k); }, .fit = SHAFT, .throat = 0.03, .sole = 0.004, .margin = 0.001, .crisp = 0.55, .toe = Toe::Round};
  return s;
}

void bringClothes() {
  registerPart({
    .id = "hidedress",
    .slot = "top",
    .filed = filed("medieval-steam americas"),
    .label = "Hide dress with a beaded yoke",
    .about = "A dress of two soft smoked skins to the calf, a third laid over the shoulders as a yoke with rows of beadwork across it, open sleeves that end at the elbow in a fringe, thongs tied in rows down the skirt and a deep fringe at the hem, a belt set with silver discs: a woman of the plains, on a working day or at a dance.",
    .walks = {"townsfolk", "labourer", "learned", "performer", "traveller", "gentry"},
    .frame = "feminine",
    .tags = {"skirted", "halfsleeves"},
    .channels = {{"main", HIDE()}, {"yoke", {.label = "Yoke & sleeves", .color = "#e0c79c", .kind = "leather"}}, {"fringe", FRINGE()}, {"trim", BEADWORK()}, {"bead", {.label = "Beads", .color = "#c8402f", .kind = "plastic"}}, {"belt", {.label = "Belt", .color = "#5a3826", .kind = "leather"}}, {"disc", {.label = "Discs", .color = SILVER, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0015, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0022; };
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.012 - 0.012 * near(th, FRONT, 1.1)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the yoke, over the shoulders and down to the breast, its edge cut in a fringe under a band of beads
      const double yl = t.m("chest", 0.005), W = 0.98;
      bodice(c, "yoke", yl, neck, [=](double, double th, double tt) { return over(th, tt); }, {}, 16);
      for (const double mid : {FRONT, BACK}) {
        fringe(c, "fringe", "torso", yl + 0.006 / L, 0.075, -1, over, {.theta = {mid - W, mid + W}, .n = 30});
        for (const auto& [y, h] : List<V2>{{0.004, 0.02}, {0.05, 0.013}, {0.085, 0.008}}) c.loft("trim", t, {.from = yl + y / L, .to = yl + (y + h) / L, .cols = 18, .steps = 2, .theta = V2{mid - W + y * 2.4, mid + W - y * 2.4}, .offset = [=](double, double a, double tt) { return over(a, tt) + 0.0016; }, .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
        if (!c.ragged()) rivets(c, "bead", t, yl + 0.0385 / L, spread(mid - W * 0.8, mid + W * 0.8, 9), [&](double a, double tt) { return over(a, tt) + 0.001; }, 0.0042);
      }
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.003 / L, f * TAU}; }, [&](double a, double tt) { return over(a, tt) + 0.0006; }, 0.0034, 44, 4);
      // sleeves of the same skin, open below the elbow
      const double end = arm.m("elbow", 0.03), open = arm.m("shoulder", 0.06);
      const Fit base = fitted(c, O + 0.0012, {.tight = 0.004, .slack = 0.006, .folds = 0.002});
      const Fit sl = [=](double a, double tt) { return base(a, tt) + 0.034 * pow(smoothstep(open, end, tt), 1.3) * (0.3 + 0.7 * near(a, BACK, 1.8)); };
      fittedSleeves(c, "yoke", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        if (!(c.torn() && sgn > 0)) fringe(c, "fringe", tube, end - 0.004 / AL, 0.07, 1, [=](double a) { return sl(a, end); }, {.n = 26, .L = AL});
        c.loft("trim", tube, {.from = end - 0.026 / AL, .to = end - 0.006 / AL, .cols = 22, .steps = 2, .offset = [=](double, double a, double tt) { return sl(a, tt) + 0.0014; }, .lipStart = 0.002, .tear = false});
      });
      bustLines(c, "ink", fit, {.under = false});
      const Fit drawn = [=](double a, double tt) { return fit(a, tt) + 0.0004; };
      torsoStrokes(c, "ink", drawn, {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.8}});
      torsoStrokes(c, "ink", drawn, {{t.m("waist", 0.08), t.m("waist", 0.035), 1.3, 0.7}}, {}, BACK);
      for (const double a : {0.0, PI}) sinew(c, "ink", fit, waist + 0.03 / L, t.m("chest", -0.04), a, 5);
      // the skirt: the fringe is the same skin a little longer, under it
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.31, .offset = O, .flare = 0.2, .pleats = 5, .pleatDepth = 0.014, .rows = 18, .cols = 52, .bloom = 0.006, .clear = 0.02, .seat = 0.07});
      skirt(c, "fringe", shape.with({.hem = shape.hem - 0.06, .offset = O - 0.0015, .hemFn = [more = c.torn() ? 1.3 : 1](double th) { return -0.05 * (1 - zig(th, 0, TAU, 52)) * more; }, .range = V2{fringeFrom(shape, 0.06), 1}}));
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.925, 0.965}, .extra = 0.0018, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.865, 0.88}, .extra = 0.0018, .lip = 0}));
      for (const auto& [v, k] : List<V2>{{0.34, 0.18}, {0.62, 0}}) ties(c, "fringe", "bead", shape, all(spread(FRONT - 1.05 + k, FRONT + 1.05 - k, 5), spread(BACK - 0.8, BACK + 0.8, 3)), v, 0.13);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.2, 0.84}, 0.007);
      // the belt: discs all the way round, and its long end at the left hip
      const double by = waist - 0.004 / L, bo = O + 0.001;
      const int n = 11;
      band(c, "belt", t, by - 0.019 / L, by + 0.019 / L, bo, 0.0042);
      for (int i = 0; i < n; i++) {
        if (c.ragged() && c.rand(i + 60) < (c.torn() ? 0.5 : 0.2)) continue;
        const Pt at = on(t, by, FRONT + (double(i) / n) * TAU, bo + 0.0048);
        ball(c.m("disc"), facing(at.p, at.n, {0.017, 0.017, 0.0042}), skinAt(t, by), {.rows = 4, .cols = 12});
        ball(c.m("belt"), facing(at.p.clone().addScaledVector(at.n, 0.004), at.n, {0.0044, 0.0044, 0.0012}), skinAt(t, by), {.rows = 2, .cols = 6});
      }
      struct Hanging { double v0, v1; Str ch; double w; };
      if (!c.torn()) for (const auto& [v0, v1, ch, w] : List<Hanging>{{0.0, 0.42, "belt", 0.05}, {0.1, 0.14, "disc", 0.034}, {0.22, 0.26, "disc", 0.034}, {0.34, 0.38, "disc", 0.034}}) skirt(c, ch, shape.with({.theta = V2{0.5 - w, 0.5 + w}, .cols = 3, .range = V2{max(0.01, v0), v1}, .extra = ch == "belt" ? 0.0056 : 0.0072, .lip = 0.001}));
    },
    .covers = [](Ctx& c) { return all({torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.08))}, underBriefsCovers(c), armCover(c.t.armL.m("elbow", -0.03))); },
  });

  registerPart({
    .id = "warshirt",
    .slot = "top",
    .filed = filed("medieval-steam americas"),
    .label = "War shirt",
    .about = "A shirt of pale tanned skin to the thigh, open at the sides, a broad strip of beadwork over each shoulder and down each sleeve with locks of dark hair and white fur hanging from its edge, a bib of red cloth at the neck, short bars painted on the arms for what has been done: not worn every day, nor by everybody.",
    .walks = {"guard", "gentry", "rogue", "performer", "learned"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", HIDE("#dcc79f")}, {"fringe", FRINGE("#c0a171")}, {"trim", BEADWORK("#3a78a8")}, {"bib", {.label = "Bib", .color = "#a83428", .kind = "felt"}}, {"lock", {.label = "Hair locks", .color = "#2a211b", .kind = "hair"}}, {"fur", {.label = "Fur tails", .color = "#efe9dc", .kind = "fur"}}, {"paint", {.label = "Paint", .color = "#7a2f22"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.002;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.012);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the bib, before and behind, edged with beads
      for (const double mid : {FRONT, BACK}) {
        const double W = 0.46;
        const Line lo = [=](double th) { return neck(FRONT) - (0.016 + 0.092 * (1 - pow(abs(th - mid) / W, 1.4))) / L; };
        c.loft("bib", t, {.from = lo, .to = [=](double th) { return neck(th) - 0.001 / L; }, .rows = 6, .cols = 16, .theta = V2{mid - W, mid + W}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0016; }, .lipStart = 0.002, .tear = false});
        piping(c, "trim", t, [&](double f) { const double th = mid - W + 2 * W * f; return V2{lo(th) + 0.003 / L, th}; }, [&](double th, double tt) { return fit(th, tt) + 0.0026; }, 0.0032, 18, 4);
      }
      // the strips over the shoulders, with locks hanging from their lower ends and their outer edge
      const double yl = t.m("chest", -0.06), S = 0.66;
      const auto gone = [&](int i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.6 : 0.3); };
      int id = 0;
      const auto hang = [&](const Tube& tube, const Path& p, const Fit& off, double fat = 1) {
        const int i = id++;
        if (gone(i)) return;
        piping(c, i % 3 == 1 ? "fur" : "lock", tube, p, [&](double a, double tt) { return off(a, tt) + 0.0052; }, [=](double f) { return fat * 0.0052 * pow(sin(PI * lerp(0.14, 0.97, f)), 0.7); }, 7, 5);
      };
      for (const double mid : {FRONT, BACK}) for (const double s : {1, -1}) {
        const double a = mid + s * S;
        ridge(c, "trim", t, yl, neck(a) - 0.006 / L, a, 0.15, [=](double, double th, double tt) { return fit(th, tt) + 0.0004; }, 0.0022, 16);
        for (const double e : {1, -1}) piping(c, "bib", t, [&](double f) { return V2{lerp(yl, neck(a) - 0.008 / L, f), a + e * 0.155}; }, [&](double th, double tt) { return fit(th, tt) + 0.0012; }, 0.0022, 10, 4);
        for (const double x : {-0.11, 0.0, 0.11}) hang(t, [&](double f) { return V2{yl - (0.075 * f) / L, a + x + s * 0.02 * f}; }, fit);
        for (const double y : {0.05, 0.1}) hang(t, [&](double f) { return V2{yl + (y - 0.07 * f) / L, a + s * (0.18 + 0.05 * f)}; }, fit, 0.9);
      }
      for (const double a : {0.0, PI}) sinew(c, "ink", fit, waist + 0.03 / L, t.m("chest", -0.05), a, 4);
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", [&](double th, double tt) { return fit(th, tt) + 0.0004; }, {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.8}});
      const double wrist = arm.m("wrist", -0.008);
      const Fit sl = fitted(c, O, {.tight = 0.006, .slack = 0.009, .folds = 0.003});
      fittedSleeves(c, "main", wrist, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", 0.045), UP = 90 * DEG;
        c.loft("trim", tube, {.from = a0, .to = wrist - 0.012 / AL, .rows = finer(arm, arm.m("elbow"), 22), .cols = 5, .theta = V2{UP - 0.36, UP + 0.36}, .offset = [=](double, double a, double tt) { return sl(a, tt) + 0.0018; }, .tear = false});
        for (const double e : {1, -1}) piping(c, "bib", tube, [&](double f) { return V2{lerp(a0, wrist - 0.014 / AL, f), UP + e * 0.37}; }, [&](double a, double tt) { return sl(a, tt) + 0.001; }, 0.0021, 22, 4);
        // (the locks lie along the sleeve, down its back edge)
        const double back = UP + sgn * -0.42;
        for (int i = 0; i < 7; i++) hang(tube, [&](double f) { return V2{lerp(a0 + 0.03 / AL, wrist - 0.1 / AL, double(i) / 6) + (0.072 * f) / AL, back - sgn * (0.02 + 0.3 * f)}; }, sl);
        if (!(c.torn() && sgn > 0)) fringe(c, "fringe", tube, wrist - 0.003 / AL, 0.04, 1, [=](double a) { return sl(a, wrist) - 0.001; }, {.n = 20, .L = AL});
        const double e0 = arm.m("elbow", 0.05);
        for (int i = 0; i < 4; i++) strokes(c, "paint", tube, [&](double a, double tt) { return sl(a, tt) + 0.0009; }, {{e0 + (0.022 * i) / AL, e0 + (0.022 * i) / AL, UP + sgn * 0.55, UP + sgn * 1.5}}, {.width = 0.0085, .taper = false, .n = 6});
      });
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.2, .offset = O, .flare = 0.07, .pleats = 4, .pleatDepth = 0.008, .hemFn = [](double th) { return 0.045 * pow(abs(cos(th)), 3) * -1; }, .cols = 52, .bloom = 0.006});
      skirt(c, "fringe", shape.with({.hem = shape.hem - 0.055, .offset = O - 0.0015, .hemFn = [hem = shape.hemFn, more = c.torn() ? 0.06 : 0.045](double th) { return hem(th) - more * (1 - zig(th, 0, TAU, 52)); }, .range = V2{fringeFrom(shape, 0.055), 1}}));
      skirt(c, "main", shape);
      // the sides open from the hip down
      skirtLines(c, "ink", shape, {0, PI}, {0.35, 1}, 0.014);
      skirtLines(c, "ink", shape, {FRONT - 0.7, FRONT + 0.8, BACK - 0.6, BACK + 0.5}, {0.3, 0.88});
    },
    .covers = [](Ctx& c) { return all({torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.07))}, underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "steptunic",
    .slot = "top",
    .filed = filed("medieval-sail americas"),
    .label = "Woven tunic with a stepped band",
    .about = "A wide straight tunic to the knee, one piece of fine wool folded over at the shoulder and sewn up the sides with holes left for the arms, a stepped yoke let into it at the neck and a band of stepped figures woven round the middle: the mountain towns, where who somebody is can be read off what they have on.",
    .walks = {"gentry", "guard", "learned", "labourer", "townsfolk", "traveller"},
    .tags = {"skirted", "halfsleeves", "ease"},
    .channels = {{"main", {.label = "Wool", .color = "#a5322a"}}, {"band", {.label = "Band & yoke", .color = "#26222a"}}, {"figure", {.label = "Figures", .color = "#e0b13e"}}, {"second", {.label = "Second figures", .color = "#e9e0c8"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.002, waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.01);
      const double chest = t.m("chest", 0.02), FULL = 0.024;
      // it falls straight from the chest and does not go in at the waist
      const Fit fit = [=, low = t.m("waist", 0.05)](double th, double tt) { return O + FULL * smoothstep(chest, low, tt) * (0.7 + 0.3 * abs(cos(th))); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the yoke, before and behind: a stepped point under the neck
      for (const double mid : {FRONT, BACK}) for (const auto& [w, d0, d1] : List<V3>{{0.6, 0, 0.05}, {0.42, 0.05, 0.085}, {0.24, 0.085, 0.12}}) {
        c.loft("band", t, {.from = [=, d1 = d1](double) { return neck(FRONT) - (d1 + 0.004) / L; }, .to = [=, d0 = d0](double th) { return d0 ? neck(FRONT) - d0 / L : neck(th) - 0.001 / L; }, .cols = static_cast<int>(round(w * 26)), .steps = 2, .theta = V2{mid - w, mid + w}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0015; }, .tear = false});
      }
      for (const double mid : {FRONT, BACK}) if (!c.ragged() || mid == FRONT) for (const double x : {-0.3, 0.0, 0.3}) steps4(c, t, fit, mid + x, neck(FRONT) - (x ? 0.03 : 0.07) / L);
      piping(c, "figure", t, [&](double f) { return V2{neck(f * TAU) - 0.002 / L, f * TAU}; }, [&](double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0034, 44, 4);
      // short wide sleeves: the width of the cloth, no more
      const double end = arm.m("bicep", 0.01);
      const Fit sl = [=, root = arm.m("shoulder", 0.02)](double th, double tt) { return O + 0.003 + 0.02 * smoothstep(root, end, tt) * (0.45 + 0.55 * near(th, BACK, 1.8)); };
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        c.loft("band", tube, {.from = end - 0.03 / AL, .to = end - 0.004 / AL, .cols = 20, .steps = 2, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0014; }, .tear = false});
        c.loft("figure", tube, {.from = end - 0.02 / AL, .to = end - 0.014 / AL, .cols = 20, .steps = 1, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0022; }, .tear = false});
      });
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.32 : 0.4), .offset = O + FULL * 0.86, .flare = 0.05, .pleats = 4, .pleatDepth = 0.01, .rows = 14, .cols = 56, .clear = 0.024, .seat = 0.06, .crease = 0.01});
      skirt(c, "main", shape);
      // the band round the middle: dark, a stepped lozenge every so often, a small one between
      const double H = 0.066, len = shape.top - shape.hem;
      const int N = 9;
      c.loft("band", t, {.from = waist, .to = waist + H / L, .cols = 56, .steps = 3, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0012; }, .tear = false});
      skirt(c, "band", shape.with({.range = V2{0, H / len}, .extra = 0.0012, .lip = 0}));
      c.loft("figure", t, {.from = waist + H / L, .to = waist + (H + 0.007) / L, .cols = 56, .steps = 1, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0016; }, .tear = false});
      skirt(c, "figure", shape.with({.range = V2{H / len, (H + 0.007) / len}, .extra = 0.0016, .lip = 0}));
      for (int i = 0; i < N; i++) {
        const double a = FRONT + (double(i) / N) * TAU, w = 0.3;
        const bool fade = c.torn() && i % 4 == 2;
        if (fade) continue;
        for (const int dir : {1, -1}) {
          steps(c, i % 2 ? "second" : "figure", fit, shape, a, w, 4, 0.0135, dir, 0, 0.0022);
          steps(c, "main", fit, shape, a, w * 0.5, 2, 0.0135, dir, 0, 0.003);
        }
      }
      skirt(c, "band", shape.with({.range = V2{0.93, 0.985}, .extra = 0.0015, .lip = 0}));
      skirt(c, "figure", shape.with({.range = V2{0.95, 0.963}, .extra = 0.0024, .lip = 0}));
      skirtLines(c, "ink", shape, {0, PI, FRONT - 0.7, FRONT + 0.75, BACK - 0.5, BACK + 0.6}, {0.3, 0.9}, 0.008);
      for (const double a : {0.0, PI}) strokes(c, "ink", t, [&](double th, double tt) { return fit(th, tt) + 0.0004; }, {{waist + (H + 0.012) / L, t.m("chest", -0.03), a, a}}, {.width = 0.0017, .taper = false});
    },
    .covers = [](Ctx& c) { return all({torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06))}, underBriefsCovers(c), armCover(c.t.armL.m("bicep", -0.03))); },
  });

  registerPart({
    .id = "pinneddress",
    .slot = "top",
    .filed = filed("medieval-sail americas"),
    .label = "Wrapped dress with two pins",
    .about = "One great rectangle of woven wool wrapped round under the arms down to the ankle, drawn up over the shoulders and held there by two long silver pins with a cord between them, a broad patterned belt wound tight round the waist: a woman of the terraces, a weaver, a lady of the high city.",
    .walks = {"townsfolk", "labourer", "learned", "gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", {.label = "Wool", .color = "#2f3f66"}}, {"band", {.label = "Bands", .color = "#b8403a"}}, {"figure", {.label = "Figures", .color = "#e6c35a"}}, {"belt", {.label = "Belt", .color = "#c25a2c", .kind = "braid"}}, {"pins", {.label = "Pins", .color = SILVER, .kind = "metal"}}, {"cord", {.label = "Cord & tassels", .color = "#d9a640"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.0015, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const StrapLine line = strapLine(c, 0.115, 0.055, 0.03, 1, 0.05);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "band", line, O, 0.018);
      bustLines(c, "ink", fit, {});
      // drawn up into folds under each pin
      for (const double s : {1, -1}) strokes(c, "ink", t, [&](double th, double tt) { return fit(th, tt) + 0.0005; }, {{t.m("chest", -0.03), t.m("chest", 0.06), FRONT - s * 0.42, FRONT - s * 0.78}, {t.m("chest", 0.0), t.m("chest", 0.065), FRONT - s * 1.12, FRONT - s * 0.9}, {t.m("waist", 0.05), t.m("chest", -0.06), FRONT - s * 0.75, FRONT - s * 1.02}}, {.width = 0.002});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.1, .offset = O, .flare = 0.15, .pleats = 6, .pleatDepth = 0.016, .rows = 22, .cols = 54, .bloom = 0.004, .clear = 0.024, .seat = 0.08});
      const double len = shape.top - shape.hem;
      skirt(c, "main", shape);
      struct Stripe { double v0, v1; Str ch; double ex; };
      for (const auto& [v0, v1, ch, ex] : List<Stripe>{{0.86, 0.985, "band", 0.0016}, {0.885, 0.9, "figure", 0.0024}, {0.945, 0.96, "figure", 0.0024}, {0.79, 0.81, "band", 0.0016}}) skirt(c, ch, shape.with({.range = V2{v0, v1}, .extra = ex, .lip = 0}));
      // the edge of the wrap, down the left side, bound in the same colour
      skirt(c, "band", shape.with({.theta = V2{0.32, 0.4}, .cols = 2, .range = V2{0.02, 0.99}, .extra = 0.0022, .lip = 0}));
      skirtLines(c, "ink", shape, all({0.29}, pleatLines(shape)), {0.12, 0.78}, 0.008);
      // the belt: broad, a stripe along each edge, its figures between, the ends hanging at the right hip
      const double b0 = waist - 0.034 / L, b1 = waist + 0.05 / L, bo = O + 0.002;
      c.loft("belt", t, {.from = b0, .to = b1, .cols = 48, .steps = 5, .offset = [=](double k, double th, double tt) { return fit(th, tt) + bo - O + 0.003 * sqrt(sin(PI * lerp(0.08, 0.92, k))); }, .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
      for (const double y : {b0 + 0.009 / L, b1 - 0.009 / L}) c.loft("figure", t, {.from = y - 0.0045 / L, .to = y + 0.0045 / L, .cols = 48, .steps = 2, .offset = [=](double k, double th, double tt) { return fit(th, tt) + bo - O + 0.0034 + 0.0008 * sin(PI * k); }, .tear = false});
      if (!c.torn()) for (const auto& [da, f] : List<V2>{{-0.06, 0.3}, {0.07, 0.24}}) {
        const V2 at{2.35 + da - 0.05, 2.35 + da + 0.05};
        skirt(c, "belt", shape.with({.theta = at, .cols = 3, .range = V2{0.01, f}, .extra = 0.0055, .lip = 0.001}));
        if (!c.ragged()) skirt(c, "cord", shape.with({.theta = at, .cols = 6, .range = V2{f, f + 0.035 / len}, .extra = 0.0052, .lip = 0}));
      }
      // the pins: a broad flat disc on a long shank that sticks up behind it, a cord slung between
      const double th0 = 0.86, tp = min(line.cut->neck(th0) - 0.004 / L, t.m("chest", 0.085));
      for (const double th : {th0, PI - th0}) {
        const Pt at = on(t, tp, th, fit(th, tp) + 0.006);
        const Skin s = skinAt(t, t.tOf(at.p.y));
        const double side = sign(cos(th));
        const Vec3 dir = Vec3(-side * 0.45, 0.85, 0.12).normalize();
        ball(c.m("pins"), facing(at.p, at.n, {0.0205, 0.0205, 0.0046}), s, {.rows = 4, .cols = 16});
        ball(c.m("pins"), facing(at.p.clone().addScaledVector(at.n, 0.004), at.n, {0.007, 0.007, 0.004}), s, {.rows = 3, .cols = 8});
        sweep(c.m("pins"), {at.p.clone().addScaledVector(dir, 0.012), at.p.clone().addScaledVector(dir, -0.045).addScaledVector(at.n, 0.002), at.p.clone().addScaledVector(dir, -0.082).addScaledVector(at.n, 0.004)}, [](double f) { return 0.0028 * (1 - 0.75 * f); }, s, {.cols = 5, .caps = true});
      }
      if (!c.torn()) {
        piping(c, "cord", t, [&](double f) { return V2{tp - (0.02 + 0.055 * sin(PI * f)) / L, lerp(th0 + 0.04, PI - th0 - 0.04, f)}; }, [&](double th, double tt) { return fit(th, tt) + 0.004; }, 0.003, 22, 5);
        if (!c.ragged()) for (const double x : {-0.05, 0.05}) piping(c, "cord", t, [&](double f) { return V2{tp - (0.074 + 0.05 * f) / L, FRONT + x * (1 + f)}; }, [&](double th, double tt) { return fit(th, tt) + 0.0052; }, [](double f) { return 0.0028 + 0.0045 * smoothstep(0.45, 0.6, f); }, 7, 6);
      }
    },
    .covers = [](Ctx& c) { return all({torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("chest", 0.02))}, underBriefsCovers(c)); },
  });

  // ---- legs and feet --------------------------------------------------------------------------------

  registerPart({
    .id = "flapleggings",
    .slot = "bottom",
    .filed = filed("medieval-steam americas"),
    .label = "Leggings with a beaded flap",
    .about = "Leggings of dark trade cloth cut straight, their outer seam left as a wide flap edged with ribbon and beads, gartered under the knee, and between them a long breechcloth whose ends hang before and behind with a border worked on them: the woods, the lakes and the plains alike.",
    .walks = {"guard", "traveller", "gentry", "performer", "rogue", "townsfolk", "learned"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Cloth", .color = "#28344f"}}, {"flap", {.label = "Breechcloth", .color = "#a83428", .kind = "felt"}}, {"trim", BEADWORK("#e3d6b4", "Beaded edges")}, {"garter", {.label = "Garters", .color = "#d08a34", .kind = "braid"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const Tube& leg = c.t.legL;
      const double L = leg.length, top = seat(c, "main", B), end = LEGEND(c), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.003);
      const Fit off = [=, calf = leg.m("knee", 0.09)](double th, double t) { return B + 0.0035 * smoothstep(0.03, 0.2, t) + 0.004 * smoothstep(calf, end, t) + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", [torn = c.torn(), end, rag = leg.m("knee", 0.2)](double sgn) { return torn && sgn > 0 ? rag : end; }, [=](double, double th, double t) { return off(th, t); }, 0.005, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        const double low = c.torn() && sgn > 0 ? leg.m("knee", 0.19) : end - 0.002, o = outer(sgn), hi = leg.m("hip", 0.09);
        // the flap: it stands off the outside of the leg, and its edge is the ribbon
        const auto wing = [&](const Str& ch, double a, double b, double extra) {
          const double one = o + sgn * a, two = o + sgn * b;
          c.loft(ch, tube, {.from = hi, .to = low, .rows = finer(leg, knee, 26, 0.14), .cols = 4, .theta = V2{min(one, two), max(one, two)}, .offset = [=](double, double th, double t) { return off(th, t) + extra + 0.009 * smoothstep(0.75, 0, abs(th - o - sgn * -0.3) / 0.6) * smoothstep(hi, hi + 0.12, t); }, .lipStart = 0.002, .lipEnd = 0.003, .tear = false});
        };
        wing("main", -0.42, 0.08, 0.0016);
        wing("trim", -0.42, -0.26, 0.0032);
        const double g = leg.m("knee", 0.075);
        band(c, "garter", tube, g - 0.013 / L, g + 0.013 / L, B + 0.006, 0.0032);
        if (!c.ragged()) for (const double x : {-0.12, 0.06, 0.2}) piping(c, "garter", tube, [&](double f) { return V2{g + (0.012 + 0.07 * f) / L, o + sgn * (0.35 + x) + 0.03 * f}; }, [&](double th, double t) { return off(th, t) + 0.006; }, [](double f) { return 0.0026 + 0.0022 * f; }, 6, 5);
        legLines(c, "ink", tube, sgn, off, low, {.stack = false, .seam = false});
      });
      const Tube& t = c.t.torso;
      const double TL = t.length;
      for (const auto& [mid, len] : List<V2>{{FRONT, 0.4}, {BACK, 0.36}}) {
        const double W = 0.42;
        const SkirtOpts shape{.top = t.sOf(top - 0.02), .hem = c.d.hipY - (c.torn() && mid == BACK ? 0.2 : len), .offset = B + 0.005, .flare = 0.02, .theta = V2{mid - W, mid + W}, .rows = 14, .cols = 12, .blend = OWN_THIGH.blend, .clear = 0.02, .seat = 0.05, .split = 0.16, .crease = 0.008};
        const auto at = [&, mid = mid](double a, double b, double v0, double v1, const Str& ch, double ex) { skirt(c, ch, shape.with({.theta = V2{mid + a, mid + b}, .cols = 2, .range = V2{v0, v1}, .extra = ex, .lip = 0})); };
        skirt(c, "flap", shape);
        at(-W + 0.03, W - 0.03, 0.9, 0.95, "trim", 0.0016);
        for (const double s : {1, -1}) at(s > 0 ? W - 0.09 : -W + 0.03, s > 0 ? W - 0.03 : -W + 0.09, 0.3, 0.92, "trim", 0.0016);
        // a flower worked in the middle of it: a stem, leaves in pairs, a round head
        if (!c.ragged()) {
          at(-0.012, 0.012, 0.58, 0.86, "garter", 0.0014);
          for (const double v : {0.64, 0.72, 0.8}) for (const double s : {1, -1}) at(s > 0 ? 0.02 : -0.02 - 0.1, s > 0 ? 0.12 : -0.02, v, v + 0.028, "trim", 0.0014);
          at(-0.075, 0.075, 0.5, 0.58, "trim", 0.0014);
          at(-0.035, 0.035, 0.522, 0.558, "garter", 0.0022);
        }
        skirtLines(c, "ink", shape, {mid - 0.2, mid + 0.22}, {0.08, 0.4}, 0.006);
      }
      band(c, "garter", t, top - 0.028 / TL, top + 0.002 / TL, B + 0.004, 0.0044);
    },
    .covers = [](Ctx& c) {
      const double low = LEGEND(c) - 0.03;
      return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {.tube = "legL", .from = 0, .to = c.torn() ? c.t.legL.m("knee", 0.15) : low}, {.tube = "legR", .from = 0, .to = low}};
    },
  });

  registerPart({
    .id = "bandskirt",
    .slot = "bottom",
    .filed = filed("medieval-steam americas"),
    .label = "Woven skirt with bands",
    .about = "A length of heavy wool wrapped round and pleated in at the hips, down to the calf, woven across in bands of five colours, a long sash wound over the top of it with its tassels hanging: the market in a mountain valley, or a field above it.",
    .walks = {"townsfolk", "labourer", "performer", "learned", "traveller"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Wool", .color = "#8a2f3f"}}, {"band", {.label = "Broad bands", .color = "#24607a"}}, {"light", {.label = "Light lines", .color = "#ecd9a8"}}, {"figure", {.label = "Patterned bands", .color = "#d9822e", .kind = "braid"}}, {"sash", {.label = "Sash", .color = "#3f7a4a", .kind = "braid"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.001, top = t.m("belt", 0.055);
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.36 : 0.23, .offset = B, .flare = 0.3, .pleats = 9, .pleatDepth = 0.024, .rows = 20, .cols = 64, .bloom = 0.006, .clear = 0.018, .seat = 0.08});
      skirt(c, "main", shape);
      struct Woven { double v0, v1; Str ch; };
      for (const auto& [v0, v1, ch] : List<Woven>{{0.24, 0.3, "figure"}, {0.42, 0.52, "band"}, {0.62, 0.66, "figure"}, {0.74, 0.86, "band"}, {0.92, 0.985, "figure"}}) {
        skirt(c, ch, shape.with({.range = V2{v0, v1}, .extra = 0.0014, .lip = 0}));
        for (const double v : {v0 - 0.006, v1 - 0.006}) skirt(c, "light", shape.with({.range = V2{v, v + 0.012}, .extra = 0.002, .lip = 0}));
      }
      skirtLines(c, "ink", shape.with({.extra = 0.0012}), pleatLines(shape), {0.08, 0.9}, 0.009);
      band(c, "sash", t, top - 0.05 / L, top + 0.006 / L, B + 0.001, 0.0062);
      strokes(c, "ink", t, B + 0.008, {{top - 0.02 / L, top - 0.026 / L, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 36});
      if (!c.torn()) for (const auto& [da, f] : List<V2>{{-0.05, 0.42}, {0.08, 0.34}}) {
        const V2 at{0.95 + da - 0.045, 0.95 + da + 0.045};
        skirt(c, "sash", shape.with({.theta = at, .cols = 3, .range = V2{0.01, f}, .extra = 0.0068, .lip = 0.001}));
        if (!c.ragged()) skirt(c, "light", shape.with({.theta = at, .cols = 3, .range = V2{f, f + 0.06}, .extra = 0.0066, .lip = 0}));
      }
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "highmoccasins",
    .slot = "boots",
    .filed = filed("prehistoric | medieval-steam americas"),
    .label = "Tall wrapped moccasins",
    .about = "Soft hide from the sole to just under the knee, one edge wrapped over the other down the outside of the leg and shut with silver buttons, bound twice with a thong, the top folded over in a cuff with a fringe: they make no noise, turn thorns and come off quickly.",
    .walks = {"guard", "rogue", "traveller", "performer", "gentry", "learned", "labourer"},
    .tags = {"tall"},
    .channels = {{"main", HIDE("#b58a58")}, {"cuff", {.label = "Cuff & fringe", .color = "#d2b283", .kind = "leather"}}, {"seam", {.label = "Seam & thongs", .color = "#5a3f28", .kind = "leather"}}, {"disc", {.label = "Buttons", .color = SILVER, .kind = "metal"}}, {"bead", BEADWORK("#2f7a96", "Beads")}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const BootSpec& s = HIGHMOC();
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double o = sgn > 0 ? 0 : PI, wrap = 0.0012;
        upper(sh, "main");
        sole(sh, "main");
        shaft(sh, "main", [leg = &leg](double, double th, double t) { return 0.0014 * sin(th * 3 + leg->sOf(t) * 48); });
        // the lap down the outside, and the gathered seam round the toes
        shaftSeam(sh, "seam", [&](double f) { return V2{lerp(s.top - 0.05, 0.03, f), o + sgn * (0.35 + 0.12 * sin(f * 5))}; }, wrap, 0.002, 18);
        seam(sh, "seam", [&](double f) { return V2{sh.fz(0.098 + 0.056 * sin(PI * f)), (90 + lerp(-64, 64, f)) * DEG}; }, 0.0008, 0.002, 16);
        seam(sh, "bead", [&](double f) { return V2{sh.fz(lerp(0.075, 0.13, f)), 90 * DEG}; }, 0.001, 0.0034, 8);
        for (const auto& [h, n] : List<V2>{{0.045, 0}, {0.19, 1}}) {
          for (const double d : {0.0, 0.011}) shaftBand(sh, "seam", h + d, h + d + 0.006, 0.0022, 0.002);
          if (!c.torn() || n) {
            Vec3 nn;
            const Vec3 p = onShaft(sh, leg.m("ankle", -h - 0.008), o + sgn * 0.75, 0.005, &nn);
            ball(c.m("seam"), facing(p, nn, {0.006, 0.005, 0.004}), skinAt(leg, leg.m("ankle", -h)), {.rows = 3, .cols = 6});
            for (const double x : {0.1, -0.08}) shaftSeam(sh, "seam", [&, h = h](double f) { return V2{h - 0.045 * f, o + sgn * (0.75 + x * f)}; }, 0.0036, 0.0019, 6);
          }
        }
        const double heights[] = {0.09, 0.135, 0.245};
        for (int i = 0; i < 3; i++) {
          if (c.ragged() && (i + (sgn > 0 ? 1 : 0)) % 2) continue;
          const double h = heights[i];
          Vec3 nn;
          const Vec3 p = onShaft(sh, leg.m("ankle", -h), o + sgn * 0.2, 0.003, &nn);
          ball(c.m("disc"), facing(p, nn, {0.0105, 0.0105, 0.004}), skinAt(leg, leg.m("ankle", -h)), {.rows = 4, .cols = 10});
        }
        // the cuff, and the fringe under it
        const double ch = s.top - 0.055;
        if (!(c.torn() && sgn > 0)) shaft(sh, "cuff", [](double k) { return 0.0022 + 0.004 * k; }, {.from = leg.m("ankle", -ch - 0.006), .to = [=, leg = &leg, left = c.ragged() ? 0.7 : 1](double th) { return leg->m("ankle", -ch + (0.03 + 0.045 * zig(th, 0, TAU, 26)) * left); }, .cols = 26, .steps = 3, .lipStart = 0, .tear = false});
        shaftBand(sh, "cuff", ch, s.top + 0.004, 0.0016, 0.0044, {.steps = 4});
        shaftBand(sh, "bead", ch + 0.004, ch + 0.016, 0.006, 0.0018, {.steps = 2});
      });
    },
    .covers = [](Ctx& c) {
      BootSpec low = HIGHMOC();
      low.top = HIGHMOC().top - 0.02;
      return bootCovers(c, low);
    },
  });
}

}  // namespace

// ---- on the head -----------------------------------------------------------------------------------

void feather(Ctx& c, const FeatherIn& o, const Vec3& p, const Vec3& up, const Vec3& side, double len, double w, const Vec3& bend, const SkinAlong& skin, double from) {
  const auto P = [&](double f) { return p.clone().addScaledVector(up, len * f).addScaledVector(bend, len * f * f); };
  const auto wide = [&](double f) { return V2{w * pow(max(0, sin(PI * lerp(0.2, 0.97, pow(f, 1.25)))), 0.55), w * 0.13}; };
  const double cut = !o.tip.empty() ? 0.76 : 1;
  sweep(c.m(o.blade), {P(from), P(0.3), P(0.5), P(cut * 0.9), P(cut)}, [&](double f) { return wide(lerp(from, cut, f)); }, skin, {.cols = 6, .caps = true, .up = side});
  if (!o.tip.empty()) sweep(c.m(o.tip), {P(cut - 0.03), P(0.86), P(0.94), P(1)}, [&](double f) { const auto [a, b] = wide(lerp(cut - 0.03, 1, f)); return V2{a * 1.05, b * 1.2}; }, skin, {.cols = 6, .caps = true, .up = side});
  if (!o.quill.empty()) sweep(c.m(o.quill), {P(0), P(0.5), P(0.9)}, [&](double f) { return w * 0.14 * (1 - 0.6 * f); }, skin, {.cols = 4, .caps = true});
}

namespace {

void bringTheRest() {
  registerPart({
    .id = "featherbonnet",
    .slot = "hat",
    .filed = filed("medieval-steam americas"),
    .label = "Feathered bonnet",
    .about = "A band of beadwork round the brow and standing up from it all the way round, leaning back like a flame in the wind, a crown of long white feathers tipped with black, red cloth wound at the foot of each and tails of white fur at the temples: every feather was given for something others saw done, and very few people ever have the whole of it.",
    .walks = {"gentry"},
    .channels = {{"main", BEADWORK("#2f6f96", "Brow band")}, {"feather", {.label = "Feathers", .color = "#f1ece0"}}, {"tip", {.label = "Feather tips", .color = "#231d1a"}}, {"wrap", {.label = "Red cloth", .color = "#b23426", .kind = "felt"}}, {"fluff", {.label = "Down", .color = "#e9ddc4", .kind = "fur"}}, {"quill", {.label = "Quills", .color = "#8a6a44"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.04, 0.03}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.035;
      const Skin& hd = c.rigid(Head);
      const auto over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.0015; };
      const int N = 25;
      const Vec3 mid(0, 0, c.d.headZ);
      hoop(c, "main", t0, t0 + 0.085, over, 0.0026, 40);
      for (const double e : {0.004, 0.078}) hoop(c, "wrap", t0 + e - 0.006, t0 + e + 0.006, [=](double th, double t) { return over(th, t) + 0.0018; }, 0.0018, 36);
      for (int i = 0; i < N; i++) {
        if (c.ragged() && c.rand(i + 3) < (c.torn() ? 0.5 : 0.18)) continue;
        const double a = ((i + 0.5) / N - 0.5) * 2, th = FRONT + a * PI * 0.94;
        const Pt q = onHead(c, t0 + 0.075, th, (over(th, t0 + 0.075) + 0.0035) / hs);
        const Vec3 out = q.p.clone().sub(mid).setY(0).normalize();
        const double k = abs(a);
        // they stand up at the brow and lie further back towards the nape, the longest before
        const Vec3 up = Vec3(0, 1, 0).addScaledVector(out, 0.12 + 0.42 * k).add(Vec3(0, 0, -0.32 * (1 - k) - 0.1)).normalize(), side = Vec3().crossVectors(up, out).normalize();
        const double len = lerp(0.205, 0.165, k) * hs * (0.96 + 0.08 * noise1(i * 3.1));
        feather(c, {.blade = "feather", .tip = "tip", .quill = "quill"}, q.p, up, side, len, 0.0165 * hs, out.clone().multiplyScalar(0.12).add(Vec3(0, 0, -0.08)), hd);
        sweep(c.m("wrap"), {q.p.clone().addScaledVector(up, -0.006 * hs), q.p.clone().addScaledVector(up, 0.02 * hs)}, [=](double f) { return (0.0052 - 0.0012 * f) * hs; }, hd, {.cols = 6, .caps = true});
        ball(c.m("fluff"), facing(q.p.clone().addScaledVector(up, 0.026 * hs).addScaledVector(out, 0.002 * hs), out, {0.0085 * hs, 0.0105 * hs, 0.005 * hs}), hd, {.rows = 4, .cols = 6});
      }
      // the tails at the temples: from the band down past the jaw
      if (!c.torn()) for (const double s : {1, -1}) for (const double da : {0.0, 0.14}) {
        if (c.ragged() && da) continue;
        const double th = FRONT + s * (1.22 + da);
        List<Vec3> pts;
        for (const double tt : spread(t0 + 0.02, 0.14, 6)) pts.push_back(onHead(c, tt, th, max(over(th, tt), 0.004) / hs + 0.0075).p);
        ball(c.m("wrap"), facing(pts[0], Vec3(s, 0, 0.3).normalize(), {0.0125 * hs, 0.0125 * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 9});
        pts.push_back(pts[5].clone().add(Vec3(0, -0.028 * hs, 0.004)));
        sweep(c.m("fluff"), pts, [=](double f) { return (0.0062 + 0.0018 * sin(f * 20)) * hs * (f > 0.95 ? 0.4 : 1); }, hd, {.cols = 6, .caps = true});
      }
    },
  });

  registerPart({
    .id = "flapcap",
    .slot = "hat",
    .filed = filed("medieval-machine americas"),
    .label = "Knitted cap with ear flaps",
    .about = "A cap knitted in fine bright wool to a soft point with a tassel on it, rows of zigzags and little beasts worked round it, a flap over each ear that ends in a plaited cord: the high pastures, where the wind comes straight off the ice.",
    .walks = {"labourer", "traveller", "townsfolk", "performer", "learned"},
    .channels = {{"main", {.label = "Wool", .color = "#b8362e", .kind = "knit"}}, {"band", {.label = "Bands", .color = "#2c5f86", .kind = "knit"}}, {"figure", {.label = "Figures", .color = "#f0dca0"}}, {"tuft", {.label = "Tassels & cords", .color = "#e0a02e", .kind = "knit"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.68, .hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c), g = gapOf(c, line - 0.05) + 0.003, lo = line + 0.015, wide = max(g + 0.002, maxHairAt(c, line - 0.16) + 0.003);
      const Vec3 mid(0, c.t.head.sOf(0.62), c.d.headZ), way = Vec3(0, 0.94, -0.34).normalize();
      const auto peak = [=](Vec3& p) { p.addScaledVector(way, 0.062 * hs * pow(max(0, p.clone().sub(mid).normalize().dot(way)), 9)); };
      dome(c, "main", lo, [=](double k) { return g + 0.001 * k; }, peak, 40, 18);
      const auto ring = [&](const Str& ch, double a, double b, double lift) { c.loft(ch, "head", {.from = a, .to = b, .cols = 40, .steps = 3, .offset = [=] { return g + lift; }, .lipStart = 0.0018, .lipEnd = 0.0018, .tear = false}); };
      ring("band", lo - 0.006, lo + 0.05, 0.0022);
      ring("band", lo + 0.115, lo + 0.165, 0.0018);
      // zigzags in the bands, and a row of small beasts between them
      struct Zigzag { double y, h; int n; double seed; };
      for (const auto& [y, h, n, seed] : List<Zigzag>{{lo + 0.022, 0.014, 26, 0}, {lo + 0.14, 0.014, 22, 1}}) {
        piping(c, "figure", "head", [&, y = y, h = h, n = n, seed = seed](double f) {
          const double i = round(f * n * 2);
          return V2{y + (mod(i, 2) ? h : -h), FRONT + seed * 0.1 + (i / (n * 2)) * TAU};
        }, g + 0.0038, 0.0017 * hs, n * 2, 4);
      }
      if (!c.ragged()) for (int i = 0; i < 14; i++) {
        const double a = FRONT + ((i + 0.5) / 14) * TAU, y = lo + 0.082;
        for (const auto& [dx, dy, w, h] : List<V4>{{0, 0, 0.0095, 0.0036}, {0.0085, 0.0065, 0.0028, 0.0062}, {-0.006, -0.0062, 0.0018, 0.004}, {0.005, -0.0062, 0.0018, 0.004}}) {
          const Pt q = onHead(c, y + dy / (0.24 * hs) * hs, a + dx * 9.5, (g + 0.0022) / hs);
          ball(c.m("figure"), facing(q.p, q.n, {w * hs, h * hs, 0.0014 * hs}), hd, {.rows = 2, .cols = 4});
        }
      }
      // the flaps: long over the ear, nothing before or behind
      const double yLine = c.t.head.sOf(lo + 0.02);
      const auto flap = [=](double a) { return yLine - (0.012 + 0.125 * pow(near(a * DEG, 92 * DEG, 0.72), 0.8)) * hs; };
      struct Layer { Str ch; double ex, k; };
      for (const auto& [ch, ex, k] : List<Layer>{{"band", 0, 1}, {"main", 0.0035, 0.86}}) curtain(c, ch, {.a0 = 50, .top = lo + 0.03, .bottom = [=, k = k](double a) { return lerp(yLine, flap(a), k); }, .gap = (wide + ex) / hs, .thick = 0.007, .gapTop = (g + ex * 0.4) / hs, .join = lo - 0.12, .hang = 0.2, .rows = 7, .cols = 64, .rigid = true});
      // a cord from each flap, and the tassels
      const auto tassel = [&](const Vec3& p, double s, double k) {
        ball(c.m("tuft"), facing(p, Y, {0.007 * hs * k, 0.007 * hs * k, 0.007 * hs * k}), hd, {.rows = 4, .cols = 7});
        for (int i = 0; i < 6; i++) {
          const double a = (double(i) / 6) * TAU;
          sweep(c.m("tuft"), {p, p.clone().add(Vec3(cos(a) * 0.008 * k, s * 0.012 * k, sin(a) * 0.008 * k).multiplyScalar(hs)), p.clone().add(Vec3(cos(a) * 0.011 * k, s * 0.034 * k, sin(a) * 0.011 * k).multiplyScalar(hs))}, [=](double f) { return (0.0032 - 0.0006 * f) * hs * k; }, hd, {.cols = 4, .caps = true});
        }
      };
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        const double tt = c.t.head.tOf(flap(92) + 0.004 * hs);
        const Vec3 a = onHead(c, tt, FRONT + s * 92 * DEG, (wide + 0.002) / hs).p, e = a.clone().add(Vec3(s * 0.004, -0.062, 0.006).multiplyScalar(hs));
        sweep(c.m("tuft"), {a, a.clone().lerp(e, 0.5), e}, [=](double f) { return (0.005 + 0.0009 * sin(f * 40)) * hs; }, hd, {.cols = 5});
        if (!c.ragged()) tassel(e, -1, 0.8);
      }
      Vec3 tip = c.t.head.pos(1, FRONT).addScaledVector(Y, g);
      peak(tip);
      if (!c.torn()) tassel(tip.addScaledVector(way, -0.002), 0.5, 1.6);
    },
  });

  registerPart({
    .id = "roachcrest",
    .slot = "hat",
    .filed = filed("prehistoric | medieval-steam americas"),
    .label = "Crest of red hair",
    .about = "A stiff crest of deer hair dyed red, with a ruff of longer dark hair down its middle, standing from the brow to the nape, and one long feather upright in it that turns as the head does: a dancer, a scout, a young man who would like to be looked at.",
    .walks = {"guard", "rogue", "performer"},
    .channels = {{"main", {.label = "Dyed hair", .color = "#b8382a", .kind = "hair"}}, {"dark", {.label = "Dark hair", .color = "#241c18", .kind = "hair"}}, {"base", {.label = "Base", .color = "#7a5a3a", .kind = "leather"}}, {"feather", {.label = "Feather", .color = "#efe8d8"}}, {"tip", {.label = "Feather tip", .color = "#2a211c"}}, {"bone", {.label = "Bone socket", .color = "#e2d8bf", .kind = "plastic"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.04, 0.0}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const int M = 26;
      const Vec3 mid(0, c.t.head.sOf(0.45), c.d.headZ);
      List<Pt> base;
      for (const Vec3& p : overTop(c, 0.83, 0.5, 0, M)) {
        const Vec3 n = p.clone().sub(mid).setX(0).normalize();
        const double th = p.z >= c.d.headZ ? FRONT : BACK, tt = c.t.head.tOf(p.y);
        base.push_back({p.clone().addScaledVector(n, hairOffsetAt(c, min(0.995, tt), th) + 0.002), n});
      }
      Doubles run;
      List<Vec3> spine;
      for (size_t i = 0; i < base.size(); i++) run.push_back(i ? run[i - 1] + base[i].p.distanceTo(base[i - 1].p) : 0), spine.push_back(base[i].p);
      const auto at = [&](double u) -> Pt {
        const double x = u * run[M] * 0.9999;
        int i = 0;
        while (run[i + 1] < x) i++;
        const double f = (x - run[i]) / (run[i + 1] - run[i]);
        return {base[i].p.clone().lerp(base[i + 1].p, f), base[i].n.clone().lerp(base[i + 1].n, f).normalize()};
      };
      sweep(c.m("base"), spine, [=](double f) { return V2{(0.013 - 0.004 * f) * hs, 0.003 * hs}; }, hd, {.cols = 7, .caps = true, .up = X});
      // two rows of red either side of a taller dark one, every hair by itself at the tip
      const auto row = [&](const Str& ch, double x, double lean, double h, int n, int seed) {
        for (int i = 0; i < n; i++) {
          if (c.ragged() && c.rand(i + seed) < (c.torn() ? 0.45 : 0.15)) continue;
          const double u = (i + 0.5) / n;
          const Pt b = at(u);
          const double tall = h * hs * (0.72 + 0.28 * sin(PI * min(1, 0.25 + u * 0.8))) * (0.9 + 0.2 * noise1(i * 2.3 + seed));
          const Vec3 dir = b.n.clone().add(Vec3(lean, 0, 0)).add(Vec3(0, 0, -0.22)).normalize(), p = b.p.clone().add(Vec3(x * hs, 0, 0));
          sweep(c.m(ch), {p, p.clone().addScaledVector(dir, tall * 0.55), p.clone().addScaledVector(dir, tall)}, [=](double f) { return V2{0.0065 * hs * (1 - 0.85 * f * f), 0.0024 * hs * (1 - 0.7 * f)}; }, hd, {.cols = 5, .caps = true, .up = Vec3(0, 0.4, 1).normalize()});
        }
      };
      for (const double s : {1, -1}) {
        row("main", s * 0.0085, s * 0.42, 0.054, 40, s > 0 ? 10 : 60);
        row("main", s * 0.004, s * 0.2, 0.064, 40, s > 0 ? 110 : 160);
      }
      row("dark", 0, 0, 0.076, 40, 210);
      if (c.torn()) return;
      const Pt f0 = at(0.36);
      const Vec3 up = f0.n.clone().add(Vec3(0.05, 0.25, -0.05)).normalize(), root = f0.p.clone().addScaledVector(f0.n, 0.012 * hs);
      sweep(c.m("bone"), {f0.p, root.clone().addScaledVector(up, 0.018 * hs)}, 0.0046 * hs, hd, {.cols = 7, .caps = true});
      feather(c, {.blade = "feather", .tip = "tip", .quill = "bone"}, root, up, X, 0.17 * hs, 0.0155 * hs, Vec3(0, 0, -0.12), hd);
    },
  });

  // ---- on the breast, round the shoulders, on the back and at the belt ------------------------------------------

  registerPart({
    .id = "bonebreastplate",
    .slot = "harness",
    .filed = filed("medieval-steam americas"),
    .label = "Breastplate of bone",
    .about = "Long polished tubes of bone strung crosswise in two columns between straps of hide from the collar bone to the belt, brass beads down the middle, thongs with a bead on each hanging from the last row: it turns a blow a little and looks very well.",
    .walks = {"guard", "gentry", "performer", "rogue"},
    .channels = {{"main", {.label = "Bone", .color = "#ece3cd", .kind = "plastic"}}, {"strap", {.label = "Straps & thongs", .color = "#6a4630", .kind = "leather"}}, {"bead", {.label = "Brass beads", .color = "#c79a3e", .kind = "metal"}}, {"glass", {.label = "Glass beads", .color = "#2f6f96", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, g = topLayer(c) + 0.003;
      const Ease ease = topEase(c);
      const Fit fit = [=](double th, double tt) { return g + ease(th, tt); };
      const double hi = t.m("chest", 0.075), lo = t.m("waist", 0.0), W = 0.6, r = 0.0058;
      const int R = 15;
      const auto w = [=](double i) { return W * (1 - 0.16 * (i / R)); };
      for (int i = 0; i < R; i++) {
        const double tt = lerp(hi, lo, double(i) / (R - 1));
        const auto gone = [&](int k) { return c.ragged() && c.rand(i * 3 + k) < (c.torn() ? 0.42 : 0.14); };
        for (const int k : {0, 1}) {
          const double s = k ? -1 : 1;
          if (!gone(k)) piping(c, "main", t, [&](double f) { return V2{tt - (gone(5) ? 0.006 * f : 0) / L, FRONT + s * lerp(0.075, w(i), f)}; }, [&](double th, double a) { return fit(th, a) + r + 0.001; }, [=](double f) { return r * (0.72 + 0.28 * pow(sin(PI * lerp(0.06, 0.94, f)), 0.4)); }, 8, 6);
        }
        for (const int k : {0, 1}) if (!gone(k + 2)) rivets(c, "bead", t, tt, {FRONT + (k ? 0.03 : -0.03)}, [&](double th, double a) { return fit(th, a) + r + 0.001; }, 0.0056);
      }
      for (const double x : {0.0, W * 0.52, -W * 0.52}) ridge(c, "strap", t, lo - 0.008 / L, hi + 0.008 / L, FRONT + x, x ? 0.026 : 0.014, [=](double, double th, double tt) { return fit(th, tt) + (x ? r * 1.85 : r * 1.2); }, 0.0018, 14);
      for (const double s : {1, -1}) piping(c, "strap", t, [&](double f) { const double i = f * (R - 1); return V2{lerp(hi + 0.006 / L, lo - 0.006 / L, f), FRONT + s * (w(i) + 0.012)}; }, [&](double th, double tt) { return fit(th, tt) + 0.004; }, 0.0046, 16, 5);
      // hung round the neck, tied behind the back
      const double nb = t.m("neckBase", -0.004);
      for (const double s : {1, -1}) piping(c, "strap", t, [&](double f) { return V2{lerp(hi + 0.004 / L, nb, pow(f, 0.8)), FRONT + s * lerp(W * 0.52, 1.25, pow(f, 1.6))}; }, [&](double th, double tt) { return fit(th, tt) + 0.0036; }, 0.0036, 12, 5);
      piping(c, "strap", t, [&](double f) { return V2{nb, FRONT + 1.25 + (TAU - 2.5) * f}; }, [&](double th, double tt) { return fit(th, tt) + 0.0036; }, 0.0036, 20, 5);
      if (!c.torn()) piping(c, "strap", t, [&](double f) { return V2{lo + 0.03 / L, FRONT + W * 0.9 + (TAU - W * 1.8) * f}; }, [&](double th, double tt) { return fit(th, tt) + 0.003; }, 0.0032, 30, 5);
      for (int i = 0; i < 7; i++) {
        if (c.ragged() && i % 2) continue;
        const double x = lerp(-w(R) * 0.85, w(R) * 0.85, double(i) / 6), drop = 0.075 + 0.02 * (1 - double(abs(i - 3)) / 3);
        const Fit off = [=](double th, double tt) { return fit(th, max(tt, lo)) + 0.01 + 0.006 * smoothstep(lo, lo - drop / L, tt); };
        piping(c, "strap", t, [&](double f) { return V2{lo - (0.004 + drop * f) / L, FRONT + x}; }, off, 0.0023, 6, 4);
        for (const double f : {0.35, 0.92}) rivets(c, f > 0.5 ? "bead" : "glass", t, lo - (0.004 + drop * f) / L, {FRONT + x}, off, f > 0.5 ? 0.0062 : 0.0052);
      }
    },
  });

  registerPart({
    .id = "wovenblanket",
    .slot = "cape",
    .filed = filed("medieval-machine americas"),
    .label = "Woven blanket",
    .about = "A thick blanket off an upright loom worn round the shoulders, broad bands of colour across it and a row of stepped diamonds down the middle of the back, pinned over the breast with a skewer of bone: against the cold, against the sun, and to say who has come.",
    .walks = {"traveller", "gentry", "townsfolk", "learned", "labourer", "guard"},
    .channels = {{"main", {.label = "Wool", .color = "#e6dcc4", .kind = "felt"}}, {"band", {.label = "Bands", .color = "#a5322a", .kind = "felt"}}, {"dark", {.label = "Dark bands", .color = "#2a2a33", .kind = "felt"}}, {"figure", {.label = "Diamonds", .color = "#d99a35", .kind = "felt"}}, {"lining", {.label = "Inside", .color = "#b9ac90", .kind = "felt"}}, {"pin", {.label = "Pin", .color = "#e8dfc8", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      CloakSpec cut{.hemY = d.ankleY + d.legL * (c.torn() ? 0.56 : 0.42), .hemW = 0.27, .folds = 2, .foldDepth = 0.02, .lean = 0.03, .cols = 30};
      if (c.ragged()) cut.hemFn = [](double a) { return 1 - 0.04 * noise1(a * 9 + 1); };
      const Cloak k = cloak(c, "main", "lining", cut);
      const Fn<Skin(double y)> skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      const Vec3 away(0, 0, -1);
      const Tube& t = c.t.torso;
      const auto across = [&](const Str& ch, double a, double b, double v0, double v1, double lift, double cols = 30) { sheet(c.m(ch), 3, c.n(cols), [&](double u, double v, Vec3& out) { out = k.point(lerp(a, b, u), lerp(v0, v1, v), -lift); }, by, away); };
      struct Woven { double v0, v1; Str ch; };
      for (const auto& [v0, v1, ch] : List<Woven>{{0.05, 0.11, "dark"}, {0.14, 0.24, "band"}, {0.27, 0.29, "dark"}, {0.67, 0.69, "dark"}, {0.72, 0.82, "band"}, {0.86, 0.92, "dark"}, {0.96, 0.985, "band"}}) across(ch, -0.985, 0.985, v0, v1, 0.0016);
      // the diamonds, in steps: a whole one in the middle, a half at either edge
      const auto bar = [&](double mid, double half, double y, double h, const Str& ch, double lift) {
        const double a = max(-0.985, mid - half), b = min(0.985, mid + half);
        if (b > a) across(ch, a, b, y, y + h, lift, max(2, round((b - a) * 14)));
      };
      struct Diamond { Str ch; int S; double lift; };
      for (const double mid : {-0.98, 0.0, 0.98}) for (const auto& [ch, S, lift] : List<Diamond>{{"band", 5, 0.0018}, {"figure", 3, 0.0026}, {"dark", 1, 0.0034}}) for (int i = -S + 1; i < S; i++) bar(mid, (S - abs(i)) * 0.105, 0.48 + (i - 0.5) * 0.034, 0.0342, ch, lift);
      // its upper edge folded over round the neck
      c.loft("band", t, {.from = t.m("neckBase", -0.03), .to = t.m("neckBase", 0.012), .cols = 36, .steps = 5, .warp = [yoke = k.yoke](Vec3& p, double f, double th, double tt) { p = yoke(tt, th, 0.003 + 0.006 * sin(PI * f)); }, .tear = false});
      for (const double s : {1, -1}) c.loft("dark", t, {.from = k.edge, .to = [edge = k.edge, L = t.length](double x) { return edge(x) + 0.022 / L; }, .cols = 14, .steps = 2, .theta = s > 0 ? V2{FRONT + 0.05, FRONT + 1.35} : V2{FRONT - 1.35, FRONT - 0.05}, .warp = [yoke = k.yoke](Vec3& p, double, double th, double tt) { p = yoke(tt, th, 0.0018); }, .tear = false});
      const Vec3 at = k.yoke(k.edge(FRONT) + 0.03 / t.length, FRONT, 0.006);
      const Skin& chest = c.rigid(Chest);
      if (!c.torn()) {
        sweep(c.m("pin"), {at.clone().add(Vec3(-0.05, 0.014, -0.004)), at, at.clone().add(Vec3(0.05, -0.012, -0.004))}, [](double f) { return 0.0036 * (1 - 0.6 * f); }, chest, {.cols = 6, .caps = true});
        ball(c.m("pin"), facing(at.clone().add(Vec3(-0.052, 0.0146, -0.004)), X, {0.0062, 0.0062, 0.0062}), chest, {.rows = 4, .cols = 7});
      }
    },
  });

  registerPart({
    .id = "packbasket",
    .slot = "back",
    .filed = filed("medieval-machine americas"),
    .label = "Pack basket",
    .about = "A tall basket of split ash woven square at the foot and round at the mouth, carried on the back by two straps of hide crossed on the breast, with what is being carried showing over the rim: cobs of maize, a gourd, a rolled blanket. To the field, from the field, to the market.",
    .walks = {"labourer", "traveller", "townsfolk"},
    .channels = {{"main", {.label = "Basket", .color = "#c49a5e", .kind = "straw"}}, {"weave", {.label = "Coloured splints", .color = "#8a3b2a", .kind = "straw"}}, {"strap", {.label = "Straps", .color = "#6a4630", .kind = "leather"}}, {"load", {.label = "Maize", .color = "#e0ae3a", .kind = "plastic"}}, {"husk", {.label = "Husks", .color = "#cfc48c"}}, {"blanket", {.label = "Blanket", .color = "#2f5f80", .kind = "felt"}}, {"gourd", {.label = "Gourd", .color = "#b9773a", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = min(1.08, backScale(c)), R = 0.122 * s, H = 0.32 * s, z = -(back::stand(c) + R * 0.94);
      const Mat4 M = xf({0, c.d.chestY - 0.2 * s, z}, {4 * DEG, 0, 0});
      // square below, round above, flat towards the back it lies on
      const auto form = [=](Vec3& p) {
        const double k = 1 - smoothstep(0, H * 0.75, p.y), a = atan2(p.z, p.x), sq = 1 / pow(pow(abs(cos(a)), 6) + pow(abs(sin(a)), 6), 1.0 / 6), f = lerp(1, sq, k * 0.85);
        p.x *= f;
        p.z *= f * (p.z > 0 ? 0.86 : 0.94);
      };
      const List<V2> wall{{R * 0.3, 0}, {R * 0.84, 0.002}, {R * 0.9, 0.02 * s}, {R * 0.95, H * 0.35}, {R * 0.98, H * 0.7}, {R, H}, {R * 0.93, H}, {R * 0.86, H * 0.86}, {R * 0.4, H * 0.84}, {0, H * 0.84}};
      lathe(c.m("main"), wall, M, chest, {.cols = 32, .warp = form});
      for (const auto& [y, h] : List<V2>{{0.3, 0.05}, {0.52, 0.03}, {0.74, 0.05}}) lathe(c.m("weave"), {{R * (0.945 + 0.045 * y), H * y - 0.001}, {R * (0.965 + 0.045 * y), H * y + 0.002}, {R * (0.965 + 0.045 * (y + h)), H * (y + h) - 0.002}, {R * (0.945 + 0.045 * (y + h)), H * (y + h) + 0.001}}, M, chest, {.cols = 32, .warp = form});
      const auto P = [&](double a, double y, double k) { Vec3 p(cos(a) * R * k, y, sin(a) * R * k); form(p); return p.applyMatrix4(M); };
      // uprights, and the rim lashed on
      for (int i = 0; i < 16; i++) {
        if (c.torn() && i % 5 == 2) continue;
        const double a = (double(i) / 16) * TAU;
        List<Vec3> pts;
        for (const double y : spread(0.02 * s, H, 6)) pts.push_back(P(a, y, 0.93 + 0.085 * (y / H)));
        sweep(c.m("main"), pts, Girth(0.0062 * s, 0.0018 * s), chest, {.cols = 4, .up = Vec3(-sin(a), 0, cos(a))});
      }
      List<Vec3> lip;
      for (const double a : spread(0, TAU * (27.0 / 28), 28)) lip.push_back(P(a, H - 0.004, 1.02));
      sweep(c.m("main"), lip, 0.0072 * s, chest, {.closed = true, .cols = 6});
      for (int i = 0; i < 14; i++) {
        const double a = ((i + 0.5) / 14) * TAU;
        sweep(c.m("strap"), {P(a, H - 0.02, 1.02), P(a + 0.03, H - 0.002, 1.09), P(a + 0.06, H + 0.006, 1.0)}, 0.0026 * s, chest, {.cols = 4});
      }
      // what is in it
      const auto cob = [&](double x, double zz, double y, double lean, double turn) {
        const Mat4 B = M.clone().multiply(xf({x * R, H * 0.86 + y * s, zz * R}, {lean, turn, 0.2 * x}, s));
        ball(c.m("load"), B.clone().multiply(xf({0, 0.05, 0}, {0, 0, 0}, {0.019, 0.062, 0.019})), chest, {.rows = 9, .cols = 9, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.05 * sin(p.y * 40)); }});
        for (const double q : {0, 1, 2}) {
          const double a = (q / 3) * TAU + turn;
          const Vec3 e = Vec3(cos(a) * 0.03, 0.06, sin(a) * 0.03).applyMatrix4(B);
          sweep(c.m("husk"), {Vec3(0, -0.02, 0).applyMatrix4(B), Vec3(cos(a) * 0.022, 0.02, sin(a) * 0.022).applyMatrix4(B), e}, [=](double f) { return V2{0.013 * s * (1 - 0.8 * f), 0.0018 * s}; }, chest, {.cols = 5, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
        }
      };
      cob(-0.42, 0.18, 0, -0.1, 0.4);
      cob(-0.1, -0.36, -0.006, -0.25, 1.6);
      if (!c.ragged()) cob(-0.62, -0.26, -0.012, -0.2, 2.6);
      ball(c.m("gourd"), M.clone().multiply(xf({0.42 * R, H * 0.94, -0.2 * R}, {0, 0, -0.3}, {0.045 * s, 0.05 * s, 0.045 * s})), chest, {.rows = 8, .cols = 12, .warp = [](Vec3& p) {
        if (p.y > 0.3) {
          const double k = 1 - 0.62 * smoothstep(0.3, 0.95, p.y);
          p.x *= k, p.z *= k, p.y *= 1.25;
        }
      }});
      if (!c.torn()) {
        const Vec3 a = P(2.4, H + 0.018 * s, 0.62), b = P(0.7, H + 0.018 * s, 0.62);
        sweep(c.m("blanket"), {a, a.clone().lerp(b, 0.5), b}, 0.026 * s, chest, {.cols = 10, .caps = true});
        for (const double f : {0.22, 0.5, 0.78}) {
          const Vec3 q = a.clone().lerp(b, f), d2 = b.clone().sub(a).normalize();
          sweep(c.m("husk"), {q.clone().addScaledVector(d2, -0.005), q.clone().addScaledVector(d2, 0.005)}, 0.0272 * s, chest, {.cols = 10});
        }
      }
      for (const double side : {1, -1}) {
        if (c.torn() && side > 0) continue;
        slingStrap(c, "strap", sling(c, {.hi = c.d.shoulderY + 0.045, .lo = c.d.chestY - 0.16, .top = side > 0 ? 28 * DEG : 152 * DEG}), 0.015);
      }
    },
  });

  registerPart({
    .id = "beadbag",
    .slot = "hip",
    .filed = filed("medieval-steam americas"),
    .label = "Beaded bag",
    .about = "A flat bag of soft hide at the belt, a flower in glass beads on its flap, a fringe under it and a little rattle of tin cones on the fringe: tobacco, flint and tinder, herbs, whatever has to be kept dry.",
    .walks = {"learned", "traveller", "gentry", "townsfolk", "labourer", "rogue", "performer"},
    .channels = {{"strap", {.label = "Belt", .color = "#5a3826", .kind = "leather"}}, {"main", HIDE("#d2b283", "Bag")}, {"fringe", FRINGE()}, {"trim", BEADWORK("#2f7a96", "Beaded edge")}, {"petal", {.label = "Petals", .color = "#c8402f", .kind = "plastic"}}, {"leaf", {.label = "Leaves", .color = "#3f7a4a", .kind = "plastic"}}, {"cone", {.label = "Tin cones", .color = SILVER, .kind = "metal"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.014);
      const double th = 40 * DEG, W = 0.058, H = 0.105;
      const Skin& hips = c.rigid(LeftHipGear);
      const Pt a = hung(c, at, th, -0.018, 0.012);
      const Vec3 out = a.n, side = Vec3().crossVectors(Y, out).normalize();
      hanger(c, "strap", at, th, 0.012);
      const auto P = [&](double x, double y, double o) { return overSkirts(c, a.p.clone().addScaledVector(Y, -y), 0.013).addScaledVector(side, x).addScaledVector(out, o); };
      const auto fat = [](double u, double v) { return 0.0125 * pow(max(0, 1 - pow(abs(u * 2 - 1), 3)) * max(0, 1 - pow(abs(v * 2 - 1), 4)), 0.6); };
      // the bag: two sides of a cushion, narrower at the mouth, round below
      const auto edge = [=](double v) { return W * (0.86 + 0.14 * smoothstep(0, 0.5, v)) * sqrt(max(0.02, 1 - pow(max(0, v - 0.72) / 0.3, 2))); };
      for (const double o : {1, -1}) sheet(c.m("main"), 9, 12, [&](double u, double v, Vec3& q) { q = P((u * 2 - 1) * edge(v), v * H, 0.006 + o * fat(u, v) * (o > 0 ? 1 : 0.5)); }, [&] { return hips; }, out.clone().multiplyScalar(o));
      const auto flap = [=](double v) { return W * 0.93 * sqrt(max(0.01, 1 - pow(v, 2.6))); };
      if (!c.torn()) {
        sheet(c.m("main"), 6, 12, [&](double u, double v, Vec3& q) { q = P((u * 2 - 1) * flap(v), -0.006 + v * H * 0.6, 0.0092 + fat(u, 0.1 + v * 0.5) + 0.001); }, [&] { return hips; }, out);
        List<Vec3> rim;
        for (const double f : spread(0, 1, 17)) {
          const double g = f * 2 - 1, v = pow(max(0, 1 - pow(abs(g), 2.2)), 1 / 2.2);
          rim.push_back(P(sign(g) * flap(v) * (abs(g) < 0.02 ? 0 : 1), -0.006 + v * H * 0.6, 0.0104 + fat(min(1, max(0, 0.5 + g * 0.5)), 0.1 + v * 0.5)));
        }
        sweep(c.m("trim"), rim, 0.0027, hips, {.cols = 5});
        // the flower: five petals round a heart, a leaf on either side
        const double o0 = 0.0245, fy = H * 0.24;
        for (int i = 0; i < 5; i++) {
          const double q = (double(i) / 5) * TAU + 0.3;
          ball(c.m("petal"), facing(P(cos(q) * 0.0105, fy + sin(q) * 0.0105, o0), out, {0.0066, 0.0066, 0.0022}), hips, {.rows = 3, .cols = 7});
        }
        ball(c.m("cone"), facing(P(0, fy, o0 + 0.0012), out, {0.0048, 0.0048, 0.0026}), hips, {.rows = 3, .cols = 7});
        for (const double s : {1, -1}) sweep(c.m("leaf"), {P(s * 0.017, fy + 0.006, o0 - 0.0006), P(s * 0.026, fy - 0.001, o0 - 0.002), P(s * 0.036, fy - 0.004, o0 - 0.006)}, [](double f) { return V2{0.0052 * sin(PI * lerp(0.15, 0.95, f)), 0.0017}; }, hips, {.cols = 5, .caps = true, .up = Y});
      }
      for (int i = 0; i < 9; i++) {
        if (c.ragged() && i % 3 == 1) continue;
        const double x = lerp(-W * 0.8, W * 0.8, double(i) / 8), y0 = H * (1 - 0.18 * pow(abs(x) / W, 2.4)) - 0.004, len = 0.055 + 0.012 * (i % 2);
        sweep(c.m("fringe"), {P(x, y0, 0.006), P(x * 1.04, y0 + len * 0.5, 0.0065), P(x * 1.08, y0 + len, 0.0065)}, 0.0024, hips, {.cols = 4, .caps = true});
        if (i % 2 == 0) sweep(c.m("cone"), {P(x * 1.06, y0 + len * 0.72, 0.0065), P(x * 1.08, y0 + len + 0.004, 0.0065)}, [](double f) { return 0.003 + 0.0026 * f; }, hips, {.cols = 7, .caps = true});
      }
      for (const double s : {1, -1}) sweep(c.m("strap"), {P(s * W * 0.6, 0.004, 0.006), P(s * W * 0.4, -0.012, 0.006), P(s * 0.006, -0.02, 0.003)}, 0.0028, hips, {.cols = 5});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& AMERICAS_PRESETS() {
  static const Named<FlexoidConfig> all{
    // is asked last, says least, and is the one they remember afterwards
    {"Councillor", {
      .age = "elder",
      .build = "average",
      .features = "hawk",
      .body = {{"height", 1.78}},
      .colors = {{"skin", "#a5683f"}, {"hair", "#c9c5bd"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "heavy"},
      .parts = {{"hair", "plaits"}, {"hat", "featherbonnet"}, {"top", "warshirt"}, {"bottom", "flapleggings"}, {"boots", "moccasins"}, {"harness", "bonebreastplate"}, {"hip", "beadbag"}},
    }},
    // sleeps in his moccasins, one hour in three
    {"Lookout", {
      .build = "athletic",
      .features = "lean",
      .body = {{"height", 1.81}, {"shoulders", 1.05}},
      .colors = {{"skin", "#9c5f3a"}, {"hair", "#15100d"}, {"eyes", "#2a1c14"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow"},
      .parts = {
        {"hair", "mohawk"},
        {"hat", "roachcrest"},
        {"top", dyed("warshirt", {{"main", "#c9a878"}, {"trim", "#b8432f"}, {"bib", "#26344f"}})},
        {"bottom", dyed("flapleggings", {{"main", "#6a4a34"}, {"flap", "#26344f"}})},
        {"boots", "highmoccasins"},
        {"back", "bow"},
        {"marks", dyed("warpaint", {{"main", "#a83428"}})},
      },
      .condition = "worn",
    }},
    // learned the steps from her grandmother, who says she is getting there
    {"Rounddancer", {
      .build = "average",
      .frame = "feminine",
      .features = "round",
      .body = {{"height", 1.65}},
      .colors = {{"skin", "#ab6e46"}, {"hair", "#15100d"}, {"eyes", "#2e2018"}, {"mouth", "#8f4238"}},
      .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
      .parts = {
        {"hair", "plaits"},
        {"top", dyed("hidedress", {{"yoke", "#efe2c4"}, {"main", "#dcc197"}})},
        {"bottom", "briefs"},
        {"boots", "highmoccasins"},
        {"neck", dyed("toothnecklace", {{"bead", "#2f7a96"}})},
        {"ears", "drop"},
        {"hip", "beadbag"},
      },
    }},
    // ten bends of the road and two bridges, then the knotted cords go into the next pair of hands
    {"Relayrunner", {
      .build = "slight",
      .features = "fine",
      .body = {{"height", 1.7}, {"legs", 1.04}},
      .colors = {{"skin", "#a3663f"}, {"hair", "#15100d"}, {"eyes", "#2a1c14"}},
      .face = {.mouth = "smile", .brows = "soft"},
      .parts = {
        {"hair", "short"},
        {"hat", dyed("flapcap", {{"main", "#2f6a5a"}, {"band", "#a5322a"}})},
        {"top", "steptunic"},
        {"bottom", "briefs"},
        {"boots", "sandals"},
        {"hip", "horn"},
        {"legs", dyed("wraps", {{"main", "#e6dcc4"}})},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_americas() { parts::bringClothes(), parts::bringTheRest(); } }
