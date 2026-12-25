#include "../anim/pose.h"
#include "../core/prims.h"
#include "boots.h"
#include "bottoms.h"
#include "gear.h"
#include "glasses.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"
#include "types.h"
#include "util.h"

/**
 * What is worn to play, to train and to fight by rules: kit that says which side somebody is on. The shorts, the
 * track pants, the vest top and the shoes they go with are older parts (`shorts`, `joggers`, `tank`, `sneakers`).
 */
namespace fx::parts {

using anim::curve, anim::Curve;
using gear::on, gear::strap;
using hats::gapOf;
using tops::Fit;
namespace G = glasses;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0};

/** `[one, ...more]`. */
List<Cover> all(const Cover& one, const List<Cover>& more) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}
/** `{ ...a, ...b }`. */
Named<ChannelDef> both(Named<ChannelDef> a, const Named<ChannelDef>& b) { return a.take(b); }

/** The gap of what lies on a garment of this fit, `more` over it: for a piece of its own, and for a line along it. */
Off along(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
Over over(const Fit& fit, double more = 0) { return [=](double th, double tt) { return fit(th, tt) + more; }; }

// ---- where the legs of each end ------------------------------------------------------

double giEnd(Ctx& c) { return c.t.legL.m("ankle", -0.09); }
double runEnd(Ctx& c) { return c.t.legL.m("hip", TRUNK + 0.05); }
double hoopEnd(Ctx& c) { return c.t.legL.m("knee", -0.035); }
double tightsEnd(Ctx& c) { return c.t.legL.m("ankle", -0.015); }
double cycleEnd(Ctx& c) { return c.t.legL.m("knee", -0.075); }

void bringPitch() {
  registerPart({
    .id = "tracktop",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Track jacket",
    .about = "A zipped jersey jacket with a stand collar, a band of the second colour across the chest and two round each arm, ribbed at the hem and the wrists: a warm-up, a touchline, a walk to the shop.",
    .walks = {"townsfolk", "performer", "traveller", "rogue", "labourer"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Jersey", .color = "#27457a", .kind = "knit"}}, {"stripe", {.label = "Bands", .color = "#e9e6df", .kind = "knit"}}, {"trim", {.label = "Ribbing", .color = "#1d3359", .kind = "knit"}}, {"zip", {.label = "Zip", .color = "#c9ccd0", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.003;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const double hem = t.m("hips", 0.035);
      const Line neck = [&t](double th) { return t.m("neckBase", 0.002 - 0.014 * near(th, FRONT, 0.5)); };
      bodice(c, "main", hem, neck, along(fit));
      band(c, "trim", "torso", hem, hem + 0.045 / L, O, 0.004, {.offset = [=](double k, double th, double tt) { return fit(th, tt) - 0.001 + 0.004 * sqrt(max(0, sin(PI * k))); }});
      // the band across the chest and the back, broken by the zip
      const double c0 = t.m("chest", 0.0), c1 = c0 + 0.05 / L;
      if (!c.torn()) band(c, "stripe", "torso", c0, c1, O, 0.001, {.steps = 3, .offset = along(fit, 0.0012)});
      // a stand collar, open a finger at the throat
      c.loft("trim", "torso", {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = t.m("neckBase", 0.045), .steps = 5, .theta = V2{FRONT + 0.09, FRONT + TAU - 0.09}, .offset = [=](double k) { return O - 0.002 + 0.004 * pow(sin(PI * min(1, k * 1.05)), 0.6); }, .lipEnd = 0.005});
      const double z1 = neck(FRONT) - 0.002 / L;
      ridge(c, "main", "torso", hem, z1, FRONT, 0.06, along(fit, 0.0012), 0.002, 70);
      strokes(c, "zip", "torso", over(fit, 0.0036), {{hem + 0.004 / L, z1, FRONT, FRONT}}, {.width = 0.003, .taper = false, .n = 40});
      for (const double s : {1, -1}) piping(c, "ink", "torso", [&](double f) { return V2{t.m("belt", 0.03) + (0.08 * (f - 0.5)) / L, FRONT + s * (0.6 + 0.14 * f)}; }, over(fit, 0.0006), 0.0018, 6, 4);
      bodyLines(c, "ink", fit, hem + 0.045 / L, {.front = 0});
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.004, .slack = 0.006, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "trim", wrist, sl(0, wrist) - 0.001, 0.04, 0.004);
      c.sides([&](Side side, double sgn, SideBone) {
        if (c.torn() && sgn < 0) return;
        const Tube& tube = c.tube("arm", side);
        const double b = arm.m("bicep", -0.02);
        for (const double k : {0, 1}) band(c, "stripe", tube, b + (k * 0.03) / AL, b + (k * 0.03 + 0.018) / AL, 0, 0, {.steps = 2, .offset = along(sl, 0.0012)});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "jersey",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Team shirt",
    .about = "A short-sleeved football shirt in broad upright stripes of two colours, with a ribbed round collar and sleeve ends: a team, a terrace of supporters, a kick-about in the park.",
    .walks = {"townsfolk", "performer", "labourer", "traveller"},
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "Shirt", .color = "#c2302c", .kind = "knit"}}, {"stripe", {.label = "Stripes", .color = "#f1efe8", .kind = "knit"}}, {"trim", {.label = "Collar & sleeve ends", .color = "#1f2328", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + 0.001 + ease(th, tt); };
      const Line neck = neckline(c, -0.004);
      const double hem = t.m("hips", 0.02);
      bodice(c, "main", hem, neck, along(fit));
      band(c, "main", "torso", hem, hem + 0.02 / L, O + 0.0015, 0.002);
      // stripes on the chest and the back, not under the arms where the sleeves join (one of them gone from a torn one)
      for (const int k : {0, 1, 3, 4, 5, 7}) {
        if (c.torn() && k == 1) continue;
        const double th = FRONT + (k * TAU) / 8;
        bodice(c, "stripe", hem + 0.021 / L, [=](double a) { return neck(a) - 0.004 / L; }, along(fit, 0.0013), V2{th - 0.19, th + 0.19}, 40, 12);
      }
      collarTrim(c, "trim", neck, O + 0.0015, 0.016);
      bodyLines(c, "ink", fit, hem);
      const double end = c.t.armL.m("bicep", 0.035);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", end, sl(0, end) + 0.0006, 0.02, 0.0026);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("bicep", 0.035))); },
  });
}

void bringMat() {
  registerPart({
    .id = "gi",
    .slot = "top",
    .filed = filed("steam machine eastasia | modern scifi"),
    .label = "Training jacket",
    .about = "A heavy cotton jacket for the mat: crossed left over right with a thick stitched lapel, short wide sleeves, a skirt to the top of the thigh, and a coloured belt knotted in front that says how far its wearer has come.",
    .walks = {"performer", "learned", "townsfolk", "guard"},
    .tags = {"outer", "skirted", "sleeves"},
    .channels = {{"main", {.label = "Cotton", .color = "#eeeade", .kind = "cloth"}}, {"under", {.label = "Vest beneath", .color = "#d9d4c4", .kind = "knit"}}, {"belt", {.label = "Belt", .color = "#23262b", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.035);
      const Line neck = vneck(c, 0.15, 0.5), inner = vneck(c, 0.07, 0.42);
      bodice(c, "under", neck(FRONT) - 0.03 / L, inner, O - 0.007, V2{FRONT - 0.5, FRONT + 0.5}, 12, 12);
      bodice(c, "main", waist, neck, O, {}, 30);
      // the lapel: a thick band round the neck, on down across the body to the belt
      collarTrim(c, "main", neck, O + 0.001, 0.03);
      const double wrap = FRONT + 0.55, v0 = neck(FRONT) - 0.012 / L;
      piping(c, "main", "torso", [&](double f) { return V2{v0 + (waist + 0.02 / L - v0) * f, FRONT + 0.02 + (wrap - FRONT - 0.02) * f}; }, O + 0.001, 0.0075, 10, 6);
      for (const double d : {-0.006, 0.006}) strokes(c, "ink", "torso", O + 0.0062, {{v0, waist + 0.03 / L, FRONT + 0.02 + d / 0.15, wrap + d / 0.15}}, {.width = 0.0012, .taper = false, .n = 12});
      strokes(c, "ink", "torso", fit, {{waist + 0.03 / L, t.m("shoulder", -0.02), BACK, BACK}}, {.width = 0.0018, .taper = false});
      strokes(c, "ink", "torso", fit, {{t.m("waist", 0.1), t.m("waist", 0.04), FRONT - 0.9, FRONT - 0.3}, {t.m("chest", 0.06), t.m("chest", 0.02), BACK - 0.9, BACK - 0.4}}, {.width = 0.0026});
      // the skirt, slit at the sides, its hem stitched twice
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.13, .offset = O, .flare = 0.04, .pleats = 5, .pleatDepth = 0.005, .rows = 14, .cols = 44, .stiff = 0.2, .bloom = 0.01});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {0, PI}, {5 / 14.0, 1}, 0.004);
      if (!c.ragged()) skirtLines(c, "ink", shape, {FRONT - 0.7, FRONT + 0.2, BACK - 0.5, BACK + 0.5}, {12 / 14.0, 12.4 / 14}, 0.0012);
      // the belt, wound twice and knotted, its two ends hanging
      const double b0 = t.m("waist", -0.05), b1 = t.m("waist", -0.012), bm = (b0 + b1) / 2;
      band(c, "belt", "torso", b0, b1, O + 0.001, 0.005);
      rings(c, "ink", "torso", {bm}, O + 0.0064, 0.0012);
      rivets(c, "belt", "torso", bm, {FRONT}, O + 0.009, 0.015);
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        piping(c, "belt", "torso", [&](double f) { return V2{bm - (0.006 + 0.1 * f) / L, FRONT + s * (0.03 + 0.2 * f)}; }, O + 0.011, 0.0065, 5, 5);
      }
      // short wide sleeves, to the middle of the forearm
      const double end = arm.m("wrist", -0.09), b = arm.m("shoulder", 0.07);
      const Fit wide = [=](double th, double tt) { return O - 0.006 + 0.016 * pow(smoothstep(b, end, tt), 0.7) + 0.012 * smoothstep(b, end, tt) * near(th, 250 * DEG, 1.3); };
      fittedSleeves(c, "main", end, wide, {.lip = 0.007, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        strokes(c, "ink", tube, wide, {{arm.m("shoulder", 0.016), arm.m("shoulder", 0.016), 0, TAU}}, {.width = 0.002, .taper = false, .n = 16});
        if (!c.ragged()) strokes(c, "ink", tube, over(wide, 0.0004), {{end - 0.03 / AL, end - 0.03 / AL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 16});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.11)), armCover(c.t.armL.m("wrist", -0.09))); },
  });

  registerPart({
    .id = "gipants",
    .slot = "bottom",
    .filed = filed("steam machine eastasia | modern scifi"),
    .label = "Training trousers",
    .about = "Wide straight cotton trousers on a drawstring, ending above the ankle so nothing catches a foot, with a doubled patch over each knee: worn under the training jacket, or alone with bare feet.",
    .walks = {"performer", "learned", "townsfolk", "guard", "labourer"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Cotton", .color = "#eeeade", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom, L = leg.length, TL = c.t.torso.length;
      const double top = seat(c, "main", B);
      const double end = giEnd(c), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.003);
      const Ease off = [=](double th, double t) { return B + 0.002 + 0.013 * smoothstep(0.05, 0.6, t / end) + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.008, finer(leg, knee, 26, 0.14), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
        // the knee patch: its stitching above and below the knee, on the front
        if (!c.ragged())
          for (const double d : {-0.085, 0.075}) strokes(c, "ink", tube, over(off, 0.0005), {{knee + d / L, knee + d / L, FRONT - 1.1, FRONT + 1.1}}, {.width = 0.0012, .taper = false, .n = 12});
        strokes(c, "ink", tube, over(off, 0.0005), {{end - 0.025 / L, end - 0.025 / L, 0, TAU}}, {.width = 0.0012, .taper = false, .n = 16});
      });
      band(c, "main", "torso", top - 0.03 / TL, top + 0.002 / TL, B, 0.003);
      for (const double s : {1, -1}) piping(c, "main", "torso", [&](double f) { return V2{top - (0.016 + 0.07 * f) / TL, FRONT + s * (0.04 + 0.06 * f)}; }, B + 0.004, 0.0028, 5, 5);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(giEnd(c))); },
  });
}

void bringTrack() {
  registerPart({
    .id = "singlet",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Running vest",
    .about = "A light vest cut away from the shoulders, with a panel of a second colour down each side and a blank bib across the chest: a race, a training run, a hot day.",
    .walks = {"performer", "townsfolk", "traveller"},
    .tags = {"lowneck", "fitted"},
    .channels = {{"main", {.label = "Fabric", .color = "#e8b23a", .kind = "knit"}}, {"panel", {.label = "Side panels", .color = "#27457a", .kind = "knit"}}, {"trim", {.label = "Binding", .color = "#1d3359"}}, {"bib", {.label = "Bib", .color = "#f1efe8", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const StrapLine line = strapLine(c, 0.14, 0.07, 0.04);
      const double hem = t.m("hips", 0.03);
      // light cloth that hangs off the chest and stands a little clear at the hem
      const Fit fit = [=, s0 = t.m("belt", 0.0), s1 = t.m("belt", 0.09)](double, double tt) { return O + 0.0045 * (1 - smoothstep(s0, s1, tt)); };
      bodice(c, "main", hem, line, along(fit));
      // (under the binding, however steep that is)
      for (const double a : {TAU, PI}) c.loft("panel", "torso", {.from = [=] { return hem + 0.004 / L; }, .to = [=](double th) { return min(line(th - 0.07), line(th), line(th + 0.07)) - 0.012 / L; }, .rows = 20, .cols = 16, .theta = V2{a - 0.36, a + 0.36}, .offset = along(fit, 0.0009)});
      collarTrim(c, "trim", line, O, 0.011);
      band(c, "trim", "torso", hem, hem + 0.012 / L, O + 0.005, 0.002);
      // the bib: a blank sheet with two bars where a number would be, gone when the vest is torn
      const double b0 = t.m("ribs", 0.005), b1 = t.m("chest", 0.0);
      if (!c.torn()) {
        c.loft("bib", "torso", {.from = [=] { return b0; }, .to = [=] { return b1; }, .rows = 8, .cols = 14, .theta = V2{FRONT - 0.5, FRONT + 0.5}, .offset = along(fit, 0.0018), .lipStart = 0.001, .lipEnd = 0.001});
        for (const double k : {0.36, 0.64}) strokes(c, "ink", "torso", over(fit, 0.0026), {{b0 + (b1 - b0) * k, b0 + (b1 - b0) * k, FRONT - 0.3, FRONT + 0.3}}, {.width = 0.0035, .taper = false, .n = 10});
      }
      bodyLines(c, "ink", fit, hem + 0.012 / L, {.armpit = false, .seam = line(0) - 0.012 / L});
    },
    .covers = [](Ctx& c) { return List<Cover>{torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("chest", -0.03))}; },
  });

  registerPart({
    .id = "runshorts",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Running shorts",
    .about = "Very short light shorts, loose at the hem and cut up at the outside of each leg, bound in a second colour: a track, a road, a beach.",
    .walks = {"performer", "townsfolk", "traveller"},
    .tags = {"trousers", "short"},
    .channels = {{"main", {.label = "Fabric", .color = "#27457a"}}, {"trim", {.label = "Binding & waistband", .color = "#e8b23a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom, L = leg.length;
      const double top = seat(c, "main", B);
      const double end = runEnd(c);
      const Ease off = [=](double, double t) { return B + 0.012 * pow(t / end, 2); };
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        // the notch at the side that lets the thigh through
        const Line cut = [=](double th) { return end - (0.05 / L) * near(th, o, 0.5); };
        c.loft("main", tube, {.from = 0, .to = cut, .rows = 14, .offset = along(off), .lipEnd = 0.005});
        piping(c, "trim", tube, [&](double k) { return V2{cut(k * TAU) - 0.004 / L, k * TAU}; }, over(off, 0.0012), 0.003, 32, 4);
        if (!c.ragged()) strokes(c, "ink", tube, over(off, 0.0006), {{leg.m("hip", 0.03), end - 0.06 / L, o, o}}, {.width = 0.0013, .taper = false, .n = 8});
      });
      band(c, "trim", "torso", top - 0.03, top + 0.002, B, 0.0035);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("hip", TRUNK))); },
  });
}

void bringCourt() {
  registerPart({
    .id = "hoopvest",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Court vest",
    .about = "A loose sleeveless vest for the court, cut deep under the arms and long over the hips, with a broad band of a second colour across the chest, a stripe down each side and thick binding at the neck and the armholes: a team, a street game, a summer.",
    .walks = {"performer", "townsfolk", "traveller", "rogue"},
    .tags = {"lowneck", "ease"},
    .channels = {{"main", {.label = "Mesh", .color = "#7a2f8a", .kind = "knit"}}, {"panel", {.label = "Chest band & side stripes", .color = "#f1c232", .kind = "knit"}}, {"trim", {.label = "Binding", .color = "#f1efe8", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.001;
      const StrapLine line = strapLine(c, 0.15, 0.065, 0.03, 0.85);
      const double hem = t.m("hips", 0.005);
      // heavy mesh that hangs straight from the chest, clear of the waist, and swings out a little at the hem
      const Fit fit = [=, s0 = t.m("belt", 0.02), s1 = t.m("ribs", 0.03), belt = t.m("belt", 0)](double th, double tt) { return O + 0.009 * (1 - smoothstep(s0, s1, tt)) * (0.75 + 0.25 * sin(th * 4 + 0.6)) + 0.003 * (1 - smoothstep(hem, belt, tt)); };
      bodice(c, "main", hem, line, along(fit));
      for (const double a : {TAU, PI}) c.loft("panel", "torso", {.from = [=] { return hem + 0.004 / L; }, .to = [=](double th) { return line(th) - 0.016 / L; }, .rows = 20, .cols = 6, .theta = V2{a - 0.16, a + 0.16}, .offset = along(fit, 0.0009)});
      // the band across the chest (not round the back, where a name would go; torn off with the rest of the front)
      const double b0 = t.m("ribs", 0.03), b1 = b0 + 0.075 / L;
      if (!c.torn()) {
        c.loft("panel", "torso", {.from = [=] { return b0; }, .to = [=] { return b1; }, .rows = 6, .cols = 22, .theta = V2{FRONT - 0.95, FRONT + 0.95}, .offset = along(fit, 0.0011)});
        for (const double y : {b0, b1}) strokes(c, "ink", "torso", over(fit, 0.0016), {{y, y, FRONT - 0.95, FRONT + 0.95}}, {.width = 0.0012, .taper = false, .n = 20});
      }
      collarTrim(c, "trim", line, O + 0.0005, 0.017);
      band(c, "trim", "torso", hem, hem + 0.016 / L, O + 0.0045, 0.0022);
      bodyLines(c, "ink", fit, hem + 0.016 / L, {.armpit = false});
    },
    .covers = [](Ctx& c) { return List<Cover>{torsoCover(c, c.t.torso.m("hips", 0.005), c.t.torso.m("chest", -0.03))}; },
  });

  registerPart({
    .id = "hoopshorts",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Court shorts",
    .about = "Long baggy shorts to the top of the knee on a broad drawn waistband, a panel of a second colour down the outside of each leg and binding round the hems: under the court vest, or with a tee on a hot day.",
    .walks = {"performer", "townsfolk", "traveller", "rogue"},
    .tags = {"trousers", "short"},
    .channels = {{"main", {.label = "Mesh", .color = "#7a2f8a", .kind = "knit"}}, {"panel", {.label = "Side panels", .color = "#f1c232", .kind = "knit"}}, {"trim", {.label = "Waistband & binding", .color = "#f1efe8", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, TL = c.t.torso.length;
      const double top = seat(c, "main", B);
      const double end = hoopEnd(c);
      // wide legs that stand well off the thigh and hang in a few deep folds
      const Ease off = [=](double th, double t) { return B + 0.02 * pow(t / end, 1.5) + 0.005 * smoothstep(0.3, 1, t / end) * sin(th * 3 + 0.8); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.009, 30, c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        c.loft("panel", tube, {.from = leg.m("hip", 0.02), .to = end - 0.012 / L, .rows = 18, .cols = 8, .theta = V2{o - 0.42, o + 0.42}, .offset = along(off, 0.001)});
        for (const double s : {-1, 1}) strokes(c, "ink", tube, over(off, 0.0015), {{leg.m("hip", 0.02), end - 0.012 / L, o + s * 0.42, o + s * 0.42}}, {.width = 0.0012, .taper = false, .n = 10});
        if (!c.ragged()) band(c, "trim", tube, end - 0.014 / L, end, 0, 0.0015, {.steps = 2, .offset = along(off, 0.0012)});
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
      });
      band(c, "trim", "torso", top - 0.04 / TL, top + 0.002 / TL, B, 0.004);
      for (const double s : {1, -1}) piping(c, "trim", "torso", [&](double f) { return V2{top - (0.03 + 0.07 * f) / TL, FRONT + s * (0.03 + 0.05 * f)}; }, B + 0.005, 0.0024, 5, 5);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(hoopEnd(c))); },
  });
}

void bringStage() {
  registerPart({
    .id = "tights",
    .slot = "bottom",
    .filed = filed("steam machine europe | modern scifi"),
    .label = "Tights & trunks",
    .about = "Skin-tight tights to the ankle with short trunks of another colour over them and a broad belt: a strongman, a wrestler, an acrobat, somebody with a cape and a cause.",
    .walks = {"performer", "guard", "rogue"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Trunks", .color = "#7a2f3a", .kind = "knit"}}, {"tights", {.label = "Tights", .color = "#d9cfb8", .kind = "knit"}}, {"band", {.label = "Belt", .color = "#2a1c12", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double U = LAYER.under, knee = leg.m("knee");
      const double ankle = tightsEnd(c);
      seat(c, "tights", U, 0.0);
      trouserLegs(c, "tights", ankle, U, 0.003, finer(leg, knee, 26, 0.14), c.torn());
      const double top = seat(c, "main", U + 0.003, 0.0);
      trouserLegs(c, "main", leg.m("hip", TRUNK - 0.03), U + 0.003, 0.004);
      band(c, "band", "torso", top - 0.05, top + 0.004, U + 0.004, 0.0045);
      for (const double d : {-0.046, 0.0}) strokes(c, "ink", "torso", [=] { return U + 0.0092; }, {{top + d, top + d, 0, TAU}}, {.width = 0.0012, .taper = false, .n = 40});
      c.sides([&](Side side, double sgn, SideBone) { legLines(c, "ink", c.tube("leg", side), sgn, [=] { return U + 0.0006; }, ankle, {.stack = false}); });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(tightsEnd(c))); },
  });

  registerPart({
    .id = "stockings",
    .slot = "bottom",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Striped stockings",
    .about = "Hooped stockings to the top of the leg under short gathered drawers with a ribbon at each hem: a witch under her ragged dress, a circus girl, a doll, a pirate's cabin boy.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Stockings", .color = "#e2ddcf", .kind = "stripe"}}, {"under", {.label = "Drawers", .color = "#e9e3d4", .kind = "cloth"}}, {"band", {.label = "Ribbons", .color = "#7a2f3a", .kind = "cloth"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double U = LAYER.under, knee = leg.m("knee"), hem = leg.m("hip", TRUNK + 0.03);
      const double ankle = tightsEnd(c);
      seat(c, "main", U, 0.0);
      trouserLegs(c, "main", ankle, U, 0.003, finer(leg, knee, 26, 0.14), c.torn());
      // the drawers: gathered, so they stand off the leg and pucker above the ribbon
      seat(c, "under", U + 0.004, 0.0);
      trouserLegs(c, "under", hem, [=](double k, double th) { return U + 0.004 + 0.006 * sin(PI * min(1, k * 1.1)) * (0.75 + 0.25 * sin(th * 9)); }, 0.005);
      c.sides([&](Side side, double, SideBone) { band(c, "band", c.tube("leg", side), hem - 0.016 / leg.length, hem + 0.002 / leg.length, U + 0.0045, 0.003); });
      c.sides([&](Side side, double sgn, SideBone) { legLines(c, "ink", c.tube("leg", side), sgn, [=] { return U + 0.0006; }, ankle, {.stack = false}); });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(tightsEnd(c))); },
  });
}

// ---- close as a skin: in the water and on the road --------------------------------------

const Named<ChannelDef>& WETSUIT() {
  static const Named<ChannelDef> channels{
    {"main", {.label = "Neoprene", .color = "#1d2228", .kind = "plastic"}},
    {"panel", {.label = "Panels", .color = "#2f6f9a", .kind = "plastic"}},
    {"trim", {.label = "Seals & knee pads", .color = "#101215", .kind = "plastic"}},
    {"metal", {.label = "Zip", .color = "#a9adb3", .kind = "metal"}},
    {"ink", INK},
  };
  return channels;
}
Named<ChannelDef> cycle(const Str& fabric, const Str& panels) {
  return {
    {"main", {.label = "Fabric", .color = fabric, .kind = "knit"}},
    {"panel", {.label = "Side panels", .color = panels, .kind = "knit"}},
    {"trim", {.label = "Grippers, collar & zip", .color = "#f1efe8", .kind = "knit"}},
    {"ink", INK},
  };
}

void bringWetsuit() {
  registerPart({
    .id = "wetsuit",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Wetsuit",
    .about = "The top of a full wetsuit, close as a skin: a chevron and the flanks in a second colour, the forearms too, a stand collar, and a zip down the spine with a long cord to pull it up by. A surfer, a diver, a lifeboat crew. Wear the wetsuit legs with it.",
    .walks = {"performer", "traveller", "labourer"},
    .tags = {"fitted", "sleeves", "onepiece"},
    .channels = WETSUIT(),
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top;
      const Fit fit = [=] { return O; };
      const double hem = t.m("hips", 0.012);
      const Line neck = [at = t.m("neckBase", -0.004)] { return at; };
      bodice(c, "main", hem, neck, O);
      // the flanks, and a chevron across the chest that runs into them
      const double pit = t.m("chest", 0.02);
      for (const double side : {0.0, PI}) c.loft("panel", "torso", {.from = [=] { return hem + 0.006 / L; }, .to = [=] { return pit; }, .rows = 16, .cols = 8, .theta = V2{side - 0.42, side + 0.42}, .offset = O + 0.0012, .lipStart = 0.001, .lipEnd = 0.001});
      const Line vee = [=, at = t.m("chest", -0.005)](double th) { return at - (0.05 / L) * near(th, FRONT, 1.0); };
      if (!c.torn()) c.loft("panel", "torso", {.from = vee, .to = [=](double th) { return vee(th) + 0.034 / L; }, .rows = 2, .cols = 24, .theta = V2{FRONT - 1.16, FRONT + 1.16}, .offset = O + 0.0012, .lipStart = 0.001, .lipEnd = 0.001});
      c.loft("trim", "torso", {.from = t.m("neckBase", -0.02), .to = t.m("neckBase", 0.024), .cols = 24, .steps = 5, .offset = [=](double k) { return lerp(O + 0.001, 0.006, k); }, .lipEnd = 0.003});
      // the zip down the spine and its cord, which hangs to the small of the back
      const double z0 = t.m("waist", 0.0), z1 = t.m("neckBase", -0.022);
      piping(c, "metal", "torso", [&](double f) { return V2{lerp(z0, z1, f), BACK}; }, O + 0.0006, 0.0028, 16, 4);
      strokes(c, "ink", "torso", O + 0.0007, {{z0, z1, BACK - 0.05, BACK - 0.04}, {z0, z1, BACK + 0.05, BACK + 0.04}}, {.width = 0.0013, .taper = false, .n = 12});
      if (!c.ragged()) piping(c, "trim", "torso", [&](double f) { return V2{lerp(z1 - 0.005 / L, z0 + 0.03 / L, f), BACK + 0.09 + 0.03 * sin(f * 3)}; }, O + 0.0022, [](double f) { return f > 0.86 ? 0.0055 : 0.0022; }, 10, 5);
      // seams: round each shoulder to the armpit, and across the small of the back
      for (const double s : {1, -1}) strokes(c, "ink", "torso", O + 0.0007, {{t.m("neckBase", -0.03), pit, FRONT + s * 0.35, FRONT + s * 1.05}, {t.m("neckBase", -0.03), pit, BACK - s * 0.4, BACK - s * 1.05}}, {.width = 0.0015, .taper = false, .n = 12});
      bodyLines(c, "ink", fit, hem, {.front = 0, .armpit = false});
      const double wrist = arm.m("wrist", -0.004);
      const Fit sl = fitted(c, O, {.tight = 0.001, .slack = 0.002, .folds = 0.0015});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double e = arm.m("elbow", 0.03);
        c.loft("panel", tube, {.from = e, .to = wrist - 0.03 / AL, .rows = 10, .offset = along(sl, 0.001)});
        strokes(c, "ink", tube, over(sl, 0.0016), {{e, e, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 14});
      });
      if (!c.ragged()) cuffs(c, "trim", wrist, sl(0, wrist) + 0.0004, 0.03, 0.002);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.012), c.t.torso.m("neckBase", -0.02)), armCover(c.t.armL.m("wrist", -0.004))); },
  });

  registerPart({
    .id = "wetsuit",
    .slot = "bottom",
    .filed = filed("modern"),
    .label = "Wetsuit legs",
    .about = "The legs of the wetsuit: close to the ankle, the colour of the flanks carried down the outside of the thigh, a ribbed pad over each knee and a seal at each ankle.",
    .walks = {"performer", "traveller", "labourer"},
    .tags = {"trousers", "onepiece", "fitted"},
    .channels = WETSUIT(),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length, U = LAYER.bottom;
      seat(c, "main", U);
      const double end = leg.m("ankle", -0.02), knee = leg.m("knee", 0.01);
      const Fn<double(double t)> rows = finer(leg, knee, 26, 0.14);
      const Fit fit = [=] { return U + 0.0004; };
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        c.loft("main", tube, {.from = 0, .to = end, .rows = rows, .offset = U + 0.0004, .lipEnd = 0.004});
        c.loft("panel", tube, {.from = leg.m("hip", 0.03), .to = leg.m("knee", -0.1), .rows = 12, .cols = 6, .theta = V2{o - 0.5, o + 0.5}, .offset = U + 0.0015, .lipEnd = 0.001});
        legLines(c, "ink", tube, sgn, fit, end, {.knee = false});
        // the pad over the knee, ribbed across
        if (!c.torn() || sgn > 0) {
          patch(c, "trim", tube, leg.m("knee", -0.07), leg.m("knee", 0.065), FRONT - 0.8, FRONT + 0.8, U + 0.0008, 0.0035, 8);
          List<Stroke> ribs;
          for (const double d : {-0.035, -0.005, 0.03}) ribs.push_back({leg.m("knee", d), leg.m("knee", d), FRONT - 0.5, FRONT + 0.5});
          strokes(c, "ink", tube, U + 0.0046, ribs, {.width = 0.0014, .taper = false, .n = 8});
        }
        if (!c.ragged()) band(c, "trim", tube, end - 0.03 / L, end + 0.002 / L, U + 0.0008, 0.002);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.02))); },
  });
}

void bringCycling() {
  registerPart({
    .id = "cyclejersey",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Cycling jersey",
    .about = "A skin-tight jersey with a short zipped collar, a zip down the whole front, dark panels down the sides, a band of colour across the chest, sleeves to just above the elbow that end in grippers, and three pockets across the small of the back. A road rider, a courier, a club run on a Sunday morning.",
    .walks = {"traveller", "performer", "townsfolk"},
    .tags = {"halfsleeves"},
    .channels = both(cycle("#c2302c", "#1f2328"), {{"stripe", {.label = "Chest band", .color = "#f1efe8", .kind = "knit"}}}),
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.top;
      const Fit fit = [=] { return O + 0.0008; };
      const Line neck = [&t](double th) { return t.m("neckBase", 0.0 - 0.008 * near(th, FRONT, 0.6)); };
      const double hem = t.m("hips", 0.0);
      bodice(c, "main", hem, neck, along(fit));
      const Line across = [at = t.m("chest", 0.03)] { return at; };
      for (const double s : {1, -1}) bodice(c, "panel", hem + 0.004 / L, across, along(fit, 0.0012), V2{FRONT + s * 1.57 - 0.32, FRONT + s * 1.57 + 0.32}, 30, 8);
      // the band across the chest and the back, between the panels (worn off a torn jersey)
      if (!c.torn())
        for (const double mid : {FRONT, BACK}) bodice(c, "stripe", t.m("chest", -0.012), across, along(fit, 0.0013), V2{mid - 1.23, mid + 1.23}, 6, 24);
      band(c, "trim", "torso", hem, hem + 0.02 / L, O + 0.0018, 0.002);
      collarTrim(c, "trim", neck, O + 0.0015, 0.026);
      // the zip, its puller at the throat
      strokes(c, "ink", "torso", O + 0.0026, {{hem + 0.02 / L, neck(FRONT) + 0.002 / L, FRONT, FRONT}}, {.width = 0.0016, .taper = false, .n = 16});
      rivets(c, "trim", "torso", neck(FRONT) - 0.03 / L, {FRONT}, O + 0.003, 0.006);
      // three pockets across the back: an elastic top edge and two seams (the elastic gone slack on a ragged one)
      const double p1 = t.m("waist", 0.0);
      if (!c.ragged()) piping(c, "trim", "torso", [&](double f) { return V2{p1, BACK - 0.72 + 1.44 * f}; }, O + 0.0024, 0.0028, 14, 4);
      strokes(c, "ink", "torso", O + 0.0024, {{hem + 0.025 / L, p1 - 0.004 / L, BACK - 0.24, BACK - 0.24}, {hem + 0.025 / L, p1 - 0.004 / L, BACK + 0.24, BACK + 0.24}, {p1 - 0.006 / L, p1 - 0.006 / L, BACK - 0.72, BACK + 0.72}}, {.width = 0.0013, .taper = false, .n = 10});
      bodyLines(c, "ink", fit, hem, {.front = 0});
      const double end = arm.m("elbow", -0.055);
      const Fit sl = fitted(c, O, {.tight = 0.002, .slack = 0.002});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "trim", end, sl(0, end) + 0.0006, 0.024, 0.0022);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("elbow", -0.055))); },
  });

  registerPart({
    .id = "cycleshorts",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Cycling shorts",
    .about = "Skin-tight shorts to just above the knee with a panel of another colour down the outside of each leg and a gripper band at each end: worn with the jersey, or under anything at all by whoever rides far.",
    .walks = {"traveller", "performer", "townsfolk"},
    .tags = {"trousers", "short"},
    .channels = cycle("#1f2328", "#c2302c"),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double U = LAYER.under + 0.001, LL = leg.length, end = cycleEnd(c);
      const double top = seat(c, "main", U, 0.0);
      trouserLegs(c, "main", end, U, 0.003);
      band(c, "trim", "torso", top - 0.028, top + 0.004, U + 0.0012, 0.002);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        c.loft("panel", tube, {.from = leg.m("hip", 0.05), .to = end - 0.02 / LL, .rows = 14, .cols = 6, .theta = V2{o - 0.42, o + 0.42}, .offset = U + 0.0012});
        if (!c.ragged()) band(c, "trim", tube, end - 0.024 / LL, end + 0.001 / LL, U + 0.0014, 0.002);
        legLines(c, "ink", tube, sgn, [=] { return U + 0.0006; }, end, {.stack = false});
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(cycleEnd(c))); },
  });

  registerPart({
    .id = "cyclehelmet",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Cycling helmet",
    .about = "A light helmet of five thick ribs that run from the brow to a point behind the head, open between them to let the air through, with a stripe round its rim and straps that meet under the chin.",
    .walks = {"traveller", "performer", "townsfolk"},
    .channels = {{"main", {.label = "Shell", .color = "#f1efe8", .kind = "plastic"}}, {"vent", {.label = "Vents & liner", .color = "#1f2226", .kind = "plastic"}}, {"trim", {.label = "Stripe", .color = "#c2302c", .kind = "plastic"}}, {"strap", {.label = "Straps", .color = "#26272b", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      // lower behind than at the brow
      const Line low = [=](double th) { return line - 0.03 - 0.07 * near(th, BACK, 1.3); };
      const double g = gapOf(c, line - 0.1) + 0.006 * hs;
      dome(c, "vent", low, g, {}, 36, 16);
      const double t0 = line - 0.015, t1 = line - 0.09, G = g + 0.004 * hs;
      sweep(c.m("main"), overTop(c, t0, t1, G), Girth(0.021 * hs, 0.012 * hs), hd, {.cols = 6, .caps = true, .up = X});
      for (const double s : {1, -1})
        for (const double a : {27, 54}) {
          List<Vec3> pts = meridian(c, FRONT - s * a * DEG, t0, 0.93, G, 6);
          const List<Vec3> behind = meridian(c, BACK + s * a * DEG, 0.93, t1, G, 6);
          pts.insert(pts.end(), behind.begin(), behind.end());
          sweep(c.m("main"), pts, Girth((a > 30 ? 0.016 : 0.019) * hs, 0.011 * hs), hd, {.cols = 6, .caps = true, .up = X});
        }
      piping(c, "main", "head", [&](double f) { return V2{low(f * TAU) + 0.004, f * TAU}; }, g + 0.002 * hs, 0.0075 * hs, 40, 5);
      if (!c.ragged()) piping(c, "trim", "head", [&](double f) { return V2{low(f * TAU) + 0.03, FRONT + 0.5 + (TAU - 1.0) * f}; }, g + 0.0045 * hs, 0.004 * hs, 36, 4);
      // the straps: down before the ears and under the chin (a torn helmet has lost them)
      if (!c.torn()) piping(c, "strap", "head", [&](double f) { return V2{lerp(low(FRONT + 1.3) + 0.01, 0.03, sin(PI * f)), FRONT + lerp(-75, 75, f) * DEG}; }, 0.003 * hs, 0.0022, 16, 3);
    },
  });
}

void bringClimbing() {
  registerPart({
    .id = "climbhelmet",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Climbing helmet",
    .about = "A climber's helmet: a smooth round shell that comes low behind, a rib over the crown, three vents a side, four clips for a head lamp and straps that fork round the ears to a buckle under the chin.",
    .walks = {"traveller", "labourer", "performer"},
    .channels = {{"main", {.label = "Shell", .color = "#d9532c", .kind = "plastic"}}, {"vent", {.label = "Vents & clips", .color = "#1f2226", .kind = "plastic"}}, {"strap", {.label = "Straps", .color = "#26272b", .kind = "cloth"}}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const Line low = [=](double th) { return line - 0.035 - 0.06 * near(th, BACK, 1.3); };
      const double g = gapOf(c, line - 0.1) + 0.011 * hs;
      dome(c, "main", low, g, {}, 36, 16);
      piping(c, "main", "head", [&](double f) { return V2{low(f * TAU) + 0.004, f * TAU}; }, g + 0.001 * hs, 0.0065 * hs, 40, 5);
      sweep(c.m("main"), overTop(c, line - 0.03, line - 0.08, g + 0.001 * hs), Girth(0.017 * hs, 0.006 * hs), hd, {.cols = 6, .caps = true, .up = X});
      // vents: three dark slots a side, along the way the shell runs; the lamp clips at the four corners
      for (const double s : {1, -1})
        for (int i = 0; i < 3; i++) {
          if (c.torn() && s > 0 && i == 1) continue;
          const double a = 38 + 24 * i;
          sweep(c.m("vent"), meridian(c, FRONT - s * a * DEG, lerp(0.84, 0.8, i / 2.0), lerp(0.93, 0.9, i / 2.0), g + 0.0012 * hs, 4), Girth(0.0052 * hs, 0.0018 * hs), hd, {.cols = 4, .caps = true, .up = X});
        }
      for (const double a : {38, 142, 218, 322}) sweep(c.m("vent"), meridian(c, a * DEG, line - 0.02, line - 0.005, g + 0.002 * hs, 2), Girth(0.006 * hs, 0.003 * hs), hd, {.cols = 4, .caps = true, .up = X});
      if (!c.torn())
        for (const double d : {-75, 75}) piping(c, "strap", "head", [&](double f) { return V2{lerp(low(FRONT + 1.3) + 0.01, 0.03, sin((PI * f) / 2)), FRONT + lerp(d, 0, f) * DEG}; }, 0.003 * hs, 0.0022, 9, 3);
    },
  });

  registerPart({
    .id = "climbharness",
    .slot = "harness",
    .filed = filed("modern scifi wasteland"),
    .label = "Climbing harness",
    .about = "A sit harness of webbing: a padded belt high on the hips, a loop round each thigh, a belay loop in front that joins them, two gear loops with a pair of karabiners, and a chalk bag behind.",
    .walks = {"traveller", "labourer", "performer"},
    .channels = {{"main", {.label = "Webbing", .color = "#2f3a55"}}, {"trim", {.label = "Belay & gear loops", .color = "#d9532c"}}, {"metal", {.label = "Buckles & karabiners", .color = "#b9bec4", .kind = "metal"}}, {"bag", {.label = "Chalk bag", .color = "#6a4a8a"}}},
    .build = [](Ctx& c) {
      const Tube &torso = c.t.torso, &leg = c.t.legL;
      const gear::Gap wg = waistGap(c);
      const double lg = legGap(c) + 0.001;
      const double tb = torso.tOf(c.d.hipY + 0.09), hw = 0.027 / torso.length;
      const Skin hips = skinAt(torso, tb);
      const auto belt = [&](double th, double off = 0, double dt = 0) { return on(torso, tb + dt, th, wg(th, tb + dt) + 0.007 + off); };
      strap(c, "main", torso, tb - hw, tb + hw, [=](double th, double t) { return wg(th, t) + 0.002; }, 0.006);
      const Pt b = belt(FRONT + 0.3);
      boots::buckle(c.m("metal"), b.p, b.n, Y, 0.016, 0.012, hips, 0.0022);
      // a loop round each thigh, buckled outside, hung from the belt behind by a thin strap
      const double tl = leg.m("hip", 0.105);
      List<Vec3> fronts;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Skin sk = skinAt(tube, tl);
        strap(c, "main", tube, tl - 0.022 / leg.length, tl + 0.022 / leg.length, lg, 0.005);
        const Pt k = on(tube, tl, sgn > 0 ? 10 * DEG : 170 * DEG, lg + 0.005);
        boots::buckle(c.m("metal"), k.p, k.n, X, 0.011, 0.014, sk, 0.002);
        const Pt f = on(tube, tl, 90 * DEG - sgn * 0.5, lg + 0.004), r = on(tube, tl, 270 * DEG, lg + 0.004);
        fronts.push_back(f.p);
        const Pt up = belt(BACK - sgn * 0.5, -0.003, -hw);
        if (!c.torn() || sgn > 0) sweep(c.m("main"), {r.p, r.p.clone().lerp(up.p, 0.5).addScaledVector(up.n, 0.012), up.p}, Girth(0.002, 0.006), [&](const Vec3&, double v) { return v < 0.5 ? sk : hips; }, {.cols = 4, .up = up.n});
      });
      // the belay loop: from the belt down the front to a bridge between the two leg loops
      const Pt top = belt(FRONT, 0.002);
      const Vec3 low = fronts[0].clone().add(fronts[1]).multiplyScalar(0.5).addScaledVector(top.n, 0.012);
      sweep(c.m("main"), {fronts[0], low, fronts[1]}, Girth(0.003, 0.009), hips, {.cols = 4, .up = top.n});
      sweep(c.m("trim"), {top.p.clone().addScaledVector(top.n, 0.002), top.p.clone().lerp(low, 0.5).addScaledVector(top.n, 0.012), low.clone().addScaledVector(top.n, 0.004)}, Girth(0.0045, 0.012), hips, {.cols = 5, .caps = true, .up = top.n});
      // a gear loop each side, sagging under the belt, a karabiner or two clipped on it
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.95, z = FRONT + s * 1.9;
        const auto sag = [&](double f) { return -hw - (0.045 / torso.length) * sin(PI * f); };
        List<Vec3> pts;
        for (const double f : {0.0, 0.25, 0.5, 0.75, 1.0}) pts.push_back(belt(lerp(a, z, f), 0.004, sag(f)).p);
        sweep(c.m("trim"), pts, 0.0042, hips, {.cols = 5});
        for (const double f : s > 0 || c.ragged() ? Doubles{0.5} : Doubles{0.35, 0.65}) ringOn(c.m("metal"), belt(lerp(a, z, f), 0.01, sag(f) - 0.03 / torso.length), 0.03, 0.0035, hips, 0.55);
      }
      if (!c.torn()) {
        const Pt q = belt(BACK + 0.25, 0.03, -hw - 0.06 / torso.length);
        slab(c.m("bag"), q, Y, 0.1, 0.13, 0.07, hips, {.square = 0.45, .taper = -0.2});
        List<Vec3> cord;
        for (const double s : {-1, 1}) cord.push_back(q.p.clone().addScaledVector(q.n, 0.02).add(Vec3(s * 0.05, 0.062, 0)));
        sweep(c.m("trim"), cord, 0.005, hips, {.cols = 4, .caps = true});
      }
    },
  });
}

// ---- on snow and ice ----------------------------------------------------------------------

/** How far off the ice the sole of a skate is, and off the snow that of a boot on a snowshoe. */
constexpr double SKATE = 0.05, SNOWSHOE = 0.026;

BootSpec skateSpec(const Ctx& c) { return {.off = 0.0085, .top = min(0.13, c.d.legL * 0.34), .shaftOff = [] { return SHAFT + 0.004; }, .fit = SHAFT, .throat = 0.022, .sole = 0.012 + SKATE, .margin = 0.004, .lift = SKATE, .crisp = 0.24, .toe = Toe::Round}; }
BootSpec skiSpec(const Ctx& c) { return {.off = 0.014, .top = min(0.24, c.d.legL * 0.56), .shaftOff = [](double k) { return SHAFT + 0.007 + 0.003 * (1 - k); }, .throat = 0.02, .sole = 0.03, .margin = 0.01, .lift = 0.002, .crisp = 0.16, .toe = Toe::Cap}; }
/** The same boots standing on something: the sole so far up. */
BootSpec raised(const Ctx& c, double up) {
  BootSpec s = skiSpec(c);
  s.sole = 0.022 + up;
  s.lift = up;
  return s;
}
BootSpec snowSpec(const Ctx& c) { return {.off = 0.0125, .top = min(0.23, c.d.legL * 0.52), .shaftOff = [](double k) { return SHAFT + 0.007 + 0.004 * k; }, .fit = SHAFT, .throat = 0.02, .sole = 0.013 + SNOWSHOE, .margin = 0.003, .lift = SNOWSHOE, .crisp = 0.3, .toe = Toe::Round}; }

/** A foot to stand something under: a point inside it near the heel, the level way it points, and the way across that. */
struct Under {
  Vec3 a, dir, out;
  explicit Under(const Tube& foot) : a(foot.ring(0.2).c), dir(foot.ring(0.6).c.clone().sub(a).setY(0).normalize()), out(dir.z, 0, -dir.x) {}
};

/** The two boots, shell and cuff; `more` is told of each, for what is under it. */
void hardBoots(Ctx& c, const BootSpec& s, const Fn<void(const Shoe& sh, Side side)>& more = {}) {
  c.sides([&](Side side, double sgn, SideBone) {
    const Shoe sh = shoe(c, side, sgn, s);
    upper(sh, "main", 19);
    sole(sh, "sole");
    shaft(sh, "main", 0, {.cols = 14});
    // the cuff: a second shell over the shaft from the ankle up, and the liner standing out of it
    shaftBand(sh, "cuff", 0.045, s.top - 0.004, 0.003, 0.002, {.steps = 8});
    shaftBand(sh, "liner", s.top - 0.01, s.top + 0.022, -0.002, 0.007, {.steps = 5});
    // a buckle: a strap a third of the way round and a lever plate on the outside
    Vec3 N;
    for (int i = 0; i < 2; i++) {
      // (a torn boot has lost its top buckle)
      if (c.torn() && i == 1 && sgn > 0) continue;
      const double h = i ? s.top * 0.62 : 0.085;
      shaftSeam(sh, "strap", [&](double f) { return V2{h, sh.ang(lerp(-60, 70, f) * DEG)}; }, 0.0052, 0.004, 10);
      const double t = c.t.legL.m("ankle", -h);
      const Vec3 P = onShaft(sh, t, sh.ang(25 * DEG), 0.0075, &N);
      box(c.m("metal"), facing(P, N, {1, 1, 1}), {0.034, 0.015, 0.006}, skinAt(sh.leg, t));
    }
    // the broad strap round the top
    shaftBand(sh, "strap", s.top - 0.045, s.top - 0.014, 0.0052, 0.0016, {.steps = 4});
    // two more across the foot
    for (int i = 0; i < 2; i++) {
      if (c.ragged() && i == 1 && sgn < 0) continue;
      const double t = sh.fz(i ? 0.118 : 0.08);
      seam(sh, "strap", [&](double f) { return V2{t, sh.ang(lerp(20, 150, f) * DEG)}; }, 0.002, 0.004, 8);
      const Vec3 P = onUpper(sh, t, sh.ang(42 * DEG), 0.0045, &N);
      box(c.m("metal"), facing(P, N, {1, 1, 1}, PI / 2), {0.03, 0.014, 0.006}, skinAt(sh.foot, t));
    }
    if (more) more(sh, side);
  });
}

/** One ski and its binding, under its boot. */
void ski(const Shoe& sh, Side side) {
  Ctx& c = sh.c;
  const Skin& sk = c.rigid(boots::sideBone(side, "Foot"));
  const Under foot(sh.foot);
  const double k = sh.ft;
  const auto at = [&](double z, double y) { return foot.a.clone().setY(y).addScaledVector(foot.dir, z * k); };
  // how far along, how high and how wide (the middle of the boot is over the narrowest of it)
  const V3 line[] = {{-0.7, 0.012, 0.043}, {-0.68, 0.0095, 0.048}, {-0.4, 0.0095, 0.043}, {0.05, 0.0105, 0.036}, {0.5, 0.0095, 0.045}, {0.72, 0.011, 0.052}, {0.82, 0.03, 0.05}, {0.89, 0.062, 0.04}, {0.93, 0.09, 0.018}};
  const int many = std::size(line);
  List<Vec3> pts;
  for (const V3& p : line) pts.push_back(at(p[0], p[1]));
  const auto girth = [&](double f) {
    const double g = f * (many - 1);
    const int i = min(toInt(g), many - 2);
    return Girth(lerp(0.0075, 0.005, f), lerp(line[i][2], line[i + 1][2], g - i));
  };
  sweep(c.m("ski"), pts, girth, sk, {.cols = 8, .caps = true, .up = Y});
  for (const V2& b : {V2{0.2 * 0.9, 0.07}, V2{-0.085, 0.09}}) box(c.m("bind"), Mat4().makeBasis(foot.out, Y, foot.dir).setPosition(at(b[0], 0.024)), {0.058, 0.026, b[1]}, sk);
  for (const double w : {1, -1}) {
    List<Vec3> edge;
    for (const V2& e : {V2{-0.6, 0.047}, V2{-0.2, 0.04}, V2{0.25, 0.04}, V2{0.68, 0.05}}) edge.push_back(at(e[0], 0.0045).addScaledVector(foot.out, w * e[1]));
    sweep(c.m("metal"), edge, 0.0035, sk, {.cols = 4, .caps = true});
  }
}

/** One snowshoe and what binds it to its boot. */
void snowshoe(const Shoe& sh, Side side) {
  Ctx& c = sh.c;
  const Skin& sk = c.rigid(boots::sideBone(side, "Toes"));
  const double k = sh.ft, sgn = sh.sgn;
  const Under foot(sh.foot);
  const Vec3 dir = foot.dir.clone().lerp(Vec3(0, 0, 1), 0.7).normalize(), out(dir.z, 0, -dir.x);
  // the frame: a hoop with its front turned up and its ends brought together behind; a little to the outside, so that one clears the other
  const auto at = [&](double x, double z, double y) { return foot.a.clone().setY(0.0085 + y).addScaledVector(dir, z * k).addScaledVector(out, x + sgn * 0.012); };
  const V3 half[] = {{0, 0.345, 0.062}, {0.042, 0.33, 0.05}, {0.072, 0.28, 0.022}, {0.084, 0.2, 0.004}, {0.086, 0.08, 0}, {0.08, -0.03, 0}, {0.058, -0.12, 0}, {0.026, -0.175, 0}, {0.008, -0.2, 0.001}, {0.0065, -0.235, 0.002}};
  const int many = std::size(half);
  List<Vec3> hoop;
  for (int i = many - 1; i > 0; i--) hoop.push_back(at(-half[i][0], half[i][1], half[i][2]));
  for (const V3& p : half) hoop.push_back(at(p[0], p[1], p[2]));
  if (c.torn() && sgn < 0) hoop.erase(hoop.begin());
  sweep(c.m("wood"), hoop, Girth(0.012, 0.0068), sk, {.cols = 6, .caps = true, .up = Y});
  // half the width of the hoop at a z, and how high it is there
  const auto wide = [&](double z) {
    for (int i = 1; i < many; i++)
      if (z >= half[i][1]) {
        const double f = (z - half[i][1]) / (half[i - 1][1] - half[i][1]);
        return V2{lerp(half[i][0], half[i - 1][0], f), lerp(half[i][2], half[i - 1][2], f)};
      }
    return V2{0.006, 0};
  };
  for (const double z : {0.2, -0.035}) {
    const double w = wide(z)[0];
    sweep(c.m("wood"), List<Vec3>{at(-w, z, 0.002), at(w, z, 0.002)}, Girth(0.0045, 0.0095), sk, {.cols = 5, .up = Y});
  }
  // the webbing: slanting both ways between the bars, finer before and behind them
  struct Field { double z0, z1; int n; };
  for (const Field& web : {Field{0.315, 0.21, 2}, Field{0.19, -0.025, 4}, Field{-0.045, -0.165, 2}})
    for (int i = 0; i < web.n; i++)
      for (const double e : {1, -1}) {
        if (c.ragged() && (i * 3 + (e > 0 ? 1 : 0)) % 4 == 1) continue;
        const double p = lerp(web.z0, web.z1, i / double(web.n)), g = max(web.z1, lerp(web.z0, web.z1, (i + 1.35) / web.n));
        const V2 w0 = wide(p), w1 = wide(g);
        const double x0 = -e * w0[0], x1 = e * w1[0];
        sweep(c.m("web"), {at(x0, p, w0[1]), at((x0 + x1) / 2, (p + g) / 2, (w0[1] + w1[1]) / 2 - 0.002), at(x1, g, w1[1])}, Girth(0.0016, 0.0036), sk, {.cols = 4, .up = Y});
      }
  // the thong over the toes that binds it, and its ends tied down on either side
  for (const double e : {1, -1}) sweep(c.m("trim"), List<Vec3>{at(e * 0.056, 0.115, 0.002), at(e * 0.05, 0.118, 0.026)}, Girth(0.0024, 0.0062), sk, {.cols = 4});
  seam(sh, "trim", [&](double f) { return V2{sh.fz(0.125), lerp(4, 176, f) * DEG}; }, 0.0014, 0.0052, 9);
}

void bringSnow() {
  registerPart({
    .id = "skiboots",
    .slot = "boots",
    .filed = filed("modern scifi"),
    .label = "Ski boots",
    .about = "Hard plastic shells to the middle of the shin over a padded liner, shut with buckles across the foot and the cuff and a broad strap at the top, on a flat sole with a ledge at toe and heel for a binding; skiers, mountain troops, and the walk they give a body.",
    .walks = {"traveller", "performer", "guard"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Shell", .color = "#d8dade", .kind = "plastic"}},
      {"cuff", {.label = "Cuff", .color = "#c2352e", .kind = "plastic"}},
      {"liner", {.label = "Liner", .color = "#22252b", .kind = "felt"}},
      {"strap", {.label = "Straps", .color = "#1b1d22", .kind = "plastic"}},
      {"metal", {.label = "Buckles", .color = "#b9bdc2", .kind = "metal"}},
      {"sole", {.label = "Sole", .color = "#17181b", .kind = "rubber"}},
    },
    .build = [](Ctx& c) { hardBoots(c, skiSpec(c)); },
    .covers = [](Ctx& c) { return bootCovers(c, skiSpec(c)); },
  });

  registerPart({
    .id = "skis",
    .slot = "boots",
    .filed = filed("modern scifi"),
    .label = "Skis",
    .about = "A pair of skis with the boots in their bindings: 1.65 m of ski under each foot, a little waisted, the tips turned up. They go where the foot goes: for a clip that keeps the feet flat (`Ski`, `Idle`), not for a walk.",
    .walks = {"traveller", "performer"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Shell", .color = "#2b2f36", .kind = "plastic"}},
      {"cuff", {.label = "Cuff", .color = "#d8dade", .kind = "plastic"}},
      {"liner", {.label = "Liner", .color = "#22252b", .kind = "felt"}},
      {"strap", {.label = "Straps", .color = "#1b1d22", .kind = "plastic"}},
      {"metal", {.label = "Buckles & edges", .color = "#b9bdc2", .kind = "metal"}},
      {"sole", {.label = "Sole", .color = "#17181b", .kind = "rubber"}},
      {"ski", {.label = "Skis", .color = "#c2352e", .kind = "plastic"}},
      {"bind", {.label = "Bindings", .color = "#3a3e45", .kind = "plastic"}},
    },
    .build = [](Ctx& c) { hardBoots(c, raised(c, 0.02), ski); },
    .covers = [](Ctx& c) { return bootCovers(c, raised(c, 0.02)); },
  });

  registerPart({
    .id = "snowshoes",
    .slot = "boots",
    .filed = filed("prehistoric ancient medieval-modern norse americas steppe frontier"),
    .label = "Snowshoes",
    .about = "Soft hide boots with a fur top, laced to a pair of snowshoes: a hoop of bent ash 58 cm long and 17 wide under each, its front turned up, webbed with rawhide between two cross bars and drawn together to a short tail. They are bound by the toes alone, as the real ones are, so that in a walk the heel lifts off them and they stay flat on the snow.",
    .walks = {"traveller", "labourer", "guard"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Hide", .color = "#8a6642", .kind = "leather"}},
      {"fur", {.label = "Fur", .color = "#d9ccb2", .kind = "fur"}},
      {"trim", {.label = "Thongs", .color = "#5a3d26", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#4a3524", .kind = "leather"}},
      {"wood", {.label = "Ash", .color = "#b98d58", .kind = "plastic"}},
      {"web", {.label = "Rawhide", .color = "#efe3c2", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = snowSpec(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        upper(sh, "main", 20);
        sole(sh, "sole");
        shaft(sh, "main", 0, {.cols = 16});
        // the fur turned down over the top, a thong wound round the shaft and one across the instep
        shaftBand(sh, "fur", s.top - 0.05, s.top + 0.012, 0.003, 0.0085, {.steps = 5});
        for (const double e : {1, -1}) shaftSeam(sh, "trim", [&](double f) { return V2{lerp(0.03, s.top - 0.055, f), e * f * 2.4 * PI + PI / 2}; }, 0.001, 0.0032, 26);
        seam(sh, "trim", [&](double f) { return V2{sh.fz(0.07), lerp(8, 172, f) * DEG}; }, 0.001, 0.0034, 9);
        snowshoe(sh, side);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, snowSpec(c)); },
  });

  registerPart({
    .id = "iceskates",
    .slot = "boots",
    .filed = filed("modern scifi"),
    .label = "Ice skates",
    .about = "A pair of skates: hard laced boots to over the ankle on two posts and a steel blade the length of the foot, its toe rounded up. `Skate`.",
    .walks = {"traveller", "performer"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#22252b", .kind = "leather"}},
      {"trim", {.label = "Laces", .color = "#e8e6df"}},
      {"sole", {.label = "Sole", .color = "#3a2a20", .kind = "leather"}},
      {"metal", {.label = "Blade", .color = "#c3cad0", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = skateSpec(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Skin& sk = c.rigid(boots::sideBone(side, "Foot"));
        const Under foot(sh.foot);
        const double k = sh.ft;
        upper(sh, "main", 19);
        sole(sh, "sole");
        shaft(sh, "main", 0, {.cols = 14});
        shaftBand(sh, "main", s.top - 0.02, s.top + 0.004, 0.003, 0.003, {.steps = 4});
        lacing(c, "trim", {}, laceRows(sh, 0.112 * sh.ft, s.top - 0.012, 0.016, 0.02), {.r = 0.0021, .lift = 0.0036, .bow = 0.02});
        const auto at = [&](double z, double y) { return foot.a.clone().setY(y).addScaledVector(foot.dir, z * k); };
        sweep(c.m("metal"), {at(-0.1, 0.014), at(-0.085, 0.0118), at(0.0, 0.0112), at(0.14, 0.0118), at(0.178, 0.018), at(0.196, 0.03)}, Girth(0.011, 0.0042), sk, {.cols = 6, .caps = true, .up = Y});
        for (const V2& post : {V2{-0.045, 0.05}, V2{0.11, 0.055}}) box(c.m("metal"), Mat4().makeBasis(foot.out, Y, foot.dir).setPosition(at(post[0], SKATE * 0.58)), {0.012, SKATE * 0.9, post[1] * k}, sk);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, skateSpec(c)); },
  });
}

// ---- under water -------------------------------------------------------------------------

const BootSpec& FINS() {
  static const BootSpec spec{.off = 0.005, .top = 0.03, .throat = 0.02, .sole = 0.006, .margin = 0.002, .crisp = 0.3, .toe = Toe::Round};
  return spec;
}

void bringDiving() {
  registerPart({
    .id = "divemask",
    .slot = "glasses",
    .filed = filed("modern scifi"),
    .label = "Diving mask",
    .about = "A diver's mask: two flat panes in a deep rubber skirt that covers the nose, a broad strap round the back of the head, and a snorkel up the left side from a mouthpiece that hangs by the jaw.",
    .walks = {"traveller", "labourer", "performer"},
    .channels = {{"main", {.label = "Skirt & strap", .color = "#1d2126", .kind = "rubber"}}, {"frame", {.label = "Frame", .color = "#e0b33a", .kind = "plastic"}}, {"lens", {.label = "Panes", .color = "#9fd0dc", .kind = "glass", .opacity = 0.3}}, {"snorkel", {.label = "Snorkel", .color = "#e0b33a", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const G::Fit f = G::fit(c, {.wrap = 10, .tilt = 2, .out = 0.008});
      const double hs = f.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Shape shape = superellipse(1.12, 0.98, 3.4);
      const auto tube = [&](const Str& channel, double sgn, List<V2> prof) {
        for (V2& p : prof) p[1] *= hs;
        const auto warp = [&](Vec3& p, double a) {
          const double k = shape(phiOf(sgn, a)) * f.W;
          p.x *= k;
          p.z *= k;
        };
        lathe(c.m(channel), prof, f.M(sgn), hd, {.cols = 24, .warp = warp});
      };
      for (const double sgn : {1, -1}) {
        lens(c, f, sgn, shape, "lens", 0.97, 0.001 * hs);
        tube("frame", sgn, {{1.1, -0.004}, {1.1, 0.002}, {1.05, 0.004}, {0.97, 0.004}, {0.95, 0.001}});
        // the skirt: back from the frame to the face, flaring where it seals
        tube("main", sgn, {{1.0, -0.02}, {1.24, -0.019}, {1.27, -0.012}, {1.16, -0.004}, {1.1, -0.004}});
      }
      // the pocket over the nose, between and under the panes
      const Vec3 a = rimAt(f, 1, shape, 0.1 * f.W, 180, -0.006 * hs), b = rimAt(f, -1, shape, 0.1 * f.W, 180, -0.006 * hs);
      const Vec3 mid = a.clone().lerp(b, 0.5);
      ball(c.m("main"), Mat4().makeScale(0.019 * hs, 0.026 * hs, 0.02 * hs).setPosition(mid.x, mid.y - 0.014 * hs, mid.z + 0.004 * hs), hd, {.rows = 6, .cols = 10});
      // the strap: from the frame over the ears and round the back of the head, over any hair
      const double te = head.m("eyes"), a0 = 56, top = earTopT(c);
      const Curve centre = curve({{a0, te + 0.01}, {86, max(te + 0.04, top + 0.05)}, {130, top + 0.07}, {180, top + 0.06}});
      const double half = 0.04;
      const Ease off = [&c](double th, double t) { return max(hairOffsetAt(c, t, th), 0) + 0.0018; };
      c.loft("main", "head", {.from = [=](double th) { return centre(fromFront(th)) - half; }, .to = [=](double th) { return centre(fromFront(th)) + half; }, .cols = 40, .steps = 3, .theta = V2{FRONT + a0 * DEG, FRONT + (360 - a0) * DEG}, .offset = [=](double k, double th, double t) { return off(th, t) + 0.0014 * sqrt(max(0, sin(PI * k))); }});
      Vec3 p, n;
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * a0 * DEG, t = centre(a0);
        head.surf(t, th, p, n);
        const Vec3 s = p.clone().addScaledVector(n, off(th, t) + 0.0006), cup = rimAt(f, sgn, shape, 0.22 * f.W, 0, -0.01 * hs);
        sweep(c.m("main"), {cup, cup.clone().lerp(s, 0.5), s, s.clone().add(Vec3(0, 0, -0.004 * hs))}, Girth(half * 0.25 * hs, 0.0014 * hs), hd, {.cols = 6, .up = Y});
      }
      // the snorkel, held by the strap on the left: up past the ear to above the crown, down to a mouthpiece by the jaw
      if (c.torn()) return;
      const auto at = [&](double deg, double t, double out) {
        head.surf(t, FRONT - deg * DEG, p, n);
        return p.clone().addScaledVector(n, max(hairOffsetAt(c, t, FRONT - deg * DEG), 0) + out * hs);
      };
      sweep(c.m("snorkel"), {at(38, te - 0.2, 0.03), at(58, te - 0.17, 0.02), at(74, te - 0.02, 0.014), at(80, top + 0.08, 0.014), at(84, 0.93, 0.03), at(86, 1.0, 0.07)}, 0.009 * hs, hd, {.cols = 7, .caps = true});
      ball(c.m("main"), Mat4().makeScale(0.014 * hs, 0.011 * hs, 0.014 * hs).setPosition(at(36, te - 0.2, 0.03)), hd, {.rows = 5, .cols = 8});
    },
  });

  registerPart({
    .id = "fins",
    .slot = "boots",
    .filed = filed("modern scifi"),
    .label = "Swim fins",
    .about = "A pair of rubber fins: a foot pocket closed over the toes and the heel, and a long stiff blade that widens to a square end, with a rail along each edge and two ribs down it (a corner bitten off one of a torn pair).",
    .walks = {"traveller", "labourer", "performer"},
    .channels = {{"main", {.label = "Foot pocket & rails", .color = "#1d2126", .kind = "rubber"}}, {"blade", {.label = "Blade", .color = "#e0b33a", .kind = "rubber"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, FINS());
        upper(sh, "main", 24);
        sole(sh, "main");
        shaft(sh, "main");
        // the blade runs on from the toes the way the foot points, flat on the ground
        Vec3 tip = sh.foot.ring(0.99).c, mid = sh.foot.ring(0.5).c;
        sh.warp(tip);
        sh.warp(mid);
        const Vec3 dir = tip.clone().sub(mid).setY(0).normalize(), out(dir.z, 0, -dir.x);
        const Skin& tb = c.rigid(boots::sideBone(side, "Toes"));
        const double LEN = 0.4, y = FINS().sole + 0.012, cut = c.torn() && sgn > 0 ? 0.82 : 1;
        const auto at = [&](double k, double w = 0, double up = 0) { return tip.clone().setY(y + up - 0.006 * k).addScaledVector(dir, -0.07 + (LEN + 0.07) * k * cut).addScaledVector(out, w); };
        const auto wide = [](double k) { return 0.048 + 0.062 * pow(k, 0.8); };
        sweep(c.m("blade"), {at(0), at(0.2), at(0.4), at(0.6), at(0.8), at(1)}, [&](double k) { return Girth(0.0045, wide(k)); }, tb, {.cols = 6, .caps = true, .up = Y});
        for (const double s : {1, -1}) {
          List<Vec3> rail, rib;
          for (const double k : {0.0, 0.25, 0.5, 0.75, 1.0}) rail.push_back(at(k, s * wide(k), 0.002));
          for (const double k : {0.2, 0.5, 0.85}) rib.push_back(at(k, s * wide(k) * 0.4, 0.004));
          sweep(c.m("main"), rail, [](double k) { return Girth(0.011 - 0.005 * k, 0.007); }, tb, {.cols = 5, .caps = true, .up = Y});
          sweep(c.m("main"), rib, 0.004, tb, {.cols = 4, .caps = true});
        }
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, FINS()); },
  });
}

void bring() {
  bringPitch();
  bringMat();
  bringTrack();
  bringCourt();
  bringStage();
  bringWetsuit();
  bringCycling();
  bringClimbing();
  bringSnow();
  bringDiving();
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_sport() { parts::bring(); } }
