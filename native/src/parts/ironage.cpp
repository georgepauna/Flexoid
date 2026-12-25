#include "ironage.h"

#include "../config.h"
#include "../core/prims.h"
#include "ancient.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "drape.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"

/**
 * Europe north of the wine and the olive, in the age of iron: farms, hill forts and halls. The cloth is wool, woven in
 * checks and bordered on the tablets; the men wear trousers, the women a tube of a dress pinned on both shoulders over
 * a shift; shoes are cut from one piece of hide. What there is to show is bronze and gold: pins, rings, a belt of
 * links, a helmet with a beast on it. (What a Roman, a Greek or anyone on the Nile wears is in ancient.)
 */
namespace fx::parts {

using boots::X, boots::Y, boots::Z, gear::on, hair::stand, hats::gapOf, tops::Fit;

namespace {

/** What a part hides: a stretch of the trunk, and what else there is. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** A leather belt at the waist of a tunic, run through a ring in front, its end hanging down over the skirt. */
void ringBelt(Ctx& c, const Str& strap, const Str& metal, double off, const SkirtOpts& shape, double half = 0.018) {
  const Tube& t = c.t.torso;
  const double L = t.length, mid = t.m("waist", -0.032);
  band(c, strap, t, mid - half / L, mid + half / L, off, 0.0048, {.cols = 48});
  const Pt at = on(t, mid, FRONT, off + 0.0055);
  const Skin sk = hipSkin(c, at.p);
  ringOn(c.m(metal), at, half + 0.006, 0.0036, sk);
  if (c.torn()) return;
  // (over the ring, down behind it and out below: the end lies on the skirt)
  const double y = at.p.y;
  const auto end = [&](double dy, double x) { return onSkirt(c, shape, FRONT + x, y - dy, 0.004).p; };
  sweep(c.m(strap), {at.p + Vec3(0.024, 0, -0.001), at.p + Vec3(0.006, 0.006, 0.007), at.p + Vec3(-0.008, -0.006, 0.006), end(half + 0.03, 0.09), end(0.12, 0.13), end(0.19, 0.15)},
    [=](double f) { return V2{(half - 0.004) * (1 - 0.35 * smoothstep(0.85, 1, f)), 0.002}; }, [&](const Vec3&, double f) { return f < 0.5 ? sk : c.rigid(Hips); }, {.cols = 5, .caps = true, .up = X});
}

}  // namespace

void throatSlit(Ctx& c, const Str& trim, const Str& thong, const Line& neck, const Ease& fit, double deep) {
  const Tube& t = c.t.torso;
  const double L = t.length, hi = neck(FRONT) - 0.006 / L, lo = hi - deep / L;
  ridge(c, trim, t, lo - 0.012 / L, hi + 0.004 / L, FRONT, 0.08, [=](double, double th, double tt) { return fit(th, tt) + 0.0006; }, 0.0014, 8);
  strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0026; }, {{lo, hi + 0.004 / L, FRONT, FRONT}}, {.width = 0.0034, .taper = false, .n = 8});
  if (c.ragged()) return;
  const Pt at = on(t, hi - 0.004 / L, FRONT, fit(FRONT, hi) + 0.005);
  const Skin sk = skinAt(t, hi);
  ball(c.m(thong), facing(at.p, at.n, {0.0062, 0.0052, 0.0042}), sk, {.rows = 4, .cols = 6});
  for (const double s : {1, -1}) {
    const Pt q = on(t, hi - 0.05 / L, FRONT + s * 0.09, fit(FRONT, lo) + 0.004);
    sweep(c.m(thong), {at.p, at.p.clone().lerp(q.p, 0.5).add(Vec3(s * 0.004, 0, 0.003)), q.p}, 0.0021, sk, {.cols = 4, .caps = true});
  }
}

void woolFolds(Ctx& c, const Ease& fit) {
  const Tube& t = c.t.torso;
  const Fit off = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
  torsoStrokes(c, "ink", off, {{t.m("waist", 0.075), t.m("waist", 0.032), 1.3, 0.72}, {t.m("waist", 0.105), t.m("waist", 0.08), 1.08, 0.3}, {t.m("chest", 0.07), t.m("chest", 0.03), 1.38, 0.85}});
  torsoStrokes(c, "ink", off, {{t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.7}, {t.m("chest", 0.06), t.m("chest", 0.03), 1.3, 0.8}}, {}, BACK);
  bustLines(c, "ink", fit);
}

namespace {

/** A cord laid in a spiral on the chest, from the outside in. */
void spiral(Ctx& c, const Str& channel, double tc, double thc, double r, const Fit& off, double dir, double start, double turns = 2) {
  const Tube& t = c.t.torso;
  const Ring ring = t.ring(tc);
  const double wide = (ring.r[0] + ring.r[2]) / 2;
  piping(c, channel, t, [&](double f) {
    const double q = r * (1 - 0.86 * f), a = start + dir * turns * TAU * f;
    return V2{tc + (q * sin(a)) / t.length, thc + (q * cos(a)) / wide};
  }, off, 0.0039, int(round(turns * 14)), 5);
}

double trewsEnd(Ctx& c) { return c.t.legL.m("ankle", -0.032); }
/** How far down its turn a strip is that goes round a leg from the back to the back, by either side. */
double wound(double th, double s) {
  const double f = (th - (BACK - TAU)) / TAU;
  return s > 0 ? f : 1 - f;
}

const BootSpec& HIDESHOE() {
  static const BootSpec s{.off = 0.0062, .top = 0.036, .topFn = [](double th) { return -0.012 * near(th, FRONT, 1.1); }, .shaftOff = [] { return SHAFT + 0.0008; }, .throat = 0.034, .sole = 0.005, .margin = 0.0012, .crisp = 0.5, .toe = Toe::Round};
  return s;
}

void bringClothes() {
  registerPart({
    .id = "checkedtunic",
    .slot = "top",
    .filed = filed("ancient europe"),
    .label = "Checked tunic",
    .about = "A long-sleeved wool tunic to the middle of the thigh, woven in checks, with a plain border at the neck, the cuffs and the hem, a slit at the throat tied with a thong, and a leather belt run through a bronze ring: what a farmer, a smith or a spearman of the north puts on every day.",
    .walks = {"labourer", "townsfolk", "traveller", "guard", "rogue", "performer"},
    .tags = {"skirted", "sleeves"},
    .channels = {{"main", {.label = "Checked wool", .color = "#a8683f", .kind = "check"}}, {"trim", {.label = "Woven border", .color = "#d9c794"}}, {"belt", {.label = "Belt & thong", .color = "#3a2a1c", .kind = "leather"}}, {"ring", {.label = "Belt ring", .color = BRONZE, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.top + 0.001, waist = t.m("waist", -0.03);
      const Fit fit = bloused(c, O, waist, 0.009);
      const Line neck = neckline(c, 0.006);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", neck, O, 0.013);
      throatSlit(c, "trim", "belt", neck, fit);
      woolFolds(c, fit);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.26, .offset = O, .flare = 0.05, .pleats = 6, .pleatDepth = 0.012, .cols = 48, .bloom = 0.01});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.9, 1}, .extra = 0.0022}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.25, 0.86});
      const double end = c.t.armL.m("wrist", -0.012);
      const Fit sl = fitted(c, O, {.tight = 0.004, .slack = 0.005, .folds = 0.003});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", end, sl(0, end) - 0.0006, 0.026, 0.003);
      ringBelt(c, "belt", "ring", O + 0.001, shape);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "tubedress",
    .slot = "top",
    .filed = filed("ancient europe"),
    .label = "Dress pinned on both shoulders",
    .about = "A tube of checked wool to the ankle, held up by a big bronze pin on either shoulder with a string of amber and glass beads hanging from one to the other, girdled with a woven cord over a long-sleeved linen shift: a woman of the farm, of the hall or of the grove.",
    .walks = {"townsfolk", "labourer", "gentry", "learned", "performer", "traveller"},
    .frame = "feminine",
    .tags = {"skirted", "sleeves"},
    .channels = {{"main", {.label = "Checked wool", .color = "#5f7a5c", .kind = "check"}}, {"trim", {.label = "Borders & girdle", .color = "#c9a24e"}}, {"shift", {.label = "Shift", .color = "#ece3cf"}}, {"pins", {.label = "Shoulder pins", .color = BRONZE, .kind = "metal"}}, {"beads", {.label = "Beads", .color = "#d07a26", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, S = LAYER.top - 0.003, O = LAYER.top + 0.0035, waist = t.m("waist", -0.03);
      underBriefs(c, "main");
      // the shift, close to the neck and to the wrist
      const Line collar = neckline(c, 0.012);
      bodice(c, "shift", t.m("chest", -0.1), collar, S, {}, 20);
      piping(c, "shift", t, [&](double f) { return V2{collar(f * TAU) - 0.002 / L, f * TAU}; }, S + 0.0006, 0.0026, 48, 4);
      const double end = c.t.armL.m("wrist", -0.016);
      const Fit sl = fitted(c, S, {.tight = 0.002, .slack = 0.005, .folds = 0.003});
      fittedSleeves(c, "shift", end, sl, {.ink = "ink", .neck = collar});
      // the tube
      const StrapLine line = strapLine(c, 0.12, 0.085, 0.055, 1, 0.034);
      const Fit fit = bloused(c, O, waist, 0.006);
      bodice(c, "main", waist, line, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", line, O, 0.015);
      const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      torsoStrokes(c, "ink", over, {{waist + 0.03 / L, t.m("chest", 0.0), 0.36, 0.5}, {waist + 0.03 / L, t.m("chest", -0.03), 0.92, 0.86}}, {.width = 0.0017});
      torsoStrokes(c, "ink", over, {{waist + 0.03 / L, t.m("chest", 0.0), 0.4, 0.5}, {waist + 0.03 / L, t.m("chest", -0.03), 0.95, 0.9}}, {.width = 0.0017}, BACK);
      bustLines(c, "ink", fit, {.under = false});
      // a pin on each strap, and the beads strung from one to the other
      const tops::Cut& cut = *line.cut;
      const auto lift = shoulderLift(c);
      const double th0 = 0.72;
      const auto sk = torsoSkin(c);
      const double high = (cut.neck(th0) + cut.over(0.72)) / 2, tp = max(high, cut.neck(th0) - 0.02 / L);
      for (const double th : {th0, PI - th0}) {
        const Pt at = on(t, tp, th, O + 0.003 + lift(th, tp, nullptr, nullptr));
        const Skin s = sk(at.p);
        ball(c.m("pins"), facing(at.p, at.n, {0.018, 0.018, 0.006}), s, {.rows = 5, .cols = 12});
        ball(c.m("beads"), facing(at.p.clone().addScaledVector(at.n, 0.0045), at.n, {0.0066, 0.0066, 0.0046}), s, {.rows = 4, .cols = 8});
        // (its long foot, and the spring at the other end)
        sweep(c.m("pins"), {at.p.clone().addScaledVector(at.n, 0.003), at.p.clone().addScaledVector(at.n, 0.007).add(Vec3(0, -0.016, 0)), at.p.clone().addScaledVector(at.n, 0.002).add(Vec3(0, -0.033, 0.002))}, [](double f) { return 0.0036 * (1 - 0.4 * f); }, s, {.cols = 5, .caps = true});
      }
      const int N = c.torn() ? 0 : c.ragged() ? 11 : 17;
      for (int i = 1; i < N; i++) {
        const double f = double(i) / 17, u = 2 * f - 1, th = lerp(th0, PI - th0, f), low = t.m("chest", -0.018), tt = lerp(low, tp - 0.02 / L, pow(abs(u), 1.7));
        const Pt at = on(t, tt, th, fit(th, tt) + 0.0062);
        const bool big = i % 4 == 0;
        ball(c.m(i % 2 ? "beads" : "pins"), facing(at.p, at.n, big ? 0.0095 : 0.0066), sk(at.p), {.rows = 4, .cols = 7});
      }
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.075, .offset = O, .flare = 0.2, .pleats = 10, .pleatDepth = 0.02, .cols = 60, .bloom = 0.006, .clear = 0.02, .seat = 0.08});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.945, 1}, .extra = 0.0026}));
      skirt(c, "trim", shape.with({.range = V2{0.908, 0.922}, .extra = 0.0016, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.08, 0.89});
      girdle(c, "trim", t.m("waist", -0.022), O + 0.002, 0.0046, 0.2);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.016))); },
  });

  registerPart({
    .id = "mailshirt",
    .slot = "top",
    .filed = filed("ancient europe"),
    .label = "Mail shirt",
    .about = "A shirt of iron rings to the hip with short sleeves and a second layer laid over the shoulders, its two flaps held across the breast by a bronze hook in the shape of a snake with a head at either end; a wool tunic shows at the arms and the hem. Only a chief's own men have one.",
    .walks = {"guard"},
    .tags = {"outer", "skirted", "ease", "longsleeve", "thicksleeves"},
    .channels = {{"mail", {.label = "Mail", .color = "#868d95", .kind = "mail"}}, {"edge", {.label = "Edging & belt", .color = "#4a3020", .kind = "leather"}}, {"tunic", {.label = "Tunic", .color = "#8a4a34", .kind = "check"}}, {"hook", {.label = "Hook & buckle", .color = BRONZE, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.003;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.004);
      underBriefs(c, "tunic");
      bodice(c, "mail", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      c.loft("tunic", "torso", {.from = [=](double th) { return neck(th) - 0.014 / L; }, .to = t.m("neckBase", 0.012), .steps = 4, .offset = [=](double k) { return lerp(O, 0.0115, pow(k, 0.7)); }, .lipEnd = 0.005});
      // short sleeves of mail over the long ones of the tunic
      const double wrist = arm.m("wrist", -0.012), end = arm.m("bicep", 0.03);
      const Fit sl = fitted(c, O, {.tight = 0.002, .slack = 0}), us = fitted(c, LAYER.top - 0.002, {.tight = 0.002, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "mail", end, sl, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "edge", tube, end - 0.014 / AL, end + 0.003 / AL, sl(0, end) + 0.0004, 0.0026);
        c.loft("tunic", tube, {.from = end - 0.02 / AL, .to = wrist, .rows = finer(arm, arm.m("elbow"), 24), .offset = [=](double, double th, double tt) { return us(th, tt); }, .lipEnd = 0.006});
        joint(c, "ink", tube, arm.m("elbow"), 0, us, {.count = 3, .reach = 0.035, .arc = 1.2});
      });
      // one skirt, the mail to two thirds of it and the tunic below
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.26, .offset = O - 0.001, .flare = 0.04, .rows = 16, .cols = 48, .bloom = 0.008});
      const double M = 0.7;
      skirt(c, "tunic", shape);
      skirt(c, "mail", shape.with({.range = V2{0, M}, .extra = 0.0042}));
      skirt(c, "edge", shape.with({.range = V2{M - 0.035, M + 0.012}, .extra = 0.0058, .lip = 0.003}));
      for (const auto& [v, a, b] : {V3{0.2, -1.7, -0.4}, V3{0.4, -1.4, -0.2}, V3{0.3, 0.5, 1.6}, V3{0.52, 0.3, 1.3}}) skirt(c, "ink", shape.with({.theta = V2{BACK + a, BACK + b}, .range = V2{v, v + 0.012}, .extra = 0.0052, .lip = 0}));
      // the doubling: round the neck and over both shoulders, open in front
      // (measured from high on the neck: from any lower the line over an arm would only start beyond the shoulder)
      const Drape dr = drape(c, O + 0.0085, O + 0.0035, 0.098);
      const double U = 0.054;
      const auto flap = [=, torn = c.torn()](double phi) {
        const double f = abs(mod(phi - FRONT + PI * 3, TAU) - PI);
        return lerp(U + 0.018, U + 0.15 - 0.02 * pow(abs(cos(phi)), 3), smoothstep(0.1, 0.3, f)) - (torn ? 0.06 * near(phi, PI + 0.3, 0.7) : 0);
      };
      drapeSheet(c, "mail", dr, [=] { return U - 0.012; }, flap, [] { return 0; }, {.rows = 11, .cols = 88, .lip = 0.007});
      drapeSheet(c, "edge", dr, [=](double phi) { return flap(phi) - 0.012; }, [=](double phi) { return flap(phi) + 0.003; }, [] { return 0.0016; }, {.rows = 2, .cols = 88, .lip = 0.006});
      // the hook: a bar with a snake's head turned up at one end and down at the other, on a stud in the middle
      const auto P = [&](double phi, double s, double e = 0.0075) { return dr.at(FRONT + phi, U + s, e); };
      const Skin& ch = c.rigid(Chest);
      const double bent = c.ragged() ? 0.012 : 0;
      sweep(c.m("hook"), {P(-0.36, 0.062), P(-0.42, 0.078), P(-0.32, 0.09), P(0, 0.085 + bent, 0.013), P(0.32, 0.08 + bent), P(0.42, 0.092 + bent), P(0.36, 0.108 + bent)}, [](double f) { return 0.0036 + 0.0016 * pow(abs(2 * f - 1), 6); }, ch, {.cols = 6, .caps = true});
      for (const auto& [phi, s] : {V2{-0.36, 0.06}, V2{0.36, 0.11 + bent}}) ball(c.m("hook"), facing(P(phi, s, 0.008), dr.normal(FRONT + phi, U + s), {0.0068, 0.0082, 0.0052}), ch, {.rows = 4, .cols = 7});
      ball(c.m("hook"), facing(P(0, 0.085 + bent, 0.015), dr.normal(FRONT, U + 0.085), {0.0085, 0.0085, 0.005}), ch, {.rows = 4, .cols = 9});
      // the weight of it is carried on a belt
      const double b0 = t.m("waist", -0.055), b1 = t.m("waist", -0.012);
      c.loft("edge", "torso", {.from = b0, .to = b1, .cols = 44, .steps = 5, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0045 + 0.005 * sqrt(max(0, sin(PI * k))); }});
      plateBuckle(c, "hook", on(t, (b0 + b1) / 2, FRONT, fit(FRONT, b0) + 0.0095), 0.048, 0.044);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.045)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "bandedtunic",
    .slot = "top",
    .filed = filed("ancient europe"),
    .label = "Tunic with woven bands",
    .about = "A tunic of fine dyed wool to the knee with broad patterned bands down the front, round the hem and on the cuffs, little gold plates sewn along them, and a belt set with bronze plates: what the lord of a hill fort feasts in, or the singer he has dressed for it.",
    .walks = {"gentry", "performer"},
    .tags = {"skirted", "sleeves"},
    .channels = {{"main", {.label = "Dyed wool", .color = "#2f4d6b"}}, {"band", {.label = "Woven bands", .color = "#9a3328"}}, {"gold", {.label = "Gold thread & plates", .color = GOLD, .kind = "metal"}}, {"belt", {.label = "Belt", .color = "#3a2418", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001, waist = t.m("waist", -0.03);
      const Fit fit = bloused(c, O, waist, 0.008);
      const Line neck = neckline(c, 0.004);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "band", neck, O, 0.02);
      piping(c, "gold", t, [&](double f) { return V2{neck(f * TAU) - 0.021 / L, f * TAU}; }, O + 0.0014, 0.0016, 56, 4);
      // the band down the front, a gold line along either edge and the plates down the middle
      const double W = 0.17, up = neck(FRONT) - 0.014 / L;
      c.loft("band", "torso", {.from = [=] { return waist - 0.004 / L; }, .to = [=] { return up; }, .rows = 24, .cols = 6, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0014; }, .tear = false});
      for (const double s : {1, -1}) strokes(c, "gold", t, [&](double th, double tt) { return fit(th, tt) + 0.0022; }, {{waist + 0.012 / L, up, FRONT + s * (W - 0.02), FRONT + s * (W - 0.02)}}, {.width = 0.0026, .taper = false, .n = 14});
      const auto lozenge = [&](const Pt& at, double r, const Skin& s) { ball(c.m("gold"), facing(at.p, at.n, {r, r * 1.25, r * 0.4}), s, {.rows = 2, .cols = 4}); };
      int plates = 0;
      for (double tt = waist + 0.05 / L; tt < up - 0.012 / L; tt += 0.034 / L, plates++)
        if (!c.ragged() || c.rand(20 + plates) > 0.45) lozenge(on(t, tt, FRONT, fit(FRONT, tt) + 0.0022), 0.0085, skinAt(t, tt));
      woolFolds(c, fit);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.4, .offset = O, .flare = 0.07, .pleats = 8, .pleatDepth = 0.013, .cols = 56, .bloom = 0.01});
      skirt(c, "main", shape);
      skirt(c, "band", shape.with({.theta = V2{FRONT - W, FRONT + W}, .cols = 4, .range = V2{0.02, 0.87}, .extra = 0.0014, .lip = 0}));
      skirt(c, "band", shape.with({.range = V2{0.86, 1}, .extra = 0.0022}));
      for (const auto& [a, b] : {V2{0.852, 0.864}, V2{0.97, 0.982}}) skirt(c, "gold", shape.with({.range = V2{a, b}, .extra = 0.0032, .lip = 0}));
      for (const double s : {1, -1}) skirt(c, "gold", shape.with({.theta = V2{FRONT + s * (W - 0.02) - 0.011, FRONT + s * (W - 0.02) + 0.011}, .cols = 1, .range = V2{0.04, 0.855}, .extra = 0.0022, .lip = 0}));
      List<double> folds = pleatLines(shape);
      std::erase_if(folds, [=](double a) { return !(abs(a - FRONT) > W + 0.05); });
      skirtLines(c, "ink", shape, folds, {0.2, 0.82});
      // (even steps along the hem, which is not round)
      List<Vec3> rim;
      for (int i = 0; i <= 120; i++) rim.push_back(onSkirt(c, shape, FRONT + (double(i) / 120) * TAU, lerp(shape.top, shape.hem, 0.917)).p);
      Doubles run{0};
      for (int i = 1; i <= 120; i++) run.push_back(run[i - 1] + rim[i].distanceTo(rim[i - 1]));
      for (int i = 0, j = 0; i < 26; i++) {
        while (run[j + 1] < (run[120] * i) / 26) j++;
        if (c.ragged() && c.rand(60 + i) < 0.4) continue;
        const double step = run[j + 1] - run[j], a = FRONT + ((j + ((run[120] * i) / 26 - run[j]) / step) / 120) * TAU, w = (0.0075 / step / 120) * TAU;
        skirt(c, "gold", shape.with({.theta = V2{a - w, a + w}, .rows = 40, .cols = 1, .range = V2{0.898, 0.938}, .extra = 0.0036, .lip = 0}));
      }
      const double end = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O, {.tight = 0.004, .slack = 0.005, .folds = 0.003});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) {
        cuffs(c, "band", end, sl(0, end) - 0.0004, 0.05, 0.0026);
        c.sides([&](Side side, double, SideBone) { for (const double x : {0.05, 0.006}) piping(c, "gold", c.tube("arm", side), [&](double f) { return V2{end - x / AL, f * TAU}; }, sl(0, end) + 0.0014, 0.0017, 20, 4); });
      }
      // the belt, plated all round
      const double mid = t.m("waist", -0.032), h = 0.022;
      band(c, "belt", t, mid - h / L, mid + h / L, O + 0.0015, 0.0046, {.cols = 48});
      for (const double th : spread(FRONT + 0.42, FRONT + TAU - 0.42, 13)) {
        if (c.torn() && c.rand(90 + round(th * 10)) < 0.35) continue;
        const Pt at = on(t, mid, th, O + 0.0062);
        plate(c.m("gold"), at, Y, 0.017, 0.033, 0.0032, hipSkin(c, at.p));
      }
      const Pt hook = on(t, mid, FRONT, O + 0.0066);
      const Skin hs = hipSkin(c, hook.p);
      ball(c.m("gold"), facing(hook.p, hook.n, {0.03, 0.021, 0.0055}), hs, {.rows = 6, .cols = 14});
      for (const double s : {1, -1}) ball(c.m("band"), facing(hook.p.clone().add(Vec3(s * 0.014, 0, 0)).addScaledVector(hook.n, 0.0048), hook.n, {0.006, 0.006, 0.0036}), hs, {.rows = 4, .cols = 8});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "seergown",
    .slot = "top",
    .filed = filed("ancient europe"),
    .label = "Seer's gown",
    .about = "A long gown of undyed wool with wide sleeves, three spirals worked on the breast in green cord and a border of the same at the neck, the cuffs and the hem, tied with a cord that has three bronze charms hanging from it: a seer, a judge of the tribe, a teller of long tales.",
    .walks = {"learned", "performer"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#ded5bd"}}, {"trim", {.label = "Worked borders", .color = "#4f6f4a"}}, {"cord", {.label = "Cord", .color = "#6b4a2c", .kind = "cloth"}}, {"charm", {.label = "Charms", .color = BRONZE, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m("waist", -0.03);
      const Fit fit = bloused(c, O, waist, 0.007);
      const Line neck = neckline(c, 0.012);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", neck, O, 0.024);
      // three spirals that turn into one another
      const Fit on2 = [=](double th, double tt) { return fit(th, tt) + 0.0008; };
      const double mid = t.m("chest", 0.012);
      for (int i = 0; i < 3; i++) {
        const double a = 90 * DEG + (i * TAU) / 3, wide = (t.ring(mid).r[0] + t.ring(mid).r[2]) / 2;
        if (c.torn() && i == 2) continue;
        spiral(c, "trim", mid + (0.043 * sin(a)) / L, FRONT + (0.043 * cos(a)) / wide, 0.038, on2, 1, a + PI, 1.6);
      }
      const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      torsoStrokes(c, "ink", over, {{waist + 0.045 / L, t.m("chest", -0.05), 0.42, 0.55}, {t.m("waist", 0.075), t.m("waist", 0.035), 1.3, 0.8}, {t.m("chest", 0.08), t.m("chest", 0.03), 1.36, 0.9}});
      torsoStrokes(c, "ink", over, {{waist + 0.045 / L, t.m("chest", 0.02), 0.3, 0.4}, {t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.75}}, {}, BACK);
      bustLines(c, "ink", fit, {.under = false});
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.06, .offset = O, .flare = 0.27, .pleats = 9, .pleatDepth = 0.028, .cols = 54, .bloom = 0.008, .clear = 0.034, .seat = 0.09});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.945, 1}, .extra = 0.003}));
      skirt(c, "trim", shape.with({.range = V2{0.905, 0.92}, .extra = 0.002, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.12, 0.89});
      girdle(c, "cord", t.m("waist", -0.022), O + 0.002, 0.005, 0.26);
      // the charms: a wheel, a crescent and a leaf, on strings of three lengths at the left hip
      const Skin& hips = c.rigid(Hips);
      for (int i = 0; i < (c.torn() ? 1 : 3); i++) {
        const double th = FRONT - 0.62 - i * 0.17, y = shape.top - 0.105 - 0.026 * ((i + 1) % 3);
        const Pt at = onSkirt(c, shape, th, y, 0.006), top = on(t, t.m("waist", -0.026), th, O + 0.007);
        sweep(c.m("cord"), {top.p, onSkirt(c, shape, th, lerp(top.p.y, y, 0.55), 0.006).p, at.p}, 0.0017, hips, {.cols = 4});
        if (i == 0) {
          ringOn(c.m("charm"), at, 0.0125, 0.0026, hips);
          ball(c.m("charm"), facing(at.p, at.n, {0.012, 0.0024, 0.002}), hips, {.rows = 3, .cols = 6});
          ball(c.m("charm"), facing(at.p, at.n, {0.0024, 0.012, 0.002}), hips, {.rows = 3, .cols = 6});
        } else if (i == 1) {
          List<Vec3> pts;
          for (const double a : spread(200 * DEG, 340 * DEG, 7)) pts.push_back(Vec3(cos(a) * 0.013, sin(a) * 0.013 + 0.012, 0).applyMatrix4(facing(at.p, at.n)));
          sweep(c.m("charm"), pts, [](double f) { return V2{0.0012 + 0.0042 * sin(PI * f), 0.0018}; }, hips, {.cols = 5, .caps = true, .up = at.n});
        } else ball(c.m("charm"), facing(at.p, at.n, {0.008, 0.0145, 0.0026}), hips, {.rows = 5, .cols = 8});
      }
      // sleeves close to the elbow, then wide
      const double end = arm.m("wrist", -0.004), el = arm.m("elbow");
      const Fit bell = [=](double th, double tt) {
        const double k = smoothstep(el - 0.05 / AL, end, tt);
        return O - 0.006 + 0.018 * k + 0.058 * pow(k, 1.5) * pow(near(th, 270 * DEG, 1.5), 1.3);
      };
      shoulderCaps(c, "main", bell(90 * DEG, arm.m("shoulder")), neck);
      armholeSeam(c, "ink", bell);
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        sleeveTube(c, "main", tube, end, bell, {.rows = 28, .lip = 0.008});
        if (!c.ragged()) c.loft("trim", tube, {.from = end - 0.036 / AL, .to = end + 0.002 / AL, .steps = 3, .offset = [=](double, double th, double tt) { return bell(th, min(tt, end)) + 0.003; }});
        strokes(c, "ink", tube, [&](double th, double tt) { return bell(th, tt) + 0.0006; }, {{arm.m("elbow", 0.05), end - 0.05 / AL, 250 * DEG, 262 * DEG}, {arm.m("elbow", 0.08), end - 0.05 / AL, 292 * DEG, 284 * DEG}, {arm.m("shoulder", 0.03), arm.m("shoulder", 0.08), 285 * DEG, 372 * DEG}});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", 0.05))); },
  });

  registerPart({
    .id = "fleecejerkin",
    .slot = "top",
    .filed = filed("ancient europe"),
    .label = "Fleece jerkin",
    .about = "A sleeveless coat of sheepskin to the hip with the wool inside, showing thick and pale at the neck, the armholes, the front and the hem, drawn together over the chest with a thong: a herdsman, a charcoal burner, a cattle thief.",
    .walks = {"rogue", "labourer", "traveller", "guard"},
    .tags = {"ease"},
    .channels = {{"main", {.label = "Skin", .color = "#8f6540", .kind = "leather"}}, {"fleece", {.label = "Fleece", .color = "#dccfb2", .kind = "fur"}}, {"thong", {.label = "Thong", .color = "#33231a", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.001;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const StrapLine line = strapLine(c, 0.118, 0.045, 0.015, 1, 0.044);
      const tops::Cut& cut = *line.cut;
      const double hem = t.m("hips", 0.005);
      bodice(c, "main", hem, line, [=](double, double th, double tt) { return fit(th, tt); });
      const auto tuft = [&c](double a, double h) { return (h + 0.0045 * noise1(a * 6 + 2)) * (c.ragged() ? 0.8 : 1); };
      const auto roll = [](double k) { return sqrt(max(0, sin(PI * k))); };
      c.loft("fleece", "torso", {.from = [=](double th) { return hem - (0.016 + 0.006 * noise1(th * 8)) / L; }, .to = hem + 0.014 / L, .cols = 48, .steps = 4, .offset = [=](double k, double th, double tt) { return fit(th, tt) - 0.002 + tuft(th, 0.0085) * roll(k); }, .tear = false});
      c.loft("fleece", "torso", {.from = [=, neck = cut.neck](double th) { return neck(th) - 0.016 / L; }, .to = [=, neck = cut.neck](double th) { return neck(th) + 0.007 / L; }, .cols = 60, .steps = 4, .offset = [=](double k, double th) { return O - 0.001 + tuft(th + 3, 0.0095) * roll(k); }, .tear = false});
      rims(c, "fleece", cut, [=] { return O + 0.0005; }, 0.0085);
      // the two fronts meet: a roll of wool down each, the dark of the gap between, and the thong across
      const double top = cut.neck(FRONT) - 0.012 / L;
      strokes(c, "ink", t, [&](double th, double tt) { return fit(th, tt) + 0.0008; }, {{hem, top, FRONT, FRONT}}, {.width = 0.008, .taper = false, .n = 18});
      for (const double s : {1, -1}) c.loft("fleece", "torso", {.from = hem - 0.008 / L, .to = [=] { return top + 0.004 / L; }, .rows = 30, .cols = 5, .theta = s > 0 ? V2{FRONT + 0.012, FRONT + 0.17} : V2{FRONT - 0.17, FRONT - 0.012}, .offset = [=](double, double th, double tt) { return fit(th, tt) - 0.001 + (0.0085 + 0.004 * noise1(tt * 70 + s * 9)) * roll((abs(th - FRONT) - 0.012) / 0.158); }, .tear = false});
      const int n = c.torn() ? 2 : c.ragged() ? 4 : 5;
      const double a = t.m("waist", 0.0), b = t.m("chest", 0.045), H = 0.25;
      for (int i = 0; i < n; i++) {
        const double t0 = lerp(b, a, double(i) / 5), t1 = lerp(b, a, double(i + 1) / 5);
        const Fit over = [=](double th, double tt) { return fit(th, tt) + 0.0012 + 0.0105 * smoothstep(0.23, 0.12, abs(th - FRONT)); };
        for (const double s : {1, -1}) piping(c, "thong", t, [&](double f) { return V2{lerp(t0, t1, f), FRONT + s * lerp(-H, H, f)}; }, over, 0.0024, 9, 4);
        for (const double s : {1, -1}) rivets(c, "thong", t, t0, {FRONT + s * H}, [&](double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0042);
      }
      bodyLines(c, "ink", fit, hem + 0.02 / L, {.front = 0.34});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.01), c.t.torso.m("collar", -0.13))); },
  });

  registerPart({
    .id = "checkedtrousers",
    .slot = "bottom",
    .filed = filed("ancient europe"),
    .label = "Checked trousers",
    .about = "Wool trousers woven in checks, held by a leather belt cord and bound to the shin with strips of plain wool crossed from the knee to the ankle: farmer, rider and spearman all wear them, and the south laughs at them.",
    .walks = {"labourer", "townsfolk", "traveller", "guard", "rogue", "gentry", "performer"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Checked wool", .color = "#7d7a4e", .kind = "check"}}, {"strip", {.label = "Bindings", .color = "#b59a6a"}}, {"cord", {.label = "Cord", .color = "#3a2a1c", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, top = seat(c, "main", B), end = trewsEnd(c), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.0035);
      // full in the thigh, close where it is bound
      const double k0 = leg.m("knee", 0.06);
      const Fit off = [=](double th, double t) { return B + 0.0075 * smoothstep(0.02, 0.2, t) * (1 - 0.85 * smoothstep(knee, k0, t)) + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const int n = 4, lost = c.torn() && sgn < 0 ? 2 : 0;
        ridge(c, "main", tube, leg.m("hip", 0.03), k0, outer(sgn), 0.07, [=](double, double th, double t) { return off(th, t); }, 0.0018, 18);
        const double lo = end - 0.018 / L, hi = k0 + 0.012 / L;
        for (int i = lost; i < n; i++) {
          const double t0 = lerp(hi, lo, double(i) / n), t1 = lerp(hi, lo, double(i + 1) / n);
          for (const double s : {1, -1}) c.loft("strip", tube, {.from = [=](double th) { return lerp(t0, t1, wound(th, s)) - 0.0075 / L; }, .to = [=](double th) { return lerp(t0, t1, wound(th, s)) + 0.0075 / L; }, .cols = 24, .steps = 2, .theta = V2{BACK - TAU, BACK}, .offset = [=](double k, double th, double t) { return off(th, t) + (s > 0 ? 0.0012 : 0.0024) + 0.0012 * sin(PI * k); }, .tear = false});
        }
        // tied off under the knee and at the ankle
        if (!lost) band(c, "strip", tube, hi - 0.012 / L, hi + 0.004 / L, off(0, hi) + 0.001, 0.0036);
        band(c, "strip", tube, lo - 0.004 / L, lo + 0.012 / L, off(0, lo) + 0.001, 0.0036);
        legLines(c, "ink", tube, sgn, off, k0, {.stack = false});
        joint(c, "ink", tube, leg.m("knee", -0.005), BACK, off, {.count = 2, .reach = 0.03, .arc = 1.1});
      });
      band(c, "main", "torso", top - 0.03, top + 0.002, B, 0.0048);
      piping(c, "cord", "torso", [&](double f) { return V2{top - 0.014, f * TAU}; }, B + 0.0052, 0.0026, 40, 4);
      for (const double s : {1, -1}) strokes(c, "ink", "torso", B + 0.0005, {{top - 0.035, top * 0.45, FRONT + s * 0.36, FRONT + s * 0.2}}, {.width = 0.0016, .taper = false});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(trewsEnd(c))); },
  });

  registerPart({
    .id = "hideshoes",
    .slot = "boots",
    .filed = filed("ancient europe"),
    .label = "Laced hide shoes",
    .about = "Shoes cut from one piece of cowhide, slit into loops along both sides and drawn together over the foot by a single thong, a twist of raw wool showing round the ankle: every foot in the village, from the byre to the hall.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "guard", "rogue", "traveller", "performer"},
    .channels = {{"main", {.label = "Hide", .color = "#8a5f3a", .kind = "leather"}}, {"thong", {.label = "Loops & thong", .color = "#3d2918", .kind = "leather"}}, {"wool", {.label = "Wool at the ankle", .color = "#d2c4a4", .kind = "fur"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, HIDESHOE());
        const double ft = sh.ft, seed = sgn > 0 ? 0 : 17;
        upper(sh, "main");
        sole(sh, "main");
        shaft(sh, "main");
        // the wool the shoe is stuffed with
        if (!(c.torn() && sgn < 0))
          shaft(sh, "wool", [=](double k, double th) { return -0.0005 + (0.005 + 0.004 * noise1(th * 6 + seed)) * sqrt(max(0, sin(PI * k))); }, {
            .from = [leg = &sh.leg](double th) { return leg->m("ankle", -HIDESHOE().top - 0.013 + 0.012 * near(th, FRONT, 1.1)); },
            .to = [leg = &sh.leg](double th) { return leg->m("ankle", -HIDESHOE().top + 0.008 + 0.012 * near(th, FRONT, 1.1)); },
            .cols = 24,
            .steps = 4,
            .lipStart = 0,
          });
        // the loops: a strap from the sole up to the thong, five to a side
        for (const double z : {0.06, 0.078, 0.096, 0.114, 0.13})
          for (const double s : {1, -1}) seam(sh, "thong", [&](double f) { return V2{sh.fz(z - 0.012 * (1 - f)), (90 + s * lerp(82, 20, f)) * DEG}; }, 0.0004, 0.0021, 7);
        lacing(c, "thong", "", laceRows(sh, 0.13 * ft, 0.03, 0.0125, 0.018), {.r = 0.0021, .lift = 0.0034, .bow = c.ragged() ? 0 : 0.026});
        // gathered over the heel with a stitch
        seam(sh, "thong", [&](double f) { return V2{sh.fz(lerp(-0.036, -0.03, f)), (90 + lerp(-70, 70, f)) * DEG}; }, 0.0004, 0.0015, 6);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, HIDESHOE()); },
  });
}

// ---- on the head -------------------------------------------------------------------------------

using Profile = List<V2>;
/** What the two helmets share: the bowl by its profile, a rolled brow, a small guard over the nape and hinged cheek pieces with three bosses. */
Mat4 helmet(Ctx& c, const Profile& prof, const Str& boss, double tilt = -3) {
  const double hs = c.d.hs;
  const Skin& hd = c.rigid(Head);
  const double line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
  const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = tilt});
  // a battered one has had a blow on one side
  const auto dent = [&](Vec3& p, double a) {
    if (!c.ragged()) return;
    const double w = near(a, 25 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.17, 0.12, p.y);
    p.x *= 1 - 0.09 * w, p.z *= 1 - 0.05 * w;
  };
  lathe(c.m("main"), prof, m, hd, {.cols = 40, .warp = dent});
  lathe(c.m("trim"), {{1.03, -0.007}, {1.058, -0.004}, {1.06, 0.006}, {1.05, 0.013}, {1.034, 0.014}}, m, hd, {.cols = 40});
  const double W = 72 * DEG;
  const auto sag = [&](Vec3& p, double a) {
    // (it runs out to nothing at either end)
    const double e = sqrt(max(0, cos(((a - BACK) / W) * 90 * DEG))), h = hyp(p.x, p.z), f = h > 1.03 ? (1.03 + (h - 1.03) * e) / h : 1;
    p.x *= f, p.z *= f, p.y -= 0.02 * e * pow(max(0, h - 1.03) / 0.24, 2);
  };
  lathe(c.m("main"), {{1.03, 0.004}, {1.12, -0.006}, {1.24, -0.016}, {1.27, -0.021}, {1.24, -0.024}, {1.12, -0.014}, {1.02, -0.006}}, m, hd, {.cols = 20, .arc = V2{BACK - W, BACK + W}, .warp = sag});
  // the cheek pieces: broad under the temple, scooped at the eye and at the mouth
  for (const double s : {1, -1}) {
    if (c.torn() && s < 0) continue;
    const double mid = FRONT + s * 52 * DEG, w = 18 * DEG, hinge = line - 0.03;
    // (over whatever hair hangs there, but bushy hair wells up round them: they are not to stand out like wings)
    const auto lie = [=, &c](double th, double tt) { return max(g + 0.0018, min(0.017, hairOffsetAt(c, tt, th) + 0.0035)); };
    const auto edge = [](double k) { return 1 - 0.34 * pow(sin(PI * 2 * k), 2) * (k > 0.5 ? 1 : 0.8); };
    c.loft("main", "head", {.from = 0.12, .to = hinge, .rows = 14, .cols = 8, .theta = V2{mid - w, mid + w}, .offset = g, .lipStart = 0.004, .warp = [=, &c](Vec3& p, double k, double th, double tt) {
      const double q = (th - mid) / w, round = k < 0.22 ? sqrt(max(0, 1 - pow(1 - k / 0.22, 2))) : 1;
      const bool front = q * s < 0;
      Vec3 n;
      c.t.head.surf(tt, mid + q * w * (front ? edge(k) : 1) * (0.35 + 0.65 * round), p, n);
      p.addScaledVector(n, lie(th, tt));
    }});
    for (const auto& [dt, dth] : {V2{0.08, 0}, V2{0.2, 0.09}, V2{0.2, -0.09}}) {
      const Pt at = onHead(c, hinge - dt, mid + dth, (lie(mid + dth, hinge - dt) + 0.0004) / hs);
      ball(c.m(boss), facing(at.p, at.n, {0.0085 * hs, 0.0085 * hs, 0.0046 * hs}), hd, {.rows = 4, .cols = 8});
    }
    const Pt pin = onHead(c, hinge - 0.005, mid, (g + 0.003) / hs);
    const auto end = [&](double x) { return onHead(c, hinge - 0.004, mid + x * 0.19, (g + 0.0036) / hs).p; };
    sweep(c.m("trim"), {end(-1), end(1)}, 0.0034 * hs, hd, {.cols = 5, .caps = true});
    ball(c.m("trim"), facing(pin.p, pin.n, 0.004 * hs), hd, {.rows = 3, .cols = 6});
  }
  if (!c.torn()) piping(c, "strap", "head", [](double f) { return V2{lerp(0.2, 0.05, pow(sin(PI * f), 0.75)), lerp(34, 146, f) * DEG}; }, [](double th) { return 0.004 + 0.002 * near(th, FRONT, 0.5); }, 0.0032 * hs, 16, 4);
  return m;
}

void bringHats() {
  const ChannelDef STRAP{.label = "Chin strap", .color = "#4a3524", .kind = "leather"};

  registerPart({
    .id = "cheekhelm",
    .slot = "hat",
    .filed = filed("ancient europe"),
    .label = "Iron cap with cheek pieces",
    .about = "A round iron cap with a knob on the crown, a rolled brow, a short guard over the nape and hinged cheek pieces with three bronze bosses each, tied under the chin: a spearman of the hill fort who has the price of one.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Iron", .color = "#7f868d", .kind = "metal"}}, {"trim", {.label = "Bronze fittings", .color = BRONZE, .kind = "metal"}}, {"strap", STRAP}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const Mat4 m = helmet(c, {{1.03, -0.004}, {1.04, 0.03}, {1.025, 0.066}, {0.95, 0.104}, {0.8, 0.138}, {0.58, 0.164}, {0.32, 0.181}, {0.12, 0.187}}, "trim");
      const Skin& hd = c.rigid(Head);
      lathe(c.m("trim"), {{0.24, 0.183}, {0.2, 0.192}, {0.09, 0.196}, {0.075, 0.208}, {0.12, 0.216}, {0.135, 0.227}, {0.1, 0.238}, {0, 0.242}}, m, hd, {.cols = 14});
      // two engraved lines above the brow
      for (const double y : {0.034, 0.046}) lathe(c.m("ink"), {{1.041, y - 0.0012}, {1.0475, y}, {1.041, y + 0.0012}}, m, hd, {.cols = 40});
    },
  });

  registerPart({
    .id = "boarhelm",
    .slot = "hat",
    .filed = filed("ancient europe"),
    .label = "Helmet with a boar on it",
    .about = "A tall helmet of beaten bronze with a band of red enamel studs round the brow, cheek pieces, and a little bronze boar with its bristles up standing on the crown: a chieftain on the day of a battle, or anyone who wants to be seen from the far end of the field.",
    .walks = {"gentry", "guard"},
    .channels = {{"main", {.label = "Bronze", .color = "#b98a45", .kind = "metal"}}, {"trim", {.label = "Bands", .color = "#7a5a2e", .kind = "metal"}}, {"enamel", {.label = "Enamel", .color = "#b0302a", .kind = "plastic"}}, {"boar", {.label = "Boar", .color = "#c99c50", .kind = "metal"}}, {"strap", STRAP}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Profile prof{{1.03, -0.004}, {1.04, 0.036}, {1.01, 0.08}, {0.91, 0.124}, {0.74, 0.163}, {0.52, 0.194}, {0.28, 0.215}, {0.1, 0.222}};
      const Mat4 m = helmet(c, prof, "enamel");
      // the brow band with its studs, and two ribs over the crown
      lathe(c.m("trim"), {{1.04, 0.024}, {1.058, 0.027}, {1.057, 0.056}, {1.034, 0.06}}, m, hd, {.cols = 40});
      for (int i = 0; i < 14; i++) {
        if (c.ragged() && c.rand(i) < 0.3) continue;
        const double a = ((i + 0.5) / 14) * TAU;
        const Vec3 p = Vec3(cos(a) * 1.06, 0.0415, sin(a) * 1.06).applyMatrix4(m);
        ball(c.m("enamel"), facing(p, Vec3(cos(a), 0, sin(a)), {0.0085 * hs, 0.0085 * hs, 0.0042 * hs}), hd, {.rows = 4, .cols = 8});
      }
      for (const double a : {0.0, 90 * DEG}) {
        const auto place = [&](double s, const V2& at) { return Vec3(cos(a) * s * (at[0] + 0.008), at[1] + 0.001, sin(a) * s * (at[0] + 0.008)).applyMatrix4(m); };
        List<Vec3> rib;
        for (size_t i = 2; i < prof.size(); i++) rib.push_back(place(1, prof[i]));
        for (size_t i = prof.size(); i-- > 2;) rib.push_back(place(-1, prof[i]));
        sweep(c.m("trim"), rib, Girth(0.0075 * hs, 0.0026 * hs), hd, {.cols = 5, .up = a != 0 ? X : Z});
      }
      // the boar, a hand long, on a plate
      const Vec3 top = Vec3(0, 0.222, 0).applyMatrix4(m);
      const double k = 1.12 * hs;
      const Mat4 M = Mat4().makeTranslation(top.x, top.y, top.z).multiply(xf({0, 0, 0}, {-3 * DEG, 0, 0}, k));
      const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(M)); };
      Sink& B = c.m("boar");
      lathe(c.m("trim"), {{0.03, -0.004}, {0.026, 0.004}, {0, 0.005}}, M * xf({0, 0, 0}, {0, 0, 0}, {0.72, 1, 1.35}), hd, {.cols = 14});
      ball(B, M * xf({0, 0.036, -0.006}, {0, 0, 0}, {0.0145, 0.0185, 0.036}), hd, {.rows = 8, .cols = 10, .warp = [](Vec3& q) { q.y *= 1 + 0.28 * q.z; }});
      ball(B, M * xf({0, 0.036, 0.034}, {16 * DEG, 0, 0}, {0.0105, 0.0125, 0.0225}), hd, {.rows = 7, .cols = 9, .warp = [](Vec3& q) { q.x *= 1 - 0.3 * max(0, q.z), q.y *= 1 - 0.42 * max(0, q.z); }});
      ball(B, M * xf({0, 0.0295, 0.0555}, {16 * DEG, 0, 0}, {0.0062, 0.0062, 0.0042}), hd, {.rows = 4, .cols = 8});
      for (const double x : {-1, 1}) {
        for (const double z : {0.014, -0.028}) sweep(B, {at(x * 0.009, 0.028, z), at(x * 0.0095, 0.012, z + 0.003), at(x * 0.0095, 0.002, z)}, [=](double f) { return (0.0062 - 0.0026 * f) * k; }, hd, {.cols = 6, .caps = true});
        sweep(B, {at(x * 0.006, 0.047, 0.022), at(x * 0.0115, 0.058, 0.019)}, [=](double f) { return V2{0.0045 * (1 - 0.8 * f) * k, 0.0018 * k}; }, hd, {.cols = 5, .caps = true, .up = X});
        if (!(c.ragged() && x < 0)) sweep(c.m("trim"), {at(x * 0.0062, 0.028, 0.046), at(x * 0.0105, 0.0315, 0.05), at(x * 0.0108, 0.039, 0.0475)}, [=](double f) { return 0.0021 * (1 - 0.7 * f) * k; }, hd, {.cols = 4, .caps = true});
      }
      // the bristles, in one comb from between the ears to the tail
      if (!c.torn()) sweep(c.m("enamel"), {at(0, 0.05, 0.024), at(0, 0.0575, 0.012), at(0, 0.06, -0.008), at(0, 0.055, -0.026), at(0, 0.045, -0.038)}, [=](double f) { return V2{0.0019 * k, (0.0035 + 0.0065 * sin(PI * min(1, f * 1.1 + 0.05))) * k}; }, hd, {.cols = 6, .caps = true, .up = X});
      sweep(B, {at(0, 0.044, -0.04), at(0.004, 0.05, -0.047), at(-0.002, 0.044, -0.052)}, 0.0016 * k, hd, {.cols = 4, .caps = true});
    },
  });

  registerPart({
    .id = "oakcrown",
    .slot = "hat",
    .filed = filed("ancient europe"),
    .label = "Crown of oak leaves",
    .about = "Oak twigs bound into a ring, the lobed leaves standing up from the brow with an acorn here and there, tied behind with a strip of wool: a seer in the grove, a singer at the turn of the year.",
    .walks = {"learned", "performer"},
    .channels = {{"main", {.label = "Leaves", .color = "#84943c"}}, {"stem", {.label = "Twigs", .color = "#5a4228", .kind = "leather"}}, {"acorn", {.label = "Acorns", .color = "#a8752f", .kind = "plastic"}}, {"tie", {.label = "Tie", .color = "#e0d6bb"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.045, 0.02}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.012;
      const Skin& hd = c.rigid(Head);
      const auto at = [&](double deg, double dt = 0, double out = 0.003) {
        const double th = FRONT + deg * DEG, tt = t0 + dt - 0.018 * pow(max(0, 1 - abs(deg) / 80), 1.5);
        return onHead(c, tt, th, (hairOffsetAt(c, tt, th) + out) / hs);
      };
      // two twigs wound round one another
      for (const double s : {0.0, PI}) {
        List<Vec3> twig;
        for (int i = 0; i < 48; i++) twig.push_back(at(i * 7.5, 0.011 * sin((double(i) / 48) * TAU * 7 + s), 0.0042 + 0.002 * cos((double(i) / 48) * TAU * 7 + s)).p);
        sweep(c.m("stem"), twig, 0.0029 * hs, hd, {.closed = true, .cols = 4});
      }
      const int N = 22;
      const auto lobes = [](Vec3& q) {
        const double v = (q.y + 1) / 2, w = (0.3 + 0.95 * sin(PI * min(1, v * 0.86 + 0.06))) * (1 + 0.26 * cos(v * 19));
        const double r = sqrt(max(1e-6, 1 - q.y * q.y));
        q.x *= min(1.25, w / max(0.45, r));
        q.z += 0.9 * q.x * q.x - 1.6 * v * v;
      };
      for (int i = 0; i < N; i++) {
        const double deg = -168 + double(336 * i) / (N - 1) + 3 * sin(i * 2.4);
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.22)) continue;
        const Pt q = at(deg, 0.006, 0.006);
        const Vec3 side = Vec3().crossVectors(Y, q.n).normalize();
        const double lean = (i % 2 ? 1 : -1) * 0.42 + 0.12 * sin(i * 1.7);
        const Vec3 up = Y.clone().addScaledVector(side, lean).addScaledVector(q.n, 0.3).normalize();
        const double len = (0.027 + 0.004 * sin(i * 3.1)) * hs;
        ball(c.m("main"), stand(q.p.clone().addScaledVector(up, len * 0.86), up, {0.0148 * hs, len, 0.0026 * hs}, q.n), hd, {.rows = 12, .cols = 6, .warp = lobes});
      }
      for (const double deg : {-96, -41, 24, 71, 118}) {
        if (c.torn() && deg > 0) continue;
        const Pt q = at(deg, -0.012, 0.0085);
        const Vec3 down = Vec3(0, -1, 0).addScaledVector(q.n, 0.35).normalize();
        ball(c.m("acorn"), stand(q.p.clone().addScaledVector(down, 0.006 * hs), down, {0.0062 * hs, 0.0094 * hs, 0.0062 * hs}, q.n), hd, {.rows = 5, .cols = 7});
        ball(c.m("stem"), stand(q.p, down, {0.0074 * hs, 0.0046 * hs, 0.0074 * hs}, q.n), hd, {.rows = 4, .cols = 7});
      }
      const Pt k = at(180, 0, 0.008);
      ball(c.m("tie"), stand(k.p, k.n, {0.01 * hs, 0.006 * hs, 0.009 * hs}), hd, {.rows = 4, .cols = 7});
      for (const double dx : {-1, 1}) {
        List<Vec3> pts;
        for (const double f : {0.0, 0.5, 1.0}) pts.push_back(k.p + Vec3(dx * (0.004 + 0.013 * f) * hs, -0.06 * f * hs, -0.006 * f * hs));
        sweep(c.m("tie"), pts, Girth(0.0015 * hs, 0.0068 * hs), hd, {.cols = 5, .caps = true, .up = Z});
      }
    },
  });

  registerPart({
    .id = "skincap",
    .slot = "hat",
    .filed = filed("ancient europe"),
    .label = "Pointed sheepskin cap",
    .about = "A tall soft cap sewn from pieces of sheepskin with the wool inside, turned up in a thick pale roll round the brow and falling back at the point, a thong tied under the chin: a herdsman, a peat cutter, somebody who has slept outdoors.",
    .walks = {"labourer", "rogue", "traveller", "townsfolk"},
    .channels = {{"main", {.label = "Skin", .color = "#7d5836", .kind = "leather"}}, {"fleece", {.label = "Fleece", .color = "#dccfb2", .kind = "fur"}}, {"thong", {.label = "Thong & stitches", .color = "#33231a", .kind = "leather"}}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.04) + 0.002;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.03, g, {.tilt = -7});
      // it stands by itself to two thirds and slumps from there
      const auto slump = [&](Vec3& p) {
        const double k = smoothstep(0.12, 0.29, p.y);
        p.z -= 0.62 * k * k, p.y -= (c.ragged() ? 0.085 : 0.05) * k * k;
        p.x += 0.035 * sin(p.y * 60) * (1 - abs(p.x)) * k;
      };
      const Profile prof{{1.03, -0.006}, {1.045, 0.04}, {1.02, 0.085}, {0.93, 0.128}, {0.77, 0.17}, {0.57, 0.208}, {0.36, 0.242}, {0.17, 0.272}, {0, 0.288}};
      lathe(c.m("main"), prof, m, hd, {.cols = 32, .warp = slump});
      for (const double a : {FRONT, FRONT + 100 * DEG, FRONT - 100 * DEG, BACK}) {
        List<Vec3> pts;
        for (size_t i = 1; i + 1 < prof.size(); i++) {
          const auto& [r, y] = prof[i];
          Vec3 q(cos(a) * (r + 0.012), y, sin(a) * (r + 0.012));
          slump(q);
          pts.push_back(q.applyMatrix4(m));
        }
        sweep(c.m("thong"), pts, 0.0021 * hs, hd, {.cols = 4});
        for (int i = 0; i < int(pts.size()) - 1; i++)
          for (const double f : {0.25, 0.75}) {
            const Vec3 p = pts[i].clone().lerp(pts[i + 1], f), side(-sin(a), 0, cos(a));
            const double w = 0.0062 * hs * (1 - double(i) / 9);
            sweep(c.m("thong"), {p.clone().addScaledVector(side, -w), p.clone().addScaledVector(side, w)}, 0.0014 * hs, hd, {.cols = 3});
          }
      }
      lathe(c.m("fleece"), {{1.02, -0.022}, {1.1, -0.021}, {1.17, -0.008}, {1.185, 0.01}, {1.15, 0.029}, {1.03, 0.034}}, m, hd, {.cols = 40, .warp = [&](Vec3& p, double a, int i) {
        if (i == 0 || i == 5) return;
        const double f = 1 + (0.045 * (noise1(a * 7 + i * 2.3) - 0.5) + 0.03 * sin(a * 11 + i)) * (c.ragged() ? 1.4 : 1);
        p.x *= f, p.z *= f;
      }});
      if (!c.torn()) piping(c, "thong", "head", [&](double f) { return V2{lerp(line - 0.07, 0.05, pow(sin(PI * f), 0.75)), lerp(6, 174, f) * DEG}; }, [](double th) { return 0.004 + 0.002 * near(th, FRONT, 0.5); }, 0.0028 * hs, 18, 4);
    },
  });
}

// ---- round the shoulders and on the back ---------------------------------------------------------

/** Slides an ellipse out towards the box round it: 2 is the ellipse, more is squarer. */
double squarer(double a, double e) { return 1 / pow(pow(abs(cos(a)), e) + pow(abs(sin(a)), e), 1 / e); }

void bringBack() {
  registerPart({
    .id = "checkedcloak",
    .slot = "cape",
    .filed = filed("ancient europe"),
    .label = "Checked cloak",
    .about = "A heavy wool cloak in checks to the calf, a woven border and a knotted fringe along its lower edge, its top rolled over into a thick collar and pinned at the throat with a big open bronze ring: every shade in the glen, and it is a blanket at night.",
    .walks = {"townsfolk", "traveller", "guard", "gentry", "rogue", "performer", "learned"},
    .channels = {{"main", {.label = "Checked wool", .color = "#8f4434", .kind = "check"}}, {"lining", {.label = "Inside", .color = "#6b3a2c", .kind = "check"}}, {"trim", {.label = "Border & fringe", .color = "#cdb581"}}, {"clasp", {.label = "Ring brooch", .color = BRONZE, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      Fn<double(double a)> cut;
      if (c.ragged()) cut = [torn = c.torn()](double a) { return 1 - 0.035 * noise1(a * 9 + 2) - (torn ? 0.14 * smoothstep(0.15, 0.7, a) : 0); };
      const Cloak k = cloak(c, "main", "lining", {.hemY = calfHem(c) - 0.03, .hemW = 0.27, .folds = 3, .foldDepth = 0.028, .lean = 0.025, .hemFn = cut, .ink = "ink"});
      const auto skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      sheet(c.m("trim"), 2, c.n(36), [&](double u, double v, Vec3& out) { out = k.point(u * 1.98 - 0.99, lerp(0.945, 0.985, v), -0.0016); }, by, Vec3(0, 0, -1));
      const int N = c.ragged() ? 15 : 25;
      for (int i = 0; i < N; i++) {
        const double a = lerp(-0.96, 0.96, double(i) / (N - 1));
        if (c.torn() && a > 0.2) continue;
        const Vec3 p = k.point(a, 0.99, -0.001);
        const double len = 0.036 + 0.008 * noise1(i * 3.7), sway = 0.004 * sin(i * 2.3);
        sweep(c.m("trim"), {p, p + Vec3(sway * 0.5, -len * 0.55, -0.001), p + Vec3(sway, -len, 0)}, [](double f) { return 0.0042 * (1 - 0.45 * f); }, by, {.cols = 4, .caps = true});
        ball(c.m("trim"), xf({p.x, p.y - 0.006, p.z}, {0, 0, 0}, {0.0055, 0.005, 0.005}), by(p), {.rows = 3, .cols = 5});
      }
      // the edge at the neck is rolled over on itself
      const Drape dr = drape(c, k.gap + 0.002, k.gap + 0.002, 0.098);
      drapeSheet(c, "main", dr, [] { return 0.03; }, [](double phi) { return 0.098 + 0.016 * near(phi, BACK, 1.4) - 0.008 * abs(cos(phi)) + 0.006 * noise1(phi * 3); },
        [](double phi, double v) { return 0.0165 * pow(max(0, sin(PI * min(1, v * 0.88 + 0.1))), 0.6) * (0.85 + 0.15 * sin(phi * 7)) * (1 - 0.86 * near(phi, BACK, 1.15)); }, {.rows = 9, .cols = 56, .lip = 0.008});
      // the brooch: a ring open at the bottom with a knob on either end, and the long pin across
      const double phi = PI - 1.1;
      const Skin& ch = c.rigid(Chest);
      const Vec3 p = dr.at(phi, 0.086, 0.021), n = dr.normal(phi, 0.086);
      const Mat4 m = facing(p, n);
      const double R = 0.0235;
      const auto P = [&](double a) { return Vec3(Vec3(cos(a) * R, sin(a) * R, 0).applyMatrix4(m)); };
      List<Vec3> ring;
      for (const double a : spread(-62 * DEG, 242 * DEG, 15)) ring.push_back(P(a));
      sweep(c.m("clasp"), ring, 0.0039, ch, {.cols = 6, .caps = true});
      for (const double a : {-62 * DEG, 242 * DEG}) ball(c.m("clasp"), facing(P(a), n, 0.0066), ch, {.rows = 4, .cols = 8});
      const auto pin = [&](double x, double y) { return Vec3(Vec3(x, y, 0.0048).applyMatrix4(m)); };
      if (!c.torn()) sweep(c.m("clasp"), {pin(-0.012, 0.04), pin(0.002, 0.012), pin(0.011, -0.026)}, [](double f) { return 0.0027 * (1 - 0.6 * f); }, ch, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "longshield",
    .slot = "back",
    .filed = filed("ancient europe"),
    .label = "Long shield",
    .about = "A tall shield of boards with round ends, covered in painted hide and bound at the edge, a wooden spine down the middle that swells over the grip under a strap of iron, and a curling beast painted to either side of it. Slung on the back it covers a man from the nape to the thighs.",
    .walks = {"guard", "traveller"},
    .channels = {{"main", {.label = "Face", .color = "#8f2f28"}}, {"paint", {.label = "Painted curls", .color = "#e6d6a8"}}, {"rim", {.label = "Edge & boards", .color = "#5f452b", .kind = "leather"}}, {"iron", {.label = "Boss", .color = "#8b9198", .kind = "metal"}}, {"strap", {.label = "Strap", .color = "#3d2716", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "iron", 0.017);
      const double s = min(1.12, backScale(c)), A = 0.188 * s, H = 0.39 * s, E = 2.5;
      // in its own frame x is across, y up and z away from the back; it leans a little with the strap
      const Mat4 M = xf({0.004, c.d.chestY - 0.075, -(back::stand(c) + 0.034)}, {0, 180 * DEG, 0}) * xf({0, 0, 0}, {0, 0, -7 * DEG});
      const auto face = [&](double x) { return 0.012 + 0.03 * (1 - pow(x / A, 2)); };
      const auto P = [&](double x, double y, double z = 0) { return Vec3(Vec3(x, y, face(x) + z).applyMatrix4(M)); };
      // the boards, by rings from the middle out; a torn one has been cloven from the top
      const auto split = [&](double a) { return c.torn() ? 0.42 * pow(near(a, 78 * DEG, 0.2), 2) : 0; };
      const auto disc = [&](const Str& ch, bool back) {
        const Doubles rs{0, 0.2, 0.4, 0.58, 0.74, 0.88, 1};
        const int rows = int(rs.size()) - 1, cols = 44;
        sheet(c.m(ch), rows, cols, [&](double u, double v, Vec3& out) {
          const double a = u * TAU, r = rs[int(round(v * rows))] * squarer(a, E) * (1 - split(a) * v);
          const double x = cos(a) * r * A, y = sin(a) * r * H;
          out.set(x, y, face(x) - (back ? 0.011 : 0)).applyMatrix4(M);
        }, [&] { return chest; }, Vec3(0, 0, back ? 1 : -1), true);
      };
      disc("main", false);
      disc("rim", true);
      List<Vec3> rim;
      for (int i = 0; i < 52; i++) {
        const double a = (double(i) / 52) * TAU, r = squarer(a, E) * (1 - split(a));
        rim.push_back(P(cos(a) * r * A, sin(a) * r * H, -0.0055));
      }
      sweep(c.m("rim"), rim, 0.0085, chest, {.closed = true, .cols = 7});
      // the spine, and the iron over the hand
      List<Vec3> spine;
      for (const double f : {-0.86, -0.6, -0.36, -0.2, -0.1, 0.0, 0.1, 0.2, 0.36, 0.6, 0.86}) spine.push_back(P(0, f * H, 0.002 + 0.03 * exp(-pow(f / 0.17, 2))));
      sweep(c.m("rim"), spine, [](double f) {
        const double q = 2 * f - 1;
        return V2{0.0058 + 0.021 * exp(-pow(q / 0.24, 2)), 0.006 + 0.0135 * exp(-pow(q / 0.24, 2))};
      }, chest, {.cols = 9, .caps = true, .up = Vec3(1, 0, 0).transformDirection(M)});
      List<Vec3> strapOver;
      for (const double x : {-0.108, -0.074, -0.04, -0.02, 0.0, 0.02, 0.04, 0.074, 0.108}) strapOver.push_back(P(x * s, 0, 0.0036 + 0.0435 * exp(-pow(x / 0.032, 2))));
      sweep(c.m("iron"), strapOver, [](double f) { return V2{0.029 + 0.011 * pow(abs(2 * f - 1), 2), 0.0028}; }, chest, {.cols = 7, .caps = true, .up = Vec3(0, 1, 0).transformDirection(M)});
      const Vec3 away = Vec3(0, 0, 1).transformDirection(M);
      for (const double x : {-0.092, 0.092})
        for (const double y : {-0.02, 0.02}) ball(c.m("iron"), facing(P(x * s, y, 0.0068), away, {0.0062, 0.0062, 0.0045}), chest, {.rows = 4, .cols = 7});
      // the painted beast: one long S that ends in a curl at the top and at the bottom, on either side of the spine
      for (const double sx : {1, -1})
        for (const double sy : {1, -1}) {
          const double cx = sx * 0.096 * s, cy = sy * 0.188 * s, r0 = 0.058 * s;
          List<Vec3> pts{P(cx + sx * r0 * 0.35, sy * 0.062 * s, 0.0014), P(cx + sx * r0 * 0.98, sy * 0.115 * s, 0.0014)};
          for (int i = 0; i <= 16; i++) {
            const double f = double(i) / 16, a = -10 * DEG + f * 480 * DEG, r = r0 * (1 - 0.74 * f);
            pts.push_back(P(cx + sx * cos(a) * r, cy + sy * sin(a) * r, 0.0014));
          }
          sweep(c.m("paint"), pts, [&](double f) { return V2{0.0012, (0.0088 - 0.0045 * f) * s}; }, chest, {.cols = 4, .caps = true, .up = away});
          ball(c.m("paint"), facing(P(cx, cy, 0.001), away, {0.0095 * s, 0.0095 * s, 0.0018}), chest, {.rows = 3, .cols = 10});
        }
      if (c.ragged())
        for (const auto& [x, y, dx, dy] : {V4{-0.12, 0.2, 0.05, -0.06}, V4{0.05, -0.24, 0.07, 0.03}}) sweep(c.m("ink"), {P(x * s, y * s, 0.0016), P((x + dx) * s, (y + dy) * s, 0.0016)}, [](double f) { return V2{0.001, 0.0026 * sin(PI * lerp(0.1, 0.95, f))}; }, chest, {.cols = 4, .caps = true, .up = away});
    },
  });

  registerPart({
    .id = "lyre",
    .slot = "back",
    .filed = filed("ancient europe | medieval norse"),
    .label = "Lyre",
    .about = "A harp to hold on the knee: a hollow round-bottomed body, two arms carved into the heads of birds that look away from one another, a yoke across with a peg for every string and six strings of gut, slung on the back by a woven strap. The singer of the hall, who knows whose grandfather did what.",
    .walks = {"performer"},
    .channels = {{"main", {.label = "Wood", .color = "#8a5a30", .kind = "plastic"}}, {"face", {.label = "Soundboard", .color = "#d6b67a", .kind = "plastic"}}, {"bronze", {.label = "Pegs & fittings", .color = BRONZE, .kind = "metal"}}, {"string", {.label = "Strings", .color = "#efe6cc", .kind = "plastic"}}, {"strap", {.label = "Strap", .color = "#4f6f4a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "bronze", 0.017);
      const double s = 1.14 * min(1.1, backScale(c));
      const Mat4 M = xf({0, c.d.chestY - 0.035, -(back::stand(c) + 0.03)}, {0, 180 * DEG, 0}) * xf({0, 0, 0}, {0, 0, 14 * DEG}, s);
      const auto P = [&](double x, double y, double z = 0) { return Vec3(Vec3(x, y, z).applyMatrix4(M)); };
      const Vec3 up = Vec3(0, 0, 1).transformDirection(M);
      // the body, widest near the bottom, flat in front
      ball(c.m("main"), M * xf({0, -0.085, 0}, {0, 0, 0}, {0.118, 0.102, 0.04}), chest, {.rows = 12, .cols = 22, .warp = [](Vec3& q) { q.x *= 1 - 0.2 * q.y, q.z = min(q.z, 0.5); }});
      ball(c.m("face"), M * xf({0, -0.085, 0.02}, {0, 0, 0}, {0.098, 0.084, 0.0045}), chest, {.rows = 8, .cols = 22, .warp = [](Vec3& q) { q.x *= 1 - 0.2 * q.y; }});
      // the arms, out and up, each ending in a bird's head
      for (const double x : {1, -1}) {
        sweep(c.m("main"), {P(x * 0.07, -0.03, 0.002), P(x * 0.098, 0.03, 0.004), P(x * 0.106, 0.09, 0.004), P(x * 0.094, 0.15, 0.004), P(x * 0.088, 0.186, 0.004)}, [&](double f) { return V2{(0.0165 - 0.005 * f) * s, (0.0125 - 0.002 * f) * s}; }, chest, {.cols = 8, .caps = true, .up = up});
        if (c.torn() && x < 0) continue;
        sweep(c.m("main"), {P(x * 0.088, 0.178, 0.004), P(x * 0.089, 0.205, 0.005), P(x * 0.104, 0.221, 0.005), P(x * 0.121, 0.214, 0.005)}, [&](double f) { return (0.0108 + 0.0035 * sin(PI * f)) * s; }, chest, {.cols = 7, .caps = true});
        sweep(c.m("bronze"), {P(x * 0.12, 0.215, 0.005), P(x * 0.137, 0.209, 0.005), P(x * 0.145, 0.196, 0.005)}, [&](double f) { return 0.0062 * (1 - 0.8 * f) * s; }, chest, {.cols = 6, .caps = true});
        for (const double z : {-0.007, 0.0175}) ball(c.m("bronze"), facing(P(x * 0.111, 0.221, z), up, 0.0032 * s), chest, {.rows = 3, .cols = 6});
        sweep(c.m("bronze"), {P(x * 0.0995, 0.124, 0.004), P(x * 0.0975, 0.134, 0.004)}, Girth(0.0142 * s, 0.0122 * s), chest, {.cols = 8, .caps = true, .up = up});
      }
      // the yoke with its pegs, the bridge, and what is strung between them
      sweep(c.m("main"), {P(-0.112, 0.156, 0.013), P(0, 0.162, 0.014), P(0.112, 0.156, 0.013)}, 0.0088 * s, chest, {.cols = 7, .caps = true});
      sweep(c.m("main"), {P(-0.045, -0.092, 0.028), P(0.045, -0.092, 0.028)}, Girth(0.0045 * s, 0.006 * s), chest, {.cols = 5, .caps = true, .up = up});
      ball(c.m("bronze"), facing(P(0, -0.158, 0.021), up, {0.02 * s, 0.009 * s, 0.006 * s}), chest, {.rows = 4, .cols = 9});
      for (int i = 0; i < 6; i++) {
        const double u = i / 2.5 - 1, x1 = u * 0.066;
        sweep(c.m("bronze"), {P(x1, 0.15, 0.022), P(x1, 0.18, 0.022)}, 0.0034 * s, chest, {.cols = 5, .caps = true});
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.6 : 0.3)) continue;
        sweep(c.m("string"), {P(x1, 0.158, 0.0245), P(u * 0.036, -0.092, 0.035), P(u * 0.012, -0.153, 0.026)}, 0.0017 * s, chest, {.cols = 3});
      }
      // two sound holes, inked, and a spiral burnt between
      for (const double x : {1, -1}) ball(c.m("ink"), facing(P(x * 0.056, -0.05, 0.0238), up, {0.0095 * s, 0.0095 * s, 0.0016}), chest, {.rows = 3, .cols = 10});
    },
  });
}

// ---- at the hips ---------------------------------------------------------------------------------

void bringHips() {
  registerPart({
    .id = "chainbelt",
    .slot = "belt",
    .filed = filed("ancient europe"),
    .label = "Chain belt",
    .about = "A belt of bronze rings and flat links with studs of red enamel, hooked in front with three drops at the hook, the rest of the chain looped up again to the left hip: the wife of a chieftain, the chieftain's mother, a singer who was well paid.",
    .walks = {"gentry", "performer", "learned"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Bronze", .color = BRONZE, .kind = "metal"}}, {"enamel", {.label = "Enamel", .color = "#b0302a", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const gear::Gap gap = waistGap(c);
      const double y0 = c.d.hipY + 0.076;
      const auto at = [&](double th, double lift = 0, double dy = 0) {
        const double tt = t.tOf(y0 - 0.012 * near(th, FRONT, 1.2) + dy);
        return on(t, tt, th, gap(th, tt) + 0.0015 + lift);
      };
      // ring and plate by turns, evenly by length and not by angle
      const int N = 13, M = 180;
      Doubles len{0};
      for (int i = 1; i <= M; i++) len.push_back(len[i - 1] + at(FRONT + (double(i) / M) * TAU).p.distanceTo(at(FRONT + (double(i - 1) / M) * TAU).p));
      const auto along = [&](double f) {
        const double want = f * len[M];
        int i = 1;
        while (i < M && len[i] < want) i++;
        return FRONT + ((i - 1 + (want - len[i - 1]) / (len[i] - len[i - 1])) / M) * TAU;
      };
      const double pitch = len[M] / N, R = min(0.0165, pitch * 0.27);
      for (int i = 1; i < N; i++) {
        const Pt p = at(along(double(i) / N), 0.001);
        const Skin s = hipSkin(c, p.p);
        if (i % 2) ringOn(c.m("main"), p, R, 0.003, s);
        else {
          plate(c.m("main"), p, Y, R * 1.9, R * 1.5, 0.0036, s);
          if (!(c.ragged() && c.rand(i) < 0.4)) ball(c.m("enamel"), facing(p.p.clone().addScaledVector(p.n, 0.004), p.n, {R * 0.5, R * 0.5, 0.0034}), s, {.rows = 4, .cols = 8});
        }
      }
      for (int i = 0; i < N; i++) {
        // what joins them: a short bar, a little under the faces
        const double a = along((i + 0.24) / N), b = along((i + 0.5) / N), e = along((i + 0.76) / N);
        sweep(c.m("main"), {at(a, 0.0012).p, at(b, 0.0012).p, at(e, 0.0012).p}, Girth(0.0042, 0.0018), [&](const Vec3& p) { return hipSkin(c, p); }, {.cols = 5, .caps = true, .up = Y});
      }
      const Pt f = at(FRONT, 0.002);
      const Skin fs = hipSkin(c, f.p);
      ball(c.m("main"), facing(f.p, f.n, {0.022, 0.018, 0.006}), fs, {.rows = 5, .cols = 12});
      ball(c.m("enamel"), facing(f.p.clone().addScaledVector(f.n, 0.0046), f.n, {0.0095, 0.0095, 0.004}), fs, {.rows = 4, .cols = 9});
      if (c.torn()) return;
      // what is left of the chain looped up again to a ring at the left hip (hung to its full length it would go into the
      // skirt: the cloth stands out before a bent knee), and three drops from the hook
      const double end = along(double(N - 2) / N) - TAU;
      const int L = 11;
      for (int i = 1; i < L; i++) {
        const double u = double(i) / L;
        const Pt p = at(FRONT + (end - FRONT) * u, 0.0035, -0.012 - 0.2 * u * (1 - u));
        const Vec3 P = overSkirts(c, p.p, 0.006);
        ringOn(c.m("main"), {P, i % 2 ? p.n.clone().multiplyScalar(0.6).add(Vec3(0, 0.8, 0)) : p.n}, 0.0082, 0.0021, hipSkin(c, P), 1.25);
      }
      const auto sk = belted(c, BeltFront, f.p.y - 0.01, 0.02);
      for (const int x : {-1, 0, 1}) {
        if (c.ragged() && x < 0) continue;
        const Vec3 b = overSkirts(c, f.p + Vec3(x * 0.012 - 0.002, x ? -0.045 : -0.056, 0.006), 0.009);
        sweep(c.m("main"), {f.p + Vec3(x * 0.004, -0.012, 0.002), b}, 0.0016, sk, {.cols = 4});
        ball(c.m(x ? "main" : "enamel"), facing(b + Vec3(0, -0.006, 0), f.n, {0.0056, 0.0094, 0.005}), sk(b), {.rows = 5, .cols = 7});
      }
    },
  });

  registerPart({
    .id = "sickle",
    .slot = "hip",
    .filed = filed("ancient europe"),
    .label = "Sickle & herbs",
    .about = "A small bronze sickle through a loop at the right hip and a bunch of cut herbs tied beside it: for the seer it is mistletoe on the sixth day of the moon, for the farmer's wife it is supper.",
    .walks = {"learned", "labourer"},
    .channels = {{"strap", {.label = "Belt & loop", .color = "#3b2b1f", .kind = "leather"}}, {"blade", {.label = "Blade", .color = "#c49a4a", .kind = "metal"}}, {"grip", {.label = "Handle", .color = "#6b4a2c", .kind = "plastic"}}, {"herb", {.label = "Herbs", .color = "#6d8048", .kind = "cloth"}}, {"bloom", {.label = "Berries", .color = "#ece6cf", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const double right = PI, th = right - 60 * DEG;
      const BeltAt at = hipHang(c, "strap", right, 0.02);
      const Skin& hips = c.rigid(Hips);
      const Pt h = hanger(c, "strap", at, th, 0.012), top = hung(c, at, th, -0.045, 0.012);
      const Vec3 out = top.n, side = Vec3().crossVectors(Y, out).normalize();
      dropStrap(c, "strap", h.p, top.p.clone().addScaledVector(out, -0.004), out, hips, 0.011);
      // handle down through the loop, the blade's hook above it, its point to the back
      const auto P = [&](double x, double y, double z = 0) { return Vec3(top.p.clone().addScaledVector(side, x).add(Vec3(0, y, 0)).addScaledVector(out, 0.004 + z)); };
      sweep(c.m("strap"), {P(-0.017, -0.006, -0.006), P(-0.011, -0.006, 0.0105), P(0.011, -0.006, 0.0105), P(0.017, -0.006, -0.006)}, Girth(0.0085, 0.0018), hips, {.cols = 4, .up = Y});
      sweep(c.m("grip"), {P(0, 0.012), P(0.001, -0.03), P(0.002, -0.075), P(0.004, -0.092)}, [](double f) { return 0.0076 + 0.002 * sin(PI * f) + 0.002 * smoothstep(0.85, 1, f); }, hips, {.cols = 7, .caps = true});
      if (!c.torn()) {
        const List<double> turn = spread(-70 * DEG, 168 * DEG, 14);
        List<Vec3> blade{P(0, 0.008, 0.002), P(0.001, 0.02, 0.002)};
        for (size_t i = 4; i < turn.size(); i++) blade.push_back(P(0.036 - 0.036 * cos(turn[i] + 70 * DEG) + 0.004, 0.05 + 0.04 * sin(turn[i] + 0.25), 0.002));
        sweep(c.m("blade"), blade, [](double f) { return V2{0.0019, 0.0092 * (1 - 0.86 * pow(f, 1.6))}; }, hips, {.cols = 5, .caps = true, .up = out});
      }
      // the herbs, heads down, tied with the same thong
      const Pt tie = at(th + 0.42, 0.006, -0.02);
      const Vec3 T = tie.p, o2 = tie.n.clone().setY(0).normalize(), s2 = Vec3().crossVectors(Y, o2).normalize();
      const int n = c.ragged() ? 4 : 7;
      for (int i = 0; i < n; i++) {
        const double x = ((i + 0.5) / n) * 2 - 1, len = 0.074 + 0.012 * sin(i * 2.7);
        const Vec3 e = overSkirts(c, T.clone().addScaledVector(s2, x * 0.026).add(Vec3(0, -len, 0)).addScaledVector(o2, 0.006), 0.009);
        sweep(c.m("herb"), {T.clone().addScaledVector(s2, x * 0.006).add(Vec3(0, 0.016, 0)), T.clone().addScaledVector(o2, 0.003), T.clone().lerp(e, 0.55).addScaledVector(s2, x * 0.004), e}, 0.0019, hips, {.cols = 4, .caps = true});
        for (const auto& [f, dx] : {V2{0.5, 1}, V2{0.66, -1}, V2{0.82, 1}, V2{0.98, 0}}) {
          const Vec3 q = T.clone().lerp(e, f).addScaledVector(s2, dx * 0.0065), dir = Vec3(0, -1, 0).addScaledVector(s2, dx * 0.7).normalize();
          ball(c.m("herb"), stand(q.clone().addScaledVector(o2, 0.002), dir, {0.0048, 0.0098, 0.0022}, o2), hips, {.rows = 4, .cols = 6});
        }
        if (i % 2 == 0) ball(c.m("bloom"), xf({e.x + o2.x * 0.004, e.y + 0.012, e.z + o2.z * 0.004}, {0, 0, 0}, 0.0044), hips, {.rows = 4, .cols = 6});
      }
      List<Vec3> thong;
      for (const double a : spread(0, TAU * 0.92, 9)) thong.push_back(T.clone().addScaledVector(s2, 0.0105 * cos(a)).addScaledVector(o2, 0.002 + 0.008 * sin(a)));
      sweep(c.m("strap"), thong, 0.0026, hips, {.closed = true, .cols = 4});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& IRONAGE_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has forty spears, two hundred cows and a cousin who wants both
    {"Chieftain", {
      .build = "heroic",
      .features = "heavy",
      .body = {{"height", 1.84}, {"shoulders", 1.12}, {"chest", 1.12}, {"waist", 1.06}, {"belly", 0.22}, {"arms", 1.1}, {"legs", 1.06}, {"jaw", 1.08}},
      .colors = {{"skin", "#e8b592"}, {"hair", "#a8622c"}, {"eyes", "#4a6a7a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "long"},
        {"beard", "moustache"},
        {"hat", "boarhelm"},
        {"top", "bandedtunic"},
        {"bottom", dyed("checkedtrousers", {{"main", "#8a5a3a"}, {"strip", "#c9a24e"}})},
        {"boots", "hideshoes"},
        {"cape", dyed("checkedcloak", {{"main", "#4a6b50"}, {"lining", "#33503c"}, {"trim", "#d9c794"}, {"clasp", "#d0a53e"}})},
        {"neck", "torc"},
        {"hip", "scabbard"},
        {"belt", nullptr},
      },
    }},
    // keeps the keys, the accounts and the peace, in that order
    {"ClanMother", {
      .build = "average",
      .frame = "feminine",
      .features = "long",
      .body = {{"height", 1.7}, {"waist", 0.96}, {"hips", 1.06}},
      .colors = {{"skin", "#eec1a0"}, {"hair", "#c9b48a"}, {"eyes", "#5a7a5a"}, {"mouth", "#a85a4a"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "plaits"},
        {"top", dyed("tubedress", {{"main", "#8f3f4a"}, {"trim", "#d9b65a"}, {"pins", "#d0a53e"}, {"beads", "#d08a2a"}})},
        {"bottom", "briefs"},
        {"boots", "hideshoes"},
        {"belt", "chainbelt"},
        {"cape", dyed("checkedcloak", {{"main", "#4d5a72"}, {"lining", "#3a4458"}})},
        {"neck", "torc"},
        {"arms", "armlets"},
      },
    }},
    // the third man from the left in every song about the battle, and the only one who was there
    {"Shieldman", {
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.1}, {"chest", 1.08}, {"arms", 1.1}, {"legs", 1.08}, {"jaw", 1.06}},
      .colors = {{"skin", "#dba783"}, {"hair", "#7a4a26"}, {"eyes", "#56708c"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", "cheekhelm"},
        {"top", "mailshirt"},
        {"bottom", "checkedtrousers"},
        {"boots", "hideshoes"},
        {"back", "longshield"},
        {"hip", "scabbard"},
        {"arms", "bracer"},
      },
      .condition = "worn",
    }},
    // asked the birds, and will tell you what they said when you have eaten something
    {"Seer", {
      .age = "elder",
      .frame = "feminine",
      .features = "hawk",
      .body = {{"height", 1.64}},
      .colors = {{"skin", "#e2b896"}, {"hair", "#dcd8cc"}, {"eyes", "#6a8a9a"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"hat", "oakcrown"},
        {"top", "seergown"},
        {"bottom", "briefs"},
        {"boots", "hideshoes"},
        {"hip", "sickle"},
      },
    }},
    // knows nine hundred lines about your grandfather, and which of them you would pay him to leave out
    {"Bard", {
      .build = "slight",
      .features = "fine",
      .body = {{"height", 1.76}},
      .colors = {{"skin", "#eec1a0"}, {"hair", "#5a3a22"}, {"eyes", "#4a7a5a"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none"},
      .parts = {
        {"hair", "long"},
        {"top", dyed("bandedtunic", {{"main", "#4f6f4a"}, {"band", "#c98a3a"}})},
        {"bottom", dyed("checkedtrousers", {{"main", "#6a5a7a"}, {"strip", "#c9b48a"}})},
        {"boots", "hideshoes"},
        {"back", "lyre"},
        {"neck", "torc"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_ironage() {
  parts::bringClothes();
  parts::bringHats();
  parts::bringBack();
  parts::bringHips();
}
}  // namespace fx
