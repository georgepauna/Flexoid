#include "nations.h"

#include "../config.h"
#include "../core/prims.h"
#include "boots.h"
#include "capes.h"
#include "casual.h"
#include "gear.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "prehistoric.h"
#include "scifi.h"
#include "tops.h"

/**
 * The old nations, each by what a stranger would know it by: here the islands of the east, with their laced armour,
 * crested helmets, straw hats and dark wraps. Kimono, sash and sandals are in the wardrobe already.
 */
namespace fx::parts {

using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 Y(0, 1, 0), Z(0, 0, 1);
const ChannelDef LACQUER{.label = "Lacquered plates", .color = "#2a2426", .kind = "metal"};
const ChannelDef LACE{.label = "Lacing", .color = "#a3262a", .kind = "cloth"};

double saw(double x) { return x - floor(x); }

/**
 * A sash in the faceted look, where a plain band is a red bar: wound three times, each turn dark where it goes in under the one above it,
 * creased from the knot on round the waist; and from the knot, a little to the left, two ends that hang on the skirt `shape`, dark
 * under it, in folds that widen downwards, cut off aslant (one of them lost from what is torn).
 */
void woundSash(Ctx& c, const SkirtOpts& shape, double s0, double s1, double O) {
  const Tube& t = c.t.torso;
  const double L = t.length, knot = FRONT - 0.36;
  Sink& sink = c.m("sash");
  for (int i = 0; i < 3; i++) {
    const auto mid = [=](double th, double up) { return lerp(s1, s0, (i + 0.5 + up) / 3) + (0.005 * sin(th + i * 2.1)) / L; };
    const int first = sink.count();
    const Opt<LoftGrid> g = c.loft("sash", t, {.from = [=](double th) { return mid(th, 0.5); }, .to = [=](double th) { return mid(th, i ? -0.85 : -0.5); }, .cols = 44, .steps = 3, .theta = V2{knot, knot + TAU}, .offset = [=](double k) { return O + 0.0025 + 0.002 * (2 - i) + 0.0065 * sqrt(max(0, sin(PI * (0.12 + 0.7 * (1 - k))))); }, .tear = false});
    if (!g) continue;
    sink.hang(first, 2, false, [&](int v) { const int r = (v - g->base) / g->vc, j = (v - g->base) % g->vc; return V3{(2.0 * r) / (g->rows - 1), 0.04 + (0.96 * j) / (g->vc - 1), 0.8}; });
    if (i) for (int v = first; v < sink.count(); v++) if ((v - g->base) / g->vc >= g->rows - 2) sink.tone(v, 0.1);
  }
  const auto end = [&](const Sewn& at, double from, double to, double half, double fall, double off, int n) {
    // (its rows are level, as the skirt's are: that is in one piece over the thigh and in another over the knee)
    constexpr int R = 18, C = 4;
    const int first = sink.count();
    Skin skin;
    sheet(sink, R, C, [&](double u, double v, Vec3& out) {
      const auto q = at(lerp(from, to, v) + (2 * u - 1) * half * (0.62 + 0.38 * smoothstep(0, 0.5, v)), v * fall + 0.07 * (u - 0.5) * smoothstep(0.86, 1, v), off + 0.005 * sin(PI * u));
      out = q.p, skin = q.s;
    }, [&](const Vec3&, double, double) { return skin; }, [](const Vec3& p) { return Vec3(p.x, 0, p.z); });
    sink.loose.push_back(first), sink.loose.push_back(sink.count());
    sink.hang(first, n, false, [&](int v) { return V3{double(n * ((v - first) % (C + 1))) / C, 0.02 + (0.9 * ((v - first) / (C + 1))) / R, 1}; });
    for (int v = first; v < sink.count(); v++) sink.tone(v, lerp(0.1, 1, smoothstep(0, 0.16, double((v - first) / (C + 1)) / R)));
  };
  const auto ends = [&](const Sewn& at) {
    if (!c.torn()) end(at, knot - 0.04, knot - 0.26, 0.13, 0.36, 0.007, 1);
    end(at, knot + 0.03, FRONT - 0.24, 0.18, 0.7, 0.02, 2);
  };
  skirt(c, "sash", shape.with({.sewn = ends, .unseen = true}));
  const double by = lerp(s0, s1, 0.42);
  Vec3 p, n;
  t.surf(by, knot, p, n);
  ball(sink, facing(Vec3(p).addScaledVector(n, O + 0.016), n, {0.03, 0.036, 0.018}, 0.25), skinAt(t, by), {.rows = 6, .cols = 9, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.12 * sin(q.y * 5 + q.x * 3)); }});
}

/** `fit` and so much more, as the gap of a piece and as that of what is drawn on one. */
Off raised(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
Over proud(const Fit& fit, double more) { return [=](double th, double tt) { return fit(th, tt) + more; }; }

/** The angles that far from `mid`. */
List<double> about(double mid, std::initializer_list<double> by) {
  List<double> l;
  for (const double d : by) l.push_back(mid + d);
  return l;
}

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

/** A hem frayed in points `deep` long, so many to the round; only where the cloth is ragged. */
HemFn frayed(Ctx& c, double deep, double many) {
  if (!c.ragged()) return {};
  return [=](double th) { return -deep * abs(sin(th * many)); };
}

void bringWarriors() {
  registerPart({
    .id = "dou",
    .slot = "top",
    .filed = filed("medieval-sail eastasia"),
    .label = "Laced cuirass",
    .about = "A cuirass of lacquered plates laced together in rows with bright silk cord, a skirt of hanging plate panels, a big square guard on each shoulder and close sleeves under them: a warrior of the eastern islands in full harness.",
    .walks = {"guard", "gentry"},
    .tags = {"armor", "skirted", "longsleeve"},
    .channels = {{"main", LACQUER}, {"lace", LACE}, {"under", {.label = "Sleeves", .color = "#2f3a52"}}, {"trim", {.label = "Gilt fittings", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.007;
      const Line neck = neckline(c, 0.02);
      const double waist = t.m("waist", -0.035), top = t.m("chest", 0.09);
      underBriefs(c, "under");
      // five rows of plates, each lapping over the one below
      const int ROWS = 5;
      const auto lap = [=](double tt) { return 0.0034 * (1 - saw(((tt - waist) / (top - waist)) * ROWS)); };
      bodice(c, "main", waist, neck, [=](double, double, double tt) { return O + (tt < top ? lap(tt) : 0); });
      for (int i = 1; i < ROWS; i++) {
        const double tt = lerp(waist, top, double(i) / ROWS);
        strokes(c, "ink", t, O + 0.0038, {{tt, tt, 0, TAU}}, {.width = 0.0015, .taper = false, .n = 44});
      }
      // the lacing: cords down the rows, close together at the front and wide at the sides
      List<Stroke> cords;
      for (const double d : {-1.9, -1.2, -0.62, -0.2, 0.2, 0.62, 1.2, 1.9})
        for (const double mid : {FRONT, BACK}) cords.push_back({waist + 0.012 / L, top - 0.004 / L, mid + d * 0.5, mid + d * 0.5});
      strokes(c, "lace", t, [=](double, double tt) { return O + lap(tt) + 0.0012; }, cords, {.width = 0.0042, .taper = false, .n = 12});
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.003 / L, f * TAU}; }, O + 0.0008, 0.0036, 40, 4);
      rivets(c, "trim", t, t.m("chest", 0.05), {FRONT - 0.5, FRONT + 0.5}, O + 0.003, 0.0072);
      // the skirt: seven panels of four plates, laced
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.2, .offset = O, .flare = 0.14, .pleats = 0, .cols = 56, .bloom = 0.004});
      skirt(c, "main", shape);
      for (const double r : {0.24, 0.5, 0.76}) skirt(c, "lace", shape.with({.range = V2{r, r + 0.055}, .extra = 0.0016, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.955, 1}, .extra = 0.0016}));
      skirtLines(c, "ink", shape, each(7, [](int i) { return FRONT + 0.45 + (i * TAU) / 7; }), {0.04, 1});
      band(c, "lace", t, t.m("waist", -0.055), t.m("waist", -0.015), O + 0.004, 0.004);
      rivets(c, "lace", t, t.m("waist", -0.035), {FRONT - 0.2}, O + 0.009, 0.013);
      fittedSleeves(c, "under", arm.m("wrist", 0.02), fitted(c, O - 0.004, {.tight = 0.004, .slack = 0.008}), {.lip = 0.006, .ink = "ink", .neck = neck});
      // the shoulder guards: flat boards of six laced rows that hang from the shoulder to the elbow
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", -0.012), a1 = arm.m("elbow", -0.05);
        const V2 out{5 * DEG, 175 * DEG};
        c.loft("main", tube, {.from = a0, .to = a1, .rows = 18, .cols = 12, .theta = out, .offset = [=](double k) { return O + 0.007 + 0.003 * (1 - saw(k * 6)); }, .lipStart = 0.004, .lipEnd = 0.004});
        for (const double r : {0.16, 0.5, 0.83}) c.loft("lace", tube, {.from = lerp(a0, a1, r), .to = lerp(a0, a1, r + 0.06), .cols = 12, .steps = 2, .theta = out, .offset = O + 0.0115});
        c.loft("trim", tube, {.from = lerp(a0, a1, 0.95), .to = a1, .cols = 12, .steps = 2, .theta = out, .offset = O + 0.011});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0.02))); },
  });

  registerPart({
    .id = "lamellar",
    .slot = "top",
    .filed = filed("ancient medieval renaissance steppe eastasia"),
    .label = "Lamellar coat",
    .about = "A coat of small iron plates laced in rows that lap upward, to the knee and split before and behind for the saddle, bound in leather at every edge, with short sleeves of the same plates over the sleeves of a tunic and a sash round the waist. Horse archers and lancers of the steppe, the soldiers of the old empires east and west of it.",
    .walks = {"guard", "traveller"},
    .tags = {"armor", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Plates", .color = "#7b8187", .kind = "metal"}}, {"lace", {.label = "Lacing", .color = "#7a2a26", .kind = "cloth"}}, {"under", {.label = "Tunic sleeves", .color = "#5a4630"}}, {"trim", {.label = "Leather binding & sash", .color = "#4a3323", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.006;
      const Line neck = neckline(c, 0.012);
      const double waist = t.m("waist", -0.035), top = t.m("collar", -0.05);
      underBriefs(c, "under");
      // nine rows of plates on the body, each lapping over the one above it; the plates are staggered row by row
      const int ROWS = 9, COLS = 18;
      const auto lap = [=](double tt) { return 0.003 * saw(((tt - waist) / (top - waist)) * ROWS); };
      bodice(c, "main", waist, neck, [=](double, double, double tt) { return O + (tt < top ? lap(tt) : 0); });
      List<Stroke> ticks;
      for (int i = 0; i < ROWS; i++) {
        const double a = lerp(waist, top, double(i) / ROWS), b = lerp(waist, top, (i + 1.0) / ROWS);
        if (i) strokes(c, "ink", t, O + 0.0034, {{a, a, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 44});
        for (int j = 0; j < COLS; j++) {
          const double th = ((j + (i % 2) * 0.5) * TAU) / COLS;
          if (!(c.ragged() && (i * 7 + j * 3) % 5 == 0)) ticks.push_back({a + 0.006 / L, b - 0.004 / L, th, th});
        }
      }
      strokes(c, "ink", t, [=](double, double tt) { return O + lap(tt) + 0.0008; }, ticks, {.width = 0.001, .taper = false, .n = 2});
      // a row of lacing through the middle of every other row
      for (int i = 1; i < ROWS; i += 2) {
        const double tt = lerp(waist, top, (i + 0.5) / ROWS);
        strokes(c, "lace", t, O + 0.0032, {{tt, tt, 0, TAU}}, {.width = 0.0022, .taper = false, .n = 44});
      }
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.004 / L, f * TAU}; }, O + 0.0008, 0.0046, 40, 4);
      // the skirt: six rows more, open down the front and the back
      const double OPEN = c.torn() ? 0.2 : 0.1;
      const SkirtOpts half = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.35, .offset = O, .flare = 0.16, .pleats = 0, .rows = 18, .cols = 28, .bloom = 0.004});
      for (const V2& span : {V2{FRONT + OPEN, BACK - OPEN}, V2{BACK + OPEN, FRONT + TAU - OPEN}}) {
        const double a = span[0], b = span[1];
        const SkirtOpts shape = half.with({.theta = span});
        skirt(c, "main", shape);
        for (int i = 1; i < 6; i++) skirt(c, "ink", shape.with({.range = V2{i / 6.0, i / 6.0 + 0.012}, .extra = 0.0012, .lip = 0}));
        for (const int i : {1, 3, 5}) skirt(c, "lace", shape.with({.range = V2{(i + 0.45) / 6, (i + 0.45) / 6 + 0.02}, .extra = 0.0012, .lip = 0}));
        for (int i = 0; i < 6; i++) skirtLines(c, "ink", shape, each(8, [&](int j) { return a + ((j + 0.5 + (i % 2) * 0.5) * (b - a)) / 8.5; }), {i / 6.0 + 0.03, (i + 1) / 6.0 - 0.01}, 0.001);
        if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.955, 1}, .extra = 0.0016}));
        for (const double th : span) skirt(c, "trim", shape.with({.theta = V2{th - 0.03, th + 0.03}, .cols = 2, .extra = 0.0016, .lip = 0}));
      }
      band(c, "trim", t, t.m("waist", -0.06), t.m("waist", -0.012), O + 0.0045, 0.004);
      rivets(c, "trim", t, t.m("waist", -0.036), {FRONT - 0.22}, O + 0.0095, 0.014);
      fittedSleeves(c, "under", arm.m("wrist", 0.02), fitted(c, O - 0.004, {.tight = 0.004, .slack = 0.01}), {.lip = 0.006, .ink = "ink", .neck = neck});
      // the sleeves of plates: five rows from the shoulder to over the elbow, bound at the edge
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", -0.02), a1 = arm.m("elbow", -0.07);
        c.loft("main", tube, {.from = a0, .to = a1, .rows = 15, .cols = 14, .offset = [=](double k) { return O + 0.004 + 0.003 * (1 - saw(k * 5)); }, .lipEnd = 0.005});
        for (int i = 1; i < 5; i++) c.loft("ink", tube, {.from = lerp(a0, a1, i / 5.0 - 0.012), .to = lerp(a0, a1, i / 5.0 + 0.012), .cols = 14, .steps = 1, .offset = O + 0.0078});
        c.loft("lace", tube, {.from = lerp(a0, a1, 0.48), .to = lerp(a0, a1, 0.53), .cols = 14, .steps = 1, .offset = O + 0.0074});
        c.loft("trim", tube, {.from = lerp(a0, a1, 0.94), .to = a1, .cols = 14, .steps = 2, .offset = O + 0.0085});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0.02))); },
  });

  registerPart({
    .id = "kabuto",
    .slot = "hat",
    .filed = filed("medieval-sail eastasia"),
    .label = "Crested war helmet",
    .about = "A ribbed bowl of lacquered iron with a short peak, a wide guard of laced plates that spreads over the neck and the shoulders, and a tall gilt crescent standing over the brow: the helmet of a warrior of the eastern islands.",
    .walks = {"guard"},
    .channels = {{"main", LACQUER}, {"lace", LACE}, {"trim", {.label = "Crest & fittings", .color = "#c9a44a", .kind = "metal"}}, {"cord", {.label = "Chin cord", .color = "#e6e1d2", .kind = "cloth"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.03) + 0.004;
      dome(c, "main", line - 0.02, g, {}, 40, 18);
      strokes(c, "ink", "head", g + 0.0006, each(12, [=](int i) { return Stroke{line, 0.97, (i / 12.0) * TAU, (i / 12.0) * TAU}; }), {.width = 0.0016, .taper = false, .n = 10});
      piping(c, "trim", "head", [=](double f) { return V2{line - 0.015, f * TAU}; }, g + 0.001, 0.0042 * hs, 40, 4);
      // the peak
      const double PW = 0.85;
      c.loft("main", "head", {.from = line - 0.075, .to = line - 0.01, .rows = 4, .cols = 14, .theta = V2{FRONT - PW, FRONT + PW}, .offset = [=](double k, double th) { return g + 0.001 + 0.036 * hs * pow(1 - k, 1.5) * cos(((th - FRONT) / PW) * 1.45); }, .lipStart = 0.003});
      // the neck guard: four laced rows, each wider than the one above
      const double W = 2.0;
      const auto flare = [=](double k, double th) { return g + 0.002 + (0.075 * hs * pow(1 - k, 1.2) + 0.004 * hs * (1 - saw((1 - k) * 4))) * pow(cos(((th - BACK) / W) * 1.1), 0.5); };
      c.loft("main", "head", {.from = line - 0.42, .to = line - 0.012, .rows = 16, .cols = 32, .theta = V2{BACK - W, BACK + W}, .offset = flare, .lipStart = 0.004});
      for (const double r : {0.22, 0.47, 0.72})
        c.loft("lace", "head", {.from = line - 0.42 + 0.408 * r, .to = line - 0.42 + 0.408 * (r + 0.07), .cols = 32, .steps = 2, .theta = V2{BACK - W, BACK + W}, .offset = [=](double, double th) { return flare(r + 0.035, th) + 0.0022; }});
      // the crescent, on a stem over the peak
      const Vec3 root = onHead(c, line + 0.02, FRONT, (g + 0.006) / hs).p;
      const double R = (c.torn() ? 0.07 : 0.1) * hs;
      const List<Vec3> horn = each(13, [&](int i) {
        const double a = lerp(-82, c.torn() ? 30 : 82, i / 12.0) * DEG;
        return root.clone().add(Vec3(R * sin(a), 0.03 * hs + R * 1.05 * (1 - cos(a)), 0.004 * hs));
      });
      sweep(c.m("trim"), horn, [=](double f) { return Girth(0.0028 * hs, (0.004 + 0.016 * sin(PI * f)) * hs); }, hd, {.cols = 5, .caps = true, .up = Z});
      sweep(c.m("trim"), {root, root.clone().add(Vec3(0, 0.034 * hs, 0.004 * hs))}, 0.006 * hs, hd, {.cols = 5, .caps = true});
      piping(c, "cord", "head", [=](double f) { return V2{lerp(line - 0.03, 0.03, sin(PI * f)), FRONT + lerp(-70, 70, f) * DEG}; }, 0.003 * hs, 0.002, 16, 3);
    },
  });

  registerPart({
    .id = "kasa",
    .slot = "hat",
    .filed = filed("medieval-machine eastasia southseas"),
    .label = "Conical straw hat",
    .about = "A wide shallow cone of woven straw or split bamboo tied under the chin with a cord: shade and shelter for whoever works a field, walks a road or would rather not show a face.",
    .walks = {"labourer", "traveller", "townsfolk", "rogue", "learned"},
    .channels = {{"main", {.label = "Straw", .color = "#c9a95e", .kind = "straw"}}, {"trim", {.label = "Rings & rim", .color = "#8a6a34", .kind = "straw"}}, {"cord", {.label = "Chin cord", .color = "#3a2a1c", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.84, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 f0 = onHead(c, 0.8, FRONT, 0).p, b0 = onHead(c, 0.8, BACK, 0).p, crown = onHead(c, 1, FRONT, 0).p;
      const Mat4 at = Mat4().makeTranslation((f0.x + b0.x) / 2, crown.y - 0.1 * hs, (f0.z + b0.z) / 2 - 0.006 * hs);
      // (a cone 44 cm across; a dip in its rim where a worn one has been sat on)
      const double R = 0.22 * hs, H = 0.105 * hs;
      const auto y = [=](double r) { return 0.03 * hs + H * (1 - r / R); };
      Warp dent;
      if (c.ragged()) dent = [=, deep = c.torn() ? 0.03 : 0.015](Vec3& q, double a, int) { q.y -= deep * hs * max(0, cos(a - 2.2)) * (hyp(q.x, q.z) / R); };
      lathe(c.m("main"), {{0, y(0)}, {R * 0.5, y(R * 0.5)}, {R, y(R)}, {R - 0.004, y(R) - 0.006 * hs}, {R * 0.5, y(R * 0.5) - 0.008 * hs}, {0, y(0) - 0.012 * hs}}, at, hd, {.cols = 28, .warp = dent});
      for (const double r : {0.28, 0.52, 0.76, 0.985}) lathe(c.m("trim"), {{R * r - 0.004 * hs, y(R * r - 0.004 * hs) + 0.0016}, {R * r + 0.004 * hs, y(R * r + 0.004 * hs) + 0.0016}}, at, hd, {.cols = 28, .warp = dent});
      lathe(c.m("trim"), {{0, y(0) + 0.008 * hs}, {0.014 * hs, y(0) - 0.002 * hs}, {0, y(0) - 0.004 * hs}}, at, hd, {.cols = 8});
      piping(c, "cord", "head", [](double f) { return V2{lerp(0.86, 0.03, sin(PI * f)), FRONT + lerp(-75, 75, f) * DEG}; }, 0.003 * hs, 0.0018, 16, 3);
    },
  });

  registerPart({
    .id = "shinobi",
    .slot = "top",
    .filed = filed("medieval-sail eastasia"),
    .label = "Dark wraps",
    .about = "A close jacket of dark cotton crossed left over right and tied with a sash, its short skirt tucked flat, the forearms bound tight with strips so that nothing catches or rustles: one who comes over the wall at night.",
    .walks = {"rogue", "performer", "traveller"},
    .tags = {"skirted", "longsleeve", "fitted"},
    .channels = {{"main", {.label = "Cloth", .color = "#25272e"}}, {"sash", {.label = "Sash", .color = "#3a3d47"}}, {"wrap", {.label = "Bindings", .color = "#16171b"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.002;
      const Fit fit = [=] { return O; };
      const Line neck = vneck(c, 0.085, 0.55);
      const double waist = t.m("waist", -0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      // crossed left over right: the edge runs from the neck to the right of the sash
      const double wrap = FRONT - 0.36;
      piping(c, "sash", t, [&](double f) { return V2{lerp(neck(FRONT + 0.3), waist + 0.02 / L, f), lerp(FRONT + 0.3, wrap, pow(f, 0.8))}; }, O + 0.001, 0.0045, 10, 5);
      piping(c, "sash", t, [&](double f) { const double th = lerp(FRONT + 0.3, FRONT + TAU - 0.3, f); return V2{neck(th) - 0.003 / L, th}; }, O + 0.001, 0.0045, 36, 5);
      torsoStrokes(c, "ink", proud(fit, 0.0004), {{t.m("chest", 0.06), t.m("chest", 0.02), 1.35, 0.8}, {t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.6}});
      torsoStrokes(c, "ink", proud(fit, 0.0004), {{t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.5}}, {}, BACK);
      bustLines(c, "ink", fit);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.15, .offset = O, .flare = 0.04, .pleats = 0, .cols = 48, .bloom = 0.004});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {wrap, FRONT + 1.3, BACK}, {0.1, 0.95});
      band(c, "sash", t, t.m("waist", -0.055), t.m("waist", 0.01), O + 0.002, 0.005);
      strokes(c, "ink", t, O + 0.0075, {{t.m("waist", -0.022), t.m("waist", -0.022), 0, TAU}}, {.width = 0.0014, .taper = false, .n = 40});
      const double end = arm.m("wrist", 0.005);
      const Fit sl = fitted(c, O, {.tight = 0.004, .slack = 0.007});
      fittedSleeves(c, "main", end, sl, {.lip = 0.005, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("elbow", 0.05);
        const int n = c.torn() && sgn > 0 ? 2 : 5;
        for (int i = 0; i < n; i++) {
          const double tw = lerp(a0, end - 0.012 / AL, i / 4.0), dt = 0.014 / AL;
          c.loft("wrap", tube, {.from = tw - dt, .to = tw + dt, .steps = 3, .offset = [=](double k, double th) { return sl(th, tw) + 0.0008 + 0.002 * pow(max(0, sin(PI * k)), 0.4) + 0.0006 * noise1(th * 3 + i); }});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.13)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0.005))); },
  });

  registerPart({
    .id = "zukin",
    .slot = "hat",
    .filed = filed("medieval-sail eastasia"),
    .label = "Night hood",
    .about = "A dark cloth wound over the head and across the face so that only the eyes show, tied behind with its two ends left hanging: worn with the dark wraps, and by anyone who must not be known.",
    .walks = {"rogue"},
    .channels = {{"main", {.label = "Cloth", .color = "#25272e"}}, {"trim", {.label = "Edges", .color = "#16171b"}}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.03) + 0.004;
      // over the head down to the brow; then across the nose and the mouth, up to under the eyes
      const double BROW = 0.585, CHEEK = 0.4, W = 1.15;
      const auto brow = [=](double th) { return lerp(0.0, BROW, pow(near(th, FRONT, W), 0.5)); };
      dome(c, "main", brow, [=](double k, double th) { return g + 0.002 * hs * noise1(th * 6 + k * 5); }, {}, 40, 18);
      const auto face = [=](double th) { return g + 0.001 + 0.02 * hs * pow(near(th, FRONT, 0.75), 1.6); };
      c.loft("main", "head", {
        .from = 0.0,
        .to = [=](double th) { return CHEEK + 0.05 * (1 - near(th, FRONT, 0.9)); },
        .rows = 10,
        .cols = 22,
        .theta = V2{FRONT - W - 0.1, FRONT + W + 0.1},
        .offset = [=](double k, double th) { return face(th) * (0.6 + 0.4 * sin(PI * min(1, k * 1.4) * 0.5)); },
        .lipEnd = 0.004,
      });
      piping(c, "trim", "head", [=](double f) { const double th = FRONT - W + 2 * W * f; return V2{max(brow(th), 0.3), th}; }, g + 0.002, 0.003 * hs, 20, 4);
      piping(c, "trim", "head", [=](double f) { const double th = FRONT - W + 2 * W * f; return V2{CHEEK + 0.05 * (1 - near(th, FRONT, 0.9)), th}; }, [=](double th) { return face(th) + 0.0012; }, 0.003 * hs, 20, 4);
      // the knot behind, and its ends
      const Vec3 knot = onHead(c, 0.5, BACK, (g + 0.008) / hs).p;
      const auto by = [&](double x, double y, double z) { return knot.clone().add(Vec3(x * hs, y * hs, z * hs)); };
      sweep(c.m("main"), {by(-0.018, 0, 0), by(0.018, 0, 0)}, 0.011 * hs, hd, {.cols = 6, .caps = true});
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        sweep(c.m("main"), {knot, by(s * 0.02, -0.05, -0.012), by(s * 0.03, -0.12, -0.006)}, Girth(0.0022 * hs, 0.012 * hs), hd, {.cols = 4, .caps = true, .up = Z});
      }
    },
  });
}

void bringRiders() {
  registerPart({
    .id = "chaps",
    .slot = "legs",
    .filed = filed("steam machine frontier"),
    .label = "Chaps",
    .about = "Leather leggings over the trousers from the hip to the instep, open down the back of the leg and strapped across it, each with a fringed wing standing off down its outer side under a row of conchos: a rider among thorn and cattle.",
    .walks = {"labourer", "traveller"},
    .tags = {"over"},
    .channels = {{"main", {.label = "Leather", .color = "#6a4a2e", .kind = "leather"}}, {"trim", {.label = "Wing, fringe & straps", .color = "#4a3220", .kind = "leather"}}, {"metal", {.label = "Conchos & buckle", .color = "#c9c4b4", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double LL = leg.length, g = legGap(c) + 0.003, gs = shinGap(c) + 0.003;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double out = sgn > 0 ? 0 : PI;
        const double t0 = leg.m("hip", 0.04), t1 = leg.m("ankle", 0.015), knee = (leg.m("knee") - t0) / (t1 - t0);
        // round the front and the outside of the leg; the back and the inside of the thigh are left to the trousers
        const V2 th = sgn > 0 ? V2{out - 0.85, FRONT + 1.15} : V2{FRONT - 1.15, out + 0.85};
        const auto off = [=](double k) { return lerp(g, gs, smoothstep(knee - 0.08, knee + 0.1, k)) + 0.005 * smoothstep(0.82, 1, k); };
        const bool torn = c.torn() && sgn < 0;
        c.loft("main", tube, {.from = t0, .to = torn ? lerp(t0, t1, 0.72) : t1, .rows = 30, .cols = 16, .theta = th, .offset = off, .lipStart = 0.005, .lipEnd = 0.004});
        // the wing: a strip of the darker leather standing off the outer seam, widest at the knee, and the fringe along its lip
        const double w0 = out - sgn * 0.15, w1 = out - sgn * 0.75;
        const auto wing = [=](double k, double a) { return off(k) + 0.001 + (0.012 + 0.034 * sin(PI * min(1, k * 1.2))) * (abs(a - w0) / 0.6); };
        const double b0 = lerp(t0, t1, 0.06), b1 = lerp(t0, t1, torn ? 0.7 : 0.95);
        c.loft("trim", tube, {.from = b0, .to = b1, .rows = 20, .cols = 4, .theta = V2{min(w0, w1), max(w0, w1)}, .offset = wing});
        List<Stroke> cut;
        for (int i = 0; i < 26; i++)
          if (!(c.ragged() && i % 3 == 1)) cut.push_back({lerp(b0, b1, i / 26.0), lerp(b0, b1, i / 26.0) + 0.016 / LL, w1, w1 - sgn * 0.16});
        strokes(c, "trim", tube, [=](double, double t) { return wing((t - t0) / (t1 - t0), w1) + 0.002; }, cut, {.width = 0.0017, .taper = false, .n = 3});
        if (!c.ragged()) rivets(c, "metal", tube, lerp(b0, b1, 0.5), {w0 + sgn * 0.12}, off(0.5) + 0.002, 0.008);
        for (const double f : c.ragged() ? List<double>{0.2, 0.8} : List<double>{0.12, 0.35, 0.65, 0.88}) rivets(c, "metal", tube, lerp(b0, b1, f), {w0 + sgn * 0.12}, off(f) + 0.002, 0.0065);
        // straps across the open back, three of them
        const V2 back = sgn > 0 ? V2{FRONT + 1.1, out - 0.8 + TAU} : V2{out + 0.8, FRONT - 1.1 + TAU};
        for (const double f : {0.14, 0.4, 0.74})
          if (!(torn && f > 0.7)) band(c, "trim", tube, lerp(t0, t1, f), lerp(t0, t1, f) + 0.02 / LL, off(f) - 0.0015, 0.0025, {.cols = 10, .theta = back});
        strokes(c, "ink", tube, [=](double, double t) { return off((t - t0) / (t1 - t0)) + 0.001; }, {{lerp(t0, t1, knee - 0.035), lerp(t0, t1, knee - 0.02), FRONT - 0.5, FRONT + 0.5}, {lerp(t0, t1, knee + 0.05), lerp(t0, t1, knee + 0.04), FRONT - 0.4, FRONT + 0.4}}, {.width = 0.002});
      });
      // their own belt: across the front below the trouser belt, buckled in the middle
      const Tube& t = c.t.torso;
      const double bg = topLayer(c) + 0.006;
      band(c, "main", t, t.m("hips", 0.03), t.m("hips", 0.06), bg, 0.003);
      rivets(c, "metal", t, t.m("hips", 0.045), {FRONT}, bg + 0.004, 0.01);
    },
  });

  registerPart({
    .id = "poncho",
    .slot = "cape",
    .filed = filed("sail-machine americas frontier | modern wasteland"),
    .label = "Poncho",
    .about = "A blanket with a slit for the head: it lies on the shoulders and over the upper arms and hangs to a point at the front and at the back, bands of a second colour woven across it and a fringe along its edge. A herdsman of the high plains, a rider in the rain, a drifter who keeps one hand out of sight.",
    .tags = {"wound"},
    .channels = {{"main", {.label = "Wool", .color = "#8a5a3a"}}, {"trim", {.label = "Bands & fringe", .color = "#d9c9a0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube* t = &c.t.torso;
      const Dims& d = c.d;
      const double gap = topGap(c) + 0.012;
      const ShoulderClear clear = shoulderClear(c, gap);
      // a diamond: down to the hips at the front and the back, up to the ribs at the sides, where it is open and the arms come out
      const double lo0 = t->m("waist", -0.085), hi = t->m("neckBase", -0.002);
      const auto lo = [=, ribs = t->m("chest", -0.03)](double th) { return lerp(lo0, ribs, pow(abs(cos(th)), 2.4)); };
      // it hangs from the shoulders and the chest and does not go in at the waist
      const double HANG = 0.02, tc = t->m("chest", -0.01);
      const auto fold = [](double k, double th) { return 0.0045 * pow(sin(th * 4 + 0.6), 2) * (1 - k); };
      const auto lie = [=](double f0, double f1, double extra) {
        return [=](Vec3& p, double k, double th, double tt) {
          const double g = gap + fold(lerp(f0, f1, k), th) + extra;
          Vec3 n;
          t->surf(tt, th, p, n);
          p.addScaledVector(n, g);
          if (tt < tc) {
            // under the chest: no nearer the middle than where it left the chest
            Vec3 q;
            t->surf(tc, th, q, n);
            q.addScaledVector(n, g);
            if (abs(q.x) > abs(p.x)) p.x = q.x;
            if (abs(q.z) > abs(p.z)) p.z = q.z;
          }
          clear(p);
        };
      };
      Sink& wool = c.m("main");
      const int from = wool.count();
      c.loft("main", *t, {.from = lo, .to = hi, .rows = 22, .cols = 56, .lipStart = 0.006, .lipEnd = 0.006, .warp = lie(0, 1, 0), .tear = false});
      // and over each arm to above the elbow, its edge fringed
      const Tube& arm = c.t.armL;
      const double a0 = arm.m("shoulder", -0.02), a1 = arm.m("elbow", -0.03), A = max(gap, sleeveGap(c) + 0.005) + 0.003;
      const Fit off = [=](double th, double tt) {
        const double k = clamp((tt - a0) / (a1 - a0), 0, 1);
        return A + 0.003 * sin(th * 5 + k * 6) * k + 0.012 * k * k;
      };
      c.bodies["main"] = {.off = [=](double th, double tt) { return gap + fold(clamp((tt - lo(th)) / (hi - lo(th)), 0, 1), th); }, .sink = &wool, .from = from, .to = wool.count()};
      shoulderCaps(c, "main", A, [=] { return hi; });
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        sleeveTube(c, "main", tube, a1, off, {.rows = 14, .lip = 0.008});
        armholeSeam(c, "main", off, 0.003, side);
        c.loft("trim", tube, {.from = lerp(a0, a1, 0.9), .to = lerp(a0, a1, 0.99), .cols = 20, .steps = 2, .offset = raised(off, 0.0014), .tear = false});
      });
      c.loft("trim", *t, {.from = [=](double th) { return lerp(lo(th), hi, 0.95); }, .to = hi + 0.004 / t->length, .rows = 2, .cols = 40, .warp = lie(0.95, 1, 0.0016), .tear = false});
      for (const double f : {0.4, 0.56}) {
        if (c.ragged() && f > 0.5) continue;
        c.loft("trim", *t, {.from = [=](double th) { return lerp(lo(th), hi, f); }, .to = [=](double th) { return lerp(lo(th), hi, f + 0.07); }, .rows = 2, .cols = 56, .warp = lie(f, f + 0.07, 0.0014), .tear = false});
      }
      // below the hips a point at the front and one at the back, fringed (a torn one has lost the front point)
      const double W = 0.62, LEN = c.ragged() ? 0.26 : 0.32;
      for (const double mid : {FRONT, BACK}) {
        if (c.torn() && mid == FRONT) continue;
        const SkirtOpts shape{.top = t->sOf(lo0) + 0.035, .hem = d.hipY - LEN, .offset = gap + HANG + 0.004, .flare = 0.1, .pleats = 0, .theta = V2{mid - W, mid + W}, .hemFn = [=](double th) { return -(LEN - 0.03) * pow(min(1, abs(th - mid) / W), 1.15); }, .cols = 18, .clear = 0.034, .seat = 0.09};
        skirt(c, "main", shape);
        skirt(c, "trim", shape.with({.range = V2{0.62, 0.72}, .extra = 0.0016, .lip = 0}));
        skirt(c, "trim", shape.with({.range = V2{0.93, 1}, .extra = 0.0016}));
        skirtLines(c, "ink", shape, {mid - 0.25, mid + 0.25}, {0.1, 0.55});
      }
    },
  });
}

void bringCoatsOfTheEast() {
  registerPart({
    .id = "hakama",
    .slot = "bottom",
    .filed = filed("medieval-steam eastasia"),
    .label = "Pleated wide trousers",
    .about = "Trousers cut so wide and pleated so deep that they hang as a skirt to the ankle: knife pleats all round, a stiff board behind at the small of the back, and long ties wound round the waist and knotted at the front. A swordsman, an archer, the keeper of a shrine.",
    .walks = {"guard", "gentry", "learned", "performer"},
    .channels = {{"main", {.label = "Cloth", .color = "#2e3440"}}, {"band", {.label = "Ties", .color = "#232832"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.bottom + 0.002;
      underBriefs(c, "main");
      const double top = t.m("belt", 0.06);
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.34 : 0.1, .offset = O, .flare = 0.3, .pleats = 10, .pleatDepth = 0.034, .sharp = true, .hemFn = frayed(c, 0.03, 4.5), .cols = 60});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.08, 0.95});
      // two legs, for all that: the cloth parts between them from the knee down
      skirtLines(c, "ink", shape, {FRONT, BACK}, {0.5, 1}, 0.018);
      // the ties, wound twice and knotted in front with their ends hanging, and the board behind
      band(c, "band", t, top - 0.05 / L, top + 0.004 / L, O + 0.001, 0.004);
      strokes(c, "ink", t, O + 0.0054, {{top - 0.024 / L, top - 0.024 / L, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 40});
      rivets(c, "band", t, top - 0.022 / L, {FRONT}, O + 0.007, 0.015);
      if (!c.torn())
        for (const auto& [a, len] : {V2{-0.11, 0.17}, V2{0.05, 0.13}}) skirt(c, "band", shape.with({.theta = V2{FRONT + a, FRONT + a + 0.07}, .cols = 2, .range = V2{0, len}, .extra = 0.005, .lip = 0.002}));
      patch(c, "main", t, top - 0.012 / L, top + 0.07 / L, BACK - 0.32, BACK + 0.32, O + 0.004, 0.004, 5);
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "kurta",
    .slot = "top",
    .filed = filed("medieval-modern southasia"),
    .label = "Kurta",
    .about = "A loose collarless shirt to the knee, slit up each side from the hem, with a buttoned placket down to the breastbone and a band of needlework round the neck, the placket, the cuffs and the hem. A weaver, a teacher, a guest at a wedding.",
    .walks = {"townsfolk", "labourer", "learned", "gentry"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Cloth", .color = "#e6dcc0"}}, {"trim", {.label = "Needlework", .color = "#b8862f"}}, {"buttons", {.label = "Buttons", .color = "#d9c9a0", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.003;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.004 - 0.035 * pow(near(th, FRONT, 0.35), 1.5)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.2 : 0.38, .flare = 0.1, .neck = neck, .O = O});
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.004 / L, f * TAU}; }, O + 0.0006, 0.004, 40, 4);
      const double top = neck(FRONT) - 0.006 / L, low = t.m("chest", -0.07);
      ridge(c, "trim", t, low, top, FRONT, 0.035, raised(coat.fit), 0.002, 20);
      buttonRow(c, "buttons", low + 0.02 / L, top - 0.02 / L, 3, FRONT, O + 0.003, 0.0045, 4);
      bodyLines(c, "ink", coat.fit, coat.waist + 0.02 / L, {.front = 0});
      skirtLines(c, "ink", coat.shape, {0, PI}, {0.4, 1}, 0.014);
      skirtLines(c, "ink", coat.shape, {FRONT - 1.0, FRONT + 1.0, BACK}, {0.15, 0.9});
      if (!c.ragged()) skirt(c, "trim", coat.shape.with({.range = V2{0.95, 0.99}, .extra = 0.0016, .lip = 0}));
      c.sides([&](Side side, double, SideBone) {
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", c.tube("arm", side), w - 0.03 / AL, w + 0.002 / AL, coat.sl(0, w) + 0.0004, 0.0024);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "deel",
    .slot = "top",
    .filed = filed("medieval-machine steppe"),
    .label = "Wrap coat with a sash",
    .about = "A long coat of the grasslands: its front wraps far over to the right and shuts at the collarbone, under the arm and on down the side with loops and knots; a standing collar, deep cuffs and all its edges are faced in a second colour, and a broad bright sash is wound round the waist. A herder, a rider, a wrestler on a feast day.",
    .walks = {"labourer", "traveller", "guard", "townsfolk"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#3a5a8a"}}, {"trim", {.label = "Facings", .color = "#d9b84a"}}, {"sash", {.label = "Sash", .color = "#c8642a"}}, {"buttons", {.label = "Knots", .color = "#e6dfcc"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.001;
      const double nk = t.m("neckBase", 0.004);
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.36 : 0.56, .flare = 0.16, .neck = [=] { return nk; }, .O = O});
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      band(c, "trim", t, nk - 0.006 / L, nk + 0.03 / L, O + 0.001, 0.003, {.cols = 30, .theta = V2{FRONT + 0.12, FRONT + TAU - 0.12}});
      // the edge of the overlap: from the throat across the chest to under the right arm, and down the side to the hem
      const double E = PI - 0.28, ch = t.m("chest", -0.075);
      piping(c, "trim", t, [=](double f) { return V2{lerp(nk - 0.012 / L, ch, pow(f, 0.7)), lerp(FRONT, E, f)}; }, O + 0.0012, 0.0048, 24, 4);
      piping(c, "trim", t, [=](double f) { return V2{lerp(ch, waist, f), E}; }, O + 0.0012, 0.0048, 8, 4);
      skirt(c, "trim", shape.with({.theta = V2{E - 0.035, E + 0.035}, .cols = 2, .range = V2{0, 0.97}, .extra = 0.003, .lip = 0}));
      if (!c.torn()) skirt(c, "trim", shape.with({.range = V2{0.95, 0.99}, .extra = 0.002, .lip = 0}));
      rivets(c, "buttons", t, nk - 0.022 / L, {FRONT + 0.07}, O + 0.005, 0.0062);
      rivets(c, "buttons", t, ch + 0.005 / L, {E - 0.09}, O + 0.005, 0.0062);
      if (!c.ragged()) rivets(c, "buttons", t, lerp(ch, waist, 0.5), {E - 0.06}, O + 0.005, 0.0062);
      // the sash: wound twice, tucked in at the left hip with an end hanging
      band(c, "sash", t, t.m("waist", -0.065), t.m("waist", 0.03), O + 0.002, 0.006);
      strokes(c, "ink", t, O + 0.0084, {{t.m("waist", -0.018), t.m("waist", -0.014), 0, TAU}}, {.width = 0.0014, .taper = false, .n = 40});
      if (!c.torn()) skirt(c, "sash", shape.with({.theta = V2{0.24, 0.38}, .cols = 2, .range = V2{0, 0.2}, .extra = 0.006, .lip = 0.002}));
      bodyLines(c, "ink", coat.fit, waist + 0.02 / L, {.front = 0});
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.3, FRONT - 0.5}, {0.12, 0.92});
      c.sides([&](Side side, double, SideBone) {
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", c.tube("arm", side), w - 0.09 / AL, w + 0.002 / AL, coat.sl(0, w) + 0.0004, 0.0034);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "changshan",
    .slot = "top",
    .filed = filed("sail-machine eastasia"),
    .label = "Long gown, fastened at the side",
    .about = "A long narrow gown with a standing collar: it shuts from the throat across to under the right arm and on down the side with knotted loops, is slit at each side from the knee and has plain narrow sleeves. A scholar, a shopkeeper, a magistrate's clerk.",
    .walks = {"learned", "townsfolk", "gentry"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Gown", .color = "#2f4a5a"}}, {"trim", {.label = "Collar & piping", .color = "#1c2c36"}}, {"buttons", {.label = "Knots", .color = "#c9a44a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.004;
      const double nk = t.m("neckBase", 0.004);
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.48 : 0.76, .flare = 0.07, .neck = [=] { return nk; }, .O = O});
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      band(c, "trim", t, nk - 0.006 / L, nk + 0.032 / L, O + 0.001, 0.0028, {.cols = 30, .theta = V2{FRONT + 0.08, FRONT + TAU - 0.08}});
      const double E = PI - 0.3, ch = t.m("chest", -0.07);
      const auto edge = [=](double f) { return V2{lerp(nk - 0.012 / L, ch, pow(f, 0.6)), lerp(FRONT, E, f)}; };
      piping(c, "trim", t, edge, O + 0.001, 0.0026, 24, 4);
      piping(c, "trim", t, [=](double f) { return V2{lerp(ch, waist, f), E}; }, O + 0.001, 0.0026, 8, 4);
      skirt(c, "trim", shape.with({.theta = V2{E - 0.016, E + 0.016}, .cols = 2, .range = V2{0, 0.55}, .extra = 0.0024, .lip = 0}));
      // the knots: at the throat, along the edge, and on down the side
      for (const double f : {0.0, 0.55, 1.0}) {
        if (c.ragged() && f == 1) continue;
        const V2 at = edge(f);
        rivets(c, "buttons", t, at[0] - 0.004 / L, {at[1] + (f != 0 ? -0.07 : 0.06)}, O + 0.004, 0.0052);
      }
      rivets(c, "buttons", t, lerp(ch, waist, 0.6), {E - 0.05}, O + 0.004, 0.0052);
      bodyLines(c, "ink", coat.fit, waist + 0.02 / L, {.front = 0});
      skirtLines(c, "ink", shape, {0, PI}, {0.6, 1}, 0.014);
      skirtLines(c, "ink", shape, {BACK, FRONT + 0.9, FRONT - 0.3}, {0.12, 0.92});
      c.sides([&](Side side, double, SideBone) {
        const double w = arm.m("wrist", -0.012);
        strokes(c, "ink", c.tube("arm", side), proud(coat.sl, 0.0004), {{w - 0.035 / AL, w - 0.035 / AL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 16});
      });
    },
    .covers = coatCovers,
  });
}

/** People of the desert towns. */
void bringDesert() {
  registerPart({
    .id = "thawb",
    .slot = "top",
    .filed = filed("medieval-machine mideast"),
    .label = "Long robe",
    .about = "A plain ankle-length robe with long straight sleeves, a low stand collar and a short buttoned opening at the throat: the everyday dress of the desert towns and the roads between them, cool, loose and easily washed.",
    .walks = {"townsfolk", "traveller", "learned", "gentry", "labourer"},
    .tags = {"outer", "skirted", "sleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#ece6d6"}}, {"trim", {.label = "Collar & placket", .color = "#d9d0b8"}}, {"buttons", {.label = "Buttons", .color = "#b8923f", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.005;
      const Fit fit = [=] { return O; };
      const Line neck = neckline(c, 0.004);
      const double waist = t.m("waist", -0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      // the collar: a low band standing round the neck, open at the front over the placket
      c.loft("trim", t, {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = [=](double th) { return neck(th) + 0.024 / L; }, .steps = 4, .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1}, .offset = [=](double k) { return O - 0.001 - 0.004 * k; }, .lipEnd = 0.004});
      const double p1 = neck(FRONT) - 0.004 / L, p0 = p1 - 0.17 / L;
      bodice(c, "trim", p0, [=] { return p1; }, O + 0.0014, V2{FRONT - 0.075, FRONT + 0.075}, 10, 4);
      for (int i = 0; i < (c.ragged() ? 2 : 3); i++) rivets(c, "buttons", t, lerp(p0, p1, 0.2 + 0.3 * i), {FRONT}, O + 0.003, 0.0048);
      torsoStrokes(c, "ink", proud(fit, 0.0004), {{t.m("chest", 0.07), t.m("chest", 0.03), 1.4, 0.85}, {t.m("waist", 0.08), t.m("waist", 0.04), 1.35, 0.7}});
      strokes(c, "ink", t, fit, {{waist + 0.02 / L, t.m("shoulder", -0.03), BACK, BACK}}, {.width = 0.0016, .taper = false});
      // one fall of cloth from the chest to the ankle, in a few soft folds
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.085, .offset = O, .flare = 0.17, .pleats = 5, .pleatDepth = 0.022, .rows = 16, .cols = 48, .bloom = 0.004, .clear = 0.034, .seat = 0.09});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.25, 0.92});
      if (!c.ragged()) skirtLines(c, "ink", shape, {FRONT - 1.2, FRONT + 1.2, BACK - 1.2, BACK + 1.2}, {14.4 / 16, 14.8 / 16}, 0.0012);
      const double wrist = arm.m("wrist", -0.005);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.006, .slack = 0.012, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { strokes(c, "ink", c.tube("arm", side), proud(sl, 0.0004), {{wrist - 0.03 / AL, wrist - 0.03 / AL, 0, TAU}}, {.width = 0.0012, .taper = false, .n = 16}); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.005))); },
  });

  registerPart({
    .id = "keffiyeh",
    .slot = "hat",
    .filed = filed("medieval-machine mideast"),
    .label = "Head cloth & cord",
    .about = "A square of cloth laid over the head and hanging to the shoulders at the sides and the back, held on by a doubled cord round the crown: shade from the sun, and a veil against the sand when its corner is drawn across.",
    .walks = {"traveller", "townsfolk", "labourer", "gentry", "guard"},
    .channels = {{"main", {.label = "Cloth", .color = "#efe9da"}}, {"trim", {.label = "Border", .color = "#b33a32"}}, {"cord", {.label = "Cord", .color = "#1d1d21", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004;
      // over the crown to the brow; from there the cloth falls past the ears and the nape, standing off more the lower it is
      const double W = 1.05;
      dome(c, "main", [=](double th) { return lerp(0.02, 0.6, pow(near(th, FRONT, W), 0.6)); }, [=](double k, double th) { return g + 0.002 * hs * noise1(th * 5 + k * 4); }, {}, 40, 18);
      // it rests on the shoulders and opens at the throat; a torn one ends at the nape
      const double rest = c.d.shoulderY + (c.torn() ? 0.06 : 0.02);
      const auto low = [=, ragged = c.ragged()](double a) { return rest + 0.03 * smoothstep(95, 60, a) - 0.055 * smoothstep(120, 180, a) + (ragged ? 0.008 * noise1(a * 0.21) : 0); };
      const auto fall = [=](double a) { return g / hs + 0.001 + 0.026 * smoothstep(60, 110, a) * (1 - 0.6 * smoothstep(135, 180, a)) + 0.004 * abs(cos((180 - a) * DEG * 4.5)); };
      curtain(c, "main", {.a0 = (W - 0.12) / DEG, .top = 0.64, .bottom = low, .gap = fall, .thick = 0.004, .gapTop = g / hs - 0.002, .join = 0.42, .hang = 0.3, .rows = 12, .cols = 44});
      if (!c.ragged()) curtain(c, "trim", {.a0 = (W - 0.12) / DEG + 1, .top = 0.64, .bottom = low, .gap = [=](double a) { return fall(a) + 0.0015; }, .thick = 0.003, .hang = 0.3, .rows = 12, .cols = 44, .from = 0.9, .to = 0.95});
      // the cord: two turns side by side
      for (const double dt : {0.0, 0.045}) piping(c, "cord", "head", [=](double f) { return V2{0.71 + dt - 0.05 * near(f * TAU, BACK, 1.4), f * TAU}; }, g + 0.004, 0.0062 * hs, 28, 5);
    },
  });

  registerPart({
    .id = "fez",
    .slot = "hat",
    .filed = filed("sail-machine mideast"),
    .label = "Tasselled cap",
    .about = "A stiff felt cap in the shape of a cut-off cone, flat on top, with a tassel on a cord from its middle: a coffee house, a bazaar, a clerk of an old empire.",
    .walks = {"townsfolk", "learned", "gentry", "performer"},
    .channels = {{"main", {.label = "Felt", .color = "#a3262a", .kind = "felt"}}, {"cord", {.label = "Tassel", .color = "#1d1d21", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.84, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 f0 = onHead(c, 0.84, FRONT, 0).p, b0 = onHead(c, 0.84, BACK, 0).p, top = onHead(c, 1, FRONT, 0).p;
      const Mat4 at = Mat4().makeTranslation((f0.x + b0.x) / 2, top.y - 0.05 * hs, (f0.z + b0.z) / 2);
      const double R = 0.074 * hs, H = 0.11 * hs;
      Warp dent;
      if (c.torn()) dent = [=](Vec3& q, double, int) { if (q.y > H * 0.6 && q.x > 0) q.y -= 0.03 * hs; };
      lathe(c.m("main"), {{R - 0.006 * hs, -0.004 * hs}, {R, 0}, {R * 0.84, H}, {R * 0.6, H + 0.004 * hs}, {0, H + 0.005 * hs}}, at, hd, {.cols = 20, .warp = dent});
      lathe(c.m("cord"), {{0, H + 0.014 * hs}, {0.008 * hs, H + 0.008 * hs}, {0, H + 0.004 * hs}}, at, hd, {.cols = 6});
      // the cord over the edge of the top, and the tassel hanging at the side
      const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(at); };
      sweep(c.m("cord"), {P(0, H + 0.008 * hs, 0), P(R * 0.5, H + 0.009 * hs, -0.01 * hs), P(R * 0.86, H - 0.006 * hs, -0.016 * hs), P(R * 0.95, H * 0.62, -0.018 * hs)}, 0.0022 * hs, hd, {.cols = 4});
      if (!c.ragged()) sweep(c.m("cord"), {P(R * 0.95, H * 0.64, -0.018 * hs), P(R * 0.98, H * 0.3, -0.018 * hs)}, [=](double f) { return (0.005 + 0.004 * f) * hs; }, hd, {.cols = 6, .caps = true});
    },
  });

  registerPart({
    .id = "sombrero",
    .slot = "hat",
    .filed = filed("sail-machine frontier"),
    .label = "Wide straw hat",
    .about = "A hat with a high round crown and a very wide brim turned up at its edge, a band of colour round the crown and a cord under the chin: shade for a whole rider under a hard sun.",
    .walks = {"labourer", "traveller", "performer", "townsfolk", "rogue"},
    .channels = {{"main", {.label = "Straw", .color = "#d6bc7a", .kind = "straw"}}, {"trim", {.label = "Band & edge", .color = "#a3262a", .kind = "cloth"}}, {"cord", {.label = "Chin cord", .color = "#3a2a1c", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.78, .hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 f0 = onHead(c, 0.78, FRONT, 0).p, b0 = onHead(c, 0.78, BACK, 0).p, top = onHead(c, 1, FRONT, 0).p;
      const Mat4 at = Mat4().makeTranslation((f0.x + b0.x) / 2, (f0.y + b0.y) / 2, (f0.z + b0.z) / 2);
      const double r = f0.distanceTo(b0) / 2 + 0.022 * hs, H = top.y - (f0.y + b0.y) / 2 + 0.085 * hs, R = 0.285 * hs;
      Warp flop;
      if (c.ragged()) flop = [=, deep = c.torn() ? 0.05 : 0.022](Vec3& q, double a, int) { if (hyp(q.x, q.z) > r * 1.3) q.y -= deep * hs * max(0, cos(a - 1.1)) * (hyp(q.x, q.z) / R); };
      // the crown, a little pinched in under its round top; the brim, dished and turned up at the edge
      lathe(c.m("main"), {{r, 0}, {r * 0.9, H * 0.55}, {r * 0.82, H * 0.86}, {r * 0.5, H}, {0, H + 0.004 * hs}}, at, hd, {.cols = 24});
      lathe(c.m("main"), {{r - 0.004 * hs, 0.004 * hs}, {R * 0.6, -0.012 * hs}, {R * 0.9, 0.004 * hs}, {R, 0.04 * hs}, {R - 0.006 * hs, 0.036 * hs}, {R * 0.88, -0.004 * hs}, {R * 0.6, -0.02 * hs}, {r - 0.004 * hs, -0.006 * hs}}, at, hd, {.cols = 32, .warp = flop});
      lathe(c.m("trim"), {{r + 0.002 * hs, 0.004 * hs}, {r * 0.96 + 0.003 * hs, 0.034 * hs}, {r * 0.955, 0.034 * hs}, {r, 0.004 * hs}}, at, hd, {.cols = 24});
      if (!c.ragged()) lathe(c.m("trim"), {{R - 0.008 * hs, 0.034 * hs}, {R + 0.002 * hs, 0.042 * hs}, {R - 0.004 * hs, 0.044 * hs}}, at, hd, {.cols = 32});
      piping(c, "cord", "head", [](double f) { return V2{lerp(0.8, 0.02, sin(PI * f)), FRONT + lerp(-80, 80, f) * DEG}; }, 0.003 * hs, 0.0018, 16, 3);
    },
  });

  registerPart({
    .id = "kaftan",
    .slot = "top",
    .filed = filed("medieval-steam mideast"),
    .label = "Kaftan with a sash",
    .about = "A long coat to the calf that shuts down the middle of the breast with rows of braid and knots, faced along its front and its hem in a second colour, with deep cuffs and a broad sash wound round the waist, its end hanging. A merchant of the bazaar, a court official, a caravan master in his best.",
    .walks = {"gentry", "townsfolk", "learned", "traveller"},
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Coat", .color = "#7a2f3a"}}, {"trim", {.label = "Facings", .color = "#c9a44a"}}, {"buttons", {.label = "Braid & knots", .color = "#e6dcc0"}}, {"sash", {.label = "Sash", .color = "#2f6a6a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.004;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.002 - 0.05 * pow(near(th, FRONT, 0.4), 1.4)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.42 : 0.68, .flare = 0.13, .neck = neck, .O = O});
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.004 / L, f * TAU}; }, O + 0.0006, 0.004, 40, 4);
      // the facing down the front, body and skirt, and round the hem
      const double top = neck(FRONT) - 0.006 / L;
      ridge(c, "trim", t, waist, top, FRONT, 0.05, raised(coat.fit), 0.002, 20);
      skirt(c, "trim", shape.with({.theta = V2{FRONT - 0.05, FRONT + 0.05}, .cols = 2, .range = V2{0, 1}, .extra = 0.0022, .lip = 0}));
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.93, 0.99}, .extra = 0.0016, .lip = 0}));
      // the braid: four bars across the breast, a knot at each end
      const int n = c.ragged() ? 3 : 4;
      for (int i = 0; i < n; i++) {
        const double tt = lerp(waist + 0.05 / L, top - 0.035 / L, i / 3.0), w = 0.17 - 0.012 * i;
        strokes(c, "buttons", t, proud(coat.fit, 0.0034), {{tt, tt, FRONT - w, FRONT + w}}, {.width = 0.0026, .taper = false, .n = 8});
        rivets(c, "buttons", t, tt, {FRONT - w, FRONT, FRONT + w}, O + 0.0046, 0.0048);
      }
      // the sash, wound twice, knotted at the left hip with its end down the skirt
      band(c, "sash", t, waist - 0.04 / L, waist + 0.036 / L, O + 0.003, 0.005);
      strokes(c, "ink", t, O + 0.0084, {{waist - 0.002 / L, waist - 0.002 / L, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 40});
      rivets(c, "sash", t, waist - 0.004 / L, {FRONT - 0.62}, O + 0.008, 0.014);
      if (!c.torn()) skirt(c, "sash", shape.with({.theta = V2{FRONT - 0.7, FRONT - 0.56}, .cols = 3, .range = V2{0, 0.3}, .extra = 0.005, .lip = 0.002}));
      bodyLines(c, "ink", coat.fit, waist + 0.04 / L, {.front = 0});
      skirtLines(c, "ink", shape, {FRONT - 1.0, FRONT + 1.0, BACK - 0.5, BACK + 0.5}, {0.15, 0.9});
      c.sides([&](Side side, double, SideBone) {
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", c.tube("arm", side), w - 0.055 / AL, w + 0.002 / AL, coat.sl(0, w) + 0.0004, 0.0026);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "yelek",
    .slot = "top",
    .filed = filed("renaissance-steam mideast"),
    .label = "Embroidered waistcoat",
    .about = "A short waistcoat that ends at the ribs and never meets in front, its edges and its fronts worked in couched braid, over a loose shirt; boatmen, bazaar porters, dancers, mountain guards.",
    .walks = {"townsfolk", "labourer", "traveller", "rogue", "performer"},
    .tags = {"outer", "open", "sleeves"},
    .channels = {{"main", {.label = "Waistcoat", .color = "#7a2230", .kind = "felt"}}, {"thread", {.label = "Braid", .color = "#d9b24a"}}, {"shirt", {.label = "Shirt", .color = "#efe8d6"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.outer - 0.0015, gap = 0.24;
      const double hem = t.m("ribs", -0.025);
      // cut away for the arms, and the fronts fall back from the throat in a curve
      const Line line = [&t](double th) { return t.m("collar", 0.01 - 0.13 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.14 * max(0, 1 - (fromFront(th) * DEG) / 0.75) - 0.012 * near(th, BACK, 0.9)); };
      const Ease ease = [=, a = t.m("chest", -0.02), b = t.m("chest", 0.05)](double th, double tt) { return 0.008 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(a, b, tt); };
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .line = line, .shirtSleeves = c.t.armL.m("wrist", -0.012), .ease = ease, .rows = 26});
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + 0.0012; };
      // braid along every edge: the hem, both fronts, the neck and armholes
      piping(c, "thread", t, [=](double f) { return V2{hem + 0.009 / L, lerp(FRONT + gap, FRONT + TAU - gap, f)}; }, fit, 0.0055, 40, 5);
      piping(c, "thread", t, [&](double f) { const double th = lerp(FRONT + gap, FRONT + TAU - gap, f); return V2{line(th) - 0.009 / L, th}; }, fit, 0.005, 48, 5);
      for (const double s : {1, -1}) {
        const double th = FRONT + s * (gap + 0.012);
        piping(c, "thread", t, [&](double f) { return V2{lerp(hem + 0.009 / L, line(th) - 0.009 / L, f), th}; }, fit, 0.0055, 10, 5);
        // a second line of braid inside the edge, and roundels up each front, fewer when the thread has pulled
        const double a = FRONT + s * (gap + 0.085), y0 = hem + 0.03 / L, y1 = min(line(a) - 0.03 / L, hem + 0.2 / L);
        piping(c, "thread", t, [=](double f) { return V2{lerp(y0, y1, f), a + s * 0.03 * sin(f * PI)}; }, fit, 0.0036, 10, 5);
        const int n = c.torn() ? 1 : c.ragged() ? 2 : 4;
        for (int k = 0; k < n; k++) rivets(c, "thread", t, lerp(y0, y1, (k + 0.5) / 4), {a + s * (0.1 + 0.03 * sin(((k + 0.5) / 4) * PI))}, fit(a, y0) + 0.0004, 0.0085);
      }
      // and a pointed figure between the shoulder blades
      if (!c.torn()) {
        const double y = lerp(hem, t.m("shoulder", -0.04), 0.5);
        strokes(c, "thread", t, fit, {{y - 0.07 / L, y + 0.07 / L, BACK - 0.26, BACK}, {y + 0.07 / L, y - 0.07 / L, BACK, BACK + 0.26}, {y - 0.07 / L, y - 0.07 / L, BACK - 0.26, BACK + 0.26}}, {.width = 0.0065, .taper = false, .n = 8});
        rivets(c, "thread", t, y - 0.012 / L, {BACK}, fit(BACK, y) + 0.0006, 0.01);
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });
}

double salwarEnd(Ctx& c) { return c.t.legL.m("ankle", -0.03); }
double dhotiEnd(Ctx& c) { return c.t.legL.m("knee", 0.17); }

/** Loose cloth of the warm countries, wound and gathered. */
void bringWoundCloth() {
  registerPart({
    .id = "salwar",
    .slot = "bottom",
    .filed = filed("medieval-modern mideast southasia steppe"),
    .label = "Full gathered trousers",
    .about = "Trousers cut very full from a drawstring at the waist and gathered close into a band at each ankle, so that the cloth hangs in folds over it: the dress of half the world from the plains to the sea, under a tunic, a kaftan or nothing but a sash.",
    .walks = {"townsfolk", "labourer", "traveller", "gentry", "performer"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Cloth", .color = "#e6dcc0"}}, {"band", {.label = "Ankle bands & cord", .color = "#b8862f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const Tube& leg = c.t.legL;
      const double L = leg.length, TL = c.t.torso.length;
      const double top = seat(c, "main", B);
      const double end = salwarEnd(c);
      // fullest at the knee and below it, hanging over the band it is gathered into
      const auto off = [=, held = hemmedIn(c)](double th, double t, double sgn) {
        const double k = clamp(t / end, 0, 1);
        const double full = pow(max(0, sin(PI * pow(k, 1.5))), 0.6) * held(sgn, th, t);
        return B + 0.004 * held(sgn, th, t) + full * (0.024 + 0.005 * sin(th * 5 + k * 6)) + 0.012 * full * near(th, BACK, 1.5);
      };
      trouserLegs(c, "main", end, [=](double, double th, double t, double sgn) { return off(th, t, sgn); }, 0.004, finer(leg, leg.m("knee"), 28, 0.12), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        band(c, "band", tube, end - 0.03 / L, end + 0.004 / L, B + 0.001, 0.003);
        // the folds the gathering makes, down from the knee
        const List<Stroke> folds = each(6, [&](int i) {
          const double a = (i + 0.5) * (TAU / 6) + sgn * 0.2;
          return Stroke{end - (0.2 + 0.05 * (i % 2)) / L, end - 0.04 / L, a, a + 0.08 * sgn};
        });
        strokes(c, "ink", tube, [=](double th, double t) { return off(th, t, sgn) + 0.0004; }, folds, {.width = 0.002});
      });
      band(c, "band", "torso", top - 0.022 / TL, top + 0.002 / TL, B, 0.003);
      for (const double s : {1, -1}) piping(c, "band", "torso", [=](double f) { return V2{top - (0.016 + 0.07 * f) / TL, FRONT + s * (0.04 + 0.05 * f)}; }, B + 0.004, 0.0024, 5, 5);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(salwarEnd(c))); },
  });

  registerPart({
    .id = "dhoti",
    .slot = "bottom",
    .filed = filed("ancient medieval-modern southasia"),
    .label = "Draped loincloth to the calf",
    .about = "One long cloth wound round the hips, drawn up between the legs and tucked in behind, so that it hangs loose round each leg to the calf and falls in a fan of pleats down the front; a coloured border runs along every edge. A farmer, a priest, a clerk, a king, by the cloth and the border.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "traveller"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Cloth", .color = "#ece4cf"}}, {"band", {.label = "Border", .color = "#a8432e"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, TL = t.length;
      const double top = seat(c, "main", B, 0.045);
      const double end = dhotiEnd(c);
      // loose all the way down, fullest behind the knee where the cloth is drawn up, a little uneven round the edge
      // (under a robe it is pressed flat, and so is the fan; under one that hangs lower than the fan there is none to see,
      // and in a stride it would come through)
      const auto held = hemmedIn(c);
      const bool robed = c.has("top", "skirted");
      const double foot = c.torn() ? 0.6 : 0.47;
      bool hidden = false;
      for (const Hung& h : c.skirts()) hidden = hidden || (h.slot == "top" && !h.shape.theta && h.shape.hem < foot - 0.06);
      const auto off = [=](double th, double tt, double sgn) {
        const double k = clamp(tt / end, 0, 1), full = pow(max(0, sin(PI * pow(k, 0.8) * 0.92)), 0.6) * held(sgn, th, tt) * (robed ? 0.6 : 1);
        return B + 0.004 + full * (0.016 + 0.004 * sin(th * 4 + k * 5)) + 0.014 * full * near(th, BACK, 1.4) + 0.008 * k;
      };
      trouserLegs(c, "main", end, [=](double, double th, double tt, double sgn) { return off(th, tt, sgn); }, 0.004, finer(leg, leg.m("knee"), 28, 0.12), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        if (!c.ragged()) c.loft("band", tube, {.from = end - 0.026 / L, .to = end - 0.003 / L, .cols = 28, .steps = 2, .offset = [=](double, double th, double tt) { return off(th, tt, sgn) + 0.0012; }, .tear = false});
        // the folds run down and inward from the hip to where the cloth goes between the legs
        const double inner = sgn > 0 ? PI : 0;
        const auto down = [=](double v) { return min(v * end * 1.25, end - 0.03 / L); };
        const List<Stroke> folds = each(5, [&](int i) { return Stroke{down(0.1 + 0.11 * i), down(0.3 + 0.12 * i), inner + sgn * (1.9 - 0.12 * i), inner + sgn * (0.9 - 0.1 * i)}; });
        strokes(c, "ink", tube, [=](double th, double tt) { return off(th, tt, sgn) + 0.0005; }, folds, {.width = 0.002});
      });
      // the fan of pleats tucked in at the navel, its border down the middle and along its foot
      const SkirtOpts fan = ownThigh({.top = t.sOf(top), .hem = foot, .offset = B + (robed ? 0.004 : 0.012), .flare = robed ? 0.04 : 0.16, .pleats = 5, .pleatDepth = robed ? 0.006 : 0.02, .theta = V2{FRONT - 0.34, FRONT + 0.34}, .hemFn = [](double th) { return -0.05 * (1 - abs(th - FRONT) / 0.34); }, .cols = 14, .lip = 0.004});
      if (!hidden) {
        skirt(c, "main", fan);
        skirt(c, "band", fan.with({.theta = V2{FRONT - 0.045, FRONT + 0.045}, .cols = 2, .extra = 0.0016, .lip = 0}));
        if (!c.ragged()) skirt(c, "band", fan.with({.range = V2{0.9, 0.97}, .extra = 0.0016, .lip = 0}));
      }
      // rolled over at the waist
      band(c, "main", t, top - 0.035 / TL, top + 0.004 / TL, B + 0.002, 0.007);
      strokes(c, "ink", t, B + 0.0092, {{top - 0.016 / TL, top - 0.016 / TL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 40});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.045)), legCover(dhotiEnd(c))); },
  });

  registerPart({
    .id = "sarong",
    .slot = "bottom",
    .filed = filed("ancient medieval-modern southseas southasia"),
    .label = "Wrapped cloth to the ankle",
    .about = "A length of patterned cloth wrapped round the hips and rolled over at the waist to hold it, its free edge falling in a fold down the front, to the ankle: a boatman, a planter, a market woman, anyone at home in a hot country.",
    .walks = {"labourer", "townsfolk", "traveller"},
    .channels = {{"main", {.label = "Cloth", .color = "#2f5a6a"}}, {"trim", {.label = "Bands", .color = "#e0a23a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.bottom + 0.002;
      underBriefs(c, "main");
      const double top = t.m("belt", 0.045);
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.36 : 0.12, .offset = O, .flare = 0.05, .pleats = 0, .hemFn = frayed(c, 0.025, 3.5), .cols = 48});
      skirt(c, "main", shape);
      // the bands woven across it, and the broad one at the hem
      for (const V2& at : {V2{0.3, 0.33}, V2{0.36, 0.375}, V2{0.62, 0.65}, V2{0.68, 0.695}}) skirt(c, "trim", shape.with({.range = at, .extra = 0.0012, .lip = 0}));
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.9, 0.97}, .extra = 0.0012, .lip = 0}));
      // the free edge, lying over the rest from the roll to the hem, and the folds that run to it
      skirt(c, "main", shape.with({.theta = V2{FRONT + 0.12, FRONT + 0.5}, .cols = 6, .range = V2{0, 1}, .extra = 0.004, .lip = 0.003}));
      skirtLines(c, "ink", shape, {FRONT + 0.12}, {0.02, 1}, 0.012);
      skirtLines(c, "ink", shape, {FRONT - 0.7, BACK - 0.4, BACK + 0.7}, {0.2, 0.9});
      // the roll at the waist
      band(c, "main", t, top - 0.035 / L, top + 0.004 / L, O + 0.002, 0.007);
      strokes(c, "ink", t, O + 0.0092, {{top - 0.016 / L, top - 0.016 / L, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 40});
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "knotjacket",
    .slot = "top",
    .filed = filed("steam-modern eastasia"),
    .label = "Knot-buttoned jacket",
    .about = "A plain hip-length jacket with a standing collar, shut down the front with five loops of braid over knots of cord, its cuffs turned back in a second colour: a shopkeeper, a teacher of the fist, a clerk on his day off.",
    .walks = {"townsfolk", "learned", "labourer", "performer"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#27344f"}}, {"trim", {.label = "Collar & cuffs", .color = "#e6dcc0"}}, {"buttons", {.label = "Braid & knots", .color = "#1a1d26"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.003;
      const Fit fit = [=] { return O; };
      const double hem = t.m("hips", 0.04), nk = t.m("neckBase", 0.004);
      const Line neck = [=] { return nk; };
      bodice(c, "main", hem, neck, O);
      // a standing collar, open a finger at the throat
      c.loft("trim", t, {.from = [=] { return nk - 0.008 / L; }, .to = t.m("neckBase", 0.04), .steps = 5, .theta = V2{FRONT + 0.08, FRONT + TAU - 0.08}, .offset = [=](double k) { return O - 0.002 + 0.003 * pow(sin(PI * min(1, k * 1.05)), 0.6); }, .lipEnd = 0.004});
      ridge(c, "main", t, hem, nk - 0.004 / L, FRONT, 0.05, O + 0.001, 0.0018, 40);
      // the loops and their knots (a ragged one has lost the lowest)
      for (int i = c.ragged() ? 1 : 0; i < 5; i++) {
        const double tt = lerp(hem + 0.05 / L, nk - 0.03 / L, i / 4.0);
        strokes(c, "buttons", t, O + 0.0034, {{tt, tt, FRONT - 0.13, FRONT + 0.13}}, {.width = 0.0024, .taper = false, .n = 6});
        rivets(c, "buttons", t, tt, {FRONT}, O + 0.0046, 0.0052);
      }
      // the vents at the sides of the hem
      for (const double a : {0.0, PI}) strokes(c, "ink", t, O + 0.0006, {{hem + 0.004 / L, hem + 0.07 / L, a, a}}, {.width = 0.0016, .taper = false, .n = 6});
      bodyLines(c, "ink", fit, hem, {.front = 0});
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.005, .slack = 0.007, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      if (!c.torn()) c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), wrist - 0.05 / arm.length, wrist + 0.003 / arm.length, sl(0, wrist) + 0.0006, 0.003); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.04), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "sari",
    .slot = "top",
    .filed = filed("ancient medieval-modern southasia"),
    .label = "Sari",
    .about = "A short close blouse, and one long cloth with a woven border: wrapped round the hips to the ankle, pleated in a fan at the front, then carried up across the body and thrown over the left shoulder to hang down the back: a market woman, a bride, a queen, by the cloth and its border.",
    .walks = {"townsfolk", "gentry", "performer", "traveller"},
    .frame = "feminine",
    .tags = {"skirted", "halfsleeves", "fitted"},
    .channels = {{"main", {.label = "Sari cloth", .color = "#b02a4a"}}, {"trim", {.label = "Border", .color = "#d9a93a"}}, {"blouse", {.label = "Blouse", .color = "#2f6a5a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top;
      const Line neck = neckline(c, 0.035);
      const double under = t.m("chest", -0.1), waist = t.m("belt", 0.06);
      bodice(c, "blouse", under, neck, O);
      const double end = arm.m("bicep", 0.01);
      fittedSleeves(c, "blouse", end, fitted(c, O, {.tight = 0.002, .slack = 0.003}), {.lip = 0.005, .ink = "ink", .neck = neck});
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.3 : 0.05, .offset = O + 0.001, .flare = 0.1, .pleats = 0, .hemFn = frayed(c, 0.022, 4), .cols = 56});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.93, 1}, .extra = 0.0014}));
      // the fan of pleats tucked in at the front, and the folds that run round to it
      skirtLines(c, "ink", shape, about(FRONT, {-0.2, -0.12, -0.04, 0.04, 0.12, 0.2}), {0.03, 0.92}, 0.01);
      skirtLines(c, "ink", shape, {FRONT - 0.9, FRONT + 0.8, BACK - 0.5, BACK + 0.6}, {0.2, 0.85});
      band(c, "main", t, waist - 0.02 / L, waist + 0.006 / L, O + 0.002, 0.005);
      // the free end: a broad band round the body on a slant, highest over the left shoulder, a border on its upper edge
      const double mid = t.m("waist", 0.07), amp = (t.m("collar", 0.0) - t.m("waist", -0.07)) / 2, half = 0.085 / L;
      const LoHi over = overLeft(strapLine(c, 0.13, 0.03, 0.02, 1, 0.042), [=](double th) { return mid + amp * cos(th) - half; }, [=](double th) { return mid + amp * cos(th) + half; });
      const Line lo = over.lo, hi = over.hi;
      const auto between = [=](double f) { return [=](double th) { return lerp(lo(th), hi(th), f); }; };
      const Fit W = [=](double th, double tt) { return O + 0.006 + 0.002 * sin(th * 3 + tt * 40); };
      c.loft("main", t, tops::overShoulder(c, raised(W), {.from = lo, .to = hi, .rows = 8, .cols = 72, .lipStart = 0.005, .lipEnd = 0.004}));
      if (!c.torn()) c.loft("trim", t, tops::overShoulder(c, raised(W, 0.0012), {.from = between(0.02), .to = between(0.2), .rows = 2, .cols = 72}));
      List<Stroke> folds;
      for (const double f : {0.45, 0.72})
        for (const auto& [a, b] : {V2{FRONT - 0.9, FRONT + 0.2}, V2{FRONT + 0.3, FRONT + 1.2}, V2{BACK - 0.9, BACK + 0.9}}) folds.push_back({between(f)(a), between(f)(b), a, b});
      strokes(c, "ink", t, proud(W, 0.0006), folds, {.width = 0.0018, .n = 12});
      // and what hangs from the shoulder down the back
      const double a0 = TAU - 1.2, a1 = TAU - 0.3, foot = t.m("hips", c.ragged() ? 0.06 : -0.02);
      c.loft("main", t, {.from = foot, .to = [=](double th) { return lo(th) + 0.03 / L; }, .rows = 10, .cols = 10, .theta = V2{a0, a1}, .offset = [=](double, double th, double tt) { return W(th, tt) + 0.003 + 0.0016 * sin(th * 9); }, .lipStart = 0.004, .tear = false});
      if (!c.ragged()) c.loft("trim", t, {.from = foot + 0.006 / L, .to = foot + 0.05 / L, .rows = 2, .cols = 10, .theta = V2{a0 + 0.02, a1 - 0.02}, .offset = [=](double, double th, double tt) { return W(th, tt) + 0.0044 + 0.0016 * sin(th * 9); }});
      strokes(c, "ink", t, proud(W, 0.0046), {{foot + 0.07 / L, lo(a0 + 0.3), a0 + 0.3, a0 + 0.3}, {foot + 0.07 / L, lo(a0 + 0.6), a0 + 0.6, a0 + 0.6}}, {.width = 0.0016, .n = 10});
      strokes(c, "ink", t, proud(W, 0.0046), {{foot, lo(a0), a0, a0}, {foot, lo(a1), a1, a1}}, {.width = 0.002, .taper = false, .n = 12});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("chest", -0.1), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.01))); },
  });

  registerPart({
    .id = "wraprobe",
    .slot = "top",
    // (in antiquity one great cloth over the left shoulder is worn all round the warm seas and rivers, and not in the north)
    .filed = filed("ancient mediterranean nile mideast southasia africa | medieval-machine africa"),
    .label = "Wrapped robe",
    .about = "One great cloth and nothing else: wound round the body from under the right arm to the ankle, its end carried up across the chest and thrown over the left shoulder to hang down the back, the right shoulder and arm left bare. Woven in broad bands of colour with a narrow stripe between. An elder at the council, a chief, a trader on a feast day. A ragged one has frayed at the hem; a torn one is short.",
    .walks = {"gentry", "townsfolk", "learned", "traveller"},
    .tags = {"skirted", "fitted"},
    .channels = {{"main", {.label = "Cloth", .color = "#c9772a"}}, {"trim", {.label = "Broad bands", .color = "#2f6a4a"}}, {"stripe", {.label = "Narrow stripes", .color = "#1c1a1f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const double waist = t.m("belt", 0.06);
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.3 : 0.05, .offset = O + 0.001, .flare = 0.08, .pleats = 0, .hemFn = frayed(c, 0.022, 4), .cols = 56});
      skirt(c, "main", shape);
      // woven bands: two broad ones and a narrow stripe either side of each
      for (const auto& [a, b] : {V2{0.3, 0.42}, V2{0.66, 0.78}}) {
        if (c.torn() && a > 0.5) continue;
        skirt(c, "trim", shape.with({.range = V2{a, b}, .extra = 0.0012}));
        for (const double e : {a - 0.035, b + 0.015}) skirt(c, "stripe", shape.with({.range = V2{e, e + 0.02}, .extra = 0.0012}));
      }
      if (!c.ragged()) skirt(c, "stripe", shape.with({.range = V2{0.955, 1}, .extra = 0.0014}));
      skirtLines(c, "ink", shape, {FRONT - 1.0, FRONT - 0.3, FRONT + 0.5, BACK - 0.6, BACK + 0.5}, {0.08, 0.9});
      // round the body: up to the armpit on the right, over the shoulder on the left
      const StrapLine strap = strapLine(c, 0.13, 0.03, 0.02, 1, 0.042);
      const double low = t.m("chest", 0.065), high = t.m("collar", 0.0), mid = (high + low) / 2, amp = (high - low) / 2;
      const Fit W = [=](double th, double tt) { return O + 0.003 + 0.0018 * sin(th * 3 + tt * 40); };
      bodice(c, "main", waist - 0.02 / L, oneStrap(strap, [=](double th) { return mid + amp * cos(th); }), raised(W), {}, 24, 72);
      bustLines(c, "ink", [=] { return O + 0.003; }, {.under = false});
      // the end of the cloth: a broad band on the slant over the wrap, its bands across it
      const double half = 0.075 / L, m2 = t.m("waist", 0.09), a2 = (high - t.m("waist", -0.05)) / 2;
      const LoHi over = overLeft(strap, [=](double th) { return m2 + a2 * cos(th) - half; }, [=](double th) { return m2 + a2 * cos(th) + half; });
      const Line lo = over.lo, hi = over.hi;
      const auto between = [=](double f) { return [=](double th) { return lerp(lo(th), hi(th), f); }; };
      const Fit E = proud(W, 0.005).fn();
      c.loft("main", t, tops::overShoulder(c, raised(E), {.from = lo, .to = hi, .rows = 8, .cols = 72, .lipStart = 0.005, .lipEnd = 0.004}));
      c.loft("trim", t, tops::overShoulder(c, raised(E, 0.0012), {.from = between(0.3), .to = between(0.62), .rows = 2, .cols = 72}));
      for (const double f : {0.2, 0.68}) c.loft("stripe", t, tops::overShoulder(c, raised(E, 0.0012), {.from = between(f), .to = between(f + 0.06), .rows = 1, .cols = 72}));
      List<Stroke> folds;
      for (const auto& [a, b] : {V2{FRONT - 0.9, FRONT + 0.2}, V2{FRONT + 0.3, FRONT + 1.2}, V2{BACK - 0.9, BACK + 0.9}}) folds.push_back({between(0.9)(a), between(0.9)(b), a, b});
      strokes(c, "ink", t, proud(E, 0.0006), folds, {.width = 0.0018, .n = 12});
      // and what hangs from the left shoulder down the back, to the seat
      const double a0 = TAU - 1.2, a1 = TAU - 0.3, foot = t.m("hips", c.ragged() ? 0.05 : -0.04);
      const auto fall = [=](double more) { return [=](double, double th, double tt) { return E(th, tt) + more + 0.0016 * sin(th * 9); }; };
      c.loft("main", t, {.from = foot, .to = [=](double th) { return lo(th) + 0.03 / L; }, .rows = 10, .cols = 10, .theta = V2{a0, a1}, .offset = fall(0.007), .lipStart = 0.004, .tear = false});
      if (!c.ragged()) {
        c.loft("trim", t, {.from = foot + 0.035 / L, .to = foot + 0.095 / L, .rows = 2, .cols = 10, .theta = V2{a0, a1}, .offset = fall(0.0084)});
        for (const double e : {0.012, 0.11}) c.loft("stripe", t, {.from = foot + e / L, .to = foot + (e + 0.014) / L, .rows = 1, .cols = 10, .theta = V2{a0, a1}, .offset = fall(0.0084)});
      }
      strokes(c, "ink", t, proud(E, 0.0086), {{foot + 0.13 / L, lo(a0 + 0.3), a0 + 0.3, a0 + 0.3}, {foot + 0.13 / L, lo(a0 + 0.6), a0 + 0.6, a0 + 0.6}}, {.width = 0.0016, .n = 10});
      strokes(c, "ink", t, proud(E, 0.0086), {{foot, lo(a0), a0, a0}, {foot, lo(a1), a1, a1}}, {.width = 0.002, .taper = false, .n = 12});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.05), c.t.torso.m("chest", 0.06)), underBriefsCovers(c)); },
  });
}

/** Villages and harbours, and the wide grass. */
void bringVillages() {
  registerPart({
    .id = "embshirt",
    .slot = "top",
    .filed = filed("sail-modern europe"),
    .label = "Embroidered shirt",
    .about = "A loose linen shirt worn outside the trousers, slit at the throat, with bands of bright needlework down both sides of the slit, round the neck, across the top of each sleeve, round the cuffs and along the hem, a row of cross stitches in a second colour on every band. A village on a feast day, a wedding, a dancer, a shepherd in his best. A ragged one has lost the stitches; a torn one the hem band.",
    .walks = {"townsfolk", "labourer", "performer"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Linen", .color = "#efe8d6"}}, {"band", {.label = "Needlework", .color = "#a3282e"}}, {"stitch", {.label = "Cross stitches", .color = "#1c1a1c"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top;
      const Ease ease = torsoEase(c, 0.4);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.01 - 0.06 * pow(near(th, FRONT, 0.2), 2)); };
      const double hem = t.m("hips", -0.01);
      c.loft("main", t, {.from = hem, .to = neck, .rows = 34, .cols = 40, .offset = raised(fit), .lipStart = 0.007, .lipEnd = 0.006});
      const bool dots = !c.ragged();
      const auto ring = [](int n) { return each(n, [=](int i) { return (double(i) / n) * TAU; }); };
      // round the neck, and down each side of the slit to the bottom of the breast
      collarTrim(c, "band", neck, O + 0.0012, 0.013);
      const double s0 = t.m("chest", -0.09), s1 = neck(FRONT + 0.3) - 0.004 / L;
      for (const double s : {1, -1}) {
        const double mid = FRONT + s * 0.2;
        patch(c, "band", t, s0, s1, mid - 0.1, mid + 0.1, raised(fit, 0.0006), 0.002, 8);
        if (dots)
          for (int i = 0; i < 6; i++) rivets(c, "stitch", t, lerp(s0, s1, 0.08 + 0.168 * i), {mid}, proud(fit, 0.0032), 0.0048);
      }
      // along the hem
      if (!c.torn()) {
        band(c, "band", t, hem + 0.006 / L, hem + 0.036 / L, O + ease(FRONT, hem) + 0.0008, 0.002);
        if (dots) rivets(c, "stitch", t, hem + 0.021 / L, ring(18), proud(fit, 0.0034), 0.0048);
      }
      bodyLines(c, "ink", fit, t.m("hips", 0.05), {.front = 0});
      // full sleeves: a band across the top of each and a broad one for a cuff
      const double end = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.002, .slack = 0.009});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double top = arm.m("shoulder", 0.085);
        band(c, "band", tube, top - 0.02 / AL, top + 0.02 / AL, sl(0, top) + 0.0008, 0.002);
        band(c, "band", tube, end - 0.05 / AL, end + 0.003 / AL, sl(0, end) + 0.0008, 0.0026);
        if (dots)
          for (const double tt : {top, end - 0.024 / AL}) rivets(c, "stitch", tube, tt, ring(8), proud(sl, 0.0036), 0.0046);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.01), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "dirndl",
    .slot = "top",
    .filed = filed("sail-modern europe"),
    .label = "Laced bodice and full skirt",
    .about = "A white blouse with a wide neck and short puffed sleeves, a stiff bodice over it cut low and square and laced up the front through a row of eyelets, and a full gathered skirt to the calf with a ribbon above its hem: a dairymaid, an innkeeper's daughter, a feast day in the hills. An apron goes over it.",
    .walks = {"townsfolk", "labourer", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "halfsleeves", "fitted"},
    .channels = {
      {"main", {.label = "Bodice", .color = "#2f4a3a"}},
      {"skirt", {.label = "Skirt", .color = "#8a2a34"}},
      {"shirt", {.label = "Blouse", .color = "#f1ece0"}},
      {"trim", {.label = "Ribbon & edging", .color = "#d9c27a"}},
      {"lace", {.label = "Lacing", .color = "#e6dcc0", .kind = "cloth"}},
      {"stud", {.label = "Eyelets", .color = "#b9b4a2", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top;
      const double waist = t.m("waist", -0.025);
      const Line neck = [&t](double th) { return t.m("neckBase", -0.03 - 0.035 * near(th, FRONT, 1.1)); };
      bodice(c, "shirt", t.m("chest", -0.07), neck, O - 0.0005);
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.002 / L, f * TAU}; }, O + 0.0004, 0.0024, 48, 4);
      // short sleeves that puff out and are gathered into a band
      const double end = arm.m("bicep", 0.035), s0 = arm.m("shoulder", 0.02);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.005});
      const Fit full = [=](double th, double tt) { return sl(th, tt) + 0.016 * pow(sin(PI * clamp((tt - s0) / (end - s0), 0, 1)), 0.8) * (1 - 0.5 * near(th, 270 * DEG, 1.2)); };
      fittedSleeves(c, "shirt", end, full, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.016 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.0028);
        strokes(c, "ink", tube, proud(full, 0.0004), each(5, [&](int i) { return Stroke{end - 0.05 / AL, end - 0.018 / AL, i * 1.25 + 0.3, i * 1.25 + 0.3}; }), {.width = 0.0018});
      });
      // the bodice: low and square in front, on two broad straps
      const StrapLine line = strapLine(c, 0.12, 0.115, 0.05);
      const double B = O + 0.0045;
      const Fit fit = [=] { return B; };
      bodice(c, "main", waist, line, B);
      edging(c, "trim", line, B + 0.0006, 0.0024);
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", fit, {{waist + 0.02 / L, t.m("chest", 0.05), 0.36, 0.58}}, {.width = 0.0016, .taper = false, .bow = -0.004});
      torsoStrokes(c, "ink", fit, {{waist + 0.02 / L, t.m("chest", 0.05), 0.34, 0.55}}, {.width = 0.0016, .taper = false}, BACK);
      const double l0 = waist + 0.02 / L, l1 = line(FRONT) - 0.016 / L, w = 0.085;
      const int n = c.ragged() ? 3 : 5;
      const List<Stroke> laces = each(n, [&](int i) {
        const double s = i % 2 ? 1 : -1;
        return Stroke{lerp(l0, l1, double(i) / n), lerp(l0, l1, (i + 1.0) / n), FRONT - s * w, FRONT + s * w};
      });
      strokes(c, "lace", t, B + 0.0022, laces, {.width = 0.0022, .taper = false, .n = 6});
      for (int i = 0; i <= n; i++) rivets(c, "stud", t, lerp(l0, l1, double(i) / n), {FRONT - w, FRONT + w}, B + 0.0016, 0.0042);
      underBriefs(c, "skirt");
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.torn() ? 0.5 : 0.3, .offset = B, .flare = 0.5, .pleats = 14, .pleatDepth = 0.024, .hemFn = frayed(c, 0.02, 4.5), .cols = 60, .bloom = 0.014});
      skirt(c, "skirt", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.86, 0.9}, .extra = 0.0016, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.05, 0.9});
      strokes(c, "ink", t, B + 0.0006, {{waist, waist, 0, TAU}}, {.width = 0.0016, .taper = false, .n = 40});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.025), c.t.torso.m("collar", -0.07)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.035))); },
  });

  registerPart({
    .id = "breton",
    .slot = "top",
    .filed = filed("steam machine europe | modern"),
    .label = "Striped jersey",
    .about = "A close knitted jersey with a wide boat neck, striped round the body and the arms and plain across the shoulders: a deckhand, a fisherman ashore, an onion seller, a painter by the harbour.",
    .walks = {"labourer", "traveller", "townsfolk", "performer"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Knit", .color = "#ece6d6", .kind = "knit"}}, {"stripe", {.label = "Stripes", .color = "#22304a", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0015;
      const Fit fit = [=, ease = torsoEase(c)](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.024 - 0.012 * near(th, FRONT, 1.2)); };
      const double hem = t.m("hips", 0.03);
      bodice(c, "main", hem, neck, raised(fit));
      collarTrim(c, "main", neck, O, 0.012);
      const double up = t.m("chest", 0.035);
      const int n = 9;
      for (int i = c.torn() ? 2 : 0; i < n; i++) {
        const double a = lerp(hem + 0.012 / L, up, i / (n - 1.0));
        c.loft("stripe", t, {.from = a - 0.008 / L, .to = a + 0.008 / L, .rows = 1, .offset = raised(fit, 0.0012), .tear = false});
      }
      bodyLines(c, "ink", fit, hem + 0.02 / L);
      const double wrist = arm.m("wrist", -0.03);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.003, .slack = 0.004, .folds = 0.003});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      const double a0 = arm.m("shoulder", 0.12);
      const int m = 9;
      c.sides([&](Side side, double, SideBone) {
        for (int i = 0; i < (c.torn() ? m - 3 : m); i++) {
          const double a = lerp(a0, wrist - 0.012 / AL, i / (m - 1.0));
          c.loft("stripe", c.tube("arm", side), {.from = a - 0.008 / AL, .to = a + 0.008 / AL, .rows = 1, .offset = raised(sl, 0.0012), .tear = false});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.04)), armCover(c.t.armL.m("wrist", -0.03))); },
  });

  registerPart({
    .id = "souwester",
    .slot = "hat",
    .filed = filed("steam machine europe | modern"),
    .label = "Sou'wester",
    .about = "An oilskin hat for foul weather: a round seamed crown and a brim turned up short at the front and let down long over the back of the neck, so that the rain runs off behind the collar: a fisherman, a lifeboatman, a pilot at the harbour mouth.",
    .walks = {"labourer", "traveller"},
    .channels = {{"main", {.label = "Oilskin", .color = "#d9a520", .kind = "leather"}}, {"band", {.label = "Lining", .color = "#3a3326"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.02, GAP = gapOf(c, t0);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -5});
      const double limp = c.ragged() ? 1 : 0;
      // short and turned up at the brow, long and falling at the nape
      const auto wave = [=](Vec3& p) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / 0.5, 0, 1), back = smoothstep(0.2, -0.9, p.z / r), fore = smoothstep(0.3, 1, p.z / r);
        p.z -= 0.85 * back * k * abs(p.z / r) + 0.18 * fore * k;
        p.y += k * (0.022 * fore - (0.05 + 0.012 * limp) * back * k);
      };
      brim(c, m, {.r1 = 1.42, .y = [](double r) { return -0.004 - 0.07 * (r - 1); }, .n = 6, .warp = wave, .sweat = "band", .cols = 40});
      const double T = 0.1;
      lathe(c.m("main"), {{1.02, -0.004}, {1.012, 0.03}, {0.96, 0.062}, {0.8, 0.086}, {0.5, T - 0.004}, {0, T}}, m, hd, {.cols = 36, .warp = [=](Vec3& p, double a) { p.y -= 0.007 * limp * smoothstep(0.6, 1, p.y / T) * (1 + sin(a * 2 + 1)); }});
      // the six seams of the crown
      for (int i = 0; i < 6; i++) {
        const double a = (i + 0.5) * TAU / 6;
        List<Vec3> pts;
        for (const auto& [r, y] : {V2{1.014, 0.03}, V2{0.962, 0.062}, V2{0.802, 0.086}, V2{0.5, T - 0.004}, V2{0.06, T}}) pts.push_back(Vec3(cos(a) * (r + 0.006), y + 0.001, sin(a) * (r + 0.006)).applyMatrix4(m));
        sweep(c.m("ink"), pts, 0.0012 * c.d.hs, hd, {.cols = 4});
      }
    },
  });

  registerPart({
    .id = "fringedshirt",
    .slot = "top",
    .filed = filed("medieval-steam americas frontier"),
    .label = "Fringed hide shirt",
    .about = "A long shirt of soft smoked hide to the thigh with long sleeves, a beaded band across the chest and the back, and fringes of cut thongs hanging from that band, round the arms and at the hem: a hunter or a rider of the wide grass.",
    .walks = {"traveller", "labourer", "guard", "townsfolk", "performer"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Hide", .color = "#bd9a68", .kind = "leather"}}, {"fringe", {.label = "Fringe", .color = "#8a683f", .kind = "leather"}}, {"trim", {.label = "Beaded bands", .color = "#2f6a7a"}}, {"bead", {.label = "Beads", .color = "#ece4cc", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.002;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.014);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      // a slit at the throat, laced with a thong
      strokes(c, "ink", t, O + 0.0005, {{neck(FRONT) - 0.01 / L, neck(FRONT) - 0.085 / L, FRONT, FRONT}}, {.width = 0.0022, .taper = false});
      for (int i = 0; i < 3; i++) strokes(c, "fringe", t, O + 0.001, {{neck(FRONT) - (0.022 + 0.022 * i) / L, neck(FRONT) - (0.03 + 0.022 * i) / L, FRONT - 0.07, FRONT + 0.07}}, {.width = 0.0022, .taper = false});
      // the band across the chest and the back, and the fringe that hangs from it
      const double yoke = t.m("chest", 0.07), W = 0.95;
      const int FC = 26;
      for (const double mid : {FRONT, BACK}) {
        const V2 th{mid - W, mid + W};
        c.loft("fringe", t, {.from = [=](double a) { return yoke - (0.026 + 0.05 * zig(a, mid - W, 2 * W, FC)) / L; }, .to = yoke - 0.008 / L, .cols = FC, .steps = 3, .theta = th, .offset = [=](double k) { return O + 0.0012 + 0.003 * (1 - k); }});
        c.loft("trim", t, {.from = yoke - 0.012 / L, .to = yoke + 0.012 / L, .cols = 20, .steps = 3, .theta = th, .offset = [=] { return O + 0.002; }, .lipStart = 0.003, .lipEnd = 0.003});
        if (!c.ragged()) rivets(c, "bead", t, yoke, about(mid, {-0.75, -0.45, -0.15, 0.15, 0.45, 0.75}), O + 0.0042, 0.0042);
      }
      for (const double a : {0.0, PI}) sinew(c, "ink", fit, waist + 0.03 / L, t.m("chest", -0.03), a, 5);
      torsoStrokes(c, "ink", proud(fit, 0.0004), {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.7}});
      torsoStrokes(c, "ink", proud(fit, 0.0004), {{t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.7}}, {}, BACK);
      bustLines(c, "ink", fit);
      // the skirt of the shirt, its edge cut into thongs: the fringe is the same hide a little longer, under it
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.2, .offset = O, .flare = 0.05, .pleats = 4, .pleatDepth = 0.008, .cols = 48, .bloom = 0.006});
      const HemFn cut = [&c](double th) { return (c.torn() ? 0.05 : 0.036) * zig(th, 0, TAU, 48); };
      // (it begins a finger above the edge: any higher and it came through the hide in a stride)
      skirt(c, "fringe", shape.with({.hem = shape.hem - 0.03, .offset = O - 0.0015, .hemFn = cut, .range = V2{(shape.top - shape.hem - 0.006) / (shape.top - shape.hem + 0.03), 1}}));
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {FRONT - 0.7, FRONT + 0.8, BACK - 0.6, BACK + 0.5}, {0.3, 0.85});
      const double wrist = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O, {.tight = 0.005, .slack = 0.008, .folds = 0.003});
      fittedSleeves(c, "main", wrist, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double ab = arm.m("bicep", 0.01);
        if (!(c.torn() && sgn > 0)) c.loft("fringe", tube, {.from = ab + 0.006 / AL, .to = [=](double a) { return ab + (0.024 + 0.045 * zig(a, 0, TAU, 24)) / AL; }, .cols = 24, .steps = 3, .offset = [=](double k, double th) { return sl(th, ab) + 0.0012 + 0.003 * k; }});
        c.loft("trim", tube, {.from = ab - 0.011 / AL, .to = ab + 0.011 / AL, .cols = 16, .steps = 3, .offset = [=](double, double th) { return sl(th, ab) + 0.002; }, .lipStart = 0.003, .lipEnd = 0.003});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.07)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });
}

/** The towns south of the great desert, and the riders in it. */
void bringSahel() {
  registerPart({
    .id = "widegown",
    .slot = "top",
    .filed = filed("medieval-machine africa mideast"),
    .label = "Wide embroidered gown",
    .about = "A very wide gown of stiff dyed cloth put on over the head, falling from the shoulders to the shins in deep folds, its open sides gathered over the arms like great sleeves, and the neck and breast worked with a broad panel of pale embroidery: a merchant, an elder or a guest of honour in the towns south of the great desert.",
    .walks = {"gentry", "learned", "townsfolk", "traveller", "performer"},
    .tags = {"outer", "skirted", "halfsleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#2f5d8a"}}, {"trim", {.label = "Embroidered panel", .color = "#ece2c0"}}, {"thread", {.label = "Stitching", .color = "#c9a03e"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004;
      const Line neck = neckline(c, 0.03);
      const double waist = t.m("waist", -0.03), chest = t.m("chest", 0.03), FULL = 0.055;
      // it hangs from the shoulders and the chest and does not go in at the waist
      const Fit fit = [=, hang = t.m("waist", 0.07)](double, double tt) { return O + FULL * smoothstep(chest, hang, tt); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, raised(fit));
      // the panel: round the neck and down the breast to a blunt point, stitched in rows that follow its edge
      const double PW = 0.36, p0 = neck(FRONT) - 0.2 / L;
      const auto edge = [=](double th, double inset) { return p0 + inset / L + (0.15 / L) * pow(min(1, abs(th - FRONT) / PW), 2.2); };
      const auto under = [=](double down) { return [=](double th) { return neck(th) - down / L; }; };
      c.loft("trim", t, {.from = [=](double th) { return edge(th, 0); }, .to = under(0.001), .rows = 12, .cols = 24, .theta = V2{FRONT - PW, FRONT + PW}, .offset = raised(fit, 0.0016), .lipStart = 0.003});
      c.loft("trim", t, {.from = under(0.03), .to = under(0.001), .cols = 30, .steps = 3, .theta = V2{FRONT + PW - 0.02, FRONT + TAU - PW + 0.02}, .offset = [=] { return O + 0.0016; }, .lipStart = 0.003});
      if (!c.ragged())
        for (const V2& row : {V2{0.018, 0.9}, V2{0.04, 0.72}})
          piping(c, "thread", t, [&](double f) { const double th = FRONT + PW * row[1] * (2 * f - 1); return V2{edge(th, row[0]), th}; }, proud(fit, 0.002), 0.0034, 18, 4);
      rivets(c, "thread", t, neck(FRONT) - 0.05 / L, {FRONT}, fit(FRONT, neck(FRONT) - 0.05 / L) + 0.004, 0.006);
      rivets(c, "thread", t, neck(FRONT) - 0.095 / L, {FRONT}, fit(FRONT, neck(FRONT) - 0.095 / L) + 0.004, 0.0048);
      torsoStrokes(c, "ink", proud(fit, 0.0004), {{t.m("waist", 0.08), t.m("waist", 0.02), 1.4, 0.8}});
      strokes(c, "ink", t, fit, {{waist + 0.02 / L, t.m("shoulder", -0.05), BACK, BACK}}, {.width = 0.0016, .taper = false});
      // far more cloth than the body needs: it stands off in deep folds all the way down
      const SkirtOpts shape = ownThigh({
        .top = t.sOf(t.m("waist", 0.045)),
        .hem = 0.3,
        .offset = O + FULL + 0.002,
        .flare = 0.26,
        .pleats = 7,
        .pleatDepth = 0.03,
        .hemFn = c.torn() ? HemFn([](double th) { return 0.05 * noise1(th * 4); }) : HemFn(),
        .rows = 16,
        .cols = 56,
        .lip = 0,
        .bloom = 0.008,
        .clear = 0.034,
        .seat = 0.09,
      });
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.15, 0.94});
      if (!c.ragged()) skirtLines(c, "thread", shape, {FRONT - 1.3, FRONT - 0.65, FRONT, FRONT + 0.65, FRONT + 1.3, BACK - 1.1, BACK - 0.4, BACK + 0.4, BACK + 1.1}, {0.955, 0.975}, 0.004);
      // the sides, gathered over the arms as far as the elbow
      const double end = arm.m("elbow", 0.035);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.01, .slack = 0.03, .folds = 0.009});
      fittedSleeves(c, "main", end, sl, {.lip = 0.008, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        // (it opens out of the sleeve below the round of the shoulder: from under its cloth, so that it has no edge there)
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", 0.085);
        const auto bell = [=](double k, double th) { return sl(th, lerp(a0, end, k)) - 0.002 + 0.006 * smoothstep(0, 0.2, k) + 0.04 * k * k + 0.005 * sin(th * 5 + 1) * k; };
        c.loft("main", tube, {.from = a0, .to = end + 0.02 / AL, .rows = 10, .cols = 20, .offset = bell, .lipEnd = 0.008});
        if (!c.ragged()) c.loft("thread", tube, {.from = lerp(a0, end, 0.88), .to = lerp(a0, end, 0.94), .cols = 20, .steps = 2, .offset = [=](double k, double th) { return bell(0.88 + 0.06 * k, th) + 0.0016; }});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.05)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", 0.035))); },
  });

  registerPart({
    .id = "headwrap",
    .slot = "hat",
    .filed = filed("medieval-machine africa"),
    .label = "Head wrap",
    .about = "A length of bright printed cloth wound high round the head and tucked in on itself, its two ends tied in a broad knot above the brow: a market woman, a matriarch, anyone in her best on a feast day.",
    .walks = {"townsfolk", "gentry", "labourer", "performer", "traveller"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Cloth", .color = "#c9772a"}}, {"trim", {.label = "Printed bands", .color = "#2f6a5a"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.66, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.07);
      const Skin& hd = c.rigid(Head);
      const double from = line - 0.06, T1 = lerp(from, 1, 0.9), LAP = 0.006 * hs;
      const int N = 3;
      const auto kOf = [=](double t) { return clamp((t - from) / (T1 - from), 0, 1); };
      // three broad turns, each higher at the back than at the brow, standing further off the head as they climb
      const auto lean = [](double th) { return 0.7 * near(th, BACK, 2.2); };
      const auto roll = [=](double t) { return hs * (0.012 + 0.04 * pow(kOf(t), 0.9)); };
      const auto off = [=](double th, double t) { return g + roll(t) + LAP * saw(kOf(t) * N + lean(th)); };
      c.loft("main", "head", {.from = from, .to = T1, .rows = 30, .cols = 44, .offset = [=](double, double th, double t) { return off(th, t); }, .lipStart = 0.01});
      dome(c, "main", T1 - 0.015, [=](double k) { return g + roll(T1) - 0.012 * hs * k; }, {}, 28, 6);
      // the print: a band along the edge of each turn
      for (int i = 1; i <= N; i++) {
        const auto tOf = [=](double th) { return from + ((T1 - from) * (i - lean(th) - 0.12)) / N; };
        piping(c, "trim", "head", [=](double f) { return V2{clamp(tOf(f * TAU), from + 0.01, T1 - 0.01), f * TAU}; }, [=](double th, double t) { return off(th, t) + 0.0005; }, 0.0042 * hs, 40, 4);
      }
      // the knot above the brow, and the two ends standing out of it
      const double tb = lerp(from, T1, 0.62);
      const Pt b = onHead(c, tb, FRONT, (off(FRONT, tb) + 0.004) / hs);
      ball(c.m("main"), hair::stand(b.p, b.n, {0.024 * hs, 0.012 * hs, 0.018 * hs}, Y), hd, {.rows = 5, .cols = 8});
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const auto at = [&](double x, double y, double z) { return b.p.clone().add(Vec3(s * x * hs, y * hs, z * hs)); };
        sweep(c.m("main"), {at(0.008, 0.002, 0.004), at(0.04, 0.03, 0.006), at(0.07, c.ragged() ? 0.03 : 0.062, -0.006)}, [=](double f) { return Girth(0.005 * hs, (0.014 + 0.02 * f) * hs); }, hd, {.cols = 6, .caps = true, .up = Z});
      }
    },
  });

  registerPart({
    .id = "veilturban",
    .slot = "hat",
    .filed = filed("medieval-machine mideast africa"),
    .label = "Veiled turban",
    .about = "A long cloth of deep-dyed cotton wound many times round the head, then drawn across the nose and mouth and under the chin so that only the eyes show, falling to the shoulders behind with its end left hanging on the chest: riders and caravan guards of the deep desert, against the sun and the blown sand.",
    .walks = {"traveller", "guard", "rogue", "labourer"},
    .channels = {{"main", {.label = "Cloth", .color = "#27406b"}}, {"trim", {.label = "Edges", .color = "#182a48"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004;
      const double BROW = 0.6, TOP = 0.9, CHEEK = 0.42, W = 1.15;
      // the turns round the brow: four rolls, crossing a little higher on one side
      const auto wave = [](double th) { return 0.5 * sin(th - FRONT + 0.6); };
      const auto wound = [=](double th, double t) {
        const double k = clamp((t - BROW) / (TOP - BROW), 0, 1);
        return g + 0.004 + hs * (0.01 + 0.016 * sin(PI * pow(k, 0.7))) + 0.006 * hs * saw(k * 4 + wave(th));
      };
      c.loft("main", "head", {.from = BROW, .to = TOP, .rows = 28, .cols = 44, .offset = [=](double, double th, double t) { return wound(th, t); }, .lipStart = 0.01});
      dome(c, "main", TOP - 0.02, g + 0.006, {}, 28, 6);
      List<Stroke> list;
      for (int i = 1; i < 4; i++)
        for (int j = 0; j < 12; j++) {
          const double a0 = (j / 12.0) * TAU, a1 = ((j + 1) / 12.0) * TAU;
          const auto tOf = [&](double th) { return BROW + ((TOP - BROW) * (i - wave(th))) / 4; };
          list.push_back({tOf(a0) - 0.002, tOf(a1) - 0.002, a0, a1});
        }
      strokes(c, "ink", "head", [=](double th, double t) { return wound(th, t) + 0.001; }, list, {.width = 0.0016 * hs, .taper = false, .n = 4});
      // from under the turns the cloth falls past the ears and the nape to the shoulders
      const double rest = c.d.shoulderY + (c.torn() ? 0.06 : 0.02);
      const bool ragged = c.ragged();
      curtain(c, "main", {
        .a0 = (W - 0.14) / DEG,
        .top = BROW + 0.03,
        .bottom = [=](double a) { return rest + 0.03 * smoothstep(95, 60, a) - 0.045 * smoothstep(120, 180, a) + (ragged ? 0.008 * noise1(a * 0.21) : 0); },
        .gap = [=](double a) { return g / hs + 0.001 + 0.022 * smoothstep(60, 110, a) * (1 - 0.6 * smoothstep(135, 180, a)) + 0.004 * abs(cos((180 - a) * DEG * 4.5)); },
        .thick = 0.004,
        .gapTop = g / hs,
        .join = 0.42,
        .hang = 0.3,
        .rows = 12,
        .cols = 44,
      });
      // and the veil: across the nose and the mouth, up to under the eyes
      const auto face = [=](double th) { return g + 0.001 + 0.02 * hs * pow(near(th, FRONT, 0.75), 1.6); };
      const auto top = [=](double th) { return CHEEK + 0.06 * (1 - near(th, FRONT, 0.9)); };
      c.loft("main", "head", {.from = 0.0, .to = top, .rows = 10, .cols = 22, .theta = V2{FRONT - W - 0.1, FRONT + W + 0.1}, .offset = [=](double k, double th) { return face(th) * (0.6 + 0.4 * sin(PI * min(1, k * 1.4) * 0.5)); }, .lipEnd = 0.004});
      piping(c, "trim", "head", [=](double f) { const double th = FRONT - W + 2 * W * f; return V2{top(th), th}; }, [=](double th) { return face(th) + 0.0012; }, 0.0032 * hs, 20, 4);
      if (ragged) return;
      // the end of the cloth, left hanging from the jaw onto the chest
      const Vec3 e = onHead(c, 0.08, FRONT + 0.75, (g + 0.01) / hs).p;
      const List<Vec3> tip = each(6, [&](int i) {
        const double f = i / 5.0;
        return e.clone().add(Vec3(-0.012 * hs * f, -0.17 * hs * f, 0.02 * hs * sin(f * 2.2)));
      });
      sweep(c.m("main"), tip, [=](double f) { return Girth(0.0035 * hs, (0.02 + 0.012 * f) * hs); }, [&](const Vec3& p) { return hangSkin(c, p.y); }, {.cols = 6, .caps = true, .up = Z});
    },
  });
}

/** Robes and jackets of rank, and what goes with them. */
void bringRobesOfRank() {
  registerPart({
    .id = "crossrobe",
    .slot = "top",
    .filed = filed("ancient medieval-sail eastasia"),
    .label = "Cross-collared robe",
    .about = "A robe to the ankle that crosses left over right under a broad collar band, with an under-robe showing at the throat, sleeves so wide that their mouths hang to the knee, a broad sash and two ribbons falling from it down the front. An official at court, a scholar of the old books, a priest at an altar.",
    .walks = {"gentry", "learned", "townsfolk"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Robe", .color = "#7a2f2a", .kind = "cloth"}}, {"trim", {.label = "Collar band, cuffs & hem", .color = "#1f1a1c", .kind = "cloth"}}, {"under", {.label = "Under-robe", .color = "#ece4d0", .kind = "cloth"}}, {"sash", {.label = "Sash & ribbons", .color = "#c9a44a", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.003;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.035);
      const Line neck = vneck(c, 0.13, 0.56), inner = vneck(c, 0.085, 0.46);
      underBriefs(c, "main");
      bodice(c, "under", neck(FRONT) - 0.03 / L, inner, O - 0.007, V2{FRONT - 0.5, FRONT + 0.5}, 12, 12);
      collarTrim(c, "under", inner, O - 0.006, 0.02);
      bodice(c, "main", waist, neck, O, {}, 30);
      // the collar band runs on past the V and across to the sash: left over right
      const double wrap = FRONT + 0.62, v0 = neck(FRONT) - 0.012 / L;
      // (in big triangles a cord is lost: there the band stands up round the neck, and goes on down as broad as it is)
      if (c.facet) {
        const auto across = [=](double th) { return lerp(v0, waist + 0.02 / L, (th - FRONT) / 0.62); };
        c.loft("trim", "torso", {.from = [=](double th) { return neck(th) - 0.03 / L; }, .to = [=](double th) { return neck(th) + 0.036 / L; }, .steps = 4.0, .offset = [=](double k) { return O + 0.002 + 0.015 * k; }, .lipEnd = 0.006});
        c.loft("trim", "torso", {.from = [=](double th) { return clamp(across(th) - 0.1 / L, waist, neck(th) - 0.03 / L); }, .to = [=](double th) { return clamp(across(th) + 0.1 / L, waist, neck(th) - 0.01 / L); }, .cols = 12, .steps = 12.0, .theta = V2{FRONT - 0.2, wrap + 0.2}, .offset = [=](double k) { return O + 0.003 + 0.004 * sin(PI * k); }});
      } else {
        collarTrim(c, "trim", neck, O, 0.032);
        piping(c, "trim", t, [=](double f) { return V2{lerp(v0, waist + 0.02 / L, f), lerp(FRONT + 0.02, wrap, f)}; }, O + 0.0008, 0.0085, 10, 6);
      }
      strokes(c, "ink", t, fit, {{waist + 0.03 / L, t.m("shoulder", -0.02), BACK, BACK}}, {.width = 0.0018, .taper = false});
      strokes(c, "ink", t, fit, {{t.m("waist", 0.11), t.m("waist", 0.045), FRONT - 0.9, FRONT - 0.25}, {t.m("chest", 0.06), t.m("chest", 0.02), BACK - 0.9, BACK - 0.4}}, {.width = 0.0026});
      // the skirt, to the ankle in deep folds (to the shin once it is torn), its edge on down from the wrap
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.56 : 0.82), .offset = O, .flare = c.facet ? 0.13 : 0.085, .pleats = c.facet ? 14.0 : 7.0, .pleatDepth = c.facet ? 0.024 : 0.014, .cols = 52, .bloom = 0.012});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.93, 1}, .extra = 0.0028}));
      // (and there the band ends at the sash: from there to the hem it would be a stripe beside folds that are none)
      if (!c.facet) skirt(c, "trim", shape.with({.theta = V2{wrap - 0.045, wrap + 0.045}, .cols = 2, .range = V2{0, c.ragged() ? 1 : 0.93}, .extra = 0.0026, .lip = 0}));
      skirtLines(c, "ink", shape, {0, PI, BACK - 0.5, BACK + 0.5, FRONT - 0.5}, {0.12, 0.92}, 0.007);
      // the sash, and two ribbons that fall from it down the front (one of them lost from a torn robe)
      const double s0 = t.m("waist", -0.06), s1 = t.m("waist", 0.03), sm = lerp(s0, s1, 0.5);
      if (c.facet) woundSash(c, shape, s0, s1, O);
      else {
        band(c, "sash", t, s0, s1, O + 0.0005, 0.007);
        strokes(c, "ink", t, O + 0.0077, {{sm, sm, FRONT - 1.3, FRONT + 1.3}, {sm, sm, BACK - 1.2, BACK + 1.2}}, {.width = 0.0016, .taper = false, .n = 12});
        for (const double s : {1, -1}) {
          if (c.torn() && s < 0) continue;
          skirt(c, "sash", shape.with({.theta = V2{FRONT + s * 0.06 - 0.04, FRONT + s * 0.06 + 0.04}, .cols = 2, .range = V2{0, s > 0 ? 0.5 : 0.42}, .extra = 0.005}));
        }
      }
      // sleeves that open to a mouth as deep as the forearm is long, hanging below the wrist
      const double end = arm.m("wrist", -0.02), b0 = arm.m("shoulder", 0.07);
      const double droop = c.facet ? 0.13 : 0.19;
      const Fit wide = [=](double th, double tt) {
        const double k = pow(smoothstep(b0, end, tt), 0.8);
        return O - 0.006 + 0.016 * k + droop * k * k * pow(near(th, 250 * DEG, 1.2), 1.3);
      };
      fittedSleeves(c, "main", end, wide, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) c.loft("trim", tube, {.from = end - 0.04 / AL, .to = end + 0.002 / AL, .steps = 3, .offset = [=](double, double th, double tt) { return wide(th, min(tt, end)) + 0.003; }});
        strokes(c, "ink", tube, wide, {{arm.m("shoulder", 0.016), arm.m("shoulder", 0.016), 0, TAU}}, {.width = 0.002, .taper = false, .n = 16});
        strokes(c, "ink", tube, wide, {{arm.m("bicep", 0.0), end - 0.06 / AL, 232 * DEG, 250 * DEG}, {arm.m("elbow", -0.02), end - 0.05 / AL, 300 * DEG, 280 * DEG}, {arm.m("bicep", 0.03), arm.m("elbow", 0.07), 185 * DEG, 205 * DEG}}, {.width = 0.003});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.11)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "haori",
    .slot = "top",
    .filed = filed("medieval-steam eastasia"),
    .label = "Open over-jacket",
    .about = "A loose jacket to the thigh worn open over a wrapped robe and its sash, the two front bands hanging straight and held across the chest by a pair of tied cords, with deep square sleeves and a round badge between the shoulders: a merchant, the master of a school, a man of rank out of his armour.",
    .walks = {"gentry", "learned", "townsfolk", "performer"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Jacket", .color = "#2b3038"}}, {"trim", {.label = "Front bands", .color = "#1c2026"}}, {"under", {.label = "Robe beneath", .color = "#8a94a0"}}, {"sash", {.label = "Sash", .color = "#6a2a32"}}, {"cord", {.label = "Ties & badge", .color = "#e6dcc0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, U = O - 0.004;
      const double GAP = 0.24;
      const V2 open{FRONT + GAP, FRONT + TAU - GAP};
      const double waist = t.m("waist", -0.035), nk = t.m("neckBase", -0.004);
      const Line neck = [=] { return nk; };
      underBriefs(c, "under");
      // the robe beneath, as much of it as the open front shows: wrapped left over right, a sash round it
      const Line inner = vneck(c, 0.1, 0.5);
      const double W = GAP + 0.3;
      bodice(c, "under", waist, inner, U, V2{FRONT - W, FRONT + W}, 24, 16);
      collarTrim(c, "under", inner, U - 0.001, 0.02);
      strokes(c, "ink", t, U + 0.0008, {{inner(FRONT) - 0.01 / L, waist + 0.04 / L, FRONT + 0.02, FRONT + 0.2}}, {.width = 0.0016, .taper = false, .n = 8});
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.12 : 0.2), .offset = O, .flare = 0.04, .pleats = 0, .hemFn = frayed(c, 0.02, 3.5), .rows = 14, .cols = 44, .stiff = 0.12, .bloom = 0.01});
      skirt(c, "under", shape.with({.theta = V2{FRONT - W, FRONT + W}, .cols = 14, .extra = U - O}));
      c.loft("sash", t, {.from = t.m("waist", -0.05), .to = t.m("waist", 0.03), .cols = 10, .steps = 4, .theta = V2{FRONT - GAP - 0.1, FRONT + GAP + 0.1}, .offset = [=](double k) { return U + 0.0006 + 0.003 * sqrt(max(0, sin(PI * k))); }});
      // the jacket: nothing shuts it, so the body and the skirt both stop short of the front
      bodice(c, "main", waist, neck, O, open, 30);
      skirt(c, "main", shape.with({.theta = open}));
      // the band that runs up one front, round the neck and down the other
      for (const double s : {1, -1}) {
        const double e = FRONT + s * (GAP + 0.045);
        ridge(c, "trim", t, waist, nk, e, 0.05, O + 0.0006, 0.003, 30);
        skirt(c, "trim", shape.with({.theta = V2{e - 0.05, e + 0.05}, .cols = 2, .extra = 0.0028, .lip = 0}));
      }
      c.loft("trim", t, {.from = nk - 0.03 / L, .to = nk + 0.006 / L, .cols = 30, .steps = 4, .theta = open, .offset = [=](double k) { return O + 0.001 + 0.004 * sin(PI * k); }, .lipEnd = 0.004});
      // the two cords, tied in the middle, their ends hanging
      const double tie = t.m("chest", -0.035);
      for (const double s : {1, -1}) piping(c, "cord", t, [=](double f) { return V2{tie - (0.012 * sin(PI * f * 0.5)) / L, FRONT + s * (GAP + 0.02) * (1 - f)}; }, O + 0.0036, 0.0026, 6, 5);
      rivets(c, "cord", t, tie - 0.012 / L, {FRONT}, O + 0.004, 0.009);
      if (!c.torn())
        for (const double s : {1, -1}) piping(c, "cord", t, [=](double f) { return V2{tie - (0.016 + 0.05 * f) / L, FRONT + s * 0.03 * f}; }, O + 0.004, [](double f) { return f > 0.75 ? 0.0046 : 0.0024; }, 5, 5);
      // the badge between the shoulders, and the seam down the back
      rivets(c, "cord", t, t.m("chest", 0.075), {BACK}, O + 0.0006, 0.024);
      strokes(c, "ink", t, O + 0.0005, {{waist + 0.02 / L, t.m("chest", 0.03), BACK, BACK}}, {.width = 0.0016, .taper = false});
      skirtLines(c, "ink", shape, {0, PI, BACK}, {0.1, 0.9}, 0.006);
      // sleeves that hang square below the forearm
      const double end = arm.m("wrist", -0.06), b0 = arm.m("shoulder", 0.07);
      const Fit wide = [=](double th, double tt) {
        const double k = pow(smoothstep(b0, end, tt), 0.7);
        return O - 0.006 + 0.014 * k + 0.075 * k * pow(near(th, 250 * DEG, 1.3), 1.2);
      };
      fittedSleeves(c, "main", end, wide, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        strokes(c, "ink", tube, wide, {{arm.m("shoulder", 0.016), arm.m("shoulder", 0.016), 0, TAU}}, {.width = 0.002, .taper = false, .n = 16});
        strokes(c, "ink", tube, wide, {{arm.m("bicep", 0.0), end - 0.05 / AL, 232 * DEG, 248 * DEG}, {arm.m("elbow", -0.02), end - 0.045 / AL, 300 * DEG, 285 * DEG}, {arm.m("bicep", 0.03), arm.m("elbow", 0.07), 185 * DEG, 205 * DEG}}, {.width = 0.003});
        if (!c.ragged()) rivets(c, "cord", tube, arm.m("bicep", 0.02), {180 * DEG}, proud(wide, 0.0006), 0.011);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.06))); },
  });

  registerPart({
    .id = "wrapper",
    .slot = "bottom",
    .filed = filed("ancient medieval-modern africa"),
    .label = "Printed wrapper",
    .about = "Two yards of wax-printed cloth wrapped round the hips to the calf and tucked in on itself at the side, its print in big blocks of a second colour between plain borders: a market woman, a farmer on a feast day, a dancer.",
    .walks = {"townsfolk", "labourer", "performer", "traveller"},
    .channels = {{"main", {.label = "Cloth", .color = "#1f4f8a"}}, {"trim", {.label = "Print", .color = "#e8a02a"}}, {"edge", {.label = "Borders", .color = "#f0e4c0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.bottom + 0.002;
      underBriefs(c, "main");
      const double top = t.m("belt", 0.05), SIDE = 0.35;
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.5 : 0.3, .offset = O, .flare = 0.03, .pleats = 0, .hemFn = frayed(c, 0.03, 3), .cols = 48});
      skirt(c, "main", shape);
      // the print: two rows of blocks, each row set off from the other, and a small one between
      const int N = 6;
      for (int i = 0; i < N; i++) {
        const double a = (double(i) / N) * TAU + 0.2, b = a + TAU / N / 2;
        skirt(c, "trim", shape.with({.theta = V2{a, a + 0.5}, .cols = 5, .range = V2{0.14, 0.4}, .extra = 0.0012, .lip = 0}));
        skirt(c, "trim", shape.with({.theta = V2{b, b + 0.5}, .cols = 5, .range = V2{0.52, 0.78}, .extra = 0.0012, .lip = 0}));
        skirt(c, "edge", shape.with({.theta = V2{a + 0.17, a + 0.33}, .cols = 2, .range = V2{0.22, 0.32}, .extra = 0.0022, .lip = 0}));
        skirt(c, "edge", shape.with({.theta = V2{b + 0.17, b + 0.33}, .cols = 2, .range = V2{0.6, 0.7}, .extra = 0.0022, .lip = 0}));
      }
      skirt(c, "edge", shape.with({.range = V2{0.44, 0.48}, .extra = 0.0012, .lip = 0}));
      if (!c.ragged()) skirt(c, "edge", shape.with({.range = V2{0.88, 0.97}, .extra = 0.0012, .lip = 0}));
      // the free end, lapped over on the left hip, with its own border down the edge
      skirt(c, "main", shape.with({.theta = V2{SIDE, SIDE + 0.55}, .cols = 6, .extra = 0.004, .lip = 0.003}));
      skirt(c, "edge", shape.with({.theta = V2{SIDE, SIDE + 0.07}, .cols = 2, .extra = 0.0052, .lip = 0}));
      skirtLines(c, "ink", shape, {SIDE + 0.55}, {0.02, 1}, 0.012);
      skirtLines(c, "ink", shape, {FRONT + 0.5, BACK - 0.3, BACK + 0.8}, {0.15, 0.85});
      // rolled over at the waist, and the corner tucked in where it laps
      band(c, "main", t, top - 0.04 / L, top + 0.004 / L, O + 0.002, 0.008);
      strokes(c, "ink", t, O + 0.0102, {{top - 0.018 / L, top - 0.018 / L, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 40});
      rivets(c, "main", t, top - 0.02 / L, {SIDE + 0.1}, O + 0.009, 0.016);
    },
    .covers = underBriefsCovers,
  });
}

const BootSpec& MOCCASINS() {
  static const BootSpec s{.off = 0.0062, .top = 0.024, .shaftOff = [](double k) { return SHAFT + 0.0012 * (1 - k); }, .throat = 0.03, .sole = 0.003, .margin = 0.0006, .crisp = 0.6, .toe = Toe::Round};
  return s;
}
const BootSpec& CLOTHSHOES() {
  static const BootSpec s{.off = 0.006, .top = 0.02, .topFn = [](double th) { return -0.01 * near(th, FRONT, 1.2); }, .shaftOff = [](double k) { return SHAFT - 0.001 + 0.001 * (1 - k); }, .throat = 0.05, .sole = 0.016, .margin = 0.005, .crisp = 0.5, .toe = Toe::Round};
  return s;
}
const BootSpec& TABI() {
  static const BootSpec s{.off = 0.0044, .top = 0.072, .fit = SHAFT, .throat = 0.03, .sole = 0.0125, .margin = 0.004, .crisp = 0.36, .toe = Toe::Round};
  return s;
}

void bringShoes() {
  registerPart({
    .id = "moccasins",
    .slot = "boots",
    .filed = filed("prehistoric | medieval-steam americas frontier"),
    .label = "Moccasins",
    .about = "Soft shoes of one piece of hide with no hard sole: the hide is gathered up round the foot into a puckered seam that runs round the top of the toes, a cuff is folded down at the ankle under a thong, and a few beads are sewn on the instep (none on one of a torn pair). Woodland and plain, hunters and camp.",
    .walks = {"traveller", "labourer", "townsfolk", "rogue"},
    .channels = {{"main", {.label = "Hide", .color = "#b08a5a", .kind = "leather"}}, {"cuff", {.label = "Cuff", .color = "#c9a878", .kind = "leather"}}, {"seam", {.label = "Seam & thong", .color = "#5a3f28", .kind = "leather"}}, {"beads", {.label = "Beads", .color = "#2f7a9a", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const double top = MOCCASINS().top;
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, MOCCASINS());
        upper(sh, "main");
        sole(sh, "main");
        shaft(sh, "main");
        // the gathered seam round the toes, from one side of the instep to the other
        seam(sh, "seam", [&](double f) { return V2{sh.fz(0.098 + 0.056 * sin(PI * f)), (90 + lerp(-64, 64, f)) * DEG}; }, 0.0008, 0.002, 16);
        shaftBand(sh, "cuff", top - 0.022, top + 0.003, 0.0012, 0.0034, {.steps = 4});
        shaftBand(sh, "seam", top - 0.029, top - 0.023, 0.0016, 0.0016, {.steps = 3});
        if (c.torn() && sgn > 0) return;
        for (const auto& [z, w] : {V2{0.106, 0.009}, V2{0.122, 0.006}, V2{0.136, 0}}) {
          const LaceRow row = footRow(sh, z * sh.ft, w, 0.0012);
          stud(c.m("beads"), row.a, row.n, 0.0036 * sh.ft, row.skin);
          if (w > 0) stud(c.m("beads"), row.b, row.n, 0.0036 * sh.ft, row.skin);
        }
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, MOCCASINS()); },
  });

  registerPart({
    .id = "strawsandals",
    .slot = "boots",
    .filed = filed("medieval-steam eastasia"),
    .label = "Straw sandals over split-toed socks",
    .about = "Socks of white cotton with a stall of its own for the great toe, hooked shut at the heel, and over them sandals plaited of rice straw whose cords go through between the toes, along the foot and twice round the ankle: worn out in three days, and a copper buys the next pair.",
    .walks = {"traveller", "labourer", "guard", "townsfolk", "rogue", "performer", "learned", "gentry"},
    .channels = {{"main", {.label = "Socks", .color = "#ece6d8"}}, {"sole", {.label = "Straw sole", .color = "#c9ab68", .kind = "straw"}}, {"cord", {.label = "Straw cords", .color = "#b08f4e", .kind = "straw"}}, {"ink", {.label = "Split & hooks", .color = INK.color, .kind = INK.kind}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, TABI());
        const double toe = sgn > 0 ? 180 - 62 : 62, k = sh.ft;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "cord", 0.0042);
        shaft(sh, "main");
        collar(sh, "main", 0.0024, 0.0004);
        // the split, from the tip back to where the cord goes in
        seam(sh, "ink", [&](double f) { return V2{sh.fz(lerp(0.162, 0.122, f)), toe * DEG}; }, 0.0003, 0.0022, 8);
        shaftSeam(sh, "ink", [](double f) { return V2{lerp(0.022, 0.07, f), BACK + 0.4}; }, 0.0006, 0.0016, 8);
        if (!c.ragged())
          for (const double h : {0.026, 0.06}) shaftSeam(sh, "ink", [=](double f) { return V2{h, BACK + lerp(0.26, 0.54, f)}; }, 0.0012, 0.0019, 4);
        seam(sh, "cord", [&](double f) { return V2{sh.fz(lerp(0.124, 0.078, f)), lerp(toe, 90, pow(f, 1.3)) * DEG}; }, 0.0036, 0.0045 * k, 12);
        for (const V2& z : {V2{0.096, 0.062}, V2{0.08, 0.03}})
          if (!(c.torn() && z[1] > 0.03 && sgn > 0)) seam(sh, "cord", [&](double f) { return V2{sh.fz(lerp(z[0], z[1], abs(2 * f - 1))), lerp(3, 177, f) * DEG}; }, 0.0036, 0.0044 * k, 22);
        if (c.torn()) return;
        for (const double h : {0.03, 0.045}) shaftSeam(sh, "cord", [=](double f) { return V2{h + 0.004 * cos(f * TAU), f * TAU}; }, 0.0022, 0.0038, 26);
        for (const double x : {-0.16, 0.16}) shaftSeam(sh, "cord", [=](double f) { return V2{lerp(0.04, 0.018, f), FRONT + x * f * 1.9}; }, 0.0056, 0.0034, 5);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, TABI()); },
  });

  registerPart({
    .id = "clothshoes",
    .slot = "boots",
    .filed = filed("medieval-modern eastasia"),
    .label = "Cloth shoes",
    .about = "Low slip-on shoes of dark cloth on a thick pale sole, cut low over the instep and bound round the opening: light, quiet and cheap, for the street, the workshop and the training yard.",
    .walks = {"townsfolk", "labourer", "learned", "performer", "rogue"},
    .channels = {{"main", {.label = "Cloth", .color = "#1c1b20"}}, {"sole", {.label = "Sole", .color = "#e6dfcc", .kind = "cloth"}}, {"trim", {.label = "Binding", .color = "#2e2c34"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, CLOTHSHOES());
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole", 0.0022);
        shaft(sh, "main");
        collar(sh, "trim", 0.0028, 0.0004);
        if (!c.torn()) seam(sh, "trim", [&](double f) { return V2{sh.fz(lerp(0.075, 0.13, f)), 90 * DEG}; }, 0.0005, 0.0014, 6);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, CLOTHSHOES()); },
  });
}

void bringSashAndMask() {
  registerPart({
    .id = "obi",
    .slot = "belt",
    .filed = filed("medieval-machine eastasia"),
    .label = "Broad sash with a bow",
    .about = "A stiff sash a hand and a half broad, wound high round the waist over a robe and tied at the back in a flat bow: a pad for the knot, a wing to each side and two ends hanging under it. A thin cord is tied over its middle to hold it (lost from a ragged one; a torn one has lost a wing of the bow as well).",
    .walks = {"gentry", "townsfolk", "performer", "learned"},
    .channels = {{"main", {.label = "Sash", .color = "#8a2f3a", .kind = "cloth"}}, {"bow", {.label = "Bow", .color = "#a8404a", .kind = "cloth"}}, {"cord", {.label = "Cord", .color = "#e0c060", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.15, .width = 0.13, .thick = 0.0055, .extra = 0.002});
      // the folds of it, one near each edge
      for (const double dy : {0.045, -0.045}) sweep(c.m("ink"), each(41, [&](int i) { return at((i / 40.0) * TAU, 0.0006, dy).p; }), 0.0011, hipSkin(c, at(0, 0, dy).p), {.cols = 3});
      if (!c.ragged()) {
        sweep(c.m("cord"), each(40, [&](int i) { return at((i / 40.0) * TAU, 0.003, 0).p; }), 0.0075, hipSkin(c, at(0, 0, 0).p), {.closed = true, .cols = 5});
        const Pt k = at(FRONT, 0.004, 0);
        ball(c.m("cord"), facing(k.p, k.n, {0.02, 0.014, 0.012}), hipSkin(c, k.p), {.rows = 4, .cols = 8});
      }
      // the bow on the back: a loop of the sash to each side, wider toward its end, two short ends under them and a band drawn round the middle
      const Pt b = at(BACK, 0.004, 0.012);
      const Skin sk = hipSkin(c, b.p);
      const Vec3 side = Vec3().crossVectors(Y, b.n).normalize();
      const auto P = [&](double x, double y, double out) { return b.p.clone().addScaledVector(side, x).addScaledVector(b.n, out - 1.1 * x * x).addScaledVector(Y, y); };
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        List<Vec3> end;
        for (const double f : {0.0, 0.35, 0.7, 1.0}) end.push_back(P(s * (0.012 + 0.03 * f), -0.03 - 0.1 * f, 0.01 + 0.006 * f));
        sweep(c.m("bow"), end, [](double f) { return Girth(0.0035, 0.016 + 0.014 * f); }, sk, {.cols = 6, .caps = true, .up = b.n});
        const List<Vec3> wing = each(15, [&](int i) {
          const double a = (i / 14.0) * PI, k = sin(a);
          return P(s * (0.012 + 0.108 * pow(k, 0.7)), 0.006 * k, 0.014 + 0.017 * cos(a));
        });
        sweep(c.m("bow"), wing, [](double f) { return Girth(lerp(0.026, 0.05, pow(sin(PI * f), 0.8)), 0.003); }, sk, {.cols = 8});
        // drawn in at the knot, it creases
        for (const double y : {-0.4, 0.1, 0.5}) {
          List<Vec3> crease;
          for (const double f : {0.1, 0.35, 0.6}) crease.push_back(P(s * (0.03 + 0.07 * f), y * lerp(0.034, 0.05, f), 0.0325 - 0.004 * f));
          sweep(c.m("ink"), crease, [](double f) { return 0.001 * (1 - 0.7 * f); }, sk, {.cols = 3});
        }
      }
      ball(c.m("bow"), facing(P(0, 0, 0.016), b.n, {0.022, 0.044, 0.026}), sk, {.rows = 8, .cols = 14});
    },
  });

  registerPart({
    .id = "faceguard",
    .slot = "mask",
    .filed = filed("medieval-sail eastasia"),
    .label = "War mask",
    .about = "A half-mask of lacquered iron from the bridge of the nose to under the chin, worked into a scowling face: a nose of its own, deep lines down the cheeks, a mouth open on a row of gilt teeth, and red cords that tie it round the head. It keeps a blade off the face and puts another man's face on its wearer. A torn one has lost its teeth.",
    .walks = {"guard"},
    .tags = {"rigid"},
    .channels = {{"main", {.label = "Lacquer", .color = "#7a1f1c", .kind = "metal"}}, {"mouth", {.label = "Mouth", .color = "#1c0f0e", .kind = "plastic"}}, {"teeth", {.label = "Teeth", .color = "#d9b04a", .kind = "metal"}}, {"strap", {.label = "Cords", .color = "#b5302a", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs, tn = head.m("nose"), tm = head.m("mouth");
      const Ease shell = muzzle(c, 0.0055 * hs, 0.006);
      // from under the chin to the bridge of the nose, cut away under the cheekbones
      c.loft("main", head, {.from = 0.03, .to = [=](double th) { return tn + 0.08 - 0.075 * smoothstep(20, 68, fromFront(th)); }, .cols = 34, .steps = 9, .theta = V2{FRONT - 1.45, FRONT + 1.45}, .offset = raised(shell), .lipStart = 0.005, .lipEnd = 0.005});
      // the nose, the mouth and what is in it
      panel(c, "main", head, tn - 0.035, tn + 0.07, FRONT - 0.13, FRONT + 0.13, shell, {.thick = 0.007 * hs, .bevel = 0.006, .rows = 8, .cols = 4});
      panel(c, "mouth", head, tm - 0.012, tm + 0.034, FRONT - 0.36, FRONT + 0.36, shell, {.thick = 0.0016 * hs, .bevel = 0.004, .cols = 8});
      if (!c.torn())
        for (const double t : {tm + 0.027, tm - 0.005})
          rivets(c, "teeth", head, t, c.ragged() ? about(FRONT, {-0.24, -0.08, 0.16}) : about(FRONT, {-0.24, -0.12, 0, 0.12, 0.24}), [&](double th) { return shell(th, t) + 0.0014 * hs; }, 0.0075 * hs);
      // the scowl: two lines from the nose down round the mouth, and two under each eye
      List<Stroke> lines;
      for (const double s : {1, -1}) {
        lines.push_back({tn + 0.02, tm - 0.02, FRONT + s * 0.2, FRONT + s * 0.52});
        lines.push_back({tn + 0.045, tn - 0.01, FRONT + s * 0.42, FRONT + s * 0.78});
        lines.push_back({tn + 0.02, tn - 0.04, FRONT + s * 0.6, FRONT + s * 0.92});
      }
      strokes(c, "ink", head, proud(shell, 0.0009), lines, {.width = 0.0032});
      headStrap(c, "strap", tn - 0.02, 80);
    },
  });
}

void bring() {
  bringWarriors();
  bringRiders();
  bringCoatsOfTheEast();
  bringDesert();
  bringWoundCloth();
  bringVillages();
  bringSahel();
  bringRobesOfRank();
  bringShoes();
  bringSashAndMask();
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& NATIONS_PRESETS() {
  static const Named<FlexoidConfig> all{
    // keeps the tea house and three generations of its secrets
    {"Teamaster", {
      .age = "elder", .build = "slight", .features = "long",
      .body = {{"height", 1.68}, {"shoulders", 0.96}, {"chest", 0.96}, {"waist", 0.96}, {"arms", 0.98}, {"legs", 0.98}},
      .colors = {{"skin", "#d9b08a"}, {"hair", "#8f8a80"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "narrow", .lines = "heavy"},
      .parts = {{"hair", "bun"}, {"beard", "goatee"}, {"top", "haori"}, {"bottom", dyed("hakama", {{"main", "#5a5f52"}, {"band", "#44483e"}})}, {"boots", "sandals"}},
    }},
    // sells cloth by the armful and advice for nothing
    {"Marketwoman", {
      .build = "heavy", .features = "round",
      .body = {{"height", 1.64}, {"bust", 0.6}, {"shoulders", 0.96}, {"waist", 1.0}, {"hips", 1.1}, {"arms", 1.0}, {"legs", 0.97}},
      .colors = {{"skin", "#4f3222"}, {"hair", "#16110e"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "light", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"ears", "hoop"}, {"hat", dyed("headwrap", {{"main", "#e8a02a"}, {"trim", "#1f4f8a"}})}, {"top", dyed("crop", {{"main", "#f0e4c0"}})}, {"bottom", "wrapper"}, {"boots", "lowshoes"}, {"neck", "amulet"}},
    }},
    // knows the herd by its dust, and the weather by the herd
    {"Plainsrider", {
      .features = "hawk",
      .body = {{"height", 1.8}, {"shoulders", 1.02}, {"chest", 1.0}, {"waist", 0.9}, {"arms", 1.0}, {"legs", 1.03}},
      .colors = {{"skin", "#a8714a"}, {"hair", "#16110e"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "long"}, {"top", "fringedshirt"}, {"bottom", "hideleggings"}, {"boots", "hideboots"}, {"neck", "toothnecklace"}, {"back", "quiver"}},
    }},
    // sets the price of yams for the whole square, and nobody argues twice
    {"Marketqueen", {
      .features = "round",
      .body = {{"height", 1.66}, {"bust", 0.62}, {"shoulders", 0.96}, {"waist", 0.98}, {"hips", 1.1}, {"arms", 1.0}, {"legs", 0.97}},
      .colors = {{"skin", "#5a3a26"}, {"hair", "#16110e"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "light", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"ears", "hoop"}, {"hat", "headwrap"}, {"top", dyed("widegown", {{"main", "#a83a5a"}, {"trim", "#f0e4c0"}})}, {"bottom", "briefs"}, {"boots", "lowshoes"}, {"neck", "amulet"}},
    }},
    // forty days across the sand with salt, forty back with gold
    {"Saltguard", {
      .features = "hawk",
      .body = {{"height", 1.84}, {"shoulders", 1.0}, {"chest", 0.98}, {"waist", 0.9}, {"arms", 1.02}, {"legs", 1.05}},
      .colors = {{"skin", "#7a5236"}, {"hair", "#16110e"}, {"eyes", "#3a2a18"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "short"}, {"hat", "veilturban"}, {"top", dyed("widegown", {{"main", "#27406b"}, {"trim", "#d9d0b8"}, {"thread", "#8a94a8"}})}, {"bottom", "salwar"}, {"boots", "lowshoes"}},
    }},
    // carries her mother's loom songs and her own prices
    {"Clothseller", {
      .features = "heart",
      .body = {{"height", 1.62}, {"bust", 0.5}, {"shoulders", 0.92}, {"waist", 0.88}, {"hips", 1.04}, {"arms", 0.96}, {"legs", 0.98}},
      .colors = {{"skin", "#a8714a"}, {"hair", "#16110e"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"ears", "hoop"}, {"top", "sari"}, {"bottom", "briefs"}, {"boots", "lowshoes"}, {"neck", "amulet"}},
    }},
    // up before the cows, and first on the floor at the dance
    // has danced at every wedding in the valley, his own among them
    {"Reveller", {
      .build = "athletic", .features = "broad",
      .body = {{"height", 1.76}, {"shoulders", 1.02}, {"chest", 1.0}, {"waist", 0.96}, {"arms", 1.0}, {"legs", 1.0}},
      .colors = {{"skin", "#d9a982"}, {"hair", "#2a211b"}, {"eyes", "#4a3a2a"}},
      .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"top", "embshirt"}, {"bottom", dyed("trousers", {{"main", "#26242a"}})}, {"boots", dyed("tall", {{"main", "#1c1714"}})}, {"belt", dyed("sash", {{"main", "#a3282e"}})}},
    }},
    {"Dairymaid", {
      .features = "round",
      .body = {{"height", 1.64}, {"bust", 0.6}, {"shoulders", 0.94}, {"waist", 0.9}, {"hips", 1.06}, {"arms", 0.98}, {"legs", 0.98}},
      .colors = {{"skin", "#eccaa8"}, {"hair", "#c9a24a"}, {"eyes", "#4a6a8a"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "plaits"}, {"top", "dirndl"}, {"bottom", "briefs"}, {"boots", "clogs"}, {"harness", dyed("waistapron", {{"main", "#f1ece0"}})}},
    }},
    // two weeks out, three days home, and the tide decides which
    {"Deckhand", {
      .build = "athletic", .features = "square",
      .colors = {{"skin", "#d9a982"}, {"hair", "#3a2a1c"}, {"eyes", "#3a4a5a"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light"},
      .parts = {{"hair", "short"}, {"hat", dyed("beret", {{"main", "#22304a"}})}, {"top", "breton"}, {"bottom", dyed("trousers", {{"main", "#2a3040"}})}, {"boots", "lowshoes"}, {"neck", dyed("bandana", {{"main", "#a3262a"}})}},
    }},
    // forty years a master, and still walks the deck before he will sign for the cargo
    {"Skipper", {
      .age = "elder", .build = "heavy", .features = "square",
      .colors = {{"skin", "#d6a585"}, {"hair", "#d8d4c8"}, {"eyes", "#3f5f72"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "heavy"},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", dyed("peaked", {{"main", "#1b2238"}, {"panel", "#16192a"}})}, {"top", "peacoat"}, {"bottom", dyed("slacks", {{"main", "#1b2030"}})}, {"boots", "lowshoes"}, {"neck", dyed("bandana", {{"main", "#e6dcc0"}})}},
    }},
    // has read the sky wrong twice in forty years, and remembers both
    {"Trawlerman", {
      .age = "elder", .build = "heavy", .features = "broad",
      .colors = {{"skin", "#d9a982"}, {"hair", "#b9b3a6"}, {"eyes", "#4a6a7a"}},
      .face = {.mouth = "frown", .brows = "thick", .lines = "heavy"},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "souwester"}, {"top", dyed("raincoat", {{"main", "#d9a520"}})}, {"bottom", dyed("trousers", {{"main", "#3a3a36"}})}, {"boots", "wellies"}, {"gloves", "work"}},
      .condition = "worn",
    }},
    // knows the price of pepper in nine cities, and tells no one
    {"Spicer", {
      .age = "elder", .build = "heavy", .features = "hawk",
      .colors = {{"skin", "#b07a52"}, {"hair", "#d9d6cf"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
      .parts = {{"beard", "full"}, {"hat", dyed("turban", {{"main", "#e6dcc0"}})}, {"top", "kaftan"}, {"bottom", "salwar"}, {"boots", dyed("curlslippers", {{"main", "#b8862f"}, {"trim", "#6a2a24"}, {"tuft", "#7a2f3a"}})}, {"hip", "pouches"}, {"neck", "amulet"}},
    }},
    // poles the same reach of river his grandfather did
    {"Boatman", {
      .build = "slight", .features = "lean",
      .colors = {{"skin", "#a8714a"}, {"hair", "#16110e"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "neutral", .brows = "thin"},
      .parts = {{"hair", "short"}, {"hat", "kasa"}, {"top", dyed("tank", {{"main", "#e6dcc0"}})}, {"bottom", "sarong"}, {"neck", dyed("scarf", {{"main", "#e0a23a"}})}},
    }},
    // carries a merchant's whole stock up from the quay on his back, and knows every alley of the bazaar
    {"Porter", {
      .build = "athletic", .features = "broad",
      .colors = {{"skin", "#c49266"}, {"hair", "#1c1512"}, {"eyes", "#3a2414"}},
      .face = {.mouth = "smile", .brows = "thick", .stubble = "light"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "fez"}, {"top", "yelek"}, {"bottom", dyed("salwar", {{"main", "#2f4a6a"}})}, {"boots", "lowshoes"}, {"belt", dyed("sash", {{"main", "#c9a44a"}})}},
    }},
    // forty years at one bench, and still measures twice
    {"Tailor", {
      .age = "elder", .build = "average", .features = "round",
      .colors = {{"skin", "#e0b88e"}, {"hair", "#8a8a8a"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "light"},
      .parts = {{"hair", "short"}, {"glasses", "round"}, {"top", "knotjacket"}, {"bottom", dyed("trousers", {{"main", "#1a1d26"}})}, {"boots", "lowshoes"}},
    }},
    // serves one house, and would rather die than see it shamed
    {"Samurai", {
      .build = "athletic", .features = "square",
      .body = {{"height", 1.74}, {"shoulders", 1.1}, {"chest", 1.08}, {"waist", 0.98}, {"arms", 1.06}, {"legs", 1.04}},
      .colors = {{"skin", "#d9ab82"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "frown", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "bun"}, {"hat", "kabuto"}, {"top", "dou"}, {"bottom", dyed("trousers", {{"main", "#2f3a52"}})}, {"boots", "wrapped"}, {"gloves", "bracers"}, {"legs", "greaves"}, {"hip", "scabbard"}, {"belt", "sash"}},
    }},
    // no lord, no rice, one sword, and a long road
    {"Ronin", {
      .features = "lean",
      .body = {{"height", 1.78}, {"shoulders", 1.02}, {"chest", 0.98}, {"waist", 0.92}, {"arms", 1.0}, {"legs", 1.02}},
      .colors = {{"skin", "#cf9f78"}, {"hair", "#1c1612"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .stubble = "heavy", .lines = "light"},
      .parts = {{"hair", "ponytail"}, {"hat", "kasa"}, {"top", dyed("kimono", {{"main", "#4a4f56"}})}, {"bottom", "hakama"}, {"boots", "strawsandals"}, {"hip", "scabbard"}, {"belt", "sash"}},
      .condition = "worn",
    }},
    // was in the room the whole time
    {"Shinobi", {
      .build = "slight", .features = "fine",
      .body = {{"height", 1.66}, {"bust", 0.3}, {"shoulders", 0.94}, {"waist", 0.88}, {"hips", 0.98}, {"arms", 0.96}, {"legs", 1.02}},
      .colors = {{"skin", "#d9ab82"}, {"hair", "#16110e"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"hat", "zukin"}, {"top", "shinobi"}, {"bottom", dyed("trousers", {{"main", "#25272e"}})}, {"boots", dyed("wrapped", {{"main", "#25272e"}, {"cord", "#16171b"}})}, {"gloves", "fingerless"}, {"hip", "dagger"}, {"legs", "wraps"}},
    }},
    // plants by the moon and harvests before the rain, every year of sixty
    {"Planter", {
      .age = "elder", .features = "round",
      .body = {{"height", 1.6}, {"shoulders", 0.96}, {"chest", 0.96}, {"waist", 1.0}, {"arms", 0.98}, {"legs", 0.96}},
      .colors = {{"skin", "#c9966a"}, {"hair", "#b9b3a6"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "narrow", .lines = "heavy"},
      .parts = {{"hair", "balding"}, {"beard", "goatee"}, {"hat", "kasa"}, {"top", dyed("smock", {{"main", "#5a6a7a"}})}, {"bottom", "hitched"}, {"boots", "sandals"}, {"belt", "wrap"}},
      .condition = "worn",
    }},
    // knows every well between two seas, and what each of them costs
    {"Wayfinder", {
      .build = "average", .features = "long",
      .body = {{"height", 1.79}, {"shoulders", 1.0}, {"chest", 0.98}, {"waist", 0.94}, {"arms", 1.02}, {"legs", 1.04}},
      .colors = {{"skin", "#b07a52"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "keffiyeh"}, {"top", "thawb"}, {"bottom", "briefs"}, {"boots", "lowshoes"}, {"belt", "sash"}, {"hip", "dagger"}},
    }},
    // pours the same coffee his grandfather poured, at the same corner
    {"Coffeeseller", {
      .age = "elder", .build = "heavy", .features = "round",
      .colors = {{"skin", "#c69468"}, {"hair", "#8f8a80"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "smile", .brows = "thick", .lines = "heavy"},
      .parts = {{"hair", "balding"}, {"beard", "moustache"}, {"hat", "fez"}, {"top", dyed("thawb", {{"main", "#5d6f8a"}, {"trim", "#44536a"}})}, {"bottom", "briefs"}, {"boots", "lowshoes"}, {"harness", "waistapron"}},
    }},
    // rides the fence line from one water tank to the next
    {"Vaquero", {
      .build = "athletic", .features = "square",
      .colors = {{"skin", "#a8714a"}, {"hair", "#1c1512"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "sombrero"}, {"top", dyed("vest", {{"main", "#3a2a1e"}, {"shirt", "#e6dcc0"}})}, {"bottom", dyed("trousers", {{"main", "#4a3a2c"}})}, {"boots", "cowboy"}, {"legs", "chaps"}, {"neck", dyed("bandana", {{"main", "#a3262a"}})}, {"belt", "gunbelt"}, {"cape", "poncho"}},
      .condition = "worn",
    }},
    // has heard every quarrel in the town twice over, and still lets both sides finish
    {"Elder", {
      .age = "elder", .build = "average", .features = "broad",
      .body = {{"height", 1.76}, {"shoulders", 1.0}, {"chest", 1.0}, {"waist", 1.04}},
      .colors = {{"skin", "#5a3a26"}, {"hair", "#b9b3a6"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "heavy"},
      .parts = {{"hair", "buzz"}, {"beard", "full"}, {"top", "wraprobe"}, {"bottom", "briefs"}, {"boots", "sandals"}, {"neck", dyed("necklace", {{"main", "#d9b04a"}, {"gem", "#a8322e"}})}, {"arms", "armlets"}},
    }},
    // knows every animal of four hundred by its walk
    {"Herder", {
      .build = "athletic", .features = "broad",
      .colors = {{"skin", "#c9966a"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "smile", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "short"}, {"hat", "ushanka"}, {"top", "deel"}, {"bottom", dyed("trousers", {{"main", "#3a3026"}})}, {"boots", "fur"}},
      .condition = "worn",
    }},
    // has failed the examination twice, and teaches those who will pass it
    {"Scholar", {
      .build = "slight", .features = "long",
      .colors = {{"skin", "#e0b98c"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "bun"}, {"beard", "goatee"}, {"glasses", "round"}, {"top", "changshan"}, {"bottom", dyed("trousers", {{"main", "#1c2c36"}})}, {"boots", "lowshoes"}},
    }},
    // eats in the saddle, sleeps in the saddle, and gets down to shoe the horse
    {"Lancer", {
      .build = "athletic", .features = "broad",
      .body = {{"height", 1.74}, {"shoulders", 1.04}, {"chest", 1.02}, {"waist", 0.98}, {"arms", 1.0}, {"legs", 0.98}},
      .colors = {{"skin", "#c99a6a"}, {"hair", "#1c1714"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "nasalhelm"}, {"top", "lamellar"}, {"bottom", dyed("salwar", {{"main", "#6a3a2a"}})}, {"boots", "tall"}, {"back", "quiver"}},
    }},
    // has read every memorial that reached the capital in thirty years, and answered most of them
    {"Official", {
      .age = "elder", .build = "slight", .features = "long",
      .colors = {{"skin", "#e0b98c"}, {"hair", "#8a8580"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "bun"}, {"beard", "goatee"}, {"top", "crossrobe"}, {"bottom", dyed("trousers", {{"main", "#1f1a1c"}})}, {"boots", "lowshoes"}},
    }},
    // eleven vats, and hands that are never one colour
    // knows every beast of the herd by its walk, and the hour by its shadow
    {"Cowherd", {
      .build = "slight", .features = "lean",
      .colors = {{"skin", "#7a4a30"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", dyed("turban", {{"main", "#c9862f"}})}, {"bottom", "dhoti"}, {"boots", "sandals"}},
    }},
    {"Dyer", {
      .build = "average", .features = "round",
      .colors = {{"skin", "#8a5a3c"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "smile", .brows = "thick", .stubble = "light"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "turban"}, {"top", "kurta"}, {"bottom", dyed("trousers", {{"main", "#e6dcc0"}})}, {"boots", "lowshoes"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_nations() { parts::bring(); } }
