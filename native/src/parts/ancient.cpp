#include "ancient.h"

#include "../anim/pose.h"
#include "../config.h"
#include "../core/prims.h"
#include "../three/shapes.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "drape.h"
#include "gear.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"

/**
 * The ancient world, from the Nile to the northern frontier: draped and pinned cloth, belted tunics, a soldier's
 * banded armour, a pleated linen kilt. Nothing here is tailored; what gives a garment its shape is a belt, a pin
 * at the shoulder and the way the cloth is wound. The slots it has nothing of its own for are filled from the
 * core and the historic wardrobe, which are filed under `ancient` as well.
 */
namespace fx::parts {

using tops::Fit;

namespace {
constexpr Vec3 X(1, 0, 0);
}

Ease bloused(Ctx& c, double O, double waist, double full) {
  const double L = c.t.torso.length;
  return [=](double, double tt) { return O + full * smoothstep(waist - 0.01 / L, waist + 0.03 / L, tt) * (1 - smoothstep(waist + 0.04 / L, waist + 0.13 / L, tt)); };
}

void shoulderPins(Ctx& c, const Str& channel, const StrapLine& line, double off, double r) {
  const Tube& t = c.t.torso;
  const auto cut = line.cut;
  const auto lift = shoulderLift(c);
  // (on the middle of the strap, a little to the front)
  for (const double th : cut ? V2{0.5, PI - 0.5} : V2{FRONT - 0.98, FRONT + 0.98}) {
    double at = line(th) - 0.026 / t.length;
    if (cut) {
      double half = -INF;
      for (const LoftHole& h : cut->holes) half = max(half, h.half(th));
      at = (cut->neck(th) + cut->holes[0].t + half) / 2;
    }
    rivets(c, channel, t, at, {th}, off + lift(th, at, nullptr, nullptr), r);
  }
}

void girdle(Ctx& c, const Str& channel, double at, double off, double r, double tails) {
  const Tube& t = c.t.torso;
  piping(c, channel, t, [=](double f) { return V2{at, f * TAU}; }, off, r, 36, 5);
  const double th = FRONT - 0.3;
  Vec3 p, n;
  t.surf(at, th, p, n);
  const Vec3 knot = p.clone().addScaledVector(n, off + r);
  const Skin s = skinAt(t, at);
  ball(c.m(channel), facing(knot, n, {r * 2.2, r * 2.4, r * 1.6}), s, {.rows = 4, .cols = 7});
  for (const double dx : {-0.008, 0.01}) {
    List<Vec3> pts;
    for (const double f : {0.0, 0.4, 1.0}) pts.push_back(knot.clone().add(Vec3(dx * (1 + f), -tails * f * (dx > 0 ? 1 : 0.8), 0.003 + 0.004 * f)));
    sweep(c.m(channel), pts, r * 0.85, c.rigid(Hips), {.cols = 5, .caps = true});
  }
}

namespace {

/** `[one, ...more, ...last]`: what a part covers. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** The pinned tunic of the Greek street, to the knee, or (`isLong`) to the ankle in finer and deeper folds. */
void chitonOf(Ctx& c, bool isLong) {
  const Tube& t = c.t.torso;
  const double L = t.length, O = LAYER.top;
  const double waist = t.m("waist", -0.03);
  const Fit fit = bloused(c, O, waist, 0.011);
  const StrapLine line = strapLine(c, 0.105, 0.045, 0.03);
  underBriefs(c, "main");
  bodice(c, "main", waist, line, [=](double, double th, double tt) { return fit(th, tt); });
  shoulderPins(c, "pins", line, O + 0.002);
  // the cloth falls from the pins in long folds that the belt gathers
  List<Stroke> lines;
  for (const double a : {0.2, 0.48, 0.78, 1.1}) lines.push_back({waist + 0.045 / L, t.m("chest", 0.03 + 0.05 * (1 - a)), a, a * 0.86 + 0.04});
  const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
  torsoStrokes(c, "ink", over, lines, {.width = 0.0017});
  torsoStrokes(c, "ink", over, List<Stroke>(lines.begin() + 1, lines.end()), {.width = 0.0017}, BACK);
  bustLines(c, "ink", fit, {.under = false});
  const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = isLong ? c.d.ankleY + 0.045 : c.d.hipY - 0.34, .offset = O, .flare = isLong ? 0.075 : 0.05, .pleats = isLong ? 15.0 : 11.0, .pleatDepth = 0.012, .cols = 48, .bloom = 0.011});
  skirt(c, "main", shape);
  skirt(c, "trim", shape.with({.range = V2{isLong ? 0.95 : 0.9, 1}, .extra = 0.0022}));
  skirt(c, "trim", shape.with({.range = isLong ? V2{0.92, 0.931} : V2{0.84, 0.862}, .extra = 0.0014, .lip = 0}));
  skirtLines(c, "ink", shape, pleatLines(shape), {0.2, isLong ? 0.9 : 0.82});
  band(c, "trim", "torso", t.m("waist", -0.048), t.m("waist", -0.012), O + 0.001, 0.0045);
}

/** Draws a band across a row of strips, from `a` to `b` of their length. */
using Across = Fn<void(const Str& channel, double a, double b)>;
/**
 * Strips of leather or stiffened linen hanging over the skirt of a tunic, `drop` below the hips: cut from the tunic's
 * own surface and lying on it, so that neither comes through the other in a stride. Draws a band across them.
 */
Across stripsOver(Ctx& c, const Str& channel, const SkirtOpts& tunic, double drop, int n, double lift, double shift = 0, Opt<V2> theta = {}) {
  const double end = (tunic.top - (c.d.hipY - drop)) / (tunic.top - tunic.hem), rows = 26;
  const SkirtOpts on = tunic.with({.theta = theta, .rows = rows, .extra = lift, .lip = 0});
  skirt(c, channel, on.with({.range = V2{0, end}}));
  // (the thickness of their ends)
  skirt(c, "ink", on.with({.range = V2{end - 0.012, end + 0.004}, .extra = lift - 0.0012}));
  List<double> lines;
  for (int i = 0; i < n; i++) {
    const double a = ((i + shift) * TAU) / n + 0.02;
    if (!theta || (a > (*theta)[0] + 0.03 && a < (*theta)[1] - 0.03)) lines.push_back(a);
  }
  skirtLines(c, "ink", on, lines, {0.03, end}, 0.006);
  return [=, &c](const Str& ch, double a, double b) { skirt(c, ch, on.with({.range = V2{a * end, b * end}, .extra = lift + 0.0014})); };
}

double braccaeEnd(Ctx& c) { return c.t.legL.m("ankle", -0.035); }

const BootSpec& CALCEI() {
  static const BootSpec s{.off = 0.006, .top = 0.125, .shaftOff = [] { return SHAFT + 0.0012; }, .throat = 0.022, .sole = 0.007, .margin = 0.003, .crisp = 0.3, .toe = Toe::Round};
  return s;
}
const BootSpec& STRAPPED() {
  static const BootSpec s{.off = 0.0024, .top = 0, .sole = 0.0105, .margin = 0.0035, .crisp = 0.24, .toe = Toe::Round};
  return s;
}
const BootSpec& OPENWORK() {
  static const BootSpec s{.off = 0.003, .top = 0, .sole = 0.0155, .margin = 0.004, .crisp = 0.26, .toe = Toe::Round};
  return s;
}

void bringClothes() {
  registerPart({
    .id = "tunica",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Belted tunic",
    .about = "A knee-length wool tunic with short loose sleeves and two dyed stripes from shoulder to hem, bloused over a cord belt: what nearly everyone in an ancient town works and walks in.",
    .walks = {"labourer", "townsfolk", "traveller", "rogue", "guard"},
    .tags = {"skirted", "halfsleeves"},
    .variants = {{"broad", {.label = "One broad stripe down the middle, a senator's"}}},
    .channels = {{"main", {.label = "Wool", .color = "#d8ccb0"}}, {"stripe", {.label = "Stripes", .color = "#8a2f2f"}}, {"belt", {.label = "Cord belt", .color = "#5a3f28", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.001;
      const double waist = t.m("waist", -0.03);
      const Fit fit = bloused(c, O, waist);
      const Line neck = neckline(c, 0.012);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the stripes run over the shoulders and down to the hem, front and back
      const double S = 0.46;
      const bool broad = c.variant == "broad";
      const List<double> bars = broad ? List<double>{FRONT, BACK} : List<double>{FRONT - S, FRONT + S, BACK - S, BACK + S};
      const double half = broad ? 0.27 : 0.085;
      for (const double a : bars) ridge(c, "stripe", "torso", waist, neck(a) - 0.004 / L, a, half, [=](double, double th, double tt) { return fit(th, tt) + 0.0004; }, 0.001, 30);
      torsoStrokes(c, "ink", fit, {{waist + 0.03 / L, t.m("chest", 0.07), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
      const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      torsoStrokes(c, "ink", over, {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.75}, {t.m("waist", 0.1), t.m("waist", 0.075), 1.05, 0.2}, {t.m("chest", 0.07), t.m("chest", 0.03), 1.38, 0.85}});
      torsoStrokes(c, "ink", over, {{t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.75}, {t.m("chest", 0.06), t.m("chest", 0.03), 1.3, 0.8}}, {}, BACK);
      bustLines(c, "ink", fit);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.31, .offset = O, .flare = 0.05, .pleats = 7, .pleatDepth = 0.014, .cols = 44, .bloom = 0.009});
      skirt(c, "main", shape);
      for (const double a : bars) skirt(c, "stripe", shape.with({.theta = V2{a - half, a + half}, .cols = broad ? 6.0 : 2.0, .range = V2{0.02, 1}, .extra = 0.0012, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.3, 0.9});
      const double end = c.t.armL.m("bicep", 0.05);
      const Fit sl = fitted(c, O, {.tight = 0.005, .slack = 0.004});
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      girdle(c, "belt", t.m("waist", -0.028), O + 0.002);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.05))); },
  });

  registerPart({
    .id = "chiton",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Pinned chiton",
    .about = "A sleeveless knee-length tunic of light linen, pinned with a brooch on each shoulder and belted with a band, a patterned border at the hem: the dress of the Greek street, of a messenger, a potter or a young philosopher.",
    .walks = {"townsfolk", "learned", "traveller", "performer", "labourer"},
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", {.label = "Linen", .color = "#efe8d6"}}, {"trim", {.label = "Border & belt", .color = "#2f5a8a"}}, {"pins", {.label = "Shoulder pins", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) { chitonOf(c, false); },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.11)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "longchiton",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Long chiton",
    .about = "The pinned tunic let down to the ankle: fine linen in many narrow folds, a brooch on each shoulder, a band at the waist and a patterned border above the feet. A charioteer at the games, a player of the lyre, an elder of the council, a priest at the altar.",
    .walks = {"gentry", "learned", "performer", "townsfolk"},
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", {.label = "Linen", .color = "#efe8d6"}}, {"trim", {.label = "Border & belt", .color = "#8a3a2e"}}, {"pins", {.label = "Shoulder pins", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) { chitonOf(c, true); },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.11)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "peplos",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Peplos",
    .about = "A long sleeveless gown of one length of wool, folded over at the top so a second layer hangs to the waist, pinned on both shoulders and girdled: a woman of the ancient town, a priestess, a figure from a vase.",
    .walks = {"townsfolk", "gentry", "learned", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", {.label = "Wool", .color = "#c9683e"}}, {"trim", {.label = "Borders", .color = "#f0e2b8"}}, {"cord", {.label = "Girdle", .color = "#e6d9b0", .kind = "cloth"}}, {"pins", {.label = "Shoulder pins", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const double waist = t.m("waist", -0.03);
      const StrapLine line = strapLine(c, 0.105, 0.05, 0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      // the overfold: a second layer from the shoulders, its free edge swinging clear above the girdle
      const double fold = t.m("waist", 0.035);
      const Fit over = [=](double th, double tt) { return O + 0.003 + 0.007 * smoothstep(fold + 0.09 / L, fold, tt) + 0.0018 * sin(th * 9) * smoothstep(fold + 0.14 / L, fold, tt); };
      bodice(c, "main", fold, line, [=](double, double th, double tt) { return over(th, tt); });
      band(c, "trim", "torso", fold + 0.004 / L, fold + 0.026 / L, 0, 0, {.cols = 60, .offset = [=](double, double th, double tt) { return over(th, tt) + 0.0018; }});
      shoulderPins(c, "pins", line, O + 0.005);
      const Fit above = [=](double th, double tt) { return over(th, tt) + 0.0005; };
      torsoStrokes(c, "ink", above, {{fold + 0.04 / L, t.m("chest", 0.04), 0.3, 0.36}, {fold + 0.04 / L, t.m("chest", 0.0), 0.95, 0.85}}, {.width = 0.0017});
      torsoStrokes(c, "ink", above, {{fold + 0.04 / L, t.m("chest", 0.05), 0.4, 0.44}, {fold + 0.04 / L, t.m("chest", 0.0), 1.0, 0.9}}, {.width = 0.0017}, BACK);
      bustLines(c, "ink", over, {.under = false});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.065, .offset = O, .flare = 0.26, .pleats = 12, .pleatDepth = 0.02, .cols = 60, .clear = 0.02, .seat = 0.08});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.95, 1}, .extra = 0.0026}));
      skirt(c, "trim", shape.with({.range = V2{0.918, 0.932}, .extra = 0.0016, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.08, 0.9});
      girdle(c, "cord", t.m("waist", -0.02), O + 0.002, 0.0038, 0.16);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.11)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "toga",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Toga",
    .about = "A long white tunic under a great length of wool wound round the body, over the left shoulder and arm and across the chest, with a coloured border: a citizen of rank, a magistrate, a senator.",
    .walks = {"gentry", "learned"},
    .tags = {"skirted", "halfsleeves", "outer"},
    .channels = {{"main", {.label = "Tunic", .color = "#e9e2d0"}}, {"drape", {.label = "Toga", .color = "#f3eee0"}}, {"border", {.label = "Border", .color = "#6a2a5a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.014);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      collarTrim(c, "main", neck, O, 0.008);
      const double end = c.t.armL.m("bicep", 0.05);
      const Fit sl = fitted(c, O, {.tight = 0.005, .slack = 0.004});
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      // the wool crosses the chest from the left shoulder to the right hip and comes back up behind
      const auto u = [](double th) { return pow((1 + cos(th)) / 2, 0.75); };
      const Line hi = [=, w = t.m("waist", 0.075)](double th) { return lerp(w, neck(th) - 0.004 / L, u(th)); };
      const Line lo = [=, w = t.m("waist", -0.08), n = t.m("collar", -0.13)](double th) { return lerp(w, n, u(th)); };
      const double D = LAYER.outer + 0.002;
      const auto sash = [=](double k, double th) { return D + 0.0055 * pow(sin(k * PI * 4.5), 2) * sin(PI * min(1, k * 1.2)) + 0.007 * sin(PI * k) * (1 - 0.5 * u(th)); };
      c.loft("drape", "torso", {.from = lo, .to = hi, .rows = 27, .cols = 56, .offset = sash, .lipStart = 0.006, .lipEnd = 0.006});
      c.loft("border", "torso", {.from = [=](double th) { return lerp(lo(th), hi(th), 0.86); }, .to = [=](double th) { return lerp(lo(th), hi(th), 0.97); }, .rows = 2, .cols = 56, .offset = [=](double k, double th) { return sash(0.86 + 0.11 * k, th) + 0.0012; }});
      for (const double i : {2, 4, 6}) {
        const double f = i / 9;
        piping(c, "ink", t, [&](double g) { return V2{lerp(lo(g * TAU), hi(g * TAU), f), g * TAU}; }, [&](double th) { return sash(f, th) + 0.0006; }, 0.0011, 56, 3);
      }
      // and falls to the ankles in heavy folds, shorter on the right where it is gathered up
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.1, .offset = D - 0.002, .flare = 0.24, .pleats = 7, .pleatDepth = 0.034, .sharp = true, .hemFn = [](double th) { return -0.1 * near(th, PI - 0.5, 1.3); }, .cols = 52, .bloom = 0.006, .clear = 0.03, .seat = 0.09});
      skirt(c, "drape", shape);
      skirt(c, "border", shape.with({.range = V2{0.94, 0.985}, .extra = 0.002, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.12, 0.9});
      // the end of it lies over the left arm to the elbow
      const Tube& arm = c.tube("arm", Side::L);
      const double a0 = arm.m("shoulder", 0.02), a1 = arm.m("elbow", 0.015);
      const Fit over = [=](double th, double tt) {
        const double k = clamp((tt - a0) / (a1 - a0), 0, 1);
        return D + 0.009 + 0.003 * sin(th * 5 + k * 6) * k + 0.006 * k * k;
      };
      shoulderCaps(c, "drape", D + 0.009, hi, false, Side::L);
      sleeveTube(c, "drape", arm, a1, over, {.rows = 16, .lip = 0.008});
      armholeSeam(c, "drape", over, 0.003, Side::L);
      c.loft("border", arm, {.from = lerp(a0, a1, 0.9), .to = lerp(a0, a1, 0.985), .cols = 20, .steps = 2, .offset = [=](double, double th, double tt) { return over(th, tt) + 0.0012; }});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.05))); },
  });

  registerPart({
    .id = "lorica",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Banded cuirass",
    .about = "Armour of overlapping iron hoops round the body and curved plates over the shoulders, tied with brass fittings, worn on a red tunic with a studded belt and a fringe of leather strips: the soldier of an ancient legion.",
    .walks = {"guard"},
    .tags = {"armor", "skirted", "halfsleeves"},
    .channels = {
      {"main", {.label = "Iron hoops", .color = "#9aa0a6", .kind = "metal"}},
      {"trim", {.label = "Brass fittings", .color = "#b8923f", .kind = "metal"}},
      {"under", {.label = "Tunic", .color = "#9a2f2a"}},
      {"strap", {.label = "Belt & strips", .color = "#5a3a24", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const double L = t.length, A = LAYER.armor - 0.004, U = LAYER.top;
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.01);
      underBriefs(c, "under");
      bodice(c, "under", waist, neck, U);
      const double end = c.t.armL.m("bicep", 0.06);
      const Fit sl = fitted(c, U, {.tight = 0.004, .slack = 0.004});
      fittedSleeves(c, "under", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      const SkirtOpts tunic = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.3, .offset = U, .flare = 0.05, .pleats = 8, .pleatDepth = 0.007, .cols = 60});
      skirt(c, "under", tunic);
      skirtLines(c, "ink", tunic, pleatLines(tunic), {0.85, 0.96});
      // girth hoops, each lapping over the one below
      const double g0 = t.m("belt", 0.012), g1 = t.m("chest", 0.012);
      const int N = 6;
      for (int i = 0; i < N; i++) {
        const double a = lerp(g0, g1, double(i) / N), b = lerp(g0, g1, (i + 1.22) / N);
        c.loft("main", "torso", {.from = a, .to = b, .cols = 44, .steps = 3, .offset = [=](double k) { return A + 0.0075 * (1 - k); }, .lipStart = 0.005});
        piping(c, "ink", t, [&](double f) { return V2{a + 0.001 / L, f * TAU}; }, A + 0.0076, 0.0013, 40, 3);
      }
      // breast and back plates up to the collar, and a brass-bound neck
      const Line top = [=](double th) { return neck(th) - 0.012 / L; };
      c.loft("main", "torso", {.from = g1 - 0.006 / L, .to = top, .rows = 12, .cols = 44, .offset = [=](double k) { return A - 0.003 - 0.004 * k; }, .lipStart = 0.004, .lipEnd = 0.006});
      piping(c, "trim", t, [&](double f) { return V2{top(f * TAU), f * TAU}; }, A - 0.006, 0.0034, 40, 5);
      strokes(c, "ink", "torso", A - 0.002, {{g1 + 0.004 / L, top(FRONT), FRONT, FRONT}, {g1 + 0.004 / L, top(BACK), BACK, BACK}}, {.width = 0.0016, .taper = false});
      // the hoops close down the front with brass ties
      for (int i = 0; i < N; i++) {
        const double tt = lerp(g0, g1, (i + 0.5) / N);
        band(c, "trim", "torso", tt - 0.007 / L, tt + 0.007 / L, A + 0.0045, 0.0016, {.cols = 4, .theta = V2{FRONT - 0.13, FRONT + 0.13}});
        rivets(c, "trim", "torso", tt, {BACK - 0.1, BACK + 0.1}, A + 0.004, 0.0048);
      }
      strokes(c, "ink", "torso", A + 0.0082, {{g0, g1, FRONT, FRONT}}, {.width = 0.0014, .taper = false});
      rivets(c, "trim", "torso", lerp(g1, top(FRONT), 0.45), {FRONT - 0.38, FRONT + 0.38}, A - 0.004, 0.0075);
      // shoulder guards: four curved lames over each arm, the upper ones lapping the lower
      c.sides([&](Side side, double, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const double s0 = arm.m("shoulder", -0.035), s1 = arm.m("bicep", 0.0);
        for (int i = 0; i < 4; i++) {
          const double a = lerp(s0, s1, double(i) / 4), b = lerp(s0, s1, (i + 1.25) / 4);
          c.loft("main", arm, {.from = a, .to = b, .cols = 18, .steps = 3, .theta = V2{FRONT - 1.9, FRONT + 1.9}, .offset = [=](double k) { return A + 0.003 + 0.007 * k; }, .lipEnd = 0.005});
          piping(c, "ink", arm, [&](double f) { return V2{b - 0.001 / arm.length, FRONT - 1.85 + 3.7 * f}; }, A + 0.0105, 0.0013, 16, 3);
        }
        rivets(c, "trim", arm, lerp(s0, s1, 0.5), {FRONT - 1.5, FRONT + 1.5}, A + 0.008, 0.0044);
      });
      // a broad belt with brass plates, a fringe of leather strips all round and the studded apron in front
      const double b0 = t.m("belt", -0.03), b1 = t.m("belt", 0.016);
      band(c, "strap", "torso", b0, b1, A + 0.003, 0.004);
      rivets(c, "trim", "torso", (b0 + b1) / 2, spread(FRONT - 2.6, FRONT + 2.6, 11), A + 0.0075, 0.0062);
      stripsOver(c, "strap", tunic, 0.19, 22, 0.007);
      const Across apron = stripsOver(c, "strap", tunic, 0.26, 40, 0.0125, 0, V2{FRONT - 0.3, FRONT + 0.3});
      for (const double r : {0.3, 0.55, 0.8}) apron("trim", r, r + 0.07);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.06))); },
  });

  registerPart({
    .id = "kalasiris",
    .slot = "top",
    .filed = filed("ancient nile"),
    .label = "Linen sheath",
    .about = "A narrow ankle-length dress of finely pleated white linen on two broad straps, with a long coloured sash knotted in front: a woman of the Nile, from a weaver to a queen.",
    .walks = {"townsfolk", "gentry", "performer", "learned", "labourer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", {.label = "Pleated linen", .color = "#f2eee2"}}, {"sash", {.label = "Sash", .color = "#b5472e"}}, {"trim", {.label = "Sash ends & hem", .color = "#d9b04a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top - 0.0005;
      const Fit fit = [=] { return O; };
      const StrapLine line = strapLine(c, 0.125, 0.085, 0.05);
      const double waist = t.m("waist", -0.02);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      // fine pleats run the whole length of it
      List<Stroke> front, back;
      for (const double a : {0.14, 0.42, 0.72, 1.02, 1.32}) {
        front.push_back({waist + 0.03 / L, t.m("chest", -0.02 - 0.04 * a), a, a});
        back.push_back({waist + 0.03 / L, t.m("chest", 0.02), a, a});
      }
      torsoStrokes(c, "ink", O + 0.0004, front, {.width = 0.0012, .taper = false});
      torsoStrokes(c, "ink", O + 0.0004, back, {.width = 0.0012, .taper = false}, BACK);
      bustLines(c, "ink", fit, {.under = false});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.1, .offset = O, .flare = 0.1, .pleats = 26, .pleatDepth = 0.0045, .cols = 78, .clear = 0.014, .seat = 0.07});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.965, 1}, .extra = 0.002}));
      const List<double> pleats = pleatLines(shape);
      List<double> half;
      for (size_t i = 0; i < pleats.size(); i += 2) half.push_back(pleats[i]);
      skirtLines(c, "ink", shape, half, {0.03, 0.95}, 0.003);
      // the sash, wound twice, its two long ends hanging down the front
      band(c, "sash", "torso", t.m("waist", -0.05), t.m("waist", 0.012), O + 0.0005, 0.0055);
      for (const auto& [a, len] : List<V2>{{FRONT - 0.075, 0.62}, {FRONT + 0.06, 0.52}}) {
        skirt(c, "sash", shape.with({.pleats = 0, .theta = V2{a - 0.07, a + 0.07}, .cols = 3, .range = V2{0, len}, .extra = 0.005, .lip = 0}));
        skirt(c, "trim", shape.with({.pleats = 0, .theta = V2{a - 0.07, a + 0.07}, .cols = 3, .range = V2{len - 0.05, len}, .extra = 0.0062, .lip = 0}));
      }
      Vec3 p, n;
      t.surf(t.m("waist", -0.02), FRONT, p, n);
      ball(c.m("sash"), facing(p.clone().addScaledVector(n, O + 0.012), n, {0.024, 0.02, 0.012}), skinAt(t, t.m("waist", -0.02)), {.rows = 5, .cols = 8});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.13)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "shendyt",
    .slot = "bottom",
    .filed = filed("ancient nile"),
    .label = "Linen kilt",
    .about = "A wrapped kilt of pleated white linen that ends above the knee, with a stiff panel hanging in front from a knotted belt: field hands, scribes and soldiers of the Nile, and the men who rule them.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "guard", "performer"},
    .frame = "masculine",
    .channels = {{"main", {.label = "Pleated linen", .color = "#f0ebdc"}}, {"apron", {.label = "Front panel", .color = "#e2d6b4"}}, {"belt", {.label = "Belt", .color = "#c9a44a", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double B = LAYER.bottom + 0.001;
      underBriefs(c, "main");
      const double top = t.m("belt", 0.035);
      // under a tunic or a robe it lies flat
      const bool slip = c.has("top", "skirted");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = d.hipY - d.legU + 0.085, .offset = B, .flare = slip ? 0.04 : 0.1, .pleats = 24, .pleatDepth = slip ? 0.002 : 0.006, .sharp = !slip, .hemFn = [](double th) { return -0.035 * near(th, FRONT, 0.6); }, .rows = 12, .cols = 72, .clear = slip ? 0.006 : 0.02});
      skirt(c, "main", shape);
      band(c, "belt", "torso", top - 0.04, top + 0.004, B, 0.0045);
      if (slip) return;
      List<double> lines;
      for (const double a : pleatLines(shape)) if (abs(mod(a - FRONT + PI + TAU * 2, TAU) - PI) > 0.3) lines.push_back(a);
      skirtLines(c, "ink", shape, lines, {0.06, 0.96}, 0.004);
      // the wrapped edges curve away to either side of a stiff panel that widens to its hem
      for (const double s : {1, -1}) skirt(c, "ink", shape.with({.pleats = 0, .theta = V2{FRONT + s * 0.5 - 0.02, FRONT + s * 0.5 + 0.02}, .cols = 2, .range = V2{0.04, 0.98}, .extra = 0.0016, .lip = 0}));
      const double w = 0.24;
      const SkirtOpts panel = shape.with({.flare = 0.13, .pleats = 0, .theta = V2{FRONT - w, FRONT + w}, .hemFn = HemFn([](double) { return -0.03; }), .cols = 10, .stiff = 0.3, .extra = 0.006});
      skirt(c, "apron", panel);
      skirt(c, "belt", panel.with({.range = V2{0.86, 0.93}, .extra = 0.0072, .lip = 0}));
      skirtLines(c, "ink", panel, {FRONT - 0.1, FRONT, FRONT + 0.1}, {0.08, 0.86}, 0.0068);
      Vec3 p, n;
      t.surf(top - 0.018, FRONT, p, n);
      ball(c.m("belt"), facing(p.clone().addScaledVector(n, B + 0.011), n, {0.022, 0.019, 0.011}), skinAt(t, top - 0.018), {.rows = 5, .cols = 8});
    },
    .covers = [](Ctx& c) { return underBriefsCovers(c); },
  });

  registerPart({
    .id = "braccae",
    .slot = "bottom",
    .filed = filed("ancient"),
    .label = "Tied trousers",
    .about = "Loose wool trousers held up by a drawstring and tied in at the ankle with a thong: the northern tribes wear them, and the soldiers and riders who learnt from the cold.",
    .walks = {"labourer", "traveller", "guard", "rogue", "townsfolk"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Wool", .color = "#6d5a3c", .kind = "cloth"}}, {"cord", {.label = "Drawstring & ties", .color = "#3a2a1c", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = seat(c, "main", B);
      const double end = braccaeEnd(c);
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.0035);
      // cut full and gathered: wide through the thigh and the calf, drawn in where the tie is
      const Ease off = [=](double th, double t) {
        const double k = clamp(t / end, 0, 1);
        return B + 0.009 * smoothstep(0.04, 0.3, k) * (1 - 0.75 * smoothstep(0.86, 0.97, k)) + 0.002 * sin(th * 4 + k * 9) * smoothstep(0.2, 0.5, k) + (t > 0 ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        ridge(c, "main", tube, leg.m("hip", 0.03), end, outer(sgn), 0.07, [=](double, double th, double t) { return off(th, t); }, 0.0018, 26);
        // the thong goes twice round the ankle
        const double tie = end - 0.05 / L;
        for (const double dy : {-0.008, 0.008}) piping(c, "cord", tube, [&](double f) { return V2{tie + dy / L, f * TAU}; }, [&](double th, double t) { return off(th, t) + 0.0008; }, 0.0022, 16, 4);
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
        joint(c, "ink", tube, leg.m("knee", -0.005), BACK, off, {.count = 2, .reach = 0.03, .arc = 1.1});
        List<Stroke> gathers;
        for (const double a : {0.6, 2.2, 3.8, 5.4}) gathers.push_back({tie - 0.012 / L, tie - 0.06 / L, a, a + 0.1});
        strokes(c, "ink", tube, [&](double th, double t) { return off(th, t) + 0.0005; }, gathers, {.width = 0.0014});
      });
      // the waist is rolled over its drawstring
      band(c, "main", "torso", top - 0.03, top + 0.002, B, 0.0048);
      piping(c, "cord", "torso", [&](double f) { return V2{top - 0.014, FRONT - 0.5 + f}; }, B + 0.0052, 0.002, 6, 4);
      for (const double s : {1, -1}) strokes(c, "ink", "torso", B + 0.0005, {{top - 0.035, top * 0.45, FRONT + s * 0.36, FRONT + s * 0.2}}, {.width = 0.0016, .taper = false});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(braccaeEnd(c))); },
  });
}

void bringShoes() {
  registerPart({
    .id = "strapsandals",
    .slot = "boots",
    .filed = filed("ancient"),
    .label = "Sandals strapped to the knee",
    .about = "A plain sole and two very long thongs: up between the toes, over the instep, round the heel, then crossing and crossing again up the calf to a knot under the knee. For a messenger, a hunter, a dancer, a young man who thinks well of his legs.",
    .walks = {"traveller", "performer", "guard", "townsfolk", "rogue", "gentry", "labourer", "learned"},
    .channels = {{"main", {.label = "Thongs", .color = "#7a4a2c", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#b08a5a", .kind = "leather"}}, {"edge", {.label = "Under-sole", .color = "#4a3020", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const double gap = legGap(c, true) + 0.0028, high = min(0.31, c.d.legL - 0.06) * (c.torn() ? 0.55 : 1);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, STRAPPED());
        const Tube &foot = sh.foot, &leg = sh.leg;
        const double H = STRAPPED().sole, k = sh.ft, toe = sgn > 0 ? 180 - 63 : 63;
        const Skin &hb = c.rigid(sh.footBone), &tb = c.rigid(side == Side::L ? LeftToes : RightToes);
        const auto at = [&](double z, double a, double e = 0.003) {
          Vec3 p, n;
          foot.surf(sh.fz(z), a * DEG, p, n);
          return p.clone().addScaledVector(n, e);
        };
        sole(sh, "edge", {0, 0.5});
        sole(sh, "sole", {0.5, 1});
        const Vec3 post = at(0.1285, toe, 0.0036);
        sweep(c.m("main"), {Vec3(post.x, H - 0.003, post.z), post}, 0.004 * k, tb, {.cols = 6, .caps = true});
        seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.1285, 0.058, f)), lerp(toe, 90, pow(f, 1.4)) * DEG}; }, 0.0026, 0.0044 * k, 12);
        for (const auto& [z0, z1] : List<V2>{{0.098, 0.098}, {0.066, 0.046}}) seam(sh, "main", [&, z0 = z0, z1 = z1](double f) { return V2{sh.fz(lerp(z0, z1, abs(2 * f - 1))), lerp(4, 176, f) * DEG}; }, 0.0026, 0.0044 * k, 14);
        // round the heel, and up to the ankle on both sides
        const double h0 = 0.014, turns = c.torn() ? 2 : 4;
        const auto theta = [=](double e, double f) { return FRONT + e * f * PI * turns; };
        const auto tt = [&](double f) { return leg.m("ankle", -lerp(h0, high, f)); };
        const Vec3 centre(c.d.hipX * sgn, 0.05, -0.006 * k);
        List<Vec3> cup{at(0.048, sgn > 0 ? 14 : 166)};
        for (const double a : spread(-24, 204, 13)) {
          const Vec3 dir(cos(a * DEG) * sgn, 0, -sin(a * DEG));
          cup.push_back(footEdge(sh, centre, dir).addScaledVector(dir, 0.0024));
        }
        cup.push_back(at(0.048, sgn > 0 ? 166 : 14));
        sweep(c.m("main"), cup, 0.004, hb, {.cols = 6, .caps = true});
        // the crossings: before and behind, higher and higher
        for (const double e : {1, -1}) {
          List<Vec3> thong;
          for (const double f : spread(0, 1, 56)) thong.push_back(gear::on(leg, tt(f), theta(e, f), gap + (e > 0 ? 0.0022 : 0) * pow(cos(theta(e, f) - FRONT), 2)).p);
          sweep(c.m("main"), thong, 0.0038, [&](const Vec3&, double f) { return skinAt(leg, tt(f)); }, {.cols = 6, .caps = true});
        }
        if (c.torn()) return;
        const double top = tt(1);
        const Pt q = gear::on(leg, top, FRONT, gap + 0.004);
        const Skin s = skinAt(leg, top);
        band(c, "main", leg, top - 0.0062 / leg.length, top + 0.0062 / leg.length, gap - 0.001, 0.0042);
        ball(c.m("main"), facing(q.p, q.n, {0.0105, 0.0092, 0.0075}), s, {.rows = 4, .cols = 8});
        for (const double x : {-1, 1}) sweep(c.m("main"), {q.p, q.p + Vec3(x * 0.012, -0.016, 0.004), q.p + Vec3(x * 0.017, -0.046, 0.001)}, 0.0034, s, {.cols = 5, .caps = true});
      });
    },
  });

  registerPart({
    .id = "openboots",
    .slot = "boots",
    .filed = filed("ancient mediterranean"),
    .label = "Open-work marching boots",
    .about = "One piece of ox hide cut into a net of straps and laced up the front over the instep and the ankle, on a thick sole of three layers studded with iron nails: cool, dry again in an hour, good for twenty miles a day, and heard two streets away.",
    .walks = {"guard", "traveller", "labourer", "rogue"},
    .channels = {{"main", {.label = "Straps", .color = "#8a5630", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#3f2a1c", .kind = "leather"}}, {"inner", {.label = "Insole", .color = "#a87c4c", .kind = "leather"}}, {"nail", {.label = "Nails", .color = "#8f8a80", .kind = "metal"}}, {"lace", {.label = "Lace", .color = "#2e2018", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const double gap = legGap(c, true) + 0.0018;
      const auto flat = [](double k) { return pow(max(0, sin(PI * k)), 0.35); };
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, OPENWORK());
        const Tube &foot = sh.foot, &leg = sh.leg;
        const double H = OPENWORK().sole, LL = leg.length, UP = 0.118;
        const Skin& hb = c.rigid(sh.footBone);
        const auto floor = [=](Vec3& p) { if (p.y < H * 0.6) p.y = H * 0.6; };
        sole(sh, "sole", {0, 0.74});
        sole(sh, "inner", {0.74, 1});
        // the nails: seen at the edge of the sole, where they stand proud
        for (int i = 0; i < 16; i++) {
          if (c.ragged() && i % 3 == 1) continue;
          const double a = (double(i) / 16) * TAU;
          const Vec3 dir(cos(a), 0, sin(a));
          Vec3 e = footEdge(sh, Vec3(c.d.hipX * sgn, H * 0.5, 0.045 * sh.ft), dir).addScaledVector(dir, OPENWORK().margin + 0.0004);
          ball(c.m("nail"), facing(e.setY(H * 0.34), dir, {0.0048, 0.0048, 0.0026}), hb, {.rows = 3, .cols = 7});
        }
        // straps over the foot, and the wall round the heel they are cut from
        const List<V2> over{{0.119, 0.134}, {0.093, 0.109}, {0.066, 0.083}, {0.038, 0.056}};
        for (int i = 0; i < 4; i++) {
          if (c.torn() && i == 1 && sgn > 0) continue;
          c.loft("main", foot, {.from = sh.fz(over[i][0]), .to = sh.fz(over[i][1]), .cols = 16, .steps = 3, .offset = [=](double k) { return 0.0012 + 0.0027 * flat(k); }, .warp = floor});
        }
        const auto ring = [&](double h, double a) {
          const Vec3 dir(cos(a) * sgn, 0, -sin(a));
          return Pt{footEdge(sh, Vec3(c.d.hipX * sgn, max(h, 0.012), 0), dir).addScaledVector(dir, 0.0022), dir};
        };
        for (const double o : {1, -1})
          sheet(c.m("main"), 4, 18, [&](double u, double v, Vec3& q) {
            const double a = lerp(-0.6, PI + 0.6, u);
            const Pt r = ring(lerp(H * 0.7, 0.05 - 0.018 * pow(abs(2 * u - 1), 3), v), a);
            q.copy(r.p).addScaledVector(r.n, o > 0 ? 0.0024 : 0);
          }, [&] { return hb; }, Vec3(0, 0, -o));
        // straps round the ankle, held together by uprights behind and at the sides
        for (const double h : {0.018, 0.048, 0.078, 0.108}) {
          if (c.torn() && h > 0.09) continue;
          const double t = leg.m("ankle", -h);
          band(c, "main", leg, t - 0.0078 / LL, t + 0.0078 / LL, gap, 0.0032);
        }
        for (const double a : {0, 180, 270}) {
          const double top = c.torn() ? 0.08 : UP;
          const Pt foot0 = ring(0.034, (sgn > 0 ? a : 180 - a) * DEG);
          List<Vec3> up;
          for (const double h : spread(0.004, top, 6)) up.push_back(gear::on(leg, leg.m("ankle", -h), a * DEG, gap + 0.0016).p);
          const Vec3 low = foot0.p.clone().addScaledVector(foot0.n, 0.003);
          List<Vec3> line{low, low.clone().lerp(up[0], 0.5).addScaledVector(foot0.n, 0.003)};
          line.insert(line.end(), up.begin(), up.end());
          sweep(c.m("main"), line, Girth(0.0068, 0.0019), [&](const Vec3&, double f) { return f < 0.2 ? hb : skinAt(leg, leg.m("ankle", -lerp(0.004, top, (f - 0.25) / 0.75))); }, {.cols = 6, .caps = true, .up = a == 270 ? Vec3(1, 0, 0) : Vec3(0, 0, 1)});
        }
        // the lace up the front
        seam(sh, "lace", [&](double f) { return V2{sh.fz(lerp(0.13, 0.036, f)), 90 * DEG}; }, 0.0034, 0.0042, 12);
        List<Vec3> lace;
        for (const double h : spread(0.0, c.torn() ? 0.08 : UP, 30)) lace.push_back(gear::on(leg, leg.m("ankle", -h), FRONT + 0.15 * sin((h - 0.003) * (TAU / 0.06)), gap + 0.0042).p);
        sweep(c.m("lace"), lace, 0.004, [&](const Vec3&, double f) { return skinAt(leg, leg.m("ankle", -UP * f)); }, {.cols = 6, .caps = true});
        if (c.torn()) return;
        const Pt q = gear::on(leg, leg.m("ankle", -UP), FRONT, gap + 0.006);
        const Skin s = skinAt(leg, leg.m("ankle", -UP));
        for (const double x : {-1, 1}) sweep(c.m("lace"), {q.p, q.p + Vec3(x * 0.014, 0.006, 0.005), q.p + Vec3(x * 0.02, -0.018, 0.005)}, 0.0034, s, {.cols = 5, .caps = true});
      });
    },
  });

  registerPart({
    .id = "calcei",
    .slot = "boots",
    .filed = filed("ancient mediterranean"),
    .label = "Thonged boots",
    .about = "Closed boots of soft leather to above the ankle on a thin flat sole, bound round the foot and the ankle with long thongs knotted in front: the outdoor shoe of the ancient town.",
    .walks = {"townsfolk", "gentry", "learned", "guard", "traveller", "labourer", "rogue", "performer"},
    .channels = {{"main", {.label = "Leather", .color = "#7a4a2c", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#3a2a1e", .kind = "leather"}}, {"strap", {.label = "Thongs", .color = "#2e2018", .kind = "leather"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, CALCEI());
        const Tube& leg = sh.leg;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole", 0.0022);
        shaft(sh, "main");
        collar(sh, "main", 0.003, 0.0006);
        // two turns round the ankle, a cross over the instep, and the knot
        for (const double h : {0.034, 0.078}) shaftBand(sh, "strap", h, h + 0.013, 0.0006, 0.0018);
        for (const double s : {1, -1}) {
          shaftSeam(sh, "strap", [&](double f) { return V2{lerp(0.04, 0.085, f), FRONT + s * lerp(-1.5, 1.5, f)}; }, 0.0008, 0.0022, 10);
          seam(sh, "strap", [&](double f) { return V2{sh.fz(lerp(0.05, 0.1, f)), (90 + s * lerp(-110, 110, f)) * DEG}; }, 0.0006, 0.0022, 10);
        }
        const double tk = leg.m("ankle", -0.09);
        Vec3 nrm;
        const Vec3 out = onShaft(sh, tk, FRONT, 0.0035, &nrm);
        ball(c.m("strap"), facing(out, nrm, {0.008, 0.007, 0.005}), skinAt(leg, tk), {.rows = 4, .cols = 7});
        for (const double dx : {-1, 1}) sweep(c.m("strap"), {out, out + Vec3(dx * 0.008, -0.012, 0.004), out + Vec3(dx * 0.012, -0.03, 0.003)}, 0.0019, skinAt(leg, tk), {.cols = 4, .caps = true});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, CALCEI()); },
  });
}

void bringHeadgear() {
  registerPart({
    .id = "laurel",
    .slot = "hat",
    .filed = filed("ancient mediterranean"),
    .label = "Laurel wreath",
    .about = "A wreath of leaves bound on a stem, open over the brow and tied with a ribbon behind: a victor, a poet, a general on his day.",
    .walks = {"gentry", "performer", "learned"},
    .channels = {{"main", {.label = "Leaves", .color = "#5f7a3a", .kind = "cloth"}}, {"stem", {.label = "Stem", .color = "#6b5335", .kind = "leather"}}, {"tie", {.label = "Ribbon", .color = "#b5472e", .kind = "cloth"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.045, 0.01}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = c.t.head.m("hatLine") - 0.015;
      const auto at = [&](double deg, double s, double dt = 0, double out = 0.003) {
        const double th = FRONT + s * deg * DEG, tt = t0 + dt - 0.03 * pow(max(0, 1 - deg / 70), 1.5);
        return onHead(c, tt, th, (hairOffsetAt(c, tt, th) + out) / hs);
      };
      for (const double s : {1, -1}) {
        List<Vec3> stem;
        for (int a = 22; a <= 180; a += 8) stem.push_back(at(min(a, 180), s).p);
        sweep(c.m("stem"), stem, 0.0022 * hs, hd, {.cols = 4, .caps = true});
        // the leaves point forward to the brow, in pairs to either side of the stem
        const int N = c.torn() ? 11 : 17;
        for (int i = 0; i < N; i++) {
          const double deg = 20 + i * 9;
          const Pt q = at(deg, s, 0, 0.0048);
          const Vec3 dir = at(deg - 6, s).p.sub(q.p).normalize();
          for (const double up : c.ragged() && i % 3 == 0 ? List<double>{1} : List<double>{1, -1}) {
            const Vec3 lean = dir.clone().addScaledVector(Vec3(0, 1, 0), 0.62 * up).normalize();
            const Vec3 p = q.p.clone().addScaledVector(lean, 0.011 * hs);
            ball(c.m("main"), hair::stand(p, q.n, {0.0062 * hs, 0.0026 * hs, 0.0155 * hs}, lean), hd, {.rows = 4, .cols = 6});
          }
        }
      }
      // tied at the back, two short ends
      const Pt k = at(180, 1, 0, 0.006);
      ball(c.m("tie"), hair::stand(k.p, k.n, {0.009 * hs, 0.005 * hs, 0.008 * hs}), hd, {.rows = 4, .cols = 7});
      for (const double dx : {-1, 1}) {
        List<Vec3> pts;
        for (const double f : {0.0, 0.5, 1.0}) pts.push_back(k.p.clone().add(Vec3(dx * (0.004 + 0.012 * f) * hs, -0.05 * f * hs, -0.006 * f * hs)));
        sweep(c.m("tie"), pts, Girth(0.0014 * hs, 0.0062 * hs), hd, {.cols = 5, .caps = true, .up = Vec3(0, 0, 1)});
      }
    },
  });

  registerPart({
    .id = "nemes",
    .slot = "hat",
    .filed = filed("ancient nile"),
    .label = "Striped headcloth",
    .about = "A stiff striped cloth bound across the brow with a band, standing out in a wing behind each ear and hanging in two lappets on the chest: the Nile court, its kings and its statues.",
    .walks = {"gentry", "learned", "performer"},
    .channels = {{"main", {.label = "Cloth", .color = "#d9b04a", .kind = "cloth"}}, {"stripe", {.label = "Stripes", .color = "#2f4f8a", .kind = "cloth"}}, {"band", {.label = "Brow band", .color = "#e6c860", .kind = "metal"}}, {"ink", INK}},
    .hat = HatDef{.hair = "hide"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const double tF = head.m("hairline") - 0.005;
      // straight across the brow, up over the ears and down behind them to the nape
      const anim::Curve edge = anim::curve({{0, tF}, {42, tF}, {58, 0.64}, {78, 0.62}, {92, 0.4}, {104, 0.12}, {118, 0}, {180, 0}});
      const auto face = [=](double th) { return edge(fromFront(th)); };
      const double g = 0.007 * hs;
      // the wings: below the temples the cloth stands away from the head to the sides, widest at the jaw
      const auto wing = [=](Vec3& p, double, double th, double t) {
        const double side = smoothstep(72, 100, fromFront(th)) * (1 - 0.45 * smoothstep(140, 180, fromFront(th)));
        p.x += sign(p.x) * 0.062 * hs * side * smoothstep(0.66, 0.08, t);
        p.z -= 0.012 * hs * side * smoothstep(0.5, 0.05, t);
      };
      dome(c, "main", face, g, wing, 48, 22);
      // (it stands off the neck: its inside is seen)
      c.loft("main", "head", {.from = face, .to = 0.9, .rows = 16, .cols = 48, .offset = g - 0.003, .warp = wing, .flip = true});
      // stripes round the crown and down the wings
      for (int i = 0; i < 7; i++) {
        const double a = 0.08 + i * 0.125;
        c.loft("stripe", "head", {.from = [=](double th) { return max(a, face(th) + 0.012); }, .to = [=](double th) { return max(a + 0.05, face(th) + 0.012); }, .cols = 48, .steps = 3, .offset = g + 0.0009 * hs, .warp = wing});
      }
      hoop(c, "band", tF + 0.004, tF + 0.05, g + 0.0015 * hs, 0.002 * hs, 24, V2{FRONT - 44 * DEG, FRONT + 44 * DEG});
      const Pt boss = onHead(c, tF + 0.03, FRONT, (g + 0.004 * hs) / hs);
      ball(c.m("band"), hair::stand(boss.p, boss.n, {0.008 * hs, 0.006 * hs, 0.013 * hs}, Vec3(0, 1, 0)), c.rigid(Head), {.rows = 4, .cols = 7});
      // behind the wings it is drawn together over the nape and tied into a short tail between the shoulders
      const auto tail = [high = c.d.neckY + 0.02 * hs, low = c.d.shoulderY - (c.torn() ? 0 : 0.045)](double a) { return lerp(high, low, smoothstep(148, 164, a)); };
      CurtainOpts sheetAt{.a0 = 100, .top = 0.55, .bottom = tail, .gap = 0.0085, .thick = 0.003, .gapTop = 0.002, .join = 0.03, .hang = 0.05, .rows = 16, .cols = 44};
      curtain(c, "main", sheetAt);
      sheetAt.gap = 0.0097, sheetAt.thick = 0.002, sheetAt.rows = 28;
      for (int i = 0; i < 10; i++) {
        sheetAt.from = 0.1 + i * 0.09, sheetAt.to = 0.14 + i * 0.09;
        curtain(c, "stripe", sheetAt);
      }
      // out of the front of each wing the cloth falls over the collarbone and down the chest in a lappet, narrower as it goes;
      // it lies there when the head turns
      const double len = c.torn() ? 0.12 : 0.2;
      const Drape lay = drape(c, topLayer(c) + 0.004, topLayer(c) + 0.004, 0.1);
      const Ease wide = topEase(c);
      const Vec3 out = Vec3(0, 0.25, 1).normalize();
      for (const double s : {1, -1}) {
        const auto edgeAt = [&](double t, double a, double u) {
          Vec3 q, n;
          head.surf(t, FRONT + s * a, q, n);
          q.addScaledVector(n, g - 0.004);
          wing(q, 0, FRONT + s * a, t);
          // (from beside the neck to the edge of the wing)
          return Vec3(q.x * lerp(0.62, 0.97, u), q.y, q.z + 0.004 * hs);
        };
        List<CatmullRomCurve3> columns;
        for (int i = 0; i < 9; i++) {
          const double u = double(i) / 8;
          const auto on = [&](double k, double w) {
            const double m = 0.68 - 0.2 * k, phi = FRONT + s * lerp(m - w, m + w, u), at = len * k;
            return lay.at(phi, at, wide(phi, c.t.torso.m("chest")) * smoothstep(0.08, 0.16, at) + 0.002 + 0.0022 * abs(sin(u * PI * 3)));
          };
          columns.push_back(CatmullRomCurve3({edgeAt(0.42, 98 * DEG, u), edgeAt(0.1, 102 * DEG, u), on(0.22, 0.34), on(0.5, 0.21), on(0.76, 0.15), on(1, 0.125)}));
        }
        const auto put = [&](const Str& channel, double v0, double v1, int rows, double extra) {
          sheet(c.m(channel), rows, 8, [&](double u, double v, Vec3& p) {
            const CatmullRomCurve3& col = columns[static_cast<int>(round(u * 8))];
            p = col.getPoint(lerp(v0, v1, v));
            p.addScaledVector(out, extra);
          }, [&](const Vec3& p) { return hangSkin(c, p.y); }, out, false);
        };
        put("main", 0, 1, 22, 0);
        put("main", 1, 0, 22, -0.0025);
        for (int i = 0; i < 8; i++) put("stripe", 0.3 + i * 0.087, 0.342 + i * 0.087, 2, 0.0014);
      }
    },
  });

  registerPart({
    .id = "galea",
    .slot = "hat",
    .filed = filed("ancient mediterranean"),
    .label = "Crested helmet",
    .about = "An iron helmet with a brow band, hinged cheek pieces, a broad guard over the neck and a crest of dyed horsehair from front to back: a soldier or an officer of an ancient army.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Iron", .color = "#9aa0a6", .kind = "metal"}}, {"trim", {.label = "Brass bands", .color = "#b8923f", .kind = "metal"}}, {"crest", {.label = "Crest", .color = "#a8322a", .kind = "fur"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = hats::gapOf(c, line - 0.03) + 0.003;
      const bool torn = c.torn();
      dome(c, "main", line - 0.02, g, {}, 40, 18);
      hoop(c, "trim", line - 0.03, line + 0.035, g + 0.0012, 0.003, 40);
      // the guard over the nape sweeps out like the brim of a hat; a dented one has it bent up on one side
      const double W = 1.25;
      c.loft("main", "head", {.from = line - 0.3, .to = line - 0.015, .rows = 6, .cols = 24, .theta = V2{BACK - W, BACK + W}, .offset = [=, &c](double k, double th) { return g + 0.001 + 0.045 * hs * pow(1 - k, 2) * cos(((th - BACK) / W) * 1.2) * (c.torn() && th > BACK ? 0.5 : 1); }, .lipStart = 0.004});
      piping(c, "trim", "head", [&](double f) { return V2{line - 0.3, BACK - W + 2 * W * f}; }, [&](double th) { return g + 0.001 + 0.045 * hs * cos(((th - BACK) / W) * 1.2) * (torn && th > BACK ? 0.5 : 1); }, 0.0026, 20, 4);
      // cheek pieces in front of the ears, tied under the chin
      for (const double s : {1, -1}) {
        const double mid = FRONT + s * 54 * DEG, w = 17 * DEG;
        c.loft("main", "head", {.from = [=](double th) { return 0.1 + 0.14 * pow(abs(th - mid) / w, 2); }, .to = line - 0.02, .rows = 10, .cols = 8, .theta = V2{mid - w, mid + w}, .offset = [=](double k) { return g + 0.0015 - 0.003 * (1 - k); }, .lipStart = 0.004});
        rivets(c, "trim", "head", line - 0.06, {mid}, g + 0.003, 0.005 * hs);
        rivets(c, "trim", "head", 0.22, {mid}, g + 0.001, 0.0036 * hs);
      }
      piping(c, "ink", "head", [](double f) { return V2{0.085, FRONT + lerp(-50, 50, f) * DEG}; }, 0.004 * hs, 0.0014, 12, 3);
      // the crest: a holder along the crown and the hair standing out of it
      const List<Vec3> ridgeLine = overTop(c, line + 0.05, line - 0.02, g + 0.004, 18);
      sweep(c.m("trim"), ridgeLine, Girth(0.004 * hs, 0.006 * hs), hd, {.cols = 5, .caps = true, .up = X});
      const double tall = (torn ? 0.02 : c.ragged() ? 0.03 : 0.038) * hs;
      const List<Vec3> hair = overTop(c, line + 0.04, line - 0.01, g + 0.008 + tall, 18);
      sweep(c.m("crest"), hair, [&](double f) { return Girth(0.0075 * hs, tall * (0.75 + 0.25 * sin(PI * f))); }, hd, {.cols = 8, .caps = true, .up = X});
    },
  });
}

void bringTrappings() {
  registerPart({
    .id = "cestus",
    .slot = "gloves",
    .filed = filed("ancient mediterranean"),
    .label = "Fist thongs",
    .about = "Long leather thongs wound round the fist and halfway up the forearm, with a hard band across the knuckles: a boxer of the arena.",
    .walks = {"performer", "rogue"},
    .tags = {"onhand"},
    .channels = {{"main", {.label = "Leather", .color = "#6b4a30", .kind = "leather"}}, {"strap", {.label = "Thongs", .color = "#3a2a1c", .kind = "leather"}}, {"pad", {.label = "Knuckle band", .color = "#8a8478", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      const double base = sleeveGap(c) + PALM;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube &h = c.tube("hand", side), &arm = c.tube("arm", side);
        const Skin& hb = c.rigid(boots::sideBone(side, "Hand"));
        c.loft("main", h, {.from = 0, .to = h.m("knuckles", -0.004 * hs), .rows = 24, .offset = PALM, .lipEnd = 0.003});
        // turns round the hand, and wider-spaced ones up the forearm
        for (const double m : {0.02, 0.045}) band(c, "strap", h, h.m("wrist", m * hs), h.m("wrist", (m + 0.012) * hs), PALM + 0.0006, 0.0016);
        const int n = c.torn() ? 3 : 5;
        for (int i = 0; i < n; i++) {
          const double tw = arm.m("wrist", -0.012 - i * 0.026), dt = 0.006 / arm.length;
          c.loft("strap", arm, {.from = tw - dt, .to = tw + dt, .steps = 3, .offset = [=](double k) { return base + 0.0008 + 0.0018 * pow(max(0, sin(PI * k)), 0.4); }});
        }
        List<Vec3> guard;
        for (const Finger f : FINGERS) if (f != Finger::Thumb) guard.push_back(digit(c, f, sgn).on(-0.006 * hs, 0, PALM + 0.0016));
        boots::strap(c.m("pad"), guard, hb, 0.0085 * hs, 0.003, X, {.caps = true, .cols = 6});
      });
    },
  });

  registerPart({
    .id = "manica",
    .slot = "arms",
    .filed = filed("ancient mediterranean"),
    .label = "Arm guard",
    .about = "A guard for the sword arm alone, from under the shoulder to the wrist: narrow curved plates that lap over each other like a lobster's tail, riveted down the outside to the padded sleeve they ride on. The other arm is bare. A torn one has lost the plates above the elbow.",
    .walks = {"performer", "guard", "rogue"},
    .channels = {{"main", {.label = "Plates", .color = "#8f8a7c", .kind = "metal"}}, {"trim", {.label = "Plate edges", .color = "#5a564c", .kind = "metal"}}, {"pad", {.label = "Padded sleeve", .color = "#b89a6a", .kind = "cloth"}}, {"rivets", {.label = "Rivets", .color = "#c9a44a", .kind = "metal"}}, {"strap", {.label = "Ties", .color = "#3a2a1c", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      c.sides([&](Side side, double sgn, SideBone) {
        if (sgn > 0) return;
        const Tube& tube = c.tube("arm", side);
        const double g = max(armGap(c, true), armGap(c)) + 0.002;
        const double t0 = arm.m("shoulder", 0.085), t1 = arm.m("wrist", -0.012);
        const int N = 8;
        // the sleeve shows at both ends and between plates that have gone
        c.loft("pad", tube, {.from = t0 - 0.012 / AL, .to = t1 + 0.008 / AL, .rows = 30, .offset = [=](double k) { return g + 0.0012 * abs(sin(k * N * PI)); }, .lipStart = 0.004, .lipEnd = 0.003});
        for (int i = 0; i < N; i++) {
          if (c.torn() ? i > 0 && i < 4 : c.ragged() && i == 2) continue;
          // each plate laps over the one below it, its lower edge standing proud
          const double a = lerp(t0, t1, double(i) / N), b = lerp(t0, t1, (i + 1.16) / N), top = i ? 0 : 0.004;
          c.loft("main", tube, {.from = a, .to = min(b, t1), .steps = 5, .offset = [=](double k) { return g + 0.003 + top * (1 - k) + 0.011 * k * k * k; }, .lipStart = 0.003, .lipEnd = 0.008});
          piping(c, "trim", tube, [&](double u) { return V2{min(b, t1), u * TAU}; }, g + 0.0125, 0.0034, 20, 5);
          rivets(c, "rivets", tube, lerp(a, b, 0.62), {105 * DEG, 165 * DEG}, g + 0.0075, 0.0042);
        }
        // tied round at the top and above the wrist
        for (const double t : {t0 + 0.02 / AL, t1 - 0.018 / AL}) band(c, "strap", tube, t - 0.005 / AL, t + 0.005 / AL, g + 0.0085, 0.002);
      });
    },
  });

  registerPart({
    .id = "shoulderguard",
    .slot = "shoulders",
    .filed = filed("ancient mediterranean"),
    .label = "Shoulder guard",
    .about = "One tall plate of bronze on the left shoulder alone, strapped across the chest and round the arm: it stands up past the ear and leans away from the head, so that a turn of the shoulder puts it between a blow and the neck. The fighter with the net and the fork, who carries no shield. A torn one has been cut down to half its height.",
    .walks = {"performer", "guard", "rogue"},
    .channels = {{"main", {.label = "Plate", .color = "#b08a45", .kind = "metal"}}, {"trim", {.label = "Rim & rivets", .color = "#d9bd6a", .kind = "metal"}}, {"strap", {.label = "Straps", .color = "#5a3d26", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& arm = c.t.armL;
      const double A = upperArmGap(c);
      // the foot of the plate goes with the arm; the top stands with the collar bone, or it would swing out as the arm comes down
      List<Skin> skins;
      for (const double h : spread(0, 1, 9)) skins.push_back(mixSkin({{LeftDeltoid, lerp(0.5, 0.08, h)}, {LeftShoulder, lerp(0.5, 0.92, h)}}));
      const auto sk = [&](double h) { return skins[static_cast<int>(round(clamp(h, 0, 1) * 8))]; };
      const double Rr = arm.ring(arm.m("shoulder")).r[2] + A + 0.012, tilt = 0.5, span = 80 * DEG, tall = c.torn() ? 0.06 : 0.14;
      const Vec3 C(d.shX + 0.012, d.shoulderY - 0.03, 0);
      const Vec3 L(cos(tilt), -sin(tilt), 0), U(sin(tilt), cos(tilt), 0), Z(0, 0, 1), UP = Vec3(0.12, 1, 0).normalize();
      const auto radial = [&](double phi) { return U.clone().multiplyScalar(cos(phi)).addScaledVector(Z, sin(phi)); };
      // v runs up the plate: from round the upper arm, in over the point of the shoulder, and up and out beside the head, highest over the top
      const auto at = [&](double phi, double v, double dr) {
        return C.clone().addScaledVector(L, 0.09 - 0.1 * v).addScaledVector(radial(phi * (1 - 0.12 * v)), Rr + dr + 0.012 * v * v).addScaledVector(UP, tall * pow(v, 1.5) * pow(cos(phi * 0.9), 0.8));
      };
      // round the sheet: up its outside, and down its inside
      const int K = 9, rows = 22;
      const auto place = [&](double u) { return static_cast<int>(round(u * 2 * K)) % (2 * K); };
      const auto hOf = [&](double u) { const int j = place(u); return j >= K ? 1 - double(j - K) / (K - 1) : double(j) / (K - 1); };
      Vec3 hint;
      sheet(c.m("main"), rows, 2 * K, [&](double u, double v, Vec3& out) {
        const bool inner = place(u) >= K;
        const double h = hOf(u), phi = lerp(span, -span, v), th = 0.006 * min(1, 6 * min(v, 1 - v));
        out.copy(at(phi, h, inner ? -th : 0));
        hint.copy(radial(phi)).multiplyScalar(inner ? -1 : 1).addScaledVector(L, (0.5 - h) * 0.6);
      }, [&](const Vec3&, double u) { return sk(hOf(u)); }, [&] { return hint; }, true);
      // a rolled rim up the front edge, over the top and down the back, and a ridge beaten up the middle
      List<Vec3> rim;
      for (const double v : spread(0, 1, 7)) rim.push_back(at(span, v, -0.002));
      const List<double> over = spread(span, -span, 18);
      for (size_t i = 1; i + 1 < over.size(); i++) rim.push_back(at(over[i], 1, -0.002));
      for (const double v : spread(1, 0, 7)) rim.push_back(at(-span, v, -0.002));
      sweep(c.m("trim"), rim, 0.0052, [&](const Vec3&, double f) { return sk(4 * min(f, 1 - f)); }, {.cols = 6, .caps = true});
      List<Vec3> lower, middle;
      for (const double phi : spread(span, -span, 16)) lower.push_back(at(phi, 0, -0.001));
      sweep(c.m("trim"), lower, 0.0046, sk(0), {.cols = 5, .caps = true});
      for (const double v : spread(0.12, 0.9, 8)) middle.push_back(at(0, v, 0.001));
      sweep(c.m("main"), middle, 0.0058, [&](const Vec3&, double f) { return sk(lerp(0.12, 0.9, f)); }, {.cols = 5, .caps = true});
      for (const double phi : {-52 * DEG, -26 * DEG, 26 * DEG, 52 * DEG}) stud(c.m("trim"), at(phi, 0.2, 0.001), radial(phi), 0.0056, sk(0.2));
      // one strap across the chest and under the right arm, one round the upper arm
      const SlingAt sl = sling(c, {.hi = d.shoulderY + 0.02, .lo = d.chestY - 0.03, .top = 8 * DEG});
      slingStrap(c, "strap", [&](double th) { return sl(th); }, 0.015);
      const double ta = arm.m("shoulder", 0.1);
      gear::strap(c, "strap", arm, ta - 0.013, ta + 0.013, A, 0.004);
      const Pt b = sl(FRONT + 8 * DEG, 0.005);
      stud(c.m("trim"), b.p, b.n, 0.0075, c.rigid(Chest));
    },
  });

  registerPart({
    .id = "armlets",
    .slot = "arms",
    .filed = filed("ancient"),
    .label = "Armlets",
    .about = "A broad band of gold round each upper arm with a raised rim and a stone set in it, and two thin bangles at each wrist: riches worn where they can be seen, from the Nile to the northern halls. A torn pair is one armlet short.",
    .walks = {"gentry", "performer", "guard", "learned"},
    .channels = {{"main", {.label = "Bands", .color = "#d9b04a", .kind = "metal"}}, {"trim", {.label = "Rims & bangles", .color = "#b8892e", .kind = "metal"}}, {"gem", {.label = "Stones", .color = "#2f7a9a", .kind = "glass"}}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double g = armGap(c) - 0.001, gw = armGap(c, true) - 0.001;
        for (const double m : c.ragged() ? List<double>{0.03} : List<double>{0.022, 0.04}) band(c, "trim", tube, arm.m("wrist", -m), arm.m("wrist", -m - 0.009), gw, 0.0035);
        if (c.torn() && sgn > 0) return;
        const double t = arm.m("bicep", 0.01), hw = 0.019 / AL;
        band(c, "main", tube, t - hw, t + hw, g, 0.003);
        for (const double s : {-1, 1}) band(c, "trim", tube, t + s * hw - 0.004 / AL, t + s * hw + 0.004 / AL, g + 0.0012, 0.0036);
        rivets(c, "gem", tube, t, {90 * DEG}, g + 0.0034, 0.0085);
      });
    },
  });

  registerPart({
    .id = "anklets",
    .slot = "legs",
    .filed = filed("ancient"),
    .label = "Anklets",
    .about = "Two rings of metal above each ankle, one broad and one thin, that knock together at a step: a dancer, a bride, a temple servant, anyone barefoot or sandalled with something to show. A ragged pair has only the broad rings.",
    .walks = {"performer", "gentry", "townsfolk"},
    .channels = {{"main", {.label = "Rings", .color = "#d9b04a", .kind = "metal"}}, {"trim", {.label = "Thin rings", .color = "#b8892e", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double g = shinGap(c) + 0.0005;
        const double t = leg.m("ankle", -0.052);
        band(c, "main", tube, t - 0.008 / L, t + 0.008 / L, g, 0.0042);
        if (!c.ragged()) band(c, "trim", tube, t - 0.02 / L, t - 0.013 / L, g, 0.0034);
      });
    },
  });

  registerPart({
    .id = "usekh",
    .slot = "neck",
    .filed = filed("ancient nile"),
    .label = "Broad collar",
    .about = "A wide collar of beads in bright rows that covers the shoulders and the top of the chest, a row of drops along its edge: Nile finery for anyone who can afford it.",
    .walks = {"gentry", "learned", "performer", "townsfolk"},
    .channels = {{"main", {.label = "Gold rows", .color = "#d9b04a", .kind = "metal"}}, {"beads", {.label = "Blue rows", .color = "#2f7a9a", .kind = "plastic"}}, {"accent", {.label = "Red row & drops", .color = "#b5472e", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const double g = topGap(c) + 0.0025;
      const ShoulderClear clear = shoulderClear(c, g);
      const double upper = t.m("neckBase", -0.012);
      const auto lower = [t = &t](double th) { return t->m("neckBase", -0.074 - 0.022 * near(th, FRONT, 0.9) + 0.012 * near(th, BACK, 0.9)); };
      struct Row { const char* channel; double a, b; };
      for (const auto& [ch, a, b] : List<Row>{{"main", 0, 0.2}, {"beads", 0.2, 0.5}, {"accent", 0.5, 0.64}, {"beads", 0.64, 0.86}, {"main", 0.86, 1}}) {
        c.loft(ch, "torso", {.from = [=, a = a](double th) { return lerp(lower(th), upper, a); }, .to = [=, b = b](double th) { return lerp(lower(th), upper, b); }, .cols = 40, .steps = 3, .offset = [=](double k) { return g + 0.0016 * sqrt(max(0, sin(PI * k))); }, .warp = [=](Vec3& p) { clear(p); }});
      }
      const int n = c.torn() ? 6 : 11;
      for (int i = 0; i < n; i++) {
        const double th = FRONT + ((i + 0.5) / 11 - 0.5) * 2.4;
        rivets(c, "accent", t, lower(th) - 0.006 / L, {th}, g, 0.0046);
      }
    },
  });
}

void bringMore() {
  registerPart({
    .id = "thorax",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Muscle cuirass",
    .about = "A breast and a back plate of bronze beaten to the shape of the body they cover, hinged at the sides and held by shoulder straps, flaring at the waist over two rows of stiffened linen strips and a short tunic: the citizen in the line of shields, an officer, a hero on a vase.",
    .walks = {"guard", "gentry"},
    .tags = {"armor", "skirted", "halfsleeves"},
    .channels = {
      {"main", {.label = "Bronze", .color = "#b08a45", .kind = "metal"}},
      {"trim", {.label = "Rims & studs", .color = "#d9bd6a", .kind = "metal"}},
      {"under", {.label = "Tunic", .color = "#e6dcc0"}},
      {"strap", {.label = "Linen strips", .color = "#ece6d6", .kind = "cloth"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const double L = t.length, A = LAYER.armor - 0.004, U = LAYER.top;
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.014);
      underBriefs(c, "under");
      bodice(c, "under", waist, neck, U);
      const double end = c.t.armL.m("bicep", 0.04);
      const Fit sl = fitted(c, U, {.tight = 0.004, .slack = 0.005});
      fittedSleeves(c, "under", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      const SkirtOpts tunic = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.28, .offset = U, .flare = 0.05, .pleats = 8, .pleatDepth = 0.007, .cols = 60});
      skirt(c, "under", tunic);
      skirtLines(c, "ink", tunic, pleatLines(tunic), {0.85, 0.96});
      // the shell: one skin of bronze from the belt to the collar, swelling over the breast and flaring out at its foot
      const double g0 = t.m("belt", 0.0), chest = t.m("chest", 0.02);
      const Line top = [=](double th) { return neck(th) - 0.012 / L; };
      const Fit shell = [=](double th, double tt) {
        const double k = clamp((tt - g0) / (top(th) - g0), 0, 1);
        const double breast = 0.006 * (near(th, FRONT - 0.42, 0.4) + near(th, FRONT + 0.42, 0.4)) * near(tt, chest, 0.07 / L + 0.06);
        return A - 0.002 + 0.009 * pow(1 - k, 6) + breast - 0.003 * k;
      };
      c.loft("main", "torso", {.from = g0, .to = top, .rows = 30, .cols = 48, .offset = [=](double, double th, double tt) { return shell(th, tt); }, .lipStart = 0.006, .lipEnd = 0.006});
      piping(c, "trim", t, [&](double f) { return V2{top(f * TAU), f * TAU}; }, [&](double th, double tt) { return shell(th, tt) - 0.001; }, 0.0034, 40, 5);
      piping(c, "trim", t, [&](double f) { return V2{g0 + 0.003 / L, f * TAU}; }, [&](double th, double tt) { return shell(th, tt) + 0.001; }, 0.0036, 44, 5);
      // the body drawn on it: the line under each breast, the furrow down the middle, the arch of the ribs, three bands of the belly
      const Fit on = [=](double th, double tt) { return shell(th, tt) + 0.0006; };
      for (const double s : {1, -1}) {
        strokes(c, "ink", "torso", on, {{chest - 0.045 / L, chest - 0.062 / L, FRONT + s * 0.1, FRONT + s * 0.5}, {chest - 0.062 / L, chest - 0.03 / L, FRONT + s * 0.5, FRONT + s * 0.82}}, {.width = 0.0026, .n = 10});
        strokes(c, "ink", "torso", on, {{chest - 0.09 / L, t.m("waist", 0.01), FRONT + s * 0.12, FRONT + s * 0.46}}, {.width = 0.002, .n = 10});
        for (const double d : {0.02, -0.03}) strokes(c, "ink", "torso", on, {{t.m("waist", d), t.m("waist", d - 0.004), FRONT + s * 0.05, FRONT + s * 0.3}}, {.width = 0.0016, .n = 6});
        strokes(c, "ink", "torso", on, {{t.m("chest", -0.02), t.m("waist", 0.02), BACK + s * 0.3, BACK + s * 0.12}}, {.width = 0.002, .n = 8});
      }
      strokes(c, "ink", "torso", on, {{t.m("belt", 0.04), chest - 0.03 / L, FRONT, FRONT}, {t.m("belt", 0.03), t.m("shoulder", -0.05), BACK, BACK}}, {.width = 0.0016, .taper = false});
      // side hinges, and the straps over the shoulders tied down to a stud on each breast
      for (const double side : {0.0, PI})
        for (const double d : {0.03, 0.1}) band(c, "trim", "torso", t.m("belt", d), t.m("belt", d + 0.022), A, 0, {.cols = 3, .theta = V2{side - 0.1, side + 0.1}, .offset = [=](double, double th, double tt) { return shell(th, tt) + 0.002; }});
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        piping(c, "main", "torso", [&](double f) { return V2{lerp(top(FRONT + s * 0.5) + 0.004 / L, chest + 0.035 / L, f), FRONT + s * lerp(0.62, 0.4, f)}; }, [&](double th, double tt) { return shell(th, min(tt, top(th))) + 0.002; }, 0.008, 6, 5);
        rivets(c, "trim", "torso", chest + 0.03 / L, {FRONT + s * 0.4}, [&](double th, double tt) { return shell(th, tt) + 0.005; }, 0.007);
      }
      // two rows of strips under the flare, the upper lapping the lower
      const Across low = stripsOver(c, "strap", tunic, 0.2, 20, 0.006);
      if (!c.ragged()) low("trim", 0.9, 1);
      stripsOver(c, "strap", tunic, 0.1, 20, 0.0115, 0.5);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.04))); },
  });

  registerPart({
    .id = "corinthian",
    .slot = "hat",
    .filed = filed("ancient mediterranean"),
    .label = "Closed crested helmet",
    .about = "A helmet beaten from one sheet of bronze that covers the whole head: almond holes for the eyes, a long guard down the nose, a slit before the mouth, cheeks that nearly meet, and a tall crest of horsehair from the brow to the nape.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Bronze", .color = "#b08a45", .kind = "metal"}}, {"trim", {.label = "Rims & crest box", .color = "#d9bd6a", .kind = "metal"}}, {"crest", {.label = "Crest", .color = "#a8322a", .kind = "fur"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.005;
      // the skull, down to the brow in front; then the walls: all round the back and the sides to the jaw, and forward
      // over the cheeks, leaving the eyes, and a slit from the nose guard down
      const double BROW = 0.58;
      dome(c, "main", BROW, g, {}, 44, 18);
      const double SLIT = 0.11, EYE = 0.62, low = c.torn() ? 0.12 : 0.04;
      const auto wall = [=](double k, double th) { return g + 0.001 + 0.01 * hs * pow(1 - k, 2) * (1 - near(th, FRONT, 1.2)); };
      for (const double s : {1, -1}) {
        const double a0 = FRONT + s * SLIT, a1 = FRONT + s * PI;
        // (the eye: the top of the wall drops in a curve between the nose guard and the temple)
        const auto topOf = [=](double th) {
          const double d = abs(th - FRONT);
          return BROW + 0.012 - 0.2 * near(d, (SLIT + EYE) / 2 + 0.03, 0.27) * (d < EYE + 0.12 ? 1 : 0);
        };
        c.loft("main", "head", {.from = [=](double th) { return low + 0.05 * near(abs(th - FRONT), 0, 0.5); }, .to = topOf, .rows = 12, .cols = 26, .theta = s > 0 ? V2{a0, a1} : V2{a1, a0}, .offset = wall, .lipStart = 0.005});
        piping(c, "trim", "head", [&](double f) {
          const double th = FRONT + s * lerp(SLIT + 0.02, EYE + 0.1, f);
          return V2{topOf(th) + 0.004, th};
        }, g + 0.002, 0.0026 * hs, 14, 4);
        piping(c, "trim", "head", [&](double f) { return V2{lerp(low + 0.05, 0.36, f), FRONT + s * (SLIT + 0.012)}; }, [&](double th) { return wall(0.3, th) + 0.001; }, 0.0026 * hs, 8, 4);
      }
      // the nose guard, down from the brow between the eyes
      c.loft("main", "head", {.from = 0.32, .to = BROW + 0.012, .rows = 6, .cols = 4, .theta = V2{FRONT - 0.085, FRONT + 0.085}, .offset = [=](double k) { return g + 0.002 + 0.034 * hs * pow(1 - k, 1.2); }, .lipStart = 0.004});
      piping(c, "trim", "head", [&](double f) { return V2{low + 0.012, FRONT + SLIT + 0.05 + (TAU - 2 * SLIT - 0.1) * f}; }, [&](double th) { return wall(0.02, th) + 0.001; }, 0.003 * hs, 30, 4);
      // the crest
      const List<Vec3> ridgeLine = overTop(c, line + 0.06, line - 0.16, g + 0.006, 20);
      sweep(c.m("trim"), ridgeLine, Girth(0.005 * hs, 0.008 * hs), hd, {.cols = 5, .caps = true, .up = X});
      const double tall = (c.torn() ? 0.025 : c.ragged() ? 0.04 : 0.055) * hs;
      const List<Vec3> hair = overTop(c, line + 0.05, line - 0.15, g + 0.012 + tall, 20);
      sweep(c.m("crest"), hair, [&](double f) { return Girth(0.008 * hs, tall * (0.7 + 0.3 * sin(PI * f))); }, hd, {.cols = 8, .caps = true, .up = X});
    },
  });

  registerPart({
    .id = "mantle",
    .slot = "cape",
    .filed = filed("ancient mediterranean"),
    .label = "Mantle over one shoulder",
    .about = "A great rectangle of wool wound round the body over whatever is worn: over the left shoulder and down that arm, across the back, under the right arm and across the chest, a border along its edge and its end falling to the knee. A philosopher, a prophet, an elder, a citizen in the street.",
    .channels = {{"main", {.label = "Wool", .color = "#c9b48a"}}, {"trim", {.label = "Border", .color = "#7a3b2e"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube* t = &c.t.torso;
      const Dims& d = c.d;
      const double gap = topGap(c) + 0.012;
      const ShoulderClear clear = shoulderClear(c, gap);
      // high on the left shoulder, low under the right arm; its lower edge at the hips all round
      const auto u = [](double th) { return pow((1 + cos(th)) / 2, 0.75); };
      const double lo = t->m("waist", -0.085);
      const Line hi = [=, w = t->m("waist", 0.07), n = t->m("neckBase", -0.014)](double th) { return lerp(w, n, u(th)); };
      const auto fold = [=](double k, double th) { return 0.0055 * pow(sin(k * PI * 4.5), 2) * sin(PI * min(1, k * 1.2)) + 0.007 * sin(PI * k) * (1 - 0.5 * u(th)); };
      Sink& wool = c.m("main");
      const int from = wool.count();
      c.loft("main", "torso", {.from = lo, .to = hi, .rows = 24, .cols = 56, .lipStart = 0.006, .lipEnd = 0.006, .warp = [=](Vec3& p, double k, double th, double tt) {
        Vec3 n;
        t->surf(tt, th, p, n);
        clear(p.addScaledVector(n, gap + fold(k, th) + 0));
      }, .tear = false});
      // the end of it lies over the left arm to the elbow, in one with what is on the shoulder
      const Tube& arm = c.tube("arm", Side::L);
      const double a0 = arm.m("shoulder", 0.02), a1 = arm.m("elbow", 0.015), A = max(gap, sleeveGap(c) + 0.005);
      const Fit over = [=](double th, double tt) {
        const double k = clamp((tt - a0) / (a1 - a0), 0, 1);
        return A + 0.003 * sin(th * 5 + k * 6) * k + 0.008 * k * k;
      };
      c.bodies["main"] = {.off = [=](double th, double tt) { return gap + fold(clamp((tt - lo) / (hi(th) - lo), 0, 1), th); }, .sink = &wool, .from = from, .to = wool.count()};
      shoulderCaps(c, "main", A, hi, false, Side::L);
      sleeveTube(c, "main", arm, a1, over, {.rows = 16, .lip = 0.008});
      armholeSeam(c, "main", over, 0.003, Side::L);
      c.loft("trim", arm, {.from = lerp(a0, a1, 0.9), .to = lerp(a0, a1, 0.985), .cols = 20, .steps = 2, .offset = [=](double, double th, double tt) { return over(th, tt) + 0.0014; }, .tear = false});
      // (the border goes over the shoulder on the cloth as that lies there)
      const auto lies = shoulderPoint(c);
      const auto side = [shX = d.shX](const Vec3& p) { return smoothstep(shX - 0.06, shX + 0.02, p.x); };
      c.loft("trim", "torso", {.from = [=](double th) { return lerp(lo, hi(th), 0.86); }, .to = [=](double th) { return lerp(lo, hi(th), 0.97); }, .rows = 4, .cols = 64, .warp = [=](Vec3& p, double k, double th, double tt) {
        const double g = gap + fold(0.86 + 0.11 * k, th);
        Vec3 n;
        t->surf(tt, th, p, n);
        p = clear(lies(th, tt, lerp(g, max(g, A), side(p)) + 0.0024));
      }, .tear = false});
      for (const double i : {2, 4, 6}) {
        const double f = i / 9;
        piping(c, "ink", *t, [&](double g) { return V2{lerp(lo, hi(g * TAU), f), g * TAU}; }, [&](double th) { return gap + fold(f, th) + 0.0008; }, 0.0011, 56, 3);
      }
      // wound round the hips and let fall: to the knee on the left, gathered up higher on the right; a ragged one is shorter, a torn one open at the right hip
      const bool ragged = c.ragged();
      SkirtOpts shape{.top = t->sOf(lo) + 0.012, .hem = (d.ankleY + d.legL) - 0.05 + (ragged ? 0.06 : 0), .offset = gap + 0.009, .flare = 0.2, .pleats = 6, .pleatDepth = 0.03, .sharp = true, .hemFn = [=, &c](double th) { return -0.13 * near(th, PI - 0.4, 1.4) - (c.ragged() ? 0.025 * abs(sin(th * 5.3)) : 0); }, .cols = 48, .bloom = 0.004, .clear = 0.034, .seat = 0.09};
      if (c.torn()) shape.theta = V2{PI - 0.1 + 0.55, PI - 0.1 - 0.55 + TAU};
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.93, 0.985}, .extra = 0.002, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.1, 0.9});
    },
  });

  registerPart({
    .id = "pinnedcloak",
    .slot = "cape",
    .filed = filed("ancient"),
    .label = "Cloak pinned at the shoulder",
    .about = "A square of heavy wool thrown round the body and pinned with a round brooch on the right shoulder: it hangs to the knee down the back and over the left side, and leaves the right arm free. A soldier off duty, a rider, a herdsman, a messenger on the road.",
    .channels = {{"main", {.label = "Wool", .color = "#8a3a2e"}}, {"lining", {.label = "Inside", .color = "#6a2c24"}}, {"trim", {.label = "Border", .color = "#d9c08a"}}, {"clasp", {.label = "Brooch", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double PIN = PI - 0.95, L = t.length;
      const bool torn = c.torn();
      CloakSpec spec{.hemY = (d.ankleY + d.legL) - 0.02, .hemW = 0.25, .folds = 3, .foldDepth = 0.026, .lean = 0.02, .ink = "ink"};
      if (c.ragged()) spec.hemFn = [=](double a) { return 1 - 0.05 * abs(sin(a * 7)) - (torn ? 0.12 * smoothstep(0.2, 0.7, a) : 0); };
      const Cloak k = cloak(c, "main", "lining", spec);
      // the front of it: from the brooch across the chest and down the left side, its edge slanting away from the right arm
      const double lo = t.m("waist", -0.075);
      const auto front = [=, edge = k.edge](double th) { return lerp(lo, edge(th), smoothstep(FRONT - 0.5, PIN - 0.1, th)); };
      const auto fold = [](double kk, double th) { return 0.004 * pow(sin(th * 3.2 + 0.4), 2) * (1 - kk); };
      c.loft("main", "torso", {.from = front, .to = [=, edge = k.edge](double th) { return edge(th) + 0.004 / L; }, .rows = 14, .cols = 30, .theta = V2{-1.25, PIN - 0.08}, .lipStart = 0.006, .warp = [=, yoke = k.yoke](Vec3& p, double kk, double th, double tt) { p = yoke(tt, th, (th < -0.4 ? -0.004 : fold(kk, th) + 0.001) + 0.009 * (1 - kk) * (1 - kk)); }, .tear = false}); // (round the back it lies under the cloth that hangs there, so that no gap opens when that swings)
      c.loft("trim", "torso", {.from = front, .to = [=](double th) { return front(th) + 0.02 / L; }, .rows = 2, .cols = 30, .theta = V2{-1.25, PIN - 0.08}, .warp = [=, yoke = k.yoke](Vec3& p, double, double th, double tt) { p = yoke(tt, th, (th < -0.4 ? -0.004 : fold(0, th) + 0.001) + 0.009 + 0.0016); }, .tear = false});
      // and below the hip on the left, down to the knee
      const SkirtOpts shape{.top = t.sOf(lo) + 0.012, .hem = (d.ankleY + d.legL) - 0.02 + (c.ragged() ? 0.05 : 0), .offset = k.gap + 0.011, .flare = 0.16, .pleats = 3, .pleatDepth = 0.024, .theta = V2{-1.25, FRONT - 0.5}, .hemFn = [](double th) { return -0.07 * smoothstep(0.2, FRONT - 0.5, th); }, .cols = 22, .clear = 0.034};
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.93, 0.985}, .extra = 0.002, .lip = 0}));
      // the brooch on the right collarbone, over the edge of the cloth, and the pin through it
      Vec3 p = k.yoke(k.edge(PIN) + 0.014 / t.length, PIN - 0.1, 0.013), at, n;
      t.surf(k.edge(PIN), PIN - 0.1, at, n);
      ball(c.m("clasp"), facing(p, n, {0.021, 0.021, 0.006}), c.rigid(Chest), {.rows = 5, .cols = 12});
      ball(c.m("clasp"), facing(p.clone().addScaledVector(n, 0.004), n, {0.009, 0.009, 0.006}), c.rigid(Chest), {.rows = 4, .cols = 8});
      p.addScaledVector(n, 0.006);
      sweep(c.m("clasp"), {p + Vec3(0.02, 0.016, 0), p + Vec3(-0.02, -0.016, 0)}, 0.0022, c.rigid(Chest), {.cols = 4, .caps = true});
    },
  });

  registerPart({
    .id = "stola",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Stola and palla",
    .about = "A long gown girdled high under the breast, its short sleeves caught along the arm with pins, a border at its foot, and over it a broad wrap brought from the left shoulder across the body to the right hip and round the back: a married woman of the ancient city, a matron at her door, a lady in a litter.",
    .walks = {"townsfolk", "gentry", "learned"},
    .frame = "feminine",
    .tags = {"skirted", "halfsleeves"},
    .channels = {{"main", {.label = "Gown", .color = "#e6dcc0"}}, {"wrap", {.label = "Wrap", .color = "#7a3a5a"}}, {"trim", {.label = "Borders", .color = "#b8862f"}}, {"cord", {.label = "Girdle", .color = "#b8862f", .kind = "cloth"}}, {"pins", {.label = "Pins", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top;
      const double waist = t.m("waist", -0.03), high = t.m("chest", -0.085);
      const Line neck = neckline(c, 0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      const double end = arm.m("bicep", 0.03);
      const Fit sl = fitted(c, O, {.tight = 0.006, .slack = 0.008});
      fittedSleeves(c, "main", end, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const Fit on = [=](double th, double tt) { return sl(th, tt) + 0.0015; };
        rivets(c, "pins", tube, lerp(arm.m("shoulder", 0.03), end, 0.5), {90 * DEG}, on, 0.006);
        if (!c.torn()) rivets(c, "pins", tube, end - 0.02 / arm.length, {90 * DEG}, on, 0.006);
      });
      girdle(c, "cord", high, O + 0.002, 0.0036, 0.12);
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.16 : 0.045, .offset = O, .flare = 0.24, .pleats = 14, .pleatDepth = 0.018, .cols = 60, .clear = 0.02, .seat = 0.08});
      if (c.ragged()) shape.hemFn = [](double th) { return -0.02 * abs(sin(th * 4.5)); };
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.94, 1}, .extra = 0.0026}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.06, 0.9});
      // the wrap: a broad band of cloth that goes round the body on a slant, highest over the left shoulder
      const double mid = t.m("waist", 0.075), amp = (t.m("collar", 0.0) - t.m("waist", -0.06)) / 2, half = 0.1 / L;
      const LoHi wrap = overLeft(strapLine(c, 0.13, 0.03, 0.02, 1, 0.044), [=](double th) { return mid + amp * cos(th) - half; }, [=](double th) { return mid + amp * cos(th) + half; });
      const Fit W = [=](double th, double tt) { return O + 0.0065 + 0.0022 * sin(th * 3 + tt * 40); };
      c.loft("wrap", "torso", tops::overShoulder(c, [=](double, double th, double tt) { return W(th, tt); }, {.from = wrap.lo, .to = wrap.hi, .rows = 8, .cols = 72, .lipStart = 0.005, .lipEnd = 0.004}));
      List<Stroke> folds;
      for (const double f : {0.3, 0.62})
        for (const auto& [a, b] : List<V2>{{FRONT - 0.9, FRONT + 0.2}, {FRONT + 0.3, FRONT + 1.2}, {BACK - 0.9, BACK + 0.9}}) folds.push_back({lerp(wrap.lo(a), wrap.hi(a), f), lerp(wrap.lo(b), wrap.hi(b), f), a, b});
      strokes(c, "ink", "torso", [&](double th, double tt) { return W(th, tt) + 0.0006; }, folds, {.width = 0.0018, .n = 12});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.03))); },
  });

  registerPart({
    .id = "linothorax",
    .slot = "top",
    .filed = filed("ancient mediterranean"),
    .label = "Linen cuirass",
    .about = "A corselet of many layers of glued linen, stiff as a board: a tube round the body with a dyed band at its waist and its top, a yoke over the shoulders whose two flaps come forward and are tied down on the breast, and a row of stiff strips below it over a short tunic: a spearman of the ancient cities, a marine, an archer who can afford no bronze.",
    .walks = {"guard", "traveller"},
    .tags = {"armor", "skirted", "halfsleeves"},
    .channels = {{"main", {.label = "Linen", .color = "#ece6d6", .kind = "cloth"}}, {"trim", {.label = "Dyed bands", .color = "#a8322a"}}, {"under", {.label = "Tunic", .color = "#b5462f"}}, {"stud", {.label = "Studs", .color = "#b08a45", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const double L = t.length, A = LAYER.armor - 0.005, U = LAYER.top;
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.014);
      underBriefs(c, "under");
      bodice(c, "under", waist, neck, U);
      const double end = c.t.armL.m("bicep", 0.04);
      const Fit sl = fitted(c, U, {.tight = 0.004, .slack = 0.005});
      fittedSleeves(c, "under", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      const SkirtOpts tunic = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.28, .offset = U, .flare = 0.05, .pleats = 8, .pleatDepth = 0.007, .cols = 60});
      skirt(c, "under", tunic);
      skirtLines(c, "ink", tunic, pleatLines(tunic), {0.85, 0.96});
      // the tube: straight from the belt to the breast, lower under the arms
      const double g0 = t.m("belt", 0.0);
      const auto side = [](double th) { return pow(abs(cos(th)), 4); };
      const Line top = [=, chest = t.m("chest", 0.07)](double th) { return chest - (0.05 * side(th)) / L; };
      c.loft("main", "torso", {.from = g0, .to = top, .rows = 24, .cols = 48, .offset = A, .lipStart = 0.006, .lipEnd = 0.006});
      band(c, "trim", "torso", t.m("waist", -0.02), t.m("waist", 0.03), A + 0.0008, 0.0012);
      c.loft("trim", "torso", {.from = [=](double th) { return top(th) - 0.026 / L; }, .to = [=](double th) { return top(th) - 0.004 / L; }, .cols = 48, .steps = 2, .offset = A + 0.0012});
      List<Stroke> zigzag;
      if (!c.ragged()) for (int i = 0; i < 24; i++) zigzag.push_back({t.m("waist", i % 2 ? -0.012 : 0.022), t.m("waist", i % 2 ? 0.022 : -0.012), (i * TAU) / 24, ((i + 1) * TAU) / 24});
      strokes(c, "ink", "torso", A + 0.0026, zigzag, {.width = 0.0014, .taper = false, .n = 3});
      strokes(c, "ink", "torso", A + 0.0008, {{g0 + 0.03 / L, top(PI) - 0.03 / L, PI, PI}}, {.width = 0.0018, .taper = false});
      // the yoke: across the back of the shoulders, a flap forward over each to a stud on the breast (one hangs untied on a torn one)
      const auto cut = strapLine(c, 0.1, 0.05, 0.02, 1, 0.05).cut;
      const double Y = A + 0.004;
      // (over the shoulder it starts at the armhole's upper edge)
      const auto yoke = [&](double low, const V2& theta, int cols) { c.loft("main", "torso", tops::overShoulder(c, Y, {.from = [=](double th) { return max(low, cut->over(th)); }, .to = cut->neck, .rows = 12, .cols = cols, .theta = theta, .lipStart = 0.005, .lipEnd = 0.005})); };
      yoke(t.m("chest", 0.0), {PI + (c.torn() ? 0.5 : 0), TAU}, 40);
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const double mid = FRONT + s * 0.62;
        yoke(t.m("chest", -0.035), s > 0 ? V2{mid - 0.3, PI} : V2{0, mid + 0.3}, 18);
        c.loft("trim", "torso", {.from = t.m("chest", -0.03), .to = t.m("chest", -0.008), .cols = 8, .steps = 2, .theta = V2{mid - 0.28, mid + 0.28}, .offset = Y + 0.0012});
        rivets(c, "stud", "torso", t.m("chest", 0.015), {mid}, Y + 0.0025, 0.007);
        strokes(c, "ink", "torso", Y + 0.003, {{t.m("chest", 0.015), t.m("chest", -0.07), mid, FRONT + s * 0.2}}, {.width = 0.0016});
      }
      rivets(c, "stud", "torso", t.m("chest", -0.075), {FRONT}, A + 0.002, 0.006);
      // one row of stiff strips under it
      const Across row = stripsOver(c, "main", tunic, 0.2, 18, 0.007);
      if (!c.ragged()) row("trim", 0.9, 1);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.05)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.04))); },
  });

  registerPart({
    .id = "pilos",
    .slot = "hat",
    .filed = filed("ancient mediterranean"),
    .label = "Conical cap helmet",
    .about = "A plain helmet of beaten bronze in the shape of a felt cap: a tall rounded cone open at the face and the ears, with a narrow rolled rim: light infantry, a sailor of a war galley, a traveller who expects trouble.",
    .walks = {"guard", "traveller", "labourer"},
    .channels = {{"main", {.label = "Bronze", .color = "#b08a45", .kind = "metal"}}, {"trim", {.label = "Rim", .color = "#8a6a30", .kind = "metal"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.003;
      // drawn up to a blunt point over the crown
      dome(c, "main", line - 0.02, [=](double k) { return g + 0.085 * hs * pow(k, 2.2); }, {}, 40, 20);
      piping(c, "trim", "head", [&](double f) { return V2{line - 0.016, f * TAU}; }, g + 0.0008, 0.0042 * hs, 44, 5);
      strokes(c, "ink", "head", g + 0.0012, {{line + 0.05, line + 0.05, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 40});
      // a dent or two in one that has stopped something
      if (c.ragged()) strokes(c, "ink", "head", g + 0.004, {{line + 0.2, line + 0.12, FRONT + 0.5, FRONT + 0.8}, {line + 0.16, line + 0.1, FRONT + 0.75, FRONT + 0.62}}, {.width = 0.002});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

/** People of the ancient world. */
const Named<FlexoidConfig>& ANCIENT_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // twenty years under the eagle, and the knees to show for it
    {"Legionary", {
      .features = "square",
      .body = {{"height", 1.76}, {"shoulders", 1.14}, {"chest", 1.14}, {"waist", 1.02}, {"arms", 1.16}, {"legs", 1.14}, {"jaw", 1.12}},
      .colors = {{"skin", "#d9a57e"}, {"hair", "#2a1c12"}, {"eyes", "#4a3222"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "buzz"},
        {"hat", "galea"},
        {"top", "lorica"},
        {"bottom", dyed("braccae", {{"main", "#7a3a2e"}})},
        {"boots", "openboots"},
        {"neck", dyed("scarf", {{"main", "#9a2f2a"}})},
        {"back", "shield"},
        {"belt", "swordbelt"},
        {"hip", "scabbard"},
        {"legs", "greaves"},
      },
      .condition = "worn",
    }},
    // holds four horses with one hand at the turn, and has never looked back to see who fell
    {"Charioteer", {
      .build = "athletic",
      .features = "long",
      .body = {{"height", 1.76}, {"shoulders", 1.0}, {"chest", 0.98}, {"waist", 0.9}, {"arms", 1.03}, {"legs", 1.02}},
      .colors = {{"skin", "#c99a72"}, {"hair", "#2a211b"}, {"eyes", "#4a3a2a"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "none"},
      .parts = {{"hair", "short"}, {"hat", dyed("headband", {{"main", "#8a3a2e"}})}, {"top", "longchiton"}, {"bottom", "briefs"}, {"boots", "sandals"}},
    }},
    {"Horseman", {
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.06}, {"jaw", 1.06}},
      .colors = {{"skin", "#c99a72"}, {"hair", "#3a2a1e"}, {"eyes", "#5a4a3a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow"},
      .parts = {{"hair", "short"}, {"top", dyed("tunica", {{"main", "#d8cdb4"}})}, {"bottom", dyed("braccae", {{"main", "#6f5a40"}})}, {"boots", "calcei"}, {"cape", "pinnedcloak"}},
      .condition = "worn",
    }},
    // speaks for an hour without notes, and votes as he is paid to
    {"Senator", {
      .age = "elder",
      .features = "hawk",
      .body = {{"height", 1.72}, {"shoulders", 0.96}, {"chest", 1.02}, {"waist", 1.2}, {"belly", 0.5}, {"jaw", 1.04}, {"noseSize", 1.2}},
      .colors = {{"skin", "#e2b48e"}, {"hair", "#c9c4b8"}, {"eyes", "#4f5f6a"}},
      .face = {.mouth = "frown", .brows = "thick", .eyes = "narrow", .lines = "heavy"},
      .parts = {{"hair", "balding"}, {"hat", dyed("laurel", {{"main", "#c9a44a"}, {"stem", "#b08d45"}})}, {"top", "toga"}, {"bottom", "briefs"}, {"boots", dyed("calcei", {{"main", "#8a2f2a"}})}},
    }},
    // keeps the granary accounts, and knows who is short
    {"Scribe", {
      .features = "fine",
      .body = {{"height", 1.7}, {"shoulders", 0.96}, {"chest", 0.94}, {"waist", 0.92}, {"arms", 0.9}, {"legs", 0.94}},
      .colors = {{"skin", "#b07a4e"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "round", .lines = "none"},
      .parts = {{"hair", "nilewig"}, {"bottom", "shendyt"}, {"boots", "sandals"}, {"neck", "usekh"}, {"arms", "bracer"}, {"belt", nullptr}},
    }},
    // forty fights, and still has both ears
    {"Gladiator", {
      .features = "heavy",
      .body = {{"height", 1.84}, {"shoulders", 1.22}, {"chest", 1.24}, {"waist", 1.02}, {"arms", 1.3}, {"legs", 1.2}, {"jaw", 1.16}, {"hands", 1.1}},
      .colors = {{"skin", "#9a6a48"}, {"hair", "#1c140e"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy", .lines = "light"},
      .parts = {
        {"hair", "buzz"},
        {"bottom", dyed("loincloth", {{"main", "#8a2f2a"}, {"trim", "#c9a44a"}})},
        {"boots", "wrapped"},
        {"gloves", "cestus"},
        {"belt", "heavy"},
        {"shoulders", "pauldrons"},
        {"legs", "greaves"},
        {"arms", "manica"},
      },
      .condition = "worn",
    }},
    // fights with a net and a fork and no shield; the plate on his shoulder is all he has for one
    {"Netfighter", {
      .features = "lean",
      .body = {{"height", 1.8}, {"shoulders", 1.12}, {"chest", 1.1}, {"waist", 0.92}, {"arms", 1.16}, {"legs", 1.14}},
      .colors = {{"skin", "#b07f58"}, {"hair", "#2a1c12"}, {"eyes", "#4a3a28"}},
      .face = {.mouth = "neutral", .brows = "angry", .eyes = "narrow", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "buzz"},
        {"bottom", dyed("loincloth", {{"main", "#e4d9bf"}, {"trim", "#8a2f2a"}})},
        {"boots", "wrapped"},
        {"belt", "heavy"},
        {"shoulders", "shoulderguard"},
        {"arms", "wraps"},
      },
      .condition = "worn",
    }},
    // serves the temple on the hill and reads the smoke
    {"Priestess", {
      .features = "heart",
      .body = {{"height", 1.68}, {"bust", 0.4}, {"waist", 0.84}, {"hips", 1.04}, {"shoulders", 0.92}},
      .colors = {{"skin", "#e6bd98"}, {"hair", "#3a2416"}, {"eyes", "#4a5a3a"}, {"mouth", "#a8524a"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "tall", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"hat", "laurel"}, {"top", dyed("peplos", {{"main", "#efe8d6"}, {"trim", "#6a2a5a"}})}, {"bottom", "briefs"}, {"boots", "sandals"}, {"neck", "necklace"}},
    }},
    // rules two lands and trusts nobody in either
    {"Pharaoh", {
      .features = "long",
      .body = {{"height", 1.78}, {"shoulders", 1.08}, {"chest", 1.06}, {"waist", 0.9}, {"arms", 1.04}, {"legs", 1.02}},
      .colors = {{"skin", "#a8703f"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "none"},
      .parts = {{"hat", "nemes"}, {"bottom", dyed("shendyt", {{"belt", "#2f4f8a"}})}, {"boots", "sandals"}, {"neck", "usekh"}, {"arms", "bracer"}, {"back", "staff"}},
    }},
    // runs a house of forty and a husband, and lets him think otherwise
    {"Domina", {
      .age = "elder",
      .build = "average",
      .frame = "feminine",
      .features = "long",
      .colors = {{"skin", "#d9ab82"}, {"hair", "#8a8580"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "neutral", .brows = "thin", .lines = "light", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"top", "stola"}, {"bottom", "briefs"}, {"boots", "calcei"}, {"neck", "necklace"}},
    }},
    // rows when there is wind against them and fights when there is not
    {"Oarsman", {
      .build = "athletic",
      .features = "lean",
      .body = {{"height", 1.74}, {"shoulders", 1.06}, {"chest", 1.06}, {"waist", 0.96}, {"arms", 1.08}, {"legs", 1.04}},
      .colors = {{"skin", "#b9825a"}, {"hair", "#1c1512"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light"},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "pilos"}, {"top", "linothorax"}, {"bottom", "briefs"}, {"boots", "calcei"}, {"back", dyed("shield", {{"main", "#ece6d6"}})}},
      .condition = "worn",
    }},
    // came down the river in spring, and means to go back richer
    {"Northman", {
      .build = "heroic",
      .features = "heavy",
      .body = {{"height", 1.86}, {"shoulders", 1.14}, {"chest", 1.12}, {"waist", 1.02}, {"arms", 1.12}, {"legs", 1.06}},
      .colors = {{"skin", "#e2b896"}, {"hair", "#b8863a"}, {"eyes", "#4a6a8a"}},
      .face = {.mouth = "frown", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "long"}, {"beard", "full"}, {"hat", "nasalhelm"}, {"top", "hauberk"}, {"bottom", "braccae"}, {"boots", "calcei"}, {"neck", "torc"}, {"back", "shield"}},
    }},
    // stands in the third rank with his neighbours, as his father did
    {"Hoplite", {
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.76}, {"shoulders", 1.1}, {"chest", 1.1}, {"waist", 0.98}, {"arms", 1.08}, {"legs", 1.08}},
      .colors = {{"skin", "#c9966a"}, {"hair", "#1c1512"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "frown", .brows = "thick", .eyes = "narrow"},
      .parts = {{"hair", "short"}, {"hat", "corinthian"}, {"top", "thorax"}, {"bottom", "briefs"}, {"boots", "calcei"}, {"legs", dyed("greaves", {{"main", "#b08a45"}, {"trim", "#5a3a24"}})}, {"back", dyed("shield", {{"main", "#b08a45"}})}},
    }},
    // dances at the feast of the flood, and is paid in bread, beer and looks
    {"Dancer", {
      .build = "slight",
      .features = "heart",
      .body = {{"height", 1.66}, {"bust", 0.35}, {"waist", 0.82}, {"hips", 1.04}},
      .colors = {{"skin", "#b9825a"}, {"hair", "#14100e"}, {"eyes", "#3a2a1c"}, {"mouth", "#9a4a3a"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "tall", .lashes = "full"},
      .parts = {{"hair", "nilewig"}, {"top", dyed("kalasiris", {{"main", "#efe8d6"}})}, {"bottom", "briefs"}, {"boots", "sandals"}, {"neck", "usekh"}, {"arms", "armlets"}, {"legs", "anklets"}},
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_ancient() {
  parts::bringClothes();
  parts::bringShoes();
  parts::bringHeadgear();
  parts::bringTrappings();
  parts::bringMore();
}
}  // namespace fx
