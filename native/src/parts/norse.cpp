#include "norse.h"

#include "../config.h"
#include "../core/prims.h"
#include "ancient.h"
#include "back.h"
#include "beards.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "drape.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "ironage.h"

/**
 * The north between the first raids and the last pagan king: farms at the heads of fjords, ships, halls and the markets
 * they trade with. Wool, dyed bright where it can be afforded, with bands woven on tablets at every edge; a dress held
 * up by two big oval brooches; strips of cloth wound round the shin; and fur, which is what the south comes for. (The
 * horned helmet nobody wore, the mail, the round shield and the axe are older parts: in hats, historic and back.)
 */
namespace fx::parts {

using boots::X, boots::Y, boots::Z, gear::on, hair::stand, hats::gapOf, tops::Fit;

namespace {

constexpr const char *SILVER = "#c3c6c8", *IRON = "#7f868d";
ChannelDef braid(const char* label = "Woven bands", const char* color = "#e0c074") { return {.label = label, .color = color, .kind = "braid"}; }

/** What a part hides: a stretch of the trunk, and what else there is. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** How far an angle is from the front, either way round. */
double offFront(double phi) { return abs(mod(phi - FRONT + PI * 3, TAU) - PI); }

/** A leather belt through a square buckle, its long end looped over it and hanging down the skirt to a metal tip. */
void longBelt(Ctx& c, const Str& strap, const Str& metal, double off, const SkirtOpts& shape, double half = 0.016) {
  const Tube& t = c.t.torso;
  const double L = t.length, mid = t.m("waist", -0.032), x = -0.2;
  band(c, strap, t, mid - half / L, mid + half / L, off, 0.0046, {.cols = 48});
  const Pt at = on(t, mid, FRONT, off + 0.0055);
  plateBuckle(c, metal, at, half * 2 + 0.006, half * 2 + 0.01);
  if (c.torn()) return;
  const Skin sk = hipSkin(c, at.p);
  const Skin& hips = c.rigid(Hips);
  const double y = at.p.y;
  const auto end = [&](double dy) { return onSkirt(c, shape, FRONT + x * (1 + dy), y - dy, 0.0042).p; };
  sweep(c.m(strap), {on(t, mid + (half + 0.003) / L, FRONT + x, off + 0.004).p, on(t, mid + (half * 0.5) / L, FRONT + x, off + 0.0088).p, on(t, mid - (half * 0.6) / L, FRONT + x, off + 0.0095).p, end(half + 0.022), end(0.09), end(0.155)},
    Girth(half * 0.78, 0.0021), [&](const Vec3&, double f) { return f < 0.5 ? sk : hips; }, {.cols = 5, .caps = true, .up = X});
  if (!c.ragged()) sweep(c.m(metal), {end(0.142), end(0.156), end(0.171)}, [=](double f) { return V2{half * (0.92 - 0.5 * smoothstep(0.5, 1, f)), 0.0032}; }, hips, {.cols = 6, .caps = true, .up = X});
}

/** Beads strung from one place on the chest to another, evenly by length; `sag` is how far the string falls below the straight line. */
void beadString(Ctx& c, double th0, double th1, double tt, double sag, const Fit& off, double pitch, const Fn<void(const Pt& at, int i, int n, const Skin& skin)>& bead) {
  const Tube& t = c.t.torso;
  const int N = 60;
  const auto sk = torsoSkin(c);
  List<Pt> pts;
  Doubles run{0};
  for (int i = 0; i <= N; i++) {
    const double u = double(2 * i) / N - 1, th = lerp(th0, th1, double(i) / N), at = tt - (sag * (1 - pow(abs(u), 2.2))) / t.length;
    pts.push_back(on(t, at, th, off(th, at)));
    if (i) run.push_back(run[i - 1] + pts[i].p.distanceTo(pts[i - 1].p));
  }
  const int n = int(max(3, round(run[N] / pitch)));
  for (int k = 1, i = 1; k < n; k++) {
    const double want = (run[N] * k) / n;
    while (run[i] < want) i++;
    const double f = (want - run[i - 1]) / (run[i] - run[i - 1]);
    const Vec3 p = pts[i - 1].p.clone().lerp(pts[i].p, f);
    bead({p, pts[i].n}, k, n, sk(p));
  }
}

void bringTops() {
  registerPart({
    .id = "braidtunic",
    .slot = "top",
    .filed = filed("medieval norse"),
    .label = "Tunic with braided hems",
    .about = "A long-sleeved wool tunic that flares from the belt to above the knee, patterned bands woven on tablets sewn round the neck, the cuffs and the hem, a slit at the throat tied with a thong, and a leather belt whose long end hangs down in front: farmer, sailor, smith and guest at the feast, in better or worse cloth.",
    .walks = {"labourer", "townsfolk", "traveller", "guard", "rogue", "performer", "learned", "gentry"},
    .tags = {"skirted", "sleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#3f6275"}}, {"trim", braid()}, {"belt", {.label = "Belt & thong", .color = "#3a2a1c", .kind = "leather"}}, {"metal", {.label = "Buckle & belt tip", .color = BRONZE, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.top + 0.001, waist = t.m("waist", -0.03);
      const Fit fit = bloused(c, O, waist, 0.009);
      const Line neck = neckline(c, 0.006);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", neck, O, 0.024);
      throatSlit(c, "trim", "belt", neck, fit, 0.085);
      woolFolds(c, fit);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.33, .offset = O, .flare = 0.17, .pleats = 8, .pleatDepth = 0.018, .cols = 56, .bloom = 0.012});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.865, 0.975}, .extra = 0.0022, .lip = 0.003}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.2, 0.83});
      const double end = c.t.armL.m("wrist", -0.01);
      const Fit sl = fitted(c, O, {.tight = 0.004, .slack = 0.005, .folds = 0.003});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", end, sl(0, end) - 0.0006, 0.042, 0.0028);
      longBelt(c, "belt", "metal", O + 0.001, shape);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "aprondress",
    .slot = "top",
    .filed = filed("medieval norse"),
    .label = "Apron dress with two brooches",
    .about = "A sleeveless wool dress to the ankle, its straps looped over the shoulders into a pair of big domed oval brooches, strings of glass and amber beads hanging from one brooch to the other, bands woven on tablets at its upper edge and hem, over a pleated linen shift with long sleeves: the woman of the farm, the hall or the market.",
    .walks = {"townsfolk", "labourer", "gentry", "learned", "performer", "traveller"},
    .frame = "feminine",
    .tags = {"skirted", "sleeves"},
    .channels = {{"main", {.label = "Wool dress", .color = "#8a3b34"}}, {"trim", braid()}, {"shift", {.label = "Linen shift", .color = "#ece4d2"}}, {"pins", {.label = "Brooches", .color = BRONZE, .kind = "metal"}}, {"beads", {.label = "Glass beads", .color = "#3b6fa0", .kind = "plastic"}}, {"amber", {.label = "Amber beads", .color = "#d98a2a", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, S = LAYER.top - 0.003, O = LAYER.top + 0.0035, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      underBriefs(c, "main");
      // the shift, drawn up in fine pleats at the neck and closed there with a small round pin
      const Line collar = neckline(c, 0.006);
      const double end = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, S, {.tight = 0.003, .slack = 0.006, .folds = 0.003});
      bodice(c, "shift", t.m("chest", -0.1), collar, S, {}, 20);
      piping(c, "shift", t, [&](double f) { return V2{collar(f * TAU) - 0.002 / L, f * TAU}; }, S + 0.0008, 0.0034, 48, 4);
      List<Stroke> gathers;
      for (const double th : spread(FRONT - 0.85, FRONT + 0.85, 13)) gathers.push_back({collar(th) - (0.034 + 0.012 * (gathers.size() % 3)) / L, collar(th) - 0.008 / L, th + (th - FRONT) * 0.05, th});
      strokes(c, "ink", t, S + 0.0005, gathers, {.width = 0.0015});
      rivets(c, "pins", t, collar(FRONT) - 0.012 / L, {FRONT}, S + 0.002, 0.0095);
      fittedSleeves(c, "shift", end, sl, {.ink = "ink", .neck = collar});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        band(c, "shift", tube, end - 0.014 / AL, end + 0.002 / AL, sl(0, end) + 0.0004, 0.0026);
        List<Stroke> cuff;
        for (const double a : spread(20 * DEG, 340 * DEG, 8)) cuff.push_back({end - (0.075 + 0.02 * (cuff.size() % 3)) / AL, end - 0.018 / AL, a, a});
        strokes(c, "ink", tube, [=](double th, double tt) { return sl(th, tt) + 0.0004; }, cuff, {.width = 0.0014});
      });
      // the dress: straight across the breast and the back, on two narrow straps
      const StrapLine line = strapLine(c, 0.13, 0.1, 0.075, 1, 0.027);
      const tops::Cut& cut = *line.cut;
      const auto lift = shoulderLift(c);
      bodice(c, "main", waist, line, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", line, O, 0.02);
      for (const double centre : {FRONT, BACK}) torsoStrokes(c, "ink", [=](double th, double tt) { return fit(th, tt) + 0.0004; }, {{waist - 0.004 / L, t.m("chest", -0.02), 0.34, 0.46}, {waist - 0.004 / L, t.m("chest", -0.05), 0.9, 0.86}}, {.width = 0.0017}, centre);
      bustLines(c, "ink", fit, {.under = false});
      // the brooches, domed, with a rim and five bosses, each where a strap comes down to the edge
      const double th0 = 0.86, tp = min(cut.neck(th0) - 0.006 / L, t.m("chest", 0.078));
      const auto sk = torsoSkin(c);
      for (const double th : {th0, PI - th0}) {
        const Pt at = on(t, tp, th, fit(th, tp) + 0.004 + lift(th, tp, nullptr, nullptr));
        const Skin s = sk(at.p);
        const Mat4 m = facing(at.p, at.n);
        const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
        ball(c.m("pins"), facing(at.p, at.n, {0.0205, 0.0288, 0.0125}), s, {.rows = 7, .cols = 14});
        List<Vec3> rim;
        for (const double a : spread(0, TAU * (15.0 / 16), 16)) rim.push_back(P(0.0202 * cos(a), 0.0286 * sin(a), 0.0014));
        sweep(c.m("pins"), rim, 0.0031, s, {.closed = true, .cols = 5});
        for (const auto& [x, y, z] : {V3{0, 0, 0.0122}, V3{0, 0.0164, 0.0098}, V3{0, -0.0164, 0.0098}, V3{0.0117, 0, 0.0098}, V3{-0.0117, 0, 0.0098}}) ball(c.m("pins"), facing(P(x, y, z), at.n, {0.0043, 0.0043, 0.0034}), s, {.rows = 4, .cols = 7});
        strokes(c, "ink", t, [=](double a, double tt) { return fit(a, tt) + 0.0006; }, {{tp - 0.031 / L, tp - 0.026 / L, th - 0.12, th + 0.12}}, {.width = 0.0016});
      }
      // the strings: glass, with amber and silver here and there, the lowest the heaviest
      const int gone = c.torn() ? 3 : c.ragged() ? 2 : 0;
      for (int j = 0; j < 3 - gone; j++)
        beadString(c, th0 + 0.05, PI - th0 - 0.05, tp - (0.016 + 0.004 * j) / L, 0.022 + 0.027 * j, [=](double th, double tt) { return fit(th, tt) + 0.0058; }, 0.0128 + 0.0022 * j, [&](const Pt& at, int i, int n, const Skin& s) {
          const bool mid = j == 2 && abs(i - n / 2.0) < 0.6;
          const double r = (mid ? 0.0098 : i % 3 == j ? 0.0072 : 0.0056) * (1 + 0.1 * j);
          ball(c.m(mid || i % 3 == j ? "amber" : i % 5 == 4 ? "pins" : "beads"), facing(at.p, at.n, {r, r, r * 0.85}), s, {.rows = 4, .cols = 7});
        });
      // one skirt, the dress to nine tenths of it and the shift below
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.062, .offset = O, .flare = 0.23, .pleats = 9, .pleatDepth = 0.02, .rows = 24, .cols = 60, .bloom = 0.004, .clear = 0.02, .seat = 0.08});
      const double M = 0.92;
      band(c, "main", t, waist - 0.007 / L, waist + 0.007 / L, O + 0.001, 0.0046, {.cols = 48});
      // (drawn whole, though the dress hides most of it: what hangs at the hip asks the skirts that are whole how far out they stand)
      skirt(c, "shift", shape);
      skirt(c, "main", shape.with({.range = V2{0, M}, .extra = 0.0036}));
      skirt(c, "trim", shape.with({.range = V2{M - 0.052, M - 0.004}, .extra = 0.0056, .lip = 0.003}));
      skirtLines(c, "ink", shape.with({.extra = 0.0036}), pleatLines(shape), {0.1, M - 0.07});
      skirtLines(c, "ink", shape, spread(0, TAU * (29.0 / 30), 30), {M + 0.012, 0.995}, 0.002);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "paddedcoat",
    .slot = "top",
    .filed = filed("medieval norse"),
    .label = "Padded coat with a hide yoke",
    .about = "A coat to the thigh of two layers of wool with fleece stitched between them in upright channels, a yoke of thick hide sewn over the shoulders and laced across the breast, a broad belt: what a man on watch, a ship's guard or somebody who sleeps in the woods has between himself and a spear.",
    .walks = {"guard", "rogue", "traveller"},
    .tags = {"outer", "skirted", "ease", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Quilted wool", .color = "#7a5a3c"}}, {"hide", {.label = "Hide yoke & belt", .color = "#4c3322", .kind = "leather"}}, {"lace", {.label = "Lacing & stitches", .color = "#d8c79c"}}, {"metal", {.label = "Buckle", .color = IRON, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.032);
      const Ease ease = torsoEase(c);
      const int N = 12;
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + 0.0036 * pow(abs(sin((th - FRONT) * N)), 0.7); };
      const Line neck = neckline(c, 0);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 30, 96);
      List<double> chan = spread(FRONT, FRONT + TAU * (1 - 1.0 / (2 * N)), 2 * N);
      List<Stroke> channels;
      for (const double th : chan) channels.push_back({waist + 0.004 / L, t.m("chest", 0.075), th, th});
      strokes(c, "ink", t, [=](double th, double tt) { return O + ease(th, tt) + 0.0008; }, channels, {.width = 0.0019, .taper = false, .n = 14});
      // a standing collar of the same, open at the throat
      if (!c.torn()) c.loft("main", "torso", {.from = t.m("neckBase", -0.016), .to = t.m("neckBase", 0.036), .steps = 5, .theta = V2{FRONT + 0.2, FRONT + TAU - 0.2}, .offset = [=](double k) { return lerp(O + 0.001, 0.0125, k) + 0.004 * sin(PI * k); }, .lipEnd = 0.007});
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.004, .slack = 0.005}), sq = [=](double th, double tt) { return sl(th, tt) + 0.0032 * pow(abs(sin(th * 3)), 0.7); };
      fittedSleeves(c, "main", wrist, sq, {.neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        List<Stroke> down;
        for (const double a : spread(0, 300 * DEG, 6)) down.push_back({arm.m("shoulder", 0.05), wrist - 0.034 / AL, a, a});
        strokes(c, "ink", tube, [=](double th, double tt) { return sl(th, tt) + 0.0008; }, down, {.width = 0.0018, .taper = false, .n = 14});
        if (!c.ragged()) band(c, "hide", tube, wrist - 0.032 / AL, wrist + 0.003 / AL, sl(0, wrist) + 0.0018, 0.0036);
        joint(c, "ink", tube, arm.m("elbow"), 0, sq, {.count = 3, .reach = 0.035, .arc = 1.2});
      });
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.2, .offset = O, .flare = 0.07, .pleats = N, .pleatDepth = 0.008, .theta = V2{FRONT + 0.05, FRONT + TAU - 0.05}, .cols = 72, .bloom = 0.01});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "hide", shape.with({.range = V2{0.93, 1}, .extra = 0.0026}));
      chan.erase(chan.begin());
      skirtLines(c, "ink", shape, chan, {0.08, 0.92}, 0.0024);
      // the yoke: from the neck out over both shoulders, longer before and behind, open down the breast
      const Drape dr = drape(c, O + 0.0095, O + 0.0062, 0.098);
      const auto reach = [&](double phi) { return 0.168 + 0.028 * pow(near(phi, FRONT, 1), 1.2) + 0.022 * near(phi, BACK, 1.1) - 0.042 * pow(abs(cos(phi)), 1.5) - (c.torn() ? 0.05 * near(phi, PI + 0.3, 0.6) : 0) - (c.ragged() ? 0.007 * noise1(phi * 9) : 0); };
      drapeSheet(c, "hide", dr, [&](double phi) { return min(lerp(0.196, 0.05, smoothstep(0.045, 0.1, offFront(phi))), reach(phi) - 0.002); }, reach, [] { return 0; }, {.rows = 11, .cols = 96, .lip = 0.0065});
      // stitched along its edge, and the thong across the breast
      const int st = c.n(46);
      for (int i = 0; i < st; i++) {
        const double phi = ((i + 0.5) / st) * TAU, s = reach(phi) - 0.013;
        if (offFront(phi) < 0.12 || (c.ragged() && c.rand(i) < 0.3)) continue;
        sweep(c.m("lace"), {dr.at(phi - 0.026, s, 0.0012), dr.at(phi + 0.026, s, 0.0012)}, 0.0017, [&](const Vec3& p) { return dr.skin(p); }, {.cols = 4, .caps = true});
      }
      const int rows = c.torn() ? 1 : c.ragged() ? 2 : 3;
      const Skin& chest = c.rigid(Chest);
      for (int i = 0; i < rows; i++) {
        const double s0 = 0.096 + 0.03 * i, s1 = s0 + 0.03;
        for (const double s : {1, -1}) {
          sweep(c.m("lace"), {dr.at(FRONT - s * 0.17, s0, 0.001), dr.at(FRONT - s * 0.09, lerp(s0, s1, 0.28), 0.0042), dr.at(FRONT + s * 0.09, lerp(s0, s1, 0.72), 0.0042), dr.at(FRONT + s * 0.17, s1, 0.001)}, 0.0027, chest, {.cols = 5, .caps = true});
          ball(c.m("lace"), facing(dr.at(FRONT + s * 0.17, s0, 0.0012), dr.normal(FRONT + s * 0.17, s0), 0.0046), chest, {.rows = 4, .cols = 6});
        }
      }
      // a broad belt over the coat
      const double b0 = t.m("waist", -0.058), b1 = t.m("waist", -0.01);
      c.loft("hide", "torso", {.from = b0, .to = b1, .cols = 48, .steps = 5, .offset = [=](double k, double th, double tt) { return O + ease(th, tt) + 0.0052 + 0.005 * sqrt(max(0, sin(PI * k))); }});
      plateBuckle(c, "metal", on(t, (b0 + b1) / 2, FRONT, O + ease(FRONT, b0) + 0.0105), 0.046, 0.05);
      for (const double s : {1, -1}) rivets(c, "metal", t, (b0 + b1) / 2, {FRONT + s * 0.34, FRONT + s * 0.52}, [=](double th, double tt) { return O + ease(th, tt) + 0.0108; }, 0.0052);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.032), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "lapcoat",
    .slot = "top",
    .filed = filed("medieval norse"),
    .label = "Lapped coat with woven bands",
    .about = "A riding coat to the knee whose left front laps far over the right and is held by the belt alone, every edge of it bound with a broad patterned band, deep cuffs of the same, silver mounts on the belt, a linen shirt at the throat: a trader back from the eastern rivers, a chieftain's son, anyone who wants to be taken for one.",
    .walks = {"gentry", "traveller", "townsfolk", "performer"},
    .tags = {"outer", "skirted", "ease", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#2f5547"}}, {"trim", braid("Woven bands", "#dca24a")}, {"shirt", {.label = "Shirt", .color = "#ece4d2"}}, {"belt", {.label = "Belt", .color = "#33231a", .kind = "leather"}}, {"metal", {.label = "Buckle & mounts", .color = SILVER, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.outer - 0.001, waist = t.m("waist", -0.032);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = vneck(c, 0.105, 0.55), under = neckline(c, 0.004);
      underBriefs(c, "main");
      bodice(c, "shirt", neck(FRONT) - 0.03 / L, under, O - 0.0075, V2{FRONT - 0.75, FRONT + 0.75}, 12, 14);
      piping(c, "shirt", t, [&](double f) { return V2{under(f * TAU) - 0.001 / L, f * TAU}; }, O - 0.0068, 0.0036, 44, 4);
      strokes(c, "ink", t, O - 0.0068, {{neck(FRONT) - 0.01 / L, under(FRONT) - 0.006 / L, FRONT, FRONT}}, {.width = 0.0022, .taper = false, .n = 8});
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 30);
      collarTrim(c, "trim", neck, O, 0.03);
      // the edge of the lap, from the point of the neck across to the right hip and straight down
      const double W = FRONT + 0.6, v0 = neck(FRONT) - 0.006 / L, half = 0.105;
      const auto slant = [=](double tt) { return lerp(W, FRONT + 0.05, smoothstep(waist + 0.01 / L, v0, tt)); };
      c.loft("trim", "torso", {.from = [=] { return waist - 0.003 / L; }, .to = [=] { return v0; }, .rows = 22, .cols = 4, .theta = V2{-half, half}, .warp = [=, t = &t](Vec3& p, double, double th, double tt) {
        const double a = slant(tt) + th;
        Vec3 n;
        t->surf(tt, a, p, n);
        p.addScaledVector(n, fit(a, tt) + 0.0024);
      }, .tear = false});
      List<Stroke> edge;
      const List<double> steps = spread(0, 1, 6);
      for (size_t i = 1; i < steps.size(); i++) {
        const double a = lerp(v0, waist, steps[i - 1]), b = lerp(v0, waist, steps[i]);
        edge.push_back({a, b, slant(a) + half + 0.012, slant(b) + half + 0.012});
      }
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0008; }, edge, {.width = 0.003, .taper = false, .n = 4});
      const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      torsoStrokes(c, "ink", over, {{t.m("waist", 0.075), t.m("waist", 0.03), 1.3, 0.85}, {t.m("chest", 0.07), t.m("chest", 0.03), 1.38, 0.9}});
      torsoStrokes(c, "ink", over, {{t.m("waist", 0.08), t.m("waist", 0.035), 1.3, 0.7}, {t.m("chest", 0.06), t.m("chest", 0.03), 1.3, 0.8}}, {}, BACK);
      bustLines(c, "ink", fit, {.under = false});
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.37, .offset = O, .flare = 0.17, .pleats = 8, .pleatDepth = 0.016, .cols = 60, .bloom = 0.01});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.theta = V2{W - half, W + half}, .cols = 4, .range = V2{0, 0.9}, .extra = 0.0024, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.885, 0.985}, .extra = 0.0026, .lip = 0.003}));
      List<double> folds = pleatLines(shape);
      std::erase_if(folds, [=](double a) { return near(a, W, 0.2) != 0; });
      skirtLines(c, "ink", shape, folds, {0.18, 0.86});
      skirtLines(c, "ink", shape, {W + half + 0.025}, {0.02, 0.88}, 0.004);
      const double end = arm.m("wrist", -0.008);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.005, .slack = 0.006, .folds = 0.0035});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", end, sl(0, end) - 0.0004, 0.06, 0.003);
      // the belt with its mounts
      const double mid = t.m("waist", -0.034), h = 0.019;
      band(c, "belt", t, mid - h / L, mid + h / L, O + 0.0046, 0.0044, {.cols = 48});
      for (const double th : spread(FRONT + 0.36, FRONT + TAU - 0.36, 15)) {
        if (c.ragged() && c.rand(40 + round(th * 10)) < (c.torn() ? 0.6 : 0.3)) continue;
        const Pt at = on(t, mid, th, O + 0.0092);
        ball(c.m("metal"), facing(at.p, at.n, {0.0092, 0.0115, 0.0034}), hipSkin(c, at.p), {.rows = 4, .cols = 8});
      }
      plateBuckle(c, "metal", on(t, mid, FRONT, O + 0.0094), 0.042, 0.044);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.032), c.t.torso.m("collar", -0.14)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.008))); },
  });
}

// ---- legs and feet --------------------------------------------------------------------------------

/** A little hook that holds the end of a winding under the knee, and the tassel it ends in. */
void windingHook(Ctx& c, const Tube& tube, double tt, double th, double off, const Str& cloth, const Str& metal) {
  const Pt at = on(tube, tt, th, off);
  const Skin s = skinAt(tube, tt);
  slab(c.m(metal), at, Y, 0.013, 0.019, 0.0032, s);
  if (c.ragged()) return;
  for (const double dx : {-0.0045, 0.0045}) sweep(c.m(cloth), {at.p + Vec3(0, -0.006, 0), at.p.clone().addScaledVector(at.n, 0.002).add(Vec3(dx, -0.024, 0)), at.p.clone().addScaledVector(at.n, 0.001).add(Vec3(dx * 1.4, -0.04, 0))}, [](double f) { return 0.0026 + 0.0012 * f; }, s, {.cols = 5, .caps = true});
}
/** Where the winding ends, over the ankle. */
double windingEnd(Ctx& c) { return c.t.legL.m("ankle", -0.028); }

/** What the wide trousers hide: a frayed pair shows the leg where the bag ends, between it and the winding. */
List<Cover> bagCovers(Ctx& c) {
  const Tube& leg = c.t.legL;
  const double low = windingEnd(c) - 0.02, hem = leg.m("knee", 0.075);
  if (!c.ragged()) return {{"legL", 0, low}, {"legR", 0, low}};
  return {{"legL", 0, hem - 0.02}, {"legR", 0, hem - 0.02}, {"legL", hem + 0.03, low}, {"legR", (c.torn() ? leg.m("knee", 0.2) : hem) + 0.03, low}};
}

const BootSpec& FLAPSHOE() {
  static const BootSpec s{.off = 0.0062, .top = 0.072, .shaftOff = [](double k) { return SHAFT + 0.001 + 0.001 * (1 - k); }, .throat = 0.03, .sole = 0.0055, .margin = 0.0016, .crisp = 0.42, .toe = Toe::Round};
  return s;
}

void bringLegs() {
  const ChannelDef WINDINGS{.label = "Leg windings", .color = "#a8956c"};

  registerPart({
    .id = "boundtrousers",
    .slot = "bottom",
    .filed = filed("medieval norse"),
    .label = "Trousers bound to the knee",
    .about = "Close wool trousers with long strips of woven cloth wound round and round the shin from the ankle to the knee and held there with a small bronze hook: warm in snow, dry in wet grass, on every man from the thrall to the jarl.",
    .walks = {"labourer", "townsfolk", "traveller", "guard", "rogue", "learned", "performer"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Wool", .color = "#5d5143"}}, {"strip", WINDINGS}, {"hook", {.label = "Hooks", .color = BRONZE, .kind = "metal"}}, {"cord", {.label = "Waist cord", .color = "#3a2a1c", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, top = seat(c, "main", B), end = windingEnd(c), knee = leg.m("knee", 0.01), k0 = leg.m("knee", 0.055);
      const Ease fold = creases(leg, knee, BACK, 0.0035);
      const Fit off = [=](double th, double t) { return B + 0.0085 * smoothstep(0.02, 0.2, t) * (1 - smoothstep(knee, k0, t)) + (t > 0 ? fold(th, t) * (1 - smoothstep(knee, k0, t)) : 0); };
      // The cloth ends a hand below the knee, under the winding, so that a trouser leg can be torn off without it. A frayed
      // end is cut through all that lies there, the winding too: that one goes on down into the shoe
      trouserLegs(c, "main", [=, &c, leg = &leg](double sgn) { return c.ragged() && !(c.torn() && sgn < 0) ? end : leg->m("knee", 0.12); }, [=](double, double th, double t) { return off(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        const bool down = c.torn() && sgn < 0;
        ridge(c, "main", tube, leg.m("hip", 0.03), k0, outer(sgn), 0.07, [=](double, double th, double t) { return off(th, t); }, 0.0018, 18);
        // (one winding of a torn pair has slipped to the calf)
        const double hi = down ? leg.m("knee", 0.19) : k0 - 0.006 / L;
        wrapping(c, "strip", tube, hi, end - 0.002 / L, B + 0.0006, 0.032);
        band(c, "strip", tube, hi - 0.003 / L, hi + 0.012 / L, B + 0.0035, 0.0034);
        if (!down) windingHook(c, tube, hi + 0.004 / L, outer(sgn) + sgn * 0.55, B + 0.0078, "strip", "hook");
        legLines(c, "ink", tube, sgn, off, k0, {.stack = false});
        joint(c, "ink", tube, leg.m("knee", -0.005), BACK, off, {.count = 2, .reach = 0.03, .arc = 1.1});
      });
      band(c, "main", "torso", top - 0.03, top + 0.002, B, 0.0048);
      piping(c, "cord", "torso", [=](double f) { return V2{top - 0.014, f * TAU}; }, B + 0.0052, 0.0026, 40, 4);
      for (const double s : {1, -1}) strokes(c, "ink", "torso", B + 0.0005, {{top - 0.035, top * 0.45, FRONT + s * 0.36, FRONT + s * 0.2}}, {.width = 0.0016, .taper = false});
    },
    .covers = [](Ctx& c) { return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {"legL", 0, windingEnd(c) - 0.02}, {"legR", 0, c.torn() ? c.t.legL.m("knee", 0.08) : windingEnd(c) - 0.02}}; },
  });

  registerPart({
    .id = "baggytrousers",
    .slot = "bottom",
    .filed = filed("medieval norse"),
    .label = "Wide trousers gathered at the knee",
    .about = "Trousers of striped or bright cloth cut so wide that they hang over the knee in a bag and are gathered in below it, the shin wound in strips of wool: a fashion brought home from the eastern rivers by people who could pay for that much cloth.",
    .walks = {"gentry", "traveller", "guard", "performer"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Cloth", .color = "#9a4a2f"}}, {"band", braid("Knee bands")}, {"strip", WINDINGS}, {"hook", {.label = "Hooks", .color = SILVER, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, top = seat(c, "main", B), end = leg.m("knee", 0.075), low = windingEnd(c);
      const Ease fold = creases(leg, leg.m("knee"), BACK, 0.003);
      // the cloth hangs: fullest just above the band and never much between the legs, nor where a coat's skirt lies over
      // the thigh (all of it from there up came through the skirt of whoever crouched)
      const auto bag = [=](double sgn, double th, double t) {
        const double k = min(1, max(0, t / end)), full = (0.18 * smoothstep(0.04, 0.4, k) + 0.82 * smoothstep(0.5, 0.82, k)) * sqrt(max(0, 1 - pow(k, 9))), inside = near(th, outer(sgn) + PI, 1.7);
        return B + full * (0.042 * (1 - 0.72 * inside) + 0.0042 * sin(th * 7 + 1.2) * smoothstep(0.2, 0.8, k)) + (t > 0 ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", end, [=](double, double th, double t, double sgn) { return bag(sgn, th, t); }, 0.004, finer(leg, leg.m("knee"), 34, 0.12));
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        const Fit off = [=](double th, double t) { return bag(sgn, th, t); };
        const bool down = c.torn() && sgn < 0;
        List<Stroke> list;
        for (int i = 0; i < 11; i++) {
          const double a = (i + 0.5) * (TAU / 11);
          list.push_back({end - 0.016 / L, end - (0.085 + 0.03 * (i % 3)) / L, a, a + 0.06 * (i % 2 ? 1 : -1)});
        }
        strokes(c, "ink", tube, off, list, {.width = 0.0024});
        legLines(c, "ink", tube, sgn, off, leg.m("knee", -0.02), {.stack = false});
        const double S = LAYER.under + 0.0004, hi = down ? leg.m("knee", 0.2) : end - 0.004 / L;
        wrapping(c, "strip", tube, hi, low, S, 0.032);
        if (!(c.ragged() && down)) {
          band(c, "band", tube, end - 0.012 / L, end + 0.012 / L, B + 0.0008, 0.0034);
          windingHook(c, tube, end, outer(sgn) + sgn * 0.55, B + 0.005, "strip", "hook");
        }
      });
      band(c, "main", "torso", top - 0.03, top + 0.002, B, 0.0048);
      for (const double s : {1, -1}) strokes(c, "ink", "torso", B + 0.0005, {{top - 0.035, top * 0.45, FRONT + s * 0.36, FRONT + s * 0.2}, {top - 0.035, top * 0.6, FRONT + s * 0.8, FRONT + s * 0.76}}, {.width = 0.0016, .taper = false});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), bagCovers(c)); },
  });

  registerPart({
    .id = "flapshoes",
    .slot = "boots",
    .filed = filed("medieval norse"),
    .label = "Turned shoes with a flap",
    .about = "Ankle shoes of soft brown leather sewn inside out and turned, a broad flap folded over the instep from the inner side and held with two toggles of horn, the sole carried up in a point at the heel: what everyone in the harbour town walks on.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "guard", "rogue", "traveller", "performer"},
    .channels = {{"main", {.label = "Leather", .color = "#7a4c2c", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#3f2b1c", .kind = "leather"}}, {"toggle", {.label = "Toggles", .color = "#d9c9a0", .kind = "plastic"}}, {"thong", {.label = "Loops", .color = "#33221a", .kind = "leather"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, FLAPSHOE());
        const Tube& leg = sh.leg;
        upper(sh, "main");
        sole(sh, "sole");
        shaft(sh, "main");
        collar(sh, "main", 0.0034, 0.0004);
        // the sole comes up behind in a point
        heelCounter(sh, "sole", -0.036, -0.05, 0.0014);
        shaft(sh, "sole", 0.0012, {.from = leg.m("ankle", -0.03), .to = 1, .rows = 8, .cols = 6, .theta = V2{BACK - 0.34, BACK + 0.34}, .lipStart = 0.003});
        // the flap: over the front from the inner side to the outer, its edge a curve
        const double a0 = FRONT - sgn * 0.95, a1 = FRONT + sgn * 1.12, lo = min(a0, a1), hi = max(a0, a1), mid = 0.043;
        const auto wide = [=](double th) {
          const double f = (th - lo) / (hi - lo);
          return 0.0215 * sqrt(max(0.08, sgn > 0 ? 1 - pow(f, 5) : 1 - pow(1 - f, 5)));
        };
        shaft(sh, "main", 0.0026, {.from = [=, leg = &leg](double th) { return leg->m("ankle", -mid - wide(th)); }, .to = [=, leg = &leg](double th) { return leg->m("ankle", -mid + wide(th)); }, .cols = 18, .steps = 6, .theta = V2{lo, hi}, .lipStart = 0.004, .lipEnd = 0.004});
        List<Vec3> edge;
        List<Skin> skins;
        for (int i = 0; i <= 20; i++) {
          const double f = double(i) / 20, th = lerp(a0, a1, sin(min(1, 2 * min(f, 1 - f)) * 90 * DEG)), h = mid + (f < 0.5 ? 1 : -1) * wide(th) * (abs(f - 0.5) < 0.02 ? 0 : 1);
          edge.push_back(onShaft(sh, leg.m("ankle", -h), th, 0.0032));
          skins.push_back(skinAt(leg, leg.m("ankle", -h)));
        }
        sweep(c.m("thong"), edge, 0.0015, [&](const Vec3&, double f) { return skins[int(round(f * 20))]; }, {.cols = 4});
        // toggles on the outer side, each through a loop
        const int gone = c.torn() && sgn < 0 ? 2 : c.ragged() && sgn > 0 ? 1 : 0;
        for (int i = 0; i < 2 - gone; i++) {
          const double h = mid + (i ? -0.011 : 0.011), tt = leg.m("ankle", -h), th = a1 - sgn * 0.3;
          Vec3 nn;
          const Vec3 p = onShaft(sh, tt, th, 0.0062, &nn);
          const Skin s = skinAt(leg, tt);
          const Vec3 along = Vec3().crossVectors(Y, nn).normalize(), flat = Vec3().crossVectors(nn, along).normalize();
          sweep(c.m("toggle"), {p.clone().addScaledVector(flat, -0.0085), p, p.clone().addScaledVector(flat, 0.0085)}, [](double f) { return 0.0033 * (0.7 + 0.3 * sin(PI * f)); }, s, {.cols = 6, .caps = true});
          sweep(c.m("thong"), {onShaft(sh, tt, th - sgn * 0.2, 0.0034), p.clone().addScaledVector(nn, 0.0022), onShaft(sh, tt, th + sgn * 0.34, 0.0012)}, 0.0017, s, {.cols = 4});
        }
        // sewn over the toe
        seam(sh, "thong", [&](double f) { return V2{sh.fz(lerp(0.075, 0.135, f)), 90 * DEG}; }, 0.0004, 0.0012, 7);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, FLAPSHOE()); },
  });
}

}  // namespace

// ---- on the head -----------------------------------------------------------------------------------

void furRoll(Ctx& c, const Str& channel, const Mat4& m, const List<V2>& prof, double wild) {
  const int last = int(prof.size()) - 1;
  lathe(c.m(channel), prof, m, c.rigid(Head), {.cols = 44, .warp = [&](Vec3& p, double a, int i) {
    if (i == 0 || i == last) return;
    const double f = 1 + wild * (0.06 * (noise1(a * 7 + i * 2.3) - 0.5) + 0.028 * sin(a * 13 + i)) * (c.ragged() ? 1.4 : 1);
    p.x *= f, p.z *= f;
  }});
}

namespace {

using Profile = List<V2>;

void bringHats() {
  registerPart({
    .id = "furcap",
    .slot = "hat",
    .filed = filed("medieval norse"),
    .label = "Fur-trimmed cap",
    .about = "A cap of four wool gores that come together in a soft point, a woven band along every seam, a thick roll of marten fur round the brow and a little silver cone with a tassel at the tip: a trader, a chieftain in the winter hall, anybody who has furs to spare.",
    .walks = {"gentry", "traveller", "townsfolk", "labourer", "guard", "learned"},
    .channels = {{"main", {.label = "Wool", .color = "#7a2f2a"}}, {"trim", braid()}, {"fur", {.label = "Fur", .color = "#6a4a30", .kind = "fur"}}, {"metal", {.label = "Tip", .color = SILVER, .kind = "metal"}}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.04) + 0.002;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.03, g, {.tilt = -7});
      // the point leans a little back and to one side; a worn one has lost its stand
      const auto soft = [&](Vec3& p) {
        const double k = smoothstep(0.1, 0.235, p.y);
        p.z -= (c.ragged() ? 0.42 : 0.16) * k * k, p.x += 0.1 * k * k, p.y -= (c.ragged() ? 0.05 : 0.008) * k * k;
      };
      const Profile prof{{1.03, -0.006}, {1.045, 0.04}, {1.0, 0.084}, {0.88, 0.124}, {0.69, 0.16}, {0.46, 0.19}, {0.24, 0.213}, {0.08, 0.23}, {0, 0.234}};
      lathe(c.m("main"), prof, m, hd, {.cols = 32, .warp = [&](Vec3& p, double a) {
        const double s = 1 - 0.035 * pow(abs(cos(2 * (a - FRONT))), 8) * smoothstep(0, 0.06, p.y);
        p.x *= s, p.z *= s, soft(p);
      }});
      for (int i = 0; i < 4; i++) {
        const double a = FRONT + (i * TAU) / 4;
        List<Vec3> pts;
        for (size_t j = 1; j + 1 < prof.size(); j++) {
          const auto& [r, y] = prof[j];
          Vec3 q(cos(a) * (r * 0.97 + 0.01), y, sin(a) * (r * 0.97 + 0.01));
          soft(q);
          pts.push_back(q.applyMatrix4(m));
        }
        sweep(c.m("trim"), pts, [=](double f) { return V2{0.0086 * hs * (1 - 0.5 * f), 0.0026 * hs}; }, hd, {.cols = 6, .up = i % 2 ? Z : X});
      }
      furRoll(c, "fur", m, {{1.02, -0.026}, {1.11, -0.025}, {1.2, -0.009}, {1.215, 0.013}, {1.165, 0.036}, {1.03, 0.042}});
      if (c.torn()) return;
      Vec3 tip(0, 0.226, 0);
      soft(tip);
      const Vec3 p0 = Vec3(0, 0, 0).applyMatrix4(m * Mat4().makeTranslation(tip));
      const double k = hs;
      lathe(c.m("metal"), {{0.0155, -0.013}, {0.0165, -0.011}, {0.0135, 0.004}, {0.007, 0.018}, {0.0035, 0.024}, {0.006, 0.029}, {0.0035, 0.034}, {0, 0.035}}, Mat4().makeTranslation(p0) * Mat4().makeScale(k, k, k), hd, {.cols = 12});
      if (c.ragged()) return;
      const Vec3 top = p0 + Vec3(0, 0.03 * k, 0);
      for (const auto& [x, z, len] : {V3{0.013, -0.016, 0.05}, V3{0.019, -0.012, 0.044}, V3{0.015, -0.008, 0.055}})
        sweep(c.m("trim"), {top, top + Vec3(x * 0.6 * k, 0.003 * k, z * 0.7 * k), top + Vec3(x * 1.25 * k, -len * 0.5 * k, z * 1.3 * k), top + Vec3(x * 1.3 * k, -len * k, z * 1.3 * k)}, [=](double f) { return (0.0022 + 0.0014 * f) * k; }, hd, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "spectaclehelm",
    .slot = "hat",
    .filed = filed("medieval norse"),
    .label = "Helm with an eye guard",
    .about = "A round iron helm of four plates riveted under crossed bands with a short spike on the crown, a guard for the eyes and the nose like the frame of a pair of spectacles, bronze ridges over the brows, and a curtain of mail that hangs from the rim round the neck: a chieftain's own man, first over the side.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Iron", .color = "#767d84", .kind = "metal"}}, {"trim", {.label = "Bands & eye guard", .color = "#565b61", .kind = "metal"}}, {"brow", {.label = "Brow ridges & rivets", .color = BRONZE, .kind = "metal"}}, {"mail", {.label = "Mail curtain", .color = "#868d95", .kind = "mail"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -3});
      const auto dent = [&](Vec3& p, double a) {
        if (!c.ragged()) return;
        const double w = near(a, 25 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.18, 0.12, p.y);
        p.x *= 1 - 0.09 * w, p.z *= 1 - 0.05 * w;
      };
      const Profile prof{{1.03, -0.004}, {1.04, 0.03}, {1.025, 0.07}, {0.95, 0.11}, {0.8, 0.146}, {0.58, 0.173}, {0.32, 0.19}, {0.1, 0.197}, {0, 0.198}};
      lathe(c.m("main"), prof, m, hd, {.cols = 40, .warp = dent});
      lathe(c.m("trim"), {{1.034, -0.008}, {1.058, -0.005}, {1.056, 0.03}, {1.036, 0.034}}, m, hd, {.cols = 40});
      for (int i = 0; i < 2; i++) {
        const double a = FRONT + (i * TAU) / 4;
        const auto place = [&](double s, const V2& at) {
          Vec3 q(cos(a) * s * (at[0] + 0.012), at[1] + 0.001, sin(a) * s * (at[0] + 0.012));
          dent(q, a + (s < 0 ? PI : 0));
          return Vec3(q.applyMatrix4(m));
        };
        List<Vec3> rib;
        for (size_t j = 1; j + 1 < prof.size(); j++) rib.push_back(place(1, prof[j]));
        for (size_t j = prof.size() - 1; j-- > 1;) rib.push_back(place(-1, prof[j]));
        sweep(c.m("trim"), rib, Girth(0.0105 * hs, 0.0028 * hs), hd, {.cols = 6, .up = i ? X : Z});
        for (const double s : {1, -1})
          for (const int j : {1, 3, 5}) {
            const double r = lerp(prof[j][0], prof[j + 1][0], 0.5), y = lerp(prof[j][1], prof[j + 1][1], 0.5);
            const Vec3 p = Vec3(cos(a) * s * (r + 0.03), y + 0.004, sin(a) * s * (r + 0.03)).applyMatrix4(m);
            ball(c.m("brow"), facing(p, Vec3(cos(a) * s, y * 5, sin(a) * s).normalize(), {0.0046 * hs, 0.0046 * hs, 0.0032 * hs}), hd, {.rows = 3, .cols = 6});
          }
      }
      for (int i = 0; i < 16; i++) {
        const double a = ((i + 0.5) / 16) * TAU;
        ball(c.m("brow"), facing(Vec3(cos(a) * 1.058, 0.013, sin(a) * 1.058).applyMatrix4(m), Vec3(cos(a), 0, sin(a)), {0.0044 * hs, 0.0044 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 6});
      }
      lathe(c.m("trim"), {{0.2, 0.192}, {0.17, 0.202}, {0.07, 0.207}, {0.05, 0.224}, {0, 0.25}}, m, hd, {.cols = 12});
      // the eye guard: a plate from the rim down to two rings round the eyes and a bar over the nose
      const double te = head.m("eyes") + 0.012, C = 21.5, W = 15.5, H = 0.1, lift = g + 0.0062;
      const auto lie = [=, &c](double deg, double tt, double e) {
        Vec3 out = onHead(c, tt, FRONT + deg * DEG, (lift + e) / hs).p;
        out.z = max(out.z, noseAt(c, out.y, out.x) + 0.0052 * hs + e);
        return out;
      };
      const auto low = [=](double deg) {
        const double d = (abs(deg) - C) / W;
        return abs(d) < 1 ? te + H * sqrt(1 - d * d) : te - (abs(deg) < C ? 0.02 : -0.03 * smoothstep(1, 1.5, abs(d)));
      };
      const double A = 44;
      c.loft("trim", "head", {.from = [=](double th) { return low((th - FRONT) / DEG); }, .to = line + 0.004, .rows = 7, .cols = 44, .theta = V2{FRONT - A * DEG, FRONT + A * DEG}, .lipStart = 0.004, .warp = [=](Vec3& p, double k, double th, double tt) { p = lie((th - FRONT) / DEG, tt, 0.002 * k); }, .tear = false});
      for (const double s : {1, -1}) {
        const bool cut = c.torn() && s < 0;
        List<Vec3> ring, brow;
        for (const double a : spread(-12 * DEG, -168 * DEG, cut ? 6 : 13)) ring.push_back(lie(s * (C + W * cos(a)), te + H * 0.94 * sin(a), 0.0006));
        sweep(c.m("trim"), ring, Girth(0.0062 * hs, 0.0026 * hs), hd, {.cols = 6, .caps = true, .up = Z});
        // the brow, a raised ridge of bronze
        for (const double a : spread(28 * DEG, 158 * DEG, 11)) brow.push_back(lie(s * (C + 1.04 * W * cos(a)), te + H * 1.1 * sin(a) + 0.012, 0.0024));
        sweep(c.m("brow"), brow, [=](double f) { return 0.0046 * hs * (0.6 + 0.4 * sin(PI * f)); }, hd, {.cols = 6, .caps = true});
      }
      const double tn = head.m("nose");
      List<Vec3> bar;
      for (const double tt : {te + 0.07, te, lerp(te, tn, 0.5), tn - 0.005, tn - 0.03}) bar.push_back(lie((c.ragged() ? 1.6 : 0) * bar.size() * 0.6, tt, 0.0014));
      sweep(c.m("trim"), bar, [=](double f) { return V2{(0.0092 + 0.003 * smoothstep(0.4, 0.9, f)) * hs, 0.0032 * hs}; }, hd, {.cols = 6, .caps = true, .up = X});
      // the mail, from the rim round the sides and the back to the shoulders
      const double holes = c.ragged() ? 0.014 : 0;
      curtain(c, "mail", {
        .a0 = 64,
        .top = line - 0.03,
        .bottom = [&](double a) { return c.d.shoulderY + (c.torn() ? 0.075 : 0.042) + 0.02 * smoothstep(100, 62, a) + holes * noise1(a * 0.17); },
        .gap = [&](double a) { return (g + 0.003 + 0.011 * smoothstep(80, 140, a)) / hs; },
        .thick = 0.005,
        .hang = 0.24,
        .rows = 12,
        .cols = 44,
      });
    },
  });

  registerPart({
    .id = "wolfhead",
    .slot = "hat",
    .filed = filed("prehistoric | medieval norse"),
    .label = "Wolf's head",
    .about = "The skin of a wolf's head worn over one's own, the ears up, the muzzle with its teeth jutting over the brow, the ruff hanging to the shoulders: a fighter who says there is a wolf inside too, an outlaw who wants to be left alone.",
    .walks = {"rogue", "guard", "performer"},
    .channels = {{"main", {.label = "Fur", .color = "#77736c", .kind = "fur"}}, {"pale", {.label = "Cheeks & muzzle", .color = "#c2b8a4", .kind = "fur"}}, {"dark", {.label = "Nose, eyes & lips", .color = "#1d1917", .kind = "leather"}}, {"tooth", {.label = "Teeth", .color = "#e9e0c6", .kind = "plastic"}}},
    .hat = HatDef{.line = 0.72, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.005, wild = c.ragged() ? 1.5 : 1;
      const Skin& hd = c.rigid(Head);
      // the scalp, down past the temples, its face edge an arch
      dome(c, "main", [=](double th) { return lerp(0.24, line - 0.015, pow(near(th, FRONT, 1.35), 0.55)) + 0.014 * wild * noise1(th * 9); }, [=](double k, double th) { return g + (0.004 + 0.007 * wild * noise1(th * 8 + k * 7)) * hs; }, {}, 44, 18);
      // the ruff over the neck
      curtain(c, "main", {
        .a0 = 58,
        .top = 0.42,
        .bottom = [&](double a) { return c.d.shoulderY + (c.torn() ? 0.07 : 0.03) + 0.018 * wild * noise1(a * 0.23) - 0.03 * smoothstep(120, 180, a); },
        .gap = [&](double a) { return (g + 0.01 + 0.014 * noise1(a * 0.3) + 0.012 * smoothstep(80, 150, a)) / hs; },
        .thick = 0.012,
        .hang = 0.24,
        .rows = 9,
        .cols = 44,
      });
      // the skull of it: a brow, and the muzzle running out over one's own forehead
      const Pt at = onHead(c, line + 0.085, FRONT, g / hs);
      const Mat4 M = Mat4().makeTranslation(0, at.p.y, at.p.z) * xf({0, 0, 0}, {13 * DEG, 0, 0}, hs);
      const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(M)); };
      ball(c.m("main"), M * xf({0, 0.02, -0.032}, {0, 0, 0}, {0.07, 0.047, 0.06}), hd, {.rows = 10, .cols = 16});
      ball(c.m("main"), M * xf({0, 0.008, 0.035}, {0, 0, 0}, {0.036, 0.031, 0.079}), hd, {.rows = 12, .cols = 14, .warp = [](Vec3& q) {
        const double k = smoothstep(-0.3, 1, q.z);
        q.x *= 1 - 0.36 * k, q.y *= 1 - 0.22 * k, q.y = max(q.y, -0.6);
      }});
      for (const double s : {1, -1}) {
        // the lip, paler; tufts of the cheek; a black slit where the eye was, under its brow; the ear, hollow in front
        ball(c.m("pale"), M * xf({s * 0.0115, -0.002, 0.045}, {0, s * -5 * DEG, 0}, {0.0215, 0.0165, 0.0635}), hd, {.rows = 8, .cols = 10});
        for (const auto& [y, z, len] : {V3{0.012, 0.0, 0.05}, V3{-0.002, 0.006, 0.046}, V3{-0.014, 0.006, 0.036}})
          sweep(c.m(y < -0.01 ? "pale" : "main"), {P(s * 0.03, y, z), P(s * 0.05, y - 0.003, z - 0.016), P(s * (0.03 + len), y - 0.012, z - 0.04)}, [=](double f) { return V2{0.0125 * hs * (1 - 0.86 * f), 0.0075 * hs * (1 - 0.8 * f)}; }, hd, {.cols = 6, .caps = true, .up = Y});
        ball(c.m("dark"), M * xf({s * 0.0335, 0.029, 0.0145}, {-14 * DEG, s * 52 * DEG, s * 26 * DEG}, {0.0135, 0.0056, 0.0036}), hd, {.rows = 4, .cols = 9});
        sweep(c.m("main"), {P(s * 0.014, 0.0385, 0.029), P(s * 0.03, 0.041, 0.015), P(s * 0.047, 0.035, -0.004)}, [=](double f) { return (0.0066 + 0.0022 * sin(PI * f)) * hs; }, hd, {.cols = 6, .caps = true});
        if (!(c.torn() && s < 0)) {
          const Vec3 root = P(s * 0.045, 0.052, -0.052), up = Vec3(s * 0.36, 0.92, -0.12).normalize(), front(s * 0.35, 0, 1);
          ball(c.m("main"), stand(root.clone().addScaledVector(up, 0.02 * hs), up, {0.0225 * hs, 0.04 * hs, 0.0125 * hs}, front), hd, {.rows = 9, .cols = 12, .warp = [](Vec3& q) {
            const double k = (q.y + 1) / 2;
            q.x *= 1 - 0.72 * k * k;
            q.z = q.z * (1 - 0.5 * k) - 0.35 * (1 - q.x * q.x) * (q.z > 0 ? 1 : 0);
          }});
          ball(c.m("dark"), stand(root.clone().addScaledVector(up, 0.017 * hs).add(Vec3(s * 0.0024 * hs, 0, 0.0062 * hs)), up, {0.0125 * hs, 0.026 * hs, 0.004 * hs}, front), hd, {.rows = 7, .cols = 8, .warp = [](Vec3& q) { q.x *= 1 - 0.6 * pow((q.y + 1) / 2, 2); }});
        }
        // the lip, and the teeth that show under it
        sweep(c.m("dark"), {P(s * 0.031, -0.012, 0.0), P(s * 0.0295, -0.0145, 0.032), P(s * 0.0245, -0.0135, 0.07), P(s * 0.009, -0.0095, 0.104)}, 0.0033 * hs, hd, {.cols = 5, .caps = true});
        for (const auto& [z, len, r] : {V3{0.09, 0.023, 0.0046}, V3{0.066, 0.0105, 0.0036}, V3{0.05, 0.0115, 0.004}, V3{0.032, 0.0105, 0.004}, V3{0.014, 0.0085, 0.0038}}) {
          if (c.ragged() && c.rand(round(z * 1000) + (s > 0 ? 0 : 50)) < (c.torn() ? 0.6 : 0.3)) continue;
          const double x = s * lerp(0.0305, 0.0155, smoothstep(0, 0.1, z)), thick = r * hs;
          sweep(c.m("tooth"), {P(x, -0.011, z), P(x * 0.98, -0.013 - len * 0.6, z + 0.001), P(x * 0.95, -0.013 - len, z - 0.003 * (len > 0.015 ? 1 : 0))}, [=](double f) { return thick * (1 - 0.86 * f); }, hd, {.cols = 6, .caps = true});
        }
      }
      ball(c.m("dark"), M * xf({0, 0.009, 0.111}, {0, 0, 0}, {0.0142, 0.011, 0.0095}), hd, {.rows = 6, .cols = 9});
    },
  });

  registerPart({
    .id = "cornerhood",
    .slot = "hat",
    .filed = filed("medieval norse"),
    .label = "Square-cornered hood",
    .about = "A hood cut from straight pieces of brown wool so that nothing is wasted: it stands up in a square corner at the back of the crown, frames the face with a woven edge, and lies on the shoulders in a cape pointed before and behind, two braided ties hanging at the throat. A herder in the rain, a fisherman, somebody who would rather not say.",
    .walks = {"labourer", "rogue", "traveller", "townsfolk"},
    .tags = {"wound"},
    .channels = {{"main", {.label = "Wool", .color = "#65503a"}}, {"trim", braid("Woven edge", "#c9b07a")}, {"tie", {.label = "Ties", .color = "#a8413a"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.76, .hair = "hide", .hidesEars = true, .low = 0.1},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double hs = c.d.hs, L = t.length, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.006;
      const Skin& hd = c.rigid(Head);
      const auto open = [=](double th) { return lerp(0, line + 0.015, pow(near(th, FRONT, 1.08), 0.7)); };
      // the corner: cloth that stands off where the top meets the back
      const Vec3 mid(0, c.t.head.sOf(0.6), c.d.headZ), way = Vec3(0, 0.8, -0.62).normalize();
      const double slack = c.ragged() ? 0.6 : 1;
      const auto corner = [=](Vec3& p) {
        const double k = max(0, (p - mid).normalize().dot(way));
        p.addScaledVector(way, 0.074 * hs * slack * pow(k, 9)), p.y -= (1 - slack) * 0.03 * hs * pow(k, 7);
      };
      dome(c, "main", open, [=](double k, double th) { return g + 0.004 * hs * noise1(th * 5 + k * 4) + 0.007 * hs * near(th, BACK, 1.6) * (1 - k); }, corner, 48, 24);
      // the seam over the crown and down the back
      List<Vec3> crown;
      const auto sewn = [&](double tt, double th, double out) {
        Vec3 p = onHead(c, tt, th, out / hs).p;
        corner(p);
        crown.push_back(p);
      };
      for (const double tt : spread(line + 0.1, 1, 8)) sewn(tt, FRONT, g + 0.0022);
      for (const double tt : spread(0.985, 0.3, 14)) sewn(tt, BACK, g + 0.0045 + 0.007 * hs * (1 - tt));
      sweep(c.m("ink"), crown, 0.0017 * hs, hd, {.cols = 4});
      // the woven edge round the face
      c.loft("trim", "head", {.from = [=](double th) { return open(th) - 0.002; }, .to = [=](double th) { return open(th) + 0.055; }, .cols = 36, .steps = 3, .theta = V2{FRONT - 1.06, FRONT + 1.06}, .offset = [=](double k) { return g + 0.004 * hs + 0.0022 * sin(PI * k); }, .lipStart = 0.004, .tear = false});
      // the cape, square-cut: a point before and one behind
      const double G = topGap(c) + 0.006;
      const auto edge = [t = &t, torn = c.torn(), ragged = c.ragged()](double th) { return t->m("neckBase", -0.088 - 0.062 * pow(near(th, FRONT, 1.05), 1.4) - 0.075 * pow(near(th, BACK, 1.05), 1.4) + (torn ? 0.05 * near(th, 0.6, 0.5) : 0) - (ragged ? 0.008 * noise1(th * 9) : 0)); };
      c.loft("main", "torso", {.from = edge, .to = 1, .rows = 14, .cols = 56, .offset = [=](double k) { return lerp(G + 0.006 * sin(PI * k), 0.006, smoothstep(0.55, 0.85, k)); }, .lipStart = 0.005});
      if (!c.ragged()) c.loft("trim", "torso", {.from = [=](double th) { return edge(th) + 0.003 / L; }, .to = [=](double th) { return edge(th) + 0.016 / L; }, .cols = 56, .steps = 2, .offset = [=] { return G + 0.0032; }});
      // the ties, plaited, from the corners of the opening
      if (c.torn()) return;
      const Skin& chest = c.rigid(Chest);
      for (const double s : {1, -1}) {
        const Pt a = on(t, t.m("neckBase", -0.028), FRONT - s * 0.17, G + 0.007), b = on(t, t.m("neckBase", -0.1 - (s > 0 ? 0.02 : 0)), FRONT - s * 0.24, G + 0.008);
        sweep(c.m("tie"), {a.p, a.p.clone().lerp(b.p, 0.5).addScaledVector(a.n, 0.003), b.p}, [](double f) { return 0.0031 + 0.0007 * sin(f * 48); }, chest, {.cols = 6, .caps = true});
        ball(c.m("tie"), facing(b.p, b.n, {0.006, 0.0068, 0.0052}), chest, {.rows = 4, .cols = 7});
        for (const double dx : {-0.004, 0.004}) sweep(c.m("tie"), {b.p, b.p + Vec3(dx, -0.02, 0.001)}, [](double f) { return 0.0024 + 0.0012 * f; }, chest, {.cols = 4, .caps = true});
      }
    },
  });

  registerPart({
    .id = "silkcap",
    .slot = "hat",
    .filed = filed("medieval norse"),
    .label = "Silk cap with ties",
    .about = "A close little cap of bright silk sewn from one strip, coming to a soft peak behind the crown, edged with a woven band and tied under the chin with two ribbons: a married woman of the harbour town, a farmer's wife on a feast day.",
    .walks = {"townsfolk", "gentry", "labourer", "learned"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Silk", .color = "#c9973a"}}, {"trim", braid("Woven edge", "#f0e2b8")}, {"tie", {.label = "Ribbons", .color = "#b0392f"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.05) + 0.002;
      const Skin& hd = c.rigid(Head);
      // from the hairline over the ears to the nape
      const auto edge = [=](double th) {
        const double a = offFront(th) / DEG;
        return lerp(line + 0.055, line - 0.2, smoothstep(28, 88, a)) - 0.06 * smoothstep(105, 170, a);
      };
      const Vec3 mid(0, c.t.head.sOf(0.6), c.d.headZ), way = Vec3(0, 0.76, -0.65).normalize();
      const auto peak = [=, ragged = c.ragged()](Vec3& p) { p.addScaledVector(way, (ragged ? 0.012 : 0.026) * hs * pow(max(0, (p - mid).normalize().dot(way)), 12)); };
      dome(c, "main", edge, [=](double k, double th) { return g + (0.002 + 0.0024 * noise1(th * 6 + k * 5)) * hs * (1 - k); }, peak, 44, 18);
      c.loft("trim", "head", {.from = [=](double th) { return edge(th) - 0.004; }, .to = [=](double th) { return edge(th) + 0.06; }, .cols = 44, .steps = 3, .offset = [=](double k) { return g + 0.0038 * hs + 0.0014 * sin(PI * k); }, .lipStart = 0.003, .tear = false});
      // gathers at the back, and the seam over the crown
      List<Vec3> crown;
      const auto sewn = [&](double tt, double th, double out) {
        Vec3 p = onHead(c, tt, th, out / hs).p;
        peak(p);
        crown.push_back(p);
      };
      for (const double tt : spread(line + 0.13, 1, 7)) sewn(tt, FRONT, g + 0.0016);
      for (const double tt : spread(0.985, 0.72, 7)) sewn(tt, BACK, g + 0.0036);
      sweep(c.m("ink"), crown, 0.0014 * hs, hd, {.cols = 4});
      for (const double a : {-0.5, -0.25, 0.25, 0.5}) strokes(c, "ink", "head", g + 0.0052, {{edge(BACK) + 0.075, edge(BACK) + 0.17, BACK + a, BACK + a * 0.7}}, {.width = 0.0018});
      if (c.torn()) return;
      // the ribbons: from before the ears under the jaw, and a bow at the chin
      piping(c, "tie", "head", [&](double f) { return V2{lerp(edge(FRONT - 1.35) + 0.01, 0.035, pow(sin(PI * f), 0.72)), lerp(FRONT - 1.35, FRONT + 1.35, f)}; }, [](double th) { return 0.0042 + 0.002 * near(th, FRONT, 0.5); }, 0.0036 * hs, 20, 5);
      const Vec3 k = onHead(c, 0.035, FRONT, 0.0075 / hs).p, dn = Vec3(0, -1, 0.35).normalize();
      ball(c.m("tie"), facing(k, -dn, {0.0062 * hs, 0.0062 * hs, 0.0056 * hs}), hd, {.rows = 4, .cols = 7});
      for (const double s : {1, -1}) sweep(c.m("tie"), {k, k + Vec3(s * 0.008 * hs, -0.016 * hs, 0.007 * hs), k + Vec3(s * 0.013 * hs, -0.036 * hs, 0.007 * hs)}, [=](double f) { return V2{(0.0045 + 0.0018 * f) * hs, 0.0013 * hs}; }, hd, {.cols = 5, .caps = true, .up = X});
    },
  });

  registerPart({
    .id = "lambhood",
    .slot = "hat",
    .filed = filed("medieval norse"),
    .label = "Black lambskin hood",
    .about = "A close hood of curly black lambskin lined with white fur that shows in a thick soft edge all round the face, lying over the collar: the hood of a seeress who walks from farm to farm in the dark of the year and is given the high seat.",
    .walks = {"learned", "performer", "gentry"},
    .tags = {"wound"},
    .channels = {{"main", {.label = "Lambskin", .color = "#2b2622", .kind = "fur"}}, {"lining", {.label = "White lining", .color = "#ebe4d3", .kind = "fur"}}},
    .hat = HatDef{.line = 0.76, .hair = "hide", .hidesEars = true, .low = 0.1},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double hs = c.d.hs, L = t.length, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.005, W = 1.12;
      const auto open = [=](double th) { return lerp(0, line + 0.02, pow(near(th, FRONT, W), 0.7)); };
      const auto curl = [hs, ragged = c.ragged()](double a, double b) { return (0.0045 + 0.005 * pow(abs(sin(a * 9 + 2 * sin(b * 11)) * cos(b * 13 + sin(a * 7))), 0.6)) * hs * (ragged ? 0.7 : 1); };
      dome(c, "main", open, [=](double k, double th, double tt) { return g + curl(th, tt * 2) * smoothstep(0, 0.12, k) + 0.006 * hs * near(th, BACK, 1.6) * (1 - k); }, {}, 72, 28);
      const double G = topGap(c) + 0.006;
      const auto edge = [t = &t, torn = c.torn()](double th) { return t->m("neckBase", -0.062 - 0.012 * near(th, FRONT, 1) - 0.006 * noise1(th * 6) + (torn ? 0.05 * near(th, 2.6, 0.6) : 0)); };
      c.loft("main", "torso", {.from = edge, .to = 1, .rows = 12, .cols = 64, .offset = [=](double k, double th, double tt) { return lerp(G + 0.005 * sin(PI * k), 0.006, smoothstep(0.5, 0.85, k)) + curl(th, tt * 6) * 0.8 * (1 - smoothstep(0.6, 0.9, k)); }, .lipStart = 0.007});
      // the white of the lining, turned out round the face and at the hem
      c.loft("lining", "head", {.from = [=](double th) { return open(th) - 0.03; }, .to = [=](double th) { return open(th) + 0.05; }, .cols = 48, .steps = 6, .theta = V2{FRONT - W + 0.02, FRONT + W - 0.02}, .offset = [=](double k, double th) { return g - 0.002 + (0.0095 + 0.0045 * noise1(th * 13 + k * 3)) * hs * pow(max(0, sin(PI * k)), 0.5); }, .tear = false});
      if (!c.ragged()) c.loft("lining", "torso", {.from = [=](double th) { return edge(th) - 0.007 / L; }, .to = [=](double th) { return edge(th) + 0.011 / L; }, .cols = 64, .steps = 4, .offset = [=](double k, double th) { return G + (0.003 + 0.004 * noise1(th * 11)) * sqrt(max(0, sin(PI * k))); }, .tear = false});
    },
  });

  // (a channel of their own for the plaits: where hair is hairs, whiskers grow out of all that is in `main`)
  Named<ChannelDef> plaits = BEARD;
  plaits.take({{"plait", {.label = "Plaits", .color = "@hair", .kind = "hair"}}, {"ring", {.label = "Rings", .color = SILVER, .kind = "metal"}}});
  registerPart({
    .id = "plaited",
    .slot = "beard",
    .filed = filed("medieval norse"),
    .label = "Beard in two plaits",
    .about = "A full beard drawn at the chin into two plaits that hang to the breastbone, a ring round the end of each.",
    .tags = {"jaw", "wide", "long"},
    .channels = plaits,
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double hs = d.hs;
      const Tube& torso = c.t.torso;
      groomed(c, [&] {
        moustache(c, 1.25, 2.1, 24);
        jawBeard(c, FULL_TOP, 0.014, 98, 0.016);
        jawTufts(c, FULL_TOP, 0.014, 98, 0.018, 0.016);
      });
      // each plait starts on the front of the chin and rests on the chest, over whatever is worn there
      const double chin = d.chinY, over = topLayer(c) + (c.has("cape") || c.has("shoulders") ? 0.032 : 0), r = 0.0118 * hs;
      const Skin &chest = c.rigid(Chest), &head = c.rigid(Head);
      const Doubles back{0, 0.002, 0.008, 0.018, 0.028};
      const auto skinOf = [&](const Vec3& p) {
        const double k = smoothstep(d.neckY - 0.01, chin + 0.01, p.y);
        Skin mix;
        for (size_t i = 0; i < mix.size(); i++) mix[i] = float(head[i] * (0.35 + 0.65 * k) + chest[i] * 0.65 * (1 - k));
        return mix;
      };
      for (const double s : {1, -1}) {
        const double len = c.torn() && s < 0 ? 0.6 : 1;
        Doubles ys;
        for (const double v : {0.022, -0.018, -0.06, -0.105, -0.15}) ys.push_back(chin + (v < 0 ? v * len : v) * hs);
        const double z0 = onHead(c, c.t.head.tOf(ys[0]), FRONT, 0.012).p.z;
        List<Vec3> pts;
        for (int i = 0; i < 5; i++) {
          const double y = ys[i], x = s * (0.011 + 0.0045 * i) * hs, tt = torso.tOf(y), front = tt < torso.m("neckBase") ? torso.pos(tt, FRONT).z + over + r * 0.9 : 0;
          pts.push_back({x, y, max(z0 - back[i] * hs, front)});
        }
        plait(c, pts, r, X, skinOf, false, "plait");
        const Vec3 e = pts[4], dir = (e - pts[3]).normalize();
        const Skin sk = skinOf(e);
        if (!(c.ragged() && s < 0)) lathe(c.m("ring"), {{0.0088, -0.0062}, {0.0102, -0.005}, {0.0102, 0.005}, {0.0088, 0.0062}, {0.007, 0.004}, {0.007, -0.004}, {0.0088, -0.0062}}, stand(e, dir, {hs, hs, hs}), sk, {.cols = 12});
        sweep(c.m("plait"), {e, e.clone().addScaledVector(dir, 0.016 * hs), e.clone().addScaledVector(dir, 0.036 * hs)}, [=](double f) { return 0.0082 * hs * tailW(0.25 + 0.75 * f) + 0.0005; }, sk, {.cols = 7, .caps = true});
      }
    },
  });
}

}  // namespace

// ---- round the shoulders, on the back and at the hips --------------------------------------------------

namespace {

void bringBack() {
  registerPart({
    .id = "wolfpelt",
    .slot = "cape",
    .filed = filed("medieval norse"),
    .label = "Wolf skin",
    .about = "The whole skin of a wolf worn as a cloak, the dark saddle down the back, the tail and the hind legs hanging behind the knees, the forelegs crossed and knotted on the breast: an outlaw, a hunter, one of those who go into a fight without mail and bite their shields.",
    .walks = {"rogue", "guard", "traveller", "performer"},
    .channels = {{"main", {.label = "Fur", .color = "#77736c", .kind = "fur"}}, {"dark", {.label = "Saddle & tail tip", .color = "#45413d", .kind = "fur"}}, {"lining", {.label = "Skin side", .color = "#b08e66", .kind = "leather"}}, {"claw", {.label = "Claws", .color = "#2a231d", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double wild = c.ragged() ? 1.6 : 1, hemY = d.ankleY + d.legL * 0.47;
      const Cloak k = cloak(c, "main", "lining", {.hemY = hemY, .hemW = 0.235, .folds = 2, .foldDepth = 0.016, .lean = 0.045, .hemFn = [wild, torn = c.torn()](double a) { return 1 - 0.13 * pow(abs(a), 1.5) + 0.03 * wild * noise1(a * 11) - (torn ? 0.2 * near(a, 0.55, 0.4) : 0); }});
      const auto skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      const Vec3 away(0, 0, -1);
      // the fur, in rows that lap over one another like shingles, each with a torn lower edge; the back between them dark
      const int R = 6;
      const auto saddle = [](double v) { return 0.5 - 0.3 * v + 0.05 * noise1(v * 9); };
      using Edge = Fn<double(double v)>;
      for (int i = R - 1; i >= 0; i--) {
        const double v0 = 0.015 + (i * 0.93) / R, v1 = v0 + 1.32 / R;
        const auto row = [&](const Str& ch, const Edge& a0, const Edge& a1, int cols, int seed, double thick) {
          sheet(c.m(ch), 4, c.n(cols), [&](double u, double v, Vec3& out) {
            const int j = int(round(u * c.n(cols)));
            const double tip = j % 2 ? 1 : 0.76 + 0.14 * noise1(j * 1.7 + seed), reach = 1 + 0.3 * wild * (noise1(j * 0.9 + seed * 3) - 0.5), w = lerp(v0, min(0.99, v1), v);
            out = k.point(lerp(a0(w), a1(w), u), min(0.995, lerp(v0, lerp(v0, v1, tip * reach), v)), -0.001 - thick * (0.25 + 0.75 * sin(PI * min(0.85, 0.15 + 0.8 * v))));
          }, by, away);
        };
        row("main", [] { return -0.99; }, [&](double v) { return -saddle(v) + 0.04; }, 15, i * 7 + 1, 0.0075);
        row("main", [&](double v) { return saddle(v) - 0.04; }, [] { return 0.99; }, 15, i * 7 + 3, 0.0075);
        const auto step = [&](double v) { return (saddle(v) + 0.02) * (1.16 - 0.42 * smoothstep(v0 + 0.03, v1, v)); };
        row("dark", [&](double v) { return -step(v); }, [&](double v) { return step(v) * (1 + 0.1 * sin(i * 2.1)); }, 15, i * 7 + 5, 0.0105);
      }
      for (int i = 0; i < 26; i++) {
        const double a = (i % 2 ? 1 : -1) * lerp(0.62, 0.93, noise1(i * 7.3)), v = 0.12 + 0.82 * ((i + 0.5) / 26);
        if (c.torn() && v > 0.7) continue;
        List<Vec3> pts;
        for (const double f : {0.0, 0.5, 1.0}) pts.push_back(k.point(a + 0.02 * f * sin(i), min(0.99, v + 0.05 * f), -0.0092 - 0.001 * f));
        sweep(c.m("dark"), pts, [](double f) { return V2{0.0062 * sin(PI * lerp(0.12, 0.95, f)), 0.0012}; }, by, {.cols = 5, .caps = true, .up = X});
      }
      // the shag along the edge
      for (int i = 0; i < 20; i++) {
        const Vec3 p = k.point(lerp(-0.96, 0.96, double(i) / 19), 0.955, -0.002);
        const double len = 0.034 * wild * (0.7 + 0.6 * noise1(i * 3.1));
        sweep(c.m("main"), {p, p + Vec3(0.004 * sin(i * 2.3), -len, -0.001), p + Vec3(0.007 * sin(i * 2.3), -len * 2, 0.002)}, [](double f) { return 0.0125 * (1 - 0.86 * f); }, by, {.cols = 5, .caps = true});
      }
      // a leg of the skin, laid flat, with its claws and the dark lines between the toes
      const auto paw = [&](const List<Vec3>& path, double r, const Fn<Skin(const Vec3& p)>& skin, const Vec3& flat) {
        sweep(c.m("main"), path, [=](double f) {
          const double w = r * (1 - 0.36 * smoothstep(0, 0.7, f) + 0.16 * smoothstep(0.75, 1, f));
          return V2{w, w * 0.6};
        }, skin, {.cols = 8, .caps = true, .up = flat});
        const Vec3 e = path[path.size() - 1], dir = (e - path[path.size() - 2]).normalize(), side = Vec3().crossVectors(dir, flat).normalize();
        const Skin s = skin(e);
        ball(c.m("main"), stand(e, dir, {r * 0.86, r * 1.25, r * 0.62}, flat), s, {.rows = 6, .cols = 9});
        for (const double x : {-1.5, -0.5, 0.5, 1.5}) {
          const Vec3 b = e.clone().addScaledVector(dir, r * (1.02 - 0.12 * abs(x))).addScaledVector(side, x * r * 0.4);
          sweep(c.m("claw"), {b, b.clone().addScaledVector(dir, r * 0.55).addScaledVector(flat, -r * 0.05)}, [=](double f) { return r * 0.2 * (1 - 0.8 * f); }, s, {.cols = 5, .caps = true});
        }
        for (const double x : {-0.8, 0.0, 0.8}) {
          const Vec3 b = e.clone().addScaledVector(side, x * r * 0.42).addScaledVector(flat, r * 0.56);
          sweep(c.m("dark"), {b.clone().addScaledVector(dir, r * 0.35), b.clone().addScaledVector(dir, r * 0.82).addScaledVector(flat, -r * 0.1), b.clone().addScaledVector(dir, r * 1.14).addScaledVector(flat, -r * 0.34)}, r * 0.07, s, {.cols = 4, .caps = true});
        }
      };
      // the hind legs from the lower corners, and the tail
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const Vec3 a = k.point(s * 0.8, 0.9, -0.003);
        const double len = 0.2;
        paw({a, a + Vec3(s * 0.012, -len * 0.5, -0.004), a + Vec3(s * 0.004, -len, 0.002)}, 0.031, by, away);
      }
      const Vec3 b = k.point(0, 0.95, -0.004);
      const List<Vec3> tail{b, b + Vec3(0.004, -0.07, -0.012), b + Vec3(0.014, -0.15, -0.012), b + Vec3(0.02, -0.225, -0.002)};
      sweep(c.m("main"), tail, [](double f) { return 0.012 + 0.021 * sin(PI * min(1, 0.12 + 0.8 * f)) * (1 - 0.3 * f); }, by, {.cols = 9, .caps = true});
      sweep(c.m("dark"), {tail[2].clone().lerp(tail[3], 0.45), tail[3], tail[3] + Vec3(0.002, -0.035, 0.004)}, [](double f) { return 0.0245 * (1 - 0.88 * f * f); }, by, {.cols = 8, .caps = true});
      // the scruff round the neck, and the forelegs over the shoulders to a knot on the breast
      const double gap = k.gap + 0.003;
      const Drape dr = drape(c, gap, gap, 0.098);
      drapeSheet(c, "main", dr, [] { return 0.026; }, [&](double phi) { return 0.13 + 0.025 * near(phi, BACK, 1.2) - 0.03 * near(phi, FRONT, 0.9) - 0.024 * pow(abs(cos(phi)), 1.5) + 0.016 * wild * noise1(phi * 12); },
        [&](double phi, double v) { return (0.013 + 0.008 * noise1(phi * 8 + v * 5)) * pow(wild, 0.3) * pow(max(0, sin(PI * min(1, v * 0.86 + 0.1))), 0.5); }, {.rows = 9, .cols = 72, .lip = 0.01});
      for (const double s : {1, -1}) {
        const double low = s < 0 && c.torn() ? 0.6 : 1, e = s > 0 ? 0.021 : 0.011;
        paw({dr.at(FRONT - s * 0.95, 0.1, 0.012), dr.at(FRONT - s * 0.5, 0.118, 0.016), dr.at(FRONT, 0.146, e + 0.004), dr.at(FRONT + s * 0.2, 0.19 * low + 0.03, e), dr.at(FRONT + s * 0.27, 0.245 * low + 0.02, e - 0.002)}, 0.037, [&](const Vec3& p) { return dr.skin(p); }, dr.normal(FRONT, 0.17));
      }
      ball(c.m("main"), facing(dr.at(FRONT, 0.147, 0.026), dr.normal(FRONT, 0.147), {0.029, 0.026, 0.021}), c.rigid(Chest), {.rows = 6, .cols = 9});
    },
  });

  registerPart({
    .id = "stonecloak",
    .slot = "cape",
    .filed = filed("medieval norse"),
    .label = "Cloak set with stones",
    .about = "A long dark blue cloak with a broad worked collar, polished stones set all round the collar, down both edges and along the hem, and a strap across the breast from one silver clasp to the other: a seeress, a singer of old songs, a woman of rank who has outlived two husbands.",
    .walks = {"learned", "performer", "gentry"},
    .channels = {{"main", {.label = "Wool", .color = "#28406b"}}, {"lining", {.label = "Lining", .color = "#1b2a47"}}, {"trim", braid("Collar & edges", "#c8a85a")}, {"stone", {.label = "Stones", .color = "#7fd0c8", .kind = "glass"}}, {"metal", {.label = "Clasps & settings", .color = SILVER, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      Fn<double(double a)> cut;
      if (c.ragged()) cut = [torn = c.torn()](double a) { return 1 - 0.03 * noise1(a * 9 + 2) - (torn ? 0.12 * smoothstep(0.1, 0.7, a) : 0); };
      const Cloak k = cloak(c, "main", "lining", {.hemY = c.d.ankleY + 0.1, .hemW = 0.3, .folds = 3, .foldDepth = 0.03, .lean = 0.02, .hemFn = cut, .cols = 23, .ink = "ink"});
      const auto skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      const Vec3 away(0, 0, -1);
      const auto strip = [&](double a0, double a1, double v0, double v1, int rows, int cols) { sheet(c.m("trim"), rows, cols, [&](double u, double v, Vec3& out) { out = k.point(lerp(a0, a1, u), lerp(v0, v1, v), -0.0018); }, by, away); };
      strip(-0.985, 0.985, 0.95, 0.99, 2, c.n(40));
      for (const double s : {1, -1}) strip(s > 0 ? 0.87 : -0.985, s > 0 ? 0.985 : -0.87, 0.05, 0.95, c.n(24), 2);
      int id = 0;
      const auto gem = [&](const Vec3& p, const Vec3& n, double r, const Skin& s) {
        const int i = id++;
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.25)) return ball(c.m("ink"), facing(p, n, {r * 0.8, r * 0.8, 0.0012}), s, {.rows = 3, .cols = 7});
        ball(c.m("metal"), facing(p, n, {r * 1.32, r * 1.32, r * 0.36}), s, {.rows = 3, .cols = 10});
        ball(c.m("stone"), facing(p.clone().addScaledVector(n, r * 0.2), n, {r, r, r * 0.72}), s, {.rows = 4, .cols = 9});
      };
      // down both edges and along the hem
      for (const double s : {1, -1})
        for (int i = 0; i < 9; i++) {
          const Vec3 p = k.point(s * 0.928, 0.1 + 0.1 * i, -0.0035);
          gem(p, Vec3(s * 0.5, 0, -1).normalize(), i % 2 ? 0.0085 : 0.0115, by(p));
        }
      for (int i = 0; i < 9; i++) {
        const Vec3 p = k.point(lerp(-0.74, 0.74, i / 8.0), 0.97, -0.004);
        gem(p, away, i % 2 ? 0.0085 : 0.0115, by(p));
      }
      // the collar, lying over the shoulders and open at the throat
      const Drape dr = drape(c, k.gap + 0.0035, k.gap + 0.0035, 0.098);
      const double G = 0.26;
      const auto reach = [](double phi) { return 0.142 + 0.012 * near(phi, BACK, 1.3) - 0.05 * pow(abs(cos(phi)), 1.3); };
      drapeSheet(c, "trim", dr, [&](double phi) { return lerp(reach(phi) - 0.002, 0.04, smoothstep(G - 0.05, G + 0.02, offFront(phi))); }, reach, [] { return 0; }, {.rows = 8, .cols = 88, .lip = 0.007});
      List<Vec3> hem;
      for (const double phi : spread(FRONT + G + 0.06, FRONT + TAU - G - 0.06, c.n(64))) hem.push_back(dr.at(phi, reach(phi) - 0.004, 0.0022));
      sweep(c.m("metal"), hem, 0.0026, [&](const Vec3& p) { return dr.skin(p); }, {.cols = 5, .caps = true});
      // (evenly by length along the middle of it)
      const int N = 160, M = 19;
      const double phi0 = FRONT + G + 0.2, phi1 = FRONT + TAU - G - 0.2;
      const auto along = [&](int i) { return lerp(phi0, phi1, double(i) / N); };
      const auto P = [&](int i, double e) { return dr.at(along(i), reach(along(i)) - 0.044, e); };
      Doubles run{0};
      for (int i = 1; i <= N; i++) run.push_back(run[i - 1] + P(i, 0).distanceTo(P(i - 1, 0)));
      for (int j = 0, i = 0; j < M; j++) {
        while (i < N && run[i] < (run[N] * j) / (M - 1)) i++;
        const Vec3 p = P(i, 0.0035);
        gem(p, dr.normal(along(i), reach(along(i)) - 0.044), j % 2 ? 0.0088 : 0.0128, dr.skin(p));
      }
      // the strap from clasp to clasp
      const Skin& chest = c.rigid(Chest);
      List<Pt> ends;
      for (const double s : {1, -1}) {
        const double phi = FRONT + s * (G + 0.07), sd = reach(phi) - 0.034;
        ends.push_back({dr.at(phi, sd, 0.0125), dr.normal(phi, sd)});
      }
      for (const Pt& e : ends) {
        ball(c.m("metal"), facing(e.p, e.n, {0.0195, 0.0195, 0.0072}), chest, {.rows = 5, .cols = 14});
        ball(c.m("stone"), facing(e.p.clone().addScaledVector(e.n, 0.0045), e.n, {0.0088, 0.0088, 0.006}), chest, {.rows = 4, .cols = 9});
      }
      if (c.torn()) return;
      const Vec3 mid = dr.at(FRONT, reach(FRONT) - 0.016, 0.0125);
      sweep(c.m("trim"), {ends[0].p, ends[0].p.clone().lerp(mid, 0.55).addScaledVector(ends[0].n, 0.002), mid, ends[1].p.clone().lerp(mid, 0.55).addScaledVector(ends[1].n, 0.002), ends[1].p}, Girth(0.0085, 0.0022), chest, {.cols = 5, .up = Y});
    },
  });

  registerPart({
    .id = "furbale",
    .slot = "back",
    .filed = filed("medieval norse"),
    .label = "Bale of furs",
    .about = "Three pelts rolled fur side out and roped together to be carried on the back, a brown, a grey and a red one, a tail hanging from the bale: what the trader brings south over the ice and what the tax is paid in.",
    .walks = {"traveller", "labourer", "rogue"},
    .channels = {{"main", {.label = "Bear", .color = "#5a3d28", .kind = "fur"}}, {"grey", {.label = "Wolf", .color = "#8a857c", .kind = "fur"}}, {"red", {.label = "Fox", .color = "#b3622c", .kind = "fur"}}, {"skin", {.label = "Skin side", .color = "#c4a57c", .kind = "leather"}}, {"rope", {.label = "Rope", .color = "#c9b385"}}, {"strap", {.label = "Strap", .color = "#3d2716", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = IRON, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle", 0.018);
      const double s = min(1.1, backScale(c));
      const Mat4 M = Mat4().makeTranslation(0, c.d.chestY - 0.01, -(back::stand(c) + 0.004)) * xf({0, 0, 0}, {0, 180 * DEG, 0}, s);
      // in its own frame x is across, y up and z away from the back
      const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(M)); };
      struct Roll { const char* ch; double y, z, r, half, seed; };
      for (const Roll& roll : {Roll{"main", 0.072, 0.074, 0.066, 0.2, 3}, Roll{"grey", -0.066, 0.068, 0.059, 0.186, 11}, Roll{"red", 0.006, 0.142, 0.052, 0.168, 23}}) {
        const double r = roll.r, half = roll.half, seed = roll.seed;
        const Mat4 R = xf({0, roll.y, roll.z}, {0, 0, 90 * DEG + 0.03 * sin(seed)});
        lathe(c.m(roll.ch), {{r * 0.62, -half + 0.004}, {r * 0.86, -half}, {r, -half + 0.012}, {r * 1.03, -half * 0.72}, {r, -half * 0.5}, {r * 1.02, 0}, {r, half * 0.5}, {r * 1.03, half * 0.72}, {r, half - 0.012}, {r * 0.86, half}, {r * 0.62, half - 0.004}}, M * R, chest, {.cols = 22, .warp = [&](Vec3& p, double a, int i) {
          if (i < 2 || i > 8) return;
          const double f = 1 + (0.16 * (noise1(a * 4 + p.y * 31 + seed) - 0.5) + 0.06 * sin(a * 11 + p.y * 90)) * (c.ragged() ? 1.4 : 1) - 0.16 * exp(-pow((abs(p.y) - 0.098) / 0.014, 2));
          p.x *= f, p.z *= f;
        }});
        for (const double e : {1, -1}) {
          // the end of the roll: skin side in, wound up
          lathe(c.m("skin"), e > 0 ? List<V2>{{r * 0.66, half - 0.005}, {0, half - 0.002}} : List<V2>{{0, -half + 0.002}, {r * 0.66, -half + 0.005}}, M * R, chest, {.cols = 16});
          List<Vec3> coil;
          for (int i = 0; i < 22; i++) {
            const double a = (i / 21.0) * TAU * 1.9 + seed, q = r * (0.1 + 0.5 * (i / 21.0));
            coil.push_back(Vec3(cos(a) * q, e * (half - 0.0008), sin(a) * q).applyMatrix4(R).applyMatrix4(M));
          }
          sweep(c.m("ink"), coil, 0.0013 * s, chest, {.cols = 3});
        }
      }
      // two ropes round all three
      for (const double x : {0.098, -0.098}) {
        if (c.torn() && x < 0) continue;
        List<Vec3> hull;
        for (const auto& [y, z] : {V2{0.13, 0.03}, V2{0.139, 0.075}, V2{0.115, 0.122}, V2{0.05, 0.186}, V2{0.004, 0.193}, V2{-0.044, 0.18}, V2{-0.107, 0.116}, V2{-0.123, 0.07}, V2{-0.112, 0.024}, V2{-0.06, 0.004}, V2{0.06, 0.004}}) hull.push_back(P(x + 0.004 * sin(y * 40), y, z));
        sweep(c.m("rope"), hull, [=](double f) { return (0.0052 + 0.0007 * sin(f * 260)) * s; }, chest, {.closed = true, .cols = 6});
        ball(c.m("rope"), facing(P(x, 0.045, 0.19), Vec3(0, 0, -1), {0.0105 * s, 0.009 * s, 0.008 * s}), chest, {.rows = 4, .cols = 7});
        for (const double dx : {-0.008, 0.009}) sweep(c.m("rope"), {P(x, 0.045, 0.194), P(x + dx, 0.02, 0.202), P(x + dx * 1.7, -0.012, 0.196)}, 0.0036 * s, chest, {.cols = 5, .caps = true});
      }
      // the fox's tail
      if (c.ragged()) return;
      const List<Vec3> q{P(0.152, -0.02, 0.15), P(0.166, -0.07, 0.152), P(0.17, -0.135, 0.143), P(0.163, -0.19, 0.132)};
      sweep(c.m("red"), q, [=](double f) { return (0.01 + 0.019 * sin(PI * min(1, 0.1 + 0.85 * f))) * s; }, chest, {.cols = 8, .caps = true});
      sweep(c.m("grey"), {q[2].clone().lerp(q[3], 0.6), q[3], q[3] + Vec3(0, -0.028, 0.002)}, [=](double f) { return 0.0205 * (1 - 0.86 * f * f) * s; }, chest, {.cols = 7, .caps = true});
    },
  });
}

void bringHips() {
  registerPart({
    .id = "seax",
    .slot = "hip",
    .filed = filed("medieval norse"),
    .label = "Long knife slung level",
    .about = "A broad one-edged knife as long as a forearm, in a leather sheath bound with bronze along the edge and hung nearly level across the left hip from two straps, the handle forward: it cuts bread, rope and arguments.",
    .walks = {"labourer", "townsfolk", "guard", "rogue", "traveller", "gentry"},
    .keeps = {{"hipL", "dagger"}},
    .channels = {{"strap", {.label = "Belt & straps", .color = "#3b2b1f", .kind = "leather"}}, {"sheath", {.label = "Sheath", .color = "#6b4226", .kind = "leather"}}, {"metal", {.label = "Binding & rivets", .color = BRONZE, .kind = "metal"}}, {"blade", {.label = "Blade", .color = "#aab0b5", .kind = "metal"}}, {"grip", {.label = "Handle", .color = "#d9c9a0", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.03);
      const Skin &sk = c.rigid(LeftHipGear), &hips = c.rigid(Hips);
      // a stiff thing along a round hip: from a place forward of it to one behind and a little lower, moved out until its middle clears the cloth
      Vec3 top = hung(c, at, 34 * DEG, -0.05, 0.016).p;
      const Vec3 low = hung(c, at, -34 * DEG, -0.125, 0.016).p, mid = hung(c, at, 4 * DEG, -0.085, 0.0145).p, dir = (low - top).normalize();
      Vec3 out = Vec3(1, 0.04, 0.05).normalize();
      out.addScaledVector(dir, -out.dot(dir)).normalize();
      top.addScaledVector(out, max(0, (mid - top).dot(out)));
      // `wide`: across the blade, the edge downward
      Vec3 wide = Vec3().crossVectors(dir, out).normalize();
      if (wide.y > 0) wide.negate();
      const double len = 0.265;
      const auto P = [&](double x, double w = 0, double o = 0) { return Vec3(top.clone().addScaledVector(dir, x).addScaledVector(wide, w).addScaledVector(out, o)); };
      const bool open = c.torn() || !c.home("hipL");
      // the sheath: straight along the back of the blade, the edge side swelling and running to a point
      const auto wAt = [](double f) { return 0.021 + 0.006 * sin(PI * min(1, f * 1.3)) - 0.02 * smoothstep(0.68, 1, f); };
      const List<double> xs = spread(open ? 0.03 : 0, 1, 9);
      List<Vec3> spine, bound;
      for (const double f : xs) spine.push_back(P(f * len, wAt(f) - 0.021)), bound.push_back(P(f * len, 2 * wAt(f) - 0.0215));
      sweep(c.m("sheath"), spine, [&](double f) {
        const double g = lerp(xs[0], 1, f);
        return V2{wAt(g), 0.0085 * (1 - 0.35 * g)};
      }, sk, {.cols = 10, .caps = true, .up = wide});
      if (!c.ragged()) {
        sweep(c.m("metal"), bound, 0.0033, sk, {.cols = 5, .caps = true});
        for (int i = 0; i < 7; i++) {
          const double f = 0.08 + i * 0.125;
          ball(c.m("metal"), facing(P(f * len, 2 * wAt(f) - 0.028, 0.0088 * (1 - 0.35 * f)), out, {0.0036, 0.0036, 0.0026}), sk, {.rows = 3, .cols = 6});
        }
      }
      for (const double f : {0.09, 0.56}) sweep(c.m("metal"), {P(f * len - 0.007, wAt(f) - 0.021), P(f * len + 0.007, wAt(f) - 0.021)}, Girth(wAt(f) * 1.08, 0.0102 * (1 - 0.35 * f)), sk, {.cols = 10, .caps = true, .up = wide});
      Fn<void(const Mat4& m)> knife;
      if (!c.torn()) knife = [&] {
        sweep(c.m("metal"), {P(-0.004, -0.001), P(-0.011, -0.001)}, Girth(0.0165, 0.0105), sk, {.cols = 9, .caps = true, .up = wide});
        sweep(c.m("grip"), {P(-0.011, -0.002), P(-0.045, -0.003), P(-0.08, -0.002), P(-0.118, 0.002)}, [](double f) { return V2{0.0118 + 0.0022 * sin(PI * f) + 0.0035 * smoothstep(0.75, 1, f), 0.0092}; }, sk, {.cols = 9, .caps = true, .up = wide});
        sweep(c.m("metal"), {P(-0.115, 0.0016), P(-0.121, 0.0022)}, Girth(0.0158, 0.0105), sk, {.cols = 9, .caps = true, .up = wide});
        if (c.alone.empty()) return;
        // only ever seen out of its sheath: broad, thick at the back, the back breaking down to the point
        for (const double o : {1, -1})
          sheet(c.m("blade"), 2, 12, [&](double u, double v, Vec3& p) {
            const double f = u * 0.95, e = 2 * wAt(f) - 0.026, b = -0.0185 + 0.03 * smoothstep(0.72, 1, f);
            p = P(f * len, lerp(b, max(b, e), v), o * 0.0024 * (1 - v) * (1 - 0.6 * f));
          }, [&] { return sk; }, out * o);
      };
      c.keep("hipL", {.bone = LeftHipGear, .at = P(-0.06, -0.002), .y = dir, .z = wide, .pull = {0, -len, 0}}, knife);
      // two straps from the belt
      const Pt a = hanger(c, "strap", at, 26 * DEG), b = hanger(c, "strap", at, -22 * DEG);
      const auto mix = [&](const Vec3&, double f) { return f < 0.5 ? hips : sk; };
      dropStrap(c, "strap", a.p, P(0.09 * len, -0.018, 0.009), out, mix);
      if (!c.torn()) dropStrap(c, "strap", b.p, P(0.56 * len, -0.018, 0.008), out, mix);
    },
  });

  registerPart({
    .id = "housekeys",
    .slot = "hip",
    .filed = filed("medieval norse"),
    .label = "Keys of the house",
    .about = "Three long iron keys, a bronze needle case and a small pair of shears on chains from a ring at the belt: whoever wears them holds the chests, the stores and the last word.",
    .walks = {"townsfolk", "gentry", "labourer"},
    .frame = "feminine",
    .channels = {{"strap", {.label = "Belt", .color = "#3b2b1f", .kind = "leather"}}, {"main", {.label = "Keys & shears", .color = "#9aa0a5", .kind = "metal"}}, {"bronze", {.label = "Ring, chains & needle case", .color = BRONZE, .kind = "metal"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.02);
      const double th = 36 * DEG;
      const Pt h = hanger(c, "strap", at, th, 0.011);
      const Skin& hips = c.rigid(LeftHipGear);
      const Pt top = hung(c, at, th, -0.036, 0.013);
      const Vec3 out = top.n, side = Vec3().crossVectors(Y, out).normalize();
      ringOn(c.m("bronze"), top, 0.0155, 0.0032, hips);
      dropStrap(c, "strap", h.p, top.p + Vec3(0, 0.012, 0), out, hips, 0.009);
      enum Kind { Key, NeedleCase, Shears };
      struct Thing { double x, len; Kind kind; };
      const List<Thing> things{{-0.03, 0.022, Key}, {-0.015, 0.036, NeedleCase}, {0.001, 0.018, Key}, {0.018, 0.032, Shears}, {0.034, 0.022, Key}};
      const int gone = c.torn() ? 3 : c.ragged() ? 1 : 0;
      for (int i = 0; i < 5 - gone; i++) {
        const double x = things[i].x, len = things[i].len;
        const Vec3 a = (top.p + Vec3(0, -0.0145, 0)).addScaledVector(side, x * 0.25).addScaledVector(out, 0.002), b = overSkirts(c, (a + Vec3(0, -len, 0)).addScaledVector(side, x * 0.75), 0.013);
        sweep(c.m("bronze"), {a, a.clone().lerp(b, 0.5).addScaledVector(out, 0.0015), b}, [=](double f) { return 0.0019 + 0.0006 * sin(f * len * 900); }, hips, {.cols = 5});
        const Vec3 e = overSkirts(c, (b + Vec3(0, -0.07, 0)).addScaledVector(side, x * 0.12), 0.0165), dn = (e - b).normalize(), w = Vec3().crossVectors(dn, out).normalize();
        const auto P = [&](double d, double s = 0) { return Vec3(b.clone().addScaledVector(dn, d).addScaledVector(w, s)); };
        if (things[i].kind == Key) {
          // a key: a ring, a long shank, two teeth set across
          List<Vec3> bow;
          for (const double q : spread(0, TAU * 0.9, 10)) bow.push_back(P(0.009 + 0.009 * cos(q), 0.009 * sin(q)));
          sweep(c.m("main"), bow, 0.0024, hips, {.closed = true, .cols = 5});
          sweep(c.m("main"), {P(0.017), P(0.066)}, 0.0027, hips, {.cols = 6, .caps = true});
          for (const double d : {0.053, 0.0635}) sweep(c.m("main"), {P(d), P(d, 0.0125), P(d + 0.005, 0.0125)}, 0.0022, hips, {.cols = 5, .caps = true});
        } else if (things[i].kind == NeedleCase) {
          sweep(c.m("bronze"), {P(-0.002), P(0.052)}, 0.0062, hips, {.cols = 9, .caps = true});
          for (const double d : {0.0, 0.025, 0.05}) sweep(c.m("bronze"), {P(d - 0.0022), P(d + 0.0022)}, 0.0076, hips, {.cols = 9, .caps = true});
        } else {
          // shears: two blades on one bow of spring steel
          sweep(c.m("main"), {P(0.03, -0.0035), P(0.014, -0.0095), P(0.002, -0.006), P(-0.001, 0), P(0.002, 0.006), P(0.014, 0.0095), P(0.03, 0.0035)}, 0.0026, hips, {.cols = 5});
          for (const double s : {1, -1}) sweep(c.m("main"), {P(0.026, s * 0.0052), P(0.044, s * 0.0044), P(0.072, s * 0.0014)}, [](double f) { return V2{0.0055 * (1 - 0.7 * f), 0.0018}; }, hips, {.cols = 5, .caps = true, .up = w});
        }
      }
    },
  });

  registerPart({
    .id = "armrings",
    .slot = "arms",
    .filed = filed("medieval norse"),
    .label = "Silver arm rings",
    .about = "Rings of twisted silver rod pushed up over the sleeve, one on the left upper arm, and on the right forearm a rod wound twice round that ends in two beasts' heads: pay from a generous chief, and money when it has to be, cut off by the finger's length.",
    .walks = {"gentry", "guard", "performer", "rogue"},
    .channels = {{"main", {.label = "Silver", .color = SILVER, .kind = "metal"}}, {"trim", {.label = "Heads", .color = "#a98f4e", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Tube &arm = c.t.armL, &left = c.tube("arm", Side::L), &right = c.tube("arm", Side::R);
      const double AL = arm.length, g = armGap(c) + 0.0028, w = armGapH(c, true) + 0.0026;
      // two strands twisted, twice round the upper arm
      if (!c.torn())
        for (const double m : c.ragged() ? Doubles{0.012} : Doubles{0.002, 0.022}) {
          const double t0 = arm.m("bicep", m);
          for (const double s : {0.0, PI}) piping(c, "main", left, [=](double f) { return V2{t0 + (0.0034 * sin(f * TAU * 9 + s)) / AL, f * TAU}; }, [=](double th) { return g + 0.0028 * cos(th * 9 + s); }, 0.0034, 54, 5);
        }
      const double a = arm.m("wrist", -0.115), b = arm.m("wrist", -0.066), T3 = 2.25 * TAU;
      piping(c, "main", right, [=](double f) { return V2{lerp(a, b, f), f * T3 + 0.8}; }, w, 0.0046, 54, 6);
      for (const auto& [t0, th, s] : {V3{a, 0.8, -1}, V3{b, T3 + 0.8, 1}}) {
        const Pt at = on(right, t0, th, w + 0.0006);
        Vec3 way = Vec3().crossVectors(X, at.n).normalize().multiplyScalar(-s);
        const Skin sk = skinAt(right, t0);
        if (way.dot(on(right, t0, th + s * 0.2, w).p - at.p) < 0) way.negate();
        ball(c.m("trim"), stand(at.p.clone().addScaledVector(way, 0.006), way, {0.0078, 0.0135, 0.0062}, at.n), sk, {.rows = 6, .cols = 8, .warp = [](Vec3& q) { q.x *= 1 - 0.35 * q.y; }});
        for (const double x : {1, -1}) ball(c.m("main"), facing(at.p.clone().addScaledVector(way, 0.004).addScaledVector(X, x * 0.0038).addScaledVector(at.n, 0.0036), at.n, 0.0019), sk, {.rows = 3, .cols = 5});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

/** People of the north: the hall on a winter night, and what stands outside it. (Those of the farms and the harbour are in everyday.) */
const Named<FlexoidConfig>& NORSE_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has given away eleven arm rings this winter and remembers the name on every one
    {"Jarl", {
      .build = "heroic",
      .features = "heavy",
      .body = {{"height", 1.83}, {"shoulders", 1.1}, {"chest", 1.1}, {"waist", 1.05}, {"belly", 0.18}, {"arms", 1.08}, {"legs", 1.05}, {"jaw", 1.06}},
      .colors = {{"skin", "#e6b490"}, {"hair", "#9a5a2c"}, {"eyes", "#4a6a7a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "long"},
        {"beard", "plaited"},
        {"hat", "furcap"},
        {"top", dyed("lapcoat", {{"main", "#6b2a30"}, {"trim", "#e0b04e"}})},
        {"bottom", dyed("baggytrousers", {{"main", "#2f4a5c"}})},
        {"boots", "flapshoes"},
        {"cape", dyed("furcloak", {{"main", "#2f3f52"}, {"lining", "#222d3a"}, {"fur", "#54402e"}})},
        {"arms", "armrings"},
        {"hip", "scabbard"},
      },
    }},
    // first over the side, and the one who counts the others back in
    {"Stemsman", {
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.82}, {"shoulders", 1.1}, {"chest", 1.08}, {"arms", 1.12}, {"legs", 1.06}, {"jaw", 1.06}},
      .colors = {{"skin", "#dba783"}, {"hair", "#c79a55"}, {"eyes", "#56708c"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow"},
      .parts = {
        {"hair", "short"},
        {"beard", "full"},
        {"hat", "spectaclehelm"},
        {"top", "paddedcoat"},
        {"bottom", "boundtrousers"},
        {"boots", "flapshoes"},
        {"back", dyed("shield", {{"main", "#8f2f28"}})},
        {"gloves", "bracers"},
        {"hip", "seax"},
      },
      .condition = "worn",
    }},
    // walks from farm to farm in the dark of the year; will take the high seat, a calf's heart and no questions
    {"Seeress", {
      .age = "elder",
      .frame = "feminine",
      .features = "hawk",
      .body = {{"height", 1.66}},
      .colors = {{"skin", "#e2b896"}, {"hair", "#dcd8cc"}, {"eyes", "#6a8a9a"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"hat", "lambhood"},
        {"top", dyed("aprondress", {{"main", "#3a3f4c"}, {"trim", "#b9a06a"}, {"beads", "#6fb7b0"}, {"amber", "#c4563a"}})},
        {"bottom", "briefs"},
        {"boots", dyed("flapshoes", {{"main", "#b79f7c"}, {"sole", "#6a5238"}})},
        {"cape", "stonecloak"},
      },
    }},
    // outlawed at the summer meeting; the wolf was outlawed earlier
    {"Wolfshead", {
      .build = "athletic",
      .features = "lean",
      .body = {{"height", 1.8}, {"shoulders", 1.06}},
      .colors = {{"skin", "#cf9c76"}, {"hair", "#4a3020"}, {"eyes", "#7a8a5a"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy", .lines = "light"},
      .parts = {
        {"hair", "long"},
        {"beard", "full"},
        {"hat", "wolfhead"},
        {"cape", "wolfpelt"},
        {"top", dyed("braidtunic", {{"main", "#6a5a48"}, {"trim", "#a8946a"}})},
        {"bottom", dyed("boundtrousers", {{"main", "#4a4038"}, {"strip", "#8a7a5c"}})},
        {"boots", "flapshoes"},
        {"hip", "seax"},
        {"marks", dyed("warpaint", {{"main", "#2a2622"}})},
      },
      .condition = "worn",
    }},
    // paid by the verse, and has never been known to use a short word where two long ones would do
    {"Skald", {
      .build = "slight",
      .features = "fine",
      .body = {{"height", 1.76}},
      .colors = {{"skin", "#eec1a0"}, {"hair", "#7a4a26"}, {"eyes", "#4a7a5a"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none"},
      .parts = {
        {"hair", "long"},
        {"beard", "goatee"},
        {"top", dyed("braidtunic", {{"main", "#7a3a5a"}, {"trim", "#e6c878"}})},
        {"bottom", dyed("baggytrousers", {{"main", "#c48a3a"}})},
        {"boots", "flapshoes"},
        {"back", dyed("lyre", {{"strap", "#3f6275"}})},
        {"arms", "armrings"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_norse() {
  parts::bringTops();
  parts::bringLegs();
  parts::bringHats();
  parts::bringBack();
  parts::bringHips();
}
}  // namespace fx
