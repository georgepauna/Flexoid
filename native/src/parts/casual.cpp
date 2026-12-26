#include "casual.h"

#include "boots.h"
#include "bottoms.h"
#include "hats.h"
#include "modern.h"
#include "pockets.h"

/**
 * What people wear now when nothing is asked of them, and what the commonest trades put on: the wardrobe a street,
 * a kitchen or an office is dressed from. Cut with the helpers of `tops.h` and `modern.h`, on the same layers.
 */
namespace fx::parts {

using hats::gapOf;
using tops::Fit;

namespace {

/** `[one, ...more, ...last]`. */
template <class... More> List<Cover> all(const Cover& one, const More&... more) {
  List<Cover> l{one};
  (l.insert(l.end(), more.begin(), more.end()), ...);
  return l;
}

/** A shoe of nothing but a sole: what the straps are fixed to. */
const BootSpec& FLIPFLOP() {
  static const BootSpec spec{.off = 0.0024, .top = 0, .sole = 0.019, .margin = 0.0045, .crisp = 0.24, .toe = Toe::Round};
  return spec;
}

double chinosEnd(Ctx& c) { return c.t.legL.m("ankle", -0.03); }
double pyjamaEnd(Ctx& c) { return c.t.legL.m("ankle", -0.035); }

/** The channels both halves of the pyjamas have, and those that only one has. */
Named<ChannelDef> pyjama(const Named<ChannelDef>& more) {
  Named<ChannelDef> all{{"main", {.label = "Cotton", .color = "#bcd0e2"}}, {"stripe", {.label = "Stripes", .color = "#6f8fb3"}}, {"trim", {.label = "Piping & cord", .color = "#2f4a6f"}}};
  return all.take(more);
}

}  // namespace

LongCoat longCoat(Ctx& c, const LongCoatOpts& o) {
  const Tube &t = c.t.torso, &arm = c.t.armL;
  const double O = o.O;
  const double waist = t.m("waist", -0.03);
  underBriefs(c, "main");
  // (flat sides leave a gap between the two that skin is seen in, so the body goes on a little inside the skirt)
  bodice(c, "main", c.facet ? t.m("waist", -0.06) : waist, o.neck, O);
  const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - o.length, .offset = O, .flare = o.flare, .pleats = 4, .pleatDepth = 0.012, .cols = 48, .bloom = 0.005});
  skirt(c, "main", shape);
  const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.007, .folds = 0.004});
  fittedSleeves(c, "main", orElse(o.sleeve, arm.m("wrist", -0.012)), sl, {.ink = "ink", .neck = o.neck});
  return {.fit = [=] { return O; }, .shape = shape, .waist = waist, .sl = sl};
}
List<Cover> coatCoversTo(Ctx& c, double sleeve) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(sleeve)); }
List<Cover> coatCovers(Ctx& c) { return coatCoversTo(c, c.t.armL.m("wrist", -0.012)); }

namespace {

void bring() {
  registerPart({
    .id = "polo",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Polo shirt",
    .about = "A short-sleeved knit shirt with a soft turned collar, three buttons at the throat and ribbed sleeve ends: a shop floor, a golf course, a day off.",
    .walks = {"townsfolk", "labourer", "gentry", "traveller"},
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "Piqué", .color = "#2f6b5a", .kind = "knit"}}, {"trim", {.label = "Collar & sleeve ends", .color = "#e9edf0", .kind = "knit"}}, {"buttons", {.label = "Buttons", .color = "#d9d4c4", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.026 * near(th, FRONT, 0.4)); };
      const double hem = t.m("hips", 0.03);
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      band(c, "main", "torso", hem, hem + 0.02 / L, O + 0.0005, 0.002);
      // the placket: a short strip from the throat, three buttons on it
      const double p1 = neck(FRONT) - 0.004 / L, p0 = p1 - 0.105 / L;
      ridge(c, "trim", "torso", p0, p1, FRONT, 0.075, [=](double, double th, double tt) { return fit(th, tt); }, 0.003, 40);
      buttonRow(c, "buttons", lerp(p0, p1, 0.14), lerp(p0, p1, 0.9), 3, FRONT, [&](double th, double tt) { return fit(th, tt) + 0.0034; }, 0.0058);
      turnCollar(c, "trim", O, {.gap = 0.13, .leaf = 0.028, .point = 0.03, .roll = 0.009});
      bodyLines(c, "ink", fit, hem, {.front = 0.075});
      const double end = c.t.armL.m("bicep", 0.03);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.003, .slack = 0.001});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", end, sl(0, end) + 0.0006, 0.022, 0.0028);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("bicep", 0.03))); },
  });

  registerPart({
    .id = "rollneck",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Roll-neck jumper",
    .about = "A close knitted jumper with a rolled collar up to the chin, ribbed at the wrists and the hem: a sailor, a student, a thief in a film.",
    .walks = {"townsfolk", "learned", "rogue", "traveller", "performer"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Knit", .color = "#2b2e33", .kind = "knit"}}, {"trim", {.label = "Collar & ribbing", .color = "#25282c", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.002;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = neckline(c, -0.012);
      const double hem = t.m("hips", 0.02), hemTop = t.m("hips", 0.065);
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      const int ribs = 40;
      const auto rib = [](double th) { return 0.0008 * cos(th * ribs); };
      if (!c.ragged()) c.loft("trim", "torso", {.from = hem - 0.002 / L, .to = hemTop, .cols = ribs * 2, .steps = 5, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0005 + 0.0035 * sqrt(max(0, sin(PI * k))) + rib(th); }});
      // the collar: a tube up the neck, folded down on itself
      c.loft("trim", "torso", {
        .from = [=](double th) { return neck(th) - 0.014 / L; },
        .to = t.m("neckBase", 0.05),
        .cols = 48,
        .steps = 7,
        .offset = [](double k, double th) { return LAYER.top - 0.002 + 0.0085 * pow(sin(PI * min(1, k * 1.1)), 0.7) + 0.0006 * cos(th * 24); },
        .lipEnd = 0.006,
      });
      bodyLines(c, "ink", fit, hemTop);
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.004, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", wrist, sl(0, wrist) - 0.0015, 0.04, 0.0045);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "puffer",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Puffer jacket",
    .about = "A quilted down jacket zipped to a stand collar, in fat horizontal tubes, with elastic at the wrists and the hem: a cold street, a school run, a mountain car park.",
    .walks = {"townsfolk", "labourer", "traveller", "rogue"},
    .tags = {"outer", "padded", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Shell", .color = "#c2532f"}}, {"trim", {.label = "Collar lining & binding", .color = "#2b2e33"}}, {"zip", {.label = "Zip", .color = "#b8b4a8", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Ease ease = torsoEase(c);
      const double hem = t.m("belt", -0.04);
      const Line neck = [&t](double th) { return t.m("neckBase", 0.004 - 0.014 * near(th, FRONT, 0.5)); };
      // tubes of down: the shell swells between seams that run round the body every 6.5 cm
      const double pitch = 0.065 / L;
      const auto puff = [=](double tt) { return pow(abs(sin((PI * (tt - hem)) / pitch)), 0.55); };
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + 0.009 * puff(tt); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 64, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.008, .lipEnd = 0.006});
      List<double> seams;
      for (double tt = hem + pitch; tt < t.m("shoulder", -0.02); tt += pitch) seams.push_back(tt);
      rings(c, "ink", "torso", seams, [&](double th, double tt) { return O + ease(th, tt) + 0.0012; }, 0.0016);
      if (!c.ragged()) band(c, "trim", "torso", hem - 0.004 / L, hem + 0.016 / L, O - 0.002, 0.004);
      // a stand collar, padded, its lining showing at the open throat
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = t.m("neckBase", 0.05), .steps = 6, .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1}, .offset = [=](double k) { return O - 0.003 + 0.011 * pow(sin(PI * min(1, k * 1.05)), 0.6); }, .lipEnd = 0.008});
      c.loft("trim", "torso", {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = t.m("neckBase", 0.044), .steps = 3, .offset = [=](double k) { return O - 0.006 - 0.002 * k; }});
      // the zip, under a narrow flap, and its pull at the top
      const double z1 = neck(FRONT) - 0.002 / L;
      ridge(c, "trim", "torso", hem, z1, FRONT, 0.07, [=](double, double th, double tt) { return fit(th, tt); }, 0.0022, 70);
      strokes(c, "zip", "torso", [&](double th, double tt) { return fit(th, tt) + 0.0028; }, {{hem + 0.004 / L, z1, FRONT, FRONT}}, {.width = 0.0032, .taper = false, .n = 40});
      // zipped hand pockets, slanted
      for (const double s : {1, -1}) piping(c, "zip", "torso", [&](double f) { return V2{t.m("belt", 0.035) + (0.075 * (f - 0.5)) / L, FRONT + s * (0.55 + 0.16 * f)}; }, [&](double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0022, 6, 4);
      // sleeves in the same tubes
      const double end = arm.m("wrist", -0.012), ap = 0.06 / AL;
      const Fit sl = [=](double, double tt) { return O - 0.004 + 0.008 * pow(abs(sin((PI * tt) / ap)), 0.55) * smoothstep(0.02, 0.1, tt); };
      sleevesM(c, "main", end, sl, {.rows = 60, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        List<double> at;
        for (double tt = ap * 2; tt < end - ap / 2; tt += ap) at.push_back(tt);
        rings(c, "ink", tube, at, O - 0.003, 0.0015);
        if (!c.ragged()) band(c, "trim", tube, end - 0.022 / AL, end + 0.004 / AL, O - 0.006, 0.0035);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", -0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "denim",
    .slot = "top",
    .filed = filed("modern wasteland"),
    .label = "Denim jacket",
    .about = "A short denim jacket worn open over a tee, with two buttoned breast pockets, a pointed collar and stitched seams down the front: anyone young, and anyone who was once.",
    .walks = {"townsfolk", "labourer", "rogue", "traveller", "performer"},
    .keeps = BREAST_POCKETS,
    .tags = {"outer", "open", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Denim", .color = "#4f6f96", .kind = "denim"}}, {"trim", {.label = "Collar & cuffs", .color = "#46638a", .kind = "denim"}}, {"shirt", {.label = "Tee", .color = "#e7e3da"}}, {"buttons", {.label = "Buttons", .color = "#b79a54", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.outer, gap = 0.28;
      const Ease ease = torsoEase(c);
      const double hem = t.m("belt", -0.015);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = arm.m("wrist", -0.012), .sleeveOffset = O - 0.004, .collar = 0, .hemBand = true, .cuffChannel = "trim", .ease = ease, .rows = 22, .shirtFront = gap + 0.5, .shirtTail = true});
      turnCollar(c, "trim", O + 0.001, {.gap = gap + 0.02, .leaf = 0.034, .point = 0.03, .roll = 0.012, .spread = 0.8});
      for (const double s : {1, -1}) {
        // a buttoned pocket flap on each breast, a seam from under it to the hem, and the buttons down that front
        const double th = FRONT + s * (gap + 0.3), p1 = t.m("chest", 0.03), p0 = t.m("chest", -0.04);
        patch(c, "main", "torso", p0, p1, th - 0.17, th + 0.17, [=](double, double a, double tt) { return fit(a, tt); }, 0.003, 4);
        piping(c, "ink", "torso", [&](double f) { return V2{p0 - (0.012 * sin(PI * f)) / L, th - 0.17 + 0.34 * f}; }, [&](double a, double tt) { return fit(a, tt) + 0.0034; }, 0.0012, 6, 4);
        button(c, "buttons", p0 + 0.012 / L, th, fit(th, p0) + 0.0036, 0.0055);
        breastPocket(c, p1, th, fit(th, p1));
        strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0005; }, {{p0 - 0.006 / L, hem + 0.03 / L, th, th + s * 0.04}}, {.width = 0.0013, .taper = false, .n = 10});
        if (s > 0) buttonRow(c, "buttons", hem + 0.02 / L, t.m("chest", 0.06), 5, FRONT + s * (gap + 0.045), [&](double a, double tt) { return fit(a, tt) + 0.003; }, 0.0058, 3);
      }
      // a yoke seam across the back and two down from it
      const double yoke = t.m("shoulder", -0.06);
      strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.0, BACK + 1.0}}, {.width = 0.0016, .taper = false, .n = 12});
      strokes(c, "ink", "torso", fit, {{yoke, hem + 0.03 / L, BACK - 0.42, BACK - 0.3}, {yoke, hem + 0.03 / L, BACK + 0.42, BACK + 0.3}}, {.width = 0.0013, .taper = false, .n = 10});
      c.sides([&](Side side, double, SideBone) { rivets(c, "buttons", c.tube("arm", side), arm.m("wrist", -0.03), {205 * DEG}, O - 0.0005, 0.0048); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "chefcoat",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Chef's coat",
    .about = "A white double-breasted cook's jacket with two rows of knot buttons, a low stand collar and the cuffs turned back: a cook at the pass of any kitchen that has one.",
    .walks = {"labourer", "townsfolk"},
    .tags = {"outer", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Cotton", .color = "#f1efe8"}}, {"trim", {.label = "Piping & cuffs", .color = "#dcd8cc"}}, {"buttons", {.label = "Knot buttons", .color = "#2b2e33", .kind = "felt"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.001;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips", 0.0);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.004 - 0.016 * near(th, FRONT, 0.4)); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 30, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.008, .lipEnd = 0.006});
      // the front laps over to the wearer's right: its edge, piped, from the collar down, and a row of buttons either side of the middle
      const double edge = FRONT - 0.36, top = neck(FRONT) - 0.012 / L;
      ridge(c, "trim", "torso", hem + 0.004 / L, top, edge, 0.035, [=](double, double th, double tt) { return fit(th, tt); }, 0.0028, 50);
      for (const double s : {1, -1}) buttonRow(c, "buttons", t.m("belt", 0.02), t.m("chest", 0.035), 5, FRONT + s * 0.25, [&](double th, double tt) { return fit(th, tt) + 0.003; }, 0.0062, s + 2);
      // a low stand collar, open at the throat
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = t.m("neckBase", 0.03), .steps = 5, .theta = V2{FRONT + 0.12, FRONT + TAU - 0.12}, .offset = [=](double k) { return O - 0.004 + 0.0045 * sin(PI * min(1, k * 1.1)) + 0.002 * k; }, .lipEnd = 0.006});
      bodyLines(c, "ink", fit, t.m("hips", 0.04), {.front = 0.0});
      // a thermometer pocket on the left sleeve, and the cuffs turned back
      const double end = arm.m("wrist", -0.02);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) band(c, "trim", tube, end - 0.06 / AL, end + 0.004 / AL, sl(0, end) + 0.0005, 0.004);
        if (sgn > 0) {
          patch(c, "main", tube, arm.m("bicep", -0.01), arm.m("bicep", 0.06), 60 * DEG, 110 * DEG, [=](double, double th, double tt) { return sl(th, tt); }, 0.003, 4);
          strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0034; }, {{arm.m("bicep", 0.0), arm.m("bicep", 0.055), 85 * DEG, 85 * DEG}}, {.width = 0.0012, .taper = false});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "leggings",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Leggings",
    .about = "Close stretch leggings to the ankle with a wide waistband and a stripe down each side: a run, a gym, a sofa.",
    .walks = {"townsfolk", "performer", "traveller"},
    .frame = "feminine",
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Stretch", .color = "#2b2e33", .kind = "knit"}}, {"stripe", {.label = "Side stripe", .color = "#c2532f", .kind = "knit"}}, {"band", {.label = "Waistband", .color = "#232629", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &torso = c.t.torso, &leg = c.t.legL;
      const double H = LAYER.under + 0.0022, L = leg.length;
      const double top = torso.m("belt", 0.03), end = leg.m("ankle", -0.03), knee = leg.m("knee");
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .cols = 28, .offset = H, .lipEnd = 0.005});
      band(c, "band", "torso", top - 0.05, top + 0.002, H, 0.0022);
      const Ease fold = creases(leg, knee, BACK, 0.0018);
      const Ease off = [=](double th, double t) { return H + (t > 0 ? fold(th, t) : 0); };
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        // cut off above the knee on one leg when they are done for
        const bool cut = c.torn() && sgn < 0;
        const double to = cut ? leg.m("knee", -0.07) : end;
        c.loft("main", tube, {.from = 0, .to = to, .rows = finer(leg, knee, 26, 0.12), .offset = [=](double, double th, double t) { return off(th, t); }, .lipEnd = 0.003});
        const double out = sgn > 0 ? 0 : PI;
        strokes(c, "stripe", tube, [&](double th, double t) { return off(th, t) + 0.0006; }, {{leg.m("hip", 0.05), to - 0.012 / L, out, out}}, {.width = 0.011, .taper = false, .n = 22});
        legLines(c, "ink", tube, sgn, off, to, {.knee = !cut, .seam = false});
      });
    },
    .covers = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.03)), {.tube = "legL", .from = 0, .to = leg.m("ankle", -0.05)}, {.tube = "legR", .from = 0, .to = c.torn() ? leg.m("knee", -0.09) : leg.m("ankle", -0.05)}};
    },
  });

  registerPart({
    .id = "toque",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Chef's toque",
    .about = "A tall white pleated cook's hat that billows over a stiff band: the head of a kitchen, and whoever wants to look it.",
    .walks = {"labourer"},
    .channels = {{"main", {.label = "Crown", .color = "#f1efe8"}}, {"band", {.label = "Band", .color = "#e4e1d6"}}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), GAP = gapOf(c, line - 0.05);
      // the crown: pleated straight up out of the band, then blown out and flopped a little to one side
      dome(c, "main", line + 0.02, [=](double, double th, double t) { return GAP + 0.001 + 0.0025 * hs * cos(th * 16) * (1 - smoothstep(0.9, 1, t)); }, [=](Vec3& p, double, double, double t) {
        const double k = smoothstep(line + 0.02, 1, t);
        p.y += 0.2 * hs * k;
        const double out = 1 + 0.32 * pow(sin(PI * min(1, k * 1.15)), 1.5);
        p.x = p.x * out + 0.02 * hs * k * k;
        p.z *= out;
      }, 40);
      c.loft("band", "head", {.from = line - 0.05, .to = line + 0.05, .steps = 4, .offset = GAP + 0.003, .lipStart = 0.004});
    },
  });

  registerPart({
    .id = "scrubcap",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Scrub cap",
    .about = "A close cloth cap that covers the hair to the brow and the nape, a little full at the back and tied there with two tapes: an operating theatre, a clean room, a kitchen that is inspected.",
    .walks = {"learned", "labourer"},
    .channels = {{"main", {.label = "Cloth", .color = "#4f9d98", .kind = "cloth"}}, {"trim", {.label = "Band & tapes", .color = "#42857f", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c);
      const auto low = [=](double th) { return line - 0.03 - 0.1 * near(th, BACK, 1.5); };
      const double GAP = gapOf(c, line - 0.13);
      // the cloth lies on the head in front and stands off it in a soft bag at the back
      const auto out = [=](double k, double th) { return GAP + 0.002 * hs + 0.014 * hs * near(th, BACK, 1.3) * pow(sin(PI * min(1, k * 1.2)), 0.8) + 0.0012 * hs * sin(th * 9) * sin(PI * k); };
      dome(c, "main", low, out, {}, 36, 16);
      piping(c, "trim", "head", [&](double f) { return V2{low(f * TAU) + 0.012, f * TAU}; }, [&](double th) { return out(0.05, th) + 0.001 * hs; }, 0.0048 * hs, 36, 4);
      // the tapes, tied at the back with their ends hanging (one of them gone from a torn cap)
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        piping(c, "trim", "head", [&](double f) { return V2{low(BACK) + 0.012 - 0.09 * f, BACK + s * (0.04 + 0.1 * f)}; }, [&](double th) { return out(0.05, th) + 0.003 * hs; }, 0.003 * hs, 6, 3);
      }
    },
  });

  registerPart({
    .id = "blazer",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Blazer",
    .about = "A single-breasted jacket with notched lapels, two buttons and patch pockets, worn open over a shirt: an office, a school, a dinner, anyone who was told to look smart.",
    .walks = {"townsfolk", "gentry", "learned", "performer", "traveller"},
    .tags = {"outer", "open", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#27344f", .kind = "felt"}}, {"trim", {.label = "Lapels", .color = "#222d45", .kind = "felt"}}, {"shirt", {.label = "Shirt", .color = "#eef0f2"}}, {"buttons", {.label = "Buttons", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.outer, gap = 0.22;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips", -0.015);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = arm.m("wrist", -0.01), .sleeveOffset = O - 0.004, .collar = 0, .ease = ease, .rows = 26, .shirtFront = gap + 0.5});
      turnCollar(c, "trim", O + 0.001, {.gap = gap + 0.02, .leaf = 0.05, .point = 0.05, .roll = 0.012, .spread = 1.0});
      buttonRow(c, "buttons", t.m("belt", 0.035), t.m("waist", 0.0), 2, FRONT + gap + 0.045, [&](double a, double tt) { return fit(a, tt) + 0.003; }, 0.0065, 7);
      for (const double s : {1, -1}) {
        // a patch pocket on each hip, and one on the left breast
        const double th = FRONT + s * (gap + 0.42), p1 = t.m("belt", 0.035), p0 = t.m("belt", -0.05);
        patch(c, "main", "torso", p0, p1, th - 0.2, th + 0.2, [=](double, double a, double tt) { return fit(a, tt); }, 0.003, 4);
        strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0034; }, {{p1 - 0.01 / L, p1 - 0.01 / L, th - 0.19, th + 0.19}}, {.width = 0.0012, .taper = false, .n = 6});
        c.sides([&](Side side, double, SideBone) { rivets(c, "buttons", c.tube("arm", side), arm.m("wrist", -0.03 - 0.012 * (s + 1)), {205 * DEG}, O - 0.0005, 0.0042); });
      }
      const double bp = t.m("chest", 0.01);
      strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0006; }, {{bp, bp, FRONT + gap + 0.22, FRONT + gap + 0.5}}, {.width = 0.0016, .taper = false, .n = 6});
      // a seam down the middle of the back, to a vent
      strokes(c, "ink", "torso", fit, {{t.m("shoulder", -0.04), hem + 0.01 / L, BACK, BACK}}, {.width = 0.0014, .taper = false, .n = 14});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "blouse",
    .slot = "top",
    .filed = filed("steam machine europe | modern"),
    .label = "Blouse",
    .about = "A light blouse with a small collar, a row of little buttons and full sleeves gathered into a cuff below the elbow, tucked in at the waist: a desk, a classroom, a Sunday.",
    .walks = {"townsfolk", "gentry", "learned", "performer"},
    .frame = "feminine",
    .tags = {"ease", "longsleeve"},
    .channels = {{"main", {.label = "Cloth", .color = "#e9e2ef"}}, {"trim", {.label = "Collar & cuffs", .color = "#d6cde0"}}, {"buttons", {.label = "Buttons", .color = "#b9a8c9", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.04 * near(th, FRONT, 0.35)); };
      const double hem = t.m("hips", 0.03);
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 30, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.006, .lipEnd = 0.005});
      turnCollar(c, "trim", O + 0.001, {.gap = 0.1, .leaf = 0.026, .point = 0.016, .roll = 0.008, .spread = 0.6});
      strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0005; }, {{hem + 0.03 / L, neck(FRONT) - 0.008 / L, FRONT + 0.035, FRONT + 0.035}}, {.width = 0.0012, .taper = false, .n = 14});
      buttonRow(c, "buttons", t.m("belt", 0.05), neck(FRONT) - 0.03 / L, 5, FRONT, [&](double a, double tt) { return fit(a, tt) + 0.002; }, 0.0042, 11);
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, t.m("hips", 0.05), {.front = 0.0});
      // sleeves that fill out below the shoulder and are gathered into a band
      const double end = arm.m("elbow", 0.1), full0 = arm.m("bicep", -0.04);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.006});
      const Fit full = [=](double th, double tt) { return sl(th, tt) + 0.014 * sin(PI * clamp((tt - full0) / (end - full0), 0, 1)) * (1 - 0.5 * near(th, 90 * DEG, 1.2)); };
      fittedSleeves(c, "main", end, full, {.lip = 0.004, .ink = "ink", .neck = neck});
      List<Stroke> gathers;
      for (int i = 0; i < 5; i++) gathers.push_back({end - 0.07 / AL, end - 0.03 / AL, i * 1.25 + 0.3, i * 1.25 + 0.3});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.028 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.003);
        strokes(c, "ink", tube, [&](double th, double tt) { return full(th, tt) + 0.0004; }, gathers, {.width = 0.0018});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.04), c.t.torso.m("collar", -0.06)), armCover(c.t.armL.m("elbow", 0.1))); },
  });

  registerPart({
    .id = "sundress",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Sundress",
    .about = "A light cotton dress on two narrow straps, close to the waist and flared to the knee, a band of another colour at the hem: a hot day, a garden, a seafront.",
    .walks = {"townsfolk", "performer", "traveller", "gentry"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", {.label = "Cotton", .color = "#e6b83f"}}, {"trim", {.label = "Straps & hem band", .color = "#f4efe2"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.top + 0.001;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.02);
      const StrapLine line = strapLine(c, 0.11, 0.075, 0.05);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      edging(c, "trim", line, O + 0.0006, 0.0028);
      bustLines(c, "ink", fit);
      strokes(c, "ink", "torso", O + 0.0005, {{waist, waist, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 40});
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.3 : 0.4), .offset = O, .flare = 0.24, .pleats = 8, .pleatDepth = 0.022, .cols = 48, .bloom = 0.012});
      skirt(c, "main", shape);
      if (!c.torn()) skirt(c, "trim", shape.with({.range = V2{0.9, 0.96}, .extra = 0.0016, .lip = 0}));
      skirtLines(c, "ink", shape, {FRONT - 0.8, FRONT + 0.35, FRONT + 1.4, BACK - 0.5, BACK + 0.6}, {0.15, 0.85});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.01)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "flipflops",
    .slot = "boots",
    .filed = filed("modern wasteland"),
    .label = "Flip-flops",
    .about = "A slab of foam in two colours and a rubber strap that forks from between the toes: for the beach, the pool, the shower at the gym and the bins at night. You hear them before you see them.",
    .walks = {"townsfolk", "traveller", "performer", "rogue", "labourer", "gentry", "learned"},
    .channels = {{"main", {.label = "Straps", .color = "#1f3f6a", .kind = "rubber"}}, {"sole", {.label = "Foam", .color = "#e6e0d2", .kind = "rubber"}}, {"top", {.label = "Footbed", .color = "#3a7a9a", .kind = "rubber"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, FLIPFLOP());
        const double H = FLIPFLOP().sole, k = sh.ft, toe = sgn > 0 ? 180 - 63 : 63;
        const Skin &hb = c.rigid(sh.footBone), &tb = c.rigid(side == Side::L ? LeftToes : RightToes);
        const auto at = [&](double z, double a, double e) {
          Vec3 p, n;
          sh.foot.surf(sh.fz(z), a * DEG, p, n);
          return p.addScaledVector(n, e);
        };
        sole(sh, "sole", {0, 0.72});
        sole(sh, "top", {0.72, 1});
        const Vec3 post = at(0.1285, toe, 0.004);
        sweep(c.m("main"), {Vec3(post.x, H - 0.004, post.z), post.clone().add(Vec3(0, 0.003, -0.002))}, 0.0048 * k, tb, {.cols = 7, .caps = true});
        // the fork: narrow at the toes, a finger wide over the instep, into the sole at both sides
        for (const double e : {1, -1}) {
          if (c.torn() && sgn > 0 && e > 0) continue;
          const double end = e > 0 ? 2 : 178;
          List<Vec3> qs;
          for (const double f : {0.0, 0.18, 0.38, 0.58, 0.78, 1.0}) qs.push_back(at(lerp(0.129, 0.034, pow(f, 0.85)), lerp(toe, end, pow(f, 1.15)), 0.0034));
          qs.push_back(Vec3(qs[5].x, H * 0.7, qs[5].z));
          sweep(c.m("main"), qs, [&](double f) { return Girth((0.0055 + 0.0055 * sin(PI * min(1, f * 0.95))) * k, 0.0024); }, [&](const Vec3&, double f) { return f < 0.2 ? tb : hb; }, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
        }
      });
    },
  });

  registerPart({
    .id = "surgeongown",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Surgical gown",
    .about = "A plain gown to the shin that covers the whole front and closes down the back, tied at the nape and at the waist, with long sleeves into knitted cuffs: a surgeon, a scrub nurse, a vet, somebody who must not touch anything.",
    .walks = {"learned", "labourer"},
    .tags = {"outer", "skirted", "sleeves"},
    .channels = {{"main", {.label = "Gown", .color = "#4f9d98", .kind = "cloth"}}, {"trim", {.label = "Neck binding & tapes", .color = "#42857f", .kind = "cloth"}}, {"cuff", {.label = "Cuffs", .color = "#e9e6df", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.outer - 0.004;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.002 - 0.012 * near(th, FRONT, 0.6)); };
      const auto [fit, shape, waist, sl] = longCoat(c, {.length = c.torn() ? 0.4 : 0.64, .flare = 0.06, .neck = neck, .O = O});
      collarTrim(c, "trim", neck, O + 0.0005, 0.012);
      // it laps over down the back, a hand to one side of the spine
      const double edge = BACK + 0.14;
      ridge(c, "main", "torso", waist, neck(edge) - 0.01 / L, edge, 0.05, [fit = fit](double, double th, double tt) { return fit(th, tt); }, 0.0024, 30);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.035, edge + 0.035}, .cols = 2, .range = V2{0, 0.97}, .extra = 0.0026, .lip = 0}));
      // the tapes: round the waist to a bow at the back, and two ends at the nape (the bow gone from a ragged gown)
      const double w0 = waist + 0.012 / L;
      band(c, "trim", "torso", w0, w0 + 0.014 / L, O + 0.0006, 0.002, {.cols = 40});
      for (const double s : {1, -1}) {
        piping(c, "trim", "torso", [&](double f) { return V2{neck(BACK) - (0.004 + 0.07 * f) / L, BACK + s * (0.04 + 0.05 * f)}; }, O + 0.003, 0.0024, 5, 4);
        if (c.ragged()) continue;
        piping(c, "trim", "torso", [&](double f) { return V2{w0 + (0.007 + 0.03 * sin(PI * f)) / L, BACK + s * 0.16 * sin(PI * f * 0.5) * (f < 0.5 ? 1 : 2 - 2 * f) * 2}; }, O + 0.004, 0.0026, 8, 4);
        piping(c, "trim", "torso", [&](double f) { return V2{w0 + (0.006 - 0.07 * f) / L, BACK + s * (0.02 + 0.05 * f)}; }, O + 0.0045, 0.0024, 5, 4);
      }
      bodyLines(c, "ink", fit, waist + 0.03 / L, {.front = 0});
      skirtLines(c, "ink", shape, {FRONT + 1.5, FRONT - 1.5, FRONT + 0.4}, {0.1, 0.9});
      const double wrist = arm.m("wrist", -0.012);
      cuffs(c, "cuff", wrist, sl(0, wrist) - 0.001, 0.05, 0.004);
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "raincoat",
    .slot = "top",
    .filed = filed("modern wasteland"),
    .label = "Raincoat",
    .about = "A waterproof coat to the thigh, shut to the chin under a storm flap with press studs, its hood lying on the shoulders and a strap at each cuff: a wet street, a harbour, a school run.",
    .walks = {"townsfolk", "labourer", "traveller", "learned"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Oilcloth", .color = "#e0b020", .kind = "plastic"}}, {"trim", {.label = "Flap, hood lining & straps", .color = "#b88a12", .kind = "plastic"}}, {"buttons", {.label = "Studs", .color = "#d9dcdf", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Line neck = [&t](double th) { return t.m("neckBase", 0.004 - 0.012 * near(th, FRONT, 0.4)); };
      const auto [fit, shape, waist, sl] = longCoat(c, {.length = 0.31, .flare = 0.07, .neck = neck, .O = O});
      // the storm flap down the front, studded; it goes on down the skirt
      const double edge = FRONT - 0.16, top = neck(FRONT) - 0.008 / L;
      ridge(c, "trim", "torso", waist, top, edge, 0.05, [fit = fit](double, double th, double tt) { return fit(th, tt); }, 0.003, 40);
      skirt(c, "trim", shape.with({.theta = V2{edge - 0.045, edge + 0.045}, .cols = 2, .range = V2{0, 0.97}, .extra = 0.0026, .lip = 0}));
      buttonRow(c, "buttons", waist + 0.02 / L, top - 0.02 / L, 4, edge + 0.07, O + 0.003, 0.005, 5);
      // the hood, down: a fat roll round the back of the neck
      c.loft("trim", "torso", {
        .from = [=](double th) { return neck(th) - (0.02 + 0.09 * pow(near(th, BACK, 1.1), 1.4)) / L; },
        .to = [=](double th) { return neck(th) + 0.016 / L; },
        .cols = 36,
        .steps = 6,
        .theta = V2{FRONT + 0.5, FRONT + TAU - 0.5},
        .offset = [=](double k, double th) { return O + 0.004 + (0.012 + 0.014 * near(th, BACK, 1.3)) * sqrt(max(0, sin(PI * k))); },
      });
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      skirtLines(c, "ink", shape, {FRONT + 1.5, BACK, FRONT - 1.5}, {0.1, 0.9});
      // flapped pockets on the skirt, a strap at each cuff
      for (const double s : {1, -1}) skirt(c, "trim", shape.with({.theta = V2{FRONT + s * 0.75 - 0.2, FRONT + s * 0.75 + 0.2}, .cols = 4, .range = V2{0.22, 0.34}, .extra = 0.003, .lip = 0.002}));
      const double w = arm.m("wrist", -0.045), wOff = sl(0, w);
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        if (!c.torn()) band(c, "trim", tube, w - 0.012 / AL, w + 0.012 / AL, wOff + 0.0006, 0.0026);
        rivets(c, "buttons", tube, w, {200 * DEG}, wOff + 0.003, 0.0042);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "trenchcoat",
    .slot = "top",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Trench coat",
    .about = "A belted double-breasted coat to the knee with wide lapels, shoulder straps, a storm flap across the back and a buckled belt: an officer of the old wars, a private eye, a reporter in the rain.",
    .walks = {"guard", "gentry", "learned", "rogue", "traveller", "townsfolk"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Gabardine", .color = "#b39a6c"}}, {"trim", {.label = "Collar, belt & straps", .color = "#a08858"}}, {"buttons", {.label = "Buttons & buckle", .color = "#4a3a28", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.006 - 0.06 * pow(near(th, FRONT, 0.55), 1.2)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.34 : 0.44, .flare = 0.16, .neck = neck, .O = O});
      const Fit &fit = coat.fit, &sl = coat.sl;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      turnCollar(c, "trim", O + 0.001, {.gap = 0.16, .leaf = 0.055, .point = 0.055, .roll = 0.014, .spread = 1.05});
      // lapped to the wearer's right: the edge, and two rows of three buttons
      const double edge = FRONT - 0.34, top = neck(edge) - 0.01 / L;
      ridge(c, "main", "torso", waist, top, edge, 0.04, [=](double, double th, double tt) { return fit(th, tt); }, 0.0028, 40);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.04, edge + 0.04}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.0028, .lip = 0}));
      for (const double s : {1, -1}) buttonRow(c, "buttons", waist + 0.05 / L, t.m("chest", 0.0), 3, FRONT + s * 0.24, O + 0.003, 0.0072, s + 4);
      // the belt, its buckle and its loose end
      band(c, "trim", "torso", t.m("waist", -0.05), t.m("waist", -0.012), O + 0.002, 0.004);
      rivets(c, "buttons", "torso", t.m("waist", -0.031), {FRONT - 0.06}, O + 0.0065, 0.013);
      piping(c, "trim", "torso", [&](double f) { return V2{t.m("waist", -0.031 - 0.09 * f * f), FRONT + 0.12 + 0.12 * sqrt(f)}; }, O + 0.0065, 0.0045, 8, 4);
      // straps on the shoulders, the cape over the back, a vent below it
      const double yoke = t.m("shoulder", -0.09);
      strokes(c, "ink", "torso", O + 0.0006, {{yoke, yoke, BACK - 1.1, BACK + 1.1}}, {.width = 0.002, .taper = false, .n = 14});
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.2, 0.95});
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.05);
        patch(c, "trim", tube, arm.m("shoulder", -0.02), arm.m("shoulder", 0.05), 70 * DEG, 110 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.003; }, 0.003, 4);
        rivets(c, "buttons", tube, arm.m("shoulder", -0.012), {90 * DEG}, sl(0, 0) + 0.0075, 0.0048);
        band(c, "trim", tube, w - 0.013 / AL, w + 0.013 / AL, sl(0, w) + 0.0006, 0.0028);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "cardigan",
    .slot = "top",
    .filed = filed("machine europe | modern"),
    .label = "Cardigan",
    .about = "A knitted jacket worn open over a shirt, ribbed down its two front edges, at the hem and the cuffs, with four buttons and two small pockets: a librarian, a grandfather, a teacher in a cold classroom.",
    .walks = {"townsfolk", "learned", "gentry"},
    .tags = {"outer", "open", "ease", "sleeves"},
    .channels = {{"main", {.label = "Knit", .color = "#8a4a3a", .kind = "knit"}}, {"trim", {.label = "Ribbing", .color = "#6f3a2e", .kind = "knit"}}, {"shirt", {.label = "Shirt", .color = "#eef0f2"}}, {"buttons", {.label = "Buttons", .color = "#3a2a1e", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.outer - 0.002, gap = 0.2;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips", -0.01), wrist = arm.m("wrist", -0.012);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = wrist, .sleeveOffset = O - 0.004, .collar = 0, .ease = ease, .rows = 26, .shirtFront = gap + 0.5});
      // the ribbed band up each front edge and round the back of the neck, the welt at the hem, the cuffs
      const double top = t.m("chest", 0.07);
      for (const double s : {1, -1}) ridge(c, "trim", "torso", hem, top, FRONT + s * (gap + 0.03), 0.045, [=](double, double th, double tt) { return fit(th, tt) + 0.0006; }, 0.0022, 30);
      band(c, "trim", "torso", hem, hem + 0.045 / L, O + 0.001, 0.003, {.theta = V2{FRONT + gap + 0.06, FRONT + TAU - gap - 0.06}, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0008 + 0.003 * sqrt(max(0, sin(PI * k))); }});
      cuffs(c, "trim", wrist, O - 0.0055, 0.04, 0.0045);
      buttonRow(c, "buttons", hem + 0.03 / L, t.m("waist", 0.03), c.ragged() ? 3 : 4, FRONT + gap + 0.03, [&](double a, double tt) { return fit(a, tt) + 0.0034; }, 0.0058, 9);
      if (!c.torn())
        for (const double s : {1, -1}) {
          const double th = FRONT + s * (gap + 0.4), p1 = t.m("belt", 0.03), p0 = t.m("belt", -0.04);
          patch(c, "main", "torso", p0, p1, th - 0.17, th + 0.17, [=](double, double a, double tt) { return fit(a, tt); }, 0.003, 4);
          strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0034; }, {{p1 - 0.012 / L, p1 - 0.012 / L, th - 0.16, th + 0.16}}, {.width = 0.0012, .taper = false, .n = 6});
        }
      strokes(c, "ink", "torso", fit, {{t.m("shoulder", -0.04), hem + 0.05 / L, BACK, BACK}}, {.width = 0.0012, .taper = false, .n = 14});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "dressinggown",
    .slot = "top",
    .filed = filed("steam machine europe | modern"),
    .label = "Dressing gown",
    .about = "A soft wrapped gown to the calf with a broad rolled collar in another colour, turned-back cuffs, two pockets and a cord knotted at the waist with its ends hanging: a late breakfast, a hotel corridor, a house on fire at three in the morning.",
    .walks = {"townsfolk", "gentry"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#4a2a3a", .kind = "felt"}}, {"trim", {.label = "Collar & cuffs", .color = "#c9a44a", .kind = "felt"}}, {"cord", {.label = "Cord", .color = "#c9a44a", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.004 - 0.11 * pow(near(th, FRONT, 0.5), 1.1)); };
      const auto [fit, shape, waist, sl] = longCoat(c, {.length = c.torn() ? 0.42 : 0.6, .flare = 0.14, .neck = neck, .O = O});
      // lapped to the wearer's right, and the roll of the collar from the nape down to where the fronts cross
      const double edge = FRONT - 0.2;
      ridge(c, "main", "torso", waist, neck(edge) - 0.01 / L, edge, 0.04, [fit = fit](double, double th, double tt) { return fit(th, tt); }, 0.0026, 30);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.04, edge + 0.04}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.0026, .lip = 0}));
      c.loft("trim", "torso", {.from = [=](double th) { return neck(th) - (0.04 + 0.03 * near(th, FRONT, 1.2)) / L; }, .to = [=](double th) { return neck(th) + 0.004 / L; }, .rows = 4, .cols = 48, .offset = [=](double k) { return O + 0.001 + 0.007 * pow(sin(PI * k), 0.6); }});
      // the cord, its knot and its two ends
      const double cy = t.m("waist", -0.03);
      piping(c, "cord", t, [&](double f) { return V2{cy, f * TAU}; }, O + 0.003, 0.0045, 36, 5);
      rivets(c, "cord", "torso", cy, {FRONT - 0.1}, O + 0.006, 0.011);
      if (!c.torn())
        for (const double s : {0, 1}) piping(c, "cord", t, [&](double f) { return V2{cy - (0.02 + (0.15 - 0.03 * s) * f) / L, FRONT - 0.1 + (s ? 0.12 : -0.06) * sqrt(f)}; }, O + 0.0065, 0.004, 8, 4);
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 0.75, p1 = t.m("belt", 0.0), p0 = t.m("belt", -0.085);
        patch(c, "main", "torso", p0, p1, th - 0.2, th + 0.2, [fit = fit](double, double a, double tt) { return fit(a, tt) + 0.004; }, 0.003, 4);
        strokes(c, "ink", "torso", [&fit = fit](double a, double tt) { return fit(a, tt) + 0.0074; }, {{p1 - 0.012 / L, p1 - 0.012 / L, th - 0.19, th + 0.19}}, {.width = 0.0012, .taper = false, .n = 6});
      }
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.2, 0.95});
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      const double wrist = arm.m("wrist", -0.012), cuffOff = sl(0, arm.m("wrist", -0.04)) + 0.0006;
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), wrist - 0.07 / AL, wrist + 0.003 / AL, cuffOff, 0.004); });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "eveninggown",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Evening gown",
    .about = "A long close gown on two narrow straps, cut low at the back, falling straight from the hip to the floor and open up one side to above the knee, a line of beading at the neck: an opera, an embassy, a table at which too much is being wagered.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", {.label = "Satin", .color = "#7a1f2e"}}, {"trim", {.label = "Beading", .color = "#d9c27a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.0005;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.02);
      const StrapLine line = strapLine(c, 0.12, 0.085, 0.16);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      edging(c, "trim", line, O + 0.0006, 0.0024);
      bustLines(c, "ink", fit);
      torsoStrokes(c, "ink", fit, {{waist + 0.02 / L, t.m("chest", 0.05), 0.36, 0.58}}, {.width = 0.0016, .taper = false, .bow = -0.004});
      // close over the hip and straight to the floor, open up the left side
      const double slit = 0.62, a0 = slit - 0.16 + TAU;
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.torn() ? 0.3 : 0.03, .offset = O, .flare = 0.06, .pleats = 0, .theta = V2{slit + 0.16, a0}, .hemFn = [&c](double th) { return -(c.ragged() ? 0.02 * abs(sin(th * 5)) : 0); }, .cols = 52});
      skirt(c, "main", shape);
      // above the slit it is whole
      skirt(c, "main", shape.with({.theta = V2{a0 - 0.02, slit + 0.18 + TAU}, .cols = 6, .range = V2{0, 0.42}, .lip = 0}));
      skirtLines(c, "ink", shape, {slit + 0.17, a0 - 0.01}, {0.42, 1}, 0.012);
      skirtLines(c, "ink", shape, {FRONT, FRONT + 1.4, BACK - 0.5, BACK + 0.6}, {0.3, 0.9});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.01)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "pencilskirt",
    .slot = "bottom",
    .filed = filed("machine europe | modern"),
    .label = "Pencil skirt",
    .about = "A narrow skirt from the waist to just below the knee, close over the hip, with a waistband, two darts and a short vent at the back of the hem: an office, a courtroom, a newsroom.",
    .walks = {"townsfolk", "learned", "gentry"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Cloth", .color = "#2c3344", .kind = "felt"}}, {"band", {.label = "Waistband", .color = "#232a38", .kind = "felt"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.bottom + 0.001;
      underBriefs(c, "main");
      const double top = t.m("belt", 0.05);
      const SkirtOpts shape = hipLength({.top = t.sOf(top), .hem = c.d.hipY - c.d.legU - (c.torn() ? -0.1 : 0.05), .offset = O, .flare = -0.12, .pleats = 0, .hemFn = [&c](double th) { return -(c.ragged() ? 0.015 * abs(sin(th * 5)) : 0); }, .cols = 48});
      skirt(c, "main", shape);
      band(c, "band", "torso", top - 0.03 / L, top + 0.004 / L, O + 0.001, 0.003);
      skirtLines(c, "ink", shape, {BACK}, {0.78, 1}, 0.012);
      skirtLines(c, "ink", shape, {FRONT - 0.5, FRONT + 0.5, BACK - 0.5, BACK + 0.5}, {0.02, 0.22});
      skirtLines(c, "ink", shape, {0, PI}, {0.05, 0.95});
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "chinos",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Chinos",
    .about = "Straight cotton twill trousers with slant pockets, belt loops and a button at the waist, a little short over the shoe: the trousers of anyone who is neither at work nor at a wedding.",
    .walks = {"townsfolk", "gentry", "learned", "labourer", "traveller", "performer"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Twill", .color = "#b9a37a"}}, {"buttons", {.label = "Button", .color = "#6a5a40", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom;
      const Tube& leg = c.t.legL;
      const double L = leg.length, TL = c.t.torso.length;
      const double top = seat(c, "main", B);
      const double end = chinosEnd(c), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.003);
      const Ease off = [=](double th, double t) { return B + 0.001 + 0.004 * smoothstep(0.08, 0.5, t / end) + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        ridge(c, "main", tube, leg.m("hip", 0.03), end, outer(sgn), 0.07, [=](double, double th, double t) { return off(th, t); }, 0.002, 26);
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
        if (!c.ragged()) strokes(c, "ink", tube, [&](double th, double t) { return off(th, t) + 0.0005; }, {{end - 0.03 / L, end - 0.03 / L, 0, TAU}}, {.width = 0.0012, .taper = false, .n = 16});
      });
      tailoring(c, "main", top, B, {.loops = true, .ink = "ink"});
      // slant pockets, and the button
      for (const double s : {1, -1}) piping(c, "ink", "torso", [&](double f) { return V2{top - 0.03 / TL - (0.1 * f) / TL, FRONT + s * (0.62 + 0.4 * f)}; }, B + 0.0006, 0.0018, 6);
      rivets(c, "buttons", "torso", top - 0.014 / TL, {FRONT}, B + 0.002, 0.0055);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(chinosEnd(c))); },
  });

  registerPart({
    .id = "steelhelmet",
    .slot = "hat",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Steel helmet",
    .about = "A shallow steel bowl with a wide brim all round, painted drab and held by a strap under the chin: a soldier in the trenches of the first great war, an air-raid warden in the second.",
    .walks = {"guard", "labourer"},
    .channels = {{"main", {.label = "Painted steel", .color = "#5d6547", .kind = "metal"}}, {"trim", {.label = "Rim", .color = "#454b35", .kind = "metal"}}, {"strap", {.label = "Chin strap", .color = "#6b4a30", .kind = "leather"}}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs;
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.03) + 0.006 * hs;
      dome(c, "main", line - 0.02, g, {}, 40, 16);
      // the brim: wider at the sides than fore and aft, a dent in it once it has seen service
      const auto out = [=, &c](double k, double th) {
        const double dent = c.ragged() && near(th, FRONT + 2.1, 0.5) > 0 ? 1 - 0.35 * near(th, FRONT + 2.1, 0.5) : 1;
        return g + 0.001 + (0.05 + 0.012 * abs(cos(th))) * hs * pow(1 - k, 1.15) * dent;
      };
      c.loft("main", "head", {.from = line - 0.085, .to = line - 0.012, .rows = 5, .cols = 40, .offset = out, .lipStart = 0.004});
      piping(c, "trim", "head", [&](double f) { return V2{line - 0.085, f * TAU}; }, [&](double th) { return out(0, th); }, 0.003 * hs, 40, 4);
      piping(c, "strap", "head", [&](double f) { return V2{lerp(line - 0.04, 0.03, sin(PI * f)), FRONT + lerp(-72, 72, f) * DEG}; }, 0.003 * hs, 0.0024, 16, 3);
    },
  });

  registerPart({
    .id = "pothelmet",
    .slot = "hat",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Covered steel helmet",
    .about = "A deep steel pot down to the ears with a short rolled rim, under a cloth cover held by a band round it, its chin strap left to hang at one side: a soldier of the middle and the later years of the last century.",
    .walks = {"guard", "labourer"},
    .channels = {{"main", {.label = "Cover", .color = "#5d6547", .kind = "cloth"}}, {"trim", {.label = "Band", .color = "#3a3f31", .kind = "rubber"}}, {"steel", {.label = "Rim", .color = "#454b35", .kind = "metal"}}, {"strap", {.label = "Chin strap", .color = "#6b5a3a", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs;
      const double line = lineOf(c), deep = line - 0.22;
      // down to the ears at the sides and the back, cut up over the brow so that the eyes look out under it
      const auto low = [=](double th) { return deep + 0.15 * near(th, FRONT, 1.25); };
      const double g = gapOf(c, deep) + 0.008 * hs;
      // the pot: fuller than the head is, with the cover's slack in a few shallow folds
      const auto out = [=](double k, double th) { return g + (0.007 * pow(1 - k, 1.6) + 0.0018 * sin(th * 7 + 1) * sin(PI * k)) * hs; };
      dome(c, "main", low, out, {}, 40, 20);
      piping(c, "steel", "head", [&](double f) { return V2{low(f * TAU), f * TAU}; }, [&](double th) { return out(0, th) + 0.001 * hs; }, 0.0042 * hs, 40, 4);
      // the band that holds the cover (slipped at the back of a ragged one)
      const auto bandAt = [&](double th) { return line - 0.02 - (c.ragged() ? 0.03 * near(th, BACK, 0.9) : 0); };
      piping(c, "trim", "head", [&](double f) { return V2{bandAt(f * TAU), f * TAU}; }, [&](double th) { return out((bandAt(th) - low(th)) / (1 - low(th)), th) + 0.0006 * hs; }, 0.0046 * hs, 40, 4);
      // the chin strap, undone: hooked up over the rim at one side (lost from a torn one)
      if (!c.torn()) piping(c, "strap", "head", [&](double f) { return V2{low(FRONT + 1.5) + 0.004 + 0.05 * sin(PI * f), FRONT + lerp(60, 115, f) * DEG}; }, [&](double th) { return out(0.1, th) + 0.003 * hs; }, 0.0026 * hs, 8, 3);
    },
  });

  registerPart({
    .id = "dinnerjacket",
    .slot = "top",
    .filed = filed("machine europe | modern"),
    .label = "Dinner jacket",
    .about = "A black evening jacket with a broad shawl collar faced in satin and a single button, over a white shirt front closed with dark studs and a pleated sash round the waist: a casino, an opera, a head waiter, a spy at a party.",
    .walks = {"gentry", "performer", "townsfolk"},
    .tags = {"outer", "open", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#1b1c20", .kind = "felt"}}, {"trim", {.label = "Satin facings", .color = "#30323b", .kind = "cloth"}}, {"shirt", {.label = "Shirt", .color = "#f1f1ee"}}, {"sash", {.label = "Waist sash", .color = "#30323b"}}, {"buttons", {.label = "Button & studs", .color = "#111214", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, gap = 0.26;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips", -0.015), waist = t.m("waist", 0.0);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = arm.m("wrist", -0.01), .sleeveOffset = O - 0.004, .collar = 0, .ease = ease, .rows = 26, .shirtFront = gap + 0.5});
      // the shawl collar: one unbroken roll from the nape down to the button
      turnCollar(c, "trim", O + 0.001, {.gap = gap + 0.02, .leaf = 0.06, .point = 0.0, .roll = 0.015, .spread = 1.0});
      rivets(c, "buttons", "torso", waist, {FRONT + gap + 0.045}, [&](double a, double tt) { return fit(a, tt) + 0.003; }, 0.0075);
      // the sash across the shirt between the fronts, in three pleats, and the studs above it
      c.loft("sash", "torso", {.from = waist - 0.045 / L, .to = waist + 0.03 / L, .cols = 14, .steps = 6, .theta = V2{FRONT - gap - 0.14, FRONT + gap + 0.14}, .offset = [=](double k) { return O - 0.004 + 0.0012 * abs(sin(PI * 3 * k)); }});
      for (const double k : {1, 2}) strokes(c, "ink", "torso", O - 0.0028, {{waist + (-0.045 + 0.025 * k) / L, waist + (-0.045 + 0.025 * k) / L, FRONT - gap, FRONT + gap}}, {.width = 0.0012, .taper = false, .n = 8});
      if (!c.torn())
        for (int i = 0; i < 3; i++) rivets(c, "buttons", "torso", t.m("chest", 0.03 - 0.05 * i), {FRONT}, O - 0.003, 0.0042);
      // a satin band at each cuff, a breast pocket line and the seam down the back
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), arm.m("wrist", -0.01) - 0.035 / AL, arm.m("wrist", -0.01) - 0.004 / AL, O - 0.003, 0.0012); });
      const double bp = t.m("chest", 0.01);
      strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0006; }, {{bp, bp, FRONT + gap + 0.24, FRONT + gap + 0.5}}, {.width = 0.0016, .taper = false, .n = 6});
      strokes(c, "ink", "torso", fit, {{t.m("shoulder", -0.04), hem + 0.01 / L, BACK, BACK}}, {.width = 0.0014, .taper = false, .n = 14});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "pyjamas",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Pyjama jacket",
    .about = "A loose striped sleeping jacket with a flat notched collar, four buttons, a breast pocket and piped edges, worn outside the trousers: bedtime, a sickroom, a doorstep at midnight.",
    .walks = {"townsfolk", "gentry"},
    .tags = {"ease", "longsleeve"},
    .channels = pyjama({{"buttons", {.label = "Buttons", .color = "#eef0f2", .kind = "plastic"}}, {"ink", INK}}),
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.003;
      const Ease ease = torsoEase(c);
      // cut straight from the chest: it does not follow the waist in
      const Fit fit = [=, s0 = t.m("chest", -0.02), s1 = t.m("waist", 0.02)](double th, double tt) { return O + ease(th, tt) + 0.009 * smoothstep(s0, s1, tt); };
      const Line neck = vneck(c, 0.085, 0.5);
      const double hem = t.m("hips", 0.0), edge = FRONT + 0.035;
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      turnCollar(c, "main", O + 0.001, {.gap = 0.13, .leaf = 0.04, .point = 0.034, .roll = 0.008, .spread = 1.0});
      for (int i = 0; i < 18; i++) {
        // the stripes: to the shoulder at the front and the back, to under the arm at the sides
        const double th = ((i + 0.5) / 18) * TAU;
        const bool side = abs(cos(th)) > 0.75;
        const double t0 = hem + 0.012 / L, t1 = side ? t.m("chest", -0.05) : neck(th) - 0.012 / L;
        c.loft("stripe", "torso", {.from = [=] { return t0; }, .to = [=] { return t1; }, .rows = 14, .cols = 2, .theta = V2{th - 0.045, th + 0.045}, .offset = [=](double, double a, double tt) { return fit(a, tt) + 0.0007; }});
      }
      piping(c, "trim", "torso", [&](double f) { return V2{lerp(hem + 0.008 / L, neck(edge) - 0.004 / L, f), edge}; }, [&](double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0028, 14, 4);
      piping(c, "trim", "torso", [&](double f) { return V2{hem + 0.008 / L, f * TAU}; }, [&](double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0028, 40, 4);
      buttonRow(c, "buttons", hem + 0.06 / L, neck(FRONT) - 0.03 / L, 4, FRONT, [&](double a, double tt) { return fit(a, tt) + 0.002; }, 0.0055, 3);
      if (!c.torn()) {
        const double th = FRONT + 0.55, p1 = t.m("chest", 0.0), p0 = t.m("chest", -0.085);
        patch(c, "main", "torso", p0, p1, th - 0.15, th + 0.15, [=](double, double a, double tt) { return fit(a, tt); }, 0.003, 4);
        strokes(c, "trim", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0034; }, {{p1 - 0.008 / L, p1 - 0.008 / L, th - 0.14, th + 0.14}}, {.width = 0.003, .taper = false, .n = 6});
      }
      const double wrist = arm.m("wrist", -0.015);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.003, .slack = 0.012, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        for (int i = 0; i < 5; i++) {
          const double th = (i + 0.5) * (TAU / 5);
          c.loft("stripe", tube, {.from = arm.m("bicep", -0.05), .to = wrist - 0.04 / AL, .rows = 14, .cols = 2, .theta = V2{th - 0.13, th + 0.13}, .offset = [=](double, double a, double tt) { return sl(a, tt) + 0.0007; }});
        }
        piping(c, "trim", tube, [&](double f) { return V2{wrist - 0.028 / AL, f * TAU}; }, [&](double th, double tt) { return sl(th, tt) + 0.0008; }, 0.0028, 16, 4);
      });
      bodyLines(c, "ink", fit, hem + 0.014 / L);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.07)), armCover(c.t.armL.m("wrist", -0.015))); },
  });

  registerPart({
    .id = "pyjamabottoms",
    .slot = "bottom",
    .filed = filed("modern"),
    .label = "Pyjama trousers",
    .about = "Loose striped sleeping trousers on a drawstring, straight in the leg to the ankle with a piped hem: the other half of the pyjama jacket.",
    .walks = {"townsfolk", "gentry"},
    .tags = {"trousers", "full"},
    .channels = pyjama({{"ink", INK}}),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, LL = leg.length, TL = c.t.torso.length;
      const double top = seat(c, "main", B + 0.003), end = pyjamaEnd(c), knee = leg.m("knee");
      const Ease off = [=](double th, double t) { return B + 0.007 + 0.007 * smoothstep(0, knee, t) + 0.002 * sin(th * 3 + t * 9); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.005, finer(leg, knee, 28, 0.12), c.torn());
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("leg", side);
        for (int i = 0; i < 7; i++) {
          const double th = (i + 0.5) * (TAU / 7);
          c.loft("stripe", tube, {.from = leg.m("knee", -0.24), .to = end - 0.03 / LL, .rows = 16, .cols = 2, .theta = V2{th - 0.09, th + 0.09}, .offset = [=](double, double a, double t) { return off(a, t) + 0.0007; }});
        }
        if (!c.ragged()) piping(c, "trim", tube, [&](double f) { return V2{end - 0.02 / LL, f * TAU}; }, [&](double th, double t) { return off(th, t) + 0.0008; }, 0.0028, 18, 4);
      });
      band(c, "trim", "torso", top - 0.02 / TL, top + 0.002 / TL, B + 0.003, 0.003);
      for (const double s : {1, -1}) piping(c, "trim", "torso", [&](double f) { return V2{top - (0.016 + 0.07 * f) / TL, FRONT + s * (0.04 + 0.05 * f)}; }, B + 0.007, 0.0024, 5, 5);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(pyjamaEnd(c))); },
  });

  registerPart({
    .id = "swimsuit",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Swimsuit",
    .about = "A one-piece racing swimsuit, cut close round the leg and low under the arms and down the back, with narrow straps and a panel of a second colour down each side: a pool, a beach, a lifeguard off duty.",
    .walks = {"performer", "townsfolk", "traveller"},
    .frame = "feminine",
    .tags = {"lowneck", "fitted", "hips"},
    .channels = {{"main", {.label = "Fabric", .color = "#1f4f8a", .kind = "knit"}}, {"panel", {.label = "Side panels", .color = "#e04a3a", .kind = "knit"}}, {"trim", {.label = "Binding", .color = "#f1efe8"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &leg = c.t.legL;
      const double L = t.length, O = LAYER.under + (c.rig.bust ? 0.0014 : 0.0062);
      const StrapLine line = strapLine(c, 0.15, 0.085, c.torn() ? 0.1 : 0.17, 1, 0.03);
      const double low = t.m("belt", 0.0);
      seat(c, "main", O, 0);
      // cut close round the top of the thigh, a little higher at the hip, and bound: the seat alone would end in the crease wherever the two surfaces happen to meet
      if (!c.has("bottom"))
        c.sides([&](Side side, double sgn, SideBone) {
          const Line edge = [&leg, sgn](double th) { return leg.m("hip", 0.128 - 0.036 * max(0, sgn * cos(th))); };
          const Tube& tube = c.tube("leg", side);
          c.loft("main", tube, {.from = 0, .to = edge, .rows = 26, .cols = 40, .offset = O, .lipEnd = 0.004});
          c.loft("trim", tube, {.from = [edge, LL = leg.length](double th) { return edge(th) - 0.007 / LL; }, .to = edge, .cols = 40, .steps = 3, .offset = [=](double k) { return O + 0.0004 + 0.0012 * sin(PI * k); }});
        });
      bodice(c, "main", low, line, O);
      for (const double a : {TAU, PI}) c.loft("panel", "torso", {.from = [=] { return low + 0.004 / L; }, .to = [=](double th) { return line(th) - 0.012 / L; }, .rows = 18, .cols = 8, .theta = V2{a - 0.3, a + 0.3}, .offset = [=] { return O + 0.0008; }});
      collarTrim(c, "trim", line, O - 0.0008, 0.008);
      bustLines(c, "ink", [=] { return O; });
      strokes(c, "ink", "torso", O + 0.0004, {{low + 0.01 / L, t.m("chest", -0.06), FRONT, FRONT}}, {.width = 0.0012, .taper = false, .n = 10});
    },
    .covers = [](Ctx& c) { return List<Cover>{torsoCover(c, c.t.torso.m("belt", 0.0), c.t.torso.m("chest", -0.05)), seatCover(c, c.t.torso.m("belt"))}; },
  });

  registerPart({
    .id = "cassock",
    .slot = "top",
    .filed = filed("renaissance-machine europe | modern"),
    .label = "Cassock",
    .about = "A close black robe to the ankle, buttoned from the throat to the hem, with a standing collar that shows a square of white at the front, narrow sleeves and a broad sash tied at the left hip: a parish priest, a chaplain, a seminary.",
    .walks = {"learned", "townsfolk", "traveller"},
    .tags = {"outer", "skirted", "sleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#1d1d22", .kind = "felt"}}, {"collar", {.label = "Collar tab", .color = "#f1f1ee"}}, {"sash", {.label = "Sash", .color = "#2a2a33"}}, {"buttons", {.label = "Buttons", .color = "#3a3a44", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.006;
      const Fit fit = [=] { return O; };
      const Line neck = neckline(c, 0.0);
      const double waist = t.m("waist", -0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      // the collar: a band standing close round the neck, and the white of the inner collar in the notch at its front
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = [=](double th) { return neck(th) + 0.03 / L; }, .steps = 4, .theta = V2{FRONT + 0.16, FRONT + TAU - 0.16}, .offset = [=](double k) { return O - 0.001 - 0.004 * k; }, .lipEnd = 0.004});
      c.loft("collar", "torso", {.from = neck(FRONT) - 0.006 / L, .to = neck(FRONT) + 0.026 / L, .cols = 6, .steps = 3, .theta = V2{FRONT - 0.2, FRONT + 0.2}, .offset = [=](double k) { return O - 0.0025 - 0.004 * k; }});
      buttonRow(c, "buttons", waist + 0.03 / L, neck(FRONT) - 0.03 / L, c.ragged() ? 6 : 8, FRONT, O + 0.002, 0.0048, 5);
      strokes(c, "ink", "torso", fit, {{waist + 0.01 / L, neck(FRONT) - 0.01 / L, FRONT + 0.035, FRONT + 0.035}}, {.width = 0.0013, .taper = false, .n = 12});
      torsoStrokes(c, "ink", [&](double th, double tt) { return fit(th, tt) + 0.0004; }, {{t.m("chest", 0.07), t.m("chest", 0.03), 1.4, 0.85}});
      strokes(c, "ink", "torso", fit, {{waist + 0.02 / L, t.m("shoulder", -0.03), BACK, BACK}}, {.width = 0.0016, .taper = false});
      bustLines(c, "ink", fit);
      const HemFn rags = c.torn() ? HemFn([](double th) { return 0.05 * abs(sin(th * 2.5)); }) : HemFn();
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.22 : 0.07, .offset = O, .flare = 0.12, .pleats = 4, .pleatDepth = 0.014, .hemFn = rags, .rows = 16, .cols = 48, .bloom = 0.003, .clear = 0.034, .seat = 0.09};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {FRONT + 0.04, BACK, FRONT + 1.5, FRONT - 1.5}, {0.04, 0.96});
      // the buttons go on down the skirt
      for (int i = 0; i < 7; i++) skirtLines(c, "buttons", shape, {FRONT}, {0.06 + i * 0.13, 0.075 + i * 0.13}, 0.0048);
      // the sash, with its two ends hanging at the left hip
      const double sy = t.m("waist", -0.02);
      band(c, "sash", "torso", sy - 0.035 / L, sy + 0.03 / L, O + 0.0016, 0.003);
      if (!c.torn()) skirt(c, "sash", shape.with({.pleats = 0, .theta = V2{0.28, 0.6}, .cols = 4, .range = V2{0, 0.4}, .extra = 0.003, .lip = 0.002}));
      const double wrist = arm.m("wrist", -0.005);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.006, .slack = 0.008, .folds = 0.003});
      fittedSleeves(c, "main", wrist, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { rivets(c, "buttons", c.tube("arm", side), wrist - 0.03 / AL, {205 * DEG, 235 * DEG}, [&](double th, double tt) { return sl(th, tt) + 0.001; }, 0.004); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.005))); },
  });

  registerPart({
    .id = "teadress",
    .slot = "top",
    .filed = filed("machine europe | modern"),
    .label = "Tea dress",
    .about = "A light cotton dress with a small pale collar on a V neck, short sleeves with a turned cuff, buttons down the bodice to a narrow belt at the natural waist, and a skirt that flares to the middle of the calf: a kitchen, a queue at the grocer, a dance in the village hall, a railway platform in wartime.",
    .walks = {"townsfolk", "labourer", "gentry"},
    .frame = "feminine",
    .tags = {"skirted", "halfsleeves"},
    .channels = {{"main", {.label = "Cotton", .color = "#5f7f8f"}}, {"trim", {.label = "Collar, cuffs & belt", .color = "#efe8d8"}}, {"button", {.label = "Buttons & buckle", .color = "#d9d2c0", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001;
      const double waist = t.m("waist", -0.03);
      const Line neck = vneck(c, 0.085, 0.5);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      collarTrim(c, "trim", neck, O + 0.0006, 0.024);
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      const double v = neck(FRONT);
      if (!c.torn())
        for (int i = 0; i < 3; i++) rivets(c, "button", "torso", lerp(waist + 0.045 / L, v - 0.03 / L, i / 2.0), {FRONT}, O + 0.002, 0.0065);
      strokes(c, "ink", "torso", O + 0.0005, {{waist + 0.02 / L, v - 0.005 / L, FRONT, FRONT}}, {.width = 0.0014, .taper = false, .n = 8});
      band(c, "trim", "torso", waist - 0.012 / L, waist + 0.02 / L, O + 0.002, 0.003);
      if (!c.ragged()) rivets(c, "button", "torso", waist + 0.004 / L, {FRONT}, O + 0.006, 0.012);
      // the skirt: cut on the flare, to the calf
      const HemFn rags = c.ragged() ? HemFn([](double th) { return -0.03 * abs(sin(th * 3.5)); }) : HemFn();
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.52 : 0.4, .offset = O + 0.004, .flare = 0.2, .pleats = 10, .pleatDepth = 0.008, .hemFn = rags, .rows = 16, .cols = 48};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {FRONT - 0.7, FRONT + 0.7, BACK - 0.6, BACK + 0.6}, {0.1, 0.94});
      // short sleeves, the cuff turned back
      const double end = arm.m("elbow", -0.1);
      const Fit sl = fitted(c, O, {.tight = 0.004, .slack = 0.008});
      fittedSleeves(c, "main", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.022 / AL, end + 0.002 / AL, sl(0, end) + 0.002, 0.003); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("chest", 0.03)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", -0.1))); },
  });

  registerPart({
    .id = "flapperdress",
    .slot = "top",
    .filed = filed("machine europe"),
    .label = "Fringed dance dress",
    .about = "A straight sleeveless dress that hangs from two narrow straps past a waist it takes no notice of, with a sash low on the hips, bands of beading and a deep fringe at a hem above the knee: a dance floor, a cocktail, a back room with a band in it.",
    .walks = {"performer", "gentry", "townsfolk"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", {.label = "Silk", .color = "#1f3a4a"}}, {"trim", {.label = "Sash & beading", .color = "#c9a44a"}}, {"fringe", {.label = "Fringe", .color = "#16282f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.top, FULL = 0.022;
      const double waist = t.m("waist", -0.03);
      const StrapLine line = strapLine(c, 0.13, 0.075, c.torn() ? 0.06 : 0.11);
      // a tube from the breast down: it does not go in at the waist
      const Fit fit = [=, s0 = t.m("chest", -0.03), s1 = t.m("waist", 0.05)](double, double tt) { return O + FULL * smoothstep(s0, s1, tt); };
      underBriefs(c, "main");
      bodice(c, "main", waist, line, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", line, O - 0.0006, 0.007);
      if (!c.ragged()) strokes(c, "trim", "torso", [&](double th, double tt) { return fit(th, tt) + 0.0006; }, {{t.m("chest", -0.08), t.m("chest", -0.08), FRONT - 0.9, FRONT + 0.9}, {t.m("chest", -0.1), t.m("chest", -0.1), FRONT - 0.8, FRONT + 0.8}}, {.width = 0.003, .taper = false, .n = 16});
      const SkirtOpts shape{.top = t.sOf(t.m("waist", 0.03)), .hem = 0.56, .offset = O + FULL + 0.005, .flare = 0.01, .pleats = 0, .rows = 24, .cols = 48, .lip = 0, .bloom = 0, .split = 0.07};
      // the fringe is cut in points, and hangs from under the hem
      skirt(c, "fringe", shape.with({.hem = shape.hem - 0.035, .offset = shape.offset - 0.0015, .hemFn = HemFn([&c](double th) { return (c.ragged() ? 0.02 : 0.05) * zig(th, 0, TAU, 48); }), .lip = 0}));
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.3, 0.42}, .extra = 0.006, .lip = 0.003}));
      if (!c.ragged())
        for (const V2& r : {V2{0.8, 0.83}, V2{0.9, 0.93}}) skirt(c, "trim", shape.with({.range = r, .extra = 0.0014, .lip = 0}));
      if (!c.torn()) skirt(c, "trim", shape.with({.theta = V2{0.2, 0.5}, .cols = 4, .range = V2{0.4, 0.72}, .extra = 0.007, .lip = 0.002}));
      skirtLines(c, "ink", shape, {FRONT - 0.9, FRONT + 0.9, BACK}, {0.45, 0.78});
      bustLines(c, "ink", [=] { return O; }, {.under = false});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("chest", -0.03)), underBriefsCovers(c)); },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_casual() { parts::bring(); } }
